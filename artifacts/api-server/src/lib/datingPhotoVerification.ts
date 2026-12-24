import { createHash } from "node:crypto";
import { and, desc, eq, ne } from "drizzle-orm";

import {
  datingPhotoVerificationRequestsTable,
  datingProfilePhotosTable,
  db,
  profilesTable,
} from "@workspace/db";
import { adminStorage } from "./firebaseAdmin";

export type DatingPhotoVerificationState = {
  status:
    | "not_started"
    | "pending"
    | "approved"
    | "rejected"
    | "cancelled"
    | "stale";
  canSubmit: boolean;
  canCancel: boolean;
  submittedAt: string | null;
  decidedAt: string | null;
  reason: string | null;
};

export function createDatingPhotoFingerprint(urls: string[]): string {
  return createHash("sha256")
    .update(JSON.stringify([...new Set(urls)]))
    .digest("hex");
}

export async function getDatingVerificationPhotoSet(uid: string): Promise<{
  urls: string[];
  fingerprint: string;
}> {
  const [gallery, profile] = await Promise.all([
    db
      .select({
        photoUrl: datingProfilePhotosTable.photoUrl,
        position: datingProfilePhotosTable.position,
        createdAt: datingProfilePhotosTable.createdAt,
      })
      .from(datingProfilePhotosTable)
      .where(eq(datingProfilePhotosTable.uid, uid))
      .orderBy(
        datingProfilePhotosTable.position,
        datingProfilePhotosTable.createdAt,
      ),
    db
      .select({ photoUrl: profilesTable.photoUrl })
      .from(profilesTable)
      .where(eq(profilesTable.uid, uid))
      .limit(1),
  ]);
  const urls = [
    ...new Set(
      (gallery.length > 0
        ? gallery.map((photo) => photo.photoUrl)
        : [profile[0]?.photoUrl])
        .filter((url): url is string => Boolean(url)),
    ),
  ];
  return {
    urls,
    fingerprint: createDatingPhotoFingerprint(urls),
  };
}

/**
 * Permanently retire an approval as soon as its compared Dating photo set
 * changes. The current-state check in getDatingPhotoVerificationState remains
 * a second guard for older records and any interrupted cleanup.
 */
export async function invalidateStaleDatingPhotoApprovals(
  uid: string,
): Promise<void> {
  const current = await getDatingVerificationPhotoSet(uid);
  await db
    .update(datingPhotoVerificationRequestsTable)
    .set({
      status: "stale",
      decidedAt: new Date(),
      decidedBy: "system",
      decisionNote: "Dating photos changed after approval.",
    })
    .where(
      and(
        eq(datingPhotoVerificationRequestsTable.uid, uid),
        eq(datingPhotoVerificationRequestsTable.status, "approved"),
        ne(
          datingPhotoVerificationRequestsTable.photoFingerprint,
          current.fingerprint,
        ),
      ),
    );
}

export async function getDatingPhotoVerificationState(
  uid: string,
): Promise<DatingPhotoVerificationState> {
  const { fingerprint } = await getDatingVerificationPhotoSet(uid);
  const requests = await db
    .select()
    .from(datingPhotoVerificationRequestsTable)
    .where(eq(datingPhotoVerificationRequestsTable.uid, uid))
    .orderBy(
      desc(datingPhotoVerificationRequestsTable.submittedAt),
      desc(datingPhotoVerificationRequestsTable.id),
    )
    .limit(50);

  const approved = requests.find(
    (request) =>
      request.status === "approved" &&
      request.photoFingerprint === fingerprint,
  );
  if (approved) {
    return {
      status: "approved",
      canSubmit: false,
      canCancel: false,
      submittedAt: approved.submittedAt.toISOString(),
      decidedAt: approved.decidedAt?.toISOString() ?? null,
      reason: null,
    };
  }

  const pending = requests.find((request) => request.status === "pending");
  if (pending) {
    const photosChanged = pending.photoFingerprint !== fingerprint;
    return {
      status: photosChanged ? "stale" : "pending",
      canSubmit: photosChanged,
      canCancel: true,
      submittedAt: pending.submittedAt.toISOString(),
      decidedAt: null,
      reason: pending.decisionNote,
    };
  }

  const latest = requests[0];
  if (!latest) {
    return {
      status: "not_started",
      canSubmit: true,
      canCancel: false,
      submittedAt: null,
      decidedAt: null,
      reason: null,
    };
  }

  const status =
    (latest.status === "approved" || latest.status === "rejected") &&
    latest.photoFingerprint !== fingerprint
      ? "stale"
      : latest.status;
  return {
    status,
    canSubmit: status !== "pending" && status !== "approved",
    canCancel: false,
    submittedAt: latest.submittedAt.toISOString(),
    decidedAt: latest.decidedAt?.toISOString() ?? null,
    reason: latest.status === "rejected" ? latest.decisionNote : null,
  };
}

export async function deleteDatingPhotoVerificationEvidence(
  requestId: number,
  objectPath: string,
): Promise<void> {
  if (!objectPath.startsWith("dating-photo-verification/")) {
    throw new Error("Invalid verification evidence path");
  }

  try {
    await adminStorage().bucket().file(objectPath).delete();
  } catch (error) {
    if ((error as { code?: number }).code !== 404) throw error;
  }

  await db
    .update(datingPhotoVerificationRequestsTable)
    .set({
      evidenceObjectPath: null,
      evidenceDeletedAt: new Date(),
    })
    .where(eq(datingPhotoVerificationRequestsTable.id, requestId));
}

export async function cancelPendingDatingPhotoVerification(
  uid: string,
  actor: "user" | "dating-profile-deleted",
): Promise<boolean> {
  const [request] = await db
    .select({
      id: datingPhotoVerificationRequestsTable.id,
      evidenceObjectPath: datingPhotoVerificationRequestsTable.evidenceObjectPath,
    })
    .from(datingPhotoVerificationRequestsTable)
    .where(
      and(
        eq(datingPhotoVerificationRequestsTable.uid, uid),
        eq(datingPhotoVerificationRequestsTable.status, "pending"),
      ),
    )
    .orderBy(desc(datingPhotoVerificationRequestsTable.submittedAt))
    .limit(1);

  if (!request) return false;
  const decidedAt = new Date();
  const [cancelled] = await db
    .update(datingPhotoVerificationRequestsTable)
    .set({
      status: "cancelled",
      decidedAt,
      decidedBy: actor,
      decisionNote:
        actor === "user" ? "Cancelled by user." : "Dating profile deleted.",
    })
    .where(
      and(
        eq(datingPhotoVerificationRequestsTable.id, request.id),
        eq(datingPhotoVerificationRequestsTable.status, "pending"),
      ),
    )
    .returning({
      id: datingPhotoVerificationRequestsTable.id,
      evidenceObjectPath: datingPhotoVerificationRequestsTable.evidenceObjectPath,
    });

  if (cancelled?.evidenceObjectPath) {
    await deleteDatingPhotoVerificationEvidence(
      cancelled.id,
      cancelled.evidenceObjectPath,
    );
  }
  return Boolean(cancelled);
}

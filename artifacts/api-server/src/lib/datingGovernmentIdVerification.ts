import { createHash } from "node:crypto";
import { and, desc, eq, inArray, ne } from "drizzle-orm";

import {
  datingGovernmentIdVerificationRequestsTable,
  datingProfilesTable,
  db,
} from "@workspace/db";
import { adminStorage } from "./firebaseAdmin";
import { getDatingVerificationPhotoSet } from "./datingPhotoVerification";
import { ageOnDate } from "./datingMatching";

export type DatingGovernmentIdVerificationState = {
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

export function createDatingGovernmentIdProfileFingerprint(
  photoFingerprint: string,
  birthDate: string | null,
): string {
  return createHash("sha256")
    .update(JSON.stringify({ photoFingerprint, birthDate }))
    .digest("hex");
}

export async function getDatingGovernmentIdProfileSnapshot(uid: string): Promise<{
  urls: string[];
  fingerprint: string;
  profileAge: number | null;
}> {
  const [photos, [profile]] = await Promise.all([
    getDatingVerificationPhotoSet(uid),
    db
      .select({ birthDate: datingProfilesTable.birthDate })
      .from(datingProfilesTable)
      .where(eq(datingProfilesTable.uid, uid))
      .limit(1),
  ]);
  const birthDate = profile?.birthDate ?? null;
  return {
    urls: photos.urls,
    fingerprint: createDatingGovernmentIdProfileFingerprint(
      photos.fingerprint,
      birthDate,
    ),
    profileAge: birthDate ? ageOnDate(birthDate, new Date()) : null,
  };
}

export async function invalidateStaleDatingGovernmentIdApprovals(
  uid: string,
): Promise<void> {
  const current = await getDatingGovernmentIdProfileSnapshot(uid);
  const changed = await db
    .update(datingGovernmentIdVerificationRequestsTable)
    .set({
      status: "stale",
      decidedAt: new Date(),
      decidedBy: "system",
      decisionNote: "Dating profile age or photos changed after submission.",
    })
    .where(
      and(
        eq(datingGovernmentIdVerificationRequestsTable.uid, uid),
        inArray(datingGovernmentIdVerificationRequestsTable.status, [
          "pending",
          "approved",
        ]),
        ne(
          datingGovernmentIdVerificationRequestsTable.profileFingerprint,
          current.fingerprint,
        ),
      ),
    )
    .returning({
      id: datingGovernmentIdVerificationRequestsTable.id,
      evidenceObjectPath:
        datingGovernmentIdVerificationRequestsTable.evidenceObjectPath,
    });

  await Promise.all(
    changed
      .filter((row) => row.evidenceObjectPath)
      .map((row) =>
        deleteDatingGovernmentIdEvidence(
          row.id,
          row.evidenceObjectPath!,
        ).catch(() => undefined),
      ),
  );
}

export async function getDatingGovernmentIdVerificationState(
  uid: string,
): Promise<DatingGovernmentIdVerificationState> {
  await invalidateStaleDatingGovernmentIdApprovals(uid);
  const [latest] = await db
    .select()
    .from(datingGovernmentIdVerificationRequestsTable)
    .where(eq(datingGovernmentIdVerificationRequestsTable.uid, uid))
    .orderBy(
      desc(datingGovernmentIdVerificationRequestsTable.submittedAt),
      desc(datingGovernmentIdVerificationRequestsTable.id),
    )
    .limit(1);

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

  return {
    status: latest.status,
    canSubmit: latest.status !== "pending" && latest.status !== "approved",
    canCancel: latest.status === "pending",
    submittedAt: latest.submittedAt.toISOString(),
    decidedAt: latest.decidedAt?.toISOString() ?? null,
    reason: latest.status === "rejected" ? latest.decisionNote : null,
  };
}

export async function deleteDatingGovernmentIdEvidence(
  requestId: number,
  objectPath: string,
): Promise<void> {
  if (!objectPath.startsWith("dating-government-id-verification/")) {
    throw new Error("Invalid government-ID evidence path");
  }

  try {
    await adminStorage().bucket().file(objectPath).delete();
  } catch (error) {
    if ((error as { code?: number }).code !== 404) throw error;
  }

  await db
    .update(datingGovernmentIdVerificationRequestsTable)
    .set({
      evidenceObjectPath: null,
      evidenceDeletedAt: new Date(),
    })
    .where(eq(datingGovernmentIdVerificationRequestsTable.id, requestId));
}

export async function cancelPendingDatingGovernmentIdVerification(
  uid: string,
): Promise<boolean> {
  const [cancelled] = await db
    .update(datingGovernmentIdVerificationRequestsTable)
    .set({
      status: "cancelled",
      decidedAt: new Date(),
      decidedBy: "user",
      decisionNote: "Cancelled by user.",
    })
    .where(
      and(
        eq(datingGovernmentIdVerificationRequestsTable.uid, uid),
        eq(datingGovernmentIdVerificationRequestsTable.status, "pending"),
      ),
    )
    .returning({
      id: datingGovernmentIdVerificationRequestsTable.id,
      evidenceObjectPath:
        datingGovernmentIdVerificationRequestsTable.evidenceObjectPath,
    });

  if (!cancelled) return false;
  if (cancelled.evidenceObjectPath) {
    await deleteDatingGovernmentIdEvidence(
      cancelled.id,
      cancelled.evidenceObjectPath,
    );
  }
  return true;
}

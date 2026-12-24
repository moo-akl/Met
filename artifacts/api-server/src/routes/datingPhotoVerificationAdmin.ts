import { Router, type Request, type RequestHandler } from "express";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";

import {
  datingPhotoVerificationRequestsTable,
  datingProfilePhotosTable,
  db,
  profilesTable,
} from "@workspace/db";
import {
  createDatingPhotoFingerprint,
  deleteDatingPhotoVerificationEvidence,
  getDatingVerificationPhotoSet,
} from "../lib/datingPhotoVerification";
import { adminStorage } from "../lib/firebaseAdmin";
import { sendPushWithStatus } from "../lib/push";
import { getDatingPushCopy } from "../lib/datingPushCopy";
import { recalcUserRating } from "../lib/reviewRecalc";

const DecisionBody = z
  .object({
    decision: z.enum(["approve", "reject"]),
    reason: z.string().trim().max(240).optional(),
  })
  .strict();

const VALID_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "cancelled",
  "stale",
] as const;

type RequestStatus = (typeof VALID_STATUSES)[number];

type ReviewRow = {
  id: number;
  uid: string;
  status: RequestStatus;
  photoFingerprint: string;
  evidenceObjectPath: string | null;
  submittedAt: Date;
  decidedAt: Date | null;
  decisionNote: string | null;
  displayName: string | null;
};

async function getCurrentProfiles(uids: string[]) {
  if (uids.length === 0) return new Map<string, { displayName: string; photos: string[] }>();

  const [profiles, photos] = await Promise.all([
    db
      .select({
        uid: profilesTable.uid,
        displayName: profilesTable.displayName,
        photoUrl: profilesTable.photoUrl,
      })
      .from(profilesTable)
      .where(inArray(profilesTable.uid, uids)),
    db
      .select({
        uid: datingProfilePhotosTable.uid,
        photoUrl: datingProfilePhotosTable.photoUrl,
        position: datingProfilePhotosTable.position,
        createdAt: datingProfilePhotosTable.createdAt,
      })
      .from(datingProfilePhotosTable)
      .where(inArray(datingProfilePhotosTable.uid, uids))
      .orderBy(
        datingProfilePhotosTable.position,
        datingProfilePhotosTable.createdAt,
      ),
  ]);

  const galleryByUid = new Map<string, string[]>();
  for (const photo of photos) {
    const list = galleryByUid.get(photo.uid) ?? [];
    list.push(photo.photoUrl);
    galleryByUid.set(photo.uid, list);
  }
  return new Map(
    profiles.map((profile) => [
      profile.uid,
      {
        displayName: profile.displayName?.trim() || "Met member",
        photos:
          galleryByUid.get(profile.uid) ??
          (profile.photoUrl ? [profile.photoUrl] : []),
      },
    ]),
  );
}

async function toAdminItems(rows: ReviewRow[]) {
  const currentByUid = await getCurrentProfiles([
    ...new Set(rows.map((row) => row.uid)),
  ]);
  return rows.map((row) => {
    const current = currentByUid.get(row.uid) ?? {
      displayName: "Deleted member",
      photos: [],
    };
    return {
      id: row.id,
      uid: row.uid,
      displayName: current.displayName,
      status: row.status,
      submittedAt: row.submittedAt.toISOString(),
      decidedAt: row.decidedAt?.toISOString() ?? null,
      decisionNote: row.decisionNote,
      currentPhotos: current.photos,
      photosChanged:
        createDatingPhotoFingerprint(current.photos) !== row.photoFingerprint,
      cleanupPending: Boolean(row.evidenceObjectPath && row.status !== "pending"),
    };
  });
}

function parseRequestId(value: string): number | null {
  if (!/^[1-9]\d{0,8}$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

async function getReviewRow(id: number): Promise<ReviewRow | null> {
  const [row] = await db
    .select({
      id: datingPhotoVerificationRequestsTable.id,
      uid: datingPhotoVerificationRequestsTable.uid,
      status: datingPhotoVerificationRequestsTable.status,
      photoFingerprint: datingPhotoVerificationRequestsTable.photoFingerprint,
      evidenceObjectPath:
        datingPhotoVerificationRequestsTable.evidenceObjectPath,
      submittedAt: datingPhotoVerificationRequestsTable.submittedAt,
      decidedAt: datingPhotoVerificationRequestsTable.decidedAt,
      decisionNote: datingPhotoVerificationRequestsTable.decisionNote,
      displayName: profilesTable.displayName,
    })
    .from(datingPhotoVerificationRequestsTable)
    .leftJoin(
      profilesTable,
      eq(datingPhotoVerificationRequestsTable.uid, profilesTable.uid),
    )
    .where(eq(datingPhotoVerificationRequestsTable.id, id))
    .limit(1);
  return (row as ReviewRow | undefined) ?? null;
}

export function createDatingPhotoVerificationAdminRouter(
  requireAdminSession: RequestHandler,
  getAdminActorUid: (req: Request) => string | null,
) {
  const router = Router();
  router.use(requireAdminSession);

  router.get("/", async (req, res): Promise<void> => {
    res.set("Cache-Control", "private, no-store, max-age=0");
    const requestedStatus =
      typeof req.query.status === "string" ? req.query.status : "pending";
    if (
      requestedStatus !== "all" &&
      !VALID_STATUSES.includes(requestedStatus as RequestStatus)
    ) {
      res.status(400).json({ message: "Invalid request status." });
      return;
    }
    const rows =
      requestedStatus === "all"
        ? await db
            .select({
              id: datingPhotoVerificationRequestsTable.id,
              uid: datingPhotoVerificationRequestsTable.uid,
              status: datingPhotoVerificationRequestsTable.status,
              photoFingerprint:
                datingPhotoVerificationRequestsTable.photoFingerprint,
              evidenceObjectPath:
                datingPhotoVerificationRequestsTable.evidenceObjectPath,
              submittedAt: datingPhotoVerificationRequestsTable.submittedAt,
              decidedAt: datingPhotoVerificationRequestsTable.decidedAt,
              decisionNote: datingPhotoVerificationRequestsTable.decisionNote,
              displayName: profilesTable.displayName,
            })
            .from(datingPhotoVerificationRequestsTable)
            .leftJoin(
              profilesTable,
              eq(datingPhotoVerificationRequestsTable.uid, profilesTable.uid),
            )
            .orderBy(desc(datingPhotoVerificationRequestsTable.submittedAt))
            .limit(300)
        : await db
            .select({
              id: datingPhotoVerificationRequestsTable.id,
              uid: datingPhotoVerificationRequestsTable.uid,
              status: datingPhotoVerificationRequestsTable.status,
              photoFingerprint:
                datingPhotoVerificationRequestsTable.photoFingerprint,
              evidenceObjectPath:
                datingPhotoVerificationRequestsTable.evidenceObjectPath,
              submittedAt: datingPhotoVerificationRequestsTable.submittedAt,
              decidedAt: datingPhotoVerificationRequestsTable.decidedAt,
              decisionNote: datingPhotoVerificationRequestsTable.decisionNote,
              displayName: profilesTable.displayName,
            })
            .from(datingPhotoVerificationRequestsTable)
            .leftJoin(
              profilesTable,
              eq(datingPhotoVerificationRequestsTable.uid, profilesTable.uid),
            )
            .where(
              eq(
                datingPhotoVerificationRequestsTable.status,
                requestedStatus as RequestStatus,
              ),
            )
            .orderBy(desc(datingPhotoVerificationRequestsTable.submittedAt))
            .limit(300);
    res.json(await toAdminItems(rows as ReviewRow[]));
  });

  router.get("/:requestId", async (req, res): Promise<void> => {
    res.set("Cache-Control", "private, no-store, max-age=0");
    const id = parseRequestId(req.params.requestId);
    if (id === null) {
      res.status(404).json({ message: "Verification request not found." });
      return;
    }
    const row = await getReviewRow(id);
    if (!row) {
      res.status(404).json({ message: "Verification request not found." });
      return;
    }
    let evidenceUrl: string | null = null;
    const [stored] = await db
      .select({
        evidenceObjectPath:
          datingPhotoVerificationRequestsTable.evidenceObjectPath,
      })
      .from(datingPhotoVerificationRequestsTable)
      .where(eq(datingPhotoVerificationRequestsTable.id, id))
      .limit(1);
    if (row.status === "pending" && stored?.evidenceObjectPath) {
      try {
        [evidenceUrl] = await adminStorage()
          .bucket()
          .file(stored.evidenceObjectPath)
          .getSignedUrl({
            version: "v4",
            action: "read",
            expires: Date.now() + 60_000,
          });
      } catch (error) {
        req.log?.error?.(
          { error, requestId: id },
          "Could not create private Dating selfie review URL",
        );
        res.status(503).json({ message: "Private review image is unavailable." });
        return;
      }
    }
    const [item] = await toAdminItems([row]);
    res.json({ ...item, evidenceUrl });
  });

  router.post("/:requestId/decision", async (req, res): Promise<void> => {
    const id = parseRequestId(req.params.requestId);
    const parsed = DecisionBody.safeParse(req.body);
    if (id === null) {
      res.status(404).json({ message: "Verification request not found." });
      return;
    }
    if (
      !parsed.success ||
      (parsed.data.decision === "reject" &&
        (parsed.data.reason?.length ?? 0) < 4)
    ) {
      res.status(400).json({
        message: "Choose a decision and include a clear reason when rejecting.",
      });
      return;
    }
    const actorUid = getAdminActorUid(req);
    if (!actorUid) {
      res.status(401).json({ message: "Admin sign-in required." });
      return;
    }

    const row = await getReviewRow(id);
    if (!row) {
      res.status(404).json({ message: "Verification request not found." });
      return;
    }
    if (row.status !== "pending") {
      res.status(409).json({ message: "This request has already been decided." });
      return;
    }
    const decidedAt = new Date();
    const decisionResult = await db.transaction(async (tx) => {
      await tx.execute(sql`
        SELECT pg_advisory_xact_lock(hashtextextended(${row.uid}, 0))
      `);
      if (parsed.data.decision === "approve") {
        const current = await getDatingVerificationPhotoSet(row.uid);
        if (
          current.urls.length === 0 ||
          current.fingerprint !== row.photoFingerprint
        ) {
          return { kind: "photos-changed" as const };
        }
      }
      const [updated] = await tx
        .update(datingPhotoVerificationRequestsTable)
        .set({
          status: parsed.data.decision === "approve" ? "approved" : "rejected",
          decisionNote:
            parsed.data.decision === "reject"
              ? parsed.data.reason!.trim()
              : parsed.data.reason?.trim() || null,
          decidedBy: actorUid,
          decidedAt,
        })
        .where(
          and(
            eq(datingPhotoVerificationRequestsTable.id, id),
            eq(datingPhotoVerificationRequestsTable.status, "pending"),
          ),
        )
        .returning({
          id: datingPhotoVerificationRequestsTable.id,
          evidenceObjectPath:
            datingPhotoVerificationRequestsTable.evidenceObjectPath,
        });
      return updated
        ? { kind: "decided" as const, updated }
        : { kind: "already-decided" as const };
    });
    if (decisionResult.kind === "photos-changed") {
      res.status(409).json({
        message:
          "The Dating photos changed after submission. Ask the user for a new selfie.",
      });
      return;
    }
    const updated =
      decisionResult.kind === "decided" ? decisionResult.updated : null;
    if (!updated) {
      res.status(409).json({ message: "This request has already been decided." });
      return;
    }

    if (updated.evidenceObjectPath) {
      try {
        await deleteDatingPhotoVerificationEvidence(
          updated.id,
          updated.evidenceObjectPath,
        );
      } catch (error) {
        req.log?.error?.(
          { error, requestId: id },
          "Private Dating selfie deletion needs retry",
        );
      }
    }
    try {
      await recalcUserRating(row.uid);
    } catch (error) {
      req.log?.error?.(
        { error, requestId: id, uid: row.uid },
        "Dating photo decision trust-score refresh failed",
      );
    }
    try {
      const [recipient] = await db
        .select({
          pushToken: profilesTable.pushToken,
          notificationPrefs: profilesTable.notificationPrefs,
          preferredLocale: profilesTable.preferredLocale,
        })
        .from(profilesTable)
        .where(eq(profilesTable.uid, row.uid))
        .limit(1);
      if (
        recipient?.pushToken &&
        recipient.notificationPrefs?.notifyDatingActivity !== false
      ) {
        const decision = parsed.data.decision === "approve"
          ? "photoVerificationApproved"
          : "photoVerificationRejected";
        await sendPushWithStatus(recipient.pushToken, {
          ...getDatingPushCopy(decision, recipient.preferredLocale),
          data: {
            type: "dating_photo_verification_decision",
          },
        });
      }
    } catch (error) {
      req.log?.warn?.(
        { error, requestId: id },
        "Dating photo decision notification could not be sent",
      );
    }
    const decided = await getReviewRow(id);
    const [item] = decided ? await toAdminItems([decided]) : [];
    res.set("Cache-Control", "private, no-store, max-age=0").json(item);
  });

  router.delete("/:requestId/evidence", async (req, res): Promise<void> => {
    const id = parseRequestId(req.params.requestId);
    if (id === null) {
      res.status(404).json({ message: "Verification request not found." });
      return;
    }
    const [row] = await db
      .select({
        status: datingPhotoVerificationRequestsTable.status,
        evidenceObjectPath:
          datingPhotoVerificationRequestsTable.evidenceObjectPath,
      })
      .from(datingPhotoVerificationRequestsTable)
      .where(eq(datingPhotoVerificationRequestsTable.id, id))
      .limit(1);
    if (!row || !row.evidenceObjectPath) {
      res.status(404).json({ message: "Private evidence is already removed." });
      return;
    }
    if (row.status === "pending") {
      res.status(409).json({
        message: "Evidence cannot be removed while a request is pending.",
      });
      return;
    }
    try {
      await deleteDatingPhotoVerificationEvidence(id, row.evidenceObjectPath);
      res.status(204).send();
    } catch (error) {
      req.log?.error?.({ error, requestId: id }, "Private selfie cleanup retry failed");
      res.status(503).json({ message: "Private evidence cleanup failed." });
    }
  });

  return router;
}

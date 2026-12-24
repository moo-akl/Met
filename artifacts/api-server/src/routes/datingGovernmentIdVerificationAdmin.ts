import { Router, type Request, type RequestHandler } from "express";
import { and, desc, eq, inArray, sql } from "drizzle-orm";

import {
  DecideDatingGovernmentIdVerificationBody,
  DecideDatingGovernmentIdVerificationResponse,
  GetDatingGovernmentIdVerificationReviewResponse,
  ListDatingGovernmentIdVerificationsResponse,
} from "@workspace/api-zod";
import {
  datingGovernmentIdVerificationRequestsTable,
  datingProfilePhotosTable,
  datingProfilesTable,
  db,
  profilesTable,
} from "@workspace/db";
import {
  createDatingGovernmentIdProfileFingerprint,
  deleteDatingGovernmentIdEvidence,
  getDatingGovernmentIdProfileSnapshot,
} from "../lib/datingGovernmentIdVerification";
import { createDatingPhotoFingerprint } from "../lib/datingPhotoVerification";
import { ageOnDate } from "../lib/datingMatching";
import { adminStorage } from "../lib/firebaseAdmin";
import { getDatingPushCopy } from "../lib/datingPushCopy";
import { sendPushWithStatus } from "../lib/push";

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
  profileFingerprint: string;
  evidenceObjectPath: string | null;
  submittedAt: Date;
  decidedAt: Date | null;
  decisionNote: string | null;
  displayName: string | null;
};

async function getCurrentProfiles(uids: string[]) {
  if (uids.length === 0) return new Map();
  const [profiles, photos] = await Promise.all([
    db
      .select({
        uid: profilesTable.uid,
        displayName: profilesTable.displayName,
        photoUrl: profilesTable.photoUrl,
        birthDate: datingProfilesTable.birthDate,
      })
      .from(profilesTable)
      .leftJoin(datingProfilesTable, eq(profilesTable.uid, datingProfilesTable.uid))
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
    const current = galleryByUid.get(photo.uid) ?? [];
    current.push(photo.photoUrl);
    galleryByUid.set(photo.uid, current);
  }

  return new Map(
    profiles.map((profile) => {
      const currentPhotos =
        galleryByUid.get(profile.uid) ??
        (profile.photoUrl ? [profile.photoUrl] : []);
      const photoFingerprint = createDatingPhotoFingerprint(currentPhotos);
      return [
        profile.uid,
        {
          displayName: profile.displayName?.trim() || "Met member",
          currentPhotos,
          profileAge: profile.birthDate
            ? ageOnDate(profile.birthDate, new Date())
            : null,
          profileBirthDate: profile.birthDate,
          profileFingerprint: createDatingGovernmentIdProfileFingerprint(
            photoFingerprint,
            profile.birthDate,
          ),
        },
      ];
    }),
  );
}

async function toAdminItems(rows: ReviewRow[]) {
  const currentByUid = await getCurrentProfiles([
    ...new Set(rows.map((row) => row.uid)),
  ]);
  return rows.map((row) => {
    const current = currentByUid.get(row.uid) ?? {
      displayName: "Deleted member",
      currentPhotos: [],
      profileAge: null,
      profileBirthDate: null,
      profileFingerprint: "",
    };
    return {
      id: row.id,
      uid: row.uid,
      displayName: current.displayName,
      status: row.status,
      submittedAt: row.submittedAt.toISOString(),
      decidedAt: row.decidedAt?.toISOString() ?? null,
      decisionNote: row.decisionNote,
      currentPhotos: current.currentPhotos,
      profileAge: current.profileAge,
      profileBirthDate: current.profileBirthDate,
      profileChanged: current.profileFingerprint !== row.profileFingerprint,
      cleanupPending: Boolean(
        row.evidenceObjectPath && row.status !== "pending",
      ),
    };
  });
}

function parseRequestId(value: string | string[]): number | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !/^[1-9]\d{0,8}$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) ? id : null;
}

async function getReviewRow(id: number): Promise<ReviewRow | null> {
  const [row] = await db
    .select({
      id: datingGovernmentIdVerificationRequestsTable.id,
      uid: datingGovernmentIdVerificationRequestsTable.uid,
      status: datingGovernmentIdVerificationRequestsTable.status,
      profileFingerprint:
        datingGovernmentIdVerificationRequestsTable.profileFingerprint,
      evidenceObjectPath:
        datingGovernmentIdVerificationRequestsTable.evidenceObjectPath,
      submittedAt: datingGovernmentIdVerificationRequestsTable.submittedAt,
      decidedAt: datingGovernmentIdVerificationRequestsTable.decidedAt,
      decisionNote: datingGovernmentIdVerificationRequestsTable.decisionNote,
      displayName: profilesTable.displayName,
    })
    .from(datingGovernmentIdVerificationRequestsTable)
    .leftJoin(
      profilesTable,
      eq(datingGovernmentIdVerificationRequestsTable.uid, profilesTable.uid),
    )
    .where(eq(datingGovernmentIdVerificationRequestsTable.id, id))
    .limit(1);
  return (row as ReviewRow | undefined) ?? null;
}

export function createDatingGovernmentIdVerificationAdminRouter(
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
    const columns = {
      id: datingGovernmentIdVerificationRequestsTable.id,
      uid: datingGovernmentIdVerificationRequestsTable.uid,
      status: datingGovernmentIdVerificationRequestsTable.status,
      profileFingerprint:
        datingGovernmentIdVerificationRequestsTable.profileFingerprint,
      evidenceObjectPath:
        datingGovernmentIdVerificationRequestsTable.evidenceObjectPath,
      submittedAt: datingGovernmentIdVerificationRequestsTable.submittedAt,
      decidedAt: datingGovernmentIdVerificationRequestsTable.decidedAt,
      decisionNote: datingGovernmentIdVerificationRequestsTable.decisionNote,
      displayName: profilesTable.displayName,
    };
    const query = db
      .select(columns)
      .from(datingGovernmentIdVerificationRequestsTable)
      .leftJoin(
        profilesTable,
        eq(datingGovernmentIdVerificationRequestsTable.uid, profilesTable.uid),
      );
    const rows =
      requestedStatus === "all"
        ? await query
            .orderBy(desc(datingGovernmentIdVerificationRequestsTable.submittedAt))
            .limit(300)
        : await query
            .where(
              eq(
                datingGovernmentIdVerificationRequestsTable.status,
                requestedStatus as RequestStatus,
              ),
            )
            .orderBy(desc(datingGovernmentIdVerificationRequestsTable.submittedAt))
            .limit(300);
    res.json(
      ListDatingGovernmentIdVerificationsResponse.parse(
        await toAdminItems(rows as ReviewRow[]),
      ),
    );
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
    if (row.status === "pending" && row.evidenceObjectPath) {
      if (!row.evidenceObjectPath.startsWith("dating-government-id-verification/")) {
        res.status(503).json({ message: "Private review image is unavailable." });
        return;
      }
      try {
        [evidenceUrl] = await adminStorage()
          .bucket()
          .file(row.evidenceObjectPath)
          .getSignedUrl({
            version: "v4",
            action: "read",
            expires: Date.now() + 60_000,
          });
      } catch (error) {
        req.log?.error?.(
          { error, requestId: id },
          "Could not create private government-ID review URL",
        );
        res.status(503).json({ message: "Private review image is unavailable." });
        return;
      }
    }
    const [item] = await toAdminItems([row]);
    res.json(
      GetDatingGovernmentIdVerificationReviewResponse.parse({
        ...item,
        evidenceUrl,
      }),
    );
  });

  router.post("/:requestId/decision", async (req, res): Promise<void> => {
    const id = parseRequestId(req.params.requestId);
    const parsed = DecideDatingGovernmentIdVerificationBody.safeParse(req.body);
    if (id === null) {
      res.status(404).json({ message: "Verification request not found." });
      return;
    }
    if (
      !parsed.success ||
      (parsed.data.decision === "reject" &&
        (parsed.data.reason?.trim().length ?? 0) < 4) ||
      /\d{5,}/.test(parsed.data?.reason ?? "")
    ) {
      res.status(400).json({
        message:
          "Choose a decision, add a clear rejection reason, and do not include document numbers.",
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
        if (
          !row.evidenceObjectPath ||
          !row.evidenceObjectPath.startsWith(
            "dating-government-id-verification/",
          )
        ) {
          return { kind: "evidence-unavailable" as const };
        }
        const [evidenceExists] = await adminStorage()
          .bucket()
          .file(row.evidenceObjectPath)
          .exists();
        if (!evidenceExists) {
          return { kind: "evidence-unavailable" as const };
        }
        const current = await getDatingGovernmentIdProfileSnapshot(row.uid);
        if (
          current.urls.length === 0 ||
          current.fingerprint !== row.profileFingerprint ||
          current.profileAge === null ||
          current.profileAge < 18
        ) {
          return { kind: "profile-changed" as const };
        }
      }

      const [updated] = await tx
        .update(datingGovernmentIdVerificationRequestsTable)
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
            eq(datingGovernmentIdVerificationRequestsTable.id, id),
            eq(datingGovernmentIdVerificationRequestsTable.status, "pending"),
          ),
        )
        .returning({
          id: datingGovernmentIdVerificationRequestsTable.id,
          uid: datingGovernmentIdVerificationRequestsTable.uid,
          evidenceObjectPath:
            datingGovernmentIdVerificationRequestsTable.evidenceObjectPath,
        });
      if (!updated) return { kind: "already-decided" as const };

      return { kind: "decided" as const, updated };
    });

    if (decisionResult.kind === "profile-changed") {
      res.status(409).json({
        message:
          "The Dating profile age or photos changed after submission. Ask the user to submit again.",
      });
      return;
    }
    if (decisionResult.kind === "evidence-unavailable") {
      res.status(409).json({
        message:
          "The private ID image is not available. Do not approve this request; ask the user to submit again.",
      });
      return;
    }
    if (decisionResult.kind !== "decided") {
      res.status(409).json({ message: "This request has already been decided." });
      return;
    }

    if (decisionResult.updated.evidenceObjectPath) {
      try {
        await deleteDatingGovernmentIdEvidence(
          decisionResult.updated.id,
          decisionResult.updated.evidenceObjectPath,
        );
      } catch (error) {
        req.log?.error?.(
          { error, requestId: id },
          "Private government-ID deletion needs retry",
        );
      }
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
        const decision =
          parsed.data.decision === "approve"
            ? "governmentIdVerificationApproved"
            : "governmentIdVerificationRejected";
        await sendPushWithStatus(recipient.pushToken, {
          ...getDatingPushCopy(decision, recipient.preferredLocale),
          data: { type: "dating_government_id_verification_decision" },
        });
      }
    } catch (error) {
      req.log?.warn?.(
        { error, requestId: id },
        "Government-ID review notification could not be sent",
      );
    }

    const decided = await getReviewRow(id);
    const [item] = decided ? await toAdminItems([decided]) : [];
    if (!item) {
      res.status(404).json({ message: "Verification request not found." });
      return;
    }
    res
      .set("Cache-Control", "private, no-store, max-age=0")
      .json(DecideDatingGovernmentIdVerificationResponse.parse(item));
  });

  router.delete("/:requestId/evidence", async (req, res): Promise<void> => {
    const id = parseRequestId(req.params.requestId);
    if (id === null) {
      res.status(404).json({ message: "Verification request not found." });
      return;
    }
    const [row] = await db
      .select({
        status: datingGovernmentIdVerificationRequestsTable.status,
        evidenceObjectPath:
          datingGovernmentIdVerificationRequestsTable.evidenceObjectPath,
      })
      .from(datingGovernmentIdVerificationRequestsTable)
      .where(eq(datingGovernmentIdVerificationRequestsTable.id, id))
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
      await deleteDatingGovernmentIdEvidence(id, row.evidenceObjectPath);
      res.status(204).send();
    } catch (error) {
      req.log?.error?.(
        { error, requestId: id },
        "Private government-ID cleanup retry failed",
      );
      res.status(503).json({ message: "Private evidence cleanup failed." });
    }
  });

  return router;
}

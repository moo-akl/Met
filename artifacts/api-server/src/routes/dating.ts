import { Router, type IRouter } from "express";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import {
  BlockDatingUserBody,
  GetDatingGovernmentIdVerificationResponse,
  GetDatingCandidatesResponse,
  GetDatingBlocksResponse,
  GetDatingMatchesResponse,
  GetDatingProfileResponse,
  ReportDatingUserResponse,
  SwipeDatingCandidateResponse,
  GetDatingCandidatesQueryParams,
  ReportDatingUserBody,
  SaveDatingProfileBody,
  SwipeDatingCandidateBody,
  UndoLatestDatingPassBody,
  UndoLatestDatingPassResponse,
  UpdateDatingStatusBody,
  SubmitDatingGovernmentIdVerificationBody,
  SubmitDatingGovernmentIdVerificationResponse,
} from "@workspace/api-zod";
import {
  datingBlocksTable,
  datingEntitlementEventsTable,
  datingGovernmentIdVerificationRequestsTable,
  datingMatchesTable,
  datingNearbyNoticesTable,
  datingPhotoVerificationRequestsTable,
  datingPresenceTable,
  datingProfilePhotosTable,
  datingProfilesTable,
  datingSwipesTable,
  db,
  profilesTable,
  subscriptionsTable,
  userStatsTable,
  userReportsTable,
} from "@workspace/db";
import { requireUid } from "../middlewares/requireUid";
import { createUserRateLimiter } from "../middlewares/rateLimit";
import { adminDb, adminStorage } from "../lib/firebaseAdmin";
import { moderateImage } from "../lib/contentModeration";
import { sendPushWithStatus } from "../lib/push";
import {
  ageOnDate,
  approximateDistanceKm,
  isDistanceOver100Km,
  isPlausibleDatingLocationChange,
  isAdultBirthDate,
  roundDatingCoordinate,
} from "../lib/datingMatching";
import {
  ensureDatingMatchMirror,
  removeDatingMatchMirror,
} from "../lib/datingMirror";
import { getEffectiveMembershipTier } from "../lib/communityEventCreationQuota";
import {
  buildDatingEntitlementState,
  DATING_FREE_PHOTO_LIMIT,
  canUploadDatingPhoto,
  getDatingPhotoLimit,
  DATING_DAILY_WINDOW_MS,
  DATING_FREE_DAILY_LIKE_LIMIT,
  DATING_PAID_DAILY_PASS_REWINDS,
  DATING_PAID_PASS_LOOKBACK_MS,
  DATING_PASS_UNDO_WINDOW_MS,
  DATING_SPOTLIGHT_COOLDOWN_MS,
  DATING_SPOTLIGHT_DURATION_MS,
  isDatingPaidTier,
} from "../lib/datingEntitlements";
import { getDatingPushCopy } from "../lib/datingPushCopy";
import {
  cancelPendingDatingPhotoVerification,
  createDatingPhotoFingerprint,
  deleteDatingPhotoVerificationEvidence,
  getDatingPhotoVerificationState,
  getDatingVerificationPhotoSet,
  invalidateStaleDatingPhotoApprovals,
} from "../lib/datingPhotoVerification";
import {
  cancelPendingDatingGovernmentIdVerification,
  createDatingGovernmentIdProfileFingerprint,
  deleteDatingGovernmentIdEvidence,
  getDatingGovernmentIdProfileSnapshot,
  getDatingGovernmentIdVerificationState,
  invalidateStaleDatingGovernmentIdApprovals,
} from "../lib/datingGovernmentIdVerification";
import { recalcUserRating } from "../lib/reviewRecalc";

const router: IRouter = Router();
const datingSwipeLimit = createUserRateLimiter({
  name: "dating-swipe",
  max: 120,
  windowMs: 60 * 60_000,
});
const datingSwipeUndoLimit = createUserRateLimiter({
  name: "dating-swipe-undo",
  max: 10,
  windowMs: 60 * 60_000,
});
const datingDiscoveryLimit = createUserRateLimiter({
  name: "dating-discovery",
  max: 120,
  windowMs: 60 * 60_000,
});
const datingBlockLimit = createUserRateLimiter({
  name: "dating-block",
  max: 20,
  windowMs: 60 * 60_000,
});
const datingBlockListLimit = createUserRateLimiter({
  name: "dating-block-list",
  max: 60,
  windowMs: 60 * 60_000,
});
const datingUnmatchLimit = createUserRateLimiter({
  name: "dating-unmatch",
  max: 20,
  windowMs: 60 * 60_000,
});
const datingReportLimit = createUserRateLimiter({
  name: "dating-report",
  max: 10,
  windowMs: 60 * 60_000,
});
const datingPhotoUploadLimit = createUserRateLimiter({
  name: "dating-photo-upload",
  max: 8,
  windowMs: 60 * 60_000,
});
const datingPhotoVerificationSubmitLimit = createUserRateLimiter({
  name: "dating-photo-verification-submit",
  max: 3,
  windowMs: 24 * 60 * 60_000,
});
const datingPhotoVerificationStatusLimit = createUserRateLimiter({
  name: "dating-photo-verification-status",
  max: 120,
  windowMs: 60 * 60_000,
});
const datingGovernmentIdVerificationSubmitLimit = createUserRateLimiter({
  name: "dating-government-id-verification-submit",
  max: 3,
  windowMs: 24 * 60 * 60_000,
});
const datingGovernmentIdVerificationStatusLimit = createUserRateLimiter({
  name: "dating-government-id-verification-status",
  max: 120,
  windowMs: 60 * 60_000,
});

const EMPTY_STATE = {
  hasProfile: false,
  isActive: false,
  birthDate: null,
  age: null,
  gender: null,
  interestedIn: [],
  minAge: 18,
  maxAge: 99,
  bio: null,
  maxDistanceKm: 50,
  prompts: [],
  photos: [],
};

const DatingPhotoUploadBody = z.object({
  base64: z.string().min(64).max(8 * 1024 * 1024),
});
const DatingPhotoVerificationSubmitBody = z.object({
  base64: z.string().min(64).max(5 * 1024 * 1024),
  consent: z.literal(true),
});

function datingImageType(buffer: Buffer): "jpeg" | "png" | null {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "jpeg";
  }
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return "png";
  }
  return null;
}

async function getDatingProfilePhotos(uid: string) {
  return db
    .select({
      id: datingProfilePhotosTable.id,
      photoUrl: datingProfilePhotosTable.photoUrl,
      position: datingProfilePhotosTable.position,
    })
    .from(datingProfilePhotosTable)
    .where(eq(datingProfilePhotosTable.uid, uid))
    .orderBy(
      asc(datingProfilePhotosTable.position),
      asc(datingProfilePhotosTable.createdAt),
    );
}

async function addDatingCandidateDetails<
  T extends { uid: string; photoUrl: string | null },
>(candidates: T[]) {
  if (candidates.length === 0) return [];
  const uids = [...new Set(candidates.map((candidate) => candidate.uid))];
  const [photos, profileRows, verificationRows] = await Promise.all([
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
        asc(datingProfilePhotosTable.position),
        asc(datingProfilePhotosTable.createdAt),
      ),
    db
      .select({
        uid: datingProfilesTable.uid,
        prompts: datingProfilesTable.prompts,
        birthDate: datingProfilesTable.birthDate,
      })
      .from(datingProfilesTable)
      .where(inArray(datingProfilesTable.uid, uids)),
    db
      .select({
        uid: datingPhotoVerificationRequestsTable.uid,
        photoFingerprint:
          datingPhotoVerificationRequestsTable.photoFingerprint,
      })
      .from(datingPhotoVerificationRequestsTable)
      .where(
        and(
          inArray(datingPhotoVerificationRequestsTable.uid, uids),
          eq(datingPhotoVerificationRequestsTable.status, "approved"),
        ),
      ),
  ]);
  const governmentIdRows = await db
    .select({
      uid: datingGovernmentIdVerificationRequestsTable.uid,
      profileFingerprint:
        datingGovernmentIdVerificationRequestsTable.profileFingerprint,
    })
    .from(datingGovernmentIdVerificationRequestsTable)
    .where(
      and(
        inArray(datingGovernmentIdVerificationRequestsTable.uid, uids),
        eq(datingGovernmentIdVerificationRequestsTable.status, "approved"),
      ),
    );
  const photosByUid = new Map<string, string[]>();
  for (const photo of photos) {
    const current = photosByUid.get(photo.uid) ?? [];
    current.push(photo.photoUrl);
    photosByUid.set(photo.uid, current);
  }
  const profilesByUid = new Map(profileRows.map((profile) => [profile.uid, profile]));
  const promptsByUid = new Map(
    profileRows.map((profile) => [profile.uid, profile.prompts ?? []]),
  );
  const approvedFingerprintsByUid = new Map<string, Set<string>>();
  for (const row of verificationRows) {
    const fingerprints =
      approvedFingerprintsByUid.get(row.uid) ?? new Set<string>();
    fingerprints.add(row.photoFingerprint);
    approvedFingerprintsByUid.set(row.uid, fingerprints);
  }
  const approvedGovernmentIdFingerprintsByUid = new Map<
    string,
    Set<string>
  >();
  for (const row of governmentIdRows) {
    const fingerprints =
      approvedGovernmentIdFingerprintsByUid.get(row.uid) ?? new Set<string>();
    fingerprints.add(row.profileFingerprint);
    approvedGovernmentIdFingerprintsByUid.set(row.uid, fingerprints);
  }
  return candidates.map((candidate) => ({
    ...candidate,
    photoUrls:
      photosByUid.get(candidate.uid) ??
      (candidate.photoUrl ? [candidate.photoUrl] : []),
    prompts: promptsByUid.get(candidate.uid) ?? [],
    isPhotoVerified: (
      approvedFingerprintsByUid.get(candidate.uid) ?? new Set<string>()
    ).has(
      createDatingPhotoFingerprint(
        photosByUid.get(candidate.uid) ??
          (candidate.photoUrl ? [candidate.photoUrl] : []),
      ),
    ),
    isGovernmentIdReviewed: (() => {
      const currentPhotos =
        photosByUid.get(candidate.uid) ??
        (candidate.photoUrl ? [candidate.photoUrl] : []);
      const profile = profilesByUid.get(candidate.uid);
      return (
        approvedGovernmentIdFingerprintsByUid.get(candidate.uid) ??
        new Set<string>()
      ).has(
          createDatingGovernmentIdProfileFingerprint(
            createDatingPhotoFingerprint(currentPhotos),
            profile?.birthDate ?? null,
          ),
        );
    })(),
  }));
}

async function notifyDatingNearby(uid: string, candidateUids: string[], now: Date) {
  if (candidateUids.length === 0) return;
  const peers = await db
    .select({
      uid: profilesTable.uid,
      pushToken: profilesTable.pushToken,
      notificationPrefs: profilesTable.notificationPrefs,
      preferredLocale: profilesTable.preferredLocale,
    })
    .from(profilesTable)
    .where(inArray(profilesTable.uid, candidateUids));
  const peersByUid = new Map(peers.map((peer) => [peer.uid, peer]));
  const retryAfter = new Date(now.getTime() - 24 * 60 * 60_000);

  await Promise.all(
    candidateUids.map(async (peerUid) => {
      const peer = peersByUid.get(peerUid);
      if (
        !peer?.pushToken ||
        peer.notificationPrefs?.notifyDatingActivity === false
      ) {
        return;
      }
      const uidA = uid < peerUid ? uid : peerUid;
      const uidB = uid < peerUid ? peerUid : uid;
      const claimed = await db
        .insert(datingNearbyNoticesTable)
        .values({ uidA, uidB, lastSentAt: now })
        .onConflictDoUpdate({
          target: [datingNearbyNoticesTable.uidA, datingNearbyNoticesTable.uidB],
          set: { lastSentAt: now },
          setWhere: sql`${datingNearbyNoticesTable.lastSentAt} <= ${retryAfter}`,
        })
        .returning({
          uidA: datingNearbyNoticesTable.uidA,
        });
      if (claimed.length === 0) return;

      const copy = getDatingPushCopy("nearby", peer.preferredLocale);
      const result = await sendPushWithStatus(peer.pushToken, {
        ...copy,
        data: { type: "dating_nearby" },
      });
      if (!result.sent) {
        await db
          .delete(datingNearbyNoticesTable)
          .where(
            and(
              eq(datingNearbyNoticesTable.uidA, uidA),
              eq(datingNearbyNoticesTable.uidB, uidB),
              eq(datingNearbyNoticesTable.lastSentAt, now),
            ),
          );
      }
    }),
  );
}

function toDateOrNull(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const dateValue = value instanceof Date ? value : new Date(value);
  return Number.isFinite(dateValue.getTime()) ? dateValue : null;
}

async function getDatingMembershipTier(
  uid: string,
  accountId: string | undefined,
  now: Date,
): Promise<"free" | "plus" | "pro"> {
  const stableAccountId = accountId ?? uid;
  let [subscription] = await db
    .select({
      tier: subscriptionsTable.tier,
      status: subscriptionsTable.status,
      expiryDate: subscriptionsTable.expiryDate,
    })
    .from(subscriptionsTable)
    .where(eq(subscriptionsTable.accountId, stableAccountId))
    .limit(1);
  if (!subscription) {
    [subscription] = await db
      .select({
        tier: subscriptionsTable.tier,
        status: subscriptionsTable.status,
        expiryDate: subscriptionsTable.expiryDate,
      })
      .from(subscriptionsTable)
      .where(eq(subscriptionsTable.userUid, uid))
      .limit(1);
  }
  return getEffectiveMembershipTier(subscription, now);
}

async function toDatingState(
  profile:
    | typeof datingProfilesTable.$inferSelect
    | undefined,
  uid: string,
  accountId: string | undefined,
) {
  const now = new Date();
  const tier = await getDatingMembershipTier(uid, accountId, now);
  const windowStart = new Date(now.getTime() - DATING_DAILY_WINDOW_MS);
  const stats = await db.execute<{
    likes_used: number | string;
    first_like_at: Date | string | null;
    rewinds_used: number | string;
    spotlight_expires_at: Date | string | null;
    last_spotlight_at: Date | string | null;
  }>(sql`
    SELECT
      (
        SELECT COUNT(*)::int
        FROM dating_swipes
        WHERE actor_uid = ${uid}
          AND direction = 'like'
          AND created_at > ${windowStart}
      ) AS likes_used,
      (
        SELECT MIN(created_at)
        FROM dating_swipes
        WHERE actor_uid = ${uid}
          AND direction = 'like'
          AND created_at > ${windowStart}
      ) AS first_like_at,
      (
        SELECT COUNT(*)::int
        FROM dating_entitlement_events
        WHERE user_uid = ${uid}
          AND event_type = 'pass_rewind'
          AND created_at >= ${windowStart}
      ) AS rewinds_used,
      (
        SELECT expires_at
        FROM dating_entitlement_events
        WHERE user_uid = ${uid}
          AND event_type = 'spotlight'
          AND expires_at > ${now}
        ORDER BY created_at DESC
        LIMIT 1
      ) AS spotlight_expires_at,
      (
        SELECT created_at
        FROM dating_entitlement_events
        WHERE user_uid = ${uid}
          AND event_type = 'spotlight'
          AND created_at >= ${new Date(now.getTime() - DATING_SPOTLIGHT_COOLDOWN_MS)}
        ORDER BY created_at DESC
        LIMIT 1
      ) AS last_spotlight_at
  `);
  const usage = stats.rows[0];
  const benefits = buildDatingEntitlementState({
    tier,
    likesUsed: Number(usage?.likes_used ?? 0),
    firstLikeAt: toDateOrNull(usage?.first_like_at),
    passRewindsUsed: Number(usage?.rewinds_used ?? 0),
    spotlightExpiresAt: toDateOrNull(usage?.spotlight_expires_at),
    lastSpotlightAt: toDateOrNull(usage?.last_spotlight_at),
    now,
  });
  const photos = await getDatingProfilePhotos(uid);
  if (!profile) {
    return GetDatingProfileResponse.parse({
      ...EMPTY_STATE,
      photos,
      photoLimit: getDatingPhotoLimit(tier),
      ...benefits,
    });
  }
  return GetDatingProfileResponse.parse({
    hasProfile: true,
    isActive: profile.isActive,
    birthDate: profile.birthDate,
    age: ageOnDate(profile.birthDate),
    gender: profile.gender,
    interestedIn: profile.interestedIn,
    minAge: profile.minAge,
    maxAge: profile.maxAge,
    bio: profile.bio,
    maxDistanceKm: profile.maxDistanceKm,
    prompts: profile.prompts ?? [],
    photos,
    photoLimit: getDatingPhotoLimit(tier),
    ...benefits,
  });
}

async function syncDatingChatAccess(
  uidA: string,
  uidB: string,
  matchedAt: Date,
): Promise<boolean> {
  try {
    await ensureDatingMatchMirror(uidA, uidB, matchedAt);
    return true;
  } catch {
    return false;
  }
}

router.get("/dating/profile", requireUid, async (req, res): Promise<void> => {
  const [profile] = await db
    .select()
    .from(datingProfilesTable)
    .where(eq(datingProfilesTable.uid, req.uid!))
    .limit(1);
  res.json(await toDatingState(profile, req.uid!, req.accountId));
});

router.get(
  "/dating/photo-verification",
  requireUid,
  datingPhotoVerificationStatusLimit,
  async (req, res): Promise<void> => {
    res.set("Cache-Control", "private, no-store, max-age=0");
    res.json(await getDatingPhotoVerificationState(req.uid!));
  },
);

router.post(
  "/dating/photo-verification",
  requireUid,
  datingPhotoVerificationSubmitLimit,
  async (req, res): Promise<void> => {
    const parsed = DatingPhotoVerificationSubmitBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        message: "A selfie and verification consent are required.",
      });
      return;
    }
    const [profile] = await db
      .select({ uid: datingProfilesTable.uid })
      .from(datingProfilesTable)
      .where(eq(datingProfilesTable.uid, req.uid!))
      .limit(1);
    if (!profile) {
      res.status(403).json({ message: "Set up a Dating profile first." });
      return;
    }

    const buffer = Buffer.from(parsed.data.base64, "base64");
    const isJpeg =
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff;
    if (!isJpeg || buffer.length > 4 * 1024 * 1024) {
      res.status(415).json({
        message: "Take a new selfie using the in-app camera.",
      });
      return;
    }

    const { urls, fingerprint } = await getDatingVerificationPhotoSet(req.uid!);
    if (urls.length === 0) {
      res.status(422).json({
        message: "Add at least one Dating profile photo before verifying.",
      });
      return;
    }

    const uid = req.uid!;
    const requestId = randomUUID();
    const objectPath =
      `dating-photo-verification/${encodeURIComponent(uid)}/${requestId}.jpg`;
    const file = adminStorage().bucket().file(objectPath);
    try {
      await file.save(buffer, {
        resumable: false,
        metadata: {
          contentType: "image/jpeg",
          cacheControl: "private, no-store, max-age=0",
        },
      });
    } catch (error) {
      req.log?.error?.({ error, uid }, "Private Dating selfie upload failed");
      res.status(500).json({ message: "Selfie upload failed. Please try again." });
      return;
    }

    try {
      const result = await db.transaction(async (tx) => {
        await tx.execute(sql`
          SELECT pg_advisory_xact_lock(hashtextextended(${uid}, 0))
        `);
        const [approved] = await tx
          .select({ id: datingPhotoVerificationRequestsTable.id })
          .from(datingPhotoVerificationRequestsTable)
          .where(
            and(
              eq(datingPhotoVerificationRequestsTable.uid, uid),
              eq(datingPhotoVerificationRequestsTable.status, "approved"),
              eq(datingPhotoVerificationRequestsTable.photoFingerprint, fingerprint),
            ),
          )
          .limit(1);
        if (approved) return { kind: "approved" as const };

        const [pending] = await tx
          .select({
            id: datingPhotoVerificationRequestsTable.id,
            evidenceObjectPath:
              datingPhotoVerificationRequestsTable.evidenceObjectPath,
            photoFingerprint:
              datingPhotoVerificationRequestsTable.photoFingerprint,
          })
          .from(datingPhotoVerificationRequestsTable)
          .where(
            and(
              eq(datingPhotoVerificationRequestsTable.uid, uid),
              eq(datingPhotoVerificationRequestsTable.status, "pending"),
            ),
          )
          .limit(1);
        if (pending?.photoFingerprint === fingerprint) {
          return { kind: "pending" as const };
        }
        if (pending) {
          await tx
            .update(datingPhotoVerificationRequestsTable)
            .set({
              status: "stale",
              decidedAt: new Date(),
              decidedBy: "system",
              decisionNote: "Dating photos changed before review.",
            })
            .where(
              and(
                eq(datingPhotoVerificationRequestsTable.id, pending.id),
                eq(datingPhotoVerificationRequestsTable.status, "pending"),
              ),
            );
        }
        const [created] = await tx
          .insert(datingPhotoVerificationRequestsTable)
          .values({
            uid,
            status: "pending",
            evidenceObjectPath: objectPath,
            photoFingerprint: fingerprint,
          })
          .returning({ id: datingPhotoVerificationRequestsTable.id });
        return {
          kind: "created" as const,
          previousId: pending?.id ?? null,
          previousPath: pending?.evidenceObjectPath ?? null,
          id: created.id,
        };
      });

      if (result.kind !== "created") {
        await file.delete().catch(() => {});
        res.status(409).json({
          message:
            result.kind === "approved"
              ? "These Dating photos are already verified."
              : "A selfie is already waiting for review.",
        });
        return;
      }
      if (result.previousId && result.previousPath) {
        try {
          await deleteDatingPhotoVerificationEvidence(
            result.previousId,
            result.previousPath,
          );
        } catch (error) {
          req.log?.warn?.(
            { error, uid, requestId: result.previousId },
            "Old private Dating selfie needs admin cleanup",
          );
        }
      }

      res
        .status(201)
        .set("Cache-Control", "private, no-store, max-age=0")
        .json(await getDatingPhotoVerificationState(uid));
    } catch (error) {
      await file.delete().catch(() => {});
      req.log?.error?.({ error, uid }, "Dating photo verification request failed");
      res.status(500).json({ message: "Selfie submission failed. Please retry." });
    }
  },
);

router.delete(
  "/dating/photo-verification",
  requireUid,
  datingPhotoVerificationStatusLimit,
  async (req, res): Promise<void> => {
    try {
      const cancelled = await cancelPendingDatingPhotoVerification(
        req.uid!,
        "user",
      );
      if (!cancelled) {
        res.status(404).json({ message: "No pending selfie to cancel." });
        return;
      }
      res.status(204).send();
    } catch (error) {
      req.log?.error?.({ error, uid: req.uid }, "Dating selfie cancellation cleanup failed");
      res.status(503).json({
        message: "The request was cancelled, but private cleanup needs a retry.",
      });
    }
  },
);

router.get(
  "/dating/government-id-verification",
  requireUid,
  datingGovernmentIdVerificationStatusLimit,
  async (req, res): Promise<void> => {
    res.set("Cache-Control", "private, no-store, max-age=0");
    res.json(
      GetDatingGovernmentIdVerificationResponse.parse(
        await getDatingGovernmentIdVerificationState(req.uid!),
      ),
    );
  },
);

router.post(
  "/dating/government-id-verification",
  requireUid,
  datingGovernmentIdVerificationSubmitLimit,
  async (req, res): Promise<void> => {
    const parsed = SubmitDatingGovernmentIdVerificationBody.safeParse(req.body);
    if (
      !parsed.success ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(parsed.data.base64)
    ) {
      res.status(400).json({
        message: "A government-ID photo and verification consent are required.",
      });
      return;
    }

    const uid = req.uid!;
    const [profile] = await db
      .select({ uid: datingProfilesTable.uid })
      .from(datingProfilesTable)
      .where(eq(datingProfilesTable.uid, uid))
      .limit(1);
    if (!profile) {
      res.status(403).json({ message: "Set up a Dating profile first." });
      return;
    }

    const buffer = Buffer.from(parsed.data.base64, "base64");
    const isJpeg =
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff;
    if (!isJpeg || buffer.length > 4 * 1024 * 1024) {
      res.status(415).json({
        message: "Capture a clear photo of the front of your government ID.",
      });
      return;
    }

    const { urls, fingerprint } =
      await getDatingGovernmentIdProfileSnapshot(uid);
    if (urls.length === 0) {
      res.status(422).json({
        message: "Add a Dating profile photo before submitting an ID.",
      });
      return;
    }
    await invalidateStaleDatingGovernmentIdApprovals(uid);

    const requestId = randomUUID();
    const objectPath =
      `dating-government-id-verification/${encodeURIComponent(uid)}/${requestId}.jpg`;
    const file = adminStorage().bucket().file(objectPath);
    let createdRequestId: number | null = null;
    let evidenceUploaded = false;
    try {
      const result = await db.transaction(async (tx) => {
        await tx.execute(sql`
          SELECT pg_advisory_xact_lock(hashtextextended(${uid}, 0))
        `);
        const [approved] = await tx
          .select({
            id: datingGovernmentIdVerificationRequestsTable.id,
          })
          .from(datingGovernmentIdVerificationRequestsTable)
          .where(
            and(
              eq(datingGovernmentIdVerificationRequestsTable.uid, uid),
              eq(datingGovernmentIdVerificationRequestsTable.status, "approved"),
              eq(
                datingGovernmentIdVerificationRequestsTable.profileFingerprint,
                fingerprint,
              ),
            ),
          )
          .limit(1);
        if (approved) return { kind: "approved" as const };

        const [pending] = await tx
          .select({
            id: datingGovernmentIdVerificationRequestsTable.id,
            evidenceObjectPath:
              datingGovernmentIdVerificationRequestsTable.evidenceObjectPath,
            profileFingerprint:
              datingGovernmentIdVerificationRequestsTable.profileFingerprint,
          })
          .from(datingGovernmentIdVerificationRequestsTable)
          .where(
            and(
              eq(datingGovernmentIdVerificationRequestsTable.uid, uid),
              eq(datingGovernmentIdVerificationRequestsTable.status, "pending"),
            ),
          )
          .limit(1);
        if (pending?.profileFingerprint === fingerprint) {
          return { kind: "pending" as const };
        }
        if (pending) {
          await tx
            .update(datingGovernmentIdVerificationRequestsTable)
            .set({
              status: "stale",
              decidedAt: new Date(),
              decidedBy: "system",
              decisionNote: "Dating profile age or photos changed before review.",
            })
            .where(
              and(
                eq(datingGovernmentIdVerificationRequestsTable.id, pending.id),
                eq(datingGovernmentIdVerificationRequestsTable.status, "pending"),
              ),
            );
        }
        const [created] = await tx
          .insert(datingGovernmentIdVerificationRequestsTable)
          .values({
            uid,
            status: "pending",
            evidenceObjectPath: objectPath,
            profileFingerprint: fingerprint,
          })
          .returning({
            id: datingGovernmentIdVerificationRequestsTable.id,
          });
        return {
          kind: "created" as const,
          previousId: pending?.id ?? null,
          previousPath: pending?.evidenceObjectPath ?? null,
          id: created.id,
        };
      });

      if (result.kind !== "created") {
        res.status(409).json({
          message:
            result.kind === "approved"
              ? "This ID has already been reviewed for the current Dating photos."
              : "A government-ID request is already waiting for review.",
        });
        return;
      }
      createdRequestId = result.id;

      if (result.previousId && result.previousPath) {
        await deleteDatingGovernmentIdEvidence(
          result.previousId,
          result.previousPath,
        ).catch((error) => {
          req.log?.warn?.(
            { error, uid, requestId: result.previousId },
            "Old private government-ID evidence needs cleanup",
          );
        });
      }

      try {
        await file.save(buffer, {
          resumable: false,
          metadata: {
            contentType: "image/jpeg",
            cacheControl: "private, no-store, max-age=0",
          },
        });
        evidenceUploaded = true;
      } catch (error) {
        await db
          .update(datingGovernmentIdVerificationRequestsTable)
          .set({
            status: "cancelled",
            decidedAt: new Date(),
            decidedBy: "system",
            decisionNote: "Private ID image upload failed.",
          })
          .where(
            and(
              eq(datingGovernmentIdVerificationRequestsTable.id, result.id),
              eq(datingGovernmentIdVerificationRequestsTable.status, "pending"),
            ),
          );
        await deleteDatingGovernmentIdEvidence(result.id, objectPath).catch(
          (cleanupError) => {
            req.log?.error?.(
              { error: cleanupError, uid, requestId: result.id },
              "Failed upload left private ID cleanup pending",
            );
          },
        );
        req.log?.error?.({ error, uid }, "Private government-ID upload failed");
        res.status(500).json({ message: "ID photo upload failed. Please try again." });
        return;
      }

      const [activeRequest] = await db
        .select({
          status: datingGovernmentIdVerificationRequestsTable.status,
          evidenceObjectPath:
            datingGovernmentIdVerificationRequestsTable.evidenceObjectPath,
        })
        .from(datingGovernmentIdVerificationRequestsTable)
        .where(eq(datingGovernmentIdVerificationRequestsTable.id, result.id))
        .limit(1);
      if (
        activeRequest?.status !== "pending" ||
        activeRequest.evidenceObjectPath !== objectPath
      ) {
        try {
          await deleteDatingGovernmentIdEvidence(result.id, objectPath);
        } catch (cleanupError) {
          await db
            .update(datingGovernmentIdVerificationRequestsTable)
            .set({ evidenceObjectPath: objectPath, evidenceDeletedAt: null })
            .where(eq(datingGovernmentIdVerificationRequestsTable.id, result.id))
            .catch(() => {});
          req.log?.error?.(
            { error: cleanupError, uid, requestId: result.id },
            "Cancelled ID upload still needs private cleanup",
          );
        }
        res.status(409).json({
          message: "The request changed while the image was uploading. Please retry.",
        });
        return;
      }

      res
        .status(201)
        .set("Cache-Control", "private, no-store, max-age=0")
        .json(
          SubmitDatingGovernmentIdVerificationResponse.parse(
            await getDatingGovernmentIdVerificationState(uid),
          ),
        );
    } catch (error) {
      if (createdRequestId && !evidenceUploaded) {
        await db
          .update(datingGovernmentIdVerificationRequestsTable)
          .set({
            status: "cancelled",
            decidedAt: new Date(),
            decidedBy: "system",
            decisionNote: "Private ID image upload did not complete.",
          })
          .where(
            and(
              eq(datingGovernmentIdVerificationRequestsTable.id, createdRequestId),
              eq(datingGovernmentIdVerificationRequestsTable.status, "pending"),
            ),
          )
          .catch(() => {});
        await deleteDatingGovernmentIdEvidence(
          createdRequestId,
          objectPath,
        ).catch((cleanupError) => {
          req.log?.error?.(
            { error: cleanupError, uid, requestId: createdRequestId },
            "Failed request still needs private ID cleanup",
          );
        });
      }
      req.log?.error?.({ error, uid }, "Government-ID request failed");
      res.status(500).json({ message: "ID submission failed. Please retry." });
    }
  },
);

router.delete(
  "/dating/government-id-verification",
  requireUid,
  datingGovernmentIdVerificationStatusLimit,
  async (req, res): Promise<void> => {
    try {
      const cancelled = await cancelPendingDatingGovernmentIdVerification(
        req.uid!,
      );
      if (!cancelled) {
        res.status(404).json({ message: "No pending ID request to cancel." });
        return;
      }
      res.status(204).send();
    } catch (error) {
      req.log?.error?.(
        { error, uid: req.uid },
        "Government-ID request cancellation cleanup failed",
      );
      res.status(503).json({
        message: "The request was cancelled, but private cleanup needs a retry.",
      });
    }
  },
);

router.put("/dating/profile", requireUid, async (req, res): Promise<void> => {
  const parsed = SaveDatingProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: parsed.error.message });
    return;
  }
  const body = parsed.data;
  const birthDate = body.birthDate.toISOString().slice(0, 10);
  if (
    !body.confirmAdult ||
    !isAdultBirthDate(birthDate) ||
    body.minAge > body.maxAge
  ) {
    res.status(403).json({ message: "Dating is available to adults 18 and older." });
    return;
  }

  const interests = [...new Set(body.interestedIn)];
  const [existingProfile] = await db
    .select({
      isActive: datingProfilesTable.isActive,
      bio: datingProfilesTable.bio,
      birthDate: datingProfilesTable.birthDate,
    })
    .from(datingProfilesTable)
    .where(eq(datingProfilesTable.uid, req.uid!))
    .limit(1);
  const isActive = existingProfile?.isActive ?? true;
  const bio =
    body.bio === undefined
      ? existingProfile?.bio ?? null
      : body.bio?.trim() || null;
  const now = new Date();
  const [profile] = await db
    .insert(datingProfilesTable)
    .values({
      uid: req.uid!,
      birthDate,
      gender: body.gender,
      interestedIn: interests,
      minAge: body.minAge,
      maxAge: body.maxAge,
      bio,
      maxDistanceKm: body.maxDistanceKm,
      prompts: body.prompts ?? [],
      isActive,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: datingProfilesTable.uid,
      set: {
        birthDate,
        gender: body.gender,
        interestedIn: interests,
        minAge: body.minAge,
        maxAge: body.maxAge,
        bio,
        maxDistanceKm: body.maxDistanceKm,
        prompts: body.prompts ?? [],
        isActive,
        updatedAt: now,
      },
    })
    .returning();
  if (existingProfile && existingProfile.birthDate !== birthDate) {
    try {
      await invalidateStaleDatingGovernmentIdApprovals(req.uid!);
    } catch (error) {
      req.log?.error?.(
        { error, uid: req.uid },
        "Government-ID approval invalidation failed after Dating profile update",
      );
    }
  }
  res.json(await toDatingState(profile, req.uid!, req.accountId));
});

router.get(
  "/dating/profile/photos",
  requireUid,
  datingDiscoveryLimit,
  async (req, res): Promise<void> => {
    res.json(await getDatingProfilePhotos(req.uid!));
  },
);

router.post(
  "/dating/profile/photos",
  requireUid,
  datingPhotoUploadLimit,
  async (req, res): Promise<void> => {
    const parsed = DatingPhotoUploadBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: "Upload a valid photo." });
      return;
    }
    const buffer = Buffer.from(parsed.data.base64, "base64");
    const imageType = datingImageType(buffer);
    if (!imageType) {
      res.status(415).json({
        message: "Only JPEG and PNG photos are accepted.",
      });
      return;
    }

    let moderation: Awaited<ReturnType<typeof moderateImage>>;
    try {
      moderation = await moderateImage(parsed.data.base64, { failClosed: true });
    } catch (error) {
      req.log?.warn?.({ error, uid: req.uid }, "Dating photo moderation unavailable");
      res.status(503).json({
        message: "Photo safety checks are unavailable. Please try again.",
      });
      return;
    }
    if (!moderation.safe || moderation.faceCount === 0) {
      res.status(422).json({
        message: moderation.safe
          ? "Use a clear photo showing your face."
          : moderation.reason,
      });
      return;
    }

    const uid = req.uid!;
    const now = new Date();
    const tier = await getDatingMembershipTier(uid, req.accountId, now);
    const id = randomUUID();
    const extension = imageType === "png" ? "png" : "jpg";
    const contentType = imageType === "png" ? "image/png" : "image/jpeg";
    const objectPath = `dating-profile-photos/${encodeURIComponent(uid)}/${id}.${extension}`;
    const bucket = adminStorage().bucket();
    const file = bucket.file(objectPath);

    try {
      await file.save(buffer, { contentType, resumable: false });
    } catch (error) {
      req.log?.error?.({ error, uid }, "Dating photo upload failed");
      res.status(500).json({ message: "Photo upload failed." });
      return;
    }

    let photoUrl: string;
    try {
      await file.makePublic();
      photoUrl = `https://storage.googleapis.com/${bucket.name}/${objectPath}`;
    } catch {
      const token = randomUUID();
      try {
        await file.setMetadata({
          cacheControl: "public, max-age=86400",
          metadata: { firebaseStorageDownloadTokens: token },
        });
      } catch (error) {
        req.log?.error?.({ error, uid }, "Dating photo URL setup failed");
        await file.delete().catch(() => {});
        res.status(500).json({ message: "Photo upload failed." });
        return;
      }
      photoUrl =
        `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/` +
        `${encodeURIComponent(objectPath)}?alt=media&token=${token}`;
    }

    try {
      const saved = await db.transaction(async (tx) => {
        await tx.execute(sql`
          SELECT pg_advisory_xact_lock(hashtextextended(${uid}, 0))
        `);
        const countResult = await tx.execute<{ count: number | string }>(sql`
          SELECT COUNT(*)::int AS count
          FROM dating_profile_photos
          WHERE uid = ${uid}
        `);
        if (
          !canUploadDatingPhoto(
            tier,
            Number(countResult.rows[0]?.count ?? 0),
          )
        ) {
          return null;
        }
        const nextPositionResult = await tx.execute<{
          next_position: number | string;
        }>(sql`
          SELECT COALESCE(MAX(position), -1) + 1 AS next_position
          FROM dating_profile_photos
          WHERE uid = ${uid}
        `);
        const [photo] = await tx
          .insert(datingProfilePhotosTable)
          .values({
            id,
            uid,
            photoUrl,
            objectPath,
            position: Number(nextPositionResult.rows[0]?.next_position ?? 0),
            createdAt: now,
          })
          .returning({
            id: datingProfilePhotosTable.id,
            photoUrl: datingProfilePhotosTable.photoUrl,
            position: datingProfilePhotosTable.position,
          });
        return photo;
      });
      if (!saved) {
        await file.delete().catch(() => {});
        res.status(403).json({
          code: "DATING_PHOTO_LIMIT",
          message: "Free Dating profiles can add up to three photos.",
          limit: DATING_FREE_PHOTO_LIMIT,
        });
        return;
      }
      await invalidateStaleDatingPhotoApprovals(uid).catch((error) => {
        req.log?.error?.({ error, uid }, "Dating photo approval invalidation failed");
      });
      await invalidateStaleDatingGovernmentIdApprovals(uid).catch((error) => {
        req.log?.error?.(
          { error, uid },
          "Government-ID approval invalidation failed after Dating photo upload",
        );
      });
      await recalcUserRating(uid).catch((error) => {
        req.log?.error?.({ error, uid }, "Dating photo trust-score refresh failed");
      });
      res.status(201).json(saved);
    } catch (error) {
      await file.delete().catch(() => {});
      req.log?.error?.({ error, uid }, "Dating photo record could not be saved");
      res.status(500).json({ message: "Photo upload failed." });
    }
  },
);

router.delete(
  "/dating/profile/photos/:photoId",
  requireUid,
  datingPhotoUploadLimit,
  async (req, res): Promise<void> => {
    const photoId = z.string().uuid().safeParse(req.params.photoId);
    if (!photoId.success) {
      res.status(404).json({ message: "Dating photo not found." });
      return;
    }
    const [photo] = await db
      .select({
        id: datingProfilePhotosTable.id,
        objectPath: datingProfilePhotosTable.objectPath,
      })
      .from(datingProfilePhotosTable)
      .where(
        and(
          eq(datingProfilePhotosTable.id, photoId.data),
          eq(datingProfilePhotosTable.uid, req.uid!),
        ),
      )
      .limit(1);
    if (!photo) {
      res.status(404).json({ message: "Dating photo not found." });
      return;
    }
    const deleted = await db.transaction(async (tx) => {
      await tx.execute(sql`
        SELECT pg_advisory_xact_lock(hashtextextended(${req.uid!}, 0))
      `);
      return tx
        .delete(datingProfilePhotosTable)
        .where(
          and(
            eq(datingProfilePhotosTable.id, photo.id),
            eq(datingProfilePhotosTable.uid, req.uid!),
          ),
        )
        .returning({ id: datingProfilePhotosTable.id });
    });
    if (deleted.length === 0) {
      res.status(404).json({ message: "Dating photo not found." });
      return;
    }
    await adminStorage()
      .bucket()
      .file(photo.objectPath)
      .delete()
      .catch((error) => {
        req.log?.warn?.({ error, uid: req.uid }, "Dating photo storage cleanup failed");
      });
    await invalidateStaleDatingPhotoApprovals(req.uid!).catch((error) => {
      req.log?.error?.(
        { error, uid: req.uid },
        "Dating photo approval invalidation failed",
      );
    });
    await invalidateStaleDatingGovernmentIdApprovals(req.uid!).catch((error) => {
      req.log?.error?.(
        { error, uid: req.uid },
        "Government-ID approval invalidation failed after Dating photo deletion",
      );
    });
    await recalcUserRating(req.uid!).catch((error) => {
      req.log?.error?.({ error, uid: req.uid }, "Dating photo trust-score refresh failed");
    });
    res.status(204).send();
  },
);

router.patch("/dating/profile", requireUid, async (req, res): Promise<void> => {
  const parsed = UpdateDatingStatusBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: parsed.error.message });
    return;
  }
  const [profile] = await db
    .update(datingProfilesTable)
    .set({ isActive: parsed.data.isActive, updatedAt: new Date() })
    .where(eq(datingProfilesTable.uid, req.uid!))
    .returning();
  if (!profile) {
    res.status(404).json({ message: "Dating profile not found." });
    return;
  }
  if (!profile.isActive) {
    await db
      .delete(datingPresenceTable)
      .where(eq(datingPresenceTable.uid, req.uid!));
  }
  res.json(await toDatingState(profile, req.uid!, req.accountId));
});

router.delete("/dating/profile", requireUid, async (req, res): Promise<void> => {
  const uid = req.uid!;
  const matchRows = await db
    .select({ uidA: datingMatchesTable.uidA, uidB: datingMatchesTable.uidB })
    .from(datingMatchesTable)
    .where(
      and(
        eq(datingMatchesTable.status, "active"),
        or(eq(datingMatchesTable.uidA, uid), eq(datingMatchesTable.uidB, uid)),
      ),
    );
  const photoRows = await db
    .select({ objectPath: datingProfilePhotosTable.objectPath })
    .from(datingProfilePhotosTable)
    .where(eq(datingProfilePhotosTable.uid, uid));

  try {
    await Promise.all(
      matchRows.map(({ uidA, uidB }) => removeDatingMatchMirror(uidA, uidB)),
    );
  } catch {
    res.status(503).json({
      message: "Dating chat access could not be safely closed. Please retry.",
    });
    return;
  }

  try {
    await cancelPendingDatingPhotoVerification(uid, "dating-profile-deleted");
    await cancelPendingDatingGovernmentIdVerification(uid);
  } catch (error) {
    req.log?.error?.(
      { error, uid },
      "Dating profile deletion could not remove private verification evidence",
    );
    res.status(503).json({
      message: "Private verification evidence could not be removed. Please retry.",
    });
    return;
  }

  await db.transaction(async (tx) => {
    const now = new Date();
    await tx
      .update(datingMatchesTable)
      .set({ status: "ended", endedAt: now })
      .where(
        and(
          eq(datingMatchesTable.status, "active"),
          or(eq(datingMatchesTable.uidA, uid), eq(datingMatchesTable.uidB, uid)),
        ),
      );
    await tx
      .delete(datingSwipesTable)
      .where(
        or(
          eq(datingSwipesTable.actorUid, uid),
          eq(datingSwipesTable.targetUid, uid),
        ),
      );
    await tx
      .delete(datingEntitlementEventsTable)
      .where(
        or(
          eq(datingEntitlementEventsTable.userUid, uid),
          eq(datingEntitlementEventsTable.targetUid, uid),
        ),
      );
    await tx.delete(datingPresenceTable).where(eq(datingPresenceTable.uid, uid));
    await tx
      .delete(datingProfilePhotosTable)
      .where(eq(datingProfilePhotosTable.uid, uid));
    await tx
      .update(datingGovernmentIdVerificationRequestsTable)
      .set({
        status: "stale",
        decidedAt: now,
        decidedBy: "system",
        decisionNote: "Dating profile was deleted.",
      })
      .where(
        and(
          eq(datingGovernmentIdVerificationRequestsTable.uid, uid),
          eq(datingGovernmentIdVerificationRequestsTable.status, "approved"),
        ),
      );
    await tx
      .delete(datingNearbyNoticesTable)
      .where(
        or(
          eq(datingNearbyNoticesTable.uidA, uid),
          eq(datingNearbyNoticesTable.uidB, uid),
        ),
      );
    await tx.delete(datingProfilesTable).where(eq(datingProfilesTable.uid, uid));
  });
  await db
    .update(datingPhotoVerificationRequestsTable)
    .set({
      status: "stale",
      decidedAt: new Date(),
      decidedBy: "system",
      decisionNote: "Dating profile was removed.",
    })
    .where(
      and(
        eq(datingPhotoVerificationRequestsTable.uid, uid),
        eq(datingPhotoVerificationRequestsTable.status, "approved"),
      ),
    );
  await recalcUserRating(uid);
  await Promise.all(
    photoRows.map(({ objectPath }) =>
      adminStorage()
        .bucket()
        .file(objectPath)
        .delete()
        .catch((error) => {
          req.log?.warn?.({ error, uid }, "Dating photo storage cleanup failed");
        }),
    ),
  );
  res.status(204).send();
});

router.get(
  "/dating/candidates",
  requireUid,
  datingDiscoveryLimit,
  async (req, res): Promise<void> => {
  const readCoordinate = (value: unknown): number =>
    typeof value === "string" && value.trim().length > 0
      ? Number(value)
      : Number.NaN;
  const params = GetDatingCandidatesQueryParams.safeParse({
    lat: readCoordinate(req.query.lat),
    lng: readCoordinate(req.query.lng),
  });
  if (!params.success) {
    res.status(400).json({ message: params.error.message });
    return;
  }

  const uid = req.uid!;
  const [self] = await db
    .select({
      uid: datingProfilesTable.uid,
      isActive: datingProfilesTable.isActive,
    })
    .from(datingProfilesTable)
    .where(eq(datingProfilesTable.uid, uid))
    .limit(1);
  if (!self?.isActive) {
    res.status(403).json({ message: "Activate your Dating profile to browse." });
    return;
  }

  const now = new Date();
  const lat = roundDatingCoordinate(params.data.lat);
  const lng = roundDatingCoordinate(params.data.lng);
  const [previousPresence] = await db
    .select({
      lat: datingPresenceTable.lat,
      lng: datingPresenceTable.lng,
      updatedAt: datingPresenceTable.updatedAt,
      expiresAt: datingPresenceTable.expiresAt,
    })
    .from(datingPresenceTable)
    .where(eq(datingPresenceTable.uid, uid))
    .limit(1);
  if (
    previousPresence &&
    previousPresence.expiresAt > now &&
    !isPlausibleDatingLocationChange(
      previousPresence,
      { lat, lng },
      now,
    )
  ) {
    res.status(400).json({
      message: "Your discovery location changed too quickly. Try again shortly.",
    });
    return;
  }

  // Expired rows contain only a coarse cell, never the exact device reading.
  await db
    .delete(datingPresenceTable)
    .where(sql`${datingPresenceTable.expiresAt} <= ${now}`);
  await db
    .insert(datingPresenceTable)
    .values({
      uid,
      lat,
      lng,
      updatedAt: now,
      expiresAt: new Date(now.getTime() + 20 * 60_000),
    })
    .onConflictDoUpdate({
      target: datingPresenceTable.uid,
      set: {
        lat,
        lng,
        updatedAt: now,
        expiresAt: new Date(now.getTime() + 20 * 60_000),
      },
    });

  const distance = sql<number>`
    6371000 * acos(
      LEAST(1, GREATEST(-1,
        cos(radians(${lat})) * cos(radians(location.lat)) *
        cos(radians(location.lng) - radians(${lng})) +
        sin(radians(${lat})) * sin(radians(location.lat))
      ))
    )
  `;

  const rows = await db.execute<{
    uid: string;
    display_name: string;
    photo_url: string | null;
    bio: string | null;
    interests: string[] | null;
    age: number;
    distance_m: number;
    is_spotlight: boolean;
  }>(sql`
    WITH me AS (
      SELECT
        profile.uid,
        profile.birth_date,
        profile.gender,
        profile.interested_in,
        profile.min_age,
        profile.max_age,
        profile.max_distance_km,
        EXTRACT(YEAR FROM AGE(CURRENT_DATE, profile.birth_date))::int AS age
      FROM dating_profiles profile
      WHERE profile.uid = ${uid} AND profile.is_active = true
    ),
    active_spotlights AS (
      SELECT DISTINCT user_uid
      FROM dating_entitlement_events
      WHERE event_type = 'spotlight'
        AND expires_at > ${now}
    ),
    nearby AS (
      SELECT
        candidate.uid,
        person.display_name,
        person.photo_url,
        person.bio,
        person.interests,
        EXTRACT(YEAR FROM AGE(CURRENT_DATE, candidate.birth_date))::int AS age,
        ${distance} AS distance_m,
        spotlight.user_uid IS NOT NULL AS is_spotlight
      FROM dating_profiles candidate
      JOIN profiles person ON person.uid = candidate.uid
      JOIN dating_presence location ON location.uid = candidate.uid
      CROSS JOIN me
      LEFT JOIN active_spotlights spotlight ON spotlight.user_uid = candidate.uid
      WHERE candidate.uid <> me.uid
        AND candidate.is_active = true
        AND location.expires_at > ${now}
        AND candidate.gender = ANY(me.interested_in)
        AND me.gender = ANY(candidate.interested_in)
        AND EXTRACT(YEAR FROM AGE(CURRENT_DATE, candidate.birth_date))::int
          BETWEEN me.min_age AND me.max_age
        AND me.age BETWEEN candidate.min_age AND candidate.max_age
        AND ${distance} <= me.max_distance_km * 1000
        AND NOT EXISTS (
          SELECT 1 FROM dating_swipes swipe
          WHERE swipe.actor_uid = me.uid
            AND swipe.target_uid = candidate.uid
            AND swipe.direction <> 'undone'
        )
        AND NOT EXISTS (
          SELECT 1 FROM dating_matches match
          WHERE match.status = 'active'
            AND LEAST(match.uid_a, match.uid_b) = LEAST(me.uid, candidate.uid)
            AND GREATEST(match.uid_a, match.uid_b) = GREATEST(me.uid, candidate.uid)
        )
        AND NOT EXISTS (
          SELECT 1 FROM dating_blocks block
          WHERE (block.blocker_uid = me.uid AND block.blocked_uid = candidate.uid)
             OR (block.blocker_uid = candidate.uid AND block.blocked_uid = me.uid)
        )
    )
    SELECT uid, display_name, photo_url, bio, interests, age, distance_m, is_spotlight
    FROM nearby
    ORDER BY is_spotlight DESC, distance_m ASC
    LIMIT 100
  `);

  const response = await addDatingCandidateDetails(rows.rows.map((row) => ({
    uid: row.uid,
    displayName: row.display_name,
    photoUrl: row.photo_url,
    bio: row.bio,
    interests: row.interests ?? [],
    age: Number(row.age),
    approximateDistanceKm: approximateDistanceKm(Number(row.distance_m)),
    distanceOver100Km: isDistanceOver100Km(Number(row.distance_m)),
    isSpotlight: row.is_spotlight,
  })));
  void notifyDatingNearby(
    uid,
    response.slice(0, 3).map((candidate) => candidate.uid),
    now,
  ).catch((error) => {
    req.log?.warn?.({ error, uid }, "Dating nearby notifications could not be sent");
  });
  res.json(GetDatingCandidatesResponse.parse(response));
  },
);

router.get("/dating/likes", requireUid, datingDiscoveryLimit, async (req, res): Promise<void> => {
  res.set("Cache-Control", "private, no-store, max-age=0");
  const uid = req.uid!;
  const now = new Date();
  const tier = await getDatingMembershipTier(uid, req.accountId, now);
  if (!isDatingPaidTier(tier)) {
    res.status(403).json({
      code: "DATING_PLUS_REQUIRED",
      message: "Met Plus or Pro is required to see who liked you.",
    });
    return;
  }
  const [self] = await db
    .select({ isActive: datingProfilesTable.isActive })
    .from(datingProfilesTable)
    .where(eq(datingProfilesTable.uid, uid))
    .limit(1);
  if (!self?.isActive) {
    res.status(403).json({
      code: "DATING_PROFILE_INACTIVE",
      message: "Activate your Dating profile to see likes.",
    });
    return;
  }

  const rows = await db.execute<{
    uid: string;
    display_name: string;
    photo_url: string | null;
    bio: string | null;
    interests: string[] | null;
    age: number;
    distance_m: number;
    is_spotlight: boolean;
  }>(sql`
    WITH me AS (
      SELECT
        profile.uid,
        profile.gender,
        profile.interested_in,
        profile.min_age,
        profile.max_age,
        EXTRACT(YEAR FROM AGE(CURRENT_DATE, profile.birth_date))::int AS age,
        location.lat,
        location.lng
      FROM dating_profiles profile
      JOIN dating_presence location ON location.uid = profile.uid
      WHERE profile.uid = ${uid}
        AND profile.is_active = true
        AND location.expires_at > ${now}
    ),
    active_spotlights AS (
      SELECT DISTINCT user_uid
      FROM dating_entitlement_events
      WHERE event_type = 'spotlight'
        AND expires_at > ${now}
    ),
    incoming AS (
      SELECT
        candidate.uid,
        person.display_name,
        person.photo_url,
        person.bio,
        person.interests,
        EXTRACT(YEAR FROM AGE(CURRENT_DATE, candidate.birth_date))::int AS age,
        6371000 * acos(LEAST(1, GREATEST(-1,
          cos(radians(me.lat)) * cos(radians(location.lat)) *
          cos(radians(location.lng) - radians(me.lng)) +
          sin(radians(me.lat)) * sin(radians(location.lat))
        ))) AS distance_m,
        spotlight.user_uid IS NOT NULL AS is_spotlight,
        liked.created_at AS liked_at
      FROM dating_swipes liked
      JOIN dating_profiles candidate ON candidate.uid = liked.actor_uid
      JOIN profiles person ON person.uid = candidate.uid
      JOIN dating_presence location ON location.uid = candidate.uid
      CROSS JOIN me
      LEFT JOIN active_spotlights spotlight ON spotlight.user_uid = candidate.uid
      WHERE liked.target_uid = me.uid
        AND liked.direction = 'like'
        AND candidate.is_active = true
        AND location.expires_at > ${now}
        AND candidate.gender = ANY(me.interested_in)
        AND me.gender = ANY(candidate.interested_in)
        AND EXTRACT(YEAR FROM AGE(CURRENT_DATE, candidate.birth_date))::int
          BETWEEN me.min_age AND me.max_age
        AND me.age BETWEEN candidate.min_age AND candidate.max_age
        AND NOT EXISTS (
          SELECT 1 FROM dating_swipes my_swipe
          WHERE my_swipe.actor_uid = me.uid
            AND my_swipe.target_uid = candidate.uid
            AND my_swipe.direction <> 'undone'
        )
        AND NOT EXISTS (
          SELECT 1 FROM dating_matches match
          WHERE match.status = 'active'
            AND LEAST(match.uid_a, match.uid_b) = LEAST(me.uid, candidate.uid)
            AND GREATEST(match.uid_a, match.uid_b) = GREATEST(me.uid, candidate.uid)
        )
        AND NOT EXISTS (
          SELECT 1 FROM dating_blocks block
          WHERE (block.blocker_uid = me.uid AND block.blocked_uid = candidate.uid)
             OR (block.blocker_uid = candidate.uid AND block.blocked_uid = me.uid)
        )
        AND NOT EXISTS (
          SELECT 1 FROM user_reports report
          WHERE (report.reporter_uid = me.uid AND report.reported_uid = candidate.uid)
             OR (report.reporter_uid = candidate.uid AND report.reported_uid = me.uid)
        )
    )
    SELECT uid, display_name, photo_url, bio, interests, age, distance_m, is_spotlight
    FROM incoming
    ORDER BY is_spotlight DESC, liked_at DESC
    LIMIT 50
  `);
  res.json(
    GetDatingCandidatesResponse.parse(
      await addDatingCandidateDetails(
        rows.rows.map((row) => ({
          uid: row.uid,
          displayName: row.display_name,
          photoUrl: row.photo_url,
          bio: row.bio,
          interests: row.interests ?? [],
          age: Number(row.age),
          approximateDistanceKm: approximateDistanceKm(Number(row.distance_m)),
          distanceOver100Km: isDistanceOver100Km(Number(row.distance_m)),
          isSpotlight: row.is_spotlight,
        })),
      ),
    ),
  );
});

router.get("/dating/recent-passes", requireUid, datingDiscoveryLimit, async (req, res): Promise<void> => {
  const uid = req.uid!;
  const now = new Date();
  const tier = await getDatingMembershipTier(uid, req.accountId, now);
  if (!isDatingPaidTier(tier)) {
    res.status(403).json({
      code: "DATING_PLUS_REQUIRED",
      message: "Met Plus or Pro is required to rewind recent passes.",
    });
    return;
  }
  const [self] = await db
    .select({ isActive: datingProfilesTable.isActive })
    .from(datingProfilesTable)
    .where(eq(datingProfilesTable.uid, uid))
    .limit(1);
  if (!self?.isActive) {
    res.status(403).json({
      code: "DATING_PROFILE_INACTIVE",
      message: "Activate your Dating profile to see recent passes.",
    });
    return;
  }
  const lookbackStart = new Date(now.getTime() - DATING_PAID_PASS_LOOKBACK_MS);
  const rows = await db.execute<{
    uid: string;
    display_name: string;
    photo_url: string | null;
    bio: string | null;
    interests: string[] | null;
    age: number;
    distance_m: number;
    is_spotlight: boolean;
  }>(sql`
    WITH me AS (
      SELECT
        profile.uid,
        profile.gender,
        profile.interested_in,
        profile.min_age,
        profile.max_age,
        EXTRACT(YEAR FROM AGE(CURRENT_DATE, profile.birth_date))::int AS age,
        location.lat,
        location.lng
      FROM dating_profiles profile
      JOIN dating_presence location ON location.uid = profile.uid
      WHERE profile.uid = ${uid}
        AND profile.is_active = true
        AND location.expires_at > ${now}
    ),
    active_spotlights AS (
      SELECT DISTINCT user_uid
      FROM dating_entitlement_events
      WHERE event_type = 'spotlight'
        AND expires_at > ${now}
    ),
    recent AS (
      SELECT
        candidate.uid,
        person.display_name,
        person.photo_url,
        person.bio,
        person.interests,
        EXTRACT(YEAR FROM AGE(CURRENT_DATE, candidate.birth_date))::int AS age,
        6371000 * acos(LEAST(1, GREATEST(-1,
          cos(radians(me.lat)) * cos(radians(location.lat)) *
          cos(radians(location.lng) - radians(me.lng)) +
          sin(radians(me.lat)) * sin(radians(location.lat))
        ))) AS distance_m,
        spotlight.user_uid IS NOT NULL AS is_spotlight,
        passed.created_at AS passed_at,
        passed.id AS swipe_id
      FROM dating_swipes passed
      JOIN dating_profiles candidate ON candidate.uid = passed.target_uid
      JOIN profiles person ON person.uid = candidate.uid
      JOIN dating_presence location ON location.uid = candidate.uid
      CROSS JOIN me
      LEFT JOIN active_spotlights spotlight ON spotlight.user_uid = candidate.uid
      WHERE passed.actor_uid = me.uid
        AND passed.direction = 'pass'
        AND passed.created_at >= ${lookbackStart}
        AND candidate.is_active = true
        AND location.expires_at > ${now}
        AND candidate.gender = ANY(me.interested_in)
        AND me.gender = ANY(candidate.interested_in)
        AND EXTRACT(YEAR FROM AGE(CURRENT_DATE, candidate.birth_date))::int
          BETWEEN me.min_age AND me.max_age
        AND me.age BETWEEN candidate.min_age AND candidate.max_age
        AND NOT EXISTS (
          SELECT 1 FROM dating_swipes my_swipe
          WHERE my_swipe.actor_uid = me.uid
            AND my_swipe.target_uid = candidate.uid
            AND my_swipe.direction <> 'undone'
            AND my_swipe.direction <> 'pass'
        )
        AND NOT EXISTS (
          SELECT 1 FROM dating_matches match
          WHERE match.status = 'active'
            AND LEAST(match.uid_a, match.uid_b) = LEAST(me.uid, candidate.uid)
            AND GREATEST(match.uid_a, match.uid_b) = GREATEST(me.uid, candidate.uid)
        )
        AND NOT EXISTS (
          SELECT 1 FROM dating_blocks block
          WHERE (block.blocker_uid = me.uid AND block.blocked_uid = candidate.uid)
             OR (block.blocker_uid = candidate.uid AND block.blocked_uid = me.uid)
        )
    )
    SELECT uid, display_name, photo_url, bio, interests, age, distance_m, is_spotlight
    FROM recent
    WHERE (
        swipe_id <> (
          SELECT latest.id
          FROM dating_swipes latest
          WHERE latest.actor_uid = ${uid}
          ORDER BY latest.created_at DESC, latest.id DESC
          LIMIT 1
        )
        OR passed_at < ${new Date(now.getTime() - DATING_PASS_UNDO_WINDOW_MS)}
      )
    ORDER BY passed_at DESC
    LIMIT 20
  `);
  res.json(
    GetDatingCandidatesResponse.parse(
      await addDatingCandidateDetails(
        rows.rows.map((row) => ({
          uid: row.uid,
          displayName: row.display_name,
          photoUrl: row.photo_url,
          bio: row.bio,
          interests: row.interests ?? [],
          age: Number(row.age),
          approximateDistanceKm: approximateDistanceKm(Number(row.distance_m)),
          distanceOver100Km: isDistanceOver100Km(Number(row.distance_m)),
          isSpotlight: row.is_spotlight,
        })),
      ),
    ),
  );
});

router.post("/dating/spotlight", requireUid, datingSwipeLimit, async (req, res): Promise<void> => {
  const uid = req.uid!;
  const now = new Date();
  const tier = await getDatingMembershipTier(uid, req.accountId, now);
  if (tier !== "pro") {
    res.status(403).json({
      code: "DATING_PRO_REQUIRED",
      message: "Met Pro is required to use Dating Spotlight.",
    });
    return;
  }
  const outcome = await db.transaction(async (tx) => {
    const profileRows = await tx.execute<{ uid: string; is_active: boolean }>(sql`
      SELECT uid, is_active
      FROM dating_profiles
      WHERE uid = ${uid}
      FOR UPDATE
    `);
    if (!profileRows.rows[0]?.is_active) {
      return { ok: false as const, reason: "inactive" as const };
    }
    const recentSpotlights = await tx.execute<{ created_at: Date | string }>(sql`
      SELECT created_at
      FROM dating_entitlement_events
      WHERE user_uid = ${uid}
        AND event_type = 'spotlight'
        AND created_at >= ${new Date(now.getTime() - DATING_SPOTLIGHT_COOLDOWN_MS)}
      ORDER BY created_at DESC
      LIMIT 1
    `);
    const lastSpotlightAt = toDateOrNull(recentSpotlights.rows[0]?.created_at);
    if (lastSpotlightAt) {
      return {
        ok: false as const,
        reason: "cooldown" as const,
        activeUntil: null,
        nextAvailableAt: new Date(
          lastSpotlightAt.getTime() + DATING_SPOTLIGHT_COOLDOWN_MS,
        ),
      };
    }
    const activeUntil = new Date(now.getTime() + DATING_SPOTLIGHT_DURATION_MS);
    await tx.insert(datingEntitlementEventsTable).values({
      userUid: uid,
      eventType: "spotlight",
      createdAt: now,
      expiresAt: activeUntil,
    });
    return {
      ok: true as const,
      activeUntil,
      nextAvailableAt: new Date(now.getTime() + DATING_SPOTLIGHT_COOLDOWN_MS),
    };
  });
  if (!outcome.ok) {
    if (outcome.reason === "inactive") {
      res.status(403).json({
        code: "DATING_PROFILE_INACTIVE",
        message: "Activate your Dating profile to use Spotlight.",
      });
      return;
    }
    res.status(409).json({
      code: "DATING_SPOTLIGHT_COOLDOWN",
      message: "Your next Dating Spotlight is not ready yet.",
      activeUntil: outcome.activeUntil,
      nextAvailableAt: outcome.nextAvailableAt.toISOString(),
    });
    return;
  }
  res.json({
    activeUntil: outcome.activeUntil.toISOString(),
    nextAvailableAt: outcome.nextAvailableAt.toISOString(),
  });
});

router.post(
  "/dating/swipes",
  requireUid,
  datingSwipeLimit,
  async (req, res): Promise<void> => {
    const parsed = SwipeDatingCandidateBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: parsed.error.message });
      return;
    }
    const { targetUid, direction } = parsed.data;
    const actorUid = req.uid!;
    const now = new Date();
    const likeWindowStart = new Date(now.getTime() - DATING_DAILY_WINDOW_MS);
    const tier = await getDatingMembershipTier(actorUid, req.accountId, now);
    if (targetUid === actorUid) {
      res.status(400).json({ message: "You cannot swipe on your own profile." });
      return;
    }

    const outcome = await db.transaction(async (tx) => {
      const eligible = await tx.execute<{ uid: string; is_active: boolean }>(sql`
        SELECT uid, is_active
        FROM dating_profiles
        WHERE uid IN (${actorUid}, ${targetUid})
        ORDER BY uid
        FOR UPDATE
      `);
      if (
        eligible.rows.length !== 2 ||
        eligible.rows.some((profile) => !profile.is_active)
      ) {
        return { available: false as const, matched: false, createdMatch: false };
      }

      const [blocked] = await tx
        .select({ id: datingBlocksTable.id })
        .from(datingBlocksTable)
        .where(
          or(
            and(
              eq(datingBlocksTable.blockerUid, actorUid),
              eq(datingBlocksTable.blockedUid, targetUid),
            ),
            and(
              eq(datingBlocksTable.blockerUid, targetUid),
              eq(datingBlocksTable.blockedUid, actorUid),
            ),
          ),
        )
        .limit(1);
      if (blocked) {
        return { available: false as const, matched: false, createdMatch: false };
      }

      const compatible = await tx.execute<{ compatible: boolean }>(sql`
        SELECT
          actor.gender = ANY(target.interested_in)
          AND target.gender = ANY(actor.interested_in)
          AND EXTRACT(YEAR FROM AGE(CURRENT_DATE, target.birth_date))::int
            BETWEEN actor.min_age AND actor.max_age
          AND EXTRACT(YEAR FROM AGE(CURRENT_DATE, actor.birth_date))::int
            BETWEEN target.min_age AND target.max_age AS compatible
        FROM dating_profiles actor
        CROSS JOIN dating_profiles target
        JOIN dating_presence actor_location ON actor_location.uid = actor.uid
        JOIN dating_presence target_location ON target_location.uid = target.uid
        WHERE actor.uid = ${actorUid}
          AND target.uid = ${targetUid}
          AND actor.is_active = true
          AND target.is_active = true
          AND actor_location.expires_at > ${new Date()}
          AND target_location.expires_at > ${new Date()}
      `);
      if (!compatible.rows[0]?.compatible) {
        return { available: false as const, matched: false, createdMatch: false };
      }

      const [existing] = await tx
        .select({
          direction: datingSwipesTable.direction,
          createdAt: datingSwipesTable.createdAt,
        })
        .from(datingSwipesTable)
        .where(
          and(
            eq(datingSwipesTable.actorUid, actorUid),
            eq(datingSwipesTable.targetUid, targetUid),
          ),
        )
        .limit(1);
      const isNewLike =
        direction === "like" &&
        (!existing ||
          existing.direction === "undone" ||
          (existing.direction === "like" &&
            (!existing.createdAt || existing.createdAt <= likeWindowStart)));
      if (isNewLike && tier === "free") {
        const likeUsage = await tx.execute<{ used: number | string }>(sql`
          SELECT COUNT(*)::int AS used
          FROM dating_swipes
          WHERE actor_uid = ${actorUid}
            AND direction = 'like'
            AND created_at > ${likeWindowStart}
        `);
        const used = Number(likeUsage.rows[0]?.used ?? 0);
        if (used >= DATING_FREE_DAILY_LIKE_LIMIT) {
          return {
            available: true as const,
            matched: false,
            createdMatch: false,
            likeLimitReached: true as const,
          };
        }
      }
      if (existing) {
        if (existing.direction === "undone") {
          await tx
            .update(datingSwipesTable)
            .set({ direction, createdAt: new Date() })
            .where(
              and(
                eq(datingSwipesTable.actorUid, actorUid),
                eq(datingSwipesTable.targetUid, targetUid),
                eq(datingSwipesTable.direction, "undone"),
              ),
            );
        } else if (existing.direction === "like" && direction === "like") {
          // A new like after an ended match is a fresh consent signal. The
          // original timestamp remains too old to reactivate that relationship.
          await tx
            .update(datingSwipesTable)
            .set({ createdAt: new Date() })
            .where(
              and(
                eq(datingSwipesTable.actorUid, actorUid),
                eq(datingSwipesTable.targetUid, targetUid),
                eq(datingSwipesTable.direction, "like"),
              ),
            );
        } else {
          return { available: true as const, matched: false, createdMatch: false };
        }
      } else {
        await tx
          .insert(datingSwipesTable)
          .values({ actorUid, targetUid, direction })
          .onConflictDoNothing();
      }

      if (direction !== "like") {
        return { available: true as const, matched: false, createdMatch: false };
      }
      const [reverseLike] = await tx
        .select({
          id: datingSwipesTable.id,
          createdAt: datingSwipesTable.createdAt,
        })
        .from(datingSwipesTable)
        .where(
          and(
            eq(datingSwipesTable.actorUid, targetUid),
            eq(datingSwipesTable.targetUid, actorUid),
            eq(datingSwipesTable.direction, "like"),
          ),
        )
        .limit(1);
      if (!reverseLike) {
        return {
          available: true as const,
          matched: false,
          createdMatch: false,
          notifyLike: isNewLike,
        };
      }

      const uidA = actorUid < targetUid ? actorUid : targetUid;
      const uidB = actorUid < targetUid ? targetUid : actorUid;
      const [previousMatch] = await tx
        .select({
          status: datingMatchesTable.status,
          endedAt: datingMatchesTable.endedAt,
        })
        .from(datingMatchesTable)
        .where(
          and(
            eq(datingMatchesTable.uidA, uidA),
            eq(datingMatchesTable.uidB, uidB),
          ),
        )
        .limit(1);
      if (previousMatch?.status === "ended") {
        if (!previousMatch.endedAt) {
          return {
            available: true as const,
            matched: false,
            createdMatch: false,
            notifyLike: isNewLike,
          };
        }
        const freshLikes = await tx.execute<{ fresh: boolean }>(sql`
          SELECT
            EXISTS (
              SELECT 1
              FROM dating_swipes
              WHERE actor_uid = ${actorUid}
                AND target_uid = ${targetUid}
                AND direction = 'like'
                AND created_at > ${previousMatch.endedAt}
            )
            AND EXISTS (
              SELECT 1
              FROM dating_swipes
              WHERE actor_uid = ${targetUid}
                AND target_uid = ${actorUid}
                AND direction = 'like'
                AND created_at > ${previousMatch.endedAt}
            ) AS fresh
        `);
        if (!freshLikes.rows[0]?.fresh) {
          return {
            available: true as const,
            matched: false,
            createdMatch: false,
            notifyLike: isNewLike,
          };
        }
      }
      const matchedAt = new Date();
      const createdRows = await tx
        .insert(datingMatchesTable)
        .values({ uidA, uidB, status: "active", matchedAt })
        .onConflictDoUpdate({
          target: [datingMatchesTable.uidA, datingMatchesTable.uidB],
          set: { status: "active", matchedAt, endedAt: null },
          setWhere: eq(datingMatchesTable.status, "ended"),
        })
        .returning({ uidA: datingMatchesTable.uidA });
      const [match] = await tx
        .select({
          status: datingMatchesTable.status,
          matchedAt: datingMatchesTable.matchedAt,
        })
        .from(datingMatchesTable)
        .where(
          and(
            eq(datingMatchesTable.uidA, uidA),
            eq(datingMatchesTable.uidB, uidB),
          ),
        )
        .limit(1);
      return {
        available: true as const,
        matched: match?.status === "active",
        createdMatch: createdRows.length > 0,
        uidA,
        uidB,
        matchedAt: match?.matchedAt ?? new Date(),
      };
    });

    if (!outcome.available) {
      res.status(404).json({ message: "This Dating profile is no longer available." });
      return;
    }
    if ("likeLimitReached" in outcome && outcome.likeLimitReached) {
      res.status(429).json({
        code: "DATING_DAILY_LIKE_LIMIT",
        message: "You have used your 15 free likes for the last 24 hours.",
        limit: DATING_FREE_DAILY_LIKE_LIMIT,
      });
      return;
    }
    if (outcome.matched && outcome.uidA && outcome.uidB) {
      const mirrorSynced = await syncDatingChatAccess(
        outcome.uidA,
        outcome.uidB,
        outcome.matchedAt!,
      );
      if (!mirrorSynced) {
        res.status(503).json({
          message: "Your match is saved. Chat is still being prepared; please retry.",
        });
        return;
      }
    }

    if (
      outcome.matched &&
      outcome.createdMatch &&
      outcome.uidA &&
      outcome.uidB
    ) {
      try {
        const matchProfiles = await db
          .select({
            uid: profilesTable.uid,
            pushToken: profilesTable.pushToken,
            notificationPrefs: profilesTable.notificationPrefs,
            preferredLocale: profilesTable.preferredLocale,
          })
          .from(profilesTable)
          .where(
            or(
              eq(profilesTable.uid, outcome.uidA),
              eq(profilesTable.uid, outcome.uidB),
            ),
          )
          .limit(2);
        const profilesByUid = new Map(
          matchProfiles.map((profile) => [profile.uid, profile]),
        );

        await Promise.all(
          [outcome.uidA, outcome.uidB].map(async (recipientUid) => {
            const recipient = profilesByUid.get(recipientUid);
            const peerUid =
              recipientUid === outcome.uidA ? outcome.uidB : outcome.uidA;
            if (
              !recipient?.pushToken ||
              recipient.notificationPrefs?.notifyDatingActivity === false ||
              recipient.notificationPrefs?.notifyChat === false
            ) {
              return;
            }

            const copy = getDatingPushCopy("match", recipient.preferredLocale);
            await sendPushWithStatus(recipient.pushToken, {
              ...copy,
              data: {
                type: "dating_match",
                chatPeerUid: peerUid,
              },
            });
          }),
        );
      } catch (error) {
        req.log?.warn?.(
          { error, uidA: outcome.uidA, uidB: outcome.uidB },
          "Dating match notifications could not be prepared",
        );
      }
    }
    if (!outcome.matched && "notifyLike" in outcome && outcome.notifyLike) {
      try {
        const [recipient] = await db
          .select({
            pushToken: profilesTable.pushToken,
            notificationPrefs: profilesTable.notificationPrefs,
            preferredLocale: profilesTable.preferredLocale,
          })
          .from(profilesTable)
          .where(eq(profilesTable.uid, targetUid))
          .limit(1);
        if (
          recipient?.pushToken &&
          recipient.notificationPrefs?.notifyDatingActivity !== false
        ) {
          const copy = getDatingPushCopy("like", recipient.preferredLocale);
          await sendPushWithStatus(recipient.pushToken, {
            ...copy,
            data: { type: "dating_like" },
          });
        }
      } catch (error) {
        req.log?.warn?.(
          { error, targetUid },
          "Dating like notification could not be sent",
        );
      }
    }
    res.json(
      SwipeDatingCandidateResponse.parse({ peerUid: targetUid, matched: outcome.matched }),
    );
  },
);

router.post(
  "/dating/swipes/undo",
  requireUid,
  datingSwipeUndoLimit,
  async (req, res): Promise<void> => {
    const parsed = UndoLatestDatingPassBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: parsed.error.message });
      return;
    }

    const actorUid = req.uid!;
    const { targetUid } = parsed.data;
    const now = new Date();
    const tier = await getDatingMembershipTier(actorUid, req.accountId, now);
    if (targetUid === actorUid) {
      res.status(400).json({ message: "You cannot undo a pass on your own profile." });
      return;
    }

    const outcome = await db.transaction(async (tx) => {
      // Swipe requests lock this same profile row, so a concurrent newer swipe
      // cannot race the "latest pass" check.
      const profileRows = await tx.execute<{ uid: string }>(sql`
        SELECT uid
        FROM dating_profiles
        WHERE uid = ${actorUid}
        FOR UPDATE
      `);
      if (profileRows.rows.length === 0) {
        return { ok: false as const, reason: "unavailable" as const };
      }

      const swipeRows = await tx.execute<{
        id: number;
        target_uid: string;
        direction: string;
        created_at: string | Date;
      }>(sql`
        SELECT id, target_uid, direction, created_at
        FROM dating_swipes
        WHERE actor_uid = ${actorUid}
          AND target_uid = ${targetUid}
          AND direction = 'pass'
          AND created_at >= ${
            isDatingPaidTier(tier)
              ? new Date(now.getTime() - DATING_PAID_PASS_LOOKBACK_MS)
              : new Date(now.getTime() - DATING_PASS_UNDO_WINDOW_MS)
          }
        ORDER BY created_at DESC, id DESC
        LIMIT 1
        FOR UPDATE
      `);
      const passSwipe = swipeRows.rows[0];
      if (!passSwipe) {
        return { ok: false as const, reason: "not_latest_pass" as const };
      }

      if (isDatingPaidTier(tier)) {
        const rewindRows = await tx.execute<{ used: number | string }>(sql`
          SELECT COUNT(*)::int AS used
          FROM dating_entitlement_events
          WHERE user_uid = ${actorUid}
            AND event_type = 'pass_rewind'
            AND created_at >= ${new Date(now.getTime() - DATING_DAILY_WINDOW_MS)}
        `);
        if (Number(rewindRows.rows[0]?.used ?? 0) >= DATING_PAID_DAILY_PASS_REWINDS) {
          return { ok: false as const, reason: "rewinds_limit" as const };
        }
      } else {
        const latestRows = await tx.execute<{ id: number }>(sql`
          SELECT id
          FROM dating_swipes
          WHERE actor_uid = ${actorUid}
          ORDER BY created_at DESC, id DESC
          LIMIT 1
        `);
        if (latestRows.rows[0]?.id !== passSwipe.id) {
          return { ok: false as const, reason: "not_latest_pass" as const };
        }
      }

      const passCreatedAt = new Date(passSwipe.created_at).getTime();
      if (
        !Number.isFinite(passCreatedAt) ||
        passCreatedAt > now.getTime()
      ) {
        return { ok: false as const, reason: "not_latest_pass" as const };
      }
      if (
        !isDatingPaidTier(tier) &&
        now.getTime() - passCreatedAt > DATING_PASS_UNDO_WINDOW_MS
      ) {
        return { ok: false as const, reason: "expired" as const };
      }

      const updatedRows = await tx
        .update(datingSwipesTable)
        .set({ direction: "undone" })
        .where(
          and(
            eq(datingSwipesTable.id, passSwipe.id),
            eq(datingSwipesTable.actorUid, actorUid),
            eq(datingSwipesTable.targetUid, targetUid),
            eq(datingSwipesTable.direction, "pass"),
          ),
        )
        .returning({ id: datingSwipesTable.id });
      if (updatedRows.length === 0) {
        return { ok: false as const, reason: "not_latest_pass" as const };
      }

      if (isDatingPaidTier(tier)) {
        await tx.insert(datingEntitlementEventsTable).values({
          userUid: actorUid,
          eventType: "pass_rewind",
          targetUid,
          createdAt: now,
        });
      }

      return { ok: true as const, peerUid: targetUid };
    });

    if (!outcome.ok) {
      if (outcome.reason === "rewinds_limit") {
        res.status(429).json({
          code: "DATING_DAILY_REWIND_LIMIT",
          message: "You have used your five Dating pass rewinds for the last 24 hours.",
          limit: DATING_PAID_DAILY_PASS_REWINDS,
        });
        return;
      }
      res.status(409).json({
        message:
          outcome.reason === "expired"
            ? "This pass can no longer be undone."
            : "Only your most recent pass can be undone.",
      });
      return;
    }

    res.json(UndoLatestDatingPassResponse.parse({ peerUid: outcome.peerUid }));
  },
);

router.get("/dating/matches", requireUid, async (req, res): Promise<void> => {
  const uid = req.uid!;
  const rows = await db.execute<{
    uid_a: string;
    uid_b: string;
    matched_at: string | Date;
    peer_uid: string;
    display_name: string;
    photo_url: string | null;
    bio: string | null;
    interests: string[] | null;
    age: number;
    trust_score: number | null;
    review_count: number | null;
  }>(sql`
    SELECT
      match.uid_a,
      match.uid_b,
      match.matched_at,
      CASE WHEN match.uid_a = ${uid} THEN match.uid_b ELSE match.uid_a END AS peer_uid,
      person.display_name,
      person.photo_url,
      person.bio,
      person.interests,
      stats.trust_score,
      stats.review_count,
      EXTRACT(YEAR FROM AGE(CURRENT_DATE, dating.birth_date))::int AS age
    FROM dating_matches match
    JOIN dating_profiles dating
      ON dating.uid = CASE WHEN match.uid_a = ${uid} THEN match.uid_b ELSE match.uid_a END
    JOIN profiles person ON person.uid = dating.uid
    LEFT JOIN user_stats stats ON stats.user_uid = dating.uid
    WHERE match.status = 'active'
      AND (${uid} = match.uid_a OR ${uid} = match.uid_b)
      AND NOT EXISTS (
        SELECT 1 FROM dating_blocks block
        WHERE (block.blocker_uid = ${uid} AND block.blocked_uid = dating.uid)
           OR (block.blocker_uid = dating.uid AND block.blocked_uid = ${uid})
      )
    ORDER BY match.matched_at DESC
  `);
  let visibleRows = rows.rows;
  try {
    await Promise.all(
      rows.rows.map((row) =>
        ensureDatingMatchMirror(
          row.uid_a,
          row.uid_b,
          row.matched_at instanceof Date
            ? row.matched_at
            : new Date(row.matched_at),
        ),
      ),
    );

    // A block or unmatch can end a row after the initial SELECT but before its
    // Firestore mirror is ensured. Recheck the exact pairs after synchronization
    // and remove any stale mirrors before returning matches.
    if (rows.rows.length > 0) {
      const pairConditions = rows.rows.map(
        (row) =>
          sql`(match.uid_a = ${row.uid_a} AND match.uid_b = ${row.uid_b})`,
      );
      const currentRows = await db.execute<{ uid_a: string; uid_b: string }>(sql`
        SELECT match.uid_a, match.uid_b
        FROM dating_matches match
        WHERE match.status = 'active'
          AND (${uid} = match.uid_a OR ${uid} = match.uid_b)
          AND NOT EXISTS (
            SELECT 1 FROM dating_blocks block
            WHERE (block.blocker_uid = ${uid} AND block.blocked_uid =
              CASE WHEN match.uid_a = ${uid} THEN match.uid_b ELSE match.uid_a END)
               OR (block.blocker_uid =
              CASE WHEN match.uid_a = ${uid} THEN match.uid_b ELSE match.uid_a END
              AND block.blocked_uid = ${uid})
          )
          AND (${sql.join(pairConditions, sql` OR `)})
      `);
      const activePairKeys = new Set(
        currentRows.rows.map((row) => `${row.uid_a}\u0000${row.uid_b}`),
      );
      const staleRows = rows.rows.filter(
        (row) => !activePairKeys.has(`${row.uid_a}\u0000${row.uid_b}`),
      );
      if (staleRows.length > 0) {
        await Promise.all(
          staleRows.map((row) =>
            removeDatingMatchMirror(row.uid_a, row.uid_b),
          ),
        );
      }
      visibleRows = rows.rows.filter((row) =>
        activePairKeys.has(`${row.uid_a}\u0000${row.uid_b}`),
      );
    }
  } catch {
    res.status(503).json({ message: "Matches are still syncing. Please retry." });
    return;
  }
  const profilesWithDetails = await addDatingCandidateDetails(
    visibleRows.map((row) => ({
      uid: row.peer_uid,
      displayName: row.display_name,
      photoUrl: row.photo_url,
      bio: row.bio,
      interests: row.interests ?? [],
      age: Number(row.age),
      approximateDistanceKm: 1,
      isSpotlight: false,
      matchedAt: row.matched_at,
      trustScore: Number(row.trust_score ?? 100),
      reviewCount: Number(row.review_count ?? 0),
    })),
  );
  const matchItems = profilesWithDetails.map((profile) => ({
    uid: profile.uid,
    displayName: profile.displayName,
    photoUrl: profile.photoUrl,
    photoUrls: profile.photoUrls,
    bio: profile.bio,
    prompts: profile.prompts,
    age: profile.age,
    interests: profile.interests,
    matchedAt:
      profile.matchedAt instanceof Date
        ? profile.matchedAt.toISOString()
        : new Date(profile.matchedAt).toISOString(),
    isPhotoVerified: profile.isPhotoVerified,
    isGovernmentIdReviewed: profile.isGovernmentIdReviewed,
    trustScore: profile.trustScore,
    reviewCount: profile.reviewCount,
  }));
  res.json(GetDatingMatchesResponse.parse(matchItems));
});

router.delete(
  "/dating/matches/:peerUid",
  requireUid,
  datingUnmatchLimit,
  async (req, res): Promise<void> => {
    const uid = req.uid!;
    const peerUid = req.params["peerUid"];
    if (typeof peerUid !== "string" || !peerUid || peerUid === uid) {
      res.status(400).json({ message: "Choose another user to unmatch." });
      return;
    }

    const uidA = uid < peerUid ? uid : peerUid;
    const uidB = uid < peerUid ? peerUid : uid;
    const [match] = await db
      .select({ status: datingMatchesTable.status })
      .from(datingMatchesTable)
      .where(
        and(
          eq(datingMatchesTable.uidA, uidA),
          eq(datingMatchesTable.uidB, uidB),
        ),
      )
      .limit(1);

    // Treat missing and already-ended matches as a successful no-op. When a
    // row exists, retry mirror removal even if the database update succeeded
    // during an earlier request but Firestore synchronization failed.
    if (!match) {
      res.status(204).send();
      return;
    }
    if (match.status === "active") {
      await db
        .update(datingMatchesTable)
        .set({ status: "ended", endedAt: new Date() })
        .where(
          and(
            eq(datingMatchesTable.uidA, uidA),
            eq(datingMatchesTable.uidB, uidB),
            eq(datingMatchesTable.status, "active"),
          ),
        );
    }

    try {
      await removeDatingMatchMirror(uidA, uidB);
    } catch {
      res.status(503).json({
        message: "The match ended, but chat access is still syncing. Please retry.",
      });
      return;
    }
    res.status(204).send();
  },
);

router.get(
  "/dating/blocks",
  requireUid,
  datingBlockListLimit,
  async (req, res): Promise<void> => {
    const rows = await db
      .select({
        uid: datingBlocksTable.blockedUid,
        displayName: profilesTable.displayName,
        photoUrl: profilesTable.photoUrl,
        blockedAt: datingBlocksTable.createdAt,
      })
      .from(datingBlocksTable)
      .innerJoin(
        profilesTable,
        eq(profilesTable.uid, datingBlocksTable.blockedUid),
      )
      .where(eq(datingBlocksTable.blockerUid, req.uid!))
      .orderBy(desc(datingBlocksTable.createdAt));

    res.json(
      GetDatingBlocksResponse.parse({
        blocks: rows.map((row) => ({
          ...row,
          blockedAt: row.blockedAt.toISOString(),
        })),
      }),
    );
  },
);

router.post(
  "/dating/blocks",
  requireUid,
  datingBlockLimit,
  async (req, res): Promise<void> => {
    const parsed = BlockDatingUserBody.safeParse(req.body);
    if (!parsed.success || parsed.data.targetUid === req.uid) {
      res.status(400).json({ message: "Choose another user to block." });
      return;
    }
    const uid = req.uid!;
    const targetUid = parsed.data.targetUid;
    const [peer] = await db
      .select({ uid: profilesTable.uid })
      .from(profilesTable)
      .where(eq(profilesTable.uid, targetUid))
      .limit(1);
    if (!peer) {
      res.status(404).json({ message: "User not found." });
      return;
    }

    const uidA = uid < targetUid ? uid : targetUid;
    const uidB = uid < targetUid ? targetUid : uid;
    await db.transaction(async (tx) => {
      // Swipe creation locks these same rows before checking blocks. This
      // serializes blocking with a concurrent mutual-like transaction so a
      // stale swipe cannot recreate an active match after the block completes.
      await tx.execute(sql`
        SELECT uid
        FROM dating_profiles
        WHERE uid IN (${uid}, ${targetUid})
        ORDER BY uid
        FOR UPDATE
      `);
      await tx
        .insert(datingBlocksTable)
        .values({ blockerUid: uid, blockedUid: targetUid })
        .onConflictDoNothing();
      await tx
        .update(datingMatchesTable)
        .set({ status: "ended", endedAt: new Date() })
        .where(
          and(
            eq(datingMatchesTable.uidA, uidA),
            eq(datingMatchesTable.uidB, uidB),
            eq(datingMatchesTable.status, "active"),
          ),
        );
      await tx
        .delete(datingSwipesTable)
        .where(
          or(
            and(
              eq(datingSwipesTable.actorUid, uid),
              eq(datingSwipesTable.targetUid, targetUid),
            ),
            and(
              eq(datingSwipesTable.actorUid, targetUid),
              eq(datingSwipesTable.targetUid, uid),
            ),
          ),
        );
    });

    try {
      await removeDatingMatchMirror(uidA, uidB);
    } catch {
      res.status(503).json({
        message: "The block is saved, but chat access is still syncing. Please retry.",
      });
      return;
    }
    res.status(204).send();
  },
);

router.delete(
  "/dating/blocks/:targetUid",
  requireUid,
  datingBlockLimit,
  async (req, res): Promise<void> => {
    const uid = req.uid!;
    const targetUid = req.params["targetUid"];
    if (
      typeof targetUid !== "string" ||
      targetUid.length === 0 ||
      targetUid.length > 128 ||
      targetUid === uid
    ) {
      res.status(400).json({ message: "Choose another user to unblock." });
      return;
    }

    const uidA = uid < targetUid ? uid : targetUid;
    const uidB = uid < targetUid ? targetUid : uid;
    try {
      await db.transaction(async (tx) => {
        // Keep swipe creation serialized with block removal. Until the block
        // row is deleted, any waiting swipe still sees the safety boundary.
        await tx.execute(sql`
          SELECT uid
          FROM dating_profiles
          WHERE uid IN (${uid}, ${targetUid})
          ORDER BY uid
          FOR UPDATE
        `);
        const [existingBlock] = await tx
          .select({ id: datingBlocksTable.id })
          .from(datingBlocksTable)
          .where(
            and(
              eq(datingBlocksTable.blockerUid, uid),
              eq(datingBlocksTable.blockedUid, targetUid),
            ),
          )
          .limit(1)
          .for("update");
        if (!existingBlock) return;

        // A previous block may have committed to Postgres but failed to clear
        // its Firestore match mirrors. Do not remove the block unless chat
        // access is confirmed closed; a transaction error keeps it in place.
        await removeDatingMatchMirror(uidA, uidB);
        await tx
          .delete(datingBlocksTable)
          .where(
            and(
              eq(datingBlocksTable.blockerUid, uid),
              eq(datingBlocksTable.blockedUid, targetUid),
            ),
          );
      });
    } catch {
      res.status(503).json({
        message: "The block could not be safely removed. Please try again.",
      });
      return;
    }

    res.status(204).send();
  },
);

router.post(
  "/dating/reports",
  requireUid,
  datingReportLimit,
  async (req, res): Promise<void> => {
    const parsed = ReportDatingUserBody.safeParse(req.body);
    if (!parsed.success || parsed.data.targetUid === req.uid) {
      res.status(400).json({ message: "Choose another profile to report." });
      return;
    }
    const reporterUid = req.uid!;
    const targetUid = parsed.data.targetUid;
    const [target] = await db
      .select({ uid: profilesTable.uid })
      .from(profilesTable)
      .where(eq(profilesTable.uid, targetUid))
      .limit(1);
    if (!target) {
      res.status(404).json({ message: "User not found." });
      return;
    }

    try {
      const [existingReport] = await db
        .select({
          id: userReportsTable.id,
          firestoreId: userReportsTable.firestoreId,
        })
        .from(userReportsTable)
        .where(
          and(
            eq(userReportsTable.reporterUid, reporterUid),
            eq(userReportsTable.reportedUid, targetUid),
          ),
        )
        .limit(1);
      if (existingReport) {
        res.json({ id: existingReport.firestoreId ?? `report-${existingReport.id}` });
        return;
      }

      const firestoreDoc = await adminDb()
        .collection("reports")
        .add({
          kind: "dating_profile_report",
          reporterUid,
          reportedUid: targetUid,
          reason: parsed.data.reason,
          details: parsed.data.details?.trim() || null,
          createdAt: new Date().toISOString(),
          status: "open",
        });
      const [storedReport] = await db
        .insert(userReportsTable)
        .values({
          reporterUid,
          reportedUid: targetUid,
          reason: parsed.data.reason,
          firestoreId: firestoreDoc.id,
        })
        .onConflictDoNothing()
        .returning({ id: userReportsTable.id });
      if (!storedReport) {
        await firestoreDoc.delete();
        const [storedElsewhere] = await db
          .select({
            id: userReportsTable.id,
            firestoreId: userReportsTable.firestoreId,
          })
          .from(userReportsTable)
          .where(
            and(
              eq(userReportsTable.reporterUid, reporterUid),
              eq(userReportsTable.reportedUid, targetUid),
            ),
          )
          .limit(1);
        res.json({
          id: storedElsewhere?.firestoreId ?? `report-${storedElsewhere?.id ?? "saved"}`,
        });
        return;
      }

      const response = ReportDatingUserResponse.parse({ id: firestoreDoc.id });
      res.status(201).json(response);
    } catch (error) {
      req.log?.error?.({ error, reporterUid, targetUid }, "Dating report failed");
      res.status(500).json({ message: "Could not submit report. Please try again." });
    }
  },
);

export default router;

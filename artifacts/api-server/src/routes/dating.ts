import { Router, type IRouter } from "express";
import { and, eq, or, sql } from "drizzle-orm";
import {
  BlockDatingUserBody,
  GetDatingCandidatesResponse,
  GetDatingMatchesResponse,
  GetDatingProfileResponse,
  ReportDatingUserResponse,
  SwipeDatingCandidateResponse,
  GetDatingCandidatesQueryParams,
  ReportDatingUserBody,
  SaveDatingProfileBody,
  SwipeDatingCandidateBody,
  UpdateDatingStatusBody,
} from "@workspace/api-zod";
import {
  datingBlocksTable,
  datingMatchesTable,
  datingPresenceTable,
  datingProfilesTable,
  datingSwipesTable,
  db,
  profilesTable,
  userReportsTable,
  userStatsTable,
} from "@workspace/db";
import { requireUid } from "../middlewares/requireUid";
import { createUserRateLimiter } from "../middlewares/rateLimit";
import { adminDb } from "../lib/firebaseAdmin";
import {
  ageOnDate,
  approximateDistanceKm,
  isAdultBirthDate,
  roundDatingCoordinate,
} from "../lib/datingMatching";
import {
  ensureDatingMatchMirror,
  removeDatingMatchMirror,
} from "../lib/datingMirror";

const router: IRouter = Router();
const datingSwipeLimit = createUserRateLimiter({
  name: "dating-swipe",
  max: 120,
  windowMs: 60 * 60_000,
});
const datingDiscoveryLimit = createUserRateLimiter({
  name: "dating-discovery",
  max: 180,
  windowMs: 60 * 60_000,
});
const datingBlockLimit = createUserRateLimiter({
  name: "dating-block",
  max: 20,
  windowMs: 60 * 60_000,
});
const datingReportLimit = createUserRateLimiter({
  name: "dating-report",
  max: 10,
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
  maxDistanceKm: 50,
};

function toDatingState(
  profile:
    | typeof datingProfilesTable.$inferSelect
    | undefined,
) {
  if (!profile) return GetDatingProfileResponse.parse(EMPTY_STATE);
  return GetDatingProfileResponse.parse({
    hasProfile: true,
    isActive: profile.isActive,
    birthDate: profile.birthDate,
    age: ageOnDate(profile.birthDate),
    gender: profile.gender,
    interestedIn: profile.interestedIn,
    minAge: profile.minAge,
    maxAge: profile.maxAge,
    maxDistanceKm: profile.maxDistanceKm,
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
  res.json(toDatingState(profile));
});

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
    .select({ isActive: datingProfilesTable.isActive })
    .from(datingProfilesTable)
    .where(eq(datingProfilesTable.uid, req.uid!))
    .limit(1);
  const isActive = existingProfile?.isActive ?? true;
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
      maxDistanceKm: body.maxDistanceKm,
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
        maxDistanceKm: body.maxDistanceKm,
        isActive,
        updatedAt: now,
      },
    })
    .returning();
  res.json(toDatingState(profile));
});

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
  res.json(toDatingState(profile));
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
    await tx.delete(datingPresenceTable).where(eq(datingPresenceTable.uid, uid));
    await tx.delete(datingProfilesTable).where(eq(datingProfilesTable.uid, uid));
  });
  res.status(204).send();
});

router.get(
  "/dating/candidates",
  requireUid,
  datingDiscoveryLimit,
  async (req, res): Promise<void> => {
  const params = GetDatingCandidatesQueryParams.safeParse({
    lat: Number(req.query.lat),
    lng: Number(req.query.lng),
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
  // Expired rows contain only a coarse cell, never the exact device reading.
  await db
    .delete(datingPresenceTable)
    .where(sql`${datingPresenceTable.expiresAt} <= ${now}`);
  await db
    .insert(datingPresenceTable)
    .values({
      uid,
      lat: roundDatingCoordinate(params.data.lat),
      lng: roundDatingCoordinate(params.data.lng),
      updatedAt: now,
      expiresAt: new Date(now.getTime() + 20 * 60_000),
    })
    .onConflictDoUpdate({
      target: datingPresenceTable.uid,
      set: {
        lat: roundDatingCoordinate(params.data.lat),
        lng: roundDatingCoordinate(params.data.lng),
        updatedAt: now,
        expiresAt: new Date(now.getTime() + 20 * 60_000),
      },
    });

  const distance = sql<number>`
    6371000 * acos(
      LEAST(1, GREATEST(-1,
        cos(radians(${params.data.lat})) * cos(radians(location.lat)) *
        cos(radians(location.lng) - radians(${params.data.lng})) +
        sin(radians(${params.data.lat})) * sin(radians(location.lat))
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
    nearby AS (
      SELECT
        candidate.uid,
        person.display_name,
        person.photo_url,
        person.bio,
        person.interests,
        EXTRACT(YEAR FROM AGE(CURRENT_DATE, candidate.birth_date))::int AS age,
        ${distance} AS distance_m,
        candidate.max_distance_km,
        me.max_distance_km AS my_max_distance_km
      FROM dating_profiles candidate
      JOIN profiles person ON person.uid = candidate.uid
      JOIN dating_presence location ON location.uid = candidate.uid
      CROSS JOIN me
      WHERE candidate.uid <> me.uid
        AND candidate.is_active = true
        AND location.expires_at > ${now}
        AND candidate.gender = ANY(me.interested_in)
        AND me.gender = ANY(candidate.interested_in)
        AND EXTRACT(YEAR FROM AGE(CURRENT_DATE, candidate.birth_date))::int
          BETWEEN me.min_age AND me.max_age
        AND me.age BETWEEN candidate.min_age AND candidate.max_age
        AND NOT EXISTS (
          SELECT 1 FROM dating_swipes swipe
          WHERE swipe.actor_uid = me.uid AND swipe.target_uid = candidate.uid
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
    SELECT uid, display_name, photo_url, bio, interests, age, distance_m
    FROM nearby
    WHERE distance_m <= LEAST(max_distance_km, my_max_distance_km) * 1000
    ORDER BY distance_m ASC
    LIMIT 100
  `);

  const response = rows.rows.map((row) => ({
    uid: row.uid,
    displayName: row.display_name,
    photoUrl: row.photo_url,
    bio: row.bio,
    interests: row.interests ?? [],
    age: Number(row.age),
    approximateDistanceKm: approximateDistanceKm(Number(row.distance_m)),
  }));
  res.json(GetDatingCandidatesResponse.parse(response));
  },
);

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
        return { available: false as const, matched: false };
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
      if (blocked) return { available: false as const, matched: false };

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
          AND 6371000 * acos(LEAST(1, GREATEST(-1,
            cos(radians(actor_location.lat)) * cos(radians(target_location.lat)) *
            cos(radians(target_location.lng) - radians(actor_location.lng)) +
            sin(radians(actor_location.lat)) * sin(radians(target_location.lat))
          ))) <= LEAST(actor.max_distance_km, target.max_distance_km) * 1000
      `);
      if (!compatible.rows[0]?.compatible) {
        return { available: false as const, matched: false };
      }

      const [existing] = await tx
        .select({ direction: datingSwipesTable.direction })
        .from(datingSwipesTable)
        .where(
          and(
            eq(datingSwipesTable.actorUid, actorUid),
            eq(datingSwipesTable.targetUid, targetUid),
          ),
        )
        .limit(1);
      if (existing) {
        if (existing.direction !== "like" || direction !== "like") {
          return { available: true as const, matched: false };
        }
      } else {
        await tx
          .insert(datingSwipesTable)
          .values({ actorUid, targetUid, direction })
          .onConflictDoNothing();
      }

      if (direction !== "like") {
        return { available: true as const, matched: false };
      }
      const [reverseLike] = await tx
        .select({ id: datingSwipesTable.id })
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
        return { available: true as const, matched: false };
      }

      const uidA = actorUid < targetUid ? actorUid : targetUid;
      const uidB = actorUid < targetUid ? targetUid : actorUid;
      await tx
        .insert(datingMatchesTable)
        .values({ uidA, uidB, status: "active" })
        .onConflictDoNothing();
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
        uidA,
        uidB,
        matchedAt: match?.matchedAt ?? new Date(),
      };
    });

    if (!outcome.available) {
      res.status(404).json({ message: "This Dating profile is no longer available." });
      return;
    }
    if (outcome.matched) {
      const mirrorSynced = await syncDatingChatAccess(
        outcome.uidA!,
        outcome.uidB!,
        outcome.matchedAt!,
      );
      if (!mirrorSynced) {
        res.status(503).json({
          message: "Your match is saved. Chat is still being prepared; please retry.",
        });
        return;
      }
    }
    res.json(
      SwipeDatingCandidateResponse.parse({ peerUid: targetUid, matched: outcome.matched }),
    );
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
    age: number;
  }>(sql`
    SELECT
      match.uid_a,
      match.uid_b,
      match.matched_at,
      CASE WHEN match.uid_a = ${uid} THEN match.uid_b ELSE match.uid_a END AS peer_uid,
      person.display_name,
      person.photo_url,
      EXTRACT(YEAR FROM AGE(CURRENT_DATE, dating.birth_date))::int AS age
    FROM dating_matches match
    JOIN dating_profiles dating
      ON dating.uid = CASE WHEN match.uid_a = ${uid} THEN match.uid_b ELSE match.uid_a END
    JOIN profiles person ON person.uid = dating.uid
    WHERE match.status = 'active'
      AND (${uid} = match.uid_a OR ${uid} = match.uid_b)
      AND NOT EXISTS (
        SELECT 1 FROM dating_blocks block
        WHERE (block.blocker_uid = ${uid} AND block.blocked_uid = dating.uid)
           OR (block.blocker_uid = dating.uid AND block.blocked_uid = ${uid})
      )
    ORDER BY match.matched_at DESC
  `);
  const matchItems = rows.rows.map((row) => ({
    uid: row.peer_uid,
    displayName: row.display_name,
    photoUrl: row.photo_url,
    age: Number(row.age),
    matchedAt:
      row.matched_at instanceof Date
        ? row.matched_at.toISOString()
        : new Date(row.matched_at).toISOString(),
  }));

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
  } catch {
    res.status(503).json({ message: "Matches are still syncing. Please retry." });
    return;
  }
  res.json(GetDatingMatchesResponse.parse(matchItems));
});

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
          details: parsed.data.details ?? null,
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

      const [{ total }] = await db
        .select({ total: sql<number>`count(*)::int` })
        .from(userReportsTable)
        .where(eq(userReportsTable.reportedUid, targetUid));
      if (Number(total) > 0 && Number(total) % 3 === 0) {
        await db
          .insert(userStatsTable)
          .values({
            userUid: targetUid,
            trustScore: 50,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: userStatsTable.userUid,
            set: {
              trustScore: sql`GREATEST(0, ${userStatsTable.trustScore} - 50)`,
              updatedAt: new Date(),
            },
          });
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

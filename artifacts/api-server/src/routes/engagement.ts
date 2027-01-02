/**
 * Engagement & Retention routes — Phase 2
 *
 * POST /api/hubs/checkin          — resolve coords → Google Places, log check-in, update streak
 * GET  /api/hubs/:placeId/leaderboard — top users by check-in count at a venue
 * POST /api/profile-views         — record a profile view + fire "vibe-checked" push (24 h dedup)
 * POST /api/reviews               — submit a peer tag, adjust receiver trust score
 * GET  /api/users/:uid/stats      — hub_streaks + trust_score for any user
 */

import { Router, type IRouter } from "express";
import { eq, and, desc, gte, sql, count, lt, isNull, isNotNull, or, avg, inArray, notExists } from "drizzle-orm";
import {
  db,
  hubCheckinsTable,
  userStatsTable,
  profileViewsTable,
  reviewsTable,
  profilesTable,
  monthlyChampionsTable,
  trophiesTable,
  subscriptionsTable,
  revealRequestsTable,
  communityEventHostRatingsTable,
  communityEventsTable,
  venueOwnerProfilesTable,
  venueQrVerificationsTable,
} from "@workspace/db";
import { requireUid } from "../middlewares/requireUid";
import { createUserRateLimiter } from "../middlewares/rateLimit";
import { sendPush } from "../lib/push";
import { logger } from "../lib/logger";
import { getVerifiedSubscription } from "../lib/revenueCat";
import { adminDb, verifyAppCheckToken } from "../lib/firebaseAdmin";
import { z } from "zod/v4";
import { VerifyVenueQrBody } from "@workspace/api-zod";
import {
  calculateTrustScoreReviewStats,
  calculateWeightedReviewAverage,
  hasCurrentApprovedDatingPhotoReview,
  recalcUserRating,
} from "../lib/reviewRecalc";
import { getVerifiedExplorerStatuses } from "../lib/verifiedExplorer";
import { isProfileViewNotificationSubscriber } from "../lib/profileViewNotifications";

const router: IRouter = Router();

// ---------------------------------------------------------------------------
// Rate limiters
// ---------------------------------------------------------------------------

const checkinLimit = createUserRateLimiter({
  windowMs: 60_000,
  max: 20,
  name: "user-checkin",
});

const profileViewLimit = createUserRateLimiter({
  windowMs: 60_000,
  max: 60,
  name: "user-profile-view",
});

const reviewWriteLimit = createUserRateLimiter({
  windowMs: 60_000,
  max: 10,
  name: "user-review-write",
});
const subscriptionSyncLimit = createUserRateLimiter({
  windowMs: 60_000,
  max: 10,
  name: "user-subscription-sync",
});

// ---------------------------------------------------------------------------
// Google Places helpers
// ---------------------------------------------------------------------------

interface PlacesResult {
  placeId: string;
  displayName: string;
  /** Straight-line distance from the queried point (haversine, rounded to m). */
  distanceM: number;
  /** WGS-84 latitude of the place centroid (from Google Places API). */
  lat: number;
  /** WGS-84 longitude of the place centroid (from Google Places API). */
  lng: number;
}

/** Haversine great-circle distance in metres between two WGS-84 coordinates. */
function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6_371_000;
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const dPhi = ((lat2 - lat1) * Math.PI) / 180;
  const dLambda = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dPhi / 2) ** 2 +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

const INCLUDED_PLACE_TYPES = [
  "restaurant",
  "cafe",
  "bar",
  "library",
  "gym",
  "university",
  "shopping_mall",
  "park",
  "museum",
  "movie_theater",
  "transit_station",
];

/**
 * Calls Google Places Nearby Search (New) API to return up to `maxResults`
 * venues within `radiusM` metres of the given coordinates, ordered by distance.
 * Returns an empty array if none are found or if the API key is not set.
 */
async function findNearbyPlaces(
  lat: number,
  lng: number,
  maxResults = 5,
  radiusM = 50,
): Promise<PlacesResult[]> {
  const apiKey = process.env["GOOGLE_API_KEY"];
  if (!apiKey) {
    logger.warn("GOOGLE_API_KEY not set — skipping Places lookup");
    return [];
  }

  try {
    const res = await fetch(
      "https://places.googleapis.com/v1/places:searchNearby",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask": "places.id,places.displayName,places.location",
        },
        body: JSON.stringify({
          includedTypes: INCLUDED_PLACE_TYPES,
          maxResultCount: maxResults,
          locationRestriction: {
            circle: {
              center: { latitude: lat, longitude: lng },
              radius: radiusM,
            },
          },
          rankPreference: "DISTANCE",
        }),
      },
    );

    if (!res.ok) {
      const text = await res.text();
      logger.warn(
        { status: res.status, body: text.slice(0, 200) },
        "Google Places API error",
      );
      return [];
    }

    const data = (await res.json()) as {
      places?: Array<{
        id?: string;
        displayName?: { text?: string };
        location?: { latitude?: number; longitude?: number };
      }>;
    };

    return (data.places ?? [])
      .filter(
        (p) =>
          !!p.id &&
          p.location?.latitude != null &&
          p.location?.longitude != null,
      )
      .map((p) => ({
        placeId: p.id!,
        displayName: p.displayName?.text ?? "Unknown place",
        distanceM: haversineMeters(
          lat,
          lng,
          p.location!.latitude!,
          p.location!.longitude!,
        ),
        lat: p.location!.latitude!,
        lng: p.location!.longitude!,
      }));
  } catch (err) {
    logger.warn(
      { err: (err as Error)?.message },
      "Google Places API request failed",
    );
    return [];
  }
}

/**
 * Fetches the currentPopularity integer (0–100) from the Google Places
 * Details (New) API. Returns null when the API key is absent, the request
 * fails, or the field is not available for this place (most venues do not
 * have live popularity data — the UI falls back to a static ring in that case).
 */
async function fetchPlacePopularity(placeId: string): Promise<number | null> {
  const apiKey = process.env["GOOGLE_API_KEY"];
  if (!apiKey) return null;
  try {
    const res = await fetch(
      `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`,
      {
        headers: {
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask": "currentPopularity",
        },
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { currentPopularity?: number };
    return typeof data.currentPopularity === "number"
      ? data.currentPopularity
      : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Streak helpers
// ---------------------------------------------------------------------------

/**
 * Returns the updated streak count for a place given the last check-in date.
 *
 * Rules:
 *   - Same calendar day  → no change (already checked in today)
 *   - Previous day       → increment by 1
 *   - Gap > 1 day        → reset to 1
 */
function computeNewStreak(
  currentStreak: number,
  lastCheckinDate: Date | null,
  today: Date,
): { streak: number; changed: boolean } {
  if (!lastCheckinDate) return { streak: 1, changed: true };

  const todayDay = today.toISOString().slice(0, 10);
  const lastDay = lastCheckinDate.toISOString().slice(0, 10);

  if (todayDay === lastDay) return { streak: currentStreak, changed: false };

  const diffMs = today.getTime() - lastCheckinDate.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 1) {
    return { streak: currentStreak + 1, changed: true };
  }
  // gap > 1 day → reset
  return { streak: 1, changed: true };
}

// ---------------------------------------------------------------------------
// POST /api/hubs/checkin
// ---------------------------------------------------------------------------

// 4-hour cooldown per (user, place) to prevent streak/leaderboard farming.
const CHECKIN_COOLDOWN_MS = 4 * 60 * 60 * 1000;
const OPEN_CHECKIN_RADIUS_M = 50;
const OPEN_CHECKIN_MAX_ACCURACY_M = 50;

function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = radians(lat2 - lat1);
  const dLng = radians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(lat1)) *
      Math.cos(radians(lat2)) *
      Math.sin(dLng / 2) ** 2;
  const boundedA = Math.min(1, Math.max(0, a));
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(boundedA), Math.sqrt(1 - boundedA));
}

const CheckinBody = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracy: z.number().finite().min(0).optional(),
  /** Expo exposes this OS mock-location signal on Android. It is not attestation. */
  mocked: z.boolean().optional(),
  /** When provided, skips the Google Places lookup and uses this venue directly. */
  placeId: z.string().optional(),
  /** Human-readable venue name supplied alongside an explicit placeId. */
  placeName: z.string().optional(),
});

router.post(
  "/hubs/checkin",
  requireUid,
  checkinLimit,
  async (req, res): Promise<void> => {
    const uid = req.uid!;
    const parsed = CheckinBody.safeParse(req.body);
    if (!parsed.success) {
      const invalidAccuracy = parsed.error.issues.some(
        (issue) => issue.path[0] === "accuracy",
      );
      res.status(400).json({
        error: invalidAccuracy ? "LOCATION_ACCURACY_TOO_LOW" : "INVALID_LOCATION",
        message: invalidAccuracy
          ? "Location accuracy data is invalid. Scan the venue QR code instead."
          : "Valid latitude and longitude are required.",
      });
      return;
    }
    const { lat, lng, accuracy, mocked } = parsed.data;

    // Resolve place: use the explicit placeId when the client already made a
    // /nearby call and the user picked from the multi-venue modal; otherwise
    // auto-resolve from GPS coords (single-venue path).
    let place: { placeId: string; displayName: string } | null;
    if (parsed.data.placeId) {
      place = {
        placeId: parsed.data.placeId,
        displayName: parsed.data.placeName ?? "Unknown place",
      };
    } else {
      const nearby = await findNearbyPlaces(lat, lng, 1);
      place = nearby[0] ?? null;
    }
    if (!place) {
      res
        .status(404)
        .json({ message: "No recognised venue found within 50 m" });
      return;
    }

    const now = new Date();
    const cooldownCutoff = new Date(now.getTime() - CHECKIN_COOLDOWN_MS);

    // ---------------------------------------------------------------------------
    // Load cooldown, venue mode, QR/open verification, and user stats together.
    // ---------------------------------------------------------------------------
    const [recentCheckinArr, registeredRow, qrRow, recentOpenVisitArr, statsRow] = await Promise.all([
      db
        .select({ createdAt: hubCheckinsTable.createdAt })
        .from(hubCheckinsTable)
        .where(
          and(
            eq(hubCheckinsTable.userUid, uid),
            eq(hubCheckinsTable.placeId, place.placeId),
            gte(hubCheckinsTable.createdAt, cooldownCutoff),
          ),
        )
        .orderBy(desc(hubCheckinsTable.createdAt))
        .limit(1),
      db
        .select({
          id: venueOwnerProfilesTable.id,
          businessName: venueOwnerProfilesTable.businessName,
          checkInMode: venueOwnerProfilesTable.checkInMode,
          lat: venueOwnerProfilesTable.lat,
          lng: venueOwnerProfilesTable.lng,
        })
        .from(venueOwnerProfilesTable)
        .where(
          and(
            eq(venueOwnerProfilesTable.placeId, place.placeId),
            eq(venueOwnerProfilesTable.isApproved, true),
          ),
        )
        .limit(1),
      db
        .select({ verifiedAt: venueQrVerificationsTable.verifiedAt })
        .from(venueQrVerificationsTable)
        .where(
          and(
            eq(venueQrVerificationsTable.userUid, uid),
            eq(venueQrVerificationsTable.placeId, place.placeId),
            eq(venueQrVerificationsTable.source, "qr"),
            gte(
              venueQrVerificationsTable.verifiedAt,
              new Date(now.getTime() - CHECKIN_COOLDOWN_MS),
            ),
          ),
        )
        .orderBy(desc(venueQrVerificationsTable.verifiedAt))
        .limit(1),
      db
        .select({ verifiedAt: venueQrVerificationsTable.verifiedAt })
        .from(venueQrVerificationsTable)
        .where(
          and(
            eq(venueQrVerificationsTable.userUid, uid),
            eq(venueQrVerificationsTable.placeId, place.placeId),
            eq(venueQrVerificationsTable.source, "open_location"),
            gte(venueQrVerificationsTable.verifiedAt, cooldownCutoff),
          ),
        )
        .orderBy(desc(venueQrVerificationsTable.verifiedAt))
        .limit(1),
      db
        .select()
        .from(userStatsTable)
        .where(eq(userStatsTable.userUid, uid))
        .limit(1),
    ]);

    // Cooldown gate — must come before the insert.
    const recentCheckin = recentCheckinArr[0];
    const recentOpenVisit = recentOpenVisitArr[0];
    if (recentCheckin || recentOpenVisit) {
      const remainingMs =
        (recentCheckin?.createdAt ?? recentOpenVisit!.verifiedAt).getTime() +
        CHECKIN_COOLDOWN_MS -
        now.getTime();
      const remainingMinutes = Math.max(1, Math.ceil(remainingMs / 60_000));
      res.status(403).json({
        error: "cooldown",
        remainingMinutes,
        message: "You already checked in here recently. Try again later.",
      });
      return;
    }

    const isRegisteredVenue = registeredRow.length > 0;
    const checkInMode = isRegisteredVenue
      ? registeredRow[0]?.checkInMode ?? "qr_only"
      : null;

    // If the place has a registered venue profile, use the owner's chosen
    // business name instead of whatever Google Places returned. This ensures
    // check-in records, leaderboards, and the post-check-in UI all display
    // the name the venue registered with — not the potentially-different
    // Google Maps display name.
    if (isRegisteredVenue && registeredRow[0].businessName) {
      place = { ...place, displayName: registeredRow[0].businessName };
    }

    const isQrVerified = qrRow.length > 0;
    const isOpenLocationCheckin =
      isRegisteredVenue && checkInMode === "open" && !isQrVerified;

    if (isOpenLocationCheckin) {
      if (process.env.NODE_ENV === "production") {
        const appCheckToken = req.get("X-Firebase-AppCheck");
        if (!appCheckToken) {
          res.status(403).json({
            error: "APP_CHECK_REQUIRED",
            message: "This device could not be verified. Scan the venue QR code instead.",
          });
          return;
        }
        if (!(await verifyAppCheckToken(appCheckToken))) {
          res.status(403).json({
            error: "APP_CHECK_INVALID",
            message: "This app or device could not be verified. Scan the venue QR code instead.",
          });
          return;
        }
      }

      const venueLat = Number(registeredRow[0]?.lat);
      const venueLng = Number(registeredRow[0]?.lng);
      if (!Number.isFinite(venueLat) || !Number.isFinite(venueLng)) {
        res.status(409).json({
          error: "VENUE_LOCATION_UNAVAILABLE",
          message: "This venue's location is unavailable. Scan its QR code instead.",
        });
        return;
      }
      if (mocked === true) {
        res.status(403).json({
          error: "MOCKED_LOCATION",
          message: "This device reported a simulated location. Scan the venue QR code instead.",
        });
        return;
      }
      if (accuracy === undefined || accuracy > OPEN_CHECKIN_MAX_ACCURACY_M) {
        res.status(403).json({
          error: "LOCATION_ACCURACY_TOO_LOW",
          message: "Your location is not precise enough to check in. Scan the venue QR code instead.",
        });
        return;
      }
      const distance = distanceMeters(lat, lng, venueLat, venueLng);
      if (distance > OPEN_CHECKIN_RADIUS_M) {
        res.status(403).json({
          error: "VENUE_OUT_OF_RANGE",
          message: "Move closer to the venue to check in.",
        });
        return;
      }
      if (distance + accuracy > OPEN_CHECKIN_RADIUS_M) {
        res.status(403).json({
          error: "LOCATION_UNCERTAIN",
          message: "Your location is too close to the venue boundary to verify safely. Scan the venue QR code instead.",
        });
        return;
      }

      await db.insert(venueQrVerificationsTable).values({
        userUid: uid,
        placeId: place.placeId,
        source: "open_location",
      });
    }

    // Match QR check-in privacy: accounts without a public profile can record
    // the verified visit, but never receive leaderboard or reward credit.
    if (isRegisteredVenue && (isOpenLocationCheckin || isQrVerified)) {
      const [visitor] = await db
        .select({ photoUrl: profilesTable.photoUrl, displayName: profilesTable.displayName })
        .from(profilesTable)
        .where(eq(profilesTable.uid, uid))
        .limit(1);
      if (!visitor?.photoUrl?.trim() || !visitor?.displayName?.trim()) {
        res.json({
          placeId: place.placeId,
          placeName: place.displayName,
          streak: 0,
          streak_points: 0,
          checkin_multiplier: 1,
          isRegisteredVenue: true,
          isQrVerified,
          checkInMode,
          privateOnly: true,
        });
        return;
      }
    }

    const stats = statsRow[0] ?? null;
    const prevStreaks = (stats?.hubStreaks ?? {}) as Record<string, number>;
    const prevStreak = prevStreaks[place.placeId] ?? 0;

    // Proximity-only path — registered venue but no QR scan yet.
    // We still insert a hub_checkins row (source='proximity') so the guest
    // appears on the venue owner's guest list, but we skip streak / pioneer
    // updates and return early without full leaderboard credit.
    if (isRegisteredVenue && checkInMode === "qr_only" && !isQrVerified) {
      await db.insert(hubCheckinsTable).values({
        userUid: uid,
        placeId: place.placeId,
        placeName: place.displayName,
        lat: String(lat),
        lng: String(lng),
        source: "proximity",
      });
      res.json({
        placeId: place.placeId,
        placeName: place.displayName,
        streak: prevStreak,
        streak_points: 0,
        checkin_multiplier: 1,
        isRegisteredVenue: true,
        isQrVerified: false,
        checkInMode,
        privateOnly: false,
      });
      return;
    }

    // All gates passed — record the check-in with full credit.
    await db.insert(hubCheckinsTable).values({
      userUid: uid,
      placeId: place.placeId,
      placeName: place.displayName,
      lat: String(lat),
      lng: String(lng),
      source: isQrVerified
        ? "qr_verified"
        : isOpenLocationCheckin
          ? "open_location"
          : "proximity",
    });

    // Full leaderboard credit — non-registered venue or already QR-verified.
    // Fetch the second-most-recent check-in at this place for streak logic
    // (the most recent is the one we just inserted).
    const [prevCheckinRow] = await db
      .select({ createdAt: hubCheckinsTable.createdAt })
      .from(hubCheckinsTable)
      .where(
        and(
          eq(hubCheckinsTable.userUid, uid),
          eq(hubCheckinsTable.placeId, place.placeId),
        ),
      )
      .orderBy(desc(hubCheckinsTable.createdAt))
      .offset(1)
      .limit(1);

    const { streak } = computeNewStreak(
      prevStreak,
      prevCheckinRow?.createdAt ?? null,
      now,
    );

    const newStreaks = { ...prevStreaks, [place.placeId]: streak };

    if (stats) {
      await db
        .update(userStatsTable)
        .set({ hubStreaks: newStreaks, lastStreakUpdate: now, updatedAt: now })
        .where(eq(userStatsTable.userUid, uid));
    } else {
      await db.insert(userStatsTable).values({
        userUid: uid,
        hubStreaks: newStreaks,
        lastStreakUpdate: now,
        trustScore: 100,
      });
    }

    // Pioneer multiplier: pioneers earn 1.5× streak points.
    // Defensive: limit() may return undefined in tests (mock returns void by default).
    const pioneerRows = await db
      .select({ isPioneer: profilesTable.isPioneer })
      .from(profilesTable)
      .where(eq(profilesTable.uid, uid))
      .limit(1);
    const isPioneer = Array.isArray(pioneerRows) && Boolean(pioneerRows[0]?.isPioneer);
    const checkinMultiplier = isPioneer ? 1.5 : 1.0;
    const streakPoints = Math.round(streak * checkinMultiplier);

    // Keep pioneer_score current after every QR-verified check-in.
    // Only qr_verified rows count toward the score — proximity rows are
    // visitor-list data only and must not inflate the leaderboard metric.
    if (isPioneer) {
      void db.execute(sql`
        UPDATE profiles
        SET pioneer_score = (
          (referral_count * 20)
          + (
              COALESCE(
                (SELECT COUNT(*) FROM hub_checkins WHERE user_uid = profiles.uid AND source IN ('qr_verified', 'open_location')),
                0
              ) * 2
            )
          + (chat_connections * 5)
        )
        WHERE uid = ${uid}
      `).catch(() => {});
    }

    res.json({
      placeId: place.placeId,
      placeName: place.displayName,
      streak,
      streak_points: streakPoints,
      checkin_multiplier: checkinMultiplier,
      isRegisteredVenue,
      isQrVerified,
      checkInMode,
      privateOnly: false,
    });

    // ── Crown-defense push ────────────────────────────────────────────────────
    // Fire-and-forget: if this check-in made the current user the new #1 for
    // the month at this venue (they overtook by exactly 1), notify whoever
    // just got dethroned.  Never blocks or delays the response above.
    void (async () => {
      try {
        const monthStart = new Date(
          Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
        );
        // Crown defense counts only QR-verified check-ins so proximity-only
        // rows cannot affect leaderboard rank or trigger dethronement pushes.
        const topTwo = await db
          .select({
            userUid: hubCheckinsTable.userUid,
            cnt: count(hubCheckinsTable.id),
            pushToken: profilesTable.pushToken,
            notificationPrefs: profilesTable.notificationPrefs,
          })
          .from(hubCheckinsTable)
          .leftJoin(profilesTable, eq(profilesTable.uid, hubCheckinsTable.userUid))
          .where(
            and(
              eq(hubCheckinsTable.placeId, place.placeId),
              gte(hubCheckinsTable.createdAt, monthStart),
              inArray(hubCheckinsTable.source, ["qr_verified", "open_location"]),
            ),
          )
          .groupBy(
            hubCheckinsTable.userUid,
            profilesTable.pushToken,
            profilesTable.notificationPrefs,
          )
          .orderBy(desc(sql`count(${hubCheckinsTable.id})`))
          .limit(2);

        if (
          topTwo.length >= 2 &&
          topTwo[0]!.userUid === uid &&
          Number(topTwo[0]!.cnt) === Number(topTwo[1]!.cnt) + 1 &&
          topTwo[1]!.pushToken &&
          topTwo[1]!.notificationPrefs?.notifyCrownDefense !== false
        ) {
          const [me] = await db
            .select({ displayName: profilesTable.displayName })
            .from(profilesTable)
            .where(eq(profilesTable.uid, uid))
            .limit(1);
          await sendPush(topTwo[1]!.pushToken, {
            title: "👑 You've been dethroned!",
            body: `${me?.displayName ?? "Someone"} just took your #1 spot at ${place.displayName}. Check in to reclaim your crown.`,
            data: { type: "crown_defense", placeId: place.placeId },
          });
        }
      } catch {
        /* noop — never fail the check-in response */
      }
    })();

    // ── Proactive crown-defense WARNING push ──────────────────────────────
    // Fire-and-forget: if the current user is #2 and within 2 check-ins of
    // the existing #1, warn the leader before they get dethroned.
    void (async () => {
      try {
        const monthStart = new Date(
          Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
        );
        // Only QR-verified rows count toward leaderboard ranking.
        const topTwo = await db
          .select({
            userUid: hubCheckinsTable.userUid,
            cnt: count(hubCheckinsTable.id),
            pushToken: profilesTable.pushToken,
            notificationPrefs: profilesTable.notificationPrefs,
          })
          .from(hubCheckinsTable)
          .leftJoin(profilesTable, eq(profilesTable.uid, hubCheckinsTable.userUid))
          .where(
            and(
              eq(hubCheckinsTable.placeId, place.placeId),
              gte(hubCheckinsTable.createdAt, monthStart),
              inArray(hubCheckinsTable.source, ["qr_verified", "open_location"]),
            ),
          )
          .groupBy(
            hubCheckinsTable.userUid,
            profilesTable.pushToken,
            profilesTable.notificationPrefs,
          )
          .orderBy(desc(sql`count(${hubCheckinsTable.id})`))
          .limit(2);

        // Only fire when current user is #2 (not #1) and within 2 check-ins of #1
        if (
          topTwo.length >= 2 &&
          topTwo[0]!.userUid !== uid &&
          topTwo[1]!.userUid === uid &&
          Number(topTwo[0]!.cnt) - Number(topTwo[1]!.cnt) <= 2 &&
          topTwo[0]!.pushToken &&
          topTwo[0]!.notificationPrefs?.notifyCrownDefense !== false
        ) {
          const [me] = await db
            .select({ displayName: profilesTable.displayName })
            .from(profilesTable)
            .where(eq(profilesTable.uid, uid))
            .limit(1);
          const gap = Number(topTwo[0]!.cnt) - Number(topTwo[1]!.cnt);
          await sendPush(topTwo[0]!.pushToken, {
            title: "⚠️ Your crown is under threat!",
            body: `${me?.displayName ?? "Someone"} is only ${gap} check-in${gap === 1 ? "" : "s"} behind you at ${place.displayName}. Time to check in!`,
            data: { type: "crown_defense", placeId: place.placeId },
          });
        }
      } catch {
        /* noop — never fail the check-in response */
      }
    })();
  },
);

// ---------------------------------------------------------------------------
// POST /api/hubs/qr-verify
// Validates the venue's QR token and records the user's physical presence,
// unlocking reward eligibility for their current check-in session.
// Body: { placeId: string, token: string }
// ---------------------------------------------------------------------------

const QrVerifyBody = VerifyVenueQrBody;

router.post(
  "/hubs/qr-verify",
  requireUid,
  checkinLimit,
  async (req, res): Promise<void> => {
    const uid = req.uid!;
    const parsed = QrVerifyBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: "placeId and a valid token are required" });
      return;
    }
    const { placeId, token } = parsed.data;

    // Look up the venue and validate the token.
    const [venue] = await db
      .select({
        id: venueOwnerProfilesTable.id,
        qrToken: venueOwnerProfilesTable.qrToken,
      })
      .from(venueOwnerProfilesTable)
      .where(
        and(
          eq(venueOwnerProfilesTable.placeId, placeId),
          eq(venueOwnerProfilesTable.isApproved, true),
        ),
      )
      .limit(1);

    if (!venue) {
      res.status(404).json({ message: "Venue not found or not approved" });
      return;
    }

    if (!venue.qrToken || venue.qrToken !== token) {
      res.status(403).json({ message: "Invalid QR code" });
      return;
    }

    // Record the verification (upsert-style: insert always — multiple scans in
    // the same session are harmless; the status query looks at the most recent).
    await db.insert(venueQrVerificationsTable).values({
      userUid: uid,
      placeId,
    });

    logger.info({ uid, placeId }, "venue QR verification recorded");

    // Photo-less accounts record a private visit only. In particular, do not
    // insert a public leaderboard/reward check-in or publish visitor identity.
    const [visitor] = await db
      .select({ photoUrl: profilesTable.photoUrl, displayName: profilesTable.displayName })
      .from(profilesTable)
      .where(eq(profilesTable.uid, uid))
      .limit(1);
    if (!visitor?.photoUrl?.trim() || !visitor.displayName.trim()) {
      res.json({ verified: true, streak: 0, privateOnly: true });
      return;
    }

    // Ensure the user has a hub_checkins row for this visit.
    // For registered venues the GPS /hubs/checkin returns early (no row inserted)
    // until QR is verified — so we insert one here so the user immediately earns
    // leaderboard credit upon scanning, without waiting for another GPS ping.
    const now = new Date();
    const fourHoursAgo = new Date(now.getTime() - 4 * 60 * 60 * 1000);
    const [recentCheckin] = await db
      .select({ id: hubCheckinsTable.id })
      .from(hubCheckinsTable)
      .where(
        and(
          eq(hubCheckinsTable.userUid, uid),
          eq(hubCheckinsTable.placeId, placeId),
          gte(hubCheckinsTable.createdAt, fourHoursAgo),
        ),
      )
      .orderBy(desc(hubCheckinsTable.createdAt))
      .limit(1);

    if (recentCheckin) {
      // Upgrade an existing proximity row to qr_verified so the source reflects
      // that the guest physically scanned the QR code.
      await db
        .update(hubCheckinsTable)
        .set({ source: "qr_verified" })
        .where(eq(hubCheckinsTable.id, recentCheckin.id));
      logger.info({ uid, placeId, id: recentCheckin.id }, "hub_checkins source upgraded to qr_verified");
    } else {
      await db.insert(hubCheckinsTable).values({ userUid: uid, placeId, source: "qr_verified" });
      logger.info({ uid, placeId }, "hub_checkins row inserted via QR verify");
    }

    // Apply leaderboard/streak credit.  We use the second-most-recent
    // QR-VERIFIED check-in at this place (offset 1) as the "previous" visit
    // for streak continuity — proximity-only rows must not count toward streak
    // since they do not earn leaderboard credit.
    let streak = 0;
    try {
      const [[statsRow], [prevCheckinRow]] = await Promise.all([
        db
          .select()
          .from(userStatsTable)
          .where(eq(userStatsTable.userUid, uid))
          .limit(1),
        db
          .select({ createdAt: hubCheckinsTable.createdAt })
          .from(hubCheckinsTable)
          .where(
            and(
              eq(hubCheckinsTable.userUid, uid),
              eq(hubCheckinsTable.placeId, placeId),
              inArray(hubCheckinsTable.source, ["qr_verified", "open_location"]),
            ),
          )
          .orderBy(desc(hubCheckinsTable.createdAt))
          .offset(1)
          .limit(1),
      ]);

      const prevStreaks = ((statsRow?.hubStreaks ?? {}) as Record<string, number>);
      const prevStreak = prevStreaks[placeId] ?? 0;
      const { streak: newStreak } = computeNewStreak(
        prevStreak,
        prevCheckinRow?.createdAt ?? null,
        now,
      );
      streak = newStreak;
      const newStreaks = { ...prevStreaks, [placeId]: streak };

      if (statsRow) {
        await db
          .update(userStatsTable)
          .set({ hubStreaks: newStreaks, lastStreakUpdate: now, updatedAt: now })
          .where(eq(userStatsTable.userUid, uid));
      } else {
        await db.insert(userStatsTable).values({
          userUid: uid,
          hubStreaks: newStreaks,
          lastStreakUpdate: now,
          trustScore: 100,
        });
      }
    } catch (e) {
      // Streak update failing should not block the verification response.
      logger.warn({ uid, placeId, err: e }, "qr-verify streak update failed");
    }

    res.json({ verified: true, streak });
  },
);

// ---------------------------------------------------------------------------
// GET /api/hubs/:placeId/checkin-status
// Returns the venue's check-in mode, recent QR verification, and whether the
// user has ever completed a location-validated open check-in there.
// Used by the venue page to decide whether to show the lock overlay.
// NOTE: must be registered BEFORE GET /hubs/:placeId/leaderboard.
// ---------------------------------------------------------------------------

router.get(
  "/hubs/:placeId/checkin-status",
  requireUid,
  async (req, res): Promise<void> => {
    const uid = req.uid!;
    const { placeId } = req.params as { placeId: string };
    const now = new Date();

    const [registeredRow, qrRow, openVisitRow] = await Promise.all([
      db
        .select({
          id: venueOwnerProfilesTable.id,
          checkInMode: venueOwnerProfilesTable.checkInMode,
        })
        .from(venueOwnerProfilesTable)
        .where(
          and(
            eq(venueOwnerProfilesTable.placeId, placeId),
            eq(venueOwnerProfilesTable.isApproved, true),
          ),
        )
        .limit(1),
      db
        .select({ verifiedAt: venueQrVerificationsTable.verifiedAt })
        .from(venueQrVerificationsTable)
        .where(
          and(
            eq(venueQrVerificationsTable.userUid, uid),
            eq(venueQrVerificationsTable.placeId, placeId),
            eq(venueQrVerificationsTable.source, "qr"),
            gte(
              venueQrVerificationsTable.verifiedAt,
              new Date(now.getTime() - CHECKIN_COOLDOWN_MS),
            ),
          ),
        )
        .orderBy(desc(venueQrVerificationsTable.verifiedAt))
        .limit(1),
      db
        .select({ id: venueQrVerificationsTable.id })
        .from(venueQrVerificationsTable)
        .where(
          and(
            eq(venueQrVerificationsTable.userUid, uid),
            eq(venueQrVerificationsTable.placeId, placeId),
            eq(venueQrVerificationsTable.source, "open_location"),
          ),
        )
        .limit(1),
    ]);

    res.json({
      isRegisteredVenue: registeredRow.length > 0,
      isQrVerified: qrRow.length > 0,
      checkInMode: registeredRow[0]?.checkInMode ?? null,
      hasOpenCheckin: openVisitRow.length > 0,
    });
  },
);

// ---------------------------------------------------------------------------
// GET /api/hubs/nearby?lat=&lng=
// Returns all recognised venues within 50 m (up to 5), ordered by distance.
// The frontend calls this first; if > 1 venue is returned it shows the
// SelectVenueModal so the user can pick before confirming a check-in.
// NOTE: this route MUST be registered before GET /hubs/:placeId/leaderboard
// so Express doesn't match "nearby" as a :placeId param.
// ---------------------------------------------------------------------------

router.get(
  "/hubs/nearby",
  requireUid,
  async (req, res): Promise<void> => {
    const lat = parseFloat(String(req.query["lat"]));
    const lng = parseFloat(String(req.query["lng"]));
    if (
      isNaN(lat) ||
      isNaN(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      res
        .status(400)
        .json({ message: "lat and lng query params are required (valid numbers)" });
      return;
    }

    const venues = await findNearbyPlaces(lat, lng, 5);
    if (venues.length === 0) {
      res
        .status(404)
        .json({ message: "No recognised venues found within 50 m" });
      return;
    }

    res.json({ venues });
  },
);

// ---------------------------------------------------------------------------
// GET /api/hubs/active
// Returns distinct venues with at least one check-in in the last 30 minutes,
// grouped by place. lat/lng are the average GPS coordinates of those check-ins
// (all within 50 m of the same venue, so the average is a good centroid).
// Used by HeatmapMap to render the real-time "people here now" pulsing layer.
// NOTE: registered before GET /hubs/:placeId/leaderboard to avoid Express
// matching "active" as a :placeId param.
// ---------------------------------------------------------------------------

router.get(
  "/hubs/active",
  requireUid,
  async (req, res): Promise<void> => {
    const thirtyMinsAgo = new Date(Date.now() - 30 * 60 * 1000);

    const rows = await db
      .select({
        placeId: hubCheckinsTable.placeId,
        placeName: hubCheckinsTable.placeName,
        lat: sql<string>`AVG(CAST(${hubCheckinsTable.lat} AS FLOAT8))`,
        lng: sql<string>`AVG(CAST(${hubCheckinsTable.lng} AS FLOAT8))`,
        checkinCount: count(hubCheckinsTable.id),
      })
      .from(hubCheckinsTable)
      .where(
        and(
          gte(hubCheckinsTable.createdAt, thirtyMinsAgo),
          isNotNull(hubCheckinsTable.lat),
          isNotNull(hubCheckinsTable.lng),
        ),
      )
      .groupBy(hubCheckinsTable.placeId, hubCheckinsTable.placeName)
      .orderBy(desc(count(hubCheckinsTable.id)))
      .limit(50);

    res.json({
      venues: rows.map((r) => ({
        placeId: r.placeId,
        placeName: r.placeName ?? "Unknown place",
        lat: Number(r.lat),
        lng: Number(r.lng),
        checkinCount: Number(r.checkinCount),
      })),
    });
  },
);

// ---------------------------------------------------------------------------
// GET /api/hubs/heatmap?lat=&lng=&radius=
// Returns nearby venues (within radius metres, default 1 000 m, max 5 000 m)
// with Google Places currentPopularity data for the density heat-circle layer.
// popularity is null when Google Places has no live data for a venue (common —
// only high-traffic venues tend to have currentPopularity; the UI renders a
// small static ring as a fallback in that case).
// NOTE: registered before GET /hubs/:placeId/leaderboard.
// ---------------------------------------------------------------------------

router.get(
  "/hubs/heatmap",
  requireUid,
  async (req, res): Promise<void> => {
    const lat = parseFloat(String(req.query["lat"]));
    const lng = parseFloat(String(req.query["lng"]));
    const radiusM = Math.min(
      5_000,
      Math.max(50, parseInt(String(req.query["radius"] ?? "1000"), 10) || 1_000),
    );

    if (
      isNaN(lat) ||
      isNaN(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      res
        .status(400)
        .json({ message: "lat and lng query params are required (valid numbers)" });
      return;
    }

    const venues = await findNearbyPlaces(lat, lng, 20, radiusM);

    // Fetch popularity for all venues in parallel — failures return null.
    const withPopularity = await Promise.all(
      venues.map(async (v) => ({
        placeId: v.placeId,
        displayName: v.displayName,
        lat: v.lat,
        lng: v.lng,
        distanceM: v.distanceM,
        popularity: await fetchPlacePopularity(v.placeId),
      })),
    );

    res.json({ venues: withPopularity });
  },
);

// ---------------------------------------------------------------------------
// GET /api/hubs/:placeId/leaderboard?period=all_time|current_month
// Returns top 20 users by check-in count at a given place.
// period defaults to "all_time".
// ---------------------------------------------------------------------------

router.get(
  "/hubs/:placeId/leaderboard",
  requireUid,
  async (req, res): Promise<void> => {
    const { placeId } = req.params as { placeId: string };
    const period =
      req.query["period"] === "current_month" ? "current_month" : "all_time";

    // For current_month, filter to rows from start of this month (UTC).
    const monthStart =
      period === "current_month"
        ? new Date(
            Date.UTC(
              new Date().getUTCFullYear(),
              new Date().getUTCMonth(),
              1,
            ),
          )
        : null;

    // Public leaderboard ranks only QR-verified check-ins so proximity-only
    // detections at registered QR venues don't inflate rankings. Unregistered
    // places have no venue QR; show proximity check-ins only for complete
    // public profiles so eligible visitors can appear in the Visitors list.
    const unregisteredProximity = and(
      eq(hubCheckinsTable.source, "proximity"),
      notExists(
        db
          .select({ id: venueOwnerProfilesTable.id })
          .from(venueOwnerProfilesTable)
          .where(
            and(
              eq(venueOwnerProfilesTable.placeId, hubCheckinsTable.placeId),
              eq(venueOwnerProfilesTable.isApproved, true),
            ),
          ),
      ),
      sql`COALESCE(TRIM(${profilesTable.displayName}), '') <> ''`,
      sql`COALESCE(TRIM(${profilesTable.photoUrl}), '') <> ''`,
    );
    const visibleSources = or(
      inArray(hubCheckinsTable.source, ["qr_verified", "open_location"]),
      unregisteredProximity,
    );
    const rows = await db
      .select({
        userUid: hubCheckinsTable.userUid,
        checkinCount: count(hubCheckinsTable.id).as("checkin_count"),
        displayName: profilesTable.displayName,
        photoUrl: profilesTable.photoUrl,
      })
      .from(hubCheckinsTable)
      .leftJoin(
        profilesTable,
        eq(profilesTable.uid, hubCheckinsTable.userUid),
      )
      .where(
        monthStart
          ? and(
              eq(hubCheckinsTable.placeId, placeId),
              gte(hubCheckinsTable.createdAt, monthStart),
              visibleSources,
            )
          : and(
              eq(hubCheckinsTable.placeId, placeId),
              visibleSources,
            ),
      )
      .groupBy(
        hubCheckinsTable.userUid,
        profilesTable.displayName,
        profilesTable.photoUrl,
      )
      .orderBy(desc(sql`count(${hubCheckinsTable.id})`))
      .limit(20);

    // Fetch UIDs that have won any trophy at this place (any month, any rank).
    // Allows the UI to show a "legendary" trophy icon next to past winners.
    const trophyRows = await db
      .selectDistinct({ userUid: trophiesTable.userUid })
      .from(trophiesTable)
      .where(eq(trophiesTable.hubId, placeId));
    const trophyWinnerUids = new Set(trophyRows.map((t) => t.userUid));

    res.json(
      rows.map((r, i) => ({
        rank: i + 1,
        uid: r.userUid,
        displayName: r.displayName ?? "Unknown",
        photoUrl: r.photoUrl ?? null,
        checkinCount: Number(r.checkinCount),
        hasTrophy: trophyWinnerUids.has(r.userUid),
      })),
    );
  },
);

// ---------------------------------------------------------------------------
// GET /api/users/:uid/champion-badges
// Returns all past monthly championship wins for a user (used for badge display).
// ---------------------------------------------------------------------------

router.get(
  "/users/:uid/champion-badges",
  requireUid,
  async (req, res): Promise<void> => {
    const { uid } = req.params as { uid: string };

    const badges = await db
      .select({
        placeId: monthlyChampionsTable.placeId,
        placeName: monthlyChampionsTable.placeName,
        month: monthlyChampionsTable.month,
        rank: monthlyChampionsTable.rank,
        checkinCount: monthlyChampionsTable.checkinCount,
      })
      .from(monthlyChampionsTable)
      .where(
        and(
          eq(monthlyChampionsTable.userUid, uid),
          eq(monthlyChampionsTable.rank, 1),
        ),
      )
      .orderBy(desc(monthlyChampionsTable.month))
      .limit(24); // up to 2 years of history

    res.json(badges);
  },
);

// ---------------------------------------------------------------------------
// GET /api/users/:uid/weekly-rankings
// Returns the user's final rank and check-in count for every venue they
// visited during the previous calendar week (Mon–Sun).
// ---------------------------------------------------------------------------

router.get(
  "/users/:uid/weekly-rankings",
  requireUid,
  async (req, res): Promise<void> => {
    const { uid } = req.params as { uid: string };

    const now = new Date();
    const dow = now.getUTCDay(); // 0=Sun, 1=Mon, ... 6=Sat
    // Previous Monday
    const daysSinceMon = dow === 0 ? 6 : dow - 1;
    const prevMon = new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate() - daysSinceMon - 7,
      ),
    );
    // Previous Sunday (exclusive upper bound)
    const prevSun = new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate() - daysSinceMon,
      ),
    );

    const rows = await db
      .select({
        placeId: hubCheckinsTable.placeId,
        placeName: hubCheckinsTable.placeName,
        userUid: hubCheckinsTable.userUid,
        checkinCount: count(hubCheckinsTable.id).as("checkin_count"),
      })
      .from(hubCheckinsTable)
      .where(
        and(
          gte(hubCheckinsTable.createdAt, prevMon),
          lt(hubCheckinsTable.createdAt, prevSun),
        ),
      )
      .groupBy(
        hubCheckinsTable.placeId,
        hubCheckinsTable.placeName,
        hubCheckinsTable.userUid,
      )
      .orderBy(
        hubCheckinsTable.placeId,
        desc(sql`count(${hubCheckinsTable.id})`),
      );

    // Compute rank per venue
    const venueMap = new Map<
      string,
      Array<{
        userUid: string;
        placeName: string | null;
        checkinCount: number;
        rank: number;
      }>
    >();

    for (const row of rows) {
      if (!venueMap.has(row.placeId)) {
        venueMap.set(row.placeId, []);
      }
      const arr = venueMap.get(row.placeId)!;
      arr.push({
        userUid: row.userUid,
        placeName: row.placeName ?? null,
        checkinCount: Number(row.checkinCount),
        rank: arr.length + 1,
      });
    }

    // Extract user's entries
    const userRankings: Array<{
      placeId: string;
      placeName: string | null;
      rank: number;
      checkinCount: number;
      weekStart: string;
    }> = [];

    for (const [placeId, entries] of venueMap) {
      const userEntry = entries.find((e) => e.userUid === uid);
      if (userEntry) {
        userRankings.push({
          placeId,
          placeName: userEntry.placeName,
          rank: userEntry.rank,
          checkinCount: userEntry.checkinCount,
          weekStart: prevMon.toISOString().slice(0, 10),
        });
      }
    }

    // Sort by rank ascending (best rank first), then by checkin count
    userRankings.sort((a, b) => a.rank - b.rank || b.checkinCount - a.checkinCount);

    res.json(userRankings);
  },
);

// ---------------------------------------------------------------------------
// POST /api/hubs/crown-monthly-champions
// Internal endpoint — called by the cron job on the 1st of each month.
// Identifies top visitor(s) for the previous month across all hubs and inserts
// them into monthly_champions. Protected by a shared secret header.
// ---------------------------------------------------------------------------

router.post(
  "/hubs/crown-monthly-champions",
  async (req, res): Promise<void> => {
    const secret = process.env["CRON_SECRET"];
    if (!secret || req.headers["x-cron-secret"] !== secret) {
      res.status(401).json({ message: "Unauthorized" });
      return;
    }

    // Determine the previous month window.
    const now = new Date();
    const prevMonthStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1),
    );
    const prevMonthEnd = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
    );
    // ISO date string for the month column: "YYYY-MM-01"
    const monthStr = prevMonthStart.toISOString().slice(0, 10);

    // Aggregate check-ins per (placeId, userUid) for the previous month.
    const rankings = await db
      .select({
        placeId: hubCheckinsTable.placeId,
        placeName: hubCheckinsTable.placeName,
        userUid: hubCheckinsTable.userUid,
        checkinCount: count(hubCheckinsTable.id).as("checkin_count"),
      })
      .from(hubCheckinsTable)
      .where(
        and(
          gte(hubCheckinsTable.createdAt, prevMonthStart),
          lt(hubCheckinsTable.createdAt, prevMonthEnd),
        ),
      )
      .groupBy(
        hubCheckinsTable.placeId,
        hubCheckinsTable.placeName,
        hubCheckinsTable.userUid,
      )
      .orderBy(
        hubCheckinsTable.placeId,
        desc(sql`count(${hubCheckinsTable.id})`),
      );

    if (rankings.length === 0) {
      res.json({ crowned: 0, trophies: 0, month: monthStr });
      return;
    }

    // Pick the top 3 users per place (ranks 1, 2, 3).
    // rankings is already sorted by (placeId ASC, checkin_count DESC).
    const placeRankings = new Map<
      string,
      Array<{ placeId: string; placeName: string | null; userUid: string; checkinCount: number; rank: number }>
    >();
    for (const row of rankings) {
      if (!placeRankings.has(row.placeId)) {
        placeRankings.set(row.placeId, []);
      }
      const arr = placeRankings.get(row.placeId)!;
      if (arr.length < 3) {
        arr.push({
          placeId: row.placeId,
          placeName: row.placeName ?? null,
          userUid: row.userUid,
          checkinCount: Number(row.checkinCount),
          rank: arr.length + 1,
        });
      }
    }

    const TROPHY_TYPE: Record<number, string> = { 1: "Gold", 2: "Silver", 3: "Bronze" };
    // "YYYY-MM" format for trophy month_year
    const monthYear = monthStr.slice(0, 7);

    let crowned = 0;
    let trophiesAwarded = 0;
    for (const entries of placeRankings.values()) {
      for (const entry of entries) {
        // Upsert monthly_champions (skip if job re-runs)
        try {
          await db
            .insert(monthlyChampionsTable)
            .values({
              placeId: entry.placeId,
              placeName: entry.placeName,
              userUid: entry.userUid,
              month: monthStr,
              rank: entry.rank,
              checkinCount: entry.checkinCount,
            })
            .onConflictDoNothing();
          if (entry.rank === 1) crowned++;
        } catch (err) {
          logger.warn({ err, placeId: entry.placeId, rank: entry.rank }, "champion insert skipped");
        }

        // Award trophy (skip on re-run via unique constraint)
        try {
          await db
            .insert(trophiesTable)
            .values({
              userUid: entry.userUid,
              hubId: entry.placeId,
              hubName: entry.placeName,
              monthYear,
              rankAchieved: entry.rank,
              trophyType: TROPHY_TYPE[entry.rank]!,
            })
            .onConflictDoNothing();
          trophiesAwarded++;
        } catch (err) {
          logger.warn({ err, placeId: entry.placeId, rank: entry.rank }, "trophy insert skipped");
        }
      }
    }

    // Recalculate pioneer_score for all pioneers after awarding trophies.
    // Formula: referral_count×20 + hub_checkin_count×2 + chat_connections×5
    try {
      await db.execute(sql`
        UPDATE profiles
        SET pioneer_score = (
          (referral_count * 20)
          + (
              COALESCE(
                (SELECT COUNT(*) FROM hub_checkins WHERE user_uid = profiles.uid),
                0
              ) * 2
            )
          + (chat_connections * 5)
        )
        WHERE is_pioneer = true
      `);
    } catch (err) {
      logger.warn({ err }, "pioneer score recalculation failed — non-fatal");
    }

    logger.info({ crowned, trophiesAwarded, month: monthStr }, "Monthly champions crowned");
    res.json({ crowned, trophiesAwarded, month: monthStr });
  },
);

// ---------------------------------------------------------------------------
// POST /api/profile-views
// Records a profile view and fires a "vibe-checked" push if 24 h have elapsed
// since the last notification to the same target from the same viewer.
// ---------------------------------------------------------------------------

const ProfileViewBody = z.object({
  targetUid: z.string().min(1),
});

// 24 h in ms
const VIBE_CHECKED_COOLDOWN_MS = 24 * 60 * 60 * 1000;

router.post(
  "/profile-views",
  requireUid,
  profileViewLimit,
  async (req, res): Promise<void> => {
    const viewerUid = req.uid!;
    const parsed = ProfileViewBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: "targetUid is required" });
      return;
    }
    const { targetUid } = parsed.data;

    if (viewerUid === targetUid) {
      res.status(400).json({ message: "Cannot view own profile" });
      return;
    }

    // ---------------------------------------------------------------------------
    // Free-tier view limit: 3 unique profiles per rolling 24 h window.
    // Plus/Pro subscribers are exempt. Look up the viewer's subscription row;
    // absent = free.
    // ---------------------------------------------------------------------------
    const [viewerSub] = await db
      .select({ tier: subscriptionsTable.tier, status: subscriptionsTable.status })
      .from(subscriptionsTable)
      .where(eq(subscriptionsTable.userUid, viewerUid))
      .limit(1);

    const viewerTier = viewerSub?.tier ?? "free";
    const isSubscribed =
      (viewerTier === "plus" || viewerTier === "pro") &&
      viewerSub?.status === "active";

    if (!isSubscribed) {
      const dayStart = new Date();
      dayStart.setHours(0, 0, 0, 0);

      const [{ todayCount }] = await db
        .select({ todayCount: count() })
        .from(profileViewsTable)
        .where(
          and(
            eq(profileViewsTable.viewerUid, viewerUid),
            gte(profileViewsTable.createdAt, dayStart),
          ),
        );

      const FREE_DAILY_VIEW_LIMIT = 3;
      if (todayCount >= FREE_DAILY_VIEW_LIMIT) {
        res.status(402).json({
          limitReached: true,
          tier: viewerTier,
          message: "Daily profile view limit reached. Upgrade to Met Plus for unlimited views.",
        });
        return;
      }
    }

    // Insert the view row
    await db.insert(profileViewsTable).values({ viewerUid, targetUid });

    // Check whether we've sent a push to this target from this viewer in
    // the last 24 h by looking at the most-recent view row.
    const cutoff = new Date(Date.now() - VIBE_CHECKED_COOLDOWN_MS);
    const [recentView] = await db
      .select({ id: profileViewsTable.id })
      .from(profileViewsTable)
      .where(
        and(
          eq(profileViewsTable.viewerUid, viewerUid),
          eq(profileViewsTable.targetUid, targetUid),
          gte(profileViewsTable.createdAt, cutoff),
        ),
      )
      .orderBy(desc(profileViewsTable.createdAt))
      .limit(2); // first row = the one we just inserted; second = previous

    // Fetch the second row (the previous view within 24 h)
    const [, prevView] = await db
      .select({ id: profileViewsTable.id })
      .from(profileViewsTable)
      .where(
        and(
          eq(profileViewsTable.viewerUid, viewerUid),
          eq(profileViewsTable.targetUid, targetUid),
          gte(profileViewsTable.createdAt, cutoff),
        ),
      )
      .orderBy(desc(profileViewsTable.createdAt))
      .offset(1)
      .limit(1);

    // Only send push if no previous view from this viewer to this target in 24 h
    const pushSent = !prevView;

    if (pushSent) {
      const [target] = await db
        .select({
          pushToken: profilesTable.pushToken,
          notificationPrefs: profilesTable.notificationPrefs,
        })
        .from(profilesTable)
        .where(eq(profilesTable.uid, targetUid))
        .limit(1);

      const [targetSubscription] = await db
        .select({
          tier: subscriptionsTable.tier,
          status: subscriptionsTable.status,
          expiryDate: subscriptionsTable.expiryDate,
        })
        .from(subscriptionsTable)
        .where(eq(subscriptionsTable.userUid, targetUid))
        .limit(1);

      const prefs = target?.notificationPrefs as
        | { notifyNewEncounters?: boolean; notifyReencounter?: boolean; notifyChat?: boolean }
        | null
        | undefined;

      // Profile-view alerts are a paid feature, in addition to respecting
      // the user's existing discovery notification setting.
      if (
        target?.pushToken &&
        isProfileViewNotificationSubscriber(targetSubscription) &&
        prefs?.notifyNewEncounters !== false
      ) {
        await sendPush(target.pushToken, {
          title: "Someone's checking you out 👀",
          body: "Someone viewed your profile. Say hi?",
          data: { type: "encounter", fromUid: viewerUid },
        });
      }
    }

    res.json({ recorded: true, pushSent });
  },
);

// ---------------------------------------------------------------------------
// POST /api/reviews
// Saves a peer review after its encounter-specific eligibility checks. Trust
// Score is recomputed from all saved reviews by recalcUserRating.
// ---------------------------------------------------------------------------

const ALLOWED_VIBE_TAGS = new Set([
  "kind",
  "reliable",
  "open",
  "funny",
  "professional",
]);

const ReviewBody = z.object({
  receiverUid: z.string().min(1),
  starRating: z.number().int().min(1).max(5),
  vibeTags: z.array(z.string().max(30)).max(5).optional().default([]),
  context: z.enum(["chat", "meeting"]).optional().default("chat"),
  edit: z.boolean().optional().default(false),
});

// Chat-review co-location window — both users must have checked in to the
// same place within the last CO_LOCATION_WINDOW_MS milliseconds.
const CO_LOCATION_WINDOW_MS = 24 * 60 * 60 * 1000;
// Each hub check-in is modelled as a session lasting CO_SESSION_DURATION_MS
// from the check-in timestamp (hub_checkins has no explicit checkout column).
// This lets us compute real interval overlap between two users' sessions.
const CO_SESSION_DURATION_MS = 2 * 60 * 60 * 1000; // 2 h assumed session
// Minimum cumulative interval overlap required to permit a review.
const CO_MIN_OVERLAP_MS = 30 * 60 * 1000; // 30 min

async function hasRecentCoLocation(
  reviewerUid: string,
  receiverUid: string,
): Promise<boolean> {
  const windowStart = new Date(Date.now() - CO_LOCATION_WINDOW_MS);
  const reviewerCheckins = await db
    .select({
      placeId: hubCheckinsTable.placeId,
      createdAt: hubCheckinsTable.createdAt,
    })
    .from(hubCheckinsTable)
    .where(
      and(
        eq(hubCheckinsTable.userUid, reviewerUid),
        gte(hubCheckinsTable.createdAt, windowStart),
      ),
    );
  const reviewerPlaceIds = [...new Set(reviewerCheckins.map((row) => row.placeId))];
  if (reviewerPlaceIds.length === 0) return false;

  const receiverCheckins = await db
    .select({
      placeId: hubCheckinsTable.placeId,
      createdAt: hubCheckinsTable.createdAt,
    })
    .from(hubCheckinsTable)
    .where(
      and(
        eq(hubCheckinsTable.userUid, receiverUid),
        gte(hubCheckinsTable.createdAt, windowStart),
        inArray(hubCheckinsTable.placeId, reviewerPlaceIds),
      ),
    );
  if (receiverCheckins.length === 0) return false;

  type Interval = { start: number; end: number };
  const reviewerByPlace = new Map<string, Interval[]>();
  for (const checkin of reviewerCheckins) {
    const start = checkin.createdAt.getTime();
    const sessions = reviewerByPlace.get(checkin.placeId) ?? [];
    sessions.push({ start, end: start + CO_SESSION_DURATION_MS });
    reviewerByPlace.set(checkin.placeId, sessions);
  }

  let totalOverlapMs = 0;
  for (const checkin of receiverCheckins) {
    const receiverStart = checkin.createdAt.getTime();
    const receiverEnd = receiverStart + CO_SESSION_DURATION_MS;
    for (const reviewerSession of reviewerByPlace.get(checkin.placeId) ?? []) {
      const overlapStart = Math.max(reviewerSession.start, receiverStart);
      const overlapEnd = Math.min(reviewerSession.end, receiverEnd);
      if (overlapEnd > overlapStart) {
        totalOverlapMs += overlapEnd - overlapStart;
      }
    }
  }
  return totalOverlapMs >= CO_MIN_OVERLAP_MS;
}

router.get(
  "/meeting-reviews/:receiverUid",
  requireUid,
  async (req, res): Promise<void> => {
    const reviewerUid = req.uid!;
    const { receiverUid } = req.params as { receiverUid: string };
    if (reviewerUid === receiverUid) {
      res.status(400).json({ message: "invalid_review_request" });
      return;
    }

    let meetingEnded = false;
    try {
      const encounterSnap = await adminDb()
        .collection("users")
        .doc(reviewerUid)
        .collection("met_people")
        .doc(receiverUid)
        .get();
      if (!encounterSnap.exists) {
        res.status(403).json({ message: "encounter_required" });
        return;
      }
      meetingEnded = Boolean(encounterSnap.data()?.["meetingEndedAt"]);
    } catch (err) {
      req.log.warn(
        { err: (err as Error)?.message, reviewerUid, receiverUid },
        "Firestore encounter check failed — denying review lookup",
      );
      res.status(403).json({ message: "encounter_required" });
      return;
    }

    const [savedReview] = await db
      .select({
        starRating: reviewsTable.starRating,
        vibeTags: reviewsTable.vibeTags,
        editCount: reviewsTable.editCount,
      })
      .from(reviewsTable)
      .where(
        and(
          eq(reviewsTable.reviewerUid, reviewerUid),
          eq(reviewsTable.receiverUid, receiverUid),
          eq(reviewsTable.context, "meeting"),
        ),
      )
      .limit(1);

    if (savedReview) {
      res.json({
        review: {
          starRating: savedReview.starRating ?? 0,
          vibeTags: savedReview.vibeTags ?? [],
          editCount: savedReview.editCount,
        },
        canSubmit: false,
        canEdit: savedReview.editCount < 1,
        ended: meetingEnded,
      });
      return;
    }

    res.json({
      review: null,
      canSubmit: meetingEnded,
      canEdit: false,
      ended: meetingEnded,
    });
  },
);

router.post(
  "/meeting-reviews/:receiverUid/end",
  requireUid,
  reviewWriteLimit,
  async (req, res): Promise<void> => {
    const reviewerUid = req.uid!;
    const { receiverUid } = req.params as { receiverUid: string };
    if (reviewerUid === receiverUid) {
      res.status(400).json({ message: "invalid_review_request" });
      return;
    }

    try {
      const encounterRef = adminDb()
        .collection("users")
        .doc(reviewerUid)
        .collection("met_people")
        .doc(receiverUid);
      const encounterSnap = await encounterRef.get();
      if (!encounterSnap.exists) {
        res.status(403).json({ message: "encounter_required" });
        return;
      }

      // The caller's own encounter document is the private source of truth.
      // Repeated taps are harmless and never write the other user's document.
      if (!encounterSnap.data()?.["meetingEndedAt"]) {
        await encounterRef.set({ meetingEndedAt: new Date() }, { merge: true });
      }
    } catch (err) {
      req.log.warn(
        { err: (err as Error)?.message, reviewerUid, receiverUid },
        "Firestore meeting-end update failed — denying review prompt",
      );
      res.status(403).json({ message: "encounter_required" });
      return;
    }

    res.json({ ended: true });
  },
);

router.post(
  "/reviews",
  requireUid,
  reviewWriteLimit,
  async (req, res): Promise<void> => {
    const reviewerUid = req.uid!;
    const parsed = ReviewBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: "starRating (1–5) and receiverUid are required" });
      return;
    }
    const { receiverUid, starRating, vibeTags, context, edit } = parsed.data;

    if (reviewerUid === receiverUid) {
      res.status(400).json({ message: "Cannot review yourself" });
      return;
    }

    // ---------------------------------------------------------------------------
    // Firestore encounter guard — the reviewer must have at least one recorded
    // proximity encounter with the receiver (users/{reviewer}/met_people/{receiver}).
    // A Dating match or chat alone is not proof that the users met.
    // This prevents throwaway accounts from 5-star bombing a target's community
    // standing: creating a fake account and checking in to the same venue is not
    // enough; the two devices must have physically met via BLE/GPS.
    // Fail-closed: any Firestore error is treated as "no encounter".
    // ---------------------------------------------------------------------------
    let meetingEnded = false;
    try {
      const encounterSnap = await adminDb()
        .collection("users")
        .doc(reviewerUid)
        .collection("met_people")
        .doc(receiverUid)
        .get();
      if (!encounterSnap.exists) {
        res.status(403).json({
          message: "encounter_required",
          detail: "You can only review someone you have actually met.",
        });
        return;
      }
      meetingEnded = Boolean(encounterSnap.data()?.["meetingEndedAt"]);
    } catch (err) {
      req.log.warn(
        { err: (err as Error)?.message, reviewerUid, receiverUid },
        "Firestore encounter check failed — denying review",
      );
      res.status(403).json({
        message: "encounter_required",
        detail: "You can only review someone you have actually met.",
      });
      return;
    }

    let existingMeetingReview: { editCount: number } | undefined;
    if (context === "meeting") {
      [existingMeetingReview] = await db
        .select({ editCount: reviewsTable.editCount })
        .from(reviewsTable)
        .where(
          and(
            eq(reviewsTable.reviewerUid, reviewerUid),
            eq(reviewsTable.receiverUid, receiverUid),
            eq(reviewsTable.context, "meeting"),
          ),
        )
        .limit(1);

      if (edit && !existingMeetingReview) {
        res.status(409).json({ message: "meeting_review_not_found" });
        return;
      }
      if (edit && existingMeetingReview.editCount >= 1) {
        res.status(409).json({ message: "meeting_review_edit_limit_reached" });
        return;
      }
      if (!edit && existingMeetingReview) {
        res.status(409).json({ message: "meeting_review_already_submitted" });
        return;
      }
    }

    // Sanitise vibeTags — only allow known tag values
    const sanitisedVibeTags = vibeTags.filter((t) => ALLOWED_VIBE_TAGS.has(t));

    // ---------------------------------------------------------------------------
    // A new meeting review requires the caller to end their own recorded
    // encounter. Meeting edits remain available from the saved review.
    // Chat reviews retain their separate recent co-location requirement.
    if (context === "meeting" && !edit && !meetingEnded) {
      res.status(403).json({
        message: "meeting_not_ended",
        detail: "End your meeting in Met before leaving a review.",
      });
      return;
    }
    if (
      context === "chat" &&
      !(await hasRecentCoLocation(reviewerUid, receiverUid))
    ) {
      res.status(403).json({
        message: "co_location_required",
        detail: "Chat reviews require a recent visit to the same place.",
      });
      return;
    }

    const now = new Date();
    // Snapshot the reviewer's current, fully recalculated credibility. The
    // snapshot is replaced if this same review is edited later.
    await recalcUserRating(reviewerUid);
    const [reviewerStats] = await db
      .select({ trustScore: userStatsTable.trustScore })
      .from(userStatsTable)
      .where(eq(userStatsTable.userUid, reviewerUid))
      .limit(1);
    const reviewerTrustScore = reviewerStats?.trustScore ?? 100;

    // ---------------------------------------------------------------------------
    // Meeting reviews have a one-create / one-edit lifecycle. The conditional
    // update is atomic so simultaneous edit requests cannot exceed the limit.
    // ---------------------------------------------------------------------------
    if (context === "meeting" && edit) {
      const updated = await db
        .update(reviewsTable)
        .set({
          starRating,
          reviewerTrustScore,
          vibeTags: sanitisedVibeTags,
          editCount: sql`${reviewsTable.editCount} + 1`,
        })
        .where(
          and(
            eq(reviewsTable.reviewerUid, reviewerUid),
            eq(reviewsTable.receiverUid, receiverUid),
            eq(reviewsTable.context, "meeting"),
            eq(reviewsTable.editCount, 0),
          ),
        )
        .returning({ id: reviewsTable.id });
      if (updated.length === 0) {
        res.status(409).json({ message: "meeting_review_edit_limit_reached" });
        return;
      }
    } else if (context === "meeting") {
      const inserted = await db
        .insert(reviewsTable)
        .values({
          reviewerUid,
          receiverUid,
          context,
          starRating,
          reviewerTrustScore,
          vibeTags: sanitisedVibeTags,
        })
        .onConflictDoNothing()
        .returning({ id: reviewsTable.id });
      if (inserted.length === 0) {
        res.status(409).json({ message: "meeting_review_already_submitted" });
        return;
      }
    } else {
      try {
        await db.insert(reviewsTable).values({
          reviewerUid,
          receiverUid,
          context,
          starRating,
          reviewerTrustScore,
          vibeTags: sanitisedVibeTags,
        });
      } catch (err: unknown) {
        const msg = (err as { message?: string })?.message ?? "";
        if (msg.includes("reviews_reviewer_receiver_context_uniq")) {
          await db
            .update(reviewsTable)
            .set({
              starRating,
              reviewerTrustScore,
              vibeTags: sanitisedVibeTags,
            })
            .where(
              and(
                eq(reviewsTable.reviewerUid, reviewerUid),
                eq(reviewsTable.receiverUid, receiverUid),
                eq(reviewsTable.context, context),
              ),
            );
        } else {
          throw err;
        }
      }
    }

    // Recompute weighted average rating for receiver (extracted to shared helper
    // so the same logic runs when a connection is removed via /connections/remove).
    await recalcUserRating(receiverUid);

    res.json({
      recorded: true,
      edited: context === "meeting" && edit,
      editCount: context === "meeting" && edit ? 1 : 0,
    });
  },
);

// ---------------------------------------------------------------------------
// GET /api/users/:uid/review-summary
// Returns aggregated category scores for a user's received reviews.
// hasEnough=false when fewer than 3 scored reviews exist.
// ---------------------------------------------------------------------------

router.get(
  "/users/:uid/review-summary",
  requireUid,
  async (req, res): Promise<void> => {
    const { uid } = req.params as { uid: string };
    const callerUid = req.uid!;

    // Reveal-state guard: vibe-tag breakdown is only returned when the
    // caller is viewing their own profile OR has a mutually accepted
    // reveal with the target. Pre-reveal callers receive the same
    // aggregate-only shape as /community-standing.
    const isSelf = callerUid === uid;
    let isConnected = false;
    if (!isSelf) {
      const [connection] = await db
        .select({ id: revealRequestsTable.id })
        .from(revealRequestsTable)
        .where(
          and(
            eq(revealRequestsTable.status, "accepted"),
            or(
              and(
                eq(revealRequestsTable.senderUid, callerUid),
                eq(revealRequestsTable.recipientUid, uid),
              ),
              and(
                eq(revealRequestsTable.senderUid, uid),
                eq(revealRequestsTable.recipientUid, callerUid),
              ),
            ),
          ),
        )
        .limit(1);
      isConnected = !!connection;
    }

    const reviews = await db
      .select({
        starRating: reviewsTable.starRating,
        vibeTags: reviewsTable.vibeTags,
        reviewerTrustScore: reviewsTable.reviewerTrustScore,
      })
      .from(reviewsTable)
      .where(
        and(
          eq(reviewsTable.receiverUid, uid),
          isNotNull(reviewsTable.starRating),
        ),
      );

    const reviewCount = reviews.length;
    if (reviewCount < 3) {
      res.json({ count: reviewCount, hasEnough: false });
      return;
    }

    // Weighted average rating using reviewer trust scores
    const { averageRating: avgRating } =
      calculateWeightedReviewAverage(reviews);
    const communityStanding = avgRating > 0 ? ((avgRating - 1) / 4) * 100 : 0;
    const round2 = (n: number) => Math.round(n * 100) / 100;

    if (!isSelf && !isConnected) {
      // Pre-reveal callers: aggregate only, no vibe-tag breakdown.
      res.json({
        count: reviewCount,
        hasEnough: true,
        averageRating: round2(avgRating),
        communityStanding: Math.round(communityStanding),
      });
      return;
    }

    // Self-view or post-reveal: return full summary including vibe tags.
    const vibeTagCounts: Record<string, number> = {};
    for (const row of reviews) {
      const tags = (row.vibeTags as string[] | null) ?? [];
      for (const tag of tags) {
        vibeTagCounts[tag] = (vibeTagCounts[tag] ?? 0) + 1;
      }
    }

    res.json({
      count: reviewCount,
      hasEnough: true,
      averageRating: round2(avgRating),
      vibeTags: vibeTagCounts,
      communityStanding: Math.round(communityStanding),
    });
  },
);

// ---------------------------------------------------------------------------
// GET /api/users/:uid/community-standing
// Pre-reveal guard: returns only the aggregate standing score (count,
// hasEnough, averageRating, communityStanding). Vibe tag breakdown and
// individual dimension scores are withheld until after a mutual reveal.
// ---------------------------------------------------------------------------

router.get("/users/me/verified-explorer", requireUid, async (req, res): Promise<void> => {
  const uid = req.uid!;
  const status = (await getVerifiedExplorerStatuses([uid])).get(uid)!;
  res.set("Cache-Control", "no-store").json(status);
});

router.get(
  "/users/:uid/community-standing",
  requireUid,
  async (req, res): Promise<void> => {
    const { uid } = req.params as { uid: string };
    const explorerStatus = (await getVerifiedExplorerStatuses([uid])).get(uid)!;

    const reviews = await db
      .select({
        starRating: reviewsTable.starRating,
        reviewerTrustScore: reviewsTable.reviewerTrustScore,
      })
      .from(reviewsTable)
      .where(
        and(
          eq(reviewsTable.receiverUid, uid),
          isNotNull(reviewsTable.starRating),
        ),
      );

    const reviewCount = reviews.length;
    const [hostRatingRow] = await db
      .select({
        averageRating: avg(communityEventHostRatingsTable.rating),
        reviewCount: count(),
      })
      .from(communityEventHostRatingsTable)
      .innerJoin(
        communityEventsTable,
        eq(communityEventsTable.id, communityEventHostRatingsTable.eventId),
      )
      .where(and(
        eq(communityEventsTable.ownerUid, uid),
        eq(communityEventsTable.isHidden, false),
        sql`COALESCE(${communityEventsTable.endsAt}, ${communityEventsTable.startsAt}) <= NOW()`,
      ));
    const meetingHostRating = {
      averageRating: hostRatingRow?.averageRating == null
        ? null
        : Number(hostRatingRow.averageRating),
      reviewCount: Number(hostRatingRow?.reviewCount ?? 0),
    };

    const [pioneerRow] = await db
      .select({ isPioneer: profilesTable.isPioneer, pioneerScore: profilesTable.pioneerScore })
      .from(profilesTable)
      .where(eq(profilesTable.uid, uid))
      .limit(1);
    const isPioneer = Boolean(pioneerRow?.isPioneer);
    const pioneerScore = Number(pioneerRow?.pioneerScore ?? 0);

    const [trophyRow] = await db
      .select({ cnt: count() })
      .from(trophiesTable)
      .where(eq(trophiesTable.userUid, uid));
    const trophyCount = Number(trophyRow?.cnt ?? 0);

    const [statsRow] = await db
      .select({ trustScore: userStatsTable.trustScore })
      .from(userStatsTable)
      .where(eq(userStatsTable.userUid, uid))
      .limit(1);
    const trustScore = statsRow?.trustScore ?? 100;

    const [subRow] = await db
      .select({ tier: subscriptionsTable.tier, status: subscriptionsTable.status })
      .from(subscriptionsTable)
      .where(eq(subscriptionsTable.userUid, uid))
      .limit(1);
    const isSubscriber = (subRow?.tier === "plus" || subRow?.tier === "pro") && subRow?.status === "active";

    if (reviewCount < 3) {
      res.json({
        count: reviewCount,
        hasEnough: false,
        isPioneer,
        pioneerScore,
        trophyCount,
        trustScore,
        isSubscriber,
        isVerifiedExplorer: explorerStatus.isVerifiedExplorer,
        meetingHostRating,
      });
      return;
    }

    const { averageRating: avgRating } =
      calculateWeightedReviewAverage(reviews);
    const communityStanding = avgRating > 0 ? ((avgRating - 1) / 4) * 100 : 0;
    const round2 = (n: number) => Math.round(n * 100) / 100;

    res.json({
      count: reviewCount,
      hasEnough: true,
      averageRating: round2(avgRating),
      communityStanding: Math.round(communityStanding),
      isPioneer,
      pioneerScore,
      trophyCount,
      trustScore,
      isSubscriber,
      isVerifiedExplorer: explorerStatus.isVerifiedExplorer,
      meetingHostRating,
    });
  },
);

// ---------------------------------------------------------------------------
// GET /api/users/:uid/stats
// Returns hub_streaks and trust_score for any user.
// ---------------------------------------------------------------------------

router.get(
  "/users/:uid/stats",
  requireUid,
  async (req, res): Promise<void> => {
    const { uid } = req.params as { uid: string };

    const [stats] = await db
      .select()
      .from(userStatsTable)
      .where(eq(userStatsTable.userUid, uid))
      .limit(1);

    const rawReviews = await db
      .select({
        starRating: reviewsTable.starRating,
        reviewerTrustScore: reviewsTable.reviewerTrustScore,
      })
      .from(reviewsTable)
      .where(
        and(
          eq(reviewsTable.receiverUid, uid),
          isNotNull(reviewsTable.starRating),
        ),
      );
    const hasCurrentPhotoReview =
      await hasCurrentApprovedDatingPhotoReview(uid);
    const trustStats = calculateTrustScoreReviewStats(
      Array.isArray(rawReviews) ? rawReviews : [],
      hasCurrentPhotoReview,
    );
    if (stats && stats.trustScore !== trustStats.trustScore) {
      await db
        .update(userStatsTable)
        .set({ trustScore: trustStats.trustScore, updatedAt: new Date() })
        .where(eq(userStatsTable.userUid, uid));
    }

    res.json({
      userUid: uid,
      hubStreaks: (stats?.hubStreaks ?? {}) as Record<string, number>,
      trustScore: trustStats.trustScore,
      lastStreakUpdate: stats?.lastStreakUpdate?.toISOString() ?? null,
      averageRating: parseFloat((stats?.averageRating as string | null | undefined) ?? "0"),
      reviewCount: trustStats.reviewCount,
      ...(req.uid === uid
        ? {
            trustScoreBreakdown: {
              positive: trustStats.positiveReviewCount,
              neutral: trustStats.neutralReviewCount,
              negative: trustStats.negativeReviewCount,
            },
          }
        : {}),
    });
  },
);

// ---------------------------------------------------------------------------
// GET /api/user/subscription
// Returns the server-side subscription record for the authenticated user.
// ---------------------------------------------------------------------------
router.get(
  "/user/subscription",
  requireUid,
  async (req, res): Promise<void> => {
    const uid = req.uid!;
    const [sub] = await db
      .select()
      .from(subscriptionsTable)
      .where(eq(subscriptionsTable.userUid, uid))
      .limit(1);

    res.json({
      userUid: uid,
      tier: sub?.tier ?? "free",
      status: sub?.status ?? "inactive",
      expiryDate: sub?.expiryDate?.toISOString() ?? null,
    });
  },
);

// ---------------------------------------------------------------------------
// POST /api/user/subscription
// Syncs the authenticated user's RevenueCat tier to Postgres. The tier is
// verified server-side via RevenueCat's API — the client-submitted value is
// used only as a hint/fallback when the RC connector is unavailable.
// ---------------------------------------------------------------------------
const SyncSubscriptionBody = z.object({
  tier: z.enum(["free", "plus", "pro"]),
  status: z.enum(["active", "inactive"]),
});

router.post(
  "/user/subscription",
  requireUid,
  subscriptionSyncLimit,
  async (req, res): Promise<void> => {
    const uid = req.uid!;
    const parsed = SyncSubscriptionBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: "Invalid subscription body", errors: parsed.error.flatten() });
      return;
    }
    // Client values are only hints. Never downgrade a paid row when RevenueCat
    // cannot be reached, and never trust a client-supplied expiration date.
    const verified = await getVerifiedSubscription(req.accountId!);
    if (!verified) {
      res.status(503).json({
        message: "Subscription verification is temporarily unavailable.",
      });
      return;
    }
    const { tier, expiryDate } = verified;
    const status = tier === "free" ? "inactive" : "active";

    await db
      .insert(subscriptionsTable)
      .values({
        userUid: uid,
        accountId: req.accountId!,
        tier,
        status,
        expiryDate,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: subscriptionsTable.userUid,
        set: {
          tier,
          status,
          accountId: req.accountId!,
          expiryDate,
          updatedAt: new Date(),
        },
      });

    res.json({ success: true });
  },
);

// ---------------------------------------------------------------------------
// POST /api/dev/set-tier  (development only)
// Manually override a user's tier in the subscriptions table for testing.
// Disabled in production.
// ---------------------------------------------------------------------------
if (process.env.NODE_ENV !== "production") {
  const DevSetTierBody = z.object({
    tier: z.enum(["free", "plus", "pro"]),
  });

  router.post(
    "/dev/set-tier",
    requireUid,
    async (req, res): Promise<void> => {
      const uid = req.uid!;
      const parsed = DevSetTierBody.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ message: "tier must be free | plus | pro" });
        return;
      }
      const { tier } = parsed.data;
      const isActive = tier !== "free";
      await db
        .insert(subscriptionsTable)
        .values({
          userUid: uid,
          accountId: req.accountId!,
          tier,
          status: isActive ? "active" : "inactive",
          expiryDate: null,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: subscriptionsTable.userUid,
          set: {
            tier,
            status: isActive ? "active" : "inactive",
            accountId: req.accountId!,
            expiryDate: null,
            updatedAt: new Date(),
          },
        });

      res.json({ success: true, tier });
    },
  );
}

// ---------------------------------------------------------------------------
// POST /api/cron/weekly-recap
// Sends each active user a "Met Wrapped" push summarising the past 7 days.
// Protected by CRON_SECRET; designed to fire every Monday morning.
// ---------------------------------------------------------------------------
router.post("/cron/weekly-recap", async (req, res): Promise<void> => {
  const secret =
    (req.headers["x-cron-secret"] as string | undefined) ??
    (req.body as { secret?: string } | undefined)?.secret;
  if (!secret || secret !== process.env["CRON_SECRET"]) {
    res.status(401).json({ message: "Unauthorized" });
    return;
  }

  // ---------------------------------------------------------------------------
  // Derive the Monday 00:00 UTC of the current ISO week.
  // This is the dedup boundary: any user stamped on or after this timestamp
  // has already been claimed this week.
  // ---------------------------------------------------------------------------
  const now = new Date();
  const dayOfWeek = now.getUTCDay(); // 0 = Sun, 1 = Mon, …
  const daysFromMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  const weekStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysFromMonday),
  );

  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  // Aggregate check-ins per (user, venue) for the past 7 days.
  const rows = await db
    .select({
      userUid: hubCheckinsTable.userUid,
      placeId: hubCheckinsTable.placeId,
      placeName: hubCheckinsTable.placeName,
      cnt: count(hubCheckinsTable.id),
      pushToken: profilesTable.pushToken,
      notificationPrefs: profilesTable.notificationPrefs,
    })
    .from(hubCheckinsTable)
    .leftJoin(profilesTable, eq(profilesTable.uid, hubCheckinsTable.userUid))
    .where(gte(hubCheckinsTable.createdAt, sevenDaysAgo))
    .groupBy(
      hubCheckinsTable.userUid,
      hubCheckinsTable.placeId,
      hubCheckinsTable.placeName,
      profilesTable.pushToken,
      profilesTable.notificationPrefs,
    )
    .orderBy(desc(sql`count(${hubCheckinsTable.id})`));

  // Collapse to per-user summaries.  Only keep users with a push token.
  type UserSummary = {
    pushToken: string;
    venueSet: Set<string>;
    totalCheckins: number;
    topPlace: string | null;
  };
  const byUser = new Map<string, UserSummary>();

  for (const row of rows) {
    if (
      !row.pushToken ||
      row.notificationPrefs?.notifyWeeklyRecap === false
    ) {
      continue; // no token or opted out → cannot notify
    }
    if (!byUser.has(row.userUid)) {
      byUser.set(row.userUid, {
        pushToken: row.pushToken,
        venueSet: new Set(),
        totalCheckins: 0,
        topPlace: null,
      });
    }
    const entry = byUser.get(row.userUid)!;
    entry.venueSet.add(row.placeId);
    entry.totalCheckins += Number(row.cnt);
    if (!entry.topPlace) entry.topPlace = row.placeName; // rows ordered desc — first = highest
  }

  if (byUser.size === 0) {
    res.json({ sent: 0, skipped: 0 });
    return;
  }

  const candidateUids = [...byUser.keys()];

  // ---------------------------------------------------------------------------
  // Atomic pre-claim via UPSERT.
  //
  // Strategy: stamp last_weekly_recap_at = now BEFORE dispatching any push so
  // that concurrent cron runs (or a manual replay arriving while this request
  // is in-flight) see the stamp and cannot claim the same users.  RETURNING
  // gives us exactly the set of users this invocation successfully claimed.
  //
  // Semantics: "at most once" per ISO week.  If sendPush later fails for a
  // claimed user their recap is skipped for this week — a deliberate trade-off
  // that avoids spamming users on failure → retry cycles.
  //
  // For users who have no user_stats row yet (e.g. they never checked in before
  // this week), the INSERT path creates one and stamps it in the same operation.
  // ---------------------------------------------------------------------------
  const claimed = await db
    .insert(userStatsTable)
    .values(
      candidateUids.map((uid) => ({
        userUid: uid,
        lastWeeklyRecapAt: now,
        // Required NOT NULL fields with defaults — explicit here so Postgres
        // never rejects the INSERT on an existing row's conflict path.
        hubStreaks: {} as Record<string, number>,
        trustScore: 100,
        averageRating: "0",
        reviewCount: 0,
        updatedAt: now,
      })),
    )
    .onConflictDoUpdate({
      target: userStatsTable.userUid,
      set: {
        lastWeeklyRecapAt: now,
        updatedAt: now,
      },
      // Only claim users who have NOT already been sent a recap this week.
      // When this WHERE is false (lastWeeklyRecapAt >= weekStart) Postgres
      // performs a no-op update, and the row is NOT included in RETURNING.
      where: or(
        isNull(userStatsTable.lastWeeklyRecapAt),
        lt(userStatsTable.lastWeeklyRecapAt, weekStart),
      ),
    })
    .returning({ userUid: userStatsTable.userUid });

  const claimedSet = new Set(claimed.map((r) => r.userUid));
  const skipped = candidateUids.length - claimedSet.size;

  // Send only to users this invocation successfully claimed.
  const sends: Promise<void>[] = [];
  for (const [uid, data] of byUser) {
    if (!claimedSet.has(uid)) continue;
    const v = data.venueSet.size;
    const top = data.topPlace ?? "your spot";
    const body =
      `${v} venue${v !== 1 ? "s" : ""} visited, ` +
      `${data.totalCheckins} check-in${data.totalCheckins !== 1 ? "s" : ""} — ` +
      `you're a regular at ${top} ✨`;
    sends.push(
      sendPush(data.pushToken, {
        title: "Your week on Met 📊",
        body,
        data: { type: "weekly_recap" },
      }).catch(() => {}),
    );
  }

  await Promise.all(sends);
  res.json({ sent: sends.length, skipped });
});

export default router;

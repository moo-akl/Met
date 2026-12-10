import { Router, type IRouter } from "express";
import { z } from "zod";
import { createHash } from "crypto";
import { and, eq, count, or, sql } from "drizzle-orm";
import { requireUid } from "../middlewares/requireUid";
import { createUserRateLimiter } from "../middlewares/rateLimit";
import { adminDb } from "../lib/firebaseAdmin";
import {
  communityEventRsvpsTable,
  communityEventsTable,
  db,
  userReportsTable,
  userStatsTable,
  reviewsTable,
  venueContentReportsTable,
} from "@workspace/db";
import { recalcUserRating } from "../lib/reviewRecalc";

const router: IRouter = Router();
const appFeedbackLimit = createUserRateLimiter({
  name: "app-feedback",
  max: 5,
  windowMs: 15 * 60_000,
});
const userReportLimit = createUserRateLimiter({
  name: "user-report-submission",
  max: 20,
  windowMs: 60 * 60_000,
});

const AppFeedbackBody = z.object({
  category: z.enum(["general", "safety", "child_safety"]),
  message: z.string().trim().min(10).max(4000),
}).strict();

router.post(
  "/app-feedback",
  requireUid,
  appFeedbackLimit,
  async (req, res): Promise<void> => {
    let body: z.infer<typeof AppFeedbackBody>;
    try {
      body = AppFeedbackBody.parse(req.body);
    } catch (err) {
      res.status(400).json({ message: (err as Error).message });
      return;
    }

    try {
      // Keep feedback in the same team-monitored Firestore collection as
      // safety reports, while clearly separating it by kind and category.
      const docRef = await adminDb()
        .collection("reports")
        .add({
          kind: "in_app_feedback",
          reporterUid: req.uid!,
          category: body.category,
          message: body.message,
          createdAt: new Date().toISOString(),
          status: "open",
        });

      req.log?.info?.(
        { id: docRef.id, reporterUid: req.uid, category: body.category },
        "in-app feedback recorded",
      );
      res.status(201).json({ id: docRef.id });
    } catch (err) {
      req.log?.error?.({ err }, "failed to record in-app feedback");
      res.status(500).json({ message: "Failed to submit feedback" });
    }
  },
);

// Why server-side: App Store Review Guideline 1.2 requires the
// developer to "act on objectionable content reports within 24 hours".
// Local-only AsyncStorage reports (the previous behaviour) are
// invisible to us, which is an automatic rejection. We persist every
// report into a `reports` Firestore collection that the team can
// monitor with a saved query / dashboard.
//
// We also mirror to Postgres so we can efficiently count per-user and
// trigger automated trust-score penalties.
const ReportBody = z.object({
  encounterId: z.string().min(1).max(128),
  // The reported user's uid, when known. Optional because legacy
  // encounter rows on older clients don't carry it.
  reportedUid: z.string().min(1).max(128).optional().nullable(),
  reason: z.enum([
    "inappropriate",
    "harassment",
    "spam",
    "underage",
    "other",
  ]),
  // Verbatim copy of the offending message (if any) so reviewers have
  // context without having to query a second collection.
  revealMessage: z.string().max(2000).optional().nullable(),
});

// Trust-score penalty applied each time the count crosses a multiple of THRESHOLD.
const TRUST_PENALTY = 50;
const PENALTY_THRESHOLD = 3;

router.post("/reports", requireUid, userReportLimit, async (req, res) => {
  const reporterUid = req.uid!;
  let body: z.infer<typeof ReportBody>;
  try {
    body = ReportBody.parse(req.body);
  } catch (err) {
    res.status(400).json({ message: (err as Error).message });
    return;
  }

  // ── 1. Write to Firestore (primary copy, team can monitor) ───────────────
  let firestoreId: string | null = null;
  try {
    const docRef = await adminDb()
      .collection("reports")
      .add({
        reporterUid,
        reportedUid: body.reportedUid ?? null,
        encounterId: body.encounterId,
        reason: body.reason,
        revealMessage: body.revealMessage ?? null,
        createdAt: new Date().toISOString(),
        status: "open",
      });
    firestoreId = docRef.id;
    req.log?.info?.(
      { id: docRef.id, reporterUid, reason: body.reason },
      "report written to Firestore",
    );
  } catch (err) {
    req.log?.error?.({ err }, "failed to write report to Firestore");
    res.status(500).json({ message: "Failed to record report" });
    return;
  }

  // ── 2. Mirror to Postgres & apply trust-score penalty when needed ─────────
  if (body.reportedUid) {
    const reportedUid = body.reportedUid;
    try {
      // One row per reporter→reported pair (prevents vote-stuffing).
      await db
        .insert(userReportsTable)
        .values({
          reporterUid,
          reportedUid,
          reason: body.reason,
          firestoreId,
        })
        .onConflictDoNothing();

      // Count distinct reporters for this reported user.
      const [{ total }] = await db
        .select({ total: count() })
        .from(userReportsTable)
        .where(eq(userReportsTable.reportedUid, reportedUid));

      const reportCount = Number(total);

      // Apply penalty each time count crosses a multiple of PENALTY_THRESHOLD.
      if (reportCount > 0 && reportCount % PENALTY_THRESHOLD === 0) {
        const now = new Date();
        await db
          .insert(userStatsTable)
          .values({
            userUid: reportedUid,
            trustScore: Math.max(0, 100 - TRUST_PENALTY),
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: userStatsTable.userUid,
            set: {
              trustScore: sql`GREATEST(0, ${userStatsTable.trustScore} - ${TRUST_PENALTY})`,
              updatedAt: now,
            },
          });

        req.log?.info?.(
          { reportedUid, reportCount, penalty: TRUST_PENALTY },
          "trust_score penalised",
        );
      }

      // Remove reviews in both directions between reporter and reported user.
      // Without this, a rating written before the report continues to
      // influence the reported user's community standing — the same
      // ghost-rating problem that exists after connection removal.
      await db
        .delete(reviewsTable)
        .where(
          or(
            and(
              eq(reviewsTable.reviewerUid, reporterUid),
              eq(reviewsTable.receiverUid, reportedUid),
            ),
            and(
              eq(reviewsTable.reviewerUid, reportedUid),
              eq(reviewsTable.receiverUid, reporterUid),
            ),
          ),
        );

      // Recalculate community standing for both users immediately.
      await Promise.all([
        recalcUserRating(reporterUid),
        recalcUserRating(reportedUid),
      ]);
    } catch (err) {
      // Postgres mirror is best-effort — report is already safely in Firestore.
      req.log?.warn?.({ err }, "failed to mirror report to Postgres");
    }
  }

  res.json({ id: firestoreId });
});

// ---------------------------------------------------------------------------
// POST /api/venue-content-reports
//
// Guests report venue-generated UGC (events, announcements, the venue itself).
// Satisfies Apple App Store Review Guideline §5.1.2: apps with UGC must provide
// a mechanism for users to flag inappropriate content.
//
// The report is persisted in Firestore (primary, team-monitored) and mirrored
// to Postgres (venue_content_reports) for admin querying and bulk actions.
// ---------------------------------------------------------------------------
const VenueContentReportBody = z.object({
  entityType: z.enum(["event", "announcement", "venue"]),
  entityId: z.number().int().nonnegative().default(0),
  placeId: z.string().min(1).max(256),
  reason: z.enum(["inappropriate", "harassment", "spam", "offensive_image", "other"]),
});

router.post("/venue-content-reports", requireUid, userReportLimit, async (req, res) => {
  const reporterUid = req.uid!;
  let body: z.infer<typeof VenueContentReportBody>;
  try {
    body = VenueContentReportBody.parse(req.body);
  } catch (err) {
    res.status(400).json({ message: (err as Error).message });
    return;
  }

  // ── 1. Write to Firestore (primary, team monitors this collection) ─────────
  let firestoreId: string | null = null;
  try {
    const docRef = await adminDb()
      .collection("venue_content_reports")
      .add({
        reporterUid,
        entityType: body.entityType,
        entityId: body.entityId,
        placeId: body.placeId,
        reason: body.reason,
        createdAt: new Date().toISOString(),
        status: "open",
      });
    firestoreId = docRef.id;
    req.log?.info?.(
      { id: docRef.id, reporterUid, entityType: body.entityType, entityId: body.entityId, placeId: body.placeId },
      "venue content report written to Firestore",
    );
  } catch (err) {
    req.log?.error?.({ err }, "failed to write venue content report to Firestore");
    res.status(500).json({ message: "Failed to record report" });
    return;
  }

  // ── 2. Mirror to Postgres (best-effort; report is safe in Firestore) ───────
  try {
    await db
      .insert(venueContentReportsTable)
      .values({
        reporterUid,
        entityType: body.entityType,
        entityId: body.entityId,
        placeId: body.placeId,
        reason: body.reason,
        firestoreId,
      })
      .onConflictDoNothing(); // unique: reporter × entityType × entityId
  } catch (err) {
    req.log?.warn?.({ err }, "failed to mirror venue content report to Postgres");
  }

  res.json({ id: firestoreId });
});

const CommunityEventReportBody = z.object({
  eventId: z.number().int().positive(),
  reason: z.enum(["inappropriate", "harassment", "spam", "offensive_image", "other"]),
});

router.post("/community-event-reports", requireUid, userReportLimit, async (req, res) => {
  const reporterUid = req.uid!;
  const parsed = CommunityEventReportBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: "Invalid community event report." });
    return;
  }

  const [event] = await db
    .select()
    .from(communityEventsTable)
    .where(and(
      eq(communityEventsTable.id, parsed.data.eventId),
      eq(communityEventsTable.isHidden, false),
    ))
    .limit(1);
  if (!event) {
    res.status(404).json({ message: "Event not found." });
    return;
  }
  if (event.ownerUid === reporterUid) {
    res.status(403).json({ message: "You cannot report your own event." });
    return;
  }

  const [rsvp] = await db
    .select({ id: communityEventRsvpsTable.id })
    .from(communityEventRsvpsTable)
    .where(and(
      eq(communityEventRsvpsTable.eventId, event.id),
      eq(communityEventRsvpsTable.userUid, reporterUid),
    ))
    .limit(1);
  const mayView =
    event.visibility === "public" ||
    event.inviteeUids.includes(reporterUid) ||
    Boolean(rsvp);
  if (!mayView) {
    res.status(404).json({ message: "Event not found." });
    return;
  }

  const reportDocId = createHash("sha256")
    .update(`${reporterUid}:${event.id}`)
    .digest("hex");
  const firestoreId = `community-event-${reportDocId}`;
  try {
    await adminDb()
      .collection("venue_content_reports")
      .doc(firestoreId)
      .create({
        reporterUid,
        entityType: "community_event",
        entityId: event.id,
        placeId: "community-events",
        reason: parsed.data.reason,
        createdAt: new Date().toISOString(),
        status: "open",
      });
  } catch (error) {
    const code = (error as { code?: unknown })?.code;
    if (code === 6 || code === "already-exists" || code === "ALREADY_EXISTS") {
      res.status(409).json({ message: "You have already reported this event." });
      return;
    }
    req.log?.error?.({ error, eventId: event.id }, "failed to write community event report");
    res.status(500).json({ message: "Failed to record report." });
    return;
  }

  try {
    await db
      .insert(venueContentReportsTable)
      .values({
        reporterUid,
        entityType: "community_event",
        entityId: event.id,
        placeId: "community-events",
        reason: parsed.data.reason,
        firestoreId,
      })
      .onConflictDoNothing();
  } catch (error) {
    req.log?.warn?.({ error, eventId: event.id }, "failed to mirror community event report");
  }
  res.status(201).json({ id: firestoreId });
});

export default router;

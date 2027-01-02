import { vi, describe, it, expect, beforeAll, beforeEach } from "vitest";
import type { NextFunction, Request, Response } from "express";

// ---------------------------------------------------------------------------
// Hoisted Firestore adminDb mock — built before vi.mock() factories run so
// individual tests can override getMock.mockResolvedValueOnce().
// ---------------------------------------------------------------------------

const adminDbMocks = vi.hoisted(() => {
  const getMock = vi.fn();
  const setMock = vi.fn().mockResolvedValue(undefined);
  const innerDocMock = vi.fn().mockReturnValue({ get: getMock, set: setMock });
  const innerColMock = vi.fn().mockReturnValue({ doc: innerDocMock });
  const outerDocMock = vi.fn().mockReturnValue({ collection: innerColMock });
  const outerColMock = vi.fn().mockReturnValue({ doc: outerDocMock });
  const firestoreInstance = { collection: outerColMock };
  const adminDbFn = vi.fn().mockReturnValue(firestoreInstance);
  return { getMock, setMock, innerDocMock, innerColMock, outerDocMock, outerColMock, adminDbFn };
});

// ---------------------------------------------------------------------------
// Hoisted DB mock — standard Drizzle chain
// ---------------------------------------------------------------------------

const dbMocks = vi.hoisted(() => {
  const chain = {
    select: vi.fn().mockReturnThis(),
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    limit: vi.fn(),
    insert: vi.fn().mockReturnThis(),
    values: vi.fn().mockReturnThis(),
    update: vi.fn().mockReturnThis(),
    set: vi.fn().mockReturnThis(),
    returning: vi.fn(),
    offset: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    execute: vi.fn().mockResolvedValue(undefined),
    // Additional chain methods used by weekly-recap and other handlers
    leftJoin: vi.fn().mockReturnThis(),
    groupBy: vi.fn().mockReturnThis(),
    onConflictDoUpdate: vi.fn().mockReturnThis(),
    onConflictDoNothing: vi.fn().mockReturnThis(),
  };
  return { chain };
});

vi.mock("@workspace/db", () => ({
  db: dbMocks.chain,
  hubCheckinsTable: {
    userUid: "col:hub_user_uid",
    placeId: "col:hub_place_id",
    createdAt: "col:hub_created_at",
  },
  venueOwnerProfilesTable: {},
  venueQrVerificationsTable: {},
  // Provide column stubs for userStatsTable so that assertions on
  // onConflictDoUpdate({ target, set, where }) can verify the target is the
  // primary key and the set includes the dedup stamp.
  userStatsTable: {
    userUid: "col:user_uid",
    lastWeeklyRecapAt: "col:last_weekly_recap_at",
    updatedAt: "col:updated_at",
  },
  profileViewsTable: {
    id: "col:profile_view_id",
    viewerUid: "col:profile_viewer_uid",
    targetUid: "col:profile_target_uid",
    createdAt: "col:profile_view_created_at",
  },
  reviewsTable: {
    id: "col:review_id",
    reviewerUid: "col:reviewer_uid",
    receiverUid: "col:receiver_uid",
    context: "col:review_context",
    starRating: "col:star_rating",
    vibeTags: "col:vibe_tags",
    reviewerTrustScore: "col:reviewer_trust_score",
    editCount: "col:edit_count",
  },
  profilesTable: {
    uid: "col:profile_uid",
    pushToken: "col:profile_push_token",
    notificationPrefs: "col:profile_notification_prefs",
  },
  monthlyChampionsTable: {},
  trophiesTable: {},
  subscriptionsTable: {
    userUid: "col:subscription_user_uid",
    tier: "col:subscription_tier",
    status: "col:subscription_status",
    expiryDate: "col:subscription_expiry_date",
  },
  revealRequestsTable: {},
}));

vi.mock("../lib/firebaseAdmin", () => ({
  adminDb: adminDbMocks.adminDbFn,
  adminAuth: vi.fn(),
  adminStorage: vi.fn(),
  adminMessaging: vi.fn(),
  tryInitAdmin: vi.fn(() => null),
}));

vi.mock("../lib/firestoreMirror", () => ({
  mirrorProfileToFirestore: vi.fn().mockResolvedValue(undefined),
  recordSymmetricEncounter: vi.fn().mockResolvedValue(undefined),
  mirrorRevealRequest: vi.fn().mockResolvedValue(undefined),
  mirrorRevealStatus: vi.fn().mockResolvedValue(undefined),
  mirrorConnectionRemoval: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../middlewares/rateLimit", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../middlewares/rateLimit")>();
  return {
    ...actual,
    createUserRateLimiter: () =>
      (_req: Request, _res: Response, next: NextFunction) => next(),
  };
});

vi.mock("../lib/push", () => ({
  sendPush: vi.fn().mockResolvedValue(undefined),
  checkNearbyPushAllowed: vi.fn().mockReturnValue(false),
}));

vi.mock("../lib/revenueCat", () => ({
  getVerifiedSubscription: vi
    .fn()
    .mockResolvedValue({ tier: "free", expiryDate: null }),
}));

vi.mock("../lib/datingPhotoVerification", () => ({
  getDatingVerificationPhotoSet: vi.fn().mockResolvedValue({
    urls: [],
    fingerprint: "no-current-dating-photos",
  }),
}));

vi.mock("../lib/reviewRecalc", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../lib/reviewRecalc")>();
  return {
    ...actual,
    recalcUserRating: vi.fn().mockResolvedValue(undefined),
  };
});

// ---------------------------------------------------------------------------
// App — imported after mocks are registered.
// ---------------------------------------------------------------------------

import request from "supertest";
import app from "../app";
import { sendPush } from "../lib/push";
import { getDatingVerificationPhotoSet } from "../lib/datingPhotoVerification";
import { getVerifiedSubscription } from "../lib/revenueCat";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Returns a valid POST /api/reviews body. */
function reviewBody(overrides: Record<string, unknown> = {}) {
  return {
    receiverUid: "receiver-uid",
    starRating: 5,
    vibeTags: ["kind"],
    ...overrides,
  };
}

/** Minimal Auth header for the requireUid middleware (uid encoded in token). */
const AUTH_HEADER = "Bearer test-token-alice";

beforeAll(() => {
  delete process.env["REDIS_URL"];
  process.env["FIREBASE_SERVICE_ACCOUNT_JSON"] = JSON.stringify({
    project_id: "test",
    client_email: "test@test.com",
    private_key: "fake",
  });
});

beforeEach(() => {
  vi.resetAllMocks();

  // Restore default adminDb chain after resetAllMocks wipes the implementations.
  const getMock = adminDbMocks.getMock;
  adminDbMocks.setMock.mockResolvedValue(undefined);
  adminDbMocks.innerDocMock.mockReturnValue({
    get: getMock,
    set: adminDbMocks.setMock,
  });
  adminDbMocks.innerColMock.mockReturnValue({ doc: adminDbMocks.innerDocMock });
  adminDbMocks.outerDocMock.mockReturnValue({ collection: adminDbMocks.innerColMock });
  adminDbMocks.outerColMock.mockReturnValue({ doc: adminDbMocks.outerDocMock });
  adminDbMocks.adminDbFn.mockReturnValue({ collection: adminDbMocks.outerColMock });

  // Default db chain back to self-returning
  dbMocks.chain.select.mockReturnThis();
  dbMocks.chain.from.mockReturnThis();
  dbMocks.chain.where.mockReturnThis();
  dbMocks.chain.orderBy.mockReturnThis();
  dbMocks.chain.offset.mockReturnThis();
  dbMocks.chain.insert.mockReturnThis();
  dbMocks.chain.values.mockReturnThis();
  dbMocks.chain.update.mockReturnThis();
  dbMocks.chain.set.mockReturnThis();
  dbMocks.chain.limit.mockResolvedValue([]);
  dbMocks.chain.execute.mockResolvedValue(undefined);
  dbMocks.chain.leftJoin.mockReturnThis();
  dbMocks.chain.groupBy.mockReturnThis();
  dbMocks.chain.onConflictDoUpdate.mockReturnThis();
  dbMocks.chain.onConflictDoNothing.mockReturnThis();
  dbMocks.chain.returning.mockResolvedValue([]);
  // sendPush must return a Promise after resetAllMocks() wipes its implementation,
  // otherwise .catch(() => {}) in the weekly-recap handler throws.
  vi.mocked(sendPush).mockResolvedValue(undefined);
  vi.mocked(getDatingVerificationPhotoSet).mockResolvedValue({
    urls: [],
    fingerprint: "no-current-dating-photos",
  });
  vi.mocked(getVerifiedSubscription).mockResolvedValue({
    tier: "free",
    expiryDate: null,
  });
});

// ---------------------------------------------------------------------------
// Mock the requireUid middleware so tests don't need a real Firebase token.
// ---------------------------------------------------------------------------

vi.mock("../middlewares/requireUid", () => ({
  requireUid: (
    req: { uid?: string; headers: Record<string, string | undefined> },
    _res: unknown,
    next: () => void,
  ) => {
    req.uid = "alice";
    (req as typeof req & { accountId: string }).accountId = "account-alice";
    next();
  },
}));

describe("subscription synchronization", () => {
  it("preserves the current subscription row when RevenueCat verification is unavailable", async () => {
    vi.mocked(getVerifiedSubscription).mockResolvedValueOnce(null);

    const response = await request(app)
      .post("/api/user/subscription")
      .set("Authorization", AUTH_HEADER)
      .send({ tier: "free", status: "inactive" });

    expect(response.status).toBe(503);
    expect(dbMocks.chain.insert).not.toHaveBeenCalled();
  });

  it("stores the server-verified tier and expiration, not the client hint", async () => {
    const expiryDate = new Date("2027-01-20T00:00:00.000Z");
    vi.mocked(getVerifiedSubscription).mockResolvedValueOnce({
      tier: "plus",
      expiryDate,
    });

    const response = await request(app)
      .post("/api/user/subscription")
      .set("Authorization", AUTH_HEADER)
      .send({
        tier: "free",
        status: "inactive",
        expiryDate: "2099-01-01T00:00:00.000Z",
      });

    expect(response.status).toBe(200);
    expect(dbMocks.chain.values).toHaveBeenCalledWith(
      expect.objectContaining({
        tier: "plus",
        status: "active",
        expiryDate,
      }),
    );
  });
});

describe("POST /api/profile-views subscriber notifications", () => {
  async function recordProfileView(targetSubscription: {
    tier: string;
    status: string;
    expiryDate: Date | null;
  }) {
    dbMocks.chain.limit
      // Viewer subscription
      .mockResolvedValueOnce([{ tier: "plus", status: "active", expiryDate: null }])
      // New view row query and previous-view dedup query
      .mockResolvedValueOnce([{ id: 1 }])
      .mockResolvedValueOnce([])
      // Target push preferences and subscription
      .mockResolvedValueOnce([{
        pushToken: "target-push-token",
        notificationPrefs: null,
      }])
      .mockResolvedValueOnce([targetSubscription]);

    return request(app)
      .post("/api/profile-views")
      .set("Authorization", AUTH_HEADER)
      .send({ targetUid: "target-user" });
  }

  it("sends profile-view alerts to active subscribers", async () => {
    const response = await recordProfileView({
      tier: "plus",
      status: "active",
      expiryDate: null,
    });

    expect(response.status).toBe(200);
    expect(sendPush).toHaveBeenCalledWith(
      "target-push-token",
      expect.objectContaining({ data: { type: "encounter", fromUid: "alice" } }),
    );
  });

  it("does not send profile-view alerts to Free users", async () => {
    const response = await recordProfileView({
      tier: "free",
      status: "active",
      expiryDate: null,
    });

    expect(response.status).toBe(200);
    expect(sendPush).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Tests: POST /api/reviews — Firestore encounter guard
// ---------------------------------------------------------------------------

describe("QR-first private visits", () => {
  const token = "d4669f47-98ce-4120-89da-1316fc251952";
  it("records a private visit without publishing a leaderboard check-in", async () => {
    dbMocks.chain.limit
      .mockResolvedValueOnce([{ id: 1, qrToken: token }])
      .mockResolvedValueOnce([{ displayName: "Met visitor", photoUrl: null }]);
    const response = await request(app).post("/api/hubs/qr-verify")
      .set("Authorization", AUTH_HEADER)
      .send({ placeId: "test-hotspot", token });
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ verified: true, streak: 0, privateOnly: true });
    expect(dbMocks.chain.insert).toHaveBeenCalledTimes(1);
    expect(dbMocks.chain.values).toHaveBeenCalledWith({ userUid: "alice", placeId: "test-hotspot" });
    expect(dbMocks.chain.update).not.toHaveBeenCalled();
  });
  it("never confirms an invalid QR or writes a private visit for it", async () => {
    dbMocks.chain.limit.mockResolvedValueOnce([{ id: 1, qrToken: "different-token" }]);
    const response = await request(app).post("/api/hubs/qr-verify")
      .set("Authorization", AUTH_HEADER)
      .send({ placeId: "test-hotspot", token });
    expect(response.status).toBe(403);
    expect(dbMocks.chain.insert).not.toHaveBeenCalled();
  });
  it("preserves the public check-in path for completed profiles", async () => {
    dbMocks.chain.limit
      .mockResolvedValueOnce([{ id: 1, qrToken: token }])
      .mockResolvedValueOnce([{ displayName: "Alice", photoUrl: "https://example.com/photo.jpg" }])
      .mockResolvedValueOnce([]);
    const response = await request(app).post("/api/hubs/qr-verify")
      .set("Authorization", AUTH_HEADER)
      .send({ placeId: "test-hotspot", token });
    expect(response.status).toBe(200);
    expect(response.body.verified).toBe(true);
    expect(response.body.privateOnly).not.toBe(true);
    expect(dbMocks.chain.values).toHaveBeenCalledWith({
      userUid: "alice", placeId: "test-hotspot", source: "qr_verified",
    });
  });
});

describe("POST /api/reviews — Firestore encounter guard", () => {
  it("returns 400 when receiverUid is missing", async () => {
    const res = await request(app)
      .post("/api/reviews")
      .set("Authorization", AUTH_HEADER)
      .send({ starRating: 5 });

    expect(res.status).toBe(400);
  });

  it("returns 400 when reviewer tries to review themselves", async () => {
    const res = await request(app)
      .post("/api/reviews")
      .set("Authorization", AUTH_HEADER)
      .send(reviewBody({ receiverUid: "alice" }));

    expect(res.status).toBe(400);
    expect(res.body.message).toBe("Cannot review yourself");
  });

  it("returns 403 encounter_required when no Firestore met_people document exists", async () => {
    adminDbMocks.getMock.mockResolvedValueOnce({ exists: false });

    const res = await request(app)
      .post("/api/reviews")
      .set("Authorization", AUTH_HEADER)
      .send(reviewBody());

    expect(res.status).toBe(403);
    expect(res.body.message).toBe("encounter_required");
    expect(res.body.detail).toMatch(/actually met/i);
  });

  it("returns 403 encounter_required when Firestore get() throws", async () => {
    adminDbMocks.getMock.mockRejectedValueOnce(new Error("Firestore unavailable"));

    const res = await request(app)
      .post("/api/reviews")
      .set("Authorization", AUTH_HEADER)
      .send(reviewBody());

    expect(res.status).toBe(403);
    expect(res.body.message).toBe("encounter_required");
  });

  it("queries the correct Firestore path (users/{reviewer}/met_people/{receiver})", async () => {
    adminDbMocks.getMock.mockResolvedValueOnce({ exists: false });

    await request(app)
      .post("/api/reviews")
      .set("Authorization", AUTH_HEADER)
      .send(reviewBody({ receiverUid: "receiver-uid" }));

    expect(adminDbMocks.outerColMock).toHaveBeenCalledWith("users");
    expect(adminDbMocks.outerDocMock).toHaveBeenCalledWith("alice");
    expect(adminDbMocks.innerColMock).toHaveBeenCalledWith("met_people");
    expect(adminDbMocks.innerDocMock).toHaveBeenCalledWith("receiver-uid");
    expect(adminDbMocks.getMock).toHaveBeenCalledTimes(1);
  });

  it("passes the Firestore guard and proceeds to co-location check when encounter exists", async () => {
    adminDbMocks.getMock.mockResolvedValueOnce({
      exists: true,
      data: () => ({}),
    });

    // Reviewer has no recent hub check-ins → co_location_required
    dbMocks.chain.where.mockResolvedValueOnce([]);

    const res = await request(app)
      .post("/api/reviews")
      .set("Authorization", AUTH_HEADER)
      .send(reviewBody());

    expect(res.status).toBe(403);
    expect(res.body.message).toBe("co_location_required");
  });

  it("accepts a meeting review after the caller ends their recorded encounter", async () => {
    adminDbMocks.getMock.mockResolvedValueOnce({
      exists: true,
      data: () => ({ meetingEndedAt: new Date() }),
    });
    dbMocks.chain.returning.mockResolvedValueOnce([{ id: 1 }]);

    const res = await request(app)
      .post("/api/reviews")
      .set("Authorization", AUTH_HEADER)
      .send(reviewBody({ context: "meeting" }));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      recorded: true,
      edited: false,
      editCount: 0,
    });
    expect(dbMocks.chain.values).toHaveBeenCalledWith({
      reviewerUid: "alice",
      receiverUid: "receiver-uid",
      context: "meeting",
      starRating: 5,
      reviewerTrustScore: 100,
      vibeTags: ["kind"],
    });
  });

  it("does not allow a meeting review before the caller ends the encounter", async () => {
    adminDbMocks.getMock.mockResolvedValueOnce({
      exists: true,
      data: () => ({}),
    });

    const res = await request(app)
      .post("/api/reviews")
      .set("Authorization", AUTH_HEADER)
      .send(reviewBody({ context: "meeting" }));

    expect(res.status).toBe(403);
    expect(res.body.message).toBe("meeting_not_ended");
    expect(dbMocks.chain.insert).not.toHaveBeenCalled();
  });

  it("records a private meeting-ended marker only on the caller's encounter", async () => {
    adminDbMocks.getMock.mockResolvedValueOnce({
      exists: true,
      data: () => ({}),
    });

    const res = await request(app)
      .post("/api/meeting-reviews/receiver-uid/end")
      .set("Authorization", AUTH_HEADER)
      .send({});

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ended: true });
    expect(adminDbMocks.outerDocMock).toHaveBeenCalledWith("alice");
    expect(adminDbMocks.innerDocMock).toHaveBeenCalledWith("receiver-uid");
    expect(adminDbMocks.setMock).toHaveBeenCalledWith(
      { meetingEndedAt: expect.any(Date) },
      { merge: true },
    );
    expect(sendPush).not.toHaveBeenCalled();
  });

  it("does not record an end marker when the encounter does not exist", async () => {
    adminDbMocks.getMock.mockResolvedValueOnce({ exists: false });

    const res = await request(app)
      .post("/api/meeting-reviews/receiver-uid/end")
      .set("Authorization", AUTH_HEADER)
      .send({});

    expect(res.status).toBe(403);
    expect(res.body.message).toBe("encounter_required");
    expect(adminDbMocks.setMock).not.toHaveBeenCalled();
  });

  it("does not reset the caller's meeting-ended marker on a repeated tap", async () => {
    const meetingEndedAt = new Date("2026-12-30T12:00:00.000Z");
    adminDbMocks.getMock.mockResolvedValueOnce({
      exists: true,
      data: () => ({ meetingEndedAt }),
    });

    const res = await request(app)
      .post("/api/meeting-reviews/receiver-uid/end")
      .set("Authorization", AUTH_HEADER)
      .send({});

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ended: true });
    expect(adminDbMocks.setMock).not.toHaveBeenCalled();
  });

  it("rejects a second meeting review instead of replacing the first", async () => {
    adminDbMocks.getMock.mockResolvedValueOnce({
      exists: true,
      data: () => ({ meetingEndedAt: new Date() }),
    });
    dbMocks.chain.limit.mockResolvedValueOnce([{ editCount: 0 }]);

    const res = await request(app)
      .post("/api/reviews")
      .set("Authorization", AUTH_HEADER)
      .send(reviewBody({ context: "meeting" }));

    expect(res.status).toBe(409);
    expect(res.body.message).toBe("meeting_review_already_submitted");
    expect(dbMocks.chain.insert).not.toHaveBeenCalled();
  });

  it("allows one later edit without a new venue visit", async () => {
    adminDbMocks.getMock.mockResolvedValueOnce({
      exists: true,
      data: () => ({}),
    });
    dbMocks.chain.limit
      .mockResolvedValueOnce([{ editCount: 0 }])
      .mockResolvedValueOnce([{ trustScore: 125 }]);
    dbMocks.chain.returning.mockResolvedValueOnce([{ id: 1 }]);

    const res = await request(app)
      .post("/api/reviews")
      .set("Authorization", AUTH_HEADER)
      .send(
        reviewBody({
          context: "meeting",
          edit: true,
          starRating: 4,
          vibeTags: ["reliable"],
        }),
      );

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      recorded: true,
      edited: true,
      editCount: 1,
    });
    expect(dbMocks.chain.update).toHaveBeenCalled();
    expect(dbMocks.chain.set).toHaveBeenCalledWith(
      expect.objectContaining({
        starRating: 4,
        vibeTags: ["reliable"],
      }),
    );
  });

  it("blocks all edits after the single allowed meeting-review edit", async () => {
    adminDbMocks.getMock.mockResolvedValueOnce({
      exists: true,
      data: () => ({}),
    });
    dbMocks.chain.limit.mockResolvedValueOnce([{ editCount: 1 }]);

    const res = await request(app)
      .post("/api/reviews")
      .set("Authorization", AUTH_HEADER)
      .send(reviewBody({ context: "meeting", edit: true }));

    expect(res.status).toBe(409);
    expect(res.body.message).toBe("meeting_review_edit_limit_reached");
    expect(dbMocks.chain.update).not.toHaveBeenCalled();
  });
});

describe("GET /api/meeting-reviews/:receiverUid", () => {
  it("returns only the caller's saved review and edit availability", async () => {
    adminDbMocks.getMock.mockResolvedValueOnce({
      exists: true,
      data: () => ({}),
    });
    dbMocks.chain.limit.mockResolvedValueOnce([
      { starRating: 4, vibeTags: ["kind"], editCount: 1 },
    ]);

    const res = await request(app)
      .get("/api/meeting-reviews/receiver-uid")
      .set("Authorization", AUTH_HEADER);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      review: { starRating: 4, vibeTags: ["kind"], editCount: 1 },
      canSubmit: false,
      canEdit: false,
      ended: false,
    });
  });

  it("enables only the caller's review after their meeting-ended marker exists", async () => {
    adminDbMocks.getMock.mockResolvedValueOnce({
      exists: true,
      data: () => ({ meetingEndedAt: new Date() }),
    });
    dbMocks.chain.limit.mockResolvedValueOnce([]);

    const res = await request(app)
      .get("/api/meeting-reviews/receiver-uid")
      .set("Authorization", AUTH_HEADER);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      review: null,
      canSubmit: true,
      canEdit: false,
      ended: true,
    });
  });
});

describe("GET /api/users/:uid/stats", () => {
  it("returns a score derived from saved reviews", async () => {
    dbMocks.chain.limit.mockResolvedValueOnce([
      {
        hubStreaks: { "venue-1": 3 },
        trustScore: 164,
        lastStreakUpdate: new Date("2026-12-20T00:00:00.000Z"),
        averageRating: "4.5",
        reviewCount: 6,
      },
    ]);
    dbMocks.chain.where
      .mockReturnValueOnce(dbMocks.chain)
      .mockResolvedValueOnce([
        { starRating: 5 },
        { starRating: 4 },
        { starRating: 3 },
        { starRating: 2 },
      ]);

    const res = await request(app)
      .get("/api/users/peer-uid/stats")
      .set("Authorization", AUTH_HEADER);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      userUid: "peer-uid",
      trustScore: 99,
      reviewCount: 4,
      averageRating: 4.5,
    });
    expect(res.body.trustScoreBreakdown).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Tests: POST /api/cron/weekly-recap — dedup guard
// ---------------------------------------------------------------------------

const CRON_SECRET = "test-cron-secret";

/** Sample hub check-in row returned by the aggregate select. */
const checkinRow = {
  userUid: "uid-alice",
  placeId: "place-1",
  placeName: "The Coffee House",
  cnt: 3,
  pushToken: "ExponentPushToken[abc]",
  notificationPrefs: null,
};

describe("POST /api/cron/weekly-recap — dedup guard", () => {
  beforeAll(() => {
    process.env["CRON_SECRET"] = CRON_SECRET;
  });

  it("returns 401 when the cron secret is missing", async () => {
    const res = await request(app).post("/api/cron/weekly-recap").send({});
    expect(res.status).toBe(401);
  });

  it("returns 401 when the cron secret is wrong", async () => {
    const res = await request(app)
      .post("/api/cron/weekly-recap")
      .set("x-cron-secret", "wrong-secret")
      .send({});
    expect(res.status).toBe(401);
  });

  it("returns sent:0, skipped:0 when no users have check-ins in the past 7 days", async () => {
    // The aggregate select resolves to an empty array — no active users.
    dbMocks.chain.orderBy.mockResolvedValueOnce([]);

    const res = await request(app)
      .post("/api/cron/weekly-recap")
      .set("x-cron-secret", CRON_SECRET)
      .send({});

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ sent: 0, skipped: 0 });
    expect(sendPush).not.toHaveBeenCalled();
  });

  it("sends a push on the first call and returns sent:1, skipped:0", async () => {
    // Step 1: aggregate select returns one active user.
    dbMocks.chain.orderBy.mockResolvedValueOnce([checkinRow]);
    // Step 2: UPSERT claim — this invocation successfully claims the user.
    dbMocks.chain.returning.mockResolvedValueOnce([{ userUid: "uid-alice" }]);

    const res = await request(app)
      .post("/api/cron/weekly-recap")
      .set("x-cron-secret", CRON_SECRET)
      .send({});

    expect(res.status).toBe(200);
    expect(res.body.sent).toBe(1);
    expect(res.body.skipped).toBe(0);
    expect(sendPush).toHaveBeenCalledTimes(1);
    expect(sendPush).toHaveBeenCalledWith(
      checkinRow.pushToken,
      expect.objectContaining({
        title: "Your week on Met 📊",
        data: { type: "weekly_recap" },
      }),
    );
  });

  it("does not send weekly recaps to users who opted out", async () => {
    dbMocks.chain.orderBy.mockResolvedValueOnce([
      {
        ...checkinRow,
        notificationPrefs: { notifyWeeklyRecap: false },
      },
      {
        ...checkinRow,
        userUid: "uid-bob",
        pushToken: "ExponentPushToken[bob]",
      },
    ]);
    dbMocks.chain.returning.mockResolvedValueOnce([{ userUid: "uid-bob" }]);

    const res = await request(app)
      .post("/api/cron/weekly-recap")
      .set("x-cron-secret", CRON_SECRET)
      .send({});

    expect(res.status).toBe(200);
    expect(res.body.sent).toBe(1);
    expect(sendPush).toHaveBeenCalledTimes(1);
    expect(sendPush).toHaveBeenCalledWith(
      "ExponentPushToken[bob]",
      expect.objectContaining({ data: { type: "weekly_recap" } }),
    );
  });

  // ---------------------------------------------------------------------------
  // Guard-shape test — verifies the UPSERT conflict options contain the
  // dedup predicate.  This test fails if the WHERE clause is removed from
  // the production onConflictDoUpdate call, even if the mock returns are still
  // scripted to look correct.
  // ---------------------------------------------------------------------------
  it("UPSERT uses a lastWeeklyRecapAt stamp and a week-boundary WHERE guard in the conflict clause", async () => {
    dbMocks.chain.orderBy.mockResolvedValueOnce([checkinRow]);
    dbMocks.chain.returning.mockResolvedValueOnce([{ userUid: "uid-alice" }]);

    await request(app)
      .post("/api/cron/weekly-recap")
      .set("x-cron-secret", CRON_SECRET)
      .send({});

    // onConflictDoUpdate must have been called exactly once (the claim UPSERT).
    expect(dbMocks.chain.onConflictDoUpdate).toHaveBeenCalledTimes(1);

    const [conflictConfig] =
      dbMocks.chain.onConflictDoUpdate.mock.calls[0] as [
        {
          target: unknown;
          set: Record<string, unknown>;
          where: unknown;
        },
      ];

    // The SET clause must stamp lastWeeklyRecapAt so subsequent runs see the mark.
    expect(conflictConfig.set).toHaveProperty("lastWeeklyRecapAt");
    expect(conflictConfig.set["lastWeeklyRecapAt"]).toBeTruthy();

    // A WHERE guard must be present; removing it collapses the predicate so every
    // duplicate cron run would also claim users and send extra pushes.
    expect(conflictConfig.where).toBeDefined();
    expect(conflictConfig.where).not.toBeNull();

    // A conflict target must identify the primary key so the UPSERT resolves.
    expect(conflictConfig.target).toBeDefined();
    expect(conflictConfig.target).not.toBeNull();
  });

  it("sends 0 additional pushes when the cron fires a second time within the same week", async () => {
    // Both calls see the same active user in check-in data.
    dbMocks.chain.orderBy
      .mockResolvedValueOnce([checkinRow]) // first call
      .mockResolvedValueOnce([checkinRow]); // second call

    // First call: UPSERT claims the user (lastWeeklyRecapAt was null / old).
    // Second call: the WHERE guard (lastWeeklyRecapAt >= weekStart) makes
    // Postgres skip the update, so RETURNING yields an empty set.
    dbMocks.chain.returning
      .mockResolvedValueOnce([{ userUid: "uid-alice" }]) // first call — claimed
      .mockResolvedValueOnce([]); // second call — WHERE skips, nothing returned

    // ── First invocation ──────────────────────────────────────────────────────
    const first = await request(app)
      .post("/api/cron/weekly-recap")
      .set("x-cron-secret", CRON_SECRET)
      .send({});

    expect(first.status).toBe(200);
    expect(first.body.sent).toBe(1);
    expect(first.body.skipped).toBe(0);

    const sendPushMock = vi.mocked(sendPush);
    const callsAfterFirst = sendPushMock.mock.calls.length;
    expect(callsAfterFirst).toBe(1);

    // ── Second invocation (same week, simulated duplicate cron fire) ──────────
    const second = await request(app)
      .post("/api/cron/weekly-recap")
      .set("x-cron-secret", CRON_SECRET)
      .send({});

    expect(second.status).toBe(200);
    // The RETURNING clause returned an empty set — user was already claimed.
    expect(second.body.sent).toBe(0);
    expect(second.body.skipped).toBe(1);
    // sendPush must NOT have been called a second time.
    expect(sendPushMock.mock.calls.length).toBe(callsAfterFirst);

    // ── Post-second-call guard assertion ────────────────────────────────────
    // Both invocations must have issued onConflictDoUpdate with a WHERE guard.
    // This assertion runs AFTER both requests so it inspects both UPSERT calls.
    // Exactly two calls are expected: one per cron invocation.
    const onConflictCalls = dbMocks.chain.onConflictDoUpdate.mock.calls as [
      { target: unknown; set: Record<string, unknown>; where: unknown },
    ][];
    expect(onConflictCalls).toHaveLength(2);
    for (const [cfg] of onConflictCalls) {
      // The WHERE predicate must exist on every call — removing it from
      // production code would collapse the guard and this assertion would fail.
      expect(cfg.where).toBeDefined();
      expect(cfg.where).not.toBeNull();
      // The SET must stamp lastWeeklyRecapAt so the guard has a value to check.
      expect(cfg.set).toHaveProperty("lastWeeklyRecapAt");
      expect(cfg.target).toBeDefined();
    }
  });
});

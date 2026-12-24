import { vi, describe, it, expect, beforeEach } from "vitest";

// ---------------------------------------------------------------------------
// DB mock — must be hoisted before vi.mock() factory runs.
// ---------------------------------------------------------------------------

const dbMocks = vi.hoisted(() => {
  const updateSetChain = {
    where: vi.fn().mockResolvedValue(undefined),
  };
  const updateChain = {
    set: vi.fn().mockReturnValue(updateSetChain),
  };
  const insertChain = {
    values: vi.fn().mockResolvedValue(undefined),
  };

  const selectChain = {
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    limit: vi.fn().mockResolvedValue([]),
  };

  const chain = {
    select: vi.fn().mockReturnValue(selectChain),
    update: vi.fn().mockReturnValue(updateChain),
    insert: vi.fn().mockReturnValue(insertChain),
  };

  return { chain, selectChain, updateChain, updateSetChain, insertChain };
});

vi.mock("@workspace/db", () => ({
  db: dbMocks.chain,
  reviewsTable: {},
  userStatsTable: {},
  datingPhotoVerificationRequestsTable: {
    uid: "dating_photo_verification_requests.uid",
    status: "dating_photo_verification_requests.status",
    photoFingerprint: "dating_photo_verification_requests.photo_fingerprint",
    submittedAt: "dating_photo_verification_requests.submitted_at",
    id: "dating_photo_verification_requests.id",
  },
}));

vi.mock("./datingPhotoVerification", () => ({
  getDatingVerificationPhotoSet: vi.fn().mockResolvedValue({
    urls: [],
    fingerprint: "current-fingerprint",
  }),
}));

// ---------------------------------------------------------------------------
// Import the real helper — NOT mocked.
// ---------------------------------------------------------------------------

import {
  calculateTrustScoreReviewStats,
  calculateWeightedReviewAverage,
  getReviewerReviewWeight,
  hasCurrentApprovedDatingPhotoReview,
  recalcUserRating,
} from "./reviewRecalc";
import { getDatingVerificationPhotoSet } from "./datingPhotoVerification";

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

beforeEach(() => {
  vi.resetAllMocks();

  dbMocks.updateSetChain.where.mockResolvedValue(undefined);
  dbMocks.updateChain.set.mockReturnValue(dbMocks.updateSetChain);
  dbMocks.insertChain.values.mockResolvedValue(undefined);

  const sel = dbMocks.selectChain;
  sel.from.mockReturnThis();
  sel.where.mockReturnThis();
  sel.orderBy.mockReturnThis();
  sel.limit.mockResolvedValue([]);

  dbMocks.chain.select.mockReturnValue(sel);
  dbMocks.chain.update.mockReturnValue(dbMocks.updateChain);
  dbMocks.chain.insert.mockReturnValue(dbMocks.insertChain);
  vi.mocked(getDatingVerificationPhotoSet).mockResolvedValue({
    urls: [],
    fingerprint: "current-fingerprint",
  });
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("recalcUserRating", () => {
  it("calculates score and review breakdown from the current saved reviews", () => {
    expect(
      calculateTrustScoreReviewStats([
        { starRating: 5 },
        { starRating: 4 },
        { starRating: 3 },
        { starRating: 2 },
        { starRating: 1 },
        { starRating: null },
      ]),
    ).toEqual({
      trustScore: 94,
      reviewCount: 5,
      positiveReviewCount: 2,
      neutralReviewCount: 1,
      negativeReviewCount: 2,
    });
  });

  it("uses one bounded, deterministic reviewer weight for rating and Trust Score", () => {
    expect(getReviewerReviewWeight(50)).toBe(0.5);
    expect(getReviewerReviewWeight(150)).toBe(1.5);
    expect(getReviewerReviewWeight(-100)).toBe(0.25);
    expect(getReviewerReviewWeight(10_000)).toBe(2);
    expect(getReviewerReviewWeight(null)).toBe(1);

    const reviews = [
      { starRating: 5, reviewerTrustScore: 50 },
      { starRating: 1, reviewerTrustScore: 150 },
    ];
    expect(calculateWeightedReviewAverage(reviews)).toEqual({
      averageRating: 2,
      reviewCount: 2,
    });
    expect(calculateTrustScoreReviewStats(reviews).trustScore).toBe(94);
  });

  it("adds the photo-comparison bonus only when the current approval is valid", () => {
    const review = [{ starRating: 3, reviewerTrustScore: 100 }];
    expect(calculateTrustScoreReviewStats(review, true).trustScore).toBe(120);
    expect(calculateTrustScoreReviewStats(review, false).trustScore).toBe(100);
  });

  it.each(["pending", "rejected", "cancelled", "stale"] as const)(
    "does not treat a %s photo request as current approval",
    async (status) => {
      vi.mocked(getDatingVerificationPhotoSet).mockResolvedValue({
        urls: ["https://example.test/current.jpg"],
        fingerprint: "current-fingerprint",
      });
      dbMocks.selectChain.limit.mockResolvedValueOnce([
        { status, photoFingerprint: "current-fingerprint" },
      ]);
      await expect(
        hasCurrentApprovedDatingPhotoReview("alice"),
      ).resolves.toBe(false);
    },
  );

  it("accepts only an approved review matching the current photo fingerprint", async () => {
    vi.mocked(getDatingVerificationPhotoSet).mockResolvedValue({
      urls: ["https://example.test/current.jpg"],
      fingerprint: "current-fingerprint",
    });
    dbMocks.selectChain.limit
      .mockResolvedValueOnce([
        { status: "approved", photoFingerprint: "old-fingerprint" },
      ])
      .mockResolvedValueOnce([
        { status: "approved", photoFingerprint: "current-fingerprint" },
      ]);
    await expect(
      hasCurrentApprovedDatingPhotoReview("alice"),
    ).resolves.toBe(false);
    await expect(
      hasCurrentApprovedDatingPhotoReview("alice"),
    ).resolves.toBe(true);
  });

  it("writes averageRating=0, reviewCount=0, communityStanding=0 when no reviews remain", async () => {
    // The reviews query ends with .where() — resolve it to [] (no reviews left).
    // The stats row query uses .limit() — resolve to an existing row (UPDATE path).
    dbMocks.selectChain.where
      .mockResolvedValueOnce([])  // reviews query: where(...) → []
      .mockReturnThis();           // stats select: where(...) → chain (then .limit())

    dbMocks.selectChain.limit.mockResolvedValueOnce([
      { userUid: "alice", trustScore: 100 },
    ]);

    await recalcUserRating("alice");

    expect(dbMocks.updateChain.set).toHaveBeenCalledWith(
      expect.objectContaining({
        averageRating: "0",
        reviewCount: 0,
        trustScore: 100,
        communityStanding: 0,
      }),
    );
  });

  it("inserts a new stats row (with zeroed values) when no stats row exists yet", async () => {
    // Reviews query → no remaining reviews; stats query → no existing row → INSERT
    dbMocks.selectChain.where
      .mockResolvedValueOnce([])  // reviews
      .mockReturnThis();           // stats select chain

    dbMocks.selectChain.limit.mockResolvedValueOnce([]); // no stats row

    await recalcUserRating("newuser");

    expect(dbMocks.insertChain.values).toHaveBeenCalledWith(
      expect.objectContaining({
        userUid: "newuser",
        averageRating: "0",
        reviewCount: 0,
        trustScore: 100,
        communityStanding: 0,
      }),
    );
  });

  it("computes the correct weighted average when a review remains after partial removal", async () => {
    // One remaining review: starRating=4 from reviewer "bob" with trust 100
    dbMocks.selectChain.where
      .mockResolvedValueOnce([
        { starRating: 4, reviewerTrustScore: 100 },
      ]) // reviews
      .mockReturnThis(); // stats select chain

    dbMocks.selectChain.limit.mockResolvedValueOnce([
      { userUid: "alice", trustScore: 100 },
    ]);

    await recalcUserRating("alice");

    // Weighted avg = (4 * 1.0) / 1.0 = 4
    // communityStanding = ((4 - 1) / 4) * 100 = 75
    expect(dbMocks.updateChain.set).toHaveBeenCalledWith(
      expect.objectContaining({
        averageRating: "4",
        reviewCount: 1,
        trustScore: 102,
        communityStanding: 75,
      }),
    );
  });

  it("uses trust weight 1.0 (default) when reviewer has no stats row", async () => {
    // Reviewer has no user_stats row → weight defaults to 100/100 = 1.0
    dbMocks.selectChain.where
      .mockResolvedValueOnce([
        { starRating: 5, reviewerTrustScore: null },
      ]) // reviews
      .mockReturnThis(); // receiver stats chain

    dbMocks.selectChain.limit.mockResolvedValueOnce([
      { userUid: "alice", trustScore: 100 },
    ]);

    await recalcUserRating("alice");

    // avg = 5, communityStanding = ((5-1)/4)*100 = 100
    expect(dbMocks.updateChain.set).toHaveBeenCalledWith(
      expect.objectContaining({
        averageRating: "5",
        reviewCount: 1,
        trustScore: 102,
        communityStanding: 100,
      }),
    );
  });

  it("recomputes Trust Score from saved reviews without double-counting edits", async () => {
    const reviews = [
      { starRating: 5, reviewerTrustScore: 100 },
      { starRating: 4, reviewerTrustScore: 100 },
      { starRating: 3, reviewerTrustScore: 100 },
      { starRating: 2, reviewerTrustScore: 100 },
      { starRating: 1, reviewerTrustScore: 100 },
    ];

    dbMocks.selectChain.where
      .mockResolvedValueOnce(reviews)
      .mockReturnThis()
      .mockReturnThis();

    dbMocks.selectChain.limit.mockResolvedValueOnce([
      { userUid: "alice", trustScore: 100 },
    ]);

    await recalcUserRating("alice");

    // 100 + 2 + 2 + 0 - 5 - 5. Recomputing from rows means an edited
    // review replaces its prior value instead of applying another delta.
    expect(dbMocks.updateChain.set).toHaveBeenCalledWith(
      expect.objectContaining({
        trustScore: 94,
        reviewCount: 5,
      }),
    );
  });
});

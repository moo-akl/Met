import { and, desc, eq, isNotNull } from "drizzle-orm";
import {
  datingPhotoVerificationRequestsTable,
  db,
  reviewsTable,
  userStatsTable,
} from "@workspace/db";
import { getDatingVerificationPhotoSet } from "./datingPhotoVerification";

const DEFAULT_REVIEWER_TRUST_SCORE = 100;
const MIN_REVIEW_WEIGHT = 0.25;
const MAX_REVIEW_WEIGHT = 2;
export const APPROVED_DATING_PHOTO_REVIEW_BONUS = 20;

export type TrustScoreReview = {
  starRating: number | null;
  reviewerTrustScore?: number | null;
};

export type TrustScoreReviewStats = {
  trustScore: number;
  reviewCount: number;
  positiveReviewCount: number;
  neutralReviewCount: number;
  negativeReviewCount: number;
};

/**
 * A review keeps the reviewer's Trust Score at the time it was submitted or
 * edited. Clamp the linear score ratio so every verified, eligible review has
 * a positive, bounded influence. The stored score makes later recalculations
 * stable and the weight straightforward to audit.
 */
export function getReviewerReviewWeight(
  reviewerTrustScore: number | null | undefined,
): number {
  const score =
    typeof reviewerTrustScore === "number" &&
    Number.isFinite(reviewerTrustScore)
      ? reviewerTrustScore
      : DEFAULT_REVIEWER_TRUST_SCORE;
  return Math.min(
    MAX_REVIEW_WEIGHT,
    Math.max(MIN_REVIEW_WEIGHT, score / DEFAULT_REVIEWER_TRUST_SCORE),
  );
}

export function calculateWeightedReviewAverage(
  reviews: readonly TrustScoreReview[],
): { averageRating: number; reviewCount: number } {
  let weightedSum = 0;
  let weightTotal = 0;
  let reviewCount = 0;
  for (const review of reviews) {
    if (review.starRating === null) continue;
    const weight = getReviewerReviewWeight(review.reviewerTrustScore);
    weightedSum += review.starRating * weight;
    weightTotal += weight;
    reviewCount += 1;
  }
  return {
    averageRating: weightTotal > 0 ? weightedSum / weightTotal : 0,
    reviewCount,
  };
}

/**
 * Calculates Trust Score from the current saved reviews. Reviewer credibility
 * scales each review's contribution; editing replaces the saved row, so its
 * effect is recomputed rather than added again.
 */
export function calculateTrustScoreReviewStats(
  reviews: readonly TrustScoreReview[],
  hasCurrentApprovedPhotoReview = false,
): TrustScoreReviewStats {
  const result: TrustScoreReviewStats = {
    trustScore: 100,
    reviewCount: 0,
    positiveReviewCount: 0,
    neutralReviewCount: 0,
    negativeReviewCount: 0,
  };

  let weightedChange = 0;
  for (const review of reviews) {
    if (review.starRating === null) continue;
    result.reviewCount += 1;
    const weight = getReviewerReviewWeight(review.reviewerTrustScore);
    if (review.starRating >= 4) {
      result.positiveReviewCount += 1;
      weightedChange += 2 * weight;
    } else if (review.starRating <= 2) {
      result.negativeReviewCount += 1;
      weightedChange -= 5 * weight;
    } else {
      result.neutralReviewCount += 1;
    }
  }

  result.trustScore =
    Math.round(
      100 +
        weightedChange +
        (hasCurrentApprovedPhotoReview
          ? APPROVED_DATING_PHOTO_REVIEW_BONUS
          : 0),
    );
  return result;
}

/**
 * Only the newest decision for the current Dating photo set can earn the
 * manual photo-comparison bonus. Pending, rejected, cancelled, stale, and
 * older approvals do not qualify.
 */
export async function hasCurrentApprovedDatingPhotoReview(
  uid: string,
): Promise<boolean> {
  const current = await getDatingVerificationPhotoSet(uid);
  if (current.urls.length === 0) return false;
  const [latest] = await db
    .select({
      status: datingPhotoVerificationRequestsTable.status,
      photoFingerprint:
        datingPhotoVerificationRequestsTable.photoFingerprint,
    })
    .from(datingPhotoVerificationRequestsTable)
    .where(eq(datingPhotoVerificationRequestsTable.uid, uid))
    .orderBy(
      desc(datingPhotoVerificationRequestsTable.submittedAt),
      desc(datingPhotoVerificationRequestsTable.id),
    )
    .limit(1);
  return (
    latest?.status === "approved" &&
    latest.photoFingerprint === current.fingerprint
  );
}

/**
 * Recomputes averageRating, reviewCount, communityStanding, and Trust Score
 * from the current review rows and the current approved photo-comparison
 * decision for one user.
 *
 * Review weights are snapshots recorded at submission/edit time. This keeps
 * both the Trust Score and community-rating paths consistent and prevents
 * later reviewer score changes from silently rewriting old review influence.
 */
export async function recalcUserRating(receiverUid: string): Promise<void> {
  const rawReviews = await db
    .select({
      starRating: reviewsTable.starRating,
      reviewerTrustScore: reviewsTable.reviewerTrustScore,
    })
    .from(reviewsTable)
    .where(
      and(
        eq(reviewsTable.receiverUid, receiverUid),
        isNotNull(reviewsTable.starRating),
      ),
    );
  // Drizzle chain objects are not iterable in test mocks — guard defensively.
  const reviews: TrustScoreReview[] = Array.isArray(rawReviews)
    ? rawReviews
    : [];
  const [{ averageRating: newAvgRating }, hasPhotoReview] = await Promise.all([
    Promise.resolve(calculateWeightedReviewAverage(reviews)),
    hasCurrentApprovedDatingPhotoReview(receiverUid),
  ]);
  const trustScoreStats = calculateTrustScoreReviewStats(
    reviews,
    hasPhotoReview,
  );
  const communityStanding =
    newAvgRating > 0 ? ((newAvgRating - 1) / 4) * 100 : 0;

  const [statsRow] = await db
    .select()
    .from(userStatsTable)
    .where(eq(userStatsTable.userUid, receiverUid))
    .limit(1);

  if (statsRow) {
    await db
      .update(userStatsTable)
      .set({
        averageRating: String(parseFloat(newAvgRating.toFixed(2))),
        reviewCount: trustScoreStats.reviewCount,
        trustScore: trustScoreStats.trustScore,
        communityStanding,
        updatedAt: new Date(),
      })
      .where(eq(userStatsTable.userUid, receiverUid));
  } else {
    await db.insert(userStatsTable).values({
      userUid: receiverUid,
      hubStreaks: {},
      trustScore: trustScoreStats.trustScore,
      averageRating: String(parseFloat(newAvgRating.toFixed(2))),
      reviewCount: trustScoreStats.reviewCount,
      communityStanding,
    });
  }
}

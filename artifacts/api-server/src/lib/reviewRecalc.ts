import { and, eq, isNotNull } from "drizzle-orm";
import { db, reviewsTable, userStatsTable } from "@workspace/db";

export type TrustScoreReviewStats = {
  trustScore: number;
  reviewCount: number;
  positiveReviewCount: number;
  neutralReviewCount: number;
  negativeReviewCount: number;
};

/**
 * Calculates Trust Score from the current set of saved star reviews.
 * 4–5 stars add 2, 1–2 stars subtract 5, and 3 stars are neutral.
 */
export function calculateTrustScoreReviewStats(
  reviews: readonly { starRating: number | null }[],
): TrustScoreReviewStats {
  const result: TrustScoreReviewStats = {
    trustScore: 100,
    reviewCount: 0,
    positiveReviewCount: 0,
    neutralReviewCount: 0,
    negativeReviewCount: 0,
  };

  for (const review of reviews) {
    if (review.starRating === null) continue;
    result.reviewCount += 1;
    if (review.starRating >= 4) {
      result.positiveReviewCount += 1;
      result.trustScore += 2;
    } else if (review.starRating <= 2) {
      result.negativeReviewCount += 1;
      result.trustScore -= 5;
    } else {
      result.neutralReviewCount += 1;
    }
  }

  return result;
}

/**
 * Recomputes averageRating, reviewCount, communityStanding, and Trust Score
 * for a single user by reading all current review rows where receiverUid matches.
 *
 * Called after:
 *   - a new review is submitted (POST /api/reviews)
 *   - a connection is removed (POST /api/connections/remove) — so that reviews
 *     written during the connection are purged from the receiver's standing.
 *
 * Weight = reviewer trust_score / 100 (defaults to 1.0 when no stats row).
 * communityStanding normalises the weighted avg (1–5) to 0–100.
 * Trust Score starts at 100; each 4–5 star review adds 2, each 1–2 star
 * review subtracts 5, and a 3-star review has no effect.
 */
export async function recalcUserRating(receiverUid: string): Promise<void> {
  const rawReviews = await db
    .select({
      starRating: reviewsTable.starRating,
      reviewerUid: reviewsTable.reviewerUid,
    })
    .from(reviewsTable)
    .where(
      and(
        eq(reviewsTable.receiverUid, receiverUid),
        isNotNull(reviewsTable.starRating),
      ),
    );
  // Drizzle chain objects are not iterable in test mocks — guard defensively.
  const starReviews = Array.isArray(rawReviews) ? rawReviews : [];

  let weightedSum = 0;
  let weightTotal = 0;
  for (const row of starReviews) {
    if (row.starRating === null) continue;
    const [rStats] = await db
      .select({ trustScore: userStatsTable.trustScore })
      .from(userStatsTable)
      .where(eq(userStatsTable.userUid, row.reviewerUid))
      .limit(1);
    const w = (rStats?.trustScore ?? 100) / 100;
    weightedSum += row.starRating * w;
    weightTotal += w;
  }

  const newAvgRating = weightTotal > 0 ? weightedSum / weightTotal : 0;
  const trustScoreStats = calculateTrustScoreReviewStats(starReviews);
  const newReviewCount = trustScoreStats.reviewCount;
  const trustScore = trustScoreStats.trustScore;
  const communityStanding = newAvgRating > 0 ? ((newAvgRating - 1) / 4) * 100 : 0;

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
        reviewCount: newReviewCount,
        trustScore,
        communityStanding,
        updatedAt: new Date(),
      })
      .where(eq(userStatsTable.userUid, receiverUid));
  } else {
    await db.insert(userStatsTable).values({
      userUid: receiverUid,
      hubStreaks: {},
      trustScore,
      averageRating: String(parseFloat(newAvgRating.toFixed(2))),
      reviewCount: newReviewCount,
      communityStanding,
    });
  }
}

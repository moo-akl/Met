export type DatingMembershipTier = "free" | "plus" | "pro";

export const DATING_FREE_DAILY_LIKE_LIMIT = 15;
export const DATING_FREE_PHOTO_LIMIT = 3;
export const DATING_PAID_DAILY_PASS_REWINDS = 5;
export const DATING_SPOTLIGHT_DURATION_MS = 30 * 60_000;
export const DATING_SPOTLIGHT_COOLDOWN_MS = 7 * 24 * 60 * 60_000;
export const DATING_PAID_PASS_LOOKBACK_MS = 7 * 24 * 60 * 60_000;
export const DATING_PASS_UNDO_WINDOW_MS = 10 * 60_000;
export const DATING_DAILY_WINDOW_MS = 24 * 60 * 60_000;

export function getDatingPhotoLimit(
  tier: DatingMembershipTier,
): number | null {
  return tier === "free" ? DATING_FREE_PHOTO_LIMIT : null;
}

export function canUploadDatingPhoto(
  tier: DatingMembershipTier,
  currentPhotoCount: number,
): boolean {
  const limit = getDatingPhotoLimit(tier);
  return limit === null || currentPhotoCount < limit;
}

export type DatingEntitlementState = {
  tier: DatingMembershipTier;
  likesUsed: number;
  likesLimit: number | null;
  likesRemaining: number | null;
  likesResetAt: string | null;
  passRewindsRemaining: number;
  spotlightExpiresAt: string | null;
  spotlightAvailableAt: string | null;
};

export function buildDatingEntitlementState(input: {
  tier: DatingMembershipTier;
  likesUsed: number;
  firstLikeAt: Date | null;
  passRewindsUsed: number;
  spotlightExpiresAt: Date | null;
  lastSpotlightAt: Date | null;
  now: Date;
}): DatingEntitlementState {
  const isFree = input.tier === "free";
  const likesUsed = Math.max(0, input.likesUsed);
  const likesLimit = isFree ? DATING_FREE_DAILY_LIKE_LIMIT : null;
  const passRewindsRemaining = isFree
    ? 0
    : Math.max(0, DATING_PAID_DAILY_PASS_REWINDS - input.passRewindsUsed);
  const spotlightAvailableAt =
    input.lastSpotlightAt &&
    input.lastSpotlightAt.getTime() + DATING_SPOTLIGHT_COOLDOWN_MS > input.now.getTime()
      ? new Date(
          input.lastSpotlightAt.getTime() + DATING_SPOTLIGHT_COOLDOWN_MS,
        ).toISOString()
      : null;

  return {
    tier: input.tier,
    likesUsed,
    likesLimit,
    likesRemaining: likesLimit === null
      ? null
      : Math.max(0, likesLimit - likesUsed),
    likesResetAt: input.firstLikeAt
      ? new Date(input.firstLikeAt.getTime() + DATING_DAILY_WINDOW_MS).toISOString()
      : null,
    passRewindsRemaining,
    spotlightExpiresAt:
      input.spotlightExpiresAt &&
      input.spotlightExpiresAt.getTime() > input.now.getTime()
        ? input.spotlightExpiresAt.toISOString()
        : null,
    spotlightAvailableAt,
  };
}

export function isDatingPaidTier(
  tier: DatingMembershipTier,
): tier is "plus" | "pro" {
  return tier === "plus" || tier === "pro";
}

import { describe, expect, it } from "vitest";
import {
  buildDatingEntitlementState,
  canUploadDatingPhoto,
  DATING_FREE_DAILY_LIKE_LIMIT,
  DATING_FREE_PHOTO_LIMIT,
  getDatingPhotoLimit,
  DATING_PAID_DAILY_PASS_REWINDS,
  DATING_SPOTLIGHT_COOLDOWN_MS,
} from "./datingEntitlements";

const now = new Date("2026-12-21T12:00:00.000Z");

describe("Dating subscription benefits", () => {
  it("allows Free three profile photos and leaves Plus and Pro uncapped", () => {
    expect(getDatingPhotoLimit("free")).toBe(DATING_FREE_PHOTO_LIMIT);
    expect(canUploadDatingPhoto("free", 2)).toBe(true);
    expect(canUploadDatingPhoto("free", 3)).toBe(false);

    for (const tier of ["plus", "pro"] as const) {
      expect(getDatingPhotoLimit(tier)).toBeNull();
      expect(canUploadDatingPhoto(tier, 1000)).toBe(true);
    }
  });

  it("limits Free likes while leaving Plus and Pro unlimited", () => {
    expect(DATING_FREE_DAILY_LIKE_LIMIT).toBe(15);
    expect(
      buildDatingEntitlementState({
        tier: "free",
        likesUsed: 17,
        firstLikeAt: new Date("2026-12-21T00:00:00.000Z"),
        passRewindsUsed: 0,
        spotlightExpiresAt: null,
        lastSpotlightAt: null,
        now,
      }),
    ).toMatchObject({
      likesLimit: 15,
      likesRemaining: 0,
      likesUsed: 17,
    });

    for (const tier of ["plus", "pro"] as const) {
      expect(
        buildDatingEntitlementState({
          tier,
          likesUsed: 200,
          firstLikeAt: null,
          passRewindsUsed: 2,
          spotlightExpiresAt: null,
          lastSpotlightAt: null,
          now,
        }),
      ).toMatchObject({
        likesLimit: null,
        likesRemaining: null,
        passRewindsRemaining: DATING_PAID_DAILY_PASS_REWINDS - 2,
      });
    }
  });

  it("reports the rolling like reset, rewind balance, and spotlight cooldown", () => {
    const firstLikeAt = new Date("2026-12-21T02:00:00.000Z");
    const spotlightAt = new Date(now.getTime() - 2 * 24 * 60 * 60_000);
    const state = buildDatingEntitlementState({
      tier: "pro",
      likesUsed: 0,
      firstLikeAt,
      passRewindsUsed: 5,
      spotlightExpiresAt: new Date(now.getTime() + 5 * 60_000),
      lastSpotlightAt: spotlightAt,
      now,
    });

    expect(state.likesResetAt).toBe("2026-12-22T02:00:00.000Z");
    expect(state.passRewindsRemaining).toBe(0);
    expect(state.spotlightExpiresAt).toBe("2026-12-21T12:05:00.000Z");
    expect(state.spotlightAvailableAt).toBe(
      new Date(spotlightAt.getTime() + DATING_SPOTLIGHT_COOLDOWN_MS).toISOString(),
    );
  });
});

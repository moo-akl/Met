import { describe, expect, it } from "vitest";
import { resolveVerifiedSubscription } from "./revenueCat";

describe("resolveVerifiedSubscription", () => {
  it("uses RevenueCat's highest active tier and verified expiration", () => {
    const plusExpiry = new Date("2027-02-01T00:00:00.000Z").getTime();
    const proExpiry = new Date("2027-01-15T00:00:00.000Z").getTime();

    expect(
      resolveVerifiedSubscription([
        { entitlement_id: "plus", expires_at: plusExpiry },
        { entitlement_id: "pro", expires_at: proExpiry },
      ]),
    ).toEqual({ tier: "pro", expiryDate: new Date(proExpiry) });
  });

  it("does not downgrade a tier when its entitlement is non-expiring", () => {
    expect(
      resolveVerifiedSubscription([
        { entitlement_id: "plus", expires_at: 1_800_000_000_000 },
        { entitlement_id: "pro", expires_at: null },
      ]),
    ).toEqual({ tier: "pro", expiryDate: null });
  });

  it("returns Free only for a successfully verified empty entitlement list", () => {
    expect(resolveVerifiedSubscription([])).toEqual({
      tier: "free",
      expiryDate: null,
    });
    expect(
      resolveVerifiedSubscription([
        { entitlement_id: "unrelated", expires_at: 1_800_000_000_000 },
      ]),
    ).toEqual({ tier: "free", expiryDate: null });
  });
});

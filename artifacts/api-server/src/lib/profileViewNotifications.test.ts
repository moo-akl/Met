import { describe, expect, it } from "vitest";
import { isProfileViewNotificationSubscriber } from "./profileViewNotifications";

describe("profile-view notification eligibility", () => {
  const now = new Date("2027-01-02T00:00:00.000Z");

  it("allows active Plus and Pro subscribers", () => {
    expect(
      isProfileViewNotificationSubscriber(
        { tier: "plus", status: "active", expiryDate: null },
        now,
      ),
    ).toBe(true);
    expect(
      isProfileViewNotificationSubscriber(
        { tier: "pro", status: "active", expiryDate: new Date("2027-02-01T00:00:00.000Z") },
        now,
      ),
    ).toBe(true);
  });

  it("blocks Free, inactive, and expired subscriptions", () => {
    expect(
      isProfileViewNotificationSubscriber(
        { tier: "free", status: "active", expiryDate: null },
        now,
      ),
    ).toBe(false);
    expect(
      isProfileViewNotificationSubscriber(
        { tier: "plus", status: "inactive", expiryDate: null },
        now,
      ),
    ).toBe(false);
    expect(
      isProfileViewNotificationSubscriber(
        { tier: "pro", status: "active", expiryDate: new Date("2027-01-01T23:59:59.000Z") },
        now,
      ),
    ).toBe(false);
    expect(isProfileViewNotificationSubscriber(undefined, now)).toBe(false);
  });
});

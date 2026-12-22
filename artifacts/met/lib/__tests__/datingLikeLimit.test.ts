import {
  buildDatingLikeLimitMessage,
  formatDatingLikeResetAt,
  getDatingLikeLimitButtons,
  isDatingLikeLimitReached,
} from "../datingLikeLimit";

describe("Dating Like limit actions", () => {
  it("detects the exhausted Free allowance but not paid or remaining likes", () => {
    expect(isDatingLikeLimitReached("free", 0)).toBe(true);
    expect(isDatingLikeLimitReached("free", 1)).toBe(false);
    expect(isDatingLikeLimitReached("plus", 0)).toBe(false);
    expect(isDatingLikeLimitReached(undefined, undefined)).toBe(false);
  });

  it("offers an upgrade action that opens subscriptions", () => {
    const openSubscriptions = jest.fn();
    const buttons = getDatingLikeLimitButtons(
      "Not now",
      "Upgrade",
      openSubscriptions,
    );

    expect(buttons).toEqual([
      { text: "Not now", style: "cancel" },
      { text: "Upgrade", onPress: openSubscriptions },
    ]);
    buttons[1]?.onPress?.();
    expect(openSubscriptions).toHaveBeenCalledTimes(1);
  });

  it("shows the next like reset in the device-local date and time", () => {
    const resetAt = "2026-12-23T03:45:00.000Z";
    const now = new Date("2026-12-22T00:00:00.000Z").getTime();
    const expectedLocalTime = new Intl.DateTimeFormat("en", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(resetAt));

    expect(formatDatingLikeResetAt(resetAt, "en", now)).toBe(expectedLocalTime);
    expect(
      buildDatingLikeLimitMessage(
        "Free likes are used up.",
        resetAt,
        "en",
        (localDateTime) => `Next free like at your local time: ${localDateTime}`,
        now,
      ),
    ).toBe(`Free likes are used up.\nNext free like at your local time: ${expectedLocalTime}`);
  });

  it("omits an invalid or already-passed reset time", () => {
    const now = new Date("2026-12-22T00:00:00.000Z").getTime();
    expect(formatDatingLikeResetAt(null, "en", now)).toBeNull();
    expect(formatDatingLikeResetAt("not-a-date", "en", now)).toBeNull();
    expect(formatDatingLikeResetAt("2026-12-21T00:00:00.000Z", "en", now)).toBeNull();
  });
});

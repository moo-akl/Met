import {
  countUnblockedCrossedPaths,
  getHomeCheckinAction,
  getHomeActivityRoute,
  sumWeeklyCheckins,
} from "./homeMetrics";

describe("Home activity metrics", () => {
  it("adds only valid non-negative weekly check-in counts", () => {
    expect(sumWeeklyCheckins([
      { checkinCount: 5 },
      { checkinCount: 3 },
      { checkinCount: -2 },
      { checkinCount: Number.NaN },
    ])).toBe(8);
    expect(sumWeeklyCheckins(undefined)).toBe(0);
  });

  it("does not include people the user has blocked", () => {
    expect(countUnblockedCrossedPaths([
      {},
      { blocked: false },
      { blocked: true },
    ])).toBe(2);
    expect(countUnblockedCrossedPaths([])).toBe(0);
  });

  it("routes Plans to the friends-only form and Hangouts to the public form", () => {
    expect(getHomeActivityRoute("plan")).toEqual({
      pathname: "/event-create",
      params: { mode: "friends" },
    });
    expect(getHomeActivityRoute("hangout")).toEqual({
      pathname: "/event-create",
      params: { mode: "hangout" },
    });
  });

  it("opens the active venue visitors during check-in and nearby venues afterward", () => {
    expect(getHomeCheckinAction(true)).toBe("open-visitors");
    expect(getHomeCheckinAction(false)).toBe("find-nearby-venues");
  });
});

type RankedVenueCheckins = { checkinCount: number };
type CrossedPerson = { blocked?: boolean };

export function getHomeActivityRoute(mode: "plan" | "hangout") {
  return {
    pathname: "/event-create",
    params: { mode: mode === "plan" ? "friends" : "hangout" },
  } as const;
}

export function sumWeeklyCheckins(
  rankings: readonly RankedVenueCheckins[] | null | undefined,
): number {
  return (rankings ?? []).reduce((total, ranking) => {
    const count = ranking.checkinCount;
    return total + (Number.isFinite(count) && count > 0 ? Math.floor(count) : 0);
  }, 0);
}

export function countUnblockedCrossedPaths(
  encounters: readonly CrossedPerson[],
): number {
  return encounters.reduce((total, encounter) => total + (encounter.blocked ? 0 : 1), 0);
}

export function getHomeCheckinAction(isWithinActiveCheckin: boolean):
  | "open-visitors"
  | "find-nearby-venues" {
  return isWithinActiveCheckin ? "open-visitors" : "find-nearby-venues";
}

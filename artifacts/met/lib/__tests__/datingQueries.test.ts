import { QueryClient } from "@tanstack/react-query";
import {
  getGetDatingMatchesQueryKey,
  getGetDatingProfileQueryKey,
} from "@workspace/api-client-react";

import {
  DATING_CANDIDATES_QUERY_KEY,
  refreshDatingQueries,
} from "../datingQueries";

describe("refreshDatingQueries", () => {
  it("clears candidate cards and invalidates profile and match caches", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const candidateKey = [...DATING_CANDIDATES_QUERY_KEY, 13.75, 100.5];
    client.setQueryData(candidateKey, [
      {
        uid: "stale-candidate",
        displayName: "Stale candidate",
        photoUrl: null,
        bio: null,
        age: 25,
        interests: [],
        approximateDistanceKm: 1,
      },
    ]);
    client.setQueryData(getGetDatingMatchesQueryKey(), []);
    client.setQueryData(getGetDatingProfileQueryKey(), {
      hasProfile: true,
      isActive: true,
    });

    await refreshDatingQueries(client, { profile: true });

    expect(client.getQueryData(candidateKey)).toEqual([]);
    expect(client.getQueryState(candidateKey)?.isInvalidated).toBe(true);
    expect(
      client.getQueryState(getGetDatingMatchesQueryKey())?.isInvalidated,
    ).toBe(true);
    expect(
      client.getQueryState(getGetDatingProfileQueryKey())?.isInvalidated,
    ).toBe(true);
    client.clear();
  });
});

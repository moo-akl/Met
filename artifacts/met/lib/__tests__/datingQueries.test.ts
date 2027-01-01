import { QueryClient } from "@tanstack/react-query";
import {
  getGetDatingMatchesQueryKey,
  getGetDatingProfileQueryKey,
} from "@workspace/api-client-react";

import {
  DATING_CANDIDATES_QUERY_KEY,
  DATING_LIKES_QUERY_KEY,
  DATING_RECENT_PASSES_QUERY_KEY,
  clearDatingLikesCache,
  refreshDatingQueries,
  updateDatingCandidateCache,
  withoutPendingDatingCandidates,
} from "../datingQueries";

const candidate = (uid: string) => ({
  uid,
  displayName: uid,
  photoUrl: null,
  bio: null,
  age: 25,
  interests: [],
  approximateDistanceKm: 1,
  isSpotlight: false,
  isPhotoVerified: false,
});

describe("dating swipe cache helpers", () => {
  it("hides candidates with a swipe request in flight", () => {
    expect(
      withoutPendingDatingCandidates(
        [candidate("a"), candidate("b")],
        new Set(["a"]),
      ).map((item) => item.uid),
    ).toEqual(["b"]);
  });

  it("restores a failed swipe without duplicating the candidate", () => {
    const client = new QueryClient();
    const key = [...DATING_CANDIDATES_QUERY_KEY, "uid-alice", 13.75, 100.5];
    client.setQueryData(key, [candidate("b")]);

    updateDatingCandidateCache(client, "discovery", candidate("a"), "restore");
    updateDatingCandidateCache(client, "discovery", candidate("a"), "restore");

    expect(client.getQueryData(key)).toEqual([candidate("a"), candidate("b")]);
    client.clear();
  });
});

describe("clearDatingLikesCache", () => {
  it("removes private liked-user data from every account's query cache", () => {
    const client = new QueryClient();
    const currentKey = [...DATING_LIKES_QUERY_KEY, "uid-alice"];
    const priorAccountKey = [...DATING_LIKES_QUERY_KEY, "uid-bob"];
    client.setQueryData(currentKey, [{ uid: "private-liker" }]);
    client.setQueryData(priorAccountKey, [{ uid: "another-private-liker" }]);

    clearDatingLikesCache(client);

    expect(client.getQueryData(currentKey)).toBeUndefined();
    expect(client.getQueryData(priorAccountKey)).toBeUndefined();
    client.clear();
  });
});

describe("refreshDatingQueries", () => {
  it("clears candidate cards and invalidates profile and match caches", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const candidateKey = [...DATING_CANDIDATES_QUERY_KEY, "uid-alice", 13.75, 100.5];
    client.setQueryData(candidateKey, [
      {
        uid: "stale-candidate",
        displayName: "Stale candidate",
        photoUrl: null,
        bio: null,
        age: 25,
        interests: [],
        approximateDistanceKm: 1,
        isSpotlight: false,
        isPhotoVerified: false,
      },
    ]);
    client.setQueryData(getGetDatingMatchesQueryKey(), []);
    client.setQueryData(getGetDatingProfileQueryKey(), {
      hasProfile: true,
      isActive: true,
    });
    client.setQueryData([...DATING_LIKES_QUERY_KEY, "uid-alice"], [
      {
        uid: "liked-user",
        displayName: "Likes You candidate",
        photoUrl: null,
        bio: null,
        age: 25,
        interests: [],
        approximateDistanceKm: 1,
        isSpotlight: false,
        isPhotoVerified: false,
      },
    ]);
    client.setQueryData([...DATING_RECENT_PASSES_QUERY_KEY, "uid-alice"], [
      {
        uid: "recent-pass",
        displayName: "Recent pass",
        photoUrl: null,
        bio: null,
        age: 25,
        interests: [],
        approximateDistanceKm: 1,
        isSpotlight: false,
        isPhotoVerified: false,
      },
    ]);

    await refreshDatingQueries(client, { profile: true });

    expect(client.getQueryData(candidateKey)).toEqual([]);
    expect(
      client.getQueryData([...DATING_LIKES_QUERY_KEY, "uid-alice"]),
    ).toEqual([]);
    expect(
      client.getQueryData([...DATING_RECENT_PASSES_QUERY_KEY, "uid-alice"]),
    ).toEqual([]);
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

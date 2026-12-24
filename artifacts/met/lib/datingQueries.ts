import type { QueryClient } from "@tanstack/react-query";
import {
  getGetDatingMatchesQueryKey,
  getGetDatingProfileQueryKey,
  type DatingCandidate,
} from "@workspace/api-client-react";

export const DATING_CANDIDATES_QUERY_KEY = ["datingCandidates"] as const;
export const DATING_LIKES_QUERY_KEY = ["datingLikes"] as const;
export const DATING_RECENT_PASSES_QUERY_KEY = ["datingRecentPasses"] as const;

export function clearDatingLikesCache(queryClient: QueryClient): void {
  queryClient.removeQueries({ queryKey: DATING_LIKES_QUERY_KEY });
}

type RefreshDatingQueryOptions = {
  profile?: boolean;
  matches?: boolean;
};

/**
 * Clear candidate cards immediately, then mark discovery and related Dating
 * queries stale so preference and lifecycle changes cannot keep old results.
 */
export async function refreshDatingQueries(
  queryClient: QueryClient,
  options: RefreshDatingQueryOptions = {},
): Promise<void> {
  queryClient.setQueriesData<DatingCandidate[]>(
    { queryKey: DATING_CANDIDATES_QUERY_KEY },
    [],
  );
  queryClient.setQueriesData<DatingCandidate[]>(
    { queryKey: DATING_LIKES_QUERY_KEY },
    [],
  );
  queryClient.setQueriesData<DatingCandidate[]>(
    { queryKey: DATING_RECENT_PASSES_QUERY_KEY },
    [],
  );

  const invalidations = [
    queryClient.invalidateQueries({ queryKey: DATING_CANDIDATES_QUERY_KEY }),
    queryClient.invalidateQueries({ queryKey: DATING_LIKES_QUERY_KEY }),
    queryClient.invalidateQueries({ queryKey: DATING_RECENT_PASSES_QUERY_KEY }),
  ];
  if (options.matches !== false) {
    invalidations.push(
      queryClient.invalidateQueries({
        queryKey: getGetDatingMatchesQueryKey(),
      }),
    );
  }
  if (options.profile) {
    invalidations.push(
      queryClient.invalidateQueries({
        queryKey: getGetDatingProfileQueryKey(),
      }),
    );
  }

  await Promise.all(invalidations);
}

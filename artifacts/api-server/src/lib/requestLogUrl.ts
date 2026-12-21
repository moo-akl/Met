/**
 * Query strings may contain precise coordinates and other private filters.
 * Keep request logs limited to the path across all API routes.
 */
export function requestLogUrl(url: string | undefined): string | undefined {
  return url?.split("?")[0];
}

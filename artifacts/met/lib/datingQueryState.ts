export type DatingMatchListState = "loading" | "error" | "empty" | "results";
export type DatingChatMatchState = "loading" | "error" | "missing" | "matched";

export function getDatingMatchListState(input: {
  isLoading: boolean;
  isError: boolean;
  matchCount: number;
}): DatingMatchListState {
  if (input.isLoading) return "loading";
  if (input.isError) return "error";
  return input.matchCount === 0 ? "empty" : "results";
}

export function getDatingChatMatchState(input: {
  isLoading: boolean;
  isError: boolean;
  hasMatch: boolean;
}): DatingChatMatchState {
  if (input.isLoading) return "loading";
  if (input.isError) return "error";
  return input.hasMatch ? "matched" : "missing";
}

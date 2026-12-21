import {
  getDatingChatMatchState,
  getDatingMatchListState,
} from "../datingQueryState";

describe("Dating match query states", () => {
  it("shows an error before treating a failed match list as empty", () => {
    expect(
      getDatingMatchListState({
        isLoading: false,
        isError: true,
        matchCount: 0,
      }),
    ).toBe("error");
  });

  it("shows a real empty state only after a successful empty response", () => {
    expect(
      getDatingMatchListState({
        isLoading: false,
        isError: false,
        matchCount: 0,
      }),
    ).toBe("empty");
  });

  it("keeps loading distinct from missing matches", () => {
    expect(
      getDatingChatMatchState({
        isLoading: true,
        isError: false,
        hasMatch: false,
      }),
    ).toBe("loading");
  });

  it("reports a failed chat lookup even when cached match data exists", () => {
    expect(
      getDatingChatMatchState({
        isLoading: false,
        isError: true,
        hasMatch: true,
      }),
    ).toBe("error");
  });

  it("reports a missing match only after a successful lookup", () => {
    expect(
      getDatingChatMatchState({
        isLoading: false,
        isError: false,
        hasMatch: false,
      }),
    ).toBe("missing");
  });
});

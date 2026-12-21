import { runDatingUnmatchFlow } from "../datingUnmatch";

describe("runDatingUnmatchFlow", () => {
  it("unmatches, refreshes the list, and closes the chat in order", async () => {
    const calls: string[] = [];

    await runDatingUnmatchFlow(
      "peer-uid",
      async (peerUid) => {
        calls.push(`unmatch:${peerUid}`);
      },
      () => calls.push("refresh"),
      () => calls.push("close"),
    );

    expect(calls).toEqual(["unmatch:peer-uid", "refresh", "close"]);
  });

  it("keeps the chat open when the unmatch request fails", async () => {
    const refresh = jest.fn();
    const close = jest.fn();
    const unmatch = jest.fn().mockRejectedValue(new Error("request failed"));

    await expect(
      runDatingUnmatchFlow("peer-uid", unmatch, refresh, close),
    ).rejects.toThrow("request failed");

    expect(refresh).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
  });
});

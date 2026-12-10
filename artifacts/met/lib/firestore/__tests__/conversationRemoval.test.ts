const mockGetChatId = jest.fn((myUid: string, peerUid: string) =>
  [myUid, peerUid].sort().join("_"),
);
const mockClearChatHistory = jest.fn();
const mockSaveLocalConversationClear = jest.fn();

jest.mock("../chat", () => ({
  getChatId: (...args: [string, string]) => mockGetChatId(...args),
  clearChatHistory: (...args: [string, string, number]) =>
    mockClearChatHistory(...args),
}));
jest.mock("../../inboxVisibility", () => ({
  saveLocalConversationClear: (...args: [string, string, number]) =>
    mockSaveLocalConversationClear(...args),
}));

import { startConversationRemoval } from "../conversationRemoval";

describe("startConversationRemoval", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("starts local hiding and Firestore sync without waiting for either", () => {
    jest.spyOn(Date, "now").mockReturnValue(10_000);
    const localPersistence = new Promise<void>(() => {});
    const serverSync = new Promise<void>(() => {});
    mockSaveLocalConversationClear.mockReturnValue(localPersistence);
    mockClearChatHistory.mockReturnValue(serverSync);

    const removal = startConversationRemoval("me", "peer", 9_000);

    expect(removal).toEqual({
      chatId: "me_peer",
      clearedAt: 10_000,
      localPersistence,
      serverSync,
    });
    expect(mockSaveLocalConversationClear).toHaveBeenCalledWith(
      "me",
      "me_peer",
      10_000,
    );
    expect(mockClearChatHistory).toHaveBeenCalledWith("me", "peer", 9_000);
    jest.restoreAllMocks();
  });

  it("rejects invalid participants before starting persistence", () => {
    expect(() => startConversationRemoval("same", "same")).toThrow(
      "Invalid conversation participants.",
    );
    expect(mockSaveLocalConversationClear).not.toHaveBeenCalled();
    expect(mockClearChatHistory).not.toHaveBeenCalled();
  });
});

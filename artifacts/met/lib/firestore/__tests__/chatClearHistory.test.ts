const mockSetDoc = jest.fn().mockResolvedValue(undefined);
const mockDoc = jest.fn(() => "chat-ref");
const mockCollection = jest.fn(() => "collection-ref");

jest.mock("expo-file-system/legacy", () => ({}));
jest.mock("../client", () => ({
  getFirestoreModule: async () => ({}),
  getFirestoreSdk: async () => ({
    collection: mockCollection,
    doc: mockDoc,
    setDoc: mockSetDoc,
  }),
}));
jest.mock("../../api/client", () => ({ api: {} }));

import { clearChatHistory } from "../chat";

describe("clearChatHistory", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("creates a valid participant document and clears past messages", async () => {
    jest.spyOn(Date, "now").mockReturnValue(1_000);
    await clearChatHistory("z-user", "a-user", 5_000);

    expect(mockSetDoc).toHaveBeenCalledWith(
      "chat-ref",
      {
        participants: ["a-user", "z-user"],
        clearedAt: { "z-user": 5_001 },
      },
      { merge: true },
    );
    jest.restoreAllMocks();
  });

  it("rejects invalid participants without attempting a Firestore write", async () => {
    await expect(clearChatHistory("same-user", "same-user")).rejects.toThrow(
      "Invalid conversation participants.",
    );
    expect(mockSetDoc).not.toHaveBeenCalled();
  });
});

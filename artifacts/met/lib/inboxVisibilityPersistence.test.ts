const mockGetItem = jest.fn<Promise<string | null>, [string]>();
const mockSetItem = jest.fn<Promise<void>, [string, string]>();

jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: (...args: [string]) => mockGetItem(...args),
    setItem: (...args: [string, string]) => mockSetItem(...args),
  },
}));

import {
  loadLocalConversationClears,
  saveLocalConversationClear,
} from "./inboxVisibility";

describe("conversation clear persistence", () => {
  beforeEach(() => {
    mockGetItem.mockReset().mockResolvedValue(null);
    mockSetItem.mockReset().mockResolvedValue(undefined);
  });

  it("makes a clear visible immediately without waiting for storage", async () => {
    let finishRead: ((value: string | null) => void) | undefined;
    let finishWrite: (() => void) | undefined;
    mockGetItem.mockImplementation(
      () =>
        new Promise<string | null>((resolve) => {
          finishRead = resolve;
        }),
    );
    mockSetItem.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finishWrite = resolve;
        }),
    );

    const persistence = saveLocalConversationClear("quick-user", "a_b", 500);

    await expect(loadLocalConversationClears("quick-user")).resolves.toEqual({
      a_b: 500,
    });

    await Promise.resolve();
    expect(mockGetItem).toHaveBeenCalledTimes(1);
    finishRead?.(null);
    await Promise.resolve();
    await Promise.resolve();
    expect(mockSetItem).toHaveBeenCalledTimes(1);
    finishWrite?.();
    await persistence;
  });

  it("serializes concurrent writes without losing a conversation clear", async () => {
    const first = saveLocalConversationClear("queue-user", "a_b", 100);
    const second = saveLocalConversationClear("queue-user", "a_c", 200);

    await Promise.all([first, second]);

    expect(mockSetItem).toHaveBeenLastCalledWith(
      "inbox_cleared_at_v1:queue-user",
      JSON.stringify({ a_b: 100, a_c: 200 }),
    );
  });
});

import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

const mockRouter = { back: jest.fn(), push: jest.fn() };
let mockSnapshotListener:
  | ((snapshot: { docs: { id: string; data: () => Record<string, unknown> }[] }) => void)
  | null = null;
const mockClearChatHistory = jest.fn();
const mockEncounters = [
  { id: "peer", status: "connected", realName: "Riley", photoUri: null },
];

jest.mock("@/components/ProfileCompletionGate", () => ({
  withSocialGate: (Component: React.ComponentType) => Component,
}));

jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
  },
}));
const mockAsyncStorageSetItem = require(
  "@react-native-async-storage/async-storage",
).default.setItem as jest.Mock;

jest.mock("@expo/vector-icons", () => ({
  Feather: () => null,
}));

jest.mock("expo-router", () => ({
  Stack: { Screen: () => null },
  useRouter: () => mockRouter,
  useFocusEffect: (callback: () => void | (() => void)) =>
    require("react").useEffect(callback, []),
}));

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ bottom: 0 }),
}));

jest.mock("@/contexts/AppContext", () => ({
  useApp: () => ({
    authedUid: "me",
    encounters: mockEncounters,
  }),
}));

jest.mock("@/hooks/useColors", () => ({
  useColors: () => ({
    background: "#ffffff",
    border: "#dddddd",
    foreground: "#19351f",
    mutedForeground: "#68776c",
    primary: "#3dcc44",
    primarySoft: "#e8f5e5",
  }),
}));

jest.mock("@/lib/firestore/chat", () => ({
  clearChatHistory: (...args: unknown[]) => mockClearChatHistory(...args),
}));

jest.mock("@/lib/firestore/client", () => ({
  getFirestoreModule: async () => ({}),
  getFirestoreSdk: async () => ({
    collection: jest.fn(() => ({})),
    where: jest.fn(() => ({})),
    query: jest.fn(() => ({})),
    onSnapshot: jest.fn((_query, listener) => {
      mockSnapshotListener = listener;
      return jest.fn();
    }),
  }),
}));

jest.mock("@workspace/api-client-react", () => ({
  getGetMyCommunityEventPlanChatsQueryKey: () => ["event-chats"],
  useGetMyCommunityEventPlanChats: () => ({ data: { conversations: [] } }),
}));

jest.mock("@/components/ActionSheet", () => ({
  ActionSheet: ({
    visible,
    onClose,
    actions,
  }: {
    visible: boolean;
    onClose: () => void;
    actions: { label: string; onPress: () => void }[];
  }) => {
    const { Pressable, Text, View } = require("react-native");
    if (!visible) return null;
    return (
      <View>
        {actions.map((action) => (
          <Pressable
            key={action.label}
            accessibilityRole="button"
            testID={`action-${action.label.toLowerCase().replaceAll(" ", "-")}`}
            onPress={() => {
              onClose();
              action.onPress();
            }}
          >
            <Text>{action.label}</Text>
          </Pressable>
        ))}
      </View>
    );
  },
}));

jest.mock("@/components/AppHeader", () => ({
  AppHeader: ({ title }: { title: string }) => {
    const { Text } = require("react-native");
    return <Text>{title}</Text>;
  },
}));

jest.mock("@/components/Avatar", () => ({
  Avatar: () => null,
}));

jest.mock("@/components/EmptyState", () => ({
  EmptyState: () => null,
}));

import InboxScreen from "../inbox";

describe("inbox conversation removal", () => {
  beforeEach(() => {
    mockSnapshotListener = null;
    mockClearChatHistory.mockReset();
    mockAsyncStorageSetItem.mockClear();
    mockRouter.back.mockReset();
    mockRouter.push.mockReset();
  });

  it("removes the row immediately and keeps old snapshots hidden", async () => {
    let currentTime = 100_000;
    const dateNow = jest
      .spyOn(Date, "now")
      .mockImplementation(() => currentTime);
    let finishClear: (() => void) | undefined;
    mockClearChatHistory.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finishClear = resolve;
        }),
    );
    const screen = await render(<InboxScreen />);

    await waitFor(() => expect(mockSnapshotListener).toBeTruthy());
    const oldChat = {
      id: "me_peer",
      data: () => ({
        participants: ["me", "peer"],
        lastMessage: { sentAt: currentTime - 1_000, from: "peer", text: "Hello" },
        lastReadAt: {},
        clearedAt: {},
      }),
    };
    await act(async () => {
      mockSnapshotListener?.({ docs: [oldChat] });
      await Promise.resolve();
    });
    expect(screen.getByTestId("inbox-row-me_peer")).toBeTruthy();

    await fireEvent(screen.getByTestId("inbox-row-me_peer"), "longPress");
    await fireEvent.press(screen.getByTestId("action-delete-conversation"));
    await fireEvent.press(screen.getByTestId("action-delete"));

    expect(screen.queryByTestId("inbox-row-me_peer")).toBeNull();
    expect(mockClearChatHistory).toHaveBeenCalledWith(
      "me",
      "peer",
      currentTime - 1_000,
    );
    await waitFor(() =>
      expect(mockAsyncStorageSetItem).toHaveBeenCalledWith(
        "inbox_cleared_at_v1:me",
        JSON.stringify({ me_peer: currentTime }),
      ),
    );

    await act(async () => {
      mockSnapshotListener?.({ docs: [oldChat] });
      await Promise.resolve();
    });
    expect(screen.queryByTestId("inbox-row-me_peer")).toBeNull();

    await act(async () => {
      finishClear?.();
      await Promise.resolve();
    });
    await act(async () =>
      mockSnapshotListener?.({
        docs: [
          {
            ...oldChat,
            data: () => ({
              ...oldChat.data(),
              lastMessage: {
                sentAt: currentTime + 10_000,
                from: "peer",
                text: "A new message",
              },
              clearedAt: { me: currentTime },
            }),
          },
        ],
      }),
    );
    expect(screen.getByTestId("inbox-row-me_peer")).toBeTruthy();

    currentTime += 5_000;
    const recentChat = {
      ...oldChat,
      data: () => ({
        ...oldChat.data(),
        lastMessage: {
          sentAt: currentTime - 1_000,
          from: "peer",
          text: "A recent message",
        },
        clearedAt: { me: 100_000 },
      }),
    };
    await act(async () => {
      mockSnapshotListener?.({ docs: [recentChat] });
      await Promise.resolve();
    });

    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    mockClearChatHistory.mockRejectedValueOnce(new Error("network unavailable"));
    await fireEvent(screen.getByTestId("inbox-row-me_peer"), "longPress");
    await fireEvent.press(screen.getByTestId("action-delete-conversation"));
    await fireEvent.press(screen.getByTestId("action-delete"));

    await waitFor(() => {
      expect(screen.queryByTestId("inbox-row-me_peer")).toBeNull();
    });
    expect(warn).toHaveBeenCalledWith(
      "[inbox] failed to remove conversation",
      expect.any(Error),
    );
    warn.mockRestore();
    dateNow.mockRestore();
  });
});

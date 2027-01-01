import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

// eslint-disable-next-line no-var
var mockMatchesQuery: any;
// eslint-disable-next-line no-var
var mockMeetingReviewQuery: any;
// eslint-disable-next-line no-var
var mockEndMeetingMutation: any;
// eslint-disable-next-line no-var
var mockQueryClient: any;
// eslint-disable-next-line no-var
var mockTranslate: (key: string, options?: Record<string, unknown>) => string;
// eslint-disable-next-line no-var
var mockRouter: any;

jest.mock("@expo/vector-icons", () => {
  const ReactModule = require("react");
  const { View: NativeView } = require("react-native");
  return { Feather: () => ReactModule.createElement(NativeView) };
});

jest.mock("@workspace/api-client-react", () => ({
  getDatingMatches: jest.fn(),
  getGetDatingMatchesQueryKey: () => ["datingMatches"],
  unmatchDatingUser: jest.fn(),
  useGetMyMeetingReview: () => mockMeetingReviewQuery,
  useEndMyMeetingReview: () => mockEndMeetingMutation,
}));

jest.mock("@tanstack/react-query", () => ({
  useQuery: () => mockMatchesQuery,
  useQueryClient: () => mockQueryClient,
}));

jest.mock("expo-router", () => ({
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({ id: "peer-1" }),
  useRouter: () => mockRouter,
}));

jest.mock("react-native-keyboard-controller", () => {
  const ReactModule = require("react");
  const { View: NativeView } = require("react-native");
  return {
    KeyboardAvoidingView: ({ children }: { children: React.ReactNode }) =>
      ReactModule.createElement(NativeView, null, children),
  };
});

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

jest.mock("@/contexts/AppContext", () => ({
  useApp: () => ({ authedUid: "viewer-1" }),
}));

jest.mock("@/hooks/useColors", () => ({
  useColors: () => ({
    background: "#fff",
    card: "#f8f8f8",
    border: "#ddd",
    primary: "#087f5b",
    primaryForeground: "#fff",
    muted: "#eee",
    mutedForeground: "#666",
    foreground: "#111",
  }),
}));

jest.mock("@/lib/i18n", () => ({
  useT: () => ({ t: mockTranslate, lang: "en", rtl: false }),
}));

jest.mock("@/lib/storeDemo", () => ({
  isStoreDemoEnabled: () => false,
}));

jest.mock("@/lib/firestore/chat", () => ({
  markChatRead: jest.fn(),
  sendMessage: jest.fn().mockResolvedValue(null),
  subscribeToMessages: jest.fn().mockResolvedValue(jest.fn()),
}));

jest.mock("@/lib/firestore/dating", () => ({
  subscribeToDatingMatchMirrors: jest.fn().mockResolvedValue(jest.fn()),
}));

jest.mock("@/lib/datingQueries", () => ({
  refreshDatingQueries: jest.fn(),
}));

jest.mock("@/lib/datingUnmatch", () => ({
  runDatingUnmatchFlow: jest.fn(),
}));

jest.mock("@/components/Avatar", () => ({ Avatar: () => null }));
jest.mock("@/components/ActionSheet", () => ({ ActionSheet: () => null }));
jest.mock("@/components/DatingFullProfileModal", () => ({
  DatingFullProfileModal: () => null,
}));
jest.mock("@/components/DatingQueryError", () => ({
  DatingQueryError: () => null,
}));
jest.mock("@/components/ReviewModal", () => ({
  ReviewModal: ({ visible }: { visible: boolean }) => {
    const { View: NativeView } = require("react-native");
    return (
      <NativeView
        testID="dating-chat-review-modal"
        accessibilityValue={{ text: String(visible) }}
      />
    );
  },
}));

import DatingChatScreen from "../dating-chat/[id]";

const match = {
  uid: "peer-1",
  displayName: "Mina",
  photoUrl: null,
  photoUrls: [],
  bio: null,
  prompts: [{ questionId: "aboutMe", answer: "I spend weekends hiking" }],
  age: 28,
  interests: ["hiking", "coffee"],
  matchedAt: "2026-05-01T10:00:00.000Z",
  isPhotoVerified: false,
  isGovernmentIdReviewed: false,
  trustScore: 0,
  reviewCount: 0,
};

beforeEach(() => {
  mockMatchesQuery = {
    data: [match],
    isPending: false,
    isError: false,
    refetch: jest.fn(),
  };
  mockMeetingReviewQuery = {
    data: {
      review: null,
      canSubmit: false,
      canEdit: false,
      ended: false,
    },
    isLoading: false,
    isError: false,
    error: null,
    refetch: jest.fn(),
  };
  mockEndMeetingMutation = {
    isPending: false,
    mutate: jest.fn(),
  };
  mockQueryClient = {
    setQueryData: jest.fn(),
    invalidateQueries: jest.fn(),
  };
  mockRouter = {
    back: jest.fn(),
    push: jest.fn(),
    replace: jest.fn(),
  };
  mockTranslate = (key, options = {}) => {
    const translations: Record<string, string> = {
      "dating.matchedBody": "You and {{name}} liked each other. Say hello.",
      "dating.chatStartersTitle": "Try one of these conversation starters",
      "dating.prompts.aboutMe": "A little about me",
      "dating.prompts.askMeAbout": "Ask me about",
      "dating.openerPromptDraft":
        "I liked your answer about “{{answer}}”. What’s the story?",
      "dating.openerInterestDraft":
        "I saw you like {{interest}}. What got you into it?",
      "dating.mutualMatch": "You both liked each other",
      "dating.chat": "Start chatting",
      "connection.privateMeetingPrompt": "Only you can see this prompt.",
      "connection.endMeeting": "End meeting",
      "connection.reviewInteraction": "Review interaction",
      "review.editReview": "Edit review",
      "review.submitted": "Review submitted",
      "common.retry": "Retry",
      "common.error": "Something went wrong",
      "common.tryAgain": "Please try again.",
      "common.back": "Back",
      "common.send": "Send",
      "chat.options": "Chat options",
      "tabs.connections": "Connections",
      "dating.openProfile": "View full profile",
    };
    return Object.entries(options).reduce(
      (text, [name, value]) =>
        text.replaceAll(`{{${name}}}`, String(value)),
      translations[key] ?? key,
    );
  };
});

describe("Dating chat additions", () => {
  it("shows profile-based openers and fills the composer when selected", async () => {
    const screen = await render(<DatingChatScreen />);

    expect(
      screen.getByText("Try one of these conversation starters"),
    ).toBeTruthy();
    fireEvent.press(screen.getByTestId("dating-chat-starter-0"));

    await waitFor(() => {
      expect(
        screen.getByTestId("dating-chat-input").props.value,
      ).toBe(
        "I liked your answer about “I spend weekends hiking”. What’s the story?",
      );
    });
  });

  it("wires the end-meeting action to the matched user", async () => {
    const screen = await render(<DatingChatScreen />);

    expect(screen.getByTestId("dating-chat-meeting-review")).toBeTruthy();
    fireEvent.press(screen.getByTestId("dating-chat-end-meeting"));
    expect(mockEndMeetingMutation.mutate).toHaveBeenCalledWith({
      receiverUid: "peer-1",
    });
  });

  it("opens the private review prompt after the viewer ended the meeting", async () => {
    mockMeetingReviewQuery.data.ended = true;
    const screen = await render(<DatingChatScreen />);

    fireEvent.press(screen.getByTestId("dating-chat-end-meeting"));
    await waitFor(() => {
      expect(
        screen.getByTestId("dating-chat-review-modal").props.accessibilityValue
          .text,
      ).toBe("true");
    });
  });

  it("does not show the meeting action when the server says no encounter exists", async () => {
    mockMeetingReviewQuery.data = undefined;
    mockMeetingReviewQuery.isError = true;
    mockMeetingReviewQuery.error = { status: 403 };

    const screen = await render(<DatingChatScreen />);

    expect(screen.queryByTestId("dating-chat-meeting-review")).toBeNull();
  });
});

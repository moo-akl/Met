import React from "react";
import { Alert } from "react-native";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";

var mockGetDatingBlocks = jest.fn();
var mockRemoveDatingBlock = jest.fn();
var mockSettingsQueryClient = {
  invalidateQueries: jest.fn().mockResolvedValue(undefined),
  setQueriesData: jest.fn(),
  setQueryData: jest.fn(),
};

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock("@tanstack/react-query", () => ({
  ...jest.requireActual("@tanstack/react-query"),
  useQueryClient: () => mockSettingsQueryClient,
  useQuery: () => ({
    data: { trustScore: 100, reviewCount: 0 },
    isLoading: false,
  }),
}));

jest.mock("@expo/vector-icons", () => {
  const { View } = require("react-native");
  return {
    Feather: ({ name }: { name: string }) => (
      <View testID={`feather-${name}`} />
    ),
  };
});

jest.mock("expo-constants", () => ({
  __esModule: true,
  default: { expoConfig: { version: "1.0.0" } },
}));

jest.mock("expo-web-browser", () => ({
  openBrowserAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@/contexts/FeatureGuideContext", () => ({
  useFeatureGuide: () => ({ openFeatureGuide: jest.fn() }),
}));

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock("@/contexts/AppContext", () => ({
  useApp: () => ({
    profile: {
      displayName: "Test User",
      photoUri: "",
      uid: "uid-1",
      id: "uid-1",
    },
    setProfile: jest.fn(),
    authedUid: "uid-1",
    blockedEncounters: [],
    setBlocked: jest.fn(),
    resetAll: jest.fn(),
    signOutAndClear: jest.fn(),
    preferences: {
      notifyNewEncounters: true,
      notifyWeeklyRecap: true,
      notifyRecurringMeets: true,
      notifyConnectionRequests: true,
      notifyChat: true,
      notifyEventUpdates: true,
      notifyCrownDefense: true,
      notifyRewardUpdates: true,
      autoCleanupDays: 0,
      discoveryRange: "nearby",
    },
    updatePreferences: jest.fn(),
    markPhotoVerified: jest.fn(),
    permissionsCompleted: true,
  }),
}));

jest.mock("@/contexts/ThemeContext", () => ({
  useTheme: () => ({
    theme: "light",
    toggleTheme: jest.fn(),
    isDark: false,
  }),
}));

jest.mock("@/hooks/useColors", () => ({
  useColors: () => ({
    card: "#ffffff",
    background: "#f8f8f8",
    foreground: "#000000",
    mutedForeground: "#666666",
    muted: "#eeeeee",
    border: "#dddddd",
    primary: "#00aa00",
    primaryForeground: "#ffffff",
    secondary: "#8888ff",
    actionButton: "#888888",
    radius: 12,
  }),
}));

jest.mock("@/lib/i18n", () => ({
  useT: () => ({
    t: (key: string) => key,
    lang: "en",
  }),
  setLanguage: jest.fn().mockResolvedValue({ rtlChanged: false }),
  SUPPORTED_LANGUAGES: [],
}));

jest.mock("@/lib/revenuecat", () => ({
  REVENUECAT_PLUS_ENTITLEMENT: "plus",
  REVENUECAT_PRO_ENTITLEMENT: "pro",
  useSubscription: () => ({
    tier: "free",
    promoPlusActive: false,
    customerInfo: undefined,
  }),
}));

jest.mock("@/lib/referrals", () => ({
  useReferrals: () => ({ count: 0 }),
}));

jest.mock("@/hooks/useVisibility", () => ({
  useVisibility: () => ({ isVisible: false, toggle: jest.fn() }),
}));

jest.mock("@/hooks/useVenueOwner", () => ({
  useVenueOwner: () => ({
    profile: null,
    isLoading: false,
    error: null,
  }),
}));

jest.mock("@/lib/venueOwnerLifecycle", () => ({
  getVenueOwnerDestination: jest.fn().mockReturnValue("/venue-owner/setup"),
}));

jest.mock("@/lib/auth", () => ({
  getCurrentUserAccount: jest.fn().mockResolvedValue({
    email: "test@example.com",
    provider: "email",
  }),
}));

jest.mock("@/lib/api/client", () => ({
  __esModule: true,
  api: {
    isConfigured: () => true,
    getDatingBlocks: (...args: unknown[]) => mockGetDatingBlocks(...args),
    removeDatingBlock: (...args: unknown[]) => mockRemoveDatingBlock(...args),
    syncNotificationPrefs: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.mock("@workspace/api-client-react", () => ({
  submitAppFeedback: jest.fn(),
  saveDatingProfile: jest.fn().mockResolvedValue(undefined),
  deleteDatingProfile: jest.fn().mockResolvedValue(undefined),
  useGetDatingProfile: () => ({
    data: {
      hasProfile: true,
      birthDate: "1990-01-01T12:00:00.000Z",
      gender: "woman",
      interestedIn: ["man"],
      minAge: 18,
      maxAge: 35,
      maxDistanceKm: 25,
      photos: [],
      photoLimit: 3,
      prompts: [],
    },
    refetch: jest.fn(),
  }),
  useGetDatingPhotoVerification: () => ({
    data: {
      status: "not_started",
      canSubmit: true,
      canCancel: false,
      submittedAt: null,
      decidedAt: null,
      reason: null,
    },
    isLoading: false,
  }),
  useGetDatingGovernmentIdVerification: () => ({
    data: {
      status: "not_started",
      canSubmit: true,
      canCancel: false,
      submittedAt: null,
      decidedAt: null,
      reason: null,
    },
    isLoading: false,
  }),
}));

jest.mock("@/components/KeyboardAwareScrollViewCompat", () => {
  const { ScrollView } = require("react-native");
  return {
    KeyboardAwareScrollViewCompat: ({
      children,
    }: {
      children: React.ReactNode;
    }) => <ScrollView>{children}</ScrollView>,
  };
});

jest.mock("@/components/DatingProfileSetup", () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock("@/components/ActionSheet", () => {
  const { View } = require("react-native");
  return {
    ActionSheet: ({ children }: { children: React.ReactNode }) => (
      <View>{children}</View>
    ),
  };
});

jest.mock("@/components/Avatar", () => {
  const { View } = require("react-native");
  return { Avatar: () => <View testID="avatar" /> };
});

jest.mock("@/components/PhotoVerifier", () => {
  const { View } = require("react-native");
  return { PhotoVerifier: () => <View testID="photo-verifier" /> };
});
jest.mock("@/components/DatingPhotoVerificationCard", () => {
  const { View } = require("react-native");
  return {
    DatingPhotoVerificationCard: () => (
      <View testID="dating-photo-verification-card" />
    ),
  };
});
jest.mock("@/components/DatingGovernmentIdVerificationCard", () => {
  const { View } = require("react-native");
  return {
    DatingGovernmentIdVerificationCard: () => (
      <View testID="dating-government-id-verification-card" />
    ),
  };
});

jest.mock("@/components/TierBadge", () => {
  const { View } = require("react-native");
  return { TierBadge: () => <View testID="tier-badge" /> };
});

import { SettingsSheet } from "../SettingsSheet";

afterEach(() => {
  cleanup();
  jest.clearAllMocks();
});

describe("SettingsSheet Dating blocks", () => {
  it("lists the signed-in user's blocks and removes a block only after confirmation", async () => {
    let resolveBlocks!: (value: {
      blocks: Array<{
        uid: string;
        displayName: string;
        photoUrl: string;
        blockedAt: string;
      }>;
    }) => void;
    mockGetDatingBlocks.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveBlocks = resolve;
        }),
    );
    mockRemoveDatingBlock.mockResolvedValue(undefined);
    const alertSpy = jest
      .spyOn(Alert, "alert")
      .mockImplementation(() => undefined);

    await act(async () => {
      render(<SettingsSheet visible onClose={jest.fn()} />);
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId("settings-section-account"));
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId("settings-blocked-people"));
    });

    await waitFor(() => {
      expect(mockGetDatingBlocks).toHaveBeenCalledTimes(1);
    });
    await act(async () => {
      resolveBlocks({
        blocks: [
          {
            uid: "dating-peer-1",
            displayName: "Alex Dating",
            photoUrl: "https://example.com/alex.jpg",
            blockedAt: "2026-12-20T12:00:00.000Z",
          },
        ],
      });
    });
    await waitFor(() => {
      expect(screen.getByText("Alex Dating")).toBeTruthy();
    });
    expect(mockGetDatingBlocks).toHaveBeenCalledWith(
      expect.objectContaining({ uid: "uid-1" }),
    );
    expect(screen.getByText("settings.datingUnblockNotice")).toBeTruthy();

    fireEvent.press(
      screen.getByTestId("settings-unblock-dating-dating-peer-1"),
    );
    expect(alertSpy).toHaveBeenCalledWith(
      "settings.datingUnblockConfirmTitle",
      "settings.datingUnblockConfirmBody",
      expect.any(Array),
    );

    const buttons = alertSpy.mock.calls[0]?.[2] as
      | Array<{ onPress?: () => void | Promise<void> }>
      | undefined;
    await act(async () => {
      await buttons?.[1]?.onPress?.();
    });
    await waitFor(() => {
      expect(mockRemoveDatingBlock).toHaveBeenCalledWith(
        { uid: "uid-1" },
        "dating-peer-1",
      );
      expect(screen.queryByText("Alex Dating")).toBeNull();
      expect(screen.getByText("settings.datingNoBlockedTitle")).toBeTruthy();
    });
  });

});

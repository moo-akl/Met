import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
} from "@testing-library/react-native";
import { Alert } from "react-native";

import { formatDatingLikeResetAt } from "@/lib/datingLikeLimit";

// eslint-disable-next-line no-var
var mockProfileQuery: any;
// eslint-disable-next-line no-var
var mockUseQuery: (options: any) => any;
// eslint-disable-next-line no-var
var mockQueryClient: any;
// eslint-disable-next-line no-var
var mockRouterPush: jest.Mock;
// eslint-disable-next-line no-var
var mockTranslate: (key: string, options?: Record<string, unknown>) => string;
// eslint-disable-next-line no-var
var mockSwipeDatingCandidate: jest.Mock;
// eslint-disable-next-line no-var
var mockGetCurrentPositionAsync: jest.Mock;
// eslint-disable-next-line no-var
var mockRequestLocationPermission: jest.Mock;
// eslint-disable-next-line no-var
var mockLocationPermission: { granted: boolean };
// eslint-disable-next-line no-var
var mockRouteParams: Record<string, unknown>;

jest.mock("@expo/vector-icons", () => {
  const { View } = require("react-native");
  return { Feather: () => <View /> };
});

jest.mock("expo-image", () => {
  const { View } = require("react-native");
  return { Image: View };
});

jest.mock("expo-image-picker", () => ({
  launchImageLibraryAsync: jest.fn(),
}));

jest.mock("expo-location", () => ({
  Accuracy: { Balanced: 1 },
  useForegroundPermissions: () => [
    mockLocationPermission,
    mockRequestLocationPermission,
  ],
  getCurrentPositionAsync: (...args: unknown[]) =>
    mockGetCurrentPositionAsync(...args),
}));

jest.mock("expo-router", () => ({
  Stack: { Screen: () => null },
  useFocusEffect: (callback: () => void) =>
    require("react").useEffect(callback, [callback]),
  useLocalSearchParams: () => mockRouteParams,
  useRouter: () => ({ push: mockRouterPush, setParams: jest.fn() }),
}));

jest.mock("@tanstack/react-query", () => ({
  useQuery: (options: any) => mockUseQuery(options),
  useMutation: () => ({
    mutate: jest.fn(),
    mutateAsync: jest.fn(),
    isPending: false,
  }),
  useQueryClient: () => mockQueryClient,
}));

jest.mock("@workspace/api-client-react", () => ({
  getGetDatingProfileQueryKey: () => ["datingProfile"],
  getGetDatingMatchesQueryKey: () => ["datingMatches"],
  useGetDatingProfile: () => mockProfileQuery,
  getDatingCandidates: jest.fn(),
  getDatingLikes: jest.fn(),
  getDatingRecentPasses: jest.fn(),
  saveDatingProfile: jest.fn(),
  swipeDatingCandidate: (...args: unknown[]) => mockSwipeDatingCandidate(...args),
  updateDatingStatus: jest.fn(),
  reportDatingUser: jest.fn(),
  blockDatingUser: jest.fn(),
  uploadDatingProfilePhoto: jest.fn(),
  deleteDatingProfilePhoto: jest.fn(),
  undoLatestDatingPass: jest.fn(),
  activateDatingSpotlight: jest.fn(),
}));

jest.mock("@/contexts/AppContext", () => ({
  useApp: () => ({ authedUid: "free-user" }),
}));

jest.mock("@/hooks/useColors", () => ({
  useColors: () => ({
    background: "#fff",
    card: "#f8f8f8",
    border: "#ddd",
    primary: "#087f5b",
    primarySoft: "#e8f5e9",
    primaryForeground: "#fff",
    muted: "#eee",
    mutedForeground: "#666",
    foreground: "#111",
    text: "#111",
    destructive: "#c00",
    destructiveForeground: "#fff",
  }),
}));

jest.mock("@/lib/i18n", () => ({
  useT: () => ({ t: mockTranslate, lang: "en", rtl: false }),
}));

jest.mock("@/lib/api/client", () => ({
  api: { getUserStats: jest.fn() },
}));

jest.mock("@/components/Avatar", () => ({ Avatar: () => null }));
jest.mock("@/components/AppHeader", () => ({ AppHeader: () => null }));
jest.mock("@/components/DatingUndoBar", () => ({ DatingUndoBar: () => null }));
jest.mock("@/components/DatingFullProfileModal", () => ({
  DatingFullProfileModal: () => null,
}));
jest.mock("@/components/DatingTrustScore", () => ({
  DatingTrustScore: () => null,
}));
jest.mock("@/components/SettingsSheet", () => ({
  SettingsSheet: (props: Record<string, unknown>) => {
    const { View } = require("react-native");
    return props.visible ? (
      <View
        testID="dating-settings-sheet"
        accessibilityValue={{
          text: String(props.openDatingSectionOnOpen === true),
        }}
      />
    ) : null;
  },
}));
jest.mock("@/components/DatingProfileSetup", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("react-native-keyboard-controller", () => {
  const { View } = require("react-native");
  return { KeyboardAvoidingView: View };
});
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

import DatingScreen from "../(tabs)/dating";

const candidate = {
  uid: "candidate-1",
  displayName: "Mina",
  age: 28,
  photoUrl: null,
  photoUrls: [],
  bio: null,
  prompts: [],
  interests: [],
  approximateDistanceKm: 3,
  isSpotlight: false,
  isPhotoVerified: false,
};

const translations: Record<string, string> = {
  "dating.likesLimitTitle": "You're out of free likes",
  "dating.likesLimitBody":
    "Free includes 15 likes every 24 hours. Plus and Pro have unlimited likes.",
  "dating.likesResetAt": "Next free like available at your local time: {{time}}.",
  "dating.like": "Like",
  "dating.pass": "Pass",
  "common.notNow": "Not now",
  "common.upgrade": "Upgrade",
};

function makeProfile(overrides: Record<string, unknown> = {}) {
  return {
    data: {
      hasProfile: true,
      isActive: true,
      tier: "free",
      likesUsed: 15,
      likesLimit: 15,
      likesRemaining: 0,
      likesResetAt: new Date(Date.now() + 60 * 60_000).toISOString(),
      photos: [],
      photoLimit: 3,
      passRewindsRemaining: 0,
      ...overrides,
    },
    isLoading: false,
    isPending: false,
    isError: false,
    refetch: jest.fn(async () => ({ data: mockProfileQuery.data })),
  };
}

beforeEach(() => {
  mockRouterPush = jest.fn();
  mockSwipeDatingCandidate = jest.fn().mockResolvedValue({ matched: false });
  mockGetCurrentPositionAsync = jest.fn().mockResolvedValue({
    coords: { latitude: 13.75, longitude: 100.5 },
  });
  mockRequestLocationPermission = jest.fn().mockResolvedValue({ granted: true });
  mockLocationPermission = { granted: true };
  mockRouteParams = {};
  mockProfileQuery = makeProfile();
  mockQueryClient = {
    invalidateQueries: jest.fn().mockResolvedValue(undefined),
    removeQueries: jest.fn(),
    setQueriesData: jest.fn(),
  };
  mockTranslate = (key, options = {}) => {
    const value = translations[key] ?? key;
    return value.replace(/\{\{(\w+)\}\}/g, (_match, name: string) =>
      String(options[name] ?? `{{${name}}}`),
    );
  };
  mockUseQuery = ({ queryKey }: { queryKey: unknown[] }) => ({
    data:
      queryKey[0] === "datingCandidates"
        ? [candidate]
        : queryKey[0] === "datingCandidateTrust"
          ? { trustScore: 5, reviewCount: 1 }
          : [],
    isLoading: false,
    isPending: false,
    isError: false,
    isSuccess: true,
    refetch: jest.fn().mockResolvedValue({ data: [] }),
  });
});

afterEach(() => {
  cleanup();
  jest.restoreAllMocks();
});

async function renderDatingScreen() {
  const view = await render(<DatingScreen />);
  await waitFor(() => expect(view.getByLabelText("Like")).toBeTruthy());
  return view;
}

describe("Dating free-like reset alert", () => {
  it("opens Dating settings after a photo review notification tap", async () => {
    mockRouteParams = { openSettings: "photoVerification" };
    const view = await renderDatingScreen();

    expect(view.getByTestId("dating-settings-sheet").props.accessibilityValue).toEqual({
      text: "true",
    });
  });

  it("shows the localized device-local reset date when Free likes run out", async () => {
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const resetAt = new Date(Date.now() + 60 * 60_000).toISOString();
    mockProfileQuery = makeProfile({ likesResetAt: resetAt });
    const view = await renderDatingScreen();

    expect(view.queryByText(/likes left/)).toBeNull();
    expect(view.getByTestId("dating-discovery-pass")).toBeTruthy();
    expect(view.getByTestId("dating-discovery-like")).toBeTruthy();
    expect(view.queryByText("Like")).toBeNull();
    expect(view.queryByText("Pass")).toBeNull();
    fireEvent.press(view.getByLabelText("Like"));

    const expectedResetTime = formatDatingLikeResetAt(resetAt, "en");
    expect(expectedResetTime).not.toBeNull();
    expect(alertSpy).toHaveBeenCalledWith(
      "You're out of free likes",
      `Free includes 15 likes every 24 hours. Plus and Pro have unlimited likes.\nNext free like available at your local time: ${expectedResetTime}.`,
      expect.any(Array),
    );

    const buttons = alertSpy.mock.calls[0]?.[2] as
      | Array<{ onPress?: () => void }>
      | undefined;
    buttons?.[1]?.onPress?.();
    expect(mockRouterPush).toHaveBeenCalledWith("/paywall");
  });

  it.each([
    ["missing", null],
    ["expired", "2020-01-01T00:00:00.000Z"],
  ])("omits the reset label when the timestamp is %s", async (_label, resetAt) => {
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    mockProfileQuery = makeProfile({ likesResetAt: resetAt });
    const view = await renderDatingScreen();

    fireEvent.press(view.getByLabelText("Like"));

    expect(alertSpy).toHaveBeenCalledWith(
      "You're out of free likes",
      "Free includes 15 likes every 24 hours. Plus and Pro have unlimited likes.",
      expect.any(Array),
    );
  });

  it("tells only the person who passed that they missed a potential match", async () => {
    const view = await renderDatingScreen();

    expect(view.queryByTestId("dating-missed-match-alert")).toBeNull();
    fireEvent.press(view.getByLabelText("Pass"));

    await waitFor(() =>
      expect(view.getByTestId("dating-missed-match-alert")).toBeTruthy(),
    );
    expect(mockSwipeDatingCandidate).toHaveBeenCalledWith({
      targetUid: "candidate-1",
      direction: "pass",
    });
  });

  it("does not show a limit alert or likes counter when a Free user still has a like", async () => {
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    mockProfileQuery = makeProfile({ likesUsed: 14, likesRemaining: 1 });
    mockSwipeDatingCandidate.mockImplementation(() => new Promise(() => {}));
    const view = await renderDatingScreen();

    expect(view.queryByText(/likes left/)).toBeNull();
    fireEvent.press(view.getByLabelText("Like"));
    expect(mockSwipeDatingCandidate).toHaveBeenCalledTimes(1);
    expect(alertSpy).not.toHaveBeenCalledWith(
      "You're out of free likes",
      expect.any(String),
      expect.any(Array),
    );
  });
});

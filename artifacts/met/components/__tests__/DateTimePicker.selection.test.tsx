import React from "react";
import { Platform, Text } from "react-native";
import renderer, { act } from "react-test-renderer";
import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";

const mockCreateCommunityEvent = jest.fn();
const mockUpdateCommunityEvent = jest.fn();
const mockGetVenueEvents = jest.fn();
const mockRouterPush = jest.fn();
const mockGetLocationPermission = jest.fn();
const mockRequestLocationPermission = jest.fn();
const mockGetCurrentPosition = jest.fn();
let mockOwnerEvents: unknown[] = [];
const defaultEventLocationResults = [
  { placeId: "far", label: "Far place", name: "Far place", latitude: 14.75, longitude: 100.5 },
  { placeId: "near", label: "Near place", name: "Near place", latitude: 13.751, longitude: 100.5 },
  { placeId: "middle", label: "Middle place", name: "Middle place", latitude: 13.76, longitude: 100.5 },
];
let mockEventLocationResults = [...defaultEventLocationResults];
let mockEventLocationError = false;
let mockLocationSearchEnabled: boolean | undefined;
const mockRefetchEventLocations = jest.fn().mockResolvedValue({});
const mockLoadRecentLocations = jest.fn().mockResolvedValue([]);
const mockRememberRecentLocation = jest.fn().mockResolvedValue([]);
const mockClearRecentLocations = jest.fn().mockResolvedValue(undefined);
const mockSearchDevicePlaceAddresses = jest.fn();
const mockQueryClient = {
  setQueryData: jest.fn(),
  invalidateQueries: jest.fn().mockResolvedValue(undefined),
};
let mockLocalSearchParams: Record<string, string> = {};

jest.mock("@react-native-community/datetimepicker", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    __esModule: true,
    default: (props: Record<string, unknown>) => React.createElement(View, props),
    DateTimePickerAndroid: { open: jest.fn() },
  };
});

jest.mock("@expo/vector-icons", () => {
  const React = require("react");
  const { View } = require("react-native");
  return { Feather: (props: Record<string, unknown>) => React.createElement(View, props) };
});

jest.mock("@/lib/i18n", () => ({
  useT: () => ({ lang: "en-GB", t: (key: string) => key }),
}));
jest.mock("@/lib/recentEventLocationSearches", () => ({
  loadRecentEventLocationSearches: () => mockLoadRecentLocations(),
  rememberEventLocationSearch: (...args: unknown[]) =>
    mockRememberRecentLocation(...args),
  clearRecentEventLocationSearches: () => mockClearRecentLocations(),
}));
jest.mock("@/lib/devicePlaceSearch", () => ({
  searchDevicePlaceAddresses: (...args: unknown[]) =>
    mockSearchDevicePlaceAddresses(...args),
}));
jest.mock("@/contexts/ThemeContext", () => ({ useTheme: () => ({ isDark: false }) }));
jest.mock("@/contexts/AppContext", () => ({
  useApp: () => ({ authedUid: "event-owner", encounters: [] }),
}));
jest.mock("@/hooks/useVenueOwner", () => ({
  useVenueOwner: () => ({
    profile: { placeId: "venue-place", isApproved: true },
    isLoading: false,
    error: null,
    branchError: null,
    activeBusinessId: null,
  }),
}));
jest.mock("@/hooks/useColors", () => ({
  useColors: () => ({
    background: "#fff",
    border: "#ddd",
    card: "#fafafa",
    destructive: "#c00",
    foreground: "#111",
    muted: "#eee",
    mutedForeground: "#666",
    primary: "#30a83c",
    primaryForeground: "#fff",
    primarySoft: "#e5f4e5",
    text: "#111",
  }),
}));
jest.mock("expo-router", () => ({
  useFocusEffect: (effect: () => void) => {
    const React = require("react");
    React.useEffect(effect, []);
  },
  useRouter: () => ({ back: jest.fn(), replace: jest.fn(), push: mockRouterPush }),
  useLocalSearchParams: () => mockLocalSearchParams,
}));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock("@tanstack/react-query", () => ({
  useQuery: (options: { enabled?: boolean } = {}) => {
    mockLocationSearchEnabled = options.enabled;
    return {
      data: { locations: mockEventLocationResults },
      isLoading: false,
      isError: mockEventLocationError,
      isFetching: false,
      refetch: mockRefetchEventLocations,
    };
  },
  useQueryClient: () => mockQueryClient,
}));
jest.mock("@workspace/api-client-react", () => ({
  getGetEventDetailsQueryKey: (...args: unknown[]) => ["event-details", ...args],
  getGetEventsFeedQueryKey: () => ["events-feed"],
  getGetCommunityEventCreationUsageQueryKey: () => ["community-event-creation-usage"],
  getGetVenueOwnerMeEventQueryKey: (...args: unknown[]) => ["venue-owner-event", ...args],
  getGetVenueOwnerMeEventsQueryKey: () => ["venue-owner-events"],
  getGetVenueOwnerMeGuestsQueryKey: (...args: unknown[]) => [
    "venue-owner-guests",
    ...args,
  ],
  getSearchEventLocationsQueryOptions: () => ({ queryKey: ["event-locations"] }),
  useCreateCommunityEvent: () => ({ mutate: mockCreateCommunityEvent, isPending: false }),
  useCreateCommunityEventInviteLink: () => ({ mutateAsync: jest.fn() }),
  useUpdateCommunityEvent: () => ({ mutate: mockUpdateCommunityEvent, isPending: false }),
  useGetCommunityEventCreationUsage: () => ({ data: { remaining: 5 } }),
  useGetMyVerifiedExplorer: () => ({ data: { isVerifiedExplorer: false }, isLoading: false }),
  useCreateVenueOwnerEventInviteLink: () => ({ isPending: false, mutateAsync: jest.fn() }),
  useGetVenueOwnerMeGuests: () => ({ data: { guests: [] }, isLoading: false }),
  useGetVenueOwnerMeEvent: () => ({ data: null, isLoading: false, isError: false }),
  useGetVenueOwnerMeEvents: () => ({
    data: { events: mockOwnerEvents },
    isLoading: false,
    isError: false,
    refetch: jest.fn().mockResolvedValue(undefined),
  }),
  useCreateVenueOwnerMeEvent: () => ({ mutateAsync: jest.fn(), isPending: false }),
  useUpdateVenueOwnerMeEvent: () => ({ mutateAsync: jest.fn(), isPending: false }),
  useRevokeVenueOwnerEventInviteLink: () => ({ isPending: false, mutateAsync: jest.fn() }),
  useRotateVenueOwnerEventInviteLink: () => ({ isPending: false, mutateAsync: jest.fn() }),
}));
jest.mock("@/components/KeyboardAwareScrollViewCompat", () => {
  const React = require("react");
  const { View } = require("react-native");
  return { KeyboardAwareScrollViewCompat: (props: Record<string, unknown>) => React.createElement(View, props) };
});
jest.mock("@/lib/venueEventImage", () => ({ prepareVenueEventImage: jest.fn() }));
jest.mock("@/lib/eventReminders", () => ({ cancelEventReminder: jest.fn() }));
jest.mock("expo-image-picker", () => ({ MediaTypeOptions: { Images: "Images" } }));
jest.mock("expo-location", () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: (...args: unknown[]) => mockGetLocationPermission(...args),
  requestForegroundPermissionsAsync: (...args: unknown[]) => mockRequestLocationPermission(...args),
  getCurrentPositionAsync: (...args: unknown[]) => mockGetCurrentPosition(...args),
  geocodeAsync: jest.fn().mockResolvedValue([]),
}));
jest.mock("react-native-maps", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    __esModule: true,
    default: (props: Record<string, unknown>) =>
      React.createElement(View, {
        ...props,
        testID: props.testID ?? "mock-location-picker-map",
      }),
    UrlTile: () => null,
  };
});
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn() }));
jest.mock("@/lib/api/client", () => ({
  api: {
    uploadVenueEventImage: jest.fn(),
    getVenueEvents: (...args: unknown[]) => mockGetVenueEvents(...args),
  },
  getActiveVenueBusinessHeaders: () => ({}),
  getActiveVenueBusinessId: () => null,
  ApiError: class ApiError extends Error {},
}));

import { DateTimePicker } from "@/components/DateTimePicker";
import CommunityEventForm from "@/components/CommunityEventForm";
import {
  getInitialCommunityEventWebsiteUrl,
  normalizeCommunityEventWebsiteUrl,
} from "@/lib/communityEventWebsite";
import NewVenueEventScreen from "@/app/venue-owner/events/new";
import EditVenueEventScreen from "@/app/venue-owner/events/[id]";
import VenueOwnerEventsScreen from "@/app/venue-owner/events";

function findByTestId(root: renderer.ReactTestRenderer, testID: string) {
  return root.root.find((node) => node.props.testID === testID);
}

function locationResultTestIds(root: renderer.ReactTestRenderer) {
  return root.root
    .findAll((node) =>
      node.props.accessibilityRole === "button" &&
      typeof node.props.testID === "string" &&
      node.props.testID.startsWith("event-location-result-") &&
      typeof node.props.onPress === "function",
    )
    .map((node) => node.props.testID as string);
}

function setPlatformOS(os: "ios" | "android") {
  Object.defineProperty(Platform, "OS", {
    configurable: true,
    writable: true,
    value: os,
  });
}

beforeEach(() => {
  setPlatformOS("ios");
  jest.clearAllMocks();
  mockQueryClient.invalidateQueries.mockResolvedValue(undefined);
  mockLocalSearchParams = {};
  mockOwnerEvents = [];
  mockGetVenueEvents.mockResolvedValue({ events: [] });
  mockGetLocationPermission.mockResolvedValue({ granted: false });
  mockRequestLocationPermission.mockResolvedValue({ granted: false });
  mockGetCurrentPosition.mockReset();
  mockEventLocationResults = [...defaultEventLocationResults];
  mockEventLocationError = false;
  mockLocationSearchEnabled = undefined;
  mockRefetchEventLocations.mockClear();
  mockSearchDevicePlaceAddresses.mockReset();
});

describe("CommunityEventForm location suggestions", () => {
  beforeEach(() => {
    mockLoadRecentLocations.mockResolvedValue([]);
    mockRememberRecentLocation.mockResolvedValue([]);
    mockClearRecentLocations.mockResolvedValue(undefined);
  });

  it("offers recent place searches and lets users clear them", async () => {
    mockLoadRecentLocations.mockResolvedValue(["Riverside Cafe"]);
    let root!: renderer.ReactTestRenderer;
    await act(async () => {
      root = renderer.create(
        <CommunityEventForm mode="create" planKind="hangout" />,
      );
      await Promise.resolve();
    });

    expect(findByTestId(root, "recent-event-location-0")).toBeTruthy();
    await act(async () => {
      findByTestId(root, "recent-event-location-0").props.onPress();
      await new Promise((resolve) => setTimeout(resolve, 500));
    });
    expect(
      root.root.find(
        (node) => node.props.accessibilityLabel === "tabs.events.location",
      ).props.value,
    ).toBe("Riverside Cafe");

    await act(async () => {
      root.root.find(
        (node) => node.props.accessibilityLabel === "tabs.events.location",
      ).props.onChangeText("");
      await new Promise((resolve) => setTimeout(resolve, 500));
    });
    act(() => {
      findByTestId(root, "clear-recent-event-location-searches").props.onPress();
    });
    expect(mockClearRecentLocations).toHaveBeenCalledTimes(1);
    act(() => root.unmount());
  });

  it("applies a quick date without changing the title or place", () => {
    let root!: renderer.ReactTestRenderer;
    act(() => {
      root = renderer.create(
        <CommunityEventForm mode="create" planKind="hangout" />,
      );
    });
    const titleInput = findByTestId(root, "community-event-title");
    act(() => titleInput.props.onChangeText("Dinner with friends"));
    act(() => {
      findByTestId(root, "community-event-quick-date-tomorrow").props.onPress();
    });

    expect(findByTestId(root, "community-event-title").props.value).toBe(
      "Dinner with friends",
    );
    expect((root.root.findByType(DateTimePicker).props.value as Date).getHours())
      .toBe(19);
    act(() => root.unmount());
  });

  it("shows required Plan and Hangout fields next to their inputs", () => {
    let root!: renderer.ReactTestRenderer;
    act(() => {
      root = renderer.create(
        <CommunityEventForm mode="create" planKind="hangout" />,
      );
    });

    act(() => {
      findByTestId(root, "community-event-submit").props.onPress();
    });
    expect(findByTestId(root, "community-event-title-error").props.children)
      .toBe("tabs.events.hangoutNameRequired");

    act(() => {
      findByTestId(root, "community-event-title").props.onChangeText("Dinner");
    });
    act(() => {
      findByTestId(root, "community-event-submit").props.onPress();
    });
    expect(findByTestId(root, "community-event-location-error").props.children)
      .toBe("tabs.events.planLocationRequired");
    act(() => root.unmount());
  });

  it("fills the time and location search from a quick draft", () => {
    let root!: renderer.ReactTestRenderer;
    act(() => {
      root = renderer.create(
        <CommunityEventForm mode="create" planKind="hangout" />,
      );
    });
    const initialStart = root.root.findByType(DateTimePicker).props.value as Date;
    const ideaInput = findByTestId(root, "local-draft-idea");
    act(() => {
      ideaInput.props.onChangeText(
        "Let's have dinner at Riverside Café tomorrow at 9 pm.",
      );
    });
    act(() => {
      findByTestId(root, "local-draft-apply").props.onPress();
    });

    expect(findByTestId(root, "community-event-title").props.value).toBe("dinner");
    expect(
      findByTestId(root, "live-invite-preview")
        .findAllByType(Text)
        .some((node) =>
          node.props.children === "Let's have dinner at Riverside Café tomorrow at 9 pm.",
        ),
    ).toBe(true);
    expect(
      root.root.findAll(
        (node) => node.props.placeholder === "tabs.events.hangoutDescription",
      ),
    ).toHaveLength(0);
    expect(
      findByTestId(root, "toggle-event-optional-details").props.accessibilityState
        .expanded,
    ).toBe(false);
    expect(
      root.root.find(
        (node) => node.props.accessibilityLabel === "tabs.events.location",
      ).props.value,
    ).toBe("Riverside Café");
    const expectedStart = new Date();
    expectedStart.setDate(expectedStart.getDate() + 1);
    expectedStart.setHours(21, 0, 0, 0);
    expect(
      (root.root.findByType(DateTimePicker).props.value as Date).getTime(),
    ).toBe(expectedStart.getTime());
    expect(
      (root.root.findByType(DateTimePicker).props.value as Date).getTime(),
    ).not.toBe(initialStart.getTime());
    expect(root.root.findAllByProps({ testID: "event-selected-location" })).toHaveLength(0);
    expect(root.root.findAllByProps({ testID: "manual-pin-map-preview" })).toHaveLength(0);
    act(() => root.unmount());
  });

  it("lets users switch between a private Plan and a public Hangout", () => {
    let root!: renderer.ReactTestRenderer;
    act(() => {
      root = renderer.create(<CommunityEventForm mode="create" />);
    });

    expect(findByTestId(root, "create-activity-kind-friends").props.accessibilityState.selected)
      .toBe(true);
    act(() => {
      findByTestId(root, "create-activity-kind-hangout").props.onPress();
    });
    expect(findByTestId(root, "create-activity-kind-hangout").props.accessibilityState.selected)
      .toBe(true);
    act(() => root.unmount());
  });

  it("shows a retry action when the place provider fails", async () => {
    mockEventLocationResults = [];
    mockEventLocationError = true;

    let root!: renderer.ReactTestRenderer;
    act(() => {
      root = renderer.create(
        <CommunityEventForm mode="create" planKind="hangout" />,
      );
    });
    const locationInput = root.root.find(
      (node) => node.props.accessibilityLabel === "tabs.events.location",
    );
    await act(async () => {
      locationInput.props.onChangeText("Bangkok");
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 800));
    });

    expect(
      root.root.findAllByType(Text).some(
        (node) =>
          node.props.children === "tabs.events.placeSearchUnavailable",
      ),
    ).toBe(true);
    await act(async () => {
      root.root.findByProps({ testID: "event-location-search-retry" }).props.onPress();
    });
    expect(mockRefetchEventLocations).toHaveBeenCalledTimes(1);
    act(() => root.unmount());
  }, 15000);

  it("lets users choose and save a labeled map pin when search has no results", async () => {
    mockEventLocationResults = [];
    mockSearchDevicePlaceAddresses.mockResolvedValue([]);
    let root!: renderer.ReactTestRenderer;
    act(() => {
      root = renderer.create(
        <CommunityEventForm mode="create" planKind="hangout" />,
      );
    });

    act(() => {
      root.root.find(
        (node) => node.props.accessibilityLabel === "tabs.events.location",
      ).props.onChangeText("Riverside meetup spot");
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 800));
    });
    expect(findByTestId(root, "event-location-open-pin-picker")).toBeTruthy();

    await act(async () => {
      findByTestId(root, "event-location-open-pin-picker").props.onPress();
      await Promise.resolve();
    });
    const map = findByTestId(root, "location-pin-picker-map-surface");
    act(() => {
      map.props.onRegionChangeComplete({
        latitude: 13.7563,
        longitude: 100.5018,
        latitudeDelta: 0.02,
        longitudeDelta: 0.02,
      });
    });
    act(() => {
      findByTestId(root, "location-pin-label").props.onChangeText("");
    });
    expect(findByTestId(root, "location-pin-confirm").props.disabled).toBe(true);
    act(() => {
      findByTestId(root, "location-pin-label").props.onChangeText(
        "Riverside Canal entrance",
      );
    });
    act(() => {
      findByTestId(root, "community-event-title").props.onChangeText("Meet at the river");
    });
    await act(async () => {
      findByTestId(root, "location-pin-confirm").props.onPress();
      await Promise.resolve();
    });
    expect(findByTestId(root, "event-selected-location")).toBeTruthy();

    expect(findByTestId(root, "manual-pin-map-preview")).toBeTruthy();
    await act(async () => {
      findByTestId(root, "manual-pin-map-preview").props.onPress();
      await Promise.resolve();
    });
    expect(findByTestId(root, "location-pin-label").props.value).toBe(
      "Riverside Canal entrance",
    );
    expect(
      findByTestId(root, "location-pin-picker-map-surface").props.initialRegion,
    ).toMatchObject({ latitude: 13.7563, longitude: 100.5018 });
    expect(
      findByTestId(root, "location-pin-coordinates").findByType(Text).props.children,
    ).toEqual(
      ["13.75630", ", ", "100.50180"],
    );
    act(() => {
      findByTestId(root, "location-pin-picker-map-surface").props.onRegionChangeComplete({
        latitude: 14,
        longitude: 101,
        latitudeDelta: 0.02,
        longitudeDelta: 0.02,
      });
    });
    act(() => {
      findByTestId(root, "location-pin-cancel").props.onPress();
    });
    expect(
      root.root.find(
        (node) => node.props.accessibilityLabel === "tabs.events.location",
      ).props.value,
    ).toBe("Riverside Canal entrance");
    expect(findByTestId(root, "event-location-adjust-pin")).toBeTruthy();
    expect(findByTestId(root, "manual-pin-map-preview")).toBeTruthy();

    act(() => {
      findByTestId(root, "community-event-submit").props.onPress();
    });
    expect(mockCreateCommunityEvent).toHaveBeenCalledWith({
      data: expect.objectContaining({
        location: "Riverside Canal entrance",
        locationPlaceId: "manual-pin:13.756300:100.501800",
        latitude: 13.7563,
        longitude: 100.5018,
        joinApprovalRequired: true,
      }),
    });
    act(() => root.unmount());
  }, 15000);

  it("uses the free device geocoder first and shows its matches", async () => {
    mockSearchDevicePlaceAddresses.mockResolvedValue([
      {
        placeId: "device-geocode:13.750000:100.500000",
        label: "Central Park, Bangkok",
        name: "Central Park",
        latitude: 13.75,
        longitude: 100.5,
      },
    ]);
    let root!: renderer.ReactTestRenderer;
    act(() => {
      root = renderer.create(<CommunityEventForm mode="create" planKind="hangout" />);
    });

    const locationInput = root.root.find(
      (node) => node.props.accessibilityLabel === "tabs.events.location",
    );
    act(() => {
      locationInput.props.onChangeText("Central Park");
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 800));
    });

    expect(mockSearchDevicePlaceAddresses).toHaveBeenCalledWith("Central Park");
    expect(mockLocationSearchEnabled).toBe(false);
    expect(findByTestId(root, "event-location-result-device-geocode:13.750000:100.500000"))
      .toBeTruthy();
    act(() => root.unmount());
  });

  it("falls back to free Photon when the device geocoder has no matches", async () => {
    mockSearchDevicePlaceAddresses.mockResolvedValue([]);
    let root!: renderer.ReactTestRenderer;
    act(() => {
      root = renderer.create(<CommunityEventForm mode="create" planKind="hangout" />);
    });

    const locationInput = root.root.find(
      (node) => node.props.accessibilityLabel === "tabs.events.location",
    );
    await act(async () => {
      locationInput.props.onChangeText("Central Park");
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 800));
    });

    expect(mockSearchDevicePlaceAddresses).toHaveBeenCalledWith("Central Park");
    expect(mockLocationSearchEnabled).toBe(true);
    expect(locationResultTestIds(root)).toContain("event-location-result-near");
    act(() => root.unmount());
  });

  it("waits for available device coordinates, ranks nearby places, and saves the selected place", async () => {
    setPlatformOS("ios");
    mockGetLocationPermission.mockResolvedValue({ granted: true });
    let resolveCurrentPosition!: (position: {
      coords: { latitude: number; longitude: number };
    }) => void;
    mockGetCurrentPosition.mockImplementation(() => new Promise((resolve) => {
      resolveCurrentPosition = resolve;
    }));

    let root!: renderer.ReactTestRenderer;
    act(() => {
      root = renderer.create(<CommunityEventForm mode="create" />);
    });
    const titleInput = root.root.find(
      (node) => node.props.placeholder === "tabs.events.eventName",
    );
    const locationInput = root.root.find(
      (node) => node.props.accessibilityLabel === "tabs.events.location",
    );
    await act(async () => {
      titleInput.props.onChangeText("A nearby gathering");
      locationInput.props.onFocus();
      locationInput.props.onChangeText("City park");
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 800));
    });

    expect(mockGetLocationPermission).toHaveBeenCalledTimes(1);
    expect(mockGetCurrentPosition).toHaveBeenCalledTimes(1);
    expect(locationResultTestIds(root)).toHaveLength(0);
    expect(
      root.root.findAllByType(Text).some(
        (node) => node.props.children === "tabs.events.findingLocation",
      ),
    ).toBe(true);

    await act(async () => {
      resolveCurrentPosition({ coords: { latitude: 13.75, longitude: 100.5 } });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(locationResultTestIds(root)).toEqual([
      "event-location-result-near",
      "event-location-result-middle",
      "event-location-result-far",
    ]);

    await act(async () => {
      root.root.findByProps({ testID: "event-location-result-near" }).props.onPress();
      await new Promise((resolve) => setTimeout(resolve, 800));
    });
    expect(root.root.findAllByProps({ testID: "manual-pin-map-preview" })).toHaveLength(0);
    const shareInviteLinkToggle = root.root.find(
      (node) =>
        node.props.accessibilityRole === "checkbox" &&
        typeof node.props.onPress === "function",
    );
    await act(async () => {
      shareInviteLinkToggle.props.onPress();
    });
    await act(async () => {
      const submit = root.root.findAll(
        (node) =>
          typeof node.props.onPress === "function" &&
          node.props.disabled !== undefined,
      ).at(-1)!;
      submit.props.onPress();
    });
    expect(mockCreateCommunityEvent).toHaveBeenCalledWith({
      data: expect.objectContaining({
        location: "Near place",
        locationPlaceId: "near",
        latitude: 13.751,
        longitude: 100.5,
      }),
    });
    act(() => root.unmount());
  }, 15000);

  it("shows provider-ordered suggestions when location permission is unavailable", async () => {
    setPlatformOS("ios");
    let root!: renderer.ReactTestRenderer;
    act(() => {
      root = renderer.create(<CommunityEventForm mode="create" />);
    });
    const locationInput = root.root.find(
      (node) => node.props.accessibilityLabel === "tabs.events.location",
    );
    await act(async () => {
      locationInput.props.onFocus();
      locationInput.props.onChangeText("City park");
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 800));
    });

    expect(locationResultTestIds(root)).toEqual([
      "event-location-result-far",
      "event-location-result-near",
      "event-location-result-middle",
    ]);
    expect(mockGetCurrentPosition).not.toHaveBeenCalled();
    act(() => root.unmount());
  }, 15000);
});

describe("CommunityEventForm website visibility", () => {
  it("does not ask for a website when creating a Plan or Hangout", () => {
    let planRoot!: renderer.ReactTestRenderer;
    act(() => {
      planRoot = renderer.create(<CommunityEventForm mode="create" />);
    });
    expect(planRoot.root.findAllByProps({ testID: "community-event-website" })).toHaveLength(0);
    act(() => planRoot.unmount());

    let hangoutRoot!: renderer.ReactTestRenderer;
    act(() => {
      hangoutRoot = renderer.create(
        <CommunityEventForm mode="create" planKind="hangout" />,
      );
    });
    expect(hangoutRoot.root.findAllByProps({ testID: "community-event-website" })).toHaveLength(0);
    act(() => hangoutRoot.unmount());
  });

  it("keeps a legacy Plan website hidden and unchanged while editing", async () => {
    const websiteUrl = "https://events.example.com/summer?source=invite";
    let root!: renderer.ReactTestRenderer;
    act(() => {
      root = renderer.create(
        <CommunityEventForm
          mode="edit"
          initial={{
            id: 42,
            title: "Existing event",
            description: null,
            imageUrl: null,
            galleryPhotos: [],
            repeatFrequency: null,
            recurrenceTimeZone: "UTC",
            recurrenceEndDate: null,
            contactPhone: null,
            websiteUrl,
            publicEmail: null,
            startsAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
            endsAt: null,
            location: null,
            locationPlaceId: null,
            latitude: null,
            longitude: null,
            visibility: "invite_only",
            joinApprovalRequired: false,
            verifiedExplorersOnly: false,
            inviteeUids: [],
            inviteLinkEnabled: true,
            invitePasscodeRequired: false,
          }}
        />,
      );
    });

    expect(root.root.findAllByProps({ testID: "community-event-website" })).toHaveLength(0);
    await act(async () => {
      root.root.findAll(
        (node) => typeof node.props.onPress === "function" && node.props.disabled !== undefined,
      ).at(-1)!.props.onPress();
    });

    expect(mockUpdateCommunityEvent).toHaveBeenCalledWith({
      eventId: 42,
      data: expect.objectContaining({ websiteUrl }),
    });
    act(() => root.unmount());
  });

  it("normalizes bare domains, preserves complete URLs, and omits an untouched prefix", () => {
    expect(getInitialCommunityEventWebsiteUrl()).toBe("https://");
    expect(getInitialCommunityEventWebsiteUrl(null)).toBe("https://");
    expect(getInitialCommunityEventWebsiteUrl("https://example.com")).toBe(
      "https://example.com",
    );
    expect(normalizeCommunityEventWebsiteUrl("example.com/path")).toBe(
      "https://example.com/path",
    );
    expect(normalizeCommunityEventWebsiteUrl("https://example.com/path")).toBe(
      "https://example.com/path",
    );
    expect(normalizeCommunityEventWebsiteUrl("https://")).toBeNull();
  });
});

describe("DateTimePicker platform behavior", () => {
  it("requires a selected place before creating a public hangout", async () => {
    let root!: renderer.ReactTestRenderer;
    act(() => {
      root = renderer.create(
        <CommunityEventForm mode="create" planKind="hangout" />,
      );
    });
    expect(findByTestId(root, "date-time-picker-datetime")).toBeTruthy();
    expect(root.root.findByType(DateTimePicker).props.timePickerPresentation).toBe("wheels");
    expect(root.root.findByType(DateTimePicker).props.valueColor).toBe("#111");
    expect(root.root.findByType(DateTimePicker).props.chevronColor).toBe("#666");
    const textLabels = root.root
      .findAllByType(Text)
      .map((node) => node.props.children)
      .filter((child): child is string => typeof child === "string");
    expect(textLabels).toContain("tabs.events.createHangout");
    expect(
      root.root.findAllByProps({ accessibilityLabel: "tabs.events.addHangoutPhoto" }),
    ).toHaveLength(0);
    expect(root.root.findAllByProps({ testID: "button-add-hangout-cover" })).toHaveLength(0);
    expect(textLabels).not.toContain("tabs.events.editEvent");
    expect(textLabels).not.toContain("tabs.events.eventName");
    expect(textLabels).not.toContain("tabs.events.addEventPhoto");
    const titleInput = root.root.find(
      (node) => node.props.placeholder === "tabs.events.hangoutName",
    );
    expect(
      root.root.findAll(
        (node) => node.props.placeholder === "tabs.events.hangoutDescription",
      ),
    ).toHaveLength(0);
    act(() => {
      findByTestId(root, "toggle-event-optional-details").props.onPress();
    });
    expect(root.root.findByProps({ testID: "button-add-hangout-cover" })).toBeTruthy();
    expect(
      root.root.find(
        (node) => node.props.placeholder === "tabs.events.hangoutDescription",
      ),
    ).toBeTruthy();
    act(() => {
      findByTestId(root, "toggle-event-optional-details").props.onPress();
    });
    const locationInput = root.root.find(
      (node) => node.props.accessibilityLabel === "tabs.events.location",
    );
    await act(async () => {
      titleInput.props.onChangeText("Coffee after work");
      locationInput.props.onChangeText("Lumphini Park");
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 500));
    });

    await act(async () => {
      const submit = root.root.findAll(
        (node) => typeof node.props.onPress === "function" && node.props.disabled !== undefined,
      ).at(-1)!;
      submit.props.onPress();
    });

    expect(
      root.root.find((node) =>
        node.props.accessibilityRole === "alert" &&
        node.props.children === "tabs.events.planPlaceSelectionRequired",
      ),
    ).toBeTruthy();
    expect(mockCreateCommunityEvent).not.toHaveBeenCalled();
    act(() => root.unmount());
  }, 15000);

  it("preserves the chosen time when the iOS date wheel changes and saves that value", async () => {
    let root!: renderer.ReactTestRenderer;
    act(() => {
      root = renderer.create(<CommunityEventForm mode="create" />);
    });

    const titleInput = root.root.find(
      (node) => node.props.placeholder === "tabs.events.eventName",
    );
    await act(async () => {
      titleInput.props.onChangeText("A day out");
    });

    await act(async () => {
      findByTestId(root, "date-time-picker-datetime").props.onPress();
    });

    const initial = findByTestId(root, "date-time-picker-date-wheel").props.value as Date;
    const pickedDay = new Date(initial);
    pickedDay.setDate(pickedDay.getDate() + 2);
    await act(async () => {
      findByTestId(root, "date-time-picker-date-wheel")
        .props.onChange({ type: "set" }, pickedDay);
    });

    const dateAfterSelection = findByTestId(root, "date-time-picker-date-wheel").props.value as Date;
    expect(dateAfterSelection.getFullYear()).toBe(pickedDay.getFullYear());
    expect(dateAfterSelection.getMonth()).toBe(pickedDay.getMonth());
    expect(dateAfterSelection.getDate()).toBe(pickedDay.getDate());
    expect(dateAfterSelection.getHours()).toBe(initial.getHours());
    expect(dateAfterSelection.getMinutes()).toBe(initial.getMinutes());

    const pickedTime = new Date(2000, 0, 1, 21, 37, 0, 0);
    await act(async () => {
      findByTestId(root, "date-time-picker-time-wheel")
        .props.onChange({ type: "set" }, pickedTime);
    });
    expect(
      (root.root.findByType(DateTimePicker).props.value as Date).getTime(),
    ).toBe(initial.getTime());
    await act(async () => {
      findByTestId(root, "date-time-picker-wheels-save").props.onPress();
    });

    const expected = new Date(dateAfterSelection);
    expected.setHours(pickedTime.getHours(), pickedTime.getMinutes(), 0, 0);
    expect(
      (root.root.findByType(DateTimePicker).props.value as Date).getTime(),
    ).toBe(expected.getTime());
    const displayedText = findByTestId(root, "date-time-picker-datetime")
      .findAll((node) => typeof node.props.children === "string")
      .map((node) => node.props.children)
      .join(" ");
    expect(displayedText).toContain(expected.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }));
    expect(displayedText).toContain(expected.toLocaleTimeString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
    }));

    const shareInviteLinkToggle = root.root.find(
      (node) =>
        node.props.accessibilityRole === "checkbox" &&
        typeof node.props.onPress === "function",
    );
    await act(async () => {
      shareInviteLinkToggle.props.onPress();
    });

    await act(async () => {
      const submit = root.root.findAll(
        (node) => typeof node.props.onPress === "function" && node.props.disabled !== undefined,
      ).at(-1)!;
      submit.props.onPress();
    });
    expect(mockCreateCommunityEvent).toHaveBeenCalledWith({
      data: expect.objectContaining({ startsAt: expected.toISOString() }),
    });
    act(() => root.unmount());
  });

  it("commits the selected date and time only after saving the wheel picker", async () => {
    const onChange = jest.fn();
    const initial = new Date(2031, 5, 10, 18, 42, 0, 0);
    let root!: renderer.ReactTestRenderer;
    act(() => {
      root = renderer.create(
        <DateTimePicker
          label="Starts"
          mode="datetime"
          onChange={onChange}
          primaryColor="#30a83c"
          timePickerPresentation="wheels"
          value={initial}
        />,
      );
    });

    await act(async () => {
      findByTestId(root, "date-time-picker-datetime").props.onPress();
    });
    const pickedDay = new Date(2031, 5, 14, 0, 0, 0, 0);
    await act(async () => {
      findByTestId(root, "date-time-picker-date-wheel")
        .props.onChange({ type: "set" }, pickedDay);
    });
    const pickedTime = new Date(2031, 0, 1, 9, 25, 0, 0);
    await act(async () => {
      findByTestId(root, "date-time-picker-time-wheel")
        .props.onChange({ type: "set" }, pickedTime);
    });
    expect(onChange).not.toHaveBeenCalled();

    const expected = new Date(2031, 5, 14, 9, 25, 0, 0);
    await act(async () => {
      findByTestId(root, "date-time-picker-wheels-save").props.onPress();
    });
    expect(onChange).toHaveBeenLastCalledWith(expected);
    act(() => root.unmount());
  });

  it("keeps the selected date and dismisses the iOS calendar when tapped outside", async () => {
    const onChange = jest.fn();
    const initial = new Date(2031, 5, 10, 18, 42, 0, 0);
    let root!: renderer.ReactTestRenderer;
    act(() => {
      root = renderer.create(
        <DateTimePicker
          label="Starts"
          mode="datetime"
          onChange={onChange}
          primaryColor="#30a83c"
          value={initial}
        />,
      );
    });

    await act(async () => {
      findByTestId(root, "date-time-picker-datetime").props.onPress();
    });
    const pickedDay = new Date(initial);
    pickedDay.setDate(pickedDay.getDate() + 1);
    await act(async () => {
      findByTestId(root, "date-time-picker-datetime-calendar")
        .props.onChange({ type: "set" }, pickedDay);
    });
    const expected = new Date(initial);
    expected.setDate(expected.getDate() + 1);
    expect(onChange).toHaveBeenLastCalledWith(expected);

    await act(async () => {
      findByTestId(root, "date-time-picker-calendar-backdrop").props.onPress();
    });
    expect(root.root.findAllByProps({ testID: "date-time-picker-datetime-calendar" })).toHaveLength(0);
    expect(findByTestId(root, "date-time-picker-datetime")).toBeTruthy();
    act(() => root.unmount());
  });

  it("keeps Android on its native date-then-time picker flow", async () => {
    setPlatformOS("android");
    const onChange = jest.fn();
    let root!: renderer.ReactTestRenderer;
    const initial = new Date(2031, 5, 10, 18, 42, 0, 0);
    act(() => {
      root = renderer.create(
        <DateTimePicker
          label="Starts"
          mode="datetime"
          onChange={onChange}
          primaryColor="#30a83c"
          value={initial}
        />,
      );
    });

    await act(async () => {
      findByTestId(root, "date-time-picker-datetime").props.onPress();
    });
    expect(DateTimePickerAndroid.open).toHaveBeenCalledWith(
      expect.objectContaining({ mode: "date", value: initial }),
    );

    const pickedDay = new Date(2031, 5, 14, 0, 0, 0, 0);
    const datePickerOptions = (DateTimePickerAndroid.open as jest.Mock).mock.calls[0]![0] as {
      onChange: (event: unknown, date?: Date) => void;
    };
    await act(async () => {
      datePickerOptions.onChange({ type: "set" }, pickedDay);
    });
    expect(DateTimePickerAndroid.open).toHaveBeenLastCalledWith(
      expect.objectContaining({
        mode: "time",
        value: new Date(2031, 5, 14, 18, 42, 0, 0),
      }),
    );

    const timePickerOptions = (DateTimePickerAndroid.open as jest.Mock).mock.calls[1]![0] as {
      onChange: (event: unknown, date?: Date) => void;
    };
    const pickedTime = new Date(2000, 0, 1, 20, 15, 0, 0);
    await act(async () => {
      timePickerOptions.onChange({ type: "set" }, pickedTime);
    });
    const expected = new Date(2031, 5, 14, 20, 15, 0, 0);
    expect(onChange).toHaveBeenCalledWith(expected);
  });

  it("expands the community event time control and saves only when confirmed", async () => {
    const onChange = jest.fn();
    let root!: renderer.ReactTestRenderer;
    const initial = new Date(2031, 5, 10, 18, 42, 0, 0);
    act(() => {
      root = renderer.create(
        <DateTimePicker
          label="Starts"
          mode="datetime"
          onChange={onChange}
          primaryColor="#30a83c"
          timePickerPresentation="dropdown"
          value={initial}
        />,
      );
    });

    const toggle = findByTestId(root, "date-time-picker-time-toggle");
    expect(toggle.props.accessibilityState).toEqual({ expanded: false });
    await act(async () => {
      toggle.props.onPress();
    });
    expect(findByTestId(root, "date-time-picker-time-dropdown")).toBeTruthy();

    await act(async () => {
      findByTestId(root, "date-time-picker-time").props.onChange(
        { type: "set" },
        new Date(2000, 0, 1, 21, 10, 0, 0),
      );
    });
    expect(onChange).not.toHaveBeenCalled();
    await act(async () => {
      findByTestId(root, "date-time-picker-time-save").props.onPress();
    });
    expect(onChange).toHaveBeenCalledWith(
      new Date(2031, 5, 10, 21, 10, 0, 0),
    );
    expect(root.root.findAll((node) =>
      node.props.testID === "date-time-picker-time-dropdown",
    )).toHaveLength(0);
  });

  it("uses the expanded time dropdown with Android's native time picker", async () => {
    setPlatformOS("android");
    const onChange = jest.fn();
    let root!: renderer.ReactTestRenderer;
    const initial = new Date(2031, 5, 10, 18, 42, 0, 0);
    const renderPicker = (value: Date) => (
      <DateTimePicker
        label="Starts"
        mode="datetime"
        onChange={onChange}
        primaryColor="#30a83c"
        timePickerPresentation="dropdown"
        value={value}
      />
    );
    act(() => {
      root = renderer.create(renderPicker(initial));
    });

    await act(async () => {
      findByTestId(root, "date-time-picker-datetime").props.onPress();
    });
    expect(DateTimePickerAndroid.open).toHaveBeenLastCalledWith(
      expect.objectContaining({ mode: "date", value: initial }),
    );

    const pickedDay = new Date(2031, 5, 14, 0, 0, 0, 0);
    const datePickerOptions = (DateTimePickerAndroid.open as jest.Mock).mock.calls[0]![0] as {
      onChange: (event: unknown, date?: Date) => void;
    };
    await act(async () => {
      datePickerOptions.onChange({ type: "set" }, pickedDay);
    });
    const pickedDayWithCurrentTime = new Date(2031, 5, 14, 18, 42, 0, 0);
    expect(onChange).toHaveBeenCalledWith(pickedDayWithCurrentTime);
    await act(async () => {
      root.update(renderPicker(pickedDayWithCurrentTime));
    });

    await act(async () => {
      findByTestId(root, "date-time-picker-time-toggle").props.onPress();
    });
    await act(async () => {
      findByTestId(root, "date-time-picker-time-open").props.onPress();
    });
    expect(DateTimePickerAndroid.open).toHaveBeenLastCalledWith(
      expect.objectContaining({
        mode: "time",
        value: pickedDayWithCurrentTime,
      }),
    );

    const timePickerOptions = (DateTimePickerAndroid.open as jest.Mock).mock.calls[1]![0] as {
      onChange: (event: unknown, date?: Date) => void;
    };
    await act(async () => {
      timePickerOptions.onChange({ type: "set" }, new Date(2000, 0, 1, 20, 15, 0, 0));
    });
    expect(onChange).toHaveBeenLastCalledWith(new Date(2031, 5, 14, 20, 15, 0, 0));
  });

  it("edits Hangout time without stacking an iOS modal", async () => {
    const onChange = jest.fn();
    let root!: renderer.ReactTestRenderer;
    const initial = new Date(2031, 5, 10, 18, 42, 0, 0);
    act(() => {
      root = renderer.create(
        <DateTimePicker
          label="Starts"
          mode="datetime"
          onChange={onChange}
          primaryColor="#30a83c"
          timePickerPresentation="inline"
          value={initial}
        />,
      );
    });
    await act(async () => {
      findByTestId(root, "date-time-picker-datetime").props.onPress();
    });
    await act(async () => {
      findByTestId(root, "date-time-picker-edit-time").props.onPress();
    });
    expect(findByTestId(root, "date-time-picker-time-editor")).toBeTruthy();
    expect(root.root.findAllByProps({ testID: "date-time-picker-time-modal" })).toHaveLength(0);
    await act(async () => {
      findByTestId(root, "date-time-picker-time").props.onChange(
        { type: "set" },
        new Date(2000, 0, 1, 21, 10, 0, 0),
      );
    });
    await act(async () => {
      findByTestId(root, "date-time-picker-time-save").props.onPress();
    });
    const expected = new Date(initial);
    expected.setHours(21, 10, 0, 0);
    expect(onChange).toHaveBeenLastCalledWith(expected);
    act(() => root.unmount());
  });

  it("discards an unconfirmed iOS time and closes the time sheet on cancel", async () => {
    const onChange = jest.fn();
    let root!: renderer.ReactTestRenderer;
    const initial = new Date(2031, 5, 10, 18, 42, 0, 0);
    act(() => {
      root = renderer.create(
        <DateTimePicker
          label="Starts"
          mode="datetime"
          onChange={onChange}
          primaryColor="#30a83c"
          value={initial}
        />,
      );
    });
    await act(async () => {
      findByTestId(root, "date-time-picker-datetime").props.onPress();
    });
    await act(async () => {
      findByTestId(root, "date-time-picker-edit-time").props.onPress();
    });
    expect(root.root.findByProps({ testID: "date-time-picker-time-modal" }).props.visible).toBe(true);
    expect(root.root.findAllByProps({ testID: "date-time-picker-time-editor" })).toHaveLength(0);
    await act(async () => {
      findByTestId(root, "date-time-picker-time").props.onChange(
        { type: "set" },
        new Date(2000, 0, 1, 21, 10, 0, 0),
      );
    });
    await act(async () => {
      findByTestId(root, "date-time-picker-time-cancel").props.onPress();
    });
    expect(onChange).not.toHaveBeenCalled();
    expect(findByTestId(root, "date-time-picker-edit-time")).toBeTruthy();
    expect(root.root.findAll((node) => node.props.testID === "date-time-picker-time").length).toBe(0);
    act(() => root.unmount());
  });

  it("keeps venue event creation and editing in the app", () => {
    let createRoot!: renderer.ReactTestRenderer;
    act(() => {
      createRoot = renderer.create(<NewVenueEventScreen />);
    });
    expect(findByTestId(createRoot, "venue-event-title")).toBeTruthy();
    expect(createRoot.root.findAllByProps({ testID: "open-venue-manager" })).toHaveLength(0);
    act(() => createRoot.unmount());

    mockLocalSearchParams = { id: "84" };
    let editRoot!: renderer.ReactTestRenderer;
    act(() => {
      editRoot = renderer.create(<EditVenueEventScreen />);
    });
    expect(
      editRoot.root.findAll((node) =>
        node.type === Text &&
        node.props.children === "This event isn't available for the selected venue.",
      ),
    ).toHaveLength(1);
    expect(editRoot.root.findAllByProps({ testID: "open-venue-manager" })).toHaveLength(0);
    act(() => editRoot.unmount());
  });

  it("keeps RSVP access and ignores old edit links in the mobile event list", async () => {
    mockLocalSearchParams = { editEventId: "84" };
    mockOwnerEvents = [{
        id: 84,
        ownerUid: "event-owner",
        title: "Owner event",
        startsAt: "2032-03-10T18:00:00.000Z",
        endsAt: null,
        description: null,
        imageUrl: null,
        contactPhone: null,
        websiteUrl: null,
        publicEmail: null,
        capacityLimit: null,
        isPublished: true,
        visibility: "public",
        inviteLinkEnabled: false,
        invitePasscodeRequired: false,
        rsvpCount: 3,
      }];

    let root!: renderer.ReactTestRenderer;
    await act(async () => {
      root = renderer.create(<VenueOwnerEventsScreen />);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(mockRouterPush).not.toHaveBeenCalled();
    expect(findByTestId(root, "venue-owner-event-rsvps-84")).toBeTruthy();
    expect(root.root.findAllByProps({ testID: "venue-owner-event-edit-84" })).toHaveLength(0);
    expect(root.root.findAllByProps({ testID: "venue-owner-event-delete-84" })).toHaveLength(0);

    await act(async () => {
      findByTestId(root, "venue-owner-event-rsvps-84").props.onPress();
    });
    expect(mockRouterPush).toHaveBeenCalledWith(expect.objectContaining({
      pathname: "/event-attendees/[eventType]/[id]",
      params: expect.objectContaining({ eventType: "venue", id: "84" }),
    }));
    act(() => root.unmount());
  }, 20_000);
});

async function selectDateTime(
  root: renderer.ReactTestRenderer,
  index: number,
  dayOffset: number,
  hours: number,
  minutes: number,
): Promise<Date> {
  const row = root.root.findAll((node) =>
    node.props.testID === "date-time-picker-datetime" &&
    typeof node.props.onPress === "function",
  )[index]!;
  await act(async () => {
    row.props.onPress();
  });
  const calendar = root.root.findAll((node) =>
    node.props.testID === "date-time-picker-datetime-calendar" &&
    typeof node.props.onChange === "function",
  )[0]!;
  const start = calendar.props.value as Date;
  const pickedDay = new Date(start);
  pickedDay.setDate(pickedDay.getDate() + dayOffset);
  await act(async () => {
    calendar.props.onChange({ type: "set" }, pickedDay);
  });
  const pickedTime = new Date(2000, 0, 1, hours, minutes, 0, 0);
  await act(async () => {
    findByTestId(root, "date-time-picker-edit-time").props.onPress();
  });
  const timePicker = root.root.findAll((node) =>
    node.props.testID === "date-time-picker-time" &&
    typeof node.props.onChange === "function",
  )[0]!;
  await act(async () => {
    timePicker.props.onChange({ type: "set" }, pickedTime);
  });
  await act(async () => {
    findByTestId(root, "date-time-picker-time-save").props.onPress();
  });
  const expected = new Date(pickedDay);
  expected.setHours(hours, minutes, 0, 0);
  return expected;
}

function expectDateTimeDisplayed(root: renderer.ReactTestRenderer, date: Date) {
  const rows = root.root.findAll((node) =>
    node.props.testID === "date-time-picker-datetime" &&
    typeof node.props.onPress === "function",
  );
  const value = rows.map((row) => row.findAll((node) => typeof node.props.children === "string")
    .map((node) => node.props.children).join(" ")).join(" | ");
  expect(value).toContain(date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }));
  expect(value).toContain(date.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  }));
}

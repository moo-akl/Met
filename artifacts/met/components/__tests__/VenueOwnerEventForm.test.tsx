import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

import { getActivityDatePreset } from "@/lib/activityDatePresets";

const mockCreateEvent = jest.fn();
const mockUpdateEvent = jest.fn();
const mockStartImageUpload = jest.fn();
const mockPrepareEventImage = jest.fn();
const mockLaunchImageLibrary = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();
const mockInvalidateQueries = jest.fn().mockResolvedValue(undefined);
let mockDateTimePickerProps: { label: string; value: Date }[] = [];
let mockRouteParams: { id?: string } = {};
let mockEventResponse: { event?: Record<string, unknown> } = {};

jest.mock("@workspace/api-client-react", () => ({
  getGetVenueOwnerMeEventQueryKey: (id: number) => ["venue-event", id],
  getGetVenueOwnerMeEventsQueryKey: () => ["venue-owner-events"],
  getGetVenueOwnerMeGuestsQueryKey: (params: unknown) => [
    "venue-owner-guests",
    params,
  ],
  useGetVenueOwnerMeEvent: () => ({
    data: mockEventResponse,
    isLoading: false,
    isError: false,
    refetch: jest.fn(),
  }),
  useGetVenueOwnerMeGuests: () => ({
    data: { guests: [] },
    isLoading: false,
    isError: false,
  }),
  useCreateVenueOwnerMeEvent: () => ({
    mutateAsync: mockCreateEvent,
    isPending: false,
  }),
  useUpdateVenueOwnerMeEvent: () => ({
    mutateAsync: mockUpdateEvent,
    isPending: false,
  }),
}));

jest.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: mockInvalidateQueries }),
}));

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockRouteParams,
  useRouter: () => ({ replace: mockReplace, back: mockBack }),
}));

jest.mock("@expo/vector-icons", () => ({
  Feather: () => null,
}));

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
}));

jest.mock("@/contexts/AppContext", () => ({
  useApp: () => ({ authedUid: "venue-owner-uid" }),
}));

jest.mock("@/contexts/ThemeContext", () => ({
  useTheme: () => ({ isDark: false }),
}));

jest.mock("@/lib/i18n", () => ({
  useT: () => ({ lang: "en", t: (key: string) => key }),
}));

jest.mock("@/hooks/useColors", () => ({
  useColors: () => ({
    background: "#fbfcf8",
    card: "#ffffff",
    text: "#19351f",
    foreground: "#19351f",
    muted: "#f3f4f6",
    mutedForeground: "#68776c",
    border: "#e2eae0",
    input: "#ffffff",
    primary: "#3dcc44",
    primaryForeground: "#19351f",
    primarySoft: "#e8f5e5",
    secondaryForeground: "#276238",
    destructive: "#ef4444",
  }),
}));

jest.mock("@/hooks/useVenueOwner", () => ({
  useVenueOwner: () => ({
    profile: { isApproved: true, placeId: "place-1" },
    isLoading: false,
    error: null,
    branchError: null,
    activeBusinessId: 1,
  }),
}));

jest.mock("@/lib/api/client", () => ({
  startVenueEventImageUpload: (...args: unknown[]) => mockStartImageUpload(...args),
  api: { uploadVenueEventImage: jest.fn() },
  getActiveVenueBusinessHeaders: () => ({ "X-Met-Venue-Business-Id": "1" }),
}));

jest.mock("@/lib/venueEventImage", () => ({
  prepareVenueEventImage: (...args: unknown[]) => mockPrepareEventImage(...args),
}));

jest.mock("@/components/VenueOwnerHeader", () => ({
  VenueOwnerHeader: ({ title }: { title: string }) => {
    const { Text } = require("react-native");
    return <Text>{title}</Text>;
  },
}));

jest.mock("@/components/DateTimePicker", () => ({
  DateTimePicker: (props: { label: string; value: Date }) => {
    const { Text } = require("react-native");
    const existingIndex = mockDateTimePickerProps.findIndex(
      (entry) => entry.label === props.label,
    );
    if (existingIndex >= 0) mockDateTimePickerProps[existingIndex] = props;
    else mockDateTimePickerProps.push(props);
    return <Text>{props.label}</Text>;
  },
}));

jest.mock("@/components/KeyboardAwareScrollViewCompat", () => ({
  KeyboardAwareScrollViewCompat: ({ children }: { children: React.ReactNode }) => {
    const { ScrollView } = require("react-native");
    return <ScrollView>{children}</ScrollView>;
  },
}));

jest.mock("expo-image-picker", () => ({
  MediaTypeOptions: { Images: "images" },
  launchImageLibraryAsync: (...args: unknown[]) => mockLaunchImageLibrary(...args),
}));

describe("VenueOwnerEventForm", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStartImageUpload.mockReset();
    mockPrepareEventImage.mockReset();
    mockLaunchImageLibrary.mockReset();
    mockRouteParams = {};
    mockEventResponse = {};
    mockDateTimePickerProps = [];
    mockCreateEvent.mockResolvedValue({ event: { id: 42 } });
    mockUpdateEvent.mockResolvedValue({ event: { id: 42 } });
  });

  it("shows the required event name beside its input", async () => {
    const screen = await render(<VenueOwnerEventForm mode="create" />);
    await fireEvent.press(screen.getByTestId("venue-event-save"));
    expect(screen.getByTestId("venue-event-title-error").props.children).toBe(
      "Add an event name.",
    );
  });

  it("lets venue owners schedule with a quick date", async () => {
    const screen = await render(<VenueOwnerEventForm mode="create" />);
    const expected = getActivityDatePreset("weekend");

    await fireEvent.press(screen.getByTestId("venue-event-quick-date-weekend"));

    await waitFor(() => {
      const nextStart = mockDateTimePickerProps.find(
        (props) => props.label === "Starts",
      )?.value;
      expect(nextStart).toBeInstanceOf(Date);
      expect(nextStart?.toDateString()).toBe(expected.toDateString());
      expect(nextStart?.getHours()).toBe(expected.getHours());
      expect(nextStart?.getMinutes()).toBe(expected.getMinutes());
    });
  });

  it("creates a venue event with its visibility and reminder settings", async () => {
    const screen = await render(<VenueOwnerEventForm mode="create" />);
    expect(screen.queryByTestId("venue-event-description")).toBeNull();
    await fireEvent.press(screen.getByTestId("venue-event-toggle-optional-details"));
    expect(screen.getByLabelText("Public event website").props.value).toBe("https://");
    await fireEvent.changeText(
      screen.getByTestId("venue-event-title"),
      "Friday opening",
    );
    await fireEvent.changeText(
      screen.getByLabelText("Public event website"),
      "met-app.org/events",
    );
    const welcomeNoteInput = screen.getByTestId("venue-event-welcome-note");
    await fireEvent.changeText(welcomeNoteInput, "Welcome to the opening night!");
    await fireEvent.press(
      screen.getByTestId("venue-event-welcome-note-customize"),
    );
    expect(screen.getByText("Welcome to the opening night!")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("venue-event-welcome-note-clear"));
    expect(welcomeNoteInput.props.value).toBe("");
    await fireEvent.changeText(welcomeNoteInput, "Welcome to the opening night!");
    await fireEvent.press(
      screen.getByTestId("venue-event-welcome-note-font-handwritten"),
    );
    await fireEvent.press(
      screen.getByTestId("venue-event-welcome-note-color-forest"),
    );
    await fireEvent.press(
      screen.getByTestId("venue-event-welcome-note-card-garden"),
    );
    await fireEvent.press(screen.getByTestId("venue-event-save"));

    await waitFor(() => {
      expect(mockCreateEvent).toHaveBeenCalledWith({
        data: expect.objectContaining({
          title: "Friday opening",
          visibility: "public",
          isPublished: true,
          reminderOffsetsHours: [24, 2],
          websiteUrl: "https://met-app.org/events",
          welcomeNote: "Welcome to the opening night!",
          welcomeNoteStyle: {
            font: "handwritten",
            color: "forest",
            card: "garden",
          },
        }),
      });
    });
    expect(mockReplace).toHaveBeenCalledWith("/venue-owner/events");
  });

  it("applies a local idea draft and keeps the description editable before saving", async () => {
    const screen = await render(<VenueOwnerEventForm mode="create" />);
    await fireEvent.changeText(
      screen.getByTestId("local-draft-idea"),
      "Let's have dinner at Riverside Café tomorrow.",
    );
    await fireEvent.press(screen.getByTestId("local-draft-apply"));

    expect(screen.getByTestId("venue-event-title").props.value).toBe("dinner");
    expect(screen.queryByTestId("venue-event-description")).toBeNull();
    await fireEvent.press(
      screen.getByTestId("venue-event-toggle-optional-details"),
    );
    expect(screen.getByTestId("venue-event-description").props.value).toBe(
      "Let's have dinner at Riverside Café tomorrow.",
    );
    expect(screen.getByTestId("local-draft-status")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("venue-event-save"));

    await waitFor(() => {
      expect(mockCreateEvent).toHaveBeenCalledWith({
        data: expect.objectContaining({
          title: "dinner",
          description: "Let's have dinner at Riverside Café tomorrow.",
        }),
      });
    });
  });

  it("edits an existing venue event in the app", async () => {
    const startsAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    mockRouteParams = { id: "42" };
    mockEventResponse = {
      event: {
        id: 42,
        title: "Existing event",
        description: null,
        imageUrl: null,
        galleryPhotos: [],
        contactPhone: null,
        websiteUrl: "https://met-app.org/events",
        publicEmail: null,
        startsAt,
        endsAt: null,
        capacityLimit: null,
        reminderOffsetsHours: [24, 2],
        isPublished: false,
        visibility: "public",
        welcomeNoteStyle: null,
      },
    };

    const screen = await render(<VenueOwnerEventForm mode="edit" />);
    expect(screen.getByDisplayValue("Existing event")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("venue-event-save"));

    await waitFor(() => {
      expect(mockUpdateEvent).toHaveBeenCalledWith({
        eventId: 42,
        data: expect.objectContaining({
          title: "Existing event",
          isPublished: false,
          startsAt,
          websiteUrl: "https://met-app.org/events",
          welcomeNoteStyle: {
            font: "classic",
            color: "ink",
            card: "paper",
          },
        }),
      });
    });
    expect(mockReplace).toHaveBeenCalledWith("/venue-owner/events");
  });

  it("shows the selected local photo while its background upload is in progress", async () => {
    const cancel = jest.fn();
    mockLaunchImageLibrary.mockResolvedValue({
      canceled: false,
      assets: [{ uri: "file:///local-photo.jpg", width: 2400, height: 1600 }],
    });
    mockPrepareEventImage.mockResolvedValue({
      uri: "file:///prepared-photo.jpg",
      size: 500_000,
      contentType: "image/jpeg",
    });
    mockStartImageUpload.mockReturnValue({
      promise: new Promise(() => {}),
      cancel,
    });

    const screen = await render(<VenueOwnerEventForm mode="create" />);
    await fireEvent.press(screen.getByTestId("venue-event-toggle-optional-details"));
    await fireEvent.press(screen.getByTestId("venue-event-add-photos"));

    await waitFor(() => expect(mockStartImageUpload).toHaveBeenCalledTimes(1));
    expect(
      screen.getByTestId("venue-event-photo-image-0").props.source.uri,
    ).toBe("file:///local-photo.jpg");
    expect(screen.getByTestId("venue-event-photo-0-progress")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("venue-event-save"));
    expect(mockCreateEvent).not.toHaveBeenCalled();
    expect(mockPrepareEventImage).toHaveBeenCalledWith(
      "file:///local-photo.jpg",
      2400,
    );

    const progressCallback = mockStartImageUpload.mock.calls[0]?.[2] as (
      sentBytes: number,
      totalBytes: number,
    ) => void;
    await act(async () => {
      progressCallback(500, 1000);
    });
    await waitFor(() =>
      expect(
        screen.getByTestId("venue-event-photo-0-progress").props
          .accessibilityLabel,
      ).toBe("Uploading photo 50%"),
    );
  });
});

import VenueOwnerEventForm from "../VenueOwnerEventForm";

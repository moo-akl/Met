import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { Animated } from "react-native";

jest.mock("@expo/vector-icons", () => {
  const { View } = require("react-native");
  return { Feather: () => <View /> };
});

jest.mock("@react-native-community/datetimepicker", () => () => null);
jest.mock("expo-image", () => {
  const { View } = require("react-native");
  return { Image: View };
});
jest.mock("react-native-svg", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    __esModule: true,
    default: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
    Circle: View,
    Path: View,
  };
});
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock("@/components/KeyboardAwareScrollViewCompat", () => {
  const { ScrollView } = require("react-native");
  return { KeyboardAwareScrollViewCompat: ScrollView };
});
jest.mock("@/hooks/useColors", () => ({
  useColors: () => ({
    background: "#fff",
    card: "#fff",
    border: "#ddd",
    foreground: "#111",
    input: "#f8f8f8",
    muted: "#eee",
    mutedForeground: "#666",
    primary: "#16844a",
    primaryForeground: "#fff",
    primarySoft: "#e7f5e9",
    secondary: "#eee",
    brandPanel: "#f2efe5",
    destructive: "#c00",
  }),
}));
jest.mock("@/contexts/ThemeContext", () => ({
  useTheme: () => ({ isDark: false }),
}));
jest.mock("@/lib/i18n", () => ({
  useT: () => ({ t: (key: string) => key }),
}));

import DatingProfileSetup from "../DatingProfileSetup";

beforeEach(() => {
  jest.spyOn(Animated, "loop").mockReturnValue({
    start: jest.fn(),
    stop: jest.fn(),
  } as never);
});

afterEach(() => {
  jest.restoreAllMocks();
});

const profile = {
  hasProfile: true,
  isActive: true,
  birthDate: "1995-01-01T12:00:00.000Z",
  age: 30,
  gender: "woman" as const,
  interestedIn: ["man" as import("@workspace/api-client-react").DatingGender],
  minAge: 18,
  maxAge: 35,
  maxDistanceKm: 25,
  bio: null,
  prompts: [],
  photos: [],
  photoLimit: 3,
  tier: "free" as const,
  likesUsed: 0,
  likesLimit: 15,
  likesRemaining: 15,
  likesResetAt: null,
  passRewindsRemaining: 0,
  spotlightAvailableAt: null,
  spotlightExpiresAt: null,
};

describe("DatingProfileSetup", () => {
  it("uses shared profile details and links editing back to Profile", async () => {
    const onEditProfile = jest.fn();
    const view = await render(
      <DatingProfileSetup
        initialProfile={profile}
        photos={[]}
        photoLimit={3}
        isSubmitting={false}
        isPhotoBusy={false}
        onSubmit={jest.fn(async () => undefined)}
        onAddPhoto={jest.fn(async () => undefined)}
        onRemovePhoto={jest.fn(async () => undefined)}
        profileInfo={{ bio: "A few words about me", interests: ["Music", "Coffee"] }}
        onEditProfile={onEditProfile}
      />,
    );

    expect(view.getByTestId("dating-shared-profile-bio").props.children).toBe(
      "A few words about me",
    );
    expect(view.getByText("Music")).toBeTruthy();
    expect(view.getByText("Coffee")).toBeTruthy();
    expect(view.queryByTestId("dating-bio-input")).toBeNull();
    await fireEvent.press(view.getByTestId("dating-edit-main-profile"));
    expect(onEditProfile).toHaveBeenCalledTimes(1);
  });

  it("limits gender choices and keeps each expanded answer beneath its prompt", async () => {
    const view = await render(
      <DatingProfileSetup
        initialProfile={profile}
        photos={[]}
        photoLimit={3}
        isSubmitting={false}
        isPhotoBusy={false}
        onSubmit={jest.fn(async () => undefined)}
        onAddPhoto={jest.fn(async () => undefined)}
        onRemovePhoto={jest.fn(async () => undefined)}
      />,
    );

    expect(view.getByTestId("dating-gender-woman")).toBeTruthy();
    expect(view.getByTestId("dating-gender-man")).toBeTruthy();
    expect(view.getByTestId("dating-gender-nonbinary")).toBeTruthy();
    expect(view.queryByTestId("dating-gender-another")).toBeNull();

    await fireEvent.press(view.getByTestId("dating-wizard-next"));
    await waitFor(() =>
      expect(view.getByText("Who might feel like home?")).toBeTruthy(),
    );
    await fireEvent.press(view.getByTestId("dating-wizard-next"));

    await waitFor(() =>
      expect(
        view.getByTestId("dating-prompt-select-lookingFor"),
      ).toBeTruthy(),
    );
    await fireEvent.press(view.getByTestId("dating-prompt-select-lookingFor"));
    await fireEvent.press(view.getByTestId("dating-prompt-select-aboutMe"));

    expect(view.getByTestId("dating-prompt-answer-lookingFor")).toBeTruthy();
    expect(view.getByTestId("dating-prompt-answer-aboutMe")).toBeTruthy();

    await fireEvent.press(view.getByTestId("dating-prompt-select-lookingFor"));
    expect(view.queryByTestId("dating-prompt-answer-lookingFor")).toBeNull();
    expect(view.getByTestId("dating-prompt-answer-aboutMe")).toBeTruthy();
  });

  it("changes the age range by scrolling the wheel instead of tapping increment buttons", async () => {
    const view = await render(
      <DatingProfileSetup
        initialProfile={profile}
        photos={[]}
        photoLimit={3}
        isSubmitting={false}
        isPhotoBusy={false}
        onSubmit={jest.fn(async () => undefined)}
        onAddPhoto={jest.fn(async () => undefined)}
        onRemovePhoto={jest.fn(async () => undefined)}
      />,
    );
    await fireEvent.press(view.getByTestId("dating-wizard-next"));
    await waitFor(() => expect(view.getByTestId("dating-age-min-wheel")).toBeTruthy());

    const minAgeWheel = view.getByTestId("dating-age-min-wheel");
    await act(async () => {
      minAgeWheel.props.onMomentumScrollEnd({
        nativeEvent: { contentOffset: { y: 2 * 36 } },
      });
    });

    await waitFor(() => expect(view.getByText("20–35")).toBeTruthy());
    expect(view.queryByTestId("dating-age-increase-from")).toBeNull();
  });

  it("keeps the saved distance selected and submits a newly chosen radius", async () => {
    const onSubmit = jest.fn(async () => undefined);
    const view = await render(
      <DatingProfileSetup
        initialProfile={profile}
        photos={[]}
        photoLimit={3}
        isSubmitting={false}
        isPhotoBusy={false}
        onSubmit={onSubmit}
        onAddPhoto={jest.fn(async () => undefined)}
        onRemovePhoto={jest.fn(async () => undefined)}
        preferencesOnly
      />,
    );

    expect(
      view.getByTestId("dating-distance-option-25").props.accessibilityState
        .selected,
    ).toBe(true);
    await fireEvent.press(view.getByTestId("dating-distance-option-100"));
    await fireEvent.press(view.getByTestId("dating-wizard-next"));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ maxDistanceKm: 100 }),
      );
    });
  });
});

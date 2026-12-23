import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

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
jest.mock("@/lib/i18n", () => ({
  useT: () => ({ t: (key: string) => key }),
}));

import DatingProfileSetup from "../DatingProfileSetup";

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
  it("preserves unsaved answers when profile data refreshes without field changes", async () => {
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

    const bio = view.getByTestId("dating-bio-input");
    await fireEvent.changeText(bio, "A few words about me");
    view.rerender(
      <DatingProfileSetup
        initialProfile={{ ...profile }}
        photos={[]}
        photoLimit={3}
        isSubmitting={false}
        isPhotoBusy={false}
        onSubmit={jest.fn(async () => undefined)}
        onAddPhoto={jest.fn(async () => undefined)}
        onRemovePhoto={jest.fn(async () => undefined)}
      />,
    );

    expect(view.getByTestId("dating-bio-input").props.value).toBe(
      "A few words about me",
    );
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
});

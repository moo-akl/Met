import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

var mockSubmitSelfie: jest.Mock;

jest.mock("react-native/Libraries/Modal/Modal", () => {
  const React = require("react");
  return {
    __esModule: true,
    default: ({
      visible,
      children,
    }: {
      visible: boolean;
      children: React.ReactNode;
    }) =>
      visible
        ? React.createElement("View", { testID: "verification-modal" }, children)
        : null,
  };
});

jest.mock("@workspace/api-client-react", () => ({
  getGetDatingPhotoVerificationQueryKey: () => ["dating-photo-verification"],
  useCancelDatingPhotoVerification: () => ({
    mutateAsync: jest.fn(),
    isPending: false,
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
  useSubmitDatingPhotoVerification: () => ({
    mutateAsync: mockSubmitSelfie,
    isPending: false,
  }),
}));

jest.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({
    invalidateQueries: jest.fn().mockResolvedValue(undefined),
  }),
}));

jest.mock("@expo/vector-icons", () => ({
  Feather: () => null,
}));

jest.mock("@/lib/i18n", () => ({
  useT: () => ({ t: (key: string) => key }),
}));

jest.mock("expo-image-picker", () => ({
  launchImageLibraryAsync: jest.fn(),
}));

jest.mock("expo-image-manipulator", () => ({
  SaveFormat: { JPEG: "jpeg" },
  manipulateAsync: jest.fn().mockResolvedValue({
    uri: "file://compressed-selfie.jpg",
    base64: "aGVsbG8=".repeat(20),
  }),
}));

jest.mock("expo-file-system/legacy", () => ({
  deleteAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("../DatingVerificationCameraModal", () => {
  const React = require("react");
  const { Pressable, View } = require("react-native");
  return {
    DatingVerificationCameraModal: ({
      visible,
      frame,
      onCapture,
    }: {
      visible: boolean;
      frame: string;
      onCapture: (uri: string) => Promise<void>;
    }) =>
      visible
        ? React.createElement(
            View,
            { testID: `verification-camera-frame-${frame}` },
            React.createElement(Pressable, {
              testID: "verification-camera-shutter",
              onPress: () => void onCapture("file://captured-selfie.jpg"),
            }),
          )
        : null,
  };
});

import { DatingPhotoVerificationCard } from "../DatingPhotoVerificationCard";

const colors = {
  background: "#FFFFFF",
  border: "#DDE5DF",
  card: "#FFFFFF",
  destructive: "#B42318",
  foreground: "#18201C",
  muted: "#F3F5F3",
  mutedForeground: "#68746D",
  primary: "#16834A",
  primaryForeground: "#FFFFFF",
} as unknown as React.ComponentProps<
  typeof DatingPhotoVerificationCard
>["colors"];

describe("DatingPhotoVerificationCard", () => {
  beforeEach(() => {
    mockSubmitSelfie = jest.fn().mockResolvedValue({
      status: "pending",
      canSubmit: false,
      canCancel: true,
      submittedAt: new Date().toISOString(),
      decidedAt: null,
      reason: null,
    });
    jest.clearAllMocks();
  });

  it("requires explicit consent before enabling selfie capture", async () => {
    const screen = await render(
      <DatingPhotoVerificationCard colors={colors} enabled />,
    );

    await fireEvent.press(
      screen.getByTestId("dating-photo-verification-start"),
    );
    expect(screen.getByText("dating.photoVerificationConsent")).toBeTruthy();

    const capture = screen.getByTestId("dating-photo-verification-capture");
    expect(capture.props.accessibilityState?.disabled).toBe(true);

    await fireEvent.press(
      screen.getByTestId("dating-photo-verification-consent"),
    );
    expect(
      screen.getByTestId("dating-photo-verification-consent").props
        .accessibilityState,
    ).toEqual({ checked: true });
    expect(
      screen.getByTestId("dating-photo-verification-capture").props
        .accessibilityState?.disabled,
    ).toBe(false);

    await fireEvent.press(
      screen.getByTestId("dating-photo-verification-consent"),
    );
    expect(
      screen.getByTestId("dating-photo-verification-capture").props
        .accessibilityState?.disabled,
    ).toBe(true);
  });

  it("opens a face guide and submits a captured selfie", async () => {
    const screen = await render(
      <DatingPhotoVerificationCard colors={colors} enabled />,
    );
    await fireEvent.press(
      screen.getByTestId("dating-photo-verification-start"),
    );
    await fireEvent.press(
      screen.getByTestId("dating-photo-verification-consent"),
    );
    await fireEvent.press(
      screen.getByTestId("dating-photo-verification-capture"),
    );

    await waitFor(() =>
      expect(
        screen.getByTestId("verification-camera-frame-face"),
      ).toBeTruthy(),
    );
    await fireEvent.press(screen.getByTestId("verification-camera-shutter"));

    await waitFor(() =>
      expect(mockSubmitSelfie).toHaveBeenCalledWith({
        data: {
          base64: "aGVsbG8=".repeat(20),
          consent: true,
        },
      }),
    );
  });
});

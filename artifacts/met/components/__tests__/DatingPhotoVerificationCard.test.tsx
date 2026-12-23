import React from "react";
import { fireEvent, render } from "@testing-library/react-native";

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
    mutateAsync: jest.fn(),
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
  CameraType: { front: "front" },
  MediaTypeOptions: { Images: "Images" },
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
}));

jest.mock("expo-image-manipulator", () => ({
  SaveFormat: { JPEG: "jpeg" },
  manipulateAsync: jest.fn(),
}));

jest.mock("expo-file-system/legacy", () => ({
  deleteAsync: jest.fn(),
}));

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
});

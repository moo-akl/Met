import React from "react";
import { render } from "@testing-library/react-native";

var mockCameraPermission: {
  granted: boolean;
  canAskAgain: boolean;
  expires: "never";
  status: "granted" | "denied";
};
var mockRequestCameraPermission: jest.Mock;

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
        ? React.createElement("View", { testID: "camera-modal" }, children)
        : null,
  };
});

jest.mock("expo-camera", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    CameraView: React.forwardRef(
      (
        props: { facing?: string },
        _ref: React.Ref<unknown>,
      ) =>
        React.createElement(View, {
          testID: "live-camera-preview",
          accessibilityLabel: props.facing,
        }),
    ),
    useCameraPermissions: () => [
      mockCameraPermission,
      mockRequestCameraPermission,
    ],
  };
});

jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("@/hooks/useColors", () => ({
  useColors: () => ({
    background: "#ffffff",
    foreground: "#111111",
    mutedForeground: "#666666",
    primary: "#16834a",
    primaryForeground: "#ffffff",
  }),
}));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 44, bottom: 24, left: 0, right: 0 }),
}));

import { DatingVerificationCameraModal } from "../DatingVerificationCameraModal";

const baseProps: React.ComponentProps<typeof DatingVerificationCameraModal> = {
  visible: true,
  facing: "front",
  frame: "face",
  title: "Verify your Dating photos",
  guide: "Center your face inside the oval.",
  permissionTitle: "Camera permission needed",
  permissionBody: "Allow camera access.",
  requestPermissionLabel: "Allow camera",
  openSettingsLabel: "Open Settings",
  captureLabel: "Take photo",
  captureErrorText: "Could not capture photo.",
  closeLabel: "Close",
  onClose: jest.fn(),
  onCapture: jest.fn().mockResolvedValue(undefined),
};

describe("DatingVerificationCameraModal", () => {
  beforeEach(() => {
    mockCameraPermission = {
      granted: true,
      canAskAgain: true,
      expires: "never",
      status: "granted",
    };
    mockRequestCameraPermission = jest.fn().mockResolvedValue({
      granted: true,
      canAskAgain: true,
      expires: "never",
      status: "granted",
    });
  });

  it("shows a live preview with a face guide", async () => {
    const screen = await render(
      <DatingVerificationCameraModal {...baseProps} />,
    );

    expect(
      screen.getByTestId("live-camera-preview").props.accessibilityLabel,
    ).toBe("front");
    expect(
      screen.getByTestId("dating-verification-camera-frame-face"),
    ).toBeTruthy();
    expect(screen.getByText("Center your face inside the oval.")).toBeTruthy();
  });

  it("uses a document frame for the rear camera", async () => {
    const screen = await render(
      <DatingVerificationCameraModal
        {...baseProps}
        facing="back"
        frame="document"
        guide="Fit the front of your ID inside the frame."
      />,
    );

    expect(
      screen.getByTestId("live-camera-preview").props.accessibilityLabel,
    ).toBe("back");
    expect(
      screen.getByTestId("dating-verification-camera-frame-document"),
    ).toBeTruthy();
  });

  it("offers a permission action before showing the camera preview", async () => {
    mockCameraPermission = {
      granted: false,
      canAskAgain: true,
      expires: "never",
      status: "denied",
    };
    const screen = await render(
      <DatingVerificationCameraModal {...baseProps} />,
    );

    expect(screen.queryByTestId("live-camera-preview")).toBeNull();
    expect(
      screen.getByTestId("dating-verification-camera-request-permission"),
    ).toBeTruthy();
  });
});

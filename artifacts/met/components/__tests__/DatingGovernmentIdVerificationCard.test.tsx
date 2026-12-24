import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

var mockSubmitId: jest.Mock;
var mockGovernmentIdState: {
  status: string;
  canSubmit: boolean;
  canCancel: boolean;
  submittedAt: string | null;
  decidedAt: string | null;
  reason: string | null;
};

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
        ? React.createElement("View", { testID: "government-id-modal" }, children)
        : null,
  };
});

jest.mock("@workspace/api-client-react", () => ({
  getGetDatingGovernmentIdVerificationQueryKey: () => [
    "dating-government-id-verification",
  ],
  useCancelDatingGovernmentIdVerification: () => ({
    mutateAsync: jest.fn(),
    isPending: false,
  }),
  useGetDatingGovernmentIdVerification: () => ({
    data: mockGovernmentIdState,
    isLoading: false,
  }),
  useSubmitDatingGovernmentIdVerification: () => ({
    mutateAsync: mockSubmitId,
    isPending: false,
  }),
}));

jest.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({
    invalidateQueries: jest.fn().mockResolvedValue(undefined),
  }),
}));

jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("@/lib/i18n", () => ({ useT: () => ({ t: (key: string) => key }) }));

jest.mock("expo-image-picker", () => ({
  CameraType: { back: "back" },
  MediaTypeOptions: { Images: "Images" },
  requestCameraPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  launchCameraAsync: jest.fn().mockResolvedValue({
    canceled: false,
    assets: [{ uri: "file://captured-id.jpg" }],
  }),
}));

jest.mock("expo-image-manipulator", () => ({
  SaveFormat: { JPEG: "jpeg" },
  manipulateAsync: jest.fn().mockResolvedValue({
    uri: "file://compressed-id.jpg",
    base64: "aGVsbG8=".repeat(20),
  }),
}));

jest.mock("expo-file-system/legacy", () => ({
  deleteAsync: jest.fn().mockResolvedValue(undefined),
}));

import * as ImagePicker from "expo-image-picker";
import { DatingGovernmentIdVerificationCard } from "../DatingGovernmentIdVerificationCard";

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
  typeof DatingGovernmentIdVerificationCard
>["colors"];

describe("DatingGovernmentIdVerificationCard", () => {
  beforeEach(() => {
    mockSubmitId = jest.fn().mockResolvedValue({
      status: "pending",
      canSubmit: false,
      canCancel: true,
      submittedAt: new Date().toISOString(),
      decidedAt: null,
      reason: null,
    });
    mockGovernmentIdState = {
      status: "not_started",
      canSubmit: true,
      canCancel: false,
      submittedAt: null,
      decidedAt: null,
      reason: null,
    };
    jest.clearAllMocks();
  });

  it("requires consent and sends the captured image from the rear camera", async () => {
    const screen = await render(
      <DatingGovernmentIdVerificationCard colors={colors} enabled />,
    );

    await fireEvent.press(
      screen.getByTestId("dating-government-id-verification-start"),
    );
    expect(screen.getByText("dating.governmentIdVerificationPrivacy")).toBeTruthy();
    const capture = screen.getByTestId(
      "dating-government-id-verification-capture",
    );
    expect(capture.props.accessibilityState?.disabled).toBe(true);

    await fireEvent.press(
      screen.getByTestId("dating-government-id-verification-consent"),
    );
    expect(
      screen.getByTestId("dating-government-id-verification-capture").props
        .accessibilityState?.disabled,
    ).toBe(false);

    await fireEvent.press(
      screen.getByTestId("dating-government-id-verification-capture"),
    );
    await waitFor(() => expect(mockSubmitId).toHaveBeenCalledTimes(1));
    expect(ImagePicker.launchCameraAsync).toHaveBeenCalledWith(
      expect.objectContaining({ cameraType: "back" }),
    );
    expect(mockSubmitId).toHaveBeenCalledWith({
      data: {
        base64: "aGVsbG8=".repeat(20),
        consent: true,
      },
    });
  });
});

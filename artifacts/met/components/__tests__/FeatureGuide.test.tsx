import React from "react";
import { fireEvent, render } from "@testing-library/react-native";

jest.mock("@/hooks/useColors", () => ({
  useColors: () => ({
    card: "#fff",
    border: "#ddd",
    foreground: "#111",
    mutedForeground: "#666",
    primary: "#22c55e",
    primaryForeground: "#fff",
  }),
}));

jest.mock("@/lib/i18n", () => ({
  useT: () => ({
    t: (key: string, options?: { current?: number; total?: number }) =>
      key === "featureGuide.step"
        ? `Step ${options?.current} of ${options?.total}`
        : key,
  }),
}));

jest.mock("react-native-reanimated", () => {
  const ReactNative = require("react-native");
  return {
    __esModule: true,
    default: { View: ReactNative.View },
    FadeInDown: { duration: () => ({}) },
  };
});

import { FeatureGuide } from "../FeatureGuide";

describe("FeatureGuide", () => {
  it("shows the short guide in order and closes after the last step", async () => {
    const onClose = jest.fn();
    const { getByText, getByTestId } = await render(
      <FeatureGuide visible onClose={onClose} />,
    );

    expect(getByText("featureGuide.datingBody")).toBeTruthy();
    await fireEvent.press(getByTestId("feature-guide-next"));

    expect(getByText("featureGuide.trustBody")).toBeTruthy();
    await fireEvent.press(getByTestId("feature-guide-next"));

    expect(getByText("featureGuide.meetingBody")).toBeTruthy();
    await fireEvent.press(getByTestId("feature-guide-next"));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("lets the user dismiss the guide from any step", async () => {
    const onClose = jest.fn();
    const { getByTestId } = await render(
      <FeatureGuide visible onClose={onClose} />,
    );

    await fireEvent.press(getByTestId("feature-guide-skip"));

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

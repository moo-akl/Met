import React from "react";
import { fireEvent, render } from "@testing-library/react-native";

import { ActivityDatePresets } from "@/components/ActivityDatePresets";
import { getActivityDatePreset } from "@/lib/activityDatePresets";

jest.mock("@/hooks/useColors", () => ({
  useColors: () => ({
    border: "#dddddd",
    mutedForeground: "#666666",
    primary: "#3dcc44",
    primarySoft: "#e8f5e5",
  }),
}));

jest.mock("@/lib/i18n", () => ({
  useT: () => ({ t: (key: string) => key }),
}));

describe("ActivityDatePresets", () => {
  it("shows three labeled date choices and returns a local date", async () => {
    const onChange = jest.fn();
    const screen = await render(
      <ActivityDatePresets onChange={onChange} testIDPrefix="test" />,
    );

    expect(screen.getByTestId("test-quick-dates")).toBeTruthy();
    expect(screen.getByText("tabs.events.quickDatePicks")).toBeTruthy();

    const expected = getActivityDatePreset("tomorrow");
    await fireEvent.press(screen.getByTestId("test-quick-date-tomorrow"));

    expect(onChange).toHaveBeenCalledTimes(1);
    const selectedDate = onChange.mock.calls[0][0] as Date;
    expect(selectedDate.getDate()).toBe(expected.getDate());
    expect(selectedDate.getHours()).toBe(19);
  });
});

import React, { useState } from "react";
import { fireEvent, render } from "@testing-library/react-native";

import {
  ConnectionsSectionTabs,
  type ConnectionsSection,
} from "../ConnectionsSectionTabs";

jest.mock("@/hooks/useColors", () => ({
  useColors: () => ({
    border: "#dddddd",
    muted: "#f3f4f6",
    mutedForeground: "#666666",
    primary: "#008800",
    primaryForeground: "#ffffff",
  }),
}));

function TestTabs() {
  const [selected, setSelected] = useState<ConnectionsSection>("social");

  return (
    <ConnectionsSectionTabs
      selected={selected}
      datingLabel="Dating matches"
      datingCount={2}
      socialLabel="Encounters & connections"
      socialCount={7}
      onSelect={setSelected}
    />
  );
}

describe("ConnectionsSectionTabs", () => {
  it("shows separate groups with their counts and current selection", async () => {
    const screen = await render(<TestTabs />);
    const datingTab = screen.getByTestId("connections-section-dating");
    const socialTab = screen.getByTestId("connections-section-social");

    expect(datingTab.props.accessibilityState).toEqual({ selected: false });
    expect(socialTab.props.accessibilityState).toEqual({ selected: true });
    expect(datingTab.props.accessibilityLabel).toBe("Dating matches, 2");
    expect(socialTab.props.accessibilityLabel).toBe(
      "Encounters & connections, 7",
    );
    expect(screen.getByTestId("connections-section-dating-icon")).toBeTruthy();
    expect(screen.getByTestId("connections-section-social-icon")).toBeTruthy();
  });

  it("switches the selected group when a tab is pressed", async () => {
    const screen = await render(<TestTabs />);

    await fireEvent.press(screen.getByTestId("connections-section-dating"));

    expect(
      screen.getByTestId("connections-section-dating").props.accessibilityState,
    ).toEqual({ selected: true });
    expect(
      screen.getByTestId("connections-section-social").props.accessibilityState,
    ).toEqual({ selected: false });
  });
});

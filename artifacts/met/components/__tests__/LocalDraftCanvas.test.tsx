import React, { useState } from "react";
import { fireEvent, render } from "@testing-library/react-native";

import LocalDraftCanvas from "@/components/LocalDraftCanvas";
import type { LocalActivityDraft } from "@/lib/localActivityDraft";

jest.mock("@/hooks/useColors", () => ({
  useColors: () => ({
    text: "#19351f",
    mutedForeground: "#68776c",
    background: "#fbfcf8",
    card: "#ffffff",
    primary: "#3dcc44",
    primarySoft: "#e8f5e5",
    border: "#e2eae0",
    destructive: "#ef4444",
  }),
}));

jest.mock("@expo/vector-icons", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    Feather: (props: Record<string, unknown>) => React.createElement(View, props),
  };
});

jest.mock("@/lib/i18n", () => ({
  useT: () => ({
    lang: "en",
    t: (key: string, options?: Record<string, string>) => {
      if (options?.date) return `date:${options.date}`;
      if (options?.place) return `place:${options.place}`;
      return key;
    },
  }),
}));

function Harness() {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const applyDraft = (draft: LocalActivityDraft) => {
    setTitle(draft.title);
    setDescription(draft.description);
  };

  return (
    <LocalDraftCanvas
      kind="plan"
      activityLabel="Friends-only plan"
      audienceLabel="Only invited people can open the plan."
      dateLabel="Tomorrow, 7:00 PM"
      baseStartDate={new Date(2031, 5, 10, 19, 0)}
      description={description}
      locationLabel="Choose a place"
      onApplyDraft={applyDraft}
      onTitleChange={setTitle}
      showDraftHelper
      title={title}
      titleLabel="Plan name"
      titleTestID="plan-title"
    />
  );
}

describe("LocalDraftCanvas", () => {
  it("keeps the quick draft copy free of AI references", async () => {
    const screen = await render(<Harness />);
    expect(screen.queryByText("tabs.events.localDraftBadge")).toBeNull();
    expect(screen.queryByText("tabs.events.localDraftPrivacy")).toBeNull();
    expect(screen.queryByText(/AI/i)).toBeNull();
  });

  it("fills the title and description from the local idea and shows confirm-only cues", async () => {
    const screen = await render(<Harness />);

    await fireEvent.changeText(
      screen.getByTestId("local-draft-idea"),
      "Let's have dinner at Riverside Café tomorrow.",
    );
    await fireEvent.press(screen.getByTestId("local-draft-apply"));

    expect(screen.getByTestId("plan-title").props.value).toBe("dinner");
    expect(
      screen.getByText("Let's have dinner at Riverside Café tomorrow."),
    ).toBeTruthy();
    expect(screen.getByText("date:tomorrow")).toBeTruthy();
    expect(screen.getByText("place:Riverside Café")).toBeTruthy();
    expect(screen.queryByTestId("local-draft-helper")).toBeNull();
    expect(screen.getByTestId("local-draft-edit")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("local-draft-edit"));
    expect(screen.getByTestId("local-draft-idea").props.value).toBe(
      "Let's have dinner at Riverside Café tomorrow.",
    );
  });

  it("does not apply an empty idea", async () => {
    const screen = await render(<Harness />);
    await fireEvent.press(screen.getByTestId("local-draft-apply"));
    expect(screen.getByTestId("plan-title").props.value).toBe("");
    expect(screen.getByTestId("local-draft-status")).toBeTruthy();
  });
});

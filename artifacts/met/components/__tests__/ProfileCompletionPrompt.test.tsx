import React from "react";
import renderer, { act } from "react-test-renderer";

import {
  ProfileCompletionPrompt,
  type ProfileCompletionStep,
} from "../ProfileCompletionPrompt";

jest.mock("@/hooks/useColors", () => ({
  useColors: () => ({
    background: "#ffffff",
    border: "#dfe4d8",
    card: "#fffdf8",
    foreground: "#203c30",
    mutedForeground: "#587064",
    primary: "#3dcc44",
    primaryForeground: "#19351f",
  }),
}));

jest.mock("@expo/vector-icons", () => ({
  Feather: () => null,
}));

const steps: ProfileCompletionStep[] = [
  { id: "name", icon: "user", label: "Name", complete: true },
  { id: "photo", icon: "camera", label: "Photo", complete: false },
  { id: "bio", icon: "file-text", label: "Bio", complete: true },
  { id: "socials", icon: "link", label: "Socials", complete: false },
  { id: "interests", icon: "tag", label: "Interests", complete: true },
];

function renderPrompt(onPress = jest.fn()) {
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(
      <ProfileCompletionPrompt
        title="Complete your profile"
        count="3/5"
        countAccessibilityLabel="3 of 5 profile steps complete"
        completeLabel="Complete"
        incompleteLabel="Incomplete"
        hint="Add a clear photo."
        steps={steps}
        onPress={onPress}
      />,
    );
  });
  return { tree, onPress };
}

describe("ProfileCompletionPrompt", () => {
  it("shows the completed count and distinct completed/incomplete icons", () => {
    const { tree } = renderPrompt();
    const root = tree.root;

    expect(root.findByProps({ testID: "profile-completion-count" }).props.children).toBe(
      "3/5",
    );
    expect(root.findByProps({ testID: "profile-completion-check-name" })).toBeTruthy();
    expect(root.findByProps({ testID: "profile-completion-check-bio" })).toBeTruthy();
    expect(root.findByProps({ testID: "profile-completion-step-photo" }).props.accessibilityLabel).toBe(
      "Photo, Incomplete",
    );
    expect(root.findByProps({ testID: "profile-completion-step-photo" }).props.accessibilityState).toEqual({
      checked: false,
    });
    expect(root.findByProps({ testID: "profile-completion-step-name" }).props.accessibilityState).toEqual({
      checked: true,
    });
  });

  it("announces each step state and the next-step hint to assistive technology", () => {
    const { tree } = renderPrompt();
    const prompt = tree.root.findByProps({
      testID: "profile-completion-prompt",
    });

    expect(prompt.props.accessibilityRole).toBe("button");
    expect(prompt.props.accessibilityLabel).toContain("Name, Complete");
    expect(prompt.props.accessibilityLabel).toContain("Photo, Incomplete");
    expect(prompt.props.accessibilityHint).toBe("Add a clear photo.");
  });

  it("keeps the prompt tappable", () => {
    const { tree, onPress } = renderPrompt();
    const prompt = tree.root.findByProps({
      testID: "profile-completion-prompt",
    });

    act(() => prompt.props.onPress());

    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

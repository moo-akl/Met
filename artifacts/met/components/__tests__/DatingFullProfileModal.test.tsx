import React from "react";
import { fireEvent, render } from "@testing-library/react-native";

jest.mock("@expo/vector-icons", () => {
  const { View } = require("react-native");
  return {
    Feather: ({ name }: { name: string }) => (
      <View testID={`feather-${name}`} />
    ),
  };
});

jest.mock("expo-image", () => {
  const { View } = require("react-native");
  return {
    Image: () => <View testID="dating-full-profile-photo" />,
  };
});

jest.mock("@/hooks/useColors", () => ({
  useColors: () => ({
    background: "#fff",
    card: "#fff",
    border: "#ddd",
    foreground: "#111",
    muted: "#eee",
    mutedForeground: "#666",
    primary: "#16844a",
    primaryForeground: "#fff",
  }),
}));

import { DatingFullProfileModal } from "../DatingFullProfileModal";

describe("DatingFullProfileModal", () => {
  it("shows all photos and prompt answers, with like and pass actions", async () => {
    const onSwipe = jest.fn();
    const candidate = {
      uid: "person-1",
      displayName: "Alex",
      age: 29,
      photoUrl: "https://example.com/one.jpg",
      photoUrls: [
        "https://example.com/one.jpg",
        "https://example.com/two.jpg",
      ],
      bio: "I like live music and coffee.",
      prompts: [
        {
          questionId: "perfectDay" as const,
          answer: "A walk, then a small concert.",
        },
      ],
      interests: ["Music", "Coffee"],
      approximateDistanceKm: 4,
      isSpotlight: false,
    };

    const { getAllByTestId, getByText, getByTestId } = await render(
      <DatingFullProfileModal
        candidate={candidate}
        t={(key) => key}
        topInset={20}
        bottomInset={24}
        disabled={false}
        onClose={jest.fn()}
        onSwipe={onSwipe}
      />,
    );

    expect(getAllByTestId("dating-full-profile-photo")).toHaveLength(2);
    expect(getByText("Alex, 29")).toBeTruthy();
    expect(getByText("A walk, then a small concert.")).toBeTruthy();

    await fireEvent.press(getByTestId("dating-full-profile-like"));
    await fireEvent.press(getByTestId("dating-full-profile-pass"));
    expect(onSwipe.mock.calls).toEqual([["like"], ["pass"]]);
  });
});

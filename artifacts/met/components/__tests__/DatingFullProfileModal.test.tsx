import React from "react";
import { fireEvent, render, within } from "@testing-library/react-native";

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
    Image: ({ testID }: { testID?: string }) => (
      <View testID={testID ?? "dating-full-profile-photo"} />
    ),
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

jest.mock("@/components/TrustScoreBadge", () => {
  const { Text } = require("react-native");
  return {
    TrustScoreBadge: ({ score }: { score: number }) => (
      <Text testID="dating-trust-score-badge">{`Trust ${score}`}</Text>
    ),
  };
});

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
      isPhotoVerified: false,
      isGovernmentIdReviewed: true,
    };

    const { getAllByTestId, getByTestId, getByText, queryByText } = await render(
      <DatingFullProfileModal
        candidate={candidate}
        trustScore={168}
        reviewCount={4}
        t={(key) => (key === "review.reviewPlural" ? "reviews" : key)}
        topInset={20}
        bottomInset={24}
        disabled={false}
        onClose={jest.fn()}
        onSwipe={onSwipe}
      />,
    );

    const intro = within(getByTestId("dating-full-profile-intro"));
    expect(intro.getByTestId("dating-full-profile-first-photo")).toBeTruthy();
    expect(intro.getByTestId("dating-full-profile-bio")).toBeTruthy();
    expect(
      intro.getByTestId("dating-full-profile-government-id-reviewed"),
    ).toBeTruthy();
    expect(
      intro
        .getAllByTestId(/^dating-full-profile-(first-photo|bio)$/)
        .map((element) => element.props.testID),
    ).toEqual([
      "dating-full-profile-first-photo",
      "dating-full-profile-bio",
    ]);
    expect(
      getAllByTestId(/^dating-full-profile-(first-photo|photo-\d+)$/),
    ).toHaveLength(2);
    expect(getByTestId("dating-full-profile-photo-1")).toBeTruthy();
    expect(getByText("Alex, 29")).toBeTruthy();
    expect(getByText("A walk, then a small concert.")).toBeTruthy();
    expect(getByTestId("dating-trust-summary")).toBeTruthy();
    expect(getByTestId("dating-trust-score-badge").props.children).toBe(
      "Trust 168",
    );
    expect(getByText("4 reviews")).toBeTruthy();
    await fireEvent.press(getByTestId("dating-trust-info-toggle"));
    expect(getByTestId("dating-trust-info-toggle").props.accessibilityState).toEqual({
      expanded: true,
    });
    expect(getByTestId("dating-trust-info-panel")).toBeTruthy();
    expect(getByText("dating.trustProfileExplanation")).toBeTruthy();
    expect(getByText("dating.trustProfileVerification")).toBeTruthy();
    expect(queryByText("dating.trustProfileNoReviews")).toBeNull();

    await fireEvent.press(getByTestId("dating-full-profile-like"));
    await fireEvent.press(getByTestId("dating-full-profile-pass"));
    expect(onSwipe.mock.calls).toEqual([["like"], ["pass"]]);
  });

  it("renders a read-only preview without distance or swipe actions", async () => {
    const candidate = {
      uid: "self",
      displayName: "Alex",
      age: 29,
      photoUrl: "https://example.com/one.jpg",
      photoUrls: ["https://example.com/one.jpg"],
      bio: "I like live music and coffee.",
      prompts: [],
      interests: ["Music"],
      approximateDistanceKm: 4,
      isSpotlight: false,
      isPhotoVerified: false,
      isGovernmentIdReviewed: false,
    };

    const { queryByTestId, getByTestId, queryByText } = await render(
      <DatingFullProfileModal
        candidate={candidate}
        t={(key) => (key === "dating.previewProfile" ? "Profile preview" : key)}
        topInset={20}
        bottomInset={24}
        disabled={false}
        previewMode
        onClose={jest.fn()}
      />,
    );

    expect(getByTestId("dating-full-profile-title").props.children).toBe(
      "Profile preview",
    );
    expect(queryByTestId("dating-full-profile-like")).toBeNull();
    expect(queryByTestId("dating-full-profile-pass")).toBeNull();
    expect(queryByText("dating.aboutDistance")).toBeNull();
  });

  it("labels distances beyond 100 km without showing a capped exact value", async () => {
    const candidate = {
      uid: "far-person",
      displayName: "Sam",
      age: 31,
      photoUrl: "https://example.com/one.jpg",
      photoUrls: ["https://example.com/one.jpg"],
      bio: null,
      prompts: [],
      interests: [],
      approximateDistanceKm: 100,
      distanceOver100Km: true,
      isSpotlight: false,
      isPhotoVerified: false,
      isGovernmentIdReviewed: false,
    };
    const { getByText } = await render(
      <DatingFullProfileModal
        candidate={candidate}
        t={(key) => (key === "dating.distanceOver100" ? "100+ km away" : key)}
        topInset={20}
        bottomInset={24}
        disabled={false}
        onClose={jest.fn()}
      />,
    );

    expect(getByText("100+ km away")).toBeTruthy();
  });

  it("explains when a profile has no encounter reviews yet", async () => {
    const candidate = {
      uid: "new-person",
      displayName: "Taylor",
      age: 25,
      photoUrl: "https://example.com/new.jpg",
      photoUrls: ["https://example.com/new.jpg"],
      bio: null,
      prompts: [],
      interests: [],
      approximateDistanceKm: 4,
      isSpotlight: false,
      isPhotoVerified: false,
      isGovernmentIdReviewed: false,
    };
    const { getByTestId, getByText } = await render(
      <DatingFullProfileModal
        candidate={candidate}
        trustScore={100}
        reviewCount={0}
        t={(key) => key}
        topInset={20}
        bottomInset={24}
        disabled={false}
        onClose={jest.fn()}
      />,
    );

    await fireEvent.press(getByTestId("dating-trust-info-toggle"));

    expect(getByText("dating.trustProfileNoReviews")).toBeTruthy();
  });
});

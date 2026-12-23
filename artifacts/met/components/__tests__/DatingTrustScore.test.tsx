import React from "react";
import { render } from "@testing-library/react-native";

jest.mock("@/hooks/useColors", () => ({
  useColors: () => ({ mutedForeground: "#666" }),
}));

jest.mock("@/components/TrustScoreBadge", () => {
  const { Text } = require("react-native");
  return {
    TrustScoreBadge: ({
      score,
      showScore,
      showTierLabel,
    }: {
      score: number;
      showScore?: boolean;
      showTierLabel?: boolean;
    }) => (
      <Text testID="trust-badge">
        {`${score}:${String(showScore)}:${String(showTierLabel)}`}
      </Text>
    ),
  };
});

import { DatingTrustScore } from "../DatingTrustScore";

describe("DatingTrustScore", () => {
  it("shows only the compact score without tier or review text", async () => {
    const { getByTestId, queryByText } = await render(
      <DatingTrustScore
        score={124}
        reviewCount={3}
        t={(key) => key}
        compact
      />,
    );

    expect(getByTestId("trust-badge").props.children).toBe("124:true:false");
    expect(queryByText("3 review.reviewPlural")).toBeNull();
  });
});

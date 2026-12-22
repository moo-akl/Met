import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { TrustScoreBadge } from "@/components/TrustScoreBadge";
import { useColors } from "@/hooks/useColors";

type Props = {
  score: number;
  reviewCount: number;
  t: (key: string) => string;
};

export function DatingTrustScore({ score, reviewCount, t }: Props) {
  const colors = useColors();
  const reviewContext =
    reviewCount === 0
      ? t("review.notEnoughReviews")
      : `${reviewCount} ${t(
          reviewCount === 1 ? "review.reviewSingular" : "review.reviewPlural",
        )}`;

  return (
    <View style={styles.container} testID="dating-trust-summary">
      <TrustScoreBadge score={score} size="sm" showScore />
      <Text style={[styles.reviewContext, { color: colors.mutedForeground }]}>
        {reviewContext}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 7,
  },
  reviewContext: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
  },
});

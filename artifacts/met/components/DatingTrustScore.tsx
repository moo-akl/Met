import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { TrustScoreBadge } from "@/components/TrustScoreBadge";
import { useColors } from "@/hooks/useColors";

type Props = {
  score: number;
  reviewCount: number;
  t: (key: string) => string;
  compact?: boolean;
};

export function DatingTrustScore({
  score,
  reviewCount,
  t,
  compact = false,
}: Props) {
  const colors = useColors();
  const reviewContext =
    reviewCount === 0
      ? t("review.notEnoughReviews")
      : `${reviewCount} ${t(
          reviewCount === 1 ? "review.reviewSingular" : "review.reviewPlural",
        )}`;

  return (
    <View
      style={[styles.container, compact && styles.compact]}
      testID="dating-trust-summary"
    >
      <TrustScoreBadge
        score={score}
        size="sm"
        showScore
        showTierLabel={!compact}
      />
      {!compact ? (
        <Text style={[styles.reviewContext, { color: colors.mutedForeground }]}>
          {reviewContext}
        </Text>
      ) : null}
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
  compact: {
    flexWrap: "nowrap",
    gap: 0,
  },
  reviewContext: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
  },
});

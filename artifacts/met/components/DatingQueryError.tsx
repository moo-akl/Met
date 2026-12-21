import { Feather } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useColors } from "@/hooks/useColors";

type DatingQueryErrorProps = {
  message: string;
  retryLabel: string;
  onRetry: () => void;
  testID: string;
};

export function DatingQueryError({
  message,
  retryLabel,
  onRetry,
  testID,
}: DatingQueryErrorProps) {
  const colors = useColors();

  return (
    <View style={styles.container} testID={`${testID}-error`}>
      <Feather name="wifi-off" size={22} color={colors.mutedForeground} />
      <Text style={[styles.message, { color: colors.foreground }]}>{message}</Text>
      <Pressable
        onPress={onRetry}
        accessibilityRole="button"
        accessibilityLabel={retryLabel}
        testID={`${testID}-retry`}
        style={[styles.retryButton, { borderColor: colors.border }]}
      >
        <Text style={[styles.retryText, { color: colors.foreground }]}>
          {retryLabel}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 16,
  },
  message: {
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  retryButton: {
    minHeight: 40,
    borderWidth: 1,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  retryText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
  },
});

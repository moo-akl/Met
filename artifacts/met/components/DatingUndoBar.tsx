import { Feather } from "@expo/vector-icons";
import React from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

type DatingUndoBarProps = {
  message: string;
  buttonLabel: string;
  colors: {
    card: string;
    border: string;
    foreground: string;
    primary: string;
  };
  disabled?: boolean;
  onUndo: () => void;
};

export function DatingUndoBar({
  message,
  buttonLabel,
  colors,
  disabled = false,
  onUndo,
}: DatingUndoBarProps) {
  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      <Text
        numberOfLines={1}
        style={[styles.message, { color: colors.foreground }]}
      >
        {message}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={buttonLabel}
        disabled={disabled}
        onPress={onUndo}
        style={[
          styles.button,
          { borderColor: colors.border },
          disabled ? styles.disabled : null,
        ]}
        testID="dating-undo-pass"
      >
        {disabled ? (
          <ActivityIndicator size="small" color={colors.primary} />
        ) : (
          <Feather name="rotate-ccw" size={16} color={colors.primary} />
        )}
        <Text style={[styles.buttonText, { color: colors.primary }]}>
          {buttonLabel}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    minHeight: 58,
    borderWidth: 1,
    borderRadius: 18,
    padding: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  message: {
    flex: 1,
    fontFamily: "Inter_500Medium",
    fontSize: 13,
  },
  button: {
    minHeight: 40,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  buttonText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
  },
  disabled: {
    opacity: 0.6,
  },
});

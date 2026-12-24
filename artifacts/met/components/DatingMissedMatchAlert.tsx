import { Feather } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

type DatingMissedMatchAlertProps = {
  title: string;
  undoLabel: string;
  top: number;
  colors: { brandPanel: string; brandPanelText: string };
  disabled?: boolean;
  onUndo: () => void;
};

/** Shown only to the person who passed; it says nothing about the other member. */
export function DatingMissedMatchAlert({
  title,
  undoLabel,
  top,
  colors,
  disabled = false,
  onUndo,
}: DatingMissedMatchAlertProps) {
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      testID="dating-missed-match-alert"
      style={[styles.container, { top, backgroundColor: colors.brandPanel }]}
    >
      <Feather name="heart" size={18} color={colors.brandPanelText} />
      <Text style={[styles.title, { color: colors.brandPanelText }]}>
        {title}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={undoLabel}
        disabled={disabled}
        onPress={onUndo}
        hitSlop={8}
        style={[styles.button, { borderColor: colors.brandPanelText }]}
        testID="dating-missed-match-undo"
      >
        <Text style={[styles.buttonText, { color: colors.brandPanelText }]}>
          {undoLabel}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    left: 16,
    right: 16,
    zIndex: 30,
    elevation: 8,
    borderRadius: 18,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  title: { flex: 1, fontFamily: "Inter_600SemiBold", fontSize: 13 },
  button: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  buttonText: { fontFamily: "Inter_600SemiBold", fontSize: 12 },
});

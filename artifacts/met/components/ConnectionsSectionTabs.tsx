import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useColors } from "@/hooks/useColors";

export type ConnectionsSection = "dating" | "social";

type Props = {
  selected: ConnectionsSection;
  datingLabel: string;
  datingCount: number;
  socialLabel: string;
  socialCount: number;
  onSelect: (section: ConnectionsSection) => void;
};

export function ConnectionsSectionTabs({
  selected,
  datingLabel,
  datingCount,
  socialLabel,
  socialCount,
  onSelect,
}: Props) {
  const colors = useColors();

  const tabs: Array<{
    section: ConnectionsSection;
    label: string;
    count: number;
  }> = [
    { section: "dating", label: datingLabel, count: datingCount },
    { section: "social", label: socialLabel, count: socialCount },
  ];

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.container,
        { backgroundColor: colors.muted, borderColor: colors.border },
      ]}
    >
      {tabs.map((tab) => {
        const isSelected = selected === tab.section;
        const foreground = isSelected
          ? colors.primaryForeground
          : colors.mutedForeground;

        return (
          <Pressable
            key={tab.section}
            testID={`connections-section-${tab.section}`}
            accessibilityRole="tab"
            accessibilityState={{ selected: isSelected }}
            accessibilityLabel={`${tab.label}, ${tab.count}`}
            onPress={() => onSelect(tab.section)}
            style={({ pressed }) => [
              styles.tab,
              isSelected && { backgroundColor: colors.primary },
              { opacity: pressed ? 0.78 : 1 },
            ]}
          >
            <Text
              numberOfLines={2}
              style={[styles.label, { color: foreground }]}
            >
              {tab.label}
            </Text>
            <Text style={[styles.count, { color: foreground }]}>
              {tab.count}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    gap: 4,
    marginHorizontal: 20,
    marginTop: 8,
    marginBottom: 4,
    padding: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
  },
  tab: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  label: {
    flexShrink: 1,
    textAlign: "center",
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    lineHeight: 16,
  },
  count: {
    fontFamily: "Inter_700Bold",
    fontSize: 12,
    minWidth: 16,
    textAlign: "center",
  },
});

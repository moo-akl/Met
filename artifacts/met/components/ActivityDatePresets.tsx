import { Feather } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useColors } from "@/hooks/useColors";
import { useT } from "@/lib/i18n";
import {
  getActivityDatePreset,
  type ActivityDatePreset,
} from "@/lib/activityDatePresets";

type Props = {
  onChange: (date: Date) => void;
  testIDPrefix: string;
};

const PRESETS: { id: ActivityDatePreset; labelKey: string }[] = [
  { id: "tomorrow", labelKey: "tabs.events.quickDateTomorrow" },
  { id: "weekend", labelKey: "tabs.events.quickDateWeekend" },
  { id: "nextWeek", labelKey: "tabs.events.quickDateNextWeek" },
];

export function ActivityDatePresets({ onChange, testIDPrefix }: Props) {
  const colors = useColors();
  const { t } = useT();

  return (
    <View style={styles.container} testID={`${testIDPrefix}-quick-dates`}>
      <Text style={[styles.heading, { color: colors.mutedForeground }]}>
        {t("tabs.events.quickDatePicks")}
      </Text>
      <View style={styles.choices}>
        {PRESETS.map(({ id, labelKey }) => (
          <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityLabel={t(labelKey)}
            testID={`${testIDPrefix}-quick-date-${id}`}
            onPress={() => onChange(getActivityDatePreset(id))}
            style={({ pressed }) => [
              styles.choice,
              {
                backgroundColor: colors.primarySoft,
                borderColor: colors.border,
                opacity: pressed ? 0.72 : 1,
              },
            ]}
          >
            <Feather name="calendar" size={13} color={colors.primary} />
            <Text style={[styles.choiceText, { color: colors.primary }]}>
              {t(labelKey)}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 7 },
  heading: { fontSize: 11, fontWeight: "600" },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  choice: {
    minHeight: 34,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderRadius: 17,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  choiceText: { fontSize: 11, fontWeight: "700" },
});

import { Feather } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useColors } from "@/hooks/useColors";

export type ProfileCompletionStep = {
  id: "name" | "photo" | "bio" | "socials" | "interests";
  icon: React.ComponentProps<typeof Feather>["name"];
  label: string;
  complete: boolean;
};

type Props = {
  title: string;
  count: string;
  countAccessibilityLabel: string;
  completeLabel: string;
  incompleteLabel: string;
  hint: string;
  steps: ProfileCompletionStep[];
  onPress: () => void;
};

export function ProfileCompletionPrompt({
  title,
  count,
  countAccessibilityLabel,
  completeLabel,
  incompleteLabel,
  hint,
  steps,
  onPress,
}: Props) {
  const colors = useColors();
  const accessibilityLabel = [
    title,
    countAccessibilityLabel,
    ...steps.map(
      (step) =>
        `${step.label}, ${step.complete ? completeLabel : incompleteLabel}`,
    ),
  ].join(". ");

  return (
    <Pressable
      testID="profile-completion-prompt"
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={hint}
      onPress={onPress}
      style={({ pressed }) => [
        styles.prompt,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          opacity: pressed ? 0.82 : 1,
        },
      ]}
    >
      <View style={styles.content}>
        <View style={styles.heading}>
          <Feather name="user-check" size={15} color={colors.primary} />
          <Text
            numberOfLines={1}
            style={[styles.title, { color: colors.foreground }]}
          >
            {title}
          </Text>
          <Text
            testID="profile-completion-count"
            style={[styles.count, { color: colors.primary }]}
          >
            {count}
          </Text>
        </View>
        <View style={styles.steps}>
          {steps.map((step) => (
            <View
              key={step.id}
              testID={`profile-completion-step-${step.id}`}
              accessibilityLabel={`${step.label}, ${step.complete ? completeLabel : incompleteLabel}`}
              accessibilityState={{ checked: step.complete }}
              style={styles.stepSlot}
            >
              <View
                style={[
                  styles.stepCircle,
                  {
                    borderColor: step.complete
                      ? colors.primary
                      : colors.border,
                    backgroundColor: step.complete
                      ? `${colors.primary}18`
                      : colors.background,
                  },
                ]}
              >
                <Feather
                  name={step.icon}
                  size={13}
                  color={
                    step.complete ? colors.primary : colors.mutedForeground
                  }
                />
                {step.complete ? (
                  <View
                    testID={`profile-completion-check-${step.id}`}
                    style={[
                      styles.checkBadge,
                      { backgroundColor: colors.primary },
                    ]}
                  >
                    <Feather
                      name="check"
                      size={8}
                      color={colors.primaryForeground}
                    />
                  </View>
                ) : null}
              </View>
            </View>
          ))}
        </View>
      </View>
      <Feather name="chevron-right" size={17} color={colors.mutedForeground} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  prompt: {
    minHeight: 66,
    marginHorizontal: 0,
    marginVertical: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  content: {
    flex: 1,
    gap: 7,
  },
  heading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  title: {
    flex: 1,
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
  },
  count: {
    fontFamily: "Inter_700Bold",
    fontSize: 11,
    fontVariant: ["tabular-nums"],
  },
  steps: {
    flexDirection: "row",
    alignItems: "center",
  },
  stepSlot: {
    flex: 1,
    alignItems: "center",
  },
  stepCircle: {
    width: 25,
    height: 25,
    borderWidth: 1.25,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  checkBadge: {
    position: "absolute",
    right: -3,
    bottom: -2,
    width: 11,
    height: 11,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
});

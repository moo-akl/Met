import { Feather } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

import { useColors } from "@/hooks/useColors";
import { useT } from "@/lib/i18n";

type GuideStep = {
  icon: React.ComponentProps<typeof Feather>["name"];
  title: string;
  body: string;
};

type Props = {
  visible: boolean;
  onClose: () => void;
};

const STEPS: GuideStep[] = [
  {
    icon: "heart",
    title: "featureGuide.datingTitle",
    body: "featureGuide.datingBody",
  },
  {
    icon: "shield",
    title: "featureGuide.trustTitle",
    body: "featureGuide.trustBody",
  },
  {
    icon: "message-circle",
    title: "featureGuide.meetingTitle",
    body: "featureGuide.meetingBody",
  },
];

export function FeatureGuide({ visible, onClose }: Props) {
  const colors = useColors();
  const { t } = useT();
  const [stepIndex, setStepIndex] = useState(0);
  const step = STEPS[stepIndex]!;
  const isLastStep = stepIndex === STEPS.length - 1;

  const close = () => {
    setStepIndex(0);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={close}
      statusBarTranslucent
    >
      <View style={styles.backdrop}>
        <Pressable
          accessibilityLabel={t("featureGuide.skip")}
          onPress={close}
          style={StyleSheet.absoluteFill}
          testID="feature-guide-dismiss-backdrop"
        />
        <Animated.View
          key={stepIndex}
          entering={FadeInDown.duration(240)}
          style={[
            styles.card,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              shadowColor: colors.foreground,
            },
          ]}
        >
          <View style={styles.topRow}>
            <Text style={[styles.stepText, { color: colors.mutedForeground }]}>
              {t("featureGuide.step", {
                current: stepIndex + 1,
                total: STEPS.length,
              })}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("featureGuide.skip")}
              hitSlop={12}
              onPress={close}
              testID="feature-guide-skip"
            >
              <Feather name="x" size={21} color={colors.mutedForeground} />
            </Pressable>
          </View>

          <View
            style={[
              styles.iconWrap,
              { backgroundColor: colors.primary + "18" },
            ]}
          >
            <Feather name={step.icon} size={24} color={colors.primary} />
          </View>

          <Text style={[styles.guideTitle, { color: colors.foreground }]}>
            {t("featureGuide.title")}
          </Text>
          <Text style={[styles.stepTitle, { color: colors.foreground }]}>
            {t(step.title)}
          </Text>
          <Text style={[styles.body, { color: colors.mutedForeground }]}>
            {t(step.body)}
          </Text>

          <View style={styles.progressRow} accessibilityLabel={t("featureGuide.step", {
            current: stepIndex + 1,
            total: STEPS.length,
          })}>
            {STEPS.map((_, index) => (
              <View
                key={index}
                style={[
                  styles.progressDot,
                  {
                    backgroundColor:
                      index === stepIndex ? colors.primary : colors.border,
                    width: index === stepIndex ? 20 : 7,
                  },
                ]}
              />
            ))}
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={() => {
              if (isLastStep) close();
              else setStepIndex((current) => current + 1);
            }}
            style={({ pressed }) => [
              styles.nextButton,
              {
                backgroundColor: colors.primary,
                opacity: pressed ? 0.82 : 1,
              },
            ]}
            testID="feature-guide-next"
          >
            <Text style={[styles.nextButtonText, { color: colors.primaryForeground }]}>
              {t(isLastStep ? "featureGuide.done" : "featureGuide.next")}
            </Text>
            {!isLastStep ? (
              <Feather
                name="arrow-right"
                size={17}
                color={colors.primaryForeground}
              />
            ) : null}
          </Pressable>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 22,
    backgroundColor: "rgba(10, 18, 16, 0.48)",
  },
  card: {
    width: "100%",
    maxWidth: 390,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 24,
    padding: 22,
    gap: 12,
    shadowOpacity: 0.16,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 12,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 2,
  },
  stepText: {
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 0.3,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 3,
  },
  guideTitle: {
    fontSize: 21,
    lineHeight: 27,
    fontWeight: "700",
    marginTop: 2,
  },
  stepTitle: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: "600",
  },
  body: {
    fontSize: 14,
    lineHeight: 21,
  },
  progressRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    marginTop: 3,
    marginBottom: 2,
  },
  progressDot: {
    height: 7,
    borderRadius: 4,
  },
  nextButton: {
    minHeight: 48,
    borderRadius: 14,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  nextButtonText: {
    fontSize: 15,
    fontWeight: "700",
  },
});

import { Feather } from "@expo/vector-icons";
import React from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { useColors } from "@/hooks/useColors";
import { useT } from "@/lib/i18n";

type Props = {
  state: "loading" | "unavailable" | "error";
  message: string;
  onBack: () => void;
  onRetry?: () => void;
};

export function NotificationEncounterGate({
  state,
  message,
  onBack,
  onRetry,
}: Props) {
  const colors = useColors();
  const { t } = useT();
  const loading = state === "loading";

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {loading ? (
        <>
          <ActivityIndicator size="large" color={colors.primary} />
          <Pressable
            accessibilityRole="button"
            onPress={onBack}
            style={[styles.back, { borderColor: colors.border }]}
          >
            <Text style={[styles.backText, { color: colors.text }]}>
              {t("common.back")}
            </Text>
          </Pressable>
        </>
      ) : (
        <>
          <View style={[styles.icon, { backgroundColor: colors.primarySoft }]}>
            <Feather
              name={state === "error" ? "wifi-off" : "user-x"}
              size={22}
              color={colors.primary}
            />
          </View>
          <Text style={[styles.message, { color: colors.foreground }]}>
            {message}
          </Text>
          {state === "error" && onRetry ? (
            <Pressable
              accessibilityRole="button"
              onPress={onRetry}
              style={[styles.action, { backgroundColor: colors.primary }]}
            >
              <Text style={styles.actionText}>{t("common.retry")}</Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={onBack}
            style={[styles.back, { borderColor: colors.border }]}
          >
            <Text style={[styles.backText, { color: colors.text }]}>
              {t("common.back")}
            </Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 28,
    gap: 16,
  },
  icon: {
    height: 52,
    width: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  message: {
    maxWidth: 320,
    fontSize: 16,
    lineHeight: 23,
    textAlign: "center",
  },
  action: {
    minWidth: 150,
    minHeight: 46,
    paddingHorizontal: 22,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
  },
  actionText: { color: "#fff", fontSize: 14, fontWeight: "700" },
  back: {
    minWidth: 120,
    minHeight: 44,
    paddingHorizontal: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  backText: { fontSize: 14, fontWeight: "600" },
});

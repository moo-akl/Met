import { Feather } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import { useT } from "@/lib/i18n";
import type { Coordinates } from "@/lib/nearestEventLocations";

type Props = {
  visible: boolean;
  initialCoordinate: Coordinates | null;
  initialLabel: string;
  title: string;
  instructions: string;
  labelPlaceholder: string;
  confirmLabel: string;
  attribution: string;
  onCancel: () => void;
  onConfirm: (value: { label: string; latitude: number; longitude: number }) => void;
};

type ManualPinPreviewProps = {
  latitude: number;
  longitude: number;
  label: string;
  actionLabel: string;
  attribution: string;
  onPress: () => void;
  testID?: string;
};

/**
 * Browser preview fallback. Native builds keep the interactive OpenStreetMap
 * tile picker; the Expo web preview has no react-native-maps implementation.
 */
export default function LocationPinPickerModal({
  visible,
  initialCoordinate,
  initialLabel,
  title,
  instructions,
  labelPlaceholder,
  confirmLabel,
  attribution,
  onCancel,
  onConfirm,
}: Props) {
  const colors = useColors();
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const [label, setLabel] = useState(initialLabel);

  return (
    <Modal
      visible={visible}
      animationType="fade"
      onRequestClose={onCancel}
      transparent
    >
      <View style={[styles.overlay, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={[styles.modal, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close map picker"
              onPress={onCancel}
              style={styles.close}
            >
              <Feather name="x" size={21} color={colors.text} />
            </Pressable>
          </View>
          <View style={[styles.preview, { backgroundColor: colors.primarySoft }]}>
            <Feather name="map-pin" size={36} color={colors.primary} />
            <Text style={[styles.previewText, { color: colors.text }]}>
              {attribution}
            </Text>
          </View>
          <Text style={[styles.instructions, { color: colors.mutedForeground }]}>
            {instructions}
          </Text>
          <TextInput
            accessibilityLabel={labelPlaceholder}
            value={label}
            onChangeText={setLabel}
            placeholder={labelPlaceholder}
            placeholderTextColor={colors.mutedForeground}
            style={[
              styles.input,
              {
                color: colors.text,
                backgroundColor: colors.background,
                borderColor: colors.border,
              },
            ]}
          />
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" onPress={onCancel} style={styles.action}>
              <Text style={{ color: colors.mutedForeground }}>{t("common.cancel")}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={label.trim().length < 2}
              onPress={() => {
                if (label.trim().length < 2) return;
                onConfirm({
                  label: label.trim(),
                  latitude: initialCoordinate?.latitude ?? 0,
                  longitude: initialCoordinate?.longitude ?? 0,
                });
              }}
              style={[styles.action, { backgroundColor: colors.primary }]}
            >
              <Text style={{ color: colors.primaryForeground }}>{confirmLabel}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function ManualPinPreview({
  label,
  actionLabel,
  onPress,
  testID = "manual-pin-map-preview",
}: ManualPinPreviewProps) {
  const colors = useColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${actionLabel}`}
      testID={testID}
      onPress={onPress}
      style={[
        styles.manualPreview,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      <View style={[styles.pinIcon, { backgroundColor: colors.primarySoft }]}>
        <Feather name="map-pin" size={22} color={colors.primary} />
      </View>
      <View style={styles.manualCopy}>
        <Text numberOfLines={1} style={[styles.manualLabel, { color: colors.text }]}>
          {label}
        </Text>
        <Text numberOfLines={1} style={[styles.manualAction, { color: colors.primary }]}>
          {actionLabel}
        </Text>
      </View>
      <Feather name="chevron-right" size={18} color={colors.mutedForeground} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
    backgroundColor: "rgba(10, 24, 16, 0.55)",
  },
  modal: {
    width: "100%",
    maxWidth: 520,
    padding: 18,
    gap: 14,
    borderWidth: 1,
    borderRadius: 24,
  },
  header: {
    minHeight: 38,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: { fontSize: 18, fontWeight: "700" },
  close: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  preview: {
    minHeight: 150,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    borderRadius: 18,
  },
  previewText: { fontSize: 13, fontWeight: "600" },
  instructions: { fontSize: 14, lineHeight: 20 },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 10 },
  action: {
    minHeight: 42,
    justifyContent: "center",
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  manualPreview: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderWidth: 1,
    borderRadius: 16,
  },
  pinIcon: { width: 40, height: 40, alignItems: "center", justifyContent: "center", borderRadius: 12 },
  manualCopy: { flex: 1, gap: 3 },
  manualLabel: { fontSize: 14, fontWeight: "700" },
  manualAction: { fontSize: 12, fontWeight: "600" },
});

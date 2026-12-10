import { Feather } from "@expo/vector-icons";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import MapView, { UrlTile, type Region } from "react-native-maps";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import type { Coordinates } from "@/lib/nearestEventLocations";

const MAP_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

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

function initialRegion(coordinate: Coordinates | null): Region {
  return {
    latitude: coordinate?.latitude ?? 0,
    longitude: coordinate?.longitude ?? 0,
    latitudeDelta: coordinate ? 0.018 : 100,
    longitudeDelta: coordinate ? 0.018 : 100,
  };
}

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
  const insets = useSafeAreaInsets();
  const mapRef = useRef<MapView>(null);
  const [region, setRegion] = useState(() => initialRegion(initialCoordinate));
  const [label, setLabel] = useState(initialLabel);

  useEffect(() => {
    if (!visible) return;
    const nextRegion = initialRegion(initialCoordinate);
    setRegion(nextRegion);
    setLabel(initialLabel);
    mapRef.current?.animateToRegion?.(nextRegion, 250);
  }, [initialCoordinate, initialLabel, visible]);

  const pinCoordinate = useMemo(
    () => ({ latitude: region.latitude, longitude: region.longitude }),
    [region.latitude, region.longitude],
  );
  const isLabelValid = label.trim().length >= 2;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onCancel}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        style={[styles.container, { backgroundColor: colors.background }]}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View
          style={[
            styles.header,
            {
              paddingTop: Math.max(insets.top, 12),
              borderBottomColor: colors.border,
              backgroundColor: colors.card,
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close map picker"
            testID="location-pin-cancel"
            onPress={onCancel}
            style={styles.closeButton}
          >
            <Feather name="x" size={22} color={colors.text} />
          </Pressable>
          <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
          <View style={styles.closeButton} />
        </View>

        <View style={styles.mapContainer} testID="location-pin-map">
          <MapView
            ref={mapRef}
            testID="location-pin-picker-map-surface"
            style={StyleSheet.absoluteFill}
            mapType="none"
            initialRegion={initialRegion(initialCoordinate)}
            onRegionChangeComplete={setRegion}
            accessibilityLabel="Move the map to choose a location"
          >
            <UrlTile
              urlTemplate={MAP_TILE_URL}
              maximumZ={19}
              tileSize={256}
              zIndex={-1}
            />
          </MapView>
          <View pointerEvents="none" style={styles.centerPin}>
            <Feather name="map-pin" size={42} color={colors.primary} />
          </View>
          <View
            pointerEvents="none"
            style={[styles.coordinateReadout, { backgroundColor: colors.card }]}
            testID="location-pin-coordinates"
          >
            <Text style={[styles.coordinateText, { color: colors.text }]}>
              {pinCoordinate.latitude.toFixed(5)}, {pinCoordinate.longitude.toFixed(5)}
            </Text>
          </View>
          <Text
            pointerEvents="none"
            style={[styles.attribution, { color: colors.text, backgroundColor: colors.card }]}
          >
            {attribution}
          </Text>
        </View>

        <View
          style={[
            styles.footer,
            {
              paddingBottom: Math.max(insets.bottom, 16),
              backgroundColor: colors.card,
              borderTopColor: colors.border,
            },
          ]}
        >
          <Text style={[styles.instructions, { color: colors.mutedForeground }]}>
            {instructions}
          </Text>
          <TextInput
            accessibilityLabel={labelPlaceholder}
            testID="location-pin-label"
            value={label}
            onChangeText={setLabel}
            placeholder={labelPlaceholder}
            placeholderTextColor={colors.mutedForeground}
            maxLength={200}
            returnKeyType="done"
            style={[
              styles.labelInput,
              {
                color: colors.text,
                backgroundColor: colors.background,
                borderColor: colors.border,
              },
            ]}
          />
          <Pressable
            accessibilityRole="button"
            testID="location-pin-confirm"
            disabled={!isLabelValid}
            onPress={() => {
              if (!isLabelValid) return;
              onConfirm({
                label: label.trim(),
                latitude: pinCoordinate.latitude,
                longitude: pinCoordinate.longitude,
              });
            }}
            style={[
              styles.confirmButton,
              {
                backgroundColor: isLabelValid ? colors.primary : colors.muted,
                opacity: isLabelValid ? 1 : 0.65,
              },
            ]}
          >
            <Feather name="check" size={17} color={colors.primaryForeground} />
            <Text style={[styles.confirmText, { color: colors.primaryForeground }]}>
              {confirmLabel}
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

type ManualPinPreviewProps = {
  latitude: number;
  longitude: number;
  label: string;
  actionLabel: string;
  attribution: string;
  onPress: () => void;
  testID?: string;
};

export function ManualPinPreview({
  latitude,
  longitude,
  label,
  actionLabel,
  attribution,
  onPress,
  testID = "manual-pin-map-preview",
}: ManualPinPreviewProps) {
  const colors = useColors();
  const mapRef = useRef<MapView>(null);
  const region = useMemo(
    () => ({
      latitude,
      longitude,
      latitudeDelta: 0.018,
      longitudeDelta: 0.018,
    }),
    [latitude, longitude],
  );

  useEffect(() => {
    mapRef.current?.animateToRegion?.(region, 0);
  }, [region]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${actionLabel}`}
      testID={testID}
      onPress={onPress}
      style={[
        styles.previewFrame,
        { borderColor: colors.border, backgroundColor: colors.card },
      ]}
    >
      <View pointerEvents="none" style={styles.previewMap}>
        <MapView
          ref={mapRef}
          testID={`${testID}-map`}
          style={StyleSheet.absoluteFill}
          mapType="none"
          initialRegion={region}
          scrollEnabled={false}
          zoomEnabled={false}
          rotateEnabled={false}
          pitchEnabled={false}
          toolbarEnabled={false}
          accessibilityLabel={`${label} map preview`}
        >
          <UrlTile
            urlTemplate={MAP_TILE_URL}
            maximumZ={19}
            tileSize={256}
            zIndex={-1}
          />
        </MapView>
        <View style={styles.previewPin}>
          <Feather name="map-pin" size={28} color={colors.primary} />
        </View>
        <Text
          style={[
            styles.previewAttribution,
            { color: colors.text, backgroundColor: colors.card },
          ]}
        >
          {attribution}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  closeButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 17, fontWeight: "700", textAlign: "center" },
  mapContainer: { flex: 1, overflow: "hidden" },
  centerPin: {
    position: "absolute",
    left: "50%",
    top: "50%",
    marginLeft: -21,
    marginTop: -38,
  },
  coordinateReadout: {
    position: "absolute",
    alignSelf: "center",
    top: 14,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 7,
    opacity: 0.94,
  },
  coordinateText: { fontSize: 12, fontWeight: "600" },
  attribution: {
    position: "absolute",
    right: 8,
    bottom: 6,
    overflow: "hidden",
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 2,
    fontSize: 9,
  },
  footer: {
    gap: 10,
    paddingHorizontal: 18,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  instructions: { fontSize: 13, lineHeight: 18 },
  labelInput: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  confirmButton: {
    minHeight: 48,
    borderRadius: 16,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmText: { fontSize: 15, fontWeight: "700" },
  previewFrame: {
    height: 112,
    borderWidth: 1,
    borderRadius: 16,
    overflow: "hidden",
  },
  previewMap: { flex: 1 },
  previewPin: {
    position: "absolute",
    left: "50%",
    top: "50%",
    marginLeft: -14,
    marginTop: -27,
  },
  previewAttribution: {
    position: "absolute",
    right: 5,
    bottom: 4,
    overflow: "hidden",
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 2,
    fontSize: 8,
  },
});

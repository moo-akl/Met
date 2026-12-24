import { Feather } from "@expo/vector-icons";
import { CameraView, useCameraPermissions } from "expo-camera";
import React, { useRef, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";

type Props = {
  visible: boolean;
  facing: "front" | "back";
  frame: "face" | "document";
  title: string;
  guide: string;
  permissionTitle: string;
  permissionBody: string;
  requestPermissionLabel: string;
  openSettingsLabel: string;
  captureLabel: string;
  captureErrorText: string;
  closeLabel: string;
  busy?: boolean;
  onClose: () => void;
  onCapture: (uri: string) => Promise<void>;
};

export function DatingVerificationCameraModal({
  visible,
  facing,
  frame,
  title,
  guide,
  permissionTitle,
  permissionBody,
  requestPermissionLabel,
  openSettingsLabel,
  captureLabel,
  captureErrorText,
  closeLabel,
  busy = false,
  onClose,
  onCapture,
}: Props) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [permission, requestPermission] = useCameraPermissions();
  const [capturing, setCapturing] = useState(false);
  const [captureFailed, setCaptureFailed] = useState(false);
  const cameraRef = useRef<CameraView>(null);

  const requestCameraAccess = async () => {
    if (permission?.canAskAgain === false) {
      await Linking.openSettings().catch(() => {});
      return;
    }
    await requestPermission();
  };

  const capturePhoto = async () => {
    if (!permission?.granted || !cameraRef.current || capturing || busy) return;
    setCaptureFailed(false);
    setCapturing(true);
    try {
      const picture = await cameraRef.current.takePictureAsync({
        quality: 0.88,
      });
      if (picture?.uri) await onCapture(picture.uri);
      else setCaptureFailed(true);
    } catch {
      setCaptureFailed(true);
    } finally {
      setCapturing(false);
    }
  };

  const frameWidth = Math.min(width * 0.84, frame === "face" ? 300 : 340);
  const frameStyle =
    frame === "face"
      ? {
          width: frameWidth,
          height: Math.min(height * 0.45, 370),
          borderRadius: 180,
        }
      : {
          width: frameWidth,
          aspectRatio: 1.58,
          borderRadius: 18,
        };
  const permissionReady = permission?.granted === true;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <View style={styles.screen}>
        {permissionReady ? (
          <>
            <CameraView
              ref={cameraRef}
              style={StyleSheet.absoluteFill}
              facing={facing}
              mode="picture"
            />
            <View pointerEvents="none" style={styles.shade}>
              <View
                style={[
                  styles.guideFrame,
                  frameStyle,
                  frame === "document" && styles.documentFrame,
                ]}
                testID={`dating-verification-camera-frame-${frame}`}
              />
            </View>
            <View
              pointerEvents="box-none"
              style={[styles.topBar, { paddingTop: insets.top + 14 }]}
            >
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel={closeLabel}
                hitSlop={12}
                testID="dating-verification-camera-close"
              >
                <Feather name="x" size={25} color="#FFFFFF" />
              </Pressable>
              <Text style={styles.title} numberOfLines={1}>
                {title}
              </Text>
              <View style={styles.closeSpacer} />
            </View>
            <View
              pointerEvents="none"
              style={[styles.guideWrap, { top: insets.top + 76 }]}
            >
              <Text style={styles.guideText}>{guide}</Text>
              {captureFailed ? (
                <Text accessibilityRole="alert" style={styles.captureError}>
                  {captureErrorText}
                </Text>
              ) : null}
            </View>
            <View style={[styles.footer, { paddingBottom: insets.bottom + 28 }]}>
              {busy || capturing ? (
                <View style={styles.shutterBusy}>
                  <ActivityIndicator color="#111111" />
                </View>
              ) : (
                <Pressable
                  onPress={() => void capturePhoto()}
                  accessibilityRole="button"
                  accessibilityLabel={captureLabel}
                  testID="dating-verification-camera-capture"
                  style={({ pressed }) => [
                    styles.shutter,
                    { opacity: pressed ? 0.78 : 1 },
                  ]}
                >
                  <View style={styles.shutterInner} />
                </Pressable>
              )}
            </View>
          </>
        ) : (
          <View
            style={[
              styles.permissionPanel,
              {
                backgroundColor: colors.background,
                paddingTop: insets.top + 28,
                paddingBottom: insets.bottom + 24,
              },
            ]}
          >
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={closeLabel}
              style={styles.permissionClose}
              testID="dating-verification-camera-close"
            >
              <Feather name="x" size={24} color={colors.foreground} />
            </Pressable>
            <View style={styles.permissionContent}>
              {permission ? (
                <Feather name="camera" size={34} color={colors.primary} />
              ) : (
                <ActivityIndicator color={colors.primary} />
              )}
              <Text style={[styles.permissionTitle, { color: colors.foreground }]}>
                {permissionTitle}
              </Text>
              <Text
                style={[
                  styles.permissionBody,
                  { color: colors.mutedForeground },
                ]}
              >
                {permissionBody}
              </Text>
              {permission ? (
                <Pressable
                  onPress={() => void requestCameraAccess()}
                  accessibilityRole="button"
                  testID="dating-verification-camera-request-permission"
                  style={[
                    styles.permissionButton,
                    { backgroundColor: colors.primary },
                  ]}
                >
                  <Text
                    style={[
                      styles.permissionButtonText,
                      { color: colors.primaryForeground },
                    ]}
                  >
                    {permission.canAskAgain
                      ? requestPermissionLabel
                      : openSettingsLabel}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#000000" },
  shade: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },
  guideFrame: {
    borderWidth: 3,
    borderColor: "#FFFFFF",
    backgroundColor: "transparent",
    shadowColor: "#000000",
    shadowOpacity: 0.25,
    shadowRadius: 12,
  },
  documentFrame: {
    borderWidth: 3,
  },
  topBar: {
    position: "absolute",
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 22,
  },
  title: {
    flex: 1,
    textAlign: "center",
    color: "#FFFFFF",
    fontFamily: "Inter_600SemiBold",
    fontSize: 16,
    marginHorizontal: 20,
  },
  closeSpacer: { width: 25 },
  guideWrap: {
    position: "absolute",
    left: 28,
    right: 28,
    alignItems: "center",
  },
  guideText: {
    overflow: "hidden",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: "rgba(0,0,0,0.42)",
    color: "#FFFFFF",
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    textAlign: "center",
  },
  captureError: {
    marginTop: 8,
    color: "#FFFFFF",
    fontFamily: "Inter_500Medium",
    fontSize: 13,
    textAlign: "center",
  },
  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
  },
  shutter: {
    width: 76,
    height: 76,
    borderWidth: 5,
    borderColor: "#FFFFFF",
    borderRadius: 38,
    alignItems: "center",
    justifyContent: "center",
  },
  shutterInner: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: "#FFFFFF",
  },
  shutterBusy: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  permissionPanel: { flex: 1, justifyContent: "center" },
  permissionClose: {
    position: "absolute",
    top: 20,
    right: 20,
    zIndex: 2,
    padding: 8,
  },
  permissionContent: {
    alignItems: "center",
    paddingHorizontal: 30,
    gap: 14,
  },
  permissionTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 22,
    textAlign: "center",
  },
  permissionBody: {
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
  },
  permissionButton: {
    minHeight: 48,
    alignSelf: "stretch",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    marginTop: 8,
  },
  permissionButtonText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
  },
});

import { Feather } from "@expo/vector-icons";
import * as ImageManipulator from "expo-image-manipulator";
import * as FileSystem from "expo-file-system/legacy";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useQueryClient } from "@tanstack/react-query";

import {
  getGetDatingPhotoVerificationQueryKey,
  useCancelDatingPhotoVerification,
  useGetDatingPhotoVerification,
  useSubmitDatingPhotoVerification,
} from "@workspace/api-client-react";
import { useT } from "@/lib/i18n";
import { type useColors } from "@/hooks/useColors";
import { DatingVerificationCameraModal } from "@/components/DatingVerificationCameraModal";

type Colors = ReturnType<typeof useColors>;

export function DatingPhotoVerificationCard({
  colors,
  enabled,
}: {
  colors: Colors;
  enabled: boolean;
}) {
  const { t } = useT();
  const queryClient = useQueryClient();
  const statusQuery = useGetDatingPhotoVerification({
    query: {
      enabled,
      staleTime: 15_000,
      refetchInterval: 30_000,
      refetchIntervalInBackground: false,
    },
  });
  const submitMutation = useSubmitDatingPhotoVerification();
  const cancelMutation = useCancelDatingPhotoVerification();
  const [modalOpen, setModalOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [consentGiven, setConsentGiven] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const cameraOpenTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (cameraOpenTimer.current) clearTimeout(cameraOpenTimer.current);
    },
    [],
  );

  const status = statusQuery.data?.status ?? "not_started";
  const isPending =
    status === "pending" ||
    statusQuery.isLoading ||
    submitMutation.isPending ||
    cancelMutation.isPending;
  const statusLabel = (() => {
    switch (status) {
      case "pending":
        return t("dating.photoVerificationPending");
      case "approved":
        return t("dating.photoVerificationApproved");
      case "rejected":
        return t("dating.photoVerificationRejected");
      case "cancelled":
        return t("dating.photoVerificationCancelled");
      case "stale":
        return t("dating.photoVerificationStale");
      default:
        return t("dating.photoVerificationNotStarted");
    }
  })();

  const refreshStatus = async () => {
    await queryClient.invalidateQueries({
      queryKey: getGetDatingPhotoVerificationQueryKey(),
    });
  };

  const openCamera = () => {
    setCaptureError(null);
    // Dismiss the consent sheet before opening the native camera modal.
    // Stacking two native modals can leave the camera button appearing inert,
    // especially when this card is already inside the Settings modal.
    setModalOpen(false);
    if (cameraOpenTimer.current) clearTimeout(cameraOpenTimer.current);
    cameraOpenTimer.current = setTimeout(() => {
      setCameraOpen(true);
      cameraOpenTimer.current = null;
    }, 350);
  };

  const submitSelfie = async (uri: string) => {
    let processedUri: string | null = null;
    try {
      const selfie = await ImageManipulator.manipulateAsync(
        uri,
        [{ resize: { width: 1280 } }],
        {
          compress: 0.78,
          format: ImageManipulator.SaveFormat.JPEG,
          base64: true,
        },
      );
      processedUri = selfie.uri;
      if (!selfie.base64) throw new Error("Selfie encoding failed");

      await submitMutation.mutateAsync({
        data: { base64: selfie.base64, consent: true },
      });
      setCameraOpen(false);
      setModalOpen(false);
      setConsentGiven(false);
      await refreshStatus();
      Alert.alert(
        t("dating.photoVerificationSubmittedTitle"),
        t("dating.photoVerificationSubmittedBody"),
      );
    } catch {
      setCameraOpen(false);
      setCaptureError(t("dating.photoVerificationCaptureFailed"));
      cameraOpenTimer.current = setTimeout(() => {
        setModalOpen(true);
        cameraOpenTimer.current = null;
      }, 350);
    } finally {
      await Promise.all(
        [uri, processedUri]
          .filter((value): value is string => Boolean(value))
          .map((value) =>
            FileSystem.deleteAsync(value, { idempotent: true }).catch(() => {}),
          ),
      );
    }
  };

  const cancelRequest = () => {
    Alert.alert(
      t("dating.photoVerificationCancelTitle"),
      t("dating.photoVerificationCancelBody"),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("dating.photoVerificationCancelRequest"),
          style: "destructive",
          onPress: async () => {
            try {
              await cancelMutation.mutateAsync();
              await refreshStatus();
            } catch {
              Alert.alert(
                t("dating.photoVerificationCleanupPendingTitle"),
                t("dating.photoVerificationCleanupPendingBody"),
              );
              await refreshStatus();
            }
          },
        },
      ],
    );
  };

  return (
    <>
      <View
        testID="dating-photo-verification-card"
        style={{
          marginTop: 8,
          marginBottom: 12,
          marginHorizontal: 4,
          padding: 16,
          gap: 12,
          borderRadius: 20,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.card,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View
            style={{
              width: 42,
              height: 42,
              borderRadius: 21,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor:
                status === "approved" ? `${colors.primary}20` : colors.muted,
            }}
          >
            <Feather
              name={status === "approved" ? "user-check" : "camera"}
              size={19}
              color={
                status === "approved" ? colors.primary : colors.mutedForeground
              }
            />
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text
              style={{
                color: colors.foreground,
                fontFamily: "Inter_600SemiBold",
                fontSize: 15,
              }}
            >
              {t("dating.photoVerificationTitle")}
            </Text>
            <Text
              style={{
                color: status === "approved" ? colors.primary : colors.mutedForeground,
                fontFamily: "Inter_500Medium",
                fontSize: 13,
              }}
              accessibilityLiveRegion="polite"
            >
              {statusQuery.isLoading ? t("common.loading") : statusLabel}
            </Text>
          </View>
          {status === "approved" ? (
            <Feather name="check-circle" size={20} color={colors.primary} />
          ) : null}
        </View>

        <Text
          style={{
            color: colors.mutedForeground,
            fontFamily: "Inter_400Regular",
            fontSize: 13,
            lineHeight: 19,
          }}
        >
          {t("dating.photoVerificationSettingsDescription")}
        </Text>
        {status === "rejected" && statusQuery.data?.reason ? (
          <Text
            style={{
              color: colors.foreground,
              fontFamily: "Inter_500Medium",
              fontSize: 13,
              lineHeight: 19,
            }}
          >
            {t("dating.photoVerificationReviewNote", {
              reason: statusQuery.data.reason,
            })}
          </Text>
        ) : null}

        {statusQuery.isError ? (
          <Pressable
            onPress={() => void statusQuery.refetch()}
            accessibilityRole="button"
            style={{ alignSelf: "flex-start", paddingVertical: 4 }}
          >
            <Text
              style={{
                color: colors.primary,
                fontFamily: "Inter_600SemiBold",
                fontSize: 13,
              }}
            >
              {t("common.retry")}
            </Text>
          </Pressable>
        ) : null}

        {status === "pending" ? (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text
                style={{
                  color: colors.mutedForeground,
                  fontFamily: "Inter_400Regular",
                  fontSize: 12,
                }}
              >
                {t("dating.photoVerificationWaiting")}
              </Text>
            </View>
            <Pressable onPress={cancelRequest} accessibilityRole="button">
              <Text
                style={{
                  color: colors.destructive,
                  fontFamily: "Inter_600SemiBold",
                  fontSize: 13,
                }}
              >
                {t("dating.photoVerificationCancelRequest")}
              </Text>
            </Pressable>
          </View>
        ) : statusQuery.data?.canSubmit ? (
          <View style={{ gap: 10 }}>
            <Pressable
              onPress={() => {
                setConsentGiven(false);
                setCaptureError(null);
                setModalOpen(true);
              }}
              disabled={isPending}
              accessibilityRole="button"
              testID="dating-photo-verification-start"
              style={{
                minHeight: 44,
                borderRadius: 14,
                backgroundColor: colors.primary,
                alignItems: "center",
                justifyContent: "center",
                opacity: isPending ? 0.6 : 1,
              }}
            >
              <Text
                style={{
                  color: colors.primaryForeground,
                  fontFamily: "Inter_600SemiBold",
                  fontSize: 14,
                }}
              >
                {status === "rejected" || status === "stale"
                  ? t("dating.photoVerificationResubmit")
                  : t("dating.photoVerificationStart")}
              </Text>
            </Pressable>
            {statusQuery.data?.canCancel ? (
              <Pressable
                onPress={cancelRequest}
                accessibilityRole="button"
                style={{ alignSelf: "center", paddingVertical: 2 }}
              >
                <Text
                  style={{
                    color: colors.destructive,
                    fontFamily: "Inter_600SemiBold",
                    fontSize: 13,
                  }}
                >
                  {t("dating.photoVerificationCancelRequest")}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>

      <Modal
        visible={modalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setModalOpen(false)}
      >
        <View
          style={{
            flex: 1,
            justifyContent: "flex-end",
            backgroundColor: "rgba(0,0,0,0.52)",
          }}
        >
          <View
            style={{
              maxHeight: "92%",
              borderTopLeftRadius: 28,
              borderTopRightRadius: 28,
              backgroundColor: colors.background,
              padding: 22,
              paddingBottom: 28,
              gap: 16,
            }}
          >
            <ScrollView
              contentContainerStyle={{ gap: 14 }}
              showsVerticalScrollIndicator={false}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <View
                  style={{
                    width: 46,
                    height: 46,
                    borderRadius: 23,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: `${colors.primary}20`,
                  }}
                >
                  <Feather name="camera" size={21} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      color: colors.foreground,
                      fontFamily: "Inter_700Bold",
                      fontSize: 19,
                    }}
                  >
                    {t("dating.photoVerificationModalTitle")}
                  </Text>
                </View>
                <Pressable
                  onPress={() => setModalOpen(false)}
                  accessibilityRole="button"
                  accessibilityLabel={t("common.close")}
                  hitSlop={10}
                >
                  <Feather name="x" size={22} color={colors.mutedForeground} />
                </Pressable>
              </View>

              <Text
                style={{
                  color: colors.foreground,
                  fontFamily: "Inter_400Regular",
                  fontSize: 14,
                  lineHeight: 21,
                }}
              >
                {t("dating.photoVerificationInstructions")}
              </Text>
              <View
                style={{
                  padding: 14,
                  borderRadius: 16,
                  backgroundColor: colors.muted,
                  gap: 6,
                }}
              >
                <Text
                  style={{
                    color: colors.foreground,
                    fontFamily: "Inter_600SemiBold",
                    fontSize: 13,
                  }}
                >
                  {t("dating.photoVerificationPrivacyTitle")}
                </Text>
                <Text
                  style={{
                    color: colors.mutedForeground,
                    fontFamily: "Inter_400Regular",
                    fontSize: 13,
                    lineHeight: 19,
                  }}
                >
                  {t("dating.photoVerificationPrivacy")}
                </Text>
              </View>

              <Pressable
                onPress={() => setConsentGiven((current) => !current)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: consentGiven }}
                testID="dating-photo-verification-consent"
                style={{
                  flexDirection: "row",
                  alignItems: "flex-start",
                  gap: 10,
                  paddingVertical: 4,
                }}
              >
                <View
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 6,
                    borderWidth: 1.5,
                    borderColor: consentGiven ? colors.primary : colors.border,
                    backgroundColor: consentGiven ? colors.primary : "transparent",
                    alignItems: "center",
                    justifyContent: "center",
                    marginTop: 1,
                  }}
                >
                  {consentGiven ? (
                    <Feather name="check" size={15} color={colors.primaryForeground} />
                  ) : null}
                </View>
                <Text
                  style={{
                    flex: 1,
                    color: colors.foreground,
                    fontFamily: "Inter_500Medium",
                    fontSize: 13,
                    lineHeight: 19,
                  }}
                >
                  {t("dating.photoVerificationConsent")}
                </Text>
              </Pressable>

              {captureError ? (
                <Text
                  accessibilityRole="alert"
                  style={{
                    color: colors.destructive,
                    fontFamily: "Inter_500Medium",
                    fontSize: 13,
                    lineHeight: 19,
                  }}
                >
                  {captureError}
                </Text>
              ) : null}
            </ScrollView>

            <Pressable
              onPress={() => void openCamera()}
              disabled={!consentGiven || submitMutation.isPending}
              accessibilityRole="button"
              testID="dating-photo-verification-capture"
              style={{
                minHeight: 50,
                borderRadius: 16,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: colors.primary,
                opacity: consentGiven && !submitMutation.isPending ? 1 : 0.45,
              }}
            >
              {submitMutation.isPending ? (
                <ActivityIndicator color={colors.primaryForeground} />
              ) : (
                <Text
                  style={{
                    color: colors.primaryForeground,
                    fontFamily: "Inter_600SemiBold",
                    fontSize: 15,
                  }}
                >
                  {t("dating.photoVerificationOpenCamera")}
                </Text>
              )}
            </Pressable>
            <Pressable
              onPress={() => setModalOpen(false)}
              disabled={submitMutation.isPending}
              style={{ minHeight: 38, alignItems: "center", justifyContent: "center" }}
            >
              <Text
                style={{
                  color: colors.mutedForeground,
                  fontFamily: "Inter_600SemiBold",
                  fontSize: 14,
                }}
              >
                {t("common.cancel")}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      <DatingVerificationCameraModal
        visible={cameraOpen}
        facing="front"
        frame="face"
        title={t("dating.photoVerificationModalTitle")}
        guide={t("dating.photoVerificationFaceFrameGuide")}
        permissionTitle={t("dating.photoVerificationCameraPermissionTitle")}
        permissionBody={t("dating.photoVerificationCameraPermissionBody")}
        requestPermissionLabel={t("dating.photoVerificationOpenCamera")}
        openSettingsLabel={t("dating.photoVerificationOpenSettings")}
        captureLabel={t("profile.takePhoto")}
        captureErrorText={t("dating.photoVerificationCaptureFailed")}
        closeLabel={t("common.close")}
        busy={submitMutation.isPending}
        onClose={() => setCameraOpen(false)}
        onCapture={submitSelfie}
      />
    </>
  );
}

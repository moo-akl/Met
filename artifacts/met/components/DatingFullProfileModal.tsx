import { Feather } from "@expo/vector-icons";
import { DatingCandidate } from "@workspace/api-client-react";
import { Image } from "expo-image";
import React, { useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";

import { useColors } from "@/hooks/useColors";
import { DatingTrustScore } from "@/components/DatingTrustScore";

type Props = {
  candidate: Omit<
    DatingCandidate,
    "approximateDistanceKm" | "isSpotlight"
  > & {
    approximateDistanceKm?: number;
  };
  trustScore?: number;
  reviewCount?: number;
  t: (key: string, options?: Record<string, unknown>) => string;
  topInset: number;
  bottomInset: number;
  disabled: boolean;
  previewMode?: boolean;
  embedded?: boolean;
  onClose: () => void;
  onSwipe?: (direction: "like" | "pass") => void;
};

export function DatingFullProfileModal({
  candidate,
  trustScore,
  reviewCount,
  t,
  topInset,
  bottomInset,
  disabled,
  previewMode = false,
  embedded = false,
  onClose,
  onSwipe,
}: Props) {
  const colors = useColors();
  const { height: windowHeight } = useWindowDimensions();
  const [showTrustInfo, setShowTrustInfo] = useState(false);
  const photoHeight = Math.min(Math.max(windowHeight * 0.5, 320), 480);
  const photoUrls =
    candidate.photoUrls?.length > 0
      ? candidate.photoUrls
      : candidate.photoUrl
        ? [candidate.photoUrl]
        : [];

  const content = (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <View style={[styles.header, { paddingTop: Math.max(topInset, 12) + 6 }]}>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t("common.close")}
            style={[styles.close, { backgroundColor: colors.card }]}
          >
            <Feather name="x" size={21} color={colors.foreground} />
          </Pressable>
          <Text
            testID="dating-full-profile-title"
            style={[styles.headerTitle, { color: colors.foreground }]}
          >
            {previewMode ? t("dating.previewProfile") : t("dating.profile")}
          </Text>
          <View style={styles.close} />
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.firstPhotoSection} testID="dating-full-profile-intro">
            {photoUrls.length > 0 ? (
              <View style={{ position: "relative" }}>
                <Image
                  testID="dating-full-profile-first-photo"
                  source={{ uri: photoUrls[0] }}
                  style={[styles.photo, { height: photoHeight }]}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  accessibilityLabel={t("dating.fullProfilePhoto", {
                    current: 1,
                    total: photoUrls.length,
                  })}
                />
                {candidate.isPhotoVerified ? (
                  <View
                    accessible
                    accessibilityLabel={t("dating.photoVerifiedBadge")}
                    testID="dating-full-profile-photo-verified"
                    style={styles.photoVerifiedBadge}
                  >
                    <Feather name="check" size={16} color="#FFFFFF" />
                  </View>
                ) : null}
                {candidate.isGovernmentIdReviewed ? (
                  <View
                    accessible
                    accessibilityLabel={t("dating.governmentIdVerificationBadge")}
                    testID="dating-full-profile-government-id-reviewed"
                    style={styles.governmentIdBadge}
                  >
                    <Feather name="shield" size={13} color="#FFFFFF" />
                    <Text style={styles.governmentIdBadgeText}>
                      {t("dating.governmentIdVerificationBadge")}
                    </Text>
                  </View>
                ) : null}
              </View>
            ) : (
              <View style={[styles.photoPlaceholder, { backgroundColor: colors.muted, height: photoHeight }]}>
                <Feather name="user" size={74} color={colors.mutedForeground} />
              </View>
            )}
            {candidate.bio ? (
              <Text
                testID="dating-full-profile-bio"
                style={[styles.bio, { color: colors.foreground }]}
              >
                {candidate.bio}
              </Text>
            ) : null}
            {trustScore !== undefined && reviewCount !== undefined ? (
              <View style={styles.trustSection}>
                <DatingTrustScore
                  score={trustScore}
                  reviewCount={reviewCount}
                  t={t}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("dating.trustProfileLearn")}
                  accessibilityState={{ expanded: showTrustInfo }}
                  onPress={() => setShowTrustInfo((expanded) => !expanded)}
                  style={styles.trustInfoToggle}
                  testID="dating-trust-info-toggle"
                >
                  <Feather name="info" size={15} color={colors.primary} />
                  <Text style={[styles.trustInfoLink, { color: colors.primary }]}>
                    {t("dating.trustProfileLearn")}
                  </Text>
                  <Feather
                    name={showTrustInfo ? "chevron-up" : "chevron-down"}
                    size={15}
                    color={colors.primary}
                  />
                </Pressable>
                {showTrustInfo ? (
                  <View
                    style={[
                      styles.trustInfoPanel,
                      {
                        backgroundColor: colors.card,
                        borderColor: colors.border,
                      },
                    ]}
                    testID="dating-trust-info-panel"
                  >
                    <Text style={[styles.trustInfoText, { color: colors.foreground }]}>
                      {t("dating.trustProfileExplanation")}
                    </Text>
                    <Text style={[styles.trustInfoText, { color: colors.mutedForeground }]}>
                      {t("dating.trustProfileVerification")}
                    </Text>
                    {reviewCount === 0 ? (
                      <Text style={[styles.trustInfoText, { color: colors.mutedForeground }]}>
                        {t("dating.trustProfileNoReviews")}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>

          {photoUrls.slice(1).map((photoUrl, index) => (
            <Image
              key={`${candidate.uid}-full-photo-${index + 1}`}
              testID={`dating-full-profile-photo-${index + 1}`}
              source={{ uri: photoUrl }}
              style={[styles.photo, { height: photoHeight }]}
              contentFit="cover"
              cachePolicy="memory-disk"
              accessibilityLabel={t("dating.fullProfilePhoto", {
                current: index + 2,
                total: photoUrls.length,
              })}
            />
          ))}

          <View style={styles.details}>
            <View style={styles.titleRow}>
              <Text style={[styles.name, { color: colors.foreground }]}>
                {candidate.displayName}, {candidate.age}
              </Text>
              {!previewMode && candidate.approximateDistanceKm != null ? (
                <Text style={[styles.distance, { color: colors.mutedForeground }]}>
                  {candidate.distanceOver100Km
                    ? t("dating.distanceOver100")
                    : t("dating.aboutDistance", {
                        count: candidate.approximateDistanceKm,
                      })}
                </Text>
              ) : null}
            </View>
            {candidate.interests.length > 0 ? (
              <View style={styles.interests}>
                {candidate.interests.map((interest) => (
                  <Text
                    key={interest}
                    style={[
                      styles.interest,
                      { color: colors.foreground, backgroundColor: colors.muted },
                    ]}
                  >
                    {interest}
                  </Text>
                ))}
              </View>
            ) : null}
            {candidate.prompts?.map((prompt) => (
              <View
                key={`${candidate.uid}-${prompt.questionId}`}
                style={[
                  styles.prompt,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.promptQuestion, { color: colors.primary }]}>
                  {t(`dating.prompts.${prompt.questionId}`)}
                </Text>
                <Text style={[styles.promptAnswer, { color: colors.foreground }]}>
                  {prompt.answer}
                </Text>
              </View>
            ))}
          </View>
        </ScrollView>

        {!previewMode && onSwipe ? (
          <View
            style={[
              styles.actions,
              {
                paddingBottom: Math.max(bottomInset, 12) + 10,
              },
            ]}
          >
            <Pressable
              onPress={() => onSwipe("pass")}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel={t("dating.pass")}
              testID="dating-full-profile-pass"
              style={({ pressed }) => [
                styles.action,
                {
                  opacity: disabled || pressed ? 0.65 : 1,
                },
              ]}
            >
              <Feather name="x" size={34} color={colors.destructive} />
            </Pressable>
            <Pressable
              onPress={() => onSwipe("like")}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel={t("dating.like")}
              testID="dating-full-profile-like"
              style={({ pressed }) => [
                styles.action,
                {
                  opacity: disabled || pressed ? 0.65 : 1,
                },
              ]}
            >
              <Feather name="heart" size={30} color={colors.primary} />
            </Pressable>
          </View>
        ) : null}
    </View>
  );

  if (embedded) return content;

  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      {content}
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  close: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 14, gap: 14, paddingBottom: 22 },
  firstPhotoSection: { gap: 14 },
  photo: { width: "100%", height: 380, borderRadius: 22 },
  photoVerifiedBadge: {
    position: "absolute",
    top: 14,
    left: 14,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#14804A",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.92)",
    alignItems: "center",
    justifyContent: "center",
  },
  governmentIdBadge: {
    position: "absolute",
    top: 14,
    right: 14,
    borderRadius: 15,
    paddingHorizontal: 10,
    paddingVertical: 7,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#14804A",
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.92)",
  },
  governmentIdBadgeText: {
    color: "#FFFFFF",
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
  },
  photoPlaceholder: {
    width: "100%",
    height: 380,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  trustSection: { gap: 4 },
  trustInfoToggle: {
    minHeight: 40,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 4,
  },
  trustInfoLink: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
  },
  trustInfoPanel: {
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    padding: 12,
  },
  trustInfoText: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 19,
  },
  details: { gap: 14, paddingHorizontal: 4 },
  titleRow: { gap: 4 },
  name: { fontFamily: "Inter_700Bold", fontSize: 28, lineHeight: 34 },
  distance: { fontFamily: "Inter_500Medium", fontSize: 12 },
  bio: { fontFamily: "Inter_400Regular", fontSize: 16, lineHeight: 24 },
  interests: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  interest: {
    overflow: "hidden",
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
    fontFamily: "Inter_500Medium",
    fontSize: 12,
  },
  prompt: { borderWidth: 1, borderRadius: 18, padding: 16, gap: 8 },
  promptQuestion: { fontFamily: "Inter_600SemiBold", fontSize: 11 },
  promptAnswer: { fontFamily: "Inter_500Medium", fontSize: 16, lineHeight: 23 },
  actions: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 24,
    paddingTop: 12,
  },
  action: {
    width: 58,
    height: 58,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
  },
});

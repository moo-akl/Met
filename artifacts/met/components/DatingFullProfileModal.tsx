import { Feather } from "@expo/vector-icons";
import { DatingCandidate } from "@workspace/api-client-react";
import { Image } from "expo-image";
import React from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { useColors } from "@/hooks/useColors";
import { DatingTrustScore } from "@/components/DatingTrustScore";

type Props = {
  candidate: DatingCandidate;
  trustScore?: number;
  reviewCount?: number;
  t: (key: string, options?: Record<string, unknown>) => string;
  topInset: number;
  bottomInset: number;
  disabled: boolean;
  onClose: () => void;
  onSwipe: (direction: "like" | "pass") => void;
};

export function DatingFullProfileModal({
  candidate,
  trustScore,
  reviewCount,
  t,
  topInset,
  bottomInset,
  disabled,
  onClose,
  onSwipe,
}: Props) {
  const colors = useColors();
  const photoUrls =
    candidate.photoUrls?.length > 0
      ? candidate.photoUrls
      : candidate.photoUrl
        ? [candidate.photoUrl]
        : [];

  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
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
          <Text style={[styles.headerTitle, { color: colors.foreground }]}>
            {t("dating.profile")}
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
              <Image
                testID="dating-full-profile-first-photo"
                source={{ uri: photoUrls[0] }}
                style={styles.photo}
                contentFit="cover"
                cachePolicy="memory-disk"
                accessibilityLabel={t("dating.fullProfilePhoto", {
                  current: 1,
                  total: photoUrls.length,
                })}
              />
            ) : (
              <View style={[styles.photoPlaceholder, { backgroundColor: colors.muted }]}>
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
              <DatingTrustScore
                score={trustScore}
                reviewCount={reviewCount}
                t={t}
              />
            ) : null}
          </View>

          {photoUrls.slice(1).map((photoUrl, index) => (
            <Image
              key={`${candidate.uid}-full-photo-${index + 1}`}
              testID={`dating-full-profile-photo-${index + 1}`}
              source={{ uri: photoUrl }}
              style={styles.photo}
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
              <Text style={[styles.distance, { color: colors.mutedForeground }]}>
                {t("dating.aboutDistance", {
                  count: candidate.approximateDistanceKm,
                })}
              </Text>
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

        <View
          style={[
            styles.actions,
            {
              backgroundColor: colors.background,
              borderTopColor: colors.border,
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
              styles.pass,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                opacity: disabled || pressed ? 0.65 : 1,
              },
            ]}
          >
            <Feather name="x" size={28} color={colors.mutedForeground} />
          </Pressable>
          <Pressable
            onPress={() => onSwipe("like")}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={t("dating.like")}
            testID="dating-full-profile-like"
            style={({ pressed }) => [
              styles.action,
              styles.like,
              {
                backgroundColor: colors.primary,
                opacity: disabled || pressed ? 0.65 : 1,
              },
            ]}
          >
            <Feather name="heart" size={27} color={colors.primaryForeground} />
          </Pressable>
        </View>
      </View>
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
  photoPlaceholder: {
    width: "100%",
    height: 380,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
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
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  action: {
    width: 62,
    height: 62,
    borderRadius: 31,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  pass: { width: 58, height: 58, borderRadius: 29 },
  like: { width: 66, height: 66, borderRadius: 33 },
});

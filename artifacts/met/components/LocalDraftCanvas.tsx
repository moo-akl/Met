import { Feather } from "@expo/vector-icons";
import React, { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { useColors } from "@/hooks/useColors";
import { useT } from "@/lib/i18n";
import {
  makeLocalActivityDraft,
  type LocalActivityDraft,
} from "@/lib/localActivityDraft";

type Props = {
  kind: "plan" | "hangout" | "venue";
  activityLabel: string;
  audienceLabel: string;
  dateLabel: string;
  description: string;
  locationLabel?: string;
  onApplyDraft: (draft: LocalActivityDraft) => void;
  onTitleChange: (value: string) => void;
  showDraftHelper: boolean;
  title: string;
  titleError?: string;
  titleErrorTestID?: string;
  titleLabel: string;
  titleTestID: string;
};

export default function LocalDraftCanvas({
  kind,
  activityLabel,
  audienceLabel,
  dateLabel,
  description,
  locationLabel,
  onApplyDraft,
  onTitleChange,
  showDraftHelper,
  title,
  titleError,
  titleErrorTestID = "activity-title-error",
  titleLabel,
  titleTestID,
}: Props) {
  const colors = useColors();
  const { t } = useT();
  const [idea, setIdea] = useState("");
  const [status, setStatus] = useState("");
  const [dateCue, setDateCue] = useState("");
  const [placeCue, setPlaceCue] = useState("");
  const [helperCollapsed, setHelperCollapsed] = useState(false);

  const createDraft = () => {
    const draft = makeLocalActivityDraft(idea);
    if (!draft.title) {
      setStatus(t("tabs.events.localDraftEmpty"));
      setDateCue("");
      setPlaceCue("");
      return;
    }

    onApplyDraft(draft);
    setStatus(t("tabs.events.localDraftReady"));
    setDateCue(draft.dateCue ?? "");
    setPlaceCue(draft.placeCue ?? "");
    setHelperCollapsed(true);
  };

  return (
    <View style={styles.container}>
      {showDraftHelper && !helperCollapsed ? (
        <View
          style={[
            styles.helperCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
          testID="local-draft-helper"
        >
          <View style={styles.helperHeading}>
            <View
              style={[
                styles.sparkleMark,
                { backgroundColor: colors.primarySoft },
              ]}
            >
              <Feather name="star" size={16} color={colors.primary} />
            </View>
            <View style={styles.helperCopy}>
              <Text style={[styles.helperTitle, { color: colors.text }]}>
                {t("tabs.events.localDraftTitle")}
              </Text>
              <Text style={[styles.helperSubtitle, { color: colors.mutedForeground }]}>
                {t("tabs.events.localDraftSubtitle")}
              </Text>
            </View>
            <Text
              style={[
                styles.localBadge,
                {
                  color: colors.primary,
                  borderColor: colors.border,
                  backgroundColor: colors.primarySoft,
                },
              ]}
            >
              {t("tabs.events.localDraftBadge")}
            </Text>
          </View>
          <TextInput
            accessibilityLabel={t("tabs.events.localDraftTitle")}
            testID="local-draft-idea"
            value={idea}
            onChangeText={(value) => {
              setIdea(value);
              setStatus("");
              setDateCue("");
              setPlaceCue("");
            }}
            placeholder={t("tabs.events.localDraftPlaceholder")}
            placeholderTextColor={colors.mutedForeground}
            maxLength={240}
            multiline
            textAlignVertical="top"
            style={[
              styles.ideaInput,
              {
                color: colors.text,
                borderColor: colors.border,
                backgroundColor: colors.background,
              },
            ]}
          />
          <View style={styles.helperActions}>
            <Text style={[styles.privacyHint, { color: colors.mutedForeground }]}>
              {t("tabs.events.localDraftPrivacy")}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("tabs.events.localDraftAction")}
              testID="local-draft-apply"
              onPress={createDraft}
              style={({ pressed }) => [
                styles.draftButton,
                {
                  backgroundColor: colors.primarySoft,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <Feather name="star" size={15} color={colors.primary} />
              <Text style={[styles.draftButtonText, { color: colors.primary }]}>
                {t("tabs.events.localDraftAction")}
              </Text>
            </Pressable>
          </View>
          {status ? (
            <Text
              accessibilityLiveRegion="polite"
              testID="local-draft-status"
              style={[
                styles.status,
                { color: status === t("tabs.events.localDraftReady") ? colors.primary : colors.destructive },
              ]}
            >
              {status}
            </Text>
          ) : null}
          {dateCue || placeCue ? (
            <View
              style={[
                styles.cueBox,
                {
                  backgroundColor: colors.primarySoft,
                  borderLeftColor: colors.primary,
                },
              ]}
            >
              {dateCue ? (
                <Text style={[styles.cueText, { color: colors.mutedForeground }]}>
                  {t("tabs.events.localDraftDateCue", { date: dateCue })}
                </Text>
              ) : null}
              {placeCue ? (
                <Text style={[styles.cueText, { color: colors.mutedForeground }]}>
                  {t("tabs.events.localDraftPlaceCue", { place: placeCue })}
                </Text>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}
      {showDraftHelper && helperCollapsed ? (
        <View style={styles.collapsedFeedback}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("tabs.events.localDraftEdit")}
            testID="local-draft-edit"
            onPress={() => setHelperCollapsed(false)}
            style={({ pressed }) => [
              styles.editIdea,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                opacity: pressed ? 0.72 : 1,
              },
            ]}
          >
            <Feather name="edit-3" size={14} color={colors.primary} />
            <Text style={[styles.editIdeaText, { color: colors.primary }]}>
              {t("tabs.events.localDraftEdit")}
            </Text>
            <Feather name="chevron-down" size={14} color={colors.mutedForeground} />
          </Pressable>
          {status ? (
            <Text
              accessibilityLiveRegion="polite"
              testID="local-draft-status"
              style={[styles.status, { color: colors.primary }]}
            >
              {status}
            </Text>
          ) : null}
          {dateCue || placeCue ? (
            <View
              testID="local-draft-cues"
              style={[
                styles.cueBox,
                {
                  backgroundColor: colors.primarySoft,
                  borderLeftColor: colors.primary,
                },
              ]}
            >
              {dateCue ? (
                <Text style={[styles.cueText, { color: colors.mutedForeground }]}>
                  {t("tabs.events.localDraftDateCue", { date: dateCue })}
                </Text>
              ) : null}
              {placeCue ? (
                <Text style={[styles.cueText, { color: colors.mutedForeground }]}>
                  {t("tabs.events.localDraftPlaceCue", { place: placeCue })}
                </Text>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}

      <View
        style={[
          styles.previewCard,
          { backgroundColor: colors.primarySoft, borderColor: colors.border },
        ]}
        testID="live-invite-preview"
      >
        <View style={styles.previewTop}>
          <Text style={[styles.previewLabel, { color: colors.mutedForeground }]}>
            {t("tabs.events.localDraftPreview")}
          </Text>
          <View
            style={[
              styles.activityPill,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Feather
              name={kind === "hangout" ? "users" : kind === "venue" ? "calendar" : "lock"}
              size={12}
              color={colors.primary}
            />
            <Text style={[styles.activityPillText, { color: colors.text }]}>
              {activityLabel}
            </Text>
          </View>
        </View>
        <Text style={[styles.titleLabel, { color: colors.mutedForeground }]}>
          {titleLabel}
        </Text>
        <TextInput
          accessibilityLabel={titleLabel}
          testID={titleTestID}
          value={title}
          onChangeText={onTitleChange}
          placeholder={titleLabel}
          placeholderTextColor={colors.mutedForeground}
          maxLength={120}
          returnKeyType="done"
          style={[
            styles.titleInput,
            {
              color: colors.text,
              borderBottomColor: colors.border,
            },
          ]}
        />
        {titleError ? (
          <Text
            accessibilityRole="alert"
            testID={titleErrorTestID}
            style={[styles.fieldError, { color: colors.destructive }]}
          >
            {titleError}
          </Text>
        ) : null}
        <View style={styles.metaRow}>
          <Feather name="clock" size={14} color={colors.primary} />
          <Text style={[styles.metaText, { color: colors.text }]}>{dateLabel}</Text>
        </View>
        {locationLabel ? (
          <View style={styles.metaRow}>
            <Feather name="map-pin" size={14} color={colors.primary} />
            <Text style={[styles.metaText, { color: colors.text }]}>
              {locationLabel}
            </Text>
          </View>
        ) : null}
        {description.trim() ? (
          <Text
            numberOfLines={3}
            style={[styles.description, { color: colors.mutedForeground }]}
          >
            {description.trim()}
          </Text>
        ) : null}
        <View
          style={[
            styles.audienceNote,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Feather
            name={kind === "hangout" ? "users" : kind === "venue" ? "calendar" : "shield"}
            size={14}
            color={colors.primary}
          />
          <Text style={[styles.audienceText, { color: colors.mutedForeground }]}>
            {audienceLabel}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  helperCard: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    gap: 9,
  },
  editIdea: {
    minHeight: 38,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 11,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  collapsedFeedback: { gap: 6 },
  editIdeaText: { flex: 1, fontSize: 12, fontWeight: "700" },
  helperHeading: { flexDirection: "row", alignItems: "center", gap: 9 },
  sparkleMark: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  helperCopy: { flex: 1, gap: 2 },
  helperTitle: { fontSize: 13, fontWeight: "700" },
  helperSubtitle: { fontSize: 11, lineHeight: 15 },
  localBadge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 5,
    fontSize: 8,
    fontWeight: "800",
    letterSpacing: 0.4,
    overflow: "hidden",
  },
  ideaInput: {
    minHeight: 58,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 14,
    lineHeight: 20,
  },
  helperActions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  privacyHint: { flex: 1, fontSize: 10, lineHeight: 14 },
  draftButton: {
    minHeight: 38,
    borderRadius: 19,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  draftButtonText: { fontSize: 12, fontWeight: "700" },
  status: { fontSize: 12, lineHeight: 17 },
  cueBox: {
    borderLeftWidth: 2,
    borderTopRightRadius: 10,
    borderBottomRightRadius: 10,
    paddingVertical: 7,
    paddingHorizontal: 9,
    gap: 4,
  },
  cueText: { fontSize: 11, lineHeight: 16 },
  previewCard: {
    borderWidth: 1,
    borderRadius: 20,
    padding: 16,
    gap: 9,
  },
  previewTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  previewLabel: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  activityPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 5,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  activityPillText: { fontSize: 10, fontWeight: "700" },
  titleLabel: { fontSize: 11, fontWeight: "600", marginTop: 3 },
  titleInput: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 4,
    fontSize: 22,
    fontWeight: "700",
  },
  fieldError: { fontSize: 12, lineHeight: 16, marginTop: -5 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 7 },
  metaText: { flex: 1, fontSize: 12, lineHeight: 17 },
  description: { fontSize: 12, lineHeight: 17 },
  audienceNote: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 9,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginTop: 2,
  },
  audienceText: { flex: 1, fontSize: 11, lineHeight: 16 },
});

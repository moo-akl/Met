import { Feather } from "@expo/vector-icons";
import {
  getDatingMatches,
  getGetDatingMatchesQueryKey,
  unmatchDatingUser,
  useEndMyMeetingReview,
  useGetMyMeetingReview,
  type DatingMatchItem,
} from "@workspace/api-client-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/Avatar";
import { ActionSheet } from "@/components/ActionSheet";
import { DatingFullProfileModal } from "@/components/DatingFullProfileModal";
import { DatingQueryError } from "@/components/DatingQueryError";
import { ReviewModal } from "@/components/ReviewModal";
import { useApp } from "@/contexts/AppContext";
import { useColors } from "@/hooks/useColors";
import { useT } from "@/lib/i18n";
import { isStoreDemoEnabled } from "@/lib/storeDemo";
import { runDatingUnmatchFlow } from "@/lib/datingUnmatch";
import { refreshDatingQueries } from "@/lib/datingQueries";
import { getDatingChatMatchState } from "@/lib/datingQueryState";
import { subscribeToDatingMatchMirrors } from "@/lib/firestore/dating";
import {
  markChatRead,
  sendMessage,
  subscribeToMessages,
  type ChatMessage,
} from "@/lib/firestore/chat";

const MAX_MESSAGE_LENGTH = 500;

function getHttpStatus(error: unknown): number | undefined {
  if (
    !error ||
    typeof error !== "object" ||
    !("status" in error) ||
    typeof error.status !== "number"
  ) {
    return undefined;
  }
  return error.status;
}

export default function DatingChatScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t } = useT();
  const { authedUid } = useApp();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ id: string | string[] }>();
  const peerUid = Array.isArray(params.id) ? params.id[0] : params.id;
  const matchesQuery = useQuery({
    queryKey: getGetDatingMatchesQueryKey(),
    queryFn: () => getDatingMatches(),
    enabled: !!authedUid,
    staleTime: 0,
  });
  const match = useMemo(
    () => matchesQuery.data?.find((item) => item.uid === peerUid),
    [matchesQuery.data, peerUid],
  );
  const matchState = getDatingChatMatchState({
    isLoading: matchesQuery.isPending,
    isError: matchesQuery.isError,
    hasMatch: !!match,
  });
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isUnmatching, setIsUnmatching] = useState(false);
  const [chatOptionsOpen, setChatOptionsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const composerRef = useRef<TextInput>(null);
  const myUid = authedUid ?? "";
  const meetingReviewQuery = useGetMyMeetingReview(peerUid ?? "", {
    query: {
      enabled: Boolean(myUid && peerUid && match && !isStoreDemoEnabled()),
      retry: false,
      staleTime: 30_000,
    },
  });
  const [meetingReviewPromptOpen, setMeetingReviewPromptOpen] = useState(false);
  const endMeetingReviewMutation = useEndMyMeetingReview({
    mutation: {
      onSuccess: async () => {
        await meetingReviewQuery.refetch();
        setMeetingReviewPromptOpen(true);
      },
      onError: () => {
        Alert.alert(t("common.error"), t("common.tryAgain"));
      },
    },
  });

  useEffect(() => {
    if (!myUid || !peerUid || !match) return;
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;
    void subscribeToMessages(myUid, peerUid, (nextMessages) => {
      if (cancelled) return;
      setMessages(nextMessages);
      void markChatRead(myUid, peerUid);
    }).then((stop) => {
      if (cancelled) stop();
      else unsubscribe = stop;
    });
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [myUid, peerUid, match]);

  useEffect(() => {
    if (!myUid || !peerUid || !match) return;
    let cancelled = false;
    let handledMissingMatch = false;
    let unsubscribe: (() => void) | null = null;
    void subscribeToDatingMatchMirrors(myUid, (peerUids) => {
      if (cancelled || handledMissingMatch || peerUids.includes(peerUid)) return;
      handledMissingMatch = true;
      setMessages([]);
      void refreshDatingQueries(queryClient);
      router.replace("/(tabs)/dating" as never);
    }).then((stop) => {
      if (cancelled) stop();
      else unsubscribe = stop;
    });
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [myUid, peerUid, match?.uid, queryClient, router]);

  useEffect(() => {
    if (messages.length > 0) {
      requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
    }
  }, [messages.length]);

  const handleSend = async () => {
    const trimmed = text.trim();
    if (!trimmed || !myUid || !peerUid || !match || isSending || isUnmatching) return;
    setIsSending(true);
    const error = await sendMessage(myUid, peerUid, trimmed);
    setIsSending(false);
    if (error) {
      Alert.alert(t("common.error"), t("common.tryAgain"));
      return;
    }
    setText("");
  };

  const savedMeetingReview = meetingReviewQuery.data?.review;
  const meetingReviewActionLabel = savedMeetingReview
    ? meetingReviewQuery.data?.canEdit
      ? t("review.editReview")
      : t("review.submitted")
    : meetingReviewQuery.data?.ended
      ? t("connection.reviewInteraction")
      : t("connection.endMeeting");
  const meetingReviewActionDisabled =
    meetingReviewQuery.isLoading ||
    endMeetingReviewMutation.isPending ||
    Boolean(savedMeetingReview && !meetingReviewQuery.data?.canEdit);
  const meetingReviewLookupFailed =
    meetingReviewQuery.isError &&
    getHttpStatus(meetingReviewQuery.error) !== 403;
  const showMeetingReviewControls =
    Boolean(meetingReviewQuery.data) || meetingReviewLookupFailed;
  const handleMeetingReviewAction = () => {
    if (meetingReviewLookupFailed) {
      void meetingReviewQuery.refetch();
      return;
    }
    if (meetingReviewQuery.data?.ended || meetingReviewQuery.data?.review) {
      setMeetingReviewPromptOpen(true);
      return;
    }
    endMeetingReviewMutation.mutate({ receiverUid: peerUid ?? "" });
  };

  const promptStarters = (match?.prompts ?? []).filter((prompt) =>
    prompt.answer.trim(),
  );
  const interestStarters =
    promptStarters.length === 0
      ? (match?.interests ?? [])
          .filter((interest) => interest.trim())
          .slice(0, 3)
      : [];
  const usePromptStarter = (answer: string) => {
    setText(t("dating.openerPromptDraft", { answer }));
    requestAnimationFrame(() => composerRef.current?.focus());
  };
  const useInterestStarter = (interest: string) => {
    setText(t("dating.openerInterestDraft", { interest }));
    requestAnimationFrame(() => composerRef.current?.focus());
  };

  const handleUnmatch = () => {
    if (!peerUid || !match || isUnmatching) return;
    Alert.alert(t("dating.unmatchTitle"), t("dating.unmatchBody"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("dating.unmatch"),
        style: "destructive",
        onPress: async () => {
          setIsUnmatching(true);
          try {
            await runDatingUnmatchFlow(
              peerUid,
              unmatchDatingUser,
              () => {
                queryClient.setQueryData<DatingMatchItem[]>(
                  getGetDatingMatchesQueryKey(),
                  (current) => current?.filter((item) => item.uid !== peerUid),
                );
                void refreshDatingQueries(queryClient);
              },
              () => {
                setMessages([]);
                router.replace("/(tabs)/dating" as never);
              },
            );
          } catch {
            Alert.alert(t("common.error"), t("common.tryAgain"));
          } finally {
            setIsUnmatching(false);
          }
        },
      },
    ]);
  };

  if (matchState === "loading") {
    return (
      <View style={[styles.screen, styles.center, { backgroundColor: colors.background }]}>
        <Stack.Screen options={{ headerShown: false }} />
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (matchState === "error") {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background, paddingTop: insets.top + 20 }]}>
        <Stack.Screen options={{ headerShown: false }} />
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <Feather name="arrow-left" size={22} color={colors.foreground} />
          <Text style={[styles.backLabel, { color: colors.foreground }]}>{t("common.back")}</Text>
        </Pressable>
        <View style={styles.center}>
          <DatingQueryError
            message={t("dating.loadError")}
            retryLabel={t("common.retry")}
            onRetry={() => void matchesQuery.refetch()}
            testID="dating-chat-match"
          />
        </View>
      </View>
    );
  }

  if (matchState === "missing" || !match) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background, paddingTop: insets.top + 20 }]}>
        <Stack.Screen options={{ headerShown: false }} />
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <Feather name="arrow-left" size={22} color={colors.foreground} />
          <Text style={[styles.backLabel, { color: colors.foreground }]}>{t("common.back")}</Text>
        </Pressable>
        <View style={styles.center}>
          <Feather name="heart" size={28} color={colors.mutedForeground} />
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
            {t("dating.matchUnavailable")}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: colors.background }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={0}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + 8,
            backgroundColor: colors.card,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <Pressable onPress={() => router.back()} style={styles.headerButton} accessibilityLabel={t("common.back")}>
          <Feather name="arrow-left" size={22} color={colors.foreground} />
        </Pressable>
        <Pressable
          onPress={() => setProfileOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={t("dating.openProfile")}
          testID="dating-chat-open-profile"
          hitSlop={6}
        >
          <Avatar uri={match.photoUrl} size={40} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[styles.name, { color: colors.foreground }]} numberOfLines={1}>
            {match.displayName}
          </Text>
          <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
            {t("dating.mutualMatch")}
          </Text>
        </View>
        <Pressable
          onPress={() => router.push("/(tabs)/connections" as never)}
          style={styles.headerButton}
          accessibilityLabel={t("tabs.connections")}
        >
          <Feather name="users" size={20} color={colors.mutedForeground} />
        </Pressable>
        <Pressable
          onPress={() => setChatOptionsOpen(true)}
          disabled={isUnmatching}
          style={styles.headerButton}
          accessibilityRole="button"
          accessibilityLabel={t("chat.options")}
          testID="dating-chat-options"
        >
          {isUnmatching ? (
            <ActivityIndicator color={colors.primary} size="small" />
          ) : (
            <Feather name="more-vertical" size={20} color={colors.foreground} />
          )}
        </Pressable>
      </View>

      {!isStoreDemoEnabled() && showMeetingReviewControls ? (
        <View
          style={[
            styles.meetingReviewCard,
            { backgroundColor: colors.muted, borderColor: colors.border },
          ]}
          testID="dating-chat-meeting-review"
        >
          <View style={styles.meetingReviewPrivacyRow}>
            <Feather name="lock" size={15} color={colors.primary} />
            <Text
              style={[
                styles.meetingReviewPrivacyText,
                { color: colors.mutedForeground },
              ]}
            >
              {t("connection.privateMeetingPrompt")}
            </Text>
          </View>
          <Pressable
            onPress={handleMeetingReviewAction}
            disabled={meetingReviewActionDisabled}
            testID="dating-chat-end-meeting"
            accessibilityRole="button"
            accessibilityState={{ disabled: meetingReviewActionDisabled }}
            style={({ pressed }) => [
              styles.meetingReviewButton,
              {
                backgroundColor: meetingReviewActionDisabled
                  ? colors.border
                  : colors.primary,
                opacity: pressed && !meetingReviewActionDisabled ? 0.85 : 1,
              },
            ]}
          >
            {endMeetingReviewMutation.isPending ? (
              <ActivityIndicator color={colors.primaryForeground} size="small" />
            ) : meetingReviewLookupFailed ? (
              <Feather
                name="refresh-cw"
                size={16}
                color={colors.primaryForeground}
              />
            ) : (
              <Feather
                name={savedMeetingReview ? "edit-3" : "check-circle"}
                size={17}
                color={
                  meetingReviewActionDisabled
                    ? colors.mutedForeground
                    : colors.primaryForeground
                }
              />
            )}
            <Text
              style={[
                styles.meetingReviewButtonText,
                {
                  color: meetingReviewActionDisabled
                    ? colors.mutedForeground
                    : colors.primaryForeground,
                },
              ]}
            >
              {meetingReviewLookupFailed ? t("common.retry") : meetingReviewActionLabel}
            </Text>
          </Pressable>
        </View>
      ) : null}

      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[
          styles.messageList,
          { paddingBottom: insets.bottom + 18 },
        ]}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <View style={styles.emptyConversation}>
            <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
              {t("dating.matchedBody", { name: match.displayName })}
            </Text>
            {!text.trim() && promptStarters.length > 0 ? (
              <View style={styles.starterList}>
                <Text
                  style={[
                    styles.starterHeading,
                    { color: colors.foreground },
                  ]}
                >
                  {t("dating.chatStartersTitle")}
                </Text>
                {promptStarters.slice(0, 3).map((prompt, index) => (
                  <Pressable
                    key={`${prompt.questionId}-${index}`}
                    onPress={() => usePromptStarter(prompt.answer.trim())}
                    accessibilityRole="button"
                    accessibilityLabel={`${t(`dating.prompts.${prompt.questionId}`)}: ${prompt.answer}`}
                    testID={`dating-chat-starter-${index}`}
                    style={({ pressed }) => [
                      styles.starterCard,
                      {
                        backgroundColor: colors.card,
                        borderColor: colors.border,
                        opacity: pressed ? 0.82 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.starterQuestion,
                        { color: colors.primary },
                      ]}
                    >
                      {t(`dating.prompts.${prompt.questionId}`)}
                    </Text>
                    <Text
                      style={[
                        styles.starterAnswer,
                        { color: colors.foreground },
                      ]}
                      numberOfLines={3}
                    >
                      {prompt.answer}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
            {!text.trim() && interestStarters.length > 0 ? (
              <View style={styles.starterList}>
                <Text
                  style={[
                    styles.starterHeading,
                    { color: colors.foreground },
                  ]}
                >
                  {t("dating.chatStartersTitle")}
                </Text>
                {interestStarters.map((interest, index) => (
                  <Pressable
                    key={`${interest}-${index}`}
                    onPress={() => useInterestStarter(interest)}
                    accessibilityRole="button"
                    accessibilityLabel={`${t("dating.prompts.askMeAbout")} ${interest}`}
                    testID={`dating-chat-interest-starter-${index}`}
                    style={({ pressed }) => [
                      styles.starterCard,
                      {
                        backgroundColor: colors.card,
                        borderColor: colors.border,
                        opacity: pressed ? 0.82 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.starterQuestion,
                        { color: colors.primary },
                      ]}
                    >
                      {t("dating.prompts.askMeAbout")}
                    </Text>
                    <Text
                      style={[
                        styles.starterAnswer,
                        { color: colors.foreground },
                      ]}
                      numberOfLines={2}
                    >
                      {interest}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
        }
        renderItem={({ item }) => {
          const mine = item.from === myUid;
          return (
            <View
              style={[
                styles.messageRow,
                { justifyContent: mine ? "flex-end" : "flex-start" },
              ]}
            >
              <View
                style={[
                  styles.messageBubble,
                  {
                    backgroundColor: mine ? colors.primary : colors.card,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text style={[styles.messageText, { color: mine ? "#fff" : colors.foreground }]}>
                  {item.deleted ? t("common.delete") : item.text}
                </Text>
              </View>
            </View>
          );
        }}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
      />

      <View
        style={[
          styles.composer,
          {
            paddingBottom: Math.max(insets.bottom, 10),
            borderTopColor: colors.border,
            backgroundColor: colors.card,
          },
        ]}
      >
        <TextInput
          ref={composerRef}
          value={text}
          onChangeText={setText}
          maxLength={MAX_MESSAGE_LENGTH}
          testID="dating-chat-input"
          placeholder={t("dating.chat")}
          placeholderTextColor={colors.mutedForeground}
          style={[
            styles.input,
            { color: colors.foreground, backgroundColor: colors.muted },
          ]}
          multiline
          maxFontSizeMultiplier={1.2}
        />
        <Pressable
          onPress={() => void handleSend()}
          disabled={!text.trim() || isSending || isUnmatching}
          accessibilityLabel={t("common.send")}
          style={[
            styles.sendButton,
            {
              backgroundColor: text.trim() ? colors.primary : colors.muted,
              opacity: isSending ? 0.7 : 1,
            },
          ]}
        >
          {isSending ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Feather
              name="send"
              size={18}
              color={text.trim() ? "#fff" : colors.mutedForeground}
            />
          )}
        </Pressable>
      </View>
      <ActionSheet
        visible={chatOptionsOpen}
        onClose={() => setChatOptionsOpen(false)}
        title={t("chat.options")}
        actions={[
          {
            label: t("tabs.events.friendPlanTitle"),
            icon: "lock",
            onPress: () =>
              router.push({
                pathname: "/event-create",
                params: {
                  mode: "plan",
                  inviteeUid: match.uid,
                  inviteeName: match.displayName,
                  inviteePhotoUrl: match.photoUrl ?? "",
                },
              } as never),
          },
          {
            label: t("tabs.events.createHangout"),
            icon: "users",
            onPress: () =>
              router.push({
                pathname: "/event-create",
                params: {
                  mode: "hangout",
                  inviteeUid: match.uid,
                  inviteeName: match.displayName,
                  inviteePhotoUrl: match.photoUrl ?? "",
                },
              } as never),
          },
          {
            label: t("dating.unmatch"),
            icon: "x-circle",
            destructive: true,
            onPress: handleUnmatch,
          },
        ]}
      />
      {profileOpen ? (
        <DatingFullProfileModal
          candidate={match}
          trustScore={match.trustScore}
          reviewCount={match.reviewCount}
          t={t}
          topInset={insets.top}
          bottomInset={insets.bottom}
          disabled={false}
          onClose={() => setProfileOpen(false)}
        />
      ) : null}
      <ReviewModal
        visible={meetingReviewPromptOpen}
        receiverUid={peerUid ?? ""}
        receiverName={match.displayName}
        context="meeting"
        onDone={() => {
          setMeetingReviewPromptOpen(false);
          void meetingReviewQuery.refetch();
        }}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  header: { minHeight: 64, paddingHorizontal: 14, paddingBottom: 10, borderBottomWidth: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  headerButton: { width: 38, height: 42, alignItems: "center", justifyContent: "center" },
  backButton: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 18 },
  backLabel: { fontFamily: "Inter_500Medium", fontSize: 15 },
  name: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
  subtitle: { fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 2 },
  messageList: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 20, gap: 10 },
  messageRow: { flexDirection: "row", marginBottom: 8 },
  messageBubble: { maxWidth: "82%", paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18, borderWidth: 1 },
  messageText: { fontFamily: "Inter_400Regular", fontSize: 15, lineHeight: 21 },
  emptyConversation: { paddingHorizontal: 24, paddingVertical: 24, gap: 18 },
  emptyText: { fontFamily: "Inter_400Regular", fontSize: 14, lineHeight: 20, textAlign: "center" },
  starterList: { gap: 10, marginTop: 4 },
  starterHeading: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  starterCard: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12, gap: 5 },
  starterQuestion: { fontFamily: "Inter_600SemiBold", fontSize: 12 },
  starterAnswer: { fontFamily: "Inter_400Regular", fontSize: 14, lineHeight: 19 },
  meetingReviewCard: { marginHorizontal: 14, marginTop: 10, gap: 10, padding: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 16 },
  meetingReviewPrivacyRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  meetingReviewPrivacyText: { flex: 1, fontFamily: "Inter_400Regular", fontSize: 12, lineHeight: 17 },
  meetingReviewButton: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 14, borderRadius: 999 },
  meetingReviewButtonText: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  composer: { minHeight: 66, borderTopWidth: 1, paddingHorizontal: 14, paddingTop: 10, flexDirection: "row", alignItems: "flex-end", gap: 10 },
  input: { flex: 1, minHeight: 44, maxHeight: 120, borderRadius: 22, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10, fontFamily: "Inter_400Regular", fontSize: 15 },
  sendButton: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", marginBottom: 1 },
});

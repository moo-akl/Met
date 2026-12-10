import { withSocialGate } from "@/components/ProfileCompletionGate";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Feather } from "@expo/vector-icons";
import { Stack, useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  FlatList,
  Platform,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ActionSheet } from "@/components/ActionSheet";
import { AppHeader } from "@/components/AppHeader";
import { Avatar } from "@/components/Avatar";
import { EmptyState } from "@/components/EmptyState";
import { useApp } from "@/contexts/AppContext";
import { useColors } from "@/hooks/useColors";
import { clearChatHistory } from "@/lib/firestore/chat";
import {
  loadLocalConversationClears,
  saveLocalConversationClear,
  shouldShowInboxConversation,
} from "@/lib/inboxVisibility";
import { getFirestoreModule, getFirestoreSdk } from "@/lib/firestore/client";
import {
  getGetMyCommunityEventPlanChatsQueryKey,
  useGetMyCommunityEventPlanChats,
} from "@workspace/api-client-react";

const PINNED_KEY = "inbox_pinned_v1";
const ARCHIVED_KEY = "inbox_archived_v1";

function toMs(v: unknown): number {
  if (typeof v === "number") return v;
  if (v && typeof (v as { toMillis?: () => number }).toMillis === "function") {
    return (v as { toMillis: () => number }).toMillis();
  }
  return 0;
}

function timeAgo(ts: number): string {
  const diff = Math.max(1, Math.floor((Date.now() - ts) / 1000));
  if (diff < 60) return "now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d`;
  return `${Math.floor(diff / 604800)}w`;
}

interface ChatEntry {
  kind: "connection";
  chatId: string;
  peerUid: string;
  peerName: string;
  peerPhoto?: string;
  preview: string;
  sentAt: number;
  isUnread: boolean;
  isFromMe: boolean;
}

interface PlanChatEntry {
  kind: "event";
  chatId: string;
  eventId: number;
  eventTitle: string;
  eventType: "hangout" | "plan";
  senderUid: string;
  senderName: string;
  preview: string;
  sentAt: number;
  isUnread: boolean;
}

type InboxEntry = ChatEntry | PlanChatEntry;

async function loadSet(key: string): Promise<Set<string>> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return new Set();
    return new Set(JSON.parse(raw) as string[]);
  } catch {
    return new Set();
  }
}

async function saveSet(key: string, set: Set<string>): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify([...set]));
  } catch {
    // ignore
  }
}

function InboxScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { authedUid, encounters } = useApp();
  const [chats, setChats] = useState<ChatEntry[]>([]);
  const optimisticClearedAt = useRef<Record<string, number>>({});
  const [localClearsLoaded, setLocalClearsLoaded] = useState(false);
  const [pinned, setPinned] = useState<Set<string>>(new Set());
  const [archived, setArchived] = useState<Set<string>>(new Set());
  const [showArchived, setShowArchived] = useState(false);
  const webBot = Platform.OS === "web" ? 34 : 0;
  const eventChatsQuery = useGetMyCommunityEventPlanChats({
    query: {
      enabled: !!authedUid,
      staleTime: 10_000,
      refetchOnWindowFocus: true,
      refetchInterval: 20_000,
      queryKey: [
        ...getGetMyCommunityEventPlanChatsQueryKey(),
        authedUid ?? "signed-out",
      ],
    },
  });

  // Action sheet state
  const [selectedChat, setSelectedChat] = useState<ChatEntry | null>(null);
  const [rowSheetVisible, setRowSheetVisible] = useState(false);
  const [deleteSheetVisible, setDeleteSheetVisible] = useState(false);

  // Load persisted pin/archive state
  useEffect(() => {
    void loadSet(PINNED_KEY).then(setPinned);
    void loadSet(ARCHIVED_KEY).then(setArchived);
  }, []);

  useEffect(() => {
    let cancelled = false;
    optimisticClearedAt.current = {};
    setLocalClearsLoaded(false);
    if (!authedUid) {
      setLocalClearsLoaded(true);
      return;
    }
    void loadLocalConversationClears(authedUid).then((clears) => {
      if (cancelled) return;
      optimisticClearedAt.current = clears;
      setLocalClearsLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [authedUid]);

  useFocusEffect(
    useCallback(() => {
      if (!authedUid) return;
      let cancelled = false;
      void loadLocalConversationClears(authedUid).then((clears) => {
        if (cancelled) return;
        optimisticClearedAt.current = {
          ...optimisticClearedAt.current,
          ...clears,
        };
        setChats((current) =>
          current.filter((chat) =>
            shouldShowInboxConversation(
              chat.sentAt,
              0,
              clears[chat.chatId] ?? 0,
            ),
          ),
        );
      });
      return () => {
        cancelled = true;
      };
    }, [authedUid]),
  );

  // Subscribe to Firestore chats
  useEffect(() => {
    if (!authedUid || !localClearsLoaded) return;
    let cancelled = false;
    let unsub: (() => void) | null = null;

    const connectedMap = new Map<string, { realName: string; photoUri?: string }>();
    for (const e of encounters) {
      if (e.status === "connected") {
        connectedMap.set(e.id, { realName: e.realName, photoUri: e.photoUri ?? undefined });
      }
    }

    Promise.all([getFirestoreModule(), getFirestoreSdk()]).then(([fs, sdk]) => {
      if (cancelled || !fs) return;
      const chatsQuery = sdk.query(
        sdk.collection(fs, "chats"),
        sdk.where("participants", "array-contains", authedUid),
      );
      unsub = sdk.onSnapshot(
        chatsQuery,
          (snap) => {
            if (cancelled) return;
            const entries: ChatEntry[] = [];
            for (const doc of snap.docs) {
              const d = doc.data() as Record<string, unknown>;
              const chatId = doc.id;
              const parts = chatId.split("_");
              const peerUid = parts.find((p) => p !== authedUid) ?? parts[0];

              const lm = d["lastMessage"] as Record<string, unknown> | undefined;
              if (!lm) continue;

              const sentAt = toMs(lm["sentAt"]);
              const from = typeof lm["from"] === "string" ? lm["from"] : "";
              const rawText = typeof lm["text"] === "string" ? lm["text"] : "";
              const mediaType = lm["mediaType"];

              let preview = rawText;
              if (!rawText && mediaType === "audio") preview = "Voice message";
              else if (!rawText && mediaType === "image") preview = "Photo";

              const lra = d["lastReadAt"] as Record<string, unknown> | undefined;
              const readAt = toMs(lra?.[authedUid]);
              const cla = d["clearedAt"] as Record<string, unknown> | undefined;
              const clearedAt = toMs(cla?.[authedUid]);
              if (
                !shouldShowInboxConversation(
                  sentAt,
                  clearedAt,
                  optimisticClearedAt.current[chatId] ?? 0,
                )
              ) {
                continue;
              }
              const isUnread = from !== authedUid && sentAt > readAt && sentAt > clearedAt;

              const peer = connectedMap.get(peerUid);
              entries.push({
                kind: "connection",
                chatId,
                peerUid,
                peerName: peer?.realName ?? "Unknown",
                peerPhoto: peer?.photoUri,
                preview,
                sentAt,
                isUnread,
                isFromMe: from === authedUid,
              });
            }
            entries.sort((a, b) => b.sentAt - a.sentAt);
            setChats(entries);
          },
          () => {
            if (!cancelled) setChats([]);
          },
      );
    }).catch(() => {
      if (!cancelled) setChats([]);
    });

    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [authedUid, encounters, localClearsLoaded]);

  const togglePin = useCallback(
    async (chatId: string) => {
      const next = new Set(pinned);
      if (next.has(chatId)) next.delete(chatId);
      else next.add(chatId);
      setPinned(next);
      await saveSet(PINNED_KEY, next);
    },
    [pinned],
  );

  const toggleArchive = useCallback(
    async (chatId: string) => {
      const nextArchived = new Set(archived);
      if (nextArchived.has(chatId)) {
        nextArchived.delete(chatId);
      } else {
        nextArchived.add(chatId);
        const nextPinned = new Set(pinned);
        if (nextPinned.has(chatId)) {
          nextPinned.delete(chatId);
          setPinned(nextPinned);
          await saveSet(PINNED_KEY, nextPinned);
        }
      }
      setArchived(nextArchived);
      await saveSet(ARCHIVED_KEY, nextArchived);
    },
    [archived, pinned],
  );

  const executeDelete = useCallback(
    (item: ChatEntry) => {
      if (!authedUid) {
        Alert.alert("Could not remove conversation", "Please sign in and try again.");
        return;
      }
      const clearedAt = Math.max(Date.now(), item.sentAt + 1);
      const nextArchived = new Set(archived);
      nextArchived.delete(item.chatId);
      const nextPinned = new Set(pinned);
      nextPinned.delete(item.chatId);
      optimisticClearedAt.current = {
        ...optimisticClearedAt.current,
        [item.chatId]: clearedAt,
      };
      setChats((current) => current.filter((chat) => chat.chatId !== item.chatId));
      setArchived(nextArchived);
      setPinned(nextPinned);
      setSelectedChat(null);
      void Promise.all([
        saveSet(ARCHIVED_KEY, nextArchived),
        saveSet(PINNED_KEY, nextPinned),
      ]);
      void saveLocalConversationClear(authedUid, item.chatId, clearedAt).catch(
        (error) => {
          console.warn("[inbox] failed to persist local removal", error);
        },
      );
      void clearChatHistory(authedUid, item.peerUid, item.sentAt).catch((error) => {
        console.warn("[inbox] failed to remove conversation", error);
        Alert.alert(
          "Removal could not sync",
          "The conversation is hidden on this device, but could not be synced. Check your connection and try again.",
        );
      });
    },
    [archived, pinned, authedUid],
  );

  const handleLongPress = useCallback((item: ChatEntry) => {
    setSelectedChat(item);
    setRowSheetVisible(true);
  }, []);

  const { pinnedChats, activeChats, archivedChats } = useMemo(() => {
    const p: ChatEntry[] = [];
    const a: ChatEntry[] = [];
    const arch: ChatEntry[] = [];
    for (const c of chats) {
      if (pinned.has(c.chatId)) p.push(c);
      else if (archived.has(c.chatId)) arch.push(c);
      else a.push(c);
    }
    return { pinnedChats: p, activeChats: a, archivedChats: arch };
  }, [chats, pinned, archived]);

  const eventChats = useMemo<PlanChatEntry[]>(
    () => (eventChatsQuery.data?.conversations ?? []).map((conversation) => ({
      kind: "event",
      chatId: `event-${conversation.eventId}`,
      eventId: conversation.eventId,
      eventTitle: conversation.eventTitle,
      eventType: conversation.eventType,
      senderUid: conversation.senderUid,
      senderName: conversation.senderName,
      preview: conversation.lastMessageText ||
        (conversation.mediaType === "voice" ? "Voice message" : "Photo"),
      sentAt: new Date(conversation.createdAt).getTime(),
      isUnread: conversation.isUnread,
    })),
    [eventChatsQuery.data?.conversations],
  );

  const renderRow = useCallback(
    (item: InboxEntry) => {
      const isConnection = item.kind === "connection";
      const isUnread = item.isUnread;
      const title = isConnection ? item.peerName : item.eventTitle;
      const preview = isConnection
        ? `${item.isFromMe ? "You: " : ""}${item.preview}`
        : `${item.eventType === "hangout" ? "Hangout" : "Plan"} · ${item.senderUid === authedUid ? "You" : item.senderName}: ${item.preview}`;
      return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${isConnection ? "chat with" : `${item.eventType} conversation`} ${title}`}
        testID={`inbox-row-${item.chatId}`}
        onPress={() => router.push(
          isConnection ? `/chat/${item.peerUid}` : `/event-chat/${item.eventId}` as never,
        )}
        onLongPress={isConnection ? () => handleLongPress(item) : undefined}
        delayLongPress={350}
        style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}
      >
        {isConnection ? (
          <Avatar uri={item.peerPhoto} size={52} ring={isUnread} />
        ) : (
          <View
            style={[
              styles.eventAvatar,
              {
                backgroundColor: colors.primarySoft,
                borderWidth: isUnread ? 2 : 0,
                borderColor: colors.primary,
              },
            ]}
          >
            <Feather name="users" size={21} color={colors.primary} />
          </View>
        )}
        <View style={styles.body}>
          <View style={styles.topLine}>
            <View style={styles.nameRow}>
              {isConnection && pinned.has(item.chatId) ? (
                <Feather name="bookmark" size={12} color={colors.primary} style={styles.pinIcon} />
              ) : null}
              <Text
                style={[
                  styles.name,
                  {
                    color: colors.foreground,
                    fontFamily: isUnread ? "Inter_700Bold" : "Inter_600SemiBold",
                  },
                ]}
                numberOfLines={1}
              >
                {title}
              </Text>
            </View>
            <Text
              style={[
                styles.timestamp,
                { color: isUnread ? "#EF4444" : colors.mutedForeground },
              ]}
            >
              {timeAgo(item.sentAt)}
            </Text>
          </View>
          <View style={styles.previewLine}>
            <Text
              style={[
                styles.preview,
                {
                  color: isUnread ? colors.foreground : colors.mutedForeground,
                  fontFamily: isUnread ? "Inter_600SemiBold" : "Inter_400Regular",
                },
              ]}
              numberOfLines={1}
            >
              {preview}
            </Text>
            {isUnread ? <View style={styles.unreadDot} /> : null}
          </View>
        </View>
        <Feather name="chevron-right" size={18} color={colors.mutedForeground} />
      </Pressable>
      );
    },
    [router, handleLongPress, pinned, colors, authedUid],
  );

  const allEmpty =
    pinnedChats.length === 0 &&
    activeChats.length === 0 &&
    archivedChats.length === 0 &&
    eventChats.length === 0;

  type Section = { title: string; data: InboxEntry[]; key: string };
  const sections: Section[] = [];
  if (pinnedChats.length > 0) sections.push({ title: "Pinned", data: pinnedChats, key: "pinned" });
  if (activeChats.length > 0) {
    sections.push({ title: "Connections", data: activeChats, key: "connections" });
  }
  if (eventChats.length > 0) {
    sections.push({ title: "Hangouts & plans", data: eventChats, key: "events" });
  }

  const isPinned = selectedChat ? pinned.has(selectedChat.chatId) : false;
  const isArchived = selectedChat ? archived.has(selectedChat.chatId) : false;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader title="Messages" onBack={() => router.back()} />

      {allEmpty ? (
        <EmptyState
          icon="message-circle"
          title="No messages yet"
          description="Your connection chats and Hangout or plan conversations will appear here"
        />
      ) : (
        <SectionList<InboxEntry, Section>
          sections={sections}
          keyExtractor={(item) => item.chatId}
          contentContainerStyle={{
            paddingTop: 8,
            paddingBottom: insets.bottom + webBot + 100,
            paddingHorizontal: 16,
            flexGrow: 1,
          }}
          stickySectionHeadersEnabled={false}
          renderSectionHeader={({ section }) =>
            sections.length > 1 ? (
              <View style={styles.sectionHeader}>
                {section.key === "pinned" ? (
                  <Feather name="bookmark" size={12} color={colors.mutedForeground} />
                ) : null}
                <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>
                  {section.title}
                </Text>
              </View>
            ) : null
          }
          ItemSeparatorComponent={() => (
            <View style={[styles.separator, { backgroundColor: colors.border }]} />
          )}
          renderItem={({ item }) => renderRow(item)}
          ListFooterComponent={
            archivedChats.length > 0 ? (
              <View>
                <Pressable
                  onPress={() => setShowArchived((v) => !v)}
                  style={({ pressed }) => [
                    styles.archivedToggle,
                    { borderColor: colors.border, opacity: pressed ? 0.7 : 1 },
                  ]}
                >
                  <Feather name="archive" size={15} color={colors.mutedForeground} />
                  <Text style={[styles.archivedToggleText, { color: colors.mutedForeground }]}>
                    {showArchived ? "Hide archived" : `Archived (${archivedChats.length})`}
                  </Text>
                  <Feather
                    name={showArchived ? "chevron-up" : "chevron-down"}
                    size={15}
                    color={colors.mutedForeground}
                  />
                </Pressable>
                {showArchived
                  ? archivedChats.map((item, i) => (
                      <View key={item.chatId}>
                        {renderRow(item)}
                        {i < archivedChats.length - 1 ? (
                          <View style={[styles.separator, { backgroundColor: colors.border }]} />
                        ) : null}
                      </View>
                    ))
                  : null}
              </View>
            ) : null
          }
        />
      )}

      {/* Row action sheet — pin / archive / delete */}
      <ActionSheet
        visible={rowSheetVisible}
        onClose={() => setRowSheetVisible(false)}
        title={selectedChat?.peerName}
        actions={[
          {
            label: isPinned ? "Unpin" : "Pin",
            icon: "bookmark",
            onPress: () => selectedChat && void togglePin(selectedChat.chatId),
          },
          {
            label: isArchived ? "Unarchive" : "Archive",
            icon: "archive",
            onPress: () => selectedChat && void toggleArchive(selectedChat.chatId),
          },
          {
            label: "Delete conversation",
            icon: "trash-2",
            destructive: true,
            onPress: () => {
              setDeleteSheetVisible(true);
            },
          },
        ]}
      />

      {/* Delete confirmation sheet */}
      <ActionSheet
        visible={deleteSheetVisible}
        onClose={() => setDeleteSheetVisible(false)}
        title="Delete conversation?"
        message={
          selectedChat
            ? `Your chat history with ${selectedChat.peerName} will be cleared. This cannot be undone.`
            : undefined
        }
        actions={[
          {
            label: "Delete",
            icon: "trash-2",
            destructive: true,
            onPress: () => selectedChat && void executeDelete(selectedChat),
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  eventAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 16,
    paddingHorizontal: 6,
  },
  body: { flex: 1, gap: 4 },
  topLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    gap: 4,
  },
  pinIcon: { marginRight: 2 },
  name: { fontSize: 15, flex: 1 },
  timestamp: { fontFamily: "Inter_500Medium", fontSize: 12 },
  previewLine: { flexDirection: "row", alignItems: "center", gap: 8 },
  preview: { fontSize: 13, flex: 1 },
  unreadDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: "#EF4444",
  },
  separator: { height: 1, marginLeft: 66 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingTop: 16,
    paddingBottom: 4,
  },
  sectionTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  archivedToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 4,
    borderTopWidth: 1,
    marginTop: 8,
  },
  archivedToggleText: {
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    flex: 1,
  },
});

export default withSocialGate(InboxScreen, { showBack: true });

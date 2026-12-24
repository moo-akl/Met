import { withSocialGate } from "@/components/ProfileCompletionGate";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Feather } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import {
  createAudioPlayer,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  type RecordingOptions,
} from "expo-audio";
import { ReviewModal } from "@/components/ReviewModal";
import { api } from "@/lib/api/client";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/Avatar";
import { useApp } from "@/contexts/AppContext";
import { useColors } from "@/hooks/useColors";
import { useT } from "@/lib/i18n";
import { buildStoreDemoChat, isStoreDemoEnabled } from "@/lib/storeDemo";
import { prepareChatImage } from "@/lib/chatMedia";
import {
  ChatPhotoBubble,
  ChatPhotoDraftPreview,
  type ChatPhotoUploadStatus,
} from "@/components/ChatPhotoBubble";
import {
  attemptChatDraftDelivery,
  type UploadedChatDraftAttachment,
} from "@/lib/chatDraftDelivery";
import {
  type ChatMessage,
  type ChatMeta,
  clearChatHistory,
  deleteMessage,
  getChatId,
  markChatRead,
  sendMessage,
  subscribeToChatMeta,
  subscribeToMessages,
  toggleReaction,
  uploadChatAudio,
  startChatMediaUpload,
} from "@/lib/firestore/chat";
import { startConversationRemoval } from "@/lib/firestore/conversationRemoval";

const MAX_CHARS = 500;
const REACTION_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🔥"];
const REACTION_ICONS: Record<string, React.ComponentProps<typeof Feather>["name"]> = {
  "👍": "thumbs-up",
  "❤️": "heart",
  "😂": "smile",
  "😮": "alert-circle",
  "😢": "frown",
  "🔥": "zap",
};

const VOICE_RECORDING_OPTIONS: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  isMeteringEnabled: false,
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatTime(epochMs: number): string {
  const now = Date.now();
  const diff = now - epochMs;
  if (diff < 60_000) return "Just now";
  const date = new Date(epochMs);
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  const today = new Date();
  if (date.toDateString() === today.toDateString()) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) {
    return `Yesterday · ${date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
  }
  return (
    date.toLocaleDateString([], { month: "short", day: "numeric" }) +
    " · " +
    date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  );
}

function getDayLabel(
  epochMs: number,
  todayLabel: string,
  yesterdayLabel: string,
): string {
  const date = new Date(epochMs);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return todayLabel;
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return yesterdayLabel;
  return date.toLocaleDateString([], {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
}

type ListItem =
  | { type: "date"; label: string; key: string }
  | { type: "message"; message: ChatMessage };

type PendingChatImageUpload = {
  localUri: string;
  handle: ReturnType<typeof startChatMediaUpload>;
  promise: Promise<UploadedChatDraftAttachment | null>;
};

// ─── Sub-components ───────────────────────────────────────────────────────────

function DatePill({
  label,
  colors,
}: {
  label: string;
  colors: ReturnType<typeof useColors>;
}) {
  return (
    <View style={styles.datePillWrap}>
      <View style={[styles.datePill, { backgroundColor: colors.muted }]}>
        <Text style={[styles.datePillText, { color: colors.mutedForeground }]}>
          {label}
        </Text>
      </View>
    </View>
  );
}

function ReplyQuote({
  replyTo,
  isMine,
  peerName,
  myUid,
  myName,
  colors,
}: {
  replyTo: NonNullable<ChatMessage["replyTo"]>;
  isMine: boolean;
  peerName: string;
  myUid: string;
  myName: string;
  colors: ReturnType<typeof useColors>;
}) {
  const isLightTheme = colors.primary === "#3DCC44";
  const quoteText =
    replyTo.mediaType === "image" && !replyTo.text ? "Photo" : replyTo.text;
  return (
    <View
      style={[
        styles.replyQuote,
        {
          borderLeftColor: isMine
            ? isLightTheme
              ? colors.primary
              : "rgba(255,255,255,0.5)"
            : colors.primary,
          backgroundColor: isMine
            ? isLightTheme
              ? "rgba(255,255,255,0.55)"
              : "rgba(0,0,0,0.12)"
            : `${colors.primary}14`,
        },
      ]}
    >
      <Text
        style={[
          styles.replyQuoteAuthor,
          {
            color: isMine
              ? isLightTheme
                ? colors.foreground
                : "rgba(255,255,255,0.8)"
              : colors.primary,
          },
        ]}
        numberOfLines={1}
      >
        {replyTo.from === myUid ? myName : peerName}
      </Text>
      <Text
        style={[
          styles.replyQuoteText,
          {
            color: isMine
              ? isLightTheme
                ? colors.mutedForeground
                : "rgba(255,255,255,0.7)"
              : colors.mutedForeground,
          },
        ]}
        numberOfLines={2}
      >
        {quoteText}
      </Text>
    </View>
  );
}

function ReactionBadges({
  reactions,
  myUid,
  chatId,
  msgId,
  colors,
}: {
  reactions: Record<string, string[]>;
  myUid: string;
  chatId: string;
  msgId: string;
  colors: ReturnType<typeof useColors>;
}) {
  const entries = Object.entries(reactions).filter(([, uids]) => uids.length > 0);
  if (entries.length === 0) return null;

  return (
    <View style={styles.reactionRow}>
      {entries.map(([emoji, uids]) => {
        const iMine = uids.includes(myUid);
        return (
          <Pressable
            key={emoji}
            onPress={() => void toggleReaction(chatId, msgId, emoji, myUid)}
            style={[
              styles.reactionBadge,
              {
                backgroundColor: iMine
                  ? `${colors.primary}22`
                  : colors.muted,
                borderColor: iMine ? colors.primary : colors.border,
              },
            ]}
          >
            <Feather
              name={REACTION_ICONS[emoji] ?? "message-circle"}
              size={13}
              color={iMine ? colors.primary : colors.mutedForeground}
            />
            <Text
              style={[
                styles.reactionCount,
                { color: iMine ? colors.primary : colors.mutedForeground },
              ]}
            >
              {uids.length}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ─── AudioPlayer ──────────────────────────────────────────────────────────────

function AudioPlayer({
  uri,
  durationMs,
  isMine,
  colors,
}: {
  uri: string;
  durationMs?: number;
  isMine: boolean;
  colors: ReturnType<typeof useColors>;
}) {
  const isLightTheme = colors.primary === "#3DCC44";
  const ownContentColor = isLightTheme ? colors.foreground : "#ffffff";
  const [isPlaying, setIsPlaying] = useState(false);
  const [posMs, setPosMs] = useState(0);
  const playerRef = useRef<ReturnType<typeof createAudioPlayer> | null>(null);
  const subscriptionRef = useRef<{ remove: () => void } | null>(null);
  const totalMs = durationMs ?? 0;

  useEffect(() => {
    return () => {
      subscriptionRef.current?.remove();
      subscriptionRef.current = null;
      playerRef.current?.remove();
      playerRef.current = null;
    };
  }, []);

  const toggle = useCallback(async () => {
    try {
      if (!playerRef.current) {
        await setAudioModeAsync({ playsInSilentMode: true });
        const player = createAudioPlayer(uri, { updateInterval: 250 });
        playerRef.current = player;
        subscriptionRef.current = player.addListener(
          "playbackStatusUpdate",
          (status) => {
            setPosMs(status.currentTime * 1000);
            setIsPlaying(status.playing);
            if (status.didJustFinish) {
              subscriptionRef.current?.remove();
              subscriptionRef.current = null;
              player.remove();
              if (playerRef.current === player) playerRef.current = null;
              setIsPlaying(false);
              setPosMs(0);
            }
          },
        );
        player.play();
        setIsPlaying(true);
      } else if (isPlaying) {
        playerRef.current.pause();
        setIsPlaying(false);
      } else {
        playerRef.current.play();
        setIsPlaying(true);
      }
    } catch {
      // Ignore transient playback errors
    }
  }, [uri, isPlaying]);

  const displayMs = isPlaying ? posMs : posMs > 0 ? posMs : totalMs;
  const seconds = Math.max(0, Math.round(displayMs / 1000));
  const label = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  const progress = totalMs > 0 ? Math.min(posMs / totalMs, 1) : 0;

  return (
    <View style={styles.audioPlayer}>
      <Pressable
        onPress={toggle}
        style={[
          styles.audioPlayBtn,
          {
            backgroundColor: isMine
              ? isLightTheme
                ? "rgba(0,0,0,0.08)"
                : "rgba(255,255,255,0.25)"
              : "#00000018",
          },
        ]}
      >
        <Feather
          name={isPlaying ? "pause" : "play"}
          size={15}
          color={isMine ? ownContentColor : colors.foreground}
        />
      </Pressable>
      <View style={styles.audioTrack}>
        <View
          style={[
            styles.audioTrackFill,
            {
              backgroundColor: isMine ? ownContentColor : colors.primary,
              width: `${Math.round(progress * 100)}%` as `${number}%`,
            },
          ]}
        />
      </View>
      <Text
        style={[
          styles.audioDuration,
          {
            color: isMine
              ? isLightTheme
                ? colors.mutedForeground
                : "rgba(255,255,255,0.8)"
              : colors.mutedForeground,
          },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

// ─── MessageBubble ────────────────────────────────────────────────────────────

function MessageBubble({
  message,
  isMine,
  showAvatar,
  peerPhoto,
  peerName,
  myUid,
  myName,
  chatId,
  colors,
  onImagePress,
  onLongPress,
}: {
  message: ChatMessage;
  isMine: boolean;
  showAvatar: boolean;
  peerPhoto?: string;
  peerName: string;
  myUid: string;
  myName: string;
  chatId: string;
  colors: ReturnType<typeof useColors>;
  onImagePress: (uri: string) => void;
  onLongPress: (message: ChatMessage) => void;
}) {
  const ownMessageForeground =
    colors.primary === "#3DCC44" ? colors.foreground : "#ffffff";
  const hasMedia = !!message.mediaUri && message.mediaType === "image";
  const hasAudio = !!message.mediaUri && message.mediaType === "audio";
  const hasText = !!message.text;
  const isDeleted = message.deleted === true;
  const isPhoto = hasMedia && !hasAudio && !isDeleted;

  return (
    <View
      style={[
        styles.bubbleRow,
        isMine ? styles.bubbleRowRight : styles.bubbleRowLeft,
      ]}
    >
      {!isMine && (
        <View style={styles.avatarSlot}>
          {showAvatar ? <Avatar uri={peerPhoto} size={28} /> : null}
        </View>
      )}
      <View
        style={[
          styles.bubbleContent,
          isMine ? styles.bubbleContentRight : styles.bubbleContentLeft,
        ]}
      >
        {/* Reply quote block */}
        {!isDeleted && message.replyTo ? (
          <ReplyQuote
            replyTo={message.replyTo}
            isMine={isMine}
            peerName={peerName}
            myUid={myUid}
            myName={myName}
            colors={colors}
          />
        ) : null}

        {isPhoto ? (
          <ChatPhotoBubble
            uri={message.mediaUri!}
            caption={hasText ? message.text : undefined}
            onPress={() => onImagePress(message.mediaUri!)}
            onLongPress={() => onLongPress(message)}
          />
        ) : (
          <Pressable
            onLongPress={() => onLongPress(message)}
            delayLongPress={300}
            style={[
              styles.bubble,
              isMine
                ? [styles.bubbleMine, { backgroundColor: colors.primary }]
                : [styles.bubbleTheirs, { backgroundColor: colors.muted }],
              isDeleted ? styles.bubbleDeleted : null,
            ]}
          >
            {isDeleted ? (
              <Text
                style={[
                  styles.bubbleDeletedText,
                  {
                    color: isMine
                      ? colors.primary === "#3DCC44"
                        ? colors.mutedForeground
                        : "rgba(255,255,255,0.55)"
                      : colors.mutedForeground,
                  },
                ]}
              >
                Message deleted
              </Text>
            ) : (
              <>
                {hasAudio ? (
                  <AudioPlayer
                    uri={message.mediaUri!}
                    durationMs={message.audioDurationMs}
                    isMine={isMine}
                    colors={colors}
                  />
                ) : null}
                {hasText ? (
                  <Text
                    style={[
                      styles.bubbleText,
                      { color: isMine ? ownMessageForeground : colors.foreground },
                    ]}
                  >
                    {message.text}
                  </Text>
                ) : null}
              </>
            )}
          </Pressable>
        )}

        {/* Reaction badges */}
        {message.reactions && !isDeleted ? (
          <ReactionBadges
            reactions={message.reactions}
            myUid={myUid}
            chatId={chatId}
            msgId={message.id}
            colors={colors}
          />
        ) : null}

        <Text
          style={[
            styles.bubbleTime,
            { color: colors.mutedForeground },
            isMine ? { alignSelf: "flex-end" } : { alignSelf: "flex-start" },
          ]}
        >
          {formatTime(message.sentAt)}
        </Text>
      </View>
    </View>
  );
}

// ─── Action menu (long-press) ─────────────────────────────────────────────────

function MessageActionMenu({
  visible,
  message,
  isMine,
  myUid,
  chatId,
  colors,
  peerName,
  onClose,
  onReply,
  onDeleteDone,
}: {
  visible: boolean;
  message: ChatMessage | null;
  isMine: boolean;
  myUid: string;
  chatId: string;
  colors: ReturnType<typeof useColors>;
  peerName: string;
  onClose: () => void;
  onReply: (msg: ChatMessage) => void;
  onDeleteDone: () => void;
}) {
  const { t } = useT();
  const [deletingMsg, setDeletingMsg] = useState(false);

  if (!message) return null;

  const handleReact = async (emoji: string) => {
    onClose();
    await toggleReaction(chatId, message.id, emoji, myUid);
  };

  const handleReply = () => {
    onClose();
    onReply(message);
  };

  const handleDelete = () => {
    Alert.alert(
      t("chat.deleteMessageTitle"),
      t("chat.deleteMessageConfirm"),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("chat.deleteAction"),
          style: "destructive",
          onPress: async () => {
            setDeletingMsg(true);
            try {
              await deleteMessage(chatId, message.id);
              onDeleteDone();
            } catch {
              // silently ignore
            } finally {
              setDeletingMsg(false);
              onClose();
            }
          },
        },
      ],
    );
  };

  const isDeleted = message.deleted === true;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Pressable style={styles.menuOverlay} onPress={onClose}>
        <Pressable
          style={[
            styles.menuSheet,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          {/* Reaction row */}
          {!isDeleted ? (
            <View style={styles.menuReactionRow}>
              {REACTION_EMOJIS.map((emoji) => {
                const alreadyReacted =
                  message.reactions?.[emoji]?.includes(myUid) ?? false;
                return (
                  <Pressable
                    key={emoji}
                    onPress={() => void handleReact(emoji)}
                    style={[
                      styles.menuReactionBtn,
                      alreadyReacted && {
                        backgroundColor: `${colors.primary}20`,
                        borderRadius: 20,
                      },
                    ]}
                  >
                    <Feather
                      name={REACTION_ICONS[emoji]}
                      size={22}
                      color={alreadyReacted ? colors.primary : colors.foreground}
                    />
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {/* Divider */}
          {!isDeleted ? (
            <View
              style={[styles.menuDivider, { backgroundColor: colors.border }]}
            />
          ) : null}

          {/* Reply */}
          {!isDeleted ? (
            <Pressable
              style={({ pressed }) => [
                styles.menuItem,
                pressed && { opacity: 0.6 },
              ]}
              onPress={handleReply}
            >
              <Feather name="corner-up-left" size={18} color={colors.foreground} />
              <Text style={[styles.menuItemText, { color: colors.foreground }]}>
                {t("chat.replyAction")}
              </Text>
            </Pressable>
          ) : null}

          {/* Delete — only own non-deleted messages */}
          {isMine && !isDeleted ? (
            <Pressable
              style={({ pressed }) => [
                styles.menuItem,
                pressed && { opacity: 0.6 },
              ]}
              onPress={handleDelete}
              disabled={deletingMsg}
            >
              <Feather name="trash-2" size={18} color="#ef4444" />
              <Text style={[styles.menuItemText, { color: "#ef4444" }]}>
                {deletingMsg ? "Deleting…" : t("chat.deleteAction")}
              </Text>
            </Pressable>
          ) : null}

          {/* Cancel */}
          <View style={[styles.menuDivider, { backgroundColor: colors.border }]} />
          <Pressable
            style={({ pressed }) => [
              styles.menuItem,
              pressed && { opacity: 0.6 },
            ]}
            onPress={onClose}
          >
            <Text
              style={[
                styles.menuItemText,
                styles.menuCancelText,
                { color: colors.mutedForeground },
              ]}
            >
              {t("common.cancel")}
            </Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// ─── Main screen ──────────────────────────────────────────────────────────────

function ChatScreen() {
  const colors = useColors();
  const actionColor =
    colors.primary === "#3DCC44" ? colors.secondaryForeground : colors.primary;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useT();
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioRecorderRef = useRef<ReturnType<typeof useAudioRecorder> | null>(null);

  // Run before useAudioRecorder's shared-object release effect on unmount.
  useEffect(() => {
    return () => {
      if (recordTimerRef.current) {
        clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      const recorder = audioRecorderRef.current;
      if (recorder) {
        try {
          if (recorder.isRecording) void recorder.stop().catch(() => {});
        } catch {
          // The screen is leaving; do not let native cleanup interrupt navigation.
        }
      }
      setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      }).catch(() => {});
    };
  }, []);

  const audioRecorder = useAudioRecorder(VOICE_RECORDING_OPTIONS);
  audioRecorderRef.current = audioRecorder;
  const { allEncounters, authedUid, profile } = useApp();
  const [showReviewModal, setShowReviewModal] = useState(false);
  const storeDemo = isStoreDemoEnabled();
  const [connectionQuality, setConnectionQuality] = useState<{
    messageCount: number;
    hasMetInRealLife: boolean;
  } | null>(null);

  const params = useLocalSearchParams<{ id: string | string[] }>();
  const peerUid = Array.isArray(params.id) ? params.id[0] : params.id;

  const myUid = storeDemo ? profile?.id ?? "" : authedUid ?? "";
  const myName = profile?.name ?? "You";

  const encounter = useMemo(
    () => allEncounters.find((e) => e.id === peerUid),
    [allEncounters, peerUid],
  );
  const peerName = encounter?.realName ?? t("chat.unknownUser");
  const peerPhoto = encounter?.photoUri;

  const chatId = useMemo(
    () => (myUid && peerUid ? getChatId(myUid, peerUid) : ""),
    [myUid, peerUid],
  );

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [meta, setMeta] = useState<ChatMeta | null | undefined>(undefined);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [pendingMedia, setPendingMedia] = useState<string | null>(null);
  const [preparingPhoto, setPreparingPhoto] = useState(false);
  const [imageUploadStatus, setImageUploadStatus] =
    useState<ChatPhotoUploadStatus>("idle");
  const [imageUploadProgress, setImageUploadProgress] = useState<number | null>(
    null,
  );
  const [viewerUri, setViewerUri] = useState<string | null>(null);

  // Long-press action menu state
  const [actionMessage, setActionMessage] = useState<ChatMessage | null>(null);

  // Reply state
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);

  // Voice message state
  const [pendingAudio, setPendingAudio] = useState<string | null>(null);
  const [pendingAudioMs, setPendingAudioMs] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSecs, setRecordSecs] = useState(0);
  const uploadedAttachmentCacheRef =
    useRef<UploadedChatDraftAttachment | null>(null);
  const pendingImageUploadRef = useRef<PendingChatImageUpload | null>(null);
  const imagePickerInProgressRef = useRef(false);
  const imagePickerRequestIdRef = useRef(0);
  const photoPreparationIdRef = useRef(0);
  // Invalidate async image operations when the screen unmounts.
  useEffect(() => {
    return () => {
      imagePickerRequestIdRef.current += 1;
      photoPreparationIdRef.current += 1;
      pendingImageUploadRef.current?.handle.cancel();
      pendingImageUploadRef.current = null;
    };
  }, []);

  const listRef = useRef<FlatList<ListItem>>(null);

  useEffect(() => {
    if (!storeDemo || !encounter || !peerUid) return;
    const demoConversation = buildStoreDemoChat(peerUid, myUid);
    setMessages(demoConversation.messages);
    setMeta(demoConversation.meta);
    setConnectionQuality({
      messageCount: demoConversation.messages.length,
      hasMetInRealLife: true,
    });
  }, [storeDemo, encounter?.id, myUid, peerUid]);

  const isLoading = meta === undefined;
  const isMyTurn =
    meta === undefined ||
    meta === null ||
    meta.nextSenderUid === null ||
    meta.nextSenderUid === myUid;
  const canSend =
    isMyTurn &&
    (text.trim().length > 0 || pendingMedia !== null || pendingAudio !== null) &&
    !sending &&
    !isRecording &&
    !preparingPhoto;
  const charsLeft = MAX_CHARS - text.length;

  const todayLabel = t("chat.today");
  const yesterdayLabel = t("chat.yesterday");

  // Filter out messages cleared by this user
  const visibleMessages = useMemo(() => {
    const clearedAt = meta?.clearedAt?.[myUid] ?? 0;
    return clearedAt > 0 ? messages.filter((m) => m.sentAt > clearedAt) : messages;
  }, [messages, meta, myUid]);

  const listItems = useMemo((): ListItem[] => {
    const items: ListItem[] = [];
    let lastDay = "";
    for (const msg of visibleMessages) {
      const dayLabel = getDayLabel(msg.sentAt, todayLabel, yesterdayLabel);
      if (dayLabel !== lastDay) {
        items.push({ type: "date", label: dayLabel, key: `date-${dayLabel}` });
        lastDay = dayLabel;
      }
      items.push({ type: "message", message: msg });
    }
    return items;
  }, [visibleMessages, todayLabel, yesterdayLabel]);

  // Subscribe to chat meta (turn state + last message)
  useEffect(() => {
    if (storeDemo || !myUid || !peerUid) return;
    let cancelled = false;
    let unsubFn: (() => void) | null = null;
    void subscribeToChatMeta(myUid, peerUid, (m) => {
      if (!cancelled) setMeta(m);
    }).then((unsub) => {
      if (cancelled) unsub();
      else unsubFn = unsub;
    });
    return () => {
      cancelled = true;
      if (unsubFn) unsubFn();
    };
  }, [myUid, peerUid, storeDemo]);

  // Subscribe to messages
  useEffect(() => {
    if (storeDemo || !myUid || !peerUid) return;
    let cancelled = false;
    let unsubFn: (() => void) | null = null;
    void subscribeToMessages(myUid, peerUid, (msgs) => {
      if (!cancelled) setMessages(msgs);
    }).then((unsub) => {
      if (cancelled) unsub();
      else unsubFn = unsub;
    });
    return () => {
      cancelled = true;
      if (unsubFn) unsubFn();
    };
  }, [myUid, peerUid, storeDemo]);

  // Scroll to bottom on new messages
  useEffect(() => {
    if (listItems.length === 0) return;
    const t2 = setTimeout(
      () => listRef.current?.scrollToEnd({ animated: true }),
      80,
    );
    return () => clearTimeout(t2);
  }, [listItems.length]);

  // Mark read when messages arrive
  useEffect(() => {
    if (storeDemo || !myUid || !peerUid || visibleMessages.length === 0) return;
    void markChatRead(myUid, peerUid);
  }, [myUid, peerUid, visibleMessages.length, storeDemo]);

  // Fetch quality-threshold data when entering the chat so the Rate button
  // can check the 10-message or "met in real life" gate immediately.
  useEffect(() => {
    if (storeDemo || !myUid || !peerUid) return;
    api
      .getConnectionQuality({ uid: myUid }, peerUid)
      .then((q) => setConnectionQuality(q))
      .catch(() => {});
  }, [myUid, peerUid, storeDemo]);

  const cancelPendingImageUpload = useCallback(() => {
    photoPreparationIdRef.current += 1;
    const pendingUpload = pendingImageUploadRef.current;
    pendingImageUploadRef.current = null;
    pendingUpload?.handle.cancel();
    uploadedAttachmentCacheRef.current = null;
    setImageUploadStatus("idle");
    setImageUploadProgress(null);
  }, []);

  const startPendingImageUpload = useCallback(
    (localUri: string): Promise<UploadedChatDraftAttachment | null> => {
      const current = pendingImageUploadRef.current;
      if (current?.localUri === localUri) return current.promise;

      current?.handle.cancel();
      uploadedAttachmentCacheRef.current = null;
      setImageUploadStatus("uploading");
      setImageUploadProgress(null);

      let uploadRecord: PendingChatImageUpload | null = null;
      const handle = startChatMediaUpload(
        myUid,
        peerUid,
        localUri,
        (sentBytes, totalBytes) => {
          if (
            uploadRecord &&
            pendingImageUploadRef.current === uploadRecord &&
            totalBytes > 0
          ) {
            setImageUploadProgress(Math.min(1, sentBytes / totalBytes));
          }
        },
      );
      const promise = handle.promise
        .then((remoteUri) => {
          const attachment: UploadedChatDraftAttachment = {
            localUri,
            remoteUri,
            mediaType: "image",
          };
          if (uploadRecord && pendingImageUploadRef.current === uploadRecord) {
            uploadedAttachmentCacheRef.current = attachment;
            setImageUploadStatus("ready");
            setImageUploadProgress(1);
          }
          return attachment;
        })
        .catch(() => {
          if (uploadRecord && pendingImageUploadRef.current === uploadRecord) {
            pendingImageUploadRef.current = null;
            setImageUploadStatus("failed");
            setImageUploadProgress(null);
          }
          return null;
        });

      uploadRecord = { localUri, handle, promise };
      pendingImageUploadRef.current = uploadRecord;
      return promise;
    },
    [myUid, peerUid],
  );

  const handlePickImage = useCallback(async () => {
    if (
      !isMyTurn ||
      sending ||
      storeDemo ||
      imagePickerInProgressRef.current
    ) return;
    imagePickerInProgressRef.current = true;
    const pickerRequestId = ++imagePickerRequestIdRef.current;
    setPreparingPhoto(true);
    let selectionId: number | null = null;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: false,
        quality: 0.82,
      });
      if (pickerRequestId !== imagePickerRequestIdRef.current) return;
      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        imagePickerInProgressRef.current = false;
        cancelPendingImageUpload();
        selectionId = ++photoPreparationIdRef.current;
        setPendingMedia(asset.uri);
        setImageUploadStatus("preparing");
        setImageUploadProgress(null);
        setSendError(null);

        const prepared = await prepareChatImage(
          asset.uri,
          asset.width,
          asset.height,
          asset.mimeType,
          asset.fileSize,
        );
        if (selectionId !== photoPreparationIdRef.current) return;
        setPendingMedia(prepared.uri);
        void startPendingImageUpload(prepared.uri);
      }
    } catch (error) {
      if (selectionId === null || selectionId === photoPreparationIdRef.current) {
        if (selectionId !== null) {
          setPendingMedia(null);
          setImageUploadStatus("idle");
          setImageUploadProgress(null);
        }
        Alert.alert(
          "Photo not ready",
          error instanceof Error ? error.message : "Could not prepare this photo.",
        );
      }
    } finally {
      if (pickerRequestId === imagePickerRequestIdRef.current) {
        imagePickerInProgressRef.current = false;
        if (
          selectionId === null ||
          selectionId === photoPreparationIdRef.current
        ) {
          setPreparingPhoto(false);
        }
      }
    }
  }, [
    isMyTurn,
    sending,
    storeDemo,
    cancelPendingImageUpload,
    startPendingImageUpload,
  ]);

  const handleToggleRecording = useCallback(async () => {
    if (!isMyTurn || sending) return;
    if (isRecording) {
      setIsRecording(false);
      if (recordTimerRef.current) {
        clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      try {
        if (!audioRecorder.isRecording) return;
        await audioRecorder.stop();
        const uri = audioRecorder.uri;
        if (uri) {
          uploadedAttachmentCacheRef.current = null;
          setPendingAudio(uri);
          setPendingAudioMs(
            audioRecorder.getStatus().durationMillis || recordSecs * 1000,
          );
          setSendError(null);
        }
      } catch {
        // ignore transient recording errors
      } finally {
        // Always reset audio mode after stopping so playback works normally
        // and the AVAudioSession isn't left in PlayAndRecord for the next attempt.
        setAudioModeAsync({
          allowsRecording: false,
          playsInSilentMode: true,
        }).catch(() => {});
      }
      setRecordSecs(0);
    } else {
      uploadedAttachmentCacheRef.current = null;
      setPendingAudio(null);

      // Defensive: unload any stale recording object that was never cleaned up
      // (e.g. a previous attempt that errored out mid-way).
      if (audioRecorder.isRecording) {
        try { await audioRecorder.stop(); } catch {}
      }

      try {
        // Request mic permission first — on iOS we must have a decision before
        // activating the AVAudioSession in PlayAndRecord mode. Trying to activate
        // the session before the permission is resolved can raise an uncaught
        // AVAudioSession exception on certain iOS versions.
        const { granted } = await requestRecordingPermissionsAsync();
        if (!granted) {
          Alert.alert(
            "Microphone access needed",
            "Please allow microphone access in Settings to send voice messages.",
          );
          return;
        }
        await setAudioModeAsync({
          allowsRecording: true,
          playsInSilentMode: true,
          interruptionMode: "duckOthers",
        });
        await audioRecorder.prepareToRecordAsync();
        audioRecorder.record();
        setIsRecording(true);
        setRecordSecs(0);
        recordTimerRef.current = setInterval(() => setRecordSecs((s) => s + 1), 1000);
      } catch (err) {
        console.warn("[recording] start failed:", err);
        setAudioModeAsync({
          allowsRecording: false,
          playsInSilentMode: true,
        }).catch(() => {});
        Alert.alert("Error", "Could not start recording. Please try again.");
      }
    }
  }, [audioRecorder, isMyTurn, sending, isRecording, recordSecs]);

  const handleSend = useCallback(async () => {
    if (!canSend || !myUid || !peerUid) return;
    const trimmed = text.trim();
    if (!trimmed && !pendingMedia && !pendingAudio) return;

    setSending(true);
    setSendError(null);

    if (storeDemo) {
      setMessages((previous) => [
        ...previous,
        {
          id: `store-demo-message-${Date.now()}`,
          from: myUid,
          text: trimmed,
          sentAt: Date.now(),
        },
      ]);
      setText("");
      setSending(false);
      return;
    }

    const capturedMedia = pendingMedia;
    const capturedAudio = pendingAudio;
    const capturedAudioMs = pendingAudioMs;
    const capturedReplyTo = replyingTo;
    setText("");
    setPendingMedia(capturedMedia);
    setPendingAudio(null);
    setPendingAudioMs(0);
    setReplyingTo(null);

    const replyToPayload = capturedReplyTo
      ? {
          id: capturedReplyTo.id,
          from: capturedReplyTo.from,
          text: capturedReplyTo.text,
          ...(capturedReplyTo.mediaType ? { mediaType: capturedReplyTo.mediaType } : {}),
        }
      : null;

    const result = await attemptChatDraftDelivery(
      {
        text: trimmed,
        mediaUri: capturedMedia,
        audioUri: capturedAudio,
        audioDurationMs: capturedAudioMs,
        replyTo: replyToPayload,
      },
      uploadedAttachmentCacheRef.current,
      {
        uploadImage: async (uri) => {
          const attachment = await startPendingImageUpload(uri);
          if (!attachment) throw new Error("Photo upload failed");
          return attachment.remoteUri;
        },
        uploadAudio: (uri) => uploadChatAudio(myUid, peerUid, uri),
        send: (messageText, options) => {
          if (capturedMedia) setImageUploadStatus("sending");
          return sendMessage(myUid, peerUid, messageText, options);
        },
      },
    );
    uploadedAttachmentCacheRef.current = result.ok
      ? null
      : result.cachedAttachment;

    if (result.ok) {
      setPendingMedia(null);
      setPendingAudio(null);
      setPendingAudioMs(0);
      setReplyingTo(null);
      pendingImageUploadRef.current = null;
      setImageUploadStatus("idle");
      setImageUploadProgress(null);
    } else {
      if (capturedMedia) setImageUploadStatus("failed");
      setSendError(t("chat.sendFailed"));
      setText(trimmed);
      setPendingMedia(capturedMedia);
      setPendingAudio(capturedAudio);
      setPendingAudioMs(capturedAudioMs);
      setReplyingTo(capturedReplyTo);
    }
    setSending(false);
  }, [
    canSend,
    myUid,
    peerUid,
    text,
    pendingMedia,
    pendingAudio,
    pendingAudioMs,
    replyingTo,
    t,
    storeDemo,
    startPendingImageUpload,
  ]);

  // AsyncStorage key for the 14-day frequency cap per connection.
  const reviewPromptKey = `@met/review_prompt_${peerUid ?? "unknown"}_last_date`;

  const handleRateConnection = useCallback(async () => {
    const threshold =
      (connectionQuality?.messageCount ?? 0) >= 10 ||
      connectionQuality?.hasMetInRealLife === true;

    if (!threshold) {
      Alert.alert(
        "Keep chatting!",
        "The more you connect, the more accurate your rating will be. You can rate after 10 messages or once you've met in person.",
        [{ text: "Got it" }],
      );
      return;
    }

    // 14-day frequency cap
    const raw = await AsyncStorage.getItem(reviewPromptKey).catch(() => null);
    if (raw) {
      const daysSince = (Date.now() - Number(raw)) / (1000 * 60 * 60 * 24);
      if (daysSince < 14) {
        Alert.alert(
          "Already rated recently",
          "You can rate this connection again in a few weeks.",
          [{ text: "OK" }],
        );
        return;
      }
    }

    setShowReviewModal(true);
  }, [connectionQuality, reviewPromptKey]);

  const handleClearHistory = useCallback(() => {
    Alert.alert(
      t("chat.clearHistoryTitle"),
      t("chat.clearHistoryConfirm"),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("chat.clearHistoryAction"),
          style: "destructive",
          onPress: async () => {
            try {
              await clearChatHistory(myUid, peerUid);
            } catch {
              // silently ignore
            }
          },
        },
      ],
    );
  }, [myUid, peerUid, t]);

  const handleDeleteConversation = useCallback(() => {
    Alert.alert(
      t("chat.deleteConversationTitle"),
      t("chat.deleteConversationConfirm"),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("chat.deleteConversationAction"),
          style: "destructive",
          onPress: () => {
            const lastMessageAt = Math.max(
              meta?.lastMessage?.sentAt ?? 0,
              messages[messages.length - 1]?.sentAt ?? 0,
            );
            let removal: ReturnType<typeof startConversationRemoval>;
            try {
              removal = startConversationRemoval(myUid, peerUid, lastMessageAt);
            } catch (error) {
              console.warn("[chat] could not start conversation removal", error);
              Alert.alert(
                t("chat.deleteConversationTitle"),
                "Could not remove this conversation. Please try again.",
              );
              return;
            }

            void removal.localPersistence.catch((error) => {
              console.warn("[chat] failed to persist local removal", error);
            });
            void removal.serverSync.catch((error) => {
              console.warn("[chat] failed to sync conversation removal", error);
              Alert.alert(
                t("chat.deleteConversationTitle"),
                "Could not remove this conversation. Please try again.",
              );
            });
            router.back();
          },
        },
      ],
    );
  }, [myUid, peerUid, router, t, meta?.lastMessage?.sentAt, messages]);

  const handleChatOptions = useCallback(() => {
    Alert.alert(
      t("chat.options"),
      undefined,
      [
        {
          text: t("tabs.events.friendPlanTitle"),
          onPress: () => {
            if (!peerUid) return;
            router.push({
              pathname: "/event-create",
              params: {
                mode: "plan",
                inviteeUid: peerUid,
                inviteeName: peerName,
                inviteePhotoUrl: peerPhoto ?? "",
              },
            } as never);
          },
        },
        {
          text: t("tabs.events.createHangout"),
          onPress: () => {
            if (!peerUid) return;
            router.push({
              pathname: "/event-create",
              params: {
                mode: "hangout",
                inviteeUid: peerUid,
                inviteeName: peerName,
                inviteePhotoUrl: peerPhoto ?? "",
              },
            } as never);
          },
        },
        {
          text: "We met in real life!",
          onPress: () => {
            if (!myUid || !peerUid) return;
            api.markAsMet({ uid: myUid }, peerUid).then(() => {
              setConnectionQuality((q) =>
                q ? { ...q, hasMetInRealLife: true } : q,
              );
              Alert.alert("Marked as met!", "Your connection is now verified as a real-life meeting.");
            }).catch(() => {});
          },
        },
        {
          text: t("chat.clearHistoryAction"),
          style: "destructive",
          onPress: handleClearHistory,
        },
        {
          text: t("chat.deleteConversationAction"),
          style: "destructive",
          onPress: handleDeleteConversation,
        },
        { text: t("common.cancel"), style: "cancel" },
      ],
    );
  }, [
    handleClearHistory,
    handleDeleteConversation,
    myUid,
    peerName,
    peerPhoto,
    peerUid,
    router,
    t,
  ]);

  const renderItem = useCallback(
    ({ item, index }: { item: ListItem; index: number }) => {
      if (item.type === "date") {
        return <DatePill label={item.label} colors={colors} />;
      }
      const msg = item.message;
      const isMine = msg.from === myUid;
      const prevItem = listItems[index - 1];
      const prevMsg =
        prevItem?.type === "message" ? prevItem.message : undefined;
      const showAvatar = !isMine && (!prevMsg || prevMsg.from !== msg.from);
      return (
        <MessageBubble
          message={msg}
          isMine={isMine}
          showAvatar={showAvatar}
          peerPhoto={peerPhoto}
          peerName={peerName}
          myUid={myUid}
          myName={myName}
          chatId={chatId}
          colors={colors}
          onImagePress={setViewerUri}
          onLongPress={setActionMessage}
        />
      );
    },
    [myUid, myName, listItems, peerPhoto, peerName, chatId, colors],
  );

  if (!encounter) {
    return (
      <View
        style={[
          styles.container,
          {
            backgroundColor: colors.background,
            paddingTop: insets.top + 24,
          },
        ]}
      >
        <Stack.Screen options={{ headerShown: false }} />
        <Pressable onPress={() => router.back()} style={styles.backFallback}>
          <Feather name="arrow-left" size={22} color={colors.foreground} />
        </Pressable>
        <Text style={[styles.goneText, { color: colors.foreground }]}>
          {t("connection.gone")}
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* ── Header ── */}
      <View
        style={[
          styles.header,
          {
            backgroundColor: colors.card,
            borderBottomColor: colors.border,
            paddingTop: insets.top + (Platform.OS === "web" ? 67 : 0) + 10,
          },
        ]}
      >
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          style={styles.headerBtn}
          accessibilityLabel={t("common.back")}
        >
          <Feather name="arrow-left" size={22} color={colors.foreground} />
        </Pressable>

        <Pressable
          onPress={() => router.push(`/connection/${peerUid}`)}
          style={styles.headerCenter}
          hitSlop={4}
        >
          <Avatar uri={peerPhoto} size={36} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text
              style={[styles.headerName, { color: colors.foreground }]}
              numberOfLines={1}
            >
              {peerName}
            </Text>
            <Text
              style={[
                styles.headerSub,
                {
                  color: isMyTurn ? colors.primary : colors.mutedForeground,
                },
              ]}
              numberOfLines={1}
            >
              {isLoading
                ? "…"
                : isMyTurn
                  ? t("chat.yourTurnShort")
                  : t("chat.theirTurnShort", { name: peerName })}
            </Text>
          </View>
        </Pressable>

        {/* Rate Connection button — subtle star icon in the header */}
        <Pressable
          onPress={handleRateConnection}
          hitSlop={12}
          style={styles.headerBtn}
          accessibilityLabel="Rate connection"
        >
          <Feather
            name="star"
            size={20}
            color={
              (connectionQuality?.messageCount ?? 0) >= 10 ||
              connectionQuality?.hasMetInRealLife
                ? "#FFB800"
                : colors.mutedForeground
            }
          />
        </Pressable>

        {/* Chat options button */}
        <Pressable
          onPress={handleChatOptions}
          hitSlop={12}
          style={styles.headerBtn}
          accessibilityLabel={t("chat.options")}
        >
          <Feather name="more-vertical" size={20} color={colors.foreground} />
        </Pressable>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        {/* ── Content area ── */}
        {isLoading ? (
          <View style={styles.centered}>
            <Text style={[styles.loadingText, { color: colors.mutedForeground }]}>
              {t("common.loading")}
            </Text>
          </View>
        ) : listItems.length === 0 ? (
          <View style={styles.emptyWrap}>
            <View
              style={[
                styles.emptyIconWrap,
                { backgroundColor: `${colors.primary}18` },
              ]}
            >
              <Feather name="message-circle" size={34} color={colors.primary} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
              {t("chat.emptyTitle")}
            </Text>
            <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
              {isMyTurn
                ? t("chat.emptySubYourTurn", { name: peerName })
                : t("chat.emptySubTheirTurn", { name: peerName })}
            </Text>
            {/* ── Ice-breaker suggestion ── */}
            <View
              style={{
                marginTop: 8,
                marginHorizontal: 0,
                padding: 14,
                borderRadius: 12,
                backgroundColor: `${colors.primary}12`,
                borderWidth: 1,
                borderColor: `${colors.primary}25`,
                gap: 6,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Feather name="zap" size={13} color={colors.primary} />
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 12, color: colors.primary }}>
                  Break the ice
                </Text>
              </View>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 14, color: colors.foreground, lineHeight: 20 }}>
                {(encounter?.encounterCount ?? 1) >= 5
                  ? `You've crossed paths ${encounter?.encounterCount ?? "several"} times${encounter?.lastLocation ? ` near ${encounter.lastLocation}` : ""}. They already know your face — say something.`
                  : encounter?.lastLocation
                  ? `You were both near ${encounter.lastLocation}. That's already something to talk about.`
                  : (encounter?.encounterCount ?? 1) > 1
                  ? `You've crossed paths ${encounter?.encounterCount} times. Be the one who starts.`
                  : "Send something genuine — not just \"hey\". You've already met in person."}
              </Text>
            </View>

            <View
              style={[
                styles.hintPill,
                {
                  backgroundColor: colors.muted,
                  borderColor: colors.border,
                },
              ]}
            >
              <Feather name="refresh-cw" size={12} color={colors.mutedForeground} />
              <Text
                style={[styles.hintText, { color: colors.mutedForeground }]}
              >
                {t("chat.pingPongHint")}
              </Text>
            </View>
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={listItems}
            keyExtractor={(item) =>
              item.type === "date" ? item.key : item.message.id
            }
            renderItem={renderItem}
            ListHeaderComponent={null}
            contentContainerStyle={styles.messageList}
            showsVerticalScrollIndicator={false}
            onContentSizeChange={() =>
              listRef.current?.scrollToEnd({ animated: false })
            }
          />
        )}

        {/* ── Turn banner ── */}
        <View
          style={[
            styles.turnBanner,
            {
              backgroundColor: colors.card,
              borderTopColor: colors.border,
            },
          ]}
        >
          <View
            style={[
              styles.turnPill,
              {
                backgroundColor: isMyTurn
                  ? `${colors.primary}15`
                  : colors.muted,
              },
            ]}
          >
            <View
              style={[
                styles.turnDot,
                {
                  backgroundColor: isMyTurn
                    ? colors.primary
                    : colors.mutedForeground,
                },
              ]}
            />
            <Text
              style={[
                styles.turnText,
                {
                  color: isMyTurn
                    ? colors.primary
                    : colors.mutedForeground,
                },
              ]}
            >
              {isMyTurn
                ? t("chat.yourTurn")
                : t("chat.waitingFor", { name: peerName })}
            </Text>
          </View>
        </View>

        {/* ── Send error ── */}
        {sendError !== null ? (
          <Text style={[styles.errorText, { color: "#ef4444" }]}>
            {sendError}
          </Text>
        ) : null}

        {/* ── Reply preview strip ── */}
        {replyingTo !== null ? (
          <View
            style={[
              styles.replyPreviewBar,
              {
                backgroundColor: colors.card,
                borderTopColor: colors.border,
                borderLeftColor: colors.primary,
              },
            ]}
          >
            <View style={styles.replyPreviewContent}>
              <Text
                style={[styles.replyPreviewLabel, { color: colors.primary }]}
              >
                {t("chat.replyingTo")}{" "}
                {replyingTo.from === myUid ? myName : peerName}
              </Text>
              <Text
                style={[
                  styles.replyPreviewText,
                  { color: colors.mutedForeground },
                ]}
                numberOfLines={1}
              >
                {replyingTo.mediaType === "image" && !replyingTo.text
                  ? "Photo"
                  : replyingTo.mediaType === "audio" && !replyingTo.text
                    ? "Voice message"
                    : replyingTo.text}
              </Text>
            </View>
            <Pressable
              onPress={() => setReplyingTo(null)}
              hitSlop={10}
              style={[styles.replyPreviewClose, { backgroundColor: colors.muted }]}
              accessibilityLabel={t("chat.cancelReply")}
            >
              <Feather name="x" size={14} color={colors.mutedForeground} />
            </Pressable>
          </View>
        ) : null}

        {/* ── Recording indicator ── */}
        {isRecording ? (
          <View
            style={[
              styles.mediaPreviewBar,
              { backgroundColor: colors.card, borderTopColor: colors.border },
            ]}
          >
            <View style={styles.recordingRow}>
              <View style={[styles.recordingDot, { backgroundColor: "#ef4444" }]} />
              <Text style={[styles.recordingTimer, { color: colors.foreground }]}>
                {`${Math.floor(recordSecs / 60)}:${String(recordSecs % 60).padStart(2, "0")}`}
              </Text>
            </View>
            <Text style={[{ fontFamily: "Inter_400Regular", fontSize: 13 }, { color: colors.mutedForeground }]}>
              Tap ■ to finish
            </Text>
          </View>
        ) : null}

        {/* ── Pending audio preview ── */}
        {pendingAudio !== null && !isRecording ? (
          <View
            style={[
              styles.mediaPreviewBar,
              { backgroundColor: colors.card, borderTopColor: colors.border },
            ]}
          >
            <View style={{ flex: 1 }}>
              <AudioPlayer
                uri={pendingAudio}
                durationMs={pendingAudioMs}
                isMine={false}
                colors={colors}
              />
            </View>
            <Pressable
              onPress={() => {
                if (
                  uploadedAttachmentCacheRef.current?.localUri === pendingAudio
                ) {
                  uploadedAttachmentCacheRef.current = null;
                }
                setPendingAudio(null);
                setPendingAudioMs(0);
              }}
              style={[styles.mediaRemoveBtn, { backgroundColor: colors.muted }]}
              hitSlop={8}
            >
              <Feather name="x" size={14} color={colors.foreground} />
            </Pressable>
          </View>
        ) : null}

        {/* ── Pending media preview strip ── */}
        {pendingMedia !== null ? (
          <ChatPhotoDraftPreview
            uri={pendingMedia}
            status={imageUploadStatus}
            progress={imageUploadProgress}
            onPress={() => setViewerUri(pendingMedia)}
            onRemove={() => {
              cancelPendingImageUpload();
              setPendingMedia(null);
              setPreparingPhoto(false);
              setSendError(null);
            }}
            disabled={sending}
          />
        ) : null}

        {preparingPhoto && pendingMedia === null ? (
          <View
            style={[
              styles.mediaPreviewBar,
              {
                backgroundColor: colors.card,
                borderTopColor: colors.border,
              },
            ]}
            accessibilityLiveRegion="polite"
            testID="chat-image-preparing-status"
          >
            <ActivityIndicator size="small" color={colors.primary} />
            <Text
              style={[
                styles.photoUploadStatusText,
                { color: colors.mutedForeground },
              ]}
            >
              {t("chat.preparingPhoto")}
            </Text>
          </View>
        ) : null}

        {/* ── Input bar ── */}
        <View
          style={[
            styles.inputBar,
            {
              backgroundColor: colors.card,
              borderTopColor: colors.border,
              paddingBottom:
                insets.bottom + (Platform.OS === "web" ? 20 : 4),
            },
          ]}
        >
          {/* Photo attach button */}
          <Pressable
            onPress={handlePickImage}
            disabled={!isMyTurn || sending || preparingPhoto || storeDemo}
            style={({ pressed }) => [
              styles.photoBtn,
              {
                opacity:
                  !isMyTurn || sending || preparingPhoto || storeDemo
                    ? 0.35
                    : pressed
                      ? 0.6
                      : 1,
              },
            ]}
            accessibilityLabel={t("chat.attachPhoto")}
          >
            <Feather name="image" size={22} color={colors.mutedForeground} />
          </Pressable>

          {/* Voice message button */}
          <Pressable
            onPress={handleToggleRecording}
            disabled={!isMyTurn || sending}
            style={({ pressed }) => [
              styles.photoBtn,
              {
                backgroundColor: isRecording ? "#ef4444" : "transparent",
                borderRadius: 22,
                opacity: !isMyTurn || sending ? 0.35 : pressed ? 0.6 : 1,
              },
            ]}
            accessibilityLabel={isRecording ? "Stop recording" : "Record voice message"}
          >
            <Feather
              name={isRecording ? "square" : "mic"}
              size={22}
              color={isRecording ? "#ffffff" : colors.mutedForeground}
            />
          </Pressable>

          <View
            style={[
              styles.inputWrap,
              {
                backgroundColor: colors.muted,
                borderColor: colors.border,
                opacity: isMyTurn ? 1 : 0.5,
              },
            ]}
          >
            <TextInput
              value={text}
              onChangeText={(v) => {
                setText(v.slice(0, MAX_CHARS));
                setSendError(null);
              }}
              placeholder={
                isMyTurn
                  ? t("chat.inputPlaceholder")
                  : t("chat.inputPlaceholderLocked", { name: peerName })
              }
              placeholderTextColor={colors.mutedForeground}
              editable={isMyTurn && !sending}
              multiline
              style={[styles.textInput, { color: colors.foreground }]}
              returnKeyType="default"
              blurOnSubmit={false}
            />
            {text.length > 400 ? (
              <Text
                style={[
                  styles.charCount,
                  {
                    color:
                      charsLeft <= 0 ? "#ef4444" : colors.mutedForeground,
                  },
                ]}
              >
                {charsLeft}
              </Text>
            ) : null}
          </View>

          <Pressable
            onPress={handleSend}
            disabled={!canSend}
            accessibilityState={{ disabled: !canSend, busy: sending }}
            style={({ pressed }) => [
              styles.sendBtn,
              {
                backgroundColor: canSend ? actionColor : colors.muted,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
            accessibilityLabel={t("common.send")}
          >
            {sending ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <Feather
                name="send"
                size={18}
                color={canSend ? "#ffffff" : colors.mutedForeground}
              />
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      {/* ── Fullscreen image viewer ── */}
      <Modal
        visible={viewerUri !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setViewerUri(null)}
        statusBarTranslucent
      >
        <Pressable
          style={styles.viewerOverlay}
          onPress={() => setViewerUri(null)}
        >
          <Image
            source={{ uri: viewerUri ?? "" }}
            style={styles.viewerImage}
            contentFit="contain"
            cachePolicy="memory-disk"
          />
        </Pressable>
      </Modal>

      {/* ── Long-press action menu ── */}
      <MessageActionMenu
        visible={actionMessage !== null}
        message={actionMessage}
        isMine={actionMessage?.from === myUid}
        myUid={myUid}
        chatId={chatId}
        colors={colors}
        peerName={peerName}
        onClose={() => setActionMessage(null)}
        onReply={(msg) => {
          setActionMessage(null);
          setReplyingTo(msg);
        }}
        onDeleteDone={() => setActionMessage(null)}
      />

      {/* ── Vibe review (triggered via Rate Connection button) ── */}
      <ReviewModal
        visible={showReviewModal}
        receiverUid={peerUid ?? ""}
        receiverName={peerName}
        onDone={() => {
          setShowReviewModal(false);
          // Record timestamp for 14-day frequency cap.
          AsyncStorage.setItem(reviewPromptKey, String(Date.now())).catch(
            () => {},
          );
        }}
      />
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1 },

  backFallback: { padding: 16 },
  goneText: { fontFamily: "Inter_400Regular", fontSize: 15, padding: 24 },

  // Header
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 6,
  },
  headerBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  headerCenter: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minWidth: 0,
  },
  headerName: { fontFamily: "Inter_700Bold", fontSize: 16 },
  headerSub: { fontFamily: "Inter_500Medium", fontSize: 12, marginTop: 1 },

  // Loading / centered
  centered: { flex: 1, alignItems: "center", justifyContent: "center" },
  loadingText: { fontFamily: "Inter_400Regular", fontSize: 15 },

  // Empty state
  emptyWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 36,
    gap: 12,
  },
  emptyIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emptyTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 19,
    textAlign: "center",
  },
  emptySub: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
  },
  hintPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 4,
  },
  hintText: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    lineHeight: 17,
    fontStyle: "italic",
  },

  // Message list
  messageList: { paddingVertical: 14, paddingHorizontal: 12, gap: 2 },

  // Date separator
  datePillWrap: { alignItems: "center", marginVertical: 10 },
  datePill: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12 },
  datePillText: { fontFamily: "Inter_500Medium", fontSize: 11 },

  // Message bubbles
  bubbleRow: { flexDirection: "row", marginVertical: 2 },
  bubbleRowRight: { justifyContent: "flex-end" },
  bubbleRowLeft: { justifyContent: "flex-start" },
  avatarSlot: {
    width: 36,
    alignItems: "center",
    justifyContent: "flex-end",
  },
  bubbleContent: { maxWidth: "78%" },
  bubbleContentRight: { alignItems: "flex-end" },
  bubbleContentLeft: { alignItems: "flex-start", marginLeft: 4 },
  bubble: { paddingHorizontal: 14, paddingVertical: 10, marginBottom: 3 },
  bubbleMine: { borderTopLeftRadius: 22, borderTopRightRadius: 22, borderBottomLeftRadius: 22, borderBottomRightRadius: 5 },
  bubbleTheirs: { borderTopLeftRadius: 22, borderTopRightRadius: 22, borderBottomRightRadius: 22, borderBottomLeftRadius: 5 },
  bubbleDeleted: { opacity: 0.7 },
  bubbleText: {
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    lineHeight: 22,
  },
  bubbleDeletedText: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 20,
    fontStyle: "italic",
  },
  bubbleTime: {
    fontFamily: "Inter_400Regular",
    fontSize: 10,
    marginHorizontal: 4,
    marginBottom: 2,
  },

  // Reply quote inside bubble
  replyQuote: {
    borderLeftWidth: 3,
    paddingLeft: 8,
    paddingVertical: 4,
    paddingRight: 4,
    marginBottom: 6,
    borderRadius: 4,
  },
  replyQuoteAuthor: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    marginBottom: 2,
  },
  replyQuoteText: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    lineHeight: 16,
  },

  // Reaction badges below bubble
  reactionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
    marginTop: 2,
    marginBottom: 2,
  },
  reactionBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  reactionEmoji: { fontSize: 13 },
  reactionCount: { fontFamily: "Inter_500Medium", fontSize: 11 },

  // Turn banner
  turnBanner: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    alignItems: "flex-start",
  },
  turnPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  turnDot: { width: 7, height: 7, borderRadius: 4 },
  turnText: { fontFamily: "Inter_500Medium", fontSize: 13 },

  // Error
  errorText: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    textAlign: "center",
    paddingHorizontal: 16,
    paddingBottom: 4,
  },

  // Reply preview strip (above input bar)
  replyPreviewBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: 3,
    gap: 8,
  },
  replyPreviewContent: { flex: 1 },
  replyPreviewLabel: { fontFamily: "Inter_600SemiBold", fontSize: 12, marginBottom: 1 },
  replyPreviewText: { fontFamily: "Inter_400Regular", fontSize: 12 },
  replyPreviewClose: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },

  // Input bar
  inputBar: {
    flexDirection: "row",
    alignItems: "flex-end",
    paddingHorizontal: 12,
    paddingTop: 10,
    gap: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  inputWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "flex-end",
    borderTopLeftRadius: 24,
    borderBottomRightRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 44,
    maxHeight: 120,
  },
  textInput: {
    flex: 1,
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    lineHeight: 22,
    padding: 0,
    maxHeight: 100,
  },
  charCount: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    alignSelf: "flex-end",
    marginLeft: 6,
    marginBottom: 1,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },

  // Photo button (left of text input)
  photoBtn: {
    width: 36,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },

  // Pending media preview strip (above input bar)
  mediaPreviewBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  photoUploadStatusText: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
  },
  mediaRemoveBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },

  // Fullscreen image viewer
  viewerOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.95)",
    alignItems: "center",
    justifyContent: "center",
  },
  viewerImage: {
    width: "100%",
    height: "80%",
  },

  // Long-press action menu
  menuOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  menuSheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    paddingBottom: 8,
    overflow: "hidden",
  },
  menuReactionRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    paddingHorizontal: 12,
    paddingVertical: 16,
  },
  menuReactionBtn: {
    padding: 6,
  },
  menuReactionEmoji: { fontSize: 28 },
  menuDivider: { height: StyleSheet.hairlineWidth, marginHorizontal: 0 },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  menuItemText: {
    fontFamily: "Inter_400Regular",
    fontSize: 16,
  },
  menuCancelText: {
    textAlign: "center",
    flex: 1,
  },

  // Audio player in message bubble
  audioPlayer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minWidth: 160,
    paddingVertical: 2,
  },
  audioPlayBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  audioTrack: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(128,128,128,0.3)",
    overflow: "hidden",
  },
  audioTrackFill: {
    height: "100%",
    borderRadius: 2,
  },
  audioDuration: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    minWidth: 32,
    textAlign: "right",
  },

  // Recording indicator
  recordingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  recordingDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  recordingTimer: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
  },
});

export default withSocialGate(ChatScreen, { showBack: true });

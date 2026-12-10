import AsyncStorage from "@react-native-async-storage/async-storage";

const CLEARED_CONVERSATIONS_KEY = "inbox_cleared_at_v1";

export function shouldShowInboxConversation(
  lastMessageAt: number,
  serverClearedAt: number,
  optimisticClearedAt = 0,
): boolean {
  return lastMessageAt > Math.max(serverClearedAt, optimisticClearedAt);
}

export async function loadLocalConversationClears(
  uid: string,
): Promise<Record<string, number>> {
  if (!uid) return {};
  try {
    const raw = await AsyncStorage.getItem(`${CLEARED_CONVERSATIONS_KEY}:${uid}`);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(
        (entry): entry is [string, number] =>
          typeof entry[1] === "number" && Number.isFinite(entry[1]),
      ),
    );
  } catch {
    return {};
  }
}

export async function saveLocalConversationClear(
  uid: string,
  chatId: string,
  clearedAt: number,
): Promise<void> {
  if (!uid || !chatId || !Number.isFinite(clearedAt)) return;
  const key = `${CLEARED_CONVERSATIONS_KEY}:${uid}`;
  const current = await loadLocalConversationClears(uid);
  current[chatId] = Math.max(current[chatId] ?? 0, clearedAt);
  await AsyncStorage.setItem(key, JSON.stringify(current));
}

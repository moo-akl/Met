import AsyncStorage from "@react-native-async-storage/async-storage";

const CLEARED_CONVERSATIONS_KEY = "inbox_cleared_at_v1";
const clearedConversationsCache = new Map<string, Record<string, number>>();
const clearedConversationsWrites = new Map<string, Promise<void>>();

function parseClears(raw: string | null): Record<string, number> {
  if (!raw) return {};
  try {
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
  const cached = clearedConversationsCache.get(uid);
  if (cached) return { ...cached };

  try {
    const raw = await AsyncStorage.getItem(`${CLEARED_CONVERSATIONS_KEY}:${uid}`);
    const loaded = parseClears(raw);
    const latestCache = clearedConversationsCache.get(uid) ?? {};
    const merged = { ...loaded, ...latestCache };
    clearedConversationsCache.set(uid, merged);
    return { ...merged };
  } catch {
    return { ...(clearedConversationsCache.get(uid) ?? {}) };
  }
}

export function saveLocalConversationClear(
  uid: string,
  chatId: string,
  clearedAt: number,
): Promise<void> {
  if (!uid || !chatId || !Number.isFinite(clearedAt)) return Promise.resolve();

  const key = `${CLEARED_CONVERSATIONS_KEY}:${uid}`;
  const current = clearedConversationsCache.get(uid) ?? {};
  current[chatId] = Math.max(current[chatId] ?? 0, clearedAt);
  clearedConversationsCache.set(uid, current);

  const previousWrite = clearedConversationsWrites.get(uid) ?? Promise.resolve();
  const nextWrite = previousWrite
    .catch(() => undefined)
    .then(async () => {
      let stored: Record<string, number> = {};
      try {
        stored = parseClears(await AsyncStorage.getItem(key));
      } catch {
        // Still try to persist the in-memory clear if reading storage failed.
      }

      const latest = clearedConversationsCache.get(uid) ?? {};
      const merged = { ...stored, ...latest };
      clearedConversationsCache.set(uid, merged);
      await AsyncStorage.setItem(key, JSON.stringify(merged));
    });

  clearedConversationsWrites.set(uid, nextWrite);
  void nextWrite.then(
    () => {
      if (clearedConversationsWrites.get(uid) === nextWrite) {
        clearedConversationsWrites.delete(uid);
      }
    },
    () => {
      if (clearedConversationsWrites.get(uid) === nextWrite) {
        clearedConversationsWrites.delete(uid);
      }
    },
  );
  return nextWrite;
}

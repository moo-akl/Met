import { saveLocalConversationClear } from "../inboxVisibility";
import { clearChatHistory, getChatId } from "./chat";

export interface ConversationRemoval {
  chatId: string;
  clearedAt: number;
  localPersistence: Promise<void>;
  serverSync: Promise<void>;
}

/**
 * Start hiding a conversation immediately on this device, then sync the
 * per-user clear timestamp to Firestore without making navigation wait.
 */
export function startConversationRemoval(
  myUid: string,
  peerUid: string,
  lastMessageAt = 0,
): ConversationRemoval {
  if (!myUid || !peerUid || myUid === peerUid) {
    throw new Error("Invalid conversation participants.");
  }

  const chatId = getChatId(myUid, peerUid);
  const clearedAt = Math.max(
    Date.now(),
    (Number.isFinite(lastMessageAt) ? lastMessageAt : 0) + 1,
  );

  // saveLocalConversationClear updates its in-memory cache synchronously.
  const localPersistence = saveLocalConversationClear(myUid, chatId, clearedAt);
  const serverSync = clearChatHistory(myUid, peerUid, lastMessageAt);

  return { chatId, clearedAt, localPersistence, serverSync };
}

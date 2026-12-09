export function shouldShowInboxConversation(
  lastMessageAt: number,
  serverClearedAt: number,
  optimisticClearedAt = 0,
): boolean {
  return lastMessageAt > Math.max(serverClearedAt, optimisticClearedAt);
}

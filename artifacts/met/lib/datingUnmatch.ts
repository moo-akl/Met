export async function runDatingUnmatchFlow(
  peerUid: string,
  unmatch: (peerUid: string) => Promise<unknown>,
  refreshMatches: () => void,
  onComplete: () => void,
): Promise<void> {
  await unmatch(peerUid);
  refreshMatches();
  onComplete();
}

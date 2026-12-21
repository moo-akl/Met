import { getFirestoreModule, getFirestoreSdk } from "./client";

/**
 * Listen for reciprocal Dating match mirror changes. The first snapshot
 * reports the current list so chat screens can verify access; later snapshots
 * let screens refresh when the other person unmatches.
 */
export async function subscribeToDatingMatchMirrors(
  uid: string,
  listener: (peerUids: string[], isInitial: boolean) => void,
): Promise<() => void> {
  if (!uid) return () => {};

  let cancelled = false;
  let unsubscribe: (() => void) | null = null;
  const firestore = await getFirestoreModule();
  if (!firestore || cancelled) return () => {};
  const sdk = await getFirestoreSdk();
  if (cancelled) return () => {};

  const userRef = sdk.doc(sdk.collection(firestore, "users"), uid);
  const mirrorsRef = sdk.collection(userRef, "dating_matches");
  let hasReceivedInitialSnapshot = false;
  unsubscribe = sdk.onSnapshot(
    mirrorsRef,
    (snapshot) => {
      const isInitial = !hasReceivedInitialSnapshot;
      hasReceivedInitialSnapshot = true;
      listener(snapshot.docs.map((doc) => doc.id), isInitial);
    },
    (error) => {
      console.warn("[firestore] Dating match mirror listener failed", error);
    },
  );

  return () => {
    cancelled = true;
    unsubscribe?.();
  };
}

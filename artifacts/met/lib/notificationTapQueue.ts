import AsyncStorage from "@react-native-async-storage/async-storage";

export type PendingNotificationTap = {
  id: string;
  data: Record<string, unknown>;
};

const PENDING_NOTIFICATION_TAPS_KEY = "met:pendingNotificationTaps:v1";

let mutationQueue: Promise<void> = Promise.resolve();

function serializeMutation<T>(mutation: () => Promise<T>): Promise<T> {
  const result = mutationQueue.then(mutation, mutation);
  mutationQueue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

function isPendingTap(value: unknown): value is PendingNotificationTap {
  if (typeof value !== "object" || value === null) return false;
  const tap = value as Partial<PendingNotificationTap>;
  return (
    typeof tap.id === "string" &&
    tap.id.length > 0 &&
    typeof tap.data === "object" &&
    tap.data !== null &&
    !Array.isArray(tap.data)
  );
}

async function readPendingTaps(): Promise<PendingNotificationTap[]> {
  const raw = await AsyncStorage.getItem(PENDING_NOTIFICATION_TAPS_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isPendingTap) : [];
  } catch {
    return [];
  }
}

/**
 * Keeps notification taps on disk until the authenticated app can route them.
 * This protects cold-start taps from being lost while sign-in and app data load.
 */
export async function loadPendingNotificationTaps(): Promise<
  PendingNotificationTap[]
> {
  await mutationQueue;
  return readPendingTaps();
}

export function savePendingNotificationTap(
  tap: PendingNotificationTap,
): Promise<void> {
  return serializeMutation(async () => {
    const current = await readPendingTaps();
    if (current.some((item) => item.id === tap.id)) return;
    await AsyncStorage.setItem(
      PENDING_NOTIFICATION_TAPS_KEY,
      JSON.stringify([...current, tap]),
    );
  });
}

export function removePendingNotificationTap(id: string): Promise<void> {
  return serializeMutation(async () => {
    const current = await readPendingTaps();
    const remaining = current.filter((item) => item.id !== id);
    if (remaining.length === current.length) return;
    if (remaining.length === 0) {
      await AsyncStorage.removeItem(PENDING_NOTIFICATION_TAPS_KEY);
      return;
    }
    await AsyncStorage.setItem(
      PENDING_NOTIFICATION_TAPS_KEY,
      JSON.stringify(remaining),
    );
  });
}

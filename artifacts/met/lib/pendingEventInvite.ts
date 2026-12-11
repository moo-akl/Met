import AsyncStorage from "@react-native-async-storage/async-storage";

export const PENDING_EVENT_INVITE_STORAGE_KEY = "@met/pending-event-invite";

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{32,64}$/;
const MAX_PENDING_AGE_MS = 24 * 60 * 60 * 1000;

type StoredPendingInvite = {
  token: string;
  savedAt: number;
};

let memoryToken: string | null = null;
let routeClaimedToken: string | null = null;

/**
 * Temporarily retain an invitation token while the user signs in. The token
 * is the only stored value; passcodes are deliberately never persisted.
 */
export async function setPendingEventInvite(token: string): Promise<void> {
  if (!TOKEN_PATTERN.test(token)) return;

  routeClaimedToken = null;
  memoryToken = token;
  const pending: StoredPendingInvite = { token, savedAt: Date.now() };
  try {
    await AsyncStorage.setItem(
      PENDING_EVENT_INVITE_STORAGE_KEY,
      JSON.stringify(pending),
    );
  } catch {
    // The in-memory copy still supports sign-in during this app session.
  }
}

export async function getPendingEventInviteRoute(): Promise<string | null> {
  let token = memoryToken;
  if (!token) {
    try {
      const raw = await AsyncStorage.getItem(PENDING_EVENT_INVITE_STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        const now = Date.now();
        if (
          typeof parsed === "object" &&
          parsed !== null &&
          "token" in parsed &&
          typeof parsed.token === "string" &&
          "savedAt" in parsed &&
          typeof parsed.savedAt === "number" &&
          Number.isFinite(parsed.savedAt) &&
          now - parsed.savedAt <= MAX_PENDING_AGE_MS &&
          now >= parsed.savedAt &&
          TOKEN_PATTERN.test(parsed.token)
        ) {
          token = parsed.token;
          memoryToken = token;
        } else {
          await AsyncStorage.removeItem(PENDING_EVENT_INVITE_STORAGE_KEY);
        }
      }
    } catch {
      // Treat corrupt or unavailable local storage as no pending invite.
    }
  }

  if (!token || routeClaimedToken === token) return null;
  return `/event-invite/${encodeURIComponent(token)}`;
}

/**
 * Claim a route only after the profile gate knows its effect is still active.
 * This avoids consuming the invitation during a cancelled React effect.
 */
export function claimPendingEventInviteRoute(route: string): boolean {
  const match = route.match(/^\/event-invite\/([A-Za-z0-9_-]{32,64})$/);
  const token = match?.[1];
  if (!token || routeClaimedToken === token) return false;

  routeClaimedToken = token;
  memoryToken = null;
  void AsyncStorage.removeItem(PENDING_EVENT_INVITE_STORAGE_KEY).catch(() => {
    // The claimed-token guard prevents duplicate navigation in this session.
  });
  return true;
}

/**
 * Consume the pending route once, including after an app restart during
 * sign-in. Concurrent profile-gate effects share the same consume operation.
 */
export function consumePendingEventInviteRoute(): Promise<string | null> {
  return getPendingEventInviteRoute().then((route) => {
    if (!route || !claimPendingEventInviteRoute(route)) return null;
    return route;
  });
}

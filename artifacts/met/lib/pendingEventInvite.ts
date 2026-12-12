import AsyncStorage from "@react-native-async-storage/async-storage";

export const PENDING_EVENT_INVITE_STORAGE_KEY = "@met/pending-event-invite";

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{32,64}$/;
const MAX_PENDING_AGE_MS = 24 * 60 * 60 * 1000;

type StoredPendingInvite = {
  savedAt: number;
  token?: string;
  route?: string;
};

let memoryToken: string | null = null;
let memoryRoute: string | null = null;
let claimedRoute: string | null = null;

const isEventDetailsRoute = (route: string): boolean =>
  /^\/event-details\/(?:venue|member)\/[1-9]\d*$/.test(route);

const isPendingRoute = (route: string): boolean =>
  /^\/event-invite\/[A-Za-z0-9_-]{32,64}$/.test(route) ||
  isEventDetailsRoute(route);

/**
 * Temporarily retain an invitation token while the user signs in. The token
 * is the only stored value; passcodes are deliberately never persisted.
 */
export async function setPendingEventInvite(token: string): Promise<void> {
  if (!TOKEN_PATTERN.test(token)) return;

  claimedRoute = null;
  memoryToken = token;
  memoryRoute = null;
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

/**
 * Keep a public event-detail destination while a recipient signs in after
 * returning from the app-store page. Only validated route identifiers persist.
 */
export async function setPendingEventDetailsRoute(route: string): Promise<void> {
  if (!isEventDetailsRoute(route)) return;

  claimedRoute = null;
  memoryToken = null;
  memoryRoute = route;
  try {
    await AsyncStorage.setItem(
      PENDING_EVENT_INVITE_STORAGE_KEY,
      JSON.stringify({ route, savedAt: Date.now() }),
    );
  } catch {
    // The in-memory copy still supports sign-in during this app session.
  }
}

export async function getPendingEventInviteRoute(): Promise<string | null> {
  let route = memoryRoute;
  if (!route && memoryToken) route = `/event-invite/${encodeURIComponent(memoryToken)}`;
  if (!route) {
    try {
      const raw = await AsyncStorage.getItem(PENDING_EVENT_INVITE_STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        const now = Date.now();
        const savedAt =
          typeof parsed === "object" && parsed !== null && "savedAt" in parsed
            ? parsed.savedAt
            : null;
        const token =
          typeof parsed === "object" && parsed !== null && "token" in parsed
            ? parsed.token
            : null;
        const storedRoute =
          typeof parsed === "object" && parsed !== null && "route" in parsed
            ? parsed.route
            : null;
        const validTimestamp =
          typeof savedAt === "number" &&
          Number.isFinite(savedAt) &&
          now - savedAt <= MAX_PENDING_AGE_MS &&
          now >= savedAt;

        if (
          validTimestamp &&
          typeof token === "string" &&
          TOKEN_PATTERN.test(token)
        ) {
          memoryToken = token;
          memoryRoute = null;
          route = `/event-invite/${encodeURIComponent(token)}`;
        } else if (
          validTimestamp &&
          typeof storedRoute === "string" &&
          isEventDetailsRoute(storedRoute)
        ) {
          memoryToken = null;
          memoryRoute = storedRoute;
          route = storedRoute;
        } else {
          await AsyncStorage.removeItem(PENDING_EVENT_INVITE_STORAGE_KEY);
        }
      }
    } catch {
      // Treat corrupt or unavailable local storage as no pending invite.
    }
  }

  if (!route || claimedRoute === route) return null;
  return route;
}

/**
 * Claim a route only after the profile gate knows its effect is still active.
 * This avoids consuming the invitation during a cancelled React effect.
 */
export function claimPendingEventInviteRoute(route: string): boolean {
  if (!isPendingRoute(route) || claimedRoute === route) return false;

  claimedRoute = route;
  memoryToken = null;
  memoryRoute = null;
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

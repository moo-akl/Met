import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from "@expo-google-fonts/inter";
import {
  Caveat_500Medium,
  Caveat_600SemiBold,
} from "@expo-google-fonts/caveat";
import {
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_600SemiBold,
  DMSans_700Bold,
} from "@expo-google-fonts/dm-sans";
import {
  PlayfairDisplay_400Regular,
  PlayfairDisplay_500Medium,
} from "@expo-google-fonts/playfair-display";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import * as Linking from "expo-linking";
import * as Notifications from "expo-notifications";
import {
  Stack,
  useGlobalSearchParams,
  usePathname,
  useRouter,
  useSegments,
} from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Platform, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { setAuthTokenGetter, setBaseUrl } from "@workspace/api-client-react";
import {
  captureStartupError,
  markStartupPhase,
  markStartupReady,
} from "../startup/state";

import { ErrorBoundary } from "@/components/ErrorBoundary";
import { AccountRecoveryScreen } from "@/components/AccountRecoveryScreen";
import { AccountLifecycleLoadingScreen } from "@/components/AccountLifecycleLoadingScreen";
import { useColors } from "@/hooks/useColors";
import {
  ChatBannerPayload,
  ChatMessageBanner,
} from "@/components/ChatMessageBanner";
import { EventWelcomeNoteReturnVisitController } from "@/components/EventWelcomeNoteReturnVisitController";
import { AppProvider, useApp } from "@/contexts/AppContext";
import { FeatureGuideProvider } from "@/contexts/FeatureGuideContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { initializeFirestore } from "@/lib/firestore/client";
import { initI18n } from "@/lib/i18n";
import {
  configureNotifications,
  getNotificationPermissionGranted,
  NotifData,
  registerAndUploadPushToken,
  routeNotifTap,
  setupNotificationListeners,
} from "@/lib/notifications";
import {
  loadPendingNotificationTaps,
  removePendingNotificationTap,
  savePendingNotificationTap,
  type PendingNotificationTap,
} from "@/lib/notificationTapQueue";
import { initReferrals } from "@/lib/referrals";
import {
  initializeRevenueCat,
  SubscriptionProvider,
  useSubscription,
} from "@/lib/revenuecat";
import { api } from "@/lib/api/client";
import { initTikTok, tiktokTrackLaunch } from "@/lib/tiktok";
import { incrementSessionCount } from "@/lib/storage";
import { useVenueOwner } from "@/hooks/useVenueOwner";
import { decideProfileGateRoute } from "@/lib/profileCompletion";
import {
  claimPendingEventInviteRoute,
  getPendingEventInviteRoute,
  setPendingEventDetailsRoute,
} from "@/lib/pendingEventInvite";
import { parseQrIntentFromUrl, saveQrIntent } from "@/lib/qrIntent";
import { isStoreDemoAuthenticated } from "@/lib/storeDemo";
import {
  getVenueOwnerDestination,
  isVenueOwnerPathAllowed,
} from "@/lib/venueOwnerLifecycle";

markStartupPhase("root-layout-module");
void SplashScreen.preventAutoHideAsync().catch((error) => {
  captureStartupError(error);
});

const queryClient = new QueryClient();
const FONT_LOAD_TIMEOUT_MS = 8_000;

// Configure expo-notifications once at module load. Idempotent — sets
// the foreground presentation handler and Android default channel.
try {
  configureNotifications();
} catch (err) {
  console.warn(
    "Notifications init failed:",
    err instanceof Error ? err.message : err,
  );
}

try {
  initializeRevenueCat();
} catch (err) {
  console.warn(
    "RevenueCat unavailable:",
    err instanceof Error ? err.message : err,
  );
}

// Initialize TikTok Business SDK (Android only; no-op on iOS).
// All three env vars must be set in EXPO_PUBLIC_* for tracking to work.
// debug:true routes events through TikTok's test pipeline so they appear
// in Events Manager → Test Events. Controlled via EXPO_PUBLIC_TIKTOK_DEBUG
// so it can be toggled per-build without a code change. Falls back to
// __DEV__ so local/simulator runs also use debug mode automatically.
const tikTokDebug =
  process.env.EXPO_PUBLIC_TIKTOK_DEBUG === "true" || __DEV__;
void initTikTok(
  process.env.EXPO_PUBLIC_TIKTOK_APP_ID ?? "",
  process.env.EXPO_PUBLIC_TIKTOK_TT_APP_ID ?? "",
  process.env.EXPO_PUBLIC_TIKTOK_ACCESS_TOKEN ?? "",
  tikTokDebug,
).then(() => {
  tiktokTrackLaunch();
});

// Initialize @workspace/api-client-react so network-screen hooks can reach
// the API server with the correct base URL and a live Firebase ID token.
setBaseUrl(process.env.EXPO_PUBLIC_API_URL ?? "");
setAuthTokenGetter(async () => {
  try {
    const authMod = await import("@react-native-firebase/auth");
    const user = authMod.getAuth().currentUser;
    if (!user) return null;
    return authMod.getIdToken(user, false).catch(() => authMod.getIdToken(user, true));
  } catch {
    return null;
  }
});

// Kick off i18n + referrals state load before the first paint we care about.
// They're idempotent and resolve quickly; failures fall back to defaults.
void initI18n();
void initReferrals();

// Warm up Firestore + App Check so the first encounter / nearby query
// doesn't pay the cold-start cost. Resolves to false on web preview /
// Expo Go (no native bridge); the proximity service falls back to its
// legacy api-server-backed path in that case.
void initializeFirestore().catch((err) => {
  console.warn(
    "Firestore unavailable:",
    err instanceof Error ? err.message : err,
  );
});

// Stash a referral code that came in via deep link (`met://r/CODE` or
// universal link with `/r/CODE`) so onboarding can pre-fill it.
let pendingDeepLinkReferral: string | null = null;
let pendingConnectionInviteCode: string | null = null;
export function consumePendingReferral(): string | null {
  const v = pendingDeepLinkReferral;
  pendingDeepLinkReferral = null;
  return v;
}
export function setPendingConnectionInvite(code: string): void {
  pendingConnectionInviteCode = code.toUpperCase();
}

export function consumePendingConnectionInviteRoute(): string | null {
  const code = pendingConnectionInviteCode;
  pendingConnectionInviteCode = null;
  return code ? `/connect/${encodeURIComponent(code)}` : null;
}

export function parseReferralFromUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const m = url.match(/\/r\/([A-Za-z2-9]{6})(?:[/?#]|$)/);
    return m ? m[1].toUpperCase() : null;
  } catch {
    return null;
  }
}

export function parseConnectionInviteFromUrl(url: string | null): string | null {
  if (!url) return null;
  const match = url.match(/\/connect\/([A-HJ-NP-Z2-9]{6})(?:[/?#]|$)/i);
  return match?.[1]?.toUpperCase() ?? null;
}

export function parseNetworkInviteFromUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const m = url.match(/\/join\/([A-Za-z2-9]{8})(?:[/?#]|$)/);
    return m ? m[1].toUpperCase() : null;
  } catch {
    return null;
  }
}

export function isVenueOwnerUrl(url: string | null): boolean {
  if (!url) return false;
  try {
    return /(?:\/\/|\/)venue-owner(?:[/?#]|$)/.test(url);
  } catch {
    return false;
  }
}

/**
 * A minimal router interface — matches the subset of expo-router's router
 * that deep-link routing uses. Using an interface rather than the full
 * expo-router type makes this function easily testable without native modules.
 */
export interface MinimalRouter {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  push: (url: any) => void;
}

/**
 * Route a deep-link URL to the appropriate in-app screen.
 *
 * Priority order (matches handleUrl in RootLayout):
 *   1. venue-owner URL  → /venue-owner (then authoritative lifecycle route)
 *   2. /r/<code>        → stash pendingDeepLinkReferral (no navigation; consumed at onboarding)
 *   3. /connect/<code>  → stash pending connection invite (Expo Router owns the route)
 *   4. /join/<code>     → /network/join/[code]
 *
 * Navigation is deferred by `delay` ms so the router is mounted before the
 * push fires (relevant for cold-start deep links).  Tests should pass delay=0.
 *
 * Exported so it can be unit-tested without rendering the full component tree.
 */
export function routeDeepLink(
  url: string | null,
  router: MinimalRouter,
  delay = 50,
): void {
  // Venue QR links: persist the intent immediately (before any gate can
  // redirect). Expo Router itself navigates to /v/[placeId]; we never push
  // a second navigation here, so competing routes can't double-verify.
  const qr = parseQrIntentFromUrl(url);
  if (qr) {
    void saveQrIntent(qr.placeId, qr.token, null);
    return;
  }

  if (isVenueOwnerUrl(url)) {
    setTimeout(() => {
      try {
        router.push("/venue-owner");
      } catch {}
    }, delay);
    return;
  }

  const referral = parseReferralFromUrl(url);
  if (referral) pendingDeepLinkReferral = referral;

  const connectionInviteCode = parseConnectionInviteFromUrl(url);
  if (connectionInviteCode) setPendingConnectionInvite(connectionInviteCode);

  const networkCode = parseNetworkInviteFromUrl(url);
  if (networkCode) {
    setTimeout(() => {
      try {
        router.push({
          pathname: "/network/join/[code]",
          params: { code: networkCode },
        } as never);
      } catch {}
    }, delay);
  }
}

/**
 * Manages the foreground chat notification banner. Lives inside AppProvider
 * so it can resolve the peer's photo URL from allEncounters.
 */
function ChatBannerController({
  pathnameRef,
  tappedIdsRef,
  onNavigate,
}: {
  pathnameRef: React.MutableRefObject<string>;
  tappedIdsRef: React.MutableRefObject<Set<string>>;
  onNavigate: (chatPeerUid: string) => void;
}) {
  const { allEncounters } = useApp();
  const encountersRef = useRef(allEncounters);
  const [chatBanner, setChatBanner] = useState<ChatBannerPayload | null>(null);

  useEffect(() => {
    encountersRef.current = allEncounters;
  }, [allEncounters]);

  useEffect(() => {
    const sub = Notifications.addNotificationReceivedListener(
      (notification) => {
        // If the user already tapped this notification (tap listener fired
        // first, e.g. Android heads-up banner tapped immediately), skip the
        // in-app banner to avoid double-handling the same notification.
        const notifId = notification.request.identifier;
        if (tappedIdsRef.current.has(notifId)) return;

        const data = (notification.request.content.data ?? {}) as NotifData;
        if (data.foregroundFcmNotification === "true") return;
        if (data.type !== "chat_message" || !data.chatPeerUid) return;

        const currentPath = pathnameRef.current;
        const chatPathPrefix =
          data.chatType === "dating"
            ? `/dating-chat/${encodeURIComponent(data.chatPeerUid)}`
            : `/chat/${encodeURIComponent(data.chatPeerUid)}`;
        if (
          currentPath === chatPathPrefix ||
          currentPath.startsWith(`${chatPathPrefix}/`)
        ) {
          return;
        }

        const title = notification.request.content.title ?? "New message";
        const body = notification.request.content.body ?? "";
        const encounter = encountersRef.current.find(
          (e) => e.id === data.chatPeerUid,
        );
        const avatarUrl = encounter?.photoUri || null;

        setChatBanner({
          chatPeerUid: data.chatPeerUid,
          chatType: data.chatType,
          senderName: title,
          messagePreview: body,
          avatarUrl,
        });
      },
    );
    return () => sub.remove();
  }, [pathnameRef, tappedIdsRef]);

  const handleDismiss = useCallback(() => setChatBanner(null), []);

  return (
    <ChatMessageBanner
      payload={chatBanner}
      onNavigate={onNavigate}
      onDismiss={handleDismiss}
    />
  );
}

/**
 * Hold cold-start and warm-start taps until the authenticated app state is
 * ready. Routing directly from the root effect can race ProfileGate on launch
 * and send users to an encounter screen before their session/data are loaded.
 */
function NotificationTapController({
  tappedIdsRef,
}: {
  tappedIdsRef: React.MutableRefObject<Set<string>>;
}) {
  const router = useRouter();
  const { ready, authedUid, accountLifecycle } = useApp();
  const [pendingVersion, setPendingVersion] = useState(0);
  const pendingTapsRef = useRef<PendingNotificationTap[]>([]);
  const acknowledgedWhileLoadingRef = useRef(new Set<string>());

  useEffect(() => {
    let cancelled = false;
    void loadPendingNotificationTaps()
      .then((storedTaps) => {
        if (cancelled) return;
        const knownIds = new Set(pendingTapsRef.current.map((tap) => tap.id));
        for (const tap of storedTaps) {
          if (
            !knownIds.has(tap.id) &&
            !acknowledgedWhileLoadingRef.current.has(tap.id)
          ) {
            pendingTapsRef.current.push(tap);
            knownIds.add(tap.id);
          }
        }
        setPendingVersion((version) => version + 1);
      })
      .catch((error) => {
        console.warn("[notifications] pending taps could not be loaded", error);
      });

    const unsubscribe = setupNotificationListeners(
      async (data, notificationId) => {
        const id =
          notificationId ??
          `notification-${Date.now()}-${pendingTapsRef.current.length}`;
        if (pendingTapsRef.current.some((tap) => tap.id === id)) return;
        const tap: PendingNotificationTap = { id, data };
        pendingTapsRef.current.push(tap);
        try {
          await savePendingNotificationTap(tap);
        } catch (error) {
          console.warn("[notifications] pending tap could not be saved", error);
          if (!cancelled) setPendingVersion((version) => version + 1);
          throw error;
        }
        if (!cancelled) setPendingVersion((version) => version + 1);
      },
      tappedIdsRef.current,
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [tappedIdsRef]);

  useEffect(() => {
    const next = pendingTapsRef.current[0];
    if (!ready || !next) return;
    const accountReminder = next.data.type === "account_deletion_reminder";
    if (!accountReminder && (!authedUid || accountLifecycle.status !== "active")) {
      return;
    }

    try {
      if (!routeNotifTap(next.data as NotifData, router)) {
        console.warn("[notifications] tap payload had no supported destination", {
          type: next.data.type ?? "unknown",
        });
      }
      pendingTapsRef.current.shift();
      acknowledgedWhileLoadingRef.current.add(next.id);
      void removePendingNotificationTap(next.id).catch((error) => {
        console.warn("[notifications] routed tap could not be removed", error);
      });
    } catch (error) {
      console.warn("[notifications] tap navigation failed", {
        type: next.data.type ?? "unknown",
        error,
      });
      setTimeout(() => {
        setPendingVersion((version) => version + 1);
      }, 1_000);
    }
    if (pendingTapsRef.current.length > 0) {
      setPendingVersion((version) => version + 1);
    }
  }, [ready, authedUid, accountLifecycle.status, router, pendingVersion]);

  return null;
}

/**
 * Syncs the device's active RevenueCat subscription tier to Postgres so
 * server-side gates (profile-view limits, spotlight, etc.) stay accurate.
 * Must live inside both SubscriptionProvider and AppProvider.
 */
function SubscriptionSyncer() {
  const { tier, isSubscriptionReady } = useSubscription();
  const { authedUid, accountLifecycle } = useApp();
  const [foregroundRefresh, setForegroundRefresh] = useState(0);

  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        setForegroundRefresh((current) => current + 1);
      }
    });
    return () => listener.remove();
  }, []);

  useEffect(() => {
    if (!authedUid || accountLifecycle.status !== "active" || !isSubscriptionReady) return;
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let cancelRetryDelay: (() => void) | null = null;
    const controller = new AbortController();
    const retryDelays = [1_500, 5_000, 15_000] as const;

    const waitBeforeRetry = (milliseconds: number) =>
      new Promise<boolean>((resolve) => {
        retryTimer = setTimeout(() => {
          retryTimer = null;
          cancelRetryDelay = null;
          resolve(true);
        }, milliseconds);
        cancelRetryDelay = () => {
          if (retryTimer) clearTimeout(retryTimer);
          retryTimer = null;
          cancelRetryDelay = null;
          resolve(false);
        };
      });

    const syncWithRetry = async () => {
      for (let attempt = 0; !cancelled; attempt += 1) {
        try {
          await api.syncSubscription(
            { uid: authedUid, signal: controller.signal },
            { tier, status: tier === "free" ? "inactive" : "active" },
          );
          return;
        } catch (error) {
          if (cancelled) return;
          if (attempt >= retryDelays.length) {
            console.warn(
              "[subscriptions] Server sync failed; it will retry when the app returns to the foreground.",
              error,
            );
            return;
          }
          const shouldRetry = await waitBeforeRetry(retryDelays[attempt]);
          if (!shouldRetry || cancelled) return;
        }
      }
    };

    void syncWithRetry();
    return () => {
      cancelled = true;
      controller.abort();
      cancelRetryDelay?.();
    };
  }, [
    authedUid,
    accountLifecycle.status,
    tier,
    isSubscriptionReady,
    foregroundRefresh,
  ]);

  return null;
}

/**
 * Registers the current FCM token and retries when the app returns to the
 * foreground. This repairs tokens that were unavailable during initial
 * startup or changed while the app was suspended.
 *
 * Must live inside AppProvider so it can read profile from context.
 */
function PushTokenRegistrar() {
  const { authedUid, accountLifecycle } = useApp();
  const lastAttemptAt = useRef(0);

  const registerToken = useCallback(async () => {
    if (!authedUid || accountLifecycle.status !== "active") return;
    try {
      const granted = await getNotificationPermissionGranted();
      if (!granted || Date.now() - lastAttemptAt.current < 5 * 60_000) return;
      const token = await registerAndUploadPushToken(authedUid);
      if (token) lastAttemptAt.current = Date.now();
    } catch {}
  }, [authedUid, accountLifecycle.status]);

  useEffect(() => {
    void registerToken();
  }, [registerToken]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void registerToken();
    });
    return () => subscription.remove();
  }, [registerToken]);

  // Token refresh: FCM silently rotates tokens (e.g. after app updates or
  // OS reinstall). Re-upload whenever the token changes so the server always
  // has a valid FCM token.
  useEffect(() => {
    if (!authedUid || accountLifecycle.status !== "active" || Platform.OS === "web") return;
    let cancelled = false;
    let unsubscribe = () => {};
    void import("@react-native-firebase/messaging")
      .then((messaging) => {
        if (cancelled) return;
        unsubscribe = messaging.onTokenRefresh(
          messaging.getMessaging(),
          (newToken) => {
            import("@/lib/api/client")
              .then(({ api }) => api.registerPushToken({ uid: authedUid }, newToken))
              .catch(() => {});
          },
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [authedUid, accountLifecycle.status]);

  return null;
}

function ProfileGate() {
  const { ready, profile, permissionsCompleted, authedUid, accountLifecycle } = useApp();
  const router = useRouter();
  const segments = useSegments();
  const pathname = usePathname();

  useEffect(() => {
    if (!ready || (authedUid && accountLifecycle.status !== "active")) return;
    let cancelled = false;
    const applyGate = async () => {
      if (!authedUid && pathname.startsWith("/event-details/")) {
        await setPendingEventDetailsRoute(pathname);
      }
      // The onboarding screen owns pending-invite restoration while sign-in is
      // in progress. Letting both this gate and onboarding claim the same route
      // can make one replace the other's invite navigation with the profile
      // gate's stale destination.
      if (authedUid && !pathname.startsWith("/onboarding")) {
        const pendingInviteRoute = await getPendingEventInviteRoute();
        if (cancelled) return;
        if (
          pendingInviteRoute &&
          claimPendingEventInviteRoute(pendingInviteRoute)
        ) {
          router.replace(pendingInviteRoute as never);
          return;
        }
        if (profile && permissionsCompleted) {
          const pendingConnectionRoute = consumePendingConnectionInviteRoute();
          if (pendingConnectionRoute) {
            router.replace(pendingConnectionRoute as never);
            return;
          }
        }
      }
      if (cancelled) return;
      // Centralized decision (see lib/profileCompletion): /v owns its own
      // auth branching, incomplete private profiles may browse without the
      // permissions redirect, complete profiles keep the existing flow.
      const target = decideProfileGateRoute({
        root: segments[0],
        authedUid,
        profile,
        permissionsCompleted,
      });
      if (target) router.replace(target as never);
    };
    void applyGate();
    return () => {
      cancelled = true;
    };
  }, [ready, profile, permissionsCompleted, authedUid, accountLifecycle.status, segments, pathname, router]);

  return null;
}

/**
 * Resolves every venue-owner entry point against the current signed-in
 * account. Direct URLs and decision notifications cannot trust their old
 * target screen because a reviewer may have changed the status since.
 */
function VenueOwnerLifecycleGate() {
  const { ready, authedUid, accountLifecycle } = useApp();
  const { profile, isLoading, error, refetch } = useVenueOwner();
  const router = useRouter();
  const pathname = usePathname();
  // This root-level guard follows the active route, not its layout's local params.
  const { reapply, branch } = useGlobalSearchParams<{ reapply?: string; branch?: string }>();

  // Track the last pathname for which we completed a fresh profile load before
  // making a routing decision. null means a refetch is required on next entry.
  // This is stored in a ref (not state) so updates don't trigger extra renders.
  const lastDecisionPathRef = useRef<string | null>(null);
  // Keep a stable ref to refetch so we never need it in the effect's dep array.
  const refetchRef = useRef(refetch);
  useEffect(() => { refetchRef.current = refetch; });

  useEffect(() => {
    if (!ready || (authedUid && accountLifecycle.status !== "active")) return;

    // Outside the venue-owner section: reset so the next entry always starts
    // with a fresh load (handles navigate-away-and-back round trips).
    if (!pathname.startsWith("/venue-owner")) {
      lastDecisionPathRef.current = null;
      return;
    }

    if (!authedUid) {
      router.replace("/onboarding?venueOwner=1");
      return;
    }
    if (error) {
      // A load error must never be interpreted as "no application". Show the
      // index spinner so the user can retry without a stale screen persisting.
      if (pathname !== "/venue-owner") router.replace("/venue-owner");
      return;
    }
    // On each new venue-owner path (first entry or cross-screen navigation),
    // trigger a fresh profile load before deciding where to redirect. This
    // prevents stale data — e.g. profile=null that existed before the user
    // just registered — from immediately pushing them back to /venue-owner/setup.
    if (!isLoading && lastDecisionPathRef.current !== pathname) {
      lastDecisionPathRef.current = pathname;
      refetchRef.current();
      return;
    }
    // While loading (triggered by the refetch above or any other cause), hold
    // position. Individual screens handle their own loading states.
    if (isLoading) return;

    const target = getVenueOwnerDestination(profile);
    if (!isVenueOwnerPathAllowed(pathname, target, reapply, branch)) {
      router.replace(target);
    }
  }, [authedUid, accountLifecycle.status, branch, error, isLoading, pathname, profile, ready, reapply, router]);

  return null;
}

function RootLayoutNav() {
  const colors = useColors();
  const { authedUid, accountLifecycle } = useApp();
  if (
    authedUid &&
    ["pending_deletion", "purging", "purge_failed", "purged"].includes(
      accountLifecycle.status,
    )
  ) {
    return <AccountRecoveryScreen />;
  }
  if (
    authedUid &&
    !isStoreDemoAuthenticated() &&
    accountLifecycle.status !== "active" &&
    accountLifecycle.status !== "pending_deletion"
  ) {
    return <AccountLifecycleLoadingScreen />;
  }
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="saved-places" />
      <Stack.Screen name="notifications" options={{ animation: "slide_from_right" }} />
      <Stack.Screen name="onboarding" />
      <Stack.Screen name="permissions" />
      <Stack.Screen name="v/[placeId]" options={{ animation: "fade" }} />
      <Stack.Screen name="event-invite/[token]" options={{ animation: "fade" }} />
      <Stack.Screen name="dating-chat/[id]" options={{ animation: "slide_from_right" }} />
      <Stack.Screen
        name="event-chat/[id]"
        options={{ presentation: "card", animation: "slide_from_right" }}
      />
      <Stack.Screen
        name="venue-owner"
        options={{ presentation: "card", animation: "slide_from_right" }}
      />
      <Stack.Screen
        name="encounter/[id]"
        options={{ presentation: "card", animation: "slide_from_right" }}
      />
      <Stack.Screen
        name="connection/[id]"
        options={{ presentation: "card", animation: "slide_from_right" }}
      />
      <Stack.Screen
        name="chat/[id]"
        options={{ presentation: "card", animation: "slide_from_right" }}
      />
      <Stack.Screen
        name="scan"
        options={{ presentation: "modal", animation: "slide_from_bottom" }}
      />
      <Stack.Screen
        name="paywall"
        options={{ presentation: "modal", animation: "slide_from_bottom" }}
      />
      <Stack.Screen
        name="referrals"
        options={{ presentation: "card", animation: "slide_from_right" }}
      />
      <Stack.Screen
        name="network/[id]"
        options={{ presentation: "card", animation: "slide_from_right" }}
      />
      <Stack.Screen
        name="network/create"
        options={{ presentation: "modal", animation: "slide_from_bottom" }}
      />
      <Stack.Screen
        name="network/join/[code]"
        options={{ presentation: "modal", animation: "slide_from_bottom" }}
      />
      <Stack.Screen
        name="venue/[placeId]"
        options={{
          // Use one full-screen layout for map, saved-place and QR entry paths.
          presentation: "card",
          animation: "slide_from_right",
        }}
      />
      <Stack.Screen
        name="leaderboard/[placeId]"
        options={{ presentation: "modal", animation: "slide_from_bottom" }}
      />
      <Stack.Screen
        name="venue-owner/dashboard"
        options={{ presentation: "card", animation: "slide_from_right" }}
      />
      <Stack.Screen
        name="venue-owner/rewards/index"
        options={{ presentation: "card", animation: "slide_from_right" }}
      />
      <Stack.Screen
        name="venue-owner/rewards/new"
        options={{ presentation: "modal", animation: "slide_from_bottom" }}
      />
      <Stack.Screen
        name="venue-owner/rewards/[id]"
        options={{ presentation: "modal", animation: "slide_from_bottom" }}
      />
      <Stack.Screen
        name="venue-owner/announcements/index"
        options={{ presentation: "card", animation: "slide_from_right" }}
      />
      <Stack.Screen
        name="venue-owner/announcements/new"
        options={{ presentation: "modal", animation: "slide_from_bottom" }}
      />
      <Stack.Screen
        name="venue-owner/profile/edit"
        options={{ presentation: "modal", animation: "slide_from_bottom" }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  const router = useRouter();
  const pathname = usePathname();
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Caveat_500Medium,
    Caveat_600SemiBold,
    PlayfairDisplay_400Regular,
    PlayfairDisplay_500Medium,
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
    DMSans_700Bold,
  });
  const [fontLoadTimedOut, setFontLoadTimedOut] = useState(false);
  const pathnameRef = useRef(pathname);
  // Shared set of notification identifiers that the tap listener has already
  // processed. The foreground-delivery listener checks this before showing
  // the in-app banner so a notification that was immediately tapped (e.g.
  // Android heads-up) doesn't also pop up as a banner.
  const tappedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (fontsLoaded || fontError || fontLoadTimedOut) {
      markStartupReady();
    } else {
      markStartupPhase("font-loading");
    }
  }, [fontsLoaded, fontError, fontLoadTimedOut]);

  // Capture initial / live deep links. Referrals are stashed for onboarding;
  // network invites and venue-owner registration links navigate directly.
  useEffect(() => {
    Linking.getInitialURL()
      .then((url) => routeDeepLink(url, router, 100))
      .catch(() => {});
    const sub = Linking.addEventListener("url", (e) => {
      routeDeepLink(e.url, router, 50);
    });
    return () => sub.remove();
  }, [router]);

  useEffect(() => {
    if (fontsLoaded || fontError) {
      void SplashScreen.hideAsync().catch((err) => {
        console.warn("[startup] failed to hide splash after font load:", err);
      });
    }
  }, [fontsLoaded, fontError]);

  // A font-loading promise that never settles must not leave the native splash
  // visible forever. Continue with the platform's fallback font after a short
  // grace period; the loaded fonts will still be used if they resolve later.
  useEffect(() => {
    if (fontsLoaded || fontError) return;

    const timeout = setTimeout(() => {
      console.warn(
        "[startup] font loading timed out; continuing with system fonts",
      );
      setFontLoadTimedOut(true);
      void SplashScreen.hideAsync().catch((err) => {
        console.warn("[startup] failed to hide splash after font timeout:", err);
      });
    }, FONT_LOAD_TIMEOUT_MS);

    return () => clearTimeout(timeout);
  }, [fontsLoaded, fontError]);

  // Increment session count once per cold start so session-gated features
  // (value tour, leaderboard pulse, hub tooltip) can track how new the user is.
  useEffect(() => {
    incrementSessionCount().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep a ref so the foreground listener can read the current pathname
  // without being recreated on every navigation change.
  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  const handleBannerNavigate = useCallback(
    (chatPeerUid: string, chatType?: "dating") => {
      try {
        router.push(
          chatType === "dating"
            ? (`/dating-chat/${encodeURIComponent(chatPeerUid)}` as never)
            : (`/chat/${encodeURIComponent(chatPeerUid)}` as never),
        );
      } catch (err) {
        console.warn("[notifications] banner nav failed", err);
      }
    },
    [router],
  );

  if (!fontsLoaded && !fontError && !fontLoadTimedOut) return null;

  return (
    <SafeAreaProvider>
      <ErrorBoundary onError={captureStartupError}>
        <QueryClientProvider client={queryClient}>
          <GestureHandlerRootView style={{ flex: 1 }}>
            <ThemeProvider>
            <KeyboardProvider>
              <AppProvider>
                <SubscriptionProvider>
                  <SubscriptionSyncer />
                  <NotificationTapController tappedIdsRef={tappedIdsRef} />
                  <PushTokenRegistrar />
                  <ProfileGate />
                  <VenueOwnerLifecycleGate />
                  <FeatureGuideProvider>
                    <RootLayoutNav />
                  </FeatureGuideProvider>
                  <EventWelcomeNoteReturnVisitController />
                  <ChatBannerController
                    pathnameRef={pathnameRef}
                    tappedIdsRef={tappedIdsRef}
                    onNavigate={handleBannerNavigate}
                  />
                </SubscriptionProvider>
              </AppProvider>
            </KeyboardProvider>
            </ThemeProvider>
          </GestureHandlerRootView>
        </QueryClientProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}

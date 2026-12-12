/**
 * Unit tests for the deep-link URL parsing helpers exported from app/_layout.tsx.
 *
 * Covers:
 * - isVenueOwnerUrl: correctly identifies venue-owner URLs (custom scheme +
 *   HTTPS universal link), does NOT fire for unrelated paths.
 * - parseReferralFromUrl: extracts 6-char referral codes from /r/ paths.
 * - parseNetworkInviteFromUrl: extracts 8-char invite codes from /join/ paths.
 *
 * These helpers drive the handleUrl() routing in the root layout, so their
 * correctness is critical for cold-start and warm-start deep link behaviour.
 */

// _layout.tsx imports many native modules — mock them all so the module can be
// loaded in jest-expo without a native runtime.

jest.mock("@react-native-async-storage/async-storage", () => {
  const store: Record<string, string> = {};
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (k: string) => store[k] ?? null),
      setItem: jest.fn(async (k: string, v: string) => {
        store[k] = v;
      }),
      removeItem: jest.fn(async (k: string) => {
        delete store[k];
      }),
    },
  };
});
jest.mock("expo-linking", () => ({
  getInitialURL: jest.fn().mockResolvedValue(null),
  addEventListener: jest.fn(() => ({ remove: jest.fn() })),
}));
jest.mock("expo-router", () => ({
  Stack: { Screen: jest.fn() },
  useRouter: jest.fn(() => ({ push: jest.fn(), replace: jest.fn() })),
  usePathname: jest.fn(() => "/"),
  useSegments: jest.fn(() => []),
  useLocalSearchParams: jest.fn(() => ({})),
}));
jest.mock("expo-notifications", () => ({
  addNotificationReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  setNotificationHandler: jest.fn(),
}));
jest.mock("expo-splash-screen", () => ({
  preventAutoHideAsync: jest.fn().mockResolvedValue(undefined),
  hideAsync: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("@expo-google-fonts/inter", () => ({
  Inter_400Regular: "Inter_400Regular",
  Inter_500Medium: "Inter_500Medium",
  Inter_600SemiBold: "Inter_600SemiBold",
  Inter_700Bold: "Inter_700Bold",
  useFonts: jest.fn(() => [true, null]),
}));
jest.mock("@react-native-firebase/messaging", () => ({
  getMessaging: jest.fn(() => ({})),
  getToken: jest.fn(),
  onMessage: jest.fn(() => jest.fn()),
  onTokenRefresh: jest.fn(() => jest.fn()),
  setBackgroundMessageHandler: jest.fn(),
}));
jest.mock("@workspace/api-client-react", () => ({
  setBaseUrl: jest.fn(),
  setAuthTokenGetter: jest.fn(),
}));
jest.mock("@/contexts/AppContext", () => ({
  AppProvider: jest.fn(({ children }: { children: React.ReactNode }) => children),
  useApp: jest.fn(() => ({
    ready: false,
    profile: null,
    permissionsCompleted: false,
    authedUid: null,
    allEncounters: [],
  })),
}));
jest.mock("@/contexts/ThemeContext", () => ({
  ThemeProvider: jest.fn(({ children }: { children: React.ReactNode }) => children),
}));
jest.mock("@/lib/firestore/client", () => ({
  initializeFirestore: jest.fn().mockResolvedValue(false),
}));
jest.mock("@/lib/i18n", () => ({ initI18n: jest.fn() }));
jest.mock("@/lib/notifications", () => ({
  configureNotifications: jest.fn(),
  getNotificationPermissionGranted: jest.fn().mockResolvedValue(false),
  registerAndUploadPushToken: jest.fn(),
  routeNotifTap: jest.fn(),
  setupNotificationListeners: jest.fn(() => jest.fn()),
}));
jest.mock("@/lib/referrals", () => ({ initReferrals: jest.fn() }));
jest.mock("@/lib/revenuecat", () => ({
  initializeRevenueCat: jest.fn(),
  SubscriptionProvider: jest.fn(({ children }: { children: React.ReactNode }) => children),
  useSubscription: jest.fn(() => ({ tier: "free", isSubscriptionReady: false, promoPlusActive: false })),
}));
jest.mock("@/lib/api/client", () => ({ api: { syncSubscription: jest.fn() } }));
jest.mock("@/lib/tiktok", () => ({
  initTikTok: jest.fn().mockResolvedValue(undefined),
  tiktokTrackLaunch: jest.fn(),
}));
jest.mock("@/lib/storage", () => ({ incrementSessionCount: jest.fn().mockResolvedValue(undefined) }));
jest.mock("@/hooks/useColors", () => ({
  useColors: jest.fn(() => ({})),
}));
jest.mock("@/components/ErrorBoundary", () => ({
  ErrorBoundary: jest.fn(({ children }: { children: React.ReactNode }) => children),
}));
jest.mock("@/components/ChatMessageBanner", () => ({
  ChatMessageBanner: jest.fn(() => null),
}));
jest.mock("react-native-gesture-handler", () => ({
  GestureHandlerRootView: jest.fn(({ children }: { children: React.ReactNode }) => children),
}));
jest.mock("react-native-keyboard-controller", () => ({
  KeyboardProvider: jest.fn(({ children }: { children: React.ReactNode }) => children),
}));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaProvider: jest.fn(({ children }: { children: React.ReactNode }) => children),
}));
jest.mock("@tanstack/react-query", () => ({
  QueryClient: jest.fn(() => ({})),
  QueryClientProvider: jest.fn(({ children }: { children: React.ReactNode }) => children),
}));

import {
  isVenueOwnerUrl,
  parseReferralFromUrl,
  parseConnectionInviteFromUrl,
  parseNetworkInviteFromUrl,
  routeDeepLink,
  consumePendingReferral,
  consumePendingConnectionInviteRoute,
} from "../../app/_layout";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  consumePendingEventInviteRoute,
  PENDING_EVENT_INVITE_STORAGE_KEY,
  setPendingEventDetailsRoute,
  setPendingEventInvite,
} from "../pendingEventInvite";

// ---------------------------------------------------------------------------
// isVenueOwnerUrl
// ---------------------------------------------------------------------------

describe("isVenueOwnerUrl", () => {
  describe("should return true for venue-owner URLs", () => {
    const positives: string[] = [
      // Custom scheme
      "met://venue-owner",
      "met://venue-owner/",
      "met://venue-owner/setup",
      "met://venue-owner/dashboard",
      // HTTPS universal link
      "https://metapp.replit.app/venue-owner",
      "https://metapp.replit.app/venue-owner/",
      "https://metapp.replit.app/venue-owner/setup",
      "https://metapp.replit.app/venue-owner/dashboard",
      "https://metapp.replit.app/venue-owner?ref=abc",
      "https://metapp.replit.app/venue-owner/setup?step=1",
    ];

    test.each(positives)("%s → true", (url) => {
      expect(isVenueOwnerUrl(url)).toBe(true);
    });
  });

  describe("should return false for non-venue-owner URLs", () => {
    // The function intentionally does not filter by domain — the OS only
    // delivers URLs to the app that match its registered scheme or associated
    // domains, so domain validation is handled at the platform level.
    const negatives: Array<[string | null, string]> = [
      [null, "null"],
      ["", "empty string"],
      ["met://r/AB2C3D", "referral URL"],
      ["met://join/CODE1234", "network invite URL"],
      ["https://metapp.replit.app/r/AB2C3D", "referral HTTPS"],
      ["https://metapp.replit.app/join/CODE1234", "invite HTTPS"],
      ["https://metapp.replit.app/venue-ownerFoo", "prefix collision — not a segment boundary"],
      ["https://metapp.replit.app/", "root path"],
      ["https://metapp.replit.app/paywall", "paywall path"],
    ];

    test.each(negatives)("%s → false (%s)", (url) => {
      expect(isVenueOwnerUrl(url)).toBe(false);
    });
  });
});

// ---------------------------------------------------------------------------
// parseReferralFromUrl
// ---------------------------------------------------------------------------

describe("parseReferralFromUrl", () => {
  it("returns uppercased code from custom scheme", () => {
    // Note: referral codes use [A-Za-z2-9] — digits 0 and 1 are excluded to
    // avoid visual ambiguity. Use valid chars in this test.
    expect(parseReferralFromUrl("met://r/abc234")).toBe("ABC234");
  });

  it("returns uppercased code from HTTPS universal link", () => {
    expect(parseReferralFromUrl("https://metapp.replit.app/r/XY2Z89")).toBe("XY2Z89");
  });

  it("returns null for null input", () => {
    expect(parseReferralFromUrl(null)).toBeNull();
  });

  it("returns null for unrelated URL", () => {
    expect(parseReferralFromUrl("met://venue-owner")).toBeNull();
  });

  it("returns null when code is too short", () => {
    expect(parseReferralFromUrl("https://metapp.replit.app/r/ABC")).toBeNull();
  });

  it("returns null when code is too long", () => {
    expect(parseReferralFromUrl("https://metapp.replit.app/r/ABCDEFG")).toBeNull();
  });

  it("does not match /join/ paths", () => {
    expect(parseReferralFromUrl("https://metapp.replit.app/join/CODE1234")).toBeNull();
  });

  it("handles query strings correctly", () => {
    expect(parseReferralFromUrl("https://metapp.replit.app/r/AB2C3D?foo=bar")).toBe("AB2C3D");
  });
});

// ---------------------------------------------------------------------------
// parseNetworkInviteFromUrl
// ---------------------------------------------------------------------------

describe("parseNetworkInviteFromUrl", () => {
  it("returns uppercased code from custom scheme", () => {
    expect(parseNetworkInviteFromUrl("met://join/ABCD2345")).toBe("ABCD2345");
  });

  it("returns uppercased code from HTTPS universal link", () => {
    expect(parseNetworkInviteFromUrl("https://metapp.replit.app/join/ab2c3d4e")).toBe("AB2C3D4E");
  });

  it("returns null for null input", () => {
    expect(parseNetworkInviteFromUrl(null)).toBeNull();
  });

  it("returns null for referral URL", () => {
    expect(parseNetworkInviteFromUrl("https://metapp.replit.app/r/ABC123")).toBeNull();
  });

  it("returns null when code is too short", () => {
    expect(parseNetworkInviteFromUrl("https://metapp.replit.app/join/ABC12")).toBeNull();
  });

  it("returns null when code is too long", () => {
    expect(parseNetworkInviteFromUrl("https://metapp.replit.app/join/ABCDE1234")).toBeNull();
  });

  it("returns null for venue-owner URL", () => {
    expect(parseNetworkInviteFromUrl("met://venue-owner")).toBeNull();
  });

  it("handles query strings correctly", () => {
    expect(parseNetworkInviteFromUrl("https://metapp.replit.app/join/AB2C3D4E?foo=bar")).toBe("AB2C3D4E");
  });
});

// ---------------------------------------------------------------------------
// Priority: venue-owner wins over referral (same URL can't be both, but test
// the precedence order of the handleUrl logic)
// ---------------------------------------------------------------------------

describe("URL type disambiguation", () => {
  it("isVenueOwnerUrl does not match a pure referral URL", () => {
    const url = "https://metapp.replit.app/r/AB2C3D";
    expect(isVenueOwnerUrl(url)).toBe(false);
    expect(parseReferralFromUrl(url)).toBe("AB2C3D");
  });

  it("isVenueOwnerUrl does not match a network invite URL", () => {
    const url = "https://metapp.replit.app/join/ABCD2345";
    expect(isVenueOwnerUrl(url)).toBe(false);
    expect(parseNetworkInviteFromUrl(url)).toBe("ABCD2345");
  });
});

// ---------------------------------------------------------------------------
// routeDeepLink — end-to-end routing assertions
//
// These tests confirm that each URL path claimed by the AASA / assetlinks
// files actually routes to the correct in-app screen via router.push.
// Delay is set to 0 so setTimeout fires synchronously after a microtask tick.
// ---------------------------------------------------------------------------

/** Flush all zero-delay timers and pending microtasks. */
async function flushTimers(): Promise<void> {
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

describe("routeDeepLink — screen routing", () => {
  // Drain any leftover referral from prior tests.
  beforeEach(async () => {
    consumePendingReferral();
    await consumePendingEventInviteRoute();
  });

  // ── /r/* referral links ──────────────────────────────────────────────────

  describe("/r/<code> referral links", () => {
    it("stashes the referral code so onboarding can consume it", () => {
      const router = { push: jest.fn() };
      routeDeepLink("https://metapp.replit.app/r/AB2C3D", router, 0);
      expect(consumePendingReferral()).toBe("AB2C3D");
    });

    it("does NOT push a router navigation for referral links", async () => {
      const router = { push: jest.fn() };
      routeDeepLink("https://metapp.replit.app/r/AB2C3D", router, 0);
      await flushTimers();
      expect(router.push).not.toHaveBeenCalled();
    });

    it("handles custom-scheme referral links", () => {
      const router = { push: jest.fn() };
      routeDeepLink("met://r/xy2z89", router, 0);
      expect(consumePendingReferral()).toBe("XY2Z89");
    });

    it("consumePendingReferral returns null after the code has been consumed", () => {
      const router = { push: jest.fn() };
      routeDeepLink("https://metapp.replit.app/r/AB2C3D", router, 0);
      consumePendingReferral(); // first call consumes it
      expect(consumePendingReferral()).toBeNull(); // second call returns null
    });
  });

  describe("/connect/<code> connection invite links", () => {
    it("parses the official universal link and normalizes the code", () => {
      expect(parseConnectionInviteFromUrl("https://met-app.org/connect/ab2c3d"))
        .toBe("AB2C3D");
    });

    it("stashes the invite route for return after sign-in", async () => {
      const router = { push: jest.fn() };
      routeDeepLink("https://met-app.org/connect/AB2C3D", router, 0);
      await flushTimers();
      expect(consumePendingConnectionInviteRoute()).toBe("/connect/AB2C3D");
      expect(router.push).not.toHaveBeenCalled();
    });

    it("rejects malformed codes", () => {
      expect(parseConnectionInviteFromUrl("https://met-app.org/connect/ABC123")).toBeNull();
    });
  });

  describe("event invite sign-in return", () => {
    it("routes back to the same invite once sign-in completes", async () => {
      const token = "a".repeat(43);
      await setPendingEventInvite(token);
      expect(await consumePendingEventInviteRoute()).toBe(`/event-invite/${token}`);
      expect(await consumePendingEventInviteRoute()).toBeNull();
    });

    it("restores the pending invite from storage after an app restart", async () => {
      const token = "b".repeat(43);
      await AsyncStorage.setItem(
        PENDING_EVENT_INVITE_STORAGE_KEY,
        JSON.stringify({ token, savedAt: Date.now() }),
      );

      expect(await consumePendingEventInviteRoute()).toBe(`/event-invite/${token}`);
      expect(await AsyncStorage.getItem(PENDING_EVENT_INVITE_STORAGE_KEY)).toBeNull();
    });

    it("stores only the invitation token, never a passcode", async () => {
      const token = "c".repeat(43);
      await setPendingEventInvite(token);

      const stored = JSON.parse(
        (await AsyncStorage.getItem(PENDING_EVENT_INVITE_STORAGE_KEY)) ?? "{}",
      ) as Record<string, unknown>;
      expect(stored).toEqual({ token, savedAt: expect.any(Number) });
    });

    it("preserves a shared venue-event route through sign-in", async () => {
      await setPendingEventDetailsRoute("/event-details/venue/123");

      expect(await consumePendingEventInviteRoute()).toBe(
        "/event-details/venue/123",
      );
      expect(await consumePendingEventInviteRoute()).toBeNull();
    });

    it("rejects untrusted paths for the sign-in return", async () => {
      await setPendingEventDetailsRoute("/event-details/venue/123?next=/admin");
      expect(await consumePendingEventInviteRoute()).toBeNull();
    });

    it("leaves direct invite links to Expo Router without adding a second navigation", async () => {
      const router = { push: jest.fn() };
      const token = "a".repeat(43);
      routeDeepLink(`https://met-app.org/event-invite/${token}`, router, 0);
      await flushTimers();
      expect(router.push).not.toHaveBeenCalled();
    });
  });

  // ── /join/* network-invite links ─────────────────────────────────────────

  describe("/join/<code> network-invite links", () => {
    it("navigates to /network/join/[code] with the uppercased code", async () => {
      const router = { push: jest.fn() };
      routeDeepLink("https://metapp.replit.app/join/abcd2345", router, 0);
      await flushTimers();
      expect(router.push).toHaveBeenCalledWith({
        pathname: "/network/join/[code]",
        params: { code: "ABCD2345" },
      });
    });

    it("handles custom-scheme network-invite links", async () => {
      const router = { push: jest.fn() };
      routeDeepLink("met://join/ABCD2345", router, 0);
      await flushTimers();
      expect(router.push).toHaveBeenCalledWith({
        pathname: "/network/join/[code]",
        params: { code: "ABCD2345" },
      });
    });

    it("does NOT stash a referral for /join/ links", async () => {
      const router = { push: jest.fn() };
      routeDeepLink("https://metapp.replit.app/join/ABCD2345", router, 0);
      await flushTimers();
      expect(consumePendingReferral()).toBeNull();
    });
  });

  // ── /venue-owner/* links ─────────────────────────────────────────────────

  describe("/venue-owner/* links", () => {
    it("navigates to the lifecycle resolver", async () => {
      const router = { push: jest.fn() };
      routeDeepLink("https://metapp.replit.app/venue-owner", router, 0);
      await flushTimers();
      expect(router.push).toHaveBeenCalledWith("/venue-owner");
    });

    it("handles sub-paths like /venue-owner/setup", async () => {
      const router = { push: jest.fn() };
      routeDeepLink("https://metapp.replit.app/venue-owner/setup", router, 0);
      await flushTimers();
      expect(router.push).toHaveBeenCalledWith("/venue-owner");
    });

    it("handles /venue-owner/dashboard", async () => {
      const router = { push: jest.fn() };
      routeDeepLink("https://metapp.replit.app/venue-owner/dashboard", router, 0);
      await flushTimers();
      expect(router.push).toHaveBeenCalledWith("/venue-owner");
    });

    it("handles custom-scheme venue-owner links", async () => {
      const router = { push: jest.fn() };
      routeDeepLink("met://venue-owner/setup", router, 0);
      await flushTimers();
      expect(router.push).toHaveBeenCalledWith("/venue-owner");
    });

    it("venue-owner routing takes priority — does not also stash a referral", async () => {
      const router = { push: jest.fn() };
      // A URL can't simultaneously be a venue-owner URL and a /r/ URL, but
      // the priority rule is: venue-owner check runs first.
      routeDeepLink("https://metapp.replit.app/venue-owner", router, 0);
      await flushTimers();
      expect(consumePendingReferral()).toBeNull();
    });
  });

  // ── Unrecognised / unrelated URLs ────────────────────────────────────────

  describe("unrecognised URLs", () => {
    it("does not navigate or stash a referral for an unrelated path", async () => {
      const router = { push: jest.fn() };
      routeDeepLink("https://metapp.replit.app/paywall", router, 0);
      await flushTimers();
      expect(router.push).not.toHaveBeenCalled();
      expect(consumePendingReferral()).toBeNull();
    });

    it("does not navigate for a null URL", async () => {
      const router = { push: jest.fn() };
      routeDeepLink(null, router, 0);
      await flushTimers();
      expect(router.push).not.toHaveBeenCalled();
    });

    it("does not navigate for an empty string", async () => {
      const router = { push: jest.fn() };
      routeDeepLink("", router, 0);
      await flushTimers();
      expect(router.push).not.toHaveBeenCalled();
    });
  });
});

describe("routeDeepLink — venue QR links", () => {
  it("saves the QR intent and never pushes a second navigation", async () => {
    const AsyncStorage = jest.requireMock("@react-native-async-storage/async-storage").default;
    const router = { push: jest.fn() };
    routeDeepLink("met:///v/PLACE1?t=tok123", router, 0);
    await flushTimers();
    expect(router.push).not.toHaveBeenCalled();
    const raw = await AsyncStorage.getItem("met:pending-qr-intent:v1");
    expect(JSON.parse(raw)).toMatchObject({ placeId: "PLACE1", token: "tok123" });
  });
  it("ignores /v links on unrelated hosts", async () => {
    const router = { push: jest.fn() };
    routeDeepLink("https://evil.example/v/PLACE2?t=x", router, 0);
    await flushTimers();
    expect(router.push).not.toHaveBeenCalled();
  });
});

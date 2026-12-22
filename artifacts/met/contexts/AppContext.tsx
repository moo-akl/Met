import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Alert, AppState, Platform } from "react-native";

import {
  signOut as firebaseSignOut,
  subscribeToAuthState,
} from "@/lib/auth";
import Purchases from "react-native-purchases";
import { getLanguage } from "@/lib/i18n";
import { clearReferrals, initReferrals } from "@/lib/referrals";
import {
  buildSeedEncounters,
  buildStoreDemoEncounters,
} from "@/lib/seed";
import {
  buildStoreDemoCurrentProfile,
  getStoreDemoAuthedUid,
  isStoreDemoEnabled,
} from "@/lib/storeDemo";
import {
  api,
  ApiError,
  type AccountLifecycleStatus,
  type RemoteRevealRequestWithProfile,
} from "@/lib/api/client";
import {
  startProximity,
  stopProximity,
  type ProximityDetection,
} from "@/lib/proximity/presence";
import {
  startBleProximity,
  stopBleProximity,
  type BleProximityDetection,
} from "@/lib/ble";
import {
  startFirestoreProximity,
  stopFirestoreProximity,
  suppressFirestorePresence,
} from "@/lib/firestore/presence";
import {
  subscribeToMetPeople,
  subscribeToRemovals,
  subscribeToRequestsChange,
  writeRemoval,
  writeRevealResponse,
  type MetPersonDoc,
} from "@/lib/firestore/encounters";
import {
  presentEncounterNotification,
  presentRevealAcceptedNotification,
  presentRevealRequestNotification,
} from "@/lib/notifications";
import {
  clearCooldownsFor,
  isInCooldown,
  markCooldown,
} from "@/lib/firestore/cooldown";
import {
  DEFAULT_PREFERENCES,
  REQUEST_TTL_MS,
  clearEncounters,
  clearPreferences,
  clearProfile,
  loadEncounters,
  clearDragHintDismissed,
  loadPermissionsCompleted,
  loadPreferences,
  loadProfile,
  saveDisclosureAccepted,
  saveEncounters as saveEncountersToStorage,
  savePermissionsCompleted as savePermissionsCompletedToStorage,
  savePreferences as savePreferencesToStorage,
  saveProfile as saveProfileToStorage,
  saveProfileBannerDismissed,
  type Preferences,
} from "@/lib/storage";
import { clearVenueOwnerIntent } from "@/lib/venueOwnerIntent";
import { clearQrIntent } from "@/lib/qrIntent";
import type { Encounter, EncounterStatus, Profile } from "@/lib/types";

type AppContextValue = {
  ready: boolean;
  /** Firebase Auth UID — use this for Firestore operations, not profile.id */
  authedUid: string | null;
  revenueCatIdentity: {
    status: "loading" | "ready" | "error" | "signed_out";
    uid: string | null;
    accountId: string | null;
  };
  accountLifecycle: {
    status: AccountLifecycleStatus["status"] | "loading" | "signed_out" | "unavailable";
    accountId: string | null;
    deletionRequestedAt: string | null;
    purgeAfter: string | null;
    firestoreSyncPending: boolean;
  };
  refreshAccountLifecycle: () => Promise<void>;
  profile: Profile | null;
  encounters: Encounter[];
  blockedEncounters: Encounter[];
  allEncounters: Encounter[];
  permissionsCompleted: boolean;
  preferences: Preferences;
  setProfile: (p: Profile) => Promise<void>;
  updateEncounterStatus: (
    id: string,
    status: EncounterStatus,
    opts?: { revealMessage?: string },
  ) => Promise<void>;
  removeEncounter: (id: string) => Promise<void>;
  setBlocked: (id: string, blocked: boolean) => Promise<void>;
  setNote: (id: string, note: string) => Promise<void>;
  setTags: (id: string, tags: string[]) => Promise<void>;
  resetAll: () => Promise<void>;
  signOutAndClear: () => Promise<void>;
  setPermissionsCompleted: (done: boolean) => Promise<void>;
  upsertEncounterFromQr: (data: { id: string; name: string }) => Promise<string>;
  // Reveal-request lifecycle (server-backed). These are the production
  // path the encounter screen should call instead of `updateEncounterStatus`
  // for the request_sent / accept / decline transitions, because they
  // also tell the recipient (or sender) about the action via the backend.
  sendRevealRequest: (
    recipientUid: string,
    message?: string,
  ) => Promise<void>;
  acceptRevealRequest: (senderUid: string) => Promise<void>;
  declineRevealRequest: (senderUid: string) => Promise<void>;
  cancelRevealRequest: (recipientUid: string) => Promise<void>;
  sendOpeningMessage: (id: string, text: string) => Promise<void>;
  updatePreferences: (patch: Partial<Preferences>) => Promise<void>;
  markPhotoVerified: () => Promise<void>;
};

async function saveEncounters(encounters: Encounter[]): Promise<void> {
  if (!isStoreDemoEnabled()) await saveEncountersToStorage(encounters);
}

async function saveProfile(profile: Profile): Promise<void> {
  if (!isStoreDemoEnabled()) await saveProfileToStorage(profile);
}

async function savePreferences(preferences: Preferences): Promise<void> {
  if (!isStoreDemoEnabled()) await savePreferencesToStorage(preferences);
}

async function savePermissionsCompleted(done: boolean): Promise<void> {
  if (!isStoreDemoEnabled()) await savePermissionsCompletedToStorage(done);
}

// Sweep stale pending reveal requests back to "encounter". Outgoing requests
// use `requestSentAt`; incoming use `lastSeenAt` (we don't track when the
// other side hit "send" so the encounter timestamp is the closest proxy).
function expireStaleRequests(encs: Encounter[]): {
  next: Encounter[];
  changed: boolean;
} {
  const now = Date.now();
  let changed = false;
  const next = encs.map((e) => {
    if (e.status === "request_sent") {
      const sentAt = e.requestSentAt ?? e.lastSeenAt;
      if (now - sentAt > REQUEST_TTL_MS) {
        changed = true;
        const { requestSentAt: _r, ...rest } = e;
        return { ...rest, status: "encounter" as const };
      }
    } else if (e.status === "request_received") {
      if (now - e.lastSeenAt > REQUEST_TTL_MS) {
        changed = true;
        return { ...e, status: "encounter" as const };
      }
    }
    return e;
  });
  return { next, changed };
}

const REPLY_SAMPLES = [
  "Hey! Great to hear from you 👋",
  "Yes, I remember you! How's it going?",
  "Glad you reached out — let's keep in touch.",
  "Hi there! Funny seeing you here.",
  "Thanks for the message! What are you up to?",
];

function pickReply(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return REPLY_SAMPLES[h % REPLY_SAMPLES.length];
}

const AppContext = createContext<AppContextValue | null>(null);

type MetPeopleSynthesisGuard = {
  synthesisGeneration: number;
  visibilityRevision: number;
  subscriptionGeneration: number;
};

type ProximityDetectionWithMetPeopleGuard = (
  | ProximityDetection
  | BleProximityDetection
) & {
  metPeopleGuard?: MetPeopleSynthesisGuard;
};

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [appIsActive, setAppIsActive] = useState(
    AppState.currentState !== "background" &&
      AppState.currentState !== "inactive",
  );
  const [profile, setProfileState] = useState<Profile | null>(null);
  const [allEncounters, setAllEncounters] = useState<Encounter[]>([]);
  // Mirror of `allEncounters` for synchronous reads from Firestore
  // subscription callbacks. Kept in sync via the effect below.
  const allEncountersRef = useRef<Encounter[]>([]);
  useEffect(() => {
    allEncountersRef.current = allEncounters;
  }, [allEncounters]);
  // Dedupe keys for local reveal notifications. Cleared whenever the
  // signed-in user changes so a different account doesn't inherit the
  // previous user's suppression list.
  const notifiedKeysRef = useRef<Set<string>>(new Set());
  // authedUid is read by `removeEncounter` (which needs to call the
  // server-side symmetric removal endpoint). Declared up here so it's
  // in scope for the callback definitions below; the auth-state
  // subscription that populates it lives later in this component.
  const [authedUid, setAuthedUid] = useState<string | null>(null);
  const authUidRef = useRef<string | null>(null);
  const [revenueCatIdentity, setRevenueCatIdentity] = useState<
    AppContextValue["revenueCatIdentity"]
  >({ status: "loading", uid: null, accountId: null });
  const [accountLifecycle, setAccountLifecycle] = useState<AppContextValue["accountLifecycle"]>({
    status: "loading",
    accountId: null,
    deletionRequestedAt: null,
    purgeAfter: null,
    firestoreSyncPending: false,
  });
  const [visibilityReconciledUid, setVisibilityReconciledUid] = useState<
    string | null
  >(null);
  const [visibilityRetryCounter, setVisibilityRetryCounter] = useState(0);
  const [permissionsCompleted, setPermissionsCompletedState] = useState(false);
  const [preferences, setPreferencesState] = useState<Preferences>(
    DEFAULT_PREFERENCES,
  );

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      setAppIsActive(nextState === "active");
    });
    return () => subscription.remove();
  }, []);

  // Refs mirror the latest committed state so async write callbacks
  // (`updatePreferences`, `markPhotoVerified`) never race on a stale closure
  // when called back-to-back before the next render commits.
  const preferencesRef = useRef<Preferences>(DEFAULT_PREFERENCES);
  preferencesRef.current = preferences;
  const profileRef = useRef<Profile | null>(null);
  profileRef.current = profile;
  const profileVisibilityRevisionRef = useRef(0);
  const metPeopleSynthesisGenerationRef = useRef(0);
  const metPeopleSubscriptionGenerationRef = useRef(0);
  const metPeopleSnapshotRef = useRef<{
    subscriptionGeneration: number;
    memberUids: Set<string>;
  }>({ subscriptionGeneration: 0, memberUids: new Set() });
  const fabricatedFromMetPeopleRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!isStoreDemoEnabled()) return;
    // This is a capture-only sandbox. Disabling focus and pointer interaction
    // also keeps existing controls from writing to a signed-in browser's
    // Firebase session or local storage when viewing fictional sample data.
    const root = document.getElementById("root");
    root?.setAttribute("inert", "");
    return () => root?.removeAttribute("inert");
  }, []);

  useEffect(() => {
    let mounted = true;
    if (isStoreDemoEnabled()) {
      // Ignore any persisted profile/encounters in screenshot mode so the
      // browser can never expose the tester's real account data.
      setProfileState(buildStoreDemoCurrentProfile());
      setAllEncounters(buildStoreDemoEncounters());
      setPermissionsCompletedState(true);
      setPreferencesState(DEFAULT_PREFERENCES);
      // The optional demo identity only unlocks authenticated screen states for
      // local captures. It is not a Firebase identity, and the capture sandbox
      // keeps the app inert while all API requests are intercepted by the
      // recorder.
      authUidRef.current = null;
      setVisibilityReconciledUid(null);
      setAuthedUid(getStoreDemoAuthedUid());
      setAccountLifecycle({
        status: "signed_out",
        accountId: null,
        deletionRequestedAt: null,
        purgeAfter: null,
        firestoreSyncPending: false,
      });
      setReady(true);
      return () => {
        mounted = false;
      };
    }
    (async () => {
      const [p, e, perms, prefs] = await Promise.all([
        loadProfile(),
        loadEncounters(),
        loadPermissionsCompleted(),
        loadPreferences(),
      ]);
      if (!mounted) return;
      // Dev-only screenshot bootstrap: when `?demo=1` is present in the web
      // preview URL during development, synthesize a profile + completed
      // permissions so the auth gate lets us through to the tabs without
      // running real onboarding. Inert in production (`__DEV__` is false) and
      // on native (`Platform.OS !== 'web'`).
      const isDemoBootstrap =
        Platform.OS === "web" &&
        __DEV__ &&
        typeof window !== "undefined" &&
        new URLSearchParams(window.location.search).get("demo") === "1";
      const effectiveProfile =
        p ??
        (isDemoBootstrap
          ? ({
              id: "demo-user",
              name: "Alex",
              bio: "Coffee, long walks, & spontaneous conversations.",
              photoUri: "https://i.pravatar.cc/600?u=met-demo-alex",
              socials: { instagram: "alex" },
              verified: true,
              isVisible: true,
            } satisfies Profile)
          : null);
      const effectivePermissions = perms || isDemoBootstrap;
      if (effectiveProfile) {
        // App Store Review Guideline 5.1.2(i) requires explicit user
        // consent before broadcasting their presence to others. New
        // users default to HIDDEN — they have to deliberately tap the
        // visibility toggle (which fires the first-time consent dialog
        // in `useVisibility`) before they appear on anyone's beacon.
        // Existing users keep whatever they last set; we only fill in
        // a default when the field is genuinely missing.
        setProfileState({
          ...effectiveProfile,
          isVisible: effectiveProfile.isVisible ?? false,
        });
      } else {
        setProfileState(null);
      }
      if (e && e.length > 0) {
        const swept = expireStaleRequests(e);
        setAllEncounters(swept.next);
        if (swept.changed) {
          // Persist the swept state so subsequent loads don't re-do the work.
          saveEncounters(swept.next).catch(() => {});
        }
      } else if (__DEV__) {
        // Dev-only seed: gives developers a populated app to work against
        // without having to script real encounters. NEVER runs in production
        // — App Store / Play Store policies prohibit shipping fake users in
        // dating apps (Apple Guideline 4.1, Google "Deceptive Behavior").
        const seeded = buildSeedEncounters();
        setAllEncounters(seeded);
        await saveEncounters(seeded);
      } else {
        // Production: brand-new users start with a genuinely empty list.
        // The Recent tab renders the WelcomeEmptyState in this case.
        setAllEncounters([]);
      }
      setPermissionsCompletedState(effectivePermissions);
      setPreferencesState(prefs);
      setReady(true);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!ready || !authedUid || isStoreDemoEnabled()) return;

    // Local settings are the source of truth for notification toggles. Sync
    // them after hydration so existing opt-outs are in effect before the next
    // server-side push, including after an app upgrade or a fresh sign-in.
    api
      .syncNotificationPrefs({ uid: authedUid }, {
        notifyNewEncounters: preferences.notifyNewEncounters,
        notifyReencounter: preferences.notifyRecurringMeets,
        notifyConnectionRequests: preferences.notifyConnectionRequests,
        notifyChat: preferences.notifyChat,
        notifyEventUpdates: preferences.notifyEventUpdates,
        notifyWeeklyRecap: preferences.notifyWeeklyRecap,
        notifyCrownDefense: preferences.notifyCrownDefense,
        notifyRewardUpdates: preferences.notifyRewardUpdates,
        notifyDatingActivity: preferences.notifyDatingActivity,
      })
      .catch(() => {});
  }, [
    ready,
    authedUid,
    preferences.notifyNewEncounters,
    preferences.notifyRecurringMeets,
    preferences.notifyConnectionRequests,
    preferences.notifyChat,
    preferences.notifyEventUpdates,
    preferences.notifyWeeklyRecap,
    preferences.notifyCrownDefense,
    preferences.notifyRewardUpdates,
    preferences.notifyDatingActivity,
  ]);

  const refreshAccountLifecycle = useCallback(async (uidOverride?: string) => {
    const uid = uidOverride ?? authUidRef.current;
    if (!uid) {
      setRevenueCatIdentity({ status: "signed_out", uid: null, accountId: null });
      setAccountLifecycle({
        status: "signed_out",
        accountId: null,
        deletionRequestedAt: null,
        purgeAfter: null,
        firestoreSyncPending: false,
      });
      return;
    }
    if (!api.isConfigured()) {
      setRevenueCatIdentity({ status: "error", uid, accountId: null });
      setAccountLifecycle({
        status: "unavailable",
        accountId: null,
        deletionRequestedAt: null,
        purgeAfter: null,
        firestoreSyncPending: false,
      });
      return;
    }
    setRevenueCatIdentity((current) =>
      current.status === "ready" && current.uid === uid
        ? current
        : { status: "loading", uid, accountId: current.uid === uid ? current.accountId : null },
    );
    if (authUidRef.current === uid) {
      setAccountLifecycle((current) =>
        current.status === "active" || current.status === "pending_deletion"
          ? current
          : { ...current, status: "loading" },
      );
    }
    try {
      const result = await api.getAccountStatus({ uid });
      if (authUidRef.current !== uid) return;
      setAccountLifecycle({
        status: result.status,
        accountId: result.accountId,
        deletionRequestedAt: result.deletionRequestedAt,
        purgeAfter: result.purgeAfter,
        firestoreSyncPending: result.firestoreSyncPending,
      });
      setRevenueCatIdentity((current) =>
        current.status === "ready" &&
        current.uid === uid &&
        current.accountId === result.accountId
          ? current
          : { status: "loading", uid, accountId: result.accountId },
      );
      try {
        await Purchases.logIn(result.accountId);
        if (authUidRef.current !== uid) return;
        setRevenueCatIdentity({
          status: "ready",
          uid,
          accountId: result.accountId,
        });
      } catch (err) {
        if (authUidRef.current !== uid) return;
        setRevenueCatIdentity({
          status: "error",
          uid,
          accountId: result.accountId,
        });
        console.warn("[appcontext] RevenueCat identity could not be synchronized", err);
      }
      if (result.status !== "active") {
        profileRef.current = null;
        setProfileState(null);
        setAllEncounters([]);
        setVisibilityReconciledUid(null);
        stopProximity();
        stopBleProximity();
        stopFirestoreProximity(uid);
        await Promise.all([
          clearProfile().catch(() => {}),
          clearEncounters().catch(() => {}),
          saveEncounters([]).catch(() => {}),
        ]);
      }
    } catch (err) {
      if (authUidRef.current !== uid) return;
      setRevenueCatIdentity({ status: "error", uid, accountId: null });
      setAccountLifecycle({
        status: "unavailable",
        accountId: null,
        deletionRequestedAt: null,
        purgeAfter: null,
        firestoreSyncPending: false,
      });
      stopProximity();
      stopBleProximity();
      stopFirestoreProximity(uid);
      console.warn("[appcontext] account status could not be refreshed", err);
    }
  }, []);

  const setProfile = useCallback(async (p: Profile) => {
    const previous = profileRef.current;
    if (previous?.isVisible !== p.isVisible) {
      profileVisibilityRevisionRef.current += 1;
      if (p.isVisible !== true) {
        metPeopleSynthesisGenerationRef.current += 1;
        fabricatedFromMetPeopleRef.current.clear();
      }
    }
    const visibilityRevision = profileVisibilityRevisionRef.current;
    if (p.isVisible && previous?.isVisible !== true) {
      // Do not expose a newly visible profile to service effects until the
      // explicit opt-in is durable on this device.
      await saveProfile(p);
      // A hide can happen while the visible profile is being persisted.
      // Never let that stale save publish the visible state after Hide.
      if (visibilityRevision !== profileVisibilityRevisionRef.current) {
        const latest = profileRef.current;
        if (latest) await saveProfile(latest).catch(() => {});
        return;
      }
      profileRef.current = p;
      setProfileState(p);
      return;
    }
    // Hiding is immediate even if local persistence is unavailable.
    profileRef.current = p;
    setProfileState(p);
    await saveProfile(p);
  }, []);

  const updateEncounterStatus = useCallback(
    async (
      id: string,
      status: EncounterStatus,
      opts?: { revealMessage?: string },
    ) => {
      let next: Encounter[] = [];
      const trimmedMsg = opts?.revealMessage?.trim();
      setAllEncounters((prev) => {
        next = prev.map((enc) => {
          if (enc.id !== id) return enc;
          // Stamp `requestSentAt` when the user actively fires a reveal so the
          // 24h sweep can later expire it. Clear it on any other transition.
          if (status === "request_sent") {
            const base: Encounter = {
              ...enc,
              status,
              requestSentAt: Date.now(),
            };
            if (trimmedMsg) {
              return { ...base, revealMessage: trimmedMsg };
            }
            // No message provided — drop any prior one so a re-send without a
            // note doesn't carry over a stale message.
            const { revealMessage: _rm, ...rest } = base;
            return rest;
          }
          // request_received: preserve the sender's revealMessage so the
          // receiver's lock card still shows the personal note. Allow the
          // caller to override via opts.revealMessage.
          if (status === "request_received") {
            const base: Encounter = { ...enc, status };
            if (base.requestSentAt !== undefined) {
              delete (base as { requestSentAt?: number }).requestSentAt;
            }
            if (trimmedMsg) {
              return { ...base, revealMessage: trimmedMsg };
            }
            return base;
          }
          // Terminal transitions (connected, encounter, blocked, expired):
          // clear timestamp and revealMessage so leftover note text doesn't
          // leak across status changes.
          const stripped: Encounter = { ...enc, status };
          if (stripped.requestSentAt !== undefined) {
            delete (stripped as { requestSentAt?: number }).requestSentAt;
          }
          if (stripped.revealMessage !== undefined) {
            delete (stripped as { revealMessage?: string }).revealMessage;
          }
          return stripped;
        });
        return next;
      });
      await saveEncounters(next);
    },
    [],
  );

  const removeEncounter = useCallback(
    async (id: string) => {
      let next: Encounter[] = [];
      setAllEncounters((prev) => {
        next = prev.filter((enc) => enc.id !== id);
        return next;
      });
      await saveEncounters(next);
      if (authedUid) {
        // Primary path: Firestore batch wipes both sides and signals the
        // peer's subscribeToRemovals listener in real time without
        // depending on the api-server being reachable.
        await writeRemoval(authedUid, id);
        // Fire-and-forget mirror so Postgres stays in sync even when
        // the Cloud Function hasn't run yet.
        api.removeConnection({ uid: authedUid }, id).catch(() => {});
      }
    },
    [authedUid],
  );

  const setBlocked = useCallback(
    async (id: string, blocked: boolean) => {
      let next: Encounter[] = [];
      setAllEncounters((prev) => {
        next = prev.map((enc) => (enc.id === id ? { ...enc, blocked } : enc));
        return next;
      });
      await saveEncounters(next);
      // Block wipes the peer's Firestore view in real time via the same
      // symmetric batch as Remove. The blocker keeps the encounter locally
      // with `blocked: true` so they can manage it from the Blocked tab.
      // Unblock is purely local (no Firestore write needed).
      if (blocked && authedUid) {
        await writeRemoval(authedUid, id);
        api.removeConnection({ uid: authedUid }, id).catch(() => {});
      }
    },
    [authedUid],
  );

  const setNote = useCallback(async (id: string, note: string) => {
    const trimmed = note.trim();
    let next: Encounter[] = [];
    setAllEncounters((prev) => {
      next = prev.map((enc) => {
        if (enc.id !== id) return enc;
        if (!trimmed) {
          const { note: _n, ...rest } = enc;
          return rest;
        }
        return { ...enc, note: trimmed };
      });
      return next;
    });
    await saveEncounters(next);
  }, []);

  const setTags = useCallback(async (id: string, tags: string[]) => {
    // Normalize to lowercase, trim, dedupe, drop empties.
    const cleaned = Array.from(
      new Set(
        tags
          .map((t) => t.trim().toLowerCase())
          .filter((t) => t.length > 0 && t.length <= 24),
      ),
    );
    let next: Encounter[] = [];
    setAllEncounters((prev) => {
      next = prev.map((enc) => {
        if (enc.id !== id) return enc;
        if (cleaned.length === 0) {
          const { tags: _t, ...rest } = enc;
          return rest;
        }
        return { ...enc, tags: cleaned };
      });
      return next;
    });
    await saveEncounters(next);
  }, []);

  const resetAll = useCallback(async () => {
    if (isStoreDemoEnabled()) {
      setProfileState(buildStoreDemoCurrentProfile());
      setAllEncounters(buildStoreDemoEncounters());
      setPermissionsCompletedState(true);
      setPreferencesState(DEFAULT_PREFERENCES);
      return;
    }
    // Legacy local reset helper. It must not delete the Firebase identity;
    // account deletion is scheduled through api.deleteMe in Settings.
    const previousUid = profileRef.current?.id ?? null;
    setRevenueCatIdentity({ status: "signed_out", uid: null, accountId: null });
    await Purchases.logOut().catch(() => {});
    await firebaseSignOut();
    await clearProfile();
    await clearEncounters();
    await clearPreferences();
    await clearReferrals();
    if (previousUid) await clearCooldownsFor(previousUid);
    if (previousUid) await saveProfileBannerDismissed(previousUid, false);
    await savePermissionsCompleted(false);
    await clearVenueOwnerIntent();
    // Never let a pending venue check-in follow a logout to another account.
    await clearQrIntent();
    await clearDragHintDismissed();
    await saveDisclosureAccepted("location", false);
    await saveDisclosureAccepted("bluetooth", false);
    // Same dev-only gate as initial load — production reset leaves the
    // encounters list genuinely empty.
    const seeded = __DEV__ ? buildSeedEncounters() : [];
    setProfileState(null);
    setAllEncounters(seeded);
    setPermissionsCompletedState(false);
    setPreferencesState(DEFAULT_PREFERENCES);
    await saveEncounters(seeded);
  }, []);

  // Sign out of Firebase and wipe local app state, but DO NOT delete the
  // Firebase account. Account deletion is scheduled separately through the
  // server lifecycle endpoint, so the user can sign back in and recover it.
  // We still clear local profile/encounters/preferences
  // because everything user-specific lives on-device — leaving them in
  // place would leak the previous user's data to whoever signs in next.
  const signOutAndClear = useCallback(async () => {
    if (isStoreDemoEnabled()) return;
    const previousUid = profileRef.current?.id ?? null;
    setRevenueCatIdentity({ status: "signed_out", uid: null, accountId: null });
    await Purchases.logOut().catch(() => {});
    await firebaseSignOut();
    await clearProfile();
    await clearEncounters();
    await clearPreferences();
    await clearReferrals();
    if (previousUid) await clearCooldownsFor(previousUid);
    if (previousUid) await saveProfileBannerDismissed(previousUid, false);
    await savePermissionsCompleted(false);
    await clearVenueOwnerIntent();
    // Never let a pending venue check-in follow a logout to another account.
    await clearQrIntent();
    await clearDragHintDismissed();
    await saveDisclosureAccepted("location", false);
    await saveDisclosureAccepted("bluetooth", false);
    const seeded = __DEV__ ? buildSeedEncounters() : [];
    setProfileState(null);
    setAllEncounters(seeded);
    setPermissionsCompletedState(false);
    setPreferencesState(DEFAULT_PREFERENCES);
    await saveEncounters(seeded);
  }, []);

  const updatePreferences = useCallback(
    async (patch: Partial<Preferences>) => {
      const next: Preferences = { ...preferencesRef.current, ...patch };
      preferencesRef.current = next;
      setPreferencesState(next);
      await savePreferences(next);
    },
    [],
  );

  const markPhotoVerified = useCallback(async () => {
    const current = profileRef.current;
    if (!current) return;
    const next: Profile = {
      ...current,
      verified: true,
      photoVerifiedAt: Date.now(),
    };
    profileRef.current = next;
    setProfileState(next);
    await saveProfile(next);
  }, []);

  const setPermissionsCompleted = useCallback(async (done: boolean) => {
    setPermissionsCompletedState(done);
    await savePermissionsCompleted(done);
  }, []);

  const sendOpeningMessage = useCallback(
    async (id: string, text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const sentAt = Date.now();
      let next: Encounter[] = [];
      setAllEncounters((prev) => {
        next = prev.map((enc) =>
          enc.id === id
            ? {
                ...enc,
                openingMessage: { text: trimmed, sentAt },
              }
            : enc,
        );
        return next;
      });
      await saveEncounters(next);

      // Auto-reply simulation is dev-only — fabricating messages from a
      // real-looking person in production would mislead users (App Store
      // 4.1 / Play "Deceptive Behavior"). When a real backend is wired up
      // the recipient's actual reply will arrive via push / fetch.
      if (!__DEV__) return;

      // Simulate the recipient replying after a short delay so the prototype
      // shows the full thread without needing real backend wiring.
      setTimeout(() => {
        let withReply: Encounter[] = [];
        setAllEncounters((prev) => {
          withReply = prev.map((enc) => {
            if (enc.id !== id) return enc;
            const om = enc.openingMessage;
            // Don't overwrite if the user already sent a follow-up that
            // somehow replaced this message, or if a reply already exists.
            if (!om || om.sentAt !== sentAt || om.reply) return enc;
            return {
              ...enc,
              openingMessage: {
                ...om,
                reply: {
                  text: pickReply(`${enc.realName}|${trimmed}`),
                  receivedAt: Date.now(),
                },
              },
            };
          });
          return withReply;
        });
        saveEncounters(withReply).catch(() => {});
      }, 4000);
    },
    [],
  );

  // Merges a proximity detection (BLE or GPS) into the local encounter
  // list. Uses the observed user's Firebase UID as the encounter id so
  // future detections of the same person update the same row, and a
  // later QR scan of that same uid also unifies into the same encounter.
  // Detected encounters land in the neutral "encounter" status — the
  // user explicitly initiates a reveal request via UI, never the system.
  const upsertEncounterFromProximity = useCallback(
    async (event: ProximityDetectionWithMetPeopleGuard) => {
      const now = event.observedAt;
      const distance = Math.round(event.distanceM);
      const sourceLabel = event.source === "ble" ? "In the room" : "Nearby";
      let next: Encounter[] = [];
      setAllEncounters((prev) => {
        const guard = event.metPeopleGuard;
        if (
          guard &&
          (profileRef.current?.isVisible !== true ||
            profileVisibilityRevisionRef.current !== guard.visibilityRevision ||
            metPeopleSynthesisGenerationRef.current !==
              guard.synthesisGeneration ||
            metPeopleSubscriptionGenerationRef.current !==
              guard.subscriptionGeneration ||
            metPeopleSnapshotRef.current.subscriptionGeneration !==
              guard.subscriptionGeneration ||
            !metPeopleSnapshotRef.current.memberUids.has(event.uid))
        ) {
          next = prev;
          return prev;
        }
        const existing = prev.find((e) => e.id === event.uid);
        if (existing) {
          // Re-emit window in proximity service is 10 min; this branch
          // really fires on profile refreshes or distance changes within
          // the same session. Bump lastSeen + distance, keep status.
          next = prev.map((e): Encounter => {
            if (e.id !== existing.id) return e;
            return {
              ...e,
              realName: event.profile.displayName || e.realName,
              photoUri: event.profile.photoUrl ?? e.photoUri,
              bio: event.profile.bio ?? e.bio,
              socials: (event.profile.socials ?? e.socials) as typeof e.socials,
              interests: (event.profile.interests ?? e.interests) as string[] | undefined,
              lastSeenAt: now,
              lastDistanceM: distance,
              encounterCount: e.encounterCount + 1,
            };
          });
          return next;
        }
        const fresh: Encounter = {
          id: event.uid,
          realName: event.profile.displayName || "Met user",
          photoUri: event.profile.photoUrl ?? "",
          bio: event.profile.bio ?? "",
          socials: (event.profile.socials ?? {}) as Encounter["socials"],
          interests: (event.profile.interests ?? undefined) as string[] | undefined,
          encounterCount: 1,
          firstSeenAt: now,
          lastSeenAt: now,
          lastDistanceM: distance,
          lastLocation: sourceLabel,
          status: "encounter",
        };
        next = [fresh, ...prev];
        // Respect the user's discovery-notification choice even for local
        // alerts generated from foreground proximity updates.
        if (preferencesRef.current.notifyNewEncounters) {
          void presentEncounterNotification({
            peerUid: event.uid,
            peerName: event.profile.displayName || undefined,
          });
        }
        return next;
      });
      await saveEncounters(next);
    },
    [],
  );

  // ---- Backend identity sync + proximity lifecycle ----
  // Push our profile to the api-server whenever it changes so other
  // users can fetch it after they detect us. Start the GPS proximity
  // loop once we have (uid + profile + location permission). We use
  // refs to keep the latest closure for the proximity callback without
  // restarting the loop on every render.
  const upsertProximityRef = useRef(upsertEncounterFromProximity);
  upsertProximityRef.current = upsertEncounterFromProximity;
  useEffect(() => {
    if (isStoreDemoEnabled()) {
      setAuthedUid(getStoreDemoAuthedUid());
      setRevenueCatIdentity({ status: "signed_out", uid: null, accountId: null });
      return;
    }
    const unsub = subscribeToAuthState((uid) => {
      if (authUidRef.current !== uid) {
        authUidRef.current = uid;
        setVisibilityReconciledUid(null);
        setRevenueCatIdentity(
          uid
            ? { status: "loading", uid, accountId: null }
            : { status: "signed_out", uid: null, accountId: null },
        );
      }
      setAuthedUid(uid);
      if (uid) {
        setAccountLifecycle({
          status: "loading",
          accountId: null,
          deletionRequestedAt: null,
          purgeAfter: null,
          firestoreSyncPending: false,
        });
        void refreshAccountLifecycle(uid);
      } else {
        setRevenueCatIdentity({ status: "signed_out", uid: null, accountId: null });
        setAccountLifecycle({
          status: "signed_out",
          accountId: null,
          deletionRequestedAt: null,
          purgeAfter: null,
          firestoreSyncPending: false,
        });
        Purchases.logOut().catch(() => {});
      }
    });
    const appStateSub = AppState.addEventListener("change", (state) => {
      if (state === "active" && authUidRef.current) {
        void refreshAccountLifecycle(authUidRef.current);
      }
    });
    return () => {
      unsub();
      appStateSub.remove();
    };
  }, [refreshAccountLifecycle]);

  // Local storage is only a cache. Resolve visibility from the canonical
  // server record before any saved `isVisible: true` can start discovery.
  // For an already-visible account, an explicit version-checked upsert is
  // also the authoritative acknowledgement that the server mirror is ready.
  useEffect(() => {
    if (
      isStoreDemoEnabled() ||
      !ready ||
      !authedUid ||
      !profile ||
      !appIsActive ||
      visibilityReconciledUid === authedUid
    ) {
      return;
    }
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    const uid = authedUid;
    const initialVisibilityRevision = profileVisibilityRevisionRef.current;
    const stopLocalDiscovery = async () => {
      stopProximity();
      stopFirestoreProximity(uid);
      void stopBleProximity().catch(() => {});
      try {
        return await suppressFirestorePresence(uid);
      } catch (err) {
        console.warn("[appcontext] hidden Firestore reconciliation failed", err);
        return false;
      }
    };
    const writeCanonicalHide = async (current: Profile | null) => {
      if (!api.isConfigured()) return false;
      try {
        const acknowledged = await api.upsertMyProfile(
          { uid },
          {
            displayName: current?.name ?? "",
            photoUrl: current?.photoUri ?? null,
            bio: current?.bio ?? null,
            socials: current?.socials ?? {},
            interests: current?.interests ?? null,
            isVisible: false,
          },
        );
        return acknowledged.isVisible === false;
      } catch (err) {
        console.warn("[appcontext] canonical hidden reconciliation failed", err);
        return false;
      }
    };
    const reportUnresolvedHide = () => {
      Alert.alert(
        "You're hidden on this device",
        "We couldn't confirm account-wide hiding with every service. Your device is not advertising or discovering new people, but your account's remote visibility may still be active. Check your connection before relying on this setting on another device.",
      );
    };
    const finishReconciliation = () => {
      if (!cancelled && authUidRef.current === uid) {
        setVisibilityReconciledUid(uid);
      }
    };
    const failClosedHide = async (current: Profile | null) => {
      if (current && current.isVisible !== false) {
        await setProfile({ ...current, isVisible: false }).catch((err) => {
          console.warn("[appcontext] failed to persist fail-closed visibility", err);
        });
      }
      const firestoreHidden = await stopLocalDiscovery();
      const serverHidden = await writeCanonicalHide(current);
      if (!serverHidden || !firestoreHidden) reportUnresolvedHide();
      return serverHidden && firestoreHidden;
    };
    const retryWithoutChangingPreference = () => {
      retryTimer = setTimeout(() => {
        if (!cancelled && authUidRef.current === uid) {
          setVisibilityRetryCounter((counter) => counter + 1);
        }
      }, 15_000);
    };
    void (async () => {
      try {
        if (!api.isConfigured()) {
          const current = profileRef.current;
          if (current?.isVisible === true) {
            // Keep a previously consented Visible preference across a
            // temporary API/configuration outage, but do not resume local
            // discovery until the canonical server state is confirmed.
            await stopLocalDiscovery();
            retryWithoutChangingPreference();
          } else {
            const hidden = await failClosedHide(current);
            if (hidden) finishReconciliation();
            else retryWithoutChangingPreference();
          }
          return;
        }
        const remote = await api.getMyProfile({ uid });
        if (cancelled || authUidRef.current !== uid) return;
        if (profileVisibilityRevisionRef.current !== initialVisibilityRevision) {
          // A local visibility action superseded this startup read.
          finishReconciliation();
          return;
        }
        const current = profileRef.current;
        if (!current) return;

        if (current.isVisible === false && remote.isVisible === true) {
          const hidden = await failClosedHide(current);
          if (hidden) finishReconciliation();
          else retryWithoutChangingPreference();
          return;
        }

        if (remote.isVisible !== true) {
          if (current.isVisible !== false) {
            await setProfile({ ...current, isVisible: false }).catch((err) => {
              console.warn("[appcontext] failed to persist canonical hidden state", err);
            });
          }
          const firestoreHidden = await stopLocalDiscovery();
          const serverHidden =
            remote.isVisible === false || (await writeCanonicalHide(current));
          if (!serverHidden || !firestoreHidden) reportUnresolvedHide();
          finishReconciliation();
          return;
        }

        const version = remote.visibilityVersion;
        if (typeof version !== "string" || version.length === 0) {
          throw new Error("Server profile is missing visibilityVersion");
        }
        const ack = await api.upsertMyProfile(
          { uid },
          {
            displayName: remote.displayName,
            photoUrl: remote.photoUrl ?? null,
            bio: remote.bio ?? null,
            socials: remote.socials ?? {},
            interests: remote.interests ?? null,
            isVisible: true,
            expectedVisibilityVersion: version,
          },
        );
        if (cancelled || authUidRef.current !== uid) return;
        if (ack.isVisible !== true) {
          throw new Error("Server did not acknowledge visible presence");
        }
        if (
          profileVisibilityRevisionRef.current !== initialVisibilityRevision ||
          profileRef.current?.isVisible === false
        ) {
          // A Hide action won while this server acknowledgement was delayed.
          // The hide request is authoritative; this stale response must not
          // turn discovery back on locally.
          finishReconciliation();
          return;
        }
        const latest = profileRef.current;
        if (!latest) return;
        await setProfile({ ...latest, isVisible: true });
        finishReconciliation();
      } catch (err) {
        if (cancelled || authUidRef.current !== uid) return;
        console.warn("[appcontext] canonical visibility lookup failed", err);
        if (profileVisibilityRevisionRef.current !== initialVisibilityRevision) {
          finishReconciliation();
          return;
        }
        const current = profileRef.current;
        if (current?.isVisible === true) {
          // A failed read/acknowledgement is not a user opt-out. Preserve the
          // saved preference, pause discovery, and retry canonical sync.
          await stopLocalDiscovery();
          retryWithoutChangingPreference();
        } else {
          // A locally hidden profile must remain fail-closed if the server
          // cannot confirm that the account-wide opt-out has completed.
          const hidden = await failClosedHide(current);
          if (hidden) finishReconciliation();
          else retryWithoutChangingPreference();
        }
      }
    })();
    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [
    authedUid,
    ready,
    appIsActive,
    profile?.id,
    setProfile,
    profileVisibilityRevisionRef,
    visibilityReconciledUid,
    visibilityRetryCounter,
  ]);

  // Re-sync referral state from the server whenever the user signs in.
  // initReferrals() is called once at app start in _layout.tsx, but that
  // fires before auth is resolved. This ensures the stable server-side code
  // is restored every time authedUid becomes available (e.g. after sign-out
  // + sign-in within the same session without relaunching the app).
  useEffect(() => {
    if (!authedUid) return;
    void initReferrals();
  }, [authedUid]);

  // Push profile -> backend whenever it changes (and we have an auth
  // session). Best-effort: never blocks UI, never throws.
  //
  // Photo handling: ImagePicker hands us a `file://` (or `content://`
  // on Android) URI that points at a local file on THIS device. Sending
  // that URI verbatim to the backend means every other user's app gets
  // a string they can't load — the recipient's `Image` just renders
  // blank. Before the upsert we detect any non-http(s) URI, read the
  // bytes via expo-file-system, and POST them through our new
  // `/api/profiles/me/photo` endpoint, which uploads to Firebase
  // Storage and returns a real public URL.
  // Track the last remote photo URL we successfully synced. Used as a
  // safety net so a transient upload failure never blanks out a photo
  // the recipient is already showing. Lives in a ref (not state) so
  // updating it doesn't retrigger this effect.
  const lastSyncedPhotoUrlRef = useRef<string | null>(null);
  useEffect(() => {
    if (
      !authedUid ||
      !profile ||
      !api.isConfigured() ||
      visibilityReconciledUid !== authedUid
    ) {
      return;
    }
    const ctrl = new AbortController();
    void (async () => {
      const localUri = profile.photoUri || null;
      let photoUrl: string | null = localUri;
      let uploadFailed = false;
      if (localUri && !/^https?:\/\//i.test(localUri)) {
        try {
          const FileSystem = await import("expo-file-system/legacy");
          const base64 = await FileSystem.readAsStringAsync(localUri, {
            encoding: FileSystem.EncodingType.Base64,
          });
          // Best-effort sniff: ImagePicker preserves the source ext on
          // iOS/Android, so we use the URI suffix for the content type.
          const lower = localUri.toLowerCase();
          const contentType = lower.endsWith(".png")
            ? "image/png"
            : lower.endsWith(".webp")
              ? "image/webp"
              : lower.endsWith(".heic") || lower.endsWith(".heif")
                ? "image/heic"
                : "image/jpeg";
          const uploaded = await api.uploadProfilePhoto(
            { uid: authedUid, signal: ctrl.signal },
            { base64, contentType },
          );
          if (ctrl.signal.aborted) return;
          photoUrl = uploaded.photoUrl;
          // Persist the remote URL back into local state + storage so
          // subsequent profile edits (bio, name, socials...) don't
          // re-upload the same photo. Use a functional update against
          // the LATEST state — `profile` here is the snapshot from when
          // the effect started; the user may have edited their bio
          // while the upload was in flight, and we don't want to roll
          // those edits back.
          setProfileState((current) => {
            if (!current || current.photoUri !== localUri) return current;
            const next: Profile = { ...current, photoUri: uploaded.photoUrl };
            void saveProfile(next);
            return next;
          });
        } catch (err) {
          if ((err as { name?: string }).name === "AbortError") return;
          // 422 = content moderation rejection — show a clear message.
          // Other errors are transient (network, storage) — fail silently.
          if (err instanceof ApiError && err.status === 422) {
            Alert.alert(
              "Photo not accepted",
              (err.body as { message?: string })?.message ??
                "This photo doesn't meet our community guidelines. Please choose a different photo.",
            );
          } else {
            console.warn("[appcontext] profile photo upload failed", err);
          }
          uploadFailed = true;
          // Revert profile.photoUri to the last known good remote URL.
          // Without this, the stale file:// URI stays in AppContext AND
          // AsyncStorage. On the next launch the file no longer exists,
          // readAsStringAsync throws, and upsertMyProfile is called with
          // photoUrl=null — silently wiping the user's photo on the server.
          const revertTo = lastSyncedPhotoUrlRef.current ?? "";
          photoUrl = revertTo || null;
          setProfileState((current) => {
            if (!current) return current;
            const next: Profile = { ...current, photoUri: revertTo };
            void saveProfile(next);
            return next;
          });
        }
      }
      try {
        await api.upsertMyProfile(
          { uid: authedUid, signal: ctrl.signal },
          {
            displayName: profile.name,
            photoUrl,
            bio: profile.bio || null,
            socials: profile.socials as Record<string, string>,
            interests: profile.interests ?? null,
            preferredLocale: getLanguage(),
          },
        );
        if (!uploadFailed) lastSyncedPhotoUrlRef.current = photoUrl;
      } catch (err) {
        if ((err as { name?: string }).name !== "AbortError") {
          console.warn("[appcontext] upsertMyProfile failed", err);
        }
      }
    })();
    return () => ctrl.abort();
  }, [authedUid, profile, visibilityReconciledUid]);

  // Start/stop legacy api-server-backed proximity loop. Kept running
  // alongside the Firestore loop because it exercises /api/encounters
  // (Postgres source-of-truth) — the Firestore loop only writes to
  // users/{me}/met_people via /api/encounters/record. Per-peer dedup
  // windows in each module prevent duplicate UI emissions.
  useEffect(() => {
    if (
      !authedUid ||
      !permissionsCompleted ||
      !api.isConfigured() ||
      visibilityReconciledUid !== authedUid ||
      !profile?.isVisible ||
      !appIsActive
    ) {
      stopProximity();
      return;
    }
    let cancelled = false;
    void (async () => {
      const result = await startProximity({
        uid: authedUid,
        isVisible: true,
        listener: (event) => {
          // Always read the latest upsert callback through the ref so
          // rerenders that change it don't require restarting the loop.
          void upsertProximityRef.current(event);
        },
      });
      if (cancelled) {
        stopProximity();
        return;
      }
      if (!result.started) {
        console.warn(
          "[appcontext] proximity not started:",
          result.reason ?? "unknown",
        );
      }
    })();
    return () => {
      cancelled = true;
      stopProximity();
    };
  }, [
    authedUid,
    permissionsCompleted,
    profile?.isVisible,
    appIsActive,
    visibilityReconciledUid,
  ]);

  // Firestore-backed foreground proximity loop. Replaces the legacy api-server
  // pipeline on native: writes our location+geohash to users/{uid},
  // queries other users within 50m, and calls /api/encounters/record
  // (which batch-writes to BOTH users' met_people subcollections via
  // Admin SDK). Falls back to a noop on web / Expo Go where the native
  // Firebase bridge isn't linked — the legacy loop above carries the
  // load there.
  useEffect(() => {
    // Guard: don't start GPS presence when the user has set themselves
    // invisible. BLE advertising is stopped by useVisibility; this stops
    // the Firestore location-push loop so invisible users never write
    // their geohash to Firestore (read rules alone aren't sufficient —
    // the write itself should be suppressed).
    if (
      !authedUid ||
      !permissionsCompleted ||
      !api.isConfigured() ||
      visibilityReconciledUid !== authedUid ||
      !profile?.isVisible ||
      !appIsActive
    ) {
      stopFirestoreProximity(authedUid);
      if (authedUid && !profile?.isVisible) {
        void suppressFirestorePresence(authedUid).catch((err) => {
          console.warn("[appcontext] Firestore presence cleanup failed", err);
        });
      }
      return;
    }
    let cancelled = false;
    void (async () => {
      const result = await startFirestoreProximity({
        uid: authedUid,
        isVisible: true,
        listener: (event) => {
          void upsertProximityRef.current(event);
        },
      });
      if (cancelled) {
        stopFirestoreProximity(authedUid);
        return;
      }
      if (!result.started) {
        console.warn(
          "[appcontext] firestore proximity not started:",
          result.reason ?? "unknown",
        );
      }
    })();
    return () => {
      cancelled = true;
      stopFirestoreProximity(authedUid);
    };
  }, [
    authedUid,
    permissionsCompleted,
    profile?.isVisible,
    appIsActive,
    visibilityReconciledUid,
  ]);

  // Per-peer watermarks track the latest reveal `updatedAt` (epoch ms)
  // we've already applied to local state. They protect against two
  // categories of races:
  //   1. Out-of-order / stale poll responses — a slow-returning poll can
  //      deliver server state that's older than what we've already merged.
  //      Without a watermark, a stale `declined` outbox entry could revert
  //      a freshly re-sent `request_sent` back to neutral.
  //   2. User-driven actions racing against an in-flight poll — when the
  //      user accepts/declines/sends, we bump the watermark to the
  //      response's `updatedAt`, so any older poll response that arrives
  //      later won't undo the action.
  //
  // Keys are peer uids (sender for inbound, recipient for outbound).
  // `pollInFlight` is single-flight protection: skip ticks while a prior
  // poll is still running so concurrent polls can't fight each other.
  const pollInFlight = useRef(false);
  const revealWatermarks = useRef<{
    inbound: Map<string, number>;
    outbound: Map<string, number>;
  }>({ inbound: new Map(), outbound: new Map() });

  // Reset on auth identity change so a previous user's reveal state can't
  // leak into a new session if the same provider instance is reused.
  useEffect(() => {
    revealWatermarks.current = { inbound: new Map(), outbound: new Map() };
    pollInFlight.current = false;
    // Drop notification-dedupe keys so a new account doesn't inherit the
    // previous user's suppression list.
    notifiedKeysRef.current = new Set();
  }, [authedUid]);

  const bumpInboundWatermark = useCallback((senderUid: string, ts: number) => {
    const cur = revealWatermarks.current.inbound.get(senderUid) ?? 0;
    if (ts > cur) revealWatermarks.current.inbound.set(senderUid, ts);
  }, []);
  const bumpOutboundWatermark = useCallback(
    (recipientUid: string, ts: number) => {
      const cur = revealWatermarks.current.outbound.get(recipientUid) ?? 0;
      if (ts > cur) revealWatermarks.current.outbound.set(recipientUid, ts);
    },
    [],
  );

  // Merges the current state of the server-side reveal-request inbox /
  // outbox into local encounters in a single setState. Returns true if
  // anything actually changed so we can avoid pointless AsyncStorage writes
  // on idle polls.
  //
  // Inbox semantics (we are the recipient, status="pending"):
  //   - existing encounter in "encounter" / "request_sent" → "request_received"
  //   - existing in "request_received" → refresh message/profile only
  //   - existing in "connected" or `blocked` → leave alone
  //   - no existing encounter → fabricate one in "request_received"
  // Outbox semantics (we are the sender):
  //   - server "accepted" + local not connected/blocked → "connected"
  //   - server "declined" + local "request_sent" → "encounter" (silent revert)
  //   - server "pending" → no change (lock card already shows the spinner)
  // All entries are watermark-gated: an entry whose `updatedAt` is not
  // strictly newer than our last applied value for that peer is skipped.
  const applyRemoteRevealState = useCallback(
    (
      inbox: RemoteRevealRequestWithProfile[],
      outbox: RemoteRevealRequestWithProfile[],
    ) => {
      setAllEncounters((prev) => {
        let changed = false;
        const byId = new Map(prev.map((e) => [e.id, e] as const));
        const created: Encounter[] = [];

        for (const r of inbox) {
          const ts = Date.parse(r.updatedAt);
          if (!Number.isFinite(ts)) continue;
          const wm = revealWatermarks.current.inbound.get(r.senderUid) ?? 0;
          if (ts <= wm) continue; // stale — a later action already won
          const message = r.message ?? undefined;
          const targetStatus: EncounterStatus =
            r.status === "accepted" ? "connected" : "request_received";
          const existing = byId.get(r.senderUid);
          if (existing) {
            if (existing.status === "connected" || existing.blocked) {
              revealWatermarks.current.inbound.set(r.senderUid, ts);
              continue;
            }
            if (
              targetStatus === "request_received" &&
              (existing.revealMessage ?? undefined) === message &&
              existing.status === "request_received"
            ) {
              continue;
            }
            const next: Encounter = {
              ...existing,
              status: targetStatus,
              realName: r.profile.displayName || existing.realName,
              photoUri: r.profile.photoUrl ?? existing.photoUri,
              bio: r.profile.bio ?? existing.bio,
              socials: (r.profile.socials ??
                existing.socials) as Encounter["socials"],
              interests: (r.profile.interests ?? existing.interests) as string[] | undefined,
              tier: (r.profile.peerTier ?? existing.tier) as Encounter["tier"],
            };
            if (targetStatus === "request_received" && message)
              next.revealMessage = message;
            else delete (next as { revealMessage?: string }).revealMessage;
            delete (next as { requestSentAt?: number }).requestSentAt;
            byId.set(r.senderUid, next);
            revealWatermarks.current.inbound.set(r.senderUid, ts);
            changed = true;
          } else {
            const createdTs = Date.parse(r.createdAt) || Date.now();
            const fabricated: Encounter = {
              id: r.senderUid,
              realName: r.profile.displayName || "Met user",
              photoUri: r.profile.photoUrl ?? "",
              bio: r.profile.bio ?? "",
              socials: (r.profile.socials ?? {}) as Encounter["socials"],
              interests: (r.profile.interests ?? undefined) as string[] | undefined,
              tier: r.profile.peerTier as Encounter["tier"],
              encounterCount: 1,
              firstSeenAt: createdTs,
              lastSeenAt: createdTs,
              lastDistanceM: 0,
              lastLocation:
                targetStatus === "connected" ? "Connection" : "Reveal request",
              status: targetStatus,
            };
            if (targetStatus === "request_received" && message)
              fabricated.revealMessage = message;
            byId.set(r.senderUid, fabricated);
            created.push(fabricated);
            revealWatermarks.current.inbound.set(r.senderUid, ts);
            changed = true;
          }
        }

        const inboxSenderUids = new Set(inbox.map((r) => r.senderUid));
        for (const [id, enc] of byId) {
          if (
            enc.status === "request_received" &&
            !enc.blocked &&
            !inboxSenderUids.has(id)
          ) {
            const next: Encounter = { ...enc, status: "encounter" };
            delete (next as { revealMessage?: string }).revealMessage;
            byId.set(id, next);
            changed = true;
          }
        }

        for (const r of outbox) {
          const ts = Date.parse(r.updatedAt);
          if (!Number.isFinite(ts)) continue;
          const wm = revealWatermarks.current.outbound.get(r.recipientUid) ?? 0;
          if (ts <= wm) continue; // stale — a later send/accept already won
          const existing = byId.get(r.recipientUid);
          if (!existing) {
            if (r.status === "accepted") {
              const createdTs = Date.parse(r.createdAt) || Date.now();
              const fabricated: Encounter = {
                id: r.recipientUid,
                realName: r.profile.displayName || "Met user",
                photoUri: r.profile.photoUrl ?? "",
                bio: r.profile.bio ?? "",
                socials: (r.profile.socials ?? {}) as Encounter["socials"],
                interests: (r.profile.interests ?? undefined) as string[] | undefined,
                tier: r.profile.peerTier as Encounter["tier"],
                encounterCount: 1,
                firstSeenAt: createdTs,
                lastSeenAt: createdTs,
                lastDistanceM: 0,
                lastLocation: "Connection",
                status: "connected",
              };
              byId.set(r.recipientUid, fabricated);
              created.push(fabricated);
              revealWatermarks.current.outbound.set(r.recipientUid, ts);
              changed = true;
            } else {
              revealWatermarks.current.outbound.set(r.recipientUid, ts);
            }
            continue;
          }
          if (r.status === "accepted") {
            if (existing.blocked) {
              revealWatermarks.current.outbound.set(r.recipientUid, ts);
              continue;
            }
            // Note (build 47): we intentionally do NOT early-skip when
            // existing.status is already "connected". The Firestore
            // mirror listener flips status to "connected" the moment the
            // recipient accepts (so the sender's UI updates within ~1s
            // instead of waiting up to 20s for this poll), but the
            // mirror doc doesn't carry the recipient's profile. So we
            // still need this branch to run for the profile enrichment
            // below — re-asserting status="connected" is idempotent.
            // Bug fix (build 39 → 40): we used to only flip status here.
            // The result was that when the sender's local encounter was
            // fabricated with stale or empty profile data — e.g. it
            // started life as a QR scan with `photoUri: ""` — accepting
            // the reveal moved the row to the connections tab but the
            // hero/avatar stayed blank because no merger ever copied the
            // recipient's real photo / name / bio across. The inbox
            // merger above already does this enrichment for the receiver
            // side; here we mirror it for the sender side so the same
            // refresh happens the moment the accept lands.
            const next: Encounter = {
              ...existing,
              status: "connected",
              realName: r.profile.displayName || existing.realName,
              photoUri: r.profile.photoUrl ?? existing.photoUri,
              bio: r.profile.bio ?? existing.bio,
              socials: (r.profile.socials ??
                existing.socials) as Encounter["socials"],
              interests: (r.profile.interests ?? existing.interests) as string[] | undefined,
              tier: (r.profile.peerTier ?? existing.tier) as Encounter["tier"],
            };
            delete (next as { requestSentAt?: number }).requestSentAt;
            delete (next as { revealMessage?: string }).revealMessage;
            byId.set(r.recipientUid, next);
            revealWatermarks.current.outbound.set(r.recipientUid, ts);
            changed = true;
          } else if (r.status === "declined") {
            // Silent revert: only if we're still showing "waiting" locally.
            // Don't bounce already-connected or already-neutral encounters.
            if (existing.status !== "request_sent") {
              revealWatermarks.current.outbound.set(r.recipientUid, ts);
              continue;
            }
            const next: Encounter = { ...existing, status: "encounter" };
            delete (next as { requestSentAt?: number }).requestSentAt;
            delete (next as { revealMessage?: string }).revealMessage;
            byId.set(r.recipientUid, next);
            revealWatermarks.current.outbound.set(r.recipientUid, ts);
            changed = true;
          } else {
            // pending — no state change but still bump the watermark so
            // we don't keep re-evaluating an unchanged row.
            revealWatermarks.current.outbound.set(r.recipientUid, ts);
          }
        }

        if (!changed) return prev;
        const merged = prev.map((e) => byId.get(e.id) ?? e);
        // Newly fabricated encounters land at the top so they're discoverable.
        const next = created.length > 0 ? [...created, ...merged] : merged;
        // Best-effort persist; never block render.
        saveEncounters(next).catch(() => {});
        return next;
      });
    },
    [],
  );

  // Ref to the current reveal-poll closure so external triggers (e.g.
  // the Firestore requests stream below) can request an immediate poll
  // without duplicating the inbox+outbox fetch / merge logic.
  const triggerRevealPollRef = useRef<(() => void) | null>(null);

  // Reveal-request poller. Runs every 20s while signed in and gated by
  // the same conditions as the proximity loops. The Firestore requests
  // stream subscribed below also fires this poll on any server-side
  // change, giving us near-instant accept/decline updates without
  // teaching the merge logic to consume mirror-shaped Firestore docs.
  useEffect(() => {
    // Reveal polling is intentionally NOT gated on `permissionsCompleted`.
    // BLE / location permissions only matter for the proximity pipelines
    // that detect new peers; the reveal-request lifecycle (send / accept
    // / decline) goes purely over REST + Firestore and must work for any
    // signed-in user, including testers who deferred the permission
    // prompts. Bug fix (build 39 → 40): with the old gate, a sender who
    // hadn't granted BLE/location would never poll their outbox, so the
    // recipient's accept never lifted them out of "request_sent" locally
    // and the connection never appeared in the sender's connections tab.
    if (!authedUid || !api.isConfigured()) {
      triggerRevealPollRef.current = null;
      return;
    }
    let cancelled = false;
    const poll = async () => {
      // Single-flight: never let two polls overlap. A slow response would
      // otherwise be able to clobber the next tick's fresher data.
      if (pollInFlight.current) return;
      pollInFlight.current = true;
      try {
        const [inbox, outbox] = await Promise.all([
          api.listInboundReveals({ uid: authedUid }),
          api.listOutboundReveals({ uid: authedUid }),
        ]);
        if (cancelled) return;
        applyRemoteRevealState(inbox, outbox);
      } catch (err) {
        if (!cancelled) {
          console.warn("[appcontext] reveal poll failed", err);
        }
      } finally {
        pollInFlight.current = false;
      }
    };
    triggerRevealPollRef.current = () => {
      void poll();
    };
    void poll();
    // 5s interval (was 20s in build #46/#47): the sender of a reveal
    // request needs to see "request_sent → connected" promptly when
    // the recipient accepts. The Firestore real-time listener below is
    // the primary path for that update, but if it's blocked (App Check
    // hiccup, native bridge race, etc.) the REST poll is the safety
    // net — and 20s of staleness was long enough that users assumed
    // the app was broken. 5s of polling two small REST endpoints per
    // signed-in user is a non-issue for battery and bandwidth.
    const id = setInterval(poll, 5_000);
    // Also kick an immediate poll whenever the app returns to the
    // foreground so a user who locked their phone mid-handshake sees
    // the connection appear the moment they reopen Met, instead of
    // waiting for the next interval tick.
    const appStateSub = AppState.addEventListener("change", (state) => {
      if (state === "active") void poll();
    });
    return () => {
      cancelled = true;
      triggerRevealPollRef.current = null;
      clearInterval(id);
      appStateSub.remove();
    };
  }, [authedUid, applyRemoteRevealState]);

  // Firestore real-time subscription for met_people. The legacy GPS
  // and BLE pipelines already maintain the encounter list for peers
  // we detect ourselves; this stream catches the inverse case — peers
  // who detected US first (e.g. their device was awake while ours was
  // backgrounded) so the next time we open the app we see them
  // immediately instead of waiting to detect them again.
  //
  // Lazy profile fetch: each unknown peer triggers a single
  // /api/profiles/<uid> roundtrip. Repeated on every snapshot would
  // waste bandwidth, so we track which uids we've already fabricated
  // an encounter for in a ref and skip them on subsequent snapshots.
  useEffect(() => {
    // Same reasoning as the reveal poll above: the met_people stream
    // surfaces peers who detected US first, which is purely server-side
    // state. It doesn't require local BLE/location permissions to be
    // useful, and gating on them prevented testers from ever seeing
    // peers populate their encounter list before granting permissions.
    if (!authedUid || !api.isConfigured()) {
      fabricatedFromMetPeopleRef.current = new Set();
      metPeopleSynthesisGenerationRef.current += 1;
      metPeopleSubscriptionGenerationRef.current += 1;
      metPeopleSnapshotRef.current = {
        subscriptionGeneration: metPeopleSubscriptionGenerationRef.current,
        memberUids: new Set(),
      };
      return;
    }
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;
    const subscriptionGeneration =
      ++metPeopleSubscriptionGenerationRef.current;
    metPeopleSnapshotRef.current = {
      subscriptionGeneration,
      memberUids: new Set(),
    };
    void (async () => {
      unsubscribe = await subscribeToMetPeople(
        authedUid,
        (people: MetPersonDoc[]) => {
          if (cancelled) return;
          const memberUids = new Set(people.map((person) => person.otherUid));
          metPeopleSnapshotRef.current = {
            subscriptionGeneration,
            memberUids,
          };
          for (const uid of fabricatedFromMetPeopleRef.current) {
            if (!memberUids.has(uid)) fabricatedFromMetPeopleRef.current.delete(uid);
          }

          // Apply tier updates to existing encounters so the subscriber ring
          // stays current even for encounters loaded from local storage or
          // detected before this snapshot arrived.
          const tiersById = new Map<string, "free" | "plus" | "pro">();
          for (const p of people) {
            if (p.tier) tiersById.set(p.otherUid, p.tier);
          }
          if (tiersById.size > 0) {
            setAllEncounters((prev) => {
              let changed = false;
              const next = prev.map((e) => {
                const newTier = tiersById.get(e.id);
                if (newTier && e.tier !== newTier) {
                  changed = true;
                  return { ...e, tier: newTier };
                }
                return e;
              });
              return changed ? next : prev;
            });
          }

          // Read the latest committed list once per stream tick. The
          // guarded upsert below re-checks the encounter state at commit.
          const knownIds = new Set(allEncountersRef.current.map((e) => e.id));
          for (const p of people) {
            if (profileRef.current?.isVisible !== true) continue;
            if (knownIds.has(p.otherUid)) continue;
            if (fabricatedFromMetPeopleRef.current.has(p.otherUid)) continue;
            fabricatedFromMetPeopleRef.current.add(p.otherUid);
            const guard: MetPeopleSynthesisGuard = {
              synthesisGeneration: metPeopleSynthesisGenerationRef.current,
              visibilityRevision: profileVisibilityRevisionRef.current,
              subscriptionGeneration,
            };
            // Off-thread: fetch profile, then synthesize an encounter
            // via the same upsertEncounterFromProximity callback the
            // local detection paths use, so the merge logic stays in
            // one place.
            void (async () => {
              try {
                const profile = await api.getProfile(
                  { uid: authedUid },
                  p.otherUid,
                );
                const membership = metPeopleSnapshotRef.current;
                const stillEligible =
                  !cancelled &&
                  profileRef.current?.isVisible === true &&
                  profileVisibilityRevisionRef.current ===
                    guard.visibilityRevision &&
                  metPeopleSynthesisGenerationRef.current ===
                    guard.synthesisGeneration &&
                  metPeopleSubscriptionGenerationRef.current ===
                    guard.subscriptionGeneration &&
                  membership.subscriptionGeneration ===
                    guard.subscriptionGeneration &&
                  membership.memberUids.has(p.otherUid);
                if (!stillEligible) return;
                await upsertProximityRef.current({
                  uid: p.otherUid,
                  distanceM: 0,
                  source: "gps",
                  profile,
                  observedAt: p.lastMet || Date.now(),
                  metPeopleGuard: guard,
                });
                const latestMembership = metPeopleSnapshotRef.current;
                if (
                  cancelled ||
                  profileRef.current?.isVisible !== true ||
                  profileVisibilityRevisionRef.current !==
                    guard.visibilityRevision ||
                  metPeopleSynthesisGenerationRef.current !==
                    guard.synthesisGeneration ||
                  metPeopleSubscriptionGenerationRef.current !==
                    guard.subscriptionGeneration ||
                  latestMembership.subscriptionGeneration !==
                    guard.subscriptionGeneration ||
                  !latestMembership.memberUids.has(p.otherUid)
                ) {
                  return;
                }
                // Patch in the tier from the Firestore doc now that the
                // encounter has been fabricated into local state.
                if (p.tier && p.tier !== "free") {
                  setAllEncounters((prev) =>
                    prev.map((e) =>
                      e.id === p.otherUid && e.tier !== p.tier
                        ? { ...e, tier: p.tier }
                        : e,
                    ),
                  );
                }
              } catch (err) {
                if ((err as { name?: string }).name !== "AbortError") {
                  console.warn(
                    "[appcontext] met_people profile fetch failed",
                    p.otherUid,
                    err,
                  );
                }
                // Allow retry on the next snapshot tick.
                if (
                  metPeopleSynthesisGenerationRef.current ===
                    guard.synthesisGeneration &&
                  metPeopleSubscriptionGenerationRef.current ===
                    guard.subscriptionGeneration &&
                  metPeopleSnapshotRef.current.memberUids.has(p.otherUid)
                ) {
                  fabricatedFromMetPeopleRef.current.delete(p.otherUid);
                }
              }
            })();
          }
        },
      );
      if (cancelled && unsubscribe) {
        unsubscribe();
        unsubscribe = null;
      }
    })();
    return () => {
      cancelled = true;
      metPeopleSynthesisGenerationRef.current += 1;
      if (
        metPeopleSubscriptionGenerationRef.current === subscriptionGeneration
      ) {
        metPeopleSubscriptionGenerationRef.current += 1;
      }
      if (
        metPeopleSnapshotRef.current.subscriptionGeneration ===
        subscriptionGeneration
      ) {
        metPeopleSnapshotRef.current = {
          subscriptionGeneration: metPeopleSubscriptionGenerationRef.current,
          memberUids: new Set(),
        };
      }
      fabricatedFromMetPeopleRef.current.clear();
      if (unsubscribe) unsubscribe();
    };
  }, [authedUid, profile?.isVisible]);

  // Firestore real-time subscription for reveal requests. Fires the
  // existing REST poll on any server-side change so accept/decline
  // updates land in the UI within a second instead of waiting for the
  // next 20s tick. Initial snapshot is intentionally skipped (the
  // mount-time poll already covers it).
  useEffect(() => {
    // Same un-gated reasoning as the reveal poll above. Without this the
    // sender of a reveal request — if they hadn't yet completed BLE /
    // location permission prompts — would never receive the real-time
    // notification that the recipient accepted, leaving the encounter
    // stuck on "request_sent" indefinitely on their device.
    if (!authedUid || !api.isConfigured()) return;
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;
    void (async () => {
      unsubscribe = await subscribeToRequestsChange(authedUid, (changes) => {
        if (cancelled) return;
        // Critical path for the SENDER: the moment the recipient accepts,
        // their server-side mirror writes status="accepted" to BOTH the
        // recipient's inbox doc AND the sender's outbox doc. We flip the
        // matching local encounter to "connected" right here so the
        // sender doesn't have to wait for the next 20s REST poll (and
        // doesn't depend on the poll's watermark math working perfectly
        // every time). This is what was broken between builds #45 and
        // #46: receivers saw the connection instantly because they
        // updated locally on accept; senders only saw it after the REST
        // poll merged the outbox row, which under some conditions never
        // landed before the user gave up and concluded it was broken.
        // The follow-up poll still runs to enrich the encounter with
        // the joined recipient profile (mirror docs are slim).
        // Fire local notifications for the events the user cares about:
        //   - inbound pending → "X wants to reveal"
        //   - outbound accepted → "X accepted your request"
        // Dedupe is keyed by `${direction}:${peerUid}:${status}` so a
        // Firestore re-snapshot of the same doc never re-fires a
        // notification, regardless of how local encounter state has
        // since transitioned. Set is in-memory: a fresh app launch is
        // intentionally allowed one notification per pending event.
        for (const change of changes) {
          const dedupeKey = `${change.direction}:${change.peerUid}:${change.status}`;
          if (notifiedKeysRef.current.has(dedupeKey)) continue;
          const isConnectionNotification =
            (change.direction === "inbound" && change.status === "pending") ||
            (change.direction === "outbound" && change.status === "accepted");
          if (
            isConnectionNotification &&
            !preferencesRef.current.notifyConnectionRequests
          ) {
            // Mark opted-out events as handled so turning notifications back
            // on later does not deliver a stale alert from this snapshot.
            notifiedKeysRef.current.add(dedupeKey);
            continue;
          }

          if (change.direction === "inbound" && change.status === "pending") {
            const existing = allEncountersRef.current.find(
              (e: Encounter) => e.id === change.peerUid,
            );
            // Suppress if we already had this as request_received or further
            // (covers the case where the poll merged before the live snapshot).
            const alreadySeen =
              existing &&
              (existing.status === "request_received" ||
                existing.status === "connected" ||
                existing.blocked);
            if (!alreadySeen) {
              notifiedKeysRef.current.add(dedupeKey);
              void presentRevealRequestNotification({
                fromUid: change.peerUid,
                fromName: existing?.realName,
              });
            }
          } else if (
            change.direction === "outbound" &&
            change.status === "accepted"
          ) {
            const existing = allEncountersRef.current.find(
              (e: Encounter) => e.id === change.peerUid,
            );
            if (existing && existing.status !== "connected") {
              notifiedKeysRef.current.add(dedupeKey);
              void presentRevealAcceptedNotification({
                fromUid: change.peerUid,
                fromName: existing.realName,
              });
            }
          }
        }
        for (const change of changes) {
          if (change.direction !== "outbound") continue;
          if (change.status !== "accepted") continue;
          setAllEncounters((prev) => {
            const existing = prev.find((e) => e.id === change.peerUid);
            if (!existing) return prev;
            if (existing.status === "connected" || existing.blocked) {
              return prev;
            }
            // Intentionally do NOT bump the outbound watermark here.
            // The follow-up REST poll still needs to run its profile
            // enrichment branch (which copies the recipient's fresh
            // photo / displayName / bio / socials into the encounter).
            // The mirror doc only carries status, not profile fields,
            // so we let the poll do that part. The poll's accepted-
            // outbox branch is idempotent w.r.t. status="connected".
            const next: Encounter = {
              ...existing,
              status: "connected",
            };
            delete (next as { requestSentAt?: number }).requestSentAt;
            delete (next as { revealMessage?: string }).revealMessage;
            const updated = prev.map((e) =>
              e.id === existing.id ? next : e,
            );
            saveEncounters(updated).catch(() => {});
            return updated;
          });
        }
        triggerRevealPollRef.current?.();
      });
      if (cancelled && unsubscribe) {
        unsubscribe();
        unsubscribe = null;
      }
    })();
    return () => {
      cancelled = true;
      if (unsubscribe) unsubscribe();
    };
  }, [authedUid]);

  // Firestore real-time subscription for the user's `removals`
  // subcollection. When the OTHER party removes a connection, the
  // api-server writes a doc here; we use it as a one-shot signal to
  // drop the matching encounter from the local list so both devices
  // stay in sync. Initial snapshot is processed too — that way a
  // removal that happened while we were offline is applied on launch.
  // Removals we already processed are tracked in a ref so re-arriving
  // snapshots don't churn the list.
  const processedRemovalsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!authedUid || !api.isConfigured()) {
      processedRemovalsRef.current = new Set();
      return;
    }
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;
    void (async () => {
      unsubscribe = await subscribeToRemovals(authedUid, (removals) => {
        if (cancelled) return;
        const fresh = removals.filter(
          (r) => !processedRemovalsRef.current.has(r.peerUid),
        );
        if (fresh.length === 0) return;
        const peerUids = new Set(fresh.map((r) => r.peerUid));
        for (const r of fresh) processedRemovalsRef.current.add(r.peerUid);
        setAllEncounters((prev) => {
          const next = prev.filter((e) => !peerUids.has(e.id));
          if (next.length === prev.length) return prev;
          saveEncounters(next).catch(() => {});
          return next;
        });
      });
      if (cancelled && unsubscribe) {
        unsubscribe();
        unsubscribe = null;
      }
    })();
    return () => {
      cancelled = true;
      if (unsubscribe) unsubscribe();
    };
  }, [authedUid]);

  const sendRevealRequest = useCallback(
    async (recipientUid: string, message?: string) => {
      if (!authedUid) throw new Error("Not signed in");
      if (!api.isConfigured()) throw new Error("API not configured");
      const trimmed = message?.trim();
      // Reveal-request creation is server-only (Firestore rules deny client
      // creates). Use the authenticated API first, then local state. If the
      // request fails, throw so the UI reports it instead of showing a
      // fake "waiting" spinner or relying on a Firestore fallback.
      const created = await api.sendReveal(
        { uid: authedUid },
        {
          recipientUid,
          message: trimmed && trimmed.length > 0 ? trimmed : null,
        },
      );
      // Bump the outbound watermark BEFORE the local update so any
      // in-flight poll that started before this send and lands later
      // can't downgrade us based on stale server state.
      const ts = Date.parse(created.updatedAt);
      if (Number.isFinite(ts)) bumpOutboundWatermark(recipientUid, ts);
      await updateEncounterStatus(recipientUid, "request_sent", {
        revealMessage: trimmed && trimmed.length > 0 ? trimmed : undefined,
      });
    },
    [authedUid, updateEncounterStatus, bumpOutboundWatermark],
  );

  const acceptRevealRequest = useCallback(
    async (senderUid: string) => {
      if (!authedUid) throw new Error("Not signed in");
      // Stamp the inbound watermark NOW (before async work) so the 5 s
      // REST poll cannot revert the encounter back to "request_received"
      // during the window between local update and the server confirming
      // the accept. The inbound poll skips any server entry whose
      // updatedAt <= watermark, and the existing request's updatedAt is
      // always older than Date.now() at the moment the user taps.
      revealWatermarks.current.inbound.set(senderUid, Date.now());
      // Fire the Firestore write in the background — do NOT await it.
      // On Android, batch.commit() can hang indefinitely when Play Integrity
      // (App Check) is slow to initialize or fails to obtain a token,
      // which would block updateEncounterStatus and leave the UI stuck in
      // the "accepting" loading state forever. The Firestore write is a
      // real-time signal for the sender's device only; it is best-effort
      // and the REST api.acceptReveal call below is the authoritative path.
      void writeRevealResponse(authedUid, senderUid, "accepted");
      await updateEncounterStatus(senderUid, "connected");
      // Also update Postgres via api-server (fire-and-forget) so the 5 s
      // REST poll safety net sees "accepted" immediately instead of waiting
      // for the Cloud Function to mirror it. Critical for the sender's
      // transition: if the Cloud Function is delayed or the Firestore
      // subscription missed the change (e.g. sender opened the app after
      // accepting already happened), the REST poll is the only fallback.
      if (api.isConfigured()) {
        api.acceptReveal({ uid: authedUid }, senderUid).catch(() => {});
      }
    },
    [authedUid, updateEncounterStatus],
  );

  const declineRevealRequest = useCallback(
    async (senderUid: string) => {
      if (!authedUid) throw new Error("Not signed in");
      // Stamp the inbound watermark NOW so the 5 s REST poll cannot
      // flip the encounter back to "request_received" during the window
      // between the local state update and the server (Postgres) being
      // told about the decline. Without this stamp the poll sees the
      // request still "pending" in Postgres (the Firestore write may not
      // have triggered the Cloud Function yet) and reverts the decline —
      // exactly why the card reappeared after tapping "Not Now".
      revealWatermarks.current.inbound.set(senderUid, Date.now());
      // Same as accept — fire the Firestore write in the background to avoid
      // blocking the UI on Android (Play Integrity / App Check hangs).
      void writeRevealResponse(authedUid, senderUid, "declined");
      await updateEncounterStatus(senderUid, "encounter");
      // Mirror decline to Postgres immediately via api-server so the next
      // REST poll sees "declined" (or no row) instead of "pending".
      // Previously this call was missing, which caused the encounter to
      // bounce back to "request_received" within 5 s on every decline.
      if (api.isConfigured()) {
        api.declineReveal({ uid: authedUid }, senderUid).catch(() => {});
      }
    },
    [authedUid, updateEncounterStatus],
  );

  const cancelRevealRequest = useCallback(
    async (recipientUid: string) => {
      if (!authedUid) throw new Error("Not signed in");
      if (!api.isConfigured()) throw new Error("API not configured");
      await api.cancelReveal({ uid: authedUid }, recipientUid);
      bumpOutboundWatermark(recipientUid, Date.now());
      await updateEncounterStatus(recipientUid, "encounter", {});
    },
    [authedUid, updateEncounterStatus, bumpOutboundWatermark],
  );

  // BLE identity advertising and discovery both stop while hidden.
  // Independent effect so a failure in one pipeline doesn't tear down the other.
  useEffect(() => {
    if (
      !authedUid ||
      !permissionsCompleted ||
      !api.isConfigured() ||
      visibilityReconciledUid !== authedUid ||
      profile?.isVisible !== true
    ) {
      void stopBleProximity();
      return;
    }
    let cancelled = false;
    void (async () => {
      const result = await startBleProximity({
        uid: authedUid,
        isVisible: true,
        listener: (event) => {
          void upsertProximityRef.current(event);
          // Mirror the BLE detection into Firestore via the symmetric
          // recordEncounter endpoint. BLE has no GPS fix, so we omit
          // location — the server is happy to record with location null.
          // Cooldown-gate it locally so a fast re-emit doesn't spam the
          // server (the persistent 2h cooldown is shared with the GPS
          // loop's own cooldown check, so the two pipelines never
          // double-record the same pair within the window).
          void (async () => {
            if (await isInCooldown(authedUid, event.uid)) return;
            // Stamp cooldown BEFORE the API call so a concurrent BLE
            // re-emit (or a GPS-triggered recordEncounter for the same
            // pair) can't read "not cooled" while our request is in
            // flight and double-write. See firestore/presence.ts for
            // the matching pattern.
            await markCooldown(authedUid, event.uid);
            try {
              await api.recordEncounter(
                { uid: authedUid },
                { otherUid: event.uid, location: null },
              );
            } catch (err) {
              console.warn(
                "[appcontext] BLE recordEncounter failed",
                event.uid,
                err,
              );
            }
          })();
        },
      });
      if (cancelled) {
        return;
      }
      if (!result.scanner.started) {
        console.warn(
          "[appcontext] BLE scanner not started:",
          result.scanner.reason ?? "unknown",
        );
      }
      if (!result.advertiser.started) {
        console.warn(
          "[appcontext] BLE advertiser not started:",
          result.advertiser.reason ?? "unknown",
        );
      }
    })();
    return () => {
      cancelled = true;
      void stopBleProximity();
    };
  }, [
    authedUid,
    permissionsCompleted,
    profile?.isVisible,
    visibilityReconciledUid,
  ]);

  const upsertEncounterFromQr = useCallback(
    async (data: { id: string; name: string }) => {
      const now = Date.now();
      let resolvedId = data.id;
      let next: Encounter[] = [];
      setAllEncounters((prev) => {
        const existing = prev.find((e) => e.id === data.id);
        if (existing) {
          resolvedId = existing.id;
          next = prev.map((e): Encounter => {
            if (e.id !== existing.id) return e;
            // QR scan is a "you've met IRL" signal — same semantic as a
            // BLE / GPS detection. The user must tap "Send reveal request"
            // explicitly; we never auto-fire a reveal on their behalf.
            // Preserve any existing reveal-flow progress so re-scanning a
            // peer mid-flow doesn't undo what's already been sent/accepted.
            const nextStatus: EncounterStatus =
              e.status === "connected" ||
              e.status === "request_sent" ||
              e.status === "request_received"
                ? e.status
                : "encounter";
            return {
              ...e,
              blocked: false,
              status: nextStatus,
              lastSeenAt: now,
              encounterCount: e.encounterCount + 1,
            };
          });
          return next;
        }
        // QR scan of an unknown user — fabricate a minimal encounter in the
        // neutral "encounter" status. The user lands on the lock card and
        // taps "Send reveal request" to initiate. Use an empty photoUri so
        // Avatar falls back to initials/icon instead of a random pravatar
        // face — a real face placeholder would misrepresent who the
        // scanned user is (App Store 4.1).
        const fabricated: Encounter = {
          id: data.id,
          realName: data.name || "Met user",
          photoUri: "",
          bio: "Met via QR code",
          socials: {},
          encounterCount: 1,
          firstSeenAt: now,
          lastSeenAt: now,
          lastDistanceM: 0,
          lastLocation: "Scanned in person",
          status: "encounter",
        };
        next = [fabricated, ...prev];
        return next;
      });
      await saveEncounters(next);
      return resolvedId;
    },
    [],
  );

  const encounters = useMemo(
    () => allEncounters.filter((e) => !e.blocked),
    [allEncounters],
  );
  const blockedEncounters = useMemo(
    () => allEncounters.filter((e) => e.blocked),
    [allEncounters],
  );

  const value = useMemo(
    () => ({
      ready,
      authedUid,
      revenueCatIdentity,
      accountLifecycle,
      refreshAccountLifecycle,
      profile,
      encounters,
      blockedEncounters,
      allEncounters,
      permissionsCompleted,
      preferences,
      setProfile,
      updateEncounterStatus,
      removeEncounter,
      setBlocked,
      setNote,
      setTags,
      resetAll,
      signOutAndClear,
      setPermissionsCompleted,
      upsertEncounterFromQr,
      sendRevealRequest,
      acceptRevealRequest,
      declineRevealRequest,
      cancelRevealRequest,
      sendOpeningMessage,
      updatePreferences,
      markPhotoVerified,
    }),
    [
      ready,
      authedUid,
      revenueCatIdentity,
      accountLifecycle,
      refreshAccountLifecycle,
      profile,
      encounters,
      blockedEncounters,
      allEncounters,
      permissionsCompleted,
      preferences,
      setProfile,
      updateEncounterStatus,
      removeEncounter,
      setBlocked,
      setNote,
      setTags,
      resetAll,
      signOutAndClear,
      setPermissionsCompleted,
      upsertEncounterFromQr,
      sendRevealRequest,
      acceptRevealRequest,
      declineRevealRequest,
      cancelRevealRequest,
      sendOpeningMessage,
      updatePreferences,
      markPhotoVerified,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}

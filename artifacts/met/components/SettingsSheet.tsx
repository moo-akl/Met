import { Feather } from "@expo/vector-icons";
import Constants from "expo-constants";
import * as ImagePicker from "expo-image-picker";
import * as WebBrowser from "expo-web-browser";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  DevSettings,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { ActionSheet } from "@/components/ActionSheet";
import { Avatar } from "@/components/Avatar";
import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import DatingProfileSetup from "@/components/DatingProfileSetup";
import { DatingFullProfileModal } from "@/components/DatingFullProfileModal";
import { SheetHandle } from "@/components/SheetHandle";
import { PhotoVerifier } from "@/components/PhotoVerifier";
import { TierBadge } from "@/components/TierBadge";
import { useApp } from "@/contexts/AppContext";
import { useTheme } from "@/contexts/ThemeContext";
import { api, type DatingBlockSummary } from "@/lib/api/client";
import {
  type DatingCandidate,
  deleteDatingProfile,
  deleteDatingProfilePhoto,
  saveDatingProfile,
  submitAppFeedback,
  uploadDatingProfilePhoto,
  useGetDatingProfile,
} from "@workspace/api-client-react";
import { refreshDatingQueries } from "@/lib/datingQueries";
import { useColors } from "@/hooks/useColors";
import { useVisibility } from "@/hooks/useVisibility";
import { useVenueOwner } from "@/hooks/useVenueOwner";
import { getVenueOwnerDestination } from "@/lib/venueOwnerLifecycle";
import { type AccountInfo, getCurrentUserAccount } from "@/lib/auth";
import {
  type LangCode,
  setLanguage,
  SUPPORTED_LANGUAGES,
  useT,
} from "@/lib/i18n";
import { useReferrals } from "@/lib/referrals";
import {
  REVENUECAT_PLUS_ENTITLEMENT,
  REVENUECAT_PRO_ENTITLEMENT,
  useSubscription,
} from "@/lib/revenuecat";
import {
  type AutoCleanupDays,
  type DiscoveryRange,
} from "@/lib/storage";

type Props = {
  visible: boolean;
  onClose: () => void;
  openDatingProfileOnOpen?: boolean;
};

type SheetView =
  | "menu"
  | "blocked"
  | "notifications"
  | "about"
  | "language"
  | "feedback"
  | "privacy"
  | "terms"
  | "datingPreferences"
  | "datingPreview";

type SettingsSectionId = "discovery" | "preferences" | "dating" | "account";

type AppFeedbackCategory = "general" | "safety" | "child_safety";

// External "About Met" links. Leave empty to hide the row entirely so we
// don't ship a broken link. Fill RATE_URL_* in once you have the real
// App Store / Play Store listings.
const RATE_URL_IOS = "";
const RATE_URL_ANDROID = "";

const PRIVACY_POLICY = `Privacy Policy for Met: Plans, Hangouts & Events
Last Updated: December 7, 2026

This policy explains what information Met uses, why it is used, when it may be shared with service providers, and how long it is kept.

1. Information We Collect
Account and profile information: Email or sign-in identifier, name, bio, photo, social links, interests, and other profile details you choose to provide.

Location and proximity: When you grant foreground location permission and enable nearby visibility, the app sends your current location to Met’s API for GPS-based matching. The API updates one latest presence point rather than building a route history; nearby matching ignores it after 15 minutes without an update, and turning visibility off clears it. GPS matching runs while the app is active; Bluetooth discovery may continue in the background on supported devices. Met does not build a continuous GPS route history.

Venue check-ins: Location-based check-in records include the venue and time and may include the coordinates supplied when the check-in is recorded. These are discrete visit records used for verification, venue features, and rewards—not continuous GPS tracking. Approved venue owners and managers may see the profile details shown in venue guest lists and visit counts or times, but not visitors’ raw GPS coordinates.

Encounters and connections: Encounter records are linked internally to the accounts involved and include timing and encounter metadata. They are separate from the live presence point and are not a continuous route history. Profile details and social links are governed by visibility and mutual-reveal controls.

Networks, Plans, Hangouts, Events, and other content: Network name, description, category, membership, optional neighborhood location and radius; event titles, descriptions, dates, locations, invitations, RSVPs, join requests, attendance, conversations, photos, voice messages, reviews, ratings, and venue Guestbook notes or photos. Content may be visible to the audience for the feature where you post it.

2. Use of Background Location & Bluetooth (Core Disclosure)
Met's primary purpose is to help you discover people you have physically crossed paths with. Met uses location to detect nearby encounters, including when the app is closed or not in use. When you create an event, your device may use location locally to sort place suggestions by distance. Photon by Komoot receives the text you enter for place search, not your device coordinates. If Photon returns no results, you can choose a device address search; that sends the search text to your phone's built-in geocoder.

2. How Location Is Used

Met requests foreground location access for GPS-based proximity and location-based venue check-ins. Bluetooth discovery may operate in the background on supported devices when visibility is on and the required permissions are granted. On iOS and Android, event-location searches first send the search text to your phone’s built-in geocoder; if it has no usable matches, Photon by Komoot receives the same search text as a fallback. Web searches use Photon directly. These place searches do not send your device coordinates. Some venue lookup and check-in flows send coordinates to Google Places.

Met does not build a continuous GPS route history. A current presence point may remain in Met’s service database after updates stop, but nearby matching ignores it after 15 minutes without an update. Turning visibility off clears the current presence point. Venue check-ins are separate records and may include the venue, time, and coordinates supplied when the check-in is recorded.

3. How We Use Your Information
Providing nearby discovery, encounters, and mutual reveals.

Creating, joining, and managing Networks, Plans, Hangouts, Events, venue check-ins, Guestbook entries, rewards, reviews, and chats.

Operating subscriptions, notifications, support, reporting, and safety features.

4. Data Sharing & Third-Party Services
Met does not sell your personal data, show ads, or track you across other apps and websites. Service providers that help operate Met may process:

Replit: Hosting Met’s API and related service infrastructure.

Firebase and Google: Authentication, database, media storage, and push notifications. Google Cloud Vision checks profile photos for safety and face requirements. Google Places may receive coordinates for some venue lookups and check-in flows.

Apple or Android geocoder: Receives event-location search text first on iOS and Android and returns address suggestions; it does not receive device coordinates. If it has no usable matches, Photon by Komoot receives the same search text as a fallback. Web event-location searches use Photon directly.

OpenStreetMap Nominatim: May receive coordinates when you resolve or create a neighborhood network, to return the corresponding neighborhood name.

Rate-limiting service: Met may use Redis or an equivalent service to hold temporary request counters keyed by IP address or account identifier. These counters expire at the configured rate-limit window.

Expo: Routes notifications for devices using Expo push tokens. Firebase, Apple, and Google may also provide push delivery.

RevenueCat, Apple, and Google: Subscription status and identifiers are processed by RevenueCat; Apple and Google process sign-in and store purchases when you use those services.

Configured email providers, including Gmail or SMTP, may deliver account notices and venue-related messages.

Photon by Komoot: Receives text entered for event-location searches.

Phone's built-in geocoder: Receives search text only when you choose device address search.

5. Data Retention & Account Deletion
We keep account and activity data while your account is active. Event photos are scheduled for removal 12 hours after an event ends; Plan chat photos and voice messages are scheduled for removal after 12 hours. Guestbook entries do not automatically expire, but can be removed through account deletion or moderation.

When you request account deletion in Settings, your account is hidden and its data is kept for 30 days so you can restore it by signing in with the same account. After 30 days, Met deletes account-linked data and user content. A Network record you created is not automatically deleted with your account; its name, description, location, and an internal creator reference may remain after your membership is removed. If you manage a venue, the deletion flow lets you choose whether its venue profile is kept or deleted; a venue profile you choose to keep remains separate from your personal account. Deleting your Met account does not cancel an Apple App Store or Google Play subscription.

6. Your Choices
You can update profile details, turn nearby visibility off, withdraw location permission in your device settings, and request account deletion in the app. You can request access to your information by emailing metapp.contact@gmail.com.

7. Children
Met is for people who are at least 18 years old. Do not create an account if you are under 18. If you believe an under-18 person has an account, contact us so we can take appropriate action.

8. Security and International Transfers
Met and its service providers use safeguards to protect information in transit and at rest. Providers may process data in countries other than your own. The laws and protections that apply to those transfers depend on your location and the relevant provider. No system can guarantee absolute security.

7. Feedback and Safety Reports
If you send feedback or a safety report from the app, we collect its category and message together with your account identifier so our team can review it and respond. Do not submit or forward sexual images or videos of minors.

8. Contact Us
For questions regarding this policy or your data, contact us at: metapp.contact@gmail.com`;

const TERMS_AND_CONDITIONS = `Terms & Conditions for Met: Plans, Hangouts & Events
Last Updated: December 7, 2026

1. Introduction & Acceptance
These Terms govern your access to and use of the Met: Plans, Hangouts & Events mobile application ("the App"). By using the App, you agree to these Terms. If you do not agree, do not use the App.

2. Eligibility
Age: You must be at least 18 years old to use Met. By using the App, you represent and warrant that you meet this age requirement.

Account information: Keep the information you provide accurate and secure. Met may ask you to verify that your profile photo meets the App’s requirements.

3. The Service
Met helps people discover nearby users and venues, record encounters and check-ins, and create or join Networks, Plans, Hangouts, and Events. Some features use foreground location access. Bluetooth discovery may continue in the background on supported devices when visibility is on and required permissions are granted. Met does not provide a continuous GPS route history.

Your profile visibility, mutual-reveal choices, event audience settings, and venue features control which profile details or content other users can see. Met’s normal screens do not display your raw current GPS coordinates to other users. Location-based venue check-ins create separate visit records that may include the coordinates supplied when the check-in is recorded.

4. User Content
You retain ownership of content you submit, including profile details, social links, event descriptions and photos, messages, reviews, and venue Guestbook notes and photos. You give Met permission to store, process, and display that content as needed to operate the features you choose and to the audiences those features allow. Do not post content you do not have the right to share.

5. Subscriptions
Met Plus and Met Pro subscriptions may be offered monthly or yearly. Prices and terms are shown in the App before purchase. Subscriptions purchased through Apple or Google are billed by that store and renew automatically unless canceled through your store account under the store’s cancellation rules. Manage cancellations and request refunds through the store that processed the purchase. Deleting your Met account does not cancel a store subscription.

6. User Conduct & Safety
You agree NOT to use Met for:

Stalking, harassing, or intimidating any individual.

Impersonating others or creating "bot" accounts.

Scraping data or reverse-engineering the App's radar technology.

Child sexual abuse and exploitation (CSAE), including grooming, sexual extortion, trafficking, solicitation, or creating, requesting, possessing, or sharing child sexual abuse material (CSAM), are strictly prohibited.

Real-World Safety: You are solely responsible for your interactions with other users. Met facilitates digital discovery but does not vet the physical safety of every user. Always meet in public, well-lit places.

7. Objectionable Content & Reporting
Met has a Zero-Tolerance Policy for objectionable content or abusive users.

Reporting: Users can report any profile for inappropriate behavior.

Child safety reports can be sent in-app from Settings → About Met → Send feedback. Do not attach or forward sexual images or videos of minors. Met reviews and takes action on reports within 24 hours, and may remove content or suspend accounts for safety violations.

8. Account Deletion
You can request deletion in the App. Your account is hidden while deletion is pending and can be restored by signing in with the same account within 30 days. After that recovery period, Met deletes account-linked data and user content. A Network record you created is not automatically deleted with your account; its name, description, and location may remain after your membership is removed. If you manage a venue, the deletion flow lets you choose whether its venue profile is kept or deleted. Deleting your Met account does not cancel a store subscription.

9. Limitation of Liability
TO THE MAXIMUM EXTENT PERMITTED BY LAW, MET SHALL NOT BE LIABLE FOR ANY DAMAGES RESULTING FROM:

Physical or emotional harm arising from real-world meetings between users.

Any technical failure of nearby discovery to accurately detect proximity.

10. Account Termination
We reserve the right to suspend or delete your account at our sole discretion, without notice, if we believe you have violated these Terms or pose a safety risk to the community.

11. Changes to These Terms
We may update these Terms as the App changes or as required. We will post revised Terms with an updated date and provide in-app notice of material changes where appropriate. Continued use after the effective date means you accept the revised Terms, to the extent permitted by law.

12. Contact Us
For support or to report a violation, contact: metapp.contact@gmail.com`;

function cleanupLabel(t: (k: string) => string, days: AutoCleanupDays): string {
  switch (days) {
    case 0:
      return t("settings.cleanupOff");
    case 30:
      return t("settings.cleanupAfter30");
    case 60:
      return t("settings.cleanupAfter60");
    case 90:
      return t("settings.cleanupAfter90");
    default:
      return String(days);
  }
}

function rangeLabel(t: (k: string) => string, r: DiscoveryRange): string {
  switch (r) {
    case "room":
      return t("settings.rangeRoom");
    case "nearby":
      return t("settings.rangeNearby");
    case "venue":
      return t("settings.rangeVenue");
    default:
      return String(r);
  }
}

function formatVerifiedDate(
  ts: number,
  lang: string,
  recentlyLabel: string,
): string {
  try {
    return new Date(ts).toLocaleDateString(lang, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return recentlyLabel;
  }
}

function formatSubscriptionDate(
  value: string | null | undefined,
  lang: string,
): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  try {
    return date.toLocaleDateString(lang, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return null;
  }
}

export function SettingsSheet({
  visible,
  onClose,
  openDatingProfileOnOpen = false,
}: Props) {
  const colors = useColors();
  const { theme, toggleTheme, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const webBot = Platform.OS === "web" ? 34 : 0;
  const { t, lang } = useT();
  const {
    profile,
    setProfile,
    authedUid,
    blockedEncounters,
    setBlocked,
    resetAll,
    signOutAndClear,
    preferences,
    updatePreferences,
    markPhotoVerified,
  } = useApp();
  const datingProfileQuery = useGetDatingProfile({
    query: { enabled: visible },
  });
  const datingTrustQuery = useQuery({
    queryKey: ["dating-self-trust-score", authedUid],
    queryFn: () =>
      api.getUserStats({ uid: authedUid ?? "" }, authedUid ?? ""),
    enabled: visible && !!authedUid && datingProfileQuery.data?.hasProfile === true,
    staleTime: 5 * 60 * 1000,
  });
  const [datingPreviewCandidate, setDatingPreviewCandidate] =
    useState<DatingCandidate | null>(null);
  const [leavingDating, setLeavingDating] = useState(false);
  const [savingDatingPreferences, setSavingDatingPreferences] = useState(false);
  const [isDatingPhotoBusy, setIsDatingPhotoBusy] = useState(false);

  // Keep notification toggles on the shared preference path. AppContext syncs
  // the hydrated values to the server so existing opt-outs apply to pushes.
  const updateNotifPrefs = (
    partial: Partial<
      Pick<
        typeof preferences,
        | "notifyNewEncounters"
        | "notifyWeeklyRecap"
        | "notifyRecurringMeets"
        | "notifyConnectionRequests"
        | "notifyChat"
        | "notifyEventUpdates"
        | "notifyCrownDefense"
        | "notifyRewardUpdates"
        | "notifyDatingActivity"
      >
    >,
  ) => {
    updatePreferences(partial);
  };
  const { tier, promoPlusActive, customerInfo } = useSubscription();
  const referrals = useReferrals();
  const router = useRouter();
  const {
    profile: venueOwnerProfile,
    isLoading: venueOwnerLoading,
    error: venueOwnerError,
  } = useVenueOwner();
  // App Store Review Guideline 5.1.2(i): the visibility toggle MUST go
  // through the shared `useVisibility` hook so the first-time consent
  // dialog fires for every hidden→visible transition (header pill AND
  // settings switch alike). Reading isVisible from the hook also keeps
  // the default in sync with the AppContext default of `false`.
  const { isVisible, toggle: toggleVisibility } = useVisibility();
  const [rtlNotice, setRtlNotice] = useState(false);
  // The language the user has tapped but not yet confirmed.
  const [pendingLang, setPendingLang] = useState<LangCode | null>(null);

  const onPickLanguage = (code: LangCode) => {
    if (pendingLang || code === lang) return;
    setPendingLang(code);
  };

  const cancelPendingLang = () => {
    setPendingLang(null);
  };

  const confirmPendingLang = async () => {
    const code = pendingLang;
    if (!code) return;
    setPendingLang(null);
    let rtlChanged = false;
    try {
      ({ rtlChanged } = await setLanguage(code));
    } catch {
      setPendingLang(code);
      return;
    }
    if (rtlChanged && Platform.OS !== "web") {
      setRtlNotice(true);
      if (__DEV__) {
        try {
          DevSettings.reload();
          return;
        } catch {}
      }
      return;
    }
    setView("menu");
  };

  const [view, setView] = useState<SheetView>("menu");
  const [expandedSettingsSection, setExpandedSettingsSection] =
    useState<SettingsSectionId | null>(null);
  const [expandedDatingTrustInfo, setExpandedDatingTrustInfo] = useState(false);
  const [datingBlocks, setDatingBlocks] = useState<DatingBlockSummary[]>([]);
  const [datingBlocksLoading, setDatingBlocksLoading] = useState(false);
  const [datingBlocksError, setDatingBlocksError] = useState(false);
  const [unblockingDatingUid, setUnblockingDatingUid] = useState<string | null>(
    null,
  );
  const [feedbackCategory, setFeedbackCategory] =
    useState<AppFeedbackCategory>("general");
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const [sendingFeedback, setSendingFeedback] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // null = not yet asked, true = keep venue profile, false = delete venue profile too
  const [keepVenueProfile, setKeepVenueProfile] = useState<boolean | null>(null);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [reverifying, setReverifying] = useState(false);
  const [signOutConfirm, setSignOutConfirm] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  // Signed-in account snapshot for the "Signed in as ..." row. Refreshed
  // every time the sheet opens — cheap (one Firebase getter) and ensures
  // the email shown matches the actual session even if it changed in a
  // background flow (token refresh, provider re-link, etc.).
  const [accountInfo, setAccountInfo] = useState<AccountInfo | null>(null);

  useEffect(() => {
    if (!visible) {
      setView("menu");
      setExpandedSettingsSection(null);
      return;
    }
    if (openDatingProfileOnOpen) {
      setView("datingPreferences");
    }
  }, [visible, openDatingProfileOnOpen]);

  const loadDatingBlocks = useCallback(
    async (signal?: AbortSignal) => {
      if (!authedUid || !api.isConfigured()) {
        setDatingBlocks([]);
        setDatingBlocksError(true);
        setDatingBlocksLoading(false);
        return;
      }
      setDatingBlocksLoading(true);
      setDatingBlocksError(false);
      try {
        const response = await api.getDatingBlocks({ uid: authedUid, signal });
        if (!signal?.aborted) setDatingBlocks(response.blocks);
      } catch {
        if (!signal?.aborted) setDatingBlocksError(true);
      } finally {
        if (!signal?.aborted) setDatingBlocksLoading(false);
      }
    },
    [authedUid],
  );

  useEffect(() => {
    if (!visible || view !== "blocked") return;
    const controller = new AbortController();
    void loadDatingBlocks(controller.signal);
    return () => controller.abort();
  }, [visible, view, loadDatingBlocks]);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    void getCurrentUserAccount().then((info) => {
      if (!cancelled) setAccountInfo(info);
    });
    return () => {
      cancelled = true;
    };
  }, [visible]);

  const requestLeaveDating = () => {
    if (leavingDating) return;
    Alert.alert(
      t("settings.leaveDating"),
      t("settings.leaveDatingConfirmBody"),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("settings.leaveDatingConfirmAction"),
          style: "destructive",
          onPress: () => {
            void (async () => {
              setLeavingDating(true);
              try {
                await deleteDatingProfile();
                await refreshDatingQueries(queryClient, { profile: true });
                setView("menu");
                Alert.alert(t("settings.datingProfileRemoved"));
              } catch {
                Alert.alert(t("settings.datingProfileRemoveFailed"));
              } finally {
                setLeavingDating(false);
              }
            })();
          },
        },
      ],
    );
  };

  const saveDatingProfileFromSettings = async (
    input: Parameters<typeof saveDatingProfile>[0],
  ) => {
    if (savingDatingPreferences) return;
    setSavingDatingPreferences(true);
    try {
      await saveDatingProfile(input);
      await refreshDatingQueries(queryClient, { profile: true });
      setView("menu");
      Alert.alert(t("common.saved"));
    } catch {
      Alert.alert(t("common.error"), t("common.tryAgain"));
    } finally {
      setSavingDatingPreferences(false);
    }
  };

  const addDatingPhotoFromSettings = async () => {
    if (isDatingPhotoBusy) return;
    setIsDatingPhotoBusy(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [4, 5],
        quality: 0.82,
        base64: true,
      });
      if (result.canceled) return;
      const base64 = result.assets[0]?.base64;
      if (!base64) {
        Alert.alert(t("common.error"), t("dating.photoUploadFailed"));
        return;
      }
      await uploadDatingProfilePhoto({ base64 });
      await refreshDatingQueries(queryClient, { profile: true });
    } catch {
      Alert.alert(t("common.error"), t("dating.photoUploadFailed"));
    } finally {
      setIsDatingPhotoBusy(false);
    }
  };

  const removeDatingPhotoFromSettings = async (photoId: string) => {
    if (isDatingPhotoBusy) return;
    setIsDatingPhotoBusy(true);
    try {
      await deleteDatingProfilePhoto(photoId);
      await refreshDatingQueries(queryClient, { profile: true });
    } catch {
      Alert.alert(t("common.error"), t("dating.photoRemoveFailed"));
    } finally {
      setIsDatingPhotoBusy(false);
    }
  };

  // Map the provider tag to its localized display label. Brand names
  // (Apple, Google) stay verbatim across all languages.
  const providerLabel = (() => {
    if (!accountInfo) return null;
    switch (accountInfo.provider) {
      case "apple":
        return t("settings.providerApple");
      case "google":
        return t("settings.providerGoogle");
      case "password":
        return t("settings.providerEmail");
      default:
        return null;
    }
  })();
  const [rangeMenuOpen, setRangeMenuOpen] = useState(false);
  const [cleanupMenuOpen, setCleanupMenuOpen] = useState(false);

  const close = () => {
    setView("menu");
    setDatingPreviewCandidate(null);
    setExpandedDatingTrustInfo(false);
    setConfirmDelete(false);
    setDeletingAccount(false);
    setReverifying(false);
    setSignOutConfirm(false);
    setSigningOut(false);
    setRangeMenuOpen(false);
    setCleanupMenuOpen(false);
    setRtlNotice(false);
    setPendingLang(null);
    onClose();
  };

  const openDatingPreview = () => {
    const datingProfile = datingProfileQuery.data;
    if (
      !authedUid ||
      !profile ||
      !datingProfile?.hasProfile ||
      typeof datingProfile.age !== "number"
    ) {
      return;
    }

    const photoUrls = [...(datingProfile.photos ?? [])]
      .sort((left, right) => left.position - right.position)
      .map((photo) => photo.photoUrl)
      .filter(Boolean);

    setDatingPreviewCandidate({
      uid: authedUid,
      displayName: profile.name,
      age: datingProfile.age,
      photoUrl: photoUrls[0] ?? null,
      photoUrls,
      bio: profile.bio || null,
      prompts: datingProfile.prompts ?? [],
      interests: profile.interests ?? [],
      approximateDistanceKm: 0,
      isSpotlight: false,
    });
    setView("datingPreview");
  };

  const appVersion =
    (Constants.expoConfig?.version as string | undefined) ?? "1.0.0";

  const activePlanEntitlement =
    tier === "pro"
      ? customerInfo?.entitlements.active?.[REVENUECAT_PRO_ENTITLEMENT]
      : tier === "plus"
        ? customerInfo?.entitlements.active?.[REVENUECAT_PLUS_ENTITLEMENT]
        : undefined;
  const subscriptionDate = formatSubscriptionDate(
    activePlanEntitlement?.expirationDate,
    lang,
  );
  const subscriptionBillingLabel = activePlanEntitlement
    ? activePlanEntitlement.willRenew
      ? subscriptionDate
        ? t("settings.subscriptionRenewsOn", { date: subscriptionDate })
        : t("settings.subscriptionDateUnavailable")
      : activePlanEntitlement.unsubscribeDetectedAt
        ? subscriptionDate
          ? t("settings.subscriptionCanceledUntil", { date: subscriptionDate })
          : t("settings.subscriptionCanceled")
        : subscriptionDate
          ? t("settings.subscriptionAccessEnds", { date: subscriptionDate })
          : t("settings.subscriptionDateUnavailable")
    : null;

  const openLink = (url: string) => {
    WebBrowser.openBrowserAsync(url).catch(() => {});
  };
  const openVenueManager = () => {
    router.push("/venue-owner/dashboard");
  };

  const requestDatingUnblock = (block: DatingBlockSummary) => {
    Alert.alert(
      t("settings.datingUnblockConfirmTitle"),
      t("settings.datingUnblockConfirmBody", { name: block.displayName }),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("settings.unblock"),
          style: "destructive",
          onPress: async () => {
            if (!authedUid || unblockingDatingUid) return;
            setUnblockingDatingUid(block.uid);
            try {
              await api.removeDatingBlock({ uid: authedUid }, block.uid);
              setDatingBlocks((current) =>
                current.filter((item) => item.uid !== block.uid),
              );
            } catch {
              Alert.alert(t("common.error"), t("common.tryAgain"));
            } finally {
              setUnblockingDatingUid(null);
            }
          },
        },
      ],
    );
  };

  const sendFeedback = async () => {
    const message = feedbackMessage.trim();
    if (sendingFeedback) return;
    if (message.length < 10) {
      Alert.alert(t("settings.feedbackErrorTitle"), t("settings.feedbackTooShort"));
      return;
    }
    if (message.length > 4000 || !authedUid) {
      Alert.alert(t("settings.feedbackErrorTitle"), t("settings.feedbackErrorBody"));
      return;
    }

    setSendingFeedback(true);
    try {
      await submitAppFeedback({ category: feedbackCategory, message });
      setFeedbackMessage("");
      setFeedbackCategory("general");
      Alert.alert(
        t("settings.feedbackSentTitle"),
        t("settings.feedbackSentBody"),
      );
    } catch (err) {
      console.warn("[feedback] submission failed", err);
      Alert.alert(
        t("settings.feedbackErrorTitle"),
        t("settings.feedbackErrorBody"),
      );
    } finally {
      setSendingFeedback(false);
    }
  };

  const headerTitle = (() => {
    switch (view) {
      case "menu":
        return t("settings.title");
      case "blocked":
        return t("settings.blockedTitle");
      case "notifications":
        return t("settings.notificationsTitle");
      case "about":
        return t("settings.aboutTitle");
      case "language":
        return t("language.title");
      case "feedback":
        return t("settings.aboutFeedback");
      case "privacy":
        return t("settings.aboutPrivacy");
      case "terms":
        return t("settings.aboutTerms");
      case "datingPreferences":
        return t("dating.profileAndPreferences");
      case "datingPreview":
        return t("dating.previewProfile");
    }
  })();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (view === "datingPreferences" || view === "datingPreview") {
          setView("menu");
          setDatingPreviewCandidate(null);
          return;
        }
        close();
      }}
    >
      <View style={styles.backdrop}>
        {view !== "datingPreferences" && view !== "datingPreview" ? (
          <Pressable style={{ flex: 1 }} onPress={close} />
        ) : null}
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.card,
              paddingBottom: insets.bottom + webBot + 20,
            },
            (view === "datingPreferences" || view === "datingPreview") &&
              styles.datingPreferencesSheet,
          ]}
        >
          {view !== "datingPreferences" && view !== "datingPreview" ? (
            <SheetHandle />
          ) : null}

          {view !== "datingPreferences" && view !== "datingPreview" ? (
            <View style={styles.headerRow}>
              {view !== "menu" ? (
                <Pressable onPress={() => setView("menu")} hitSlop={12}>
                  <Feather name="chevron-left" size={24} color={colors.foreground} />
                </Pressable>
              ) : (
                <View style={{ width: 24 }} />
              )}
              <Text style={[styles.title, { color: colors.foreground }]}>
                {headerTitle}
              </Text>
              <Pressable onPress={close} hitSlop={12}>
                <Feather name="x" size={24} color={colors.foreground} />
              </Pressable>
            </View>
          ) : null}

          {view === "datingPreview" && datingPreviewCandidate ? (
            <DatingFullProfileModal
              candidate={datingPreviewCandidate}
              trustScore={datingTrustQuery.data?.trustScore ?? 100}
              reviewCount={datingTrustQuery.data?.reviewCount ?? 0}
              t={t}
              topInset={insets.top}
              bottomInset={insets.bottom}
              disabled={false}
              previewMode
              embedded
              onClose={() => {
                setDatingPreviewCandidate(null);
                setView("menu");
              }}
            />
          ) : view === "datingPreferences" ? (
            datingProfileQuery.isLoading ? (
              <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
                <ActivityIndicator color={colors.primary} />
              </View>
            ) : datingProfileQuery.data ? (
              <DatingProfileSetup
                initialProfile={datingProfileQuery.data}
                photos={datingProfileQuery.data.photos ?? []}
                photoLimit={
                  datingProfileQuery.data.photoLimit === undefined
                    ? 3
                    : datingProfileQuery.data.photoLimit
                }
                isSubmitting={savingDatingPreferences}
                isPhotoBusy={isDatingPhotoBusy}
                onSubmit={saveDatingProfileFromSettings}
                onAddPhoto={addDatingPhotoFromSettings}
                onRemovePhoto={removeDatingPhotoFromSettings}
                onCancel={() => setView("menu")}
                profileInfo={profile}
                onEditProfile={() => {
                  close();
                  setTimeout(() => router.push("/(tabs)/profile" as never), 50);
                }}
                profileEditing={datingProfileQuery.data.hasProfile}
              />
            ) : (
              <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 12 }}>
                <Text style={{ color: colors.mutedForeground, textAlign: "center" }}>
                  {t("dating.loadError")}
                </Text>
                <Pressable
                  onPress={() => void datingProfileQuery.refetch()}
                  style={[styles.secondaryButton, { borderColor: colors.border }]}
                >
                  <Text style={[styles.secondaryButtonText, { color: colors.foreground }]}>
                    {t("common.retry")}
                  </Text>
                </Pressable>
              </View>
            )
          ) : view === "menu" ? (
            <ScrollView
              style={{ maxHeight: 540 }}
              contentContainerStyle={{ gap: 10 }}
              showsVerticalScrollIndicator={false}
            >
              <Pressable
                onPress={() => {
                  close();
                  setTimeout(() => router.push("/paywall"), 50);
                }}
                style={({ pressed }) => [
                  styles.plusRow,
                  {
                    borderColor: colors.primary,
                    backgroundColor: tier === "pro" ? colors.secondary : colors.primary,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <View style={styles.plusIcon}>
                  <Feather
                    name={tier === "pro" ? "star" : "zap"}
                    size={18}
                    color="#FFFFFF"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Text style={styles.plusTitle}>
                      {tier === "pro"
                        ? t("settings.planProActive")
                        : tier === "plus"
                          ? promoPlusActive
                            ? t("settings.planPlusViaReferral")
                            : t("settings.planPlusActive")
                          : t("settings.planUpgrade")}
                    </Text>
                    {tier !== "free" ? <TierBadge tier={tier} /> : null}
                  </View>
                  <Text style={styles.plusSub}>
                    {tier === "pro"
                      ? t("settings.planProSub")
                      : tier === "plus"
                        ? t("settings.planPlusSub")
                        : t("settings.planUpgradeSub")}
                  </Text>
                  {subscriptionBillingLabel ? (
                    <Text
                      testID="settings-subscription-billing"
                      style={styles.plusBilling}
                      numberOfLines={2}
                    >
                      {subscriptionBillingLabel}
                    </Text>
                  ) : null}
                </View>
                <Feather name="chevron-right" size={20} color="#FFFFFF" />
              </Pressable>

              <SettingsCategoryHeader
                section="discovery"
                label={t("settings.sectionDiscovery")}
                icon="compass"
                expanded={expandedSettingsSection === "discovery"}
                onPress={() =>
                  setExpandedSettingsSection((current) =>
                    current === "discovery" ? null : "discovery",
                  )
                }
                colors={colors}
              />
              {expandedSettingsSection === "discovery" ? (
                <>

              <NavRow
                icon="clock"
                testID="settings-past-meetings"
                label={t("tabs.events.pastMeetings")}
                sub={t("tabs.events.pastMeetingsEmpty")}
                onPress={() => {
                  close();
                  setTimeout(() => router.push("/past-meetings" as never), 50);
                }}
                colors={colors}
              />

              <View
                style={[
                  styles.row,
                  {
                    backgroundColor: colors.muted,
                    borderColor: colors.border,
                  },
                ]}
              >
                <View
                  style={[
                    styles.rowIcon,
                    { backgroundColor: colors.background },
                  ]}
                >
                  <Feather
                    name="radio"
                    size={18}
                    color={isVisible ? colors.primary : colors.mutedForeground}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowLabel, { color: colors.foreground }]}>
                    {t("settings.visibleOnRadar")}
                  </Text>
                  <Text
                    style={[styles.rowSub, { color: colors.mutedForeground }]}
                  >
                    {isVisible
                      ? t("settings.visibleOnRadarOn")
                      : t("settings.visibleOnRadarOff")}
                  </Text>
                </View>
                <Switch
                  value={isVisible}
                  onValueChange={() => {
                    // Delegate to the shared hook so the first-time
                    // consent dialog fires consistently. The Switch
                    // component fights us a bit because it eagerly
                    // flips its visual state — useVisibility.toggle
                    // re-syncs `profile.isVisible` either way (after
                    // user confirms or after they cancel), and the
                    // Switch is a controlled component bound to that
                    // value, so the visual state corrects itself on
                    // the next render.
                    void toggleVisibility();
                  }}
                  trackColor={{ false: "#D1D5DB", true: colors.primary }}
                  thumbColor="#FFFFFF"
                  ios_backgroundColor="#D1D5DB"
                />
              </View>

              <NavRow
                icon="target"
                label={t("settings.discoveryRange")}
                sub={rangeLabel(t, preferences.discoveryRange)}
                onPress={() => setRangeMenuOpen(true)}
                colors={colors}
              />

                </>
              ) : null}

              <SettingsCategoryHeader
                section="preferences"
                label={t("settings.sectionPreferences")}
                icon="sliders"
                expanded={expandedSettingsSection === "preferences"}
                onPress={() =>
                  setExpandedSettingsSection((current) =>
                    current === "preferences" ? null : "preferences",
                  )
                }
                colors={colors}
              />
              {expandedSettingsSection === "preferences" ? (
                <>

              <NavRow
                icon="globe"
                label={t("settings.language")}
                sub={
                  SUPPORTED_LANGUAGES.find((s) => s.code === lang)?.native ??
                  t("language.deviceDefault")
                }
                onPress={() => setView("language")}
                colors={colors}
              />

              <NavRow
                icon={theme === "dark" ? "moon" : "sun"}
                label={t("settings.appearance")}
                sub={theme === "dark" ? t("settings.themeDark") : t("settings.themeLight")}
                onPress={() => toggleTheme()}
                colors={colors}
              />

              <NavRow
                icon="bell"
                testID="settings-notifications"
                label={t("settings.notifications")}
                sub={
                  preferences.notifyWeeklyRecap ||
                  preferences.notifyNewEncounters ||
                  preferences.notifyRecurringMeets ||
                  preferences.notifyConnectionRequests ||
                  preferences.notifyChat ||
                  preferences.notifyEventUpdates ||
                  preferences.notifyCrownDefense ||
                  preferences.notifyRewardUpdates ||
                  preferences.notifyDatingActivity
                    ? t("settings.notificationsOn")
                    : t("settings.notificationsOff")
                }
                onPress={() => setView("notifications")}
                colors={colors}
              />

              <NavRow
                icon="shield"
                label={t("settings.permissions")}
                sub={t("settings.permissionsSub")}
                onPress={() => {
                  // Navigate to the in-app permissions screen so the user can
                  // see the current granted/denied state for each permission
                  // and tap "Open Settings" for any that need to be changed.
                  // The permissions screen handles the OS Settings deep-link
                  // for denied rows, and shows an X close button when
                  // permissionsCompleted is true (i.e. opened from settings).
                  close();
                  setTimeout(() => router.push("/permissions"), 50);
                }}
                colors={colors}
              />

              <NavRow
                icon="archive"
                label={t("settings.autoCleanup")}
                sub={
                  preferences.autoCleanupDays === 0
                    ? t("settings.cleanupOff")
                    : t("settings.cleanupAfterDays", {
                        days: preferences.autoCleanupDays,
                      })
                }
                onPress={() => setCleanupMenuOpen(true)}
                colors={colors}
              />

                </>
              ) : null}

              <SettingsCategoryHeader
                section="dating"
                label={t("dating.title")}
                icon="heart"
                expanded={expandedSettingsSection === "dating"}
                onPress={() =>
                  setExpandedSettingsSection((current) =>
                    current === "dating" ? null : "dating",
                  )
                }
                colors={colors}
              />
              {expandedSettingsSection === "dating" ? (
                <>
                  <NavRow
                    icon="sliders"
                    label={t("dating.profileAndPreferences")}
                    sub={
                      datingProfileQuery.data?.hasProfile
                        ? t("dating.profileAndPreferencesSubtitle")
                        : t("dating.setupTitle")
                    }
                    testID="settings-dating-preferences"
                    onPress={() => setView("datingPreferences")}
                    colors={colors}
                    accent
                  />

                  {datingProfileQuery.data?.hasProfile ? (
                    <NavRow
                      icon="eye"
                      label={t("dating.previewProfile")}
                      sub={t("dating.previewProfileSub")}
                      testID="settings-dating-preview"
                      onPress={openDatingPreview}
                      colors={colors}
                      accent
                    />
                  ) : null}

                  <NavRow
                    icon="help-circle"
                    label={t("dating.trustInfoTitle")}
                    sub={t("dating.trustInfoSub")}
                    testID="settings-dating-trust-score-info"
                    onPress={() =>
                      setExpandedDatingTrustInfo((expanded) => !expanded)
                    }
                    colors={colors}
                  />
                  {expandedDatingTrustInfo ? (
                    <View
                      testID="settings-dating-trust-score-details"
                      style={{
                        backgroundColor: colors.card,
                        borderColor: colors.border,
                        borderWidth: StyleSheet.hairlineWidth,
                        borderRadius: 16,
                        padding: 16,
                        gap: 10,
                      }}
                    >
                      <Text
                        style={{
                          color: colors.foreground,
                          fontFamily: "Inter_600SemiBold",
                          fontSize: 14,
                        }}
                      >
                        {t("dating.trustInfoSummary")}
                      </Text>
                      <View style={{ gap: 4 }}>
                        <Text
                          style={{
                            color: colors.primary,
                            fontFamily: "Inter_600SemiBold",
                            fontSize: 12,
                          }}
                        >
                          {t("dating.trustInfoCurrentTitle")}
                        </Text>
                        <Text
                          style={{
                            color: colors.foreground,
                            fontFamily: "Inter_500Medium",
                            fontSize: 13,
                          }}
                        >
                          {t("dating.trustInfoCurrent", {
                            score: datingTrustQuery.data?.trustScore ?? 100,
                            count: datingTrustQuery.data?.reviewCount ?? 0,
                          })}
                        </Text>
                        {datingTrustQuery.data?.trustScoreBreakdown ? (
                          <Text
                            style={{
                              color: colors.mutedForeground,
                              fontFamily: "Inter_400Regular",
                              fontSize: 13,
                              lineHeight: 19,
                            }}
                          >
                            {t("dating.trustInfoBreakdown", {
                              positive:
                                datingTrustQuery.data.trustScoreBreakdown.positive,
                              neutral:
                                datingTrustQuery.data.trustScoreBreakdown.neutral,
                              negative:
                                datingTrustQuery.data.trustScoreBreakdown.negative,
                            })}
                          </Text>
                        ) : null}
                        {(datingTrustQuery.data?.reviewCount ?? 0) === 0 &&
                        (datingTrustQuery.data?.trustScore ?? 100) === 100 ? (
                          <Text
                            style={{
                              color: colors.mutedForeground,
                              fontFamily: "Inter_400Regular",
                              fontSize: 13,
                              lineHeight: 19,
                            }}
                          >
                            {t("dating.trustInfoNoReviews")}
                          </Text>
                        ) : null}
                      </View>
                      <View style={{ gap: 4 }}>
                        <Text
                          style={{
                            color: colors.primary,
                            fontFamily: "Inter_600SemiBold",
                            fontSize: 12,
                          }}
                        >
                          {t("dating.trustInfoCalculationTitle")}
                        </Text>
                        <Text
                          style={{
                            color: colors.mutedForeground,
                            fontFamily: "Inter_400Regular",
                            fontSize: 13,
                            lineHeight: 19,
                          }}
                        >
                          {t("dating.trustInfoCalculation")}
                        </Text>
                      </View>
                      <View style={{ gap: 4 }}>
                        <Text
                          style={{
                            color: colors.primary,
                            fontFamily: "Inter_600SemiBold",
                            fontSize: 12,
                          }}
                        >
                          {t("dating.trustInfoImproveTitle")}
                        </Text>
                        <Text
                          style={{
                            color: colors.mutedForeground,
                            fontFamily: "Inter_400Regular",
                            fontSize: 13,
                            lineHeight: 19,
                          }}
                        >
                          {t("dating.trustInfoImprove")}
                        </Text>
                      </View>
                      <Text
                        style={{
                          color: colors.mutedForeground,
                          fontFamily: "Inter_400Regular",
                          fontSize: 13,
                          lineHeight: 19,
                        }}
                      >
                        {t("dating.trustInfoVerifiedReviews")}
                      </Text>
                    </View>
                  ) : null}

                  {datingProfileQuery.data?.hasProfile ? (
                    <NavRow
                      icon="log-out"
                      label={t("settings.leaveDating")}
                      sub={t("settings.leaveDatingSub")}
                      testID="settings-leave-dating"
                      onPress={requestLeaveDating}
                      colors={colors}
                      destructive
                    />
                  ) : null}
                </>
              ) : null}

              <SettingsCategoryHeader
                section="account"
                label={t("settings.sectionAccount")}
                icon="user"
                expanded={expandedSettingsSection === "account"}
                onPress={() =>
                  setExpandedSettingsSection((current) =>
                    current === "account" ? null : "account",
                  )
                }
                colors={colors}
              />
              {expandedSettingsSection === "account" ? (
                <>

              {accountInfo ? (
                <View
                  style={[
                    styles.row,
                    {
                      backgroundColor: colors.muted,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.rowIcon,
                      { backgroundColor: colors.background },
                    ]}
                  >
                    <Feather
                      name={
                        accountInfo.provider === "password" ? "mail" : "user"
                      }
                      size={18}
                      color={colors.foreground}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      <Text
                        style={[styles.rowLabel, { color: colors.foreground }]}
                      >
                        {t("settings.signedInAs")}
                      </Text>
                      {accountInfo.emailVerified ? (
                        <View
                          style={[
                            styles.verifiedDot,
                            { backgroundColor: colors.primary },
                          ]}
                        >
                          <Feather name="check" size={8} color="#FFFFFF" />
                        </View>
                      ) : null}
                    </View>
                    <Text
                      style={[styles.rowSub, { color: colors.mutedForeground }]}
                      numberOfLines={1}
                      ellipsizeMode="middle"
                    >
                      {accountInfo.email ?? t("settings.noEmail")}
                    </Text>
                  </View>
                  {providerLabel ? (
                    <Text
                      style={[styles.rowAction, { color: colors.mutedForeground }]}
                    >
                      {providerLabel}
                    </Text>
                  ) : null}
                </View>
              ) : null}

              <NavRow
                icon="gift"
                label={t("settings.referrals")}
                sub={
                  referrals.reward
                    ? t("settings.referralsRewardEarned")
                    : t("settings.referralsProgress", {
                        count: referrals.count,
                      })
                }
                onPress={() => {
                  close();
                  setTimeout(() => router.push("/referrals"), 50);
                }}
                colors={colors}
              />

              <NavRow
                icon="bookmark"
                label={t("settings.savedPlaces")}
                sub={t("settings.savedPlacesSubtitle")}
                testID="settings-saved-places"
                onPress={() => {
                  close();
                  setTimeout(() => router.push("/saved-places"), 50);
                }}
                colors={colors}
              />

              {!venueOwnerLoading && !venueOwnerError ? (
                <Pressable
                  testID="venue-owner-profile-switcher"
                  onPress={() => {
                    close();
                    setTimeout(() => {
                      if (venueOwnerProfile?.isApproved) {
                        openVenueManager();
                      } else {
                        router.push(getVenueOwnerDestination(venueOwnerProfile));
                      }
                    }, 50);
                  }}
                  style={({ pressed }) => [
                    styles.venueCtaCard,
                    { opacity: pressed ? 0.85 : 1 },
                  ]}
                >
                  <View style={styles.venueCtaIconWrap}>
                    <Feather name="home" size={20} color="#92400E" />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.venueCtaLabel}>
                      {venueOwnerProfile
                        ? venueOwnerProfile.isApproved
                          ? "Open Venue Manager"
                          : t("settings.venueOwnerDashboard")
                        : t("settings.registerVenue")}
                    </Text>
                    <Text style={styles.venueCtaSub} numberOfLines={2}>
                      {venueOwnerProfile
                        ? venueOwnerProfile.isApproved
                          ? t("settings.venueOwnerApproved")
                          : venueOwnerProfile.applicationStatus === "rejected" ||
                              venueOwnerProfile.applicationStatus === "changes_requested"
                            ? t("settings.venueOwnerRejected")
                            : t("settings.venueOwnerPending")
                        : t("settings.registerVenueSub")}
                    </Text>
                  </View>
                  <Feather name="chevron-right" size={20} color="#92400E" />
                </Pressable>
              ) : null}

              <Pressable
                onPress={() => {
                  if (profile?.photoUri) setReverifying(true);
                }}
                style={({ pressed }) => [
                  styles.row,
                  {
                    backgroundColor: colors.muted,
                    borderColor: colors.border,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                  <View
                    style={[
                      styles.rowIcon,
                      { backgroundColor: colors.background },
                    ]}
                  >
                    <Feather
                      name="check-circle"
                      size={18}
                      color={
                        profile?.verified ? colors.primary : colors.mutedForeground
                      }
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      <Text
                        style={[styles.rowLabel, { color: colors.foreground }]}
                      >
                        {t("settings.verifiedPhoto")}
                      </Text>
                      {profile?.verified ? (
                        <View
                          style={[
                            styles.verifiedDot,
                            { backgroundColor: colors.primary },
                          ]}
                        >
                          <Feather name="check" size={8} color="#FFFFFF" />
                        </View>
                      ) : null}
                    </View>
                    <Text
                      style={[styles.rowSub, { color: colors.mutedForeground }]}
                    >
                      {profile?.photoVerifiedAt
                        ? t("settings.verifiedPhotoLast", {
                            date: formatVerifiedDate(
                              profile.photoVerifiedAt,
                              lang,
                              t("common.recently"),
                            ),
                          })
                        : profile?.verified
                          ? t("settings.verifiedPhotoTapReverify")
                          : t("settings.verifiedPhotoTapVerify")}
                    </Text>
                  </View>
                  <Text style={[styles.rowAction, { color: colors.primary }]}>
                  {profile?.verified
                    ? t("settings.reverify")
                    : t("settings.verify")}
                </Text>
              </Pressable>

              <NavRow
                icon="slash"
                testID="settings-blocked-people"
                label={t("settings.blockedPeople")}
                sub={
                  blockedEncounters.length === 0
                    ? t("settings.noOneBlocked")
                    : t("settings.peopleBlocked", {
                        count: blockedEncounters.length,
                      })
                }
                onPress={() => setView("blocked")}
                colors={colors}
              />

              <NavRow
                icon="info"
                testID="settings-about-met"
                label={t("settings.aboutMet")}
                sub={t("settings.aboutVersion", { version: appVersion })}
                onPress={() => setView("about")}
                colors={colors}
              />

              {signOutConfirm ? (
                <View
                  style={[
                    styles.confirmCard,
                    {
                      backgroundColor: colors.muted,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[styles.confirmTitle, { color: colors.foreground }]}
                  >
                    {t("settings.signOutConfirmTitle")}
                  </Text>
                  <Text
                    style={[styles.confirmSub, { color: colors.mutedForeground }]}
                  >
                    {t("settings.signOutConfirmBody")}
                  </Text>
                  <View style={{ flexDirection: "row", gap: 10 }}>
                    <Pressable
                      onPress={() => setSignOutConfirm(false)}
                      disabled={signingOut}
                      style={({ pressed }) => [
                        styles.confirmBtn,
                        {
                          backgroundColor: colors.card,
                          borderColor: colors.border,
                          opacity: pressed || signingOut ? 0.7 : 1,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.confirmBtnText,
                          { color: colors.foreground },
                        ]}
                      >
                        {t("common.cancel")}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={async () => {
                        if (signingOut) return;
                        setSigningOut(true);
                        try {
                          // signOutAndClear wipes profile/encounters/prefs
                          // and signs out of Firebase. ProfileGate sees
                          // profile go null and routes to /onboarding, so
                          // no manual nav needed.
                          await signOutAndClear();
                          close();
                        } finally {
                          setSigningOut(false);
                        }
                      }}
                      style={({ pressed }) => [
                        styles.confirmBtn,
                        {
                          backgroundColor: colors.primary,
                          borderColor: colors.primary,
                          opacity: pressed || signingOut ? 0.85 : 1,
                        },
                      ]}
                    >
                      <Text style={[styles.confirmBtnText, { color: "#FFFFFF" }]}>
                        {t("settings.signOutConfirmAction")}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <Pressable
                  onPress={() => setSignOutConfirm(true)}
                  style={({ pressed }) => [
                    styles.row,
                    {
                      backgroundColor: colors.muted,
                      borderColor: colors.border,
                      opacity: pressed ? 0.7 : 1,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.rowIcon,
                      { backgroundColor: colors.background },
                    ]}
                  >
                    <Feather
                      name="log-out"
                      size={18}
                      color={colors.mutedForeground}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowLabel, { color: colors.foreground }]}>
                      {t("settings.signOut")}
                    </Text>
                    <Text
                      style={[styles.rowSub, { color: colors.mutedForeground }]}
                    >
                      {t("settings.signOutSub")}
                    </Text>
                  </View>
                  <Feather
                    name="chevron-right"
                    size={20}
                    color={colors.mutedForeground}
                  />
                </Pressable>
              )}

              {confirmDelete ? (
                venueOwnerProfile != null && keepVenueProfile === null ? (
                  /* ── Step 1: Ask about venue profile ─────────────────── */
                  <View
                    style={[
                      styles.confirmCard,
                      { backgroundColor: colors.muted, borderColor: colors.border },
                    ]}
                  >
                    <Text style={[styles.confirmTitle, { color: colors.foreground }]}>
                      What about your venue profile?
                    </Text>
                    <Text style={[styles.confirmSub, { color: colors.mutedForeground }]}>
                      You have a venue on Met. Would you like to keep it or remove it along with your account?
                    </Text>
                    <View style={{ gap: 8 }}>
                      <Pressable
                        onPress={() => setKeepVenueProfile(true)}
                        style={({ pressed }) => [
                          styles.confirmBtn,
                          { flex: 1, backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.7 : 1 },
                        ]}
                      >
                        <Text style={[styles.confirmBtnText, { color: colors.foreground }]}>
                          Keep venue profile
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setKeepVenueProfile(false)}
                        style={({ pressed }) => [
                          styles.confirmBtn,
                          { flex: 1, backgroundColor: colors.destructive + "18", borderColor: colors.destructive, opacity: pressed ? 0.7 : 1 },
                        ]}
                      >
                        <Text style={[styles.confirmBtnText, { color: colors.destructive }]}>
                          Delete venue profile too
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setConfirmDelete(false)}
                        style={({ pressed }) => [
                          styles.confirmBtn,
                          { flex: 1, backgroundColor: "transparent", borderColor: colors.border, opacity: pressed ? 0.7 : 1 },
                        ]}
                      >
                        <Text style={[styles.confirmBtnText, { color: colors.mutedForeground }]}>
                          {t("common.cancel")}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                /* ── Step 2: Final delete confirmation ───────────────── */
                <View
                  style={[
                    styles.confirmCard,
                    {
                      backgroundColor: colors.muted,
                      borderColor: colors.destructive,
                    },
                  ]}
                >
                  <Text
                    style={[styles.confirmTitle, { color: colors.destructive }]}
                  >
                    {t("settings.deleteAccountConfirmTitle")}
                  </Text>
                  <Text
                    style={[styles.confirmSub, { color: colors.mutedForeground }]}
                  >
                    {t("settings.deleteAccountConfirmBody")}
                  </Text>
                  <View style={{ flexDirection: "row", gap: 10 }}>
                    <Pressable
                      onPress={() => setConfirmDelete(false)}
                      style={({ pressed }) => [
                        styles.confirmBtn,
                        {
                          backgroundColor: colors.card,
                          borderColor: colors.border,
                          opacity: pressed ? 0.7 : 1,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.confirmBtnText,
                          { color: colors.foreground },
                        ]}
                      >
                        {t("common.cancel")}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={async () => {
                        if (deletingAccount) return;
                        setDeletingAccount(true);
                        try {
                          if (!authedUid || !api.isConfigured()) {
                            throw new Error("Account deletion service is unavailable.");
                          }
                          await api.deleteMe(
                            { uid: authedUid },
                            venueOwnerProfile != null
                              ? { deleteVenueProfile: keepVenueProfile === false }
                              : undefined,
                          );
                          // The server keeps the Firebase identity and account
                          // data for 30 days so the same sign-in can recover it.
                          await signOutAndClear();
                          close();
                        } catch {
                          setDeletingAccount(false);
                          Alert.alert(
                            "Couldn't start account deletion",
                            "Something went wrong. Please check your connection and try again.",
                          );
                        }
                      }}
                      disabled={deletingAccount}
                      style={({ pressed }) => [
                        styles.confirmBtn,
                        {
                          backgroundColor: colors.destructive,
                          borderColor: colors.destructive,
                          opacity: pressed || deletingAccount ? 0.85 : 1,
                        },
                      ]}
                    >
                      <Text
                        style={[styles.confirmBtnText, { color: "#FFFFFF" }]}
                      >
                        {deletingAccount
                          ? t("settings.deleteAccountDeleting")
                          : t("settings.deleteAccountConfirmAction")}
                      </Text>
                    </Pressable>
                  </View>
                </View>
                )
              ) : (
                <Pressable
                  onPress={() => { setConfirmDelete(true); setKeepVenueProfile(null); }}
                  style={({ pressed }) => [
                    styles.row,
                    {
                      backgroundColor: "#FEE2E2",
                      borderColor: colors.destructive,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.rowIcon,
                      { backgroundColor: "#FFFFFF" },
                    ]}
                  >
                    <Feather
                      name="trash-2"
                      size={18}
                      color={colors.destructive}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.rowLabel,
                        { color: colors.destructive },
                      ]}
                    >
                      {t("settings.deleteAccount")}
                    </Text>
                    <Text
                      style={[
                        styles.rowSub,
                        { color: colors.destructive, opacity: 0.85 },
                      ]}
                    >
                      {t("settings.deleteAccountSub")}
                    </Text>
                  </View>
                </Pressable>
              )}
                </>
              ) : null}
            </ScrollView>
          ) : view === "blocked" ? (
            <ScrollView
              style={{ maxHeight: 360 }}
              contentContainerStyle={{ gap: 16 }}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.blockedSection}>
                <Text
                  style={[
                    styles.blockedSectionTitle,
                    { color: colors.foreground },
                  ]}
                >
                  {t("settings.metBlockedSection")}
                </Text>
                {blockedEncounters.length === 0 ? (
                  <View style={styles.emptyWrap}>
                    <Feather
                      name="check-circle"
                      size={26}
                      color={colors.primary}
                    />
                    <Text
                      style={[styles.emptyTitle, { color: colors.foreground }]}
                    >
                      {t("settings.noBlockedTitle")}
                    </Text>
                    <Text
                      style={[
                        styles.emptySub,
                        { color: colors.mutedForeground },
                      ]}
                    >
                      {t("settings.noBlockedBody")}
                    </Text>
                  </View>
                ) : (
                  blockedEncounters.map((e) => (
                    <View
                      key={e.id}
                      style={[
                        styles.blockedRow,
                        {
                          backgroundColor: colors.muted,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <Avatar uri={e.photoUri} size={42} />
                      <Text
                        style={[
                          styles.blockedName,
                          { color: colors.foreground },
                        ]}
                      >
                        {e.realName}
                      </Text>
                      <Pressable
                        onPress={() => setBlocked(e.id, false)}
                        style={({ pressed }) => [
                          styles.unblockBtn,
                          {
                            backgroundColor: colors.primary,
                            opacity: pressed ? 0.85 : 1,
                          },
                        ]}
                      >
                        <Text style={styles.unblockText}>
                          {t("settings.unblock")}
                        </Text>
                      </Pressable>
                    </View>
                  ))
                )}
              </View>

              <View style={styles.blockedSection}>
                <Text
                  style={[
                    styles.blockedSectionTitle,
                    { color: colors.foreground },
                  ]}
                >
                  {t("settings.datingBlockedSection")}
                </Text>
                <Text
                  style={[
                    styles.emptySub,
                    { color: colors.mutedForeground },
                  ]}
                >
                  {t("settings.datingUnblockNotice")}
                </Text>
                {datingBlocksLoading ? (
                  <View style={styles.blockedLoading}>
                    <ActivityIndicator color={colors.primary} />
                    <Text
                      style={[
                        styles.emptySub,
                        { color: colors.mutedForeground },
                      ]}
                    >
                      {t("settings.datingBlocksLoading")}
                    </Text>
                  </View>
                ) : datingBlocksError ? (
                  <View style={styles.emptyWrap}>
                    <Text
                      style={[styles.emptySub, { color: colors.destructive }]}
                    >
                      {t("settings.datingBlocksError")}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      testID="settings-dating-blocks-retry"
                      onPress={() => void loadDatingBlocks()}
                    >
                      <Text
                        style={[
                          styles.rowAction,
                          { color: colors.primary },
                        ]}
                      >
                        {t("common.tryAgain")}
                      </Text>
                    </Pressable>
                  </View>
                ) : datingBlocks.length === 0 ? (
                  <View style={styles.emptyWrap}>
                    <Feather
                      name="check-circle"
                      size={26}
                      color={colors.primary}
                    />
                    <Text
                      style={[styles.emptyTitle, { color: colors.foreground }]}
                    >
                      {t("settings.datingNoBlockedTitle")}
                    </Text>
                    <Text
                      style={[
                        styles.emptySub,
                        { color: colors.mutedForeground },
                      ]}
                    >
                      {t("settings.datingNoBlockedBody")}
                    </Text>
                  </View>
                ) : (
                  datingBlocks.map((block) => (
                    <View
                      key={block.uid}
                      testID={`settings-dating-block-${block.uid}`}
                      style={[
                        styles.blockedRow,
                        {
                          backgroundColor: colors.muted,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <Avatar uri={block.photoUrl} size={42} />
                      <Text
                        style={[
                          styles.blockedName,
                          { color: colors.foreground },
                        ]}
                      >
                        {block.displayName}
                      </Text>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${t("settings.unblock")} ${block.displayName}`}
                        testID={`settings-unblock-dating-${block.uid}`}
                        disabled={unblockingDatingUid !== null}
                        onPress={() => requestDatingUnblock(block)}
                        style={({ pressed }) => [
                          styles.unblockBtn,
                          {
                            backgroundColor: colors.primary,
                            opacity:
                              pressed || unblockingDatingUid !== null
                                ? 0.75
                                : 1,
                          },
                        ]}
                      >
                        <Text style={styles.unblockText}>
                          {unblockingDatingUid === block.uid
                            ? t("settings.datingUnblocking")
                            : t("settings.unblock")}
                        </Text>
                      </Pressable>
                    </View>
                  ))
                )}
              </View>
            </ScrollView>
          ) : view === "notifications" ? (
            <View style={{ gap: 10 }}>
              <ToggleRow
                icon="users"
                label={t("settings.notifyNewEncounters")}
                sub={t("settings.notifyNewEncountersSub")}
                value={preferences.notifyNewEncounters}
                onValueChange={(v) =>
                  updateNotifPrefs({ notifyNewEncounters: v })
                }
                colors={colors}
              />
              <ToggleRow
                icon="calendar"
                label={t("settings.weeklyRecap")}
                sub={t("settings.weeklyRecapSub")}
                value={preferences.notifyWeeklyRecap}
                onValueChange={(v) =>
                  updateNotifPrefs({ notifyWeeklyRecap: v })
                }
                colors={colors}
              />
              <ToggleRow
                icon="repeat"
                label={t("settings.reencounterNudges")}
                sub={t("settings.reencounterNudgesSub")}
                value={preferences.notifyRecurringMeets}
                onValueChange={(v) =>
                  updateNotifPrefs({ notifyRecurringMeets: v })
                }
                colors={colors}
              />
              <ToggleRow
                icon="user-plus"
                label={t("settings.notifyConnectionRequests")}
                sub={t("settings.notifyConnectionRequestsSub")}
                value={preferences.notifyConnectionRequests}
                onValueChange={(v) =>
                  updateNotifPrefs({ notifyConnectionRequests: v })
                }
                colors={colors}
              />
              <ToggleRow
                icon="message-circle"
                label={t("settings.notifyChat")}
                sub={t("settings.notifyChatSub")}
                value={preferences.notifyChat}
                onValueChange={(v) =>
                  updateNotifPrefs({ notifyChat: v })
                }
                colors={colors}
              />
              <ToggleRow
                icon="calendar"
                label={t("settings.notifyEventUpdates")}
                sub={t("settings.notifyEventUpdatesSub")}
                value={preferences.notifyEventUpdates}
                onValueChange={(v) =>
                  updateNotifPrefs({ notifyEventUpdates: v })
                }
                colors={colors}
              />
              <ToggleRow
                icon="award"
                label={t("settings.notifyCrownDefense")}
                sub={t("settings.notifyCrownDefenseSub")}
                value={preferences.notifyCrownDefense}
                onValueChange={(v) =>
                  updateNotifPrefs({ notifyCrownDefense: v })
                }
                colors={colors}
              />
              <ToggleRow
                icon="gift"
                label={t("settings.notifyRewardUpdates")}
                sub={t("settings.notifyRewardUpdatesSub")}
                value={preferences.notifyRewardUpdates}
                onValueChange={(v) =>
                  updateNotifPrefs({ notifyRewardUpdates: v })
                }
                colors={colors}
              />
              <ToggleRow
                icon="heart"
                label={t("settings.notifyDatingActivity")}
                sub={t("settings.notifyDatingActivitySub")}
                value={preferences.notifyDatingActivity}
                onValueChange={(v) =>
                  updateNotifPrefs({ notifyDatingActivity: v })
                }
                colors={colors}
              />
              <Text
                style={[styles.notesHint, { color: colors.mutedForeground }]}
              >
                {t("settings.notificationsFooter")}
              </Text>
            </View>
          ) : view === "language" ? (
            <ScrollView
              style={{ maxHeight: 540 }}
              contentContainerStyle={{ gap: 8 }}
              showsVerticalScrollIndicator={false}
            >
              <Text
                style={[styles.notesHint, { color: colors.mutedForeground }]}
              >
                {t("language.subtitle")}
              </Text>
              {SUPPORTED_LANGUAGES.map((opt) => {
                const active = opt.code === lang;
                return (
                  <Pressable
                    key={opt.code}
                    onPress={() => onPickLanguage(opt.code)}
                    style={({ pressed }) => [
                      styles.row,
                      {
                        backgroundColor: active ? colors.primary : colors.muted,
                        borderColor: active ? colors.primary : colors.border,
                        opacity: pressed ? 0.8 : 1,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.rowIcon,
                        {
                          backgroundColor: active
                            ? "rgba(255,255,255,0.25)"
                            : colors.background,
                        },
                      ]}
                    >
                      <Feather
                        name="globe"
                        size={18}
                        color={active ? "#FFFFFF" : colors.foreground}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.rowLabel,
                          { color: active ? "#FFFFFF" : colors.foreground },
                        ]}
                      >
                        {opt.native}
                      </Text>
                      <Text
                        style={[
                          styles.rowSub,
                          {
                            color: active
                              ? "rgba(255,255,255,0.85)"
                              : colors.mutedForeground,
                          },
                        ]}
                      >
                        {opt.label}
                        {opt.rtl ? "  •  RTL" : ""}
                      </Text>
                    </View>
                    {active ? (
                      <Feather name="check" size={18} color="#FFFFFF" />
                    ) : null}
                  </Pressable>
                );
              })}
              {rtlNotice ? (
                <View
                  style={[
                    styles.confirmCard,
                    {
                      backgroundColor: colors.muted,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[styles.confirmTitle, { color: colors.foreground }]}
                  >
                    {t("language.restartNoticeTitle")}
                  </Text>
                  <Text
                    style={[styles.confirmSub, { color: colors.mutedForeground }]}
                  >
                    {t("language.restartNoticeBody")}
                  </Text>
                </View>
              ) : null}
            </ScrollView>
          ) : view === "about" ? (
            <ScrollView
              style={{ maxHeight: 420 }}
              contentContainerStyle={{ gap: 10 }}
              showsVerticalScrollIndicator={false}
            >
              <View
                style={[
                  styles.aboutCard,
                  {
                    backgroundColor: colors.muted,
                    borderColor: colors.border,
                  },
                ]}
              >
                <View style={styles.aboutHeader}>
                  <View
                    style={[
                      styles.aboutLogo,
                      { backgroundColor: colors.primary },
                    ]}
                  >
                    <Feather name="users" size={20} color="#FFFFFF" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[styles.aboutTitle, { color: colors.foreground }]}
                    >
                      Met
                    </Text>
                    <Text
                      style={[
                        styles.aboutVersion,
                        { color: colors.mutedForeground },
                      ]}
                    >
                      {t("settings.aboutVersion", { version: appVersion })}
                    </Text>
                  </View>
                </View>
                <Text
                  style={[styles.aboutTagline, { color: colors.mutedForeground }]}
                >
                  {t("settings.aboutTagline")}
                </Text>
              </View>

              <AboutLink
                icon="shield"
                label={t("settings.aboutPrivacy")}
                onPress={() => setView("privacy")}
                colors={colors}
              />
              <AboutLink
                icon="file-text"
                label={t("settings.aboutTerms")}
                onPress={() => setView("terms")}
                colors={colors}
              />
              <AboutLink
                testID="settings-send-feedback"
                icon="message-square"
                label={t("settings.aboutFeedback")}
                onPress={() => setView("feedback")}
                colors={colors}
              />
              <View
                style={[
                  styles.contactCard,
                  {
                    backgroundColor: colors.muted,
                    borderColor: colors.border,
                  },
                ]}
              >
                <View style={[styles.rowIcon, { backgroundColor: colors.background }]}>
                  <Feather name="mail" size={18} color={colors.foreground} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.contactLabel, { color: colors.foreground }]}>
                    {t("settings.aboutContact")}
                  </Text>
                  <Text style={[styles.contactEmail, { color: colors.mutedForeground }]}>
                    metapp.contact@gmail.com
                  </Text>
                </View>
              </View>
              {RATE_URL_IOS && RATE_URL_ANDROID ? (
                <AboutLink
                  icon="star"
                  label={t("settings.aboutRate")}
                  onPress={() =>
                    openLink(
                      Platform.OS === "ios" ? RATE_URL_IOS : RATE_URL_ANDROID,
                    )
                  }
                  colors={colors}
                />
              ) : null}
            </ScrollView>
          ) : view === "feedback" ? (
            <KeyboardAwareScrollViewCompat
              style={{ maxHeight: 500 }}
              contentContainerStyle={styles.feedbackForm}
              bottomOffset={72}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <Text style={[styles.feedbackIntro, { color: colors.mutedForeground }]}>
                {t("settings.feedbackIntro")}
              </Text>
              <View style={styles.feedbackCategories}>
                {([
                  ["general", t("settings.feedbackGeneral")],
                  ["safety", t("settings.feedbackSafety")],
                  ["child_safety", t("settings.feedbackChildSafety")],
                ] as const).map(([category, label]) => {
                  const selected = feedbackCategory === category;
                  return (
                    <Pressable
                      key={category}
                      testID={`feedback-category-${category}`}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected }}
                      onPress={() => setFeedbackCategory(category)}
                      style={({ pressed }) => [
                        styles.feedbackCategory,
                        {
                          backgroundColor: selected ? colors.primarySoft : colors.muted,
                          borderColor: selected ? colors.primary : colors.border,
                          opacity: pressed ? 0.78 : 1,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.feedbackRadio,
                          {
                            borderColor: selected ? colors.primary : colors.mutedForeground,
                            backgroundColor: selected ? colors.primary : "transparent",
                          },
                        ]}
                      >
                        {selected ? (
                          <Feather name="check" size={12} color={colors.primaryForeground} />
                        ) : null}
                      </View>
                      <Text style={[styles.feedbackCategoryText, { color: colors.foreground }]}>
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              {feedbackCategory === "child_safety" ? (
                <View
                  testID="feedback-child-safety-warning"
                  style={[
                    styles.feedbackWarning,
                    { backgroundColor: colors.primarySoft, borderColor: colors.border },
                  ]}
                >
                  <Feather name="shield" size={16} color={colors.primary} />
                  <Text style={[styles.feedbackWarningText, { color: colors.foreground }]}>
                    {t("settings.feedbackChildWarning")}
                  </Text>
                </View>
              ) : null}
              <TextInput
                testID="feedback-message"
                accessibilityLabel={t("settings.aboutFeedback")}
                value={feedbackMessage}
                onChangeText={setFeedbackMessage}
                placeholder={t("settings.feedbackPlaceholder")}
                placeholderTextColor={colors.mutedForeground}
                maxLength={4000}
                multiline
                textAlignVertical="top"
                style={[
                  styles.feedbackInput,
                  {
                    color: colors.foreground,
                    backgroundColor: colors.input,
                    borderColor: colors.border,
                  },
                ]}
              />
              <Text
                style={[styles.feedbackCount, { color: colors.mutedForeground }]}
                accessibilityRole="text"
              >
                {feedbackMessage.trim().length}/4000
              </Text>
              <Pressable
                testID="feedback-submit"
                accessibilityRole="button"
                accessibilityState={{ disabled: sendingFeedback, busy: sendingFeedback }}
                disabled={sendingFeedback}
                onPress={() => void sendFeedback()}
                style={({ pressed }) => [
                  styles.feedbackSubmit,
                  {
                    backgroundColor: colors.primary,
                    opacity: pressed || sendingFeedback ? 0.75 : 1,
                  },
                ]}
              >
                <Feather
                  name={sendingFeedback ? "loader" : "send"}
                  size={16}
                  color={colors.primaryForeground}
                />
                <Text style={[styles.feedbackSubmitText, { color: colors.primaryForeground }]}>
                  {sendingFeedback ? t("common.sending") : t("common.send")}
                </Text>
              </Pressable>
            </KeyboardAwareScrollViewCompat>
          ) : view === "privacy" ? (
            <ScrollView
              style={{ maxHeight: 420 }}
              contentContainerStyle={{ padding: 4, paddingBottom: 16 }}
              showsVerticalScrollIndicator={true}
              nestedScrollEnabled={true}
            >
              <Text style={[styles.legalText, { color: colors.foreground }]}>
                {PRIVACY_POLICY}
              </Text>
            </ScrollView>
          ) : view === "terms" ? (
            <ScrollView
              style={{ maxHeight: 420 }}
              contentContainerStyle={{ padding: 4, paddingBottom: 16 }}
              showsVerticalScrollIndicator={true}
              nestedScrollEnabled={true}
            >
              <Text style={[styles.legalText, { color: colors.foreground }]}>
                {TERMS_AND_CONDITIONS}
              </Text>
            </ScrollView>
          ) : null}
        </View>
      </View>

      <ActionSheet
        visible={rangeMenuOpen}
        onClose={() => setRangeMenuOpen(false)}
        title={t("settings.discoveryRange")}
        message={t("settings.discoveryRangeMsg")}
        actions={(["room", "nearby", "venue"] as DiscoveryRange[]).map(
          (opt) => ({
            label:
              rangeLabel(t, opt) +
              (preferences.discoveryRange === opt ? "  ✓" : ""),
            icon:
              opt === "room" ? "home" : opt === "nearby" ? "map-pin" : "globe",
            onPress: () => updatePreferences({ discoveryRange: opt }),
          }),
        )}
      />

      <ActionSheet
        visible={cleanupMenuOpen}
        onClose={() => setCleanupMenuOpen(false)}
        title={t("settings.autoCleanup")}
        message={t("settings.autoCleanupMsg")}
        actions={([0, 30, 60, 90] as AutoCleanupDays[]).map((opt) => ({
          label:
            cleanupLabel(t, opt) +
            (preferences.autoCleanupDays === opt ? "  ✓" : ""),
          icon: opt === 0 ? "archive" : "clock",
          onPress: () => updatePreferences({ autoCleanupDays: opt }),
        }))}
      />

      <PhotoVerifier
        visible={reverifying}
        uri={reverifying ? (profile?.photoUri ?? null) : null}
        onCancel={() => setReverifying(false)}
        onVerified={async () => {
          await markPhotoVerified();
          setReverifying(false);
        }}
      />

      {pendingLang ? (
        <Pressable
          style={styles.reloadOverlay}
          onPress={cancelPendingLang}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.reloadCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Feather name="refresh-cw" size={28} color={colors.primary} />
            <Text style={[styles.reloadTitle, { color: colors.foreground }]}>
              {t("language.pickerTitle")}
            </Text>
            <Text
              style={[styles.reloadBody, { color: colors.mutedForeground }]}
            >
              {t("language.pickerSub")}
            </Text>
            <View style={styles.confirmRow}>
              <Pressable
                onPress={cancelPendingLang}
                style={({ pressed }) => [
                  styles.confirmBtn,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.confirmBtnText,
                    { color: colors.foreground },
                  ]}
                >
                  {t("common.cancel")}
                </Text>
              </Pressable>
              <Pressable
                onPress={confirmPendingLang}
                style={({ pressed }) => [
                  styles.confirmBtn,
                  {
                    backgroundColor: colors.primary,
                    borderColor: colors.primary,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Text
                  style={[styles.confirmBtnText, { color: "#FFFFFF" }]}
                >
                  {t("common.continue")}
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      ) : null}

    </Modal>
  );
}

function SettingsCategoryHeader({
  section,
  label,
  icon,
  expanded,
  onPress,
  colors,
}: {
  section: SettingsSectionId;
  label: string;
  icon: React.ComponentProps<typeof Feather>["name"];
  expanded: boolean;
  onPress: () => void;
  colors: ReturnType<typeof useColors>;
}) {
  return (
    <Pressable
      testID={`settings-section-${section}`}
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.categoryHeader,
        {
          borderColor: colors.border,
          opacity: pressed ? 0.72 : 1,
        },
      ]}
    >
      <View style={[styles.categoryIcon, { backgroundColor: colors.primarySoft }]}>
        <Feather name={icon} size={16} color={colors.primary} />
      </View>
      <Text style={[styles.categoryTitle, { color: colors.foreground }]}>
        {label}
      </Text>
      <Feather
        name={expanded ? "chevron-up" : "chevron-down"}
        size={18}
        color={colors.mutedForeground}
      />
    </Pressable>
  );
}

function NavRow({
  icon,
  label,
  sub,
  onPress,
  testID,
  colors,
  accent = false,
  destructive = false,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  label: string;
  sub: string;
  onPress: () => void;
  testID?: string;
  colors: ReturnType<typeof useColors>;
  accent?: boolean;
  destructive?: boolean;
}) {
  const accentColor = destructive
    ? colors.destructive
    : accent
      ? colors.primary
      : colors.foreground;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: destructive
            ? `${colors.destructive}12`
            : accent
              ? colors.primarySoft
              : colors.muted,
          borderColor: destructive
            ? `${colors.destructive}55`
            : accent
              ? colors.primary
              : colors.border,
          opacity: pressed ? 0.7 : 1,
        },
      ]}
    >
      <View
        style={[
          styles.rowIcon,
          {
            backgroundColor: destructive
              ? `${colors.destructive}18`
              : colors.background,
          },
        ]}
      >
        <Feather
          name={icon}
          size={18}
          color={accentColor}
        />
      </View>
      <View style={{ flex: 1 }}>
        <Text
          style={[
            styles.rowLabel,
            { color: accentColor },
          ]}
        >
          {label}
        </Text>
        <Text
          style={[styles.rowSub, { color: colors.mutedForeground }]}
          numberOfLines={2}
        >
          {sub}
        </Text>
      </View>
      <Feather name="chevron-right" size={20} color={colors.mutedForeground} />
    </Pressable>
  );
}

function ToggleRow({
  icon,
  label,
  sub,
  value,
  onValueChange,
  colors,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  label: string;
  sub: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
  colors: ReturnType<typeof useColors>;
}) {
  return (
    <View
      style={[
        styles.row,
        { backgroundColor: colors.muted, borderColor: colors.border },
      ]}
    >
      <View style={[styles.rowIcon, { backgroundColor: colors.background }]}>
        <Feather
          name={icon}
          size={18}
          color={value ? colors.primary : colors.mutedForeground}
        />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowLabel, { color: colors.foreground }]}>
          {label}
        </Text>
        <Text style={[styles.rowSub, { color: colors.mutedForeground }]}>
          {sub}
        </Text>
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: "#D1D5DB", true: colors.primary }}
        thumbColor="#FFFFFF"
        ios_backgroundColor="#D1D5DB"
      />
    </View>
  );
}

function AboutLink({
  icon,
  label,
  onPress,
  testID,
  colors,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  label: string;
  onPress: () => void;
  testID?: string;
  colors: ReturnType<typeof useColors>;
}) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: colors.muted,
          borderColor: colors.border,
          opacity: pressed ? 0.7 : 1,
        },
      ]}
    >
      <View style={[styles.rowIcon, { backgroundColor: colors.background }]}>
        <Feather name={icon} size={18} color={colors.foreground} />
      </View>
      <Text style={[styles.rowLabel, { color: colors.foreground, flex: 1 }]}>
        {label}
      </Text>
      <Feather
        name="external-link"
        size={16}
        color={colors.mutedForeground}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  reloadOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  reloadCard: {
    width: "100%",
    maxWidth: 320,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 22,
    paddingHorizontal: 20,
    alignItems: "center",
    gap: 8,
  },
  confirmRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 12,
    alignSelf: "stretch",
  },
  reloadTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 16,
    marginTop: 4,
    textAlign: "center",
  },
  reloadBody: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    textAlign: "center",
    lineHeight: 19,
  },
  sheet: {
    paddingHorizontal: 20,
    paddingTop: 10,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    gap: 14,
  },
  datingPreferencesSheet: {
    flex: 1,
    height: "100%",
    width: "100%",
    maxHeight: "100%",
    alignSelf: "stretch",
    paddingHorizontal: 0,
    paddingTop: 0,
    paddingBottom: 0,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    gap: 0,
  },
  secondaryButton: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  secondaryButtonText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: { fontFamily: "Inter_700Bold", fontSize: 17 },
  categoryHeader: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  categoryIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  categoryTitle: {
    flex: 1,
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  rowLabel: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  rowSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    marginTop: 2,
    lineHeight: 17,
  },
  rowAction: {
    fontFamily: "Inter_700Bold",
    fontSize: 12,
  },
  verifiedDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  confirmTitle: { fontFamily: "Inter_700Bold", fontSize: 15 },
  confirmSub: { fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 19 },
  confirmBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
  },
  confirmBtnText: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  emptyWrap: {
    paddingVertical: 32,
    alignItems: "center",
    gap: 8,
  },
  emptyTitle: { fontFamily: "Inter_700Bold", fontSize: 16 },
  emptySub: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    textAlign: "center",
    maxWidth: 280,
    lineHeight: 19,
  },
  blockedSection: {
    gap: 8,
  },
  blockedSectionTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 14,
    marginBottom: 2,
  },
  blockedLoading: {
    minHeight: 64,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  blockedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  blockedName: { fontFamily: "Inter_600SemiBold", fontSize: 15, flex: 1 },
  unblockBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  unblockText: { color: "#FFFFFF", fontFamily: "Inter_600SemiBold", fontSize: 13 },
  plusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  plusIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.25)",
  },
  plusTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
    color: "#FFFFFF",
  },
  plusSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: "rgba(255,255,255,0.92)",
    marginTop: 2,
  },
  plusBilling: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    color: "rgba(255,255,255,0.96)",
    marginTop: 4,
  },
  notesHint: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    fontStyle: "italic",
    paddingHorizontal: 4,
  },
  aboutCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  aboutHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  aboutLogo: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  aboutTitle: { fontFamily: "Inter_700Bold", fontSize: 17 },
  aboutVersion: { fontFamily: "Inter_500Medium", fontSize: 12, marginTop: 2 },
  aboutTagline: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    fontStyle: "italic",
    lineHeight: 18,
  },
  legalText: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 20,
  },
  contactCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  contactLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    marginBottom: 3,
  },
  contactEmail: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
  },
  feedbackForm: {
    paddingHorizontal: 2,
    paddingBottom: 18,
    gap: 12,
  },
  feedbackIntro: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 19,
  },
  feedbackCategories: {
    gap: 8,
  },
  feedbackCategory: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  feedbackRadio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  feedbackCategoryText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    flex: 1,
  },
  feedbackWarning: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  feedbackWarningText: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    lineHeight: 18,
    flex: 1,
  },
  feedbackInput: {
    minHeight: 128,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 20,
  },
  feedbackCount: {
    alignSelf: "flex-end",
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    marginTop: -7,
  },
  feedbackSubmit: {
    minHeight: 48,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 16,
  },
  feedbackSubmitText: {
    fontFamily: "Inter_700Bold",
    fontSize: 14,
  },

  // ── Venue registration CTA card (highlighted) ─────────────────────────────
  venueCtaCard: {
    backgroundColor: "#FFF7ED",
    borderWidth: 1.5,
    borderColor: "#FED7AA",
    borderRadius: 14,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  venueCtaIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: "#FDE68A",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  venueCtaLabel: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
    color: "#92400E",
  },
  venueCtaSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: "#B45309",
    lineHeight: 17,
  },
});

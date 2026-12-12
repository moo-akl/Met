import { Feather } from "@expo/vector-icons";
import { Image } from "@/components/MetImage";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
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
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ActionSheet } from "@/components/ActionSheet";
import { AppHeader } from "@/components/AppHeader";
import { SortableChips } from "@/components/SortableChips";
import { UserNameHeader } from "@/components/UserNameHeader";
import { ReputationRadar, StarDisplay, type ReviewSummary } from "@/components/ReputationRadar";
import { SubscriptionModal } from "@/components/SubscriptionModal";
import { MyQrSheet } from "@/components/MyQrSheet";
import { ShareCardSheet } from "@/components/ShareCardSheet";
import { PhotoVerifier } from "@/components/PhotoVerifier";
import { PrimaryButton } from "@/components/PrimaryButton";
import { SettingsSheet } from "@/components/SettingsSheet";
import { SocialLinkRow } from "@/components/SocialLinkRow";
import { GoldShimmerBorder } from "@/components/GoldShimmerBorder";
import { PioneerModal, loadPioneerModalSeen } from "@/components/PioneerModal";
import { TrophyCase, type Trophy } from "@/components/TrophyCase";
import { PioneerDashboard } from "@/components/PioneerDashboard";
import { PIONEER_DISPLAY_ENABLED } from "@/lib/featureFlags";
import { useApp } from "@/contexts/AppContext";
import { useTheme } from "@/contexts/ThemeContext";
import { useColors } from "@/hooks/useColors";
import { useVisibility } from "@/hooks/useVisibility";
import { useVenueOwner } from "@/hooks/useVenueOwner";
import { findBlockedTerm } from "@/lib/contentFilter";
import { ALL_INTERESTS, MAX_INTERESTS } from "@/lib/interests";
import { useT } from "@/lib/i18n";
import { getVenueOwnerDestination } from "@/lib/venueOwnerLifecycle";
import { useSubscription } from "@/lib/revenuecat";
import { isStoreDemoEnabled } from "@/lib/storeDemo";
import {
  getProfileSteps,
  getBannerScrollTarget,
  getBannerHighlightField,
  getBannerFocusTarget,
  getBannerHintKey,
} from "@/lib/profileBannerTarget";
import { loadDragHintDismissed, MAX_EXTRA_PHOTOS_BY_TIER, saveDragHintDismissed } from "@/lib/storage";
import { api } from "@/lib/api/client";
import type { SocialLinks, SocialPlatform } from "@/lib/types";
import { useGetMyVerifiedExplorer } from "@workspace/api-client-react";
import Svg, { Circle } from "react-native-svg";

const SOCIAL_FIELDS: Array<{ key: SocialPlatform; labelKey: string }> = [
  { key: "instagram", labelKey: "socials.instagram" },
  { key: "facebook", labelKey: "socials.facebook" },
  { key: "x", labelKey: "socials.x" },
  { key: "tiktok", labelKey: "socials.tiktok" },
  { key: "snapchat", labelKey: "socials.snapchat" },
  { key: "linkedin", labelKey: "socials.linkedin" },
];

type PhotoIntent = "main" | "extra";

export default function ProfileScreen() {
  const colors = useColors();
  const actionColor =
    colors.primary === "#3DCC44" ? colors.secondaryForeground : colors.primary;
  const { isDark, toggleTheme } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t, lang } = useT();
  const { profile, setProfile, authedUid } = useApp();
  const {
    profile: venueOwnerProfile,
    isLoading: venueOwnerLoading,
    error: venueOwnerError,
  } = useVenueOwner();
  const { isVisible, toggle: toggleVisibility } = useVisibility();
  const { tier } = useSubscription();
  const storeDemo = isStoreDemoEnabled();
  const explorerQuery = useGetMyVerifiedExplorer({
    query: { enabled: !!authedUid, staleTime: 60_000 },
  });

  // Refs for scroll-to-first-incomplete-field behaviour.
  const scrollViewRef = useRef<any>(null);
  const sectionOffsets = useRef<{ photo: number; socials: number; interests: number }>({
    photo: 0,
    socials: 0,
    interests: 0,
  });

  // TextInput refs used to auto-focus the first empty text field after the
  // banner scroll settles. Photo and interests are not text fields and are
  // therefore skipped.
  const nameInputRef = useRef<TextInput>(null);
  const bioInputRef = useRef<TextInput>(null);
  const firstSocialInputRef = useRef<TextInput>(null);

  // Highlight animation: a brief border-color pulse on the target field after
  // the banner scrolls to it so users know exactly which field to fill in.
  const highlightAnim = useRef(new Animated.Value(0)).current;
  const [highlightTarget, setHighlightTarget] = useState<
    "name" | "photo" | "bio" | "socials" | "interests" | null
  >(null);

  const triggerHighlight = useCallback(
    (target: "name" | "photo" | "bio" | "socials" | "interests") => {
      highlightAnim.setValue(0);
      setHighlightTarget(target);
      Animated.sequence([
        Animated.timing(highlightAnim, { toValue: 1, duration: 200, useNativeDriver: false }),
        Animated.delay(60),
        Animated.timing(highlightAnim, { toValue: 0, duration: 200, useNativeDriver: false }),
      ]).start(() => setHighlightTarget(null));
    },
    [highlightAnim],
  );

  const profileSteps = profile ? getProfileSteps(profile) : [];
  const profileScore = profileSteps.filter(Boolean).length;
  const profileTotal = profileSteps.length;
  const profileIncomplete = !!profile && profileScore < profileTotal;
  const explorer = explorerQuery.data;
  const explorerProgress = explorer
    ? explorer.isVerifiedExplorer
      ? 100
      : Math.round(
          ([
            [explorer.distinctVenues, explorer.requirements.distinctVenues],
            [
              explorer.positiveMeetingReviews,
              explorer.requirements.positiveMeetingReviews,
            ],
          ].reduce((sum, [value, goal]) => {
            const safeGoal = Math.max(1, goal ?? 0);
            return sum + Math.min(1, (value ?? 0) / safeGoal);
          }, 0) /
            2) *
            100,
        )
    : null;

  const [editing, setEditing] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [shareCardOpen, setShareCardOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [name, setName] = useState(profile?.name ?? "");
  const [bio, setBio] = useState(profile?.bio ?? "");
  const [trustScore, setTrustScore] = useState<number | null>(null);
  const [averageRating, setAverageRating] = useState<number | null>(null);
  const [meetingHostRating, setMeetingHostRating] = useState<{
    averageRating: number | null;
    reviewCount: number;
  } | null>(null);
  const [reviewSummary, setReviewSummary] = useState<{
    count: number;
    hasEnough: boolean;
    averageRating?: number;
    vibeTags?: Record<string, number>;
    communityStanding?: number;
  } | null>(null);
  const [photoUri, setPhotoUri] = useState<string | null>(profile?.photoUri ?? null);
  const [socials, setSocials] = useState<SocialLinks>(profile?.socials ?? {});
  const [interests, setInterests] = useState<string[]>(profile?.interests ?? []);
  const [interestSearch, setInterestSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [showDragHint, setShowDragHint] = useState(false);
  const [upgradeModalVisible, setUpgradeModalVisible] = useState(false);
  const [myTrophies, setMyTrophies] = useState<Trophy[]>([]);
  const [myTrophiesLoading, setMyTrophiesLoading] = useState(false);
  const [activeProfileMetric, setActiveProfileMetric] = useState<
    "trustScore" | "verifiedExplorer" | null
  >(null);

  const [isPioneer, setIsPioneer] = useState(profile?.isPioneer ?? false);
  const [prizeEligible, setPrizeEligible] = useState(false);
  const [pioneerModalVisible, setPioneerModalVisible] = useState(false);
  const [pioneerDashboardVisible, setPioneerDashboardVisible] = useState(false);

  // Photo verification overlay state. `pendingIntent` distinguishes a
  // main-photo replacement (handled in edit mode, awaits Save) from an extra
  // photo (writes to profile immediately on verified).
  const [pendingPhotoUri, setPendingPhotoUri] = useState<string | null>(null);
  const [pendingIntent, setPendingIntent] = useState<PhotoIntent>("main");

  // Bottom-sheet for tapping an existing extra photo (Set as main / Remove).
  const [photoMenuFor, setPhotoMenuFor] = useState<string | null>(null);

  const extraPhotos = profile?.extraPhotos ?? [];
  const maxExtras = MAX_EXTRA_PHOTOS_BY_TIER[tier];
  const canAddMore = extraPhotos.length < maxExtras;

  useEffect(() => {
    if (!editing && profile) {
      setName(profile.name);
      setBio(profile.bio);
      setPhotoUri(profile.photoUri);
      setSocials(profile.socials ?? {});
      setInterests(profile.interests ?? []);
      setInterestSearch("");
    }
  }, [profile, editing]);

  useEffect(() => {
    if (editing) {
      let cancelled = false;
      loadDragHintDismissed().then((dismissed) => {
        if (!cancelled) setShowDragHint(!dismissed);
      });
      return () => { cancelled = true; };
    }
  }, [editing]);

  useEffect(() => {
    if (!authedUid || !api.isConfigured()) return;
    let cancelled = false;
    api.getMyProfile({ uid: authedUid }).then((remote) => {
      if (cancelled) return;
      const pioneer = remote.isPioneer ?? false;
      setIsPioneer(pioneer);
      if (pioneer && profile) {
        void setProfile({ ...profile, isPioneer: true });
      }
      if (pioneer && PIONEER_DISPLAY_ENABLED) {
        // Check prize eligibility via leaderboard
        api.getPioneerLeaderboard({ uid: authedUid }).then((lb) => {
          if (cancelled) return;
          const entry = lb.leaderboard.find((e) => e.uid === authedUid);
          setPrizeEligible(entry?.random_prize_eligibility ?? false);
        }).catch(() => {});
        // Auto-show modal if not seen before
        loadPioneerModalSeen().then((seen) => {
          if (!cancelled && !seen) setPioneerModalVisible(true);
        }).catch(() => {});
      }
    }).catch(() => {});
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authedUid]);

  const handleInterestsReorder = useCallback((newItems: string[]) => {
    setInterests((prev) => {
      if (showDragHint) {
        const changed = prev.length !== newItems.length || prev.some((v, i) => v !== newItems[i]);
        if (changed) {
          setShowDragHint(false);
          void saveDragHintDismissed();
        }
      }
      return newItems;
    });
  }, [showDragHint]);

  const pickPhoto = async (intent: PhotoIntent) => {
    // On Android the native UCrop "Done" button is hidden behind the gesture
    // navigation bar, so we skip the in-picker crop UI there.  The image is
    // displayed clipped to a circle/square via borderRadius on the view side.
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: Platform.OS === "ios",
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!res.canceled && res.assets[0]) {
      const asset = res.assets[0];
      const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
      let byteSize = asset.fileSize;
      if (byteSize == null) {
        const FileSystem = await import("expo-file-system/legacy");
        const info = await FileSystem.getInfoAsync(asset.uri);
        byteSize = info.exists && "size" in info ? (info.size as number) : 0;
      }
      if (byteSize > MAX_BYTES) {
        Alert.alert("Image too large", "Please choose an image under 5 MB.");
        return;
      }
      setPendingIntent(intent);
      setPendingPhotoUri(asset.uri);
    }
  };

  // Tap-on-photo while editing: if no photo, jump straight to picker. If a
  // photo already exists, present the user with replace/remove choices.
  // "Remove" only clears the local edit-form photo — Save remains disabled
  // until they pick a new one (a profile photo is always required).
  const handleMainPhotoPress = () => {
    if (!photoUri) {
      void pickPhoto("main");
      return;
    }
    Alert.alert(
      t("profile.photoMenuTitle"),
      undefined,
      [
        {
          text: t("profile.photoReplace"),
          onPress: () => void pickPhoto("main"),
        },
        {
          text: t("profile.photoRemove"),
          style: "destructive",
          onPress: () => setPhotoUri(null),
        },
        { text: t("common.cancel"), style: "cancel" },
      ],
      { cancelable: true },
    );
  };


  // Fetch the new trophy collection (rank 1–3 monthly wins).
  useEffect(() => {
    if (!authedUid) return;
    setMyTrophiesLoading(true);
    api
      .getTrophies({ uid: authedUid })
      .then((data) => setMyTrophies(data.trophies))
      .catch(() => {})
      .finally(() => setMyTrophiesLoading(false));
  }, [authedUid]);

  // Fetch trust score for the current user.
  useEffect(() => {
    if (!authedUid) return;
    const ctrl = new AbortController();
    api
      .getUserStats({ uid: authedUid, signal: ctrl.signal }, authedUid)
      .then((s) => {
        setTrustScore(s.trustScore);
        setAverageRating(typeof s.averageRating === "number" ? s.averageRating : null);
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [authedUid]);

  useEffect(() => {
    if (!authedUid || isStoreDemoEnabled()) return;
    const ctrl = new AbortController();
    api
      .getCommunityStanding({ uid: authedUid, signal: ctrl.signal }, authedUid)
      .then((standing) => setMeetingHostRating(standing.meetingHostRating ?? null))
      .catch(() => {});
    return () => ctrl.abort();
  }, [authedUid]);

  // Fetch review summary (category scores) for the current user.
  useEffect(() => {
    if (!authedUid) return;
    const ctrl = new AbortController();
    api
      .getReviewSummary({ uid: authedUid, signal: ctrl.signal }, authedUid)
      .then(setReviewSummary)
      .catch(() => {});
    return () => ctrl.abort();
  }, [authedUid]);

  const handlePhotoVerified = async (uri: string) => {
    if (pendingIntent === "main") {
      // Update local edit form; persists when the user hits Save.
      setPhotoUri(uri);
      setPendingPhotoUri(null);
      return;
    }
    // Extra photo — persist immediately so users can add several without an
    // explicit Save button context.
    if (profile) {
      const next = [...(profile.extraPhotos ?? []), uri].slice(0, maxExtras);
      await setProfile({ ...profile, extraPhotos: next });
    }
    setPendingPhotoUri(null);
  };

  const handleAddExtra = () => {
    if (tier === "free") {
      router.push("/paywall");
      return;
    }
    if (!canAddMore) return;
    pickPhoto("extra");
  };

  const handlePromoteExtra = async (uri: string) => {
    if (!profile) return;
    const oldMain = profile.photoUri;
    const nextExtras = (profile.extraPhotos ?? []).map((u) =>
      u === uri ? oldMain : u,
    );
    await setProfile({
      ...profile,
      photoUri: uri,
      extraPhotos: nextExtras,
      // Promoting an already-verified extra carries verification forward.
      verified: true,
      photoVerifiedAt: Date.now(),
    });
    setPhotoMenuFor(null);
  };

  const handleRemoveExtra = async (uri: string) => {
    if (!profile) return;
    const next = (profile.extraPhotos ?? []).filter((u) => u !== uri);
    await setProfile({ ...profile, extraPhotos: next });
    setPhotoMenuFor(null);
  };

  const handleSave = async () => {
    if (!photoUri || !name.trim() || !profile) return;
    // Content filter (App Store Review Guideline 1.2 — UGC must have a
    // method for filtering objectionable content). We block save when
    // either the display name or the bio contains a slur / harassment
    // term and surface a non-shaming message that points the user at
    // edit mode rather than auto-moderating silently.
    const offending =
      findBlockedTerm(name) ?? findBlockedTerm(bio);
    if (offending) {
      Alert.alert(
        "Please edit your profile",
        "Your name or bio contains language that isn't allowed on Met. Please remove it and try again.",
      );
      return;
    }
    setSaving(true);
    const photoChanged = photoUri !== profile.photoUri;

    let finalPhotoUri = photoUri;
    let photoVerification: { verified?: boolean; photoVerifiedAt?: number } = {};

    if (photoChanged) {
      if (!/^https?:\/\//i.test(photoUri)) {
        // Local file — upload to the server, which runs face detection.
        // Throws ApiError (with the server's message) on 4xx/5xx.
        try {
          const FileSystem = await import("expo-file-system/legacy");
          const base64 = await FileSystem.readAsStringAsync(photoUri, {
            encoding: FileSystem.EncodingType.Base64,
          });
          const lower = photoUri.toLowerCase();
          const contentType = lower.endsWith(".png")
            ? "image/png"
            : lower.endsWith(".webp")
              ? "image/webp"
              : "image/jpeg";
          const result = await api.uploadProfilePhoto(
            { uid: authedUid ?? "" },
            { base64, contentType },
          );
          finalPhotoUri = result.photoUrl;
          photoVerification = { verified: true, photoVerifiedAt: Date.now() };
        } catch (err: unknown) {
          setSaving(false);
          const msg =
            err instanceof Error
              ? err.message
              : "Photo upload failed. Please try again.";
          Alert.alert("Photo not accepted", msg);
          return;
        }
      } else {
        // Already an https:// URL (e.g. a promoted extra photo that was
        // previously uploaded and verified by the server).
        photoVerification = { verified: true, photoVerifiedAt: Date.now() };
      }
    }

    await setProfile({
      ...profile,
      name: name.trim(),
      bio: bio.trim(),
      photoUri: finalPhotoUri,
      socials,
      interests,
      ...photoVerification,
      incomplete:
        profile.incomplete &&
        !(
          name.trim() &&
          finalPhotoUri.trim() &&
          (photoVerification.verified ?? profile.verified)
        )
          ? true
          : undefined,
    });
    setSaving(false);
    setEditing(false);
  };

  const handleSettings = () => {
    setSettingsOpen(true);
  };

  const webBot = Platform.OS === "web" ? 34 : 0;

  // Interpolated border color used by the post-scroll field highlight.
  // Transitions from transparent → primary colour and back.
  const highlightBorderColor = highlightAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["transparent", colors.primary],
  });

  const activeSocials = (
    Object.entries(socials ?? {}) as [SocialPlatform, string][]
  ).filter(([, h]) => h && h.trim());

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <AppHeader
        title={t("appHeader.titleProfile")}
        visibility={{ isVisible, onToggle: toggleVisibility }}
        actions={[
          { icon: "share-2", onPress: () => setShareCardOpen(true) },
          { icon: "grid", onPress: () => setQrOpen(true) },
          { icon: "settings", onPress: handleSettings },
        ]}
      />
      {profile ? (
        <MyQrSheet
          visible={qrOpen}
          onClose={() => setQrOpen(false)}
          profile={profile}
        />
      ) : null}
      {profile ? (
        <ShareCardSheet
          visible={shareCardOpen}
          onClose={() => setShareCardOpen(false)}
          profile={profile}
        />
      ) : null}
      <SettingsSheet
        visible={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />
      <KeyboardAwareScrollView
        ref={scrollViewRef}
        contentContainerStyle={{
          paddingTop: 20,
          paddingBottom: insets.bottom + webBot + 120,
          paddingHorizontal: 20,
          gap: 30,
        }}
        bottomOffset={20}
        keyboardShouldPersistTaps="handled"
      >
        {storeDemo ? (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              padding: 16,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.card,
            }}
          >
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: colors.primary + "15",
              }}
            >
              <Feather
                name={isVisible ? "radio" : "slash"}
                size={18}
                color={colors.primary}
              />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[styles.sectionLabel, { color: colors.foreground }]}>
                {t("settings.visibleOnRadar")}
              </Text>
              <Text style={{ color: colors.mutedForeground, fontSize: 12, lineHeight: 17 }}>
                {t(isVisible ? "settings.visibleOnRadarOn" : "settings.visibleOnRadarOff")}
              </Text>
            </View>
            <Switch
              testID="demo-profile-visibility-toggle"
              value={isVisible}
              onValueChange={() => void toggleVisibility()}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor="#FFFFFF"
              accessibilityRole="switch"
              accessibilityLabel={t("settings.visibleOnRadar")}
            />
          </View>
        ) : null}

        {profileIncomplete ? (() => {
          // step definitions: icon + done flag
          const steps: Array<{ icon: React.ComponentProps<typeof Feather>["name"]; done: boolean }> = [
            { icon: "user",      done: profileSteps[0] },
            { icon: "camera",    done: profileSteps[1] },
            { icon: "file-text", done: profileSteps[2] },
            { icon: "link",      done: profileSteps[3] },
            { icon: "tag",       done: profileSteps[4] },
          ];
          // Derive the first incomplete step index once; reuse it for both the
          // hint text and the onPress scroll/highlight logic so they can never
          // drift out of sync.
          const firstIncomplete = profileSteps.findIndex((done) => !done);
          const hintText = t(getBannerHintKey(firstIncomplete));
          return (
            <Pressable
              onPress={() => {
                setEditing(true);
                // Find the first incomplete step and scroll to the relevant section.
                // steps: 0=name, 1=photo, 2=bio → all inside photoArea
                //        3=socials, 4=interests → their own sections
                const targetKey = getBannerScrollTarget(firstIncomplete);
                const highlightField = getBannerHighlightField(firstIncomplete);
                // Two rAF frames to let the edit-mode re-render settle before scrolling.
                requestAnimationFrame(() => {
                  requestAnimationFrame(() => {
                    scrollViewRef.current?.scrollTo({
                      y: sectionOffsets.current[targetKey],
                      animated: true,
                    });
                    // Wait for the scroll animation to settle, then briefly
                    // highlight the specific target field and auto-focus the
                    // first empty text input. Photo (step 1) and interests
                    // (step 4) are not text fields and are skipped. We derive
                    // the focus target from text-field emptiness independently
                    // of the overall firstIncomplete index so that, e.g., a
                    // user who has a name but no photo still gets the bio
                    // focused if it is the first empty text field.
                    setTimeout(
                      () => {
                        triggerHighlight(highlightField as Parameters<typeof triggerHighlight>[0]);
                        // Ordered: name → bio → first social handle.
                        // Photo (step 1) and interests (step 4) are not text
                        // fields; getBannerFocusTarget returns null for them.
                        // After focusing we also ask KeyboardAwareScrollView to
                        // scroll the input into view so the keyboard doesn't
                        // cover it — the initial scrollTo targets the section
                        // header, which can leave the input hidden behind the
                        // keyboard on smaller screens.
                        const focusTarget = getBannerFocusTarget(profile ?? {});
                        if (focusTarget === "name") {
                          nameInputRef.current?.focus();
                        } else if (focusTarget === "bio") {
                          bioInputRef.current?.focus();
                        } else if (focusTarget === "firstSocial") {
                          firstSocialInputRef.current?.focus();
                        }
                      },
                      350,
                    );
                  });
                });
              }}
              style={({ pressed }) => ({
                backgroundColor: colors.primary + "18",
                borderRadius: 16,
                borderWidth: 1,
                borderColor: colors.primary + "50",
                padding: 16,
                gap: 12,
                opacity: pressed ? 0.82 : 1,
              })}
            >
              {/* Header row */}
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <View
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 8,
                    backgroundColor: colors.primary + "25",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Feather name="user-check" size={14} color={colors.primary} />
                </View>
                <Text
                  style={{
                    fontFamily: "Inter_700Bold",
                    fontSize: 14,
                    color: colors.foreground,
                    flex: 1,
                  }}
                >
                  {t("home.profileBannerTitle")}
                </Text>
                <View
                  style={{
                    backgroundColor: actionColor,
                    borderRadius: 20,
                    paddingHorizontal: 9,
                    paddingVertical: 3,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: "Inter_700Bold",
                      fontSize: 11,
                      color: colors.primaryForeground,
                    }}
                  >
                    {profileScore}/{profileTotal}
                  </Text>
                </View>
              </View>

              {/* Progress bar */}
              <View style={{ flexDirection: "row", gap: 4 }}>
                {profileSteps.map((done, i) => (
                  <View
                    key={i}
                    style={{
                      flex: 1,
                      height: 4,
                      borderRadius: 4,
                      backgroundColor: done ? colors.primary : colors.primary + "28",
                    }}
                  />
                ))}
              </View>

              {/* Step chips */}
              <View style={{ flexDirection: "row", gap: 8 }}>
                {steps.map((s, i) => (
                  <View
                    key={i}
                    style={{
                      flex: 1,
                      aspectRatio: 1,
                      borderRadius: 999,
                      borderWidth: 1.5,
                      borderColor: s.done ? colors.primary : colors.primary + "35",
                      backgroundColor: s.done ? colors.primary + "22" : "transparent",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Feather
                      name={s.icon}
                      size={15}
                      color={s.done ? colors.primary : colors.mutedForeground}
                    />
                  </View>
                ))}
              </View>

              {/* Hint + CTA row */}
              <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
                <Text
                  style={{
                    fontFamily: "Inter_400Regular",
                    fontSize: 12,
                    color: colors.mutedForeground,
                    lineHeight: 17,
                    flex: 1,
                  }}
                >
                  {hintText}
                </Text>
                <Text
                  style={{
                    fontFamily: "Inter_600SemiBold",
                    fontSize: 12,
                    color: colors.primary,
                    flexShrink: 0,
                  }}
                >
                  {t("home.profileBannerCta")}
                </Text>
              </View>
            </Pressable>
          );
        })() : null}

        {/* ── Switch to venue profile (approved owners only) ─────────── */}
        {!venueOwnerLoading && venueOwnerProfile?.isApproved ? (
          <Pressable
            testID="view-venue-page"
            onPress={() =>
              router.push(`/venue/${venueOwnerProfile.placeId}`)
            }
            style={({ pressed }) => [
              styles.businessSwitcher,
              {
                backgroundColor: "transparent",
                borderColor: colors.primary + "50",
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <View
              style={[
                styles.businessSwitcherIcon,
                { backgroundColor: colors.primary + "15" },
              ]}
            >
              <Feather name="eye" size={18} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.businessSwitcherTitle, { color: colors.foreground }]}>
                {venueOwnerProfile.businessName ?? "Your Venue"}
              </Text>
              <Text
                style={[styles.businessSwitcherSub, { color: colors.mutedForeground }]}
                numberOfLines={1}
              >
                View as guests see it
              </Text>
            </View>
            <Feather name="chevron-right" size={20} color={colors.mutedForeground} />
          </Pressable>
        ) : null}

        <View
          style={styles.photoArea}
          onLayout={(e) => { sectionOffsets.current.photo = e.nativeEvent.layout.y; }}
        >
          <Animated.View
            style={{
              borderRadius: 50,
              borderWidth: 2,
              borderColor: highlightTarget === "photo" ? highlightBorderColor : "transparent",
              padding: 1,
            }}
          >
          <Pressable
            onPress={editing ? handleMainPhotoPress : undefined}
            style={styles.photoTarget}
          >
            {PIONEER_DISPLAY_ENABLED && isPioneer && !editing && photoUri ? (
              <GoldShimmerBorder size={90}>
                <Image
                  source={{ uri: photoUri }}
                  style={styles.photoImg}
                  contentFit="cover"
                />
              </GoldShimmerBorder>
            ) : (
              <View
                style={[
                  styles.photoFrame,
                  {
                    backgroundColor: colors.card,
                    borderColor:
                      tier === "pro"
                        ? "#D4AF37"
                        : tier === "plus"
                          ? "#0369A1"
                          : colors.border,
                    borderWidth: tier !== "free" ? 3 : 1,
                  },
                ]}
              >
                {photoUri ? (
                  <Image
                    source={{ uri: photoUri }}
                    style={styles.photoImg}
                    contentFit="cover"
                  />
                ) : (
                  <Feather name="camera" size={28} color={colors.mutedForeground} />
                )}
              </View>
            )}
            {editing ? (
              <View
                style={[
                  styles.editChip,
                  { backgroundColor: actionColor },
                ]}
              >
                <Feather name="edit-2" size={12} color="#FFFFFF" />
              </View>
            ) : null}
          </Pressable>
          </Animated.View>

          {editing ? (
            <Animated.View
              style={{
                width: "100%",
                borderRadius: 16,
                borderWidth: 2,
                borderColor: highlightTarget === "name" ? highlightBorderColor : "transparent",
              }}
            >
              <TextInput
                ref={nameInputRef}
                value={name}
                onChangeText={setName}
                placeholder={t("profile.namePlaceholder")}
                placeholderTextColor={colors.mutedForeground}
                style={[
                  styles.nameInput,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    color: colors.foreground,
                  },
                ]}
              />
            </Animated.View>
          ) : (
            <View style={{ alignItems: "flex-start", gap: 6, flex: 1, minWidth: 0 }}>
              <UserNameHeader
                name={profile?.name ?? ""}
                nameStyle={[styles.name, { color: colors.foreground }]}
                isPioneer={PIONEER_DISPLAY_ENABLED && isPioneer}
                trustScore={trustScore ?? 0}
                isSubscriber={tier !== "free"}
                hasPhoto={!!photoUri}
              />
              {averageRating !== null && averageRating > 0 ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <StarDisplay rating={averageRating} size={14} />
                  <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: colors.mutedForeground }}>
                    {averageRating.toFixed(1)}
                  </Text>
                </View>
              ) : null}
              {meetingHostRating?.reviewCount && meetingHostRating.averageRating != null ? (
                <View
                  testID="profile-meeting-host-rating"
                  style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
                >
                  <StarDisplay rating={meetingHostRating.averageRating} size={14} />
                  <Text style={{ fontFamily: "Inter_500Medium", fontSize: 12, color: colors.mutedForeground }}>
                    {t("tabs.events.hangoutHostRating", {
                      rating: meetingHostRating.averageRating.toFixed(1),
                      count: meetingHostRating.reviewCount,
                    })}
                  </Text>
                </View>
              ) : null}
              {PIONEER_DISPLAY_ENABLED && isPioneer && (
                <Pressable
                  onPress={() => setPioneerModalVisible(true)}
                  style={[
                    styles.pioneerBadge,
                    !isDark && {
                      backgroundColor: "#FFF8E1",
                      borderColor: "#D4AF37",
                    },
                  ]}
                >
                  <Feather
                    name="award"
                    size={11}
                    color={isDark ? "#D4AF37" : "#805B00"}
                  />
                  <Text
                    style={[
                      styles.pioneerBadgeText,
                      !isDark && { color: "#805B00" },
                    ]}
                  >
                    MET PIONEER
                  </Text>
                </Pressable>
              )}
              {PIONEER_DISPLAY_ENABLED ? <Pressable
                onPress={() => setPioneerDashboardVisible(true)}
                style={[
                  styles.pioneerLeaderboardLink,
                  !isDark && { opacity: 1 },
                ]}
              >
                <Feather
                  name="users"
                  size={11}
                  color={isDark ? "#D4AF37" : "#805B00"}
                  style={{ marginRight: 3 }}
                />
                <Text
                  style={[
                    styles.pioneerLeaderboardLinkText,
                    !isDark && { color: "#805B00" },
                  ]}
                >
                  {t("pioneer.leaderboardBtn")}
                </Text>
              </Pressable> : null}
              {PIONEER_DISPLAY_ENABLED && prizeEligible ? (
                <View
                  style={[
                    styles.prizeBadge,
                    !isDark && {
                      backgroundColor: "#FFF8E1",
                      borderColor: "#D4AF37",
                    },
                  ]}
                >
                  <Feather
                    name="gift"
                    size={11}
                    color={isDark ? "#FFD700" : "#805B00"}
                  />
                  <Text
                    style={[
                      styles.prizeBadgeText,
                      !isDark && { color: "#805B00" },
                    ]}
                  >
                    Eligible for Pioneer Monthly Reward
                  </Text>
                </View>
              ) : null}
            </View>
          )}

          {editing ? (
            <Animated.View
              style={{
                width: "100%",
                borderRadius: 16,
                borderWidth: 2,
                borderColor: highlightTarget === "bio" ? highlightBorderColor : "transparent",
              }}
            >
              <TextInput
                ref={bioInputRef}
                value={bio}
                onChangeText={setBio}
                placeholder={t("profile.bioPlaceholder")}
                placeholderTextColor={colors.mutedForeground}
                multiline
                maxLength={120}
                style={[
                  styles.bioInput,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    color: colors.foreground,
                  },
                ]}
              />
            </Animated.View>
          ) : profile?.bio ? (
            <Text style={[styles.bio, { color: colors.mutedForeground }]}>
              {profile.bio}
            </Text>
          ) : null}
        </View>

        <View style={styles.photosSection}>
          <View style={styles.photosHeader}>
            <Text
              style={[styles.sectionLabel, { color: colors.primary }]}
            >
              {t("profile.photos")}
            </Text>
            <Text
              style={[styles.photosCount, { color: colors.mutedForeground }]}
            >
              {1 + extraPhotos.length}
              {tier === "free" ? "" : ` / ${1 + maxExtras}`}
            </Text>
          </View>
          <View style={styles.photosGrid}>
            <View
              style={[
                styles.photoTile,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.primary,
                },
              ]}
            >
              {profile?.photoUri ? (
                <Image
                  source={{ uri: profile.photoUri }}
                  style={styles.photoTileImg}
                  contentFit="cover"
                />
              ) : null}
              <View
                style={[
                  styles.photoTileBadge,
                  { backgroundColor: actionColor },
                ]}
              >
                <Text style={styles.photoTileBadgeText}>{t("profile.photoMain")}</Text>
              </View>
            </View>

            {extraPhotos.map((uri) => (
              <Pressable
                key={uri}
                onPress={() => setPhotoMenuFor(uri)}
                style={({ pressed }) => [
                  styles.photoTile,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Image
                  source={{ uri }}
                  style={styles.photoTileImg}
                  contentFit="cover"
                />
              </Pressable>
            ))}

            {tier === "free" ? (
              <Pressable
                onPress={handleAddExtra}
                style={({ pressed }) => [
                  styles.photoTile,
                  styles.photoTileAdd,
                  {
                    backgroundColor: colors.muted,
                    borderColor: colors.border,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                <Feather name="lock" size={20} color={colors.mutedForeground} />
                <Text
                  style={[
                    styles.photoTileLockText,
                    { color: colors.mutedForeground },
                  ]}
                >
                  {t("profile.photoLockPlus")}
                </Text>
              </Pressable>
            ) : canAddMore ? (
              <Pressable
                onPress={handleAddExtra}
                style={({ pressed }) => [
                  styles.photoTile,
                  styles.photoTileAdd,
                  {
                    backgroundColor: colors.muted,
                    borderColor: colors.border,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                <Feather name="plus" size={22} color={colors.foreground} />
                <Text
                  style={[
                    styles.photoTileAddText,
                    { color: colors.foreground },
                  ]}
                >
                  {t("profile.photoAdd")}
                </Text>
              </Pressable>
            ) : null}
          </View>
          {tier === "free" ? (
            <Text
              style={[styles.photosHint, { color: colors.mutedForeground }]}
            >
              {t("profile.photosHintFree")}
            </Text>
          ) : !canAddMore ? (
            <Text
              style={[styles.photosHint, { color: colors.mutedForeground }]}
            >
              {tier === "plus"
                ? t("profile.photosHintLimitPlus")
                : t("profile.photosHintLimitPro")}
            </Text>
          ) : null}
        </View>

        {__DEV__ && !storeDemo ? (
          <View style={{ gap: 8, marginTop: 8 }}>
            <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>
              DEV: Tier override
            </Text>
            {(["free", "plus", "pro"] as const).map((t2) => (
              <Pressable
                key={t2}
                onPress={() =>
                  api
                    .devSetTier({ uid: authedUid ?? "" }, { tier: t2 })
                    .then(() => Alert.alert("Dev", `Tier set to ${t2}`))
                    .catch((e: unknown) =>
                      Alert.alert("Error", e instanceof Error ? e.message : String(e)),
                    )
                }
                style={[
                  styles.upgradeBanner,
                  { backgroundColor: "transparent", borderColor: colors.border },
                ]}
              >
                <Text style={{ color: colors.foreground, fontFamily: "Inter_500Medium" }}>
                  Set tier: {t2}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        <View onLayout={(e) => { sectionOffsets.current.socials = e.nativeEvent.layout.y; }}>
          {editing ? (
            <View style={{ gap: 12 }}>
              <Animated.View
                style={{
                  borderRadius: 8,
                  borderWidth: 2,
                  borderColor: highlightTarget === "socials" ? highlightBorderColor : "transparent",
                  alignSelf: "flex-start",
                  paddingHorizontal: 4,
                }}
              >
                <Text style={[styles.sectionLabel, { color: colors.primary }]}>
                  {t("profile.socialHandles")}
                </Text>
              </Animated.View>
              {SOCIAL_FIELDS.map((f, idx) => (
                <View key={f.key} style={styles.field}>
                  <Text style={[styles.subLabel, { color: colors.mutedForeground }]}>
                    {t(f.labelKey)}
                  </Text>
                  <TextInput
                    ref={idx === 0 ? firstSocialInputRef : undefined}
                    value={socials[f.key] ?? ""}
                    onChangeText={(v) =>
                      setSocials((prev) => ({ ...prev, [f.key]: v }))
                    }
                    placeholder={t("socials.placeholder")}
                    autoCapitalize="none"
                    placeholderTextColor={colors.mutedForeground}
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.card,
                        borderColor: colors.border,
                        color: colors.foreground,
                      },
                    ]}
                  />
                </View>
              ))}
            </View>
          ) : (
            <View>
              {activeSocials.length === 0 ? (
                <Text
                  style={[
                    styles.emptySocials,
                    { color: colors.mutedForeground },
                  ]}
                >
                  {t("profile.noSocials")}
                </Text>
              ) : (
                activeSocials.map(([platform, handle]) => (
                  <SocialLinkRow
                    key={platform}
                    platform={platform}
                    handle={handle}
                  />
                ))
              )}
            </View>
          )}
        </View>

        {/* Interests section */}
        <View
          style={[styles.divider, { backgroundColor: colors.border }]}
        />
        <View onLayout={(e) => { sectionOffsets.current.interests = e.nativeEvent.layout.y; }}>
        {editing ? (
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={[styles.sectionLabel, { color: colors.primary }]}>
                {t("encounter.interestsLabel")}
              </Text>
              <Text style={[styles.subLabel, { color: colors.mutedForeground }]}>
                {interests.length}/{MAX_INTERESTS}
              </Text>
            </View>
            {interests.length > 0 ? (
              <SortableChips
                items={interests}
                onReorder={handleInterestsReorder}
                showDragHint={showDragHint && interests.length > 1}
                dragHintLabel={t("onboarding.dragReorderHint")}
                renderChip={(tag, isPlaceholder) => (
                  <Pressable
                    onPress={
                      isPlaceholder
                        ? undefined
                        : () => setInterests((prev) => prev.filter((i) => i !== tag))
                    }
                    style={({ pressed }) => [
                      styles.interestChip,
                      {
                        backgroundColor: actionColor,
                        borderColor: actionColor,
                        opacity: isPlaceholder ? 0.3 : pressed ? 0.75 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.interestChipText,
                        { color: isPlaceholder ? "transparent" : "#FFFFFF" },
                      ]}
                    >
                      {t(`interestLabels.${tag.toLowerCase()}`)}
                    </Text>
                    {!isPlaceholder && (
                      <Feather name="x" size={12} color="#FFFFFF" style={{ marginLeft: 4 }} />
                    )}
                  </Pressable>
                )}
              />
            ) : null}
            <Animated.View
              style={{
                borderRadius: 14,
                borderWidth: 2,
                borderColor: highlightTarget === "interests" ? highlightBorderColor : "transparent",
              }}
            >
              <TextInput
                value={interestSearch}
                onChangeText={setInterestSearch}
                placeholder={t("onboarding.interestsSearchPlaceholder")}
                placeholderTextColor={colors.mutedForeground}
                autoCapitalize="none"
                autoCorrect={false}
                clearButtonMode="while-editing"
                style={[
                  styles.searchInput,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    color: colors.foreground,
                  },
                ]}
              />
            </Animated.View>
            <View style={styles.interestsGrid}>
              {ALL_INTERESTS.filter((tag) => {
                if (interests.includes(tag)) return false;
                const query = interestSearch.trim().toLocaleLowerCase(lang);
                if (!query) return true;
                return (
                  tag.toLocaleLowerCase(lang).includes(query) ||
                  t(`interestLabels.${tag.toLowerCase()}`).toLocaleLowerCase(lang).includes(query)
                );
              }).map((tag) => (
                <Pressable
                  key={tag}
                  onPress={() => {
                    if (interests.length < MAX_INTERESTS) {
                      setInterests((prev) => [...prev, tag]);
                    }
                  }}
                  style={({ pressed }) => [
                    styles.interestChip,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.border,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.interestChipText,
                      { color: colors.foreground },
                    ]}
                  >
                    {t(`interestLabels.${tag.toLowerCase()}`)}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : interests.length > 0 ? (
          <View style={{ gap: 10 }}>
            <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>
              {t("encounter.interestsLabel")}
            </Text>
            <View style={styles.interestsGrid}>
              {interests.map((tag) => (
                <View
                  key={tag}
                  style={[
                    styles.interestChip,
                    styles.interestChipReadOnly,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.interestChipText, { color: colors.foreground }]}>
                    {t(`interestLabels.${tag.toLowerCase()}`)}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}
        </View>

        <View style={{ gap: 12, marginTop: 12 }}>
          {editing ? (
            <>
              <PrimaryButton
                label={t("profile.saveChanges")}
                onPress={handleSave}
                loading={saving}
                disabled={!photoUri || !name.trim()}
              />
              <PrimaryButton
                label={t("profile.cancelBtn")}
                variant="ghost"
                onPress={() => setEditing(false)}
              />
            </>
          ) : (
            <PrimaryButton
              label={t("profile.editProfileBtn")}
              variant="secondary"
              onPress={() => setEditing(true)}
            />
          )}
        </View>

        {!editing ? (
          <>
            <View
              style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}
              testID="profile-metric-circles"
            >
              <TrophyCase
                trophies={myTrophies}
                loading={myTrophiesLoading}
                isPublic={profile?.rewardsPublic ?? true}
                onChangePublic={async (isPublic) => {
                  if (profile) await setProfile({ ...profile, rewardsPublic: isPublic });
                }}
              />
              <ProfileMetricCircle
                label={t("trustScore.label")}
                value={trustScore === null ? "—" : String(trustScore)}
                icon="shield"
                progress={
                  trustScore === null
                    ? null
                    : Math.max(0, Math.min(100, trustScore))
                }
                onPress={() => setActiveProfileMetric("trustScore")}
                testID="profile-trust-score"
              />
              <ProfileMetricCircle
                label={t("verifiedExplorer.title")}
                value={explorerProgress === null ? "—" : `${explorerProgress}%`}
                icon="compass"
                progress={explorerProgress}
                onPress={() => setActiveProfileMetric("verifiedExplorer")}
                testID="verified-explorer-progress"
              />
            </View>
            {tier === "free" ? (
              <Pressable
                onPress={() => setUpgradeModalVisible(true)}
                style={[
                  styles.upgradeBanner,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <View style={styles.upgradeBannerLeft}>
                  <Feather name="zap" size={18} color="#F5B700" />
                  <View style={{ gap: 1 }}>
                    <Text style={[styles.upgradeBannerTitle, { color: colors.foreground }]}>
                      {t("subscription.upgradeBanner")}
                    </Text>
                    <Text style={[styles.upgradeBannerSub, { color: colors.mutedForeground }]}>
                      {t("subscription.upgradeBannerSub")}
                    </Text>
                  </View>
                </View>
                <Feather name="chevron-right" size={16} color={colors.mutedForeground} />
              </Pressable>
            ) : null}
          </>
        ) : null}

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            backgroundColor: "transparent",
            borderTopWidth: StyleSheet.hairlineWidth,
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderColor: colors.border,
            borderRadius: 0,
            paddingHorizontal: 0,
            paddingVertical: 14,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Feather name={isDark ? "moon" : "sun"} size={16} color={colors.primary} />
            <Text
              style={{
                fontFamily: "Inter_500Medium",
                fontSize: 15,
                color: colors.foreground,
              }}
            >
              {isDark ? "Dark Theme" : "Bright Theme"}
            </Text>
          </View>
          <Switch
            value={isDark}
            onValueChange={toggleTheme}
            trackColor={{ false: colors.muted, true: colors.primary }}
            thumbColor="#FFFFFF"
            ios_backgroundColor={colors.muted}
          />
        </View>
      </KeyboardAwareScrollView>

      <PhotoVerifier
        visible={pendingPhotoUri !== null}
        uri={pendingPhotoUri}
        onCancel={() => setPendingPhotoUri(null)}
        onVerified={handlePhotoVerified}
      />

      <ActionSheet
        visible={photoMenuFor !== null}
        onClose={() => setPhotoMenuFor(null)}
        title={t("profile.photoMenuTitle")}
        message={t("profile.photoMenuMessage")}
        actions={[
          {
            label: t("profile.photoSetMain"),
            onPress: () => {
              if (photoMenuFor) handlePromoteExtra(photoMenuFor);
            },
          },
          {
            label: t("profile.photoRemove"),
            destructive: true,
            onPress: () => {
              if (photoMenuFor) handleRemoveExtra(photoMenuFor);
            },
          },
        ]}
      />

      <SubscriptionModal
        visible={upgradeModalVisible}
        onDismiss={() => setUpgradeModalVisible(false)}
      />

      <ProfileMetricDetailsModal
        metric={activeProfileMetric}
        onClose={() => setActiveProfileMetric(null)}
        trustScore={trustScore}
        reviewSummary={reviewSummary}
        explorer={explorer ?? null}
        explorerLoading={explorerQuery.isLoading}
      />

      {PIONEER_DISPLAY_ENABLED ? (
        <PioneerModal
          visible={pioneerModalVisible}
          onClose={() => setPioneerModalVisible(false)}
        />
      ) : null}

      {PIONEER_DISPLAY_ENABLED ? (
        <PioneerDashboard
          visible={pioneerDashboardVisible}
          onClose={() => setPioneerDashboardVisible(false)}
        />
      ) : null}
    </View>
  );
}

function ProfileMetricCircle({
  label,
  value,
  icon,
  progress,
  onPress,
  testID,
}: {
  label: string;
  value: string;
  icon: React.ComponentProps<typeof Feather>["name"];
  progress: number | null;
  onPress: () => void;
  testID: string;
}) {
  const colors = useColors();
  const size = 72;
  const center = size / 2;
  const radius = 30;
  const circumference = 2 * Math.PI * radius;
  const clampedProgress = Math.max(0, Math.min(100, progress ?? 0));

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        { flex: 1, minWidth: 0, alignItems: "center", gap: 6 },
        { opacity: pressed ? 0.72 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] },
      ]}
      testID={testID}
      accessibilityLabel={`${label}: ${value}`}
      accessibilityHint={label}
    >
      <View
        style={{
          width: size,
          height: size,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <Circle
            cx={center}
            cy={center}
            r={radius}
            stroke={colors.border}
            strokeWidth={3}
            fill="none"
          />
          <Circle
            cx={center}
            cy={center}
            r={radius}
            stroke={colors.primary}
            strokeWidth={3}
            strokeLinecap="round"
            strokeDasharray={[
              (circumference * clampedProgress) / 100,
              circumference,
            ]}
            rotation={-90}
            originX={center}
            originY={center}
            fill="none"
          />
        </Svg>
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            alignItems: "center",
            justifyContent: "center",
            gap: 1,
          }}
        >
          <Feather name={icon} size={13} color={colors.primary} />
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={{
              color: colors.foreground,
              fontFamily: "Inter_700Bold",
              fontSize: 15,
              maxWidth: 54,
            }}
          >
            {value}
          </Text>
        </View>
      </View>
      <Text
        numberOfLines={2}
        style={{
          minHeight: 28,
          textAlign: "center",
          color: colors.mutedForeground,
          fontFamily: "Inter_500Medium",
          fontSize: 10,
          lineHeight: 13,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function ProfileMetricDetailsModal({
  metric,
  onClose,
  trustScore,
  reviewSummary,
  explorer,
  explorerLoading,
}: {
  metric: "trustScore" | "verifiedExplorer" | null;
  onClose: () => void;
  trustScore: number | null;
  reviewSummary: ReviewSummary | null;
  explorer: {
    isVerifiedExplorer: boolean;
    distinctVenues: number;
    positiveMeetingReviews: number;
    requirements: {
      distinctVenues: number;
      positiveMeetingReviews: number;
    };
  } | null;
  explorerLoading: boolean;
}) {
  const colors = useColors();
  const { t } = useT();
  const insets = useSafeAreaInsets();

  const isExplorer = metric === "verifiedExplorer";
  const title = isExplorer ? t("verifiedExplorer.title") : t("trustScore.label");

  return (
    <Modal
      visible={metric !== null}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={[styles.profileMetricModalBackdrop, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
        <Pressable
          style={StyleSheet.absoluteFillObject}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t("common.close")}
          testID="profile-metric-modal-backdrop"
        />
        <View
          style={[
            styles.profileMetricModalCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
          onStartShouldSetResponder={() => true}
          accessibilityViewIsModal
        >
          <View style={[styles.profileMetricModalHeader, { borderBottomColor: colors.border }]}>
            <View style={[styles.profileMetricModalIcon, { backgroundColor: colors.primarySoft }]}>
              <Feather
                name={isExplorer ? "compass" : "shield"}
                size={18}
                color={colors.primary}
              />
            </View>
            <Text style={[styles.profileMetricModalTitle, { color: colors.foreground }]}>
              {title}
            </Text>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={t("common.close")}
              testID="profile-metric-modal-close"
              style={styles.profileMetricModalClose}
            >
              <Feather name="x" size={20} color={colors.mutedForeground} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.profileMetricModalScroll}
            contentContainerStyle={styles.profileMetricModalContent}
            showsVerticalScrollIndicator={false}
          >
            {isExplorer ? (
              explorerLoading ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <>
                  <Text style={[styles.profileMetricModalDescription, { color: colors.mutedForeground }]}>
                    {t("verifiedExplorer.description")}
                  </Text>
                  {explorer ? (
                    explorer.isVerifiedExplorer ? (
                      <View
                        style={[
                          styles.explorerUnlocked,
                          { backgroundColor: colors.primarySoft, borderColor: colors.border },
                        ]}
                      >
                        <Feather name="check-circle" size={20} color={colors.primary} />
                        <Text style={[styles.explorerUnlockedText, { color: colors.foreground }]}>
                          {t("verifiedExplorer.unlocked")}
                        </Text>
                      </View>
                    ) : (
                      <View style={{ gap: 18 }}>
                        <ExplorerProgressRow
                          label={t("verifiedExplorer.venues")}
                          value={explorer.distinctVenues}
                          goal={explorer.requirements.distinctVenues}
                        />
                        <ExplorerProgressRow
                          label={t("verifiedExplorer.positiveMeetings")}
                          value={explorer.positiveMeetingReviews}
                          goal={explorer.requirements.positiveMeetingReviews}
                        />
                      </View>
                    )
                  ) : (
                    <Text style={[styles.profileMetricModalDescription, { color: colors.mutedForeground }]}>
                      {t("verifiedExplorer.progress")}
                    </Text>
                  )}
                </>
              )
            ) : (
              <>
                <View style={[styles.trustScoreHero, { backgroundColor: colors.primarySoft }]}>
                  <Text style={[styles.trustScoreNumber, { color: colors.primary }]}>
                    {trustScore === null ? "—" : trustScore}
                  </Text>
                  <Text style={[styles.trustScoreLabel, { color: colors.mutedForeground }]}>
                    {t("trustScore.label")}
                  </Text>
                </View>
                <ReputationRadar
                  summary={reviewSummary}
                  showHeading={false}
                  compact
                />
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function ExplorerProgressRow({
  label,
  value,
  goal,
}: {
  label: string;
  value: number;
  goal: number;
}) {
  const colors = useColors();
  const progress = goal > 0 ? Math.min(1, value / goal) : 0;

  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <Text style={[styles.explorerProgressLabel, { color: colors.foreground }]}>
          {label}
        </Text>
        <Text style={[styles.explorerProgressValue, { color: colors.mutedForeground }]}>
          {value} / {goal}
        </Text>
      </View>
      <View style={[styles.explorerProgressTrack, { backgroundColor: colors.muted }]}>
        <View
          style={[
            styles.explorerProgressFill,
            { backgroundColor: colors.primary, width: `${Math.round(progress * 100)}%` },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  profileMetricModalBackdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    backgroundColor: "rgba(0,0,0,0.42)",
  },
  profileMetricModalCard: {
    width: "100%",
    maxWidth: 420,
    maxHeight: "82%",
    borderRadius: 22,
    borderWidth: 1,
    overflow: "hidden",
  },
  profileMetricModalHeader: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingHorizontal: 18,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  profileMetricModalIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  profileMetricModalTitle: {
    flex: 1,
    fontFamily: "Inter_600SemiBold",
    fontSize: 17,
  },
  profileMetricModalClose: {
    padding: 4,
  },
  profileMetricModalScroll: {
    flexShrink: 1,
  },
  profileMetricModalContent: {
    padding: 18,
    gap: 16,
  },
  profileMetricModalDescription: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 20,
  },
  trustScoreHero: {
    minHeight: 112,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    gap: 2,
  },
  trustScoreNumber: {
    fontFamily: "Inter_700Bold",
    fontSize: 38,
    lineHeight: 44,
  },
  trustScoreLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 13,
  },
  explorerUnlocked: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  explorerUnlockedText: {
    flex: 1,
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
  },
  explorerProgressLabel: {
    flex: 1,
    fontFamily: "Inter_500Medium",
    fontSize: 14,
  },
  explorerProgressValue: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    fontVariant: ["tabular-nums"],
  },
  explorerProgressTrack: {
    height: 8,
    borderRadius: 4,
    overflow: "hidden",
  },
  explorerProgressFill: {
    height: "100%",
    borderRadius: 4,
  },
  photoArea: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 12, rowGap: 14 },
  photoTarget: { position: "relative" },
  photoFrame: {
    width: 90,
    height: 90,
    borderRadius: 45,
    borderWidth: 1,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  photoImg: { width: "100%", height: "100%" },
  editChip: {
    position: "absolute",
    bottom: 4,
    right: 4,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  name: {
    fontFamily: "serif",
    fontWeight: "400",
    fontSize: 26,
    marginTop: 4,
  },
  pioneerBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    backgroundColor: "rgba(212,175,55,0.12)",
    borderWidth: 1,
    borderColor: "#D4AF37",
  },
  pioneerBadgeText: {
    fontFamily: "Inter_700Bold",
    fontSize: 10,
    letterSpacing: 1.5,
    color: "#D4AF37",
    textTransform: "uppercase",
  },
  pioneerLeaderboardLink: {
    paddingVertical: 2,
  },
  pioneerLeaderboardLinkText: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
    color: "#D4AF37",
    opacity: 0.8,
  },
  prizeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    backgroundColor: "rgba(255,215,0,0.10)",
    borderWidth: 1,
    borderColor: "#FFD700",
  },
  prizeBadgeText: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
    color: "#FFD700",
  },
  bio: {
    fontFamily: "serif",
    fontSize: 15,
    textAlign: "left",
    lineHeight: 20,
    width: "100%",
  },
  nameInput: {
    height: 50,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    fontFamily: "Inter_700Bold",
    fontSize: 18,
    marginTop: 4,
    minWidth: 0,
    width: "100%",
    textAlign: "left",
  },
  bioInput: {
    minHeight: 70,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 14,
    borderRadius: 14,
    borderWidth: 1,
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    minWidth: 0,
    width: "100%",
    textAlign: "left",
    textAlignVertical: "top",
  },
  divider: { height: 1 },
  photosSection: { gap: 10 },
  photosHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  photosCount: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
  },
  photosGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  upgradeBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderRadius: 0,
    paddingVertical: 13,
    paddingHorizontal: 2,
  },
  upgradeBannerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  upgradeBannerTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
  },
  upgradeBannerSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    marginTop: 1,
  },
  photoTile: {
    width: 82,
    height: 96,
    borderRadius: 4,
    borderWidth: 0,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  photoTileImg: { width: "100%", height: "100%" },
  photoTileBadge: {
    position: "absolute",
    bottom: 4,
    left: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  photoTileBadgeText: {
    fontFamily: "Inter_700Bold",
    fontSize: 9,
    color: "#FFFFFF",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  photoTileAdd: { gap: 4, borderStyle: "dashed" },
  photoTileAddText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
  },
  photoTileLockText: {
    fontFamily: "Inter_700Bold",
    fontSize: 10,
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  photosHint: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    lineHeight: 16,
  },
  sectionLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  emptySocials: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    textAlign: "center",
    paddingVertical: 16,
  },
  searchInput: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: 1,
    fontFamily: "Inter_400Regular",
    fontSize: 14,
  },
  interestsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  interestChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1.5,
    flexDirection: "row",
    alignItems: "center",
  },
  interestChipReadOnly: {
    borderWidth: 1,
  },
  interestChipText: {
    fontFamily: "Inter_500Medium",
    fontSize: 13,
  },
  field: { gap: 6 },
  subLabel: { fontFamily: "Inter_400Regular", fontSize: 12 },
  input: {
    height: 50,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    fontFamily: "Inter_500Medium",
    fontSize: 15,
  },
  businessSwitcher: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderRadius: 0,
    paddingVertical: 13,
    paddingHorizontal: 2,
  },
  businessSwitcherIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  businessSwitcherTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
  },
  businessSwitcherSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
});

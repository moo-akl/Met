import { Feather } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Image } from "expo-image";
import {
  blockDatingUser,
  DatingCandidate,
  DatingProfileState,
  activateDatingSpotlight,
  getDatingLikes,
  getDatingRecentPasses,
  getDatingCandidates,
  getGetDatingProfileQueryKey,
  getGetDatingMatchesQueryKey,
  reportDatingUser,
  swipeDatingCandidate,
  undoLatestDatingPass,
  updateDatingStatus,
  useGetDatingProfile,
} from "@workspace/api-client-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Location from "expo-location";
import { LinearGradient } from "expo-linear-gradient";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import {
  Stack,
  useFocusEffect,
  useLocalSearchParams,
  useRouter,
} from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AppState,
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Reanimated from "react-native-reanimated";

import { Avatar } from "@/components/Avatar";
import { AppHeader } from "@/components/AppHeader";
import { DatingMissedMatchAlert } from "@/components/DatingMissedMatchAlert";
import { DatingUndoBar } from "@/components/DatingUndoBar";
import { DatingFullProfileModal } from "@/components/DatingFullProfileModal";
import { DatingTrustScore } from "@/components/DatingTrustScore";
import { SettingsSheet } from "@/components/SettingsSheet";
import { useApp } from "@/contexts/AppContext";
import { useColors } from "@/hooks/useColors";
import { api } from "@/lib/api/client";
import { useT } from "@/lib/i18n";
import {
  buildDatingLikeLimitMessage,
  getDatingLikeLimitButtons,
  isDatingLikeLimitReached,
} from "@/lib/datingLikeLimit";
import {
  DATING_CANDIDATES_QUERY_KEY,
  DATING_LIKES_QUERY_KEY,
  DATING_RECENT_PASSES_QUERY_KEY,
  clearDatingLikesCache,
  refreshDatingQueries,
  updateDatingCandidateCache,
  withoutPendingDatingCandidates,
} from "@/lib/datingQueries";

const DATING_PASS_UNDO_WINDOW_MS = 10 * 60_000;
const MISSED_MATCH_ALERT_MS = 5_000;
type DatingReportReason = Parameters<typeof reportDatingUser>[0]["reason"];
const REPORT_REASONS: DatingReportReason[] = [
  "inappropriate",
  "harassment",
  "spam",
  "underage",
  "other",
];

function DatingScreen() {
  const colors = useColors();
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const routeParams = useLocalSearchParams<{
    open?: string | string[];
    openSettings?: string | string[];
    notificationStatus?: string | string[];
  }>();
  const { t, lang } = useT();
  const { authedUid } = useApp();
  const queryClient = useQueryClient();
  const [permission, requestPermission] = Location.useForegroundPermissions();
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [profileSettingsOpen, setProfileSettingsOpen] = useState(false);
  const [openDatingProfileOnOpen, setOpenDatingProfileOnOpen] = useState(false);
  const [openDatingSectionOnOpen, setOpenDatingSectionOnOpen] = useState(false);
  const [activeOverlay, setActiveOverlay] = useState<"likes" | "passes" | null>(
    null,
  );
  const [profilePreviewCandidate, setProfilePreviewCandidate] =
    useState<DatingCandidate | null>(null);
  const [matchedCandidate, setMatchedCandidate] = useState<DatingCandidate | null>(null);
  const [reportingCandidate, setReportingCandidate] = useState<DatingCandidate | null>(null);
  const [reportReason, setReportReason] = useState<DatingReportReason>("inappropriate");
  const [reportDetails, setReportDetails] = useState("");
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);
  const [isSubmittingSwipe, setIsSubmittingSwipe] = useState(false);
  const [pendingSwipeIds, setPendingSwipeIds] = useState<Set<string>>(new Set());
  const [showMissedMatch, setShowMissedMatch] = useState(false);
  const [lastPassedCandidate, setLastPassedCandidate] = useState<{
    candidate: DatingCandidate;
    expiresAt: number;
  } | null>(null);
  const [isUndoingPass, setIsUndoingPass] = useState(false);
  const autoLocationAttemptedRef = useRef(false);
  const locationInFlightRef = useRef(false);
  const pendingSwipeIdsRef = useRef<Set<string>>(new Set());
  const pendingLikeCountRef = useRef(0);
  const handledNotificationRouteRef = useRef<string | null>(null);
  const datingSetupAttemptedUidRef = useRef<string | null>(null);

  useEffect(() => {
    const open = Array.isArray(routeParams.open)
      ? routeParams.open[0]
      : routeParams.open;
    const notificationStatus = Array.isArray(routeParams.notificationStatus)
      ? routeParams.notificationStatus[0]
      : routeParams.notificationStatus;
    const openSettings = Array.isArray(routeParams.openSettings)
      ? routeParams.openSettings[0]
      : routeParams.openSettings;
    const routeKey = `${open ?? ""}:${notificationStatus ?? ""}:${openSettings ?? ""}`;
    if (
      routeKey === ":" ||
      handledNotificationRouteRef.current === routeKey
    ) {
      return;
    }
    handledNotificationRouteRef.current = routeKey;
    if (open === "likes") setActiveOverlay("likes");
    if (
      openSettings === "photoVerification" ||
      openSettings === "governmentIdVerification"
    ) {
      setProfileSettingsOpen(true);
      setOpenDatingSectionOnOpen(true);
    }
    if (notificationStatus === "unavailable") {
      Alert.alert(t("common.error"), t("dating.notificationUnavailable"));
    }
    router.setParams({
      open: undefined,
      openSettings: undefined,
      notificationStatus: undefined,
    });
  }, [
    routeParams.open,
    routeParams.openSettings,
    routeParams.notificationStatus,
    router,
    t,
  ]);

  const profileQuery = useGetDatingProfile({
    query: {
      queryKey: [...getGetDatingProfileQueryKey(), authedUid ?? "signed-out"],
      enabled: !!authedUid,
      staleTime: 60_000,
    },
  });
  const datingProfile = profileQuery.data;

  useEffect(() => {
    if (
      !authedUid ||
      profileQuery.isPending ||
      profileQuery.isError ||
      !datingProfile ||
      datingProfile.hasProfile ||
      routeParams.open ||
      routeParams.openSettings ||
      routeParams.notificationStatus ||
      datingSetupAttemptedUidRef.current === authedUid
    ) {
      return;
    }

    datingSetupAttemptedUidRef.current = authedUid;
    let cancelled = false;
    const key = `met:datingSetupSeen:v1:${authedUid}`;
    void AsyncStorage.getItem(key)
      .then(async (seen) => {
        if (seen === "1" || cancelled) return;
        await AsyncStorage.setItem(key, "1");
        if (cancelled) return;
        setOpenDatingSectionOnOpen(false);
        setOpenDatingProfileOnOpen(true);
        setProfileSettingsOpen(true);
      })
      .catch(() => {
        // Still guide the user into setup if local storage is unavailable.
        if (cancelled) return;
        setOpenDatingSectionOnOpen(false);
        setOpenDatingProfileOnOpen(true);
        setProfileSettingsOpen(true);
      });

    return () => {
      cancelled = true;
    };
  }, [
    authedUid,
    datingProfile,
    profileQuery.isError,
    profileQuery.isPending,
    routeParams.notificationStatus,
    routeParams.open,
    routeParams.openSettings,
  ]);
  const canAccessLikesYou = Boolean(
    authedUid &&
      datingProfile?.hasProfile &&
      datingProfile.isActive &&
      (datingProfile.tier === "plus" || datingProfile.tier === "pro"),
  );
  useFocusEffect(
    useCallback(() => {
      if (authedUid) {
        clearDatingLikesCache(queryClient);
        void profileQuery.refetch();
      }
      return undefined;
    }, [authedUid, profileQuery.refetch, queryClient]),
  );
  useEffect(() => {
    if (
      datingProfile?.tier !== "free" ||
      datingProfile.likesRemaining !== 0 ||
      !datingProfile.likesResetAt
    ) {
      return;
    }
    const resetAt = Date.parse(datingProfile.likesResetAt);
    const delay = resetAt - Date.now();
    if (!Number.isFinite(resetAt) || delay <= 0) return;

    const timeout = setTimeout(() => {
      void profileQuery.refetch();
    }, delay + 1000);
    return () => clearTimeout(timeout);
  }, [
    datingProfile?.likesRemaining,
    datingProfile?.likesResetAt,
    datingProfile?.tier,
    profileQuery.refetch,
  ]);

  const candidatesQuery = useQuery({
    queryKey: [
      ...DATING_CANDIDATES_QUERY_KEY,
      authedUid,
      coords?.lat,
      coords?.lng,
    ],
    queryFn: async () =>
      withoutPendingDatingCandidates(
        await getDatingCandidates({ lat: coords!.lat, lng: coords!.lng }),
        pendingSwipeIdsRef.current,
      ),
    enabled: !!datingProfile?.isActive && !!coords && !!authedUid,
    staleTime: 60_000,
  });
  const recentPassesQuery = useQuery({
    queryKey: [...DATING_RECENT_PASSES_QUERY_KEY, authedUid],
    queryFn: () => getDatingRecentPasses(),
    enabled:
      !!datingProfile?.hasProfile &&
      datingProfile.isActive &&
      (datingProfile.tier === "plus" || datingProfile.tier === "pro") &&
      !!coords &&
      candidatesQuery.isSuccess,
    staleTime: 30_000,
  });
  const likesYouQuery = useQuery({
    queryKey: [...DATING_LIKES_QUERY_KEY, authedUid],
    queryFn: () => getDatingLikes(),
    enabled: canAccessLikesYou,
    staleTime: 30_000,
  });
  useEffect(() => {
    if (!canAccessLikesYou) clearDatingLikesCache(queryClient);
  }, [canAccessLikesYou, queryClient]);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active" || !authedUid) return;
      clearDatingLikesCache(queryClient);
      void profileQuery.refetch();
    });
    return () => subscription.remove();
  }, [authedUid, profileQuery.refetch, queryClient]);

  useEffect(() => {
    if (!lastPassedCandidate) return;
    const remainingMs = lastPassedCandidate.expiresAt - Date.now();
    if (remainingMs <= 0) {
      setLastPassedCandidate(null);
      return;
    }
    const timeout = setTimeout(() => setLastPassedCandidate(null), remainingMs);
    return () => clearTimeout(timeout);
  }, [lastPassedCandidate]);

  const statusMutation = useMutation({
    mutationFn: (input: Parameters<typeof updateDatingStatus>[0]) =>
      updateDatingStatus(input),
    onSuccess: async () => {
      setCoords(null);
      await refreshDatingQueries(queryClient, { profile: true });
    },
    onError: () => Alert.alert(t("common.error"), t("common.tryAgain")),
  });
  const loadLocation = useCallback(async () => {
    if (locationInFlightRef.current) return;
    locationInFlightRef.current = true;
    setLocationError(null);
    setIsLocating(true);
    try {
      let granted = permission?.granted === true;
      if (!granted) {
        if (permission?.status === "denied" && !permission.canAskAgain) {
          setLocationError(t("dating.locationDenied"));
          return;
        }
        const result = await requestPermission();
        granted = result.granted;
      }
      if (!granted) {
        setLocationError(t("dating.locationDenied"));
        return;
      }
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setCoords({
        lat: position.coords.latitude,
        lng: position.coords.longitude,
      });
    } catch {
      setLocationError(t("common.tryAgain"));
    } finally {
      setIsLocating(false);
      locationInFlightRef.current = false;
    }
  }, [permission, requestPermission, t]);

  useFocusEffect(
    useCallback(() => {
      if (!datingProfile?.isActive) return undefined;
      if (permission?.granted || !autoLocationAttemptedRef.current) {
        autoLocationAttemptedRef.current = true;
        void loadLocation();
      }
      return undefined;
    }, [datingProfile?.isActive, permission?.granted, loadLocation]),
  );

  const openPaywall = useCallback(() => {
    router.push("/paywall");
  }, [router]);
  const showLikeLimit = useCallback(
    (resetAt = datingProfile?.likesResetAt) => {
      const body = buildDatingLikeLimitMessage(
        t("dating.likesLimitBody"),
        resetAt,
        lang,
        (localDateTime) => t("dating.likesResetAt", { time: localDateTime }),
      );
      Alert.alert(
        t("dating.likesLimitTitle"),
        body,
        getDatingLikeLimitButtons(
          t("common.notNow"),
          t("common.upgrade"),
          openPaywall,
        ),
      );
    },
    [datingProfile?.likesResetAt, lang, openPaywall, t],
  );

  const submitSwipe = useCallback(
    async (
      candidate: DatingCandidate,
      direction: "like" | "pass",
      source: "discovery" | "likes" = "discovery",
    ) => {
      if (pendingSwipeIdsRef.current.has(candidate.uid)) return;
      let reservedLike = false;
      if (direction === "like") {
        const remaining =
          typeof datingProfile?.likesRemaining === "number"
            ? Math.max(
                0,
                datingProfile.likesRemaining - pendingLikeCountRef.current,
              )
            : datingProfile?.likesRemaining;
        if (isDatingLikeLimitReached(datingProfile?.tier, remaining)) {
          showLikeLimit();
          return;
        }
        pendingLikeCountRef.current += 1;
        reservedLike = true;
      }

      const nextPending = new Set(pendingSwipeIdsRef.current);
      nextPending.add(candidate.uid);
      pendingSwipeIdsRef.current = nextPending;
      setPendingSwipeIds(nextPending);
      setIsSubmittingSwipe(true);
      updateDatingCandidateCache(queryClient, source, candidate, "remove");
      const swipeStartedAt = Date.now();
      try {
        const result = await swipeDatingCandidate({
          targetUid: candidate.uid,
          direction,
        });
        if (direction === "pass") {
          setShowMissedMatch(true);
          setLastPassedCandidate({
            candidate,
            expiresAt: swipeStartedAt + DATING_PASS_UNDO_WINDOW_MS,
          });
        }
        void Promise.all([
          queryClient.invalidateQueries({
            queryKey: DATING_CANDIDATES_QUERY_KEY,
          }),
          queryClient.invalidateQueries({
            queryKey: DATING_LIKES_QUERY_KEY,
          }),
          queryClient.invalidateQueries({
            queryKey: DATING_RECENT_PASSES_QUERY_KEY,
          }),
          direction === "like"
            ? profileQuery.refetch()
            : Promise.resolve(undefined),
          result.matched
            ? queryClient.invalidateQueries({
                queryKey: getGetDatingMatchesQueryKey(),
              })
            : Promise.resolve(undefined),
        ]).catch(() => {});
        if (result.matched && direction === "like") {
          setMatchedCandidate(candidate);
        }
      } catch {
        updateDatingCandidateCache(queryClient, source, candidate, "restore");
        if (direction === "pass") {
          setLastPassedCandidate(null);
          setShowMissedMatch(false);
        }
        if (direction === "like") {
          const latestProfile = await profileQuery.refetch();
          if (
            isDatingLikeLimitReached(
              latestProfile.data?.tier,
              latestProfile.data?.likesRemaining,
            )
          ) {
            showLikeLimit(latestProfile.data?.likesResetAt);
            return;
          }
        }
        void queryClient.invalidateQueries({
          queryKey:
            source === "likes"
              ? DATING_LIKES_QUERY_KEY
              : DATING_CANDIDATES_QUERY_KEY,
        });
        Alert.alert(t("common.error"), t("common.tryAgain"));
      } finally {
        if (reservedLike) {
          pendingLikeCountRef.current = Math.max(
            0,
            pendingLikeCountRef.current - 1,
          );
        }
        const remainingPending = new Set(pendingSwipeIdsRef.current);
        remainingPending.delete(candidate.uid);
        pendingSwipeIdsRef.current = remainingPending;
        setPendingSwipeIds(remainingPending);
        setIsSubmittingSwipe(remainingPending.size > 0);
      }
    },
    [
      datingProfile,
      profileQuery,
      queryClient,
      showLikeLimit,
      t,
    ],
  );

  useEffect(() => {
    if (!showMissedMatch) return;
    const timer = setTimeout(
      () => setShowMissedMatch(false),
      MISSED_MATCH_ALERT_MS,
    );
    return () => clearTimeout(timer);
  }, [showMissedMatch]);

  const handleUndoPass = async () => {
    const pass = lastPassedCandidate;
    if (!pass || isUndoingPass) return;
    if (Date.now() >= pass.expiresAt) {
      setLastPassedCandidate(null);
      Alert.alert(t("common.error"), t("dating.undoPassUnavailable"));
      return;
    }

    setIsUndoingPass(true);
    try {
      await undoLatestDatingPass({ targetUid: pass.candidate.uid });
      setLastPassedCandidate(null);

      if (coords) {
        const refreshed = await candidatesQuery.refetch();
        if (refreshed.data?.some((candidate) => candidate.uid === pass.candidate.uid)) {
          queryClient.setQueryData<DatingCandidate[]>(
            [...DATING_CANDIDATES_QUERY_KEY, authedUid, coords.lat, coords.lng],
            (current) => {
              if (!current) return current;
              const restored = current.find(
                (candidate) => candidate.uid === pass.candidate.uid,
              );
              return restored
                ? [
                    restored,
                    ...current.filter(
                      (candidate) => candidate.uid !== pass.candidate.uid,
                    ),
                  ]
                : current;
            },
          );
        }
      } else {
        await queryClient.invalidateQueries({
          queryKey: DATING_CANDIDATES_QUERY_KEY,
        });
      }
      await Promise.all([
        profileQuery.refetch(),
        queryClient.invalidateQueries({ queryKey: DATING_LIKES_QUERY_KEY }),
        queryClient.invalidateQueries({
          queryKey: DATING_RECENT_PASSES_QUERY_KEY,
        }),
      ]);
    } catch {
      Alert.alert(t("common.error"), t("common.tryAgain"));
    } finally {
      setIsUndoingPass(false);
    }
  };

  const handleRewindPass = async (candidate: DatingCandidate) => {
    if (isUndoingPass) return;
    setIsUndoingPass(true);
    try {
      await undoLatestDatingPass({ targetUid: candidate.uid });
      await Promise.all([
        candidatesQuery.refetch(),
        profileQuery.refetch(),
        queryClient.invalidateQueries({ queryKey: DATING_LIKES_QUERY_KEY }),
        queryClient.invalidateQueries({
          queryKey: DATING_RECENT_PASSES_QUERY_KEY,
        }),
      ]);
    } catch {
      const latestProfile = await profileQuery.refetch();
      if (latestProfile.data?.passRewindsRemaining === 0) {
        Alert.alert(
          t("dating.recentPasses"),
          t("dating.rewindsLeft", { count: 0 }),
        );
      } else {
        Alert.alert(t("common.error"), t("common.tryAgain"));
      }
    } finally {
      setIsUndoingPass(false);
    }
  };

  const candidates = candidatesQuery.data ?? [];
  const currentCandidate = candidates[0] ?? null;
  const trustSubject = profilePreviewCandidate ?? currentCandidate;
  const candidateTrustQuery = useQuery({
    queryKey: ["datingCandidateTrust", authedUid, trustSubject?.uid],
    queryFn: () =>
      api.getUserStats({ uid: authedUid ?? "" }, trustSubject!.uid),
    enabled: !!authedUid && !!trustSubject?.uid,
    staleTime: 5 * 60 * 1000,
  });

  const handlePause = () => {
    if (!datingProfile) return;
    statusMutation.mutate({ isActive: !datingProfile.isActive });
  };

  const handleBlock = (candidate: DatingCandidate) => {
    Alert.alert(t("dating.blockTitle"), t("dating.blockBody"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("dating.block"),
        style: "destructive",
        onPress: async () => {
          try {
            await blockDatingUser({ targetUid: candidate.uid });
            await refreshDatingQueries(queryClient);
          } catch {
            Alert.alert(t("common.error"), t("common.tryAgain"));
          }
        },
      },
    ]);
  };

  const handleReport = (candidate: DatingCandidate) => {
    setReportReason("inappropriate");
    setReportDetails("");
    setReportingCandidate(candidate);
  };

  const submitDatingReport = async () => {
    if (!reportingCandidate || isSubmittingReport) return;
    setIsSubmittingReport(true);
    try {
      const details = reportDetails.trim();
      await reportDatingUser({
        targetUid: reportingCandidate.uid,
        reason: reportReason,
        ...(details ? { details } : {}),
      });
      setReportingCandidate(null);
      Alert.alert(t("common.saved"), t("dating.reportSubmitted"));
    } catch {
      Alert.alert(t("common.error"), t("common.tryAgain"));
    } finally {
      setIsSubmittingReport(false);
    }
  };

  const handleOpenDatingChat = (peerUid: string) => {
    router.push(`/dating-chat/${encodeURIComponent(peerUid)}` as never);
  };

  const handleSpotlight = async () => {
    if (!datingProfile || datingProfile.tier !== "pro") {
      openPaywall();
      return;
    }
    if (datingProfile.spotlightExpiresAt || datingProfile.spotlightAvailableAt) {
      return;
    }
    try {
      await activateDatingSpotlight();
      await Promise.all([
        profileQuery.refetch(),
        candidatesQuery.refetch(),
        likesYouQuery.refetch(),
      ]);
    } catch {
      await profileQuery.refetch();
      Alert.alert(t("common.error"), t("dating.spotlightUnavailable"));
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <SettingsSheet
        visible={profileSettingsOpen}
        onClose={() => {
          setProfileSettingsOpen(false);
          setOpenDatingProfileOnOpen(false);
          setOpenDatingSectionOnOpen(false);
        }}
        openDatingProfileOnOpen={openDatingProfileOnOpen}
        openDatingSectionOnOpen={openDatingSectionOnOpen}
      />
      {datingProfile?.hasProfile ? (
        <AppHeader
          compact
          title={t("dating.title")}
        />
      ) : null}
      {profileQuery.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : profileQuery.isError ? (
        <View style={styles.cardPlaceholder}>
          <Feather name="wifi-off" size={26} color={colors.mutedForeground} />
          <Text style={[styles.fieldLabel, { color: colors.foreground }]}>
            {t("dating.loadError")}
          </Text>
          <Pressable
            onPress={() => void profileQuery.refetch()}
            style={[styles.secondaryButton, { borderColor: colors.border }]}
          >
            <Text style={[styles.secondaryButtonText, { color: colors.foreground }]}>
              {t("common.retry")}
            </Text>
          </Pressable>
        </View>
      ) : !datingProfile?.hasProfile ? (
        <View style={{ flex: 1, justifyContent: "center", padding: 20 }}>
          <View
            style={[
              styles.introCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={[styles.heartMark, { backgroundColor: `${colors.primary}18` }]}>
              <Feather name="heart" size={22} color={colors.primary} />
            </View>
            <Text style={[styles.heading, { color: colors.foreground }]}>
              {t("dating.setupTitle")}
            </Text>
            <Text style={[styles.body, { color: colors.mutedForeground }]}>
              {t("dating.setupBody")}
            </Text>
            <Pressable
              onPress={() => {
                setOpenDatingSectionOnOpen(false);
                setOpenDatingProfileOnOpen(true);
                setProfileSettingsOpen(true);
              }}
              style={[styles.primaryButton, { backgroundColor: colors.primary }]}
              accessibilityRole="button"
              testID="dating-open-profile-settings"
            >
              <Text style={styles.primaryButtonText}>
                {t("dating.wizardNext")}
              </Text>
              <Feather name="arrow-right" size={17} color="#fff" />
            </Pressable>
          </View>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: insets.bottom + 108 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.discoveryHeader}>
            <Text style={[styles.discoverySortLabel, { color: colors.mutedForeground }]}>
              {datingProfile.isActive ? t("dating.discoverTitle") : t("dating.pausedTitle")}
            </Text>
            <View style={styles.headerActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("dating.likesYou")}
                testID="dating-likes-shortcut"
                onPress={() => setActiveOverlay("likes")}
                style={({ pressed }) => [
                  styles.headerShortcutCircle,
                  { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <Feather name="heart" size={16} color={colors.primary} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("dating.recentPasses")}
                testID="dating-passes-shortcut"
                onPress={() => setActiveOverlay("passes")}
                style={({ pressed }) => [
                  styles.headerShortcutCircle,
                  { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <Feather name="rotate-ccw" size={15} color={colors.primary} />
              </Pressable>
              <Pressable
                onPress={handlePause}
                disabled={statusMutation.isPending}
                accessibilityRole="button"
                accessibilityLabel={datingProfile.isActive ? t("dating.pause") : t("dating.resume")}
                style={({ pressed }) => [
                  styles.headerShortcutCircle,
                  { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                {statusMutation.isPending ? (
                  <ActivityIndicator color={colors.primary} size="small" />
                ) : (
                  <Feather
                    name={datingProfile.isActive ? "pause" : "play"}
                    size={15}
                    color={colors.primary}
                  />
                )}
              </Pressable>
            </View>
          </View>

          {datingProfile.isActive ? (
            <>
              {!coords ? (
                <View style={[styles.permissionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <View style={[styles.heartMark, { backgroundColor: `${colors.primary}18` }]}>
                    <Feather name="map-pin" size={20} color={colors.primary} />
                  </View>
                  <Text style={[styles.fieldLabel, { color: colors.foreground, marginTop: 0 }]}>
                    {t("dating.locationTitle")}
                  </Text>
                  <Text style={[styles.body, { color: colors.mutedForeground }]}>
                    {t("dating.locationBody")}
                  </Text>
                  {locationError ? (
                    <>
                      <Text style={[styles.errorText, { color: colors.destructive }]}>
                        {locationError}
                      </Text>
                      {permission?.status === "denied" && !permission.canAskAgain ? (
                        <Pressable
                          onPress={() => {
                            if (Platform.OS !== "web") void Linking.openSettings().catch(() => {});
                          }}
                          style={[styles.secondaryButton, { borderColor: colors.border }]}
                        >
                          <Text style={[styles.secondaryButtonText, { color: colors.foreground }]}>
                            {t("dating.openSettings")}
                          </Text>
                        </Pressable>
                      ) : null}
                    </>
                  ) : null}
                  {isLocating ? (
                    <ActivityIndicator
                      color={colors.primary}
                      style={{ alignSelf: "center", marginTop: 16 }}
                    />
                  ) : (
                    <Pressable
                      onPress={() => void loadLocation()}
                      style={[styles.primaryButton, { backgroundColor: colors.primary, marginTop: 16 }]}
                    >
                      <Text style={styles.primaryButtonText}>{t("dating.enableLocation")}</Text>
                    </Pressable>
                  )}
                </View>
              ) : candidatesQuery.isLoading ? (
                <View style={[styles.cardPlaceholder, { borderColor: colors.border }]}>
                  <ActivityIndicator color={colors.primary} />
                  <Text style={[styles.body, { color: colors.mutedForeground }]}>
                    {t("dating.loading")}
                  </Text>
                </View>
              ) : candidatesQuery.isError ? (
                <View style={[styles.cardPlaceholder, { borderColor: colors.border }]}>
                  <Feather name="wifi-off" size={26} color={colors.mutedForeground} />
                  <Text style={[styles.fieldLabel, { color: colors.foreground }]}>
                    {t("dating.loadError")}
                  </Text>
                  <Pressable
                    onPress={() => void candidatesQuery.refetch()}
                    style={[styles.secondaryButton, { borderColor: colors.border }]}
                  >
                    <Text style={[styles.secondaryButtonText, { color: colors.foreground }]}>
                      {t("common.retry")}
                    </Text>
                  </Pressable>
                </View>
              ) : currentCandidate ? (
                <CandidateCard
                  candidate={currentCandidate}
                  trustScore={candidateTrustQuery.data?.trustScore}
                  reviewCount={candidateTrustQuery.data?.reviewCount}
                  colors={colors}
                  t={t}
                  photoHeight={Math.min(Math.max(windowHeight * 0.68, 400), 610)}
                  onSwipe={(direction) => void submitSwipe(currentCandidate, direction)}
                  onBlock={() => handleBlock(currentCandidate)}
                  onReport={() => handleReport(currentCandidate)}
                  onOpenProfile={() => setProfilePreviewCandidate(currentCandidate)}
                  disabled={pendingSwipeIds.has(currentCandidate.uid)}
                />
              ) : (
                <View style={[styles.cardPlaceholder, { borderColor: colors.border }]}>
                  <View style={[styles.heartMark, { backgroundColor: `${colors.primary}18` }]}>
                    <Feather name="heart" size={22} color={colors.primary} />
                  </View>
                  <Text style={[styles.fieldLabel, { color: colors.foreground }]}>
                    {t("dating.emptyTitle")}
                  </Text>
                  <Text style={[styles.body, { color: colors.mutedForeground }]}>
                    {t("dating.emptyBody")}
                  </Text>
                </View>
              )}
            </>
          ) : (
            <View style={[styles.cardPlaceholder, { borderColor: colors.border }]}>
              <Feather name="pause-circle" size={28} color={colors.primary} />
              <Text style={[styles.fieldLabel, { color: colors.foreground }]}>
                {t("dating.pausedTitle")}
              </Text>
              <Text style={[styles.body, { color: colors.mutedForeground }]}>
                {t("dating.pausedBody")}
              </Text>
            </View>
          )}

          {lastPassedCandidate ? (
            <DatingUndoBar
              message={t("dating.passUndoMessage", {
                name: lastPassedCandidate.candidate.displayName,
              })}
              buttonLabel={t("dating.undoPass")}
              colors={colors}
              disabled={isUndoingPass}
              onUndo={() => void handleUndoPass()}
            />
          ) : null}

          {datingProfile.isActive ? (
            <>
              {datingProfile.tier === "pro" &&
              coords &&
              candidatesQuery.isSuccess ? (
                <SpotlightPanel
                  profile={datingProfile}
                  colors={colors}
                  t={t}
                  onActivate={() => void handleSpotlight()}
                />
              ) : null}
            </>
          ) : null}

        </ScrollView>
      )}

      {datingProfile?.hasProfile &&
      datingProfile.isActive &&
      !!coords &&
      !!currentCandidate ? (
        <View
          pointerEvents="box-none"
          style={[
            styles.discoveryActionsOverlay,
            { bottom: Math.max(insets.bottom, 12) + 4 },
          ]}
        >
          <Pressable
            onPress={() => void submitSwipe(currentCandidate, "pass")}
            disabled={pendingSwipeIds.has(currentCandidate.uid)}
            accessibilityRole="button"
            accessibilityLabel={t("dating.pass")}
            accessibilityState={{ disabled: pendingSwipeIds.has(currentCandidate.uid) }}
            testID="dating-discovery-pass"
            hitSlop={14}
            style={({ pressed }) => [
              styles.discoveryAction,
              { opacity: pendingSwipeIds.has(currentCandidate.uid) || pressed ? 0.55 : 1 },
            ]}
          >
            <Feather name="x" size={34} color={colors.destructive} />
          </Pressable>
          <Pressable
            onPress={() => void submitSwipe(currentCandidate, "like")}
            disabled={pendingSwipeIds.has(currentCandidate.uid)}
            accessibilityRole="button"
            accessibilityLabel={t("dating.like")}
            accessibilityState={{ disabled: pendingSwipeIds.has(currentCandidate.uid) }}
            testID="dating-discovery-like"
            hitSlop={14}
            style={({ pressed }) => [
              styles.discoveryAction,
              { opacity: pendingSwipeIds.has(currentCandidate.uid) || pressed ? 0.55 : 1 },
            ]}
          >
            <Feather name="heart" size={30} color={colors.primary} />
          </Pressable>
        </View>
      ) : null}

      {showMissedMatch && lastPassedCandidate ? (
        <DatingMissedMatchAlert
          title={t("dating.missedMatch")}
          undoLabel={t("dating.undoPass")}
          top={insets.top + 64}
          colors={colors}
          disabled={isUndoingPass}
          onUndo={() => void handleUndoPass()}
        />
      ) : null}

      <Modal
        visible={activeOverlay !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveOverlay(null)}
      >
        <View style={styles.shortcutModalBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            accessibilityRole="button"
            accessibilityLabel={t("common.close")}
            onPress={() => setActiveOverlay(null)}
          />
          <View
            style={[
              styles.modalSheet,
              {
                backgroundColor: colors.background,
                borderColor: colors.border,
                paddingBottom: Math.max(insets.bottom, 16),
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
                {activeOverlay === "likes"
                  ? t("dating.likesYou")
                  : t("dating.recentPasses")}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("common.close")}
                onPress={() => setActiveOverlay(null)}
                style={[styles.iconButton, { borderColor: colors.border }]}
              >
                <Feather name="x" size={19} color={colors.foreground} />
              </Pressable>
            </View>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ gap: 14, paddingBottom: 16 }}
            >
              {activeOverlay === "likes" ? (
                profileQuery.isPending ? (
                  <ActivityIndicator
                    color={colors.primary}
                    style={{ marginVertical: 24 }}
                  />
                ) : canAccessLikesYou ? (
                  <LikesYouSection
                    candidates={likesYouQuery.data ?? []}
                    isLoading={likesYouQuery.isPending}
                    isError={likesYouQuery.isError}
                    disabled={isSubmittingSwipe}
                    colors={colors}
                    t={t}
                    onLike={(candidate) => void submitSwipe(candidate, "like", "likes")}
                    onPass={(candidate) => void submitSwipe(candidate, "pass", "likes")}
                    onRetry={() => void likesYouQuery.refetch()}
                  />
                ) : (
                  <LockedBenefitCard
                    title={t("dating.likesYou")}
                    body={t("dating.likesYouPaidHint")}
                    colors={colors}
                    t={t}
                    onPress={openPaywall}
                  />
                )
              ) : profileQuery.isPending ? (
                <ActivityIndicator
                  color={colors.primary}
                  style={{ marginVertical: 24 }}
                />
              ) : datingProfile?.tier === "plus" ||
                datingProfile?.tier === "pro" ? (
                <RecentPassesSection
                  candidates={recentPassesQuery.data ?? []}
                  rewindsRemaining={datingProfile.passRewindsRemaining}
                  isLoading={recentPassesQuery.isPending}
                  isError={recentPassesQuery.isError}
                  isUndoing={isUndoingPass}
                  colors={colors}
                  t={t}
                  onRewind={(candidate) => void handleRewindPass(candidate)}
                  onRetry={() => void recentPassesQuery.refetch()}
                />
              ) : (
                <LockedBenefitCard
                  title={t("dating.recentPasses")}
                  body={t("dating.recentPassesPlusHint")}
                  colors={colors}
                  t={t}
                  onPress={openPaywall}
                />
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {profilePreviewCandidate ? (
        <DatingFullProfileModal
          candidate={profilePreviewCandidate}
          trustScore={candidateTrustQuery.data?.trustScore}
          reviewCount={candidateTrustQuery.data?.reviewCount}
          t={t}
          topInset={insets.top}
          bottomInset={insets.bottom}
          disabled={pendingSwipeIds.has(profilePreviewCandidate.uid)}
          onClose={() => setProfilePreviewCandidate(null)}
          onSwipe={(direction) => {
            const candidate = profilePreviewCandidate;
            setProfilePreviewCandidate(null);
            void submitSwipe(candidate, direction);
          }}
        />
      ) : null}

      {matchedCandidate ? (
        <MatchModal
          candidate={matchedCandidate}
          colors={colors}
          t={t}
          onClose={() => setMatchedCandidate(null)}
          onChat={() => {
            const uid = matchedCandidate.uid;
            setMatchedCandidate(null);
            handleOpenDatingChat(uid);
          }}
        />
      ) : null}

      {reportingCandidate ? (
        <DatingReportModal
          colors={colors}
          insetsBottom={insets.bottom}
          t={t}
          reason={reportReason}
          details={reportDetails}
          isSubmitting={isSubmittingReport}
          onReasonChange={setReportReason}
          onDetailsChange={setReportDetails}
          onClose={() => {
            if (!isSubmittingReport) setReportingCandidate(null);
          }}
          onSubmit={() => void submitDatingReport()}
        />
      ) : null}

    </View>
  );
}

function CandidateCard({
  candidate,
  trustScore,
  reviewCount,
  colors,
  t,
  photoHeight,
  onSwipe,
  onBlock,
  onReport,
  onOpenProfile,
  disabled,
}: {
  candidate: DatingCandidate;
  trustScore?: number;
  reviewCount?: number;
  colors: ReturnType<typeof useColors>;
  t: (key: string, options?: Record<string, unknown>) => string;
  photoHeight: number;
  onSwipe: (direction: "like" | "pass") => void;
  onBlock: () => void;
  onReport: () => void;
  onOpenProfile: () => void;
  disabled: boolean;
}) {
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const photoUrls =
    candidate.photoUrls?.length > 0
      ? candidate.photoUrls
      : candidate.photoUrl
        ? [candidate.photoUrl]
        : [];
  const onSwipeRef = useRef(onSwipe);
  onSwipeRef.current = onSwipe;
  useEffect(() => {
    translateX.value = 0;
    translateY.value = 0;
  }, [candidate.uid, translateX, translateY]);
  const dispatchSwipe = useCallback(
    (direction: "like" | "pass") => onSwipeRef.current(direction),
    [],
  );
  const cardStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      {
        rotate: `${Math.max(-8, Math.min(8, (translateX.value / 220) * 8))}deg`,
      },
    ],
  }));
  const panGesture = Gesture.Pan()
    .enabled(!disabled)
    .activeOffsetX([-10, 10])
    .failOffsetY([-18, 18])
    .onUpdate((event) => {
      translateX.value = event.translationX;
      translateY.value = event.translationY;
    })
    .onEnd((event) => {
      const direction =
        event.translationX > 100 || event.velocityX > 900
          ? "like"
          : event.translationX < -100 || event.velocityX < -900
            ? "pass"
            : null;
      if (!direction) {
        translateX.value = withSpring(0, { damping: 18, stiffness: 180 });
        translateY.value = withSpring(0, { damping: 18, stiffness: 180 });
        return;
      }

      const x = direction === "like" ? 460 : -460;
      translateX.value = withTiming(x, { duration: 180 }, (finished) => {
        if (finished) runOnJS(dispatchSwipe)(direction);
      });
      translateY.value = withTiming(event.translationY, { duration: 180 });
    })
    .onFinalize((_event, success) => {
      if (success) return;
      translateX.value = withSpring(0, { damping: 18, stiffness: 180 });
      translateY.value = withSpring(0, { damping: 18, stiffness: 180 });
  });
  const promptAnswers = candidate.prompts ?? [];

  const renderPrompt = (
    prompt: DatingCandidate["prompts"][number],
    index: number,
  ) => (
    <View
      key={`${candidate.uid}-prompt-${prompt.questionId}-${index}`}
      style={[styles.candidatePrompt, { backgroundColor: colors.muted }]}
      testID={`dating-candidate-prompt-${index}`}
    >
      <Text style={[styles.candidatePromptQuestion, { color: colors.primary }]}>
        {t(`dating.prompts.${prompt.questionId}`)}
      </Text>
      <Text style={[styles.candidatePromptAnswer, { color: colors.foreground }]}>
        {prompt.answer}
      </Text>
    </View>
  );

  const renderPhoto = (photoUrl: string | undefined, index: number) => (
    <View
      key={`${candidate.uid}-photo-${index}`}
      style={[
        styles.candidatePhotoFrame,
        { height: photoHeight, backgroundColor: colors.muted },
      ]}
    >
      {photoUrl ? (
        <Pressable
          onPress={onOpenProfile}
          accessibilityRole="button"
          accessibilityLabel={t("dating.fullProfilePhoto", {
            current: index + 1,
            total: photoUrls.length,
          })}
          testID={index === 0 ? "dating-candidate-open-profile" : `dating-candidate-open-profile-photo-${index}`}
        >
          <Image
            testID={`dating-candidate-photo-${index}`}
            source={{ uri: photoUrl }}
            style={[styles.candidatePhoto, { height: photoHeight }]}
            contentFit="cover"
            cachePolicy="memory-disk"
          />
        </Pressable>
      ) : (
        <View
          testID="dating-candidate-photo-placeholder"
          style={[
            styles.candidatePhotoPlaceholder,
            { backgroundColor: colors.muted, height: photoHeight },
          ]}
        >
          <Feather name="user" size={64} color={colors.mutedForeground} />
        </View>
      )}
      {index === 0 ? (
        <>
          <LinearGradient
            pointerEvents="none"
            colors={["transparent", "rgba(12, 22, 16, 0.72)"]}
            locations={[0.08, 1]}
            style={[
              styles.candidatePhotoGradient,
              { height: Math.min(photoHeight * 0.34, 210) },
            ]}
          />
          <View pointerEvents="none" style={styles.candidatePhotoIdentity}>
            <Text style={styles.candidateNameOnPhoto} numberOfLines={1}>
              {candidate.displayName}, {candidate.age}
            </Text>
            <Text style={styles.distanceOnPhoto}>
              {candidate.distanceOver100Km
                ? t("dating.distanceOver100")
                : t("dating.aboutDistance", {
                    count: candidate.approximateDistanceKm,
                  })}
            </Text>
          </View>
          {trustScore !== undefined && reviewCount !== undefined ? (
            <View
              pointerEvents="none"
              style={styles.trustOverlay}
              testID="dating-candidate-trust-overlay"
            >
              <DatingTrustScore
                score={trustScore}
                reviewCount={reviewCount}
                t={t}
                compact
              />
            </View>
          ) : null}
          {candidate.isSpotlight ? (
            <View style={[styles.candidateSpotlight, { backgroundColor: colors.primary }]}>
              <Feather name="star" size={12} color="#fff" />
              <Text style={styles.candidateSpotlightText}>{t("dating.spotlightBadge")}</Text>
            </View>
          ) : null}
          {candidate.isPhotoVerified ? (
            <View
              accessible
              accessibilityLabel={t("dating.photoVerifiedBadge")}
              testID="dating-candidate-photo-verified"
              style={styles.photoVerifiedBadge}
            >
              <Feather name="check" size={16} color="#FFFFFF" />
            </View>
          ) : null}
          {candidate.isGovernmentIdReviewed ? (
            <View
              accessible
              accessibilityLabel={t("dating.governmentIdVerificationBadge")}
              testID="dating-candidate-government-id-reviewed"
              style={styles.governmentIdBadge}
            >
              <Feather name="shield" size={13} color="#FFFFFF" />
              <Text style={styles.governmentIdBadgeText}>
                {t("dating.governmentIdVerificationBadge")}
              </Text>
            </View>
          ) : null}
          <Pressable
            onPress={() =>
              Alert.alert(t("dating.matchOptions"), undefined, [
                { text: t("dating.report"), onPress: onReport },
                { text: t("dating.block"), style: "destructive", onPress: onBlock },
                { text: t("common.cancel"), style: "cancel" },
              ])
            }
            accessibilityRole="button"
            accessibilityLabel={t("dating.matchOptions")}
            testID="dating-candidate-more"
            style={[styles.photoMoreButton, { backgroundColor: "#0007" }]}
          >
            <Feather name="more-horizontal" size={21} color="#fff" />
          </Pressable>
        </>
      ) : null}
    </View>
  );

  return (
    <GestureDetector gesture={panGesture}>
      <Reanimated.View style={[styles.candidateCard, cardStyle]}>
        {renderPhoto(photoUrls[0], 0)}
        <View style={styles.candidateInfo}>
          {candidate.bio ? (
            <Text style={[styles.candidateBio, { color: colors.foreground }]}>
              {candidate.bio}
            </Text>
          ) : null}
          {candidate.interests.length > 0 ? (
            <View style={styles.interestRow}>
              {candidate.interests.map((interest) => (
                <Text key={interest} style={[styles.interestPill, { color: colors.foreground, backgroundColor: colors.muted }]}>
                  {interest}
                </Text>
              ))}
            </View>
          ) : null}
          {promptAnswers[0] ? renderPrompt(promptAnswers[0], 0) : null}
        </View>
        {photoUrls.slice(1).map((photoUrl, index) => (
          <React.Fragment key={`${candidate.uid}-additional-photo-${index + 1}`}>
            {renderPhoto(photoUrl, index + 1)}
            {promptAnswers[index + 1]
              ? renderPrompt(promptAnswers[index + 1], index + 1)
              : null}
          </React.Fragment>
        ))}
        {promptAnswers.slice(Math.max(1, photoUrls.length)).map((prompt, index) =>
          renderPrompt(prompt, Math.max(1, photoUrls.length) + index),
        )}
      </Reanimated.View>
    </GestureDetector>
  );
}

function LikesYouSection({
  candidates,
  isLoading,
  isError,
  disabled,
  colors,
  t,
  onLike,
  onPass,
  onRetry,
}: {
  candidates: DatingCandidate[];
  isLoading: boolean;
  isError: boolean;
  disabled: boolean;
  colors: ReturnType<typeof useColors>;
  t: (key: string, options?: Record<string, unknown>) => string;
  onLike: (candidate: DatingCandidate) => void;
  onPass: (candidate: DatingCandidate) => void;
  onRetry: () => void;
}) {
  return (
    <View style={styles.benefitSection}>
      <View style={styles.matchesHeader}>
        <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
          {t("dating.likesYou")}
        </Text>
        {!isError ? (
          <Text style={[styles.countText, { color: colors.mutedForeground }]}>
            {candidates.length}
          </Text>
        ) : null}
      </View>
      {isLoading ? (
        <ActivityIndicator color={colors.primary} />
      ) : isError ? (
        <Pressable
          onPress={onRetry}
          style={[styles.benefitRetry, { borderColor: colors.border }]}
        >
          <Text style={[styles.body, { color: colors.mutedForeground }]}>
            {t("dating.loadError")}
          </Text>
          <Text style={[styles.quotaUpgrade, { color: colors.primary }]}>
            {t("common.retry")}
          </Text>
        </Pressable>
      ) : candidates.length === 0 ? (
        <Text style={[styles.body, { color: colors.mutedForeground }]}>
          {t("dating.likesYouEmpty")}
        </Text>
      ) : (
        <ScrollView
          horizontal
          scrollEnabled={candidates.length > 0}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.likesCarousel}
        >
          {candidates.map((candidate) => (
            <LikesYouCard
              key={candidate.uid}
              candidate={candidate}
              colors={colors}
              t={t}
              disabled={disabled}
              onLike={() => onLike(candidate)}
              onPass={() => onPass(candidate)}
            />
          ))}
        </ScrollView>
      )}
    </View>
  );
}

function LikesYouCard({
  candidate,
  colors,
  t,
  disabled,
  onLike,
  onPass,
}: {
  candidate: DatingCandidate;
  colors: ReturnType<typeof useColors>;
  t: (key: string, options?: Record<string, unknown>) => string;
  disabled: boolean;
  onLike: () => void;
  onPass: () => void;
}) {
  const photoUrl = candidate.photoUrls?.[0] ?? candidate.photoUrl;
  return (
    <View
      style={[
        styles.likesCard,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      {photoUrl ? (
        <Image source={{ uri: photoUrl }} style={styles.likesPhoto} contentFit="cover" />
      ) : (
        <View style={[styles.likesPhoto, styles.likesPhotoPlaceholder, { backgroundColor: colors.muted }]}>
          <Feather name="user" size={32} color={colors.mutedForeground} />
        </View>
      )}
      {candidate.isSpotlight ? (
        <View style={[styles.likesSpotlight, { backgroundColor: colors.primary }]}>
          <Feather name="star" size={10} color="#fff" />
        </View>
      ) : null}
      <Text style={[styles.likesName, { color: colors.foreground }]} numberOfLines={1}>
        {candidate.displayName}, {candidate.age}
      </Text>
      <Text style={[styles.likesDistance, { color: colors.mutedForeground }]}>
        {candidate.distanceOver100Km
          ? t("dating.distanceOver100")
          : t("dating.aboutDistance", {
              count: candidate.approximateDistanceKm,
            })}
      </Text>
      <View style={styles.likesActions}>
        <Pressable
          onPress={onPass}
          disabled={disabled}
          accessibilityLabel={t("dating.pass")}
          style={[styles.likesPass, { borderColor: colors.border }]}
        >
          <Feather name="x" size={18} color={colors.mutedForeground} />
        </Pressable>
        <Pressable
          onPress={onLike}
          disabled={disabled}
          accessibilityLabel={t("dating.like")}
          style={[styles.likesLike, { backgroundColor: colors.primary, opacity: disabled ? 0.6 : 1 }]}
        >
          <Feather name="heart" size={17} color="#fff" />
        </Pressable>
      </View>
    </View>
  );
}

function RecentPassesSection({
  candidates,
  rewindsRemaining,
  isLoading,
  isError,
  isUndoing,
  colors,
  t,
  onRewind,
  onRetry,
}: {
  candidates: DatingCandidate[];
  rewindsRemaining: number;
  isLoading: boolean;
  isError: boolean;
  isUndoing: boolean;
  colors: ReturnType<typeof useColors>;
  t: (key: string, options?: Record<string, unknown>) => string;
  onRewind: (candidate: DatingCandidate) => void;
  onRetry: () => void;
}) {
  if (!isLoading && !isError && candidates.length === 0) return null;
  const firstPhotoByUid = new Map(
    candidates.map((candidate) => [
      candidate.uid,
      candidate.photoUrls?.[0] ?? candidate.photoUrl,
    ]),
  );
  return (
    <View style={styles.benefitSection}>
      <View style={styles.matchesHeader}>
        <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
          {t("dating.recentPasses")}
        </Text>
        <Text style={[styles.countText, { color: colors.mutedForeground }]}>
          {t("dating.rewindsLeft", { count: rewindsRemaining })}
        </Text>
      </View>
      {isLoading ? (
        <ActivityIndicator color={colors.primary} />
      ) : isError ? (
        <Pressable
          onPress={onRetry}
          style={[styles.benefitRetry, { borderColor: colors.border }]}
        >
          <Text style={[styles.body, { color: colors.mutedForeground }]}>
            {t("dating.loadError")}
          </Text>
          <Text style={[styles.quotaUpgrade, { color: colors.primary }]}>
            {t("common.retry")}
          </Text>
        </Pressable>
      ) : (
        candidates.map((candidate) => (
          <View
            key={candidate.uid}
            style={[
              styles.recentPassRow,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            {firstPhotoByUid.get(candidate.uid) ? (
              <Image source={{ uri: firstPhotoByUid.get(candidate.uid)! }} style={styles.recentPassPhoto} contentFit="cover" />
            ) : (
              <View style={[styles.recentPassPhoto, styles.likesPhotoPlaceholder, { backgroundColor: colors.muted }]}>
                <Feather name="user" size={18} color={colors.mutedForeground} />
              </View>
            )}
            <View style={styles.recentPassText}>
              <Text style={[styles.likesName, { color: colors.foreground }]} numberOfLines={1}>
                {candidate.displayName}, {candidate.age}
              </Text>
              <Text style={[styles.likesDistance, { color: colors.mutedForeground }]}>
                {candidate.distanceOver100Km
                  ? t("dating.distanceOver100")
                  : t("dating.aboutDistance", {
                      count: candidate.approximateDistanceKm,
                    })}
              </Text>
            </View>
            <Pressable
              onPress={() => onRewind(candidate)}
              disabled={isUndoing || rewindsRemaining <= 0}
              accessibilityLabel={t("dating.rewind")}
              testID={`dating-rewind-${candidate.uid}`}
              style={[
                styles.rewindButton,
                { backgroundColor: colors.primary, opacity: isUndoing || rewindsRemaining <= 0 ? 0.55 : 1 },
              ]}
            >
              <Feather name="rotate-ccw" size={16} color="#fff" />
              <Text style={styles.rewindButtonText}>{t("dating.rewind")}</Text>
            </Pressable>
          </View>
        ))
      )}
    </View>
  );
}

function LockedBenefitCard({
  title,
  body,
  colors,
  t,
  onPress,
}: {
  title: string;
  body: string;
  colors: ReturnType<typeof useColors>;
  t: (key: string, options?: Record<string, unknown>) => string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={[
        styles.lockedBenefit,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      <View style={[styles.benefitIcon, { backgroundColor: `${colors.primary}18` }]}>
        <Feather name="lock" size={17} color={colors.primary} />
      </View>
      <View style={styles.lockedBenefitText}>
        <Text style={[styles.likesName, { color: colors.foreground }]}>{title}</Text>
        <Text style={[styles.body, { color: colors.mutedForeground }]}>{body}</Text>
      </View>
      <Feather name="chevron-right" size={18} color={colors.primary} />
    </Pressable>
  );
}

function SpotlightPanel({
  profile,
  colors,
  t,
  onActivate,
}: {
  profile: DatingProfileState;
  colors: ReturnType<typeof useColors>;
  t: (key: string, options?: Record<string, unknown>) => string;
  onActivate: () => void;
}) {
  const activeUntil = profile.spotlightExpiresAt
    ? new Date(profile.spotlightExpiresAt).toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
      })
    : null;
  const availableAt = profile.spotlightAvailableAt
    ? new Date(profile.spotlightAvailableAt).toLocaleDateString([], {
        month: "short",
        day: "numeric",
      })
    : null;
  const detail = activeUntil
    ? t("dating.spotlightActive", { time: activeUntil })
    : availableAt
      ? t("dating.spotlightCooldown", { date: availableAt })
      : t("dating.spotlightProHint");
  const canActivate = !profile.spotlightExpiresAt && !profile.spotlightAvailableAt;

  return (
    <View
      style={[
        styles.spotlightPanel,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      <View style={styles.spotlightTop}>
        <View style={[styles.benefitIcon, { backgroundColor: `${colors.primary}18` }]}>
          <Feather name="star" size={17} color={colors.primary} />
        </View>
        <View style={styles.lockedBenefitText}>
          <Text style={[styles.likesName, { color: colors.foreground }]}>
            {t("dating.spotlight")}
          </Text>
          <Text style={[styles.body, { color: colors.mutedForeground }]}>{detail}</Text>
        </View>
      </View>
      {canActivate ? (
        <Pressable
          onPress={onActivate}
          accessibilityRole="button"
          testID="dating-spotlight-activate"
          style={[styles.primaryButton, { backgroundColor: colors.primary }]}
        >
          <Text style={styles.primaryButtonText}>{t("dating.spotlightAction")}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function MatchModal({
  candidate,
  colors,
  t,
  onClose,
  onChat,
}: {
  candidate: DatingCandidate;
  colors: ReturnType<typeof useColors>;
  t: (key: string, options?: Record<string, unknown>) => string;
  onClose: () => void;
  onChat: () => void;
}) {
  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={[styles.modalBackdrop, { backgroundColor: "#0008" }]}>
        <View
          style={[
            styles.matchModal,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
          accessibilityViewIsModal
        >
          <View style={[styles.heartMark, { backgroundColor: `${colors.primary}18` }]}>
            <Feather name="heart" size={26} color={colors.primary} />
          </View>
          <Avatar uri={candidate.photoUrl} size={76} />
          <Text style={[styles.heading, { color: colors.foreground }]}>
            {t("dating.matchedTitle")}
          </Text>
          <Text style={[styles.body, { color: colors.mutedForeground, textAlign: "center" }]}>
            {t("dating.matchedBody", { name: candidate.displayName })}
          </Text>
          <Pressable onPress={onChat} style={[styles.primaryButton, { backgroundColor: colors.primary }]}>
            <Text style={styles.primaryButtonText}>{t("dating.chat")}</Text>
          </Pressable>
          <Pressable onPress={onClose} style={styles.modalClose}>
            <Text style={[styles.secondaryButtonText, { color: colors.mutedForeground }]}>
              {t("common.close")}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function DatingReportModal({
  colors,
  insetsBottom,
  t,
  reason,
  details,
  isSubmitting,
  onReasonChange,
  onDetailsChange,
  onClose,
  onSubmit,
}: {
  colors: ReturnType<typeof useColors>;
  insetsBottom: number;
  t: (key: string, options?: Record<string, unknown>) => string;
  reason: DatingReportReason;
  details: string;
  isSubmitting: boolean;
  onReasonChange: (reason: DatingReportReason) => void;
  onDetailsChange: (details: string) => void;
  onClose: () => void;
  onSubmit: () => void;
}) {
  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={[styles.modalBackdrop, { paddingBottom: insetsBottom + 20 }]}
        behavior="padding"
        keyboardVerticalOffset={0}
      >
        <Pressable
          style={[StyleSheet.absoluteFill, styles.reportBackdrop]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t("common.close")}
        />
        <ScrollView
          style={styles.reportModalScroll}
          contentContainerStyle={[
            styles.reportModal,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.reportHeader}>
            <View style={[styles.heartMark, { backgroundColor: `${colors.destructive}18` }]}>
              <Feather name="flag" size={21} color={colors.destructive} />
            </View>
            <Pressable
              onPress={onClose}
              disabled={isSubmitting}
              style={styles.reportClose}
              accessibilityRole="button"
              accessibilityLabel={t("common.close")}
              testID="dating-report-close"
            >
              <Feather name="x" size={20} color={colors.mutedForeground} />
            </Pressable>
          </View>
          <Text style={[styles.heading, { color: colors.foreground }]}>
            {t("dating.reportTitle")}
          </Text>
          <Text style={[styles.body, { color: colors.mutedForeground }]}>
            {t("dating.reportBody")}
          </Text>
          <Text style={[styles.fieldLabel, { color: colors.foreground }]}>
            {t("dating.reportReasonTitle")}
          </Text>
          <View style={styles.reportReasonList}>
            {REPORT_REASONS.map((option) => {
              const selected = option === reason;
              return (
                <Pressable
                  key={option}
                  onPress={() => onReasonChange(option)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  testID={`dating-report-reason-${option}`}
                  style={[
                    styles.reportReasonOption,
                    {
                      backgroundColor: selected ? `${colors.primary}12` : colors.background,
                      borderColor: selected ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.reportRadio,
                      { borderColor: selected ? colors.primary : colors.mutedForeground },
                    ]}
                  >
                    {selected ? (
                      <View style={[styles.reportRadioSelected, { backgroundColor: colors.primary }]} />
                    ) : null}
                  </View>
                  <Text style={[styles.reportReasonText, { color: colors.foreground }]}>
                    {t(`dating.reportReasons.${option}`)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={[styles.fieldLabel, { color: colors.foreground }]}>
            {t("dating.reportDetailsLabel")}
          </Text>
          <TextInput
            value={details}
            onChangeText={onDetailsChange}
            placeholder={t("dating.reportDetailsPlaceholder")}
            placeholderTextColor={colors.mutedForeground}
            multiline
            maxLength={2000}
            textAlignVertical="top"
            accessibilityLabel={t("dating.reportDetailsLabel")}
            testID="dating-report-details"
            style={[
              styles.reportDetailsInput,
              {
                color: colors.foreground,
                backgroundColor: colors.background,
                borderColor: colors.border,
              },
            ]}
          />
          <Text style={[styles.reportCharacterCount, { color: colors.mutedForeground }]}>
            {details.length}/2000
          </Text>
          <View style={styles.reportActions}>
            <Pressable
              onPress={onClose}
              disabled={isSubmitting}
              style={[styles.secondaryButton, styles.reportCancel, { borderColor: colors.border }]}
              testID="dating-report-cancel"
            >
              <Text style={[styles.secondaryButtonText, { color: colors.foreground }]}>
                {t("common.cancel")}
              </Text>
            </Pressable>
            <Pressable
              onPress={onSubmit}
              disabled={isSubmitting}
              style={[
                styles.primaryButton,
                styles.reportSubmit,
                { backgroundColor: colors.destructive, opacity: isSubmitting ? 0.7 : 1 },
              ]}
              testID="dating-report-submit"
            >
              {isSubmitting ? (
                <ActivityIndicator color={colors.destructiveForeground} />
              ) : (
                <Text style={[styles.primaryButtonText, { color: colors.destructiveForeground }]}>
                  {t("dating.reportSubmit")}
                </Text>
              )}
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function DatingTab() {
  return <DatingScreen />;
}

export default DatingTab;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: { paddingHorizontal: 16, paddingTop: 8, gap: 10 },
  introCard: { borderRadius: 24, borderWidth: 1, padding: 22, gap: 10 },
  heartMark: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" },
  heading: { fontFamily: "Inter_700Bold", fontSize: 23, lineHeight: 29 },
  body: { fontFamily: "Inter_400Regular", fontSize: 14, lineHeight: 21 },
  fieldLabel: { fontFamily: "Inter_600SemiBold", fontSize: 15, marginTop: 8 },
  inputButton: { minHeight: 52, borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 12 },
  inputButtonText: { fontFamily: "Inter_500Medium", fontSize: 15 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choiceChip: { minHeight: 40, borderRadius: 20, borderWidth: 1, paddingHorizontal: 14, alignItems: "center", justifyContent: "center" },
  choiceText: { fontFamily: "Inter_500Medium", fontSize: 13 },
  ageControls: { flexDirection: "row", gap: 10 },
  ageStepper: { flex: 1, borderRadius: 16, borderWidth: 1, padding: 12 },
  ageLabel: { fontFamily: "Inter_400Regular", fontSize: 12 },
  ageStepperRow: { marginTop: 4, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  ageValue: { fontFamily: "Inter_600SemiBold", fontSize: 19 },
  stepButton: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  consentRow: { flexDirection: "row", alignItems: "center", gap: 10, marginVertical: 5 },
  checkbox: { width: 22, height: 22, borderWidth: 1, borderRadius: 6, alignItems: "center", justifyContent: "center" },
  consentText: { flex: 1, fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 19 },
  primaryButton: { minHeight: 50, borderRadius: 16, alignItems: "center", justifyContent: "center", paddingHorizontal: 18 },
  primaryButtonText: { fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#fff" },
  secondaryButton: { minHeight: 44, borderRadius: 14, borderWidth: 1, paddingHorizontal: 16, alignItems: "center", justifyContent: "center", marginTop: 12 },
  secondaryButtonText: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  discoveryHeader: { minHeight: 40, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 2 },
  discoverySortLabel: { fontFamily: "DMSans_500Medium", fontSize: 12, letterSpacing: 0.1 },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 6 },
  headerShortcutCircle: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  iconButton: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  permissionCard: { borderWidth: 1, borderRadius: 22, padding: 20, gap: 10, alignItems: "flex-start" },
  errorText: { fontFamily: "Inter_500Medium", fontSize: 13, lineHeight: 18 },
  cardPlaceholder: { minHeight: 260, borderRadius: 24, borderWidth: 1, borderStyle: "dashed", alignItems: "center", justifyContent: "center", padding: 24, gap: 12 },
  candidateCard: { borderRadius: 23, overflow: "visible" },
  candidatePhotoFrame: { position: "relative", width: "100%", borderRadius: 24, overflow: "hidden" },
  candidatePhoto: { width: "100%", height: 270 },
  candidatePhotoPlaceholder: { width: "100%", height: 270, alignItems: "center", justifyContent: "center" },
  candidatePhotoGradient: { position: "absolute", left: 0, right: 0, bottom: 0 },
  candidatePhotoIdentity: { position: "absolute", left: 16, right: "44%", bottom: 16 },
  candidateNameOnPhoto: { color: "#fff", fontFamily: "PlayfairDisplay_400Regular", fontSize: 29, lineHeight: 34, textShadowColor: "#0008", textShadowRadius: 8, textShadowOffset: { width: 0, height: 2 } },
  distanceOnPhoto: { color: "#fff", fontFamily: "DMSans_500Medium", fontSize: 11, marginTop: 3, opacity: 0.94, textShadowColor: "#0008", textShadowRadius: 5, textShadowOffset: { width: 0, height: 1 } },
  trustOverlay: { position: "absolute", right: 14, bottom: 14, zIndex: 5, maxWidth: "60%" },
  candidateInfo: { paddingHorizontal: 3, paddingTop: 14, paddingBottom: 16, gap: 12 },
  candidateSpotlight: { position: "absolute", top: 20, right: 20, zIndex: 3, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6, flexDirection: "row", alignItems: "center", gap: 5 },
  candidateSpotlightText: { fontFamily: "Inter_600SemiBold", fontSize: 11, color: "#fff" },
  photoVerifiedBadge: { position: "absolute", top: 20, left: 20, zIndex: 4, width: 34, height: 34, borderRadius: 17, backgroundColor: "#14804A", borderWidth: 2, borderColor: "rgba(255,255,255,0.92)", alignItems: "center", justifyContent: "center" },
  governmentIdBadge: { position: "absolute", left: 18, bottom: 18, zIndex: 4, maxWidth: "48%", borderRadius: 15, paddingHorizontal: 9, paddingVertical: 7, backgroundColor: "#14804A", borderWidth: 1.5, borderColor: "rgba(255,255,255,0.92)", flexDirection: "row", alignItems: "center", gap: 5 },
  governmentIdBadgeText: { color: "#fff", fontFamily: "Inter_600SemiBold", fontSize: 10 },
  candidateBio: { fontFamily: "Inter_400Regular", fontSize: 14, lineHeight: 20 },
  candidatePrompt: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9, gap: 3 },
  candidatePromptQuestion: { fontFamily: "Inter_600SemiBold", fontSize: 11 },
  candidatePromptAnswer: { fontFamily: "Inter_500Medium", fontSize: 13, lineHeight: 18 },
  interestRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 },
  interestPill: { overflow: "hidden", borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5, fontFamily: "Inter_500Medium", fontSize: 12 },
  photoMoreButton: { position: "absolute", top: 16, left: 16, zIndex: 4, width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  discoveryActionsOverlay: { ...StyleSheet.absoluteFillObject, top: undefined, height: 68, zIndex: 8, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 54 },
  discoveryAction: { width: 58, height: 58, alignItems: "center", justifyContent: "center", backgroundColor: "transparent" },
  quotaUpgrade: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  benefitSection: { gap: 8 },
  likesCarousel: { gap: 10, paddingRight: 4 },
  likesCard: { width: 164, borderWidth: 1, borderRadius: 18, padding: 8, overflow: "hidden" },
  likesPhoto: { width: "100%", height: 142, borderRadius: 13 },
  likesPhotoPlaceholder: { alignItems: "center", justifyContent: "center" },
  likesSpotlight: { position: "absolute", top: 14, left: 14, width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  likesName: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  likesDistance: { fontFamily: "Inter_400Regular", fontSize: 11, marginTop: 2 },
  likesActions: { flexDirection: "row", justifyContent: "space-between", marginTop: 8 },
  likesPass: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  likesLike: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  recentPassRow: { minHeight: 64, borderWidth: 1, borderRadius: 16, padding: 8, flexDirection: "row", alignItems: "center", gap: 10 },
  recentPassPhoto: { width: 46, height: 46, borderRadius: 13 },
  recentPassText: { flex: 1 },
  rewindButton: { minHeight: 36, borderRadius: 18, paddingHorizontal: 10, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5 },
  rewindButtonText: { fontFamily: "Inter_600SemiBold", fontSize: 11, color: "#fff" },
  lockedBenefit: { minHeight: 74, borderWidth: 1, borderRadius: 18, padding: 12, flexDirection: "row", alignItems: "center", gap: 10 },
  benefitIcon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  lockedBenefitText: { flex: 1, gap: 2 },
  benefitRetry: { minHeight: 56, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  spotlightPanel: { borderWidth: 1, borderRadius: 18, padding: 14, gap: 12 },
  spotlightTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  matchesHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 16 },
  matchQueryError: { minHeight: 120, padding: 0 },
  sectionTitle: { fontFamily: "Inter_700Bold", fontSize: 18 },
  countText: { fontFamily: "Inter_500Medium", fontSize: 14 },
  modalBackdrop: { ...StyleSheet.absoluteFillObject, zIndex: 10, alignItems: "center", justifyContent: "center", padding: 24 },
  shortcutModalBackdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "#0008" },
  modalSheet: { width: "100%", maxWidth: 520, maxHeight: "82%", alignSelf: "center", borderWidth: 1, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 18, gap: 12 },
  modalHeader: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  matchModal: { width: "100%", maxWidth: 360, borderRadius: 26, borderWidth: 1, padding: 24, alignItems: "center", gap: 14 },
  modalClose: { padding: 10 },
  reportBackdrop: { backgroundColor: "#0008" },
  reportModalScroll: { width: "100%", maxWidth: 380, flexGrow: 0, maxHeight: "90%" },
  reportModal: { borderRadius: 24, borderWidth: 1, padding: 20, gap: 10 },
  reportHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  reportClose: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  reportReasonList: { gap: 8 },
  reportReasonOption: { minHeight: 46, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 10 },
  reportRadio: { width: 20, height: 20, borderWidth: 1.5, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  reportRadioSelected: { width: 10, height: 10, borderRadius: 5 },
  reportReasonText: { flex: 1, fontFamily: "Inter_500Medium", fontSize: 14 },
  reportDetailsInput: { minHeight: 92, maxHeight: 150, borderWidth: 1, borderRadius: 14, padding: 12, fontFamily: "Inter_400Regular", fontSize: 14, lineHeight: 20 },
  reportCharacterCount: { alignSelf: "flex-end", fontFamily: "Inter_400Regular", fontSize: 11, marginTop: -6 },
  reportActions: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 4 },
  reportCancel: { flex: 1, marginTop: 0 },
  reportSubmit: { flex: 1, marginTop: 0 },
  busyOverlay: { ...StyleSheet.absoluteFillObject, zIndex: 9, alignItems: "center", justifyContent: "center" },
});

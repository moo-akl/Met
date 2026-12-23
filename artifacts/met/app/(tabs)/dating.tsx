import { Feather } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import {
  blockDatingUser,
  deleteDatingProfilePhoto,
  DatingCandidate,
  DatingProfileState,
  activateDatingSpotlight,
  getDatingLikes,
  getDatingRecentPasses,
  getDatingCandidates,
  getGetDatingProfileQueryKey,
  getGetDatingMatchesQueryKey,
  reportDatingUser,
  saveDatingProfile,
  swipeDatingCandidate,
  uploadDatingProfilePhoto,
  undoLatestDatingPass,
  updateDatingStatus,
  useGetDatingProfile,
} from "@workspace/api-client-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Location from "expo-location";
import { LinearGradient } from "expo-linear-gradient";
import {
  Stack,
  useFocusEffect,
  useLocalSearchParams,
  useRouter,
} from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Linking,
  Modal,
  PanResponder,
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

import { Avatar } from "@/components/Avatar";
import { AppHeader } from "@/components/AppHeader";
import { DatingUndoBar } from "@/components/DatingUndoBar";
import { DatingFullProfileModal } from "@/components/DatingFullProfileModal";
import { DatingTrustScore } from "@/components/DatingTrustScore";
import DatingProfileSetup from "@/components/DatingProfileSetup";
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
  refreshDatingQueries,
} from "@/lib/datingQueries";

const DATING_PASS_UNDO_WINDOW_MS = 10 * 60_000;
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
    notificationStatus?: string | string[];
  }>();
  const { t, lang } = useT();
  const { authedUid } = useApp();
  const queryClient = useQueryClient();
  const [permission, requestPermission] = Location.useForegroundPermissions();
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [isPhotoBusy, setIsPhotoBusy] = useState(false);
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
  const [editing, setEditing] = useState(false);
  const [isSubmittingSwipe, setIsSubmittingSwipe] = useState(false);
  const [lastPassedCandidate, setLastPassedCandidate] = useState<{
    candidate: DatingCandidate;
    expiresAt: number;
  } | null>(null);
  const [isUndoingPass, setIsUndoingPass] = useState(false);
  const autoLocationAttemptedRef = useRef(false);
  const locationInFlightRef = useRef(false);
  const handledNotificationRouteRef = useRef<string | null>(null);

  useEffect(() => {
    const open = Array.isArray(routeParams.open)
      ? routeParams.open[0]
      : routeParams.open;
    const notificationStatus = Array.isArray(routeParams.notificationStatus)
      ? routeParams.notificationStatus[0]
      : routeParams.notificationStatus;
    const routeKey = `${open ?? ""}:${notificationStatus ?? ""}`;
    if (
      routeKey === ":" ||
      handledNotificationRouteRef.current === routeKey
    ) {
      return;
    }
    handledNotificationRouteRef.current = routeKey;
    if (open === "likes") setActiveOverlay("likes");
    if (notificationStatus === "unavailable") {
      Alert.alert(t("common.error"), t("dating.notificationUnavailable"));
    }
    router.setParams({ open: undefined, notificationStatus: undefined });
  }, [routeParams.open, routeParams.notificationStatus, router, t]);

  const profileQuery = useGetDatingProfile({
    query: {
      queryKey: [...getGetDatingProfileQueryKey(), authedUid ?? "signed-out"],
      enabled: !!authedUid,
      staleTime: 60_000,
    },
  });
  const datingProfile = profileQuery.data;
  useFocusEffect(
    useCallback(() => {
      if (authedUid) void profileQuery.refetch();
      return undefined;
    }, [authedUid, profileQuery.refetch]),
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
    queryFn: () => getDatingCandidates({ lat: coords!.lat, lng: coords!.lng }),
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
    enabled:
      !!datingProfile?.hasProfile &&
      datingProfile.isActive &&
      datingProfile.tier === "pro" &&
      !!coords &&
      candidatesQuery.isSuccess,
    staleTime: 30_000,
  });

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

  const saveMutation = useMutation({
    mutationFn: (input: Parameters<typeof saveDatingProfile>[0]) =>
      saveDatingProfile(input),
    onSuccess: async () => {
      setEditing(false);
      setCoords(null);
      await refreshDatingQueries(queryClient, { profile: true });
    },
  });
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

  const addPhoto = useCallback(async () => {
    if (isPhotoBusy) return;
    setIsPhotoBusy(true);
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
      setIsPhotoBusy(false);
    }
  }, [isPhotoBusy, queryClient, t]);

  const removePhoto = useCallback(
    async (photoId: string) => {
      if (isPhotoBusy) return;
      setIsPhotoBusy(true);
      try {
        await deleteDatingProfilePhoto(photoId);
        await refreshDatingQueries(queryClient, { profile: true });
      } catch {
        Alert.alert(t("common.error"), t("dating.photoRemoveFailed"));
      } finally {
        setIsPhotoBusy(false);
      }
    },
    [isPhotoBusy, queryClient, t],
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
    async (candidate: DatingCandidate, direction: "like" | "pass") => {
      if (isSubmittingSwipe) return;
      if (
        direction === "like" &&
        isDatingLikeLimitReached(
          datingProfile?.tier,
          datingProfile?.likesRemaining,
        )
      ) {
        showLikeLimit();
        return;
      }
      setIsSubmittingSwipe(true);
      const swipeStartedAt = Date.now();
      try {
        const result = await swipeDatingCandidate({
          targetUid: candidate.uid,
          direction,
        });
        setLastPassedCandidate(
          direction === "pass"
            ? {
                candidate,
                expiresAt: swipeStartedAt + DATING_PASS_UNDO_WINDOW_MS,
              }
            : null,
        );
        await Promise.all([
          candidatesQuery.refetch(),
          queryClient.invalidateQueries({ queryKey: DATING_LIKES_QUERY_KEY }),
          queryClient.invalidateQueries({
            queryKey: DATING_RECENT_PASSES_QUERY_KEY,
          }),
          direction === "like"
            ? profileQuery.refetch()
            : Promise.resolve(undefined),
        ]);
        if (result.matched) {
          await queryClient.invalidateQueries({
            queryKey: getGetDatingMatchesQueryKey(),
          });
          if (direction === "like") setMatchedCandidate(candidate);
        }
      } catch {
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
        await refreshDatingQueries(queryClient, { profile: true });
        Alert.alert(t("common.error"), t("common.tryAgain"));
      } finally {
        setIsSubmittingSwipe(false);
      }
    },
    [
      isSubmittingSwipe,
      candidatesQuery,
      datingProfile,
      profileQuery,
      queryClient,
      showLikeLimit,
      t,
    ],
  );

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
      {datingProfile?.hasProfile && !editing ? (
        <AppHeader
          compact
          title={t("dating.title")}
          actions={[
            {
              icon: "edit-3",
              onPress: () => setEditing(true),
              accessibilityLabel: t("dating.wizardTitle"),
            },
          ]}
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
      ) : !datingProfile?.hasProfile || editing ? (
        <DatingProfileSetup
          initialProfile={datingProfile}
          photos={datingProfile?.photos ?? []}
          photoLimit={
            datingProfile?.photoLimit === undefined
              ? 3
              : datingProfile.photoLimit
          }
          isSubmitting={saveMutation.isPending}
          isPhotoBusy={isPhotoBusy}
          onSubmit={async (input) => {
            await saveMutation.mutateAsync(input);
          }}
          onAddPhoto={addPhoto}
          onRemovePhoto={removePhoto}
          onCancel={
            datingProfile?.hasProfile ? () => setEditing(false) : undefined
          }
        />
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
                  disabled={isSubmittingSwipe}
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
                  <Pressable
                    onPress={() => void candidatesQuery.refetch()}
                    style={[styles.secondaryButton, { borderColor: colors.border }]}
                  >
                    <Text style={[styles.secondaryButtonText, { color: colors.foreground }]}>
                      {t("dating.refresh")}
                    </Text>
                  </Pressable>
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
      !editing &&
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
            disabled={isSubmittingSwipe}
            accessibilityRole="button"
            accessibilityLabel={t("dating.pass")}
            accessibilityState={{ disabled: isSubmittingSwipe }}
            testID="dating-discovery-pass"
            hitSlop={14}
            style={({ pressed }) => [
              styles.discoveryAction,
              { opacity: isSubmittingSwipe || pressed ? 0.55 : 1 },
            ]}
          >
            <Feather name="x" size={34} color={colors.destructive} />
          </Pressable>
          <Pressable
            onPress={() => void submitSwipe(currentCandidate, "like")}
            disabled={isSubmittingSwipe}
            accessibilityRole="button"
            accessibilityLabel={t("dating.like")}
            accessibilityState={{ disabled: isSubmittingSwipe }}
            testID="dating-discovery-like"
            hitSlop={14}
            style={({ pressed }) => [
              styles.discoveryAction,
              { opacity: isSubmittingSwipe || pressed ? 0.55 : 1 },
            ]}
          >
            <Feather name="heart" size={30} color={colors.primary} />
          </Pressable>
        </View>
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
                ) : datingProfile?.tier === "pro" ? (
                  <LikesYouSection
                    candidates={likesYouQuery.data ?? []}
                    isLoading={likesYouQuery.isPending}
                    isError={likesYouQuery.isError}
                    disabled={isSubmittingSwipe}
                    colors={colors}
                    t={t}
                    onLike={(candidate) => void submitSwipe(candidate, "like")}
                    onPass={(candidate) => void submitSwipe(candidate, "pass")}
                    onRetry={() => void likesYouQuery.refetch()}
                  />
                ) : (
                  <LockedBenefitCard
                    title={t("dating.likesYou")}
                    body={t("dating.likesYouProHint")}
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
          disabled={isSubmittingSwipe}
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
  const pan = useRef(new Animated.ValueXY()).current;
  const [photoIndex, setPhotoIndex] = useState(0);
  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;
  const photoUrls =
    candidate.photoUrls?.length > 0
      ? candidate.photoUrls
      : candidate.photoUrl
        ? [candidate.photoUrl]
        : [];
  const onSwipeRef = useRef(onSwipe);
  onSwipeRef.current = onSwipe;
  useEffect(() => {
    pan.setValue({ x: 0, y: 0 });
    setPhotoIndex(0);
  }, [candidate.uid, pan]);
  const responder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_event, gesture) =>
        !disabledRef.current &&
        Math.abs(gesture.dx) > 8 &&
        Math.abs(gesture.dx) > Math.abs(gesture.dy),
      onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], {
        useNativeDriver: false,
      }),
      onPanResponderRelease: (_event, gesture) => {
        if (disabledRef.current) {
          Animated.spring(pan, {
            toValue: { x: 0, y: 0 },
            useNativeDriver: true,
          }).start();
        } else if (gesture.dx > 100) {
          Animated.timing(pan, {
            toValue: { x: 420, y: gesture.dy },
            duration: 160,
            useNativeDriver: true,
          }).start(() => onSwipeRef.current("like"));
        } else if (gesture.dx < -100) {
          Animated.timing(pan, {
            toValue: { x: -420, y: gesture.dy },
            duration: 160,
            useNativeDriver: true,
          }).start(() => onSwipeRef.current("pass"));
        } else {
          Animated.spring(pan, {
            toValue: { x: 0, y: 0 },
            useNativeDriver: true,
            bounciness: 5,
          }).start();
        }
      },
    }),
  ).current;
  const rotate = pan.x.interpolate({
    inputRange: [-220, 0, 220],
    outputRange: ["-8deg", "0deg", "8deg"],
  });
  return (
    <View>
      <Animated.View
        {...responder.panHandlers}
        style={[
          styles.candidateCard,
          {
            transform: [...pan.getTranslateTransform(), { rotate }],
          },
        ]}
      >
        {photoUrls.length > 0 ? (
          <Pressable
            onPress={onOpenProfile}
            accessibilityRole="button"
            accessibilityLabel={t("dating.openProfile")}
            testID="dating-candidate-open-profile"
          >
            <Image
              source={{ uri: photoUrls[photoIndex] }}
              style={[styles.candidatePhoto, { height: photoHeight }]}
              contentFit="cover"
              cachePolicy="memory-disk"
            />
          </Pressable>
        ) : (
          <Pressable
            onPress={onOpenProfile}
            accessibilityRole="button"
            accessibilityLabel={t("dating.openProfile")}
            testID="dating-candidate-open-profile"
            style={[
              styles.candidatePhotoPlaceholder,
              { backgroundColor: colors.muted, height: photoHeight },
            ]}
          >
            <Feather name="user" size={64} color={colors.mutedForeground} />
          </Pressable>
        )}
        <LinearGradient
          pointerEvents="none"
          colors={["transparent", "rgba(12, 22, 16, 0.72)"]}
          locations={[0.08, 1]}
          style={[styles.candidatePhotoGradient, { height: Math.min(photoHeight * 0.34, 210) }]}
        />
        <View pointerEvents="none" style={styles.candidatePhotoSummary}>
          <View style={styles.candidatePhotoIdentity}>
            <Text style={styles.candidateNameOnPhoto} numberOfLines={1}>
              {candidate.displayName}, {candidate.age}
            </Text>
            <Text style={styles.distanceOnPhoto}>
              {t("dating.aboutDistance", { count: candidate.approximateDistanceKm })}
            </Text>
          </View>
          {trustScore !== undefined && reviewCount !== undefined ? (
            <View style={[styles.trustOverlay, { backgroundColor: colors.card }]}>
              <DatingTrustScore score={trustScore} reviewCount={reviewCount} t={t} />
            </View>
          ) : null}
        </View>
        {photoUrls.length > 1 ? (
          <>
            <View
              style={[styles.photoPageDots, { top: photoHeight - 12 }]}
              pointerEvents="none"
            >
              {photoUrls.map((_, index) => (
                <View
                  key={`${candidate.uid}-photo-dot-${index}`}
                  style={[
                    styles.photoPageDot,
                    { opacity: index === photoIndex ? 1 : 0.45 },
                  ]}
                />
              ))}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("dating.nextPhoto", {
                current: photoIndex + 1,
                total: photoUrls.length,
              })}
              testID="dating-candidate-next-photo"
              onPress={() => setPhotoIndex((index) => (index + 1) % photoUrls.length)}
              style={[styles.photoNextButton, { top: photoHeight / 2 - 19 }]}
            >
              <Feather name="chevron-right" size={21} color="#fff" />
            </Pressable>
          </>
        ) : null}
        {candidate.isSpotlight ? (
          <View style={[styles.candidateSpotlight, { backgroundColor: colors.primary }]}>
            <Feather name="star" size={12} color="#fff" />
            <Text style={styles.candidateSpotlightText}>{t("dating.spotlightBadge")}</Text>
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
        <View style={styles.candidateInfo}>
          {candidate.bio ? (
            <Text style={[styles.candidateBio, { color: colors.mutedForeground }]} numberOfLines={3}>
              {candidate.bio}
            </Text>
          ) : null}
          {candidate.prompts?.[0] ? (
            <View style={[styles.candidatePrompt, { backgroundColor: colors.muted }]}>
              <Text style={[styles.candidatePromptQuestion, { color: colors.primary }]}>
                {t(`dating.prompts.${candidate.prompts[0].questionId}`)}
              </Text>
              <Text style={[styles.candidatePromptAnswer, { color: colors.foreground }]} numberOfLines={2}>
                {candidate.prompts[0].answer}
              </Text>
            </View>
          ) : null}
          {candidate.interests.length > 0 ? (
            <View style={styles.interestRow}>
              {candidate.interests.slice(0, 4).map((interest) => (
                <Text key={interest} style={[styles.interestPill, { color: colors.foreground, backgroundColor: colors.muted }]}>
                  {interest}
                </Text>
              ))}
            </View>
          ) : null}
        </View>
      </Animated.View>
    </View>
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
        {t("dating.aboutDistance", { count: candidate.approximateDistanceKm })}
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
                {t("dating.aboutDistance", { count: candidate.approximateDistanceKm })}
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
  candidateCard: { borderRadius: 23, overflow: "hidden" },
  candidatePhoto: { width: "100%", height: 270, borderRadius: 24 },
  candidatePhotoPlaceholder: { width: "100%", height: 270, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  candidatePhotoGradient: { position: "absolute", left: 0, right: 0, bottom: 0 },
  candidatePhotoSummary: { position: "absolute", left: 15, right: 14, bottom: 16, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 10 },
  candidatePhotoIdentity: { flex: 1, paddingBottom: 2 },
  candidateNameOnPhoto: { color: "#fff", fontFamily: "PlayfairDisplay_400Regular", fontSize: 29, lineHeight: 34, textShadowColor: "#0008", textShadowRadius: 8, textShadowOffset: { width: 0, height: 2 } },
  distanceOnPhoto: { color: "#fff", fontFamily: "DMSans_500Medium", fontSize: 11, marginTop: 3, opacity: 0.94, textShadowColor: "#0008", textShadowRadius: 5, textShadowOffset: { width: 0, height: 1 } },
  trustOverlay: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 5, maxWidth: "55%" },
  photoPageDots: { position: "absolute", top: 258, alignSelf: "center", flexDirection: "row", gap: 5, zIndex: 3 },
  photoPageDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#fff" },
  photoNextButton: { position: "absolute", top: 128, right: 20, zIndex: 4, width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: "#0007" },
  candidateInfo: { paddingHorizontal: 3, paddingTop: 12, paddingBottom: 6, gap: 8 },
  candidateSpotlight: { position: "absolute", top: 20, right: 20, zIndex: 3, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6, flexDirection: "row", alignItems: "center", gap: 5 },
  candidateSpotlightText: { fontFamily: "Inter_600SemiBold", fontSize: 11, color: "#fff" },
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

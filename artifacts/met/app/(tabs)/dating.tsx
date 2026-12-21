import { Feather } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Image } from "expo-image";
import {
  blockDatingUser,
  deleteDatingProfile,
  DatingCandidate,
  DatingGender,
  DatingMatchItem,
  getDatingCandidates,
  getDatingMatches,
  getGetDatingMatchesQueryKey,
  reportDatingUser,
  saveDatingProfile,
  swipeDatingCandidate,
  undoLatestDatingPass,
  unmatchDatingUser,
  updateDatingStatus,
  useGetDatingProfile,
} from "@workspace/api-client-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Location from "expo-location";
import { Stack, useRouter } from "expo-router";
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
  View,
} from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/Avatar";
import { AppHeader } from "@/components/AppHeader";
import { DatingQueryError } from "@/components/DatingQueryError";
import { DatingUndoBar } from "@/components/DatingUndoBar";
import { useApp } from "@/contexts/AppContext";
import { useColors } from "@/hooks/useColors";
import { useT } from "@/lib/i18n";
import { runDatingUnmatchFlow } from "@/lib/datingUnmatch";
import {
  DATING_CANDIDATES_QUERY_KEY,
  refreshDatingQueries,
} from "@/lib/datingQueries";
import { getDatingMatchListState } from "@/lib/datingQueryState";
import { subscribeToDatingMatchMirrors } from "@/lib/firestore/dating";

const GENDERS: DatingGender[] = ["woman", "man", "nonbinary", "another"];
const DISTANCE_OPTIONS = [10, 25, 50, 100];
const MIN_AGE = 18;
const MAX_AGE = 100;
const DATING_PASS_UNDO_WINDOW_MS = 10 * 60_000;
type DatingReportReason = Parameters<typeof reportDatingUser>[0]["reason"];
const REPORT_REASONS: DatingReportReason[] = [
  "inappropriate",
  "harassment",
  "spam",
  "underage",
  "other",
];

function toUtcDate(date: Date): Date {
  return new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 12),
  );
}

function formatDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function fromDateOnly(value: string | null | undefined): Date | null {
  if (!value) return null;
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

function DatingScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t } = useT();
  const { authedUid } = useApp();
  const queryClient = useQueryClient();
  const [permission, requestPermission] = Location.useForegroundPermissions();
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [birthDate, setBirthDate] = useState<Date | null>(null);
  const [birthPickerOpen, setBirthPickerOpen] = useState(false);
  const [gender, setGender] = useState<DatingGender | null>(null);
  const [interestedIn, setInterestedIn] = useState<DatingGender[]>([]);
  const [minAge, setMinAge] = useState(18);
  const [maxAge, setMaxAge] = useState(35);
  const [maxDistanceKm, setMaxDistanceKm] = useState(25);
  const [confirmAdult, setConfirmAdult] = useState(false);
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
  const [unmatchingUid, setUnmatchingUid] = useState<string | null>(null);

  const profileQuery = useGetDatingProfile({
    query: { enabled: !!authedUid, staleTime: 60_000 },
  });
  const datingProfile = profileQuery.data;

  useEffect(() => {
    if (!datingProfile?.hasProfile) return;
    setConfirmAdult(true);
    setBirthDate(fromDateOnly(datingProfile.birthDate));
    setGender(datingProfile.gender);
    setInterestedIn(datingProfile.interestedIn);
    setMinAge(datingProfile.minAge);
    setMaxAge(datingProfile.maxAge);
    setMaxDistanceKm(datingProfile.maxDistanceKm);
  }, [
    datingProfile?.hasProfile,
    datingProfile?.birthDate,
    datingProfile?.gender,
    datingProfile?.interestedIn,
    datingProfile?.minAge,
    datingProfile?.maxAge,
    datingProfile?.maxDistanceKm,
  ]);

  const candidatesQuery = useQuery({
    queryKey: [...DATING_CANDIDATES_QUERY_KEY, coords?.lat, coords?.lng],
    queryFn: () => getDatingCandidates({ lat: coords!.lat, lng: coords!.lng }),
    enabled: !!datingProfile?.isActive && !!coords && !!authedUid,
    staleTime: 60_000,
  });
  const matchesQuery = useQuery({
    queryKey: getGetDatingMatchesQueryKey(),
    queryFn: () => getDatingMatches(),
    enabled: !!datingProfile?.hasProfile && !!authedUid,
    staleTime: 30_000,
  });

  useEffect(() => {
    if (!authedUid) return;
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;
    void subscribeToDatingMatchMirrors(authedUid, (_peerUids, isInitial) => {
      if (cancelled || isInitial) return;
      void refreshDatingQueries(queryClient);
    }).then((stop) => {
      if (cancelled) stop();
      else unsubscribe = stop;
    });
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [authedUid, queryClient]);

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
      setConfirmAdult(false);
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
  const deleteMutation = useMutation({
    mutationFn: () => deleteDatingProfile(),
    onSuccess: async () => {
      setCoords(null);
      setBirthDate(null);
      setGender(null);
      setInterestedIn([]);
      setLastPassedCandidate(null);
      setConfirmAdult(false);
      await refreshDatingQueries(queryClient, { profile: true });
    },
    onError: () => Alert.alert(t("common.error"), t("common.tryAgain")),
  });

  const loadLocation = useCallback(async () => {
    setLocationError(null);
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
    }
  }, [permission, requestPermission, t]);

  const toggleGenderInterest = (value: DatingGender) => {
    setInterestedIn((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value],
    );
  };

  const handleSave = async () => {
    if (!birthDate || !gender || interestedIn.length === 0 || !confirmAdult) {
      Alert.alert(t("dating.setupTitle"), t("dating.setupBody"));
      return;
    }
    if (minAge > maxAge) {
      Alert.alert(t("dating.preferences"), t("dating.ageRangeError"));
      return;
    }
    try {
      await saveMutation.mutateAsync({
        birthDate: toUtcDate(birthDate).toISOString(),
        gender,
        interestedIn,
        minAge,
        maxAge,
        maxDistanceKm,
        confirmAdult,
      });
    } catch {
      Alert.alert(t("common.error"), t("common.tryAgain"));
    }
  };

  const submitSwipe = useCallback(
    async (candidate: DatingCandidate, direction: "like" | "pass") => {
      if (isSubmittingSwipe) return;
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
        await candidatesQuery.refetch();
        if (result.matched) {
          await queryClient.invalidateQueries({
            queryKey: getGetDatingMatchesQueryKey(),
          });
          if (direction === "like") setMatchedCandidate(candidate);
        }
      } catch {
        await refreshDatingQueries(queryClient);
        Alert.alert(t("common.error"), t("common.tryAgain"));
      } finally {
        setIsSubmittingSwipe(false);
      }
    },
    [isSubmittingSwipe, candidatesQuery, queryClient, t],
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
            [...DATING_CANDIDATES_QUERY_KEY, coords.lat, coords.lng],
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
    } catch {
      Alert.alert(t("common.error"), t("common.tryAgain"));
    } finally {
      setIsUndoingPass(false);
    }
  };

  const candidates = candidatesQuery.data ?? [];
  const currentCandidate = candidates[0] ?? null;
  const matches = matchesQuery.data ?? [];
  const matchesState = getDatingMatchListState({
    isLoading: matchesQuery.isPending,
    isError: matchesQuery.isError,
    matchCount: matches.length,
  });

  const handlePause = () => {
    if (!datingProfile) return;
    statusMutation.mutate({ isActive: !datingProfile.isActive });
  };

  const handleLeave = () => {
    Alert.alert(t("dating.leaveTitle"), t("dating.leaveBody"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("dating.leave"),
        style: "destructive",
        onPress: () => deleteMutation.mutate(undefined),
      },
    ]);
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

  const handleUnmatch = (match: DatingMatchItem) => {
    Alert.alert(t("dating.unmatchTitle"), t("dating.unmatchBody"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("dating.unmatch"),
        style: "destructive",
        onPress: async () => {
          setUnmatchingUid(match.uid);
          try {
            await runDatingUnmatchFlow(
              match.uid,
              unmatchDatingUser,
              () => {
                queryClient.setQueryData<DatingMatchItem[]>(
                  getGetDatingMatchesQueryKey(),
                  (current) => current?.filter((item) => item.uid !== match.uid),
                );
                void refreshDatingQueries(queryClient);
              },
              () => {},
            );
          } catch {
            Alert.alert(t("common.error"), t("common.tryAgain"));
          } finally {
            setUnmatchingUid(null);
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

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader
        compact
        title={t("dating.title")}
        actions={
          datingProfile?.hasProfile
            ? [
                {
                  icon: "sliders",
                  onPress: () => setEditing(true),
                  accessibilityLabel: t("dating.preferences"),
                },
              ]
            : []
        }
      />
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
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: insets.bottom + 32 },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={[styles.introCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.heartMark, { backgroundColor: `${colors.primary}18` }]}>
              <Feather name="heart" size={22} color={colors.primary} />
            </View>
            <Text style={[styles.heading, { color: colors.foreground }]}>
              {t("dating.setupTitle")}
            </Text>
            <Text style={[styles.body, { color: colors.mutedForeground }]}>
              {t("dating.setupBody")}
            </Text>
          </View>
          {datingProfile?.hasProfile ? (
            <Pressable onPress={() => setEditing(false)} style={styles.editCancel}>
              <Text style={[styles.secondaryButtonText, { color: colors.mutedForeground }]}>
                {t("common.cancel")}
              </Text>
            </Pressable>
          ) : null}

          <Text style={[styles.fieldLabel, { color: colors.foreground }]}>
            {t("dating.birthday")}
          </Text>
          <Pressable
            onPress={() => setBirthPickerOpen(true)}
            style={[styles.inputButton, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <Feather name="calendar" size={18} color={colors.primary} />
            <Text style={[styles.inputButtonText, { color: birthDate ? colors.foreground : colors.mutedForeground }]}>
              {birthDate ? formatDate(birthDate) : t("dating.chooseBirthday")}
            </Text>
          </Pressable>
          {birthPickerOpen ? (
            <DateTimePicker
              value={birthDate ?? new Date(new Date().getFullYear() - 18, 0, 1)}
              mode="date"
              maximumDate={new Date(new Date().getFullYear() - 18, new Date().getMonth(), new Date().getDate())}
              minimumDate={new Date(1900, 0, 1)}
              display={Platform.OS === "ios" ? "spinner" : "default"}
              onChange={(event, selected) => {
                if (Platform.OS !== "ios") setBirthPickerOpen(false);
                if (event.type !== "dismissed" && selected) setBirthDate(selected);
              }}
            />
          ) : null}

          <Text style={[styles.fieldLabel, { color: colors.foreground }]}>
            {t("dating.yourGender")}
          </Text>
          <View style={styles.chipWrap}>
            {GENDERS.map((value) => (
              <ChoiceChip
                key={value}
                label={t(`dating.gender.${value}`)}
                selected={gender === value}
                onPress={() => setGender(value)}
                colors={colors}
              />
            ))}
          </View>

          <Text style={[styles.fieldLabel, { color: colors.foreground }]}>
            {t("dating.lookingFor")}
          </Text>
          <View style={styles.chipWrap}>
            {GENDERS.map((value) => (
              <ChoiceChip
                key={value}
                label={t(`dating.gender.${value}`)}
                selected={interestedIn.includes(value)}
                onPress={() => toggleGenderInterest(value)}
                colors={colors}
              />
            ))}
          </View>

          <Text style={[styles.fieldLabel, { color: colors.foreground }]}>
            {t("dating.ageRange", { min: minAge, max: maxAge })}
          </Text>
          <View style={styles.ageControls}>
            <AgeStepper
              label={t("dating.fromAge")}
              value={minAge}
              min={MIN_AGE}
              max={maxAge}
              onChange={setMinAge}
              colors={colors}
              t={t}
            />
            <AgeStepper
              label={t("dating.toAge")}
              value={maxAge}
              min={minAge}
              max={MAX_AGE}
              onChange={setMaxAge}
              colors={colors}
              t={t}
            />
          </View>

          <Text style={[styles.fieldLabel, { color: colors.foreground }]}>
            {t("dating.distance")}
          </Text>
          <View style={styles.chipWrap}>
            {DISTANCE_OPTIONS.map((distance) => (
              <ChoiceChip
                key={distance}
                label={t("dating.km", { count: distance })}
                selected={maxDistanceKm === distance}
                onPress={() => setMaxDistanceKm(distance)}
                colors={colors}
              />
            ))}
          </View>

          <Pressable
            onPress={() => setConfirmAdult((current) => !current)}
            style={styles.consentRow}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: confirmAdult }}
          >
            <View
              style={[
                styles.checkbox,
                {
                  borderColor: confirmAdult ? colors.primary : colors.border,
                  backgroundColor: confirmAdult ? colors.primary : "transparent",
                },
              ]}
            >
              {confirmAdult ? <Feather name="check" size={14} color="#fff" /> : null}
            </View>
            <Text style={[styles.consentText, { color: colors.foreground }]}>
              {t("dating.adultConsent")}
            </Text>
          </Pressable>

          <Pressable
            disabled={saveMutation.isPending}
            onPress={() => void handleSave()}
            style={({ pressed }) => [
              styles.primaryButton,
              { backgroundColor: colors.primary, opacity: pressed || saveMutation.isPending ? 0.75 : 1 },
            ]}
          >
            {saveMutation.isPending ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryButtonText}>{t("dating.start")}</Text>
            )}
          </Pressable>
        </ScrollView>
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: insets.bottom + 36 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.discoveryHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.heading, { color: colors.foreground }]}>
                {datingProfile.isActive ? t("dating.discoverTitle") : t("dating.pausedTitle")}
              </Text>
              <Text style={[styles.body, { color: colors.mutedForeground }]}>
                {datingProfile.isActive ? t("dating.discoverBody") : t("dating.pausedBody")}
              </Text>
            </View>
            <Pressable
              onPress={() => handlePause()}
              disabled={statusMutation.isPending}
              accessibilityLabel={datingProfile.isActive ? t("dating.pause") : t("dating.resume")}
              style={[styles.iconButton, { borderColor: colors.border, backgroundColor: colors.card }]}
            >
              {statusMutation.isPending ? (
                <ActivityIndicator color={colors.primary} size="small" />
              ) : (
                <Feather
                  name={datingProfile.isActive ? "pause" : "play"}
                  size={18}
                  color={colors.primary}
                />
              )}
            </Pressable>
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
                  <Pressable
                    onPress={() => void loadLocation()}
                    style={[styles.primaryButton, { backgroundColor: colors.primary, marginTop: 16 }]}
                  >
                    <Text style={styles.primaryButtonText}>{t("dating.enableLocation")}</Text>
                  </Pressable>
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
                  colors={colors}
                  t={t}
                  onSwipe={(direction) => void submitSwipe(currentCandidate, direction)}
                  onBlock={() => handleBlock(currentCandidate)}
                  onReport={() => handleReport(currentCandidate)}
                  onOpenChat={() => handleOpenDatingChat(currentCandidate.uid)}
                  isMatched={matches.some((match) => match.uid === currentCandidate.uid)}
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

          <View style={styles.matchesHeader}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
              {t("dating.matches")}
            </Text>
            {!matchesQuery.isError ? (
              <Text style={[styles.countText, { color: colors.mutedForeground }]}>
                {matches.length}
              </Text>
            ) : null}
          </View>
          {matchesState === "loading" ? (
            <ActivityIndicator color={colors.primary} />
          ) : matchesState === "error" ? (
            <View style={[styles.cardPlaceholder, styles.matchQueryError, { borderColor: colors.border }]}>
              <DatingQueryError
                message={t("dating.loadError")}
                retryLabel={t("common.retry")}
                onRetry={() => void matchesQuery.refetch()}
                testID="dating-matches"
              />
            </View>
          ) : matchesState === "empty" ? (
            <Text style={[styles.body, { color: colors.mutedForeground }]}>
              {t("dating.noMatches")}
            </Text>
          ) : (
            matches.map((match) => (
              <MatchRow
                key={match.uid}
                match={match}
                colors={colors}
                t={t}
                onChat={() => handleOpenDatingChat(match.uid)}
                onUnmatch={() => handleUnmatch(match)}
                isUnmatching={unmatchingUid === match.uid}
                onBlock={() => handleBlock({
                  uid: match.uid,
                  displayName: match.displayName,
                  photoUrl: match.photoUrl,
                  bio: null,
                  age: match.age,
                  interests: [],
                  approximateDistanceKm: 1,
                })}
              />
            ))
          )}

          <Pressable
            onPress={handleLeave}
            style={[styles.leaveButton, { borderColor: colors.border }]}
          >
            <Text style={[styles.leaveText, { color: colors.destructive }]}>
              {t("dating.leave")}
            </Text>
          </Pressable>
        </ScrollView>
      )}

      {birthPickerOpen && Platform.OS === "ios" ? (
        <View style={[styles.datePickerBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Pressable onPress={() => setBirthPickerOpen(false)}>
            <Text style={[styles.secondaryButtonText, { color: colors.primary }]}>
              {t("common.done")}
            </Text>
          </Pressable>
        </View>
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

      {deleteMutation.isPending ? (
        <View style={[styles.busyOverlay, { backgroundColor: `${colors.background}CC` }]}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : null}
    </View>
  );
}

function ChoiceChip({
  label,
  selected,
  onPress,
  colors,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  colors: ReturnType<typeof useColors>;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[
        styles.choiceChip,
        {
          backgroundColor: selected ? colors.primary : colors.card,
          borderColor: selected ? colors.primary : colors.border,
        },
      ]}
    >
      <Text style={[styles.choiceText, { color: selected ? "#fff" : colors.foreground }]}>
        {label}
      </Text>
    </Pressable>
  );
}

function AgeStepper({
  label,
  value,
  min,
  max,
  onChange,
  colors,
  t,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  colors: ReturnType<typeof useColors>;
  t: (key: string, options?: Record<string, unknown>) => string;
}) {
  return (
    <View style={[styles.ageStepper, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text style={[styles.ageLabel, { color: colors.mutedForeground }]}>{label}</Text>
      <View style={styles.ageStepperRow}>
        <Pressable
          onPress={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          accessibilityLabel={t("dating.decreaseAge")}
          style={styles.stepButton}
        >
          <Feather name="minus" size={16} color={colors.foreground} />
        </Pressable>
        <Text style={[styles.ageValue, { color: colors.foreground }]}>{value}</Text>
        <Pressable
          onPress={() => onChange(Math.min(max, value + 1))}
          disabled={value >= max}
          accessibilityLabel={t("dating.increaseAge")}
          style={styles.stepButton}
        >
          <Feather name="plus" size={16} color={colors.foreground} />
        </Pressable>
      </View>
    </View>
  );
}

function CandidateCard({
  candidate,
  colors,
  t,
  onSwipe,
  onBlock,
  onReport,
  onOpenChat,
  isMatched,
  disabled,
}: {
  candidate: DatingCandidate;
  colors: ReturnType<typeof useColors>;
  t: (key: string, options?: Record<string, unknown>) => string;
  onSwipe: (direction: "like" | "pass") => void;
  onBlock: () => void;
  onReport: () => void;
  onOpenChat: () => void;
  isMatched: boolean;
  disabled: boolean;
}) {
  const pan = useRef(new Animated.ValueXY()).current;
  const onSwipeRef = useRef(onSwipe);
  onSwipeRef.current = onSwipe;
  useEffect(() => {
    pan.setValue({ x: 0, y: 0 });
  }, [candidate.uid, pan]);
  const responder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_event, gesture) =>
        Math.abs(gesture.dx) > 8 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
      onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], {
        useNativeDriver: false,
      }),
      onPanResponderRelease: (_event, gesture) => {
        if (gesture.dx > 100) {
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
  const likeOpacity = pan.x.interpolate({
    inputRange: [0, 80, 150],
    outputRange: [0, 0.5, 1],
    extrapolate: "clamp",
  });
  const passOpacity = pan.x.interpolate({
    inputRange: [-150, -80, 0],
    outputRange: [1, 0.5, 0],
    extrapolate: "clamp",
  });

  return (
    <View>
      <Animated.View
        {...responder.panHandlers}
        style={[
          styles.candidateCard,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
            transform: [...pan.getTranslateTransform(), { rotate }],
          },
        ]}
      >
        {candidate.photoUrl ? (
          <Image
            source={{ uri: candidate.photoUrl }}
            style={styles.candidatePhoto}
            contentFit="cover"
            cachePolicy="memory-disk"
          />
        ) : (
          <View style={[styles.candidatePhotoPlaceholder, { backgroundColor: colors.muted }]}>
            <Feather name="user" size={64} color={colors.mutedForeground} />
          </View>
        )}
        <Animated.View style={[styles.swipeStamp, styles.likeStamp, { opacity: likeOpacity, borderColor: colors.primary }]}>
          <Text style={[styles.stampText, { color: colors.primary }]}>{t("dating.like")}</Text>
        </Animated.View>
        <Animated.View style={[styles.swipeStamp, styles.passStamp, { opacity: passOpacity, borderColor: colors.destructive }]}>
          <Text style={[styles.stampText, { color: colors.destructive }]}>{t("dating.pass")}</Text>
        </Animated.View>
        <View style={styles.candidateInfo}>
          <View style={styles.candidateTopLine}>
            <Text style={[styles.candidateName, { color: colors.foreground }]} numberOfLines={1}>
              {candidate.displayName}, {candidate.age}
            </Text>
            <Text style={[styles.distanceBadge, { color: colors.mutedForeground }]}>
              {t("dating.aboutDistance", { count: candidate.approximateDistanceKm })}
            </Text>
          </View>
          {candidate.bio ? (
            <Text style={[styles.candidateBio, { color: colors.mutedForeground }]} numberOfLines={3}>
              {candidate.bio}
            </Text>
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
      <View style={styles.actionsRow}>
        <Pressable
          onPress={onBlock}
          accessibilityLabel={t("dating.block")}
          style={[styles.smallAction, { borderColor: colors.border, backgroundColor: colors.card }]}
        >
          <Feather name="slash" size={17} color={colors.destructive} />
        </Pressable>
        <Pressable
          onPress={() => onSwipe("pass")}
          disabled={disabled}
          accessibilityLabel={t("dating.pass")}
          style={[styles.roundAction, { borderColor: colors.border, backgroundColor: colors.card }]}
        >
          <Feather name="x" size={25} color={colors.mutedForeground} />
        </Pressable>
        {isMatched ? (
          <Pressable
            onPress={onOpenChat}
            accessibilityLabel={t("dating.chat")}
            style={[styles.likeAction, { backgroundColor: colors.primary }]}
          >
            <Feather name="message-circle" size={22} color="#fff" />
          </Pressable>
        ) : (
          <Pressable
            onPress={() => onSwipe("like")}
            disabled={disabled}
            accessibilityLabel={t("dating.like")}
            style={[styles.likeAction, { backgroundColor: colors.primary, opacity: disabled ? 0.6 : 1 }]}
          >
            <Feather name="heart" size={22} color="#fff" />
          </Pressable>
        )}
        <Pressable
          onPress={onReport}
          accessibilityLabel={t("dating.report")}
          style={[styles.smallAction, { borderColor: colors.border, backgroundColor: colors.card }]}
        >
          <Feather name="flag" size={17} color={colors.mutedForeground} />
        </Pressable>
      </View>
    </View>
  );
}

function MatchRow({
  match,
  colors,
  t,
  onChat,
  onBlock,
  onUnmatch,
  isUnmatching,
}: {
  match: DatingMatchItem;
  colors: ReturnType<typeof useColors>;
  t: (key: string, options?: Record<string, unknown>) => string;
  onChat: () => void;
  onBlock: () => void;
  onUnmatch: () => void;
  isUnmatching: boolean;
}) {
  return (
    <View style={[styles.matchRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Avatar uri={match.photoUrl} size={48} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.matchName, { color: colors.foreground }]}>
          {match.displayName}, {match.age}
        </Text>
        <Text style={[styles.ageLabel, { color: colors.mutedForeground }]}>
          {t("dating.mutualMatch")}
        </Text>
      </View>
      <Pressable onPress={onBlock} accessibilityLabel={t("dating.block")} hitSlop={8} style={styles.matchIcon}>
        <Feather name="more-horizontal" size={20} color={colors.mutedForeground} />
      </Pressable>
      <Pressable
        onPress={onUnmatch}
        disabled={isUnmatching}
        accessibilityRole="button"
        accessibilityLabel={t("dating.unmatch")}
        hitSlop={8}
        style={styles.matchIcon}
      >
        {isUnmatching ? (
          <ActivityIndicator color={colors.destructive} size="small" />
        ) : (
          <Feather name="x-circle" size={19} color={colors.destructive} />
        )}
      </Pressable>
      <Pressable onPress={onChat} accessibilityLabel={t("dating.chat")} style={[styles.matchChat, { backgroundColor: `${colors.primary}18` }]}>
        <Feather name="message-circle" size={18} color={colors.primary} />
      </Pressable>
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
  content: { paddingHorizontal: 20, paddingTop: 12, gap: 12 },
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
  discoveryHeader: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 4 },
  iconButton: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  permissionCard: { borderWidth: 1, borderRadius: 22, padding: 20, gap: 10, alignItems: "flex-start" },
  errorText: { fontFamily: "Inter_500Medium", fontSize: 13, lineHeight: 18 },
  cardPlaceholder: { minHeight: 260, borderRadius: 24, borderWidth: 1, borderStyle: "dashed", alignItems: "center", justifyContent: "center", padding: 24, gap: 12 },
  candidateCard: { borderRadius: 24, borderWidth: 1, padding: 12, overflow: "hidden" },
  candidatePhoto: { width: "100%", height: 270, borderRadius: 18 },
  candidatePhotoPlaceholder: { width: "100%", height: 270, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  candidateInfo: { paddingHorizontal: 6, paddingTop: 14, paddingBottom: 6, gap: 8 },
  candidateTopLine: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  candidateName: { flex: 1, fontFamily: "Inter_700Bold", fontSize: 21 },
  distanceBadge: { fontFamily: "Inter_500Medium", fontSize: 12 },
  candidateBio: { fontFamily: "Inter_400Regular", fontSize: 14, lineHeight: 20 },
  interestRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 },
  interestPill: { overflow: "hidden", borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5, fontFamily: "Inter_500Medium", fontSize: 12 },
  swipeStamp: { position: "absolute", top: 30, zIndex: 2, borderWidth: 3, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6 },
  likeStamp: { left: 24, transform: [{ rotate: "-12deg" }] },
  passStamp: { right: 24, transform: [{ rotate: "12deg" }] },
  stampText: { fontFamily: "Inter_700Bold", fontSize: 18, textTransform: "uppercase" },
  actionsRow: { flexDirection: "row", justifyContent: "space-evenly", alignItems: "center", marginTop: 14 },
  smallAction: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  roundAction: { width: 56, height: 56, borderRadius: 28, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  likeAction: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center" },
  matchesHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 16 },
  matchQueryError: { minHeight: 120, padding: 0 },
  sectionTitle: { fontFamily: "Inter_700Bold", fontSize: 18 },
  countText: { fontFamily: "Inter_500Medium", fontSize: 14 },
  matchRow: { minHeight: 68, borderRadius: 18, borderWidth: 1, padding: 10, flexDirection: "row", alignItems: "center", gap: 12 },
  matchName: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  matchIcon: { padding: 6 },
  matchChat: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  leaveButton: { minHeight: 44, borderTopWidth: 1, marginTop: 12, alignItems: "center", justifyContent: "center" },
  leaveText: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  modalBackdrop: { ...StyleSheet.absoluteFillObject, zIndex: 10, alignItems: "center", justifyContent: "center", padding: 24 },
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
  datePickerBar: { position: "absolute", bottom: 0, left: 0, right: 0, alignItems: "flex-end", paddingHorizontal: 22, paddingVertical: 16, borderTopWidth: 1 },
  editCancel: { alignSelf: "flex-end", paddingHorizontal: 8, paddingVertical: 2 },
  busyOverlay: { ...StyleSheet.absoluteFillObject, zIndex: 9, alignItems: "center", justifyContent: "center" },
});

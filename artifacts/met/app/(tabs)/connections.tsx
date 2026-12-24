import { withSocialGate } from "@/components/ProfileCompletionGate";
import { Feather } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Platform,
  Pressable,
  Share,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ActionSheet } from "@/components/ActionSheet";
import { AppHeader } from "@/components/AppHeader";
import {
  ConnectionsSectionTabs,
  type ConnectionsSection,
} from "@/components/ConnectionsSectionTabs";
import { ScanFab } from "@/components/ScanFab";
import { Avatar } from "@/components/Avatar";
import { DatingQueryError } from "@/components/DatingQueryError";
import { DatingFullProfileModal } from "@/components/DatingFullProfileModal";
import { type RadarBlip, RadarView } from "@/components/RadarView";
import { EmptyState } from "@/components/EmptyState";
import { EncounterRow } from "@/components/EncounterRow";
import { TrustScoreBadge } from "@/components/TrustScoreBadge";
import { UserNameHeader } from "@/components/UserNameHeader";
import { WelcomeEmptyState } from "@/components/WelcomeEmptyState";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  blockDatingUser,
  getDatingMatches,
  getGetDatingMatchesQueryKey,
  reportDatingUser,
  unmatchDatingUser,
  type DatingMatchItem,
} from "@workspace/api-client-react";
import { useApp } from "@/contexts/AppContext";
import { useColors } from "@/hooks/useColors";
import { useVisibility } from "@/hooks/useVisibility";
import { useCountUp } from "@/hooks/useCountUp";
import { useT } from "@/lib/i18n";
import { api } from "@/lib/api/client";
import { ensureMyCode } from "@/lib/referrals";
import { visibleDiscoveryPeers } from "@/lib/discoveryVisibility";
import { splitConnectionSections } from "@/lib/connectionSections";
import { refreshDatingQueries } from "@/lib/datingQueries";
import { runDatingUnmatchFlow } from "@/lib/datingUnmatch";
import { subscribeToChatMeta } from "@/lib/firestore/chat";
import {
  DISCOVERY_RANGE_METERS,
  loadConnectionsSort,
  saveConnectionsSort,
  type ConnectionsSort,
} from "@/lib/storage";
import type { Encounter } from "@/lib/types";

function tickerLine(
  e: {
    realName: string;
    lastSeenAt: number;
    status: string;
    encounterCount: number;
  },
  t: (k: string, opts?: Record<string, unknown>) => string,
): string {
  const minsAgo = Math.max(1, Math.round((Date.now() - e.lastSeenAt) / 60000));
  const when =
    minsAgo < 60
      ? t("home.minAgo", { count: minsAgo })
      : minsAgo < 60 * 24
        ? t("home.hourAgo", { count: Math.round(minsAgo / 60) })
        : t("home.dayAgo", { count: Math.round(minsAgo / (60 * 24)) });
  if (e.status === "connected") {
    return t("home.tickerReconnected", { name: e.realName, when });
  }
  if (e.encounterCount > 1) {
    return t("home.tickerCrossedAgain", { name: e.realName, when });
  }
  return t("home.tickerJustCrossed", { name: e.realName, when });
}

function timeAgo(ts: number, t: (k: string, opts?: Record<string, unknown>) => string) {
  const diff = Math.max(1, Math.floor((Date.now() - ts) / 1000));
  if (diff < 60) return t("connections.timeNow");
  if (diff < 3600) return t("connections.timeMin", { count: Math.floor(diff / 60) });
  if (diff < 86400)
    return t("connections.timeHour", { count: Math.floor(diff / 3600) });
  if (diff < 604800)
    return t("connections.timeDay", { count: Math.floor(diff / 86400) });
  return t("connections.timeWeek", { count: Math.floor(diff / 604800) });
}

function lastActivityOf(c: Encounter): number {
  return (
    c.openingMessage?.reply?.receivedAt ??
    c.openingMessage?.sentAt ??
    c.lastSeenAt
  );
}

const SORT_KEY: Record<ConnectionsSort, string> = {
  recent: "connections.sortMostRecent",
  frequent: "connections.sortMostMet",
  name: "connections.sortNameAZ",
};

function ConnectionsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t } = useT();
  const { encounters, preferences, profile, authedUid } = useApp();
  const { isVisible, toggle: toggleVisibility } = useVisibility();
  const queryClient = useQueryClient();
  const [selectedDatingMatch, setSelectedDatingMatch] =
    useState<DatingMatchItem | null>(null);
  const [viewingDatingMatch, setViewingDatingMatch] =
    useState<DatingMatchItem | null>(null);
  const [reportingMatch, setReportingMatch] = useState<DatingMatchItem | null>(null);
  const [unmatchingUid, setUnmatchingUid] = useState<string | null>(null);
  const [reportingUid, setReportingUid] = useState<string | null>(null);
  const [activeSection, setActiveSection] =
    useState<ConnectionsSection>("social");
  const datingMatchesQuery = useQuery({
    queryKey: getGetDatingMatchesQueryKey(),
    queryFn: () => getDatingMatches(),
    enabled: !!authedUid,
    staleTime: 0,
    refetchOnMount: "always",
  });
  useFocusEffect(
    useCallback(() => {
      if (authedUid) void datingMatchesQuery.refetch();
      return undefined;
    }, [authedUid, datingMatchesQuery.refetch]),
  );

  const webBot = Platform.OS === "web" ? 34 : 0;
  const showingSocial = activeSection === "social";

  const handleInviteFriends = useCallback(async () => {
    if (!authedUid) return;
    try {
      const codeCandidate = await ensureMyCode();
      const { code } = await api.registerReferralCode(
        { uid: authedUid },
        codeCandidate,
      );
      if (!code) throw new Error("Your invite link is not available yet.");
      const url = `https://met-app.org/connect/${encodeURIComponent(code)}`;
      const message = `Connect with me on Met: ${url}`;
      await Share.share({ title: "Connect with me on Met", message, url });
    } catch (error) {
      Alert.alert(
        t("common.error"),
        error instanceof Error
          ? error.message
          : "Could not share the invite. Please try again.",
      );
    }
  }, [authedUid, t]);

  const handleScan = useCallback(() => {
    router.push("/scan");
  }, [router]);

  // Radar blips: non-connections nearby (live).
  const rangeM = DISCOVERY_RANGE_METERS[preferences.discoveryRange];
  const nonConnections = useMemo(
    () =>
      visibleDiscoveryPeers(
        isVisible,
        encounters.filter(
          (e) => e.status !== "connected" && e.lastDistanceM <= rangeM,
        ),
      ),
    [encounters, rangeM, isVisible],
  );
  const blips: RadarBlip[] = useMemo(
    () =>
      nonConnections.map((e) => ({
        initials: e.realName.slice(0, 2).toUpperCase(),
        angle: Math.random() * Math.PI * 2,
        radiusFraction: Math.min(e.lastDistanceM / rangeM, 1),
        spotlight: e.status === "request_received",
      })),
    [nonConnections, rangeM],
  );
  const withinRange = useMemo(
    () => encounters.filter((e) => e.lastDistanceM <= rangeM).length,
    [encounters, rangeM],
  );
  const animatedWithin = useCountUp(
    isVisible && showingSocial ? withinRange : 0,
    700,
  );

  // "LIVE" pulse dot near BEACON ACTIVE — opacity loop.
  const livePulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!isVisible || !showingSocial) {
      livePulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(livePulse, {
          toValue: 0.25,
          duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(livePulse, {
          toValue: 1,
          duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [isVisible, livePulse, showingSocial]);

  // Full list of non-connected encounters (for the Recent Encounters section).
  const recentEncounters = useMemo(() => {
    const DAY_MS = 24 * 60 * 60 * 1000;
    const cutoff =
      preferences.autoCleanupDays > 0
        ? Date.now() - preferences.autoCleanupDays * DAY_MS
        : 0;
    return encounters
      .filter((e) => {
        if (e.status === "connected") return false;
        if (e.status === "encounter") {
          if (e.lastDistanceM > rangeM) return false;
          if (cutoff > 0 && e.lastSeenAt < cutoff) return false;
        }
        return true;
      })
      .sort((a, b) => b.lastSeenAt - a.lastSeenAt);
  }, [encounters, preferences.discoveryRange, preferences.autoCleanupDays, rangeM]);

  // Recent non-connections (last 24h) for ticker-style preview on connections tab.
  const recent = useMemo(() => {
    const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
    return encounters
      .filter((e) => e.status !== "connected" && e.lastSeenAt >= dayAgo)
      .sort((a, b) => b.lastSeenAt - a.lastSeenAt)
      .slice(0, 5);
  }, [encounters]);

  // Ticker: cycle through recent encounters every 4s.
  const [tickerIdx, setTickerIdx] = useState(0);
  const tickerOpacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (recent.length === 0 || !showingSocial) return;
    const id = setInterval(() => {
      setTickerIdx((i) => (i + 1) % recent.length);
      tickerOpacity.setValue(0);
      Animated.timing(tickerOpacity, {
        toValue: 1,
        duration: 400,
        useNativeDriver: true,
      }).start();
    }, 4000);
    return () => clearInterval(id);
  }, [recent.length, tickerOpacity, showingSocial]);

  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<ConnectionsSort>("recent");
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [activeTag, setActiveTag] = useState<string | null>(null);

  // Persisted sort. Loaded once at mount; never blocks first render.
  useEffect(() => {
    let cancelled = false;
    loadConnectionsSort().then((s) => {
      if (!cancelled && s) setSort(s);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const updateSort = (next: ConnectionsSort) => {
    setSort(next);
    saveConnectionsSort(next).catch(() => {});
  };

  const { datingMatches, connections } = useMemo(
    () => splitConnectionSections(datingMatchesQuery.data ?? [], encounters),
    [encounters, datingMatchesQuery.data],
  );

  const confirmUnmatch = useCallback(
    (match: DatingMatchItem) => {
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
                  void refreshDatingQueries(queryClient, { matches: true });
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
    },
    [queryClient, t],
  );

  const submitMatchReport = useCallback(
    async (
      match: DatingMatchItem,
      reason: Parameters<typeof reportDatingUser>[0]["reason"],
    ) => {
      if (reportingUid) return;
      setReportingUid(match.uid);
      try {
        await reportDatingUser({ targetUid: match.uid, reason });
        Alert.alert(t("common.saved"), t("dating.reportSubmitted"));
      } catch {
        Alert.alert(t("common.error"), t("common.tryAgain"));
      } finally {
        setReportingUid(null);
      }
    },
    [reportingUid, t],
  );

  const blockMatch = useCallback(
    (match: DatingMatchItem) => {
      Alert.alert(t("dating.blockTitle"), t("dating.blockBody"), [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("dating.block"),
          style: "destructive",
          onPress: async () => {
            try {
              await blockDatingUser({ targetUid: match.uid });
              queryClient.setQueryData<DatingMatchItem[]>(
                getGetDatingMatchesQueryKey(),
                (current) => current?.filter((item) => item.uid !== match.uid),
              );
              await refreshDatingQueries(queryClient, { matches: true });
            } catch {
              Alert.alert(t("common.error"), t("common.tryAgain"));
            }
          },
        },
      ]);
    },
    [queryClient, t],
  );

  // All distinct tags currently in use across connections, lowercased.
  const availableTags = useMemo(() => {
    const set = new Set<string>();
    for (const c of connections) {
      for (const t of c.tags ?? []) set.add(t);
    }
    return Array.from(set).sort();
  }, [connections]);

  // If the active tag disappears (last connection with it removed), clear it.
  useEffect(() => {
    if (activeTag && !availableTags.includes(activeTag)) {
      setActiveTag(null);
    }
  }, [activeTag, availableTags]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = connections;
    if (activeTag) {
      list = list.filter((c) => (c.tags ?? []).includes(activeTag));
    }
    if (q) {
      list = list.filter(
        (c) =>
          c.realName.toLowerCase().includes(q) ||
          (c.tags ?? []).some((t) => t.includes(q)) ||
          (c.note ?? "").toLowerCase().includes(q),
      );
    }
    return list;
  }, [connections, query, activeTag]);

  const sorted = useMemo(() => {
    const list = [...filtered];
    if (sort === "recent") {
      list.sort((a, b) => lastActivityOf(b) - lastActivityOf(a));
    } else if (sort === "frequent") {
      list.sort((a, b) => {
        if (b.encounterCount !== a.encounterCount) {
          return b.encounterCount - a.encounterCount;
        }
        return lastActivityOf(b) - lastActivityOf(a);
      });
    } else {
      list.sort((a, b) =>
        a.realName.localeCompare(b.realName, undefined, { sensitivity: "base" }),
      );
    }
    return list;
  }, [filtered, sort]);

  // Group-by-date is only meaningful for the recent sort. Other sorts render
  // a flat list because date headers would be misleading.
  const groups = useMemo(() => {
    if (sort !== "recent") {
      return [{ key: "all", label: null, items: sorted }];
    }
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const today: Encounter[] = [];
    const week: Encounter[] = [];
    const earlier: Encounter[] = [];
    for (const c of sorted) {
      const ts = lastActivityOf(c);
      if (now - ts < dayMs) today.push(c);
      else if (now - ts < 7 * dayMs) week.push(c);
      else earlier.push(c);
    }
    return [
      { key: "today", label: t("connections.groupToday"), items: today },
      { key: "week", label: t("connections.groupWeek"), items: week },
      { key: "earlier", label: t("connections.groupEarlier"), items: earlier },
    ].filter((g) => g.items.length > 0);
  }, [sorted, sort, t]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <AppHeader
        compact
        title={t("connections.title")}
        visibility={
          showingSocial
            ? { isVisible, onToggle: toggleVisibility }
            : undefined
        }
        actions={[
          {
            icon: "user-plus",
            onPress: () => void handleInviteFriends(),
            accessibilityLabel: t("referrals.title"),
          },
          {
            icon: "calendar",
            onPress: () => router.push("/plans" as never),
            accessibilityLabel: t("plans.openPlansA11y"),
          },
          ...(showingSocial
            ? [{ icon: "sliders" as const, onPress: () => setSortMenuOpen(true) }]
            : []),
        ]}
      />

      <ConnectionsSectionTabs
        selected={activeSection}
        datingLabel={t("connections.datingMatchesTab")}
        datingCount={datingMatches.length}
        socialLabel={t("connections.encountersConnectionsTab")}
        socialCount={recentEncounters.length + connections.length}
        onSelect={setActiveSection}
      />

      {/* Radar section: live proximity blips + encounter ticker */}
      {showingSocial ? (
        <View style={[styles.radarSection, { borderBottomColor: colors.border }]}>
          <View style={styles.radarCompact}>
            <View style={styles.radarStatusRow}>
              {isVisible ? (
                <Animated.View
                  style={[
                    styles.liveDot,
                    { backgroundColor: "#EF4444", opacity: livePulse },
                  ]}
                />
              ) : (
                <View
                  style={[
                    styles.liveDot,
                    { backgroundColor: colors.mutedForeground },
                  ]}
                />
              )}
              <Text
                style={[
                  styles.radarLabel,
                  { color: isVisible ? colors.primary : colors.mutedForeground },
                ]}
              >
                {isVisible ? t("home.beaconActive") : t("home.beaconOff")}
              </Text>
            </View>

            {isVisible ? (
              <>
                <View style={styles.radarVisualRow}>
                  <RadarView size={140} blips={blips} />
                </View>

                <Text
                  style={[styles.radarHeadline, { color: colors.foreground }]}
                >
                  <Text style={{ color: colors.primary }}>{animatedWithin}</Text>{" "}
                  {t("home.peopleWithinSuffix", {
                    label: t(withinRange === 1 ? "home.person" : "home.people"),
                    m: rangeM,
                  })}
                </Text>

                {recent.length > 0 ? (
                  <Animated.View
                    style={[
                      styles.tickerRow,
                      {
                        backgroundColor: "transparent",
                        borderColor: colors.border,
                        opacity: tickerOpacity,
                      },
                    ]}
                  >
                    <Avatar
                      uri={recent[Math.min(tickerIdx, recent.length - 1)].photoUri}
                      size={26}
                    />
                    <Text
                      numberOfLines={1}
                      style={[styles.tickerText, { color: colors.foreground }]}
                    >
                      {tickerLine(
                        recent[Math.min(tickerIdx, recent.length - 1)],
                        t,
                      )}
                    </Text>
                  </Animated.View>
                ) : null}
              </>
            ) : (
              <Text style={[styles.radarSub, { color: colors.mutedForeground }]}>
                {t("home.invisibleSub")}
              </Text>
            )}
          </View>
        </View>
      ) : null}

      {showingSocial && connections.length > 0 ? (
        <View style={styles.searchWrap}>
          <View
            style={[
              styles.searchBar,
              {
                backgroundColor: colors.muted,
                borderColor: colors.border,
              },
            ]}
          >
            <Feather name="search" size={16} color={colors.mutedForeground} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t("connections.searchPlaceholder")}
              placeholderTextColor={colors.mutedForeground}
              style={[styles.searchInput, { color: colors.foreground }]}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
            />
            {query.length > 0 ? (
              <Pressable onPress={() => setQuery("")} hitSlop={10}>
                <Feather name="x" size={16} color={colors.mutedForeground} />
              </Pressable>
            ) : null}
          </View>
          <Pressable
            onPress={() => setSortMenuOpen(true)}
            style={({ pressed }) => [
              styles.sortChip,
              {
                backgroundColor: colors.muted,
                borderColor: colors.border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Feather name="bar-chart-2" size={13} color={colors.foreground} />
            <Text style={[styles.sortChipText, { color: colors.foreground }]}>
              {t(SORT_KEY[sort])}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {showingSocial && availableTags.length > 0 ? (
        <ScrollView
          horizontal
          style={styles.tagsScroll}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tagsRow}
        >
          <TagPill
            label={t("connections.tagAll")}
            active={activeTag === null}
            onPress={() => setActiveTag(null)}
            colors={colors}
          />
          {availableTags.map((tag) => (
            <TagPill
              key={tag}
              label={`#${tag}`}
              active={activeTag === tag}
              onPress={() => setActiveTag(activeTag === tag ? null : tag)}
              colors={colors}
            />
          ))}
        </ScrollView>
      ) : null}

      <View style={styles.listWrapper}>
        <ScrollView
          contentContainerStyle={{
            paddingTop: 8,
            paddingBottom: insets.bottom + webBot + 100,
            paddingHorizontal: 20,
          }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {activeSection === "dating" ? (
            datingMatchesQuery.isPending && !datingMatchesQuery.data ? (
              <View
                style={styles.matchesLoading}
                testID="connections-dating-matches-loading"
              >
                <ActivityIndicator color={colors.primary} />
                <Text style={{ color: colors.mutedForeground }}>
                  {t("common.loading")}
                </Text>
              </View>
            ) : datingMatchesQuery.isError && !datingMatchesQuery.data ? (
              <DatingQueryError
                message={t("connections.datingMatchesLoadError")}
                retryLabel={t("common.retry")}
                onRetry={() => void datingMatchesQuery.refetch()}
                testID="connections-dating-matches"
              />
            ) : datingMatches.length > 0 ? (
              <View style={styles.list}>
                {datingMatches.map((match, idx) => (
                  <View key={match.uid}>
                    <DatingMatchRow
                      match={match}
                      colors={colors}
                      t={t}
                      onViewProfile={() => setViewingDatingMatch(match)}
                      onChatPress={() =>
                        router.push(
                          `/dating-chat/${encodeURIComponent(match.uid)}` as never,
                        )
                      }
                      onMore={() => setSelectedDatingMatch(match)}
                      isBusy={
                        unmatchingUid === match.uid ||
                        reportingUid === match.uid
                      }
                    />
                    {idx < datingMatches.length - 1 ? (
                      <View
                        style={[
                          styles.separator,
                          { backgroundColor: colors.border },
                        ]}
                      />
                    ) : null}
                  </View>
                ))}
              </View>
            ) : (
              <EmptyState
                icon="heart"
                title={t("connections.datingMatchesTab")}
                description={t("dating.noMatches")}
              />
            )
          ) : (
            <>
              {recentEncounters.length > 0 ? (
                <View style={{ marginBottom: 20 }}>
                  <Text
                    style={[styles.sectionTitle, { color: colors.foreground }]}
                  >
                    {t("connections.recentSection")}
                  </Text>
                  <View style={styles.list}>
                    {recentEncounters.map((e, idx) => (
                      <View key={e.id}>
                        <EncounterRow encounter={e} />
                        {idx < recentEncounters.length - 1 ? (
                          <View
                            style={[
                              styles.separator,
                              { backgroundColor: colors.border },
                            ]}
                          />
                        ) : null}
                      </View>
                    ))}
                  </View>
                </View>
              ) : null}

              {recentEncounters.length > 0 && connections.length > 0 ? (
                <View style={styles.sectionSplit}>
                  <View
                    style={[
                      styles.sectionSplitLine,
                      { backgroundColor: colors.border },
                    ]}
                  />
                  <Text
                    style={[
                      styles.sectionSplitLabel,
                      { color: colors.foreground },
                    ]}
                  >
                    {t("connections.connectionsSection")}
                  </Text>
                  <View
                    style={[
                      styles.sectionSplitLine,
                      { backgroundColor: colors.border },
                    ]}
                  />
                </View>
              ) : null}

              {connections.length === 0 ? (
                // Brand-new user (no encounters at all) → big visual welcome.
                // Active user with encounters but no connections yet → slim
                // contextual hint that they just need someone to reveal back.
                encounters.length === 0 && recentEncounters.length === 0 ? (
                  <WelcomeEmptyState
                    title={t("connections.welcomeTitle")}
                    description={t("connections.welcomeDesc")}
                    hintIcon="send"
                    hint={t("connections.welcomeHint")}
                  />
                ) : (
                  <EmptyState
                    icon="message-circle"
                    title={t("connections.emptyTitle")}
                    description={t("connections.emptySub")}
                  />
                )
              ) : sorted.length === 0 ? (
                <EmptyState
                  icon="search"
                  title={t("connections.noMatchesTitle")}
                  description={
                    activeTag
                      ? t("connections.noMatchesByTag", {
                          tag: activeTag,
                          andQuery: query.trim()
                            ? t("connections.matchingQuerySuffix", {
                                query: query.trim(),
                              })
                            : "",
                        })
                      : t("connections.noMatchesByQuery", {
                          query: query.trim(),
                        })
                  }
                />
              ) : (
                <View style={styles.list}>
                  {groups.map((group) => (
                    <View key={group.key} style={{ gap: 0 }}>
                      {group.label ? (
                        <Text
                          style={[
                            styles.groupHeader,
                            { color: colors.primary },
                          ]}
                        >
                          {group.label}
                        </Text>
                      ) : null}
                      {group.items.map((c, idx) => (
                        <ConnectionRow
                          key={c.id}
                          connection={c}
                          myUid={authedUid ?? profile?.id}
                          isLast={idx === group.items.length - 1}
                          colors={colors}
                          t={t}
                          onPress={() => router.push(`/connection/${c.id}`)}
                          onChatPress={() => router.push(`/chat/${c.id}`)}
                        />
                      ))}
                    </View>
                  ))}
                </View>
              )}
            </>
          )}
        </ScrollView>
      </View>

      <ActionSheet
        visible={sortMenuOpen}
        onClose={() => setSortMenuOpen(false)}
        title={t("connections.sortMenuTitle")}
        actions={(
          ["recent", "frequent", "name"] as ConnectionsSort[]
        ).map((opt) => ({
          label: t(SORT_KEY[opt]) + (sort === opt ? "  ✓" : ""),
          icon:
            opt === "recent"
              ? "clock"
              : opt === "frequent"
                ? "repeat"
                : "type",
          onPress: () => updateSort(opt),
        }))}
      />

      <ActionSheet
        visible={!!selectedDatingMatch}
        onClose={() => setSelectedDatingMatch(null)}
        title={t("dating.matchOptions")}
        actions={
          selectedDatingMatch
            ? [
                {
                  label: t("dating.unmatch"),
                  icon: "user-x",
                  destructive: true,
                  onPress: () => confirmUnmatch(selectedDatingMatch),
                },
                {
                  label: t("dating.report"),
                  icon: "flag",
                  destructive: true,
                  onPress: () => {
                    const match = selectedDatingMatch;
                    if (!match) return;
                    setSelectedDatingMatch(null);
                    setReportingMatch(match);
                  },
                },
                {
                  label: t("dating.block"),
                  icon: "slash",
                  destructive: true,
                  onPress: () => {
                    const match = selectedDatingMatch;
                    if (!match) return;
                    setSelectedDatingMatch(null);
                    blockMatch(match);
                  },
                },
              ]
            : []
        }
      />

      <ActionSheet
        visible={!!reportingMatch}
        onClose={() => setReportingMatch(null)}
        title={t("dating.reportReasonTitle")}
        actions={
          reportingMatch
            ? ([
                "inappropriate",
                "harassment",
                "spam",
                "underage",
                "other",
              ] as const).map((reason) => ({
                label: t(`dating.reportReasons.${reason}`),
                icon: "flag" as const,
                onPress: () => {
                  const match = reportingMatch;
                  setReportingMatch(null);
                  if (match) void submitMatchReport(match, reason);
                },
              }))
            : []
        }
      />

      {viewingDatingMatch ? (
        <DatingFullProfileModal
          candidate={viewingDatingMatch}
          trustScore={viewingDatingMatch.trustScore}
          reviewCount={viewingDatingMatch.reviewCount}
          t={t}
          topInset={insets.top}
          bottomInset={insets.bottom}
          disabled={false}
          onClose={() => setViewingDatingMatch(null)}
        />
      ) : null}

      {showingSocial ? <ScanFab onPress={handleScan} /> : null}

    </View>
  );
}

function DatingMatchRow({
  match,
  colors,
  t,
  onViewProfile,
  onChatPress,
  onMore,
  isBusy,
}: {
  match: DatingMatchItem;
  colors: ReturnType<typeof useColors>;
  t: (k: string, opts?: Record<string, unknown>) => string;
  onViewProfile: () => void;
  onChatPress: () => void;
  onMore: () => void;
  isBusy: boolean;
}) {
  return (
    <View style={[styles.row, { minHeight: 68 }]}>
      <Pressable
        onPress={onViewProfile}
        accessibilityRole="button"
        accessibilityLabel={t("dating.openProfile")}
        testID={`dating-match-profile-${match.uid}`}
        style={({ pressed }) => [
          styles.matchProfileArea,
          { opacity: pressed ? 0.72 : 1 },
        ]}
      >
        <Avatar uri={match.photoUrl} size={50} />
        <View style={styles.body}>
          <Text style={[styles.name, { color: colors.foreground }]} numberOfLines={1}>
            {match.displayName}, {match.age}
          </Text>
          <View style={styles.matchMeta}>
            <Text
              style={[styles.mutedPreview, { color: colors.mutedForeground }]}
              numberOfLines={1}
            >
              {t("dating.mutualMatch")}
            </Text>
            <TrustScoreBadge
              score={match.trustScore}
              size="sm"
              showScore
              showTierLabel={false}
            />
          </View>
        </View>
      </Pressable>
      <Pressable
        onPress={onChatPress}
        accessibilityRole="button"
        accessibilityLabel={t("dating.chat")}
        testID={`dating-match-chat-${match.uid}`}
        hitSlop={8}
        style={styles.datingMatchMore}
      >
        <Feather name="message-circle" size={20} color={colors.primary} />
      </Pressable>
      <Pressable
        onPress={onMore}
        disabled={isBusy}
        accessibilityRole="button"
        accessibilityLabel={t("dating.matchOptions")}
        hitSlop={8}
        style={styles.datingMatchMore}
      >
        {isBusy ? (
          <ActivityIndicator size="small" color={colors.primary} />
        ) : (
          <Feather name="more-horizontal" size={21} color={colors.mutedForeground} />
        )}
      </Pressable>
    </View>
  );
}

function ConnectionRow({
  connection: c,
  myUid,
  isLast,
  colors,
  t,
  onPress,
  onChatPress,
}: {
  connection: Encounter;
  myUid: string | undefined;
  isLast: boolean;
  colors: ReturnType<typeof useColors>;
  t: (k: string, opts?: Record<string, unknown>) => string;
  onPress: () => void;
  onChatPress: () => void;
}) {
  const verified = !!(c.photoUri && c.photoUri !== "");

  const { data: standing } = useQuery({
    queryKey: ["communityStanding", c.id],
    queryFn: () => api.getCommunityStanding({ uid: myUid ?? "" }, c.id),
    enabled: !!myUid && !!c.id,
    staleTime: 5 * 60 * 1000,
  });
  const averageRating =
    standing?.hasEnough && standing?.averageRating != null
      ? standing.averageRating
      : null;
  const isPioneer = standing?.isPioneer ?? false;
  const trophyCount = standing?.trophyCount ?? 0;
  const peerTrustScore = standing?.trustScore ?? null;

  const om = c.openingMessage;
  let preview: string;
  let previewColor = colors.mutedForeground;
  let timestamp = c.lastSeenAt;
  let openingUnread = false;

  if (om?.reply) {
    preview = om.reply.text;
    previewColor = colors.foreground;
    timestamp = om.reply.receivedAt;
    openingUnread = Date.now() - om.reply.receivedAt < 60_000;
  } else if (om) {
    preview = t("connections.youColon", { text: om.text });
    timestamp = om.sentAt;
  } else if (c.note) {
    preview = t("connections.notePrefix", { note: c.note });
  } else if (c.lastLocation) {
    preview = c.lastLocation;
  } else {
    preview = t(
      c.encounterCount === 1
        ? "connections.metTimes_one"
        : "connections.metTimes_other",
      { count: c.encounterCount },
    );
  }

  // Subscribe to this peer's chat doc for live preview + unread indicator.
  const [chatMeta, setChatMeta] = useState<import("@/lib/firestore/chat").ChatMeta | null>(null);
  useEffect(() => {
    if (!myUid || !c.id) return;
    let cancelled = false;
    let unsub: (() => void) | null = null;

    subscribeToChatMeta(myUid, c.id, (meta) => {
      if (cancelled) return;
      setChatMeta(meta);
    }).then((fn) => {
      if (cancelled) fn();
      else unsub = fn;
    });

    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [myUid, c.id]);

  const chatLast = chatMeta?.lastMessage ?? null;
  const chatUnread = (() => {
    if (!chatLast || !myUid) return false;
    const readAt = chatMeta?.lastReadAt[myUid] ?? 0;
    const cleared = (chatMeta?.clearedAt ?? {})[myUid] ?? 0;
    return chatLast.sentAt > readAt && chatLast.sentAt > cleared;
  })();

  // Override preview and timestamp with the actual last chat message when available.
  // Last-message text is already formatted by sendMessage.
  if (chatLast) {
    const isMine = chatLast.from === myUid;
    preview = isMine
      ? t("connections.youColon", { text: chatLast.text })
      : chatLast.text;
    timestamp = chatLast.sentAt;
    previewColor = chatUnread ? colors.foreground : colors.mutedForeground;
  } else if (!om) {
    // No chat messages and no opening message — nudge the user to break the ice.
    preview = "Break the ice";
    previewColor = colors.primary;
  }

  const unread = openingUnread || chatUnread;

  return (
    <View>
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [
          styles.row,
          { opacity: pressed ? 0.7 : 1 },
        ]}
      >
        <Avatar uri={c.photoUri} size={54} ring={unread} />
        <View style={styles.body}>
          <View style={styles.topLine}>
            <View style={styles.nameGroup}>
              <UserNameHeader
                name={c.realName}
                nameStyle={[styles.name, { color: colors.foreground }]}
                isPioneer={isPioneer}
                trustScore={standing?.trustScore ?? 0}
                isSubscriber={standing?.isSubscriber ?? false}
                hasPhoto={!!(c.photoUri && c.photoUri !== "")}
              />
              {averageRating != null ? (
                <View style={styles.ratingPill}>
                  <Feather name="star" size={10} color="#FFD700" />
                  <Text style={styles.ratingText}>{averageRating.toFixed(1)}</Text>
                </View>
              ) : null}
            </View>
            <Text
              style={[
                styles.timestamp,
                {
                  color: unread
                    ? colors.primary
                    : colors.mutedForeground,
                },
              ]}
            >
              {timeAgo(timestamp, t)}
            </Text>
          </View>
          <View style={styles.previewLine}>
            <Text
              style={[
                styles.preview,
                {
                  color: unread ? colors.foreground : previewColor,
                  fontFamily: unread
                    ? "Inter_600SemiBold"
                    : "Inter_400Regular",
                },
              ]}
              numberOfLines={1}
            >
              {preview}
            </Text>
            {unread ? (
              <View
                style={[
                  styles.unreadDot,
                  { backgroundColor: chatUnread ? "#EF4444" : colors.primary },
                ]}
              />
            ) : null}
          </View>
          {(c.tags?.length ?? 0) > 0 ? (
            <View style={styles.rowTags}>
              {(c.tags ?? []).slice(0, 3).map((tag) => (
                <Text
                  key={tag}
                  style={[
                    styles.rowTag,
                    {
                      color: colors.primary,
                      backgroundColor: colors.secondary,
                    },
                  ]}
                >
                  #{tag}
                </Text>
              ))}
            </View>
          ) : null}

          {peerTrustScore !== null ? (
            <View style={styles.badgesRow}>
              <TrustScoreBadge score={peerTrustScore} size="sm" showScore />
            </View>
          ) : null}
        </View>
        <Pressable
          onPress={(e) => { e.stopPropagation(); onChatPress(); }}
          hitSlop={10}
          style={styles.chatIconWrap}
          accessibilityLabel="Open chat"
          accessibilityRole="button"
        >
          <Feather
            name="message-circle"
            size={22}
            color={chatUnread ? "#EF4444" : colors.mutedForeground}
          />
          {chatUnread ? <View style={styles.chatIconDot} /> : null}
        </Pressable>
        <Feather
          name="chevron-right"
          size={20}
          color={colors.mutedForeground}
        />
      </Pressable>
      {!isLast ? (
        <View
          style={[
            styles.separator,
            { backgroundColor: colors.border },
          ]}
        />
      ) : null}
    </View>
  );
}

function TagPill({
  label,
  active,
  onPress,
  colors,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  colors: ReturnType<typeof useColors>;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.tagPill,
        {
          backgroundColor: active ? colors.primary : colors.muted,
          borderColor: active ? colors.primary : colors.border,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      <Text
        style={[
          styles.tagPillText,
          { color: active ? "#FFFFFF" : colors.foreground },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  listWrapper: { flex: 1 },
  matchesLoading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 28,
  },
  radarSection: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  radarCompact: {
    alignItems: "center",
    gap: 6,
  },
  radarStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 6,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  radarLabel: {
    fontFamily: "Inter_700Bold",
    fontSize: 11,
    letterSpacing: 4,
  },
  radarVisualRow: {
    alignItems: "center",
    justifyContent: "center",
  },
  radarHeadline: {
    fontFamily: "Inter_700Bold",
    fontSize: 18,
    textAlign: "center",
    lineHeight: 24,
  },
  radarSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
    maxWidth: 280,
    marginTop: 4,
  },
  tickerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 10,
    paddingHorizontal: 4,
    paddingVertical: 8,
    borderRadius: 0,
    borderWidth: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    maxWidth: "100%",
  },
  tickerText: {
    flex: 1,
    fontFamily: "Inter_500Medium",
    fontSize: 12,
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 4,
  },
  searchBar: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    height: 44,
    borderRadius: 20,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    paddingVertical: 0,
  },
  sortChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    minHeight: 44,
    borderRadius: 20,
    borderWidth: 1,
  },
  sortChipText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
  },
  tagsRow: {
    flexDirection: "row",
    paddingHorizontal: 20,
    paddingVertical: 8,
    gap: 8,
    alignItems: "center",
  },
  tagsScroll: {
    height: 52,
    flexGrow: 0,
    flexShrink: 0,
  },
  tagPill: {
    flex: 0,
    alignSelf: "flex-start",
    flexGrow: 0,
    flexShrink: 0,
    width: "auto",
    paddingHorizontal: 13,
    height: 36,
    minHeight: 36,
    maxHeight: 36,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  tagPillText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
  },
  groupHeader: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: 1.3,
    paddingHorizontal: 4,
    paddingTop: 18,
    paddingBottom: 8,
  },
  sectionTitle: { fontFamily: "serif", fontSize: 23, fontWeight: "400", letterSpacing: -0.35, marginBottom: 9 },
  list: { paddingHorizontal: 0 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 4,
  },
  datingMatchMore: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  matchProfileArea: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
  matchMeta: { flexDirection: "row", alignItems: "center", gap: 8 },
  body: { flex: 1, gap: 4 },
  topLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  nameGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    flex: 1,
    flexShrink: 1,
    overflow: "hidden",
  },
  name: { fontFamily: "Inter_700Bold", fontSize: 16, flexShrink: 1 },
  mutedPreview: { fontFamily: "Inter_400Regular", fontSize: 13 },
  ratingPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    backgroundColor: "#FEF9C3",
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  ratingText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    color: "#92400E",
  },
  timestamp: { fontFamily: "Inter_500Medium", fontSize: 12 },
  previewLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  preview: { fontSize: 13, flex: 1 },
  unreadDot: { width: 9, height: 9, borderRadius: 5 },
  rowTags: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
    marginTop: 2,
  },
  rowTag: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: "hidden",
  },
  badgesRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 5,
    marginTop: 3,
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
  trophyBadge: {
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
  trophyBadgeText: {
    fontFamily: "Inter_700Bold",
    fontSize: 10,
    letterSpacing: 1,
    color: "#92400E",
    textTransform: "uppercase",
  },
  myBadgesRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 5,
    marginTop: 5,
  },
  myBadgesYouLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 10,
    marginRight: 2,
  },
  chatIconWrap: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  chatIconDot: {
    position: "absolute",
    top: 2,
    right: 2,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#EF4444",
    borderWidth: 1.5,
    borderColor: "#fff",
  },
  separator: { height: 1, marginLeft: 70 },
  sectionSplit: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 8,
    marginBottom: 4,
    paddingHorizontal: 4,
  },
  sectionSplitLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  sectionSplitLabel: {
    fontFamily: "serif",
    fontSize: 20,
    fontWeight: "400",
    letterSpacing: -0.25,
  },
});

export default withSocialGate(ConnectionsScreen);

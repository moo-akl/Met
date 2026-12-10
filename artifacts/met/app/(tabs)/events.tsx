import { Feather } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  Image,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Location from "expo-location";

import { MetText as Text } from "@/components/MetText";
import { useApp } from "@/contexts/AppContext";
import { useColors } from "@/hooks/useColors";
import { useEventReminderCleanup } from "@/hooks/useEventReminderCleanup";
import { useT } from "@/lib/i18n";
import { formatRecurringPlanDate } from "@/lib/formatRecurringPlanDate";
import { api } from "@/lib/api/client";
import { HangoutsNearbyPanel } from "@/components/HangoutsNearbyPanel";
import { getHangoutOpenPath } from "@/lib/hangoutNavigation";
import { groupEventsByDate } from "@/lib/eventDateGroups";
import { isPlanEvent } from "@/lib/eventFeedClassification";
import { EventPhotoCarousel } from "@/components/EventPhotoCarousel";
import { STORE_DEMO_FEED_EVENTS, STORE_DEMO_HANGOUTS } from "@/lib/storeEventDemo";
import { isStoreDemoShot } from "@/lib/storeDemo";
import {
  approximateDistanceMetersBetween,
  formatApproximateDistance,
  type Coordinates,
  type HangoutSortMode,
} from "@/lib/hangoutDiscovery";
import {
  getGetEventsFeedQueryKey,
  getGetNearbyHangoutsQueryKey,
  useRequestToJoinCommunityEvent,
  useWithdrawCommunityEventJoinRequest,
  useGetEventsFeed,
  useGetNearbyHangouts,
  useRsvpCommunityEvent,
  type EventFeedItem,
  type NearbyHangoutItem,
} from "@workspace/api-client-react";

type RsvpStatus = "going" | "maybe" | "not_going";
type EventFilter = "forYou" | "thisWeek" | "venue" | "community";

function getApproximateHangoutDistance(
  event: Pick<EventFeedItem, "latitude" | "longitude">,
  userLocation: Coordinates | null,
): number | null {
  if (
    !userLocation ||
    event.latitude == null ||
    event.longitude == null ||
    !Number.isFinite(event.latitude) ||
    !Number.isFinite(event.longitude)
  ) {
    return null;
  }

  return approximateDistanceMetersBetween(userLocation, {
    latitude: event.latitude,
    longitude: event.longitude,
  });
}

function getBrowserLocation(): Promise<{ latitude: number; longitude: number }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(new Error("Browser location is unavailable."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({
        latitude: coords.latitude,
        longitude: coords.longitude,
      }),
      reject,
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
    );
  });
}

function EventsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t, lang, rtl } = useT();
  const { authedUid } = useApp();
  const params = useLocalSearchParams<{ view?: string | string[] }>();
  const requestedView = Array.isArray(params.view) ? params.view[0] : params.view;
  const storeDemoEvents = isStoreDemoShot(11);
  const storeDemoHangouts = isStoreDemoShot(13);
  const storeDemo = storeDemoEvents || storeDemoHangouts;
  const [activeView, setActiveView] = useState<"plans" | "hangouts" | "events">(
    requestedView === "plans" || requestedView === "events"
      ? requestedView
      : "hangouts",
  );
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [pendingStatus, setPendingStatus] = useState<RsvpStatus | null>(null);
  const [pendingHangoutId, setPendingHangoutId] = useState<number | null>(null);
  const [actionError, setActionError] = useState("");
  const [userLocation, setUserLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [sortMode, setSortMode] = useState<HangoutSortMode>("nearest");
  const [eventFilter, setEventFilter] = useState<EventFilter>("forYou");
  const automaticLocationLookup = useRef(false);
  const appState = useRef(AppState.currentState);
  const [hangoutPageState, setHangoutPageState] = useState<{
    filterKey: string;
    offset: number;
    events: NearbyHangoutItem[];
    nextOffset: number | null;
  }>({ filterKey: "", offset: 0, events: [], nextOffset: null });
  const processedHangoutPageRef = useRef<string | null>(null);
  const feed = useGetEventsFeed(undefined, {
    query: {
      staleTime: 30_000,
      refetchOnMount: "always",
      enabled: !!authedUid,
      queryKey: [...getGetEventsFeedQueryKey(), authedUid ?? "signed-out"],
    },
  });
  const feedEvents = storeDemo ? STORE_DEMO_FEED_EVENTS : feed.data?.events ?? [];
  const feedLoading = !storeDemo && feed.isLoading;
  const feedError = !storeDemo && feed.isError;
  useEventReminderCleanup(
    authedUid,
    feed.data?.events ?? [],
    feed.isSuccess && !feed.isFetching,
    feed.refetch,
  );
  const memberRsvp = useRsvpCommunityEvent({
    mutation: {
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: getGetEventsFeedQueryKey() });
      },
    },
  });
  const requestToJoinHangout = useRequestToJoinCommunityEvent();
  const withdrawHangoutRequest = useWithdrawCommunityEventJoinRequest();

  const toggleHangoutRequest = useCallback(async (event: NearbyHangoutItem) => {
    setPendingHangoutId(event.id);
    setActionError("");
    try {
      if (event.myJoinRequestStatus === "pending") {
        await withdrawHangoutRequest.mutateAsync({ eventId: event.id });
      } else {
        await requestToJoinHangout.mutateAsync({ eventId: event.id });
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getGetEventsFeedQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getGetNearbyHangoutsQueryKey() }),
      ]);
    } catch {
      setActionError(t("tabs.events.eventActionError"));
    } finally {
      setPendingHangoutId(null);
    }
  }, [queryClient, requestToJoinHangout, t, withdrawHangoutRequest]);

  const rsvp = useCallback(async (event: EventFeedItem, status: RsvpStatus) => {
    const key = `${event.eventType}:${event.id}`;
    setPendingKey(key);
    setPendingStatus(status);
    setActionError("");
    try {
      if (event.eventType === "venue") {
        await api.rsvpEvent({ uid: authedUid ?? "" }, event.id, status);
        await queryClient.invalidateQueries({ queryKey: getGetEventsFeedQueryKey() });
      } else {
        await memberRsvp.mutateAsync({ eventId: event.id, data: { status } });
      }
    } catch (error) {
      setActionError(t("tabs.events.eventActionError"));
    } finally {
      setPendingKey(null);
      setPendingStatus(null);
    }
  }, [authedUid, memberRsvp, queryClient]);

  const fetchNativeLocation = useCallback(async () => {
    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    setUserLocation({
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
    });
  }, []);

  const enableNearbySorting = useCallback(async () => {
    setLocationLoading(true);
    try {
      if (Platform.OS === "web") {
        setUserLocation(await getBrowserLocation());
        return;
      }
      let permission = await Location.getForegroundPermissionsAsync();
      if (!permission.granted && permission.canAskAgain) {
        permission = await Location.requestForegroundPermissionsAsync();
      }
      if (!permission.granted) {
        if (permission.canAskAgain === false) {
          Alert.alert(
            t("tabs.events.locationDenied"),
            t("tabs.events.nearestUsesTimeUntilLocation"),
            [
              { text: t("common.cancel"), style: "cancel" },
              {
                text: t("tabs.events.openLocationSettings"),
                onPress: () => void Linking.openSettings().catch(() => undefined),
              },
            ],
          );
        }
        return;
      }
      await fetchNativeLocation();
    } catch {
      setUserLocation(null);
    } finally {
      setLocationLoading(false);
    }
  }, [fetchNativeLocation, t]);

  useEffect(() => {
    if (
      requestedView === "plans" ||
      requestedView === "events" ||
      requestedView === "hangouts"
    ) {
      setActiveView(requestedView);
    }
  }, [requestedView]);

  useEffect(() => {
    if (
      activeView !== "hangouts" ||
      Platform.OS === "web" ||
      automaticLocationLookup.current
    ) {
      return;
    }
    automaticLocationLookup.current = true;
    void (async () => {
      try {
        const permission = await Location.getForegroundPermissionsAsync();
        if (!permission.granted) return;
        await fetchNativeLocation();
      } catch {}
    })();
  }, [activeView, fetchNativeLocation]);

  useEffect(() => {
    if (Platform.OS === "web") return;
    const subscription = AppState.addEventListener("change", (nextState) => {
      const previousState = appState.current;
      appState.current = nextState;
      if (
        previousState === "active" ||
        nextState !== "active" ||
        activeView === "plans"
      ) {
        return;
      }
      void (async () => {
        try {
          const permission = await Location.getForegroundPermissionsAsync();
          if (!permission.granted) {
            setUserLocation(null);
            return;
          }
          setLocationLoading(true);
          await fetchNativeLocation();
          await queryClient.invalidateQueries({
            queryKey: getGetNearbyHangoutsQueryKey(),
          });
        } catch {
          setUserLocation(null);
        } finally {
          setLocationLoading(false);
        }
      })();
    });
    return () => subscription.remove();
  }, [activeView, fetchNativeLocation, queryClient]);

  const selectView = useCallback((view: "plans" | "events" | "hangouts") => {
    setActiveView(view);
    router.setParams({ view });
  }, [router]);

  const plans = useMemo(() => feedEvents
    .filter((event: EventFeedItem) =>
      isPlanEvent(event) &&
      event.eventType === "member" &&
      event.visibility === "invite_only" &&
      !event.joinApprovalRequired &&
      event.myRsvp !== "not_going" &&
      (
        event.ownerUid === authedUid ||
        event.isInvited ||
        event.myRsvp === "going" ||
        event.myRsvp === "maybe"
      ),
    )
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime()),
  [feedEvents, authedUid]);

  const events = useMemo(() => {
    const items = feedEvents.filter(
      (event: EventFeedItem) =>
        !isPlanEvent(event),
    );
    const byStartTime = (a: EventFeedItem, b: EventFeedItem) =>
      new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime();
    if (!userLocation) return [...items].sort(byStartTime);

    const distanceMeters = (event: EventFeedItem): number | null => {
      if (event.latitude == null || event.longitude == null) return null;
      const radians = (degrees: number) => (degrees * Math.PI) / 180;
      const dLat = radians(event.latitude - userLocation.latitude);
      const dLng = radians(event.longitude - userLocation.longitude);
      const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(radians(userLocation.latitude)) *
          Math.cos(radians(event.latitude)) *
          Math.sin(dLng / 2) ** 2;
      return 6_371_000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    };

    return [...items].sort((a, b) => {
      const aDistance = distanceMeters(a);
      const bDistance = distanceMeters(b);
      if (aDistance == null && bDistance != null) return 1;
      if (aDistance != null && bDistance == null) return -1;
      if (aDistance != null && bDistance != null && aDistance !== bDistance) {
        return aDistance - bDistance;
      }
      return byStartTime(a, b);
    });
  }, [feedEvents, userLocation]);

  const filteredEvents = useMemo(() => {
    const now = Date.now();
    const weekEnd = now + 7 * 24 * 60 * 60 * 1000;
    return events.filter((event) => {
      if (eventFilter === "thisWeek") {
        const startsAt = Date.parse(event.startsAt);
        return startsAt >= now && startsAt < weekEnd;
      }
      if (eventFilter === "venue") return event.eventType === "venue";
      if (eventFilter === "community") return event.eventType === "member";
      return true;
    });
  }, [events, eventFilter]);
  const eventGroups = useMemo(
    () => groupEventsByDate(filteredEvents, lang, t("common.today")),
    [filteredEvents, lang, t],
  );
  const planGroups = useMemo(
    () => groupEventsByDate(plans, lang, t("common.today")),
    [plans, lang, t],
  );
  const visibleGroups = activeView === "plans" ? planGroups : eventGroups;
  const visibleEvents = activeView === "plans" ? plans : filteredEvents;

  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const hangoutFilterKey = JSON.stringify([
    sortMode,
    userLocation?.latitude ?? null,
    userLocation?.longitude ?? null,
    timeZone,
  ]);
  const hangoutPageOffset =
    hangoutPageState.filterKey === hangoutFilterKey ? hangoutPageState.offset : 0;
  const nearbyHangoutParams = {
    sortMode,
    latitude: userLocation?.latitude,
    longitude: userLocation?.longitude,
    timeZone,
    limit: 30,
    offset: hangoutPageOffset,
  };
  const nearbyHangoutQuery = useGetNearbyHangouts(nearbyHangoutParams, {
    query: {
      enabled: !!authedUid && activeView === "hangouts",
      queryKey: [
        ...getGetNearbyHangoutsQueryKey(nearbyHangoutParams),
        authedUid ?? "signed-out",
      ],
    },
  });
  const hangoutPageResponseKey = `${hangoutFilterKey}:${hangoutPageOffset}:${nearbyHangoutQuery.dataUpdatedAt}`;
  useEffect(() => {
    const response = nearbyHangoutQuery.data;
    if (!response || processedHangoutPageRef.current === hangoutPageResponseKey) return;
    processedHangoutPageRef.current = hangoutPageResponseKey;
    setHangoutPageState((current) => {
      const appendPage =
        current.filterKey === hangoutFilterKey &&
        current.offset === hangoutPageOffset &&
        hangoutPageOffset > 0;
      const nextEvents = appendPage
        ? [
            ...current.events,
            ...response.events.filter(
              (event) => !current.events.some((existing) => existing.id === event.id),
            ),
          ]
        : response.events;
      const eventsUnchanged =
        current.events.length === nextEvents.length &&
        current.events.every((event, index) => event.id === nextEvents[index]?.id);
      if (
        current.filterKey === hangoutFilterKey &&
        current.offset === hangoutPageOffset &&
        current.nextOffset === response.nextOffset &&
        eventsUnchanged
      ) {
        return current;
      }
      return {
        filterKey: hangoutFilterKey,
        offset: hangoutPageOffset,
        events: nextEvents,
        nextOffset: response.nextOffset,
      };
    });
  }, [
    nearbyHangoutQuery.data,
    nearbyHangoutQuery.dataUpdatedAt,
    hangoutFilterKey,
    hangoutPageOffset,
    hangoutPageResponseKey,
  ]);
  const hangoutPageMatchesFilters = hangoutPageState.filterKey === hangoutFilterKey;
  const hangouts = hangoutPageMatchesFilters ? hangoutPageState.events : [];
  const hasMoreHangouts =
    hangoutPageMatchesFilters && hangoutPageState.nextOffset != null;
  const loadMoreHangouts = useCallback(() => {
    setHangoutPageState((current) => {
      if (current.filterKey !== hangoutFilterKey || current.nextOffset == null) {
        return current;
      }
      return { ...current, offset: current.nextOffset };
    });
  }, [hangoutFilterKey]);
  return (
    <View style={[styles.root, { backgroundColor: colors.background }]} pointerEvents={storeDemo ? "none" : "auto"}>
      <ScrollView
        contentContainerStyle={[styles.content, {
          paddingTop: insets.top + (Platform.OS === "web" ? 67 : 12),
          paddingBottom: insets.bottom + (Platform.OS === "web" ? 84 : 112),
        }]}
        refreshControl={<RefreshControl refreshing={feed.isRefetching} onRefresh={() => void feed.refetch()} tintColor={colors.primary} />}
      >
        <View style={styles.header}>
          <View style={styles.headerCopy}>
            <View style={styles.headerKickerRow}>
              <View style={[styles.headerKickerRule, { backgroundColor: colors.primary }]} />
              <Text style={[styles.headerKicker, { color: colors.mutedForeground }]}>
                {activeView === "plans"
                  ? t("plans.screenKicker")
                  : activeView === "hangouts"
                    ? t("tabs.events.nearbyTab")
                    : t("tabs.events.title")}
              </Text>
            </View>
            <Text
              accessibilityRole="header"
              testID="events-heading"
              style={[styles.title, { color: colors.text }]}
            >
              {activeView === "plans"
                ? t("plans.screenTitle")
                : activeView === "hangouts"
                  ? t("tabs.events.nearbyTab")
                  : t("tabs.events.title")}
            </Text>
            <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
              {t(
                activeView === "plans"
                  ? "tabs.events.plansDescription"
                  : activeView === "hangouts"
                    ? "tabs.events.hangoutsDescription"
                    : "tabs.events.eventsDescription",
              )}
            </Text>
            {activeView === "events" && userLocation ? (
              <Text style={[styles.locationHint, { color: colors.primary }]}>{t("tabs.events.nearbyFirst")}</Text>
            ) : activeView === "events" ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("tabs.events.enableNearby")}
                testID="events-enable-nearby-sorting"
                disabled={locationLoading}
                onPress={() => void enableNearbySorting()}
              >
                <Text style={[styles.locationAction, { color: colors.primary }]}>
                  {locationLoading ? t("tabs.events.findingLocation") : t("tabs.events.enableNearby")}
                </Text>
              </Pressable>
            ) : null}
          </View>
          <View style={styles.headerActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("plans.pastHangoutsTitle")}
              testID="events-past-hangouts"
              onPress={() => router.push("/plans" as never)}
              hitSlop={8}
              style={[styles.topBarIcon, { backgroundColor: colors.primarySoft }]}
            >
              <Feather name="clock" size={20} color={colors.primary} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("tabs.events.networks")}
              testID="events-networks"
              onPress={() => router.push("/(tabs)/networks")}
              hitSlop={8}
              style={[styles.topBarIcon, { backgroundColor: colors.primarySoft }]}
            >
              <Feather name="users" size={20} color={colors.primary} />
            </Pressable>
            {activeView !== "events" ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t(
                  activeView === "plans" ? "plans.createA11y" : "tabs.events.createHangout",
                )}
                testID={activeView === "plans" ? "events-create-plan" : "events-create-hangout"}
                onPress={() => router.push({
                  pathname: "/event-create",
                  params: { mode: activeView === "plans" ? "friends" : "hangout" },
                } as never)}
                style={[styles.iconButton, { backgroundColor: colors.primary }]}
              >
                <Feather name="plus" size={21} color={colors.primaryForeground} />
              </Pressable>
            ) : null}
          </View>
        </View>

        {activeView === "events" ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.eventFilters}
            accessibilityRole="tablist"
            testID="events-category-filters"
          >
            {([
              ["forYou", t("tabs.events.filterForYou")],
              ["thisWeek", t("tabs.events.filterThisWeek")],
              ["venue", t("tabs.events.filterVenue")],
              ["community", t("tabs.events.filterCommunity")],
            ] as const).map(([filter, label]) => {
              const selected = eventFilter === filter;
              return (
                <Pressable
                  key={filter}
                  accessibilityRole="tab"
                  accessibilityLabel={label}
                  accessibilityState={{ selected }}
                  testID={`events-filter-${filter}`}
                  onPress={() => setEventFilter(filter)}
                  style={[
                    styles.eventFilter,
                    {
                      borderColor: selected ? "transparent" : colors.border,
                      backgroundColor: selected ? colors.primarySoft : "transparent",
                    },
                  ]}
                >
                  <Text style={[styles.eventFilterText, { color: selected ? colors.brandPanel : colors.mutedForeground }]}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        <View
          accessibilityRole="tablist"
          testID="events-view-tabs"
          style={[styles.viewTabs, { borderColor: colors.border }]}
        >
          {([
            ["plans", t("plans.screenTitle")],
            ["hangouts", t("tabs.events.nearbyTab")],
            ["events", t("tabs.events.title")],
          ] as const).map(([view, label]) => {
            const selected = activeView === view;
            return (
              <Pressable
                key={view}
                accessibilityRole="tab"
                accessibilityLabel={label}
                accessibilityState={{ selected }}
                testID={`events-view-${view}`}
                onPress={() => selectView(view)}
                style={[
                  styles.viewTab,
                    {
                      borderColor: selected ? "transparent" : colors.border,
                      backgroundColor: selected ? colors.primarySoft : "transparent",
                    },
                ]}
              >
                  <Text style={[styles.viewTabText, { color: selected ? colors.brandPanel : colors.mutedForeground }]}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {actionError ? <Text accessibilityRole="alert" style={[styles.errorText, { color: colors.destructive }]}>{actionError}</Text> : null}

        {feedLoading ? (
          <View style={styles.loading}><ActivityIndicator color={colors.primary} /></View>
        ) : feedError ? (
          <View style={[styles.emptyCard, { backgroundColor: "transparent", borderColor: colors.border }]}>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>{t("tabs.events.loadError")}</Text>
            <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>{t("tabs.events.refreshHint")}</Text>
            <Pressable
              accessibilityRole="button"
              testID="events-feed-retry"
              onPress={() => void feed.refetch()}
              style={[styles.emptyAction, { backgroundColor: colors.brandPanel ?? colors.primary }]}
            >
              <Text style={[styles.emptyActionText, { color: colors.brandPanelText ?? colors.primaryForeground }]}>
                {t("common.retry")}
              </Text>
              <Feather
                name="refresh-cw"
                size={15}
                color={colors.brandPanelText ?? colors.primaryForeground}
              />
            </Pressable>
          </View>
        ) : activeView === "hangouts" ? (
          <HangoutsNearbyPanel
            hangouts={storeDemoHangouts ? STORE_DEMO_HANGOUTS : hangouts}
            userLocation={userLocation}
            sortMode={sortMode}
            onSortModeChange={(mode) => {
              setSortMode(mode);
              if (mode === "nearest" && !userLocation) {
                void enableNearbySorting();
              }
            }}
            nearestFallsBackToTime={sortMode === "nearest" && !userLocation}
            isLoading={!storeDemoHangouts && nearbyHangoutQuery.isLoading}
            isLoadingMore={!storeDemoHangouts && nearbyHangoutQuery.isFetching && hangoutPageOffset > 0}
            isError={!storeDemoHangouts && nearbyHangoutQuery.isError}
            hasMore={!storeDemoHangouts && hasMoreHangouts}
            onLoadMore={loadMoreHangouts}
            onRetry={() => void nearbyHangoutQuery.refetch()}
            onToggleJoinRequest={storeDemoHangouts ? undefined : (event) => void toggleHangoutRequest(event)}
            pendingJoinRequestId={pendingHangoutId}
            currentUserUid={authedUid ?? null}
            onPressHangout={(event) => router.push(getHangoutOpenPath(
              event.id,
              event.ownerUid,
              authedUid,
              event.myJoinRequestStatus,
              getApproximateHangoutDistance(event, userLocation),
            ) as never)}
          />
        ) : visibleEvents.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: "transparent", borderColor: colors.border }]}>
            <Feather
              name={activeView === "plans" ? "message-circle" : "calendar"}
              size={24}
              color={colors.primary}
            />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              {activeView === "plans" ? t("plans.screenEmptyTitle") : t("tabs.events.empty")}
            </Text>
            <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
              {activeView === "plans" ? t("plans.screenEmptyBody") : t("tabs.events.emptyBody")}
            </Text>
            {activeView === "plans" ? (
              <Pressable
                accessibilityRole="button"
                testID="events-empty-create-plan"
                onPress={() => router.push({
                  pathname: "/event-create",
                  params: { mode: "friends" },
                } as never)}
                style={[styles.emptyAction, { backgroundColor: colors.brandPanel ?? colors.primary }]}
              >
                <Text style={[styles.emptyActionText, { color: colors.brandPanelText ?? colors.primaryForeground }]}>
                  {t("plans.make")}
                </Text>
                <Feather
                  name="arrow-up-right"
                  size={15}
                  color={colors.brandPanelText ?? colors.primaryForeground}
                />
              </Pressable>
            ) : activeView === "events" ? (
              <View style={styles.emptyActions}>
                <Pressable
                  accessibilityRole="button"
                  testID="events-empty-explore-venues"
                  accessibilityLabel={t("tabs.events.exploreVenues")}
                  onPress={() => router.push("/(tabs)" as never)}
                  style={[styles.emptyAction, { backgroundColor: colors.brandPanel ?? colors.primary }]}
                >
                  <Text style={[styles.emptyActionText, { color: colors.brandPanelText ?? colors.primaryForeground }]}>
                    {t("tabs.events.exploreVenues")}
                  </Text>
                  <Feather
                    name="map"
                    size={15}
                    color={colors.brandPanelText ?? colors.primaryForeground}
                  />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  testID="events-empty-browse-hangouts"
                  accessibilityLabel={t("tabs.events.allHangouts")}
                  onPress={() => selectView("hangouts")}
                  style={[styles.emptyAction, { backgroundColor: colors.primarySoft }]}
                >
                  <Text style={[styles.emptyActionText, { color: colors.primary }]}>
                    {t("tabs.events.allHangouts")}
                  </Text>
                  <Feather name="arrow-up-right" size={15} color={colors.primary} />
                </Pressable>
              </View>
            ) : null}
          </View>
        ) : (
          <View style={styles.eventList}>
            {visibleGroups.map((group) => (
              <View key={group.key} style={styles.eventDateGroup}>
                <View
                  style={[
                    styles.eventDateHeadingRow,
                    { flexDirection: rtl ? "row-reverse" : "row" },
                  ]}
                >
                  <Text
                    accessibilityRole="header"
                    allowFontScaling
                    style={[
                      styles.eventDateHeading,
                      {
                        color: colors.text,
                        textAlign: rtl ? "right" : "left",
                      },
                    ]}
                  >
                    {group.label}
                  </Text>
                  <View style={[styles.eventDateRule, { backgroundColor: colors.border }]} />
                  <Text allowFontScaling style={[styles.eventDateCount, { color: colors.mutedForeground }]}>
                    {String(group.events.length).padStart(2, "0")}
                  </Text>
                </View>
                {group.events.map((event) => {
                  const key = `${event.eventType}:${event.id}`;
                  const isPending = pendingKey === key;
                  const eventTypeLabel =
                    activeView === "plans"
                      ? t("tabs.events.friendPlanBadge")
                      : event.eventType === "venue"
                      ? t("tabs.events.venueEvent")
                      : t("tabs.events.memberEvent");
                  const isRecurringPlan =
                    activeView === "plans" &&
                    event.eventType === "member" &&
                    Boolean(event.repeatFrequency);
                  const repeatCadenceLabel =
                    event.repeatFrequency === "daily"
                      ? t("tabs.events.repeatDaily")
                      : event.repeatFrequency === "weekly"
                        ? t("tabs.events.repeatWeekly")
                        : event.repeatFrequency === "monthly"
                          ? t("tabs.events.repeatMonthly")
                          : null;
                  const recurrenceDate = isRecurringPlan
                    ? formatRecurringPlanDate(
                        event.startsAt,
                        lang,
                        event.recurrenceTimeZone ?? "UTC",
                      )
                    : null;
                  const eventTimeLabel = recurrenceDate
                    ? t("tabs.events.nextOccurrence", { date: recurrenceDate })
                    : new Date(event.startsAt).toLocaleString(lang);
                  const eventPhotos = event.galleryPhotos?.length
                    ? event.galleryPhotos
                    : event.imageUrl
                      ? [event.imageUrl]
                      : [];
                  const eventPlaceLabel =
                    event.location ?? event.venueName;
                  const eventDistance = activeView === "events"
                    ? getApproximateHangoutDistance(event, userLocation)
                    : null;
                  const eventDistanceLabel = eventDistance == null
                    ? null
                    : formatApproximateDistance(eventDistance, lang);
                  const eventDistanceText = eventDistanceLabel
                    ? t("tabs.events.distanceAway", { distance: eventDistanceLabel })
                    : null;
                  const eventAccessibilityLabel = [
                    event.title,
                    eventTypeLabel,
                    isRecurringPlan ? repeatCadenceLabel : undefined,
                    event.visibility === "invite_only"
                      ? t("tabs.events.inviteOnly")
                      : undefined,
                    event.verifiedExplorersOnly
                      ? t("verifiedExplorer.eventOnly")
                      : event.isVerifiedExplorerHost
                        ? t("verifiedExplorer.title")
                        : undefined,
                    eventTimeLabel,
                    eventPlaceLabel,
                    event.creatorName
                      ? `${t("tabs.events.createdBy")} ${event.creatorName}`
                      : undefined,
                    eventDistanceText,
                    event.description,
                  ]
                    .filter(Boolean)
                    .join(". ");
                  return (
                    <View key={key} style={[styles.eventCard, { borderColor: colors.border, backgroundColor: colors.card }]}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={eventAccessibilityLabel}
                        accessibilityHint={t("tabs.events.detailsView")}
                        testID={`event-card-${event.eventType}-${event.id}`}
                        onPress={() => router.push(
                          event.eventType === "member" && event.joinApprovalRequired
                            ? getHangoutOpenPath(
                                event.id,
                                event.ownerUid,
                                authedUid,
                                event.myJoinRequestStatus,
                                getApproximateHangoutDistance(event, userLocation),
                              ) as never
                            : `/event-details/${event.eventType}/${event.id}` as never,
                        )}
                      >
                        {eventPhotos.length > 0 ? (
                          <EventPhotoCarousel
                            photos={eventPhotos}
                            imageStyle={styles.cover}
                            containerStyle={styles.eventPhotoGallery}
                            testID={`event-card-gallery-${event.eventType}-${event.id}`}
                            accessibilityLabel={`${event.title} photos`}
                            indicatorPlacement="overlay"
                          />
                        ) : null}
                        <View style={styles.eventBody}>
                          <View style={styles.badgeRow}>
                            <View style={styles.badgeLabels}>
                              <Text style={[styles.badge, { color: colors.primary }]}>
                                {eventTypeLabel}
                              </Text>
                              {event.visibility === "invite_only" ? (
                                <Text style={[styles.privateBadge, { color: colors.mutedForeground }]}>{t("tabs.events.inviteOnly")}</Text>
                              ) : null}
                              {event.verifiedExplorersOnly ? (
                                <Text style={[styles.privateBadge, { color: colors.primary }]}>
                                  {t("verifiedExplorer.eventOnly")}
                                </Text>
                              ) : event.isVerifiedExplorerHost ? (
                                <Text style={[styles.privateBadge, { color: colors.primary }]}>
                                  {t("verifiedExplorer.title")}
                                </Text>
                              ) : null}
                            </View>
                            <Text style={[styles.miniTag, { color: colors.primary, backgroundColor: colors.primarySoft }]}>
                              {new Date(event.startsAt).toDateString() === new Date().toDateString()
                                ? t("common.today").toUpperCase()
                                : new Date(event.startsAt).toLocaleDateString(lang, {
                                    weekday: "short",
                                  }).toUpperCase()}
                            </Text>
                          </View>
                          <Text allowFontScaling style={[styles.eventTitle, { color: colors.text }]}>{event.title}</Text>
                          {isRecurringPlan && repeatCadenceLabel ? (
                            <View
                              testID={`event-card-recurrence-${event.id}`}
                              style={[
                                styles.recurrenceMetaRow,
                                { flexDirection: rtl ? "row-reverse" : "row" },
                              ]}
                            >
                              <Feather name="repeat" size={13} color={colors.primary} />
                              <Text allowFontScaling style={[styles.recurrenceMetaText, { color: colors.primary }]}>
                                {repeatCadenceLabel}
                              </Text>
                            </View>
                          ) : null}
                          <Text allowFontScaling style={[styles.eventMeta, { color: colors.mutedForeground }]}>
                            {eventTimeLabel}
                          </Text>
                          {(event.location || event.venueName) ? (
                            <View style={styles.locationMeta}>
                              <Feather name="map-pin" size={13} color={colors.mutedForeground} />
                              <Text allowFontScaling style={[styles.eventMeta, styles.locationMetaText, { color: colors.mutedForeground }]}>
                                {event.location ?? event.venueName}
                              </Text>
                            </View>
                          ) : null}
                          {eventDistanceText ? (
                            <View style={styles.locationMeta}>
                              <Feather name="navigation" size={13} color={colors.primary} />
                              <Text
                                testID={`event-card-distance-${event.id}`}
                                allowFontScaling
                                style={[styles.eventMeta, styles.locationMetaText, { color: colors.primary }]}
                              >
                                {eventDistanceText}
                              </Text>
                            </View>
                          ) : null}
                          {event.eventType === "member" ? (
                            <View style={styles.creatorMeta}>
                              {event.creatorPhotoUrl ? (
                                <Image
                                  source={{ uri: event.creatorPhotoUrl }}
                                  accessibilityLabel={event.creatorName ?? t("tabs.events.createdBy")}
                                  style={styles.creatorAvatar}
                                />
                              ) : (
                                <View style={[styles.creatorAvatar, { backgroundColor: colors.primarySoft }]}>
                                  <Feather name="user" size={12} color={colors.primary} />
                                </View>
                              )}
                              <Text allowFontScaling style={[styles.creatorName, { color: colors.mutedForeground }]}>
                                {t("tabs.events.createdBy")} {event.creatorName ?? t("tabs.events.planHost")}
                              </Text>
                            </View>
                          ) : null}
                          {event.description ? <Text allowFontScaling style={[styles.description, { color: colors.text }]}>{event.description}</Text> : null}
                          <View style={styles.detailsLink}>
                            <Text allowFontScaling style={[styles.rsvpCount, { color: colors.mutedForeground }]}>
                              {event.rsvpCount} · {t("tabs.events.going")}
                            </Text>
                            <View style={styles.detailsLinkTail}>
                              <Text allowFontScaling style={[styles.detailsLinkText, { color: colors.primary }]}>
                                {t("tabs.events.detailsView")}
                              </Text>
                              <Feather name="chevron-right" size={16} color={colors.primary} />
                            </View>
                          </View>
                        </View>
                      </Pressable>
                      {activeView !== "plans" ? (
                      <View style={[styles.rsvpFooter, { borderTopColor: colors.border }]}>
                        <Text allowFontScaling style={[styles.rsvpLabel, { color: colors.mutedForeground }]}>
                          {t("tabs.events.rsvpHeading")}
                        </Text>
                        <View style={styles.rsvpRow}>
                          {([
                            ["going", t("tabs.events.going")],
                            ["maybe", t("tabs.events.interested")],
                            ["not_going", t("tabs.events.notGoing")],
                          ] as const).map(([status, label]) => {
                            const selected = event.myRsvp === status;
                            const isCurrentPending = isPending && pendingStatus === status;
                            return (
                              <Pressable
                                key={status}
                                accessibilityRole="button"
                                accessibilityLabel={`${event.title}, ${label}`}
                                accessibilityState={{ selected }}
                                testID={`event-rsvp-${event.eventType}-${event.id}-${status}`}
                                disabled={isPending}
                                onPress={() => void rsvp(event, status)}
                                style={[
                                  styles.rsvpButton,
                                  {
                                    backgroundColor: selected ? (colors.brandPanel ?? colors.primary) : "transparent",
                                    borderColor: selected ? (colors.brandPanel ?? colors.primary) : colors.border,
                                    opacity: isPending && !isCurrentPending ? 0.65 : 1,
                                  },
                                ]}
                              >
                                {isCurrentPending ? (
                                  <ActivityIndicator size="small" color={colors.brandPanelText ?? colors.primaryForeground} />
                                ) : (
                                  <Text
                                    allowFontScaling
                                    style={[
                                      styles.rsvpButtonText,
                                      { color: selected ? (colors.brandPanelText ?? colors.primaryForeground) : colors.text },
                                    ]}
                                  >
                                    {label}
                                  </Text>
                                )}
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: 22, gap: 19 },
  header: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 1 },
  headerCopy: { flex: 1, minWidth: 0, paddingRight: 8 },
  headerKickerRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 7 },
  headerKickerRule: { width: 20, height: 1 },
  headerKicker: { fontSize: 9, fontWeight: "700", letterSpacing: 1.3 },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 4, paddingTop: 3 },
  title: { fontFamily: "PlayfairDisplay_500Medium", fontSize: 40, fontWeight: "500", letterSpacing: -1.4 },
  subtitle: { fontSize: 12, marginTop: 6 },
  viewTabs: { flexDirection: "row", borderWidth: 0, padding: 0, gap: 7 },
  viewTab: { flex: 1, minHeight: 34, borderWidth: 1, borderRadius: 18, flexDirection: "row", alignItems: "center", justifyContent: "center", paddingHorizontal: 5 },
  viewTabText: { fontSize: 10, fontWeight: "700" },
  eventFilters: { flexDirection: "row", alignItems: "center", gap: 7, paddingVertical: 2 },
  eventFilter: { minHeight: 34, alignItems: "center", justifyContent: "center", borderWidth: 1, borderRadius: 18, paddingHorizontal: 13 },
  eventFilterText: { fontSize: 10, fontWeight: "600" },
  locationAction: { fontSize: 12, fontWeight: "700", marginTop: 6 },
  locationHint: { fontSize: 12, fontWeight: "600", marginTop: 6 },
  topBarIcon: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  errorText: { fontSize: 13, fontWeight: "600" },
  loading: { paddingVertical: 56, alignItems: "center" },
  emptyCard: { borderWidth: 0, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 24, paddingHorizontal: 12, alignItems: "center", gap: 8 },
  emptyTitle: { fontFamily: "PlayfairDisplay_500Medium", fontSize: 21, fontWeight: "500", marginTop: 4 },
  emptyAction: { minHeight: 42, borderRadius: 22, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 7, marginTop: 8 },
  emptyActionText: { fontSize: 13, fontWeight: "700" },
  emptyActions: { width: "100%", gap: 7, marginTop: 4 },
  eventList: { gap: 0, paddingTop: 1 },
  eventDateGroup: { gap: 0 },
  eventDateHeadingRow: { minHeight: 43, alignItems: "center", gap: 10, marginTop: 4, marginBottom: 2 },
  eventDateHeading: { fontFamily: "PlayfairDisplay_500Medium", fontSize: 21, fontWeight: "500", flexShrink: 1, minWidth: 0 },
  eventDateRule: { height: StyleSheet.hairlineWidth, flex: 1, minWidth: 0 },
  eventDateCount: { fontSize: 9, fontWeight: "600", letterSpacing: 0.8 },
  eventCard: { borderWidth: 1, borderRadius: 17, overflow: "hidden", marginBottom: 13, paddingBottom: 0 },
  eventPhotoGallery: { width: "100%", overflow: "hidden" },
  cover: { width: "100%", height: 128 },
  eventBody: { paddingHorizontal: 13, paddingTop: 11, paddingBottom: 12 },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 8 },
  badgeLabels: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, flex: 1, minWidth: 0 },
  badge: { fontSize: 8, fontWeight: "700", letterSpacing: 1.1, textTransform: "uppercase" },
  miniTag: { fontSize: 8, fontWeight: "700", letterSpacing: 0.4, borderRadius: 20, paddingHorizontal: 8, paddingVertical: 5, overflow: "hidden" },
  privateBadge: { fontSize: 8, fontWeight: "600" },
  eventTitle: { fontFamily: "PlayfairDisplay_500Medium", fontSize: 21, fontWeight: "500", letterSpacing: -0.25 },
  eventMeta: { fontSize: 10, marginTop: 4 },
  locationMeta: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  locationMetaText: { flex: 1, minWidth: 0, marginTop: 0 },
  creatorMeta: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 7 },
  creatorAvatar: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  creatorName: { flex: 1, minWidth: 0, fontSize: 10, fontWeight: "600" },
  recurrenceMetaRow: { alignItems: "center", gap: 6, marginTop: 5 },
  recurrenceMetaText: { fontSize: 10, fontWeight: "600" },
  description: { fontSize: 11, marginTop: 8 },
  detailsLink: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 10 },
  detailsLinkTail: { flexDirection: "row", alignItems: "center", gap: 2 },
  detailsLinkText: { flexShrink: 1, minWidth: 0, fontSize: 10, fontWeight: "700" },
  rsvpFooter: { borderTopWidth: StyleSheet.hairlineWidth, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, paddingHorizontal: 13, paddingTop: 9, paddingBottom: 11 },
  rsvpLabel: { fontSize: 10, fontWeight: "600" },
  rsvpRow: { flex: 1, minWidth: 180, flexDirection: "row", alignItems: "stretch", justifyContent: "flex-end", gap: 4 },
  rsvpCount: { flexShrink: 1, minWidth: 0, fontSize: 10, fontWeight: "600" },
  rsvpButton: { flex: 1, minWidth: 0, maxWidth: 90, minHeight: 42, alignItems: "center", justifyContent: "center", paddingHorizontal: 7, paddingVertical: 6, borderRadius: 22, borderWidth: 1 },
  rsvpButtonText: { flexShrink: 1, minWidth: 0, fontSize: 9, fontWeight: "700", textAlign: "center" },
});

export default EventsScreen;

import { Feather } from "@expo/vector-icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Asset } from "expo-asset";
import {
  Alert,
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import * as Clipboard from "expo-clipboard";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DateTimePicker } from "@/components/DateTimePicker";
import { ActivityDatePresets } from "@/components/ActivityDatePresets";
import LocalDraftCanvas from "@/components/LocalDraftCanvas";
import InvitePeopleSheet from "@/components/InvitePeopleSheet";
import { EventWelcomeNoteEditor } from "@/components/EventWelcomeNoteEditor";
import LocationPinPickerModal, {
  ManualPinPreview,
} from "@/components/LocationPinPickerModal";
import { EventPhotoUploadStatus } from "@/components/EventPhotoUploadStatus";
import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { useApp } from "@/contexts/AppContext";
import { useVenueEventPhotoUploads } from "@/lib/useVenueEventPhotoUploads";
import { useTheme } from "@/contexts/ThemeContext";
import { useColors } from "@/hooks/useColors";
import { useT } from "@/lib/i18n";
import {
  resolveEventWelcomeNoteStyle,
} from "@/lib/eventWelcomeNoteStyle";
import type { EventWelcomeNoteStyle } from "@workspace/api-client-react";
import { formatRecurringPlanDate } from "@/lib/formatRecurringPlanDate";
import {
  getInitialCommunityEventWebsiteUrl,
  normalizeCommunityEventWebsiteUrl,
} from "@/lib/communityEventWebsite";
import { isStoreDemoPlanCoverEnabled } from "@/lib/storeDemo";
import {
  dateOnlyFromLocalDate,
  dateOnlyInTimeZone,
  formatDateOnly,
  localDateFromDateOnly,
} from "@/lib/recurrenceEndDate";
import { buildEventInviteShareContent } from "@/lib/eventInviteShare";
import {
  getGetEventDetailsQueryKey,
  getGetEventsFeedQueryKey,
  getGetCommunityEventCreationUsageQueryKey,
  getSearchEventLocationsQueryOptions,
  useCreateCommunityEvent,
  useCreateCommunityEventInviteLink,
  useGetCommunityEventCreationUsage,
  useGetMyVerifiedExplorer,
  useUpdateCommunityEvent,
  type CommunityEventManageResponse,
  type EventFeedItem,
  type EventLocationSearchResult,
} from "@workspace/api-client-react";
import {
  nearestEventLocations,
  type Coordinates,
} from "@/lib/nearestEventLocations";
import {
  clearRecentEventLocationSearches,
  loadRecentEventLocationSearches,
  rememberEventLocationSearch,
} from "@/lib/recentEventLocationSearches";
import {
  geocodeDevicePlaceCenter,
  searchDevicePlaceAddresses,
} from "@/lib/devicePlaceSearch";

type CommunityFieldError =
  | "title"
  | "location"
  | "startsAt"
  | "audience"
  | "passcode";

type Props = {
  mode: "create" | "edit";
  initial?: CommunityEventManageResponse;
  planKind?: "friends" | "hangout";
  initialInvitees?: Array<{ id: string; name: string; imageUri?: string | null }>;
};

function defaultStart(): Date {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(19, 0, 0, 0);
  return date;
}

export default function CommunityEventForm({
  mode,
  initial,
  planKind = "friends",
  initialInvitees = [],
}: Props) {
  const isEditing = mode === "edit" && Boolean(initial);
  const planMode = true;
  const [activityKind, setActivityKind] = useState<"friends" | "hangout">(planKind);
  const isHangout = activityKind === "hangout";
  const deviceTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const recurrenceTimeZone = initial?.repeatFrequency
    ? initial.recurrenceTimeZone || deviceTimeZone
    : deviceTimeZone;
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t, lang } = useT();
  const { authedUid, encounters, profile } = useApp();
  const { isDark } = useTheme();
  const explorerStatus = useGetMyVerifiedExplorer({
    query: { enabled: !!authedUid, staleTime: 60_000 },
  });
  const creationUsage = useGetCommunityEventCreationUsage({
    query: {
      enabled: !isEditing && !!authedUid,
      queryKey: [
        ...getGetCommunityEventCreationUsageQueryKey(),
        authedUid ?? "signed-out",
      ],
      staleTime: 30_000,
    },
  });
  const connections = useMemo(
    () => encounters.filter((encounter) => encounter.status === "connected"),
    [encounters],
  );
  const invitePeople = useMemo(() => {
    const people = new Map<
      string,
      { id: string; name: string; imageUri?: string | null }
    >(
      connections.map((connection) => [
        connection.id,
        {
          id: connection.id,
          name: connection.realName,
          imageUri: connection.photoUri,
        },
      ]),
    );
    for (const invitee of initialInvitees) {
      if (!people.has(invitee.id)) people.set(invitee.id, invitee);
    }
    return [...people.values()];
  }, [connections, initialInvitees]);

  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [welcomeNote, setWelcomeNote] = useState(initial?.welcomeNote ?? "");
  const [welcomeNoteStyle, setWelcomeNoteStyle] = useState<EventWelcomeNoteStyle>(
    () => resolveEventWelcomeNoteStyle(initial?.welcomeNoteStyle),
  );
  const demoPlanCoverUri = isStoreDemoPlanCoverEnabled()
    ? Asset.fromModule(require("../assets/images/sunroom-cafe-cover.jpg")).uri
    : null;
  const [imageUrl, setImageUrl] = useState(
    initial?.imageUrl ?? demoPlanCoverUri ?? "",
  );
  const initialGalleryUrls =
    initial?.galleryPhotos?.length
      ? initial.galleryPhotos
      : initial?.imageUrl
        ? [initial.imageUrl]
        : demoPlanCoverUri
          ? [demoPlanCoverUri]
          : [];
  const photoUploads = useVenueEventPhotoUploads(authedUid, initialGalleryUrls);
  const galleryPhotos = photoUploads.uploadedUrls;
  const [showOptionalDetails, setShowOptionalDetails] = useState(
    () =>
      Boolean(
        isEditing &&
          (initial?.description?.trim() ||
            initial?.welcomeNote?.trim() ||
            initialGalleryUrls.length ||
            initial?.repeatFrequency),
      ),
  );
  const [repeatFrequency, setRepeatFrequency] = useState<
    "daily" | "weekly" | "monthly" | null
  >(initial?.repeatFrequency ?? null);
  const [contactPhone, setContactPhone] = useState(initial?.contactPhone ?? "");
  const [websiteUrl, setWebsiteUrl] = useState(
    getInitialCommunityEventWebsiteUrl(initial?.websiteUrl),
  );
  const [publicEmail, setPublicEmail] = useState(initial?.publicEmail ?? "");
  const [isPickingPhotos, setIsPickingPhotos] = useState(false);
  const [location, setLocation] = useState(initial?.location ?? "");
  const [startsAt, setStartsAt] = useState<Date>(
    initial ? new Date(initial.startsAt) : defaultStart(),
  );
  const [recurrenceEndDate, setRecurrenceEndDate] = useState<Date | null>(() =>
    localDateFromDateOnly(initial?.recurrenceEndDate),
  );
  const recurrenceStartDate = dateOnlyInTimeZone(startsAt, recurrenceTimeZone);
  const recurrenceStartDatePickerValue =
    localDateFromDateOnly(recurrenceStartDate) ?? startsAt;
  const recurrenceEndDateValue = recurrenceEndDate
    ? dateOnlyFromLocalDate(recurrenceEndDate)
    : null;
  const visibility: "public" | "invite_only" = isHangout ? "public" : "invite_only";
  const [verifiedExplorersOnly, setVerifiedExplorersOnly] = useState(
    isHangout && (initial?.verifiedExplorersOnly ?? false),
  );
  const [inviteLinkEnabled, setInviteLinkEnabled] = useState(
    !isHangout && (initial?.inviteLinkEnabled ?? false),
  );
  const [requireInvitePasscode, setRequireInvitePasscode] = useState(
    !isHangout && (initial?.invitePasscodeRequired ?? false),
  );
  const [invitePasscode, setInvitePasscode] = useState("");
  const [inviteeUids, setInviteeUids] = useState<string[]>(
    initial?.inviteeUids ??
      initialInvitees.map((invitee) => invitee.id),
  );
  const [selectedPlace, setSelectedPlace] = useState<EventLocationSearchResult | null>(() => {
    if (
      !initial?.locationPlaceId ||
      initial.latitude == null ||
      initial.longitude == null
    ) {
      return null;
    }
    return {
      placeId: initial.locationPlaceId,
      label: initial.location ?? "",
      name: initial.location ?? "",
      latitude: initial.latitude,
      longitude: initial.longitude,
    };
  });
  const [locationQuery, setLocationQuery] = useState("");
  const [deviceLocation, setDeviceLocation] = useState<Coordinates | null>(null);
  const [locationLookupPending, setLocationLookupPending] = useState(false);
  const [devicePlaceSearchPending, setDevicePlaceSearchPending] = useState(false);
  const [devicePlaceSearchAttempted, setDevicePlaceSearchAttempted] = useState(false);
  const [devicePlaceResults, setDevicePlaceResults] = useState<
    EventLocationSearchResult[]
  >([]);
  const [devicePlaceSearchQuery, setDevicePlaceSearchQuery] = useState("");
  const [showLocationPinPicker, setShowLocationPinPicker] = useState(false);
  const [locationPinStartingPoint, setLocationPinStartingPoint] =
    useState<Coordinates | null>(null);
  const [locationPinCentering, setLocationPinCentering] = useState(false);
  const devicePlaceSearchInFlight = useRef(false);
  const devicePlaceSearchRequest = useRef(0);
  const locationLookupStarted = useRef(false);
  const [showInviteePicker, setShowInviteePicker] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<CommunityFieldError, string>>
  >({});
  const [recentLocationSearches, setRecentLocationSearches] = useState<string[]>([]);
  const formScrollRef = useRef<ScrollView>(null);
  const essentialsY = useRef(0);
  const datePickerY = useRef(0);
  const audienceY = useRef(0);

  useEffect(() => {
    if (isEditing) return;
    let cancelled = false;
    void loadRecentEventLocationSearches().then((searches) => {
      if (!cancelled) setRecentLocationSearches(searches);
    });
    return () => {
      cancelled = true;
    };
  }, [isEditing]);

  const scrollToField = (y: number) => {
    const scrollTo = formScrollRef.current?.scrollTo;
    if (typeof scrollTo !== "function") return;
    scrollTo.call(formScrollRef.current, {
      y: Math.max(0, y - 16),
      animated: true,
    });
  };

  const pickImages = async () => {
    if (!authedUid || isPickingPhotos) return;
    const remaining = 10 - photoUploads.photos.length;
    if (remaining <= 0) return;
    setIsPickingPhotos(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsMultipleSelection: true,
        selectionLimit: remaining,
        quality: 1,
      });
      if (result.canceled || result.assets.length === 0) return;
      const selected = result.assets.slice(0, remaining);
      photoUploads.addPhotos(
        selected.map((asset) => ({ uri: asset.uri, width: asset.width })),
      );
      setImageUrl((current) => current || selected[0]?.uri || "");
      setFormError("");
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not select photos.");
    } finally {
      setIsPickingPhotos(false);
    }
  };

  const removePhoto = (photoId: string) => {
    const removed = photoUploads.photos.find((photo) => photo.id === photoId);
    const next = photoUploads.photos.filter((photo) => photo.id !== photoId);
    photoUploads.removePhoto(photoId);
    if (removed && (imageUrl === removed.localUri || imageUrl === removed.url)) {
      setImageUrl(next[0]?.localUri ?? "");
    }
  };

  useEffect(() => {
    if (selectedPlace) {
      setLocationQuery("");
      return;
    }
    const timer = setTimeout(() => setLocationQuery(location.trim()), 450);
    return () => clearTimeout(timer);
  }, [location, selectedPlace]);

  useEffect(() => {
    devicePlaceSearchRequest.current += 1;
    devicePlaceSearchInFlight.current = false;
    setDevicePlaceResults([]);
    setDevicePlaceSearchAttempted(false);
    setDevicePlaceSearchQuery("");
  }, [locationQuery]);

  const deviceSearchFinishedForQuery =
    devicePlaceSearchQuery === locationQuery &&
    devicePlaceSearchAttempted &&
    !devicePlaceSearchPending;
  const shouldSearchPhoton =
    !selectedPlace &&
    locationQuery.length >= 3 &&
    (Platform.OS === "web" ||
      (deviceSearchFinishedForQuery && devicePlaceResults.length === 0));
  const locationSearch = useQuery({
    ...getSearchEventLocationsQueryOptions({ q: locationQuery }),
    enabled: shouldSearchPhoton,
    staleTime: 60_000,
    retry: 1,
  });
  const createInviteLink = useCreateCommunityEventInviteLink();
  const previewDate = startsAt.toLocaleString(lang, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  const previewLocation =
    selectedPlace?.name ||
    location.trim() ||
    t("tabs.events.planLocationSearchHint");

  const applyLocalDraft = (draft: {
    title: string;
    description: string;
    startsAt?: Date;
    placeCue?: string;
  }) => {
    setTitle(draft.title);
    setDescription(draft.description);
    if (draft.startsAt) setStartsAt(draft.startsAt);
    if (draft.placeCue) {
      setLocation(draft.placeCue);
      setSelectedPlace(null);
    }
    setFormError("");
    setFieldErrors((current) => ({
      ...current,
      title: undefined,
      ...(draft.placeCue ? { location: undefined } : {}),
      ...(draft.startsAt ? { startsAt: undefined } : {}),
    }));
  };

  const searchOnDevice = useCallback(async (query = locationQuery) => {
    if (
      Platform.OS === "web" ||
      query.length < 3 ||
      devicePlaceSearchInFlight.current
    ) {
      return;
    }
    devicePlaceSearchInFlight.current = true;
    const requestId = ++devicePlaceSearchRequest.current;
    setDevicePlaceSearchPending(true);
    setDevicePlaceSearchAttempted(true);
    try {
      const results = await searchDevicePlaceAddresses(query);
      if (requestId !== devicePlaceSearchRequest.current) return;
      setDevicePlaceResults(Array.isArray(results) ? results : []);
      setDevicePlaceSearchQuery(query);
    } catch {
      if (requestId === devicePlaceSearchRequest.current) {
        setDevicePlaceResults([]);
        setDevicePlaceSearchQuery(query);
      }
    } finally {
      if (requestId === devicePlaceSearchRequest.current) {
        devicePlaceSearchInFlight.current = false;
        setDevicePlaceSearchPending(false);
      }
    }
  }, [locationQuery]);

  const openLocationPinPicker = async (
    existingPlace?: EventLocationSearchResult | null,
  ) => {
    setLocationPinCentering(true);
    try {
      if (existingPlace) {
        setLocationPinStartingPoint({
          latitude: existingPlace.latitude,
          longitude: existingPlace.longitude,
        });
        setShowLocationPinPicker(true);
        return;
      }
      const queryCenter = location.trim()
        ? await geocodeDevicePlaceCenter(location.trim())
        : null;
      setLocationPinStartingPoint(queryCenter ?? deviceLocation);
      setShowLocationPinPicker(true);
    } catch {
      setLocationPinStartingPoint(deviceLocation);
      setShowLocationPinPicker(true);
    } finally {
      setLocationPinCentering(false);
    }
  };

  const confirmLocationPin = (pin: {
    label: string;
    latitude: number;
    longitude: number;
  }) => {
    const placeId = `manual-pin:${pin.latitude.toFixed(6)}:${pin.longitude.toFixed(6)}`;
    const selected: EventLocationSearchResult = {
      placeId,
      label: pin.label,
      name: pin.label,
      latitude: pin.latitude,
      longitude: pin.longitude,
    };
    setLocation(pin.label);
    setSelectedPlace(selected);
    setLocationQuery("");
    setFieldErrors((current) => ({ ...current, location: undefined }));
    setShowLocationPinPicker(false);
    void rememberEventLocationSearch(pin.label).then(setRecentLocationSearches);
  };

  useEffect(() => {
    if (
      Platform.OS !== "web" &&
      !selectedPlace &&
      locationQuery.length >= 3 &&
      devicePlaceSearchQuery !== locationQuery &&
      !devicePlaceSearchPending
    ) {
      void searchOnDevice(locationQuery);
    }
  }, [
    devicePlaceSearchPending,
    devicePlaceSearchQuery,
    locationQuery,
    searchOnDevice,
    selectedPlace,
  ]);

  useEffect(
    () => () => {
      devicePlaceSearchRequest.current += 1;
      devicePlaceSearchInFlight.current = false;
    },
    [],
  );

  const chooseActivityKind = (next: "friends" | "hangout") => {
    setActivityKind(next);
    setFormError("");
    setFieldErrors({});
    if (next === "friends") setVerifiedExplorersOnly(false);
  };

  const captureLocationForNearbySuggestions = async () => {
    if (deviceLocation || locationLookupStarted.current) return;
    locationLookupStarted.current = true;
    setLocationLookupPending(true);
    try {
      if (Platform.OS === "web") {
        if (!navigator.geolocation) return;
        await new Promise<void>((resolve) => {
          navigator.geolocation.getCurrentPosition(
            ({ coords }) => {
              setDeviceLocation({
                latitude: coords.latitude,
                longitude: coords.longitude,
              });
              resolve();
            },
            () => resolve(),
            { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
          );
        });
        return;
      }
      let permission = await Location.getForegroundPermissionsAsync();
      if (!permission.granted) {
        permission = await Location.requestForegroundPermissionsAsync();
      }
      if (!permission.granted) return;
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setDeviceLocation({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      });
    } catch {
      // Search remains available in provider order when location is unavailable.
    } finally {
      setLocationLookupPending(false);
    }
  };

  const updateFeedItem = async (event: EventFeedItem) => {
    queryClient.setQueryData<{ events: EventFeedItem[] }>(
      getGetEventsFeedQueryKey(),
      (cached) => {
        if (!cached) return cached;
        if (!isEditing) {
          return {
            events: [
              event,
              ...cached.events.filter(
                (item) => item.eventType !== event.eventType || item.id !== event.id,
              ),
            ],
          };
        }
        return {
          events: cached.events.map((item) =>
            item.eventType === event.eventType && item.id === event.id ? event : item,
          ),
        };
      },
    );
    await queryClient.invalidateQueries({ queryKey: getGetEventsFeedQueryKey() });
    if (isEditing && initial) {
      await queryClient.invalidateQueries({
        queryKey: getGetEventDetailsQueryKey("member", initial.id),
      });
    }
    if (
      !isEditing &&
      event.eventType === "member" &&
      visibility === "invite_only" &&
      inviteLinkEnabled
    ) {
      try {
        const link = await createInviteLink.mutateAsync({ eventId: event.id });
        const inviter = profile?.name?.trim();
        const invitationMessage = link.passcodeRequired
          ? t("tabs.events.eventInvitation")
          : inviter
            ? t("tabs.events.activityInviteShareMessage", {
                inviter,
                title: event.title,
              })
            : t("tabs.events.planShareMessage", { title: event.title });
        await Share.share(
          buildEventInviteShareContent(
            invitationMessage,
            link.url,
            link.passcodeRequired
              ? t("tabs.events.eventInvitation")
              : event.title,
          ),
        );
        const passcode = invitePasscode.trim();
        if (requireInvitePasscode && passcode) {
          Alert.alert(
            t("tabs.events.passcodeProtected"),
            passcode,
            [
              {
                text: t("tabs.events.copyPasscode"),
                onPress: () => void Clipboard.setStringAsync(passcode),
              },
              { text: t("common.done") },
            ],
          );
        }
      } catch {
        Alert.alert(
          t("common.error"),
          t("tabs.events.inviteLinkShareFailed"),
        );
      }
    }
    if (isEditing) router.back();
    else if (planMode) {
      router.replace(`/event-chat/${event.id}` as never);
    } else {
      router.replace("/(tabs)/events" as never);
    }
  };

  const createEvent = useCreateCommunityEvent({
    mutation: {
      onSuccess: (event) => {
        void queryClient.invalidateQueries({
          queryKey: getGetCommunityEventCreationUsageQueryKey(),
        });
        updateFeedItem(event);
      },
      onError: (error) => {
        if (
          typeof error === "object" &&
          error !== null &&
          "status" in error &&
          error.status === 429
        ) {
          setFormError(t("tabs.events.activityLimitReached"));
          void creationUsage.refetch();
          return;
        }
        setFormError(error instanceof Error
          ? error.message
          : isHangout
            ? t("tabs.events.hangoutCreateError")
            : t("common.error"));
      },
    },
  });
  const updateEvent = useUpdateCommunityEvent({
    mutation: {
      onSuccess: updateFeedItem,
      onError: (error) => {
        setFormError(error instanceof Error
          ? error.message
          : isHangout
            ? t("tabs.events.hangoutSaveError")
            : t("common.error"));
      },
    },
  });

  const toggleInvitee = (uid: string) => {
    setFieldErrors((current) => ({ ...current, audience: undefined }));
    setInviteeUids((current) =>
      current.includes(uid)
        ? current.filter((item) => item !== uid)
        : [...current, uid],
    );
  };

  const submit = () => {
    setFormError("");
    setFieldErrors({});
    if (photoUploads.hasPendingUploads) {
      setFormError("Wait for photo uploads to finish before saving.");
      return;
    }
    if (photoUploads.hasFailedUploads) {
      setFormError("Retry or remove failed photo uploads before saving.");
      return;
    }
    if (!title.trim()) {
      setFieldErrors({
        title: t(isHangout ? "tabs.events.hangoutNameRequired" : "tabs.events.eventNameRequired"),
      });
      scrollToField(0);
      return;
    }
    if (isHangout && !location.trim()) {
      setFieldErrors({ location: t("tabs.events.planLocationRequired") });
      scrollToField(essentialsY.current);
      return;
    }
    const unchangedLegacyPlanLocation = Boolean(
      isEditing &&
      initial &&
      !initial.locationPlaceId &&
      initial.latitude == null &&
      initial.longitude == null &&
      initial.location === (location.trim() || null),
    );
    if (isHangout && !selectedPlace && !unchangedLegacyPlanLocation) {
      setFieldErrors({ location: t("tabs.events.planPlaceSelectionRequired") });
      scrollToField(essentialsY.current);
      return;
    }
    if (!Number.isFinite(startsAt.getTime()) || startsAt.getTime() <= Date.now()) {
      setFieldErrors({ startsAt: t("tabs.events.eventDateMustBeFuture") });
      scrollToField(datePickerY.current || essentialsY.current);
      return;
    }
    if (
      visibility === "invite_only" &&
      inviteeUids.length === 0 &&
      !inviteLinkEnabled
    ) {
      setShowInviteePicker(true);
      setFieldErrors({ audience: t("tabs.events.friendPlanInviteRequired") });
      scrollToField(audienceY.current);
      return;
    }
    if (
      inviteLinkEnabled &&
      requireInvitePasscode &&
      !invitePasscode.trim() &&
      !(isEditing && initial?.invitePasscodeRequired)
    ) {
      setFieldErrors({ passcode: t("tabs.events.passcodeRequired") });
      scrollToField(audienceY.current);
      return;
    }
    if (
      inviteLinkEnabled &&
      requireInvitePasscode &&
      invitePasscode.trim().length > 0 &&
      invitePasscode.trim().length < 6
    ) {
      setFieldErrors({ passcode: t("tabs.events.passcodeTooShort") });
      scrollToField(audienceY.current);
      return;
    }
    if (invitePasscode.trim().length > 64) {
      setFieldErrors({ passcode: t("tabs.events.passcodeTooLong") });
      scrollToField(audienceY.current);
      return;
    }
    if (
      repeatFrequency &&
      recurrenceEndDateValue &&
      recurrenceEndDateValue < recurrenceStartDate
    ) {
      setFormError(t("tabs.events.recurrenceEndDateBeforeStart"));
      return;
    }

    const data = {
      title: title.trim(),
      description: description.trim() || null,
      welcomeNote: welcomeNote.trim() || null,
      welcomeNoteStyle,
      imageUrl: galleryPhotos[0] ?? null,
      galleryPhotos,
      repeatFrequency: isHangout ? null : repeatFrequency,
      recurrenceTimeZone,
      recurrenceEndDate:
        !isHangout && repeatFrequency ? recurrenceEndDateValue : null,
      contactPhone: contactPhone.trim() || null,
      websiteUrl: normalizeCommunityEventWebsiteUrl(websiteUrl),
      publicEmail: publicEmail.trim() || null,
      startsAt: startsAt.toISOString(),
      endsAt: initial?.endsAt ?? null,
      location: location.trim() || null,
      locationPlaceId: selectedPlace?.placeId ?? null,
      latitude: selectedPlace?.latitude ?? null,
      longitude: selectedPlace?.longitude ?? null,
      visibility,
      verifiedExplorersOnly,
       inviteeUids,
      inviteLinkEnabled: visibility === "invite_only" && inviteLinkEnabled,
      ...(!isEditing ? { joinApprovalRequired: isHangout } : {}),
      invitePasscode:
        visibility !== "invite_only" || !inviteLinkEnabled || !requireInvitePasscode
          ? null
          : invitePasscode.trim() ||
            (isEditing && initial?.invitePasscodeRequired ? undefined : null),
    };

    if (isEditing && initial) {
      updateEvent.mutate({ eventId: initial.id, data });
    } else {
      createEvent.mutate({ data });
    }
  };

  const isPending = createEvent.isPending || updateEvent.isPending;
  const creationLimitReached =
    !isEditing && creationUsage.data?.remaining === 0;
  const photonLocations = shouldSearchPhoton
    ? locationSearch.data?.locations ?? []
    : [];
  const usingDevicePlaceResults =
    Platform.OS !== "web" &&
    devicePlaceSearchQuery === locationQuery &&
    devicePlaceResults.length > 0;
  const matchingLocations = nearestEventLocations(
    usingDevicePlaceResults ? devicePlaceResults : photonLocations,
    deviceLocation,
  );
  const renderEssentials = () => (
    <View
      style={[
        styles.essentialsCard,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
      testID="community-event-essentials"
      onLayout={({ nativeEvent }) => {
        essentialsY.current = nativeEvent.layout.y;
      }}
    >
      <Text style={[styles.label, { color: colors.text, marginTop: 0 }]}>
        {t("tabs.events.location")}
      </Text>
      <TextInput
        value={location}
        onChangeText={(value) => {
          setLocation(value);
          setSelectedPlace(null);
            setFieldErrors((current) => ({ ...current, location: undefined }));
        }}
        onFocus={() => void captureLocationForNearbySuggestions()}
        placeholder={t(
          isHangout
            ? "tabs.events.planLocationSearchHint"
            : "tabs.events.locationSearchHint",
        )}
        placeholderTextColor={colors.mutedForeground}
        maxLength={200}
        style={[
          styles.input,
          styles.essentialInput,
          { color: colors.text, backgroundColor: colors.background, borderColor: colors.border },
        ]}
        accessibilityLabel={t("tabs.events.location")}
      />
      {fieldErrors.location ? (
        <Text
          accessibilityRole="alert"
          testID="community-event-location-error"
          style={[styles.fieldError, { color: colors.destructive }]}
        >
          {fieldErrors.location}
        </Text>
      ) : null}
      {!location.trim() && !selectedPlace && recentLocationSearches.length > 0 ? (
        <View style={styles.recentPlaces} testID="recent-event-location-searches">
          <View style={styles.recentPlacesHeader}>
            <Text style={[styles.recentPlacesTitle, { color: colors.mutedForeground }]}>
              {t("tabs.events.recentLocationSearches")}
            </Text>
            <Pressable
              accessibilityRole="button"
              testID="clear-recent-event-location-searches"
              onPress={() => {
                setRecentLocationSearches([]);
                void clearRecentEventLocationSearches();
              }}
            >
              <Text style={[styles.recentPlacesClear, { color: colors.primary }]}>
                {t("tabs.events.clearRecentLocationSearches")}
              </Text>
            </Pressable>
          </View>
          <View style={styles.recentPlacesChips}>
            {recentLocationSearches.map((query, index) => (
              <Pressable
                key={`${query}-${index}`}
                accessibilityRole="button"
                accessibilityLabel={query}
                testID={`recent-event-location-${index}`}
                onPress={() => {
                  setLocation(query);
                  setSelectedPlace(null);
                  setFieldErrors((current) => ({ ...current, location: undefined }));
                }}
                style={[
                  styles.recentPlaceChip,
                  { backgroundColor: colors.background, borderColor: colors.border },
                ]}
              >
                <Feather name="clock" size={12} color={colors.primary} />
                <Text
                  numberOfLines={1}
                  style={[styles.recentPlaceText, { color: colors.text }]}
                >
                  {query}
                </Text>
              </Pressable>
            ))}
          </View>
          <Text style={[styles.recentPlacesPrivacy, { color: colors.mutedForeground }]}>
            {t("tabs.events.recentLocationSearchesPrivacy")}
          </Text>
        </View>
      ) : null}
      {selectedPlace ? (
        <>
          <View style={styles.selectedLocation} testID="event-selected-location">
            <Feather name="check-circle" size={15} color={colors.primary} />
            <Text style={[styles.selectedLocationText, { color: colors.primary }]}>
              {selectedPlace.name}
            </Text>
            {selectedPlace.placeId.startsWith("manual-pin:") ? (
              <Pressable
                accessibilityRole="button"
                testID="event-location-adjust-pin"
                accessibilityLabel={t("tabs.events.adjustMapPin")}
                onPress={() => void openLocationPinPicker(selectedPlace)}
                style={[styles.adjustPinButton, { borderColor: colors.border }]}
              >
                <Feather name="edit-2" size={13} color={colors.primary} />
                <Text style={[styles.adjustPinText, { color: colors.primary }]}>
                  {t("tabs.events.adjustMapPin")}
                </Text>
              </Pressable>
            ) : null}
          </View>
          {selectedPlace.placeId.startsWith("manual-pin:") ? (
            <ManualPinPreview
              latitude={selectedPlace.latitude}
              longitude={selectedPlace.longitude}
              label={selectedPlace.label}
              actionLabel={t("tabs.events.adjustMapPin")}
              attribution={t("tabs.events.openStreetMapAttribution")}
              onPress={() => void openLocationPinPicker(selectedPlace)}
            />
          ) : null}
        </>
      ) : null}
      {!selectedPlace && locationQuery.length >= 3 ? (
        <View
          style={[
            styles.locationResults,
            { backgroundColor: colors.background, borderColor: colors.border },
          ]}
        >
          {locationLookupPending ||
          locationSearch.isFetching ||
          devicePlaceSearchPending ||
          (Platform.OS !== "web" &&
            locationQuery.length >= 3 &&
            devicePlaceSearchQuery !== locationQuery) ? (
            <View style={styles.searchStatus}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={[styles.helper, { color: colors.mutedForeground }]}>
                {t(
                  locationLookupPending
                    ? "tabs.events.findingLocation"
                    : "tabs.events.searchingPlaces",
                )}
              </Text>
            </View>
          ) : null}
          {!locationLookupPending &&
          !locationSearch.isFetching &&
          !devicePlaceSearchPending &&
          (Platform.OS === "web" ||
            devicePlaceSearchQuery === locationQuery) &&
          matchingLocations.length === 0 ? (
            <View style={styles.searchError}>
              {shouldSearchPhoton && locationSearch.isError ? (
                <Text style={[styles.helper, { color: colors.mutedForeground }]}>
                  {t("tabs.events.placeSearchUnavailable")}
                </Text>
              ) : (
                <Text style={[styles.helper, { color: colors.mutedForeground }]}>
                  {t(
                    isHangout
                      ? "tabs.events.planPlaceSelectionRequired"
                      : "tabs.events.noPlaceResults",
                  )}
                </Text>
              )}
              {shouldSearchPhoton && locationSearch.isError ? (
                <Pressable
                  accessibilityRole="button"
                  testID="event-location-search-retry"
                  onPress={() => void locationSearch.refetch()}
                  style={[styles.searchRetry, { borderColor: colors.border }]}
                >
                  <Text style={[styles.searchRetryText, { color: colors.primary }]}>
                    {t("common.retry")}
                  </Text>
                </Pressable>
              ) : null}
              {Platform.OS !== "web" ? (
                <Pressable
                  accessibilityRole="button"
                  testID="event-location-open-pin-picker"
                  disabled={locationPinCentering}
                  onPress={() => void openLocationPinPicker()}
                  style={[styles.searchRetry, { borderColor: colors.border }]}
                >
                  {locationPinCentering ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : (
                    <Feather name="map-pin" size={14} color={colors.primary} />
                  )}
                  <Text style={[styles.searchRetryText, { color: colors.primary }]}>
                    {t("tabs.events.choosePinOnMap")}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
          {!locationLookupPending &&
            matchingLocations.map((place) => (
              <Pressable
                key={place.placeId}
                accessibilityRole="button"
                testID={`event-location-result-${place.placeId}`}
                onPress={() => {
                  setLocation(place.label);
                  setSelectedPlace(place);
                  setLocationQuery("");
                  setFieldErrors((current) => ({ ...current, location: undefined }));
                  void rememberEventLocationSearch(place.label).then(
                    setRecentLocationSearches,
                  );
                }}
                style={[styles.locationResult, { borderBottomColor: colors.border }]}
              >
                <Feather name="map-pin" size={16} color={colors.primary} />
                <View style={styles.locationResultCopy}>
                  <Text style={[styles.locationResultName, { color: colors.text }]}>
                    {place.name}
                  </Text>
                  <Text style={[styles.locationResultLabel, { color: colors.mutedForeground }]}>
                    {place.label}
                  </Text>
                </View>
              </Pressable>
            ))}
          {Platform.OS !== "web" &&
          deviceSearchFinishedForQuery &&
          devicePlaceResults.length === 0 &&
          !locationSearch.isFetching &&
          photonLocations.length === 0 ? (
            <Pressable
              accessibilityRole="button"
              testID="event-location-search-on-device"
              onPress={() => void searchOnDevice(locationQuery)}
              style={[styles.searchRetry, { borderColor: colors.border }]}
            >
              <Feather name="smartphone" size={14} color={colors.primary} />
              <Text style={[styles.searchRetryText, { color: colors.primary }]}>
                {t("tabs.events.searchOnDevice")}
              </Text>
            </Pressable>
          ) : null}
          {!usingDevicePlaceResults && photonLocations.length > 0 ? (
            <Text style={[styles.attribution, { color: colors.mutedForeground }]}>
              © OpenStreetMap contributors
            </Text>
          ) : null}
        </View>
      ) : (
        <Text style={[styles.helper, styles.essentialHint, { color: colors.mutedForeground }]}>
          {t(
            isHangout
              ? "tabs.events.planPlaceSelectionRequired"
              : "tabs.events.locationSearchHelper",
          )}
        </Text>
      )}
      <LocationPinPickerModal
        visible={showLocationPinPicker}
        initialCoordinate={locationPinStartingPoint}
        initialLabel={location.trim()}
        title={t("tabs.events.choosePinOnMap")}
        instructions={t("tabs.events.moveMapToChoosePin")}
        labelPlaceholder={t("tabs.events.manualPlaceLabel")}
        confirmLabel={t("tabs.events.confirmPin")}
        attribution={t("tabs.events.openStreetMapAttribution")}
        onCancel={() => setShowLocationPinPicker(false)}
        onConfirm={confirmLocationPin}
      />
      <View
        onLayout={({ nativeEvent }) => {
          datePickerY.current = essentialsY.current + nativeEvent.layout.y;
        }}
      >
        <ActivityDatePresets
          onChange={(date) => {
            setStartsAt(date);
            setFieldErrors((current) => ({ ...current, startsAt: undefined }));
          }}
          testIDPrefix="community-event"
        />
        <DateTimePicker
          label={t("tabs.events.starts")}
          mode="datetime"
          value={startsAt}
          onChange={(date) => {
            setStartsAt(date);
            setFieldErrors((current) => ({ ...current, startsAt: undefined }));
          }}
          timePickerPresentation="wheels"
          primaryColor={colors.primary}
          labelColor={colors.mutedForeground}
          rowBg={colors.background}
          valueColor={colors.text}
          chevronColor={colors.mutedForeground}
          isDark={isDark}
        />
        {fieldErrors.startsAt ? (
          <Text
            accessibilityRole="alert"
            testID="community-event-start-error"
            style={[styles.fieldError, { color: colors.destructive }]}
          >
            {fieldErrors.startsAt}
          </Text>
        ) : null}
      </View>
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.header,
          { paddingTop: insets.top + 8, borderBottomColor: colors.border },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("common.back")}
          onPress={() => router.back()}
          style={styles.back}
        >
          <Feather name="arrow-left" size={22} color={colors.text} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: colors.text }]}>
          {isEditing
            ? planMode
              ? t(isHangout ? "tabs.events.editHangout" : "tabs.events.editEvent")
              : t("tabs.events.editEvent")
            : planMode
              ? t(isHangout ? "tabs.events.createHangout" : "plans.make")
              : t("tabs.events.create")}
        </Text>
        <View style={styles.back} />
      </View>
      <KeyboardAwareScrollViewCompat
        ref={formScrollRef}
        style={styles.scroll}
        contentContainerStyle={[styles.form, { paddingBottom: 24 }]}
        bottomOffset={96}
        keyboardShouldPersistTaps="handled"
      >
        {!isEditing && creationUsage.data ? (
          <View
            style={[
              styles.quotaCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.quotaText, { color: colors.mutedForeground }]}>
              {creationUsage.data.limit === null
                ? t("tabs.events.monthlyActivityUnlimited")
                : creationLimitReached
                  ? t("tabs.events.activityLimitReached")
                  : t("tabs.events.monthlyActivityUsage", {
                      used: creationUsage.data.used,
                      limit: creationUsage.data.limit,
                    })}
            </Text>
            {creationLimitReached ? (
              <Pressable
                accessibilityRole="button"
                testID="activity-quota-upgrade"
                onPress={() => router.push("/paywall")}
              >
                <Text style={[styles.quotaUpgrade, { color: colors.primary }]}>
                  {t("tabs.events.upgradeForMore")}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        {!isEditing ? (
          <View style={styles.activityKindChoices}>
            {([
              ["friends", "tabs.events.friendPlanTitle", "lock"],
              ["hangout", "tabs.events.createHangout", "users"],
            ] as const).map(([kind, labelKey, icon]) => {
              const selected = activityKind === kind;
              return (
                <Pressable
                  key={kind}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  testID={`create-activity-kind-${kind}`}
                  onPress={() => chooseActivityKind(kind)}
                  style={[
                    styles.activityKindChoice,
                    {
                      backgroundColor: selected ? colors.primarySoft : colors.card,
                      borderColor: selected ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Feather
                    name={icon}
                    size={15}
                    color={selected ? colors.primary : colors.mutedForeground}
                  />
                  <Text
                    style={[
                      styles.activityKindLabel,
                      { color: selected ? colors.primary : colors.text },
                    ]}
                  >
                    {t(labelKey)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
        <LocalDraftCanvas
          kind={isHangout ? "hangout" : "plan"}
          activityLabel={t(
            isHangout ? "tabs.events.createHangout" : "tabs.events.friendPlanTitle",
          )}
          audienceLabel={t(
            isHangout ? "tabs.events.joinApprovalHint" : "tabs.events.friendPlanHint",
          )}
          dateLabel={previewDate}
          baseStartDate={startsAt}
          description={description}
          locationLabel={previewLocation}
          onApplyDraft={applyLocalDraft}
          onTitleChange={(value) => {
            setTitle(value);
            setFieldErrors((current) => ({ ...current, title: undefined }));
          }}
          showDraftHelper={!isEditing}
          title={title}
          titleError={fieldErrors.title}
          titleErrorTestID="community-event-title-error"
          titleLabel={t(isHangout ? "tabs.events.hangoutName" : "tabs.events.eventName")}
          titleTestID="community-event-title"
        />
        {renderEssentials()}
        <View
          style={[
            styles.inviteLinkCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
          testID="community-event-audience"
          onLayout={({ nativeEvent }) => {
            audienceY.current = nativeEvent.layout.y;
          }}
        >
          <View style={styles.inviteLinkRow}>
            <Feather
              name={isHangout ? "users" : "lock"}
              size={17}
              color={colors.primary}
            />
            <View style={styles.inviteLinkCopy}>
              <Text style={[styles.inviteLinkTitle, { color: colors.text }]}>
                {t(isHangout ? "tabs.events.createHangout" : "tabs.events.friendPlanTitle")}
              </Text>
              <Text style={[styles.helper, { color: colors.mutedForeground }]}>
                {inviteeUids.length > 0
                  ? `${t("tabs.events.inviteMatches")} · ${inviteeUids.length}`
                  : t(isHangout ? "tabs.events.joinApprovalHint" : "tabs.events.friendPlanHint")}
              </Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: showInviteePicker }}
            testID="toggle-event-invitees"
            onPress={() => setShowInviteePicker(true)}
            style={[
              styles.inviteeToggle,
              { borderColor: colors.border, backgroundColor: colors.background },
            ]}
          >
            <Text style={[styles.inviteeToggleText, { color: colors.primary }]}>
              {inviteeUids.length > 0
                ? `${t("tabs.events.inviteMatches")} · ${inviteeUids.length}`
                : t("tabs.events.inviteMatches")}
            </Text>
            <Feather name="chevron-right" size={16} color={colors.primary} />
          </Pressable>
          {fieldErrors.audience ? (
            <Text
              accessibilityRole="alert"
              testID="community-event-audience-error"
              style={[styles.fieldError, { color: colors.destructive }]}
            >
              {fieldErrors.audience}
            </Text>
          ) : null}
          {!isHangout ? (
            <>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: inviteLinkEnabled }}
                onPress={() => {
                  setInviteLinkEnabled((current) => !current);
                  setFieldErrors((current) => ({ ...current, audience: undefined }));
                }}
                style={styles.inviteLinkRow}
              >
                <View style={styles.inviteLinkCopy}>
                  <Text style={[styles.inviteLinkTitle, { color: colors.text }]}>
                    {t("tabs.events.inviteLinkTitle")}
                  </Text>
                </View>
                <Feather
                  name={inviteLinkEnabled ? "check-square" : "square"}
                  size={20}
                  color={inviteLinkEnabled ? colors.primary : colors.mutedForeground}
                />
              </Pressable>
              {inviteLinkEnabled ? (
                <View style={styles.passcodeSection}>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: requireInvitePasscode }}
                  onPress={() => {
                    setRequireInvitePasscode((current) => !current);
                    setFieldErrors((current) => ({ ...current, passcode: undefined }));
                  }}
                  style={styles.inviteLinkRow}
                >
                  <Text style={[styles.matchName, { color: colors.text }]}>
                    {t("tabs.events.passcodeToggle")}
                  </Text>
                  <Feather
                    name={requireInvitePasscode ? "check-square" : "square"}
                    size={20}
                    color={requireInvitePasscode ? colors.primary : colors.mutedForeground}
                  />
                </Pressable>
                {requireInvitePasscode ? (
                  <TextInput
                    accessibilityLabel={t("tabs.events.passcodeToggle")}
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={64}
                    onChangeText={(value) => {
                      setInvitePasscode(value);
                      setFieldErrors((current) => ({ ...current, passcode: undefined }));
                    }}
                    placeholder={
                      isEditing && initial?.invitePasscodeRequired
                        ? t("tabs.events.passcodeKeepPlaceholder")
                        : t("tabs.events.passcodePlaceholder")
                    }
                    placeholderTextColor={colors.mutedForeground}
                    secureTextEntry
                    style={[
                      styles.input,
                      {
                        minHeight: 44,
                        color: colors.text,
                        borderColor: colors.border,
                        backgroundColor: colors.background,
                      },
                    ]}
                    value={invitePasscode}
                  />
                ) : null}
              {fieldErrors.passcode ? (
                <Text
                  accessibilityRole="alert"
                  testID="community-event-passcode-error"
                  style={[styles.fieldError, { color: colors.destructive }]}
                >
                  {fieldErrors.passcode}
                </Text>
              ) : null}
                </View>
              ) : null}
            </>
          ) : null}
        </View>
        <InvitePeopleSheet
          visible={showInviteePicker}
          title={t("tabs.events.inviteMatches")}
          people={invitePeople}
          selectedIds={inviteeUids}
          onChangeSelectedIds={(ids) => {
            setFieldErrors((current) => ({ ...current, audience: undefined }));
            setInviteeUids(ids);
          }}
          onClose={() => setShowInviteePicker(false)}
          emptyLabel={t("tabs.events.noMatches")}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: showOptionalDetails }}
          testID="toggle-event-optional-details"
          onPress={() => setShowOptionalDetails((current) => !current)}
          style={[
            styles.optionalDetailsToggle,
            { borderColor: colors.border, backgroundColor: colors.card },
          ]}
        >
          <View style={styles.optionalDetailsLabel}>
            <Feather
              name={showOptionalDetails ? "minus-circle" : "plus-circle"}
              size={16}
              color={colors.primary}
            />
            <Text style={[styles.optionalDetailsText, { color: colors.text }]}>
              {t(
                showOptionalDetails
                  ? "tabs.events.localDraftShowLess"
                  : "tabs.events.localDraftShowMore",
              )}
            </Text>
          </View>
          <Feather
            name={showOptionalDetails ? "chevron-up" : "chevron-down"}
            size={16}
            color={colors.mutedForeground}
          />
        </Pressable>
        {showOptionalDetails ? (
          <View style={{ gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={[styles.label, { color: colors.text, marginBottom: 0 }]}>
              {t("tabs.events.planPhotos")}
            </Text>
            <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>
              {photoUploads.photos.length}/10 · {t("tabs.events.photosExpireHint")}
            </Text>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {photoUploads.photos.map((photo, index) => (
              <View key={photo.id} style={{ position: "relative" }}>
                <Image
                  source={{ uri: photo.localUri }}
                  style={{ width: 92, height: 92, borderRadius: 14, backgroundColor: colors.card }}
                  resizeMode="cover"
                  accessibilityLabel={t("tabs.events.planPhotos")}
                />
                <EventPhotoUploadStatus
                  photo={photo}
                  testID={`event-photo-${index}`}
                  onRetry={() => photoUploads.retryPhoto(photo.id)}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("tabs.events.removePhoto")}
                  testID={`button-remove-event-photo-${index}`}
                  onPress={() => removePhoto(photo.id)}
                  style={{
                    position: "absolute",
                    top: 5,
                    right: 5,
                    width: 28,
                    height: 28,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 14,
                    backgroundColor: colors.background,
                  }}
                >
                  <Feather name="x" size={16} color={colors.text} />
                </Pressable>
              </View>
            ))}
            {photoUploads.photos.length < 10 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t(isHangout ? "tabs.events.addHangoutPhoto" : "tabs.events.addPlanPhotos")}
                testID={isHangout ? "button-add-hangout-cover" : "button-add-plan-photos"}
                disabled={isPickingPhotos}
                onPress={() => void pickImages()}
                style={({ pressed }) => ({
                  width: 92,
                  height: 92,
                  borderWidth: 1,
                  borderStyle: "dashed",
                  borderRadius: 14,
                  borderColor: colors.border,
                  backgroundColor: colors.card,
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  opacity: pressed || isPickingPhotos ? 0.7 : 1,
                })}
              >
                {isPickingPhotos ? (
                  <ActivityIndicator color={colors.primary} />
                ) : (
                  <>
                    <Feather name="plus" size={20} color={colors.primary} />
                    <Text style={{ color: colors.primary, fontFamily: "Inter_600SemiBold", fontSize: 11 }}>
                      {t("tabs.events.addPhotos")}
                    </Text>
                  </>
                )}
              </Pressable>
            ) : null}
          </View>
          </View>
        ) : null}
        {showOptionalDetails && isHangout && explorerStatus.data?.isVerifiedExplorer ? (
          <View
            style={[
              styles.inviteLinkCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
            testID="explorer-only-plan-toggle"
          >
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: verifiedExplorersOnly }}
              onPress={() => setVerifiedExplorersOnly((current) => !current)}
              style={styles.inviteLinkRow}
            >
              <View style={styles.inviteLinkCopy}>
                <Text style={[styles.inviteLinkTitle, { color: colors.text }]}>
                  {t(planMode ? "verifiedExplorer.hangoutOnly" : "verifiedExplorer.eventOnly")}
                </Text>
                <Text style={[styles.helper, { color: colors.mutedForeground }]}>
                  {t(planMode ? "verifiedExplorer.hangoutOnlyHint" : "verifiedExplorer.eventOnlyHint")}
                </Text>
              </View>
              <Feather
                name={verifiedExplorersOnly ? "check-square" : "square"}
                size={21}
                color={verifiedExplorersOnly ? colors.primary : colors.mutedForeground}
              />
            </Pressable>
          </View>
        ) : null}

        {!planMode ? (
          <>
        <Text style={[styles.label, { color: colors.text }]}>
          {t("tabs.events.eventPhotoOptional")}
        </Text>
        {imageUrl ? (
          <View style={{ gap: 8 }}>
            <Image
              source={{ uri: imageUrl }}
              style={{ width: "100%", height: 180, borderRadius: 14 }}
              resizeMode="cover"
              accessibilityLabel={t("tabs.events.eventPhotoOptional")}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("tabs.events.removeEventPhoto")}
              onPress={() => setImageUrl("")}
              style={{ alignSelf: "flex-start", paddingVertical: 6, paddingHorizontal: 2 }}
            >
              <Text style={{ color: colors.destructive, fontFamily: "Inter_600SemiBold" }}>
                {t("tabs.events.removeEventPhoto")}
              </Text>
            </Pressable>
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("tabs.events.addEventPhoto")}
            disabled={isPickingPhotos}
            onPress={() => void pickImages()}
            style={({ pressed }) => [
              {
                minHeight: 76,
                borderWidth: 1,
                borderStyle: "dashed",
                borderRadius: 14,
                borderColor: colors.border,
                backgroundColor: colors.card,
                alignItems: "center",
                justifyContent: "center",
                flexDirection: "row",
                gap: 9,
                opacity: pressed || isPickingPhotos ? 0.7 : 1,
              },
            ]}
          >
            {isPickingPhotos ? (
              <ActivityIndicator color={colors.primary} />
            ) : (
              <>
                <Feather name="image" size={18} color={colors.primary} />
                <Text style={{ color: colors.primary, fontFamily: "Inter_600SemiBold" }}>
                  {t("tabs.events.addEventPhoto")}
                </Text>
              </>
            )}
          </Pressable>
        )}
        <Text style={[styles.label, { color: colors.text }]}>
          {t("tabs.events.contactPhoneOptional")}
        </Text>
        <TextInput
          value={contactPhone}
          onChangeText={setContactPhone}
          placeholder="+1 555 123 4567"
          placeholderTextColor={colors.mutedForeground}
          keyboardType="phone-pad"
          maxLength={40}
          style={[styles.input, { color: colors.text, backgroundColor: colors.card, borderColor: colors.border }]}
        />
        <Text style={[styles.label, { color: colors.text }]}>
          {t("tabs.events.contactEmailOptional")}
        </Text>
        <TextInput
          value={publicEmail}
          onChangeText={setPublicEmail}
          placeholder="hello@example.com"
          placeholderTextColor={colors.mutedForeground}
          keyboardType="email-address"
          autoCapitalize="none"
          maxLength={254}
          style={[styles.input, { color: colors.text, backgroundColor: colors.card, borderColor: colors.border }]}
        />
          </>
        ) : null}
        {showOptionalDetails ? (
          <>
            <Text style={[styles.label, { color: colors.text }]}>
              {t(isHangout ? "tabs.events.hangoutDescription" : "tabs.events.details")}
            </Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder={t(isHangout ? "tabs.events.hangoutDescription" : "tabs.events.details")}
              placeholderTextColor={colors.mutedForeground}
              multiline
              maxLength={2000}
              style={[
                styles.input,
                styles.multiline,
                { color: colors.text, backgroundColor: colors.card, borderColor: colors.border },
              ]}
            />
            <EventWelcomeNoteEditor
              value={welcomeNote}
              onChangeText={setWelcomeNote}
              style={welcomeNoteStyle}
              onStyleChange={setWelcomeNoteStyle}
              colors={colors}
              testIDPrefix="community-event-welcome-note"
            />
          </>
        ) : null}
        {showOptionalDetails && !isHangout ? (
          <View style={{ gap: 10 }}>
            <Text style={[styles.label, { color: colors.text }]}>
              {t("tabs.events.repeatPlan")}
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {([
                [null, "tabs.events.repeatNever"],
                ["daily", "tabs.events.repeatDaily"],
                ["weekly", "tabs.events.repeatWeekly"],
                ["monthly", "tabs.events.repeatMonthly"],
              ] as const).map(([frequency, label]) => {
                const selected = repeatFrequency === frequency;
                return (
                  <Pressable
                    key={frequency ?? "never"}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    testID={`repeat-plan-${frequency ?? "never"}`}
                    onPress={() => setRepeatFrequency(frequency)}
                    style={{
                      minHeight: 38,
                      paddingHorizontal: 13,
                      alignItems: "center",
                      justifyContent: "center",
                      borderRadius: 19,
                      borderWidth: 1,
                      borderColor: selected ? colors.primary : colors.border,
                      backgroundColor: selected ? colors.primarySoft : colors.card,
                    }}
                  >
                    <Text style={{
                      color: selected ? colors.primary : colors.mutedForeground,
                      fontFamily: "Inter_600SemiBold",
                      fontSize: 13,
                    }}>
                      {t(label)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {repeatFrequency ? (
              <>
                <Text style={[styles.helper, { color: colors.mutedForeground }]}>
                  {recurrenceEndDateValue
                    ? t("tabs.events.repeatsThroughDate", {
                        date: formatDateOnly(recurrenceEndDateValue, lang),
                      })
                    : t("tabs.events.repeatUntilDeleted")}
                </Text>
                <Text style={[styles.helper, { color: colors.mutedForeground }]}>
                  {t("tabs.events.recurrenceEndDateTimeZoneHint", {
                    timeZone: recurrenceTimeZone,
                  })}
                </Text>
                {recurrenceEndDate ? (
                  <>
                    <DateTimePicker
                      label={t("tabs.events.recurrenceEndDate")}
                      mode="date"
                      value={recurrenceEndDate}
                      onChange={setRecurrenceEndDate}
                      optional
                      primaryColor={colors.primary}
                      labelColor={colors.mutedForeground}
                      rowBg={colors.card}
                      valueColor={colors.text}
                      chevronColor={colors.mutedForeground}
                      isDark={isDark}
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t("tabs.events.clearRecurrenceEndDate")}
                      testID="clear-plan-end-date"
                      onPress={() => setRecurrenceEndDate(null)}
                      style={{
                        alignSelf: "flex-start",
                        minHeight: 36,
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 6,
                        paddingHorizontal: 6,
                      }}
                    >
                      <Feather name="x-circle" size={15} color={colors.mutedForeground} />
                      <Text style={[styles.helper, { color: colors.mutedForeground }]}>
                        {t("tabs.events.clearRecurrenceEndDate")}
                      </Text>
                    </Pressable>
                  </>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("tabs.events.addRecurrenceEndDate")}
                    testID="set-plan-end-date"
                    onPress={() =>
                      setRecurrenceEndDate(recurrenceStartDatePickerValue)
                    }
                    style={{
                      alignSelf: "flex-start",
                      minHeight: 38,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 7,
                      paddingHorizontal: 12,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: 19,
                      backgroundColor: colors.card,
                    }}
                  >
                    <Feather name="calendar" size={15} color={colors.primary} />
                    <Text style={{
                      color: colors.primary,
                      fontFamily: "Inter_600SemiBold",
                      fontSize: 13,
                    }}>
                      {t("tabs.events.addRecurrenceEndDate")}
                    </Text>
                  </Pressable>
                )}
                {recurrenceEndDateValue &&
                recurrenceEndDateValue < recurrenceStartDate ? (
                  <Text
                    accessibilityRole="alert"
                    style={[styles.helper, { color: colors.destructive }]}
                  >
                    {t("tabs.events.recurrenceEndDateBeforeStart")}
                  </Text>
                ) : null}
                <Text
                  testID="repeat-plan-next-occurrence"
                  style={[styles.helper, { color: colors.primary }]}
                >
                  {t("tabs.events.nextOccurrence", {
                    date: formatRecurringPlanDate(startsAt, lang, recurrenceTimeZone),
                  })}
                </Text>
              </>
            ) : null}
          </View>
        ) : null}

      </KeyboardAwareScrollViewCompat>
      <View
        style={[
          styles.stickyFooter,
          {
            paddingBottom: Math.max(insets.bottom, 10),
            backgroundColor: colors.background,
            borderTopColor: colors.border,
          },
        ]}
      >
        {formError ? (
          <Text accessibilityRole="alert" style={[styles.error, { color: colors.destructive }]}>
            {formError}
          </Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          testID="community-event-submit"
          disabled={
            isPending ||
            photoUploads.hasPendingUploads ||
            photoUploads.hasFailedUploads ||
            creationLimitReached
          }
          onPress={submit}
          style={[
            styles.submit,
            {
              backgroundColor: colors.primary,
              opacity:
                isPending ||
                photoUploads.hasPendingUploads ||
                photoUploads.hasFailedUploads ||
                creationLimitReached
                  ? 0.7
                  : 1,
            },
          ]}
        >
          {isPending ? (
            <ActivityIndicator color={colors.primaryForeground} />
          ) : (
            <Text style={[styles.submitText, { color: colors.primaryForeground }]}>
              {isEditing
                ? t("tabs.events.saveChanges")
                : planMode
                  ? t(isHangout ? "tabs.events.createHangout" : "plans.make")
                  : t("tabs.events.submit")}
            </Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  stickyFooter: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    paddingHorizontal: 16,
    gap: 7,
  },
  quotaCard: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 18,
    gap: 8,
  },
  quotaText: { fontSize: 13, lineHeight: 18 },
  quotaUpgrade: { fontSize: 14, fontWeight: "700" },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  back: { width: 40, height: 40, justifyContent: "center" },
  headerTitle: { fontSize: 18, fontWeight: "700" },
  scroll: { flex: 1 },
  form: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 18, gap: 12 },
  essentialsCard: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 12,
    gap: 8,
  },
  recentPlaces: { gap: 6, paddingBottom: 2 },
  recentPlacesHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  recentPlacesTitle: { fontSize: 11, fontWeight: "600" },
  recentPlacesClear: { fontSize: 11, fontWeight: "700" },
  recentPlacesChips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  recentPlaceChip: {
    maxWidth: "100%",
    minHeight: 32,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 9,
  },
  recentPlaceText: { maxWidth: 190, fontSize: 11, fontWeight: "600" },
  recentPlacesPrivacy: { fontSize: 10, lineHeight: 14 },
  fieldError: { fontSize: 12, lineHeight: 16 },
  essentialInput: { minHeight: 44, borderRadius: 12, paddingVertical: 9 },
  essentialHint: { paddingVertical: 0 },
  inviteeToggle: {
    minHeight: 38,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 11,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  inviteeToggleText: { fontSize: 12, fontWeight: "600" },
  activityKindChoices: { flexDirection: "row", gap: 9 },
  activityKindChoice: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  activityKindLabel: { flexShrink: 1, fontSize: 12, fontWeight: "700" },
  optionalDetailsToggle: {
    minHeight: 44,
    borderWidth: 1,
    borderStyle: "dashed",
    borderRadius: 14,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  optionalDetailsLabel: { flexDirection: "row", alignItems: "center", gap: 8 },
  optionalDetailsText: { fontSize: 13, fontWeight: "600" },
  label: { fontSize: 14, fontWeight: "700", marginTop: 6 },
  input: { minHeight: 50, borderWidth: 1, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 13, fontSize: 15 },
  multiline: { minHeight: 104, textAlignVertical: "top", borderTopLeftRadius: 22, borderBottomRightRadius: 22 },
  selectedLocation: { flexDirection: "row", alignItems: "center", gap: 6, paddingTop: 2 },
  selectedLocationText: { fontSize: 12, fontWeight: "600", flex: 1 },
  adjustPinButton: {
    minHeight: 32,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 8,
  },
  adjustPinText: { fontSize: 11, fontWeight: "700" },
  locationResults: { borderWidth: 1, borderTopLeftRadius: 24, borderBottomRightRadius: 20, overflow: "hidden" },
  searchStatus: { flexDirection: "row", alignItems: "center", gap: 8, padding: 12 },
  searchError: { gap: 8, padding: 12 },
  searchRetry: { alignSelf: "flex-start", borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 7 },
  searchRetryText: { fontSize: 13, fontWeight: "600" },
  locationResult: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  locationResultCopy: { flex: 1 },
  locationResultName: { fontSize: 14, fontWeight: "600" },
  locationResultLabel: { fontSize: 12, lineHeight: 17, marginTop: 2 },
  attribution: { fontSize: 10, paddingHorizontal: 12, paddingVertical: 8 },
  visibilityRow: { gap: 10 },
  visibilityOption: { borderWidth: 1, borderTopLeftRadius: 24, borderBottomRightRadius: 18, padding: 15 },
  visibilityTitle: { fontSize: 14, fontWeight: "700" },
  visibilityText: { fontSize: 12, lineHeight: 17, marginTop: 4 },
  inviteLinkCard: { borderWidth: 1, borderTopLeftRadius: 26, borderBottomRightRadius: 20, padding: 15, gap: 14, marginTop: 4 },
  inviteLinkRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  inviteLinkCopy: { flex: 1, gap: 4 },
  inviteLinkTitle: { fontSize: 14, fontWeight: "700" },
  passcodeSection: { gap: 10, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#D8E0DA" },
  helper: { fontSize: 13, lineHeight: 19, paddingVertical: 8 },
  matchRow: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 8,
  },
  matchName: { fontSize: 14, fontWeight: "500" },
  error: { fontSize: 13, fontWeight: "600", marginTop: 6 },
  submit: { minHeight: 52, borderTopLeftRadius: 28, borderBottomRightRadius: 28, alignItems: "center", justifyContent: "center", marginTop: 12 },
  submitText: { fontSize: 15, fontWeight: "700" },
});

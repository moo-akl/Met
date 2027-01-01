import { Feather } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Image } from "expo-image";
import {
  DatingGender,
  DatingProfileInput,
  DatingProfilePhoto,
  DatingProfileState,
} from "@workspace/api-client-react";
import Svg, { Circle, Path } from "react-native-svg";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { datingSetupLightPalette } from "@/constants/datingSetupTheme";
import { useColors } from "@/hooks/useColors";
import { useTheme } from "@/contexts/ThemeContext";
import { useT } from "@/lib/i18n";
import type { Profile } from "@/lib/types";

type PromptId =
  | "lookingFor"
  | "aboutMe"
  | "perfectDay"
  | "smallJoy"
  | "greenFlag"
  | "askMeAbout";

type Props = {
  initialProfile: DatingProfileState | undefined;
  photos: DatingProfilePhoto[];
  photoLimit: number | null;
  isSubmitting: boolean;
  isPhotoBusy: boolean;
  onSubmit: (input: DatingProfileInput) => Promise<void>;
  onAddPhoto: () => Promise<void>;
  onRemovePhoto: (photoId: string) => Promise<void>;
  onCancel?: () => void;
  profileInfo?: Pick<Profile, "bio" | "interests"> | null;
  onEditProfile?: () => void;
  preferencesOnly?: boolean;
  profileEditing?: boolean;
};

const GENDERS: DatingGender[] = ["woman", "man", "nonbinary"];
const PROMPT_IDS: PromptId[] = [
  "lookingFor",
  "aboutMe",
  "perfectDay",
  "smallJoy",
  "greenFlag",
  "askMeAbout",
];
const MIN_AGE = 18;
const MAX_AGE = 100;
const MAX_DISTANCE_OPTIONS_KM = [10, 25, 50, 100] as const;

function fromBirthDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function dateForInput(date: Date): string {
  return new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 12),
  ).toISOString();
}

export default function DatingProfileSetup({
  initialProfile,
  photos,
  photoLimit,
  isSubmitting,
  isPhotoBusy,
  onSubmit,
  onAddPhoto,
  onRemovePhoto,
  onCancel,
  profileInfo,
  onEditProfile,
  preferencesOnly = false,
  profileEditing = false,
}: Props) {
  const appColors = useColors();
  const { isDark } = useTheme();
  const colors = isDark
    ? appColors
    : { ...appColors, ...datingSetupLightPalette };
  const setupAccent = isDark ? colors.secondary : datingSetupLightPalette.accent;
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(preferencesOnly ? 1 : 0);
  const [birthDate, setBirthDate] = useState<Date | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [gender, setGender] = useState<DatingGender | null>(null);
  const [interestedIn, setInterestedIn] = useState<DatingGender[]>([]);
  const [minAge, setMinAge] = useState(18);
  const [maxAge, setMaxAge] = useState(35);
  const [maxDistanceKm, setMaxDistanceKm] = useState(50);
  const [confirmAdult, setConfirmAdult] = useState(false);
  const [prompts, setPrompts] = useState<Partial<Record<PromptId, string>>>({});
  const [expandedPrompts, setExpandedPrompts] = useState<PromptId[]>([]);
  const [notice, setNotice] = useState("");
  const entrance = useRef(new Animated.Value(1)).current;
  const artworkMotion = useRef(new Animated.Value(0)).current;
  const lastHydratedProfile = useRef<string | null>(null);
  const profileSnapshot = JSON.stringify({
    birthDate: initialProfile?.birthDate ?? null,
    gender: initialProfile?.gender ?? null,
    interestedIn: initialProfile?.interestedIn ?? [],
    minAge: initialProfile?.minAge ?? null,
    maxAge: initialProfile?.maxAge ?? null,
    maxDistanceKm: initialProfile?.maxDistanceKm ?? null,
    hasProfile: initialProfile?.hasProfile ?? false,
    prompts: initialProfile?.prompts ?? [],
  });

  useEffect(() => {
    if (!initialProfile || lastHydratedProfile.current === profileSnapshot) {
      return;
    }
    lastHydratedProfile.current = profileSnapshot;
    setBirthDate(fromBirthDate(initialProfile?.birthDate));
    setGender(initialProfile?.gender ?? null);
    setInterestedIn(
      (initialProfile?.interestedIn ?? []).filter((value) =>
        GENDERS.includes(value),
      ),
    );
    setMinAge(initialProfile?.minAge ?? 18);
    setMaxAge(initialProfile?.maxAge ?? 35);
    setMaxDistanceKm(initialProfile?.maxDistanceKm ?? 50);
    setConfirmAdult(!!initialProfile?.hasProfile);
    const initialPrompts: Partial<Record<PromptId, string>> = {};
    initialProfile?.prompts?.forEach(({ questionId, answer }) => {
      if (PROMPT_IDS.includes(questionId as PromptId)) {
        initialPrompts[questionId as PromptId] = answer;
      }
    });
    setPrompts(initialPrompts);
    setExpandedPrompts(
      PROMPT_IDS.filter((id) => !!initialPrompts[id]?.trim()),
    );
  }, [initialProfile, profileSnapshot]);

  useEffect(() => {
    const motion = Animated.loop(
      Animated.sequence([
        Animated.timing(artworkMotion, {
          toValue: 1,
          duration: 3600,
          useNativeDriver: true,
        }),
        Animated.timing(artworkMotion, {
          toValue: 0,
          duration: 3600,
          useNativeDriver: true,
        }),
      ]),
    );
    motion.start();
    return () => motion.stop();
  }, [artworkMotion]);

  const activePromptCount = useMemo(
    () => Object.values(prompts).filter((answer) => !!answer?.trim()).length,
    [prompts],
  );

  const tr = (key: string, fallback: string, options?: Record<string, unknown>) => {
    const translated = t(key, options as never);
    return translated === key ? fallback : translated;
  };

  const moveTo = (nextStep: number) => {
    setNotice("");
    Animated.sequence([
      Animated.timing(entrance, {
        toValue: 0.72,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(entrance, {
        toValue: 1,
        duration: 190,
        useNativeDriver: true,
      }),
    ]).start();
    setStep(nextStep);
  };

  const toggleInterest = (value: DatingGender) => {
    setInterestedIn((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value],
    );
  };

  const validateCurrent = () => {
    if (step === 0) {
      if (!birthDate || !gender || !GENDERS.includes(gender)) {
        setNotice(tr("dating.setupBody", "Add your birthday and choose how you identify."));
        return false;
      }
      if (!initialProfile?.hasProfile && !confirmAdult) {
        setNotice(tr("dating.wizardAdultRequired", "Please confirm that you are at least 18."));
        return false;
      }
    }
    if (step === 1 && interestedIn.length === 0) {
      setNotice(tr("dating.wizardPreferences", "Choose at least one gender you would like to meet."));
      return false;
    }
    if (step === 2 && interestedIn.length === 0) {
      setNotice(tr("dating.wizardPreferences", "Choose at least one gender you would like to meet."));
      return false;
    }
    return true;
  };

  const finish = async () => {
    if (
      !birthDate ||
      !gender ||
      (!preferencesOnly && !GENDERS.includes(gender)) ||
      interestedIn.length === 0 ||
      (!initialProfile?.hasProfile && !confirmAdult)
    ) {
      setNotice(
        !confirmAdult && !initialProfile?.hasProfile
          ? tr("dating.wizardAdultRequired", "Please confirm that you are at least 18.")
          : tr("dating.wizardPreferences", "Complete your details and choose at least one gender."),
      );
      return;
    }
    if (minAge > maxAge) {
      setNotice(tr("dating.ageRangeError", "Choose an age range that starts at or below its end."));
      moveTo(1);
      return;
    }
    const promptAnswers = PROMPT_IDS
      .map((questionId) => ({ questionId, answer: prompts[questionId]?.trim() ?? "" }))
      .filter((prompt) => prompt.answer.length > 0)
      .slice(0, 3);
    const input: DatingProfileInput = {
      birthDate: dateForInput(birthDate),
      gender,
      interestedIn,
      minAge,
      maxAge,
      maxDistanceKm,
      confirmAdult: initialProfile?.hasProfile ? true : confirmAdult,
      prompts: promptAnswers,
    };
    try {
      setNotice("");
      await onSubmit(input);
    } catch {
      setNotice(tr("common.tryAgain", "Something went wrong. Please try again."));
    }
  };

  const label = (key: string, fallback: string) => tr(key, fallback);
  const fieldLabelStyle = [styles.fieldLabel, { color: colors.foreground }];
  const promptTitle = (id: PromptId) =>
    label(`dating.prompts.${id}`, {
      lookingFor: "I’m hoping to meet someone who…",
      aboutMe: "A little about me",
      perfectDay: "My perfect day",
      smallJoy: "A small thing that makes me happy",
      greenFlag: "A green flag I look for",
      askMeAbout: "Ask me about",
    }[id]);
  const distanceOptions = MAX_DISTANCE_OPTIONS_KM.includes(
    maxDistanceKm as (typeof MAX_DISTANCE_OPTIONS_KM)[number],
  )
    ? MAX_DISTANCE_OPTIONS_KM
    : [maxDistanceKm, ...MAX_DISTANCE_OPTIONS_KM];

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View pointerEvents="none" style={styles.atmosphere}>
        <View style={[styles.orb, styles.orbOne, { backgroundColor: colors.primarySoft }]} />
        <View style={[styles.orb, styles.orbTwo, { backgroundColor: colors.brandPanel }]} />
      </View>

      <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 12) + 8 }]}>
        <Text style={[styles.wordmark, { color: colors.foreground }]}>met</Text>
        <View style={styles.topBarActions}>
          <Text style={[styles.topTitle, { color: colors.mutedForeground }]} numberOfLines={1}>
            {profileEditing
              ? label("dating.profileAndPreferences", "Dating profile & preferences")
              : preferencesOnly
                ? label("dating.preferences", "Preferences")
                : label("dating.wizardTitle", "Make your introduction")}
          </Text>
          {onCancel ? (
            <Pressable
              onPress={onCancel}
              accessibilityRole="button"
              accessibilityLabel={label("common.cancel", "Cancel")}
              testID="dating-setup-cancel"
              style={styles.cancelButton}
            >
              <Feather name="x" size={20} color={colors.foreground} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {!preferencesOnly ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.artwork,
            {
              transform: [
                {
                  translateY: artworkMotion.interpolate({
                    inputRange: [0, 1],
                    outputRange: [4, -8],
                  }),
                },
                {
                  rotate: artworkMotion.interpolate({
                    inputRange: [0, 1],
                    outputRange: ["-3deg", "2deg"],
                  }),
                },
              ],
            },
          ]}
        >
          <Svg width="100%" height="100%" viewBox="0 0 300 220">
            <Circle cx="182" cy="104" r="92" fill={colors.primarySoft} opacity={0.65} />
            <Circle cx="234" cy="67" r="41" fill={colors.secondary} opacity={0.72} />
            <Circle cx="103" cy="142" r="57" fill={colors.brandPanel} opacity={0.76} />
            <Circle cx="166" cy="77" r="21" fill={colors.primary} opacity={0.23} />
            <Path
              d="M92 185c8-24 29-36 52-36s44 12 52 36"
              fill="none"
              stroke={colors.primary}
              strokeWidth="7"
              strokeLinecap="round"
              opacity={0.28}
            />
            <Path
              d="M150 116c-8-8-22-19-22-31a14 14 0 0 1 25-9l4 5 4-5a14 14 0 0 1 25 9c0 12-14 23-22 31l-7 7z"
              fill={colors.primary}
              opacity={0.22}
            />
          </Svg>
        </Animated.View>
      ) : null}

      <KeyboardAwareScrollViewCompat
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 20) + 20 },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator={false}
      >
        {!preferencesOnly ? <View style={styles.progressHeader}>
          <View style={styles.progressTopline}>
            <Text style={[styles.stepOverline, { color: colors.mutedForeground }]}>
              {tr("dating.wizardStep", `STEP ${step + 1} OF 3`, { current: step + 1, total: 3 })}
            </Text>
            <Text style={[styles.stepCount, { color: colors.primary }]}>
              0{step + 1} <Text style={{ color: colors.mutedForeground }}>/ 03</Text>
            </Text>
          </View>
          <View
            style={[styles.progressTrack, { backgroundColor: colors.border }]}
            accessibilityRole="progressbar"
            accessibilityLabel={tr("dating.wizardStep", `Step ${step + 1} of 3`, { current: step + 1, total: 3 })}
            accessibilityValue={{ min: 1, max: 3, now: step + 1 }}
          >
            <View
              style={[
                styles.progressFill,
                {
                  width: `${((step + 1) / 3) * 100}%`,
                  backgroundColor: setupAccent,
                },
              ]}
            />
          </View>
        </View> : null}

        <Animated.View style={{ opacity: entrance, transform: [{ translateY: entrance.interpolate({ inputRange: [0.72, 1], outputRange: [8, 0] }) }] }}>
          {step === 0 ? (
            <View>
              <Text style={[styles.eyebrow, { color: setupAccent }]}>
                {label("dating.wizardStep1Eyebrow", "01 — THE INTRODUCTION")}
              </Text>
               <Text style={[styles.heading, { color: colors.foreground }]}>{label("dating.wizardStep1Heading", "Start with the real you.")}</Text>
              <Text style={[styles.subheading, { color: colors.mutedForeground }]}>
                 {label("dating.wizardStep1Subheading", "Dating is opt-in, for adults, and built around thoughtful introductions nearby.")}
              </Text>

              <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={fieldLabelStyle}>{label("dating.birthday", "Birthday")}</Text>
                <Pressable
                  onPress={() => setShowDatePicker(true)}
                  accessibilityRole="button"
                  accessibilityLabel={birthDate ? birthDate.toLocaleDateString() : label("dating.chooseBirthday", "Choose your birthday")}
                  testID="dating-setup-birthday"
                  style={[styles.dateButton, { borderColor: colors.border, backgroundColor: colors.input }]}
                >
                  <Feather name="calendar" size={18} color={colors.primary} />
                  <Text style={[styles.dateText, { color: birthDate ? colors.foreground : colors.mutedForeground }]}>
                    {birthDate ? birthDate.toLocaleDateString() : label("dating.chooseBirthday", "Choose your birthday")}
                  </Text>
                  <Feather name="chevron-right" size={18} color={colors.mutedForeground} />
                </Pressable>
                {showDatePicker ? (
                  <DateTimePicker
                    value={birthDate ?? new Date(new Date().getFullYear() - 18, 0, 1)}
                    mode="date"
                    maximumDate={new Date(new Date().getFullYear() - 18, new Date().getMonth(), new Date().getDate())}
                    minimumDate={new Date(1900, 0, 1)}
                    display={Platform.OS === "ios" ? "spinner" : "default"}
                    onChange={(event, selected) => {
                      if (Platform.OS !== "ios") setShowDatePicker(false);
                      if (event.type !== "dismissed" && selected) setBirthDate(selected);
                    }}
                  />
                ) : null}

                <Text style={[fieldLabelStyle, styles.spacedLabel]}>{label("dating.yourGender", "Your gender")}</Text>
                <View style={styles.chips}>
                  {GENDERS.map((value) => (
                    <ChoiceChip
                      key={value}
                      colors={colors}
                      selected={gender === value}
                      label={label(`dating.gender.${value}`, { woman: "Woman", man: "Man", nonbinary: "Non-binary", another: "Another gender" }[value])}
                      onPress={() => setGender(value)}
                      testID={`dating-gender-${value}`}
                    />
                  ))}
                </View>
              </View>

              <View style={[styles.photoPanel, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.photoHeadingRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: colors.foreground }]}>{label("dating.wizardPhotos", "Your photos")}</Text>
                    <Text style={[styles.photoHint, { color: colors.mutedForeground }]}>{label("dating.wizardPhotoHint", "A clear photo makes a warm first hello.")}</Text>
                  </View>
                  <Text style={[styles.photoCount, { color: colors.mutedForeground }]}>
                    {photos.length}{photoLimit !== null ? ` / ${photoLimit}` : ""}
                  </Text>
                </View>
                <View style={styles.photoGrid}>
                  {photos.map((photo) => (
                    <View key={photo.id} style={[styles.photoTile, { backgroundColor: colors.secondary }]}>
                      <Image source={{ uri: photo.photoUrl }} style={styles.photoImage} contentFit="cover" accessibilityLabel={label("dating.wizardPhotos", "Profile photo")} />
                      <Pressable
                        onPress={() => void onRemovePhoto(photo.id)}
                        disabled={isPhotoBusy}
                        accessibilityRole="button"
                        accessibilityLabel={label("dating.wizardPhotoRemove", "Remove photo")}
                        testID={`dating-photo-remove-${photo.id}`}
                        style={[styles.removePhoto, { backgroundColor: colors.card, opacity: isPhotoBusy ? 0.55 : 1 }]}
                      >
                        <Feather name="x" size={14} color={colors.foreground} />
                      </Pressable>
                    </View>
                  ))}
                  {(photoLimit === null || photos.length < photoLimit) ? (
                    <Pressable
                      onPress={() => void onAddPhoto()}
                      disabled={isPhotoBusy}
                      accessibilityRole="button"
                      accessibilityLabel={isPhotoBusy ? label("dating.wizardAddPhoto", "Uploading photo") : label("dating.wizardAddPhoto", "Add a photo")}
                      accessibilityState={{ disabled: isPhotoBusy }}
                      testID="dating-photo-add"
                      style={[styles.addPhotoTile, { borderColor: colors.border, backgroundColor: colors.input, opacity: isPhotoBusy ? 0.65 : 1 }]}
                    >
                      <Feather name={isPhotoBusy ? "upload-cloud" : "plus"} size={21} color={colors.primary} />
                      <Text style={[styles.addPhotoText, { color: colors.primary }]}>
                        {isPhotoBusy ? label("dating.wizardAddPhoto", "Uploading…") : label("dating.wizardAddPhoto", "Add photo")}
                      </Text>
                    </Pressable>
                  ) : (
                    <View style={[styles.limitTile, { borderColor: colors.border }]}>
                      <Feather name="check" size={18} color={colors.primary} />
                      <Text style={[styles.limitText, { color: colors.mutedForeground }]}>{label("dating.wizardPhotoLimit", "Photo limit reached")}</Text>
                    </View>
                  )}
                </View>
              </View>

              <View
                style={[
                  styles.sharedProfilePanel,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
                testID="dating-shared-profile"
              >
                <View style={styles.sharedProfileHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: colors.foreground }]}>
                      {label("dating.bioLabel", "Bio")}
                    </Text>
                    <Text
                      testID="dating-shared-profile-bio"
                      style={[
                        styles.sharedBio,
                        {
                          color: profileInfo?.bio?.trim()
                            ? colors.foreground
                            : colors.mutedForeground,
                        },
                      ]}
                    >
                      {profileInfo?.bio?.trim() ||
                        label("profile.bioPlaceholder", "Add a few words about yourself in Profile.")}
                    </Text>
                  </View>
                  {onEditProfile ? (
                    <Pressable
                      onPress={onEditProfile}
                      accessibilityRole="button"
                      accessibilityLabel={label("profile.editProfileBtn", "Edit Profile")}
                      testID="dating-edit-main-profile"
                      style={styles.editProfileButton}
                    >
                      <Text style={[styles.editProfileText, { color: colors.primary }]}>
                        {label("profile.editProfileBtn", "Edit Profile")}
                      </Text>
                      <Feather name="arrow-up-right" size={14} color={colors.primary} />
                    </Pressable>
                  ) : null}
                </View>
                <Text style={[styles.fieldLabel, { color: colors.foreground, marginTop: 16 }]}>
                  {label("dating.interestsTitle", "Interests")}
                </Text>
                {profileInfo?.interests?.length ? (
                  <View style={styles.sharedInterestRow}>
                    {profileInfo.interests.map((interest) => (
                      <View
                        key={interest}
                        style={[styles.sharedInterest, { backgroundColor: colors.secondary }]}
                      >
                        <Text style={[styles.sharedInterestText, { color: colors.foreground }]}>
                          {tr(`interestLabels.${interest.toLowerCase()}`, interest)}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>

              {!initialProfile?.hasProfile ? (
                <Pressable
                  onPress={() => setConfirmAdult((value) => !value)}
                  accessibilityRole="checkbox"
                  accessibilityLabel={label("dating.adultConsent", "I confirm that I am 18 or older.")}
                  accessibilityState={{ checked: confirmAdult }}
                  testID="dating-adult-confirmation"
                  style={[
                    styles.consent,
                    { backgroundColor: colors.secondary, borderColor: colors.border },
                  ]}
                >
                  <View style={[styles.checkbox, { borderColor: confirmAdult ? colors.primary : colors.border, backgroundColor: confirmAdult ? colors.primary : "transparent" }]}>
                    {confirmAdult ? <Feather name="check" size={14} color={colors.primaryForeground} /> : null}
                  </View>
                  <Text style={[styles.consentText, { color: colors.foreground }]}>{label("dating.adultConsent", "I confirm that I am 18 or older.")}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {step === 1 ? (
            <View>
              <Text style={[styles.eyebrow, { color: setupAccent }]}>
                {label("dating.wizardStep2Eyebrow", "02 — THE KIND OF CONNECTION")}
              </Text>
                <Text style={[styles.heading, { color: colors.foreground }]}>{label("dating.wizardStep2Heading", "Who might feel like home?")}</Text>
              <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={fieldLabelStyle}>{label("dating.lookingFor", "Show me")}</Text>
                 <Text style={[styles.helper, { color: colors.mutedForeground }]}>{label("dating.wizardChooseOneOrMore", "Choose one or more.")}</Text>
                <View style={styles.chips}>
                  {GENDERS.map((value) => (
                    <ChoiceChip
                      key={value}
                      colors={colors}
                      selected={interestedIn.includes(value)}
                      label={label(`dating.gender.${value}`, { woman: "Woman", man: "Man", nonbinary: "Non-binary", another: "Another gender" }[value])}
                      onPress={() => toggleInterest(value)}
                      testID={`dating-interest-${value}`}
                    />
                  ))}
                </View>

                <View style={[styles.rangeHeader, styles.spacedLabel]}>
                  <Text style={fieldLabelStyle}>{tr("dating.ageRange", `Age range · ${minAge}–${maxAge}`, { min: minAge, max: maxAge })}</Text>
                  <Text style={[styles.rangeValue, { color: colors.primary }]}>{minAge}–{maxAge}</Text>
                </View>
                <View style={styles.stepperRow}>
                  <AgeWheel
                    colors={colors}
                    title={label("dating.fromAge", "From")}
                    minimum={MIN_AGE}
                    maximum={maxAge}
                    value={minAge}
                    onChange={(value) => {
                      setMinAge(value);
                      if (value > maxAge) setMaxAge(value);
                    }}
                    testID="dating-age-min-wheel"
                  />
                  <AgeWheel
                    colors={colors}
                    title={label("dating.toAge", "To")}
                    minimum={minAge}
                    maximum={MAX_AGE}
                    value={maxAge}
                    onChange={setMaxAge}
                    testID="dating-age-max-wheel"
                  />
                </View>

                <View style={[styles.rangeHeader, styles.spacedLabel]}>
                  <Text style={fieldLabelStyle}>
                    {label("dating.maxDistanceLabel", "Maximum distance")}
                  </Text>
                  <Text style={[styles.rangeValue, { color: colors.primary }]}>
                    {tr("dating.maxDistanceValue", "{{count}} km", {
                      count: maxDistanceKm,
                    })}
                  </Text>
                </View>
                <Text style={[styles.helper, { color: colors.mutedForeground }]}>
                  {label(
                    "dating.maxDistanceHint",
                    "Only show profiles within this distance.",
                  )}
                </Text>
                <View style={styles.chips}>
                  {distanceOptions.map((distance) => (
                    <ChoiceChip
                      key={distance}
                      colors={colors}
                      selected={maxDistanceKm === distance}
                      label={tr("dating.maxDistanceOption", "Up to {{count}} km", {
                        count: distance,
                      })}
                      onPress={() => setMaxDistanceKm(distance)}
                      testID={`dating-distance-option-${distance}`}
                    />
                  ))}
                </View>

              </View>
            </View>
          ) : null}

          {step === 2 ? (
            <View>
              <Text style={[styles.eyebrow, { color: setupAccent }]}>
                {label("dating.wizardStep3Eyebrow", "03 — A LITTLE MORE YOU")}
              </Text>
                <Text style={[styles.heading, { color: colors.foreground }]}>{label("dating.wizardStep3Heading", "Leave a little something to ask.")}</Text>
              <Text style={[styles.subheading, { color: colors.mutedForeground }]}>
                 {label("dating.wizardStep3Subheading", "Pick up to three prompts. Keep it yours; a sentence is plenty.")}
              </Text>
              <View style={[styles.promptPanel, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.promptCounterRow}>
                  <Text style={[styles.fieldLabel, { color: colors.foreground }]}>{label("dating.wizardPromptSelect", "Choose your prompts")}</Text>
                  <Text style={[styles.photoCount, { color: colors.mutedForeground }]}>{activePromptCount} / 3</Text>
                </View>
                <View style={styles.promptList}>
                  {PROMPT_IDS.map((id) => {
                    const expanded = expandedPrompts.includes(id);
                    const answered = !!prompts[id]?.trim();
                    const atLimit = activePromptCount >= 3 && !answered;
                    return (
                      <View key={id} style={styles.promptItem}>
                        <Pressable
                          onPress={() => {
                            if (atLimit && !expanded) return;
                            setExpandedPrompts((current) =>
                              expanded
                                ? current.filter((promptId) => promptId !== id)
                                : [...current, id],
                            );
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={promptTitle(id)}
                          accessibilityState={{ expanded, disabled: atLimit && !expanded }}
                          testID={`dating-prompt-select-${id}`}
                          style={[
                            styles.promptChoice,
                            {
                              borderColor: expanded ? colors.primary : colors.border,
                              backgroundColor: expanded ? colors.primarySoft : colors.input,
                              opacity: atLimit && !expanded ? 0.5 : 1,
                            },
                          ]}
                        >
                          <View style={[styles.promptCheck, { borderColor: answered || expanded ? colors.primary : colors.border, backgroundColor: answered ? colors.primary : "transparent" }]}>
                            {answered ? <Feather name="check" size={12} color={colors.primaryForeground} /> : null}
                          </View>
                          <Text style={[styles.promptChoiceText, { color: colors.foreground }]}>{promptTitle(id)}</Text>
                          <Feather name={expanded ? "chevron-up" : "chevron-down"} size={16} color={colors.mutedForeground} />
                        </Pressable>
                        {expanded ? (
                          <View style={[styles.answerWrap, { backgroundColor: colors.card, borderColor: colors.border }]}>
                            <Text style={[styles.fieldLabel, { color: colors.foreground }]}>
                              {label("dating.wizardPromptAnswer", "Your answer")}
                            </Text>
                            <TextInput
                              value={prompts[id] ?? ""}
                              onChangeText={(value) => setPrompts((current) => ({ ...current, [id]: value.slice(0, 240) }))}
                              placeholder={label("dating.wizardPromptPlaceholder", "Write a few words…")}
                              placeholderTextColor={colors.mutedForeground}
                              maxLength={240}
                              multiline
                              textAlignVertical="top"
                              accessibilityLabel={`${label("dating.wizardPromptAnswer", "Your answer")}: ${promptTitle(id)}`}
                              testID={`dating-prompt-answer-${id}`}
                              style={[styles.promptAnswerInput, { color: colors.foreground, backgroundColor: colors.input, borderColor: colors.border }]}
                            />
                            <Text style={[styles.characterCount, { color: colors.mutedForeground }]}>{(prompts[id] ?? "").length} / 240</Text>
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
                <Text style={[styles.helper, { color: colors.mutedForeground, marginTop: 16 }]}>
                  {label("dating.wizardPromptAddHint", "Choose a prompt to add your answer.")}
                </Text>
              </View>
            </View>
          ) : null}
        </Animated.View>

        {notice ? (
          <View accessibilityRole="alert" style={[styles.notice, { backgroundColor: colors.primarySoft }]}>
            <Feather name="info" size={16} color={colors.primary} />
            <Text style={[styles.noticeText, { color: colors.foreground }]}>{notice}</Text>
          </View>
        ) : null}

        <View style={styles.footer}>
          {preferencesOnly ? (
            <Pressable
              onPress={onCancel}
              accessibilityRole="button"
              accessibilityLabel={label("common.cancel", "Cancel")}
              testID="dating-preferences-cancel"
              style={[styles.backButton, { borderColor: colors.border }]}
            >
              <Feather name="x" size={17} color={colors.foreground} />
              <Text style={[styles.backText, { color: colors.foreground }]}>
                {label("common.cancel", "Cancel")}
              </Text>
            </Pressable>
          ) : step > 0 ? (
            <Pressable
              onPress={() => moveTo(step - 1)}
              accessibilityRole="button"
              accessibilityLabel={label("dating.wizardBack", "Back")}
              testID="dating-wizard-back"
              style={[styles.backButton, { borderColor: colors.border }]}
            >
              <Feather name="arrow-left" size={17} color={colors.foreground} />
              <Text style={[styles.backText, { color: colors.foreground }]}>{label("dating.wizardBack", "Back")}</Text>
            </Pressable>
          ) : <View style={{ flex: 1 }} />}
          <Pressable
            onPress={() => {
              if (preferencesOnly) {
                if (validateCurrent()) void finish();
                return;
              }
              if (!validateCurrent()) return;
              if (step < 2) moveTo(step + 1);
              else void finish();
            }}
            disabled={isSubmitting}
            accessibilityRole="button"
            accessibilityLabel={
              preferencesOnly
                ? label("common.save", "Save")
                : step === 2
                  ? label("dating.wizardFinish", "Save profile")
                  : label("dating.wizardNext", "Continue")
            }
            accessibilityState={{ disabled: isSubmitting }}
            testID="dating-wizard-next"
            style={({ pressed }) => [
              styles.nextButton,
              { backgroundColor: colors.primary, opacity: isSubmitting ? 0.6 : pressed ? 0.82 : 1 },
            ]}
          >
            <Text style={[styles.nextText, { color: colors.primaryForeground }]}>
              {isSubmitting
                ? label("common.loading", "Saving…")
                : preferencesOnly
                  ? label("common.save", "Save")
                  : step === 2
                  ? label("dating.wizardFinish", "Finish")
                  : label("dating.wizardNext", "Continue")}
            </Text>
            <Feather
              name={preferencesOnly || step === 2 ? "check" : "arrow-right"}
              size={17}
              color={colors.primaryForeground}
            />
          </Pressable>
        </View>
      </KeyboardAwareScrollViewCompat>
    </View>
  );
}

function ChoiceChip({
  label,
  selected,
  onPress,
  colors,
  testID,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  colors: ReturnType<typeof useColors>;
  testID: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      testID={testID}
      style={[
        styles.choiceChip,
        {
          backgroundColor: selected ? colors.primarySoft : colors.input,
          borderColor: selected ? colors.primary : colors.border,
        },
      ]}
    >
      {selected ? <Feather name="check" size={14} color={colors.primary} /> : null}
      <Text style={[styles.choiceText, { color: selected ? colors.foreground : colors.mutedForeground }]}>{label}</Text>
    </Pressable>
  );
}

function AgeWheel({
  colors,
  title,
  minimum,
  maximum,
  value,
  onChange,
  testID,
}: {
  colors: ReturnType<typeof useColors>;
  title: string;
  minimum: number;
  maximum: number;
  value: number;
  onChange: (value: number) => void;
  testID: string;
}) {
  const rowHeight = 36;
  const scrollRef = useRef<ScrollView>(null);
  const values = useMemo(
    () =>
      Array.from(
        { length: Math.max(0, maximum - minimum + 1) },
        (_, index) => minimum + index,
      ),
    [maximum, minimum],
  );
  const scrollOffset = Math.max(0, value - minimum) * rowHeight;
  const selectFromOffset = (offset: number) => {
    const index = Math.max(
      0,
      Math.min(values.length - 1, Math.round(offset / rowHeight)),
    );
    const next = values[index];
    if (next !== undefined && next !== value) onChange(next);
  };

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: scrollOffset, animated: false });
  }, [scrollOffset]);

  return (
    <View style={[styles.stepper, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text style={[styles.stepperTitle, { color: colors.mutedForeground }]}>{title}</Text>
      <View style={styles.ageWheelWindow}>
        <View
          pointerEvents="none"
          style={[
            styles.ageWheelSelection,
            { backgroundColor: colors.primarySoft, borderColor: colors.border },
          ]}
        />
        <ScrollView
          ref={scrollRef}
          testID={testID}
          accessibilityRole="adjustable"
          accessibilityLabel={title}
          accessibilityValue={{ min: minimum, max: maximum, now: value, text: `${value}` }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(event) => {
            const delta = event.nativeEvent.actionName === "increment" ? 1 : -1;
            onChange(Math.max(minimum, Math.min(maximum, value + delta)));
          }}
          onLayout={() =>
            scrollRef.current?.scrollTo({ y: scrollOffset, animated: false })
          }
          onScrollEndDrag={(event) =>
            selectFromOffset(event.nativeEvent.contentOffset.y)
          }
          onMomentumScrollEnd={(event) =>
            selectFromOffset(event.nativeEvent.contentOffset.y)
          }
          snapToInterval={rowHeight}
          decelerationRate="fast"
          showsVerticalScrollIndicator={false}
          nestedScrollEnabled
          contentContainerStyle={styles.ageWheelContent}
        >
          {values.map((age) => (
            <View key={age} style={styles.ageWheelRow}>
              <Text
                style={[
                  styles.ageValue,
                  {
                    color: age === value ? colors.primary : colors.mutedForeground,
                    opacity: age === value ? 1 : 0.58,
                  },
                ]}
              >
                {age}
              </Text>
            </View>
          ))}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: "hidden" },
  atmosphere: { ...StyleSheet.absoluteFillObject },
  artwork: {
    position: "absolute",
    width: 245,
    height: 180,
    top: 88,
    right: -118,
    opacity: 0.42,
  },
  orb: { position: "absolute", borderRadius: 999, opacity: 0.23 },
  orbOne: { width: 280, height: 280, top: -140, right: -100 },
  orbTwo: { width: 190, height: 190, top: 230, left: -135, opacity: 0.07 },
  topBar: { paddingHorizontal: 24, paddingBottom: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  wordmark: { fontFamily: "PlayfairDisplay_400Regular", fontSize: 23, letterSpacing: -1.2 },
  topBarActions: { flexDirection: "row", flex: 1, alignItems: "center", justifyContent: "flex-end", gap: 6 },
  cancelButton: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  topTitle: { maxWidth: 220, flexShrink: 1, fontFamily: "DMSans_700Bold", fontSize: 10, letterSpacing: 1, textTransform: "uppercase", textAlign: "right" },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 10 },
  progressHeader: { marginBottom: 22 },
  progressTopline: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  stepOverline: { fontFamily: "DMSans_700Bold", fontSize: 10, letterSpacing: 1.1 },
  stepCount: { fontFamily: "DMSans_600SemiBold", fontSize: 12, fontVariant: ["tabular-nums"], letterSpacing: 0.7 },
  progressTrack: { height: 3, borderRadius: 3, overflow: "hidden" },
  progressFill: { height: 3, borderRadius: 3 },
  eyebrow: { fontFamily: "DMSans_700Bold", fontSize: 10, letterSpacing: 1.4, marginBottom: 9 },
  heading: { fontFamily: "PlayfairDisplay_400Regular", fontSize: 33, lineHeight: 39, letterSpacing: -0.35, maxWidth: 340 },
  subheading: { fontFamily: "DMSans_400Regular", fontSize: 14, lineHeight: 21, marginTop: 9, marginBottom: 22, maxWidth: 380 },
  panel: { borderWidth: 1, borderRadius: 17, padding: 16 },
  fieldLabel: { fontFamily: "DMSans_700Bold", fontSize: 13, letterSpacing: 0.1 },
  dateButton: { height: 50, marginTop: 9, borderWidth: 1, borderRadius: 13, flexDirection: "row", alignItems: "center", paddingHorizontal: 13, gap: 11 },
  dateText: { flex: 1, fontFamily: "DMSans_500Medium", fontSize: 14 },
  spacedLabel: { marginTop: 24 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 9, marginTop: 11 },
  choiceChip: { minHeight: 43, borderWidth: 1, borderRadius: 13, flexDirection: "row", alignItems: "center", paddingHorizontal: 13, gap: 6 },
  choiceText: { fontFamily: "DMSans_600SemiBold", fontSize: 12 },
  photoPanel: { borderWidth: 1, borderRadius: 17, padding: 16, marginTop: 14 },
  photoHeadingRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  photoHint: { fontFamily: "DMSans_400Regular", fontSize: 11, lineHeight: 16, marginTop: 4 },
  photoCount: { fontFamily: "DMSans_600SemiBold", fontSize: 11, fontVariant: ["tabular-nums"] },
  photoGrid: { flexDirection: "row", flexWrap: "wrap", gap: 9, marginTop: 12 },
  photoTile: { width: 72, height: 82, borderRadius: 12, overflow: "hidden" },
  photoImage: { width: "100%", height: "100%" },
  removePhoto: { position: "absolute", top: 6, right: 6, width: 25, height: 25, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  addPhotoTile: { width: 72, height: 82, borderWidth: 1, borderStyle: "dashed", borderRadius: 12, alignItems: "center", justifyContent: "center", gap: 6 },
  addPhotoText: { fontFamily: "DMSans_700Bold", fontSize: 10 },
  limitTile: { width: 72, height: 82, borderWidth: 1, borderRadius: 12, alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 7 },
  limitText: { fontFamily: "DMSans_600SemiBold", fontSize: 10, textAlign: "center" },
  consent: { flexDirection: "row", alignItems: "center", gap: 11, paddingHorizontal: 12, paddingVertical: 14, borderWidth: 1, borderRadius: 14, marginTop: 16 },
  checkbox: { width: 22, height: 22, borderWidth: 1.5, borderRadius: 7, alignItems: "center", justifyContent: "center" },
  consentText: { flex: 1, fontFamily: "DMSans_400Regular", fontSize: 12, lineHeight: 18 },
  helper: { fontFamily: "DMSans_400Regular", fontSize: 11, lineHeight: 16, marginTop: 5 },
  rangeHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  rangeValue: { fontFamily: "DMSans_700Bold", fontSize: 13, fontVariant: ["tabular-nums"] },
  stepperRow: { flexDirection: "row", gap: 10, marginTop: 11 },
  stepper: { flex: 1, minWidth: 0, borderWidth: 1, borderRadius: 15, padding: 10 },
  stepperTitle: { fontFamily: "DMSans_500Medium", fontSize: 10, marginBottom: 9 },
  ageWheelWindow: { height: 116, overflow: "hidden", justifyContent: "center" },
  ageWheelSelection: { position: "absolute", left: 0, right: 0, top: 40, height: 36, borderWidth: 1, borderRadius: 11 },
  ageWheelContent: { paddingVertical: 40 },
  ageWheelRow: { height: 36, alignItems: "center", justifyContent: "center" },
  ageValue: { fontFamily: "DMSans_700Bold", fontSize: 18, fontVariant: ["tabular-nums"] },
  sharedProfilePanel: { borderWidth: 1, borderRadius: 17, padding: 16, marginTop: 14 },
  sharedProfileHeader: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  sharedBio: { fontFamily: "DMSans_400Regular", fontSize: 13, lineHeight: 19, marginTop: 7 },
  editProfileButton: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 4, paddingLeft: 8 },
  editProfileText: { fontFamily: "DMSans_700Bold", fontSize: 11 },
  sharedInterestRow: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 10 },
  sharedInterest: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6 },
  sharedInterestText: { fontFamily: "DMSans_600SemiBold", fontSize: 11 },
  promptPanel: { borderWidth: 1, borderRadius: 17, padding: 16 },
  promptCounterRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  promptList: { gap: 10, marginTop: 13 },
  promptItem: { gap: 0 },
  promptChoice: { minHeight: 56, borderWidth: 1, borderRadius: 13, flexDirection: "row", alignItems: "center", paddingHorizontal: 12, gap: 11 },
  promptCheck: { height: 19, width: 19, borderWidth: 1.5, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  promptChoiceText: { flex: 1, fontFamily: "PlayfairDisplay_400Regular", fontSize: 16, lineHeight: 21 },
  answerWrap: { borderWidth: 1, borderRadius: 14, padding: 12, gap: 10, marginTop: 8 },
  promptAnswerInput: { minHeight: 95, borderWidth: 1, borderRadius: 12, padding: 12, fontFamily: "DMSans_400Regular", fontSize: 13, lineHeight: 20 },
  characterCount: { textAlign: "right", marginTop: 7, fontFamily: "DMSans_400Regular", fontSize: 10, fontVariant: ["tabular-nums"] },
  notice: { flexDirection: "row", gap: 9, alignItems: "flex-start", padding: 12, borderRadius: 13, marginTop: 14 },
  noticeText: { flex: 1, fontSize: 12, lineHeight: 18, fontWeight: "500" },
  footer: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 18 },
  backButton: { minHeight: 50, paddingHorizontal: 14, borderWidth: 1, borderRadius: 15, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  backText: { fontFamily: "DMSans_600SemiBold", fontSize: 13 },
  nextButton: { minHeight: 50, flex: 1, borderRadius: 15, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9 },
  nextText: { fontFamily: "DMSans_700Bold", fontSize: 13, letterSpacing: 0.1 },
});

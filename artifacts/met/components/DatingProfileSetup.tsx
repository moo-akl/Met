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
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { useColors } from "@/hooks/useColors";
import { useT } from "@/lib/i18n";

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
  preferencesOnly?: boolean;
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
const STEP_FALLBACKS = ["Your details", "Your kind of connection", "A little more you"];
const STEP_KEYS = ["dating.wizardBasics", "dating.wizardPreferences", "dating.wizardPrompts"];
const MIN_AGE = 18;
const MAX_AGE = 100;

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
  preferencesOnly = false,
}: Props) {
  const colors = useColors();
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(preferencesOnly ? 1 : 0);
  const [birthDate, setBirthDate] = useState<Date | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [gender, setGender] = useState<DatingGender | null>(null);
  const [interestedIn, setInterestedIn] = useState<DatingGender[]>([]);
  const [minAge, setMinAge] = useState(18);
  const [maxAge, setMaxAge] = useState(35);
  const [maxDistanceKm, setMaxDistanceKm] = useState(25);
  const [bio, setBio] = useState("");
  const [confirmAdult, setConfirmAdult] = useState(false);
  const [prompts, setPrompts] = useState<Partial<Record<PromptId, string>>>({});
  const [expandedPrompts, setExpandedPrompts] = useState<PromptId[]>([]);
  const [notice, setNotice] = useState("");
  const entrance = useRef(new Animated.Value(1)).current;
  const artworkMotion = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    setBirthDate(fromBirthDate(initialProfile?.birthDate));
    setGender(initialProfile?.gender ?? null);
    setInterestedIn(
      (initialProfile?.interestedIn ?? []).filter((value) =>
        GENDERS.includes(value),
      ),
    );
    setMinAge(initialProfile?.minAge ?? 18);
    setMaxAge(initialProfile?.maxAge ?? 35);
    setMaxDistanceKm(initialProfile?.maxDistanceKm ?? 25);
    setBio(initialProfile?.bio ?? "");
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
  }, [initialProfile]);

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
      bio: bio.trim() || null,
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

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View pointerEvents="none" style={styles.atmosphere}>
        <View style={[styles.orb, styles.orbOne, { backgroundColor: colors.primarySoft }]} />
        <View style={[styles.orb, styles.orbTwo, { backgroundColor: colors.brandPanel }]} />
      </View>

      <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 12) + 8 }]}>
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
        ) : <View style={styles.cancelButton} />}
        <Text style={[styles.topTitle, { color: colors.foreground }]}>
          {preferencesOnly
            ? label("dating.preferences", "Preferences")
            : label("dating.wizardTitle", "Make your introduction")}
        </Text>
        <View style={styles.cancelButton} />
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
            <Text style={[styles.progressPercent, { color: colors.primary }]}>
              {Math.round(((step + 1) / 3) * 100)}%
            </Text>
          </View>
          <View
            style={[styles.progressTrack, { backgroundColor: colors.border }]}
            accessibilityRole="progressbar"
            accessibilityLabel={tr("dating.wizardStep", `Step ${step + 1} of 3`, { current: step + 1, total: 3 })}
            accessibilityValue={{ min: 1, max: 3, now: step + 1 }}
          >
            <View style={[styles.progressFill, { width: `${((step + 1) / 3) * 100}%`, backgroundColor: colors.primary }]} />
          </View>
          <View style={styles.stepLabels}>
            {STEP_KEYS.map((key, index) => (
              <Text
                key={key}
                style={[
                  styles.stepLabel,
                  { color: index === step ? colors.foreground : colors.mutedForeground },
                  index === step && styles.currentStepLabel,
                ]}
              >
                {label(key, STEP_FALLBACKS[index])}
              </Text>
            ))}
          </View>
        </View> : null}

        <Animated.View style={{ opacity: entrance, transform: [{ translateY: entrance.interpolate({ inputRange: [0.72, 1], outputRange: [8, 0] }) }] }}>
          {step === 0 ? (
            <View>
               <Text style={[styles.eyebrow, { color: colors.primary }]}>{label("dating.wizardStep1Eyebrow", "01 / INTRODUCTION")}</Text>
               <Text style={[styles.heading, { color: colors.foreground }]}>{label("dating.wizardStep1Heading", "Start with the essentials.")}</Text>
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

              <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={fieldLabelStyle}>{label("dating.bioLabel", "Bio")}</Text>
                <TextInput
                  value={bio}
                  onChangeText={setBio}
                  placeholder={label("dating.bioPlaceholder", "A few words about you")}
                  placeholderTextColor={colors.mutedForeground}
                  maxLength={500}
                  multiline
                  textAlignVertical="top"
                  accessibilityLabel={label("dating.bioLabel", "Bio")}
                  testID="dating-bio-input"
                  style={[
                    styles.answerInput,
                    styles.bioInput,
                    { color: colors.foreground, backgroundColor: colors.input, borderColor: colors.border },
                  ]}
                />
              </View>

              {!initialProfile?.hasProfile ? (
                <Pressable
                  onPress={() => setConfirmAdult((value) => !value)}
                  accessibilityRole="checkbox"
                  accessibilityLabel={label("dating.adultConsent", "I confirm that I am 18 or older.")}
                  accessibilityState={{ checked: confirmAdult }}
                  testID="dating-adult-confirmation"
                  style={styles.consent}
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
               <Text style={[styles.eyebrow, { color: colors.primary }]}>{label("dating.wizardStep2Eyebrow", "02 / DISCOVERY")}</Text>
               <Text style={[styles.heading, { color: colors.foreground }]}>{label("dating.wizardStep2Heading", "Who feels like your people?")}</Text>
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
                  <AgeStepper colors={colors} title={label("dating.fromAge", "From")} value={minAge} onMinus={() => setMinAge((v) => Math.max(18, Math.min(v - 1, maxAge)))} onPlus={() => setMinAge((v) => Math.min(v + 1, maxAge))} />
                  <AgeStepper colors={colors} title={label("dating.toAge", "To")} value={maxAge} onMinus={() => setMaxAge((v) => Math.max(minAge, v - 1))} onPlus={() => setMaxAge((v) => Math.min(100, Math.max(v + 1, minAge)))} />
                </View>

              </View>
            </View>
          ) : null}

          {step === 2 ? (
            <View>
               <Text style={[styles.eyebrow, { color: colors.primary }]}>{label("dating.wizardStep3Eyebrow", "03 / CONVERSATION")}</Text>
               <Text style={[styles.heading, { color: colors.foreground }]}>{label("dating.wizardStep3Heading", "Give them a good first question.")}</Text>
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

function AgeStepper({
  colors,
  title,
  value,
  onMinus,
  onPlus,
}: {
  colors: ReturnType<typeof useColors>;
  title: string;
  value: number;
  onMinus: () => void;
  onPlus: () => void;
}) {
  return (
    <View style={[styles.stepper, { backgroundColor: colors.input, borderColor: colors.border }]}>
      <Text style={[styles.stepperTitle, { color: colors.mutedForeground }]}>{title}</Text>
      <View style={styles.stepperControl}>
        <Pressable onPress={onMinus} accessibilityRole="button" accessibilityLabel={`Decrease ${title.toLowerCase()} age`} testID={`dating-age-decrease-${title.toLowerCase()}`} style={[styles.stepperButton, { borderColor: colors.border }]}>
          <Feather name="minus" size={15} color={colors.foreground} />
        </Pressable>
        <Text style={[styles.ageValue, { color: colors.foreground }]}>{value}</Text>
        <Pressable onPress={onPlus} accessibilityRole="button" accessibilityLabel={`Increase ${title.toLowerCase()} age`} testID={`dating-age-increase-${title.toLowerCase()}`} style={[styles.stepperButton, { borderColor: colors.border }]}>
          <Feather name="plus" size={15} color={colors.foreground} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: "hidden" },
  atmosphere: { ...StyleSheet.absoluteFillObject },
  artwork: {
    position: "absolute",
    width: 300,
    height: 220,
    top: 82,
    right: -96,
    opacity: 0.72,
  },
  orb: { position: "absolute", borderRadius: 999, opacity: 0.23 },
  orbOne: { width: 280, height: 280, top: -140, right: -100 },
  orbTwo: { width: 190, height: 190, top: 230, left: -135, opacity: 0.07 },
  topBar: { paddingHorizontal: 20, paddingBottom: 10, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  cancelButton: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  topTitle: { fontSize: 16, fontWeight: "700", letterSpacing: -0.25 },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 10 },
  progressHeader: { marginBottom: 30 },
  progressTopline: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  stepOverline: { fontSize: 11, fontWeight: "800", letterSpacing: 1.3 },
  progressPercent: { fontSize: 12, fontWeight: "700", fontVariant: ["tabular-nums"] },
  progressTrack: { height: 4, borderRadius: 4, overflow: "hidden" },
  progressFill: { height: 4, borderRadius: 4 },
  stepLabels: { flexDirection: "row", justifyContent: "space-between", marginTop: 11 },
  stepLabel: { fontSize: 11, fontWeight: "500" },
  currentStepLabel: { fontWeight: "700" },
  eyebrow: { fontSize: 10, fontWeight: "800", letterSpacing: 1.5, marginBottom: 9 },
  heading: { fontSize: 29, lineHeight: 35, fontWeight: "700", letterSpacing: -0.8, maxWidth: 340 },
  subheading: { fontSize: 14, lineHeight: 21, marginTop: 9, marginBottom: 22, maxWidth: 380 },
  panel: { borderWidth: 1, borderRadius: 22, padding: 18 },
  fieldLabel: { fontSize: 14, fontWeight: "700", letterSpacing: -0.15 },
  dateButton: { height: 52, marginTop: 10, borderWidth: 1, borderRadius: 14, flexDirection: "row", alignItems: "center", paddingHorizontal: 14, gap: 11 },
  dateText: { flex: 1, fontSize: 14, fontWeight: "500" },
  spacedLabel: { marginTop: 22 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 9, marginTop: 11 },
  choiceChip: { minHeight: 40, borderWidth: 1, borderRadius: 22, flexDirection: "row", alignItems: "center", paddingHorizontal: 13, gap: 6 },
  choiceText: { fontSize: 13, fontWeight: "600" },
  photoPanel: { borderWidth: 1, borderRadius: 22, padding: 18, marginTop: 13 },
  photoHeadingRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  photoHint: { fontSize: 12, lineHeight: 17, marginTop: 4 },
  photoCount: { fontSize: 12, fontWeight: "700", fontVariant: ["tabular-nums"] },
  photoGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 14 },
  photoTile: { width: 88, height: 104, borderRadius: 14, overflow: "hidden" },
  photoImage: { width: "100%", height: "100%" },
  removePhoto: { position: "absolute", top: 6, right: 6, width: 25, height: 25, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  addPhotoTile: { width: 88, height: 104, borderWidth: 1, borderStyle: "dashed", borderRadius: 14, alignItems: "center", justifyContent: "center", gap: 7 },
  addPhotoText: { fontSize: 11, fontWeight: "700" },
  limitTile: { width: 88, height: 104, borderWidth: 1, borderRadius: 14, alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 7 },
  limitText: { fontSize: 10, fontWeight: "600", textAlign: "center" },
  consent: { flexDirection: "row", alignItems: "center", gap: 11, paddingHorizontal: 4, paddingVertical: 17 },
  checkbox: { width: 22, height: 22, borderWidth: 1.5, borderRadius: 7, alignItems: "center", justifyContent: "center" },
  consentText: { flex: 1, fontSize: 13, lineHeight: 19 },
  helper: { fontSize: 12, lineHeight: 17, marginTop: 4 },
  rangeHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  rangeValue: { fontSize: 14, fontWeight: "800", fontVariant: ["tabular-nums"] },
  stepperRow: { flexDirection: "row", gap: 10, marginTop: 11 },
  stepper: { flex: 1, borderWidth: 1, borderRadius: 15, padding: 11 },
  stepperTitle: { fontSize: 11, fontWeight: "600", marginBottom: 9 },
  stepperControl: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  stepperButton: { width: 31, height: 31, borderRadius: 10, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  ageValue: { fontSize: 20, fontWeight: "700", fontVariant: ["tabular-nums"] },
  promptPanel: { borderWidth: 1, borderRadius: 22, padding: 17 },
  promptCounterRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  promptList: { gap: 8, marginTop: 13 },
  promptItem: { gap: 8 },
  promptChoice: { minHeight: 48, borderWidth: 1, borderRadius: 13, flexDirection: "row", alignItems: "center", paddingHorizontal: 11, gap: 10 },
  promptCheck: { height: 19, width: 19, borderWidth: 1.5, borderRadius: 7, alignItems: "center", justifyContent: "center" },
  promptChoiceText: { flex: 1, fontSize: 13, fontWeight: "600" },
  answerWrap: { borderWidth: 1, borderRadius: 15, padding: 13, gap: 10 },
  promptAnswerInput: { minHeight: 100, borderWidth: 1, borderRadius: 13, padding: 12, fontSize: 14, lineHeight: 21 },
  answerInput: { minHeight: 132, borderWidth: 1, borderRadius: 15, padding: 13, fontSize: 14, lineHeight: 21 },
  bioInput: { minHeight: 96, marginTop: 10 },
  characterCount: { textAlign: "right", marginTop: 7, fontSize: 11, fontVariant: ["tabular-nums"] },
  notice: { flexDirection: "row", gap: 9, alignItems: "flex-start", padding: 12, borderRadius: 13, marginTop: 14 },
  noticeText: { flex: 1, fontSize: 12, lineHeight: 18, fontWeight: "500" },
  footer: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 22 },
  backButton: { minHeight: 52, paddingHorizontal: 15, borderWidth: 1, borderRadius: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  backText: { fontSize: 14, fontWeight: "700" },
  nextButton: { minHeight: 52, flex: 1, borderRadius: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9 },
  nextText: { fontSize: 14, fontWeight: "800" },
});

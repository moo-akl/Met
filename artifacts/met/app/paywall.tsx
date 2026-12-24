import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "@/components/MetGradient";
import { useRouter } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { PurchasesOffering, PurchasesPackage } from "react-native-purchases";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import {
  tiktokTrackPurchase,
  tiktokTrackViewContent,
} from "@/lib/tiktok";
import {
  findMonthlyPackage,
  findYearlyPackage,
  isRevenueCatTestMode,
  useSubscription,
} from "@/lib/revenuecat";
import { getStorePriceLabel } from "@/lib/paywallPricing";
import { useT } from "@/lib/i18n";

const PRIVACY_URL =
  "https://met-app.org/privacy";
const TERMS_URL =
  "https://met-app.org/terms";

type PaidTier = "plus" | "pro";
type Billing = "monthly" | "yearly";

type ColorPalette = ReturnType<typeof useColors>;

type FeatureMatrix = {
  label: string;
  icon: React.ComponentProps<typeof Feather>["name"];
  free: string | true | false;
  plus: string | true | false;
  pro: string | true | false;
};

export default function PaywallScreen() {
  const colors = useColors();
  const { t } = useT();
  const features: FeatureMatrix[] = [
    {
      icon: "users",
      label: t("paywall.featureDailyEncounters"),
      free: t("paywall.featureDailyEncountersFree"),
      plus: t("paywall.featureUnlimited"),
      pro: t("paywall.featureUnlimited"),
    },
    {
      icon: "heart",
      label: t("paywall.featureDatingLikesLabel"),
      free: t("dating.likesRemaining", { count: 15 }),
      plus: t("common.unlimited"),
      pro: t("common.unlimited"),
    },
    {
      icon: "rotate-ccw",
      label: t("dating.recentPasses"),
      free: t("dating.freeRewindValue"),
      plus: t("dating.rewindsLeft", { count: 5 }),
      pro: t("dating.rewindsLeft", { count: 5 }),
    },
    {
      icon: "heart",
      label: t("dating.likesYou"),
      free: false,
      plus: true,
      pro: true,
    },
    {
      icon: "image",
      label: t("paywall.featurePhotosLabel"),
      free: t("paywall.featurePhotosFree"),
      plus: t("paywall.featurePhotosPlus"),
      pro: t("paywall.featurePhotosPro"),
    },
    {
      icon: "send",
      label: t("paywall.featureRevealsLabel"),
      free: t("paywall.featureRevealsFreeValue"),
      plus: t("paywall.featureUnlimited"),
      pro: t("paywall.featureUnlimited"),
    },
    {
      icon: "message-circle",
      label: t("paywall.featureOpeningsLabel"),
      free: false,
      plus: t("paywall.featureOpeningsPlus"),
      pro: t("paywall.featureOpeningsPro"),
    },
    {
      icon: "clock",
      label: t("paywall.featureHistoryLabel"),
      free: t("paywall.featureHistoryFreeValue"),
      plus: t("paywall.featureHistoryPlusValue"),
      pro: t("paywall.featureUnlimited"),
    },
    {
      icon: "calendar",
      label: t("paywall.featurePlanActivitiesLabel"),
      free: t("paywall.featurePlanActivitiesFreeValue"),
      plus: t("paywall.featurePlanActivitiesPlusValue"),
      pro: t("paywall.featureUnlimited"),
    },
    {
      icon: "eye",
      label: t("paywall.featureReceiptsLabel"),
      free: false,
      plus: true,
      pro: true,
    },
    {
      icon: "repeat",
      label: t("paywall.featureFrequentLabel"),
      free: false,
      plus: true,
      pro: true,
    },
    {
      icon: "lock",
      label: t("paywall.featurePrivacyLabel"),
      free: false,
      plus: true,
      pro: true,
    },
    {
      icon: "check-circle",
      label: t("paywall.featureVerifiedLabel"),
      free: false,
      plus: true,
      pro: true,
    },
    {
      icon: "trending-up",
      label: t("paywall.featureBoostLabel"),
      free: false,
      plus: false,
      pro: t("paywall.featureBoostProValue"),
    },
    {
      icon: "user-check",
      label: t("paywall.featureProfileViewsLabel"),
      free: false,
      plus: false,
      pro: true,
    },
    {
      icon: "star",
      label: t("paywall.featureGoldLabel"),
      free: false,
      plus: false,
      pro: true,
    },
    {
      icon: "slash",
      label: t("paywall.featureAdFreeLabel"),
      free: false,
      plus: true,
      pro: true,
    },
  ];
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    plusOffering,
    proOffering,
    isLoading,
    tier,
    isSubscriptionReady,
    isProSubscriber,
    isPlusSubscriber,
    purchase,
    isPurchasing,
    restore,
    isRestoring,
    purchaseError,
    isRevenueCatIdentityReady,
    revenueCatIdentityStatus,
    hasAuthenticatedAccount,
    retryRevenueCatIdentity,
    refetch,
  } = useSubscription();

  // Default selection: Pro pre-selected if the user is already on Plus (the
  // upgrade path), otherwise Plus. Stays reactive to late RevenueCat
  // resolution but stops once the user has manually picked a tier.
  const [selectedTier, setSelectedTier] = useState<PaidTier>(
    isPlusSubscriber && !isProSubscriber ? "pro" : "plus",
  );
  const tierManuallySet = useRef(false);
  useEffect(() => {
    if (tierManuallySet.current) return;
    if (isPlusSubscriber && !isProSubscriber) setSelectedTier("pro");
  }, [isPlusSubscriber, isProSubscriber]);

  // Track paywall view on mount.
  useEffect(() => {
    tiktokTrackViewContent("paywall");
  }, []);

  const pickTier = (t: PaidTier) => {
    tierManuallySet.current = true;
    setSelectedTier(t);
  };

  const [billing, setBilling] = useState<Billing>("yearly");
  const [restoreFailed, setRestoreFailed] = useState(false);

  const offeringFor = (t: PaidTier): PurchasesOffering | null =>
    t === "pro" ? proOffering : plusOffering;

  const packageFor = (
    t: PaidTier,
    b: Billing,
  ): PurchasesPackage | null => {
    const off = offeringFor(t);
    return b === "yearly" ? findYearlyPackage(off) : findMonthlyPackage(off);
  };

  const selectedPackage = packageFor(selectedTier, billing);

  const priceLabelFor = (
    planTier: PaidTier,
    b: Billing,
  ): { price: string; billingLabel: string } => {
    const label = getStorePriceLabel(packageFor(planTier, b), b, t);
    return { price: label.price, billingLabel: label.billingLabel };
  };

  const yearlySavingsFor = (planTier: PaidTier): string | null => {
    const m = packageFor(planTier, "monthly");
    const y = packageFor(planTier, "yearly");
    if (!m?.product.price || !y?.product.price) return null;
    const yearlyAsMonthly = m.product.price * 12;
    const saved = Math.round(
      ((yearlyAsMonthly - y.product.price) / yearlyAsMonthly) * 100,
    );
    return saved > 0 ? t("paywall.saveX", { percent: saved }) : null;
  };

  const ctaLabel = useMemo(() => {
    if (isProSubscriber) return t("paywall.onProAlready");
    if (isPlusSubscriber && selectedTier === "plus") {
      return t("paywall.onPlusAlready");
    }
    if (!selectedPackage) return t("paywall.planUnavailable");
    const { price } = priceLabelFor(selectedTier, billing);
    const tierName =
      selectedTier === "pro" ? t("paywall.proName") : t("paywall.plusName");
    const period = t(
      billing === "yearly" ? "paywall.period_year" : "paywall.period_month",
    );
    return t("paywall.startPlan", { tier: tierName, price, period });
  }, [
    isProSubscriber,
    isPlusSubscriber,
    selectedTier,
    billing,
    selectedPackage,
    t,
  ]);

  const ctaDisabled =
    !isRevenueCatIdentityReady ||
    !isSubscriptionReady ||
    isProSubscriber ||
    (isPlusSubscriber && selectedTier === "plus") ||
    !selectedPackage ||
    isPurchasing;

  const testMode = isRevenueCatTestMode();
  const [confirmTest, setConfirmTest] = useState(false);

  const runPurchase = async () => {
    if (!isRevenueCatIdentityReady || !isSubscriptionReady || !selectedPackage) return;
    try {
      await purchase(selectedPackage);
      // Track the purchase in TikTok Events Manager.
      const price = selectedPackage.product.price ?? 0;
      const currency = selectedPackage.product.currencyCode ?? "USD";
      const contentId = selectedPackage.product.identifier ?? selectedTier;
      tiktokTrackPurchase({ value: price, currency, contentId });
      setTimeout(() => router.back(), 300);
    } catch (err) {
      console.warn("Purchase failed", err);
    }
  };

  const startPurchase = () => {
    if (ctaDisabled) return;
    if (testMode) {
      setConfirmTest(true);
      return;
    }
    void runPurchase();
  };

  const confirmPurchase = async () => {
    setConfirmTest(false);
    await runPurchase();
  };

  const handleRestore = async () => {
    if (!isRevenueCatIdentityReady) return;
    setRestoreFailed(false);
    try {
      await restore();
    } catch {
      setRestoreFailed(true);
    }
  };

  const close = () => router.back();

  const heroBg: [string, string] =
    selectedTier === "pro" ? ["#1B7A23", "#0F4D17"] : ["#3DCC44", "#2BA331"];
  const heroPillIcon: React.ComponentProps<typeof Feather>["name"] =
    selectedTier === "pro" ? "star" : "zap";
  const heroPillLabel =
    selectedTier === "pro" ? t("paywall.proName") : t("paywall.plusName");

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <LinearGradient
        colors={heroBg}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.hero, { paddingTop: insets.top + 16 }]}
      >
        <View style={styles.heroTopRow}>
          <View style={styles.brandPill}>
            <Feather
              name={heroPillIcon}
              size={14}
              color={selectedTier === "pro" ? "#1B7A23" : "#3DCC44"}
            />
            <Text style={styles.brandPillText}>{heroPillLabel}</Text>
          </View>
          <Pressable onPress={close} hitSlop={12}>
            <Feather name="x" size={26} color="#FFFFFF" />
          </Pressable>
        </View>

        <Text style={styles.heroTitle}>
          {selectedTier === "pro"
            ? t("paywall.heroTitlePro")
            : t("paywall.heroTitlePlus")}
        </Text>
        <Text style={styles.heroSub}>
          {selectedTier === "pro"
            ? t("paywall.heroSubPro")
            : t("paywall.heroSubPlus")}
        </Text>
      </LinearGradient>

      <ScrollView
        contentContainerStyle={{
          padding: 16,
          paddingBottom: insets.bottom + 240,
          gap: 14,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Tier toggle */}
        <View style={[styles.tierToggle, { backgroundColor: colors.muted }]}>
          {(["plus", "pro"] as PaidTier[]).map((planTier) => {
            const isActive = selectedTier === planTier;
            const label =
              planTier === "pro"
                ? t("paywall.proName")
                : t("paywall.plusName");
            return (
              <Pressable
                key={planTier}
                onPress={() => pickTier(planTier)}
                style={[
                  styles.tierToggleBtn,
                  {
                    backgroundColor: isActive
                      ? planTier === "pro"
                        ? "#1B7A23"
                        : colors.primary
                      : "transparent",
                  },
                ]}
              >
                <Feather
                  name={planTier === "pro" ? "star" : "zap"}
                  size={14}
                  color={isActive ? "#FFFFFF" : colors.foreground}
                />
                <Text
                  style={[
                    styles.tierToggleText,
                    { color: isActive ? "#FFFFFF" : colors.foreground },
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Billing cards */}
        <View style={styles.planRow}>
          {(["monthly", "yearly"] as Billing[]).map((b) => {
            const { price, billingLabel } = priceLabelFor(selectedTier, b);
            const pkg = packageFor(selectedTier, b);
            const savings = b === "yearly" ? yearlySavingsFor(selectedTier) : null;
            return (
              <PlanCard
                key={b}
                label={t(b === "yearly" ? "paywall.yearly" : "paywall.monthly")}
                price={price}
                sub={billingLabel}
                badge={savings}
                selected={billing === b}
                disabled={!pkg}
                onPress={() => setBilling(b)}
                accentColor={
                  selectedTier === "pro" ? "#1B7A23" : colors.primary
                }
                colors={colors}
              />
            );
          })}
        </View>

        {/* Feature comparison table */}
        <View
          style={[
            styles.tableCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.tableHeader}>
            <Text style={[styles.tableHeaderCell, styles.colFeature, { color: colors.mutedForeground }]}>
              {t("paywall.whatYouGet")}
            </Text>
            <Text
              style={[
                styles.tableHeaderCell,
                styles.colTier,
                { color: colors.mutedForeground },
              ]}
            >
              {t("paywall.free")}
            </Text>
            <Text
              style={[
                styles.tableHeaderCell,
                styles.colTier,
                { color: colors.primary },
              ]}
            >
              {t("paywall.plus")}
            </Text>
            <Text
              style={[
                styles.tableHeaderCell,
                styles.colTier,
                { color: "#1B7A23" },
              ]}
            >
              {t("paywall.pro")}
            </Text>
          </View>
          {features.map((feature, idx) => {
            return (
              <View
                key={feature.label}
                style={[
                  styles.tableRow,
                  idx !== features.length - 1
                    ? { borderBottomWidth: 1, borderBottomColor: colors.border }
                    : null,
                ]}
              >
                <View style={[styles.colFeature, styles.featureCell]}>
                  <Feather
                    name={feature.icon}
                    size={14}
                    color={colors.mutedForeground}
                  />
                  <Text
                    style={[styles.featureLabel, { color: colors.foreground }]}
                    numberOfLines={2}
                  >
                    {feature.label}
                  </Text>
                </View>
                <Cell value={feature.free} colors={colors} />
                <Cell value={feature.plus} colors={colors} accent={colors.primary} />
                <Cell value={feature.pro} colors={colors} accent="#1B7A23" />
              </View>
            );
          })}
        </View>

        <Text style={[styles.legal, { color: colors.mutedForeground }]}>
          {testMode ? t("paywall.sandboxLegal") : t("paywall.realLegal")}
        </Text>

        <View style={styles.legalLinks}>
          <Pressable onPress={() => Linking.openURL(PRIVACY_URL).catch(() => {})}>
            <Text style={[styles.legalLink, { color: colors.primary }]}>
              {t("settings.aboutPrivacy")}
            </Text>
          </Pressable>
          <Text style={[styles.legal, { color: colors.mutedForeground }]}>·</Text>
          <Pressable onPress={() => Linking.openURL(TERMS_URL).catch(() => {})}>
            <Text style={[styles.legalLink, { color: colors.primary }]}>
              {t("settings.aboutTerms")}
            </Text>
          </Pressable>
        </View>
      </ScrollView>

      <View
        style={[
          styles.footer,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
            paddingBottom: insets.bottom + 12,
          },
        ]}
      >
        {tier === "pro" ? (
          <View style={styles.subscribedBox}>
            <Feather name="star" size={20} color="#F5B700" />
            <Text style={[styles.subscribedText, { color: colors.foreground }]}>
              You&rsquo;re on Met Pro. Thanks for going all in!
            </Text>
            <Pressable
              onPress={close}
              style={({ pressed }) => [
                styles.cta,
                {
                  backgroundColor: "#1B7A23",
                  opacity: pressed ? 0.85 : 1,
                  marginTop: 6,
                },
              ]}
            >
              <Text style={styles.ctaText}>{t("paywall.doneBtn")}</Text>
            </Pressable>
          </View>
        ) : !isRevenueCatIdentityReady ? (
          <Pressable
            onPress={() => {
              if (hasAuthenticatedAccount && revenueCatIdentityStatus === "error") {
                void retryRevenueCatIdentity();
              }
            }}
            disabled={!hasAuthenticatedAccount || revenueCatIdentityStatus !== "error"}
            testID="paywall-identity-status"
            accessibilityRole="button"
          >
            <Text style={[styles.legal, { color: colors.mutedForeground }]}>
              {!hasAuthenticatedAccount
                ? t("paywall.signInBeforePurchasing")
                : revenueCatIdentityStatus === "error"
                  ? t("paywall.verifyAccountRetry")
                  : t("paywall.verifyingAccount")}
            </Text>
          </Pressable>
        ) : isLoading ? (
          <Text style={[styles.legal, { color: colors.mutedForeground }]}>
            {t("paywall.loadingPlans")}
          </Text>
        ) : !isSubscriptionReady ? (
          <Pressable
            onPress={refetch}
            style={{ alignItems: "center", gap: 4 }}
            testID="paywall-subscription-retry"
            accessibilityRole="button"
          >
            <Text style={[styles.legal, { color: colors.destructive }]}>
              {t("paywall.subscriptionVerifyUnavailable")}
            </Text>
            <Text style={[styles.legal, { color: colors.primary, textDecorationLine: "underline" }]}>
              {t("common.retry")}
            </Text>
          </Pressable>
        ) : !plusOffering && !proOffering ? (
          <Pressable onPress={refetch} style={{ alignItems: "center", gap: 4 }}>
            <Text style={[styles.legal, { color: colors.destructive }]}>
              {t("paywall.plansUnavailable")}
            </Text>
            <Text style={[styles.legal, { color: colors.primary, textDecorationLine: "underline" }]}>
              {t("common.retry")}
            </Text>
          </Pressable>
        ) : (
          <>
            {purchaseError ? (
              <Text style={[styles.errorText, { color: colors.destructive }]}>
                {t("paywall.purchaseFailed")}
              </Text>
            ) : null}

            <Pressable
              onPress={startPurchase}
              disabled={ctaDisabled}
              testID="paywall-purchase-button"
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.cta,
                {
                  backgroundColor:
                    selectedTier === "pro" ? "#1B7A23" : colors.primary,
                  opacity: ctaDisabled ? 0.6 : pressed ? 0.85 : 1,
                },
              ]}
            >
              <Text style={styles.ctaText}>
                {isPurchasing ? t("paywall.purchasing") : ctaLabel}
              </Text>
            </Pressable>

            {restoreFailed ? (
              <Text
                style={[styles.errorText, { color: colors.destructive }]}
                testID="paywall-restore-error"
                accessibilityRole="alert"
              >
                {t("paywall.restoreFailed")}
              </Text>
            ) : null}
            <Pressable
              onPress={() => void handleRestore()}
              disabled={isRestoring || !isRevenueCatIdentityReady}
              testID="paywall-restore-button"
              accessibilityRole="button"
              style={{ alignItems: "center", paddingVertical: 6 }}
            >
              <Text style={[styles.restore, { color: colors.mutedForeground }]}>
                {isRestoring ? t("paywall.restoring") : t("paywall.restore")}
              </Text>
            </Pressable>
          </>
        )}
      </View>

      <Modal
        visible={confirmTest}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmTest(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setConfirmTest(false)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.modalCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Feather name="info" size={24} color={colors.primary} />
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>
              {t("paywall.testTitle")}
            </Text>
            <Text style={[styles.modalSub, { color: colors.mutedForeground }]}>
              {t(
                billing === "yearly"
                  ? selectedTier === "pro"
                    ? "paywall.testBodyYearlyPro"
                    : "paywall.testBodyYearlyPlus"
                  : selectedTier === "pro"
                    ? "paywall.testBodyMonthlyPro"
                    : "paywall.testBodyMonthlyPlus",
              )}
            </Text>
            <View style={{ flexDirection: "row", gap: 10, marginTop: 8 }}>
              <Pressable
                onPress={() => setConfirmTest(false)}
                style={({ pressed }) => [
                  styles.modalBtn,
                  {
                    backgroundColor: colors.muted,
                    borderColor: colors.border,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                <Text
                  style={[styles.modalBtnText, { color: colors.foreground }]}
                >
                  {t("paywall.cancelBtn")}
                </Text>
              </Pressable>
              <Pressable
                onPress={confirmPurchase}
                style={({ pressed }) => [
                  styles.modalBtn,
                  {
                    backgroundColor:
                      selectedTier === "pro" ? "#1B7A23" : colors.primary,
                    borderColor:
                      selectedTier === "pro" ? "#1B7A23" : colors.primary,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Text style={[styles.modalBtnText, { color: "#FFFFFF" }]}>
                  {t("paywall.confirm")}
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function PlanCard({
  label,
  price,
  sub,
  badge,
  selected,
  disabled,
  onPress,
  colors,
  accentColor,
}: {
  label: string;
  price: string;
  sub: string;
  badge: string | null;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
  colors: ColorPalette;
  accentColor: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.planCard,
        {
          backgroundColor: selected ? "rgba(61, 204, 68, 0.10)" : colors.muted,
          borderColor: selected ? accentColor : colors.border,
          borderWidth: selected ? 2 : 1,
          opacity: disabled ? 0.4 : pressed ? 0.85 : 1,
        },
      ]}
    >
      <View style={styles.planHeader}>
        <Text style={[styles.planLabel, { color: colors.foreground }]}>
          {label}
        </Text>
        {badge ? (
          <View style={[styles.badge, { backgroundColor: accentColor }]}>
            <Text style={styles.badgeText}>{badge}</Text>
          </View>
        ) : null}
      </View>
      <Text style={[styles.planPrice, { color: colors.foreground }]}>
        {price}
      </Text>
      <Text style={[styles.planSub, { color: colors.mutedForeground }]}>
        {sub}
      </Text>
    </Pressable>
  );
}

function Cell({
  value,
  colors,
  accent,
}: {
  value: string | true | false;
  colors: ColorPalette;
  accent?: string;
}) {
  if (value === true) {
    return (
      <View style={styles.colTier}>
        <Feather name="check" size={16} color={accent ?? colors.primary} />
      </View>
    );
  }
  if (value === false) {
    return (
      <View style={styles.colTier}>
        <Feather name="x" size={16} color={colors.mutedForeground} />
      </View>
    );
  }
  return (
    <Text
      style={[
        styles.cellText,
        styles.colTier,
        { color: accent ?? colors.foreground },
      ]}
      numberOfLines={1}
    >
      {value}
    </Text>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  hero: {
    paddingHorizontal: 20,
    paddingBottom: 24,
    gap: 8,
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  brandPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  brandPillText: {
    fontFamily: "Inter_700Bold",
    fontSize: 12,
    color: "#14532D",
    letterSpacing: 1,
  },
  heroTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 24,
    color: "#FFFFFF",
    lineHeight: 30,
  },
  heroSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: "rgba(255,255,255,0.9)",
    lineHeight: 19,
  },
  tierToggle: {
    flexDirection: "row",
    padding: 4,
    borderRadius: 24,
    gap: 4,
  },
  tierToggleBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 999,
  },
  tierToggleText: {
    fontFamily: "Inter_700Bold",
    fontSize: 13,
  },
  legal: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    textAlign: "center",
    marginTop: 4,
    lineHeight: 16,
  },
  legalLinks: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    marginTop: 6,
  },
  legalLink: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    textDecorationLine: "underline",
  },
  errorText: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    textAlign: "center",
  },
  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    padding: 16,
    borderTopWidth: 1,
    gap: 10,
  },
  planRow: {
    flexDirection: "row",
    gap: 10,
  },
  planCard: {
    flex: 1,
    padding: 14,
    borderTopLeftRadius: 28,
    borderBottomRightRadius: 20,
    gap: 4,
  },
  planHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  planLabel: { fontFamily: "Inter_700Bold", fontSize: 14 },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  badgeText: {
    color: "#FFFFFF",
    fontFamily: "Inter_700Bold",
    fontSize: 10,
  },
  planPrice: { fontFamily: "Inter_700Bold", fontSize: 20, marginTop: 4 },
  planSub: { fontFamily: "Inter_400Regular", fontSize: 11 },
  cta: {
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
  },
  ctaText: {
    color: "#FFFFFF",
    fontFamily: "Inter_700Bold",
    fontSize: 15,
  },
  restore: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
  },
  subscribedBox: {
    alignItems: "center",
    gap: 8,
    paddingVertical: 6,
  },
  subscribedText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    textAlign: "center",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  modalCard: {
    width: "100%",
    maxWidth: 360,
    padding: 20,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: "center",
    gap: 8,
  },
  modalTitle: { fontFamily: "Inter_700Bold", fontSize: 17 },
  modalSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    textAlign: "center",
    lineHeight: 19,
  },
  modalBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
  },
  modalBtnText: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  tableCard: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
  },
  tableHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: "rgba(0,0,0,0.02)",
  },
  tableHeaderCell: {
    fontFamily: "Inter_700Bold",
    fontSize: 11,
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  tableRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 40,
  },
  colFeature: { flex: 2.4 },
  colTier: { flex: 1, alignItems: "center", textAlign: "center" },
  featureCell: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  featureLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    flex: 1,
    lineHeight: 16,
  },
  cellText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
  },
});

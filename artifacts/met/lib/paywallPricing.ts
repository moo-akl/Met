export type PaywallBilling = "monthly" | "yearly";

type StorePricePackage = {
  product: {
    priceString: string;
  };
};

type TranslatePaywallLabel = (key: string) => string;

export function getStorePriceLabel(
  pkg: StorePricePackage | null,
  billing: PaywallBilling,
  translate: TranslatePaywallLabel,
): { price: string; billingLabel: string; available: boolean } {
  if (!pkg?.product.priceString) {
    return {
      price: translate("paywall.planUnavailable"),
      billingLabel: "",
      available: false,
    };
  }

  return {
    price: pkg.product.priceString,
    billingLabel: translate(
      billing === "yearly"
        ? "paywall.billedYearly"
        : "paywall.billedMonthly",
    ),
    available: true,
  };
}

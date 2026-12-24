import { getStorePriceLabel } from "./paywallPricing";

describe("getStorePriceLabel", () => {
  const translate = jest.fn((key: string) => `localized:${key}`);

  it("uses the exact localized price string returned by the store", () => {
    expect(
      getStorePriceLabel(
        { product: { priceString: "฿1,490.00" } },
        "yearly",
        translate,
      ),
    ).toEqual({
      price: "฿1,490.00",
      billingLabel: "localized:paywall.billedYearly",
      available: true,
    });
  });

  it("shows no fabricated price when the store package is missing", () => {
    expect(getStorePriceLabel(null, "monthly", translate)).toEqual({
      price: "localized:paywall.planUnavailable",
      billingLabel: "",
      available: false,
    });
  });
});

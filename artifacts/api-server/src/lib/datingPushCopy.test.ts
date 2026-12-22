import { describe, expect, it } from "vitest";
import { getDatingPushCopy } from "./datingPushCopy";

describe("getDatingPushCopy", () => {
  it("uses the language portion of regional locales", () => {
    expect(getDatingPushCopy("nearby", "th-TH").title).toContain("Met");
    expect(getDatingPushCopy("like", "es-MX").title).toBe("Le gustas a alguien");
  });

  it("falls back to English for unsupported or empty locales", () => {
    expect(getDatingPushCopy("match", "de-DE")).toEqual(
      getDatingPushCopy("match", "en"),
    );
    expect(getDatingPushCopy("nearby", null).title).toBe(
      "Someone nearby is using Met",
    );
  });
});

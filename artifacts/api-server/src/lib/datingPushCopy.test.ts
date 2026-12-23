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

  it("localizes Dating photo review decisions for every app locale", () => {
    for (const locale of ["ar", "en", "es", "fr", "nl", "pt", "ru", "th", "vi", "zh"]) {
      const approved = getDatingPushCopy("photoVerificationApproved", locale);
      const rejected = getDatingPushCopy("photoVerificationRejected", locale);

      expect(approved.title).toBeTruthy();
      expect(approved.body).toBeTruthy();
      expect(rejected.title).toBeTruthy();
      expect(rejected.body).toBeTruthy();
    }

    expect(getDatingPushCopy("photoVerificationApproved", "th-TH").body)
      .toContain("ผ่านการอนุมัติ");
    expect(getDatingPushCopy("photoVerificationRejected", "es-MX").body)
      .toContain("no fueron aprobadas");
  });
});

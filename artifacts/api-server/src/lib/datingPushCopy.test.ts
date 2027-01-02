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

  it("reminds matched users to end a real-life meeting before leaving a private review", () => {
    const englishMatch = getDatingPushCopy("match", "en");
    expect(englishMatch.body).toContain("If you meet");
    expect(englishMatch.body).toContain("End meeting");
    expect(englishMatch.body).toContain("private review");

    for (const locale of ["ar", "es", "fr", "nl", "pt", "ru", "th", "vi", "zh"]) {
      expect(getDatingPushCopy("match", locale).body).not.toBe(englishMatch.body);
    }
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

import fs from "node:fs";
import path from "node:path";

const onboardingSource = fs.readFileSync(
  path.join(__dirname, "..", "onboarding.tsx"),
  "utf8",
);
const appConfig = JSON.parse(
  fs.readFileSync(path.join(__dirname, "../../app.json"), "utf8"),
) as { expo?: { plugins?: unknown[] } };

describe("signup inline requirements", () => {
  it("shows localized email guidance beside the email field when invalid", () => {
    expect(onboardingSource).toMatch(
      /testID="onboarding-email-input"[\s\S]*?accessibilityHint=\{[\s\S]*?t\("onboarding\.invalidEmailBody"\)/,
    );
    expect(onboardingSource).toMatch(
      /testID="signup-email-requirement"[\s\S]*?t\("onboarding\.invalidEmailBody"\)/,
    );
    expect(onboardingSource).toMatch(
      /if \(!isValidAuthEmail\(email\)\) \{[\s\S]*?if \(authMode !== "signup"\)[\s\S]*?Alert\.alert/,
    );
  });

  it("keeps the localized minimum-password requirement visible during signup", () => {
    expect(onboardingSource).toMatch(
      /testID="signup-password-requirement"[\s\S]*?t\("onboarding\.passwordMinimum"\)/,
    );
    expect(onboardingSource).toMatch(
      /accessibilityHint=\{[\s\S]*?t\("onboarding\.passwordMinimum"\)/,
    );
  });

  it("uses the app green behind a readable login card and splash screen", () => {
    expect(onboardingSource).toMatch(
      /backgroundColor: phase === "auth" \? colors\.brandGreen : colors\.background/,
    );
    expect(onboardingSource).toContain('testID="onboarding-auth-card"');
    expect(onboardingSource).toMatch(
      /styles\.authCard[\s\S]*?backgroundColor: colors\.card/,
    );
    const splashPlugin = appConfig.expo?.plugins?.find(
      (plugin) => Array.isArray(plugin) && plugin[0] === "expo-splash-screen",
    );
    expect(splashPlugin).toEqual(
      expect.arrayContaining([
        "expo-splash-screen",
        expect.objectContaining({ backgroundColor: "#92C977" }),
      ]),
    );
  });
});

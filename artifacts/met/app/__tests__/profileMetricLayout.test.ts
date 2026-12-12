import fs from "node:fs";
import path from "node:path";

const profileSource = fs.readFileSync(
  path.join(__dirname, "..", "(tabs)", "profile.tsx"),
  "utf8",
);
const homeSource = fs.readFileSync(
  path.join(__dirname, "..", "(tabs)", "index.tsx"),
  "utf8",
);
const trophySource = fs.readFileSync(
  path.join(__dirname, "..", "..", "components", "TrophyCase.tsx"),
  "utf8",
);

describe("compact profile and home metrics", () => {
  it("places the three profile circles directly after Edit Profile", () => {
    expect(profileSource.indexOf('t("profile.editProfileBtn")')).toBeLessThan(
      profileSource.indexOf('testID="profile-metric-circles"'),
    );
    expect(profileSource).toContain('testID="profile-trust-score"');
    expect(profileSource).toContain('testID="verified-explorer-progress"');
    expect(trophySource).toContain('testID="profile-rewards-open"');
  });

  it("opens score and Explorer details from the circles instead of showing a static score card", () => {
    expect(profileSource).toContain('onPress={() => setActiveProfileMetric("trustScore")}');
    expect(profileSource).toContain('onPress={() => setActiveProfileMetric("verifiedExplorer")}');
    expect(profileSource).toContain("<ProfileMetricDetailsModal");
    expect(profileSource).toContain('testID="profile-metric-modal-close"');

    const metricSectionStart = profileSource.indexOf('testID="profile-metric-circles"');
    const metricSectionEnd = profileSource.indexOf('tier === "free"', metricSectionStart);
    const metricSection = profileSource.slice(metricSectionStart, metricSectionEnd);
    expect(metricSection).not.toContain("<ReputationRadar");
    expect(profileSource).toContain("showHeading={false}");
  });

  it("opens rewards as a centered popup while keeping the launcher available during loading", () => {
    expect(trophySource).toContain("transparent");
    expect(trophySource).toContain("modalBackdrop");
    expect(trophySource).toContain("modalLoader");
    expect(trophySource).not.toContain('presentationStyle="pageSheet"');
  });

  it("keeps Last Week off the My Rankings home metric", () => {
    const rankingsMetric = homeSource.slice(
      homeSource.indexOf('testID="home-metric-rankings"'),
      homeSource.indexOf("</Pressable>", homeSource.indexOf('testID="home-metric-rankings"')),
    );
    expect(rankingsMetric).toContain('t("home.myRankingsTitle")');
    expect(rankingsMetric).not.toContain("myRankingsSubtitle");
  });
});

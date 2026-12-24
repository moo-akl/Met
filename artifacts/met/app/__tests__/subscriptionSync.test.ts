import fs from "node:fs";
import path from "node:path";

const layoutSource = fs.readFileSync(
  path.join(__dirname, "../_layout.tsx"),
  "utf8",
);
const syncerSource =
  layoutSource.match(/function SubscriptionSyncer\(\)[\s\S]*?return null;\s*}/)?.[0] ??
  "";

describe("RevenueCat subscription server sync", () => {
  it("syncs active accounts and retries after errors", () => {
    expect(syncerSource).toMatch(/api\s*\.syncSubscription\s*\(/);
    expect(syncerSource).toMatch(
      /if \(!authedUid \|\| accountLifecycle\.status !== "active" \|\| !isSubscriptionReady\) return;/,
    );
    expect(syncerSource).toMatch(
      /\{ tier, status: tier === "free" \? "inactive" : "active" \}/,
    );
    expect(syncerSource).toMatch(
      /AppState\.addEventListener\("change"/,
    );
    expect(syncerSource).toMatch(/retryDelays = \[1_500, 5_000, 15_000\]/);
    expect(syncerSource).toMatch(/console\.warn\(/);
    expect(syncerSource).not.toMatch(/catch\(\(\) => \{\}\)/);
  });
});

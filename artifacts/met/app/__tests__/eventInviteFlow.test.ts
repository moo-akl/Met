import fs from "node:fs";
import path from "node:path";

const layoutSource = fs.readFileSync(
  path.join(__dirname, "..", "_layout.tsx"),
  "utf8",
);
const inviteSource = fs.readFileSync(
  path.join(__dirname, "..", "event-invite", "[token].tsx"),
  "utf8",
);
const onboardingSource = fs.readFileSync(
  path.join(__dirname, "..", "onboarding.tsx"),
  "utf8",
);
const eventDetailsSource = fs.readFileSync(
  path.join(__dirname, "..", "event-details", "[eventType]", "[id].tsx"),
  "utf8",
);

describe("event invitation sign-in and passcode flow", () => {
  it("restores a pending invitation before applying the normal profile gate", () => {
    const profileGate = layoutSource.slice(
      layoutSource.indexOf("function ProfileGate()"),
      layoutSource.indexOf("function VenueOwnerLifecycleGate()"),
    );
    expect(profileGate).toMatch(
      /if \(authedUid\)[\s\S]*?await getPendingEventInviteRoute\(\)[\s\S]*?if \(cancelled\) return;[\s\S]*?claimPendingEventInviteRoute\(pendingInviteRoute\)[\s\S]*?router\.replace\(pendingInviteRoute as never\)/,
    );
  });

  it("queues the same invite before either sign-in action", () => {
    expect(
      inviteSource.match(/await setPendingEventInvite\(token\);/g),
    ).toHaveLength(2);
    expect(inviteSource).toMatch(
      /await setPendingEventInvite\(token\);\s*router\.push\("\/onboarding" as never\)/,
    );
  });

  it("shows a pending invite after first sign-in without requiring profile setup first", () => {
    expect(onboardingSource).toMatch(
      /const pendingInviteRoute = await getPendingEventInviteRoute\(\)[\s\S]*?ensureMinimalProfile\(inviteUid, null\)[\s\S]*?claimPendingEventInviteRoute\(pendingInviteRoute\)[\s\S]*?router\.replace\(pendingInviteRoute as never\)/,
    );
  });

  it("shares community activities with the inviter and activity name", () => {
    expect(eventDetailsSource).toMatch(
      /activityInviteShareMessage[\s\S]*?inviter,[\s\S]*?title: event\.title/,
    );
    expect(eventDetailsSource).toMatch(
      /const details = event\.eventType === "member"[\s\S]*?activityInviteMessage/,
    );
  });

  it("re-prompts for a protected invite passcode after sign-in", () => {
    expect(inviteSource).toMatch(
      /setRequiresPasscode\(result\.requiresPasscode\)/,
    );
    expect(inviteSource).toMatch(
      /passcode:\s*enteredPasscode\.trim\(\)/,
    );
    expect(inviteSource).toMatch(
      /requiresPasscode \? \{ passcode: passcode\.trim\(\) \} : \{\}/,
    );
    expect(inviteSource).toContain(") : requiresPasscode ? (");
  });

  it("opens the correct event screen after RSVP or a Hangout join request", () => {
    expect(inviteSource).toContain(
      "router.replace(`/event-details/${event.eventType}/${event.id}` as never)",
    );
    expect(inviteSource).toContain(
      "router.replace(`/event-details/member/${event.id}` as never)",
    );
  });
});

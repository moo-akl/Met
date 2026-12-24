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
const communityEventSource = fs.readFileSync(
  path.join(__dirname, "..", "..", "components", "CommunityEventForm.tsx"),
  "utf8",
);

describe("event invitation sign-in and passcode flow", () => {
  it("restores a pending invitation before applying the normal profile gate", () => {
    const profileGate = layoutSource.slice(
      layoutSource.indexOf("function ProfileGate()"),
      layoutSource.indexOf("function VenueOwnerLifecycleGate()"),
    );
    expect(profileGate).toMatch(
      /if \(authedUid && !pathname\.startsWith\("\/onboarding"\)\) \{[\s\S]*?await getPendingEventInviteRoute\(\)[\s\S]*?if \(cancelled\) return;[\s\S]*?claimPendingEventInviteRoute\(pendingInviteRoute\)[\s\S]*?router\.replace\(pendingInviteRoute as never\)/,
    );
  });

  it("restores the invite for returning users and guards delayed onboarding redirects", () => {
    expect(layoutSource).toMatch(
      /if \(authedUid && !pathname\.startsWith\("\/onboarding"\)\) \{\s*const pendingInviteRoute/,
    );
    const restoreProfile = onboardingSource.slice(
      onboardingSource.indexOf("const tryRestoreExistingProfile"),
      onboardingSource.indexOf("const goToProfileSetup"),
    );
    expect(restoreProfile).toMatch(
      /const pendingInviteRoute = await getPendingEventInviteRoute\(\)[\s\S]*?claimPendingEventInviteRoute\(pendingInviteRoute\)[\s\S]*?replaceFromOnboarding\(pendingInviteRoute\)[\s\S]*?replaceFromOnboarding\("\/\(tabs\)"\)/,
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
      /const pendingInviteRoute = await getPendingEventInviteRoute\(\)[\s\S]*?ensureMinimalProfile\(inviteUid, null\)[\s\S]*?claimPendingEventInviteRoute\(pendingInviteRoute\)[\s\S]*?replaceFromOnboarding\(pendingInviteRoute\)/,
    );
  });

  it("does not let a stale onboarding callback replace an already-open invite", () => {
    expect(onboardingSource).toContain("const pathnameRef = useRef(pathname)");
    expect(onboardingSource).toMatch(
      /const replaceFromOnboarding = \(href: string\): boolean => \{\s*if \(!isOnboardingRouteActive\(pathnameRef\.current\)\) return false;[\s\S]*?router\.replace\(href as never\)/,
    );
    expect(onboardingSource).toMatch(
      /replaceFromOnboarding\(\s*permissionsCompleted \? "\/\(tabs\)" : "\/permissions",?\s*\)/,
    );
  });

  it("captures public event-detail links before sign-in and restores them afterward", () => {
    expect(layoutSource).toMatch(
      /!authedUid && pathname\.startsWith\("\/event-details\/"\)[\s\S]*?setPendingEventDetailsRoute\(pathname\)/,
    );
    expect(onboardingSource).toMatch(
      /getPendingEventInviteRoute\(\)[\s\S]*?claimPendingEventInviteRoute\(pendingInviteRoute\)[\s\S]*?replaceFromOnboarding\(pendingInviteRoute\)/,
    );
  });

  it("shares personal invitation copy with the activity name and compact link", () => {
    expect(eventDetailsSource).toMatch(
      /activityInviteShareMessage[\s\S]*?inviter,[\s\S]*?title: event\.title/,
    );
    expect(eventDetailsSource).toContain("buildEventInviteShareContent(invitationMessage, shareUrl, shareTitle)");
    expect(eventDetailsSource).toMatch(/await Share\.share\(/);
    expect(eventDetailsSource).not.toContain("versionedUrl");
    expect(communityEventSource).toContain("profile?.name?.trim()");
    expect(communityEventSource).toContain("link.url");
  });

  it("automatically accepts authenticated invitations and opens the plan", () => {
    expect(inviteSource).toContain("const automaticResponseKey = useRef<string | null>(null)");
    expect(inviteSource).toMatch(
      /if \(event\.joinApprovalRequired\) \{\s*void requestToJoin\(\);\s*\} else \{\s*void submitRsvp\("going"\);\s*\}/,
    );
    expect(inviteSource).toContain(
      "getGetEventDetailsQueryKey(target.eventType, target.id)",
    );
    expect(inviteSource).toContain(
      "router.replace(\n      `/event-details/${target.eventType}/${target.id}?returnToHome=1` as never",
    );
    expect(eventDetailsSource).toMatch(
      /returnToHome\?: string \| string\[\];[\s\S]*?if \(returnToHome\) \{\s*router\.replace\("\/\(tabs\)" as never\)/,
    );
  });

  it("keeps passcode checks before automatic RSVP and preserves host approval", () => {
    expect(inviteSource).toMatch(/if \(!authedUid \|\| !event \|\| loading \|\| requiresPasscode\) return;/);
    expect(inviteSource).toMatch(
      /if \(event\.joinApprovalRequired\) \{\s*void requestToJoin\(\);/,
    );
    expect(inviteSource).toContain(
      "passcode: passcode.trim()",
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
      "await openEventDetails(event)",
    );
    expect(inviteSource).toContain(
      "getGetEventDetailsQueryKey(target.eventType, target.id)",
    );
  });
});

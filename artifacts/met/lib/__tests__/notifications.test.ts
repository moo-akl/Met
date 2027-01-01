/**
 * Tests for the notification tap routing and listener dedup logic.
 *
 * Covers:
 * - routeNotifTap: each notification type maps to the correct router.push path
 * - routeNotifTap: venue-owner decisions route to the correct recovery screen
 * - routeNotifTap: missing uid fields → returns false, push not called
 * - setupNotificationListeners: foreground tap fires onTap with correct data
 * - setupNotificationListeners: cold-start tap fires onTap with correct data
 * - setupNotificationListeners: dedup prevents double-fire for the same id
 * - setupNotificationListeners: shared tappedIds set is populated so the
 *   foreground banner listener can skip already-tapped notifications
 */

jest.mock("expo-notifications", () => ({
  addNotificationResponseReceivedListener: jest.fn(),
  getLastNotificationResponseAsync: jest.fn(),
  getPermissionsAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn().mockResolvedValue("foreground-local-id"),
}));

// Variables prefixed with "mock" are allowed to be referenced inside jest.mock
// factories even after hoisting (babel-plugin-jest-hoist exception).
// Using a getter so Babel's _interopRequireWildcard copies the descriptor, not
// the value, into the namespace — mutations made in tests propagate at call time.
// eslint-disable-next-line no-var
var mockIsDevice = true;

jest.mock("expo-device", () => ({
  get isDevice() {
    return mockIsDevice;
  },
}));

// eslint-disable-next-line no-var
var mockGetToken = jest.fn();
var mockOnMessage = jest.fn().mockReturnValue(jest.fn());

jest.mock("@react-native-firebase/messaging", () => {
  return {
    getMessaging: jest.fn(() => ({})),
    getToken: (...args: unknown[]) => mockGetToken(...args),
    onMessage: (...args: unknown[]) => mockOnMessage(...args),
  };
});

jest.mock("../storage", () => ({
  loadPushToken: jest.fn().mockResolvedValue(null),
  savePushToken: jest.fn().mockResolvedValue(undefined),
  loadLastProcessedNotifId: jest.fn().mockResolvedValue(null),
  saveLastProcessedNotifId: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("../api/client", () => ({
  __esModule: true,
  api: {
    registerPushToken: jest.fn().mockResolvedValue(undefined),
  },
}));

import * as Notifications from "expo-notifications";
import {
  NotifData,
  registerAndUploadPushToken,
  registerForPushTokenAsync,
  routeNotifTap,
  setupNotificationListeners,
} from "../notifications";
import {
  loadLastProcessedNotifId,
  saveLastProcessedNotifId,
  savePushToken,
} from "../storage";

/**
 * Flush all pending microtasks and one macro-task tick so that async
 * cold-start handlers (which do multiple awaits internally) settle fully
 * before assertions run.
 */
const flushPromises = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 0));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeResponse(id: string, data: Record<string, unknown>) {
  return {
    notification: {
      request: {
        identifier: id,
        content: { data },
      },
    },
  };
}

/** Returns the listener callback that was passed to addNotificationResponseReceivedListener */
function capturedForegroundListener() {
  return (Notifications.addNotificationResponseReceivedListener as jest.Mock).mock
    .calls[0][0] as (response: ReturnType<typeof makeResponse>) => void;
}

// ---------------------------------------------------------------------------
// routeNotifTap — routing logic
// ---------------------------------------------------------------------------

describe("routeNotifTap", () => {
  let push: jest.Mock;

  beforeEach(() => {
    push = jest.fn();
  });

  it("routes chat_message to /chat/<chatPeerUid>", () => {
    const data: NotifData = { type: "chat_message", chatPeerUid: "user-abc" };
    const result = routeNotifTap(data, { push });
    expect(result).toBe(true);
    expect(push).toHaveBeenCalledWith("/chat/user-abc");
  });

  it("routes Dating chat notifications to the Dating-only chat", () => {
    const result = routeNotifTap(
      { type: "chat_message", chatPeerUid: "user-abc", chatType: "dating" },
      { push },
    );
    expect(result).toBe(true);
    expect(push).toHaveBeenCalledWith("/dating-chat/user-abc");
  });

  it("routes new Dating match notifications to the Dating chat", () => {
    const result = routeNotifTap(
      { type: "dating_match", chatPeerUid: "user-abc" },
      { push },
    );
    expect(result).toBe(true);
    expect(push).toHaveBeenCalledWith("/dating-chat/user-abc");
  });

  it("opens the Likes You panel for Dating like notifications", () => {
    const result = routeNotifTap({ type: "dating_like" }, { push });
    expect(result).toBe(true);
    expect(push).toHaveBeenCalledWith("/(tabs)/dating?open=likes");
  });

  it("opens Dating discovery for nearby Dating notifications", () => {
    const result = routeNotifTap({ type: "dating_nearby" }, { push });
    expect(result).toBe(true);
    expect(push).toHaveBeenCalledWith("/(tabs)/dating");
  });

  it("opens the Dating settings review status for verification decisions", () => {
    const result = routeNotifTap(
      { type: "dating_photo_verification_decision" },
      { push },
    );
    expect(result).toBe(true);
    expect(push).toHaveBeenCalledWith(
      "/(tabs)/dating?openSettings=photoVerification",
    );
  });

  it("opens Dating settings for government-ID review decisions", () => {
    const result = routeNotifTap(
      { type: "dating_government_id_verification_decision" },
      { push },
    );
    expect(result).toBe(true);
    expect(push).toHaveBeenCalledWith(
      "/(tabs)/dating?openSettings=governmentIdVerification",
    );
  });

  it.each(["dating_match", "chat_message"] as const)(
    "shows an unavailable state when a %s notification has no safe Dating target",
    (type) => {
      const result = routeNotifTap(
        type === "dating_match"
          ? { type }
          : { type, chatType: "dating" },
        { push },
      );
      expect(result).toBe(true);
      expect(push).toHaveBeenCalledWith(
        "/(tabs)/dating?notificationStatus=unavailable",
      );
    },
  );

  it("routes account removal reminders through sign-in without trusting account data", () => {
    const result = routeNotifTap({
      type: "account_deletion_reminder",
      fromUid: "untrusted-uid",
    }, { push });
    expect(result).toBe(true);
    expect(push).toHaveBeenCalledWith("/onboarding");
  });

  it("routes venue event notifications to the event detail screen", () => {
    const result = routeNotifTap({
      type: "venue_event_notification",
      eventType: "venue",
      eventId: "42",
    }, { push });
    expect(result).toBe(true);
    expect(push).toHaveBeenCalledWith("/event-details/venue/42");
  });

  it.each(["member", "venue"] as const)(
    "routes %s invitations to their event details",
    (eventType) => {
      expect(routeNotifTap({
        type: "event_invitation",
        eventType,
        eventId: "42",
      }, { push })).toBe(true);
      expect(push).toHaveBeenCalledWith(`/event-details/${eventType}/42`);
    },
  );

  it("routes event plan messages to the matching group chat", () => {
    const result = routeNotifTap({
      type: "event_plan_message",
      eventId: "42",
      eventType: "member",
    }, { push });
    expect(result).toBe(true);
    expect(push).toHaveBeenCalledWith("/event-chat/42");
  });

  it("routes hangout join requests to host request management", () => {
    const result = routeNotifTap({
      type: "hangout_join_request",
      eventType: "member",
      eventId: "42",
    }, { push });
    expect(result).toBe(true);
    expect(push).toHaveBeenCalledWith(
      "/event-attendees/member/42?joinApprovalRequired=true",
    );
  });

  it.each(["accepted", "declined"] as const)(
    "routes a hangout join %s update to its next screen",
    (requestStatus) => {
      const result = routeNotifTap({
        type: "hangout_join_decision",
        eventType: "member",
        eventId: "42",
        requestStatus,
      }, { push });
      expect(result).toBe(true);
      expect(push).toHaveBeenCalledWith(
        requestStatus === "accepted"
          ? "/event-chat/42"
          : "/event-details/member/42",
      );
    },
  );

  it("routes hangout updates to the group chat", () => {
    expect(routeNotifTap({
      type: "hangout_updated",
      eventType: "member",
      eventId: "42",
    }, { push })).toBe(true);
    expect(push).toHaveBeenCalledWith("/event-chat/42");
  });

  it("routes completed Hangout rating prompts to that Hangout's details", () => {
    expect(routeNotifTap({
      type: "hangout_host_rating_prompt",
      eventType: "member",
      eventId: "42",
    }, { push })).toBe(true);
    expect(push).toHaveBeenCalledWith("/event-details/member/42");
  });

  it("routes hangout cancellations to the plans list", () => {
    expect(routeNotifTap({
      type: "hangout_cancelled",
      eventType: "member",
      eventId: "42",
    }, { push })).toBe(true);
    expect(push).toHaveBeenCalledWith("/plans");
  });

  it("rejects invalid hangout join notification routes", () => {
    expect(routeNotifTap({
      type: "hangout_join_request",
      eventType: "venue",
      eventId: "42",
    }, { push })).toBe(false);
    expect(routeNotifTap({
      type: "hangout_join_decision",
      eventType: "member",
      eventId: "42",
      requestStatus: "pending" as "accepted" | "declined",
    }, { push })).toBe(false);
    expect(routeNotifTap({
      type: "hangout_join_request",
      eventType: "member",
      eventId: "42/other",
    }, { push })).toBe(false);
    expect(routeNotifTap({
      type: "hangout_host_rating_prompt",
      eventType: "venue",
      eventId: "42",
    }, { push })).toBe(false);
    expect(push).not.toHaveBeenCalled();
  });

  it.each(["venue", "member"] as const)(
    "routes a local reminder for a %s event to its details",
    (eventType) => {
      const result = routeNotifTap({
        type: "event_reminder",
        eventType,
        eventId: "42",
      }, { push });
      expect(result).toBe(true);
      expect(push).toHaveBeenCalledWith(`/event-details/${eventType}/42`);
    },
  );

  it("rejects local reminder payloads without a valid event reference", () => {
    expect(routeNotifTap({
      type: "event_reminder",
      eventType: "member",
      eventId: "0",
    }, { push })).toBe(false);
    expect(routeNotifTap({
      type: "event_reminder",
      eventId: "42",
    }, { push })).toBe(false);
    expect(push).not.toHaveBeenCalled();
  });

  it.each([undefined, "", "0", "42/other", "9007199254740992"])(
    "rejects an invalid event plan message route id (%s)",
    (eventId) => {
      const result = routeNotifTap({
        type: "event_plan_message",
        eventId,
      }, { push });
      expect(result).toBe(false);
      expect(push).not.toHaveBeenCalled();
    },
  );

  it("does not route a venue event notification without an authorized event type and id", () => {
    expect(routeNotifTap({
      type: "venue_event_notification",
      eventId: "42",
    }, { push })).toBe(false);
    expect(push).not.toHaveBeenCalled();
  });

  it("routes reveal_accepted to the notification-verified connection route", () => {
    const data: NotifData = { type: "reveal_accepted", fromUid: "user-xyz" };
    const result = routeNotifTap(data, { push });
    expect(result).toBe(true);
    expect(push).toHaveBeenCalledWith(
      "/connection/user-xyz?fromNotification=1",
    );
  });

  it("routes encounter to the notification-verified encounter route", () => {
    const data: NotifData = { type: "encounter", encounterId: "enc-123" };
    const result = routeNotifTap(data, { push });
    expect(result).toBe(true);
    expect(push).toHaveBeenCalledWith(
      "/encounter/enc-123?fromNotification=1&promptMeetingReview=1",
    );
  });

  it("routes reveal_request to /encounter/<fromUid> when encounterId absent", () => {
    const data: NotifData = { type: "reveal_request", fromUid: "user-req" };
    const result = routeNotifTap(data, { push });
    expect(result).toBe(true);
    expect(push).toHaveBeenCalledWith(
      "/encounter/user-req?fromNotification=1",
    );
  });

  it("does not route unknown notification types to an encounter screen", () => {
    const data = { type: "unknown", encounterId: "enc-999" } as NotifData;
    const result = routeNotifTap(data, { push });
    expect(result).toBe(false);
    expect(push).not.toHaveBeenCalled();
  });

  it("prefers encounterId over fromUid for encounter fallback", () => {
    const data: NotifData = { type: "encounter", encounterId: "enc-id", fromUid: "from-id" };
    routeNotifTap(data, { push });
    expect(push).toHaveBeenCalledWith(
      "/encounter/enc-id?fromNotification=1&promptMeetingReview=1",
    );
  });

  it("does not prompt for a profile-view notification that only has fromUid", () => {
    routeNotifTap({ type: "encounter", fromUid: "profile-viewer" }, { push });
    expect(push).toHaveBeenCalledWith(
      "/encounter/profile-viewer?fromNotification=1",
    );
  });

  it("routes a re-encounter notification to a verified connection screen", () => {
    expect(routeNotifTap({
      type: "reencounter",
      encounterId: "peer-id",
    }, { push })).toBe(true);
    expect(push).toHaveBeenCalledWith(
      "/connection/peer-id?fromNotification=1&promptMeetingReview=1",
    );
  });

  it.each([
    ["crown_defense", { placeId: "place-1" }, "/leaderboard/place-1"],
    ["venue_reward_winner", { placeId: "place-1" }, "/venue/place-1"],
    [
      "venue_reward_owner_notification",
      { rewardId: "123", winnerUid: "peer-1" },
      "/venue-owner/rewards/123",
    ],
    ["weekly_recap", {}, "/(tabs)/profile"],
  ] as const)("routes %s to its relevant screen", (type, payload, path) => {
    expect(routeNotifTap({ type, ...payload }, { push })).toBe(true);
    expect(push).toHaveBeenCalledWith(path);
  });

  it("rejects malformed reward and ranking payloads", () => {
    expect(routeNotifTap({
      type: "venue_reward_owner_notification",
      rewardId: "1/other",
    }, { push })).toBe(false);
    expect(routeNotifTap({ type: "venue_reward_winner" }, { push })).toBe(false);
    expect(routeNotifTap({ type: "crown_defense" }, { push })).toBe(false);
    expect(push).not.toHaveBeenCalled();
  });

  it.each([
    ["venue_owner_approved", "/venue-owner"],
    ["venue_owner_rejected", "/venue-owner"],
    ["venue_owner_changes_requested", "/venue-owner"],
    ["venue_owner_withdrawn", "/venue-owner"],
  ] as const)("routes %s to %s", (type, path) => {
    const result = routeNotifTap({ type, placeId: "google-place-1" }, { push });
    expect(result).toBe(true);
    expect(push).toHaveBeenCalledWith(path);
  });

  it("returns false and does not push when chat_message has no chatPeerUid", () => {
    const data: NotifData = { type: "chat_message" };
    const result = routeNotifTap(data, { push });
    expect(result).toBe(false);
    expect(push).not.toHaveBeenCalled();
  });

  it("returns false and does not push when reveal_accepted has no fromUid", () => {
    const data: NotifData = { type: "reveal_accepted" };
    const result = routeNotifTap(data, { push });
    expect(result).toBe(false);
    expect(push).not.toHaveBeenCalled();
  });

  it("returns false and does not push when encounter payload has no uid fields", () => {
    const data: NotifData = { type: "encounter" };
    const result = routeNotifTap(data, { push });
    expect(result).toBe(false);
    expect(push).not.toHaveBeenCalled();
  });

  it("returns false and does not push for empty payload", () => {
    const result = routeNotifTap({}, { push });
    expect(result).toBe(false);
    expect(push).not.toHaveBeenCalled();
  });

  it("does not fall through a venue-owner decision notification to encounter routing", () => {
    const result = routeNotifTap({ type: "venue_owner_rejected" }, { push });
    expect(result).toBe(true);
    expect(push).toHaveBeenCalledTimes(1);
    expect(push).not.toHaveBeenCalledWith(expect.stringContaining("/encounter/"));
  });
});

// ---------------------------------------------------------------------------
// setupNotificationListeners — listener wiring and dedup
// ---------------------------------------------------------------------------

describe("setupNotificationListeners", () => {
  let removeMock: jest.Mock;

  beforeEach(() => {
    removeMock = jest.fn();
    (Notifications.addNotificationResponseReceivedListener as jest.Mock).mockReturnValue({
      remove: removeMock,
    });
    (Notifications.getLastNotificationResponseAsync as jest.Mock).mockResolvedValue(null);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  // -------------------------------------------------------------------------
  // Foreground tap
  // -------------------------------------------------------------------------

  it.each([
    [
      "chat messages",
      { type: "chat_message", chatPeerUid: "peer-1" },
    ],
    ["Dating likes", { type: "dating_like" }],
    ["nearby Dating alerts", { type: "dating_nearby" }],
    ["Dating matches", { type: "dating_match", chatPeerUid: "peer-1" }],
    [
      "Dating chat messages",
      { type: "chat_message", chatPeerUid: "peer-1", chatType: "dating" },
    ],
    [
      "Hangout join requests",
      { type: "hangout_join_request", eventId: "42", eventType: "member" },
    ],
  ])("presents foreground FCM %s as a local notification", async (_label, data) => {
    setupNotificationListeners(jest.fn());
    const handler = mockOnMessage.mock.calls[0]?.[1] as
      | ((message: {
          notification?: { title?: string; body?: string };
          data?: Record<string, string>;
        }) => Promise<void>)
      | undefined;

    expect(handler).toBeDefined();
    await handler!({
      notification: { title: "New activity", body: "Open Met to review." },
      data,
    });

    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith({
      content: {
        title: "New activity",
        body: "Open Met to review.",
        data: { ...data, foregroundFcmNotification: "true" },
        sound: "default",
      },
      trigger: null,
    });
  });

  it("foreground tap — calls onTap with chat_message data", () => {
    const onTap = jest.fn();
    setupNotificationListeners(onTap);

    const listener = capturedForegroundListener();
    listener(makeResponse("notif-1", { type: "chat_message", chatPeerUid: "peer-1" }));

    expect(onTap).toHaveBeenCalledTimes(1);
    expect(onTap).toHaveBeenCalledWith(
      expect.objectContaining({ type: "chat_message", chatPeerUid: "peer-1" }),
      "notif-1",
    );
  });

  it("foreground tap — calls onTap with reveal_accepted data", () => {
    const onTap = jest.fn();
    setupNotificationListeners(onTap);

    capturedForegroundListener()(
      makeResponse("notif-2", { type: "reveal_accepted", fromUid: "user-a" }),
    );

    expect(onTap).toHaveBeenCalledWith(
      expect.objectContaining({ type: "reveal_accepted", fromUid: "user-a" }),
      "notif-2",
    );
  });

  it("foreground tap — calls onTap with encounter data", () => {
    const onTap = jest.fn();
    setupNotificationListeners(onTap);

    capturedForegroundListener()(
      makeResponse("notif-3", { type: "encounter", encounterId: "enc-42" }),
    );

    expect(onTap).toHaveBeenCalledWith(
      expect.objectContaining({ type: "encounter", encounterId: "enc-42" }),
      "notif-3",
    );
  });

  it("foreground tap — calls onTap with an approved venue decision", () => {
    const onTap = jest.fn();
    setupNotificationListeners(onTap);

    capturedForegroundListener()(
      makeResponse("venue-approved-1", {
        type: "venue_owner_approved",
        placeId: "google-place-1",
      }),
    );

    expect(onTap).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "venue_owner_approved",
        placeId: "google-place-1",
      }),
      "venue-approved-1",
    );
  });

  it.each([
    ["Dating likes", { type: "dating_like" }, "/(tabs)/dating?open=likes"],
    ["nearby Dating alerts", { type: "dating_nearby" }, "/(tabs)/dating"],
    [
      "Dating matches",
      { type: "dating_match", chatPeerUid: "peer-warm" },
      "/dating-chat/peer-warm",
    ],
    [
      "Dating chat messages",
      { type: "chat_message", chatPeerUid: "peer-warm", chatType: "dating" },
      "/dating-chat/peer-warm",
    ],
  ] as const)(
    "foreground Dating notification tap routes %s to its destination",
    (_label, data, expectedPath) => {
      const push = jest.fn();
      const onTap = (payload: NotifData) => routeNotifTap(payload, { push });

      setupNotificationListeners(onTap);
      capturedForegroundListener()(makeResponse("dating-warm-start", data));

      expect(push).toHaveBeenCalledWith(expectedPath);
    },
  );

  // -------------------------------------------------------------------------
  // Cold-start tap
  // -------------------------------------------------------------------------

  it("cold-start tap — calls onTap with chat_message data", async () => {
    (Notifications.getLastNotificationResponseAsync as jest.Mock).mockResolvedValue(
      makeResponse("cold-1", { type: "chat_message", chatPeerUid: "peer-cold" }),
    );

    const onTap = jest.fn();
    setupNotificationListeners(onTap);

    await flushPromises();

    expect(onTap).toHaveBeenCalledTimes(1);
    expect(onTap).toHaveBeenCalledWith(
      expect.objectContaining({ type: "chat_message", chatPeerUid: "peer-cold" }),
      "cold-1",
    );
  });

  it("waits for the consumer to persist a cold-start tap before marking it processed", async () => {
    let finishQueueing!: () => void;
    const queued = new Promise<void>((resolve) => {
      finishQueueing = resolve;
    });
    (Notifications.getLastNotificationResponseAsync as jest.Mock).mockResolvedValue(
      makeResponse("cold-queued-1", {
        type: "dating_match",
        chatPeerUid: "peer",
      }),
    );

    const onTap = jest.fn(() => queued);
    setupNotificationListeners(onTap);
    await flushPromises();

    expect(onTap).toHaveBeenCalledWith(
      { type: "dating_match", chatPeerUid: "peer" },
      "cold-queued-1",
    );
    expect(saveLastProcessedNotifId).not.toHaveBeenCalled();

    finishQueueing();
    await flushPromises();
    expect(saveLastProcessedNotifId).toHaveBeenCalledWith("cold-queued-1");
  });

  it.each([
    [
      "Dating likes",
      { type: "dating_like" },
      "/(tabs)/dating?open=likes",
    ],
    [
      "nearby Dating alerts",
      { type: "dating_nearby" },
      "/(tabs)/dating",
    ],
    [
      "Dating matches",
      { type: "dating_match", chatPeerUid: "peer-cold" },
      "/dating-chat/peer-cold",
    ],
    [
      "Dating chat messages",
      { type: "chat_message", chatPeerUid: "peer-cold", chatType: "dating" },
      "/dating-chat/peer-cold",
    ],
  ] as const)(
    "cold-start Dating notification tap routes %s to its destination",
    async (_label, data, expectedPath) => {
      (Notifications.getLastNotificationResponseAsync as jest.Mock).mockResolvedValue(
        makeResponse("dating-cold-start", data),
      );
      const push = jest.fn();
      const onTap = (payload: NotifData) => routeNotifTap(payload, { push });

      setupNotificationListeners(onTap);
      await flushPromises();

      expect(push).toHaveBeenCalledWith(expectedPath);
    },
  );

  it("cold-start tap — calls onTap with reveal_accepted data", async () => {
    (Notifications.getLastNotificationResponseAsync as jest.Mock).mockResolvedValue(
      makeResponse("cold-2", { type: "reveal_accepted", fromUid: "user-cold" }),
    );

    const onTap = jest.fn();
    setupNotificationListeners(onTap);

    await flushPromises();

    expect(onTap).toHaveBeenCalledWith(
      expect.objectContaining({ type: "reveal_accepted", fromUid: "user-cold" }),
      "cold-2",
    );
  });

  it("cold-start tap — calls onTap with encounter data", async () => {
    (Notifications.getLastNotificationResponseAsync as jest.Mock).mockResolvedValue(
      makeResponse("cold-3", { type: "encounter", encounterId: "enc-cold" }),
    );

    const onTap = jest.fn();
    setupNotificationListeners(onTap);

    await flushPromises();

    expect(onTap).toHaveBeenCalledWith(
      expect.objectContaining({ type: "encounter", encounterId: "enc-cold" }),
      "cold-3",
    );
  });

  it("cold-start tap — calls onTap with a rejected venue decision", async () => {
    (Notifications.getLastNotificationResponseAsync as jest.Mock).mockResolvedValue(
      makeResponse("venue-rejected-cold", {
        type: "venue_owner_rejected",
        placeId: "google-place-1",
      }),
    );

    const onTap = jest.fn();
    setupNotificationListeners(onTap);

    await flushPromises();

    expect(onTap).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "venue_owner_rejected",
        placeId: "google-place-1",
      }),
      "venue-rejected-cold",
    );
  });

  it("cold-start tap — does nothing when getLastNotificationResponseAsync resolves null", async () => {
    (Notifications.getLastNotificationResponseAsync as jest.Mock).mockResolvedValue(null);

    const onTap = jest.fn();
    setupNotificationListeners(onTap);

    await flushPromises();

    expect(onTap).not.toHaveBeenCalled();
  });

  // -------------------------------------------------------------------------
  // Dedup: same notification ID should only fire onTap once
  // -------------------------------------------------------------------------

  it("dedup — cold-start and foreground listener do not both fire for the same id", async () => {
    const sharedId = "dedup-notif-1";
    const data = { type: "chat_message", chatPeerUid: "dup-peer" };

    (Notifications.getLastNotificationResponseAsync as jest.Mock).mockResolvedValue(
      makeResponse(sharedId, data),
    );

    const onTap = jest.fn();
    setupNotificationListeners(onTap);

    // Cold-start fires first
    await flushPromises();
    expect(onTap).toHaveBeenCalledTimes(1);

    // Foreground listener fires for the same notification id
    capturedForegroundListener()(makeResponse(sharedId, data));

    // onTap must NOT be called a second time
    expect(onTap).toHaveBeenCalledTimes(1);
  });

  it("dedup — foreground listener fires first, cold-start does not double-fire", async () => {
    const sharedId = "dedup-notif-2";
    const data = { type: "reveal_accepted", fromUid: "dup-user" };

    (Notifications.getLastNotificationResponseAsync as jest.Mock).mockResolvedValue(
      makeResponse(sharedId, data),
    );

    const onTap = jest.fn();
    setupNotificationListeners(onTap);

    // Foreground listener fires first (before the promise resolves)
    capturedForegroundListener()(makeResponse(sharedId, data));
    expect(onTap).toHaveBeenCalledTimes(1);

    // Cold-start promise resolves — same id should be skipped
    await flushPromises();
    expect(onTap).toHaveBeenCalledTimes(1);
  });

  it("dedup — different notification ids each fire onTap independently", async () => {
    const onTap = jest.fn();
    setupNotificationListeners(onTap);

    capturedForegroundListener()(
      makeResponse("id-A", { type: "chat_message", chatPeerUid: "peer-a" }),
    );
    capturedForegroundListener()(
      makeResponse("id-B", { type: "chat_message", chatPeerUid: "peer-b" }),
    );

    expect(onTap).toHaveBeenCalledTimes(2);
  });

  // -------------------------------------------------------------------------
  // Shared tappedIds set — banner suppression
  // -------------------------------------------------------------------------

  it("adds the notification id to the shared tappedIds set on foreground tap", () => {
    const tappedIds = new Set<string>();
    const onTap = jest.fn();
    setupNotificationListeners(onTap, tappedIds);

    capturedForegroundListener()(
      makeResponse("tap-id-1", { type: "chat_message", chatPeerUid: "peer-x" }),
    );

    expect(tappedIds.has("tap-id-1")).toBe(true);
  });

  it("adds the notification id to the shared tappedIds set on cold-start tap", async () => {
    const tappedIds = new Set<string>();
    (Notifications.getLastNotificationResponseAsync as jest.Mock).mockResolvedValue(
      makeResponse("cold-tap-id", { type: "encounter", encounterId: "enc-x" }),
    );

    const onTap = jest.fn();
    setupNotificationListeners(onTap, tappedIds);

    await flushPromises();

    expect(tappedIds.has("cold-tap-id")).toBe(true);
  });

  it("shared tappedIds prevents banner listener seeing an already-tapped id", () => {
    const tappedIds = new Set<string>();
    const onTap = jest.fn();
    setupNotificationListeners(onTap, tappedIds);

    // Simulate tap listener firing and marking the id
    capturedForegroundListener()(
      makeResponse("tap-id-banner", { type: "chat_message", chatPeerUid: "peer-y" }),
    );

    // The banner listener would check tappedIds before showing
    expect(tappedIds.has("tap-id-banner")).toBe(true);
    // onTap was called once (routing), but the banner should be suppressed by the set
    expect(onTap).toHaveBeenCalledTimes(1);
  });

  // -------------------------------------------------------------------------
  // AsyncStorage cross-session dedup (Android cold-start replay prevention)
  // -------------------------------------------------------------------------

  it("cold-start — skips dispatch when persisted last-processed id matches the response id", async () => {
    const staleId = "stale-notif-id";
    (Notifications.getLastNotificationResponseAsync as jest.Mock).mockResolvedValue(
      makeResponse(staleId, { type: "encounter", encounterId: "enc-stale" }),
    );
    // Simulate the previous session having already processed this notification
    (loadLastProcessedNotifId as jest.Mock).mockResolvedValue(staleId);

    const onTap = jest.fn();
    setupNotificationListeners(onTap);

    await flushPromises();

    expect(onTap).not.toHaveBeenCalled();
  });

  it("cold-start — dispatches and persists the id when it does not match the stored id", async () => {
    const newId = "fresh-notif-id";
    (Notifications.getLastNotificationResponseAsync as jest.Mock).mockResolvedValue(
      makeResponse(newId, { type: "chat_message", chatPeerUid: "peer-new" }),
    );
    (loadLastProcessedNotifId as jest.Mock).mockResolvedValue("some-old-notif-id");

    const onTap = jest.fn();
    setupNotificationListeners(onTap);

    await flushPromises();

    expect(onTap).toHaveBeenCalledTimes(1);
    expect(onTap).toHaveBeenCalledWith(
      expect.objectContaining({ type: "chat_message", chatPeerUid: "peer-new" }),
      newId,
    );
    expect(saveLastProcessedNotifId).toHaveBeenCalledWith(newId);
  });

  it("cold-start — dispatches and persists the id when AsyncStorage has no stored id yet", async () => {
    const freshId = "very-first-cold-start";
    (Notifications.getLastNotificationResponseAsync as jest.Mock).mockResolvedValue(
      makeResponse(freshId, { type: "reveal_accepted", fromUid: "uid-first" }),
    );
    (loadLastProcessedNotifId as jest.Mock).mockResolvedValue(null);

    const onTap = jest.fn();
    setupNotificationListeners(onTap);

    await flushPromises();

    expect(onTap).toHaveBeenCalledTimes(1);
    expect(saveLastProcessedNotifId).toHaveBeenCalledWith(freshId);
  });

  it("cold-start — proceeds (fail-open) and dispatches when AsyncStorage read throws", async () => {
    const notifId = "notif-storage-error";
    (Notifications.getLastNotificationResponseAsync as jest.Mock).mockResolvedValue(
      makeResponse(notifId, { type: "encounter", encounterId: "enc-err" }),
    );
    (loadLastProcessedNotifId as jest.Mock).mockRejectedValue(new Error("storage unavailable"));

    const onTap = jest.fn();
    setupNotificationListeners(onTap);

    await flushPromises();

    // Fail-open: a storage error should not silently drop a legitimate tap
    expect(onTap).toHaveBeenCalledTimes(1);
    expect(onTap).toHaveBeenCalledWith(
      expect.objectContaining({ type: "encounter", encounterId: "enc-err" }),
      notifId,
    );
  });

  // -------------------------------------------------------------------------
  // Cleanup
  // -------------------------------------------------------------------------

  it("returns an unsubscribe function that removes the tap listener", () => {
    const onTap = jest.fn();
    const unsubscribe = setupNotificationListeners(onTap);

    unsubscribe();

    expect(removeMock).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------------------
// registerForPushTokenAsync — token registration and persistence
// ---------------------------------------------------------------------------

describe("registerForPushTokenAsync", () => {
  const FCM_TOKEN = "fCmToKeN_abc123";

  beforeEach(() => {
    mockIsDevice = true;
    mockGetToken = jest.fn().mockResolvedValue(FCM_TOKEN);
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValue({ status: "granted" });
    (savePushToken as jest.Mock).mockResolvedValue(undefined);
  });

  afterEach(() => {
    mockIsDevice = true;
    jest.clearAllMocks();
  });

  it("returns null when not running on a physical device", async () => {
    mockIsDevice = false;

    const result = await registerForPushTokenAsync();

    expect(result).toBeNull();
    expect(mockGetToken).not.toHaveBeenCalled();
  });

  it("returns null when notification permission is not granted", async () => {
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValue({ status: "denied" });

    const result = await registerForPushTokenAsync();

    expect(result).toBeNull();
    expect(mockGetToken).not.toHaveBeenCalled();
  });

  it("fetches FCM token, saves it to storage, and returns it on success", async () => {
    const result = await registerForPushTokenAsync();

    expect(mockGetToken).toHaveBeenCalled();
    expect(savePushToken).toHaveBeenCalledWith(FCM_TOKEN);
    expect(result).toBe(FCM_TOKEN);
  });

  it("returns null and does not throw when the FCM token request rejects", async () => {
    mockGetToken = jest.fn().mockRejectedValue(new Error("network error"));

    const result = await registerForPushTokenAsync();

    expect(result).toBeNull();
    expect(savePushToken).not.toHaveBeenCalled();
  });

  it("does not call savePushToken when the FCM token is empty", async () => {
    mockGetToken = jest.fn().mockResolvedValue("");

    const result = await registerForPushTokenAsync();

    expect(savePushToken).not.toHaveBeenCalled();
    expect(result).toBeNull();
  });

  it("returns null and does not throw when savePushToken rejects", async () => {
    (savePushToken as jest.Mock).mockRejectedValue(new Error("storage full"));

    const result = await registerForPushTokenAsync();

    expect(result).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// registerAndUploadPushToken — token upload to api-server
// ---------------------------------------------------------------------------

describe("registerAndUploadPushToken", () => {
  const FCM_TOKEN = "fCmToKeN_upload-token";
  let mockUploader: jest.Mock;

  beforeEach(() => {
    mockIsDevice = true;
    mockGetToken = jest.fn().mockResolvedValue(FCM_TOKEN);
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValue({ status: "granted" });
    (savePushToken as jest.Mock).mockResolvedValue(undefined);
    mockUploader = jest.fn().mockResolvedValue(undefined);
  });

  afterEach(() => {
    mockIsDevice = true;
    jest.clearAllMocks();
  });

  it("fetches the token, calls the uploader with uid and token, and returns the token", async () => {
    const result = await registerAndUploadPushToken("uid-123", mockUploader);

    expect(result).toBe(FCM_TOKEN);
    expect(mockUploader).toHaveBeenCalledWith({ uid: "uid-123" }, FCM_TOKEN);
  });

  it("returns null without calling the uploader when token fetch returns null (not a device)", async () => {
    mockIsDevice = false;

    const result = await registerAndUploadPushToken("uid-456", mockUploader);

    expect(result).toBeNull();
    expect(mockUploader).not.toHaveBeenCalled();
  });

  it("returns the token without calling the uploader when uid is empty", async () => {
    const result = await registerAndUploadPushToken("", mockUploader);

    expect(result).toBe(FCM_TOKEN);
    expect(mockUploader).not.toHaveBeenCalled();
  });

  it("returns the token even when the uploader throws (best-effort)", async () => {
    mockUploader.mockRejectedValue(new Error("server unreachable"));

    const result = await registerAndUploadPushToken("uid-789", mockUploader);

    expect(result).toBe(FCM_TOKEN);
  });
});

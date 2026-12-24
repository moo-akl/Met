import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import {
  communityEventJoinRequestsTable,
  communityEventHostRatingsTable,
  communityEventPlanMessagesTable,
  communityEventPlanMediaUploadsTable,
  communityEventPlanNotificationPreferencesTable,
  communityEventRsvpsTable,
  communityEventsTable,
  datingBlocksTable,
  datingMatchesTable,
  db,
  eventAttendanceCorrectionsTable,
  eventAttendanceTable,
  profilesTable,
  reviewsTable,
} from "@workspace/db";
import { hashEventCheckinToken } from "../lib/eventCheckinLinks";
import { hashEventInviteToken } from "../lib/eventInviteLinks";
import { advanceDueRecurringFriendPlans } from "../lib/communityEventRecurrence";

const explorerState = vi.hoisted(() => ({ uids: new Set<string>() }));
const mediaStorageState = vi.hoisted(() => ({
  generateSignedPostPolicyV4: vi.fn(),
  getMetadata: vi.fn(),
  getSignedUrl: vi.fn(),
  delete: vi.fn(),
}));

vi.mock("../lib/verifiedExplorer", () => ({
  getVerifiedExplorerStatuses: vi.fn(async (uids: readonly string[]) =>
    new Map(uids.map((uid) => [uid, {
      isVerifiedExplorer: explorerState.uids.has(uid),
      distinctVenues: explorerState.uids.has(uid) ? 5 : 0,
      positiveMeetingReviews: explorerState.uids.has(uid) ? 10 : 0,
      requirements: { distinctVenues: 5, positiveMeetingReviews: 10 },
    }] as const)),
  ),
}));

vi.mock("../lib/eventNotifications", () => ({
  notifyCommunityEventChange: vi.fn(async () => undefined),
  notifyCommunityEventInvitation: vi.fn(async () => undefined),
  notifyCommunityEventJoinDecision: vi.fn(async () => undefined),
  notifyCommunityEventJoinRequest: vi.fn(async () => undefined),
  notifyCommunityEventPlanMessage: vi.fn(async () => undefined),
}));

vi.mock("../lib/firebaseAdmin", () => ({
  verifyAppCheckToken: vi.fn(async () => true),
  adminStorage: () => ({
    bucket: () => ({
      file: (path: string) => ({
        generateSignedPostPolicyV4: mediaStorageState.generateSignedPostPolicyV4,
        getMetadata: mediaStorageState.getMetadata,
        getSignedUrl: mediaStorageState.getSignedUrl,
        delete: () => mediaStorageState.delete(path),
      }),
    }),
  }),
}));

vi.mock("../middlewares/rateLimit", () => ({
  createIpRateLimiter: () =>
    (_req: unknown, _res: unknown, next: () => void) => next(),
  createUserRateLimiter: () =>
    (_req: unknown, _res: unknown, next: () => void) => next(),
}));

vi.mock("../middlewares/requireUid", () => ({
  requireUid: (
    req: {
      uid?: string;
      accountId?: string;
      accountStatus?: string;
      header: (name: string) => string | undefined;
    },
    res: { status: (code: number) => { json: (body: unknown) => void } },
    next: () => void,
  ) => {
    const uid = req.header("x-test-uid");
    if (!uid) {
      res.status(401).json({ message: "Sign in." });
      return;
    }
    req.uid = uid;
    req.accountId = uid;
    req.accountStatus = "active";
    next();
  },
}));

import router from "./events";
import engagementRouter from "./engagement";
import { cleanupExpiredPlanChatMedia } from "../lib/planChatMediaCleanup";

process.env["NODE_ENV"] = "test";

const seed = randomUUID();
const hostUid = `explorer-events-host-${seed}`;
const datingMatchUid = `dating-match-invitee-${seed}`;
const explorerUid = `explorer-events-member-${seed}`;
const explorerRequesterUid = `explorer-events-requester-${seed}`;
const acceptedRequestOnlyUid = `explorer-events-accepted-only-${seed}`;
const declinedRequesterUid = `explorer-events-declined-${seed}`;
const verifiedAttendanceOnlyUid = `explorer-events-attendance-only-${seed}`;
const nonExplorerUid = `explorer-events-regular-${seed}`;
const checkinToken = randomUUID().replaceAll("-", "");
const inviteToken = randomUUID().replaceAll("-", "");
const latitude = 13.7563;
const longitude = 100.5018;
const app = express()
  .use(express.json())
  .use("/api", router)
  .use("/api", engagementRouter);
let eventId: number | null = null;
let createdDatingPlanId: number | null = null;

async function removeFixture() {
  if (createdDatingPlanId != null) {
    await db
      .delete(communityEventsTable)
      .where(eq(communityEventsTable.id, createdDatingPlanId));
    createdDatingPlanId = null;
  }
  await db
    .delete(datingMatchesTable)
    .where(
      and(
        eq(datingMatchesTable.uidA, hostUid),
        eq(datingMatchesTable.uidB, datingMatchUid),
      ),
    );
  await db
    .delete(datingBlocksTable)
    .where(
      and(
        eq(datingBlocksTable.blockerUid, hostUid),
        eq(datingBlocksTable.blockedUid, datingMatchUid),
      ),
    );
  if (eventId == null) return;
  await db.delete(eventAttendanceCorrectionsTable).where(and(
    eq(eventAttendanceCorrectionsTable.eventType, "member"),
    eq(eventAttendanceCorrectionsTable.eventId, eventId),
  ));
  await db.delete(eventAttendanceTable).where(and(
    eq(eventAttendanceTable.eventType, "member"),
    eq(eventAttendanceTable.eventId, eventId),
  ));
  await db.delete(communityEventHostRatingsTable).where(
    eq(communityEventHostRatingsTable.eventId, eventId),
  );
  await db.delete(reviewsTable).where(and(
    eq(reviewsTable.reviewerUid, `hangout-rating-reviewer-${seed}`),
    eq(reviewsTable.receiverUid, hostUid),
  ));
  await db.delete(communityEventPlanMessagesTable).where(
    eq(communityEventPlanMessagesTable.eventId, eventId),
  );
  await db.delete(communityEventPlanMediaUploadsTable).where(
    eq(communityEventPlanMediaUploadsTable.eventId, eventId),
  );
  await db.delete(communityEventPlanNotificationPreferencesTable).where(
    eq(communityEventPlanNotificationPreferencesTable.eventId, eventId),
  );
  await db.delete(communityEventJoinRequestsTable).where(
    eq(communityEventJoinRequestsTable.eventId, eventId),
  );
  await db.delete(communityEventRsvpsTable).where(
    eq(communityEventRsvpsTable.eventId, eventId),
  );
  await db.delete(communityEventsTable).where(eq(communityEventsTable.id, eventId));
  eventId = null;
}

beforeEach(async () => {
  await removeFixture();
  explorerState.uids.clear();
  explorerState.uids.add(explorerUid);
  explorerState.uids.add(explorerRequesterUid);
  explorerState.uids.add(acceptedRequestOnlyUid);
  mediaStorageState.generateSignedPostPolicyV4
    .mockReset()
    .mockResolvedValue([{
      url: "https://storage.test/upload",
      fields: { key: "signed-object", "Content-Type": "image/jpeg" },
    }]);
  mediaStorageState.getMetadata
    .mockReset()
    .mockResolvedValue([{ size: "1024", contentType: "image/jpeg" }]);
  mediaStorageState.getSignedUrl
    .mockReset()
    .mockResolvedValue(["https://storage.test/read"]);
  mediaStorageState.delete.mockReset().mockResolvedValue(undefined);

  const startsAt = new Date(Date.now() + 30 * 60_000);
  const [event] = await db
    .insert(communityEventsTable)
    .values({
      ownerUid: hostUid,
      title: "Explorer-only test hangout",
      startsAt,
      endsAt: new Date(startsAt.getTime() + 60 * 60_000),
      location: "Bangkok test park",
      locationPlaceId: `test-place-${seed}`,
      locationLatitude: latitude,
      locationLongitude: longitude,
      visibility: "public",
      joinApprovalRequired: true,
      verifiedExplorersOnly: true,
      inviteTokenHash: hashEventInviteToken(inviteToken),
      checkinTokenHash: hashEventCheckinToken(checkinToken),
    })
    .returning({ id: communityEventsTable.id });
  eventId = event!.id;

  await db.insert(communityEventRsvpsTable).values([
    { eventId: eventId!, userUid: explorerUid, status: "going" },
    { eventId: eventId!, userUid: explorerRequesterUid, status: "going" },
    { eventId: eventId!, userUid: nonExplorerUid, status: "going" },
  ]);
  await db.insert(communityEventJoinRequestsTable).values([
    { eventId: eventId!, userUid: explorerUid, status: "accepted" },
    { eventId: eventId!, userUid: acceptedRequestOnlyUid, status: "accepted" },
    { eventId: eventId!, userUid: declinedRequesterUid, status: "declined" },
  ]);
});

afterAll(removeFixture);

describe("event map feed", () => {
  it("includes active private events only for people with access and removes ended events", async () => {
    const now = Date.now();
    await db
      .update(communityEventsTable)
      .set({
        startsAt: new Date(now - 30 * 60_000),
        endsAt: new Date(now + 30 * 60_000),
        visibility: "invite_only",
        inviteeUids: [explorerUid],
        joinApprovalRequired: false,
        verifiedExplorersOnly: false,
      })
      .where(eq(communityEventsTable.id, eventId!));

    const ownerFeed = await request(app)
      .get("/api/events/feed?includeOngoing=true")
      .set("x-test-uid", hostUid)
      .expect(200);
    expect(ownerFeed.body.events.some((event: { id: number }) => event.id === eventId)).toBe(true);

    const inviteeFeed = await request(app)
      .get("/api/events/feed?includeOngoing=true")
      .set("x-test-uid", explorerUid)
      .expect(200);
    expect(inviteeFeed.body.events.some((event: { id: number }) => event.id === eventId)).toBe(true);

    const strangerFeed = await request(app)
      .get("/api/events/feed?includeOngoing=true")
      .set("x-test-uid", `uninvited-${seed}`)
      .expect(200);
    expect(strangerFeed.body.events.some((event: { id: number }) => event.id === eventId)).toBe(false);

    await db
      .update(communityEventsTable)
      .set({ endsAt: new Date(now - 60_000) })
      .where(eq(communityEventsTable.id, eventId!));
    const endedFeed = await request(app)
      .get("/api/events/feed?includeOngoing=true")
      .set("x-test-uid", hostUid)
      .expect(200);
    expect(endedFeed.body.events.some((event: { id: number }) => event.id === eventId)).toBe(false);
  });

  it("uses the four-hour default end time when an event has no end time", async () => {
    const now = Date.now();
    await db
      .update(communityEventsTable)
      .set({
        startsAt: new Date(now - 2 * 60 * 60_000),
        endsAt: null,
        visibility: "public",
        joinApprovalRequired: false,
        verifiedExplorersOnly: false,
      })
      .where(eq(communityEventsTable.id, eventId!));

    const activeFeed = await request(app)
      .get("/api/events/feed?includeOngoing=true")
      .set("x-test-uid", hostUid)
      .expect(200);
    expect(activeFeed.body.events.some((event: { id: number }) => event.id === eventId)).toBe(true);

    await db
      .update(communityEventsTable)
      .set({ startsAt: new Date(now - 5 * 60 * 60_000) })
      .where(eq(communityEventsTable.id, eventId!));
    const expiredFeed = await request(app)
      .get("/api/events/feed?includeOngoing=true")
      .set("x-test-uid", hostUid)
      .expect(200);
    expect(expiredFeed.body.events.some((event: { id: number }) => event.id === eventId)).toBe(false);
  });
});

describe("Dating match plan invitations", () => {
  it("allows an active Dating match to be preselected and invited to a private plan", async () => {
    await db.insert(datingMatchesTable).values({
      uidA: hostUid,
      uidB: datingMatchUid,
      status: "active",
    });

    const startsAt = new Date(Date.now() + 2 * 60 * 60_000);
    const response = await request(app)
      .post("/api/events")
      .set("x-test-uid", hostUid)
      .send({
        title: "A plan with a Dating match",
        startsAt: startsAt.toISOString(),
        endsAt: new Date(startsAt.getTime() + 60 * 60_000).toISOString(),
        visibility: "invite_only",
        inviteeUids: [datingMatchUid],
        inviteLinkEnabled: false,
        joinApprovalRequired: false,
        verifiedExplorersOnly: false,
      })
      .expect(201);

    const createdId = response.body.id as number;
    createdDatingPlanId = createdId;
    const [savedPlan] = await db
      .select({ inviteeUids: communityEventsTable.inviteeUids })
      .from(communityEventsTable)
      .where(eq(communityEventsTable.id, createdId));
    expect(savedPlan?.inviteeUids).toContain(datingMatchUid);

    await db.insert(datingBlocksTable).values({
      blockerUid: hostUid,
      blockedUid: datingMatchUid,
    });
    await request(app)
      .post("/api/events")
      .set("x-test-uid", hostUid)
      .send({
        title: "Blocked matches cannot be invited",
        startsAt: new Date(Date.now() + 3 * 60 * 60_000).toISOString(),
        visibility: "invite_only",
        inviteeUids: [datingMatchUid],
        inviteLinkEnabled: false,
        joinApprovalRequired: false,
        verifiedExplorersOnly: false,
      })
      .expect(403);
  });
});

describe("recurring Plan advancement", () => {
  it.each([
    {
      description: "spring-forward",
      startsAt: "2026-03-07T14:30:00.000Z",
      endsAt: "2026-03-07T16:30:00.000Z",
      now: "2026-03-07T16:30:01.000Z",
      expectedStart: "2026-03-08T13:30:00.000Z",
      expectedEnd: "2026-03-08T15:30:00.000Z",
    },
    {
      description: "fall-back",
      startsAt: "2026-10-31T13:30:00.000Z",
      endsAt: "2026-10-31T15:30:00.000Z",
      now: "2026-10-31T15:30:01.000Z",
      expectedStart: "2026-11-01T14:30:00.000Z",
      expectedEnd: "2026-11-01T16:30:00.000Z",
    },
  ])("persists the intended local end time across $description", async ({
    startsAt,
    endsAt,
    now,
    expectedStart,
    expectedEnd,
  }) => {
    await db
      .update(communityEventsTable)
      .set({
        startsAt: new Date(startsAt),
        endsAt: new Date(endsAt),
        visibility: "invite_only",
        joinApprovalRequired: false,
        isHidden: false,
        repeatFrequency: "daily",
        recurrenceTimeZone: "America/New_York",
      })
      .where(eq(communityEventsTable.id, eventId!));

    await advanceDueRecurringFriendPlans(new Date(now));

    const [advancedPlan] = await db
      .select({
        startsAt: communityEventsTable.startsAt,
        endsAt: communityEventsTable.endsAt,
      })
      .from(communityEventsTable)
      .where(eq(communityEventsTable.id, eventId!));

    expect(advancedPlan?.startsAt.toISOString()).toBe(expectedStart);
    expect(advancedPlan?.endsAt?.toISOString()).toBe(expectedEnd);
  });
});

describe("completed Hangout host ratings", () => {
  it("accepts only eligible guests and exposes completed-Hangout aggregates without reviewer identities", async () => {
    const futureRating = await request(app)
      .post(`/api/community-events/${eventId}/host-rating`)
      .set("x-test-uid", explorerUid)
      .send({ rating: 4 });
    expect(futureRating.status).toBe(409);

    await db
      .update(communityEventsTable)
      .set({
        startsAt: new Date(Date.now() - 2 * 60 * 60_000),
        endsAt: new Date(Date.now() - 60 * 60_000),
      })
      .where(eq(communityEventsTable.id, eventId!));

    const nonGuestRating = await request(app)
      .post(`/api/community-events/${eventId}/host-rating`)
      .set("x-test-uid", nonExplorerUid)
      .send({ rating: 1 });
    expect(nonGuestRating.status).toBe(403);

    const hostRating = await request(app)
      .post(`/api/community-events/${eventId}/host-rating`)
      .set("x-test-uid", hostUid)
      .send({ rating: 1 });
    expect(hostRating.status).toBe(404);

    await db.insert(reviewsTable).values({
      reviewerUid: `hangout-rating-reviewer-${seed}`,
      receiverUid: hostUid,
      context: "chat",
      starRating: 1,
    });

    const firstRating = await request(app)
      .post(`/api/community-events/${eventId}/host-rating`)
      .set("x-test-uid", explorerUid)
      .send({ rating: 4 });
    expect(firstRating.status).toBe(200);
    expect(firstRating.body).toEqual({
      averageRating: 4,
      reviewCount: 1,
      myRating: 4,
    });

    const updatedRating = await request(app)
      .post(`/api/community-events/${eventId}/host-rating`)
      .set("x-test-uid", explorerUid)
      .send({ rating: 5 });
    expect(updatedRating.status).toBe(409);

    await db.insert(communityEventJoinRequestsTable).values({
      eventId: eventId!,
      userUid: explorerRequesterUid,
      status: "accepted",
    });
    const secondRating = await request(app)
      .post(`/api/community-events/${eventId}/host-rating`)
      .set("x-test-uid", explorerRequesterUid)
      .send({ rating: 2 });
    expect(secondRating.status).toBe(200);
    expect(secondRating.body).toEqual({
      averageRating: 3,
      reviewCount: 2,
      myRating: 2,
    });

    const details = await request(app)
      .get(`/api/events/member/${eventId}`)
      .set("x-test-uid", explorerUid)
      .expect(200);
    expect(details.body.meetingHostRating).toEqual({
      averageRating: 3,
      reviewCount: 2,
      myRating: 4,
    });
    expect(Object.keys(details.body.meetingHostRating).sort()).toEqual([
      "averageRating",
      "myRating",
      "reviewCount",
    ]);
    expect(JSON.stringify(details.body.meetingHostRating))
      .not.toContain(explorerUid);
    expect(JSON.stringify(details.body.meetingHostRating))
      .not.toContain(explorerRequesterUid);
  });

  it("lists completed Hangouts with the viewer's saved host rating", async () => {
    await db
      .update(communityEventsTable)
      .set({
        startsAt: new Date(Date.now() - 2 * 60 * 60_000),
        endsAt: new Date(Date.now() - 60 * 60_000),
      })
      .where(eq(communityEventsTable.id, eventId!));

    const rating = await request(app)
      .post(`/api/community-events/${eventId}/host-rating`)
      .set("x-test-uid", explorerUid)
      .send({ rating: 4 });
    expect(rating.status).toBe(200);

    const past = await request(app)
      .get("/api/community-events/my-past-hangouts")
      .set("x-test-uid", explorerUid)
      .expect(200);
    expect(past.body.events).toContainEqual(expect.objectContaining({
      id: eventId,
      title: "Explorer-only test hangout",
      myRating: 4,
    }));

    const unrelated = await request(app)
      .get("/api/community-events/my-past-hangouts")
      .set("x-test-uid", nonExplorerUid)
      .expect(200);
    expect(unrelated.body.events).not.toContainEqual(
      expect.objectContaining({ id: eventId }),
    );

    const meetings = await request(app)
      .get("/api/community-events/my-past-meetings")
      .set("x-test-uid", explorerUid)
      .expect(200);
    const matchingHangoutMeetings = meetings.body.meetings.filter(
      (meeting: { eventType?: string; id?: number }) =>
        meeting.eventType === "member" && meeting.id === eventId,
    );
    expect(matchingHangoutMeetings).toHaveLength(1);
    expect(matchingHangoutMeetings[0]).toMatchObject({
      type: "hangout",
      eventType: "member",
      id: eventId,
      myRating: 4,
    });

    await db
      .update(communityEventsTable)
      .set({ joinApprovalRequired: false })
      .where(eq(communityEventsTable.id, eventId!));
    const plans = await request(app)
      .get("/api/community-events/my-past-meetings")
      .set("x-test-uid", explorerUid)
      .expect(200);
    expect(plans.body.meetings).toContainEqual(expect.objectContaining({
      type: "plan",
      eventType: "member",
      id: eventId,
      myRating: 4,
    }));
  });

  it("lists completed Hangouts and plans once for their host", async () => {
    await db
      .update(communityEventsTable)
      .set({
        startsAt: new Date(Date.now() - 2 * 60 * 60_000),
        endsAt: new Date(Date.now() - 60 * 60_000),
      })
      .where(eq(communityEventsTable.id, eventId!));

    const hangouts = await request(app)
      .get("/api/community-events/my-past-meetings")
      .set("x-test-uid", hostUid)
      .expect(200);
    const hostedHangouts = hangouts.body.meetings.filter(
      (meeting: { eventType?: string; id?: number }) =>
        meeting.eventType === "member" && meeting.id === eventId,
    );
    expect(hostedHangouts).toHaveLength(1);
    expect(hostedHangouts[0]).toMatchObject({
      type: "hangout",
      eventType: "member",
      id: eventId,
      isHost: true,
    });

    await db
      .update(communityEventsTable)
      .set({ joinApprovalRequired: false })
      .where(eq(communityEventsTable.id, eventId!));
    const plans = await request(app)
      .get("/api/community-events/my-past-meetings")
      .set("x-test-uid", hostUid)
      .expect(200);
    const hostedPlans = plans.body.meetings.filter(
      (meeting: { eventType?: string; id?: number }) =>
        meeting.eventType === "member" && meeting.id === eventId,
    );
    expect(hostedPlans).toHaveLength(1);
    expect(hostedPlans[0]).toMatchObject({
      type: "plan",
      eventType: "member",
      id: eventId,
      isHost: true,
    });
  });

  it("shows a completed Hangout to accepted requesters but not declined requesters", async () => {
    await db
      .update(communityEventsTable)
      .set({
        startsAt: new Date(Date.now() - 2 * 60 * 60_000),
        endsAt: new Date(Date.now() - 60 * 60_000),
      })
      .where(eq(communityEventsTable.id, eventId!));

    const accepted = await request(app)
      .get("/api/community-events/my-past-meetings")
      .set("x-test-uid", acceptedRequestOnlyUid)
      .expect(200);
    expect(accepted.body.meetings).toContainEqual(expect.objectContaining({
      type: "hangout",
      eventType: "member",
      id: eventId,
    }));

    const declined = await request(app)
      .get("/api/community-events/my-past-meetings")
      .set("x-test-uid", declinedRequesterUid)
      .expect(200);
    expect(declined.body.meetings).not.toContainEqual(
      expect.objectContaining({ eventType: "member", id: eventId }),
    );
  });

  it("excludes a member event for a user whose only RSVP is not going", async () => {
    await db
      .update(communityEventsTable)
      .set({
        startsAt: new Date(Date.now() - 2 * 60 * 60_000),
        endsAt: new Date(Date.now() - 60 * 60_000),
      })
      .where(eq(communityEventsTable.id, eventId!));
    await db
      .update(communityEventRsvpsTable)
      .set({ status: "not_going" })
      .where(and(
        eq(communityEventRsvpsTable.eventId, eventId!),
        eq(communityEventRsvpsTable.userUid, nonExplorerUid),
      ));
    await db.insert(communityEventRsvpsTable).values({
      eventId: eventId!,
      userUid: verifiedAttendanceOnlyUid,
      status: "not_going",
    });
    await db.insert(eventAttendanceTable).values({
      eventType: "member",
      eventId: eventId!,
      userUid: verifiedAttendanceOnlyUid,
      checkInMethod: "qr",
    });

    const canceledRsvp = await request(app)
      .get("/api/community-events/my-past-meetings")
      .set("x-test-uid", nonExplorerUid)
      .expect(200);
    expect(canceledRsvp.body.meetings).not.toContainEqual(
      expect.objectContaining({ eventType: "member", id: eventId }),
    );

    const acceptedRequest = await request(app)
      .get("/api/community-events/my-past-meetings")
      .set("x-test-uid", acceptedRequestOnlyUid)
      .expect(200);
    expect(acceptedRequest.body.meetings).toContainEqual(expect.objectContaining({
      type: "hangout",
      eventType: "member",
      id: eventId,
    }));

    const verifiedAttendance = await request(app)
      .get("/api/community-events/my-past-meetings")
      .set("x-test-uid", verifiedAttendanceOnlyUid)
      .expect(200);
    expect(verifiedAttendance.body.meetings).toContainEqual(expect.objectContaining({
      type: "hangout",
      eventType: "member",
      id: eventId,
    }));
  });

  it("allows an RSVP guest to rate a completed private plan host", async () => {
    await db
      .update(communityEventsTable)
      .set({
        joinApprovalRequired: false,
        startsAt: new Date(Date.now() - 2 * 60 * 60_000),
        endsAt: new Date(Date.now() - 60 * 60_000),
      })
      .where(eq(communityEventsTable.id, eventId!));

    const rating = await request(app)
      .post(`/api/community-events/${eventId}/host-rating`)
      .set("x-test-uid", explorerUid)
      .send({ rating: 4 })
      .expect(200);
    expect(rating.body).toEqual({
      averageRating: 4,
      reviewCount: 1,
      myRating: 4,
    });
  });

  it("keeps plan-host ratings separate from community reviews in profile standing", async () => {
    await db
      .update(communityEventsTable)
      .set({
        joinApprovalRequired: false,
        startsAt: new Date(Date.now() - 2 * 60 * 60_000),
        endsAt: new Date(Date.now() - 60 * 60_000),
      })
      .where(eq(communityEventsTable.id, eventId!));
    await db.insert(communityEventHostRatingsTable).values([
      { eventId: eventId!, reviewerUid: explorerUid, rating: 5 },
      { eventId: eventId!, reviewerUid: explorerRequesterUid, rating: 3 },
    ]);
    await db.insert(reviewsTable).values({
      reviewerUid: `hangout-rating-reviewer-${seed}`,
      receiverUid: hostUid,
      context: "chat",
      starRating: 1,
    });

    const savedRating = await request(app)
      .get(`/api/events/member/${eventId}`)
      .set("x-test-uid", explorerUid)
      .expect(200);
    expect(savedRating.body.meetingHostRating).toEqual({
      averageRating: 4,
      reviewCount: 2,
      myRating: 5,
    });

    const hostStanding = await request(app)
      .get(`/api/users/${hostUid}/community-standing`)
      .set("x-test-uid", explorerUid)
      .expect(200);
    expect(hostStanding.body).toMatchObject({
      count: 1,
      hasEnough: false,
      meetingHostRating: {
        averageRating: 4,
        reviewCount: 2,
      },
    });
    expect(hostStanding.body.averageRating).toBeUndefined();
    expect(hostStanding.body.meetingHostRating).not.toHaveProperty("myRating");
  });
});

describe("Hangout plan media", () => {
  it("allows an accepted guest to upload and read media but blocks non-members", async () => {
    const upload = await request(app)
      .post(`/api/community-events/${eventId}/plan-chat/media-upload`)
      .set("x-test-uid", explorerUid)
      .send({ mediaType: "image", contentType: "image/jpeg" })
      .expect(200);

    const objectPath = upload.body.mediaObjectPath as string;
    expect(objectPath).toMatch(
      new RegExp(`^community-event-plan-media/${eventId}/${explorerUid}/`),
    );
    expect(upload.body.uploadUrl).toBe("https://storage.test/upload");
    expect(mediaStorageState.generateSignedPostPolicyV4).toHaveBeenCalledWith(
      expect.objectContaining({
        conditions: expect.arrayContaining([
          ["content-length-range", 1, expect.any(Number)],
          ["eq", "$Content-Type", "image/jpeg"],
        ]),
      }),
    );

    const sent = await request(app)
      .post(`/api/community-events/${eventId}/plan-chat`)
      .set("x-test-uid", explorerUid)
      .send({ mediaType: "image", mediaObjectPath: objectPath })
      .expect(201);
    expect(sent.body.message).toMatchObject({
      mediaType: "image",
      mediaUrl: "https://storage.test/read",
    });
    const expiryDelta =
      new Date(sent.body.message.mediaExpiresAt).getTime() -
      new Date(sent.body.message.createdAt).getTime();
    expect(expiryDelta).toBeGreaterThanOrEqual(12 * 60 * 60 * 1000 - 5_000);
    expect(expiryDelta).toBeLessThanOrEqual(12 * 60 * 60 * 1000 + 5_000);

    const chat = await request(app)
      .get(`/api/community-events/${eventId}/plan-chat`)
      .set("x-test-uid", explorerUid)
      .expect(200);
    expect(chat.body.messages).toContainEqual(
      expect.objectContaining({
        mediaType: "image",
        mediaUrl: "https://storage.test/read",
      }),
    );

    await request(app)
      .get(`/api/community-events/${eventId}/plan-chat`)
      .set("x-test-uid", nonExplorerUid)
      .expect(404);
    await request(app)
      .post(`/api/community-events/${eventId}/plan-chat/media-upload`)
      .set("x-test-uid", nonExplorerUid)
      .send({ mediaType: "image", contentType: "image/jpeg" })
      .expect(404);
  });

  it("creates a valid signed upload policy and accepts voice messages", async () => {
    mediaStorageState.generateSignedPostPolicyV4.mockResolvedValueOnce([{
      url: "https://storage.test/audio-upload",
      fields: { key: "signed-audio", "Content-Type": "audio/mp4" },
    }]);
    mediaStorageState.getMetadata.mockResolvedValueOnce([
      { size: "2048", contentType: "audio/mp4" },
    ]);

    const upload = await request(app)
      .post(`/api/community-events/${eventId}/plan-chat/media-upload`)
      .set("x-test-uid", explorerUid)
      .send({ mediaType: "voice", contentType: "audio/mp4" })
      .expect(200);

    expect(mediaStorageState.generateSignedPostPolicyV4).toHaveBeenCalledWith(
      expect.objectContaining({
        conditions: expect.arrayContaining([
          ["content-length-range", 1, expect.any(Number)],
          ["eq", "$Content-Type", "audio/mp4"],
        ]),
      }),
    );

    await request(app)
      .post(`/api/community-events/${eventId}/plan-chat`)
      .set("x-test-uid", explorerUid)
      .send({
        mediaType: "voice",
        mediaObjectPath: upload.body.mediaObjectPath,
        audioDurationMs: 1_500,
      })
      .expect(201)
      .expect(({ body }) => {
        expect(body.message).toMatchObject({
          mediaType: "voice",
          mediaUrl: "https://storage.test/read",
          audioDurationMs: 1_500,
        });
      });
  });

  it("deletes expired photo and voice message rows after their storage files", async () => {
    const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000);
    const objectPaths = [
      `community-event-plan-media/${eventId}/${explorerUid}/${randomUUID()}`,
      `community-event-plan-media/${eventId}/${explorerUid}/${randomUUID()}`,
    ];
    await db.insert(communityEventPlanMessagesTable).values([
      {
        eventId: eventId!,
        senderUid: explorerUid,
        message: "",
        mediaType: "image",
        mediaObjectPath: objectPaths[0]!,
        mediaExpiresAt: expiresAt,
      },
      {
        eventId: eventId!,
        senderUid: explorerUid,
        message: "",
        mediaType: "voice",
        mediaObjectPath: objectPaths[1]!,
        audioDurationMs: 1_500,
        mediaExpiresAt: expiresAt,
      },
    ]);

    expect(
      await cleanupExpiredPlanChatMedia(new Date(expiresAt.getTime() - 1)),
    ).toBe(0);
    expect(mediaStorageState.delete).not.toHaveBeenCalled();

    expect(await cleanupExpiredPlanChatMedia(expiresAt)).toBe(2);
    expect(mediaStorageState.delete.mock.calls.map(([path]) => path).sort())
      .toEqual(objectPaths.slice().sort());
    const remaining = await db
      .select()
      .from(communityEventPlanMessagesTable)
      .where(eq(communityEventPlanMessagesTable.eventId, eventId!));
    expect(remaining).toHaveLength(0);
  });

  it("keeps an expired message queued when storage deletion fails and retries it", async () => {
    const objectPath =
      `community-event-plan-media/${eventId}/${explorerUid}/${randomUUID()}`;
    const expiresAt = new Date(Date.now() - 1_000);
    const [message] = await db
      .insert(communityEventPlanMessagesTable)
      .values({
        eventId: eventId!,
        senderUid: explorerUid,
        message: "",
        mediaType: "voice",
        mediaObjectPath: objectPath,
        audioDurationMs: 1_500,
        mediaExpiresAt: expiresAt,
      })
      .returning({ id: communityEventPlanMessagesTable.id });

    mediaStorageState.delete.mockRejectedValueOnce(
      Object.assign(new Error("Temporary storage failure"), { code: "503" }),
    );
    expect(await cleanupExpiredPlanChatMedia()).toBe(0);
    const retained = await db
      .select()
      .from(communityEventPlanMessagesTable)
      .where(eq(communityEventPlanMessagesTable.id, message!.id));
    expect(retained).toHaveLength(1);

    expect(await cleanupExpiredPlanChatMedia()).toBe(1);
    const deleted = await db
      .select()
      .from(communityEventPlanMessagesTable)
      .where(eq(communityEventPlanMessagesTable.id, message!.id));
    expect(deleted).toHaveLength(0);
    expect(mediaStorageState.delete).toHaveBeenCalledTimes(2);
  });
});

describe("Hangout and plan chat inbox", () => {
  it("lists the latest message only for members who can access the conversation", async () => {
    await db.insert(communityEventPlanMessagesTable).values([
      {
        eventId: eventId!,
        senderUid: explorerUid,
        message: "Earlier message",
      },
      {
        eventId: eventId!,
        senderUid: explorerRequesterUid,
        message: "Meet at the entrance",
        mediaType: "image",
      },
    ]);

    const memberInbox = await request(app)
      .get("/api/community-events/my-plan-chats")
      .set("x-test-uid", explorerUid)
      .expect(200);
    expect(memberInbox.body.conversations).toEqual([
      expect.objectContaining({
        eventId,
        eventTitle: "Explorer-only test hangout",
        eventType: "hangout",
        lastMessageText: "Meet at the entrance",
        senderUid: explorerRequesterUid,
        senderName: "Met member",
        mediaType: "image",
        isUnread: true,
      }),
    ]);

    const readResponse = await request(app)
      .put(`/api/community-events/${eventId}/plan-chat/read`)
      .set("x-test-uid", explorerUid)
      .expect(200);
    expect(readResponse.body.readThroughMessageId).toEqual(expect.any(Number));
    const readThroughMessageId = readResponse.body.readThroughMessageId;

    const openedChat = await request(app)
      .get(`/api/community-events/${eventId}/plan-chat`)
      .set("x-test-uid", explorerUid)
      .expect(200);
    expect(openedChat.body.readThroughMessageId).toBe(readThroughMessageId);

    const readInbox = await request(app)
      .get("/api/community-events/my-plan-chats")
      .set("x-test-uid", explorerUid)
      .expect(200);
    expect(readInbox.body.conversations[0]?.isUnread).toBe(false);

    await db.insert(communityEventPlanMessagesTable).values({
      eventId: eventId!,
      senderUid: explorerUid,
      message: "I will bring a blanket",
    });

    const senderInbox = await request(app)
      .get("/api/community-events/my-plan-chats")
      .set("x-test-uid", explorerUid)
      .expect(200);
    expect(senderInbox.body.conversations[0]?.isUnread).toBe(false);

    await db.insert(communityEventPlanMessagesTable).values([
      {
        eventId: eventId!,
        senderUid: explorerRequesterUid,
        message: "Do you have a blanket?",
      },
      {
        eventId: eventId!,
        senderUid: explorerUid,
        message: "Yes, I will bring one",
      },
    ]);
    const incomingThenOutgoingInbox = await request(app)
      .get("/api/community-events/my-plan-chats")
      .set("x-test-uid", explorerUid)
      .expect(200);
    expect(incomingThenOutgoingInbox.body.conversations[0]?.isUnread).toBe(true);

    const otherMemberInbox = await request(app)
      .get("/api/community-events/my-plan-chats")
      .set("x-test-uid", explorerRequesterUid)
      .expect(200);
    expect(otherMemberInbox.body.conversations[0]?.isUnread).toBe(true);

    const nonMemberInbox = await request(app)
      .get("/api/community-events/my-plan-chats")
      .set("x-test-uid", declinedRequesterUid)
      .expect(200);
    expect(nonMemberInbox.body.conversations).toEqual([]);

    await request(app)
      .put(`/api/community-events/${eventId}/plan-chat/read`)
      .set("x-test-uid", declinedRequesterUid)
      .expect(404);
  });

  it("includes the first unread incoming message when it is older than the latest message window", async () => {
    await db.insert(communityEventPlanMessagesTable).values(
      Array.from({ length: 105 }, (_, index) => ({
        eventId: eventId!,
        senderUid: index === 0 ? explorerRequesterUid : explorerUid,
        message: `Message ${index + 1}`,
      })),
    );
    const [firstIncomingMessage] = await db
      .select({ id: communityEventPlanMessagesTable.id })
      .from(communityEventPlanMessagesTable)
      .where(and(
        eq(communityEventPlanMessagesTable.eventId, eventId!),
        eq(communityEventPlanMessagesTable.senderUid, explorerRequesterUid),
      ))
      .orderBy(communityEventPlanMessagesTable.id)
      .limit(1);

    const chat = await request(app)
      .get(`/api/community-events/${eventId}/plan-chat`)
      .set("x-test-uid", explorerUid)
      .expect(200);

    expect(chat.body.readThroughMessageId).toBeNull();
    expect(chat.body.messages).toHaveLength(101);
    expect(chat.body.messages[0]?.id).toBe(firstIncomingMessage?.id);
  });
});

describe("Explorer-only community event access", () => {
  it("hides the plan from feeds and nearby search but returns it to Explorers", async () => {
    const regularFeed = await request(app)
      .get("/api/events/feed")
      .set("x-test-uid", nonExplorerUid);
    const explorerFeed = await request(app)
      .get("/api/events/feed")
      .set("x-test-uid", explorerUid);
    expect(regularFeed.status).toBe(200);
    expect(regularFeed.body.events.some((event: { id: number }) => event.id === eventId)).toBe(false);
    expect(explorerFeed.body.events).toContainEqual(expect.objectContaining({
      id: eventId,
      verifiedExplorersOnly: true,
    }));

    const query = `latitude=${latitude}&longitude=${longitude}`;
    const regularNearby = await request(app)
      .get(`/api/events/hangouts/nearby?${query}`)
      .set("x-test-uid", nonExplorerUid);
    const explorerNearby = await request(app)
      .get(`/api/events/hangouts/nearby?${query}`)
      .set("x-test-uid", explorerUid);
    expect(regularNearby.status).toBe(200);
    expect(regularNearby.body.events.some((event: { id: number }) => event.id === eventId)).toBe(false);
    expect(explorerNearby.body.events).toContainEqual(expect.objectContaining({
      id: eventId,
      verifiedExplorersOnly: true,
    }));
  });

  it("blocks direct details, RSVP, and join requests for non-Explorers", async () => {
    const regularDetails = await request(app)
      .get(`/api/events/member/${eventId}`)
      .set("x-test-uid", nonExplorerUid);
    const explorerDetails = await request(app)
      .get(`/api/events/member/${eventId}`)
      .set("x-test-uid", explorerUid);
    expect(regularDetails.status).toBe(404);
    expect(explorerDetails.status).toBe(200);

    const regularRsvp = await request(app)
      .post(`/api/community-events/${eventId}/rsvp`)
      .set("x-test-uid", nonExplorerUid)
      .send({ status: "going" });
    const explorerRsvp = await request(app)
      .post(`/api/community-events/${eventId}/rsvp`)
      .set("x-test-uid", explorerUid)
      .send({ status: "going" });
    expect(regularRsvp.status).toBe(404);
    expect(explorerRsvp.status).toBe(200);

    const regularRequest = await request(app)
      .post(`/api/community-events/${eventId}/join-requests`)
      .set("x-test-uid", nonExplorerUid)
      .send({});
    const explorerRequest = await request(app)
      .post(`/api/community-events/${eventId}/join-requests`)
      .set("x-test-uid", explorerRequesterUid)
      .send({});
    expect(regularRequest.status).toBe(404);
    expect(explorerRequest.status).toBe(201);
  });

  it("blocks plan-chat reads and writes for non-Explorers", async () => {
    const regularRead = await request(app)
      .get(`/api/community-events/${eventId}/plan-chat`)
      .set("x-test-uid", nonExplorerUid);
    const explorerRead = await request(app)
      .get(`/api/community-events/${eventId}/plan-chat`)
      .set("x-test-uid", explorerUid);
    expect(regularRead.status).toBe(404);
    expect(explorerRead.status).toBe(200);

    const regularSend = await request(app)
      .post(`/api/community-events/${eventId}/plan-chat`)
      .set("x-test-uid", nonExplorerUid)
      .send({ text: "Can I join?" });
    const explorerSend = await request(app)
      .post(`/api/community-events/${eventId}/plan-chat`)
      .set("x-test-uid", explorerUid)
      .send({ text: "See you there." });
    expect(regularSend.status).toBe(404);
    expect(explorerSend.status).toBe(201);
  });

  it("disables QR and location check-ins for Hangouts", async () => {
    const regularQr = await request(app)
      .post("/api/events/check-in/qr")
      .set("x-test-uid", nonExplorerUid)
      .send({ token: checkinToken });
    const explorerQr = await request(app)
      .post("/api/events/check-in/qr")
      .set("x-test-uid", explorerUid)
      .send({ token: checkinToken });
    expect(regularQr.status).toBe(404);
    expect(explorerQr.status).toBe(404);

    const regularLocation = await request(app)
      .post(`/api/events/member/${eventId}/check-in/location`)
      .set("x-test-uid", nonExplorerUid)
      .send({ latitude, longitude, accuracy: 5, mocked: false });
    const explorerLocation = await request(app)
      .post(`/api/events/member/${eventId}/check-in/location`)
      .set("x-test-uid", explorerRequesterUid)
      .send({ latitude, longitude, accuracy: 5, mocked: false });
    expect(regularLocation.status).toBe(404);
    expect(explorerLocation.status).toBe(404);

    const [regularAttendance] = await db
      .select({ id: eventAttendanceTable.id })
      .from(eventAttendanceTable)
      .where(and(
        eq(eventAttendanceTable.eventType, "member"),
        eq(eventAttendanceTable.eventId, eventId!),
        eq(eventAttendanceTable.userUid, nonExplorerUid),
      ));
    expect(regularAttendance).toBeUndefined();
  });

  it("keeps Explorer-only plans out of invite-link routes", async () => {
    const resolved = await request(app)
      .post("/api/event-invites/resolve")
      .send({ token: inviteToken });
    const rsvp = await request(app)
      .post("/api/event-invites/rsvp")
      .set("x-test-uid", nonExplorerUid)
      .send({ token: inviteToken, status: "going" });
    expect(resolved.status).toBe(404);
    expect(rsvp.status).toBe(404);
  });

  it("prioritizes pending Explorer requests without accepting them", async () => {
    await db
      .update(communityEventsTable)
      .set({ verifiedExplorersOnly: false })
      .where(eq(communityEventsTable.id, eventId!));
    await db
      .delete(communityEventJoinRequestsTable)
      .where(eq(communityEventJoinRequestsTable.eventId, eventId!));

    const now = Date.now();
    await db.insert(communityEventJoinRequestsTable).values([
      {
        eventId: eventId!,
        userUid: nonExplorerUid,
        status: "pending",
        createdAt: new Date(now - 30_000),
      },
      {
        eventId: eventId!,
        userUid: explorerRequesterUid,
        status: "pending",
        createdAt: new Date(now - 20_000),
      },
      {
        eventId: eventId!,
        userUid: explorerUid,
        status: "pending",
        createdAt: new Date(now - 10_000),
      },
    ]);

    const response = await request(app)
      .get(`/api/events/member/${eventId}/attendees`)
      .set("x-test-uid", hostUid);

    expect(response.status).toBe(200);
    expect(response.body.joinRequests).toEqual([
      expect.objectContaining({
        uid: explorerRequesterUid,
        status: "pending",
        isVerifiedExplorer: true,
      }),
      expect.objectContaining({
        uid: explorerUid,
        status: "pending",
        isVerifiedExplorer: true,
      }),
      expect.objectContaining({
        uid: nonExplorerUid,
        status: "pending",
        isVerifiedExplorer: false,
      }),
    ]);
  });

  it("lets the host manage their plan even after Explorer status changes", async () => {
    const hostManage = await request(app)
      .get(`/api/community-events/${eventId}/manage`)
      .set("x-test-uid", hostUid);
    const regularManage = await request(app)
      .get(`/api/community-events/${eventId}/manage`)
      .set("x-test-uid", nonExplorerUid);
    expect(hostManage.status).toBe(200);
    expect(hostManage.body.verifiedExplorersOnly).toBe(true);
    expect(regularManage.status).toBe(404);
  });
});

describe("written community event reviews", () => {
  it("keeps the first concurrent review and returns its author and text", async () => {
    const reviewerUid = `written-event-reviewer-${seed}`;
    const currentEventId = eventId!;
    const reviewTexts = ["First submitted review", "Competing review"];
    await db.insert(profilesTable).values({
      uid: reviewerUid,
      displayName: "Review Test Guest",
      photoUrl: null,
    });

    try {
      await db
        .update(communityEventsTable)
        .set({
          startsAt: new Date(Date.now() - 2 * 60 * 60_000),
          endsAt: new Date(Date.now() - 60 * 60_000),
        })
        .where(eq(communityEventsTable.id, currentEventId));
      await db.insert(communityEventJoinRequestsTable).values({
        eventId: currentEventId,
        userUid: reviewerUid,
        status: "accepted",
      });

      const responses = await Promise.all(
        reviewTexts.map((reviewText, index) =>
          request(app)
            .post(`/api/events/member/${currentEventId}/reviews`)
            .set("x-test-uid", reviewerUid)
            .send({ rating: index + 2, reviewText }),
        ),
      );
      expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);

      const winnerIndex = responses.findIndex((response) => response.status === 201);
      const expected = {
        rating: winnerIndex + 2,
        reviewerName: "Review Test Guest",
        reviewText: reviewTexts[winnerIndex],
      };
      expect(responses[winnerIndex]!.body.myReview).toMatchObject(expected);

      const listedReviews = await request(app)
        .get(`/api/events/member/${currentEventId}/reviews`)
        .set("x-test-uid", reviewerUid)
        .expect(200);
      expect(listedReviews.body.reviews).toHaveLength(1);
      expect(listedReviews.body.reviews[0]).toMatchObject(expected);
    } finally {
      await db.delete(profilesTable).where(eq(profilesTable.uid, reviewerUid));
    }
  });
});

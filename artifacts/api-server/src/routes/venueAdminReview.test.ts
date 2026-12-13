/**
 * Venue Admin review workspace — route coverage.
 *
 * Focus is the reviewer-facing contract: only the session-backed API is
 * reachable, the queue only offers genuinely actionable applications, a
 * repeated or concurrent decision cannot overwrite a newer one, and internal
 * reviewer notes never leak into applicant-facing responses.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

process.env["ADMIN_SECRET"] = "test-admin-bootstrap";
process.env["SESSION_SECRET"] = "test-session-secret";

/**
 * Spy on drizzle-orm's `eq` so individual tests can assert that the correct
 * equality predicate is constructed (e.g. eq("applicationSource", "mobile")).
 * The spy calls through to the real implementation so nothing else breaks.
 */
const eqSpy = vi.hoisted(() => vi.fn());
const neSpy = vi.hoisted(() => vi.fn());
const isNullSpy = vi.hoisted(() => vi.fn());
const inArraySpy = vi.hoisted(() => vi.fn());
vi.mock("drizzle-orm", async (importActual) => {
  const actual = await importActual<typeof import("drizzle-orm")>();
  return {
    ...actual,
    eq: (...args: Parameters<typeof actual.eq>) => {
      eqSpy(...args);
      return actual.eq(...args);
    },
    ne: (...args: Parameters<typeof actual.ne>) => {
      neSpy(...args);
      return actual.ne(...args);
    },
    isNull: (...args: Parameters<typeof actual.isNull>) => {
      isNullSpy(...args);
      return actual.isNull(...args);
    },
    inArray: (...args: Parameters<typeof actual.inArray>) => {
      inArraySpy(...args);
      return actual.inArray(...args);
    },
  };
});

const gmailBounceMocks = vi.hoisted(() => ({ readGmailDeliveryFailures: vi.fn() }));
vi.mock("../lib/gmailBounceSync.js", () => ({
  readGmailDeliveryFailures: (...args: unknown[]) => gmailBounceMocks.readGmailDeliveryFailures(...args),
  matchGmailBounceToOutreach: vi.fn(() => ({ kind: "unmatched", reason: "no_eligible_send_candidate" })),
}));

const gmailReplyMocks = vi.hoisted(() => ({
  classifyMatchedVenueOutreachReplies: vi.fn(),
  matchGmailReplyToVenueOutreach: vi.fn(),
  readGmailVenueOutreachReplies: vi.fn(),
}));
vi.mock("../lib/gmailReplySync.js", () => ({
  classifyMatchedVenueOutreachReplies: gmailReplyMocks.classifyMatchedVenueOutreachReplies,
  shouldClassifyVenueOutreachReply: (target: {
    gmailReplyAt: Date | null;
    gmailReplyMessageId: string | null;
    gmailReplyClassification: string | null;
    gmailReplyClassificationVersion: number;
  }) => Boolean(
    target.gmailReplyAt &&
    target.gmailReplyMessageId &&
    (
      target.gmailReplyClassification === null ||
      (
        target.gmailReplyClassificationVersion < 2 &&
        ["other", "uncertain"].includes(target.gmailReplyClassification)
      )
    )
  ),
  VENUE_OUTREACH_REPLY_CLASSIFICATION_VERSION: 2,
  gmailReplyReferenceIds: vi.fn(() => []),
  hasPotentialLegacyVenueOutreachTarget: vi.fn(() => false),
  hasPotentialVenueOutreachThreadRecoveryTarget: vi.fn(() => false),
  matchGmailReplyToVenueOutreach: gmailReplyMocks.matchGmailReplyToVenueOutreach,
  matchGmailReplyToLegacyVenueOutreach: vi.fn(() => null),
  matchGmailReplyToVenueOutreachThread: vi.fn(() => null),
  readGmailVenueOutreachReplies: gmailReplyMocks.readGmailVenueOutreachReplies,
  readGmailVenueOutreachThread: vi.fn(async () => []),
}));

const dbMocks = vi.hoisted(() => {
  /**
   * The admin credential table gets its own stateful mini-store so its
   * queries never consume the sequential mocks meant for application
   * queries (which caused ordering collisions between session checks and
   * per-test fixtures).
   */
  const credTable = {
    id: "id",
    passwordHash: "passwordHash",
    sessionVersion: "sessionVersion",
    lastLoginAt: "lastLoginAt",
    passwordChangedAt: "passwordChangedAt",
    failedLoginAttempts: "failedLoginAttempts",
    lockedUntil: "lockedUntil",
    updatedAt: "updatedAt",
  };
  const credState: { rows: Array<Record<string, unknown>>; pendingWrite: Record<string, unknown> | null } = {
    rows: [],
    pendingWrite: null,
  };
  const credChain: Record<string, ReturnType<typeof vi.fn>> = {} as never;
  credChain["where"] = vi.fn(() => credChain);
  credChain["limit"] = vi.fn(async () => credState.rows.map((r) => ({ ...r })));
  credChain["values"] = vi.fn((row: Record<string, unknown>) => {
    credState.pendingWrite = row;
    return credChain;
  });
  credChain["set"] = vi.fn((row: Record<string, unknown>) => {
    if (credState.rows[0]) Object.assign(credState.rows[0], row);
    return credChain;
  });
  credChain["returning"] = vi.fn(async () => {
    if (credState.pendingWrite) {
      const row = {
        id: 1,
        sessionVersion: 1,
        passwordChangedAt: new Date(),
        lastLoginAt: null,
        failedLoginAttempts: 0,
        lockedUntil: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...credState.pendingWrite,
      };
      credState.pendingWrite = null;
      credState.rows = [row];
    }
    return credState.rows.map((r) => ({ ...r }));
  });
  /**
   * The venue business/membership tables get a dedicated chain so the
   * approval bootstrap (business + owner membership + audit inserts) never
   * consumes the sequential mocks meant for application queries.
   */
  const profileTable = {
    id: "id",
    ownerUid: "ownerUid",
    placeId: "placeId",
    placeName: "placeName",
    businessName: "businessName",
    contactEmail: "contactEmail",
    applicationStatus: "applicationStatus",
    applicationSource: "applicationSource",
    applicationApplicantUid: "applicationApplicantUid",
    assignedAgentId: "assignedAgentId",
    isApproved: "isApproved",
    isVerified: "isVerified",
    submittedAt: "submittedAt",
    createdAt: "createdAt",
    updatedAt: "updatedAt",
    tagline: "tagline",
    description: "description",
    coverPhotoUrl: "coverPhotoUrl",
    logoUrl: "logoUrl",
    venueType: "venueType",
    venueTypeSource: "venueTypeSource",
    websiteUrl: "websiteUrl",
    lat: "lat",
    lng: "lng",
    qrToken: "qrToken",
    reviewedAt: "reviewedAt",
    approvedAt: "approvedAt",
  };
  const pushProfileTable = {
    uid: "profileUid",
    pushToken: "profilePushToken",
  };
  const pushProfileChain: Record<string, ReturnType<typeof vi.fn>> = {} as never;
  pushProfileChain["where"] = vi.fn(() => pushProfileChain);
  pushProfileChain["limit"] = vi.fn(async () => [
    { pushToken: "ExponentPushToken[venue-owner-applicant]" },
  ]);
  const historyTable = {
    id: "id",
    venueOwnerProfileId: "venueOwnerProfileId",
    eventType: "eventType",
    fromStatus: "fromStatus",
    toStatus: "toStatus",
    actorRole: "actorRole",
    actorUid: "actorUid",
    applicantMessage: "applicantMessage",
    internalNote: "internalNote",
    metadata: "metadata",
    createdAt: "createdAt",
  };
  const bizTable = {
    id: "bizId",
    venueOwnerProfileId: "venueOwnerProfileId",
    placeId: "placeId",
    legalName: "legalName",
    createdByUid: "createdByUid",
    isActive: "isActive",
  };
  const bizChain: Record<string, ReturnType<typeof vi.fn>> = {} as never;
  bizChain["values"] = vi.fn(() => bizChain);
  bizChain["onConflictDoNothing"] = vi.fn(() => bizChain);
  bizChain["where"] = vi.fn(() => bizChain);
  bizChain["limit"] = vi.fn(async () => [{ id: 1 }]);
  bizChain["returning"] = vi.fn(async () => [{ id: 1 }]);
  const chain = {
    select: vi.fn().mockReturnThis(),
    from: vi.fn(),
    where: vi.fn().mockReturnThis(),
    orderBy: vi.fn(),
    leftJoin: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    groupBy: vi.fn(),
    limit: vi.fn(),
    for: vi.fn(),
    insert: vi.fn(),
    values: vi.fn().mockReturnThis(),
    update: vi.fn(),
    delete: vi.fn(),
    onConflictDoUpdate: vi.fn(),
    set: vi.fn().mockReturnThis(),
    returning: vi.fn(),
    execute: vi.fn().mockResolvedValue(undefined),
    transaction: vi.fn(),
  };
  const contentTables = {
    events: { id: "eventId", placeId: "eventPlaceId", ownerUid: "eventOwnerUid" },
    rewards: { id: "rewardId", placeId: "rewardPlaceId", ownerUid: "rewardOwnerUid", status: "rewardStatus", winnerUid: "rewardWinnerUid" },
    announcements: { id: "announcementId", placeId: "announcementPlaceId", ownerUid: "announcementOwnerUid", isPinned: "announcementIsPinned" },
  };
  return {
    chain,
    credChain,
    credState,
    credTable,
    profileTable,
    pushProfileTable,
    pushProfileChain,
    historyTable,
    bizChain,
    bizTable,
    contentTables,
  };
});

vi.mock("@workspace/db", () => ({
  db: dbMocks.chain,
  venueOwnerProfilesTable: dbMocks.profileTable,
  venueApplicationHistoryTable: dbMocks.historyTable,
  venueApplicationInviteTokensTable: {
    id: "inviteTokenId",
    tokenHash: "tokenHash",
    invitedEmail: "invitedEmail",
    businessName: "inviteBusinessName",
    expiresAt: "inviteExpiresAt",
    consumedAt: "inviteConsumedAt",
    applicationId: "inviteApplicationId",
    createdAt: "inviteCreatedAt",
  },
  venueManagerRegistrationTokensTable: {
    id: "registrationTokenId",
    consumedAt: "registrationConsumedAt",
    expiresAt: "registrationExpiresAt",
  },
  venueOutreachEmailLogsTable: {
    id: "outreachLogId",
    venueOwnerProfileId: "outreachProfileId",
    applicationInviteTokenId: "outreachInviteTokenId",
    registrationTokenId: "outreachRegistrationTokenId",
    businessName: "outreachBusinessName",
    recipientEmail: "outreachRecipientEmail",
    placeId: "outreachPlaceId",
    createdAt: "outreachCreatedAt",
    deliveryStatus: "outreachDeliveryStatus",
    sentAt: "outreachSentAt",
    gmailBounceMessageId: "outreachGmailBounceMessageId",
    gmailRfcMessageId: "outreachGmailRfcMessageId",
    retryOfLogId: "outreachRetryOfLogId",
    bouncedAt: "outreachBouncedAt",
  },
  venueOutreachFollowUpsTable: {
    venueKey: "followUpVenueKey",
    nextActionNote: "nextActionNote",
    nextActionDueDate: "nextActionDueDate",
    manualInterestLevel: "manualInterestLevel",
    updatedAt: "followUpUpdatedAt",
  },
  venueOutreachManualReplyEventsTable: {
    id: "manualReplyId",
    venueKey: "manualReplyVenueKey",
    action: "manualReplyAction",
    actorUid: "manualReplyActorUid",
    createdAt: "manualReplyCreatedAt",
  },
  venueOutreachEmailSuppressionsTable: {
    email: "suppressedEmail",
    actorUid: "suppressionActorUid",
    createdAt: "suppressionCreatedAt",
    updatedAt: "suppressionUpdatedAt",
  },
  salesAgentsTable: { id: "salesAgentId", displayName: "salesAgentDisplayName" },
  venueAdminCredentialsTable: dbMocks.credTable,
  venueBusinessesTable: dbMocks.bizTable,
  venueMembershipsTable: dbMocks.bizTable,
  venueMembershipAuditTable: dbMocks.bizTable,
  venueEventsTable: dbMocks.contentTables.events,
  venueEventRsvpsTable: {},
  eventAttendanceTable: { eventType: "eventType", eventId: "eventId" },
  venueRewardsTable: dbMocks.contentTables.rewards,
  venueAnnouncementsTable: dbMocks.contentTables.announcements,
  hubCheckinsTable: {},
  profilesTable: dbMocks.pushProfileTable,
}));

vi.mock("../middlewares/requireUid", () => ({
  requireUid: (req: { uid?: string }, _res: unknown, next: () => void) => {
    req.uid = "venue-owner-uid";
    next();
  },
}));

vi.mock("../middlewares/rateLimit", () => ({
  createUserRateLimiter: () => (_req: unknown, _res: unknown, next: () => void) => next(),
  createIpRateLimiter: () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));

const pushMock = vi.fn().mockResolvedValue({ sent: true });
vi.mock("../lib/push", () => ({
  sendPush: vi.fn().mockResolvedValue(undefined),
  sendPushWithStatus: (...args: unknown[]) => pushMock(...args),
}));

const imageStorage = vi.hoisted(() => {
  const file = { delete: vi.fn().mockResolvedValue(undefined) };
  return {
    file,
    getObjectEntityUploadURL: vi.fn().mockResolvedValue("https://storage.googleapis.com/bucket/private/uploads/123e4567-e89b-42d3-a456-426614174000"),
    normalizeObjectEntityPath: vi.fn().mockReturnValue("/objects/uploads/123e4567-e89b-42d3-a456-426614174000"),
    getObjectEntityFile: vi.fn().mockResolvedValue(file),
    getObjectMagicBytes: vi.fn().mockResolvedValue(Buffer.from([0xff, 0xd8, 0xff, 0x00])),
  };
});
vi.mock("../lib/objectStorage", () => ({ ObjectStorageService: vi.fn(function () { return imageStorage; }) }));

const touristAttractionStorage = vi.hoisted(() => {
  const files = new Map<string, { bytes: Buffer; options: Record<string, unknown> }>();
  const bucket = {
    name: "test-tourist-attractions",
    file: vi.fn((objectPath: string) => ({
      save: vi.fn(async (bytes: Buffer, options: Record<string, unknown>) => {
        files.set(objectPath, { bytes, options });
      }),
      makePublic: vi.fn().mockResolvedValue(undefined),
      setMetadata: vi.fn().mockResolvedValue(undefined),
      delete: vi.fn(async () => {
        files.delete(objectPath);
      }),
    })),
  };
  const storage = { bucket: vi.fn(() => bucket) };
  return {
    bucket,
    storage,
    files,
    adminStorage: vi.fn(() => storage),
  };
});
vi.mock("../lib/firebaseAdmin", () => ({
  adminAuth: () => ({ getUsers: vi.fn().mockResolvedValue({ users: [] }) }),
  adminStorage: touristAttractionStorage.adminStorage,
}));

import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import { WORLD_TOURIST_ATTRACTIONS } from "../lib/worldTouristAttractions.js";
import venueOwnerRouter from "./venueOwner";

const app = express();
app.use(express.json());
app.use(cookieParser(process.env["SESSION_SECRET"]));
app.use("/api", venueOwnerRouter);

type Status =
  | "submitted"
  | "under_review"
  | "resubmitted"
  | "changes_requested"
  | "approved"
  | "rejected"
  | "withdrawn"
  | "expired";

function application(
  overrides: { id?: number; applicationStatus?: Status; applicationSource?: string | null } = {},
) {
  return {
    id: overrides.id ?? 7,
    ownerUid: "venue-owner-uid",
    placeId: "google-place-1",
    placeName: "The Corner",
    businessName: "Corner Social",
    lat: "40.7128",
    lng: "-74.006",
    tagline: null,
    description: null,
    coverPhotoUrl: null,
    logoUrl: null,
    verificationDocUrl: "https://example.com/proof.pdf",
    registrationNotes: null,
    isApproved: false,
    isVerified: false,
    rejectionReason: null,
    applicationStatus: overrides.applicationStatus ?? "submitted",
    applicationSource: "applicationSource" in overrides ? overrides.applicationSource : null,
    submittedAt: new Date("2026-07-01T10:00:00.000Z"),
    reviewedAt: null,
    approvedAt: null,
    rejectedAt: null,
    withdrawnAt: null,
    expiredAt: null,
    createdAt: new Date("2026-07-01T10:00:00.000Z"),
    updatedAt: new Date("2026-07-01T10:00:00.000Z"),
  };
}

/** Builds a signed cookie through setup, then returns its supertest agent. */
async function signedInAgent() {
  const agent = request.agent(app);
  const res = await agent.post("/api/admin/venue-owner/setup").send({
    bootstrapCode: "test-admin-bootstrap",
    password: "SecurePassword1",
  });
  expect(res.status).toBe(200);
  return agent;
}

function configureTouristAttractionPersistenceStore() {
  const state = {
    profiles: [] as Array<Record<string, any>>,
    histories: [] as Array<Record<string, any>>,
    businesses: [] as Array<Record<string, any>>,
  };
  const chain = dbMocks.chain;
  let selectedTable: unknown;
  let operation: "select" | "insert" | "update" = "select";
  let pendingValues: Record<string, any> | null = null;
  let pendingSet: Record<string, any> | null = null;
  let updatedProfile: Record<string, any> | null = null;
  let updateIndex = 0;
  let nextProfileId = 1;

  chain.select.mockImplementation(() => {
    operation = "select";
    return chain;
  });
  chain.from.mockImplementation((table: unknown) => {
    if (table === dbMocks.credTable) return dbMocks.credChain;
    selectedTable = table;
    return chain;
  });
  chain.insert.mockImplementation((table: unknown) => {
    operation = "insert";
    selectedTable = table;
    return chain;
  });
  chain.update.mockImplementation((table: unknown) => {
    operation = "update";
    selectedTable = table;
    return chain;
  });
  chain.values.mockImplementation((values: Record<string, any>) => {
    pendingValues = values;
    if (selectedTable === dbMocks.historyTable) state.histories.push(values);
    if (selectedTable === dbMocks.bizTable) state.businesses.push(values);
    return chain;
  });
  chain.set.mockImplementation((values: Record<string, any>) => {
    pendingSet = values;
    return chain;
  });
  chain.where.mockImplementation(() => {
    if (operation === "select" && selectedTable === dbMocks.profileTable) {
      updateIndex = 0;
      return Promise.resolve([...state.profiles]);
    }
    if (operation === "update" && selectedTable === dbMocks.profileTable) {
      updatedProfile = state.profiles[updateIndex++] ?? null;
      if (updatedProfile && pendingSet) Object.assign(updatedProfile, pendingSet);
      return chain;
    }
    return chain;
  });
  chain.returning.mockImplementation(async () => {
    if (operation === "insert" && selectedTable === dbMocks.profileTable && pendingValues) {
      const profile = { ...pendingValues, id: nextProfileId++ };
      state.profiles.push(profile);
      return [profile];
    }
    if (operation === "insert" && selectedTable === dbMocks.bizTable) {
      return [{ id: state.businesses.length }];
    }
    if (operation === "update" && selectedTable === dbMocks.profileTable && updatedProfile) {
      return [{ id: updatedProfile.id }];
    }
    return [];
  });
  chain.execute.mockResolvedValue(undefined);
  chain.transaction.mockImplementation(async (callback: (tx: typeof chain) => unknown) =>
    callback(chain),
  );

  return state;
}

function deletedOutreachTableKinds(): string[] {
  return dbMocks.chain.delete.mock.calls.map(([table]) => {
    const columnNames = new Set(Object.values(table as Record<string, unknown>));
    if (columnNames.has("outreachLogId")) return "outreach-history";
    if (columnNames.has("followUpVenueKey")) return "follow-up";
    if (columnNames.has("inviteTokenId")) return "application-invite";
    if (columnNames.has("registrationTokenId")) return "registration-invite";
    if (columnNames.has("suppressedEmail")) return "suppression";
    if (columnNames.has("metadata")) return "application-history";
    if (columnNames.has("ownerUid")) return "venue-profile";
    return "unexpected";
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  dbMocks.chain.where.mockReset();
  dbMocks.chain.orderBy.mockReset();
  dbMocks.chain.groupBy.mockReset();
  dbMocks.chain.limit.mockReset();
  dbMocks.chain.for.mockReset();
  dbMocks.chain.returning.mockReset();
  imageStorage.getObjectMagicBytes.mockReset();
  gmailReplyMocks.readGmailVenueOutreachReplies.mockReset();
  gmailReplyMocks.matchGmailReplyToVenueOutreach.mockReset();
  gmailReplyMocks.classifyMatchedVenueOutreachReplies.mockReset();
  dbMocks.credState.rows = [];
  dbMocks.credState.pendingWrite = null;
  dbMocks.chain.select.mockReturnThis();
  dbMocks.chain.from.mockImplementation((table: unknown) =>
    table === dbMocks.credTable
      ? dbMocks.credChain
      : table === dbMocks.bizTable
        ? dbMocks.bizChain
        : table === dbMocks.pushProfileTable
          ? dbMocks.pushProfileChain
          : dbMocks.chain,
  );
  dbMocks.chain.insert.mockImplementation((table: unknown) =>
    table === dbMocks.credTable
      ? dbMocks.credChain
      : table === dbMocks.bizTable
        ? dbMocks.bizChain
        : dbMocks.chain,
  );
  dbMocks.chain.update.mockImplementation((table: unknown) =>
    table === dbMocks.credTable ? dbMocks.credChain : dbMocks.chain,
  );
  dbMocks.chain.delete.mockReturnValue(dbMocks.chain);
  dbMocks.chain.where.mockReturnThis();
  dbMocks.chain.for.mockReturnThis();
  dbMocks.chain.set.mockReturnThis();
  dbMocks.chain.values.mockReturnThis();
  dbMocks.chain.onConflictDoUpdate.mockReturnThis();
  dbMocks.chain.orderBy.mockResolvedValue([]);
  dbMocks.chain.groupBy.mockResolvedValue([]);
  dbMocks.chain.limit.mockResolvedValue([]);
  dbMocks.chain.returning.mockResolvedValue([]);
  dbMocks.chain.transaction.mockImplementation(
    async (cb: (tx: typeof dbMocks.chain) => unknown) => cb(dbMocks.chain),
  );
  imageStorage.getObjectMagicBytes.mockResolvedValue(Buffer.from([0xff, 0xd8, 0xff, 0x00]));
  gmailReplyMocks.readGmailVenueOutreachReplies.mockResolvedValue({
    messages: [],
    scannedCount: 0,
    truncated: false,
  });
  gmailReplyMocks.matchGmailReplyToVenueOutreach.mockReturnValue(null);
  gmailReplyMocks.classifyMatchedVenueOutreachReplies.mockResolvedValue({
    classifications: [],
    attemptedCount: 0,
    failedCount: 0,
    deferredCount: 0,
  });
});

describe("admin session authorization", () => {
  const guarded: Array<[string, string]> = [
    ["get", "/api/admin/venue-owner/places/search?query=cafe"],
    ["get", "/api/admin/venue-owner/openstreetmap/attractions?country=VN"],
    ["post", "/api/admin/venue-owner/venues"],
    ["get", "/api/admin/venue-owner/applications"],
    ["get", "/api/admin/venue-owner/applications/7"],
    ["post", "/api/admin/venue-owner/applications/7/start-review"],
    ["post", "/api/admin/venue-owner/applications/7/approve"],
    ["post", "/api/admin/venue-owner/applications/7/reject"],
    ["post", "/api/admin/venue-owner/applications/7/request-changes"],
    ["post", "/api/admin/venue-owner/applications/7/withdraw"],
    ["post", "/api/admin/venue-owner/applications/7/notes"],
    ["get", "/api/admin/venue-owner/outreach/history"],
    ["delete", "/api/admin/venue-owner/outreach/history"],
    ["post", "/api/admin/venue-owner/outreach/sync-gmail-replies"],
    ["post", "/api/admin/venue-owner/outreach/classify-pending-replies"],
    ["put", "/api/admin/venue-owner/outreach/email-suppression"],
    ["post", "/api/admin/venue-owner/outreach/manual-reply"],
    ["delete", "/api/admin/venue-owner/outreach/failed"],
    ["put", "/api/admin/venue-owner/outreach/history/12/bounce"],
    ["put", "/api/admin/venue-owner/outreach/history/12/place"],
    ["get", "/api/admin/venue-owner/venues/7/events"],
    ["post", "/api/admin/venue-owner/venues/7/events"],
    ["delete", "/api/admin/venue-owner/venues/7"],
    ["get", "/api/admin/venue-owner/venues/7/rewards"],
    ["post", "/api/admin/venue-owner/venues/7/rewards"],
    ["get", "/api/admin/venue-owner/venues/7/announcements"],
    ["post", "/api/admin/venue-owner/venues/7/announcements"],
    ["post", "/api/admin/venue-owner/venues/7/images/upload"],
    ["post", "/api/admin/venue-owner/venues/7/images/confirm"],
  ];

  it.each(guarded)("rejects %s %s without a session", async (method, path) => {
    const res = await (method === "get"
      ? request(app).get(path)
      : method === "put"
        ? request(app).put(path).send({ placeId: "maps-place-1" })
        : method === "delete"
          ? request(app).delete(path).send({ confirm: true, expectedFailedEmailCount: 1 })
          : request(app).post(path).send({ reason: "not ok", message: "fix it", internalNote: "x" }));
    expect(res.status).toBe(401);
    expect(dbMocks.chain.update).not.toHaveBeenCalled();
  });

  it("rejects follow-up saves without an admin session", async () => {
    const res = await request(app)
      .put("/api/admin/venue-owner/outreach/follow-ups")
      .send({
        venueKey: "prospect:corner social|owner@example.com",
        nextActionNote: "Call next week",
        nextActionDueDate: "2026-10-20",
      });
    expect(res.status).toBe(401);
    expect(dbMocks.chain.insert).not.toHaveBeenCalled();
  });

  it("rejects outreach history deletion when the venue history has changed", async () => {
    const agent = await signedInAgent();
    const response = await agent
      .delete("/api/admin/venue-owner/outreach/history")
      .send({
        venueKey: "profile:71",
        eventIds: ["13"],
        confirm: true,
      });

    expect(response.status).toBe(409);
    expect(response.body.message).toContain("history changed");
    expect(dbMocks.chain.delete).not.toHaveBeenCalled();
  });

  it("removes only legacy outreach history and its follow-up for a confirmed venue", async () => {
    const agent = await signedInAgent();
    dbMocks.chain.where.mockResolvedValueOnce([{
      id: 201,
      venueOwnerProfileId: 71,
      businessName: "Corner Social",
      placeId: null,
      recipientEmail: "owner@example.com",
    }]);

    const response = await agent
      .delete("/api/admin/venue-owner/outreach/history")
      .send({
        venueKey: "profile:71",
        eventIds: ["legacy-history-201"],
        confirm: true,
      });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      venueKey: "profile:71",
      deletedEmailCount: 1,
      revokedInvitationCount: 0,
    });
    expect(dbMocks.chain.delete).toHaveBeenCalledTimes(2);
    expect(dbMocks.chain.delete.mock.calls.some(([table]) =>
      typeof table === "object" && table !== null && "ownerUid" in table,
    )).toBe(false);
  });

  it("removes logged sends, revokes unused invitations, and preserves blocks and applications", async () => {
    const agent = await signedInAgent();
    dbMocks.chain.where
      .mockResolvedValueOnce([
        {
          log: {
            id: 42,
            venueOwnerProfileId: null,
            placeId: "maps-place-71",
            businessName: "Corner Social",
            recipientEmail: "owner@example.com",
            applicationInviteTokenId: 31,
            registrationTokenId: null,
          },
          applicationInvite: { id: 31, applicationId: null, consumedAt: null },
        },
        {
          log: {
            id: 43,
            venueOwnerProfileId: null,
            placeId: "maps-place-71",
            businessName: "Corner Social",
            recipientEmail: "owner@example.com",
            applicationInviteTokenId: null,
            registrationTokenId: 91,
          },
          applicationInvite: null,
        },
      ])
      .mockResolvedValueOnce([{ id: 91, consumedAt: null }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    dbMocks.chain.returning
      .mockResolvedValueOnce([{ id: 31 }])
      .mockResolvedValueOnce([{ id: 91 }]);

    const response = await agent
      .delete("/api/admin/venue-owner/outreach/history")
      .send({
        venueKey: "place:maps-place-71",
        eventIds: ["42", "43"],
        confirm: true,
      });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      venueKey: "place:maps-place-71",
      deletedEmailCount: 2,
      revokedInvitationCount: 2,
    });
    expect(deletedOutreachTableKinds()).toEqual([
      "outreach-history",
      "follow-up",
      "application-invite",
      "registration-invite",
    ]);
    expect(gmailBounceMocks.readGmailDeliveryFailures).not.toHaveBeenCalled();
  });

  it("keeps used, application-linked, and consumed invitation tokens", async () => {
    const agent = await signedInAgent();
    const consumedAt = new Date("2026-10-10T08:00:00.000Z");
    dbMocks.chain.where
      .mockResolvedValueOnce([
        {
          log: {
            id: 44,
            venueOwnerProfileId: null,
            placeId: "maps-place-71",
            businessName: "Corner Social",
            recipientEmail: "owner@example.com",
            applicationInviteTokenId: 32,
            registrationTokenId: null,
          },
          applicationInvite: { id: 32, applicationId: null, consumedAt },
        },
        {
          log: {
            id: 45,
            venueOwnerProfileId: null,
            placeId: "maps-place-71",
            businessName: "Corner Social",
            recipientEmail: "owner@example.com",
            applicationInviteTokenId: 33,
            registrationTokenId: null,
          },
          applicationInvite: { id: 33, applicationId: 71, consumedAt: null },
        },
        {
          log: {
            id: 46,
            venueOwnerProfileId: null,
            placeId: "maps-place-71",
            businessName: "Corner Social",
            recipientEmail: "owner@example.com",
            applicationInviteTokenId: null,
            registrationTokenId: 92,
          },
          applicationInvite: null,
        },
      ])
      .mockResolvedValueOnce([{ id: 71, placeId: "maps-place-71" }])
      .mockResolvedValueOnce([{ id: 92, consumedAt }]);

    const response = await agent
      .delete("/api/admin/venue-owner/outreach/history")
      .send({
        venueKey: "place:maps-place-71",
        eventIds: ["44", "45", "46"],
        confirm: true,
      });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      venueKey: "place:maps-place-71",
      deletedEmailCount: 3,
      revokedInvitationCount: 0,
    });
    expect(deletedOutreachTableKinds()).toEqual(["outreach-history", "follow-up"]);
    expect(dbMocks.chain.returning).not.toHaveBeenCalled();
    expect(gmailBounceMocks.readGmailDeliveryFailures).not.toHaveBeenCalled();
  });

  it("reports first-time setup before a password exists", async () => {
    const res = await request(app).get("/api/admin/venue-owner/setup");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ setupRequired: true, serverConfigured: true });
  });

  it("creates a password hash during setup without returning password material", async () => {
    const res = await request(app).post("/api/admin/venue-owner/setup").send({
      bootstrapCode: "test-admin-bootstrap",
      password: "SecurePassword1",
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual(expect.objectContaining({ authenticated: true }));
    expect(JSON.stringify(res.body)).not.toContain("password");
    expect(dbMocks.credChain["values"]).toHaveBeenCalledWith(expect.objectContaining({
      passwordHash: expect.stringMatching(/^scrypt\$/),
    }));
  });

  it("refuses an invalid bootstrap code without issuing a cookie", async () => {
    const res = await request(app)
      .post("/api/admin/venue-owner/setup")
      .send({ bootstrapCode: "wrong-code", password: "SecurePassword1" });
    expect(res.status).toBe(401);
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("refuses sign-in until a password is configured", async () => {
    const res = await request(app).post("/api/admin/venue-owner/session").send({ password: "SecurePassword1" });
    expect(res.status).toBe(428);
  });

  it("does not accept the retired header-secret review endpoints", async () => {
    const res = await request(app)
      .get("/api/admin/venue-owner/pending")
      .set("x-admin-secret", "test-admin-secret");
    expect(res.status).toBe(404);
  });

  it("logs out by clearing the HttpOnly session cookie", async () => {
    const agent = await signedInAgent();
    const res = await agent.delete("/api/admin/venue-owner/session");
    expect(res.status).toBe(204);
    const protectedRes = await agent.get("/api/admin/venue-owner/applications");
    expect(protectedRes.status).toBe(401);
  });
});

describe("admin venue Places search", () => {
  it("keeps same-name branches individually identifiable by Google Place ID", async () => {
    const agent = await signedInAgent();
    vi.stubEnv("GOOGLE_API_KEY", "test-google-key");
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({
        places: [
          {
            id: "corner-north",
            displayName: { text: "Corner Social" },
            formattedAddress: "10 North Street, London",
            location: { latitude: 51.51, longitude: -0.12 },
          },
          {
            id: "corner-south",
            displayName: { text: "Corner Social" },
            formattedAddress: "80 South Street, London",
            location: { latitude: 51.49, longitude: -0.11 },
          },
        ],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const response = await agent
        .get("/api/admin/venue-owner/places/search")
        .query({ query: "Corner Social London" });

      expect(response.status).toBe(200);
      expect(response.body.places).toEqual([
        expect.objectContaining({
          placeId: "corner-north",
          placeName: "Corner Social",
          address: "10 North Street, London",
        }),
        expect.objectContaining({
          placeId: "corner-south",
          placeName: "Corner Social",
          address: "80 South Street, London",
        }),
      ]);
    } finally {
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    }
  });
});

describe("venue registration draft PDF upload", () => {
  const operationId = "8e735602-b648-4786-9a8f-dfc1c9847c48";

  it.each([
    ["string", JSON.stringify("%PDF-not-a-binary-buffer"), 400],
    ["array", JSON.stringify(["%PDF-not-a-binary-buffer"]), 415],
  ])("rejects a JSON %s instead of treating it as a PDF", async (_kind, body, status) => {
    const agent = await signedInAgent();
    const response = await agent
      .post("/api/admin/venue-owner/applications/1/registration-draft")
      .set("Content-Type", "application/json")
      .set("X-Venue-Draft-Operation", operationId)
      .send(body);

    expect(response.status).toBe(status);
    if (status === 415) {
      expect(response.body.message).toMatch(/application\/pdf/i);
    }
  });

  it("rejects non-PDF bytes even when sent as application/pdf", async () => {
    const agent = await signedInAgent();
    const response = await agent
      .post("/api/admin/venue-owner/applications/1/registration-draft")
      .set("Content-Type", "application/pdf")
      .set("X-Venue-Draft-Operation", operationId)
      .send(Buffer.from("not a PDF"));

    expect(response.status).toBe(400);
    expect(response.body.message).toBe("Upload a valid PDF file.");
  });
});

describe("world tourist attraction import retries", () => {
  it("avoids duplicate profiles, preserves an existing photo, and keeps photo credits private", async () => {
    const agent = await signedInAgent();
    const state = configureTouristAttractionPersistenceStore();
    touristAttractionStorage.files.clear();
    const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const fetchMock = vi.fn(async (input: URL | string) => {
      const sourceUrl = String(input);
      return {
        ok: true,
        status: 200,
        url: sourceUrl,
        headers: { get: (name: string) => name.toLowerCase() === "content-type" ? "image/jpeg" : null },
        arrayBuffer: async () => jpegBytes.buffer,
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const firstImport = await agent
        .post("/api/admin/venue-owner/tourist-attractions/import-world")
        .send({});

      expect(firstImport.status, JSON.stringify({
        body: firstImport.body,
        text: firstImport.text,
        imageRequests: fetchMock.mock.calls.length,
        savedFiles: touristAttractionStorage.files.size,
      })).toBe(200);
      expect(firstImport.body).toMatchObject({
        total: 40,
        added: 40,
        updated: 0,
        photosUploaded: 40,
      });
      expect(state.profiles).toHaveLength(40);
      expect(new Set(state.profiles.map((profile) => profile.placeId)).size).toBe(40);
      expect(state.businesses).toHaveLength(40);
      expect(fetchMock).toHaveBeenCalledTimes(40);
      expect(touristAttractionStorage.files).toHaveProperty("size", 40);

      const attraction = WORLD_TOURIST_ATTRACTIONS[0]!;
      const profile = state.profiles.find((item) => item.placeId === attraction.placeId)!;
      expect(profile.description).toBe(attraction.description);
      expect(profile.description).not.toMatch(/wikimedia|commons|creativecommons|photo:/i);

      const history = state.histories.find((item) => item.venueOwnerProfileId === profile.id)!;
      expect(history.internalNote).toMatch(/photo credits and license details/i);
      expect(history.metadata).toMatchObject({
        touristAttractionImport: "worldwide_catalog",
        photoSourceUrl: attraction.photo.sourceUrl,
        photoArtist: attraction.photo.artist,
        photoLicense: attraction.photo.license,
        photoLicenseUrl: attraction.photo.licenseUrl,
      });

      const storedPhotoPath = [...touristAttractionStorage.files.keys()]
        .find((path) => path.includes(attraction.placeId))!;
      const storedPhoto = touristAttractionStorage.files.get(storedPhotoPath)!;
      const storageMetadata = storedPhoto.options["metadata"] as {
        metadata: Record<string, unknown>;
      };
      expect(storageMetadata.metadata).toMatchObject({
        sourceUrl: attraction.photo.sourceUrl,
        artist: attraction.photo.artist,
        license: attraction.photo.license,
        licenseUrl: attraction.photo.licenseUrl,
      });

      const existingPhotoUrl = "https://storage.googleapis.com/venue-media/existing-cover.jpg";
      profile.coverPhotoUrl = existingPhotoUrl;
      const storedFileCountBeforeRetry = touristAttractionStorage.files.size;
      const historyCountBeforeRetry = state.histories.length;
      const secondImport = await agent
        .post("/api/admin/venue-owner/tourist-attractions/import-world")
        .send({});

      expect(secondImport.status).toBe(200);
      expect(secondImport.body).toMatchObject({
        total: 40,
        added: 0,
        updated: 40,
        photosUploaded: 0,
      });
      expect(state.profiles).toHaveLength(40);
      expect(new Set(state.profiles.map((item) => item.placeId)).size).toBe(40);
      expect(state.businesses).toHaveLength(40);
      expect(profile.coverPhotoUrl).toBe(existingPhotoUrl);
      expect(fetchMock).toHaveBeenCalledTimes(40);
      expect(touristAttractionStorage.files.size).toBe(storedFileCountBeforeRetry);
      expect(state.histories).toHaveLength(historyCountBeforeRetry + 40);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("follows only bounded redirects to approved Wikimedia photo hosts", async () => {
    const agent = await signedInAgent();
    const state = configureTouristAttractionPersistenceStore();
    touristAttractionStorage.files.clear();
    const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const redirectUrl = "https://upload.wikimedia.org/wikipedia/commons/safe-redirect.jpg";
    const fetchMock = vi.fn(async (input: URL | string, init?: RequestInit) => {
      const url = String(input);
      if (url === redirectUrl) {
        return {
          ok: true,
          status: 200,
          url,
          headers: { get: (name: string) => name.toLowerCase() === "content-type" ? "image/jpeg" : null },
          arrayBuffer: async () => jpegBytes.buffer,
        };
      }
      return {
        ok: false,
        status: 302,
        url,
        headers: { get: (name: string) => name.toLowerCase() === "location" ? redirectUrl : null },
        arrayBuffer: async () => new ArrayBuffer(0),
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const response = await agent
        .post("/api/admin/venue-owner/tourist-attractions/import-world")
        .send({});

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ total: 40, photosUploaded: 40 });
      expect(fetchMock).toHaveBeenCalledTimes(80);
      expect(fetchMock.mock.calls.every(([, init]) => init?.redirect === "manual")).toBe(true);
      expect(state.profiles).toHaveLength(40);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("rejects redirects to hosts outside the Wikimedia allowlist before requesting them", async () => {
    const agent = await signedInAgent();
    const state = configureTouristAttractionPersistenceStore();
    touristAttractionStorage.files.clear();
    const fetchMock = vi.fn(async (input: URL | string, init?: RequestInit) => ({
      ok: false,
      status: 302,
      url: String(input),
      headers: {
        get: (name: string) =>
          name.toLowerCase() === "location" ? "http://127.0.0.1/internal" : null,
      },
      arrayBuffer: async () => new ArrayBuffer(0),
    }));
    vi.stubGlobal("fetch", fetchMock);

    try {
      const response = await agent
        .post("/api/admin/venue-owner/tourist-attractions/import-world")
        .send({});

      expect(response.status).toBe(502);
      expect(fetchMock).toHaveBeenCalledTimes(40);
      expect(fetchMock.mock.calls.every(([, init]) => init?.redirect === "manual")).toBe(true);
      expect(fetchMock.mock.calls.some(([input]) => String(input).startsWith("http://127.0.0.1"))).toBe(false);
      expect(state.profiles).toHaveLength(0);
      expect(touristAttractionStorage.files.size).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("venue outreach history", () => {
  const singleRecipientBounce = {
    gmailMessageId: "gmail-bounce-1",
    gmailThreadId: "gmail-thread-1",
    recipientEmail: "owner@example.com",
    recipientCount: 1,
    recipientMismatch: false,
    originalMessageId: "<outgoing-1@example.com>",
    originalSentAt: new Date("2026-10-18T10:00:00.000Z"),
    receivedAt: new Date("2026-10-18T10:01:00.000Z"),
    status: "5.1.1",
    reason: "Mailbox unavailable",
  };

  it("links a verified Gmail notice only to an eligible send with no prior bounce", async () => {
    gmailBounceMocks.readGmailDeliveryFailures.mockResolvedValue({
      messages: [singleRecipientBounce],
      scannedCount: 1,
      truncated: false,
    });
    const agent = await signedInAgent();
    dbMocks.chain.returning.mockResolvedValueOnce([{ id: 12 }]);

    const response = await agent
      .put("/api/admin/venue-owner/outreach/history/12/bounce")
      .send({ gmailMessageId: singleRecipientBounce.gmailMessageId, confirm: true });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: "12",
      gmailBounceMessageId: singleRecipientBounce.gmailMessageId,
      repeatBounceCleared: false,
    });
    expect(dbMocks.chain.set).toHaveBeenCalledWith(expect.objectContaining({
      deliveryStatus: "bounced",
      gmailBounceMessageId: singleRecipientBounce.gmailMessageId,
      gmailBounceStatus: "5.1.1",
      gmailBounceReason: "Mailbox unavailable",
    }));
    expect(eqSpy).toHaveBeenCalledWith("outreachLogId", 12);
    expect(inArraySpy).toHaveBeenCalledWith("outreachDeliveryStatus", [
      "sent",
      "delivery_uncertain",
      "sending",
    ]);
    expect(isNullSpy).toHaveBeenCalledWith("outreachGmailBounceMessageId");
    expect(gmailBounceMocks.readGmailDeliveryFailures).toHaveBeenCalledOnce();
  });

  it("returns a conflict if the send became ineligible before the update", async () => {
    gmailBounceMocks.readGmailDeliveryFailures.mockResolvedValue({
      messages: [singleRecipientBounce],
      scannedCount: 1,
      truncated: false,
    });
    const agent = await signedInAgent();
    dbMocks.chain.returning.mockResolvedValueOnce([]);

    const response = await agent
      .put("/api/admin/venue-owner/outreach/history/12/bounce")
      .send({ gmailMessageId: singleRecipientBounce.gmailMessageId, confirm: true });

    expect(response.status).toBe(409);
    expect(dbMocks.chain.update).toHaveBeenCalled();
  });

  it("does not link a multi-recipient notice or reuse a notice already linked elsewhere", async () => {
    gmailBounceMocks.readGmailDeliveryFailures.mockResolvedValue({
      messages: [{ ...singleRecipientBounce, recipientCount: 2 }],
      scannedCount: 1,
      truncated: false,
    });
    const agent = await signedInAgent();
    const multiRecipient = await agent
      .put("/api/admin/venue-owner/outreach/history/12/bounce")
      .send({ gmailMessageId: singleRecipientBounce.gmailMessageId, confirm: true });

    expect(multiRecipient.status).toBe(409);
    expect(dbMocks.chain.update).not.toHaveBeenCalled();

    gmailBounceMocks.readGmailDeliveryFailures.mockResolvedValue({
      messages: [singleRecipientBounce],
      scannedCount: 1,
      truncated: false,
    });
    dbMocks.chain.returning.mockRejectedValueOnce(
      Object.assign(new Error("unique constraint"), { cause: { code: "23505" } }),
    );
    const alreadyLinked = await agent
      .put("/api/admin/venue-owner/outreach/history/12/bounce")
      .send({ gmailMessageId: singleRecipientBounce.gmailMessageId, confirm: true });

    expect(alreadyLinked.status).toBe(409);
    expect(alreadyLinked.body.message).toMatch(/already been linked/i);
  });

  it("syncs Gmail reply metadata without invoking AI classification", async () => {
    const sentAt = new Date("2026-10-20T10:00:00.000Z");
    const replyAt = new Date("2026-10-21T10:00:00.000Z");
    dbMocks.chain.orderBy.mockResolvedValueOnce([{
      id: 12,
      recipientEmail: "owner@example.com",
      sentAt,
      gmailRfcMessageId: "outreach-1@example.com",
      gmailThreadId: "thread-1",
      gmailReplyAt: null,
      gmailReplyMessageId: null,
      gmailReplyClassification: null,
      gmailReplyClassificationVersion: 2,
    }]);
    dbMocks.chain.returning.mockResolvedValueOnce([{ id: 12 }]);
    gmailReplyMocks.readGmailVenueOutreachReplies.mockResolvedValueOnce({
      messages: [{ id: "reply-1", threadId: "thread-1" }],
      scannedCount: 1,
      truncated: false,
    });
    gmailReplyMocks.matchGmailReplyToVenueOutreach.mockReturnValueOnce({
      logId: 12,
      gmailMessageId: "reply-1",
      gmailThreadId: "thread-1",
      replyAt,
    });

    const agent = await signedInAgent();
    const response = await agent.post("/api/admin/venue-owner/outreach/sync-gmail-replies");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      scannedCount: 1,
      matchedReplyCount: 1,
      updatedSendCount: 1,
      classificationPendingCount: 1,
      truncated: false,
      lookbackDays: 730,
    });
    expect(gmailReplyMocks.classifyMatchedVenueOutreachReplies).not.toHaveBeenCalled();
  });

  it("runs classification only through the separate explicit endpoint", async () => {
    const pendingTarget = {
      id: 12,
      recipientEmail: "owner@example.com",
      sentAt: new Date("2026-10-20T10:00:00.000Z"),
      gmailRfcMessageId: "outreach-1@example.com",
      gmailThreadId: "thread-1",
      gmailReplyAt: new Date("2026-10-21T10:00:00.000Z"),
      gmailReplyMessageId: "reply-1",
      gmailReplyClassification: null,
      gmailReplyClassificationVersion: 2,
    };
    dbMocks.chain.orderBy.mockResolvedValueOnce([pendingTarget]);
    dbMocks.chain.returning.mockResolvedValueOnce([{ id: 12 }]);
    gmailReplyMocks.classifyMatchedVenueOutreachReplies.mockResolvedValueOnce({
      classifications: [{ logId: 12, classification: "interested" }],
      attemptedCount: 1,
      failedCount: 0,
      deferredCount: 0,
    });

    const agent = await signedInAgent();
    const response = await agent.post("/api/admin/venue-owner/outreach/classify-pending-replies");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      attemptedReplyCount: 1,
      classifiedReplyCount: 1,
      classificationFailedCount: 0,
      classificationPendingCount: 0,
      deferredCount: 0,
    });
    expect(gmailReplyMocks.classifyMatchedVenueOutreachReplies).toHaveBeenCalledWith([{
      logId: 12,
      gmailMessageId: "reply-1",
    }]);
  });

  it("returns tracked email details without exposing invitation tokens", async () => {
    const createdAt = new Date("2026-09-30T10:00:00.000Z");
    dbMocks.chain.orderBy
      .mockResolvedValueOnce([
        {
          log: {
            id: 12,
            venueOwnerProfileId: 71,
            applicationInviteTokenId: null,
            registrationTokenId: null,
            businessName: "Corner Social",
            recipientEmail: "owner@example.com",
            template: "introduction",
            kind: "new_venue_outreach",
            deliveryStatus: "sent",
            createdAt,
            sentAt: createdAt,
            supersededAt: null,
          },
          applicationInvite: null,
          registrationToken: null,
        },
        {
          log: {
            id: 13,
            venueOwnerProfileId: null,
            applicationInviteTokenId: null,
            registrationTokenId: null,
            businessName: "Northside Cafe",
            recipientEmail: "owner@northside.example",
            template: "contact_request",
            kind: "contact_request",
            deliveryStatus: "sending",
            createdAt: new Date(Date.now() - 10 * 60_000),
            sentAt: null,
            supersededAt: null,
          },
          applicationInvite: null,
          registrationToken: null,
        },
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{
        id: 71,
        applicationStatus: "approved",
        placeId: "place-corner-social",
        assignedAgentId: 8,
        assignedAgentName: "Jordan Lee",
      }])
      .mockResolvedValueOnce([{
        venueKey: "prospect:corner social|owner@example.com",
        nextActionNote: "Call the owner about opening week",
        nextActionDueDate: "2026-10-20",
        manualInterestLevel: "top_interest",
        updatedAt: new Date("2026-10-01T00:00:00.000Z"),
      }])
      .mockResolvedValueOnce([{
        id: 41,
        venueKey: "place:place-corner-social",
        action: "mark_replied",
        actorUid: "admin:1",
        createdAt: new Date("2026-10-22T09:00:00.000Z"),
      }])
      .mockResolvedValueOnce([{ email: "owner@example.com" }]);

    const agent = await signedInAgent();
    const response = await agent.get("/api/admin/venue-owner/outreach/history");

    expect(response.status).toBe(200);
    expect(response.headers["cache-control"]).toBe("private, no-store");
    expect(response.body.suppressedEmails).toEqual(["owner@example.com"]);
    expect(response.body.emails).toEqual([expect.objectContaining({
      id: "13",
      deliveryStatus: "delivery_uncertain",
    }), expect.objectContaining({
      id: "12",
      kind: "new_venue_outreach",
      businessName: "Corner Social",
      recipientEmail: "owner@example.com",
      template: "introduction",
      deliveryStatus: "sent",
      linkStatus: "none",
      venueOwnerProfileId: 71,
      venueKey: "place:place-corner-social",
      assignedAgentId: 8,
      assignedAgentName: "Jordan Lee",
      nextActionNote: "Call the owner about opening week",
      nextActionDueDate: "2026-10-20",
      manualInterestLevel: "top_interest",
      manualReplyEvents: [{
        id: "41",
        venueKey: "place:place-corner-social",
        action: "mark_replied",
        actorUid: "admin:1",
        createdAt: "2026-10-22T09:00:00.000Z",
      }],
    })]);
    expect(JSON.stringify(response.body)).not.toContain("tokenHash");
  });

  it("blocks or allows future outreach to a normalized email address", async () => {
    const agent = await signedInAgent();
    const blocked = await agent
      .put("/api/admin/venue-owner/outreach/email-suppression")
      .send({ email: " Owner@Example.com ", suppressed: true });

    expect(blocked.status).toBe(200);
    expect(blocked.body).toEqual({ email: "owner@example.com", suppressed: true });
    expect(dbMocks.chain.insert).toHaveBeenCalled();
    expect(dbMocks.chain.onConflictDoUpdate).toHaveBeenCalled();

    const allowed = await agent
      .put("/api/admin/venue-owner/outreach/email-suppression")
      .send({ email: "owner@example.com", suppressed: false });

    expect(allowed.status).toBe(200);
    expect(allowed.body).toEqual({ email: "owner@example.com", suppressed: false });
    expect(dbMocks.chain.delete).toHaveBeenCalled();
  });

  it("rejects manual outreach to an address that is blocked", async () => {
    const agent = await signedInAgent();
    dbMocks.chain.limit.mockResolvedValueOnce([{ email: "owner@example.com" }]);
    dbMocks.chain.insert.mockClear();

    const response = await agent
      .post("/api/admin/venue-owner/outreach")
      .send({
        businessName: "Corner Social",
        recipientEmail: "owner@example.com",
        template: "contact_request",
      });

    expect(response.status).toBe(409);
    expect(response.body.message).toMatch(/future outreach.*blocked/i);
    expect(dbMocks.chain.insert).not.toHaveBeenCalled();
  });

  it("clears only confirmed failed sends and removes their unused invite links", async () => {
    const createdInvite = { id: 31, consumedAt: null, applicationId: null };
    dbMocks.chain.orderBy.mockReturnThis();
    dbMocks.chain.for
      .mockResolvedValueOnce([
        { id: 21, applicationInviteTokenId: null },
        { id: 22, applicationInviteTokenId: 31 },
      ])
      .mockResolvedValueOnce([]);
    dbMocks.chain.returning
      .mockResolvedValueOnce([
        { id: 21, applicationInviteTokenId: null, deliveryStatus: "failed", gmailBounceMessageId: null },
        { id: 22, applicationInviteTokenId: 31, deliveryStatus: "failed", gmailBounceMessageId: null },
      ]);
    dbMocks.chain.limit
      .mockResolvedValueOnce([createdInvite])
      .mockResolvedValueOnce([]);

    const agent = await signedInAgent();
    const response = await agent.delete("/api/admin/venue-owner/outreach/failed")
      .send({ confirm: true, expectedFailedEmailCount: 2, expectedBouncedEmailCount: 0 });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      clearedEmailCount: 2,
      clearedFailedEmailCount: 2,
      clearedBouncedEmailCount: 0,
      removedUnusedInviteCount: 1,
    });
    expect(dbMocks.chain.transaction).toHaveBeenCalled();
    expect(eqSpy).toHaveBeenCalledWith("outreachDeliveryStatus", "failed");
    expect(isNullSpy).toHaveBeenCalledWith("outreachSentAt");
    expect(dbMocks.chain.delete).toHaveBeenCalled();
  });

  it("keeps an invitation token that has been used or linked to an application", async () => {
    dbMocks.chain.orderBy.mockReturnThis();
    dbMocks.chain.for
      .mockResolvedValueOnce([
        { id: 23, applicationInviteTokenId: 32 },
      ])
      .mockResolvedValueOnce([]);
    dbMocks.chain.returning.mockResolvedValueOnce([
      { id: 23, applicationInviteTokenId: 32, deliveryStatus: "failed", gmailBounceMessageId: null },
    ]);
    dbMocks.chain.limit.mockResolvedValueOnce([{
      id: 32, consumedAt: new Date(), applicationId: 77,
    }]);

    const agent = await signedInAgent();
    const response = await agent.delete("/api/admin/venue-owner/outreach/failed")
      .send({ confirm: true, expectedFailedEmailCount: 1, expectedBouncedEmailCount: 0 });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      clearedEmailCount: 1,
      clearedFailedEmailCount: 1,
      clearedBouncedEmailCount: 0,
      removedUnusedInviteCount: 0,
    });
    expect(dbMocks.chain.delete).toHaveBeenCalledTimes(1);
  });

  it("asks the admin to refresh instead of clearing when the failed count has changed", async () => {
    dbMocks.chain.orderBy.mockReturnThis();
    dbMocks.chain.for
      .mockResolvedValueOnce([
        { id: 24, applicationInviteTokenId: null },
      ])
      .mockResolvedValueOnce([]);

    const agent = await signedInAgent();
    const response = await agent.delete("/api/admin/venue-owner/outreach/failed")
      .send({ confirm: true, expectedFailedEmailCount: 2, expectedBouncedEmailCount: 0 });

    expect(response.status).toBe(409);
    expect(dbMocks.chain.delete).not.toHaveBeenCalled();
  });

  it("saves and updates a durable next-contact plan", async () => {
    const agent = await signedInAgent();
    const response = await agent
      .put("/api/admin/venue-owner/outreach/follow-ups")
      .send({
        venueKey: "profile:71",
        nextActionNote: "Confirm the registration link arrived",
        nextActionDueDate: "2026-10-22",
      });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      venueKey: "profile:71",
      nextActionNote: "Confirm the registration link arrived",
      nextActionDueDate: "2026-10-22",
    });
    expect(dbMocks.chain.insert).toHaveBeenCalled();
    expect(dbMocks.chain.values).toHaveBeenCalledWith(expect.objectContaining({
      venueKey: "profile:71",
      nextActionNote: "Confirm the registration link arrived",
      nextActionDueDate: "2026-10-22",
    }));
    expect(dbMocks.chain.onConflictDoUpdate).toHaveBeenCalledWith(expect.objectContaining({
      set: expect.objectContaining({
        nextActionNote: "Confirm the registration link arrived",
        nextActionDueDate: "2026-10-22",
      }),
    }));
  });

  it("saves a manual interest classification without changing follow-up details", async () => {
    const agent = await signedInAgent();
    const response = await agent
      .put("/api/admin/venue-owner/outreach/manual-interest")
      .send({ venueKey: "profile:71", manualInterestLevel: "top_interest" });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      venueKey: "profile:71",
      manualInterestLevel: "top_interest",
    });
    expect(dbMocks.chain.values).toHaveBeenCalledWith(expect.objectContaining({
      venueKey: "profile:71",
      manualInterestLevel: "top_interest",
    }));
    expect(dbMocks.chain.onConflictDoUpdate).toHaveBeenCalledWith(expect.objectContaining({
      set: expect.objectContaining({ manualInterestLevel: "top_interest" }),
    }));
  });

  it("records an admin reply confirmation and appends an undo action", async () => {
    const agent = await signedInAgent();

    const marked = await agent
      .post("/api/admin/venue-owner/outreach/manual-reply")
      .send({ venueKey: "place:place-corner-social", action: "mark_replied" });
    expect(marked.status).toBe(201);
    expect(marked.body).toMatchObject({
      venueKey: "place:place-corner-social",
      action: "mark_replied",
      actorUid: "admin:1",
    });
    expect(dbMocks.chain.values).toHaveBeenCalledWith(expect.objectContaining({
      venueKey: "place:place-corner-social",
      action: "mark_replied",
      actorUid: "admin:1",
    }));

    const undone = await agent
      .post("/api/admin/venue-owner/outreach/manual-reply")
      .send({ venueKey: "place:place-corner-social", action: "undo_mark" });
    expect(undone.status).toBe(201);
    expect(undone.body).toMatchObject({
      venueKey: "place:place-corner-social",
      action: "undo_mark",
      actorUid: "admin:1",
    });
    expect(dbMocks.chain.values).toHaveBeenLastCalledWith(expect.objectContaining({
      venueKey: "place:place-corner-social",
      action: "undo_mark",
      actorUid: "admin:1",
    }));
  });

  it("assigns or clears a Google Place ID on an existing outreach send", async () => {
    const agent = await signedInAgent();
    dbMocks.chain.returning.mockResolvedValueOnce([{ id: 12, placeId: "maps-branch-12" }]);
    const updated = await agent
      .put("/api/admin/venue-owner/outreach/history/12/place")
      .send({ placeId: " maps-branch-12 " });

    expect(updated.status).toBe(200);
    expect(updated.body).toEqual({ id: 12, placeId: "maps-branch-12" });
    expect(dbMocks.chain.update).toHaveBeenCalled();
    expect(dbMocks.chain.set).toHaveBeenCalledWith({ placeId: "maps-branch-12" });

    dbMocks.chain.returning.mockResolvedValueOnce([{ id: 12, placeId: null }]);
    const cleared = await agent
      .put("/api/admin/venue-owner/outreach/history/12/place")
      .send({ placeId: null });

    expect(cleared.status).toBe(200);
    expect(cleared.body).toEqual({ id: 12, placeId: null });
    expect(dbMocks.chain.set).toHaveBeenLastCalledWith({ placeId: null });
  });

  it("rejects invalid Place IDs and reports missing outreach sends", async () => {
    const agent = await signedInAgent();
    dbMocks.chain.returning.mockResolvedValueOnce([]);

    const invalid = await agent
      .put("/api/admin/venue-owner/outreach/history/12/place")
      .send({ placeId: " " });
    expect(invalid.status).toBe(400);

    const missing = await agent
      .put("/api/admin/venue-owner/outreach/history/12/place")
      .send({ placeId: "maps-branch-12" });
    expect(missing.status).toBe(404);
  });

  it("rejects an impossible follow-up due date without saving it", async () => {
    const agent = await signedInAgent();
    dbMocks.chain.insert.mockClear();
    const response = await agent
      .put("/api/admin/venue-owner/outreach/follow-ups")
      .send({
        venueKey: "profile:71",
        nextActionNote: "Call",
        nextActionDueDate: "2026-02-30",
      });

    expect(response.status).toBe(400);
    expect(dbMocks.chain.insert).not.toHaveBeenCalled();
  });
});

describe("admin-managed venue content boundaries", () => {
  const adminVenue = (id: number) => ({
    ...application({ id, applicationStatus: "approved", applicationSource: "admin" }),
    isApproved: true,
    ownerUid: `admin-managed:venue-${id}`,
  });

  it("only issues upload URLs for approved admin-managed venues and supported image types", async () => {
    const agent = await signedInAgent();
    dbMocks.chain.limit.mockResolvedValueOnce([{ ...adminVenue(7), ownerUid: "invited-owner" }]);
    expect((await agent.post("/api/admin/venue-owner/venues/7/images/upload").send({ contentType: "image/png" })).status).toBe(404);
    expect(imageStorage.getObjectEntityUploadURL).not.toHaveBeenCalled();
    dbMocks.chain.limit.mockResolvedValueOnce([adminVenue(7)]);
    expect((await agent.post("/api/admin/venue-owner/venues/7/images/upload").send({ contentType: "text/html" })).status).toBe(400);
    expect(imageStorage.getObjectEntityUploadURL).not.toHaveBeenCalled();
  });

  it("confirms only images uploaded for the same venue and admin session", async () => {
    const agent = await signedInAgent();
    dbMocks.chain.limit.mockResolvedValueOnce([adminVenue(7)]);
    const prepared = await agent.post("/api/admin/venue-owner/venues/7/images/upload").send({ contentType: "image/jpeg" });
    expect(prepared.status).toBe(200);
    const { objectPath, confirmationToken } = prepared.body;
    expect(imageStorage.getObjectEntityUploadURL).toHaveBeenCalledWith("image/jpeg");

    dbMocks.chain.limit.mockResolvedValueOnce([adminVenue(8)]);
    const otherVenue = await agent.post("/api/admin/venue-owner/venues/8/images/confirm").send({ objectPath, confirmationToken });
    expect(otherVenue.status).toBe(400);
    expect(imageStorage.getObjectEntityFile).not.toHaveBeenCalled();

    dbMocks.chain.limit.mockResolvedValueOnce([adminVenue(7)]);
    const success = await agent.post("/api/admin/venue-owner/venues/7/images/confirm").send({ objectPath, confirmationToken });
    expect(success.status).toBe(200);
    expect(success.body).toEqual({ url: `/api/storage${objectPath}` });
  });

  it("rejects forged paths and files without image bytes", async () => {
    const agent = await signedInAgent();
    dbMocks.chain.limit.mockResolvedValueOnce([adminVenue(7)]);
    const prepared = await agent.post("/api/admin/venue-owner/venues/7/images/upload").send({ contentType: "image/png" });
    dbMocks.chain.limit.mockResolvedValueOnce([adminVenue(7)]);
    expect((await agent.post("/api/admin/venue-owner/venues/7/images/confirm").send({
      objectPath: "/objects/uploads/../../another", confirmationToken: prepared.body.confirmationToken,
    })).status).toBe(400);
    imageStorage.getObjectMagicBytes.mockResolvedValueOnce(Buffer.from("not-an-image"));
    dbMocks.chain.limit.mockResolvedValueOnce([adminVenue(7)]);
    expect((await agent.post("/api/admin/venue-owner/venues/7/images/confirm").send({
      objectPath: prepared.body.objectPath, confirmationToken: prepared.body.confirmationToken,
    })).status).toBe(422);
    expect(imageStorage.file.delete).toHaveBeenCalled();
  });

  it("accepts a real GIF upload for an admin-managed venue", async () => {
    const agent = await signedInAgent();
    dbMocks.chain.limit.mockResolvedValueOnce([adminVenue(7)]);
    const prepared = await agent.post("/api/admin/venue-owner/venues/7/images/upload").send({ contentType: "image/gif" });
    expect(prepared.status).toBe(200);
    imageStorage.getObjectMagicBytes.mockResolvedValueOnce(Buffer.from("GIF89a"));
    dbMocks.chain.limit.mockResolvedValueOnce([adminVenue(7)]);
    const confirmed = await agent.post("/api/admin/venue-owner/venues/7/images/confirm").send({
      objectPath: prepared.body.objectPath, confirmationToken: prepared.body.confirmationToken,
    });
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.url).toBe(`/api/storage${prepared.body.objectPath}`);
    expect(imageStorage.file.delete).not.toHaveBeenCalled();
  });

  it.each(["events", "rewards", "announcements"])("does not expose %s of an invited-owner venue", async (kind) => {
    const agent = await signedInAgent();
    dbMocks.chain.insert.mockClear();
    dbMocks.chain.limit.mockResolvedValueOnce([{
      ...application({ applicationStatus: "approved", applicationSource: "admin" }),
      isApproved: true,
      ownerUid: "invited-owner",
    }]);
    const result = await agent.get(`/api/admin/venue-owner/venues/7/${kind}`);
    expect(result.status).toBe(404);
    expect(dbMocks.chain.insert).not.toHaveBeenCalled();
  });

  it("derives event ownership from the approved admin venue, not the submitted body", async () => {
    const agent = await signedInAgent();
    dbMocks.chain.insert.mockClear();
    dbMocks.chain.limit.mockResolvedValueOnce([{
      ...application({ applicationStatus: "approved", applicationSource: "admin" }),
      isApproved: true,
      ownerUid: "admin-managed:venue-7",
    }]);
    dbMocks.chain.returning.mockResolvedValueOnce([{
      id: 31, ownerUid: "admin-managed:venue-7", placeId: "google-place-1",
      title: "Friday", startsAt: new Date("2026-11-01T18:00:00Z"), isPublished: false,
    }]);
    const result = await agent.post("/api/admin/venue-owner/venues/7/events").send({
      title: "Friday", startsAt: "2026-11-01T18:00:00Z",
      ownerUid: "someone-else", placeId: "someone-else",
    });
    expect(result.status).toBe(400); // server-owned fields are rejected
    expect(dbMocks.chain.insert).not.toHaveBeenCalled();

    dbMocks.chain.limit.mockResolvedValueOnce([{
      ...application({ applicationStatus: "approved", applicationSource: "admin" }),
      isApproved: true,
      ownerUid: "admin-managed:venue-7",
    }]);
    const created = await agent.post("/api/admin/venue-owner/venues/7/events").send({
      title: "Friday", startsAt: "2026-11-01T18:00:00Z",
    });
    expect(created.status).toBe(201);
    expect(dbMocks.chain.values).toHaveBeenCalledWith(expect.objectContaining({
      ownerUid: "admin-managed:venue-7",
      placeId: "google-place-1",
      isPublished: false,
    }));
  });

  const contentCases = [
    { kind: "events", id: 31, body: { title: "Changed event" }, notFound: "Event not found." },
    { kind: "rewards", id: 32, body: { title: "Changed reward" }, notFound: "Reward not found." },
    { kind: "announcements", id: 33, body: { title: "Changed announcement", isPinned: true }, notFound: "Announcement not found." },
  ] as const;

  it.each([
    { kind: "events", id: 31, body: { title: "Changed event" }, responseKey: "event" },
    { kind: "rewards", id: 32, body: { title: "Changed reward" }, responseKey: "reward" },
    { kind: "announcements", id: 33, body: { title: "Changed announcement" }, responseKey: "announcement" },
  ] as const)("updates an in-venue $kind item", async ({ kind, id, body, responseKey }) => {
    const agent = await signedInAgent();
    const venue = adminVenue(7);
    const table = dbMocks.contentTables[kind];
    const existing = {
      id, placeId: venue.placeId, ownerUid: venue.ownerUid,
      startsAt: new Date("2026-11-01T18:00:00Z"), endsAt: null,
      startDate: new Date("2026-10-01"), endDate: new Date("2026-10-31"),
      status: "draft", winnerUid: null,
    };
    dbMocks.chain.limit.mockResolvedValueOnce([venue]).mockResolvedValueOnce([existing]);
    dbMocks.chain.returning.mockResolvedValueOnce([{ ...existing, ...body }]);
    eqSpy.mockClear();

    const result = await agent.patch(`/api/admin/venue-owner/venues/7/${kind}/${id}`).send(body);

    expect(result.status).toBe(200);
    expect(result.body[responseKey]).toEqual(expect.objectContaining({ id, ...body, placeId: venue.placeId }));
    expect(result.body[responseKey]).not.toHaveProperty("ownerUid");
    if (kind === "rewards") expect(result.body.reward).not.toHaveProperty("winnerUid");
    expect(dbMocks.chain.update).toHaveBeenCalledWith(table);
    expect(dbMocks.chain.set).toHaveBeenCalledWith(expect.objectContaining(body));
    expect(eqSpy).toHaveBeenCalledWith(table.id, id);
    expect(eqSpy).toHaveBeenCalledWith(table.placeId, venue.placeId);
    expect(eqSpy).toHaveBeenCalledWith(table.ownerUid, venue.ownerUid);
    expect(dbMocks.chain.delete).not.toHaveBeenCalled();
  });

  it.each([
    { kind: "events", id: 31 },
    { kind: "rewards", id: 32 },
    { kind: "announcements", id: 33 },
  ] as const)("removes an in-venue $kind item", async ({ kind, id }) => {
    const agent = await signedInAgent();
    const venue = adminVenue(7);
    const table = dbMocks.contentTables[kind];
    dbMocks.chain.limit.mockResolvedValueOnce([venue]);
    dbMocks.chain.returning.mockResolvedValueOnce([{ id }]);
    eqSpy.mockClear();

    const result = await agent.delete(`/api/admin/venue-owner/venues/7/${kind}/${id}`);

    expect(result.status).toBe(204);
    expect(result.text).toBe("");
    expect(eqSpy).toHaveBeenCalledWith(table.id, id);
    expect(eqSpy).toHaveBeenCalledWith(table.placeId, venue.placeId);
    expect(eqSpy).toHaveBeenCalledWith(table.ownerUid, venue.ownerUid);
    if (kind === "rewards") {
      expect(dbMocks.chain.update).toHaveBeenCalledWith(table);
      expect(dbMocks.chain.set).toHaveBeenCalledWith(expect.objectContaining({ status: "cancelled" }));
      expect(neSpy).toHaveBeenCalledWith(dbMocks.contentTables.rewards.status, "completed");
      expect(isNullSpy).toHaveBeenCalledWith(dbMocks.contentTables.rewards.winnerUid);
      expect(dbMocks.chain.delete).not.toHaveBeenCalled();
    } else {
      expect(dbMocks.chain.delete).toHaveBeenCalledWith(table);
      expect(dbMocks.chain.update).not.toHaveBeenCalled();
    }
  });

  it.each(contentCases.flatMap((entry) => (["placeId", "ownerUid"] as const).flatMap((foreignField) =>
    (["patch", "delete"] as const).map((method) => ({ ...entry, foreignField, method })),
  )))("rejects $method of $kind whose $foreignField belongs to another venue", async ({ kind, id, body, notFound, foreignField, method }) => {
    const agent = await signedInAgent();
    const table = dbMocks.contentTables[kind];
    const venue = adminVenue(7);
    const foreignItem = {
      id, placeId: venue.placeId, ownerUid: venue.ownerUid,
      [foreignField]: foreignField === "placeId" ? "other-place" : "other-owner",
    };
    let scopeMatches = false;
    let predicateCursor = 0;
    dbMocks.chain.where.mockImplementation(() => {
      const predicates = eqSpy.mock.calls.slice(predicateCursor);
      predicateCursor = eqSpy.mock.calls.length;
      scopeMatches = ([
        [table.id, foreignItem.id],
        [table.placeId, foreignItem.placeId],
        [table.ownerUid, foreignItem.ownerUid],
      ] as Array<[string, string | number]>).every(([column, expected]) =>
        !predicates.some(([actualColumn, value]) => actualColumn === column && value !== expected));
      return dbMocks.chain;
    });
    dbMocks.chain.limit.mockResolvedValueOnce([venue]); // The requested venue is valid.
    if (method === "patch") {
      dbMocks.chain.limit.mockImplementation(async () => scopeMatches ? [foreignItem] : []);
    } else {
      dbMocks.chain.returning.mockImplementation(async () => scopeMatches ? [{ id }] : []);
    }
    eqSpy.mockClear();
    const path = `/api/admin/venue-owner/venues/7/${kind}/${id}`;
    const result = method === "patch"
      ? await agent.patch(path).send(body)
      : await agent.delete(path);
    expect(result.status).toBe(404);
    expect(result.body.message).toBe(method === "delete" && kind === "rewards"
      ? "Reward not found or already completed."
      : notFound);
    expect(eqSpy).toHaveBeenCalledWith(table.id, id);
    expect(eqSpy).toHaveBeenCalledWith(table.placeId, venue.placeId);
    expect(eqSpy).toHaveBeenCalledWith(table.ownerUid, venue.ownerUid);
    if (method === "patch") {
      expect(dbMocks.chain.set).not.toHaveBeenCalled();
      expect(dbMocks.chain.update).not.toHaveBeenCalled();
    } else if (kind === "rewards") {
      expect(dbMocks.chain.set).toHaveBeenCalledWith(expect.objectContaining({ status: "cancelled" }));
      expect(dbMocks.chain.returning).toHaveBeenCalled();
    } else {
      expect(dbMocks.chain.set).not.toHaveBeenCalled();
      expect(dbMocks.chain.delete).toHaveBeenCalledWith(table);
    }
  });

  it("does not edit or cancel completed rewards or rewards with a winner", async () => {
    const agent = await signedInAgent();
    for (const reward of [
      { status: "completed", winnerUid: null },
      { status: "active", winnerUid: "winner-uid" },
    ]) {
      dbMocks.chain.update.mockClear();
      dbMocks.chain.limit.mockResolvedValueOnce([adminVenue(7)]).mockResolvedValueOnce([{
        id: 32, placeId: "google-place-1", ownerUid: "admin-managed:venue-7",
        startDate: new Date("2026-10-01"), endDate: new Date("2026-10-31"), ...reward,
      }]);
      const result = await agent.patch("/api/admin/venue-owner/venues/7/rewards/32").send({ status: "cancelled" });
      expect(result.status).toBe(409);
      expect(dbMocks.chain.update).not.toHaveBeenCalled();

      // Simulate an existing reward: the conditional UPDATE must exclude
      // completed rows as well as rows that already have a winner.
      dbMocks.chain.limit.mockResolvedValueOnce([adminVenue(7)]);
      neSpy.mockClear();
      isNullSpy.mockClear();
      dbMocks.chain.returning.mockImplementationOnce(async () =>
        neSpy.mock.calls.some(([column, value]) => column === dbMocks.contentTables.rewards.status && value === "completed") &&
        isNullSpy.mock.calls.some(([column]) => column === dbMocks.contentTables.rewards.winnerUid)
          ? [] : [{ id: 32 }]);
      const cancelled = await agent.delete("/api/admin/venue-owner/venues/7/rewards/32");
      expect(cancelled.status).toBe(404);
      expect(dbMocks.chain.set).toHaveBeenCalledWith(expect.objectContaining({ status: "cancelled" }));
      expect(neSpy).toHaveBeenCalledWith(dbMocks.contentTables.rewards.status, "completed");
      expect(isNullSpy).toHaveBeenCalledWith(dbMocks.contentTables.rewards.winnerUid);
    }
    expect(eqSpy).toHaveBeenCalledWith(dbMocks.contentTables.rewards.placeId, "google-place-1");
    expect(eqSpy).toHaveBeenCalledWith(dbMocks.contentTables.rewards.ownerUid, "admin-managed:venue-7");
    expect(dbMocks.chain.delete).not.toHaveBeenCalled();
  });

  it("unpins only other announcements of the same venue before pinning the selected one", async () => {
    const agent = await signedInAgent();
    dbMocks.chain.limit.mockResolvedValueOnce([adminVenue(7)]).mockResolvedValueOnce([{ id: 33 }]);
    dbMocks.chain.returning.mockResolvedValueOnce([{
      id: 33, placeId: "google-place-1", ownerUid: "admin-managed:venue-7", isPinned: true,
    }]);
    eqSpy.mockClear();
    const predicatesByWhere: Array<Array<[unknown, unknown]>> = [];
    let cursor = 0;
    dbMocks.chain.where.mockImplementation(() => {
      predicatesByWhere.push(eqSpy.mock.calls.slice(cursor).map(([column, value]) => [column, value]));
      cursor = eqSpy.mock.calls.length;
      return dbMocks.chain;
    });
    const result = await agent.patch("/api/admin/venue-owner/venues/7/announcements/33").send({ isPinned: true });
    expect(result.status).toBe(200);
    expect(dbMocks.chain.set).toHaveBeenNthCalledWith(1, expect.objectContaining({ isPinned: false }));
    expect(dbMocks.chain.set).toHaveBeenNthCalledWith(2, expect.objectContaining({ isPinned: true }));
    // Venue load, existence check, unpin, then target update.
    expect(predicatesByWhere).toHaveLength(4);
    for (const predicates of predicatesByWhere.slice(1, 3)) {
      expect(predicates).toContainEqual([dbMocks.contentTables.announcements.placeId, "google-place-1"]);
      expect(predicates).toContainEqual([dbMocks.contentTables.announcements.ownerUid, "admin-managed:venue-7"]);
    }
    expect(predicatesByWhere[1]).toContainEqual([dbMocks.contentTables.announcements.id, 33]);
    // The final UPDATE reuses the scoped predicate from the existence check.
    expect(dbMocks.chain.where.mock.calls[3]?.[0]).toBe(dbMocks.chain.where.mock.calls[1]?.[0]);
    expect(neSpy).toHaveBeenCalledWith(dbMocks.contentTables.announcements.id, 33);
    expect(dbMocks.chain.update).toHaveBeenCalledTimes(2);
  });
});

describe("password lifecycle", () => {
  it("rejects weak passwords during setup", async () => {
    const res = await request(app).post("/api/admin/venue-owner/setup").send({
      bootstrapCode: "test-admin-bootstrap",
      password: "short",
    });
    expect(res.status).toBe(401);
  });

  it("rejects recovery when no password has ever been set", async () => {
    const res = await request(app).post("/api/admin/venue-owner/password/recover").send({
      bootstrapCode: "test-admin-bootstrap",
      newPassword: "AnotherSecure1",
    });
    expect(res.status).toBe(428);
  });

  it("signs in with the configured password and rejects the wrong one", async () => {
    await signedInAgent(); // configures the stored credential

    const wrong = await request(app).post("/api/admin/venue-owner/session")
      .send({ password: "NotThePassword1" });
    expect(wrong.status).toBe(401);
    expect(wrong.headers["set-cookie"]).toBeUndefined();

    const agent = request.agent(app);
    const ok = await agent.post("/api/admin/venue-owner/session")
      .send({ password: "SecurePassword1" });
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual(expect.objectContaining({ authenticated: true }));
    const guarded = await agent.get("/api/admin/venue-owner/applications");
    expect(guarded.status).toBe(200);
  });

  it("changing the password revokes other active sessions", async () => {
    const changer = await signedInAgent();
    const bystander = request.agent(app);
    const login = await bystander.post("/api/admin/venue-owner/session")
      .send({ password: "SecurePassword1" });
    expect(login.status).toBe(200);

    const rejected = await changer.post("/api/admin/venue-owner/password")
      .send({ currentPassword: "WrongCurrent1", newPassword: "BrandNewSecret1" });
    expect(rejected.status).toBe(401);

    const changed = await changer.post("/api/admin/venue-owner/password")
      .send({ currentPassword: "SecurePassword1", newPassword: "BrandNewSecret1" });
    expect(changed.status).toBe(200);

    // The bystander's cookie carries the old session version.
    const stale = await bystander.get("/api/admin/venue-owner/applications");
    expect(stale.status).toBe(401);
    // The changer received a rotated cookie and keeps working.
    const fresh = await changer.get("/api/admin/venue-owner/applications");
    expect(fresh.status).toBe(200);
    // Only the new password signs in now.
    const oldLogin = await request(app).post("/api/admin/venue-owner/session")
      .send({ password: "SecurePassword1" });
    expect(oldLogin.status).toBe(401);
    const newLogin = await request(app).post("/api/admin/venue-owner/session")
      .send({ password: "BrandNewSecret1" });
    expect(newLogin.status).toBe(200);
  });

  it("recovery resets the password and revokes existing sessions", async () => {
    const agent = await signedInAgent();
    const res = await request(app).post("/api/admin/venue-owner/password/recover").send({
      bootstrapCode: "test-admin-bootstrap",
      newPassword: "RecoveredSecret1",
    });
    expect(res.status).toBe(204);

    const stale = await agent.get("/api/admin/venue-owner/applications");
    expect(stale.status).toBe(401);
    const login = await request(app).post("/api/admin/venue-owner/session")
      .send({ password: "RecoveredSecret1" });
    expect(login.status).toBe(200);
  });

  it("refuses a second setup once a password exists", async () => {
    await signedInAgent();
    const res = await request(app).post("/api/admin/venue-owner/setup").send({
      bootstrapCode: "test-admin-bootstrap",
      password: "AnotherSecure1",
    });
    expect(res.status).toBe(409);
  });

  it("wrong currentPassword on password-change increments the failed-attempts counter", async () => {
    const agent = await signedInAgent();
    const res = await agent.post("/api/admin/venue-owner/password")
      .send({ currentPassword: "WrongPassword1", newPassword: "BrandNewSecret1" });
    expect(res.status).toBe(401);
    // credChain.set is called with the incremented counter
    expect(dbMocks.credChain["set"]).toHaveBeenCalledWith(
      expect.objectContaining({ failedLoginAttempts: 1, lockedUntil: null }),
    );
  });

  it("password-change endpoint locks the account after MAX_FAILED_LOGIN_ATTEMPTS wrong currentPasswords", async () => {
    const agent = await signedInAgent();
    // Simulate 4 prior failures stored in the credential row
    dbMocks.credState.rows[0]!.failedLoginAttempts = 4;

    const res = await agent.post("/api/admin/venue-owner/password")
      .send({ currentPassword: "WrongPassword1", newPassword: "BrandNewSecret1" });
    expect(res.status).toBe(401);
    expect(dbMocks.credChain["set"]).toHaveBeenCalledWith(
      expect.objectContaining({
        failedLoginAttempts: 5,
        lockedUntil: expect.any(Date),
      }),
    );
  });

  it("password-change endpoint returns 429 when the account is already locked", async () => {
    const agent = await signedInAgent();
    // Simulate an active lockout in the stored credential
    dbMocks.credState.rows[0]!.lockedUntil = new Date(Date.now() + 5 * 60 * 1000);

    const res = await agent.post("/api/admin/venue-owner/password")
      .send({ currentPassword: "WrongPassword1", newPassword: "BrandNewSecret1" });
    expect(res.status).toBe(429);
    expect(res.headers["retry-after"]).toBeDefined();
    // Counter must not be touched while locked
    expect(dbMocks.credChain["set"]).not.toHaveBeenCalled();
  });

  it("successful password change resets the failed-attempts counter", async () => {
    const agent = await signedInAgent();
    // Simulate some prior failures
    dbMocks.credState.rows[0]!.failedLoginAttempts = 2;

    const res = await agent.post("/api/admin/venue-owner/password")
      .send({ currentPassword: "SecurePassword1", newPassword: "BrandNewSecret1" });
    expect(res.status).toBe(200);
    expect(dbMocks.credChain["set"]).toHaveBeenCalledWith(
      expect.objectContaining({ failedLoginAttempts: 0, lockedUntil: null }),
    );
  });

  it("password-change lockout lifts automatically when the timeout expires — no manual DB intervention needed", async () => {
    // Use fake timers so we can advance the clock without real-time sleeps.
    vi.useFakeTimers();
    try {
      const LOCKOUT_MS = 5 * 60 * 1000; // must match the server constant

      const agent = await signedInAgent();

      // Drive the account to lockout via 5 wrong currentPassword attempts.
      // Time is frozen so lockedUntil is written at a deterministic instant.
      const lockTime = Date.now();
      for (let i = 0; i < 5; i++) {
        await agent.post("/api/admin/venue-owner/password")
          .send({ currentPassword: "WrongPassword1", newPassword: "BrandNewSecret1" });
      }

      // Verify the credential row was locked.
      const lockedUntil = dbMocks.credState.rows[0]?.["lockedUntil"] as Date | null;
      expect(lockedUntil).toBeInstanceOf(Date);
      expect(lockedUntil!.getTime()).toBeGreaterThan(lockTime);

      // Advance simulated clock past the full lockout window.
      vi.advanceTimersByTime(LOCKOUT_MS + 1);

      // A password-change attempt with the correct currentPassword must now succeed —
      // the lockout lifted automatically due to time passage, with no manual DB write.
      const res = await agent.post("/api/admin/venue-owner/password")
        .send({ currentPassword: "SecurePassword1", newPassword: "BrandNewSecret1" });
      expect(res.status).toBe(200);
    } finally {
      vi.useRealTimers();
    }
  });

  it("password-change: lockedUntil exactly equal to now is treated as expired (boundary: > not >=)", async () => {
    // Use fake timers so we can pin Date.now() to a known instant.
    vi.useFakeTimers();
    try {
      const agent = await signedInAgent();

      // Pin the clock to a fixed instant and set lockedUntil to that exact instant.
      // The lockout check is `lockedUntil > new Date()`, so equal-to-now must NOT block.
      const now = Date.now();
      Object.assign(dbMocks.credState.rows[0]!, {
        failedLoginAttempts: 5,
        lockedUntil: new Date(now), // exactly at the boundary
      });

      const res = await agent.post("/api/admin/venue-owner/password")
        .send({ currentPassword: "SecurePassword1", newPassword: "BrandNewSecret1" });
      expect(res.status).toBe(200);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("review queue filtering", () => {
  it("defaults to applications that are actually awaiting a decision", async () => {
    const agent = await signedInAgent();
    dbMocks.chain.orderBy.mockResolvedValueOnce([application()]);
    dbMocks.chain.groupBy.mockResolvedValueOnce([
      { status: "submitted", total: 1 },
      { status: "approved", total: 4 },
    ]);

    const res = await agent.get("/api/admin/venue-owner/applications");

    expect(res.status).toBe(200);
    expect(res.body.applications).toHaveLength(1);
    expect(res.body.applications[0].status).toBe("submitted");
    expect(res.body.applications[0].statusLabel).toBe("Submitted");
    // Counts span every status so the reviewer can see decided work exists.
    expect(res.body.counts).toEqual({ submitted: 1, approved: 4 });
  });

  it("rejects an unknown status filter instead of silently returning the queue", async () => {
    const agent = await signedInAgent();
    const res = await agent.get("/api/admin/venue-owner/applications?status=nonsense");
    expect(res.status).toBe(400);
    expect(res.body.message).toContain("nonsense");
  });

  it("rejects an unparseable date filter", async () => {
    const agent = await signedInAgent();
    const res = await agent.get("/api/admin/venue-owner/applications?from=not-a-date");
    expect(res.status).toBe(400);
  });

  it("accepts an explicit multi-status filter and a date window", async () => {
    const agent = await signedInAgent();
    dbMocks.chain.orderBy.mockResolvedValueOnce([application({ applicationStatus: "approved" })]);
    const res = await agent.get(
      "/api/admin/venue-owner/applications?status=approved,rejected&from=2026-01-01T00:00:00.000Z&to=2026-12-31T00:00:00.000Z",
    );
    expect(res.status).toBe(200);
    expect(res.body.applications[0].status).toBe("approved");
  });

  it("returns a recently resubmitted application in the date-filtered review queue", async () => {
    const agent = await signedInAgent();
    dbMocks.chain.orderBy.mockResolvedValueOnce([
      {
        ...application({ applicationStatus: "resubmitted" }),
        createdAt: new Date("2025-01-01T10:00:00.000Z"),
        submittedAt: new Date("2026-08-01T10:00:00.000Z"),
      },
    ]);

    const res = await agent.get(
      "/api/admin/venue-owner/applications?status=queue&from=2026-08-01T00:00:00.000Z&to=2026-08-02T00:00:00.000Z&search=Corner",
    );

    expect(res.status).toBe(200);
    expect(res.body.applications).toHaveLength(1);
    expect(res.body.applications[0].status).toBe("resubmitted");
    expect(dbMocks.chain.where).toHaveBeenCalled();
    expect(dbMocks.chain.orderBy).toHaveBeenCalled();
  });
});

describe("review detail and notes", () => {
  it("returns the full audit trail including internal notes", async () => {
    const agent = await signedInAgent();
    dbMocks.chain.limit.mockResolvedValueOnce([application()]);
    dbMocks.chain.orderBy.mockResolvedValueOnce([
      {
        id: 1,
        eventType: "submitted",
        fromStatus: null,
        toStatus: "submitted",
        actorRole: "applicant",
        actorUid: "venue-owner-uid",
        applicantMessage: "Application submitted for review.",
        internalNote: null,
        createdAt: new Date("2026-07-01T10:00:00.000Z"),
      },
      {
        id: 2,
        eventType: "review_note_added",
        fromStatus: "submitted",
        toStatus: "submitted",
        actorRole: "admin",
        actorUid: null,
        applicantMessage: null,
        internalNote: "Proof looks photoshopped, second opinion needed",
        createdAt: new Date("2026-07-02T10:00:00.000Z"),
      },
    ]);

    const res = await agent.get("/api/admin/venue-owner/applications/7");

    expect(res.status).toBe(200);
    expect(res.body.history).toHaveLength(2);
    expect(res.body.history[1].internalNote).toContain("second opinion");
    expect(res.body.history[1].actorRole).toBe("admin");
  });

  it("records an internal note without changing the decision", async () => {
    const agent = await signedInAgent();
    dbMocks.chain.limit.mockResolvedValueOnce([application()]);

    const res = await agent
      .post("/api/admin/venue-owner/applications/7/notes")
      .send({ internalNote: "Called the owner, awaiting a utility bill" });

    expect(res.status).toBe(201);
    expect(dbMocks.chain.update).not.toHaveBeenCalled();
    expect(dbMocks.chain.values).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: "review_note_added",
        internalNote: "Called the owner, awaiting a utility bill",
        actorRole: "admin",
        fromStatus: "submitted",
        toStatus: "submitted",
      }),
    );
  });

  it("requires a non-empty internal note", async () => {
    const agent = await signedInAgent();
    const res = await agent
      .post("/api/admin/venue-owner/applications/7/notes")
      .send({ internalNote: "   " });
    expect(res.status).toBe(400);
  });

  it("keeps internal notes out of the applicant-facing status response", async () => {
    dbMocks.chain.limit.mockResolvedValueOnce([application()]);
    dbMocks.chain.orderBy.mockResolvedValueOnce([
      {
        id: 2,
        eventType: "review_note_added",
        fromStatus: "submitted",
        toStatus: "submitted",
        applicantMessage: null,
        createdAt: new Date(),
      },
    ]);

    const res = await request(app).get("/api/venue-owner/me/application");

    expect(res.status).toBe(200);
    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toContain("internalNote");
    expect(serialized).not.toContain("actorUid");
  });
});

describe("decisions are single-shot", () => {
  it("approves an application awaiting review and notifies the applicant", async () => {
    const agent = await signedInAgent();
    dbMocks.chain.limit.mockResolvedValueOnce([application()]);
    dbMocks.chain.returning.mockResolvedValueOnce([
      { ...application(), applicationStatus: "approved", isApproved: true },
    ]);

    const res = await agent
      .post("/api/admin/venue-owner/applications/7/approve")
      .send({ internalNote: "Deed matches the business name" });

    expect(res.status).toBe(200);
    expect(res.body.profile.status).toBe("approved");
    expect(pushMock).toHaveBeenCalledTimes(1);
    expect(dbMocks.chain.values).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: "approved",
        fromStatus: "submitted",
        toStatus: "approved",
        internalNote: "Deed matches the business name",
      }),
    );
  });

  it("refuses a repeated decision on an already-approved application", async () => {
    const agent = await signedInAgent();
    dbMocks.chain.limit.mockResolvedValueOnce([application({ applicationStatus: "approved" })]);

    const res = await agent.post("/api/admin/venue-owner/applications/7/approve").send({});

    expect(res.status).toBe(409);
    expect(res.body.currentStatus).toBe("approved");
    expect(dbMocks.chain.update).not.toHaveBeenCalled();
    expect(pushMock).not.toHaveBeenCalled();
  });

  it("refuses to overwrite a decision made while the reviewer was deciding", async () => {
    const agent = await signedInAgent();
    // Reviewer opened the dialog on `submitted`; a colleague already rejected it.
    dbMocks.chain.limit.mockResolvedValueOnce([application({ applicationStatus: "rejected" })]);

    const res = await agent
      .post("/api/admin/venue-owner/applications/7/approve")
      .send({ expectedStatus: "submitted" });

    expect(res.status).toBe(409);
    expect(res.body.currentStatus).toBe("rejected");
    expect(res.body.message).toContain("Refresh");
    expect(dbMocks.chain.update).not.toHaveBeenCalled();
  });

  it("reports a conflict when the row moves between the read and the write", async () => {
    const agent = await signedInAgent();
    dbMocks.chain.limit.mockResolvedValueOnce([application()]);
    // The guarded UPDATE matches nothing because a concurrent decision landed first.
    dbMocks.chain.returning.mockResolvedValueOnce([]);

    const res = await agent.post("/api/admin/venue-owner/applications/7/approve").send({});

    expect(res.status).toBe(409);
    expect(pushMock).not.toHaveBeenCalled();
  });

  it("requires an applicant-facing reason to reject", async () => {
    const agent = await signedInAgent();
    const res = await agent
      .post("/api/admin/venue-owner/applications/7/reject")
      .send({ internalNote: "obvious spam" });
    expect(res.status).toBe(400);
    expect(dbMocks.chain.update).not.toHaveBeenCalled();
  });

  it("separates the applicant message from the internal note when rejecting", async () => {
    const agent = await signedInAgent();
    dbMocks.chain.limit.mockResolvedValueOnce([application()]);
    dbMocks.chain.returning.mockResolvedValueOnce([
      { ...application(), applicationStatus: "rejected" },
    ]);

    const res = await agent.post("/api/admin/venue-owner/applications/7/reject").send({
      reason: "The ownership document is illegible.",
      internalNote: "Third attempt from this owner",
    });

    expect(res.status).toBe(200);
    expect(dbMocks.chain.values).toHaveBeenCalledWith(
      expect.objectContaining({
        applicantMessage: "The ownership document is illegible.",
        internalNote: "Third attempt from this owner",
      }),
    );
    expect(pushMock).toHaveBeenCalledWith(
      "ExponentPushToken[venue-owner-applicant]",
      expect.objectContaining({
        data: { type: "venue_owner_rejected", placeId: "google-place-1" },
      }),
      { persistInInbox: false },
    );
  });

  it("hands an application back for changes without ending the claim", async () => {
    const agent = await signedInAgent();
    dbMocks.chain.limit.mockResolvedValueOnce([application()]);
    dbMocks.chain.returning.mockResolvedValueOnce([
      { ...application(), applicationStatus: "changes_requested" },
    ]);

    const res = await agent
      .post("/api/admin/venue-owner/applications/7/request-changes")
      .send({ message: "Send a utility bill showing the venue address." });

    expect(res.status).toBe(200);
    expect(res.body.profile.status).toBe("changes_requested");
    expect(res.body.profile.statusLabel).toBe("Changes requested");
    expect(dbMocks.chain.values).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: "changes_requested",
        toStatus: "changes_requested",
        applicantMessage: "Send a utility bill showing the venue address.",
      }),
    );
    expect(pushMock).toHaveBeenCalledWith(
      "ExponentPushToken[venue-owner-applicant]",
      expect.objectContaining({
        data: { type: "venue_owner_changes_requested", placeId: "google-place-1" },
      }),
      { persistInInbox: false },
    );
  });

  it("requires a message when asking the applicant for changes", async () => {
    const agent = await signedInAgent();
    const res = await agent
      .post("/api/admin/venue-owner/applications/7/request-changes")
      .send({ message: "no" });
    expect(res.status).toBe(400);
  });

  it("lets a reviewer withdraw an application that is still with the applicant", async () => {
    const agent = await signedInAgent();
    dbMocks.chain.limit.mockResolvedValueOnce([
      application({ applicationStatus: "changes_requested" }),
    ]);
    dbMocks.chain.returning.mockResolvedValueOnce([
      { ...application(), applicationStatus: "withdrawn" },
    ]);

    const res = await agent
      .post("/api/admin/venue-owner/applications/7/withdraw")
      .send({ reason: "Duplicate of an existing claim." });

    expect(res.status).toBe(200);
    expect(res.body.profile.status).toBe("withdrawn");
    expect(pushMock).toHaveBeenCalledWith(
      "ExponentPushToken[venue-owner-applicant]",
      expect.objectContaining({
        data: { type: "venue_owner_withdrawn", placeId: "google-place-1" },
      }),
      { persistInInbox: false },
    );
  });

  it("cannot withdraw an approved venue", async () => {
    const agent = await signedInAgent();
    dbMocks.chain.limit.mockResolvedValueOnce([application({ applicationStatus: "approved" })]);

    const res = await agent
      .post("/api/admin/venue-owner/applications/7/withdraw")
      .send({ reason: "Changed my mind" });

    expect(res.status).toBe(409);
    expect(dbMocks.chain.update).not.toHaveBeenCalled();
  });

  it("claims an application for review", async () => {
    const agent = await signedInAgent();
    dbMocks.chain.limit.mockResolvedValueOnce([application()]);
    dbMocks.chain.returning.mockResolvedValueOnce([
      { ...application(), applicationStatus: "under_review" },
    ]);

    const res = await agent
      .post("/api/admin/venue-owner/applications/7/start-review")
      .send({});

    expect(res.status).toBe(200);
    expect(res.body.profile.status).toBe("under_review");
  });

  it("cannot re-claim an application that is already under review", async () => {
    const agent = await signedInAgent();
    dbMocks.chain.limit.mockResolvedValueOnce([application({ applicationStatus: "under_review" })]);

    const res = await agent
      .post("/api/admin/venue-owner/applications/7/start-review")
      .send({});

    expect(res.status).toBe(409);
  });

  it("returns 404 for an application that does not exist", async () => {
    const agent = await signedInAgent();
    dbMocks.chain.limit.mockResolvedValueOnce([]);
    const res = await agent.post("/api/admin/venue-owner/applications/999/approve").send({});
    expect(res.status).toBe(404);
  });

  it("rejects a non-numeric application id", async () => {
    const agent = await signedInAgent();
    const res = await agent.post("/api/admin/venue-owner/applications/abc/approve").send({});
    expect(res.status).toBe(400);
  });
});

describe("credential lockout", () => {
  /**
   * Helper: send N wrong-password sign-in requests using a plain (stateless)
   * request so each call re-reads the credential from credState and applies
   * the side-effect via credChain.set.
   */
  async function failSignIn(times: number) {
    for (let i = 0; i < times; i++) {
      await request(app)
        .post("/api/admin/venue-owner/session")
        .send({ password: "WrongPassword1" });
    }
  }

  it("still signs in successfully after fewer than the lockout threshold failures", async () => {
    await signedInAgent(); // sets up credential

    // 4 wrong attempts — one short of the 5-attempt threshold
    await failSignIn(4);

    const ok = await request(app)
      .post("/api/admin/venue-owner/session")
      .send({ password: "SecurePassword1" });
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual(expect.objectContaining({ authenticated: true }));
  });

  it("locks the credential after reaching the failure threshold", async () => {
    await signedInAgent(); // sets up credential

    // 5 consecutive wrong passwords → threshold reached
    await failSignIn(5);

    // Correct password is now rejected because the credential is locked
    const locked = await request(app)
      .post("/api/admin/venue-owner/session")
      .send({ password: "SecurePassword1" });
    expect(locked.status).toBe(429);
    expect(locked.headers["retry-after"]).toBeDefined();
    expect(locked.body.message).toMatch(/locked/i);
  });

  it("increments the failed-attempt counter on the credential row", async () => {
    await signedInAgent();

    await failSignIn(3);

    // The stored credential should reflect 3 failed attempts
    expect(dbMocks.credState.rows[0]?.["failedLoginAttempts"]).toBe(3);
    expect(dbMocks.credState.rows[0]?.["lockedUntil"]).toBeNull();
  });

  it("sets lockedUntil on the credential row when the threshold is reached", async () => {
    await signedInAgent();

    const before = Date.now();
    await failSignIn(5);
    const after = Date.now();

    const lockedUntil = dbMocks.credState.rows[0]?.["lockedUntil"] as Date | null;
    expect(lockedUntil).toBeInstanceOf(Date);
    // lockedUntil should be ~5 minutes in the future
    expect(lockedUntil!.getTime()).toBeGreaterThan(before + 4 * 60 * 1000);
    expect(lockedUntil!.getTime()).toBeLessThanOrEqual(after + 5 * 60 * 1000 + 1000);
  });

  it("clears failedLoginAttempts and lockedUntil after a successful sign-in", async () => {
    await signedInAgent();

    // Accumulate some failures (below the lockout threshold)
    await failSignIn(3);
    expect(dbMocks.credState.rows[0]?.["failedLoginAttempts"]).toBe(3);

    // Successful sign-in resets the counter
    const ok = await request(app)
      .post("/api/admin/venue-owner/session")
      .send({ password: "SecurePassword1" });
    expect(ok.status).toBe(200);
    expect(dbMocks.credState.rows[0]?.["failedLoginAttempts"]).toBe(0);
    expect(dbMocks.credState.rows[0]?.["lockedUntil"]).toBeNull();
  });

  it("sign-in reset: credChain.set is called with failedLoginAttempts:0 and lockedUntil:null on success", async () => {
    await signedInAgent();

    // Prime the credential with a non-zero failed-attempt count
    Object.assign(dbMocks.credState.rows[0]!, { failedLoginAttempts: 2, lockedUntil: null });
    dbMocks.credChain["set"].mockClear();

    const ok = await request(app)
      .post("/api/admin/venue-owner/session")
      .send({ password: "SecurePassword1" });
    expect(ok.status).toBe(200);

    // The DB update on success must write failedLoginAttempts:0 and lockedUntil:null
    expect(dbMocks.credChain["set"]).toHaveBeenCalledWith(
      expect.objectContaining({ failedLoginAttempts: 0, lockedUntil: null }),
    );
  });

  it("rejects sign-in while locked even with the correct password", async () => {
    await signedInAgent();

    // Manually force a locked state by setting lockedUntil in the future
    const future = new Date(Date.now() + 5 * 60 * 1000);
    Object.assign(dbMocks.credState.rows[0]!, { failedLoginAttempts: 5, lockedUntil: future });

    const res = await request(app)
      .post("/api/admin/venue-owner/session")
      .send({ password: "SecurePassword1" });
    expect(res.status).toBe(429);
    expect(res.body.message).toMatch(/locked/i);
  });

  it("allows sign-in once the lockout window has expired", async () => {
    await signedInAgent();

    // Set lockedUntil to just in the past (already expired)
    const past = new Date(Date.now() - 1);
    Object.assign(dbMocks.credState.rows[0]!, { failedLoginAttempts: 5, lockedUntil: past });

    const res = await request(app)
      .post("/api/admin/venue-owner/session")
      .send({ password: "SecurePassword1" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual(expect.objectContaining({ authenticated: true }));
  });

  it("lockout lifts automatically when the timeout expires — no manual DB intervention needed", async () => {
    // Use fake timers so we can advance the clock without real-time sleeps.
    vi.useFakeTimers();
    try {
      const LOCKOUT_MS = 5 * 60 * 1000; // must match the server constant

      await signedInAgent();

      // Drive the account to lockout by accumulating 5 wrong-password requests.
      // We send the requests while time is frozen so lockedUntil is deterministic.
      const lockTime = Date.now();
      for (let i = 0; i < 5; i++) {
        await request(app)
          .post("/api/admin/venue-owner/session")
          .send({ password: "WrongPassword1" });
      }

      // Verify lockout was set in the DB (the server wrote a lockedUntil ~lockTime + 5 min).
      const lockedUntil = dbMocks.credState.rows[0]?.["lockedUntil"] as Date | null;
      expect(lockedUntil).toBeInstanceOf(Date);
      expect(lockedUntil!.getTime()).toBeGreaterThan(lockTime);

      // Advance simulated clock past the full lockout window.
      vi.advanceTimersByTime(LOCKOUT_MS + 1);

      // A fresh sign-in with the correct password must now succeed — the lockout
      // lifted automatically due to time passage, with no manual DB write needed.
      const res = await request(app)
        .post("/api/admin/venue-owner/session")
        .send({ password: "SecurePassword1" });
      expect(res.status).toBe(200);
      expect(res.body).toEqual(expect.objectContaining({ authenticated: true }));
    } finally {
      vi.useRealTimers();
    }
  });

  it("lockedUntil exactly equal to now is treated as expired (boundary: > not >=)", async () => {
    // Use fake timers so we can pin Date.now() to a known instant.
    vi.useFakeTimers();
    try {
      await signedInAgent();

      // Pin the clock to a fixed instant and set lockedUntil to that exact instant.
      // The lockout check is `lockedUntil > new Date()`, so equal-to-now must NOT block.
      const now = Date.now();
      Object.assign(dbMocks.credState.rows[0]!, {
        failedLoginAttempts: 5,
        lockedUntil: new Date(now), // exactly at the boundary
      });

      const res = await request(app)
        .post("/api/admin/venue-owner/session")
        .send({ password: "SecurePassword1" });
      expect(res.status).toBe(200);
      expect(res.body).toEqual(expect.objectContaining({ authenticated: true }));
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("lockout durability across server restarts", () => {
  /**
   * These tests verify that the lockout state (failedLoginAttempts + lockedUntil)
   * is persisted in the DB — represented here by credState — and that a
   * completely independent request (simulating a process restart) re-reads those
   * fields and continues to enforce the lockout.  No in-memory state is carried
   * between the failure-accumulation phase and the post-"restart" assertion.
   */

  it("sign-in endpoint: lockout written to DB survives a fresh request", async () => {
    await signedInAgent(); // configures the credential row

    // Accumulate exactly MAX_FAILED_LOGIN_ATTEMPTS wrong passwords.
    // Each request re-reads from credState (our DB proxy) and writes back.
    for (let i = 0; i < 5; i++) {
      const r = await request(app)
        .post("/api/admin/venue-owner/session")
        .send({ password: "WrongPassword1" });
      expect(r.status).toBe(401);
    }

    // Verify the lockout fields were written to the credential row (DB write confirmed).
    expect(dbMocks.credState.rows[0]?.["failedLoginAttempts"]).toBe(5);
    expect(dbMocks.credState.rows[0]?.["lockedUntil"]).toBeInstanceOf(Date);

    // Simulate a server restart: send an entirely fresh request with no manual state
    // mutation.  The handler must read lockedUntil from the DB row and return 429.
    const afterRestart = await request(app)
      .post("/api/admin/venue-owner/session")
      .send({ password: "SecurePassword1" });
    expect(afterRestart.status).toBe(429);
    expect(afterRestart.headers["retry-after"]).toBeDefined();
    expect(afterRestart.body.message).toMatch(/locked/i);
  });

  it("password-change endpoint: lockout written to DB survives a fresh request", async () => {
    const agent = await signedInAgent(); // configures the credential row

    // Accumulate exactly MAX_FAILED_LOGIN_ATTEMPTS wrong currentPasswords.
    for (let i = 0; i < 5; i++) {
      const r = await agent
        .post("/api/admin/venue-owner/password")
        .send({ currentPassword: "WrongPassword1", newPassword: "BrandNewSecret1" });
      expect(r.status).toBe(401);
    }

    // Verify the lockout fields were written to the credential row (DB write confirmed).
    expect(dbMocks.credState.rows[0]?.["failedLoginAttempts"]).toBe(5);
    expect(dbMocks.credState.rows[0]?.["lockedUntil"]).toBeInstanceOf(Date);

    // Simulate a server restart: fresh request re-reads DB row → still locked → 429.
    const afterRestart = await agent
      .post("/api/admin/venue-owner/password")
      .send({ currentPassword: "SecurePassword1", newPassword: "BrandNewSecret1" });
    expect(afterRestart.status).toBe(429);
    expect(afterRestart.headers["retry-after"]).toBeDefined();
  });
});

describe("source filter", () => {
  /**
   * The source filter uses an equality match on `applicationSource`. Legacy
   * rows pre-dating the column have NULL there and must be excluded when any
   * source is active — because the SQL equality predicate `applicationSource =
   * 'mobile'` never matches NULL (SQL three-valued logic). These tests verify
   * that:
   *   a) the equality predicate is actually constructed (via the eqSpy on
   *      drizzle-orm's `eq`) for each accepted source value, so a future
   *      refactor that removes the filter clause would immediately fail here;
   *   b) no source predicate is emitted when the query param is absent; and
   *   c) the serialized response reflects the rows the DB returns.
   *
   * venueOwnerProfilesTable.applicationSource is mocked as the plain string
   * "applicationSource", so spy assertions compare against that string rather
   * than a drizzle column object.
   */

  it.each(["mobile", "web", "agent"] as const)(
    "constructs an equality predicate on applicationSource when source=%s",
    async (sourceValue) => {
      const agent = await signedInAgent();
      dbMocks.chain.orderBy.mockResolvedValueOnce([]);
      dbMocks.chain.groupBy.mockResolvedValueOnce([]);

      const res = await agent.get(`/api/admin/venue-owner/applications?source=${sourceValue}`);

      expect(res.status).toBe(200);
      // The route must have called eq("applicationSource", sourceValue) to build
      // the filter — this is the predicate that excludes NULL (legacy) rows and
      // rows with a different source value.
      expect(eqSpy).toHaveBeenCalledWith("applicationSource", sourceValue);
    },
  );

  it("does not add a source predicate when no source filter is given", async () => {
    const agent = await signedInAgent();
    dbMocks.chain.orderBy.mockResolvedValueOnce([]);
    dbMocks.chain.groupBy.mockResolvedValueOnce([]);

    await agent.get("/api/admin/venue-owner/applications");

    // Without ?source=, the route must not emit an applicationSource equality
    // clause, so legacy (NULL) rows and all-source rows are included.
    const sourceEqCalls = eqSpy.mock.calls.filter((args) => args[0] === "applicationSource");
    expect(sourceEqCalls).toHaveLength(0);
  });

  it("returns the matching rows in the response body when source=mobile", async () => {
    const agent = await signedInAgent();
    const mobileRow = application({ id: 1, applicationSource: "mobile" });
    dbMocks.chain.orderBy.mockResolvedValueOnce([mobileRow]);
    dbMocks.chain.groupBy.mockResolvedValueOnce([{ status: "submitted", total: 1 }]);

    const res = await agent.get("/api/admin/venue-owner/applications?source=mobile");

    expect(res.status).toBe(200);
    expect(res.body.applications).toHaveLength(1);
    expect(res.body.applications[0].applicationSource).toBe("mobile");
    // Predicate must still be present.
    expect(eqSpy).toHaveBeenCalledWith("applicationSource", "mobile");
  });

  it("returns sourced and legacy rows in the response body when no source filter is given", async () => {
    const agent = await signedInAgent();
    const mobileRow = application({ id: 1, applicationSource: "mobile" });
    const legacyRow = application({ id: 2, applicationSource: null });
    dbMocks.chain.orderBy.mockResolvedValueOnce([mobileRow, legacyRow]);
    dbMocks.chain.groupBy.mockResolvedValueOnce([{ status: "submitted", total: 2 }]);

    const res = await agent.get("/api/admin/venue-owner/applications");

    expect(res.status).toBe(200);
    expect(res.body.applications).toHaveLength(2);
    // No source predicate emitted.
    const sourceEqCalls = eqSpy.mock.calls.filter((args) => args[0] === "applicationSource");
    expect(sourceEqCalls).toHaveLength(0);
  });

  it("rejects an unknown source value with 400 before touching the DB", async () => {
    const agent = await signedInAgent();

    const res = await agent.get("/api/admin/venue-owner/applications?source=unknown");

    expect(res.status).toBe(400);
    // No DB write or source predicate should be constructed for an invalid value.
    expect(eqSpy).not.toHaveBeenCalledWith("applicationSource", "unknown");
  });
});

import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const dbMocks = vi.hoisted(() => {
  const chain = {
    select: vi.fn().mockReturnThis(),
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    for: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    limit: vi.fn().mockResolvedValue([]),
    insert: vi.fn().mockReturnThis(),
    values: vi.fn().mockResolvedValue(undefined),
    update: vi.fn().mockReturnThis(),
    set: vi.fn().mockReturnThis(),
    returning: vi.fn().mockResolvedValue([]),
    delete: vi.fn().mockReturnThis(),
    transaction: vi.fn(),
  };
  return { chain };
});

const storageMocks = vi.hoisted(() => {
  const file = {
    save: vi.fn().mockResolvedValue(undefined),
    makePublic: vi.fn().mockResolvedValue(undefined),
    setMetadata: vi.fn().mockResolvedValue(undefined),
  };
  const bucket = { name: "test-bucket", file: vi.fn(() => file) };
  return {
    file,
    bucket,
    adminStorage: vi.fn(() => ({ bucket: vi.fn(() => bucket) })),
  };
});

vi.mock("@workspace/db", () => ({
  db: dbMocks.chain,
  venueOwnerProfilesTable: {
    id: "id",
    ownerUid: "ownerUid",
    placeId: "placeId",
    placeName: "placeName",
    businessName: "businessName",
    applicationApplicantUid: "applicationApplicantUid",
    contactEmail: "contactEmail",
    applicationStatus: "applicationStatus",
    createdAt: "createdAt",
    isApproved: "isApproved",
    isVerified: "isVerified",
    submittedAt: "submittedAt",
  },
  venueApplicationHistoryTable: {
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
  },
  venueApplicationInviteTokensTable: {
    id: "id",
    tokenHash: "tokenHash",
    invitedEmail: "invitedEmail",
    businessName: "businessName",
    expiresAt: "expiresAt",
    consumedAt: "consumedAt",
    applicationId: "applicationId",
  },
  venueEventsTable: {
    id: "id",
    placeId: "placeId",
    ownerUid: "ownerUid",
    isHidden: "isHidden",
    startsAt: "startsAt",
  },
  venueEventRsvpsTable: { eventId: "eventId" },
  venueEventWelcomeNoteDeliveriesTable: { eventId: "eventId", userUid: "userUid" },
  eventAttendanceTable: { eventType: "eventType", eventId: "eventId" },
  venueRewardsTable: {},
  venueAnnouncementsTable: {},
  hubCheckinsTable: {},
  profilesTable: { uid: "profileUid", pushToken: "profilePushToken" },
  venueAdminCredentialsTable: {},
  venueBusinessesTable: {
    id: "id",
    venueOwnerProfileId: "venueOwnerProfileId",
    placeId: "placeId",
    isActive: "isActive",
  },
  venueMembershipsTable: {
    businessId: "businessId",
    uid: "uid",
    role: "role",
    status: "status",
  },
  venueMembershipAuditTable: {},
}));

vi.mock("../lib/firebaseAdmin", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/firebaseAdmin")>();
  return { ...actual, adminStorage: storageMocks.adminStorage };
});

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

vi.mock("../lib/push", () => ({
  sendPush: vi.fn().mockResolvedValue(undefined),
  sendPushWithStatus: vi.fn().mockResolvedValue({ sent: true }),
}));
vi.mock("../lib/eventNotifications", () => ({
  notifyVenueEventRsvps: vi.fn().mockResolvedValue(undefined),
}));

import express from "express";
import request from "supertest";
import venueOwnerRouter from "./venueOwner";

const app = express();
app.use(express.json());
app.use("/api", venueOwnerRouter);

const validApplication = {
  placeId: "google-place-1",
  placeName: "The Corner",
  businessName: "Corner Social",
  lat: 40.7128,
  lng: -74.006,
  verificationDocUrl: "https://example.com/ownership-proof.pdf",
};

const submittedProfile = {
  id: 7,
  ownerUid: "venue-owner-uid",
  ...validApplication,
  lat: String(validApplication.lat),
  lng: String(validApplication.lng),
  tagline: null,
  description: null,
  coverPhotoUrl: null,
  logoUrl: null,
  registrationNotes: null,
  isApproved: false,
  isVerified: false,
  rejectionReason: null,
  applicationStatus: "submitted",
  submittedAt: new Date(),
  reviewedAt: null,
  approvedAt: null,
  rejectedAt: null,
  withdrawnAt: null,
  expiredAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

beforeEach(() => {
  vi.resetAllMocks();
  dbMocks.chain.select.mockReturnThis();
  dbMocks.chain.from.mockReturnThis();
  dbMocks.chain.where.mockReturnThis();
  dbMocks.chain.innerJoin.mockReturnThis();
  dbMocks.chain.for.mockReturnThis();
  dbMocks.chain.orderBy.mockReturnThis();
  dbMocks.chain.limit.mockResolvedValue([]);
  dbMocks.chain.insert.mockReturnThis();
  dbMocks.chain.values.mockResolvedValue(undefined);
  dbMocks.chain.update.mockReturnThis();
  dbMocks.chain.set.mockReturnThis();
  dbMocks.chain.delete.mockReturnThis();
  dbMocks.chain.transaction.mockImplementation(async (callback) => callback(dbMocks.chain));
  dbMocks.chain.returning
    .mockResolvedValueOnce([submittedProfile])
    .mockResolvedValue([]);
});

describe("venue application lifecycle", () => {
  it("rejects whitespace-only venue details before any database write", async () => {
    const response = await request(app)
      .post("/api/venue-owner/register")
      .send({ ...validApplication, placeId: "   " });

    expect(response.status).toBe(400);
    expect(dbMocks.chain.insert).not.toHaveBeenCalled();
  });

  it("requires a verification document and valid coordinates", async () => {
    const response = await request(app)
      .post("/api/venue-owner/register")
      .send({ ...validApplication, verificationDocUrl: undefined, lat: 91 });

    expect(response.status).toBe(400);
    expect(dbMocks.chain.insert).not.toHaveBeenCalled();
  });

  it("returns applicant-safe status history without internal notes", async () => {
    dbMocks.chain.limit
      .mockResolvedValueOnce([submittedProfile])
      .mockResolvedValueOnce([]);
    dbMocks.chain.orderBy.mockResolvedValueOnce([
      {
        id: 1,
        eventType: "submitted",
        fromStatus: null,
        toStatus: "submitted",
        applicantMessage: "Application submitted for review.",
        createdAt: new Date(),
      },
    ]);

    const response = await request(app).get("/api/venue-owner/me/application");

    expect(response.status).toBe(200);
    expect(response.body.application.status).toBe("submitted");
    expect(response.body.history).toHaveLength(1);
    expect(response.body.history[0].internalNote).toBeUndefined();
  });

  it("refuses to resubmit an application that is still awaiting review", async () => {
    dbMocks.chain.limit.mockResolvedValueOnce([
      { id: 7, applicationStatus: "submitted" },
    ]);

    const response = await request(app)
      .post("/api/venue-owner/reapply")
      .send(validApplication);

    expect(response.status).toBe(409);
    expect(response.body.message).toMatch(/declined or sent back for changes/i);
  });

  it("lets an applicant resubmit after the reviewer asked for changes", async () => {
    dbMocks.chain.limit
      .mockResolvedValueOnce([{ id: 7, applicationStatus: "changes_requested" }])
      // No other owner holds the place.
      .mockResolvedValueOnce([]);
    dbMocks.chain.returning.mockReset();
    dbMocks.chain.returning.mockResolvedValue([
      { ...submittedProfile, applicationStatus: "resubmitted" },
    ]);

    const response = await request(app)
      .post("/api/venue-owner/reapply")
      .send(validApplication);

    expect(response.status).toBe(200);
    expect(response.body.profile.status).toBe("resubmitted");
    expect(dbMocks.chain.values).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: "resubmitted",
        fromStatus: "changes_requested",
        toStatus: "resubmitted",
      }),
    );
  });

  it("does not record a resubmission if the status changes before its guarded update", async () => {
    dbMocks.chain.limit
      .mockResolvedValueOnce([{ id: 7, applicationStatus: "changes_requested" }])
      .mockResolvedValueOnce([]);
    dbMocks.chain.returning.mockReset();
    dbMocks.chain.returning.mockResolvedValue([]);

    const response = await request(app)
      .post("/api/venue-owner/reapply")
      .send(validApplication);

    expect(response.status).toBe(409);
    expect(response.body.message).toMatch(/changed while you were updating/i);
    expect(dbMocks.chain.values).not.toHaveBeenCalledWith(
      expect.objectContaining({ eventType: "resubmitted" }),
    );
  });

  it("does not expose legacy header-secret review endpoints", async () => {
    const response = await request(app)
      .get("/api/admin/venue-owner/pending")
      .set("x-admin-secret", "anything");

    expect(response.status).toBe(404);
  });
});

describe("web application duplicate submission guard", () => {
  const validWebApplication = {
    contactEmail: "owner@example.com",
    contactName: "Jane Doe",
    placeId: "google-place-web-1",
    placeName: "The Web Venue",
    businessName: "Web Venue Co",
    lat: 51.5074,
    lng: -0.1278,
    verificationDocUrl: "https://example.com/doc.pdf",
  };

  it("rejects a second pending application from the same email and venue with 409", async () => {
    // The email+placeId duplicate check runs first and finds an existing pending row.
    // placeIsClaimedByAnotherOwner is never reached, and no insert is attempted.
    dbMocks.chain.limit.mockResolvedValueOnce([{ id: 42 }]);

    const response = await request(app)
      .post("/api/venue-owner/apply")
      .send(validWebApplication);

    expect(response.status).toBe(409);
    expect(response.body.message).toMatch(/already have a pending application/i);
    expect(dbMocks.chain.insert).not.toHaveBeenCalled();
  });

  it("allows a first-time application when no pending record exists for that email and venue", async () => {
    // First limit call: email+placeId duplicate check — no existing row for this email+venue.
    // Second limit call: placeIsClaimedByAnotherOwner — no other owner holds this venue.
    dbMocks.chain.limit
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    // The insert chain needs values() to return the chain so .returning() is reachable.
    dbMocks.chain.values.mockReturnThis();
    dbMocks.chain.returning.mockReset();
    dbMocks.chain.returning
      .mockResolvedValueOnce([{ id: 55, applicationStatus: "submitted" }])
      .mockResolvedValue([]);

    const response = await request(app)
      .post("/api/venue-owner/apply")
      .send(validWebApplication);

    expect(response.status).toBe(201);
    expect(response.body.applicationId).toBe(55);
  });

  it("validates a live one-time application invitation without exposing its token", async () => {
    const expiresAt = new Date(Date.now() + 60_000);
    dbMocks.chain.limit.mockResolvedValueOnce([{
      invitedEmail: "owner@example.com",
      businessName: "Web Venue Co",
      expiresAt,
    }]);

    const response = await request(app)
      .post("/api/venue-owner/application-invites/validate")
      .send({ token: "one-time-token" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      invitedEmail: "owner@example.com",
      businessName: "Web Venue Co",
      expiresAt: expiresAt.toISOString(),
    });
    expect(JSON.stringify(response.body)).not.toContain("one-time-token");
  });

  it("rejects an application when its email differs from the invited address", async () => {
    dbMocks.chain.limit.mockResolvedValueOnce([{ invitedEmail: "invited@example.com" }]);

    const response = await request(app)
      .post("/api/venue-owner/apply")
      .send({
        ...validWebApplication,
        applicationInviteToken: "one-time-token",
      });

    expect(response.status).toBe(403);
    expect(response.body.message).toMatch(/email address this application invitation was sent to/i);
    expect(dbMocks.chain.transaction).not.toHaveBeenCalled();
    expect(dbMocks.chain.insert).not.toHaveBeenCalled();
  });

  it("creates the application and consumes its invitation in the same transaction", async () => {
    const invitation = { invitedEmail: "owner@example.com" };
    dbMocks.chain.limit
      .mockResolvedValueOnce([invitation]) // Invitation pre-check
      .mockResolvedValueOnce([]) // Duplicate email and venue check
      .mockResolvedValueOnce([]) // No active application for the selected venue
      .mockResolvedValueOnce([{ id: 11 }]); // Locked, still-unused invitation
    dbMocks.chain.values.mockReturnThis();
    dbMocks.chain.returning.mockReset();
    dbMocks.chain.returning
      .mockResolvedValueOnce([{ ...submittedProfile, id: 55 }])
      .mockResolvedValueOnce([{ id: 11 }]);

    const response = await request(app)
      .post("/api/venue-owner/apply")
      .send({
        ...validWebApplication,
        applicationInviteToken: "one-time-token",
      });

    expect(response.status).toBe(201);
    expect(response.body.applicationId).toBe(55);
    expect(dbMocks.chain.transaction).toHaveBeenCalledOnce();
    expect(dbMocks.chain.values).toHaveBeenCalledWith(expect.objectContaining({
      applicationStatus: "submitted",
      isApproved: false,
      isVerified: false,
    }));
    expect(dbMocks.chain.set).toHaveBeenCalledWith(expect.objectContaining({
      applicationId: 55,
      consumedAt: expect.any(Date),
    }));
  });

  it("does not create an application if the invitation was consumed after pre-validation", async () => {
    dbMocks.chain.limit
      .mockResolvedValueOnce([{ invitedEmail: "owner@example.com" }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]); // The locked token query observes the prior consumption.

    const response = await request(app)
      .post("/api/venue-owner/apply")
      .send({
        ...validWebApplication,
        applicationInviteToken: "already-consumed-token",
      });

    expect(response.status).toBe(409);
    expect(response.body.message).toMatch(/invalid, expired, or already used/i);
    expect(dbMocks.chain.transaction).toHaveBeenCalledOnce();
    expect(dbMocks.chain.insert).not.toHaveBeenCalled();
  });
});

describe("venue search and expiry safeguards", () => {
  const originalGoogleApiKey = process.env["GOOGLE_API_KEY"];
  const originalCronSecret = process.env["CRON_SECRET"];

  afterAll(() => {
    if (originalGoogleApiKey === undefined) delete process.env["GOOGLE_API_KEY"];
    else process.env["GOOGLE_API_KEY"] = originalGoogleApiKey;
    if (originalCronSecret === undefined) delete process.env["CRON_SECRET"];
    else process.env["CRON_SECRET"] = originalCronSecret;
  });

  it("returns a deliberate configuration error when Google Places is unavailable", async () => {
    delete process.env["GOOGLE_API_KEY"];

    const response = await request(app)
      .get("/api/venue-owner/places/search")
      .query({ query: "Corner Social" });

    expect(response.status).toBe(503);
    expect(response.body.message).toMatch(/not configured/i);
  });

  it("returns the public venue-search name and address contract used by applicants", async () => {
    process.env["GOOGLE_API_KEY"] = "test-google-key";
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({
        places: [
          {
            id: "place-applicant",
            displayName: { text: "Corner Social" },
            formattedAddress: "42 Main Street, London",
            primaryType: "cafe",
            location: { latitude: 51.5, longitude: -0.12 },
          },
          {
            id: "place-no-address",
            displayName: { text: "New Venue" },
            location: { latitude: 51.6, longitude: -0.13 },
          },
        ],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);
    try {
      const response = await request(app)
        .get("/api/venue-owner/places-public/search")
        .query({ query: "Corner" });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        places: [
          {
            placeId: "place-applicant",
            placeName: "Corner Social",
            address: "42 Main Street, London",
            category: null,
            venueType: "cafe",
            googleMapsUri: null,
            lat: 51.5,
            lng: -0.12,
          },
          {
            placeId: "place-no-address",
            placeName: "New Venue",
            address: null,
            category: null,
            venueType: "other",
            googleMapsUri: null,
            lat: 51.6,
            lng: -0.13,
          },
        ],
      });
      expect(fetchMock).toHaveBeenCalledWith(
        "https://places.googleapis.com/v1/places:searchText",
        expect.objectContaining({ method: "POST" }),
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("returns a deliberate upstream error when Google Places fails", async () => {
    process.env["GOOGLE_API_KEY"] = "test-google-key";
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      json: vi.fn(),
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await request(app)
      .get("/api/venue-owner/places/search")
      .query({ query: "Corner Social" });

    expect(response.status).toBe(503);
    expect(response.body.message).toMatch(/temporarily unavailable/i);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://places.googleapis.com/v1/places:searchText",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ "X-Goog-Api-Key": "test-google-key" }),
      }),
    );
    vi.unstubAllGlobals();
  });

  it("maps valid Google Places results and drops incomplete places", async () => {
    process.env["GOOGLE_API_KEY"] = "test-google-key";
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({
        places: [
          {
            id: "place-complete",
            displayName: { text: "The Corner" },
            formattedAddress: "1 Main Street",
            primaryTypeDisplayName: { text: "Bar" },
            googleMapsUri: "https://maps.google.com/?cid=1",
            location: { latitude: 40.7, longitude: -74 },
          },
          {
            id: "place-without-location",
            displayName: { text: "Incomplete Result" },
          },
        ],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await request(app)
      .get("/api/venue-owner/places/search")
      .query({ query: "Corner Social", lat: "40.7", lng: "-74" });

    expect(response.status).toBe(200);
    expect(response.body.places).toEqual([
      expect.objectContaining({
        placeId: "place-complete",
        placeName: "The Corner",
        lat: 40.7,
        lng: -74,
      }),
    ]);
    expect(fetchMock.mock.calls[0]?.[1]?.body).toContain("locationBias");
    vi.unstubAllGlobals();
  });

  it("rejects invalid search input before contacting Google Places", async () => {
    process.env["GOOGLE_API_KEY"] = "test-google-key";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await request(app)
      .get("/api/venue-owner/places/search")
      .query({ query: "x", lat: "not-a-number" });

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("requires the cron secret for stale-application expiry", async () => {
    delete process.env["CRON_SECRET"];

    const response = await request(app).post("/api/venue-owner/expire-pending-claims");

    expect(response.status).toBe(503);
    expect(dbMocks.chain.select).not.toHaveBeenCalled();
  });

  it("expires stale submitted applications and appends an audit event", async () => {
    process.env["CRON_SECRET"] = "test-cron-secret";
    dbMocks.chain.where.mockResolvedValueOnce([
      { id: 7, placeId: "google-place-1", applicationStatus: "submitted" },
    ]);

    const response = await request(app)
      .post("/api/venue-owner/expire-pending-claims")
      .set("x-cron-secret", "test-cron-secret");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      expired: 1,
      placeIds: ["google-place-1"],
    });
    expect(dbMocks.chain.update).toHaveBeenCalled();
    expect(dbMocks.chain.values).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: "expired",
        fromStatus: "submitted",
        toStatus: "expired",
        actorRole: "system",
      }),
    );
  });
});

describe("map layer — GET /api/hubs/venue-owners", () => {
  const approvedProfile = {
    id: 1,
    placeId: "place-123",
    placeName: "The Corner Bar",
    businessName: "Corner Social",
    venueType: "bar",
    venueTypeSource: "manual",
    tagline: "Come as you are",
    logoUrl: null,
    lat: "40.7128",
    lng: "-74.0060",
    isApproved: true,
    isVerified: true,
    applicationStatus: "approved",
  };

  it("returns approved venues with valid coordinates", async () => {
    // The profile query is `db.select().from().where()` — no trailing .limit(),
    // so we resolve the where() call directly to the profile array for this test.
    // The rewards and events sub-queries each call .where().limit(), so subsequent
    // where() calls keep returning the chain and limit() resolves to empty arrays.
    dbMocks.chain.where
      .mockResolvedValueOnce([approvedProfile]) // profile query
      .mockReturnThis() // rewards .where() → chain → .limit() below
      .mockReturnThis(); // events .where() → chain → .limit() below
    dbMocks.chain.limit
      .mockResolvedValueOnce([]) // no active rewards
      .mockResolvedValueOnce([]); // no upcoming events

    const response = await request(app).get("/api/hubs/venue-owners");

    expect(response.status).toBe(200);
    expect(response.body.venues).toHaveLength(1);
    expect(response.body.venues[0]).toMatchObject({
      placeId: "place-123",
      placeName: "The Corner Bar",
      venueType: "bar",
      lat: 40.7128,
      lng: -74.006,
      hasActiveReward: false,
      hasUpcomingEvent: false,
    });
  });

  it("excludes venues whose coordinates are missing", async () => {
    dbMocks.chain.where
      .mockResolvedValueOnce([{ ...approvedProfile, lat: null, lng: null }])
      .mockReturnThis()
      .mockReturnThis();
    dbMocks.chain.limit
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);

    const response = await request(app).get("/api/hubs/venue-owners");

    expect(response.status).toBe(200);
    expect(response.body.venues).toHaveLength(0);
  });

  it("returns an empty list when no approved venues exist", async () => {
    // Profile query returns no profiles; no sub-queries are made.
    dbMocks.chain.where.mockResolvedValueOnce([]);

    const response = await request(app).get("/api/hubs/venue-owners");

    expect(response.status).toBe(200);
    expect(response.body.venues).toEqual([]);
  });

  it("queries with isApproved, isVerified, and applicationStatus='approved' filters", async () => {
    // The profile query must guard on all three status columns so that revoked
    // venues (applicationStatus != 'approved') cannot appear on the map even if
    // isApproved were somehow stale.
    dbMocks.chain.where.mockResolvedValueOnce([]);

    await request(app).get("/api/hubs/venue-owners");

    // The mock table exposes column names as plain strings so drizzle's eq()
    // builds SQL nodes referencing those strings. Serialise the where() call
    // arguments and assert all three guard columns are present.
    const whereArgs = dbMocks.chain.where.mock.calls.map((c: unknown[]) => JSON.stringify(c));
    const profileWhereCall = whereArgs.find(
      (s: string) =>
        s.includes("isApproved") && s.includes("isVerified") && s.includes("applicationStatus"),
    );
    expect(profileWhereCall).toBeDefined();
  });
});

describe("membership revocation gates — event, reward, and announcement writes", () => {
  const futureIso = new Date(Date.now() + 86400000).toISOString();
  const laterIso = new Date(Date.now() + 172800000).toISOString();

  const validEvent = {
    title: "Friday Night Social",
    startsAt: futureIso,
    welcomeNote: "Welcome to Friday night.",
    welcomeNoteStyle: {
      font: "serif",
      color: "soft",
      card: "postcard",
    },
  };
  const guestbookStyle = {
    font: "handwritten",
    color: "ink",
    card: "guestbook",
  } as const;

  const validReward = {
    title: "Free Drink",
    prizeDescription: "One complimentary drink",
    startDate: futureIso,
    endDate: laterIso,
  };

  const validAnnouncement = {
    title: "Happy Hour Extended",
    body: "We are staying open late tonight!",
  };

  /**
   * Simulate an active membership + approved business + approved profile so
   * that requireVenueAccess succeeds and the route can reach the DB insert.
   *
   * loadVenueAccess query sequence:
   *   1. db.select().from(memberships).where()          → membership array
   *   2. db.select().from(businesses).where().limit(1)  → business row
   *   3. db.select().from(profiles).where().limit(1)    → profile row
   * then the route does db.insert().values().returning().
   */
  function mockActiveAccess() {
    dbMocks.chain.where.mockResolvedValueOnce([
      { uid: "venue-owner-uid", status: "active", role: "owner", businessId: 1 },
    ]);
    // subsequent where() calls (business + profile) fall back to .mockReturnThis()
    dbMocks.chain.limit
      .mockResolvedValueOnce([
        { id: 1, placeId: "place-1", isActive: true, venueOwnerProfileId: 99 },
      ])
      .mockResolvedValueOnce([
        { id: 99, placeId: "place-1", ownerUid: "venue-owner-uid", isApproved: true, applicationStatus: "approved" },
      ]);
    // Make the insert chain work: values() must return `this` so .returning() is reachable.
    dbMocks.chain.values.mockReturnThis();
    dbMocks.chain.returning.mockReset();
    dbMocks.chain.returning.mockResolvedValue([{
      id: 42,
      title: "test",
      welcomeNote: validEvent.welcomeNote,
      welcomeNoteStyle: validEvent.welcomeNoteStyle,
    }]);
  }

  /**
   * Stub access and the existing row lookup for routes that edit or delete
   * records after resolving the active venue membership.
   */
  function mockActiveAccessForEdit(existingRow: Record<string, unknown> = { id: 42, placeId: "place-1" }) {
    dbMocks.chain.where.mockResolvedValueOnce([
      { uid: "venue-owner-uid", status: "active", role: "owner", businessId: 1 },
    ]);
    dbMocks.chain.limit
      .mockResolvedValueOnce([
        { id: 1, placeId: "place-1", isActive: true, venueOwnerProfileId: 99 },
      ])
      .mockResolvedValueOnce([
        { id: 99, placeId: "place-1", ownerUid: "venue-owner-uid", isApproved: true, applicationStatus: "approved" },
      ])
      .mockResolvedValueOnce([existingRow]);
    dbMocks.chain.returning.mockReset();
    dbMocks.chain.returning.mockResolvedValue([existingRow]);
  }

  /**
   * Simulate a revoked or inactive membership: the status='active' filter in
   * loadVenueAccess returns no rows.  The legacy owner fallback also returns
   * nothing, so requireVenueAccess resolves to null → 403.
   *
   * The FIRST where() call is resolved to [] (no active memberships).
   * All subsequent where() calls fall back to .mockReturnThis() (beforeEach
   * default), so the legacy-path limit(1) correctly resolves to [] via the
   * beforeEach limit default.
   */
  function mockRevokedAccess() {
    dbMocks.chain.where.mockResolvedValueOnce([]); // no active memberships
    // legacy fallback: where() → chain (default), limit() → [] (default)
  }

  // ── selected-branch mobile event management ───────────────────────────────

  it("lists only events for the caller's active venue membership", async () => {
    mockActiveAccess();
    dbMocks.chain.orderBy.mockResolvedValueOnce([]);

    const response = await request(app).get("/api/venue-owner/me/events");

    expect(response.status).toBe(200);
    expect(response.body.events).toEqual([]);
  });

  it("creates a venue event for the selected approved venue", async () => {
    mockActiveAccess();

    const response = await request(app)
      .post("/api/venue-owner/me/events")
      .send({ ...validEvent, welcomeNoteStyle: guestbookStyle });

    expect(response.status).toBe(201);
    expect(response.body.event).not.toHaveProperty("welcomeNote");
    expect(response.body.event).not.toHaveProperty("welcomeNoteStyle");
    expect(dbMocks.chain.values).toHaveBeenCalledWith(expect.objectContaining({
      ownerUid: "venue-owner-uid",
      placeId: "place-1",
      title: validEvent.title,
      welcomeNote: validEvent.welcomeNote,
      welcomeNoteStyle: guestbookStyle,
      reminderOffsetsHours: [24, 2],
      isPublished: true,
    }));
  });

  it("updates and deletes events through the selected venue membership", async () => {
    const startsAt = new Date(futureIso);
    const event = {
      id: 42,
      ownerUid: "venue-owner-uid",
      placeId: "place-1",
      title: validEvent.title,
      description: null,
      imageUrl: null,
      galleryPhotos: [],
      photosExpireAt: null,
      contactPhone: null,
      websiteUrl: null,
      publicEmail: null,
      startsAt,
      endsAt: null,
      capacityLimit: null,
      reminderOffsetsHours: [24, 2],
      visibility: "public",
      inviteeUids: [],
      inviteTokenHash: null,
      inviteTokenEncrypted: null,
      invitePasscodeSalt: null,
      invitePasscodeHash: null,
      checkinTokenHash: null,
      checkinTokenEncrypted: null,
      rsvpCount: 0,
      isPublished: true,
      isHidden: false,
      createdAt: startsAt,
      updatedAt: startsAt,
    };
    mockActiveAccessForEdit(event);

    const update = await request(app)
      .put("/api/venue-owner/me/events/42")
      .send({
        title: validEvent.title,
        welcomeNoteStyle: guestbookStyle,
      });
    expect(update.status).toBe(200);
    expect(dbMocks.chain.set).toHaveBeenCalledWith(
      expect.objectContaining({ welcomeNoteStyle: guestbookStyle }),
    );

    vi.clearAllMocks();
    dbMocks.chain.select.mockReturnThis();
    dbMocks.chain.from.mockReturnThis();
    dbMocks.chain.where
      .mockReturnThis()
      .mockResolvedValueOnce([
        { uid: "venue-owner-uid", status: "active", role: "owner", businessId: 1 },
      ]);
    dbMocks.chain.limit
      .mockResolvedValueOnce([
        { id: 1, placeId: "place-1", isActive: true, venueOwnerProfileId: 99 },
      ])
      .mockResolvedValueOnce([
        { id: 99, placeId: "place-1", ownerUid: "venue-owner-uid", isApproved: true, applicationStatus: "approved" },
      ])
      .mockResolvedValueOnce([event]);
    dbMocks.chain.delete.mockReturnThis();

    const remove = await request(app).delete("/api/venue-owner/me/events/42");
    expect(remove.status).toBe(204);
  });

  it("blocks event creation when the caller has no active venue membership", async () => {
    mockRevokedAccess();

    const response = await request(app)
      .post("/api/venue-owner/me/events")
      .send(validEvent);

    expect(response.status).toBe(403);
    expect(dbMocks.chain.insert).not.toHaveBeenCalled();
  });

  // ── reward creation ───────────────────────────────────────────────────────

  it("blocks reward creation when the caller has a revoked membership", async () => {
    mockRevokedAccess();

    const response = await request(app)
      .post("/api/venue-owner/me/rewards")
      .send(validReward);

    expect(response.status).toBe(403);
    expect(dbMocks.chain.insert).not.toHaveBeenCalled();
  });

  it("allows reward creation when the caller has an active membership", async () => {
    mockActiveAccess();

    const response = await request(app)
      .post("/api/venue-owner/me/rewards")
      .send(validReward);

    expect(response.status).toBe(201);
    expect(dbMocks.chain.insert).toHaveBeenCalled();
  });

  // ── announcement creation ─────────────────────────────────────────────────

  it("blocks announcement creation when the caller has a revoked membership", async () => {
    mockRevokedAccess();

    const response = await request(app)
      .post("/api/venue-owner/me/announcements")
      .send(validAnnouncement);

    expect(response.status).toBe(403);
    expect(dbMocks.chain.insert).not.toHaveBeenCalled();
  });

  it("allows announcement creation when the caller has an active membership", async () => {
    mockActiveAccess();

    const response = await request(app)
      .post("/api/venue-owner/me/announcements")
      .send(validAnnouncement);

    expect(response.status).toBe(201);
    expect(dbMocks.chain.insert).toHaveBeenCalled();
  });

  // ── reward PUT ────────────────────────────────────────────────────────────

  it("blocks reward update (PUT) when the caller has a revoked membership", async () => {
    mockRevokedAccess();

    const response = await request(app)
      .put("/api/venue-owner/me/rewards/42")
      .send({ title: "Updated Reward" });

    expect(response.status).toBe(403);
    expect(dbMocks.chain.update).not.toHaveBeenCalled();
  });

  it("allows reward update (PUT) when the caller has an active membership", async () => {
    mockActiveAccessForEdit({ id: 42, placeId: "place-1", title: "Old Reward" });

    const response = await request(app)
      .put("/api/venue-owner/me/rewards/42")
      .send({ title: "Updated Reward" });

    expect(response.status).toBe(200);
    expect(dbMocks.chain.update).toHaveBeenCalled();
  });

  // ── announcement DELETE ───────────────────────────────────────────────────

  it("blocks announcement deletion when the caller has a revoked membership", async () => {
    mockRevokedAccess();

    const response = await request(app)
      .delete("/api/venue-owner/me/announcements/42");

    expect(response.status).toBe(403);
    expect(dbMocks.chain.delete).not.toHaveBeenCalled();
  });

  it("allows announcement deletion when the caller has an active membership", async () => {
    mockActiveAccessForEdit({ id: 42, placeId: "place-1" });

    const response = await request(app)
      .delete("/api/venue-owner/me/announcements/42");

    expect(response.status).toBe(200);
    expect(dbMocks.chain.delete).toHaveBeenCalled();
  });
});

describe("venue profile update — PUT /venue-owner/me", () => {
  const validProfilePatch = {
    businessName: "The Corner Social",
    tagline: "Come as you are",
    description: "A cozy neighborhood bar.",
    coverPhotoUrl: "https://example.com/cover.jpg",
    logoUrl: "https://example.com/logo.png",
  };

  /**
   * Mock an active membership so requireVenueAccess succeeds.
   *
   * loadVenueAccess query sequence:
   *   1. db.select().from(memberships).where()          → membership array
   *   2. db.select().from(businesses).where().limit(1)  → business row
   *   3. db.select().from(profiles).where().limit(1)    → profile row
   * then the route does db.update().set().where().returning().
   */
  function mockActiveProfileAccess(updatedProfile: Record<string, unknown> = {}) {
    dbMocks.chain.where.mockResolvedValueOnce([
      { uid: "venue-owner-uid", status: "active", role: "owner", businessId: 1 },
    ]);
    dbMocks.chain.limit
      .mockResolvedValueOnce([
        { id: 1, placeId: "place-1", isActive: true, venueOwnerProfileId: 99 },
      ])
      .mockResolvedValueOnce([
        { id: 99, placeId: "place-1", ownerUid: "venue-owner-uid", isApproved: true, applicationStatus: "approved" },
      ]);
    dbMocks.chain.returning.mockReset();
    dbMocks.chain.returning.mockResolvedValue([
      { id: 99, placeId: "place-1", ownerUid: "venue-owner-uid", ...updatedProfile },
    ]);
  }

  /**
   * Simulate a revoked/inactive membership: where() returns no active rows,
   * and the legacy owner fallback also finds nothing (limit() defaults to []).
   */
  function mockRevokedProfileAccess() {
    dbMocks.chain.where.mockResolvedValueOnce([]); // no active memberships
    // legacy fallback: where() → chain (default), limit() → [] (default)
  }

  it("saves a category correction as manual so Google cannot replace it", async () => {
    mockActiveProfileAccess({ venueType: "cafe", venueTypeSource: "manual" });
    const response = await request(app).put("/api/venue-owner/me").send({ venueType: "cafe" });
    expect(response.status).toBe(200);
    expect(response.body.profile.venueType).toBe("cafe");
    expect(dbMocks.chain.set).toHaveBeenCalledWith(
      expect.objectContaining({ venueType: "cafe", venueTypeSource: "manual" }),
    );
  });

  it("rejects unknown category values without writing the profile", async () => {
    const response = await request(app).put("/api/venue-owner/me").send({ venueType: "made-up" });
    expect(response.status).toBe(400);
    expect(dbMocks.chain.update).not.toHaveBeenCalled();
  });

  it("blocks profile update when the caller has a revoked membership", async () => {
    mockRevokedProfileAccess();

    const response = await request(app)
      .put("/api/venue-owner/me")
      .send(validProfilePatch);

    expect(response.status).toBe(403);
    expect(dbMocks.chain.update).not.toHaveBeenCalled();
  });

  it("blocks profile update when the caller has an inactive membership", async () => {
    // inactive and revoked both produce an empty active-membership query result
    mockRevokedProfileAccess();

    const response = await request(app)
      .put("/api/venue-owner/me")
      .send(validProfilePatch);

    expect(response.status).toBe(403);
    expect(dbMocks.chain.update).not.toHaveBeenCalled();
  });

  it("allows profile update and returns the updated profile when membership is active", async () => {
    mockActiveProfileAccess({
      businessName: "The Corner Social",
      tagline: "Come as you are",
    });

    const response = await request(app)
      .put("/api/venue-owner/me")
      .send(validProfilePatch);

    expect(response.status).toBe(200);
    expect(response.body.profile).toBeDefined();
    expect(dbMocks.chain.update).toHaveBeenCalled();
    expect(dbMocks.chain.set).toHaveBeenCalledWith(
      expect.objectContaining({ businessName: "The Corner Social" }),
    );
  });

  it("rejects a profile update with a tagline that exceeds the 160-character limit before checking membership", async () => {
    const response = await request(app)
      .put("/api/venue-owner/me")
      .send({ tagline: "x".repeat(161) });

    expect(response.status).toBe(400);
    // Validation fires before the membership check, so no DB access happens.
    expect(dbMocks.chain.select).not.toHaveBeenCalled();
    expect(dbMocks.chain.update).not.toHaveBeenCalled();
  });

  it("rejects a profile update with a description over 1000 characters before checking membership", async () => {
    const response = await request(app)
      .put("/api/venue-owner/me")
      .send({ description: "y".repeat(1001) });

    expect(response.status).toBe(400);
    expect(dbMocks.chain.select).not.toHaveBeenCalled();
    expect(dbMocks.chain.update).not.toHaveBeenCalled();
  });

  it("rejects a profile update with a non-URL value for coverPhotoUrl before checking membership", async () => {
    const response = await request(app)
      .put("/api/venue-owner/me")
      .send({ coverPhotoUrl: "not-a-url" });

    expect(response.status).toBe(400);
    expect(dbMocks.chain.select).not.toHaveBeenCalled();
    expect(dbMocks.chain.update).not.toHaveBeenCalled();
  });

  it("allows a partial update (tagline only) when membership is active", async () => {
    mockActiveProfileAccess({ tagline: "New tagline" });

    const response = await request(app)
      .put("/api/venue-owner/me")
      .send({ tagline: "New tagline" });

    expect(response.status).toBe(200);
    expect(dbMocks.chain.update).toHaveBeenCalled();
  });

  it("allows clearing optional profile fields by sending null when membership is active", async () => {
    mockActiveProfileAccess({ tagline: null, coverPhotoUrl: null });

    const response = await request(app)
      .put("/api/venue-owner/me")
      .send({ tagline: null, coverPhotoUrl: null });

    expect(response.status).toBe(200);
    expect(dbMocks.chain.set).toHaveBeenCalledWith(
      expect.objectContaining({ tagline: null, coverPhotoUrl: null }),
    );
  });

  it("allows profile updates when the selected business matches the active membership", async () => {
    mockActiveProfileAccess({ businessName: "Selected branch" });

    const response = await request(app)
      .put("/api/venue-owner/me")
      .set("X-Met-Venue-Business-Id", "1")
      .send(validProfilePatch);

    expect(response.status).toBe(200);
    expect(dbMocks.chain.update).toHaveBeenCalled();
  });

  it("blocks profile updates when the selected business differs from the active membership", async () => {
    mockActiveProfileAccess();

    const response = await request(app)
      .put("/api/venue-owner/me")
      .set("X-Met-Venue-Business-Id", "2")
      .send(validProfilePatch);

    expect(response.status).toBe(403);
    expect(dbMocks.chain.update).not.toHaveBeenCalled();
  });

  it("rejects a malformed selected business ID before querying the database", async () => {
    const response = await request(app)
      .put("/api/venue-owner/me")
      .set("X-Met-Venue-Business-Id", "1,2")
      .send(validProfilePatch);

    expect(response.status).toBe(400);
    expect(dbMocks.chain.select).not.toHaveBeenCalled();
  });
});

describe("native venue branches", () => {
  const approvedProfile = {
    ...submittedProfile,
    id: 99,
    ownerUid: "legacy-owner-profile-uid",
    placeId: "approved-place",
    placeName: "First Place",
    businessName: "First Business",
    isApproved: true,
    applicationStatus: "approved",
  };

  it("returns active branches and the caller's separate applications", async () => {
    const pendingApplication = {
      ...submittedProfile,
      id: 100,
      ownerUid: "native:synthetic-id",
      applicationApplicantUid: "venue-owner-uid",
      placeId: "second-place",
      placeName: "Second Place",
      businessName: "Second Business",
      applicationStatus: "under_review",
    };
    dbMocks.chain.orderBy
      .mockResolvedValueOnce([
        {
          membership: { role: "owner" },
          business: { id: 15 },
          profile: approvedProfile,
        },
      ])
      .mockResolvedValueOnce([pendingApplication]);
    dbMocks.chain.limit.mockResolvedValueOnce([]);

    const response = await request(app).get("/api/venue-owner/me/branches");

    expect(response.status).toBe(200);
    expect(response.body.branches).toHaveLength(1);
    expect(response.body.branches[0]).toMatchObject({
      businessId: 15,
      role: "owner",
      profile: { id: 99, applicationStatus: "approved" },
    });
    expect(response.body.applications).toHaveLength(1);
    expect(response.body.applications[0]).toMatchObject({
      id: 100,
      applicationStatus: "under_review",
    });
  });

  it("binds a new branch application to the authenticated UID, not a supplied UID", async () => {
    dbMocks.chain.where.mockResolvedValueOnce([
      { uid: "venue-owner-uid", status: "active", role: "owner", businessId: 15 },
    ]);
    dbMocks.chain.limit
      .mockResolvedValueOnce([
        { id: 15, placeId: "approved-place", isActive: true, venueOwnerProfileId: 99 },
      ])
      .mockResolvedValueOnce([approvedProfile])
      .mockResolvedValueOnce([]);
    dbMocks.chain.values.mockReturnThis();
    dbMocks.chain.returning.mockReset();
    dbMocks.chain.returning.mockResolvedValueOnce([{ id: 120 }]);

    const response = await request(app)
      .post("/api/venue-owner/me/branch-applications")
      .send({
        ...validApplication,
        applicationApplicantUid: "attacker-controlled-uid",
        ownerUid: "attacker-controlled-owner",
      });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ applicationId: 120, status: "submitted" });
    const applicationValues = dbMocks.chain.values.mock.calls[0]?.[0] as
      | Record<string, unknown>
      | undefined;
    expect(applicationValues).toMatchObject({
      applicationApplicantUid: "venue-owner-uid",
      applicationSource: "mobile",
      applicationStatus: "submitted",
      isApproved: false,
    });
    expect(applicationValues?.ownerUid).toMatch(/^native:/);
    expect(applicationValues?.ownerUid).not.toBe("venue-owner-uid");
    const historyValues = dbMocks.chain.values.mock.calls[1]?.[0] as
      | Record<string, unknown>
      | undefined;
    expect(historyValues).toMatchObject({
      actorRole: "applicant",
      actorUid: "venue-owner-uid",
      eventType: "submitted",
    });
  });

  it("requires an existing active venue membership before accepting a branch application", async () => {
    dbMocks.chain.where.mockResolvedValueOnce([]);

    const response = await request(app)
      .post("/api/venue-owner/me/branch-applications")
      .send(validApplication);

    expect(response.status).toBe(403);
    expect(dbMocks.chain.insert).not.toHaveBeenCalled();
  });
});

describe("binary venue event photo uploads", () => {
  beforeEach(() => {
    storageMocks.file.save.mockClear();
    storageMocks.file.makePublic.mockClear();
    storageMocks.file.setMetadata.mockClear();
    storageMocks.bucket.file.mockClear();
  });

  it("stores the file under a stable caller-scoped path for safe retries", async () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x01]);

    const first = await request(app)
      .post("/api/venue-owner/events/upload-image-file")
      .set("Content-Type", "image/jpeg")
      .set("X-Upload-Id", "photo-test_1")
      .send(jpeg);
    const retry = await request(app)
      .post("/api/venue-owner/events/upload-image-file")
      .set("Content-Type", "image/jpeg")
      .set("X-Upload-Id", "photo-test_1")
      .send(jpeg);

    expect(first.status).toBe(200);
    expect(retry.status).toBe(200);
    expect(first.body.url).toContain(
      "/venue-event-images/venue-owner-uid/photo-test_1.jpg",
    );
    expect(retry.body.url).toBe(first.body.url);
    expect(storageMocks.bucket.file).toHaveBeenCalledWith(
      "venue-event-images/venue-owner-uid/photo-test_1.jpg",
    );
    expect(storageMocks.file.save).toHaveBeenCalledTimes(2);
  });

  it("rejects missing upload IDs and image data that does not match its type", async () => {
    const missingId = await request(app)
      .post("/api/venue-owner/events/upload-image-file")
      .set("Content-Type", "image/jpeg")
      .send(Buffer.from([0xff, 0xd8, 0xff, 0x00]));
    const badMagic = await request(app)
      .post("/api/venue-owner/events/upload-image-file")
      .set("Content-Type", "image/jpeg")
      .set("X-Upload-Id", "photo-test_2")
      .send(Buffer.from("not a jpeg"));

    expect(missingId.status).toBe(400);
    expect(badMagic.status).toBe(400);
    expect(storageMocks.file.save).not.toHaveBeenCalled();
  });
});
import { vi, describe, it, expect, beforeAll, beforeEach } from "vitest";

// ---------------------------------------------------------------------------
// Hoisted DB mock — must be defined before vi.mock() factory runs.
// ---------------------------------------------------------------------------

const dbMocks = vi.hoisted(() => {
  const chain = {
    select: vi.fn().mockReturnThis(),
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    limit: vi.fn().mockResolvedValue([]),
    delete: vi.fn().mockReturnThis(),
    insert: vi.fn().mockReturnThis(),
    values: vi.fn().mockReturnThis(),
    onConflictDoNothing: vi.fn().mockResolvedValue(undefined),
    onConflictDoUpdate: vi.fn().mockResolvedValue(undefined),
    update: vi.fn().mockReturnThis(),
    set: vi.fn().mockReturnThis(),
  };
  return { chain };
});

const recalcMock = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
const firestoreMocks = vi.hoisted(() => ({
  add: vi.fn(),
}));

vi.mock("@workspace/db", () => ({
  db: dbMocks.chain,
  userReportsTable: {},
  userStatsTable: {},
  reviewsTable: {},
}));

vi.mock("../lib/reviewRecalc", () => ({
  recalcUserRating: recalcMock,
}));

vi.mock("../lib/firebaseAdmin", () => ({
  adminDb: vi.fn(() => ({
    collection: vi.fn(() => ({
      add: firestoreMocks.add,
    })),
  })),
  adminAuth: vi.fn(),
  adminStorage: vi.fn(),
  adminMessaging: vi.fn(),
  tryInitAdmin: vi.fn(() => null),
}));

vi.mock("../middlewares/requireUid", () => ({
  requireUid: (
    req: { uid?: string; headers: Record<string, string | undefined> },
    _res: unknown,
    next: () => void,
  ) => {
    req.uid = "alice";
    next();
  },
}));

// ---------------------------------------------------------------------------
// App — imported after mocks are registered.
// ---------------------------------------------------------------------------

import request from "supertest";
import app from "../app";

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

beforeAll(() => {
  delete process.env["REDIS_URL"];
  process.env["FIREBASE_SERVICE_ACCOUNT_JSON"] = JSON.stringify({
    project_id: "test",
    client_email: "test@test.com",
    private_key: "fake",
  });
});

beforeEach(() => {
  vi.resetAllMocks();
  firestoreMocks.add.mockResolvedValue({ id: "firestore-doc-id" });

  dbMocks.chain.select.mockReturnThis();
  dbMocks.chain.from.mockReturnThis();
  // Delete queries terminate at .where() and are awaited directly.
  dbMocks.chain.where
    .mockResolvedValue(undefined);
  dbMocks.chain.limit.mockResolvedValue([]);
  dbMocks.chain.delete.mockReturnThis();
  dbMocks.chain.insert.mockReturnThis();
  dbMocks.chain.values.mockReturnThis();
  dbMocks.chain.onConflictDoNothing.mockResolvedValue(undefined);
  dbMocks.chain.onConflictDoUpdate.mockResolvedValue(undefined);
  dbMocks.chain.update.mockReturnThis();
  dbMocks.chain.set.mockReturnThis();

  recalcMock.mockResolvedValue(undefined);
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

const VALID_BODY = {
  encounterId: "enc-123",
  reportedUid: "bob",
  reason: "harassment",
};

describe("POST /api/reports — ghost-rating cleanup", () => {
  it("deletes reviews in both directions when reportedUid is provided", async () => {
    const res = await request(app)
      .post("/api/reports")
      .set("Authorization", "Bearer test-token-alice")
      .send(VALID_BODY);

    expect(res.status).toBe(200);
    expect(dbMocks.chain.delete).toHaveBeenCalled();
  });

  it("recalculates ratings for both reporter and reported user after removing reviews", async () => {
    const res = await request(app)
      .post("/api/reports")
      .set("Authorization", "Bearer test-token-alice")
      .send(VALID_BODY);

    expect(res.status).toBe(200);
    expect(recalcMock).toHaveBeenCalledTimes(2);
    expect(recalcMock).toHaveBeenCalledWith("alice");
    expect(recalcMock).toHaveBeenCalledWith("bob");
  });

  it("does NOT delete reviews or recalculate when reportedUid is absent", async () => {
    const res = await request(app)
      .post("/api/reports")
      .set("Authorization", "Bearer test-token-alice")
      .send({ encounterId: "enc-456", reason: "spam" });

    expect(res.status).toBe(200);
    expect(dbMocks.chain.delete).not.toHaveBeenCalled();
    expect(recalcMock).not.toHaveBeenCalled();
  });

  it("still returns the Firestore id on success", async () => {
    const res = await request(app)
      .post("/api/reports")
      .set("Authorization", "Bearer test-token-alice")
      .send(VALID_BODY);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("id", "firestore-doc-id");
  });

  it("returns 400 for an invalid reason value", async () => {
    const res = await request(app)
      .post("/api/reports")
      .set("Authorization", "Bearer test-token-alice")
      .send({ encounterId: "enc-789", reason: "not-a-real-reason" });

    expect(res.status).toBe(400);
  });

  it("does not lower Trust Score when an open report count reaches three", async () => {
    // This value would have triggered the old threshold-based penalty.
    dbMocks.chain.where
      .mockReset()
      .mockResolvedValueOnce([{ total: 3 }])
      .mockResolvedValue(undefined);

    const res = await request(app)
      .post("/api/reports")
      .set("Authorization", "Bearer test-token-alice")
      .send(VALID_BODY);

    expect(res.status).toBe(200);
    expect(dbMocks.chain.onConflictDoUpdate).not.toHaveBeenCalled();
  });
});

describe("POST /api/app-feedback", () => {
  it("stores feedback in the monitored reports collection", async () => {
    const res = await request(app)
      .post("/api/app-feedback")
      .set("Authorization", "Bearer test-token-alice")
      .send({
        category: "child_safety",
        message: "I need to report a child safety concern.",
      });

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty("id", "firestore-doc-id");
    expect(firestoreMocks.add).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "in_app_feedback",
        reporterUid: "alice",
        category: "child_safety",
        message: "I need to report a child safety concern.",
        status: "open",
      }),
    );
  });

  it("rejects invalid categories and messages that are too short", async () => {
    const invalidCategory = await request(app)
      .post("/api/app-feedback")
      .set("Authorization", "Bearer test-token-alice")
      .send({ category: "other", message: "This message is long enough." });
    const shortMessage = await request(app)
      .post("/api/app-feedback")
      .set("Authorization", "Bearer test-token-alice")
      .send({ category: "general", message: "short" });

    expect(invalidCategory.status).toBe(400);
    expect(shortMessage.status).toBe(400);
    expect(firestoreMocks.add).not.toHaveBeenCalled();
  });
});

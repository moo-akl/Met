import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const chain = {
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    limit: vi.fn().mockResolvedValue([]),
  };
  return {
    chain,
    swipes: new Map<string, { direction: string; id: number }>(),
    matches: new Map<string, { status: string; matchedAt: Date }>(),
    actorUid: "dating-test-uid",
    targetUid: "",
    db: {
      select: vi.fn(() => chain),
      insert: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      execute: vi.fn(),
      transaction: vi.fn(),
    },
  };
});

vi.mock("@workspace/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@workspace/db")>();
  return { ...actual, db: mocks.db };
});

vi.mock("../middlewares/requireUid", () => ({
  requireUid: (
    req: {
      uid?: string;
      headers?: Record<string, string | string[] | undefined>;
      body?: { targetUid?: string };
    },
    _res: unknown,
    next: () => void,
  ) => {
    const requestedUid = req.headers?.["x-met-uid"];
    req.uid = typeof requestedUid === "string" ? requestedUid : "dating-test-uid";
    mocks.actorUid = req.uid;
    mocks.targetUid = req.body?.targetUid ?? "";
    next();
  },
}));

vi.mock("../lib/datingMirror", () => ({
  ensureDatingMatchMirror: vi.fn().mockResolvedValue(undefined),
  removeDatingMatchMirror: vi.fn().mockResolvedValue(undefined),
}));

import { datingMatchesTable, datingSwipesTable } from "@workspace/db";
import request from "supertest";
import app from "../app";

beforeAll(() => {
  delete process.env["REDIS_URL"];
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.chain.from.mockReturnThis();
  mocks.chain.where.mockReturnThis();
  mocks.chain.limit.mockResolvedValue([]);
  mocks.db.select.mockReturnValue(mocks.chain);
  mocks.swipes.clear();
  mocks.matches.clear();
  mocks.actorUid = "dating-test-uid";
  mocks.targetUid = "";
  mocks.db.transaction.mockImplementation(async (callback) => {
    let executeCount = 0;
    let selectCount = 0;
    const tx = {
      execute: vi.fn(async () => {
        executeCount += 1;
        if (executeCount === 1) {
          return {
            rows: [
              { uid: mocks.actorUid, is_active: true },
              { uid: mocks.targetUid, is_active: true },
            ],
          };
        }
        return { rows: [{ compatible: true }] };
      }),
      select: vi.fn(() => {
        selectCount += 1;
        let results: unknown[] = [];
        if (selectCount === 2) {
          const swipe = mocks.swipes.get(`${mocks.actorUid}>${mocks.targetUid}`);
          results = swipe ? [{ direction: swipe.direction }] : [];
        } else if (selectCount === 3) {
          const reverse = mocks.swipes.get(`${mocks.targetUid}>${mocks.actorUid}`);
          results = reverse?.direction === "like" ? [{ id: reverse.id }] : [];
        } else if (selectCount === 4) {
          const uidA = [mocks.actorUid, mocks.targetUid].sort()[0]!;
          const uidB = [mocks.actorUid, mocks.targetUid].sort()[1]!;
          const match = mocks.matches.get(`${uidA}|${uidB}`);
          results = match ? [match] : [];
        }
        const query = {
          from: vi.fn().mockReturnThis(),
          where: vi.fn().mockReturnThis(),
          limit: vi.fn().mockResolvedValue(results),
        };
        return query;
      }),
      insert: vi.fn((table: unknown) => ({
        values: (value: Record<string, unknown>) => ({
          onConflictDoNothing: vi.fn(async () => {
            if (table === datingSwipesTable) {
              const key = `${value.actorUid}>${value.targetUid}`;
              if (!mocks.swipes.has(key)) {
                mocks.swipes.set(key, {
                  direction: String(value.direction),
                  id: mocks.swipes.size + 1,
                });
              }
            }
            if (table === datingMatchesTable) {
              const uidA = String(value.uidA);
              const uidB = String(value.uidB);
              const key = `${uidA}|${uidB}`;
              if (!mocks.matches.has(key)) {
                mocks.matches.set(key, {
                  status: "active",
                  matchedAt: new Date("2026-12-21T00:00:00.000Z"),
                });
              }
            }
          }),
        }),
      })),
    };
    return callback(tx);
  });
});

describe("Dating API safety checks", () => {
  it("returns a private empty profile state before opt-in", async () => {
    const response = await request(app).get("/api/dating/profile");

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      hasProfile: false,
      isActive: false,
      birthDate: null,
      age: null,
      interestedIn: [],
    });
  });

  it("rejects a profile younger than 18 before writing anything", async () => {
    const response = await request(app).put("/api/dating/profile").send({
      birthDate: "2010-01-01",
      gender: "woman",
      interestedIn: ["man"],
      minAge: 18,
      maxAge: 35,
      maxDistanceKm: 25,
      confirmAdult: true,
    });

    expect(response.status).toBe(403);
    expect(mocks.db.insert).not.toHaveBeenCalled();
  });

  it("rejects invalid coordinates before storing location", async () => {
    const response = await request(app)
      .get("/api/dating/candidates")
      .query({ lat: "91", lng: "0" });

    expect(response.status).toBe(400);
    expect(mocks.db.insert).not.toHaveBeenCalled();
  });

  it("does not allow swiping on the signed-in user's own profile", async () => {
    const response = await request(app)
      .post("/api/dating/swipes")
      .send({ targetUid: "dating-test-uid", direction: "like" });

    expect(response.status).toBe(400);
    expect(mocks.db.transaction).not.toHaveBeenCalled();
  });

  it("keeps a one-sided like private until the other user likes back", async () => {
    const firstLike = await request(app)
      .post("/api/dating/swipes")
      .set("x-met-uid", "dating-user-a")
      .send({ targetUid: "dating-user-b", direction: "like" });

    expect(firstLike.status).toBe(200);
    expect(firstLike.body).toEqual({ peerUid: "dating-user-b", matched: false });
    expect(mocks.matches.size).toBe(0);

    const reciprocalLike = await request(app)
      .post("/api/dating/swipes")
      .set("x-met-uid", "dating-user-b")
      .send({ targetUid: "dating-user-a", direction: "like" });

    expect(reciprocalLike.status).toBe(200);
    expect(reciprocalLike.body).toEqual({ peerUid: "dating-user-a", matched: true });
    expect(mocks.matches.size).toBe(1);
  });

  it("keeps reciprocal match creation idempotent", async () => {
    mocks.swipes.set("dating-user-a>dating-user-b", { direction: "like", id: 1 });
    mocks.swipes.set("dating-user-b>dating-user-a", { direction: "like", id: 2 });
    mocks.matches.set("dating-user-a|dating-user-b", {
      status: "active",
      matchedAt: new Date("2026-12-21T00:00:00.000Z"),
    });

    const response = await request(app)
      .post("/api/dating/swipes")
      .set("x-met-uid", "dating-user-b")
      .send({ targetUid: "dating-user-a", direction: "like" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ peerUid: "dating-user-a", matched: true });
    expect(mocks.matches.size).toBe(1);
  });

  it("does not allow blocking or reporting the signed-in user", async () => {
    const [blockResponse, reportResponse] = await Promise.all([
      request(app)
        .post("/api/dating/blocks")
        .send({ targetUid: "dating-test-uid" }),
      request(app)
        .post("/api/dating/reports")
        .send({ targetUid: "dating-test-uid", reason: "other" }),
    ]);

    expect(blockResponse.status).toBe(400);
    expect(reportResponse.status).toBe(400);
  });
});

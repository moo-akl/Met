import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  actorUid: "",
  profileUids: new Set<string>(["dating-user-a", "dating-user-b"]),
  swipe: null as null | {
    id: number;
    actorUid: string;
    targetUid: string;
    direction: string;
    createdAt: Date;
  },
  updatedTable: null as unknown,
  membershipTier: "free" as "free" | "plus" | "pro",
  rewindsUsed: 0,
  entitlementEvent: null as null | Record<string, unknown>,
  db: {
    select: vi.fn(),
    transaction: vi.fn(),
  },
}));

vi.mock("@workspace/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@workspace/db")>();
  return { ...actual, db: mocks.db };
});

vi.mock("../middlewares/requireUid", () => ({
  requireUid: (
    req: {
      uid?: string;
      headers?: Record<string, string | string[] | undefined>;
    },
    _res: unknown,
    next: () => void,
  ) => {
    const uid = req.headers?.["x-met-uid"];
    req.uid = typeof uid === "string" ? uid : "dating-user-a";
    mocks.actorUid = req.uid;
    next();
  },
}));

vi.mock("../middlewares/rateLimit", () => ({
  createIpRateLimiter:
    () => (_req: unknown, _res: unknown, next: () => void) => next(),
  createUserRateLimiter:
    () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));

vi.mock("../lib/datingMirror", () => ({
  ensureDatingMatchMirror: vi.fn().mockResolvedValue(undefined),
  removeDatingMatchMirror: vi.fn().mockResolvedValue(undefined),
}));

import { datingSwipesTable } from "@workspace/db";
import request from "supertest";
import app from "../app";

beforeAll(() => {
  delete process.env["REDIS_URL"];
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.actorUid = "";
  mocks.profileUids = new Set(["dating-user-a", "dating-user-b"]);
  mocks.swipe = null;
  mocks.updatedTable = null;
  mocks.membershipTier = "free";
  mocks.rewindsUsed = 0;
  mocks.entitlementEvent = null;
  const subscriptionQuery = {
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    limit: vi.fn().mockImplementation(async () =>
      mocks.membershipTier === "free"
        ? []
        : [{
            tier: mocks.membershipTier,
            status: "active",
            expiryDate: new Date(Date.now() + 30 * 24 * 60 * 60_000),
          }],
    ),
  };
  mocks.db.select.mockReturnValue(subscriptionQuery);
  mocks.db.transaction.mockImplementation(async (callback) => {
    let executeCount = 0;
    const tx = {
      execute: vi.fn(async () => {
        executeCount += 1;
        if (executeCount === 1) {
          return {
            rows: mocks.profileUids.has(mocks.actorUid)
              ? [{ uid: mocks.actorUid }]
              : [],
          };
        }
        if (executeCount === 3 && mocks.membershipTier !== "free") {
          return { rows: [{ used: mocks.rewindsUsed }] };
        }
        const swipe = mocks.swipe;
        return {
          rows:
            swipe?.actorUid === mocks.actorUid && swipe.direction === "pass"
              ? [{
                  id: swipe.id,
                  target_uid: swipe.targetUid,
                  direction: swipe.direction,
                  created_at: swipe.createdAt,
                }]
              : [],
        };
      }),
      update: vi.fn((table: unknown) => {
        mocks.updatedTable = table;
        return {
          set: vi.fn((values: { direction: string }) => ({
            where: vi.fn(() => ({
              returning: vi.fn(async () => {
                const swipe = mocks.swipe;
                if (
                  !swipe ||
                  swipe.actorUid !== mocks.actorUid ||
                  swipe.direction !== "pass" ||
                  values.direction !== "undone"
                ) {
                  return [];
                }
                swipe.direction = "undone";
                return [{ id: swipe.id }];
              }),
            })),
          })),
        };
      }),
      insert: vi.fn((_table: unknown) => ({
        values: vi.fn(async (value: Record<string, unknown>) => {
          mocks.entitlementEvent = value;
        }),
      })),
    };
    return callback(tx as never);
  });
});

describe("POST /api/dating/swipes/undo", () => {
  it("undoes the caller's latest pass within ten minutes", async () => {
    mocks.swipe = {
      id: 14,
      actorUid: "dating-user-a",
      targetUid: "dating-user-b",
      direction: "pass",
      createdAt: new Date(),
    };

    const response = await request(app)
      .post("/api/dating/swipes/undo")
      .set("x-met-uid", "dating-user-a")
      .send({ targetUid: "dating-user-b" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ peerUid: "dating-user-b" });
    expect(mocks.swipe.direction).toBe("undone");
    expect(mocks.updatedTable).toBe(datingSwipesTable);
  });

  it("rejects an expired pass without changing it", async () => {
    mocks.swipe = {
      id: 15,
      actorUid: "dating-user-a",
      targetUid: "dating-user-b",
      direction: "pass",
      createdAt: new Date(Date.now() - 10 * 60_000 - 1),
    };

    const response = await request(app)
      .post("/api/dating/swipes/undo")
      .set("x-met-uid", "dating-user-a")
      .send({ targetUid: "dating-user-b" });

    expect(response.status).toBe(409);
    expect(mocks.swipe.direction).toBe("pass");
    expect(mocks.updatedTable).toBeNull();
  });

  it("rejects a second undo and does not fall back to an older pass", async () => {
    mocks.swipe = {
      id: 16,
      actorUid: "dating-user-a",
      targetUid: "dating-user-b",
      direction: "pass",
      createdAt: new Date(),
    };

    const undo = () =>
      request(app)
        .post("/api/dating/swipes/undo")
        .set("x-met-uid", "dating-user-a")
        .send({ targetUid: "dating-user-b" });
    expect((await undo()).status).toBe(200);
    expect((await undo()).status).toBe(409);
    expect(mocks.swipe.direction).toBe("undone");
  });

  it("does not allow another user to undo someone else's pass", async () => {
    mocks.swipe = {
      id: 17,
      actorUid: "dating-user-a",
      targetUid: "dating-user-b",
      direction: "pass",
      createdAt: new Date(),
    };

    const response = await request(app)
      .post("/api/dating/swipes/undo")
      .set("x-met-uid", "dating-user-b")
      .send({ targetUid: "dating-user-a" });

    expect(response.status).toBe(409);
    expect(mocks.swipe.direction).toBe("pass");
  });

  it("does not undo a latest like or expose an older pass", async () => {
    mocks.swipe = {
      id: 18,
      actorUid: "dating-user-a",
      targetUid: "dating-user-b",
      direction: "like",
      createdAt: new Date(),
    };

    const response = await request(app)
      .post("/api/dating/swipes/undo")
      .set("x-met-uid", "dating-user-a")
      .send({ targetUid: "dating-user-b" });

    expect(response.status).toBe(409);
    expect(mocks.swipe.direction).toBe("like");
    expect(mocks.updatedTable).toBeNull();
  });

  it.each(["plus", "pro"] as const)(
    "allows %s to rewind a pass older than ten minutes and records one use",
    async (tier) => {
      mocks.membershipTier = tier;
      mocks.swipe = {
        id: 19,
        actorUid: "dating-user-a",
        targetUid: "dating-user-b",
        direction: "pass",
        createdAt: new Date(Date.now() - 2 * 60 * 60_000),
      };

      const response = await request(app)
        .post("/api/dating/swipes/undo")
        .set("x-met-uid", "dating-user-a")
        .send({ targetUid: "dating-user-b" });

      expect(response.status).toBe(200);
      expect(mocks.swipe.direction).toBe("undone");
      expect(mocks.entitlementEvent).toMatchObject({
        userUid: "dating-user-a",
        targetUid: "dating-user-b",
        eventType: "pass_rewind",
      });
    },
  );

  it("stops paid users after five rolling-day pass rewinds", async () => {
    mocks.membershipTier = "plus";
    mocks.rewindsUsed = 5;
    mocks.swipe = {
      id: 20,
      actorUid: "dating-user-a",
      targetUid: "dating-user-b",
      direction: "pass",
      createdAt: new Date(Date.now() - 2 * 60 * 60_000),
    };

    const response = await request(app)
      .post("/api/dating/swipes/undo")
      .set("x-met-uid", "dating-user-a")
      .send({ targetUid: "dating-user-b" });

    expect(response.status).toBe(429);
    expect(response.body.code).toBe("DATING_DAILY_REWIND_LIMIT");
    expect(mocks.swipe.direction).toBe("pass");
    expect(mocks.updatedTable).toBeNull();
  });
});

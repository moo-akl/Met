import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";

const mocks = vi.hoisted(() => {
  const chain = {
    from: vi.fn(),
    where: vi.fn().mockReturnThis(),
    limit: vi.fn().mockResolvedValue([]),
    orderBy: vi.fn(),
    then: vi.fn(),
  };
  return {
    chain,
    selectedTable: null as unknown,
    subscriptionRows: [] as Array<{
      tier: string;
      status: string;
      expiryDate: Date;
    }>,
    likeCount: 0,
    countStoredLikes: false,
    rowLockTail: Promise.resolve(),
    transactionQueries: [] as unknown[],
    swipes: new Map<
      string,
      { direction: string; id: number; createdAt?: Date }
    >(),
    matches: new Map<
      string,
      { status: string; matchedAt: Date; endedAt?: Date | null }
    >(),
    matchProfiles: [] as Array<{
      uid: string;
      pushToken: string | null;
    notificationPrefs: {
      notifyChat?: boolean;
      notifyDatingActivity?: boolean;
    } | null;
    }>,
    sendPushWithStatus: vi.fn(),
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

vi.mock("../lib/push", () => ({
  sendPushWithStatus: mocks.sendPushWithStatus,
}));

import {
  datingMatchesTable,
  datingProfilePhotosTable,
  datingGovernmentIdVerificationRequestsTable,
  datingProfilesTable,
  datingSwipesTable,
  subscriptionsTable,
} from "@workspace/db";
import request from "supertest";
import app from "../app";
import {
  ensureDatingMatchMirror,
  removeDatingMatchMirror,
} from "../lib/datingMirror";
import { logger } from "../lib/logger";
import { DATING_DAILY_WINDOW_MS } from "../lib/datingEntitlements";

beforeAll(() => {
  delete process.env["REDIS_URL"];
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.selectedTable = null;
  mocks.subscriptionRows = [];
  mocks.likeCount = 0;
  mocks.countStoredLikes = false;
  mocks.rowLockTail = Promise.resolve();
  mocks.transactionQueries = [];
  mocks.chain.from.mockImplementation((table: unknown) => {
    mocks.selectedTable = table;
    return mocks.chain;
  });
  mocks.chain.where.mockReturnThis();
  mocks.chain.orderBy.mockResolvedValue([]);
  mocks.chain.limit.mockImplementation(async () =>
    mocks.selectedTable === subscriptionsTable
      ? mocks.subscriptionRows
      : mocks.matchProfiles,
  );
  mocks.chain.then.mockImplementation((resolve, reject) => {
    const rows =
      mocks.selectedTable === datingProfilePhotosTable ||
      mocks.selectedTable === datingProfilesTable ||
      mocks.selectedTable === datingGovernmentIdVerificationRequestsTable
        ? []
        : mocks.matchProfiles;
    return Promise.resolve(rows).then(resolve, reject);
  });
  mocks.db.select.mockReturnValue(mocks.chain);
  mocks.db.execute.mockResolvedValue({ rows: [] });
  mocks.swipes.clear();
  mocks.matches.clear();
  mocks.matchProfiles = [];
  mocks.sendPushWithStatus.mockResolvedValue({ sent: true });
  mocks.actorUid = "dating-test-uid";
  mocks.targetUid = "";
  mocks.db.transaction.mockImplementation(async (callback) => {
    let executeCount = 0;
    let selectCount = 0;
    let transactionActorUid = "";
    let transactionTargetUid = "";
    let releaseProfileLock = () => {};
    const tx = {
      execute: vi.fn(async (statement: unknown) => {
        mocks.transactionQueries.push(statement);
        executeCount += 1;
        if (executeCount === 1) {
          const query = getSqlQuery(statement);
          transactionActorUid = String(query.params[0]);
          transactionTargetUid = String(query.params[1]);
          if (/FOR UPDATE/i.test(query.sql)) {
            releaseProfileLock = await acquireProfileLock();
          }
          return {
            rows: [
              { uid: transactionActorUid, is_active: true },
              { uid: transactionTargetUid, is_active: true },
            ],
          };
        }
        if (executeCount === 3) {
          if (!mocks.countStoredLikes) {
            return { rows: [{ used: mocks.likeCount }] };
          }
          const query = getSqlQuery(statement);
          const actorUid = String(query.params[0]);
          const windowStart = new Date(query.params[1] as Date);
          const includesBoundary = /created_at\s*>=/i.test(query.sql);
          const used = [...mocks.swipes.entries()].filter(([key, swipe]) => {
            if (!key.startsWith(`${actorUid}>`) || swipe.direction !== "like") {
              return false;
            }
            const createdAt = swipe.createdAt;
            if (!createdAt) return false;
            return includesBoundary
              ? createdAt.getTime() >= windowStart.getTime()
              : createdAt.getTime() > windowStart.getTime();
          }).length;
          return { rows: [{ used }] };
        }
        return { rows: [{ compatible: true }] };
      }),
      select: vi.fn(() => {
        selectCount += 1;
        let results: unknown[] = [];
        if (selectCount === 2) {
          const swipe = mocks.swipes.get(
            `${transactionActorUid}>${transactionTargetUid}`,
          );
          results = swipe
            ? [{ direction: swipe.direction, createdAt: swipe.createdAt }]
            : [];
        } else if (selectCount === 3) {
          const reverse = mocks.swipes.get(
            `${transactionTargetUid}>${transactionActorUid}`,
          );
          results =
            reverse?.direction === "like"
              ? [{ id: reverse.id, createdAt: new Date("2026-12-21T00:00:00.000Z") }]
              : [];
        } else if (selectCount === 4 || selectCount === 5) {
          const uidA = [transactionActorUid, transactionTargetUid].sort()[0]!;
          const uidB = [transactionActorUid, transactionTargetUid].sort()[1]!;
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
      update: vi.fn(() => ({
        set: vi.fn(() => ({
          where: vi.fn().mockResolvedValue(undefined),
        })),
      })),
      insert: vi.fn((table: unknown) => ({
        values: (value: Record<string, unknown>) => {
          const writeMatch = (allowReactivate: boolean) => {
            let createdMatch = false;
            if (table === datingSwipesTable) {
              const key = `${value.actorUid}>${value.targetUid}`;
              if (!mocks.swipes.has(key)) {
                mocks.swipes.set(key, {
                  direction: String(value.direction),
                  id: mocks.swipes.size + 1,
                  createdAt: new Date(),
                });
              }
            }
            if (table === datingMatchesTable) {
              const uidA = String(value.uidA);
              const uidB = String(value.uidB);
              const key = `${uidA}|${uidB}`;
              const existing = mocks.matches.get(key);
              if (!existing || (allowReactivate && existing.status === "ended")) {
                mocks.matches.set(key, {
                  status: "active",
                  matchedAt: new Date("2026-12-21T00:00:00.000Z"),
                  endedAt: null,
                });
                createdMatch = true;
              }
            }
            return {
              returning: vi.fn(async () =>
                createdMatch ? [{ uidA: value.uidA }] : [],
              ),
            };
          };
          return {
            onConflictDoNothing: () => writeMatch(false),
            onConflictDoUpdate: () => ({
              setWhere: () => ({
                returning: vi.fn(async () => {
                  const result = writeMatch(true);
                  return result.returning();
                }),
              }),
              returning: vi.fn(async () => {
                const result = writeMatch(true);
                return result.returning();
              }),
            }),
          };
        },
      })),
    };
    try {
      return await callback(tx);
    } finally {
      releaseProfileLock();
    }
  });
});

function configureDatingDiscoveryDb(options: {
  presence?: {
    lat: number;
    lng: number;
    updatedAt: Date;
    expiresAt: Date;
  };
  candidateRows?: Array<Record<string, unknown>>;
  notificationProfiles?: Array<{
    uid: string;
    pushToken: string | null;
    notificationPrefs: { notifyDatingActivity?: boolean } | null;
    preferredLocale?: string | null;
  }>;
}) {
  const selectedRows = [
    [{ uid: "dating-location-test", isActive: true }],
    options.presence ? [options.presence] : [],
    [],
    [],
    [],
    [],
    options.notificationProfiles ?? [],
  ];
  mocks.db.select.mockImplementation(
    () => {
      const rows = selectedRows.shift() ?? [];
      return {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue(rows),
        orderBy: vi.fn().mockResolvedValue(rows),
        then: vi.fn((resolve, reject) =>
          Promise.resolve(rows).then(resolve, reject),
        ),
      } as never;
    },
  );
  mocks.db.delete.mockReturnValue({
    where: vi.fn().mockResolvedValue(undefined),
  } as never);
  mocks.db.insert.mockImplementation(
    () => ({
      values: vi.fn(() => ({
        onConflictDoUpdate: vi.fn().mockResolvedValue(undefined),
      })),
    }) as never,
  );
  mocks.db.execute.mockResolvedValue({
    rows: options.candidateRows ?? [],
  } as never);
}

function getSqlText(statement: unknown): string {
  return getSqlQuery(statement).sql;
}

function getSqlQuery(statement: unknown) {
  return new PgDialect().sqlToQuery(statement as never);
}

async function acquireProfileLock(): Promise<() => void> {
  const previous = mocks.rowLockTail;
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  mocks.rowLockTail = previous.then(() => held);
  await previous;
  return release;
}

function configureStoredLikeStatsMock() {
  mocks.countStoredLikes = true;
  mocks.db.execute.mockImplementation(async (statement: unknown) => {
    const query = getSqlQuery(statement);
    if (!/AS likes_used/i.test(query.sql)) return { rows: [] };
    const uid = String(query.params[0]);
    const windowStart = new Date(query.params[1] as Date);
    const likeWindowSql = query.sql.split("AS likes_used")[0] ?? query.sql;
    const includesBoundary = /created_at\s*>=/i.test(likeWindowSql);
    const activeLikes = [...mocks.swipes.entries()]
      .filter(([key, swipe]) => {
        if (!key.startsWith(`${uid}>`) || swipe.direction !== "like") {
          return false;
        }
        const createdAt = swipe.createdAt;
        if (!createdAt) return false;
        return includesBoundary
          ? createdAt.getTime() >= windowStart.getTime()
          : createdAt.getTime() > windowStart.getTime();
      })
      .map(([, swipe]) => swipe.createdAt!)
      .sort((left, right) => left.getTime() - right.getTime());
    return {
      rows: [
        {
          likes_used: activeLikes.length,
          first_like_at: activeLikes[0] ?? null,
          rewinds_used: 0,
          spotlight_expires_at: null,
          last_spotlight_at: null,
        },
      ],
    };
  });
}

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
      maxDistanceKm: 50,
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

  it("saves a Dating-only bio without writing the general profile", async () => {
    let insertedTable: unknown;
    let insertedValues: Record<string, unknown> | undefined;
    const existingProfile = {
      isActive: true,
      bio: "My existing Dating bio",
      birthDate: "1995-01-01",
    };
    const profile = {
      uid: "dating-test-uid",
      birthDate: "1995-01-01",
      gender: "woman",
      interestedIn: ["man"],
      minAge: 18,
      maxAge: 35,
      maxDistanceKm: 25,
      bio: "Coffee, live music, and long walks.",
      prompts: [],
      isActive: true,
    };
    mocks.chain.limit.mockImplementation(async () =>
      mocks.selectedTable === datingProfilesTable ? [existingProfile] : [],
    );
    mocks.db.insert.mockImplementation(
      (table: unknown) => {
        insertedTable = table;
        return {
          values: (value: Record<string, unknown>) => {
            insertedValues = value;
            return {
              onConflictDoUpdate: () => ({
                returning: vi.fn().mockResolvedValue([profile]),
              }),
            };
          },
        } as never;
      },
    );

    const response = await request(app).put("/api/dating/profile").send({
      birthDate: "1995-01-01",
      gender: "woman",
      interestedIn: ["man"],
      minAge: 18,
      maxAge: 35,
      maxDistanceKm: 25,
      bio: "Coffee, live music, and long walks.",
      confirmAdult: true,
    });

    expect(response.status).toBe(200);
    expect(response.body.bio).toBe("Coffee, live music, and long walks.");
    expect(insertedTable).toBe(datingProfilesTable);
    expect(insertedValues).toEqual(
      expect.objectContaining({
        bio: "Coffee, live music, and long walks.",
      }),
    );
    expect(mocks.db.update).not.toHaveBeenCalled();
  });

  it("preserves the Dating bio when older clients omit the optional field", async () => {
    const existingProfile = {
      isActive: true,
      bio: "Saved intro",
      birthDate: "1995-01-01",
    };
    const savedProfile = {
      uid: "dating-test-uid",
      birthDate: "1995-01-01",
      gender: "woman",
      interestedIn: ["man"],
      minAge: 18,
      maxAge: 35,
      maxDistanceKm: 25,
      bio: "Saved intro",
      prompts: [],
      isActive: true,
    };
    mocks.chain.limit.mockImplementation(async () =>
      mocks.selectedTable === datingProfilesTable ? [existingProfile] : [],
    );
    let savedValues: Record<string, unknown> | undefined;
    mocks.db.insert.mockImplementation(
      () => ({
        values: (value: Record<string, unknown>) => {
          savedValues = value;
          return {
            onConflictDoUpdate: () => ({
              returning: vi.fn().mockResolvedValue([savedProfile]),
            }),
          };
        },
      }) as never,
    );

    const response = await request(app).put("/api/dating/profile").send({
      birthDate: "1995-01-01",
      gender: "woman",
      interestedIn: ["man"],
      minAge: 18,
      maxAge: 35,
      maxDistanceKm: 25,
      confirmAdult: true,
    });

    expect(response.status).toBe(200);
    expect(savedValues?.bio).toBe("Saved intro");
    expect(response.body.bio).toBe("Saved intro");
  });

  it("rejects invalid coordinates before storing location", async () => {
    const response = await request(app)
      .get("/api/dating/candidates")
      .query({ lat: "91", lng: "0" });

    expect(response.status).toBe(400);
    expect(mocks.db.insert).not.toHaveBeenCalled();
  });

  it("limits repeated Dating discovery queries by authenticated user", async () => {
    const originalLogLevel = logger.level;
    logger.level = "silent";
    try {
      const headersFor = (index: number) => ({
        "x-met-uid": "dating-location-rate-test",
        "x-forwarded-for": `198.51.100.${index + 1}`,
      });
      let allowedResponse;
      for (let index = 0; index < 120; index += 1) {
        allowedResponse = await request(app)
          .get("/api/dating/candidates")
          .set(headersFor(index))
          .query({ lat: "invalid", lng: "0" });
      }
      expect(allowedResponse?.status).toBe(400);

      const limitedResponse = await request(app)
        .get("/api/dating/candidates")
        .set(headersFor(120))
        .query({ lat: "invalid", lng: "0" });
      expect(limitedResponse.status).toBe(429);
      expect(limitedResponse.headers["retry-after"]).toBeDefined();
    } finally {
      logger.level = originalLogLevel;
    }
  });

  it("stores only coarse coordinates and marks distances over 100 km", async () => {
    configureDatingDiscoveryDb({
      candidateRows: [
        {
          uid: "dating-candidate",
          display_name: "Candidate",
          photo_url: null,
          bio: null,
          interests: [],
          age: 31,
          distance_m: 150_000,
          is_spotlight: false,
        },
      ],
    });
    const insertedValues = vi.fn();
    mocks.db.insert.mockImplementation(
      () => ({
        values: (value: Record<string, unknown>) => {
          insertedValues(value);
          return {
            onConflictDoUpdate: vi.fn().mockResolvedValue(undefined),
          };
        },
      }) as never,
    );

    const response = await request(app)
      .get("/api/dating/candidates")
      .set("x-met-uid", "dating-location-test")
      .query({ lat: "13.756331", lng: "100.501762" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual([
      expect.objectContaining({
        uid: "dating-candidate",
        approximateDistanceKm: 100,
        distanceOver100Km: true,
      }),
    ]);
    expect(response.body[0]).not.toHaveProperty("lat");
    expect(response.body[0]).not.toHaveProperty("lng");
    expect(insertedValues).toHaveBeenCalledWith(
      expect.objectContaining({
        uid: "dating-location-test",
        lat: 13.76,
        lng: 100.5,
      }),
    );
    expect(JSON.stringify(insertedValues.mock.calls)).not.toContain("13.756331");
    expect(JSON.stringify(insertedValues.mock.calls)).not.toContain("100.501762");
    const discoveryQuery = mocks.db.execute.mock.calls
      .map(([statement]) => getSqlText(statement))
      .find((statement) => statement.includes("WITH me AS"));
    expect(discoveryQuery).toBeDefined();
    expect(discoveryQuery).toContain("max_distance_km");
    expect(discoveryQuery).toMatch(/<=\s*me\.max_distance_km\s*\*\s*1000/);
    expect(discoveryQuery).toMatch(
      /ORDER BY is_spotlight DESC, distance_m ASC/,
    );
  });

  it("does not distance-filter Likes You or Recent Passes", async () => {
    mocks.subscriptionRows = [
      {
        tier: "pro",
        status: "active",
        expiryDate: new Date(Date.now() + 30 * 24 * 60 * 60_000),
      },
    ];
    mocks.chain.limit.mockImplementation(async () =>
      mocks.selectedTable === subscriptionsTable
        ? mocks.subscriptionRows
        : mocks.selectedTable === datingProfilesTable
          ? [{ isActive: true }]
          : [],
    );

    const likes = await request(app)
      .get("/api/dating/likes")
      .set("x-met-uid", "dating-test-uid");
    const recentPasses = await request(app)
      .get("/api/dating/recent-passes")
      .set("x-met-uid", "dating-test-uid");

    expect(likes.status).toBe(200);
    expect(recentPasses.status).toBe(200);
    const relatedQueries = mocks.db.execute.mock.calls
      .map(([statement]) => getSqlText(statement))
      .filter((statement) => statement.includes("incoming AS") || statement.includes("recent AS"));
    expect(relatedQueries).toHaveLength(2);
    for (const query of relatedQueries) {
      expect(query).not.toContain("max_distance_km");
      expect(query).not.toMatch(/distance_m\s*<=/);
    }
  });

  it("sends a nearby alert to eligible candidates and respects Dating notification preferences", async () => {
    const candidateRows = [
      {
        uid: "dating-candidate",
        display_name: "Candidate",
        photo_url: null,
        bio: null,
        interests: [],
        age: 31,
        distance_m: 1_500,
        is_spotlight: false,
      },
    ];
    const notificationProfiles = [
      {
        uid: "dating-candidate",
        pushToken: "dating-nearby-token",
        notificationPrefs: null,
        preferredLocale: "en",
      },
    ];
    const configureDiscovery = (
      notificationPrefs: { notifyDatingActivity?: boolean } | null,
    ) => {
      configureDatingDiscoveryDb({
        candidateRows,
        notificationProfiles: notificationProfiles.map((profile) => ({
          ...profile,
          notificationPrefs,
        })),
      });
      mocks.db.insert.mockImplementation(
        () =>
          ({
            values: vi.fn(() => ({
              onConflictDoUpdate: vi.fn(() => ({
                returning: vi.fn().mockResolvedValue([{ uidA: "dating-candidate" }]),
              })),
            })),
          }) as never,
      );
    };

    configureDiscovery(null);
    const allowedResponse = await request(app)
      .get("/api/dating/candidates")
      .set("x-met-uid", "dating-location-test")
      .query({ lat: "13.756331", lng: "100.501762" });

    expect(allowedResponse.status).toBe(200);
    expect(allowedResponse.body).toEqual(
      expect.arrayContaining([expect.objectContaining({ uid: "dating-candidate" })]),
    );
    await vi.waitFor(() => {
      expect(mocks.sendPushWithStatus).toHaveBeenCalledWith(
        "dating-nearby-token",
        expect.objectContaining({
          data: { type: "dating_nearby" },
        }),
      );
    });

    vi.clearAllMocks();
    mocks.sendPushWithStatus.mockResolvedValue({ sent: true });
    configureDiscovery({ notifyDatingActivity: false });
    const optedOutResponse = await request(app)
      .get("/api/dating/candidates")
      .set("x-met-uid", "dating-location-test")
      .query({ lat: "13.756331", lng: "100.501762" });

    expect(optedOutResponse.status).toBe(200);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mocks.sendPushWithStatus).not.toHaveBeenCalled();
  });

  it("rejects rapid jumps between distant location cells without updating presence", async () => {
    const now = new Date();
    configureDatingDiscoveryDb({
      presence: {
        lat: 13.75,
        lng: 100.5,
        updatedAt: new Date(now.getTime() - 60_000),
        expiresAt: new Date(now.getTime() + 10 * 60_000),
      },
    });

    const response = await request(app)
      .get("/api/dating/candidates")
      .set("x-met-uid", "dating-location-test")
      .query({ lat: "40.71", lng: "-74" });

    expect(response.status).toBe(400);
    expect(response.body.message).toContain("changed too quickly");
    expect(mocks.db.insert).not.toHaveBeenCalled();
    expect(mocks.db.execute).not.toHaveBeenCalled();
  });

  it("does not allow swiping on the signed-in user's own profile", async () => {
    const response = await request(app)
      .post("/api/dating/swipes")
      .send({ targetUid: "dating-test-uid", direction: "like" });

    expect(response.status).toBe(400);
    expect(mocks.db.transaction).not.toHaveBeenCalled();
  });

  it("enforces the Free 15-like rolling limit without counting passes", async () => {
    mocks.likeCount = 15;

    const response = await request(app)
      .post("/api/dating/swipes")
      .set("x-met-uid", "dating-user-a")
      .send({ targetUid: "dating-user-b", direction: "like" });

    expect(response.status).toBe(429);
    expect(response.body).toMatchObject({
      code: "DATING_DAILY_LIKE_LIMIT",
      limit: 15,
    });
    expect(mocks.swipes.size).toBe(0);
  });

  it("uses the profile's next reset timestamp as the exact Free-like boundary", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const firstLikeAt = new Date("2026-12-21T12:00:00.000Z");
    const resetAt = new Date(firstLikeAt.getTime() + DATING_DAILY_WINDOW_MS);
    vi.setSystemTime(new Date(resetAt.getTime() - 1));
    const actorUid = "dating-reset-user";
    configureStoredLikeStatsMock();

    for (let index = 0; index < 15; index += 1) {
      const createdAt = new Date(firstLikeAt.getTime() + index * 60_000);
      mocks.swipes.set(`${actorUid}>old-target-${index}`, {
        direction: "like",
        id: index + 1,
        createdAt,
      });
    }

    try {
      const profile = await request(app)
        .get("/api/dating/profile")
        .set("x-met-uid", actorUid);
      expect(profile.status).toBe(200);
      expect(profile.body).toMatchObject({
        likesUsed: 15,
        likesRemaining: 0,
        likesResetAt: resetAt.toISOString(),
      });

      const beforeReset = await request(app)
        .post("/api/dating/swipes")
        .set("x-met-uid", actorUid)
        .send({ targetUid: "new-target-before-reset", direction: "like" });
      expect(beforeReset.status).toBe(429);

      vi.setSystemTime(resetAt);
      const profileAtReset = await request(app)
        .get("/api/dating/profile")
        .set("x-met-uid", actorUid);
      expect(profileAtReset.status).toBe(200);
      expect(profileAtReset.body).toMatchObject({
        likesUsed: 14,
        likesRemaining: 1,
        likesResetAt: new Date(
          firstLikeAt.getTime() + 60_000 + DATING_DAILY_WINDOW_MS,
        ).toISOString(),
      });

      const atReset = await request(app)
        .post("/api/dating/swipes")
        .set("x-met-uid", actorUid)
        .send({ targetUid: "new-target-at-reset", direction: "like" });
      expect(atReset.status).toBe(200);
      expect(mocks.swipes.get(`${actorUid}>new-target-at-reset`)?.direction).toBe(
        "like",
      );

      const repeatedBoundaryLike = await request(app)
        .post("/api/dating/swipes")
        .set("x-met-uid", actorUid)
        .send({ targetUid: "old-target-0", direction: "like" });
      expect(repeatedBoundaryLike.status).toBe(429);
      expect(mocks.swipes.get(`${actorUid}>old-target-0`)?.createdAt).toEqual(
        firstLikeAt,
      );

      const swipeLimitSql = mocks.transactionQueries
        .map(getSqlText)
        .find((query) => /AS used/i.test(query));
      expect(swipeLimitSql).toMatch(/created_at\s*>\s*\$\d+/i);
    } finally {
      vi.useRealTimers();
    }
  });

  it("serializes concurrent Free likes so the 15-like limit cannot be exceeded", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const now = new Date("2026-12-22T12:00:00.000Z");
    vi.setSystemTime(now);
    const actorUid = "dating-concurrent-user";
    mocks.countStoredLikes = true;
    for (let index = 0; index < 14; index += 1) {
      mocks.swipes.set(`${actorUid}>existing-target-${index}`, {
        direction: "like",
        id: index + 1,
        createdAt: new Date(now.getTime() - (index + 1) * 60_000),
      });
    }

    try {
      const [first, second] = await Promise.all([
        request(app)
          .post("/api/dating/swipes")
          .set("x-met-uid", actorUid)
          .send({ targetUid: "concurrent-target-a", direction: "like" }),
        request(app)
          .post("/api/dating/swipes")
          .set("x-met-uid", actorUid)
          .send({ targetUid: "concurrent-target-b", direction: "like" }),
      ]);

      expect([first.status, second.status].sort()).toEqual([200, 429]);
      const activeLikes = [...mocks.swipes.entries()].filter(
        ([key, swipe]) =>
          key.startsWith(`${actorUid}>`) && swipe.direction === "like",
      );
      expect(activeLikes).toHaveLength(15);
      expect(
        mocks.transactionQueries.some((statement) =>
          /FOR UPDATE/i.test(getSqlText(statement)),
        ),
      ).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("allows likes regardless of the legacy mutual-distance setting", async () => {
    const response = await request(app)
      .post("/api/dating/swipes")
      .set("x-met-uid", "dating-user-a")
      .send({ targetUid: "dating-user-b", direction: "like" });

    expect(response.status).toBe(200);
    expect(mocks.swipes.get("dating-user-a>dating-user-b")?.direction).toBe("like");
    const compatibilityQuery = getSqlText(mocks.transactionQueries[1]);
    expect(compatibilityQuery).not.toMatch(/max_distance_km|LEAST\(/);
  });

  it.each(["plus", "pro"] as const)(
    "does not apply the Free like limit to active %s members",
    async (tier) => {
      mocks.likeCount = 15;
      mocks.subscriptionRows = [
        {
          tier,
          status: "active",
          expiryDate: new Date(Date.now() + 30 * 24 * 60 * 60_000),
        },
      ];

      const response = await request(app)
        .post("/api/dating/swipes")
        .set("x-met-uid", "dating-user-a")
        .send({ targetUid: "dating-user-b", direction: "like" });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ peerUid: "dating-user-b", matched: false });
      expect(mocks.swipes.get("dating-user-a>dating-user-b")?.direction).toBe("like");
    },
  );

  it("applies the Free limit to recent likes after a paid plan expires", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const now = new Date("2026-12-22T12:00:00.000Z");
    vi.setSystemTime(now);
    const actorUid = "dating-expired-plan-user";
    const oldestLikeAt = new Date(now.getTime() - 2 * 60 * 60_000);
    configureStoredLikeStatsMock();

    for (let index = 0; index < 16; index += 1) {
      mocks.swipes.set(`${actorUid}>paid-plan-target-${index}`, {
        direction: "like",
        id: index + 1,
        createdAt: new Date(oldestLikeAt.getTime() + index * 60_000),
      });
    }

    try {
      mocks.subscriptionRows = [
        {
          tier: "plus",
          status: "active",
          expiryDate: new Date(now.getTime() + 30 * DATING_DAILY_WINDOW_MS),
        },
      ];
      const paidProfile = await request(app)
        .get("/api/dating/profile")
        .set("x-met-uid", actorUid);
      expect(paidProfile.status).toBe(200);
      expect(paidProfile.body).toMatchObject({
        tier: "plus",
        likesUsed: 16,
        likesLimit: null,
        likesRemaining: null,
      });

      mocks.subscriptionRows = [
        {
          tier: "plus",
          status: "active",
          expiryDate: new Date(now.getTime() - 1),
        },
      ];
      const freeProfile = await request(app)
        .get("/api/dating/profile")
        .set("x-met-uid", actorUid);
      expect(freeProfile.status).toBe(200);
      expect(freeProfile.body).toMatchObject({
        tier: "free",
        likesUsed: 16,
        likesLimit: 15,
        likesRemaining: 0,
        likesResetAt: new Date(
          oldestLikeAt.getTime() + DATING_DAILY_WINDOW_MS,
        ).toISOString(),
      });

      const like = await request(app)
        .post("/api/dating/swipes")
        .set("x-met-uid", actorUid)
        .send({ targetUid: "after-expiry-target", direction: "like" });
      expect(like.status).toBe(429);
      expect(like.body.code).toBe("DATING_DAILY_LIKE_LIMIT");
      expect(mocks.swipes.has(`${actorUid}>after-expiry-target`)).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("requires an active Dating profile for Likes You and Pro for Spotlight", async () => {
    mocks.subscriptionRows = [
      {
        tier: "plus",
        status: "active",
        expiryDate: new Date(Date.now() + 30 * 24 * 60 * 60_000),
      },
    ];

    const likes = await request(app)
      .get("/api/dating/likes")
      .set("x-met-uid", "dating-user-a");
    const spotlight = await request(app)
      .post("/api/dating/spotlight")
      .set("x-met-uid", "dating-user-a");

    expect(likes.status).toBe(403);
    expect(likes.body.code).toBe("DATING_PROFILE_INACTIVE");
    expect(spotlight.status).toBe(403);
    expect(spotlight.body.code).toBe("DATING_PRO_REQUIRED");
  });

  it("keeps a one-sided like private until the other user likes back", async () => {
    mocks.matchProfiles = [
      { uid: "dating-user-b", pushToken: "token-b", notificationPrefs: null },
    ];
    const firstLike = await request(app)
      .post("/api/dating/swipes")
      .set("x-met-uid", "dating-user-a")
      .send({ targetUid: "dating-user-b", direction: "like" });

    expect(firstLike.status).toBe(200);
    expect(firstLike.body).toEqual({ peerUid: "dating-user-b", matched: false });
    expect(mocks.matches.size).toBe(0);
    expect(mocks.sendPushWithStatus).toHaveBeenCalledTimes(1);
    expect(mocks.sendPushWithStatus).toHaveBeenCalledWith(
      "token-b",
      expect.objectContaining({
        data: { type: "dating_like" },
      }),
    );

    mocks.sendPushWithStatus.mockClear();
    mocks.matchProfiles = [
      { uid: "dating-user-a", pushToken: "token-a", notificationPrefs: null },
      { uid: "dating-user-b", pushToken: "token-b", notificationPrefs: null },
    ];
    const deliveryOrder: string[] = [];
    vi.mocked(ensureDatingMatchMirror).mockImplementation(async () => {
      deliveryOrder.push("mirror");
    });
    mocks.sendPushWithStatus.mockImplementation(async () => {
      deliveryOrder.push("push");
      return { sent: true };
    });

    const reciprocalLike = await request(app)
      .post("/api/dating/swipes")
      .set("x-met-uid", "dating-user-b")
      .send({ targetUid: "dating-user-a", direction: "like" });

    expect(reciprocalLike.status).toBe(200);
    expect(reciprocalLike.body).toEqual({ peerUid: "dating-user-a", matched: true });
    expect(mocks.matches.size).toBe(1);
    expect(mocks.sendPushWithStatus).toHaveBeenCalledTimes(2);
    expect(mocks.sendPushWithStatus).toHaveBeenCalledWith(
      "token-a",
      expect.objectContaining({
        title: "It's a match!",
        body: expect.stringContaining("End meeting"),
        data: { type: "dating_match", chatPeerUid: "dating-user-b" },
      }),
    );
    expect(mocks.sendPushWithStatus).toHaveBeenCalledWith(
      "token-b",
      expect.objectContaining({
        title: "It's a match!",
        body: expect.stringContaining("End meeting"),
        data: { type: "dating_match", chatPeerUid: "dating-user-a" },
      }),
    );
    expect(deliveryOrder).toEqual(["mirror", "push", "push"]);
    vi.mocked(ensureDatingMatchMirror).mockResolvedValue(undefined);
  });

  it("does not send match alerts until the Dating chat mirror is ready", async () => {
    mocks.swipes.set("dating-user-a>dating-user-b", { direction: "like", id: 1 });
    mocks.swipes.set("dating-user-b>dating-user-a", { direction: "like", id: 2 });
    mocks.matchProfiles = [
      { uid: "dating-user-a", pushToken: "token-a", notificationPrefs: null },
      { uid: "dating-user-b", pushToken: "token-b", notificationPrefs: null },
    ];
    vi.mocked(ensureDatingMatchMirror).mockRejectedValue(
      new Error("Firestore unavailable"),
    );

    const response = await request(app)
      .post("/api/dating/swipes")
      .set("x-met-uid", "dating-user-b")
      .send({ targetUid: "dating-user-a", direction: "like" });

    expect(response.status).toBe(503);
    expect(mocks.sendPushWithStatus).not.toHaveBeenCalled();
    vi.mocked(ensureDatingMatchMirror).mockResolvedValue(undefined);
  });

  it("does not send Dating match alerts when Dating activity is disabled", async () => {
    mocks.swipes.set("dating-user-a>dating-user-b", {
      direction: "like",
      id: 1,
    });
    mocks.swipes.set("dating-user-b>dating-user-a", {
      direction: "like",
      id: 2,
    });
    mocks.matchProfiles = [
      {
        uid: "dating-user-a",
        pushToken: "token-a",
        notificationPrefs: { notifyDatingActivity: false },
      },
      {
        uid: "dating-user-b",
        pushToken: "token-b",
        notificationPrefs: { notifyDatingActivity: false },
      },
    ];

    const response = await request(app)
      .post("/api/dating/swipes")
      .set("x-met-uid", "dating-user-b")
      .send({ targetUid: "dating-user-a", direction: "like" });

    expect(response.status).toBe(200);
    expect(response.body.matched).toBe(true);
    expect(mocks.sendPushWithStatus).not.toHaveBeenCalled();
  });

  it("keeps reciprocal match creation idempotent", async () => {
    mocks.swipes.set("dating-user-a>dating-user-b", { direction: "like", id: 1 });
    mocks.swipes.set("dating-user-b>dating-user-a", { direction: "like", id: 2 });
    mocks.matches.set("dating-user-a|dating-user-b", {
      status: "active",
      matchedAt: new Date("2026-12-21T00:00:00.000Z"),
    });
    mocks.matchProfiles = [
      { uid: "dating-user-a", pushToken: "token-a", notificationPrefs: null },
      { uid: "dating-user-b", pushToken: "token-b", notificationPrefs: null },
    ];

    const response = await request(app)
      .post("/api/dating/swipes")
      .set("x-met-uid", "dating-user-b")
      .send({ targetUid: "dating-user-a", direction: "like" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ peerUid: "dating-user-a", matched: true });
    expect(mocks.matches.size).toBe(1);
    expect(ensureDatingMatchMirror).toHaveBeenCalled();
    expect(mocks.sendPushWithStatus).not.toHaveBeenCalled();
  });

  it("respects Dating and chat notification preferences and keeps the swipe successful on push failure", async () => {
    mocks.swipes.set("dating-user-a>dating-user-b", { direction: "like", id: 1 });
    mocks.swipes.set("dating-user-b>dating-user-a", { direction: "like", id: 2 });
    mocks.matchProfiles = [
      {
        uid: "dating-user-a",
        pushToken: "token-a",
        notificationPrefs: { notifyChat: false },
      },
      {
        uid: "dating-user-b",
        pushToken: "token-b",
        notificationPrefs: { notifyChat: true },
      },
    ];
    mocks.sendPushWithStatus.mockResolvedValue({
      sent: false,
      reason: "provider_error",
    });

    const response = await request(app)
      .post("/api/dating/swipes")
      .set("x-met-uid", "dating-user-b")
      .send({ targetUid: "dating-user-a", direction: "like" });

    expect(response.status).toBe(200);
    expect(response.body.matched).toBe(true);
    expect(mocks.sendPushWithStatus).toHaveBeenCalledTimes(1);
    expect(mocks.sendPushWithStatus).toHaveBeenCalledWith(
      "token-b",
      expect.any(Object),
    );
  });

  it("ends an existing Dating match without creating a block", async () => {
    mocks.chain.limit.mockResolvedValue([{ status: "active" }]);
    const updateWhere = vi.fn().mockResolvedValue(undefined);
    const updateSet = vi.fn(() => ({ where: updateWhere }));
    mocks.db.update.mockReturnValue({ set: updateSet } as never);

    const response = await request(app)
      .delete("/api/dating/matches/dating-peer-uid");

    expect(response.status).toBe(204);
    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({ status: "ended", endedAt: expect.any(Date) }),
    );
    expect(removeDatingMatchMirror).toHaveBeenCalledWith(
      "dating-peer-uid",
      "dating-test-uid",
    );
    expect(mocks.db.insert).not.toHaveBeenCalled();
  });

  it("retries Dating mirror cleanup for an already-ended match", async () => {
    mocks.chain.limit.mockResolvedValue([{ status: "ended" }]);
    const response = await request(app)
      .delete("/api/dating/matches/dating-peer-uid");

    expect(response.status).toBe(204);
    expect(mocks.db.update).not.toHaveBeenCalled();
    expect(removeDatingMatchMirror).toHaveBeenCalledWith(
      "dating-peer-uid",
      "dating-test-uid",
    );
  });

  it("treats a missing match as a no-op and rejects self-unmatching", async () => {
    const missing = await request(app)
      .delete("/api/dating/matches/dating-peer-uid");
    const self = await request(app)
      .delete("/api/dating/matches/dating-test-uid");

    expect(missing.status).toBe(204);
    expect(self.status).toBe(400);
    expect(removeDatingMatchMirror).not.toHaveBeenCalled();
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

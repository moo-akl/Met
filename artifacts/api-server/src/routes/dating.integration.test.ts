/**
 * Real-PostgreSQL integration test for simultaneous reciprocal Dating likes.
 * The suite is skipped when DATABASE_URL is unavailable.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { and, eq, inArray, or } from "drizzle-orm";
import {
  db,
  datingBlocksTable,
  datingMatchesTable,
  datingPresenceTable,
  datingProfilesTable,
  datingSwipesTable,
  encountersTable,
  profilesTable,
} from "@workspace/db";

const firestoreState = vi.hoisted(() => {
  const documents = new Map<string, Record<string, unknown>>();
  const collectionNames: string[] = [];
  let batchCommitCount = 0;
  let chatDocumentCreateCount = 0;

  const documentRef = (path: string) => ({
    path,
    collection(name: string) {
      return {
        doc(id: string) {
          return documentRef(`${path}/${name}/${id}`);
        },
      };
    },
    async get() {
      return { exists: documents.has(path) };
    },
  });

  const firestore = {
    collection(name: string) {
      collectionNames.push(name);
      return {
        doc(id: string) {
          return documentRef(`${name}/${id}`);
        },
      };
    },
    batch() {
      const operations: Array<
        | { type: "set"; path: string; value: Record<string, unknown>; merge: boolean }
        | { type: "delete"; path: string }
      > = [];

      return {
        set(
          ref: { path: string },
          value: Record<string, unknown>,
          options?: { merge?: boolean },
        ) {
          operations.push({
            type: "set",
            path: ref.path,
            value,
            merge: options?.merge === true,
          });
        },
        delete(ref: { path: string }) {
          operations.push({ type: "delete", path: ref.path });
        },
        async commit() {
          batchCommitCount += 1;
          for (const operation of operations) {
            if (operation.type === "delete") {
              documents.delete(operation.path);
              continue;
            }
            if (operation.path.startsWith("chats/") && !documents.has(operation.path)) {
              chatDocumentCreateCount += 1;
            }
            const existing = documents.get(operation.path);
            documents.set(
              operation.path,
              operation.merge && existing
                ? { ...existing, ...operation.value }
                : operation.value,
            );
          }
        },
      };
    },
  };

  return {
    firestore,
    documents,
    collectionNames,
    get batchCommitCount() {
      return batchCommitCount;
    },
    get chatDocumentCreateCount() {
      return chatDocumentCreateCount;
    },
    reset() {
      documents.clear();
      collectionNames.length = 0;
      batchCommitCount = 0;
      chatDocumentCreateCount = 0;
    },
  };
});

vi.mock("../middlewares/requireUid", () => ({
  requireUid: (
    req: { uid?: string; header: (name: string) => string | undefined },
    res: { status: (code: number) => { json: (body: unknown) => void } },
    next: () => void,
  ) => {
    const uid = req.header("x-test-uid");
    if (!uid) {
      res.status(401).json({ message: "Sign in." });
      return;
    }
    req.uid = uid;
    next();
  },
}));

vi.mock("../middlewares/rateLimit", () => ({
  createIpRateLimiter:
    () => (_req: unknown, _res: unknown, next: () => void) => next(),
  createUserRateLimiter:
    () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));

vi.mock("../lib/firebaseAdmin", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/firebaseAdmin")>();
  return { ...actual, adminDb: () => firestoreState.firestore };
});

const hasDatabase = Boolean(process.env["DATABASE_URL"]);
const prefix = `dating-race-${process.pid}-${Date.now()}`;
const uidA = `${prefix}-a`;
const uidB = `${prefix}-b`;
const uids = [uidA, uidB];
const chatId = [...uids].sort().join("_");

async function cleanup() {
  await db
    .delete(datingBlocksTable)
    .where(or(eq(datingBlocksTable.blockerUid, uidA), eq(datingBlocksTable.blockerUid, uidB)));
  await db
    .delete(datingMatchesTable)
    .where(or(eq(datingMatchesTable.uidA, uidA), eq(datingMatchesTable.uidB, uidA)));
  await db
    .delete(datingSwipesTable)
    .where(or(inArray(datingSwipesTable.actorUid, uids), inArray(datingSwipesTable.targetUid, uids)));
  await db.delete(datingPresenceTable).where(inArray(datingPresenceTable.uid, uids));
  await db.delete(datingProfilesTable).where(inArray(datingProfilesTable.uid, uids));
  await db.delete(encountersTable).where(
    or(
      inArray(encountersTable.observerUid, uids),
      inArray(encountersTable.observedUid, uids),
    ),
  );
  await db.delete(profilesTable).where(inArray(profilesTable.uid, uids));
  firestoreState.documents.delete(`chats/${chatId}`);
  firestoreState.documents.delete(`users/${uidA}/dating_matches/${uidB}`);
  firestoreState.documents.delete(`users/${uidB}/dating_matches/${uidA}`);
}

describe.skipIf(!hasDatabase)("Dating simultaneous likes (real database)", async () => {
  const { default: app } = await import("../app");
  const api = () => request(app);

  beforeAll(async () => {
    await cleanup();
    await db.insert(profilesTable).values([
      { uid: uidA, displayName: "Dating race A", photoUrl: "https://example.com/a.jpg" },
      { uid: uidB, displayName: "Dating race B", photoUrl: "https://example.com/b.jpg" },
    ]);
    const commonPreferences = {
      birthDate: "1995-01-01",
      minAge: 18,
      maxAge: 99,
      maxDistanceKm: 50,
      isActive: true,
    };
    await db.insert(datingProfilesTable).values([
      {
        ...commonPreferences,
        uid: uidA,
        gender: "woman",
        interestedIn: ["man"],
      },
      {
        ...commonPreferences,
        uid: uidB,
        gender: "man",
        interestedIn: ["woman"],
      },
    ]);
    const expiresAt = new Date(Date.now() + 20 * 60_000);
    await db.insert(datingPresenceTable).values([
      { uid: uidA, lat: 13.75, lng: 100.50, expiresAt },
      { uid: uidB, lat: 13.75, lng: 100.50, expiresAt },
    ]);
  });

  afterAll(cleanup);

  it("creates one match and two Dating chat mirrors, but no encounter, for simultaneous likes", async () => {
    firestoreState.reset();

    const [responseA, responseB] = await Promise.all([
      api()
        .post("/api/dating/swipes")
        .set("x-test-uid", uidA)
        .send({ targetUid: uidB, direction: "like" }),
      api()
        .post("/api/dating/swipes")
        .set("x-test-uid", uidB)
        .send({ targetUid: uidA, direction: "like" }),
    ]);

    expect([responseA.status, responseB.status]).toEqual([200, 200]);
    expect([responseA.body.matched, responseB.body.matched].sort()).toEqual([false, true]);

    const [uidAFirst, uidBFirst] = [...uids].sort();
    const matchRows = await db
      .select()
      .from(datingMatchesTable)
      .where(
        and(
          eq(datingMatchesTable.uidA, uidAFirst!),
          eq(datingMatchesTable.uidB, uidBFirst!),
          eq(datingMatchesTable.status, "active"),
        ),
      );
    expect(matchRows).toHaveLength(1);

    expect(firestoreState.documents.has(`users/${uidA}/dating_matches/${uidB}`)).toBe(true);
    expect(firestoreState.documents.has(`users/${uidB}/dating_matches/${uidA}`)).toBe(true);
    expect(firestoreState.documents.get(`users/${uidA}/dating_matches/${uidB}`))
      .toMatchObject({ peerUid: uidB, relationshipType: "dating" });
    expect(firestoreState.documents.get(`users/${uidB}/dating_matches/${uidA}`))
      .toMatchObject({ peerUid: uidA, relationshipType: "dating" });
    expect(firestoreState.documents.has(`chats/${chatId}`)).toBe(true);
    expect(firestoreState.chatDocumentCreateCount).toBe(1);

    const [matchesA, matchesB] = await Promise.all([
      api().get("/api/dating/matches").set("x-test-uid", uidA),
      api().get("/api/dating/matches").set("x-test-uid", uidB),
    ]);
    expect(matchesA.status).toBe(200);
    expect(matchesA.body).toMatchObject([{ uid: uidB, displayName: "Dating race B" }]);
    expect(matchesB.status).toBe(200);
    expect(matchesB.body).toMatchObject([{ uid: uidA, displayName: "Dating race A" }]);

    const encounterRows = await db
      .select()
      .from(encountersTable)
      .where(
        or(
          inArray(encountersTable.observerUid, uids),
          inArray(encountersTable.observedUid, uids),
        ),
      );
    expect(encounterRows).toHaveLength(0);
    expect(firestoreState.documents.has(`chats/${chatId}`)).toBe(true);
    expect(firestoreState.chatDocumentCreateCount).toBe(1);
    expect(firestoreState.collectionNames).not.toContain("encounters");
  });
});

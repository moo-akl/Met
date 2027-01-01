/**
 * Real-PostgreSQL integration coverage for Dating matches, blocks, and reports.
 * The suite is skipped when DATABASE_URL is unavailable.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import {
  db,
  datingBlocksTable,
  datingEntitlementEventsTable,
  datingGovernmentIdVerificationRequestsTable,
  datingMatchesTable,
  datingNearbyNoticesTable,
  datingPhotoVerificationRequestsTable,
  datingPresenceTable,
  datingProfilePhotosTable,
  datingProfilesTable,
  datingSwipesTable,
  encountersTable,
  profilesTable,
  reviewsTable,
  subscriptionsTable,
  userReportsTable,
  userStatsTable,
} from "@workspace/db";
import {
  DATING_SPOTLIGHT_COOLDOWN_MS,
  DATING_SPOTLIGHT_DURATION_MS,
} from "../lib/datingEntitlements";
import { recalcUserRating } from "../lib/reviewRecalc";
import { invalidateStaleDatingPhotoApprovals } from "../lib/datingPhotoVerification";

const firestoreState = vi.hoisted(() => {
  const documents = new Map<string, Record<string, unknown>>();
  const storageFiles = new Map<string, { data: Buffer; options: unknown }>();
  const publicStorageFiles = new Set<string>();
  const collectionNames: string[] = [];
  let batchCommitCount = 0;
  let chatDocumentCreateCount = 0;
  let reportDocumentCreateCount = 0;
  const sendPushWithStatus = vi.fn().mockResolvedValue({ sent: true });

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
        async add(value: Record<string, unknown>) {
          reportDocumentCreateCount += 1;
          const id = `report-${reportDocumentCreateCount}`;
          const path = `${name}/${id}`;
          documents.set(path, value);
          return {
            id,
            async delete() {
              documents.delete(path);
            },
          };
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

  const storage = {
    bucket() {
      return {
        name: "dating-test-bucket",
        file(path: string) {
          return {
            async save(data: Buffer, options: unknown) {
              storageFiles.set(path, { data: Buffer.from(data), options });
            },
            async delete() {
              if (!storageFiles.has(path)) {
                throw Object.assign(new Error("Not found"), { code: 404 });
              }
              storageFiles.delete(path);
              publicStorageFiles.delete(path);
            },
            async exists() {
              return [storageFiles.has(path)];
            },
            async makePublic() {
              publicStorageFiles.add(path);
            },
            async setMetadata(options: unknown) {
              storageFiles.set(path, {
                data: storageFiles.get(path)?.data ?? Buffer.alloc(0),
                options,
              });
            },
            async getSignedUrl() {
              return [`https://signed.test/${encodeURIComponent(path)}`];
            },
          };
        },
      };
    },
  };

  return {
    firestore,
    storage,
    storageFiles,
    publicStorageFiles,
    documents,
    collectionNames,
    get batchCommitCount() {
      return batchCommitCount;
    },
    get chatDocumentCreateCount() {
      return chatDocumentCreateCount;
    },
    get reportDocumentCreateCount() {
      return reportDocumentCreateCount;
    },
    sendPushWithStatus,
    reset() {
      documents.clear();
      storageFiles.clear();
      publicStorageFiles.clear();
      collectionNames.length = 0;
      batchCommitCount = 0;
      chatDocumentCreateCount = 0;
      reportDocumentCreateCount = 0;
      sendPushWithStatus.mockClear();
      sendPushWithStatus.mockResolvedValue({ sent: true });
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
  return {
    ...actual,
    adminDb: () => firestoreState.firestore,
    adminStorage: () => firestoreState.storage,
  };
});

vi.mock("../lib/push", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/push")>();
  return { ...actual, sendPushWithStatus: firestoreState.sendPushWithStatus };
});

const hasDatabase = Boolean(process.env["DATABASE_URL"]);
const prefix = `dating-race-${process.pid}-${Date.now()}`;
const uidA = `${prefix}-a`;
const uidB = `${prefix}-b`;
const uids = [uidA, uidB];
const chatId = [...uids].sort().join("_");
const blockUidA = `${prefix}-block-a`;
const blockUidB = `${prefix}-block-b`;
const blockUids = [blockUidA, blockUidB];
const blockChatId = [...blockUids].sort().join("_");
const likesSelfUid = `${prefix}-likes-self`;
const likesPlusSelfUid = `${prefix}-likes-plus-self`;
const likesFreeSelfUid = `${prefix}-likes-free-self`;
const likesInactiveSelfUid = `${prefix}-likes-inactive-self`;
const likesEligibleUid = `${prefix}-likes-eligible`;
const likesBlockedUid = `${prefix}-likes-blocked`;
const likesMatchedUid = `${prefix}-likes-matched`;
const likesIncompatibleUid = `${prefix}-likes-incompatible`;
const likesInactiveLikerUid = `${prefix}-likes-inactive-liker`;
const likesDistantUid = `${prefix}-likes-distant`;
const likesReportedBySelfUid = `${prefix}-likes-reported-by-self`;
const likesReportingSelfUid = `${prefix}-likes-reporting-self`;
const spotlightViewerUid = `${prefix}-spotlight-viewer`;
const spotlightCandidateUid = `${prefix}-spotlight-candidate`;
const regularCandidateUid = `${prefix}-regular-candidate`;
const verificationUid = `${prefix}-verification-user`;
const distanceViewerUid = `${prefix}-distance-viewer`;
const distanceNearUid = `${prefix}-distance-near`;
const distanceFarUid = `${prefix}-distance-far`;
const distanceUids = [distanceViewerUid, distanceNearUid, distanceFarUid];
const entitlementUids = [
  likesSelfUid,
  likesPlusSelfUid,
  likesFreeSelfUid,
  likesInactiveSelfUid,
  likesEligibleUid,
  likesBlockedUid,
  likesMatchedUid,
  likesIncompatibleUid,
  likesInactiveLikerUid,
  likesDistantUid,
  likesReportedBySelfUid,
  likesReportingSelfUid,
  spotlightViewerUid,
  spotlightCandidateUid,
  regularCandidateUid,
  verificationUid,
];
const allUids = [...uids, ...blockUids, ...entitlementUids, ...distanceUids];

async function cleanup() {
  await db
    .delete(datingGovernmentIdVerificationRequestsTable)
    .where(inArray(datingGovernmentIdVerificationRequestsTable.uid, allUids));
  await db
    .delete(datingPhotoVerificationRequestsTable)
    .where(inArray(datingPhotoVerificationRequestsTable.uid, allUids));
  await db
    .delete(datingEntitlementEventsTable)
    .where(inArray(datingEntitlementEventsTable.userUid, allUids));
  await db
    .delete(subscriptionsTable)
    .where(
      or(
        inArray(subscriptionsTable.userUid, allUids),
        inArray(subscriptionsTable.accountId, allUids),
      ),
    );
  await db
    .delete(datingBlocksTable)
    .where(
      or(
        inArray(datingBlocksTable.blockerUid, allUids),
        inArray(datingBlocksTable.blockedUid, allUids),
      ),
    );
  await db
    .delete(userReportsTable)
    .where(
      or(
        inArray(userReportsTable.reporterUid, allUids),
        inArray(userReportsTable.reportedUid, allUids),
      ),
    );
  await db.delete(userStatsTable).where(inArray(userStatsTable.userUid, allUids));
  await db
    .delete(datingNearbyNoticesTable)
    .where(
      or(
        inArray(datingNearbyNoticesTable.uidA, allUids),
        inArray(datingNearbyNoticesTable.uidB, allUids),
      ),
    );
  await db
    .delete(datingProfilePhotosTable)
    .where(inArray(datingProfilePhotosTable.uid, allUids));
  await db
    .delete(datingMatchesTable)
    .where(
      or(
        inArray(datingMatchesTable.uidA, allUids),
        inArray(datingMatchesTable.uidB, allUids),
      ),
    );
  await db
    .delete(datingSwipesTable)
    .where(
      or(
        inArray(datingSwipesTable.actorUid, allUids),
        inArray(datingSwipesTable.targetUid, allUids),
      ),
    );
  await db.delete(datingPresenceTable).where(inArray(datingPresenceTable.uid, allUids));
  await db.delete(datingProfilesTable).where(inArray(datingProfilesTable.uid, allUids));
  await db.delete(encountersTable).where(
    or(
      inArray(encountersTable.observerUid, allUids),
      inArray(encountersTable.observedUid, allUids),
    ),
  );
  await db.delete(profilesTable).where(inArray(profilesTable.uid, allUids));
  firestoreState.documents.delete(`chats/${chatId}`);
  firestoreState.documents.delete(`chats/${blockChatId}`);
  firestoreState.documents.delete(`users/${uidA}/dating_matches/${uidB}`);
  firestoreState.documents.delete(`users/${uidB}/dating_matches/${uidA}`);
  firestoreState.documents.delete(`users/${blockUidA}/dating_matches/${blockUidB}`);
  firestoreState.documents.delete(`users/${blockUidB}/dating_matches/${blockUidA}`);
  firestoreState.storageFiles.clear();
  firestoreState.publicStorageFiles.clear();
  for (const path of firestoreState.documents.keys()) {
    if (path.startsWith("reports/report-")) firestoreState.documents.delete(path);
  }
}

describe.skipIf(!hasDatabase)("Dating API flows (real database)", async () => {
  const { default: app } = await import("../app");
  const api = () => request(app);
  const { createDatingPhotoVerificationAdminRouter } =
    await import("./datingPhotoVerificationAdmin");
  const { createDatingGovernmentIdVerificationAdminRouter } =
    await import("./datingGovernmentIdVerificationAdmin");
  const adminApp = express();
  adminApp.use(express.json());
  adminApp.use(
    "/api/admin/venue-owner/dating-photo-verifications",
    createDatingPhotoVerificationAdminRouter(
      (_req, _res, next) => next(),
      () => "admin:test-reviewer",
    ),
  );
  adminApp.use(
    "/api/admin/venue-owner/dating-government-id-verifications",
    createDatingGovernmentIdVerificationAdminRouter(
      (_req, _res, next) => next(),
      () => "admin:test-reviewer",
    ),
  );
  const adminApi = () => request(adminApp);

  beforeAll(async () => {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS dating_government_id_verification_requests (
        id serial PRIMARY KEY,
        uid text NOT NULL,
        status text NOT NULL DEFAULT 'pending',
        evidence_object_path text,
        profile_fingerprint text NOT NULL,
        decision_note text,
        decided_by text,
        submitted_at timestamptz NOT NULL DEFAULT now(),
        decided_at timestamptz,
        evidence_deleted_at timestamptz
      )
    `);
    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS dating_gov_id_uid_submitted_idx
      ON dating_government_id_verification_requests (uid, submitted_at)
    `);
    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS dating_gov_id_status_submitted_idx
      ON dating_government_id_verification_requests (status, submitted_at)
    `);
    await db.execute(sql`
      CREATE UNIQUE INDEX IF NOT EXISTS dating_gov_id_one_pending_per_user
      ON dating_government_id_verification_requests (uid)
      WHERE status = 'pending'
    `);
    await cleanup();
    await db.insert(profilesTable).values([
      {
        uid: uidA,
        displayName: "Dating race A",
        photoUrl: "https://example.com/a.jpg",
        pushToken: "dating-race-token-a",
      },
      {
        uid: uidB,
        displayName: "Dating race B",
        photoUrl: "https://example.com/b.jpg",
        bio: "Bio from the main profile",
        interests: ["Coffee", "Music"],
        pushToken: "dating-race-token-b",
      },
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
        bio: "Legacy Dating-only bio",
      },
      {
        ...commonPreferences,
        uid: verificationUid,
        gender: "woman",
        interestedIn: ["man"],
      },
    ]);
    const expiresAt = new Date(Date.now() + 20 * 60_000);
    await db.insert(datingPresenceTable).values([
      { uid: uidA, lat: 13.75, lng: 100.50, expiresAt },
      { uid: uidB, lat: 13.75, lng: 100.50, expiresAt },
    ]);
    await db.insert(profilesTable).values(
      entitlementUids.map((uid) => ({
        uid,
        displayName: `Dating fixture ${uid.slice(prefix.length + 1)}`,
        photoUrl: `https://example.com/${uid}.jpg`,
        ...(uid === verificationUid
          ? {
              pushToken: "dating-photo-verification-token",
              preferredLocale: "th-TH",
              notificationPrefs: { notifyDatingActivity: true },
            }
          : {}),
      })),
    );
    const entitlementProfiles = [
      {
        uid: likesSelfUid,
        gender: "woman",
        interestedIn: ["man"],
        maxDistanceKm: 20,
      },
      {
        uid: likesPlusSelfUid,
        gender: "woman",
        interestedIn: ["man"],
      },
      {
        uid: likesFreeSelfUid,
        gender: "woman",
        interestedIn: ["man"],
      },
      {
        uid: likesInactiveSelfUid,
        gender: "woman",
        interestedIn: ["man"],
        isActive: false,
      },
      { uid: likesEligibleUid, gender: "man", interestedIn: ["woman"] },
      { uid: likesBlockedUid, gender: "man", interestedIn: ["woman"] },
      { uid: likesMatchedUid, gender: "man", interestedIn: ["woman"] },
      {
        uid: likesIncompatibleUid,
        gender: "woman",
        interestedIn: ["woman"],
      },
      {
        uid: likesInactiveLikerUid,
        gender: "man",
        interestedIn: ["woman"],
        isActive: false,
      },
      { uid: likesDistantUid, gender: "man", interestedIn: ["woman"] },
      {
        uid: likesReportedBySelfUid,
        gender: "man",
        interestedIn: ["woman"],
      },
      {
        uid: likesReportingSelfUid,
        gender: "man",
        interestedIn: ["woman"],
      },
      {
        uid: spotlightViewerUid,
        gender: "another",
        interestedIn: ["another"],
      },
      {
        uid: spotlightCandidateUid,
        gender: "another",
        interestedIn: ["another"],
      },
      {
        uid: regularCandidateUid,
        gender: "another",
        interestedIn: ["another"],
      },
    ];
    await db.insert(datingProfilesTable).values(
      entitlementProfiles.map((profile) => ({
        ...commonPreferences,
        ...profile,
      })),
    );
    const entitlementPresenceExpiresAt = new Date(Date.now() + 20 * 60_000);
    await db.insert(datingPresenceTable).values([
      {
        uid: likesSelfUid,
        lat: 13.75,
        lng: 100.5,
        expiresAt: entitlementPresenceExpiresAt,
      },
      {
        uid: likesPlusSelfUid,
        lat: 13.75,
        lng: 100.5,
        expiresAt: entitlementPresenceExpiresAt,
      },
      {
        uid: likesFreeSelfUid,
        lat: 13.75,
        lng: 100.5,
        expiresAt: entitlementPresenceExpiresAt,
      },
      {
        uid: likesInactiveSelfUid,
        lat: 13.75,
        lng: 100.5,
        expiresAt: entitlementPresenceExpiresAt,
      },
      {
        uid: likesEligibleUid,
        lat: 13.75,
        lng: 100.5,
        expiresAt: entitlementPresenceExpiresAt,
      },
      {
        uid: likesBlockedUid,
        lat: 13.75,
        lng: 100.5,
        expiresAt: entitlementPresenceExpiresAt,
      },
      {
        uid: likesMatchedUid,
        lat: 13.75,
        lng: 100.5,
        expiresAt: entitlementPresenceExpiresAt,
      },
      {
        uid: likesIncompatibleUid,
        lat: 13.75,
        lng: 100.5,
        expiresAt: entitlementPresenceExpiresAt,
      },
      {
        uid: likesInactiveLikerUid,
        lat: 13.75,
        lng: 100.5,
        expiresAt: entitlementPresenceExpiresAt,
      },
      {
        uid: likesDistantUid,
        lat: 15,
        lng: 100.5,
        expiresAt: entitlementPresenceExpiresAt,
      },
      {
        uid: likesReportedBySelfUid,
        lat: 13.75,
        lng: 100.5,
        expiresAt: entitlementPresenceExpiresAt,
      },
      {
        uid: likesReportingSelfUid,
        lat: 13.75,
        lng: 100.5,
        expiresAt: entitlementPresenceExpiresAt,
      },
      {
        uid: spotlightViewerUid,
        lat: 13.75,
        lng: 100.5,
        expiresAt: entitlementPresenceExpiresAt,
      },
      {
        uid: spotlightCandidateUid,
        lat: 13.75,
        lng: 100.52,
        expiresAt: entitlementPresenceExpiresAt,
      },
      {
        uid: regularCandidateUid,
        lat: 13.75,
        lng: 100.501,
        expiresAt: entitlementPresenceExpiresAt,
      },
    ]);
    const subscriptionExpiresAt = new Date(Date.now() + 30 * 24 * 60 * 60_000);
    await db.insert(subscriptionsTable).values(
      [
        { uid: likesSelfUid, tier: "pro" },
        { uid: likesPlusSelfUid, tier: "plus" },
        { uid: likesInactiveSelfUid, tier: "plus" },
        { uid: spotlightCandidateUid, tier: "pro" },
      ].map(({ uid, tier }) => ({
        userUid: uid,
        accountId: uid,
        tier,
        status: "active",
        expiryDate: subscriptionExpiresAt,
      })),
    );
    await db.insert(datingSwipesTable).values([
      { actorUid: likesEligibleUid, targetUid: likesSelfUid, direction: "like" },
      { actorUid: likesEligibleUid, targetUid: likesPlusSelfUid, direction: "like" },
      { actorUid: likesBlockedUid, targetUid: likesSelfUid, direction: "like" },
      { actorUid: likesMatchedUid, targetUid: likesSelfUid, direction: "like" },
      {
        actorUid: likesIncompatibleUid,
        targetUid: likesSelfUid,
        direction: "like",
      },
      {
        actorUid: likesInactiveLikerUid,
        targetUid: likesSelfUid,
        direction: "like",
      },
      { actorUid: likesDistantUid, targetUid: likesSelfUid, direction: "like" },
      {
        actorUid: likesReportedBySelfUid,
        targetUid: likesSelfUid,
        direction: "like",
      },
      {
        actorUid: likesReportingSelfUid,
        targetUid: likesSelfUid,
        direction: "like",
      },
    ]);
    await db.insert(datingBlocksTable).values({
      blockerUid: likesSelfUid,
      blockedUid: likesBlockedUid,
    });
    const [matchedUidA, matchedUidB] = [likesSelfUid, likesMatchedUid].sort();
    await db.insert(datingMatchesTable).values({
      uidA: matchedUidA!,
      uidB: matchedUidB!,
      status: "active",
    });
    await db.insert(userReportsTable).values([
      {
        reporterUid: likesSelfUid,
        reportedUid: likesReportedBySelfUid,
        reason: "spam",
      },
      {
        reporterUid: likesReportingSelfUid,
        reportedUid: likesSelfUid,
        reason: "spam",
      },
    ]);
  });

  afterAll(cleanup);

  it("uses the saved radius without silently widening the Dating feed", async () => {
    await db.insert(profilesTable).values([
      {
        uid: distanceViewerUid,
        displayName: "Distance viewer",
        photoUrl: "https://example.com/distance-viewer.jpg",
      },
      {
        uid: distanceNearUid,
        displayName: "Near candidate",
        photoUrl: "https://example.com/distance-near.jpg",
      },
      {
        uid: distanceFarUid,
        displayName: "Far candidate",
        photoUrl: "https://example.com/distance-far.jpg",
      },
    ]);
    await db.insert(datingProfilesTable).values([
      {
        uid: distanceViewerUid,
        birthDate: "1995-01-01",
        gender: "woman",
        interestedIn: ["man"],
        minAge: 18,
        maxAge: 99,
        maxDistanceKm: 20,
        isActive: true,
      },
      ...[distanceNearUid, distanceFarUid].map((uid) => ({
        uid,
        birthDate: "1995-01-01",
        gender: "man",
        interestedIn: ["woman"],
        minAge: 18,
        maxAge: 99,
        maxDistanceKm: 50,
        isActive: true,
      })),
    ]);
    const expiresAt = new Date(Date.now() + 20 * 60_000);
    await db.insert(datingPresenceTable).values([
      { uid: distanceViewerUid, lat: 13.75, lng: 100.5, expiresAt },
      { uid: distanceNearUid, lat: 13.8, lng: 100.5, expiresAt },
      { uid: distanceFarUid, lat: 14.05, lng: 100.5, expiresAt },
    ]);

    const discover = () =>
      api()
        .get("/api/dating/candidates")
        .set("x-test-uid", distanceViewerUid)
        .query({ lat: 13.75, lng: 100.5 });

    const withinSavedRadius = await discover();
    expect(withinSavedRadius.status).toBe(200);
    const withinUids = withinSavedRadius.body.map(
      (candidate: { uid: string }) => candidate.uid,
    );
    expect(withinUids).toContain(distanceNearUid);
    expect(withinUids).not.toContain(distanceFarUid);

    await db
      .update(datingProfilesTable)
      .set({ maxDistanceKm: 40 })
      .where(eq(datingProfilesTable.uid, distanceViewerUid));
    const afterExplicitPreferenceChange = await discover();
    expect(afterExplicitPreferenceChange.status).toBe(200);
    const expandedUids = afterExplicitPreferenceChange.body.map(
      (candidate: { uid: string }) => candidate.uid,
    );
    expect(expandedUids).toContain(distanceNearUid);
    expect(expandedUids).toContain(distanceFarUid);
    expect(expandedUids.indexOf(distanceNearUid)).toBeLessThan(
      expandedUids.indexOf(distanceFarUid),
    );
    expect(afterExplicitPreferenceChange.body[0]).not.toHaveProperty("lat");
    expect(afterExplicitPreferenceChange.body[0]).not.toHaveProperty("lng");
  });

  it("shows Pro incoming likes only when compatible, unblocked, unreported, and unmatched", async () => {
    const response = await api()
      .get("/api/dating/likes")
      .set("x-test-uid", likesSelfUid);

    expect(response.status).toBe(200);
    expect(response.headers["cache-control"]).toContain("no-store");
    expect(
      response.body.map((candidate: { uid: string }) => candidate.uid).sort(),
    ).toEqual([likesEligibleUid, likesDistantUid].sort());
  });

  it("lets Plus members see eligible likes", async () => {
    const response = await api()
      .get("/api/dating/likes")
      .set("x-test-uid", likesPlusSelfUid);

    expect(response.status).toBe(200);
    expect(response.body.map((candidate: { uid: string }) => candidate.uid)).toEqual([
      likesEligibleUid,
    ]);
  });

  it("does not return liker data to Free members", async () => {
    const response = await api()
      .get("/api/dating/likes")
      .set("x-test-uid", likesFreeSelfUid);

    expect(response.status).toBe(403);
    expect(response.body).toMatchObject({ code: "DATING_PLUS_REQUIRED" });
    expect(JSON.stringify(response.body)).not.toContain(likesEligibleUid);
    expect(response.headers["cache-control"]).toContain("no-store");
  });

  it("does not return liker data when a paid member's Dating profile is inactive", async () => {
    const response = await api()
      .get("/api/dating/likes")
      .set("x-test-uid", likesInactiveSelfUid);

    expect(response.status).toBe(403);
    expect(response.body).toMatchObject({ code: "DATING_PROFILE_INACTIVE" });
    expect(JSON.stringify(response.body)).not.toContain(likesEligibleUid);
  });

  it("enforces Spotlight cooldown, exposes expiry state, and removes expired ranking priority", async () => {
    const activate = () =>
      api()
        .post("/api/dating/spotlight")
        .set("x-test-uid", spotlightCandidateUid);

    const firstActivation = await activate();
    expect(firstActivation.status).toBe(200);
    expect(Date.parse(firstActivation.body.activeUntil) - Date.now()).toBeGreaterThan(
      DATING_SPOTLIGHT_DURATION_MS - 10_000,
    );
    expect(Date.parse(firstActivation.body.nextAvailableAt) - Date.now()).toBeGreaterThan(
      DATING_SPOTLIGHT_COOLDOWN_MS - 10_000,
    );

    const activeProfile = await api()
      .get("/api/dating/profile")
      .set("x-test-uid", spotlightCandidateUid);
    expect(activeProfile.status).toBe(200);
    expect(activeProfile.body.spotlightExpiresAt).toBe(firstActivation.body.activeUntil);
    expect(activeProfile.body.spotlightAvailableAt).toBe(
      firstActivation.body.nextAvailableAt,
    );

    const discover = () =>
      api()
        .get("/api/dating/candidates")
        .set("x-test-uid", spotlightViewerUid)
        .query({ lat: "13.75", lng: "100.5" });
    const whileActive = await discover();
    expect(whileActive.status).toBe(200);
    const activeUids = whileActive.body.map((candidate: { uid: string }) => candidate.uid);
    expect(activeUids).toContain(spotlightCandidateUid);
    expect(activeUids).toContain(regularCandidateUid);
    expect(activeUids.indexOf(spotlightCandidateUid)).toBeLessThan(
      activeUids.indexOf(regularCandidateUid),
    );
    expect(whileActive.body).toContainEqual(
      expect.objectContaining({ uid: spotlightCandidateUid, isSpotlight: true }),
    );

    const immediateRetry = await activate();
    expect(immediateRetry.status).toBe(409);
    expect(immediateRetry.body.code).toBe("DATING_SPOTLIGHT_COOLDOWN");

    const [event] = await db
      .select({ id: datingEntitlementEventsTable.id })
      .from(datingEntitlementEventsTable)
      .where(eq(datingEntitlementEventsTable.userUid, spotlightCandidateUid))
      .limit(1);
    expect(event).toBeDefined();

    const stillCoolingDownAt = new Date(
      Date.now() - DATING_SPOTLIGHT_COOLDOWN_MS + 60_000,
    );
    await db
      .update(datingEntitlementEventsTable)
      .set({
        createdAt: stillCoolingDownAt,
        expiresAt: new Date(
          stillCoolingDownAt.getTime() + DATING_SPOTLIGHT_DURATION_MS,
        ),
      })
      .where(eq(datingEntitlementEventsTable.id, event!.id));

    const expiredProfile = await api()
      .get("/api/dating/profile")
      .set("x-test-uid", spotlightCandidateUid);
    expect(expiredProfile.body.spotlightExpiresAt).toBeNull();
    expect(Date.parse(expiredProfile.body.spotlightAvailableAt)).toBeGreaterThan(
      Date.now(),
    );

    const afterExpiry = await discover();
    expect(afterExpiry.status).toBe(200);
    const expiredUids = afterExpiry.body.map((candidate: { uid: string }) => candidate.uid);
    expect(expiredUids).toContain(spotlightCandidateUid);
    expect(expiredUids).toContain(regularCandidateUid);
    expect(expiredUids.indexOf(regularCandidateUid)).toBeLessThan(
      expiredUids.indexOf(spotlightCandidateUid),
    );
    expect(afterExpiry.body).toContainEqual(
      expect.objectContaining({ uid: spotlightCandidateUid, isSpotlight: false }),
    );

    const retryBeforeCooldown = await activate();
    expect(retryBeforeCooldown.status).toBe(409);
    expect(retryBeforeCooldown.body.code).toBe("DATING_SPOTLIGHT_COOLDOWN");

    const cooldownElapsedAt = new Date(
      Date.now() - DATING_SPOTLIGHT_COOLDOWN_MS - 60_000,
    );
    await db
      .update(datingEntitlementEventsTable)
      .set({
        createdAt: cooldownElapsedAt,
        expiresAt: new Date(
          cooldownElapsedAt.getTime() + DATING_SPOTLIGHT_DURATION_MS,
        ),
      })
      .where(eq(datingEntitlementEventsTable.id, event!.id));
    const availableProfile = await api()
      .get("/api/dating/profile")
      .set("x-test-uid", spotlightCandidateUid);
    expect(availableProfile.body.spotlightExpiresAt).toBeNull();
    expect(availableProfile.body.spotlightAvailableAt).toBeNull();

    const afterCooldown = await activate();
    expect(afterCooldown.status).toBe(200);
    const renewedProfile = await api()
      .get("/api/dating/profile")
      .set("x-test-uid", spotlightCandidateUid);
    expect(renewedProfile.body.spotlightExpiresAt).toBe(afterCooldown.body.activeUntil);
  });

  it("undoes only a recent pass and makes the candidate discoverable again", async () => {
    const [pairUidA, pairUidB] = [...uids].sort();
    await db
      .delete(datingSwipesTable)
      .where(
        or(
          and(
            eq(datingSwipesTable.actorUid, uidA),
            eq(datingSwipesTable.targetUid, uidB),
          ),
          and(
            eq(datingSwipesTable.actorUid, uidB),
            eq(datingSwipesTable.targetUid, uidA),
          ),
        ),
      );
    await db
      .delete(datingMatchesTable)
      .where(
        and(
          eq(datingMatchesTable.uidA, pairUidA!),
          eq(datingMatchesTable.uidB, pairUidB!),
        ),
      );

    try {
      await db.insert(datingMatchesTable).values({
        uidA: pairUidA!,
        uidB: pairUidB!,
        status: "ended",
        endedAt: new Date(),
      });
      await db.insert(datingSwipesTable).values({
        actorUid: uidA,
        targetUid: uidB,
        direction: "pass",
        createdAt: new Date(),
      });

      const undo = await api()
        .post("/api/dating/swipes/undo")
        .set("x-test-uid", uidA)
        .send({ targetUid: uidB });
      expect(undo.status).toBe(200);
      expect(undo.body).toEqual({ peerUid: uidB });

      const [undoneSwipe] = await db
        .select({ direction: datingSwipesTable.direction })
        .from(datingSwipesTable)
        .where(
          and(
            eq(datingSwipesTable.actorUid, uidA),
            eq(datingSwipesTable.targetUid, uidB),
          ),
        )
        .limit(1);
      expect(undoneSwipe?.direction).toBe("undone");

      const candidates = await api()
        .get("/api/dating/candidates")
        .set("x-test-uid", uidA)
        .query({ lat: "13.756331", lng: "100.501762" });
      expect(candidates.status).toBe(200);
      expect(candidates.body).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            uid: uidB,
            approximateDistanceKm: 2,
            bio: "Bio from the main profile",
            interests: ["Coffee", "Music"],
          }),
        ]),
      );
      const [coarsePresence] = await db
        .select({
          lat: datingPresenceTable.lat,
          lng: datingPresenceTable.lng,
        })
        .from(datingPresenceTable)
        .where(eq(datingPresenceTable.uid, uidA))
        .limit(1);
      expect(coarsePresence).toMatchObject({ lat: 13.76, lng: 100.5 });

      const teleport = await api()
        .get("/api/dating/candidates")
        .set("x-test-uid", uidA)
        .query({ lat: "40.71", lng: "-74" });
      expect(teleport.status).toBe(400);
      const [unchangedPresence] = await db
        .select({
          lat: datingPresenceTable.lat,
          lng: datingPresenceTable.lng,
        })
        .from(datingPresenceTable)
        .where(eq(datingPresenceTable.uid, uidA))
        .limit(1);
      expect(unchangedPresence).toMatchObject({ lat: 13.76, lng: 100.5 });

      const [endedMatch] = await db
        .select({ status: datingMatchesTable.status })
        .from(datingMatchesTable)
        .where(
          and(
            eq(datingMatchesTable.uidA, pairUidA!),
            eq(datingMatchesTable.uidB, pairUidB!),
          ),
        )
        .limit(1);
      expect(endedMatch?.status).toBe("ended");

      const repeatedUndo = await api()
        .post("/api/dating/swipes/undo")
        .set("x-test-uid", uidA)
        .send({ targetUid: uidB });
      expect(repeatedUndo.status).toBe(409);

      const otherUserUndo = await api()
        .post("/api/dating/swipes/undo")
        .set("x-test-uid", uidB)
        .send({ targetUid: uidA });
      expect(otherUserUndo.status).toBe(409);

      await db.insert(datingSwipesTable).values({
        actorUid: uidB,
        targetUid: uidA,
        direction: "pass",
        createdAt: new Date(Date.now() - 10 * 60_000 - 1),
      });
      const expiredUndo = await api()
        .post("/api/dating/swipes/undo")
        .set("x-test-uid", uidB)
        .send({ targetUid: uidA });
      expect(expiredUndo.status).toBe(409);

      const passAgain = await api()
        .post("/api/dating/swipes")
        .set("x-test-uid", uidA)
        .send({ targetUid: uidB, direction: "pass" });
      expect(passAgain.status).toBe(200);
      const passedAgainCandidates = await api()
        .get("/api/dating/candidates")
        .set("x-test-uid", uidA)
        .query({ lat: "13.75", lng: "100.5" });
      expect(passedAgainCandidates.body).not.toEqual(
        expect.arrayContaining([expect.objectContaining({ uid: uidB })]),
      );
    } finally {
      await db
        .delete(datingSwipesTable)
        .where(
          or(
            and(
              eq(datingSwipesTable.actorUid, uidA),
              eq(datingSwipesTable.targetUid, uidB),
            ),
            and(
              eq(datingSwipesTable.actorUid, uidB),
              eq(datingSwipesTable.targetUid, uidA),
            ),
          ),
        );
      await db
        .delete(datingMatchesTable)
        .where(
          and(
            eq(datingMatchesTable.uidA, pairUidA!),
            eq(datingMatchesTable.uidB, pairUidB!),
          ),
        );
    }
  });

  it("creates one match and safely unmatches both users without changing their connection", async () => {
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
    expect(firestoreState.sendPushWithStatus).toHaveBeenCalledTimes(3);
    expect(firestoreState.sendPushWithStatus).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        data: { type: "dating_like" },
      }),
    );
    expect(firestoreState.sendPushWithStatus).toHaveBeenCalledWith(
      "dating-race-token-a",
      expect.objectContaining({
        data: { type: "dating_match", chatPeerUid: uidB },
      }),
    );
    expect(firestoreState.sendPushWithStatus).toHaveBeenCalledWith(
      "dating-race-token-b",
      expect.objectContaining({
        data: { type: "dating_match", chatPeerUid: uidA },
      }),
    );

    const retryResponse = await api()
      .post("/api/dating/swipes")
      .set("x-test-uid", uidA)
      .send({ targetUid: uidB, direction: "like" });
    expect(retryResponse.status).toBe(200);
    expect(firestoreState.sendPushWithStatus).toHaveBeenCalledTimes(3);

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

    await db
      .update(datingProfilesTable)
      .set({
        prompts: [
          { questionId: "perfectDay", answer: "Coffee, a walk, and live music." },
        ],
      })
      .where(eq(datingProfilesTable.uid, uidB));
    await db.insert(userStatsTable).values({
      userUid: uidB,
      trustScore: 168,
      reviewCount: 7,
    });

    const [matchesA, matchesB] = await Promise.all([
      api().get("/api/dating/matches").set("x-test-uid", uidA),
      api().get("/api/dating/matches").set("x-test-uid", uidB),
    ]);
    expect(matchesA.status).toBe(200);
    expect(matchesA.body).toMatchObject([
      {
        uid: uidB,
        displayName: "Dating race B",
        photoUrls: ["https://example.com/b.jpg"],
        bio: "Bio from the main profile",
        prompts: [
          {
            questionId: "perfectDay",
            answer: "Coffee, a walk, and live music.",
          },
        ],
        interests: ["Coffee", "Music"],
        trustScore: 168,
        reviewCount: 7,
        isPhotoVerified: false,
        isGovernmentIdReviewed: false,
      },
    ]);
    expect(matchesB.status).toBe(200);
    expect(matchesB.body).toMatchObject([{ uid: uidA, displayName: "Dating race A" }]);

    const ratingWithoutEncounter = await api()
      .post("/api/reviews")
      .set("x-test-uid", uidA)
      .send({ receiverUid: uidB, starRating: 5, context: "meeting" });
    expect(ratingWithoutEncounter.status).toBe(403);
    expect(ratingWithoutEncounter.body.message).toBe("encounter_required");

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

    await db.insert(encountersTable).values({
      observerUid: uidA,
      observedUid: uidB,
      lastRssi: -42,
    });
    firestoreState.documents.set(`users/${uidA}/met_people/${uidB}`, {
      peerUid: uidB,
    });
    firestoreState.documents.set(`users/${uidB}/met_people/${uidA}`, {
      peerUid: uidA,
    });
    firestoreState.documents.set(`chats/${chatId}/messages/retained`, {
      text: "Dating chat history remains stored",
    });

    const unmatchFromA = await api()
      .delete(`/api/dating/matches/${encodeURIComponent(uidB)}`)
      .set("x-test-uid", uidA);
    const repeatedFromB = await api()
      .delete(`/api/dating/matches/${encodeURIComponent(uidA)}`)
      .set("x-test-uid", uidB);
    expect(unmatchFromA.status).toBe(204);
    expect(repeatedFromB.status).toBe(204);

    const [matchesAfterA, matchesAfterB] = await Promise.all([
      api().get("/api/dating/matches").set("x-test-uid", uidA),
      api().get("/api/dating/matches").set("x-test-uid", uidB),
    ]);
    expect(matchesAfterA.status).toBe(200);
    expect(matchesAfterA.body).toEqual([]);
    expect(matchesAfterB.status).toBe(200);
    expect(matchesAfterB.body).toEqual([]);

    const endedRows = await db
      .select()
      .from(datingMatchesTable)
      .where(
        and(
          eq(datingMatchesTable.uidA, uidAFirst!),
          eq(datingMatchesTable.uidB, uidBFirst!),
        ),
      );
    expect(endedRows).toHaveLength(1);
    expect(endedRows[0]).toMatchObject({ status: "ended" });
    expect(endedRows[0]?.endedAt).toBeInstanceOf(Date);

    const blockRows = await db
      .select()
      .from(datingBlocksTable)
      .where(
        or(
          eq(datingBlocksTable.blockerUid, uidA),
          eq(datingBlocksTable.blockerUid, uidB),
        ),
      );
    expect(blockRows).toHaveLength(0);

    const preservedEncounter = await db
      .select()
      .from(encountersTable)
      .where(
        or(
          inArray(encountersTable.observerUid, uids),
          inArray(encountersTable.observedUid, uids),
        ),
      );
    expect(preservedEncounter).toHaveLength(1);
    expect(firestoreState.documents.has(`users/${uidA}/dating_matches/${uidB}`)).toBe(false);
    expect(firestoreState.documents.has(`users/${uidB}/dating_matches/${uidA}`)).toBe(false);
    expect(firestoreState.documents.has(`users/${uidA}/met_people/${uidB}`)).toBe(true);
    expect(firestoreState.documents.has(`users/${uidB}/met_people/${uidA}`)).toBe(true);
    expect(firestoreState.documents.has(`chats/${chatId}`)).toBe(true);
    expect(firestoreState.documents.has(`chats/${chatId}/messages/retained`)).toBe(true);
  });

  it("blocks discovery and future swipes while preserving Met connections", async () => {
    firestoreState.reset();
    await db.insert(profilesTable).values([
      {
        uid: blockUidA,
        displayName: "Dating block A",
        photoUrl: "https://example.com/block-a.jpg",
      },
      {
        uid: blockUidB,
        displayName: "Dating block B",
        photoUrl: "https://example.com/block-b.jpg",
      },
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
        uid: blockUidA,
        gender: "woman",
        interestedIn: ["man"],
      },
      {
        ...commonPreferences,
        uid: blockUidB,
        gender: "man",
        interestedIn: ["woman"],
      },
    ]);
    const presenceExpiresAt = new Date(Date.now() + 20 * 60_000);
    await db.insert(datingPresenceTable).values([
      { uid: blockUidA, lat: 13.75, lng: 100.5, expiresAt: presenceExpiresAt },
      { uid: blockUidB, lat: 13.75, lng: 100.5, expiresAt: presenceExpiresAt },
    ]);
    await db.insert(datingMatchesTable).values({
      uidA: blockUidA,
      uidB: blockUidB,
      matchedAt: new Date("2026-12-20T12:00:00.000Z"),
    });
    await db.insert(datingSwipesTable).values([
      { actorUid: blockUidA, targetUid: blockUidB, direction: "like" },
      { actorUid: blockUidB, targetUid: blockUidA, direction: "like" },
    ]);
    await db.insert(encountersTable).values({
      observerUid: blockUidA,
      observedUid: blockUidB,
      lastRssi: -48,
    });
    firestoreState.documents.set(
      `users/${blockUidA}/dating_matches/${blockUidB}`,
      { peerUid: blockUidB, relationshipType: "dating" },
    );
    firestoreState.documents.set(
      `users/${blockUidB}/dating_matches/${blockUidA}`,
      { peerUid: blockUidA, relationshipType: "dating" },
    );
    firestoreState.documents.set(`chats/${blockChatId}`, {
      participants: [...blockUids].sort(),
      relationshipType: "dating",
      lastMessage: "Existing private message",
    });
    firestoreState.documents.set(
      `users/${blockUidA}/met_people/${blockUidB}`,
      { peerUid: blockUidB },
    );
    firestoreState.documents.set(
      `users/${blockUidB}/met_people/${blockUidA}`,
      { peerUid: blockUidA },
    );

    const [matchesBeforeA, matchesBeforeB] = await Promise.all([
      api().get("/api/dating/matches").set("x-test-uid", blockUidA),
      api().get("/api/dating/matches").set("x-test-uid", blockUidB),
    ]);
    expect(matchesBeforeA.body).toMatchObject([{ uid: blockUidB }]);
    expect(matchesBeforeB.body).toMatchObject([{ uid: blockUidA }]);

    const response = await api()
      .post("/api/dating/blocks")
      .set("x-test-uid", blockUidA)
      .send({ targetUid: blockUidB });
    expect(response.status).toBe(204);

    const [matchesAfterA, matchesAfterB] = await Promise.all([
      api().get("/api/dating/matches").set("x-test-uid", blockUidA),
      api().get("/api/dating/matches").set("x-test-uid", blockUidB),
    ]);
    expect(matchesAfterA.body).toEqual([]);
    expect(matchesAfterB.body).toEqual([]);

    const [endedMatch] = await db
      .select()
      .from(datingMatchesTable)
      .where(
        and(
          eq(datingMatchesTable.uidA, blockUidA),
          eq(datingMatchesTable.uidB, blockUidB),
        ),
      );
    expect(endedMatch).toMatchObject({ status: "ended" });
    expect(endedMatch?.endedAt).toBeInstanceOf(Date);

    const blocks = await db
      .select()
      .from(datingBlocksTable)
      .where(
        and(
          eq(datingBlocksTable.blockerUid, blockUidA),
          eq(datingBlocksTable.blockedUid, blockUidB),
        ),
      );
    expect(blocks).toHaveLength(1);
    const remainingSwipes = await db
      .select()
      .from(datingSwipesTable)
      .where(
        or(
          and(
            eq(datingSwipesTable.actorUid, blockUidA),
            eq(datingSwipesTable.targetUid, blockUidB),
          ),
          and(
            eq(datingSwipesTable.actorUid, blockUidB),
            eq(datingSwipesTable.targetUid, blockUidA),
          ),
        ),
      );
    expect(remainingSwipes).toHaveLength(0);

    const preservedEncounters = await db
      .select()
      .from(encountersTable)
      .where(
        or(
          inArray(encountersTable.observerUid, blockUids),
          inArray(encountersTable.observedUid, blockUids),
        ),
      );
    expect(preservedEncounters).toHaveLength(1);
    expect(firestoreState.documents.has(
      `users/${blockUidA}/dating_matches/${blockUidB}`,
    )).toBe(false);
    expect(firestoreState.documents.has(
      `users/${blockUidB}/dating_matches/${blockUidA}`,
    )).toBe(false);
    expect(firestoreState.documents.has(`users/${blockUidA}/met_people/${blockUidB}`))
      .toBe(true);
    expect(firestoreState.documents.has(`users/${blockUidB}/met_people/${blockUidA}`))
      .toBe(true);
    expect(firestoreState.documents.has(`chats/${blockChatId}`)).toBe(true);

    const [candidatesA, candidatesB] = await Promise.all([
      api()
        .get("/api/dating/candidates")
        .query({ lat: 13.75, lng: 100.5 })
        .set("x-test-uid", blockUidA),
      api()
        .get("/api/dating/candidates")
        .query({ lat: 13.75, lng: 100.5 })
        .set("x-test-uid", blockUidB),
    ]);
    expect(candidatesA.status).toBe(200);
    expect(candidatesA.body).not.toContainEqual(
      expect.objectContaining({ uid: blockUidB }),
    );
    expect(candidatesB.status).toBe(200);
    expect(candidatesB.body).not.toContainEqual(
      expect.objectContaining({ uid: blockUidA }),
    );

    const [swipeA, swipeB] = await Promise.all([
      api()
        .post("/api/dating/swipes")
        .set("x-test-uid", blockUidA)
        .send({ targetUid: blockUidB, direction: "like" }),
      api()
        .post("/api/dating/swipes")
        .set("x-test-uid", blockUidB)
        .send({ targetUid: blockUidA, direction: "like" }),
    ]);
    expect(swipeA.status).toBe(404);
    expect(swipeB.status).toBe(404);

    const swipesAfterAttempts = await db
      .select()
      .from(datingSwipesTable)
      .where(
        or(
          and(
            eq(datingSwipesTable.actorUid, blockUidA),
            eq(datingSwipesTable.targetUid, blockUidB),
          ),
          and(
            eq(datingSwipesTable.actorUid, blockUidB),
            eq(datingSwipesTable.targetUid, blockUidA),
          ),
        ),
      );
    expect(swipesAfterAttempts).toHaveLength(0);
    const [matchAfterAttempts] = await db
      .select()
      .from(datingMatchesTable)
      .where(
        and(
          eq(datingMatchesTable.uidA, blockUidA),
          eq(datingMatchesTable.uidB, blockUidB),
        ),
      );
    expect(matchAfterAttempts).toMatchObject({ status: "ended" });
    expect(firestoreState.documents.has(
      `users/${blockUidA}/dating_matches/${blockUidB}`,
    )).toBe(false);
    expect(firestoreState.documents.has(
      `users/${blockUidB}/dating_matches/${blockUidA}`,
    )).toBe(false);
    expect(firestoreState.documents.has(`users/${blockUidA}/met_people/${blockUidB}`))
      .toBe(true);
    expect(firestoreState.documents.has(`users/${blockUidB}/met_people/${blockUidA}`))
      .toBe(true);
    const encountersAfterAttempts = await db
      .select()
      .from(encountersTable)
      .where(
        or(
          inArray(encountersTable.observerUid, blockUids),
          inArray(encountersTable.observedUid, blockUids),
        ),
      );
    expect(encountersAfterAttempts).toHaveLength(1);

    for (const profile of [
      {
        uid: blockUidB,
        targetUid: blockUidA,
        gender: "man",
        interestedIn: ["woman"],
      },
      {
        uid: blockUidA,
        targetUid: blockUidB,
        gender: "woman",
        interestedIn: ["man"],
      },
    ] as const) {
      const deleted = await api()
        .delete("/api/dating/profile")
        .set("x-test-uid", profile.uid);
      expect(deleted.status).toBe(204);
      const [deletedDatingProfile] = await db
        .select()
        .from(datingProfilesTable)
        .where(eq(datingProfilesTable.uid, profile.uid));
      expect(deletedDatingProfile).toBeUndefined();
      if (profile.uid === blockUidB) {
        const blocksAfterDatingProfileDelete = await api()
          .get("/api/dating/blocks")
          .set("x-test-uid", blockUidA);
        expect(blocksAfterDatingProfileDelete.status).toBe(200);
        expect(blocksAfterDatingProfileDelete.body.blocks).toMatchObject([
          {
            uid: blockUidB,
            displayName: "Dating block B",
            photoUrl: "https://example.com/block-b.jpg",
          },
        ]);
      }

      const recreated = await api()
        .put("/api/dating/profile")
        .set("x-test-uid", profile.uid)
        .send({
          birthDate: "1995-01-01",
          gender: profile.gender,
          interestedIn: profile.interestedIn,
          minAge: 18,
          maxAge: 99,
          maxDistanceKm: 50,
          confirmAdult: true,
        });
      expect(recreated.status).toBe(200);

      const [retainedBlock] = await db
        .select()
        .from(datingBlocksTable)
        .where(
          and(
            eq(datingBlocksTable.blockerUid, blockUidA),
            eq(datingBlocksTable.blockedUid, blockUidB),
          ),
        );
      expect(retainedBlock).toBeDefined();

      const expiresAt = new Date(Date.now() + 20 * 60_000);
      await db
        .insert(datingPresenceTable)
        .values([
          { uid: blockUidA, lat: 13.75, lng: 100.5, expiresAt },
          { uid: blockUidB, lat: 13.75, lng: 100.5, expiresAt },
        ])
        .onConflictDoUpdate({
          target: datingPresenceTable.uid,
          set: { lat: 13.75, lng: 100.5, updatedAt: new Date(), expiresAt },
        });

      const [candidatesA, candidatesB] = await Promise.all([
        api()
          .get("/api/dating/candidates")
          .query({ lat: 13.75, lng: 100.5 })
          .set("x-test-uid", blockUidA),
        api()
          .get("/api/dating/candidates")
          .query({ lat: 13.75, lng: 100.5 })
          .set("x-test-uid", blockUidB),
      ]);
      expect(candidatesA.status).toBe(200);
      expect(candidatesA.body).not.toContainEqual(
        expect.objectContaining({ uid: blockUidB }),
      );
      expect(candidatesB.status).toBe(200);
      expect(candidatesB.body).not.toContainEqual(
        expect.objectContaining({ uid: blockUidA }),
      );

      const [swipeA, swipeB] = await Promise.all([
        api()
          .post("/api/dating/swipes")
          .set("x-test-uid", blockUidA)
          .send({ targetUid: blockUidB, direction: "like" }),
        api()
          .post("/api/dating/swipes")
          .set("x-test-uid", blockUidB)
          .send({ targetUid: blockUidA, direction: "like" }),
      ]);
      expect(swipeA.status).toBe(404);
      expect(swipeB.status).toBe(404);

      const [matchAfterRejoin] = await db
        .select()
        .from(datingMatchesTable)
        .where(
          and(
            eq(datingMatchesTable.uidA, blockUidA),
            eq(datingMatchesTable.uidB, blockUidB),
          ),
        );
      expect(matchAfterRejoin).toMatchObject({ status: "ended" });
      const swipesAfterRejoin = await db
        .select()
        .from(datingSwipesTable)
        .where(
          or(
            and(
              eq(datingSwipesTable.actorUid, blockUidA),
              eq(datingSwipesTable.targetUid, blockUidB),
            ),
            and(
              eq(datingSwipesTable.actorUid, blockUidB),
              eq(datingSwipesTable.targetUid, blockUidA),
            ),
          ),
        );
      expect(swipesAfterRejoin).toHaveLength(0);
      expect(firestoreState.documents.has(
        `users/${blockUidA}/dating_matches/${blockUidB}`,
      )).toBe(false);
      expect(firestoreState.documents.has(
        `users/${blockUidB}/dating_matches/${blockUidA}`,
      )).toBe(false);
      expect(firestoreState.documents.has(
        `users/${blockUidA}/met_people/${blockUidB}`,
      )).toBe(true);
      expect(firestoreState.documents.has(
        `users/${blockUidB}/met_people/${blockUidA}`,
      )).toBe(true);
      const encountersAfterRejoin = await db
        .select()
        .from(encountersTable)
        .where(
          or(
            inArray(encountersTable.observerUid, blockUids),
            inArray(encountersTable.observedUid, blockUids),
          ),
        );
      expect(encountersAfterRejoin).toHaveLength(1);
    }

    const missingAuth = await api().get("/api/dating/blocks");
    expect(missingAuth.status).toBe(401);

    const [blocksForA, blocksForB] = await Promise.all([
      api().get("/api/dating/blocks").set("x-test-uid", blockUidA),
      api().get("/api/dating/blocks").set("x-test-uid", blockUidB),
    ]);
    expect(blocksForA.body.blocks).toMatchObject([
      {
        uid: blockUidB,
        displayName: "Dating block B",
        photoUrl: "https://example.com/block-b.jpg",
      },
    ]);
    expect(blocksForB.body.blocks).toEqual([]);

    const reverseBlock = await api()
      .post("/api/dating/blocks")
      .set("x-test-uid", blockUidB)
      .send({ targetUid: blockUidA });
    expect(reverseBlock.status).toBe(204);
    const [bothBlockListsA, bothBlockListsB] = await Promise.all([
      api().get("/api/dating/blocks").set("x-test-uid", blockUidA),
      api().get("/api/dating/blocks").set("x-test-uid", blockUidB),
    ]);
    expect(bothBlockListsA.body.blocks).toMatchObject([{ uid: blockUidB }]);
    expect(bothBlockListsB.body.blocks).toMatchObject([{ uid: blockUidA }]);

    const unblockOwn = await api()
      .delete(`/api/dating/blocks/${encodeURIComponent(blockUidB)}`)
      .set("x-test-uid", blockUidA);
    expect(unblockOwn.status).toBe(204);
    const [listAAfterUnblock, listBAfterUnblock] = await Promise.all([
      api().get("/api/dating/blocks").set("x-test-uid", blockUidA),
      api().get("/api/dating/blocks").set("x-test-uid", blockUidB),
    ]);
    expect(listAAfterUnblock.body.blocks).toEqual([]);
    expect(listBAfterUnblock.body.blocks).toMatchObject([{ uid: blockUidA }]);

    const blockFromB = await db
      .select()
      .from(datingBlocksTable)
      .where(
        and(
          eq(datingBlocksTable.blockerUid, blockUidB),
          eq(datingBlocksTable.blockedUid, blockUidA),
        ),
      );
    expect(blockFromB).toHaveLength(1);

    const unblockB = await api()
      .delete(`/api/dating/blocks/${encodeURIComponent(blockUidA)}`)
      .set("x-test-uid", blockUidB);
    expect(unblockB.status).toBe(204);

    const [matchesAfterBothUnblockA, matchesAfterBothUnblockB] =
      await Promise.all([
        api().get("/api/dating/matches").set("x-test-uid", blockUidA),
        api().get("/api/dating/matches").set("x-test-uid", blockUidB),
      ]);
    expect(matchesAfterBothUnblockA.body).toEqual([]);
    expect(matchesAfterBothUnblockB.body).toEqual([]);
    expect(
      firestoreState.documents.has(
        `users/${blockUidA}/dating_matches/${blockUidB}`,
      ),
    ).toBe(false);
    expect(
      firestoreState.documents.has(
        `users/${blockUidB}/dating_matches/${blockUidA}`,
      ),
    ).toBe(false);
    const swipesAfterBothUnblock = await db
      .select()
      .from(datingSwipesTable)
      .where(
        or(
          and(
            eq(datingSwipesTable.actorUid, blockUidA),
            eq(datingSwipesTable.targetUid, blockUidB),
          ),
          and(
            eq(datingSwipesTable.actorUid, blockUidB),
            eq(datingSwipesTable.targetUid, blockUidA),
          ),
        ),
      );
    expect(swipesAfterBothUnblock).toHaveLength(0);

    const firstFreshLike = await api()
      .post("/api/dating/swipes")
      .set("x-test-uid", blockUidA)
      .send({ targetUid: blockUidB, direction: "like" });
    expect(firstFreshLike.body).toMatchObject({ matched: false });
    const matchBeforeMutualLike = await api()
      .get("/api/dating/matches")
      .set("x-test-uid", blockUidA);
    expect(matchBeforeMutualLike.body).toEqual([]);

    const secondFreshLike = await api()
      .post("/api/dating/swipes")
      .set("x-test-uid", blockUidB)
      .send({ targetUid: blockUidA, direction: "like" });
    expect(secondFreshLike.body).toMatchObject({ matched: true });
    const [matchesAfterFreshLikesA, matchesAfterFreshLikesB] =
      await Promise.all([
        api().get("/api/dating/matches").set("x-test-uid", blockUidA),
        api().get("/api/dating/matches").set("x-test-uid", blockUidB),
      ]);
    expect(matchesAfterFreshLikesA.body).toMatchObject([{ uid: blockUidB }]);
    expect(matchesAfterFreshLikesB.body).toMatchObject([{ uid: blockUidA }]);
  });

  it("stores a Dating report once and leaves Trust Score unchanged while it is open", async () => {
    firestoreState.reset();
    await db.insert(userReportsTable).values([
      { reporterUid: `${prefix}-prior-reporter-a`, reportedUid: uidB, reason: "spam" },
      { reporterUid: `${prefix}-prior-reporter-b`, reportedUid: uidB, reason: "spam" },
    ]);
    await db.insert(userStatsTable).values({
      userUid: uidB,
      trustScore: 73,
    }).onConflictDoUpdate({
      target: userStatsTable.userUid,
      set: { trustScore: 73 },
    });

    const submit = () =>
      api()
        .post("/api/dating/reports")
        .set("x-test-uid", uidA)
        .send({
          targetUid: uidB,
          reason: "harassment",
          details: "  Repeated unwanted messages  ",
        });

    const first = await submit();
    const duplicate = await submit();

    expect(first.status).toBe(201);
    expect(duplicate.status).toBe(200);
    expect(duplicate.body.id).toBe(first.body.id);
    expect(firestoreState.reportDocumentCreateCount).toBe(1);
    expect(firestoreState.documents.get(`reports/${first.body.id}`)).toMatchObject({
      kind: "dating_profile_report",
      reporterUid: uidA,
      reportedUid: uidB,
      reason: "harassment",
      details: "Repeated unwanted messages",
      status: "open",
    });

    const reporterRows = await db
      .select()
      .from(userReportsTable)
      .where(
        and(
          eq(userReportsTable.reporterUid, uidA),
          eq(userReportsTable.reportedUid, uidB),
        ),
      );
    expect(reporterRows).toHaveLength(1);

    const [stats] = await db
      .select()
      .from(userStatsTable)
      .where(eq(userStatsTable.userUid, uidB));
    expect(stats?.trustScore).toBe(73);
  });

  it("keeps verification selfies private, blocks stale approvals, and supports cancellation", async () => {
    firestoreState.reset();
    const jpeg = Buffer.alloc(128);
    jpeg[0] = 0xff;
    jpeg[1] = 0xd8;
    jpeg[2] = 0xff;
    jpeg[126] = 0xff;
    jpeg[127] = 0xd9;
    const base64 = jpeg.toString("base64");
    const userApi = () => ({
      get: (path: string) =>
        api().get(path).set("x-test-uid", verificationUid),
      post: (path: string) =>
        api().post(path).set("x-test-uid", verificationUid),
      delete: (path: string) =>
        api().delete(path).set("x-test-uid", verificationUid),
    });

    const missingConsent = await userApi()
      .post("/api/dating/photo-verification")
      .send({ base64, consent: false });
    expect(missingConsent.status).toBe(400);
    expect(firestoreState.storageFiles.size).toBe(0);

    const firstSubmission = await userApi()
      .post("/api/dating/photo-verification")
      .send({ base64, consent: true });
    expect(firstSubmission.status).toBe(201);
    expect(firstSubmission.body).toMatchObject({
      status: "pending",
      canSubmit: false,
      canCancel: true,
      reason: null,
    });
    expect(firstSubmission.body).not.toHaveProperty("evidenceObjectPath");

    const firstStoredEntry = [...firestoreState.storageFiles.entries()][0];
    expect(firstStoredEntry?.[0]).toMatch(
      /^dating-photo-verification\/.+\/.+\.jpg$/,
    );
    expect(firestoreState.publicStorageFiles.has(firstStoredEntry![0])).toBe(false);
    expect(firstStoredEntry?.[1].options).toMatchObject({
      resumable: false,
      metadata: {
        contentType: "image/jpeg",
        cacheControl: "private, no-store, max-age=0",
      },
    });

    const firstQueue = await adminApi().get(
      "/api/admin/venue-owner/dating-photo-verifications?status=pending",
    );
    expect(firstQueue.status).toBe(200);
    expect(firstQueue.body).toHaveLength(1);
    const firstId = firstQueue.body[0].id as number;
    const firstReview = await adminApi().get(
      `/api/admin/venue-owner/dating-photo-verifications/${firstId}`,
    );
    expect(firstReview.body.evidenceUrl).toMatch(/^https:\/\/signed\.test\//);
    const firstApproval = await adminApi()
      .post(
        `/api/admin/venue-owner/dating-photo-verifications/${firstId}/decision`,
      )
      .send({ decision: "approve" });
    expect(firstApproval.status).toBe(200);
    expect(firstApproval.body.status).toBe("approved");
    const [scoreAfterFirstApproval] = await db
      .select()
      .from(userStatsTable)
      .where(eq(userStatsTable.userUid, verificationUid));
    expect(scoreAfterFirstApproval?.trustScore).toBe(120);
    expect(firestoreState.storageFiles.size).toBe(0);
    expect(firestoreState.sendPushWithStatus).toHaveBeenNthCalledWith(
      1,
      "dating-photo-verification-token",
      {
        title: "ตรวจสอบรูปโปรไฟล์หาคู่เสร็จแล้ว",
        body:
          "รูปโปรไฟล์หาคู่ของคุณผ่านการอนุมัติแล้ว เปิดการตั้งค่าหาคู่เพื่อดูสถานะ",
        data: { type: "dating_photo_verification_decision" },
      },
    );

    const approvedState = await userApi().get("/api/dating/photo-verification");
    expect(approvedState.body).toMatchObject({
      status: "approved",
      canSubmit: false,
      canCancel: false,
    });
    const duplicateApproval = await userApi()
      .post("/api/dating/photo-verification")
      .send({ base64, consent: true });
    expect(duplicateApproval.status).toBe(409);
    expect(firestoreState.storageFiles.size).toBe(0);

    await db
      .update(profilesTable)
      .set({ photoUrl: "https://example.com/verification-new.jpg" })
      .where(eq(profilesTable.uid, verificationUid));
    await invalidateStaleDatingPhotoApprovals(verificationUid);
    await recalcUserRating(verificationUid);
    const changedState = await userApi().get("/api/dating/photo-verification");
    expect(changedState.body).toMatchObject({
      status: "stale",
      canSubmit: true,
      canCancel: false,
    });
    const [staleApproval] = await db
      .select()
      .from(datingPhotoVerificationRequestsTable)
      .where(eq(datingPhotoVerificationRequestsTable.id, firstId));
    expect(staleApproval?.status).toBe("stale");
    const [scoreAfterPhotoChange] = await db
      .select()
      .from(userStatsTable)
      .where(eq(userStatsTable.userUid, verificationUid));
    expect(scoreAfterPhotoChange?.trustScore).toBe(100);

    const secondSubmission = await userApi()
      .post("/api/dating/photo-verification")
      .send({ base64, consent: true });
    expect(secondSubmission.status).toBe(201);
    const secondQueue = await adminApi().get(
      "/api/admin/venue-owner/dating-photo-verifications?status=pending",
    );
    const secondId = secondQueue.body[0].id as number;

    await db
      .update(profilesTable)
      .set({ photoUrl: "https://example.com/verification-changed-again.jpg" })
      .where(eq(profilesTable.uid, verificationUid));
    const changedApproval = await adminApi()
      .post(
        `/api/admin/venue-owner/dating-photo-verifications/${secondId}/decision`,
      )
      .send({ decision: "approve" });
    expect(changedApproval.status).toBe(409);

    await db
      .update(profilesTable)
      .set({ photoUrl: "https://example.com/verification-new.jpg" })
      .where(eq(profilesTable.uid, verificationUid));
    const rejection = await adminApi()
      .post(
        `/api/admin/venue-owner/dating-photo-verifications/${secondId}/decision`,
      )
      .send({ decision: "reject", reason: "Selfie does not match the profile photos." });
    expect(rejection.status).toBe(200);
    expect(rejection.body).toMatchObject({
      status: "rejected",
      cleanupPending: false,
      decisionNote: "Selfie does not match the profile photos.",
    });
    expect(firestoreState.sendPushWithStatus).toHaveBeenNthCalledWith(
      2,
      "dating-photo-verification-token",
      {
        title: "ตรวจสอบรูปโปรไฟล์หาคู่เสร็จแล้ว",
        body:
          "รูปโปรไฟล์หาคู่ของคุณยังไม่ได้รับอนุมัติ เปิดการตั้งค่าหาคู่เพื่ออ่านหมายเหตุ",
        data: { type: "dating_photo_verification_decision" },
      },
    );
    const rejectedState = await userApi().get("/api/dating/photo-verification");
    expect(rejectedState.body).toMatchObject({
      status: "rejected",
      canSubmit: true,
      reason: "Selfie does not match the profile photos.",
    });
    expect(firestoreState.storageFiles.size).toBe(0);

    const thirdSubmission = await userApi()
      .post("/api/dating/photo-verification")
      .send({ base64, consent: true });
    expect(thirdSubmission.status).toBe(201);
    const cancelled = await userApi().delete("/api/dating/photo-verification");
    expect(cancelled.status).toBe(204);
    const cancelledState = await userApi().get("/api/dating/photo-verification");
    expect(cancelledState.body).toMatchObject({
      status: "cancelled",
      canSubmit: true,
      canCancel: false,
    });
    expect(firestoreState.storageFiles.size).toBe(0);
  });

  it("uses the same saved reviewer weights for Trust Score and community ratings after edits", async () => {
    const receiverUid = `${prefix}-review-weighted-receiver`;
    const trustedUid = `${prefix}-review-weighted-trusted`;
    const lowerTrustUid = `${prefix}-review-weighted-lower`;
    try {
      await db.insert(userStatsTable).values([
        { userUid: receiverUid, trustScore: 100 },
        { userUid: trustedUid, trustScore: 150 },
        { userUid: lowerTrustUid, trustScore: 50 },
      ]);
      await db.insert(reviewsTable).values([
        {
          reviewerUid: lowerTrustUid,
          receiverUid,
          context: "chat",
          starRating: 5,
          reviewerTrustScore: 50,
        },
        {
          reviewerUid: trustedUid,
          receiverUid,
          context: "chat",
          starRating: 1,
          reviewerTrustScore: 150,
        },
      ]);

      await recalcUserRating(receiverUid);
      const [initial] = await db
        .select()
        .from(userStatsTable)
        .where(eq(userStatsTable.userUid, receiverUid));
      expect(initial).toMatchObject({
        trustScore: 94,
        reviewCount: 2,
        communityStanding: 25,
      });
      expect(Number(initial?.averageRating)).toBe(2);

      await db
        .update(reviewsTable)
        .set({ starRating: 1, reviewerTrustScore: 50 })
        .where(
          and(
            eq(reviewsTable.reviewerUid, lowerTrustUid),
            eq(reviewsTable.receiverUid, receiverUid),
            eq(reviewsTable.context, "chat"),
          ),
        );
      await recalcUserRating(receiverUid);
      const [edited] = await db
        .select()
        .from(userStatsTable)
        .where(eq(userStatsTable.userUid, receiverUid));
      expect(edited).toMatchObject({
        trustScore: 90,
        reviewCount: 2,
        communityStanding: 0,
      });
      expect(Number(edited?.averageRating)).toBe(1);
    } finally {
      await db
        .delete(reviewsTable)
        .where(eq(reviewsTable.receiverUid, receiverUid));
      await db
        .delete(userStatsTable)
        .where(
          inArray(userStatsTable.userUid, [
            receiverUid,
            trustedUid,
            lowerTrustUid,
          ]),
        );
    }
  });

  it("keeps government-ID evidence private, deletes it after review, and expires the badge after profile changes", async () => {
    const idImage = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff]),
      Buffer.alloc(100, 0x01),
    ]);
    const userApi = () => ({
      get: (path: string) =>
        api().get(path).set("x-test-uid", verificationUid),
      post: (path: string) =>
        api().post(path).set("x-test-uid", verificationUid),
    });
    const submit = await userApi()
      .post("/api/dating/government-id-verification")
      .send({ base64: idImage.toString("base64"), consent: true });

    expect(submit.status).toBe(201);
    expect(submit.body).toMatchObject({
      status: "pending",
      canSubmit: false,
      canCancel: true,
    });
    expect(JSON.stringify(submit.body)).not.toContain("dating-government-id-verification/");

    const queue = await adminApi().get(
      "/api/admin/venue-owner/dating-government-id-verifications?status=pending",
    );
    expect(queue.status).toBe(200);
    expect(queue.body).toHaveLength(1);
    expect(queue.body[0]).not.toHaveProperty("evidenceObjectPath");
    const requestId = queue.body[0].id as number;
    const review = await adminApi().get(
      `/api/admin/venue-owner/dating-government-id-verifications/${requestId}`,
    );
    expect(review.status).toBe(200);
    expect(review.body.evidenceUrl).toMatch(/^https:\/\/signed\.test\//);
    expect(review.body.profileBirthDate).toBe("1995-01-01");

    const approved = await adminApi()
      .post(
        `/api/admin/venue-owner/dating-government-id-verifications/${requestId}/decision`,
      )
      .send({ decision: "approve" });
    expect(approved.status).toBe(200);
    expect(approved.body).toMatchObject({
      status: "approved",
      cleanupPending: false,
    });
    expect(firestoreState.storageFiles.size).toBe(0);
    const [scoreAfterGovernmentIdApproval] = await db
      .select()
      .from(userStatsTable)
      .where(eq(userStatsTable.userUid, verificationUid));
    expect(scoreAfterGovernmentIdApproval?.trustScore).toBe(100);

    const approvedState = await userApi().get(
      "/api/dating/government-id-verification",
    );
    expect(approvedState.body).toMatchObject({
      status: "approved",
      canSubmit: false,
      canCancel: false,
    });

    await db.insert(datingPresenceTable).values([
      {
        uid: verificationUid,
        lat: 13.75,
        lng: 100.5,
        expiresAt: new Date(Date.now() + 20 * 60_000),
      },
    ]);
    const candidates = await api()
      .get("/api/dating/candidates")
      .set("x-test-uid", uidB)
      .query({ lat: "13.75", lng: "100.5" });
    expect(candidates.status).toBe(200);
    expect(candidates.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          uid: verificationUid,
          isGovernmentIdReviewed: true,
        }),
      ]),
    );

    await db
      .update(datingProfilesTable)
      .set({ birthDate: "1994-01-01" })
      .where(eq(datingProfilesTable.uid, verificationUid));
    const staleState = await userApi().get(
      "/api/dating/government-id-verification",
    );
    expect(staleState.body).toMatchObject({
      status: "stale",
      canSubmit: true,
      canCancel: false,
    });
    const staleCandidates = await api()
      .get("/api/dating/candidates")
      .set("x-test-uid", uidB)
      .query({ lat: "13.75", lng: "100.5" });
    expect(staleCandidates.status).toBe(200);
    expect(staleCandidates.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          uid: verificationUid,
          isGovernmentIdReviewed: false,
        }),
      ]),
    );
  });
});

import { Router, type IRouter, type NextFunction, type Request, type Response } from "express";
import crypto from "node:crypto";
import { z } from "zod";
import { venueCategories } from "@workspace/db/schema";
import { and, count, desc, eq, gte, gt, ilike, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { ObjectStorageService } from "../lib/objectStorage";
import { isAllowedImageMagicBytes } from "../lib/imageMagic";
export { isAllowedImageMagicBytes } from "../lib/imageMagic";
import {
  db,
  venueActivationPoliciesTable,
  venueApplicationHistoryTable,
  venueBusinessesTable,
  venueManagerRegistrationTokensTable,
  venueManagerSessionsTable,
  venueManagersTable,
  venueManagerTokensTable,
  venueMembershipAuditTable,
  venueMembershipsTable,
  venueOwnerProfilesTable,
  venueEventsTable,
  venueEventRsvpsTable,
  eventAttendanceTable,
  eventAttendanceCorrectionsTable,
  venueEventNotificationRunsTable,
  venueRewardsTable,
  venueAnnouncementsTable,
  hubCheckinsTable,
  profilesTable,
  revealRequestsTable,
  venueQrVerificationsTable,
  type VenueMembershipRole,
  type VenueQrPosterDesign,
} from "@workspace/db";
import { markVenueRegistered } from "../lib/venueActivation";
import { createIpRateLimiter } from "../middlewares/rateLimit";
import { adminAuth } from "../lib/firebaseAdmin";
import { getVenueManagerFirebaseConfig } from "../lib/venueManagerFirebaseConfig";
import { mirrorRevealRequest } from "../lib/firestoreMirror";
import { sendPush } from "../lib/push";
import {
  notifyCommunityEventInvitation,
  notifyVenueEventRsvps,
} from "../lib/eventNotifications";
import { DEFAULT_EVENT_WELCOME_NOTE_STYLE } from "../lib/eventWelcomeNoteStyle";
import {
  EVENT_PHOTO_MAX_COUNT,
  getEventPhotosExpireAt,
} from "../lib/eventPhotoRetention";
import {
  buildEventInviteUrl,
  createEventInviteLinkFields,
  createEventInvitePasscodeFields,
  createEventInviteTokenFields,
  decryptEventInviteToken,
} from "../lib/eventInviteLinks";
import {
  buildEventCheckinUrl,
  createEventCheckinLinkFields,
  decryptEventCheckinToken,
} from "../lib/eventCheckinLinks";

const router: IRouter = Router();
const eventWelcomeNoteStyleSchema = z.object({
  font: z.enum(["classic", "handwritten", "serif"]),
  color: z.enum(["ink", "forest", "soft"]),
  card: z.enum(["paper", "garden", "postcard", "guestbook"]),
}).strict();
const COOKIE = "met_venue_manager";
const CSRF_HEADER = "x-csrf-token";
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const VENUE_MANAGER_TERMS_VERSION = "venue-2026-09";
const RECOVERY_TTL_MS = 30 * 60 * 1000;
const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 5 * 60 * 1000;
const roles = ["owner", "manager", "editor"] as const;
type Role = (typeof roles)[number];
const contentRoles: readonly Role[] = ["owner", "manager", "editor"];
const rewardRoles: readonly Role[] = ["owner", "manager"];

const authLimit = createIpRateLimiter({
  windowMs: 15 * 60_000,
  max: 10,
  name: "venue-manager-auth",
});

function passwordIsStrong(password: string): boolean {
  return password.length >= 8 && /[a-z]/.test(password) && /[A-Z]/.test(password) && /\d/.test(password);
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function hashOpaque(value: string): string {
  return crypto.createHash("sha256").update(value).digest("base64url");
}

function randomToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

function deriveScryptKey(password: string, salt: string, keyLength: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keyLength, { N: 16_384, r: 8, p: 1 }, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
}

async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString("base64url");
  const hash = await deriveScryptKey(password, salt, 64);
  return `scrypt$${salt}$${hash.toString("base64url")}`;
}

async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const [algorithm, salt, encodedHash] = encoded.split("$");
  if (algorithm !== "scrypt" || !salt || !encodedHash) return false;
  const expected = Buffer.from(encodedHash, "base64url");
  const derived = await deriveScryptKey(password, salt, expected.length);
  return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
}

function cookieOptions(req: Request) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: req.secure || process.env["NODE_ENV"] === "production",
    signed: true,
    maxAge: SESSION_TTL_MS,
    path: "/api/venue-manager",
  };
}

type ManagerSession = {
  sessionId: number;
  managerId: number;
  csrfToken: string;
  expiresAt: Date;
};

async function getSession(req: Request): Promise<ManagerSession | null> {
  const token = req.signedCookies?.[COOKIE];
  if (typeof token !== "string") return null;
  const [session] = await db
    .select()
    .from(venueManagerSessionsTable)
    .where(and(
      eq(venueManagerSessionsTable.tokenHash, hashOpaque(token)),
      isNull(venueManagerSessionsTable.revokedAt),
      gt(venueManagerSessionsTable.expiresAt, new Date()),
    ))
    .limit(1);
  if (!session) return null;
  const manager = await db.select({ id: venueManagersTable.id })
    .from(venueManagersTable).where(eq(venueManagersTable.id, session.managerId)).limit(1);
  if (!manager[0]) return null;
  return {
    sessionId: session.id,
    managerId: session.managerId,
    csrfToken: session.csrfTokenHash,
    expiresAt: session.expiresAt,
  };
}

async function requireSession(req: Request, res: Response, next: NextFunction): Promise<void> {
  const session = await getSession(req);
  if (!session) {
    res.status(401).json({ message: "Your venue manager session has expired. Sign in again." });
    return;
  }
  req.venueManagerSession = session;
  next();
}

function requireCsrf(req: Request, res: Response, next: NextFunction): void {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const submitted = req.header(CSRF_HEADER);
  const session = req.venueManagerSession;
  if (!session || !submitted || !crypto.timingSafeEqual(Buffer.from(hashOpaque(submitted)), Buffer.from(session.csrfToken))) {
    res.status(403).json({ message: "Your security token is missing or invalid. Refresh and try again." });
    return;
  }
  next();
}

declare global {
  namespace Express {
    interface Request {
      venueManagerSession?: ManagerSession;
    }
  }
}

async function issueSession(
  req: Request,
  res: Response,
  managerId: number,
  expectedFirebaseUid: string | null,
): Promise<void> {
  const rawToken = randomToken();
  const csrfToken = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  const created = await db.transaction(async (tx) => {
    // Serialize session creation against Firebase linking. If linking obtains
    // the row lock first, stale legacy credentials cannot create a fresh
    // post-revocation session; if this runs first, linking revokes it.
    await tx.execute(sql`SELECT id FROM venue_managers WHERE id = ${managerId} FOR UPDATE`);
    const [manager] = await tx.select({ firebaseUid: venueManagersTable.firebaseUid })
      .from(venueManagersTable).where(eq(venueManagersTable.id, managerId)).limit(1);
    if (!manager || manager.firebaseUid !== expectedFirebaseUid) return false;
    const [session] = await tx.insert(venueManagerSessionsTable).values({
      managerId,
      tokenHash: hashOpaque(rawToken),
      csrfTokenHash: hashOpaque(csrfToken),
      expiresAt,
    }).returning({ id: venueManagerSessionsTable.id });
    if (!session) throw new Error("Unable to create venue manager session");
    return true;
  });
  if (!created) {
    res.status(409).json({
      message: expectedFirebaseUid
        ? "This Firebase identity is no longer linked to the venue manager account."
        : "This account now signs in with Firebase. Use Continue with Firebase instead.",
    });
    return;
  }
  res.cookie(COOKIE, rawToken, cookieOptions(req));
  res.json({ authenticated: true, csrfToken, expiresAt: expiresAt.toISOString() });
}

async function verifiedFirebaseIdentity(idToken: unknown): Promise<{ uid: string; email: string } | null> {
  if (typeof idToken !== "string" || !idToken) return null;
  try {
    const decoded = await adminAuth().verifyIdToken(idToken);
    if (typeof decoded.uid !== "string" || typeof decoded.email !== "string" ||
        !decoded.email.trim() || decoded.email_verified !== true) return null;
    return { uid: decoded.uid, email: normalizeEmail(decoded.email) };
  } catch {
    return null;
  }
}

function isSyntheticAdminOwnerUid(uid: string): boolean {
  return uid.startsWith("admin:") && !uid.startsWith("admin-managed:");
}

function isSyntheticWebOwnerUid(uid: string): boolean {
  return uid.startsWith("web:");
}

type VenueManagerTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Bind the synthetic owner identity used for an admin-created venue to the
 * verified Firebase UID. All affected rows are narrowly scoped to both the
 * prior UID and the venue's place ID. Immutable business attribution,
 * reward winners, guest history, and audit rows are intentionally untouched.
 */
async function bindSyntheticOwner(
  tx: VenueManagerTransaction,
  businessId: number,
  managerId: number,
  firebaseUid: string,
): Promise<void> {
  const [row] = await tx.select({
    business: venueBusinessesTable,
    profile: venueOwnerProfilesTable,
  }).from(venueBusinessesTable)
    .innerJoin(venueOwnerProfilesTable, eq(venueBusinessesTable.venueOwnerProfileId, venueOwnerProfilesTable.id))
    .where(eq(venueBusinessesTable.id, businessId))
    .limit(1);
  if (!row) return;

  // Public web applications keep a unique synthetic profile owner UID. Their
  // approved business already has a placeholder owner membership for that UID.
  // Convert only that exact branch membership after the email-bound,
  // single-use registration token has been verified; do not rewrite the
  // profile UID, which may not be globally unique for a manager with branches.
  if (isSyntheticWebOwnerUid(row.profile.ownerUid)) {
    const [placeholder] = await tx.select().from(venueMembershipsTable).where(and(
      eq(venueMembershipsTable.businessId, businessId),
      eq(venueMembershipsTable.role, "owner"),
      eq(venueMembershipsTable.status, "active"),
      eq(venueMembershipsTable.uid, row.profile.ownerUid),
      isNull(venueMembershipsTable.managerId),
    )).limit(1).for("update");
    if (!placeholder) throw new Error("firebase_owner_membership_collision");

    const [boundMembership] = await tx.update(venueMembershipsTable).set({
      // The manager ID is the canonical link for web applications. Leaving
      // uid null keeps the legacy UID-only owner app resolver from picking an
      // arbitrary branch when this account manages several listings.
      uid: null,
      managerId,
      acceptedAt: placeholder.acceptedAt ?? new Date(),
      updatedAt: new Date(),
    }).where(and(
      eq(venueMembershipsTable.id, placeholder.id),
      eq(venueMembershipsTable.uid, row.profile.ownerUid),
      isNull(venueMembershipsTable.managerId),
    )).returning({ id: venueMembershipsTable.id });
    if (!boundMembership) throw new Error("firebase_owner_membership_collision");
    return;
  }

  if (!isSyntheticAdminOwnerUid(row.profile.ownerUid)) return;

  const oldUid = row.profile.ownerUid;
  const [firebaseProfile] = await tx.select({ id: venueOwnerProfilesTable.id })
    .from(venueOwnerProfilesTable)
    .where(eq(venueOwnerProfilesTable.ownerUid, firebaseUid))
    .limit(1);
  if (firebaseProfile && firebaseProfile.id !== row.profile.id) {
    throw new Error("firebase_owner_uid_collision");
  }

  const [activeOwner] = await tx.select().from(venueMembershipsTable).where(and(
    eq(venueMembershipsTable.businessId, businessId),
    eq(venueMembershipsTable.role, "owner"),
    eq(venueMembershipsTable.status, "active"),
  )).limit(1);
  if (activeOwner && activeOwner.managerId !== managerId && activeOwner.uid !== oldUid) {
    throw new Error("firebase_owner_membership_collision");
  }

  const [boundProfile] = await tx.update(venueOwnerProfilesTable)
    .set({ ownerUid: firebaseUid, updatedAt: new Date() })
    .where(and(
      eq(venueOwnerProfilesTable.id, row.profile.id),
      eq(venueOwnerProfilesTable.ownerUid, oldUid),
    ))
    .returning({ id: venueOwnerProfilesTable.id });
  if (!boundProfile) throw new Error("firebase_owner_uid_collision");

  // Existing admin-created owner memberships are converted in place so the
  // unique active-owner invariant remains authoritative.
  const [legacyOwnerMembership] = await tx.select().from(venueMembershipsTable).where(and(
    eq(venueMembershipsTable.businessId, businessId),
    eq(venueMembershipsTable.role, "owner"),
    eq(venueMembershipsTable.uid, oldUid),
  )).limit(1);
  if (legacyOwnerMembership) {
    await tx.update(venueMembershipsTable).set({
      uid: firebaseUid,
      managerId,
      status: "active",
      acceptedAt: legacyOwnerMembership.acceptedAt ?? new Date(),
      updatedAt: new Date(),
    }).where(eq(venueMembershipsTable.id, legacyOwnerMembership.id));
  } else if (!activeOwner) {
    await tx.insert(venueMembershipsTable).values({
      businessId, managerId, uid: firebaseUid, role: "owner", status: "active", acceptedAt: new Date(),
    });
  } else if (activeOwner.managerId === managerId) {
    await tx.update(venueMembershipsTable).set({ uid: firebaseUid, updatedAt: new Date() })
      .where(eq(venueMembershipsTable.id, activeOwner.id));
  }

  await tx.update(venueEventsTable).set({ ownerUid: firebaseUid, updatedAt: new Date() })
    .where(and(eq(venueEventsTable.ownerUid, oldUid), eq(venueEventsTable.placeId, row.business.placeId)));
  await tx.update(venueRewardsTable).set({ ownerUid: firebaseUid, updatedAt: new Date() })
    .where(and(eq(venueRewardsTable.ownerUid, oldUid), eq(venueRewardsTable.placeId, row.business.placeId)));
  await tx.update(venueAnnouncementsTable).set({ ownerUid: firebaseUid, updatedAt: new Date() })
    .where(and(eq(venueAnnouncementsTable.ownerUid, oldUid), eq(venueAnnouncementsTable.placeId, row.business.placeId)));

  await tx.insert(venueMembershipAuditTable).values({
    businessId,
    membershipId: legacyOwnerMembership?.id ?? activeOwner?.id ?? null,
    eventType: "ownership_transferred",
    actorUid: firebaseUid,
    subjectUid: firebaseUid,
    fromRole: "owner",
    toRole: "owner",
    fromStatus: legacyOwnerMembership?.status ?? activeOwner?.status ?? "active",
    toStatus: "active",
    metadata: JSON.stringify({ source: "firebase_identity_link", previousOwnerUid: oldUid }),
  });
}

function sendIdentityConflict(res: Response, error: unknown): boolean {
  const message = error instanceof Error ? error.message : "";
  if (message === "firebase_owner_uid_collision" || message === "firebase_owner_membership_collision") {
    res.status(409).json({ code: "owner_uid_collision", message: "This Firebase account already owns a different venue. No venue data was changed." });
    return true;
  }
  if ((error as { code?: string } | null)?.code === "23505") {
    res.status(409).json({ code: "identity_collision", message: "This Firebase identity conflicts with an existing account or venue owner. No data was changed." });
    return true;
  }
  return false;
}

async function activeMembership(managerId: number, businessId: number, permitted: readonly Role[]): Promise<{
  id: number; businessId: number; role: Role; status: string;
} | null> {
  const [membership] = await db.select().from(venueMembershipsTable).where(and(
    eq(venueMembershipsTable.managerId, managerId),
    eq(venueMembershipsTable.businessId, businessId),
    eq(venueMembershipsTable.status, "active"),
  )).limit(1);
  if (!membership || !permitted.includes(membership.role)) return null;
  const [business] = await db.select({ id: venueBusinessesTable.id, isActive: venueBusinessesTable.isActive })
    .from(venueBusinessesTable).where(eq(venueBusinessesTable.id, businessId)).limit(1);
  return business?.isActive ? membership as { id: number; businessId: number; role: Role; status: string } : null;
}

async function requireBusinessRole(req: Request, res: Response, permitted: readonly Role[]): Promise<{
  id: number; businessId: number; role: Role; status: string;
} | null> {
  const businessId = Number(req.params["businessId"]);
  if (!Number.isInteger(businessId) || businessId < 1) {
    res.status(400).json({ message: "Invalid business id" });
    return null;
  }
  const membership = await activeMembership(req.venueManagerSession!.managerId, businessId, permitted);
  if (!membership) {
    res.status(403).json({ message: "You are not authorized to manage this venue." });
    return null;
  }
  return membership;
}

function serializeEvent(event: typeof venueEventsTable.$inferSelect) {
  const {
    ownerUid: _ownerUid,
    inviteTokenHash: _inviteTokenHash,
    inviteTokenEncrypted: _inviteTokenEncrypted,
    invitePasscodeSalt: _invitePasscodeSalt,
    invitePasscodeHash: _invitePasscodeHash,
    checkinTokenHash: _checkinTokenHash,
    checkinTokenEncrypted: _checkinTokenEncrypted,
    ...serialized
  } = event;
  return {
    ...serialized,
    welcomeNoteStyle:
      event.welcomeNoteStyle ?? DEFAULT_EVENT_WELCOME_NOTE_STYLE,
    inviteLinkEnabled: Boolean(event.inviteTokenHash),
    invitePasscodeRequired: Boolean(event.invitePasscodeHash),
  };
}

function parseReminderOffsets(value: unknown, fallback: number[]): number[] | null {
  if (value === undefined) return fallback;
  if (
    !Array.isArray(value) ||
    value.length > 2 ||
    value.some((offset) => offset !== 24 && offset !== 2) ||
    new Set(value).size !== value.length
  ) {
    return null;
  }
  return value as number[];
}

async function validateVenueEventInvitees(placeId: string, value: unknown): Promise<string[] | null> {
  if (!Array.isArray(value) || value.length > 200 || value.some((uid) => typeof uid !== "string" || !uid.trim() || uid.length > 128)) {
    return null;
  }
  const inviteeUids = [...new Set(value as string[])];
  if (!inviteeUids.length) return inviteeUids;
  const [venueVisitors, pastEventAttendees] = await Promise.all([
    db
      .select({ uid: hubCheckinsTable.userUid })
      .from(hubCheckinsTable)
      .where(and(
        eq(hubCheckinsTable.placeId, placeId),
        inArray(hubCheckinsTable.userUid, inviteeUids),
      ))
      .groupBy(hubCheckinsTable.userUid),
    db
      .select({ uid: eventAttendanceTable.userUid })
      .from(eventAttendanceTable)
      .innerJoin(venueEventsTable, eq(venueEventsTable.id, eventAttendanceTable.eventId))
      .where(and(
        eq(eventAttendanceTable.eventType, "venue"),
        eq(venueEventsTable.placeId, placeId),
        eq(venueEventsTable.isHidden, false),
        inArray(eventAttendanceTable.userUid, inviteeUids),
      ))
      .groupBy(eventAttendanceTable.userUid),
  ]);
  const verifiedUids = new Set([
    ...venueVisitors.map((row) => row.uid),
    ...pastEventAttendees.map((row) => row.uid),
  ]);
  return inviteeUids.every((uid) => verifiedUids.has(uid)) ? inviteeUids : null;
}

function serializeReward(reward: typeof venueRewardsTable.$inferSelect) {
  const { ownerUid: _ownerUid, winnerUid: _winnerUid, ...serialized } = reward;
  return serialized;
}

function serializeAnnouncement(announcement: typeof venueAnnouncementsTable.$inferSelect) {
  const { ownerUid: _ownerUid, ...serialized } = announcement;
  return serialized;
}

function validDate(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? null : date;
}

function optionalText(value: unknown, max: number): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "string") return undefined;
  return value.trim().slice(0, max) || null;
}

function validPosterDesign(value: unknown): value is VenueQrPosterDesign {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const design = value as Record<string, unknown>;
  const hex = /^#[0-9a-f]{6}$/i;
  const imageUrl = (url: unknown) => url === null || (
    typeof url === "string" && url.length <= 2000 &&
    (
      /^\/api\/storage\/objects\/uploads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(url) ||
      (() => { try { return ["https:", "http:"].includes(new URL(url).protocol); } catch { return false; } })()
    )
  );
  const validImagePosition = (position: unknown) => {
    if (!position || typeof position !== "object" || Array.isArray(position)) return false;
    const { x, y, width, height } = position as Record<string, unknown>;
    return typeof x === "number" && Number.isFinite(x) && x >= 3 && x <= 97 &&
      typeof y === "number" && Number.isFinite(y) && y >= 3 && y <= 97 &&
      typeof width === "number" && Number.isFinite(width) && width >= 5 && width <= 80 &&
      typeof height === "number" && Number.isFinite(height) && height >= 5 && height <= 80 &&
      x - width / 2 >= 0 && x + width / 2 <= 100 &&
      y - height / 2 >= 0 && y + height / 2 <= 100 &&
      !(x - width / 2 < 80 && x + width / 2 > 20 &&
        y - height / 2 < 90 && y + height / 2 > 50);
  };
  if (
    typeof design.heading !== "string" || design.heading.length > 100 ||
    typeof design.subheading !== "string" || design.subheading.length > 180 ||
    typeof design.footer !== "string" || design.footer.length > 140 ||
    !["sans", "serif"].includes(String(design.fontFamily)) ||
    !Number.isInteger(design.titleFontSize) || Number(design.titleFontSize) < 24 || Number(design.titleFontSize) > 72 ||
    !Number.isInteger(design.bodyFontSize) || Number(design.bodyFontSize) < 12 || Number(design.bodyFontSize) > 36 ||
    !hex.test(String(design.textColor)) || !hex.test(String(design.accentColor)) ||
    !hex.test(String(design.backgroundColor)) || !hex.test(String(design.qrForegroundColor)) ||
    !imageUrl(design.logoUrl) || !imageUrl(design.imageUrl)
  ) return false;
  const decorativeImages = design.decorativeImages;
  if (decorativeImages !== undefined) {
    if (!Array.isArray(decorativeImages) || decorativeImages.length > 12) return false;
    const ids = new Set<string>();
    for (const item of decorativeImages) {
      if (!item || typeof item !== "object" || Array.isArray(item)) return false;
      const image = item as Record<string, unknown>;
      if (
        typeof image.id !== "string" || !/^[a-zA-Z0-9_-]{1,36}$/.test(image.id) || ids.has(image.id) ||
        !imageUrl(image.url) || image.url === null ||
        !validImagePosition(image.position)
      ) return false;
      ids.add(image.id);
    }
  }
  const validPosition = (position: unknown) => {
    if (!position || typeof position !== "object" || Array.isArray(position)) return false;
    const { x, y, fontSize, width } = position as Record<string, unknown>;
    return typeof x === "number" && Number.isFinite(x) && x >= 3 && x <= 97 &&
      typeof y === "number" && Number.isFinite(y) && y >= 3 && y <= 97 &&
      !(x >= 20 && x <= 80 && y >= 50 && y <= 90) &&
      (fontSize === undefined || (typeof fontSize === "number" && Number.isFinite(fontSize) && fontSize >= 8 && fontSize <= 96)) &&
      (width === undefined || (typeof width === "number" && Number.isFinite(width) && width >= 8 && width <= 90));
  };
  const positions = design.textPositions;
  if (positions !== undefined) {
    if (!positions || typeof positions !== "object" || Array.isArray(positions)) return false;
    const allowed = new Set(["brandMark", "brandLabel", "kicker", "venueName", "heading", "subheading", "scanNote", "footer"]);
    if (Object.entries(positions).some(([key, position]) => !allowed.has(key) || !validPosition(position))) return false;
  }
  const imagePositions = design.imagePositions;
  if (imagePositions !== undefined) {
    if (!imagePositions || typeof imagePositions !== "object" || Array.isArray(imagePositions)) return false;
    const allowed = new Set(["logo", "decoration"]);
    if (Object.entries(imagePositions).some(([key, position]) => !allowed.has(key) || !validImagePosition(position))) return false;
  }
  const textContent = design.textContent;
  if (textContent !== undefined) {
    if (!textContent || typeof textContent !== "object" || Array.isArray(textContent)) return false;
    const lengths: Record<string, number> = { brandMark: 4, brandLabel: 48, kicker: 80, venueName: 80, heading: 100, subheading: 180, scanNote: 100, footer: 140 };
    if (Object.entries(textContent).some(([key, text]) => !(key in lengths) || typeof text !== "string" || text.length > lengths[key]!)) return false;
  }
  const boxes = design.textBoxes;
  if (boxes !== undefined) {
    if (!Array.isArray(boxes) || boxes.length > 16) return false;
    const ids = new Set<string>();
    for (const item of boxes) {
      if (!item || typeof item !== "object" || Array.isArray(item)) return false;
      const box = item as Record<string, unknown>;
      if (
        typeof box.id !== "string" || !/^[a-zA-Z0-9_-]{1,36}$/.test(box.id) || ids.has(box.id) ||
        typeof box.text !== "string" || box.text.length > 140 ||
        !validPosition(box) ||
        !Number.isInteger(box.fontSize) || Number(box.fontSize) < 8 || Number(box.fontSize) > 96 ||
        (box.width !== undefined && (typeof box.width !== "number" || !Number.isFinite(box.width) || box.width < 8 || box.width > 90)) ||
        !hex.test(String(box.color)) ||
        !["left", "center", "right"].includes(String(box.align))
      ) return false;
      ids.add(box.id);
    }
  }
  const channels = String(design.qrForegroundColor).slice(1).match(/.{2}/g)!.map((part) => parseInt(part, 16) / 255);
  const luminance = channels.map((c) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i]!, 0);
  return 1.05 / (luminance + 0.05) >= 4.5;
}

async function businessWithProfile(businessId: number) {
  const [row] = await db.select({
    business: venueBusinessesTable,
    profile: venueOwnerProfilesTable,
  }).from(venueBusinessesTable)
    .innerJoin(venueOwnerProfilesTable, eq(venueBusinessesTable.venueOwnerProfileId, venueOwnerProfilesTable.id))
    .where(eq(venueBusinessesTable.id, businessId))
    .limit(1);
  return row ?? null;
}

function serializeBusiness(row: NonNullable<Awaited<ReturnType<typeof businessWithProfile>>>, role: Role) {
  return {
    businessId: row.business.id,
    placeId: row.business.placeId,
    legalName: row.business.legalName,
    placeName: row.profile.placeName,
    businessName: row.profile.businessName,
    venueType: row.profile.venueType,
    tagline: row.profile.tagline,
    description: row.profile.description,
    coverPhotoUrl: row.profile.coverPhotoUrl,
    logoUrl: row.profile.logoUrl,
    phone: row.profile.phone,
    websiteUrl: row.profile.websiteUrl,
    publicEmail: row.profile.publicEmail,
    openingHours: row.profile.openingHours,
    checkInMode: row.profile.checkInMode,
    qrPosterDesign: row.business.qrPosterDesign ?? null,
    role,
    isActive: row.business.isActive,
  };
}

router.get("/venue-manager/firebase-config", (_req, res): void => {
  const config = getVenueManagerFirebaseConfig();
  if (!config) {
    res.status(503).json({ message: "Venue Manager Firebase sign-in is not configured." });
    return;
  }
  res.json(config);
});

router.post("/venue-manager/session/firebase", authLimit, async (req, res): Promise<void> => {
  const identity = await verifiedFirebaseIdentity(req.body?.idToken);
  if (!identity) {
    res.status(401).json({ message: "A valid Firebase sign-in is required." });
    return;
  }
  // Firebase UID is the only account lookup. Email is never an authorization
  // key, including for this transition response.
  const [manager] = await db.select().from(venueManagersTable)
    .where(eq(venueManagersTable.firebaseUid, identity.uid)).limit(1);
  if (!manager) {
    const emailMatches = await db.select({ firebaseUid: venueManagersTable.firebaseUid })
      .from(venueManagersTable)
      .where(sql`lower(btrim(${venueManagersTable.email})) = ${identity.email}`)
      .limit(2);
    if (emailMatches.length > 1) {
      res.status(409).json({ message: "Multiple venue manager accounts match this email. Contact support before signing in." });
      return;
    }
    if (emailMatches[0] && !emailMatches[0].firebaseUid) {
      res.status(409).json({ code: "link_required", message: "This existing venue manager account must be securely linked using its current password before Firebase sign-in." });
      return;
    }
    res.status(404).json({ message: "No venue manager account is linked to this Firebase identity." });
    return;
  }
  await db.update(venueManagersTable)
    .set({ lastLoginAt: new Date(), updatedAt: new Date() })
    .where(eq(venueManagersTable.id, manager.id));
  await issueSession(req, res, manager.id, identity.uid);
});

router.post("/venue-manager/link/firebase", authLimit, async (req, res): Promise<void> => {
  const identity = await verifiedFirebaseIdentity(req.body?.idToken);
  const legacyPassword = typeof req.body?.legacyPassword === "string" ? req.body.legacyPassword : "";
  if (!identity || !legacyPassword) {
    res.status(400).json({ message: "A valid Firebase sign-in and current venue manager password are required." });
    return;
  }
  const emailMatches = await db.select().from(venueManagersTable)
    .where(sql`lower(btrim(${venueManagersTable.email})) = ${identity.email}`).limit(2);
  if (emailMatches.length > 1) {
    res.status(409).json({ message: "Multiple venue manager accounts match this email. Contact support before linking." });
    return;
  }
  const manager = emailMatches[0];
  if (!manager) {
    res.status(404).json({ message: "No legacy venue manager account matches this verified email." });
    return;
  }
  if (manager.firebaseUid) {
    res.status(409).json({ message: "This venue manager account is already linked to Firebase." });
    return;
  }
  const [uidOwner] = await db.select({ id: venueManagersTable.id }).from(venueManagersTable)
    .where(eq(venueManagersTable.firebaseUid, identity.uid)).limit(1);
  if (uidOwner) {
    res.status(409).json({ message: "This Firebase identity is already linked to another venue manager account." });
    return;
  }
  if (manager.lockedUntil && manager.lockedUntil > new Date()) {
    res.set("Retry-After", String(Math.ceil((manager.lockedUntil.getTime() - Date.now()) / 1000)));
    res.status(429).json({ message: "This account is temporarily locked." });
    return;
  }
  if (!(await verifyPassword(legacyPassword, manager.passwordHash))) {
    const lockoutUntil = new Date(Date.now() + LOCKOUT_DURATION_MS);
    const [attempt] = await db.update(venueManagersTable).set({
      failedLoginAttempts: sql`${venueManagersTable.failedLoginAttempts} + 1`,
      lockedUntil: sql`CASE WHEN ${venueManagersTable.failedLoginAttempts} + 1 >= ${MAX_FAILED_LOGIN_ATTEMPTS} THEN ${lockoutUntil}::timestamptz ELSE NULL::timestamptz END`,
      updatedAt: new Date(),
    }).where(and(
      eq(venueManagersTable.id, manager.id),
      isNull(venueManagersTable.firebaseUid),
    )).returning({ lockedUntil: venueManagersTable.lockedUntil });
    if (!attempt) {
      res.status(409).json({ message: "This venue manager account has already been linked to a Firebase identity." });
      return;
    }
    if (attempt.lockedUntil) res.set("Retry-After", String(Math.ceil((attempt.lockedUntil.getTime() - Date.now()) / 1000)));
    res.status(attempt.lockedUntil ? 429 : 401).json({
      message: attempt.lockedUntil ? "This account is temporarily locked." : "Invalid email or password.",
    });
    return;
  }

  try {
    await db.transaction(async (tx) => {
      const [bound] = await tx.update(venueManagersTable).set({
        firebaseUid: identity.uid,
        failedLoginAttempts: 0,
        lockedUntil: null,
        updatedAt: new Date(),
      }).where(and(
        eq(venueManagersTable.id, manager.id),
        isNull(venueManagersTable.firebaseUid),
      )).returning({ id: venueManagersTable.id });
      if (!bound) throw new Error("firebase_manager_link_race");
      const owned = await tx.select({ businessId: venueMembershipsTable.businessId })
        .from(venueMembershipsTable)
        .where(and(
          eq(venueMembershipsTable.managerId, manager.id),
          eq(venueMembershipsTable.role, "owner"),
          eq(venueMembershipsTable.status, "active"),
        ));
      for (const membership of owned) {
        await bindSyntheticOwner(tx, membership.businessId, manager.id, identity.uid);
      }
      await tx.update(venueManagerSessionsTable).set({ revokedAt: new Date() })
        .where(and(
          eq(venueManagerSessionsTable.managerId, manager.id),
          isNull(venueManagerSessionsTable.revokedAt),
        ));
    });
  } catch (error) {
    if (sendIdentityConflict(res, error)) return;
    if (error instanceof Error && error.message === "firebase_manager_link_race") {
      res.status(409).json({ message: "This venue manager account has already been linked to a Firebase identity." });
      return;
    }
    throw error;
  }
  await issueSession(req, res, manager.id, identity.uid);
});

router.post("/venue-manager/session", authLimit, async (req, res): Promise<void> => {
  const email = typeof req.body?.email === "string" ? normalizeEmail(req.body.email) : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (!email || !password) {
    res.status(400).json({ message: "Email and password are required." });
    return;
  }
  const emailMatches = await db.select().from(venueManagersTable)
    .where(sql`lower(btrim(${venueManagersTable.email})) = ${email}`).limit(2);
  if (emailMatches.length > 1) {
    res.status(409).json({ message: "Multiple venue manager accounts match this email. Contact support." });
    return;
  }
  const manager = emailMatches[0];
  if (manager?.firebaseUid) {
    res.status(409).json({ message: "This account now signs in with Firebase. Use Continue with Firebase instead of the venue manager password." });
    return;
  }
  if (!manager || (manager.lockedUntil && manager.lockedUntil > new Date())) {
    if (manager?.lockedUntil) res.set("Retry-After", String(Math.ceil((manager.lockedUntil.getTime() - Date.now()) / 1000)));
    res.status(manager?.lockedUntil ? 429 : 401).json({ message: manager?.lockedUntil ? "This account is temporarily locked." : "Invalid email or password." });
    return;
  }
  if (!(await verifyPassword(password, manager.passwordHash))) {
    const attempts = manager.failedLoginAttempts + 1;
    await db.update(venueManagersTable).set({
      failedLoginAttempts: attempts,
      lockedUntil: attempts >= MAX_FAILED_LOGIN_ATTEMPTS ? new Date(Date.now() + LOCKOUT_DURATION_MS) : null,
      updatedAt: new Date(),
    }).where(eq(venueManagersTable.id, manager.id));
    res.status(401).json({ message: "Invalid email or password." });
    return;
  }
  await db.update(venueManagersTable).set({ failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date(), updatedAt: new Date() })
    .where(eq(venueManagersTable.id, manager.id));
  await issueSession(req, res, manager.id, null);
});

// The CSRF token is never stored client-readable server-side (only its hash),
// so a page reload cannot recover it. Rotate and return a fresh token here so
// a valid cookie session can always bootstrap mutations without re-login.
router.get("/venue-manager/session", requireSession, async (req, res): Promise<void> => {
  const csrfToken = randomToken();
  await db.update(venueManagerSessionsTable)
    .set({ csrfTokenHash: hashOpaque(csrfToken) })
    .where(eq(venueManagerSessionsTable.id, req.venueManagerSession!.sessionId));
  res.json({ authenticated: true, csrfToken, expiresAt: req.venueManagerSession!.expiresAt.toISOString() });
});

router.delete("/venue-manager/session", requireSession, requireCsrf, async (req, res) => {
  await db.update(venueManagerSessionsTable).set({ revokedAt: new Date() })
    .where(eq(venueManagerSessionsTable.id, req.venueManagerSession!.sessionId));
  res.clearCookie(COOKIE, cookieOptions(req));
  res.status(204).end();
});

// ── Current manager's Met account linkage ───────────────────────────────────
// Returns { linked: boolean, email: string } without any business scoping —
// only the session is needed.  Used by the Guests page to show a warning
// before the manager tries to send a reveal and gets a 422.
router.get("/venue-manager/me/met-profile", requireSession, async (req, res): Promise<void> => {
  const [managerRow] = await db
    .select({
      email: venueManagersTable.email,
      firebaseUid: venueManagersTable.firebaseUid,
    })
    .from(venueManagersTable)
    .where(eq(venueManagersTable.id, req.venueManagerSession!.managerId))
    .limit(1);
  if (!managerRow) {
    res.status(401).json({ message: "Session manager not found." });
    return;
  }
  try {
    const firebaseUser = await adminAuth().getUserByEmail(managerRow.email);
    res.json({
      linked: true,
      firebaseAccountLinked:
        managerRow.firebaseUid === firebaseUser.uid &&
        firebaseUser.emailVerified === true &&
        normalizeEmail(firebaseUser.email ?? "") === normalizeEmail(managerRow.email),
      email: managerRow.email,
    });
  } catch (err: unknown) {
    // Only treat a confirmed "user not found" as unlinked.
    // All other errors (network, mis-configured credentials, transient
    // Firebase outage) should NOT silently disable the Guests feature —
    // surface them as a 503 so the client can show a "try again" state
    // instead of incorrectly presenting the "create a Met account" banner.
    const code = (err as { code?: string }).code;
    if (code === "auth/user-not-found") {
      res.json({ linked: false, firebaseAccountLinked: false, email: managerRow.email });
    } else {
      res.status(503).json({ message: "Unable to verify Met account link right now. Please try again." });
    }
  }
});

router.get("/venue-manager/businesses", requireSession, async (req, res): Promise<void> => {
  const rows = await db.select({
    membership: venueMembershipsTable,
    business: venueBusinessesTable,
    profile: venueOwnerProfilesTable,
  }).from(venueMembershipsTable)
    .innerJoin(venueBusinessesTable, eq(venueMembershipsTable.businessId, venueBusinessesTable.id))
    .innerJoin(venueOwnerProfilesTable, eq(venueBusinessesTable.venueOwnerProfileId, venueOwnerProfilesTable.id))
    .where(and(
      eq(venueMembershipsTable.managerId, req.venueManagerSession!.managerId),
      eq(venueMembershipsTable.status, "active"),
      eq(venueBusinessesTable.isActive, true),
    ))
    .orderBy(venueOwnerProfilesTable.placeName);
  res.json({ businesses: rows.map((row) => serializeBusiness({ business: row.business, profile: row.profile }, row.membership.role as Role)) });
});

router.get("/venue-manager/businesses/:businessId", requireSession, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, roles);
  if (!membership) return;
  const row = await businessWithProfile(membership.businessId);
  if (!row) {
    res.status(404).json({ message: "Venue not found." });
    return;
  }
  res.json(serializeBusiness(row, membership.role));
});

router.patch("/venue-manager/businesses/:businessId", requireSession, requireCsrf, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, contentRoles);
  if (!membership) return;
  const current = await businessWithProfile(membership.businessId);
  if (!current) {
    res.status(404).json({ message: "Venue not found." });
    return;
  }
  const businessName = optionalText(req.body?.businessName, 255);
  const tagline = optionalText(req.body?.tagline, 160);
  const venueType = req.body?.venueType;
  if (venueType !== undefined && !(venueCategories as readonly unknown[]).includes(venueType)) {
    res.status(400).json({ message: "Choose a valid venue type." });
    return;
  }
  const checkInMode = req.body?.checkInMode;
  if (checkInMode !== undefined && checkInMode !== "open" && checkInMode !== "qr_only") {
    res.status(400).json({ message: "Choose open check-in or QR-only check-in." });
    return;
  }
  const description = optionalText(req.body?.description, 1000);
  const coverPhotoUrl = optionalText(req.body?.coverPhotoUrl, 2000);
  const logoUrl = optionalText(req.body?.logoUrl, 2000);
  const phone = optionalText(req.body?.phone, 60);
  const websiteUrl = optionalText(req.body?.websiteUrl, 2000);
  if (websiteUrl) {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(websiteUrl);
    } catch {
      res.status(400).json({ message: "Website URL is not valid. Make sure it starts with https:// or http://." });
      return;
    }
    if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
      res.status(400).json({ message: "Website URL must start with https:// or http://." });
      return;
    }
  }
  const publicEmail = optionalText(req.body?.publicEmail, 320);
  let qrPosterDesign: VenueQrPosterDesign | null | undefined;
  if (Object.prototype.hasOwnProperty.call(req.body ?? {}, "qrPosterDesign")) {
    if (req.body.qrPosterDesign === null) {
      qrPosterDesign = null;
    } else if (!validPosterDesign(req.body.qrPosterDesign)) {
      res.status(400).json({ message: "The poster design is invalid. Check its text, colors, image URLs, and QR contrast." });
      return;
    } else {
      qrPosterDesign = req.body.qrPosterDesign;
    }
  }
  let openingHours: Record<string, { open: string; close: string } | null> | undefined;
  if (req.body?.openingHours !== undefined) {
    if (req.body.openingHours === null) {
      openingHours = undefined; // ignore explicit null — use existing value
    } else if (typeof req.body.openingHours !== "object" || Array.isArray(req.body.openingHours)) {
      res.status(400).json({ message: "openingHours must be an object." });
      return;
    } else {
      const days = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;
      const validated: Record<string, { open: string; close: string } | null> = {};
      const TIME_RE = /^\d{2}:\d{2}$/;
      for (const day of days) {
        const v = (req.body.openingHours as Record<string, unknown>)[day];
        if (v === undefined) continue;
        if (v === null) { validated[day] = null; continue; }
        if (typeof v !== "object" || Array.isArray(v)) {
          res.status(400).json({ message: `openingHours.${day} must be an object with open/close or null.` });
          return;
        }
        const { open, close } = v as Record<string, unknown>;
        if (typeof open !== "string" || typeof close !== "string" || !TIME_RE.test(open) || !TIME_RE.test(close)) {
          res.status(400).json({ message: `openingHours.${day}.open and .close must be HH:MM strings (e.g. "09:00").` });
          return;
        }
        validated[day] = { open, close };
      }
      openingHours = validated;
    }
  }
  const profilePatch = Object.fromEntries(Object.entries({ businessName, venueType, checkInMode, ...(venueType !== undefined ? { venueTypeSource: "manual" } : {}), tagline, description, coverPhotoUrl, logoUrl, phone, websiteUrl, publicEmail, openingHours })
    .filter(([, value]) => value !== undefined));
  if (membership.role === "editor" && Object.keys(profilePatch).length) {
    res.status(403).json({ message: "Editors can customize the poster but cannot change venue profile details." });
    return;
  }
  if (!Object.keys(profilePatch).length && qrPosterDesign === undefined) {
    res.status(400).json({ message: "Provide at least one business detail to update." });
    return;
  }
  let business = current.business;
  let profile = current.profile;
  let previousPosterDesign: VenueQrPosterDesign | null | undefined;
  let posterSaveSucceeded = false;
  if (qrPosterDesign !== undefined) {
    previousPosterDesign = current.business.qrPosterDesign;
    const [updatedBusiness] = await db.update(venueBusinessesTable).set({
      qrPosterDesign,
      updatedAt: new Date(),
    }).where(eq(venueBusinessesTable.id, current.business.id)).returning();
    if (updatedBusiness) {
      business = updatedBusiness;
      posterSaveSucceeded = true;
    }
  }
  if (Object.keys(profilePatch).length) {
    const [updatedProfile] = await db.update(venueOwnerProfilesTable).set({ ...profilePatch, updatedAt: new Date() })
      .where(eq(venueOwnerProfilesTable.id, current.profile.id)).returning();
    if (updatedProfile) profile = updatedProfile;
  }
  if (posterSaveSucceeded && qrPosterDesign !== undefined) {
    await cleanupUnusedPosterImages(
      previousPosterDesign,
      business.qrPosterDesign,
      (err) => req.log?.warn({ err, businessId: current.business.id }, "Unable to clean up an unused venue poster image."),
    );
  }
  res.json(serializeBusiness({ business, profile }, membership.role));
});

router.get("/venue-manager/businesses/:businessId/events", requireSession, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, roles);
  if (!membership) return;
  const business = await businessWithProfile(membership.businessId);
  if (!business) return void res.status(404).json({ message: "Venue not found." });
  const events = await db.select().from(venueEventsTable)
    .where(eq(venueEventsTable.placeId, business.business.placeId))
    .orderBy(desc(venueEventsTable.startsAt));
  res.json({ events: events.map(serializeEvent) });
});

router.post("/venue-manager/businesses/:businessId/events", requireSession, requireCsrf, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, contentRoles);
  if (!membership) return;
  const business = await businessWithProfile(membership.businessId);
  const title = optionalText(req.body?.title, 120);
  const startsAt = validDate(req.body?.startsAt);
  if (!business || !title || !startsAt) return void res.status(400).json({ message: "An event title and start time are required." });
  if (startsAt <= new Date()) return void res.status(400).json({ message: "Event start time must be in the future." });
  const rawWelcomeNote = req.body?.welcomeNote;
  if (
    rawWelcomeNote !== undefined &&
    rawWelcomeNote !== null &&
    (typeof rawWelcomeNote !== "string" || rawWelcomeNote.trim().length > 300)
  ) {
    return void res.status(400).json({ message: "Welcome notes must be 300 characters or fewer." });
  }
  const welcomeNote = typeof rawWelcomeNote === "string"
    ? rawWelcomeNote.trim() || null
    : null;
  const parsedWelcomeNoteStyle = req.body?.welcomeNoteStyle === undefined
    ? { success: true as const, data: DEFAULT_EVENT_WELCOME_NOTE_STYLE }
    : eventWelcomeNoteStyleSchema.safeParse(req.body.welcomeNoteStyle);
  if (!parsedWelcomeNoteStyle.success) {
    return void res.status(400).json({ message: "Choose a valid welcome note style." });
  }
  const endsAt = req.body?.endsAt === null ? null : validDate(req.body?.endsAt);
  if (req.body?.endsAt !== undefined && req.body?.endsAt !== null && !endsAt) return void res.status(400).json({ message: "Use a valid event end time." });
  if (endsAt && endsAt <= startsAt) return void res.status(400).json({ message: "Event end time must be after the start time." });
  const capacityLimit = req.body?.capacityLimit === undefined ? undefined : req.body?.capacityLimit === null ? null : Number(req.body?.capacityLimit);
  if (capacityLimit !== undefined && capacityLimit !== null && (!Number.isInteger(capacityLimit) || capacityLimit < 1)) return void res.status(400).json({ message: "Capacity must be a positive whole number." });
  const reminderOffsetsHours = parseReminderOffsets(req.body?.reminderOffsetsHours, [24, 2]);
  if (!reminderOffsetsHours) return void res.status(400).json({ message: "Choose valid event reminder times." });
  const visibility = req.body?.visibility === undefined ? "public" : req.body.visibility;
  if (visibility !== "public" && visibility !== "invite_only") return void res.status(400).json({ message: "Choose public or invite-only visibility." });
  const inviteeUids = req.body?.inviteeUids === undefined ? [] : await validateVenueEventInvitees(business.business.placeId, req.body.inviteeUids);
  if (!inviteeUids) return void res.status(400).json({ message: "Invitees must be visitors who have checked in at your venue." });
  const invitePasscode = typeof req.body?.invitePasscode === "string" ? req.body.invitePasscode.trim() : null;
  if (invitePasscode && (invitePasscode.length < 6 || invitePasscode.length > 64)) return void res.status(400).json({ message: "Passcodes must be between 6 and 64 characters." });
  if (visibility !== "invite_only" && invitePasscode) return void res.status(400).json({ message: "Passcodes are only available for invite-only events." });
  let inviteLinkFields = {};
  if (visibility === "invite_only") {
    try {
      inviteLinkFields = createEventInviteLinkFields(invitePasscode);
    } catch (error) {
      return void res.status(400).json({ message: error instanceof Error ? error.message : "Invalid invitation passcode." });
    }
  }
  const legacyImageUrl = optionalText(req.body?.imageUrl, 2000) ?? null;
  const rawGallery = req.body?.galleryPhotos === undefined
    ? legacyImageUrl ? [legacyImageUrl] : []
    : req.body.galleryPhotos;
  if (
    !Array.isArray(rawGallery) ||
    rawGallery.length > EVENT_PHOTO_MAX_COUNT ||
    rawGallery.some((photo) => typeof photo !== "string" || !optionalText(photo, 2000))
  ) {
    return void res.status(400).json({ message: "Choose up to 10 valid event photos." });
  }
  const galleryPhotos = [...new Set(rawGallery.map((photo: string) => optionalText(photo, 2000)!))];
  const imageUrl = req.body?.galleryPhotos === undefined
    ? legacyImageUrl
    : galleryPhotos[0] ?? null;
  const [event] = await db.insert(venueEventsTable).values({
    ownerUid: business.profile.ownerUid, placeId: business.business.placeId, title, startsAt, endsAt,
    description: optionalText(req.body?.description, 2000) ?? null,
    welcomeNote,
    welcomeNoteStyle: parsedWelcomeNoteStyle.data,
    imageUrl,
    galleryPhotos,
    photosExpireAt: getEventPhotosExpireAt(startsAt, endsAt, Boolean(imageUrl || galleryPhotos.length)),
    capacityLimit, reminderOffsetsHours, isPublished: req.body?.isPublished !== false, visibility, inviteeUids,
    ...inviteLinkFields,
  }).returning();
  if (event?.isPublished && event.inviteeUids.length > 0) {
    await notifyCommunityEventInvitation({
      eventId: event.id,
      recipientUids: event.inviteeUids,
      kind: "venue",
    });
  }
  res.status(201).json({ event: serializeEvent(event!) });
});

router.patch("/venue-manager/businesses/:businessId/events/:eventId", requireSession, requireCsrf, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, contentRoles);
  if (!membership) return;
  const business = await businessWithProfile(membership.businessId);
  const eventId = Number(req.params["eventId"]);
  if (!business || !Number.isInteger(eventId)) return void res.status(400).json({ message: "Invalid event." });
  const [existing] = await db.select().from(venueEventsTable).where(and(eq(venueEventsTable.id, eventId), eq(venueEventsTable.placeId, business.business.placeId))).limit(1);
  if (!existing) return void res.status(404).json({ message: "Event not found." });
  const rawWelcomeNote = req.body?.welcomeNote;
  if (
    rawWelcomeNote !== undefined &&
    rawWelcomeNote !== null &&
    (typeof rawWelcomeNote !== "string" || rawWelcomeNote.trim().length > 300)
  ) {
    return void res.status(400).json({ message: "Welcome notes must be 300 characters or fewer." });
  }
  const welcomeNote = rawWelcomeNote === undefined
    ? undefined
    : typeof rawWelcomeNote === "string"
      ? rawWelcomeNote.trim() || null
      : null;
  const parsedWelcomeNoteStyle = req.body?.welcomeNoteStyle === undefined
    ? undefined
    : eventWelcomeNoteStyleSchema.safeParse(req.body.welcomeNoteStyle);
  if (
    parsedWelcomeNoteStyle !== undefined &&
    !parsedWelcomeNoteStyle.success
  ) {
    return void res.status(400).json({ message: "Choose a valid welcome note style." });
  }
  const title = optionalText(req.body?.title, 120);
  const startsAt = req.body?.startsAt === undefined ? undefined : validDate(req.body.startsAt);
  const endsAt = req.body?.endsAt === undefined ? undefined : req.body.endsAt === null ? null : validDate(req.body.endsAt);
  if ((req.body?.startsAt !== undefined && !startsAt) || (req.body?.endsAt !== undefined && req.body.endsAt !== null && !endsAt)) return void res.status(400).json({ message: "Use valid event dates." });
  const capacityLimit = req.body?.capacityLimit === undefined ? undefined : req.body.capacityLimit === null ? null : Number(req.body.capacityLimit);
  if (capacityLimit !== undefined && capacityLimit !== null && (!Number.isInteger(capacityLimit) || capacityLimit < 1)) return void res.status(400).json({ message: "Capacity must be a positive whole number." });
  const reminderOffsetsHours = req.body?.reminderOffsetsHours === undefined
    ? undefined
    : parseReminderOffsets(req.body.reminderOffsetsHours, []);
  if (req.body?.reminderOffsetsHours !== undefined && !reminderOffsetsHours) {
    return void res.status(400).json({ message: "Choose valid event reminder times." });
  }
  const visibility = req.body?.visibility === undefined ? existing.visibility : req.body.visibility;
  if (visibility !== "public" && visibility !== "invite_only") return void res.status(400).json({ message: "Choose public or invite-only visibility." });
  const inviteeUids = req.body?.inviteeUids === undefined
    ? existing.inviteeUids
    : await validateVenueEventInvitees(business.business.placeId, req.body.inviteeUids);
  if (!inviteeUids) return void res.status(400).json({ message: "Invitees must be visitors who have checked in at your venue." });
  let requestedGallery: string[] | undefined;
  if (req.body?.galleryPhotos !== undefined) {
    const rawGallery = req.body.galleryPhotos;
    if (
      !Array.isArray(rawGallery) ||
      rawGallery.length > EVENT_PHOTO_MAX_COUNT ||
      rawGallery.some((photo) => typeof photo !== "string" || !optionalText(photo, 2000))
    ) {
      return void res.status(400).json({ message: "Choose up to 10 valid event photos." });
    }
    requestedGallery = [...new Set(rawGallery.map((photo: string) => optionalText(photo, 2000)!))];
  }
  const legacyImageUrl = req.body?.imageUrl === undefined
    ? undefined
    : optionalText(req.body?.imageUrl, 2000) ?? null;
  const nextGalleryPhotos = requestedGallery ??
    (legacyImageUrl !== undefined
      ? legacyImageUrl ? [legacyImageUrl] : []
      : existing.galleryPhotos ?? []);
  const nextImageUrl = requestedGallery !== undefined
    ? requestedGallery[0] ?? null
    : legacyImageUrl !== undefined
      ? legacyImageUrl
      : existing.imageUrl;
  const nextStartsAt = startsAt ?? existing.startsAt;
  const nextEndsAt = req.body?.endsAt === undefined
    ? existing.endsAt
    : endsAt ?? null;
  if (nextEndsAt && nextEndsAt <= nextStartsAt) {
    return void res.status(400).json({ message: "Event end time must be after the start time." });
  }
  const invitePasscode = typeof req.body?.invitePasscode === "string" ? req.body.invitePasscode.trim() : req.body?.invitePasscode === null ? null : undefined;
  if (invitePasscode && (invitePasscode.length < 6 || invitePasscode.length > 64)) return void res.status(400).json({ message: "Passcodes must be between 6 and 64 characters." });
  if (visibility !== "invite_only" && invitePasscode) return void res.status(400).json({ message: "Passcodes are only available for invite-only events." });
  const patch = Object.fromEntries(Object.entries({
    title, startsAt, endsAt, capacityLimit, reminderOffsetsHours,
    description: optionalText(req.body?.description, 2000),
    welcomeNote,
    welcomeNoteStyle: parsedWelcomeNoteStyle?.success
      ? parsedWelcomeNoteStyle.data
      : undefined,
    imageUrl: nextImageUrl,
    galleryPhotos: nextGalleryPhotos,
    photosExpireAt: getEventPhotosExpireAt(
      nextStartsAt,
      nextEndsAt,
      Boolean(nextImageUrl || nextGalleryPhotos.length),
    ),
    isPublished: typeof req.body?.isPublished === "boolean" ? req.body.isPublished : undefined,
    visibility,
    inviteeUids: visibility === "invite_only" ? inviteeUids : [],
  }).filter(([, value]) => value !== undefined));
  if (visibility !== "invite_only") {
    Object.assign(patch, {
      inviteTokenHash: null,
      inviteTokenEncrypted: null,
      invitePasscodeSalt: null,
      invitePasscodeHash: null,
    });
  } else if (existing.visibility !== "invite_only") {
    try {
      Object.assign(patch, createEventInviteLinkFields(invitePasscode));
    } catch (error) {
      return void res.status(400).json({ message: error instanceof Error ? error.message : "Invalid invitation passcode." });
    }
  } else if (invitePasscode !== undefined) {
    if (!invitePasscode) {
      Object.assign(patch, { invitePasscodeSalt: null, invitePasscodeHash: null });
    } else {
      try {
        Object.assign(patch, createEventInvitePasscodeFields(invitePasscode));
      } catch (error) {
        return void res.status(400).json({ message: error instanceof Error ? error.message : "Invalid invitation passcode." });
      }
    }
  }
  const [event] = await db.update(venueEventsTable).set({ ...patch, updatedAt: new Date() }).where(eq(venueEventsTable.id, eventId)).returning();
  const newlyInvitedUids = (event?.inviteeUids ?? []).filter(
    (inviteeUid) => !existing.inviteeUids.includes(inviteeUid),
  );
  if (event?.isPublished && newlyInvitedUids.length > 0) {
    await notifyCommunityEventInvitation({
      eventId,
      recipientUids: newlyInvitedUids,
      kind: "venue",
    });
  }
  if (
    existing.title !== event!.title ||
    existing.description !== event!.description ||
    existing.startsAt.getTime() !== event!.startsAt.getTime() ||
    (existing.endsAt?.getTime() ?? null) !== (event!.endsAt?.getTime() ?? null) ||
    existing.capacityLimit !== event!.capacityLimit ||
    existing.visibility !== event!.visibility ||
    existing.isPublished !== event!.isPublished
  ) {
    void notifyVenueEventRsvps({
      eventId,
      kind: "event_update",
      scheduledFor: event!.updatedAt,
      isCancelled: existing.isPublished && !event!.isPublished,
    });
  }
  res.json({ event: serializeEvent(event!) });
});

router.post("/venue-manager/businesses/:businessId/events/:eventId/invite-link", requireSession, requireCsrf, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, contentRoles);
  if (!membership) return;
  const business = await businessWithProfile(membership.businessId);
  const eventId = Number(req.params["eventId"]);
  if (!business || !Number.isSafeInteger(eventId) || eventId < 1) return void res.status(400).json({ message: "Invalid event." });
  const [event] = await db.select().from(venueEventsTable)
    .where(and(eq(venueEventsTable.id, eventId), eq(venueEventsTable.placeId, business.business.placeId), eq(venueEventsTable.isHidden, false)))
    .limit(1);
  if (!event) return void res.status(404).json({ message: "Event not found." });
  if (event.visibility !== "invite_only" || !event.isPublished) {
    return void res.status(409).json({ message: "Publish an invitation-only event before sharing its link." });
  }
  try {
    let token: string;
    if (event.inviteTokenHash && event.inviteTokenEncrypted) {
      token = decryptEventInviteToken(event.inviteTokenEncrypted);
    } else {
      const fields = createEventInviteTokenFields();
      const [updated] = await db.update(venueEventsTable)
        .set({ ...fields, updatedAt: new Date() })
        .where(and(
          eq(venueEventsTable.id, event.id),
          eq(venueEventsTable.visibility, "invite_only"),
          isNull(venueEventsTable.inviteTokenHash),
        ))
        .returning({ inviteTokenEncrypted: venueEventsTable.inviteTokenEncrypted });
      const encrypted = updated?.inviteTokenEncrypted ?? event.inviteTokenEncrypted;
      if (!encrypted) return void res.status(409).json({ message: "This event can no longer be shared." });
      token = decryptEventInviteToken(encrypted);
    }
    res.setHeader("Cache-Control", "no-store");
    res.json({
      url: buildEventInviteUrl(token, { eventType: "venue", eventId: event.id }),
      passcodeRequired: Boolean(event.invitePasscodeHash),
    });
  } catch (error) {
    req.log?.error({ error, eventId }, "Could not load venue manager event invite link");
    res.status(503).json({ message: "Invite link could not be loaded. Edit the event to create a new link." });
  }
});

router.post("/venue-manager/businesses/:businessId/events/:eventId/invite-link/rotate", requireSession, requireCsrf, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, contentRoles);
  if (!membership) return;
  const business = await businessWithProfile(membership.businessId);
  const eventId = Number(req.params["eventId"]);
  if (!business || !Number.isSafeInteger(eventId) || eventId < 1) {
    res.status(400).json({ message: "Invalid event." });
    return;
  }
  const [event] = await db.select().from(venueEventsTable)
    .where(and(
      eq(venueEventsTable.id, eventId),
      eq(venueEventsTable.placeId, business.business.placeId),
      eq(venueEventsTable.isHidden, false),
    ))
    .limit(1);
  if (!event) {
    res.status(404).json({ message: "Event not found." });
    return;
  }
  if (event.visibility !== "invite_only" || !event.isPublished) {
    res.status(409).json({ message: "Publish an invitation-only event before replacing its link." });
    return;
  }

  try {
    const fields = createEventInviteTokenFields();
    const [updated] = await db.update(venueEventsTable)
      .set({ ...fields, updatedAt: new Date() })
      .where(and(
        eq(venueEventsTable.id, event.id),
        eq(venueEventsTable.placeId, business.business.placeId),
        eq(venueEventsTable.visibility, "invite_only"),
        eq(venueEventsTable.isPublished, true),
        eq(venueEventsTable.isHidden, false),
      ))
      .returning({
        inviteTokenEncrypted: venueEventsTable.inviteTokenEncrypted,
        invitePasscodeHash: venueEventsTable.invitePasscodeHash,
      });
    if (!updated?.inviteTokenEncrypted) {
      res.status(409).json({ message: "This event can no longer be shared." });
      return;
    }
    res.setHeader("Cache-Control", "no-store");
    res.json({
      url: buildEventInviteUrl(
        decryptEventInviteToken(updated.inviteTokenEncrypted),
        { eventType: "venue", eventId: event.id },
      ),
      passcodeRequired: Boolean(updated.invitePasscodeHash),
    });
  } catch (error) {
    req.log?.error({ error, eventId }, "Could not replace venue manager event invite link");
    res.status(503).json({ message: "Invite link could not be replaced. Please try again." });
  }
});

router.delete("/venue-manager/businesses/:businessId/events/:eventId/invite-link", requireSession, requireCsrf, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, contentRoles);
  if (!membership) return;
  const business = await businessWithProfile(membership.businessId);
  const eventId = Number(req.params["eventId"]);
  if (!business || !Number.isSafeInteger(eventId) || eventId < 1) {
    res.status(400).json({ message: "Invalid event." });
    return;
  }
  const [event] = await db.select({
    id: venueEventsTable.id,
    visibility: venueEventsTable.visibility,
  }).from(venueEventsTable)
    .where(and(
      eq(venueEventsTable.id, eventId),
      eq(venueEventsTable.placeId, business.business.placeId),
      eq(venueEventsTable.isHidden, false),
    ))
    .limit(1);
  if (!event) {
    res.status(404).json({ message: "Event not found." });
    return;
  }
  if (event.visibility !== "invite_only") {
    res.status(409).json({ message: "Only invitation-only events have invite links." });
    return;
  }
  await db.update(venueEventsTable)
    .set({
      inviteTokenHash: null,
      inviteTokenEncrypted: null,
      updatedAt: new Date(),
    })
    .where(and(
      eq(venueEventsTable.id, event.id),
      eq(venueEventsTable.placeId, business.business.placeId),
      eq(venueEventsTable.visibility, "invite_only"),
      eq(venueEventsTable.isHidden, false),
    ));
  res.sendStatus(204);
});

router.get("/venue-manager/businesses/:businessId/events/:eventId/attendees", requireSession, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, roles);
  if (!membership) return;
  const business = await businessWithProfile(membership.businessId);
  const eventId = Number(req.params["eventId"]);
  if (!business || !Number.isSafeInteger(eventId) || eventId < 1) {
    return void res.status(400).json({ message: "Invalid event." });
  }
  const [event] = await db.select({ id: venueEventsTable.id }).from(venueEventsTable)
    .where(and(
      eq(venueEventsTable.id, eventId),
      eq(venueEventsTable.placeId, business.business.placeId),
      eq(venueEventsTable.isHidden, false),
    ))
    .limit(1);
  if (!event) return void res.status(404).json({ message: "Event not found." });
  const attendees = await db
    .select({
      uid: eventAttendanceTable.userUid,
      displayName: profilesTable.displayName,
      photoUrl: profilesTable.photoUrl,
      checkInMethod: eventAttendanceTable.checkInMethod,
      checkedInByUid: eventAttendanceTable.checkedInByUid,
      manualReason: eventAttendanceTable.manualReason,
      checkedInAt: eventAttendanceTable.checkedInAt,
    })
    .from(eventAttendanceTable)
    .leftJoin(profilesTable, eq(profilesTable.uid, eventAttendanceTable.userUid))
    .where(and(
      eq(eventAttendanceTable.eventType, "venue"),
      eq(eventAttendanceTable.eventId, eventId),
    ))
    .orderBy(eventAttendanceTable.checkedInAt);
  const rsvps = await db
    .select({
      uid: venueEventRsvpsTable.userUid,
      displayName: profilesTable.displayName,
      photoUrl: profilesTable.photoUrl,
      status: venueEventRsvpsTable.status,
    })
    .from(venueEventRsvpsTable)
    .leftJoin(profilesTable, eq(profilesTable.uid, venueEventRsvpsTable.userUid))
    .where(eq(venueEventRsvpsTable.eventId, eventId))
    .orderBy(desc(venueEventRsvpsTable.updatedAt));
  const corrections = await db
    .select({
      uid: eventAttendanceCorrectionsTable.userUid,
      displayName: profilesTable.displayName,
      action: eventAttendanceCorrectionsTable.action,
      previousMethod: eventAttendanceCorrectionsTable.previousMethod,
      reason: eventAttendanceCorrectionsTable.reason,
      actorUid: eventAttendanceCorrectionsTable.actorUid,
      createdAt: eventAttendanceCorrectionsTable.createdAt,
    })
    .from(eventAttendanceCorrectionsTable)
    .leftJoin(profilesTable, eq(profilesTable.uid, eventAttendanceCorrectionsTable.userUid))
    .where(and(
      eq(eventAttendanceCorrectionsTable.eventType, "venue"),
      eq(eventAttendanceCorrectionsTable.eventId, eventId),
    ))
    .orderBy(desc(eventAttendanceCorrectionsTable.createdAt))
    .limit(20);
  const notificationRuns = await db
    .select({
      kind: venueEventNotificationRunsTable.kind,
      status: venueEventNotificationRunsTable.status,
      recipientCount: venueEventNotificationRunsTable.recipientCount,
      sentCount: venueEventNotificationRunsTable.sentCount,
      skippedCount: venueEventNotificationRunsTable.skippedCount,
      failedCount: venueEventNotificationRunsTable.failedCount,
      startedAt: venueEventNotificationRunsTable.startedAt,
    })
    .from(venueEventNotificationRunsTable)
    .where(eq(venueEventNotificationRunsTable.eventId, eventId))
    .orderBy(desc(venueEventNotificationRunsTable.startedAt))
    .limit(10);
  res.setHeader("Cache-Control", "no-store");
  res.json({
    attendees: attendees.map((attendee) => ({
      ...attendee,
      displayName: attendee.displayName ?? "Met member",
    })),
    rsvps: rsvps.map((rsvp) => ({
      ...rsvp,
      displayName: rsvp.displayName ?? "Met member",
    })),
    corrections: corrections.map((correction) => ({
      ...correction,
      displayName: correction.displayName ?? "Met member",
    })),
    notificationRuns,
  });
});

router.post("/venue-manager/businesses/:businessId/events/:eventId/attendees/:uid/manual-check-in", requireSession, requireCsrf, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, contentRoles);
  if (!membership) return;
  const business = await businessWithProfile(membership.businessId);
  const eventId = Number(req.params["eventId"]);
  const uid = typeof req.params["uid"] === "string" ? req.params["uid"].trim() : "";
  const reason = optionalText(req.body?.reason, 500);
  if (!business || !Number.isSafeInteger(eventId) || eventId < 1 || !uid || uid.length > 128) {
    return void res.status(400).json({ message: "Invalid event attendee." });
  }
  if (!reason || reason.length < 3) {
    return void res.status(400).json({ message: "Enter a reason with at least 3 characters." });
  }
  const [event] = await db.select({ id: venueEventsTable.id }).from(venueEventsTable)
    .where(and(
      eq(venueEventsTable.id, eventId),
      eq(venueEventsTable.placeId, business.business.placeId),
      eq(venueEventsTable.isHidden, false),
    ))
    .limit(1);
  if (!event) return void res.status(404).json({ message: "Event not found." });
  const [rsvp] = await db.select({ userUid: venueEventRsvpsTable.userUid }).from(venueEventRsvpsTable)
    .where(and(
      eq(venueEventRsvpsTable.eventId, eventId),
      eq(venueEventRsvpsTable.userUid, uid),
      inArray(venueEventRsvpsTable.status, ["going", "maybe"]),
    ))
    .limit(1);
  if (!rsvp) return void res.status(404).json({ message: "A current RSVP is required for manual check-in." });

  const actorUid = String(req.venueManagerSession!.managerId);
  const inserted = await db.transaction(async (tx) => {
    const [attendance] = await tx.insert(eventAttendanceTable).values({
      eventType: "venue",
      eventId,
      userUid: uid,
      checkInMethod: "manual",
      checkedInByUid: actorUid,
      manualReason: reason,
    }).onConflictDoNothing().returning({ id: eventAttendanceTable.id });
    if (!attendance) return false;
    await tx.insert(eventAttendanceCorrectionsTable).values({
      eventType: "venue",
      eventId,
      userUid: uid,
      actorUid,
      action: "manual_check_in",
      reason,
    });
    return true;
  });
  if (!inserted) return void res.status(409).json({ message: "This attendee is already checked in." });
  res.json({ success: true });
});

router.post("/venue-manager/businesses/:businessId/events/:eventId/attendees/:uid/undo-check-in", requireSession, requireCsrf, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, contentRoles);
  if (!membership) return;
  const business = await businessWithProfile(membership.businessId);
  const eventId = Number(req.params["eventId"]);
  const uid = typeof req.params["uid"] === "string" ? req.params["uid"].trim() : "";
  const reason = optionalText(req.body?.reason, 500);
  if (!business || !Number.isSafeInteger(eventId) || eventId < 1 || !uid || uid.length > 128) {
    return void res.status(400).json({ message: "Invalid event attendee." });
  }
  if (!reason || reason.length < 3) {
    return void res.status(400).json({ message: "Enter a reason with at least 3 characters." });
  }
  const [event] = await db.select({ id: venueEventsTable.id }).from(venueEventsTable)
    .where(and(
      eq(venueEventsTable.id, eventId),
      eq(venueEventsTable.placeId, business.business.placeId),
      eq(venueEventsTable.isHidden, false),
    ))
    .limit(1);
  if (!event) return void res.status(404).json({ message: "Event not found." });

  const actorUid = String(req.venueManagerSession!.managerId);
  const removed = await db.transaction(async (tx) => {
    const [attendance] = await tx.delete(eventAttendanceTable).where(and(
      eq(eventAttendanceTable.eventType, "venue"),
      eq(eventAttendanceTable.eventId, eventId),
      eq(eventAttendanceTable.userUid, uid),
    )).returning({ checkInMethod: eventAttendanceTable.checkInMethod });
    if (!attendance) return false;
    await tx.insert(eventAttendanceCorrectionsTable).values({
      eventType: "venue",
      eventId,
      userUid: uid,
      actorUid,
      action: "undo_check_in",
      previousMethod: attendance.checkInMethod,
      reason,
    });
    return true;
  });
  if (!removed) return void res.status(404).json({ message: "No check-in was found to correct." });
  res.json({ success: true });
});

router.post("/venue-manager/businesses/:businessId/events/:eventId/check-in-qr", requireSession, requireCsrf, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, roles);
  if (!membership) return;
  const business = await businessWithProfile(membership.businessId);
  const eventId = Number(req.params["eventId"]);
  if (!business || !Number.isSafeInteger(eventId) || eventId < 1) {
    return void res.status(400).json({ message: "Invalid event." });
  }
  const [event] = await db.select().from(venueEventsTable).where(and(
    eq(venueEventsTable.id, eventId),
    eq(venueEventsTable.placeId, business.business.placeId),
    eq(venueEventsTable.isHidden, false),
  )).limit(1);
  if (!event) return void res.status(404).json({ message: "Event not found." });
  if (!event.isPublished) {
    return void res.status(409).json({ message: "Publish the event before displaying its check-in code." });
  }
  const rotate = req.body?.rotate === true;
  try {
    let token: string;
    if (!rotate && event.checkinTokenEncrypted) {
      token = decryptEventCheckinToken(event.checkinTokenEncrypted);
    } else {
      const fields = createEventCheckinLinkFields();
      const [updated] = await db.update(venueEventsTable)
        .set({
          checkinTokenHash: fields.checkinTokenHash,
          checkinTokenEncrypted: fields.checkinTokenEncrypted,
          updatedAt: new Date(),
        })
        .where(and(
          eq(venueEventsTable.id, eventId),
          ...(rotate ? [] : [isNull(venueEventsTable.checkinTokenHash)]),
        ))
        .returning({ checkinTokenEncrypted: venueEventsTable.checkinTokenEncrypted });
      if (updated) {
        token = fields.token;
      } else {
        const [current] = await db.select({
          checkinTokenEncrypted: venueEventsTable.checkinTokenEncrypted,
        }).from(venueEventsTable).where(eq(venueEventsTable.id, eventId)).limit(1);
        if (!current?.checkinTokenEncrypted) {
          return void res.status(409).json({ message: "The event check-in code could not be saved." });
        }
        token = decryptEventCheckinToken(current.checkinTokenEncrypted);
      }
    }
    res.setHeader("Cache-Control", "no-store");
    res.json({ url: buildEventCheckinUrl(token) });
  } catch (error) {
    req.log?.error({ error, eventId }, "Could not load venue manager event check-in QR");
    res.status(503).json({ message: "The event check-in code could not be loaded." });
  }
});

router.delete("/venue-manager/businesses/:businessId/events/:eventId", requireSession, requireCsrf, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, contentRoles);
  if (!membership) return;
  const business = await businessWithProfile(membership.businessId);
  const eventId = Number(req.params["eventId"]);
  if (!business || !Number.isInteger(eventId)) return void res.status(400).json({ message: "Invalid event." });
  const deleted = await db.transaction(async (tx) => {
    const removed = await tx.delete(venueEventsTable)
      .where(and(
        eq(venueEventsTable.id, eventId),
        eq(venueEventsTable.placeId, business.business.placeId),
      ))
      .returning({ id: venueEventsTable.id });
    if (!removed.length) return false;
    await tx.delete(eventAttendanceTable).where(and(
      eq(eventAttendanceTable.eventType, "venue"),
      eq(eventAttendanceTable.eventId, eventId),
    ));
    return true;
  });
  if (!deleted) return void res.status(404).json({ message: "Event not found." });
  res.status(204).end();
});

router.get("/venue-manager/businesses/:businessId/rewards", requireSession, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, roles);
  if (!membership) return;
  const business = await businessWithProfile(membership.businessId);
  if (!business) return void res.status(404).json({ message: "Venue not found." });
  const rewards = await db.select().from(venueRewardsTable)
    .where(eq(venueRewardsTable.placeId, business.business.placeId))
    .orderBy(desc(venueRewardsTable.createdAt));
  res.json({ rewards: rewards.map(serializeReward) });
});

router.post("/venue-manager/businesses/:businessId/rewards", requireSession, requireCsrf, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, rewardRoles);
  if (!membership) return;
  const business = await businessWithProfile(membership.businessId);
  const title = optionalText(req.body?.title, 120);
  const prizeDescription = optionalText(req.body?.prizeDescription, 200);
  const startDate = validDate(req.body?.startDate);
  const endDate = validDate(req.body?.endDate);
  if (!business || !title || !prizeDescription || !startDate || !endDate || endDate <= startDate) return void res.status(400).json({ message: "Use a title, prize, and valid reward dates." });
  const rewardType = ["free_drink", "discount", "experience", "custom"].includes(req.body?.rewardType) ? req.body.rewardType : "custom";
  const status = req.body?.status === "active" ? "active" : "draft";
  const [reward] = await db.insert(venueRewardsTable).values({
    ownerUid: business.profile.ownerUid, placeId: business.business.placeId, title, prizeDescription, startDate, endDate,
    description: optionalText(req.body?.description, 2000) ?? null, rewardType, status,
    venueTimezone: optionalText(req.body?.venueTimezone, 100) ?? "UTC",
  }).returning();
  res.status(201).json({ reward: serializeReward(reward!) });
});

router.patch("/venue-manager/businesses/:businessId/rewards/:rewardId", requireSession, requireCsrf, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, rewardRoles);
  if (!membership) return;
  const business = await businessWithProfile(membership.businessId);
  const rewardId = Number(req.params["rewardId"]);
  if (!business || !Number.isInteger(rewardId)) return void res.status(400).json({ message: "Invalid reward." });
  const [existing] = await db.select().from(venueRewardsTable).where(and(eq(venueRewardsTable.id, rewardId), eq(venueRewardsTable.placeId, business.business.placeId))).limit(1);
  if (!existing) return void res.status(404).json({ message: "Reward not found." });
  const startDate = req.body?.startDate === undefined ? undefined : validDate(req.body.startDate);
  const endDate = req.body?.endDate === undefined ? undefined : validDate(req.body.endDate);
  if ((req.body?.startDate !== undefined && !startDate) || (req.body?.endDate !== undefined && !endDate)) return void res.status(400).json({ message: "Use valid reward dates." });
  const candidateStart = startDate ?? existing.startDate;
  const candidateEnd = endDate ?? existing.endDate;
  if (candidateEnd <= candidateStart) return void res.status(400).json({ message: "Reward must end after it starts." });
  const rewardType = req.body?.rewardType === undefined ? undefined : ["free_drink", "discount", "experience", "custom"].includes(req.body.rewardType) ? req.body.rewardType : null;
  const status = req.body?.status === undefined ? undefined : ["draft", "active", "cancelled"].includes(req.body.status) ? req.body.status : null;
  if (rewardType === null || status === null) return void res.status(400).json({ message: "Invalid reward type or status." });
  const patch = Object.fromEntries(Object.entries({
    title: optionalText(req.body?.title, 120), description: optionalText(req.body?.description, 2000),
    prizeDescription: optionalText(req.body?.prizeDescription, 200), startDate, endDate, rewardType, status,
    venueTimezone: optionalText(req.body?.venueTimezone, 100),
  }).filter(([, value]) => value !== undefined));
  const [reward] = await db.update(venueRewardsTable).set({ ...patch, updatedAt: new Date() }).where(eq(venueRewardsTable.id, rewardId)).returning();
  res.json({ reward: serializeReward(reward!) });
});

router.get("/venue-manager/businesses/:businessId/announcements", requireSession, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, roles);
  if (!membership) return;
  const business = await businessWithProfile(membership.businessId);
  if (!business) return void res.status(404).json({ message: "Venue not found." });
  const announcements = await db.select().from(venueAnnouncementsTable)
    .where(eq(venueAnnouncementsTable.placeId, business.business.placeId))
    .orderBy(desc(venueAnnouncementsTable.isPinned), desc(venueAnnouncementsTable.createdAt));
  res.json({ announcements: announcements.map(serializeAnnouncement) });
});

router.post("/venue-manager/businesses/:businessId/announcements", requireSession, requireCsrf, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, contentRoles);
  if (!membership) return;
  const business = await businessWithProfile(membership.businessId);
  const title = optionalText(req.body?.title, 120);
  const body = optionalText(req.body?.body, 2000);
  if (!business || !title || !body) return void res.status(400).json({ message: "An announcement title and message are required." });
  const isPinned = req.body?.isPinned === true;
  if (isPinned) await db.update(venueAnnouncementsTable).set({ isPinned: false, updatedAt: new Date() }).where(eq(venueAnnouncementsTable.placeId, business.business.placeId));
  const [announcement] = await db.insert(venueAnnouncementsTable).values({
    ownerUid: business.profile.ownerUid, placeId: business.business.placeId, title, body, isPinned,
    imageUrl: optionalText(req.body?.imageUrl, 2000) ?? null,
  }).returning();
  res.status(201).json({ announcement: serializeAnnouncement(announcement!) });
});

router.delete("/venue-manager/businesses/:businessId/announcements/:announcementId", requireSession, requireCsrf, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, contentRoles);
  if (!membership) return;
  const business = await businessWithProfile(membership.businessId);
  const announcementId = Number(req.params["announcementId"]);
  if (!business || !Number.isInteger(announcementId)) return void res.status(400).json({ message: "Invalid announcement." });
  const deleted = await db.delete(venueAnnouncementsTable).where(and(eq(venueAnnouncementsTable.id, announcementId), eq(venueAnnouncementsTable.placeId, business.business.placeId))).returning({ id: venueAnnouncementsTable.id });
  if (!deleted.length) return void res.status(404).json({ message: "Announcement not found." });
  res.status(204).end();
});

router.get("/venue-manager/businesses/:businessId/members", requireSession, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, ["owner"]);
  if (!membership) return;
  const members = await db.select({
    managerId: venueManagersTable.id, email: venueManagersTable.email, displayName: venueManagersTable.displayName,
    role: venueMembershipsTable.role, status: venueMembershipsTable.status, acceptedAt: venueMembershipsTable.acceptedAt,
  }).from(venueMembershipsTable).innerJoin(venueManagersTable, eq(venueMembershipsTable.managerId, venueManagersTable.id))
    .where(and(eq(venueMembershipsTable.businessId, membership.businessId), eq(venueMembershipsTable.status, "active")))
    .orderBy(venueManagersTable.displayName);
  res.json({ members });
});

// ---------------------------------------------------------------------------
// QR code endpoints
// ---------------------------------------------------------------------------

/**
 * Canonical deep-link host for the Met app (must match AASA and Android
 * intentFilter configuration).  APP_BASE_URL must be set in production;
 * the fallback is the known app-link host so local dev still produces
 * scannable URLs while avoiding a silent wrong-host regression.
 */
const QR_BASE_URL =
  process.env["APP_BASE_URL"] ?? "https://metapp.replit.app";

if (!process.env["APP_BASE_URL"] && process.env["NODE_ENV"] === "production") {
  // Loud warning at startup so ops catches misconfiguration immediately.
  console.error(
    "[venueManager] WARNING: APP_BASE_URL is not set in production. " +
      "QR codes will use the fallback host https://metapp.replit.app — " +
      "set APP_BASE_URL to silence this warning.",
  );
}

function generateQrUrl(placeId: string, qrToken: string): string {
  return `${QR_BASE_URL}/v/${placeId}?t=${qrToken}`;
}

router.get("/venue-manager/businesses/:businessId/qr-code", requireSession, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, roles);
  if (!membership) return;
  const row = await businessWithProfile(membership.businessId);
  if (!row) return void res.status(404).json({ message: "Venue not found." });
  if (!row.profile.qrToken) {
    // Auto-generate a token if one was never set (e.g. pre-existing approved venues)
    const newToken = crypto.randomUUID();
    await db.update(venueOwnerProfilesTable).set({ qrToken: newToken, updatedAt: new Date() })
      .where(eq(venueOwnerProfilesTable.id, row.profile.id));
    res.json({ qrToken: newToken, qrUrl: generateQrUrl(row.business.placeId, newToken) });
    return;
  }
  res.json({ qrToken: row.profile.qrToken, qrUrl: generateQrUrl(row.business.placeId, row.profile.qrToken) });
});

router.post("/venue-manager/businesses/:businessId/qr-code/regenerate", requireSession, requireCsrf, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, ["owner"]);
  if (!membership) return;
  const row = await businessWithProfile(membership.businessId);
  if (!row) return void res.status(404).json({ message: "Venue not found." });
  const newToken = crypto.randomUUID();
  await db.update(venueOwnerProfilesTable).set({ qrToken: newToken, updatedAt: new Date() })
    .where(eq(venueOwnerProfilesTable.id, row.profile.id));
  res.json({ qrToken: newToken, qrUrl: generateQrUrl(row.business.placeId, newToken) });
});

router.get("/venue-manager/businesses/:businessId/dashboard", requireSession, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, roles);
  if (!membership) return;
  const business = await businessWithProfile(membership.businessId);
  if (!business) return void res.status(404).json({ message: "Venue not found." });
  const placeId = business.business.placeId;
  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const [checkInTrend, topVisitorRows, eventRsvpRows, activeRewardRows, qrTodayRows, qrTrendRows, recentQrRows] = await Promise.all([
    db.select({ day: sql<string>`DATE(${hubCheckinsTable.createdAt})`, count: count(hubCheckinsTable.id) })
      .from(hubCheckinsTable).where(and(eq(hubCheckinsTable.placeId, placeId), gte(hubCheckinsTable.createdAt, thirtyDaysAgo)))
      .groupBy(sql`DATE(${hubCheckinsTable.createdAt})`).orderBy(sql`DATE(${hubCheckinsTable.createdAt})`),
    db.select({ userUid: hubCheckinsTable.userUid, displayName: profilesTable.displayName, photoUrl: profilesTable.photoUrl, checkinCount: count(hubCheckinsTable.id) })
      .from(hubCheckinsTable).leftJoin(profilesTable, eq(hubCheckinsTable.userUid, profilesTable.uid))
      .where(and(eq(hubCheckinsTable.placeId, placeId), gte(hubCheckinsTable.createdAt, monthStart)))
      .groupBy(hubCheckinsTable.userUid, profilesTable.displayName, profilesTable.photoUrl).orderBy(desc(count(hubCheckinsTable.id))).limit(5),
    db.select({ eventId: venueEventsTable.id, title: venueEventsTable.title, startsAt: venueEventsTable.startsAt, going: sql<number>`COUNT(*) FILTER (WHERE ${venueEventRsvpsTable.status} = 'going')`, maybe: sql<number>`COUNT(*) FILTER (WHERE ${venueEventRsvpsTable.status} = 'maybe')` })
      .from(venueEventsTable).leftJoin(venueEventRsvpsTable, eq(venueEventsTable.id, venueEventRsvpsTable.eventId))
      .where(and(eq(venueEventsTable.placeId, placeId), eq(venueEventsTable.isPublished, true), gte(venueEventsTable.startsAt, now)))
      .groupBy(venueEventsTable.id).orderBy(venueEventsTable.startsAt).limit(5),
    db.select().from(venueRewardsTable).where(and(eq(venueRewardsTable.placeId, placeId), eq(venueRewardsTable.status, "active"), lt(venueRewardsTable.startDate, now), gte(venueRewardsTable.endDate, now))).limit(1),
    db.select({ distinctUsers: sql<number>`COUNT(DISTINCT ${venueQrVerificationsTable.userUid})` })
      .from(venueQrVerificationsTable)
      .where(and(eq(venueQrVerificationsTable.placeId, placeId), eq(venueQrVerificationsTable.source, "qr"), gte(venueQrVerificationsTable.verifiedAt, todayStart))),
    db.select({ day: sql<string>`DATE(${venueQrVerificationsTable.verifiedAt})`, count: sql<number>`COUNT(DISTINCT ${venueQrVerificationsTable.userUid})` })
      .from(venueQrVerificationsTable)
      .where(and(eq(venueQrVerificationsTable.placeId, placeId), eq(venueQrVerificationsTable.source, "qr"), gte(venueQrVerificationsTable.verifiedAt, sevenDaysAgo)))
      .groupBy(sql`DATE(${venueQrVerificationsTable.verifiedAt})`)
      .orderBy(sql`DATE(${venueQrVerificationsTable.verifiedAt})`),
    db.select({
      userUid: venueQrVerificationsTable.userUid,
      displayName: profilesTable.displayName,
      photoUrl: profilesTable.photoUrl,
      verifiedAt: sql<string>`MAX(${venueQrVerificationsTable.verifiedAt})`,
    })
      .from(venueQrVerificationsTable)
      .leftJoin(profilesTable, eq(venueQrVerificationsTable.userUid, profilesTable.uid))
      .where(and(eq(venueQrVerificationsTable.placeId, placeId), eq(venueQrVerificationsTable.source, "qr"), gte(venueQrVerificationsTable.verifiedAt, todayStart)))
      .groupBy(venueQrVerificationsTable.userUid, profilesTable.displayName, profilesTable.photoUrl)
      .orderBy(sql`MAX(${venueQrVerificationsTable.verifiedAt}) DESC`)
      .limit(10),
  ]);
  res.json({
    checkInTrend: checkInTrend.map((row) => ({ day: row.day, count: Number(row.count) })),
    topVisitors: topVisitorRows.map((row) => ({ ...row, displayName: row.displayName ?? "Met member", checkinCount: Number(row.checkinCount) })),
    eventRsvpCounts: eventRsvpRows.map((row) => ({ ...row, going: Number(row.going), maybe: Number(row.maybe) })),
    activeReward: activeRewardRows[0] ? serializeReward(activeRewardRows[0]) : null,
    qrVerificationsToday: Number(qrTodayRows[0]?.distinctUsers ?? 0),
    qrVerificationsTrend: qrTrendRows.map((row) => ({ day: row.day, count: Number(row.count) })),
    recentQrVerifications: recentQrRows.map((row) => ({
      displayName: row.displayName ?? "Met member",
      photoUrl: row.photoUrl ?? null,
      verifiedAt: row.verifiedAt,
    })),
  });
});

async function findOrCreateFirebaseManager(
  tx: VenueManagerTransaction,
  identity: { uid: string; email: string },
  displayName: string,
  placeholderPasswordHash: string,
) {
  const [byUid] = await tx.select().from(venueManagersTable)
    .where(eq(venueManagersTable.firebaseUid, identity.uid)).limit(1).for("update");
  if (byUid) {
    if (normalizeEmail(byUid.email) !== identity.email) throw new Error("firebase_uid_email_mismatch");
    return byUid;
  }
  const emailMatches = await tx.select().from(venueManagersTable)
    .where(sql`lower(btrim(${venueManagersTable.email})) = ${identity.email}`).limit(2).for("update");
  if (emailMatches.length > 1) throw new Error("firebase_email_ambiguous");
  const byEmail = emailMatches[0];
  if (byEmail) {
    if (!byEmail.firebaseUid) throw new Error("firebase_email_link_required");
    throw new Error("firebase_email_uid_mismatch");
  }
  const [manager] = await tx.insert(venueManagersTable).values({
    email: identity.email,
    firebaseUid: identity.uid,
    displayName,
    passwordHash: placeholderPasswordHash,
    legalVersion: VENUE_MANAGER_TERMS_VERSION,
    legalAcceptedAt: new Date(),
  }).returning();
  if (!manager) throw new Error("firebase_manager_create_failed");
  return manager;
}

function sendFirebaseFlowError(res: Response, error: unknown): boolean {
  const message = error instanceof Error ? error.message : "";
  if (sendIdentityConflict(res, error)) return true;
  if (message === "firebase_email_link_required") {
    res.status(409).json({ code: "link_required", message: "This existing manager account must be securely linked with its current password first." });
    return true;
  }
  if (message === "firebase_uid_email_mismatch" || message === "firebase_email_uid_mismatch") {
    res.status(409).json({ message: "This Firebase identity does not match the existing venue manager account." });
    return true;
  }
  if (message === "firebase_email_ambiguous") {
    res.status(409).json({ message: "Multiple venue manager accounts match this email. Contact support before accepting the invitation." });
    return true;
  }
  if (message === "firebase_registration_token_race" || message === "firebase_invitation_token_race") {
    res.status(400).json({ message: "This one-time link has already been used or has expired." });
    return true;
  }
  if (message === "firebase_registration_venue_removed") {
    res.status(409).json({ message: "This venue was deleted or is no longer active. Ask the Met team for a new registration link." });
    return true;
  }
  return false;
}

router.post("/venue-manager/invitations/accept/firebase", authLimit, async (req, res): Promise<void> => {
  const token = typeof req.body?.token === "string" ? req.body.token : "";
  const displayName = typeof req.body?.displayName === "string" ? req.body.displayName.trim().slice(0, 120) : "";
  const identity = await verifiedFirebaseIdentity(req.body?.idToken);
  if (!token || !identity || !displayName || req.body?.acceptedTermsVersion !== VENUE_MANAGER_TERMS_VERSION) {
    res.status(400).json({ message: "Use a valid invitation, Firebase sign-in, name, and accept the current Venue Manager Terms and Privacy notice." });
    return;
  }
  const [invite] = await db.select().from(venueManagerTokensTable).where(and(
    eq(venueManagerTokensTable.tokenHash, hashOpaque(token)),
    eq(venueManagerTokensTable.purpose, "invite"),
    isNull(venueManagerTokensTable.consumedAt),
    gt(venueManagerTokensTable.expiresAt, new Date()),
  )).limit(1);
  if (!invite) {
    res.status(400).json({ message: "This invitation is invalid or has expired." });
    return;
  }
  if (normalizeEmail(invite.email) !== identity.email) {
    res.status(403).json({ message: "Sign in with the Firebase account invited to this venue." });
    return;
  }
  const placeholderPasswordHash = await hashPassword(randomToken());
  let managerId: number;
  try {
    managerId = await db.transaction(async (tx) => {
      const [consumed] = await tx.update(venueManagerTokensTable).set({ consumedAt: new Date() }).where(and(
        eq(venueManagerTokensTable.id, invite.id),
        isNull(venueManagerTokensTable.consumedAt),
        gt(venueManagerTokensTable.expiresAt, new Date()),
      )).returning({ id: venueManagerTokensTable.id });
      if (!consumed) throw new Error("firebase_invitation_token_race");
      const manager = await findOrCreateFirebaseManager(tx, identity, displayName, placeholderPasswordHash);
      const [existingMembership] = await tx.select().from(venueMembershipsTable).where(and(
        eq(venueMembershipsTable.businessId, invite.businessId),
        eq(venueMembershipsTable.managerId, manager.id),
      )).limit(1);
      if (existingMembership?.status === "active") throw new Error("firebase_invitation_already_member");
      if (existingMembership) {
        await tx.update(venueMembershipsTable).set({
          uid: identity.uid, role: invite.role, status: "active", acceptedAt: new Date(),
          revokedAt: null, updatedAt: new Date(),
        }).where(eq(venueMembershipsTable.id, existingMembership.id));
      } else {
        await tx.insert(venueMembershipsTable).values({
          businessId: invite.businessId, managerId: manager.id, uid: identity.uid,
          role: invite.role, status: "active", acceptedAt: new Date(),
        });
      }
      await tx.update(venueManagerTokensTable).set({ managerId: manager.id })
        .where(eq(venueManagerTokensTable.id, invite.id));
      await tx.insert(venueMembershipAuditTable).values({
        businessId: invite.businessId, eventType: "granted", subjectUid: identity.uid,
        toRole: invite.role, toStatus: "active",
        metadata: JSON.stringify({ source: "firebase_invitation_acceptance", managerId: manager.id }),
      });
      return manager.id;
    });
  } catch (error) {
    if (sendFirebaseFlowError(res, error)) return;
    if (error instanceof Error && error.message === "firebase_invitation_already_member") {
      res.status(409).json({ message: "This Firebase account already has access to the venue." });
      return;
    }
    throw error;
  }
  await issueSession(req, res, managerId, identity.uid);
});

router.post("/venue-manager/register/firebase", authLimit, async (req, res): Promise<void> => {
  const token = typeof req.body?.token === "string" ? req.body.token.trim() : "";
  const displayName = typeof req.body?.displayName === "string" ? req.body.displayName.trim().slice(0, 120) : "";
  const identity = await verifiedFirebaseIdentity(req.body?.idToken);
  if (!token || !identity || !displayName || req.body?.acceptedTermsVersion !== VENUE_MANAGER_TERMS_VERSION) {
    res.status(400).json({ message: "Provide a valid registration token, Firebase sign-in, name, and accept the current Venue Manager Terms and Privacy notice." });
    return;
  }
  const [reg] = await db.select().from(venueManagerRegistrationTokensTable).where(and(
    eq(venueManagerRegistrationTokensTable.tokenHash, hashOpaque(token)),
    isNull(venueManagerRegistrationTokensTable.consumedAt),
    gt(venueManagerRegistrationTokensTable.expiresAt, new Date()),
  )).limit(1);
  if (!reg) {
    res.status(400).json({ message: "This registration link is invalid or has expired." });
    return;
  }
  const [venue] = await db.select({
    business: venueBusinessesTable,
    profile: venueOwnerProfilesTable,
  }).from(venueBusinessesTable)
    .innerJoin(venueOwnerProfilesTable, eq(venueBusinessesTable.venueOwnerProfileId, venueOwnerProfilesTable.id))
    .where(eq(venueBusinessesTable.id, reg.businessId)).limit(1);
  if (!venue?.business.isActive) {
    res.status(409).json({ message: "This venue is no longer active." });
    return;
  }
  if (normalizeEmail(reg.invitedEmail ?? venue.profile.contactEmail ?? "") !== identity.email) {
    res.status(403).json({ message: "Sign in with the verified Met account matching the email this registration link was issued to." });
    return;
  }
  const [activation] = await db.select().from(venueActivationPoliciesTable)
    .where(eq(venueActivationPoliciesTable.profileId, venue.profile.id)).limit(1);
  if (!venue.profile.isApproved || venue.profile.applicationStatus !== "approved" ||
      activation?.unlistedAt ||
      (activation?.registrationDeadline && activation.registrationDeadline <= new Date() &&
       !activation.exempt)) {
    res.status(409).json({ message: "This venue's registration deadline has passed. Contact the Met team for an extension." });
    return;
  }
  const placeholderPasswordHash = await hashPassword(randomToken());
  let managerId: number;
  try {
    managerId = await db.transaction(async (tx) => {
      // Deletion locks the same business. Recheck after acquiring that lock so
      // a registration cannot recreate memberships for a deleted venue.
      const [currentBusiness] = await tx.select({ id: venueBusinessesTable.id })
        .from(venueBusinessesTable)
        .where(and(eq(venueBusinessesTable.id, reg.businessId), eq(venueBusinessesTable.isActive, true)))
        .limit(1).for("update");
      if (!currentBusiness) throw new Error("firebase_registration_venue_removed");
      const [consumed] = await tx.update(venueManagerRegistrationTokensTable).set({ consumedAt: new Date() }).where(and(
        eq(venueManagerRegistrationTokensTable.id, reg.id),
        isNull(venueManagerRegistrationTokensTable.consumedAt),
        gt(venueManagerRegistrationTokensTable.expiresAt, new Date()),
      )).returning({ id: venueManagerRegistrationTokensTable.id });
      if (!consumed) throw new Error("firebase_registration_token_race");
      const manager = await findOrCreateFirebaseManager(tx, identity, displayName, placeholderPasswordHash);
      await bindSyntheticOwner(tx, venue.business.id, manager.id, identity.uid);
      const [membership] = await tx.select().from(venueMembershipsTable).where(and(
        eq(venueMembershipsTable.businessId, venue.business.id),
        eq(venueMembershipsTable.role, "owner"),
        eq(venueMembershipsTable.status, "active"),
      )).limit(1);
      if (membership && membership.managerId !== manager.id && membership.uid !== identity.uid) {
        throw new Error("firebase_owner_membership_collision");
      }
      if (membership) {
        await tx.update(venueMembershipsTable).set({
          managerId: manager.id,
          uid: isSyntheticWebOwnerUid(venue.profile.ownerUid) ? null : identity.uid,
          role: "owner",
          status: "active",
          acceptedAt: membership.acceptedAt ?? new Date(), updatedAt: new Date(),
        }).where(eq(venueMembershipsTable.id, membership.id));
      } else {
        await tx.insert(venueMembershipsTable).values({
          businessId: venue.business.id,
          managerId: manager.id,
          uid: isSyntheticWebOwnerUid(venue.profile.ownerUid) ? null : identity.uid,
          role: "owner", status: "active", acceptedAt: new Date(),
        });
        await tx.insert(venueMembershipAuditTable).values({
          businessId: venue.business.id, eventType: "granted", subjectUid: identity.uid,
          toRole: "owner", toStatus: "active",
          metadata: JSON.stringify({ source: "firebase_portal_registration", managerId: manager.id }),
        });
      }
      await markVenueRegistered(venue.profile.id, new Date(), tx);
      return manager.id;
    });
  } catch (error) {
    if (sendFirebaseFlowError(res, error)) return;
    throw error;
  }
  await issueSession(req, res, managerId, identity.uid);
});

router.post("/venue-manager/invitations/accept", authLimit, async (req, res): Promise<void> => {
  res.status(410).json({
    code: "firebase_required",
    message: "Password-based invitation acceptance is no longer available. Use /venue-manager/invitations/accept/firebase.",
  });
});

/**
 * POST /venue-manager/register
 * Kept as a migration-friendly URL, but new account creation must use Firebase.
 */
router.post("/venue-manager/register", authLimit, async (req, res): Promise<void> => {
  res.status(410).json({
    code: "firebase_required",
    message: "Password-based registration is no longer available. Use /venue-manager/register/firebase.",
  });
});

router.post("/venue-manager/password/recover", authLimit, async (req, res): Promise<void> => {
  const token = typeof req.body?.token === "string" ? req.body.token : "";
  const password = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
  if (!token || !passwordIsStrong(password)) {
    res.status(400).json({ message: "Use a valid recovery link and strong password." });
    return;
  }
  const [recovery] = await db.select().from(venueManagerTokensTable).where(and(
    eq(venueManagerTokensTable.tokenHash, hashOpaque(token)), eq(venueManagerTokensTable.purpose, "recovery"),
    isNull(venueManagerTokensTable.consumedAt), gt(venueManagerTokensTable.expiresAt, new Date()),
  )).limit(1);
  if (!recovery?.managerId) {
    res.status(400).json({ message: "This recovery link is invalid or has expired." });
    return;
  }
  const [recoveryManager] = await db.select({ firebaseUid: venueManagersTable.firebaseUid })
    .from(venueManagersTable).where(eq(venueManagersTable.id, recovery.managerId)).limit(1);
  if (recoveryManager?.firebaseUid) {
    res.status(409).json({ message: "This account uses Firebase sign-in. Use Firebase account recovery instead." });
    return;
  }
  await db.transaction(async (tx) => {
    await tx.update(venueManagersTable).set({
      passwordHash: await hashPassword(password), sessionVersion: 2, failedLoginAttempts: 0, lockedUntil: null,
      passwordChangedAt: new Date(), updatedAt: new Date(),
    }).where(eq(venueManagersTable.id, recovery.managerId!));
    await tx.update(venueManagerSessionsTable).set({ revokedAt: new Date() })
      .where(eq(venueManagerSessionsTable.managerId, recovery.managerId!));
    await tx.update(venueManagerTokensTable).set({ consumedAt: new Date() }).where(eq(venueManagerTokensTable.id, recovery.id));
  });
  res.status(204).end();
});

router.post("/venue-manager/password", requireSession, requireCsrf, async (req, res): Promise<void> => {
  const currentPassword = typeof req.body?.currentPassword === "string" ? req.body.currentPassword : "";
  const newPassword = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
  if (!passwordIsStrong(newPassword)) {
    res.status(400).json({ message: "Use a password with at least 12 characters, uppercase, lowercase, and a number." });
    return;
  }
  const [manager] = await db.select().from(venueManagersTable).where(eq(venueManagersTable.id, req.venueManagerSession!.managerId)).limit(1);
  if (!manager) {
    res.status(401).json({ message: "Your session has expired." });
    return;
  }
  if (manager.firebaseUid) {
    res.status(409).json({ message: "This account uses Firebase sign-in. Change your password through Firebase instead." });
    return;
  }
  if (!(await verifyPassword(currentPassword, manager.passwordHash))) {
    res.status(401).json({ message: "Current password is incorrect." });
    return;
  }
  await db.transaction(async (tx) => {
    await tx.update(venueManagersTable).set({ passwordHash: await hashPassword(newPassword), sessionVersion: manager.sessionVersion + 1, passwordChangedAt: new Date(), updatedAt: new Date() }).where(eq(venueManagersTable.id, manager.id));
    await tx.update(venueManagerSessionsTable).set({ revokedAt: new Date() }).where(eq(venueManagerSessionsTable.managerId, manager.id));
  });
  await issueSession(req, res, manager.id, null);
});

router.post("/venue-manager/businesses/:businessId/removal-request", requireSession, requireCsrf, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, ["owner"]);
  if (!membership) return;
  const current = await businessWithProfile(membership.businessId);
  if (!current) {
    res.status(404).json({ message: "Venue not found." });
    return;
  }
  const reason = optionalText(req.body?.reason, 2000) ?? null;
  // Record the removal request in the application history so admins can action it.
  // actorRole "applicant" maps to the venue-owner side (same as all applicant-initiated events).
  await db.insert(venueApplicationHistoryTable).values({
    venueOwnerProfileId: current.profile.id,
    eventType: "removal_requested",
    fromStatus: current.profile.applicationStatus,
    actorRole: "applicant",
    applicantMessage: reason,
    metadata: { managerId: req.venueManagerSession!.managerId, businessId: membership.businessId },
  });
  // Best-effort admin notification — failure must not prevent the 201 response.
  void import("../lib/email.js").then(({ sendAdminVenueRemovalRequestEmail }) =>
    sendAdminVenueRemovalRequestEmail({
      to: "metapp.contact@gmail.com",
      businessName: current.profile.businessName,
      reason,
      managerId: req.venueManagerSession!.managerId,
      businessId: membership.businessId,
    }).catch(() => {}),
  );
  res.status(201).json({ message: "Your removal request has been received. Our team will follow up within 2–3 business days." });
});

router.post("/venue-manager/businesses/:businessId/invitations", requireSession, requireCsrf, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, ["owner"]);
  if (!membership) return;
  const email = typeof req.body?.email === "string" ? normalizeEmail(req.body.email) : "";
  const role = req.body?.role as Role;
  if (!email || !roles.includes(role) || role === "owner") {
    res.status(400).json({ message: "Use an email and a manager or editor role." });
    return;
  }
  const token = randomToken();
  await db.insert(venueManagerTokensTable).values({
    businessId: membership.businessId, email, role, tokenHash: hashOpaque(token), purpose: "invite",
    expiresAt: new Date(Date.now() + INVITATION_TTL_MS), createdByManagerId: req.venueManagerSession!.managerId,
  });
  // Delivery belongs to the portal launch; return the one-time URL only to the owner for secure delivery.
  res.status(201).json({ invitationToken: token, expiresAt: new Date(Date.now() + INVITATION_TTL_MS).toISOString() });
});

router.post("/venue-manager/businesses/:businessId/recovery", requireSession, requireCsrf, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, ["owner"]);
  if (!membership) return;
  const managerId = Number(req.body?.managerId);
  const target = await activeMembership(managerId, membership.businessId, roles);
  if (!target) {
    res.status(404).json({ message: "Manager not found for this venue." });
    return;
  }
  const [manager] = await db.select().from(venueManagersTable).where(eq(venueManagersTable.id, managerId)).limit(1);
  if (!manager) {
    res.status(404).json({ message: "Manager not found." });
    return;
  }
  const token = randomToken();
  await db.insert(venueManagerTokensTable).values({
    managerId, businessId: membership.businessId, email: manager.email, role: target.role,
    tokenHash: hashOpaque(token), purpose: "recovery", expiresAt: new Date(Date.now() + RECOVERY_TTL_MS),
    createdByManagerId: req.venueManagerSession!.managerId,
  });
  res.status(201).json({ recoveryToken: token, expiresAt: new Date(Date.now() + RECOVERY_TTL_MS).toISOString() });
});

router.patch("/venue-manager/businesses/:businessId/memberships/:managerId", requireSession, requireCsrf, async (req, res): Promise<void> => {
  const actor = await requireBusinessRole(req, res, ["owner"]);
  if (!actor) return;
  const managerId = Number(req.params["managerId"]);
  const role = req.body?.role as Role;
  if (!Number.isInteger(managerId) || !roles.includes(role) || role === "owner") {
    res.status(400).json({ message: "Only manager and editor roles can be assigned." });
    return;
  }
  const target = await activeMembership(managerId, actor.businessId, roles);
  if (!target) {
    res.status(404).json({ message: "Manager not found for this venue." });
    return;
  }
  await db.transaction(async (tx) => {
    await tx.update(venueMembershipsTable).set({ role, updatedAt: new Date() }).where(eq(venueMembershipsTable.id, target.id));
    await tx.insert(venueMembershipAuditTable).values({ businessId: actor.businessId, membershipId: target.id, eventType: "role_changed", subjectUid: String(managerId), fromRole: target.role, toRole: role, actorUid: null, metadata: JSON.stringify({ actorManagerId: req.venueManagerSession!.managerId }) });
  });
  res.status(204).end();
});

router.delete("/venue-manager/businesses/:businessId/memberships/:managerId", requireSession, requireCsrf, async (req, res): Promise<void> => {
  const actor = await requireBusinessRole(req, res, ["owner"]);
  if (!actor) return;
  const managerId = Number(req.params["managerId"]);
  const target = await activeMembership(managerId, actor.businessId, ["manager", "editor"]);
  if (!target) {
    res.status(404).json({ message: "Manager not found for this venue." });
    return;
  }
  await db.transaction(async (tx) => {
    await tx.update(venueMembershipsTable).set({ status: "revoked", revokedAt: new Date(), updatedAt: new Date() }).where(eq(venueMembershipsTable.id, target.id));
    await tx.update(venueManagerSessionsTable).set({ revokedAt: new Date() }).where(eq(venueManagerSessionsTable.managerId, managerId));
    await tx.insert(venueMembershipAuditTable).values({ businessId: actor.businessId, membershipId: target.id, eventType: "revoked", subjectUid: String(managerId), fromRole: target.role, fromStatus: "active", toStatus: "revoked", metadata: JSON.stringify({ actorManagerId: req.venueManagerSession!.managerId }) });
  });
  res.status(204).end();
});

const objectStorageService = new ObjectStorageService();

const posterObjectEntityPath = (url: string): string | null => {
  const match = /^\/api\/storage(\/objects\/uploads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(url);
  return match?.[1] ?? null;
};

const discardableImagePath = (path: string): boolean =>
  /^\/objects\/uploads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(path);

async function isVenueImageReferenced(url: string): Promise<boolean> {
  const [profileRef, posterRef, eventRef, announcementRef] = await Promise.all([
    db.select({ id: venueOwnerProfilesTable.id }).from(venueOwnerProfilesTable).where(or(
      eq(venueOwnerProfilesTable.coverPhotoUrl, url),
      eq(venueOwnerProfilesTable.logoUrl, url),
      eq(venueOwnerProfilesTable.verificationDocUrl, url),
    )).limit(1),
    db.select({ id: venueBusinessesTable.id }).from(venueBusinessesTable).where(sql`
      (${venueBusinessesTable.qrPosterDesign} ->> 'logoUrl') = ${url}
      OR (${venueBusinessesTable.qrPosterDesign} ->> 'imageUrl') = ${url}
      OR EXISTS (
        SELECT 1
        FROM jsonb_array_elements(
          CASE
            WHEN jsonb_typeof(${venueBusinessesTable.qrPosterDesign} -> 'decorativeImages') = 'array'
              THEN ${venueBusinessesTable.qrPosterDesign} -> 'decorativeImages'
            ELSE '[]'::jsonb
          END
        ) AS decorative_image
        WHERE decorative_image ->> 'url' = ${url}
      )
    `).limit(1),
    db.select({ id: venueEventsTable.id }).from(venueEventsTable)
      .where(eq(venueEventsTable.imageUrl, url)).limit(1),
    db.select({ id: venueAnnouncementsTable.id }).from(venueAnnouncementsTable)
      .where(eq(venueAnnouncementsTable.imageUrl, url)).limit(1),
  ]);
  return Boolean(profileRef.length || posterRef.length || eventRef.length || announcementRef.length);
}

async function cleanupUnusedPosterImages(
  previous: VenueQrPosterDesign | null | undefined,
  next: VenueQrPosterDesign | null,
  onError: (error: unknown) => void,
): Promise<void> {
  const nextUrls = new Set([
    next?.logoUrl, next?.imageUrl, ...(next?.decorativeImages ?? []).map((image) => image.url),
  ].filter((url): url is string => Boolean(url)));
  const previousUrls = new Set([
    previous?.logoUrl, previous?.imageUrl, ...(previous?.decorativeImages ?? []).map((image) => image.url),
  ].filter((url): url is string => Boolean(url)));
  for (const url of previousUrls) {
    if (nextUrls.has(url)) continue;
    const objectPath = posterObjectEntityPath(url);
    if (!objectPath) continue;
    try {
      if (await isVenueImageReferenced(url)) continue;
      await objectStorageService.deleteObjectEntityFile(objectPath);
    } catch (error) {
      onError(error);
    }
  }
}

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;

/**
 * Validates the first bytes of a buffer against known image magic bytes.
 * JPEG: FF D8 FF
 * PNG:  89 50 4E 47 0D 0A 1A 0A
 * GIF:  47 49 46 38 (GIF8)
 * WebP: 52 49 46 46 ?? ?? ?? ?? 57 45 42 50 (RIFF????WEBP)
 */
router.post("/venue-manager/businesses/:businessId/images/upload", requireSession, requireCsrf, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, rewardRoles);
  if (!membership) return;
  const contentType = typeof req.body?.contentType === "string" ? req.body.contentType : "";
  if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(contentType)) {
    res.status(400).json({ message: "Only JPEG, PNG, WebP, or GIF images are allowed." });
    return;
  }
  // The contentType is bound into the presigned URL so GCS enforces the Content-Type header on PUT.
  const uploadURL = await objectStorageService.getObjectEntityUploadURL(contentType);
  const objectPath = objectStorageService.normalizeObjectEntityPath(uploadURL);
  res.json({ uploadURL, objectPath });
});

router.post("/venue-manager/businesses/:businessId/images/confirm", requireSession, requireCsrf, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, rewardRoles);
  if (!membership) return;
  const objectPath = typeof req.body?.objectPath === "string" ? req.body.objectPath : "";
  // objectPath must be a normalized path returned by the upload endpoint: /objects/uploads/<uuid>
  // Reject traversal attempts (e.g. /objects/uploads/../../etc/passwd).
  if (!objectPath.startsWith("/objects/uploads/") || objectPath.includes("..")) {
    res.status(400).json({ message: "Invalid object path." });
    return;
  }
  let objectFile;
  try {
    objectFile = await objectStorageService.getObjectEntityFile(objectPath);
  } catch {
    res.status(404).json({ message: "Uploaded file not found. Please retry the upload." });
    return;
  }
  // Download the first 16 bytes and check against known image magic bytes.
  const magicBytes = await objectStorageService.getObjectMagicBytes(objectFile, 16);
  if (!isAllowedImageMagicBytes(magicBytes)) {
    // Delete the rejected object so it doesn't accumulate in storage.
    await objectFile.delete().catch(() => undefined);
    res.status(422).json({ message: "File does not appear to be a valid image. Please upload a JPEG, PNG, WebP, or GIF." });
    return;
  }
  res.json({ url: `/api/storage${objectPath}` });
});

router.post("/venue-manager/businesses/:businessId/images/discard", requireSession, requireCsrf, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, contentRoles);
  if (!membership) return;
  const objectPath = typeof req.body?.objectPath === "string" ? req.body.objectPath : "";
  if (!discardableImagePath(objectPath)) {
    res.status(400).json({ message: "Invalid object path." });
    return;
  }
  const url = `/api/storage${objectPath}`;
  if (await isVenueImageReferenced(url)) {
    res.json({ deleted: false, referenced: true });
    return;
  }
  try {
    await objectStorageService.deleteObjectEntityFile(objectPath);
    res.json({ deleted: true, referenced: false });
  } catch (err) {
    req.log?.warn({ err, businessId: membership.businessId }, "Unable to discard an unused venue image.");
    res.status(500).json({ message: "Could not discard the unused image. Please try again." });
  }
});

/**
 * An approved owner may claim their venue using their authenticated Firebase
 * UID. This route never creates a password-only manager account: the submitted
 * password is ignored for backward request compatibility and a random,
 * unusable legacy hash is stored for the non-null legacy column.
 */
export function createVenueManagerClaimRouter(requireUid: (req: Request, res: Response, next: NextFunction) => void): IRouter {
  const claimRouter: IRouter = Router();
  claimRouter.post("/venue-manager/claim", requireUid, async (req, res): Promise<void> => {
    const suppliedEmail = typeof req.body?.email === "string" ? normalizeEmail(req.body.email) : "";
    const displayName = typeof req.body?.displayName === "string" ? req.body.displayName.trim().slice(0, 120) : "";
    if (!req.uid || !suppliedEmail || !displayName ||
        req.body?.acceptedTermsVersion !== VENUE_MANAGER_TERMS_VERSION) {
      res.status(400).json({ message: "A signed-in Firebase owner, email, name, and acceptance of the current Venue Manager terms are required." });
      return;
    }
    let email: string;
    try {
      const firebaseUser = await adminAuth().getUser(req.uid);
      if (!firebaseUser.email || !firebaseUser.emailVerified) {
        res.status(403).json({ message: "Verify your Firebase account email before claiming a venue." });
        return;
      }
      email = normalizeEmail(firebaseUser.email);
    } catch {
      res.status(503).json({ message: "Unable to verify your Firebase account email right now. Please try again." });
      return;
    }
    if (suppliedEmail !== email) {
      res.status(403).json({ message: "The submitted email must match your verified Firebase account email." });
      return;
    }
    const [profile] = await db.select().from(venueOwnerProfilesTable).where(and(eq(venueOwnerProfilesTable.ownerUid, req.uid!), eq(venueOwnerProfilesTable.isApproved, true), eq(venueOwnerProfilesTable.applicationStatus, "approved"))).limit(1);
    if (!profile) {
      res.status(403).json({ message: "Only the current approved venue owner can claim this business." });
      return;
    }
    const [business] = await db.select().from(venueBusinessesTable).where(eq(venueBusinessesTable.venueOwnerProfileId, profile.id)).limit(1);
    if (!business) {
      res.status(409).json({ message: "This venue is still being prepared. Try again shortly." });
      return;
    }
    const placeholderPasswordHash = await hashPassword(randomToken());
    let managerId: number;
    try {
      managerId = await db.transaction(async (tx) => {
        const [byUid] = await tx.select().from(venueManagersTable)
          .where(eq(venueManagersTable.firebaseUid, req.uid!)).limit(1);
        let manager = byUid;
        if (!manager) {
          const emailMatches = await tx.select({ id: venueManagersTable.id })
            .from(venueManagersTable)
            .where(sql`lower(btrim(${venueManagersTable.email})) = ${email}`)
            .limit(1);
          if (emailMatches.length) throw new Error("firebase_claim_email_exists");
        }

        const existingMembershipRows = manager
          ? await tx.select().from(venueMembershipsTable).where(and(
            eq(venueMembershipsTable.businessId, business.id),
            eq(venueMembershipsTable.managerId, manager.id),
          )).limit(1).for("update")
          : [];
        const existingMembership = existingMembershipRows[0];
        if (existingMembership?.status === "revoked") {
          throw new Error("firebase_claim_revoked_membership");
        }
        const [revokedOwnerMembership] = await tx.select({ id: venueMembershipsTable.id })
          .from(venueMembershipsTable).where(and(
            eq(venueMembershipsTable.businessId, business.id),
            eq(venueMembershipsTable.uid, req.uid!),
            eq(venueMembershipsTable.role, "owner"),
            eq(venueMembershipsTable.status, "revoked"),
          )).limit(1).for("update");
        if (revokedOwnerMembership) {
          throw new Error("firebase_claim_revoked_membership");
        }

        const [activeOwner] = await tx.select().from(venueMembershipsTable).where(and(
          eq(venueMembershipsTable.businessId, business.id),
          eq(venueMembershipsTable.role, "owner"),
          eq(venueMembershipsTable.status, "active"),
        )).limit(1).for("update");
        if (activeOwner && activeOwner.managerId !== null && activeOwner.managerId !== manager?.id) {
          throw new Error("firebase_claim_owner_collision");
        }
        if (activeOwner && activeOwner.managerId === null && activeOwner.uid !== req.uid) {
          throw new Error("firebase_claim_owner_collision");
        }

        if (!manager) {
          const [created] = await tx.insert(venueManagersTable).values({
            email,
            firebaseUid: req.uid!,
            displayName,
            passwordHash: placeholderPasswordHash,
            legalVersion: VENUE_MANAGER_TERMS_VERSION,
            legalAcceptedAt: new Date(),
          }).returning();
          if (!created) throw new Error("Unable to create Firebase-linked venue manager");
          manager = created;
        } else {
          await tx.update(venueManagersTable).set({
            legalVersion: VENUE_MANAGER_TERMS_VERSION,
            legalAcceptedAt: new Date(),
            updatedAt: new Date(),
          }).where(eq(venueManagersTable.id, manager.id));
        }

        if (existingMembership) {
          await tx.update(venueMembershipsTable).set({
            uid: req.uid!,
            role: "owner",
            status: "active",
            acceptedAt: existingMembership.acceptedAt ?? new Date(),
            revokedAt: null,
            updatedAt: new Date(),
          }).where(eq(venueMembershipsTable.id, existingMembership.id));
        } else if (activeOwner?.uid === req.uid) {
          await tx.update(venueMembershipsTable).set({ managerId: manager.id, updatedAt: new Date() })
            .where(eq(venueMembershipsTable.id, activeOwner.id));
        } else if (!activeOwner) {
          await tx.insert(venueMembershipsTable).values({
            businessId: business.id, managerId: manager.id, uid: req.uid!,
            role: "owner", status: "active", acceptedAt: new Date(),
          });
        }
        if (!existingMembership) {
          await tx.insert(venueMembershipAuditTable).values({
            businessId: business.id,
            membershipId: activeOwner?.id ?? null,
            eventType: "granted",
            subjectUid: req.uid!,
            toRole: "owner",
            toStatus: "active",
            metadata: JSON.stringify({ source: "firebase_owner_claim", firebaseUid: req.uid }),
          });
        }
        await tx.update(venueOwnerProfilesTable).set({ contactEmail: email, updatedAt: new Date() })
          .where(eq(venueOwnerProfilesTable.id, profile.id));
        return manager.id;
      });
    } catch (error) {
      if (error instanceof Error && error.message === "firebase_claim_email_exists") {
        res.status(409).json({ code: "link_required", message: "A manager account already uses this email. Link that account with its current password instead of claiming by email." });
        return;
      }
      if (error instanceof Error && error.message === "firebase_claim_owner_collision") {
        res.status(409).json({ message: "This venue already has a different active owner." });
        return;
      }
      if (error instanceof Error && error.message === "firebase_claim_revoked_membership") {
        res.status(403).json({ message: "Your venue manager access to this venue was revoked and cannot be restored through owner claim." });
        return;
      }
      if ((error as { code?: string } | null)?.code === "23505") {
        res.status(409).json({ message: "This Firebase identity or venue membership is already linked to another account." });
        return;
      }
      throw error;
    }
    await issueSession(req, res, managerId, req.uid);
  });
  return claimRouter;
}

// ── Guests leaderboard ──────────────────────────────────────────────────────

router.get("/venue-manager/businesses/:businessId/guests", requireSession, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, roles);
  if (!membership) return;
  const business = await businessWithProfile(membership.businessId);
  if (!business) return void res.status(404).json({ message: "Venue not found." });
  const placeId = business.business.placeId;

  const limit = Math.min(Number(req.query.limit) || 50, 100);
  const offset = Math.max(Number(req.query.offset) || 0, 0);

  const periodParam = req.query.period;
  const now = new Date();
  let sinceDate: Date | null = null;
  if (periodParam === "month") {
    sinceDate = new Date(now.getFullYear(), now.getMonth(), 1);
  } else if (periodParam === "week") {
    const dayOfWeek = now.getDay(); // 0=Sun
    sinceDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOfWeek);
  }

  const searchParam = typeof req.query.search === "string" ? req.query.search.trim() : "";

  // Build the checkin date predicate
  const checkinWhere = sinceDate
    ? and(eq(hubCheckinsTable.placeId, placeId), gte(hubCheckinsTable.createdAt, sinceDate))
    : eq(hubCheckinsTable.placeId, placeId);

  // When a name search is present we filter HAVING (after GROUP BY) via a
  // subquery so both the leaderboard rows and the accurate total respect it.
  // We achieve this by joining only the aggregated subquery and applying the
  // name filter there — Drizzle's fluent API makes the inline approach easier,
  // so we use raw sql for the HAVING-equivalent filter on displayName.
  const nameFilter = searchParam
    ? ilike(profilesTable.displayName, `%${searchParam}%`)
    : undefined;

  // Combined WHERE: checkin date + (optional) profile name match
  const fullWhere = nameFilter ? and(checkinWhere, nameFilter) : checkinWhere;

  const [guestRows, totalRows] = await Promise.all([
    db.select({
      uid: hubCheckinsTable.userUid,
      displayName: profilesTable.displayName,
      photoUrl: profilesTable.photoUrl,
      bio: profilesTable.bio,
      interests: profilesTable.interests,
      isPioneer: profilesTable.isPioneer,
      checkinCount: count(hubCheckinsTable.id),
      lastCheckinAt: sql<string>`MAX(${hubCheckinsTable.createdAt})`,
    })
      .from(hubCheckinsTable)
      .leftJoin(profilesTable, eq(hubCheckinsTable.userUid, profilesTable.uid))
      .where(fullWhere)
      .groupBy(
        hubCheckinsTable.userUid,
        profilesTable.displayName,
        profilesTable.photoUrl,
        profilesTable.bio,
        profilesTable.interests,
        profilesTable.isPioneer,
      )
      .orderBy(
        desc(count(hubCheckinsTable.id)),
        // Secondary: most recent visitor first when counts are tied.
        // Tertiary: stable UID sort so rows never shift between pages.
        desc(sql<string>`MAX(${hubCheckinsTable.createdAt})`),
        hubCheckinsTable.userUid,
      )
      .limit(limit)
      .offset(offset),
    db
      .select({ total: sql<number>`COUNT(DISTINCT ${hubCheckinsTable.userUid})` })
      .from(hubCheckinsTable)
      .leftJoin(profilesTable, eq(hubCheckinsTable.userUid, profilesTable.uid))
      .where(fullWhere),
  ]);
  const eventAttendanceDateWhere = sinceDate
    ? and(
        eq(eventAttendanceTable.eventType, "venue"),
        eq(venueEventsTable.placeId, placeId),
        eq(venueEventsTable.isHidden, false),
        gte(eventAttendanceTable.checkedInAt, sinceDate),
      )
    : and(
        eq(eventAttendanceTable.eventType, "venue"),
        eq(venueEventsTable.placeId, placeId),
        eq(venueEventsTable.isHidden, false),
      );
  const eventAttendanceWhere = nameFilter
    ? and(eventAttendanceDateWhere, nameFilter)
    : eventAttendanceDateWhere;
  const eventAttendeeRows = await db
    .select({
      uid: eventAttendanceTable.userUid,
      displayName: profilesTable.displayName,
      photoUrl: profilesTable.photoUrl,
      bio: profilesTable.bio,
      interests: profilesTable.interests,
      isPioneer: profilesTable.isPioneer,
      checkinCount: count(eventAttendanceTable.id),
      lastCheckinAt: sql<string>`MAX(${eventAttendanceTable.checkedInAt})`,
    })
    .from(eventAttendanceTable)
    .innerJoin(venueEventsTable, eq(venueEventsTable.id, eventAttendanceTable.eventId))
    .leftJoin(profilesTable, eq(eventAttendanceTable.userUid, profilesTable.uid))
    .where(eventAttendanceWhere)
    .groupBy(
      eventAttendanceTable.userUid,
      profilesTable.displayName,
      profilesTable.photoUrl,
      profilesTable.bio,
      profilesTable.interests,
      profilesTable.isPioneer,
    )
    .orderBy(
      desc(count(eventAttendanceTable.id)),
      desc(sql<string>`MAX(${eventAttendanceTable.checkedInAt})`),
      eventAttendanceTable.userUid,
    )
    .limit(200);

  res.json({
    guests: guestRows.map((row, i) => ({
      rank: offset + i + 1,
      uid: row.uid,
      displayName: row.displayName ?? "Met member",
      photoUrl: row.photoUrl ?? null,
      bio: row.bio ?? null,
      interests: row.interests ?? [],
      isPioneer: row.isPioneer ?? false,
      checkinCount: Number(row.checkinCount),
      lastCheckinAt: row.lastCheckinAt,
    })),
    eventAttendees: eventAttendeeRows.map((row, i) => ({
      rank: i + 1,
      uid: row.uid,
      displayName: row.displayName ?? "Met member",
      photoUrl: row.photoUrl ?? null,
      bio: row.bio ?? null,
      interests: row.interests ?? [],
      isPioneer: row.isPioneer ?? false,
      checkinCount: Number(row.checkinCount),
      lastCheckinAt: row.lastCheckinAt,
    })),
    total: Number(totalRows[0]?.total ?? 0),
  });
});

router.post("/venue-manager/businesses/:businessId/guests/:uid/reveal", requireSession, requireCsrf, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, roles);
  if (!membership) return;
  const business = await businessWithProfile(membership.businessId);
  if (!business) return void res.status(404).json({ message: "Venue not found." });
  const placeId = business.business.placeId;

  const recipientUid = req.params["uid"] as string;
  const message = typeof req.body?.message === "string" ? req.body.message.trim().slice(0, 240) || null : null;

  // Resolve the manager's email to find their Met Firebase UID.
  const [managerRow] = await db
    .select({ email: venueManagersTable.email })
    .from(venueManagersTable)
    .where(eq(venueManagersTable.id, req.venueManagerSession!.managerId))
    .limit(1);
  if (!managerRow) return void res.status(401).json({ message: "Session manager not found." });

  let managerUid: string;
  try {
    const firebaseUser = await adminAuth().getUserByEmail(managerRow.email);
    managerUid = firebaseUser.uid;
  } catch {
    res.status(422).json({
      message: "No Met account found for your email address. Create a Met account using the same email to send reveals.",
    });
    return;
  }

  if (managerUid === recipientUid) {
    res.status(400).json({ message: "Cannot send a reveal to yourself." });
    return;
  }

  // Confirm the target has a Met profile.
  const [recipient] = await db
    .select({
      pushToken: profilesTable.pushToken,
      displayName: profilesTable.displayName,
      notificationPrefs: profilesTable.notificationPrefs,
    })
    .from(profilesTable)
    .where(eq(profilesTable.uid, recipientUid))
    .limit(1);
  if (!recipient) return void res.status(404).json({ message: "Guest profile not found." });

  // Check either a regular venue visit or an event-specific attendance record.
  const [checkin] = await db
    .select({ id: hubCheckinsTable.id })
    .from(hubCheckinsTable)
    .where(and(eq(hubCheckinsTable.placeId, placeId), eq(hubCheckinsTable.userUid, recipientUid)))
    .limit(1);
  const [eventCheckin] = checkin ? [undefined] : await db
    .select({ id: eventAttendanceTable.id })
    .from(eventAttendanceTable)
    .innerJoin(venueEventsTable, eq(venueEventsTable.id, eventAttendanceTable.eventId))
    .where(and(
      eq(eventAttendanceTable.eventType, "venue"),
      eq(eventAttendanceTable.userUid, recipientUid),
      eq(venueEventsTable.placeId, placeId),
      eq(venueEventsTable.isHidden, false),
    ))
    .limit(1);
  if (!checkin && !eventCheckin) {
    return void res.status(400).json({ message: "This guest has not checked in at your venue or one of its events." });
  }

  // Confirm the manager themselves has a Met profile so the reveal has a real sender.
  const [senderProfile] = await db
    .select({ displayName: profilesTable.displayName })
    .from(profilesTable)
    .where(eq(profilesTable.uid, managerUid))
    .limit(1);
  if (!senderProfile) {
    res.status(422).json({
      message: "Your Met profile was not found. Make sure your Met account is set up before sending reveals.",
    });
    return;
  }

  // Enforce a 7-day cool-down after a guest declines a reveal.  The unique
  // constraint on (senderUid, recipientUid) means there is at most one row;
  // we check its status and when it was last updated.
  const REVEAL_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
  const cooldownCutoff = new Date(Date.now() - REVEAL_COOLDOWN_MS);
  const [existingReveal] = await db
    .select({ status: revealRequestsTable.status, updatedAt: revealRequestsTable.updatedAt })
    .from(revealRequestsTable)
    .where(
      and(
        eq(revealRequestsTable.senderUid, managerUid),
        eq(revealRequestsTable.recipientUid, recipientUid),
      ),
    )
    .limit(1);

  if (existingReveal?.status === "declined" && existingReveal.updatedAt > cooldownCutoff) {
    const daysLeft = Math.ceil((existingReveal.updatedAt.getTime() + REVEAL_COOLDOWN_MS - Date.now()) / 86_400_000);
    res.status(429).json({
      message: `This guest declined your last reveal. You can try again in ${daysLeft} day${daysLeft === 1 ? "" : "s"}.`,
    });
    return;
  }

  const now = new Date();
  await db
    .insert(revealRequestsTable)
    .values({ senderUid: managerUid, recipientUid, message, status: "pending" })
    .onConflictDoUpdate({
      target: [revealRequestsTable.senderUid, revealRequestsTable.recipientUid],
      set: { message, status: "pending", createdAt: now, updatedAt: now, respondedAt: null },
    });

  await mirrorRevealRequest({ senderUid: managerUid, recipientUid, status: "pending", message });

  if (recipient.notificationPrefs?.notifyConnectionRequests !== false) {
    await sendPush(recipient.pushToken, {
      title: `${senderProfile.displayName ?? "Someone"} wants to reveal to you`,
      body: "Tap to view their request.",
      data: { type: "reveal_request", fromUid: managerUid },
    });
  }

  res.status(201).json({ message: "Reveal sent." });
});

// GET /api/venue-manager/businesses/:businessId/guests/reveals
// Returns the recipient UIDs of outbound reveal requests sent by this
// manager's Met account, split by status:
//   sentUids     — pending or accepted (shown as "Reveal sent")
//   declinedUids — declined by the guest (shown as "Previously declined")
// Used by the Guests page to pre-populate the reveal state on load so
// navigating away and back doesn't reset it.
router.get("/venue-manager/businesses/:businessId/guests/reveals", requireSession, async (req, res): Promise<void> => {
  const membership = await requireBusinessRole(req, res, roles);
  if (!membership) return;

  // Look up the manager's email so we can resolve their Firebase UID.
  const [managerRow] = await db
    .select({ email: venueManagersTable.email })
    .from(venueManagersTable)
    .where(eq(venueManagersTable.id, req.venueManagerSession!.managerId))
    .limit(1);
  if (!managerRow) return void res.status(401).json({ message: "Session manager not found." });

  let managerUid: string;
  try {
    const firebaseUser = await adminAuth().getUserByEmail(managerRow.email);
    managerUid = firebaseUser.uid;
  } catch {
    // Manager has no Met account yet — no reveals have been sent.
    res.json({ sentUids: [], declinedUids: [] });
    return;
  }

  const rows = await db
    .select({ recipientUid: revealRequestsTable.recipientUid, status: revealRequestsTable.status })
    .from(revealRequestsTable)
    .where(
      and(
        eq(revealRequestsTable.senderUid, managerUid),
        inArray(revealRequestsTable.status, ["pending", "accepted", "declined"]),
      ),
    );

  const sentUids = rows.filter((r) => r.status !== "declined").map((r) => r.recipientUid);
  const declinedUids = rows.filter((r) => r.status === "declined").map((r) => r.recipientUid);

  res.json({ sentUids, declinedUids });
});

export default router;
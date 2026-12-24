/**
 * Venue Owner Portal — API routes
 *
 * POST   /venue-owner/register                     — claim a venue
 * GET    /venue-owner/me                            — owner's own profile
 * PUT    /venue-owner/me                            — update own profile
 * GET    /venue-owner/:placeId                      — public (approved only)
 *
 * GET    /venue-owner/me/events                    — list events for selected venue
 * POST   /venue-owner/me/events                    — create venue event
 * GET    /venue-owner/:placeId/events              — list events for venue
 * PUT    /venue-owner/me/events/:id                — update venue event
 * DELETE /venue-owner/me/events/:id               — delete venue event
 * POST   /venue-events/:id/rsvp                    — RSVP to an event
 * GET    /venue-events/:id/rsvp                    — caller's current RSVP
 *
 * POST   /venue-owner/me/rewards                  — create reward
 * GET    /venue-owner/:placeId/rewards             — list rewards for venue
 * PUT    /venue-owner/me/rewards/:id              — update reward
 * POST   /venue-owner/crown-reward-winners        — cron: pick winners
 *
 * POST   /venue-owner/me/announcements            — create announcement
 * GET    /venue-owner/:placeId/announcements      — list announcements
 * DELETE /venue-owner/me/announcements/:id        — delete announcement
 *
 * GET    /api/hubs/venue-owners                   — map layer GeoJSON-style points
 *
 * GET    /venue-owner/me/dashboard               — owner analytics
 * GET    /venue-owner/me/guests                — guest leaderboard (search + period filter)
 *
 * GET    /admin/venue-owner/pending              — admin: list pending claims
 * POST   /admin/venue-owner/approve/:id          — admin: approve
 * POST   /admin/venue-owner/reject/:id           — admin: reject
 *
 * POST   /venue-owner/expire-pending-claims      — cron: release ghost-locked placeIds
 * POST   /venue-owner/alert-unsent-claim-links   — cron: alert on approved venues with no claim link sent
 */

import express, { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import { normalizeGoogleVenueType, lookupGoogleVenueType } from "../lib/venueCategory";
import { venueCategories } from "@workspace/db/schema";
import {
  arrayContains,
  eq,
  and,
  desc,
  exists,
  gte,
  gt,
  lt,
  sql,
  count,
  isNull,
  isNotNull,
  inArray,
  ne,
  or,
  ilike,
} from "drizzle-orm";
import {
  db,
  communityEventsTable,
  venueOwnerProfilesTable,
  venueActivationPoliciesTable,
  venueApplicationHistoryTable,
  venueEventsTable,
  venueEventRsvpsTable,
  venueEventWelcomeNoteDeliveriesTable,
  eventAttendanceTable,
  venueRewardsTable,
  venueAnnouncementsTable,
  venueContentReportsTable,
  hubCheckinsTable,
  profilesTable,
  venueAdminCredentialsTable,
  salesAgentsTable,
  venueBusinessesTable,
  venueMembershipsTable,
  venueMembershipAuditTable,
  venueManagerRegistrationTokensTable,
  venueManagersTable,
  venueManagerSessionsTable,
  venueManagerTokensTable,
  venueApplicationInviteTokensTable,
  venueOutreachEmailLogsTable,
  venueOutreachFollowUpsTable,
  venueOutreachEmailSuppressionsTable,
  venueOutreachClearedBounceMessagesTable,
  venueOutreachManualReplyEventsTable,
} from "@workspace/db";
import { requireUid } from "../middlewares/requireUid";
import { createIpRateLimiter, createUserRateLimiter } from "../middlewares/rateLimit";
import { sendPush, sendPushWithStatus } from "../lib/push";
import { recordNotificationForUser } from "../lib/notificationInbox";
import { logger } from "../lib/logger";
import {
  notifyCommunityEventInvitation,
  notifyVenueEventRsvps,
} from "../lib/eventNotifications";
import { getRegistrationDeadline, recordVenueInvitation } from "../lib/venueActivation";
import { deleteVenueOwnerProfile } from "../lib/deleteVenueOwnerProfile";
import { adminAuth, adminStorage } from "../lib/firebaseAdmin";
import { deleteVenueStorageFiles } from "../lib/deleteVenueStorageFiles";
import { createDatingPhotoVerificationAdminRouter } from "./datingPhotoVerificationAdmin";
import { createDatingGovernmentIdVerificationAdminRouter } from "./datingGovernmentIdVerificationAdmin";
import {
  EVENT_PHOTO_MAX_COUNT,
  getEventPhotosExpireAt,
} from "../lib/eventPhotoRetention";
import { validateOwnedEventGalleryPhotos } from "../lib/eventPhotoValidation";
import {
  buildEventInviteUrl,
  createEventInviteLinkFields,
  createEventInvitePasscodeFields,
  createEventInviteTokenFields,
  decryptEventInviteToken,
} from "../lib/eventInviteLinks";
import { ObjectStorageService } from "../lib/objectStorage";
import {
  getSupportedImageContentType,
  imageMagicMatchesContentType,
  isAllowedImageMagicBytes,
} from "../lib/imageMagic";
import {
  PrepareAdminManagedImageBody,
  PrepareAdminManagedImageResponse,
  ConfirmAdminManagedImageBody,
  ConfirmAdminManagedImageResponse,
  UpdateVenueOutreachPlaceIdParams,
  UpdateVenueOutreachPlaceIdBody,
  UpdateVenueOutreachPlaceIdResponse,
  ClearFailedVenueOutreachBody,
  ClearFailedVenueOutreachResponse,
  SyncGmailVenueOutreachBouncesBody,
  SyncGmailVenueOutreachBouncesResponse,
  SyncGmailVenueOutreachRepliesResponse,
  ClassifyPendingVenueOutreachRepliesResponse,
  PreviewGmailVenueOutreachBounceReconciliationBody,
  PreviewGmailVenueOutreachBounceReconciliationResponse,
  ApplyGmailVenueOutreachBounceReconciliationBody,
  ApplyGmailVenueOutreachBounceReconciliationResponse,
  LinkGmailBounceToVenueOutreachParams,
  LinkGmailBounceToVenueOutreachBody,
  LinkGmailBounceToVenueOutreachResponse,
  UpdateVenueOutreachFollowUpBody,
  UpdateVenueOutreachFollowUpResponse,
  UpdateVenueOutreachManualInterestBody,
  UpdateVenueOutreachManualInterestResponse,
  CreateVenueOutreachManualReplyEventBody,
  CreateVenueOutreachManualReplyEventResponse,
  UpdateVenueOutreachEmailSuppressionBody,
  UpdateVenueOutreachEmailSuppressionResponse,
  DeleteVenueOutreachHistoryBody,
  DeleteVenueOutreachHistoryResponse,
  DeleteAdminVenueResponse,
  CreateVenueRegistrationDraftHeader,
  CreateVenueRegistrationDraftResponse,
  GetVenueRegistrationDraftTargetsResponse,
  ListAdminOpenStreetMapAttractionsQueryParams,
  ListAdminOpenStreetMapAttractionsResponse,
  ImportApprovedTouristAttractionsResponse,
} from "@workspace/api-zod";
import {
  sendVenueRejectedEmail,
  sendVenueChangesRequestedEmail,
  sendRegistrationLinkEmailWithResult,
  buildRegistrationLinkEmailContent,
  sendVenueContactRequestEmail,
  sendNewVenueOutreachEmailWithResult,
  sendClaimLinkOverdueAlertEmail,
  getMetAppIntroVideoAssets,
  getVenueManagerBaseUrl,
} from "../lib/email.js";
import { OUTREACH_TEMPLATE_IDS, OUTREACH_TEMPLATES, buildVenueOutreachEmail } from "../lib/venueOutreachEmail.js";
import { createVenueManagerUpdatePosterPack } from "../lib/venueManagerUpdatePosters.js";
import {
  discoverOpenStreetMapAttractions,
  OPENSTREETMAP_ATTRIBUTION_URL,
} from "../lib/openStreetMapAttractions.js";
import {
  APPROVED_TOURIST_ATTRACTIONS,
  type TouristAttractionImportEntry,
} from "../lib/approvedTouristAttractions.js";
import { ADDITIONAL_WORLD_TOURIST_ATTRACTIONS } from "../lib/additionalWorldTouristAttractions.js";
import { WORLD_TOURIST_ATTRACTIONS } from "../lib/worldTouristAttractions.js";
import { z } from "zod/v4";
import { venueGuestbookTable } from "@workspace/db";
import crypto from "node:crypto";
import { createVenueEmailTemplatesRouter } from "./venueEmailTemplates.js";
import { createVenueIntroProfilesRouter } from "./venueIntroProfiles.js";
import {
  ACTIVE_VENUE_APPLICATION_STATUS,
  loadVenueAccess,
  parseSelectedVenueBusinessId,
  type VenueAccess,
  type VenueAccessRole,
} from "../lib/venueOwnerAccess";
import { gmailFailureStatus } from "../lib/gmailDeliveryStatus.js";
import { createGmailHtmlDraft } from "../lib/gmail.js";
import { DEFAULT_EVENT_WELCOME_NOTE_STYLE } from "../lib/eventWelcomeNoteStyle";
import {
  VENUE_REGISTRATION_DRAFT_TARGETS,
  isExpectedVenueRegistrationDraftPdf,
  normalizeVenueDraftName,
  venueDraftNameMatchesBusinessName,
  venueNameFromDraftPdf,
} from "../lib/venueRegistrationDraftTargets.js";
import {
  matchGmailBounceToOutreach,
  readGmailDeliveryFailures,
  readGmailDeliveryFailureNoticesByIds,
  findGmailSentMessageByRfcMessageId,
  gmailSentMessageIdExists,
  readGmailSentMessageById,
  readGmailAccountEmail,
  type BounceCandidateMatch,
  type GmailBounceNotice,
  type GmailSentMessage,
  type OutreachBounceCandidate,
} from "../lib/gmailBounceSync.js";
import {
  classifyMatchedVenueOutreachReplies,
  shouldClassifyVenueOutreachReply,
  VENUE_OUTREACH_REPLY_CLASSIFICATION_VERSION,
  gmailReplyReferenceIds,
  hasPotentialLegacyVenueOutreachTarget,
  hasPotentialVenueOutreachThreadRecoveryTarget,
  matchGmailReplyToVenueOutreach,
  matchGmailReplyToLegacyVenueOutreach,
  matchGmailReplyToVenueOutreachThread,
  readGmailVenueOutreachReplies,
  readGmailVenueOutreachThread,
} from "../lib/gmailReplySync.js";

const venueApplicationStatuses = [
  "draft",
  "submitted",
  "under_review",
  "changes_requested",
  "rejected",
  "resubmitted",
  "approved",
  "withdrawn",
  "expired",
] as const;
type VenueApplicationStatus = (typeof venueApplicationStatuses)[number];

const APPLICATION_STATUS_LABELS: Record<VenueApplicationStatus, string> = {
  draft: "Draft",
  submitted: "Submitted",
  under_review: "Under review",
  changes_requested: "Changes requested",
  rejected: "Not approved",
  resubmitted: "Resubmitted",
  approved: "Approved",
  withdrawn: "Withdrawn",
  expired: "Expired",
};

/**
 * Statuses where the application is sitting in the reviewer's queue. Every
 * admin decision transitions *out* of this set, which is what makes a repeated
 * or concurrent decision a no-op conflict rather than an overwrite.
 */
const REVIEWABLE_STATUSES = ["submitted", "under_review", "resubmitted"] as const;

/** Statuses where the applicant still holds the venue but owes us an update. */
const APPLICANT_ACTION_STATUSES = ["rejected", "changes_requested"] as const;

function isReviewable(status: string): boolean {
  return (REVIEWABLE_STATUSES as readonly string[]).includes(status);
}

const venueApplicationInputSchema = z.object({
  placeId: z.string().trim().min(1).max(255),
  placeName: z.string().trim().min(1).max(255),
  businessName: z.string().trim().min(1).max(255),
  lat: z.coerce.number().finite().gte(-90).lte(90),
  lng: z.coerce.number().finite().gte(-180).lte(180),
  tagline: z.string().trim().max(160).optional().nullable(),
  description: z.string().trim().max(1000).optional().nullable(),
  verificationDocUrl: z.string().trim().url().max(2000),
  registrationNotes: z.string().trim().max(500).optional().nullable(),
  // Provided automatically by the mobile app from the applicant's Firebase
  // Auth email so the admin always has an address to send the registration link to.
  contactEmail: z.string().trim().email().max(255).optional().nullable(),
});

const nativeBranchApplicationInputSchema = venueApplicationInputSchema.omit({
  contactEmail: true,
});

type VenueApplicationInput = z.infer<typeof venueApplicationInputSchema>;

const router: IRouter = Router();
router.use(
  "/admin/venue-owner/dating-photo-verifications",
  createDatingPhotoVerificationAdminRouter(requireAdminSession, adminActorUid),
);
router.use(
  "/admin/venue-owner/dating-government-id-verifications",
  createDatingGovernmentIdVerificationAdminRouter(
    requireAdminSession,
    adminActorUid,
  ),
);
const eventWelcomeNoteStyleSchema = z.object({
  font: z.enum(["classic", "handwritten", "serif"]),
  color: z.enum(["ink", "forest", "soft"]),
  card: z.enum(["paper", "garden", "postcard", "guestbook"]),
}).strict();
const ADMIN_SESSION_COOKIE = "met_venue_admin";
const ADMIN_SESSION_MAX_AGE_MS = 8 * 60 * 60 * 1000;

function deriveScryptKey(password: string, salt: string, keyLength: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keyLength, { N: 16_384, r: 8, p: 1 }, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
}

function adminSessionOptions(req: Request) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: req.secure || process.env["NODE_ENV"] === "production",
    signed: true,
    maxAge: ADMIN_SESSION_MAX_AGE_MS,
    path: "/api/admin/venue-owner",
  };
}

// ---------------------------------------------------------------------------
// Security helpers
// ---------------------------------------------------------------------------

type AdminSession = { credentialId: number; sessionVersion: number; expiresAt: number };

const GMAIL_BOUNCE_RECONCILIATION_TTL_MS = 10 * 60_000;
const GMAIL_BOUNCE_RECONCILIATION_WINDOW_MS = 15 * 60_000;
const MAX_GMAIL_BOUNCE_RECONCILIATION_ENTRIES = 250;
const EXPECTED_GMAIL_BOUNCE_RECONCILIATION_COUNT = 98;
const gmailBounceReconciliationSourceSchema = z.object({
  version: z.literal(1),
  credentialId: z.number().int().positive(),
  sessionVersion: z.number().int().positive(),
  expiresAt: z.number().int().positive(),
  scannedCount: z.number().int().nonnegative(),
  notices: z.array(z.object({
    gmailMessageId: z.string().min(1).max(256),
    recipientEmail: z.string().email(),
    recipientCount: z.number().int().positive(),
    recipientMismatch: z.boolean(),
    originalMessageId: z.string().min(1).max(998),
    originalSentAt: z.coerce.date(),
  })).max(MAX_GMAIL_BOUNCE_RECONCILIATION_ENTRIES),
});

const gmailBounceReconciliationEntrySchema = z.object({
  gmailMessageId: z.string().min(1).max(256),
  outreachLogId: z.number().int().positive(),
  originalMessageId: z.string().min(1).max(998),
  storedRfcMessageId: z.string().min(1).max(998),
  sentMessageId: z.string().min(1).max(256),
  recipientEmail: z.string().email(),
  originalSentAt: z.string().datetime(),
  createdAt: z.string().datetime(),
  sentAt: z.string().datetime(),
});

const gmailBounceReconciliationPlanSchema = z.object({
  version: z.literal(1),
  credentialId: z.number().int().positive(),
  sessionVersion: z.number().int().positive(),
  expiresAt: z.number().int().positive(),
  entries: z.array(gmailBounceReconciliationEntrySchema)
    .max(MAX_GMAIL_BOUNCE_RECONCILIATION_ENTRIES),
});

type GmailBounceReconciliationEntry = z.infer<typeof gmailBounceReconciliationEntrySchema>;
type GmailBounceReconciliationPlan = z.infer<typeof gmailBounceReconciliationPlanSchema>;
type GmailBounceReconciliationSource = z.infer<typeof gmailBounceReconciliationSourceSchema>;

type GmailBounceReconciliationLogRow = {
  id: number;
  businessName: string;
  recipientEmail: string;
  kind: string;
  deliveryStatus: string;
  createdAt: Date;
  sentAt: Date | null;
  gmailRfcMessageId: string | null;
  gmailBounceMessageId: string | null;
};

function normalizeReconciliationMessageId(value: string | null | undefined): string | null {
  const normalized = value?.trim().replace(/^<|>$/g, "").trim().toLowerCase();
  return normalized || null;
}

function createGmailBounceReconciliationToken(
  plan: GmailBounceReconciliationPlan,
  secret: string,
): string {
  return createSignedGmailBounceToken(plan, secret);
}

function createSignedGmailBounceToken(payloadValue: unknown, secret: string): string {
  const payload = Buffer.from(JSON.stringify(payloadValue)).toString("base64url");
  const signature = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

function readSignedGmailBounceToken(token: string, secret: string): unknown | null {
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return null;
  const expected = crypto.createHmac("sha256", secret).update(payload).digest();
  const provided = Buffer.from(signature, "base64url");
  if (provided.length !== expected.length || !crypto.timingSafeEqual(provided, expected)) return null;
  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as unknown;
  } catch {
    return null;
  }
}

function readGmailBounceReconciliationToken(
  token: string,
  secret: string,
): GmailBounceReconciliationPlan | null {
  const parsed = gmailBounceReconciliationPlanSchema.safeParse(
    readSignedGmailBounceToken(token, secret),
  );
  return parsed.success ? parsed.data : null;
}

function readGmailBounceReconciliationSource(
  token: string,
  secret: string,
): GmailBounceReconciliationSource | null {
  const parsed = gmailBounceReconciliationSourceSchema.safeParse(
    readSignedGmailBounceToken(token, secret),
  );
  return parsed.success ? parsed.data : null;
}

function withinTimeWindow(left: Date, right: Date, windowMs: number): boolean {
  return Math.abs(left.getTime() - right.getTime()) <= windowMs;
}

type InitialGmailBounceReconciliationNotice = Pick<
  GmailBounceNotice,
  | "gmailMessageId"
  | "recipientEmail"
  | "recipientCount"
  | "recipientMismatch"
  | "originalMessageId"
  | "originalSentAt"
>;

function findInitialGmailBounceReconciliationCandidates<T extends InitialGmailBounceReconciliationNotice>(
  notices: T[],
  logs: GmailBounceReconciliationLogRow[],
  processedMessageIds: Set<string>,
): Array<{
  notice: T;
  row: GmailBounceReconciliationLogRow;
}> {
  const candidates: Array<{
    notice: T;
    row: GmailBounceReconciliationLogRow;
  }> = [];
  for (const notice of notices) {
    const originalMessageId = normalizeReconciliationMessageId(notice.originalMessageId);
    if (
      processedMessageIds.has(notice.gmailMessageId) ||
      notice.recipientMismatch ||
      notice.recipientCount !== 1 ||
      !notice.originalSentAt ||
      !originalMessageId
    ) continue;

    const exactIdRows = logs.filter((row) =>
      normalizeReconciliationMessageId(row.gmailRfcMessageId) === originalMessageId,
    );
    if (exactIdRows.length > 0) continue;

    const normalizedRecipient = notice.recipientEmail.trim().toLowerCase();
    const nearbyRows = logs.filter((row) =>
      row.recipientEmail.trim().toLowerCase() === normalizedRecipient &&
      withinTimeWindow(row.createdAt, notice.originalSentAt!, GMAIL_BOUNCE_RECONCILIATION_WINDOW_MS),
    );
    if (nearbyRows.length !== 1) continue;
    const row = nearbyRows[0]!;
    if (
      row.kind !== "manager_announcement" ||
      row.deliveryStatus !== "sent" ||
      row.gmailBounceMessageId !== null ||
      !row.gmailRfcMessageId ||
      !row.sentAt ||
      normalizeReconciliationMessageId(row.gmailRfcMessageId) === originalMessageId
    ) continue;
    candidates.push({ notice, row });
  }
  return candidates;
}

function verifyGmailSentMessage(
  message: GmailSentMessage | null,
  expectedGmailMessageId: string,
  expectedRfcMessageId: string,
  expectedSender: string,
  expectedRecipient: string,
  expectedSentAt: Date,
): boolean {
  return Boolean(
    message &&
    message.gmailMessageId === expectedGmailMessageId &&
    normalizeReconciliationMessageId(message.rfcMessageId) ===
      normalizeReconciliationMessageId(expectedRfcMessageId) &&
    message.from.length === 1 &&
    message.from[0] === expectedSender &&
    message.to.length === 1 &&
    message.to[0] === expectedRecipient.trim().toLowerCase() &&
    message.sentAt &&
    withinTimeWindow(message.sentAt, expectedSentAt, GMAIL_BOUNCE_RECONCILIATION_WINDOW_MS),
  );
}

async function mapInBatches<T, R>(
  values: T[],
  batchSize: number,
  map: (value: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];
  for (let offset = 0; offset < values.length; offset += batchSize) {
    results.push(...await Promise.all(values.slice(offset, offset + batchSize).map(map)));
  }
  return results;
}

function readAdminSession(req: Request): AdminSession | null {
  if (!process.env["SESSION_SECRET"]) return null;
  const raw = req.signedCookies?.[ADMIN_SESSION_COOKIE];
  if (typeof raw !== "string") return null;
  const [id, version, expiry] = raw.split(".");
  const credentialId = Number(id);
  const sessionVersion = Number(version);
  const expiresAt = Number(expiry);
  if (!Number.isInteger(credentialId) || !Number.isInteger(sessionVersion) ||
      !Number.isFinite(expiresAt) || expiresAt <= Date.now()) return null;
  return { credentialId, sessionVersion, expiresAt };
}

async function hasValidAdminSession(req: Request): Promise<AdminSession | null> {
  const session = readAdminSession(req);
  if (!session) return null;
  const [credential] = await db
    .select({ id: venueAdminCredentialsTable.id, sessionVersion: venueAdminCredentialsTable.sessionVersion })
    .from(venueAdminCredentialsTable)
    .where(eq(venueAdminCredentialsTable.id, session.credentialId))
    .limit(1);
  return credential?.sessionVersion === session.sessionVersion ? session : null;
}

async function requireAdminSession(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (!process.env["SESSION_SECRET"]) {
    res.status(503).json({ message: "Admin sessions are not enabled" });
    return;
  }
  if (!(await hasValidAdminSession(req))) {
    res.status(401).json({ message: "Your admin session has expired. Unlock the dashboard again." });
    return;
  }
  next();
}

function adminSecretsMatch(submitted: string, expected: string): boolean {
  const submittedBuffer = Buffer.from(submitted);
  const expectedBuffer = Buffer.from(expected);
  return submittedBuffer.length === expectedBuffer.length &&
    crypto.timingSafeEqual(submittedBuffer, expectedBuffer);
}

function hasStrongPassword(password: string): boolean {
  return password.length >= 12 &&
    /[a-z]/.test(password) &&
    /[A-Z]/.test(password) &&
    /\d/.test(password);
}

async function hashAdminPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString("base64url");
  const hash = await deriveScryptKey(password, salt, 64);
  return `scrypt$${salt}$${hash.toString("base64url")}`;
}

async function verifyAdminPassword(password: string, encoded: string): Promise<boolean> {
  const [algorithm, salt, encodedHash] = encoded.split("$");
  if (algorithm !== "scrypt" || !salt || !encodedHash) return false;
  const expected = Buffer.from(encodedHash, "base64url");
  const derived = await deriveScryptKey(password, salt, expected.length);
  return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
}

function issueAdminSession(req: Request, res: Response, credential: { id: number; sessionVersion: number }): void {
  const expiresAt = Date.now() + ADMIN_SESSION_MAX_AGE_MS;
  res.cookie(
    ADMIN_SESSION_COOKIE,
    `${credential.id}.${credential.sessionVersion}.${expiresAt}`,
    adminSessionOptions(req),
  );
  res.json({ authenticated: true, expiresAt: new Date(expiresAt).toISOString() });
}

/** Guards cron-only endpoints: X-Cron-Secret header must match CRON_SECRET env. */
function requireCronSecret(req: Request, res: Response, next: NextFunction): void {
  const secret = process.env["CRON_SECRET"];
  if (!secret) {
    res.status(503).json({ message: "Cron endpoints are not enabled" });
    return;
  }
  if (req.header("x-cron-secret") !== secret) {
    res.status(401).json({ message: "Unauthorized" });
    return;
  }
  next();
}

// ---------------------------------------------------------------------------
// Lockout policy
// ---------------------------------------------------------------------------

/** Number of consecutive wrong passwords before the credential is locked. */
const MAX_FAILED_LOGIN_ATTEMPTS = 5;
/** How long the credential stays locked after reaching the threshold. */
const LOCKOUT_DURATION_MS = 5 * 60 * 1000; // 5 minutes

// ---------------------------------------------------------------------------
// Rate limiters
// ---------------------------------------------------------------------------

const venueOwnerWriteLimit = createUserRateLimiter({
  windowMs: 60_000,
  max: 20,
  name: "venue-owner-write",
});
const venueOwnerMediaUploadLimit = createUserRateLimiter({
  windowMs: 60_000,
  max: 10,
  name: "venue-owner-media-upload",
});

const venueOwnerReadLimit = createUserRateLimiter({
  windowMs: 60_000,
  max: 60,
  name: "venue-owner-read",
});

const venueOwnerPlaceSearchLimit = createUserRateLimiter({
  windowMs: 60_000,
  max: 20,
  name: "venue-owner-place-search",
});
const venueAdminOpenStreetMapSearchLimit = createIpRateLimiter({
  windowMs: 15 * 60_000,
  max: 12,
  name: "venue-admin-openstreetmap-search",
});
const venueAdminAuthLimit = createIpRateLimiter({
  windowMs: 15 * 60_000,
  max: 10,
  name: "venue-admin-auth",
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function serializeApplicationProfile(
  profile: typeof venueOwnerProfilesTable.$inferSelect,
) {
  return {
    ...profile,
    status: profile.applicationStatus,
    statusLabel: APPLICATION_STATUS_LABELS[profile.applicationStatus],
  };
}

/** The only venue profile fields intentionally visible on public venue pages. */
/**
 * Converts a stored URL to an absolute URL.
 *
 * Images uploaded via the venue manager are stored as root-relative API paths
 * (e.g. `/api/storage/objects/uploads/<uuid>`). That works fine in the web
 * manager (same origin) but React Native's Image component requires a fully
 * qualified `https://` URL. This helper resolves relative paths against the
 * request origin so mobile clients always get a loadable URL.
 */
function resolveStorageUrl(baseUrl: string, url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith("/")) return `${baseUrl}${url}`;
  return url;
}

function serializePublicVenueProfile(profile: typeof venueOwnerProfilesTable.$inferSelect, baseUrl: string) {
  return {
    id: profile.id,
    placeId: profile.placeId,
    placeName: profile.placeName,
    businessName: profile.businessName,
    venueType: profile.venueType,
    tagline: profile.tagline,
    description: profile.description,
    coverPhotoUrl: resolveStorageUrl(baseUrl, profile.coverPhotoUrl),
    logoUrl: resolveStorageUrl(baseUrl, profile.logoUrl),
    lat: profile.lat,
    lng: profile.lng,
    isApproved: profile.isApproved,
    checkInMode: profile.checkInMode,
    isVerified: profile.isVerified,
    phone: profile.phone,
    websiteUrl: profile.websiteUrl,
    publicEmail: profile.publicEmail,
    openingHours: profile.openingHours,
  };
}

function serializePublicVenueEvent(event: typeof venueEventsTable.$inferSelect, baseUrl: string) {
  const {
    ownerUid: _ownerUid,
    welcomeNote: _welcomeNote,
    welcomeNoteStyle: _welcomeNoteStyle,
    inviteeUids: _inviteeUids,
    inviteTokenHash: _inviteTokenHash,
    inviteTokenEncrypted: _inviteTokenEncrypted,
    invitePasscodeSalt: _invitePasscodeSalt,
    invitePasscodeHash: _invitePasscodeHash,
    checkinTokenHash: _checkinTokenHash,
    checkinTokenEncrypted: _checkinTokenEncrypted,
    isHidden: _isHidden,
    ...publicEvent
  } = event;
  return {
    ...publicEvent,
    inviteLinkEnabled: Boolean(event.inviteTokenHash),
    invitePasscodeRequired: Boolean(event.invitePasscodeHash),
    imageUrl: resolveStorageUrl(baseUrl, publicEvent.imageUrl),
    galleryPhotos: (publicEvent.galleryPhotos ?? [])
      .map((photo) => resolveStorageUrl(baseUrl, photo))
      .filter((photo): photo is string => Boolean(photo)),
  };
}

function serializePublicVenueReward(reward: typeof venueRewardsTable.$inferSelect) {
  const { ownerUid: _ownerUid, winnerUid: _winnerUid, ...publicReward } = reward;
  return publicReward;
}

function serializePublicVenueAnnouncement(announcement: typeof venueAnnouncementsTable.$inferSelect, baseUrl: string) {
  const { ownerUid: _ownerUid, ...publicAnnouncement } = announcement;
  return { ...publicAnnouncement, imageUrl: resolveStorageUrl(baseUrl, publicAnnouncement.imageUrl) };
}

type HistoryEventType = typeof venueApplicationHistoryTable.$inferInsert["eventType"];

/** Minimal surface shared by `db` and a Drizzle transaction handle. */
type DbExecutor = Pick<typeof db, "insert">;

async function requireVenueAccess(
  req: Request,
  res: Response,
  allowedRoles: readonly VenueAccessRole[],
  message = "An active venue membership is required",
): Promise<VenueAccess | null> {
  const selectedBusinessId = parseSelectedVenueBusinessId(
    req.header("x-met-venue-business-id"),
  );
  if (selectedBusinessId === null) {
    res.status(400).json({ message: "Invalid selected venue" });
    return null;
  }
  const access = await loadVenueAccess(req.uid!, allowedRoles, selectedBusinessId);
  if (!access) {
    res.status(403).json({ message });
    return null;
  }
  return access;
}

/**
 * Returns true if the owner has already consumed a registration token and
 * created their Venue Manager account (i.e. there is an active owner
 * membership backed by a manager credential, not just the legacy uid entry).
 */
async function checkHasClaimedVenueManager(profileId: number): Promise<boolean> {
  const [business] = await db
    .select({ id: venueBusinessesTable.id })
    .from(venueBusinessesTable)
    .where(eq(venueBusinessesTable.venueOwnerProfileId, profileId))
    .limit(1);
  if (!business) return false;
  const [membership] = await db
    .select({ managerId: venueMembershipsTable.managerId })
    .from(venueMembershipsTable)
    .where(
      and(
        eq(venueMembershipsTable.businessId, business.id),
        eq(venueMembershipsTable.role, "owner"),
        eq(venueMembershipsTable.status, "active"),
        isNotNull(venueMembershipsTable.managerId),
      ),
    )
    .limit(1);
  return membership !== undefined;
}

async function appendApplicationHistory(
  input: {
    venueOwnerProfileId: number;
    eventType: HistoryEventType;
    fromStatus?: VenueApplicationStatus | null;
    toStatus?: VenueApplicationStatus | null;
    actorRole: "applicant" | "admin" | "system";
    actorUid?: string | null;
    applicantMessage?: string | null;
    internalNote?: string | null;
    metadata?: Record<string, unknown> | null;
  },
  executor: DbExecutor = db,
): Promise<void> {
  await executor.insert(venueApplicationHistoryTable).values({
    ...input,
    fromStatus: input.fromStatus ?? null,
    toStatus: input.toStatus ?? null,
    actorUid: input.actorUid ?? null,
    applicantMessage: input.applicantMessage ?? null,
    internalNote: input.internalNote ?? null,
    metadata: input.metadata ?? null,
  });
}

type VenueOutreachLogKind =
  | "new_venue_outreach"
  | "contact_request"
  | "registration_invite"
  | "manager_announcement";
type VenueOutreachDeliveryStatus =
  | "sending"
  | "sent"
  | "delivery_uncertain"
  | "failed"
  | "bounced";
const STALE_OUTREACH_SEND_MS = 5 * 60_000;
const OUTREACH_BOUNCE_ELIGIBLE_STATUSES = ["sent", "delivery_uncertain", "sending"] as const;

async function createVenueOutreachLog(input: {
  venueOwnerProfileId?: number | null;
  applicationInviteTokenId?: number | null;
  registrationTokenId?: number | null;
  placeId?: string | null;
  businessName: string;
  recipientEmail: string;
  template: string;
  kind: VenueOutreachLogKind;
  actorUid?: string | null;
}): Promise<number> {
  const [entry] = await db
    .insert(venueOutreachEmailLogsTable)
    .values({
      ...input,
      deliveryStatus: "sending",
      actorUid: input.actorUid ?? null,
    })
    .returning({ id: venueOutreachEmailLogsTable.id });
  if (!entry) throw new Error("Unable to create venue email audit record.");
  return entry.id;
}

async function clearRepeatedBounceHistory(input: {
  logId: number;
  gmailMessageId: string;
  recipientEmail: string;
  originalMessageId?: string | null;
}): Promise<string[] | null> {
  const normalizedRecipient = input.recipientEmail.trim().toLowerCase();
  const normalizedOriginalMessageId = input.originalMessageId
    ?.trim()
    .replace(/^<|>$/g, "")
    .trim()
    .toLowerCase();
  const originalMessageIdCondition = normalizedOriginalMessageId
    ? or(
        isNull(venueOutreachEmailLogsTable.gmailRfcMessageId),
        eq(
          sql`lower(trim(both '<>' from trim(${venueOutreachEmailLogsTable.gmailRfcMessageId})))`,
          normalizedOriginalMessageId,
        ),
      )
    : undefined;

  return db.transaction(async (tx) => {
    const [currentLog] = await tx
      .select({
        id: venueOutreachEmailLogsTable.id,
        retryOfLogId: venueOutreachEmailLogsTable.retryOfLogId,
        businessName: venueOutreachEmailLogsTable.businessName,
      })
      .from(venueOutreachEmailLogsTable)
      .where(and(
        eq(venueOutreachEmailLogsTable.id, input.logId),
        sql`lower(trim(${venueOutreachEmailLogsTable.recipientEmail})) = ${normalizedRecipient}`,
        inArray(venueOutreachEmailLogsTable.deliveryStatus, [...OUTREACH_BOUNCE_ELIGIBLE_STATUSES]),
        isNull(venueOutreachEmailLogsTable.gmailBounceMessageId),
        ...(originalMessageIdCondition ? [originalMessageIdCondition] : []),
      ))
      .for("update")
      .limit(1);
    if (!currentLog || currentLog.retryOfLogId === null) return null;

    const [retryRoot] = await tx
      .select({
        id: venueOutreachEmailLogsTable.id,
        recipientEmail: venueOutreachEmailLogsTable.recipientEmail,
        businessName: venueOutreachEmailLogsTable.businessName,
        deliveryStatus: venueOutreachEmailLogsTable.deliveryStatus,
      })
      .from(venueOutreachEmailLogsTable)
      .where(eq(venueOutreachEmailLogsTable.id, currentLog.retryOfLogId))
      .for("update")
      .limit(1);
    if (
      !retryRoot ||
      retryRoot.deliveryStatus !== "bounced" ||
      retryRoot.recipientEmail.trim().toLowerCase() !== normalizedRecipient ||
      retryRoot.businessName.trim().toLowerCase() !== currentLog.businessName.trim().toLowerCase()
    ) return null;

    const previousBounces = await tx
      .select({
        id: venueOutreachEmailLogsTable.id,
        gmailBounceMessageId: venueOutreachEmailLogsTable.gmailBounceMessageId,
      })
      .from(venueOutreachEmailLogsTable)
      .where(and(
        eq(venueOutreachEmailLogsTable.deliveryStatus, "bounced"),
        or(
          eq(venueOutreachEmailLogsTable.id, retryRoot.id),
          eq(venueOutreachEmailLogsTable.retryOfLogId, retryRoot.id),
        ),
      ))
      .for("update");
    if (previousBounces.length === 0) return null;

    const messageIds = [...new Set([
      input.gmailMessageId,
      ...previousBounces
        .map((row) => row.gmailBounceMessageId)
        .filter((id): id is string => Boolean(id)),
    ])];
    await tx
      .insert(venueOutreachClearedBounceMessagesTable)
      .values(messageIds.map((gmailMessageId) => ({ gmailMessageId })))
      .onConflictDoNothing();
    await tx
      .delete(venueOutreachEmailLogsTable)
      .where(inArray(venueOutreachEmailLogsTable.id, [
        currentLog.id,
        ...previousBounces.map((row) => row.id),
      ]));
    return messageIds;
  });
}

async function getSuppressedVenueOutreachEmails(): Promise<string[]> {
  const rows = await db
    .select({ email: venueOutreachEmailSuppressionsTable.email })
    .from(venueOutreachEmailSuppressionsTable)
    .orderBy(venueOutreachEmailSuppressionsTable.email);
  return rows.map((row) => row.email);
}

async function isVenueOutreachEmailSuppressed(email: string): Promise<boolean> {
  const [row] = await db
    .select({ email: venueOutreachEmailSuppressionsTable.email })
    .from(venueOutreachEmailSuppressionsTable)
    .where(eq(venueOutreachEmailSuppressionsTable.email, email.trim().toLowerCase()))
    .limit(1);
  return row !== undefined;
}

async function finishVenueOutreachLog(
  id: number,
  deliveryStatus: Exclude<VenueOutreachDeliveryStatus, "sending">,
  gmailRfcMessageId?: string | null,
  gmailThreadId?: string | null,
): Promise<void> {
  await db
    .update(venueOutreachEmailLogsTable)
    .set({
      deliveryStatus,
      ...(deliveryStatus === "sent" ? { sentAt: new Date() } : {}),
      ...(deliveryStatus === "sent" && gmailRfcMessageId
        ? { gmailRfcMessageId }
        : {}),
      ...(deliveryStatus === "sent" && gmailThreadId ? { gmailThreadId } : {}),
    })
    .where(eq(venueOutreachEmailLogsTable.id, id));
}

type VenueManagerUpdateVenue = {
  venueOwnerProfileId: number;
  placeName: string;
  placeId: string;
  qrToken: string | null;
};

type VenueManagerUpdateRecipient = {
  email: string;
  venues: VenueManagerUpdateVenue[];
};

type VenueManagerUpdateProspect = {
  email: string;
  businessName: string;
};

type VenueManagerUpdateAudience = {
  registeredManagers: VenueManagerUpdateRecipient[];
  contactedProspects: VenueManagerUpdateProspect[];
};

function isRealManagerUid(uid: string): boolean {
  return !uid.startsWith("admin:") &&
    !uid.startsWith("admin-managed:") &&
    !uid.startsWith("web:");
}

async function getVenueManagerUpdateRecipients(options?: {
  excludeRecentlyContacted?: boolean;
}): Promise<VenueManagerUpdateAudience> {
  const memberships = await db
    .select({
      uid: venueMembershipsTable.uid,
      managerId: venueMembershipsTable.managerId,
      managerEmail: venueManagersTable.email,
      venueOwnerProfileId: venueOwnerProfilesTable.id,
      placeName: venueOwnerProfilesTable.placeName,
      placeId: venueBusinessesTable.placeId,
      qrToken: venueOwnerProfilesTable.qrToken,
    })
    .from(venueMembershipsTable)
    .innerJoin(
      venueBusinessesTable,
      eq(venueMembershipsTable.businessId, venueBusinessesTable.id),
    )
    .innerJoin(
      venueOwnerProfilesTable,
      eq(venueBusinessesTable.venueOwnerProfileId, venueOwnerProfilesTable.id),
    )
    .leftJoin(
      venueManagersTable,
      eq(venueMembershipsTable.managerId, venueManagersTable.id),
    )
    .where(and(
      eq(venueMembershipsTable.status, "active"),
      inArray(venueMembershipsTable.role, ["owner", "manager"]),
      eq(venueBusinessesTable.isActive, true),
      eq(venueOwnerProfilesTable.isApproved, true),
      eq(venueOwnerProfilesTable.applicationStatus, ACTIVE_VENUE_APPLICATION_STATUS),
    ));

  // Include legacy owners whose active profile still authorizes access without
  // a backfilled membership row. A stale or revoked membership must prevent
  // this legacy fallback from adding the former owner back to the audience.
  const activeProfiles = await db
    .select({
      ownerUid: venueOwnerProfilesTable.ownerUid,
      venueOwnerProfileId: venueOwnerProfilesTable.id,
      placeName: venueOwnerProfilesTable.placeName,
      placeId: venueOwnerProfilesTable.placeId,
      qrToken: venueOwnerProfilesTable.qrToken,
    })
    .from(venueOwnerProfilesTable)
    .where(and(
      eq(venueOwnerProfilesTable.isApproved, true),
      eq(venueOwnerProfilesTable.applicationStatus, ACTIVE_VENUE_APPLICATION_STATUS),
    ));

  const legacyOwnerUids = [...new Set(
    activeProfiles
      .map((profile) => profile.ownerUid)
      .filter((uid) => isRealManagerUid(uid)),
  )];
  const existingOwnerMemberships = legacyOwnerUids.length > 0
    ? await db
        .select({ uid: venueMembershipsTable.uid })
        .from(venueMembershipsTable)
        .where(inArray(venueMembershipsTable.uid, legacyOwnerUids))
    : [];
  const ownerUidsWithMembership = new Set(
    existingOwnerMemberships.map((membership) => membership.uid).filter((uid): uid is string => uid !== null),
  );

  const recipientByEmail = new Map<string, VenueManagerUpdateRecipient>();
  const managerContextByUid = new Map<string, Map<number, VenueManagerUpdateVenue>>();
  const addVenueToUid = (uid: string, venue: VenueManagerUpdateVenue) => {
    const venues = managerContextByUid.get(uid) ?? new Map<number, VenueManagerUpdateVenue>();
    venues.set(venue.venueOwnerProfileId, venue);
    managerContextByUid.set(uid, venues);
  };
  const addRecipient = (
    rawEmail: string | null | undefined,
    venue: VenueManagerUpdateVenue,
  ) => {
    if (!rawEmail) return;
    const parsedEmail = z.string().trim().email().max(255).safeParse(rawEmail);
    if (!parsedEmail.success) return;
    const email = parsedEmail.data.toLowerCase();
    const recipient = recipientByEmail.get(email) ?? { email, venues: [] };
    if (!recipient.venues.some((existing) => existing.venueOwnerProfileId === venue.venueOwnerProfileId)) {
      recipient.venues.push(venue);
    }
    recipientByEmail.set(email, recipient);
  };

  for (const membership of memberships) {
    const venue: VenueManagerUpdateVenue = {
      venueOwnerProfileId: membership.venueOwnerProfileId,
      placeName: membership.placeName,
      placeId: membership.placeId,
      qrToken: membership.qrToken,
    };
    if (membership.managerId !== null) addRecipient(membership.managerEmail, venue);
    if (membership.uid && isRealManagerUid(membership.uid)) {
      addVenueToUid(membership.uid, venue);
    }
  }

  for (const profile of activeProfiles) {
    const uid = profile.ownerUid;
    if (
      isRealManagerUid(uid) &&
      !ownerUidsWithMembership.has(uid)
    ) {
      addVenueToUid(uid, {
        venueOwnerProfileId: profile.venueOwnerProfileId,
        placeName: profile.placeName,
        placeId: profile.placeId,
        qrToken: profile.qrToken,
      });
    }
  }

  const managerUids = [...managerContextByUid.keys()];
  if (managerUids.length > 0) {
    const auth = adminAuth();
    for (let offset = 0; offset < managerUids.length; offset += 100) {
      const chunk = managerUids.slice(offset, offset + 100);
      const result = await auth.getUsers(chunk.map((uid) => ({ uid })));
      for (const user of result.users) {
        if (!user.email || user.disabled) continue;
        const venues = managerContextByUid.get(user.uid);
        if (venues) {
          for (const venue of venues.values()) addRecipient(user.email, venue);
        }
      }
    }
  }

  const registeredEmails = new Set(recipientByEmail.keys());
  const contactedLogs = await db
    .select({
      recipientEmail: venueOutreachEmailLogsTable.recipientEmail,
      businessName: venueOutreachEmailLogsTable.businessName,
    })
    .from(venueOutreachEmailLogsTable)
    .where(and(
      inArray(venueOutreachEmailLogsTable.kind, [
        "new_venue_outreach",
        "contact_request",
        "registration_invite",
      ]),
      eq(venueOutreachEmailLogsTable.deliveryStatus, "sent"),
    ))
    .orderBy(desc(venueOutreachEmailLogsTable.createdAt));
  const prospectByEmail = new Map<string, VenueManagerUpdateProspect>();
  for (const log of contactedLogs) {
    const parsedEmail = z.string().trim().email().max(255).safeParse(log.recipientEmail);
    if (!parsedEmail.success) continue;
    const email = parsedEmail.data.toLowerCase();
    if (registeredEmails.has(email) || prospectByEmail.has(email)) continue;
    prospectByEmail.set(email, { email, businessName: log.businessName });
  }

  const recentlyContacted = await db
    .select({ recipientEmail: venueOutreachEmailLogsTable.recipientEmail })
    .from(venueOutreachEmailLogsTable)
    .where(and(
      eq(venueOutreachEmailLogsTable.kind, "manager_announcement"),
      inArray(venueOutreachEmailLogsTable.template, ["latest_updates", "latest_updates_prospect"]),
      inArray(venueOutreachEmailLogsTable.deliveryStatus, ["sent", "sending", "delivery_uncertain"]),
      gte(venueOutreachEmailLogsTable.createdAt, new Date(Date.now() - 24 * 60 * 60 * 1000)),
    ));
  const recentEmails = new Set(
    recentlyContacted.map((row) => row.recipientEmail.trim().toLowerCase()),
  );

  const shouldExcludeRecent = options?.excludeRecentlyContacted !== false;
  const registeredManagers = [...recipientByEmail.values()]
    .filter((recipient) => !shouldExcludeRecent || !recentEmails.has(recipient.email))
    .map((recipient) => ({
      ...recipient,
      venues: recipient.venues.sort((left, right) => left.placeName.localeCompare(right.placeName)),
    }))
    .sort((left, right) => left.email.localeCompare(right.email));
  const contactedProspects = [...prospectByEmail.values()]
    .filter((recipient) => !shouldExcludeRecent || !recentEmails.has(recipient.email))
    .sort((left, right) => left.email.localeCompare(right.email));

  const suppressedEmails = new Set(await getSuppressedVenueOutreachEmails());
  return {
    registeredManagers: registeredManagers.filter((recipient) => !suppressedEmails.has(recipient.email)),
    contactedProspects: contactedProspects.filter((prospect) => !suppressedEmails.has(prospect.email)),
  };
}

async function buildVenueManagerUpdatePosterAttachment(
  recipient: VenueManagerUpdateRecipient,
): Promise<{ filename: string; content: Buffer; contentType: string }> {
  const qrVenues = [];
  for (const venue of recipient.venues) {
    let qrToken = venue.qrToken;
    if (!qrToken) {
      const candidate = crypto.randomUUID();
      const [updated] = await db
        .update(venueOwnerProfilesTable)
        .set({ qrToken: candidate, updatedAt: new Date() })
        .where(and(
          eq(venueOwnerProfilesTable.id, venue.venueOwnerProfileId),
          isNull(venueOwnerProfilesTable.qrToken),
        ))
        .returning({ qrToken: venueOwnerProfilesTable.qrToken });
      if (updated?.qrToken) {
        qrToken = updated.qrToken;
      } else {
        const [current] = await db
          .select({ qrToken: venueOwnerProfilesTable.qrToken })
          .from(venueOwnerProfilesTable)
          .where(eq(venueOwnerProfilesTable.id, venue.venueOwnerProfileId))
          .limit(1);
        qrToken = current?.qrToken ?? null;
      }
    }
    if (!qrToken) {
      throw new Error(`Could not prepare a check-in QR token for venue profile ${venue.venueOwnerProfileId}.`);
    }
    const baseUrl = (process.env["APP_BASE_URL"] ?? "https://metapp.replit.app").replace(/\/$/, "");
    qrVenues.push({
      placeName: venue.placeName,
      qrUrl: `${baseUrl}/v/${venue.placeId}?t=${encodeURIComponent(qrToken)}`,
    });
  }

  return {
    filename: "met-check-in-qr-posters.pdf",
    content: await createVenueManagerUpdatePosterPack(qrVenues),
    contentType: "application/pdf",
  };
}

function adminActorUid(req: Request): string | null {
  const session = readAdminSession(req);
  return session ? `admin:${session.credentialId}` : null;
}

async function ensureBusinessForApprovedProfile(
  profile: typeof venueOwnerProfilesTable.$inferSelect,
): Promise<void> {
  if (!profile.isApproved || profile.applicationStatus !== ACTIVE_VENUE_APPLICATION_STATUS) return;
  const membershipUid = profile.applicationApplicantUid ?? profile.ownerUid;
  await db.transaction(async (tx) => {
    const [createdBusiness] = await tx
      .insert(venueBusinessesTable)
      .values({
        venueOwnerProfileId: profile.id,
        placeId: profile.placeId,
        legalName: profile.businessName,
        createdByUid: profile.ownerUid,
      })
      .onConflictDoNothing()
      .returning();
    const [business] = createdBusiness
      ? [createdBusiness]
      : await tx
          .select()
          .from(venueBusinessesTable)
          .where(eq(venueBusinessesTable.venueOwnerProfileId, profile.id))
          .limit(1);
    if (!business) throw new Error("Unable to create venue business");

    const [membership] = await tx
      .insert(venueMembershipsTable)
      .values({
        businessId: business.id,
        uid: membershipUid,
        role: "owner",
        status: "active",
        acceptedAt: profile.approvedAt ?? new Date(),
      })
      .onConflictDoNothing()
      .returning();
    if (membership) {
      await tx.insert(venueMembershipAuditTable).values({
        businessId: business.id,
        membershipId: membership.id,
        eventType: "backfilled",
        subjectUid: membershipUid,
        toRole: "owner",
        toStatus: "active",
        metadata: JSON.stringify({ source: "venue_application_approval" }),
      });
    }
  });
}

async function placeIsClaimedByAnotherOwner(placeId: string, ownerUid: string): Promise<boolean> {
  const conflict = await db
    .select({ id: venueOwnerProfilesTable.id })
    .from(venueOwnerProfilesTable)
    .where(
      and(
        eq(venueOwnerProfilesTable.placeId, placeId),
        ne(venueOwnerProfilesTable.ownerUid, ownerUid),
        ne(venueOwnerProfilesTable.applicationStatus, "withdrawn"),
        ne(venueOwnerProfilesTable.applicationStatus, "expired"),
      ),
    )
    .limit(1);
  return conflict.length > 0;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "23505"
  );
}

async function getApplicationHistoryForApplicant(profileId: number) {
  return db
    .select({
      id: venueApplicationHistoryTable.id,
      eventType: venueApplicationHistoryTable.eventType,
      fromStatus: venueApplicationHistoryTable.fromStatus,
      toStatus: venueApplicationHistoryTable.toStatus,
      applicantMessage: venueApplicationHistoryTable.applicantMessage,
      createdAt: venueApplicationHistoryTable.createdAt,
    })
    .from(venueApplicationHistoryTable)
    .where(eq(venueApplicationHistoryTable.venueOwnerProfileId, profileId))
    .orderBy(venueApplicationHistoryTable.createdAt);
}

/** Recalculate and update the denormalized rsvpCount on a venue event. */
async function syncRsvpCount(eventId: number): Promise<void> {
  const result = await db
    .select({ cnt: count() })
    .from(venueEventRsvpsTable)
    .where(
      and(
        eq(venueEventRsvpsTable.eventId, eventId),
        ne(venueEventRsvpsTable.status, "not_going"),
      ),
    );
  const cnt = result[0]?.cnt ?? 0;
  await db
    .update(venueEventsTable)
    .set({ rsvpCount: Number(cnt), updatedAt: new Date() })
    .where(eq(venueEventsTable.id, eventId));
}

// ---------------------------------------------------------------------------
// Phase 1 — Registration & Profile
// ---------------------------------------------------------------------------

interface VenueSearchPlace {
  placeId: string;
  placeName: string;
  address: string | null;
  category: string | null;
  venueType: (typeof venueCategories)[number];
  googleMapsUri: string | null;
  lat: number;
  lng: number;
}

async function searchGoogleVenues(
  query: string,
  latitude?: number,
  longitude?: number,
): Promise<VenueSearchPlace[]> {
  const apiKey = process.env["GOOGLE_API_KEY"];
  if (!apiKey) throw new Error("Google Places search is not configured");

  const body: Record<string, unknown> = { textQuery: query, maxResultCount: 8 };
  if (latitude != null && longitude != null) {
    body.locationBias = {
      circle: { center: { latitude, longitude }, radius: 30_000 },
    };
  }
  const response = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.primaryType,places.primaryTypeDisplayName,places.googleMapsUri,places.location",
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    logger.warn({ status: response.status }, "Venue Google Places search failed");
    throw new Error("Google Places search is temporarily unavailable");
  }
  const payload = (await response.json()) as {
    places?: Array<{
      id?: string;
      displayName?: { text?: string };
      formattedAddress?: string;
      primaryTypeDisplayName?: { text?: string };
      primaryType?: string;
      googleMapsUri?: string;
      location?: { latitude?: number; longitude?: number };
    }>;
  };
  return (payload.places ?? [])
    .filter((place) => place.id && place.displayName?.text && place.location?.latitude != null && place.location?.longitude != null)
    .map((place) => ({
      placeId: place.id!,
      placeName: place.displayName!.text!,
      address: place.formattedAddress ?? null,
      category: place.primaryTypeDisplayName?.text ?? null,
      venueType: normalizeGoogleVenueType(place.primaryType),
      googleMapsUri: place.googleMapsUri ?? null,
      lat: place.location!.latitude!,
      lng: place.location!.longitude!,
    }));
}

/**
 * GET /venue-owner/places-public/search
 * Unauthenticated venue search used by the web application form.
 * Stricter IP rate limit than the authenticated endpoint.
 */
const publicPlaceSearchLimit = createIpRateLimiter({ windowMs: 15 * 60_000, max: 20, name: "venue-public-places" });
const webApplyLimit = createIpRateLimiter({ windowMs: 60 * 60_000, max: 5, name: "venue-web-apply" });
const webApplyStatusLimit = createIpRateLimiter({ windowMs: 15 * 60_000, max: 20, name: "venue-web-apply-status" });

router.get(
  "/venue-owner/places-public/search",
  publicPlaceSearchLimit,
  async (req: Request, res: Response): Promise<void> => {
    const query = typeof req.query["query"] === "string" ? req.query["query"].trim() : "";
    if (query.length < 2) {
      res.status(400).json({ message: "Enter at least two characters to search" });
      return;
    }
    try {
      const places = await searchGoogleVenues(query, undefined, undefined);
      res.json({ places });
    } catch (error) {
      res.status(503).json({ message: (error as Error).message });
    }
  },
);

/**
 * POST /venue-owner/apply
 * Unauthenticated venue owner application from the web portal.
 * Generates a synthetic ownerUid (web:{uuid}) so the row fits the schema
 * without needing a Firebase account.
 */
const webApplicationSchema = z.object({
  contactEmail: z.string().trim().email().max(255),
  contactName: z.string().trim().min(1).max(255),
  placeId: z.string().trim().min(1).max(255),
  placeName: z.string().trim().min(1).max(255),
  businessName: z.string().trim().min(1).max(255),
  lat: z.coerce.number().finite().gte(-90).lte(90),
  lng: z.coerce.number().finite().gte(-180).lte(180),
  tagline: z.string().trim().max(160).optional().nullable(),
  description: z.string().trim().max(1000).optional().nullable(),
  verificationDocUrl: z.string().trim().url().max(2000),
  registrationNotes: z.string().trim().max(500).optional().nullable(),
  applicationInviteToken: z.string().trim().min(1).max(256).optional(),
});

function hashVenueApplicationInviteToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("base64url");
}

router.post(
  "/venue-owner/application-invites/validate",
  webApplyLimit,
  async (req: Request, res: Response): Promise<void> => {
    const parsed = z.object({ token: z.string().trim().min(1).max(256) }).safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ message: "A valid application invitation is required." });
      return;
    }
    const tokenHash = hashVenueApplicationInviteToken(parsed.data.token);
    const [invitation] = await db
      .select({
        invitedEmail: venueApplicationInviteTokensTable.invitedEmail,
        businessName: venueApplicationInviteTokensTable.businessName,
        expiresAt: venueApplicationInviteTokensTable.expiresAt,
      })
      .from(venueApplicationInviteTokensTable)
      .where(and(
        eq(venueApplicationInviteTokensTable.tokenHash, tokenHash),
        isNull(venueApplicationInviteTokensTable.consumedAt),
        gt(venueApplicationInviteTokensTable.expiresAt, new Date()),
      ))
      .limit(1);
    if (!invitation) {
      res.status(404).json({ message: "This invitation link is invalid, expired, or already used. Ask Met for a new link." });
      return;
    }
    res.json({
      invitedEmail: invitation.invitedEmail,
      businessName: invitation.businessName,
      expiresAt: invitation.expiresAt.toISOString(),
    });
  },
);

router.post(
  "/venue-owner/apply",
  webApplyLimit,
  async (req: Request, res: Response): Promise<void> => {
    const parsed = webApplicationSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ message: "Invalid input", errors: parsed.error.issues });
      return;
    }
    const data = parsed.data;
    const contactEmail = data.contactEmail.toLowerCase();
    const ownerUid = `web:${crypto.randomUUID()}`;
    const tokenHash = data.applicationInviteToken
      ? hashVenueApplicationInviteToken(data.applicationInviteToken)
      : null;
    if (tokenHash) {
      const [invitation] = await db
        .select({
          invitedEmail: venueApplicationInviteTokensTable.invitedEmail,
        })
        .from(venueApplicationInviteTokensTable)
        .where(and(
          eq(venueApplicationInviteTokensTable.tokenHash, tokenHash),
          isNull(venueApplicationInviteTokensTable.consumedAt),
          gt(venueApplicationInviteTokensTable.expiresAt, new Date()),
        ))
        .limit(1);
      if (!invitation) {
        res.status(409).json({ message: "This invitation link is invalid, expired, or already used. Ask Met for a new link." });
        return;
      }
      if (invitation.invitedEmail !== contactEmail) {
        res.status(403).json({ message: "Use the email address this application invitation was sent to." });
        return;
      }
    }
    // Check for a duplicate web submission first — same email + same venue with a pending
    // application. This must run before placeIsClaimedByAnotherOwner because that check
    // uses ownerUid (which is a fresh uuid each request) and would always fire for any
    // existing pending row, masking the more actionable duplicate-email message.
    const PENDING_WEB_STATUSES = ["submitted", "under_review", "resubmitted", "changes_requested"] as const;
    const [duplicateApplication] = await db
      .select({ id: venueOwnerProfilesTable.id })
      .from(venueOwnerProfilesTable)
      .where(
        and(
          sql`lower(btrim(${venueOwnerProfilesTable.contactEmail})) = ${contactEmail}`,
          eq(venueOwnerProfilesTable.placeId, data.placeId),
          inArray(venueOwnerProfilesTable.applicationStatus, [...PENDING_WEB_STATUSES]),
        ),
      )
      .limit(1);
    if (duplicateApplication) {
      res.status(409).json({ message: "You already have a pending application for this venue." });
      return;
    }
    if (await placeIsClaimedByAnotherOwner(data.placeId, ownerUid)) {
      res.status(409).json({ message: "This venue already has a pending or active application." });
      return;
    }
    try {
      const now = new Date();
      const createValues = {
        ownerUid,
        placeId: data.placeId,
        placeName: data.placeName,
        businessName: data.businessName,
        lat: String(data.lat),
        lng: String(data.lng),
        tagline: data.tagline ?? null,
        description: data.description ?? null,
        verificationDocUrl: data.verificationDocUrl,
        registrationNotes: data.registrationNotes ?? null,
        contactEmail,
        contactName: data.contactName,
        applicationSource: "web" as const,
        applicationStatus: "submitted" as const,
        submittedAt: now,
        isApproved: false,
        isVerified: false,
      };
      let applicationId: number;
      if (tokenHash) {
        applicationId = await db.transaction(async (tx) => {
          const [lockedInvitation] = await tx
            .select({ id: venueApplicationInviteTokensTable.id })
            .from(venueApplicationInviteTokensTable)
            .where(and(
              eq(venueApplicationInviteTokensTable.tokenHash, tokenHash),
              isNull(venueApplicationInviteTokensTable.consumedAt),
              gt(venueApplicationInviteTokensTable.expiresAt, new Date()),
            ))
            .for("update")
            .limit(1);
          if (!lockedInvitation) throw new Error("application_invite_invalid");

          const [profile] = await tx
            .insert(venueOwnerProfilesTable)
            .values(createValues)
            .returning();
          if (!profile) throw new Error("application_insert_failed");
          await appendApplicationHistory({
            venueOwnerProfileId: profile.id,
            eventType: "submitted",
            toStatus: "submitted",
            actorRole: "applicant",
            actorUid: ownerUid,
            applicantMessage: "Web application submitted for review.",
          }, tx);
          const [consumed] = await tx
            .update(venueApplicationInviteTokensTable)
            .set({ consumedAt: now, applicationId: profile.id })
            .where(and(
              eq(venueApplicationInviteTokensTable.id, lockedInvitation.id),
              isNull(venueApplicationInviteTokensTable.consumedAt),
              gt(venueApplicationInviteTokensTable.expiresAt, now),
            ))
            .returning({ id: venueApplicationInviteTokensTable.id });
          if (!consumed) throw new Error("application_invite_invalid");
          return profile.id;
        });
      } else {
        const [profile] = await db
          .insert(venueOwnerProfilesTable)
          .values(createValues)
          .returning();
        if (!profile) throw new Error("application_insert_failed");
        await appendApplicationHistory({
          venueOwnerProfileId: profile.id,
          eventType: "submitted",
          toStatus: "submitted",
          actorRole: "applicant",
          actorUid: ownerUid,
          applicantMessage: "Web application submitted for review.",
        });
        applicationId = profile.id;
      }
      res.status(201).json({ applicationId, status: "submitted" });
    } catch (error) {
      if (error instanceof Error && error.message === "application_invite_invalid") {
        res.status(409).json({ message: "This invitation link is invalid, expired, or already used. Ask Met for a new link." });
        return;
      }
      if (isUniqueViolation(error)) {
        res.status(409).json({ message: "This venue already has a pending or active application." });
        return;
      }
      throw error;
    }
  },
);

/**
 * GET /venue-owner/apply/status?email=...
 * Unauthenticated endpoint — lets web applicants check the status of their
 * most recent application by email address. Only exposes non-sensitive fields.
 */
router.get(
  "/venue-owner/apply/status",
  webApplyStatusLimit,
  async (req: Request, res: Response): Promise<void> => {
    const email = typeof req.query["email"] === "string" ? req.query["email"].trim().toLowerCase() : "";
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ message: "A valid email address is required." });
      return;
    }
    const rows = await db
      .select({
        id: venueOwnerProfilesTable.id,
        placeName: venueOwnerProfilesTable.placeName,
        applicationStatus: venueOwnerProfilesTable.applicationStatus,
        submittedAt: venueOwnerProfilesTable.submittedAt,
        contactEmail: venueOwnerProfilesTable.contactEmail,
      })
      .from(venueOwnerProfilesTable)
      .where(
        and(
          ilike(venueOwnerProfilesTable.contactEmail, email),
          inArray(venueOwnerProfilesTable.applicationStatus, [
            "submitted",
            "under_review",
            "changes_requested",
            "resubmitted",
            "rejected",
            "approved",
          ]),
        ),
      )
      .orderBy(desc(venueOwnerProfilesTable.submittedAt))
      .limit(1);

    if (rows.length === 0) {
      res.status(404).json({ message: "No application found for that email address." });
      return;
    }

    const row = rows[0];
    res.json({
      placeName: row.placeName,
      status: row.applicationStatus,
      statusLabel: APPLICATION_STATUS_LABELS[row.applicationStatus],
      submittedAt: row.submittedAt,
    });
  },
);

router.get(
  "/venue-owner/places/search",
  requireUid,
  venueOwnerPlaceSearchLimit,
  async (req: Request, res: Response): Promise<void> => {
    const query = typeof req.query["query"] === "string" ? req.query["query"].trim() : "";
    const latitude = typeof req.query["lat"] === "string" ? Number(req.query["lat"]) : undefined;
    const longitude = typeof req.query["lng"] === "string" ? Number(req.query["lng"]) : undefined;
    if (query.length < 2) {
      res.status(400).json({ message: "Enter at least two characters to search" });
      return;
    }
    if ((latitude != null && !Number.isFinite(latitude)) || (longitude != null && !Number.isFinite(longitude))) {
      res.status(400).json({ message: "Invalid location bias" });
      return;
    }
    try {
      const places = await searchGoogleVenues(query, latitude, longitude);
      res.json({ places });
    } catch (error) {
      res.status(503).json({ message: (error as Error).message });
    }
  },
);

/**
 * POST /venue-owner/register
 * Body: { placeId, placeName, businessName, lat?, lng?, tagline?, description?,
 *         verificationDocUrl?, registrationNotes? }
 */
router.post(
  "/venue-owner/register",
  requireUid,
  venueOwnerWriteLimit,
  async (req: Request, res: Response) => {
    const uid = req.uid!;
    const parsed = venueApplicationInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: "Invalid input", errors: parsed.error.issues });
      return;
    }
    const data = parsed.data;

    // Check if ownerUid already has a profile
    const existing = await db
      .select({ id: venueOwnerProfilesTable.id })
      .from(venueOwnerProfilesTable)
      .where(eq(venueOwnerProfilesTable.ownerUid, uid))
      .limit(1);
    if (existing.length > 0) {
      res.status(409).json({ message: "You already have a venue owner profile" });
      return;
    }

    if (await placeIsClaimedByAnotherOwner(data.placeId, uid)) {
      res.status(409).json({ message: "This venue is already claimed" });
      return;
    }

    try {
      const now = new Date();
      const [profile] = await db
        .insert(venueOwnerProfilesTable)
        .values({
          ownerUid: uid,
          placeId: data.placeId,
          placeName: data.placeName,
          businessName: data.businessName,
          lat: String(data.lat),
          lng: String(data.lng),
          tagline: data.tagline ?? null,
          description: data.description ?? null,
          verificationDocUrl: data.verificationDocUrl,
          registrationNotes: data.registrationNotes ?? null,
          contactEmail: data.contactEmail ?? null,
          applicationStatus: "submitted",
          submittedAt: now,
          isApproved: false,
          isVerified: false,
        })
        .returning();
      await appendApplicationHistory({
        venueOwnerProfileId: profile.id,
        eventType: "submitted",
        toStatus: "submitted",
        actorRole: "applicant",
        actorUid: uid,
        applicantMessage: "Application submitted for review.",
      });
      res.status(201).json({ profile: serializeApplicationProfile(profile) });
    } catch (error) {
      if (isUniqueViolation(error)) {
        res.status(409).json({ message: "This venue is already claimed" });
        return;
      }
      throw error;
    }
  },
);

/**
 * GET /venue-owner/me
 */
router.get(
  "/venue-owner/me",
  requireUid,
  venueOwnerReadLimit,
  async (req: Request, res: Response) => {
    const uid = req.uid!;
    const [profile] = await db
      .select()
      .from(venueOwnerProfilesTable)
      .where(eq(venueOwnerProfilesTable.ownerUid, uid))
      .limit(1);
    if (!profile) {
      res.status(404).json({ message: "No venue owner profile found" });
      return;
    }
    res.json({ profile: serializeApplicationProfile(profile) });
  },
);

/**
 * GET /venue-owner/me/application
 * The authoritative applicant-safe lifecycle response. Internal reviewer notes
 * are intentionally excluded from the history returned here.
 */
router.get(
  "/venue-owner/me/application",
  requireUid,
  venueOwnerReadLimit,
  async (req: Request, res: Response): Promise<void> => {
    const [profile] = await db
      .select()
      .from(venueOwnerProfilesTable)
      .where(eq(venueOwnerProfilesTable.ownerUid, req.uid!))
      .limit(1);
    if (!profile) {
      res.status(404).json({ message: "No venue application found" });
      return;
    }
    const [history, hasClaimedVenueManager] = await Promise.all([
      getApplicationHistoryForApplicant(profile.id),
      checkHasClaimedVenueManager(profile.id),
    ]);
    res.json({
      application: { ...serializeApplicationProfile(profile), hasClaimedVenueManager },
      history,
    });
  },
);

/**
 * GET /venue-owner/me/branches
 * Lists active businesses the Firebase account can manage and its separately
 * reviewed native branch applications.
 */
router.get(
  "/venue-owner/me/branches",
  requireUid,
  venueOwnerReadLimit,
  async (req: Request, res: Response): Promise<void> => {
    const uid = req.uid!;
    const rows = await db
      .select({
        membership: venueMembershipsTable,
        business: venueBusinessesTable,
        profile: venueOwnerProfilesTable,
      })
      .from(venueMembershipsTable)
      .innerJoin(
        venueBusinessesTable,
        eq(venueMembershipsTable.businessId, venueBusinessesTable.id),
      )
      .innerJoin(
        venueOwnerProfilesTable,
        eq(venueBusinessesTable.venueOwnerProfileId, venueOwnerProfilesTable.id),
      )
      .where(and(
        eq(venueMembershipsTable.uid, uid),
        eq(venueMembershipsTable.status, "active"),
        inArray(venueMembershipsTable.role, ["owner", "manager"]),
        eq(venueBusinessesTable.isActive, true),
        eq(venueOwnerProfilesTable.isApproved, true),
        eq(venueOwnerProfilesTable.applicationStatus, ACTIVE_VENUE_APPLICATION_STATUS),
      ))
      .orderBy(venueOwnerProfilesTable.placeName);

    const branches = rows.map((row) => ({
      businessId: row.business.id,
      role: row.membership.role,
      profile: serializeApplicationProfile(row.profile),
    }));

    // Preserve access for approved legacy owners whose membership backfill
    // has not completed. ID 0 is an explicit legacy selection, never a real ID.
    const [legacyProfile] = await db
      .select()
      .from(venueOwnerProfilesTable)
      .where(and(
        eq(venueOwnerProfilesTable.ownerUid, uid),
        eq(venueOwnerProfilesTable.isApproved, true),
        eq(venueOwnerProfilesTable.applicationStatus, ACTIVE_VENUE_APPLICATION_STATUS),
      ))
      .limit(1);
    if (legacyProfile && !branches.some((branch) => branch.profile.id === legacyProfile.id)) {
      branches.unshift({
        businessId: 0,
        role: "owner" as const,
        profile: serializeApplicationProfile(legacyProfile),
      });
    }

    const applications = await db
      .select()
      .from(venueOwnerProfilesTable)
      .where(and(
        eq(venueOwnerProfilesTable.applicationApplicantUid, uid),
        ne(venueOwnerProfilesTable.applicationStatus, "approved"),
      ))
      .orderBy(desc(venueOwnerProfilesTable.createdAt));

    res.json({
      branches,
      applications: applications.map(serializeApplicationProfile),
    });
  },
);

/**
 * POST /venue-owner/me/branch-applications
 * Creates an application tied to the verified Firebase account while keeping
 * the profile's globally unique ownerUid synthetic.
 */
router.post(
  "/venue-owner/me/branch-applications",
  requireUid,
  venueOwnerWriteLimit,
  async (req: Request, res: Response): Promise<void> => {
    const uid = req.uid!;
    const access = await loadVenueAccess(uid, ["owner", "manager"]);
    if (!access) {
      res.status(403).json({ message: "An active venue membership is required to add another venue." });
      return;
    }

    const parsed = nativeBranchApplicationInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: "Invalid input", errors: parsed.error.issues });
      return;
    }
    const data = parsed.data;
    const ownerUid = `native:${crypto.randomUUID()}`;
    if (await placeIsClaimedByAnotherOwner(data.placeId, ownerUid)) {
      res.status(409).json({ message: "This venue already has a pending or active application." });
      return;
    }

    try {
      const now = new Date();
      const [profile] = await db
        .insert(venueOwnerProfilesTable)
        .values({
          ownerUid,
          applicationApplicantUid: uid,
          placeId: data.placeId,
          placeName: data.placeName,
          businessName: data.businessName,
          lat: String(data.lat),
          lng: String(data.lng),
          tagline: data.tagline ?? null,
          description: data.description ?? null,
          verificationDocUrl: data.verificationDocUrl,
          registrationNotes: data.registrationNotes ?? null,
          applicationSource: "mobile",
          applicationStatus: "submitted",
          submittedAt: now,
          isApproved: false,
          isVerified: false,
        })
        .returning();
      if (!profile) throw new Error("application_insert_failed");
      await appendApplicationHistory({
        venueOwnerProfileId: profile.id,
        eventType: "submitted",
        toStatus: "submitted",
        actorRole: "applicant",
        actorUid: uid,
        applicantMessage: "Additional venue application submitted from Met.",
      });
      res.status(201).json({ applicationId: profile.id, status: "submitted" });
    } catch (error) {
      if (isUniqueViolation(error)) {
        res.status(409).json({ message: "This venue already has a pending or active application." });
        return;
      }
      throw error;
    }
  },
);

/**
 * GET /venue-owner/me/registration-link
 * Returns a fresh Venue Manager setup URL for an approved owner. Each call
 * mints a new single-use token valid for 7 days so this is safe to call
 * repeatedly if a previous email was lost or the link expired.
 */
router.get(
  "/venue-owner/me/registration-link",
  requireUid,
  venueOwnerReadLimit,
  async (req: Request, res: Response): Promise<void> => {
    const [profile] = await db
      .select({
        id: venueOwnerProfilesTable.id,
        applicationStatus: venueOwnerProfilesTable.applicationStatus,
        isApproved: venueOwnerProfilesTable.isApproved,
      })
      .from(venueOwnerProfilesTable)
      .where(eq(venueOwnerProfilesTable.ownerUid, req.uid!))
      .limit(1);
    if (!profile || !profile.isApproved || profile.applicationStatus !== ACTIVE_VENUE_APPLICATION_STATUS) {
      res.status(403).json({ message: "Only approved venue owners can request a setup link." });
      return;
    }
    const registrationLink = await createVenueManagerRegistrationUrl(profile.id);
    if (!registrationLink) {
      res.status(503).json({ message: "Setup links are not available right now. Please try again later." });
      return;
    }
    res.json({ url: registrationLink.url });
  },
);

/**
 * POST /venue-owner/reapply
 * Allows a rejected applicant to update their submission and re-enter the review queue.
 * Only permitted when the caller has an existing profile with isApproved=false and a
 * rejectionReason set.
 */
router.post(
  "/venue-owner/reapply",
  requireUid,
  venueOwnerWriteLimit,
  async (req: Request, res: Response) => {
    const uid = req.uid!;

    const parsed = venueApplicationInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: "Invalid input", errors: parsed.error.issues });
      return;
    }
    const data = parsed.data;

    const [existing] = await db
      .select({
        id: venueOwnerProfilesTable.id,
        applicationStatus: venueOwnerProfilesTable.applicationStatus,
      })
      .from(venueOwnerProfilesTable)
      .where(eq(venueOwnerProfilesTable.ownerUid, uid))
      .limit(1);

    if (!existing) {
      res.status(404).json({ message: "No venue owner profile found" });
      return;
    }
    if (!(APPLICANT_ACTION_STATUSES as readonly string[]).includes(existing.applicationStatus)) {
      res.status(409).json({
        message: "Only an application that was declined or sent back for changes can be resubmitted.",
      });
      return;
    }
    const previousStatus = existing.applicationStatus as VenueApplicationStatus;
    if (await placeIsClaimedByAnotherOwner(data.placeId, uid)) {
      res.status(409).json({ message: "This venue is already claimed" });
      return;
    }
    try {
      const now = new Date();
      const [profile] = await db
        .update(venueOwnerProfilesTable)
        .set({
          placeId: data.placeId,
          placeName: data.placeName,
          businessName: data.businessName,
          lat: String(data.lat),
          lng: String(data.lng),
          tagline: data.tagline ?? null,
          description: data.description ?? null,
          verificationDocUrl: data.verificationDocUrl,
          registrationNotes: data.registrationNotes ?? null,
          // Refresh contact email in case the applicant changed their
          // Firebase Auth email address since their first submission.
          ...(data.contactEmail != null ? { contactEmail: data.contactEmail } : {}),
          rejectionReason: null,
          applicationStatus: "resubmitted",
          submittedAt: now,
          reviewedAt: null,
          updatedAt: now,
        })
        .where(
          and(
            eq(venueOwnerProfilesTable.ownerUid, uid),
            inArray(venueOwnerProfilesTable.applicationStatus, [...APPLICANT_ACTION_STATUSES]),
          ),
        )
        .returning();
      if (!profile) {
        res.status(409).json({
          message: "This application changed while you were updating it. Refresh to see its current status.",
        });
        return;
      }
      await appendApplicationHistory({
        venueOwnerProfileId: profile.id,
        eventType: "resubmitted",
        fromStatus: previousStatus,
        toStatus: "resubmitted",
        actorRole: "applicant",
        actorUid: uid,
        applicantMessage: "Updated application resubmitted for review.",
      });
      res.json({ profile: serializeApplicationProfile(profile) });
    } catch (error) {
      if (isUniqueViolation(error)) {
        res.status(409).json({ message: "This venue is already claimed" });
        return;
      }
      throw error;
    }
  },
);

router.post(
  "/venue-owner/me/application/withdraw",
  requireUid,
  venueOwnerWriteLimit,
  async (req: Request, res: Response): Promise<void> => {
    const uid = req.uid!;
    const [existing] = await db
      .select()
      .from(venueOwnerProfilesTable)
      .where(eq(venueOwnerProfilesTable.ownerUid, uid))
      .limit(1);
    if (!existing) {
      res.status(404).json({ message: "No venue application found" });
      return;
    }
    if (!isReviewable(existing.applicationStatus)) {
      res.status(409).json({ message: "This application cannot be withdrawn in its current state" });
      return;
    }
    const now = new Date();
    const [profile] = await db
      .update(venueOwnerProfilesTable)
      .set({ applicationStatus: "withdrawn", withdrawnAt: now, updatedAt: now })
      .where(eq(venueOwnerProfilesTable.id, existing.id))
      .returning();
    await appendApplicationHistory({
      venueOwnerProfileId: profile.id,
      eventType: "withdrawn",
      fromStatus: existing.applicationStatus,
      toStatus: "withdrawn",
      actorRole: "applicant",
      actorUid: uid,
      applicantMessage: "Application withdrawn.",
    });
    res.json({ application: serializeApplicationProfile(profile) });
  },
);

/**
 * PUT /venue-owner/me
 * Body: { businessName?, tagline?, description?, coverPhotoUrl?, logoUrl?,
 *         phone?, publicEmail?, websiteUrl?, openingHours? }
 */
router.put(
  "/venue-owner/me",
  requireUid,
  venueOwnerWriteLimit,
  async (req: Request, res: Response) => {
    const uid = req.uid!;
    const dayHoursSchema = z
      .object({ open: z.string().regex(/^\d{2}:\d{2}$/), close: z.string().regex(/^\d{2}:\d{2}$/) })
      .nullable();
    const schema = z.object({
      businessName: z.string().min(1).optional(),
      venueType: z.enum(venueCategories).optional(),
      tagline: z.string().max(160).optional().nullable(),
      description: z.string().max(1000).optional().nullable(),
      coverPhotoUrl: z.string().url().optional().nullable(),
      logoUrl: z.string().url().optional().nullable(),
      phone: z.string().trim().max(30).optional().nullable(),
      publicEmail: z.string().trim().email().max(255).optional().nullable(),
      websiteUrl: z.string().trim().url().max(2000).optional().nullable(),
      openingHours: z
        .record(z.string(), dayHoursSchema)
        .optional()
        .nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: "Invalid input", errors: parsed.error.issues });
      return;
    }

    const access = await requireVenueAccess(req, res, ["owner", "manager"], "An approved manager membership is required");
    if (!access) return;

    const [updated] = await db
      .update(venueOwnerProfilesTable)
      .set({ ...parsed.data, ...(parsed.data.venueType ? { venueTypeSource: "manual" as const } : {}), updatedAt: new Date() })
      .where(eq(venueOwnerProfilesTable.id, access.profileId))
      .returning();

    res.json({ profile: updated });
  },
);

/**
 * GET /v/:placeId  (public — no auth required)
 *
 * Validates the QR token (?t=<qrToken>) and returns the public venue
 * profile. Used by the met-landing web fallback page and by any future
 * client that wants to display venue info from a scanned QR code.
 *
 * Returns 404 when the venue is not found / not approved.
 * Returns 401 when the token is present but does not match.
 * Returns the public profile when the token matches (or no token provided).
 */
const venueQrLookupLimit = createIpRateLimiter({
  windowMs: 60_000,
  max: 60,
  name: "venue-qr-lookup",
});

router.get(
  "/v/:placeId",
  venueQrLookupLimit,
  async (req: Request, res: Response) => {
    const { placeId } = req.params as { placeId: string };
    const token = typeof req.query["t"] === "string" ? req.query["t"] : "";

    const [profile] = await db
      .select()
      .from(venueOwnerProfilesTable)
      .where(
        and(
          eq(venueOwnerProfilesTable.placeId, placeId),
          eq(venueOwnerProfilesTable.isApproved, true),
          eq(venueOwnerProfilesTable.applicationStatus, "approved"),
        ),
      )
      .limit(1);

    if (!profile) {
      res.status(404).json({ message: "Venue not found" });
      return;
    }

    if (token && profile.qrToken !== token) {
      res.status(401).json({ message: "Invalid or expired check-in token" });
      return;
    }

    const baseUrl = `${req.protocol}://${req.get("host")}`;
    res.json({ profile: serializePublicVenueProfile(profile, baseUrl) });
  },
);

/**
 * GET /venue-owner/:placeId  (public — approved only)
 */
router.get(
  "/venue-owner/:placeId",
  requireUid,
  venueOwnerReadLimit,
  async (req: Request, res: Response) => {
    const { placeId } = req.params as { placeId: string };
    const [profile] = await db
      .select()
      .from(venueOwnerProfilesTable)
      .where(
        and(
          eq(venueOwnerProfilesTable.placeId, placeId),
          eq(venueOwnerProfilesTable.isApproved, true),
        ),
      )
      .limit(1);
    if (!profile) {
      res.status(404).json({ message: "No approved venue profile found for this place" });
      return;
    }
    const baseUrl = `${req.protocol}://${req.get("host")}`;
    res.json({ profile: serializePublicVenueProfile(profile, baseUrl) });
  },
);

// ---------------------------------------------------------------------------
// Phase 1 — Events
// ---------------------------------------------------------------------------

router.get(
  "/venue-owner/me/events",
  requireUid,
  venueOwnerReadLimit,
  async (req: Request, res: Response): Promise<void> => {
    const access = await requireVenueAccess(req, res, ["owner", "manager", "editor"]);
    if (!access) return;
    const events = await db
      .select()
      .from(venueEventsTable)
      .where(and(
        eq(venueEventsTable.placeId, access.placeId),
        eq(venueEventsTable.isHidden, false),
      ))
      .orderBy(desc(venueEventsTable.startsAt));
    const baseUrl = `${req.protocol}://${req.get("host")}`;
    res.setHeader("Cache-Control", "no-store");
    res.json({
      events: events.map((event) => serializePublicVenueEvent(event, baseUrl)),
    });
  },
);

router.get(
  "/venue-owner/me/events/:eventId",
  requireUid,
  venueOwnerReadLimit,
  async (req: Request, res: Response): Promise<void> => {
    const eventId = Number(req.params["eventId"]);
    if (!Number.isSafeInteger(eventId) || eventId < 1) {
      res.status(400).json({ message: "Invalid event id." });
      return;
    }
    const access = await requireVenueAccess(req, res, ["owner", "manager", "editor"]);
    if (!access) return;
    const [event] = await db
      .select()
      .from(venueEventsTable)
      .where(and(
        eq(venueEventsTable.id, eventId),
        eq(venueEventsTable.placeId, access.placeId),
        eq(venueEventsTable.isHidden, false),
      ))
      .limit(1);
    if (!event) {
      res.status(404).json({ message: "Event not found for the selected venue." });
      return;
    }
    res.setHeader("Cache-Control", "no-store");
    res.json({
      event: {
        ...serializePublicVenueEvent(
          event,
          `${req.protocol}://${req.get("host")}`,
        ),
        welcomeNote: event.welcomeNote,
        welcomeNoteStyle:
          event.welcomeNoteStyle ?? DEFAULT_EVENT_WELCOME_NOTE_STYLE,
      },
    });
  },
);

/**
 * POST /venue-owner/me/events
 */
router.post(
  "/venue-owner/me/events",
  requireUid,
  venueOwnerWriteLimit,
  async (req: Request, res: Response) => {
    const uid = req.uid!;
    const schema = z.object({
      title: z.string().min(1).max(120),
      description: z.string().max(2000).optional().nullable(),
      welcomeNote: z.string().trim().max(300).optional().nullable(),
      welcomeNoteStyle: eventWelcomeNoteStyleSchema.optional(),
      imageUrl: z.string().url().optional().nullable(),
      galleryPhotos: z.array(z.string().url()).max(EVENT_PHOTO_MAX_COUNT).optional(),
      contactPhone: z.string().trim().max(40).optional().nullable(),
      websiteUrl: z.string().trim().url().max(2000).optional().nullable(),
      publicEmail: z.string().trim().email().max(254).optional().nullable(),
      startsAt: z.string().datetime(),
      endsAt: z.string().datetime().optional().nullable(),
      capacityLimit: z.number().int().positive().optional().nullable(),
      reminderOffsetsHours: z.array(z.union([z.literal(24), z.literal(2)]))
        .max(2)
        .refine((values) => new Set(values).size === values.length)
        .optional(),
      isPublished: z.boolean().optional(),
      visibility: z.enum(["public", "invite_only"]).optional(),
      inviteeUids: z.array(z.string().min(1).max(128)).max(200).optional(),
      invitePasscode: z.string().trim().min(6).max(64).nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: "Invalid input", errors: parsed.error.issues });
      return;
    }

    const access = await requireVenueAccess(req, res, ["owner", "manager", "editor"], "Your venue must be approved and your membership active before creating events");
    if (!access) return;
    const galleryPhotos = validateOwnedEventGalleryPhotos(
      parsed.data.galleryPhotos ?? (parsed.data.imageUrl ? [parsed.data.imageUrl] : []),
      uid,
    );
    if (!galleryPhotos) {
      res.status(400).json({ message: "Choose up to 10 event photos uploaded to your venue." });
      return;
    }
    if (new Date(parsed.data.startsAt) <= new Date()) {
      res.status(400).json({ message: "Event start time must be in the future." });
      return;
    }
    if (
      parsed.data.endsAt &&
      new Date(parsed.data.endsAt) <= new Date(parsed.data.startsAt)
    ) {
      res.status(400).json({ message: "Event end time must be after the start time." });
      return;
    }
    const visibility = parsed.data.visibility ?? "public";
    const inviteeUids = visibility === "invite_only"
      ? [...new Set(parsed.data.inviteeUids ?? [])]
      : [];
    if (visibility !== "invite_only" && parsed.data.invitePasscode) {
      res.status(400).json({ message: "Passcodes are only available for invite-only events." });
      return;
    }
    if (inviteeUids.length) {
      const verifiedGuests = await db
        .select({ uid: hubCheckinsTable.userUid })
        .from(hubCheckinsTable)
        .where(and(
          eq(hubCheckinsTable.placeId, access.placeId),
          inArray(hubCheckinsTable.userUid, inviteeUids),
        ))
        .groupBy(hubCheckinsTable.userUid);
      if (verifiedGuests.length !== inviteeUids.length) {
        res.status(400).json({ message: "Invitees must be visitors who have checked in at your venue." });
        return;
      }
    }

    let inviteLinkFields = {};
    if (visibility === "invite_only") {
      try {
        inviteLinkFields = createEventInviteLinkFields(parsed.data.invitePasscode);
      } catch (error) {
        res.status(400).json({
          message: error instanceof Error ? error.message : "Invalid invitation passcode.",
        });
        return;
      }
    }

    const [event] = await db
      .insert(venueEventsTable)
      .values({
        ownerUid: access.ownerUid,
        placeId: access.placeId,
        title: parsed.data.title,
        description: parsed.data.description ?? null,
        welcomeNote: parsed.data.welcomeNote?.trim() || null,
        welcomeNoteStyle:
          parsed.data.welcomeNoteStyle ?? DEFAULT_EVENT_WELCOME_NOTE_STYLE,
        imageUrl: galleryPhotos[0] ?? null,
        galleryPhotos,
        photosExpireAt: getEventPhotosExpireAt(
          new Date(parsed.data.startsAt),
          parsed.data.endsAt ? new Date(parsed.data.endsAt) : null,
          Boolean(parsed.data.galleryPhotos?.length || parsed.data.imageUrl),
        ),
        contactPhone: parsed.data.contactPhone?.trim() || null,
        websiteUrl: parsed.data.websiteUrl?.trim() || null,
        publicEmail: parsed.data.publicEmail?.trim() || null,
        startsAt: new Date(parsed.data.startsAt),
        endsAt: parsed.data.endsAt ? new Date(parsed.data.endsAt) : null,
        capacityLimit: parsed.data.capacityLimit ?? null,
        reminderOffsetsHours: parsed.data.reminderOffsetsHours ?? [24, 2],
        isPublished: parsed.data.isPublished ?? true,
        visibility,
        inviteeUids,
        ...inviteLinkFields,
      })
      .returning();

    if (event?.isPublished && event.inviteeUids.length > 0) {
      await notifyCommunityEventInvitation({
        eventId: event.id,
        recipientUids: event.inviteeUids,
        kind: "venue",
      });
    }
    res.status(201).json({
      event: serializePublicVenueEvent(
        event!,
        `${req.protocol}://${req.get("host")}`,
      ),
    });
  },
);

/**
 * GET /venue-owner/:placeId/events
 */
router.get(
  "/venue-owner/:placeId/events",
  requireUid,
  venueOwnerReadLimit,
  async (req: Request, res: Response) => {
    const { placeId } = req.params as { placeId: string };
    const uid = req.uid!;

    // Only return events for venues that are currently active/approved.
    const [venueProfile] = await db
      .select({ id: venueOwnerProfilesTable.id })
      .from(venueOwnerProfilesTable)
      .where(
        and(
          eq(venueOwnerProfilesTable.placeId, placeId),
          eq(venueOwnerProfilesTable.isApproved, true),
          eq(venueOwnerProfilesTable.applicationStatus, ACTIVE_VENUE_APPLICATION_STATUS),
        ),
      )
      .limit(1);

    if (!venueProfile) {
      res.status(404).json({ message: "Venue not found" });
      return;
    }

    const events = await db
      .select()
      .from(venueEventsTable)
      .where(
        and(
          eq(venueEventsTable.placeId, placeId),
          eq(venueEventsTable.isHidden, false),
          or(
            eq(venueEventsTable.ownerUid, uid),
            and(
              eq(venueEventsTable.isPublished, true),
              or(
                eq(venueEventsTable.visibility, "public"),
                arrayContains(venueEventsTable.inviteeUids, [uid]),
                exists(
                  db
                    .select({ id: venueEventRsvpsTable.id })
                    .from(venueEventRsvpsTable)
                    .where(and(
                      eq(venueEventRsvpsTable.eventId, venueEventsTable.id),
                      eq(venueEventRsvpsTable.userUid, uid),
                    )),
                ),
              ),
            ),
          ),
        ),
      )
      .orderBy(desc(venueEventsTable.startsAt));
    const baseUrl = `${req.protocol}://${req.get("host")}`;
    res.json({ events: events.map((e) => serializePublicVenueEvent(e, baseUrl)) });
  },
);

/**
 * PUT /venue-owner/me/events/:id
 */
router.put(
  "/venue-owner/me/events/:id",
  requireUid,
  venueOwnerWriteLimit,
  async (req: Request, res: Response) => {
    const uid = req.uid!;
    const eventId = Number(req.params["id"]);
    if (!Number.isSafeInteger(eventId) || eventId < 1) {
      res.status(400).json({ message: "Invalid event id." });
      return;
    }

    const access = await requireVenueAccess(req, res, ["owner", "manager", "editor"]);
    if (!access) return;
    const [existing] = await db
      .select()
      .from(venueEventsTable)
      .where(and(eq(venueEventsTable.id, eventId), eq(venueEventsTable.placeId, access.placeId)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ message: "Event not found or not owned by you" });
      return;
    }

    const schema = z.object({
      title: z.string().min(1).max(120).optional(),
      description: z.string().max(2000).optional().nullable(),
      welcomeNote: z.string().trim().max(300).optional().nullable(),
      welcomeNoteStyle: eventWelcomeNoteStyleSchema.optional(),
      imageUrl: z.string().url().optional().nullable(),
      galleryPhotos: z.array(z.string().url()).max(EVENT_PHOTO_MAX_COUNT).optional(),
      contactPhone: z.string().trim().max(40).optional().nullable(),
      websiteUrl: z.string().trim().url().max(2000).optional().nullable(),
      publicEmail: z.string().trim().email().max(254).optional().nullable(),
      startsAt: z.string().datetime().optional(),
      endsAt: z.string().datetime().optional().nullable(),
      capacityLimit: z.number().int().positive().optional().nullable(),
      reminderOffsetsHours: z.array(z.union([z.literal(24), z.literal(2)]))
        .max(2)
        .refine((values) => new Set(values).size === values.length)
        .optional(),
      isPublished: z.boolean().optional(),
      visibility: z.enum(["public", "invite_only"]).optional(),
      inviteeUids: z.array(z.string().min(1).max(128)).max(200).optional(),
      invitePasscode: z.string().trim().min(6).max(64).nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: "Invalid input", errors: parsed.error.issues });
      return;
    }

    const nextStartsAt = parsed.data.startsAt
      ? new Date(parsed.data.startsAt)
      : existing.startsAt;
    const nextEndsAt = parsed.data.endsAt !== undefined
      ? parsed.data.endsAt
        ? new Date(parsed.data.endsAt)
        : null
      : existing.endsAt;
    if (nextEndsAt && nextEndsAt <= nextStartsAt) {
      res.status(400).json({ message: "Event end time must be after the start time." });
      return;
    }
    const nextGalleryPhotos = parsed.data.galleryPhotos ??
      (parsed.data.imageUrl !== undefined
        ? parsed.data.imageUrl ? [parsed.data.imageUrl] : []
        : existing.galleryPhotos ?? []);
    const validatedGalleryPhotos = validateOwnedEventGalleryPhotos(
      nextGalleryPhotos,
      uid,
      [...(existing.galleryPhotos ?? []), ...(existing.imageUrl ? [existing.imageUrl] : [])],
    );
    if (!validatedGalleryPhotos) {
      res.status(400).json({ message: "Choose up to 10 event photos uploaded to your venue." });
      return;
    }
    const nextImageUrl = parsed.data.galleryPhotos !== undefined
      ? validatedGalleryPhotos[0] ?? null
      : parsed.data.imageUrl !== undefined
        ? parsed.data.imageUrl
        : existing.imageUrl;

    const nextVisibility = parsed.data.visibility ?? existing.visibility;
    const nextInvitees = parsed.data.inviteeUids !== undefined
      ? [...new Set(parsed.data.inviteeUids)]
      : existing.inviteeUids;
    if (nextVisibility !== "invite_only" && parsed.data.invitePasscode) {
      res.status(400).json({ message: "Passcodes are only available for invite-only events." });
      return;
    }
    if (parsed.data.inviteeUids !== undefined && nextInvitees.length) {
      const verifiedGuests = await db
        .select({ uid: hubCheckinsTable.userUid })
        .from(hubCheckinsTable)
        .where(and(
          eq(hubCheckinsTable.placeId, access.placeId),
          inArray(hubCheckinsTable.userUid, nextInvitees),
        ))
        .groupBy(hubCheckinsTable.userUid);
      if (verifiedGuests.length !== nextInvitees.length) {
        res.status(400).json({ message: "Invitees must be visitors who have checked in at your venue." });
        return;
      }
    }

    const updatePayload: Record<string, unknown> = {
      updatedAt: new Date(),
      imageUrl: nextImageUrl,
      galleryPhotos: validatedGalleryPhotos,
      photosExpireAt: getEventPhotosExpireAt(
        nextStartsAt,
        nextEndsAt,
        Boolean(nextImageUrl || validatedGalleryPhotos.length),
      ),
    };
    if (nextVisibility !== "invite_only") {
      updatePayload["inviteTokenHash"] = null;
      updatePayload["inviteTokenEncrypted"] = null;
      updatePayload["invitePasscodeSalt"] = null;
      updatePayload["invitePasscodeHash"] = null;
    } else if (existing.visibility !== "invite_only") {
      try {
        Object.assign(
          updatePayload,
          createEventInviteLinkFields(parsed.data.invitePasscode),
        );
      } catch (error) {
        res.status(400).json({
          message: error instanceof Error ? error.message : "Invalid invitation passcode.",
        });
        return;
      }
    } else if (parsed.data.invitePasscode !== undefined) {
      if (!parsed.data.invitePasscode) {
        updatePayload["invitePasscodeSalt"] = null;
        updatePayload["invitePasscodeHash"] = null;
      } else {
        try {
          Object.assign(
            updatePayload,
            createEventInvitePasscodeFields(parsed.data.invitePasscode),
          );
        } catch (error) {
          res.status(400).json({
            message: error instanceof Error ? error.message : "Invalid invitation passcode.",
          });
          return;
        }
      }
    }
    if (parsed.data.title !== undefined) updatePayload["title"] = parsed.data.title;
    if (parsed.data.description !== undefined) updatePayload["description"] = parsed.data.description;
    if (parsed.data.welcomeNote !== undefined) {
      updatePayload["welcomeNote"] = parsed.data.welcomeNote?.trim() || null;
    }
    if (parsed.data.welcomeNoteStyle !== undefined) {
      updatePayload["welcomeNoteStyle"] = parsed.data.welcomeNoteStyle;
    }
    if (parsed.data.imageUrl !== undefined) updatePayload["imageUrl"] = parsed.data.imageUrl;
    if (parsed.data.contactPhone !== undefined) updatePayload["contactPhone"] = parsed.data.contactPhone?.trim() || null;
    if (parsed.data.websiteUrl !== undefined) updatePayload["websiteUrl"] = parsed.data.websiteUrl?.trim() || null;
    if (parsed.data.publicEmail !== undefined) updatePayload["publicEmail"] = parsed.data.publicEmail?.trim() || null;
    if (parsed.data.startsAt !== undefined) updatePayload["startsAt"] = new Date(parsed.data.startsAt);
    if (parsed.data.endsAt !== undefined) updatePayload["endsAt"] = parsed.data.endsAt ? new Date(parsed.data.endsAt) : null;
    if (parsed.data.capacityLimit !== undefined) updatePayload["capacityLimit"] = parsed.data.capacityLimit;
    if (parsed.data.reminderOffsetsHours !== undefined) {
      updatePayload["reminderOffsetsHours"] = parsed.data.reminderOffsetsHours;
    }
    if (parsed.data.isPublished !== undefined) updatePayload["isPublished"] = parsed.data.isPublished;
    if (parsed.data.visibility !== undefined) updatePayload["visibility"] = nextVisibility;
    if (parsed.data.inviteeUids !== undefined || parsed.data.visibility !== undefined) {
      updatePayload["inviteeUids"] = nextVisibility === "invite_only" ? nextInvitees : [];
    }

    const [updated] = await db
      .update(venueEventsTable)
      .set(updatePayload)
      .where(and(
        eq(venueEventsTable.id, eventId),
        eq(venueEventsTable.placeId, access.placeId),
        eq(venueEventsTable.isHidden, false),
      ))
      .returning();

    if (!updated) {
      res.status(404).json({ message: "Event not found for the selected venue." });
      return;
    }
    const newlyInvitedUids = updated.inviteeUids.filter(
      (inviteeUid) => !existing.inviteeUids.includes(inviteeUid),
    );
    if (updated.isPublished && newlyInvitedUids.length > 0) {
      await notifyCommunityEventInvitation({
        eventId,
        recipientUids: newlyInvitedUids,
        kind: "venue",
      });
    }
    if (
      existing.title !== updated.title ||
      existing.description !== updated.description ||
      existing.startsAt.getTime() !== updated.startsAt.getTime() ||
      (existing.endsAt?.getTime() ?? null) !== (updated.endsAt?.getTime() ?? null) ||
      existing.capacityLimit !== updated.capacityLimit ||
      existing.visibility !== updated.visibility ||
      existing.isPublished !== updated.isPublished
    ) {
      void notifyVenueEventRsvps({
        eventId,
        kind: "event_update",
        scheduledFor: updated.updatedAt,
        isCancelled: existing.isPublished && !updated.isPublished,
      });
    }
    res.json({
      event: serializePublicVenueEvent(
        updated,
        `${req.protocol}://${req.get("host")}`,
      ),
    });
  },
);

router.post(
  "/venue-owner/me/events/:id/invite-link",
  requireUid,
  venueOwnerWriteLimit,
  async (req: Request, res: Response) => {
    const eventId = Number(req.params["id"]);
    if (!Number.isSafeInteger(eventId) || eventId < 1) {
      res.status(400).json({ message: "Invalid event id." });
      return;
    }
    const access = await requireVenueAccess(req, res, ["owner", "manager", "editor"]);
    if (!access) return;
    const [event] = await db
      .select()
      .from(venueEventsTable)
      .where(and(
        eq(venueEventsTable.id, eventId),
        eq(venueEventsTable.placeId, access.placeId),
        eq(venueEventsTable.isHidden, false),
      ))
      .limit(1);
    if (!event) {
      res.status(404).json({ message: "Event not found." });
      return;
    }
    if (event.visibility !== "invite_only") {
      res.status(409).json({ message: "Only invitation-only venue events have invite links." });
      return;
    }
    if (!event.isPublished) {
      res.status(409).json({ message: "Publish this event before sharing its invitation link." });
      return;
    }
    try {
      let token: string;
      if (event.inviteTokenHash && event.inviteTokenEncrypted) {
        token = decryptEventInviteToken(event.inviteTokenEncrypted);
      } else {
        const fields = createEventInviteTokenFields();
        const [updated] = await db
          .update(venueEventsTable)
          .set({ ...fields, updatedAt: new Date() })
          .where(and(
            eq(venueEventsTable.id, event.id),
            eq(venueEventsTable.visibility, "invite_only"),
            isNull(venueEventsTable.inviteTokenHash),
          ))
          .returning({
            inviteTokenEncrypted: venueEventsTable.inviteTokenEncrypted,
          });
        const encrypted = updated?.inviteTokenEncrypted ?? event.inviteTokenEncrypted;
        if (!encrypted) {
          res.status(409).json({ message: "This event can no longer be shared." });
          return;
        }
        token = decryptEventInviteToken(encrypted);
      }
      res.setHeader("Cache-Control", "no-store");
      res.json({
        url: buildEventInviteUrl(token, { eventType: "venue", eventId: event.id }),
        passcodeRequired: Boolean(event.invitePasscodeHash),
      });
    } catch (error) {
      req.log?.error({ error, eventId }, "Could not load venue event invite link");
      res.status(503).json({
        message: "Invite link could not be loaded. Edit the event to create a new link.",
      });
    }
  },
);

router.post(
  "/venue-owner/me/events/:id/invite-link/rotate",
  requireUid,
  venueOwnerWriteLimit,
  async (req: Request, res: Response): Promise<void> => {
    const eventId = Number(req.params["id"]);
    if (!Number.isSafeInteger(eventId) || eventId < 1) {
      res.status(400).json({ message: "Invalid event id." });
      return;
    }
    const access = await requireVenueAccess(req, res, ["owner", "manager", "editor"]);
    if (!access) return;
    const [event] = await db
      .select()
      .from(venueEventsTable)
      .where(and(
        eq(venueEventsTable.id, eventId),
        eq(venueEventsTable.placeId, access.placeId),
        eq(venueEventsTable.isHidden, false),
      ))
      .limit(1);
    if (!event) {
      res.status(404).json({ message: "Event not found." });
      return;
    }
    if (event.visibility !== "invite_only" || !event.isPublished) {
      res.status(409).json({
        message: "Publish an invitation-only event before replacing its link.",
      });
      return;
    }

    try {
      const fields = createEventInviteTokenFields();
      const [updated] = await db
        .update(venueEventsTable)
        .set({ ...fields, updatedAt: new Date() })
        .where(and(
          eq(venueEventsTable.id, event.id),
          eq(venueEventsTable.placeId, access.placeId),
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
      req.log?.error({ error, eventId }, "Could not replace venue event invite link");
      res.status(503).json({
        message: "Invite link could not be replaced. Please try again.",
      });
    }
  },
);

router.delete(
  "/venue-owner/me/events/:id/invite-link",
  requireUid,
  venueOwnerWriteLimit,
  async (req: Request, res: Response): Promise<void> => {
    const eventId = Number(req.params["id"]);
    if (!Number.isSafeInteger(eventId) || eventId < 1) {
      res.status(400).json({ message: "Invalid event id." });
      return;
    }
    const access = await requireVenueAccess(req, res, ["owner", "manager", "editor"]);
    if (!access) return;
    const [event] = await db
      .select({
        id: venueEventsTable.id,
        visibility: venueEventsTable.visibility,
      })
      .from(venueEventsTable)
      .where(and(
        eq(venueEventsTable.id, eventId),
        eq(venueEventsTable.placeId, access.placeId),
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
    await db
      .update(venueEventsTable)
      .set({
        inviteTokenHash: null,
        inviteTokenEncrypted: null,
        updatedAt: new Date(),
      })
      .where(and(
        eq(venueEventsTable.id, event.id),
        eq(venueEventsTable.placeId, access.placeId),
        eq(venueEventsTable.visibility, "invite_only"),
        eq(venueEventsTable.isHidden, false),
      ));
    res.sendStatus(204);
  },
);

/**
 * DELETE /venue-owner/me/events/:id
 */
router.delete(
  "/venue-owner/me/events/:id",
  requireUid,
  venueOwnerWriteLimit,
  async (req: Request, res: Response) => {
    const eventId = Number(req.params["id"]);
    if (!Number.isSafeInteger(eventId) || eventId < 1) {
      res.status(400).json({ message: "Invalid event id." });
      return;
    }

    const access = await requireVenueAccess(req, res, ["owner", "manager", "editor"]);
    if (!access) return;
    const [existing] = await db
      .select({ id: venueEventsTable.id })
      .from(venueEventsTable)
      .where(and(
        eq(venueEventsTable.id, eventId),
        eq(venueEventsTable.placeId, access.placeId),
        eq(venueEventsTable.isHidden, false),
      ))
      .limit(1);
    if (!existing) {
      res.status(404).json({ message: "Event not found for the selected venue." });
      return;
    }

    // Cascade delete RSVPs then the event
    await db.delete(venueEventRsvpsTable).where(eq(venueEventRsvpsTable.eventId, eventId));
    await db.delete(eventAttendanceTable).where(and(
      eq(eventAttendanceTable.eventType, "venue"),
      eq(eventAttendanceTable.eventId, eventId),
    ));
    await db.delete(venueEventsTable).where(
      and(
        eq(venueEventsTable.id, eventId),
        eq(venueEventsTable.placeId, access.placeId),
      ),
    );

    res.sendStatus(204);
  },
);

/**
 * POST /venue-events/:id/rsvp
 * Body: { status: 'going' | 'maybe' | 'not_going' }
 */
router.post(
  "/venue-events/:id/rsvp",
  requireUid,
  venueOwnerWriteLimit,
  async (req: Request, res: Response) => {
    const uid = req.uid!;
    const eventId = parseInt(String(req.params["id"] ?? ""), 10);
    if (isNaN(eventId)) {
      res.status(400).json({ message: "Invalid event id" });
      return;
    }

    const schema = z.object({
      status: z.enum(["going", "maybe", "not_going"]),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: "Invalid input", errors: parsed.error.issues });
      return;
    }

    const [event] = await db
      .select({
        id: venueEventsTable.id,
        ownerUid: venueEventsTable.ownerUid,
        welcomeNote: venueEventsTable.welcomeNote,
        welcomeNoteStyle: venueEventsTable.welcomeNoteStyle,
        visibility: venueEventsTable.visibility,
        inviteeUids: venueEventsTable.inviteeUids,
        isPublished: venueEventsTable.isPublished,
        isHidden: venueEventsTable.isHidden,
      })
      .from(venueEventsTable)
      .where(eq(venueEventsTable.id, eventId))
      .limit(1);
    if (!event || event.isHidden || !event.isPublished) {
      res.status(404).json({ message: "Event not found" });
      return;
    }
    if (
      event.visibility === "invite_only" &&
      event.ownerUid !== uid &&
      !event.inviteeUids.includes(uid)
    ) {
      res.status(403).json({ message: "This event is invitation-only." });
      return;
    }

    // Upsert RSVP
    await db.transaction(async (tx) => {
      const [existingRsvp] = await tx
        .select({ status: venueEventRsvpsTable.status })
        .from(venueEventRsvpsTable)
        .where(and(
          eq(venueEventRsvpsTable.eventId, eventId),
          eq(venueEventRsvpsTable.userUid, uid),
        ))
        .for("update")
        .limit(1);
      const wasAlreadyJoined =
        existingRsvp?.status === "going" || existingRsvp?.status === "maybe";
      const now = new Date();
      await tx
        .insert(venueEventRsvpsTable)
        .values({
          eventId,
          userUid: uid,
          status: parsed.data.status,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [venueEventRsvpsTable.eventId, venueEventRsvpsTable.userUid],
          set: { status: parsed.data.status, updatedAt: now },
        });
      if (
        parsed.data.status !== "not_going" &&
        !wasAlreadyJoined &&
        event.ownerUid !== uid
      ) {
        await tx
          .insert(venueEventWelcomeNoteDeliveriesTable)
          .values({
            eventId,
            userUid: uid,
            welcomeNote: event.welcomeNote?.trim() || null,
            welcomeNoteStyle:
              event.welcomeNoteStyle ?? DEFAULT_EVENT_WELCOME_NOTE_STYLE,
          })
          .onConflictDoNothing();
      }
      });

    await syncRsvpCount(eventId);

    res.json({ success: true, status: parsed.data.status });
  },
);

/**
 * GET /venue-events/:id/rsvp
 */
router.get(
  "/venue-events/:id/rsvp",
  requireUid,
  venueOwnerReadLimit,
  async (req: Request, res: Response) => {
    const uid = req.uid!;
    const eventId = parseInt(String(req.params["id"] ?? ""), 10);
    if (isNaN(eventId)) {
      res.status(400).json({ message: "Invalid event id" });
      return;
    }
    const [rsvp] = await db
      .select()
      .from(venueEventRsvpsTable)
      .where(and(eq(venueEventRsvpsTable.eventId, eventId), eq(venueEventRsvpsTable.userUid, uid)))
      .limit(1);
    res.json({ rsvp: rsvp ?? null });
  },
);

// ---------------------------------------------------------------------------
// Phase 1 — Rewards
// ---------------------------------------------------------------------------

/**
 * POST /venue-owner/me/rewards
 */
router.post(
  "/venue-owner/me/rewards",
  requireUid,
  venueOwnerWriteLimit,
  async (req: Request, res: Response) => {
    const uid = req.uid!;
    const schema = z.object({
      title: z.string().min(1).max(120),
      description: z.string().max(2000).optional().nullable(),
      prizeDescription: z.string().min(1).max(200),
      rewardType: z.enum(["free_drink", "discount", "experience", "custom"]).optional(),
      status: z.enum(["draft", "active"]).optional(),
      startDate: z.string().datetime(),
      endDate: z.string().datetime(),
      venueTimezone: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: "Invalid input", errors: parsed.error.issues });
      return;
    }

    const access = await requireVenueAccess(req, res, ["owner", "manager"], "Your venue must be approved and your membership active before creating rewards");
    if (!access) return;

    const [reward] = await db
      .insert(venueRewardsTable)
      .values({
        ownerUid: access.ownerUid,
        placeId: access.placeId,
        title: parsed.data.title,
        description: parsed.data.description ?? null,
        prizeDescription: parsed.data.prizeDescription,
        rewardType: parsed.data.rewardType ?? "custom",
        status: parsed.data.status ?? "draft",
        startDate: new Date(parsed.data.startDate),
        endDate: new Date(parsed.data.endDate),
        venueTimezone: parsed.data.venueTimezone ?? "UTC",
      })
      .returning();

    res.status(201).json({ reward });
  },
);

/**
 * GET /venue-owner/:placeId/rewards
 */
router.get(
  "/venue-owner/:placeId/rewards",
  requireUid,
  venueOwnerReadLimit,
  async (req: Request, res: Response) => {
    const { placeId } = req.params as { placeId: string };
    const rewards = await db
      .select()
      .from(venueRewardsTable)
      .where(
        and(
          eq(venueRewardsTable.placeId, placeId),
          ne(venueRewardsTable.status, "cancelled"),
        ),
      )
      .orderBy(desc(venueRewardsTable.createdAt));
    res.json({ rewards: rewards.map(serializePublicVenueReward) });
  },
);

/**
 * PUT /venue-owner/me/rewards/:id
 */
router.put(
  "/venue-owner/me/rewards/:id",
  requireUid,
  venueOwnerWriteLimit,
  async (req: Request, res: Response) => {
    const uid = req.uid!;
    const rewardId = parseInt(String(req.params["id"] ?? ""), 10);
    if (isNaN(rewardId)) {
      res.status(400).json({ message: "Invalid reward id" });
      return;
    }

    const access = await requireVenueAccess(req, res, ["owner", "manager"]);
    if (!access) return;
    const [existing] = await db
      .select()
      .from(venueRewardsTable)
      .where(and(eq(venueRewardsTable.id, rewardId), eq(venueRewardsTable.placeId, access.placeId)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ message: "Reward not found or not owned by you" });
      return;
    }

    const schema = z.object({
      title: z.string().min(1).max(120).optional(),
      description: z.string().max(2000).optional().nullable(),
      prizeDescription: z.string().min(1).max(200).optional(),
      rewardType: z.enum(["free_drink", "discount", "experience", "custom"]).optional(),
      status: z.enum(["draft", "active", "cancelled"]).optional(),
      startDate: z.string().datetime().optional(),
      endDate: z.string().datetime().optional(),
      venueTimezone: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: "Invalid input", errors: parsed.error.issues });
      return;
    }

    const updatePayload: Record<string, unknown> = { updatedAt: new Date() };
    const d = parsed.data;
    if (d.title !== undefined) updatePayload["title"] = d.title;
    if (d.description !== undefined) updatePayload["description"] = d.description;
    if (d.prizeDescription !== undefined) updatePayload["prizeDescription"] = d.prizeDescription;
    if (d.rewardType !== undefined) updatePayload["rewardType"] = d.rewardType;
    if (d.status !== undefined) updatePayload["status"] = d.status;
    if (d.startDate !== undefined) updatePayload["startDate"] = new Date(d.startDate);
    if (d.endDate !== undefined) updatePayload["endDate"] = new Date(d.endDate);
    if (d.venueTimezone !== undefined) updatePayload["venueTimezone"] = d.venueTimezone;

    const [updated] = await db
      .update(venueRewardsTable)
      .set(updatePayload)
      .where(and(eq(venueRewardsTable.id, rewardId), eq(venueRewardsTable.placeId, access.placeId)))
      .returning();

    res.json({ reward: updated });
  },
);

/**
 * POST /venue-owner/crown-reward-winners
 * Cron endpoint — protected by X-Cron-Secret header.
 *
 * Finds all active rewards where endDate < now, picks the top check-in
 * user over the reward period as winner, sends FCM push to both winner
 * and venue owner, and marks the reward as completed.
 *
 * Timezone-safe: uses the reward's venueTimezone field when comparing
 * endDate against the current local time at the venue, preventing
 * premature or delayed winner selections near midnight boundaries.
 */
router.post(
  "/venue-owner/crown-reward-winners",
  requireCronSecret,
  async (_req: Request, res: Response) => {
    const now = new Date();

    // Find active rewards whose endDate is in the past
    const expiredRewards = await db
      .select()
      .from(venueRewardsTable)
      .where(
        and(
          eq(venueRewardsTable.status, "active"),
          lt(venueRewardsTable.endDate, now),
          isNull(venueRewardsTable.winnerUid),
        ),
      );

    const results: Array<{
      rewardId: number;
      placeId: string;
      winner: string | null;
      skipped?: boolean;
      reason?: string;
    }> = [];

    for (const reward of expiredRewards) {
      try {
        // Timezone-safe check: verify the endDate has truly passed in the
        // venue's local timezone. This guards against cron running slightly
        // early relative to a venue in a timezone behind UTC.
        const venueNow = new Date(
          now.toLocaleString("en-US", { timeZone: reward.venueTimezone ?? "UTC" }),
        );
        const venueEnd = new Date(
          reward.endDate.toLocaleString("en-US", { timeZone: reward.venueTimezone ?? "UTC" }),
        );
        if (venueNow < venueEnd) {
          results.push({ rewardId: reward.id, placeId: reward.placeId, winner: null, skipped: true, reason: "not_ended_in_venue_tz" });
          continue;
        }

        // Top check-in user during the reward period.
        // Only QR-verified check-ins count toward reward eligibility — proximity
        // rows from BLE/GPS detection are guest-list data only.
        const topUsers = await db
          .select({
            userUid: hubCheckinsTable.userUid,
            cnt: count(hubCheckinsTable.id),
          })
          .from(hubCheckinsTable)
          .where(
            and(
              eq(hubCheckinsTable.placeId, reward.placeId),
              gte(hubCheckinsTable.createdAt, reward.startDate),
              lt(hubCheckinsTable.createdAt, reward.endDate),
              inArray(hubCheckinsTable.source, ["qr_verified", "open_location"]),
            ),
          )
          .groupBy(hubCheckinsTable.userUid)
          .orderBy(desc(count(hubCheckinsTable.id)))
          .limit(1);

        if (topUsers.length === 0 || !topUsers[0]) {
          // No check-ins during the period — mark completed with no winner
          await db
            .update(venueRewardsTable)
            .set({ status: "completed", updatedAt: new Date() })
            .where(eq(venueRewardsTable.id, reward.id));
          results.push({ rewardId: reward.id, placeId: reward.placeId, winner: null, reason: "no_checkins" });
          continue;
        }

        const winnerUid = topUsers[0].userUid;

        await db
          .update(venueRewardsTable)
          .set({
            winnerUid,
            winnerSelectedAt: new Date(),
            status: "completed",
            updatedAt: new Date(),
          })
          .where(eq(venueRewardsTable.id, reward.id));

        const [[winnerProfile], [ownerProfile]] = await Promise.all([
          db
            .select({
              displayName: profilesTable.displayName,
              pushToken: profilesTable.pushToken,
              notificationPrefs: profilesTable.notificationPrefs,
            })
            .from(profilesTable)
            .where(eq(profilesTable.uid, winnerUid))
            .limit(1),
          db
            .select({
              pushToken: profilesTable.pushToken,
              notificationPrefs: profilesTable.notificationPrefs,
            })
            .from(profilesTable)
            .where(eq(profilesTable.uid, reward.ownerUid))
            .limit(1),
        ]);

        const winnerName = winnerProfile?.displayName ?? "Someone";

        // Push to winner
        try {
          if (
            winnerProfile?.pushToken &&
            winnerProfile.notificationPrefs?.notifyRewardUpdates !== false
          ) {
            await sendPush(winnerProfile.pushToken, {
              title: "🏆 You won a reward!",
              body: `You've been crowned as the winner of "${reward.title}" at a venue you've been visiting. Come claim your prize!`,
              data: {
                type: "venue_reward_winner",
                rewardId: String(reward.id),
                placeId: reward.placeId,
              },
            });
          }
        } catch (pushErr) {
          logger.warn({ err: pushErr, winnerUid }, "Failed to push reward win to winner");
        }

        // Push to venue owner
        try {
          if (
            ownerProfile?.pushToken &&
            ownerProfile.notificationPrefs?.notifyRewardUpdates !== false
          ) {
            await sendPush(ownerProfile.pushToken, {
              title: "🎉 Winner selected!",
              body: `${winnerName} was selected as the winner of your reward "${reward.title}". Time to reach out!`,
              data: {
                type: "venue_reward_owner_notification",
                rewardId: String(reward.id),
                winnerUid,
              },
            });
          }
        } catch (pushErr) {
          logger.warn({ err: pushErr, ownerUid: reward.ownerUid }, "Failed to push reward win to venue owner");
        }

        results.push({ rewardId: reward.id, placeId: reward.placeId, winner: winnerUid });
      } catch (err) {
        logger.error({ err, rewardId: reward.id }, "Error crowning reward winner");
        results.push({ rewardId: reward.id, placeId: reward.placeId, winner: null, reason: "error" });
      }
    }

    res.json({ processed: results.length, results });
  },
);

// ---------------------------------------------------------------------------
// Phase 1 — Announcements
// ---------------------------------------------------------------------------

/**
 * POST /venue-owner/me/announcements
 */
router.post(
  "/venue-owner/me/announcements",
  requireUid,
  venueOwnerWriteLimit,
  async (req: Request, res: Response) => {
    const uid = req.uid!;
    const schema = z.object({
      title: z.string().min(1).max(120),
      body: z.string().min(1).max(2000),
      imageUrl: z.string().url().optional().nullable(),
      isPinned: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: "Invalid input", errors: parsed.error.issues });
      return;
    }

    const access = await requireVenueAccess(req, res, ["owner", "manager", "editor"], "Your venue must be approved and your membership active before posting announcements");
    if (!access) return;

    // If pinning, unpin all existing announcements for this venue first
    if (parsed.data.isPinned) {
      await db
        .update(venueAnnouncementsTable)
        .set({ isPinned: false, updatedAt: new Date() })
        .where(and(
          eq(venueAnnouncementsTable.placeId, access.placeId),
          eq(venueAnnouncementsTable.ownerUid, access.ownerUid),
        ));
    }

    const [announcement] = await db
      .insert(venueAnnouncementsTable)
      .values({
        ownerUid: access.ownerUid,
        placeId: access.placeId,
        title: parsed.data.title,
        body: parsed.data.body,
        imageUrl: parsed.data.imageUrl ?? null,
        isPinned: parsed.data.isPinned ?? false,
      })
      .returning();

    res.status(201).json({ announcement });
  },
);

/**
 * PUT /venue-owner/me/announcements/:id
 */
router.put(
  "/venue-owner/me/announcements/:id",
  requireUid,
  venueOwnerWriteLimit,
  async (req: Request, res: Response) => {
    const announcementId = parseInt(String(req.params["id"] ?? ""), 10);
    if (isNaN(announcementId)) {
      res.status(400).json({ message: "Invalid announcement id" });
      return;
    }

    const access = await requireVenueAccess(req, res, ["owner", "manager", "editor"]);
    if (!access) return;

    const [existing] = await db
      .select()
      .from(venueAnnouncementsTable)
      .where(
        and(
          eq(venueAnnouncementsTable.id, announcementId),
          eq(venueAnnouncementsTable.placeId, access.placeId),
        ),
      )
      .limit(1);
    if (!existing) {
      res.status(404).json({ message: "Announcement not found or not owned by you" });
      return;
    }

    const schema = z.object({
      title: z.string().min(1).max(120).optional(),
      body: z.string().min(1).max(2000).optional(),
      imageUrl: z.string().url().optional().nullable(),
      isPinned: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: "Invalid input", errors: parsed.error.issues });
      return;
    }

    // If pinning, unpin all other announcements for this venue first
    if (parsed.data.isPinned) {
      await db
        .update(venueAnnouncementsTable)
        .set({ isPinned: false, updatedAt: new Date() })
        .where(
          and(
            eq(venueAnnouncementsTable.placeId, access.placeId),
            ne(venueAnnouncementsTable.id, announcementId),
          ),
        );
    }

    const updatePayload: Record<string, unknown> = { updatedAt: new Date() };
    if (parsed.data.title !== undefined) updatePayload["title"] = parsed.data.title;
    if (parsed.data.body !== undefined) updatePayload["body"] = parsed.data.body;
    if (parsed.data.imageUrl !== undefined) updatePayload["imageUrl"] = parsed.data.imageUrl;
    if (parsed.data.isPinned !== undefined) updatePayload["isPinned"] = parsed.data.isPinned;

    const [updated] = await db
      .update(venueAnnouncementsTable)
      .set(updatePayload)
      .where(
        and(
          eq(venueAnnouncementsTable.id, announcementId),
          eq(venueAnnouncementsTable.placeId, access.placeId),
        ),
      )
      .returning();

    const baseUrl = `${req.protocol}://${req.get("host")}`;
    res.json({ announcement: serializePublicVenueAnnouncement(updated, baseUrl) });
  },
);

/**
 * GET /venue-owner/:placeId/announcements
 */
router.get(
  "/venue-owner/:placeId/announcements",
  requireUid,
  venueOwnerReadLimit,
  async (req: Request, res: Response) => {
    const { placeId } = req.params as { placeId: string };
    const announcements = await db
      .select()
      .from(venueAnnouncementsTable)
      .where(
        and(
          eq(venueAnnouncementsTable.placeId, placeId),
          eq(venueAnnouncementsTable.isHidden, false),
        ),
      )
      .orderBy(desc(venueAnnouncementsTable.isPinned), desc(venueAnnouncementsTable.createdAt));
    const baseUrl = `${req.protocol}://${req.get("host")}`;
    res.json({ announcements: announcements.map((a) => serializePublicVenueAnnouncement(a, baseUrl)) });
  },
);

/**
 * DELETE /venue-owner/me/announcements/:id
 */
router.delete(
  "/venue-owner/me/announcements/:id",
  requireUid,
  venueOwnerWriteLimit,
  async (req: Request, res: Response) => {
    const uid = req.uid!;
    const announcementId = parseInt(String(req.params["id"] ?? ""), 10);
    if (isNaN(announcementId)) {
      res.status(400).json({ message: "Invalid announcement id" });
      return;
    }

    const access = await requireVenueAccess(req, res, ["owner", "manager", "editor"]);
    if (!access) return;
    const [existing] = await db
      .select({ id: venueAnnouncementsTable.id })
      .from(venueAnnouncementsTable)
      .where(
        and(
          eq(venueAnnouncementsTable.id, announcementId),
          eq(venueAnnouncementsTable.placeId, access.placeId),
        ),
      )
      .limit(1);
    if (!existing) {
      res.status(404).json({ message: "Announcement not found or not owned by you" });
      return;
    }

    await db.delete(venueAnnouncementsTable).where(
      and(
        eq(venueAnnouncementsTable.id, announcementId),
        eq(venueAnnouncementsTable.placeId, access.placeId),
      ),
    );
    res.json({ success: true });
  },
);

// ---------------------------------------------------------------------------
// Phase 2 — Map layer endpoint
// ---------------------------------------------------------------------------

/**
 * GET /api/hubs/venue-owners
 * Returns approved+verified venue owner locations as a GeoJSON-style points
 * array suitable for the map layer. Includes flags for active rewards/events.
 */
router.get(
  "/hubs/venue-owners",
  requireUid,
  venueOwnerReadLimit,
  async (_req: Request, res: Response) => {
    const now = new Date();

    const profiles = await db
      .select()
      .from(venueOwnerProfilesTable)
      .where(
        and(
          eq(venueOwnerProfilesTable.isApproved, true),
          eq(venueOwnerProfilesTable.isVerified, true),
          eq(venueOwnerProfilesTable.applicationStatus, ACTIVE_VENUE_APPLICATION_STATUS),
        ),
      );

    const points = await Promise.all(
      profiles.map(async (p) => {
        const venueType = p.venueType ?? "other";
        if (p.venueTypeSource === "unclassified") {
          // Keep the first map load fast. The regular map poll picks up the
          // persisted suggestion; the conditional update protects manual edits.
          void lookupGoogleVenueType(p.placeId).then(async (suggested) => {
            if (suggested === null) return;
            await db.update(venueOwnerProfilesTable)
              .set({ venueType: suggested, venueTypeSource: "google" })
              .where(and(eq(venueOwnerProfilesTable.id, p.id), eq(venueOwnerProfilesTable.venueTypeSource, "unclassified")));
          }).catch((error) => logger.warn({ error, placeId: p.placeId }, "Venue category suggestion could not be saved"));
        }
        // Check for active reward
        const activeRewards = await db
          .select({ id: venueRewardsTable.id })
          .from(venueRewardsTable)
          .where(
            and(
              eq(venueRewardsTable.placeId, p.placeId),
              eq(venueRewardsTable.status, "active"),
              lt(venueRewardsTable.startDate, now),
              gte(venueRewardsTable.endDate, now),
            ),
          )
          .limit(1);

        // Check for upcoming events
        const upcomingEvents = await db
          .select({ id: venueEventsTable.id })
          .from(venueEventsTable)
          .where(
            and(
              eq(venueEventsTable.placeId, p.placeId),
              eq(venueEventsTable.isPublished, true),
              gte(venueEventsTable.startsAt, now),
            ),
          )
          .limit(1);

        return {
          placeId: p.placeId,
          placeName: p.placeName,
          businessName: p.businessName,
          venueType,
          tagline: p.tagline,
          logoUrl: p.logoUrl,
          lat: p.lat ? parseFloat(p.lat) : null,
          lng: p.lng ? parseFloat(p.lng) : null,
          hasActiveReward: activeRewards.length > 0,
          hasUpcomingEvent: upcomingEvents.length > 0,
        };
      }),
    );

    // Filter out venues without valid coordinates
    const validPoints = points.filter((p) => p.lat !== null && p.lng !== null);
    res.json({ venues: validPoints });
  },
);

// ---------------------------------------------------------------------------
// Phase 5 — Owner Dashboard Analytics
// ---------------------------------------------------------------------------

/**
 * GET /venue-owner/me/dashboard
 * Returns:
 *   - check-in trend for the last 30 days (daily buckets)
 *   - top 5 visitors this month
 *   - RSVP counts per event
 *   - active reward status
 */
router.get(
  "/venue-owner/me/dashboard",
  requireUid,
  venueOwnerReadLimit,
  async (req: Request, res: Response) => {
    const access = await requireVenueAccess(req, res, ["owner", "manager"], "An approved manager membership is required");
    if (!access) return;
    const [ownerProfile] = await db
      .select()
      .from(venueOwnerProfilesTable)
      .where(eq(venueOwnerProfilesTable.id, access.profileId))
      .limit(1);

    if (!ownerProfile) {
      res.status(403).json({ message: "Approved venue profile required" });
      return;
    }

    const placeId = access.placeId;
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    // Check-in trend — group by day (last 30 days)
    const trendRows = await db
      .select({
        day: sql<string>`DATE(${hubCheckinsTable.createdAt})`,
        count: count(hubCheckinsTable.id),
      })
      .from(hubCheckinsTable)
      .where(
        and(
          eq(hubCheckinsTable.placeId, placeId),
          gte(hubCheckinsTable.createdAt, thirtyDaysAgo),
        ),
      )
      .groupBy(sql`DATE(${hubCheckinsTable.createdAt})`)
      .orderBy(sql`DATE(${hubCheckinsTable.createdAt})`);

    // Top 5 visitors this month — QR-verified only so proximity-only detections
    // don't inflate the dashboard ranking shown to venue owners.
    const topVisitors = await db
      .select({
        userUid: hubCheckinsTable.userUid,
        checkinCount: count(hubCheckinsTable.id),
      })
      .from(hubCheckinsTable)
      .where(
        and(
          eq(hubCheckinsTable.placeId, placeId),
          gte(hubCheckinsTable.createdAt, monthStart),
          inArray(hubCheckinsTable.source, ["qr_verified", "open_location"]),
        ),
      )
      .groupBy(hubCheckinsTable.userUid)
      .orderBy(desc(count(hubCheckinsTable.id)))
      .limit(5);

    // Fetch display names for top visitors
    const topVisitorUids = topVisitors.map((v) => v.userUid);
    const visitorProfiles =
      topVisitorUids.length > 0
        ? await db
            .select({ uid: profilesTable.uid, displayName: profilesTable.displayName, photoUrl: profilesTable.photoUrl })
            .from(profilesTable)
            .where(inArray(profilesTable.uid, topVisitorUids))
        : [];
    const profileMap = Object.fromEntries(visitorProfiles.map((p) => [p.uid, p]));

    const topVisitorsEnriched = topVisitors.map((v) => ({
      userUid: v.userUid,
      displayName: profileMap[v.userUid]?.displayName ?? "Unknown",
      photoUrl: profileMap[v.userUid]?.photoUrl ?? null,
      checkinCount: Number(v.checkinCount),
    }));

    // RSVP counts per upcoming event
    const upcomingEvents = await db
      .select()
      .from(venueEventsTable)
      .where(
        and(
          eq(venueEventsTable.placeId, placeId),
          gte(venueEventsTable.startsAt, now),
          eq(venueEventsTable.isPublished, true),
        ),
      )
      .orderBy(venueEventsTable.startsAt);

    const eventRsvpCounts = await Promise.all(
      upcomingEvents.map(async (e) => {
        const rsvpRows = await db
          .select({ status: venueEventRsvpsTable.status, cnt: count(venueEventRsvpsTable.id) })
          .from(venueEventRsvpsTable)
          .where(eq(venueEventRsvpsTable.eventId, e.id))
          .groupBy(venueEventRsvpsTable.status);

        const going = rsvpRows.find((r) => r.status === "going")?.cnt ?? 0;
        const maybe = rsvpRows.find((r) => r.status === "maybe")?.cnt ?? 0;

        return {
          eventId: e.id,
          title: e.title,
          startsAt: e.startsAt,
          going: Number(going),
          maybe: Number(maybe),
        };
      }),
    );

    // Active reward
    const [activeReward] = await db
      .select()
      .from(venueRewardsTable)
      .where(
        and(
          eq(venueRewardsTable.placeId, placeId),
          eq(venueRewardsTable.status, "active"),
          lt(venueRewardsTable.startDate, now),
          gte(venueRewardsTable.endDate, now),
        ),
      )
      .limit(1);

    res.json({
      placeId,
      placeName: ownerProfile.placeName,
      businessName: ownerProfile.businessName,
      checkInTrend: trendRows.map((r) => ({ day: r.day, count: Number(r.count) })),
      topVisitors: topVisitorsEnriched,
      eventRsvpCounts,
      activeReward: activeReward ?? null,
    });
  },
);

// ---------------------------------------------------------------------------
// GET /venue-owner/me/qr
// Returns the authenticated venue owner's QR token and check-in URL so the
// mobile app can display a scannable code identical to the web venue-manager.
// ---------------------------------------------------------------------------
router.get(
  "/venue-owner/me/qr",
  requireUid,
  venueOwnerReadLimit,
  async (req: Request, res: Response) => {
    const access = await requireVenueAccess(req, res, ["owner", "manager"], "An approved manager membership is required");
    if (!access) return;

    const [profile] = await db
      .select({ qrToken: venueOwnerProfilesTable.qrToken })
      .from(venueOwnerProfilesTable)
      .where(eq(venueOwnerProfilesTable.id, access.profileId))
      .limit(1);

    if (!profile) {
      res.status(404).json({ message: "Venue profile not found" });
      return;
    }

    // Auto-generate a token if one doesn't exist yet.
    let token = profile.qrToken;
    if (!token) {
      token = crypto.randomUUID();
      await db
        .update(venueOwnerProfilesTable)
        .set({ qrToken: token, updatedAt: new Date() })
        .where(eq(venueOwnerProfilesTable.id, access.profileId));
    }

    const baseUrl = `${req.protocol}://${req.get("host")}`;
    res.json({
      qrToken: token,
      qrUrl: `${baseUrl}/v/${access.placeId}?t=${token}`,
    });
  },
);

// ---------------------------------------------------------------------------
// GET /venue-owner/me/guests
// Ranked leaderboard of unique guests who have checked in at the owner's venue.
// Query params: period=all|month|week, search=<name>, limit, offset
// ---------------------------------------------------------------------------
router.get(
  "/venue-owner/me/guests",
  requireUid,
  venueOwnerReadLimit,
  async (req: Request, res: Response) => {
    const access = await requireVenueAccess(req, res, ["owner", "manager"], "An approved manager membership is required");
    if (!access) return;
    const placeId = access.placeId;

    const limit = Math.min(Number(req.query.limit) || 30, 100);
    const offset = Math.max(Number(req.query.offset) || 0, 0);

    const periodParam = req.query.period;
    const now = new Date();
    let sinceDate: Date | null = null;
    if (periodParam === "month") {
      sinceDate = new Date(now.getFullYear(), now.getMonth(), 1);
    } else if (periodParam === "week") {
      const dayOfWeek = now.getDay();
      sinceDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOfWeek);
    }

    const searchParam = typeof req.query.search === "string" ? req.query.search.trim() : "";

    const checkinWhere = sinceDate
      ? and(eq(hubCheckinsTable.placeId, placeId), gte(hubCheckinsTable.createdAt, sinceDate))
      : eq(hubCheckinsTable.placeId, placeId);

    const nameFilter = searchParam
      ? ilike(profilesTable.displayName, `%${searchParam}%`)
      : undefined;

    const fullWhere = nameFilter ? and(checkinWhere, nameFilter) : checkinWhere;

    const [guestRows, totalRows] = await Promise.all([
      db
        .select({
          uid: hubCheckinsTable.userUid,
          displayName: profilesTable.displayName,
          photoUrl: profilesTable.photoUrl,
          bio: profilesTable.bio,
          interests: profilesTable.interests,
          isPioneer: profilesTable.isPioneer,
          checkinCount: count(hubCheckinsTable.id),
          // Count of visits where the guest physically scanned the QR code.
          // Uses PostgreSQL's aggregate FILTER clause (ISO SQL:2003) which is
          // more readable and avoids CASE WHEN NULL-counting issues.
          qrVerifiedCount: sql<number>`CAST(COUNT(*) FILTER (WHERE hub_checkins.source = 'qr_verified') AS INTEGER)`,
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

    res.json({
      guests: guestRows.map((row, i) => ({
        rank: offset + i + 1,
        uid: row.uid,
        displayName: row.displayName ?? "Met member",
        photoUrl: row.photoUrl ?? null,
        bio: row.bio ?? null,
        interests: (row.interests as string[] | null) ?? [],
        isPioneer: row.isPioneer ?? false,
        checkinCount: Number(row.checkinCount),
        // Number of visits where the guest scanned the venue QR code.
        // Guests with qrVerifiedCount > 0 have confirmed physical presence.
        // Guests with qrVerifiedCount === 0 were detected via GPS/Bluetooth proximity only.
        qrVerifiedCount: Number(row.qrVerifiedCount),
        lastCheckinAt: row.lastCheckinAt,
      })),
      total: Number(totalRows[0]?.total ?? 0),
    });
  },
);

// ---------------------------------------------------------------------------
// POST /venue-owner/me/staff-invite
// Generates a one-time registration link the venue owner can share via
// mobile Share sheet, allowing a new staff member to join the team.
// ---------------------------------------------------------------------------
router.post(
  "/venue-owner/me/staff-invite",
  requireUid,
  venueOwnerWriteLimit,
  async (req: Request, res: Response) => {
    const access = await requireVenueAccess(
      req, res, ["owner"],
      "Only the venue owner can send staff invitations.",
    );
    if (!access) return;

    // When the owner hasn't yet claimed their Venue Manager account the legacy
    // access path returns businessId: 0. Resolve the real business record from
    // the venueBusinessesTable using the profile's ID so the token is stored
    // against the correct business.
    let businessId = access.businessId;
    if (access.legacy) {
      const [business] = await db
        .select({ id: venueBusinessesTable.id })
        .from(venueBusinessesTable)
        .where(eq(venueBusinessesTable.venueOwnerProfileId, access.profileId))
        .limit(1);
      if (!business) {
        res.status(409).json({
          message: "No venue business record found. Please contact support.",
        });
        return;
      }
      businessId = business.id;
    }

    const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
    const token = crypto.randomBytes(32).toString("base64url");
    const tokenHash = crypto.createHash("sha256").update(token).digest("base64url");

    await db.insert(venueManagerRegistrationTokensTable).values({
      businessId,
      tokenHash,
      expiresAt: new Date(Date.now() + INVITE_TTL_MS),
    });

    const baseUrl = `${req.protocol}://${req.get("host")}`;
    const registrationUrl = `${baseUrl}/venue-manager/register?token=${token}`;

    res.status(201).json({
      token,
      registrationUrl,
      expiresAt: new Date(Date.now() + INVITE_TTL_MS).toISOString(),
    });
  },
);

// ---------------------------------------------------------------------------
// GET /venue-owner/:placeId/qr-kit
// Returns a print-ready HTML page containing the venue's check-in QR code.
// No auth required — placeId is public and the QR encodes a public URL.
// ---------------------------------------------------------------------------
router.get(
  "/venue-owner/:placeId/qr-kit",
  async (req: Request, res: Response) => {
    const { placeId } = req.params as { placeId: string };
    const [profile] = await db
      .select({
        businessName: venueOwnerProfilesTable.businessName,
        placeName: venueOwnerProfilesTable.placeName,
      })
      .from(venueOwnerProfilesTable)
      .where(
        and(
          eq(venueOwnerProfilesTable.placeId, placeId),
          eq(venueOwnerProfilesTable.isApproved, true),
        ),
      )
      .limit(1);

    if (!profile) {
      res.status(404).json({ message: "Venue not found" });
      return;
    }

    const venueName = profile.businessName ?? profile.placeName ?? "Our Venue";
    const baseUrl = `${req.protocol}://${req.get("host")}`;
    const checkInUrl = `${baseUrl}/v/${placeId}`;
    const qrApiUrl = `https://chart.googleapis.com/chart?chs=400x400&cht=qr&chl=${encodeURIComponent(checkInUrl)}&choe=UTF-8&chld=H|2`;

    const safeName = venueName.replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <title>Check In at ${safeName}</title>
  <style>
    *{margin:0;padding:0;box-sizing:border-box}
    body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:#fff;display:flex;align-items:center;justify-content:center;min-height:100vh}
    .card{text-align:center;padding:40px;max-width:480px;width:100%}
    .logo{font-size:28px;font-weight:800;color:#FF385C;margin-bottom:8px;letter-spacing:-0.5px}
    .venue{font-size:24px;font-weight:700;color:#111;margin-bottom:4px}
    .sub{font-size:14px;color:#888;margin-bottom:32px}
    .qr{width:280px;height:280px;margin:0 auto 28px;display:block}
    .cta{font-size:20px;font-weight:700;color:#111;margin-bottom:8px}
    .desc{font-size:13px;color:#777;line-height:1.5}
    @media print{body{background:#fff}button{display:none}}
  </style>
</head>
<body>
  <div class="card">
    <div class="logo">Met</div>
    <div class="venue">${safeName}</div>
    <div class="sub">Scan to check in &amp; compete for the crown 👑</div>
    <img class="qr" src="${qrApiUrl}" alt="Check-in QR for ${safeName}" />
    <div class="cta">Scan &amp; check in</div>
    <div class="desc">Open your camera or the Met app,<br>scan this code to check in and earn rewards.</div>
  </div>
</body>
</html>`;

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(html);
  },
);

// ---------------------------------------------------------------------------
// Auto-expiry cron — Phase 1 Enhancement
// ---------------------------------------------------------------------------

/**
 * POST /venue-owner/expire-pending-claims
 * Cron endpoint (X-Cron-Secret required).
 * Expires stale applications older than 14 days. Records remain for audit
 * history, while expired place IDs become available for a future claim.
 */
router.post(
  "/venue-owner/expire-pending-claims",
  requireCronSecret,
  async (_req: Request, res: Response) => {
    const cutoff = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
    const expired = await db
      .select({
        id: venueOwnerProfilesTable.id,
        placeId: venueOwnerProfilesTable.placeId,
        applicationStatus: venueOwnerProfilesTable.applicationStatus,
      })
      .from(venueOwnerProfilesTable)
      .where(
        and(
          lt(venueOwnerProfilesTable.submittedAt, cutoff),
          sql`${venueOwnerProfilesTable.applicationStatus} IN ('submitted', 'under_review', 'resubmitted')`,
        ),
      );

    if (expired.length > 0) {
      const ids = expired.map((e) => e.id);
      await db
        .update(venueOwnerProfilesTable)
        .set({
          applicationStatus: "expired",
          expiredAt: new Date(),
          updatedAt: new Date(),
        })
        .where(inArray(venueOwnerProfilesTable.id, ids));
      await Promise.all(
        expired.map((application) =>
          appendApplicationHistory({
            venueOwnerProfileId: application.id,
            eventType: "expired",
            fromStatus: application.applicationStatus,
            toStatus: "expired",
            actorRole: "system",
            applicantMessage: "Application expired because it was not reviewed in time.",
          }),
        ),
      );
    }

    logger.info({ count: expired.length }, "Expired pending venue owner claims");
    res.json({ expired: expired.length, placeIds: expired.map((e) => e.placeId) });
  },
);

// ---------------------------------------------------------------------------
// Admin endpoints
// ---------------------------------------------------------------------------

/** Returns only state needed to choose the unlock or bootstrap screen. */
router.get(
  "/admin/venue-owner/setup",
  async (_req: Request, res: Response): Promise<void> => {
    const [credential] = await db
      .select({ id: venueAdminCredentialsTable.id })
      .from(venueAdminCredentialsTable)
      .limit(1);
    // Normal sign-in only needs the session secret; the bootstrap secret is
    // only required while setup (or recovery) is still pending.
    const sessionReady = Boolean(process.env["SESSION_SECRET"]);
    res.json({
      setupRequired: !credential,
      serverConfigured: credential ? sessionReady : sessionReady && Boolean(process.env["ADMIN_SECRET"]),
    });
  },
);

/**
 * First setup is guarded by the deployment-only bootstrap secret. It becomes
 * unavailable as soon as a credential exists.
 */
router.post(
  "/admin/venue-owner/setup",
  venueAdminAuthLimit,
  async (req: Request, res: Response): Promise<void> => {
    const parsed = z.object({
      bootstrapCode: z.string().min(1),
      password: z.string().min(12).max(256),
    }).safeParse(req.body);
    if (!process.env["SESSION_SECRET"] || !process.env["ADMIN_SECRET"]) {
      res.status(503).json({ message: "Venue Admin setup is not configured on the server." });
      return;
    }
    if (!parsed.success || !hasStrongPassword(parsed.data.password) ||
        !adminSecretsMatch(parsed.data.bootstrapCode, process.env["ADMIN_SECRET"])) {
      res.status(401).json({ message: "Setup could not be verified. Check the bootstrap code and password requirements." });
      return;
    }
    const [existing] = await db.select({ id: venueAdminCredentialsTable.id })
      .from(venueAdminCredentialsTable).limit(1);
    if (existing) {
      res.status(409).json({ message: "A Venue Admin password is already configured. Sign in or use the recovery form." });
      return;
    }
    const passwordHash = await hashAdminPassword(parsed.data.password);
    const [credential] = await db.insert(venueAdminCredentialsTable)
      .values({ passwordHash })
      .returning({ id: venueAdminCredentialsTable.id, sessionVersion: venueAdminCredentialsTable.sessionVersion });
    issueAdminSession(req, res, credential);
  },
);

/** Starts a session from the managed server-side password. */
router.post(
  "/admin/venue-owner/session",
  venueAdminAuthLimit,
  async (req: Request, res: Response): Promise<void> => {
    const schema = z.object({ password: z.string().min(1).max(256) });
    const parsed = schema.safeParse(req.body);
    if (!process.env["SESSION_SECRET"]) {
      res.status(503).json({ message: "Venue Admin sessions are not configured on the server." });
      return;
    }
    const [credential] = await db.select()
      .from(venueAdminCredentialsTable)
      .limit(1);
    if (!credential) {
      res.status(428).json({ message: "Venue Admin needs its first password set up before anyone can sign in." });
      return;
    }

    // Per-credential lockout check (independent of IP-based rate limiting).
    if (credential.lockedUntil && credential.lockedUntil > new Date()) {
      const retryAfterSec = Math.ceil((credential.lockedUntil.getTime() - Date.now()) / 1000);
      res.setHeader("Retry-After", String(retryAfterSec));
      res.status(429).json({
        message: "Too many failed sign-in attempts. The account is temporarily locked. Try again later.",
      });
      return;
    }

    if (!parsed.success || !(await verifyAdminPassword(parsed.data.password, credential.passwordHash))) {
      const attempts = (credential.failedLoginAttempts ?? 0) + 1;
      const lockedUntil = attempts >= MAX_FAILED_LOGIN_ATTEMPTS
        ? new Date(Date.now() + LOCKOUT_DURATION_MS)
        : null;
      await db.update(venueAdminCredentialsTable)
        .set({ failedLoginAttempts: attempts, lockedUntil, updatedAt: new Date() })
        .where(eq(venueAdminCredentialsTable.id, credential.id));
      res.status(401).json({ message: "Incorrect password. Try again or use password recovery." });
      return;
    }

    // Successful sign-in: clear the failure counter and issue a session.
    await db.update(venueAdminCredentialsTable)
      .set({ lastLoginAt: new Date(), failedLoginAttempts: 0, lockedUntil: null, updatedAt: new Date() })
      .where(eq(venueAdminCredentialsTable.id, credential.id));
    issueAdminSession(req, res, credential);
  },
);

/**
 * GET /admin/venue-owner/session
 */
router.get(
  "/admin/venue-owner/session",
  async (req: Request, res: Response): Promise<void> => {
    const session = await hasValidAdminSession(req);
    if (!session) {
      res.status(401).json({ message: "No active admin session" });
      return;
    }
    res.json({ authenticated: true, expiresAt: new Date(session.expiresAt).toISOString() });
  },
);

/**
 * DELETE /admin/venue-owner/session
 */
router.delete(
  "/admin/venue-owner/session",
  (req: Request, res: Response): void => {
    res.clearCookie(ADMIN_SESSION_COOKIE, adminSessionOptions(req));
    res.status(204).send();
  },
);

/** Authenticated password change. The session version rotation revokes all old cookies. */
router.post(
  "/admin/venue-owner/password",
  requireAdminSession,
  venueAdminAuthLimit,
  async (req: Request, res: Response): Promise<void> => {
    const parsed = z.object({
      currentPassword: z.string().min(1).max(256),
      newPassword: z.string().min(12).max(256),
    }).safeParse(req.body);
    if (!parsed.success || !hasStrongPassword(parsed.data.newPassword)) {
      res.status(400).json({ message: "Use a password with at least 12 characters, including upper-case, lower-case, and a number." });
      return;
    }
    const session = readAdminSession(req)!;
    const [credential] = await db.select().from(venueAdminCredentialsTable)
      .where(eq(venueAdminCredentialsTable.id, session.credentialId)).limit(1);
    if (!credential) {
      res.status(401).json({ message: "Your current password is incorrect." });
      return;
    }

    // Per-credential lockout check — same policy as the sign-in endpoint.
    if (credential.lockedUntil && credential.lockedUntil > new Date()) {
      const retryAfterSec = Math.ceil((credential.lockedUntil.getTime() - Date.now()) / 1000);
      res.setHeader("Retry-After", String(retryAfterSec));
      res.status(429).json({
        message: "Too many failed attempts. The account is temporarily locked. Try again later.",
      });
      return;
    }

    if (!(await verifyAdminPassword(parsed.data.currentPassword, credential.passwordHash))) {
      const attempts = (credential.failedLoginAttempts ?? 0) + 1;
      const lockedUntil = attempts >= MAX_FAILED_LOGIN_ATTEMPTS
        ? new Date(Date.now() + LOCKOUT_DURATION_MS)
        : null;
      await db.update(venueAdminCredentialsTable)
        .set({ failedLoginAttempts: attempts, lockedUntil, updatedAt: new Date() })
        .where(eq(venueAdminCredentialsTable.id, credential.id));
      res.status(401).json({ message: "Your current password is incorrect." });
      return;
    }

    const passwordHash = await hashAdminPassword(parsed.data.newPassword);
    const nextVersion = credential.sessionVersion + 1;
    await db.update(venueAdminCredentialsTable).set({
      passwordHash, sessionVersion: nextVersion, passwordChangedAt: new Date(),
      failedLoginAttempts: 0, lockedUntil: null, updatedAt: new Date(),
    }).where(eq(venueAdminCredentialsTable.id, credential.id));
    issueAdminSession(req, res, { id: credential.id, sessionVersion: nextVersion });
  },
);

/**
 * Emergency recovery remains deployment-secret protected rather than exposing
 * an unauthenticated reset channel with no configured delivery mechanism.
 */
router.post(
  "/admin/venue-owner/password/recover",
  venueAdminAuthLimit,
  async (req: Request, res: Response): Promise<void> => {
    const parsed = z.object({
      bootstrapCode: z.string().min(1),
      newPassword: z.string().min(12).max(256),
    }).safeParse(req.body);
    const bootstrapSecret = process.env["ADMIN_SECRET"];
    if (!bootstrapSecret) {
      res.status(503).json({ message: "Password recovery is not configured on the server." });
      return;
    }
    if (!parsed.success || !hasStrongPassword(parsed.data.newPassword) ||
        !adminSecretsMatch(parsed.data.bootstrapCode, bootstrapSecret)) {
      res.status(401).json({ message: "Recovery could not be verified. Check the recovery code and password requirements." });
      return;
    }
    const [credential] = await db.select().from(venueAdminCredentialsTable).limit(1);
    if (!credential) {
      res.status(428).json({ message: "Set up the first Venue Admin password before using recovery." });
      return;
    }
    const passwordHash = await hashAdminPassword(parsed.data.newPassword);
    await db.update(venueAdminCredentialsTable).set({
      passwordHash,
      sessionVersion: credential.sessionVersion + 1,
      passwordChangedAt: new Date(),
      updatedAt: new Date(),
    }).where(eq(venueAdminCredentialsTable.id, credential.id));
    res.status(204).send();
  },
);

/**
 * Applies a reviewer decision as a single conditional update plus an
 * append-only history row.
 *
 * The UPDATE carries its own `status IN (allowedFrom)` predicate, so two
 * reviewers acting on the same application race at the database rather than in
 * route code: the first decision matches, the second matches zero rows and is
 * reported as a conflict instead of silently overwriting a newer decision.
 */
type TransitionResult =
  | { ok: true; profile: typeof venueOwnerProfilesTable.$inferSelect; fromStatus: VenueApplicationStatus }
  | { ok: false; status: 404 | 409; message: string; currentStatus?: VenueApplicationStatus };

async function transitionApplication(input: {
  profileId: number;
  allowedFrom: readonly VenueApplicationStatus[];
  expectedStatus?: VenueApplicationStatus | undefined;
  toStatus: VenueApplicationStatus;
  eventType: HistoryEventType;
  patch: Partial<typeof venueOwnerProfilesTable.$inferInsert>;
  applicantMessage?: string | null;
  internalNote?: string | null;
  conflictMessage: string;
}): Promise<TransitionResult> {
  const [existing] = await db
    .select()
    .from(venueOwnerProfilesTable)
    .where(eq(venueOwnerProfilesTable.id, input.profileId))
    .limit(1);
  if (!existing) {
    return { ok: false, status: 404, message: "Application not found" };
  }

  const currentStatus = existing.applicationStatus as VenueApplicationStatus;

  // Optimistic concurrency: the reviewer decided while looking at a specific
  // state. If it moved underneath them, make them re-read before deciding.
  if (input.expectedStatus && input.expectedStatus !== currentStatus) {
    return {
      ok: false,
      status: 409,
      message: `This application changed to "${APPLICATION_STATUS_LABELS[currentStatus]}" while you were reviewing it. Refresh to see the latest decision.`,
      currentStatus,
    };
  }
  if (!input.allowedFrom.includes(currentStatus)) {
    return { ok: false, status: 409, message: input.conflictMessage, currentStatus };
  }

  const now = new Date();
  const updated = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(venueOwnerProfilesTable)
      .set({ ...input.patch, applicationStatus: input.toStatus, updatedAt: now })
      .where(
        and(
          eq(venueOwnerProfilesTable.id, input.profileId),
          inArray(venueOwnerProfilesTable.applicationStatus, [...input.allowedFrom]),
        ),
      )
      .returning();
    if (!row) return null;

    await appendApplicationHistory(
      {
        venueOwnerProfileId: row.id,
        eventType: input.eventType,
        fromStatus: currentStatus,
        toStatus: input.toStatus,
        actorRole: "admin",
        applicantMessage: input.applicantMessage ?? null,
        internalNote: input.internalNote ?? null,
      },
      tx,
    );
    return row;
  });

  if (!updated) {
    return { ok: false, status: 409, message: input.conflictMessage, currentStatus };
  }
  return { ok: true, profile: updated, fromStatus: currentStatus };
}

function parseProfileId(raw: unknown): number | null {
  const id = Number.parseInt(String(raw ?? ""), 10);
  return Number.isNaN(id) || id < 1 ? null : id;
}

async function notifyApplicant(
  req: Request,
  profile: typeof venueOwnerProfilesTable.$inferSelect,
  payload: { title: string; body: string; type: string },
): Promise<void> {
  try {
    const recipientUid = profile.applicationApplicantUid ?? profile.ownerUid;
    const [recipient] = await db
      .select({ pushToken: profilesTable.pushToken })
      .from(profilesTable)
      .where(eq(profilesTable.uid, recipientUid))
      .limit(1);
    const notificationPayload = {
      title: payload.title,
      body: payload.body,
      data: { type: payload.type, placeId: profile.placeId },
    };
    await recordNotificationForUser(recipientUid, notificationPayload).catch((error) => {
      req.log?.warn(
        { error, profileId: profile.id, recipientUid, type: payload.type },
        "Venue review notification could not be saved to the inbox",
      );
    });
    if (!recipient?.pushToken) {
      req.log?.info(
        { profileId: profile.id, recipientUid, type: payload.type },
        "Venue review notification skipped because no device token is registered",
      );
      return;
    }
    const delivery = await sendPushWithStatus(
      recipient.pushToken,
      notificationPayload,
      { persistInInbox: false },
    );
    if (!delivery.sent) {
      req.log?.warn(
        { profileId: profile.id, recipientUid, type: payload.type, reason: delivery.reason },
        "Venue review notification was not delivered",
      );
    }
  } catch {
    req.log?.warn(
      {
        profileId: profile.id,
        recipientUid: profile.applicationApplicantUid ?? profile.ownerUid,
        type: payload.type,
      },
      "Venue review notification could not be delivered",
    );
  }
}

/**
 * Generates a one-time registration token for the venue manager portal and
 * returns the full URL and token metadata. Returns null if the business record
 * doesn't exist yet or if VENUE_MANAGER_BASE_URL is not configured.
 */
async function createVenueManagerRegistrationUrl(
  profileId: number,
): Promise<{ url: string; tokenId: number; expiresAt: Date } | null> {
  const baseUrl = process.env["VENUE_MANAGER_BASE_URL"];
  if (!baseUrl) return null;

  const [business] = await db
    .select({ id: venueBusinessesTable.id })
    .from(venueBusinessesTable)
    .where(eq(venueBusinessesTable.venueOwnerProfileId, profileId))
    .limit(1);
  if (!business) return null;

  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("base64url");
  const existingDeadline = await getRegistrationDeadline(profileId);
  if (existingDeadline && existingDeadline <= new Date()) return null;
  const expiresAt = existingDeadline ?? new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
  const [token] = await db
    .insert(venueManagerRegistrationTokensTable)
    .values({ businessId: business.id, tokenHash, expiresAt })
    .returning({ id: venueManagerRegistrationTokensTable.id });
  if (!token) return null;

  return {
    url: `${baseUrl.replace(/\/$/, "")}/register?token=${rawToken}`,
    tokenId: token.id,
    expiresAt,
  };
}

const reviewNoteSchema = z.string().trim().min(1).max(1000);

const adminListQuerySchema = z.object({
  status: z.string().trim().optional(),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  search: z.string().trim().max(120).optional(),
  source: z.enum(["mobile", "web", "agent", "admin"]).optional(),
});

const adminQuickAddVenueSchema = z.object({
  placeId: z.string().trim().min(1).max(255),
  placeName: z.string().trim().min(1).max(255),
  businessName: z.string().trim().min(1).max(255),
  lat: z.coerce.number().finite().gte(-90).lte(90),
  lng: z.coerce.number().finite().gte(-180).lte(180),
  managementMode: z.enum(["invite_owner", "admin"]),
  contactName: z.string().trim().min(1).max(255).optional(),
  contactEmail: z.string().trim().email().max(255).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  venueType: z.enum(venueCategories).optional(),
}).superRefine((data, ctx) => {
  if (data.managementMode === "invite_owner" && (!data.contactName || !data.contactEmail)) {
    ctx.addIssue({ code: "custom", message: "Owner name and email are required when inviting an owner." });
  }
  if (data.managementMode === "admin" && (data.contactName || data.contactEmail)) {
    ctx.addIssue({ code: "custom", message: "Do not supply owner contact details for an admin-managed venue." });
  }
  if (data.placeId.startsWith("osm-")) {
    if (!/^osm-(?:node|way|relation)-\d+$/.test(data.placeId)) {
      ctx.addIssue({ code: "custom", message: "Invalid OpenStreetMap feature ID." });
    }
    if (data.managementMode !== "admin") {
      ctx.addIssue({ code: "custom", message: "OpenStreetMap attractions must be Met-managed." });
    }
  }
});

const adminManagedVenueUpdateSchema = z.object({
  businessName: z.string().trim().min(1).max(255).optional(),
  venueType: z.enum(venueCategories).optional(),
  tagline: z.string().trim().max(160).nullable().optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  phone: z.string().trim().max(60).nullable().optional(),
  websiteUrl: z.string().trim().max(2000).nullable().optional(),
  publicEmail: z.union([z.email().max(320), z.literal(""), z.null()]).optional(),
  coverPhotoUrl: z.string().trim().max(2000).nullable().optional(),
  logoUrl: z.string().trim().max(2000).nullable().optional(),
  openingHours: z.record(
    z.string(),
    z.union([
      z.object({
        open: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
        close: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
      }),
      z.null(),
    ]),
  ).nullable().optional(),
}).strict().superRefine((data, ctx) => {
  if (data.openingHours) {
    const days = new Set(["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]);
    for (const day of Object.keys(data.openingHours)) {
      if (!days.has(day)) ctx.addIssue({ code: "custom", message: `Unknown opening-hours day: ${day}` });
    }
  }
  for (const key of ["websiteUrl", "coverPhotoUrl", "logoUrl"] as const) {
    const value = data[key];
    if (!value) continue;
    if (key !== "websiteUrl" && value.startsWith("/api/storage/objects/")) continue;
    try {
      if (!["http:", "https:"].includes(new URL(value).protocol)) throw new Error("Invalid protocol");
    } catch {
      ctx.addIssue({ code: "custom", message: `${key} must be an http(s) URL.` });
    }
  }
});

function isAdminManagedVenue(profile: typeof venueOwnerProfilesTable.$inferSelect): boolean {
  return profile.applicationSource === "admin" &&
    profile.ownerUid.startsWith("admin-managed:") &&
    profile.applicationStatus === "approved" &&
    profile.isApproved;
}

async function loadAdminManagedVenue(profileId: number) {
  const [profile] = await db.select().from(venueOwnerProfilesTable)
    .where(eq(venueOwnerProfilesTable.id, profileId)).limit(1);
  return profile && isAdminManagedVenue(profile) ? profile : null;
}

function serializeAdminManagedVenue(profile: typeof venueOwnerProfilesTable.$inferSelect) {
  const { id, placeId, placeName, businessName, tagline, description, phone, websiteUrl,
    publicEmail, coverPhotoUrl, logoUrl, openingHours } = profile;
  const qrUrl = profile.qrToken
    ? `${process.env["APP_BASE_URL"] ?? "https://metapp.replit.app"}/v/${encodeURIComponent(placeId)}?t=${profile.qrToken}`
    : null;
  return { id, placeId, placeName, businessName, venueType: profile.venueType, qrUrl, tagline, description, phone, websiteUrl,
    publicEmail, coverPhotoUrl, logoUrl, openingHours };
}

/**
 * GET /admin/venue-owner/places/search
 * Protected Google Places search used by the admin quick-add flow.
 */
router.get(
  "/admin/venue-owner/places/search",
  requireAdminSession,
  venueOwnerPlaceSearchLimit,
  async (req: Request, res: Response): Promise<void> => {
    const query = typeof req.query["query"] === "string" ? req.query["query"].trim() : "";
    if (query.length < 2) {
      res.status(400).json({ message: "Enter at least two characters to search." });
      return;
    }
    try {
      res.json({ places: await searchGoogleVenues(query) });
    } catch (error) {
      req.log?.warn({ error }, "Admin venue search failed");
      res.status(503).json({ message: "Venue search is temporarily unavailable." });
    }
  },
);

/**
 * GET /admin/venue-owner/openstreetmap/attractions
 * Search notable OpenStreetMap tourist places for Met-managed listings.
 */
router.get(
  "/admin/venue-owner/openstreetmap/attractions",
  requireAdminSession,
  venueAdminOpenStreetMapSearchLimit,
  async (req: Request, res: Response): Promise<void> => {
    const parsed = ListAdminOpenStreetMapAttractionsQueryParams.safeParse({
      country: req.query["country"],
    });
    if (!parsed.success) {
      res.status(400).json({ message: "Choose one of the supported countries." });
      return;
    }

    const discovery = await discoverOpenStreetMapAttractions(parsed.data.country);
    if (discovery.source === "curated_fallback") {
      req.log?.warn(
        { error: discovery.upstreamError, country: parsed.data.country },
        "OpenStreetMap attraction search failed; serving curated fallback",
      );
    }
    const existing = discovery.attractions.length
      ? await db
        .select({ placeId: venueOwnerProfilesTable.placeId })
        .from(venueOwnerProfilesTable)
        .where(and(
          inArray(venueOwnerProfilesTable.placeId, discovery.attractions.map((item) => item.placeId)),
          ne(venueOwnerProfilesTable.applicationStatus, "withdrawn"),
          ne(venueOwnerProfilesTable.applicationStatus, "expired"),
        ))
      : [];
    const existingPlaceIds = new Set(existing.map((item) => item.placeId));
    const response = {
      country: parsed.data.country,
      attributionUrl: OPENSTREETMAP_ATTRIBUTION_URL,
      source: discovery.source,
      attractions: discovery.attractions.map((item) => ({
        ...item,
        alreadyAdded: existingPlaceIds.has(item.placeId),
      })),
    };
    res.json(ListAdminOpenStreetMapAttractionsResponse.parse(response));
  },
);

type UploadedApprovedAttractionPhoto = {
  url: string;
  objectPath: string;
};

type ApprovedAttractionPhotoAttempt =
  | { placeId: string; photo: UploadedApprovedAttractionPhoto }
  | { placeId: string; error: unknown };

class TouristAttractionImportConflictError extends Error {}

const APPROVED_ATTRACTION_PHOTO_MAX_BYTES = 2_500_000;
const APPROVED_ATTRACTION_PHOTO_HOSTS = new Set(["thumb.wikimedia.org", "upload.wikimedia.org"]);
const APPROVED_ATTRACTION_PHOTO_MAX_REDIRECTS = 3;

function isApprovedAttractionPhotoUrl(url: URL): boolean {
  return url.protocol === "https:" &&
    APPROVED_ATTRACTION_PHOTO_HOSTS.has(url.hostname) &&
    !url.username &&
    !url.password &&
    !url.port;
}

async function fetchApprovedAttractionPhoto(sourceUrl: URL) {
  let currentUrl = sourceUrl;
  const signal = AbortSignal.timeout(20_000);
  const redirectStatuses = new Set([301, 302, 303, 307, 308]);

  for (let redirectCount = 0; ; redirectCount += 1) {
    if (!isApprovedAttractionPhotoUrl(currentUrl)) {
      throw new Error("The approved photo source is not allowed.");
    }

    const response = await fetch(currentUrl, {
      headers: {
        "User-Agent": "Met Venue Admin (+https://met-app.org)",
        "Accept": "image/jpeg, image/png",
      },
      redirect: "manual",
      signal,
    });

    if (!redirectStatuses.has(response.status)) return response;

    const location = response.headers.get("location");
    await response.body?.cancel().catch(() => undefined);
    if (!location || redirectCount >= APPROVED_ATTRACTION_PHOTO_MAX_REDIRECTS) {
      throw new Error("The approved photo redirect is invalid or exceeds the redirect limit.");
    }

    let redirectUrl: URL;
    try {
      redirectUrl = new URL(location, currentUrl);
    } catch {
      throw new Error("The approved photo redirect is invalid.");
    }
    if (!isApprovedAttractionPhotoUrl(redirectUrl)) {
      throw new Error("The approved photo redirect target is not allowed.");
    }
    currentUrl = redirectUrl;
  }
}

function importedTouristAttractionDescription(
  attraction: TouristAttractionImportEntry,
): string {
  if (attraction.includeAttributionInDescription === false) {
    return attraction.description;
  }
  const { photo } = attraction;
  return [
    attraction.description,
    "This is a Met-managed visitor hotspot, not an official profile from the attraction operator.",
    `Information source: ${attraction.informationSourceUrl}`,
    ...(attraction.sourceUrl
      ? [
          `Location data © OpenStreetMap contributors (ODbL): ${OPENSTREETMAP_ATTRIBUTION_URL}`,
          `OpenStreetMap feature: ${attraction.sourceUrl}`,
        ]
      : []),
    `Photo: ${photo.artist}, Wikimedia Commons (${photo.license}). ${photo.sourceUrl}${photo.licenseUrl ? ` License: ${photo.licenseUrl}` : ""}`,
  ].join("\n\n");
}

async function uploadTouristAttractionPhoto(
  attraction: TouristAttractionImportEntry,
): Promise<UploadedApprovedAttractionPhoto> {
  const sourceUrl = new URL(attraction.photo.imageUrl);
  if (!isApprovedAttractionPhotoUrl(sourceUrl)) {
    throw new Error("The approved photo source is not allowed.");
  }

  const response = await fetchApprovedAttractionPhoto(sourceUrl);
  const finalUrl = new URL(response.url);
  const contentType = getSupportedImageContentType(response.headers.get("content-type"));
  if (
    !response.ok ||
    !isApprovedAttractionPhotoUrl(finalUrl) ||
    !contentType
  ) {
    throw new Error(`Wikimedia photo fetch failed with HTTP ${response.status}.`);
  }

  const contentLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > APPROVED_ATTRACTION_PHOTO_MAX_BYTES) {
    throw new Error("The approved photo is larger than the upload limit.");
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (
    bytes.length === 0 ||
    bytes.length > APPROVED_ATTRACTION_PHOTO_MAX_BYTES ||
    !imageMagicMatchesContentType(bytes.subarray(0, 16), contentType)
  ) {
    throw new Error("The approved photo did not pass image validation.");
  }

  const fileExtension = contentType === "image/png" ? "png" : "jpg";
  const objectPath =
    `venue-profile-photos/admin-managed-attractions/${attraction.placeId}/cover-${crypto.randomUUID()}.${fileExtension}`;
  const bucket = adminStorage().bucket();
  const file = bucket.file(objectPath);
  const sourceMetadata = {
    sourceUrl: attraction.photo.sourceUrl,
    artist: attraction.photo.artist,
    license: attraction.photo.license,
    licenseUrl: attraction.photo.licenseUrl ?? "Public domain",
  };

  await file.save(bytes, {
    contentType,
    resumable: false,
    metadata: {
      cacheControl: "public, max-age=31536000",
      metadata: sourceMetadata,
    },
  });

  try {
    await file.makePublic();
    return {
      url: `https://storage.googleapis.com/${bucket.name}/${objectPath}`,
      objectPath,
    };
  } catch {
    const token = crypto.randomUUID();
    try {
      await file.setMetadata({
        cacheControl: "public, max-age=31536000",
        metadata: {
          ...sourceMetadata,
          firebaseStorageDownloadTokens: token,
        },
      });
    } catch (error) {
      await file.delete({ ignoreNotFound: true }).catch(() => undefined);
      throw error;
    }
    return {
      url:
        `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/` +
        `${encodeURIComponent(objectPath)}?alt=media&token=${token}`,
      objectPath,
    };
  }
}

async function deleteApprovedAttractionPhotos(
  objectPaths: string[],
  req: Request,
): Promise<void> {
  const bucket = adminStorage().bucket();
  await Promise.all(objectPaths.map(async (objectPath) => {
    try {
      await bucket.file(objectPath).delete({ ignoreNotFound: true });
    } catch (error) {
      req.log?.warn({ error, objectPath }, "Could not clean up an unused attraction photo");
    }
  }));
}

async function importTouristAttractionCollection(
  req: Request,
  res: Response,
  attractions: readonly TouristAttractionImportEntry[],
  collection: "approved_shortlist" | "worldwide_catalog" | "additional_worldwide_catalog",
): Promise<void> {
    const isWorldCatalog = collection !== "approved_shortlist";
    const placeIds = attractions.map((item) => item.placeId);
    const existingRows = await db
      .select()
      .from(venueOwnerProfilesTable)
      .where(inArray(venueOwnerProfilesTable.placeId, placeIds));
    const activeRows = existingRows.filter(
      (profile) => !["withdrawn", "expired"].includes(profile.applicationStatus),
    );
    const conflicts = activeRows.filter((profile) => !isAdminManagedVenue(profile));
    if (conflicts.length > 0) {
      res.status(409).json({
        message: "One or more attraction places are not active Met-managed listings. No records were changed.",
      });
      return;
    }

    const activeByPlaceId = new Map(activeRows.map((profile) => [profile.placeId, profile]));
    const photosNeeded = attractions.filter(
      (attraction) => !activeByPlaceId.get(attraction.placeId)?.coverPhotoUrl?.trim(),
    );
    const attempts = await mapInBatches(
      photosNeeded,
      4,
      async (attraction): Promise<ApprovedAttractionPhotoAttempt> => {
        try {
          return {
            placeId: attraction.placeId,
            photo: await uploadTouristAttractionPhoto(attraction),
          };
        } catch (error) {
          req.log?.error({ error, placeId: attraction.placeId }, "Tourist attraction photo upload failed");
          return { placeId: attraction.placeId, error };
        }
      },
    );
    const uploadedPhotos = attempts.flatMap((attempt) =>
      "photo" in attempt ? [{ placeId: attempt.placeId, ...attempt.photo }] : [],
    );
    const failedPlaceIds = new Set(
      attempts.flatMap((attempt) => "error" in attempt ? [attempt.placeId] : []),
    );
    if (failedPlaceIds.size > 0) {
      await deleteApprovedAttractionPhotos(
        uploadedPhotos.map((photo) => photo.objectPath),
        req,
      );
      const failedAttraction = attractions.find((item) =>
        failedPlaceIds.has(item.placeId),
      );
      res.status(502).json({
        message: `Could not upload the photo for ${failedAttraction?.placeName ?? "an attraction"}. No venue records were changed.`,
      });
      return;
    }

    const uploadedByPlaceId = new Map(uploadedPhotos.map((photo) => [photo.placeId, photo]));
    let transactionCommitted = false;
    try {
      const result = await db.transaction(async (tx) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(2038615011::bigint)`);
        const currentRows = await tx
          .select()
          .from(venueOwnerProfilesTable)
          .where(inArray(venueOwnerProfilesTable.placeId, placeIds));
        const currentActiveRows = currentRows.filter(
          (profile) => !["withdrawn", "expired"].includes(profile.applicationStatus),
        );
        if (currentActiveRows.some((profile) => !isAdminManagedVenue(profile))) {
          throw new TouristAttractionImportConflictError(
          "An attraction place is no longer an admin-managed listing.",
          );
        }

        const currentByPlaceId = new Map(currentActiveRows.map((profile) => [profile.placeId, profile]));
        const results: Array<{
          placeId: string;
          placeName: string;
          action: "added" | "updated";
          photoUploaded: boolean;
        }> = [];
        const usedPhotoPaths = new Set<string>();
        let added = 0;
        let updated = 0;

        for (const attraction of attractions) {
          const current = currentByPlaceId.get(attraction.placeId);
          const uploaded = uploadedByPlaceId.get(attraction.placeId);
          const coverPhotoUrl = current?.coverPhotoUrl?.trim() || uploaded?.url;
          if (!coverPhotoUrl) {
            throw new Error(`No cover photo is available for ${attraction.placeName}.`);
          }
          const photoUploaded = Boolean(uploaded && coverPhotoUrl === uploaded.url);
          if (photoUploaded) usedPhotoPaths.add(uploaded!.objectPath);
          const description = importedTouristAttractionDescription(attraction);
          const now = new Date();

          if (current) {
            const [profile] = await tx
              .update(venueOwnerProfilesTable)
              .set({
                tagline: attraction.tagline,
                description,
                venueType: attraction.venueType,
                venueTypeSource: "manual",
                coverPhotoUrl,
                websiteUrl: current.websiteUrl?.trim() || attraction.websiteUrl || null,
                updatedAt: now,
              })
              .where(and(
                eq(venueOwnerProfilesTable.id, current.id),
                eq(venueOwnerProfilesTable.ownerUid, current.ownerUid),
                eq(venueOwnerProfilesTable.applicationStatus, "approved"),
              ))
              .returning({ id: venueOwnerProfilesTable.id });
            if (!profile) {
              throw new TouristAttractionImportConflictError(
                `${attraction.placeName} changed while the import was running.`,
              );
            }
            await appendApplicationHistory({
              venueOwnerProfileId: current.id,
              eventType: "review_note_added",
              actorRole: "admin",
              internalNote: isWorldCatalog
                ? "Enriched the Met-managed world attraction listing; photo credits and license details are recorded in admin history and storage metadata."
                : "Enriched the Met-managed tourist attraction listing and added source attributions.",
              metadata: {
                approvedTouristAttractionImport: collection === "approved_shortlist",
                worldTouristAttractionImport: isWorldCatalog,
                additionalWorldTouristAttractionImport: collection === "additional_worldwide_catalog",
                touristAttractionImport: collection,
                informationSourceUrl: attraction.informationSourceUrl,
                websiteUrl: attraction.websiteUrl ?? null,
                photoSourceUrl: attraction.photo.sourceUrl,
                photoArtist: attraction.photo.artist,
                photoLicense: attraction.photo.license,
                photoLicenseUrl: attraction.photo.licenseUrl,
              },
            }, tx);
            updated += 1;
            results.push({
              placeId: attraction.placeId,
              placeName: attraction.placeName,
              action: "updated",
              photoUploaded,
            });
            continue;
          }

          const ownerUid = `admin-managed:${crypto.randomUUID()}`;
          const [created] = await tx
            .insert(venueOwnerProfilesTable)
            .values({
              ownerUid,
              placeId: attraction.placeId,
              placeName: attraction.placeName,
              businessName: attraction.placeName,
              venueType: attraction.venueType,
              venueTypeSource: "manual",
              tagline: attraction.tagline,
              description,
              coverPhotoUrl,
              websiteUrl: attraction.websiteUrl ?? null,
              lat: String(attraction.lat),
              lng: String(attraction.lng),
              contactEmail: null,
              contactName: null,
              applicationSource: "admin",
              applicationStatus: "approved",
              submittedAt: now,
              reviewedAt: now,
              approvedAt: now,
              isApproved: true,
              isVerified: true,
              qrToken: crypto.randomUUID(),
            })
            .returning();
          if (!created) throw new Error(`Failed to add ${attraction.placeName}.`);

          await appendApplicationHistory({
            venueOwnerProfileId: created.id,
            eventType: "approved",
            toStatus: "approved",
            actorRole: "admin",
            internalNote: isWorldCatalog
              ? "Added as a Met-managed world attraction. Photo credits and license details are recorded in admin history and storage metadata."
              : "Added as a Met-managed tourist attraction with linked information and photo attributions.",
            metadata: {
              approvedTouristAttractionImport: collection === "approved_shortlist",
              worldTouristAttractionImport: isWorldCatalog,
              additionalWorldTouristAttractionImport: collection === "additional_worldwide_catalog",
              touristAttractionImport: collection,
              informationSourceUrl: attraction.informationSourceUrl,
              websiteUrl: attraction.websiteUrl ?? null,
              photoSourceUrl: attraction.photo.sourceUrl,
              photoArtist: attraction.photo.artist,
              photoLicense: attraction.photo.license,
              photoLicenseUrl: attraction.photo.licenseUrl,
            },
          }, tx);
          const [business] = await tx
            .insert(venueBusinessesTable)
            .values({
              venueOwnerProfileId: created.id,
              placeId: created.placeId,
              legalName: created.businessName,
              createdByUid: ownerUid,
            })
            .returning({ id: venueBusinessesTable.id });
          if (!business) throw new Error(`Failed to create the map listing for ${attraction.placeName}.`);

          added += 1;
          results.push({
            placeId: attraction.placeId,
            placeName: attraction.placeName,
            action: "added",
            photoUploaded,
          });
        }

        return {
          response: {
            total: results.length,
            added,
            updated,
            photosUploaded: results.filter((item) => item.photoUploaded).length,
            results,
          },
          usedPhotoPaths: [...usedPhotoPaths],
        };
      });

      transactionCommitted = true;
      const usedPaths = new Set(result.usedPhotoPaths);
      await deleteApprovedAttractionPhotos(
        uploadedPhotos
          .filter((photo) => !usedPaths.has(photo.objectPath))
          .map((photo) => photo.objectPath),
        req,
      );
      res.json(ImportApprovedTouristAttractionsResponse.parse(result.response));
    } catch (error) {
      if (!transactionCommitted) {
        await deleteApprovedAttractionPhotos(
          uploadedPhotos.map((photo) => photo.objectPath),
          req,
        );
      }
      if (error instanceof TouristAttractionImportConflictError || isUniqueViolation(error)) {
        res.status(409).json({
          message: "An attraction place changed during import. No venue records were changed; reload and retry.",
        });
        return;
      }
      req.log?.error({ error }, "Approved tourist attraction import failed");
      res.status(503).json({
        message: "The attraction shortlist could not be saved. No venue records were changed.",
      });
    }
}

router.post(
  "/admin/venue-owner/openstreetmap/attractions/import-approved",
  requireAdminSession,
  venueAdminOpenStreetMapSearchLimit,
  async (req: Request, res: Response): Promise<void> => {
    await importTouristAttractionCollection(req, res, APPROVED_TOURIST_ATTRACTIONS, "approved_shortlist");
  },
);

router.post(
  "/admin/venue-owner/tourist-attractions/import-world",
  requireAdminSession,
  venueAdminOpenStreetMapSearchLimit,
  async (req: Request, res: Response): Promise<void> => {
    await importTouristAttractionCollection(req, res, WORLD_TOURIST_ATTRACTIONS, "worldwide_catalog");
  },
);

router.post(
  "/admin/venue-owner/tourist-attractions/import-additional-world",
  requireAdminSession,
  venueAdminOpenStreetMapSearchLimit,
  async (req: Request, res: Response): Promise<void> => {
    await importTouristAttractionCollection(
      req,
      res,
      ADDITIONAL_WORLD_TOURIST_ATTRACTIONS,
      "additional_worldwide_catalog",
    );
  },
);

/**
 * POST /admin/venue-owner/venues
 * Adds a Google venue directly to the map as approved+verified. An invited
 * venue receives an owner setup link; an admin-managed venue receives none.
 */
router.post(
  "/admin/venue-owner/venues",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const parsed = adminQuickAddVenueSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ message: parsed.error.issues[0]?.message ?? "Invalid venue details." });
      return;
    }
    const data = parsed.data;
    const adminManaged = data.managementMode === "admin";
    const osmSourceMatch = data.placeId.match(/^osm-(node|way|relation)-(\d+)$/);
    if (data.placeId.startsWith("osm-") && !osmSourceMatch) {
      res.status(400).json({ message: "Invalid OpenStreetMap feature ID." });
      return;
    }
    const osmSourceUrl = osmSourceMatch
      ? `https://www.openstreetmap.org/${osmSourceMatch[1]}/${osmSourceMatch[2]}`
      : null;
    const ownerUid = `${adminManaged ? "admin-managed" : "admin"}:${crypto.randomUUID()}`;
    const now = new Date();

    try {
      const profile = await db.transaction(async (tx) => {
        const [created] = await tx
          .insert(venueOwnerProfilesTable)
          .values({
            ownerUid,
            placeId: data.placeId,
            placeName: data.placeName,
            businessName: data.businessName,
            description: osmSourceUrl
              ? [
                "Met-managed visitor hotspot. This is not an official listing from the attraction operator.",
                `Location data © OpenStreetMap contributors (ODbL): ${OPENSTREETMAP_ATTRIBUTION_URL}`,
                `OpenStreetMap feature: ${osmSourceUrl}`,
              ].join("\n\n")
              : data.description ?? null,
            venueType: data.venueType ?? (osmSourceUrl ? "other" : undefined),
            venueTypeSource: data.venueType || osmSourceUrl ? "manual" : "unclassified",
            lat: String(data.lat),
            lng: String(data.lng),
            contactEmail: adminManaged ? null : data.contactEmail!.toLowerCase(),
            contactName: adminManaged ? null : data.contactName!,
            applicationSource: "admin",
            applicationStatus: "approved",
            submittedAt: now,
            reviewedAt: now,
            approvedAt: now,
            isApproved: true,
            isVerified: true,
            qrToken: crypto.randomUUID(),
          })
          .returning();
        if (!created) throw new Error("Failed to create venue profile");

        await appendApplicationHistory({
          venueOwnerProfileId: created.id,
          eventType: "approved",
          toStatus: "approved",
          actorRole: "admin",
          internalNote: "Venue added directly by an administrator.",
          metadata: { quickAdd: true, managementMode: data.managementMode },
        }, tx);

        const [business] = await tx
          .insert(venueBusinessesTable)
          .values({
            venueOwnerProfileId: created.id,
            placeId: created.placeId,
            legalName: created.businessName,
            createdByUid: ownerUid,
          })
          .returning();
        if (!business) throw new Error("Failed to create venue business");

        if (!adminManaged) {
          const [membership] = await tx
            .insert(venueMembershipsTable)
            .values({
              businessId: business.id,
              uid: ownerUid,
              role: "owner",
              status: "active",
              acceptedAt: now,
            })
            .returning();
          if (membership) {
            await tx.insert(venueMembershipAuditTable).values({
              businessId: business.id,
              membershipId: membership.id,
              eventType: "granted",
              subjectUid: ownerUid,
              toRole: "owner",
              toStatus: "active",
              metadata: JSON.stringify({ source: "admin_quick_add" }),
            });
          }
        }
        return created;
      });

      if (adminManaged) {
        res.status(201).json({
          profile: serializeApplicationProfile(profile),
          emailSent: false,
          emailError: null,
        });
        return;
      }

      const registrationLink = await createVenueManagerRegistrationUrl(profile.id);
      let emailSent = false;
      let emailError: "not_configured" | "gmail_connection_failed" | "delivery_failed" | null = null;
      let outreachLogId: number | null = null;
      if (!registrationLink) {
        emailError = "not_configured";
      } else {
        try {
          outreachLogId = await createVenueOutreachLog({
            venueOwnerProfileId: profile.id,
            registrationTokenId: registrationLink.tokenId,
            businessName: data.businessName,
            recipientEmail: data.contactEmail!,
            template: "registration",
            kind: "registration_invite",
            actorUid: adminActorUid(req),
          });
          const sendResult = await sendRegistrationLinkEmailWithResult({
            to: data.contactEmail!,
            businessName: data.businessName,
            registrationUrl: registrationLink.url,
            expiresAt: registrationLink.expiresAt,
            registrationDeadline: registrationLink.expiresAt,
          });
          emailSent = sendResult.emailSent;
          await finishVenueOutreachLog(
            outreachLogId,
            emailSent ? "sent" : "failed",
            sendResult.rfcMessageId,
            sendResult.gmailThreadId,
          );
          if (!emailSent) {
            await db.update(venueManagerRegistrationTokensTable)
              .set({ expiresAt: new Date() })
              .where(eq(venueManagerRegistrationTokensTable.id, registrationLink.tokenId));
          }
        } catch (error) {
          emailError = (error as { code?: string }).code === "GMAIL_AUTH"
            ? "gmail_connection_failed"
            : "delivery_failed";
          if (outreachLogId !== null) {
            await finishVenueOutreachLog(
              outreachLogId,
              gmailFailureStatus(error),
            );
          }
          req.log?.warn({ error, profileId: profile.id }, "Quick-add owner invitation failed");
        }
      }

      if (emailSent) {
        await recordVenueInvitation(profile.id);
        await appendApplicationHistory({
          venueOwnerProfileId: profile.id,
          eventType: "email_sent",
          actorRole: "admin",
          internalNote: "Owner invitation sent from admin quick-add.",
          metadata: {
            registrationLink: true,
            template: "registration",
            sentTo: data.contactEmail,
            ...(outreachLogId !== null ? { outreachLogId } : {}),
          },
        });
      }

      res.status(201).json({
        profile: serializeApplicationProfile(profile),
        emailSent,
        emailError,
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        res.status(409).json({ message: "This venue is already on the map or has an active application." });
        return;
      }
      throw error;
    }
  },
);

router.get(
  "/admin/venue-owner/venues/:id/management",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const id = parseProfileId(req.params["id"]);
    if (id === null) return void res.status(400).json({ message: "Invalid venue id." });
    const profile = await loadAdminManagedVenue(id);
    if (!profile) return void res.status(404).json({ message: "Admin-managed venue not found." });
    res.json({ profile: serializeAdminManagedVenue(profile) });
  },
);

router.patch(
  "/admin/venue-owner/venues/:id/management",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const id = parseProfileId(req.params["id"]);
    if (id === null) return void res.status(400).json({ message: "Invalid venue id." });
    const profile = await loadAdminManagedVenue(id);
    if (!profile) return void res.status(404).json({ message: "Admin-managed venue not found." });
    const parsed = adminManagedVenueUpdateSchema.safeParse(req.body ?? {});
    if (!parsed.success || !Object.keys(parsed.data).length) {
      return void res.status(400).json({ message: parsed.error?.issues[0]?.message ?? "Provide venue details to update." });
    }
    const [updated] = await db.update(venueOwnerProfilesTable)
      .set({ ...parsed.data, ...(parsed.data.venueType ? { venueTypeSource: "manual" as const } : {}), updatedAt: new Date() })
      .where(and(
        eq(venueOwnerProfilesTable.id, id),
        eq(venueOwnerProfilesTable.ownerUid, profile.ownerUid),
        eq(venueOwnerProfilesTable.applicationStatus, "approved"),
      ))
      .returning();
    if (!updated) return void res.status(404).json({ message: "Admin-managed venue not found." });
    await appendApplicationHistory({
      venueOwnerProfileId: id,
      eventType: "review_note_added",
      actorRole: "admin",
      internalNote: "Admin updated the venue's public listing.",
      metadata: { fields: Object.keys(parsed.data) },
    });
    res.json({ profile: serializeAdminManagedVenue(updated) });
  },
);

// Content on admin-run venues uses the same rows as invited-owner content, but
// never accepts a placeId or ownerUid from the caller. Manager sessions do not
// grant access to these routes.
const adminContentText = (max: number) => z.string().trim().min(1).max(max);
const adminContentDate = z.iso.datetime({ offset: true }).transform((value) => new Date(value));
const adminContentPhoto = z.string().max(2000).refine((value) => {
  if (value.startsWith("/api/storage/objects/")) return true;
  try { return ["http:", "https:"].includes(new URL(value).protocol); }
  catch { return false; }
}, "Image must be an http(s) URL or an uploaded storage path.");
const adminContentImage = adminContentPhoto.nullable();
const adminEventInput = z.object({
  title: adminContentText(120),
  startsAt: adminContentDate,
  endsAt: adminContentDate.nullable().optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  welcomeNote: z.string().trim().max(300).nullable().optional(),
  imageUrl: adminContentImage.optional(),
  galleryPhotos: z.array(adminContentPhoto).max(EVENT_PHOTO_MAX_COUNT).optional(),
  capacityLimit: z.number().int().positive().nullable().optional(),
  isPublished: z.boolean().optional(),
}).strict();
const adminRewardInput = z.object({
  title: adminContentText(120),
  prizeDescription: adminContentText(200),
  description: z.string().trim().max(2000).nullable().optional(),
  rewardType: z.enum(["free_drink", "discount", "experience", "custom"]).optional(),
  status: z.enum(["draft", "active"]).optional(),
  startDate: adminContentDate,
  endDate: adminContentDate,
  venueTimezone: adminContentText(100).optional(),
}).strict();
const adminAnnouncementInput = z.object({
  title: adminContentText(120),
  body: adminContentText(2000),
  imageUrl: adminContentImage.optional(),
  isPinned: z.boolean().optional(),
  isHidden: z.boolean().optional(),
}).strict();

function adminContentId(value: unknown): number | null {
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

async function adminContentVenue(req: Request, res: Response) {
  const id = adminContentId(req.params["id"]);
  if (id === null) {
    res.status(400).json({ message: "Invalid venue id." });
    return null;
  }
  const profile = await loadAdminManagedVenue(id);
  if (!profile) res.status(404).json({ message: "Admin-managed venue not found." });
  return profile;
}

function adminContentBody<T extends z.ZodType>(schema: T, req: Request, res: Response): z.output<T> | null {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success || !Object.keys(parsed.data as object).length) {
    res.status(400).json({ message: parsed.error?.issues[0]?.message ?? "Provide content to update." });
    return null;
  }
  return parsed.data;
}

const adminContentBase = "/admin/venue-owner/venues/:id";
const adminImageStorage = new ObjectStorageService();
const ADMIN_IMAGE_TOKEN_TTL_MS = 30 * 60 * 1000;
const adminImagePath = /^\/objects\/uploads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function adminImageSignature(path: string, venueId: number, session: AdminSession, expiry: number): string {
  return crypto.createHmac("sha256", process.env["SESSION_SECRET"]!)
    .update(`${path}:${venueId}:${session.credentialId}:${session.sessionVersion}:${expiry}`)
    .digest("hex");
}

router.post(`${adminContentBase}/images/upload`, requireAdminSession, async (req, res): Promise<void> => {
  const profile = await adminContentVenue(req, res);
  if (!profile) return;
  const parsed = PrepareAdminManagedImageBody.safeParse(req.body);
  if (!parsed.success) return void res.status(400).json({ message: "Only JPEG, PNG, WebP, or GIF images are allowed." });
  const uploadURL = await adminImageStorage.getObjectEntityUploadURL(parsed.data.contentType);
  const objectPath = adminImageStorage.normalizeObjectEntityPath(uploadURL);
  const session = readAdminSession(req)!;
  const expiry = Date.now() + ADMIN_IMAGE_TOKEN_TTL_MS;
  res.json(PrepareAdminManagedImageResponse.parse({
    uploadURL, objectPath,
    confirmationToken: `${expiry}.${adminImageSignature(objectPath, profile.id, session, expiry)}`,
  }));
});

router.post(`${adminContentBase}/images/confirm`, requireAdminSession, async (req, res): Promise<void> => {
  const profile = await adminContentVenue(req, res);
  if (!profile) return;
  const parsed = ConfirmAdminManagedImageBody.safeParse(req.body);
  if (!parsed.success || !adminImagePath.test(parsed.data.objectPath)) {
    return void res.status(400).json({ message: "Invalid upload confirmation." });
  }
  const { objectPath, confirmationToken } = parsed.data;
  const [expiryRaw, signature] = confirmationToken.split(".");
  const expiry = Number(expiryRaw);
  if (!Number.isSafeInteger(expiry) || expiry <= Date.now() || expiry > Date.now() + ADMIN_IMAGE_TOKEN_TTL_MS ||
    !signature || !/^[0-9a-f]{64}$/.test(signature)) {
    return void res.status(400).json({ message: "Upload confirmation expired or invalid. Please upload again." });
  }
  const expected = adminImageSignature(objectPath, profile.id, readAdminSession(req)!, expiry);
  if (!crypto.timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(expected, "hex"))) {
    return void res.status(400).json({ message: "This upload does not belong to the selected venue." });
  }
  let file;
  try {
    file = await adminImageStorage.getObjectEntityFile(objectPath);
  } catch {
    return void res.status(404).json({ message: "Uploaded file not found. Please upload again." });
  }
  const bytes = await adminImageStorage.getObjectMagicBytes(file, 16);
  if (!isAllowedImageMagicBytes(bytes)) {
    await file.delete().catch(() => undefined);
    return void res.status(422).json({ message: "File does not appear to be an image. Use JPEG, PNG, WebP, or GIF." });
  }
  res.json(ConfirmAdminManagedImageResponse.parse({ url: `/api/storage${objectPath}` }));
});

router.get(`${adminContentBase}/events`, requireAdminSession, async (req, res): Promise<void> => {
  const profile = await adminContentVenue(req, res);
  if (!profile) return;
  const events = await db.select().from(venueEventsTable)
    .where(and(eq(venueEventsTable.placeId, profile.placeId), eq(venueEventsTable.ownerUid, profile.ownerUid)))
    .orderBy(desc(venueEventsTable.startsAt));
  res.json({ events: events.map(({ ownerUid: _ownerUid, checkinTokenHash: _checkinTokenHash, checkinTokenEncrypted: _checkinTokenEncrypted, ...event }) => event) });
});
router.post(`${adminContentBase}/events`, requireAdminSession, async (req, res): Promise<void> => {
  const profile = await adminContentVenue(req, res);
  if (!profile) return;
  const data = adminContentBody(adminEventInput, req, res);
  if (!data) return;
  if (data.endsAt && data.endsAt <= data.startsAt) return void res.status(400).json({ message: "Event must end after it starts." });
  const galleryPhotos = data.galleryPhotos ?? (data.imageUrl ? [data.imageUrl] : []);
  const imageUrl = data.galleryPhotos !== undefined
    ? galleryPhotos[0] ?? null
    : data.imageUrl ?? null;
  const [created] = await db.insert(venueEventsTable).values({
    ...data, ownerUid: profile.ownerUid, placeId: profile.placeId,
    endsAt: data.endsAt ?? null, isPublished: data.isPublished ?? false,
    imageUrl,
    galleryPhotos,
    photosExpireAt: getEventPhotosExpireAt(
      data.startsAt,
      data.endsAt ?? null,
      Boolean(imageUrl || galleryPhotos.length),
    ),
  }).returning();
  const { ownerUid: _ownerUid, checkinTokenHash: _checkinTokenHash, checkinTokenEncrypted: _checkinTokenEncrypted, ...event } = created!;
  res.status(201).json({ event });
});
router.patch(`${adminContentBase}/events/:eventId`, requireAdminSession, async (req, res): Promise<void> => {
  const profile = await adminContentVenue(req, res);
  if (!profile) return;
  const eventId = adminContentId(req.params["eventId"]);
  if (!eventId) return void res.status(400).json({ message: "Invalid event id." });
  const data = adminContentBody(adminEventInput.partial(), req, res);
  if (!data) return;
  const scope = and(eq(venueEventsTable.id, eventId), eq(venueEventsTable.placeId, profile.placeId), eq(venueEventsTable.ownerUid, profile.ownerUid));
  const [existing] = await db.select().from(venueEventsTable).where(scope).limit(1);
  if (!existing) return void res.status(404).json({ message: "Event not found." });
  const nextStartsAt = data.startsAt ?? existing.startsAt;
  const nextEndsAt = data.endsAt === undefined ? existing.endsAt : data.endsAt;
  if (nextEndsAt && nextEndsAt <= nextStartsAt)
    return void res.status(400).json({ message: "Event must end after it starts." });
  const nextGalleryPhotos = data.galleryPhotos ??
    (data.imageUrl !== undefined
      ? data.imageUrl ? [data.imageUrl] : []
      : existing.galleryPhotos ?? []);
  const nextImageUrl = data.galleryPhotos !== undefined
    ? nextGalleryPhotos[0] ?? null
    : data.imageUrl !== undefined
      ? data.imageUrl
      : existing.imageUrl;
  const [updated] = await db.update(venueEventsTable).set({
    ...data,
    imageUrl: nextImageUrl,
    galleryPhotos: nextGalleryPhotos,
    photosExpireAt: getEventPhotosExpireAt(
      nextStartsAt,
      nextEndsAt,
      Boolean(nextImageUrl || nextGalleryPhotos.length),
    ),
    updatedAt: new Date(),
  }).where(scope).returning();
  const { ownerUid: _ownerUid, checkinTokenHash: _checkinTokenHash, checkinTokenEncrypted: _checkinTokenEncrypted, ...event } = updated!;
  res.json({ event });
});
router.delete(`${adminContentBase}/events/:eventId`, requireAdminSession, async (req, res): Promise<void> => {
  const profile = await adminContentVenue(req, res);
  if (!profile) return;
  const eventId = adminContentId(req.params["eventId"]);
  if (!eventId) return void res.status(400).json({ message: "Invalid event id." });
  const deleted = await db.delete(venueEventsTable).where(and(eq(venueEventsTable.id, eventId), eq(venueEventsTable.placeId, profile.placeId), eq(venueEventsTable.ownerUid, profile.ownerUid))).returning({ id: venueEventsTable.id });
  if (!deleted.length) return void res.status(404).json({ message: "Event not found." });
  await db.delete(eventAttendanceTable).where(and(
    eq(eventAttendanceTable.eventType, "venue"),
    eq(eventAttendanceTable.eventId, eventId),
  ));
  res.status(204).end();
});

router.get(`${adminContentBase}/rewards`, requireAdminSession, async (req, res): Promise<void> => {
  const profile = await adminContentVenue(req, res);
  if (!profile) return;
  const rewards = await db.select().from(venueRewardsTable)
    .where(and(eq(venueRewardsTable.placeId, profile.placeId), eq(venueRewardsTable.ownerUid, profile.ownerUid)))
    .orderBy(desc(venueRewardsTable.createdAt));
  res.json({ rewards: rewards.map(({ ownerUid: _ownerUid, winnerUid: _winnerUid, ...reward }) => reward) });
});
router.post(`${adminContentBase}/rewards`, requireAdminSession, async (req, res): Promise<void> => {
  const profile = await adminContentVenue(req, res);
  if (!profile) return;
  const data = adminContentBody(adminRewardInput, req, res);
  if (!data) return;
  if (data.endDate <= data.startDate) return void res.status(400).json({ message: "Reward must end after it starts." });
  if (data.venueTimezone) {
    try { new Intl.DateTimeFormat("en", { timeZone: data.venueTimezone }); }
    catch { return void res.status(400).json({ message: "Use a valid venue timezone." }); }
  }
  const [created] = await db.insert(venueRewardsTable).values({
    ...data, ownerUid: profile.ownerUid, placeId: profile.placeId,
    status: data.status ?? "draft",
  }).returning();
  const { ownerUid: _ownerUid, winnerUid: _winnerUid, ...reward } = created!;
  res.status(201).json({ reward });
});
router.patch(`${adminContentBase}/rewards/:rewardId`, requireAdminSession, async (req, res): Promise<void> => {
  const profile = await adminContentVenue(req, res);
  if (!profile) return;
  const rewardId = adminContentId(req.params["rewardId"]);
  if (!rewardId) return void res.status(400).json({ message: "Invalid reward id." });
  const data = adminContentBody(adminRewardInput.partial().extend({ status: z.enum(["draft", "active", "cancelled"]).optional() }), req, res);
  if (!data) return;
  const scope = and(eq(venueRewardsTable.id, rewardId), eq(venueRewardsTable.placeId, profile.placeId), eq(venueRewardsTable.ownerUid, profile.ownerUid));
  const [existing] = await db.select().from(venueRewardsTable).where(scope).limit(1);
  if (!existing) return void res.status(404).json({ message: "Reward not found." });
  if (existing.status === "completed" || existing.winnerUid) return void res.status(409).json({ message: "A completed reward cannot be changed." });
  if ((data.endDate ?? existing.endDate) <= (data.startDate ?? existing.startDate))
    return void res.status(400).json({ message: "Reward must end after it starts." });
  if (data.venueTimezone) {
    try { new Intl.DateTimeFormat("en", { timeZone: data.venueTimezone }); }
    catch { return void res.status(400).json({ message: "Use a valid venue timezone." }); }
  }
  const [updated] = await db.update(venueRewardsTable).set({ ...data, updatedAt: new Date() }).where(scope).returning();
  const { ownerUid: _ownerUid, winnerUid: _winnerUid, ...reward } = updated!;
  res.json({ reward });
});
router.delete(`${adminContentBase}/rewards/:rewardId`, requireAdminSession, async (req, res): Promise<void> => {
  const profile = await adminContentVenue(req, res);
  if (!profile) return;
  const rewardId = adminContentId(req.params["rewardId"]);
  if (!rewardId) return void res.status(400).json({ message: "Invalid reward id." });
  // Preserve winner history; a removed campaign is cancelled, not hard-deleted.
  const [cancelled] = await db.update(venueRewardsTable).set({ status: "cancelled", updatedAt: new Date() })
    .where(and(eq(venueRewardsTable.id, rewardId), eq(venueRewardsTable.placeId, profile.placeId), eq(venueRewardsTable.ownerUid, profile.ownerUid), ne(venueRewardsTable.status, "completed"), isNull(venueRewardsTable.winnerUid)))
    .returning({ id: venueRewardsTable.id });
  if (!cancelled) return void res.status(404).json({ message: "Reward not found or already completed." });
  res.status(204).end();
});

router.get(`${adminContentBase}/announcements`, requireAdminSession, async (req, res): Promise<void> => {
  const profile = await adminContentVenue(req, res);
  if (!profile) return;
  const announcements = await db.select().from(venueAnnouncementsTable)
    .where(and(eq(venueAnnouncementsTable.placeId, profile.placeId), eq(venueAnnouncementsTable.ownerUid, profile.ownerUid)))
    .orderBy(desc(venueAnnouncementsTable.isPinned), desc(venueAnnouncementsTable.createdAt));
  res.json({ announcements: announcements.map(({ ownerUid: _ownerUid, ...announcement }) => announcement) });
});
router.post(`${adminContentBase}/announcements`, requireAdminSession, async (req, res): Promise<void> => {
  const profile = await adminContentVenue(req, res);
  if (!profile) return;
  const data = adminContentBody(adminAnnouncementInput, req, res);
  if (!data) return;
  if (data.isPinned) await db.update(venueAnnouncementsTable).set({ isPinned: false, updatedAt: new Date() })
    .where(and(eq(venueAnnouncementsTable.placeId, profile.placeId), eq(venueAnnouncementsTable.ownerUid, profile.ownerUid)));
  const [created] = await db.insert(venueAnnouncementsTable).values({
    ...data, ownerUid: profile.ownerUid, placeId: profile.placeId,
    isHidden: data.isHidden ?? true,
  }).returning();
  const { ownerUid: _ownerUid, ...announcement } = created!;
  res.status(201).json({ announcement });
});
router.patch(`${adminContentBase}/announcements/:announcementId`, requireAdminSession, async (req, res): Promise<void> => {
  const profile = await adminContentVenue(req, res);
  if (!profile) return;
  const announcementId = adminContentId(req.params["announcementId"]);
  if (!announcementId) return void res.status(400).json({ message: "Invalid announcement id." });
  const data = adminContentBody(adminAnnouncementInput.partial(), req, res);
  if (!data) return;
  const scope = and(eq(venueAnnouncementsTable.id, announcementId), eq(venueAnnouncementsTable.placeId, profile.placeId), eq(venueAnnouncementsTable.ownerUid, profile.ownerUid));
  const [existing] = await db.select({ id: venueAnnouncementsTable.id }).from(venueAnnouncementsTable).where(scope).limit(1);
  if (!existing) return void res.status(404).json({ message: "Announcement not found." });
  if (data.isPinned) await db.update(venueAnnouncementsTable).set({ isPinned: false, updatedAt: new Date() })
    .where(and(eq(venueAnnouncementsTable.placeId, profile.placeId), eq(venueAnnouncementsTable.ownerUid, profile.ownerUid), ne(venueAnnouncementsTable.id, announcementId)));
  const [updated] = await db.update(venueAnnouncementsTable).set({ ...data, updatedAt: new Date() }).where(scope).returning();
  const { ownerUid: _ownerUid, ...announcement } = updated!;
  res.json({ announcement });
});
router.delete(`${adminContentBase}/announcements/:announcementId`, requireAdminSession, async (req, res): Promise<void> => {
  const profile = await adminContentVenue(req, res);
  if (!profile) return;
  const announcementId = adminContentId(req.params["announcementId"]);
  if (!announcementId) return void res.status(400).json({ message: "Invalid announcement id." });
  const deleted = await db.delete(venueAnnouncementsTable).where(and(eq(venueAnnouncementsTable.id, announcementId), eq(venueAnnouncementsTable.placeId, profile.placeId), eq(venueAnnouncementsTable.ownerUid, profile.ownerUid))).returning({ id: venueAnnouncementsTable.id });
  if (!deleted.length) return void res.status(404).json({ message: "Announcement not found." });
  res.status(204).end();
});

/**
 * GET /admin/venue-owner/applications
 * Query: ?status=submitted,under_review | ?status=all &from=ISO &to=ISO
 *        &search=business-or-place
 *
 * Defaults to the review queue (applications actually awaiting a decision) so
 * the portal never presents an already-decided application as actionable.
 */
router.get(
  "/admin/venue-owner/applications",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const parsedQuery = adminListQuerySchema.safeParse(req.query);
    if (!parsedQuery.success) {
      res.status(400).json({ message: "Invalid filters" });
      return;
    }
    const { status, from, to, search, source } = parsedQuery.data;

    let statuses: VenueApplicationStatus[] = [...REVIEWABLE_STATUSES];
    if (status && status !== "queue") {
      if (status === "all") {
        statuses = [...venueApplicationStatuses];
      } else {
        const requested = status.split(",").map((value) => value.trim()).filter(Boolean);
        const invalid = requested.filter(
          (value) => !(venueApplicationStatuses as readonly string[]).includes(value),
        );
        if (invalid.length > 0 || requested.length === 0) {
          res.status(400).json({ message: `Unknown application status: ${invalid.join(", ") || "(none)"}` });
          return;
        }
        statuses = requested as VenueApplicationStatus[];
      }
    }

    const filters = [inArray(venueOwnerProfilesTable.applicationStatus, statuses)];
    if (from) {
      const fromDate = new Date(from);
      if (Number.isNaN(fromDate.getTime())) {
        res.status(400).json({ message: "Invalid 'from' date" });
        return;
      }
      filters.push(gte(venueOwnerProfilesTable.submittedAt, fromDate));
    }
    if (to) {
      const toDate = new Date(to);
      if (Number.isNaN(toDate.getTime())) {
        res.status(400).json({ message: "Invalid 'to' date" });
        return;
      }
      filters.push(lt(venueOwnerProfilesTable.submittedAt, toDate));
    }
    if (search) {
      const pattern = `%${search.replace(/[%_\\]/g, "\\$&")}%`;
      filters.push(
        or(
          ilike(venueOwnerProfilesTable.businessName, pattern),
          ilike(venueOwnerProfilesTable.placeName, pattern),
          ilike(venueOwnerProfilesTable.placeId, pattern),
          ilike(venueOwnerProfilesTable.ownerUid, pattern),
          sql`CAST(${venueOwnerProfilesTable.id} AS TEXT) ILIKE ${pattern}`,
        )!,
      );
    }
    if (source) {
      filters.push(eq(venueOwnerProfilesTable.applicationSource, source));
    }

    const applications = await db
      .select()
      .from(venueOwnerProfilesTable)
      .where(and(...filters))
      .orderBy(desc(venueOwnerProfilesTable.submittedAt));

    const countRows = await db
      .select({ status: venueOwnerProfilesTable.applicationStatus, total: count() })
      .from(venueOwnerProfilesTable)
      .groupBy(venueOwnerProfilesTable.applicationStatus);

    const counts: Record<string, number> = {};
    for (const row of countRows ?? []) {
      counts[row.status] = Number(row.total);
    }

    res.json({
      applications: applications.map(serializeApplicationProfile),
      counts,
    });
  },
);

/**
 * GET /admin/venue-owner/applications/:id
 * Full reviewer view: current application plus the complete audit trail,
 * including internal notes that are never exposed to the applicant.
 */
router.get(
  "/admin/venue-owner/applications/:id",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const profileId = parseProfileId(req.params["id"]);
    if (profileId === null) {
      res.status(400).json({ message: "Invalid profile id" });
      return;
    }
    const [profile] = await db
      .select()
      .from(venueOwnerProfilesTable)
      .where(eq(venueOwnerProfilesTable.id, profileId))
      .limit(1);
    if (!profile) {
      res.status(404).json({ message: "Application not found" });
      return;
    }
    const history = await db
      .select()
      .from(venueApplicationHistoryTable)
      .where(eq(venueApplicationHistoryTable.venueOwnerProfileId, profileId))
      .orderBy(venueApplicationHistoryTable.createdAt);

    res.json({
      application: serializeApplicationProfile(profile),
      history: (history ?? []).map((entry) => ({
        id: entry.id,
        eventType: entry.eventType,
        fromStatus: entry.fromStatus,
        toStatus: entry.toStatus,
        actorRole: entry.actorRole,
        actorUid: entry.actorUid,
        applicantMessage: entry.applicantMessage,
        internalNote: entry.internalNote,
        metadata: entry.metadata ?? null,
        createdAt: entry.createdAt,
      })),
    });
  },
);

/**
 * POST /admin/venue-owner/applications/:id/start-review
 * Claims an application so the queue shows it is actively being looked at.
 */
router.post(
  "/admin/venue-owner/applications/:id/start-review",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const profileId = parseProfileId(req.params["id"]);
    if (profileId === null) {
      res.status(400).json({ message: "Invalid profile id" });
      return;
    }
    const parsed = z
      .object({ internalNote: reviewNoteSchema.optional() })
      .safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ message: "Invalid input" });
      return;
    }

    const result = await transitionApplication({
      profileId,
      allowedFrom: ["submitted", "resubmitted"],
      toStatus: "under_review",
      eventType: "under_review",
      patch: {},
      internalNote: parsed.data.internalNote ?? null,
      conflictMessage: "This application is no longer waiting to be picked up",
    });
    if (!result.ok) {
      res.status(result.status).json({ message: result.message, currentStatus: result.currentStatus });
      return;
    }
    res.json({ profile: serializeApplicationProfile(result.profile) });
  },
);

/**
 * POST /admin/venue-owner/applications/:id/approve
 */
router.post(
  "/admin/venue-owner/applications/:id/approve",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const profileId = parseProfileId(req.params["id"]);
    if (profileId === null) {
      res.status(400).json({ message: "Invalid profile id" });
      return;
    }
    const parsed = z
      .object({
        internalNote: reviewNoteSchema.optional(),
        expectedStatus: z.enum(venueApplicationStatuses).optional(),
      })
      .safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ message: "Invalid input" });
      return;
    }

    const now = new Date();
    const result = await transitionApplication({
      profileId,
      allowedFrom: REVIEWABLE_STATUSES,
      expectedStatus: parsed.data.expectedStatus,
      toStatus: "approved",
      eventType: "approved",
      patch: {
        isApproved: true,
        isVerified: true,
        rejectionReason: null,
        reviewedAt: now,
        approvedAt: now,
        qrToken: crypto.randomUUID(),
      },
      applicantMessage: "Your venue application has been approved.",
      internalNote: parsed.data.internalNote ?? null,
      conflictMessage: "This application is no longer awaiting review",
    });
    if (!result.ok) {
      res.status(result.status).json({ message: result.message, currentStatus: result.currentStatus });
      return;
    }
    await ensureBusinessForApprovedProfile(result.profile);

    await notifyApplicant(req, result.profile, {
      title: "Venue approved",
      body: `Your venue "${result.profile.businessName}" has been approved. You can now create events, rewards, and announcements.`,
      type: "venue_owner_approved",
    });

    if (result.profile.contactEmail) {
      const emailTo = result.profile.contactEmail;
      const emailProfileId = result.profile.id;
      const emailBusinessName = result.profile.businessName;
      // Fire-and-forget: registration URL generation and email sending are both
      // best-effort. Neither should ever block or fail the approve response.
      (async () => {
        let registrationLink: Awaited<
          ReturnType<typeof createVenueManagerRegistrationUrl>
        > = null;
        let outreachLogId: number | null = null;
        try {
          registrationLink = await createVenueManagerRegistrationUrl(emailProfileId);
        } catch (err) {
          logger.warn({ err, profileId: emailProfileId }, "Could not generate registration URL for approved email");
        }
        try {
          if (!registrationLink) return;
          outreachLogId = await createVenueOutreachLog({
            venueOwnerProfileId: emailProfileId,
            registrationTokenId: registrationLink.tokenId,
            businessName: emailBusinessName,
            recipientEmail: emailTo,
            template: "registration",
            kind: "registration_invite",
            actorUid: "system:approval",
          });
          const sendResult = await sendRegistrationLinkEmailWithResult({
            to: emailTo,
            businessName: emailBusinessName,
            registrationUrl: registrationLink.url,
            expiresAt: registrationLink.expiresAt,
            registrationDeadline: registrationLink.expiresAt,
          });
          const emailSent = sendResult.emailSent;
          if (!emailSent) {
            await finishVenueOutreachLog(outreachLogId, "failed");
            await db.update(venueManagerRegistrationTokensTable)
              .set({ expiresAt: new Date() })
              .where(eq(venueManagerRegistrationTokensTable.id, registrationLink.tokenId));
            return;
          }
          await finishVenueOutreachLog(
            outreachLogId,
            "sent",
            sendResult.rfcMessageId,
            sendResult.gmailThreadId,
          );
          await recordVenueInvitation(emailProfileId);
          await appendApplicationHistory({
            venueOwnerProfileId: emailProfileId,
            eventType: "email_sent",
            actorRole: "system",
            metadata: {
              to: emailTo,
              subject: `Your venue "${emailBusinessName}" has been approved`,
              registrationLink: true,
              template: "registration",
              sentTo: emailTo,
              outreachLogId,
            },
          });
        } catch (err) {
          if (outreachLogId !== null) {
            await finishVenueOutreachLog(outreachLogId, gmailFailureStatus(err));
          }
          logger.warn({ err, profileId: emailProfileId }, "Failed to send venue approved email");
        }
      })();
    }

    res.json({ profile: serializeApplicationProfile(result.profile) });
  },
);

/**
 * Previews are built with the same renderer used to send the actual email.
 */
router.post(
  "/admin/venue-owner/outreach/preview",
  requireAdminSession,
  (req: Request, res: Response): void => {
    const parsed = z.object({ businessName: z.string().trim().min(2).max(150) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: "Enter a venue name to preview templates." });
      return;
    }
    res.json({
      templates: OUTREACH_TEMPLATES.map((template) => ({
        ...template,
        ...buildVenueOutreachEmail({
          businessName: parsed.data.businessName,
          template: template.id,
          venueManagerUrl: getVenueManagerBaseUrl(),
          ...(template.id === "preapproval_video_application"
            ? {
                applicationUrl: "https://example.com/venue-manager/apply#invite=PREVIEW_ONLY",
                appIntroVideo: getMetAppIntroVideoAssets(),
              }
            : {}),
        }),
      })).map(({ html: _html, ...preview }) => preview),
    });
  },
);

router.get(
  "/admin/venue-owner/outreach/manager-updates/audience",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const audience = await getVenueManagerUpdateRecipients();
      const registeredManagerCount = audience.registeredManagers.length;
      const contactedProspectCount = audience.contactedProspects.length;
      res.json({
        recipientCount: registeredManagerCount + contactedProspectCount,
        registeredManagerCount,
        contactedProspectCount,
      });
    } catch (err) {
      req.log?.warn({ err }, "Unable to resolve venue manager update audience");
      res.status(503).json({ message: "The venue manager audience could not be loaded. Please try again." });
    }
  },
);

router.post(
  "/admin/venue-owner/outreach/manager-updates/send",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const parsed = z.object({
      template: z.literal("latest_updates"),
      expectedRecipientCount: z.number().int().min(1).max(10_000),
      expectedRegisteredManagerCount: z.number().int().min(0).max(10_000),
      expectedContactedProspectCount: z.number().int().min(0).max(10_000),
      confirm: z.literal(true),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: "Review the manager audience and confirm before sending." });
      return;
    }

    let audience: VenueManagerUpdateAudience;
    try {
      audience = await getVenueManagerUpdateRecipients();
    } catch (err) {
      req.log?.warn({ err }, "Unable to resolve venue manager update audience before send");
      res.status(503).json({ message: "The venue manager audience could not be loaded. No emails were sent." });
      return;
    }
    const registeredManagerCount = audience.registeredManagers.length;
    const contactedProspectCount = audience.contactedProspects.length;
    const recipientCount = registeredManagerCount + contactedProspectCount;
    if (recipientCount === 0) {
      res.status(409).json({ message: "There are no eligible registered managers or previously contacted prospects to receive this update." });
      return;
    }
    if (
      recipientCount !== parsed.data.expectedRecipientCount ||
      registeredManagerCount !== parsed.data.expectedRegisteredManagerCount ||
      contactedProspectCount !== parsed.data.expectedContactedProspectCount
    ) {
      res.status(409).json({ message: "The email audience changed since you reviewed it. Refresh the counts and confirm again." });
      return;
    }

    const recipients = [
      ...audience.registeredManagers.map((recipient) => ({
        audience: "registered_manager" as const,
        recipient,
      })),
      ...audience.contactedProspects.map((recipient) => ({
        audience: "contacted_prospect" as const,
        recipient,
      })),
    ];
    let sentCount = 0;
    let deliveryUncertainCount = 0;
    let notAttemptedCount = 0;
    let stoppedReason: "delivery_uncertain" | "audit_log_failed" | "preparation_failed" | null = null;

    for (let index = 0; index < recipients.length; index += 1) {
      const entry = recipients[index]!;
      const template = entry.audience === "registered_manager"
        ? "latest_updates"
        : "latest_updates_prospect";
      const businessName = entry.audience === "registered_manager"
        ? entry.recipient.venues[0]?.placeName ?? "your venue"
        : entry.recipient.businessName;
      let attachments: Awaited<ReturnType<typeof buildVenueManagerUpdatePosterAttachment>>[] = [];
      if (entry.audience === "registered_manager") {
        try {
          attachments = [await buildVenueManagerUpdatePosterAttachment(entry.recipient)];
        } catch (err) {
          req.log?.error({ err, recipientIndex: index }, "Unable to prepare venue QR poster attachment");
          stoppedReason = "preparation_failed";
          notAttemptedCount = recipients.length - index;
          break;
        }
      }
      let outreachLogId: number;
      try {
        outreachLogId = await createVenueOutreachLog({
          venueOwnerProfileId: entry.audience === "registered_manager"
            ? entry.recipient.venues[0]?.venueOwnerProfileId ?? null
            : null,
          businessName,
          recipientEmail: entry.recipient.email,
          template,
          kind: "manager_announcement",
          actorUid: adminActorUid(req),
        });
      } catch (err) {
        req.log?.error({ err, recipientIndex: index }, "Unable to create manager update audit record");
        stoppedReason = "audit_log_failed";
        notAttemptedCount = recipients.length - index;
        break;
      }

      try {
        const sendResult = await sendNewVenueOutreachEmailWithResult({
          to: entry.recipient.email,
          businessName,
          template,
          ...(attachments.length > 0 ? { attachments } : {}),
        });
        await finishVenueOutreachLog(
          outreachLogId,
          "sent",
          sendResult.rfcMessageId,
          sendResult.gmailThreadId,
        );
        sentCount += 1;
      } catch (err) {
        try {
          await finishVenueOutreachLog(outreachLogId, gmailFailureStatus(err));
        } catch (logErr) {
          req.log?.error({ err: logErr, recipientIndex: index }, "Unable to update manager announcement delivery status");
        }
        req.log?.warn({ err, recipientIndex: index }, "Manager update delivery is uncertain; stopping the batch");
        deliveryUncertainCount = 1;
        notAttemptedCount = recipients.length - index - 1;
        stoppedReason = "delivery_uncertain";
        break;
      }
    }

    res.json({
      recipientCount,
      registeredManagerCount,
      contactedProspectCount,
      sentCount,
      deliveryUncertainCount,
      notAttemptedCount,
      stoppedReason,
    });
  },
);

/**
 * Lists durable outreach records plus older venue email history that predates
 * the send log. No token hashes or raw invitation URLs are returned.
 */
function getVenueOutreachKey(
  profileId: number | null,
  placeId: string | null,
  businessName: string,
  recipientEmail: string,
  eventId: string,
): string {
  const normalizedPlaceId = placeId?.trim();
  if (normalizedPlaceId) return `place:${normalizedPlaceId}`;
  if (profileId != null) return `profile:${profileId}`;
  const normalizedBusinessName = businessName.trim().toLowerCase().replace(/\s+/g, " ");
  const normalizedEmail = recipientEmail.trim().toLowerCase();
  if (normalizedBusinessName && normalizedEmail.includes("@")) {
    return `prospect:${normalizedBusinessName}|${normalizedEmail}`;
  }
  return `event:${eventId}`;
}

router.get(
  "/admin/venue-owner/outreach/history",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    res.setHeader("Cache-Control", "private, no-store");
    const loggedRows = await db
      .select({
        log: venueOutreachEmailLogsTable,
        applicationInvite: venueApplicationInviteTokensTable,
        registrationToken: venueManagerRegistrationTokensTable,
      })
      .from(venueOutreachEmailLogsTable)
      .leftJoin(
        venueApplicationInviteTokensTable,
        eq(
          venueOutreachEmailLogsTable.applicationInviteTokenId,
          venueApplicationInviteTokensTable.id,
        ),
      )
      .leftJoin(
        venueManagerRegistrationTokensTable,
        eq(
          venueOutreachEmailLogsTable.registrationTokenId,
          venueManagerRegistrationTokensTable.id,
        ),
      )
      .orderBy(desc(venueOutreachEmailLogsTable.createdAt));

    const loggedInviteIds = new Set(
      loggedRows
        .map((row) => row.applicationInvite?.id)
        .filter((id): id is number => id !== undefined && id !== null),
    );
    const legacyInvites = await db
      .select({
        id: venueApplicationInviteTokensTable.id,
        invitedEmail: venueApplicationInviteTokensTable.invitedEmail,
        businessName: venueApplicationInviteTokensTable.businessName,
        expiresAt: venueApplicationInviteTokensTable.expiresAt,
        consumedAt: venueApplicationInviteTokensTable.consumedAt,
        applicationId: venueApplicationInviteTokensTable.applicationId,
        createdAt: venueApplicationInviteTokensTable.createdAt,
      })
      .from(venueApplicationInviteTokensTable)
      .orderBy(desc(venueApplicationInviteTokensTable.createdAt));

    const legacyHistory = await db
      .select({
        id: venueApplicationHistoryTable.id,
        venueOwnerProfileId: venueApplicationHistoryTable.venueOwnerProfileId,
        businessName: venueOwnerProfilesTable.businessName,
        placeId: venueOwnerProfilesTable.placeId,
        contactEmail: venueOwnerProfilesTable.contactEmail,
        applicationStatus: venueOwnerProfilesTable.applicationStatus,
        recipientEmail: sql<string>`COALESCE(
          ${venueApplicationHistoryTable.metadata}->>'sentTo',
          ${venueApplicationHistoryTable.metadata}->>'to',
          ${venueOwnerProfilesTable.contactEmail},
          ''
        )`,
        template: sql<string>`COALESCE(
          ${venueApplicationHistoryTable.metadata}->>'template',
          CASE WHEN ${venueApplicationHistoryTable.metadata}->>'registrationLink' = 'true'
            THEN 'registration' ELSE 'contact_request' END
        )`,
        isRegistrationLink: sql<boolean>`COALESCE(
          ${venueApplicationHistoryTable.metadata}->>'registrationLink',
          'false'
        ) = 'true'`,
        createdAt: venueApplicationHistoryTable.createdAt,
      })
      .from(venueApplicationHistoryTable)
      .innerJoin(
        venueOwnerProfilesTable,
        eq(
          venueApplicationHistoryTable.venueOwnerProfileId,
          venueOwnerProfilesTable.id,
        ),
      )
      .where(and(
        eq(venueApplicationHistoryTable.eventType, "email_sent"),
        sql`${venueApplicationHistoryTable.metadata}->>'outreachLogId' IS NULL`,
        or(
          sql`${venueApplicationHistoryTable.metadata}->>'template' IN ('contact_request', 'registration', 'registration_with_video')`,
          sql`${venueApplicationHistoryTable.metadata}->>'registrationLink' = 'true'`,
        ),
      ))
      .orderBy(desc(venueApplicationHistoryTable.createdAt));

    const allProfileIds = [
      ...loggedRows.flatMap((row) => [
        row.log.venueOwnerProfileId,
        row.applicationInvite?.applicationId ?? null,
      ]),
      ...legacyInvites.map((invite) => invite.applicationId),
      ...legacyHistory.map((entry) => entry.venueOwnerProfileId),
    ].filter((id): id is number => id !== null && id !== undefined);
    const uniqueProfileIds = [...new Set(allProfileIds)];
    const profileStatusResult = uniqueProfileIds.length > 0
      ? await db
          .select({
            id: venueOwnerProfilesTable.id,
            applicationStatus: venueOwnerProfilesTable.applicationStatus,
            placeId: venueOwnerProfilesTable.placeId,
            assignedAgentId: venueOwnerProfilesTable.assignedAgentId,
            assignedAgentName: salesAgentsTable.displayName,
          })
          .from(venueOwnerProfilesTable)
          .leftJoin(
            salesAgentsTable,
            eq(venueOwnerProfilesTable.assignedAgentId, salesAgentsTable.id),
          )
          .where(inArray(venueOwnerProfilesTable.id, uniqueProfileIds))
          .orderBy(venueOwnerProfilesTable.id)
      : [];
    const profileStatuses = Array.isArray(profileStatusResult)
      ? profileStatusResult
      : [];
    const profileById = new Map(
      profileStatuses.map((profile) => [profile.id, profile]),
    );

    const now = Date.now();
    const emails = [
      ...loggedRows.map(({ log, applicationInvite, registrationToken }) => {
        const profileId = log.venueOwnerProfileId ??
          applicationInvite?.applicationId ??
          null;
        const expiry = applicationInvite?.expiresAt ??
          registrationToken?.expiresAt ??
          null;
        let linkStatus: "none" | "active" | "expired" | "used" | "superseded" | "unknown" =
          "none";
        if (log.kind === "new_venue_outreach" && log.applicationInviteTokenId !== null) {
          linkStatus = log.supersededAt
            ? "superseded"
            : applicationInvite?.consumedAt || applicationInvite?.applicationId
              ? "used"
              : expiry && expiry.getTime() <= now
                ? "expired"
                : applicationInvite
                  ? "active"
                  : "unknown";
        } else if (log.kind === "registration_invite") {
          linkStatus = log.supersededAt
            ? "superseded"
            : registrationToken?.consumedAt
              ? "used"
              : expiry && expiry.getTime() <= now
                ? "expired"
                : registrationToken
                  ? "active"
                  : "unknown";
        }
        return {
          id: String(log.id),
          kind: log.kind,
          businessName: log.businessName,
          recipientEmail: log.recipientEmail,
          template: log.template,
          templateName: log.templateName ?? null,
          deliveryFailureStatus: log.gmailBounceStatus ?? null,
          deliveryFailureReason: log.gmailBounceReason ?? null,
          deliveryStatus:
            log.deliveryStatus === "sending" &&
            log.createdAt.getTime() < Date.now() - STALE_OUTREACH_SEND_MS
              ? "delivery_uncertain"
              : log.deliveryStatus,
          createdAt: log.createdAt.toISOString(),
          sentAt: log.sentAt?.toISOString() ?? null,
          venueOwnerProfileId: profileId,
          applicationId: profileId,
          applicationStatus: profileId
            ? profileById.get(profileId)?.applicationStatus ?? null
            : null,
          placeId: log.placeId ?? (profileId ? profileById.get(profileId)?.placeId ?? null : null),
          gmailRepliedAt: log.gmailReplyAt?.toISOString() ?? null,
          gmailThreadId: log.gmailThreadId ?? null,
          gmailReplyClassification: log.gmailReplyClassification ?? null,
          expiresAt: expiry?.toISOString() ?? null,
          linkStatus,
        };
      }),
      ...legacyInvites
        .filter((invite) => !loggedInviteIds.has(invite.id))
        .map((invite) => {
          const linkStatus = invite.consumedAt || invite.applicationId
            ? "used" as const
            : invite.expiresAt.getTime() <= now
              ? "expired" as const
              : "active" as const;
          return {
            id: `legacy-invite-${invite.id}`,
            kind: "new_venue_outreach" as const,
            businessName: invite.businessName,
            recipientEmail: invite.invitedEmail,
            template: "preapproval_video_application",
            deliveryStatus: "delivery_uncertain" as const,
            deliveryFailureStatus: null,
            deliveryFailureReason: null,
            createdAt: invite.createdAt.toISOString(),
            sentAt: null,
            venueOwnerProfileId: invite.applicationId,
            applicationId: invite.applicationId,
            applicationStatus: invite.applicationId
              ? profileById.get(invite.applicationId)?.applicationStatus ?? null
              : null,
            placeId: invite.applicationId
              ? profileById.get(invite.applicationId)?.placeId ?? null
              : null,
            gmailRepliedAt: null,
            gmailThreadId: null,
            gmailReplyClassification: null,
            expiresAt: invite.expiresAt.toISOString(),
            linkStatus,
          };
        }),
      ...legacyHistory
        .filter((entry) => entry.recipientEmail.includes("@"))
        .map((entry) => {
          const isRegistration = entry.isRegistrationLink ||
            entry.template === "registration" ||
            entry.template === "registration_with_video";
          return {
            id: `legacy-history-${entry.id}`,
            kind: isRegistration
              ? "registration_invite" as const
              : "contact_request" as const,
            businessName: entry.businessName,
            recipientEmail: entry.recipientEmail,
            template: entry.template,
            deliveryStatus: "sent" as const,
            deliveryFailureStatus: null,
            deliveryFailureReason: null,
            createdAt: entry.createdAt.toISOString(),
            sentAt: entry.createdAt.toISOString(),
            venueOwnerProfileId: entry.venueOwnerProfileId,
            applicationId: entry.venueOwnerProfileId,
            applicationStatus: entry.applicationStatus,
            placeId: entry.placeId,
            gmailRepliedAt: null,
            gmailThreadId: null,
            gmailReplyClassification: null,
            expiresAt: null,
            linkStatus: isRegistration ? "unknown" as const : "none" as const,
          };
        }),
    ].sort((left, right) =>
      new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
    );

    const followUpKeysByEntry = new Map<string, string[]>();
    for (const entry of emails) {
      const primaryKey = getVenueOutreachKey(
        entry.venueOwnerProfileId,
        entry.placeId,
        entry.businessName,
        entry.recipientEmail,
        entry.id,
      );
      const prospectAlias = getVenueOutreachKey(
        null,
        null,
        entry.businessName,
        entry.recipientEmail,
        entry.id,
      );
      const lookupKeys = prospectAlias !== primaryKey
        ? [primaryKey, prospectAlias]
        : [primaryKey];
      followUpKeysByEntry.set(entry.id, lookupKeys);
    }
    const venueKeys = [...new Set([...followUpKeysByEntry.values()].flat())];
    const followUpRows = venueKeys.length > 0
      ? await db
          .select()
          .from(venueOutreachFollowUpsTable)
          .where(inArray(venueOutreachFollowUpsTable.venueKey, venueKeys))
          .orderBy(venueOutreachFollowUpsTable.venueKey)
      : [];
    const followUpsByKey = new Map(
      (Array.isArray(followUpRows) ? followUpRows : [])
        .map((followUp) => [followUp.venueKey, followUp]),
    );
    const manualReplyRows = venueKeys.length > 0
      ? await db
          .select()
          .from(venueOutreachManualReplyEventsTable)
          .where(inArray(venueOutreachManualReplyEventsTable.venueKey, venueKeys))
          .orderBy(
            desc(venueOutreachManualReplyEventsTable.createdAt),
            desc(venueOutreachManualReplyEventsTable.id),
          )
      : [];
    const manualReplyEventsByKey = new Map<
      string,
      Array<{
        id: string;
        venueKey: string;
        action: "mark_replied" | "undo_mark";
        actorUid: string;
        createdAt: string;
      }>
    >();
    for (const event of manualReplyRows) {
      const events = manualReplyEventsByKey.get(event.venueKey) ?? [];
      events.push({
        id: String(event.id),
        venueKey: event.venueKey,
        action: event.action,
        actorUid: event.actorUid,
        createdAt: event.createdAt.toISOString(),
      });
      manualReplyEventsByKey.set(event.venueKey, events);
    }

    const historyEntries = emails.map((entry) => {
      const venueKey = getVenueOutreachKey(
        entry.venueOwnerProfileId,
        entry.placeId,
        entry.businessName,
        entry.recipientEmail,
        entry.id,
      );
      const profile = entry.venueOwnerProfileId == null
        ? undefined
        : profileById.get(entry.venueOwnerProfileId);
      const followUpKeys = followUpKeysByEntry.get(entry.id) ?? [venueKey];
      const followUp = followUpKeys
        .map((key) => followUpsByKey.get(key))
        .find((candidate) => candidate !== undefined);
      const manualReplyEvents = [...new Map(
        followUpKeys
          .flatMap((key) => manualReplyEventsByKey.get(key) ?? [])
          .map((event) => [event.id, event]),
      ).values()].sort((a, b) =>
        Date.parse(a.createdAt) - Date.parse(b.createdAt) ||
        Number(a.id) - Number(b.id),
      );
      return {
        ...entry,
        venueKey,
        assignedAgentId: profile?.assignedAgentId ?? null,
        assignedAgentName: profile?.assignedAgentName ?? null,
        nextActionNote: followUp?.nextActionNote ?? null,
        nextActionDueDate: followUp?.nextActionDueDate ?? null,
        manualInterestLevel: followUp?.manualInterestLevel ?? null,
        manualReplyEvents,
      };
    });

    const suppressedEmails = await getSuppressedVenueOutreachEmails();
    res.json({ emails: historyEntries, suppressedEmails });
  },
);

router.delete(
  "/admin/venue-owner/outreach/history",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const parsed = DeleteVenueOutreachHistoryBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: "Confirm the removal and refresh the venue history before retrying." });
      return;
    }

    const { venueKey, eventIds } = parsed.data;
    if (new Set(eventIds).size !== eventIds.length) {
      res.status(400).json({ message: "The selected history contains duplicate entries." });
      return;
    }

    const logIds: number[] = [];
    const inviteIds: number[] = [];
    const legacyHistoryIds: number[] = [];
    for (const eventId of eventIds) {
      const logMatch = eventId.match(/^([1-9]\d*)$/);
      const inviteMatch = eventId.match(/^legacy-invite-([1-9]\d*)$/);
      const historyMatch = eventId.match(/^legacy-history-([1-9]\d*)$/);
      const numericValue = Number(logMatch?.[1] ?? inviteMatch?.[1] ?? historyMatch?.[1]);
      if (!Number.isSafeInteger(numericValue) || numericValue < 1) {
        res.status(400).json({ message: "The selected history IDs are invalid." });
        return;
      }
      if (logMatch) logIds.push(numericValue);
      else if (inviteMatch) inviteIds.push(numericValue);
      else if (historyMatch) legacyHistoryIds.push(numericValue);
      else {
        res.status(400).json({ message: "The selected history IDs are invalid." });
        return;
      }
    }

    const result = await db.transaction(async (tx) => {
      const loggedRowsResult = logIds.length > 0
        ? await tx
            .select({
              log: venueOutreachEmailLogsTable,
              applicationInvite: venueApplicationInviteTokensTable,
            })
            .from(venueOutreachEmailLogsTable)
            .leftJoin(
              venueApplicationInviteTokensTable,
              eq(
                venueOutreachEmailLogsTable.applicationInviteTokenId,
                venueApplicationInviteTokensTable.id,
              ),
            )
            .where(inArray(venueOutreachEmailLogsTable.id, logIds))
        : [];
      const loggedRows = Array.isArray(loggedRowsResult) ? loggedRowsResult : [];
      const legacyInvitesResult = inviteIds.length > 0
        ? await tx
            .select({
              id: venueApplicationInviteTokensTable.id,
              applicationId: venueApplicationInviteTokensTable.applicationId,
              businessName: venueApplicationInviteTokensTable.businessName,
              invitedEmail: venueApplicationInviteTokensTable.invitedEmail,
              consumedAt: venueApplicationInviteTokensTable.consumedAt,
            })
            .from(venueApplicationInviteTokensTable)
            .where(inArray(venueApplicationInviteTokensTable.id, inviteIds))
        : [];
      const legacyInvites = Array.isArray(legacyInvitesResult) ? legacyInvitesResult : [];
      const legacyHistoryResult = legacyHistoryIds.length > 0
        ? await tx
            .select({
              id: venueApplicationHistoryTable.id,
              venueOwnerProfileId: venueApplicationHistoryTable.venueOwnerProfileId,
              businessName: venueOwnerProfilesTable.businessName,
              placeId: venueOwnerProfilesTable.placeId,
              recipientEmail: sql<string>`COALESCE(
                ${venueApplicationHistoryTable.metadata}->>'sentTo',
                ${venueApplicationHistoryTable.metadata}->>'to',
                ${venueOwnerProfilesTable.contactEmail},
                ''
              )`,
              template: sql<string>`COALESCE(
                ${venueApplicationHistoryTable.metadata}->>'template',
                CASE WHEN ${venueApplicationHistoryTable.metadata}->>'registrationLink' = 'true'
                  THEN 'registration' ELSE 'contact_request' END
              )`,
              registrationLink: sql<boolean>`COALESCE(
                ${venueApplicationHistoryTable.metadata}->>'registrationLink',
                'false'
              ) = 'true'`,
            })
            .from(venueApplicationHistoryTable)
            .innerJoin(
              venueOwnerProfilesTable,
              eq(
                venueApplicationHistoryTable.venueOwnerProfileId,
                venueOwnerProfilesTable.id,
              ),
            )
            .where(and(
              inArray(venueApplicationHistoryTable.id, legacyHistoryIds),
              eq(venueApplicationHistoryTable.eventType, "email_sent"),
              sql`${venueApplicationHistoryTable.metadata}->>'outreachLogId' IS NULL`,
              or(
                sql`${venueApplicationHistoryTable.metadata}->>'template' IN ('contact_request', 'registration', 'registration_with_video')`,
                sql`${venueApplicationHistoryTable.metadata}->>'registrationLink' = 'true'`,
              ),
            ))
        : [];
      const legacyHistory = Array.isArray(legacyHistoryResult) ? legacyHistoryResult : [];

      const profileIds = [...new Set([
        ...loggedRows.flatMap(({ log, applicationInvite }) => [
          log.venueOwnerProfileId,
          applicationInvite?.applicationId ?? null,
        ]),
        ...legacyInvites.map((invite) => invite.applicationId),
      ].filter((id): id is number => id !== null && id !== undefined))];
      const profilesResult = profileIds.length > 0
        ? await tx
            .select({ id: venueOwnerProfilesTable.id, placeId: venueOwnerProfilesTable.placeId })
            .from(venueOwnerProfilesTable)
            .where(inArray(venueOwnerProfilesTable.id, profileIds))
        : [];
      const profiles = Array.isArray(profilesResult) ? profilesResult : [];
      const placeByProfileId = new Map(profiles.map((profile) => [profile.id, profile.placeId]));

      const matchesGroup = [
        ...loggedRows.map(({ log, applicationInvite }) => {
          const profileId = log.venueOwnerProfileId ?? applicationInvite?.applicationId ?? null;
          return getVenueOutreachKey(
            profileId,
            log.placeId ?? (profileId == null ? null : placeByProfileId.get(profileId) ?? null),
            log.businessName,
            log.recipientEmail,
            String(log.id),
          ) === venueKey;
        }),
        ...legacyInvites.map((invite) => getVenueOutreachKey(
          invite.applicationId,
          invite.applicationId == null ? null : placeByProfileId.get(invite.applicationId) ?? null,
          invite.businessName,
          invite.invitedEmail,
          `legacy-invite-${invite.id}`,
        ) === venueKey),
        ...legacyHistory
          .filter((entry) => entry.recipientEmail.includes("@"))
          .map((entry) => getVenueOutreachKey(
            entry.venueOwnerProfileId,
            entry.placeId,
            entry.businessName,
            entry.recipientEmail,
            `legacy-history-${entry.id}`,
          ) === venueKey),
      ];
      const foundCount = loggedRows.length + legacyInvites.length +
        legacyHistory.filter((entry) => entry.recipientEmail.includes("@")).length;
      if (foundCount !== eventIds.length || matchesGroup.length !== eventIds.length ||
        matchesGroup.some((matches) => !matches)) {
        return { conflict: true as const };
      }

      const applicationInviteIds = [...new Set([
        ...loggedRows
          .filter(({ applicationInvite }) =>
            applicationInvite?.applicationId == null && applicationInvite?.consumedAt == null)
          .map(({ log }) => log.applicationInviteTokenId),
        ...legacyInvites
          .filter((invite) => invite.applicationId == null && invite.consumedAt == null)
          .map((invite) => invite.id),
      ].filter((id): id is number => id !== null && id !== undefined))];
      const registrationTokenIds = [...new Set(loggedRows
        .map(({ log }) => log.registrationTokenId)
        .filter((id): id is number => id !== null))];
      const registrationTokensResult = registrationTokenIds.length > 0
        ? await tx
            .select({
              id: venueManagerRegistrationTokensTable.id,
              consumedAt: venueManagerRegistrationTokensTable.consumedAt,
            })
            .from(venueManagerRegistrationTokensTable)
            .where(inArray(venueManagerRegistrationTokensTable.id, registrationTokenIds))
        : [];
      const registrationTokens = Array.isArray(registrationTokensResult)
        ? registrationTokensResult
        : [];
      const revocableRegistrationTokenIds = registrationTokens
        .filter((token) => token.consumedAt == null)
        .map(({ id }) => id);

      if (logIds.length > 0) {
        await tx.delete(venueOutreachEmailLogsTable)
          .where(inArray(venueOutreachEmailLogsTable.id, logIds));
      }
      if (legacyHistoryIds.length > 0) {
        await tx.delete(venueApplicationHistoryTable)
          .where(inArray(venueApplicationHistoryTable.id, legacyHistoryIds));
      }
      await tx.delete(venueOutreachFollowUpsTable)
        .where(eq(venueOutreachFollowUpsTable.venueKey, venueKey));

      const remainingInviteRefsResult = applicationInviteIds.length > 0
        ? await tx
            .select({ tokenId: venueOutreachEmailLogsTable.applicationInviteTokenId })
            .from(venueOutreachEmailLogsTable)
            .where(inArray(venueOutreachEmailLogsTable.applicationInviteTokenId, applicationInviteIds))
        : [];
      const remainingInviteRefs = Array.isArray(remainingInviteRefsResult)
        ? remainingInviteRefsResult
        : [];
      const referencedInviteIds = new Set(remainingInviteRefs.map(({ tokenId }) => tokenId));
      const invitationsToRevoke = applicationInviteIds.filter((id) => !referencedInviteIds.has(id));
      const revokedInvitations = invitationsToRevoke.length > 0
        ? await tx.delete(venueApplicationInviteTokensTable)
            .where(inArray(venueApplicationInviteTokensTable.id, invitationsToRevoke))
            .returning({ id: venueApplicationInviteTokensTable.id })
        : [];

      const remainingRegistrationRefsResult = revocableRegistrationTokenIds.length > 0
        ? await tx
            .select({ tokenId: venueOutreachEmailLogsTable.registrationTokenId })
            .from(venueOutreachEmailLogsTable)
            .where(inArray(venueOutreachEmailLogsTable.registrationTokenId, revocableRegistrationTokenIds))
        : [];
      const remainingRegistrationRefs = Array.isArray(remainingRegistrationRefsResult)
        ? remainingRegistrationRefsResult
        : [];
      const referencedRegistrationIds = new Set(remainingRegistrationRefs.map(({ tokenId }) => tokenId));
      const registrationsToRevoke = revocableRegistrationTokenIds
        .filter((id) => !referencedRegistrationIds.has(id));
      const revokedRegistrations = registrationsToRevoke.length > 0
        ? await tx.delete(venueManagerRegistrationTokensTable)
            .where(inArray(venueManagerRegistrationTokensTable.id, registrationsToRevoke))
            .returning({ id: venueManagerRegistrationTokensTable.id })
        : [];

      return {
        conflict: false as const,
        deletedEmailCount: eventIds.length,
        revokedInvitationCount: revokedInvitations.length + revokedRegistrations.length,
      };
    });

    if (result.conflict) {
      res.status(409).json({ message: "This venue's outreach history changed. Refresh it and try again." });
      return;
    }

    res.json(DeleteVenueOutreachHistoryResponse.parse({
      venueKey,
      deletedEmailCount: result.deletedEmailCount,
      revokedInvitationCount: result.revokedInvitationCount,
      message: "Outreach history removed. Venue profiles and applications were kept.",
    }));
  },
);

router.put(
  "/admin/venue-owner/outreach/email-suppression",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const rawBody = req.body && typeof req.body.email === "string"
      ? { ...req.body, email: req.body.email.trim() }
      : req.body;
    const parsed = UpdateVenueOutreachEmailSuppressionBody.safeParse(rawBody);
    if (!parsed.success) {
      res.status(400).json({ message: "Enter a valid email address and choose whether to block it." });
      return;
    }
    const email = parsed.data.email.trim().toLowerCase();
    if (parsed.data.suppressed) {
      const now = new Date();
      await db.insert(venueOutreachEmailSuppressionsTable)
        .values({ email, actorUid: adminActorUid(req), updatedAt: now })
        .onConflictDoUpdate({
          target: venueOutreachEmailSuppressionsTable.email,
          set: { actorUid: adminActorUid(req), updatedAt: now },
        });
    } else {
      await db.delete(venueOutreachEmailSuppressionsTable)
        .where(eq(venueOutreachEmailSuppressionsTable.email, email));
    }
    res.json(UpdateVenueOutreachEmailSuppressionResponse.parse({
      email,
      suppressed: parsed.data.suppressed,
    }));
  },
);

router.delete(
  "/admin/venue-owner/outreach/failed",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const parsed = ClearFailedVenueOutreachBody.safeParse(req.body);
    if (
      !parsed.success ||
      (parsed.data.expectedFailedEmailCount === 0 && parsed.data.expectedBouncedEmailCount === 0)
    ) {
      res.status(400).json({ message: "Confirm the cleanup and refresh the bounced and failed record counts." });
      return;
    }
    const cleanupConflict = new Error("OUTREACH_CLEANUP_COUNT_CHANGED");
    type CleanupResult =
      | { conflict: true }
      | {
          conflict: false;
          clearedEmailCount: number;
          clearedFailedEmailCount: number;
          clearedBouncedEmailCount: number;
          removedUnusedInviteCount: number;
        };
    let result: CleanupResult;
    try {
      result = await db.transaction(async (tx) => {
        const currentFailures = await tx
          .select({
            id: venueOutreachEmailLogsTable.id,
            applicationInviteTokenId: venueOutreachEmailLogsTable.applicationInviteTokenId,
          })
          .from(venueOutreachEmailLogsTable)
          .where(and(
            eq(venueOutreachEmailLogsTable.deliveryStatus, "failed"),
            isNull(venueOutreachEmailLogsTable.sentAt),
          ))
          .orderBy(venueOutreachEmailLogsTable.id)
          .for("update");
        const currentBounces = await tx
          .select({
            id: venueOutreachEmailLogsTable.id,
            applicationInviteTokenId: venueOutreachEmailLogsTable.applicationInviteTokenId,
            gmailBounceMessageId: venueOutreachEmailLogsTable.gmailBounceMessageId,
          })
          .from(venueOutreachEmailLogsTable)
          .where(eq(venueOutreachEmailLogsTable.deliveryStatus, "bounced"))
          .orderBy(venueOutreachEmailLogsTable.id)
          .for("update");
        if (
          currentFailures.length !== parsed.data.expectedFailedEmailCount ||
          currentBounces.length !== parsed.data.expectedBouncedEmailCount
        ) {
          return { conflict: true as const };
        }

        const targetIds = [...currentFailures, ...currentBounces].map((log) => log.id);
        const cleared = await tx
          .delete(venueOutreachEmailLogsTable)
          .where(and(
            inArray(venueOutreachEmailLogsTable.id, targetIds),
            or(
              and(
                eq(venueOutreachEmailLogsTable.deliveryStatus, "failed"),
                isNull(venueOutreachEmailLogsTable.sentAt),
              ),
              eq(venueOutreachEmailLogsTable.deliveryStatus, "bounced"),
            ),
          ))
          .returning({
            id: venueOutreachEmailLogsTable.id,
            applicationInviteTokenId: venueOutreachEmailLogsTable.applicationInviteTokenId,
            deliveryStatus: venueOutreachEmailLogsTable.deliveryStatus,
            gmailBounceMessageId: venueOutreachEmailLogsTable.gmailBounceMessageId,
          });
        const clearedFailedEmailCount = cleared.filter((log) => log.deliveryStatus === "failed").length;
        const clearedBouncedEmailCount = cleared.filter((log) => log.deliveryStatus === "bounced").length;
        if (
          clearedFailedEmailCount !== parsed.data.expectedFailedEmailCount ||
          clearedBouncedEmailCount !== parsed.data.expectedBouncedEmailCount
        ) {
          throw cleanupConflict;
        }

        // Preserve IDs for notices whose Venue Admin history was removed, so
        // later Gmail syncs do not surface those same messages again.
        const clearedBounceMessageIds = [...new Set(cleared
          .map((log) => log.gmailBounceMessageId)
          .filter((id): id is string => Boolean(id)))];
        if (clearedBounceMessageIds.length > 0) {
          await tx
            .insert(venueOutreachClearedBounceMessagesTable)
            .values(clearedBounceMessageIds.map((gmailMessageId) => ({ gmailMessageId })))
            .onConflictDoNothing();
        }

        const inviteIds = [...new Set(cleared
          .map((log) => log.applicationInviteTokenId)
          .filter((id): id is number => id !== null))];
        let removedUnusedInviteCount = 0;
        for (const inviteId of inviteIds) {
          const [invite] = await tx
            .select({
              id: venueApplicationInviteTokensTable.id,
              consumedAt: venueApplicationInviteTokensTable.consumedAt,
              applicationId: venueApplicationInviteTokensTable.applicationId,
            })
            .from(venueApplicationInviteTokensTable)
            .where(eq(venueApplicationInviteTokensTable.id, inviteId))
            .limit(1);
          if (!invite || invite.consumedAt || invite.applicationId !== null) continue;

          // Preserve any invitation token still referenced by a different email.
          const [otherLog] = await tx
            .select({ id: venueOutreachEmailLogsTable.id })
            .from(venueOutreachEmailLogsTable)
            .where(eq(venueOutreachEmailLogsTable.applicationInviteTokenId, inviteId))
            .limit(1);
          if (otherLog) continue;

          await tx.delete(venueApplicationInviteTokensTable)
            .where(eq(venueApplicationInviteTokensTable.id, inviteId));
          removedUnusedInviteCount += 1;
        }

        return {
          conflict: false as const,
          clearedEmailCount: cleared.length,
          clearedFailedEmailCount,
          clearedBouncedEmailCount,
          removedUnusedInviteCount,
        };
      });
    } catch (error) {
      if (error === cleanupConflict) {
        res.status(409).json({ message: "The bounced or unsent-failure count changed. Refresh and review it again." });
        return;
      }
      throw error;
    }
    if (result.conflict) {
      res.status(409).json({ message: "The bounced or unsent-failure count changed. Refresh and review it again." });
      return;
    }
    res.json(ClearFailedVenueOutreachResponse.parse(result));
  },
);

router.post(
  "/admin/venue-owner/outreach/reconcile-gmail-bounces/preview",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const parsed = PreviewGmailVenueOutreachBounceReconciliationBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: "Confirm the Gmail bounce reconciliation preview before continuing." });
      return;
    }
    const secret = process.env["SESSION_SECRET"];
    const session = readAdminSession(req);
    if (!secret || !session) {
      res.status(401).json({ message: "Your admin session has expired. Unlock the dashboard again." });
      return;
    }
    const source = readGmailBounceReconciliationSource(parsed.data.sourceToken, secret);
    if (!source || source.expiresAt <= Date.now()) {
      res.status(400).json({ message: "This Gmail scan is invalid or expired. Sync Gmail bounces again before reviewing." });
      return;
    }
    if (
      source.credentialId !== session.credentialId ||
      source.sessionVersion !== session.sessionVersion
    ) {
      res.status(401).json({ message: "This Gmail scan belongs to a different admin session. Sync Gmail bounces again." });
      return;
    }

    let gmailAccountEmail: string | null;
    try {
      gmailAccountEmail = await readGmailAccountEmail();
    } catch (error) {
      req.log?.warn({
        detail: error instanceof Error ? error.message : String(error),
        name: error instanceof Error ? error.name : "UnknownError",
      }, "Unable to verify the Gmail sender for bounce reconciliation preview");
      res.status(503).json({
        message: "The connected Gmail sender could not be verified. No reconciliation plan was created.",
      });
      return;
    }
    if (!gmailAccountEmail) {
      res.status(503).json({ message: "The connected Gmail sender could not be verified." });
      return;
    }
    const [allOutreachLogs, existingBounces] = await Promise.all([
      db
        .select({
          id: venueOutreachEmailLogsTable.id,
          businessName: venueOutreachEmailLogsTable.businessName,
          recipientEmail: venueOutreachEmailLogsTable.recipientEmail,
          kind: venueOutreachEmailLogsTable.kind,
          deliveryStatus: venueOutreachEmailLogsTable.deliveryStatus,
          createdAt: venueOutreachEmailLogsTable.createdAt,
          sentAt: venueOutreachEmailLogsTable.sentAt,
          gmailRfcMessageId: venueOutreachEmailLogsTable.gmailRfcMessageId,
          gmailBounceMessageId: venueOutreachEmailLogsTable.gmailBounceMessageId,
        })
        .from(venueOutreachEmailLogsTable),
      db
        .select({ gmailBounceMessageId: venueOutreachEmailLogsTable.gmailBounceMessageId })
        .from(venueOutreachEmailLogsTable)
        .where(isNotNull(venueOutreachEmailLogsTable.gmailBounceMessageId)),
    ]);
    const processedMessageIds = new Set(
      existingBounces
        .map((row) => row.gmailBounceMessageId)
        .filter((id): id is string => Boolean(id)),
    );
    const initialCandidates = findInitialGmailBounceReconciliationCandidates(
      source.notices,
      allOutreachLogs,
      processedMessageIds,
    );
    if (initialCandidates.length > MAX_GMAIL_BOUNCE_RECONCILIATION_ENTRIES) {
      res.status(409).json({
        message: "More than 250 messages meet the initial criteria. No reconciliation plan was created.",
      });
      return;
    }

    const usedLogIds = new Set<number>();
    const usedNoticeIds = new Set<string>();
    const usedOriginalMessageIds = new Set<string>();
    const entries: GmailBounceReconciliationEntry[] = [];
    try {
      for (const batchStart of Array.from(
        { length: Math.ceil(initialCandidates.length / 2) },
        (_, index) => index * 2,
      )) {
        const batch = initialCandidates.slice(batchStart, batchStart + 2);
        const verified = await Promise.all(batch.map(async ({ notice, row }) => {
          const originalMessageId = normalizeReconciliationMessageId(notice.originalMessageId)!;
          const sent = await findGmailSentMessageByRfcMessageId(originalMessageId);
          if (
            sent.kind !== "matched" ||
            !verifyGmailSentMessage(
              sent.message,
              sent.message.gmailMessageId,
              originalMessageId,
              gmailAccountEmail,
              notice.recipientEmail,
              notice.originalSentAt!,
            )
          ) return null;
          if (await gmailSentMessageIdExists(row.gmailRfcMessageId!)) return null;
          return { notice, row, sent: sent.message, originalMessageId };
        }));

        for (const match of verified) {
          if (!match) continue;
          if (
            usedLogIds.has(match.row.id) ||
            usedNoticeIds.has(match.notice.gmailMessageId) ||
            usedOriginalMessageIds.has(match.originalMessageId)
          ) continue;
          usedLogIds.add(match.row.id);
          usedNoticeIds.add(match.notice.gmailMessageId);
          usedOriginalMessageIds.add(match.originalMessageId);
          entries.push({
            gmailMessageId: match.notice.gmailMessageId,
            outreachLogId: match.row.id,
            originalMessageId: match.originalMessageId,
            storedRfcMessageId: match.row.gmailRfcMessageId!,
            sentMessageId: match.sent.gmailMessageId,
            recipientEmail: match.row.recipientEmail,
            originalSentAt: match.notice.originalSentAt!.toISOString(),
            createdAt: match.row.createdAt.toISOString(),
            sentAt: match.row.sentAt!.toISOString(),
          });
        }
      }
    } catch (error) {
      req.log?.warn({
        detail: error instanceof Error ? error.message : String(error),
        name: error instanceof Error ? error.name : "UnknownError",
      }, "Unable to verify Gmail sent messages for bounce reconciliation preview");
      res.status(503).json({
        message: "Gmail sent messages could not be verified. No reconciliation plan was created.",
      });
      return;
    }

    if (entries.length !== EXPECTED_GMAIL_BOUNCE_RECONCILIATION_COUNT) {
      res.status(409).json({
        message: `Expected exactly ${EXPECTED_GMAIL_BOUNCE_RECONCILIATION_COUNT} one-to-one verified Gmail matches, but found ${entries.length} verified matches from ${source.notices.length} sync candidates. No reconciliation plan was created.`,
      });
      return;
    }

    const expiresAt = Date.now() + GMAIL_BOUNCE_RECONCILIATION_TTL_MS;
    const plan: GmailBounceReconciliationPlan = {
      version: 1,
      credentialId: session.credentialId,
      sessionVersion: session.sessionVersion,
      expiresAt,
      entries,
    };
    const planToken = createGmailBounceReconciliationToken(plan, secret);
    const candidates = entries.map((entry) => {
      const row = allOutreachLogs.find((item) => item.id === entry.outreachLogId)!;
      return {
        logId: String(entry.outreachLogId),
        businessName: row.businessName,
        recipientEmail: row.recipientEmail,
        originalSentAt: entry.originalSentAt,
        sentAt: entry.sentAt,
      };
    }).sort((left, right) =>
      left.originalSentAt.localeCompare(right.originalSentAt) ||
      left.businessName.localeCompare(right.businessName),
    );
    res.json(PreviewGmailVenueOutreachBounceReconciliationResponse.parse({
      scannedCount: source.scannedCount,
      verifiedCandidateCount: candidates.length,
      planToken,
      expiresAt: new Date(expiresAt).toISOString(),
      candidates,
    }));
  },
);

router.post(
  "/admin/venue-owner/outreach/reconcile-gmail-bounces/apply",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const parsed = ApplyGmailVenueOutreachBounceReconciliationBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: "Confirm the Gmail bounce reconciliation before applying it." });
      return;
    }
    const secret = process.env["SESSION_SECRET"];
    const session = readAdminSession(req);
    if (!secret || !session) {
      res.status(401).json({ message: "Your admin session has expired. Unlock the dashboard again." });
      return;
    }
    const plan = readGmailBounceReconciliationToken(parsed.data.planToken, secret);
    if (!plan || plan.expiresAt <= Date.now() || plan.entries.length === 0) {
      res.status(400).json({ message: "This preview is invalid or expired. Create a new preview before applying." });
      return;
    }
    if (
      plan.credentialId !== session.credentialId ||
      plan.sessionVersion !== session.sessionVersion
    ) {
      res.status(401).json({ message: "This preview belongs to a different admin session. Create a new preview." });
      return;
    }

    let notices: Map<string, GmailBounceNotice>;
    let gmailAccountEmail: string | null;
    let sentMessages: Array<GmailSentMessage | null>;
    let oldMessageIdExists: boolean[];
    try {
      [notices, gmailAccountEmail, sentMessages, oldMessageIdExists] = await Promise.all([
        readGmailDeliveryFailureNoticesByIds(plan.entries.map((entry) => entry.gmailMessageId)),
        readGmailAccountEmail(),
        mapInBatches(plan.entries, 2, (entry) => readGmailSentMessageById(entry.sentMessageId)),
        mapInBatches(plan.entries, 2, (entry) => gmailSentMessageIdExists(entry.storedRfcMessageId)),
      ]);
    } catch (error) {
      req.log?.warn({
        detail: error instanceof Error ? error.message : String(error),
        name: error instanceof Error ? error.name : "UnknownError",
      }, "Unable to revalidate Gmail records for bounce reconciliation");
      res.status(503).json({
        message: "Gmail could not be revalidated. No outreach records were changed.",
      });
      return;
    }
    if (!gmailAccountEmail) {
      res.status(503).json({
        message: "The connected Gmail sender could not be verified. No outreach records were changed.",
      });
      return;
    }

    for (const [index, entry] of plan.entries.entries()) {
      const notice = notices.get(entry.gmailMessageId);
      const originalSentAt = new Date(entry.originalSentAt);
      if (
        !notice ||
        notice.recipientMismatch ||
        notice.recipientCount !== 1 ||
        notice.recipientEmail.trim().toLowerCase() !== entry.recipientEmail.trim().toLowerCase() ||
        normalizeReconciliationMessageId(notice.originalMessageId) !==
          normalizeReconciliationMessageId(entry.originalMessageId) ||
        !notice.originalSentAt ||
        !withinTimeWindow(notice.originalSentAt, originalSentAt, 1_000) ||
        oldMessageIdExists[index] ||
        !verifyGmailSentMessage(
          sentMessages[index] ?? null,
          entry.sentMessageId,
          entry.originalMessageId,
          gmailAccountEmail,
          entry.recipientEmail,
          originalSentAt,
        )
      ) {
        res.status(409).json({
          message: "A Gmail notice or sent message changed after the preview. No outreach records were changed; create a new preview.",
        });
        return;
      }
    }

    try {
      const applied = await db.transaction(async (tx) => {
        const changed: Array<{ logId: string; businessName: string; recipientEmail: string }> = [];
        for (const [index, entry] of plan.entries.entries()) {
          const notice = notices.get(entry.gmailMessageId)!;
          const createdAt = new Date(entry.createdAt);
          const sentAt = new Date(entry.sentAt);
          const [updated] = await tx
            .update(venueOutreachEmailLogsTable)
            .set({
              deliveryStatus: "bounced",
              gmailRfcMessageId: entry.originalMessageId,
              gmailBounceMessageId: entry.gmailMessageId,
              gmailBounceStatus: notice.status?.slice(0, 32) ?? null,
              gmailBounceReason: notice.reason || null,
              bouncedAt: notice.receivedAt ?? new Date(),
            })
            .where(and(
              eq(venueOutreachEmailLogsTable.id, entry.outreachLogId),
              eq(venueOutreachEmailLogsTable.kind, "manager_announcement"),
              eq(venueOutreachEmailLogsTable.deliveryStatus, "sent"),
              eq(venueOutreachEmailLogsTable.recipientEmail, entry.recipientEmail),
              eq(venueOutreachEmailLogsTable.gmailRfcMessageId, entry.storedRfcMessageId),
              // PostgreSQL timestamps can retain microseconds, but Date/ISO
              // serialization in the signed plan only retains milliseconds.
              // Compare within that serialized millisecond rather than making
              // an exact timestamp comparison that rejects unchanged rows.
              gte(venueOutreachEmailLogsTable.createdAt, createdAt),
              lt(venueOutreachEmailLogsTable.createdAt, new Date(createdAt.getTime() + 1)),
              gte(venueOutreachEmailLogsTable.sentAt, sentAt),
              lt(venueOutreachEmailLogsTable.sentAt, new Date(sentAt.getTime() + 1)),
              isNull(venueOutreachEmailLogsTable.gmailBounceMessageId),
            ))
            .returning({
              id: venueOutreachEmailLogsTable.id,
              businessName: venueOutreachEmailLogsTable.businessName,
              recipientEmail: venueOutreachEmailLogsTable.recipientEmail,
            });
          if (!updated) {
            throw new Error("The planned outreach record changed after preview.");
          }
          changed.push({
            logId: String(updated.id),
            businessName: updated.businessName,
            recipientEmail: updated.recipientEmail,
          });
          if (index === plan.entries.length - 1 && changed.length !== plan.entries.length) {
            throw new Error("The reconciliation count changed during apply.");
          }
        }
        return changed;
      });
      res.json(ApplyGmailVenueOutreachBounceReconciliationResponse.parse({
        appliedCount: applied.length,
        applied,
      }));
    } catch (error) {
      const cause = error as { code?: unknown; cause?: { code?: unknown } };
      if (
        error instanceof Error && error.message.includes("changed after preview") ||
        error instanceof Error && error.message.includes("count changed during apply")
      ) {
        res.status(409).json({
          message: "An outreach record changed after the preview. No changes were applied; create a new preview.",
        });
        return;
      }
      if (cause?.code === "23505" || cause?.cause?.code === "23505") {
        res.status(409).json({
          message: "A Gmail message ID is already linked to another send. No changes were applied.",
        });
        return;
      }
      throw error;
    }
  },
);

router.post(
  "/admin/venue-owner/outreach/sync-gmail-replies",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const secret = process.env["SESSION_SECRET"];
    const session = readAdminSession(req);
    if (!secret || !session) {
      res.status(401).json({ message: "Your admin session has expired. Unlock the dashboard again." });
      return;
    }

    const targets = await db
      .select({
        id: venueOutreachEmailLogsTable.id,
        recipientEmail: venueOutreachEmailLogsTable.recipientEmail,
        sentAt: venueOutreachEmailLogsTable.sentAt,
        gmailRfcMessageId: venueOutreachEmailLogsTable.gmailRfcMessageId,
        gmailThreadId: venueOutreachEmailLogsTable.gmailThreadId,
        gmailReplyAt: venueOutreachEmailLogsTable.gmailReplyAt,
        gmailReplyMessageId: venueOutreachEmailLogsTable.gmailReplyMessageId,
        gmailReplyClassification: venueOutreachEmailLogsTable.gmailReplyClassification,
        gmailReplyClassificationVersion: venueOutreachEmailLogsTable.gmailReplyClassificationVersion,
      })
      .from(venueOutreachEmailLogsTable)
      .where(and(
        eq(venueOutreachEmailLogsTable.deliveryStatus, "sent"),
        isNotNull(venueOutreachEmailLogsTable.sentAt),
      ))
      .orderBy(desc(venueOutreachEmailLogsTable.sentAt));

    let gmailScan: Awaited<ReturnType<typeof readGmailVenueOutreachReplies>>;
    try {
      gmailScan = await readGmailVenueOutreachReplies(targets.map((target) => target.recipientEmail));
    } catch (error) {
      req.log?.warn({
        detail: error instanceof Error ? error.message : String(error),
        name: error instanceof Error ? error.name : "UnknownError",
      }, "Unable to read Gmail replies to venue outreach");
      res.status(503).json({
        message: "Gmail replies could not be read. Check the connected Gmail access and try again.",
      });
      return;
    }

    const targetsById = new Map(targets.map((target) => [target.id, target]));
    const matchesByLogId = new Map<number, ReturnType<typeof matchGmailReplyToVenueOutreach>>();
    const sentMessageLookups = new Map<
      string,
      ReturnType<typeof findGmailSentMessageByRfcMessageId>
    >();
    const threadMessageLookups = new Map<string, ReturnType<typeof readGmailVenueOutreachThread>>();
    const MAX_LEGACY_SENT_MESSAGE_LOOKUPS = 200;
    const MAX_THREAD_MESSAGE_LOOKUPS = 200;
    let legacySentMessageLookupCount = 0;
    let legacySentMessageLookupFailureCount = 0;
    let threadMessageLookupCount = 0;
    let threadMessageLookupFailureCount = 0;
    for (const message of gmailScan.messages) {
      let match = matchGmailReplyToVenueOutreach(message, targets);
      if (!match && hasPotentialLegacyVenueOutreachTarget(message, targets)) {
        for (const referenceId of gmailReplyReferenceIds(message)) {
          let lookup = sentMessageLookups.get(referenceId);
          if (!lookup) {
            if (legacySentMessageLookupCount >= MAX_LEGACY_SENT_MESSAGE_LOOKUPS) break;
            legacySentMessageLookupCount += 1;
            lookup = findGmailSentMessageByRfcMessageId(referenceId).catch(() => {
              legacySentMessageLookupFailureCount += 1;
              return { kind: "none" as const };
            });
            sentMessageLookups.set(referenceId, lookup);
          }
          const sent = await lookup;
          if (sent.kind !== "matched") continue;
          match = matchGmailReplyToLegacyVenueOutreach(message, targets, sent.message);
          if (match) break;
        }
      }
      if (
        !match &&
        message.threadId &&
        hasPotentialVenueOutreachThreadRecoveryTarget(message, targets)
      ) {
        let lookup = threadMessageLookups.get(message.threadId);
        if (!lookup && threadMessageLookupCount < MAX_THREAD_MESSAGE_LOOKUPS) {
          threadMessageLookupCount += 1;
          lookup = readGmailVenueOutreachThread(message.threadId).catch(() => {
            threadMessageLookupFailureCount += 1;
            return [];
          });
          threadMessageLookups.set(message.threadId, lookup);
        }
        if (lookup) {
          const threadMessages = await lookup;
          match = matchGmailReplyToVenueOutreachThread(message, targets, threadMessages);
        }
      }
      if (!match) continue;
      const previous = matchesByLogId.get(match.logId);
      if (!previous || match.replyAt.getTime() < previous.replyAt.getTime()) {
        matchesByLogId.set(match.logId, match);
      }
    }

    let updatedSendCount = 0;
    for (const match of matchesByLogId.values()) {
      if (!match) continue;
      const target = targetsById.get(match.logId);
      if (!target) continue;
      if (!target.gmailReplyAt) {
        const updated = await db
          .update(venueOutreachEmailLogsTable)
          .set({
            gmailReplyAt: match.replyAt,
            gmailReplyMessageId: match.gmailMessageId,
            gmailThreadId: match.originalGmailThreadId ?? match.gmailThreadId,
            ...(match.originalRfcMessageId
              ? { gmailRfcMessageId: match.originalRfcMessageId }
              : {}),
          })
          .where(and(
            eq(venueOutreachEmailLogsTable.id, match.logId),
            isNull(venueOutreachEmailLogsTable.gmailReplyAt),
          ))
          .returning({ id: venueOutreachEmailLogsTable.id });
        if (updated.length > 0) updatedSendCount += 1;
        target.gmailReplyAt = match.replyAt;
        target.gmailReplyMessageId = match.gmailMessageId;
        target.gmailThreadId = match.originalGmailThreadId ?? match.gmailThreadId;
        if (match.originalRfcMessageId) {
          target.gmailRfcMessageId = match.originalRfcMessageId;
        }
      }
    }
    const classificationPendingCount = [...targetsById.values()].filter((target) =>
      shouldClassifyVenueOutreachReply(target),
    ).length;

    const response = SyncGmailVenueOutreachRepliesResponse.parse({
      scannedCount: gmailScan.scannedCount,
      matchedReplyCount: matchesByLogId.size,
      updatedSendCount,
      classificationPendingCount,
      truncated: gmailScan.truncated,
      lookbackDays: 730,
    });
    req.log?.info({
      scannedCount: response.scannedCount,
      matchedReplyCount: response.matchedReplyCount,
      updatedSendCount: response.updatedSendCount,
      classificationPendingCount: response.classificationPendingCount,
      truncated: response.truncated,
      legacySentMessageLookupCount,
      legacySentMessageLookupFailureCount,
      threadMessageLookupCount,
      threadMessageLookupFailureCount,
    }, "Synced Gmail replies to venue outreach");
    res.json(response);
  },
);

router.post(
  "/admin/venue-owner/outreach/classify-pending-replies",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const secret = process.env["SESSION_SECRET"];
    const session = readAdminSession(req);
    if (!secret || !session) {
      res.status(401).json({ message: "Your admin session has expired. Unlock the dashboard again." });
      return;
    }

    const targets = await db
      .select({
        id: venueOutreachEmailLogsTable.id,
        recipientEmail: venueOutreachEmailLogsTable.recipientEmail,
        sentAt: venueOutreachEmailLogsTable.sentAt,
        gmailRfcMessageId: venueOutreachEmailLogsTable.gmailRfcMessageId,
        gmailThreadId: venueOutreachEmailLogsTable.gmailThreadId,
        gmailReplyAt: venueOutreachEmailLogsTable.gmailReplyAt,
        gmailReplyMessageId: venueOutreachEmailLogsTable.gmailReplyMessageId,
        gmailReplyClassification: venueOutreachEmailLogsTable.gmailReplyClassification,
        gmailReplyClassificationVersion: venueOutreachEmailLogsTable.gmailReplyClassificationVersion,
      })
      .from(venueOutreachEmailLogsTable)
      .where(and(
        eq(venueOutreachEmailLogsTable.deliveryStatus, "sent"),
        isNotNull(venueOutreachEmailLogsTable.sentAt),
        isNotNull(venueOutreachEmailLogsTable.gmailReplyAt),
      ))
      .orderBy(desc(venueOutreachEmailLogsTable.sentAt));

    const targetsById = new Map(targets.map((target) => [target.id, target]));
    const classificationCandidates = targets
      .filter((target) => shouldClassifyVenueOutreachReply(target))
      .flatMap((target) => target.gmailReplyMessageId
        ? [{ logId: target.id, gmailMessageId: target.gmailReplyMessageId }]
        : []);
    const classificationResult = await classifyMatchedVenueOutreachReplies(classificationCandidates);

    let classifiedReplyCount = 0;
    for (const result of classificationResult.classifications) {
      const target = targetsById.get(result.logId);
      if (!target) continue;
      const updated = await db
        .update(venueOutreachEmailLogsTable)
        .set({
          gmailReplyClassification: result.classification,
          gmailReplyClassificationVersion: VENUE_OUTREACH_REPLY_CLASSIFICATION_VERSION,
        })
        .where(and(
          eq(venueOutreachEmailLogsTable.id, result.logId),
          eq(
            venueOutreachEmailLogsTable.gmailReplyClassificationVersion,
            target.gmailReplyClassificationVersion,
          ),
          or(
            isNull(venueOutreachEmailLogsTable.gmailReplyClassification),
            inArray(venueOutreachEmailLogsTable.gmailReplyClassification, ["other", "uncertain"]),
          ),
        ))
        .returning({ id: venueOutreachEmailLogsTable.id });
      if (updated.length > 0) {
        classifiedReplyCount += 1;
        target.gmailReplyClassification = result.classification;
        target.gmailReplyClassificationVersion = VENUE_OUTREACH_REPLY_CLASSIFICATION_VERSION;
      }
    }

    const classificationPendingCount = targets.filter((target) =>
      shouldClassifyVenueOutreachReply(target),
    ).length;
    const response = ClassifyPendingVenueOutreachRepliesResponse.parse({
      attemptedReplyCount: classificationResult.attemptedCount,
      classifiedReplyCount,
      classificationFailedCount: classificationResult.failedCount,
      classificationPendingCount,
      deferredCount: classificationResult.deferredCount,
    });
    req.log?.info({
      attemptedReplyCount: response.attemptedReplyCount,
      classifiedReplyCount: response.classifiedReplyCount,
      classificationFailedCount: response.classificationFailedCount,
      classificationPendingCount: response.classificationPendingCount,
      deferredCount: response.deferredCount,
    }, "Classified pending venue outreach replies");
    res.json(response);
  },
);

router.post(
  "/admin/venue-owner/outreach/sync-gmail-bounces",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const parsed = SyncGmailVenueOutreachBouncesBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: "Confirm the Gmail bounce sync before continuing." });
      return;
    }
    const secret = process.env["SESSION_SECRET"];
    const session = readAdminSession(req);
    if (!secret || !session) {
      res.status(401).json({ message: "Your admin session has expired. Unlock the dashboard again." });
      return;
    }

    let gmailSync: Awaited<ReturnType<typeof readGmailDeliveryFailures>>;
    try {
      gmailSync = await readGmailDeliveryFailures();
    } catch (error) {
      req.log?.warn({
        detail: error instanceof Error ? error.message : String(error),
        name: error instanceof Error ? error.name : "UnknownError",
      }, "Unable to read Gmail delivery failure notices");
      res.status(503).json({
        message: "Gmail delivery notices could not be read. Check the connected Gmail access and try again.",
      });
      return;
    }

    const existingBounces = await db
      .select({ gmailBounceMessageId: venueOutreachEmailLogsTable.gmailBounceMessageId })
      .from(venueOutreachEmailLogsTable)
      .where(isNotNull(venueOutreachEmailLogsTable.gmailBounceMessageId));
    const clearedBounces = await db
      .select({ gmailMessageId: venueOutreachClearedBounceMessagesTable.gmailMessageId })
      .from(venueOutreachClearedBounceMessagesTable);
    const processedMessageIds = new Set(
      [
        ...existingBounces.map((row) => row.gmailBounceMessageId),
        ...clearedBounces.map((row) => row.gmailMessageId),
      ].filter(
        (id): id is string => Boolean(id),
      ),
    );

    const [activeLogs, allOutreachLogs] = await Promise.all([
      db
        .select({
          id: venueOutreachEmailLogsTable.id,
          businessName: venueOutreachEmailLogsTable.businessName,
          recipientEmail: venueOutreachEmailLogsTable.recipientEmail,
          createdAt: venueOutreachEmailLogsTable.createdAt,
          gmailRfcMessageId: venueOutreachEmailLogsTable.gmailRfcMessageId,
        })
        .from(venueOutreachEmailLogsTable)
        .where(inArray(venueOutreachEmailLogsTable.deliveryStatus, [
          "sent",
          "delivery_uncertain",
          "sending",
        ])),
      db
        .select({
          id: venueOutreachEmailLogsTable.id,
          businessName: venueOutreachEmailLogsTable.businessName,
          recipientEmail: venueOutreachEmailLogsTable.recipientEmail,
          kind: venueOutreachEmailLogsTable.kind,
          deliveryStatus: venueOutreachEmailLogsTable.deliveryStatus,
          createdAt: venueOutreachEmailLogsTable.createdAt,
          sentAt: venueOutreachEmailLogsTable.sentAt,
          gmailRfcMessageId: venueOutreachEmailLogsTable.gmailRfcMessageId,
          gmailBounceMessageId: venueOutreachEmailLogsTable.gmailBounceMessageId,
        })
        .from(venueOutreachEmailLogsTable),
    ]);

    const candidates: OutreachBounceCandidate[] = activeLogs;
    const knownRecipientEmails = new Set(
      (Array.isArray(allOutreachLogs) ? allOutreachLogs : [])
        .map((row) => row.recipientEmail.trim().toLowerCase()),
    );
    let matchedCount = 0;
    let repeatBouncesClearedCount = 0;
    let ambiguousCount = 0;
    let unmatchedCount = 0;
    let noHistoryCount = 0;
    const unmatchedByReason: Record<Extract<BounceCandidateMatch, { kind: "unmatched" }>["reason"], number> = {
      missing_original_message_id: 0,
      no_eligible_send_candidate: 0,
      recipient_mismatch: 0,
      multiple_recipients: 0,
    };
    const ambiguousMatches: Array<{
      gmailMessageId: string;
      gmailThreadId: string | null;
      recipientEmail: string;
      originalSentAt: string | null;
      candidates: Array<{ id: string; businessName: string; createdAt: string }>;
    }> = [];
    const unmatchedNotices: Array<{
      gmailMessageId: string;
      gmailThreadId: string | null;
      recipientEmail: string;
      originalSentAt: string | null;
      status: string | null;
      reason: string;
      matchingReason: Extract<BounceCandidateMatch, { kind: "unmatched" }>["reason"];
    }> = [];
    const noHistoryNotices: Array<{
      gmailMessageId: string;
      gmailThreadId: string | null;
      recipientEmail: string;
      originalSentAt: string | null;
      status: string | null;
      reason: string;
    }> = [];
    const addUnmatchedNotice = (
      notice: (typeof gmailSync.messages)[number],
      matchingReason: Extract<BounceCandidateMatch, { kind: "unmatched" }>["reason"],
    ) => {
      if (unmatchedNotices.length >= 25) return;
      unmatchedNotices.push({
        gmailMessageId: notice.gmailMessageId,
        gmailThreadId: notice.gmailThreadId ?? null,
        recipientEmail: notice.recipientEmail,
        originalSentAt: notice.originalSentAt?.toISOString() ?? null,
        status: notice.status,
        reason: notice.reason,
        matchingReason,
      });
    };

    for (const notice of gmailSync.messages) {
      if (processedMessageIds.has(notice.gmailMessageId)) continue;
      const match = matchGmailBounceToOutreach(notice, candidates);
      if (match.kind === "ambiguous") {
        ambiguousCount += 1;
        if (ambiguousMatches.length < 25) {
          ambiguousMatches.push({
            gmailMessageId: notice.gmailMessageId,
            gmailThreadId: notice.gmailThreadId ?? null,
            recipientEmail: notice.recipientEmail,
            originalSentAt: notice.originalSentAt?.toISOString() ?? null,
            candidates: match.candidates.map((candidate) => ({
              id: String(candidate.id),
              businessName: candidate.businessName,
              createdAt: candidate.createdAt.toISOString(),
            })),
          });
        }
        continue;
      }
      if (match.kind === "unmatched") {
        const noHistoryMatch = !knownRecipientEmails.has(notice.recipientEmail.trim().toLowerCase()) &&
          !notice.recipientMismatch &&
          notice.recipientCount === 1 &&
          (match.reason === "missing_original_message_id" || match.reason === "no_eligible_send_candidate");
        if (noHistoryMatch) {
          noHistoryCount += 1;
          if (noHistoryNotices.length < 25) {
            noHistoryNotices.push({
              gmailMessageId: notice.gmailMessageId,
              gmailThreadId: notice.gmailThreadId ?? null,
              recipientEmail: notice.recipientEmail,
              originalSentAt: notice.originalSentAt?.toISOString() ?? null,
              status: notice.status,
              reason: notice.reason,
            });
          }
          continue;
        }
        unmatchedCount += 1;
        unmatchedByReason[match.reason] += 1;
        addUnmatchedNotice(notice, match.reason);
        continue;
      }

      const clearedRepeatBounceMessageIds = await clearRepeatedBounceHistory({
        logId: match.candidate.id,
        gmailMessageId: notice.gmailMessageId,
        recipientEmail: notice.recipientEmail,
        originalMessageId: notice.originalMessageId,
      });

      if (clearedRepeatBounceMessageIds !== null) {
        repeatBouncesClearedCount += 1;
        for (const messageId of clearedRepeatBounceMessageIds) {
          processedMessageIds.add(messageId);
        }
        const candidateIndex = candidates.findIndex((candidate) => candidate.id === match.candidate.id);
        if (candidateIndex >= 0) candidates.splice(candidateIndex, 1);
        continue;
      }

      const updated = await db
        .update(venueOutreachEmailLogsTable)
        .set({
          deliveryStatus: "bounced",
          gmailBounceMessageId: notice.gmailMessageId,
          gmailBounceStatus: notice.status?.slice(0, 32) ?? null,
          gmailBounceReason: notice.reason || null,
          bouncedAt: notice.receivedAt ?? new Date(),
          ...(notice.originalMessageId
            ? { gmailRfcMessageId: notice.originalMessageId }
            : {}),
        })
        .where(and(
          eq(venueOutreachEmailLogsTable.id, match.candidate.id),
          inArray(venueOutreachEmailLogsTable.deliveryStatus, [...OUTREACH_BOUNCE_ELIGIBLE_STATUSES]),
          isNull(venueOutreachEmailLogsTable.gmailBounceMessageId),
        ))
        .returning({ id: venueOutreachEmailLogsTable.id });
      if (updated.length === 1) {
        matchedCount += 1;
        processedMessageIds.add(notice.gmailMessageId);
        const candidateIndex = candidates.findIndex((candidate) => candidate.id === match.candidate.id);
        if (candidateIndex >= 0) candidates.splice(candidateIndex, 1);
      } else {
        unmatchedCount += 1;
        unmatchedByReason.no_eligible_send_candidate += 1;
        addUnmatchedNotice(notice, "no_eligible_send_candidate");
      }
    }

    const reconciliationCandidates = gmailSync.truncated
      ? []
      : findInitialGmailBounceReconciliationCandidates(
          gmailSync.messages,
          allOutreachLogs,
          processedMessageIds,
        );
    const reconciliationCandidateCount = reconciliationCandidates.length;
    const reconciliationSourceToken =
      !gmailSync.truncated &&
      reconciliationCandidateCount > 0 &&
      reconciliationCandidateCount <= MAX_GMAIL_BOUNCE_RECONCILIATION_ENTRIES
        ? createSignedGmailBounceToken(gmailBounceReconciliationSourceSchema.parse({
            version: 1,
            credentialId: session.credentialId,
            sessionVersion: session.sessionVersion,
            expiresAt: Date.now() + GMAIL_BOUNCE_RECONCILIATION_TTL_MS,
            scannedCount: gmailSync.scannedCount,
            notices: reconciliationCandidates.map(({ notice }) => ({
              gmailMessageId: notice.gmailMessageId,
              recipientEmail: notice.recipientEmail,
              recipientCount: notice.recipientCount,
              recipientMismatch: notice.recipientMismatch,
              originalMessageId: notice.originalMessageId,
              originalSentAt: notice.originalSentAt,
            })),
          }), secret)
        : null;

    res.json(SyncGmailVenueOutreachBouncesResponse.parse({
      scannedCount: gmailSync.scannedCount,
      matchedCount,
      repeatBouncesClearedCount,
      ambiguousCount,
      unmatchedCount,
      noHistoryCount,
      unmatchedByReason,
      ambiguousMatches,
      unmatchedNotices,
      noHistoryNotices,
      reconciliationCandidateCount,
      reconciliationSourceToken,
      truncated: gmailSync.truncated,
    }));
  },
);

router.put(
  "/admin/venue-owner/outreach/history/:id/bounce",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const params = LinkGmailBounceToVenueOutreachParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ message: params.error.message });
      return;
    }
    const parsed = LinkGmailBounceToVenueOutreachBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: parsed.error.message });
      return;
    }

    let gmailSync: Awaited<ReturnType<typeof readGmailDeliveryFailures>>;
    try {
      gmailSync = await readGmailDeliveryFailures();
    } catch (error) {
      req.log?.warn({
        detail: error instanceof Error ? error.message : String(error),
        name: error instanceof Error ? error.name : "UnknownError",
      }, "Unable to verify Gmail delivery failure notice for manual outreach link");
      res.status(503).json({
        message: "The Gmail notice could not be verified. Check connected Gmail access and try again.",
      });
      return;
    }

    const notice = gmailSync.messages.find(
      (message) => message.gmailMessageId === parsed.data.gmailMessageId,
    );
    if (!notice || notice.recipientCount !== 1 || notice.recipientMismatch) {
      res.status(409).json({
        message: "This Gmail notice is unavailable or covers multiple recipients, so it cannot be linked to one send.",
      });
      return;
    }

    const normalizedRecipient = notice.recipientEmail.trim().toLowerCase();
    const normalizedOriginalMessageId = notice.originalMessageId
      ?.trim()
      .replace(/^<|>$/g, "")
      .trim()
      .toLowerCase();
    const originalMessageIdCondition = normalizedOriginalMessageId
      ? or(
          isNull(venueOutreachEmailLogsTable.gmailRfcMessageId),
          eq(
            sql`lower(trim(both '<>' from trim(${venueOutreachEmailLogsTable.gmailRfcMessageId})))`,
            normalizedOriginalMessageId,
          ),
        )
      : undefined;
    try {
      const clearedRepeatBounceMessageIds = await clearRepeatedBounceHistory({
        logId: params.data.id,
        gmailMessageId: notice.gmailMessageId,
        recipientEmail: normalizedRecipient,
        originalMessageId: notice.originalMessageId,
      });
      if (clearedRepeatBounceMessageIds !== null) {
        res.json(LinkGmailBounceToVenueOutreachResponse.parse({
          id: String(params.data.id),
          gmailBounceMessageId: notice.gmailMessageId,
          repeatBounceCleared: true,
        }));
        return;
      }

      const [updated] = await db
        .update(venueOutreachEmailLogsTable)
        .set({
          deliveryStatus: "bounced",
          gmailBounceMessageId: notice.gmailMessageId,
          gmailBounceStatus: notice.status?.slice(0, 32) ?? null,
          gmailBounceReason: notice.reason || null,
          bouncedAt: notice.receivedAt ?? new Date(),
        })
        .where(and(
          eq(venueOutreachEmailLogsTable.id, params.data.id),
          eq(venueOutreachEmailLogsTable.recipientEmail, normalizedRecipient),
          inArray(venueOutreachEmailLogsTable.deliveryStatus, [...OUTREACH_BOUNCE_ELIGIBLE_STATUSES]),
          isNull(venueOutreachEmailLogsTable.gmailBounceMessageId),
          ...(originalMessageIdCondition ? [originalMessageIdCondition] : []),
        ))
        .returning({ id: venueOutreachEmailLogsTable.id });

      if (!updated) {
        res.status(409).json({
          message: "The send recipient or original message ID does not match this notice, or the send is no longer eligible. Refresh and review the history again.",
        });
        return;
      }
      res.json(LinkGmailBounceToVenueOutreachResponse.parse({
        id: String(updated.id),
        gmailBounceMessageId: notice.gmailMessageId,
        repeatBounceCleared: false,
      }));
    } catch (error) {
      const cause = error as { code?: unknown; cause?: { code?: unknown } };
      if (cause?.code === "23505" || cause?.cause?.code === "23505") {
        res.status(409).json({
          message: "This Gmail notice has already been linked to another send.",
        });
        return;
      }
      throw error;
    }
  },
);

router.put(
  "/admin/venue-owner/outreach/history/:id/place",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const params = UpdateVenueOutreachPlaceIdParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }
    const parsed = UpdateVenueOutreachPlaceIdBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }
    if (parsed.data.placeId !== null && !parsed.data.placeId.trim()) {
      res.status(400).json({ error: "Place ID cannot be blank." });
      return;
    }

    const placeId = parsed.data.placeId?.trim() || null;
    const [updated] = await db
      .update(venueOutreachEmailLogsTable)
      .set({ placeId })
      .where(eq(venueOutreachEmailLogsTable.id, params.data.id))
      .returning({
        id: venueOutreachEmailLogsTable.id,
        placeId: venueOutreachEmailLogsTable.placeId,
      });
    if (!updated) {
      res.status(404).json({ error: "Outreach email not found." });
      return;
    }
    res.json(UpdateVenueOutreachPlaceIdResponse.parse({
      id: updated.id,
      placeId: updated.placeId,
    }));
  },
);

router.put(
  "/admin/venue-owner/outreach/follow-ups",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const parsed = UpdateVenueOutreachFollowUpBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }
    const { venueKey, nextActionNote, nextActionDueDate } = parsed.data;
    if (
      nextActionDueDate !== null &&
      (!Number.isFinite(new Date(`${nextActionDueDate}T00:00:00.000Z`).getTime()) ||
        new Date(`${nextActionDueDate}T00:00:00.000Z`).toISOString().slice(0, 10) !== nextActionDueDate)
    ) {
      res.status(400).json({ error: "The follow-up due date is invalid." });
      return;
    }
    const updatedAt = new Date();
    await db
      .insert(venueOutreachFollowUpsTable)
      .values({ venueKey, nextActionNote, nextActionDueDate, updatedAt })
      .onConflictDoUpdate({
        target: venueOutreachFollowUpsTable.venueKey,
        set: { nextActionNote, nextActionDueDate, updatedAt },
      });
    res.json(UpdateVenueOutreachFollowUpResponse.parse({
      venueKey,
      nextActionNote,
      nextActionDueDate,
      updatedAt,
    }));
  },
);

router.put(
  "/admin/venue-owner/outreach/manual-interest",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const parsed = UpdateVenueOutreachManualInterestBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }
    const { venueKey, manualInterestLevel } = parsed.data;
    const updatedAt = new Date();
    await db
      .insert(venueOutreachFollowUpsTable)
      .values({ venueKey, manualInterestLevel, updatedAt })
      .onConflictDoUpdate({
        target: venueOutreachFollowUpsTable.venueKey,
        set: { manualInterestLevel, updatedAt },
      });
    res.json(UpdateVenueOutreachManualInterestResponse.parse({
      venueKey,
      manualInterestLevel,
      updatedAt,
    }));
  },
);

router.post(
  "/admin/venue-owner/outreach/manual-reply",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const parsed = CreateVenueOutreachManualReplyEventBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }
    const actorUid = adminActorUid(req);
    if (!actorUid) {
      res.status(401).json({ error: "No active admin session." });
      return;
    }
    const createdAt = new Date();
    await db
      .insert(venueOutreachManualReplyEventsTable)
      .values({
        venueKey: parsed.data.venueKey,
        action: parsed.data.action,
        actorUid,
        createdAt,
      });
    res.status(201).json(CreateVenueOutreachManualReplyEventResponse.parse({
      venueKey: parsed.data.venueKey,
      action: parsed.data.action,
      actorUid,
      createdAt: createdAt.toISOString(),
    }));
  },
);

/**
 * Email a venue that is not in Met yet. The pre-approval application template
 * creates a short-lived, email-bound link; it does not approve the venue or
 * grant manager access.
 */
router.post(
  "/admin/venue-owner/outreach",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const parsed = z.object({
      businessName: z.string().trim().min(2).max(150),
      recipientEmail: z.string().trim().email().max(255),
      placeId: z.string().trim().min(1).max(255).optional(),
      template: z.enum(OUTREACH_TEMPLATE_IDS).default("contact_request"),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: "Enter a venue name and valid recipient email address." });
      return;
    }
    const { businessName, template } = parsed.data;
    const recipientEmail = parsed.data.recipientEmail.toLowerCase();
    if (await isVenueOutreachEmailSuppressed(recipientEmail)) {
      res.status(409).json({
        message: "Future outreach to this address is blocked. Allow the address again before sending.",
      });
      return;
    }
    let applicationUrl: string | undefined;
    let applicationExpiresAt: Date | undefined;
    let applicationInviteTokenId: number | null = null;
    if (template === "preapproval_video_application") {
      const configuredBaseUrl = getVenueManagerBaseUrl();
      let baseUrl: URL;
      try {
        if (!configuredBaseUrl) throw new Error("Venue Manager base URL is not configured.");
        baseUrl = new URL(configuredBaseUrl);
        if (baseUrl.protocol !== "https:" || baseUrl.username || baseUrl.password) {
          throw new Error("Venue Manager base URL must use HTTPS.");
        }
      } catch {
        res.status(503).json({ message: "Secure venue application invitations are not configured on this server." });
        return;
      }
      const rawToken = crypto.randomBytes(32).toString("base64url");
      const tokenHash = hashVenueApplicationInviteToken(rawToken);
      applicationExpiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
      applicationUrl = `${baseUrl.href.replace(/\/$/, "")}/apply#invite=${rawToken}`;
      const [applicationInvite] = await db
        .insert(venueApplicationInviteTokensTable)
        .values({
          tokenHash,
          invitedEmail: recipientEmail,
          businessName,
          expiresAt: applicationExpiresAt,
        })
        .returning({ id: venueApplicationInviteTokensTable.id });
      if (!applicationInvite) {
        res.status(500).json({ message: "Could not create the application invitation." });
        return;
      }
      applicationInviteTokenId = applicationInvite.id;
    }
    let posterAttachments: Awaited<ReturnType<typeof buildVenueManagerUpdatePosterAttachment>>[] = [];
    if (template === "latest_updates") {
      let registeredManager: VenueManagerUpdateRecipient | undefined;
      try {
        const audience = await getVenueManagerUpdateRecipients({ excludeRecentlyContacted: false });
        registeredManager = audience.registeredManagers.find(
          (recipient) => recipient.email === recipientEmail,
        );
      } catch (err) {
        req.log?.warn({ err }, "Unable to prepare a venue QR poster for the individual update email");
        res.status(503).json({ message: "The venue QR posters could not be prepared. No email was sent." });
        return;
      }
      if (!registeredManager) {
        res.status(409).json({
          message: "This address is not linked to an active Venue Manager account, so no email was sent. Use the invitation template for a prospect or send the manager update to an active account.",
        });
        return;
      }
      try {
        posterAttachments = [await buildVenueManagerUpdatePosterAttachment(registeredManager)];
      } catch (err) {
        req.log?.warn({ err }, "Unable to prepare a venue QR poster for the individual update email");
        res.status(503).json({ message: "The venue QR posters could not be prepared. No email was sent." });
        return;
      }
    }
    const outreachLogId = await createVenueOutreachLog({
      applicationInviteTokenId,
      placeId: parsed.data.placeId ?? null,
      businessName,
      recipientEmail,
      template,
      kind: template === "latest_updates" || template === "latest_updates_prospect"
        ? "manager_announcement"
        : "new_venue_outreach",
      actorUid: adminActorUid(req),
    });
    let gmailRfcMessageId: string | null = null;
    let gmailThreadId: string | null = null;
    try {
      const sendResult = await sendNewVenueOutreachEmailWithResult({
        to: recipientEmail,
        businessName,
        template,
        ...(applicationUrl ? { applicationUrl, applicationExpiresAt } : {}),
        ...(posterAttachments.length > 0 ? { attachments: posterAttachments } : {}),
      });
      gmailRfcMessageId = sendResult.rfcMessageId;
      gmailThreadId = sendResult.gmailThreadId;
    } catch (err) {
      const deliveryStatus = gmailFailureStatus(err);
      await finishVenueOutreachLog(outreachLogId, deliveryStatus);
      req.log?.warn({ err }, "Unable to confirm new venue outreach delivery");
      res.status(503).json({ message: deliveryStatus === "failed"
        ? "The email was not sent. It is marked Failed and can be cleared from Venue Admin."
        : "Delivery could not be confirmed. Check the connected Gmail Sent folder before trying again." });
      return;
    }
    await finishVenueOutreachLog(outreachLogId, "sent", gmailRfcMessageId, gmailThreadId);
    if (applicationInviteTokenId !== null) {
      const previousInvites = await db
        .select({ id: venueApplicationInviteTokensTable.id })
        .from(venueApplicationInviteTokensTable)
        .where(and(
          eq(venueApplicationInviteTokensTable.invitedEmail, recipientEmail),
          eq(venueApplicationInviteTokensTable.businessName, businessName),
          ne(venueApplicationInviteTokensTable.id, applicationInviteTokenId),
          isNull(venueApplicationInviteTokensTable.consumedAt),
          gt(venueApplicationInviteTokensTable.expiresAt, new Date()),
        ));
      const previousInviteIds = previousInvites.map((invite) => invite.id);
      if (previousInviteIds.length > 0) {
        const supersededAt = new Date();
        await db.update(venueOutreachEmailLogsTable)
          .set({ supersededAt })
          .where(inArray(
            venueOutreachEmailLogsTable.applicationInviteTokenId,
            previousInviteIds,
          ));
        await db.update(venueApplicationInviteTokensTable)
          .set({ expiresAt: supersededAt })
          .where(inArray(venueApplicationInviteTokensTable.id, previousInviteIds));
      }
    }
    res.status(201).json({ emailSent: true, recipientEmail });
  },
);

/**
 * A first contact with a venue's public email is not a registration invitation:
 * it creates no token and must not start the venue's 14-day deadline.
 */
router.post(
  "/admin/venue-owner/applications/:id/contact-request",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const profileId = parseProfileId(req.params["id"]);
    const parsed = z.object({ recipientEmail: z.string().trim().email().max(255) }).safeParse(req.body);
    if (profileId === null || !parsed.success) {
      res.status(400).json({ message: "Enter a valid recipient email address." });
      return;
    }
    const [profile] = await db.select({
      id: venueOwnerProfilesTable.id,
      businessName: venueOwnerProfilesTable.businessName,
      coverPhotoUrl: venueOwnerProfilesTable.coverPhotoUrl,
      ownerUid: venueOwnerProfilesTable.ownerUid,
    }).from(venueOwnerProfilesTable).where(and(
      eq(venueOwnerProfilesTable.id, profileId),
      eq(venueOwnerProfilesTable.applicationStatus, "approved"),
    )).limit(1);
    if (!profile) {
      res.status(404).json({ message: "Approved venue not found." });
      return;
    }
    if (profile.ownerUid.startsWith("admin-managed:") || await checkHasClaimedVenueManager(profile.id)) {
      res.status(409).json({ message: "This venue already has management access or is managed directly by the admin team." });
      return;
    }
    const recipientEmail = parsed.data.recipientEmail.toLowerCase();
    const outreachLogId = await createVenueOutreachLog({
      venueOwnerProfileId: profile.id,
      businessName: profile.businessName,
      recipientEmail,
      template: "contact_request",
      kind: "contact_request",
      actorUid: adminActorUid(req),
    });
    let sendResult: Awaited<ReturnType<typeof sendVenueContactRequestEmail>>;
    try {
      sendResult = await sendVenueContactRequestEmail({
        to: recipientEmail,
        businessName: profile.businessName,
        coverPhotoUrl: profile.coverPhotoUrl,
      });
    } catch (err) {
      await finishVenueOutreachLog(outreachLogId, gmailFailureStatus(err));
      req.log?.warn({ err, profileId }, "Unable to confirm venue contact-request delivery");
      res.status(503).json({ message: "Delivery could not be confirmed. Check the connected Gmail Sent folder before trying again." });
      return;
    }
    await finishVenueOutreachLog(
      outreachLogId,
      "sent",
      sendResult.rfcMessageId,
      sendResult.gmailThreadId,
    );
    await appendApplicationHistory({
      venueOwnerProfileId: profile.id,
      eventType: "email_sent",
      actorRole: "admin",
      internalNote: "Asked for the venue management contact",
      metadata: {
        template: "contact_request",
        sentTo: recipientEmail,
        outreachLogId,
      },
    });
    res.status(201).json({ emailSent: true, recipientEmail });
  },
);

async function loadVenueRegistrationDraftTargets() {
  const profiles = await db
    .select({
      profileId: venueOwnerProfilesTable.id,
      businessName: venueOwnerProfilesTable.businessName,
      contactEmail: venueOwnerProfilesTable.contactEmail,
      ownerUid: venueOwnerProfilesTable.ownerUid,
      applicationStatus: venueOwnerProfilesTable.applicationStatus,
      activationExempt: venueActivationPoliciesTable.exempt,
      unlistedAt: venueActivationPoliciesTable.unlistedAt,
      businessId: venueBusinessesTable.id,
    })
    .from(venueOwnerProfilesTable)
    .leftJoin(
      venueActivationPoliciesTable,
      eq(venueActivationPoliciesTable.profileId, venueOwnerProfilesTable.id),
    )
    .leftJoin(
      venueBusinessesTable,
      eq(venueBusinessesTable.venueOwnerProfileId, venueOwnerProfilesTable.id),
    );

  return Promise.all(
    VENUE_REGISTRATION_DRAFT_TARGETS.map(async (pdfFilename) => {
      const matches = profiles.filter(
        (profile) => venueDraftNameMatchesBusinessName(pdfFilename, profile.businessName),
      );
      if (matches.length !== 1) {
        return {
          profileId: null,
          businessName: venueNameFromDraftPdf(pdfFilename),
          contactEmail: null,
          pdfFilename,
          eligible: false,
          ineligibilityReason: matches.length === 0
            ? "No matching venue record was found."
            : "More than one matching venue record was found.",
        };
      }

      const profile = matches[0]!;
      const contactEmail = profile.contactEmail?.trim() || null;
      let ineligibilityReason: string | null = null;
      if (profile.applicationStatus !== "approved") {
        ineligibilityReason = "The venue is not approved.";
      } else if (profile.ownerUid.startsWith("admin-managed:")) {
        ineligibilityReason = "This venue is managed directly in Venue Admin.";
      } else if (!contactEmail || !z.string().email().safeParse(contactEmail).success) {
        ineligibilityReason = "The approved venue record has no contact email.";
      } else if (!profile.businessId) {
        ineligibilityReason = "The venue business record is not set up.";
      } else if (!profile.activationExempt) {
        ineligibilityReason = "The venue does not have the required activation exception.";
      } else if (profile.unlistedAt) {
        ineligibilityReason = "The venue is currently delisted.";
      } else if (await checkHasClaimedVenueManager(profile.profileId)) {
        ineligibilityReason = "A venue manager has already claimed this venue.";
      }

      return {
        profileId: profile.profileId,
        businessName: profile.businessName,
        contactEmail,
        pdfFilename,
        eligible: ineligibilityReason === null,
        ineligibilityReason,
      };
    }),
  );
}

function parseRegistrationDraftPdf(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  express.raw({ type: "application/pdf", limit: "3mb" })(req, res, (error) => {
    if (
      error &&
      typeof error === "object" &&
      "type" in error &&
      error.type === "entity.too.large"
    ) {
      res.status(413).json({ message: "The optimized PDF must be smaller than 3 MB." });
      return;
    }
    next(error);
  });
}

router.get(
  "/admin/venue-owner/registration-draft-targets",
  requireAdminSession,
  async (_req: Request, res: Response) => {
    const response = GetVenueRegistrationDraftTargetsResponse.parse({
      targets: await loadVenueRegistrationDraftTargets(),
    });
    res.json(response);
  },
);

/**
 * Create an unsent Gmail draft for a fixed venue/PDF pair. Operation history
 * prevents a lost response from silently creating a duplicate on retry.
 */
router.post(
  "/admin/venue-owner/applications/:id/registration-draft",
  requireAdminSession,
  parseRegistrationDraftPdf,
  async (req: Request, res: Response) => {
    const profileId = Number(req.params["id"]);
    const operationHeader = CreateVenueRegistrationDraftHeader.safeParse({
      "X-Venue-Draft-Operation": req.get("X-Venue-Draft-Operation") ?? "",
    });
    const operationId = operationHeader.success
      ? operationHeader.data["X-Venue-Draft-Operation"]
      : "";
    if (
      !Number.isInteger(profileId) ||
      profileId <= 0 ||
      !operationHeader.success ||
      !z.string().uuid().safeParse(operationId).success
    ) {
      res.status(400).json({ message: "A valid venue ID and draft operation ID are required." });
      return;
    }

    const requestContentType = req.get("Content-Type")
      ?.split(";")[0]
      ?.trim()
      .toLowerCase();
    if (requestContentType !== "application/pdf") {
      res.status(415).json({ message: "Upload the PDF using application/pdf." });
      return;
    }

    const rawBody: unknown = req.body;
    if (
      typeof rawBody === "string" ||
      Array.isArray(rawBody) ||
      !Buffer.isBuffer(rawBody)
    ) {
      res.status(400).json({ message: "Upload a valid PDF file." });
      return;
    }
    const pdf: Buffer = rawBody;
    if (pdf.length < 5 || pdf.subarray(0, 5).toString("ascii") !== "%PDF-") {
      res.status(400).json({ message: "Upload a valid PDF file." });
      return;
    }

    const targets = await loadVenueRegistrationDraftTargets();
    const target = targets.find((entry) => entry.profileId === profileId);
    if (!target || !target.eligible || !target.contactEmail) {
      res.status(409).json({
        message: target?.ineligibilityReason ?? "This venue is not eligible for a registration draft.",
      });
      return;
    }
    if (!isExpectedVenueRegistrationDraftPdf(target.pdfFilename, pdf)) {
      res.status(400).json({
        message: "This PDF does not match the approved introduction file for the selected venue.",
      });
      return;
    }

    const previousEvents = await db
      .select({ metadata: venueApplicationHistoryTable.metadata })
      .from(venueApplicationHistoryTable)
      .where(
        and(
          eq(venueApplicationHistoryTable.venueOwnerProfileId, profileId),
          eq(venueApplicationHistoryTable.eventType, "review_note_added"),
        ),
      )
      .orderBy(desc(venueApplicationHistoryTable.createdAt))
      .limit(50);
    const previousOperation = previousEvents.find(
      (event) => event.metadata?.["registrationDraftOperationId"] === operationId,
    );
    const previousStatus = previousOperation?.metadata?.["registrationDraftStatus"];
    if (previousStatus === "created") {
      const response = CreateVenueRegistrationDraftResponse.parse({
        profileId,
        businessName: target.businessName,
        recipientEmail: target.contactEmail,
        pdfFilename: target.pdfFilename,
        status: "already_created",
        draftId: previousOperation?.metadata?.["gmailDraftId"] ?? null,
        expiresAt: previousOperation?.metadata?.["expiresAt"] ?? null,
        message: "This operation already created an unsent Gmail draft.",
      });
      res.status(200).json(response);
      return;
    }
    if (previousStatus === "pending" || previousStatus === "uncertain") {
      const response = CreateVenueRegistrationDraftResponse.parse({
        profileId,
        businessName: target.businessName,
        recipientEmail: target.contactEmail,
        pdfFilename: target.pdfFilename,
        status: "uncertain",
        draftId: null,
        expiresAt: null,
        message: "A previous attempt may have created a draft. Check Gmail Drafts before retrying.",
      });
      res.status(202).json(response);
      return;
    }

    const managerBaseUrl = process.env["VENUE_MANAGER_BASE_URL"];
    if (!managerBaseUrl) {
      res.status(503).json({ message: "Registration links are not configured on this server." });
      return;
    }
    let parsedBaseUrl: URL;
    try {
      parsedBaseUrl = new URL(managerBaseUrl);
    } catch {
      res.status(503).json({ message: "Registration links are not configured with a valid URL." });
      return;
    }
    if (parsedBaseUrl.protocol !== "https:" || parsedBaseUrl.username || parsedBaseUrl.password) {
      res.status(503).json({ message: "Registration links require a secure Venue Manager URL." });
      return;
    }

    const [business] = await db
      .select({ id: venueBusinessesTable.id })
      .from(venueBusinessesTable)
      .where(eq(venueBusinessesTable.venueOwnerProfileId, profileId))
      .limit(1);
    if (!business) {
      res.status(409).json({ message: "The venue business record is not set up." });
      return;
    }

    const existingDeadline = await getRegistrationDeadline(profileId);
    if (existingDeadline && existingDeadline <= new Date()) {
      res.status(409).json({ message: "The registration deadline has passed. Reinstate the venue before creating a new link." });
      return;
    }
    const expiresAt = existingDeadline ?? new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
    const rawToken = crypto.randomBytes(32).toString("base64url");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("base64url");
    const [registrationToken] = await db
      .insert(venueManagerRegistrationTokensTable)
      .values({
        businessId: business.id,
        tokenHash,
        invitedEmail: target.contactEmail.toLowerCase(),
        expiresAt,
      })
      .returning({ id: venueManagerRegistrationTokensTable.id });
    if (!registrationToken) {
      res.status(500).json({ message: "Could not create the registration invitation." });
      return;
    }

    const writeOperationNote = async (
      status: "pending" | "created" | "failed" | "uncertain",
      metadata: Record<string, unknown> = {},
    ) => appendApplicationHistory({
      venueOwnerProfileId: profileId,
      eventType: "review_note_added",
      actorRole: "admin",
      internalNote: "Prepared an unsent Venue Manager registration email draft.",
      metadata: {
        registrationDraftOperationId: operationId,
        registrationDraftStatus: status,
        pdfFilename: target.pdfFilename,
        ...metadata,
      },
    });

    try {
      await writeOperationNote("pending", { expiresAt: expiresAt.toISOString() });
    } catch {
      await db
        .delete(venueManagerRegistrationTokensTable)
        .where(eq(venueManagerRegistrationTokensTable.id, registrationToken.id));
      res.status(500).json({ message: "Could not record the draft operation." });
      return;
    }

    const registrationUrl = `${managerBaseUrl.replace(/\/$/, "")}/register?token=${rawToken}`;
    let emailContent: ReturnType<typeof buildRegistrationLinkEmailContent>;
    try {
      emailContent = buildRegistrationLinkEmailContent({
        to: target.contactEmail,
        businessName: target.businessName,
        coverPhotoUrl: null,
        registrationUrl,
        expiresAt,
        registrationDeadline: existingDeadline ?? expiresAt,
      });
    } catch {
      await db
        .delete(venueManagerRegistrationTokensTable)
        .where(eq(venueManagerRegistrationTokensTable.id, registrationToken.id));
      await writeOperationNote("failed", { expiresAt: expiresAt.toISOString() });
      res.status(502).json({ message: "Could not prepare the registration email draft." });
      return;
    }

    try {
      const gmailDraft = await createGmailHtmlDraft({
        to: target.contactEmail,
        ...emailContent,
        headers: { "X-Met-Venue-Registration-Draft-Operation": operationId },
        attachments: [{
          filename: target.pdfFilename,
          content: pdf,
          contentType: "application/pdf",
        }],
      });
      try {
        await writeOperationNote("created", {
          gmailDraftId: gmailDraft.draftId,
          expiresAt: expiresAt.toISOString(),
        });
      } catch {
        res.status(202).json(CreateVenueRegistrationDraftResponse.parse({
          profileId,
          businessName: target.businessName,
          recipientEmail: target.contactEmail,
          pdfFilename: target.pdfFilename,
          status: "uncertain",
          draftId: null,
          expiresAt: null,
          message: "Gmail accepted the draft, but its result could not be recorded. Check Gmail Drafts before retrying.",
        }));
        return;
      }

      res.status(201).json(CreateVenueRegistrationDraftResponse.parse({
        profileId,
        businessName: target.businessName,
        recipientEmail: target.contactEmail,
        pdfFilename: target.pdfFilename,
        status: "created",
        draftId: gmailDraft.draftId,
        expiresAt: expiresAt.toISOString(),
        message: "Unsent Gmail draft created.",
      }));
    } catch (error) {
      const uncertain = gmailFailureStatus(error) === "delivery_uncertain";
      if (!uncertain) {
        await db
          .delete(venueManagerRegistrationTokensTable)
          .where(eq(venueManagerRegistrationTokensTable.id, registrationToken.id));
      }
      try {
        await writeOperationNote(uncertain ? "uncertain" : "failed", {
          expiresAt: expiresAt.toISOString(),
        });
      } catch {
        // The original pending marker still prevents a blind duplicate retry.
      }
      const response = CreateVenueRegistrationDraftResponse.parse({
        profileId,
        businessName: target.businessName,
        recipientEmail: target.contactEmail,
        pdfFilename: target.pdfFilename,
        status: uncertain ? "uncertain" : "failed",
        draftId: null,
        expiresAt: uncertain ? expiresAt.toISOString() : null,
        message: uncertain
          ? "Draft creation could not be confirmed. Check Gmail Drafts before retrying."
          : "Gmail could not create the draft.",
      });
      res.status(uncertain ? 202 : 502).json(response);
    }
  },
);

/**
 * POST /admin/venue-owner/applications/:id/registration-link
 * Generates a one-time owner registration token for an approved venue.
 * Pass `{ sendEmail: true }` in the body to also email the link directly
  * to the venue owner's contact address (requires connected Gmail + VENUE_MANAGER_BASE_URL).
 * Response includes `emailSent` (boolean) and `contactEmail` so the portal
 * can show confirmation or fall back to copy-paste.
 */
router.post(
  "/admin/venue-owner/applications/:id/registration-link",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const requestBody = z.object({
      sendEmail: z.boolean().default(false),
      recipientEmail: z.string().trim().email().max(255).optional(),
      template: z.enum(["registration", "registration_with_video"]).default("registration"),
    }).safeParse(req.body ?? {});
    if (!requestBody.success) {
      res.status(400).json({ message: "Enter a valid manager email and invitation template." });
      return;
    }
    const profileId = parseProfileId(req.params["id"]);
    if (profileId === null) {
      res.status(400).json({ message: "Invalid profile id" });
      return;
    }
    const [profile] = await db
      .select({
        id: venueOwnerProfilesTable.id,
        businessName: venueOwnerProfilesTable.businessName,
        contactEmail: venueOwnerProfilesTable.contactEmail,
        coverPhotoUrl: venueOwnerProfilesTable.coverPhotoUrl,
        ownerUid: venueOwnerProfilesTable.ownerUid,
      })
      .from(venueOwnerProfilesTable)
      .where(
        and(
          eq(venueOwnerProfilesTable.id, profileId),
          eq(venueOwnerProfilesTable.applicationStatus, "approved"),
        ),
      )
      .limit(1);
    if (!profile) {
      res.status(404).json({ message: "Approved application not found." });
      return;
    }
    if (profile.ownerUid.startsWith("admin-managed:")) {
      res.status(409).json({ message: "This venue is managed directly in Venue Admin and has no owner invitation." });
      return;
    }
    if (await checkHasClaimedVenueManager(profile.id)) {
      res.status(409).json({ message: "This venue already has a registered manager." });
      return;
    }
    const recipient = requestBody.data.recipientEmail === undefined
      ? profile.contactEmail
      : requestBody.data.recipientEmail;
    if (!recipient) {
      res.status(400).json({ message: "Enter the email address of the manager who should register this venue." });
      return;
    }
    const invitedEmail = recipient.toLowerCase();
    if (requestBody.data.sendEmail && !process.env["VENUE_MANAGER_BASE_URL"]) {
      res.status(503).json({ message: "Registration email delivery is not configured on this server." });
      return;
    }
    const [business] = await db
      .select({ id: venueBusinessesTable.id })
      .from(venueBusinessesTable)
      .where(eq(venueBusinessesTable.venueOwnerProfileId, profile.id))
      .limit(1);
    if (!business) {
      res.status(409).json({ message: "Business record not set up yet — try again shortly." });
      return;
    }
    const rawToken = crypto.randomBytes(32).toString("base64url");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("base64url");
    const existingDeadline = await getRegistrationDeadline(profile.id);
    if (existingDeadline && existingDeadline <= new Date()) {
      res.status(409).json({ message: "The 14-day registration deadline has passed. Reinstate the venue before sending a new invitation." });
      return;
    }
    const expiresAt = existingDeadline ?? new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
    const [registrationToken] = await db
      .insert(venueManagerRegistrationTokensTable)
      .values({ businessId: business.id, tokenHash, invitedEmail, expiresAt })
      .returning({ id: venueManagerRegistrationTokensTable.id });
    if (!registrationToken) {
      res.status(500).json({ message: "Could not create the registration invitation." });
      return;
    }

    // Optionally send the link by email when the caller requests it.
    let emailSent = false;
    let emailError: "not_configured" | "auth_failed" | "gmail_connection_failed" | "delivery_failed" | null = null;
    let outreachLogId: number | null = null;
    if (requestBody.data.sendEmail) {
      const baseUrl = process.env["VENUE_MANAGER_BASE_URL"];
      if (baseUrl) {
        const registrationUrl = `${baseUrl.replace(/\/$/, "")}/register?token=${rawToken}`;
        try {
          outreachLogId = await createVenueOutreachLog({
            venueOwnerProfileId: profile.id,
            registrationTokenId: registrationToken.id,
            businessName: profile.businessName,
            recipientEmail: invitedEmail,
            template: requestBody.data.template,
            kind: "registration_invite",
            actorUid: adminActorUid(req),
          });
          const sendResult = await sendRegistrationLinkEmailWithResult({
            to: invitedEmail,
            businessName: profile.businessName,
            coverPhotoUrl: profile.coverPhotoUrl,
            registrationUrl,
            expiresAt,
            registrationDeadline: existingDeadline ?? expiresAt,
            includeAppIntro: requestBody.data.template === "registration_with_video",
          });
          emailSent = sendResult.emailSent;
          if (!emailSent) emailError = "not_configured";
          await finishVenueOutreachLog(
            outreachLogId,
            emailSent ? "sent" : "failed",
            sendResult.rfcMessageId,
            sendResult.gmailThreadId,
          );
        } catch (err) {
          const code = (err as { code?: string }).code;
          emailError = code === "GMAIL_AUTH" ? "gmail_connection_failed"
            : code === "EAUTH" ? "auth_failed" : "delivery_failed";
          if (outreachLogId !== null) {
            await finishVenueOutreachLog(
              outreachLogId,
              gmailFailureStatus(err),
            );
          }
          logger.warn({ err, to: invitedEmail }, "Failed to send registration link email");
        }
        if (emailSent) {
          await recordVenueInvitation(profile.id);
          // Record so the claim-link overdue alert cron knows a link was sent.
          await appendApplicationHistory({
            venueOwnerProfileId: profile.id,
            eventType: "email_sent",
            actorRole: "admin",
            internalNote: "Registration link sent via admin portal",
            metadata: {
              registrationLink: true,
              template: requestBody.data.template,
              sentTo: invitedEmail,
              ...(outreachLogId !== null ? { outreachLogId } : {}),
            },
          });

          // Keep previous one-time links usable until the replacement email is
          // confirmed. The registration deadline remains unchanged on resends.
          const previousTokens = await db
            .select({ id: venueManagerRegistrationTokensTable.id })
            .from(venueManagerRegistrationTokensTable)
            .where(and(
              eq(venueManagerRegistrationTokensTable.businessId, business.id),
              ne(venueManagerRegistrationTokensTable.id, registrationToken.id),
              isNull(venueManagerRegistrationTokensTable.consumedAt),
              gt(venueManagerRegistrationTokensTable.expiresAt, new Date()),
            ));
          const previousTokenIds = previousTokens.map((token) => token.id);
          if (previousTokenIds.length > 0) {
            await db.update(venueOutreachEmailLogsTable)
              .set({ supersededAt: new Date() })
              .where(inArray(venueOutreachEmailLogsTable.registrationTokenId, previousTokenIds));
            await db.delete(venueManagerRegistrationTokensTable)
              .where(inArray(venueManagerRegistrationTokensTable.id, previousTokenIds));
          }
        }
      } else {
        emailError = "not_configured";
      }
    }

    res.status(201).json({
      token: rawToken,
      expiresAt: expiresAt.toISOString(),
      emailSent,
      emailError,
      contactEmail: invitedEmail,
    });
  },
);

/**
 * POST /admin/venue-owner/applications/:id/reject
 */
router.post(
  "/admin/venue-owner/applications/:id/reject",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const profileId = parseProfileId(req.params["id"]);
    if (profileId === null) {
      res.status(400).json({ message: "Invalid profile id" });
      return;
    }
    const parsed = z
      .object({
        reason: z.string().trim().min(3).max(500),
        internalNote: reviewNoteSchema.optional(),
        expectedStatus: z.enum(venueApplicationStatuses).optional(),
      })
      .safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ message: "A rejection reason of at least 3 characters is required" });
      return;
    }

    const now = new Date();
    const result = await transitionApplication({
      profileId,
      allowedFrom: REVIEWABLE_STATUSES,
      expectedStatus: parsed.data.expectedStatus,
      toStatus: "rejected",
      eventType: "rejected",
      patch: {
        isApproved: false,
        isVerified: false,
        rejectionReason: parsed.data.reason,
        reviewedAt: now,
        rejectedAt: now,
      },
      applicantMessage: parsed.data.reason,
      internalNote: parsed.data.internalNote ?? null,
      conflictMessage: "This application is no longer awaiting review",
    });
    if (!result.ok) {
      res.status(result.status).json({ message: result.message, currentStatus: result.currentStatus });
      return;
    }

    await notifyApplicant(req, result.profile, {
      title: "Venue application update",
      body: `Your venue application for "${result.profile.businessName}" was not approved. Reason: ${parsed.data.reason}`,
      type: "venue_owner_rejected",
    });

    if (result.profile.contactEmail) {
      const rejectedEmailTo = result.profile.contactEmail;
      const rejectedEmailProfileId = result.profile.id;
      const rejectedEmailBusinessName = result.profile.businessName;
      (async () => {
        try {
          await sendVenueRejectedEmail({
            to: rejectedEmailTo,
            businessName: rejectedEmailBusinessName,
            reason: parsed.data.reason,
          });
          await appendApplicationHistory({
            venueOwnerProfileId: rejectedEmailProfileId,
            eventType: "email_sent",
            actorRole: "system",
            metadata: {
              to: rejectedEmailTo,
              subject: `Update on your venue application for "${rejectedEmailBusinessName}"`,
            },
          });
        } catch (err) {
          logger.warn({ err, profileId: rejectedEmailProfileId }, "Failed to send venue rejected email");
        }
      })();
    }

    res.json({ profile: serializeApplicationProfile(result.profile) });
  },
);

/**
 * POST /admin/venue-owner/applications/:id/request-changes
 * Hands the application back to the applicant without burning the claim: the
 * venue stays reserved for them while they fix what the reviewer flagged.
 */
router.post(
  "/admin/venue-owner/applications/:id/request-changes",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const profileId = parseProfileId(req.params["id"]);
    if (profileId === null) {
      res.status(400).json({ message: "Invalid profile id" });
      return;
    }
    const parsed = z
      .object({
        message: z.string().trim().min(3).max(500),
        internalNote: reviewNoteSchema.optional(),
        expectedStatus: z.enum(venueApplicationStatuses).optional(),
      })
      .safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        message: "Tell the applicant what to change (at least 3 characters)",
      });
      return;
    }

    const result = await transitionApplication({
      profileId,
      allowedFrom: REVIEWABLE_STATUSES,
      expectedStatus: parsed.data.expectedStatus,
      toStatus: "changes_requested",
      eventType: "changes_requested",
      patch: {
        isApproved: false,
        isVerified: false,
        rejectionReason: parsed.data.message,
        reviewedAt: new Date(),
      },
      applicantMessage: parsed.data.message,
      internalNote: parsed.data.internalNote ?? null,
      conflictMessage: "This application is no longer awaiting review",
    });
    if (!result.ok) {
      res.status(result.status).json({ message: result.message, currentStatus: result.currentStatus });
      return;
    }

    await notifyApplicant(req, result.profile, {
      title: "Update needed for your venue application",
      body: `We need a change before approving "${result.profile.businessName}": ${parsed.data.message}`,
      type: "venue_owner_changes_requested",
    });

    if (result.profile.contactEmail) {
      const changesEmailTo = result.profile.contactEmail;
      const changesEmailProfileId = result.profile.id;
      const changesEmailBusinessName = result.profile.businessName;
      (async () => {
        try {
          await sendVenueChangesRequestedEmail({
            to: changesEmailTo,
            businessName: changesEmailBusinessName,
            notes: parsed.data.message,
          });
          await appendApplicationHistory({
            venueOwnerProfileId: changesEmailProfileId,
            eventType: "email_sent",
            actorRole: "system",
            metadata: {
              to: changesEmailTo,
              subject: "Action needed: changes requested for your venue application",
            },
          });
        } catch (err) {
          logger.warn({ err, profileId: changesEmailProfileId }, "Failed to send venue changes-requested email");
        }
      })();
    }

    res.json({ profile: serializeApplicationProfile(result.profile) });
  },
);

/**
 * POST /admin/venue-owner/applications/:id/withdraw
 * Administrative withdrawal (duplicate submission, applicant asked by email,
 * spam). Terminal, and releases the venue for a future claim.
 */
router.post(
  "/admin/venue-owner/applications/:id/withdraw",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const profileId = parseProfileId(req.params["id"]);
    if (profileId === null) {
      res.status(400).json({ message: "Invalid profile id" });
      return;
    }
    const parsed = z
      .object({
        reason: z.string().trim().min(3).max(500),
        internalNote: reviewNoteSchema.optional(),
        expectedStatus: z.enum(venueApplicationStatuses).optional(),
      })
      .safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ message: "A withdrawal reason of at least 3 characters is required" });
      return;
    }

    const result = await transitionApplication({
      profileId,
      allowedFrom: [...REVIEWABLE_STATUSES, "changes_requested"],
      expectedStatus: parsed.data.expectedStatus,
      toStatus: "withdrawn",
      eventType: "withdrawn",
      patch: {
        isApproved: false,
        isVerified: false,
        withdrawnAt: new Date(),
      },
      applicantMessage: parsed.data.reason,
      internalNote: parsed.data.internalNote ?? null,
      conflictMessage: "This application can no longer be withdrawn",
    });
    if (!result.ok) {
      res.status(result.status).json({ message: result.message, currentStatus: result.currentStatus });
      return;
    }

    await notifyApplicant(req, result.profile, {
      title: "Venue application withdrawn",
      body: `Your venue application for "${result.profile.businessName}" was withdrawn. Reason: ${parsed.data.reason}`,
      type: "venue_owner_withdrawn",
    });

    res.json({ profile: serializeApplicationProfile(result.profile) });
  },
);

/**
 * POST /admin/venue-owner/applications/:id/notes
 * Records an internal reviewer note without changing the application state.
 * Never surfaced to the applicant.
 */
router.post(
  "/admin/venue-owner/applications/:id/notes",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const profileId = parseProfileId(req.params["id"]);
    if (profileId === null) {
      res.status(400).json({ message: "Invalid profile id" });
      return;
    }
    const parsed = z.object({ internalNote: reviewNoteSchema }).safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ message: "An internal note is required" });
      return;
    }

    const [profile] = await db
      .select()
      .from(venueOwnerProfilesTable)
      .where(eq(venueOwnerProfilesTable.id, profileId))
      .limit(1);
    if (!profile) {
      res.status(404).json({ message: "Application not found" });
      return;
    }

    await appendApplicationHistory({
      venueOwnerProfileId: profile.id,
      eventType: "review_note_added",
      fromStatus: profile.applicationStatus as VenueApplicationStatus,
      toStatus: profile.applicationStatus as VenueApplicationStatus,
      actorRole: "admin",
      internalNote: parsed.data.internalNote,
    });

    res.status(201).json({ profile: serializeApplicationProfile(profile) });
  },
);

/**
 * DELETE /admin/venue-owner/venues/:id
 * Permanently deletes a venue profile and all associated data (business record,
 * manager accounts, events, rewards, announcements, application history).
 * Irreversible — requires admin session.
 */
router.delete(
  "/admin/venue-owner/venues/:id",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const profileId = parseProfileId(req.params["id"]);
    if (profileId === null) {
      res.status(400).json({ message: "Invalid profile id" });
      return;
    }

    const [profile] = await db
      .select()
      .from(venueOwnerProfilesTable)
      .where(eq(venueOwnerProfilesTable.id, profileId))
      .limit(1);

    if (!profile) {
      res.status(404).json({ message: "Venue not found" });
      return;
    }

    try {
      await db.transaction(async (tx) => {
        const venueFileUrls = await deleteVenueOwnerProfile(tx, profile);
        // Retain the DB references for a retry if owned file cleanup fails.
        // Already-removed files are safe to retry (ignoreNotFound).
        await deleteVenueStorageFiles(venueFileUrls, { profileId }, { requireComplete: true });
      });
    } catch (err) {
      req.log.error({ err, profileId }, "Admin venue deletion could not finish");
      res.status(503).json({
        message: "Venue deletion could not finish. The venue records were kept so you can retry. Some files may already have been removed.",
      });
      return;
    }

    logger.info(
      { profileId, businessName: profile.businessName, placeId: profile.placeId },
      "Admin permanently deleted venue",
    );
    res.status(200).json(DeleteAdminVenueResponse.parse({ message: "Venue deleted successfully" }));
  },
);

// ---------------------------------------------------------------------------
// POST /api/venue-owner/upload-photo
// Upload a cover photo or logo for the venue owner profile.
// Saves to venue-profile-photos/{uid}/{photoType}-{timestamp}.{ext}
// ---------------------------------------------------------------------------
const ALLOWED_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic"] as const;

router.post(
  "/venue-owner/upload-photo",
  requireUid,
  venueOwnerMediaUploadLimit,
  async (req, res): Promise<void> => {
    const uid = req.uid!;
    const { base64, contentType = "image/jpeg", photoType } = req.body as {
      base64?: string;
      contentType?: string;
      photoType?: string;
    };

    if (!base64 || typeof base64 !== "string") {
      res.status(400).json({ message: "base64 image data required" });
      return;
    }
    if (photoType !== "cover" && photoType !== "logo") {
      res.status(400).json({ message: "photoType must be 'cover' or 'logo'" });
      return;
    }
    if (!ALLOWED_PHOTO_TYPES.includes(contentType as typeof ALLOWED_PHOTO_TYPES[number])) {
      res.status(400).json({ message: "Unsupported type. Use JPEG, PNG, or WEBP." });
      return;
    }

    const ext = contentType === "image/png" ? "png" : contentType === "image/webp" ? "webp" : "jpg";
    const objectPath = `venue-profile-photos/${uid}/${photoType}-${Date.now()}.${ext}`;
    const buf = Buffer.from(base64, "base64");
    const bucket = adminStorage().bucket();
    const file = bucket.file(objectPath);

    try {
      await file.save(buf, { contentType, resumable: false });
    } catch (err) {
      logger.error({ err, uid }, "venue profile photo upload failed");
      res.status(500).json({ message: "Upload failed. Please try again." });
      return;
    }

    try {
      await file.makePublic();
      res.json({ url: `https://storage.googleapis.com/${bucket.name}/${objectPath}` });
      return;
    } catch { /* fall through to signed-token path */ }

    const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    try {
      await file.setMetadata({ metadata: { firebaseStorageDownloadTokens: token } });
    } catch (err) {
      logger.error({ err, uid }, "setMetadata failed for venue profile photo");
      res.status(500).json({ message: "Upload failed. Please try again." });
      return;
    }
    res.json({
      url:
        `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/` +
        `${encodeURIComponent(objectPath)}?alt=media&token=${token}`,
    });
  },
);

// ---------------------------------------------------------------------------
// POST /api/venue-owner/upload-verification-doc
// Accepts a base64-encoded image of a verification document (business
// licence, utility bill, lease, etc.), stores it in Firebase Storage under
// venue-verification-docs/{uid}/, and returns a public download URL that the
// caller can save as verificationDocUrl on their application.
// ---------------------------------------------------------------------------
const ALLOWED_DOC_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
] as const;

router.post(
  "/venue-owner/upload-verification-doc",
  requireUid,
  venueOwnerMediaUploadLimit,
  async (req, res): Promise<void> => {
    const uid = req.uid!;
    const { base64, contentType = "image/jpeg" } = req.body as {
      base64?: string;
      contentType?: string;
    };

    if (!base64 || typeof base64 !== "string") {
      res.status(400).json({ message: "base64 image data required" });
      return;
    }
    if (!ALLOWED_DOC_TYPES.includes(contentType as typeof ALLOWED_DOC_TYPES[number])) {
      res.status(400).json({ message: "Unsupported type. Use JPEG, PNG, WEBP, or HEIC." });
      return;
    }

    const ext =
      contentType === "image/png"
        ? "png"
        : contentType === "image/webp"
          ? "webp"
          : "jpg";
    const objectPath = `venue-verification-docs/${uid}/${Date.now()}.${ext}`;
    const buf = Buffer.from(base64, "base64");
    const bucket = adminStorage().bucket();
    const file = bucket.file(objectPath);

    try {
      await file.save(buf, { contentType, resumable: false });
    } catch (err) {
      logger.error({ err, uid }, "venue verification doc upload failed");
      res.status(500).json({ message: "Upload failed. Please try again." });
      return;
    }

    // Attempt to make the file publicly readable.
    try {
      await file.makePublic();
      res.json({
        url: `https://storage.googleapis.com/${bucket.name}/${objectPath}`,
      });
      return;
    } catch { /* fall through to signed-token path */ }

    // Fallback: attach a Firebase Storage download token.
    const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    try {
      await file.setMetadata({
        metadata: { firebaseStorageDownloadTokens: token },
      });
    } catch (err) {
      logger.error({ err, uid }, "setMetadata failed for venue verification doc");
      res.status(500).json({ message: "Upload failed. Please try again." });
      return;
    }

    res.json({
      url:
        `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/` +
        `${encodeURIComponent(objectPath)}?alt=media&token=${token}`,
    });
  },
);

// ---------------------------------------------------------------------------
// POST /api/venue-owner/events/upload-image
// POST /api/venue-owner/announcements/upload-image
// Accepts a base64-encoded cover image, stores in Firebase Storage, and
// returns a public URL. Same auth + retry pattern as upload-photo.
// ---------------------------------------------------------------------------
async function handleVenueMediaUpload(
  folder: string,
  uid: string,
  base64: string | undefined,
  contentType: string,
  res: import("express").Response,
  logger: import("pino").Logger,
): Promise<void> {
  if (!base64 || typeof base64 !== "string") {
    res.status(400).json({ message: "base64 image data required" });
    return;
  }
  if (!ALLOWED_PHOTO_TYPES.includes(contentType as typeof ALLOWED_PHOTO_TYPES[number])) {
    res.status(400).json({ message: "Unsupported type. Use JPEG, PNG, or WEBP." });
    return;
  }
  const ext = contentType === "image/png" ? "png" : contentType === "image/webp" ? "webp" : "jpg";
  const objectPath = `${folder}/${uid}/${crypto.randomUUID()}.${ext}`;
  const buf = Buffer.from(base64, "base64");
  const bucket = adminStorage().bucket();
  const file = bucket.file(objectPath);
  try {
    await file.save(buf, { contentType, resumable: false });
  } catch (err) {
    logger.error({ err, uid }, `${folder} upload failed`);
    res.status(500).json({ message: "Upload failed. Please try again." });
    return;
  }
  try {
    await file.makePublic();
    res.json({ url: `https://storage.googleapis.com/${bucket.name}/${objectPath}` });
    return;
  } catch { /* fall through to signed-token path */ }
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  try {
    await file.setMetadata({ metadata: { firebaseStorageDownloadTokens: token } });
  } catch (err) {
    logger.error({ err, uid }, `setMetadata failed for ${folder}`);
    res.status(500).json({ message: "Upload failed. Please try again." });
    return;
  }
  res.json({
    url: `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(objectPath)}?alt=media&token=${token}`,
  });
}

router.post("/venue-owner/events/upload-image", requireUid, venueOwnerMediaUploadLimit, async (req, res): Promise<void> => {
  const { base64, contentType = "image/jpeg" } = req.body as { base64?: string; contentType?: string };
  await handleVenueMediaUpload("venue-event-images", req.uid!, base64, contentType, res, logger);
});

const venueEventImageUploadParser = express.raw({
  type: ["image/jpeg", "image/png"],
  limit: "4mb",
});

router.post(
  "/venue-owner/events/upload-image-file",
  requireUid,
  venueOwnerMediaUploadLimit,
  (req, res, _next): void => {
    venueEventImageUploadParser(req, res, async (parseError) => {
      if (parseError) {
        const status =
          typeof parseError === "object" &&
          parseError !== null &&
          "status" in parseError &&
          parseError.status === 413
            ? 413
            : 400;
        res.status(status).json({
          message:
            status === 413
              ? "This photo is too large. Choose a photo under 4 MB."
              : "Could not read the selected photo.",
        });
        return;
      }

      const uploadId = req.get("X-Upload-Id") ?? "";
      if (!/^[A-Za-z0-9_-]{1,80}$/.test(uploadId)) {
        res.status(400).json({ message: "Invalid photo upload ID." });
        return;
      }
      const contentType = getSupportedImageContentType(req.get("Content-Type") ?? null);
      if (!contentType || !Buffer.isBuffer(req.body) || req.body.length === 0) {
        res.status(400).json({ message: "Unsupported or empty photo upload." });
        return;
      }
      if (!imageMagicMatchesContentType(req.body.subarray(0, 16), contentType)) {
        res.status(400).json({ message: "The photo data does not match its file type." });
        return;
      }

      const ext = contentType === "image/png" ? "png" : "jpg";
      const objectPath = `venue-event-images/${req.uid}/${uploadId}.${ext}`;
      const bucket = adminStorage().bucket();
      const file = bucket.file(objectPath);
      try {
        await file.save(req.body, { contentType, resumable: false });
      } catch (error) {
        logger.error({ err: error, uid: req.uid }, "venue event image upload failed");
        res.status(500).json({ message: "Upload failed. Please try again." });
        return;
      }

      try {
        await file.makePublic();
        res.json({ url: `https://storage.googleapis.com/${bucket.name}/${objectPath}` });
        return;
      } catch {
        // Use the same token URL fallback as existing venue media uploads.
      }
      const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      try {
        await file.setMetadata({ metadata: { firebaseStorageDownloadTokens: token } });
      } catch (error) {
        logger.error({ err: error, uid: req.uid }, "venue event image token setup failed");
        res.status(500).json({ message: "Upload failed. Please try again." });
        return;
      }
      res.json({
        url: `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(objectPath)}?alt=media&token=${token}`,
      });
    });
  },
);

router.post("/venue-owner/announcements/upload-image", requireUid, venueOwnerMediaUploadLimit, async (req, res): Promise<void> => {
  const { base64, contentType = "image/jpeg" } = req.body as { base64?: string; contentType?: string };
  await handleVenueMediaUpload("venue-announcement-images", req.uid!, base64, contentType, res, logger);
});

// ── Sales Agent Management ───────────────────────────────────────────────────

const AGENT_SESSION_COOKIE = "met_agent_session";
const AGENT_SESSION_MAX_AGE_MS = 8 * 60 * 60 * 1000; // 8 hours
const MAX_AGENT_FAILED_ATTEMPTS = 8;
const AGENT_LOCKOUT_DURATION_MS = 30 * 60 * 1000; // 30 minutes

type AgentSession = { agentId: number; sessionVersion: number; expiresAt: number };

function agentCookieOptions(req: Request) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: req.secure || process.env["NODE_ENV"] === "production",
    signed: true,
    maxAge: AGENT_SESSION_MAX_AGE_MS,
    path: "/api/admin/agent",
  };
}

function readAgentSession(req: Request): AgentSession | null {
  const raw = req.signedCookies?.[AGENT_SESSION_COOKIE];
  if (typeof raw !== "string") return null;
  const parts = raw.split(".");
  if (parts.length !== 3) return null;
  const agentId = Number(parts[0]);
  const sessionVersion = Number(parts[1]);
  const expiresAt = Number(parts[2]);
  if (!Number.isInteger(agentId) || !Number.isInteger(sessionVersion) || !Number.isFinite(expiresAt)) return null;
  if (expiresAt <= Date.now()) return null;
  return { agentId, sessionVersion, expiresAt };
}

async function verifyAgentSession(req: Request): Promise<AgentSession | null> {
  const session = readAgentSession(req);
  if (!session) return null;
  const [agent] = await db
    .select({
      id: salesAgentsTable.id,
      sessionVersion: salesAgentsTable.sessionVersion,
      isActive: salesAgentsTable.isActive,
    })
    .from(salesAgentsTable)
    .where(eq(salesAgentsTable.id, session.agentId))
    .limit(1);
  if (!agent || !agent.isActive || agent.sessionVersion !== session.sessionVersion) return null;
  return session;
}

interface AgentRequest extends Request {
  agentId: number;
}

async function requireAgentSession(req: Request, res: Response, next: NextFunction): Promise<void> {
  const session = await verifyAgentSession(req);
  if (!session) {
    res.status(401).json({ message: "Agent session expired or invalid. Sign in again." });
    return;
  }
  (req as AgentRequest).agentId = session.agentId;
  next();
}

function issueAgentCookie(req: Request, res: Response, agent: { id: number; sessionVersion: number }): void {
  const expiresAt = Date.now() + AGENT_SESSION_MAX_AGE_MS;
  res.cookie(
    AGENT_SESSION_COOKIE,
    `${agent.id}.${agent.sessionVersion}.${expiresAt}`,
    agentCookieOptions(req),
  );
}

// ── Admin: list agents with per-agent venue counts ───────────────────────────
router.get(
  "/admin/venue-owner/agents",
  requireAdminSession,
  async (_req: Request, res: Response): Promise<void> => {
    const agents = await db
      .select({
        id: salesAgentsTable.id,
        email: salesAgentsTable.email,
        displayName: salesAgentsTable.displayName,
        isActive: salesAgentsTable.isActive,
        createdAt: salesAgentsTable.createdAt,
        updatedAt: salesAgentsTable.updatedAt,
      })
      .from(salesAgentsTable)
      .orderBy(desc(salesAgentsTable.createdAt));

    const agentIds = agents.map((a) => a.id);
    const countRows =
      agentIds.length > 0
        ? await db
            .select({
              assignedAgentId: venueOwnerProfilesTable.assignedAgentId,
              venueCount: count(),
            })
            .from(venueOwnerProfilesTable)
            .where(inArray(venueOwnerProfilesTable.assignedAgentId, agentIds))
            .groupBy(venueOwnerProfilesTable.assignedAgentId)
        : [];

    const countMap = new Map(countRows.map((r) => [r.assignedAgentId, r.venueCount]));
    res.json({ agents: agents.map((a) => ({ ...a, venueCount: countMap.get(a.id) ?? 0 })) });
  },
);

// ── Admin: create agent ───────────────────────────────────────────────────────
router.post(
  "/admin/venue-owner/agents",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const parsed = z
      .object({
        email: z.string().email().max(255),
        displayName: z.string().min(1).max(100),
        password: z.string().min(8).max(256),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: "Invalid input." });
      return;
    }
    const { email, displayName, password } = parsed.data;
    const [existing] = await db
      .select({ id: salesAgentsTable.id })
      .from(salesAgentsTable)
      .where(eq(salesAgentsTable.email, email.toLowerCase()))
      .limit(1);
    if (existing) {
      res.status(409).json({ message: "An agent with this email already exists." });
      return;
    }
    const passwordHash = await hashAdminPassword(password);
    const [agent] = await db
      .insert(salesAgentsTable)
      .values({ email: email.toLowerCase(), displayName, passwordHash })
      .returning({
        id: salesAgentsTable.id,
        email: salesAgentsTable.email,
        displayName: salesAgentsTable.displayName,
        isActive: salesAgentsTable.isActive,
        createdAt: salesAgentsTable.createdAt,
        updatedAt: salesAgentsTable.updatedAt,
      });
    res.status(201).json({ agent: { ...agent, venueCount: 0 } });
  },
);

// ── Admin: update agent (toggle active / reset password / rename) ─────────────
router.patch(
  "/admin/venue-owner/agents/:id",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const agentId = Number(req.params["id"]);
    if (!Number.isInteger(agentId) || agentId <= 0) {
      res.status(400).json({ message: "Invalid agent ID." });
      return;
    }
    const parsed = z
      .object({
        isActive: z.boolean().optional(),
        displayName: z.string().min(1).max(100).optional(),
        password: z.string().min(8).max(256).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: "Invalid input." });
      return;
    }
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (parsed.data.isActive !== undefined) patch["isActive"] = parsed.data.isActive;
    if (parsed.data.displayName !== undefined) patch["displayName"] = parsed.data.displayName;
    if (parsed.data.password !== undefined) {
      patch["passwordHash"] = await hashAdminPassword(parsed.data.password);
      patch["sessionVersion"] = sql`${salesAgentsTable.sessionVersion} + 1`;
      patch["failedLoginAttempts"] = 0;
      patch["lockedUntil"] = null;
    }
    const [agent] = await db
      .update(salesAgentsTable)
      .set(patch)
      .where(eq(salesAgentsTable.id, agentId))
      .returning({
        id: salesAgentsTable.id,
        email: salesAgentsTable.email,
        displayName: salesAgentsTable.displayName,
        isActive: salesAgentsTable.isActive,
      });
    if (!agent) {
      res.status(404).json({ message: "Agent not found." });
      return;
    }

    // When an agent is deactivated, revoke any outstanding (unconsumed)
    // registration tokens they issued so that venue owners who received a link
    // before the deactivation can no longer use it.
    if (parsed.data.isActive === false) {
      const assignedProfiles = await db
        .select({ id: venueOwnerProfilesTable.id })
        .from(venueOwnerProfilesTable)
        .where(eq(venueOwnerProfilesTable.assignedAgentId, agentId));

      if (assignedProfiles.length > 0) {
        const profileIds = assignedProfiles.map((p) => p.id);
        const assignedBusinesses = await db
          .select({ id: venueBusinessesTable.id })
          .from(venueBusinessesTable)
          .where(inArray(venueBusinessesTable.venueOwnerProfileId, profileIds));

        if (assignedBusinesses.length > 0) {
          const businessIds = assignedBusinesses.map((b) => b.id);
          await db
            .delete(venueManagerRegistrationTokensTable)
            .where(
              and(
                inArray(venueManagerRegistrationTokensTable.businessId, businessIds),
                isNull(venueManagerRegistrationTokensTable.consumedAt),
              ),
            );
        }
      }
    }

    res.json({ agent });
  },
);

// ── Admin: assign / unassign agent on a venue application ────────────────────
router.put(
  "/admin/venue-owner/applications/:id/assign-agent",
  requireAdminSession,
  async (req: Request, res: Response): Promise<void> => {
    const profileId = Number(req.params["id"]);
    if (!Number.isInteger(profileId) || profileId <= 0) {
      res.status(400).json({ message: "Invalid application ID." });
      return;
    }
    const parsed = z.object({ agentId: z.number().int().nullable() }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: "agentId must be a number or null." });
      return;
    }
    if (parsed.data.agentId !== null) {
      const [agent] = await db
        .select({ id: salesAgentsTable.id })
        .from(salesAgentsTable)
        .where(
          and(
            eq(salesAgentsTable.id, parsed.data.agentId),
            eq(salesAgentsTable.isActive, true),
          ),
        )
        .limit(1);
      if (!agent) {
        res.status(404).json({ message: "Agent not found or inactive." });
        return;
      }
    }
    const [updated] = await db
      .update(venueOwnerProfilesTable)
      .set({ assignedAgentId: parsed.data.agentId, updatedAt: new Date() })
      .where(eq(venueOwnerProfilesTable.id, profileId))
      .returning({
        id: venueOwnerProfilesTable.id,
        assignedAgentId: venueOwnerProfilesTable.assignedAgentId,
      });
    if (!updated) {
      res.status(404).json({ message: "Application not found." });
      return;
    }
    res.json({ id: updated.id, assignedAgentId: updated.assignedAgentId });
  },
);

// ── Agent session: login ──────────────────────────────────────────────────────
router.post(
  "/admin/agent/session",
  venueAdminAuthLimit,
  async (req: Request, res: Response): Promise<void> => {
    const parsed = z
      .object({
        email: z.string().min(1),
        password: z.string().min(1).max(256),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: "Email and password required." });
      return;
    }
    const [agent] = await db
      .select()
      .from(salesAgentsTable)
      .where(
        and(
          eq(salesAgentsTable.email, parsed.data.email.toLowerCase()),
          eq(salesAgentsTable.isActive, true),
        ),
      )
      .limit(1);
    if (!agent) {
      res.status(401).json({ message: "Incorrect email or password." });
      return;
    }
    if (agent.lockedUntil && agent.lockedUntil > new Date()) {
      const retrySec = Math.ceil((agent.lockedUntil.getTime() - Date.now()) / 1000);
      res.setHeader("Retry-After", String(retrySec));
      res.status(429).json({ message: "Account temporarily locked. Try again later." });
      return;
    }
    if (!(await verifyAdminPassword(parsed.data.password, agent.passwordHash))) {
      const attempts = (agent.failedLoginAttempts ?? 0) + 1;
      const lockedUntil =
        attempts >= MAX_AGENT_FAILED_ATTEMPTS
          ? new Date(Date.now() + AGENT_LOCKOUT_DURATION_MS)
          : null;
      await db
        .update(salesAgentsTable)
        .set({ failedLoginAttempts: attempts, lockedUntil, updatedAt: new Date() })
        .where(eq(salesAgentsTable.id, agent.id));
      res.status(401).json({ message: "Incorrect email or password." });
      return;
    }
    await db
      .update(salesAgentsTable)
      .set({ failedLoginAttempts: 0, lockedUntil: null, updatedAt: new Date() })
      .where(eq(salesAgentsTable.id, agent.id));
    issueAgentCookie(req, res, agent);
    res.json({
      authenticated: true,
      expiresAt: new Date(Date.now() + AGENT_SESSION_MAX_AGE_MS).toISOString(),
      agent: { id: agent.id, email: agent.email, displayName: agent.displayName },
    });
  },
);

// ── Agent session: check ──────────────────────────────────────────────────────
router.get(
  "/admin/agent/session",
  async (req: Request, res: Response): Promise<void> => {
    const session = await verifyAgentSession(req);
    if (!session) {
      res.status(401).json({ message: "No active agent session." });
      return;
    }
    const [agent] = await db
      .select({
        id: salesAgentsTable.id,
        email: salesAgentsTable.email,
        displayName: salesAgentsTable.displayName,
      })
      .from(salesAgentsTable)
      .where(eq(salesAgentsTable.id, session.agentId))
      .limit(1);
    if (!agent) {
      res.status(401).json({ message: "Agent account not found." });
      return;
    }
    res.json({
      authenticated: true,
      expiresAt: new Date(session.expiresAt).toISOString(),
      agent,
    });
  },
);

// ── Agent session: logout ─────────────────────────────────────────────────────
router.delete(
  "/admin/agent/session",
  (req: Request, res: Response): void => {
    res.clearCookie(AGENT_SESSION_COOKIE, agentCookieOptions(req));
    res.status(204).send();
  },
);

// ── Agent: list assigned / registered venues ──────────────────────────────────
router.get(
  "/admin/agent/applications",
  requireAgentSession,
  async (req: Request, res: Response): Promise<void> => {
    const agentId = (req as AgentRequest).agentId;
    const venues = await db
      .select({
        id: venueOwnerProfilesTable.id,
        businessName: venueOwnerProfilesTable.businessName,
        placeName: venueOwnerProfilesTable.placeName,
        applicationStatus: venueOwnerProfilesTable.applicationStatus,
        contactEmail: venueOwnerProfilesTable.contactEmail,
        contactName: venueOwnerProfilesTable.contactName,
        submittedAt: venueOwnerProfilesTable.submittedAt,
        createdAt: venueOwnerProfilesTable.createdAt,
      })
      .from(venueOwnerProfilesTable)
      .where(eq(venueOwnerProfilesTable.assignedAgentId, agentId))
      .orderBy(desc(venueOwnerProfilesTable.createdAt));

    // Attach the most recent registration-link send timestamp for each venue.
    // We filter by metadata->>'registrationLink' = 'true' to avoid picking up
    // unrelated email_sent events (e.g. approval / rejection emails).
    const claimLinkSentAtMap: Map<number, string> = new Map();
    // Derive hasClaimedVenueManager per venue using batch queries (avoids N+1).
    const hasClaimedMap: Map<number, boolean> = new Map();
    if (venues.length > 0) {
      const profileIds = venues.map((v) => v.id);

      const [emailEvents, businesses] = await Promise.all([
        db
          .select({
            venueOwnerProfileId: venueApplicationHistoryTable.venueOwnerProfileId,
            createdAt: venueApplicationHistoryTable.createdAt,
          })
          .from(venueApplicationHistoryTable)
          .where(
            and(
              inArray(venueApplicationHistoryTable.venueOwnerProfileId, profileIds),
              eq(venueApplicationHistoryTable.eventType, "email_sent"),
              sql`${venueApplicationHistoryTable.metadata}->>'registrationLink' = 'true'`,
            ),
          )
          .orderBy(desc(venueApplicationHistoryTable.createdAt)),
        db
          .select({
            id: venueBusinessesTable.id,
            venueOwnerProfileId: venueBusinessesTable.venueOwnerProfileId,
          })
          .from(venueBusinessesTable)
          .where(inArray(venueBusinessesTable.venueOwnerProfileId, profileIds)),
      ]);

      for (const ev of emailEvents) {
        if (!claimLinkSentAtMap.has(ev.venueOwnerProfileId) && ev.createdAt) {
          claimLinkSentAtMap.set(ev.venueOwnerProfileId, ev.createdAt.toISOString());
        }
      }

      // Initialize all profiles to false; mark claimed ones after membership lookup.
      for (const v of venues) hasClaimedMap.set(v.id, false);

      if (businesses.length > 0) {
        const businessIds = businesses.map((b) => b.id);
        const profileIdByBusinessId = new Map(businesses.map((b) => [b.id, b.venueOwnerProfileId]));
        const claimedMemberships = await db
          .select({ businessId: venueMembershipsTable.businessId })
          .from(venueMembershipsTable)
          .where(
            and(
              inArray(venueMembershipsTable.businessId, businessIds),
              eq(venueMembershipsTable.role, "owner"),
              eq(venueMembershipsTable.status, "active"),
              isNotNull(venueMembershipsTable.managerId),
            ),
          );
        for (const m of claimedMemberships) {
          const pid = profileIdByBusinessId.get(m.businessId);
          if (pid !== undefined) hasClaimedMap.set(pid, true);
        }
      }
    }

    res.json({
      venues: venues.map((v) => ({
        ...v,
        claimLinkSentAt: claimLinkSentAtMap.get(v.id) ?? null,
        hasClaimedVenueManager: hasClaimedMap.get(v.id) ?? false,
      })),
    });
  },
);

// ── Agent: send a registration claim link to the venue owner ─────────────────
/**
 * POST /admin/agent/applications/:id/registration-link
 * Generates a one-time owner registration token for an approved venue and
 * emails the claim link to the owner's contact address. Only the assigned
 * agent may trigger this for their own venues.
 */
router.post(
  "/admin/agent/applications/:id/registration-link",
  requireAgentSession,
  async (req: Request, res: Response): Promise<void> => {
    const agentId = (req as AgentRequest).agentId;
    const profileId = parseProfileId(req.params["id"]);
    if (profileId === null) {
      res.status(400).json({ message: "Invalid profile id" });
      return;
    }

    const [profile] = await db
      .select({
        id: venueOwnerProfilesTable.id,
        businessName: venueOwnerProfilesTable.businessName,
        contactEmail: venueOwnerProfilesTable.contactEmail,
        assignedAgentId: venueOwnerProfilesTable.assignedAgentId,
      })
      .from(venueOwnerProfilesTable)
      .where(
        and(
          eq(venueOwnerProfilesTable.id, profileId),
          eq(venueOwnerProfilesTable.applicationStatus, "approved"),
          eq(venueOwnerProfilesTable.assignedAgentId, agentId),
        ),
      )
      .limit(1);

    if (!profile) {
      res.status(404).json({ message: "Approved venue not found or not assigned to you." });
      return;
    }

    if (!profile.contactEmail) {
      res.status(409).json({ message: "No contact email on file for this venue." });
      return;
    }

    const [business] = await db
      .select({ id: venueBusinessesTable.id })
      .from(venueBusinessesTable)
      .where(eq(venueBusinessesTable.venueOwnerProfileId, profile.id))
      .limit(1);

    if (!business) {
      res.status(409).json({ message: "Business record not set up yet — try again shortly." });
      return;
    }

    const alreadyClaimed = await checkHasClaimedVenueManager(profile.id);
    if (alreadyClaimed) {
      res.status(409).json({ message: "This venue has already claimed the Venue Manager. No new registration link is needed." });
      return;
    }

    const existingDeadline = await getRegistrationDeadline(profile.id);
    if (existingDeadline && existingDeadline <= new Date()) {
      res.status(409).json({ message: "The 14-day registration deadline has passed. Contact an administrator." });
      return;
    }
    const baseUrl = process.env["VENUE_MANAGER_BASE_URL"];
    if (!baseUrl) {
      res.status(503).json({ message: "Email delivery is not configured on this server." });
      return;
    }
    const rawToken = crypto.randomBytes(32).toString("base64url");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("base64url");
    const expiresAt = existingDeadline ?? new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
    const [registrationToken] = await db
      .insert(venueManagerRegistrationTokensTable)
      .values({ businessId: business.id, tokenHash, invitedEmail: profile.contactEmail, expiresAt })
      .returning({ id: venueManagerRegistrationTokensTable.id });
    if (!registrationToken) {
      res.status(500).json({ message: "Could not create the registration invitation." });
      return;
    }

    let emailSent = false;
    let deliveryUncertain = false;
    let gmailRfcMessageId: string | null = null;
    let gmailThreadId: string | null = null;
    const outreachLogId = await createVenueOutreachLog({
      venueOwnerProfileId: profile.id,
      registrationTokenId: registrationToken.id,
      businessName: profile.businessName,
      recipientEmail: profile.contactEmail,
      template: "registration",
      kind: "registration_invite",
      actorUid: `agent:${agentId}`,
    });
    const registrationUrl = `${baseUrl.replace(/\/$/, "")}/register?token=${rawToken}`;
    try {
      const sendResult = await sendRegistrationLinkEmailWithResult({
        to: profile.contactEmail,
        businessName: profile.businessName,
        registrationUrl,
        expiresAt,
        registrationDeadline: existingDeadline ?? expiresAt,
      });
      emailSent = sendResult.emailSent;
      gmailRfcMessageId = sendResult.rfcMessageId;
      gmailThreadId = sendResult.gmailThreadId;
    } catch (err) {
      deliveryUncertain = gmailFailureStatus(err) === "delivery_uncertain";
      logger.warn({ err, to: profile.contactEmail }, "Failed to send registration link email");
      await finishVenueOutreachLog(outreachLogId, gmailFailureStatus(err));
    }

    if (!emailSent) {
      if (!deliveryUncertain) {
        await finishVenueOutreachLog(outreachLogId, "failed");
        await db.update(venueManagerRegistrationTokensTable)
          .set({ expiresAt: new Date() })
          .where(eq(venueManagerRegistrationTokensTable.id, registrationToken.id));
      }
      res.status(200).json({
        emailSent: false,
        contactEmail: profile.contactEmail,
      });
      return;
    }
    await finishVenueOutreachLog(outreachLogId, "sent", gmailRfcMessageId, gmailThreadId);
    await recordVenueInvitation(profile.id);

    const sentAt = new Date();
    await appendApplicationHistory({
      venueOwnerProfileId: profile.id,
      eventType: "email_sent",
      actorRole: "admin",
      actorUid: `agent:${agentId}`,
      internalNote: `Registration link sent by sales agent (ID: ${agentId})`,
      metadata: {
        registrationLink: true,
        template: "registration",
        sentTo: profile.contactEmail,
        outreachLogId,
      },
    });

    const previousTokens = await db
      .select({ id: venueManagerRegistrationTokensTable.id })
      .from(venueManagerRegistrationTokensTable)
      .where(and(
        eq(venueManagerRegistrationTokensTable.businessId, business.id),
        ne(venueManagerRegistrationTokensTable.id, registrationToken.id),
        isNull(venueManagerRegistrationTokensTable.consumedAt),
        gt(venueManagerRegistrationTokensTable.expiresAt, new Date()),
      ));
    const previousTokenIds = previousTokens.map((token) => token.id);
    if (previousTokenIds.length > 0) {
      await db.update(venueOutreachEmailLogsTable)
        .set({ supersededAt: sentAt })
        .where(inArray(venueOutreachEmailLogsTable.registrationTokenId, previousTokenIds));
      await db.delete(venueManagerRegistrationTokensTable)
        .where(inArray(venueManagerRegistrationTokensTable.id, previousTokenIds));
    }

    res.status(201).json({
      emailSent: true,
      contactEmail: profile.contactEmail,
      sentAt: sentAt.toISOString(),
    });
  },
);

// ── Agent: register a venue on behalf of an owner ────────────────────────────
router.post(
  "/admin/agent/applications",
  requireAgentSession,
  async (req: Request, res: Response): Promise<void> => {
    const agentId = (req as AgentRequest).agentId;
    const parsed = z
      .object({
        businessName: z.string().min(1).max(255),
        placeName: z.string().min(1).max(255),
        contactEmail: z.string().email().max(255),
        contactName: z.string().min(1).max(255),
        phone: z.string().max(50).optional(),
        websiteUrl: z.string().url().max(500).optional().or(z.literal("")),
        description: z.string().max(2000).optional(),
        registrationNotes: z.string().max(1000).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: "Invalid input.", errors: parsed.error.flatten() });
      return;
    }
    const d = parsed.data;
    // Synthetic IDs — the admin can update them when reviewing or when the owner claims.
    const syntheticPlaceId = `agent-${agentId}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
    const syntheticOwnerUid = `agent-reg-${agentId}-${Date.now()}`;
    const now = new Date();

    const [profile] = await db
      .insert(venueOwnerProfilesTable)
      .values({
        ownerUid: syntheticOwnerUid,
        placeId: syntheticPlaceId,
        placeName: d.placeName,
        businessName: d.businessName,
        contactEmail: d.contactEmail,
        contactName: d.contactName,
        phone: d.phone ?? null,
        websiteUrl: d.websiteUrl || null,
        description: d.description ?? null,
        registrationNotes: d.registrationNotes ?? null,
        applicationSource: "agent",
        applicationStatus: "submitted",
        assignedAgentId: agentId,
        submittedAt: now,
        isApproved: false,
        isVerified: false,
      })
      .returning({
        id: venueOwnerProfilesTable.id,
        businessName: venueOwnerProfilesTable.businessName,
        applicationStatus: venueOwnerProfilesTable.applicationStatus,
        submittedAt: venueOwnerProfilesTable.submittedAt,
        createdAt: venueOwnerProfilesTable.createdAt,
      });

    await appendApplicationHistory({
      venueOwnerProfileId: profile.id,
      eventType: "submitted",
      fromStatus: "draft",
      toStatus: "submitted",
      actorRole: "admin",
      actorUid: `agent:${agentId}`,
      internalNote: `Registered by sales agent (ID: ${agentId})`,
    });

    res.status(201).json({
      venue: {
        ...profile,
        placeName: d.placeName,
        contactEmail: d.contactEmail,
        contactName: d.contactName,
      },
    });
  },
);

// ---------------------------------------------------------------------------
// Claim-link overdue alert cron
// ---------------------------------------------------------------------------

/**
 * POST /venue-owner/alert-unsent-claim-links
 * Cron endpoint (X-Cron-Secret required).
 *
 * Identifies approved, agent-registered venues where the assigned agent has
 * never sent a registration claim link to the owner (no "email_sent" history
 * event with metadata->>'registrationLink' = 'true') and the venue was
 * approved more than CLAIM_LINK_GRACE_DAYS days ago.
 *
 * To avoid flooding the inbox, a venue is skipped if an alert has already
 * been recorded within the last CLAIM_LINK_ALERT_COOLDOWN_DAYS days.
 *
 * On finding overdue venues it sends one consolidated internal alert email to
 * ADMIN_ALERT_EMAIL (or falls back to SMTP_USER) and writes a
 * "review_note_added" history event so the audit trail reflects the nudge.
 */

/** Days after approval before we flag a missing claim link. */
const CLAIM_LINK_GRACE_DAYS = 3;
/** Minimum days between repeated alerts for the same venue. */
const CLAIM_LINK_ALERT_COOLDOWN_DAYS = 7;

router.post(
  "/venue-owner/alert-unsent-claim-links",
  requireCronSecret,
  async (_req: Request, res: Response): Promise<void> => {
    const graceCutoff = new Date(Date.now() - CLAIM_LINK_GRACE_DAYS * 24 * 60 * 60 * 1000);

    // 1. Find approved agent-registered venues approved more than grace period ago.
    //    Both conditions must hold: applicationSource = 'agent' (set at registration
    //    time by the agent portal) AND assignedAgentId is populated. This prevents
    //    web/mobile applications that happen to have an agent assigned later from
    //    being treated as agent-originated.
    const candidates = await db
      .select({
        id: venueOwnerProfilesTable.id,
        businessName: venueOwnerProfilesTable.businessName,
        placeName: venueOwnerProfilesTable.placeName,
        assignedAgentId: venueOwnerProfilesTable.assignedAgentId,
        approvedAt: venueOwnerProfilesTable.approvedAt,
      })
      .from(venueOwnerProfilesTable)
      .where(
        and(
          eq(venueOwnerProfilesTable.applicationStatus, "approved"),
          eq(venueOwnerProfilesTable.applicationSource, "agent"),
          isNotNull(venueOwnerProfilesTable.assignedAgentId),
          isNotNull(venueOwnerProfilesTable.approvedAt),
          lt(venueOwnerProfilesTable.approvedAt, graceCutoff),
        ),
      );

    if (candidates.length === 0) {
      res.json({ alerted: 0, skipped: 0, venues: [] });
      return;
    }

    const profileIds = candidates.map((c) => c.id);

    // 2. Find which of those venues already had a registration link sent.
    const sentEvents = await db
      .select({ venueOwnerProfileId: venueApplicationHistoryTable.venueOwnerProfileId })
      .from(venueApplicationHistoryTable)
      .where(
        and(
          inArray(venueApplicationHistoryTable.venueOwnerProfileId, profileIds),
          eq(venueApplicationHistoryTable.eventType, "email_sent"),
          sql`${venueApplicationHistoryTable.metadata}->>'registrationLink' = 'true'`,
        ),
      );

    const alreadySentIds = new Set(sentEvents.map((e) => e.venueOwnerProfileId));

    // 3. From the remaining venues, exclude any that were already alerted
    //    within the cooldown window.
    const cooldownCutoff = new Date(
      Date.now() - CLAIM_LINK_ALERT_COOLDOWN_DAYS * 24 * 60 * 60 * 1000,
    );
    const recentAlerts = await db
      .select({ venueOwnerProfileId: venueApplicationHistoryTable.venueOwnerProfileId })
      .from(venueApplicationHistoryTable)
      .where(
        and(
          inArray(venueApplicationHistoryTable.venueOwnerProfileId, profileIds),
          eq(venueApplicationHistoryTable.eventType, "review_note_added"),
          sql`${venueApplicationHistoryTable.metadata}->>'claimLinkAlert' = 'true'`,
          gte(venueApplicationHistoryTable.createdAt, cooldownCutoff),
        ),
      );

    const recentlyAlertedIds = new Set(recentAlerts.map((e) => e.venueOwnerProfileId));

    // 4. Build the final list of overdue venues.
    const overdue = candidates.filter(
      (c) => !alreadySentIds.has(c.id) && !recentlyAlertedIds.has(c.id),
    );

    if (overdue.length === 0) {
      logger.info(
        { candidates: candidates.length },
        "Claim-link overdue check: no new venues to alert",
      );
      res.json({ alerted: 0, skipped: candidates.length, venues: [] });
      return;
    }

    // 5. Send the consolidated internal alert email.
    const alertTo =
      process.env["ADMIN_ALERT_EMAIL"] ??
      process.env["SMTP_USER"] ??
      "";

    let emailSent = false;
    if (alertTo) {
      try {
        emailSent = await sendClaimLinkOverdueAlertEmail({
          to: alertTo,
          venues: overdue.map((v) => ({
            id: v.id,
            businessName: v.businessName,
            placeName: v.placeName,
            agentId: v.assignedAgentId!,
            approvedAt: v.approvedAt!,
          })),
        });
      } catch (err) {
        logger.warn({ err }, "Failed to send claim-link overdue alert email");
      }
    } else {
      logger.warn(
        "ADMIN_ALERT_EMAIL and SMTP_USER are not set — skipping claim-link alert email",
      );
    }

    // 6. Record a cooldown history event for each venue — but only when the
    //    alert was actually delivered. If SMTP is not configured or delivery
    //    failed, we do not write the event so the next cron run can retry
    //    without waiting out the full cooldown window.
    if (emailSent) {
      await Promise.all(
        overdue.map((v) =>
          appendApplicationHistory({
            venueOwnerProfileId: v.id,
            eventType: "review_note_added",
            actorRole: "system",
            internalNote: `Internal alert delivered: no registration claim link has been sent to the owner ${CLAIM_LINK_GRACE_DAYS}+ days after approval (agent ID: ${v.assignedAgentId}).`,
            metadata: { claimLinkAlert: true, emailSent: true, alertTo },
          }),
        ),
      );
    } else {
      logger.warn(
        { count: overdue.length },
        "Claim-link overdue alert: alert email not delivered — cooldown events not written; will retry on next cron run",
      );
    }

    logger.info(
      { count: overdue.length, emailSent, alertTo },
      "Claim-link overdue alert: alerted venues",
    );

    res.json({
      alerted: overdue.length,
      skipped: candidates.length - overdue.length,
      emailSent,
      venues: overdue.map((v) => ({
        id: v.id,
        businessName: v.businessName,
        assignedAgentId: v.assignedAgentId,
        approvedAt: v.approvedAt,
      })),
    });
  },
);

// ---------------------------------------------------------------------------
// GET /admin/venue-owner/content-reports
//
// List venue UGC reports for admin review. Protected by admin session cookie.
// Query params:
//   status   — 'open' | 'actioned' | 'dismissed' | 'all' (default: 'open')
//   entityType — 'event' | 'announcement' | 'venue' | 'all' (default: 'all')
//   limit    — max rows to return (default 50, max 200)
// ---------------------------------------------------------------------------
router.get(
  "/admin/venue-owner/content-reports",
  requireAdminSession,
  async (req: Request, res: Response) => {
    const statusFilter = String(req.query["status"] ?? "open");
    const entityTypeFilter = String(req.query["entityType"] ?? "all");
    const limit = Math.min(200, Math.max(1, parseInt(String(req.query["limit"] ?? "50"), 10) || 50));

    const conditions: ReturnType<typeof eq>[] = [];
    if (statusFilter !== "all") {
      conditions.push(eq(venueContentReportsTable.status, statusFilter));
    }
    if (entityTypeFilter !== "all") {
      conditions.push(eq(venueContentReportsTable.entityType, entityTypeFilter));
    }

    const reports = await db
      .select()
      .from(venueContentReportsTable)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(venueContentReportsTable.createdAt))
      .limit(limit);

    // For each event/announcement report, fetch the current isHidden status so
    // the admin can see whether the content has already been actioned.
    const eventIds = reports
      .filter((r) => r.entityType === "event" && r.entityId > 0)
      .map((r) => r.entityId);
    const communityEventIds = reports
      .filter((r) => r.entityType === "community_event" && r.entityId > 0)
      .map((r) => r.entityId);
    const announcementIds = reports
      .filter((r) => r.entityType === "announcement" && r.entityId > 0)
      .map((r) => r.entityId);
    const guestbookIds = reports.filter(r => r.entityType === "guestbook").map(r => r.entityId);

    const [hiddenEvents, hiddenCommunityEvents, hiddenAnnouncements, guestbookEntries] = await Promise.all([
      eventIds.length
        ? db.select({ id: venueEventsTable.id, isHidden: venueEventsTable.isHidden, title: venueEventsTable.title })
            .from(venueEventsTable).where(inArray(venueEventsTable.id, eventIds))
        : Promise.resolve([]),
      communityEventIds.length
        ? db.select({ id: communityEventsTable.id, isHidden: communityEventsTable.isHidden, title: communityEventsTable.title })
            .from(communityEventsTable).where(inArray(communityEventsTable.id, communityEventIds))
        : Promise.resolve([]),
      announcementIds.length
        ? db.select({ id: venueAnnouncementsTable.id, isHidden: venueAnnouncementsTable.isHidden, title: venueAnnouncementsTable.title })
            .from(venueAnnouncementsTable).where(inArray(venueAnnouncementsTable.id, announcementIds))
        : Promise.resolve([]),
      guestbookIds.length
        ? db.select({ id: venueGuestbookTable.id, isHidden: venueGuestbookTable.isHidden, title: venueGuestbookTable.note,
            photoUrl: venueGuestbookTable.photoUrl })
            .from(venueGuestbookTable).where(inArray(venueGuestbookTable.id, guestbookIds))
        : Promise.resolve([]),
    ]);

    const eventMap = Object.fromEntries(hiddenEvents.map((e) => [e.id, e]));
    const communityEventMap = Object.fromEntries(hiddenCommunityEvents.map((e) => [e.id, e]));
    const announcementMap = Object.fromEntries(hiddenAnnouncements.map((a) => [a.id, a]));
    const guestbookMap = Object.fromEntries(guestbookEntries.map(e => [e.id, e]));

    const enriched = reports.map((r) => ({
      ...r,
      contentPhotoUrl: r.entityType === "guestbook" ? (guestbookMap[r.entityId]?.photoUrl ?? null) : null,
      contentTitle:
        r.entityType === "event"
          ? (eventMap[r.entityId]?.title ?? null)
          : r.entityType === "community_event"
            ? (communityEventMap[r.entityId]?.title ?? null)
          : r.entityType === "announcement"
            ? (announcementMap[r.entityId]?.title ?? null)
            : r.entityType === "guestbook" ? (guestbookMap[r.entityId]?.title ?? null) : null,
      contentIsHidden:
        r.entityType === "event"
          ? (eventMap[r.entityId]?.isHidden ?? null)
          : r.entityType === "community_event"
            ? (communityEventMap[r.entityId]?.isHidden ?? null)
          : r.entityType === "announcement"
            ? (announcementMap[r.entityId]?.isHidden ?? null)
            : r.entityType === "guestbook" ? (guestbookMap[r.entityId]?.isHidden ?? null) : null,
    }));

    res.json({ reports: enriched, total: enriched.length });
  },
);

// ---------------------------------------------------------------------------
// PATCH /admin/venue-owner/content-reports/:reportId
//
// Admin takes action on a content report. Protected by admin session cookie.
// body: { action: "hide_content" | "restore_content" | "dismiss" }
//
// hide_content    → sets isHidden=true on the event/announcement + marks report actioned
// restore_content → sets isHidden=false on the event/announcement + marks report dismissed
// dismiss         → marks report dismissed without touching the content
// ---------------------------------------------------------------------------
router.patch(
  "/admin/venue-owner/content-reports/:reportId",
  requireAdminSession,
  async (req: Request, res: Response) => {
    const reportId = parseInt(String(req.params["reportId"] ?? ""), 10);
    if (isNaN(reportId)) {
      res.status(400).json({ message: "Invalid reportId" });
      return;
    }

    const action = (req.body as { action?: string }).action;
    if (!action || !["hide_content", "restore_content", "dismiss"].includes(action)) {
      res.status(400).json({ message: "action must be 'hide_content', 'restore_content', or 'dismiss'" });
      return;
    }

    const [report] = await db
      .select()
      .from(venueContentReportsTable)
      .where(eq(venueContentReportsTable.id, reportId))
      .limit(1);

    if (!report) {
      res.status(404).json({ message: "Report not found" });
      return;
    }

    // Apply content mutation for hide/restore actions
    if (action === "hide_content" || action === "restore_content") {
      const hidden = action === "hide_content";
      if (report.entityType === "event" && report.entityId > 0) {
        await db
          .update(venueEventsTable)
          .set({ isHidden: hidden })
          .where(eq(venueEventsTable.id, report.entityId));
      } else if (report.entityType === "community_event" && report.entityId > 0) {
        await db
          .update(communityEventsTable)
          .set({ isHidden: hidden })
          .where(eq(communityEventsTable.id, report.entityId));
      } else if (report.entityType === "announcement" && report.entityId > 0) {
        await db
          .update(venueAnnouncementsTable)
          .set({ isHidden: hidden })
          .where(eq(venueAnnouncementsTable.id, report.entityId));
      } else if (report.entityType === "guestbook" && report.entityId > 0) {
        await db.update(venueGuestbookTable).set({ isHidden: hidden })
          .where(eq(venueGuestbookTable.id, report.entityId));
      }
      // venue-level reports have entityId=0; no content row to hide
    }

    const newStatus = action === "hide_content" ? "actioned" : "dismissed";
    const [updated] = await db
      .update(venueContentReportsTable)
      .set({ status: newStatus })
      .where(eq(venueContentReportsTable.id, reportId))
      .returning();

    req.log?.info?.({ reportId, action, entityType: report.entityType, entityId: report.entityId }, "venue content report actioned");
    res.json({ report: updated });
  },
);

router.use(createVenueEmailTemplatesRouter(requireAdminSession, adminActorUid));
router.use(createVenueIntroProfilesRouter(requireAdminSession));

export default router;


import { Router } from "express";
import { and, eq, or, sql } from "drizzle-orm";
import {
  db,
  datingMatchesTable,
  profilesTable,
  revealRequestsTable,
} from "@workspace/db";
import { requireUid } from "../middlewares/requireUid";
import { createUserRateLimiter } from "../middlewares/rateLimit";
import { sendPushWithStatus } from "../lib/push";

const router = Router();
const chatNotifyLimit = createUserRateLimiter({
  windowMs: 60_000,
  max: 30,
  name: "chat-notify",
});
const messageCountLimit = createUserRateLimiter({
  windowMs: 60_000,
  max: 60,
  name: "chat-message-count",
});

/**
 * POST /api/chats/notify
 *
 * Send an FCM push notification to the recipient of a chat message.
 * Called by the client immediately after a successful Firestore batch
 * commit so notification delivery does NOT depend on Cloud Functions.
 *
 * Reads the recipient's push token from Postgres (guaranteed to be
 * present once the push-token endpoint returns 200). Sends via the
 * Firebase Admin Messaging SDK. Always returns 200 — the notification
 * is best-effort and must never block the chat UX.
 */
router.post("/chats/notify", requireUid, chatNotifyLimit, async (req, res) => {
  const callerUid = req.uid!;

  const recipientUid =
    typeof req.body?.recipientUid === "string"
      ? req.body.recipientUid.trim()
      : null;
  const text =
    typeof req.body?.text === "string" ? req.body.text.trim() : "";
  const chatPeerUid =
    typeof req.body?.chatPeerUid === "string"
      ? req.body.chatPeerUid.trim()
      : callerUid;

  if (!recipientUid) {
    res.status(400).json({ message: "recipientUid required" });
    return;
  }

  if (recipientUid === callerUid) {
    res.json({ sent: false, reason: "self" });
    return;
  }

  try {
    const [callerRow, recipientRow] = await Promise.all([
      db
        .select({ displayName: profilesTable.displayName })
        .from(profilesTable)
        .where(eq(profilesTable.uid, callerUid))
        .limit(1),
      db
        .select({
          pushToken: profilesTable.pushToken,
          notificationPrefs: profilesTable.notificationPrefs,
        })
        .from(profilesTable)
        .where(eq(profilesTable.uid, recipientUid))
        .limit(1),
    ]);

    const pushToken = recipientRow[0]?.pushToken ?? null;
    if (!pushToken) {
      req.log.info({ recipientUid }, "chats/notify: no push token, skipping");
      res.json({ sent: false, reason: "no_token" });
      return;
    }
    if (recipientRow[0]?.notificationPrefs?.notifyChat === false) {
      res.json({ sent: false, reason: "preference_disabled" });
      return;
    }

    const uidA = callerUid < recipientUid ? callerUid : recipientUid;
    const uidB = callerUid < recipientUid ? recipientUid : callerUid;
    const [datingMatch] = await db
      .select({ uidA: datingMatchesTable.uidA })
      .from(datingMatchesTable)
      .where(
        and(
          eq(datingMatchesTable.uidA, uidA),
          eq(datingMatchesTable.uidB, uidB),
          eq(datingMatchesTable.status, "active"),
        ),
      )
      .limit(1);

    const senderName = callerRow[0]?.displayName ?? "Someone";
    const body = text.length > 0 ? text.slice(0, 200) : "📷 Photo";

    const result = await sendPushWithStatus(pushToken, {
      title: senderName,
      body,
      data: {
        type: "chat_message",
        chatPeerUid,
        ...(datingMatch ? { chatType: "dating" } : {}),
      },
    });

    if (result.sent) {
      req.log.info({ recipientUid }, "chats/notify: push sent");
    }
    res.json(result);
  } catch (err) {
    req.log.warn({ err, recipientUid }, "chats/notify: FCM send failed");
    res.json({ sent: false, reason: "fcm_error" });
  }
});

/**
 * POST /api/chats/message-count
 *
 * Increments message_count on the shared connection row between the
 * caller and peerUid. Called fire-and-forget after each successful
 * Firestore message send. Returns 200 even if no connection row exists
 * (e.g. the connection was removed) — failure must never block the chat UX.
 */
router.post("/chats/message-count", requireUid, messageCountLimit, async (req, res) => {
  const callerUid = req.uid!;
  const peerUid =
    typeof req.body?.peerUid === "string" ? req.body.peerUid.trim() : null;

  if (!peerUid || peerUid === callerUid) {
    res.json({ ok: false, reason: "invalid_peer" });
    return;
  }

  try {
    await db
      .update(revealRequestsTable)
      .set({
        messageCount: sql`${revealRequestsTable.messageCount} + 1`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(revealRequestsTable.status, "accepted"),
          or(
            and(
              eq(revealRequestsTable.senderUid, callerUid),
              eq(revealRequestsTable.recipientUid, peerUid),
            ),
            and(
              eq(revealRequestsTable.senderUid, peerUid),
              eq(revealRequestsTable.recipientUid, callerUid),
            ),
          ),
        ),
      );

    res.json({ ok: true });
  } catch (err) {
    req.log.warn({ err, peerUid }, "chats/message-count: update failed");
    res.json({ ok: false, reason: "db_error" });
  }
});

/**
 * GET /api/chats/quality?peerUid=<uid>
 *
 * Returns the quality-threshold fields for the accepted connection between
 * the caller and peerUid. Used by the client to gate the review prompt.
 */
router.get("/chats/quality", requireUid, async (req, res) => {
  const callerUid = req.uid!;
  const peerUid =
    typeof req.query.peerUid === "string" ? req.query.peerUid.trim() : null;

  if (!peerUid || peerUid === callerUid) {
    res.status(400).json({ message: "peerUid required" });
    return;
  }

  const rows = await db
    .select({
      messageCount: revealRequestsTable.messageCount,
      hasMetInRealLife: revealRequestsTable.hasMetInRealLife,
    })
    .from(revealRequestsTable)
    .where(
      and(
        eq(revealRequestsTable.status, "accepted"),
        or(
          and(
            eq(revealRequestsTable.senderUid, callerUid),
            eq(revealRequestsTable.recipientUid, peerUid),
          ),
          and(
            eq(revealRequestsTable.senderUid, peerUid),
            eq(revealRequestsTable.recipientUid, callerUid),
          ),
        ),
      ),
    )
    .limit(1);

  const row = rows[0] ?? { messageCount: 0, hasMetInRealLife: false };
  res.json(row);
});

export default router;

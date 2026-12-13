import { and, eq, gt, inArray, isNull, lte, sql } from "drizzle-orm";
import {
  db,
  communityEventHostRatingsTable,
  communityEventJoinRequestsTable,
  communityEventPlanNotificationPreferencesTable,
  communityEventsTable,
  profilesTable,
  venueEventNotificationRunsTable,
  venueEventRsvpsTable,
  venueEventsTable,
} from "@workspace/db";
import { logger } from "./logger";
import { sendPushWithStatus } from "./push";
import { getHangoutNotificationCopy } from "./hangoutNotificationCopy";
import { recordNotificationForUser } from "./notificationInbox";

export type VenueEventNotificationKind =
  | "event_update"
  | "reminder_24h"
  | "reminder_2h";

type CommunityEventInvitationKind = "plan" | "hangout" | "venue";
type InvitationCopy = { title: string; body: string };

const INVITATION_COPY: Record<
  string,
  Partial<Record<CommunityEventInvitationKind, InvitationCopy>>
> = {
  en: {
    plan: { title: "You’re invited to a Plan", body: "A friend invited you to a Plan. Open Met to see the details." },
    hangout: { title: "You’re invited to a Hangout", body: "A friend invited you to a Hangout. Open Met to see the details." },
    venue: { title: "You’re invited to an event", body: "A venue invited you to an event. Open Met to see the details." },
  },
  es: {
    plan: { title: "Te han invitado a un plan", body: "Un amigo te invitó a un plan. Abre Met para ver los detalles." },
    hangout: { title: "Te han invitado a una quedada", body: "Un amigo te invitó a una quedada. Abre Met para ver los detalles." },
    venue: { title: "Te han invitado a un evento", body: "Un local te invitó a un evento. Abre Met para ver los detalles." },
  },
  ar: {
    plan: { title: "تمت دعوتك إلى خطة", body: "دعاك صديق إلى خطة. افتح Met لمعرفة التفاصيل." },
    hangout: { title: "تمت دعوتك إلى لقاء", body: "دعاك صديق إلى لقاء. افتح Met لمعرفة التفاصيل." },
    venue: { title: "تمت دعوتك إلى فعالية", body: "دعاك مكان للمشاركة في فعالية. افتح Met لمعرفة التفاصيل." },
  },
  zh: {
    plan: { title: "你收到了一项计划邀请", body: "朋友邀请你参加一项计划。打开 Met 查看详情。" },
    hangout: { title: "你收到了一场聚会邀请", body: "朋友邀请你参加一场聚会。打开 Met 查看详情。" },
    venue: { title: "你收到了一场活动邀请", body: "场所邀请你参加一场活动。打开 Met 查看详情。" },
  },
  ru: {
    plan: { title: "Вас пригласили составить план", body: "Друг пригласил вас. Откройте Met, чтобы узнать подробности." },
    hangout: { title: "Вас пригласили на встречу", body: "Друг пригласил вас на встречу. Откройте Met, чтобы узнать подробности." },
    venue: { title: "Вас пригласили на событие", body: "Заведение пригласило вас на событие. Откройте Met, чтобы узнать подробности." },
  },
  fr: {
    plan: { title: "Vous êtes invité à un plan", body: "Un ami vous a invité. Ouvrez Met pour voir les détails." },
    hangout: { title: "Vous êtes invité à une sortie", body: "Un ami vous a invité à une sortie. Ouvrez Met pour voir les détails." },
    venue: { title: "Vous êtes invité à un événement", body: "Un établissement vous a invité. Ouvrez Met pour voir les détails." },
  },
  vi: {
    plan: { title: "Bạn được mời tham gia một kế hoạch", body: "Một người bạn đã mời bạn. Mở Met để xem chi tiết." },
    hangout: { title: "Bạn được mời tham gia buổi gặp mặt", body: "Một người bạn đã mời bạn. Mở Met để xem chi tiết." },
    venue: { title: "Bạn được mời tham gia sự kiện", body: "Địa điểm đã mời bạn. Mở Met để xem chi tiết." },
  },
  pt: {
    plan: { title: "Você foi convidado para um plano", body: "Um amigo convidou você. Abra o Met para ver os detalhes." },
    hangout: { title: "Você foi convidado para um encontro", body: "Um amigo convidou você. Abra o Met para ver os detalhes." },
    venue: { title: "Você foi convidado para um evento", body: "Um local convidou você para um evento. Abra o Met para ver os detalhes." },
  },
  nl: {
    plan: { title: "Je bent uitgenodigd voor een plan", body: "Een vriend heeft je uitgenodigd. Open Met voor meer informatie." },
    hangout: { title: "Je bent uitgenodigd voor een bijeenkomst", body: "Een vriend heeft je uitgenodigd. Open Met voor meer informatie." },
    venue: { title: "Je bent uitgenodigd voor een evenement", body: "Een locatie heeft je uitgenodigd. Open Met voor meer informatie." },
  },
  th: {
    plan: { title: "คุณได้รับเชิญให้ร่วมแผน", body: "เพื่อนเชิญคุณเข้าร่วมแผน เปิด Met เพื่อดูรายละเอียด" },
    hangout: { title: "คุณได้รับเชิญไปแฮงเอาต์", body: "เพื่อนเชิญคุณไปแฮงเอาต์ เปิด Met เพื่อดูรายละเอียด" },
    venue: { title: "คุณได้รับเชิญเข้าร่วมกิจกรรม", body: "สถานที่เชิญคุณเข้าร่วมกิจกรรม เปิด Met เพื่อดูรายละเอียด" },
  },
};

function getCommunityEventInvitationCopy(
  locale: string | null | undefined,
  kind: CommunityEventInvitationKind,
): InvitationCopy {
  const language = locale?.trim().toLowerCase().split(/[-_]/, 1)[0] ?? "en";
  return INVITATION_COPY[language]?.[kind] ?? INVITATION_COPY.en![kind]!;
}

/**
 * Send selected connections a private invitation notice. Notification copy
 * deliberately avoids event names and locations so private Plans stay private
 * on lock screens and in inbox previews.
 */
export async function notifyCommunityEventInvitation(input: {
  eventId: number;
  recipientUids: string[];
  kind: CommunityEventInvitationKind;
}): Promise<void> {
  const recipientUids = [...new Set(input.recipientUids.filter(Boolean))];
  if (recipientUids.length === 0) return;

  try {
    const recipients = await db
      .select({
        uid: profilesTable.uid,
        pushToken: profilesTable.pushToken,
        notificationPrefs: profilesTable.notificationPrefs,
        preferredLocale: profilesTable.preferredLocale,
      })
      .from(profilesTable)
      .where(inArray(profilesTable.uid, recipientUids));

    await Promise.all(recipients.map(async (recipient) => {
      if (recipient.notificationPrefs?.notifyEventUpdates === false) return;
      const copy = getCommunityEventInvitationCopy(
        recipient.preferredLocale,
        input.kind,
      );
      const payload = {
        ...copy,
        data: {
          type: "event_invitation",
          eventId: String(input.eventId),
          eventType: input.kind === "venue" ? "venue" : "member",
        },
      };
      try {
        if (recipient.pushToken) {
          const [, delivery] = await Promise.all([
            recordNotificationForUser(recipient.uid, payload).catch((error) => {
              logger.warn(
                { error, eventId: input.eventId, recipientUid: recipient.uid },
                "Could not save community event invitation to the inbox",
              );
            }),
            sendPushWithStatus(recipient.pushToken, payload, {
              persistInInbox: false,
            }),
          ]);
          if (!delivery.sent) {
            logger.warn(
              {
                eventId: input.eventId,
                recipientUid: recipient.uid,
                reason: delivery.reason,
              },
              "Community event invitation push was not delivered",
            );
          }
        } else {
          await recordNotificationForUser(recipient.uid, payload);
        }
      } catch (error) {
        logger.warn(
          { error, eventId: input.eventId, recipientUid: recipient.uid },
          "Could not deliver community event invitation",
        );
      }
    }));
  } catch (error) {
    logger.warn(
      { error, eventId: input.eventId },
      "Could not load community event invitation recipients",
    );
  }
}

/**
 * Notify active participants when an event-scoped plan chat receives a
 * message. Lock-screen copy stays generic so private event details and
 * message text are never exposed outside Met.
 */
export async function notifyCommunityEventPlanMessage(input: {
  eventId: number;
  participantUids: string[];
  senderUid: string;
  isHangout?: boolean;
}): Promise<void> {
  const recipientUids = [
    ...new Set(
      input.participantUids.filter(
        (uid) => uid.length > 0 && uid !== input.senderUid,
      ),
    ),
  ];
  if (recipientUids.length === 0) return;

  try {
    const [recipients, mutedPreferences] = await Promise.all([
      db
        .select({
          uid: profilesTable.uid,
          pushToken: profilesTable.pushToken,
          notificationPrefs: profilesTable.notificationPrefs,
        })
        .from(profilesTable)
        .where(inArray(profilesTable.uid, recipientUids)),
      db
        .select({
          userUid: communityEventPlanNotificationPreferencesTable.userUid,
        })
        .from(communityEventPlanNotificationPreferencesTable)
        .where(
          and(
            eq(communityEventPlanNotificationPreferencesTable.eventId, input.eventId),
            inArray(
              communityEventPlanNotificationPreferencesTable.userUid,
              recipientUids,
            ),
            eq(communityEventPlanNotificationPreferencesTable.muted, true),
          ),
        ),
    ]);
    const mutedUids = new Set(mutedPreferences.map((preference) => preference.userUid));
    const eligible = recipients.filter(
      (recipient) =>
        !mutedUids.has(recipient.uid) &&
        recipient.notificationPrefs?.notifyChat !== false &&
        Boolean(recipient.pushToken),
    );
    if (eligible.length === 0) return;

    const deliveries = await Promise.all(
      eligible.map((recipient) =>
        sendPushWithStatus(recipient.pushToken, {
          title: input.isHangout
            ? "New message in your Hangout Chat"
            : "New message in your plan",
          body: "Open Met to view the conversation.",
          data: {
            type: "event_plan_message",
            eventId: String(input.eventId),
            eventType: "member",
          },
        }),
      ),
    );
    logger.info(
      {
        eventId: input.eventId,
        eligibleCount: eligible.length,
        sentCount: deliveries.filter((delivery) => delivery.sent).length,
        isHangout: input.isHangout ?? false,
      },
      "Community event plan message notifications processed",
    );
  } catch (error) {
    logger.warn(
      { error, eventId: input.eventId },
      "Could not deliver community event plan message notifications",
    );
  }
}

type CommunityEventJoinDecision = "accepted" | "declined";
type CommunityEventNotificationType =
  | "hangout_join_request"
  | "hangout_join_decision"
  | "hangout_updated"
  | "hangout_cancelled";

async function notifyCommunityEventJoinRecipient(input: {
  eventId: number;
  recipientUid: string;
  type: CommunityEventNotificationType;
  requesterUid?: string;
  requestStatus?: CommunityEventJoinDecision;
}): Promise<void> {
  try {
    const [recipient] = await db
      .select({
        pushToken: profilesTable.pushToken,
        notificationPrefs: profilesTable.notificationPrefs,
        preferredLocale: profilesTable.preferredLocale,
      })
      .from(profilesTable)
      .where(eq(profilesTable.uid, input.recipientUid))
      .limit(1);
    if (!recipient || recipient.notificationPrefs?.notifyEventUpdates === false) return;

    let requesterName: string | undefined;
    if (input.type === "hangout_join_request") {
      const [requester] = input.requesterUid
        ? await db
            .select({ displayName: profilesTable.displayName })
            .from(profilesTable)
            .where(eq(profilesTable.uid, input.requesterUid))
            .limit(1)
        : [];
      requesterName = requester?.displayName
        ?.replace(/\s+/g, " ")
        .trim()
        .slice(0, 60);
    }
    const copy = getHangoutNotificationCopy(
      recipient.preferredLocale,
      input.type,
      {
        requestStatus: input.requestStatus,
        requesterName,
      },
    );

    const payload = {
      ...copy,
      data: {
        type: input.type,
        eventId: String(input.eventId),
        eventType: "member",
        ...(input.requestStatus ? { requestStatus: input.requestStatus } : {}),
      },
    };
    const persistInbox = async () => {
      try {
        await recordNotificationForUser(input.recipientUid, payload);
      } catch (error) {
        logger.warn(
          { error, eventId: input.eventId, notificationType: input.type },
          "Could not save community event notification to the inbox",
        );
      }
    };
    // Persist once by UID so notifications remain available without a device
    // token and a failed provider send cannot suppress the in-app inbox item.
    await persistInbox();
    if (!recipient.pushToken) {
      return;
    }

    const delivery = await sendPushWithStatus(recipient.pushToken, payload, {
      persistInInbox: false,
    });
    logger.info(
      {
        eventId: input.eventId,
        notificationType: input.type,
        sent: delivery.sent,
        reason: delivery.reason,
      },
      "Community event join notification processed",
    );
  } catch (error) {
    logger.warn(
      { error, eventId: input.eventId, notificationType: input.type },
      "Could not deliver community event join notification",
    );
  }
}

export async function notifyCommunityEventJoinRequest(input: {
  eventId: number;
  hostUid: string;
  requesterUid: string;
}): Promise<void> {
  await notifyCommunityEventJoinRecipient({
    ...input,
    recipientUid: input.hostUid,
    type: "hangout_join_request",
  });
}

export async function notifyCommunityEventJoinDecision(input: {
  eventId: number;
  requesterUid: string;
  status: CommunityEventJoinDecision;
}): Promise<void> {
  await notifyCommunityEventJoinRecipient({
    eventId: input.eventId,
    recipientUid: input.requesterUid,
    type: "hangout_join_decision",
    requestStatus: input.status,
  });
}

export async function notifyCommunityEventChange(input: {
  eventId: number;
  recipientUids: string[];
  type: "hangout_updated" | "hangout_cancelled";
}): Promise<void> {
  const recipientUids = [...new Set(input.recipientUids.filter(Boolean))];
  await Promise.all(
    recipientUids.map((recipientUid) =>
      notifyCommunityEventJoinRecipient({
        eventId: input.eventId,
        recipientUid,
        type: input.type,
      }),
    ),
  );
}

/**
 * Send one post-event rating prompt to accepted guests who have not already
 * rated the host. The event timestamp is claimed atomically before dispatch so
 * overlapping minute sweeps cannot send duplicate prompts.
 */
export async function runDueCommunityEventHostRatingPrompts(
  now = new Date(),
): Promise<void> {
  const endedHangouts = await db
    .select({
      id: communityEventsTable.id,
      ownerUid: communityEventsTable.ownerUid,
    })
    .from(communityEventsTable)
    .where(and(
      eq(communityEventsTable.joinApprovalRequired, true),
      eq(communityEventsTable.isHidden, false),
      isNull(communityEventsTable.ratingPromptSentAt),
      sql`COALESCE(${communityEventsTable.endsAt}, ${communityEventsTable.startsAt}) <= ${now}`,
    ));

  for (const event of endedHangouts) {
    const [claim] = await db
      .update(communityEventsTable)
      .set({ ratingPromptSentAt: now })
      .where(and(
        eq(communityEventsTable.id, event.id),
        eq(communityEventsTable.joinApprovalRequired, true),
        eq(communityEventsTable.isHidden, false),
        isNull(communityEventsTable.ratingPromptSentAt),
        sql`COALESCE(${communityEventsTable.endsAt}, ${communityEventsTable.startsAt}) <= ${now}`,
      ))
      .returning({ id: communityEventsTable.id });
    if (!claim) continue;

    try {
      const acceptedGuests = await db
        .select({
          uid: communityEventJoinRequestsTable.userUid,
          pushToken: profilesTable.pushToken,
          notificationPrefs: profilesTable.notificationPrefs,
          preferredLocale: profilesTable.preferredLocale,
        })
        .from(communityEventJoinRequestsTable)
        .innerJoin(
          profilesTable,
          eq(profilesTable.uid, communityEventJoinRequestsTable.userUid),
        )
        .where(and(
          eq(communityEventJoinRequestsTable.eventId, event.id),
          eq(communityEventJoinRequestsTable.status, "accepted"),
        ));
      if (acceptedGuests.length === 0) continue;

      const existingRatings = await db
        .select({ reviewerUid: communityEventHostRatingsTable.reviewerUid })
        .from(communityEventHostRatingsTable)
        .where(eq(communityEventHostRatingsTable.eventId, event.id));
      const ratedUids = new Set(existingRatings.map(({ reviewerUid }) => reviewerUid));
      const recipients = acceptedGuests.filter(
        (guest) =>
          guest.uid !== event.ownerUid &&
          !ratedUids.has(guest.uid) &&
          guest.notificationPrefs?.notifyEventUpdates !== false &&
          Boolean(guest.pushToken),
      );
      const deliveries = await Promise.all(
        recipients.map((recipient) =>
          {
            const copy = getHangoutNotificationCopy(
              recipient.preferredLocale,
              "hangout_host_rating_prompt",
            );
            return sendPushWithStatus(recipient.pushToken!, {
              ...copy,
              data: {
                type: "hangout_host_rating_prompt",
                eventType: "member",
                eventId: String(event.id),
              },
            });
          },
        ),
      );
      logger.info(
        {
          eventId: event.id,
          acceptedGuestCount: acceptedGuests.length,
          eligibleRecipientCount: recipients.length,
          sentCount: deliveries.filter((delivery) => delivery.sent).length,
        },
        "Completed Hangout rating prompts processed",
      );
    } catch (error) {
      logger.warn(
        { error, eventId: event.id },
        "Could not deliver completed Hangout rating prompts",
      );
    }
  }
}

const REMINDER_OFFSETS: ReadonlyArray<{
  hours: 24 | 2;
  kind: "reminder_24h" | "reminder_2h";
}> = [
  { hours: 24, kind: "reminder_24h" },
  { hours: 2, kind: "reminder_2h" },
];

/**
 * Send a generic, privacy-safe event push to current positive RSVPs and record
 * provider delivery counts. Event titles and private details are intentionally
 * omitted from lock-screen copy for invite-only events.
 */
export async function notifyVenueEventRsvps(input: {
  eventId: number;
  kind: VenueEventNotificationKind;
  scheduledFor: Date;
  isCancelled?: boolean;
}): Promise<void> {
  try {
    const [run] = await db
      .insert(venueEventNotificationRunsTable)
      .values({
        eventId: input.eventId,
        kind: input.kind,
        scheduledFor: input.scheduledFor,
      })
      .onConflictDoNothing()
      .returning({ id: venueEventNotificationRunsTable.id });

    // The unique run key also prevents duplicate sends if two API processes
    // claim the same reminder at once.
    if (!run) return;

    const recipients = await db
      .select({
        uid: venueEventRsvpsTable.userUid,
        pushToken: profilesTable.pushToken,
        notificationPrefs: profilesTable.notificationPrefs,
      })
      .from(venueEventRsvpsTable)
      .leftJoin(profilesTable, eq(profilesTable.uid, venueEventRsvpsTable.userUid))
      .where(
        and(
          eq(venueEventRsvpsTable.eventId, input.eventId),
          inArray(venueEventRsvpsTable.status, ["going", "maybe"]),
        ),
      );

    const eligible = recipients.filter(
      (recipient) =>
        recipient.notificationPrefs?.notifyEventUpdates !== false &&
        Boolean(recipient.pushToken),
    );
    const skippedCount = recipients.length - eligible.length;
    const isReminder = input.kind !== "event_update";
    const offsetHours = input.kind === "reminder_24h" ? 24 : 2;
    const title = input.isCancelled
      ? "Event cancelled"
      : isReminder
        ? "Event reminder"
        : "Event updated";
    const body = input.isCancelled
      ? "An event you RSVP’d to has been cancelled. Open Met for details."
      : isReminder
        ? `An event you RSVP’d to starts in ${offsetHours} hours. Open Met for details.`
        : "An event you RSVP’d to has changed. Open Met for details.";

    const deliveries = await Promise.all(
      eligible.map((recipient) =>
        sendPushWithStatus(recipient.pushToken, {
          title,
          body,
          data: {
            type: "venue_event_notification",
            eventType: "venue",
            eventId: String(input.eventId),
            notificationKind: input.kind,
          },
        }),
      ),
    );
    const sentCount = deliveries.filter((delivery) => delivery.sent).length;
    const failedCount = deliveries.length - sentCount;
    const status =
      failedCount === 0 ? "sent" : sentCount === 0 ? "failed" : "partial";

    await db
      .update(venueEventNotificationRunsTable)
      .set({
        recipientCount: recipients.length,
        sentCount,
        skippedCount,
        failedCount,
        status,
        completedAt: new Date(),
      })
      .where(eq(venueEventNotificationRunsTable.id, run.id));
  } catch (error) {
    logger.warn(
      { error, eventId: input.eventId, kind: input.kind },
      "Could not deliver venue event notification",
    );
  }
}

/**
 * The API process runs this inexpensive sweep once a minute. It only sends
 * reminders that are less than an hour overdue, so an extended outage never
 * results in a stale notification after the event is already underway.
 */
export async function runDueVenueEventReminders(now = new Date()): Promise<void> {
  const dueWindowEnd = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const events = await db
    .select({
      id: venueEventsTable.id,
      startsAt: venueEventsTable.startsAt,
      reminderOffsetsHours: venueEventsTable.reminderOffsetsHours,
      isPublished: venueEventsTable.isPublished,
    })
    .from(venueEventsTable)
    .where(
      and(
        eq(venueEventsTable.isPublished, true),
        eq(venueEventsTable.isHidden, false),
        gt(venueEventsTable.startsAt, now),
        lte(venueEventsTable.startsAt, dueWindowEnd),
      ),
    );

  for (const event of events) {
    for (const reminder of REMINDER_OFFSETS) {
      if (!event.reminderOffsetsHours.includes(reminder.hours)) continue;
      const scheduledFor = new Date(
        event.startsAt.getTime() - reminder.hours * 60 * 60 * 1000,
      );
      const latenessMs = now.getTime() - scheduledFor.getTime();
      if (latenessMs < 0 || latenessMs >= 60 * 60 * 1000) continue;

      await notifyVenueEventRsvps({
        eventId: event.id,
        kind: reminder.kind,
        scheduledFor,
      });
    }
  }
}

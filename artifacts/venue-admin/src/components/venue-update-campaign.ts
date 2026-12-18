import type { VenueOutreachHistoryEntry } from "@workspace/api-client-react";
import { GLOBAL_VENUE_PROSPECTS, type GlobalVenueProspect } from "./globalVenueProspects";
import { createDefaultVenueIntroCopy, type VenueIntroProfileCopy } from "./venue-intro-profile-copy";
import { dedupeVenueHistory } from "./venue-outreach-worklist";
import { MAX_VENUE_OUTREACH_BATCH } from "./global-venue-batch-selection";

export const UPDATE_TEMPLATE_ID = "global_venue_update";
export const UPDATE_TEMPLATE_ES_ID = "global_venue_update_es";

export type VenueUpdateDraft = GlobalVenueProspect & {
  selected: boolean;
  pdfCopy: VenueIntroProfileCopy;
  placeId?: string;
  venueOwnerProfileId?: number;
  sourceGroupKey?: string;
  attemptedInSession?: boolean;
};

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function timeOf(entry: VenueOutreachHistoryEntry): number {
  return Date.parse(entry.sentAt ?? entry.createdAt) || 0;
}

function hasUncertainAttemptAfterLastSuccess(
  entries: VenueOutreachHistoryEntry[],
  lastSuccess: VenueOutreachHistoryEntry,
): boolean {
  const lastSuccessTime = timeOf(lastSuccess);
  return entries.some((entry) => {
    const createdAt = Date.parse(entry.createdAt) || 0;
    return createdAt > lastSuccessTime &&
      ["sending", "delivery_uncertain", "bounced"].includes(entry.deliveryStatus);
  });
}

function hasPriorUpdateAttempt(entries: VenueOutreachHistoryEntry[]): boolean {
  return entries.some((entry) =>
    [UPDATE_TEMPLATE_ID, UPDATE_TEMPLATE_ES_ID].includes(entry.template) &&
    ["sent", "sending", "delivery_uncertain", "bounced"].includes(entry.deliveryStatus),
  );
}

export function makeVenueUpdateDrafts(
  history: VenueOutreachHistoryEntry[],
  suppressedEmails: string[],
): VenueUpdateDraft[] {
  const suppressed = new Set(suppressedEmails.map(normalizeEmail));
  const groups = dedupeVenueHistory(history);
  const groupsByContact = new Map<string, typeof groups>();
  for (const group of groups) {
    for (const email of new Set(group.events.map((entry) => normalizeEmail(entry.recipientEmail)))) {
      if (!email) continue;
      const matches = groupsByContact.get(email) ?? [];
      matches.push(group);
      groupsByContact.set(email, matches);
    }
  }

  let selectedCount = 0;
  const output: VenueUpdateDraft[] = [];
  for (const prospect of GLOBAL_VENUE_PROSPECTS) {
    if (
      prospect.fitTier !== "top" ||
      !prospect.email.trim() ||
      prospect.outreachHoldReason?.trim()
    ) {
      continue;
    }
    const email = normalizeEmail(prospect.email);
    if (suppressed.has(email)) continue;

    const groupsForContact = groupsByContact.get(email) ?? [];
    const matchingHistory = groupsForContact.flatMap((group) =>
      group.events.filter((entry) => normalizeEmail(entry.recipientEmail) === email),
    );
    const lastSuccess = matchingHistory
      .filter((entry) => entry.deliveryStatus === "sent")
      .sort((a, b) => timeOf(b) - timeOf(a) || a.id.localeCompare(b.id))[0];
    if (!lastSuccess || hasPriorUpdateAttempt(matchingHistory)) continue;
    if (hasUncertainAttemptAfterLastSuccess(matchingHistory, lastSuccess)) continue;

    const group = groupsForContact.find((candidate) => candidate.events.includes(lastSuccess));
    if (!group) continue;
    const pdfCopy = createDefaultVenueIntroCopy({
      venueName: prospect.name,
      pdfDisplayName: prospect.pdfDisplayName,
      venueCategory: prospect.category,
      venueLocation: prospect.location,
      coverCopy: prospect.fitReason,
      pdfHook: prospect.pdfHook,
      language: prospect.outreachLanguage ?? "en",
    });
    output.push({
      ...prospect,
      id: `update-${prospect.id}`,
      selected: selectedCount < MAX_VENUE_OUTREACH_BATCH,
      pdfCopy,
      placeId: lastSuccess.placeId ?? group.latest.placeId ?? undefined,
      venueOwnerProfileId: lastSuccess.venueOwnerProfileId ?? group.latest.venueOwnerProfileId ?? undefined,
      sourceGroupKey: group.key,
      attemptedInSession: false,
    });
    if (selectedCount < MAX_VENUE_OUTREACH_BATCH) selectedCount += 1;
  }
  return output;
}

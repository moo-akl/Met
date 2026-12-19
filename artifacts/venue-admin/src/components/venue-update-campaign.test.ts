import assert from "node:assert/strict";
import test from "node:test";
import type { VenueOutreachHistoryEntry } from "@workspace/api-client-react";
import { GLOBAL_VENUE_PROSPECTS } from "./globalVenueProspects.ts";
import { makeVenueUpdateDrafts, UPDATE_TEMPLATE_ID } from "./venue-update-campaign.ts";

function entry(
  prospectEmail: string,
  overrides: Partial<VenueOutreachHistoryEntry> = {},
): VenueOutreachHistoryEntry {
  return {
    id: "prior-send",
    kind: "new_venue_outreach",
    businessName: "Previously invited venue",
    recipientEmail: prospectEmail,
    template: "global_venue_prospect",
    deliveryStatus: "sent",
    deliveryFailureStatus: null,
    deliveryFailureReason: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    sentAt: "2026-01-01T00:00:00.000Z",
    venueOwnerProfileId: null,
    applicationId: null,
    applicationStatus: null,
    placeId: null,
    gmailRepliedAt: null,
    gmailThreadId: null,
    gmailReplyClassification: null,
    expiresAt: null,
    linkStatus: "none",
    venueKey: `prospect:${prospectEmail}`,
    assignedAgentId: null,
    assignedAgentName: null,
    nextActionNote: null,
    nextActionDueDate: null,
    manualInterestLevel: null,
    manualReplyEvents: [],
    ...overrides,
  };
}

const topFit = GLOBAL_VENUE_PROSPECTS.find((prospect) => prospect.fitTier === "top")!;

test("selects previously invited Top Fit venues, including those that replied", () => {
  const drafts = makeVenueUpdateDrafts([
    entry(topFit.email, {
      gmailRepliedAt: "2026-01-02T00:00:00.000Z",
      gmailReplyClassification: "interested",
    }),
  ], []);

  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].email, topFit.email);
  assert.equal(drafts[0].selected, true);
  assert.equal(drafts[0].sourceGroupKey?.length ? true : false, true);
});

test("excludes suppressed addresses and contacts with no earlier delivered email", () => {
  const drafts = makeVenueUpdateDrafts([
    entry(topFit.email),
  ], [topFit.email.toUpperCase()]);
  assert.deepEqual(drafts, []);
  assert.deepEqual(makeVenueUpdateDrafts([], []), []);
});

test("does not include an address twice after an update attempt or uncertain delivery", () => {
  assert.deepEqual(makeVenueUpdateDrafts([
    entry(topFit.email),
    entry(topFit.email, {
      id: "update-send",
      template: UPDATE_TEMPLATE_ID,
      createdAt: "2026-01-02T00:00:00.000Z",
      sentAt: "2026-01-02T00:00:00.000Z",
    }),
  ], []), []);

  assert.deepEqual(makeVenueUpdateDrafts([
    entry(topFit.email),
    entry(topFit.email, {
      id: "uncertain",
      deliveryStatus: "delivery_uncertain",
      createdAt: "2026-01-02T00:00:00.000Z",
      sentAt: null,
    }),
  ], []), []);
});

export type EventInviteShareContent = {
  message: string;
  title: string;
};

/**
 * Keep the invitation copy and its destination in one native share payload.
 * Social apps can then render the URL's Open Graph title and image as a single
 * preview instead of treating `message` and the separate `url` field as two
 * share items.
 */
export function buildEventInviteShareContent(
  invitationMessage: string,
  inviteUrl: string,
  title: string,
): EventInviteShareContent {
  const message = invitationMessage.trim();
  const url = inviteUrl.trim();
  if (!url) {
    throw new Error("An invitation link is required to share this activity.");
  }

  return {
    message: [message, url].filter(Boolean).join("\n"),
    title: title.trim() || "Met invitation",
  };
}

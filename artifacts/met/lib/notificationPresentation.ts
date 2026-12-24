export type NotificationPresentationColors = {
  primary: string;
  destructive: string;
  secondaryForeground: string;
  text: string;
  accent: string;
  mutedForeground: string;
};

export type NotificationPresentation = {
  icon:
    | "heart"
    | "map-pin"
    | "camera"
    | "shield"
    | "message-circle"
    | "mail"
    | "calendar"
    | "bell";
  color: string;
};

export function getNotificationPresentation(
  data: { type?: unknown; chatType?: unknown },
  colors: NotificationPresentationColors,
): NotificationPresentation {
  const type = typeof data.type === "string" ? data.type : undefined;

  if (type === "dating_like") {
    return { icon: "heart", color: colors.destructive };
  }
  if (type === "dating_match") {
    return { icon: "heart", color: colors.primary };
  }
  if (type === "dating_nearby") {
    return { icon: "map-pin", color: colors.secondaryForeground };
  }
  if (type === "dating_photo_verification_decision") {
    return { icon: "camera", color: colors.primary };
  }
  if (type === "dating_government_id_verification_decision") {
    return { icon: "shield", color: colors.text };
  }
  if (type === "chat_message" && data.chatType === "dating") {
    return { icon: "message-circle", color: colors.accent };
  }
  if (type === "chat_message") {
    return { icon: "message-circle", color: colors.primary };
  }
  if (type === "event_invitation") {
    return { icon: "mail", color: colors.primary };
  }
  if (
    type === "event_plan_message" ||
    type?.startsWith("hangout_") ||
    type === "event_reminder" ||
    type === "venue_event_notification"
  ) {
    return { icon: "calendar", color: colors.secondaryForeground };
  }
  if (type === "reveal_accepted" || type === "reveal_request") {
    return { icon: "heart", color: colors.primary };
  }
  return { icon: "bell", color: colors.mutedForeground };
}

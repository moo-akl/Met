import type { AlertButton } from "react-native";

export function isDatingLikeLimitReached(
  tier: string | null | undefined,
  likesRemaining: number | null | undefined,
): boolean {
  return tier === "free" && likesRemaining === 0;
}

export function formatDatingLikeResetAt(
  resetAt: string | null | undefined,
  locale: string,
  now = Date.now(),
): string | null {
  if (!resetAt) return null;
  const date = new Date(resetAt);
  if (!Number.isFinite(date.getTime()) || date.getTime() <= now) return null;

  // No explicit timeZone: format in the user's device-local time zone.
  return new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function buildDatingLikeLimitMessage(
  baseMessage: string,
  resetAt: string | null | undefined,
  locale: string,
  formatResetLabel: (localDateTime: string) => string,
  now = Date.now(),
): string {
  const localDateTime = formatDatingLikeResetAt(resetAt, locale, now);
  return localDateTime
    ? `${baseMessage}\n${formatResetLabel(localDateTime)}`
    : baseMessage;
}

export function getDatingLikeLimitButtons(
  notNowLabel: string,
  upgradeLabel: string,
  onUpgrade: () => void,
): AlertButton[] {
  return [
    { text: notNowLabel, style: "cancel" },
    { text: upgradeLabel, onPress: onUpgrade },
  ];
}

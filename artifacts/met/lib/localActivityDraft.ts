export type LocalActivityDraft = {
  title: string;
  description: string;
  startsAt?: Date;
  dateCue?: string;
  placeCue?: string;
};

const datePattern =
  /\b(?:today|tonight|tomorrow|this weekend|next week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i;
const placePattern =
  /\b(?:at|near|in|by)\s+([^,.;]+?)(?=\s+(?:then|after|before|with|today|tonight|tomorrow|this weekend|next week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|[,.;]|$)/i;
const twelveHourTimePattern =
  /\b(?:at\s*)?(\d{1,2})(?::([0-5]\d))?\s*(a\.?m\.?|p\.?m\.?)\b/i;
const twentyFourHourTimePattern =
  /\b(?:at\s*)?([01]?\d|2[0-3]):([0-5]\d)\b/i;

function extractTime(idea: string): { hour: number; minute: number; cue: string } | null {
  const twelveHour = idea.match(twelveHourTimePattern);
  if (twelveHour) {
    const rawHour = Number(twelveHour[1]);
    const minute = Number(twelveHour[2] ?? "0");
    const meridiem = twelveHour[3]!.replaceAll(".", "").toLowerCase();
    if (rawHour < 1 || rawHour > 12) return null;
    const hour = (rawHour % 12) + (meridiem === "pm" ? 12 : 0);
    const cue = new Date(2000, 0, 1, hour, minute).toLocaleTimeString("en", {
      hour: "numeric",
      minute: minute ? "2-digit" : undefined,
    });
    return { hour, minute, cue };
  }

  const twentyFourHour = idea.match(twentyFourHourTimePattern);
  if (!twentyFourHour) return null;
  const hour = Number(twentyFourHour[1]);
  const minute = Number(twentyFourHour[2]);
  const cue = new Date(2000, 0, 1, hour, minute).toLocaleTimeString("en", {
    hour: "numeric",
    minute: "2-digit",
  });
  return { hour, minute, cue };
}

function applyDateCue(date: Date, cue: string | undefined): void {
  if (!cue) return;
  const normalized = cue.toLowerCase();
  if (normalized === "today" || normalized === "tonight") return;
  if (normalized === "tomorrow") {
    date.setDate(date.getDate() + 1);
    return;
  }
  if (normalized === "this weekend") {
    const daysUntilSaturday = (6 - date.getDay() + 7) % 7;
    date.setDate(date.getDate() + daysUntilSaturday);
    return;
  }
  if (normalized === "next week") {
    date.setDate(date.getDate() + 7);
    return;
  }

  const weekdays = [
    "sunday",
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
  ];
  const targetDay = weekdays.indexOf(normalized);
  if (targetDay >= 0) {
    const daysAhead = (targetDay - date.getDay() + 7) % 7 || 7;
    date.setDate(date.getDate() + daysAhead);
  }
}

function trimToWordBoundary(value: string, maxLength: number): string {
  if (value.length <= maxLength) return value;
  const shortened = value.slice(0, maxLength);
  const lastSpace = shortened.lastIndexOf(" ");
  return (lastSpace > maxLength * 0.65 ? shortened.slice(0, lastSpace) : shortened).trim();
}

/**
 * Makes a small, deterministic draft from the user's own words.
 * This function runs locally and never sends text to a model or service.
 */
export function makeLocalActivityDraft(
  idea: string,
  baseStartDate: Date = new Date(),
  referenceDate: Date = new Date(),
): LocalActivityDraft {
  const description = idea.replace(/\s+/g, " ").trim();
  const detectedDate = description.match(datePattern)?.[0];
  const detectedTime = extractTime(description);
  const withoutTime = description
    .replace(twelveHourTimePattern, " ")
    .replace(twentyFourHourTimePattern, " ");
  const placeCue = withoutTime.match(placePattern)?.[1]?.trim();
  const dateCue = [
    detectedDate,
    detectedTime?.cue,
  ].filter((part): part is string => Boolean(part)).join(" at ");
  const startsAt =
    detectedDate || detectedTime
      ? new Date(detectedDate ? referenceDate : baseStartDate)
      : undefined;
  if (startsAt) {
    applyDateCue(startsAt, detectedDate);
    if (detectedTime) {
      startsAt.setHours(detectedTime.hour, detectedTime.minute, 0, 0);
    }
  }
  const titleSeed = description
    .replace(
      /^(?:let'?s(?:\s+(?:go|do|meet|have))?|we could|we should|i want to|how about|maybe)\s+/i,
      "",
    )
    .replace(twelveHourTimePattern, " ")
    .replace(twentyFourHourTimePattern, " ")
    .replace(
      /\b(?:today|tonight|tomorrow|this weekend|next week|on (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b.*$/i,
      "",
    )
    .replace(/\s+(?:at|near|in|by)\s+.+$/i, "")
    .replace(/[,.!?;:]+$/g, "")
    .trim();
  const title = trimToWordBoundary(titleSeed || description, 120);

  return {
    title,
    description,
    ...(startsAt ? { startsAt } : {}),
    ...(dateCue ? { dateCue } : {}),
    ...(placeCue ? { placeCue } : {}),
  };
}

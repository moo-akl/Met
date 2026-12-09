export type ActivityDatePreset = "tomorrow" | "weekend" | "nextWeek";

function atLocalTime(now: Date, daysAhead: number, hour: number): Date {
  const date = new Date(now);
  date.setDate(date.getDate() + daysAhead);
  date.setHours(hour, 0, 0, 0);
  return date;
}

export function getActivityDatePreset(
  preset: ActivityDatePreset,
  now = new Date(),
): Date {
  if (preset === "tomorrow") return atLocalTime(now, 1, 19);

  if (preset === "weekend") {
    for (let daysAhead = 0; daysAhead <= 7; daysAhead += 1) {
      const candidate = new Date(now);
      candidate.setDate(candidate.getDate() + daysAhead);
      const weekday = candidate.getDay();
      if (weekday !== 0 && weekday !== 6) continue;
      candidate.setHours(12, 0, 0, 0);
      if (candidate.getTime() > now.getTime()) return candidate;
    }
    return atLocalTime(now, 7, 12);
  }

  const daysUntilMonday = (8 - now.getDay()) % 7 || 7;
  return atLocalTime(now, daysUntilMonday, 18);
}

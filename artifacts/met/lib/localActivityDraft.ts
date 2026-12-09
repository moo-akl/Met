export type LocalActivityDraft = {
  title: string;
  description: string;
  dateCue?: string;
  placeCue?: string;
};

const datePattern =
  /\b(?:today|tonight|tomorrow|this weekend|next week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i;
const placePattern =
  /\b(?:at|near|in|by)\s+([^,.;]+?)(?=\s+(?:then|after|before|with|today|tonight|tomorrow|this weekend|next week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|[,.;]|$)/i;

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
export function makeLocalActivityDraft(idea: string): LocalActivityDraft {
  const description = idea.replace(/\s+/g, " ").trim();
  const dateCue = description.match(datePattern)?.[0];
  const placeCue = description.match(placePattern)?.[1]?.trim();
  const titleSeed = description
    .replace(
      /^(?:let'?s(?:\s+(?:go|do|meet|have))?|we could|we should|i want to|how about|maybe)\s+/i,
      "",
    )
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
    ...(dateCue ? { dateCue } : {}),
    ...(placeCue ? { placeCue } : {}),
  };
}

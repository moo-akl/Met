import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY = "met_recent_event_location_searches_v1";
const MAX_RECENT_SEARCHES = 3;

export function normalizeRecentEventLocationSearches(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const unique = new Set<string>();
  for (const entry of value) {
    if (typeof entry !== "string") continue;
    const query = entry.trim().slice(0, 120);
    if (query.length >= 3) unique.add(query);
    if (unique.size >= MAX_RECENT_SEARCHES) break;
  }
  return [...unique];
}

export async function loadRecentEventLocationSearches(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    return raw ? normalizeRecentEventLocationSearches(JSON.parse(raw)) : [];
  } catch (error) {
    console.warn("[event-location] failed to load recent searches", error);
    return [];
  }
}

export async function rememberEventLocationSearch(query: string): Promise<string[]> {
  const cleanQuery = query.trim().slice(0, 120);
  if (cleanQuery.length < 3) return loadRecentEventLocationSearches();

  const current = await loadRecentEventLocationSearches();
  const next = normalizeRecentEventLocationSearches([
    cleanQuery,
    ...current.filter((entry) => entry.toLocaleLowerCase() !== cleanQuery.toLocaleLowerCase()),
  ]);
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch (error) {
    console.warn("[event-location] failed to save recent search", error);
  }
  return next;
}

export async function clearRecentEventLocationSearches(): Promise<void> {
  try {
    await AsyncStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    console.warn("[event-location] failed to clear recent searches", error);
  }
}

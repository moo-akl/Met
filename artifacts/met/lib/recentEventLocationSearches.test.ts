const mockStorage = new Map<string, string>();

jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockStorage.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStorage.set(key, value);
    }),
    removeItem: jest.fn(async (key: string) => {
      mockStorage.delete(key);
    }),
  },
}));

import {
  clearRecentEventLocationSearches,
  loadRecentEventLocationSearches,
  rememberEventLocationSearch,
} from "./recentEventLocationSearches";

describe("recent event location searches", () => {
  beforeEach(async () => {
    await clearRecentEventLocationSearches();
  });

  it("stores recent search phrases newest-first without duplicates", async () => {
    await rememberEventLocationSearch("Riverside Cafe");
    await rememberEventLocationSearch("City Park");
    const recent = await rememberEventLocationSearch("riverside cafe");

    expect(recent).toEqual(["riverside cafe", "City Park"]);
    expect(await loadRecentEventLocationSearches()).toEqual(recent);
  });

  it("keeps only three valid search phrases", async () => {
    await rememberEventLocationSearch("First place");
    await rememberEventLocationSearch("Second place");
    await rememberEventLocationSearch("Third place");
    const recent = await rememberEventLocationSearch("Fourth place");

    expect(recent).toEqual(["Fourth place", "Third place", "Second place"]);
  });

  it("clears saved search phrases", async () => {
    await rememberEventLocationSearch("City Park");
    await clearRecentEventLocationSearches();

    expect(await loadRecentEventLocationSearches()).toEqual([]);
  });
});

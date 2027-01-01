import { describe, expect, it } from "vitest";

import {
  ageOnDate,
  approximateDistanceKm,
  areDatingPreferencesCompatible,
  distanceMeters,
  isAdultBirthDate,
  isDistanceOver100Km,
  isPlausibleDatingLocationChange,
  roundDatingCoordinate,
  type DatingPreferences,
} from "./datingMatching";

describe("Dating eligibility and distance helpers", () => {
  it("applies the adult age cutoff on the exact birthday", () => {
    const beforeEighteenthBirthday = new Date("2026-12-20T12:00:00.000Z");
    const eighteenthBirthday = new Date("2026-12-21T12:00:00.000Z");

    expect(ageOnDate("2008-12-21", beforeEighteenthBirthday)).toBe(17);
    expect(isAdultBirthDate("2008-12-21", beforeEighteenthBirthday)).toBe(false);
    expect(ageOnDate("2008-12-21", eighteenthBirthday)).toBe(18);
    expect(isAdultBirthDate("2008-12-21", eighteenthBirthday)).toBe(true);
    expect(isAdultBirthDate("not-a-date", eighteenthBirthday)).toBe(false);
  });

  it("requires gender and age preferences to match in both directions", () => {
    const today = new Date("2026-12-21T12:00:00.000Z");
    const personA: DatingPreferences = {
      birthDate: "1995-01-01",
      gender: "woman",
      interestedIn: ["man"],
      minAge: 25,
      maxAge: 40,
    };
    const personB: DatingPreferences = {
      birthDate: "1990-01-01",
      gender: "man",
      interestedIn: ["woman"],
      minAge: 25,
      maxAge: 40,
    };

    expect(areDatingPreferencesCompatible(personA, personB, today)).toBe(true);
    expect(
      areDatingPreferencesCompatible(
        personA,
        { ...personB, interestedIn: ["man"] },
        today,
      ),
    ).toBe(false);
    expect(
      areDatingPreferencesCompatible(
        personA,
        { ...personB, minAge: 45 },
        today,
      ),
    ).toBe(false);
  });

  it("rounds stored coordinates and only exposes coarse distance buckets", () => {
    expect(roundDatingCoordinate(13.756331)).toBe(13.76);
    expect(roundDatingCoordinate(100.501762)).toBe(100.5);
    expect(distanceMeters(13.7563, 100.5018, 13.7563, 100.5018)).toBe(0);
    expect(approximateDistanceKm(900)).toBe(1);
    expect(approximateDistanceKm(1_500)).toBe(2);
    expect(approximateDistanceKm(3_000)).toBe(5);
    expect(approximateDistanceKm(12_000)).toBe(15);
  });

  it("marks distances over 100 km without exposing the precise distance", () => {
    expect(isDistanceOver100Km(99_999)).toBe(false);
    expect(isDistanceOver100Km(100_000)).toBe(false);
    expect(isDistanceOver100Km(100_001)).toBe(true);
    expect(approximateDistanceKm(150_000)).toBe(100);
  });

  it("allows a nearby updated cell but rejects implausible rapid relocations", () => {
    const now = new Date("2026-12-21T12:00:00.000Z");
    const previous = {
      lat: 13.75,
      lng: 100.5,
      updatedAt: new Date(now.getTime() - 60_000),
    };

    expect(
      isPlausibleDatingLocationChange(
        previous,
        { lat: 13.76, lng: 100.5 },
        now,
      ),
    ).toBe(true);
    expect(
      isPlausibleDatingLocationChange(
        previous,
        { lat: 40.71, lng: -74 },
        now,
      ),
    ).toBe(false);
  });
});

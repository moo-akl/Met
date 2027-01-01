export type DatingGender = "woman" | "man" | "nonbinary" | "another";

export interface DatingPreferences {
  birthDate: string;
  gender: DatingGender;
  interestedIn: DatingGender[];
  minAge: number;
  maxAge: number;
}

export function ageOnDate(birthDate: string, today = new Date()): number {
  const [year, month, day] = birthDate.split("-").map(Number);
  const age = today.getUTCFullYear() - year;
  const hadBirthday =
    today.getUTCMonth() + 1 > month ||
    (today.getUTCMonth() + 1 === month && today.getUTCDate() >= day);
  return age - (hadBirthday ? 0 : 1);
}

export function isAdultBirthDate(birthDate: string, today = new Date()): boolean {
  const parsed = new Date(`${birthDate}T00:00:00.000Z`);
  return (
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === birthDate &&
    ageOnDate(birthDate, today) >= 18
  );
}

export function areDatingPreferencesCompatible(
  a: DatingPreferences,
  b: DatingPreferences,
  today = new Date(),
): boolean {
  const ageA = ageOnDate(a.birthDate, today);
  const ageB = ageOnDate(b.birthDate, today);
  return (
    a.interestedIn.includes(b.gender) &&
    b.interestedIn.includes(a.gender) &&
    ageB >= a.minAge &&
    ageB <= a.maxAge &&
    ageA >= b.minAge &&
    ageA <= b.maxAge
  );
}

export function roundDatingCoordinate(value: number): number {
  return Math.round(value * 100) / 100;
}

const MAX_DATING_LOCATION_SPEED_KMH = 350;
const DATING_LOCATION_CELL_TOLERANCE_METERS = 2_500;

/**
 * Rejects obvious teleport-style changes between fresh Dating locations.
 * The comparison uses only the existing rounded location cell; it does not
 * retain a coordinate history or claim that client GPS is attested.
 */
export function isPlausibleDatingLocationChange(
  previous: { lat: number; lng: number; updatedAt: Date },
  next: { lat: number; lng: number },
  now = new Date(),
): boolean {
  const elapsedMs = Math.max(0, now.getTime() - previous.updatedAt.getTime());
  const maximumTravelMeters =
    DATING_LOCATION_CELL_TOLERANCE_METERS +
    (elapsedMs / 3_600_000) * MAX_DATING_LOCATION_SPEED_KMH * 1_000;

  return (
    distanceMeters(previous.lat, previous.lng, next.lat, next.lng) <=
    maximumTravelMeters
  );
}

export function distanceMeters(
  latA: number,
  lngA: number,
  latB: number,
  lngB: number,
): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = radians(latB - latA);
  const dLng = radians(lngB - lngA);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(latA)) *
      Math.cos(radians(latB)) *
      Math.sin(dLng / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function approximateDistanceKm(distanceInMeters: number): number {
  if (distanceInMeters <= 1_000) return 1;
  if (distanceInMeters <= 2_500) return 2;
  if (distanceInMeters <= 5_000) return 5;
  if (distanceInMeters <= 10_000) return 10;
  return Math.min(100, Math.ceil(distanceInMeters / 5_000) * 5);
}

export function isDistanceOver100Km(distanceInMeters: number): boolean {
  return distanceInMeters > 100_000;
}


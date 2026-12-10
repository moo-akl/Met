import * as Location from "expo-location";
import type { EventLocationSearchResult } from "@workspace/api-client-react";
import type { Coordinates } from "@/lib/nearestEventLocations";

function clean(value: string | null | undefined): string | null {
  const cleaned = value?.trim().replace(/\s+/g, " ");
  return cleaned ? cleaned : null;
}

export async function geocodeDevicePlaceCenter(
  query: string,
): Promise<Coordinates | null> {
  const matches = await Location.geocodeAsync(query.trim());
  const match = matches.find(
    ({ latitude, longitude }) =>
      Number.isFinite(latitude) &&
      Number.isFinite(longitude) &&
      latitude >= -90 &&
      latitude <= 90 &&
      longitude >= -180 &&
      longitude <= 180,
  );
  return match
    ? { latitude: match.latitude, longitude: match.longitude }
    : null;
}

/**
 * Address search using the phone's built-in geocoder.
 * It does not need device-location permission or an app-owned API key.
 * The caller can use Photon when the device geocoder has no usable matches.
 */
export async function searchDevicePlaceAddresses(
  query: string,
): Promise<EventLocationSearchResult[]> {
  const matches = await Location.geocodeAsync(query.trim());
  const results = await Promise.all(
    matches.slice(0, 5).map(async ({ latitude, longitude }) => {
      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
      ) {
        return null;
      }

      const [address] = await Location.reverseGeocodeAsync({
        latitude,
        longitude,
      });
      if (!address) return null;

      const label =
        clean(address.formattedAddress) ??
        [
          clean(address.name),
          clean(address.streetNumber),
          clean(address.street),
          clean(address.district),
          clean(address.city),
          clean(address.region),
          clean(address.country),
        ]
          .filter((part): part is string => Boolean(part))
          .filter((part, index, parts) => parts.indexOf(part) === index)
          .join(", ");
      if (!label) return null;

      return {
        placeId: `device-geocode:${latitude.toFixed(6)}:${longitude.toFixed(6)}`,
        label: label.slice(0, 200),
        name:
          clean(address.name) ??
          clean(address.street) ??
          clean(address.city) ??
          label.slice(0, 160),
        latitude,
        longitude,
      };
    }),
  );

  const seen = new Set<string>();
  return results.filter((result): result is EventLocationSearchResult => {
    if (!result || seen.has(result.placeId)) return false;
    seen.add(result.placeId);
    return true;
  });
}

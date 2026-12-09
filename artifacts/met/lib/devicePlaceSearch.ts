import * as Location from "expo-location";
import type { EventLocationSearchResult } from "@workspace/api-client-react";

function clean(value: string | null | undefined): string | null {
  const cleaned = value?.trim().replace(/\s+/g, " ");
  return cleaned ? cleaned : null;
}

/**
 * Address-only backup search using the phone's built-in geocoder.
 * It is called only after the user taps the fallback action; it does not
 * need device-location permission or an app-owned API key.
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

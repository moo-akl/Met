jest.mock("expo-location", () => ({
  geocodeAsync: jest.fn(),
  reverseGeocodeAsync: jest.fn(),
}));

import * as Location from "expo-location";
import { searchDevicePlaceAddresses } from "../devicePlaceSearch";

describe("searchDevicePlaceAddresses", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("turns native geocoder matches into selectable address results", async () => {
    jest.mocked(Location.geocodeAsync).mockResolvedValue([
      { latitude: 13.75, longitude: 100.5 },
    ]);
    jest.mocked(Location.reverseGeocodeAsync).mockResolvedValue([
      {
        name: "Central Park",
        streetNumber: null,
        street: "Example Road",
        district: "Pathum Wan",
        city: "Bangkok",
        subregion: null,
        region: "Bangkok",
        country: "Thailand",
        postalCode: null,
        isoCountryCode: "TH",
        timezone: null,
        formattedAddress: "Central Park, Example Road, Bangkok",
      },
    ]);

    await expect(searchDevicePlaceAddresses("Central Park")).resolves.toEqual([
      {
        placeId: "device-geocode:13.750000:100.500000",
        label: "Central Park, Example Road, Bangkok",
        name: "Central Park",
        latitude: 13.75,
        longitude: 100.5,
      },
    ]);
    expect(Location.geocodeAsync).toHaveBeenCalledWith("Central Park");
  });

  it("drops invalid coordinates and results without a readable address", async () => {
    jest.mocked(Location.geocodeAsync).mockResolvedValue([
      { latitude: 95, longitude: 181 },
      { latitude: 13.75, longitude: 100.5 },
    ]);
    jest.mocked(Location.reverseGeocodeAsync).mockResolvedValue([
      {
        name: null,
        streetNumber: null,
        street: null,
        district: null,
        city: null,
        subregion: null,
        region: null,
        country: null,
        postalCode: null,
        isoCountryCode: null,
        timezone: null,
        formattedAddress: null,
      },
    ]);

    await expect(searchDevicePlaceAddresses("somewhere")).resolves.toEqual([]);
    expect(Location.reverseGeocodeAsync).toHaveBeenCalledTimes(1);
  });
});

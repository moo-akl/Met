jest.mock("../api/client", () => ({
  api: { getProfile: jest.fn() },
}));

jest.mock("../firestore/encounters", () => ({
  getMetPerson: jest.fn(),
  getPeerRequestState: jest.fn(),
}));

import { api } from "../api/client";
import {
  getMetPerson,
  getPeerRequestState,
} from "../firestore/encounters";
import { loadNotificationEncounter } from "../notificationEncounter";

const getProfileMock = api.getProfile as jest.Mock;
const getMetPersonMock = getMetPerson as jest.Mock;
const getPeerRequestStateMock = getPeerRequestState as jest.Mock;

const profile = {
  displayName: "Alex",
  photoUrl: "https://example.test/alex.jpg",
  bio: "Hello",
  socials: {},
  interests: ["Coffee"],
  isVisible: true,
};

describe("loadNotificationEncounter", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getMetPersonMock.mockResolvedValue({
      otherUid: "peer",
      lastMet: 1234,
      metCount: 2,
      location: null,
      tier: "free",
    });
    getPeerRequestStateMock.mockResolvedValue(null);
    getProfileMock.mockResolvedValue(profile);
  });

  it("builds a current encounter only after server and profile verification", async () => {
    const result = await loadNotificationEncounter("viewer", "peer");

    expect(getMetPersonMock).toHaveBeenCalledWith("viewer", "peer");
    expect(getProfileMock).toHaveBeenCalledWith({ uid: "viewer" }, "peer");
    expect(result).toEqual({
      status: "available",
      encounter: expect.objectContaining({
        id: "peer",
        realName: "Alex",
        photoUri: profile.photoUrl,
        encounterCount: 2,
        firstSeenAt: 1234,
        lastSeenAt: 1234,
        status: "encounter",
      }),
    });
  });

  it("uses the current accepted request state for re-encounter taps", async () => {
    getPeerRequestStateMock.mockResolvedValue({
      direction: "inbound",
      status: "accepted",
    });

    const result = await loadNotificationEncounter("viewer", "peer");

    expect(result.status).toBe("available");
    if (result.status === "available") {
      expect(result.encounter.status).toBe("connected");
    }
  });

  it("reports removed encounter records as unavailable without fetching a profile", async () => {
    getMetPersonMock.mockResolvedValue(null);

    await expect(loadNotificationEncounter("viewer", "peer")).resolves.toEqual({
      status: "unavailable",
    });
    expect(getProfileMock).not.toHaveBeenCalled();
  });

  it("treats a missing or hidden profile as unavailable", async () => {
    getProfileMock.mockRejectedValue(
      Object.assign(new Error("missing"), { status: 404 }),
    );
    await expect(loadNotificationEncounter("viewer", "peer")).resolves.toEqual({
      status: "unavailable",
    });

    getProfileMock.mockResolvedValue({ ...profile, isVisible: false });
    await expect(loadNotificationEncounter("viewer", "peer")).resolves.toEqual({
      status: "unavailable",
    });
  });

  it("preserves retryable network failures instead of mislabeling them as removed", async () => {
    const networkError = new Error("offline");
    getMetPersonMock.mockRejectedValue(networkError);

    await expect(loadNotificationEncounter("viewer", "peer")).rejects.toBe(
      networkError,
    );
  });

  it("rejects unsafe peer ids before reading Firestore", async () => {
    await expect(
      loadNotificationEncounter("viewer", "users/other"),
    ).resolves.toEqual({ status: "unavailable" });
    expect(getMetPersonMock).not.toHaveBeenCalled();
  });
});

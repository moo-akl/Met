jest.mock("../api/client", () => ({
  api: {
    getProfile: jest.fn(),
    listMyEncounters: jest.fn(),
    listInboundReveals: jest.fn(),
    listOutboundReveals: jest.fn(),
  },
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
const listMyEncountersMock = api.listMyEncounters as jest.Mock;
const listInboundRevealsMock = api.listInboundReveals as jest.Mock;
const listOutboundRevealsMock = api.listOutboundReveals as jest.Mock;
const getMetPersonMock = getMetPerson as jest.Mock;
const getPeerRequestStateMock = getPeerRequestState as jest.Mock;
const savedEncounter = {
  id: "peer",
  realName: "Cached Alex",
  photoUri: "https://example.test/cached.jpg",
  bio: "Saved hello",
  socials: {},
  encounterCount: 3,
  firstSeenAt: 1000,
  lastSeenAt: 1234,
  lastDistanceM: 8,
  lastLocation: "Near the café",
  status: "encounter" as const,
};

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
    listMyEncountersMock.mockResolvedValue([]);
    listInboundRevealsMock.mockResolvedValue([]);
    listOutboundRevealsMock.mockResolvedValue([]);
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

  it("uses the saved encounter when its Firestore mirror is missing", async () => {
    getMetPersonMock.mockResolvedValue(null);

    const result = await loadNotificationEncounter(
      "viewer",
      "peer",
      savedEncounter,
    );

    expect(result).toEqual({
      status: "available",
      encounter: expect.objectContaining({
        id: "peer",
        realName: "Alex",
        photoUri: profile.photoUrl,
        bio: profile.bio,
        encounterCount: 3,
        firstSeenAt: 1000,
        lastSeenAt: 1234,
        status: "encounter",
      }),
    });
  });

  it("recovers a legacy Postgres encounter when its Firestore mirror and cache are missing", async () => {
    getMetPersonMock.mockResolvedValue(null);
    listMyEncountersMock.mockResolvedValue([
      {
        id: 17,
        observerUid: "viewer",
        observedUid: "peer",
        firstSeenAt: "2026-10-01T10:00:00.000Z",
        lastSeenAt: "2026-10-02T11:30:00.000Z",
        encounterCount: 4,
        lastRssi: -62,
        profile,
      },
    ]);

    const result = await loadNotificationEncounter("viewer", "peer");

    expect(listMyEncountersMock).toHaveBeenCalledWith({ uid: "viewer" });
    expect(result).toEqual({
      status: "available",
      encounter: expect.objectContaining({
        id: "peer",
        realName: "Alex",
        encounterCount: 4,
        firstSeenAt: Date.parse("2026-10-01T10:00:00.000Z"),
        lastSeenAt: Date.parse("2026-10-02T11:30:00.000Z"),
        status: "encounter",
      }),
    });
  });

  it("opens an accepted connection when the encounter mirror was cleared", async () => {
    getMetPersonMock.mockResolvedValue(null);
    getProfileMock.mockResolvedValue({ ...profile, isVisible: false });
    listInboundRevealsMock.mockResolvedValue([
      {
        senderUid: "peer",
        recipientUid: "viewer",
        status: "accepted",
      },
    ]);

    const result = await loadNotificationEncounter("viewer", "peer");

    expect(result).toEqual({
      status: "available",
      encounter: expect.objectContaining({
        id: "peer",
        status: "connected",
      }),
    });
  });

  it("finds accepted connections from either reveal direction", async () => {
    getMetPersonMock.mockResolvedValue(null);
    getProfileMock.mockResolvedValue({ ...profile, isVisible: false });
    listOutboundRevealsMock.mockResolvedValue([
      {
        senderUid: "viewer",
        recipientUid: "peer",
        status: "accepted",
      },
    ]);

    const result = await loadNotificationEncounter("viewer", "peer");

    expect(result).toEqual({
      status: "available",
      encounter: expect.objectContaining({ status: "connected" }),
    });
  });

  it("uses current server state instead of a stale cached connection status", async () => {
    getMetPersonMock.mockResolvedValue(null);
    const cachedConnection = { ...savedEncounter, status: "connected" as const };

    const result = await loadNotificationEncounter(
      "viewer",
      "peer",
      cachedConnection,
    );

    expect(result).toEqual({
      status: "available",
      encounter: expect.objectContaining({ status: "encounter" }),
    });
  });

  it("does not use a saved nearby encounter after the profile is hidden", async () => {
    getProfileMock.mockResolvedValue({ ...profile, isVisible: false });

    await expect(
      loadNotificationEncounter("viewer", "peer", savedEncounter),
    ).resolves.toEqual({ status: "unavailable" });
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

  it("keeps a failed legacy encounter-history lookup retryable", async () => {
    getMetPersonMock.mockResolvedValue(null);
    const networkError = new Error("encounter history offline");
    listMyEncountersMock.mockRejectedValue(networkError);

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

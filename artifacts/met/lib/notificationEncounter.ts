import type { Encounter } from "./types";
import { api } from "./api/client";
import { getMetPerson, getPeerRequestState } from "./firestore/encounters";

function isNotFoundError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    (error as { status?: unknown }).status === 404
  );
}

export type NotificationEncounterResult =
  | { status: "available"; encounter: Encounter }
  | { status: "unavailable" };

/**
 * Resolve a nearby notification against current Firestore encounter state
 * and the authenticated profile API before showing its detail screen.
 */
export async function loadNotificationEncounter(
  uid: string,
  peerUid: string,
): Promise<NotificationEncounterResult> {
  if (!uid || !peerUid || peerUid.includes("/")) {
    return { status: "unavailable" };
  }

  const metPerson = await getMetPerson(uid, peerUid);
  if (!metPerson) return { status: "unavailable" };

  const [profile, request] = await Promise.all([
    api.getProfile({ uid }, peerUid).catch((error: unknown) => {
      if (isNotFoundError(error)) return null;
      throw error;
    }),
    getPeerRequestState(uid, peerUid),
  ]);
  if (!profile || !profile.isVisible) return { status: "unavailable" };

  const lastMet = metPerson.lastMet || Date.now();
  const status =
    request?.status === "accepted"
      ? "connected"
      : request?.status === "pending"
        ? request.direction === "outbound"
          ? "request_sent"
          : "request_received"
        : "encounter";

  return {
    status: "available",
    encounter: {
      id: peerUid,
      realName: profile.displayName || "Met user",
      photoUri: profile.photoUrl ?? "",
      bio: profile.bio ?? "",
      socials: profile.socials ?? {},
      interests: profile.interests ?? undefined,
      encounterCount: metPerson.metCount,
      firstSeenAt: lastMet,
      lastSeenAt: lastMet,
      lastDistanceM: 0,
      lastLocation: "",
      status,
      tier: metPerson.tier,
    },
  };
}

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

type RemoteRevealState =
  | "connected"
  | "request_sent"
  | "request_received"
  | null;

async function getRemoteRevealState(
  uid: string,
  peerUid: string,
): Promise<RemoteRevealState | undefined> {
  try {
    const [inbound, outbound] = await Promise.all([
      api.listInboundReveals({ uid }),
      api.listOutboundReveals({ uid }),
    ]);
    const incoming = inbound.find(
      (request) => request.senderUid === peerUid,
    );
    const outgoing = outbound.find(
      (request) => request.recipientUid === peerUid,
    );

    if (incoming?.status === "accepted" || outgoing?.status === "accepted") {
      return "connected";
    }
    if (incoming?.status === "pending") return "request_received";
    if (outgoing?.status === "pending") return "request_sent";
    return null;
  } catch {
    // Firestore and the authenticated API are separate sources. The caller
    // can still use a saved encounter if either service is temporarily down.
    return undefined;
  }
}

/**
 * Resolve a notification against current relationship state and the
 * authenticated profile API. The saved encounter is a recovery path when a
 * Firestore mirror is missing or temporarily unavailable.
 */
export async function loadNotificationEncounter(
  uid: string,
  peerUid: string,
  savedEncounter?: Encounter,
): Promise<NotificationEncounterResult> {
  if (!uid || !peerUid || peerUid.includes("/")) {
    return { status: "unavailable" };
  }

  const cached =
    savedEncounter?.id === peerUid ? savedEncounter : undefined;
  let metPerson: Awaited<ReturnType<typeof getMetPerson>> = null;
  let request: Awaited<ReturnType<typeof getPeerRequestState>> = null;
  let metPersonError: unknown;

  [metPerson, request] = await Promise.all([
    getMetPerson(uid, peerUid).catch((error: unknown) => {
      metPersonError = error;
      return null;
    }),
    getPeerRequestState(uid, peerUid).catch(() => null),
  ]);

  // The legacy proximity pipeline records encounters in Postgres, while the
  // newer pipeline stores them in Firestore. A notification can originate
  // from either pipeline, so query the REST encounter history when the
  // Firestore mirror and the local cache are both missing.
  let serverEncounter:
    | Awaited<ReturnType<typeof api.listMyEncounters>>[number]
    | undefined;
  let serverEncounterError: unknown;
  if (!metPerson && !cached) {
    try {
      serverEncounter = (await api.listMyEncounters({ uid })).find(
        (encounter) => encounter.observedUid === peerUid,
      );
    } catch (error) {
      serverEncounterError = error;
    }
  }

  const remoteRevealState =
    request?.status === "accepted"
      ? "connected"
      : await getRemoteRevealState(uid, peerUid);
  const isConnected =
    remoteRevealState === "connected" ||
    (remoteRevealState === undefined && cached?.status === "connected");

  if (!metPerson && !cached && !serverEncounter && !remoteRevealState) {
    if (metPersonError) throw metPersonError;
    if (serverEncounterError) throw serverEncounterError;
    return { status: "unavailable" };
  }

  let profile: Awaited<ReturnType<typeof api.getProfile>> | null;
  try {
    profile = await api.getProfile({ uid }, peerUid);
  } catch (error: unknown) {
    if (isNotFoundError(error)) return { status: "unavailable" };
    if (cached) return { status: "available", encounter: cached };
    throw error;
  }

  // Hidden profiles remain available only when the server confirms an
  // existing relationship. A nearby encounter alone never bypasses privacy.
  if (!profile.isVisible && !isConnected) {
    return { status: "unavailable" };
  }

  // New-encounter notifications should resolve to a saved encounter. A
  // connection is also a valid destination even if its proximity mirror has
  // already been cleared (for example, after the user hides their profile).
  if (!metPerson && !cached && !serverEncounter && !isConnected) {
    return { status: "unavailable" };
  }

  const serverLastMet = serverEncounter
    ? Date.parse(serverEncounter.lastSeenAt)
    : undefined;
  const lastMet =
    metPerson?.lastMet ??
    cached?.lastSeenAt ??
    (Number.isFinite(serverLastMet) ? serverLastMet : undefined) ??
    Date.now();
  const status =
    isConnected
      ? "connected"
      : remoteRevealState ??
        (remoteRevealState === undefined && request?.status === "pending"
          ? request.direction === "outbound"
            ? "request_sent"
            : "request_received"
          : undefined) ??
        (remoteRevealState === undefined ? cached?.status : undefined) ??
        "encounter";

  return {
    status: "available",
    encounter: {
      id: peerUid,
      realName: profile.displayName || cached?.realName || "Met user",
      photoUri: profile.photoUrl ?? cached?.photoUri ?? "",
      bio: profile.bio ?? cached?.bio ?? "",
      socials: profile.socials ?? cached?.socials ?? {},
      interests: profile.interests ?? cached?.interests,
      encounterCount:
        metPerson?.metCount ??
        cached?.encounterCount ??
        serverEncounter?.encounterCount ??
        1,
      firstSeenAt:
        cached?.firstSeenAt ??
        (serverEncounter
          ? Date.parse(serverEncounter.firstSeenAt)
          : undefined) ??
        lastMet,
      lastSeenAt: lastMet,
      lastDistanceM: cached?.lastDistanceM ?? 0,
      lastLocation: cached?.lastLocation ?? "",
      status,
      tier: metPerson?.tier ?? cached?.tier,
      note: cached?.note,
      tags: cached?.tags,
      openingMessage: cached?.openingMessage,
      revealMessage: cached?.revealMessage,
      blocked: cached?.blocked,
    },
  };
}

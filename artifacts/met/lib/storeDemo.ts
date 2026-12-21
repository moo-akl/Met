import { Platform } from "react-native";

import type { ChatMeta, ChatMessage } from "@/lib/firestore/chat";
import { buildStoreDemoProfile, STORE_DEMO_IDS } from "@/lib/seed";

let storeDemoActiveForPage = false;
let storeDemoAuthenticatedForPage = false;
let storeDemoRoleForPage: StoreDemoRole = "host";
let storeDemoPlanCoverEnabled = false;

export type StoreDemoRole = "host" | "guest";

/** Paths are relative to the Expo artifact preview base (`/expo`). */
export const STORE_DEMO_CAPTURE_PATHS = {
  recent: "/recent?demo=1&storeShot=5",
  encounterDetail: `/encounter/${STORE_DEMO_IDS.detail}?demo=1&storeShot=6`,
  revealRequest: "/recent?demo=1&storeShot=7",
  revealedConnection: `/connection/${STORE_DEMO_IDS.connection}?demo=1&storeShot=8`,
  chat: `/chat/${STORE_DEMO_IDS.chat}?demo=1&storeShot=9`,
  profile: "/profile?demo=1&storeShot=10",
  events: "/events?demo=1&storeShot=11&view=events",
  plans: "/plans?demo=1&storeShot=12",
  hangouts: "/events?demo=1&storeShot=13&view=hangouts",
} as const;

/** True only for the Expo web screenshot sandbox; native and production stay live. */
export function isStoreDemoEnabled(): boolean {
  if (!__DEV__ || Platform.OS !== "web" || typeof window === "undefined") {
    return false;
  }
  const params = new URLSearchParams(window.location.search);
  if (params.get("demo") === "1") {
    storeDemoActiveForPage = true;
  }
  if (params.get("demoPlanCover") === "1") {
    storeDemoPlanCoverEnabled = true;
  }
  return storeDemoActiveForPage;
}

/** A fake signed-in identity for isolated web captures; it never enables a real session. */
export function isStoreDemoAuthenticated(): boolean {
  if (!isStoreDemoEnabled() || typeof window === "undefined") return false;
  if (hasStoreDemoAuthFlag(window.location.search)) {
    storeDemoAuthenticatedForPage = true;
  }
  return storeDemoAuthenticatedForPage;
}

export function getStoreDemoRoleFromSearch(search: string): StoreDemoRole {
  return new URLSearchParams(search).get("demoRole") === "guest" ? "guest" : "host";
}

/** The guest role lets isolated captures show invitation acceptance as a second user. */
export function getStoreDemoRole(): StoreDemoRole {
  if (isStoreDemoEnabled() && typeof window !== "undefined") {
    const search = new URLSearchParams(window.location.search);
    if (search.has("demoRole")) {
      storeDemoRoleForPage = getStoreDemoRoleFromSearch(window.location.search);
    }
  }
  return storeDemoRoleForPage;
}

export function getStoreDemoAuthedUid(): string | null {
  if (!isStoreDemoAuthenticated()) return null;
  return getStoreDemoRole() === "guest"
    ? STORE_DEMO_IDS.connection
    : STORE_DEMO_IDS.viewer;
}

export function isStoreDemoPlanCoverEnabled(): boolean {
  return isStoreDemoEnabled() && storeDemoPlanCoverEnabled;
}

export function buildStoreDemoCurrentProfile() {
  const profile = buildStoreDemoProfile();
  return getStoreDemoRole() === "guest"
    ? {
        ...profile,
        id: STORE_DEMO_IDS.connection,
        name: "Jamie Rivera",
        bio: "Coffee plans, neighborhood walks, and good conversation.",
        photoUri: "https://i.pravatar.cc/600?u=met-store-demo-jamie",
      }
    : profile;
}

/** Pure flag parser kept separate so the capture-only auth gate can be tested. */
export function hasStoreDemoAuthFlag(search: string): boolean {
  const params = new URLSearchParams(search);
  return params.get("demo") === "1" && params.get("demoAuth") === "1";
}

/** A deterministic screenshot scene selector carried by direct route URLs. */
export function isStoreDemoShot(shot: number): boolean {
  return (
    isStoreDemoEnabled() &&
    new URLSearchParams(window.location.search).get("storeShot") === String(shot)
  );
}

export function buildStoreDemoChat(
  peerUid: string,
  myUid: string,
): { messages: ChatMessage[]; meta: ChatMeta } {
  const now = Date.now();
  const transcript = [
    { from: peerUid, text: "Hey Alex, nice meeting you at The Sunroom." },
    { from: myUid, text: "You too! I’m glad Met helped us find each other again." },
    { from: peerUid, text: "I go there most weekends. Have you tried their new coffee flight?" },
    { from: myUid, text: "Not yet, but it’s on my list. The place has such a good feel." },
    { from: peerUid, text: "You’d love it. We should compare notes next time." },
    { from: myUid, text: "That sounds great. See you around!" },
  ];
  const messages = transcript.map((message, index) => ({
    id: `store-demo-message-${index + 1}`,
    from: message.from,
    text: message.text,
    sentAt: now - (transcript.length - index) * 4 * 60_000,
  }));
  const last = messages[messages.length - 1];

  return {
    messages,
    meta: {
      lastMessage: {
        text: last.text,
        from: last.from,
        sentAt: last.sentAt,
      },
      lastReadAt: { [myUid]: now },
      nextSenderUid: null,
    },
  };
}
import { adminDb } from "./firebaseAdmin";
import { logger } from "./logger";

export async function ensureDatingMatchMirror(
  uidA: string,
  uidB: string,
  matchedAt: Date,
): Promise<void> {
  const firestore = adminDb();
  const peerRef = (ownerUid: string, peerUid: string) =>
    firestore.collection("users").doc(ownerUid).collection("dating_matches").doc(peerUid);
  const matchMirror = {
    peerUid: uidB,
    matchedAt: matchedAt.toISOString(),
    relationshipType: "dating",
  };
  const batch = firestore.batch();
  batch.set(peerRef(uidA, uidB), matchMirror, { merge: true });
  batch.set(
    peerRef(uidB, uidA),
    { ...matchMirror, peerUid: uidA },
    { merge: true },
  );

  const chatId = [uidA, uidB].sort().join("_");
  const chatRef = firestore.collection("chats").doc(chatId);
  const chat = await chatRef.get();
  if (!chat.exists) {
    batch.set(chatRef, {
      participants: [uidA, uidB].sort(),
      relationshipType: "dating",
      lastMessage: null,
      lastReadAt: {},
      nextSenderUid: null,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    logger.warn(
      { error, uidA, uidB },
      "Dating match mirror could not be synchronized",
    );
    throw error;
  }
}

export async function removeDatingMatchMirror(
  uidA: string,
  uidB: string,
): Promise<void> {
  const firestore = adminDb();
  const batch = firestore.batch();
  batch.delete(
    firestore.collection("users").doc(uidA).collection("dating_matches").doc(uidB),
  );
  batch.delete(
    firestore.collection("users").doc(uidB).collection("dating_matches").doc(uidA),
  );
  await batch.commit();
}

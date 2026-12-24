type DatingMatchIdentity = { uid: string };
type EncounterIdentity = { id: string; status: string };

/**
 * Keep Dating matches and real-world encounter connections as separate
 * relationships. The same person may appear in both lists because each has a
 * different chat and history.
 */
export function splitConnectionSections<
  TMatch extends DatingMatchIdentity,
  TEncounter extends EncounterIdentity,
>(
  datingMatches: readonly TMatch[],
  encounters: readonly TEncounter[],
): { datingMatches: TMatch[]; connections: TEncounter[] } {
  return {
    datingMatches: [...datingMatches],
    connections: encounters.filter((encounter) => encounter.status === "connected"),
  };
}

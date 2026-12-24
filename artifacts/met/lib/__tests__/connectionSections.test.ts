import { splitConnectionSections } from "../connectionSections";

describe("splitConnectionSections", () => {
  it("keeps an active Dating match when the same person is an encounter connection", () => {
    const match = { uid: "same-person", name: "Alex" };
    const encounterConnection = {
      id: "same-person",
      status: "connected",
      realName: "Alex",
    };

    const sections = splitConnectionSections(
      [match],
      [encounterConnection, { id: "other-person", status: "encounter" }],
    );

    expect(sections.datingMatches).toEqual([match]);
    expect(sections.connections).toEqual([encounterConnection]);
  });

  it("returns empty sections when no matches or connections exist", () => {
    expect(splitConnectionSections([], [])).toEqual({
      datingMatches: [],
      connections: [],
    });
  });
});

import { buildEventInviteShareContent } from "../eventInviteShare";

describe("buildEventInviteShareContent", () => {
  it("keeps the personal message and one invitation link in a single share item", () => {
    const content = buildEventInviteShareContent(
      "Juan invited you to drink coffee. Join on Met.",
      "https://met-app.org/i/short-token",
      "Coffee with Juan",
    );

    expect(content).toEqual({
      message:
        "Juan invited you to drink coffee. Join on Met.\nhttps://met-app.org/i/short-token",
      title: "Coffee with Juan",
    });
    expect(content.message.match(/https:\/\/met-app\.org\/i\/short-token/g)).toHaveLength(1);
    expect(content).not.toHaveProperty("url");
  });

  it("normalizes whitespace and rejects a missing invitation link", () => {
    expect(
      buildEventInviteShareContent("  Juan invited you.  ", "  https://met-app.org/i/x  ", "  Coffee  "),
    ).toEqual({
      message: "Juan invited you.\nhttps://met-app.org/i/x",
      title: "Coffee",
    });
    expect(() => buildEventInviteShareContent("Juan invited you.", " ", "Coffee"))
      .toThrow("An invitation link is required to share this activity.");
  });
});

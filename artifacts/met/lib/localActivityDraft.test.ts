import { makeLocalActivityDraft } from "./localActivityDraft";

describe("makeLocalActivityDraft", () => {
  it("fills the matching time and place search while keeping the full idea", () => {
    const baseStart = new Date(2031, 5, 10, 19, 0);
    const draft = makeLocalActivityDraft(
      "Let's have dinner at Riverside Café tomorrow at 9 pm.",
      baseStart,
      new Date(2031, 5, 10, 12, 0),
    );

    expect(draft).toEqual({
      title: "dinner",
      description: "Let's have dinner at Riverside Café tomorrow at 9 pm.",
      startsAt: new Date(2031, 5, 11, 21, 0),
      dateCue: "tomorrow at 9 PM",
      placeCue: "Riverside Café",
    });
  });

  it("updates only the time when no date is mentioned", () => {
    const baseStart = new Date(2031, 5, 10, 19, 0);
    const draft = makeLocalActivityDraft(
      "Coffee at Riverside Café at 9:30 pm",
      baseStart,
      new Date(2031, 5, 9, 12, 0),
    );
    expect(draft.startsAt).toEqual(new Date(2031, 5, 10, 21, 30));
    expect(draft.placeCue).toBe("Riverside Café");
    expect(draft.title).toBe("Coffee");
  });

  it("returns an empty draft for whitespace-only input", () => {
    expect(makeLocalActivityDraft(" \n  ")).toEqual({
      title: "",
      description: "",
    });
  });

  it("preserves non-English words instead of rewriting them", () => {
    const idea = "在河边喝咖啡然后散步";
    expect(makeLocalActivityDraft(idea)).toEqual({
      title: idea,
      description: idea,
    });
  });

  it("limits the suggested title but keeps the full user idea", () => {
    const idea = `${"a very thoughtful gathering ".repeat(12)}tomorrow`;
    const draft = makeLocalActivityDraft(idea);

    expect(draft.title.length).toBeLessThanOrEqual(120);
    expect(draft.description).toBe(idea);
  });
});

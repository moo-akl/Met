import { makeLocalActivityDraft } from "./localActivityDraft";

describe("makeLocalActivityDraft", () => {
  it("keeps the full idea in the description and leaves date and place for confirmation", () => {
    const draft = makeLocalActivityDraft(
      "Let's have dinner at Riverside Café tomorrow.",
    );

    expect(draft).toEqual({
      title: "dinner",
      description: "Let's have dinner at Riverside Café tomorrow.",
      dateCue: "tomorrow",
      placeCue: "Riverside Café",
    });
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

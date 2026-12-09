import { shouldShowInboxConversation } from "./inboxVisibility";

describe("shouldShowInboxConversation", () => {
  it("shows messages newer than a cleared history", () => {
    expect(shouldShowInboxConversation(250, 200)).toBe(true);
  });

  it("hides the old last message after the conversation is cleared", () => {
    expect(shouldShowInboxConversation(200, 200)).toBe(false);
    expect(shouldShowInboxConversation(150, 200)).toBe(false);
  });

  it("hides immediately using an optimistic clear timestamp", () => {
    expect(shouldShowInboxConversation(150, 0, 200)).toBe(false);
    expect(shouldShowInboxConversation(250, 0, 200)).toBe(true);
  });
});

import { getNotificationPresentation } from "../notificationPresentation";

const colors = {
  primary: "green",
  destructive: "red",
  secondaryForeground: "sand",
  text: "dark",
  accent: "teal",
  mutedForeground: "muted",
};

describe("getNotificationPresentation", () => {
  it.each([
    [{ type: "dating_like" }, { icon: "heart", color: "red" }],
    [{ type: "dating_match" }, { icon: "heart", color: "green" }],
    [{ type: "dating_nearby" }, { icon: "map-pin", color: "sand" }],
    [
      { type: "chat_message", chatType: "dating" },
      { icon: "message-circle", color: "teal" },
    ],
    [
      { type: "dating_photo_verification_decision" },
      { icon: "camera", color: "green" },
    ],
    [
      { type: "dating_government_id_verification_decision" },
      { icon: "shield", color: "dark" },
    ],
  ] as const)("uses a distinct Dating notification treatment for %s", (data, expected) => {
    expect(getNotificationPresentation(data, colors)).toEqual(expected);
  });
});

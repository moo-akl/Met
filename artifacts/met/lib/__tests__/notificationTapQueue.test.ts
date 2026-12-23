import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  loadPendingNotificationTaps,
  removePendingNotificationTap,
  savePendingNotificationTap,
} from "../notificationTapQueue";

describe("pending notification tap queue", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it("keeps a tap available after a simulated app restart until it is routed", async () => {
    const tap = {
      id: "cold-start-1",
      data: { type: "dating_match", chatPeerUid: "peer-1" },
    };
    await savePendingNotificationTap(tap);

    // A new load represents a later app start after authentication finishes.
    await expect(loadPendingNotificationTaps()).resolves.toEqual([tap]);
    await removePendingNotificationTap(tap.id);
    await expect(loadPendingNotificationTaps()).resolves.toEqual([]);
  });

  it("does not queue the same tap twice when cold and warm listeners race", async () => {
    const tap = {
      id: "same-notification",
      data: { type: "dating_like" },
    };
    await Promise.all([
      savePendingNotificationTap(tap),
      savePendingNotificationTap(tap),
    ]);

    await expect(loadPendingNotificationTaps()).resolves.toEqual([tap]);
  });

  it("keeps other queued taps when one destination has been handled", async () => {
    const first = { id: "tap-1", data: { type: "dating_like" } };
    const second = {
      id: "tap-2",
      data: { type: "dating_match", chatPeerUid: "peer-2" },
    };
    await savePendingNotificationTap(first);
    await savePendingNotificationTap(second);

    await removePendingNotificationTap(first.id);

    await expect(loadPendingNotificationTaps()).resolves.toEqual([second]);
  });
});

jest.mock("../firestore/client", () => ({
  getFirestoreModule: jest.fn(),
  getFirestoreSdk: jest.fn(),
}));

import {
  getFirestoreModule,
  getFirestoreSdk,
} from "../firestore/client";
import { subscribeToDatingMatchMirrors } from "../firestore/dating";

describe("subscribeToDatingMatchMirrors", () => {
  it("reports the current peers first and reports later removals", async () => {
    let onSnapshot: ((snapshot: { docs: { id: string }[] }) => void) | undefined;
    const unsubscribe = jest.fn();
    const sdk = {
      collection: jest.fn().mockReturnValue({ type: "collection" }),
      doc: jest.fn().mockReturnValue({ type: "document" }),
      onSnapshot: jest.fn((_reference, listener) => {
        onSnapshot = listener as (snapshot: { docs: { id: string }[] }) => void;
        return unsubscribe;
      }),
    } as unknown as Awaited<ReturnType<typeof getFirestoreSdk>>;
    jest.mocked(getFirestoreModule).mockResolvedValue({} as never);
    jest.mocked(getFirestoreSdk).mockResolvedValue(sdk);

    const listener = jest.fn();
    const stop = await subscribeToDatingMatchMirrors("current-user", listener);
    onSnapshot?.({ docs: [{ id: "peer-a" }, { id: "peer-b" }] });
    onSnapshot?.({ docs: [{ id: "peer-b" }] });

    expect(listener).toHaveBeenNthCalledWith(1, ["peer-a", "peer-b"], true);
    expect(listener).toHaveBeenNthCalledWith(2, ["peer-b"], false);
    stop();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});

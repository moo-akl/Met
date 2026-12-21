import React from "react";
import { fireEvent, render } from "@testing-library/react-native";

import { DatingQueryError } from "../DatingQueryError";

describe("DatingQueryError", () => {
  it("shows the error and retries when pressed", async () => {
    const onRetry = jest.fn();
    const screen = await render(
      <DatingQueryError
        message="Matches could not load."
        retryLabel="Retry"
        onRetry={onRetry}
        testID="dating-matches"
      />,
    );

    expect(screen.getByText("Matches could not load.")).toBeTruthy();
    fireEvent.press(screen.getByTestId("dating-matches-retry"));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

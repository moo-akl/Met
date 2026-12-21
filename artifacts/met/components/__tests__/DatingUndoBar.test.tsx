import React from "react";
import { fireEvent, render } from "@testing-library/react-native";

import { DatingUndoBar } from "../DatingUndoBar";

describe("DatingUndoBar", () => {
  it("shows the latest pass and sends the undo action", async () => {
    const onUndo = jest.fn();
    const screen = await render(
      <DatingUndoBar
        message="Passed on Alex"
        buttonLabel="Undo pass"
        colors={{
          card: "#fff",
          border: "#ddd",
          foreground: "#111",
          primary: "#247b3f",
        }}
        onUndo={onUndo}
      />,
    );

    expect(screen.getByText("Passed on Alex")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("dating-undo-pass"));
    expect(onUndo).toHaveBeenCalledTimes(1);
  });

  it("disables undo while the server is applying it", async () => {
    const onUndo = jest.fn();
    const screen = await render(
      <DatingUndoBar
        message="Passed on Alex"
        buttonLabel="Undo pass"
        colors={{
          card: "#fff",
          border: "#ddd",
          foreground: "#111",
          primary: "#247b3f",
        }}
        disabled
        onUndo={onUndo}
      />,
    );

    await fireEvent.press(screen.getByTestId("dating-undo-pass"));
    expect(onUndo).not.toHaveBeenCalled();
  });
});

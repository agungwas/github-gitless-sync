import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import DiffView from "./diff-view";

describe("Unified DiffView", () => {
  it("keeps the file actions on one row, styled by the stylesheet only", () => {
    render(
      <DiffView
        filePath="test.md"
        initialRemoteText="remote"
        initialLocalText="local"
        contextLines={3}
        onConflictResolved={() => {}}
      />
    );

    // The row holds the Reset button, so its parent is the actions container
    const resetButton = screen.getByRole("button", { name: "Reset conflicts" });
    const container = resetButton.parentElement;

    expect(container?.className).toBe("gitless-file-actions");
    // An inline flex-wrap would override the one-row rule
    expect(container?.style.flexWrap).toBe("");
  });
});

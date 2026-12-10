import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import DiffView from "./diff-view";

describe("Unified DiffView", () => {
  it("should have flexWrap: 'wrap' on the footer buttons container to prevent mobile overflow", () => {
    render(
      <DiffView
        filePath="test.md"
        initialRemoteText="remote"
        initialLocalText="local"
        contextLines={3}
        onConflictResolved={() => {}}
      />
    );

    // The footer holds the Reset button, so its parent is the footer container
    const resetButton = screen.getByRole("button", { name: "Reset conflicts" });
    const container = resetButton.parentElement;

    expect(container).toBeDefined();
    expect(container?.style.flexWrap).toBe("wrap");
  });
});

import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import DiffView from "./diff-view";

// Unified document: a (shared), b (remote only), X (local only), c (shared)
const renderPair = () =>
  render(
    <DiffView
      filePath="test.md"
      initialRemoteText={"a\nb\nc"}
      initialLocalText={"a\nX\nc"}
      contextLines={3}
      onConflictResolved={() => {}}
    />,
  );

// The number shown on each row of one side, "" for rows without a number
const numbers = (container: HTMLElement, side: "remote" | "local") =>
  Array.from(
    container.querySelectorAll(`.gitless-gutter-${side} .cm-gutterElement`),
    (element) => element.textContent,
  );

describe("Line number gutters", () => {
  it("shows remote and local numbers, one side only for lines that exist on one side", () => {
    const { container } = renderPair();
    expect(numbers(container, "remote")).toEqual(["1", "2", "", "3"]);
    expect(numbers(container, "local")).toEqual(["1", "", "2", "3"]);
  });

  it("renumbers after Accept above", async () => {
    const { container } = renderPair();
    fireEvent.click(await screen.findByText("Accept remote (above)"));
    expect(numbers(container, "remote")).toEqual(["1", "2", "3"]);
    expect(numbers(container, "local")).toEqual(["1", "2", "3"]);
  });

  it("renumbers after Discard both", async () => {
    const { container } = renderPair();
    fireEvent.click(await screen.findByText("Discard both"));
    expect(numbers(container, "remote")).toEqual(["1", "2"]);
    expect(numbers(container, "local")).toEqual(["1", "2"]);
  });
});

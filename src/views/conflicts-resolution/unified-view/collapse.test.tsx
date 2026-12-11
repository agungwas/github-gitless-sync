import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { EditorState } from "@codemirror/state";
import DiffView from "./diff-view";
import {
  createCollapseStateField,
  RevealCollapsedEffect,
} from "../collapse-state-field";

const lines = Array.from({ length: 100 }, (_, i) => `line ${i + 1}`);
const remote = lines.join("\n");
const local = lines.map((l, i) => (i === 49 ? "changed" : l)).join("\n");

const renderView = (
  remoteText: string,
  localText: string,
  contextLines = 3,
  onResolved: (content: string) => void = () => {},
) =>
  render(
    <DiffView
      filePath="test.md"
      initialRemoteText={remoteText}
      initialLocalText={localText}
      contextLines={contextLines}
      onConflictResolved={onResolved}
    />,
  );

const button = (name: string) => screen.getByRole("button", { name });

describe("Unified DiffView collapsed context", () => {
  it("hides long unchanged runs and reveals them on click", () => {
    const { container } = renderView(remote, local);
    expect(screen.getByText("46 hidden lines")).toBeTruthy();
    expect(screen.getByText("47 hidden lines")).toBeTruthy();
    expect(container.textContent).not.toContain("line 10");
    // Only the side facing the change can be revealed 20 lines at a time.
    expect(screen.getAllByRole("button", { name: "Show 20 above" })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Show 20 below" })).toHaveLength(1);

    fireEvent.click(button("Show 20 below"));
    expect(screen.getByText("26 hidden lines")).toBeTruthy();
    fireEvent.click(button("Show 20 above"));
    expect(screen.getByText("27 hidden lines")).toBeTruthy();
    for (const showAll of screen.getAllByRole("button", { name: "Show all" })) {
      fireEvent.click(showAll);
    }
    expect(screen.queryByText(/hidden lines/)).toBeNull();
  });

  it("shows the reveal links as short arrows with the action as name", () => {
    renderView(remote, local);
    expect(button("Show 20 below").textContent).toBe("↑ 20");
    expect(button("Show 20 above").textContent).toBe("↓ 20");
    for (const showAll of screen.getAllByRole("button", { name: "Show all" })) {
      expect(showAll.textContent).toBe("All");
    }
  });

  it("resolves to the full text while collapsed", async () => {
    const onResolved = vi.fn();
    renderView(remote, local, 3, onResolved);
    fireEvent.click(await screen.findByText("Accept local"));
    expect(screen.getByText("46 hidden lines")).toBeTruthy();
    fireEvent.click(button("Resolve conflict"));
    expect(onResolved).toHaveBeenCalledWith(local);
  });

  it("collapses again on reset", async () => {
    renderView(remote, local);
    // Reset is enabled only once the file has changed
    fireEvent.click(await screen.findByText("Accept local"));
    fireEvent.click(screen.getAllByRole("button", { name: "Show all" })[0]);
    expect(screen.queryByText("46 hidden lines")).toBeNull();
    fireEvent.click(button("Reset conflicts"));
    expect(screen.getByText("46 hidden lines")).toBeTruthy();
  });

  it("does not collapse short files, large context or identical files", () => {
    for (const [a, b, context] of [
      ["a\nb\nc", "a\nx\nc", 3],
      [remote, local, 100],
      [remote, remote, 3],
    ] as const) {
      const { unmount } = renderView(a, b, context);
      expect(screen.queryByText(/hidden line/)).toBeNull();
      unmount();
    }
  });

  it("never changes the document and reveals a run that gets edited", () => {
    const field = createCollapseStateField([{ start: 1, end: 11 }]);
    let state = EditorState.create({ doc: remote, extensions: [field] });
    state = state.update({
      effects: RevealCollapsedEffect.of({ id: 0, direction: "bottom" }),
    }).state;
    expect(state.doc.toString()).toBe(remote);
    expect(state.field(field)).toEqual([]);

    state = EditorState.create({ doc: remote, extensions: [field] });
    state = state.update({ changes: { from: 0, insert: "x" } }).state;
    expect(state.field(field)).toEqual([]);
  });
});

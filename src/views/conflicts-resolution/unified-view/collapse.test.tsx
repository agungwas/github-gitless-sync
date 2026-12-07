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
      initialRemoteText={remoteText}
      initialLocalText={localText}
      contextLines={contextLines}
      onConflictResolved={onResolved}
    />,
  );

describe("Unified DiffView collapsed context", () => {
  it("hides long unchanged runs and reveals them on click", () => {
    const { container } = renderView(remote, local);
    expect(screen.getByText("46 hidden lines")).toBeTruthy();
    expect(screen.getByText("47 hidden lines")).toBeTruthy();
    expect(container.textContent).not.toContain("line 10");
    // Only the side facing the change can be revealed 20 lines at a time.
    expect(screen.getAllByText("Show 20 above")).toHaveLength(1);
    expect(screen.getAllByText("Show 20 below")).toHaveLength(1);

    fireEvent.click(screen.getByText("Show 20 below"));
    expect(screen.getByText("26 hidden lines")).toBeTruthy();
    fireEvent.click(screen.getByText("Show 20 above"));
    expect(screen.getByText("27 hidden lines")).toBeTruthy();
    for (const button of screen.getAllByText("Show all")) {
      fireEvent.click(button);
    }
    expect(screen.queryByText(/hidden lines/)).toBeNull();
  });

  it("resolves to the full text while collapsed", async () => {
    const onResolved = vi.fn();
    renderView(remote, local, 3, onResolved);
    fireEvent.click(await screen.findByText("Accept below (Local)"));
    expect(screen.getByText("46 hidden lines")).toBeTruthy();
    fireEvent.click(screen.getByText("Resolve conflict"));
    expect(onResolved).toHaveBeenCalledWith(local);
  });

  it("collapses again on reset", () => {
    renderView(remote, local);
    fireEvent.click(screen.getAllByText("Show all")[0]);
    expect(screen.queryByText("46 hidden lines")).toBeNull();
    fireEvent.click(screen.getByText("Reset conflicts"));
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

import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, it, expect, vi, beforeAll } from "vitest";
import { EditorView } from "@codemirror/view";
import DiffView from "./diff-view";

const lines = Array.from({ length: 100 }, (_, i) => `line ${i + 1}`);
const remote = lines.join("\n");
const local = lines.map((l, i) => (i === 49 ? "changed" : l)).join("\n");

const Harness = ({ onRemote }: { onRemote: (content: string) => void }) => {
  const [remoteText, setRemoteText] = React.useState(remote);
  const [localText, setLocalText] = React.useState(local);
  return (
    <DiffView
      remoteText={remoteText}
      localText={localText}
      contextLines={3}
      onRemoteTextChange={(content) => {
        onRemote(content);
        setRemoteText(content);
      }}
      onLocalTextChange={setLocalText}
      onConflictResolved={() => {}}
    />
  );
};

const docs = (container: HTMLElement) =>
  Array.from(container.querySelectorAll<HTMLElement>(".cm-editor"), (dom) =>
    EditorView.findFromDOM(dom)!.state.doc.toString(),
  );

describe("Split DiffView collapsed context", () => {
  beforeAll(() => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
  });

  it("collapses both panes without changing their text", () => {
    const onRemote = vi.fn();
    const { container } = render(<Harness onRemote={onRemote} />);
    expect(screen.getAllByText("46 hidden lines")).toHaveLength(2);
    expect(screen.getAllByText("47 hidden lines")).toHaveLength(2);
    expect(docs(container)).toEqual([remote, local]);
    expect(onRemote).not.toHaveBeenCalled();
  });

  it("applies a reveal from either pane to both", () => {
    render(<Harness onRemote={() => {}} />);
    fireEvent.click(screen.getAllByRole("button", { name: "Show 20 below" })[0]);
    expect(screen.getAllByText("26 hidden lines")).toHaveLength(2);
    fireEvent.click(screen.getAllByRole("button", { name: "Show 20 above" })[1]);
    expect(screen.getAllByText("27 hidden lines")).toHaveLength(2);
    // First run, right pane
    fireEvent.click(screen.getAllByRole("button", { name: "Show all" })[2]);
    expect(screen.queryByText("26 hidden lines")).toBeNull();
    expect(screen.getAllByText("27 hidden lines")).toHaveLength(2);
  });

  it("rebuilds the collapsed runs after accept and reset", () => {
    const { container } = render(<Harness onRemote={() => {}} />);
    fireEvent.click(screen.getAllByRole("button", { name: "Show all" })[0]);
    fireEvent.click(
      container.querySelector('[aria-label="Overwrite left lines"]')!,
    );
    // No differences left, so nothing is collapsed
    expect(docs(container)).toEqual([local, local]);
    expect(screen.queryByText(/hidden line/)).toBeNull();

    fireEvent.click(screen.getByText("Reset conflicts"));
    expect(docs(container)).toEqual([remote, local]);
    expect(screen.getAllByText("46 hidden lines")).toHaveLength(2);
  });
});

import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { EditorView } from "@codemirror/view";
import DiffView from "./diff-view";

// Text of the editor lines. Block widgets are not .cm-line, so they are skipped.
const docText = (container: HTMLElement) =>
  Array.from(container.querySelectorAll(".cm-line"), (line) => line.textContent).join("\n");

const renderFile = (remote: string, local: string) => {
  const onResolved = vi.fn();
  const { container, unmount } = render(
    <DiffView
      filePath="test.md"
      initialRemoteText={remote}
      initialLocalText={local}
      contextLines={3}
      onConflictResolved={onResolved}
    />,
  );
  return { container, onResolved, unmount };
};

// Buttons of one block: its bar, its top header and its bottom header carry data-block
const blockButtons = (container: HTMLElement, id: number) =>
  Array.from(container.querySelectorAll<HTMLButtonElement>(`[data-block="${id}"] button`));

const press = (container: HTMLElement, id: number, label: string) => {
  const button = blockButtons(container, id).find((b) => b.textContent === label);
  if (!button) {
    throw new Error(`no "${label}" button in block ${id}`);
  }
  fireEvent.click(button);
};

const typeAt = (container: HTMLElement, position: number, text: string) => {
  const view = EditorView.findFromDOM(container.querySelector(".cm-content") as HTMLElement)!;
  view.dispatch({ changes: { from: position, insert: text } });
};

// Three blocks: pair 1 (R1/L1) on lines 1-2, pair 2 (R2/L2) on lines 4-5,
// pair 3 (R3/L3) on lines 7-8. Shared lines: "k" (3) and the blank line (6).
const REMOTE3 = "R1\nk\nR2\n\nR3";
const LOCAL3 = "L1\nk\nL2\n\nL3";
const ORIG3 = "R1\nL1\nk\nR2\nL2\n\nR3\nL3";

// Runs steps in order, checks the document after each, and returns the view
const run = (
  remote: string,
  local: string,
  steps: [number, string, string][],
) => {
  const { container, onResolved } = renderFile(remote, local);
  return { container, onResolved, steps };
};

describe("Reset conflict restores the block's original lines", () => {
  it("starts with the three blocks in the unified document", () => {
    const { container } = renderFile(REMOTE3, LOCAL3);
    expect(docText(container)).toBe(ORIG3);
    expect(screen.getByText("3 conflicts")).toBeDefined();
  });

  it("Accept remote (above), then Reset conflict", () => {
    const { container } = renderFile(REMOTE3, LOCAL3);
    press(container, 1, "Accept remote (above)");
    expect(docText(container)).toBe("R1\nk\nR2\nL2\n\nR3\nL3");
    press(container, 1, "Reset conflict");
    expect(docText(container)).toBe(ORIG3);
  });

  it("Accept local (below), then Reset conflict", () => {
    const { container } = renderFile(REMOTE3, LOCAL3);
    press(container, 1, "Accept local (below)");
    expect(docText(container)).toBe("L1\nk\nR2\nL2\n\nR3\nL3");
    press(container, 1, "Reset conflict");
    expect(docText(container)).toBe(ORIG3);
  });

  it("Accept both, then Reset conflict", () => {
    const { container } = renderFile(REMOTE3, LOCAL3);
    press(container, 1, "Accept both");
    expect(docText(container)).toBe(ORIG3);
    expect(screen.getByText("2 conflicts")).toBeDefined();
    press(container, 1, "Reset conflict");
    expect(docText(container)).toBe(ORIG3);
    expect(screen.getByText("3 conflicts")).toBeDefined();
  });

  it("Discard both, then Reset conflict", () => {
    const { container } = renderFile(REMOTE3, LOCAL3);
    press(container, 1, "Discard both");
    expect(docText(container)).toBe("k\nR2\nL2\n\nR3\nL3");
    press(container, 1, "Reset conflict");
    expect(docText(container)).toBe(ORIG3);
  });

  it("discards in reverse order, then resets in reverse order (middle and first block)", () => {
    const { container } = renderFile(REMOTE3, LOCAL3);
    press(container, 2, "Discard both");
    expect(docText(container)).toBe("R1\nL1\nk\n\nR3\nL3");
    press(container, 1, "Discard both");
    expect(docText(container)).toBe("k\n\nR3\nL3");
    press(container, 1, "Reset conflict");
    expect(docText(container)).toBe("R1\nL1\nk\n\nR3\nL3");
    press(container, 2, "Reset conflict");
    expect(docText(container)).toBe(ORIG3);
  });

  it("discards the last block, then resets it at the end of the file", () => {
    const { container } = renderFile(REMOTE3, LOCAL3);
    press(container, 3, "Discard both");
    expect(docText(container)).toBe("R1\nL1\nk\nR2\nL2\n");
    press(container, 3, "Reset conflict");
    expect(docText(container)).toBe(ORIG3);
  });

  it("resets a partly resolved block without touching the lines around it", () => {
    const { container } = renderFile(REMOTE3, LOCAL3);
    press(container, 3, "Accept local (below)");
    expect(docText(container)).toBe("R1\nL1\nk\nR2\nL2\n\nL3");
    press(container, 2, "Discard both");
    expect(docText(container)).toBe("R1\nL1\nk\n\nL3");
    press(container, 2, "Reset conflict");
    expect(docText(container)).toBe("R1\nL1\nk\nR2\nL2\n\nL3");
    press(container, 3, "Reset conflict");
    expect(docText(container)).toBe(ORIG3);
  });

  it("keeps a block that was accepted at the end of the file when the last line is reset", () => {
    const { container } = renderFile(REMOTE3, LOCAL3);
    press(container, 3, "Discard both");
    press(container, 2, "Accept both");
    expect(docText(container)).toBe("R1\nL1\nk\nR2\nL2\n");
    press(container, 3, "Reset conflict");
    expect(docText(container)).toBe(ORIG3);
    press(container, 2, "Reset conflict");
    expect(docText(container)).toBe(ORIG3);
  });

  it("keeps text the user typed in a shared line", () => {
    const { container } = renderFile(REMOTE3, LOCAL3);
    // Position 7 is the end of the shared "k" line
    typeAt(container, 7, "Q");
    expect(docText(container)).toBe("R1\nL1\nkQ\nR2\nL2\n\nR3\nL3");
    press(container, 1, "Discard both");
    expect(docText(container)).toBe("kQ\nR2\nL2\n\nR3\nL3");
    press(container, 1, "Reset conflict");
    expect(docText(container)).toBe("R1\nL1\nkQ\nR2\nL2\n\nR3\nL3");
  });

  it("restores a blank remote-only line as a conflict and keeps it on reset", () => {
    const { container } = renderFile("a\n\nc", "a\nc");
    expect(screen.getByText("1 conflict")).toBeDefined();
    press(container, 1, "Discard");
    expect(docText(container)).toBe("a\nc");
    press(container, 1, "Reset conflict");
    expect(docText(container)).toBe("a\n\nc");
    expect(screen.getByText("1 conflict")).toBeDefined();
  });

  it("single-source local block: Accept, then Reset conflict", () => {
    const { container } = renderFile("a\nk", "k\nb");
    expect(docText(container)).toBe("a\nk\nb");
    press(container, 2, "Accept");
    expect(docText(container)).toBe("a\nk\nb");
    press(container, 1, "Discard");
    expect(docText(container)).toBe("k\nb");
    press(container, 2, "Reset conflict");
    expect(docText(container)).toBe("k\nb");
    press(container, 2, "Discard");
    expect(docText(container)).toBe("k");
    press(container, 2, "Reset conflict");
    expect(docText(container)).toBe("k\nb");
    press(container, 1, "Reset conflict");
    expect(docText(container)).toBe("a\nk\nb");
  });

  it.each([1, 2, 3])("every action on block %i, then Reset conflict, restores the document", (id) => {
    for (const action of ["Accept remote (above)", "Accept local (below)", "Accept both", "Discard both"]) {
      const { container, unmount } = renderFile(REMOTE3, LOCAL3);
      press(container, id, action);
      // Accept both keeps every line, the other actions change the document
      if (action === "Accept both") {
        expect(docText(container)).toBe(ORIG3);
      } else {
        expect(docText(container)).not.toBe(ORIG3);
      }
      press(container, id, "Reset conflict");
      expect(docText(container)).toBe(ORIG3);
      unmount();
    }
  });

  it("mixed order across the three blocks, then resets in another order", () => {
    const { container } = renderFile(REMOTE3, LOCAL3);
    press(container, 2, "Accept local (below)");
    expect(docText(container)).toBe("R1\nL1\nk\nL2\n\nR3\nL3");
    press(container, 3, "Discard both");
    expect(docText(container)).toBe("R1\nL1\nk\nL2\n");
    press(container, 1, "Accept remote (above)");
    expect(docText(container)).toBe("R1\nk\nL2\n");
    press(container, 3, "Reset conflict");
    expect(docText(container)).toBe("R1\nk\nL2\n\nR3\nL3");
    press(container, 1, "Reset conflict");
    expect(docText(container)).toBe("R1\nL1\nk\nL2\n\nR3\nL3");
    press(container, 2, "Reset conflict");
    expect(docText(container)).toBe(ORIG3);
  });

  it("Resolve is enabled only when every block is resolved", () => {
    const { container, onResolved } = renderFile(REMOTE3, LOCAL3);
    const resolve = () => screen.getByRole("button", { name: "Resolve conflict" }) as HTMLButtonElement;
    expect(resolve().disabled).toBe(true);
    press(container, 1, "Accept both");
    press(container, 2, "Discard both");
    expect(resolve().disabled).toBe(true);
    press(container, 3, "Accept both");
    expect(resolve().disabled).toBe(false);
    press(container, 2, "Reset conflict");
    expect(resolve().disabled).toBe(true);
    fireEvent.click(resolve());
    expect(onResolved).not.toHaveBeenCalled();
  });
});

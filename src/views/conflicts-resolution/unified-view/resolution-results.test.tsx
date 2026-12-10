import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import DiffView from "./diff-view";

// Text of the editor lines. Block widgets are not .cm-line, so they are skipped.
const docText = (container: HTMLElement) =>
  Array.from(container.querySelectorAll(".cm-line"), (line) => line.textContent).join("\n");

const renderFile = (remote: string, local: string) => {
  const onResolved = vi.fn();
  const { container } = render(
    <DiffView
      filePath="test.md"
      initialRemoteText={remote}
      initialLocalText={local}
      contextLines={3}
      onConflictResolved={onResolved}
    />,
  );
  return { container, onResolved };
};

// Clicks the action with this label, index 0 is the first block in the file
const act = async (label: string, index = 0) => {
  const buttons = await screen.findAllByRole("button", { name: label });
  fireEvent.click(buttons[index]);
};

const resolveAndExpect = (onResolved: ReturnType<typeof vi.fn>, content: string) => {
  fireEvent.click(screen.getByRole("button", { name: "Resolve conflict" }));
  expect(onResolved).toHaveBeenLastCalledWith(content);
};

// Remote and local differ on line 3 only: the blank line and "a" / "c" are shared
const PAIR = { remote: "a\n\nb\nc", local: "a\n\nX\nc" };

describe("resolution results keep the shared lines", () => {
  it("Accept above keeps the remote line and the blank shared line", async () => {
    const { container, onResolved } = renderFile(PAIR.remote, PAIR.local);
    await act("Accept remote (above)");
    expect(docText(container)).toBe("a\n\nb\nc");
    resolveAndExpect(onResolved, "a\n\nb\nc");
  });

  it("Accept below keeps the local line and the blank shared line", async () => {
    const { container, onResolved } = renderFile(PAIR.remote, PAIR.local);
    await act("Accept local (below)");
    expect(docText(container)).toBe("a\n\nX\nc");
    resolveAndExpect(onResolved, "a\n\nX\nc");
  });

  it("Accept both keeps both lines", async () => {
    const { container, onResolved } = renderFile(PAIR.remote, PAIR.local);
    await act("Accept both");
    expect(docText(container)).toBe("a\n\nb\nX\nc");
    resolveAndExpect(onResolved, "a\n\nb\nX\nc");
  });

  it("Discard both removes both lines of the pair only", async () => {
    const { container, onResolved } = renderFile(PAIR.remote, PAIR.local);
    await act("Discard both");
    expect(docText(container)).toBe("a\n\nc");
    resolveAndExpect(onResolved, "a\n\nc");
  });

  it("Discard on a single remote line removes only that line", async () => {
    const { container, onResolved } = renderFile("a\n\nb\nc", "a\n\nc");
    await act("Discard");
    expect(docText(container)).toBe("a\n\nc");
    resolveAndExpect(onResolved, "a\n\nc");
  });

  it("Accept on a single remote line keeps it", async () => {
    const { container, onResolved } = renderFile("a\n\nb\nc", "a\n\nc");
    await act("Accept");
    expect(docText(container)).toBe("a\n\nb\nc");
    resolveAndExpect(onResolved, "a\n\nb\nc");
  });

  it("a single blank remote line is still a conflict and Discard removes only it", async () => {
    const { container, onResolved } = renderFile("a\n\nc", "a\nc");
    expect(await screen.findByText("1 conflict")).toBeDefined();
    expect(screen.getByRole("button", { name: "Resolve conflict" }).hasAttribute("disabled")).toBe(true);

    await act("Discard");
    expect(docText(container)).toBe("a\nc");
    resolveAndExpect(onResolved, "a\nc");
  });

  it("a blank shared line between a remote-only and a local-only line survives Discard", async () => {
    // Remote "A\n\nC", local "\nB\nC": unified doc A (remote), blank (shared), B (local), C (shared)
    const { container, onResolved } = renderFile("A\n\nC", "\nB\nC");
    expect(docText(container)).toBe("A\n\nB\nC");

    await act("Discard", 0);
    expect(docText(container)).toBe("\nB\nC");
    // B is still an unresolved local-only block; block 1's Accept stays in the DOM, disabled
    await act("Accept", 1);
    resolveAndExpect(onResolved, "\nB\nC");
  });
});

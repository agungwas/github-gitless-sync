import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import DiffView from "./diff-view";
import UnifiedView from "./unified-view";

const renderFile = (remote: string, local: string) => {
  const onResolved = vi.fn();
  const view = render(
    <DiffView
      filePath="test.md"
      initialRemoteText={remote}
      initialLocalText={local}
      contextLines={3}
      onConflictResolved={onResolved}
    />,
  );
  return { ...view, onResolved };
};

const press = (container: HTMLElement, id: number, label: string) => {
  const button = Array.from(
    container.querySelectorAll<HTMLButtonElement>(`[data-block="${id}"] button`),
  ).find((b) => b.textContent === label);
  if (!button) {
    throw new Error(`no "${label}" button in block ${id}`);
  }
  fireEvent.click(button);
};

const resolve = () => fireEvent.click(screen.getByRole("button", { name: "Resolve conflict" }));

describe("line endings: CRLF is not a conflict and resolves keep the style", () => {
  it('remote "a\\r\\nb" vs local "a\\nb": no conflict, Resolve gives "a\\nb"', () => {
    const { onResolved } = renderFile("a\r\nb", "a\nb");
    expect(screen.getByText("RESOLVED")).toBeDefined();
    resolve();
    expect(onResolved).toHaveBeenLastCalledWith("a\nb");
  });

  it("both CRLF: Accept both gives CRLF", () => {
    const { container, onResolved } = renderFile("a\r\nR\r\nc", "a\r\nL\r\nc");
    press(container, 1, "Accept both");
    resolve();
    expect(onResolved).toHaveBeenLastCalledWith("a\r\nR\r\nL\r\nc");
  });

  it("both CRLF: Accept remote (above) gives CRLF", () => {
    const { container, onResolved } = renderFile("a\r\nR\r\nc", "a\r\nL\r\nc");
    press(container, 1, "Accept remote (above)");
    resolve();
    expect(onResolved).toHaveBeenLastCalledWith("a\r\nR\r\nc");
  });

  it("both CRLF: Accept local (below) gives CRLF", () => {
    const { container, onResolved } = renderFile("a\r\nR\r\nc", "a\r\nL\r\nc");
    press(container, 1, "Accept local (below)");
    resolve();
    expect(onResolved).toHaveBeenLastCalledWith("a\r\nL\r\nc");
  });

  it("both CRLF: Discard both gives CRLF", () => {
    const { container, onResolved } = renderFile("a\r\nR\r\nc", "a\r\nL\r\nc");
    press(container, 1, "Discard both");
    resolve();
    expect(onResolved).toHaveBeenLastCalledWith("a\r\nc");
  });

  it("both CRLF: Discard both, Reset conflict, Accept both gives CRLF", () => {
    const { container, onResolved } = renderFile("a\r\nR\r\nc", "a\r\nL\r\nc");
    press(container, 1, "Discard both");
    press(container, 1, "Reset conflict");
    press(container, 1, "Accept both");
    resolve();
    expect(onResolved).toHaveBeenLastCalledWith("a\r\nR\r\nL\r\nc");
  });

  it("local CRLF, remote LF: Accept both gives CRLF", () => {
    const { container, onResolved } = renderFile("a\nR\nc", "a\r\nL\r\nc");
    press(container, 1, "Accept both");
    resolve();
    expect(onResolved).toHaveBeenLastCalledWith("a\r\nR\r\nL\r\nc");
  });

  it("local LF, remote CRLF: Accept both gives LF", () => {
    const { container, onResolved } = renderFile("a\r\nR\r\nc", "a\nL\nc");
    press(container, 1, "Accept both");
    resolve();
    expect(onResolved).toHaveBeenLastCalledWith("a\nR\nL\nc");
  });

  it('local with no line break, remote CRLF: Accept both takes the remote style, "a\\r\\nb\\r\\nZ"', () => {
    const { container, onResolved } = renderFile("a\r\nb", "Z");
    press(container, 1, "Accept both");
    resolve();
    expect(onResolved).toHaveBeenLastCalledWith("a\r\nb\r\nZ");
  });

  it('trailing line break is kept: Accept local on "a\\r\\nX\\r\\n" / "a\\r\\nY\\r\\n" gives "a\\r\\nY\\r\\n"', () => {
    const { container, onResolved } = renderFile("a\r\nX\r\n", "a\r\nY\r\n");
    press(container, 1, "Accept local (below)");
    resolve();
    expect(onResolved).toHaveBeenLastCalledWith("a\r\nY\r\n");
  });

  it("All remote and All local pass the original strings unchanged", () => {
    const first = renderFile("a\r\nR", "a\nL");
    fireEvent.click(screen.getByRole("button", { name: "Accept all remote" }));
    expect(first.onResolved).toHaveBeenLastCalledWith("a\r\nR");
    first.unmount();

    const second = renderFile("a\r\nR", "a\nL");
    fireEvent.click(screen.getByRole("button", { name: "Accept all local" }));
    expect(second.onResolved).toHaveBeenLastCalledWith("a\nL");
  });

  it("the resolved preview and onFileResolved get the same CRLF string", () => {
    const onFileResolved = vi.fn();
    const files = [
      { filePath: "a.md", remoteContent: "a\r\nR\r\nc", localContent: "a\r\nL\r\nc" },
      { filePath: "b.md", remoteContent: "p", localContent: "q" },
    ];
    render(
      <UnifiedView
        initialFiles={files as any}
        totalCount={2}
        autoCloseDelay={3}
        contextLines={3}
        onFileResolved={onFileResolved}
        onConfirm={vi.fn()}
        onReset={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    const card = screen.getByText("a.md").closest("section") as HTMLElement;
    fireEvent.click(within(card).getByRole("button", { name: "Accept both" }));
    fireEvent.click(within(card).getByRole("button", { name: "Resolve conflict" }));
    expect(onFileResolved).toHaveBeenCalledWith({ filePath: "a.md", content: "a\r\nR\r\nL\r\nc" });
    expect(card.querySelector("pre")?.textContent).toBe("a\r\nR\r\nL\r\nc");
  });
});

import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import DiffView from "./diff-view";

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

describe("reset in a document that is empty or starts with a shared blank line", () => {
  it('remote "\\nd", local "": Discard, Reset conflict, Accept, Resolve gives "\\nd"', () => {
    const { container, onResolved } = renderFile("\nd", "");
    press(container, 1, "Discard");
    press(container, 1, "Reset conflict");
    press(container, 1, "Accept");
    resolve();
    expect(onResolved).toHaveBeenLastCalledWith("\nd");
  });

  it('remote "c\\n\\nc", local "": discard both blocks, reset block 2, accept gives "\\nc"', () => {
    const { container, onResolved } = renderFile("c\n\nc", "");
    press(container, 1, "Discard");
    press(container, 2, "Discard");
    press(container, 2, "Reset conflict");
    press(container, 2, "Accept");
    resolve();
    expect(onResolved).toHaveBeenLastCalledWith("\nc");
  });

  it('remote "\\nd", local "\\n\\n\\na\\nX\\n": Discard both, Reset conflict, Accept local gives the local text', () => {
    const { container, onResolved } = renderFile("\nd", "\n\n\na\nX\n");
    press(container, 1, "Discard both");
    press(container, 1, "Reset conflict");
    press(container, 1, "Accept local (below)");
    resolve();
    expect(onResolved).toHaveBeenLastCalledWith("\n\n\na\nX\n");
  });

  it('remote "d", local "": Discard, Reset conflict, Accept gives "d\\n" (empty placeholder is replaced)', () => {
    const { container, onResolved } = renderFile("d", "");
    press(container, 1, "Discard both");
    press(container, 1, "Reset conflict");
    press(container, 1, "Accept both");
    resolve();
    // Accept both keeps the local blank line too
    expect(onResolved).toHaveBeenLastCalledWith("d\n");
  });
});

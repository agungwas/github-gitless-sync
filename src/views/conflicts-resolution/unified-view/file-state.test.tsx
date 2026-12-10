import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import DiffView from "./diff-view";
import UnifiedView from "./unified-view";

const renderPair = () =>
  render(
    <DiffView
      filePath="test.md"
      initialRemoteText={"a\n\nb\nc"}
      initialLocalText={"a\n\nX\nc"}
      contextLines={3}
      onConflictResolved={() => {}}
    />,
  );

const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;

const pressBlock = (container: HTMLElement, label: string) => {
  const found = Array.from(container.querySelectorAll<HTMLButtonElement>(".gitless-conflict-action")).find(
    (b) => b.textContent === label,
  );
  fireEvent.click(found!);
};

describe("file badge", () => {
  it("reads CONFLICT while blocks are unresolved and RESOLVED once none is left", () => {
    const { container } = renderPair();
    expect(screen.getByText("CONFLICT")).toBeDefined();
    pressBlock(container, "Accept both");
    expect(screen.getByText("RESOLVED")).toBeDefined();
    expect(screen.queryByText("CONFLICT")).toBeNull();
  });

  it("goes back to CONFLICT after Reset conflict", () => {
    const { container } = renderPair();
    pressBlock(container, "Accept both");
    expect(screen.getByText("RESOLVED")).toBeDefined();
    pressBlock(container, "Reset conflict");
    expect(screen.getByText("CONFLICT")).toBeDefined();
    expect(screen.queryByText("RESOLVED")).toBeNull();
  });

  it("keeps CONFLICT on a plugin uninstall card", () => {
    render(
      <UnifiedView
        initialFiles={[
          {
            filePath: ".obsidian/plugins/x/manifest.json",
            remoteContent: "",
            localContent: "",
            pluginUninstall: { pluginId: "x", changedPaths: ["main.js"] },
          } as any,
        ]}
        totalCount={1}
        autoCloseDelay={3}
        contextLines={3}
        onFileResolved={vi.fn()}
        onConfirm={vi.fn()}
        onReset={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByText("CONFLICT")).toBeDefined();
    expect(screen.queryByText("RESOLVED")).toBeNull();
  });
});

describe("file footer while the file has no unresolved block", () => {
  it("disables All remote and All local, keeps Reset and Resolve enabled", () => {
    const { container } = renderPair();
    expect(button("Accept all remote").disabled).toBe(false);
    expect(button("Accept all local").disabled).toBe(false);

    pressBlock(container, "Accept both");
    expect(button("Accept all remote").disabled).toBe(true);
    expect(button("Accept all local").disabled).toBe(true);
    expect(button("Reset conflicts").disabled).toBe(false);
    expect(button("Resolve conflict").disabled).toBe(false);
  });

  it("enables All remote and All local again after Reset conflict", () => {
    const { container } = renderPair();
    pressBlock(container, "Accept both");
    pressBlock(container, "Reset conflict");
    expect(button("Accept all remote").disabled).toBe(false);
    expect(button("Accept all local").disabled).toBe(false);
    expect(button("Resolve conflict").disabled).toBe(true);
  });
});

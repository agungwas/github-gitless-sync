import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import UnifiedView from "./unified-view";

// File a is the one under test. File b keeps the list on screen after a is resolved.
const FILE_A = { filePath: "a.md", remoteContent: "a\n\nb\nc", localContent: "a\n\nX\nc" };
const FILE_B = { filePath: "b.md", remoteContent: "p\nq", localContent: "P\nq" };

const renderView = (files: any[], overrides: Record<string, unknown> = {}) => {
  const props = {
    initialFiles: files,
    totalCount: files.length,
    autoCloseDelay: 3,
    contextLines: 3,
    onFileResolved: vi.fn(),
    onConfirm: vi.fn(),
    onReset: vi.fn(),
    onClose: vi.fn(),
    ...overrides,
  };
  render(<UnifiedView {...(props as any)} />);
  return props;
};

const card = (path: string) => screen.getByText(path).closest("section") as HTMLElement;

const expectResolvedCard = (path: string, preview: string) => {
  const c = card(path);
  expect(within(c).getByText("RESOLVED")).toBeDefined();
  expect(within(c).queryByText("CONFLICT")).toBeNull();
  expect((c.querySelector(".gitless-file-body") as HTMLElement).hidden).toBe(true);
  expect(within(c).queryByRole("button", { name: "Next ↓" })).toBeNull();
  for (const name of ["Accept all remote", "Accept all local", "Reset conflicts", "Resolve conflict"]) {
    expect((within(c).getByRole("button", { name, hidden: true }) as HTMLButtonElement).disabled).toBe(true);
  }
  expect(c.querySelector("pre")?.textContent).toBe(preview);
};

describe("resolved file stays on screen, collapsed", () => {
  it("Resolve: card stays, collapses, reads RESOLVED, previews the resolved content", () => {
    const props = renderView([FILE_A, FILE_B]);
    fireEvent.click(within(card("a.md")).getByRole("button", { name: "Accept both" }));
    fireEvent.click(within(card("a.md")).getByRole("button", { name: "Resolve conflict" }));

    expectResolvedCard("a.md", "a\n\nb\nX\nc");
    expect(screen.getByText("b.md")).toBeDefined();
    expect(props.onFileResolved).toHaveBeenCalledTimes(1);
    expect(props.onFileResolved).toHaveBeenCalledWith({ filePath: "a.md", content: "a\n\nb\nX\nc" });
  });

  it("All remote: card stays, collapses, previews the remote text", () => {
    const props = renderView([FILE_A, FILE_B]);
    fireEvent.click(within(card("a.md")).getByRole("button", { name: "Accept all remote" }));

    expectResolvedCard("a.md", "a\n\nb\nc");
    expect(props.onFileResolved).toHaveBeenCalledTimes(1);
    expect(props.onFileResolved).toHaveBeenCalledWith({ filePath: "a.md", content: "a\n\nb\nc" });
  });

  it("All local: card stays, collapses, previews the local text", () => {
    const props = renderView([FILE_A, FILE_B]);
    fireEvent.click(within(card("a.md")).getByRole("button", { name: "Accept all local" }));

    expectResolvedCard("a.md", "a\n\nX\nc");
    expect(props.onFileResolved).toHaveBeenCalledWith({ filePath: "a.md", content: "a\n\nX\nc" });
  });

  it("plugin uninstall: card stays with one line, no footer, RESOLVED, and keeps the choice", () => {
    const plugin = {
      filePath: ".obsidian/plugins/x/manifest.json",
      remoteContent: "",
      localContent: "{}",
      pluginUninstall: { pluginId: "x", changedPaths: ["main.js"] },
    };
    const props = renderView([plugin, FILE_B]);
    fireEvent.click(within(card(plugin.filePath)).getByRole("button", { name: "Keep installed" }));

    const c = card(plugin.filePath);
    expect(within(c).getByText("RESOLVED")).toBeDefined();
    expect(within(c).getByText("Kept local files")).toBeDefined();
    expect(within(c).queryByRole("button", { name: "Keep installed" })).toBeNull();
    expect(within(c).queryByRole("button", { name: "Resolve conflict" })).toBeNull();
    expect((c.querySelector(".gitless-file-body") as HTMLElement).hidden).toBe(true);
    expect(props.onFileResolved).toHaveBeenCalledWith({
      filePath: plugin.filePath,
      content: "{}",
      pluginUninstallChoice: "keep-local",
    });
  });

  it("plugin uninstall: Uninstall shows Accepted uninstall", () => {
    const plugin = {
      filePath: ".obsidian/plugins/x/manifest.json",
      remoteContent: "",
      localContent: "{}",
      pluginUninstall: { pluginId: "x", changedPaths: ["main.js"] },
    };
    renderView([plugin, FILE_B]);
    fireEvent.click(within(card(plugin.filePath)).getByRole("button", { name: "Uninstall" }));
    expect(within(card(plugin.filePath)).getByText("Accepted uninstall")).toBeDefined();
  });
});

describe("other files and the screen", () => {
  it("resolving file b keeps file a's per-block state", () => {
    renderView([FILE_A, FILE_B]);
    fireEvent.click(within(card("a.md")).getByRole("button", { name: "Accept both" }));
    fireEvent.click(within(card("b.md")).getByRole("button", { name: "Accept all local" }));

    const reset = within(card("a.md")).getByRole("button", { name: "Reset conflict" }) as HTMLButtonElement;
    expect(reset.disabled).toBe(false);
    expect(within(card("a.md")).getByRole("button", { name: "Accept both" }).hasAttribute("disabled")).toBe(true);
    expect(within(card("b.md")).getByText("RESOLVED")).toBeDefined();
  });

  it("last file resolved shows the resolved screen, one onFileResolved per file", () => {
    const props = renderView([FILE_A, FILE_B]);
    fireEvent.click(within(card("a.md")).getByRole("button", { name: "Accept all local" }));
    expect(screen.queryByText("All conflicts resolved")).toBeNull();
    fireEvent.click(within(card("b.md")).getByRole("button", { name: "Accept all remote" }));

    expect(screen.getByText("All conflicts resolved")).toBeDefined();
    expect(props.onFileResolved).toHaveBeenCalledTimes(2);
  });

  it("Reset all conflicts appears after the first resolve", () => {
    renderView([FILE_A, FILE_B]);
    expect(screen.queryByText("Reset all conflicts")).toBeNull();
    fireEvent.click(within(card("a.md")).getByRole("button", { name: "Accept all local" }));
    expect(screen.getByText("Reset all conflicts")).toBeDefined();
  });
});

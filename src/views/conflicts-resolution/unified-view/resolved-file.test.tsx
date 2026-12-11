import React from "react";
import { act, fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { EditorView } from "@codemirror/view";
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
  // Reset stays usable: it is the way to bring this file back
  expect((within(c).getByRole("button", { name: "Reset conflicts", hidden: true }) as HTMLButtonElement).disabled).toBe(false);
  for (const name of ["Accept all remote", "Accept all local", "Resolve conflict"]) {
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

  it("Reset all on a resolved file brings only that file back", async () => {
    const onFileUnresolved = vi.fn();
    const props = renderView([FILE_A, FILE_B], { onFileUnresolved });
    fireEvent.click(within(card("a.md")).getByRole("button", { name: "Accept all remote" }));
    fireEvent.click(within(card("a.md")).getByRole("button", { name: "Expand a.md" }));
    fireEvent.click(within(card("a.md")).getByRole("button", { name: "Reset conflicts" }));

    expect(onFileUnresolved).toHaveBeenCalledWith("a.md");
    expect(within(card("a.md")).getByText("CONFLICT")).toBeDefined();
    expect(card("a.md").querySelector("pre")).toBeNull();
    await waitFor(() => expect(within(card("a.md")).getByText("Accept both")).toBeDefined());

    // The file can be resolved again
    fireEvent.click(within(card("a.md")).getByRole("button", { name: "Accept all local" }));
    expect(props.onFileResolved).toHaveBeenCalledTimes(2);
    expect(props.onFileResolved).toHaveBeenLastCalledWith({ filePath: "a.md", content: "a\n\nX\nc" });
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

  const resetAll = () => screen.getByRole<HTMLButtonElement>("button", { name: "Reset all files" });

  it("Reset all files is enabled by the first resolve", () => {
    renderView([FILE_A, FILE_B]);
    expect(resetAll().disabled).toBe(true);
    fireEvent.click(within(card("a.md")).getByRole("button", { name: "Accept all local" }));
    expect(resetAll().disabled).toBe(false);
  });

  it("Reset all files is enabled by a block action and disabled again by Reset", async () => {
    renderView([FILE_A, FILE_B]);
    fireEvent.click(within(card("a.md")).getByText("Accept both"));
    expect(resetAll().disabled).toBe(false);
    fireEvent.click(within(card("a.md")).getByRole("button", { name: "Reset conflicts" }));
    await waitFor(() => expect(resetAll().disabled).toBe(true));
  });

  it("Reset all files is enabled by a text edit alone, and disabled once the edit is undone", () => {
    renderView([FILE_A, FILE_B]);
    const view = EditorView.findFromDOM(card("a.md").querySelector(".cm-content") as HTMLElement)!;
    // Position 1 is the end of the shared "a" line, outside the conflict
    act(() => view.dispatch({ changes: { from: 1, insert: "Q" } }));
    expect(resetAll().disabled).toBe(false);
    act(() => view.dispatch({ changes: { from: 1, to: 2 } }));
    expect(resetAll().disabled).toBe(true);
  });
});

import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import DiffView from "./diff-view";

const renderPair = () =>
  render(
    <DiffView
      filePath="test.md"
      initialRemoteText={"a\nb\nc"}
      initialLocalText={"a\nX\nc"}
      contextLines={3}
      onConflictResolved={() => {}}
    />,
  );

const button = (name: string) =>
  screen.getByRole("button", { name }) as HTMLButtonElement;

describe("File card header", () => {
  it("shows the file path, the badge and the number of conflict blocks", () => {
    renderPair();
    expect(screen.getByText("test.md")).toBeDefined();
    expect(screen.getByText("CONFLICT")).toBeDefined();
    // A remote and a local range next to each other count as one block
    expect(screen.getByText("1 conflict")).toBeDefined();
  });

  it("collapses the body but keeps the editor mounted", () => {
    const { container } = renderPair();
    const body = container.querySelector<HTMLElement>(".gitless-file-body")!;
    expect(body.hidden).toBe(false);

    fireEvent.click(button("Collapse test.md"));
    expect(body.hidden).toBe(true);
    expect(container.querySelector(".cm-editor")).not.toBeNull();

    fireEvent.click(button("Expand test.md"));
    expect(body.hidden).toBe(false);
  });

  it("disables Next when no conflict block is left", async () => {
    renderPair();
    expect(button("Next ↓").disabled).toBe(false);

    fireEvent.click(await screen.findByText("Accept both"));
    expect(button("Next ↓").disabled).toBe(true);
  });
});

describe("Before and Next in the file header", () => {
  it("puts Before before Next, after the conflict count", () => {
    renderPair();
    const controls = screen.getByText("1 conflict").parentElement!;
    const labels = Array.from(controls.querySelectorAll("button"), (b) => b.textContent);
    expect(labels).toEqual(["↑ Before", "Next ↓"]);
  });

  it("enables Before while blocks are left, same as Next", () => {
    renderPair();
    expect(button("↑ Before").disabled).toBe(false);
    expect(button("Next ↓").disabled).toBe(false);
  });

  it("disables Before once no conflict block is left", async () => {
    renderPair();
    fireEvent.click(await screen.findByText("Accept both"));
    expect(button("↑ Before").disabled).toBe(true);
  });
});

describe("Conflict block layout", () => {
  it("puts the block bar above the remote side and the local header below the local side", async () => {
    const { container } = renderPair();
    await screen.findByText("Accept remote (above)");
    const text = container.textContent ?? "";
    const bar = text.indexOf("Reset conflict");
    const remoteHeader = text.indexOf("Accept remote (above)");
    const localHeader = text.indexOf("Accept local (below)");
    expect(bar).toBeGreaterThanOrEqual(0);
    expect(bar).toBeLessThan(remoteHeader);
    expect(remoteHeader).toBeLessThan(localHeader);
  });

  it("marks the first local line of a pair with a divider", () => {
    const { container } = renderPair();
    expect(container.querySelectorAll(".gitless-side-divider")).toHaveLength(1);
  });

  it("labels a single-source block with its side", async () => {
    render(
      <DiffView
        filePath="test.md"
        initialRemoteText={"a\nb\nc"}
        initialLocalText={"a\nc"}
        contextLines={3}
        onConflictResolved={() => {}}
      />,
    );
    expect(await screen.findByText("Remote")).toBeDefined();
    expect(await screen.findByText("Accept")).toBeDefined();
    expect(screen.getByText("Discard")).toBeDefined();
  });
});

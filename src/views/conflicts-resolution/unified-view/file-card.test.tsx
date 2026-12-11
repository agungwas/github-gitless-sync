import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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

  it("enables Reset only after something changed", async () => {
    renderPair();
    expect(button("Reset conflicts").disabled).toBe(true);

    fireEvent.click(await screen.findByText("Accept both"));
    expect(button("Reset conflicts").disabled).toBe(false);

    fireEvent.click(button("Reset conflicts"));
    await waitFor(() => expect(button("Reset conflicts").disabled).toBe(true));
  });

  it("keeps the file actions in the sticky header, hidden while collapsed", () => {
    const { container } = renderPair();
    const header = () => container.querySelector(".gitless-file-header")!;
    expect(header().querySelectorAll(".gitless-file-actions button")).toHaveLength(4);

    fireEvent.click(button("Collapse test.md"));
    expect(header().querySelector<HTMLElement>(".gitless-file-header-actions")!.hidden).toBe(true);
  });

  it("also collapses and expands by clicking the file name", () => {
    const { container } = renderPair();
    const body = container.querySelector<HTMLElement>(".gitless-file-body")!;

    fireEvent.click(screen.getByText("test.md"));
    expect(body.hidden).toBe(true);
    fireEvent.click(screen.getByText("test.md"));
    expect(body.hidden).toBe(false);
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
});

describe("Before and Next in the file header", () => {
  it("puts Before before Next, after the conflict count", () => {
    renderPair();
    const controls = screen.getByText("1 conflict").parentElement!;
    const labels = Array.from(controls.querySelectorAll("button"), (b) => b.textContent);
    expect(labels).toEqual(["↑ Before", "Next ↓"]);
  });

  it("disables both with a single conflict, as there is nowhere else to go", () => {
    renderPair();
    expect(button("↑ Before").disabled).toBe(true);
    expect(button("Next ↓").disabled).toBe(true);
  });

  it("enables both with two conflicts and disables them once one is left", async () => {
    render(
      <DiffView
        filePath="test.md"
        initialRemoteText={"a\nb\nc\nd\ne"}
        initialLocalText={"a\nX\nc\nY\ne"}
        contextLines={3}
        onConflictResolved={() => {}}
      />,
    );
    expect(button("↑ Before").disabled).toBe(false);
    expect(button("Next ↓").disabled).toBe(false);

    fireEvent.click((await screen.findAllByText("Accept both"))[0]);
    expect(button("↑ Before").disabled).toBe(true);
    expect(button("Next ↓").disabled).toBe(true);
  });
});

describe("Conflict block layout", () => {
  it("puts the block bar above the remote side and the local header below the local side", async () => {
    const { container } = renderPair();
    await screen.findByText("Accept remote");
    const text = container.textContent ?? "";
    const bar = text.indexOf("Reset conflict");
    const remoteHeader = text.indexOf("Accept remote");
    const localHeader = text.indexOf("Accept local");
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

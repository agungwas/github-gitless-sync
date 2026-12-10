import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import DiffView from "./diff-view";

const resolveWith = async (
  remote: string,
  local: string,
  button: string,
): Promise<string> => {
  const onResolved = vi.fn();
  render(
    <DiffView
      filePath="test.md"
      initialRemoteText={remote}
      initialLocalText={local}
      contextLines={3}
      onConflictResolved={onResolved}
    />,
  );
  fireEvent.click(await screen.findByText(button));
  fireEvent.click(screen.getByRole("button", { name: "Resolve conflict" }));
  return onResolved.mock.calls[0][0];
};

describe("Unified DiffView discard keeps line breaks", () => {
  it("discard both in the middle", async () => {
    expect(
      await resolveWith("a\nb\nc\nd\ne", "a\nb\nX\nd\ne", "Discard both"),
    ).toBe("a\nb\nd\ne");
  });

  it("discard both at the start", async () => {
    expect(await resolveWith("c\nd\ne", "X\nd\ne", "Discard both")).toBe(
      "d\ne",
    );
  });

  it("discard both at the end", async () => {
    expect(await resolveWith("a\nb\nc", "a\nb\nX", "Discard both")).toBe(
      "a\nb",
    );
  });

  it("discard an added line", async () => {
    expect(await resolveWith("a\nb\nc", "a\nb\nX\nc", "Discard")).toBe(
      "a\nb\nc",
    );
  });

  it("discard a removed line", async () => {
    expect(await resolveWith("a\nb\nc\nd", "a\nb\nd", "Discard")).toBe(
      "a\nb\nd",
    );
  });
});

import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ConflictsResolvedScreen,
  NoConflictsScreen,
  ResetAllBar,
} from "./resolution-screens";
import { Notice } from "obsidian";

// Each tick schedules the next one after React re-rendered, so time has to be
// advanced one second at a time.
const advanceSeconds = (seconds: number) => {
  for (let i = 0; i < seconds; i++) {
    act(() => {
      vi.advanceTimersByTime(1000);
    });
  }
};

describe("ConflictsResolvedScreen", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("is centered both horizontally and vertically", () => {
    render(
      <ConflictsResolvedScreen
        delaySeconds={3}
        onConfirm={() => {}}
        onUndo={() => {}}
      />,
    );
    const container = screen.getByText("All conflicts resolved").parentElement!;
    expect(container.style.display).toBe("flex");
    expect(container.style.alignItems).toBe("center");
    expect(container.style.justifyContent).toBe("center");
    expect(container.style.height).toBe("100%");
  });

  it("confirms once after the countdown", () => {
    const onConfirm = vi.fn();
    render(
      <ConflictsResolvedScreen
        delaySeconds={3}
        onConfirm={onConfirm}
        onUndo={() => {}}
      />,
    );
    expect(screen.getByText("Closing in 3s…")).toBeDefined();

    advanceSeconds(2);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByText("Closing in 1s…")).toBeDefined();

    advanceSeconds(5);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("confirms immediately when OK is clicked, and only once", () => {
    const onConfirm = vi.fn();
    render(
      <ConflictsResolvedScreen
        delaySeconds={3}
        onConfirm={onConfirm}
        onUndo={() => {}}
      />,
    );
    fireEvent.click(screen.getByText("OK"));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    advanceSeconds(10);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("undo doesn't confirm", () => {
    const onConfirm = vi.fn();
    const onUndo = vi.fn();
    const { unmount } = render(
      <ConflictsResolvedScreen
        delaySeconds={3}
        onConfirm={onConfirm}
        onUndo={onUndo}
      />,
    );
    fireEvent.click(screen.getByText("Undo"));
    expect(onUndo).toHaveBeenCalledTimes(1);

    // The view is remounted after undoing, the countdown must stop
    unmount();
    advanceSeconds(10);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("confirms right away without a countdown when the delay is 0", () => {
    const onConfirm = vi.fn();
    const { container } = render(
      <ConflictsResolvedScreen
        delaySeconds={0}
        onConfirm={onConfirm}
        onUndo={() => {}}
      />,
    );
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(container.textContent).toBe("");
  });
});

describe("NoConflictsScreen", () => {
  it("closes the view when Close is clicked", () => {
    const onClose = vi.fn();
    render(<NoConflictsScreen onClose={onClose} />);
    expect(screen.getByText("No conflicts to resolve")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("ResetAllBar", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows a notice and turns the button red after the first tap", () => {
    vi.mocked(Notice).mockClear();
    render(<ResetAllBar onReset={() => {}} />);

    fireEvent.click(screen.getByText("Reset all files"));

    expect(Notice).toHaveBeenCalledWith("Tap again to reset all files", 2000);
    expect(screen.getByRole("button").classList.contains("is-armed")).toBe(true);
  });

  it("needs a second tap to reset", () => {
    const onReset = vi.fn();
    render(<ResetAllBar onReset={onReset} />);

    fireEvent.click(screen.getByText("Reset all files"));
    expect(onReset).not.toHaveBeenCalled();
    expect(screen.getByText("Tap again to reset all")).toBeDefined();

    act(() => {
      vi.advanceTimersByTime(300);
    });
    fireEvent.click(screen.getByText("Tap again to reset all"));
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it("ignores a second tap within 300ms of the first one", () => {
    const onReset = vi.fn();
    render(<ResetAllBar onReset={onReset} />);

    fireEvent.click(screen.getByText("Reset all files"));
    act(() => {
      vi.advanceTimersByTime(100);
    });
    fireEvent.click(screen.getByText("Tap again to reset all"));
    expect(onReset).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(300);
    });
    fireEvent.click(screen.getByText("Tap again to reset all"));
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it("announces the label change in a polite live region", () => {
    const { container } = render(<ResetAllBar onReset={() => {}} />);
    const region = container.querySelector('[aria-live="polite"]');
    expect(region).not.toBeNull();
    expect(region?.contains(screen.getByRole("button"))).toBe(true);
  });

  it("goes back to the first label after 2 seconds without a second tap", () => {
    const onReset = vi.fn();
    render(<ResetAllBar onReset={onReset} />);

    fireEvent.click(screen.getByText("Reset all files"));
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(screen.getByText("Tap again to reset all")).toBeDefined();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.getByText("Reset all files")).toBeDefined();

    // The tap after the timeout only asks again
    fireEvent.click(screen.getByText("Reset all files"));
    expect(onReset).not.toHaveBeenCalled();
  });
});

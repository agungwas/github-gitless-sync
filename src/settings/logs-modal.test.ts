import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/dom";
import { App, Notice, Platform } from "obsidian";
import { copyToClipboard } from "../utils";
import LogsModal from "./logs-modal";

vi.mock("../utils", () => ({ copyToClipboard: vi.fn() }));
vi.mock("obsidian", () => {
  class Modal {
    contentEl = document.createElement("div");
    modalEl = document.createElement("div");
    setTitle(title: string) { this.contentEl.setAttribute("aria-label", title); return this; }
    onOpen() {}
    onClose() {}
    open() { document.body.append(this.contentEl); this.onOpen(); }
    close() { this.onClose(); this.contentEl.remove(); }
  }
  return { Modal, Notice: vi.fn(), Platform: { isMobile: false } };
});

const line = (time: string, level: string, message: string, additional_data?: unknown) =>
  JSON.stringify({ timestamp: `2026-12-10T${time}Z`, level, message, ...(additional_data === undefined ? {} : { additional_data }) });

// Oldest first in the file: an orphan entry, a clean sync, and a sync with warnings and an error.
const orphan = line("09:00:00", "WARN", "Orphan warning");
const quietSync = [line("10:00:00", "INFO", "Starting sync"), line("10:00:02", "INFO", "Sync successful")];
const failedSync = [
  line("11:00:00", "INFO", "Starting sync"),
  line("11:00:03", "WARN", "Skipping plugin without manifest", { plugin: "Kanban" }),
  line("11:00:09", "ERROR", "Failed to create blob", { status: 502, path: "Habits/Smoke.md" }),
  line("11:00:09", "ERROR", "Error syncing", { name: "GithubAPIError" }),
];
const LOGS = [orphan, ...quietSync, ...failedSync].join("\n") + "\n";

/** A phone is narrow, a desktop window is wide. */
function useScreen(isMobile: boolean) {
  Platform.isMobile = isMobile;
  window.innerWidth = isMobile ? 390 : 1440;
}

function resizeTo(width: number) {
  window.innerWidth = width;
  fireEvent(window, new Event("resize"));
}

function openModal(read: () => Promise<string>, clean: () => Promise<void> = async () => undefined): LogsModal {
  const modal = new LogsModal({} as App, read, clean);
  modal.open();
  return modal;
}

const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const sessionRows = () => within(screen.getByRole("list", { name: "Sync sessions" })).getAllByRole("button");
const listPage = () => document.querySelector<HTMLElement>(".gitless-logs-list-page")!;
const listChip = (name: string) => within(listPage()).getAllByRole<HTMLButtonElement>("button").find((item) => item.textContent === name)!;
const listCopy = () => listPage().querySelector<HTMLButtonElement>(".gitless-logs-copy")!;
const listStatus = () => within(document.querySelector<HTMLElement>(".gitless-logs-list-page")!).getByRole("status");
const entryRows = () => within(screen.getByRole("list", { name: "Sync log entries" })).getAllByRole("listitem");

async function loadedDesktop(logs = LOGS, clean?: () => Promise<void>) {
  useScreen(false);
  openModal(async () => logs, clean);
  await screen.findByRole("list", { name: "Sync sessions" });
}

async function loadedMobile(logs = LOGS, clean?: () => Promise<void>) {
  useScreen(true);
  openModal(async () => logs, clean);
  await screen.findByRole("list", { name: "Sync sessions" });
}

describe("LogsModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(copyToClipboard).mockResolvedValue(undefined);
    useScreen(false);
  });
  afterEach(() => {
    document.body.replaceChildren();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe("layout", () => {
    it("mobile starts on the sessions list with Close, Clean and Copy", async () => {
      await loadedMobile();

      expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "‹ Back" })).toBeNull();
      expect(button("Clean").disabled).toBe(false);
      expect(button("Copy all sessions").disabled).toBe(false);
    });

    it("desktop shows the list and the newest session side by side, with no Close or Back", async () => {
      await loadedDesktop();

      expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
      expect(screen.queryByRole("button", { name: "‹ Back" })).toBeNull();
      expect(screen.getByRole("list", { name: "Sync log entries" })).toBeTruthy();
      expect(sessionRows()[0].getAttribute("aria-current")).toBe("true");
    });

    it("mobile opens a session page on tap and returns with Back", async () => {
      await loadedMobile();
      fireEvent.click(sessionRows()[0]);

      expect(screen.getByRole("button", { name: "‹ Back" })).toBeTruthy();
      expect(entryRows()).toHaveLength(4);

      fireEvent.click(screen.getByRole("button", { name: "‹ Back" }));

      expect(screen.getByRole("list", { name: "Sync sessions" })).toBeTruthy();
    });
  });

  describe("sessions", () => {
    it("lists sessions newest first with Other groups at their time", async () => {
      await loadedDesktop();

      const rows = sessionRows();
      expect(rows.map((row) => row.querySelector(".gitless-logs-session-summary")?.textContent)).toEqual([
        "Sync failed · 9s · 4 entries",
        "Sync successful · 2s · 2 entries",
        "1 entry",
      ]);
      expect(rows[0].textContent).toContain("1 WARN");
      expect(rows[0].textContent).toContain("2 ERROR");
    });

    it("shows the empty state when the log file is empty", async () => {
      useScreen(false);
      openModal(async () => "");

      await waitFor(() => expect(listStatus().textContent).toContain("No logs recorded yet"));
      expect(listCopy().disabled).toBe(true);
    });

    it("shows the empty state when the log file is missing", async () => {
      useScreen(true);
      openModal(async () => "");

      await waitFor(() => expect(listStatus().textContent).toContain("No logs recorded yet"));
    });

    it("shows read failures inside the modal and keeps Clean available", async () => {
      useScreen(true);
      openModal(async () => { throw new Error("Disk unavailable"); });

      await waitFor(() => expect(listStatus().textContent).toContain("Could not read logs: Error: Disk unavailable"));
      expect(button("Clean").disabled).toBe(false);
      expect(button("Copy all sessions").disabled).toBe(true);
    });

    it("loads sessions in batches of 50 and resets to 50 when a filter changes", async () => {
      const many = Array.from({ length: 120 }, (_, index) =>
        [line(`${String(index % 24).padStart(2, "0")}:00:00`, "INFO", "Starting sync"), line(`${String(index % 24).padStart(2, "0")}:00:01`, "INFO", "Sync successful")].join("\n")).join("\n");
      await loadedDesktop(many);

      expect(sessionRows()).toHaveLength(50);
      fireEvent.click(button("Load more"));
      expect(sessionRows()).toHaveLength(100);
      fireEvent.click(button("Load more"));
      expect(sessionRows()).toHaveLength(120);
      expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();

      fireEvent.click(listChip("Warn"));
      expect(listStatus().textContent).toBe("No matching logs");
      fireEvent.click(listChip("All"));
      expect(sessionRows()).toHaveLength(50);
    });
  });

  describe("filters and search", () => {
    it("combines list level chips with OR, and All clears them", async () => {
      await loadedDesktop();
      const chip = (name: string) => screen.getAllByRole<HTMLButtonElement>("button").find((item) => item.textContent === name)!;

      fireEvent.click(chip("Warn"));
      expect(sessionRows()).toHaveLength(2);
      fireEvent.click(chip("Info"));
      expect(sessionRows()).toHaveLength(3);
      expect(chip("Info").getAttribute("aria-pressed")).toBe("true");
      expect(chip("All").getAttribute("aria-pressed")).toBe("false");

      fireEvent.click(chip("All"));
      expect(sessionRows()).toHaveLength(3);
      expect(chip("All").getAttribute("aria-pressed")).toBe("true");
    });

    it("debounces list search by 200 ms and matches additional data", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      await loadedDesktop();
      const search = screen.getByRole<HTMLInputElement>("searchbox", { name: "Search all sessions" });

      fireEvent.input(search, { target: { value: "kanban" } });
      expect(sessionRows()).toHaveLength(3);
      await vi.advanceTimersByTimeAsync(199);
      expect(sessionRows()).toHaveLength(3);
      await vi.advanceTimersByTimeAsync(1);

      expect(sessionRows()).toHaveLength(1);
      expect(sessionRows()[0].textContent).toContain("Sync failed");
    });

    it("shows a no-match message when nothing matches the search", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      await loadedDesktop();

      fireEvent.input(screen.getByRole("searchbox", { name: "Search all sessions" }), { target: { value: "zzz" } });
      await vi.advanceTimersByTimeAsync(200);

      expect(listStatus().textContent).toBe("No matching logs");
      expect(listCopy().disabled).toBe(true);
    });

    it("filters entries inside a session with its own chips and shows per-session counts", async () => {
      await loadedDesktop();
      const session = screen.getByRole("region", { name: "Session" });
      const sessionChip = (name: string) => within(session).getAllByRole("button").find((item) => item.textContent?.startsWith(name))!;

      expect(sessionChip("Info").textContent).toBe("Info · 1");
      expect(sessionChip("Warn").textContent).toBe("Warn · 1");
      expect(sessionChip("Error").textContent).toBe("Error · 2");
      fireEvent.click(sessionChip("Error"));

      expect(entryRows().map((row) => row.querySelector(".gitless-log-entry-level")?.textContent)).toEqual(["ERROR", "ERROR"]);
      expect(button("Copy session (2)").disabled).toBe(false);
    });

    it("keeps the list filter from changing the session page's own filter", async () => {
      await loadedDesktop();
      fireEvent.click(screen.getByRole("button", { name: "Error" }));
      const session = screen.getByRole("region", { name: "Session" });

      expect(within(session).getAllByRole("button").find((item) => item.textContent === "All")?.getAttribute("aria-pressed")).toBe("true");
      expect(entryRows()).toHaveLength(4);
    });
  });

  describe("session navigation", () => {
    it("moves Older and Newer through the filtered list and disables them at the ends", async () => {
      await loadedMobile();
      fireEvent.click(sessionRows()[0]);

      expect(button("Newer ›").disabled).toBe(true);
      expect(button("‹ Older").disabled).toBe(false);
      fireEvent.click(button("‹ Older"));
      expect(screen.getByRole("heading", { name: /10 Dec 2026/ })).toBeTruthy();
      fireEvent.click(button("‹ Older"));
      expect(button("‹ Older").disabled).toBe(true);
      fireEvent.click(button("Newer ›"));
      expect(button("Newer ›").disabled).toBe(false);
    });

    it("selects another session on desktop without leaving the list", async () => {
      await loadedDesktop();
      fireEvent.click(sessionRows()[1]);

      expect(sessionRows()[1].getAttribute("aria-current")).toBe("true");
      expect(entryRows()).toHaveLength(2);
    });
  });

  describe("entries", () => {
    it("shows entries as text, marks WARN and ERROR rows, and never creates markup from log text", async () => {
      const hostile = line("11:00:00", "ERROR", '<img src=x onerror="alert(1)">');
      await loadedDesktop(hostile);

      const row = entryRows()[0];
      expect(row.classList.contains("is-error")).toBe(true);
      expect(within(row).getByText('<img src=x onerror="alert(1)">')).toBeTruthy();
      expect(document.querySelector("img")).toBeNull();
    });

    it("expands additional data on row click and hides the preview while open", async () => {
      await loadedDesktop();
      const row = entryRows().find((item) => item.textContent?.includes("Failed to create blob"))!;
      const toggle = within(row).getByRole("button", { name: /Failed to create blob/ });
      const preview = row.querySelector<HTMLElement>(".gitless-log-entry-preview")!;
      const details = row.querySelector<HTMLElement>("pre")!;

      expect(preview.textContent).toBe("status: 502 · path: Habits/Smoke.md");
      expect(details.hidden).toBe(true);
      fireEvent.click(row);
      expect(details.hidden).toBe(false);
      expect(details.textContent).toBe(JSON.stringify({ status: 502, path: "Habits/Smoke.md" }, null, 2));
      expect(preview.hidden).toBe(true);
      expect(toggle.getAttribute("aria-expanded")).toBe("true");
      fireEvent.click(toggle);
      expect(details.hidden).toBe(true);
    });

    it("does not toggle when text inside expanded data is clicked", async () => {
      await loadedDesktop();
      const row = entryRows().find((item) => item.textContent?.includes("Failed to create blob"))!;
      fireEvent.click(row);
      const details = row.querySelector<HTMLElement>("pre")!;

      fireEvent.click(details);
      expect(details.hidden).toBe(false);
    });
  });

  describe("copy", () => {
    it("copies all sessions as original lines in file order", async () => {
      await loadedDesktop();

      fireEvent.click(button("Copy all sessions"));

      await waitFor(() => expect(copyToClipboard).toHaveBeenCalledWith(LOGS));
      await waitFor(() => expect(Notice).toHaveBeenCalledWith("Logs copied", 5000));
    });

    it("copies only the whole sessions that match the list filter and search", async () => {
      await loadedDesktop();
      fireEvent.click(screen.getByRole("button", { name: "Warn" }));

      fireEvent.click(screen.getByRole("button", { name: "Copy 2 sessions" }));

      await waitFor(() => expect(copyToClipboard).toHaveBeenCalledWith([orphan, ...failedSync].join("\n") + "\n"));
    });

    it("copies only the visible entries of the session page", async () => {
      await loadedDesktop();
      fireEvent.click(within(screen.getByRole("region", { name: "Session" })).getAllByRole("button").find((item) => item.textContent === "Error · 2")!);

      fireEvent.click(button("Copy session (2)"));

      await waitFor(() => expect(copyToClipboard).toHaveBeenCalledWith(`${failedSync[2]}\n${failedSync[3]}\n`));
    });

    it("keeps visible logs and reports the error when clipboard access fails", async () => {
      vi.mocked(copyToClipboard).mockRejectedValue(new Error("Clipboard unavailable"));
      await loadedDesktop();

      fireEvent.click(button("Copy all sessions"));

      await waitFor(() => expect(Notice).toHaveBeenCalledWith("Failed copying logs: Error: Clipboard unavailable", 10000));
      expect(sessionRows()).toHaveLength(3);
    });
  });

  describe("Clean confirmation", () => {
    it("arms on the first tap and deletes on a second tap 300 ms or more later", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      let logs = LOGS;
      const clean = vi.fn(async () => { logs = ""; });
      await loadedDesktop(logs, clean);

      fireEvent.click(button("Clean"));
      expect(button("Clean").classList.contains("is-armed")).toBe(true);
      expect(Notice).toHaveBeenCalledWith("Tap Clean again to delete all logs", 2000);
      expect(clean).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(300);
      fireEvent.click(button("Clean"));
      await waitFor(() => expect(listStatus().textContent).toContain("No logs recorded yet"));
      expect(clean).toHaveBeenCalledTimes(1);
      expect(Notice).toHaveBeenCalledWith("Logs cleaned", 5000);
    });

    it("ignores a second tap within 300 ms", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const clean = vi.fn(async () => undefined);
      await loadedDesktop(LOGS, clean);

      fireEvent.click(button("Clean"));
      fireEvent.click(button("Clean"));
      await vi.advanceTimersByTimeAsync(10);

      expect(clean).not.toHaveBeenCalled();
      expect(button("Clean").classList.contains("is-armed")).toBe(true);
    });

    it("returns to normal after 2 seconds without a second tap", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const clean = vi.fn(async () => undefined);
      await loadedDesktop(LOGS, clean);

      fireEvent.click(button("Clean"));
      await vi.advanceTimersByTimeAsync(2000);
      expect(button("Clean").classList.contains("is-armed")).toBe(false);

      fireEvent.click(button("Clean"));
      await vi.advanceTimersByTimeAsync(300);
      expect(clean).not.toHaveBeenCalled();
    });

    it("deletes regardless of the active filters", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const clean = vi.fn(async () => undefined);
      await loadedDesktop(LOGS, clean);
      fireEvent.click(screen.getByRole("button", { name: "Error" }));

      fireEvent.click(button("Clean"));
      await vi.advanceTimersByTimeAsync(300);
      fireEvent.click(button("Clean"));

      expect(clean).toHaveBeenCalledTimes(1);
    });

    it("keeps displayed logs and restores Clean when deleting fails", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const clean = vi.fn(async () => { throw new Error("Disk unavailable"); });
      await loadedDesktop(LOGS, clean);

      fireEvent.click(button("Clean"));
      await vi.advanceTimersByTimeAsync(300);
      fireEvent.click(button("Clean"));

      await waitFor(() => expect(Notice).toHaveBeenCalledWith("Failed cleaning logs: Error: Disk unavailable", 10000));
      expect(sessionRows()).toHaveLength(3);
      expect(button("Clean").disabled).toBe(false);
      expect(button("Copy all sessions").disabled).toBe(false);
    });

    it("blocks duplicate cleaning while a delete is pending and ignores completion after reopening", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      let resolveClean: () => void = () => { throw new Error("Clean gate not initialized"); };
      const pending = new Promise<void>((resolve) => { resolveClean = resolve; });
      const clean = vi.fn(() => pending);
      await loadedDesktop(LOGS, clean);

      fireEvent.click(button("Clean"));
      await vi.advanceTimersByTimeAsync(300);
      fireEvent.click(button("Clean"));
      fireEvent.click(button("Clean"));

      expect(button("Clean").disabled).toBe(true);
      expect(clean).toHaveBeenCalledTimes(1);
      expect(button("Copy all sessions").disabled).toBe(true);
      resolveClean();
      await pending;
      await vi.advanceTimersByTimeAsync(0);
      expect(Notice).toHaveBeenCalledWith("Logs cleaned", 5000);
    });
  });

  it("ignores a pending read after closing the modal", async () => {
    let resolveLogs!: (logs: string) => void;
    const read = new Promise<string>((resolve) => { resolveLogs = resolve; });
    useScreen(true);
    openModal(() => read);
    const body = document.querySelector(".gitless-logs-body")!;

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    resolveLogs(LOGS);
    await read;

    expect(screen.queryByRole("list")).toBeNull();
    expect(body.isConnected).toBe(false);
    expect(copyToClipboard).not.toHaveBeenCalled();
  });

  it("switches between two columns and two pages when the window is resized", async () => {
    await loadedDesktop();
    const sessionPage = document.querySelector<HTMLElement>(".gitless-logs-session-page")!;
    expect(listPage().hidden).toBe(false);
    expect(sessionPage.hidden).toBe(false);

    resizeTo(500);
    expect(listPage().hidden).toBe(false);
    expect(sessionPage.hidden).toBe(true);

    fireEvent.click(sessionRows()[0]);
    expect(listPage().hidden).toBe(true);
    expect(button("‹ Back")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();

    resizeTo(1440);
    expect(listPage().hidden).toBe(false);
    expect(sessionPage.hidden).toBe(false);
    expect(screen.queryByRole("button", { name: "‹ Back" })).toBeNull();
  });
});

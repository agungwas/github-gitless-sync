import { afterEach, describe, expect, it, vi } from "vitest";
import { parseLogEntries } from "./entries";
import { formatClock, formatSessionTitle, listCopyLabel, previewText, sessionSummary } from "./format";
import { EMPTY_QUERY } from "./filters";
import { groupSessions } from "./sessions";

function inZone(timeZone: string) {
  const DateTimeFormat = Intl.DateTimeFormat;
  vi.spyOn(Intl, "DateTimeFormat").mockImplementation(function (_locales, options) {
    return new DateTimeFormat("en-GB", { ...options, timeZone });
  });
}

const sessionOf = (...lines: string[]) => groupSessions(parseLogEntries(lines.join("\n")))[0];
const start = (timestamp: string) => JSON.stringify({ timestamp, level: "INFO", message: "Starting sync" });

describe("time formatting", () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([
    { timeZone: "Asia/Jakarta", timestamp: "2026-10-15T03:00:37Z", clock: "10:00:37", title: "15 Oct 2026 10:00" },
    { timeZone: "America/New_York", timestamp: "2026-10-15T03:00:37Z", clock: "23:00:37", title: "14 Oct 2026 23:00" },
    { timeZone: "Asia/Jakarta", timestamp: "2026-10-15T17:00:37Z", clock: "00:00:37", title: "16 Oct 2026 00:00" },
  ])("formats in $timeZone for $timestamp", ({ timeZone, timestamp, clock, title }) => {
    inZone(timeZone);
    const [entry] = parseLogEntries(start(timestamp));

    expect(formatClock(entry)).toBe(clock);
    expect(formatSessionTitle(sessionOf(start(timestamp)))).toBe(title);
  });

  it("shows the raw timestamp when it cannot be parsed", () => {
    const [entry] = parseLogEntries(JSON.stringify({ timestamp: "invalid-date", level: "INFO", message: "Starting sync" }));

    expect(formatClock(entry)).toBe("invalid-date");
    expect(formatSessionTitle(sessionOf(JSON.stringify({ timestamp: "invalid-date", level: "INFO", message: "Starting sync" })))).toBe("invalid-date");
  });

  it("titles lines outside a sync as Other with their time", () => {
    inZone("Asia/Jakarta");
    const line = JSON.stringify({ timestamp: "2026-10-15T03:00:37Z", level: "INFO", message: "Loading metadata" });

    expect(formatSessionTitle(sessionOf(line))).toBe("Other · 15 Oct 2026 10:00");
  });
});

describe("sessionSummary", () => {
  it("joins status, duration and entry count", () => {
    const session = sessionOf(
      start("2026-12-10T10:00:00Z"),
      JSON.stringify({ timestamp: "2026-12-10T10:00:09Z", level: "ERROR", message: "Error syncing" }),
    );

    expect(sessionSummary(session)).toBe("Sync failed · 9s · 2 entries");
  });

  it("omits the duration when it is unknown", () => {
    const session = sessionOf(JSON.stringify({ timestamp: "invalid", level: "INFO", message: "Starting sync" }));

    expect(sessionSummary(session)).toBe("Incomplete · 1 entry");
  });
});

describe("previewText", () => {
  it("shows object fields as key: value pairs, nested values as JSON", () => {
    expect(previewText({ status: 502, path: "Habits/Smoke.md", error: { message: "x" } }))
      .toBe('status: 502 · path: Habits/Smoke.md · error: {"message":"x"}');
  });

  it.each([
    [null, "null"],
    [false, "false"],
    [0, "0"],
    ["", '""'],
    [["a", 1], '["a",1]'],
    [{}, "{}"],
  ])("shows non-object value %j as JSON", (data, preview) => {
    expect(previewText(data)).toBe(preview);
  });
});

describe("listCopyLabel", () => {
  it("names all sessions when nothing is filtered", () => {
    expect(listCopyLabel(EMPTY_QUERY, 5)).toBe("Copy all sessions");
  });

  it("counts shown sessions when filtered", () => {
    expect(listCopyLabel({ levels: new Set(["warn"]), search: "" }, 2)).toBe("Copy 2 sessions");
    expect(listCopyLabel({ levels: new Set(), search: "blob" }, 1)).toBe("Copy 1 session");
  });
});

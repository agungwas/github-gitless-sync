import { describe, expect, it } from "vitest";
import { parseLogEntries } from "./entries";
import { EMPTY_QUERY, copyText, copyTextForSessions, filterSessions, sessionMatches, visibleEntries } from "./filters";
import { groupSessions, type LogSession } from "./sessions";

const line = (time: string, level: string, message: string, additional_data?: unknown) =>
  JSON.stringify({ timestamp: `2026-12-10T${time}Z`, level, message, ...(additional_data === undefined ? {} : { additional_data }) });

const orphanWarning = line("09:00:00", "WARN", "Orphan");
const syncNothing = [line("10:00:00", "INFO", "Starting sync"), line("10:00:01", "INFO", "Nothing to sync")];
const syncWithProblems = [
  line("11:00:00", "INFO", "Starting sync"),
  line("11:00:01", "WARN", "Skipping plugin", { plugin: "Kanban" }),
  line("11:00:02", "ERROR", "Failed to create blob", { status: 502 }),
];
const firstSync = [line("12:00:00", "INFO", "Starting first sync")];
const lines = [orphanWarning, ...syncNothing, ...syncWithProblems, ...firstSync];
const sessions = groupSessions(parseLogEntries(lines.join("\n")));

/** Finds a session by its start time hour, or the Other session for "Other". */
function sessionAt(hour: string): LogSession {
  const found = sessions.find((session) => (hour === "Other" ? session.start === null : session.start?.timestamp.startsWith(`2026-12-10T${hour}:`)));
  if (!found) throw new Error(`No session at ${hour}`);
  return found;
}
const startHours = (list: LogSession[]) => list.map((session) => (session.start ? session.start.timestamp.slice(11, 13) : "Other"));

describe("level filters on entries", () => {
  it("shows all entries when no level is selected", () => {
    expect(visibleEntries(sessionAt("11"), EMPTY_QUERY)).toHaveLength(3);
  });

  it("combines selected levels with OR", () => {
    const entries = visibleEntries(sessionAt("11"), { levels: new Set(["warn", "error"]), search: "" });

    expect(entries.map((entry) => entry.level)).toEqual(["WARN", "ERROR"]);
  });
});

describe("level filters on list sessions", () => {
  it("returns every session when no level is selected", () => {
    expect(filterSessions(sessions, EMPTY_QUERY)).toHaveLength(sessions.length);
  });

  it("keeps sessions with a warning for Warn, newest first", () => {
    expect(startHours(filterSessions(sessions, { levels: new Set(["warn"]), search: "" }))).toEqual(["11", "Other"]);
  });

  it("keeps sessions with an error for Error", () => {
    expect(startHours(filterSessions(sessions, { levels: new Set(["error"]), search: "" }))).toEqual(["11"]);
  });

  it("treats Info as sessions with no warnings or errors", () => {
    expect(startHours(filterSessions(sessions, { levels: new Set(["info"]), search: "" }))).toEqual(["12", "10"]);
  });

  it("combines selected levels with OR", () => {
    expect(startHours(filterSessions(sessions, { levels: new Set(["info", "error"]), search: "" }))).toEqual(["12", "11", "10"]);
  });
});

describe("search", () => {
  it("matches message, level and additional data case-insensitively", () => {
    const search = (text: string) => visibleEntries(sessionAt("11"), { levels: new Set(), search: text }).map((entry) => entry.message);

    expect(search("SKIPPING")).toEqual(["Skipping plugin"]);
    expect(search("warn")).toEqual(["Skipping plugin"]);
    expect(search("kanban")).toEqual(["Skipping plugin"]);
    expect(search("502")).toEqual(["Failed to create blob"]);
    expect(search("  blob  ")).toEqual(["Failed to create blob"]);
    expect(search("missing")).toEqual([]);
  });

  it("does not match timestamps", () => {
    expect(visibleEntries(sessionAt("11"), { levels: new Set(), search: "2026-12-10" })).toEqual([]);
  });

  it("keeps a list session when any of its entries matches the search", () => {
    expect(sessionMatches(sessionAt("11"), { levels: new Set(), search: "blob" })).toBe(true);
    expect(sessionMatches(sessionAt("11"), { levels: new Set(), search: "nothing here" })).toBe(false);
  });

  it("requires both the list level filter and the search to match", () => {
    expect(sessionMatches(sessionAt("11"), { levels: new Set(["info"]), search: "blob" })).toBe(false);
    expect(sessionMatches(sessionAt("11"), { levels: new Set(["error"]), search: "blob" })).toBe(true);
  });
});

describe("copy text", () => {
  it("joins the visible original lines in file order with a trailing newline", () => {
    const text = copyText(visibleEntries(sessionAt("11"), { levels: new Set(["warn", "error"]), search: "" }));

    expect(text).toBe(`${syncWithProblems[1]}\n${syncWithProblems[2]}\n`);
  });

  it("returns an empty string when nothing is visible", () => {
    expect(copyText([])).toBe("");
    expect(copyTextForSessions([])).toBe("");
  });

  it("copies all lines of the shown sessions in file order, Other session first", () => {
    const shown = filterSessions(sessions, { levels: new Set(["warn"]), search: "" });
    const text = copyTextForSessions(shown);

    expect(text).toBe([orphanWarning, ...syncWithProblems].join("\n") + "\n");
  });
});

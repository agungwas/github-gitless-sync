import { describe, expect, it } from "vitest";
import { parseLogEntries } from "./entries";
import { groupSessions } from "./sessions";

const at = (time: string) => `2026-12-10T${time}Z`;
const line = (time: string, level: string, message: string, additional_data?: unknown) =>
  JSON.stringify({ timestamp: at(time), level, message, ...(additional_data === undefined ? {} : { additional_data }) });
const group = (...lines: string[]) => groupSessions(parseLogEntries(lines.join("\n")));

describe("groupSessions", () => {
  it("starts a session at each sync start and lists the newest session first", () => {
    const sessions = group(
      line("10:00:00", "INFO", "Starting sync"),
      line("10:00:01", "INFO", "Sync successful"),
      line("11:00:00", "INFO", "Starting first sync"),
      line("11:00:02", "INFO", "Starting first sync from local files"),
      line("11:00:03", "ERROR", "Error syncing"),
    );

    expect(sessions.map((session) => session.start?.message)).toEqual(["Starting first sync", "Starting sync"]);
    expect(sessions[0].entries.map((entry) => entry.message)).toEqual([
      "Starting first sync",
      "Starting first sync from local files",
      "Error syncing",
    ]);
    expect(sessions[1].entries.map((entry) => entry.message)).toEqual(["Starting sync", "Sync successful"]);
  });

  it("ends a session at its outcome and keeps later entries as Other groups, all newest first", () => {
    const sessions = group(
      line("09:00:00", "WARN", "Orphan warning"),
      line("10:00:00", "INFO", "Starting sync"),
      line("10:00:01", "INFO", "Nothing to sync"),
      line("10:00:02", "INFO", "Community plugin reconciliation started"),
      line("10:00:03", "INFO", "Sync successful"),
      line("10:03:00", "INFO", "Loading metadata"),
      line("10:04:00", "INFO", "Loaded metadata"),
      line("11:00:00", "INFO", "Starting sync"),
      line("11:00:01", "ERROR", "Error syncing"),
      line("11:05:00", "INFO", "Received modify event"),
    );

    expect(sessions.map((session) => session.entries.map((entry) => entry.message))).toEqual([
      ["Received modify event"],
      ["Starting sync", "Error syncing"],
      ["Loading metadata", "Loaded metadata"],
      ["Starting sync", "Nothing to sync", "Community plugin reconciliation started", "Sync successful"],
      ["Orphan warning"],
    ]);
    expect(sessions.map((session) => session.start === null)).toEqual([true, false, true, false, true]);
    expect(new Set(sessions.map((session) => session.id)).size).toBe(5);
    expect(sessions[3].durationSeconds).toBe(3);
  });

  it("returns one Other session when no sync start exists", () => {
    const sessions = group(line("09:00:00", "INFO", "Something"), "not json");

    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({ start: null, status: "Incomplete" });
    expect(sessions[0].entries.map((entry) => entry.level)).toEqual(["INFO", "UNPARSED"]);
  });

  it("returns no sessions for empty logs", () => {
    expect(group()).toEqual([]);
  });

  it.each([
    { name: "failure entry", lines: ["Starting sync", "Error syncing"], status: "Sync failed" },
    { name: "sync failed entry", lines: ["Starting sync", "Sync failed"], status: "Sync failed" },
    { name: "nothing to sync", lines: ["Starting sync", "Nothing to sync"], status: "Nothing to sync" },
    { name: "successful", lines: ["Starting sync", "Sync successful"], status: "Sync successful" },
    { name: "first sync error", lines: ["Starting first sync", "Error during first sync"], status: "Sync failed" },
    { name: "success with removals", lines: ["Starting sync", "Sync successful (2 removed from remote due to exclude patterns)"], status: "Sync successful" },
    { name: "no outcome", lines: ["Starting sync", "Fetching"], status: "Incomplete" },
  ])("derives status from $name", ({ lines, status }) => {
    const sessions = group(...lines.map((message, index) =>
      line(`10:00:0${index}`, message === "Error syncing" || message === "Sync failed" ? "ERROR" : "INFO", message)));

    expect(sessions[0].status).toBe(status);
  });

  it("computes duration in whole seconds from first to last entry", () => {
    const [session] = group(
      line("10:00:00", "INFO", "Starting sync"),
      line("10:00:08", "INFO", "Done"),
      line("10:00:08", "INFO", "Sync successful"),
    );

    expect(session.durationSeconds).toBe(8);
  });

  it("returns no duration when the first or last timestamp is invalid", () => {
    const [session] = group(
      line("10:00:00", "INFO", "Starting sync"),
      JSON.stringify({ timestamp: "invalid", level: "INFO", message: "Sync successful" }),
    );

    expect(session.durationSeconds).toBeNull();
  });

  it("counts entries per level group and treats UNPARSED lines as info", () => {
    const [session] = group(
      line("10:00:00", "INFO", "Starting sync"),
      line("10:00:01", "WARN", "Retry"),
      line("10:00:02", "ERROR", "Failed"),
      line("10:00:03", "ERROR", "Failed again"),
      "{broken",
    );

    expect(session.counts).toEqual({ info: 2, warn: 1, error: 2 });
  });
});

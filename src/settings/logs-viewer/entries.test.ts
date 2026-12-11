import { describe, expect, it } from "vitest";
import { levelGroup, parseLogEntries } from "./entries";

const json = (fields: Record<string, unknown>) => JSON.stringify(fields);

describe("parseLogEntries", () => {
  it("skips blank lines and keeps each original line", () => {
    const first = json({ timestamp: "2026-12-10T03:00:00.000Z", level: "INFO", message: "Starting sync" });
    const entries = parseLogEntries(`${first}\r\n\r\n   \nnot json\n`);

    expect(entries.map((entry) => entry.raw)).toEqual([first, "not json"]);
    expect(entries.map((entry) => entry.index)).toEqual([0, 1]);
  });

  it.each(['{"timestamp":', "null", "[]", '{"message":42}', '{"timestamp":"t","level":"INFO"}'])(
    "marks unsupported line %j as UNPARSED with no timestamp",
    (line) => {
      expect(parseLogEntries(line)[0]).toMatchObject({
        timestamp: "—",
        level: "UNPARSED",
        message: line,
        date: null,
        hasAdditionalData: false,
      });
    },
  );

  it("parses valid timestamps into dates and leaves invalid timestamps without a date", () => {
    const [valid, invalid] = parseLogEntries([
      json({ timestamp: "2026-10-15T03:00:37Z", level: "INFO", message: "Sync" }),
      json({ timestamp: "invalid-date", level: "INFO", message: "Sync" }),
    ].join("\n"));

    expect(valid.date?.toISOString()).toBe("2026-10-15T03:00:37.000Z");
    expect(invalid).toMatchObject({ timestamp: "invalid-date", date: null });
  });

  it.each([{ files: ["notes/a.md"] }, null, false, 0, ""])("keeps additional data value %j", (data) => {
    const [entry] = parseLogEntries(json({ timestamp: "2026-10-15T03:00:00Z", level: "ERROR", message: "Failed", additional_data: data }));

    expect(entry.hasAdditionalData).toBe(true);
    expect(entry.additionalData).toEqual(data);
  });

  it("treats a missing additional_data key as no additional data", () => {
    const [entry] = parseLogEntries(json({ timestamp: "2026-10-15T03:00:00Z", level: "INFO", message: "Sync" }));

    expect(entry.hasAdditionalData).toBe(false);
  });
});

describe("levelGroup", () => {
  it.each([
    ["INFO", "info"],
    ["UNPARSED", "info"],
    ["WARN", "warn"],
    ["ERROR", "error"],
  ] as const)("maps %s to %s", (level, group) => {
    expect(levelGroup(level)).toBe(group);
  });
});

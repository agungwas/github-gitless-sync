export type LevelGroup = "info" | "warn" | "error";

export interface LogEntry {
  /** Position among non-blank lines in the log file. */
  readonly index: number;
  /** The original line, copied verbatim. */
  readonly raw: string;
  /** The stored timestamp, or "—" for unparsable lines. */
  readonly timestamp: string;
  /** Parsed timestamp, or null when it is missing or invalid. */
  readonly date: Date | null;
  readonly level: string;
  readonly message: string;
  readonly hasAdditionalData: boolean;
  readonly additionalData: unknown;
}

export function parseLogEntries(text: string): LogEntry[] {
  return text
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
    .map((raw, index) => parseLogEntry(raw, index));
}

function parseLogEntry(raw: string, index: number): LogEntry {
  const value = parseJson(raw);
  if (!isLogRecord(value)) {
    return { index, raw, timestamp: "—", date: null, level: "UNPARSED", message: raw, hasAdditionalData: false, additionalData: undefined };
  }
  const date = new Date(value.timestamp);
  return {
    index,
    raw,
    timestamp: value.timestamp,
    date: Number.isNaN(date.getTime()) ? null : date,
    level: value.level,
    message: value.message,
    hasAdditionalData: "additional_data" in value,
    additionalData: value.additional_data,
  };
}

export function levelGroup(level: string): LevelGroup {
  if (level === "WARN") return "warn";
  if (level === "ERROR") return "error";
  return "info";
}

function parseJson(line: string): unknown {
  try {
    return JSON.parse(line);
  } catch (error) {
    if (error instanceof SyntaxError) return undefined;
    throw error;
  }
}

interface LogRecord {
  readonly timestamp: string;
  readonly level: string;
  readonly message: string;
  readonly additional_data?: unknown;
}

function isLogRecord(value: unknown): value is LogRecord {
  return typeof value === "object" && value !== null &&
    "timestamp" in value && typeof value.timestamp === "string" &&
    "level" in value && typeof value.level === "string" &&
    "message" in value && typeof value.message === "string";
}

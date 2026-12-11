import { type LogEntry } from "./entries";
import { type LogQuery, isFiltered } from "./filters";
import { type LogSession } from "./sessions";

const CLOCK_OPTIONS: Intl.DateTimeFormatOptions = {
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
};
const TITLE_OPTIONS: Intl.DateTimeFormatOptions = {
  day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
};

/** Time of day in the device time zone, e.g. "10:26:03". */
export function formatClock(entry: LogEntry): string {
  if (!entry.date) return entry.timestamp;
  const parts = partsOf(new Intl.DateTimeFormat("en-GB", CLOCK_OPTIONS), entry.date);
  return `${parts.hour}:${parts.minute}:${parts.second}`;
}

/** Heading with date and year, e.g. "10 Dec 2026 10:26" or "Other · 10 Dec 2026 10:31". */
export function formatSessionTitle(session: LogSession): string {
  const time = formatTitleTime(session.entries[0]);
  return session.start ? time : `Other · ${time}`;
}

function formatTitleTime(start: LogEntry): string {
  if (!start.date) return start.timestamp;
  const parts = partsOf(new Intl.DateTimeFormat("en-GB", TITLE_OPTIONS), start.date);
  return `${parts.day} ${parts.month} ${parts.year} ${parts.hour}:${parts.minute}`;
}

/** Status, optional duration and entry count, e.g. "Sync failed · 9s · 8 entries". */
export function sessionSummary(session: LogSession): string {
  const count = session.entries.length;
  const entries = count === 1 ? "1 entry" : `${count} entries`;
  // Lines outside a sync have no outcome or duration
  if (!session.start) return entries;
  const segments = [session.status];
  if (session.durationSeconds !== null) segments.push(`${session.durationSeconds}s`);
  segments.push(entries);
  return segments.join(" · ");
}

/** One-line preview of additional data: "key: value" pairs, or JSON for non-objects. */
export function previewText(data: unknown): string {
  if (!isPlainObject(data)) return JSON.stringify(data) ?? String(data);
  const pairs = Object.entries(data).map(([key, value]) => `${key}: ${typeof value === "string" ? value : JSON.stringify(value)}`);
  return pairs.length > 0 ? pairs.join(" · ") : "{}";
}

export function listCopyLabel(query: LogQuery, sessionCount: number): string {
  if (!isFiltered(query)) return "Copy all sessions";
  return sessionCount === 1 ? "Copy 1 session" : `Copy ${sessionCount} sessions`;
}

function partsOf(formatter: Intl.DateTimeFormat, date: Date): Record<string, string> {
  return Object.fromEntries(formatter.formatToParts(date).map(({ type, value }) => [type, value]));
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

import { type LevelGroup, type LogEntry, levelGroup } from "./entries";

export interface LogSession {
  /** Unique, from the line the group starts at. */
  readonly id: string;
  /** The sync start entry, or null for an Other group, which has no status or duration. */
  readonly start: LogEntry | null;
  /** Entries in file order, oldest first. */
  readonly entries: readonly LogEntry[];
  readonly status: string;
  readonly durationSeconds: number | null;
  readonly counts: Readonly<Record<LevelGroup, number>>;
}

const START_MESSAGES: ReadonlySet<string> = new Set(["Starting sync", "Starting first sync"]);
const FAILURE_MESSAGES: ReadonlySet<string> = new Set(["Error syncing", "Sync failed", "Error during first sync"]);

/** Groups entries into sync sessions and the Other groups between them, newest first. */
export function groupSessions(entries: readonly LogEntry[]): LogSession[] {
  const groups: Array<{ readonly start: LogEntry | null; readonly entries: LogEntry[] }> = [];
  let open: LogEntry[] | null = null;
  for (const entry of entries) {
    if (isSessionStart(entry)) {
      open = [entry];
      groups.push({ start: entry, entries: open });
      continue;
    }
    if (!open) {
      open = [];
      groups.push({ start: null, entries: open });
    }
    open.push(entry);
    // An Other group lasts until the next sync, whatever its lines say
    if (groups[groups.length - 1].start && isSessionEnd(entry)) open = null;
  }

  return groups.reverse().map((group) => toSession(group.entries, group.start));
}

function isSessionStart(entry: LogEntry): boolean {
  return entry.level === "INFO" && START_MESSAGES.has(entry.message);
}

/** The outcome line is the last one of a sync. "Nothing to sync" is not: the success line follows it. */
function isSessionEnd(entry: LogEntry): boolean {
  return FAILURE_MESSAGES.has(entry.message) || isSuccess(entry.message);
}

// The success message may carry a suffix, e.g. the count of removed files
function isSuccess(message: string): boolean {
  return message.startsWith("Sync successful");
}

function toSession(entries: LogEntry[], start: LogEntry | null): LogSession {
  return {
    id: `session-${entries[0].index}`,
    start,
    entries,
    status: statusOf(entries),
    durationSeconds: durationOf(entries),
    counts: countLevels(entries),
  };
}

function statusOf(entries: readonly LogEntry[]): string {
  const messages = new Set(entries.map((entry) => entry.message));
  if ([...FAILURE_MESSAGES].some((message) => messages.has(message))) return "Sync failed";
  if (messages.has("Nothing to sync")) return "Nothing to sync";
  if ([...messages].some(isSuccess)) return "Sync successful";
  return "Incomplete";
}

function durationOf(entries: readonly LogEntry[]): number | null {
  const first = entries[0]?.date;
  const last = entries.at(-1)?.date;
  if (!first || !last) return null;
  return Math.round((last.getTime() - first.getTime()) / 1000);
}

function countLevels(entries: readonly LogEntry[]): Record<LevelGroup, number> {
  const counts: Record<LevelGroup, number> = { info: 0, warn: 0, error: 0 };
  for (const entry of entries) counts[levelGroup(entry.level)]++;
  return counts;
}

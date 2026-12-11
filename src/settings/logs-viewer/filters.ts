import { type LevelGroup, type LogEntry, levelGroup } from "./entries";
import { type LogSession } from "./sessions";

export interface LogQuery {
  /** Selected levels, combined with OR. Empty means all levels. */
  readonly levels: ReadonlySet<LevelGroup>;
  readonly search: string;
}

export const EMPTY_QUERY: LogQuery = { levels: new Set(), search: "" };

export function isFiltered(query: LogQuery): boolean {
  return query.levels.size > 0 || query.search.trim().length > 0;
}

export function visibleEntries(session: LogSession, query: LogQuery): LogEntry[] {
  const needle = query.search.trim().toLowerCase();
  return session.entries.filter((entry) => entryMatches(entry, query.levels, needle));
}

export function filterSessions(sessions: readonly LogSession[], query: LogQuery): LogSession[] {
  const needle = query.search.trim().toLowerCase();
  return sessions.filter((session) => sessionMatches(session, query, needle));
}

export function sessionMatches(session: LogSession, query: LogQuery, needle = query.search.trim().toLowerCase()): boolean {
  if (query.levels.size > 0 && ![...query.levels].some((level) => hasLevel(session, level))) return false;
  if (needle === "") return true;
  return session.entries.some((entry) => searchText(entry).includes(needle));
}

/** Copies original lines in file order with a trailing newline. */
export function copyText(entries: readonly LogEntry[]): string {
  if (entries.length === 0) return "";
  return entries.map((entry) => entry.raw).join("\n") + "\n";
}

export function copyTextForSessions(sessions: readonly LogSession[]): string {
  const entries = sessions.flatMap((session) => session.entries).sort((a, b) => a.index - b.index);
  return copyText(entries);
}

function entryMatches(entry: LogEntry, levels: ReadonlySet<LevelGroup>, needle: string): boolean {
  if (levels.size > 0 && !levels.has(levelGroup(entry.level))) return false;
  return needle === "" || searchText(entry).includes(needle);
}

/** Session-level check for list chips: Info means no warnings or errors. */
function hasLevel(session: LogSession, level: LevelGroup): boolean {
  if (level === "info") return session.counts.warn === 0 && session.counts.error === 0;
  return session.counts[level] > 0;
}

function searchText(entry: LogEntry): string {
  const data = entry.hasAdditionalData ? JSON.stringify(entry.additionalData) : "";
  return `${entry.level}\n${entry.message}\n${data}`.toLowerCase();
}

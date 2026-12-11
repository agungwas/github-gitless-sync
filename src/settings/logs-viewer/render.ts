import { type LogEntry, levelGroup } from "./entries";
import { formatClock, formatSessionTitle, previewText, sessionSummary } from "./format";
import { el } from "./dom";
import { highlightedJson } from "./json-highlight";
import { type LogSession } from "./sessions";

export function renderStatus(container: HTMLElement, text: string): void {
  container.replaceChildren(el("p", "gitless-logs-status", text));
  container.firstElementChild?.setAttribute("role", "status");
}

export function renderSessionRows(
  container: HTMLElement,
  sessions: readonly LogSession[],
  selectedId: string | null,
  onSelect: (id: string) => void,
): void {
  const list = el("ul", "gitless-logs-session-list");
  list.setAttribute("aria-label", "Sync sessions");
  for (const session of sessions) {
    const item = el("li");
    const row = el("button", "gitless-logs-session");
    row.type = "button";
    const selected = session.id === selectedId;
    row.classList.toggle("is-selected", selected);
    if (selected) row.setAttribute("aria-current", "true");

    const heading = el("span", "gitless-logs-session-heading");
    heading.append(el("span", "gitless-logs-session-title", formatSessionTitle(session)), ...badges(session));
    row.append(heading, el("span", "gitless-logs-session-summary", sessionSummary(session)), el("span", "gitless-logs-session-chevron", "›"));
    row.addEventListener("click", () => onSelect(session.id));
    item.append(row);
    list.append(item);
  }
  container.replaceChildren(list);
}

export function renderLoadMore(container: HTMLElement, onClick: () => void): void {
  const button = el("button", "gitless-logs-button gitless-logs-load-more", "Load more");
  button.type = "button";
  button.addEventListener("click", onClick);
  container.append(button);
}

export function renderEntryRows(container: HTMLElement, entries: readonly LogEntry[]): void {
  const list = el("ol", "gitless-log-entries");
  list.setAttribute("aria-label", "Sync log entries");
  for (const entry of entries) list.append(entryRow(entry));
  container.replaceChildren(list);
}

function badges(session: LogSession): HTMLElement[] {
  const result: HTMLElement[] = [];
  if (session.counts.warn > 0) result.push(el("span", "gitless-logs-badge is-warn", `${session.counts.warn} WARN`));
  if (session.counts.error > 0) result.push(el("span", "gitless-logs-badge is-error", `${session.counts.error} ERROR`));
  return result;
}

function entryRow(entry: LogEntry): HTMLElement {
  const row = el("li", `gitless-log-entry is-${levelGroup(entry.level)}`);
  const time = el("span", "gitless-log-entry-time", formatClock(entry));
  time.title = entry.timestamp;
  const body = el("div", "gitless-log-entry-body");
  body.append(entry.hasAdditionalData ? expandableMessage(row, entry) : el("span", "gitless-log-entry-message", entry.message));
  row.append(time, body, el("span", "gitless-log-entry-level", entry.level));
  return row;
}

/** Message with a collapsed one-line preview of additional data; the whole row toggles it. */
function expandableMessage(row: HTMLElement, entry: LogEntry): HTMLElement {
  const toggle = el("button", "gitless-log-entry-toggle");
  toggle.type = "button";
  toggle.append(el("span", "gitless-log-entry-message", entry.message));
  const preview = el("div", "gitless-log-entry-preview", previewText(entry.additionalData));
  const details = el("pre", "gitless-log-entry-data");
  details.append(...highlightedJson(entry.additionalData));
  const detailsId = `gitless-log-data-${entry.index}`;
  details.id = detailsId;
  toggle.setAttribute("aria-controls", detailsId);
  setExpanded(false);

  function setExpanded(expanded: boolean): void {
    toggle.setAttribute("aria-expanded", String(expanded));
    preview.hidden = expanded;
    details.hidden = !expanded;
  }

  row.classList.add("is-expandable");
  row.addEventListener("click", (event) => {
    if (event.target instanceof Node && details.contains(event.target)) return;
    if (window.getSelection()?.toString()) return;
    setExpanded(details.hidden);
  });

  const container = el("div", "gitless-log-entry-message-block");
  container.append(toggle, preview, details);
  return container;
}

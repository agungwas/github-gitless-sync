import { App, Modal, Notice, Platform } from "obsidian";
import { copyToClipboard } from "../utils";
import { el } from "./logs-viewer/dom";
import { type LevelGroup, type LogEntry, parseLogEntries } from "./logs-viewer/entries";
import { type LevelChoice, createSearchBox, nextLevels, renderLevelChips, type SearchBox } from "./logs-viewer/controls";
import { EMPTY_QUERY, type LogQuery, copyText, copyTextForSessions, filterSessions, visibleEntries } from "./logs-viewer/filters";
import { formatSessionTitle, listCopyLabel } from "./logs-viewer/format";
import { renderEntryRows, renderLoadMore, renderSessionRows, renderStatus } from "./logs-viewer/render";
import { groupSessions, type LogSession } from "./logs-viewer/sessions";

const PAGE_SIZE = 50;
const CLEAN_CONFIRM_MS = 2000;
const CLEAN_DOUBLE_TAP_MS = 300;
/** Window width from which the list and the session are shown side by side. */
const TWO_COLUMN_MIN_WIDTH = 700;
const EMPTY_TEXT = "No logs recorded yet. Enable logging in settings to record sync activity.";
const NO_MATCH_TEXT = "No matching logs";

type LoadState = "loading" | "ready" | "failed";
type NarrowPage = "list" | "session";

interface Refs {
  readonly root: HTMLElement;
  readonly listHeading: HTMLElement;
  readonly backButton: HTMLButtonElement;
  readonly listPage: HTMLElement;
  readonly sessionPage: HTMLElement;
  readonly listSearch: SearchBox;
  readonly sessionSearch: SearchBox;
  readonly listChips: HTMLElement;
  readonly listBody: HTMLElement;
  readonly cleanButton: HTMLButtonElement;
  readonly listCopyButton: HTMLButtonElement;
  readonly sessionTitle: HTMLElement;
  readonly sessionChips: HTMLElement;
  readonly sessionBody: HTMLElement;
  readonly newerButton: HTMLButtonElement;
  readonly olderButton: HTMLButtonElement;
  readonly sessionCopyButton: HTMLButtonElement;
}

/** Log viewer: sessions list and session page. A narrow window shows one page at a time, a wide one both. */
export default class LogsModal extends Modal {
  private refs: Refs | null = null;
  private isWide = false;
  private loadGeneration = 0;
  private state: LoadState = "loading";
  private loadError = "";
  private entries: LogEntry[] = [];
  private sessions: LogSession[] = [];
  private listQuery: LogQuery = EMPTY_QUERY;
  private sessionQuery: LogQuery = EMPTY_QUERY;
  private listLimit = PAGE_SIZE;
  private selectedId: string | null = null;
  private page: NarrowPage = "list";
  private cleanBusy = false;
  private cleanArmedAt: number | null = null;
  private cleanTimer: number | undefined;

  constructor(
    app: App,
    private readonly readLogs: () => Promise<string>,
    private readonly clearLogs: () => Promise<void>,
  ) {
    super(app);
  }

  onOpen(): void {
    this.isWide = window.innerWidth >= TWO_COLUMN_MIN_WIDTH;
    this.modalEl.classList.add("gitless-logs-modal");
    window.addEventListener("resize", this.onResize);
    this.setTitle("Gitless logs");
    this.listQuery = EMPTY_QUERY;
    this.sessionQuery = EMPTY_QUERY;
    this.listLimit = PAGE_SIZE;
    this.selectedId = null;
    this.page = "list";
    this.cleanBusy = false;
    this.disarmClean();
    this.buildDom();
    void this.load();
  }

  onClose(): void {
    window.removeEventListener("resize", this.onResize);
    this.loadGeneration++;
    this.refs?.listSearch.cancel();
    this.refs?.sessionSearch.cancel();
    this.disarmClean();
    this.refs = null;
    this.entries = [];
    this.sessions = [];
    this.contentEl.replaceChildren();
  }

  private readonly onResize = (): void => {
    const isWide = window.innerWidth >= TWO_COLUMN_MIN_WIDTH;
    if (isWide === this.isWide) return;
    this.isWide = isWide;
    this.render();
  };

  private buildDom(): void {
    const root = el("div", "gitless-logs");
    const sessionHeading = el("h3", "gitless-logs-title");
    const listHeading = el("h3", "gitless-logs-title", "Sessions");
    const backButton = this.backButton();

    const listPage = el("section", "gitless-logs-page gitless-logs-list-page");
    listPage.setAttribute("aria-label", "Sessions");
    const listHeader = el("header", "gitless-logs-page-header");
    listHeader.append(listHeading);
    // On desktop the modal has its own close button
    if (Platform.isMobile) listHeader.append(this.closeButton());
    const listSearch = createSearchBox("Search all sessions", "Search all sessions…", (value) => {
      this.listQuery = { ...this.listQuery, search: value };
      this.listLimit = PAGE_SIZE;
      this.render();
    });
    const listChips = el("div", "gitless-logs-chips");
    const listBody = el("div", "gitless-logs-body");
    const cleanButton = this.button("Clean", "gitless-logs-button gitless-logs-clean", () => this.onCleanClick());
    const listCopyButton = this.button("Copy", "gitless-logs-button gitless-logs-copy", () => this.copy(this.listCopyText()));
    const listFooter = el("footer", "gitless-logs-footer");
    listFooter.append(cleanButton, listCopyButton);
    listPage.append(listHeader, listSearch.element, listChips, listBody, listFooter);

    const sessionPage = el("section", "gitless-logs-page gitless-logs-session-page");
    sessionPage.setAttribute("aria-label", "Session");
    const sessionHeader = el("header", "gitless-logs-page-header");
    sessionHeader.append(backButton, sessionHeading);
    if (Platform.isMobile) sessionHeader.append(this.closeButton());
    const sessionSearch = createSearchBox("Search in this session", "Search in this session…", (value) => {
      this.sessionQuery = { ...this.sessionQuery, search: value };
      this.render();
    });
    const sessionChips = el("div", "gitless-logs-chips");
    const sessionBody = el("div", "gitless-logs-body");
    const olderButton = this.button("‹ Older", "gitless-logs-button", () => this.moveSelection(1));
    const newerButton = this.button("Newer ›", "gitless-logs-button", () => this.moveSelection(-1));
    const sessionCopyButton = this.button("Copy session", "gitless-logs-button gitless-logs-copy", () => this.copy(this.sessionCopyText()));
    const sessionFooter = el("footer", "gitless-logs-footer");
    sessionFooter.append(olderButton, newerButton, sessionCopyButton);
    sessionPage.append(sessionHeader, sessionSearch.element, sessionChips, sessionBody, sessionFooter);

    root.append(listPage, sessionPage);
    this.contentEl.replaceChildren(root);
    this.refs = {
      root, listHeading, backButton, listPage, sessionPage, listSearch, sessionSearch, listChips, listBody, cleanButton, listCopyButton,
      sessionTitle: sessionHeading, sessionChips, sessionBody, newerButton, olderButton, sessionCopyButton,
    };
    this.render();
  }

  private button(text: string, className: string, onClick: () => void): HTMLButtonElement {
    const button = el("button", className, text);
    button.type = "button";
    button.addEventListener("click", onClick);
    return button;
  }

  private closeButton(): HTMLButtonElement {
    return this.button("Close", "gitless-logs-button gitless-logs-close", () => this.close());
  }

  private backButton(): HTMLButtonElement {
    return this.button("‹ Back", "gitless-logs-button gitless-logs-back", () => {
      this.page = "list";
      this.render();
    });
  }

  private async load(): Promise<void> {
    const generation = ++this.loadGeneration;
    this.state = "loading";
    this.render();
    try {
      const logs = await this.readLogs();
      if (generation !== this.loadGeneration) return;
      this.setLogs(logs);
    } catch (error) {
      if (generation !== this.loadGeneration) return;
      this.entries = [];
      this.sessions = [];
      this.loadError = `Could not read logs: ${String(error)}`;
      this.state = "failed";
    } finally {
      if (generation === this.loadGeneration) this.render();
    }
  }

  private setLogs(text: string): void {
    this.entries = parseLogEntries(text);
    this.sessions = groupSessions(this.entries);
    this.loadError = "";
    this.state = "ready";
    this.selectedId = null;
  }

  private render(): void {
    const refs = this.refs;
    if (!refs) return;
    const visible = filterSessions(this.sessions, this.listQuery);
    if (this.isWide) this.keepSelectionVisible(visible);
    this.renderList(refs, visible);
    this.renderSession(refs, visible);
    refs.root.classList.toggle("is-wide", this.isWide);
    refs.root.classList.toggle("is-narrow", !this.isWide);
    refs.listHeading.hidden = !this.isWide;
    refs.backButton.hidden = this.isWide;
    refs.listPage.hidden = !this.isWide && this.page !== "list";
    refs.sessionPage.hidden = !this.isWide && this.page !== "session";
  }

  private renderList(refs: Refs, visible: LogSession[]): void {
    renderLevelChips(refs.listChips, this.listQuery.levels, null, (choice) => this.setLevels("list", choice));
    const shown = visible.slice(0, this.listLimit);
    this.renderStateOr(refs.listBody, visible.length, NO_MATCH_TEXT, () => {
      renderSessionRows(refs.listBody, shown, this.isWide ? this.selectedId : null, (id) => this.openSession(id));
      if (visible.length > shown.length) {
        renderLoadMore(refs.listBody, () => {
          this.listLimit += PAGE_SIZE;
          this.render();
        });
      }
    });
    refs.cleanButton.disabled = this.state === "loading" || this.cleanBusy;
    refs.cleanButton.classList.toggle("is-armed", this.cleanArmedAt !== null);
    refs.listCopyButton.textContent = listCopyLabel(this.listQuery, visible.length);
    refs.listCopyButton.disabled = this.state !== "ready" || this.cleanBusy || visible.length === 0;
  }

  private renderSession(refs: Refs, visible: LogSession[]): void {
    const session = this.sessions.find((item) => item.id === this.selectedId) ?? null;
    const entries = session ? visibleEntries(session, this.sessionQuery) : [];
    refs.sessionTitle.textContent = session ? formatSessionTitle(session) : "";
    renderLevelChips(refs.sessionChips, this.sessionQuery.levels, session?.counts ?? null, (choice) => this.setLevels("session", choice));

    this.renderStateOr(refs.sessionBody, entries.length, NO_MATCH_TEXT, () => renderEntryRows(refs.sessionBody, entries));

    const position = visible.findIndex((item) => item.id === this.selectedId);
    refs.newerButton.disabled = position <= 0;
    refs.olderButton.disabled = position < 0 || position >= visible.length - 1;
    refs.sessionCopyButton.textContent = `Copy session (${entries.length})`;
    refs.sessionCopyButton.disabled = this.state !== "ready" || this.cleanBusy || entries.length === 0;
  }

  /** Shows loading, read failure, empty-log or no-match text; otherwise renders the content. */
  private renderStateOr(container: HTMLElement, count: number, noMatch: string, renderContent: () => void): void {
    if (this.state === "loading") renderStatus(container, "Loading logs...");
    else if (this.state === "failed") renderStatus(container, this.loadError);
    else if (this.entries.length === 0) renderStatus(container, EMPTY_TEXT);
    else if (count === 0) renderStatus(container, noMatch);
    else renderContent();
  }

  private keepSelectionVisible(visible: LogSession[]): void {
    if (visible.some((session) => session.id === this.selectedId)) return;
    this.selectedId = visible[0]?.id ?? null;
  }

  private openSession(id: string): void {
    this.selectedId = id;
    if (!this.isWide) this.page = "session";
    this.render();
  }

  private moveSelection(step: number): void {
    const visible = filterSessions(this.sessions, this.listQuery);
    const target = visible[visible.findIndex((item) => item.id === this.selectedId) + step];
    if (!target) return;
    this.selectedId = target.id;
    this.render();
  }

  private setLevels(which: "list" | "session", choice: LevelChoice): void {
    if (which === "list") {
      this.listQuery = { ...this.listQuery, levels: nextLevels(this.listQuery.levels, choice) };
      this.listLimit = PAGE_SIZE;
    } else {
      this.sessionQuery = { ...this.sessionQuery, levels: nextLevels(this.sessionQuery.levels, choice) };
    }
    this.render();
  }

  private listCopyText(): string {
    return copyTextForSessions(filterSessions(this.sessions, this.listQuery));
  }

  private sessionCopyText(): string {
    const session = this.sessions.find((item) => item.id === this.selectedId);
    return session ? copyText(visibleEntries(session, this.sessionQuery)) : "";
  }

  private async copy(text: string): Promise<void> {
    if (!text) return;
    try {
      await copyToClipboard(text);
      new Notice("Logs copied", 5000);
    } catch (error) {
      new Notice(`Failed copying logs: ${String(error)}`, 10000);
    }
  }

  /** First tap arms; a second tap 300 ms or more later, within 2 s, deletes. */
  private onCleanClick(): void {
    if (this.cleanBusy) return;
    const now = Date.now();
    if (this.cleanArmedAt === null) return this.armClean(now);
    const elapsed = now - this.cleanArmedAt;
    if (elapsed < CLEAN_DOUBLE_TAP_MS) return;
    if (elapsed > CLEAN_CONFIRM_MS) return this.armClean(now);
    this.disarmClean();
    void this.clean();
  }

  private armClean(now: number): void {
    this.cleanArmedAt = now;
    window.clearTimeout(this.cleanTimer);
    this.cleanTimer = window.setTimeout(() => this.disarmClean(), CLEAN_CONFIRM_MS);
    new Notice("Tap Clean again to delete all logs", CLEAN_CONFIRM_MS);
    this.render();
  }

  private disarmClean(): void {
    this.cleanArmedAt = null;
    window.clearTimeout(this.cleanTimer);
    this.cleanTimer = undefined;
    this.render();
  }

  private async clean(): Promise<void> {
    const generation = ++this.loadGeneration;
    this.cleanBusy = true;
    this.render();
    try {
      await this.clearLogs();
      if (generation !== this.loadGeneration) return;
      this.setLogs("");
      new Notice("Logs cleaned", 5000);
    } catch (error) {
      if (generation !== this.loadGeneration) return;
      new Notice(`Failed cleaning logs: ${String(error)}`, 10000);
    } finally {
      if (generation === this.loadGeneration) {
        this.cleanBusy = false;
        this.render();
      }
    }
  }
}

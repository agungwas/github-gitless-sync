export interface GitHubSyncSettings {
  firstSync: boolean;
  githubToken: string;
  githubOwner: string;
  githubRepo: string;
  githubBranch: string;
  syncStrategy: "manual" | "interval";
  syncInterval: number;
  syncOnStartup: boolean;
  syncConfigDir: boolean;
  syncCommunityPlugins: boolean;
  excludePatterns: string[];
  includePatterns: string[];
  conflictHandling: "overwriteLocal" | "ask" | "overwriteRemote";
  conflictViewMode: "default" | "unified" | "split";
  // Seconds the conflicts view waits after the last conflict is resolved
  // before closing itself. 0 closes it immediately.
  conflictsAutoCloseDelay: number;
  // Unchanged lines kept visible around each difference in the conflicts view
  conflictContextLines: number;
  showStatusBarItem: boolean;
  showSyncRibbonButton: boolean;
  showConflictsRibbonButton: boolean;
  enableLogging: boolean;
  syncOnWindowFocus: boolean;
  syncOnWindowBlur: boolean;
  // Days a deleted-file row stays in sync metadata before it is pruned.
  tombstoneRetentionDays: number;
}

export const DEFAULT_SETTINGS: GitHubSyncSettings = {
  firstSync: true,
  githubToken: "",
  githubOwner: "",
  githubRepo: "",
  githubBranch: "main",
  syncStrategy: "manual",
  syncInterval: 1,
  syncOnStartup: false,
  syncConfigDir: false,
  syncCommunityPlugins: false,
  excludePatterns: [],
  includePatterns: [],
  conflictHandling: "ask",
  conflictViewMode: "default",
  conflictsAutoCloseDelay: 3,
  conflictContextLines: 3,
  showStatusBarItem: true,
  showSyncRibbonButton: true,
  showConflictsRibbonButton: true,
  enableLogging: false,
  syncOnWindowFocus: false,
  syncOnWindowBlur: false,
  tombstoneRetentionDays: 30,
};

const COMMIT_TEMPLATE_KEY = "gitless-commit-message-template";
const COMMIT_TEMPLATE_DEFAULT = "Sync at {YYYY-MM-DD HH:mm}";

export function getCommitMessageTemplate(): string {
  return localStorage.getItem(COMMIT_TEMPLATE_KEY) ?? COMMIT_TEMPLATE_DEFAULT;
}

export function setCommitMessageTemplate(value: string): void {
  localStorage.setItem(COMMIT_TEMPLATE_KEY, value || COMMIT_TEMPLATE_DEFAULT);
}

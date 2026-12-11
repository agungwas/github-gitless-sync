import { el } from "./dom";
import { type LevelGroup } from "./entries";

/** A level chip. `null` is the "All" chip. */
export type LevelChoice = LevelGroup | null;

export const SEARCH_DEBOUNCE_MS = 200;

const CHOICES: ReadonlyArray<{ readonly key: LevelChoice; readonly label: string }> = [
  { key: null, label: "All" },
  { key: "info", label: "Info" },
  { key: "warn", label: "Warn" },
  { key: "error", label: "Error" },
];

/** Multi-select: toggles one level. "All" clears the selection. */
export function nextLevels(current: ReadonlySet<LevelGroup>, choice: LevelChoice): Set<LevelGroup> {
  if (choice === null) return new Set();
  const next = new Set(current);
  if (next.has(choice)) next.delete(choice);
  else next.add(choice);
  return next;
}

export function renderLevelChips(
  container: HTMLElement,
  levels: ReadonlySet<LevelGroup>,
  counts: Readonly<Record<LevelGroup, number>> | null,
  onSelect: (choice: LevelChoice) => void,
): void {
  container.replaceChildren();
  for (const { key, label } of CHOICES) {
    const active = key === null ? levels.size === 0 : levels.has(key);
    const text = counts && key !== null ? `${label} · ${counts[key]}` : label;
    const chip = el("button", "gitless-logs-chip", text);
    chip.type = "button";
    chip.classList.toggle("is-active", active);
    chip.setAttribute("aria-pressed", String(active));
    chip.addEventListener("click", () => onSelect(key));
    container.append(chip);
  }
}

export interface SearchBox {
  readonly element: HTMLElement;
  cancel(): void;
}

/** Search input that reports its value after a short pause in typing. */
export function createSearchBox(label: string, placeholder: string, onSearch: (value: string) => void): SearchBox {
  const wrapper = el("div", "gitless-logs-search");
  const input = el("input");
  input.type = "search";
  input.placeholder = placeholder;
  input.setAttribute("aria-label", label);
  wrapper.append(input);

  let timer: number | undefined;
  const cancel = () => window.clearTimeout(timer);
  input.addEventListener("input", () => {
    cancel();
    timer = window.setTimeout(() => onSearch(input.value), SEARCH_DEBOUNCE_MS);
  });
  return { element: wrapper, cancel };
}

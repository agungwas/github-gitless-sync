import { WidgetType } from "@codemirror/view";

/// What the widgets of one block show. Enabled states come from `resolved`.
export interface BlockState {
  id: number;
  // Remote and local lines of the block (a pair), or only one side
  pair: boolean;
  resolved: boolean;
  remoteLeft: boolean;
  localLeft: boolean;
}

export interface BlockActions {
  resetConflict: () => void;
  // Accept both (pair) or Accept (single): keeps the unresolved lines
  keep: () => void;
  // Discard both (pair) or Discard (single): removes the unresolved lines
  discard: () => void;
  // Side headers of a pair
  acceptRemote: () => void;
  acceptLocal: () => void;
}

const element = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  return node;
};

const actionButton = (
  label: string,
  enabled: boolean,
  onClick: () => void,
): HTMLButtonElement => {
  const button = element("button", "gitless-conflict-action");
  button.type = "button";
  button.textContent = label;
  button.disabled = !enabled;
  button.addEventListener("click", onClick);
  return button;
};

/// Bar with the block's actions. Reset conflict is enabled once the block is
/// resolved, the other two while it is unresolved.
const actionBar = (block: BlockState, actions: BlockActions): HTMLElement => {
  const bar = element("div", "gitless-conflict-actions");
  const row = bar.appendChild(element("div", "gitless-conflict-actions-row"));
  const items: [string, boolean, () => void][] = [
    ["Reset conflict", block.resolved, actions.resetConflict],
    [block.pair ? "Accept both" : "Accept", !block.resolved, actions.keep],
    [block.pair ? "Discard both" : "Discard", !block.resolved, actions.discard],
  ];
  items.forEach(([label, enabled, onClick], index) => {
    if (index > 0) {
      const divider = row.appendChild(element("span", "gitless-action-divider"));
      divider.setAttribute("aria-hidden", "true");
      divider.textContent = "|";
    }
    row.appendChild(actionButton(label, enabled, onClick));
  });
  return bar;
};

/// Side header of a pair, a full width button
const sideButton = (
  label: string,
  source: "remote" | "local",
  onClick: () => void,
): HTMLButtonElement => {
  const button = element("button", `gitless-side-header gitless-side-header-${source}`);
  button.type = "button";
  button.textContent = label;
  button.addEventListener("click", onClick);
  return button;
};

/// Plain label of a block with one side
const sideLabel = (text: string, source: "remote" | "local"): HTMLElement => {
  const label = element("div", `gitless-conflict-label gitless-conflict-label-${source}`);
  label.textContent = text;
  return label;
};

const blockRoot = (id: number, className: string): HTMLElement => {
  const root = element("div", className);
  root.dataset.block = String(id);
  return root;
};

/// Above the block: the bar, then the remote header of a pair (or the label of
/// a single side)
export class BlockTopWidget extends WidgetType {
  constructor(
    readonly block: BlockState,
    readonly actions: BlockActions,
  ) {
    super();
  }

  toDOM(): HTMLElement {
    const root = blockRoot(this.block.id, "gitless-conflict-top");
    root.appendChild(actionBar(this.block, this.actions));
    if (this.block.remoteLeft) {
      root.appendChild(
        this.block.pair
          ? sideButton("Accept remote (above)", "remote", this.actions.acceptRemote)
          : sideLabel("Remote", "remote"),
      );
    }
    if (this.block.localLeft && !this.block.pair) {
      root.appendChild(sideLabel("Local", "local"));
    }
    return root;
  }
}

/// Below the local side of a pair: the local header
export class BlockFooterWidget extends WidgetType {
  constructor(
    readonly block: BlockState,
    readonly actions: BlockActions,
  ) {
    super();
  }

  toDOM(): HTMLElement {
    const root = blockRoot(this.block.id, "gitless-conflict-footer");
    root.appendChild(
      sideButton("Accept local (below)", "local", this.actions.acceptLocal),
    );
    return root;
  }
}

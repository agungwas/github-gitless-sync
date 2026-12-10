import { EditorView, WidgetType } from "@codemirror/view";

import { REVEAL_LINE_COUNT } from "./collapse";

export interface CollapsedWidgetProps {
  id: number;
  hiddenLines: number;
  // Omit a reveal callback to hide its button, e.g. at the document start/end.
  onRevealTop?: (view: EditorView) => void;
  onRevealBottom?: (view: EditorView) => void;
  onShowAll: (view: EditorView) => void;
}

/// Placeholder row drawn in place of a collapsed run of unchanged lines.
export class CollapsedWidget extends WidgetType {
  constructor(readonly props: CollapsedWidgetProps) {
    super();
  }

  eq(other: CollapsedWidget): boolean {
    return (
      other.props.id === this.props.id &&
      other.props.hiddenLines === this.props.hiddenLines &&
      !other.props.onRevealTop === !this.props.onRevealTop &&
      !other.props.onRevealBottom === !this.props.onRevealBottom
    );
  }

  toDOM(view: EditorView): HTMLElement {
    const { hiddenLines, onRevealTop, onRevealBottom, onShowAll } = this.props;
    const row = document.createElement("div");
    row.classList.add("gitless-collapsed-lines");

    // The row is as wide as the longest line, the content stays on screen
    const content = row.appendChild(document.createElement("div"));
    content.classList.add("gitless-collapsed-lines-content");

    const label = content.appendChild(document.createElement("span"));
    label.textContent = `${hiddenLines} hidden ${hiddenLines === 1 ? "line" : "lines"}`;

    const links = content.appendChild(document.createElement("div"));
    links.classList.add("gitless-collapsed-lines-links");

    // The aria-label keeps the full action name, the text is the short link
    const buttons: [string, string, ((view: EditorView) => void) | undefined][] = [
      [`↑ ${REVEAL_LINE_COUNT}`, `Show ${REVEAL_LINE_COUNT} below`, onRevealBottom],
      [`↓ ${REVEAL_LINE_COUNT}`, `Show ${REVEAL_LINE_COUNT} above`, onRevealTop],
      ["All", "Show all", onShowAll],
    ];
    for (const [text, ariaLabel, onClick] of buttons) {
      if (!onClick) continue;
      const button = links.appendChild(document.createElement("button"));
      button.type = "button";
      button.textContent = text;
      button.setAttribute("aria-label", ariaLabel);
      button.addEventListener("click", () => onClick(view));
    }
    return row;
  }
}

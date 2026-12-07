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

    const label = row.appendChild(document.createElement("span"));
    label.textContent = `${hiddenLines} hidden ${hiddenLines === 1 ? "line" : "lines"}`;

    const buttons: [string, ((view: EditorView) => void) | undefined][] = [
      [`Show ${REVEAL_LINE_COUNT} above`, onRevealTop],
      [`Show ${REVEAL_LINE_COUNT} below`, onRevealBottom],
      ["Show all", onShowAll],
    ];
    for (const [text, onClick] of buttons) {
      if (!onClick) continue;
      const button = row.appendChild(document.createElement("button"));
      button.type = "button";
      button.textContent = text;
      button.addEventListener("click", () => onClick(view));
    }
    return row;
  }
}

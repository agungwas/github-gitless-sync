import { Range, RangeSetBuilder, StateField } from "@uiw/react-codemirror";
import type { TransactionSpec, Text } from "@codemirror/state";
import { Decoration, EditorView } from "@codemirror/view";

import { OriginalBlock, resetBlockSpec } from "./block-reset";
import {
  BlockActions,
  BlockFooterWidget,
  BlockState,
  BlockTopWidget,
} from "./block-widgets";
import { UpdateRangesEffect } from "./ranges-state-field";

/// Create a line decoration for CodeMirror editor that highlights
/// the ranges set by the ranges state field to show where the text comes from.
/// Text coming from remote is blue and local is teal. The first local line of a
/// block that starts with remote lines gets a divider between the two sides.
export const createLineDecorations = (
  rangesStateField: StateField<ConflictRange[]>,
) => {
  return EditorView.decorations.compute(["doc", rangesStateField], (state) => {
    const ranges = state.field(rangesStateField);
    const builder = new RangeSetBuilder<Decoration>();

    ranges.forEach((range, index) => {
      // Guard: skip ranges whose positions exceed the current document length.
      // This can happen if extensions are reconfigured after the document has
      // been modified, producing stale positions from a longer document.
      if (range.source === "both") {
        return;
      }
      if (range.from > state.doc.length || range.to > state.doc.length) {
        return;
      }
      const sourceClass =
        range.source === "remote" ? "cm-deletedLine" : "cm-addedLine";
      const previous = ranges[index - 1];
      const dividerAbove =
        range.source === "local" &&
        previous?.source === "remote" &&
        previous.block === range.block;
      const startLine = state.doc.lineAt(range.from);
      const endLine = state.doc.lineAt(range.to);
      for (let i = 0; i <= endLine.number - startLine.number; i += 1) {
        const line = state.doc.line(startLine.number + i);
        const divider = dividerAbove && i === 0 ? " gitless-side-divider" : "";
        builder.add(
          line.from,
          line.from,
          Decoration.line({ class: sourceClass + divider }),
        );
      }
    });

    return builder.finish();
  });
};

function dispatchPreservingScroll(view: EditorView, tr: TransactionSpec) {
  const outerScroller = view.dom.closest(
    ".gitless-conflict-scroll",
  ) as HTMLElement | null;
  const savedTop = outerScroller?.scrollTop ?? 0;
  view.dispatch(tr);
  if (outerScroller) {
    requestAnimationFrame(() => {
      outerScroller.scrollTop = savedTop;
    });
  }
}

/// Document span that removes the lines of the ranges from `first` to `last`,
/// with their line breaks. The span is taken from document lines, so a shared
/// blank line next to the removed lines is never part of it. A span at the end
/// of the document takes the line break before the removed lines instead.
const discardSpan = (
  doc: Text,
  ranges: ConflictRange[],
  first: number,
  last: number,
): { from: number; to: number } => {
  const firstLine = doc.lineAt(ranges[first].from).number;
  const lastLine = doc.lineAt(ranges[last].to).number;
  if (lastLine < doc.lines) {
    return { from: doc.line(firstLine).from, to: doc.line(lastLine + 1).from };
  }
  return {
    from: Math.max(doc.line(firstLine).from - 1, 0),
    to: doc.line(lastLine).to,
  };
};

/// Create the block widgets: the bar with the actions, the side headers, and
/// the footer. Every block has its widgets at its place, before and after
/// resolution. Only their enabled state and their side headers change.
export const createResolutionDecorations = (
  rangesStateField: StateField<ConflictRange[]>,
  getView: () => EditorView,
  blocks: OriginalBlock[],
) => {
  return EditorView.decorations.compute(
    [rangesStateField],
    (state) => {
      const doc = state.doc;
      const ranges = state.field(rangesStateField);
      const widgets: Range<Decoration>[] = [];

      for (const block of blocks) {
        const own = ranges.flatMap((range, index) =>
          range.block === block.id ? [index] : [],
        );
        const unresolved = own.filter(
          (index) => ranges[index].source !== "both",
        );
        const remote = unresolved.filter((i) => ranges[i].source === "remote");
        const local = unresolved.filter((i) => ranges[i].source === "local");
        const pair =
          block.lines.some((line) => line.source === "remote") &&
          block.lines.some((line) => line.source === "local");
        const blockState: BlockState = {
          id: block.id,
          pair,
          resolved: unresolved.length === 0,
          remoteLeft: remote.length > 0,
          localLeft: local.length > 0,
        };

        const apply = (spec: TransactionSpec) =>
          dispatchPreservingScroll(getView(), spec);
        const keepAll = (indexes: number[]) =>
          indexes.map((index) =>
            UpdateRangesEffect.of({ index, newSource: "both" }),
          );
        const removeAll = (indexes: number[]) =>
          indexes.map((index) => UpdateRangesEffect.of({ index }));

        const actions: BlockActions = {
          resetConflict: () => apply(resetBlockSpec(doc, ranges, block)),
          keep: () => apply({ effects: keepAll(unresolved) }),
          discard: () =>
            apply({
              changes: discardSpan(
                doc,
                ranges,
                unresolved[0],
                unresolved[unresolved.length - 1],
              ),
              effects: removeAll(unresolved),
            }),
          acceptRemote: () =>
            apply({
              changes: discardSpan(doc, ranges, local[0], local[local.length - 1]),
              effects: [...keepAll(remote), ...removeAll(local)],
            }),
          acceptLocal: () =>
            apply({
              changes: discardSpan(doc, ranges, remote[0], remote[remote.length - 1]),
              effects: [...keepAll(local), ...removeAll(remote)],
            }),
        };

        // The block's place: its first range, or where it was when all of its
        // lines were discarded (before the next group, or at the end)
        let at: number;
        let side: -1 | 1 = -1;
        if (own.length > 0) {
          at = ranges[own[0]].from;
        } else {
          const next = ranges.findIndex((range) => range.key > block.key);
          if (next >= 0) {
            at = ranges[next].from;
          } else {
            at = doc.length;
            side = 1;
          }
        }
        widgets.push(
          Decoration.widget({
            widget: new BlockTopWidget(blockState, actions),
            side,
            block: true,
          }).range(at),
        );

        if (pair && local.length > 0) {
          widgets.push(
            Decoration.widget({
              widget: new BlockFooterWidget(blockState, actions),
              side: 1,
              block: true,
            }).range(ranges[local[local.length - 1]].to),
          );
        }
      }

      return Decoration.set(widgets, true);
    },
  );
};

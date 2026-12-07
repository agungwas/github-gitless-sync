import { StateEffect, StateField } from "@uiw/react-codemirror";
import { Decoration, EditorView } from "@codemirror/view";

import {
  LineRegion,
  REVEAL_LINE_COUNT,
  revealFromBottom,
  revealFromTop,
} from "./collapse";
import { CollapsedWidget } from "./collapsed-widget";

/// A hidden run of whole lines. `from` is the start of the first hidden line
/// and `to` the end of the last one. `id` is the index of the region in the
/// initial list and never changes.
export interface CollapsedRange {
  id: number;
  from: number;
  to: number;
}

export type RevealOperation = {
  id: number;
  direction: "top" | "bottom" | "all";
};

export const RevealCollapsedEffect = StateEffect.define<RevealOperation>();

/// Create the state field that hides unchanged lines. It only adds
/// decorations, the document text is never modified.
export const createCollapseStateField = (
  initialRegions: LineRegion[],
): StateField<CollapsedRange[]> => {
  return StateField.define<CollapsedRange[]>({
    // A region past the end is possible while the editor still holds the
    // previous text during a rebuild; skip it instead of throwing.
    create: (state) =>
      initialRegions.flatMap((region, id) =>
        region.end - 1 > state.doc.lines
          ? []
          : [
              {
                id,
                from: state.doc.line(region.start).from,
                to: state.doc.line(region.end - 1).to,
              },
            ],
      ),
    update: (ranges, tr) => {
      let newRanges = ranges;
      if (tr.docChanged) {
        // An edit reaching a hidden run reveals it, so the user never
        // changes text they can't see.
        newRanges = newRanges.flatMap(({ id, from, to }) =>
          tr.changes.touchesRange(from, to)
            ? []
            : [{ id, from: tr.changes.mapPos(from), to: tr.changes.mapPos(to) }],
        );
      }
      for (const effect of tr.effects) {
        if (!effect.is(RevealCollapsedEffect)) continue;
        const { id, direction } = effect.value;
        newRanges = newRanges.flatMap((range) => {
          if (range.id !== id) return [range];
          if (direction === "all") return [];
          const reveal =
            direction === "top" ? revealFromTop : revealFromBottom;
          const lines = reveal(
            {
              start: tr.newDoc.lineAt(range.from).number,
              end: tr.newDoc.lineAt(range.to).number + 1,
            },
            REVEAL_LINE_COUNT,
          );
          return lines
            ? [
                {
                  id,
                  from: tr.newDoc.line(lines.start).from,
                  to: tr.newDoc.line(lines.end - 1).to,
                },
              ]
            : [];
        });
      }
      return newRanges;
    },
    // Block decorations must be provided directly by a state field.
    provide: (field) =>
      EditorView.decorations.compute([field], (state) =>
        Decoration.set(
          state.field(field).map(({ id, from, to }) => {
            const reveal =
              (direction: RevealOperation["direction"]) =>
              (view: EditorView) =>
                view.dispatch({
                  effects: RevealCollapsedEffect.of({ id, direction }),
                });
            return Decoration.replace({
              block: true,
              widget: new CollapsedWidget({
                id,
                hiddenLines:
                  state.doc.lineAt(to).number -
                  state.doc.lineAt(from).number +
                  1,
                onRevealTop: from > 0 ? reveal("top") : undefined,
                onRevealBottom:
                  to < state.doc.length ? reveal("bottom") : undefined,
                onShowAll: reveal("all"),
              }),
            }).range(from, to);
          }),
        ),
      ),
  });
};

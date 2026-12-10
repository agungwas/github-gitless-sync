import { EditorState, StateField, Text } from "@codemirror/state";
import { GutterMarker, gutter } from "@codemirror/view";

/// Line number of a unified document line in the remote and in the local
/// document. Null when the line doesn't exist on that side.
interface LineNumbers {
  remote: number | null;
  local: number | null;
}

const computeLineNumbers = (
  doc: Text,
  ranges: ConflictRange[],
): LineNumbers[] => {
  // Lines outside every range are shared by both sides
  const sources: ConflictRange["source"][] = Array.from(
    { length: doc.lines },
    () => "both",
  );
  for (const range of ranges) {
    const first = doc.lineAt(range.from).number;
    const last = doc.lineAt(range.to).number;
    for (let line = first; line <= last; line++) {
      sources[line - 1] = range.source;
    }
  }

  let remoteLine = 0;
  let localLine = 0;
  return sources.map((source) => {
    const onRemote = source !== "local";
    const onLocal = source !== "remote";
    if (onRemote) remoteLine++;
    if (onLocal) localLine++;
    return {
      remote: onRemote ? remoteLine : null,
      local: onLocal ? localLine : null,
    };
  });
};

// Computed from the view state, which is complete when the gutter asks for
// markers. Keyed on both the ranges and the document, since either changes the
// numbers.
const numbersCache = new WeakMap<
  ConflictRange[],
  { doc: Text; numbers: LineNumbers[] }
>();

const lineNumbersOf = (
  state: EditorState,
  rangesStateField: StateField<ConflictRange[]>,
): LineNumbers[] => {
  const ranges = state.field(rangesStateField);
  const cached = numbersCache.get(ranges);
  if (cached?.doc === state.doc) {
    return cached.numbers;
  }
  const numbers = computeLineNumbers(state.doc, ranges);
  numbersCache.set(ranges, { doc: state.doc, numbers });
  return numbers;
};

class LineNumberMarker extends GutterMarker {
  constructor(readonly number: number) {
    super();
  }

  eq(other: GutterMarker): boolean {
    return other instanceof LineNumberMarker && other.number === this.number;
  }

  toDOM(): Node {
    return document.createTextNode(String(this.number));
  }
}

/// Gutter with the line numbers of one side. The numbers follow each
/// resolution, since resolving removes lines from one side.
const createSideGutter = (
  rangesStateField: StateField<ConflictRange[]>,
  side: keyof LineNumbers,
) =>
  gutter({
    class: `gitless-gutter gitless-gutter-${side}`,
    // Keep a row for lines without a number on this side, so the rows line up
    renderEmptyElements: true,
    lineMarker: (view, line) => {
      const lineNumber = view.state.doc.lineAt(line.from).number;
      const number = lineNumbersOf(view.state, rangesStateField)[
        lineNumber - 1
      ]?.[side];
      return number === null || number === undefined
        ? null
        : new LineNumberMarker(number);
    },
    lineMarkerChange: (update) =>
      update.docChanged ||
      update.startState.field(rangesStateField) !==
        update.state.field(rangesStateField),
  });

/// Two gutters: remote line numbers, then local line numbers.
export const createLineNumberGutters = (
  rangesStateField: StateField<ConflictRange[]>,
) => [
  createSideGutter(rangesStateField, "remote"),
  createSideGutter(rangesStateField, "local"),
];

import type { Text } from "@codemirror/state";
import { StateEffect, StateField } from "@uiw/react-codemirror";

/// Possible transaction effects we can apply to the ranges state field
/// when it gets updated.
export type RangeUpdateOperation =
  | RangeChangeSourceOperation
  | RangeRemoveOperation;

export const UpdateRangesEffect = StateEffect.define<RangeUpdateOperation>();

export type RangeChangeSourceOperation = {
  index: number;
  newSource: "remote" | "local" | "both";
};

export type RangeRemoveOperation = {
  index: number;
};

/// Replaces the lines of one block with its original lines.
export interface ResetBlockOperation {
  block: number;
  key: number;
  // 1-based line where the block's lines start in the new document
  firstLine: number;
  // Lines of the old document that the reset replaces, 0 for an insert
  removeCount: number;
  // Source of each line the block gets back
  sources: ConflictRange["source"][];
}

export const ResetBlockEffect = StateEffect.define<ResetBlockOperation>();

type LineMeta = Pick<ConflictRange, "source" | "block" | "key" | "uncovered">;

const sameMeta = (a: LineMeta, b: LineMeta) =>
  a.source === b.source &&
  a.block === b.block &&
  a.key === b.key &&
  !!a.uncovered === !!b.uncovered;

/// Source, block and order of every line of the document. A line no range
/// claims is shared, so no line is ever lost.
const fillMetas = (
  lineCount: number,
  claimed: Map<number, LineMeta>,
): LineMeta[] => {
  let lastBlock = 0;
  const metas: LineMeta[] = [];
  for (let line = 1; line <= lineCount; line++) {
    const meta = claimed.get(line) ?? {
      source: "both",
      block: null,
      key: 2 * lastBlock + 1,
      uncovered: true,
    };
    if (meta.block !== null) {
      lastBlock = meta.block;
    }
    metas.push(meta);
  }
  return metas;
};

/// Metadata of every line of the document, from the ranges that cover it
const linesOf = (ranges: ConflictRange[], doc: Text): LineMeta[] => {
  const claimed = new Map<number, LineMeta>();
  for (const range of ranges) {
    const startLine = doc.lineAt(Math.min(range.from, doc.length)).number;
    const endLine = doc.lineAt(Math.min(range.to, doc.length)).number;
    for (let line = startLine; line <= endLine; line++) {
      if (!claimed.has(line)) {
        claimed.set(line, {
          source: range.source,
          block: range.block,
          key: range.key,
        });
      }
    }
  }
  return fillMetas(doc.lines, claimed);
};

/// Merges consecutive lines with the same metadata into ranges
const rangesFromLines = (metas: LineMeta[], doc: Text): ConflictRange[] => {
  const ranges: ConflictRange[] = [];
  metas.forEach((meta, index) => {
    const line = doc.line(index + 1);
    const last = ranges[ranges.length - 1];
    if (last && sameMeta(last, meta)) {
      last.to = line.to;
    } else {
      ranges.push({ from: line.from, to: line.to, ...meta });
    }
  });
  return ranges;
};

/// Ranges after a transaction that maps the old ranges through its changes.
/// Ranges removed by an index effect are dropped, the others keep their lines.
const mappedRanges = (
  ranges: ConflictRange[],
  tr: { changes: { mapPos: (pos: number, assoc?: number) => number }; newDoc: Text },
  rangeEffects: Map<number, RangeUpdateOperation>,
): ConflictRange[] => {
  const claimed = new Map<number, LineMeta>();
  const mapped: ConflictRange[] = [];
  ranges.forEach((range, index) => {
    const operation = rangeEffects.get(index);
    if (operation && !("newSource" in operation)) {
      return;
    }
    mapped.push({
      from: tr.changes.mapPos(range.from),
      to: tr.changes.mapPos(range.to, 1),
      source:
        operation && "newSource" in operation
          ? operation.newSource
          : range.source,
      block: range.block,
      key: range.key,
    });
  });

  // Leftmost range claims a line first
  mapped.sort((a, b) => a.from - b.from);
  for (const range of mapped) {
    const startLine = tr.newDoc.lineAt(Math.min(range.from, tr.newDoc.length)).number;
    const endLine = tr.newDoc.lineAt(Math.min(range.to, tr.newDoc.length)).number;
    for (let line = startLine; line <= endLine; line++) {
      if (!claimed.has(line)) {
        claimed.set(line, {
          source: range.source,
          block: range.block,
          key: range.key,
        });
      }
    }
  }
  return rangesFromLines(fillMetas(tr.newDoc.lines, claimed), tr.newDoc);
};

/// Ranges after a reset: the block's lines are replaced, every other line is
/// kept as it was. Lines outside the reset are never recomputed from positions.
const resetRanges = (
  ranges: ConflictRange[],
  oldDoc: Text,
  newDoc: Text,
  reset: ResetBlockOperation,
): ConflictRange[] => {
  const before = linesOf(ranges, oldDoc);
  const block = reset.sources.map((source) => ({
    source,
    block: reset.block,
    key: reset.key,
  }));
  const metas = [
    ...before.slice(0, reset.firstLine - 1),
    ...block,
    ...before.slice(reset.firstLine - 1 + reset.removeCount),
  ];
  if (metas.length !== newDoc.lines) {
    throw new Error(
      `Reset of block ${reset.block} left ${metas.length} lines, the document has ${newDoc.lines}`,
    );
  }
  return rangesFromLines(metas, newDoc);
};

/// Create the ranges state field that we can access and use to highlight and
/// resolve conflicts.
export const createRangesStateField = (
  initialRanges: ConflictRange[],
): StateField<ConflictRange[]> => {
  return StateField.define<ConflictRange[]>({
    create: (state) => {
      // Filter out any ranges whose positions exceed the current document
      // length. This guards against extensions being reconfigured after the
      // document has been modified (shorter), which would otherwise cause
      // lineAt() to throw with an out-of-bounds position.
      return initialRanges.filter(
        (r) => r.from <= state.doc.length && r.to <= state.doc.length,
      );
    },
    update: (ranges, tr) => {
      for (const effect of tr.effects) {
        if (effect.is(ResetBlockEffect)) {
          return resetRanges(ranges, tr.startState.doc, tr.newDoc, effect.value);
        }
      }

      const rangeEffects = tr.effects
        .filter((e) => e.is(UpdateRangesEffect))
        .reduce((acc, e) => {
          const operation = e.value as RangeUpdateOperation;
          acc.set(operation.index, operation);
          return acc;
        }, new Map<number, RangeUpdateOperation>());

      if (!tr.docChanged && rangeEffects.size === 0) {
        return ranges;
      }
      return mappedRanges(ranges, tr, rangeEffects);
    },
  });
};

/// Index of the first range of every unresolved conflict block. A block's
/// lines are one run, so the first unresolved line starts its block.
export const conflictBlockStarts = (ranges: ConflictRange[]): number[] =>
  ranges.flatMap((range, index) => {
    const unresolved = range.source === "remote" || range.source === "local";
    const startsBlock =
      index === 0 || ranges[index - 1].block !== range.block;
    return unresolved && range.block !== null && startsBlock ? [index] : [];
  });

/// Index of the block that Next (step 1) or Before (step -1) goes to, wrapping
/// around the ends. From no block yet, Next starts at the first block and
/// Before at the last one. Requires count > 0.
export const stepBlockIndex = (
  current: number,
  count: number,
  step: 1 | -1,
): number => {
  if (current < 0) {
    return step === 1 ? 0 : count - 1;
  }
  return (current + step + count) % count;
};

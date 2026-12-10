import type { ChangeSpec, StateEffect, Text } from "@codemirror/state";
import { ResetBlockEffect, ResetBlockOperation } from "./ranges-state-field";

/// One line of a block as it was when the file was opened
export interface OriginalLine {
  source: ConflictRange["source"];
  text: string;
}

/// A conflict block as it was when the file was opened
export interface OriginalBlock {
  id: number;
  key: number;
  lines: OriginalLine[];
}

/// The document change and the ranges effect that put a block back to its
/// original lines. Only the block's own lines change: they are replaced where
/// they are, or inserted at the block's place when every line was discarded.
export const resetBlockSpec = (
  doc: Text,
  ranges: ConflictRange[],
  block: OriginalBlock,
): { changes: ChangeSpec; effects: StateEffect<ResetBlockOperation> } => {
  const text = block.lines.map((line) => line.text).join("\n");
  const sources = block.lines.map((line) => line.source);
  const ownLines = ranges.filter((range) => range.block === block.id);

  if (ownLines.length > 0) {
    const firstLine = doc.lineAt(ownLines[0].from).number;
    const lastLine = doc.lineAt(ownLines[ownLines.length - 1].to).number;
    return {
      changes: {
        from: doc.line(firstLine).from,
        to: doc.line(lastLine).to,
        insert: text,
      },
      effects: ResetBlockEffect.of({
        block: block.id,
        key: block.key,
        firstLine,
        removeCount: lastLine - firstLine + 1,
        sources,
      }),
    };
  }

  const effect = (firstLine: number) =>
    ResetBlockEffect.of({
      block: block.id,
      key: block.key,
      firstLine,
      removeCount: 0,
      sources,
    });

  // Every line of the block was discarded: its place is before the first
  // range of a later group
  const nextIndex = ranges.findIndex((range) => range.key > block.key);
  if (nextIndex >= 0) {
    const line = doc.lineAt(ranges[nextIndex].from).number;
    return {
      changes: { from: doc.line(line).from, insert: `${text}\n` },
      effects: effect(line),
    };
  }

  // The block was at the end of the document. An empty document whose only
  // line is uncovered is the placeholder left after every line was discarded,
  // its one line is replaced. A real empty line is a shared line and stays.
  if (doc.length === 0 && ranges.every((range) => range.uncovered === true)) {
    return {
      changes: { from: 0, to: 0, insert: text },
      effects: ResetBlockEffect.of({
        block: block.id,
        key: block.key,
        firstLine: 1,
        removeCount: 1,
        sources,
      }),
    };
  }
  const lastLine = doc.lines;
  return {
    changes: { from: doc.line(lastLine).to, insert: `\n${text}` },
    effects: effect(lastLine + 1),
  };
};

/// A run of lines of one source, before blocks are assigned
export type SourceSpan = Pick<ConflictRange, "from" | "to" | "source">;

/// Assigns every run to a block: each run of remote or local lines, with the
/// local run right after a remote run, is one block. Shared runs take the
/// order of the block before them. Also collects each block's original lines.
export const assignBlocks = (
  spans: SourceSpan[],
  text: Text,
): { ranges: ConflictRange[]; blocks: OriginalBlock[] } => {
  let lastBlock = 0;
  let inBlock = false;
  const ranges: ConflictRange[] = [];
  const blocks: OriginalBlock[] = [];

  for (const span of spans) {
    if (span.source === "both") {
      inBlock = false;
      ranges.push({ ...span, block: null, key: 2 * lastBlock + 1 });
      continue;
    }
    if (!inBlock) {
      lastBlock += 1;
      inBlock = true;
      blocks.push({ id: lastBlock, key: 2 * lastBlock, lines: [] });
    }
    ranges.push({ ...span, block: lastBlock, key: 2 * lastBlock });
    const block = blocks[blocks.length - 1];
    const startLine = text.lineAt(span.from).number;
    const endLine = text.lineAt(span.to).number;
    for (let number = startLine; number <= endLine; number++) {
      block.lines.push({ source: span.source, text: text.line(number).text });
    }
  }
  return { ranges, blocks };
};

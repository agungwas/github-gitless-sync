import { DiffChunk } from "./diff";

// 1-based line numbers, end exclusive.
export interface LineRegion {
  start: number;
  end: number;
}

export interface CollapsedPair {
  left: LineRegion;
  right: LineRegion;
}

export const CONTEXT_LINES_DEFAULT = 3;
export const MINIMUM_HIDDEN_LINES = 3;
export const REVEAL_LINE_COUNT = 20;

// Hidden part of an unchanged run: context is kept only on the sides
// that touch a change.
function hideRun(
  run: LineRegion,
  changeAbove: boolean,
  changeBelow: boolean,
  context: number,
  minimumHidden: number,
): LineRegion | null {
  const start = run.start + (changeAbove ? context : 0);
  const end = run.end - (changeBelow ? context : 0);
  const length = end - start;
  return length > 0 && length >= minimumHidden ? { start, end } : null;
}

export function computeCollapsedRegions(
  changed: LineRegion[],
  totalLines: number,
  context: number,
  minimumHidden: number = MINIMUM_HIDDEN_LINES,
): LineRegion[] {
  const changes = changed
    .filter((region) => region.end > region.start)
    .sort((a, b) => a.start - b.start);
  if (changes.length === 0) return [];

  const hidden: LineRegion[] = [];
  let runStart = 1;
  // The extra empty region closes the run after the last change.
  const documentEnd = { start: totalLines + 1, end: totalLines + 1 };
  [...changes, documentEnd].forEach((change, index) => {
    const region = hideRun(
      { start: runStart, end: change.start },
      index > 0,
      index < changes.length,
      context,
      minimumHidden,
    );
    if (region) hidden.push(region);
    runStart = Math.max(runStart, change.end);
  });
  return hidden;
}

export function computeCollapsedPairs(
  chunks: DiffChunk[],
  leftTotalLines: number,
  rightTotalLines: number,
  context: number,
  minimumHidden: number = MINIMUM_HIDDEN_LINES,
): CollapsedPair[] {
  if (chunks.length === 0) return [];

  const pairs: CollapsedPair[] = [];
  let leftStart = 1;
  let rightStart = 1;
  for (let index = 0; index <= chunks.length; index++) {
    // Undefined for the run after the last chunk.
    const chunk: DiffChunk | undefined = chunks[index];
    const left = hideRun(
      {
        start: leftStart,
        end: chunk ? chunk.startLeftLine : leftTotalLines + 1,
      },
      index > 0,
      chunk !== undefined,
      context,
      minimumHidden,
    );
    if (left) {
      // Both sides of an unchanged run have the same length, so they
      // only differ by a line offset.
      const offset = rightStart - leftStart;
      pairs.push({
        left,
        right: { start: left.start + offset, end: left.end + offset },
      });
    }
    if (chunk) {
      leftStart = chunk.endLeftLine;
      rightStart = chunk.endRightLine;
    }
  }
  return pairs;
}

export function revealFromTop(
  region: LineRegion,
  count: number,
): LineRegion | null {
  const start = region.start + count;
  return start < region.end ? { start, end: region.end } : null;
}

export function revealFromBottom(
  region: LineRegion,
  count: number,
): LineRegion | null {
  const end = region.end - count;
  return end > region.start ? { start: region.start, end } : null;
}

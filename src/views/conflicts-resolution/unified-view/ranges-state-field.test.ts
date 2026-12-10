import { describe, it, expect } from "vitest";
import { EditorState } from "@codemirror/state";
import {
  conflictBlockStarts,
  createRangesStateField,
  stepBlockIndex,
} from "./ranges-state-field";

const shared = (from: number, to: number, key: number): ConflictRange => ({
  from,
  to,
  source: "both",
  block: null,
  key,
});
const remote = (from: number, to: number, block: number): ConflictRange => ({
  from,
  to,
  source: "remote",
  block,
  key: 2 * block,
});
const local = (from: number, to: number, block: number): ConflictRange => ({
  from,
  to,
  source: "local",
  block,
  key: 2 * block,
});

describe("conflictBlockStarts", () => {
  it("counts a remote and a local range of one block as one block", () => {
    expect(conflictBlockStarts([remote(0, 1, 1), local(2, 3, 1)])).toEqual([0]);
  });

  it("counts blocks separately when shared lines lie between them", () => {
    expect(
      conflictBlockStarts([
        local(0, 1, 1),
        shared(2, 3, 3),
        remote(4, 5, 2),
      ]),
    ).toEqual([0, 2]);
  });

  it("leaves resolved blocks out", () => {
    expect(conflictBlockStarts([shared(0, 3, 2)])).toEqual([]);
  });
});

describe("ranges state field", () => {
  it("keeps a blank shared line when an unrelated edit happens", () => {
    // Doc "A\n\nB\nCDEF": remote A, shared blank line, local B, shared CDEF
    const field = createRangesStateField([
      remote(0, 1, 1),
      shared(2, 2, 3),
      local(3, 4, 2),
      shared(5, 9, 5),
    ]);
    let state = EditorState.create({ doc: "A\n\nB\nCDEF", extensions: [field] });
    state = state.update({ changes: { from: 9, insert: "!" } }).state;

    expect(state.field(field).find((r) => r.from === 2)).toEqual(shared(2, 2, 3));
    expect(conflictBlockStarts(state.field(field))).toHaveLength(2);
  });

  it("keeps a blank remote line as a conflict block after an unrelated edit", () => {
    // Doc "a\n\nc": the remote side has the blank line, the local side does not
    const field = createRangesStateField([
      shared(0, 1, 1),
      remote(2, 2, 1),
      shared(3, 4, 3),
    ]);
    let state = EditorState.create({ doc: "a\n\nc", extensions: [field] });
    state = state.update({ changes: { from: 4, insert: "!" } }).state;

    expect(conflictBlockStarts(state.field(field))).toHaveLength(1);
  });
});

describe("stepBlockIndex", () => {
  it("Next goes forward and wraps to the first block", () => {
    expect(stepBlockIndex(-1, 3, 1)).toBe(0);
    expect(stepBlockIndex(0, 3, 1)).toBe(1);
    expect(stepBlockIndex(2, 3, 1)).toBe(0);
  });

  it("Before goes back and wraps to the last block", () => {
    expect(stepBlockIndex(-1, 3, -1)).toBe(2);
    expect(stepBlockIndex(2, 3, -1)).toBe(1);
    expect(stepBlockIndex(0, 3, -1)).toBe(2);
  });

  it("stays on the only block", () => {
    expect(stepBlockIndex(0, 1, 1)).toBe(0);
    expect(stepBlockIndex(0, 1, -1)).toBe(0);
  });

  it("stays in range after blocks were resolved", () => {
    // Index 4 from before, only 2 blocks left
    expect(stepBlockIndex(4, 2, 1)).toBeLessThan(2);
    expect(stepBlockIndex(4, 2, -1)).toBeLessThan(2);
  });
});

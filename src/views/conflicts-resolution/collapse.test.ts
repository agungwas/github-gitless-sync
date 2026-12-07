import { describe, it, expect } from "vitest";
import diff from "./diff";
import {
  computeCollapsedPairs,
  computeCollapsedRegions,
  revealFromBottom,
  revealFromTop,
} from "./collapse";

describe("computeCollapsedRegions", () => {
  it("hides both sides of a single change mid-file", () => {
    expect(
      computeCollapsedRegions([{ start: 250, end: 251 }], 500, 3),
    ).toEqual([
      { start: 1, end: 247 },
      { start: 254, end: 501 },
    ]);
  });

  it("keeps context only on the side touching a change at start or end", () => {
    expect(computeCollapsedRegions([{ start: 1, end: 2 }], 20, 3)).toEqual([
      { start: 5, end: 21 },
    ]);
    expect(computeCollapsedRegions([{ start: 20, end: 21 }], 20, 3)).toEqual([
      { start: 1, end: 17 },
    ]);
  });

  it("leaves no gap between changes closer than 2*context+minimum", () => {
    const changed = [
      { start: 1, end: 2 },
      { start: 10, end: 11 }, // 8 unchanged lines between
    ];
    expect(computeCollapsedRegions(changed, 10, 3)).toEqual([]);
  });

  it("hides the gap between distant changes, in any input order", () => {
    const changed = [
      { start: 11, end: 12 }, // 9 unchanged lines between
      { start: 1, end: 2 },
    ];
    expect(computeCollapsedRegions(changed, 11, 3)).toEqual([
      { start: 5, end: 8 },
    ]);
  });

  it("returns nothing without changes, ignoring empty regions", () => {
    expect(computeCollapsedRegions([], 100, 3)).toEqual([]);
    expect(computeCollapsedRegions([{ start: 50, end: 50 }], 100, 3)).toEqual(
      [],
    );
  });

  it("drops hidden runs shorter than the minimum", () => {
    const changed = [{ start: 6, end: 7 }];
    expect(computeCollapsedRegions(changed, 6, 3)).toEqual([]);
    expect(computeCollapsedRegions(changed, 6, 3, 2)).toEqual([
      { start: 1, end: 3 },
    ]);
  });

  it("never returns empty regions", () => {
    expect(
      computeCollapsedRegions(
        [
          { start: 1, end: 2 },
          { start: 2, end: 3 },
        ],
        2,
        0,
        0,
      ),
    ).toEqual([]);
  });
});

describe("computeCollapsedPairs", () => {
  const base = Array.from({ length: 60 }, (_, i) => `line ${i + 1}`);

  it("returns equal-length pairs around add, remove and modify chunks", () => {
    const edited = [...base];
    edited[49] = "modified"; // line 50
    edited.splice(29, 1); // remove line 30
    edited.splice(9, 0, "added"); // add before line 10
    const chunks = diff(base.join("\n"), edited.join("\n"));
    expect(chunks.map((c) => c.type)).toEqual(["add", "remove", "modify"]);

    expect(computeCollapsedPairs(chunks, 60, edited.length, 3)).toEqual([
      { left: { start: 1, end: 7 }, right: { start: 1, end: 7 } },
      { left: { start: 13, end: 27 }, right: { start: 14, end: 28 } },
      { left: { start: 34, end: 47 }, right: { start: 34, end: 47 } },
      { left: { start: 54, end: 61 }, right: { start: 54, end: 61 } },
    ]);
  });

  it("returns nothing without chunks", () => {
    expect(computeCollapsedPairs([], 60, 60, 3)).toEqual([]);
  });

  it("handles CRLF text", () => {
    const left = base.join("\r\n");
    const right = left.replace("line 30\r", "changed\r");
    expect(computeCollapsedPairs(diff(left, right), 60, 60, 3)).toEqual([
      { left: { start: 1, end: 27 }, right: { start: 1, end: 27 } },
      { left: { start: 34, end: 61 }, right: { start: 34, end: 61 } },
    ]);
  });
});

describe("reveal helpers", () => {
  const region = { start: 10, end: 40 };

  it("shrinks from the top or bottom", () => {
    expect(revealFromTop(region, 20)).toEqual({ start: 30, end: 40 });
    expect(revealFromBottom(region, 20)).toEqual({ start: 10, end: 20 });
  });

  it("returns null once fully revealed", () => {
    expect(revealFromTop(region, 30)).toBeNull();
    expect(revealFromBottom(region, 100)).toBeNull();
  });
});

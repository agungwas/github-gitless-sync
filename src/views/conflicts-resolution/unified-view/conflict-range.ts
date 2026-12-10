/// Defines where the range of the current document shown
/// in the editor comes from.
/// Both from and to and indexes of chars in the document,
/// usually pointing at the start and end of the line respectively.
interface ConflictRange {
  from: number;
  to: number;
  source: "remote" | "local" | "both";
  // Block the line belongs to, null for a line outside every block
  block: number | null;
  // Position of the line's group in the document. A block line has 2 * block,
  // a shared line after block n has 2 * n + 1. Groups never go backwards.
  key: number;
  // True for a line no range claimed, i.e. the placeholder left when every
  // line was discarded. Undefined for every line that has a range of its own.
  uncovered?: boolean;
}

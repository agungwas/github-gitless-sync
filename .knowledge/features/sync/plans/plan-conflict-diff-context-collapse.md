---
status: draft
type: implementation
testing: tdd
created: "2026-12-07"
active_skill: "iris-plan"
---
# Plan: Bitbucket-style collapsed context in conflict diff views

## Outcome

In the conflict resolution view (unified and split), unchanged lines far from any difference are hidden. Only 3 unchanged lines (configurable) above and below each changed region stay visible. Each hidden section shows a placeholder row with buttons to reveal 20 more lines at a time or show everything. Resolved output content is unaffected by what is collapsed.

## Evidence (verified in code)

- Owning feature: `sync` (README "Conflict Resolution Handoff"); no separate conflict-view feature doc. Affected files all under `src/views/conflicts-resolution/`.
- `diff.ts` `diff(oldText, newText): DiffChunk[]` returns 1-based line ranges (`startLeftLine/endLeftLine/startRightLine/endRightLine`, end exclusive) — enough to derive unchanged runs.
- Unified (`unified-view/diff-view.tsx`): ONE CodeMirror doc built by `createUnifiedDocument`; line sources tracked by `ConflictRange[]` (`remote|local|both`) in a StateField. Final content = `editorViewRef.current.state.doc.toString()` → collapse MUST NOT delete text (use CodeMirror replace decorations). Unchanged = `source === "both"` lines.
- Split (`split-view/diff-view.tsx`): TWO CodeMirror editors (`editor-pane.tsx`) + SVG ribbon gutter (`actions-gutter.tsx`) that positions chunks from `lineHeight * (line-1) - scrollTop`. Any collapse changes line heights → gutter geometry breaks unless it reads real block positions.
- Default view mode: split on desktop, unified on mobile (`view.tsx:80-91`; setting `conflictViewMode`, `settings/tab.ts:499`). Both modes are in real use.
- Existing tests: `unified-view/diff-view.test.tsx`, `unified-view.test.tsx`, `view.test.tsx`, `resolution-screens.test.tsx`. No split-view tests.

## Proposed approach (working)

1. Pure helper `computeCollapsedRegions(unchangedRuns, totalLines, context, minimumHidden)` in a new file (e.g. `collapse.ts`): given line runs that are unchanged and the diff chunks, returns hidden line ranges = unchanged runs minus `context` lines adjacent to changes; skip a run if hidden lines < `minimumHidden`. Run at file start/end keeps context only on the side touching a change. No diff chunks → nothing collapsed.
2. Unified: CodeMirror StateField of `Decoration.replace({ block: true, widget })` over hidden line ranges (block decorations must come from a StateField). Widget = "N hidden lines" with "Show 20 more" (above/below edge of the region, shrinking it by 20) and "Show all" (removes the region), both dispatched as `StateEffect`s. Positions mapped through doc changes (resolution actions only touch remote/local lines, never `both` text).
3. Split: same collapse in both panes, using the SAME hidden region pairs (left/right line ranges derived from chunks so both panes hide equivalent unchanged runs). Expand on either side expands the pair (shared state in `DiffView`). `ActionsGutter` must switch from `lineHeight * line` to actual `view.lineBlockAt(pos).top` (or equivalent) so ribbons track collapsed placeholders.

## Decisions

- D1 (settled, user confirmed): context = 3 lines by default, user-configurable via a setting. Evidence: git `-U` default 3, GNU diff default 3, VS Code `hideUnchangedRegions` `contextLineCount: 3` (`src/vs/editor/common/config/diffEditor.ts:31-33`). The original "10" was an arbitrary guess. Bitbucket numbers unverified (support page 404).
- D2 (settled with D1): minimum hidden run = 3 lines; shorter runs are not collapsed (VS Code `minimumLineCount: 3`).
- D3 (settled with D1): expand = 20 lines per click ("Show 20 more", VS Code `revealLineCount: 20`, GitLab 20) plus a "Show all" action.

## Unverified assumptions

- A1: Block replace decorations in `@codemirror/view` of the installed version do not break `domEventObservers` scroll tracking in split `EditorPane`. Verify: prototype + vitest/jsdom or manual run.
- A2: `lineBlockAt().top` in split panes stays correct with collapsed widgets after widget resize. Verify manually in Obsidian (jsdom has no layout).

## Blockers

None identified.

## Steps

1. `collapse.ts` + unit tests (TDD): single chunk mid-file, chunk at start/end, adjacent chunks within 2×context+minimum (no gap), no chunks, CRLF, hidden-run below minimum, reveal-20 shrinking a region, show-all.
2. Unified: collapse StateField + widget + expand effects; test via `diff-view.test.tsx` that long unchanged runs render the placeholder, `doc.toString()` still full, "Show 20 more" / "Show all" reveal as expected.
3. Split: shared collapse state in `DiffView`, pass to both `EditorPane`s, gutter geometry from real block tops.
4. Resolution flows: verify accept/reject in both modes while collapsed; Reset restores collapsed state.
5. Settings: `conflictContextLines` (default 3, integer >= 0) in `GitHubSyncSettings` + `DEFAULT_SETTINGS` + `settings/tab.ts`, passed through `view.tsx` → `SplitView`/`UnifiedView` → `DiffView`.
6. Update `.knowledge/features/sync/README.md` Conflict Resolution section.

## Acceptance scenarios

- 500-line file, one changed line at 250 (context 3): lines 247–253 visible, two placeholders ("Show 20 more" / "Show all"), buttons expand correctly.
- Two changes 6 lines apart (< 2×3 context): no placeholder between them; two changes with gap ≥ 2×3+3: placeholder between them.
- Identical files: no placeholders, existing "Resolve conflict" behavior unchanged.
- Resolve with collapsed regions: written content equals full resolved text.
- Split: ribbons align with changed lines after collapse and after expanding.

## Readiness

Draft. Decisions D1–D3 settled. Not ready for build until A1/A2 are verified (step 3 split view depends on them); steps 1, 2, 5 are independent of A1/A2.

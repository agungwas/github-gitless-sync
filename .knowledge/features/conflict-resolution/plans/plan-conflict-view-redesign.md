# Conflict view redesign (approved 2026-12-10)

Visual reference: `~/artifacts/gitless-vscode-mockup.png` (grey area on the right, status bar and navbar boxes are placeholders).

The working tree already holds an uncommitted mobile fix (sticky collapsed row, reset bar footer, link styles). Build on it; do not revert it.

## Scope
Code under `src/views/conflicts-resolution/` and `styles.css`. Prefer CSS classes in `styles.css` over inline styles. Split view only gets the new footer button style and the reset confirmation.

## Unified view
1. **File card** per file: border, rounded corners. Do not use `overflow: hidden` on the card (it breaks the sticky header). `PluginUninstallConflict` sits in the same card.
2. **Sticky file header**: collapse chevron (hides the body with `display: none`, editor stays mounted), small path (about 13px), `CONFLICT` badge (`RESOLVED`, green from theme variables, once the file has 0 unresolved blocks; back to `CONFLICT` after a Reset), then text controls `N conflicts · ↑ Before · Next ↓`.
   - N = unresolved conflict blocks (a remote+local pair counts as one).
   - Next scrolls to the next unresolved block (`EditorView.scrollIntoView`, `y: "center"`), cycling. Within the file only.
   - Before does the same for the previous unresolved block, cycling back to the last one. Same behaviour and touch size as Next.
   - Before and Next are disabled when N = 0.
3. **Two line-number gutters**: remote numbers and local numbers. Remote-only lines show only the remote number, local-only lines only the local one, shared lines both. Numbers update after each resolution. No +/- signs.
4. **Conflict block** (VS Code style). See "Block actions" below for the buttons and Reset conflict.
   - Bar **above** the block, with `Reset conflict | Accept both | Discard both` (pair) or `Reset conflict | Accept | Discard` (single source).
   - Pair: `Accept remote (above)` header above the remote lines, `Accept local (below)` header below the local lines. Both are full-width buttons, blue (remote) and teal (local), from theme variables so dark theme works. No red/green.
   - Single source: `Remote` or `Local` label above the lines, no accept button in the header.
   - A separator line between the two sides of a pair.
   - Touch targets at least 40px high on mobile; look stays plain text, except the header buttons.
5. **Line wrapping** on (`EditorView.lineWrapping`), unified view only.
6. **Hidden-lines row**: label left, links right: `↑ 20` (the existing "Show 20 below" action), `↓ 20` (the existing "Show 20 above" action), `All`. Keep the old texts as `aria-label`.
7. **File footer**: small rectangular buttons `All remote`, `All local`, `Reset`, and `Resolve` pushed right. Keep the old texts as `aria-label`. While the file has 0 unresolved blocks, `All remote` and `All local` are disabled (real `disabled` attribute, greyed); `Reset` and `Resolve` stay enabled. After a Reset conflict they enable again.

## No undo
- The header has no `Undo` and the unified view uses no undo history (no `@codemirror/commands`, no new dependency). `Reset all conflicts` is the way back.
- A resolution never removes a line shared by both sides. A remote and a local range form a pair only when they sit on consecutive lines, and delete spans come from document lines.

## Block actions
- The bar and the side headers are always drawn at the block's place. Only their enabled state and colour change.
- Unresolved: `Reset conflict` disabled (grey); `Accept both` / `Accept` and `Discard both` / `Discard` enabled (accent). Side headers shown.
- Resolved: `Reset conflict` enabled; the other two disabled. Side headers gone.
- `Accept remote (above)` removes the local lines; `Accept local (below)` removes the remote lines; `Accept both` keeps every line; `Discard both` / `Discard` removes the block's unresolved lines.
- `Reset conflict` restores exactly that block's original lines and state (unresolved sides), even after other blocks were resolved or the block was fully discarded. Only that block's lines change: they are replaced where they are, or inserted at the block's place.
- Every line carries its block and an order key, so a discarded block keeps its place. Lines outside the block are never recomputed by position on reset.
- `N conflicts`, `Next`, `Before` and the Resolve enablement count unresolved blocks only.
- Per-file `Reset`, `All remote` and `All local` are unchanged.
- Single-source blocks follow the same pattern: `Reset conflict | Accept | Discard`.
- Action bar style, all three buttons including Reset conflict: enabled = `var(--text-normal)`, bold; disabled = `var(--text-muted)`, not bold. No accent colour.

## Reset all conflicts
Footer bar, bottom-left (already there). First tap changes the label to `Tap again to reset all`; a second tap at least 300ms and at most 2 seconds after the first resets; otherwise the label reverts after 2 seconds.

## Mobile spacing
`view.tsx` replaces the container's `view-content` class, so Obsidian's phone top margin is lost. Add on phones only: `padding-top: calc(var(--safe-area-inset-top, 0px) + var(--size-4-2))` on `.padless-conflicts-view-container`. Keep the existing bottom padding using `--view-bottom-spacing`.

## Constraints
- Document text must stay the full resolved document; labels and numbers are decorations only.
- Existing tests may change only where this spec changes a label or behaviour.
- Add tests: file badge reads RESOLVED at 0 unresolved blocks and CONFLICT after a Reset; plugin uninstall card keeps CONFLICT; All remote / All local disabled at 0 unresolved blocks and enabled after a Reset; every action on every block followed by Reset conflict, with exact document strings, in mixed order across three blocks (including first and last line, blank lines, and text typed elsewhere); a blank shared line survives Discard; a blank remote-only line is still a conflict; line numbers before and after a resolution; Before cycles like Next; reset-all needs two taps, ignores a tap under 300ms, and disarms after 2 seconds; Resolve only when every block is resolved.
- No commit, push, vault copy or sync.

## Acceptance
`npx tsc -noEmit -skipLibCheck && npx vitest run && npm run build`

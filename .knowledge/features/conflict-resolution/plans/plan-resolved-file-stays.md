# Resolved file stays on screen, collapsed (approved 2026-12-10)

Unified view only. Follows `plan-conflict-view-redesign.md`; where the two differ, this one wins.

## Behaviour
Today `Resolve` / `All remote` / `All local` / the plugin-uninstall choice removes the file from the list. New: the card stays in place and in order.

After a file is resolved by any of those four paths:
1. The card collapses automatically. The chevron can still expand and collapse it.
2. The header badge reads `RESOLVED`. The `N conflicts · ↑ Before · Next ↓` line is not shown.
3. The footer shows `All remote`, `All local`, `Reset`, `Resolve`, all four `disabled`. None of them is primary-coloured.
4. Expanded, the body shows a **read-only plain-text preview of exactly the content passed to `onFileResolved`** (wrapped, selectable). The CodeMirror editor is no longer rendered, so no block actions or conflict headers exist. Do not try to lock the editor.
5. A plugin-uninstall card shows one line instead of the choice buttons: `Kept local files` or `Accepted uninstall`. It has no footer.

Other files keep their editor state: keys stay `filePath`, and resolving one file must not remount another.

## Screen and reset
- `Reset all conflicts` is always visible (changed 2026-12-10, user). It is disabled until a file is resolved (including before the view was reopened) or, in the unified view, a block action or edit changes a file. It keeps the two-tap confirm and is the only way to change a resolved file.
- When the last file is resolved, go to the existing "All conflicts resolved" screen at once, as today.
- `Reset all conflicts` and the screen's `Undo` keep using `onReset`; the view remounts, so every card returns expanded and unresolved.
- Reopening the view still hides files resolved earlier (`view.tsx` unchanged).
- `onFileResolved` is called exactly once per file, with the same payload as today.

## Per-file reset after resolving (changed 2026-12-10, user)
- On a resolved file `Reset all` stays enabled. It brings back only that file's original conflict, drops its resolution (`discardResolvedConflict`) and lets it be resolved again. This replaces "no per-file un-resolve" below and the disabled Reset in the footer rule above.

## Unchanged
- Before a file is resolved nothing changes: at 0 unresolved blocks the badge reads `RESOLVED`, `All remote`/`All local` are disabled, `Reset`/`Resolve` enabled.
- Split view, `view.tsx`, `main.ts`.

## Out of scope
No Undo, no per-file un-resolve, no persistence of collapsed state.

## Tests (write first)
- Each of the four resolve paths: card stays, collapses, badge, all footer buttons disabled, preview text equals the `onFileResolved` content exactly.
- Resolving file 2 keeps file 1's per-block choices.
- Last file resolved shows the resolved screen; `onFileResolved` count equals the file count.
- `Reset all conflicts` appears after the first resolve.
- Change existing expectations only where they assume the file disappears.

## Line endings (unified view)
- Both texts are compared with LF (CRLF turned into LF). A line ending alone is not a conflict.
- `Resolve` and the block actions write the file's line ending: CRLF if the local text has `\r\n`; LF if it has other line breaks; if the local text has no line break at all, the remote text's style.
- The resolved preview and `onFileResolved` get that same string.
- `All remote` and `All local` pass the original strings unchanged.
- Split view has the same CRLF bug (it splits on `\n` and diffs the raw text). Not fixed here.

## Acceptance
`npx tsc -noEmit -skipLibCheck && node_modules/.bin/vitest run && npm run build`

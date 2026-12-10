# Logs viewer by sync session (design, not implemented)

Mockups: `~/artifacts/gitless-logs-mockup.png` (mobile), `~/artifacts/gitless-logs-mockup-desktop.png`, source `~/artifacts/gitless-logs-mockup.html`. Current code: `src/settings/logs-modal.ts`.

## Decisions (user, 2026-12-10)
- **Sessions:** one sync is one page, starting at `Starting sync`. Entries outside a sync go in an "Other" group (proposal). Newest first, loaded in batches.
- **Layout:** mobile uses list page then session page (Back, Older, Newer). Desktop uses two columns: list left, session right (confirmed).
- **Dates** include the year.
- **Rows:** WARN yellow, ERROR red background. Clicking a row with `additional_data` expands the JSON. No arrow icon; show a one-line grey preview of the data instead.
- **Level filter** (All, Info, Warn, Error): multi-select on both pages, no checkmark on active chips. Selections combine with OR; "All" clears them. On the list, Info means sessions without warnings or errors (proposal). Session chips show counts.
- **Search** on both pages: message, level and additional data; debounce about 200 ms.
- **Copy:** raw JSON lines. List button `Copy all sessions` (`Copy N sessions` when filtered); session button `Copy session (N)`. Both follow the level filter and search.
- **Footer buttons:** 32px high, 12.5px text (override Obsidian's 44px phone rule).
- **No log retention limit.** The file keeps growing; rendering must stay batched.

## Related (conflict view, pending approval)
- Block headers become the actions `Accept remote (above)` / `Accept local (below)`. The bar `Reset conflict | Accept both | Discard both` stays visible in both states; only colour shows what is enabled. No header Undo.

## Also from the review
- Clean confirmation (user): no dialog. First tap turns the button red and shows a Notice ("Tap Clean again to delete all logs"); a second tap deletes and shows "Logs cleaned". After 2 s (also the Notice duration) the button returns to normal; a second tap within 300 ms is ignored.
- A missing log file shows the empty state, not an error.
- "Cancel" becomes "Close".
- `client.ts` logs whole response objects; log status and text only (proposal).

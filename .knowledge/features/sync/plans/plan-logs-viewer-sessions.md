# Logs viewer by sync session (approved 2026-12-10)

Mockups: `~/artifacts/gitless-logs-mockup.png` (mobile), `~/artifacts/gitless-logs-mockup-desktop.png`, source `~/artifacts/gitless-logs-mockup.html`. Current code: `src/settings/logs-modal.ts`.

## Decisions (user, 2026-12-10)
- **Sessions:** one sync is one page, starting at `Starting sync`. Entries outside a sync go in an "Other" group. Newest first, loaded in batches.
- **Layout:** mobile uses list page then session page (Back, Older, Newer). Desktop uses two columns: list left, session right (confirmed).
- **Dates** include the year.
- **Rows:** WARN yellow, ERROR red background. Clicking a row with `additional_data` expands the JSON. No arrow icon; show a one-line grey preview of the data instead.
- **Level filter** (All, Info, Warn, Error): multi-select on both pages, no checkmark on active chips. Selections combine with OR; "All" clears them. On the list, Info means sessions without warnings or errors. Session chips show counts.
- **Search** on both pages: message, level and additional data; debounce about 200 ms.
- **Copy:** raw JSON lines. List button `Copy all sessions` (`Copy N sessions` when filtered); session button `Copy session (N)`. Both follow the level filter and search.
- **Footer buttons:** 32px high, 12.5px text (override Obsidian's 44px phone rule).
- **No log retention limit.** The file keeps growing; rendering must stay batched.

## Also from the review
- Clean confirmation (user): no dialog. First tap turns the button red and shows a Notice ("Tap Clean again to delete all logs"); a second tap deletes and shows "Logs cleaned". After 2 s (also the Notice duration) the button returns to normal; a second tap within 300 ms is ignored.
- A missing log file shows the empty state, not an error.
- "Cancel" becomes "Close".
- `client.ts` logs whole response objects; log status and text only.

## Implementation decisions (use these, do not invent others)
- **Session bounds (changed 2026-12-10, user):** a session starts at an INFO `Starting sync` or `Starting first sync` and ends with its outcome line (`Sync successful…`, `Sync failed`, `Error syncing`, `Error during first sync`), which it includes. Without an outcome line it runs until the next start. `Nothing to sync` does not end it.
- **Other groups (changed 2026-12-10, user):** each run of entries outside a session (before the first start or between syncs) is its own item, titled `Other · <time of its first entry>`, showing only its entry count. Unparsable lines stay where they appear, with level `UNPARSED`; they count as Info for filtering.
- **Session status line:** `Sync failed` if it has an `Error syncing` or `Sync failed` entry; else `Nothing to sync` if it has that entry; else `Sync successful` if an entry starts with it (the message may carry a removed-files suffix); else `Incomplete`. `Error during first sync` also counts as failed. Then ` · <duration>s · <n> entries`. Duration is last minus first timestamp, rounded; omit it if not parsable.
- **Order:** list items (sessions and Other groups) newest first by time; entries inside one oldest first.
- **Batch:** 50 sessions, `Load more` adds 50. Reset to the first 50 when filters or search change.
- **Older/Newer:** move within the filtered list; disabled at the ends.
- **Filtering inside a session:** the list's filter and search do not carry into the session page; each page keeps its own. Chip counts are per session, ignoring search.
- **Copy from the list:** whole matching sessions; the filter and search choose sessions, not lines.
- **Copy:** original lines joined with `\n` in file order (oldest first), with a trailing newline. Disabled when nothing matches. Notice `Logs copied`; failure notice as today.
- **Layout switch (changed 2026-12-10, user):** window width decides, live on resize: 700px or more gives two columns (modal up to 1100px wide), narrower gives the two-page layout. `Platform.isMobile` only decides whether the header has `Close`. In two columns the newest matching session is selected by default, its row is highlighted, and there is no Back button.
- **Empty states:** no logs: the current "No logs recorded yet…" text. No match: `No matching logs`.
- **Clean:** enabled after loading; deletes all logs regardless of filters.
- **Close:** on mobile the header has `Close`; on desktop use the modal's own close button.
- **Safety:** all log text is set with `textContent`, never `innerHTML`.
- **Preview line:** `key: value` pairs of `additional_data` joined by ` · ` (nested values as JSON), one line with ellipsis; for non-objects, the JSON value.
- **Not included:** the `client.ts` response logging change.

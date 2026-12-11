# HTTP API (JSON)

All `/api/*` requests need the header `X-Daybook: 1` (except `GET /api/health`). Writes return `{ok:true,...}`; errors return
`{error:"..."}` with 4xx/5xx. `GET /api/rev` / `GET /api/sync-status` are cheap and carry a `rev` that changes after any write.

| Method & path | Purpose |
|---|---|
| GET `/api/data` | Everything the UI needs (journals, trades w/o raw rows, variables, goals, rules, settings, account, syncStatus ...) |
| GET `/api/trade?id=` | One trade including the raw exchange row |
| GET `/api/backup` · POST `/api/restore` | Full backup / restore (never contains credentials) |
| GET `/api/access/status` · POST `/api/access/login` | Optional local login. Protected requests also need the active tab’s X-Daybook-Session token when enabled. |
| POST `/api/milestones` · DELETE `/api/milestones?id=` | Milestone maintenance and dated work planning |
| POST `/api/events` · POST `/api/events/import` | Create or edit an appointment, set its reminder, or import an iCalendar file |
| GET `/api/bitunix/futures-records` · GET `/api/bitunix/spot-records` | Browse cached exchange records by kind and offset |
| GET `/api/bitunix/spot-status` · POST `/api/bitunix/spot-options` · POST `/api/bitunix/spot-sync` | Separate read-only Spot settings, synchronization and per-source results |
| GET `/api/notes` · POST `/api/notes` · DELETE `/api/notes?id=&version=` | List or search free notes, open a note with backlinks via `id`, and save or delete against its current version |
| POST `/api/journal` · DELETE `?date=` | Journal entry (also syncs tomorrow's tasks) |
| POST `/api/checklist-status` `/api/checklist-items` `/api/checklist-move` · DELETE `/api/checklist-items?id=` | Daily habits |
| POST `/api/tasks` `/api/tasks-move` · DELETE `?id=` | Tasks |
| POST `/api/goal-lists` `/api/goal-lists-move` `/api/goals` `/api/goals-move` · DELETE `?id=` | Goals |
| POST `/api/rules` `/api/rules-move` · DELETE `?id=` | Rules (category `life` \| `trade` \| `values`) |
| POST `/api/trade-checklist` `/api/trade-checklist-move` · DELETE `?id=` | Pre-trade checklist template |
| POST `/api/variables` `/api/variables-move` `/api/variables-reset` · DELETE `?id=` | Pick-lists |
| POST `/api/market-day` | `{day, vision, note}`; empty vision+note deletes |
| POST `/api/trades` · DELETE `?id=` · POST `/api/position-memo` | Manual positions, transfers, notes |
| POST `/api/import-csv` | `{rows:[{symbol,side,entry_price,...}], includes_fees}` |
| POST `/api/settings` | Key/value preferences (secrets are refused) |
| POST `/api/bitunix/sync` | `{apiKey, apiSecret, save, historyDays}` — validates by syncing, then stores encrypted |
| POST `/api/sync-now` · GET `/api/sync-status` | Manual sync with stored key · last/next sync info |

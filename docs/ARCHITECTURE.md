# Architecture

Two halves that only talk through a small JSON API. The web application uses native modules without a frontend build step. The optional passkey implementation uses FIDO2 and cryptography, both included in the Windows release.

```
daybook/            Python backend with optional WebAuthn support
  app.py              entry: init DB -> migrate credentials -> start scheduler -> serve
  config.py           paths, port, limits (environment-overridable)
  db.py  schema.py    SQLite connection/transactions, settings helpers, migrations, first-run seeding
  defaults.py         default pick-lists, habits, checklist, goal lists
  util.py             pure helpers (as_float, ms_to_local, norm_side ...)
  security/           guard.py (Host/Origin/CSRF) · vault.py (encryption at rest) · credentials.py
  http/               router.py (@route) · static.py (files, ETag, gzip) · server.py (handler, headers, errors)
  routes/             ONE FILE PER FEATURE: journal, habits, tasks, goals, rules, trades, variables, market,
                      calendar_events, trade_checklist, settings, bitunix, system
  services/           logic shared by routes: snapshot (GET /api/data) · backup · tasks_sync · csv_import
  security/access.py  password and WebAuthn ceremonies, tab sessions, optional API lock
  bitunix/spot.py     Spot balances, order and fill archive, tax ledger
  bitunix/            client.py (signing, paging) · mapping.py (pure) · sync.py · scheduler.py (background thread)
web/                Browser app (native ES modules)
  css/base.css        Theme tokens, density, typography sizes and motion preferences
  index.html          shell; loads css/*.css and js/main.js (no inline scripts)
  css/                Shared shell and components plus scoped calendar, journal, notes, planning and market styles
  js/main.js          wires pages + actions together and boots
  js/core/            state · i18n · util · format · dom · api · render (page registry, nav chrome) · actions (event registry)
  js/domain/          pure logic, no DOM: trades (derive/R/ledger/stats) · series (chart data) · calendar · journal · markdown · charts
  js/features/<x>/    page.js (render) + actions.js (events) [+ helpers]; one folder per screen
  js/locales/         fa.js · en.js  (same keys; checked by tests/check_i18n.py)
tests/              test_api.py · test_ui.py · check_i18n.py · mock_bitunix.py
data/               your database and the vault key (never commit)
docs/
```

## Request life-cycle (backend)
`Handler._dispatch` -> `guard.check` (Host, header, Origin) -> router lookup -> **transaction opens** -> route function ->
**commit** -> response (so the browser never reads stale data) -> `bump_rev()` for writes.
Routes that call the network (`tx=False`) open their own short transactions.

## Data flow (frontend)
1. `load()` fetches `/api/data` into `state` (server data) — `ui` holds view-only state (current page, filters, modals).
2. A page is a function `renderX()` returning an HTML string, registered with `registerPage('x', renderX, afterRender?)`.
3. Clicks/inputs are *not* attached in page code. Features register handlers in `actions.js`:
   `onClick({'my-action': ...})`, `onSubmit({formId: ...})`, `onChange`, `onInput`, `onKey`.
   Markup uses `data-action="my-action"`; the central dispatcher in `core/actions.js` finds the handler.
4. After a write, call `await reloadRender()` (reload data + re-render).

## Conventions
* All user-facing text goes through `t('key')`; add the key to **both** locale files.
* Money is rendered with `M()` / `SG()` so the 👁 button can hide it.
* Derived trade numbers (R, risk %, net PnL, balance at entry) come from `domain/trades.js → derive()`; never recompute elsewhere.
* Only escape-then-format: user text goes through `esc()` or the markdown renderer (which escapes first).
* CSP forbids inline scripts/handlers — use `data-action` instead of `onclick`.

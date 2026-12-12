# Daybook Local

[فارسی](README_FA.md) · [**Version 0.8.3**](https://github.com/BardiDev/YourJournals/releases/tag/v0.8.3) · Personal journal, task board and trading review in one local workspace.

Write about a day, plan tomorrow and review what actually happened. Daybook keeps the journal, tasks and trade ledger in SQLite on your computer. The interface supports Persian and English, right-to-left layout, and Persian or Gregorian calendar display.

## Download

[![Download for Windows](https://img.shields.io/badge/Download-Windows_x64-orange?style=for-the-badge&logo=windows11)](https://github.com/BardiDev/YourJournals/releases/download/v0.8.3/Daybook-Windows-x64.zip)

Get the latest packaged build from [releases](https://github.com/BardiDev/YourJournals/releases) — no installer and no Python needed on your machine:

| Version | Platform | File | Size |
| --- | --- | --- | --- |
| 0.8.3 | Windows x64 · portable, includes Python | [Daybook-Windows-x64.zip](https://github.com/BardiDev/YourJournals/releases/download/v0.8.3/Daybook-Windows-x64.zip) | 15.2 MB |

Prefer to run from source or build it yourself? See [Run from source](#run-from-source).

## Run on Windows

Extract the entire **Daybook-Windows-x64.zip** into a writable folder and double-click **Daybook.exe**. The portable build includes Python. It opens an Edge app window and falls back to the default browser if Edge is unavailable. Use **Exit Daybook** in the notification area to stop a server started by the launcher. Allow Windows to run the unsigned executable only if you trust its source.

The desktop launcher uses localhost port 8765. A second launch reopens the same workspace. Close the other instance before running a different portable copy. Personal data belongs to the folder containing the executable. Extract upgrades separately and restore a backup, or close the app and preserve the original `data/` folder when upgrading.

## Run from source

Use Python 3.10+ and a modern browser. The journal runs on the Python standard library. Install the optional desktop dependencies for passkeys and bundled timezone data with `python -m pip install -r requirements-desktop.txt`.

```sh
python -m daybook
```

Open [the local app](http://127.0.0.1:8765). On Windows, `run.bat` also starts the app. On macOS or Linux, use `./run.sh` or the command above. After installing those dependencies, build the Windows portable package with `python windows/build.py` with 64-bit CPython on Windows and the .NET Framework 4.x C# compiler. The zip is written to `dist/`. The builder also places a launcher at the source root that opens the existing workspace.

![Daybook workspace dashboard](docs/images/dashboard.png)

[Analytics preview](docs/images/analytics-demo.png) · [Calendar preview](docs/images/calendar-demo.png) · [Persian journal in reading mode](docs/images/journal-demo.png)

## Daily workflow

| Area | How to use it |
| --- | --- |
| Journal | Record mood, energy, focus, feelings and habits. Configure the prompts and write in the lined notebook editor. Saving turns the entry into a reading page. The daily trade review shows your most frequent recorded mental states at entry and exit, separately. Unsaved text survives navigation within the open page. |
| Free notes | Write undated Markdown with autosave and search. Use `[[Note title]]` to connect related notes, follow backlinks and export a note as Markdown. Notes are included in backups. Links use the note title, so update links when you rename a target. |
| Goals | Turn tomorrow’s journal lines into dated tasks. Group work into milestones, choose priorities and track tasks across the board. Milestone progress follows the linked tasks. |
| Trade journal | Record Spot and Futures separately, or select their combined overview. Use the same editable checklist in Tools and position entry. Import CSV or connect read-only Futures and Spot keys. Exchange balances, orders, fills and ledger records have separate views. See [sync coverage and exchange limits](docs/BITUNIX.md). |
| Analytics | Inspect the ledger, mood and daily performance across the same dates, including six months. Drill into a day to see the records behind the totals. A journal mood and a trading outcome on the same day describe an association. They cannot establish its cause. |
| Calendar and time | Schedule timed events and choose a reminder. Start a focus timer, see the local clock, or import single events from an exported calendar file. |
| Personalization | Settings controls one shared theme across all screens, custom accent, density, interface and writing fonts and sizes, reading width, reduced motion, startup page, navigation, labels, dashboard layout and workspace branding. Variables manages trading lists, planning priorities and other reusable values. |

### Reminders and calendar import

Keep a Daybook page open and the computer awake for reminders. Desktop notifications need browser permission. An overdue focus timer is reported on reopening the same browser profile. Event reminders have a 15-minute catch-up window. The desktop tray alone does not deliver alarms after all pages close.

Import UTF-8 `.ics` files from **Clock & reminders**. Matching event UIDs update on reimport. UTC, floating local times and dates are supported. Named time zones require matching zone data on the host. Unsupported zones, recurring events and cancellations are skipped. This is manual one-way import. Daybook does not access your email or subscribe to a calendar account.

### Appearance and navigation

Use **Settings → Appearance** to adjust the same palette, spacing and type scale across the workspace. The warm reading mode also applies to the login screen. **Ctrl+K** searches the visible pages. Workspace logo settings offer the Daybook notebook, a lettermark, a local image, or a hidden mark. The Windows icon and sign-in logo retain the default Daybook identity. Persian labels retain Latin numerals and charts use English range abbreviations in either language.

## Privacy and backup

- Keep the server on loopback. Enable the optional password under **Settings → Access & privacy**. Register a passkey on `localhost` for Windows Hello or a compatible security key. No password is set for you.
- Use Settings → Backup regularly. Exported JSON contains private entries, trades, notes and events. Keep it outside public repositories.
- The SQLite file is **not encrypted by default**. The Windows launcher restricts access to the data folder. [Protecting Daybook files](docs/security-storage.md) describes encrypted backups and Windows EFS with a recovery certificate. Exchange credentials are encrypted separately and excluded from JSON exports. A full local migration can preserve credentials by copying the whole `data/` folder **after stopping the server**. Use disk encryption and a read-only exchange key.
- The Windows release builder includes only application files, public documentation and runtime files. It excludes your database and keys. No GitHub publication or network sync is needed for use.
- See [Security](docs/SECURITY.md), [architecture](docs/ARCHITECTURE.md) and [API](docs/API.md).

## Development checks

Run the checks from the repository root with Python 3.12 and Node.js 22 to match GitHub Actions.

```sh
python -m pip install -r requirements-desktop.txt
python tests/test_api.py
python tests/test_planning.py
python tests/test_bitunix_history.py
python tests/test_futures_sync.py
python -m unittest discover -s tests -p test_access.py
python -m unittest discover -s tests -p test_spot.py
python tests/test_storage_status.py
python -m unittest discover -s tests -p test_notes.py
node --test tests/analytics.test.mjs tests/day-trades.test.mjs
node tests/test_backup_crypto.mjs
python tests/check_i18n.py
python -m unittest discover -s tests -p "test_calendar_import.py"
```

The API and workspace browser tests use temporary databases, and exchange checks use a simulated exchange.

```sh
python -m pip install playwright==1.66.0
npm install --no-save --package-lock=false playwright@1.66.0
python -m playwright install chromium
python tests/test_ui.py
node tests/workspace_ui.cjs
node tests/analytics_ui.cjs
```

Set `DAYBOOK_BROWSER` to an installed Edge or Chromium executable to use it for the browser checks. Set `DAYBOOK_PYTHON` to select the interpreter for the Node workspace test.

Run `python windows/package_source.py` to create `dist/Daybook-GitHub-source.zip` from the files intended for GitHub.

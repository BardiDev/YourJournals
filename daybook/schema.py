"""Database schema (idempotent) and additive migrations."""

SCHEMA = '''
CREATE TABLE IF NOT EXISTS journal_entries (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 entry_date TEXT NOT NULL UNIQUE,
 title TEXT DEFAULT '', body TEXT DEFAULT '', mood TEXT DEFAULT '', mood_tags TEXT DEFAULT '[]',
 mood_score INTEGER DEFAULT 5, energy INTEGER DEFAULT 5, focus INTEGER DEFAULT 5,
 gratitude TEXT DEFAULT '', extra TEXT DEFAULT '{}', day_events TEXT DEFAULT '', thoughts_feelings TEXT DEFAULT '',
 self_insight TEXT DEFAULT '', positive_events TEXT DEFAULT '', negative_events TEXT DEFAULT '',
 tomorrow_focus TEXT DEFAULT '', free_note TEXT DEFAULT '',
 created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS free_notes (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 title TEXT NOT NULL, title_key TEXT NOT NULL UNIQUE, body TEXT NOT NULL DEFAULT '',
 version INTEGER NOT NULL DEFAULT 1 CHECK(version > 0),
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS checklist_items (
 id INTEGER PRIMARY KEY AUTOINCREMENT, label TEXT NOT NULL, active INTEGER DEFAULT 1, sort_order INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS checklist_entries (
 id INTEGER PRIMARY KEY AUTOINCREMENT, entry_date TEXT NOT NULL, item_id INTEGER NOT NULL, status TEXT NOT NULL,
 UNIQUE(entry_date, item_id)
);
CREATE TABLE IF NOT EXISTS events (
 id INTEGER PRIMARY KEY AUTOINCREMENT, event_date TEXT NOT NULL, event_time TEXT DEFAULT '', title TEXT NOT NULL,
 category TEXT DEFAULT 'personal', note TEXT DEFAULT '', all_day INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS trade_entries (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 entry_date TEXT NOT NULL DEFAULT '', exit_date TEXT DEFAULT '',
 entry_type TEXT DEFAULT 'Paper Trade', status TEXT DEFAULT 'open',
 symbol TEXT DEFAULT '', side TEXT DEFAULT '', net_pnl REAL, achieved_r REAL,
 source TEXT DEFAULT 'paper', bitunix_position_id TEXT DEFAULT '',
 payload TEXT NOT NULL DEFAULT '{}',
 created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS position_memos (trade_id INTEGER PRIMARY KEY, memo TEXT NOT NULL DEFAULT '', updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS trade_checklist_items (
 id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT NOT NULL DEFAULT '', label TEXT NOT NULL,
 options TEXT NOT NULL DEFAULT '[]', active INTEGER DEFAULT 1, sort_order INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS tasks (
 id INTEGER PRIMARY KEY AUTOINCREMENT, task_date TEXT NOT NULL, text TEXT NOT NULL, done INTEGER DEFAULT 0,
 source TEXT DEFAULT 'manual', source_date TEXT DEFAULT '', sort_order INTEGER DEFAULT 0,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS milestones (
 id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
 target_date TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'open', priority TEXT NOT NULL DEFAULT '',
 created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS goal_lists (
 id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL DEFAULT '', name_en TEXT NOT NULL DEFAULT '', sort_order INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS goals (
 id INTEGER PRIMARY KEY AUTOINCREMENT, list_id INTEGER NOT NULL, title TEXT NOT NULL, note TEXT DEFAULT '',
 progress INTEGER DEFAULT 0, done INTEGER DEFAULT 0, due_date TEXT DEFAULT '', sort_order INTEGER DEFAULT 0,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS rules (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 category TEXT NOT NULL DEFAULT 'life', parent_id INTEGER DEFAULT NULL,
 kind TEXT NOT NULL DEFAULT 'band', title TEXT DEFAULT '', body TEXT DEFAULT '', sort_order INTEGER DEFAULT 0,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS variables (
 id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, label TEXT NOT NULL, sort_order INTEGER DEFAULT 0,
 UNIQUE(kind, label)
);
CREATE TABLE IF NOT EXISTS market_days (
 day TEXT PRIMARY KEY, vision TEXT NOT NULL DEFAULT '', note TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS futures_exchange_records (
 kind TEXT NOT NULL, record_id TEXT NOT NULL, symbol TEXT NOT NULL DEFAULT '',
 observed_as TEXT NOT NULL, event_ms INTEGER NOT NULL, payload TEXT NOT NULL,
 PRIMARY KEY(kind,record_id)
);
'''

INDEXES = '''
CREATE INDEX IF NOT EXISTS idx_trades_pid ON trade_entries(bitunix_position_id);
CREATE INDEX IF NOT EXISTS idx_futures_records_time ON futures_exchange_records(kind,event_ms DESC,record_id);
CREATE INDEX IF NOT EXISTS idx_trades_entry ON trade_entries(entry_date);
CREATE INDEX IF NOT EXISTS idx_trades_status ON trade_entries(status);
CREATE INDEX IF NOT EXISTS idx_tasks_date ON tasks(task_date);
CREATE INDEX IF NOT EXISTS idx_tasks_milestone ON tasks(milestone_id);
CREATE INDEX IF NOT EXISTS idx_goals_list ON goals(list_id);
CREATE INDEX IF NOT EXISTS idx_vars_kind ON variables(kind, sort_order);
CREATE INDEX IF NOT EXISTS idx_rules_cat ON rules(category, parent_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_events_date ON events(event_date);
CREATE INDEX IF NOT EXISTS idx_free_notes_updated ON free_notes(updated_at DESC, id DESC);
'''

# Columns added after the first public versions. ensure_columns() applies them to old databases.
ADDED_COLUMNS = {
    'tasks': {
        'status': "TEXT NOT NULL DEFAULT 'todo'", 'priority': "TEXT NOT NULL DEFAULT ''",
        'milestone_id': 'INTEGER REFERENCES milestones(id) ON DELETE SET NULL', 'journal_order': 'INTEGER',
    },
    'events': {'remind_minutes': 'INTEGER', 'ical_uid': 'TEXT'},
    'journal_entries': {
        'day_events': "TEXT DEFAULT ''", 'thoughts_feelings': "TEXT DEFAULT ''", 'self_insight': "TEXT DEFAULT ''",
        'positive_events': "TEXT DEFAULT ''", 'negative_events': "TEXT DEFAULT ''", 'tomorrow_focus': "TEXT DEFAULT ''",
        'free_note': "TEXT DEFAULT ''", 'mood_tags': "TEXT DEFAULT '[]'", 'extra': "TEXT DEFAULT '{}'",
    },
    'trade_entries': {'bitunix_position_id': "TEXT DEFAULT ''"},
    'trade_checklist_items': {'key': "TEXT NOT NULL DEFAULT ''"},
}

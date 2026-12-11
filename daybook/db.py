"""SQLite access: connections, transactions, settings helpers, change-revision counter and first-run seeding."""
import json
import sqlite3
import threading
from contextlib import contextmanager

from .config import DB_PATH
from .defaults import (DEFAULT_GOAL_LISTS, DEFAULT_HABITS, DEFAULT_SETTINGS, DEFAULT_TRADE_CHECKS, DEFAULT_VARIABLES)
from .schema import ADDED_COLUMNS, INDEXES, SCHEMA

# ---------------------------------------------------------------- connections
def connect():
    con = sqlite3.connect(DB_PATH, timeout=15)
    con.row_factory = sqlite3.Row
    con.execute('PRAGMA foreign_keys=ON')
    con.execute('PRAGMA synchronous=NORMAL')
    con.execute('PRAGMA temp_store=MEMORY')
    return con


@contextmanager
def transaction():
    """Commit on success, roll back on error. The caller sends its HTTP response *after* leaving the block,
    so the next request can never read stale data."""
    con = connect()
    try:
        yield con
        con.commit()
    except BaseException:
        con.rollback()
        raise
    finally:
        con.close()


# ---------------------------------------------------------------- change revision (cheap "did anything change?" polling)
_rev_lock = threading.Lock()
_rev = 1


def bump_rev():
    global _rev
    with _rev_lock:
        _rev += 1
        return _rev


def current_rev():
    return _rev


# ---------------------------------------------------------------- generic helpers
def dict_rows(con, table, order='id DESC'):
    return [dict(r) for r in con.execute(f'SELECT * FROM {table} ORDER BY {order}').fetchall()]


def ensure_columns(con, table, columns):
    existing = {r['name'] for r in con.execute(f'PRAGMA table_info({table})')}
    for name, decl in columns.items():
        if name not in existing:
            con.execute(f'ALTER TABLE {table} ADD COLUMN {name} {decl}')


def update_fields(con, table, rid, data, allowed):
    sets, vals = [], []
    for k in allowed:
        if k in data:
            sets.append(k + '=?')
            vals.append(data[k])
    if sets:
        con.execute('UPDATE ' + table + ' SET ' + ','.join(sets) + ' WHERE id=?', vals + [rid])


def move_item(con, table, item_id, direction, where='1=1', params=()):
    """Swap an item with its neighbour inside one group and renumber so sort_order stays dense."""
    ids = [r['id'] for r in con.execute(f'SELECT id FROM {table} WHERE {where} ORDER BY sort_order ASC, id ASC', params)]
    if item_id not in ids:
        return
    i = ids.index(item_id)
    j = i + (-1 if direction < 0 else 1)
    if 0 <= j < len(ids):
        ids[i], ids[j] = ids[j], ids[i]
    for n, rid in enumerate(ids):
        con.execute(f'UPDATE {table} SET sort_order=? WHERE id=?', (n, rid))


def next_order(con, table, where='1=1', params=()):
    return con.execute(f'SELECT COALESCE(MAX(sort_order),-1)+1 FROM {table} WHERE {where}', params).fetchone()[0]


# ---------------------------------------------------------------- settings
def get_setting(con, key, default=None):
    row = con.execute('SELECT value FROM settings WHERE key=?', (key,)).fetchone()
    return row['value'] if row else default


def set_setting(con, key, value):
    con.execute('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', (key, str(value)))


def get_json_setting(con, key, default=None):
    raw = get_setting(con, key)
    try:
        return json.loads(raw) if raw else default
    except (TypeError, ValueError):
        return default


# ---------------------------------------------------------------- first run / migrations
def init_db():
    with transaction() as con:
        con.execute('PRAGMA journal_mode=WAL')
        con.executescript('BEGIN IMMEDIATE;\n' + SCHEMA)
        for table, cols in ADDED_COLUMNS.items():
            ensure_columns(con, table, cols)
        con.execute("UPDATE tasks SET status='done' WHERE done=1 AND status<>'done'")
        for statement in INDEXES.split(';'):
            if statement.strip():
                con.execute(statement)
        # notes written by very old versions lived in `body`
        con.execute("UPDATE journal_entries SET free_note=body WHERE (free_note IS NULL OR free_note='') AND body IS NOT NULL AND body<>''")
        _seed(con)


def _seed(con):
    if con.execute('SELECT COUNT(*) FROM checklist_items').fetchone()[0] == 0:
        con.executemany('INSERT INTO checklist_items(label, sort_order) VALUES(?,?)', [(x, i) for i, x in enumerate(DEFAULT_HABITS)])
    if con.execute('SELECT COUNT(*) FROM goal_lists').fetchone()[0] == 0:
        con.executemany('INSERT INTO goal_lists(name,name_en,sort_order) VALUES(?,?,?)', [(fa, en, i) for i, (fa, en) in enumerate(DEFAULT_GOAL_LISTS)])
    if not get_setting(con, 'seeded_variables_trade_checklist') and con.execute('SELECT COUNT(*) FROM trade_checklist_items').fetchone()[0] == 0:
        con.executemany('INSERT INTO trade_checklist_items(key,label,options,sort_order) VALUES(?,?,?,?)',
                        [(k, label, json.dumps(o, ensure_ascii=False), i) for i, (k, label, o) in enumerate(DEFAULT_TRADE_CHECKS)])
    set_setting(con, 'seeded_variables_trade_checklist', '1')
    # user-editable lists are seeded once per kind, so deleting every item of a kind is respected
    for kind, labels in DEFAULT_VARIABLES.items():
        flag = 'seeded_variables_' + kind
        if get_setting(con, flag):
            continue
        if con.execute('SELECT COUNT(*) FROM variables WHERE kind=?', (kind,)).fetchone()[0] == 0:
            con.executemany('INSERT OR IGNORE INTO variables(kind,label,sort_order) VALUES(?,?,?)', [(kind, str(x), i) for i, x in enumerate(labels)])
        set_setting(con, flag, '1')
    for key, value in DEFAULT_SETTINGS.items():
        con.execute('INSERT OR IGNORE INTO settings(key,value) VALUES(?,?)', (key, value))
    # v6 stored the literal 'jalali' as a default before a language existed; 'auto' follows the UI language
    con.execute("UPDATE settings SET value='auto' WHERE key='date_mode' AND value='jalali' AND NOT EXISTS (SELECT 1 FROM settings WHERE key='lang')")
    # one-time cleanup of the sample rows an old Excel importer created
    if not get_setting(con, 'excel_seed_purged_v44'):
        con.execute("DELETE FROM trade_entries WHERE source='excel_import'")
        set_setting(con, 'excel_seed_purged_v44', '1')

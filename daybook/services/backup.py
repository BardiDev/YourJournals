"""Full restore from a backup JSON produced by /api/backup (current and older formats)."""
import json

from ..util import as_text
from ..bitunix.spot import restore_archive
from .notes import restore_notes
from .snapshot import PROTECTED_SETTINGS

SIMPLE_TABLES = {
    'futuresExchangeRecords': 'futures_exchange_records',
    'journals': 'journal_entries', 'checklistItems': 'checklist_items', 'checklistEntries': 'checklist_entries',
    'events': 'events', 'rules': 'rules', 'milestones': 'milestones', 'tasks': 'tasks', 'goalLists': 'goal_lists', 'goals': 'goals',
    'variableRows': 'variables', 'marketDays': 'market_days',
}


def restore(con, data):
    row_keys = set(SIMPLE_TABLES) | {'trades', 'tradeChecklistItems', 'freeNotes'}
    if not (row_keys | {'settings'}).intersection(data):
        raise ValueError('Unrecognized backup / فایل پشتیبان شناخته نشد')
    for key in row_keys.intersection(data):
        if not isinstance(data[key], list) or not all(isinstance(item, dict) for item in data[key]):
            raise ValueError('Invalid backup collection / دادهٔ پشتیبان نامعتبر است')
    if 'settings' in data and not isinstance(data['settings'], dict):
        raise ValueError('Invalid backup settings / تنظیمات پشتیبان نامعتبر است')
    newer_variables = []
    if 'variableRows' in data and 'milestones' not in data:
        newer_variables = con.execute("""SELECT kind,label,sort_order FROM variables
                                         WHERE kind IN ('task_priorities','order_types','exit_types','event_categories')""").fetchall()
    if 'trades' in data:
        con.execute('DELETE FROM position_memos')
        con.execute('DELETE FROM trade_entries')
    for key, table in reversed(SIMPLE_TABLES.items()):
        if key in data:
            con.execute(f'DELETE FROM {table}')
    for key, table in SIMPLE_TABLES.items():
        if key not in data:
            continue
        cols = [r['name'] for r in con.execute(f'PRAGMA table_info({table})')]
        for item in data.get(key, []):
            use = {k: v for k, v in item.items() if k in cols}
            if table == 'tasks' and 'status' not in use:
                use['status'] = 'done' if use.get('done') else 'todo'
            if use:
                names = list(use.keys())
                con.execute(f"INSERT OR REPLACE INTO {table}({','.join(names)}) VALUES({','.join(['?'] * len(names))})", [use[n] for n in names])
    con.executemany('INSERT OR IGNORE INTO variables(kind,label,sort_order) VALUES(?,?,?)', newer_variables)
    if isinstance(data.get('tradeChecklistItems'), list):
        con.execute('DELETE FROM trade_checklist_items')
        for i, item in enumerate(data['tradeChecklistItems']):
            opts = item.get('options') if isinstance(item.get('options'), list) else []
            con.execute('INSERT INTO trade_checklist_items(id,key,label,options,active,sort_order) VALUES(?,?,?,?,?,?)',
                        (item.get('id'), item.get('key', ''), item.get('label', ''), json.dumps(opts, ensure_ascii=False), item.get('active', 1), item.get('sort_order', i)))
    for item in data.get('trades', []):
        payload = item.get('payload') if isinstance(item.get('payload'), dict) else {}
        cur = con.execute('''INSERT INTO trade_entries(id,entry_date,exit_date,entry_type,status,symbol,side,net_pnl,achieved_r,source,bitunix_position_id,payload,created_at,updated_at)
            VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)''',
            (item.get('id'), item.get('entry_date', ''), item.get('exit_date', ''), item.get('entry_type', 'Paper Trade'), item.get('status', 'open'),
             item.get('symbol', ''), item.get('side', ''), item.get('net_pnl'), item.get('achieved_r'), item.get('source', 'paper'),
             item.get('bitunix_position_id') or payload.get('bitunix_position_id') or '', json.dumps(payload, ensure_ascii=False),
             item.get('created_at'), item.get('updated_at')))
        if payload.get('memo'):
            con.execute('INSERT OR REPLACE INTO position_memos(trade_id,memo) VALUES(?,?)', (item.get('id') or cur.lastrowid, as_text(payload.get('memo'))))
    if 'spotArchive' in data:
        restore_archive(con, data['spotArchive'])
    if 'freeNotes' in data:
        restore_notes(con, data['freeNotes'])
    for k, v in (data.get('settings') or {}).items():
        if k in PROTECTED_SETTINGS:
            continue
        con.execute('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', (str(k), str(v)))

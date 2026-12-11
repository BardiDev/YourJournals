"""Builds the single JSON document the browser loads (and the backup file)."""
import json

from .. import __version__
from ..db import current_rev, dict_rows, get_json_setting
from ..security import credentials
from ..bitunix import scheduler, spot_service
from ..bitunix.spot import export_archive
from .notes import export_notes

# settings that must never leave the server or be written through the generic settings endpoint
PROTECTED_SETTINGS = {
    *spot_service.SECRET_SETTINGS,
    'bitunix_futures_checkpoint',
    'bitunix_api_key', 'bitunix_api_secret', 'bitunix_account', 'bitunix_sample', 'sync_status',
    'bitunix_ready', 'bitunix_key_hint', 'bitunix_api_key_saved', 'version',
}


def public_settings(con):
    rows = {r['key']: r['value'] for r in con.execute('SELECT key,value FROM settings')}
    for k in list(rows):
        if k in PROTECTED_SETTINGS or k.startswith('seeded_variables_'):
            rows.pop(k)
    key, secret = credentials.load(con)
    rows['bitunix_ready'] = '1' if key and secret else '0'
    rows['bitunix_key_hint'] = credentials.hint(key)
    return rows


def _trade_rows(con, full):
    memo = {int(r['trade_id']): r['memo'] for r in con.execute('SELECT trade_id, memo FROM position_memos')}
    trades = []
    for row in con.execute("SELECT * FROM trade_entries ORDER BY COALESCE(entry_date,'') DESC, id DESC"):
        item = dict(row)
        try:
            item['payload'] = json.loads(item.get('payload') or '{}')
        except ValueError:
            item['payload'] = {}
        if item['id'] in memo:
            item['payload']['memo'] = memo[item['id']]
        if not full and 'bitunix_raw' in item['payload']:
            item['payload'].pop('bitunix_raw')   # large, only needed in the detail view (loaded on demand)
            item['has_raw'] = True
        trades.append(item)
    return trades


def build(con, full=False):
    variable_rows = dict_rows(con, 'variables', 'kind ASC, sort_order ASC, id ASC')
    variables = {}
    for r in variable_rows:
        variables.setdefault(r['kind'], []).append(r['label'])
    return {
        'rev': current_rev(), 'version': __version__,
        'journals': dict_rows(con, 'journal_entries', 'entry_date DESC'),
        **({'freeNotes': export_notes(con)} if full else {}),
        'checklistItems': dict_rows(con, 'checklist_items', 'sort_order ASC, id ASC'),
        'checklistEntries': dict_rows(con, 'checklist_entries', 'entry_date DESC, id DESC'),
        'events': dict_rows(con, 'events', 'event_date ASC, event_time ASC, id ASC'),
        'trades': _trade_rows(con, full),
        'hasFuturesHistory': bool(con.execute("SELECT 1 FROM trade_entries WHERE source='bitunix' LIMIT 1").fetchone()
                                  or con.execute('SELECT 1 FROM futures_exchange_records LIMIT 1').fetchone()),
        **({'futuresExchangeRecords': dict_rows(con, 'futures_exchange_records', 'kind,record_id')} if full else {}),
        'tradeChecklistItems': [dict(r, options=json.loads(r['options'] or '[]')) for r in con.execute('SELECT * FROM trade_checklist_items ORDER BY sort_order ASC, id ASC')],
        'rules': dict_rows(con, 'rules', 'sort_order ASC, id ASC'),
        'tasks': dict_rows(con, 'tasks', 'task_date ASC, sort_order ASC, id ASC'),
        'milestones': dict_rows(con, 'milestones', "status DESC, (target_date=''), target_date ASC, id ASC"),
        'goalLists': dict_rows(con, 'goal_lists', 'sort_order ASC, id ASC'),
        'goals': dict_rows(con, 'goals', 'list_id ASC, sort_order ASC, id ASC'),
        'variables': variables, 'variableRows': variable_rows,
        'marketDays': dict_rows(con, 'market_days', 'day ASC'),
        'account': get_json_setting(con, 'bitunix_account'),
        'bitunixSample': get_json_setting(con, 'bitunix_sample'),
        **({'spotArchive':export_archive(con)} if full else {}),
        'syncStatus': scheduler.status(con), 'spotStatus':spot_service.status(con),
        'settings': public_settings(con),
    }

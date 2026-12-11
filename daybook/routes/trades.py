"""Trade records: manual positions, transfers, notes, detail view and CSV import."""
import json

from ..http.router import ApiError, route
from ..services import csv_import, position_checklist
from ..util import as_float, as_text


@route('POST', '/api/trades')
def save(req):
    d = req.json
    payload = d.get('payload') if isinstance(d.get('payload'), dict) else {}
    trade_id = d.get('id')
    old = None
    if trade_id:
        old = req.con.execute('SELECT source,status,payload FROM trade_entries WHERE id=?', (int(trade_id),)).fetchone()
        if not old:
            raise ApiError('Record not found / رکورد پیدا نشد', 404)
        previous = json.loads(old['payload'] or '{}')
        # Older clients post answers as fields. Apply those to the frozen questions too.
        if 'checklist_snapshot' not in payload and isinstance(previous.get('checklist_snapshot'), list):
            for item in previous['checklist_snapshot']:
                if item['key'] in payload:
                    item['answer'] = as_text(payload[item['key']])
                    if item['answer'] and item['answer'] not in item['options']:
                        item['options'].append(item['answer'])
        payload = {**previous, **payload}
    entry_dt, exit_dt = as_text(payload.get('entry_datetime')), as_text(payload.get('exit_datetime'))
    entry_date = entry_dt[:10] if entry_dt else as_text(payload.get('entry_date'))[:10]
    exit_date = exit_dt[:10] if exit_dt else ''
    if not entry_date:
        raise ApiError('Start date is required / تاریخ شروع رکورد لازم است')
    source = old['source'] if old else 'paper'
    market = payload.get('market_type') or ('spot' if as_text(payload.get('exchange')).lower() == 'spot' else 'futures')
    if market not in ('spot', 'futures'):
        raise ApiError('Unknown market / بازار نامعتبر است')
    payload['market_type'] = 'futures' if source == 'bitunix' else market
    if payload['market_type'] == 'spot' and payload.get('entry_type') != 'Margin In/Out':
        payload['leverage'] = 1
        capital = as_float(payload.get('order_value'))
        if capital is None and as_float(payload.get('quantity')) is not None and as_float(payload.get('entry_price')) is not None:
            capital = as_float(payload['entry_price']) * as_float(payload['quantity'])
        payload['position_margin'] = capital
    if not trade_id:
        payload['source'] = 'paper'
        if payload.get('entry_type') != 'Margin In/Out':
            payload['entry_type'] = 'Paper Trade'
    status = 'closed' if exit_dt or payload.get('actual_exit_price') not in (None, '') else 'open'
    if source == 'bitunix' and old:
        status = old['status']
    if payload.get('entry_type') == 'Margin In/Out':
        status = 'transfer'
    else:
        items = payload.get('checklist_snapshot')
        if items is None:
            position_checklist.capture(payload, position_checklist.template(req.con))
        elif not position_checklist.valid(items):
            raise ApiError('Invalid position checklist / چک‌لیست پوزیشن نامعتبر است')
    vals = (entry_date, exit_date, as_text(payload.get('entry_type') or 'Paper Trade'), status, as_text(payload.get('symbol')), as_text(payload.get('side')),
            as_float(payload.get('net_pnl')), as_float(payload.get('actual_return_r')), source, json.dumps(payload, ensure_ascii=False))
    if trade_id:
        req.con.execute('''UPDATE trade_entries SET entry_date=?,exit_date=?,entry_type=?,status=?,symbol=?,side=?,net_pnl=?,achieved_r=?,source=?,payload=?,updated_at=CURRENT_TIMESTAMP WHERE id=?''', vals + (int(trade_id),))
        if 'memo' in (d.get('payload') or {}):
            req.con.execute('UPDATE position_memos SET memo=?,updated_at=CURRENT_TIMESTAMP WHERE trade_id=?',
                            (as_text(payload.get('memo')), int(trade_id)))
        return {'ok': True, 'id': int(trade_id)}
    cur = req.con.execute('''INSERT INTO trade_entries(entry_date,exit_date,entry_type,status,symbol,side,net_pnl,achieved_r,source,payload) VALUES(?,?,?,?,?,?,?,?,?,?)''', vals)
    return {'ok': True, 'id': cur.lastrowid}


@route('GET', '/api/trade')
def detail(req):
    """Full record including the raw exchange row (omitted from the list payload for speed)."""
    row = req.con.execute('SELECT * FROM trade_entries WHERE id=?', (req.int_arg('id'),)).fetchone()
    if not row:
        raise ApiError('Record not found', 404)
    item = dict(row)
    item['payload'] = json.loads(item.get('payload') or '{}')
    return item


@route('DELETE', '/api/trades')
def delete(req):
    tid = req.int_arg('id')
    req.con.execute('DELETE FROM position_memos WHERE trade_id=?', (tid,))
    req.con.execute('DELETE FROM trade_entries WHERE id=?', (tid,))
    return {'ok': True}


@route('POST', '/api/position-memo')
def memo(req):
    tid = int(req.json.get('trade_id') or 0)
    if not req.con.execute('SELECT id FROM trade_entries WHERE id=?', (tid,)).fetchone():
        raise ApiError('Record not found / رکورد موردنظر پیدا نشد', 404)
    req.con.execute('''INSERT INTO position_memos(trade_id,memo,updated_at) VALUES(?,?,CURRENT_TIMESTAMP)
        ON CONFLICT(trade_id) DO UPDATE SET memo=excluded.memo,updated_at=CURRENT_TIMESTAMP''', (tid, as_text(req.json.get('memo'))))
    return {'ok': True, 'trade_id': tid}


@route('POST', '/api/import-csv')
def import_csv(req):
    rows = req.json.get('rows')
    if not isinstance(rows, list) or not rows:
        raise ApiError('No rows to import / ردیفی برای ورود وجود ندارد')
    return {'ok': True, **csv_import.import_rows(req.con, rows, bool(req.json.get('includes_fees')), req.json.get('market_type') or 'futures')}

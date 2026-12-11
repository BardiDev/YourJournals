"""Bitunix -> database synchronisation (positions, TP/SL, account snapshot)."""
import json, time
from datetime import datetime

from ..db import transaction, get_setting, set_setting
from ..services.position_checklist import capture, template
from ..util import as_text, as_float, pick
from .records import save_records
from .client import bitunix_request, bitunix_get_all, fetch_windows
from .mapping import index_tpsl, position_to_payload, recover_levels


KEEP_ON_SYNC = {
    'checklist_snapshot', 'confirmations', 'screenshots', 'vision',
    'memo', 'strategy', 'timeframe', 'entry_mental_state', 'exit_mental_state',
    'entry_screenshot', 'exit_screenshot', 'tracking', 'mistake', 'ps_tag', 'rating',
    'tag', 'exit_type', 'order_type', 'entry_fee_rate', 'exit_fee_rate', 'sl_source',
    'btc_state', 'btc_d_state', 'usdt_d_state', 'htf_trend_check', 'sr_test',
    'candle_shape', 'btc_pair', 'rsi_breakout', 'sma7', 'volume_check', 'news', 'sl_tp_size',
    'htf_trend', 'btc_d', 'usdt_d', 'total2', 'volume', 'orders', 'rsi', 'market_session', 'candle_close', 'sma',
}


def upsert_synced_trade(con, payload, closed):
    pid = payload.get('bitunix_position_id') or ''
    row = None
    if pid:
        row = con.execute('SELECT id, payload FROM trade_entries WHERE bitunix_position_id=?', (pid,)).fetchone()
        if not row:
            row = con.execute("SELECT id, payload FROM trade_entries WHERE source='bitunix' AND payload LIKE ?", ('%"bitunix_position_id": "' + pid + '"%',)).fetchone()
    merged = dict(payload)
    old = {}
    if row:
        try:
            old = json.loads(row['payload'] or '{}')
        except Exception:
            old = {}
        for key, val in old.items():
            if (key in KEEP_ON_SYNC or key.startswith('cl_')) and val not in (None, '') and merged.get(key) in (None, ''):
                merged[key] = val
        if closed:  # a closed record never shows live-only fields again
            for k in ('unrealized_pnl', 'liquidation_price', 'margin_rate', 'exchange_sl_price', 'exchange_tp_price', 'sl_levels', 'tp_levels'):
                merged.pop(k, None)
    # The SL/TP that define risk are captured once and then frozen, so moving a stop to break-even can not rewrite R.
    for key, ex_key in (('stop_loss_price', 'exchange_sl_price'), ('take_profit_price', 'exchange_tp_price')):
        if old.get(key) not in (None, ''):
            merged[key] = old[key]
        elif merged.get(key) in (None, '') and merged.get(ex_key) not in (None, ''):
            merged[key] = merged[ex_key]
            merged.setdefault('sl_source', 'exchange')
    if 'checklist_snapshot' not in merged:
        capture(merged, template(con))
    entry_dt, exit_dt = as_text(merged.get('entry_datetime')), as_text(merged.get('exit_datetime'))
    status = 'closed' if closed else 'open'
    net = as_float(merged.get('net_pnl')) if closed else None
    r_val = None
    ep, sl, qty = as_float(merged.get('entry_price')), as_float(merged.get('stop_loss_price')), as_float(merged.get('quantity'))
    if closed and net is not None and ep and sl and qty and abs(ep - sl) > 0:
        r_val = round(net / (abs(ep - sl) * qty), 4)
    vals = (entry_dt[:10], exit_dt[:10], 'Trade', status, as_text(merged.get('symbol')), as_text(merged.get('side')),
            net, r_val, 'bitunix', pid, json.dumps(merged, ensure_ascii=False))
    if row:
        con.execute('''UPDATE trade_entries SET entry_date=?,exit_date=?,entry_type=?,status=?,symbol=?,side=?,net_pnl=?,achieved_r=?,source=?,bitunix_position_id=?,payload=?,updated_at=CURRENT_TIMESTAMP WHERE id=?''', vals + (row['id'],))
        return 'updated'
    con.execute('''INSERT INTO trade_entries(entry_date,exit_date,entry_type,status,symbol,side,net_pnl,achieved_r,source,bitunix_position_id,payload) VALUES(?,?,?,?,?,?,?,?,?,?,?)''', vals)
    return 'created'


def fetch_account(api_key, secret):
    raw = bitunix_request(api_key, secret, 'GET', '/api/v1/futures/account', {'marginCoin': 'USDT'})
    if isinstance(raw, list):
        raw = next((r for r in raw if isinstance(r, dict) and r.get('marginCoin') == 'USDT'), None)
    if not isinstance(raw, dict) or raw.get('marginCoin') != 'USDT':
        raise ValueError('Bitunix did not return the requested USDT futures account')
    def number(key):
        value = as_float(raw.get(key))
        if value is None:
            raise ValueError('Missing futures account field: ' + key)
        return value
    available, frozen, margin = (number(k) for k in ('available', 'frozen', 'margin'))
    unrealized = number('crossUnrealizedPNL') + number('isolationUnrealizedPNL')
    wallet = available + frozen + margin
    return {
        'coin': 'USDT', 'market_type': 'futures', 'available': available, 'frozen': frozen, 'margin': margin,
        'bonus': as_float(raw.get('bonus')), 'transfer': as_float(raw.get('transfer')), 'unrealized': unrealized,
        'wallet': wallet, 'equity': wallet + unrealized, 'fetched_at': datetime.now().isoformat(timespec='seconds'),
        'fields': sorted(raw), 'raw': raw,
    }


def sync_bitunix(api_key, secret, history_days, *, history_start_ms=None, history_end_ms=None):
    now = int(time.time() * 1000)
    end = min(now, int(history_end_ms)) if history_end_ms is not None else now
    all_available = int(history_days or 0) == -1
    days = max(0, int(history_days or 0))
    start = int(history_start_ms) if history_start_ms is not None else end - days * 86400000
    want_history = all_available or start < end
    if all_available:
        start = 0
    warnings, limits, failed = [], [], set()

    def read(label, fetch, id_field=None):
        try:
            result = fetch()
            if id_field and (not isinstance(result, list) or any(
                    not isinstance(r, dict) or not as_text(r.get(id_field)) for r in result)):
                raise ValueError('Malformed response or missing ' + id_field)
            return result
        except ValueError as err:
            failed.add(label)
            warnings.append(label + ': ' + str(err)[:160])
            return None

    def paged(path, params):
        return bitunix_get_all(api_key, secret, '/api/v1/futures/' + path, params)

    def history_rows(path, since, params=None):
        if since >= end:
            return []
        return fetch_windows(api_key, secret, '/api/v1/futures/' + path, since, end, query=params)

    def full_history(path):
        return paged(path, {'endTime': end}) if all_available else history_rows(path, start)

    def pending_positions():
        raw = bitunix_request(api_key, secret, 'GET', '/api/v1/futures/position/get_pending_positions', {'includeSubAccounts': 'false'})
        return raw.get('positionList', raw.get('list')) if isinstance(raw, dict) else raw

    pending = read('Open positions', pending_positions, 'positionId')
    account = read('USDT futures account', lambda: fetch_account(api_key, secret))
    current_orders = read('Pending orders', lambda: paged('trade/get_pending_orders', {}), 'orderId')
    tpsl_rows = read('Pending TP/SL', lambda: paged('tpsl/get_pending_orders', {}), 'id')
    if all(x is None for x in (pending, account, current_orders, tpsl_rows)) and not want_history:
        raise ValueError('; '.join(warnings))
    positions, orders, canceled, fills, tpsl_hist = [], [], [], [], []
    if want_history:
        positions = read('Position history', lambda: full_history('position/get_history_positions'), 'positionId')
        orders = read('Order history', lambda: history_rows('trade/get_history_orders', max(start, now - 90 * 86400000)), 'orderId')
        canceled = read('Canceled order history', lambda: history_rows('trade/get_history_orders', max(start, now - 3 * 86400000), {'queryCanceled': 'true'}), 'orderId')
        fills = read('Trade fills', lambda: full_history('trade/get_history_trades'), 'tradeId')
        tpsl_hist = read('TP/SL history', lambda: full_history('tpsl/get_history_orders'), 'id')
        if start < now - 3 * 86400000:
            limits.append('Bitunix provides canceled futures orders for the most recent 3 days.')
        if start < now - 90 * 86400000:
            limits.append('Bitunix provides other futures orders for the most recent 90 days.')
        if all(x is None for x in (pending, account, current_orders, tpsl_rows, positions, orders, canceled, fills, tpsl_hist)):
            raise ValueError('; '.join(warnings))

    open_ids = {as_text(r['positionId']) for r in pending or []}
    closed_rows = {as_text(r['positionId']): r for r in positions or []}
    with transaction() as con:
        known_open = {r[0] for r in con.execute("""SELECT bitunix_position_id FROM trade_entries WHERE source='bitunix'
            AND status IN ('open','unconfirmed') AND bitunix_position_id!=''""")}
        setting = get_setting(con, 'pnl_mode', 'auto')
    unresolved = set()
    if pending is not None:
        # History windows are by creation time. A long-lived position may have just closed outside our window.
        for pid in sorted(known_open - open_ids - closed_rows.keys()):
            result = read('Position lookup ' + pid, lambda: paged('position/get_history_positions', {'positionId': pid}), 'positionId')
            matching = next((r for r in (result or []) if as_text(r['positionId']) == pid), None)
            if matching:
                closed_rows[pid] = matching
            else:
                unresolved.add(pid)
    if unresolved:
        warnings.append(f'{len(unresolved)} positions disappeared from the open list and are awaiting confirmed history.')
    # Fills can be filtered by positionId even when the response omits it.
    # Resolve opening orders by their IDs. Concurrent trades on one symbol may have identical timestamps.
    history_orders = (orders or []) + (canceled or [])
    candidate_symbols = {o.get('symbol') for o in history_orders if not o.get('positionId') and
                         (as_float(o.get('tpPrice')) or as_float(o.get('slPrice')))}
    linked_orders = {}
    for pid, row in closed_rows.items():
        if row.get('symbol') not in candidate_symbols or len(recover_levels(row, [], tpsl_hist or [])) == 2:
            continue
        position_fills = read('Position fills ' + pid, lambda: paged('trade/get_history_trades', {'positionId': pid}), 'tradeId')
        linked_orders[pid] = {as_text(f.get('orderId')) for f in position_fills or []}
    mode = setting if setting in ('includes', 'excludes') else 'excludes'
    tpsl = index_tpsl(tpsl_rows or [])
    created = updated = recovered = 0
    with transaction() as con:
        if account is not None:
            set_setting(con, 'bitunix_account', json.dumps(account, ensure_ascii=False))
        set_setting(con, 'pnl_mode_detected', 'excludes')
        for kind, rows in (('order',current_orders),('tpsl',tpsl_rows)):
            save_records(con, kind, rows, 'pending')
        for kind, rows in (('order',orders),('order',canceled),('fill',fills),('tpsl',tpsl_hist)):
            save_records(con, kind, rows, 'history')
        for pid in unresolved:
            con.execute("UPDATE trade_entries SET status='unconfirmed' WHERE source='bitunix' AND bitunix_position_id=?", (pid,))
        for row in pending or []:
            payload = position_to_payload(row, tpsl, closed=False, mode=mode)
            kind = upsert_synced_trade(con, payload, closed=False)
            created += kind == 'created'
            updated += kind == 'updated'
        for pid, row in closed_rows.items():
            if pid in open_ids:
                continue
            payload = position_to_payload(row, {}, closed=True, mode=mode)
            levels = recover_levels(row, history_orders, tpsl_hist or [], linked_orders.get(pid, ()))
            if levels:
                payload.update(levels, sl_source='history')
                old = con.execute('SELECT payload FROM trade_entries WHERE bitunix_position_id=?', (pid,)).fetchone()
                if levels.get('stop_loss_price') and not (old and json.loads(old[0]).get('stop_loss_price')):
                    recovered += 1
            kind = upsert_synced_trade(con, payload, closed=True)
            created += kind == 'created'
            updated += kind == 'updated'
        sample = lambda rows: rows[0] if rows else None
        set_setting(con, 'bitunix_sample', json.dumps({
            'at': datetime.now().isoformat(timespec='seconds'), 'pending_count': len(open_ids) if pending is not None else None,
            'history_count': len(closed_rows), 'orders_count': len(history_orders), 'fills_count': len(fills or []),
            'tpsl_pending_count': len(tpsl_rows or []), 'pending': sample(pending), 'history': sample(list(closed_rows.values())),
            'order': sample(history_orders), 'tpsl': sample(tpsl_rows), 'account_fields': account.get('fields') if account else None,
        }, ensure_ascii=False))
    return {'ok': True, 'created': created, 'updated': updated, 'open': len(open_ids) if pending is not None else None,
            'history': len(closed_rows.keys() - open_ids), 'pending_orders': len(current_orders or []),
            'orders': len({r['orderId'] for r in history_orders}), 'fills': len(fills or []), 'tpsl_history': len(tpsl_hist or []),
            'saved': True, 'warnings': warnings, 'coverage_limits': limits, 'partial': bool(failed or unresolved),
            'history_complete': want_history and not failed and not unresolved, 'history_start_ms': start, 'history_end_ms': end,
            'account': bool(account), 'sl_recovered': recovered, 'pnl_mode': mode}

"""Key-less alternative to the API: import a position-history CSV exported from the exchange website.

The browser parses the file and lets the user map columns; this module validates, normalises and stores the rows."""
import hashlib
import json
import re
from datetime import datetime

from ..bitunix.mapping import apply_pnl
from .position_checklist import capture, template
from ..util import as_float, as_text, base_symbol, norm_side, num_or_blank

_FORMATS = ('%Y-%m-%d %H:%M:%S', '%Y-%m-%d %H:%M', '%Y/%m/%d %H:%M:%S', '%Y/%m/%d %H:%M', '%Y-%m-%dT%H:%M:%S', '%Y-%m-%dT%H:%M', '%Y-%m-%d')


def parse_dt(value):
    """Accepts ISO-like strings, 'YYYY/MM/DD HH:MM[:SS]' and unix epochs (s or ms). Returns 'YYYY-MM-DDTHH:MM' or ''."""
    s = as_text(value).strip()
    if not s:
        return ''
    if re.fullmatch(r'\d{10,13}(\.\d+)?', s):
        n = float(s)
        n = n / 1000 if n > 1e11 else n
        try:
            return datetime.fromtimestamp(n).strftime('%Y-%m-%dT%H:%M')
        except (OverflowError, OSError, ValueError):
            return ''
    s = re.sub(r'(Z|[+-]\d\d:?\d\d)$', '', s.replace('T', ' ').strip()).strip()
    for fmt in _FORMATS:
        try:
            return datetime.strptime(s, fmt.replace('T', ' ')).strftime('%Y-%m-%dT%H:%M')
        except ValueError:
            continue
    return ''


def _num(v):
    s = as_text(v).replace(',', '').replace('$', '').replace('USDT', '').strip()
    if s.endswith('%'):
        s = s[:-1]
    return as_float(s)


def _minutes_apart(a, b):
    try:
        return abs((datetime.strptime(a, '%Y-%m-%dT%H:%M') - datetime.strptime(b, '%Y-%m-%dT%H:%M')).total_seconds()) / 60
    except ValueError:
        return 1e9


def build_payload(row, includes_fees, default_market='futures'):
    symbol = as_text(row.get('symbol')).strip()
    market = as_text(row.get('market_type') or default_market).strip().lower()
    if market not in ('spot', 'futures'):
        return None, 'market must be spot or futures'
    side = norm_side(row.get('side'))
    entry, qty, lev = _num(row.get('entry_price')), _num(row.get('quantity')), _num(row.get('leverage'))
    exit_price = _num(row.get('exit_price'))
    entry_dt, exit_dt = parse_dt(row.get('open_time')), parse_dt(row.get('close_time'))
    if not symbol or side not in ('LONG', 'SHORT') or entry is None or entry <= 0 or not entry_dt:
        return None, 'needs symbol, side (long/short/buy/sell), entry price and open time'
    margin = _num(row.get('margin'))
    order_value = entry * qty if qty is not None else None
    if market == 'spot':
        lev, margin = 1, order_value
    elif (margin is None or margin <= 0) and order_value is not None and lev:
        margin = order_value / lev
    fee, funding = _num(row.get('fee')), _num(row.get('funding'))
    payload = {
        'market_type': market, 'exchange': 'Bitunix', 'entry_type': 'Trade', 'symbol': base_symbol(symbol), 'bitunix_symbol': symbol, 'side': side,
        'leverage': num_or_blank(lev), 'entry_price': entry, 'quantity': num_or_blank(qty), 'position_margin': num_or_blank(margin),
        'order_value': num_or_blank(order_value), 'entry_datetime': entry_dt, 'source': 'csv',
        'fee_paid': num_or_blank(abs(fee) if fee is not None else None), 'funding': num_or_blank(funding),
    }
    closed = bool(exit_dt) or exit_price is not None
    if closed:
        payload.update({'actual_exit_price': num_or_blank(exit_price), 'exit_datetime': exit_dt, 'margin_closed_pct': 100})
        pnl = _num(row.get('pnl'))
        if pnl is not None:
            payload['realized_pnl_raw'] = pnl
            apply_pnl(payload, 'includes' if includes_fees else 'excludes')
        elif fee is not None or funding is not None:
            payload['position_fees'] = abs(fee or 0) + (funding or 0)
    return payload, ''


def import_rows(con, rows, includes_fees=False, default_market='futures'):
    created = skipped = 0
    errors = []
    questions = template(con)
    for i, row in enumerate(rows[:5000], 1):
        if not isinstance(row, dict):
            continue
        payload, err = build_payload(row, includes_fees, default_market)
        if not payload:
            errors.append(f'row {i}: {err}')
            continue
        key = 'csv-' + hashlib.sha1('|'.join(as_text(payload.get(k)) for k in ('bitunix_symbol', 'side', 'entry_datetime', 'entry_price', 'actual_exit_price', 'quantity')).encode()).hexdigest()[:16]
        if payload['market_type'] == 'spot':
            key += '-spot'
        if con.execute('SELECT 1 FROM trade_entries WHERE bitunix_position_id=?', (key,)).fetchone():
            skipped += 1
            continue
        entry_date = payload['entry_datetime'][:10]
        same = con.execute('SELECT payload FROM trade_entries WHERE entry_date=? AND symbol=? AND side=?', (entry_date, payload['symbol'], payload['side'])).fetchall()
        duplicate = False
        for r in same:   # an API-synced twin of this position already exists
            try:
                other = json.loads(r['payload'] or '{}')
            except ValueError:
                continue
            e2 = as_float(other.get('entry_price'))
            other_market = other.get('market_type') or ('spot' if as_text(other.get('exchange')).lower() == 'spot' else 'futures')
            if other_market == payload['market_type'] and _minutes_apart(as_text(other.get('entry_datetime')), payload['entry_datetime']) <= 2 and e2 and abs(e2 - payload['entry_price']) / payload['entry_price'] < 0.001:
                duplicate = True
                break
        if duplicate:
            skipped += 1
            continue
        payload['bitunix_position_id'] = key
        capture(payload, questions)
        closed = 'exit_datetime' in payload
        con.execute('''INSERT INTO trade_entries(entry_date,exit_date,entry_type,status,symbol,side,net_pnl,achieved_r,source,bitunix_position_id,payload)
            VALUES(?,?,?,?,?,?,?,?,?,?,?)''',
            (entry_date, (payload.get('exit_datetime') or '')[:10], 'Trade', 'closed' if closed else 'open', payload['symbol'], payload['side'],
             as_float(payload.get('net_pnl')), None, 'csv', key, json.dumps(payload, ensure_ascii=False)))
        created += 1
    return {'created': created, 'skipped': skipped, 'errors': errors[:20], 'error_count': len(errors)}

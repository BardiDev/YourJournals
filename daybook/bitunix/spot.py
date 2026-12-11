"""Read-only Bitunix Spot REST sync. The caller owns the database transaction and sync lock."""
import hashlib
import http.client
import json
import re
import secrets
import time
from collections import Counter
from datetime import datetime, timezone

from .client import bitunix_sign

HOST = 'openapi.bitunix.com'
ACCOUNT = '/api/spot/v1/user/account'
TAX = '/api/spot/v1/tax/filing/page'
PENDING = '/api/spot/v1/order/pending/list'
HISTORY = '/api/spot/v1/order/history/page'
DEALS = '/api/spot/v1/order/deal/list'
READ_ENDPOINTS = frozenset({('GET', ACCOUNT), ('POST', TAX), ('POST', PENDING),
                            ('POST', HISTORY), ('POST', DEALS)})
DAY = 86400000
KINDS = ('balances', 'ledger', 'pending', 'orders', 'fills')
FIELDS = {
    'balances': ('coin', 'balance', 'balanceLocked'),
    'ledger': ('date', 'labelEn', 'account', 'outgoingAsset', 'outgoingAmount', 'incomingAsset',
               'incomingAmount', 'feeAsset', 'feeAmount', 'typeId', 'txId', 'fromAddress',
               'toAddress', 'network', 'referenceId', 'comment'),
    'orders': ('orderId', 'symbol', 'userId', 'orderType', 'type', 'side', 'status', 'amount',
               'dealAmount', 'leftAmount', 'volume', 'dealVolume', 'leftVolume', 'price',
               'avgPrice', 'progress', 'ctime', 'utime', 'base', 'quote', 'fee', 'feeCoin'),
    'fills': ('id', 'orderId', 'symbol', 'side', 'volume', 'price', 'fee', 'feeCoin', 'role', 'ctime'),
}
FIELDS['pending'] = FIELDS['orders']


class SpotError(ValueError):
    """Messages are created locally and can safely be displayed to the user."""


class SpotUnavailable(SpotError):
    """Further fill requests must wait until the next sync."""


def spot_request(key, secret, method, path, body=None):
    if (method, path) not in READ_ENDPOINTS:
        raise SpotError('Unsupported Spot query')
    wire = json.dumps(body, separators=(',', ':'), ensure_ascii=False) if body is not None else ''
    stamp, nonce = str(time.time_ns() // 1000000), secrets.token_hex(16)
    headers = {'api-key': key, 'timestamp': stamp, 'nonce': nonce, 'Content-Type': 'application/json',
               'sign': bitunix_sign(key, secret, {}, wire, nonce, stamp)}
    # HTTPSConnection uses TLS verification and never follows redirects.
    conn = http.client.HTTPSConnection(HOST, timeout=15)
    try:
        conn.request(method, path, wire.encode() if wire else None, headers)
        response = conn.getresponse()
        if response.status != 200:
            error = SpotUnavailable if response.status in (401, 403, 429) or response.status >= 500 else SpotError
            raise error(f'Spot HTTP {int(response.status)}')
        limit = 16 * 1024 * 1024
        raw = response.read(limit + 1)
        if len(raw) > limit:
            raise SpotError('Spot response too large')
        envelope = json.loads(raw, parse_float=str)
        if not isinstance(envelope, dict):
            raise SpotError('Unexpected Spot response')
        code = str(envelope.get('code', ''))
        if code != '0':
            # Avoid echoing provider messages, headers or signed requests.
            raise SpotError('Spot API error' + (' ' + code if re.fullmatch(r'-?\d{1,10}', code) else ''))
        return envelope.get('data')
    except SpotError:
        raise
    except (OSError, http.client.HTTPException):
        raise SpotUnavailable('Spot connection unavailable') from None
    except ValueError:
        raise SpotError('Could not read the Spot API response') from None
    finally:
        conn.close()


def _utc(stamp):
    return datetime.fromtimestamp(stamp / 1000, timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')


def _timestamp(value):
    if value in ('', None):
        return None
    try:
        if str(value).isdigit():
            n = int(value)
            return n if n > 10000000000 else n * 1000
        dt = datetime.fromisoformat(str(value).replace('Z', '+00:00'))
        return int((dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)).timestamp() * 1000)
    except (ValueError, OverflowError, OSError):
        return None


def _digest(value):
    data = json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(',', ':'))
    return hashlib.sha256(data.encode()).hexdigest()


def _schema(con):
    con.execute('''CREATE TABLE IF NOT EXISTS bitunix_spot_rows (
        owner TEXT, kind TEXT, pair TEXT, rid TEXT, stamp INTEGER, row_json TEXT NOT NULL,
        PRIMARY KEY(owner, kind, pair, rid))''')
    con.execute('''CREATE TABLE IF NOT EXISTS bitunix_spot_marks (
        owner TEXT, source TEXT, since_ms INTEGER, through_ms INTEGER, PRIMARY KEY(owner,source))''')
    con.execute('''CREATE TABLE IF NOT EXISTS bitunix_spot_deals (
        owner TEXT, pair TEXT, order_id TEXT, version TEXT, PRIMARY KEY(owner,pair,order_id))''')
    con.execute('''CREATE TABLE IF NOT EXISTS bitunix_spot_active (slot INTEGER PRIMARY KEY, owner TEXT)''')


def _has_schema(con):
    return bool(con.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='bitunix_spot_active'").fetchone())


def _marks(con, owner):
    return {s: {'since': a, 'through': b} for s, a, b in con.execute(
        'SELECT source,since_ms,through_ms FROM bitunix_spot_marks WHERE owner=?', (owner,))}


def read_spot(con, limit=None):
    result = {k: [] for k in KINDS}
    result['watermarks'] = {}
    if not _has_schema(con):
        return result
    active = con.execute('SELECT owner FROM bitunix_spot_active WHERE slot=1').fetchone()
    if not active:
        return result
    owner = active[0]
    for k in KINDS:
        sql = 'SELECT row_json FROM bitunix_spot_rows WHERE owner=? AND kind=? ORDER BY stamp DESC,pair,rid'
        params = (owner, k)
        if limit is not None:
            sql += ' LIMIT ?'
            params += (max(0, int(limit)),)
        result[k] = [json.loads(row[0]) for row in con.execute(sql, params)]
    result['watermarks'] = _marks(con, owner)
    return result


def export_archive(con):
    """Portable full cache, including historical partitions and the current selection."""
    archive = {'version': 1, 'active': None, 'rows': [], 'marks': [], 'deals': []}
    if not _has_schema(con):
        return archive
    active = con.execute('SELECT owner FROM bitunix_spot_active WHERE slot=1').fetchone()
    archive['active'] = active[0] if active else None
    for owner, kind, pair, rid, stamp, raw in con.execute(
            'SELECT owner,kind,pair,rid,stamp,row_json FROM bitunix_spot_rows ORDER BY owner,kind,pair,rid'):
        archive['rows'].append([owner, kind, pair, rid, stamp, json.loads(raw)])
    archive['marks'] = [list(r) for r in con.execute(
        'SELECT owner,source,since_ms,through_ms FROM bitunix_spot_marks ORDER BY owner,source')]
    archive['deals'] = [list(r) for r in con.execute(
        'SELECT owner,pair,order_id,version FROM bitunix_spot_deals ORDER BY owner,pair,order_id')]
    return archive


def restore_archive(con, archive):
    """Validate first and replace only the Spot cache under the caller's transaction."""
    if archive is None:
        if not _has_schema(con):
            return
        archive = {'version': 1, 'active': None, 'rows': [], 'marks': [], 'deals': []}
    if not isinstance(archive, dict) or archive.get('version') != 1:
        raise ValueError('Unsupported Spot archive')
    def fingerprint(value):
        return isinstance(value, str) and re.fullmatch(r'[0-9a-f]{64}', value)
    active = archive.get('active')
    if active is not None and not fingerprint(active):
        raise ValueError('Invalid active Spot partition')
    rows, marks, deals = [], [], []
    for name, length in (('rows', 6), ('marks', 4), ('deals', 4)):
        if not isinstance(archive.get(name), list):
            raise ValueError('Invalid Spot archive section')
        for r in archive[name]:
            if not isinstance(r, list) or len(r) != length or not fingerprint(r[0]):
                raise ValueError('Invalid Spot archive record')
            if name == 'rows':
                owner, kind, pair, rid, stamp, row = r
                if (kind not in KINDS or not isinstance(row, dict) or not isinstance(stamp, int)
                        or not isinstance(pair, str) or not isinstance(rid, str) or not rid
                        or any(k not in FIELDS[kind] for k in row)):
                    raise ValueError('Invalid Spot archive data')
                checked = _rows([row], kind, pair)[0]
                rows.append((owner, kind, pair, rid, stamp, json.dumps(checked, ensure_ascii=False)))
            elif name == 'marks':
                if not isinstance(r[1], str) or not all(isinstance(v, int) for v in r[2:]) or r[2] > r[3]:
                    raise ValueError('Invalid Spot archive watermark')
                marks.append(r)
            else:
                if not isinstance(r[1], str) or not isinstance(r[2], str) or not fingerprint(r[3]):
                    raise ValueError('Invalid Spot archive fill version')
                deals.append(r)
    _schema(con)
    if not con.in_transaction:
        con.execute('BEGIN')
    for name in ('rows', 'marks', 'deals', 'active'):
        con.execute('DELETE FROM bitunix_spot_' + name)
    con.executemany('INSERT INTO bitunix_spot_rows VALUES(?,?,?,?,?,?)', rows)
    con.executemany('INSERT INTO bitunix_spot_marks VALUES(?,?,?,?)', marks)
    con.executemany('INSERT INTO bitunix_spot_deals VALUES(?,?,?,?)', deals)
    if active is not None:
        con.execute('INSERT INTO bitunix_spot_active VALUES(1,?)', (active,))


def _rows(data, kind, pair='', order=None):
    key = {'balances': 'coin', 'fills': 'id', 'ledger': 'date'}.get(kind, 'orderId')
    if isinstance(data, dict) and key in data:  # single-order/fill shape in the REST specification
        data = [data]
    elif isinstance(data, dict):
        data = next((data[k] for k in ('list', 'data', 'orderList', 'dealList') if isinstance(data.get(k), list)), None)
    if not isinstance(data, list):
        raise SpotError('Unexpected Spot row list')
    rows = []
    for raw in data:
        if not isinstance(raw, dict) or raw.get(key) in ('', None):
            raise SpotError('Spot record missing its identifier')
        if pair and raw.get('symbol'):
            returned = re.sub(r'[/_-]', '', str(raw['symbol']).upper())
            if returned != re.sub(r'[/_-]', '', pair):
                raise SpotError('Spot record returned for a different pair')
        row = {k: raw[k] for k in FIELDS[kind] if k in raw and not isinstance(raw[k], (dict, list))}
        if pair:
            row['symbol'] = pair
        if order:
            row.update(orderId=order['orderId'], side=order.get('side'))
        if kind == 'balances' and any(row.get(k) in (None, '') for k in ('balance', 'balanceLocked')):
            raise SpotError('Incomplete Spot balance snapshot')
        # Preserve numeric identifiers in JavaScript without rounding int64 values.
        for k in ('id', 'orderId', 'referenceId', 'txId', 'typeId', 'userId'):
            if row.get(k) is not None:
                row[k] = str(row[k])
        rows.append(row)
    return rows


def _history(fetch, path, pair, start, end):
    is_tax = path == TAX
    kind, field = ('ledger', 'records') if is_tax else ('orders', 'data')
    size = 1000 if is_tax else 100
    rows = []
    # The tax API accepts at most one year per query. Inclusive, disjoint slices keep boundary rows.
    while start <= end:
        right = min(end, start + 365 * DAY - 1)
        page, seen, received = 1, set(), 0
        while True:
            body = {'startTime': _utc(start), 'endTime': _utc(right), 'page': page, 'pageSize': size}
            if pair:
                body['symbol'] = pair
            data = fetch('POST', path, body)
            if not isinstance(data, dict):
                raise SpotError('Unexpected Spot history page')
            raw_rows = data.get(field)
            if raw_rows is None and str(data.get('total')) == '0':
                raw_rows = []
            if not isinstance(raw_rows, list):
                raise SpotError('Unexpected Spot history page')
            page_no = data.get('current' if is_tax else 'pageNum')
            if page_no is not None and str(page_no) != str(page):
                raise SpotError('Spot history page number mismatch')
            chunk = _rows(raw_rows, kind, pair)
            total = data.get('total')
            if total is not None and not str(total).isdigit():
                raise SpotError('Invalid Spot history total')
            received += len(chunk)
            if not chunk and total is not None and received < int(total):
                raise SpotError('Incomplete Spot history pages')
            signature = _digest(chunk)
            if chunk and signature in seen and (not is_tax or page_no is None):
                raise SpotError('Spot history pagination did not advance')
            seen.add(signature)
            rows.extend(chunk)
            if (total is not None and received >= int(total)) or (total is None and len(chunk) < size):
                break
            page += 1
        start = right + 1
    return rows


def _intervals(mark, start, end):
    if not mark:
        return [(start, end)]
    if end < mark['through']:
        raise SpotError('Clock predates last Spot synchronization')
    # Revisit the tail for late bookings. Increasing the history setting also backfills older days.
    recent = max(mark['since'], mark['through'] - DAY)
    windows = []
    if start < mark['since'] and start < recent:
        windows.append((start, min(recent, mark['since']) - 1))
    windows.append((recent, end))
    return windows


def _keys(rows, kind):
    occurrences = Counter()
    for r in rows:
        if kind == 'ledger':
            # Tax records have no unique primary key. Include all legs and preserve true identical repeats.
            digest = _digest(r)
            occurrences[digest] += 1
            key = digest + ':' + str(occurrences[digest])
        else:
            key = r[{'balances': 'coin', 'pending': 'orderId', 'orders': 'orderId', 'fills': 'id'}[kind]]
            if kind == 'fills':
                key = str(r['orderId']) + ':' + str(key)
        yield str(key), _timestamp(r.get('date') or r.get('utime') or r.get('ctime')) or 0, json.dumps(r, ensure_ascii=False)


def sync_spot(con, api_key, secret, symbols, history_days=30, *, now_ms=None, request=None):
    """Sync each source independently. Failed snapshots keep their previous rows and checkpoints.

    Optional request(key, secret, method, path, body) returns decoded 'data' in offline tests.
    The caller commits the returned changes, and rolls back on SQLite error.
    """
    now = int(time.time() * 1000) if now_ms is None else int(now_ms)
    start = now - max(1, int(history_days)) * DAY
    if isinstance(symbols, str):
        symbols = re.split(r'[,\s]+', symbols)
    pairs = list(dict.fromkeys(str(s).strip().upper() for s in (symbols or []) if str(s).strip()))
    if any(not re.fullmatch(r'[A-Z0-9][A-Z0-9_/-]{1,39}', s) for s in pairs):
        raise ValueError('Invalid Spot trading pair')
    owner = _digest(['daybook-spot', api_key])
    existing = _has_schema(con)
    marks = _marks(con, owner) if existing else {}
    sources, updates, versions, retries = {}, [], [], {}
    counters = dict.fromkeys(KINDS, 0)
    transport = request or spot_request

    def fetch(method, path, body=None):
        return transport(api_key, secret, method, path, body)

    def collect(kind, pair, reader, since=start):
        source = kind + (':' + pair if pair else '')
        try:
            if marks.get(source, {}).get('through', 0) > now:
                raise SpotError('Clock predates last Spot synchronization')
            rows = reader()
        except (SpotError, OSError, ValueError, http.client.HTTPException) as e:
            sources[source] = {'ok': False, 'count': 0, 'error': str(e) if isinstance(e, SpotError) else 'Spot query failed'}
            return None
        sources[source] = {'ok': True, 'count': len(rows)}
        counters[kind] += len(rows)
        updates.append((source, kind, pair, rows, since))
        return rows

    def fetch_history(path, pair, since):
        source = ('orders:' + pair) if pair else 'ledger'
        rows = []
        for left, right in _intervals(marks.get(source), since, now):
            rows.extend(_history(fetch, path, pair, left, right))
        return rows

    collect('balances', '', lambda: _rows(fetch('GET', ACCOUNT), 'balances'), since=now)
    collect('ledger', '', lambda: fetch_history(TAX, '', start))
    for pair in pairs:
        old_orders, old_pending, saved_versions = {}, [], {}
        if existing:
            for kind, raw in con.execute('''SELECT kind,row_json FROM bitunix_spot_rows
                    WHERE owner=? AND pair=? AND kind IN ('orders','pending')''', (owner, pair)):
                row = json.loads(raw)
                old_orders[row['orderId']] = row
                if kind == 'pending':
                    old_pending.append(row)
            saved_versions = dict(con.execute('SELECT order_id,version FROM bitunix_spot_deals WHERE owner=? AND pair=?', (owner, pair)))
        pending = collect('pending', pair, lambda: _rows(fetch('POST', PENDING, {'symbol': pair}), 'pending', pair), since=now)
        # Recheck orders that left the pending snapshot, even when their creation predates the tail window.
        remaining = {r['orderId'] for r in pending} if pending is not None else set()
        missing = [r for r in old_pending if pending is not None and r['orderId'] not in remaining]
        old_start = min((_timestamp(r.get('ctime')) or start for r in missing), default=now)
        retry_key = 'orders-retry:' + pair
        old_start = min(old_start, marks.get(retry_key, {}).get('since', now))
        def orders():
            if old_start < max(start, marks.get('orders:' + pair, {}).get('through', start) - DAY):
                return _history(fetch, HISTORY, pair, min(old_start, start), now)
            return fetch_history(HISTORY, pair, start)
        history = collect('orders', pair, orders, since=min(old_start, start))
        if history is not None:
            retries[retry_key] = None
        elif old_start < now:
            retries[retry_key] = old_start
        for row in (history or []) + (pending or []):
            old_orders[row['orderId']] = row

        failures = []
        def fills():
            if history is None and pending is None and not old_orders:
                raise SpotError('Order lists unavailable for fill lookup')
            found = []
            for row in old_orders.values():
                oid = row['orderId']
                if str(row.get('status')) in ('1', '4') and str(row.get('dealVolume', '0')) in ('', '0', '0.0'):
                    continue
                version = _digest([row.get(k) for k in ('status', 'dealVolume', 'dealAmount', 'utime')])
                if saved_versions.get(oid) == version:
                    continue
                try:
                    data = fetch('POST', DEALS, {'symbol': pair, 'orderId': oid})
                    matches = _rows(data, 'fills', pair, row)
                    if not matches and str(row.get('status')) in ('2', '3', '7'):
                        raise SpotError('Fill details are not available yet')
                    found.extend(matches)
                    versions.append((owner, pair, oid, version))
                except (SpotError, OSError, ValueError, http.client.HTTPException) as e:
                    failures.append({'orderId': oid, 'error': str(e) if isinstance(e, SpotError) else 'Spot fill query failed'})
                    if isinstance(e, (SpotUnavailable, OSError, http.client.HTTPException)):
                        break
            return found
        fill_result = collect('fills', pair, fills)
        if fill_result is not None and (failures or history is None or pending is None):
            report = sources['fills:' + pair]
            report.update(ok=False, partial=True, error='Incomplete Spot fill lookup')
            if failures:
                report['orders'] = failures

    if updates:
        _schema(con)
        if not con.in_transaction:
            con.execute('BEGIN')
        con.execute('INSERT OR REPLACE INTO bitunix_spot_active(slot,owner) VALUES(1,?)', (owner,))
        for source, kind, pair, rows, since in updates:
            if kind in ('balances', 'pending'):
                con.execute('DELETE FROM bitunix_spot_rows WHERE owner=? AND kind=? AND pair=?', (owner, kind, pair))
            con.executemany('INSERT OR REPLACE INTO bitunix_spot_rows VALUES(?,?,?,?,?,?)',
                            ((owner, kind, pair, *record) for record in _keys(rows, kind)))
            previous = marks.get(source)
            if previous and kind in ('ledger', 'orders', 'fills'):
                since = min(since, previous['since'])
            if not sources[source].get('partial'):
                con.execute('INSERT OR REPLACE INTO bitunix_spot_marks VALUES(?,?,?,?)', (owner, source, since, now))
        con.executemany('INSERT OR REPLACE INTO bitunix_spot_deals VALUES(?,?,?,?)', versions)
        for source, retry in retries.items():
            if retry is None:
                con.execute('DELETE FROM bitunix_spot_marks WHERE owner=? AND source=?', (owner, source))
            else:
                con.execute('INSERT OR REPLACE INTO bitunix_spot_marks VALUES(?,?,?,?)', (owner, source, retry, now))
    ok = all(s['ok'] for s in sources.values())
    return {'ok': ok, 'partial': not ok and any(s['ok'] or s['count'] for s in sources.values()),
            'sources': sources, 'counts': counters}


"""Read-only Bitunix futures REST client with signed requests and offset pagination."""
import hashlib
import json
import secrets
import threading
import time
from http.client import HTTPException
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, HTTPRedirectHandler, build_opener


from ..config import BITUNIX_BASE


class _NoRedirect(HTTPRedirectHandler):
    # Signed private requests must never forward credential headers to another host.
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


urlopen = build_opener(_NoRedirect()).open

DAY_MS = 86_400_000
_PAGE_KEYS = ('positionList', 'orderList', 'tradeList', 'list')
_RATE_LOCK = threading.Lock()
_next_request = 0.0


def sha256_hex(value):
    return hashlib.sha256(value.encode('utf-8')).hexdigest()


def bitunix_sign(api_key, secret, query, body, nonce, timestamp):
    parts = ''.join(k + str(v) for k, v in sorted(query.items()) if v not in (None, ''))
    digest = sha256_hex(nonce + timestamp + api_key + parts + (body or ''))
    return sha256_hex(digest + secret)


def _pace():
    # The documented history endpoints permit 10 requests/second/UID.
    global _next_request
    with _RATE_LOCK:
        remaining = _next_request - time.monotonic()
        if remaining > 0:
            time.sleep(remaining)
        _next_request = time.monotonic() + 0.105


def bitunix_request(api_key, secret, method, path, query=None, body_obj=None):
    if method != 'GET' or body_obj is not None:
        raise ValueError('Daybook only supports read-only Bitunix requests')
    query = {k: v for k, v in (query or {}).items() if v not in (None, '')}
    url = BITUNIX_BASE + path + ('?' + urlencode(query) if query else '')
    for attempt in range(3):
        _pace()
        nonce = secrets.token_hex(16)
        timestamp = str(int(time.time() * 1000))
        signature = bitunix_sign(api_key, secret, query, '', nonce, timestamp)
        req = Request(url, method='GET', headers={'api-key': api_key, 'nonce': nonce, 'timestamp': timestamp,
                      'sign': signature, 'language': 'en-US', 'Content-Type': 'application/json'})
        delay = 0.5 * (2 ** attempt)
        try:
            with urlopen(req, timeout=25) as resp:
                response = json.loads(resp.read().decode('utf-8'))
        except HTTPError as err:
            status = err.code
            retry_after = (err.headers or {}).get('Retry-After', '')
            err.close()
            if str(retry_after).isdigit():
                delay = max(delay, int(retry_after))
            if status not in (408, 429, 500, 502, 503, 504) or attempt == 2 or delay > 30:
                raise ValueError(f'Bitunix HTTP {status} ({path})') from None
        except (URLError, OSError, HTTPException, UnicodeError, json.JSONDecodeError):
            if attempt == 2:
                raise ValueError(f'Could not read the Bitunix response ({path})') from None
        else:
            if not isinstance(response, dict) or 'code' not in response:
                raise ValueError(f'Unexpected Bitunix response ({path})')
            code = str(response['code'])
            if code in ('0', '0.0'):
                if 'data' not in response:
                    raise ValueError(f'Missing Bitunix response data ({path})')
                return response['data']
            if code not in ('10001', '10005', '10006') or attempt == 2:
                # The response may quote private request details. Persist only its numeric error code.
                safe_code = code if code.isdigit() else 'unknown'
                raise ValueError(f'Bitunix error {safe_code} ({path})')
        time.sleep(delay)


def _page(data, path):
    if isinstance(data, list):
        rows, total = data, None
    elif isinstance(data, dict):
        rows = next((data[k] for k in _PAGE_KEYS if isinstance(data.get(k), list)), None)
        total = data.get('total')
        if total is not None:
            try:
                total = int(str(total))
                if total < 0:
                    raise ValueError
            except ValueError:
                raise ValueError(f'Invalid Bitunix total ({path})') from None
    else:
        rows, total = None, None
    if not isinstance(rows, list) or not all(isinstance(row, dict) for row in rows):
        raise ValueError(f'Unexpected Bitunix list response ({path})')
    return rows, total


def _row_id(path, row):
    if '/tpsl/' in path:
        key = row.get('id') or row.get('orderId')
    elif path.endswith('get_history_trades'):
        key = row.get('tradeId')
    elif '/position/' in path:
        key = row.get('positionId')
    else:
        key = row.get('orderId') or row.get('id')
    if key in (None, ''):
        raise ValueError(f'Missing Bitunix record identity ({path})')
    return str(key)


def bitunix_get_all(api_key, secret, path, query, limit=100):
    if not 1 <= limit <= 100:
        raise ValueError('Bitunix page size must be between 1 and 100')
    out, seen, skip = [], set(), 0
    expected = None
    while True:
        params = dict(query, limit=limit, skip=skip)
        chunk, total = _page(bitunix_request(api_key, secret, 'GET', path, params), path)
        if expected is not None and total != expected:
            raise ValueError(f'Bitunix result changed during pagination ({path})')
        expected = total
        for row in chunk:
            rid = _row_id(path, row)
            if rid in seen:
                raise ValueError(f'Bitunix returned overlapping or repeated pages ({path})')
            seen.add(rid)
            out.append(row)
        skip += len(chunk)
        if total is not None:
            if skip > total or (not chunk and skip < total):
                raise ValueError(f'Incomplete Bitunix page ({path}, read {skip} of {total})')
            if skip == total:
                return out
        elif len(chunk) < limit:
            return out


def fetch_windows(api_key, secret, path, start_ms, end_ms, step_days=30, query=None):
    """Fetch inclusive milliseconds in bounded windows. Keep fills and TP/SL orders distinct by their own IDs."""
    span = int(step_days * DAY_MS)
    if span < 1:
        raise ValueError('History window must be positive')
    out, seen = [], set()
    cur = start_ms
    while cur <= end_ms:
        last = min(cur + span - 1, end_ms)
        params = dict(query or {}, startTime=cur, endTime=last)
        for row in bitunix_get_all(api_key, secret, path, params):
            rid = _row_id(path, row)
            if rid not in seen:
                out.append(row)
                seen.add(rid)
        cur = last + 1
    return out

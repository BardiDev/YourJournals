"""Background synchronisation.

One daemon thread wakes every 20 s, checks whether a sync is due (default every 15 minutes, configurable 5-240) and runs
it. Manual and automatic syncs share one lock, so two syncs can never overlap. Failures back off (5 min, 10 min, ...
capped at the normal interval) so a revoked key or a network outage never hammers the exchange."""
import json
import hashlib
import sys
import threading
import time
import traceback

from ..config import SYNC_AUTO_HISTORY_DAYS, SYNC_DEFAULT_MINUTES, SYNC_FIRST_HISTORY_DAYS, SYNC_MIN_MINUTES
from ..db import bump_rev, connect, get_json_setting, get_setting, set_setting, transaction
from ..security import credentials
from .sync import sync_bitunix
from .client import DAY_MS

_lock = threading.Lock()
_stop = threading.Event()
_state = {'running': False, 'last_attempt': 0.0, 'fails': 0}
CHECKPOINT = 'bitunix_futures_checkpoint'


class SyncBusy(Exception):
    pass


def interval_minutes(con):
    try:
        return max(SYNC_MIN_MINUTES, min(240, int(float(get_setting(con, 'sync_interval_min', SYNC_DEFAULT_MINUTES)))))
    except (TypeError, ValueError):
        return SYNC_DEFAULT_MINUTES


def _delay_seconds(interval, fails):
    return interval * 60 if fails == 0 else min(interval * 60, 300 * 2 ** min(fails - 1, 6))


def _key_id(key):
    return hashlib.sha256(key.encode()).hexdigest()


def _checkpoint(con, key):
    return (get_json_setting(con, CHECKPOINT, {}) or {}).get(_key_id(key), {})


def _write_checkpoint(con, key, checkpoint):
    records = get_json_setting(con, CHECKPOINT, {}) or {}
    records[_key_id(key)] = checkpoint
    set_setting(con, CHECKPOINT, json.dumps(records, separators=(',', ':')))


def _history_request(key, days, end):
    """Persist the oldest outstanding request before I/O, so a failed run or a restart can resume it."""
    with transaction() as con:
        con.execute('BEGIN IMMEDIATE')
        ck = _checkpoint(con, key)
        if days == -1 or ck.get('pending_all'):
            ck['pending_all'] = True
            _write_checkpoint(con, key, ck)
            return -1, None
        start = max(0, end - days * DAY_MS)
        if ck.get('through_ms'):
            start = min(start, max(0, ck['through_ms'] - DAY_MS))
        if 'pending_from_ms' in ck:
            start = min(start, ck['pending_from_ms'])
        ck['pending_from_ms'] = start
        _write_checkpoint(con, key, ck)
        return days, start


def status(con):
    """What the UI shows: last result (persisted) plus the next scheduled run (in memory)."""
    saved = get_json_setting(con, 'sync_status', {}) or {}
    interval = interval_minutes(con)
    enabled = get_setting(con, 'auto_sync', '1') != '0'
    key, secret = credentials.load(con)
    next_at = None
    if enabled and key and secret:
        next_at = _state['last_attempt'] + _delay_seconds(interval, _state['fails']) if _state['last_attempt'] else time.time() + 10
    return {**saved, 'running': _state['running'], 'enabled': enabled, 'interval_min': interval, 'next_at': next_at, 'fails': _state['fails']}


def run_sync(history_days, mode='manual', creds=None):
    """Runs one sync under the shared lock. Raises SyncBusy if another one is in progress (auto) or after 30 s (manual)."""
    if not _lock.acquire(blocking=(mode == 'manual'), timeout=30 if mode == 'manual' else -1):
        raise SyncBusy('A sync is already running / همگام‌سازی دیگری در حال اجراست')
    _state['running'] = True
    now = time.time()
    key = None
    try:
        key, secret = creds or credentials.load()
        if not key or not secret:
            raise ValueError('No API key saved / کلید API ذخیره نشده است')
        days = int(history_days or 0)
        if days < -1:
            raise ValueError('Invalid Bitunix history range')
        end = int(now * 1000)
        days, start = _history_request(key, days, end) if days else (0, None)
        result = sync_bitunix(key, secret, days, history_start_ms=start, history_end_ms=end)
        warnings = result.get('warnings') or []
        complete = bool(result.get('history_complete')) if days else False
        partial = bool(result.get('partial') or warnings or (days and not complete))
        result['partial'] = partial
        update = {'ok': not partial, 'partial': partial, 'mode': mode, 'last_at': now,
                  'error': warnings[0] if warnings else ('Incomplete Bitunix history' if partial else ''),
                  'created': result['created'], 'updated': result['updated'], 'open': result['open'],
                  'warnings': warnings, 'coverage_limits': result.get('coverage_limits', [])}
        with transaction() as con:
            con.execute('BEGIN IMMEDIATE')
            ck = _checkpoint(con, key)
            if days and complete:
                if days == -1:
                    ck['all_available'] = True
                    ck.pop('pending_all', None)
                elif not ck.get('all_available'):
                    ck['from_ms'] = min(start, ck.get('from_ms', start))
                ck['through_ms'] = end
                ck.pop('pending_from_ms', None)
                _write_checkpoint(con, key, ck)
            update['coverage'] = ck
            result['coverage'] = ck
            set_setting(con, 'sync_status', json.dumps(update, ensure_ascii=False))
        _state.update(fails=_state['fails'] + 1 if partial else 0, last_attempt=time.time())
        bump_rev()
        return result
    except Exception as err:
        _state.update(fails=_state['fails'] + 1, last_attempt=time.time())
        _record_failure(key, {'ok': False, 'partial': False, 'warnings': [], 'error': str(err)[:300], 'mode': mode, 'last_at': now})
        bump_rev()
        raise
    finally:
        _state['running'] = False
        _lock.release()


def _record_failure(key, update):
    with transaction() as con:
        con.execute('BEGIN IMMEDIATE')
        old = get_json_setting(con, 'sync_status', {}) or {}
        # Keep previous counts but report the history that still needs to be fetched.
        update['coverage'] = _checkpoint(con, key) if key else {}
        set_setting(con, 'sync_status', json.dumps({**old, **update}, ensure_ascii=False))


def _tick():
    con = connect()
    try:
        enabled = get_setting(con, 'auto_sync', '1') != '0'
        interval = interval_minutes(con)
        key, secret = credentials.load(con)
        completed = bool(key and _checkpoint(con, key).get('through_ms'))
    finally:
        con.close()
    if not enabled or not key or not secret:
        return
    if _state['last_attempt'] and time.time() < _state['last_attempt'] + _delay_seconds(interval, _state['fails']):
        return
    days = SYNC_AUTO_HISTORY_DAYS if completed else SYNC_FIRST_HISTORY_DAYS
    try:
        run_sync(days, 'auto', (key, secret))
    except SyncBusy:
        pass
    except Exception as err:
        print('[Daybook] auto-sync failed:', str(err)[:160], file=sys.stderr)


def _loop():
    _stop.wait(8)
    while not _stop.is_set():
        try:
            _tick()
        except Exception:
            traceback.print_exc(file=sys.stderr)
        _stop.wait(20)


def start():
    threading.Thread(target=_loop, name='daybook-sync', daemon=True).start()


def stop():
    _stop.set()

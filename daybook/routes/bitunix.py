"""Exchange connection: save credentials, run a sync now, report sync status."""
from ..bitunix import scheduler
from ..db import connect
from ..http.router import ApiError, route
from ..security import credentials
from ..util import as_text
import json


@route('GET', '/api/bitunix/futures-records')
def futures_records(req):
    kind, offset = req.arg('kind', 'order'), max(0, req.int_arg('offset'))
    if kind not in ('order', 'fill', 'tpsl'):
        raise ApiError('Unknown futures record type')
    total = req.con.execute('SELECT COUNT(*) FROM futures_exchange_records WHERE kind=?', (kind,)).fetchone()[0]
    rows = req.con.execute('''SELECT record_id,symbol,observed_as,event_ms,payload FROM futures_exchange_records
        WHERE kind=? ORDER BY event_ms DESC,record_id LIMIT 50 OFFSET ?''', (kind, offset))
    return {'total': total, 'offset': offset, 'rows': [dict(r, payload=json.loads(r['payload'])) for r in rows]}


def _run(history_days, creds=None, mode='manual'):
    try:
        result = scheduler.run_sync(history_days, mode, creds)
    except scheduler.SyncBusy as err:
        raise ApiError(str(err), 409)
    except ValueError as err:
        raise ApiError(str(err), 400)
    return result


@route('POST', '/api/bitunix/sync', tx=False, mutates=False)
def sync_with_keys(req):
    """First connection (or key rotation): validates the key by syncing, and only then stores it encrypted."""
    d = req.json
    stored_key, stored_secret = credentials.load()
    api_key = as_text(d.get('apiKey')).strip() or stored_key
    secret = as_text(d.get('apiSecret')).strip() or stored_secret
    if not api_key or not secret:
        raise ApiError('Enter the API key and secret once; read-only permission is enough. / API Key و Secret را یک بار وارد کن؛ دسترسی Read کافی است.')
    if api_key != stored_key:
        if not as_text(d.get('apiSecret')).strip():
            raise ApiError('Enter the secret for the new key / رمز کلید جدید را وارد کنید')
        con = connect()
        try:
            has_history = con.execute("SELECT 1 FROM trade_entries WHERE source='bitunix' LIMIT 1").fetchone()
            has_history = has_history or con.execute('SELECT 1 FROM futures_exchange_records LIMIT 1').fetchone()
        finally:
            con.close()
        if has_history and d.get('confirmSameFuturesAccount') is not True:
            raise ApiError('Confirm this key belongs to the same Futures account / یکسان بودن حساب فیوچرز این کلید را تأیید کنید',409)
    remember = d.get('save') is not False and str(d.get('save')).lower() != 'false'
    result = _run(int(d.get('historyDays') or 0), (api_key, secret))
    if remember:
        con = connect()
        try:
            credentials.store(con, api_key, secret)
            con.commit()
        finally:
            con.close()
    return result


@route('POST', '/api/sync-now', tx=False, mutates=False)
def sync_now(req):
    return _run(int(req.json.get('historyDays') or 30))


@route('GET', '/api/sync-status', tx=False)
def sync_status(req):
    from ..db import current_rev
    con = connect()
    try:
        return {**scheduler.status(con), 'rev': current_rev()}
    finally:
        con.close()

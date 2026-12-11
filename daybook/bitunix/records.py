"""Store exchange evidence separately so individual executions never double count a position's PnL."""
import json

from ..util import as_float, as_text, pick

ID_FIELDS = {'order': 'orderId', 'fill': 'tradeId', 'tpsl': 'id'}


def save_records(con, kind, rows, observed_as):
    if rows is None:  # unsuccessful read, preserve the last successful observation
        return
    if observed_as == 'pending':
        con.execute("UPDATE futures_exchange_records SET observed_as='previous' WHERE kind=? AND observed_as='pending'", (kind,))
    values = []
    for row in rows:
        rid = as_text(row.get(ID_FIELDS[kind]))
        if not rid:
            raise ValueError(f'Missing Bitunix {kind} ID')
        event_ms = int(as_float(pick(row, 'mtime', 'triggerTime', 'ctime')) or 0)
        values.append((kind, rid, as_text(row.get('symbol')), observed_as, event_ms, json.dumps(row, ensure_ascii=False)))
    con.executemany('''INSERT INTO futures_exchange_records(kind,record_id,symbol,observed_as,event_ms,payload)
        VALUES(?,?,?,?,?,?) ON CONFLICT(kind,record_id) DO UPDATE SET symbol=excluded.symbol,
        observed_as=excluded.observed_as,event_ms=excluded.event_ms,payload=excluded.payload''', values)

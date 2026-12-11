"""Pre-trade checklist template (the questions asked in every position form)."""
import json

from ..db import move_item, next_order
from ..http.router import ApiError, route
from ..services.position_checklist import freeze_legacy_positions
from ..util import as_text


def _options(raw):
    if isinstance(raw, str):
        raw = [x.strip() for x in raw.replace('،', ',').replace('\n', ',').split(',')]
    opts = list(dict.fromkeys(as_text(x).strip() for x in (raw or []) if as_text(x).strip()))
    if len(opts) < 2:
        raise ApiError('At least two answer options are required / حداقل دو گزینهٔ پاسخ لازم است')
    return opts


@route('POST', '/api/trade-checklist')
def save(req):
    label = as_text(req.json.get('label')).strip()
    if not label:
        raise ApiError('Title is required')
    opts = json.dumps(_options(req.json.get('options')), ensure_ascii=False)
    freeze_legacy_positions(req.con)
    if req.json.get('id'):
        req.con.execute('UPDATE trade_checklist_items SET label=?, options=? WHERE id=?', (label, opts, int(req.json['id'])))
        return {'ok': True, 'id': int(req.json['id'])}
    cur = req.con.execute('INSERT INTO trade_checklist_items(key,label,options,sort_order) VALUES(?,?,?,?)', ('', label, opts, next_order(req.con, 'trade_checklist_items')))
    req.con.execute('UPDATE trade_checklist_items SET key=? WHERE id=?', ('cl_%d' % cur.lastrowid, cur.lastrowid))
    return {'ok': True, 'id': cur.lastrowid}


@route('POST', '/api/trade-checklist-move')
def move(req):
    freeze_legacy_positions(req.con)
    move_item(req.con, 'trade_checklist_items', int(req.json['id']), int(req.json.get('dir') or 0))
    return {'ok': True}


@route('DELETE', '/api/trade-checklist')
def delete(req):
    freeze_legacy_positions(req.con)
    req.con.execute('DELETE FROM trade_checklist_items WHERE id=?', (req.int_arg('id'),))
    return {'ok': True}

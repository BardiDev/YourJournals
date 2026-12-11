"""User-editable lists ("variables"): symbols, strategies, mental states, vision, confirmations, fees, ..."""
import sqlite3

from ..db import move_item, next_order
from ..defaults import DEFAULT_VARIABLES, VARIABLE_KINDS
from ..http.router import ApiError, route
from ..util import as_text


def _kind(v):
    kind = as_text(v)
    if kind not in VARIABLE_KINDS:
        raise ApiError('Unknown list: ' + kind)
    return kind


def _label(v):
    label = as_text(v).strip()
    if not label:
        raise ApiError('Value is required / مقدار لازم است')
    return label[:80]


@route('POST', '/api/variables')
def save(req):
    d = req.json
    label = _label(d.get('label'))
    try:
        if d.get('id'):
            old = req.con.execute('SELECT kind,label FROM variables WHERE id=?', (int(d['id']),)).fetchone()
            req.con.execute('UPDATE variables SET label=? WHERE id=?', (label, int(d['id'])))
            if old and old['kind'] == 'task_priorities':
                req.con.execute('UPDATE tasks SET priority=? WHERE priority=?', (label, old['label']))
                req.con.execute('UPDATE milestones SET priority=? WHERE priority=?', (label, old['label']))
            return {'ok': True, 'id': int(d['id'])}
        kind = _kind(d.get('kind'))
        cur = req.con.execute('INSERT INTO variables(kind,label,sort_order) VALUES(?,?,?)', (kind, label, next_order(req.con, 'variables', 'kind=?', (kind,))))
        return {'ok': True, 'id': cur.lastrowid}
    except sqlite3.IntegrityError:
        raise ApiError('This value already exists / این مقدار از قبل وجود دارد', 409)


@route('POST', '/api/variables-move')
def move(req):
    row = req.con.execute('SELECT kind FROM variables WHERE id=?', (int(req.json['id']),)).fetchone()
    if row:
        move_item(req.con, 'variables', int(req.json['id']), int(req.json.get('dir') or 0), 'kind=?', (row['kind'],))
    return {'ok': True}


@route('POST', '/api/variables-reset')
def reset(req):
    kind = _kind(req.json.get('kind'))
    req.con.execute('DELETE FROM variables WHERE kind=?', (kind,))
    req.con.executemany('INSERT OR IGNORE INTO variables(kind,label,sort_order) VALUES(?,?,?)', [(kind, str(x), i) for i, x in enumerate(DEFAULT_VARIABLES[kind])])
    return {'ok': True}


@route('DELETE', '/api/variables')
def delete(req):
    req.con.execute('DELETE FROM variables WHERE id=?', (req.int_arg('id'),))
    return {'ok': True}

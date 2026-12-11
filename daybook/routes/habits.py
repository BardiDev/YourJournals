"""Daily checklist ("habits"): items and per-day status."""
from ..db import move_item, next_order
from ..http.router import ApiError, route
from ..util import as_text


@route('POST', '/api/checklist-status')
def set_status(req):
    d = req.json
    req.con.execute('''INSERT INTO checklist_entries(entry_date,item_id,status) VALUES(?,?,?)
        ON CONFLICT(entry_date,item_id) DO UPDATE SET status=excluded.status''', (as_text(d['entry_date']), int(d['item_id']), as_text(d['status'])))
    return {'ok': True}


@route('POST', '/api/checklist-items')
def save_item(req):
    label = as_text(req.json.get('label')).strip()
    if not label:
        raise ApiError('Title is required / عنوان مورد لازم است')
    if req.json.get('id'):
        req.con.execute('UPDATE checklist_items SET label=? WHERE id=?', (label, int(req.json['id'])))
        return {'ok': True, 'id': int(req.json['id'])}
    cur = req.con.execute('INSERT INTO checklist_items(label,sort_order) VALUES(?,?)', (label, next_order(req.con, 'checklist_items')))
    return {'ok': True, 'id': cur.lastrowid}


@route('POST', '/api/checklist-move')
def move(req):
    move_item(req.con, 'checklist_items', int(req.json['id']), int(req.json.get('dir') or 0))
    return {'ok': True}


@route('DELETE', '/api/checklist-items')
def delete(req):
    i = req.int_arg('id')
    req.con.execute('DELETE FROM checklist_items WHERE id=?', (i,))
    req.con.execute('DELETE FROM checklist_entries WHERE item_id=?', (i,))
    return {'ok': True}

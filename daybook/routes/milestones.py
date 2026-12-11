"""Milestone CRUD. Work items are dated tasks with an optional milestone assignment."""
from datetime import date

from ..db import update_fields
from ..http.router import ApiError, route
from ..util import as_text


def planning_date(raw):
    value = as_text(raw).strip()
    try:
        if date.fromisoformat(value).isoformat() == value:
            return value
    except ValueError:
        pass
    raise ApiError('Invalid date / تاریخ نامعتبر است')


@route('POST', '/api/milestones')
def save(req):
    data = req.json
    fields = {}
    if 'title' in data:
        fields['title'] = as_text(data['title']).strip()[:300]
        if not fields['title']:
            raise ApiError('A title is required / عنوان لازم است')
    if 'description' in data:
        fields['description'] = as_text(data['description']).strip()[:4000]
    if 'target_date' in data:
        fields['target_date'] = planning_date(data['target_date']) if data['target_date'] else ''
    if 'priority' in data:
        fields['priority'] = as_text(data['priority']).strip()[:80]
    if 'status' in data:
        if data['status'] not in ('open', 'closed'):
            raise ApiError('Invalid milestone status / وضعیت مرحله نامعتبر است')
        fields['status'] = data['status']
    if data.get('id'):
        rid = int(data['id'])
        if not req.con.execute('SELECT 1 FROM milestones WHERE id=?', (rid,)).fetchone():
            raise ApiError('Milestone not found / مرحله پیدا نشد', 404)
        update_fields(req.con, 'milestones', rid, fields, fields)
    else:
        if not fields.get('title'):
            raise ApiError('A title is required / عنوان لازم است')
        cur = req.con.execute('INSERT INTO milestones(title,description,target_date,priority,status) VALUES(?,?,?,?,?)',
                              (fields['title'], fields.get('description', ''), fields.get('target_date', ''),
                               fields.get('priority', ''), fields.get('status', 'open')))
        rid = cur.lastrowid
    return {'ok': True, 'id': rid}


@route('DELETE', '/api/milestones')
def delete(req):
    req.con.execute('DELETE FROM milestones WHERE id=?', (req.int_arg('id'),))
    return {'ok': True}

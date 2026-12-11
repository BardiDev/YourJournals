"""Goal lists (weekly / monthly / ... fully user-defined) and the goals inside them."""
from ..db import move_item, next_order, update_fields
from ..http.router import ApiError, route
from ..util import as_text


@route('POST', '/api/goal-lists')
def save_list(req):
    name, name_en = as_text(req.json.get('name')).strip(), as_text(req.json.get('name_en')).strip()
    if not (name or name_en):
        raise ApiError('Name is required')
    if req.json.get('id'):
        update_fields(req.con, 'goal_lists', int(req.json['id']), {'name': name, 'name_en': name_en}, ['name', 'name_en'])
        return {'ok': True, 'id': int(req.json['id'])}
    cur = req.con.execute('INSERT INTO goal_lists(name,name_en,sort_order) VALUES(?,?,?)', (name, name_en, next_order(req.con, 'goal_lists')))
    return {'ok': True, 'id': cur.lastrowid}


@route('POST', '/api/goal-lists-move')
def move_list(req):
    move_item(req.con, 'goal_lists', int(req.json['id']), int(req.json.get('dir') or 0))
    return {'ok': True}


@route('DELETE', '/api/goal-lists')
def delete_list(req):
    lid = req.int_arg('id')
    req.con.execute('DELETE FROM goals WHERE list_id=?', (lid,))
    req.con.execute('DELETE FROM goal_lists WHERE id=?', (lid,))
    return {'ok': True}


@route('POST', '/api/goals')
def save_goal(req):
    d, upd = req.json, {}
    if 'title' in d:
        title = as_text(d['title']).strip()
        if not title:
            raise ApiError('Title is required')
        upd['title'] = title[:300]
    if 'note' in d:
        upd['note'] = as_text(d['note'])[:2000]
    if 'due_date' in d:
        upd['due_date'] = as_text(d['due_date'])[:10]
    if 'progress' in d:
        upd['progress'] = max(0, min(100, int(float(d['progress'] or 0))))
    if 'done' in d:
        upd['done'] = 1 if d['done'] in (1, True, '1', 'true') else 0
        if upd['done']:
            upd['progress'] = 100
    if 'list_id' in d:
        upd['list_id'] = int(d['list_id'])
    if d.get('id'):
        update_fields(req.con, 'goals', int(d['id']), upd, ['title', 'note', 'due_date', 'progress', 'done', 'list_id'])
        return {'ok': True, 'id': int(d['id'])}
    if not upd.get('title') or not upd.get('list_id'):
        raise ApiError('Title and list are required')
    cur = req.con.execute('INSERT INTO goals(list_id,title,note,progress,done,due_date,sort_order) VALUES(?,?,?,?,?,?,?)',
                          (upd['list_id'], upd['title'], upd.get('note', ''), upd.get('progress', 0), upd.get('done', 0), upd.get('due_date', ''),
                           next_order(req.con, 'goals', 'list_id=?', (upd['list_id'],))))
    return {'ok': True, 'id': cur.lastrowid}


@route('POST', '/api/goals-move')
def move_goal(req):
    row = req.con.execute('SELECT list_id FROM goals WHERE id=?', (int(req.json['id']),)).fetchone()
    if row:
        move_item(req.con, 'goals', int(req.json['id']), int(req.json.get('dir') or 0), 'list_id=?', (row['list_id'],))
    return {'ok': True}


@route('DELETE', '/api/goals')
def delete_goal(req):
    req.con.execute('DELETE FROM goals WHERE id=?', (req.int_arg('id'),))
    return {'ok': True}

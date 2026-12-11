"""Rules: three categories (life, trade, values), each a list of clauses ("band") with optional sub-clauses."""
from ..db import move_item, next_order
from ..http.router import ApiError, route
from ..util import as_text

CATEGORIES = ('life', 'trade', 'values')


@route('POST', '/api/rules')
def save(req):
    d = req.json
    category = as_text(d.get('category') or 'life')
    if category not in CATEGORIES:
        raise ApiError('Invalid category')
    kind = 'clause' if d.get('kind') == 'clause' else 'band'
    title, body = as_text(d.get('title')).strip(), as_text(d.get('body')).strip()
    if kind == 'band' and not title:
        raise ApiError('Title is required')
    if kind == 'clause' and not (body or title):
        raise ApiError('Text is required')
    if d.get('id'):
        req.con.execute('UPDATE rules SET title=?, body=?, updated_at=CURRENT_TIMESTAMP WHERE id=?', (title, body, int(d['id'])))
        return {'ok': True, 'id': int(d['id'])}
    parent = int(d['parent_id']) if d.get('parent_id') else None
    if kind == 'clause':
        par = req.con.execute('SELECT category FROM rules WHERE id=? AND kind=?', (parent, 'band')).fetchone() if parent else None
        if not par:
            raise ApiError('Parent clause not found')
        category = par['category']
    cur = req.con.execute('INSERT INTO rules(category,parent_id,kind,title,body,sort_order) VALUES(?,?,?,?,?,?)',
                          (category, parent, kind, title, body, next_order(req.con, 'rules', 'category=? AND parent_id IS ?', (category, parent))))
    return {'ok': True, 'id': cur.lastrowid}


@route('POST', '/api/rules-move')
def move(req):
    row = req.con.execute('SELECT category, parent_id FROM rules WHERE id=?', (int(req.json['id']),)).fetchone()
    if row:
        move_item(req.con, 'rules', int(req.json['id']), int(req.json.get('dir') or 0), 'category=? AND parent_id IS ?', (row['category'], row['parent_id']))
    return {'ok': True}


@route('DELETE', '/api/rules')
def delete(req):
    rid = req.int_arg('id')
    req.con.execute('DELETE FROM rules WHERE parent_id=?', (rid,))
    req.con.execute('DELETE FROM rules WHERE id=?', (rid,))
    return {'ok': True}

"""Daily tasks (manual ones plus those generated from the journal's "tomorrow" section)."""
from ..db import move_item, next_order, update_fields
from ..http.router import ApiError, route
from ..services.tasks_sync import edit_source_line
from ..util import as_text
from .milestones import planning_date


@route('POST', '/api/tasks')
def save(req):
    d = req.json
    upd = {}
    if 'text' in d:
        txt = as_text(d['text']).strip()
        if not txt:
            raise ApiError('Text is required')
        upd['text'] = txt[:300]
        if len(txt.splitlines()) > 1:
            raise ApiError('Use one line per task / هر کار را در یک خط بنویسید')
    if 'priority' in d:
        upd['priority'] = as_text(d['priority']).strip()[:80]
    if 'milestone_id' in d:
        mid = int(d['milestone_id']) if d['milestone_id'] not in (None, '') else None
        if mid is not None and not req.con.execute('SELECT 1 FROM milestones WHERE id=?', (mid,)).fetchone():
            raise ApiError('Milestone not found / مرحله پیدا نشد')
        upd['milestone_id'] = mid
    if 'done' in d:
        upd['done'] = 1 if d['done'] in (1, True, '1', 'true') else 0
        upd['status'] = 'done' if upd['done'] else 'todo'
    if 'status' in d:
        if d['status'] not in ('todo', 'doing', 'done'):
            raise ApiError('Invalid task status / وضعیت کار نامعتبر است')
        upd['status'] = d['status']
        upd['done'] = int(d['status'] == 'done')
    if 'task_date' in d:
        upd['task_date'] = planning_date(d['task_date'])
    if d.get('id'):
        task = req.con.execute('SELECT * FROM tasks WHERE id=?', (int(d['id']),)).fetchone()
        if not task:
            raise ApiError('Task not found / کار پیدا نشد', 404)
        moving = 'task_date' in upd and upd['task_date'] != task['task_date']
        if moving:
            upd['sort_order'] = next_order(req.con, 'tasks', 'task_date=?', (upd['task_date'],))
        if task['source'] == 'journal':
            if moving:
                edit_source_line(req.con, task, remove=True)
                upd.update(source='manual', source_date='', journal_order=None)
            elif any(key in upd and upd[key] != task[key] for key in ('text', 'done')):
                edit_source_line(req.con, task, text=upd.get('text'), done=upd.get('done'))
        update_fields(req.con, 'tasks', task['id'], upd, upd)
        return {'ok': True, 'id': task['id']}
    if not upd.get('text') or not upd.get('task_date'):
        raise ApiError('Text and date are required')
    cur = req.con.execute("INSERT INTO tasks(task_date,text,done,status,priority,milestone_id,sort_order) VALUES(?,?,?,?,?,?,?)",
                          (upd['task_date'], upd['text'], upd.get('done', 0), upd.get('status', 'todo'),
                           upd.get('priority', ''), upd.get('milestone_id'), next_order(req.con, 'tasks', 'task_date=?', (upd['task_date'],))))
    return {'ok': True, 'id': cur.lastrowid}


@route('POST', '/api/tasks-move')
def move(req):
    row = req.con.execute('SELECT task_date FROM tasks WHERE id=?', (int(req.json['id']),)).fetchone()
    if row:
        move_item(req.con, 'tasks', int(req.json['id']), int(req.json.get('dir') or 0), 'task_date=?', (row['task_date'],))
    return {'ok': True}


@route('DELETE', '/api/tasks')
def delete(req):
    task = req.con.execute('SELECT * FROM tasks WHERE id=?', (req.int_arg('id'),)).fetchone()
    if task:
        if task['source'] == 'journal':
            edit_source_line(req.con, task, remove=True)
        req.con.execute('DELETE FROM tasks WHERE id=?', (task['id'],))
    return {'ok': True}

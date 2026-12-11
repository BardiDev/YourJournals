"""Local free notes, with version checks for saves and deletes."""
import sqlite3

from ..http.router import ApiError, route
from ..services.notes import NOTE_COLUMNS, NOTE_ORDER, backlinks, note_key, note_text, note_timestamp, positive_integer


def detail(con, note_id):
    row = con.execute(f'SELECT {NOTE_COLUMNS} FROM free_notes WHERE id = ?', (note_id,)).fetchone()
    if not row:
        raise ApiError('Note not found / یادداشت پیدا نشد', 404)
    return dict(row, backlinks=backlinks(con, note_id, row['title']))


@route('GET', '/api/notes')
def listing(req):
    if 'id' in req.query:
        return detail(req.con, positive_integer(req.arg('id'), 'id'))
    query = note_key(req.arg('q').strip())
    select = 'SELECT id, title, updated_at FROM free_notes'
    if query:
        req.con.create_function('note_key', 1, note_key, deterministic=True)
        rows = req.con.execute(f'{select} WHERE instr(title_key, ?) OR instr(note_key(body), ?) ORDER BY {NOTE_ORDER}', (query, query))
    else:
        rows = req.con.execute(f'{select} ORDER BY {NOTE_ORDER}')
    return {'notes': [dict(row) for row in rows]}


def conflict():
    return ApiError('Note changed or was deleted / یادداشت تغییر کرده یا حذف شده است', 409)


@route('POST', '/api/notes')
def save(req):
    data = req.json
    title, key, body = note_text(data)
    timestamp = note_timestamp()
    try:
        if data.get('id') is None:
            cursor = req.con.execute('INSERT INTO free_notes(title, title_key, body, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
                                     (title, key, body, timestamp, timestamp))
            note_id = cursor.lastrowid
        else:
            note_id = positive_integer(data['id'], 'id')
            version = positive_integer(data.get('version'), 'version')
            cursor = req.con.execute('''UPDATE free_notes SET title = ?, title_key = ?, body = ?, updated_at = ?, version = version + 1
                                        WHERE id = ? AND version = ?''', (title, key, body, timestamp, note_id, version))
            if cursor.rowcount == 0:
                raise conflict()
    except sqlite3.IntegrityError as exc:
        if 'free_notes.title_key' not in str(exc):
            raise
        raise ApiError('A note already has this title / این عنوان پیش‌تر استفاده شده است', 409) from exc
    return detail(req.con, note_id)


@route('DELETE', '/api/notes')
def delete(req):
    note_id = positive_integer(req.arg('id'), 'id')
    version = positive_integer(req.arg('version'), 'version')
    cursor = req.con.execute('DELETE FROM free_notes WHERE id = ? AND version = ?', (note_id, version))
    if cursor.rowcount == 0:
        raise conflict()
    return {'ok': True}

"""Local calendar appointments, reminder preferences and file import."""
from datetime import date, time

from ..http.router import ApiError, route
from ..services.ical import import_calendar
from ..util import as_text


@route('POST', '/api/events')
def save(req):
    d = req.json
    title = as_text(d.get('title')).strip()
    if not title:
        raise ApiError('Title is required')
    day = date.fromisoformat(d.get('event_date', '')).isoformat()
    raw = as_text(d.get('event_time'))
    clock = time.fromisoformat(raw).strftime('%H:%M') if raw else ''
    lead = d.get('remind_minutes')
    lead = None if lead in (None, '') else int(lead)
    if lead is not None and (not clock or not 0 <= lead <= 10080):
        raise ApiError('Set an event time and a valid reminder')
    values = (day, clock, title, as_text(d.get('category') or 'personal'), as_text(d.get('note')), int(not clock), lead)
    if d.get('id'):
        rid = int(d['id'])
        cur = req.con.execute('UPDATE events SET event_date=?,event_time=?,title=?,category=?,note=?,all_day=?,remind_minutes=? WHERE id=?', (*values, rid))
        if not cur.rowcount:
            raise ApiError('Event not found', 404)
    else:
        cur = req.con.execute('INSERT INTO events(event_date,event_time,title,category,note,all_day,remind_minutes) VALUES(?,?,?,?,?,?,?)', values)
        rid = cur.lastrowid
    return {'ok': True, 'id': rid}


@route('POST', '/api/events/import')
def upload(req):
    return import_calendar(req.con, req.json.get('content'), as_text(req.json.get('zone') or 'UTC'))


@route('DELETE', '/api/events')
def delete(req):
    req.con.execute('DELETE FROM events WHERE id=?', (req.int_arg('id'),))
    return {'ok': True}

"""Daily journal entries (rich text sections, mood tags, custom sections in `extra`)."""
import json

from ..http.router import ApiError, route
from ..services.tasks_sync import sync_tomorrow_tasks
from ..util import as_text

FIELDS = ['title', 'body', 'mood', 'mood_tags', 'mood_score', 'energy', 'focus', 'gratitude', 'day_events', 'thoughts_feelings',
          'self_insight', 'positive_events', 'negative_events', 'tomorrow_focus', 'free_note', 'extra']


def _clean_tags(raw):
    try:
        tags = json.loads(raw) if isinstance(raw, str) else raw
    except (TypeError, ValueError):
        tags = []
    if not isinstance(tags, list):
        tags = []
    return json.dumps(list(dict.fromkeys(str(x).strip() for x in tags if str(x).strip()))[:40], ensure_ascii=False)


def _clean_extra(raw):
    if isinstance(raw, dict):
        return json.dumps(raw, ensure_ascii=False)
    return raw if isinstance(raw, str) and raw.strip().startswith('{') else '{}'


def _score(v):
    try:
        return max(0, min(10, int(v if v not in (None, '') else 5)))
    except (TypeError, ValueError):
        return 5


@route('POST', '/api/journal')
def save(req):
    data = dict(req.json)
    date = as_text(data.get('entry_date')).strip()
    if not date:
        raise ApiError('Date is required / تاریخ یادداشت لازم است')
    prior = req.con.execute('SELECT tomorrow_focus FROM journal_entries WHERE entry_date=?', (date,)).fetchone()
    previous = (prior['tomorrow_focus'] or '') if prior else ''
    original = data.get('original_tomorrow_focus', previous)
    if original != previous:
        if data.get('tomorrow_focus', '') != original:
            raise ApiError('The task plan changed. Reload to review it / برنامه کارها تغییر کرده است. صفحه را تازه کنید', 409)
        data['tomorrow_focus'] = previous
    data['mood_tags'] = _clean_tags(data.get('mood_tags', '[]'))
    data['extra'] = _clean_extra(data.get('extra', '{}'))
    for k in ('mood_score', 'energy', 'focus'):
        data[k] = _score(data.get(k))
    values = [data.get(k, '') for k in FIELDS]
    cols, marks = ','.join(FIELDS), ','.join(['?'] * len(FIELDS))
    updates = ','.join(f'{f}=excluded.{f}' for f in FIELDS)
    req.con.execute(f'''INSERT INTO journal_entries(entry_date,{cols},updated_at) VALUES(?,{marks},CURRENT_TIMESTAMP)
        ON CONFLICT(entry_date) DO UPDATE SET {updates},updated_at=CURRENT_TIMESTAMP''', [date] + values)
    sync_tomorrow_tasks(req.con, date, data.get('tomorrow_focus', ''), previous)
    return {'ok': True}


@route('DELETE', '/api/journal')
def delete(req):
    date = req.arg('date')
    req.con.execute('DELETE FROM journal_entries WHERE entry_date=?', (date,))
    req.con.execute("DELETE FROM tasks WHERE source='journal' AND source_date=?", (date,))
    return {'ok': True}

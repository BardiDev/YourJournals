"""A one-word read of the market for each day (Bullish / Bearish / Range / ... - the list is a user variable)."""
import re

from ..http.router import ApiError, route
from ..util import as_text


@route('POST', '/api/market-day')
def save(req):
    day = as_text(req.json.get('day')).strip()
    if not re.fullmatch(r'\d{4}-\d{2}-\d{2}', day):
        raise ApiError('Invalid date')
    vision, note = as_text(req.json.get('vision')).strip()[:80], as_text(req.json.get('note')).strip()[:500]
    if not vision and not note:
        req.con.execute('DELETE FROM market_days WHERE day=?', (day,))
    else:
        req.con.execute('INSERT INTO market_days(day,vision,note) VALUES(?,?,?) ON CONFLICT(day) DO UPDATE SET vision=excluded.vision, note=excluded.note', (day, vision, note))
    return {'ok': True}

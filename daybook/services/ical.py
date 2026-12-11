"""Import single VEVENT appointments from a local iCalendar export. No URL fetching."""
import hashlib
import re
from datetime import datetime, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError


def _text(value):
    return re.sub(r'\\([nN,;\\])', lambda m: '\n' if m[1].lower() == 'n' else m[1], value)


def _start(header, raw, target_zone):
    if re.fullmatch(r'\d{8}', raw):
        return datetime.strptime(raw, '%Y%m%d').date().isoformat(), ''
    utc = raw.endswith('Z')
    dt = datetime.strptime(raw.rstrip('Z'), '%Y%m%dT%H%M%S')
    zone = re.search(r';TZID=("[^"]+"|[^;]+)', header, re.I)
    if utc or zone:
        dt = dt.replace(tzinfo=timezone.utc if utc else ZoneInfo(zone[1].strip('"')))
        try:
            dt = dt.astimezone(ZoneInfo(target_zone))
        except ZoneInfoNotFoundError:
            # Browser and server run on the same local computer.
            dt = dt.astimezone()
    return dt.date().isoformat(), dt.strftime('%H:%M')


def import_calendar(con, content, target_zone):
    if not isinstance(content, str) or len(content.encode('utf-8')) > 2_000_000:
        raise ValueError('Calendar exceeds 2 MB')
    lines = re.sub(r'\n[ \t]', '', content.replace('\r\n', '\n')).strip('\ufeff \n').splitlines()
    if not lines or lines[0].upper() != 'BEGIN:VCALENDAR' or lines[-1].upper() != 'END:VCALENDAR':
        raise ValueError('Invalid iCalendar file')
    result = dict(created=0, updated=0, skipped=0)
    fields = None
    depth = 0
    for line in lines:
        if line.upper() == 'BEGIN:VEVENT':
            fields, depth = {}, 0
        elif fields is None:
            continue
        elif line.upper() == 'END:VEVENT':
            try:
                if any(k in fields for k in ('RRULE','RDATE','RECURRENCE-ID','EXDATE')) or fields.get('STATUS', ('',''))[1] == 'CANCELLED':
                    raise ValueError('Series and cancellations are unsupported')
                date, time = _start(*fields['DTSTART'], target_zone)
                title = _text(fields['SUMMARY'][1]).strip()
                if not title:
                    raise ValueError('Missing title')
                note = _text(fields.get('DESCRIPTION', ('',''))[1])
                uid = fields.get('UID', ('',''))[1] or hashlib.sha256((date+time+title).encode()).hexdigest()
                row = con.execute('SELECT id FROM events WHERE ical_uid=?', (uid,)).fetchone()
                values = (date, time, title, note, int(not time))
                if row:
                    con.execute('UPDATE events SET event_date=?,event_time=?,title=?,note=?,all_day=? WHERE id=?', (*values, row[0]))
                    result['updated'] += 1
                else:
                    con.execute('INSERT INTO events(event_date,event_time,title,note,all_day,ical_uid) VALUES(?,?,?,?,?,?)', (*values, uid))
                    result['created'] += 1
            except (KeyError, ValueError, ZoneInfoNotFoundError):
                result['skipped'] += 1
            fields = None
        elif line.upper().startswith('BEGIN:'):
            depth += 1
        elif line.upper().startswith('END:'):
            depth = max(0, depth - 1)
        elif not depth:
            header, sep, value = line.partition(':')
            if sep:
                fields[header.split(';')[0].upper()] = (header, value)
    return result


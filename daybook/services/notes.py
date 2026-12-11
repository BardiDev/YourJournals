"""Text normalization, wiki references and backup records for free notes."""
import re
from datetime import datetime, timezone
from unicodedata import normalize

NOTE_COLUMNS = 'id, title, body, version, created_at, updated_at'
NOTE_ORDER = 'updated_at DESC, id DESC'
MAX_NOTE_TITLE = 200
MARKDOWN_TOKEN = re.compile(r'`[^`]+`|\[[^\]\n]+\]\(https?://[^\s)]+\)|\[\[([^\[\]\n]+)\]\]')


def note_key(text):
    return normalize('NFKC', normalize('NFKC', text).casefold())


def note_text(data):
    title = data.get('title')
    body = data.get('body', '')
    if not isinstance(title, str) or not title.strip():
        raise ValueError('A note title is required / عنوان یادداشت الزامی است')
    title = title.strip()
    if len(title) > MAX_NOTE_TITLE or len(title.splitlines()) != 1:
        raise ValueError(f'Use a single-line title of at most {MAX_NOTE_TITLE} characters / عنوان یادداشت بیش از حد طولانی است')
    if not isinstance(body, str):
        raise ValueError('Note body must be text / محتوای یادداشت باید متن باشد')
    return title, note_key(title), body


def positive_integer(value, label):
    if type(value) is str and value.isascii() and value.isdecimal() and len(value) <= 16:
        value = int(value)
    if type(value) is not int or not 1 <= value < 2**53:
        raise ValueError(f'Invalid note {label} / شناسه یا نسخهٔ یادداشت نامعتبر است')
    return value


def note_timestamp():
    return datetime.now(timezone.utc).isoformat(timespec='microseconds').replace('+00:00', 'Z')


def reference_keys(body):
    in_code = False
    for line in body.replace('\r', '').split('\n'):
        if line.lstrip().startswith('```'):
            in_code = not in_code
        elif not in_code:
            for match in MARKDOWN_TOKEN.finditer(line):
                if match[1]:
                    yield note_key(match[1].partition('|')[0].strip())


def backlinks(con, note_id, title):
    target = note_key(title)
    sources = con.execute(f'SELECT id, title, body FROM free_notes WHERE id <> ? ORDER BY {NOTE_ORDER}', (note_id,))
    return [{'id': row['id'], 'title': row['title']} for row in sources
            if target in reference_keys(row['body'])]


def export_notes(con):
    return [dict(row) for row in con.execute(f'SELECT {NOTE_COLUMNS} FROM free_notes ORDER BY id')]


def restore_notes(con, entries):
    current = {row['id']: row for row in export_notes(con)}
    records = []
    for entry in entries:
        note_id = positive_integer(entry.get('id'), 'id')
        version = positive_integer(entry.get('version'), 'version')
        title, key, body = note_text(entry)
        previous = current.get(note_id)
        if previous:
            changed = previous['title'] != title or previous['body'] != body
            version = max(version, previous['version'] + int(changed))
        created_at, updated_at = entry.get('created_at'), entry.get('updated_at')
        for timestamp in (created_at, updated_at):
            if not isinstance(timestamp, str) or len(timestamp) > 40:
                raise ValueError('Invalid note timestamp / زمان یادداشت نامعتبر است')
            datetime.fromisoformat(timestamp.replace('Z', '+00:00'))
        records.append((note_id, title, key, body, version, created_at, updated_at))
    con.execute('DELETE FROM free_notes')
    con.executemany('INSERT INTO free_notes(id, title, title_key, body, version, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)', records)

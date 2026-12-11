"""Synchronize one journal planning line with one dated task, retaining task identity across edits."""
import re
from collections import defaultdict, deque
from datetime import date, timedelta

from ..util import as_text

_BULLET = re.compile(r'^(\s*(?:(?:[-*•–]|\d+[.)])\s+)?)' r'(\[[ xX]?\]\s*)?')
# Accept compact list markers produced by older versions as well.
_COMPACT = re.compile(r'^(\s*[-*•–]\s*)(\[[ xX]?\]\s*)?')


def _line_parts(line):
    prefix = _COMPACT.match(line) or _BULLET.match(line)
    marker = prefix.group(2)
    return prefix.group(1), marker, line[prefix.end():].strip()[:300]


def parse_task_lines(text):
    return [title for _, _, title in map(_line_parts, as_text(text).splitlines()) if title]


def _checked(marker):
    return int('x' in marker.lower()) if marker is not None else None


def _pools(rows):
    by_title = defaultdict(deque)
    for row in rows:
        by_title[row['text']].append(row)
    return by_title


def sync_tomorrow_tasks(con, entry_date, text, previous=''):
    try:
        target = (date.fromisoformat(entry_date) + timedelta(days=1)).isoformat()
    except (ValueError, OverflowError):
        return
    existing = con.execute("""SELECT * FROM tasks WHERE task_date=? AND source='journal' AND source_date=?
                              ORDER BY journal_order IS NULL, journal_order, id""", (target, entry_date)).fetchall()
    # Existing rows may predate journal_order or may have a separate, user-chosen board order.
    by_title = _pools(existing)
    ordered, previous_checks = [], {}
    for _, marker, title in map(_line_parts, as_text(previous).splitlines()):
        if by_title[title]:
            row = by_title[title].popleft()
            ordered.append(row)
            previous_checks[row['id']] = _checked(marker)
    used = {row['id'] for row in ordered}
    ordered.extend(row for row in existing if row['id'] not in used)

    lines = [(marker, title) for _, marker, title in map(_line_parts, as_text(text).splitlines()) if title]
    matches = [ordered[i] if i < len(ordered) and ordered[i]['text'] == title else None
               for i, (_, title) in enumerate(lines)]
    fixed = {row['id'] for row in matches if row is not None}
    by_title = _pools(row for row in ordered if row['id'] not in fixed)
    for i, (_, title) in enumerate(lines):
        if matches[i] is None and by_title[title]:
            matches[i] = by_title[title].popleft()
    used = {row['id'] for row in matches if row is not None}
    base = con.execute('SELECT COALESCE(MAX(sort_order),-1)+1 FROM tasks WHERE task_date=?', (target,)).fetchone()[0]
    for i, (marker, title) in enumerate(lines):
        row = matches[i]
        # A renamed line retains its milestone, priority and status. Exact matches win across reordering.
        if row is None and i < len(ordered) and ordered[i]['id'] not in used:
            row = ordered[i]
        checked = _checked(marker)
        if row is None:
            con.execute("""INSERT INTO tasks(task_date,text,done,status,source,source_date,sort_order,journal_order)
                           VALUES(?,?,?,?,'journal',?,?,?)""",
                        (target, title, checked or 0, 'done' if checked else 'todo', entry_date, base + i, i))
        else:
            used.add(row['id'])
            done = row['done'] if checked is None or previous_checks.get(row['id']) == checked else checked
            status = 'done' if done else ('doing' if row['status'] == 'doing' else 'todo')
            con.execute('UPDATE tasks SET text=?,done=?,status=?,journal_order=? WHERE id=?',
                        (title, done, status, i, row['id']))
    con.executemany('DELETE FROM tasks WHERE id=?', [(row['id'],) for row in existing if row['id'] not in used])


def edit_source_line(con, task, *, text=None, done=None, remove=False):
    """Update just the matching occurrence, leaving the rest of the author's journal text intact."""
    journal = con.execute('SELECT tomorrow_focus FROM journal_entries WHERE entry_date=?', (task['source_date'],)).fetchone()
    if not journal:
        return
    duplicates = con.execute("""SELECT id FROM tasks WHERE source='journal' AND source_date=? AND task_date=? AND text=?
                                ORDER BY journal_order IS NULL, journal_order, id""",
                             (task['source_date'], task['task_date'], task['text']))
    occurrence = [row['id'] for row in duplicates].index(task['id'])
    lines = as_text(journal['tomorrow_focus']).splitlines(keepends=True)
    for i, raw in enumerate(lines):
        line = raw.rstrip('\r\n')
        prefix, marker, title = _line_parts(line)
        if title != task['text']:
            continue
        if occurrence:
            occurrence -= 1
            continue
        if remove:
            del lines[i]
        else:
            body = line[len(prefix + (marker or '')):] if text is None else text
            if done is not None:
                marker = '[x] ' if done else '[ ] '
            edited = prefix + (marker or '') + body
            if text is not None and _line_parts(edited)[2] != text:
                edited = '- ' + (marker or '') + body
            lines[i] = edited + raw[len(line):]
        con.execute('UPDATE journal_entries SET tomorrow_focus=?, updated_at=CURRENT_TIMESTAMP WHERE entry_date=?',
                    (''.join(lines), task['source_date']))
        return

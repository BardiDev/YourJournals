"""Planning regression tests. All writes go to a temporary SQLite database."""
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from daybook import db
from daybook.http.router import ApiError, Request, resolve
from daybook.routes import goals  # register application routes


class PlanningTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        path = Path(temp.name) / 'daybook.sqlite3'
        db_path = patch.object(db, 'DB_PATH', path)
        db_path.start()
        self.addCleanup(db_path.stop)
        # Stand-in for v7, including a dated, completed task.
        with sqlite3.connect(path) as con:
            con.execute("""CREATE TABLE tasks (id INTEGER PRIMARY KEY AUTOINCREMENT, task_date TEXT NOT NULL,
                        text TEXT NOT NULL, done INTEGER DEFAULT 0, source TEXT DEFAULT 'manual',
                        source_date TEXT DEFAULT '', sort_order INTEGER DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP)""")
            con.execute("INSERT INTO tasks (task_date,text,done) VALUES('2026-01-01','Legacy',1)")
        con.close()
        db.init_db()

    def call(self, endpoint, data=None, method='POST', **params):
        handler, _, _ = resolve(method, '/api/' + endpoint)
        with db.transaction() as con:
            return handler(Request(method, endpoint, params, data or {}, {}, con))

    def snapshot(self):
        return self.call('data', method='GET')

    def test_existing_tasks_and_backup(self):
        db.init_db()
        self.assertEqual(self.snapshot()['tasks'][0]['status'], 'done')
        mid = self.call('milestones', {'title': 'Ship', 'priority': 'High', 'target_date': '2026-02-01'})['id']
        self.call('tasks', {'id': 1, 'milestone_id': mid, 'status': 'doing', 'priority': 'High'})
        backup = self.call('backup', method='GET')
        self.call('milestones', method='DELETE', id=mid)
        self.assertIsNone(self.snapshot()['tasks'][0]['milestone_id'])
        self.call('restore', backup)
        current = self.snapshot()
        self.assertEqual(current['tasks'], backup['tasks'])
        self.assertEqual(current['milestones'], backup['milestones'])
        self.assertEqual(current['tasks'][0]['done'], 0)
        invalid = dict(backup, tasks=[dict(backup['tasks'][0], milestone_id=999999)])
        with self.assertRaises(ApiError):
            self.call('restore', invalid)
        self.assertEqual(self.snapshot()['tasks'], current['tasks'])
        self.call('restore', {'tasks': [{'id': 2, 'task_date': '2025-01-01', 'text': 'Old', 'done': 1}],
                              'variableRows': [{'id': 1, 'kind': 'symbols', 'label': 'SOL'}]})
        older = self.snapshot()
        self.assertEqual(older['tasks'][0]['status'], 'done')
        self.assertEqual(older['milestones'], current['milestones'])
        self.assertEqual(older['variables']['task_priorities'], current['variables']['task_priorities'])
        with self.assertRaises(ApiError):
            self.call('tasks', {'id': 2, 'milestone_id': 999999})
        with self.assertRaises(ApiError):
            self.call('milestones', {'title': 'x', 'target_date': '2026-02-30'})

    def test_journal_board_round_trip(self):
        date = '2026-01-10'
        plan = lambda text: self.call('journal', {'entry_date': date, 'tomorrow_focus': text})
        snap = lambda: self.snapshot()
        plan('- [ ] First\n- Second\n- Second')
        first, second, third = snap()['tasks'][1:]
        mid = self.call('milestones', {'title': 'Delivery'})['id']
        self.call('tasks', {'id': second['id'], 'priority': 'High', 'milestone_id': mid, 'status': 'doing'})
        plan('- Changed\n- Renamed\n- Second')
        rows = {r['id']: r for r in snap()['tasks']}
        self.assertEqual(rows[first['id']]['text'], 'Changed')
        self.assertEqual(rows[second['id']]['text'], 'Renamed')
        self.assertEqual(rows[third['id']]['text'], 'Second')
        self.assertEqual(rows[second['id']]['milestone_id'], mid)
        self.call('tasks', {'id': first['id'], 'text': 'From board', 'done': True})
        self.assertTrue(snap()['journals'][0]['tomorrow_focus'].startswith('- [x] From board\n'))
        self.call('tasks', {'id': first['id'], 'task_date': '2026-01-12'})
        self.assertNotIn('From board', snap()['journals'][0]['tomorrow_focus'])
        moved = next(x for x in snap()['tasks'] if x['id'] == first['id'])
        self.assertEqual((moved['source'], moved['task_date'], moved['status']), ('manual', '2026-01-12', 'done'))
        plan('[x] New task\n- Second')
        done = next(x for x in snap()['tasks'] if x['text'] == 'New task')
        self.assertEqual((done['task_date'], done['status']), ('2026-01-11', 'done'))
        self.call('tasks', method='DELETE', id=done['id'])
        plan(snap()['journals'][0]['tomorrow_focus'])
        self.assertFalse(any(x['text'] == 'New task' for x in snap()['tasks']))

    def test_priority_rename_and_journal_conflict(self):
        mid = self.call('milestones', {'title': 'x', 'priority': 'High'})['id']
        self.call('tasks', {'id': 1, 'priority': 'High', 'milestone_id': mid})
        high = next(v for v in self.snapshot()['variableRows'] if v['kind'] == 'task_priorities' and v['label'] == 'High')
        self.call('variables', {'id': high['id'], 'label': 'Important'})
        data = self.snapshot()
        self.assertEqual(data['tasks'][0]['priority'], 'Important')
        self.assertEqual(data['milestones'][0]['priority'], 'Important')
        day = '2026-03-10'
        self.call('journal', {'entry_date': day, 'tomorrow_focus': 'Old plan'})
        tid = next(x['id'] for x in self.snapshot()['tasks'] if x['source'] == 'journal')
        self.call('tasks', {'id': tid, 'text': 'Revised plan'})
        self.call('journal', {'entry_date': day, 'title': 'Entry', 'tomorrow_focus': 'Old plan', 'original_tomorrow_focus': 'Old plan'})
        with self.assertRaises(ApiError):
            self.call('journal', {'entry_date': day, 'tomorrow_focus': 'A conflicting edit', 'original_tomorrow_focus': 'Old plan'})
        self.assertEqual(self.snapshot()['journals'][0]['tomorrow_focus'], 'Revised plan')


if __name__ == '__main__':
    unittest.main()


"""Exercise the free notes routes and backups against a temporary workspace."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from daybook import db, routes
from daybook.http.router import ApiError, Request, resolve


class FreeNotesTest(unittest.TestCase):
    def setUp(self):
        workspace = tempfile.TemporaryDirectory()
        self.addCleanup(workspace.cleanup)
        database = patch.object(db, 'DB_PATH', Path(workspace.name) / 'daybook.sqlite3')
        database.start()
        self.addCleanup(database.stop)
        db.init_db()

    def request(self, method, path='/api/notes', *, query=None, data=None):
        route = resolve(method, path)
        self.assertIsNotNone(route, f'{method} {path} is registered')
        handler, _, mutates = route
        with db.transaction() as con:
            con.execute('BEGIN IMMEDIATE' if mutates else 'BEGIN')
            return handler(Request(method, path, query or {}, data or {}, {}, con))

    def create(self, title, body=''):
        return self.request('POST', data={'title': title, 'body': body})

    def note(self, note_id):
        return self.request('GET', query={'id': str(note_id)})

    def test_normalized_search_links_and_unique_titles(self):
        target = self.create('  Café  ', 'برنامهٔ فردا')
        source = self.create('Review', '[[CAFE\u0301|the plan]] and [[Café]]')
        self.create('Elsewhere', 'No links here')
        self.create('Examples', '`[[Café]]`\n```markdown\n[[CAFE\u0301]]\n```')

        self.assertEqual(self.note(target['id'])['backlinks'], [{'id': source['id'], 'title': 'Review'}])
        for query, titles in (('CAFÉ', ['Examples', 'Review', 'Café']), ('برنامهٔ', ['Café'])):
            result = self.request('GET', query={'q': query})['notes']
            self.assertEqual([item['title'] for item in result], titles)
            self.assertTrue(all(set(item) == {'id', 'title', 'updated_at'} for item in result))
        with self.assertRaises(ApiError) as duplicate:
            self.create('Ｃａｆｅ\u0301')
        self.assertEqual(duplicate.exception.status, 409)

    def test_save_and_delete_require_the_current_version(self):
        original = self.create('One', 'Original')
        updated = self.request('POST', data={'id': original['id'], 'title': 'Two', 'body': 'Current',
                                             'version': original['version']})
        self.assertEqual(updated['version'], original['version'] + 1)
        with self.assertRaises(ApiError) as stale_save:
            self.request('POST', data={'id': original['id'], 'title': 'Stale', 'body': 'Stale',
                                      'version': original['version']})
        with self.assertRaises(ApiError) as stale_delete:
            self.request('DELETE', query={'id': str(original['id']), 'version': str(original['version'])})
        self.assertEqual(stale_save.exception.status, 409)
        self.assertEqual(stale_delete.exception.status, 409)
        self.assertEqual(self.note(original['id'])['body'], 'Current')

        self.request('DELETE', query={'id': str(updated['id']), 'version': str(updated['version'])})
        self.assertEqual(self.request('GET')['notes'], [])
        with self.assertRaises(ApiError) as missing:
            self.note(updated['id'])
        self.assertEqual(missing.exception.status, 404)

    def test_backup_retains_notes_and_legacy_restore_preserves_them(self):
        original = self.create('Remember', 'Private text')
        self.assertNotIn('freeNotes', self.request('GET', '/api/data'))
        backup = self.request('GET', '/api/backup')
        self.assertEqual(backup['freeNotes'][0]['body'], 'Private text')
        self.assertNotIn('title_key', backup['freeNotes'][0])

        self.request('POST', '/api/restore', data={'settings': {}})
        self.assertEqual(self.note(original['id'])['body'], 'Private text')
        self.request('POST', '/api/restore', data={'freeNotes': []})
        self.assertEqual(self.request('GET')['notes'], [])
        self.request('POST', '/api/restore', data={'freeNotes': backup['freeNotes']})
        self.assertEqual(self.note(original['id'])['body'], 'Private text')

        edited = self.request('POST', data={**original, 'body': 'Later edit'})
        self.request('POST', '/api/restore', data={'freeNotes': backup['freeNotes']})
        restored = self.note(original['id'])
        self.assertEqual(restored['body'], 'Private text')
        self.assertGreater(restored['version'], edited['version'])

    def test_migration_adds_notes_to_an_existing_workspace(self):
        with db.transaction() as con:
            con.execute('DROP TABLE IF EXISTS free_notes')
            con.execute("INSERT INTO journal_entries(entry_date,title) VALUES('2026-01-01','Kept')")
        db.init_db()
        self.assertEqual(self.request('GET')['notes'], [])
        self.assertEqual(self.request('GET', '/api/data')['journals'][0]['title'], 'Kept')

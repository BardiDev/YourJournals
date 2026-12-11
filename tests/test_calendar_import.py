"""Offline calendar regressions on an in-memory SQLite database."""
import sqlite3
import unittest

from daybook.http.router import ApiError, Request
from daybook.routes.calendar_events import save
from daybook.schema import SCHEMA
from daybook.services.ical import import_calendar


class CalendarTests(unittest.TestCase):
    def setUp(self):
        self.con = sqlite3.connect(':memory:')
        self.con.executescript(SCHEMA)
        self.con.execute('ALTER TABLE events ADD COLUMN remind_minutes INTEGER')
        self.con.execute('ALTER TABLE events ADD COLUMN ical_uid TEXT')
        self.addCleanup(self.con.close)

    def test_import_update_preserves_alarm(self):
        content = 'BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:1\nDTSTART:20300301T120000\nSUMMARY:One\nDESCRIPTION:A\\nB\n C\nEND:VEVENT\nEND:VCALENDAR'
        self.assertEqual(import_calendar(self.con, content,'UTC')['created'],1)
        self.con.execute('UPDATE events SET remind_minutes=15')
        self.assertEqual(import_calendar(self.con, content.replace('SUMMARY:One','SUMMARY:Two'),'UTC')['updated'],1)
        self.assertEqual(self.con.execute('SELECT title,note,remind_minutes FROM events').fetchall(),[('Two','A\nBC',15)])

    def test_skip_recurrence_and_invalid_date(self):
        body='BEGIN:VEVENT\nDTSTART:20300230\nSUMMARY:X\nEND:VEVENT\nBEGIN:VEVENT\nDTSTART:20300301\nRRULE:FREQ=MONTHLY\nSUMMARY:Y\nEND:VEVENT'
        self.assertEqual(import_calendar(self.con,'BEGIN:VCALENDAR\n'+body+'\nEND:VCALENDAR','UTC')['skipped'],2)

    def test_all_day_and_timed_alarm(self):
        req=Request('POST','/api/events',{},dict(title='x',event_date='2031-02-01',remind_minutes=0),{},self.con)
        with self.assertRaises(ApiError):
            save(req)
        req.json.update(event_time='13:00')
        rid=save(req)['id']
        req.json.update(id=rid,remind_minutes='',event_time='')
        save(req)
        self.assertEqual(self.con.execute('SELECT all_day,remind_minutes FROM events').fetchall(),[(1,None)])

if __name__ == '__main__':
    unittest.main()


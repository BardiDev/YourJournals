"""Futures history paging and checkpoint regressions, without network or personal data."""
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from daybook import db
from daybook.bitunix import client, scheduler
from daybook.services.snapshot import public_settings

ORDERS = '/api/v1/futures/trade/get_history_orders'
FILLS = '/api/v1/futures/trade/get_history_trades'
TPSL = '/api/v1/futures/tpsl/get_history_orders'


class PaginationTest(unittest.TestCase):
    def test_beyond_two_thousand_and_short_server_pages(self):
        rows = [{'orderId': str(i), 'positionId': 'one'} for i in range(2217)]
        def exchange(_key, _secret, method, path, query):
            self.assertEqual((method, path, query['limit']), ('GET', ORDERS, 100))
            start = query['skip']
            return {'orderList': rows[start:start + 87], 'total': str(len(rows))}
        with patch.object(client, 'bitunix_request', side_effect=exchange):
            self.assertEqual(client.bitunix_get_all('mock', 'secret', ORDERS, {}), rows)

    def test_distinct_fills_and_stops_share_position_and_order(self):
        for path, key, envelope in ((FILLS, 'tradeId', 'tradeList'), (TPSL, 'id', 'orderList')):
            with self.subTest(path=path):
                seen = []
                def exchange(_key, _secret, _method, _path, query):
                    seen.append(query)
                    index = str(query['startTime'])
                    return {envelope: [{key: index, 'positionId': 'one', 'orderId': 'shared'}], 'total': 1}
                with patch.object(client, 'bitunix_request', side_effect=exchange):
                    rows = client.fetch_windows('k', 's', path, 0, client.DAY_MS, step_days=1, query={'symbol': 'ETHUSDT'})
                self.assertEqual(len(rows), 2)
                self.assertEqual([(p['startTime'], p['endTime']) for p in seen],
                                 [(0, client.DAY_MS - 1), (client.DAY_MS, client.DAY_MS)])
                self.assertTrue(all(p['symbol'] == 'ETHUSDT' for p in seen))

    def test_malformed_repeated_and_incomplete_pages(self):
        for pages in ([{}], [{'orderList': [], 'total': 2}],
                      [{'orderList': [{'orderId': '1'}], 'total': 2}] * 2):
            with self.subTest(pages=pages), patch.object(client, 'bitunix_request', side_effect=pages):
                with self.assertRaises(ValueError):
                    client.bitunix_get_all('mock', 's', ORDERS, {})

    def test_retries_codes_without_exposing_echoed_keys(self):
        responses = [b'{"code":10005,"msg":"slow down"}', b'{"code":0,"data":[]}']
        from io import BytesIO
        with patch.object(client, 'urlopen', side_effect=[BytesIO(r) for r in responses]) as mock, \
             patch.object(client, '_pace'), patch.object(client.time, 'sleep'):
            self.assertEqual(client.bitunix_request('test', 's', 'GET', FILLS), [])
            nonce1, nonce2 = [call.args[0].get_header('Nonce') for call in mock.call_args_list]
            self.assertNotEqual(nonce1, nonce2)
        with patch.object(client, 'urlopen', return_value=BytesIO(b'{"code":10007,"msg":"key private123"}')), \
             patch.object(client, '_pace'), self.assertRaises(ValueError) as raised:
            client.bitunix_request('test', 's', 'GET', FILLS)
        self.assertIn('10007', str(raised.exception))
        self.assertNotIn('private123', str(raised.exception))


class CoverageTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        replacement = patch.object(db, 'DB_PATH', Path(temp.name) / 'test.sqlite3')
        replacement.start()
        self.addCleanup(replacement.stop)
        db.init_db()
        self.state = patch.dict(scheduler._state, fails=0, last_attempt=0, running=False)
        self.state.start()
        self.addCleanup(self.state.stop)

    def run_sync(self, days, day, key='key', complete=True):
        response = dict(created=0, updated=2, open=1, history_complete=complete,
                        warnings=[] if complete else ['Missing history source'])
        with patch.object(scheduler.time, 'time', return_value=day * 86400), \
             patch.object(scheduler, 'sync_bitunix', return_value=response) as importer:
            out = scheduler.run_sync(days, creds=(key, 'mock'))
            return out, importer.call_args

    def test_failed_backfill_retry_then_downtime_and_key_rotation(self):
        out, _ = self.run_sync(90, 200, complete=False)
        self.assertTrue(out['partial'])
        self.assertNotIn('through_ms', out['coverage'])
        out, call = self.run_sync(7, 210)
        self.assertEqual(call.kwargs['history_start_ms'], 110 * client.DAY_MS)
        self.assertEqual(out['coverage']['through_ms'], 210 * client.DAY_MS)
        out, call = self.run_sync(7, 300)
        self.assertEqual(call.kwargs['history_start_ms'], 209 * client.DAY_MS)
        out, call = self.run_sync(7, 300, key='new')
        self.assertEqual(call.kwargs['history_start_ms'], 293 * client.DAY_MS)
        with db.transaction() as con:
            self.assertNotIn(scheduler.CHECKPOINT, public_settings(con))

    def test_all_available_retry_survives_current_only(self):
        out, _ = self.run_sync(-1, 200, complete=False)
        self.assertTrue(out['coverage']['pending_all'])
        out, call = self.run_sync(0, 201)
        self.assertEqual(call.args[2], 0)
        self.assertNotIn('through_ms', out['coverage'])
        out, call = self.run_sync(7, 202)
        self.assertEqual(call.args[2], -1)
        self.assertIsNone(call.kwargs['history_start_ms'])
        self.assertTrue(out['coverage']['all_available'])
        self.assertNotIn('pending_all', out['coverage'])


if __name__ == '__main__':
    unittest.main()


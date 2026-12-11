"""Offline Spot transport, pagination, incremental updates, and archive tests.

Run with python -m unittest discover -s tests -p test_spot.py.
"""
import hashlib
import json
import sqlite3
import unittest
from unittest.mock import patch

from daybook.bitunix import spot

NOW = 1775304000000
BIG_ID = '12345678901234567890'


class Fixture:
    def __init__(self):
        self.calls = []
        self.pending = [{'orderId': 'open', 'status': '1', 'ctime': '2026-03-30T06:00:00Z'}]
        self.account = [{'coin': 'BTC', 'balance': '1.00001234', 'balanceLocked': '0.1'}]
        self.orders = [{'orderId': BIG_ID, 'status': '2', 'side': '2', 'dealVolume': '0.3',
                        'utime': '2026-04-04T06:00:00Z', 'apiSecret': 'untrusted-extra-field'}]
        self.tax = [{'date': '2026-04-04T06:00:00Z', 'labelEn': 'Buy', 'account': 'Spot',
                     'referenceId': 'same', 'incomingAsset': 'BTC', 'incomingAmount': '0.1'}]
        self.fail = set()
        self.fail_ids = set()

    def __call__(self, key, secret, method, path, body):
        self.calls.append((method, path, body))
        if path in self.fail:
            raise OSError('private-provider-text')
        if path == spot.ACCOUNT:
            return self.account
        if path == spot.TAX:
            return {'records': self.tax, 'current': body['page'], 'total': len(self.tax)}
        if path == spot.PENDING:
            return self.pending
        if path == spot.HISTORY:
            return {'data': self.orders, 'pageNum': body['page'], 'total': len(self.orders)}
        if path == spot.DEALS:
            if body['orderId'] in self.fail_ids:
                raise spot.SpotError('Spot HTTP 429')
            return [{'id': 'fill-1', 'ctime': '2026-04-04T06:00:00Z', 'volume': '0.3', 'price': '10',
                     'fee': '0.0003', 'feeCoin': 'BTC'}]
        raise AssertionError('Unexpected endpoint')


class SpotTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(':memory:')
        self.addCleanup(self.db.close)
        self.api = Fixture()

    def sync(self, key='demo-key', days=30, now=NOW):
        res = spot.sync_spot(self.db, key, 'demo-secret', ['BTCUSDT'], days, now_ms=now, request=self.api)
        self.db.commit()
        return res

    def test_signed_wire_is_read_only_and_refuses_redirects(self):
        with patch.object(spot.http.client, 'HTTPSConnection') as connect, patch.object(spot.secrets, 'token_hex', return_value='abc'), patch.object(spot.time, 'time_ns', return_value=123000000):
            response = connect.return_value.getresponse.return_value
            response.status = 200
            response.read.return_value = b'{"code":"0","data":[]}'
            body = {'symbol': 'BTCUSDT', 'page': 1}
            self.assertEqual(spot.spot_request('key', 'secret', 'POST', spot.HISTORY, body), [])
            connect.assert_called_once_with('openapi.bitunix.com', timeout=15)
            method, path, wire, headers = connect.return_value.request.call_args.args
            first = hashlib.sha256(b'abc123key' + wire).hexdigest()
            self.assertEqual(headers['sign'], hashlib.sha256((first + 'secret').encode()).hexdigest())
            self.assertEqual((method, path, json.loads(wire)), ('POST', spot.HISTORY, body))
            for method, path in [('POST', '/api/spot/v1/order/place_order'), ('POST', '/api/spot/v1/withdraw'), ('GET', 'https://other.invalid'), ('POST', spot.ACCOUNT)]:
                with self.assertRaises(spot.SpotError):
                    spot.spot_request('key', 'secret', method, path)
            self.assertEqual(connect.call_count, 1)
            response.status = 307
            with self.assertRaisesRegex(spot.SpotError, '307'):
                spot.spot_request('key', 'secret', 'GET', spot.ACCOUNT)
            self.assertEqual(connect.call_count, 2)

    def test_snapshots_idempotence_and_partial_failures(self):
        self.api.tax = self.api.tax * 2
        self.assertTrue(self.sync()['ok'])
        self.api.calls.clear()
        self.assertTrue(self.sync(now=NOW + 1000)['ok'])
        self.assertFalse(any(path == spot.DEALS for _, path, _ in self.api.calls))
        self.api.fail.update({spot.ACCOUNT, spot.TAX})
        self.api.pending = []
        res = self.sync(now=NOW + 2000)
        self.assertFalse(res['ok'])
        self.assertTrue(res['partial'])
        self.assertNotIn('private-provider-text', json.dumps(res))
        rows = spot.read_spot(self.db)
        self.assertEqual(rows['balances'], self.api.account)
        self.assertEqual(len(rows['ledger']), 2)
        self.assertEqual(rows['pending'], [])
        self.assertEqual(rows['watermarks']['ledger']['through'], NOW + 1000)
        self.assertEqual(rows['fills'][0]['orderId'], BIG_ID)
        self.assertEqual(rows['fills'][0]['feeCoin'], 'BTC')
        self.assertNotIn('apiSecret', rows['orders'][0])
        self.assertNotIn('net_pnl', rows['orders'][0])

    def test_independent_fill_retries_and_checkpoints(self):
        self.api.orders.append({'orderId': 'other', 'status': 2, 'dealVolume': '3'})
        self.api.fail_ids.add(BIG_ID)
        first = self.sync()
        self.assertFalse(first['ok'])
        self.assertTrue(first['sources']['fills:BTCUSDT']['partial'])
        snapshot = spot.read_spot(self.db)
        self.assertNotIn('fills:BTCUSDT', snapshot['watermarks'])
        self.assertEqual(snapshot['fills'][0]['orderId'], 'other')
        self.api.fail_ids.clear()
        self.api.orders = []
        self.api.calls.clear()
        self.assertTrue(self.sync(now=NOW + spot.DAY * 4)['ok'])
        calls = [body for _, path, body in self.api.calls if path == spot.DEALS]
        self.assertEqual([body['orderId'] for body in calls], [BIG_ID])
        self.assertEqual(len(spot.read_spot(self.db)['fills']), 2)

    def test_history_pagination_and_recoverable_missing_page(self):
        seen = []
        def page(method, path, body):
            seen.append(body['page'])
            if body['page'] == 2:
                return {'records': [], 'current': 2, 'total': 3}
            return {'records': self.api.tax * 2, 'current': 1, 'total': 3}
        with self.assertRaisesRegex(spot.SpotError, 'Incomplete'):
            spot._history(page, spot.TAX, '', NOW - spot.DAY, NOW)
        self.assertEqual(seen, [1, 2])
        def full(method, path, body):
            return {'records': self.api.tax, 'current': body['page'], 'total': 2}
        self.assertEqual(len(spot._history(full, spot.TAX, '', NOW - spot.DAY, NOW)), 2)
        self.assertEqual(spot._intervals({'since': NOW - 4 * spot.DAY, 'through': NOW}, NOW + 4 * spot.DAY, NOW + 5 * spot.DAY),
                         [(NOW - spot.DAY, NOW + 5 * spot.DAY)])

    def test_archives_partition_by_key_and_restore_without_credentials(self):
        self.sync()
        first = spot.read_spot(self.db)
        self.api.account = [{'coin': 'ETH', 'balance': '2', 'balanceLocked': '0'}]
        self.sync(key='new-account')
        archive = spot.export_archive(self.db)
        self.assertEqual(len({r[0] for r in archive['rows']}), 2)
        for sensitive in ['demo-key', 'demo-secret', 'new-account', 'untrusted-extra-field']:
            self.assertNotIn(sensitive, json.dumps(archive))
        other = sqlite3.connect(':memory:')
        self.addCleanup(other.close)
        spot.restore_archive(other, archive)
        self.assertEqual(spot.export_archive(other), archive)
        self.assertEqual(spot.read_spot(other)['balances'], self.api.account)
        invalid = dict(archive, rows=[['invalid']])
        with self.assertRaises(ValueError):
            spot.restore_archive(other, invalid)
        self.assertEqual(spot.export_archive(other), archive)
        spot.restore_archive(other, None)
        self.assertEqual(spot.read_spot(other)['orders'], [])
        self.api.fail = {spot.ACCOUNT, spot.TAX, spot.PENDING, spot.HISTORY, spot.DEALS}
        denied = self.sync(key='denied')
        self.assertFalse(denied['ok'])
        self.assertFalse(denied['partial'])
        self.assertNotEqual(first['balances'], spot.read_spot(self.db)['balances'])
        self.assertEqual(spot.read_spot(self.db)['balances'], self.api.account)


if __name__ == '__main__':
    unittest.main()


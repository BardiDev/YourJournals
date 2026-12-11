"""Verify position reconciliation and independent exchange records against an offline futures transport."""
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from daybook import db
from daybook.bitunix import client, sync
from daybook.bitunix.mapping import recover_levels


class FuturesSyncTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        path_patch = patch.object(db, 'DB_PATH', Path(directory.name) / 'test.db')
        path_patch.start()
        self.addCleanup(path_patch.stop)
        db.init_db()
        self.position = {'positionId':'old','symbol':'ETHUSDT','side':'LONG','avgOpenPrice':'100',
                         'qty':'2','margin':'40','leverage':5,'ctime':1600000000000}
        self.open = [self.position]
        self.history = []
        self.pending_orders = [{'orderId':'new','status':'NEW','symbol':'ETHUSDT'}]
        self.calls = []
        for module in (client, sync):
            mock = patch.object(module, 'bitunix_request', side_effect=self.exchange)
            mock.start()
            self.addCleanup(mock.stop)

    def exchange(self, key, secret, method, path, query):
        self.assertEqual(method, 'GET')
        self.calls.append((path, query))
        if path.endswith('/account'):
            return [{'marginCoin':'USDT','available':'50','frozen':'5','margin':'40',
                     'crossUnrealizedPNL':'1','isolationUnrealizedPNL':'2'}]
        if path.endswith('/get_pending_positions'):
            self.assertEqual(query['includeSubAccounts'], 'false')
            return self.open
        if path.endswith('/position/get_history_positions'):
            return {'positionList':self.history if query.get('positionId') == 'old' else [], 'total':len(self.history) if query.get('positionId') == 'old' else 0}
        if path.endswith('/trade/get_pending_orders'):
            if self.pending_orders is None:
                raise ValueError('Unavailable')
            return self.pending_orders
        return []

    def run_sync(self, days=0):
        return sync.sync_bitunix('fixture', 'fixture', days)

    def test_long_lived_position_reconciles_without_guessing_a_close(self):
        self.run_sync()
        self.open = []
        self.assertTrue(self.run_sync()['partial'])
        with db.transaction() as con:
            row = con.execute('SELECT status,net_pnl FROM trade_entries').fetchone()
            self.assertEqual(tuple(row), ('unconfirmed',None))
        self.history = [dict(self.position,entryPrice='100',closePrice='110',maxQty='2',realizedPNL='20',
                             fee='1.5',funding='-0.25',mtime=1700000000000)]
        result = self.run_sync()
        self.assertFalse(result['partial'])
        with db.transaction() as con:
            rows = con.execute('SELECT status,net_pnl,payload FROM trade_entries').fetchall()
            self.assertEqual(len(rows),1)
            self.assertEqual(rows[0]['status'],'closed')
            self.assertEqual(rows[0]['net_pnl'],18.75)
            self.assertEqual(json.loads(rows[0]['payload'])['gross_pnl'],20)

    def test_failed_pending_read_preserves_previous_snapshot(self):
        self.run_sync()
        self.pending_orders = None
        result = self.run_sync(-1)
        self.assertTrue(result['partial'])
        self.assertFalse(result['history_complete'])
        with db.transaction() as con:
            self.assertEqual(con.execute('SELECT observed_as FROM futures_exchange_records').fetchone()[0],'pending')
        self.pending_orders=[]
        result=self.run_sync(-1)
        self.assertTrue(result['history_complete'])
        self.assertTrue(result['coverage_limits'])
        with db.transaction() as con:
            self.assertEqual(con.execute('SELECT observed_as FROM futures_exchange_records').fetchone()[0],'previous')
        self.assertTrue(any(p.endswith('/get_history_trades') and 'startTime' not in q for p,q in self.calls))

    def test_levels_are_never_attributed_by_coincidental_time_and_symbol(self):
        orders=[dict(orderId='unrelated',symbol='ETHUSDT',side='BUY',slPrice='50',ctime=self.position['ctime']),
                dict(orderId='actual',symbol='ETHUSDT',side='BUY',slPrice='95',ctime=self.position['ctime'])]
        self.assertEqual(recover_levels(self.position,orders,[]),{})
        self.assertEqual(recover_levels(self.position,orders,[],{'actual'}),{'stop_loss_price':95})


if __name__ == '__main__':
    unittest.main()

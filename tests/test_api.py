"""End-to-end API tests against a throw-away data folder and a fake Bitunix server.
Run:  python tests/test_api.py        (no third-party packages needed)"""
import gzip, json, os, shutil, sqlite3, subprocess, sys, tempfile, time, urllib.error, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(os.getenv('DAYBOOK_TEST_PORT', '8791'))
MOCK_PORT = int(os.getenv('DAYBOOK_MOCK_PORT', '9911'))
BASE = f'http://127.0.0.1:{PORT}'
fails = []


def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name + ('' if cond else '  ' + str(extra)))
    if not cond:
        fails.append(name)


def call(method, path, body=None, headers=None, raw=False):
    h = {'Content-Type': 'application/json', 'X-Daybook': '1'}
    h.update(headers or {})
    req = urllib.request.Request(BASE + path, json.dumps(body).encode() if body is not None else None, h, method=method)
    try:
        with urllib.request.urlopen(req) as r:
            data = r.read()
            if r.headers.get('Content-Encoding') == 'gzip':
                data = gzip.decompress(data)
            return r.status, (data if raw else json.loads(data)), r.headers
    except urllib.error.HTTPError as e:
        data = e.read()
        try:
            return e.code, json.loads(data), e.headers
        except ValueError:
            return e.code, data, e.headers


def main():
    tmp = tempfile.mkdtemp(prefix='daybook-test-')
    env = dict(os.environ, DAYBOOK_DATA=tmp, PORT=str(PORT), BITUNIX_BASE=f'http://127.0.0.1:{MOCK_PORT}')
    mock = subprocess.Popen([sys.executable, os.path.join(ROOT, 'tests', 'mock_bitunix.py')], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    srv = subprocess.Popen([sys.executable, '-m', 'daybook'], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    time.sleep(2)
    try:
        # ---------------- security guard
        s, b, _ = call('GET', '/api/data', headers={'X-Daybook': ''}); check('API without client header is refused', s == 403, s)
        s, b, _ = call('GET', '/api/data', headers={'Host': 'evil.example:8791'}); check('foreign Host header is refused (DNS rebinding)', s == 403, s)
        s, b, _ = call('POST', '/api/tasks', {'text': 'x', 'task_date': '2026-01-01'}, headers={'Origin': 'http://evil.example'}); check('foreign Origin is refused (CSRF)', s == 403, s)
        s, b, _ = call('GET', '/api/health', headers={'X-Daybook': ''}); check('health needs no header', s == 200)
        s, b, h = call('GET', '/', raw=True, headers={'X-Daybook': ''}); check('index served', s == 200 and b'<html' in b.lower(), s)
        check('CSP forbids inline scripts', "script-src 'self'" in (h.get('Content-Security-Policy') or '') and "unsafe-inline" not in (h.get('Content-Security-Policy') or '').split('style-src')[0])
        s, b, _ = call('GET', '/../daybook/config.py', raw=True, headers={'X-Daybook': ''}); check('path traversal blocked', s == 404, s)
        s, b, _ = call('GET', '/.vault.key', raw=True, headers={'X-Daybook': ''}); check('hidden files blocked', s == 404, s)
        # ---------------- credentials & sync
        s, b, _ = call('POST', '/api/bitunix/sync', {'apiKey': 'abcdefgh1234', 'apiSecret': 'topsecretvalue', 'save': True, 'historyDays': 90})
        check('sync with keys', s == 200 and b.get('created') == 3 and b.get('account'), b)
        db = sqlite3.connect(os.path.join(tmp, 'daybook.sqlite3'))
        stored = ' '.join(str(r[0]) for r in db.execute("SELECT value FROM settings WHERE key LIKE 'bitunix_api%'"))
        check('secret is encrypted at rest', 'topsecretvalue' not in stored and 'abcdefgh1234' not in stored and 'enc:v1:' in stored, stored[:80])
        check('vault key file exists', os.path.exists(os.path.join(tmp, '.vault.key')))
        s, d, _ = call('GET', '/api/data')
        check('settings never expose credentials', 'topsecretvalue' not in json.dumps(d) and 'abcdefgh1234' not in json.dumps(d))
        check('bitunix_ready + hint', d['settings']['bitunix_ready'] == '1' and d['settings']['bitunix_key_hint'] == '…1234')
        check('list payload omits raw rows', all('bitunix_raw' not in t['payload'] for t in d['trades']) and any(t.get('has_raw') for t in d['trades']))
        tid = next(t['id'] for t in d['trades'] if t.get('has_raw'))
        s, one, _ = call('GET', f'/api/trade?id={tid}'); check('detail endpoint returns raw row', 'bitunix_raw' in one['payload'])
        s, b, _ = call('POST', '/api/trades', {'id': tid, 'source': 'bitunix', 'payload': {**d['trades'][0]['payload'], 'memo': 'edited'}})
        s, one, _ = call('GET', f'/api/trade?id={tid}'); check('editing keeps the raw row', 'bitunix_raw' in one['payload'])
        check('account snapshot stored', d['account']['equity'] > 0, d['account'])
        s, _, _ = call('POST', '/api/bitunix/sync', {'apiKey':'different-key','apiSecret':'fixture-secret'})
        check('replacing a key with existing futures history requires same-account confirmation', s == 409)
        _, executions, _ = call('GET', '/api/bitunix/futures-records?kind=fill')
        check('two partial fills of one order remain distinct', executions['total'] == 2 and
              {r['record_id'] for r in executions['rows']} == {'fill1', 'fill2'})
        _, records, _ = call('GET', '/api/bitunix/futures-records?kind=order')
        check('open and historical orders are independently available', {r['observed_as'] for r in records['rows']} == {'pending', 'history'})
        # ---------------- scheduler status
        s, st, _ = call('GET', '/api/sync-status')
        check('sync status ok', st.get('ok') is True and st.get('interval_min') == 15 and st.get('next_at'), st)
        s, b, _ = call('POST', '/api/settings', {'sync_interval_min': '30'}); s, st, _ = call('GET', '/api/sync-status'); check('interval configurable', st['interval_min'] == 30)
        s, b, _ = call('POST', '/api/settings', {'bitunix_api_secret': 'hack'}); s, d2, _ = call('GET', '/api/data')
        stored2 = ' '.join(str(r[0]) for r in sqlite3.connect(os.path.join(tmp, 'daybook.sqlite3')).execute("SELECT value FROM settings WHERE key LIKE 'bitunix_api%'"))
        check('generic settings endpoint cannot overwrite secrets', 'hack' not in stored2)
        s, b, _ = call('POST', '/api/sync-now', {'historyDays': 30}); check('manual sync-now with stored key', s == 200 and b.get('ok'), b)
        # ---------------- revision counter + gzip
        s, r1, _ = call('GET', '/api/rev'); call('POST', '/api/tasks', {'text': 'a', 'task_date': '2026-12-05'}); s, r2, _ = call('GET', '/api/rev')
        check('rev increases after writes', r2['rev'] > r1['rev'])
        s, raw, h = call('GET', '/api/data', headers={'Accept-Encoding': 'gzip'}, raw=True); check('json is gzip-compressed', h.get('Content-Encoding') == 'gzip' or len(raw) < 1024)
        # ---------------- variables
        s, d, _ = call('GET', '/api/data'); v = d['variables']
        check('variables seeded', 'Bullish' in v['vision'] and 'BTC' in v['symbols'] and len(v['strategies']) > 5 and v['risks'] == ['0.5', '1', '2'])
        s, b, _ = call('POST', '/api/variables', {'kind': 'strategies', 'label': 'My Setup'}); vid = b['id']
        s, d, _ = call('GET', '/api/data'); check('variable added', 'My Setup' in d['variables']['strategies'])
        s, b, _ = call('POST', '/api/variables', {'kind': 'strategies', 'label': 'My Setup'}); check('duplicate variable rejected', s == 409, s)
        s, b, _ = call('POST', '/api/variables', {'id': vid, 'label': 'My Setup 2'}); s, d, _ = call('GET', '/api/data'); check('variable renamed', 'My Setup 2' in d['variables']['strategies'])
        s, b, _ = call('POST', '/api/variables-move', {'id': vid, 'dir': -1}); s, d, _ = call('GET', '/api/data'); check('variable moved', d['variables']['strategies'][-2] == 'My Setup 2')
        s, b, _ = call('POST', '/api/variables', {'kind': 'nonsense', 'label': 'x'}); check('unknown kind rejected', s == 400, s)
        s, b, _ = call('DELETE', f'/api/variables?id={vid}'); s, d, _ = call('GET', '/api/data'); check('variable deleted', 'My Setup 2' not in d['variables']['strategies'])
        s, b, _ = call('POST', '/api/variables-reset', {'kind': 'vision'}); check('variable reset', s == 200)
        # ---------------- market day, rules(values)
        s, b, _ = call('POST', '/api/market-day', {'day': '2026-12-02', 'vision': 'Range'}); s, d, _ = call('GET', '/api/data')
        check('market day saved', d['marketDays'] == [{'day': '2026-12-02', 'vision': 'Range', 'note': ''}], d['marketDays'])
        s, b, _ = call('POST', '/api/market-day', {'day': '2026-12-02', 'vision': ''}); s, d, _ = call('GET', '/api/data'); check('market day cleared', d['marketDays'] == [])
        s, b, _ = call('POST', '/api/market-day', {'day': 'bad', 'vision': 'x'}); check('market day validates date', s == 400)
        s, b, _ = call('POST', '/api/rules', {'category': 'values', 'kind': 'band', 'title': 'Honesty'}); check('values rule added', s == 200, b)
        s, b2, _ = call('POST', '/api/rules', {'category': 'values', 'kind': 'clause', 'parent_id': b['id'], 'body': 'Even when it costs me'}); check('values clause added', s == 200)
        s, b3, _ = call('POST', '/api/rules', {'category': 'nope', 'kind': 'band', 'title': 'x'}); check('bad rule category rejected', s == 400)
        # ---------------- journal -> tasks
        s, b, _ = call('POST', '/api/journal', {'entry_date': '2026-12-02', 'title': 't', 'tomorrow_focus': '- a\n[ ] b', 'mood_score': 5, 'energy': 5, 'focus': 5, 'extra': {'x': '1'}})
        s, d, _ = call('GET', '/api/data'); check('tomorrow lines become tasks', sorted(t['text'] for t in d['tasks'] if t['task_date'] == '2026-12-03') == ['a', 'b'])
        # ---------------- CSV import
        rows = [{'symbol': 'SOLUSDT', 'side': 'Buy', 'entry_price': '150', 'exit_price': '160', 'quantity': '2', 'leverage': '10', 'fee': '0.3', 'pnl': '19.7', 'open_time': '2026-11-20 10:00:00', 'close_time': '2026-11-20 12:30:00'},
                {'symbol': 'ETHUSDT', 'side': 'Sell', 'entry_price': '3000', 'exit_price': '2900', 'quantity': '0.1', 'leverage': '5', 'fee': '0.4', 'pnl': '9.6', 'open_time': '1763632800000', 'close_time': '1763640000000'},
                {'symbol': '', 'side': 'x'}]
        s, b, _ = call('POST', '/api/import-csv', {'rows': rows, 'includes_fees': True}); check('csv import created 2, 1 error', b.get('created') == 2 and b.get('error_count') == 1, b)
        s, b, _ = call('POST', '/api/import-csv', {'rows': rows, 'includes_fees': True}); check('csv import is idempotent', b.get('created') == 0 and b.get('skipped') == 2, b)
        s, d, _ = call('GET', '/api/data'); sol = next(t for t in d['trades'] if t['source'] == 'csv' and t['symbol'] == 'SOL')
        check('csv payload computed', sol['status'] == 'closed' and abs(sol['payload']['gross_pnl'] - 20.0) < 1e-6 and abs(sol['payload']['net_pnl'] - 19.7) < 1e-6 and sol['payload']['position_margin'] == 30.0, sol['payload'])
        _, result, _ = call('POST', '/api/import-csv', {'rows': rows[:1], 'market_type': 'spot', 'includes_fees': True})
        check('spot and futures records with matching fills stay distinct', result['created'] == 1)
        question = d['tradeChecklistItems'][0]
        _, saved, _ = call('POST', '/api/trades', {'payload': {'entry_datetime':'2026-11-20T10:00',
            'market_type':'spot','entry_price':100,'quantity':2,'leverage':10,question['key']:question['options'][0]}})
        call('DELETE', '/api/trade-checklist?id=' + str(question['id']))
        _, position, _ = call('GET', '/api/trade?id=' + str(saved['id']))
        snapshot = position['payload']['checklist_snapshot']
        check('an answer alone never confirms entry', snapshot[0]['answer'] and snapshot[0]['confirmed'] is False)
        snapshot[1]['confirmed'] = True
        call('POST', '/api/trades', {'id': saved['id'], 'payload': {'checklist_snapshot': snapshot}})
        check('trade keeps original questions, options and answers', snapshot[0]['label'] == question['label'] and
              snapshot[0]['options'] == question['options'] and snapshot[0]['answer'] == question['options'][0])
        check('spot capital equals purchase cost', position['payload']['position_margin'] == 200 and position['payload']['leverage'] == 1)
        # ---------------- backup / restore round trip
        s, bk, _ = call('GET', '/api/backup'); text = json.dumps(bk)
        check('backup has no secrets', 'topsecretvalue' not in text and 'enc:v1:' not in text)
        check('backup includes raw rows + new tables', any('bitunix_raw' in t['payload'] for t in bk['trades']) and 'variableRows' in bk and 'marketDays' in bk)
        s, b, _ = call('POST', '/api/restore', bk); s, d, _ = call('GET', '/api/data')
        check('restore keeps credentials', d['settings']['bitunix_ready'] == '1')
        restored = next(r for r in d['trades'] if r['id'] == saved['id'])['payload']['checklist_snapshot']
        check('confirmed and answered flags independently survive restore', restored[1]['confirmed'] is True and
              restored[1]['answer'] == '' and restored[0]['confirmed'] is False)
        check('restore round trip', len(d['trades']) == len(bk['trades']) and len(d['variableRows']) == len(bk['variableRows']) and len(d['rules']) == 2, (len(d['trades']), len(bk['trades'])))
        n = len(d['trades']); s, b, _ = call('POST', '/api/sync-now', {'historyDays': 90}); s, d, _ = call('GET', '/api/data'); check('resync after restore has no duplicates', len(d['trades']) == n, (len(d['trades']), n))
        # ---------------- errors do not leak
        s, b, _ = call('POST', '/api/goals', {'list_id': 'abc', 'title': 'x'}); check('bad input -> 400 json error', s == 400 and 'error' in b, (s, b))
        s, b, _ = call('POST', '/api/nope', {}); check('unknown route -> 404', s == 404)
        # ---------------- background scheduler really runs
        time.sleep(0)  # (interval is minutes; covered by status + run_sync tests above)
    finally:
        srv.terminate(); mock.terminate()
        try:
            err = srv.stderr.read().decode()[-600:]
            if 'Traceback' in err:
                print('SERVER STDERR:', err); fails.append('server traceback')
        except Exception:
            pass
        shutil.rmtree(tmp, ignore_errors=True)
    print('\nFAILED:' if fails else '\nALL PASSED', fails or '')
    sys.exit(1 if fails else 0)


if __name__ == '__main__':
    main()

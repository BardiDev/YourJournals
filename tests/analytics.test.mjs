// Run from the project root with node --test tests/analytics.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { state } from '../web/js/core/state.js';
import { localDate } from '../web/js/core/util.js';
import { chartSeries, dailyRows, datedLedger, ms, rangeStart, startingBalance } from '../web/js/domain/series.js';
import { resetTradeCaches } from '../web/js/domain/trades.js';
import { journalPanel } from '../web/js/features/analytics/panels.js';

const now = ms('2026-04-04T12:00');
function trade(id, date, pnl, market_type = 'futures') {
  return { id, status: 'closed', exit_date: date.slice(0, 10), net_pnl: pnl, payload: { market_type, exit_datetime: date } };
}
function fixture() {
  state.settings = { lang: 'en', starting_balance: '1000', spot_starting_balance: '300' };
  state.account = null;
  state.trades = [
    trade(1, '2026-02-01T10:00', 40), trade(2, '2026-04-01T10:00', 30), trade(3, '2026-04-01T11:00', -10),
    trade(4, '2026-04-02T09:00', -5), trade(5, '2026-04-01T10:00', 7, 'spot'),
    { id: 6, entry_type: 'Margin In/Out', payload: { entry_datetime: '2026-03-30T09:00', transfer_amount: 250 } },
    trade(7, '2026-04-04T20:00', 9999), { id: 8, status: 'open', net_pnl: 50, payload: {} },
  ];
  resetTradeCaches();
}
test('realized series uses transfers only for balance, groups daily net, and excludes future, open and other-market records', () => {
  fixture();
  const bal = chartSeries('balance', '1W', now);
  assert.equal(bal.pts[0].v, 1040); assert.equal(bal.pts.at(-1).v, 1305);
  assert.equal(bal.stats.trades, 3); assert.equal(bal.stats.pnl, 15);
  assert.deepEqual(bal.stats.best, ['2026-04-01', 20]);
  assert.deepEqual(bal.stats.worst, ['2026-04-02', -5]);
  assert.equal(bal.stats.pct, 15 / 1040 * 100);
  assert.equal(chartSeries('pnl', '1W', now).pts.at(-1).v, 55);
  assert.deepEqual(chartSeries('daily', '1W', now).pts.map(p => p.v), [20, -5]);
  assert.equal(chartSeries('daily', '24H', now).empty, true);
  assert.equal(chartSeries('balance', '1W', now, { market: 'spot' }).pts.at(-1).v, 307);
  assert.equal(chartSeries('balance', '1W', now, { market: 'combined' }).pts.at(-1).v, 1612);
});
test('historical futures wallet anchors to its timestamp and combined requires both markets', () => {
  fixture();
  state.settings = { lang: 'en' };
  state.account = { wallet: 1290, fetched_at: '2026-03-31T12:00' };
  assert.equal(startingBalance(undefined, now), 1000);
  assert.equal(startingBalance(undefined, now, 'spot'), null);
  assert.equal(startingBalance(undefined, now, 'combined'), null);
  assert.equal(chartSeries('balance', '1M', now, { market: 'combined' }).mode, 'pnl');
});
test('six-month range uses whole local dates, and date-only trades today are included', () => {
  fixture();
  assert.equal(localDate(new Date(rangeStart('6M', ms('2024-08-31T16:00')))), '2024-03-01');
  assert.equal(localDate(new Date(rangeStart('6M', now))), '2025-10-05');
  state.trades = [trade(9, '2026-04-04', 0)];
  resetTradeCaches();
  assert.equal(datedLedger(now)[0].dateOnly, true);
  assert.deepEqual(chartSeries('daily', '1W', now).stats.best, ['2026-04-04', 0]);
});
test('zero scores and breakeven persist, each daily metric uses its available records, and trend paths leave gaps', () => {
  fixture();
  const journals = [
    { entry_date: '2026-04-01', mood_score: 0, energy: '', focus: 6 },
    { entry_date: '2026-04-03', mood_score: 8, energy: 7, focus: null },
    { entry_date: '2099-01-03', mood_score: 10 },
  ];
  const rows = dailyRows(datedLedger(now), { journals, tasks: [
    { task_date: '2026-04-01', done: 1 }, { task_date: '2026-04-01', done: 0 },
  ], checklistEntries: [{ entry_date: '2026-04-03', status: 'partial' }] }, now);
  const a = rows.find(r => r.date === '2026-04-01'), b = rows.at(-1);
  assert.deepEqual([a.mood_score, a.energy, a.tasksDone, a.tasks, a.pnl], [0, null, 1, 2, 20]);
  assert.deepEqual([b.date, b.habitsDone, b.habits, b.pnl, b.focus], ['2026-04-03', 0, 1, null, null]);
  const plot = journalPanel('fixture', '1W', now, { rows });
  assert.match(plot, /role="slider"/);
  assert.match(plot, /<path d="M[\d.]+ [\d.]+M[\d.]+ [\d.]+" fill="none" stroke="var\(--copper\)"/);
  assert.doesNotMatch(plot, /NaN|undefined/);
});


import assert from 'node:assert/strict';
import test from 'node:test';
import { dayTradeReview } from '../web/js/domain/dayTrades.js';

const today = '2026-12-11';
const yesterday = '2026-12-10';
const tomorrow = '2026-12-12';

function trade(id, entry, exit, entryState, exitState, { status = exit ? 'closed' : 'open', net, market = 'futures', entryType = 'Trade' } = {}) {
  return {
    id, status, entry_date: entry, exit_date: exit, net_pnl: net, entry_type: entryType,
    payload: { entry_mental_state: entryState, exit_mental_state: exitState, market_type: market },
  };
}

test('opening and closing states use their own dates across Spot and Futures', () => {
  const review = dayTradeReview([
    trade(1, yesterday, today, 'نیامده', 'آرام', { net: 14, market: 'spot' }),
    trade(2, today, tomorrow, 'متمرکز', 'خارج از بازه', { net: 99 }),
    trade(3, today, today, ' متمرکز ', 'عجول', { net: -4 }),
    trade(4, today, null, '', 'نباید شمارش شود'),
    trade(5, today, today, 'متمرکز', '', { status: 'unconfirmed' }),
    trade(6, today, today, 'انتقال', 'انتقال', { entryType: 'Transfer', net: 50 }),
  ], today);
  assert.equal(review.records.length, 5);
  assert.equal(review.opening.total, 4);
  assert.equal(review.opening.tagged, 3);
  assert.deepEqual(review.opening.leaders, [{ label: 'متمرکز', count: 3 }]);
  assert.equal(review.closing.total, 2);
  assert.deepEqual(review.closing.leaders, [{ label: 'آرام', count: 1 }, { label: 'عجول', count: 1 }]);
  assert.equal(review.realizedNet, 10);
  assert.equal(review.missingNet, 0);
});

test('unknown and genuine zero P&L remain distinct in the daily journal', () => {
  const noPnl = trade(7, yesterday, today, '', null);
  const zeroPnl = trade(8, today, today, 'Calm', '', { net: 0 });
  assert.equal(dayTradeReview([noPnl], today).realizedNet, null);
  assert.deepEqual(dayTradeReview([noPnl], today).closing.leaders, []);
  const mixed = dayTradeReview([noPnl, zeroPnl], today);
  assert.equal(mixed.realizedNet, 0);
  assert.equal(mixed.missingNet, 1);
  assert.equal(mixed.closing.tagged, 0);
});

/* Time windows and series derived from the app's local ledger. All day keys use local time. */
import { state } from '../core/state.js';
import { N, addDays, localDate } from '../core/util.js';
import { score } from './journal.js';
import { entryDateTimeOfTrade, exitDateTimeOfTrade, ledger, marketOf } from './trades.js';

export const RANGE_KEYS = ['24H', '1W', '1M', '3M', '6M', '1Y', 'All'];
const months = { '1M': 1, '3M': 3, '6M': 6, '1Y': 12 };
export const ms = time => Date.parse(time?.length === 10 ? time + 'T00:00' : time);

export function rangeStart(range, now, first) {
  if (range === 'All') return Math.min(first ?? now, now);
  if (range === '24H') return now - 864e5;
  const end = new Date(now);
  if (range === '1W') return ms(addDays(localDate(end), -6));
  // Include today and walk back whole calendar months, clamping month-end and leap days.
  const day = end.getDate();
  const prior = new Date(end.getFullYear(), end.getMonth() - (months[range] || 1), 1);
  const last = new Date(prior.getFullYear(), prior.getMonth() + 1, 0).getDate();
  prior.setDate(Math.min(day, last) + 1);
  return prior.getTime();
}

export function datedLedger(now = Date.now(), market = 'futures') {
  const events = [];
  for (const event of ledger(market)) {
    const exact = event.kind === 'trade' ? exitDateTimeOfTrade(event.trade) : entryDateTimeOfTrade(event.trade);
    const date = event.time.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const time = ms(exact || date);
    if (Number.isFinite(time) && time <= now && localDate(new Date(time)) === date) {
      events.push({ ...event, t: time, date, dateOnly: !exact });
    }
  }
  return events.sort((a, b) => a.t - b.t);
}

export function startingBalance(events, now = Date.now(), market = 'futures') {
  events ??= datedLedger(now, market);
  if (market === 'combined') {
    const futures = startingBalance(events.filter(e => marketOf(e.trade) === 'futures'), now, 'futures');
    const spot = N(state.settings.spot_starting_balance);
    return spot === null || futures === null ? null : spot + futures;
  }
  if (market === 'spot') return N(state.settings.spot_starting_balance);
  const start = N(state.settings.starting_balance);
  if (start !== null) return start;
  const wallet = N(state.account?.wallet);
  if (wallet === null) return null;
  const stamp = Date.parse(state.account.fetched_at);
  const asOf = Number.isFinite(stamp) ? Math.min(stamp, now) : now;
  const booked = events.reduce((s, e) => s + (e.t <= asOf ? e.delta : 0), 0);
  return wallet - booked;
}

export function chartSeries(mode, range, now = Date.now(), { market = 'futures', events = datedLedger(now, market), start = rangeStart(range, now, events[0]?.t) } = {}) {
  const base = startingBalance(events, now, market);
  if (mode === 'balance' && base === null) mode = 'pnl';
  const trades = events.filter(e => e.kind === 'trade');
  const relevant = mode === 'balance' ? events : trades;
  const period = trades.filter(e => e.t >= start);
  const grouped = new Map();
  for (const e of period) grouped.set(e.date, (grouped.get(e.date) || 0) + e.delta);
  const days = [...grouped];
  const pnl = period.reduce((s, e) => s + e.delta, 0);
  const priorBalance = events.reduce((s, e) => s + (e.t < start ? e.delta : 0), base ?? 0);
  const stats = {
    pnl, trades: period.length, pct: base !== null && priorBalance > 0 ? pnl / priorBalance * 100 : null,
    best: days.reduce((best, row) => !best || row[1] > best[1] ? row : best, null),
    worst: days.reduce((worst, row) => !worst || row[1] < worst[1] ? row : worst, null),
    winDays: days.filter(d => d[1] > 0).length, lossDays: days.filter(d => d[1] < 0).length,
  };
  const meta = { mode, stats, cutoff: start, now, base };
  if (mode === 'daily') {
    // Day totals are centred on the included portion of that local day (including partial 24h windows).
    const pts = days.map(([date, v]) => {
      const left = Math.max(start, ms(date)), right = Math.min(now, ms(addDays(date, 1)));
      return { t: (left + right) / 2, v, date, width: right - left };
    });
    return { ...meta, kind: 'bars', pts, empty: !pts.length };
  }
  if (!relevant.length && (mode !== 'balance' || base === null)) {
    return { ...meta, kind: 'step', pts: [], empty: true };
  }
  let value = mode === 'balance' ? priorBalance : relevant.reduce((s, e) => s + (e.t < start ? e.delta : 0), 0);
  const pts = [{ t: start, v: value, edge: true }];
  for (const e of relevant) {
    if (e.t < start) continue;
    value += e.delta;
    pts.push({ t: e.t, v: value, e, date: e.date });
  }
  if (pts.at(-1).t < now) pts.push({ t: now, v: value, edge: true });
  return { ...meta, kind: 'step', pts, empty: false };
}

export const JOURNAL_SCORES = ['mood_score', 'energy', 'focus'];
/** One row per recorded local date. An absent observation stays null, including rates with no denominator. */
export function dailyRows(events, snapshot = state, now = Date.now()) {
  const rows = new Map(), today = localDate(new Date(now));
  function rowFor(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today) return null;
    const time = ms(date);
    if (!Number.isFinite(time) || localDate(new Date(time)) !== date) return null;
    if (!rows.has(date)) rows.set(date, { date, t: time, trades: [], pnl: null, journal: null,
      tasks: 0, tasksDone: 0, habits: 0, habitsDone: 0, mood_score: null, focus: null, energy: null });
    return rows.get(date);
  }
  for (const event of events) {
    if (event.kind !== 'trade') continue;
    const day = rowFor(event.date);
    if (day) { day.trades.push(event.trade); day.pnl = (day.pnl ?? 0) + event.delta; }
  }
  for (const journal of snapshot.journals) {
    const day = rowFor(journal.entry_date);
    if (!day) continue;
    day.journal = journal;
    for (const key of JOURNAL_SCORES) day[key] = score(journal[key]);
  }
  for (const task of snapshot.tasks) {
    const day = rowFor(task.task_date);
    if (day) { day.tasks++; if (Number(task.done) === 1) day.tasksDone++; }
  }
  for (const habit of snapshot.checklistEntries) {
    const day = rowFor(habit.entry_date);
    if (day) { day.habits++; if (habit.status === 'done') day.habitsDone++; }
  }
  return [...rows.values()].sort((a, b) => a.t - b.t);
}

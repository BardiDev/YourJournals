/* Calendar maths shared by the dashboard widget and the calendar page: Jalali/Gregorian month grids, per-day PnL and market vision. */
// <generated-imports>
import { dateLocale, dateMode, lang } from '../core/i18n.js';
import { state, ui } from '../core/state.js';
import { addDays, localDate } from '../core/util.js';
import { completedTrades, deriveOf, eligibleTrades, entryDateOfTrade, exitDateOfTrade, tradeTouchesDate } from './trades.js';
import { f } from '../features/trades/newPosition.js';
// </generated-imports>

export function jParts(d) {
  const p = new Intl.DateTimeFormat('en-u-ca-persian-nu-latn', { year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(d);
  const g = k => +p.find(x => x.type === k).value;
  return { y: g('year'), m: g('month'), d: g('day') };
}
export function monthFirst(anchor) {
  const d = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate(), 12);
  if (dateMode() === 'gregorian') return new Date(d.getFullYear(), d.getMonth(), 1, 12);
  let n = 0; while (jParts(d).d > 1 && n++ < 40) d.setDate(d.getDate() - 1);
  return d;
}
export function calMove(dir) {
  const f = monthFirst(ui.calendarAnchor);
  if (dateMode() === 'gregorian') ui.calendarAnchor = new Date(f.getFullYear(), f.getMonth() + dir, 1, 12);
  else { const d = new Date(f); d.setDate(d.getDate() + (dir > 0 ? 32 : -1)); ui.calendarAnchor = monthFirst(d); }
}

/** Closed-trade PnL of a day (by exit date) plus counters. */
export function daySummary(key, market = 'combined') {
  const closed = completedTrades(market).filter(r => (exitDateOfTrade(r) || entryDateOfTrade(r)) === key);
  const pnl = closed.reduce((s, r) => s + (deriveOf(r, true).net || 0), 0);
  const touching = eligibleTrades(market).filter(r => tradeTouchesDate(r, key)).length;
  return { key, pnl, closed: closed.length, wins: closed.filter(r => deriveOf(r, true).net > 0).length, touching, hasPnl: closed.length > 0, vision: marketVision(key) };
}
export function marketVision(key) { return (state.marketDays || []).find(m => m.day === key) || null; }
/** Keyword -> colour class, so renamed / custom vision labels still get a sensible colour. */
export function visionClass(label) {
  const s = String(label || '').toLowerCase();
  if (/bull|صعود|long|up/.test(s)) return 'bull';
  if (/bear|نزول|short|down/.test(s)) return 'bear';
  if (/range|رنج|side|خنثی/.test(s)) return 'range';
  if (/bad|خراب|نامناسب|choppy|risk/.test(s)) return 'bad';
  return 'other';
}

/** The visible month as rows of 7 cells (null = padding) with week and month totals. */
export function buildMonth(market = 'combined') {
  const greg = dateMode() === 'gregorian', first = monthFirst(ui.calendarAnchor), fa = lang() === 'fa';
  const same = (a, b) => greg ? a.getMonth() === b.getMonth() : jParts(a).m === jParts(b).m;
  const days = [];
  for (let d = new Date(first); same(d, first) && days.length < 32; d.setDate(d.getDate() + 1)) days.push(new Date(d));
  const lead = fa ? (first.getDay() + 1) % 7 : (first.getDay() + 6) % 7;
  const cells = Array(lead).fill(null);
  for (const dt of days) {
    const key = localDate(dt), s = daySummary(key, market);
    cells.push({ ...s, date: dt, label: greg ? dt.getDate() : jParts(dt).d, small: greg ? '' : dt.getDate() });
  }
  while (cells.length % 7) cells.push(null);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) {
    const row = cells.slice(i, i + 7), real = row.filter(Boolean);
    weeks.push({ cells: row, pnl: real.reduce((s, c) => s + c.pnl, 0), days: real.filter(c => c.hasPnl).length });
  }
  const real = cells.filter(Boolean);
  return { first, weeks, greg, fa, pnl: real.reduce((s, c) => s + c.pnl, 0), tradingDays: real.filter(c => c.hasPnl).length, title: first.toLocaleDateString(dateLocale(), { month: 'long', year: 'numeric' }) };
}
export function weekdayLabels(style) {
  const fa = lang() === 'fa', base = fa ? new Date(2023, 0, 7, 12) : new Date(2023, 0, 2, 12);
  return [...Array(7)].map((_, i) => { const d = new Date(base); d.setDate(base.getDate() + i); return d.toLocaleDateString(fa ? 'fa-IR' : 'en-US', { weekday: style || (fa ? 'narrow' : 'short') }); });
}
export { addDays };

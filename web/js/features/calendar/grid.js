/* Month grid used by both the dashboard widget and the calendar page: win/loss tinted days, market vision, weekly totals. */
// <generated-imports>
import { openModal } from '../../core/dom.js';
import { SG, cls, fmtDate, fmtDateLong, rfmt } from '../../core/format.js';
import { plainT, nf, t } from '../../core/i18n.js';
import { state, ui } from '../../core/state.js';
import { esc, localDate } from '../../core/util.js';
import { buildMonth, marketVision, visionClass, weekdayLabels } from '../../domain/calendar.js';
import { getDaily } from '../../domain/journal.js';
import { deriveOf, eligibleTrades, tradeChronology, tradeLabel, tradeTouchesDate } from '../../domain/trades.js';
import { marketSelector, selectedMarket } from '../trades/market.js';
import { sidePill } from '../trades/parts.js';
// </generated-imports>

/** `short` = compact form for narrow calendar cells (first 4 characters; the full label is in the tooltip). */
export const visionPill = (label, short = false) => label ? `<span class="vis v-${visionClass(label)}" title="${esc(label)}">${esc(short ? [...label].slice(0, 4).join('') : label)}</span>` : '';

/** One-tap picker for the day's market read. The options are the user's own "Vision" variable list. */
export function visionPicker(day) {
  const cur = marketVision(day)?.vision || '', list = state.variables.vision || [];
  return `<div class="vision-picker">${list.map(v => `<button type="button" class="vis-btn v-${visionClass(v)} ${cur === v ? 'on' : ''}" aria-pressed="${cur === v}" data-action="set-vision" data-day="${day}" data-vision="${esc(v)}">${esc(v)}</button>`).join('')}${cur && !list.includes(cur) ? `<button type="button" class="vis-btn on v-${visionClass(cur)}" aria-pressed="true" data-action="set-vision" data-day="${day}" data-vision="${esc(cur)}">${esc(cur)}</button>` : ''}${list.length ? '' : `<span class="tiny">${t('cal.vision.none')}</span>`}</div>`;
}

export function calendarGrid(mode) {
  const m = buildMonth(selectedMarket()), today = localDate(), act = mode === 'dash' ? 'cal-day-open' : 'select-day';
  const rows = m.weeks.map(w => w.cells.map(c => {
    if (!c) return '<div class="cal-day muted-day"></div>';
    const j = getDaily(c.key), tone = c.hasPnl ? (c.pnl > 0 ? 'win' : c.pnl < 0 ? 'loss' : 'be') : '';
    return `<button type="button" class="cal-day ${tone} ${ui.selectedDate === c.key ? 'selected' : ''} ${c.key === today ? 'today' : ''}" data-action="${act}" data-date="${c.key}"><div class="cal-num"><span>${nf(c.label)}</span><small>${c.small}</small></div>${c.vision?.vision ? visionPill(c.vision.vision, true) : ''}<div class="cal-dots">${j ? '<i class="cal-dot"></i>' : ''}${c.touching ? '<i class="cal-dot trade"></i>' : ''}</div>${c.hasPnl ? `<div class="cal-pnl ${cls(c.pnl)}">${SG(c.pnl, 1)}</div>` : ''}</button>`;
  }).join('')).join('');
  const dot = c => `<i class="dot ${c}" style="width:9px;height:9px"></i>`;
  return `<div class="calendar-head"><div class="actions"><button class="btn small" data-action="cal-prev">${m.fa ? '›' : '‹'}</button><strong class="cal-title">${esc(m.title)}</strong><button class="btn small" data-action="cal-next">${m.fa ? '‹' : '›'}</button><button class="btn small ghost" data-action="cal-today">${t('c.today')}</button></div><div class="month-chip ${m.pnl > 0 ? 'win' : m.pnl < 0 ? 'loss' : ''}"><small>${t('cal.monthpnl')}</small><b>${SG(m.pnl)}$</b><span>${t('cal.days', { n: nf(m.tradingDays) })}</span></div></div>
  <div class="calx"><div><div class="legend" style="margin:0 0 10px"><span>${dot('win')} ${t('o.win')}</span><span>${dot('loss')} ${t('o.loss')}</span><span><i class="dot" style="width:9px;height:9px;background:transparent;border:1px solid var(--dim)"></i> ${t('cal.notrades')}</span><span class="vis v-bull">${t('cal.vision')}</span></div><div class="calendar-grid">${weekdayLabels().map(x => `<div class="weekday">${x}</div>`).join('')}${rows}</div></div>
  <aside class="calx-weeks"><div class="divider-label" style="margin-top:0">${t('cal.byweek')}</div>${m.weeks.map((w, i) => `<div class="week-card"><small>${t('cal.week', { n: nf(i + 1) })}</small><b class="${cls(w.pnl)}">${SG(w.pnl)}$</b><span>${t('cal.days', { n: nf(w.days) })}</span></div>`).join('')}</aside></div>`;
}

const activityKinds = [
  ['event', 'cal.l.event'],
  ['journal', 'cal.l.journal'],
  ['task', 'cal.l.tasks'],
  ['trade', 'cal.l.trade'],
  ['habit', 'cal.l.habits']
];

export function calendarMoney(amount, digits) {
  return `${SG(amount, digits)}<span class="calendar-money-mask" aria-hidden="true">•••••</span>`;
}

export function calendarMonth(month) {
  const today = localDate();
  const events = new Set(state.events.map(event => event.event_date));
  const journals = new Set(state.journals.map(journal => journal.entry_date));
  const tasks = new Set(state.tasks.map(task => task.task_date));
  const habits = new Set(state.checklistEntries.map(check => check.entry_date));
  const weekdays = weekdayLabels('long');
  const compact = weekdayLabels(month.fa ? 'narrow' : 'short');
  const rows = month.weeks.map(week => week.cells.map(cell => {
    if (!cell) return '<div class="calendar-padding" aria-hidden="true"></div>';
    const { key, pnl, hasPnl } = cell;
    const active = ui.selectedDate === key;
    const isToday = today === key;
    const vision = cell.vision?.vision;
    const activity = [events.has(key), journals.has(key), tasks.has(key), cell.touching, habits.has(key)];
    const markers = activityKinds.filter((_, index) => activity[index]);
    const label = [fmtDateLong(key), ...markers.map(([, title]) => plainT(title)), vision].filter(Boolean).join(' · ');
    const tone = hasPnl ? (pnl > 0 ? 'win' : pnl < 0 ? 'loss' : 'be') : '';
    const amount = hasPnl ? `<span class="calendar-day-pnl ${cls(pnl)}" dir="ltr">${calendarMoney(pnl, 1)}</span>` : '';
    return `<button type="button" class="cal-day calendar-cell ${tone} ${active ? 'selected' : ''} ${isToday ? 'today' : ''}"
      data-action="select-day" data-date="${key}" aria-pressed="${active}" ${isToday ? 'aria-current="date"' : ''}>
      <span class="calendar-accessible-label">${esc(label)}</span>
      <span class="calendar-day-number" aria-hidden="true"><span>${nf(cell.label)}</span>${cell.small ? `<small>${nf(cell.small)}</small>` : ''}</span>
      ${markers.length ? `<span class="calendar-markers" aria-hidden="true">${markers.map(([kind]) => `<i class="calendar-marker" data-kind="${kind}"></i>`).join('')}</span>` : ''}
      ${vision ? `<span class="calendar-day-vision" aria-hidden="true">${visionPill(vision)}</span>` : ''}${amount}
    </button>`;
  }).join('')).join('');
  const arrow = (action, label, glyph) => `<button class="btn calendar-arrow" type="button" data-action="${action}" aria-label="${esc(plainT(label))}" title="${esc(plainT(label))}">${glyph}</button>`;
  return `<section class="card calendar-month" aria-labelledby="calendar-month-title">
    <header class="calendar-month-header">
      <h3 id="calendar-month-title" class="cal-title">${esc(month.title)}</h3>
      <div class="calendar-month-controls">
        <button class="btn calendar-today" type="button" data-action="cal-today">${t('c.today')}</button>
        <div class="calendar-arrows">${arrow('cal-prev', 'cal.previous', month.fa ? '›' : '‹')}${arrow('cal-next', 'cal.next', month.fa ? '‹' : '›')}</div>
      </div>
    </header>
    <div class="calendar-month-summary">
      <div class="calendar-month-totals">
        <div><span>${t('cal.monthpnl')}</span> <b class="${cls(month.pnl)}" dir="ltr">${calendarMoney(month.pnl)} <small>USD</small></b></div>
        <span>${t('cal.days', { n: nf(month.tradingDays) })}</span>
      </div>
      <div class="calendar-market-filter">${marketSelector()}</div>
    </div>
    <div class="calendar-grid calendar-month-grid">
      ${weekdays.map((day, index) => `<div class="calendar-weekday" title="${esc(day)}"><span>${esc(day)}</span><abbr aria-hidden="true">${esc(compact[index])}</abbr></div>`).join('')}
      ${rows}
    </div>
    <ul class="calendar-legend" aria-label="${esc(plainT('cal.legend'))}">
      ${activityKinds.map(([kind, label]) => `<li><i class="calendar-marker" data-kind="${kind}"></i>${t(label)}</li>`).join('')}
    </ul>
  </section>`;
}

export function calendarWeeks(month) {
  return `<section class="card calendar-weeks" aria-labelledby="calendar-weeks-title">
    <h3 id="calendar-weeks-title">${t('cal.byweek')}</h3>
    <ul>${month.weeks.map((week, index) => `<li>
      <span>${t('cal.week', { n: nf(index + 1) })}</span>
      <b class="${cls(week.pnl)}" dir="ltr">${calendarMoney(week.pnl)} <small>USD</small></b>
      <span>${t('cal.days', { n: nf(week.days) })}</span>
    </li>`).join('')}</ul>
  </section>`;
}

export function dayModal(day) {
  ui.selectedDate = day;
  const trades = eligibleTrades(selectedMarket()).filter(r => tradeTouchesDate(r, day)).sort((a, b) => tradeChronology(a).localeCompare(tradeChronology(b)));
  const mv = marketVision(day), j = getDaily(day);
  openModal(esc(fmtDate(day)), `<div class="form-section" style="margin-top:6px"><h4>${t('cal.vision.title')}</h4>${visionPicker(day)}<label class="field" style="margin-top:12px">${t('cal.vision.note')}<input data-market-note="${day}" value="${esc(mv?.note || '')}" placeholder="${esc(plainT('cal.vision.noteph'))}"></label></div>
  <div class="form-section"><h4>${t('cal.day')} <span>${fmtDate(day)}</span></h4>${trades.length ? trades.map(r => { const d = deriveOf(r), o = d.outcome || 'open'; return `<div class="detail-row"><div class="split"><strong><i class="dot ${o}"></i> ${esc(tradeLabel(r))} ${sidePill(d.side)}</strong><span class="${cls(d.net)}">${r.status === 'closed' ? SG(d.net) + ' · ' + rfmt(d.r) : t('o.open')}</span></div><div><button class="btn small" data-action="edit-trade" data-id="${r.id}">${t('p.details')}</button></div></div>`; }).join('') : `<p class="inline-note" style="margin:0">${t('cal.notrades.day')}</p>`}</div>
  <div class="actions" style="margin-top:14px"><button class="btn primary" data-action="open-journal" data-date="${day}">${j ? '✎ ' + t('j.edit') : '＋ ' + t('cal.journalbtn')}</button><button class="btn" data-action="goto-tasks" data-date="${day}">${t('cal.tasksbtn')}</button></div>`, true);
}

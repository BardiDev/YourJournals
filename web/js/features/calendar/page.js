// <generated-imports>
import { openModal } from '../../core/dom.js';
import { cls, fmtDate, formatTimeOfTrade, rfmt } from '../../core/format.js';
import { dateLocale, lang, nf, plainT, t } from '../../core/i18n.js';
import { state, ui } from '../../core/state.js';
import { esc, localDate } from '../../core/util.js';
import { buildMonth, marketVision } from '../../domain/calendar.js';
import { getChecks, getDaily, score } from '../../domain/journal.js';
import { mdPlain } from '../../domain/markdown.js';
import { deriveOf, eligibleTrades, entryDateOfTrade, exitDateOfTrade, payloadOf, tradeChronology, tradeLabel, tradeTouchesDate } from '../../domain/trades.js';
import { selectedMarket } from '../trades/market.js';
import { calendarMoney, calendarMonth, calendarWeeks, visionPicker } from './grid.js';
import { sidePill } from '../trades/parts.js';
// </generated-imports>

function agendaEvent(event) {
  const time = event.event_time;
  const clock = time ? new Date(`${event.event_date}T${time}`).toLocaleTimeString(lang(), { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', numberingSystem: 'latn' }) : '';
  const reminder = event.remind_minutes === 0 ? t('desk.ontime') : t('desk.before', { n: nf(event.remind_minutes) });
  return `<li class="calendar-event">
    ${time ? `<time class="calendar-event-time" datetime="${esc(time)}" dir="ltr">${esc(clock)}</time>` : `<span class="calendar-event-time">${t('cal.allday')}</span>`}
    <div class="calendar-event-detail">
      <strong dir="auto">${esc(event.title)}</strong>
      ${event.category ? `<small dir="auto">${esc(event.category)}</small>` : ''}
      ${event.note ? `<p dir="auto">${esc(event.note)}</p>` : ''}
      ${event.remind_minutes != null ? `<small class="calendar-event-reminder">${t('desk.remind')} · ${reminder}</small>` : ''}
      <div class="calendar-event-actions">
        <button type="button" class="btn small ghost" data-action="edit-event" data-id="${event.id}">${t('c.edit')}</button>
        <button type="button" class="btn small ghost danger" data-action="delete-event" data-id="${event.id}">${t('c.delete')}</button>
      </div>
    </div>
  </li>`;
}

function agendaTrade(trade, day) {
  const payload = payloadOf(trade), derived = deriveOf(trade);
  const outcome = derived.outcome || 'open';
  const times = [];
  if (entryDateOfTrade(trade) === day) times.push(t('p.in') + ' ' + (formatTimeOfTrade(payload.entry_datetime) || '—'));
  if (exitDateOfTrade(trade) === day) times.push(t('p.out') + ' ' + (formatTimeOfTrade(payload.exit_datetime) || '—'));
  return `<div class="calendar-trade">
    <div class="calendar-trade-top">
      <strong dir="auto">${esc(tradeLabel(trade))}</strong> ${sidePill(derived.side)}
      ${trade.status === 'closed' ? `<b class="${cls(derived.net)}" dir="ltr">${calendarMoney(derived.net)}</b> <span class="tiny" dir="ltr">${rfmt(derived.r)}</span>` : ''}
    </div>
    <small>${[...times, t('o.' + outcome)].join(' · ')}</small>
    ${payload.memo ? `<p dir="auto">${esc(payload.memo.slice(0, 160))}${payload.memo.length > 160 ? '…' : ''}</p>` : ''}
    <button class="btn small ghost" data-action="edit-trade" data-id="${trade.id}">${t('p.details')}</button>
  </div>`;
}

function journalScores(journal) {
  return [['mood_score', 'j.mood'], ['energy', 'j.energy'], ['focus', 'j.focus']].map(([key, label]) => {
    const value = score(journal[key]);
    return `<span class="tag">${t(label)} <bdi>${value === null ? '—' : `${nf(value)}/${nf(10)}`}</bdi></span>`;
  }).join('');
}

function agenda(day, market) {
  const date = new Date(`${day}T12:00:00`);
  const journal = getDaily(day), vision = marketVision(day);
  const trades = eligibleTrades(market).filter(trade => tradeTouchesDate(trade, day)).sort((a, b) => tradeChronology(a).localeCompare(tradeChronology(b)));
  const events = state.events.filter(event => event.event_date === day).sort((a, b) => (a.event_time || '').localeCompare(b.event_time || ''));
  const tasks = state.tasks.filter(task => task.task_date === day);
  const checks = getChecks(day);
  return `<aside class="card calendar-agenda" aria-labelledby="calendar-agenda-title">
    <header class="calendar-agenda-header">
      <span class="calendar-date-tile" aria-hidden="true">${esc(date.toLocaleDateString(dateLocale(), { day: 'numeric' }))}</span>
      <div>
        <h3 id="calendar-agenda-title">${esc(date.toLocaleDateString(dateLocale(), { weekday: 'long' }))}</h3>
        <time datetime="${esc(day)}">${esc(fmtDate(day))}</time>
      </div>
      ${day === localDate() ? `<span class="calendar-agenda-today">${t('c.today')}</span>` : ''}
    </header>
    <section class="calendar-agenda-section">
      <h4><i class="calendar-marker" data-kind="event"></i>${t('cal.events')}${events.length ? `<span class="calendar-event-count">${nf(events.length)}</span>` : ''}</h4>
      ${events.length ? `<ol class="calendar-events">${events.map(agendaEvent).join('')}</ol>` : `<p class="calendar-agenda-empty">${t('cal.noevents')}</p>`}
    </section>
    ${journal ? `<section class="calendar-agenda-section">
      <h4><i class="calendar-marker" data-kind="journal"></i>${t('cal.l.journal')}</h4>
      <strong dir="auto">${journal.title ? esc(journal.title) : t('j.untitled')}</strong>
      ${journal.day_events || journal.free_note ? `<p dir="auto">${esc(mdPlain(journal.day_events || journal.free_note, 140))}</p>` : ''}
      <div class="day-metrics">${journalScores(journal)}</div>
    </section>` : ''}
    ${tasks.length ? `<section class="calendar-agenda-section">
      <h4><i class="calendar-marker" data-kind="task"></i>${t('g.tab.daily')}</h4>
      <p>${t('cal.tasks', { d: nf(tasks.filter(task => task.done).length), n: nf(tasks.length) })}</p>
    </section>` : ''}
    ${trades.length ? `<section class="calendar-agenda-section">
      <h4><i class="calendar-marker" data-kind="trade"></i>${t('cal.trades')}</h4>
      ${trades.map(trade => agendaTrade(trade, day)).join('')}
    </section>` : ''}
    ${checks.length ? `<section class="calendar-agenda-section">
      <h4><i class="calendar-marker" data-kind="habit"></i>${t('j.habits')}</h4>
      <p>${t('cal.habits', { n: nf(checks.filter(check => check.status === 'done').length) })}</p>
    </section>` : ''}
    <section class="calendar-agenda-section calendar-market-note">
      <h4>${t('cal.vision.title')}</h4>
      ${visionPicker(day)}
      <label class="field">${t('cal.vision.note')}
        <input data-market-note="${esc(day)}" value="${esc(vision?.note || '')}" placeholder="${esc(plainT('cal.vision.noteph'))}">
      </label>
    </section>
    <div class="calendar-agenda-links">
      <button class="btn ghost" data-action="open-journal" data-date="${esc(day)}">${t('cal.journalbtn')}</button>
      <button class="btn ghost" data-action="goto-tasks" data-date="${esc(day)}">${t('cal.tasksbtn')}</button>
    </div>
  </aside>`;
}

export function renderCalendar() {
  const market = selectedMarket(), month = buildMonth(market);
  return `<div class="calendar-page">
    <header class="page-head">
      <div><h2>${t('cal.title')}</h2><p>${t('cal.sub')}</p></div>
      <button class="btn primary calendar-add" type="button" data-action="add-event"><span aria-hidden="true">+</span> ${t('ev.title')}</button>
    </header>
    <div class="calendar-layout">${calendarMonth(month)}${agenda(ui.selectedDate, market)}${calendarWeeks(month)}</div>
  </div>`;
}

export function eventModal(ev = {}) {
 const categories = state.variables.event_categories ?? ['personal','work','trade','family','health','reminder'].map(k=>t('ev.c.'+k));
 openModal(ev.id?t('desk.editEvent'):t('ev.title'),`<form id="eventForm"><input type="hidden" name="id" value="${ev.id||''}"><div class="form-grid">
 <label class="field full">${t('ev.name')}<input name="title" value="${esc(ev.title)}" required></label>
 <label class="field">${t('ev.cat')}<input name="category" list="eventCategories" value="${esc(ev.category||categories[0]||'')}"><datalist id="eventCategories">${categories.map(c=>`<option value="${esc(c)}"></option>`).join('')}</datalist></label>
 <label class="field">${t('g.date')}<input name="event_date" type="date" value="${esc(ev.event_date||ui.selectedDate)}" required></label>
 <label class="field">${t('ev.time')}<input name="event_time" type="time" value="${esc(ev.event_time)}"></label>
 <label class="field">${t('desk.remind')}<select name="remind_minutes"><option value="">${t('desk.none')}</option>${[0,5,10,15,30,60,1440].map(n=>`<option value="${n}" ${ev.remind_minutes===n?'selected':''}>${n?t('desk.before',{n:nf(n)}):t('desk.ontime')}</option>`).join('')}</select></label>
 <label class="field full">${t('g.note')}<textarea name="note">${esc(ev.note)}</textarea></label></div>
 <div class="modal-actions"><button class="btn primary" type="submit">${t('c.save')}</button></div></form>`,true);
}

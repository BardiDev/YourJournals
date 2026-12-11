import { empty, openModal, pageHead } from '../../core/dom.js';
import { M, SG, cls, fmtDate, fmtDateLong, pct, rfmt } from '../../core/format.js';
import { plainT, nf, t } from '../../core/i18n.js';
import { state, ui } from '../../core/state.js';
import { esc } from '../../core/util.js';
import { RANGE_KEYS, dailyRows, datedLedger, rangeStart } from '../../domain/series.js';
import { deriveOf, tradeLabel, tradeStats } from '../../domain/trades.js';
import { marketSelector, selectedMarket } from '../trades/market.js';
import { chartStat, journalPanel, ledgerPanel, performancePanel, rangeButtons } from './panels.js';

const ratio = (done, total) => total ? `<bdi>${nf(done)} / ${nf(total)}</bdi>` : '—';
const rating = value => value === null ? '—' : nf(value);
const PAGE_SIZE = 30;

function dailyTable(rows, limit) {
  const keys = ['ax.date', 'chart.s.trades', 'k.net', 'j.mood', 'j.energy', 'j.focus', 'ax.tasks', 'j.habits'];
  const header = keys.map(key => `<th scope="col">${t(key)}</th>`).join('');
  const body = rows.slice().reverse().slice(0, limit).map(r =>
    `<tr><th scope="row"><button class="analysis-day-link" data-action="analytics-day" data-date="${r.date}">${esc(fmtDate(r.date))}</button></th>
    <td>${nf(r.trades.length)}</td><td class="${cls(r.pnl)}">${r.pnl === null ? '—' : SG(r.pnl)}</td>
    <td>${rating(r.mood_score)}</td><td>${rating(r.energy)}</td><td>${rating(r.focus)}</td>
    <td>${ratio(r.tasksDone, r.tasks)}</td><td>${ratio(r.habitsDone, r.habits)}</td></tr>`).join('');
  return `<section class="card analysis-panel"><div class="analysis-title"><h3>${t('ax.byDay')}</h3><span>${t('ax.recordedDays', { n: nf(rows.length) })}</span></div>
    ${rows.length ? `<div class="analysis-scroll" tabindex="0" role="region" aria-label="${esc(plainT('ax.byDay'))}"><table class="analysis-table"><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table></div>` : empty(t('ax.emptyDays'))}
    ${rows.length > limit ? `<button class="btn small" data-action="analysis-more">${t('tf.more', { n: nf(Math.min(PAGE_SIZE, rows.length - limit)), left: nf(rows.length - limit) })}</button>` : ''}</section>`;
}

function moodComparison(rows) {
  const groups = [[0, 3], [4, 6], [7, 10]];
  const matching = rows.filter(r => r.mood_score !== null && r.pnl !== null);
  const title = t('ax.moodTrading');
  return `<section class="card analysis-panel"><div class="analysis-title"><h3>${title}</h3><span>${t('ax.matched', { n: nf(matching.length) })}</span></div>
    ${matching.length ? `<div class="analysis-scroll" tabindex="0" role="region" aria-label="${esc(title)}"><table class="analysis-table"><thead><tr>${['j.mood', 'ax.tradingDays', 'ax.meanDayPnl', 'ax.profitableDays', 'ax.tasks'].map(k => `<th scope="col">${t(k)}</th>`).join('')}</tr></thead><tbody>${groups.map(([low, high]) => {
      const days = matching.filter(r => r.mood_score >= low && r.mood_score <= high);
      const mean = days.length ? days.reduce((sum, r) => sum + r.pnl, 0) / days.length : null;
      const tasks = days.reduce((sum, r) => sum + r.tasks, 0), done = days.reduce((sum, r) => sum + r.tasksDone, 0);
      return `<tr><th scope="row"><bdi>${nf(low)}–${nf(high)}</bdi></th><td>${nf(days.length)}</td><td class="${cls(mean)}">${mean === null ? '—' : SG(mean)}</td><td>${ratio(days.filter(r => r.pnl > 0).length, days.length)}</td><td>${ratio(done, tasks)}</td></tr>`;
    }).join('')}</tbody></table></div>` : empty(t('ax.matchEmpty'))}</section>`;
}

export function renderAnalytics() {
  const now = Date.now(), range = ui.analyticsRange || '1M', market = selectedMarket(), events = datedLedger(now, market);
  const allRows = dailyRows(events, state, now);
  const first = Math.min(allRows[0]?.t ?? now, events[0]?.t ?? now);
  const start = rangeStart(range, now, first);
  const rows = allRows.filter(row => row.t >= start);
  const stats = tradeStats(rows.flatMap(r => r.trades), market);
  const profitFactor = stats.profitFactor === Infinity ? '∞' : stats.profitFactor === null ? '—' : nf(stats.profitFactor, { maximumFractionDigits: 2 });
  const statStrip = `<div class="analysis-kpis">
    ${chartStat(t('k.winrate'), pct(stats.winRate, 1), t('ax.outcomes', { w: nf(stats.wins), l: nf(stats.losses), b: nf(stats.be) }))}
    ${chartStat(t('ax.factor'), profitFactor, t('ax.factorBasis'))}
    ${chartStat(t('k.avgr'), rfmt(stats.avgR), t('ax.knownRisk', { n: nf(stats.rCount) }))}
    ${chartStat(t('k.maxdd'), stats.closed ? M(stats.maxDD) + ' $' : '—', t('ax.drawdownBasis'))}</div>`;
  return `<div class="analytics-page"><div class="analysis-header">${pageHead('', t('nav.analytics'), t('ax.intro'))}</div>
    <div class="analysis-filters">${marketSelector()}${rangeButtons('analysis-range', range, RANGE_KEYS.slice(1))}</div>
    ${statStrip}${ledgerPanel('analysis-ledger', ui.analyticsMode || 'pnl', range, now, { events, start, shared: true })}
    <div class="analysis-pair">${journalPanel('analysis-mood', range, now, { rows, start, shared: true })}${performancePanel(rows, start, now, range)}</div>
    ${moodComparison(rows)}${dailyTable(rows, ui.analyticsLimit || PAGE_SIZE)}</div>`;
}

export function showAnalyticsDay(date) {
  const row = dailyRows(datedLedger(Date.now(), selectedMarket())).find(r => r.date === date);
  if (!row) return;
  const journal = row.journal;
  const trades = row.trades.map(trade => {
    const d = deriveOf(trade);
    return `<div class="stat-row"><strong>${esc(tradeLabel(trade))}</strong><b class="${cls(d.net)}">${SG(d.net)}</b><button class="btn small" data-action="edit-trade" data-id="${Number(trade.id)}">${t('ax.openTrade')}</button></div>`;
  }).join('');
  const tasks = state.tasks.filter(r => r.task_date === date);
  const habits = state.checklistEntries.filter(r => r.entry_date === date);
  const taskNames = tasks.map(task => `<div class="stat-row"><span>${esc(task.text)}</span><b>${t(Number(task.done) === 1 ? 'j.h.done' : 'j.h.later')}</b></div>`).join('');
  const habitNames = habits.map(habit => {
    const label = state.checklistItems.find(i => i.id === habit.item_id)?.label || t('j.habits');
    const status = habit.status === 'done' ? 'j.h.done' : habit.status === 'partial' ? 'j.h.partial' : 'j.h.later';
    return `<div class="stat-row"><span>${esc(label)}</span><b>${t(status)}</b></div>`;
  }).join('');
  openModal(esc(fmtDateLong(date)), `<div class="analysis-day">
    ${journal ? `<section><h4>${esc(journal.title || t('j.untitled'))}</h4>
      <p>${t('j.mood')} ${rating(row.mood_score)} · ${t('j.energy')} ${rating(row.energy)} · ${t('j.focus')} ${rating(row.focus)}</p>
      <button class="btn small" data-action="analytics-journal" data-date="${row.date}">${t('ax.openJournal')}</button></section>` : ''}
    ${trades ? `<section><h4>${t('k.closedn', { n: nf(row.trades.length) })} · ${SG(row.pnl)}</h4>${trades}</section>` : ''}
    ${tasks.length ? `<section><h4>${t('ax.tasks')} · ${ratio(row.tasksDone, row.tasks)}</h4>${taskNames}<button class="btn small" data-action="analytics-tasks" data-date="${row.date}">${t('cal.tasksbtn')}</button></section>` : ''}
    ${habits.length ? `<section><h4>${t('j.habits')} · ${ratio(row.habitsDone, row.habits)}</h4>${habitNames}</section>` : ''}</div>`, true);
  const modal = document.querySelector('#modalRoot .modal');
  modal.querySelector('.close')?.focus();
}

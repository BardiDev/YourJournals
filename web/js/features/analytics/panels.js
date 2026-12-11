import { M, SG, cls, fmtDateShort } from '../../core/format.js';
import { plainT, nf, t } from '../../core/i18n.js';
import { state } from '../../core/state.js';
import { N, esc } from '../../core/util.js';
import { periodCaption, timelineChart } from '../../domain/charts.js';
import { RANGE_KEYS, chartSeries, dailyRows, rangeStart } from '../../domain/series.js';
import { selectedMarket } from '../trades/market.js';
import { tradeLabel } from '../../domain/trades.js';

const journalSeries = [
  { key: 'mood_score', label: 'j.mood', color: 'var(--copper)' },
  { key: 'energy', label: 'j.energy', color: 'var(--sage)', dash: '7 3' },
  { key: 'focus', label: 'j.focus', color: 'var(--steel)', dash: '2 3' },
];
const performanceSeries = [
  { key: 'taskRate', label: 'ax.taskRate', color: 'var(--copper)' },
  { key: 'habitRate', label: 'ax.habitRate', color: 'var(--steel)', dash: '5 3' },
];
const rangeNames = { '24H': 'day', '1W': 'week', '1M': 'month', '3M': 'quarter', '6M': 'halfYear', '1Y': 'year', All: 'all' };
export function rangeButtons(action, range, keys = RANGE_KEYS) {
  return `<div class="periods chart-ranges" role="group" aria-label="${esc(plainT('ax.range'))}">${keys.map(k => {
    const name = esc(plainT('chart.period.' + rangeNames[k]));
    return `<button type="button" data-action="${action}" data-range="${k}" aria-pressed="${range === k}" aria-label="${name}" title="${name}" class="${range === k ? 'active' : ''}"><bdi lang="en">${k}</bdi></button>`;
  }).join('')}</div>`;
}

function panelHead(title, stamp) {
  return `<div class="analysis-title"><h3>${esc(title)}</h3><span>${esc(stamp)}</span></div>`;
}

export function chartStat(label, value, note = '', tone = '') {
  return `<div><small>${esc(label)}</small><b class="${tone}">${value}</b>${note ? `<span>${esc(note)}</span>` : ''}</div>`;
}

export function ledgerPanel(id, mode, range, now, options = {}) {
  const market = selectedMarket();
  const data = chartSeries(mode, range, now, { ...options, market });
  const title = t('w.chart_pnl'), { stats, cutoff, base } = data;
  const modeName = t('chart.m.' + data.mode);
  const action = options.shared ? 'analysis-mode' : 'chart-mode';
  const modes = ['balance', 'pnl', 'daily'].map(k => {
    const disabled = k === 'balance' && base === null;
    return `<button class="${data.mode === k ? 'on' : ''}" aria-pressed="${data.mode === k}" data-action="${action}" data-mode="${k}" ${disabled ? `disabled title="${esc(plainT(market === 'futures' ? 'chart.nobal' : 'ax.anchorNeeded'))}"` : ''}>${t('chart.m.' + k)}</button>`;
  }).join('');
  const dayStat = (label, row) => chartStat(t(label), row ? SG(row[1]) + ' $' : '—', row ? fmtDateShort(row[0]) : '', cls(row?.[1]));
  const details = p => p.e
    ? { action: p.e.kind === 'trade' ? 'edit-trade' : 'edit-transfer', id: p.e.trade.id, label: t(p.e.kind === 'trade' ? 'ax.openTrade' : 'ax.openTransfer') }
    : data.kind === 'bars' ? { action: 'analytics-day', date: p.date, label: t('cal.day') } : null;
  const readout = p => {
    const value = data.mode === 'balance' ? M(p.v) : SG(p.v);
    const event = p.e ? `<small>${esc(p.e.kind === 'trade' ? tradeLabel(p.e.trade) : t('tr.transfer'))} · ${SG(p.e.delta)}</small>` : '';
    return `<span>${esc(modeName)} <b>${value} $</b></span>${event}`;
  };
  const last = data.pts.at(-1), change = stats.pct;
  const pctNote = change === null ? '' : t('ax.ofOpening', { n: nf(change, { maximumFractionDigits: 2 }) });
  const statStrip = `<div class="chart-stats">${chartStat(t('chart.s.pnl'), SG(stats.pnl) + ' $', pctNote, cls(stats.pnl))}
    ${chartStat(t('chart.s.trades'), nf(stats.trades), t('chart.s.wl', { w: nf(stats.winDays), l: nf(stats.lossDays) }))}
    ${dayStat('chart.s.best', stats.best)}${dayStat('chart.s.worst', stats.worst)}</div>`;
  const chart = timelineChart(id, {
    pts: data.pts, start: cutoff, end: now, range, title: modeName, kind: data.kind, money: true,
    series: [{ key: 'v', color: last && last.v < data.pts[0].v ? 'var(--coral)' : 'var(--sage)' }],
    details, readout, emptyText: t('ax.ledgerEmpty'),
  });
  const basis = data.mode === 'balance' ? t(market === 'spot' || N(state.settings.starting_balance) !== null ? 'ax.ledgerBasis' : market === 'combined' ? 'ax.combinedBasis' : 'ax.walletBasis')
    : t(data.mode === 'daily' ? 'ax.dailyBasis' : 'ax.pnlBasis');
  return `<section class="card analysis-panel">${panelHead(title, periodCaption(cutoff, now))}
    <div class="chart-controls">${options.shared ? '' : rangeButtons('chart-range', range)}<div class="seg" role="group" aria-label="${esc(title)}">${modes}</div></div>
    ${statStrip}${chart}<p class="chart-note">${esc(basis)}</p></section>`;
}

function metricPanel(id, title, rows, series, limit, start, now, range, controls, note, details) {
  const legend = series.map(s => {
    const values = rows.map(r => r[s.key]).filter(Number.isFinite);
    const mean = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
    const label = t(s.label), value = mean === null ? '—' : nf(mean, { maximumFractionDigits: 1 }) + (limit === 100 ? '%' : '');
    return `<div><small><i style="border-color:${s.color};border-top-style:${s.dash === '2 3' ? 'dotted' : s.dash ? 'dashed' : 'solid'}"></i>${esc(label)}</small><b>${value}</b></div>`;
  }).join('');
  const chart = timelineChart(id, {
    pts: rows, start, end: now, kind: 'line', series, title, range, fixed: { lo: 0, hi: limit, ticks: limit === 10 ? [0, 2, 4, 6, 8, 10] : [0, 25, 50, 75, 100] },
    details, readout: p => series.map(s => `<span>${esc(plainT(s.label))} <b>${p[s.key] === null ? '—' : nf(p[s.key], { maximumFractionDigits: 1 }) + (limit === 100 ? '%' : '')}</b></span>`).join(''),
    emptyText: t(limit === 10 ? 'ax.moodEmpty' : 'ax.performanceEmpty'),
  });
  return `<section class="card analysis-panel">${panelHead(title, periodCaption(start, now))}${controls}
    <div class="chart-average"><small>${t('ax.dailyMean')}</small><div class="chart-legend">${legend}</div></div>${chart}<p class="chart-note">${esc(note)}</p></section>`;
}

export function journalPanel(id, range, now, options = {}) {
  const allRows = options.rows || dailyRows([], { journals: state.journals, tasks: [], checklistEntries: [] }, now);
  const journals = allRows.filter(row => row.journal);
  const start = options.start ?? rangeStart(range, now, journals[0]?.t);
  const rows = journals.filter(row => row.t >= start);
  const controls = options.shared ? '' : rangeButtons('mood-range', range, RANGE_KEYS.slice(1));
  return metricPanel(id, t('w.chart_mood'), rows, journalSeries, 10, start, now, range, controls, t('ax.moodBasis'),
    p => ({ action: 'open-journal', date: p.date, label: t('ax.openJournal') }));
}

export function performancePanel(rows, start, now, range) {
  const points = rows.filter(r => r.tasks || r.habits).map(r => ({
    ...r, taskRate: r.tasks ? r.tasksDone / r.tasks * 100 : null, habitRate: r.habits ? r.habitsDone / r.habits * 100 : null,
  }));
  return metricPanel('analysis-performance', t('ax.performance'), points, performanceSeries, 100, start, now, range, '', t('ax.performanceBasis'),
    p => ({ action: 'analytics-day', date: p.date, label: t('cal.day') }));
}

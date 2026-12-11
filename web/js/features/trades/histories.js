/* Secondary trade views: take-profit history, stop-loss history, fee history and funding (swap) history. */
// <generated-imports>
import { $, empty, metric } from '../../core/dom.js';
import { M, SG, cls, formatTradeMoment, money, num, rfmt } from '../../core/format.js';
import { nf, plainT, t } from '../../core/i18n.js';
import { N, esc } from '../../core/util.js';
import { completedTrades, deriveOf, eligibleTrades, entryDateOfTrade, exitDateOfTrade, exitDateTimeOfTrade, payloadOf, tradeLabel } from '../../domain/trades.js';
import { selectedMarket } from './market.js';
import { sidePill } from './parts.js';
// </generated-imports>

export const byExit = (a, b) => (exitDateTimeOfTrade(b) || '').localeCompare(exitDateTimeOfTrade(a) || '');
export const sum = a => a.reduce((s, x) => s + x, 0);
export const table = (head, rows, label = '') => rows.length ? `<div class="table-wrap" tabindex="0" ${label ? `role="region" aria-label="${esc(label)}"` : ''}><table><thead><tr>${head.map(([h, c]) => `<th scope="col" class="${c || ''}">${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>` : '';
export const sym = (r, d) => `<td class="l"><b>${esc(tradeLabel(r))}</b> ${sidePill(d.side)}</td>`;

export function exitHistory(kind) {
  const list = completedTrades(selectedMarket()).filter(r => deriveOf(r).exitType === kind).sort(byExit), ds = list.map(r => deriveOf(r));
  const rs = ds.map(d => d.r).filter(v => v !== null);
  const cards = `<div class="grid four trade-hist-summary">${metric(t('hist.count'), nf(list.length), t('hist.of', { n: nf(completedTrades(selectedMarket()).length) }), '▤')}${metric(t('hist.total'), SG(sum(ds.map(d => d.net))) + '$', '', '$', cls(sum(ds.map(d => d.net))))}${metric(t('k.avgr'), rs.length ? rfmt(sum(rs) / rs.length) : '—', '', '↗')}${metric(kind === 'TP' ? t('hist.avgwin') : t('hist.avgloss'), list.length ? SG(sum(ds.map(d => d.net)) / list.length) + '$' : '—', '', '◉')}</div>`;
  const rows = list.map((r, i) => { const d = deriveOf(r), p = payloadOf(r); return `<tr><td class="l">${nf(list.length - i)}</td>${sym(r, d)}<td>${esc(formatTradeMoment(exitDateOfTrade(r), p.exit_datetime))}</td><td class="value-ltr">${money(d.entry, 6)}</td><td class="value-ltr">${money(d.exit, 6)}</td><td class="value-ltr">${money(kind === 'TP' ? d.tp : d.sl, 6)}</td><td class="value-ltr">${money(d.qty, 6)}</td><td class="value-ltr ${cls(d.net)}">${SG(d.net)}</td><td class="value-ltr ${cls(d.r)}">${rfmt(d.r)}</td><td>${esc(p.strategy || '—')}</td><td><button class="btn small" data-action="edit-trade" data-id="${r.id}">${t('p.details')}</button></td></tr>`; });
  return cards + (rows.length ? `<section class="card">${table([['#', 'l'], [t('tr.col.symbol'), 'l'], [t('tr.col.exit')], [t('p.entry')], [t('p.exit')], [kind === 'TP' ? t('p.tp') : t('p.sl')], [t('np.quantity')], [t('k.net')], ['R'], [t('tm.strategy')], [t('p.details')]], rows, plainT(kind === 'TP' ? 'tt.tp' : 'tt.sl'))}</section>` : `<section class="card">${empty(t(kind === 'TP' ? 'hist.tp.none' : 'hist.sl.none'), t('hist.none2'))}</section>`);
}

export function costs(r) { const p = payloadOf(r), d = deriveOf(r), fee = N(p.fee_paid) !== null ? Math.abs(N(p.fee_paid)) : (d.fees !== null ? Math.max(0, d.fees - (N(p.funding) || 0)) : null); return { p, d, fee, funding: N(p.funding) || 0 }; }

export function feeHistory(onlyFunding) {
  const list = eligibleTrades(selectedMarket()).map(r => ({ r, ...costs(r) })).filter(x => onlyFunding ? x.funding !== 0 : (x.fee || 0) > 0).sort((a, b) => byExit(a.r, b.r) || 0);
  const fees = sum(list.map(x => x.fee || 0)), fund = sum(list.map(x => x.funding)), gross = sum(list.map(x => Math.abs(x.d.gross || 0)));
  const cards = onlyFunding
    ? `<div class="grid three trade-hist-summary">${metric(t('hist.count'), nf(list.length), '', '▤')}${metric(t('hist.funding.net'), SG(-fund) + '$', t('hist.funding.hint'), '$', cls(-fund))}${metric(t('hist.funding.avg'), list.length ? SG(-fund / list.length) + '$' : '—', '', '◉')}</div>`
    : `<div class="grid four trade-hist-summary">${metric(t('hist.fees.total'), M(fees) + '$', '', '$')}${metric(t('hist.fees.funding'), SG(-fund) + '$', t('hist.funding.hint'), '↗', cls(-fund))}${metric(t('hist.fees.avg'), list.length ? M(fees / list.length) + '$' : '—', t('hist.of', { n: nf(list.length) }), '◉')}${metric(t('hist.fees.pct'), gross ? num(fees / gross * 100, 1) + '%' : '—', t('hist.fees.pct.d'), '▤')}</div>`;
  const rows = list.map(({ r, p, d, fee, funding }, i) => onlyFunding
    ? `<tr><td class="l">${nf(list.length - i)}</td>${sym(r, d)}<td>${esc(formatTradeMoment(exitDateOfTrade(r) || entryDateOfTrade(r), p.exit_datetime || p.entry_datetime))}</td><td class="value-ltr ${cls(-funding)}">${SG(-funding)}</td><td>${esc(d.durationMin !== null ? Math.round(d.durationMin / 60) + 'h' : '—')}</td><td><button class="btn small" data-action="edit-trade" data-id="${r.id}">${t('p.details')}</button></td></tr>`
    : `<tr><td class="l">${nf(list.length - i)}</td>${sym(r, d)}<td>${esc(formatTradeMoment(exitDateOfTrade(r) || entryDateOfTrade(r), p.exit_datetime || p.entry_datetime))}</td><td class="value-ltr">${M(fee)}$</td><td class="value-ltr ${cls(-funding)}">${funding ? SG(-funding) : '—'}</td><td class="value-ltr">${d.gross ? num(Math.abs(fee || 0) / Math.abs(d.gross) * 100, 1) + '%' : '—'}</td><td class="value-ltr ${cls(d.net)}">${SG(d.net)}</td><td><button class="btn small" data-action="edit-trade" data-id="${r.id}">${t('p.details')}</button></td></tr>`);
  const head = onlyFunding ? [['#', 'l'], [t('tr.col.symbol'), 'l'], [t('tr.col.exit')], [t('hist.funding.col')], [t('tm.duration')], [t('p.details')]] : [['#', 'l'], [t('tr.col.symbol'), 'l'], [t('tr.col.exit')], [t('hist.fee.col')], [t('hist.funding.col')], [t('hist.fee.pct')], [t('k.net')], [t('p.details')]];
  return cards + `<section class="card">${rows.length ? table(head, rows, plainT(onlyFunding ? 'tt.funding' : 'tt.fees')) : empty(t(onlyFunding ? 'hist.funding.none' : 'hist.fees.none'), t('hist.none2'))}</section>`;
}

export function renderHistory(kind) {
  if (kind === 'tp') return exitHistory('TP');
  if (kind === 'sl') return exitHistory('SL');
  return feeHistory(kind === 'funding');
}

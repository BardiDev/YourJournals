import { cardHead, empty } from '../../core/dom.js';
import { SG, cls } from '../../core/format.js';
import { nf, plainT, t } from '../../core/i18n.js';
import { state, ui } from '../../core/state.js';
import { esc } from '../../core/util.js';
import { dayTradeReview } from '../../domain/dayTrades.js';
import { tradeChronology } from '../../domain/trades.js';
import { positionCard } from '../trades/parts.js';

function stateSummary(summary, title, direction) {
  const first = summary.leaders[0];
  const highestCount = first ? nf(first.count) : '';
  const leaderNames = summary.leaders.map(({ label }) => label).join(plainT('j.tradeState.separator'));
  const headline = first
    ? t(summary.leaders.length === 1 ? 'j.tradeState.common' : 'j.tradeState.tie', {
      states: esc(leaderNames), count: highestCount,
    })
    : t(summary.total ? 'j.tradeState.noLabels' : 'j.tradeState.noTrades');
  return `<section class="day-trade-state" data-trade-phase="${direction}">
    <div class="day-trade-state-heading"><h5>${title}</h5>
      <span class="tag">${nf(summary.total)}</span></div>
    <p class="day-trade-state-leader">${headline}</p>
    ${summary.groups.length ? `<ul class="day-trade-state-list">${summary.groups.map(({ label, count }) =>
      `<li><span><bdi>${esc(label)}</bdi></span><meter min="0" max="${summary.tagged}" value="${count}" aria-label="${esc(label)}"></meter><b dir="ltr">${nf(count)}</b></li>`
    ).join('')}</ul>` : ''}
    ${summary.total ? `<p class="tiny">${t('j.tradeState.coverage', { tagged: nf(summary.tagged), total: nf(summary.total) })}</p>` : ''}
  </section>`;
}

export function renderDayPositions() {
  const { opening, closing, records, realizedNet, missingNet } = dayTradeReview(state.trades, ui.selectedDate);
  const rows = records.sort((a, b) => tradeChronology(a).localeCompare(tradeChronology(b)));
  if (!rows.length) {
    return `<section class="card day-trades" id="journalTrades">${cardHead(t('j.positions'))}
      ${empty(t('j.tradeState.empty'), t('j.tradeState.emptyDetail'))}
      <div class="actions"><button type="button" class="btn small" data-page="trades">${t('nav.trades')}</button></div>
    </section>`;
  }

  const pnl = realizedNet !== null
    ? `<p class="day-trades-net">${t('j.tradeState.realized')} <b class="${cls(realizedNet)}" dir="ltr">${SG(realizedNet)} $</b>
        ${missingNet ? `<small>${t('j.tradeState.missingNet', { n: nf(missingNet) })}</small>` : ''}</p>`
    : missingNet ? `<p class="day-trades-net">${t('j.tradeState.missingNet', { n: nf(missingNet) })}</p>` : '';
  return `<section class="card day-trades" id="journalTrades">${cardHead(t('j.positions'))}
    <div class="day-trade-intro"><h4 id="dayTradeMindset">${t('j.tradeState.title')}</h4>${pnl}</div>
    <div class="day-trade-states" role="group" aria-labelledby="dayTradeMindset">
      ${stateSummary(opening, t('j.tradeState.opening'), 'opening')}
      ${stateSummary(closing, t('j.tradeState.closing'), 'closing')}
    </div>
    <details class="day-trades-records">
      <summary>${t('j.tradeState.details', { n: nf(rows.length) })}</summary>
      ${rows.map(trade => positionCard(trade, true)).join('')}
    </details>
  </section>`;
}

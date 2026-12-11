import { plainT, t } from '../../core/i18n.js';
import { ui } from '../../core/state.js';
import { esc } from '../../core/util.js';

const markets = ['futures', 'spot', 'combined'];
try { const stored = sessionStorage.getItem('daybook.market'); if (markets.includes(stored)) ui.tradeMarket = stored; } catch {}
export const selectedMarket = () => ui.tradeMarket || 'futures';
export function setMarket(market) {
  if (!markets.includes(market)) return;
  ui.tradeMarket = market;
  try { sessionStorage.setItem('daybook.market', market); } catch {}
}

export function marketSelector() {
  const active = selectedMarket();
  return `<div class="seg market-selector" role="group" aria-label="${esc(plainT('market.label'))}">${markets.map(k =>
    `<button type="button" class="${active === k ? 'on' : ''}" aria-pressed="${active === k}" data-action="market-scope" data-market="${k}">${esc(plainT('market.' + k))}</button>`
  ).join('')}</div>`;
}

export function marketField(value, locked = false) {
  return `<div class="field"><label>${t('market.label')}<select name="market_type" ${locked ? 'disabled' : ''}>
    ${markets.slice(0, 2).map(k => `<option value="${k}" ${k === value ? 'selected' : ''}>${esc(plainT('market.' + k))}</option>`).join('')}</select></label></div>`;
}

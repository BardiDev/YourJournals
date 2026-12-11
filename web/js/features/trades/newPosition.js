/* "New position" quick form for manual / paper trades: USD-based (risk -> size) or lot-based sizing, with vision,
 * a pre-trade checklist and chart screenshots. Mirrors the layout of professional trade journals. */
// <generated-imports>
import { api } from '../../core/api.js';
import { $, openModal } from '../../core/dom.js';
import { cls, money, num } from '../../core/format.js';
import { plainT, t } from '../../core/i18n.js';
import { S, state, ui } from '../../core/state.js';
import { N, esc, localDate } from '../../core/util.js';
import { visionClass } from '../../domain/calendar.js';
import { currentBalance } from '../../domain/trades.js';
import { checklistFields, draftChecklist } from './checklist.js';
import { marketField, selectedMarket } from './market.js';
// </generated-imports>

export const list = k => (state.variables[k] || []);
export const nowLocal = () => { const d = new Date(); return localDate(d) + 'T' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
export const sel = (name, items, ph, id = '') => `<select name="${name}" ${id ? `id="${id}"` : ''}><option value="">${esc(ph)}</option>${items.map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join('')}</select>`;
export const f = (label, inner, cls = '') => `<div class="field ${cls}"><label>${label}</label>${inner}</div>`;
const selectField = (name, label, items, placeholder) => field(label, name, sel(name, items, placeholder, 'np-' + name));
const field = (label, name, inner, cls = '') => `<div class="field ${cls}"><label for="np-${name}">${label}</label>${inner}</div>`;

export const shotChips = (shots = []) => shots.map((s, i) => `<span class="tag blue"><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.tf || 'chart')}</a><button type="button" class="tag-x" data-action="np-shot-del" data-i="${i}">×</button></span>`).join('');

export function newPositionModal() {
  const uid = S('bitunix_uid', ''), who = uid ? `UID ${uid}` : S('display_name', 'Bardi'), risks = list('risks');
  openModal(`${esc(plainT('np.title'))} <span class="np-sub">${esc(plainT('np.account', { name: who }))}</span>`, `<form id="newPosForm" autocomplete="off">
  <section class="form-section" aria-labelledby="np-order-heading">
    <h4 id="np-order-heading">${t('np.orderDetails')}</h4>
    <div class="np-grid">
      ${marketField(selectedMarket())}
      ${selectField('exchange', t('tm.exchange'), list('exchanges'), plainT('np.ph.exchange'))}
      ${selectField('symbol', t('np.pair'), list('symbols'), plainT('np.ph.pair'))}
      <div class="field"><span class="field-label" id="np-side-label">${t('tm.side')}</span><div class="side-toggle" role="group" aria-labelledby="np-side-label">
        <button type="button" class="long on" aria-pressed="true" data-action="np-side" data-side="LONG">${t('side.long')}</button><button type="button" class="short" aria-pressed="false" data-action="np-side" data-side="SHORT">${t('side.short')}</button>
      </div><input type="hidden" name="side" value="LONG"></div>
      ${field(t('np.entry'), 'entry_price', `<div class="combo"><select name="order_type" aria-label="${esc(plainT('tm.ordertype'))}">${list('order_types').map(x => `<option>${esc(x)}</option>`).join('')}</select><input name="entry_price" id="np-entry_price" type="number" step="any" placeholder="0.00"></div>`)}
      ${field(t('np.open'), 'entry_datetime', `<input name="entry_datetime" id="np-entry_datetime" type="datetime-local" step="60" value="${nowLocal()}" required>`)}
    </div>
  </section>
  <section class="form-section" aria-labelledby="np-risk-heading">
    <h4 id="np-risk-heading">${t('np.riskDetails')}</h4>
    <div class="np-top"><div>
      <div class="np-label" id="np-sizing-label">${t('np.sizing')}</div>
      <div class="seg" id="npMode" role="group" aria-labelledby="np-sizing-label" aria-describedby="npModeHint">
        <button type="button" class="on" aria-pressed="true" data-action="np-mode" data-mode="usd">${t('np.usd')}</button>
        <button type="button" aria-pressed="false" data-action="np-mode" data-mode="lot">${t('np.lot')}</button>
      </div><input type="hidden" name="mode" value="usd"><p class="inline-note" id="npModeHint">${t('np.usd.hint')}</p>
    </div></div>
    <div class="np-grid np-context">
      ${field(t('np.sl'), 'sl_value', `<div class="combo"><select name="sl_type" aria-label="${esc(plainT('np.stopUnit'))}"><option value="price">${t('np.sl.price')}</option><option value="percent">%</option></select><input name="sl_value" id="np-sl_value" type="number" step="any" placeholder="0.00"></div>`)}
      ${field(t('tm.leverage'), 'leverage', `<input name="leverage" id="np-leverage" type="number" step="any" min="1" placeholder="1-2000">`)}
      ${field(t('np.risk'), 'risk_value', `<div class="combo"><select name="risk_type" aria-label="${esc(plainT('np.riskUnit'))}"><option value="percent">%</option><option value="usd">$</option></select><input name="risk_value" id="np-risk_value" type="number" step="any" value="${esc(S('default_risk', '1'))}"></div>${risks.length ? `<div class="chips">${risks.map(r => `<button type="button" class="chip-btn" data-action="np-risk" data-v="${esc(r)}">${esc(r)}</button>`).join('')}</div>` : ''}`)}
      <div class="field span2"><label for="npSize" id="npSizeLabel">${t('np.size.usd')}</label><input name="size" id="npSize" type="number" step="any" placeholder="0.00" aria-describedby="npHint"><div class="np-hint" id="npHint"></div></div>
    </div>
  </section>
  <section class="form-section" aria-labelledby="np-context-heading">
    <h4 id="np-context-heading">${t('tm.context')}</h4>
    ${list('vision').length ? `<div class="np-label" id="np-vision-label">${t('cal.vision.title')}</div><div class="vision-picker" id="npVision" role="group" aria-labelledby="np-vision-label">${list('vision').map(v => `<button type="button" class="vis-btn v-${visionClass(v)}" aria-pressed="false" data-action="np-vision" data-v="${esc(v)}">${esc(v)}</button>`).join('')}</div>` : ''}
    <input type="hidden" name="vision" value="">
    <div class="np-grid np-context">
      ${selectField('strategy', t('tm.strategy'), list('strategies'), plainT('np.ph.strategy'))}
      ${selectField('entry_mental_state', t('tm.mental.in'), list('mental_states'), plainT('np.ph.mental'))}
      ${selectField('timeframe', t('tm.timeframe'), list('timeframes'), plainT('np.ph.tf'))}
      <div class="field full"><label for="npShotUrl">${t('np.shots')}</label><div class="combo"><select id="npShotTf" aria-label="${esc(plainT('tm.timeframe'))}">${['', ...list('timeframes')].map(x => `<option value="${esc(x)}">${esc(x || plainT('np.ph.tf'))}</option>`).join('')}</select><input id="npShotUrl" inputmode="url" dir="ltr" placeholder="https://…"><button type="button" class="btn small" data-action="np-shot-add">${t('c.add')}</button></div><div class="chips np-shots" id="npShots"></div><input type="hidden" name="screenshots" value="[]"></div>
    </div>
  </section>
  <section class="form-section"><h4>${t('tcl.title')}</h4>${checklistFields(draftChecklist())}</section>
  <details class="form-section"><summary>${t('np.more')}</summary><div class="form-grid np-context">${field(t('tm.tp'), 'take_profit_price', `<input name="take_profit_price" id="np-take_profit_price" type="number" step="any">`)}${field(t('tm.memo'), 'memo', `<textarea name="memo" id="np-memo" placeholder="${esc(plainT('tm.memoph'))}"></textarea>`, 'full')}</div></details>
  <div class="modal-actions"><button class="btn" type="button" data-action="close-modal">${t('c.cancel')}</button><button class="btn primary" type="submit">${t('np.create')}</button></div></form>`);
  recalcNewPosition();
}

/** Derives stop-loss price from price/% input. */
export function slPriceFrom(entry, side, type, value) {
  if (value === null || entry === null) return null;
  if (type === 'percent') return entry * (1 + (side === 'LONG' ? -1 : 1) * value / 100);
  return value;
}

/** Recomputes position size (USD mode) or risk (lot mode) and the helper hint line. */
export function recalcNewPosition() {
  const form = document.getElementById('newPosForm'); if (!form) return;
  const g = n => N(form.querySelector(`[name="${n}"]`)?.value), v = n => form.querySelector(`[name="${n}"]`)?.value;
  const size = document.getElementById('npSize'), hint = document.getElementById('npHint');
  const spot = v('market_type') === 'spot', levInput = form.elements.leverage;
  if (spot && !levInput.readOnly) { levInput.dataset.previous = levInput.value; levInput.value = '1'; }
  if (!spot && levInput.readOnly) levInput.value = levInput.dataset.previous || '';
  levInput.readOnly = spot;
  const mode = v('mode'), side = v('side'), entry = g('entry_price'), lev = g('leverage');
  const slp = slPriceFrom(entry, side, v('sl_type'), g('sl_value')), dist = entry !== null && slp !== null ? Math.abs(entry - slp) : null;
  const fee = (N(S('default_fee', '0.05')) || 0) / 100, bal = currentBalance(v('market_type')), rv = g('risk_value');
  const riskUsd = v('risk_type') === 'percent' ? (bal && rv !== null ? bal * rv / 100 : null) : rv;
  let notional = null, qty = null, note = '';
  if (mode === 'usd') {
    if (!size.dataset.manual && entry && dist > 0 && riskUsd) { qty = riskUsd / (dist + fee * (entry + slp)); size.value = (qty * entry).toFixed(2); }
    else if (!size.dataset.manual) size.value = '';
    notional = N(size.value); qty = notional !== null && entry ? notional / entry : null;
  } else { qty = N(size.value); notional = qty !== null && entry ? qty * entry : null; }
  const margin = notional !== null && lev ? notional / lev : null, risk = qty !== null && dist ? qty * dist : null;
  if (!lev) note = `<span class="warn">${t('np.levreq')}</span>`;
  else if (mode === 'usd' && v('risk_type') === 'percent' && !bal) note = `<span class="warn">${t('np.nobal')}</span>`;
  else if (margin !== null) note = `${t('np.margin')} <b>${money(margin)}$</b> · ${t('np.quantity')} <b>${num(qty, 6)}</b>${risk !== null ? ` · ${t('np.riskis')} <b>${money(risk)}$${bal ? ` (${num(risk / bal * 100, 2)}%)` : ''}</b>` : ''}`;
  hint.innerHTML = note;
  form.querySelector('#npSizeLabel').textContent = t(mode === 'usd' ? 'np.size.usd' : 'np.size.lot');
}

/** Builds the payload for POST /api/trades from the quick form. */
export function newPositionPayload(d) {
  const entry = N(d.entry_price), side = d.side, slp = slPriceFrom(entry, side, d.sl_type, N(d.sl_value)), lev = N(d.leverage);
  const sizeVal = N(d.size);
  const qty = d.mode === 'lot' ? sizeVal : (sizeVal !== null && entry ? sizeVal / entry : null), notional = d.mode === 'lot' ? (qty !== null && entry ? qty * entry : null) : sizeVal;
  const parse = k => { try { return JSON.parse(d[k] || '[]'); } catch { return []; } };
  return {
    market_type: d.market_type, entry_type: 'Paper Trade', entry_datetime: d.entry_datetime, symbol: d.symbol, exchange: d.exchange, side, order_type: d.order_type,
    entry_price: entry, stop_loss_price: slp !== null ? +slp.toFixed(8) : null, take_profit_price: N(d.take_profit_price), leverage: lev,
    quantity: qty !== null ? +qty.toFixed(8) : null, order_value: notional !== null ? +notional.toFixed(4) : null,
    position_margin: notional !== null && lev ? +(notional / lev).toFixed(4) : null, strategy: d.strategy, entry_mental_state: d.entry_mental_state,
    timeframe: d.timeframe, vision: d.vision, checklist_snapshot: parse('checklist_snapshot'), screenshots: parse('screenshots'), memo: d.memo || '',
  };
}
export { ui };

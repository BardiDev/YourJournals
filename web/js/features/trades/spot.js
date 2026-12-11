import { api } from '../../core/api.js';
import { cardHead, empty, openModal } from '../../core/dom.js';
import { dateLocale, plainT, nf, t } from '../../core/i18n.js';
import { state } from '../../core/state.js';
import { esc } from '../../core/util.js';
import { recordsPagination } from './exchangeRecords.js';

const kinds = ['balances', 'ledger', 'pending', 'orders', 'fills'];
const pageSize = 50;
let kind = 'balances', offset = 0;
export function selectSpotKind(next) { if (kinds.includes(next)) { kind = next; offset = 0; } }
export function pageSpotRecords(direction) { offset = Math.max(0, offset + direction * pageSize); }

const value = v => esc(v === null || v === undefined || v === '' ? '—' : v);
const amount = (v, asset='') => `<span class="mny value-ltr">${value(v)}</span> ${esc(asset)}`;
function moment(raw) {
  if (!raw) return '—';
  const timestamp = /^\d+$/.test(raw) ? Number(raw) * (Number(raw) < 1e11 ? 1000 : 1) : Date.parse(raw);
  return Number.isFinite(timestamp) ? esc(new Date(timestamp).toLocaleString(dateLocale())) : '—';
}
const settings = () => state.spotStatus || {};
const statusKey = (s, last) => s.running ? 'spot.busy' : last?.partial ? 'spot.partial' : last?.ok === false ? 'spot.failed' : last?.ok ? 'spot.synced' : s.ready ? 'spot.waiting' : 'spot.offline';

export function spotStatusLine() {
  const s = settings(), last = s.last;
  return `<p class="inline-note" role="status">${t(statusKey(s,last))}${last?.at ? ' · ' + moment(last.at) : ''}</p>`;
}

function sourceList() {
  const rows = Object.entries(settings().last?.sources || {});
  return rows.length ? `<details><summary>${t('spot.coverage')}</summary>${rows.map(([name, result]) => {
    const [source,pair] = name.split(':');
    return `<div class="stat-row"><span>${kinds.includes(source) ? t('spot.'+source) : esc(source)} ${esc(pair || '')}</span><b>${result.ok ? nf(result.count) : esc(result.error || t('spot.partial'))}</b></div>`;
  }).join('')}</details>` : '';
}

export function spotSettingsPanel() {
  const s = settings();
  return `<section class="card">${cardHead(t('spot.title'))}${spotStatusLine()}${sourceList()}
    <form id="spotOptions"><div class="form-grid">
      <label class="field">${t('spot.pairs')}<input name="pairs" value="${esc(s.pairs || '')}" placeholder="BTCUSDT ETHUSDT" spellcheck="false"></label>
      <label class="field">${t('spot.days')}<input name="historyDays" type="number" step="1" min="1" max="3650" value="${esc(s.days ?? 30)}" required></label></div>
      <label><input name="auto" type="checkbox" ${s.auto ? 'checked' : ''}> ${t('set.autosync')}</label>
      <p class="inline-note">${t('spot.coverageHelp')}</p><div class="actions"><button type="submit" class="btn">${t('c.save')}</button>
      <button type="button" class="btn" data-action="spot-connect">${t('spot.credentials')}</button>
      ${s.ready ? `<button type="button" class="btn primary" data-action="spot-refresh" ${s.running?'disabled':''}>${t('spot.refresh')}</button>` : ''}</div>
    </form></section>`;
}

export function openSpotConnect() {
  const futures = state.settings.bitunix_ready === '1', s = settings();
  const source = s.ready ? 'saved' : futures ? 'futures' : 'separate';
  openModal(esc(plainT('spot.credentials')), `<form id="spotConnect"><label class="field">${t('spot.keySource')}<select name="keySource">
    ${s.ready ? `<option value="saved">${t('spot.saved')}</option>` : ''}
    ${futures ? `<option value="futures">${t('spot.futuresKey')}</option>` : ''}<option value="separate">${t('spot.separateKey')}</option></select></label>
    <div id="spotKeyFields" ${source === 'separate' ? '' : 'hidden'}><label class="field">${t('sync.key')}<input name="apiKey" type="password" autocomplete="off"></label>
    <label class="field">${t('sync.secret')}<input name="apiSecret" type="password" autocomplete="new-password"></label></div>
    <p class="inline-note">${t('spot.permissions')}</p><div class="modal-actions"><button type="submit" class="btn primary">${t('spot.connect')}</button></div></form>`,true);
}

export function spotOverview() {
  return `<section class="card spot-overview">${cardHead(t('spot.balances'),t('spot.title'))}${spotStatusLine()}<p class="inline-note">${t('spot.journalBasis')}</p><div id="spotOverview"></div>
    <button class="btn small" data-action="spot-open-records">${t('spot.activity')}</button></section>`;
}

export function spotRecordsPanel() {
  return `<section class="card">${cardHead(t('spot.activity'),t('spot.title'))}${spotStatusLine()}
    <div class="seg record-kinds" role="group" aria-label="${esc(plainT('spot.activity'))}">${kinds.map(k=>`<button type="button" data-action="spot-kind" data-kind="${k}" class="${kind===k?'on':''}" aria-pressed="${kind === k}">${t('spot.'+k)}</button>`).join('')}</div>
    <div id="spotRecords"><div class="empty" role="status">${t('xrec.loading')}</div></div></section>`;
}

function displayRows(rows, type, compact) {
  if (!rows.length) return empty(t('xrec.empty'));
  const columns = type === 'balances' ? ['spot.asset','spot.balance','spot.locked'] :
    type === 'ledger' ? ['tf.dt','tf.type','spot.out','spot.in','hist.fee.col'] :
    type === 'fills' ? ['tf.dt','tm.symbol','xrec.id','spot.volume','np.entry','hist.fee.col'] :
    ['tf.dt','tm.symbol','xrec.id','tm.side','spot.volume','np.status'];
  return `<div class="table-wrap record-table ${compact ? 'compact' : ''}" role="region" aria-label="${esc(plainT('spot.' + type))}" tabindex="0"><table><thead><tr>${columns.map(k=>`<th scope="col">${t(k)}</th>`).join('')}${compact?'':`<th scope="col">${t('p.details')}</th>`}</tr></thead><tbody>${rows.map(p=>{
    const cells = type === 'balances' ? [value(p.coin),amount(p.balance),amount(p.balanceLocked)] :
      type === 'ledger' ? [moment(p.date),value(p.labelEn || p.typeId),amount(p.outgoingAmount,p.outgoingAsset),amount(p.incomingAmount,p.incomingAsset),amount(p.feeAmount,p.feeAsset)] :
      type === 'fills' ? [moment(p.ctime),value(p.symbol),value(p.id),amount(p.volume),amount(p.price),amount(p.fee,p.feeCoin)] :
      [moment(p.utime || p.ctime),value(p.symbol),value(p.orderId),value(p.side),amount(p.volume),value(p.status)];
    return `<tr>${cells.map(c=>`<td>${c}</td>`).join('')}${compact?'':`<td><details><summary>${t('p.details')}</summary><pre class="raw-box">${esc(JSON.stringify(p,null,2))}</pre></details></td>`}</tr>`;
  }).join('')}</tbody></table></div>`;
}

export async function loadSpotPanels() {
  for (const id of ['spotOverview','spotRecords']) {
    const box = document.getElementById(id);
    if (!box || box.dataset.loaded) continue;
    box.dataset.loaded = '1';
    const compact = id === 'spotOverview', type = compact ? 'balances' : kind;
    try {
      const data = await api('/api/bitunix/spot-records?kind='+type+'&offset='+(compact ? 0 : offset));
      if (!box.isConnected) continue;
      box.innerHTML = displayRows(compact ? data.rows.slice(0,4) : data.rows,type,compact);
      if (!compact && data.total > pageSize) box.insertAdjacentHTML('beforeend', recordsPagination('spot-page', offset, data.rows.length, data.total));
    } catch (error) { box.textContent = error.message; delete box.dataset.loaded; }
  }
}

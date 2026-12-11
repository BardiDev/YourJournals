// <generated-imports>
import { onChange, onClick, onEvent, onInput, onSubmit } from '../../core/actions.js';
import { api } from '../../core/api.js';
import { $, closeModal, toast } from '../../core/dom.js';
import { nf, t } from '../../core/i18n.js';
import { reloadRender, render, setPage } from '../../core/render.js';
import { state, ui } from '../../core/state.js';
import { N } from '../../core/util.js';
import { payloadOf } from '../../domain/trades.js';
import { csv, csvImportModal, loadCsvFile, missing, resetCsv, runCsvImport, setCsvIncludes, setCsvMap } from './csvImport.js';
import { getFormPayload, tradeModal, transferModal, updateLive } from './modal.js';
import { newPositionModal, newPositionPayload, recalcNewPosition, shotChips } from './newPosition.js';
import { PRESET_SET, emptyFilter, exportTradesCsv, renderTableIntoView, renderTradeList } from './page.js';
import { chooseAnswer, confirmEntry, storeDraft } from './checklist.js';
import { setMarket } from './market.js';
import './spotActions.js';
import { selectRecordKind, pageRecords } from './exchangeRecords.js';
// </generated-imports>

const form = b => b.closest('form');
const jsonField = (f, name) => { try { return JSON.parse(f.querySelector(`[name="${name}"]`).value || '[]'); } catch { return []; } };
const setField = (f, name, v) => { f.querySelector(`[name="${name}"]`).value = typeof v === 'string' ? v : JSON.stringify(v); };
const unlockSize = () => { const s = document.getElementById('npSize'); if (s) delete s.dataset.manual; };
function updatePressedButtons(buttons, selected) {
  for (const button of buttons) {
    const active = selected(button);
    button.classList.toggle('on', active);
    button.setAttribute('aria-pressed', String(active));
  }
}

onClick({
  'export-trades-csv': async () => { exportTradesCsv(); toast(t('tr.csv.done')); },
  'new-trade': async () => { newPositionModal(); },
  'edit-trade': async ({ id }) => { tradeModal(id); },
  'new-transfer': async () => { transferModal(); },
  'edit-transfer': async ({ id }) => { transferModal(id); },
  'delete-trade': async ({ id }) => { if (confirm(t('tm.confirmdel'))) { await api('/api/trades?id=' + id, 'DELETE'); closeModal(); await reloadRender(); toast(t('tm.deleted')); } },
  'goto-checklist-tool': async () => { closeModal(); ui.toolsTab = 'checklist'; setPage('tools'); },
  'choice': async ({ b }) => { chooseAnswer(b); },
  'market-scope': async ({ b }) => { setMarket(b.dataset.market); ui.tradeLimit = 100; render(); },
  'exchange-kind': async ({ b }) => { selectRecordKind(b.dataset.kind); render(); },
  'exchange-page': async ({ dir }) => { pageRecords(dir); render(); },
  /* sub-tabs and filters */
  'trades-tab': async ({ b }) => { ui.tradesTab = b.dataset.tab; render(); },
  'tf-more': async () => { ui.tradeLimit += 200; renderTableIntoView(); },
  'tf-side': async ({ b }) => { ui.tradeLimit = 100; ui.tradeFilter.side = b.dataset.side; renderTradeList(); },
  'tf-preset': async ({ b }) => { ui.tradeLimit = 100; PRESET_SET[b.dataset.preset](ui.tradeFilter); renderTradeList(); },
  'tf-reset': async () => { ui.tradeLimit = 100; ui.tradeFilter = emptyFilter(); renderTradeList(); },
  'tf-adv': async () => { ui.advOpen = !ui.advOpen; renderTradeList(); },
  'filter-missing-sl': async () => { ui.tradeFilter = { ...emptyFilter(), status: 'missing_sl' }; ui.tradesTab = 'positions'; setPage('trades'); },
  /* new position form */
  'np-mode': async ({ b }) => {
    const f = form(b); setField(f, 'mode', b.dataset.mode);
    updatePressedButtons(f.querySelectorAll('#npMode button'), button => button === b);
    f.querySelector('#npModeHint').textContent = t(b.dataset.mode === 'usd' ? 'np.usd.hint' : 'np.lot.hint');
    const size = f.querySelector('#npSize'); size.value = ''; delete size.dataset.manual; recalcNewPosition();
  },
  'np-vision': async ({ b }) => {
    const f = form(b), cur = f.querySelector('[name=vision]').value, next = cur === b.dataset.v ? '' : b.dataset.v;
    setField(f, 'vision', next); updatePressedButtons(f.querySelectorAll('#npVision .vis-btn'), button => button.dataset.v === next);
  },
  'np-side': async ({ b }) => {
    const f = form(b); setField(f, 'side', b.dataset.side);
    updatePressedButtons(f.querySelectorAll('.side-toggle button'), button => button === b); unlockSize(); recalcNewPosition();
  },
  'np-risk': async ({ b }) => { const f = form(b); f.querySelector('[name=risk_value]').value = b.dataset.v; f.querySelector('[name=risk_type]').value = 'percent'; unlockSize(); recalcNewPosition(); },
  'np-shot-add': async ({ b }) => {
    const f = form(b), url = ($('#npShotUrl').value || '').trim(), tf = $('#npShotTf').value;
    if (!/^https?:\/\//i.test(url)) throw new Error(t('np.shot.bad'));
    const next = [...jsonField(f, 'screenshots'), { tf, url }];
    setField(f, 'screenshots', next); $('#npShots').innerHTML = shotChips(next); $('#npShotUrl').value = '';
  },
  'np-shot-del': async ({ b }) => {
    const f = form(b), next = jsonField(f, 'screenshots').filter((_, i) => i !== Number(b.dataset.i));
    setField(f, 'screenshots', next); b.closest('.chips').innerHTML = shotChips(next) || '<span class="tiny">—</span>';
  },
  /* csv import */
  'csv-import': async () => { csvImportModal(); },
  'csv-reset': async () => { resetCsv(); },
  'csv-import-run': async ({ b }) => {
    b.disabled = true; b.textContent = t('csv.running');
    const r = await runCsvImport();
    closeModal(); await reloadRender(); toast(t('csv.done', { c: nf(r.created), s: nf(r.skipped), e: nf(r.errors) }));
  },
});

onSubmit({
  'tradeForm': async ({ f, d }) => {
    const id = d.record_id ? Number(d.record_id) : null, old = id ? state.trades.find(r => r.id === id) : null;
    const payload = { ...(old ? payloadOf(old) : {}), ...getFormPayload(f) };
    if (old && old.source === 'bitunix' && payload.stop_loss_price !== old.payload?.stop_loss_price) payload.sl_source = 'manual';
    await api('/api/trades', 'POST', { id, source: id ? (old?.source || 'paper') : 'paper', payload });
    closeModal(); await reloadRender(); toast(id ? t('tm.updated') : t('tm.created'));
  },
  'transferForm': async ({ d }) => {
    const id = d.record_id ? Number(d.record_id) : null, old = id ? state.trades.find(r => r.id === id) : null, amt = Math.abs(Number(d.amount)) * (d.kind === 'out' ? -1 : 1);
    await api('/api/trades', 'POST', { id, source: 'paper', payload: { ...(old ? payloadOf(old) : {}), market_type: d.market_type, entry_type: 'Margin In/Out', entry_datetime: d.entry_datetime, transfer_amount: amt, memo: d.memo, symbol: '' } });
    closeModal(); await reloadRender(); toast(t('tf.saved'));
  },
  'newPosForm': async ({ d }) => {
    if (!d.symbol || !N(d.entry_price) || !d.entry_datetime) throw new Error(t('np.required'));
    await api('/api/trades', 'POST', { payload: newPositionPayload(d) });
    storeDraft([]); closeModal(); ui.tradesTab = 'positions'; setMarket(d.market_type); setPage('trades'); await reloadRender(); toast(t('tm.created'));
  },
});

onInput(e => {
  const el = e.target;
  if (el.id === 'tradeSearch') { ui.tradeLimit = 100; ui.tradeFilter.q = el.value; renderTableIntoView(); }
  const live = el.closest && el.closest('#tradeForm'); if (live) updateLive(live);
  if (el.closest && el.closest('#newPosForm')) {
    if (el.id === 'npSize') el.dataset.manual = '1';
    else if (['entry_price', 'sl_value', 'risk_value'].includes(el.name)) unlockSize();
    recalcNewPosition();
  }
});
onChange(async e => {
  if (e.target.matches('[data-entry-confirm]')) confirmEntry(e.target);
  const el = e.target, F = ui.tradeFilter;
  const map = { tfStrategy: 'strategy', tfSymbol: 'symbol', tfVision: 'vision', tradeMode: 'src', tradeStatus: 'status', tfFrom: 'from', tfTo: 'to' };
  if (map[el.id] && el.closest('#tradeFilterCard')) { ui.tradeLimit = 100; F[map[el.id]] = el.value || (map[el.id] === 'src' || map[el.id] === 'status' ? 'all' : ''); renderTradeList(); }
  const live = el.closest && el.closest('#tradeForm'); if (live) updateLive(live);
  if (el.closest && el.closest('#newPosForm')) { if (['sl_type', 'risk_type', 'leverage', 'market_type'].includes(el.name)) unlockSize(); recalcNewPosition(); }
  if (el.id === 'csvFile' && el.files[0]) await loadCsvFile(el.files[0]);
  if (el.dataset && el.dataset.csvMap) setCsvMap(el.dataset.csvMap, el.value);
  if (el.id === 'csvIncludes') setCsvIncludes(el.checked);
  if (el.name === 'market_type' && el.closest('#csvMarket') && csv) csv.market = el.value;
});
onEvent('toggle', async e => {
  const box = e.target;
  if (!box || box.id !== 'rawBox' || !box.open || box.dataset.loaded) return;
  box.dataset.loaded = '1';
  const r = await api('/api/trade?id=' + box.dataset.id);
  const body = document.getElementById('rawBody'); if (body) body.textContent = JSON.stringify(r.payload.bitunix_raw, null, 2);
}, true);

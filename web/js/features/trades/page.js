/* Trade journal page: account strip, sub-tabs (positions / take profits / stop losses / fees / funding), filters and the table. */
// <generated-imports>
import { $, cardHead, empty, metric, pageHead } from '../../core/dom.js';
import { M, SG, cls, formatTradeMoment, mny, money, num, rfmt } from '../../core/format.js';
import { plainT, nf, t } from '../../core/i18n.js';
import { render } from '../../core/render.js';
import { S, state, ui } from '../../core/state.js';
import { N, addDays, esc, localDate } from '../../core/util.js';
import { inMarket, marketOf, openExposure, currentBalance, deriveOf, entryDateOfTrade, exitDateOfTrade, isTransfer, payloadOf, tradeChronology, tradeLabel, tradeStats } from '../../domain/trades.js';
import { visionPill } from '../calendar/grid.js';
import { renderMonthlyReview } from '../tools/review.js';
import { renderHistory } from './histories.js';
import { marketSelector, selectedMarket } from './market.js';
import { countLabel, positionChecklist } from './checklist.js';
import { spotOverview, spotRecordsPanel, loadSpotPanels } from './spot.js';
import { exchangeRecordsPanel, loadExchangeRecords } from './exchangeRecords.js';
import { outcomeTag, sidePill } from './parts.js';
// </generated-imports>

export const TABS = ['positions', 'tp', 'sl', 'fees', 'funding'];
export const monthStart = () => localDate().slice(0, 8) + '01';
export const PRESETS = {
  open: f => f.status === 'open', closed: f => f.status === 'closed', wins: f => f.status === 'win', losses: f => f.status === 'loss',
  nosl: f => f.status === 'missing_sl', today: f => f.from === localDate() && f.to === localDate(),
  week: f => f.from === addDays(localDate(), -6) && !f.to, month: f => f.from === monthStart() && !f.to,
};
export const PRESET_SET = {
  open: f => { f.status = f.status === 'open' ? 'all' : 'open'; }, closed: f => { f.status = f.status === 'closed' ? 'all' : 'closed'; },
  wins: f => { f.status = f.status === 'win' ? 'all' : 'win'; }, losses: f => { f.status = f.status === 'loss' ? 'all' : 'loss'; },
  nosl: f => { f.status = f.status === 'missing_sl' ? 'all' : 'missing_sl'; },
  today: f => { const on = PRESETS.today(f); f.from = on ? '' : localDate(); f.to = on ? '' : localDate(); },
  week: f => { const on = PRESETS.week(f); f.from = on ? '' : addDays(localDate(), -6); f.to = ''; },
  month: f => { const on = PRESETS.month(f); f.from = on ? '' : monthStart(); f.to = ''; },
};
export const emptyFilter = () => ({ q: '', status: 'all', src: 'all', side: 'all', strategy: '', symbol: '', vision: '', from: '', to: '', preset: '' });

export let _fcache = { sig: '', list: [] };
/** Filtered + sorted trades. Memoized per filter/data revision so one render never filters twice. */
export function filteredTrades() {
  const sig = selectedMarket() + '|' + JSON.stringify(ui.tradeFilter) + '|' + state.trades.length + '|' + state.rev + '|' + (state.account?.fetched_at || '');
  if (_fcache.sig === sig) return _fcache.list;
  const f = ui.tradeFilter, q = f.q.toLowerCase();
  const list = state.trades.filter(r => {
    if (!inMarket(r, selectedMarket())) return false;
    const p = payloadOf(r), d = deriveOf(r), tr = isTransfer(r);
    const day = entryDateOfTrade(r);
    if (f.from && day < f.from) return false;
    if (f.to && day > f.to) return false;
    if (q && ![r.symbol, p.symbol, p.strategy, p.tag, p.memo, p.mistake, p.tracking, p.vision, r.entry_type].join(' ').toLowerCase().includes(q)) return false;
    if (tr) return (f.status === 'all' || f.status === 'transfer') && f.side === 'all' && !f.strategy && !f.symbol && !f.vision && f.src === 'all';   // transfers have no side/strategy/...
    const st = f.status;
    if (st === 'transfer') return false;
    if (st === 'missing_sl' ? !(r.status === 'closed' && !d.slValid) : st === 'win' || st === 'loss' ? d.outcome !== st : st !== 'all' && r.status !== st) return false;
    if (f.src !== 'all' && r.source !== f.src) return false;
    if (f.side !== 'all' && d.side !== f.side) return false;
    if (f.strategy && p.strategy !== f.strategy) return false;
    if (f.symbol && (p.symbol || r.symbol) !== f.symbol) return false;
    if (f.vision && p.vision !== f.vision) return false;
    return true;
  }).sort((a, b) => tradeChronology(b).localeCompare(tradeChronology(a)));
  _fcache = { sig, list };
  return list;
}

function futuresAccount() {
  const a = state.account, ready = state.settings.bitunix_ready === '1', mp = a && a.equity > 0 ? a.margin / a.equity * 100 : null, uid = S('bitunix_uid', '');
  if (!a) return `<div class="warning">${ready ? t('a.needsync') : t('a.needkey')}</div>`;
  return `<div class="acct-strip"><div><small>${t('market.futuresAccount')} · ${t('w.t.equity')}${uid ? ` · UID ${esc(uid)}` : ''}</small><b>${M(a.equity)}$</b></div><div><small>${t('a.available')}</small><b>${M(a.available)}$</b></div><div><small>${t('a.margin')} · ${mp !== null ? num(mp, 1) + '%' : '—'}</small><b>${M(a.margin)}$</b><div class="progress ${mp >= 75 ? 'red' : ''}" style="margin-top:6px"><i style="width:${Math.min(100, mp || 0)}%"></i></div></div><div><small>${t('a.unrealized')}</small><b class="${cls(a.unrealized)}">${SG(a.unrealized)}$</b></div></div>`;
}

export function acctStrip() {
  const market = selectedMarket();
  const futuresMargin = openExposure('futures').margin, spotCost = openExposure('spot').margin;
  const balance = currentBalance(market);
  const item = (label, amount) => `<div><small>${t(label)}</small><b>${amount === null ? '—' : M(amount) + '$'}</b></div>`;
  const journal = `<div class="acct-strip">
    ${market === 'spot' ? '' : item('market.journalMargin', futuresMargin)}
    ${market === 'futures' ? '' : item('market.spotCost', spotCost)}
    ${market === 'combined' ? item('market.totalCapital', futuresMargin === null || spotCost === null ? null : futuresMargin + spotCost) : ''}
    ${item('market.bookBalance', balance)}
  </div>`;
  return `<div class="trade-accounts">${journal}${market === 'spot' ? '' : futuresAccount()}${market === 'futures' || ui.tradesTab === 'spotrecords' ? '' : spotOverview()}</div>`;
}

export function renderTradeTable() {
  const all = filteredTrades(), list = all.slice(0, ui.tradeLimit);   // paginated: thousands of rows would freeze the page
  if (!list.length) return empty(t('tr.none'), t('tr.none2'));
  const head = [['#', 'l'], ['tr.col.symbol', 'l'], ['tr.col.entry'], ['tr.col.exit'], ['market.capital'], ['tr.col.lev'], ['p.sl'], ['p.tp'], ['p.rr'], ['tr.col.riskpct'], ['k.net'], ['R'], ['tr.col.result'], ['tr.col.source'], ['p.details']];
  return `<div class="table-wrap" tabindex="0" role="region" aria-label="${esc(plainT('tt.positions'))}"><table><thead><tr>${head.map(([k, c]) => `<th scope="col" class="${c || ''}">${k.includes('.') ? t(k) : k}</th>`).join('')}</tr></thead><tbody>${list.map((r, i) => {
    const p = payloadOf(r), d = deriveOf(r), o = r.status === 'unconfirmed' ? 'unconfirmed' : d.outcome || 'open';
    if (isTransfer(r)) { const a = N(p.transfer_amount); return `<tr><td class="l"><i class="dot be"></i> ${nf(all.length - i)}</td><td class="l"><b>${t('tr.transfer')}</b> ${t('market.'+marketOf(r))}</td><td>${esc(formatTradeMoment(entryDateOfTrade(r), p.entry_datetime))}</td><td>—</td><td colspan="5" class="tiny">${esc(p.memo || '')}</td><td></td><td class="value-ltr ${cls(a)}">${SG(a)}</td><td>—</td><td><span class="tag blue">${t('tr.transfer')}</span></td><td><span class="tag">${t('src.manual')}</span></td><td><button class="btn small" data-action="edit-transfer" data-id="${r.id}">${t('c.edit')}</button></td></tr>`; }
    const closed = r.status === 'closed', src = r.source === 'bitunix' ? 'Bitunix' : r.source === 'csv' ? 'CSV' : r.source === 'excel_import' ? 'Excel' : t('src.manual');
    return `<tr class="o-${o}"><td class="l"><i class="dot ${o}"></i> ${nf(all.length - i)}</td><td class="l"><b>${esc(tradeLabel(r))}</b> ${sidePill(d.side)} ${selectedMarket()==='combined'?`<span class="tag">${t('market.'+marketOf(r))}</span>`:''}${p.vision ? '<br>' + visionPill(p.vision) : ''}<div class="tiny">${countLabel(positionChecklist(p))}</div></td><td>${esc(formatTradeMoment(entryDateOfTrade(r), p.entry_datetime))}</td><td>${exitDateOfTrade(r) ? esc(formatTradeMoment(exitDateOfTrade(r), p.exit_datetime)) : '—'}</td><td class="value-ltr">${d.margin===null?'—':M(d.margin)+'$'}</td><td class="value-ltr">${d.lev ? num(d.lev, 0) + 'x' : '—'}</td><td class="value-ltr">${d.sl !== null ? money(d.sl, 6) : `<span class="tag red">${t('p.none')}</span>`}</td><td class="value-ltr">${money(d.tp, 6)}</td><td class="value-ltr">${d.plannedRR !== null && d.plannedRR !== undefined && Number.isFinite(d.plannedRR) ? num(d.plannedRR, 2) : '—'}</td><td class="value-ltr">${d.acctRisk !== null && d.acctRisk !== undefined ? num(d.acctRisk, 2) + '%' : '—'}</td><td class="value-ltr ${cls(closed ? d.net : d.unrealized)}">${closed ? SG(d.net) : (d.unrealized !== null ? SG(d.unrealized) : '—')}</td><td class="value-ltr ${cls(closed ? d.r : d.unrealR)}">${closed ? rfmt(d.r) : (d.unrealR !== null ? rfmt(d.unrealR) : '—')}</td><td>${outcomeTag(o)}</td><td><span class="tag">${src}</span></td><td><button class="btn small" data-action="edit-trade" data-id="${r.id}">${t('p.details')}</button></td></tr>`;
  }).join('')}</tbody></table></div>${all.length > list.length ? `<div class="more-row"><button class="btn" data-action="tf-more">${t('tf.more', { n: nf(Math.min(200, all.length - list.length)), left: nf(all.length - list.length) })}</button></div>` : ''}`;
}

/** Updates only the table + counter (used while typing in the search box, so the input keeps focus). */
export function renderTableIntoView() {
  loadExchangeRecords(); loadSpotPanels();
  const el = $('#tradeTable'); if (el) el.innerHTML = renderTradeTable();
  const c = $('#tfCount'); if (c) c.textContent = t('tf.count', { n: nf(filteredTrades().length), total: nf(state.trades.filter(r=>inMarket(r,selectedMarket())).length) });
  const reset = $('#tradeFilterCard [data-action="tf-reset"]');
  if (reset) reset.disabled = JSON.stringify(ui.tradeFilter) === JSON.stringify(emptyFilter());
}

export function filterCard() {
  const f = ui.tradeFilter, v = state.variables, opt = (list, cur, all) => `<option value="">${all}</option>${list.map(x => `<option value="${esc(x)}" ${cur === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}`;
  const chip = k => {
    const active = PRESETS[k](f);
    return `<button type="button" class="chip-btn ${active ? 'on' : ''}" aria-pressed="${active}" data-action="tf-preset" data-preset="${k}">${t('tf.p.' + k)}</button>`;
  };
  const dirty = JSON.stringify(f) !== JSON.stringify(emptyFilter());
  const statuses = [['all', 'tr.f.all'], ['open', 'o.open'], ['closed', 'tr.f.closed'], ['win', 'o.win'], ['loss', 'o.loss'], ['missing_sl', 'tr.f.nosl'], ['transfer', 'tr.transfer']];
  return `<section class="card" id="tradeFilterCard">${cardHead(t('tf.title'))}
  <div class="tf-row">
   <div class="field grow"><label for="tradeSearch">${t('tf.search')}</label><input id="tradeSearch" placeholder="${esc(plainT('tr.search'))}" value="${esc(f.q)}"></div>
   <div class="field"><label for="tfStrategy">${t('tm.strategy')}</label><select id="tfStrategy">${opt(v.strategies || [], f.strategy, t('tf.any'))}</select></div>
   <div class="field"><span class="field-label" id="tfSideLabel">${t('tm.side')}</span><div class="seg" role="group" aria-labelledby="tfSideLabel">${['all', 'LONG', 'SHORT'].map(s => `<button type="button" class="${f.side === s ? 'on' : ''}" aria-pressed="${f.side === s}" data-action="tf-side" data-side="${s}">${s === 'all' ? t('tf.all') : t('side.' + s.toLowerCase())}</button>`).join('')}</div></div>
   <button type="button" class="btn" data-action="tf-reset" ${dirty ? '' : 'disabled'}>${t('tf.reset')}</button></div>
  <div class="tf-chips"><span class="tiny">${t('tf.presets')}</span>${Object.keys(PRESETS).map(chip).join('')}<button type="button" class="chip-btn" data-action="tf-adv" aria-expanded="${Boolean(ui.advOpen)}" aria-controls="tradeAdvanced">${t('tf.advanced')}</button></div>
  <div class="tf-adv" id="tradeAdvanced" ${ui.advOpen ? '' : 'hidden'}>
    <div class="field"><label for="tfSymbol">${t('tm.symbol')}</label><select id="tfSymbol">${opt(v.symbols || [], f.symbol, t('tf.any'))}</select></div>
    <div class="field"><label for="tfVision">${t('cal.vision.title')}</label><select id="tfVision">${opt(v.vision || [], f.vision, t('tf.any'))}</select></div>
    <div class="field"><label for="tradeMode">${t('tr.col.source')}</label><select id="tradeMode"><option value="all">${t('tr.f.sources')}</option>${['bitunix', 'csv', 'paper'].map(s => `<option value="${s}" ${f.src === s ? 'selected' : ''}>${s === 'paper' ? t('src.manual') : s === 'csv' ? 'CSV' : 'Bitunix'}</option>`).join('')}</select></div>
    <div class="field"><label for="tradeStatus">${t('tr.col.result')}</label><select id="tradeStatus">${statuses.map(([k, key]) => `<option value="${k}" ${f.status === k ? 'selected' : ''}>${t(key)}</option>`).join('')}</select></div>
    <div class="field"><label for="tfFrom">${t('tf.from')}</label><input type="date" id="tfFrom" value="${esc(f.from)}"></div>
    <div class="field"><label for="tfTo">${t('tf.to')}</label><input type="date" id="tfTo" value="${esc(f.to)}"></div>
  </div>
  <div class="tf-foot"><output class="tiny" id="tfCount">${t('tf.count', { n: nf(filteredTrades().length), total: nf(state.trades.filter(r=>inMarket(r,selectedMarket())).length) })}</output><div class="legend">${['win', 'loss', 'be', 'open'].map(outcome => `<span><i class="dot ${outcome}" aria-hidden="true"></i>${t('o.' + outcome)}</span>`).join('')}</div></div></section>
  <section class="card trade-table-card"><div id="tradeTable">${renderTradeTable()}</div></section>`;
}
export function renderTradeList() {
  const list = $('#tradeList');
  if (!list) return;
  const active = document.activeElement;
  list.innerHTML = filterCard();
  if (!active || active.isConnected) return;
  const controls = list.querySelectorAll('button[data-action], input[id], select[id]');
  const match = Array.from(controls).find(control => active.id ? control.id === active.id :
    control.dataset.action === active.dataset.action &&
    control.dataset.side === active.dataset.side &&
    control.dataset.preset === active.dataset.preset);
  if (match) (match.disabled ? list.querySelector('#tradeSearch') : match)?.focus({ preventScroll: true });
}

export function renderTrades() {
  const market = selectedMarket();
  const marketsTabs = [...TABS, ...(market==='spot'?[]:['exchange']), ...(market==='futures'?[]:['spotrecords'])];
  const ms = tradeStats(undefined, selectedMarket()), ready = state.settings.bitunix_ready === '1', tab = marketsTabs.includes(ui.tradesTab) ? ui.tradesTab : 'positions';
  const head = pageHead('', t('tr.title'), t('tr.sub'),
    `<button class="btn primary" data-action="new-trade">＋ ${t('np.new')}</button><button class="btn" data-action="new-transfer">${t('tr.transfer')}</button>${market === 'spot' ? '' : `<button class="btn" data-action="${ready ? 'sync-now' : 'bitunix-sync'}">${t('market.futures')} · ${t(ready ? 'sync.refresh' : 'sync.import')}</button>`}${market === 'futures' ? '' : `<button class="btn" data-action="${state.spotStatus?.ready ? 'spot-refresh' : 'spot-connect'}">${t(state.spotStatus?.ready ? 'spot.refresh' : 'spot.connect')}</button>`}<button class="btn" data-action="csv-import">${t('csv.btn')}</button><button class="btn" data-action="export-trades-csv">${t('tr.csv')}</button>`);
  const tabs = `<div class="tabs" role="group" aria-label="${esc(plainT('tr.title'))}">${marketsTabs.map(k => `<button type="button" class="${tab === k ? 'active' : ''}" aria-pressed="${tab === k}" data-action="trades-tab" data-tab="${k}">${t('tt.' + k)}</button>`).join('')}</div>`;
  const header = `${head}<div class="market-toolbar">${marketSelector()}${tabs}</div>${acctStrip()}`;
  if (tab !== 'positions') return `<div class="trade-page">${header}${tab === 'exchange' ? exchangeRecordsPanel() : tab === 'spotrecords' ? spotRecordsPanel() : renderHistory(tab)}</div>`;
  return `<div class="trade-page">${header}
  <div class="grid four trade-summary">${metric(t('tr.m.total'), nf(ms.total), t('tr.m.totalsub', { c: nf(ms.closed), o: nf(ms.open) }), '▤')}${metric(t('k.net'), SG(ms.pnl) + mny('$'), t('tr.m.netsub'), '$', cls(ms.pnl))}${metric(t('k.winrate'), ms.winRate !== null ? num(ms.winRate, 1) + '%' : '—', t('k.wl', { w: nf(ms.wins), l: nf(ms.losses) }), '◉')}${metric(t('k.avgr'), ms.avgR !== null ? rfmt(ms.avgR) : '—', ms.rCount ? t('tr.m.rsub', { n: nf(ms.rCount), pf: ms.profitFactor === null ? '—' : ms.profitFactor === Infinity ? '∞' : num(ms.profitFactor, 2) }) : t('k.rneeds'), '↗', cls(ms.avgR))}</div>
  ${ms.missingSL ? `<div class="warning"><div class="split"><span>${t('tr.missingsl', { n: nf(ms.missingSL) })}</span><button class="btn small" data-action="filter-missing-sl">${t('tr.onlythese')}</button></div></div>` : ''}
  <div id="tradeList">${filterCard()}</div>
  <section class="card trade-review">${cardHead(t('rv.monthly'))}${renderMonthlyReview(market)}</section></div>`;
}

export function exportTradesCsv(){
 const list=filteredTrades().filter(r=>!isTransfer(r)).reverse();
 const columns=new Map();
 for(const r of list)for(const item of positionChecklist(payloadOf(r)))columns.set(JSON.stringify([item.key,item.label]),item.label);
 const head=['#','Entry','Exit','Symbol','Market','Side','Leverage','Entry Price','Exit Price','Qty','Capital','Order Value','SL','TP','Planned R:R','Risk $','Risk % Acct','Gross','Fees','Net','R','Outcome','Exit Type','Duration (min)','Strategy','Timeframe','Tracking','Mistake','Source','Memo',...[...columns.values()].map(label=>'Check: '+label)];
 const rows=[head];list.forEach((r,i)=>{const p=payloadOf(r),d=deriveOf(r),answers=new Map(positionChecklist(p).map(item=>[JSON.stringify([item.key,item.label]),item.answer]));rows.push([i+1,p.entry_datetime,p.exit_datetime,tradeLabel(r),marketOf(r),d.side,d.lev,d.entry,d.exit,d.qty,d.margin,d.orderValue,d.sl,d.tp,d.plannedRR,d.riskUsd,d.acctRisk,d.gross,d.fees,d.net,d.r,d.outcome,d.exitType,d.durationMin,p.strategy,p.timeframe,p.tracking,p.mistake,r.source,p.memo,...[...columns.keys()].map(k=>answers.get(k)||'')])});
 downloadCsv(`daybook-trades-${localDate()}.csv`,rows)}
export function csvCell(v){const s=(v===null||v===undefined)?'':String(v);return '"'+s.replace(/"/g,'""')+'"'}
export function downloadCsv(filename,rows){const csv='\uFEFF'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n');const blob=new Blob([csv],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}

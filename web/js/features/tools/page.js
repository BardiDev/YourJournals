// <generated-imports>
import { cardHead, empty, openModal, pageHead } from '../../core/dom.js';
import { num, rfmt } from '../../core/format.js';
import { plainT, lang, nf, t } from '../../core/i18n.js';
import { S, state, ui } from '../../core/state.js';
import { esc } from '../../core/util.js';
import { completedTrades, currentBalance, deriveOf, payloadOf } from '../../domain/trades.js';
import { checklistFields, draftChecklist, positionChecklist } from '../trades/checklist.js';
import { marketSelector, selectedMarket } from '../trades/market.js';
import { renderMonthlyReview, renderYearlyReview } from './review.js';
// </generated-imports>
export function runSizeCalc(form) {
  const out = form.querySelector('[data-calc-out]');
  if (!out) return;
  const read = name => parseFloat(form.querySelector(`[name="${name}"]`).value);
  const balance = read('balance'), entry = read('entry'), feePct = read('fee'), sl = read('sl');
  const riskPct = read('risk'), rr = read('rr'), leverage = read('leverage');
  if (![balance, entry, feePct, sl, riskPct, rr, leverage].every(Number.isFinite)) {
    out.innerHTML = empty(t('calc.fill'));
    return;
  }
  if ([balance, entry, sl, riskPct, rr, leverage].some(value => value <= 0) || sl === entry || feePct < 0 || feePct >= 100) {
    out.innerHTML = empty(t('calc.invalid'));
    return;
  }

  const fee = feePct / 100, riskUsd = balance * riskPct / 100, distance = Math.abs(sl - entry);
  const qty = riskUsd / (distance + fee * (entry + sl)), order = qty * entry, margin = order / leverage;
  const short = sl > entry, targetPerUnit = riskUsd * rr / qty;
  const target = short ? (entry * (1 - fee) - targetPerUnit) / (1 + fee) : (targetPerUnit + entry * (1 + fee)) / (1 - fee);
  const feesSL = qty * fee * (entry + sl), feesTP = qty * fee * (entry + target), liqGap = 100 / leverage;
  if (![qty, order, margin, target, feesSL, feesTP].every(Number.isFinite) || qty <= 0 || target <= 0) {
    out.innerHTML = empty(t('calc.unreachable'));
    return;
  }
  const market = selectedMarket(), available = market === 'futures' ? state.account?.available : null;
  const row = (label, value, tone = '') => `<div class="stat-row"><span>${label}</span><b class="value-ltr ${tone}">${value}</b></div>`;
  out.innerHTML = `<div>
    ${row(t('calc.qty'), num(qty, 8))}
    ${row(t('calc.margin'), num(margin, 4) + '$', 'copper')}
    ${row(t('calc.tp', { rr: num(rr, 2) }), num(target, 6), 'positive')}
    ${row(t('calc.profit'), num(riskUsd * rr, 4) + '$', 'positive')}
    ${row(t('calc.loss'), num(riskUsd, 4) + '$', 'negative')}
    ${row(t('calc.dir'), t(short ? 'side.short' : 'side.long'), short ? 'negative' : 'positive')}
    ${row(t('calc.sldist'), num(distance / entry * 100, 3) + '%')}
    ${row(t('tm.ordervalue'), num(order, 4) + '$')}
    ${row(t('calc.marginpct'), num(margin / balance * 100, 2) + '%')}
    ${row(t('calc.marginQty'), num(qty / leverage, 8))}
    ${row(t('calc.feetp'), num(feesTP, 6))}
    ${row(t('calc.feesl'), num(feesSL, 6))}
    ${market === 'spot' ? '' : row(t('calc.liq'), num(liqGap, 2) + '%')}
  </div>
  ${Number.isFinite(available) && margin > available ? `<div class="warning bad">${t('calc.warn.margin', { m: num(margin, 2), a: num(available, 2) })}</div>` : ''}
  ${market !== 'spot' && liqGap <= distance / entry * 100 * 1.2 ? `<div class="warning bad">${t('calc.warn.liq')}</div>` : ''}`;
}

export function renderCalcTab() {
  const market = selectedMarket(), balance = currentBalance(market), fromExchange = market === 'futures' && state.account;
  const field = (name, label, value = '', attributes = '') =>
    `<div class="field"><label for="calc-${name}">${label}</label><input id="calc-${name}" name="${name}" type="number" step="any" value="${esc(value)}" ${attributes}></div>`;
  return `<section class="card">${cardHead(t('calc.title'))}<p class="inline-note">${t('calc.hint')}</p>
    <form id="sizeCalc" class="calculator-layout">
      <div class="calculator-fields">
        <div class="calculator-field-grid">
          ${field('balance', t('calc.balance') + (fromExchange ? ` <span class="tiny">· ${t('calc.fromex')}</span>` : ''), balance === null ? '' : Number(balance.toFixed(4)), 'min="0"')}
          ${field('entry', t('tm.entryprice'), '', 'min="0"')}
          ${field('sl', t('tm.sl'), '', 'min="0"')}
          ${field('risk', t('calc.risk'), S('default_risk', '1'), 'min="0"')}
          ${field('rr', t('calc.rr'), '2', 'min="0"')}
          ${field('leverage', t('tm.leverage'), market === 'spot' ? '1' : '10', market === 'spot' ? 'readonly' : 'min="0"')}
          ${field('fee', t('calc.fee'), S('default_fee', '0.05'), 'min="0"')}
        </div>
      </div>
      <div class="calculator-results">${cardHead(t('calc.results'))}<div class="calculator-output" data-calc-out></div></div>
    </form></section>`;
}
export function optionStats(it){const rows=completedTrades(selectedMarket()).map(r=>({p:payloadOf(r),d:deriveOf(r)}));
 return it.options.map(o=>{const m=rows.filter(x=>String(positionChecklist(x.p).find(item=>item.key===it.key)?.answer||'')===String(o)),w=m.filter(x=>x.d.outcome==='win').length,l=m.filter(x=>x.d.outcome==='loss').length,rs=m.map(x=>x.d.r).filter(v=>v!==null);return {o,n:m.length,wr:(w+l)?w/(w+l)*100:null,avgR:rs.length?rs.reduce((a,b)=>a+b,0)/rs.length:null}})}
export function renderChecklistTool(){
 const items=draftChecklist();
 const manage = item => {
   const id=state.tradeChecklistItems.find(row=>row.key===item.key)?.id;
   const stats=optionStats(item);
   return `<div class="actions">${[['move-tcl', '↑', '-1', 'c.up'],['move-tcl','↓','1','c.down'],['edit-tcl','✎','','c.edit'],['remove-tcl','×','','c.delete']].map(([action,icon,dir,title])=>`<button type="button" class="btn small ghost icon" aria-label="${esc(plainT(title))}" title="${esc(plainT(title))}" data-action="${action}" data-id="${id}" data-dir="${dir}">${icon}</button>`).join('')}</div>
     ${stats.some(s=>s.n)?`<details><summary>${t('tcl.perf')}</summary>${stats.map(s=>`<div class="stat-row"><span>${esc(s.o)}</span><b>${nf(s.n)} · ${s.wr===null?'—':num(s.wr,0)+'%'} · ${s.avgR===null?'—':rfmt(s.avgR)}</b></div>`).join('')}</details>`:''}`;
 };
 return `<section class="card">${cardHead(t('tcl.title'))}
 <div class="split checklist-intro"><p class="inline-note">${t('check.draftHelp')}</p><button class="btn" data-action="add-tcl">＋ ${t('tcl.add')}</button></div>
 <form id="pretradeDraft">${checklistFields(items,manage)}<div class="actions"><button type="button" class="btn primary" data-action="new-trade">${t('check.create')}</button><button type="button" class="btn ghost" data-action="clear-check-draft">${t('check.clear')}</button></div></form></section>`;
}
export function renderTools(){
 const tabs=[['calc',t('tools.calc')],['checklist',t('tools.cl')],['review',t('tools.review')]];
 const body=ui.toolsTab==='checklist'?renderChecklistTool():ui.toolsTab==='review'?`<div class="grid two"><section class="card">${cardHead(t('rv.monthly'))}${renderMonthlyReview(selectedMarket())}</section><section class="card">${cardHead(t('rv.yearly'))}${renderYearlyReview(selectedMarket())}</section></div>`:renderCalcTab();
 return `<div class="tools-page">${pageHead('',t('nav.tools'),t('tools.sub'))}<div class="market-toolbar">${marketSelector()}<div class="tabs" role="group" aria-label="${esc(plainT('nav.tools'))}">${tabs.map(([k,l])=>`<button type="button" class="${ui.toolsTab===k?'active':''}" aria-pressed="${ui.toolsTab===k}" data-action="tools-tab" data-tab="${k}">${l}</button>`).join('')}</div></div>${body}</div>`}
export function tclModal(id){const it=id?state.tradeChecklistItems.find(x=>x.id===Number(id)):null;
 openModal(it?t('tcl.edit'):t('tcl.new'),`<form id="tclForm"><input type="hidden" name="rid" value="${it?.id||''}"><div class="field"><label>${t('tcl.name')}</label><input name="label" required value="${esc(it?.label||'')}" placeholder="${esc(plainT('tcl.nameph'))}"></div><div class="field" style="margin-top:12px"><label>${t('tcl.options')} <span class="tiny">· ${t('tcl.optionshint')}</span></label><input name="options" required value="${esc((it?.options||[t('tcl.yes'),t('tcl.no')]).join(lang()==='fa'?'، ':', '))}"></div><div class="modal-actions"><button class="btn primary" type="submit">${t('c.save')}</button></div></form>`,true)}

// <generated-imports>
import { $, empty, openModal } from '../../core/dom.js';
import { M, SG, cls, fmtDuration, money, num, pct, rfmt, toDateTimeLocal } from '../../core/format.js';
import { plainT, nf, t } from '../../core/i18n.js';
import { state, ui } from '../../core/state.js';
import { N, esc, localDate } from '../../core/util.js';
import { marketOf, derive, deriveOf, payloadOf, tradeLabel } from '../../domain/trades.js';
import { checklistFields, positionChecklist } from './checklist.js';
import { marketField, selectedMarket } from './market.js';
import { shotChips } from './newPosition.js';
import { outcomeTag, sidePill } from './parts.js';
// </generated-imports>
export function optsWithCurrent(values,current){const a=(values||[]).slice();if(current!==null&&current!==undefined&&current!==''&&!a.some(x=>String(x)===String(current)))a.unshift(current);return a}
export function selOptions(values,current){return `<option value="">${t('c.choose')}</option>${values.map(v=>`<option ${String(current??'')===String(v)?'selected':''} value="${esc(v)}">${esc(v)}</option>`).join('')}`}
export function inputField(label,key,value='',type='text',extra=''){return `<div class="field"><label for="trade-${key}">${label}</label><input id="trade-${key}" name="${key}" type="${type}" value="${esc(value??'')}" ${extra}></div>`}
export function selectField(label,key,values,current=''){return `<div class="field"><label for="trade-${key}">${label}</label><select id="trade-${key}" name="${key}">${selOptions(values,current)}</select></div>`}
export function lockedOrInput(label,key,value,locked){if(locked){const shown=(value===null||value===undefined||value==='')?'—':value;return `<div class="field"><label>${label} <span class="tiny">· ${t('tm.fromex')}</span></label><div class="locked-value">${esc(shown)}</div><input type="hidden" name="${key}" value="${esc(value??'')}"></div>`}return inputField(label,key,value??'','number','step="any"')}
export const NUMERIC_KEYS=['entry_price','quantity','leverage','position_margin','order_value','entry_fee_rate','stop_loss_price','take_profit_price','planned_return_r','actual_exit_price','margin_closed_pct','exit_fee_rate','actual_return_r','gross_pnl','position_fees','net_pnl','transfer_amount'];
export function getFormPayload(form){const out={};for(const [k,v] of new FormData(form).entries())if(k!=='record_id')out[k]=v;NUMERIC_KEYS.forEach(k=>{if(out[k]==='')out[k]=null;else if(out[k]!==undefined)out[k]=Number(out[k])});['checklist_snapshot','screenshots'].forEach(k=>{if(typeof out[k]==='string'){try{out[k]=JSON.parse(out[k]||'[]')}catch{out[k]=[]}}});return out}
export function liveStripHtml(d){
 return `<div><small>${t('p.rr')}</small><b>${d.plannedRR!==null&&d.plannedRR!==undefined&&Number.isFinite(d.plannedRR)?num(d.plannedRR,2):'—'}</b></div><div><small>${t('p.risk')}</small><b>${d.riskUsd!==null?M(d.riskUsd)+'$':'—'}</b></div><div><small>${t('tm.acctrisk')}</small><b>${d.acctRisk!==null&&d.acctRisk!==undefined?num(d.acctRisk,2)+'%':'—'}</b></div><div><small>${t('tm.slpct')}</small><b>${d.slPct!==null?num(d.slPct,2)+'%':'—'}</b></div><div><small>${t(d.closed ? 'k.net' : 'p.unreal')}</small><b class="${cls(d.closed?d.net:d.unrealized)}">${SG(d.closed?d.net:d.unrealized)}</b></div><div><small>${d.closed?t('p.achr'):t('tm.unrealr')}</small><b class="${cls(d.closed?d.r:d.unrealR)}">${rfmt(d.closed?d.r:d.unrealR)}</b></div>`}
export function liveRiskNote(d,p){
 if(d.entry===null||d.dir===0)return `<span class="tiny">${t('tm.note.fill')}</span>`;
 if(d.slMissing)return `<div class="warning bad" style="margin-top:10px">${t('tm.note.nosl')}</div>`;
 if(d.slWrongSide)return `<div class="warning" style="margin-top:10px">${t('tm.note.wrong')}</div>`;
 const ex=N(p.exchange_sl_price),notes=[];if(ex!==null&&d.sl!==null&&Math.abs(ex-d.sl)>1e-9)notes.push(t('tm.note.exsl',{v:money(ex,6)}));
 if(p.sl_source==='history')notes.push(t('tm.note.hist'));
 return notes.length?`<p class="inline-note">${notes.join(' ')}</p>`:''}
export function liveDerive(form){const rec=ui.selectedTradeId?state.trades.find(r=>r.id===ui.selectedTradeId):null;const p={...(rec?payloadOf(rec):{}),...getFormPayload(form)};const closed=!!(p.exit_datetime||p.actual_exit_price);return {d:derive({id:rec?.id||0,updated_at:'live',status:closed?'closed':'open',source:rec?.source||'paper',entry_type:'Trade',payload:p,net_pnl:null,achieved_r:null}),p}}
export function updateLive(form){const strip=$('#liveStrip');if(!strip)return;const {d,p}=liveDerive(form);strip.innerHTML=liveStripHtml(d);const n=$('#liveNote');if(n)n.innerHTML=liveRiskNote(d,p);
 const rr=$('#plannedRRView');if(rr)rr.textContent=d.plannedRR!==null&&d.plannedRR!==undefined&&Number.isFinite(d.plannedRR)?num(d.plannedRR,2):'—';
 const r=$('#liveResults');if(r)r.innerHTML=`<div class="stat-row"><span>${t('tm.gross')}</span><b class="value-ltr ${cls(d.gross)}">${SG(d.gross)}</b></div><div class="stat-row"><span>${t('tm.fees')}</span><b class="value-ltr">${d.fees!==null?M(d.fees):'—'}</b></div><div class="stat-row"><span>${t('k.net')}</span><b class="value-ltr ${cls(d.net)}">${SG(d.net)}</b></div><div class="stat-row"><span>${t('p.achr')} ${d.rSource==='manual'?`<small class="tiny">(${t('tm.manual')})</small>`:''}</span><b class="value-ltr ${cls(d.r)}">${rfmt(d.r)}</b></div><div class="stat-row"><span>${t('tm.gain')}</span><b class="value-ltr ${cls(d.tradeGain)}">${pct(d.tradeGain)}</b></div><div class="stat-row"><span>${t('tm.acctchange')}</span><b class="value-ltr ${cls(d.acctChange)}">${pct(d.acctChange)}</b></div><div class="stat-row"><span>${t('tm.duration')}</span><b>${fmtDuration(d.durationMin)}</b></div><div class="stat-row"><span>${t('tm.exittype')}</span><b>${esc(d.exitType||'—')}</b></div>`;
}
export function tradeModal(id){
 const record=id?state.trades.find(r=>r.id===Number(id)):null,p=record?payloadOf(record):{};ui.selectedTradeId=record?record.id:null;
 const ex=record&&record.source==='bitunix',closedEx=ex&&record.status==='closed',now=localDate()+'T12:00',v=state.variables||{};
 const feeRates = (v.fee_rates || []).map(N).filter(rate => rate !== null && rate >= 0);
 const feeOptions = !ex && feeRates.length
   ? `<datalist id="trade-fee-rates">${feeRates.map(rate => `<option value="${rate}"></option>`).join('')}</datalist>`
   : '';
 const feeAttributes = feeOptions ? 'step="any" list="trade-fee-rates"' : 'step="any"';
 const d0=record?deriveOf(record):derive({id:0,status:'open',payload:{}});
 const sym=optsWithCurrent(v.symbols||['BTC','ETH','SOL'],p.symbol),exs=optsWithCurrent(v.exchanges||['Bitunix'],p.exchange),strat=optsWithCurrent(v.strategies||[],p.strategy),entryStates=optsWithCurrent(v.mental_states,p.entry_mental_state),exitStates=optsWithCurrent(v.mental_states,p.exit_mental_state),tfs=optsWithCurrent(v.timeframes||[],p.timeframe),mist=optsWithCurrent(v.mistakes||[],p.mistake),trk=optsWithCurrent(v.trackings||[],p.tracking);
 const items=positionChecklist(p),side=String(p.side||'').toUpperCase();
 const sideHtml=ex&&side?`<div class="field"><label>${t('tm.side')} <span class="tiny">· ${t('tm.fromex')}</span></label><div class="side-pill ${side==='SHORT'?'short':'long'}" style="width:max-content">${side}</div><input type="hidden" name="side" value="${esc(side)}"></div>`:selectField(t('tm.side'),'side',['LONG','SHORT'],side);
 const form=`<form id="tradeForm"><input type="hidden" name="record_id" value="${record?.id||''}">${feeOptions}
 <div class="live-strip" id="liveStrip">${liveStripHtml(d0)}</div><div id="liveNote">${liveRiskNote(d0,p)}</div>
 <div class="form-section"><h4>${t('tm.s1')}</h4><div class="form-grid three">
 ${marketField(record ? marketOf(record) : selectedMarket(), ex)}${inputField(t('tm.entrydt'),'entry_datetime',toDateTimeLocal(p.entry_datetime)||now,'datetime-local','step="60"')}${inputField(t('tm.tag'),'tag',p.tag||'')}${selectField(t('tm.rectype'),'entry_type',record?[p.entry_type||'Trade']:['Paper Trade'],p.entry_type||'Paper Trade')}
 ${selectField(t('tm.symbol'),'symbol',sym,p.symbol||'BTC')}${selectField(t('tm.exchange'),'exchange',exs,p.exchange||(ex?'Bitunix':''))}${selectField(t('tm.strategy'),'strategy',strat,p.strategy||'')}
 ${sideHtml}${lockedOrInput(t('tm.entryprice'),'entry_price',p.entry_price,ex)}${lockedOrInput(t('tm.leverage'),'leverage',p.leverage,ex)}${lockedOrInput(t('np.quantity'),'quantity',p.quantity,ex)}${lockedOrInput(t('market.capital'),'position_margin',p.position_margin,ex)}${lockedOrInput(t('tm.ordervalue'),'order_value',p.order_value,ex)}
 ${selectField(t('tm.ordertype'),'order_type',optsWithCurrent(v.order_types,p.order_type),p.order_type||'')}${selectField(t('tm.timeframe'),'timeframe',tfs,p.timeframe||'')}${ex?`<div class="field"><label>${t('tm.feepaid')} <span class="tiny">· ${t('tm.fromex')}</span></label><div class="locked-value">${esc(p.fee_paid??'—')}</div></div>`:inputField(t('tm.entryfee'),'entry_fee_rate',p.entry_fee_rate,'number',feeAttributes)}
 ${selectField(t('tm.mental.in'),'entry_mental_state',entryStates,p.entry_mental_state||'')}${inputField(t('tm.shot.in'),'entry_screenshot',p.entry_screenshot||'','url')}</div>
 ${ex?`<p class="inline-note">${t('tm.exnote')}</p>`:''}</div>
 <div class="form-section"><h4>${t('tm.context')}</h4><div class="form-grid">${selectField(t('cal.vision.title'),'vision',optsWithCurrent(v.vision||[],p.vision),p.vision||'')}</div>${p.confirmations?.length ? `<div class="field"><label>${t('check.previous')}</label><div class="chips">${p.confirmations.map(c => `<span class="tag">${esc(c)}</span>`).join('')}</div></div>` : ''}<div class="field" style="margin-top:12px"><label>${t('np.shots')}</label><div class="chips">${shotChips(p.screenshots||[])||'<span class="tiny">—</span>'}</div><input type="hidden" name="screenshots" value="${esc(JSON.stringify(p.screenshots||[]))}"></div></div>
 <div class="form-section"><h4>${t('tm.s2')}</h4>${checklistFields(items)}</div>
 <div class="form-section"><h4>${t('tm.s3')}</h4><div class="form-grid three">
 ${inputField(t('tm.sl'),'stop_loss_price',p.stop_loss_price,'number','step="any"')}${inputField(t('tm.tp'),'take_profit_price',p.take_profit_price,'number','step="any"')}
 <div class="field"><label>${t('p.rr')} <span class="tiny">· ${t('tm.auto')}</span></label><div class="locked-value" id="plannedRRView">${d0.plannedRR!==null&&d0.plannedRR!==undefined&&Number.isFinite(d0.plannedRR)?num(d0.plannedRR,2):'—'}</div></div></div>
 <p class="inline-note">${t('tm.rrnote')}</p></div>
 <div class="form-section"><h4>${t('tm.s4')}</h4><div class="form-grid three">
 ${closedEx?`<div class="field"><label>${t('tm.exitdt')} <span class="tiny">· ${t('tm.fromex')}</span></label><div class="locked-value">${esc(toDateTimeLocal(p.exit_datetime)||'—')}</div><input type="hidden" name="exit_datetime" value="${esc(toDateTimeLocal(p.exit_datetime))}"></div>`:inputField(t('tm.exitdt'),'exit_datetime',toDateTimeLocal(p.exit_datetime),'datetime-local','step="60"')}
 ${lockedOrInput(t('tm.exitprice'),'actual_exit_price',p.actual_exit_price,closedEx)}${closedEx?'':inputField(t('tm.closedpct'),'margin_closed_pct',p.margin_closed_pct,'number','step="any" placeholder="100"')}
 ${selectField(t('tm.exittype'),'exit_type',optsWithCurrent(v.exit_types,p.exit_type),p.exit_type||'')}${ex?'':inputField(t('tm.exitfee'),'exit_fee_rate',p.exit_fee_rate,'number',feeAttributes)}${selectField(t('tm.mental.out'),'exit_mental_state',exitStates,p.exit_mental_state||'')}${inputField(t('tm.shot.out'),'exit_screenshot',p.exit_screenshot||'','url')}</div></div>
 <div class="form-section"><h4>${t('tm.s5')}</h4><div id="liveResults"></div>
 ${ex?'':`<details style="margin-top:12px"><summary class="tiny" style="cursor:pointer">${t('tm.manualfix')}</summary><div class="form-grid three" style="margin-top:12px">${inputField(t('tm.gross'),'gross_pnl',p.gross_pnl,'number','step="any"')}${inputField(t('tm.fees'),'position_fees',p.position_fees,'number','step="any"')}${inputField(t('k.net'),'net_pnl',p.net_pnl,'number','step="any"')}${inputField(t('p.achr'),'actual_return_r',p.actual_return_r,'number','step="any"')}</div><p class="inline-note">${t('tm.manualnote')}</p></details>`}</div>
 <div class="form-section"><h4>${t('tm.s6')}</h4><div class="form-grid">${selectField(t('tm.tracking'),'tracking',trk,p.tracking||'')}${selectField(t('tm.mistake'),'mistake',mist,p.mistake||'')}${inputField(t('tm.rating'),'rating',p.rating||'')}${inputField(t('tm.psTag'),'ps_tag',p.ps_tag||'')}<div class="field full"><label for="trade-memo">${t('tm.memo')}</label><textarea id="trade-memo" name="memo" placeholder="${esc(plainT('tm.memoph'))}">${esc(p.memo||'')}</textarea></div></div></div>
 ${record&&record.has_raw?`<details class="form-section" id="rawBox" data-id="${record.id}"><summary><strong>${t('tm.raw')}</strong></summary><div class="raw-box" id="rawBody" style="margin-top:10px">…</div></details>`:''}
 <div class="modal-actions"><button class="btn primary" type="submit">${t('c.save')}</button><button class="btn ghost" type="button" data-action="close-modal">${t('c.cancel')}</button>${record?`<button class="btn danger" type="button" data-action="delete-trade" data-id="${record.id}">${t('tm.delete')}</button>`:''}</div></form>`;
 const o=record?.status==='unconfirmed'?'unconfirmed':d0.outcome||'open';
 openModal(record?`<i class="dot ${o}"></i> ${esc(tradeLabel(record))} ${sidePill(side)} ${outcomeTag(o)}`:t('tm.newtitle'),form);updateLive($('#tradeForm'))}
export function transferModal(id){
 const rec=id?state.trades.find(r=>r.id===Number(id)):null,p=rec?payloadOf(rec):{},amt=N(p.transfer_amount);
 openModal(rec?t('tf.edit'):t('tf.new'),`<form id="transferForm"><input type="hidden" name="record_id" value="${rec?.id||''}"><div class="warning good" style="margin-bottom:14px">${t('tf.hint')}</div><div class="form-grid">${marketField(rec ? marketOf(rec) : selectedMarket())}<div class="field"><label>${t('tf.type')}</label><select name="kind"><option value="in" ${amt===null||amt>=0?'selected':''}>${t('tf.in')}</option><option value="out" ${amt!==null&&amt<0?'selected':''}>${t('tf.out')}</option></select></div><div class="field"><label>${t('tf.amount')}</label><input name="amount" type="number" step="any" min="0" required value="${amt!==null?Math.abs(amt):''}"></div><div class="field"><label>${t('tf.dt')}</label><input name="entry_datetime" type="datetime-local" step="60" value="${toDateTimeLocal(p.entry_datetime)||localDate()+'T12:00'}" required></div><div class="field"><label>${t('tf.note')}</label><input name="memo" value="${esc(p.memo||'')}"></div></div><div class="modal-actions"><button class="btn primary" type="submit">${t('c.save')}</button>${rec?`<button class="btn danger" type="button" data-action="delete-trade" data-id="${rec.id}">${t('c.delete')}</button>`:''}</div></form>`,true)}

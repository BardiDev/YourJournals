// <generated-imports>
import { $ } from '../../core/dom.js';
import { M, SG, cls, formatTradeMoment, money, num, rfmt } from '../../core/format.js';
import { plainT, t } from '../../core/i18n.js';
import { state } from '../../core/state.js';
import { esc } from '../../core/util.js';
import { deriveOf, entryDateOfTrade, exitDateOfTrade, marketOf, payloadOf, tradeLabel } from '../../domain/trades.js';
// </generated-imports>
export function sidePill(side){const s=String(side||'').toUpperCase();return s?`<span class="side-pill ${s==='SHORT'?'short':'long'}">${esc(s)}</span>`:''}
export function outcomeTag(o){return `<span class="outcome-tag"><i class="dot ${o}"></i>${t('o.'+o)}</span>`}
export function slWarning(d){if(d.slMissing)return `<span class="tag red" title="${esc(plainT('p.nosl.tip'))}">${t('p.nosl')}</span>`;if(d.slWrongSide)return `<span class="tag yellow" title="${esc(plainT('p.slwrong.tip'))}">${t('p.slwrong')}</span>`;return ''}
export function positionCard(r,withMemo=false){
 const p=payloadOf(r),d=deriveOf(r),eq=marketOf(r)==='futures'?state.account?.equity:null,o=r.status==='unconfirmed'?'unconfirmed':d.outcome||(d.closed?'closed':'open');
 const risk=d.riskUsd!==null?`${M(d.riskUsd)}$${eq?` · ${num(d.riskUsd/eq*100,2)}%`:''}`:'—';
 return `<article class="pos-card ${o}"><div class="split"><strong>${esc(tradeLabel(r))} <span class="tag">${t('market.'+marketOf(r))}</span> ${sidePill(d.side)} ${d.lev?`<span class="tag">${num(d.lev,0)}x</span>`:''}</strong><span class="actions">${slWarning(d)}${outcomeTag(o)}</span></div>
 <div class="pos-grid"><div><small>${t('p.entry')}</small><b>${money(d.entry,6)}</b></div>${r.status==='open'&&d.mark?`<div><small>${t('p.mark')}</small><b>${money(d.mark,6)}</b></div>`:`<div><small>${t('p.exit')}</small><b>${money(d.exit,6)}</b></div>`}<div><small>${t('p.margin')}</small><b>${M(d.margin)}$</b></div><div><small>Qty</small><b>${money(d.qty,6)}</b></div><div><small>${t('p.sl')}</small><b class="${d.slValid?'':'warn'}">${money(d.sl,6)}</b></div><div><small>${t('p.tp')}</small><b>${money(d.tp,6)}</b></div><div><small>${t('p.rr')}</small><b>${d.plannedRR!==null&&d.plannedRR!==undefined&&Number.isFinite(d.plannedRR)?num(d.plannedRR,2):'—'}</b></div><div><small>${t('p.risk')}</small><b>${risk}</b></div>${r.status==='open'?`<div><small>${t('p.unreal')}</small><b class="${cls(d.unrealized)}">${SG(d.unrealized)}${d.unrealR!==null?` (${rfmt(d.unrealR)})`:''}</b></div><div><small>${t('p.tosl')}</small><b>${d.toSl!==undefined?num(d.toSl,2)+'%':'—'} / ${money(p.liquidation_price,4)}</b></div>`:`<div><small>Net PnL</small><b class="${cls(d.net)}">${SG(d.net)}</b></div><div><small>${t('p.achr')}</small><b class="${cls(d.r)}">${rfmt(d.r)}</b></div>`}</div>
 ${p.entry_mental_state || (d.closed && p.exit_mental_state) ? `<div class="position-mindset chips">
   ${p.entry_mental_state ? `<span class="tag">${t('tm.mental.in')} · <bdi>${esc(p.entry_mental_state)}</bdi></span>` : ''}
   ${d.closed && p.exit_mental_state ? `<span class="tag">${t('tm.mental.out')} · <bdi>${esc(p.exit_mental_state)}</bdi></span>` : ''}</div>` : ''}
 <div class="tiny">${t('p.in')} ${esc(formatTradeMoment(entryDateOfTrade(r),p.entry_datetime))}${r.status==='closed'?` · ${t('p.out')} ${esc(formatTradeMoment(exitDateOfTrade(r),p.exit_datetime))}`:''}</div>
 ${withMemo?`<div class="field memo-box" style="margin-top:10px"><label>${t('p.memo')}</label><textarea data-memo-for="${r.id}">${esc(p.memo||'')}</textarea></div>`:''}
 <div class="actions" style="margin-top:10px">${withMemo?`<button class="btn primary small" type="button" data-action="save-position-memo" data-id="${r.id}">${t('p.savememo')}</button>`:''}<button class="btn small" type="button" data-action="edit-trade" data-id="${r.id}">${t('p.details')}</button></div></article>`}

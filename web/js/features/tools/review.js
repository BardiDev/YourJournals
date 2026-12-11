// <generated-imports>
import { $, empty } from '../../core/dom.js';
import { SG, cls, rfmt } from '../../core/format.js';
import { nf, t } from '../../core/i18n.js';
import { esc } from '../../core/util.js';
import { completedTrades, deriveOf, entryDateOfTrade, exitDateOfTrade } from '../../domain/trades.js';
// </generated-imports>
export function renderMonthlyReview(market='combined'){
 const groups={};completedTrades(market).forEach(r=>{const dt=exitDateOfTrade(r)||entryDateOfTrade(r);if(!dt)return;const m=dt.slice(0,7),d=deriveOf(r,true);(groups[m]??={pnl:0,rs:[],wins:0,losses:0,count:0});const g=groups[m];g.pnl+=d.net;g.count++;if(d.net>0)g.wins++;if(d.net<0)g.losses++;if(d.r!==null)g.rs.push(d.r)});
 const entries=Object.entries(groups).sort((a,b)=>b[0].localeCompare(a[0])).slice(0,10);if(!entries.length)return empty(t('rv.none'),t('rv.none2'));
 const max=Math.max(1e-9,...entries.map(x=>Math.abs(x[1].pnl)));
 return `<div class="month-bars">${entries.map(([m,g])=>`<div class="bar-line"><span class="value-ltr tiny">${esc(m)}</span><div class="bar-track" aria-hidden="true"><div class="bar-fill ${g.pnl<0?'neg':''}" style="width:${Math.abs(g.pnl)/max*100}%"></div></div><b class="value-ltr ${cls(g.pnl)}">${SG(g.pnl)}</b><div class="tiny bar-note">${t('rv.line',{n:nf(g.count),wr:nf(Math.round(g.wins/((g.wins+g.losses)||1)*100)),r:g.rs.length?rfmt(g.rs.reduce((a,b)=>a+b,0)/g.rs.length):'—'})}</div></div>`).join('')}</div>`}
export function renderYearlyReview(market='combined'){
 const groups={};completedTrades(market).forEach(r=>{const y=(exitDateOfTrade(r)||entryDateOfTrade(r)).slice(0,4);if(!y)return;const d=deriveOf(r,true);(groups[y]??={pnl:0,rs:[],wins:0,losses:0,count:0});const g=groups[y];g.pnl+=d.net;g.count++;if(d.net>0)g.wins++;if(d.net<0)g.losses++;if(d.r!==null)g.rs.push(d.r)});
 const entries=Object.entries(groups).sort((a,b)=>b[0].localeCompare(a[0]));
 return entries.length?entries.map(([y,g])=>`<div class="stat-row"><span>${y} · ${t('rv.yline',{n:nf(g.count),wr:nf(Math.round(g.wins/((g.wins+g.losses)||1)*100))})}</span><b class="value-ltr ${cls(g.pnl)}">${SG(g.pnl)} · ${g.rs.length?rfmt(g.rs.reduce((a,b)=>a+b,0)/g.rs.length):'—'}</b></div>`).join(''):empty(t('rv.none'))}

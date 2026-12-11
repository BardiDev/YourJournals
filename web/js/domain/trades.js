/* Trade maths: derived metrics (R, risk, PnL), balance ledger, statistics, open exposure. */
// <generated-imports>
import { $ } from '../core/dom.js';
import { toDateTimeLocal } from '../core/format.js';
import { t } from '../core/i18n.js';
import { state } from '../core/state.js';
import { N, localDate } from '../core/util.js';
import { sum } from '../features/trades/histories.js';
import { list } from '../features/trades/newPosition.js';
// </generated-imports>
export function payloadOf(t){return t.payload||{}}
export function entryDateTimeOfTrade(r){return toDateTimeLocal(payloadOf(r).entry_datetime||r.entry_datetime)}
export function exitDateTimeOfTrade(r){return toDateTimeLocal(payloadOf(r).exit_datetime||r.exit_datetime)}
export function entryDateOfTrade(r){return entryDateTimeOfTrade(r).slice(0,10)||r.entry_date||''}
export function exitDateOfTrade(r){return exitDateTimeOfTrade(r).slice(0,10)||r.exit_date||''}
export function tradeTouchesDate(r,d){return entryDateOfTrade(r)===d||exitDateOfTrade(r)===d}
export function tradeChronology(r){return entryDateTimeOfTrade(r)||`${entryDateOfTrade(r)}T00:00`}
export function isTransfer(r){return ['Margin In/Out','Transfer','Deposit','Withdrawal'].includes(r.entry_type||payloadOf(r).entry_type)}
export function marketOf(record) {
 const p = payloadOf(record);
 if (record.source === 'bitunix') return 'futures';
 if (p.market_type === 'spot' || p.market_type === 'futures') return p.market_type;
 return String(p.exchange || '').trim().toLowerCase() === 'spot' ? 'spot' : 'futures';
}
export function inMarket(record,market){return market==='combined'||marketOf(record)===market}
export function eligibleTrades(market='combined'){return state.trades.filter(r=>!isTransfer(r)&&inMarket(r,market))}
export function tradeLabel(r){const p=payloadOf(r);return p.symbol||r.symbol||t('tr.nosymbol')}
export function activeTradeChecklist(){return (state.tradeChecklistItems||[]).filter(x=>x.active!==0)}
const ledgers=new Map(), _dc=new Map();
export function ledger(market='combined'){
 if(ledgers.has(market))return ledgers.get(market);const ev=[];
 for(const r of state.trades){if(!inMarket(r,market))continue;const p=payloadOf(r);
  if(isTransfer(r)){const a=N(p.transfer_amount);if(a!==null)ev.push({time:entryDateTimeOfTrade(r)||entryDateOfTrade(r)+'T00:00',delta:a,kind:'transfer',trade:r})}
  else if(r.status==='closed'){const d=deriveOf(r,true);if(d.net!==null)ev.push({time:exitDateTimeOfTrade(r)||(exitDateOfTrade(r)||entryDateOfTrade(r))+'T23:59',delta:d.net,kind:'trade',trade:r})}}
 ev.sort((a,b)=>a.time.localeCompare(b.time));
 let run=0;for(const e of ev){run+=e.delta;e.cum=run}   // prefix sums: balanceAt() is O(log n) instead of O(n)
 ledgers.set(market,ev);return ev}
export function firstAtOrAfter(ev,time){let lo=0,hi=ev.length;while(lo<hi){const mid=(lo+hi)>>1;if(ev[mid].time<time)lo=mid+1;else hi=mid}return lo}
/** Account balance just before `time` (entry of a trade). Uses the starting balance if set, otherwise walks back from the exchange wallet. */
export function balanceAt(time,market='futures'){
 if(!time)return null;const ev=ledger(market),i=firstAtOrAfter(ev,time),before=i?ev[i-1].cum:0,total=ev.length?ev[ev.length-1].cum:0;
 const start=N(state.settings[market==='spot'?'spot_starting_balance':'starting_balance']);
 if(start!==null)return start+before;
 const a=state.account;if(market!=='futures'||!a||!Number.isFinite(a.wallet))return null;
 return a.wallet-(total-before)}
export function currentBalance(market='futures'){
 if(market==='combined'){const f=currentBalance('futures'),s=currentBalance('spot');return f===null||s===null?null:f+s}
 const a=state.account;if(market==='futures'&&a&&Number.isFinite(a.wallet))return a.wallet;
 const start=N(state.settings[market==='spot'?'spot_starting_balance':'starting_balance']);
 return start===null?null:start+ledger(market).reduce((s,e)=>s+e.delta,0)}
export function deriveOf(r,skipBalance=false){const key=r.id+'|'+(r.updated_at||'')+'|'+(skipBalance?1:0)+'|'+(state.account?.fetched_at||'');if(_dc.has(key))return _dc.get(key);const d=derive(r,skipBalance);_dc.set(key,d);return d}
export function derive(r,skipBalance=false){
 const p=payloadOf(r),d={};
 const side=String(p.side||r.side||'').toUpperCase(),dir=side==='SHORT'?-1:side==='LONG'?1:0;
 const spot=marketOf(r)==='spot';
 const entry=N(p.entry_price),sl=N(p.stop_loss_price),tp=N(p.take_profit_price),qty=N(p.quantity),lev=spot?1:N(p.leverage);
 let margin=N(p.position_margin);const ov=N(p.order_value),orderValue=ov!==null?ov:(entry!==null&&qty!==null?entry*qty:null);
 if(spot&&orderValue!==null)margin=orderValue;
 if((margin===null||margin<=0)&&orderValue!==null&&lev)margin=orderValue/lev;
 const exit=N(p.actual_exit_price),closed=r.status==='closed',closedPct=N(p.margin_closed_pct)??100;
 Object.assign(d,{side,dir,entry,sl,tp,qty,lev,margin,orderValue,exit,closed});
 d.slMissing=sl===null;
 d.slValid=entry!==null&&sl!==null&&dir!==0&&((dir>0&&sl<entry)||(dir<0&&sl>entry));
 d.slWrongSide=sl!==null&&entry!==null&&dir!==0&&!d.slValid;
 d.tpValid=entry!==null&&tp!==null&&dir!==0&&((dir>0&&tp>entry)||(dir<0&&tp<entry));
 const rpu=d.slValid?Math.abs(entry-sl):null;
 d.riskUsd=rpu!==null&&qty!==null?rpu*qty:null;
 d.slPct=rpu!==null?rpu/entry*100:null;
 d.plannedRR=d.slValid&&d.tpValid?Math.abs(tp-entry)/rpu:N(p.planned_return_r);
 let gross=N(p.gross_pnl),fees=N(p.position_fees),net=N(p.net_pnl);if(net===null&&closed)net=N(r.net_pnl);
 if(r.source!=='bitunix'&&closed&&exit!==null&&entry!==null&&qty!==null&&dir!==0){const g=(exit-entry)*dir*qty*closedPct/100;if(gross===null)gross=g;if(fees===null){const fi=N(p.entry_fee_rate),fo=N(p.exit_fee_rate);if(fi!==null||fo!==null)fees=((exit*qty*(fo||0)/100)+(entry*qty*(fi||0)/100))*closedPct/100}if(net===null)net=gross-(fees||0)}
 d.gross=gross;d.fees=fees;d.net=closed?net:null;
 d.unrealized=!closed?N(p.unrealized_pnl):null;
 d.rNet=closed&&d.net!==null&&d.riskUsd?d.net/d.riskUsd:null;
 d.rPrice=closed&&exit!==null&&rpu?((exit-entry)*dir/rpu)*closedPct/100:null;
 d.r=d.rNet??N(p.actual_return_r)??(closed?N(r.achieved_r):null);
 d.rSource=d.rNet!==null?'calc':d.r!==null?'manual':null;
 d.unrealR=!closed&&d.unrealized!==null&&d.riskUsd?d.unrealized/d.riskUsd:null;
 if(!closed&&d.unrealized!==null&&qty&&dir&&entry!==null){d.mark=entry+d.unrealized/(qty*dir);if(d.slValid)d.toSl=Math.abs(d.mark-sl)/d.mark*100;if(d.tpValid)d.toTp=Math.abs(tp-d.mark)/d.mark*100}
 if(!skipBalance){const bal=balanceAt(entryDateTimeOfTrade(r),marketOf(r));d.balanceBefore=bal;
  d.posToAcc=bal&&margin!==null?margin/bal*100:null;d.acctRisk=bal&&d.riskUsd!==null?d.riskUsd/bal*100:null;d.acctChange=bal&&d.net!==null?d.net/bal*100:null}
 d.tradeGain=margin&&d.net!==null?d.net/margin*100:null;
 const a=Date.parse(entryDateTimeOfTrade(r)),b=Date.parse(exitDateTimeOfTrade(r));d.durationMin=Number.isFinite(a)&&Number.isFinite(b)?(b-a)/60000:null;
 d.exitType=p.exit_type||(closed&&exit!==null&&entry!==null?(d.slValid&&Math.abs(exit-sl)/entry<=.0015?'SL':d.tpValid&&Math.abs(exit-tp)/entry<=.0015?'TP':'Manual'):'');
 d.outcome=closed&&d.net!==null?(d.net>0?'win':d.net<0?'loss':'be'):(closed?null:'open');
 return d}
export function completedTrades(market='combined'){return eligibleTrades(market).filter(r=>r.status==='closed'&&deriveOf(r,true).net!==null)}
function closeMoment(r) { return exitDateTimeOfTrade(r) || exitDateOfTrade(r) || tradeChronology(r); }
export function tradeStats(list,market='combined'){
 const closed=(list||completedTrades(market)).slice().sort((a,b)=>closeMoment(a).localeCompare(closeMoment(b)));
 const ds=closed.map(r=>deriveOf(r));const wins=ds.filter(d=>d.outcome==='win'),losses=ds.filter(d=>d.outcome==='loss'),be=ds.filter(d=>d.outcome==='be');
 const sum=a=>a.reduce((s,x)=>s+x,0),pnl=sum(ds.map(d=>d.net));const gw=sum(wins.map(d=>d.net)),gl=Math.abs(sum(losses.map(d=>d.net)));
 const rs=ds.map(d=>d.r).filter(v=>v!==null),avg=a=>a.length?sum(a)/a.length:null;
 let cum=0,peak=0,dd=0;const curve=ds.map(d=>{cum+=d.net;peak=Math.max(peak,cum);dd=Math.max(dd,peak-cum);return cum});
 let streak=0,streakType='';for(let i=ds.length-1;i>=0;i--){const o=ds[i].outcome;if(o==='be')continue;if(!streakType)streakType=o;if(o===streakType)streak++;else break}
 const all=eligibleTrades(market);
 return {total:all.length,closed:closed.length,open:all.filter(r=>r.status==='open').length,wins:wins.length,losses:losses.length,be:be.length,pnl,
  winRate:(wins.length+losses.length)?wins.length/(wins.length+losses.length)*100:null,avgR:avg(rs),rCount:rs.length,
  profitFactor:gl>0?gw/gl:(gw>0?Infinity:null),avgWin:wins.length?gw/wins.length:null,avgLoss:losses.length?-gl/losses.length:null,
  best:ds.length?Math.max(...ds.map(d=>d.net)):null,worst:ds.length?Math.min(...ds.map(d=>d.net)):null,maxDD:dd,streak,streakType,
  avgPlannedRR:avg(ds.map(d=>d.plannedRR).filter(v=>v!==null&&Number.isFinite(v))),avgAcctRisk:avg(ds.map(d=>d.acctRisk).filter(v=>v!==null)),
  missingSL:ds.filter(d=>!d.slValid).length,curve,closedList:closed}}
export function openTrades(market='combined'){return eligibleTrades(market).filter(r=>r.status==='open').sort((a,b)=>tradeChronology(b).localeCompare(tradeChronology(a)))}
export function openExposure(market='combined'){const list=openTrades(market).map(r=>({t:r,d:deriveOf(r)}));
 return {list,margin:list.some(x=>x.d.margin===null)?null:list.reduce((s,x)=>s+x.d.margin,0),notional:list.reduce((s,x)=>s+(x.d.orderValue||0),0),risk:list.reduce((s,x)=>s+(x.d.riskUsd||0),0),unrealized:list.reduce((s,x)=>s+(x.d.unrealized||0),0),noSl:list.filter(x=>!x.d.slValid).length}}
export function todayPnl(market='combined'){const day=localDate();return completedTrades(market).filter(r=>(exitDateOfTrade(r)||entryDateOfTrade(r))===day).reduce((s,r)=>s+(deriveOf(r,true).net||0),0)}

export function resetTradeCaches(){ _dc.clear(); ledgers.clear(); }

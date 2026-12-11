/* Money / percent / R / date formatting (HTML-safe). `M`, `SG` wrap amounts so the eye button can hide them. */
// <generated-imports>
import { $ } from './dom.js';
import { dateLocale, nf, t } from './i18n.js';
import { N } from './util.js';
// </generated-imports>
export function num(v,d=2){const n=N(v);if(n===null)return '—';return n.toLocaleString('en-US',{maximumFractionDigits:d,minimumFractionDigits:0})}
export function money(v,d=2){const n=N(v);if(n===null)return '—';const a=Math.abs(n);return n.toLocaleString('en-US',{maximumFractionDigits:a>=100?2:a>=1?d:4,minimumFractionDigits:0})}
export function signed(v,d=2){const n=N(v);if(n===null)return '—';return (n>0?'+':'')+money(n,d)}
export const mny=(x,c='')=>`<span class="mny ${c}">${x}</span>`;
export const M=(v,d)=>mny(money(v,d));
export const SG=(v,d)=>mny(signed(v,d));
export function pct(v,d=2){const n=N(v);return n===null?'—':num(n,d)+'%'}
export function rfmt(v){const n=N(v);return n===null?'—':(n>0?'+':'')+num(n,2)+'R'}
export function cls(v){const n=N(v);return n===null||n===0?'':n>0?'positive':'negative'}
export function fmtDate(s){if(!s)return '—';try{return new Date(s+'T12:00:00').toLocaleDateString(dateLocale(),{day:'numeric',month:'short',year:'numeric'})}catch{return s}}
export function fmtDateShort(s){if(!s)return '—';try{return new Date(s+'T12:00:00').toLocaleDateString(dateLocale(),{day:'numeric',month:'short'})}catch{return s}}
export function fmtDateLong(s){try{return new Date(s+'T12:00:00').toLocaleDateString(dateLocale(),{weekday:'long',day:'numeric',month:'long',year:'numeric'})}catch{return s}}
export function toDateTimeLocal(v){if(!v)return '';const s=String(v).trim().replace(' ','T');const m=s.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})/);return m?m[1]:''}
export function formatTimeOfTrade(v){const m=String(v||'').replace(' ','T').match(/T(\d{2}):(\d{2})/);return m?`${m[1]}:${m[2]}`:''}
export function formatTradeMoment(d,tm){const ds=d?fmtDate(d):'—';const x=formatTimeOfTrade(tm);return x?`${ds} · ${x}`:ds}
export function fmtDuration(min){if(min===null||min===undefined||!Number.isFinite(min)||min<0)return '—';if(min<60)return t('dur.m',{n:nf(Math.round(min))});const h=Math.floor(min/60),m=Math.round(min%60);if(h<24)return t('dur.h',{n:nf(h)})+(m?' '+t('dur.m',{n:nf(m)}):'');const d=Math.floor(h/24),hh=h%24;return t('dur.d',{n:nf(d)})+(hh?' '+t('dur.h',{n:nf(hh)}):'')}

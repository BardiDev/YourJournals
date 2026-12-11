/* HTTP client (adds the anti-CSRF header) and the data loader. */
// <generated-imports>
import { money } from './format.js';
import { applyLang, loadOverrides, t } from './i18n.js';
import { updateChrome } from './render.js';
import { state } from './state.js';
import { resetTradeCaches } from '../domain/trades.js';
// </generated-imports>
export async function saveSettings(obj){await api('/api/settings','POST',obj);Object.assign(state.settings,obj)}
export async function api(path,method='GET',body){const r=await fetch(path,{method,headers:{'X-Daybook':'1','X-Daybook-Session':sessionStorage.getItem('daybook.session')||'',...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});let data={};try{data=await r.json()}catch{}if(r.status===401){sessionStorage.removeItem('daybook.session');window.dispatchEvent(new Event('daybook-lock'));}if(!r.ok)throw new Error(data.error||t('err.generic'));return data}
export async function load(){const d=await api('/api/data');Object.assign(state,d);resetTradeCaches();loadOverrides();applyLang();document.body.classList.toggle('hide-money',state.settings.hide_balances==='1');updateChrome()}

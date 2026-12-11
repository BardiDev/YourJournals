/* DOM helpers: toast, modal, page/card heads, metric card, icons. */
// <generated-imports>
import { plainT, t } from './i18n.js';
import { esc } from './util.js';
// </generated-imports>
export const $=s=>document.querySelector(s);
export function toast(msg){const el=$('#toast');el.textContent=msg;el.classList.add('show');clearTimeout(toast._t);toast._t=setTimeout(()=>el.classList.remove('show'),3400)}
export const ICON={eye:'<svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',eyeOff:'<svg viewBox="0 0 24 24"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.6 8.5 2 12 2 12s3.6 7 10 7c1.6 0 3-.4 4.3-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',pen:'<svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',chart:'<svg viewBox="0 0 24 24"><path d="M3 3v18h18"/><path d="M7 15l4-5 3 3 5-7"/></svg>'};
export function pageHead(code,title,sub,actions=''){return `<div class="page-head"><div>${code?`<div class="eyebrow">${code}</div>`:''}<h2>${title}</h2>${sub?`<p>${sub}</p>`:''}</div>${actions?`<div class="actions">${actions}</div>`:''}</div>`}
export function cardHead(title,sub=''){return `<div class="card-head"><h3>${title}</h3>${sub?`<span>${sub}</span>`:''}</div>`}
export function empty(title,sub=''){return `<div class="empty"><b>${title}</b>${sub}</div>`}
export function metric(title,value,foot,icon='◈',c=''){return `<div class="card metric-card"><div class="metric-top"><span>${title}</span><span class="metric-icon">${icon}</span></div><div class="metric-value ${c}">${value}</div><div class="metric-foot">${foot}</div></div>`}
let returnFocus;
function pageInert(value) {
  document.querySelectorAll('.app, #mobileNav, #alarmBanner').forEach(el => {el.inert = value;});
  document.documentElement.classList.toggle('has-modal',value);
}
export function openModal(title, html, narrow = false) {
  const root = $('#modalRoot');
  if (!root.firstElementChild) returnFocus = document.activeElement;
  root.innerHTML = `<div class="modal-backdrop" data-action="backdrop"><div role="dialog" aria-modal="true" aria-labelledby="modal-heading" class="modal ${narrow ? 'narrow' : ''}" tabindex="-1">
    <div class="modal-head"><h3 id="modal-heading">${title}</h3><button class="close" type="button" data-action="close-modal" aria-label="${esc(plainT('c.close'))}">×</button></div>${html}</div></div>`;
  pageInert(true);
  const modal = root.querySelector('.modal');
  modal.focus({preventScroll:true});
}
export function closeModal() {
  const root = $('#modalRoot');
  if (!root?.firstElementChild) return;
  root.replaceChildren();
  pageInert(false);
  if (returnFocus?.isConnected) returnFocus.focus({preventScroll:true});
  returnFocus = null;
}
export function trapModalFocus(event) {
  const modal = $('#modalRoot .modal');
  if (event.key !== 'Tab' || !modal) return false;
  const nodes = [...modal.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], summary, [tabindex="0"]')]
    .filter(node => node.getClientRects().length && node.tabIndex !== -1);
  const first = nodes[0], last = nodes.at(-1), active = document.activeElement;
  if (!first || (event.shiftKey ? active === first || active === modal : active === last)) {
    event.preventDefault();
    (event.shiftKey ? last || modal : first || modal).focus();
    return true;
  }
  return false;
}

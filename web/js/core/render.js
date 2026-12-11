/* Page registry, navigation and common workspace chrome. */
import { load } from './api.js';
import { $, ICON } from './dom.js';
import { plainT, dateLocale, lang } from './i18n.js';
import { PAGE_IDS, S, jsonSetting, state, ui } from './state.js';
import { esc } from './util.js';
import { paintWorkspaceBrand } from '../features/shell/branding.js';
import { applyAppearance } from '../features/shell/appearance.js';

export const PAGE_ICONS = {
  home:'⌂', journal:'✎', notes:'▱', goals:'◎', trades:'▤', analytics:'∿',
  calendar:'▦', time:'◷', rules:'§', tools:'⌘', variables:'◫', settings:'⚙',
};
const mobileDefaults = ['home', 'journal', 'trades', 'goals'];
const navMarkup = new WeakMap();
export const pages = {};
export const afterRender = {};

export function setPage(page) {
  ui.page = PAGE_IDS.includes(page) ? page : 'home';
  render();
  window.scrollTo({top:0, behavior:'instant'});
  $('#topTitle')?.focus({preventScroll:true});
}
export function startupPage() {
  const visible = navConfig().filter(page => !page.hidden);
  const preferred = S('startup_page', 'home');
  return visible.some(page => page.id === preferred) ? preferred : visible[0]?.id || 'home';
}
/** Features register a renderer and optional DOM setup for their page. */
export function registerPage(id, renderFn, after) {
  pages[id] = renderFn;
  if (after) afterRender[id] = after;
}
export function render() {
  updateChrome();
  $('#view').innerHTML = (pages[ui.page] || pages.home)();
  afterRender[ui.page]?.();
}

function mountNav(element, content) {
  if (navMarkup.get(element) !== content) {
    element.innerHTML = content;
    navMarkup.set(element, content);
  }
}
function pageButton(id, mobile = false) {
  const active = ui.page === id;
  return `<button type="button" data-page="${id}" ${active ? 'class="active" aria-current="page"' : ''}>
    <span ${mobile ? '' : 'class="ico"'} aria-hidden="true">${PAGE_ICONS[id]}</span>
    <span class="nav-text">${esc(plainT('nav.' + id))}</span></button>`;
}
export function renderNav() {
  const visible = navConfig().filter(page=>!page.hidden).map(page=>page.id);
  mountNav($('#sideNav'), visible.map(id => pageButton(id)).join(''));
  const mobile = S('mobile_order') === 'sidebar' ? [] : mobileDefaults.filter(id => visible.includes(id));
  for (const id of visible) {
    if (mobile.length >= 4) break;
    if (id !== 'settings' && !mobile.includes(id)) mobile.push(id);
  }
  mountNav($('#mobileNav'), mobile.map(id => pageButton(id,true)).join('') +
    `<button type="button" data-action="more-menu"><span aria-hidden="true">☰</span><span class="nav-text">${esc(plainT('nav.more'))}</span></button>`);
  $('#mobileNav').style.setProperty('--mobile-links', mobile.length + 1);
}
export function updateChrome() {
  applyAppearance();
  paintWorkspaceBrand();
  $('#topTitle').textContent = plainT('nav.' + ui.page);
  $('#sideName').textContent = plainT('side.space',{name:S('display_name','Bardi')});
  $('#avatar').textContent = [...S('display_name','B')][0]?.toUpperCase() || 'B';
  $('#avatar').title = plainT('desk.security');
  $('#avatar').setAttribute('aria-label', $('#avatar').title);
  $('#topDate').textContent = new Date().toLocaleDateString(dateLocale(),{weekday:'short',day:'numeric',month:'short'});
  const hiddenMoney = state.settings.hide_balances === '1', privacy = $('#eyeBtn');
  privacy.innerHTML = hiddenMoney ? ICON.eyeOff : ICON.eye;
  privacy.classList.toggle('on', hiddenMoney);
  privacy.title = plainT(hiddenMoney ? 'eye.show' : 'eye.hide');
  privacy.setAttribute('aria-label', privacy.title);
  privacy.setAttribute('aria-pressed', String(hiddenMoney));
  const languageButton = $('#langBtn');
  languageButton.textContent = lang() === 'fa' ? 'EN' : 'FA';
  languageButton.title = plainT('lang.switch');
  languageButton.setAttribute('aria-label', lang() === 'fa' ? 'Switch to English' : 'تغییر زبان به فارسی');
  $('#sideFootNote').textContent = plainT('side.note');
  $('#sideLocal').textContent = plainT('side.local');
  $('#brandSub').textContent = plainT('desk.workspace');
  $('#sideNav').setAttribute('aria-label', plainT('desk.workspace'));
  $('#mobileNav').setAttribute('aria-label', plainT('desk.workspace'));
  $('#findLabel').textContent = plainT('desk.find');
  $('#findBtn').setAttribute('aria-label', plainT('desk.find'));
  renderNav();
  updateSyncPill();
}
export function navConfig() {
  const saved = jsonSetting('nav_config', []);
  const config = new Map();
  if (Array.isArray(saved)) {
    for (const page of saved) {
      if (PAGE_IDS.includes(page?.id) && !config.has(page.id)) config.set(page.id, !!page.hidden);
    }
  }
  for (const id of PAGE_IDS) if (!config.has(id)) config.set(id, false);
  return [...config].map(([id,hidden]) => ({id, hidden: hidden && id !== 'settings'}));
}
export function updateSyncPill() {
  const pill = $('#syncPill'), text = $('#syncText');
  if (!pill) return;
  const ready = state.settings.bitunix_ready === '1', status = state.syncStatus || {};
  const busy = ui.syncing || status.running;
  pill.className = 'sync-pill ' + (busy ? 'busy' : status.ok === false ? 'err' : ready && (status.ok || state.account) ? 'live' : '');
  const timestamp = status.last_at ? status.last_at * 1000 : Date.parse(state.account?.fetched_at || '');
  const clock = time => new Date(time).toLocaleTimeString(dateLocale(),{hour:'2-digit',minute:'2-digit'});
  text.textContent = busy ? plainT('sync.busy') : !ready ? plainT('sync.connect') : status.ok === false ? plainT('sync.failed') : timestamp ? 'Bitunix · ' + clock(timestamp) : 'Bitunix';
  pill.setAttribute('aria-label', text.textContent);
  pill.title = ready && status.next_at ? plainT('sync.next') + ' · ' + clock(status.next_at * 1000) : text.textContent;
}
export async function reloadRender() { await load(); render(); }


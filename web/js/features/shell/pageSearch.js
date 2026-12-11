import { onClick, onInput, onKey } from '../../core/actions.js';
import { openModal } from '../../core/dom.js';
import { plainT, t } from '../../core/i18n.js';
import { PAGE_ICONS, navConfig } from '../../core/render.js';
import { esc } from '../../core/util.js';

function filterPages() {
  const input = document.querySelector('#pageSearch');
  const results = document.querySelector('#pageSearchResults');
  if (!input || !results) return;
  const query = input.value.trim().normalize('NFKC').toLowerCase();
  const matches = navConfig().filter(({id,hidden}) => !hidden &&
    `${plainT('nav.' + id)} ${id}`.normalize('NFKC').toLowerCase().includes(query));
  results.innerHTML = matches.map(({id}) => `<button type="button" data-page="${id}">
    <span class="ico" aria-hidden="true">${PAGE_ICONS[id]}</span><span>${esc(plainT('nav.' + id))}</span></button>`).join('')
    || `<div class="find-empty" role="status">${t('desk.findEmpty')}</div>`;
}

function openPageSearch() {
  const existing = document.querySelector('#pageSearch');
  if (existing) { existing.focus(); return; }
  if (document.querySelector('#modalRoot .modal')) return;
  openModal(t('desk.find'), `<label class="field"><span class="visually-hidden">${t('desk.findHint')}</span>
    <input id="pageSearch" type="search" placeholder="${esc(plainT('desk.findHint'))}" autocomplete="off"></label>
    <div id="pageSearchResults" class="nav find-pages"></div>`,true);
  filterPages();
  document.querySelector('#pageSearch').focus();
}

onClick({'find-pages': openPageSearch});
onInput(event => { if (event.target.id === 'pageSearch') filterPages(); });
onKey(event => {
  if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    openPageSearch();
  }
  const input = document.querySelector('#pageSearch');
  if (!input) return;
  const buttons = [...document.querySelectorAll('#pageSearchResults > button')];
  const index = buttons.indexOf(event.target);
  if (event.target === input && event.key === 'Enter' && buttons.length) {
    event.preventDefault();
    buttons[0].click();
  } else if (['ArrowDown','ArrowUp'].includes(event.key) && (event.target === input || index !== -1)) {
    if (!buttons.length) return;
    event.preventDefault();
    if (event.key === 'ArrowDown') (buttons[index + 1] || input).focus();
    else (index === -1 ? buttons.at(-1) : buttons[index - 1] || input).focus();
  }
});

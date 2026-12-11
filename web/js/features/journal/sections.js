// <generated-imports>
import { $, openModal } from '../../core/dom.js';
import { plainT, t } from '../../core/i18n.js';
import { esc } from '../../core/util.js';
import { journalSections } from '../../domain/journal.js';
import { f } from '../trades/newPosition.js';
// </generated-imports>
export function secModal(){const secs=journalSections();
 openModal(t('j.sec.title'),`<form id="secForm"><div class="warning good" style="margin-bottom:12px">${t('j.sec.hint')}</div><div id="secRows">${secs.map(secRowHtml).join('')}</div><div class="modal-actions"><button class="btn" type="button" data-action="sec-add">＋ ${t('j.sec.add')}</button><button class="btn primary" type="submit">${t('c.save')}</button><button class="btn ghost" type="button" data-action="sec-reset">${t('c.reset')}</button></div></form>`)}
export function secRowHtml(s){return `<div class="sec-row" data-sec="${esc(s.id)}" data-custom="${s.custom?1:0}"><div><div class="form-grid"><input data-f="title" value="${esc(s.title)}" placeholder="${esc(plainT('j.sec.name'))}"><input data-f="prompt" value="${esc(s.prompt)}" placeholder="${esc(plainT('j.sec.prompt'))}"></div><label class="tiny" style="display:flex;gap:6px;margin-top:7px;align-items:center"><input type="checkbox" data-f="hidden" ${s.hidden?'checked':''}> ${t('j.sec.hide')}${s.id==='tomorrow_focus'?` · <b class="copper">${t('j.sec.tasksnote')}</b>`:''}</label></div><div class="chips"><button type="button" class="btn small ghost icon" data-action="sec-up">↑</button><button type="button" class="btn small ghost icon" data-action="sec-down">↓</button>${s.custom?`<button type="button" class="btn small ghost icon" data-action="sec-del">×</button>`:''}</div></div>`}
export function collectSecs(){return [...document.querySelectorAll('#secRows .sec-row')].map(r=>{const id=r.dataset.sec,custom=r.dataset.custom==='1',title=r.querySelector('[data-f=title]').value.trim(),prompt=r.querySelector('[data-f=prompt]').value.trim(),hidden=r.querySelector('[data-f=hidden]').checked;
 const o={id,hidden};if(custom){o.custom=true;o.title=title||id;o.prompt=prompt}else{if(title&&title!==plainT('jsec.'+id+'.title'))o.title=title;if(prompt&&prompt!==plainT('jsec.'+id+'.prompt'))o.prompt=prompt}return o})}

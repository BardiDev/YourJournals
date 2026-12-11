/* Edit a single catalog entry without rendering hundreds of inputs on the settings page. */
import { onClick,onInput,onSubmit } from '../../core/actions.js';
import { closeModal,openModal,toast } from '../../core/dom.js';
import { lang,plainT,tDefault,t } from '../../core/i18n.js';
import { tr } from '../../core/access.js';
import { render } from '../../core/render.js';
import { esc } from '../../core/util.js';
import { I18N } from '../../locales/index.js';
import { setTextOverrides } from './page.js';

function search(){
 const term=document.querySelector('#catalogSearch').value.toLocaleLowerCase().trim();
 const keys=Object.keys(I18N[lang()]).filter(k=>[k,tDefault(k),plainT(k)].some(v=>String(v).toLocaleLowerCase().includes(term))).slice(0,30);
 document.querySelector('#catalogHits').innerHTML=keys.map(k=>`<button type="button" class="btn small" data-action="pick-text" data-key="${esc(k)}">${esc(k)} · ${esc(plainT(k))}</button>`).join('');
}
onClick({
 'all-texts':()=>{openModal(tr('Interface text','متن‌های رابط'),`<label class="field">${tr('Search by key or text','جست‌وجو بر اساس شناسه یا متن')}<input id="catalogSearch" type="search"></label><div class="catalog-list" id="catalogHits"></div><form id="catalogForm" hidden><label class="field"><b id="catalogKey"></b><small id="catalogOriginal"></small><textarea name="value"></textarea></label><div class="actions"><button class="btn primary">${t('c.save')}</button></div></form>`,true);search();document.querySelector('#catalogSearch').focus();},
 'pick-text':({b})=>{const key=b.dataset.key,f=document.querySelector('#catalogForm');f.hidden=false;f.dataset.key=key;f.elements.value.value=plainT(key);document.querySelector('#catalogOriginal').textContent=tDefault(key);document.querySelector('#catalogKey').textContent=key;f.elements.value.focus();}
});
onInput(e=>{if(e.target.id==='catalogSearch')search();});
onSubmit({catalogForm:async({f,d})=>{
 const k=f.dataset.key,v=d.value.trim();
 if(!Object.prototype.hasOwnProperty.call(I18N[lang()],k))return;
 const tokens=s=>[...String(s).matchAll(/\{(\w+)\}/g)].map(x=>x[1]).sort().join(',');
 if(v && tokens(v)!==tokens(tDefault(k)))throw Error(tr('Keep the original {placeholders}.','جای‌نگهدارهای {داخل آکولاد} را حفظ کن.'));
 await setTextOverrides({[k]:v===tDefault(k)?'':v});closeModal();render();toast(t('c.saved'));
}});

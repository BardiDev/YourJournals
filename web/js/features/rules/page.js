// <generated-imports>
import { empty, openModal, pageHead } from '../../core/dom.js';
import { fmtDate } from '../../core/format.js';
import { plainT, nf, t } from '../../core/i18n.js';
import { state, ui } from '../../core/state.js';
import { esc } from '../../core/util.js';
// </generated-imports>
function ruleActions(id) {
 return `<div class="rule-actions">
   <button class="btn small ghost icon" aria-label="${esc(plainT('plan.up'))}" data-action="move-rule" data-id="${id}" data-dir="-1">↑</button>
   <button class="btn small ghost icon" aria-label="${esc(plainT('plan.down'))}" data-action="move-rule" data-id="${id}" data-dir="1">↓</button>
   <button class="btn small ghost" data-action="edit-rule" data-id="${id}">${t('c.edit')}</button>
   <button class="btn small ghost" data-action="remove-rule" data-id="${id}">${t('c.delete')}</button>
 </div>`;
}

function ruleBand(band, index, clauses) {
 const updated = band.updated_at && band.updated_at !== band.created_at;
 return `<article class="rule-band">
   <header class="rule-top">
     <div>
       <div class="rule-no">${t('r.band')} ${nf(index + 1)}</div>
       <h3 class="rule-title"><bdi>${esc(band.title)}</bdi></h3>
       ${band.body ? `<div class="rule-body"><bdi>${esc(band.body)}</bdi></div>` : ''}
       <div class="rule-meta">${t('r.added')} ${esc(fmtDate((band.created_at || '').slice(0,10)))}
         ${updated ? ` · ${t('r.edited')} ${esc(fmtDate(band.updated_at.slice(0,10)))}` : ''}</div>
     </div>
     ${ruleActions(band.id)}
   </header>
   ${clauses.length ? `<div class="clauses">${clauses.map((clause, position) => `<div class="clause">
     <div><div class="clause-no">${t('r.clause')} ${nf(position + 1)}</div>
       <div class="rule-body"><bdi>${esc(clause.body || clause.title)}</bdi></div></div>
     ${ruleActions(clause.id)}
   </div>`).join('')}</div>` : ''}
   <footer class="rule-footer"><button class="btn small" data-action="add-clause" data-parent="${band.id}">＋ ${t('r.newclause')}</button></footer>
 </article>`;
}

export function renderRules() {
 const categories = ['life', 'trade', 'values'];
 const all = state.rules || [];
 const bands = all.filter(rule => rule.category === ui.rulesTab && rule.kind === 'band');
 return `${pageHead('',t('nav.rules'),t('r.sub'),`<button class="btn primary" data-action="add-rule" data-cat="${ui.rulesTab}">＋ ${t('r.newband')}</button>`)}
 <div class="tabs plan-tabs">${categories.map(category => {
   const active = ui.rulesTab === category;
   const count = all.filter(rule => rule.category === category && rule.kind === 'band').length;
   return `<button class="${active ? 'active' : ''}" aria-pressed="${active}" data-action="rules-tab" data-tab="${category}">${t('r.' + category)}<small>${nf(count)}</small></button>`;
 }).join('')}</div>
 <div class="rule-list">${bands.length ? bands.map((band,index) => ruleBand(band,index,all
   .filter(clause => clause.parent_id === band.id)
   .sort((a,b) => a.sort_order - b.sort_order || a.id - b.id))).join('') : empty(t('r.empty'),t('r.ex.' + ui.rulesTab))}</div>`;
}
export function ruleModal(o){
 const rec=o.id?state.rules.find(r=>r.id===Number(o.id)):null,kind=rec?rec.kind:(o.parent?'clause':'band'),cl=kind==='clause';
 openModal(rec ? (cl ? t('r.editclause') : t('r.editband')) : (cl ? t('r.newclause') : t('r.newband')), `<form id="ruleForm" class="plan-form">
   <input type="hidden" name="rid" value="${rec?.id || ''}">
   <input type="hidden" name="category" value="${esc(rec?.category || o.cat || ui.rulesTab)}">
   <input type="hidden" name="parent_id" value="${rec?.parent_id || o.parent || ''}">
   <input type="hidden" name="kind" value="${kind}">
   ${cl ? `<label class="field">${t('r.clausetext')}<textarea name="body" dir="auto" required>${esc(rec ? (rec.body || rec.title) : '')}</textarea></label>`
        : `<label class="field">${t('r.bandtitle')}<input name="title" dir="auto" required value="${esc(rec?.title || '')}" placeholder="${esc(plainT('r.bandph'))}"></label>
           <label class="field">${t('r.banddesc')}<textarea name="body" dir="auto">${esc(rec?.body || '')}</textarea></label>`}
   <div class="modal-actions"><button class="btn primary" type="submit">${t('c.save')}</button><button class="btn ghost" type="button" data-action="close-modal">${t('c.cancel')}</button></div>
 </form>`, true);
}

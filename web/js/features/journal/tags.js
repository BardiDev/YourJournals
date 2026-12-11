// <generated-imports>
import { $, empty } from '../../core/dom.js';
import { plainT, lang, t } from '../../core/i18n.js';
import { ui } from '../../core/state.js';
import { esc } from '../../core/util.js';
import { moodLib, parseMoodTags } from '../../domain/journal.js';
// </generated-imports>
export function renderMoodOptions(selected,query=''){const q=(query||'').trim().toLocaleLowerCase(lang());
 return moodLib().map((g,gi)=>{const tags=g.tags.filter(x=>!q||x.toLocaleLowerCase(lang()).includes(q));if(!tags.length&&q)return '';
  return `<div class="mood-group"><div class="mood-group-title">${esc(g.title)}${ui.tagEdit?` <button type="button" class="tag-x" data-action="del-mood-group" data-g="${gi}" title="${esc(plainT('j.tags.delgroup'))}">🗑</button>`:''}</div><div class="mood-options">${tags.map(x=>ui.tagEdit?`<span class="mood-option editing">${esc(x)}<button type="button" class="tag-x" data-action="del-mood-tag" data-g="${gi}" data-tag="${esc(x)}">×</button></span>`:`<button type="button" class="mood-option ${selected.includes(x)?'selected':''}" data-action="toggle-mood-tag" data-tag="${esc(x)}" aria-pressed="${selected.includes(x)}">${esc(x)}</button>`).join('')}</div></div>`}).join('')||empty(t('j.tags.none'))}
export function tagPanelHtml(selected){const lib=moodLib();
 return `<div id="tagPanel" class="tag-panel" ${ui.tagPanelOpen?'':'hidden'}><div class="split" style="margin-bottom:6px;gap:10px"><input id="moodTagSearch" class="inline-input" placeholder="${esc(plainT('j.tags.search'))}" style="max-width:260px"><button type="button" class="btn small ${ui.tagEdit?'primary':''}" data-action="toggle-tag-edit">${ui.tagEdit?t('j.tags.done'):'✎ '+t('j.tags.edit')}</button></div><div id="tagPanelBody">${renderMoodOptions(selected)}</div>${ui.tagEdit?`<div class="add-tag-row"><input id="newTagText" placeholder="${esc(plainT('j.tags.newph'))}"><select id="newTagGroup">${lib.map((g,i)=>`<option value="${i}">${esc(g.title)}</option>`).join('')}</select><input id="newGroupName" placeholder="${esc(plainT('j.tags.groupph'))}"><button type="button" class="btn small primary" data-action="add-mood-tag">＋ ${t('c.add')}</button></div>`:''}</div>`}
export function updateMoodPicker(){const hidden=$('#moodTagsInput');if(!hidden)return;const selected=parseMoodTags(hidden.value),body=$('#tagPanelBody');if(body)body.innerHTML=renderMoodOptions(selected,$('#moodTagSearch')?.value||'');
 const pv=$('#moodSelectedPreview');if(pv)pv.innerHTML=selected.length?selected.map(x=>`<button type="button" class="tag blue" data-action="toggle-mood-tag" data-tag="${esc(x)}">${esc(x)} ×</button>`).join(''):`<span class="tiny">${t('j.moods.none')}</span>`}
export function refreshTagPanel(){const hidden=$('#moodTagsInput'),old=$('#tagPanel');if(!hidden||!old)return;old.outerHTML=tagPanelHtml(parseMoodTags(hidden.value));const q=$('#moodTagSearch');if(q)q.focus()}

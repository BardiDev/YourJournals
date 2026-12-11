// <generated-imports>
import { onChange, onClick, onEvent, onInput, onKey, onSelectorClick, onSubmit } from '../../core/actions.js';
import { api, saveSettings } from '../../core/api.js';
import { $, closeModal, toast } from '../../core/dom.js';
import { fmtDate } from '../../core/format.js';
import { nf, plainT, t } from '../../core/i18n.js';
import { reloadRender, render, setPage } from '../../core/render.js';
import { ui } from '../../core/state.js';
import { addDays, localDate } from '../../core/util.js';
import { getDaily, jExtra, moodLib, parseMoodTags, parseTaskLines, saveMoodLib, setSelectedDate } from '../../domain/journal.js';
import { rememberDraft, forgetDraft } from './drafts.js';
import { rteApply, rteKey, rtePreview } from './editor.js';
import { checkItemModal, renderJournalArchiveList } from './page.js';
import { collectSecs, secModal, secRowHtml } from './sections.js';
import { refreshTagPanel, updateMoodPicker } from './tags.js';
import { f } from '../trades/newPosition.js';
// </generated-imports>
function navigateDate(date, focusSelector) {
  if (date !== ui.selectedDate) {
    setSelectedDate(date);
    render();
    $(focusSelector)?.focus({preventScroll: true});
  }
}

function stepDate(offset) {
  const selected = ui.selectedDate;
  const anchor = Number.isFinite(Date.parse(selected + 'T12:00:00')) ? selected : localDate();
  return addDays(anchor, offset);
}

function changeArchiveView(reading) {
  if (reading === ui.journalFeed) return;
  ui.journalFeed = reading;
  render();
  $(`[data-action="feed-${reading ? 'on' : 'off'}"]`)?.focus({preventScroll: true});
}

onClick({
  'new-journal': async ({b, e, id, dir, a}) => {
    setSelectedDate(localDate());ui.journalEditing=getDaily(localDate())?false:true;setPage('journal');return
  },
  'open-journal': async ({b, e, id, dir, a}) => {
    setSelectedDate(b.dataset.date);setPage('journal');return
  },
  'edit-journal': async ({b, e, id, dir, a}) => {
    ui.journalEditing = true;
    render();
    $('#journalTitle')?.focus();
  },
  'cancel-edit-journal': async ({b, e, id, dir, a}) => {
    forgetDraft(ui.selectedDate);
    ui.journalEditing = false;
    render();
    $('[data-action="edit-journal"]')?.focus();
  },
  'day-prev': () => navigateDate(stepDate(-1), '[data-action="day-prev"]'),
  'day-next': () => navigateDate(stepDate(1), '[data-action="day-next"]'),
  'day-today': () => navigateDate(localDate(), '[data-action="day-today"]'),
  'journal-day': ({b}) => navigateDate(b.dataset.date, '[data-action="journal-day"][aria-pressed="true"]'),
  'journal-archive': () => {
    const archive = $('#journalArchive');
    archive?.focus({preventScroll: true});
    archive?.scrollIntoView();
  },
  'delete-journal': async ({b, e, id, dir, a}) => {
    if(confirm(t('j.confirmdelete'))){await api('/api/journal?date='+b.dataset.date,'DELETE');ui.journalEditing=null;await reloadRender();toast(t('j.deleted'))}return
  },
  'feed-on': () => changeArchiveView(true),
  'feed-off': () => changeArchiveView(false),
  'toggle-tag-panel': async ({b, e, id, dir, a}) => {
    ui.tagPanelOpen=!ui.tagPanelOpen;const p=$('#tagPanel');if(p)p.hidden=!ui.tagPanelOpen;b.setAttribute('aria-expanded',String(ui.tagPanelOpen));b.textContent=ui.tagPanelOpen?t('j.moods.close'):'＋ '+t('j.moods.choose');return
  },
  'toggle-tag-edit': async ({b, e, id, dir, a}) => {
    ui.tagEdit=!ui.tagEdit;refreshTagPanel();return
  },
  'toggle-mood-tag': async ({b, e, id, dir, a}) => {
    const input = $('#moodTagsInput');
    if (!input) return;
    const tags = parseMoodTags(input.value), tag = b.dataset.tag;
    const selected = tags.includes(tag) ? tags.filter(value => value !== tag) : [...tags, tag];
    input.value = JSON.stringify(selected);
    if (!selected.length) input.form.elements.mood.value = '';
    updateMoodPicker();
    rememberDraft(input.form, ui.selectedDate);
  },
  'add-mood-tag': async ({b, e, id, dir, a}) => {
    const txt=($('#newTagText')?.value||'').trim(),gname=($('#newGroupName')?.value||'').trim(),gi=Number($('#newTagGroup')?.value||0);if(!txt&&!gname)return;const lib=moodLib();
   if(gname){lib.push({title:gname,tags:txt?[txt]:[]})}else if(lib[gi]){if(!lib.some(g=>g.tags.includes(txt)))lib[gi].tags.push(txt)}else lib.push({title:t('j.tags.other'),tags:[txt]});
   await saveMoodLib(lib);refreshTagPanel();const n=$('#newTagText');if(n)n.focus();return
  },
  'del-mood-tag': async ({b, e, id, dir, a}) => {
    const lib=moodLib(),g=lib[Number(b.dataset.g)];if(g){g.tags=g.tags.filter(x=>x!==b.dataset.tag);await saveMoodLib(lib);refreshTagPanel()}return
  },
  'del-mood-group': async ({b, e, id, dir, a}) => {
    const lib=moodLib();if(confirm(t('j.tags.delgroup.confirm'))){lib.splice(Number(b.dataset.g),1);await saveMoodLib(lib);refreshTagPanel()}return
  },
  'open-tags': async ({b, e, id, dir, a}) => {
    setSelectedDate(localDate());ui.journalEditing=true;ui.tagPanelOpen=true;ui.tagEdit=true;setPage('journal');return
  },
  'sec-edit': async ({b, e, id, dir, a}) => {
    secModal();return
  },
  'sec-up': async ({b, e, id, dir, a}) => {
    const row=b.closest('.sec-row');const sib=a==='sec-up'?row.previousElementSibling:row.nextElementSibling;if(sib)a==='sec-up'?row.parentNode.insertBefore(row,sib):row.parentNode.insertBefore(sib,row);return
  },
  'sec-down': async ({b, e, id, dir, a}) => {
    const row=b.closest('.sec-row');const sib=a==='sec-up'?row.previousElementSibling:row.nextElementSibling;if(sib)a==='sec-up'?row.parentNode.insertBefore(row,sib):row.parentNode.insertBefore(sib,row);return
  },
  'sec-del': async ({b, e, id, dir, a}) => {
    b.closest('.sec-row').remove();return
  },
  'sec-add': async ({b, e, id, dir, a}) => {
    const div=document.createElement('div');div.innerHTML=secRowHtml({id:'x_'+Date.now().toString(36),custom:true,hidden:false,title:'',prompt:''});$('#secRows').appendChild(div.firstElementChild);return
  },
  'sec-reset': async ({b, e, id, dir, a}) => {
    await saveSettings({journal_sections:''});closeModal();render();return
  },
  'check-status': async ({b, e, id, dir, a}) => {
    await api('/api/checklist-status','POST',{entry_date:ui.selectedDate,item_id:Number(id),status:b.dataset.status});await reloadRender();return
  },
  'add-check-item': async ({b, e, id, dir, a}) => {
    checkItemModal();return
  },
  'edit-check-item': async ({b, e, id, dir, a}) => {
    checkItemModal(id);return
  },
  'move-check-item': async ({b, e, id, dir, a}) => {
    await api('/api/checklist-move','POST',{id:Number(id),dir});await reloadRender();return
  },
  'remove-check-item': async ({b, e, id, dir, a}) => {
    if(confirm(t('j.habits.confirm'))){await api('/api/checklist-items?id='+id,'DELETE');await reloadRender()}return
  },
  'save-position-memo': async ({b, e, id, dir, a}) => {
    const memo=document.querySelector(`[data-memo-for="${id}"]`)?.value||'';await api('/api/position-memo','POST',{trade_id:Number(id),memo});await reloadRender();toast(t('p.memosaved'));return
  },
});

onSubmit({
  'journalForm': async ({f, d, fid}) => {
    if(d.entry_date !== ui.selectedDate) {
      if(getDaily(d.entry_date) && !confirm(plainT('j.confirmreplace', {date: fmtDate(d.entry_date)}))) return;
      delete d.original_tomorrow_focus;
    }
    d.mood_score=Number(d.mood_score);d.energy=Number(d.energy);d.focus=Number(d.focus);const old=getDaily(d.entry_date)||{},extra={...jExtra(old)};
   Object.keys(d).forEach(k=>{if(k.startsWith('x__')){extra[k.slice(3)]=d[k];delete d[k]}});d.extra=JSON.stringify(extra);
   await api('/api/journal','POST',d);forgetDraft(ui.selectedDate);setSelectedDate(d.entry_date);ui.journalEditing=false;await reloadRender();
   const n=parseTaskLines(d.tomorrow_focus).length;toast(n?t('j.saved.tasks',{n:nf(n)}):t('j.saved'));return
  },
  'checkItemForm': async ({f, d, fid}) => {
    await api('/api/checklist-items','POST',{id:d.rid||undefined,label:d.label});closeModal();await reloadRender();toast(t('c.saved'));return
  },
  'secForm': async ({f, d, fid}) => {
    await saveSettings({journal_sections:JSON.stringify(collectSecs())});closeModal();render();toast(t('c.saved'));return
  },
});

onSelectorClick('[data-rte]', (e, hit) => {
  const box = hit.closest('.rte'), ta = box.querySelector('textarea');
  if (hit.dataset.rte === 'preview') rtePreview(hit);
  else if (!ta.hidden) rteApply(ta, hit.dataset.rte);
});
onKey(rteKey);
onInput(e => {
  const el = e.target;
  if (el.matches && el.matches('[data-range]')) { const n = el.parentElement.querySelector('.range-num'); if (n) n.textContent = nf(el.value); }
  if (el.form?.id==='journalForm' && el.name) rememberDraft(el.form,ui.selectedDate);
  if (el.id === 'moodTagSearch') updateMoodPicker();
  if (el.id === 'journalArchiveSearch') {
    ui.journalArchive.query = el.value;
    renderJournalArchiveList();
  }
});
onChange(e => {
  const el = e.target;
  if (el.id === 'journalDate') {
    if (!el.value) el.value = localDate();
    navigateDate(el.value, '#journalDate');
  }
  if (el.id === 'journalMoodFilter') {
    ui.journalArchive.mood = el.value;
    renderJournalArchiveList();
  }
});
onEvent('toggle', e => { if (e.target && e.target.id === 'habits') ui.habitsOpen = e.target.open; }, true);

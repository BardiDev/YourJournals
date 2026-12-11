// <generated-imports>
import { $, empty, openModal } from '../../core/dom.js';
import { fmtDate, fmtDateLong, fmtDateShort } from '../../core/format.js';
import { dateLocale, lang, nf, plainT, t } from '../../core/i18n.js';
import { state, ui } from '../../core/state.js';
import { addDays, esc, localDate } from '../../core/util.js';
import { allUsedTags, getChecks, getDaily, isJournalEditing, journalSections, parseMoodTags, score, secValue } from '../../domain/journal.js';
import { md, mdPlain } from '../../domain/markdown.js';
import { renderDayPositions } from './dayTrades.js';
import { readDraft } from './drafts.js';
import { richField } from './editor.js';
import { tagPanelHtml } from './tags.js';
import { journalWork } from '../goals/board.js';
import { journalTabs } from '../notes/page.js';
// </generated-imports>
export { renderDayPositions };

const METERS = [
  ['mood_score', 'j.mood', 'mood'],
  ['energy', 'j.energy', 'energy'],
  ['focus', 'j.focus', 'focus'],
];

function renderDateNav(entry, editing) {
  const selected = ui.selectedDate, today = localDate(), rtl = lang() === 'fa';
  const selectedDay = calendarDay(selected), anchor = selectedDay ? selected : today;
  const locale = dateLocale();
  const weekday = new Intl.DateTimeFormat(locale, {weekday: 'short'});
  const dayNumber = new Intl.DateTimeFormat(locale, {day: 'numeric'});
  const weekdayIndex = calendarDay(anchor).getDay();
  const weekOffset = (weekdayIndex - (rtl ? 6 : 1) + 7) % 7;
  const savedDates = new Set(state.journals.map(j => j.entry_date));
  const week = Array.from({length: 7}, (_, index) => {
    const date = addDays(anchor, index - weekOffset);
    const day = new Date(date + 'T12:00:00');
    const saved = savedDates.has(date);
    const label = `${fmtDateLong(date)}${saved ? ` · ${plainT('j.exists')}` : ''}`;
    return `<button type="button" class="journal-week-day${saved ? ' is-saved' : ''}" data-action="journal-day" data-date="${esc(date)}" aria-label="${esc(label)}" aria-pressed="${date === selected}"${date === today ? ' aria-current="date"' : ''}>
      <span>${esc(weekday.format(day))}</span><strong>${esc(dayNumber.format(day))}</strong>
    </button>`;
  }).join('');
  const status = entry ? (editing ? 'j.editing' : 'j.exists') : 'j.new';
  const step = (direction, arrow) => `<button class="btn journal-date-step" type="button" data-action="day-${direction}" aria-label="${esc(plainT('j.day.' + direction))}" title="${esc(plainT('j.day.' + direction))}"><span aria-hidden="true">${arrow}</span></button>`;
  return `<section class="journal-calendar" aria-label="${esc(plainT('j.day.navigation'))}">
    <div class="journal-date-bar">
      <div class="journal-date-caption"><time datetime="${esc(selected)}">${esc(selectedDay ? fmtDateLong(selected) : selected)}</time><span class="journal-state${entry && !editing ? ' is-saved' : ''}">${t(status)}</span></div>
      <div class="day-nav">
        ${step('prev', rtl ? '›' : '‹')}
        <input type="date" id="journalDate" value="${esc(selected)}" aria-label="${esc(plainT('j.date'))}">
        ${step('next', rtl ? '‹' : '›')}
        <button class="btn journal-today" type="button" data-action="day-today">${t('c.today')}</button>
      </div>
    </div>
    <div class="journal-week">${week}</div>
  </section>`;
}

function calendarDay(date) {
  const day = new Date(date + 'T12:00:00');
  return Number.isFinite(day.getTime()) ? day : null;
}
export function renderHabits(){
 const entries=getChecks(ui.selectedDate),items=state.checklistItems.filter(x=>x.active),done=items.filter(it=>entries.find(e=>e.item_id===it.id)?.status==='done').length;
 return `<details class="card" id="habits" ${ui.habitsOpen?'open':''}><summary class="split"><span><b>${t('j.habits')}</b> <span class="tiny">· ${t('j.habits.sub')}</span></span><span class="tag ${done===items.length&&items.length?'green':''}">${nf(done)} / ${nf(items.length)}</span></summary><div class="progress sage" style="margin:12px 0"><i style="width:${items.length?done/items.length*100:0}%"></i></div>
 <div style="display:grid;gap:8px">${items.length?items.map((it,i)=>{const st=entries.find(e=>e.item_id===it.id)?.status||'todo';return `<div class="cl-item"><span class="cl-num">${nf(i+1)}</span><div><strong>${esc(it.label)}</strong></div><div class="chips"><button class="choice done ${st==='done'?'selected':''}" data-action="check-status" data-id="${it.id}" data-status="done">${t('j.h.done')}</button><button class="choice partial ${st==='partial'?'selected':''}" data-action="check-status" data-id="${it.id}" data-status="partial">${t('j.h.partial')}</button><button class="choice ${st==='todo'?'selected':''}" data-action="check-status" data-id="${it.id}" data-status="todo">${t('j.h.later')}</button><button class="btn small ghost icon" data-action="move-check-item" data-id="${it.id}" data-dir="-1">↑</button><button class="btn small ghost icon" data-action="move-check-item" data-id="${it.id}" data-dir="1">↓</button><button class="btn small ghost icon" data-action="edit-check-item" data-id="${it.id}">✎</button><button class="btn small ghost icon" data-action="remove-check-item" data-id="${it.id}">×</button></div></div>`}).join(''):empty(t('j.habits.none'))}</div><div style="margin-top:12px"><button class="btn small primary" data-action="add-check-item">＋ ${t('j.habits.add')}</button></div></details>`}
export function meterBlock(entry) {
  return `<div class="note-meters">${METERS.map(([key, label, tone]) => {
    const value = score(entry[key]);
    return `<div class="journal-meter journal-tone-${tone}">
      <span>${t(label)}</span><b dir="ltr">${value === null ? '—' : `${nf(value)}<small>/${nf(10)}</small>`}</b>
      <div class="progress" aria-hidden="true"><i style="width:${(value ?? 0) * 10}%"></i></div>
    </div>`;
  }).join('')}</div>`;
}

function visibleSections(entry) {
  return journalSections().filter(section => !section.hidden && String(secValue(entry, section)).trim());
}

export function noteView(entry) {
  const tags = parseMoodTags(entry.mood_tags), sections = visibleSections(entry);
  const tomorrow = calendarDay(entry.entry_date) && addDays(entry.entry_date, 1);
  return `<article class="note journal-paper" aria-labelledby="journalNoteTitle">
    <div class="note-top">
      <h3 id="journalNoteTitle" class="note-title" dir="auto">${esc(entry.title || plainT('j.untitled'))}</h3>
      <button class="btn small" type="button" data-action="edit-journal">${t('j.edit')}</button>
    </div>
    ${meterBlock(entry)}
    ${tags.length ? `<div class="chips journal-note-tags">${tags.map(tag => `<span class="tag blue">${esc(tag)}</span>`).join('')}</div>` : ''}
    <div class="journal-reading">
      ${sections.length ? sections.map(section => `<section class="note-sec">
        <h4>${esc(section.title)}</h4><div class="md">${md(secValue(entry, section))}</div>
        ${section.id === 'tomorrow_focus' && tomorrow ? `<a class="journal-task-link" href="#" data-action="goto-tasks-tomorrow" data-date="${esc(tomorrow)}">${t('j.tasks.link', {date: esc(fmtDate(tomorrow))})}</a>` : ''}
      </section>`).join('') : `<p class="inline-note">${t('j.nobody')}</p>`}
    </div>
    <div class="note-foot"><button class="btn small danger" type="button" data-action="delete-journal" data-date="${esc(entry.entry_date)}">${t('c.delete')}</button></div>
  </article>`;
}

export function journalForm(entry) {
  const selectedTags = parseMoodTags(entry.mood_tags);
  const tags = selectedTags.length ? selectedTags : (entry.mood ? [entry.mood] : []);
  const sliders = METERS.map(([key, label, tone]) => `<div class="field journal-slider journal-tone-${tone}">
    <label for="journal-${key}">${t(label)}</label>
    <div class="range-line"><input type="range" id="journal-${key}" name="${key}" min="0" max="10" value="${esc(entry[key] ?? 5)}" data-range><b class="range-num">${nf(entry[key] ?? 5)}</b></div>
  </div>`).join('');
  const fields = journalSections().map(section => {
    const name = section.custom ? 'x__' + section.id : section.id;
    const value = secValue(entry, section);
    if (section.hidden) return `<input type="hidden" name="${esc(name)}" value="${esc(value)}">`;
    return `<section class="journal-writing">
      <div class="journal-writing-title"><h3>${esc(section.title)}</h3>${section.id === 'tomorrow_focus' ? `<span class="tag orange">${t('j.tasks.badge')}</span>` : ''}</div>
      ${section.prompt ? `<label class="journal-prompt" for="journalField-${esc(name)}">${esc(section.prompt)}</label>` : ''}
      ${section.id === 'tomorrow_focus' ? `<p class="journal-prompt">${t('j.tasks.hint')}</p>` : ''}
      ${richField(name, value, '', section.prompt || section.title)}
    </section>`;
  }).join('');
  return `<section class="card journal-paper journal-compose">
    <form id="journalForm">
      <input type="hidden" name="original_tomorrow_focus" value="${esc(entry.original_tomorrow_focus ?? getDaily(ui.selectedDate)?.tomorrow_focus ?? '')}">
      ${['body', 'gratitude', 'positive_events', 'negative_events'].map(key => `<input type="hidden" name="${key}" value="${esc(entry[key] || '')}">`).join('')}
      <div class="form-grid journal-entry-fields">
        <div class="field"><label for="journalTitle">${t('j.titlefld')}</label><input id="journalTitle" name="title" value="${esc(entry.title || '')}" placeholder="${esc(plainT('j.titleph'))}"></div>
        <div class="field"><label for="journalFormDate">${t('j.date')}</label><input type="date" name="entry_date" id="journalFormDate" value="${esc(entry.entry_date || ui.selectedDate)}" required></div>
      </div>
      <section class="journal-check-in">
        <h3>${t('j.state')}</h3>
        <div class="journal-score-grid">${sliders}</div>
        <div class="journal-feelings">
          <div class="journal-feelings-heading"><h4>${t('j.moods')}</h4><button type="button" class="btn small" data-action="toggle-tag-panel" aria-expanded="${ui.tagPanelOpen}" aria-controls="tagPanel">${ui.tagPanelOpen ? t('j.moods.close') : '＋ ' + t('j.moods.choose')}</button></div>
          <input type="hidden" id="moodTagsInput" name="mood_tags" value="${esc(JSON.stringify(tags))}">
          <input type="hidden" name="mood" value="${esc(entry.mood || '')}">
          <div id="moodSelectedPreview" class="mood-selected">${tags.length ? tags.map(tag => `<button type="button" class="tag blue" data-action="toggle-mood-tag" data-tag="${esc(tag)}">${esc(tag)} ×</button>`).join('') : `<span class="tiny">${t('j.moods.none')}</span>`}</div>
          ${tagPanelHtml(tags)}
        </div>
      </section>
      ${fields}
      <p class="inline-note">${t('rte.hint')}</p>
      <div class="journal-save actions">
        <button class="btn primary" type="submit">${t('j.save')}</button>
        ${entry.entry_date ? `<button class="btn ghost" type="button" data-action="cancel-edit-journal">${t('c.cancel')}</button>` : ''}
      </div>
    </form>
  </section>`;
}

function archivePanel() {
  const {query, mood} = ui.journalArchive;
  return `<section class="card journal-archive" id="journalArchive" tabindex="-1" aria-labelledby="journalArchiveTitle">
    <div class="journal-archive-heading"><h3 id="journalArchiveTitle">${t('j.library')}</h3><span id="journalArchiveCount" class="journal-archive-count" role="status"></span></div>
    <div class="journal-archive-controls">
      <input type="search" id="journalArchiveSearch" placeholder="${esc(plainT('j.search'))}" aria-label="${esc(plainT('j.search'))}" value="${esc(query)}">
      <select id="journalMoodFilter" aria-label="${esc(plainT('j.archive.mood'))}"><option value="">${t('j.allmoods')}</option>${allUsedTags().map(tag => `<option value="${esc(tag)}"${tag === mood ? ' selected' : ''}>${esc(tag)}</option>`).join('')}</select>
      <div class="seg" role="group" aria-label="${esc(plainT('j.archive.view'))}">
        <button type="button" class="${ui.journalFeed ? '' : 'on'}" aria-pressed="${!ui.journalFeed}" data-action="feed-off">${t('j.list')}</button>
        <button type="button" class="${ui.journalFeed ? 'on' : ''}" aria-pressed="${ui.journalFeed}" data-action="feed-on">${t('j.feed')}</button>
      </div>
    </div>
    <div id="journalArchiveList"></div>
  </section>`;
}

export function renderJournal() {
  const entry = getDaily(ui.selectedDate), editing = isJournalEditing();
  return `<div class="journal-page${ui.journalFeed ? ' journal-feed-open' : ''}">
    ${journalTabs('journal')}
    <header class="page-head journal-heading">
      <div><h2>${t('j.title')}</h2><p>${t('j.sub')}</p></div>
      <div class="actions">
        <button class="btn small ghost journal-archive-jump" type="button" data-action="journal-archive">${t('j.library')}</button>
        <button class="btn small" type="button" data-action="sec-edit">${t('j.sec.manage')}</button>
      </div>
    </header>
    ${renderDateNav(entry, editing)}
    <div class="journal-layout">
      <div class="journal-notebook">${entry && !editing ? noteView(entry) : journalForm(readDraft(ui.selectedDate, entry || {}))}</div>
      <div class="journal-context">${journalWork()}${renderHabits()}${renderDayPositions()}</div>
      ${archivePanel()}
    </div>
  </div>`;
}

function archiveTags(tags) {
  return tags.length ? `<div class="journal-archive-tags">${tags.map(tag => `<span class="tag blue">${esc(tag)}</span>`).join('')}</div>` : '';
}

function archiveEntry(entry) {
  const current = entry.entry_date === ui.selectedDate;
  const sections = visibleSections(entry);
  const title = esc(entry.title || plainT('j.untitled'));
  const tags = archiveTags(parseMoodTags(entry.mood_tags));
  const date = calendarDay(entry.entry_date) ? (ui.journalFeed ? fmtDateLong(entry.entry_date) : fmtDateShort(entry.entry_date)) : entry.entry_date;
  const openButton = `<button class="btn small ghost" type="button" data-action="open-journal" data-date="${esc(entry.entry_date)}" aria-label="${esc(plainT('c.open'))} · ${title}">${t('c.open')}</button>`;
  return `<article class="${ui.journalFeed ? 'feed-note' : 'journal-archive-item'}${current ? ' is-current' : ''}">
    <div class="journal-archive-entry-head">
      <div class="journal-archive-entry-title"><time datetime="${esc(entry.entry_date)}"${current ? ' aria-current="date"' : ''}>${esc(date)}</time><h5 dir="auto">${title}</h5></div>
      ${openButton}
    </div>
    ${ui.journalFeed ? `${tags}${meterBlock(entry)}${sections.map(section => `<div class="note-sec"><h6>${esc(section.title)}</h6><div class="md">${md(secValue(entry, section))}</div></div>`).join('')}` :
      `${sections.length ? `<p dir="auto">${esc(mdPlain(secValue(entry, sections[0]), 95))}</p>` : ''}${tags}`}
  </article>`;
}

export function renderJournalArchiveList() {
  const host = $('#journalArchiveList');
  if (!host) return;
  const {query, mood} = ui.journalArchive;
  const search = query.trim().toLocaleLowerCase(lang());
  const rows = state.journals.filter(entry => {
    const tags = parseMoodTags(entry.mood_tags);
    const text = [entry.title, entry.mood, entry.day_events, entry.thoughts_feelings, entry.self_insight, entry.tomorrow_focus, entry.free_note, entry.extra, ...tags].join(' ').toLocaleLowerCase(lang());
    return (!search || text.includes(search)) && (!mood || tags.includes(mood));
  }).sort((a, b) => b.entry_date.localeCompare(a.entry_date));
  const count = $('#journalArchiveCount');
  count.textContent = nf(rows.length);
  count.setAttribute('aria-label', plainT('j.archive.count', {n: nf(rows.length)}));
  if (!rows.length) {
    host.innerHTML = search || mood ? empty(t('j.noentries'), t('j.noentries2')) : empty(t('j.archive.empty'));
    return;
  }
  const monthFormat = new Intl.DateTimeFormat(dateLocale(), {year: 'numeric', month: 'long'});
  const months = new Map();
  for (const entry of rows) {
    const day = calendarDay(entry.entry_date);
    const month = day ? monthFormat.format(day) : plainT('j.archive.undated');
    if (!months.has(month)) months.set(month, []);
    months.get(month).push(entry);
  }
  host.innerHTML = Array.from(months, ([month, entries]) => `<section class="journal-archive-month">
    <h4>${esc(month)}</h4>${entries.map(archiveEntry).join('')}
  </section>`).join('');
}

export function checkItemModal(id){const it=id?state.checklistItems.find(x=>x.id===Number(id)):null;openModal(it?t('j.habits.edit'):t('j.habits.new'),`<form id="checkItemForm"><input type="hidden" name="rid" value="${it?.id||''}"><div class="field"><label>${t('tcl.name')}</label><input name="label" required value="${esc(it?.label||'')}" placeholder="${esc(plainT('j.habits.ph'))}"></div><div class="modal-actions"><button class="btn primary" type="submit">${it?t('c.save'):t('c.add')}</button></div></form>`,true)}

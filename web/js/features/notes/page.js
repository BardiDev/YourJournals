import { onClick, onInput, onKey, onSubmit } from '../../core/actions.js';
import { api } from '../../core/api.js';
import { empty, toast } from '../../core/dom.js';
import { plainT, t } from '../../core/i18n.js';
import { ui } from '../../core/state.js';
import { esc } from '../../core/util.js';
import { notesMarkdown, titleKey } from './markdown.js';

let index = [];
let results = [];
let query = '';
let current = null;
let draft = null;
let preview = false;
let saveTimer;
let searchTimer;
let requestNumber = 0;
let saving = null;
let busy = false;

export function journalTabs(active) {
  return `<nav class="journal-tabs" aria-label="${esc(plainT('notes.navigation'))}">
    ${['journal', 'notes'].map(page => `<button class="btn" type="button" data-page="${page}" ${active === page ? 'aria-current="page"' : ''}>
      ${t(page === 'journal' ? 'nav.journal' : 'nav.notes')}</button>`).join('')}
  </nav>`;
}

export function renderNotes() {
  return `<div class="free-notes">
    ${journalTabs('notes')}
    <header class="page-head"><div><h2>${t('nav.notes')}</h2><p>${t('notes.intro')}</p></div>
      <button class="btn primary" type="button" data-action="note-new" ${busy ? 'disabled' : ''}><span aria-hidden="true">+</span> ${t('notes.new')}</button></header>
    <div class="notes-layout">
      <aside class="card note-library" aria-labelledby="noteLibraryTitle">
        <h3 id="noteLibraryTitle">${t('notes.library')}</h3>
        <input type="search" id="notesSearch" value="${esc(query)}" placeholder="${esc(plainT('notes.search'))}" aria-label="${esc(plainT('notes.search'))}">
        <div id="notesList" class="notes-list" ${busy ? 'inert' : ''}></div>
      </aside>
      <div id="noteEditor" ${busy ? 'inert' : ''}></div>
    </div>
  </div>`;
}

function changed() {
  return !!(current && draft && (draft.title !== current.title || draft.body !== current.body));
}

function renderList() {
  const list = document.querySelector('#notesList');
  if (!list) return;
  const focusedId = list.contains(document.activeElement) ? document.activeElement.dataset.id : null;
  list.innerHTML = results.length
    ? results.map(note => `<button type="button" data-action="note-open" data-id="${note.id}" ${current?.id === note.id ? 'aria-current="true"' : ''}><bdi>${esc(note.title)}</bdi></button>`).join('')
    : `<p class="notes-list-empty">${t(query ? 'notes.noResults' : 'notes.noNotes')}</p>`;
  if (focusedId) list.querySelector(`[data-id="${focusedId}"]`)?.focus({preventScroll: true});
}

function editorStatus(key) {
  const node = document.querySelector('#noteSaveStatus');
  if (node) node.textContent = plainT(key);
}

function renderEditor() {
  const editor = document.querySelector('#noteEditor');
  if (!editor) return;
  if (!current) {
    editor.innerHTML = `<section class="card note-workspace note-workspace-empty">${empty(t('notes.start'))}</section>`;
    return;
  }
  editor.innerHTML = `<section class="card note-workspace">
    <form id="freeNoteForm" data-note-id="${current.id}" ${changed() ? 'data-dirty="1"' : ''}>
      <label class="field note-title-field"><span>${t('notes.title')}</span><input name="title" maxlength="200" value="${esc(draft.title)}" dir="auto" required></label>
      <div class="note-editor-toolbar">
        <div class="seg" role="group" aria-label="${esc(plainT('notes.view'))}">
          ${['write', 'preview'].map(mode => `<button type="button" data-action="note-mode" data-mode="${mode}" aria-pressed="${preview === (mode === 'preview')}" class="${preview === (mode === 'preview') ? 'on' : ''}">${t('notes.' + mode)}</button>`).join('')}
        </div>
        <span class="tiny" id="noteSaveStatus" role="status">${t(changed() ? 'notes.pending' : 'notes.saved')}</span>
        <button class="btn small" type="submit">${t('c.save')}</button>
      </div>
      ${preview
        ? `<article class="md free-note-preview" dir="auto">${draft.body.trim() ? notesMarkdown(draft.body, index) : empty(t('notes.emptyBody'))}</article>`
        : `<label class="free-note-body"><span class="tiny">${t('notes.body')}</span><textarea name="body" dir="auto" spellcheck="true" rows="14" aria-describedby="noteWritingHelp">${esc(draft.body)}</textarea></label>`}
      ${preview ? '' : `<p id="noteWritingHelp" class="tiny">${t('notes.wikiHelp')}</p>`}
    </form>
    ${current.backlinks.length ? `<section class="notes-backlinks"><h3>${t('notes.backlinks')}</h3><div class="chips">
      ${current.backlinks.map(note => `<button class="btn small" type="button" data-action="note-open" data-id="${note.id}"><bdi>${esc(note.title)}</bdi></button>`).join('')}
    </div></section>` : ''}
    <div class="actions note-bottom">
      <button class="btn small" type="button" data-action="note-export">${t('notes.export')}</button>
      <button class="btn small danger" type="button" data-action="note-remove">${t('c.delete')}</button>
    </div>
  </section>`;
}

async function refreshIndex() {
  const id = ++requestNumber;
  const term = query.trim();
  const everything = await api('/api/notes');
  const matches = term ? await api('/api/notes?q=' + encodeURIComponent(term)) : everything;
  if (id !== requestNumber) return;
  index = everything.notes;
  results = matches.notes;
  renderList();
}

export async function mountNotes() {
  renderEditor();
  try {
    await refreshIndex();
    if (ui.page !== 'notes') return;
    if (current && !changed() && !index.some(note => note.id === current.id)) {
      current = draft = null;
      renderEditor();
    }
    if (!current && index.length) await openNote(index[0].id);
  } catch (error) {
    toast(error.message);
  }
}

async function flush() {
  clearTimeout(saveTimer);
  if (saving) {
    await saving;
    if (changed()) return flush();
    return;
  }
  if (!changed()) return;
  if (!draft.title.trim()) {
    editorStatus('notes.titleNeeded');
    throw Error(plainT('notes.titleNeeded'));
  }
  const sent = {...draft};
  editorStatus('notes.saving');
  saving = api('/api/notes', 'POST', { id: current.id, version: current.version, ...sent })
    .then(saved => {
      current = saved;
      if (draft.title === sent.title) {
        draft.title = saved.title;
        const field = document.querySelector('#freeNoteForm [name=title]');
        if (field && field.value !== saved.title) field.value = saved.title;
      }
      if (!changed()) document.querySelector('#freeNoteForm')?.removeAttribute('data-dirty');
      editorStatus(changed() ? 'notes.pending' : 'notes.saved');
    })
    .catch(error => {
      editorStatus('notes.saveFailed');
      throw error;
    })
    .finally(() => { saving = null; });
  await saving;
  refreshIndex().catch(() => {});
}

function setBusy(next) {
  busy = next;
  const editor = document.querySelector('#noteEditor');
  if (editor) editor.inert = next;
  const list = document.querySelector('#notesList');
  if (list) list.inert = next;
  const add = document.querySelector('[data-action=note-new]');
  if (add) add.disabled = next;
}

async function openNote(id) {
  if (busy || (current?.id === id && !preview)) return;
  setBusy(true);
  try {
    await flush();
    current = await api('/api/notes?id=' + id);
    draft = {title: current.title, body: current.body};
    preview = false;
    renderList();
    renderEditor();
  } finally { setBusy(false); }
}

onClick({
  'note-new': async () => {
    if (busy) return;
    setBusy(true);
    try {
      await flush();
      const base = plainT('notes.untitled');
      const titles = new Set(index.map(note => titleKey(note.title)));
      let title = base;
      let number = 2;
      while (titles.has(titleKey(title))) title = base + ' ' + number++;
      current = await api('/api/notes', 'POST', {title, body: ''});
      draft = {title: current.title, body: current.body};
      preview = false;
      if (query) {
        query = '';
        const searchField = document.querySelector('#notesSearch');
        if (searchField) searchField.value = '';
      }
      renderEditor();
      await refreshIndex();
    } finally { setBusy(false); }
    document.querySelector('#freeNoteForm [name=title]')?.select();
  },
  'note-open': async ({id}) => {
    await openNote(Number(id));
    document.querySelector('#freeNoteForm [name=title]')?.focus();
  },
  'note-mode': ({b}) => {
    const next = b.dataset.mode === 'preview';
    if (preview === next) return;
    preview = next;
    renderEditor();
    document.querySelector('[data-action="note-mode"][aria-pressed="true"]')?.focus({preventScroll: true});
  },
  'note-remove': async () => {
    if (busy || !current || !confirm(plainT('notes.deleteConfirm'))) return;
    setBusy(true);
    try {
      clearTimeout(saveTimer);
      if (saving) await saving;
      await api('/api/notes?id=' + current.id + '&version=' + current.version, 'DELETE');
      current = draft = null;
      preview = false;
      renderEditor();
      await refreshIndex();
    } finally { setBusy(false); }
    document.querySelector('[data-action="note-new"]')?.focus();
  },
  'note-export': () => {
    const blob = new Blob([draft.body], {type:'text/markdown;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = (draft.title.trim().replace(/[<>:"/\\|?*\x00-\x1f]/g, '_') || plainT('notes.untitled')) + '.md';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
});
onSubmit({ freeNoteForm: () => flush() });
onInput(event => {
  const input = event.target;
  if (input.id === 'notesSearch') {
    query = input.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => refreshIndex().catch(error => toast(error.message)), 200);
  }
  if (input.form?.id !== 'freeNoteForm' || !['title','body'].includes(input.name)) return;
  draft[input.name] = input.value;
  input.form.dataset.dirty = '1';
  editorStatus('notes.pending');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => flush().catch(error => { if (draft?.title.trim()) toast(error.message); }), 700);
});
onKey(event => {
  if (ui.page !== 'notes' || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return;
  event.preventDefault();
  flush().catch(error => toast(error.message));
});
window.addEventListener('beforeunload', event => {
  if (changed() && !document.documentElement.dataset.locked) {
    event.preventDefault();
    event.returnValue = '';
  }
});

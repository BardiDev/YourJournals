import { empty, openModal } from '../../core/dom.js';
import { fmtDate } from '../../core/format.js';
import { plainT, nf, t } from '../../core/i18n.js';
import { state, ui } from '../../core/state.js';
import { esc, localDate } from '../../core/util.js';

const statuses = ['todo', 'doing', 'done'];
const defaultPriorities = ['Urgent', 'High', 'Medium', 'Low'];
const priorities = () => state.variables.task_priorities || [];
const milestoneOf = id => state.milestones.find(m => m.id === Number(id));
const priorityLabel = value => defaultPriorities.includes(value) ? t('plan.level.' + value) : value;
const option = (value, label, selected) => `<option value="${esc(value)}"${String(value) === String(selected) ? ' selected' : ''}>${esc(label)}</option>`;
const statusOptions = selected => statuses.map(s => option(s, t('plan.status.' + s), selected)).join('');

function priorityOptions(selected, emptyLabel) {
  const values = [...new Set([...priorities(), ...(selected ? [selected] : [])])];
  return option('', emptyLabel, selected) + values.map(value => option(value, priorityLabel(value), selected)).join('');
}

function milestoneOptions(selected, emptyLabel) {
  return option('', emptyLabel, selected) + state.milestones.map(m =>
    option(m.id, m.title + (m.status === 'closed' ? ' · ' + t('plan.closed') : ''), selected)).join('');
}

function priorityTag(value) {
  if (!value) return '';
  const colors = {Urgent: 'red', High: 'orange', Medium: 'yellow', Low: 'blue'};
  return `<span class="tag ${colors[value] || ''}">${esc(priorityLabel(value))}</span>`;
}

function sourceLink(task) {
  return task.source === 'journal' && task.source_date
    ? `<button class="plan-link" data-action="open-journal" data-date="${esc(task.source_date)}">${t('plan.origin')} · ${esc(fmtDate(task.source_date))}</button>` : '';
}

function taskTags(task, withStatus = true) {
  const milestone = milestoneOf(task.milestone_id);
  return `<div class="plan-tags">${priorityTag(task.priority)}
    ${withStatus && task.status === 'doing' ? `<span class="tag blue">${t('plan.status.doing')}</span>` : ''}
    ${milestone ? `<button class="tag" data-action="milestone-work" data-id="${milestone.id}">${esc(milestone.title)}</button>` : ''}</div>`;
}

export function taskRows(tasks, daily = false) {
  return tasks.map(task => `<div class="task ${task.done ? 'done' : ''}">
    <button class="cb ${task.done ? 'on' : ''}" aria-label="${esc(plainT('plan.toggle', {task: task.text}))}" aria-pressed="${!!task.done}" data-action="toggle-task" data-id="${task.id}">${task.done ? '✓' : ''}</button>
    <div><span class="task-text"><bdi>${esc(task.text)}</bdi></span>${taskTags(task)}${daily ? sourceLink(task) : ''}</div>
    <div class="chips">
      ${daily ? `<button class="btn small ghost icon" aria-label="${t('plan.up')}" data-action="move-task" data-id="${task.id}" data-dir="-1">↑</button>
      <button class="btn small ghost icon" aria-label="${t('plan.down')}" data-action="move-task" data-id="${task.id}" data-dir="1">↓</button>` : ''}
      <button class="btn small ghost" data-action="edit-task" data-id="${task.id}">${t('plan.edit')}</button>
      ${daily ? `<button class="btn small ghost icon" aria-label="${t('c.delete')}" data-action="remove-task" data-id="${task.id}">×</button>` : ''}
    </div></div>`).join('');
}

export function journalWork() {
  const day = ui.selectedDate, tasks = state.tasks.filter(x => x.task_date === day);
  return `<section id="journalWork" class="card plan-day"><div class="split"><div><h3>${t('g.tab.daily')}</h3>
    <span class="tiny">${t('plan.count', {done: nf(tasks.filter(x => x.done).length), total: nf(tasks.length)})}</span></div>
    <div class="chips"><button class="btn small" data-action="goto-tasks" data-date="${esc(day)}">${t('plan.viewDay')}</button>
    <button class="btn small primary" data-action="plan-new-task" data-date="${esc(day)}">＋ ${t('plan.task')}</button></div></div>
    ${tasks.length ? taskRows(tasks) : `<p class="inline-note">${t('g.notasks')}</p>`}</section>`;
}

export function taskModal(id = null, defaults = {}) {
  const task = state.tasks.find(r => r.id === Number(id)) || {};
  openModal(t(task.id ? 'g.task.edit' : 'plan.newTask'), `<form id="taskForm" class="plan-form">
    <input type="hidden" name="rid" value="${task.id || ''}">
    <label class="field">${t('g.task.text')}<input name="text" required maxlength="300" value="${esc(task.text || '')}"></label>
    <div class="form-grid"><label class="field">${t('g.date')}<input type="date" name="task_date" required value="${esc(task.task_date || defaults.date || localDate())}"></label>
    <label class="field">${t('plan.status')}<select name="status">${statusOptions(task.status || defaults.status || 'todo')}</select></label></div>
    <div class="form-grid"><label class="field">${t('plan.priority')}<select name="priority">${priorityOptions(task.priority || defaults.priority, t('plan.noPriority'))}</select></label>
    <label class="field">${t('plan.milestone')}<select name="milestone_id">${milestoneOptions(task.milestone_id || defaults.milestone, t('plan.noMilestone'))}</select></label></div>
    <div class="modal-actions"><button type="submit" class="btn primary">${t('c.save')}</button></div></form>`, true);
}

function boardCard(task) {
  return `<article class="plan-item"><button class="plan-title" data-action="edit-task" data-id="${task.id}"><bdi>${esc(task.text)}</bdi></button>
    ${taskTags(task, false)}
    <div class="plan-item-foot"><button class="plan-link" data-action="open-journal" data-date="${esc(task.task_date)}">${t('nav.journal')} · ${esc(fmtDate(task.task_date))}</button>
    ${sourceLink(task)}</div>
    <select aria-label="${esc(plainT('plan.taskStatus', {task: task.text}))}" data-plan-status="${task.id}">${statusOptions(task.status)}</select></article>`;
}

export function renderBoard() {
  const milestone = ui.boardMilestone || '', priority = ui.boardPriority || '';
  const levels = priorities();
  const rank = v => levels.includes(v) ? levels.indexOf(v) : levels.length;
  const tasks = state.tasks.filter(x => (!milestone || String(x.milestone_id) === milestone) && (!priority || x.priority === priority))
    .sort((a, b) => rank(a.priority) - rank(b.priority) || a.task_date.localeCompare(b.task_date) || a.sort_order - b.sort_order || a.id - b.id);
  return `<div class="plan-toolbar"><div class="chips">
    <label>${t('plan.milestone')} <select id="boardMilestone">${milestoneOptions(milestone, t('plan.allMilestones'))}</select></label>
    <label>${t('plan.priority')} <select id="boardPriority">${priorityOptions(priority, t('plan.allPriorities'))}</select></label></div>
    <button class="btn primary" data-action="plan-new-task">＋ ${t('plan.newTask')}</button></div>
    <div class="plan-board">${statuses.map(s => {
      const group = tasks.filter(task => task.status === s);
      return `<section class="plan-column plan-${s}"><header><i aria-hidden="true"></i><h3>${t('plan.status.' + s)}</h3><span>${nf(group.length)}</span>
        <button class="btn small ghost" aria-label="${esc(plainT('plan.newTask'))}" data-action="plan-new-task" data-status="${s}">＋</button></header>
        ${group.length ? group.map(boardCard).join('') : `<p class="inline-note">${t('plan.emptyColumn')}</p>`}</section>`;
    }).join('')}</div>`;
}

function milestoneCard(m) {
  const tasks = state.tasks.filter(x => x.milestone_id === m.id), done = tasks.filter(x => x.done).length;
  const pct = tasks.length ? Math.round(100 * done / tasks.length) : 0;
  return `<article class="plan-milestone"><div class="plan-milestone-main"><div class="plan-tags"><span class="tag ${m.status === 'open' ? 'green' : ''}">${t('plan.' + m.status)}</span>${priorityTag(m.priority)}</div>
    <button class="plan-title" data-action="milestone-work" data-id="${m.id}"><bdi>${esc(m.title)}</bdi></button>
    ${m.description ? `<p><bdi>${esc(m.description)}</bdi></p>` : ''}
    ${m.target_date ? `<span class="tiny">${t('plan.target')} · ${esc(fmtDate(m.target_date))}</span>` : ''}</div>
    <div class="plan-milestone-progress"><div class="split"><small>${t('plan.count', {done: nf(done), total: nf(tasks.length)})}</small><b>${nf(pct / 100, {style: 'percent'})}</b></div>
    <div class="progress sage" role="progressbar" aria-label="${esc(plainT('g.progress'))}" aria-valuenow="${pct}"><i style="width:${pct}%"></i></div><div class="chips">
    <button class="btn small" data-action="milestone-work" data-id="${m.id}">${t('plan.viewWork')}</button>
    <button class="btn small ghost" data-action="plan-edit-milestone" data-id="${m.id}">${t('plan.edit')}</button></div></div></article>`;
}

export function renderMilestones() {
  return `<section class="card"><div class="split plan-heading"><h3>${t('plan.milestones')}</h3><button class="btn primary" data-action="plan-edit-milestone">＋ ${t('plan.newMilestone')}</button></div>
    ${state.milestones.length ? state.milestones.map(milestoneCard).join('') : empty(t('plan.noMilestones'), t('plan.noMilestonesHint'))}</section>`;
}

export function milestoneModal(id) {
  const m = milestoneOf(id) || {};
  openModal(t(m.id ? 'plan.editMilestone' : 'plan.newMilestone'), `<form id="milestoneForm" class="plan-form">
    <input type="hidden" name="id" value="${m.id || ''}">
    <label class="field">${t('g.goaltitle')}<input name="title" maxlength="300" required value="${esc(m.title || '')}"></label>
    <label class="field">${t('g.note')}<textarea name="description" maxlength="4000">${esc(m.description || '')}</textarea></label>
    <div class="form-grid"><label class="field">${t('plan.target')}<input type="date" name="target_date" value="${esc(m.target_date || '')}"></label>
    <label class="field">${t('plan.priority')}<select name="priority">${priorityOptions(m.priority, t('plan.noPriority'))}</select></label></div>
    <label class="field">${t('plan.status')}<select name="status">${['open', 'closed'].map(s => option(s, t('plan.' + s), m.status || 'open')).join('')}</select></label>
    <div class="modal-actions">${m.id ? `<button type="button" class="btn danger" data-action="plan-delete-milestone" data-id="${m.id}">${t('c.delete')}</button>` : ''}
    <button type="submit" class="btn primary">${t('c.save')}</button></div></form>`, true);
}

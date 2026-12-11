// <generated-imports>
import { api } from '../../core/api.js';
import { empty, openModal, pageHead } from '../../core/dom.js';
import { fmtDate } from '../../core/format.js';
import { plainT, lang, nf, t } from '../../core/i18n.js';
import { reloadRender, setPage } from '../../core/render.js';
import { state, ui } from '../../core/state.js';
import { addDays, esc, localDate } from '../../core/util.js';
import { renderBoard, renderMilestones, taskRows } from './board.js';
// </generated-imports>
export function goalListName(l){return lang()==='en'?(l.name_en||l.name):(l.name||l.name_en)}
export function renderTasksTab(){
 const day = ui.taskDate;
 const tasks = state.tasks.filter(x => x.task_date === day).sort((a,b) => a.sort_order - b.sort_order || a.id - b.id);
 const done = tasks.filter(x => x.done).length;
 const percent = tasks.length ? Math.round(done / tasks.length * 100) : 0;
 const today = localDate();
 const dayLabel = day === today ? t('c.today') : day === addDays(today,1) ? t('c.tomorrow') : day === addDays(today,-1) ? t('c.yesterday') : '';
 const title = dayLabel ? `${dayLabel} · ${esc(fmtDate(day))}` : esc(fmtDate(day));
 const summary = t('plan.count', {done: nf(done), total: nf(tasks.length)});
 return `<section class="card plan-daily">
   <header class="plan-heading">
     <div><h3>${title}</h3><span class="tiny">${summary}</span></div>
     <button class="btn small" data-action="open-journal" data-date="${esc(day)}">${t('plan.dayJournal')}</button>
   </header>
   <div class="progress sage plan-progress" role="progressbar" aria-label="${esc(plainT('g.progress'))}" aria-valuenow="${percent}"><i style="width:${percent}%"></i></div>
   <div class="plan-day-controls">
     <div class="day-nav">
       <button class="btn small icon" aria-label="${esc(plainT('plan.previousDay'))}" data-action="task-prev">${lang()==='fa'?'›':'‹'}</button>
       <input type="date" id="taskDateInput" aria-label="${esc(plainT('g.date'))}" value="${esc(day)}">
       <button class="btn small icon" aria-label="${esc(plainT('plan.nextDay'))}" data-action="task-next">${lang()==='fa'?'‹':'›'}</button>
     </div>
     <div class="chips">
       <button class="btn small" data-action="task-today" aria-pressed="${day === today}">${t('c.today')}</button>
       <button class="btn small" data-action="task-tomorrow" aria-pressed="${day === addDays(today,1)}">${t('c.tomorrow')}</button>
     </div>
   </div>
   <div class="add-row"><input id="taskInput" data-enter="add-task" aria-label="${esc(plainT('g.addtask'))}" placeholder="${esc(plainT('g.addtask'))}"><button class="btn primary" data-action="add-task">＋ ${t('c.add')}</button></div>
   ${tasks.length ? taskRows(tasks, true) : empty(t('g.notasks'), `<span>${t('g.notasks.hint')}</span>`)}
 </section>`;
}
export function renderGoalList(l){
 const gs=state.goals.filter(g=>g.list_id===l.id).sort((a,b)=>a.sort_order-b.sort_order||a.id-b.id),avg=gs.length?gs.reduce((s,g)=>s+(g.done?100:g.progress),0)/gs.length:0;
 return `<section class="card plan-goals">
   <header class="plan-heading"><div><h3 dir="auto">${esc(goalListName(l))}</h3><div class="tiny">${t('g.summary',{done:nf(gs.filter(g=>g.done).length),n:nf(gs.length),avg:nf(Math.round(avg))})}</div></div>
     <button class="btn primary" data-action="add-goal" data-list="${l.id}">＋ ${t('g.addgoal')}</button>
   </header>
   <div class="progress plan-progress" role="progressbar" aria-label="${esc(plainT('g.progress'))}" aria-valuenow="${Math.round(avg)}"><i style="width:${avg}%"></i></div>
   ${gs.length ? gs.map(g => `<div class="goal ${g.done?'done':''}">
     <div class="goal-top">
       <button class="cb ${g.done?'on':''}" aria-label="${esc(g.title)}" aria-pressed="${!!g.done}" data-action="toggle-goal" data-id="${g.id}">${g.done?'✓':''}</button>
       <div><div class="goal-title" dir="auto">${esc(g.title)}</div>
         ${g.note ? `<div class="goal-note" dir="auto">${esc(g.note)}</div>` : ''}
         ${g.due_date ? `<span class="tag ${g.due_date<localDate()&&!g.done?'red':''}">${t('g.due')} · ${esc(fmtDate(g.due_date))}</span>` : ''}
       </div>
       <div class="chips">
         <button class="btn small ghost icon" aria-label="${esc(plainT('plan.up'))}" data-action="move-goal" data-id="${g.id}" data-dir="-1">↑</button>
         <button class="btn small ghost icon" aria-label="${esc(plainT('plan.down'))}" data-action="move-goal" data-id="${g.id}" data-dir="1">↓</button>
         <button class="btn small ghost icon" aria-label="${esc(plainT('c.edit'))}" data-action="edit-goal" data-id="${g.id}">✎</button>
         <button class="btn small ghost icon" aria-label="${esc(plainT('c.delete'))}" data-action="remove-goal" data-id="${g.id}">×</button>
       </div>
     </div>
     <div class="goal-prog"><input type="range" aria-label="${esc(plainT('g.progress') + ' · ' + g.title)}" min="0" max="100" step="5" value="${g.done?100:g.progress}" data-goal-prog="${g.id}"><b>${nf((g.done ? 100 : g.progress) / 100, {style:'percent'})}</b></div>
   </div>`).join('') : empty(t('g.nogoals'),`<span>${t('g.nogoals.hint')}</span>`)}
 </section>`;
}
export function renderGoals(){
 const lists=state.goalLists;if(!['daily','board','milestones'].includes(ui.goalsTab)&&!lists.some(l=>l.id===ui.goalsTab))ui.goalsTab='daily';
 const cur=lists.find(l=>l.id===ui.goalsTab);
 return `${pageHead('',t('g.title'),t('g.sub'),`<button class="btn" data-action="manage-lists">${t('g.lists.manage')}</button>`)}
 <div class="tabs plan-tabs"><button class="${ui.goalsTab==='daily'?'active':''}" aria-pressed="${ui.goalsTab==='daily'}" data-action="goals-tab" data-tab="daily">${t('g.tab.daily')}<small>${nf(state.tasks.filter(x=>x.task_date===localDate()&&!x.done).length)}</small></button>${['board','milestones'].map(tab=>`<button class="${ui.goalsTab===tab?'active':''}" aria-pressed="${ui.goalsTab===tab}" data-action="plan-tab" data-tab="${tab}">${t('plan.'+tab)}</button>`).join('')}${lists.map(l=>`<button class="${ui.goalsTab===l.id?'active':''}" aria-pressed="${ui.goalsTab===l.id}" data-action="goals-tab" data-tab="${l.id}">${esc(goalListName(l))}<small>${nf(state.goals.filter(g=>g.list_id===l.id&&!g.done).length)}</small></button>`).join('')}</div>
 ${cur?renderGoalList(cur):ui.goalsTab==='board'?renderBoard():ui.goalsTab==='milestones'?renderMilestones():renderTasksTab()}`}
export function goalModal(o){const g=o.id?state.goals.find(r=>r.id===Number(o.id)):null;
 openModal(g?t('g.editgoal'):t('g.addgoal'),`<form id="goalForm"><input type="hidden" name="rid" value="${g?.id||''}"><input type="hidden" name="list_id" value="${g?.list_id||o.list||''}"><div class="field"><label>${t('g.goaltitle')}</label><input name="title" required value="${esc(g?.title||'')}"></div><div class="field" style="margin-top:12px"><label>${t('g.note')}</label><textarea name="note">${esc(g?.note||'')}</textarea></div><div class="form-grid" style="margin-top:12px"><div class="field"><label>${t('g.due')}</label><input type="date" name="due_date" value="${esc(g?.due_date||'')}"></div><div class="field"><label>${t('g.progress')}</label><input type="number" name="progress" min="0" max="100" step="5" value="${g?.progress||0}"></div></div><div class="modal-actions"><button class="btn primary" type="submit">${t('c.save')}</button></div></form>`,true)}
export function goalListModal(id){const l=id?state.goalLists.find(r=>r.id===Number(id)):null;
 openModal(l?t('g.list.rename'):t('g.lists.new'),`<form id="goalListForm"><input type="hidden" name="rid" value="${l?.id||''}"><input type="hidden" name="other_${lang()==='fa'?'en':'fa'}" value="${esc(l?(lang()==='fa'?l.name_en:l.name):'')}"><div class="field"><label>${t('g.list.name')} (${lang()==='fa'?'فارسی':'English'})</label><input name="name" required value="${esc(l?(lang()==='fa'?l.name:l.name_en||l.name):'')}"></div><div class="modal-actions"><button class="btn primary" type="submit">${t('c.save')}</button></div></form>`,true)}
export function manageListsModal(){
 openModal(t('g.lists.manage'),`<div style="margin-top:12px">${state.goalLists.map((l,i)=>`<div class="nav-edit" style="grid-template-columns:auto 1fr auto"><span class="cl-num">${nf(i+1)}</span><strong>${esc(goalListName(l))}</strong><div class="chips"><button class="btn small ghost icon" data-action="move-list" data-id="${l.id}" data-dir="-1">↑</button><button class="btn small ghost icon" data-action="move-list" data-id="${l.id}" data-dir="1">↓</button><button class="btn small ghost icon" data-action="edit-list" data-id="${l.id}">✎</button><button class="btn small ghost icon" data-action="remove-list" data-id="${l.id}">×</button></div></div>`).join('')||empty(t('g.nolists'))}</div><div class="modal-actions"><button class="btn primary" data-action="add-list">＋ ${t('g.lists.new')}</button></div>`,true)}
export async function addTask(inputId,date){const el=document.getElementById(inputId),v=(el?.value||'').trim();if(!v)return;await api('/api/tasks','POST',{task_date:date,text:v});await reloadRender();const n=document.getElementById(inputId);if(n)n.focus()}
export function goToTasks(date){ui.taskDate=date;ui.goalsTab='daily';setPage('goals')}

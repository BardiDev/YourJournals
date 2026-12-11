// <generated-imports>
import { onChange, onClick, onInput, onKey, onSubmit } from '../../core/actions.js';
import { api, load } from '../../core/api.js';
import { $, closeModal } from '../../core/dom.js';
import { lang, nf, t } from '../../core/i18n.js';
import { reloadRender, render, setPage } from '../../core/render.js';
import { state, ui } from '../../core/state.js';
import { addDays, localDate } from '../../core/util.js';
import { addTask, goToTasks, goalListModal, goalModal, manageListsModal } from './page.js';
import { journalWork, milestoneModal, taskModal } from './board.js';
// </generated-imports>
async function refreshTasks() {
  await load();
  const section = $('#journalWork');
  if (section && $('#journalForm')) section.outerHTML = journalWork();
  else render();
}

onClick({
  'plan-tab': ({b}) => { ui.goalsTab = b.dataset.tab; render(); },
  'plan-new-task': ({b}) => taskModal(null, {
    date: b.dataset.date, status: b.dataset.status,
    priority: ui.page === 'goals' ? ui.boardPriority : '',
    milestone: ui.page === 'goals' ? ui.boardMilestone : '',
  }),
  'manage-milestones': () => { ui.goalsTab = 'milestones'; setPage('goals'); },
  'plan-edit-milestone': ({id}) => milestoneModal(id),
  'plan-delete-milestone': async ({id}) => {
    if (!confirm(t('plan.deleteMilestone'))) return;
    await api('/api/milestones?id=' + id, 'DELETE');
    if (ui.boardMilestone === id) ui.boardMilestone = '';
    closeModal();
    await reloadRender();
  },
  'milestone-work': ({id}) => {
    ui.boardMilestone = String(id);
    ui.boardPriority = '';
    ui.goalsTab = 'board';
    setPage('goals');
  },
});

onSubmit({
  'milestoneForm': async ({d}) => {
    await api('/api/milestones', 'POST', d);
    closeModal();
    await reloadRender();
  },
});

onChange(async ({target}) => {
  if (target.id === 'boardMilestone' || target.id === 'boardPriority') {
    ui[target.id] = target.value;
    render();
  }
  if (target.dataset.planStatus) {
    await api('/api/tasks', 'POST', { id: Number(target.dataset.planStatus), status: target.value });
    await reloadRender();
  }
});
onClick({
  'goals-tab': async ({b, e, id, dir, a}) => {
    ui.goalsTab=b.dataset.tab==='daily'?'daily':Number(b.dataset.tab);render();return
  },
  'task-prev': async ({b, e, id, dir, a}) => {
    ui.taskDate=addDays(ui.taskDate,a==='task-prev'?-1:1);render();return
  },
  'task-next': async ({b, e, id, dir, a}) => {
    ui.taskDate=addDays(ui.taskDate,a==='task-prev'?-1:1);render();return
  },
  'task-today': async ({b, e, id, dir, a}) => {
    ui.taskDate=localDate();render();return
  },
  'task-tomorrow': async ({b, e, id, dir, a}) => {
    ui.taskDate=addDays(localDate(),1);render();return
  },
  'add-task': async ({b, e, id, dir, a}) => {
    await addTask('taskInput',ui.taskDate);return
  },
  'add-task-dash': async ({b, e, id, dir, a}) => {
    await addTask('dashTaskInput',localDate());return
  },
  'toggle-task': async ({b, e, id, dir, a}) => {
    const x=state.tasks.find(r=>r.id===Number(id));await api('/api/tasks','POST',{id:Number(id),done:!x.done});await refreshTasks();return
  },
  'move-task': async ({b, e, id, dir, a}) => {
    await api('/api/tasks-move','POST',{id:Number(id),dir});await reloadRender();return
  },
  'edit-task': async ({b, e, id, dir, a}) => {
    taskModal(id);return
  },
  'remove-task': async ({b, e, id, dir, a}) => {
    await api('/api/tasks?id='+id,'DELETE');await reloadRender();return
  },
  'goto-tasks': async ({b, e, id, dir, a}) => {
    goToTasks(b.dataset.date);return
  },
  'goto-tasks-tomorrow': async ({b, e, id, dir, a}) => {
    e.preventDefault();goToTasks(b.dataset.date);return
  },
  'add-goal': async ({b, e, id, dir, a}) => {
    goalModal({list:b.dataset.list});return
  },
  'edit-goal': async ({b, e, id, dir, a}) => {
    goalModal({id});return
  },
  'toggle-goal': async ({b, e, id, dir, a}) => {
    const g=state.goals.find(r=>r.id===Number(id));await api('/api/goals','POST',{id:Number(id),done:!g.done,...(g.done?{progress:0}:{})});await reloadRender();return
  },
  'move-goal': async ({b, e, id, dir, a}) => {
    await api('/api/goals-move','POST',{id:Number(id),dir});await reloadRender();return
  },
  'remove-goal': async ({b, e, id, dir, a}) => {
    if(confirm(t('g.confirm.goal'))){await api('/api/goals?id='+id,'DELETE');await reloadRender()}return
  },
  'manage-lists': async ({b, e, id, dir, a}) => {
    manageListsModal();return
  },
  'add-list': async ({b, e, id, dir, a}) => {
    goalListModal();return
  },
  'edit-list': async ({b, e, id, dir, a}) => {
    goalListModal(id);return
  },
  'move-list': async ({b, e, id, dir, a}) => {
    await api('/api/goal-lists-move','POST',{id:Number(id),dir});await load();render();manageListsModal();return
  },
  'remove-list': async ({b, e, id, dir, a}) => {
    if(confirm(t('g.confirm.list'))){await api('/api/goal-lists?id='+id,'DELETE');if(ui.goalsTab===Number(id))ui.goalsTab='daily';await load();render();manageListsModal()}return
  },
});

onSubmit({
  'taskForm': async ({f, d, fid}) => {
    await api('/api/tasks','POST',{id:d.rid || undefined,text:d.text,task_date:d.task_date,status:d.status,priority:d.priority,milestone_id:d.milestone_id || null}); closeModal(); await refreshTasks();
  },
  'goalForm': async ({f, d, fid}) => {
    const body={title:d.title,note:d.note,due_date:d.due_date,progress:Number(d.progress||0)};if(d.rid)body.id=Number(d.rid);else body.list_id=Number(d.list_id);await api('/api/goals','POST',body);closeModal();await reloadRender();return
  },
  'goalListForm': async ({f, d, fid}) => {
    const fa_=lang()==='fa',body={name:fa_?d.name:(d.other_fa||''),name_en:fa_?(d.other_en||''):d.name};if(d.rid)body.id=Number(d.rid);await api('/api/goal-lists','POST',body);closeModal();await load();render();manageListsModal();return
  },
});

onInput(e => {
  const el = e.target;
  if (el.matches && el.matches('[data-goal-prog]')) { const b = el.parentElement.querySelector('b'); if (b) b.textContent = nf(el.value) + '%'; }
});
onChange(async e => {
  const el = e.target;
  if (el.id === 'taskDateInput') { ui.taskDate = el.value || localDate(); render(); }
  if (el.dataset && el.dataset.goalProg) {
    const v = Number(el.value);
    await api('/api/goals', 'POST', { id: Number(el.dataset.goalProg), progress: v, done: v >= 100 });
    await reloadRender();
  }
});
onKey(e => {
  if (e.key !== 'Enter' || !e.target.dataset || !e.target.dataset.enter) return;
  e.preventDefault();
  const a = e.target.dataset.enter;
  if (a === 'add-task') addTask('taskInput', ui.taskDate);
  if (a === 'add-task-dash') addTask('dashTaskInput', localDate());
});

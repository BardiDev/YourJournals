// <generated-imports>
import { onChange, onClick, onSubmit } from '../../core/actions.js';
import { api, load } from '../../core/api.js';
import { $, closeModal, toast } from '../../core/dom.js';
import { t } from '../../core/i18n.js';
import { reloadRender, render } from '../../core/render.js';
import { state, ui } from '../../core/state.js';
import { localDate } from '../../core/util.js';
import { calMove, marketVision, monthFirst } from '../../domain/calendar.js';
import { dayModal } from './grid.js';
import { eventModal } from './page.js';
import { f } from '../trades/newPosition.js';
// </generated-imports>

function moveMonth(direction, button) {
  calMove(direction);
  if (ui.page === 'calendar') {
    const now = new Date();
    const first = monthFirst(ui.calendarAnchor);
    ui.selectedDate = localDate(monthFirst(now).getTime() === first.getTime() ? now : first);
  }
  render();
  if (ui.page === 'calendar') $(`.calendar-page [data-action="${button.dataset.action}"]`)?.focus({ preventScroll: true });
}

onClick({
  'edit-event': ({id}) => eventModal(state.events.find(ev=>ev.id===Number(id))),
  'select-day': ({b}) => {
    ui.selectedDate = b.dataset.date;
    render();
    $('.calendar-page .calendar-cell.selected')?.focus({ preventScroll: true });
  },
  'cal-prev': ({b}) => moveMonth(-1, b),
  'cal-next': ({b}) => moveMonth(1, b),
  'cal-today': () => {
    ui.calendarAnchor = new Date();
    ui.selectedDate = localDate();
    render();
    $('.calendar-page [data-action="cal-today"]')?.focus({ preventScroll: true });
  },
  'add-event': async ({b, e, id, dir, a}) => {
    eventModal();return
  },
  'delete-event': async ({b, e, id, dir, a}) => {
    if(confirm(t('ev.confirm'))){await api('/api/events?id='+id,'DELETE');await reloadRender();toast(t('ev.deleted'))}return
  },
});

onSubmit({
  'eventForm': async ({f, d, fid}) => {
    if (d.remind_minutes!=='' && !d.event_time) {toast(t('desk.range'));f.event_time.focus();return;}
    await api('/api/events','POST',d);
    ui.selectedDate = d.event_date;
    if (ui.page === 'calendar') ui.calendarAnchor = new Date(`${d.event_date}T12:00:00`);
    closeModal();
    await reloadRender();
    toast(t('ev.saved'));
  },
});

onClick({
  'cal-day-open': async ({ b }) => { dayModal(b.dataset.date); },
  'set-vision': async ({ b }) => {
    const day = b.dataset.day, cur = marketVision(day)?.vision || '', next = cur === b.dataset.vision ? '' : b.dataset.vision;
    await api('/api/market-day', 'POST', { day, vision: next, note: marketVision(day)?.note || '' });
    await load(); render();
    if ($('#modalRoot').innerHTML) dayModal(day);
  },
});
onChange(async e => {
  const el = e.target;
  if (el.dataset && el.dataset.marketNote) {
    const day = el.dataset.marketNote;
    await api('/api/market-day', 'POST', { day, vision: marketVision(day)?.vision || '', note: el.value });
    await load();
    toast(t('c.saved'));
  }
});

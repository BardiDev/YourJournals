import { onClick, onSubmit, onChange } from '../../core/actions.js';
import { api } from '../../core/api.js';
import { pageHead, cardHead, toast, empty } from '../../core/dom.js';
import { fmtDate } from '../../core/format.js';
import { dateLocale, t, nf } from '../../core/i18n.js';
import { state, ui } from '../../core/state.js';
import { render, reloadRender } from '../../core/render.js';
import { esc, localDate } from '../../core/util.js';

const timerKey = 'daybook.timer.ends';
const sentKey = 'daybook.reminders.seen';
const pending = [];
let lastCheck = 0;
const clockText = date => date.toLocaleTimeString(dateLocale(), {hour:'2-digit',minute:'2-digit',hourCycle:'h23',numberingSystem:'latn'});
const clockDate = date => date.toLocaleDateString(dateLocale(), {dateStyle:'full',numberingSystem:'latn'});
const eventTime = event => new Date(event.event_date + 'T' + event.event_time);
const remaining = end => {
  const seconds = Math.max(0, Math.ceil((end - Date.now()) / 1000));
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
};
function showNext() {
  const box = document.querySelector('#alarmBanner');
  box.hidden = !pending.length;
  if (pending.length) box.innerHTML = `<strong>${esc(pending[0])}</strong> <button class="btn small" data-action="dismiss-alarm">${t('c.close')}</button>`;
}
function ring(message) {
  pending.push(message);
  showNext();
  if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
    try { new Notification('Daybook', {body:message}); } catch { /* In-app banner remains available. */ }
  }
}
function checkEvents(now) {
  let seen = {};
  try { seen = JSON.parse(localStorage.getItem(sentKey)) || {}; } catch { /* Fresh profile */ }
  let changed = false;
  for (const [k,v] of Object.entries(seen)) if (now - v > 86400000) {delete seen[k]; changed = true;}
  for (const ev of state.events) {
    if (ev.remind_minutes == null || !ev.event_time) continue;
    const time = eventTime(ev);
    const due = +time - ev.remind_minutes * 60000;
    const key = ev.id + '/' + due;
    if (!seen[key] && now >= due && now-due < 15*60000) {
      seen[key] = now; changed = true; ring(ev.title + ' · ' + clockText(time));
    }
  }
  if (changed) localStorage.setItem(sentKey, JSON.stringify(seen));
}
function tick() {
  const now = new Date();
  const text = clockText(now);
  for (const id of ['headerClock','timeClock']) {
    const el = document.getElementById(id);
    if (el && el.textContent !== text) {
      el.textContent = text;
      el.dateTime = text;
    }
  }
  const date = document.getElementById('clockDate');
  const today = localDate(now);
  if (date && date.dateTime !== today) {
    date.dateTime = today;
    date.textContent = clockDate(now);
  }
  const end = Number(localStorage.getItem(timerKey));
  if (end && +now >= end) {
    localStorage.removeItem(timerKey);
    ring(t('desk.ring'));
    if (ui.page==='time') render();
  } else if (end && document.querySelector('#remaining')) document.querySelector('#remaining').textContent=remaining(end);
  if (+now-lastCheck >= 5000) {lastCheck=+now;checkEvents(+now);}
}
export function startClock() { tick(); setInterval(tick,1000); }

function agendaEvent(event) {
  const time = event.event_time ? clockText(eventTime(event)) : t('cal.allday');
  const reminder = event.remind_minutes == null ? '' : event.remind_minutes > 0
    ? t('desk.before', {n: nf(event.remind_minutes)}) : t('desk.ontime');
  return `<li class="agenda-event">
    <div><strong><bdi>${esc(event.title)}</bdi></strong>
      <div class="agenda-when"><time datetime="${esc(event.event_date)}">${esc(fmtDate(event.event_date))}</time> · ${time}</div>
      ${reminder ? `<div class="agenda-reminder">${t('desk.remind')} · ${reminder}</div>` : ''}
    </div>
    <button class="btn small" data-action="edit-event" data-id="${event.id}">${t('desk.editEvent')}</button>
  </li>`;
}

export function renderTime() {
  const end = Number(localStorage.getItem(timerKey));
  const now = new Date(), today = localDate(now);
  const events = state.events.filter(e => e.event_date > today || (e.event_date === today && (!e.event_time || eventTime(e) >= now)));
  const localTime = clockText(now);
  return pageHead('', t('nav.time'), t('desk.notice'), `<button class="btn primary" data-action="add-event">＋ ${t('cal.event')}</button>`)+
   `<div class="time-grid">
     <section class="card time-panel">
       ${cardHead(t('desk.clock'))}
       <div><time id="timeClock" class="clock-face" datetime="${localTime}" dir="ltr">${localTime}</time></div>
       <time id="clockDate" class="clock-date" datetime="${today}">${clockDate(now)}</time>
     </section>
     <section class="card time-panel">
       ${cardHead(t('desk.focus'))}
       ${end ? `<div class="timer-running"><div><small>${t('desk.timerActive')}</small><div id="remaining" class="clock-face" role="timer" dir="ltr">${remaining(end)}</div></div>
       <button class="btn" data-action="stop-timer">${t('desk.stop')}</button></div>` :
       `<form id="timerForm"><label class="field">${t('desk.minutes')}<input name="minutes" type="number" min="1" max="1440" value="${esc(localStorage.getItem('daybook.timer.minutes') || 25)}" required></label><button class="btn primary" type="submit">${t('desk.start')}</button></form>`}
     </section>
   </div>
   <section class="card agenda-card">
     ${cardHead(t('desk.agenda'),nf(events.length))}
     ${events.length ? `<ul class="agenda-events">${events.map(agendaEvent).join('')}</ul>` : empty(t('desk.noevents'))}
     <div class="agenda-tools">
       <div class="actions"><button class="btn" data-action="allow-notify">${t('desk.notify')}</button><button class="btn" data-action="import-ical">${t('desk.ics')}</button><input id="icalFile" type="file" accept=".ics,text/calendar" hidden></div>
       <p class="tiny">${t('desk.icsnote')}</p>
     </div>
   </section>`;
}
onClick({
 'import-ical': () => document.querySelector('#icalFile').click(),
 'dismiss-alarm': () => {pending.shift();showNext();},
 'stop-timer': () => {localStorage.removeItem(timerKey);render();},
 'allow-notify': async () => {const granted = 'Notification' in window && await Notification.requestPermission()==='granted';toast(t(granted?'desk.allowed':'desk.denied'));}
});
onSubmit({timerForm: ({d}) => {
  const minutes=Number(d.minutes);
  if(!Number.isInteger(minutes)||minutes<1||minutes>1440) return;
  localStorage.setItem('daybook.timer.minutes', String(minutes));localStorage.setItem(timerKey,String(Date.now()+minutes*60000));render();
}});
onChange(async e => {
  if(e.target.id!=='icalFile') return;
  const file=e.target.files[0]; if(!file) return;
  try {
    if(file.size>2_000_000) throw Error(t('desk.filelimit'));
    const res=await api('/api/events/import','POST',{content:await file.text(),zone:Intl.DateTimeFormat().resolvedOptions().timeZone});
    await reloadRender(); toast(t('desk.imported',{n:nf(res.created),u:nf(res.updated),s:nf(res.skipped)}));
  } finally {e.target.value='';}
});

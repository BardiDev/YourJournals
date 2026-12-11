import { onClick, onEvent, onKey } from '../../core/actions.js';
import { closeModal } from '../../core/dom.js';
import { render, setPage } from '../../core/render.js';
import { state, ui } from '../../core/state.js';
import { esc, localDate } from '../../core/util.js';
import { CHARTS, pointDate } from '../../domain/charts.js';
import { setSelectedDate } from '../../domain/journal.js';
import { goToTasks } from '../goals/page.js';
import { showAnalyticsDay } from './page.js';

onClick({
  'analysis-range': ({ b }) => { ui.analyticsRange = b.dataset.range; ui.analyticsLimit = 30; render(); },
  'analysis-mode': ({ b }) => { ui.analyticsMode = b.dataset.mode; render(); },
  'mood-range': ({ b }) => { ui.moodRange = b.dataset.range; render(); },
  'analysis-more': () => { ui.analyticsLimit = (ui.analyticsLimit || 30) + 30; render(); },
  'analytics-day': ({ b }) => { showAnalyticsDay(b.dataset.date); },
  'analytics-journal': ({ b }) => { closeModal(); setSelectedDate(b.dataset.date); setPage('journal'); },
  'analytics-tasks': ({ b }) => { closeModal(); goToTasks(b.dataset.date); },
});

function hide(plot) {
  const box = plot.closest('.series-chart');
  box.querySelector('.chart-tip').hidden = true;
  box.querySelector('.chart-guide').hidden = true;
  box.querySelector('.chart-bullets').replaceChildren();
}

function inspect(plot, index) {
  const box = plot.closest('.series-chart'), model = CHARTS.get(box.dataset.chart);
  if (!model) return;
  const point = model.pts[index], px = model.x(point.t) / model.width * 100;
  const guide = box.querySelector('.chart-guide'), dots = box.querySelector('.chart-bullets');
  const tip = box.querySelector('.chart-tip'), button = box.querySelector('.chart-detail');
  guide.hidden = false; guide.style.left = px + '%';
  dots.innerHTML = model.series.filter(s => Number.isFinite(point[s.key])).map(s =>
    `<i style="left:${px}%;top:${model.y(point[s.key]) / model.height * 100}%;background:${s.color}"></i>`).join('');
  const when = pointDate(point, model.kind);
  tip.innerHTML = `<small>${esc(when)}</small>${model.readout(point)}`;
  tip.hidden = false;
  const tipX = Math.max(0, Math.min(plot.clientWidth - tip.offsetWidth, plot.clientWidth * px / 100 + 10));
  tip.style.left = tipX + 'px';
  plot.dataset.index = index; plot.setAttribute('aria-valuenow', index + 1);
  plot.setAttribute('aria-valuetext', model.money && state.settings.hide_balances === '1' ? when : tip.textContent);
  const target = model.details(point);
  button.hidden = !target;
  if (target) {
    button.dataset.action = target.action;
    if (target.id != null) button.dataset.id = target.id;
    if (target.date) button.dataset.date = target.date;
    button.textContent = target.label;
    button.setAttribute('aria-label', target.label + ' · ' + when);
  }
}

function nearest(pts, time) {
  let left = 0, right = pts.length;
  while (left < right) {
    const mid = Math.floor((left + right) / 2);
    if (pts[mid].t <= time) left = mid + 1;
    else right = mid;
  }
  if (left === 0) return 0;
  if (left === pts.length || time - pts[left - 1].t <= pts[left].t - time) return left - 1;
  return left;
}

function inspectPointer(e) {
  const plot = e.target.closest?.('.plot-area');
  if (!plot) return;
  const box = plot.closest('.series-chart'), model = CHARTS.get(box.dataset.chart);
  if (!model) return;
  const bounds = plot.getBoundingClientRect();
  const fraction = Math.max(0, Math.min(1, (e.clientX - bounds.left) / bounds.width));
  const time = model.start + fraction * (model.end - model.start);
  const i = nearest(model.pts, time);
  if (model.kind !== 'step' && model.pts[i].date !== localDate(new Date(time))) {
    // At narrow widths (several days per pixel), retain the nearest observation within the hit target.
    const distance = Math.abs(time - model.pts[i].t) / (model.end - model.start) * bounds.width;
    if (distance > 6) {
      hide(plot); box.querySelector('.chart-detail').hidden = true;
      return;
    }
  }
  inspect(plot, i);
}

onEvent('pointermove', inspectPointer);
onEvent('pointerdown', inspectPointer);
onEvent('pointerout', e => {
  const plot = e.target.closest?.('.plot-area');
  if (plot && !plot.contains(e.relatedTarget) && e.pointerType === 'mouse') hide(plot);
});
onEvent('focusin', e => {
  if (e.target.matches('.plot-area:focus-visible')) inspect(e.target, Number(e.target.dataset.index || 0));
});
onEvent('focusout', e => { if (e.target.matches('.plot-area')) hide(e.target); });
onKey(e => {
  const plot = e.target.closest?.('.plot-area');
  if (!plot) return;
  const box = plot.closest('.series-chart'), model = CHARTS.get(box.dataset.chart);
  if (!model) return;
  const last = model.pts.length - 1, index = Number(plot.dataset.index || 0);
  const next = { ArrowRight: index + 1, ArrowUp: index + 1, ArrowLeft: index - 1, ArrowDown: index - 1, Home: 0, End: last };
  if (Object.hasOwn(next, e.key)) {
    e.preventDefault(); inspect(plot, Math.max(0, Math.min(last, next[e.key])));
  } else if (e.key === 'Enter') {
    const detail = box.querySelector('.chart-detail');
    if (!detail.hidden) { e.preventDefault(); detail.click(); }
  } else if (e.key === 'Escape') hide(plot);
});


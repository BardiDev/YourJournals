/* Offline SVG plots. The SVG owns marks, while HTML axes keep their type size on narrow cards. */
import { empty } from '../core/dom.js';
import { fmtDate, fmtDateShort } from '../core/format.js';
import { dateLocale, nf, t } from '../core/i18n.js';
import { addDays, esc, localDate } from '../core/util.js';

export const CHARTS = new Map();
const width = 1000, height = 190;

export function niceTicks(min, max) {
  if (min === max) {
    const padding = Math.abs(min) * .02 || 1;
    min -= padding; max += padding;
  }
  const rough = (max - min) / 4, magnitude = 10 ** Math.floor(Math.log10(rough));
  const steps = [1, 2, 2.5, 5, 10].map(v => v * magnitude);
  const step = steps.reduce((nearest, n) => Math.abs(n - rough) < Math.abs(nearest - rough) ? n : nearest);
  const first = Math.floor(min / step), last = Math.ceil(max / step);
  const ticks = Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step);
  return { lo: first * step, hi: last * step, ticks };
}

function timeLabels(start, end, range) {
  const format = new Intl.DateTimeFormat(dateLocale(), range === '24H'
    ? { hour: '2-digit', minute: '2-digit' } : end - start > 240 * 864e5
      ? { month: 'short', year: '2-digit' } : { month: 'short', day: 'numeric' });
  const result = [];
  for (let i = 0; i <= 4; i++) {
    const label = format.format(start + (end - start) * i / 4);
    if (!result.some(tick => tick.label === label)) result.push({ x: i * 25, label });
  }
  return result.map(({ x, label }) => `<span style="left:${x}%" class="tick-x tick-${x}">${esc(label)}</span>`).join('');
}

function drawSeries(model, series) {
  const { pts, kind, x, y, start, end } = model;
  const column = series.key;
  if (kind === 'bars') {
    return pts.map(p => {
      const px = x(p.t), py = y(p[column]), zero = y(0);
      const w = Math.max(.9, Math.min(42, p.width / (end - start) * width * .75));
      return `<rect class="bar-r" x="${Math.max(0, px - w / 2)}" y="${Math.min(py, zero)}" width="${w}" height="${Math.max(1, Math.abs(zero - py))}" fill="var(--${p[column] < 0 ? 'coral' : p[column] > 0 ? 'sage' : 'muted'})"/>`;
    }).join('');
  }
  let path = '', prior = null;
  const dots = [];
  for (const p of pts) {
    const value = p[column];
    if (!Number.isFinite(value)) { prior = null; continue; }
    const px = x(p.t).toFixed(2), py = y(value).toFixed(2);
    const gap = kind === 'line' && prior && addDays(prior.date, 1) !== p.date;
    path += !prior || gap ? `M${px} ${py}` : kind === 'step' ? `H${px}V${py}` : `L${px} ${py}`;
    // A round zero-length stroke stays circular at any card width, including isolated observations.
    if (kind === 'line' || p.e && pts.length < 60) dots.push(`M${px} ${py}h0`);
    prior = p;
  }
  return `<path d="${path}" fill="none" stroke="${series.color}" stroke-width="2.1" ${series.dash ? `stroke-dasharray="${series.dash}"` : ''} vector-effect="non-scaling-stroke"/><path d="${dots.join('')}" fill="none" stroke="${series.color}" stroke-width="4" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`;
}

export function timelineChart(id, { pts, start, end, series, kind, range, title, fixed, money = false, details, readout, emptyText }) {
  let min = Infinity, max = -Infinity;
  for (const p of pts) for (const s of series) {
    const value = p[s.key];
    if (Number.isFinite(value)) { min = Math.min(min, value); max = Math.max(max, value); }
  }
  if (!Number.isFinite(min)) { CHARTS.delete(id); return empty(t('chart.empty'), emptyText || ''); }
  if (kind === 'bars') { min = Math.min(0, min); max = Math.max(0, max); }
  if (start === end) { start -= 432e5; end += 432e5; }
  const scale = fixed || niceTicks(min, max);
  const x = t => (t - start) / (end - start) * width;
  const y = v => (scale.hi - v) / (scale.hi - scale.lo) * height;
  const model = { pts, kind, x, y, width, height, start, end, series, readout, details, money, range };
  CHARTS.set(id, model);
  const axis = value => nf(value, { notation: Math.abs(value) >= 1e5 ? 'compact' : 'standard', maximumSignificantDigits: 5 });
  const grid = scale.ticks.map(v => `<line class="axis-rule ${v === 0 ? 'axis-zero' : ''}" x1="0" x2="${width}" y1="${y(v)}" y2="${y(v)}" vector-effect="non-scaling-stroke"/>`).join('');
  const labels = scale.ticks.map(v => `<span class="ylab" style="top:${y(v) / height * 100}%">${esc(axis(v))}</span>`).join('');
  const marks = series.map(s => drawSeries(model, s)).join('');
  return `<div class="series-chart ${money ? 'ichart' : 'score-chart'}" data-chart="${id}">
    <div class="chart-field"><div class="chart-y" aria-hidden="true">${labels}</div>
      <div class="plot-area" tabindex="0" role="slider" aria-label="${esc(title)}" aria-describedby="${id}-hint" aria-valuemin="1" aria-valuemax="${pts.length}" aria-valuenow="1" aria-valuetext="${esc(fmtDate(pts[0].date || localDate(new Date(pts[0].t))))}">
        <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true">${grid}${marks}</svg>
        <div class="chart-guide" hidden></div><div class="chart-bullets" aria-hidden="true"></div>
        <div class="${money ? 'itip ' : ''}chart-tip" dir="auto" hidden></div>
      </div>
      <div class="chart-x" aria-hidden="true">${timeLabels(start, end, range)}</div>
    </div>
    <div class="inspect-foot"><small id="${id}-hint">${t('ax.inspect')}</small><button type="button" class="btn small ghost chart-detail" hidden></button></div>
  </div>`;
}

export function pointDate(p, kind) {
  if (kind !== 'step' || p.e?.dateOnly) return fmtDate(p.date || localDate(new Date(p.t)));
  return new Date(p.t).toLocaleString(dateLocale(), { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function periodCaption(start, end) {
  const first = localDate(new Date(start)), last = localDate(new Date(end));
  return first === last ? fmtDate(last) : `${fmtDateShort(first)} – ${fmtDate(last)}`;
}


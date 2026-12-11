// @manual-imports
/* Central event registry.
 *
 * Features never call document.addEventListener themselves. They register small handlers here:
 *     onClick({'my-action': async ({b, e, id, dir, a}) => { ... }})     <button data-action="my-action" data-id="3">
 *     onSubmit({myForm: async ({f, d}) => { ... }})                      <form id="myForm"> (d = form values)
 *     onChange(e => ...), onInput(e => ...), onKey(e => ...)             generic listeners (return nothing)
 *     onSelectorClick('[data-rte]', e => ...)                           clicks on elements without data-action
 * Errors thrown by a handler are shown as a toast, so handlers can simply `await api(...)`. */
import { setPage } from './render.js';
import { closeModal, toast, trapModalFocus } from './dom.js';
import { t } from './i18n.js';

const clicks = {}, submits = {}, selectorClicks = [], changes = [], inputs = [], keys = [];

function merge(target, map, kind) {
  for (const k of Object.keys(map)) {
    if (target[k]) console.warn(`[actions] duplicate ${kind} handler: ${k}`);
    target[k] = map[k];
  }
}
export const onClick = map => merge(clicks, map, 'click');
export const onSubmit = map => merge(submits, map, 'submit');
export const onSelectorClick = (selector, fn) => selectorClicks.push([selector, fn]);
export const onChange = fn => changes.push(fn);
export const onInput = fn => inputs.push(fn);
export const onKey = fn => keys.push(fn);
/** Escape hatch for events that bubble poorly (e.g. <details> 'toggle'). */
export const onEvent = (type, fn, capture = false) => document.addEventListener(type, e => { try { fn(e); } catch (err) { console.error(err); } }, capture);

const guarded = fn => async (...args) => {
  try { await fn(...args); } catch (err) { toast(err.message || t('err.generic')); }
};

export function initActions() {
  document.addEventListener('click', guarded(async e => {
    const nav = e.target.closest('[data-page]');
    if (nav) { closeModal(); setPage(nav.dataset.page); return; }
    for (const [sel, fn] of selectorClicks) {
      const hit = e.target.closest(sel);
      if (hit) { if (await fn(e, hit) !== false) return; }
    }
    const b = e.target.closest('[data-action]');
    if (!b) return;
    const fn = clicks[b.dataset.action];
    if (fn) await fn({ b, e, id: b.dataset.id, dir: Number(b.dataset.dir || 0), a: b.dataset.action });
  }));
  document.addEventListener('submit', guarded(async e => {
    const f = e.target, fid = f.getAttribute('id');
    if (!fid || !submits[fid]) return;
    e.preventDefault();
    await submits[fid]({ f, fid, e, d: Object.fromEntries(new FormData(f).entries()) });
  }));
  document.addEventListener('input', guarded(async e => { for (const fn of inputs) await fn(e); }));
  document.addEventListener('change', guarded(async e => { for (const fn of changes) await fn(e); }));
  document.addEventListener('keydown', guarded(async e => {
    if (trapModalFocus(e)) return;
    if (e.key === 'Escape') closeModal();
    for (const fn of keys) await fn(e);
  }));
}

import { empty } from '../../core/dom.js';
import { plainT, nf, t } from '../../core/i18n.js';
import { esc } from '../../core/util.js';
import { activeTradeChecklist } from '../../domain/trades.js';

// Keep an unfinished pre-trade check in this tab, including across page reloads.
const storageKey = 'daybook.pretrade.draft';
let draft = {};
try { draft = JSON.parse(sessionStorage.getItem(storageKey)) || {}; } catch {}

export function positionChecklist(payload = {}) {
  if (Array.isArray(payload.checklist_snapshot)) return payload.checklist_snapshot;
  return activeTradeChecklist().map(({ key, label, options }) => {
    const answer = String(payload[key] ?? '');
    return { key, label, answer, confirmed: false, options: answer && !options.includes(answer) ? [...options, answer] : options };
  });
}

export function draftChecklist() {
  return positionChecklist().map(item => {
    const saved = draft[item.key], answer = typeof saved === 'string' ? saved : saved?.answer;
    return { ...item, answer: item.options.includes(answer) ? answer : '', confirmed: saved?.confirmed === true };
  });
}

export function storeDraft(items) {
  draft = Object.fromEntries(items.filter(item => item.answer || item.confirmed).map(item =>
    [item.key, { answer: item.answer, confirmed: item.confirmed === true }]));
  try { sessionStorage.setItem(storageKey, JSON.stringify(draft)); } catch {}
}

export function countLabel(items) {
  const confirmed = t('check.confirmedCount', { n: nf(items.filter(item => item.confirmed === true).length) });
  return confirmed + ' · ' + t('tm.answered', { a: nf(items.filter(item => item.answer).length), n: nf(items.length) });
}

export function checklistFields(items, controls = () => '') {
  return `<input type="hidden" name="checklist_snapshot" value="${esc(JSON.stringify(items))}">
    <span class="tiny" data-check-count aria-live="polite">${countLabel(items)}</span>
    ${items.length ? `<div class="checklist-grid">${items.map((item, index) => `<div class="check-card ${item.answer ? 'answered' : ''}">
      <strong>${esc(item.label)}</strong><div class="chips">${item.options.map(option => `<button class="choice ${item.answer === option ? 'selected' : ''}" type="button" aria-pressed="${item.answer === option}" data-action="choice" data-index="${index}" data-value="${esc(option)}">${esc(option)}</button>`).join('')}</div>
      <label class="inline-note"><input type="checkbox" data-entry-confirm="${index}" ${item.confirmed === true ? 'checked' : ''}> ${esc(plainT('check.confirmsEntry'))}</label>
      ${controls(item, index)}</div>`).join('')}</div>` : empty(t('tm.cl.empty'), t('tm.cl.empty2'))}`;
}

function updateChecklist(form, items) {
  form.elements.checklist_snapshot.value = JSON.stringify(items);
  form.querySelector('[data-check-count]').textContent = countLabel(items);
  if (form.id === 'pretradeDraft') storeDraft(items);
}

export function confirmEntry(input) {
  const items = JSON.parse(input.form.elements.checklist_snapshot.value);
  items[Number(input.dataset.entryConfirm)].confirmed = input.checked;
  updateChecklist(input.form, items);
}

export function chooseAnswer(button) {
  const form = button.closest('form'), field = form.elements.checklist_snapshot;
  const items = JSON.parse(field.value), item = items[Number(button.dataset.index)];
  item.answer = item.answer === button.dataset.value ? '' : button.dataset.value;
  const card = button.closest('.check-card');
  card.classList.toggle('answered', Boolean(item.answer));
  for (const choice of card.querySelectorAll('.choice')) {
    const selected = choice.dataset.value === item.answer;
    choice.classList.toggle('selected', selected);
    choice.setAttribute('aria-pressed', String(selected));
  }
  updateChecklist(form, items);
}

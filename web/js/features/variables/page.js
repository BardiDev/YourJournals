/* "Variables": every pick-list the app uses (pairs, strategies, vision, fees ...) in one place, all editable. */
// <generated-imports>
import { empty, openModal, pageHead } from '../../core/dom.js';
import { plainT, nf, t } from '../../core/i18n.js';
import { state, ui } from '../../core/state.js';
import { esc } from '../../core/util.js';
import { moodLib } from '../../domain/journal.js';
// </generated-imports>

/** kind ids must match daybook/defaults.py -> DEFAULT_VARIABLES. */
export const VARIABLE_KINDS = ['symbols', 'exchanges', 'vision', 'mental_states', 'strategies', 'order_types', 'exit_types', 'task_priorities', 'event_categories', 'timeframes', 'fee_rates', 'risks', 'mistakes', 'trackings'];
export const NUMERIC = new Set(['fee_rates', 'risks']);
export const isNumericKind = k => NUMERIC.has(k);
export const OTHER = [['feelings', 'var-feelings'], ['journal_sections', 'sec-edit'], ['habits', 'var-habits'], ['trade_checklist', 'goto-checklist-tool'], ['goal_lists', 'manage-lists'], ['milestones', 'manage-milestones'], ['market_balances', 'market-balances']];

export const variableRowsOf = kind => state.variableRows.filter(r => r.kind === kind).sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);

function variableCard(id, action, count, kind) {
  return `<button class="var-card" data-action="${action}" ${kind ? `data-kind="${kind}"` : ''}>
    <span class="var-card-title">${t('var.' + id + '.title')}</span>
    ${count !== null ? `<span class="var-card-count">${nf(count)}</span>` : ''}
    <span class="var-card-description">${t('var.' + id + '.desc')}</span>
    <span class="var-card-arrow" aria-hidden="true">‹</span>
  </button>`;
}

export function renderVariables() {
  const otherCounts = {
    feelings: moodLib().reduce((sum, group) => sum + group.tags.length, 0),
    trade_checklist: state.tradeChecklistItems.length,
    goal_lists: state.goalLists.length,
    milestones: state.milestones.length,
    habits: state.checklistItems.length
  };
  return `${pageHead('', t('nav.variables'), t('var.sub'))}
  <div class="var-grid">${VARIABLE_KINDS.map(kind => variableCard(kind, 'var-open', variableRowsOf(kind).length, kind)).join('')}</div>
  <section class="var-other" aria-labelledby="varOther"><h3 id="varOther">${t('var.other')}</h3>
    <div class="var-grid">${OTHER.map(([id, action]) => variableCard(id, action, otherCounts[id] ?? null)).join('')}</div>
  </section>`;
}

export function listHtml(kind) {
  const q = (ui.varQuery || '').trim().toLowerCase();
  const rows = variableRowsOf(kind).filter(r => r.label.toLowerCase().includes(q));
  if (!rows.length) return empty(t(q ? 'var.noResults' : 'var.empty'));
  return rows.map(r => ui.varEdit === r.id
    ? `<div class="var-row"><input id="varEdit" dir="auto" aria-label="${esc(plainT('c.edit') + ' · ' + r.label)}" maxlength="80" data-enter="var-save" data-id="${r.id}" value="${esc(r.label)}">
      <div class="chips"><button class="btn small primary" data-action="var-save" data-id="${r.id}">${t('c.save')}</button><button class="btn small ghost" data-action="var-cancel">${t('c.cancel')}</button></div></div>`
    : `<div class="var-row"><span class="var-label"><bdi>${esc(r.label)}</bdi></span><div class="chips">
      <button class="btn small ghost icon" aria-label="${esc(plainT('plan.up'))}" data-action="var-move" data-id="${r.id}" data-dir="-1">↑</button>
      <button class="btn small ghost icon" aria-label="${esc(plainT('plan.down'))}" data-action="var-move" data-id="${r.id}" data-dir="1">↓</button>
      <button class="btn small ghost icon" aria-label="${esc(plainT('c.edit'))}" data-action="var-edit" data-id="${r.id}">✎</button>
      <button class="btn small ghost icon" aria-label="${esc(plainT('c.delete'))}" data-action="var-del" data-id="${r.id}">×</button>
    </div></div>`).join('');
}
export function marketBalancesModal() {
  const field = (label, name) => `<label class="field">${t(label)}<input name="${name}" type="number" step="any" min="0" value="${esc(state.settings[name] ?? '')}"></label>`;
  openModal(esc(plainT('var.market_balances.title')), `<form id="marketBalances"><p class="inline-note">${t('var.market_balances.desc')}</p><div class="form-grid">
    ${field('market.futures', 'starting_balance')}${field('market.spot', 'spot_starting_balance')}</div>
    <div class="modal-actions"><button type="submit" class="btn primary">${t('c.save')}</button></div></form>`, true);
}
export function refreshVariableList() { const el = document.getElementById('varList'); if (el) el.innerHTML = listHtml(ui.varKind); }

export function variablesModal(kind, query = '') {
  ui.varKind = kind;
  ui.varEdit = null;
  ui.varQuery = query;
  const newLabel = esc(plainT(NUMERIC.has(kind) ? 'var.addnum' : 'var.add'));
  const searchLabel = esc(plainT('var.search'));
  openModal(`${t('var.' + kind + '.title')} <span class="tiny">· ${nf(variableRowsOf(kind).length)}</span>`, `<div class="var-editor">
  <p class="inline-note">${t('var.' + kind + '.desc')}</p>
  <div class="add-row"><input id="varNew" dir="auto" data-enter="var-add" maxlength="80" aria-label="${newLabel}" placeholder="${newLabel}" ${NUMERIC.has(kind) ? 'inputmode="decimal"' : ''}><button class="btn primary" data-action="var-add">＋ ${t('c.add')}</button></div>
  <input type="search" dir="auto" id="varSearch" class="inline-input" aria-label="${searchLabel}" placeholder="${searchLabel}" value="${esc(query)}">
  <div id="varList" class="var-list">${listHtml(kind)}</div>
  <p class="inline-note">${t(kind === 'task_priorities' ? 'var.taskPrioritiesNote' : 'var.note')}</p>
  <div class="modal-actions"><button class="btn ghost" data-action="var-reset">${t('var.reset')}</button><button class="btn" data-action="close-modal">${t('c.done')}</button></div></div>`);
}

/* ---------- feelings (mood tag groups) ---------- */
export function feelingsModal() {
  const lib = moodLib();
  openModal(esc(plainT('var.feelings.title')), `<p class="inline-note" style="margin-top:10px">${t('var.feelings.hint')}</p>
  ${lib.map((g, gi) => `<div class="form-section"><div class="split" style="margin-bottom:10px"><input class="inline-input" data-vf-group="${gi}" value="${esc(g.title)}" style="max-width:260px;font-weight:600"><button class="btn small danger" data-action="vf-del-group" data-g="${gi}">${t('c.delete')}</button></div><div class="chips">${g.tags.map(x => `<span class="mood-option editing">${esc(x)}<button class="tag-x" data-action="vf-del-tag" data-g="${gi}" data-tag="${esc(x)}">×</button></span>`).join('')}</div><div class="add-row" style="margin:10px 0 0"><input id="vfTag_${gi}" data-enter="vf-add-tag" data-g="${gi}" placeholder="${esc(plainT('j.tags.newph'))}"><button class="btn small" data-action="vf-add-tag" data-g="${gi}">＋</button></div></div>`).join('')}
  <div class="add-row"><input id="vfGroup" data-enter="vf-add-group" placeholder="${esc(plainT('var.group.add'))}"><button class="btn" data-action="vf-add-group">＋ ${t('c.add')}</button></div>
  <div class="modal-actions"><button class="btn ghost" data-action="vf-reset">${t('var.reset')}</button><button class="btn primary" data-action="close-modal">${t('c.done')}</button></div>`);
}

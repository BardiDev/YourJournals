// @manual-imports
import { $, toast } from "../../core/dom.js"; import { lang, latinDigits, plainT, t } from "../../core/i18n.js"; import { ui } from "../../core/state.js"; import { moodLib, saveMoodLib } from "../../domain/journal.js"; import { feelingsModal, isNumericKind, refreshVariableList, variablesModal } from "./page.js";
import { onChange, onClick, onInput, onKey, onSubmit } from '../../core/actions.js';
import { closeModal } from '../../core/dom.js';
import { marketBalancesModal } from './page.js';
import { api, saveSettings } from '../../core/api.js';
import { reloadRender, setPage } from '../../core/render.js';

const reopen = async kind => {
  const query = ui.varQuery;
  await reloadRender();
  variablesModal(kind, query);
  $('#varNew')?.focus();
};
function variableLabel(kind, label) {
  if (!isNumericKind(kind)) return label;
  const value = latinDigits(label).replace('٫', '.');
  const number = Number(value);
  const fee = kind === 'fee_rates';
  if (!/^\+?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value) || !Number.isFinite(number) || (!fee && number === 0)) {
    throw new Error(plainT(fee ? 'var.numeric.fee' : 'var.numeric'));
  }
  return String(number);
}

onClick({
  'market-balances': async () => { marketBalancesModal(); },
  'var-open': async ({ b }) => { variablesModal(b.dataset.kind); },
  'var-add': async () => {
    const kind = ui.varKind, el = $('#varNew'), v = (el.value || '').trim();
    if (!v) return;
    await api('/api/variables', 'POST', { kind, label: variableLabel(kind, v) });
    await reopen(kind);
  },
  'var-edit': async ({ id }) => { ui.varEdit = Number(id); refreshVariableList(); const el = $('#varEdit'); if (el) { el.focus(); el.select(); } },
  'var-cancel': async () => { ui.varEdit = null; refreshVariableList(); },
  'var-save': async ({ id }) => {
    const v = ($('#varEdit')?.value || '').trim();
    if (!v) return;
    await api('/api/variables', 'POST', { id: Number(id), label: variableLabel(ui.varKind, v) });
    await reopen(ui.varKind);
  },
  'var-del': async ({ id }) => { if (confirm(t('var.confirm.del'))) { await api('/api/variables?id=' + id, 'DELETE'); await reopen(ui.varKind); } },
  'var-move': async ({ id, dir }) => { await api('/api/variables-move', 'POST', { id: Number(id), dir }); await reopen(ui.varKind); },
  'var-reset': async () => { if (confirm(t('var.reset.confirm'))) { await api('/api/variables-reset', 'POST', { kind: ui.varKind }); await reopen(ui.varKind); } },
  'var-feelings': async () => { feelingsModal(); },
  'var-habits': async () => { ui.habitsOpen = true; setPage('journal'); },
  'vf-add-tag': async ({ b }) => {
    const gi = Number(b.dataset.g), v = ($(`#vfTag_${gi}`)?.value || '').trim(), lib = moodLib();
    if (!v || !lib[gi] || lib.some(g => g.tags.includes(v))) return;
    lib[gi].tags.push(v); await saveMoodLib(lib); feelingsModal();
  },
  'vf-del-tag': async ({ b }) => { const lib = moodLib(), g = lib[Number(b.dataset.g)]; if (g) { g.tags = g.tags.filter(x => x !== b.dataset.tag); await saveMoodLib(lib); feelingsModal(); } },
  'vf-del-group': async ({ b }) => { if (!confirm(t('j.tags.delgroup.confirm'))) return; const lib = moodLib(); lib.splice(Number(b.dataset.g), 1); await saveMoodLib(lib); feelingsModal(); },
  'vf-add-group': async () => { const v = ($('#vfGroup')?.value || '').trim(); if (!v) return; const lib = moodLib(); lib.push({ title: v, tags: [] }); await saveMoodLib(lib); feelingsModal(); },
  'vf-reset': async () => { if (confirm(t('var.reset.confirm'))) { await saveSettings({ ['mood_lib_' + lang()]: '' }); feelingsModal(); } },
});
onSubmit({ marketBalances: async ({ d }) => { await saveSettings(d); closeModal(); await reloadRender(); toast(t('set.saved')); } });
onInput(e => { if (e.target.id === 'varSearch') { ui.varQuery = e.target.value; refreshVariableList(); } });
onChange(async e => {
  const el = e.target;
  if (el.dataset && el.dataset.vfGroup !== undefined) { const lib = moodLib(), g = lib[Number(el.dataset.vfGroup)]; if (g && el.value.trim()) { g.title = el.value.trim(); await saveMoodLib(lib); } }
});
onKey(async e => {
  if (e.key !== 'Enter' || !e.target.dataset || !e.target.dataset.enter) return;
  const a = e.target.dataset.enter;
  if (!['var-add', 'var-save', 'vf-add-tag', 'vf-add-group'].includes(a)) return;
  e.preventDefault();
  const btn = document.querySelector(`[data-action="${a}"]` + (e.target.dataset.id ? `[data-id="${e.target.dataset.id}"]` : e.target.dataset.g ? `[data-g="${e.target.dataset.g}"]` : ''));
  if (btn) btn.click();
});

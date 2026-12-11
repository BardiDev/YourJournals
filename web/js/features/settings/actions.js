// <generated-imports>
import { onChange, onClick, onInput, onSubmit } from '../../core/actions.js';
import { api, load, saveSettings } from '../../core/api.js';
import { $, closeModal, toast } from '../../core/dom.js';
import { plainT, lang, loadOverrides, t, tDefault } from '../../core/i18n.js';
import { navConfig, reloadRender, render, updateChrome } from '../../core/render.js';
import { jsonSetting, state } from '../../core/state.js';
import { EDITABLE_TEXTS, navigationRows, openBitunixModal, setTextOverrides } from './page.js';
import { downloadBackup, readBackup } from './backup.js';
import { syncBitunix } from './sync.js';
import { appearanceDefaults, appearanceFields } from '../shell/appearance.js';
import { brandDefaults } from '../shell/branding.js';
// </generated-imports>
let navWrite = Promise.resolve();

function changeNavigation(change) {
  const write = navWrite.then(async () => {
    const config = navConfig();
    change(config);
    try {
      await saveSettings({nav_config: JSON.stringify(config)});
      updateChrome();
    } finally {
      const editor = $('#navEditor');
      if (editor) {
        const {navVis, id, dir, action} = document.activeElement?.dataset || {};
        const focus = navVis ? `[data-nav-vis="${navVis}"]` : action === 'nav-move'
          ? `[data-action="nav-move"][data-id="${id}"][data-dir="${dir}"]` : '';
        editor.innerHTML = navigationRows();
        if (focus) editor.querySelector(focus)?.focus({preventScroll:true});
      }
    }
  });
  navWrite = write.catch(() => {});
  return write;
}

onClick({
  'settings-jump': ({id}) => document.getElementById(id)?.scrollIntoView(),
  'reset-appearance': async () => {
    await saveSettings({...appearanceDefaults,...brandDefaults});
    const panel = $('#appearanceSettings');
    if (panel) panel.outerHTML = appearanceFields();
    updateChrome();
    toast(t('set.saved'));
  },
  'bitunix-sync': async ({b, e, id, dir, a}) => {
    openBitunixModal();return
  },
  'sync-now': async ({b, e, id, dir, a}) => {
    await syncBitunix({apiKey:'',apiSecret:'',save:true,historyDays:90});return
  },
  'sync-quick': async ({b, e, id, dir, a}) => {
    if(state.settings.bitunix_ready==='1')await syncBitunix({apiKey:'',apiSecret:'',save:true,historyDays:30});else openBitunixModal();return
  },
  'nav-move': ({id, dir}) => changeNavigation(config => {
    const from = config.findIndex(page => page.id === id), to = from + dir;
    if (from >= 0 && to >= 0 && to < config.length) [config[from], config[to]] = [config[to], config[from]];
  }),
  'texts-reset': async ({b, e, id, dir, a}) => {
    if(confirm(t('set.texts.confirm'))){const cur=jsonSetting('text_overrides',{});delete cur[lang()];await saveSettings({text_overrides:JSON.stringify(cur)});loadOverrides();render()}return
  },
  'backup': async ({b, e, id, dir, a}) => {
    downloadBackup(await api('/api/backup'));toast(t('set.backup.done'));return
  },
  'restore': async ({b, e, id, dir, a}) => {
    $('#restoreFile').click();return
  },
});

onSubmit({
  'settingsForm': async ({f, d, fid}) => {
    d.auto_sync=f.auto_sync.checked?'1':'0';await api('/api/settings','POST',d);await reloadRender();toast(t('set.saved'));return
  },
  'textsForm': async ({f, d, fid}) => {
    const up={};EDITABLE_TEXTS.forEach(k=>{if(d[k]===undefined)return;const v=d[k].trim();up[k]=(v===''||v===tDefault(k))?'':v});await setTextOverrides(up);render();toast(t('set.saved'));return
  },
  'bitunixForm': async ({f, d, fid}) => {
    const btn=f.querySelector('button[type="submit"]');btn.disabled=true;btn.textContent=plainT('bx.reading');try{await syncBitunix({apiKey:d.apiKey||'',apiSecret:d.apiSecret||'',save:true,confirmSameFuturesAccount:!!f.elements.confirmSameFuturesAccount?.checked,historyDays:Number(d.historyDays||0)});closeModal()}catch(err){btn.disabled=false;btn.textContent=plainT('bx.retry');await load();toast(err.message)}return
  },
});

onChange(async e => {
  const el = e.target;
  if (el.dataset?.navVis) {
    const {navVis} = el.dataset, hidden = !el.checked;
    await changeNavigation(config => {
      const page = config.find(item => item.id === navVis);
      if (page) page.hidden = hidden;
    });
  }
  if (el.id === 'restoreFile') {
    const file = el.files[0];
    if (!file) return;
    try {
      await readBackup(file);
    } catch (err) { toast(t('set.restore.bad') + ' ' + err.message); } finally { el.value = ''; }
  }
});

onInput(e => {
  if (e.target.name !== 'apiKey' || e.target.form?.id !== 'bitunixForm') return;
  const row = e.target.form.querySelector('#sameFuturesAccount');
  if (row) row.hidden = state.settings.bitunix_ready === '1' && !e.target.value.trim();
});

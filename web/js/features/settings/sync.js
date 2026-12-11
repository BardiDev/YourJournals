// @manual-imports
/* Exchange sync from the browser's point of view.
 * The server syncs by itself on a schedule; the browser only (a) triggers manual syncs and
 * (b) polls a tiny status endpoint, reloading data when the server's revision changed. */
import { api, load } from '../../core/api.js';
import { render, updateSyncPill } from '../../core/render.js';
import { state, ui } from '../../core/state.js';
import { t, nf } from '../../core/i18n.js';
import { toast, $ } from '../../core/dom.js';

export async function syncBitunix(body, { quiet = false } = {}) {
  ui.syncing = true; updateSyncPill();
  try {
    const res = await api(body.apiKey || body.apiSecret ? '/api/bitunix/sync' : '/api/sync-now', 'POST', body);
    ui.warnings = res.warnings || [];
    await load(); render();
    if (!quiet) {
      let m = t('sync.done', { c: nf(res.created), u: nf(res.updated), o: nf(res.open) });
      if (res.sl_recovered) m += ' · ' + t('sync.slrec', { n: nf(res.sl_recovered) });
      toast(m);
    }
    if (ui.warnings.length) setTimeout(() => toast('⚠ ' + ui.warnings[0]), quiet ? 0 : 3600);
    return res;
  } finally { ui.syncing = false; updateSyncPill(); }
}

const idle = () => document.visibilityState === 'visible' && !$('#modalRoot').innerHTML && !document.querySelector('form[data-dirty]') && !document.activeElement?.matches('input,textarea,select');

async function poll() {
  try {
    const st = await api('/api/sync-status');
    const changed = st.rev !== state.rev;
    state.syncStatus = st;
    if (changed && idle()) { await load(); render(); } else updateSyncPill();
  } catch { /* server restarting: try again next tick */ }
}

export function startSyncPolling() {
  document.addEventListener('input',e=>{if(e.target.form)e.target.form.dataset.dirty='1';});
  poll();
  setInterval(() => { if (document.visibilityState === 'visible') poll(); }, 20000);
}

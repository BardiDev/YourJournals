import { onChange, onClick, onSubmit } from '../../core/actions.js';
import { api } from '../../core/api.js';
import { closeModal, toast } from '../../core/dom.js';
import { t } from '../../core/i18n.js';
import { reloadRender, render } from '../../core/render.js';
import { ui } from '../../core/state.js';
import { openSpotConnect, pageSpotRecords, selectSpotKind } from './spot.js';

async function syncSpot(body, button, modal=false) {
  if (button.disabled) return;
  button.disabled = true;
  try {
    const result = await api('/api/bitunix/spot-sync','POST',body);
    if (modal) closeModal();
    await reloadRender();
    toast(t(result.partial ? 'spot.partial' : result.ok === false ? 'spot.failed' : 'spot.synced'));
  } catch (error) {
    await reloadRender();
    throw error;
  } finally { button.disabled = false; }
}

onClick({
  'spot-connect': async () => { openSpotConnect(); },
  'spot-refresh': async ({b}) => { await syncSpot({},b); },
  'spot-open-records': async () => { ui.tradesTab='spotrecords'; selectSpotKind('balances'); render(); },
  'spot-kind': async ({b}) => { selectSpotKind(b.dataset.kind); render(); },
  'spot-page': async ({dir}) => { pageSpotRecords(dir); render(); },
});
onChange(e => {
  if (e.target.name === 'keySource') e.target.form.querySelector('#spotKeyFields').hidden = e.target.value !== 'separate';
});
onSubmit({
  spotConnect: async ({ f,d }) => {
    const body = {};
    if (d.keySource === 'separate') {
      if (!d.apiKey.trim() || !d.apiSecret.trim()) throw new Error(t('spot.needKeys'));
      body.apiKey = d.apiKey.trim(); body.apiSecret = d.apiSecret.trim();
    } else if (d.keySource === 'futures') body.useFutures = true;
    await syncSpot(body, f.querySelector('[type=submit]'),true);
  },
  spotOptions: async ({f,d}) => {
    await api('/api/bitunix/spot-options','POST',{pairs:d.pairs,historyDays:Number(d.historyDays),auto:f.elements.auto.checked});
    await reloadRender(); toast(t('set.saved'));
  },
});

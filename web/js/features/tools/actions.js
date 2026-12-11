// <generated-imports>
import { onClick, onInput, onSubmit } from '../../core/actions.js';
import { api } from '../../core/api.js';
import { closeModal, toast } from '../../core/dom.js';
import { t } from '../../core/i18n.js';
import { reloadRender, render } from '../../core/render.js';
import { ui } from '../../core/state.js';
import { runSizeCalc, tclModal } from './page.js';
import { storeDraft } from '../trades/checklist.js';
// </generated-imports>
onClick({
  'clear-check-draft': async () => { storeDraft([]); render(); },
  'tools-tab': async ({b, e, id, dir, a}) => {
    ui.toolsTab=b.dataset.tab;render();return
  },
  'add-tcl': async ({b, e, id, dir, a}) => {
    tclModal();return
  },
  'edit-tcl': async ({b, e, id, dir, a}) => {
    tclModal(id);return
  },
  'move-tcl': async ({b, e, id, dir, a}) => {
    await api('/api/trade-checklist-move','POST',{id:Number(id),dir});await reloadRender();return
  },
  'remove-tcl': async ({b, e, id, dir, a}) => {
    if(confirm(t('tcl.confirm'))){await api('/api/trade-checklist?id='+id,'DELETE');await reloadRender()}return
  },
});

onSubmit({
  'tclForm': async ({f, d, fid}) => {
    await api('/api/trade-checklist','POST',{id:d.rid||undefined,label:d.label,options:d.options});closeModal();await reloadRender();toast(t('tcl.saved'));return
  },
});

onInput(e => { const f = e.target.closest && e.target.closest('#sizeCalc'); if (f) runSizeCalc(f); });

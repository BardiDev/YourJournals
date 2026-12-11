// <generated-imports>
import { onClick, onSubmit } from '../../core/actions.js';
import { api } from '../../core/api.js';
import { closeModal, toast } from '../../core/dom.js';
import { t } from '../../core/i18n.js';
import { reloadRender, render } from '../../core/render.js';
import { state, ui } from '../../core/state.js';
import { ruleModal } from './page.js';
// </generated-imports>
onClick({
  'rules-tab': async ({b, e, id, dir, a}) => {
    ui.rulesTab=b.dataset.tab;render();return
  },
  'add-rule': async ({b, e, id, dir, a}) => {
    ruleModal({cat:b.dataset.cat});return
  },
  'add-clause': async ({b, e, id, dir, a}) => {
    ruleModal({parent:b.dataset.parent});return
  },
  'edit-rule': async ({b, e, id, dir, a}) => {
    ruleModal({id});return
  },
  'move-rule': async ({b, e, id, dir, a}) => {
    await api('/api/rules-move','POST',{id:Number(id),dir});await reloadRender();return
  },
  'remove-rule': async ({b, e, id, dir, a}) => {
    const r=state.rules.find(x=>x.id===Number(id));if(confirm(r&&r.kind==='band'?t('r.confirm.band'):t('r.confirm.clause'))){await api('/api/rules?id='+id,'DELETE');await reloadRender()}return
  },
});

onSubmit({
  'ruleForm': async ({f, d, fid}) => {
    await api('/api/rules','POST',{id:d.rid||undefined,category:d.category,parent_id:d.parent_id||undefined,kind:d.kind,title:d.title||'',body:d.body||''});closeModal();await reloadRender();toast(t('c.saved'));return
  },
});

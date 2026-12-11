// <generated-imports>
import { onClick, onSubmit } from '../../core/actions.js';
import { saveSettings } from '../../core/api.js';
import { closeModal } from '../../core/dom.js';
import { money } from '../../core/format.js';
import { lang } from '../../core/i18n.js';
import { updateChrome } from '../../core/render.js';
import { state } from '../../core/state.js';
import { moreMenu, setLang } from '../settings/page.js';
// </generated-imports>
onClick({
  'toggle-sidebar': async () => {await saveSettings({sidebar_closed:state.settings.sidebar_closed==='1'?'0':'1'});updateChrome();},
  'more-menu': async ({b, e, id, dir, a}) => {
    moreMenu();return
  },
  'toggle-eye': async ({b, e, id, dir, a}) => {
    const v=state.settings.hide_balances==='1'?'0':'1';await saveSettings({hide_balances:v});document.body.classList.toggle('hide-money',v==='1');updateChrome();return
  },
  'toggle-lang': async ({b, e, id, dir, a}) => {
    await setLang(a==='set-lang'?b.dataset.lang:(lang()==='fa'?'en':'fa'));return
  },
  'set-lang': async ({b, e, id, dir, a}) => {
    await setLang(a==='set-lang'?b.dataset.lang:(lang()==='fa'?'en':'fa'));return
  },
  'close-modal': async ({b, e, id, dir, a}) => {
    closeModal();return
  },
  'backdrop': async ({b, e, id, dir, a}) => {
    if(e.target===b)closeModal();return
  },
});

onSubmit({

});

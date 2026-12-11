// <generated-imports>
import { onClick, onSubmit } from '../../core/actions.js';
import { saveSettings } from '../../core/api.js';
import { $, closeModal } from '../../core/dom.js';
import { t, tDefault } from '../../core/i18n.js';
import { render, setPage } from '../../core/render.js';
import { ui } from '../../core/state.js';
import { esc, localDate } from '../../core/util.js';
import { SIZES, heroModal, mutateLayout } from './page.js';
import { setTextOverrides } from '../settings/page.js';
// </generated-imports>
onClick({
  'dash-edit': async ({b, e, id, dir, a}) => {
    ui.dashEdit=true;if(ui.page!=='home')setPage('home');else render();return
  },
  'dash-edit-go': async ({b, e, id, dir, a}) => {
    ui.dashEdit=true;if(ui.page!=='home')setPage('home');else render();return
  },
  'dash-done': async ({b, e, id, dir, a}) => {
    ui.dashEdit=false;render();return
  },
  'dash-reset': async ({b, e, id, dir, a}) => {
    if(confirm(t('dash.reset.confirm'))){await saveSettings({dash_layout:''});render()}return
  },
  'w-move': async ({b, e, id, dir, a}) => {
    await mutateLayout(lay=>{const i=lay.findIndex(x=>x.id===b.dataset.w);let j=i+dir;while(j>=0&&j<lay.length&&lay[j].hidden)j+=dir;if(j>=0&&j<lay.length)[lay[i],lay[j]]=[lay[j],lay[i]]});return
  },
  'w-size': async ({b, e, id, dir, a}) => {
    await mutateLayout(lay=>{const x=lay.find(y=>y.id===b.dataset.w);x.size=SIZES[(SIZES.indexOf(x.size)+1)%SIZES.length]});return
  },
  'w-hide': async ({b, e, id, dir, a}) => {
    await mutateLayout(lay=>{lay.find(y=>y.id===b.dataset.w).hidden=true});return
  },
  'w-show': async ({b, e, id, dir, a}) => {
    await mutateLayout(lay=>{const i=lay.findIndex(y=>y.id===b.dataset.w),[x]=lay.splice(i,1);x.hidden=false;lay.push(x)});return
  },
  'w-edit-text': async ({b, e, id, dir, a}) => {
    heroModal();return
  },
  'hero-reset': async ({b, e, id, dir, a}) => {
    await setTextOverrides({'hero.title':'','hero.accent':'','hero.sub':''});closeModal();render();return
  },
  'goto-goals': async ({b, e, id, dir, a}) => {
    ui.goalsTab='daily';ui.taskDate=localDate();setPage('goals');return
  },
});

onSubmit({
  'heroForm': async ({f, d, fid}) => {
    await setTextOverrides({'hero.title':d.title.trim()===tDefault('hero.title')?'':d.title.trim(),'hero.accent':d.accent.trim()===tDefault('hero.accent')?'':d.accent.trim(),'hero.sub':d.sub.trim()===tDefault('hero.sub')?'':d.sub.trim()});closeModal();render();return
  },
});

onClick({
  'chart-range': async ({ b }) => { ui.chartRange = b.dataset.range; render(); },
  'chart-mode': async ({ b }) => { ui.chartMode = b.dataset.mode; render(); },
});

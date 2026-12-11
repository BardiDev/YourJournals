// @manual-imports
/* Entry point: wire pages and event handlers together, then boot. */
import { inspectAccess, watchAccess } from './core/access.js';
import { initActions } from './core/actions.js';
import { registerPage, startupPage } from './core/render.js';
import { plainT, applyLang } from './core/i18n.js';
import { load } from './core/api.js';
import { render } from './core/render.js';
import { esc } from './core/util.js';
import { $ } from './core/dom.js';
import { ui } from './core/state.js';
import { t } from './core/i18n.js';
import { startSyncPolling } from './features/settings/sync.js';

import { renderHome } from './features/dashboard/page.js';
import { renderJournal, renderJournalArchiveList } from './features/journal/page.js';
import { renderNotes, mountNotes } from './features/notes/page.js';
import { renderGoals } from './features/goals/page.js';
import { renderTrades, renderTableIntoView } from './features/trades/page.js';
import { renderCalendar } from './features/calendar/page.js';
import { renderRules } from './features/rules/page.js';
import { renderTools, runSizeCalc } from './features/tools/page.js';
import { renderSettings } from './features/settings/page.js';
import { renderVariables } from './features/variables/page.js';

import { renderAnalytics } from './features/analytics/page.js';
import './features/analytics/actions.js';
import { renderTime, startClock } from './features/time/page.js';
import { applySavedAppearance } from './features/shell/appearance.js';
import './features/shell/actions.js';
import './features/shell/pageSearch.js';
import './features/dashboard/actions.js';
import './features/journal/actions.js';
import './features/goals/actions.js';
import './features/trades/actions.js';
import './features/calendar/actions.js';
import './features/tools/actions.js';
import './features/rules/actions.js';
import './features/settings/actions.js';
import './features/variables/actions.js';

registerPage('analytics',renderAnalytics);
registerPage('time', renderTime);
registerPage('home', renderHome);
registerPage('journal', renderJournal, renderJournalArchiveList);
registerPage('notes', renderNotes, mountNotes);
registerPage('goals', renderGoals);
registerPage('trades', renderTrades, renderTableIntoView);
registerPage('calendar', renderCalendar);
registerPage('rules', renderRules);
registerPage('tools', renderTools, () => { const sc = $('#sizeCalc'); if (sc) runSizeCalc(sc); });
registerPage('variables', renderVariables);
registerPage('settings', renderSettings);

async function boot() {
  applyLang();
  applySavedAppearance();
  initActions();
  try { watchAccess(); if(!await inspectAccess())return; await load(); ui.page=startupPage(); render(); startClock(); startSyncPolling(); }
  catch (err) { $('#view').innerHTML = `<div class="card"><b>${esc(plainT('err.db'))}</b><p class="tiny">${esc(err.message)}</p><p class="tiny">${esc(plainT('err.db2'))}</p></div>`; }
}
boot();

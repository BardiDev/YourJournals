import { onChange } from '../../core/actions.js';
import { plainT, t } from '../../core/i18n.js';
import { PAGE_IDS, state } from '../../core/state.js';
import { esc } from '../../core/util.js';
import { brandFields } from './branding.js';

export const appearanceDefaults = {
  theme: 'dark', accent: 'copper', accent_custom: '#dca078',
  density: 'normal', ui_size: 'normal', note_size: 'normal', reading_width: 'normal',
  motion: 'system', sidebar_closed: '0',
  ui_font: 'default', ui_font_custom: '', note_font: 'default', note_font_custom: '',
};
const fonts = {
  default: ['desk.fontDefault', ''],
  vazir: ['desk.fontVazir', 'var(--font-vazir)'],
  system: ['desk.fontSystem', 'var(--font-system)'],
  tahoma: ['desk.fontTahoma', 'var(--font-tahoma)'],
  book: ['desk.fontBook', 'var(--font-book)'],
  custom: ['desk.fontCustom', ''],
};
const paletteQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: light)') : null;
const previewKey = 'daybook.appearance';

function readChoice(value, choices, fallback) {
  return choices.includes(value) ? value : fallback;
}
function applyFont(root, selected, customName, property) {
  const clean = String(customName || '').trim();
  const custom = selected === 'custom' && /^[\p{L}\p{M}\p{N} ._-]{1,72}$/u.test(clean);
  const stack = custom ? `"${clean}",var(--font-vazir)` : fonts[selected]?.[1];
  if (stack) root.style.setProperty(property, stack);
  else root.style.removeProperty(property);
}

const rgb = hex => [1,3,5].map(i => parseInt(hex.slice(i,i+2),16));
function luminance(color) {
  const linear = color.map(channel => {
    const value = channel / 255;
    return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
  });
  return linear[0] * .2126 + linear[1] * .7152 + linear[2] * .0722;
}
function contrast(a, b) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x,y) + .05) / (Math.min(x,y) + .05);
}
export function accentColors(hex, theme) {
  const fill = rgb(hex);
  const white = [255,255,255], black = [0,0,0];
  const base = rgb(theme === 'dark' ? '#3b4446' : theme === 'read' ? '#dfd3bb' : '#d8e0da');
  const toward = theme === 'dark' ? white : black;
  let ink = fill;
  for (let step = 1; step <= 20 && contrast(ink, base) < 4.5; step++) {
    ink = fill.map((channel, i) => Math.round(channel + (toward[i] - channel) * step / 20));
  }
  return {
    '--copper': `rgb(${ink.join(',')})`,
    '--copper2': `rgb(${ink.join(',')})`,
    '--accent-fill': hex,
    '--accent-ink': contrast(fill, white) >= contrast(fill, black) ? '#fff' : '#000',
  };
}

function applyAccent(root, type, custom) {
  const colors = {
    dark: { sage: '#91c6ae', blue: '#9ac0cf', rose: '#d9acbf' },
    light: { sage: '#306b54', blue: '#33667b', rose: '#8b4d68' },
    read: { sage: '#38654c', blue: '#335c74', rose: '#83516a' },
  };
  const hex = type === 'custom' && /^#[\da-f]{6}$/i.test(custom) ? custom : colors[root.dataset.theme][type];
  const props = typeof hex === 'string' ? accentColors(hex, root.dataset.theme) : {};
  for (const key of ['--copper','--copper2','--accent-fill','--accent-ink']) {
    if (props[key]) root.style.setProperty(key, props[key]);
    else root.style.removeProperty(key);
  }
  root.dataset.accent = readChoice(type, ['copper','sage','blue','rose','custom'], 'copper');
}

export function applyVisual(settings) {
  const root = document.documentElement;
  const theme = readChoice(settings.theme, ['dark','light','read','system'], 'dark');
  root.dataset.theme = theme === 'system' ? paletteQuery?.matches ? 'light' : 'dark' : theme;
  root.dataset.type = readChoice(settings.note_size, ['compact','normal','big'], 'normal');
  root.dataset.density = readChoice(settings.density, ['compact','normal','spacious'], 'normal');
  root.dataset.uiSize = readChoice(settings.ui_size, ['small','normal','large'], 'normal');
  root.dataset.reading = readChoice(settings.reading_width, ['narrow','normal','wide'], 'normal');
  root.dataset.motion = settings.motion === 'still' ? 'still' : 'system';
  applyAccent(root, settings.accent, settings.accent_custom);
  applyFont(root, settings.ui_font, settings.ui_font_custom, '--font');
  applyFont(root, settings.note_font, settings.note_font_custom, '--writing-font');
  root.classList.toggle('sidebar-closed', settings.sidebar_closed === '1');
}

function savedVisual() {
  try { return JSON.parse(localStorage.getItem(previewKey)) || {}; }
  catch { return {}; }
}
export function applySavedAppearance() { applyVisual(savedVisual()); }
paletteQuery?.addEventListener('change', () => applyVisual(document.querySelector('#view') ? state.settings : savedVisual()));

export function applyAppearance() {
  applyVisual(state.settings);
  try {
    const visual = Object.fromEntries(Object.keys(appearanceDefaults).map(key => [key, state.settings[key] ?? appearanceDefaults[key]]));
    const serialized = JSON.stringify(visual);
    if (localStorage.getItem(previewKey) !== serialized) localStorage.setItem(previewKey, serialized);
  } catch { /* The active workspace still has the appearance settings. */ }
  const toggle = document.querySelector('#sidebarToggle');
  toggle.title = plainT('desk.side');
  toggle.setAttribute('aria-label', toggle.title);
  toggle.setAttribute('aria-expanded', String(state.settings.sidebar_closed !== '1'));
  document.querySelector('.clock-link').title = plainT('nav.time');
}

function options(name, entries, fallback = appearanceDefaults[name]) {
  const current = state.settings[name] ?? fallback;
  return entries.map(([value, key]) => `<option value="${value}" ${value === current ? 'selected' : ''}>${t(key)}</option>`).join('');
}
function select(name, label, entries) {
  const list = entries.map(value => Array.isArray(value) ? value : [value,'desk.' + value]);
  return `<label class="field">${t(label)}<select name="${name}">${options(name,list)}</select></label>`;
}
function fontChoice(name, label) {
  const current = state.settings[name] || 'default';
  return `<div>
    <label class="field">${t(label)}<select name="${name}" data-font-choice>${options(name,Object.entries(fonts).map(([v,[k]]) => [v,k]))}</select></label>
    <label class="field" data-font-custom ${current !== 'custom' ? 'hidden' : ''}>${t('desk.fontCustomName')}
      <input name="${name}_custom" type="text" dir="auto" maxlength="72" value="${esc(state.settings[name + '_custom'] || '')}" placeholder="Segoe UI"></label>
  </div>`;
}

export function appearanceFields() {
  const custom = state.settings.accent_custom || appearanceDefaults.accent_custom;
  return `<div class="appearance-panel" id="appearanceSettings" data-settings-section>
    <h4>${t('desk.theme')}</h4><p class="tiny">${t('desk.sharedAppearance')}</p>
    <div class="form-grid">
      ${select('theme','desk.mode',['dark','light','read','system'])}
      ${select('accent','desk.accent',['copper','sage','blue','rose','custom'])}
      <label class="field" data-accent-custom ${state.settings.accent === 'custom' ? '' : 'hidden'}>${t('desk.pickColor')}
        <input type="color" name="accent_custom" value="${esc(custom)}"></label>
      ${select('density','desk.density',['compact','normal','spacious'])}
      ${select('ui_size','desk.uiSize',['small','normal','large'])}
      ${select('note_size','desk.type',['compact','normal','big'])}
      ${select('reading_width','desk.readingWidth',['narrow','normal','wide'])}
      ${select('motion','desk.motion',['system','still'])}
      ${select('sidebar_closed','desk.side',[['0','desk.expanded'],['1','desk.collapsed']])}
    </div>
    <div class="typography-fields">
      <div class="form-grid">${fontChoice('ui_font', 'desk.appFont')}${fontChoice('note_font', 'desk.writingFont')}</div>
      <span class="font-preview">${t('desk.fontSample')}</span>
    </div>
    ${brandFields()}
    <button class="btn small ghost" type="button" data-action="reset-appearance">${t('desk.resetAppearance')}</button>
  </div>`;
}

export function navigationPreferences() {
  return `<div class="form-grid">
    <label class="field">${t('desk.startPage')}<select name="startup_page">${options('startup_page',PAGE_IDS.map(id => [id, 'nav.' + id]),'home')}</select></label>
    <label class="field">${t('desk.mobileOrder')}<select name="mobile_order">${options('mobile_order',[['standard','desk.standardOrder'],['sidebar','desk.sidebarOrder']],'standard')}</select></label>
  </div>`;
}

onChange(event => {
  const select = event.target;
  if (select.matches('[data-font-choice]')) {
    select.closest('div').querySelector('[data-font-custom]').hidden = select.value !== 'custom';
  } else if (select.matches('#settingsForm [name=accent]')) {
    select.form.querySelector('[data-accent-custom]').hidden = select.value !== 'custom';
  }
});


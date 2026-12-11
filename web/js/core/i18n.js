/* Language, translations, and display formatting. Persian copy keeps Latin digits. */
import { esc } from './util.js';
import { state } from './state.js';
import { I18N } from '../locales/index.js';

export let TX = {};
export function lang() {
  const preferred = state.settings.lang || (typeof localStorage !== 'undefined' && localStorage.getItem('daybook_lang'));
  return preferred === 'en' ? 'en' : 'fa';
}
export function loadOverrides() {
  try { TX = JSON.parse(state.settings.text_overrides || '{}') || {}; }
  catch { TX = {}; }
}

export function latinDigits(value) {
  return String(value).replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) - (digit >= '۰' ? 0x06f0 : 0x0660)));
}

export function tDefault(key) {
  return latinDigits(I18N[lang()][key] ?? I18N.en[key] ?? key);
}
export function plainT(key, vars) { return translate(key, vars, false); }
export function t(key, vars) { return translate(key, vars, true); }
function translate(key, vars, html) {
  const override = TX[lang()]?.[key];
  let text = typeof override === 'string' && override !== '' ? latinDigits(override) : tDefault(key);
  if (typeof override === 'string' && override !== '' && html) text = esc(text);
  return vars ? text.replace(/\{(\w+)\}/g, (token, k) => vars[k] ?? token) : text;
}
export function applyLang() {
  const l = lang();
  document.documentElement.lang = l;
  document.documentElement.dir = l === 'fa' ? 'rtl' : 'ltr';
  localStorage.setItem('daybook_lang', l);
}
export const nf = (value, options) => Number(value || 0).toLocaleString(lang() === 'fa' ? 'fa-IR' : 'en-US',
  { ...options, numberingSystem: 'latn' });
export function dateMode() {
  const mode = state.settings.date_mode;
  return ['jalali', 'gregorian'].includes(mode) ? mode : lang() === 'fa' ? 'jalali' : 'gregorian';
}
export function dateLocale() {
  const calendar = dateMode() === 'jalali' ? 'persian' : 'gregory';
  return `${lang() === 'fa' ? 'fa-IR' : 'en-GB'}-u-ca-${calendar}-nu-latn`;
}


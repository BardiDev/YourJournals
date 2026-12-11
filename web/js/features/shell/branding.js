import { onChange, onClick, onInput } from '../../core/actions.js';
import { plainT, t } from '../../core/i18n.js';
import { state } from '../../core/state.js';
import { esc } from '../../core/util.js';

export const brandDefaults = {
  brand_mark: 'book', brand_initials: 'DB', brand_name: '', brand_image: '',
};
const imagePath = '/assets/daybook.svg';
const markModes = ['book', 'initials', 'image', 'hidden'];
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter() : null;
const safeInitials = /^[\p{L}\p{M}\p{N}]+$/u;

function initials(value) {
  const clean = typeof value === 'string' ? value.trim().normalize('NFC') : '';
  if (!safeInitials.test(clean)) return brandDefaults.brand_initials;
  const letters = segmenter ? [...segmenter.segment(clean)].map(item => item.segment) : [...clean];
  return letters.slice(0, 3).join('');
}
function safeImage(value) {
  return typeof value === 'string' && value.length <= 110_000 &&
    /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(value) ? value : '';
}
function selections(settings) {
  return {
    mode: markModes.includes(settings.brand_mark) ? settings.brand_mark : 'book',
    name: String(settings.brand_name || '').trim().slice(0, 64) || 'Daybook',
    letters: initials(settings.brand_initials),
    image: safeImage(settings.brand_image),
  };
}
function markHtml({ mode, image, letters }) {
  if (mode === 'hidden') return '';
  if (mode === 'initials') return `<bdi>${esc(letters)}</bdi>`;
  return `<img src="${esc(mode === 'image' && image ? image : imagePath)}" alt="" width="42" height="42">`;
}

function paint(mark, title, settings) {
  if (!mark || !title) return;
  const brand = selections(settings);
  let img = mark.querySelector('img');
  if (mark.dataset.mode !== brand.mode ||
      (brand.mode === 'image' && img?.getAttribute('src') !== (brand.image || imagePath)) ||
      (brand.mode === 'initials' && mark.textContent !== brand.letters)) {
    mark.innerHTML = markHtml(brand);
    img = mark.querySelector('img');
    if (brand.mode === 'image') {
      img?.addEventListener('error', () => { img.src = imagePath; }, { once: true });
    }
  }
  mark.dataset.mode = brand.mode;
  mark.hidden = brand.mode === 'hidden';
  title.textContent = brand.name;
}

export function paintWorkspaceBrand() {
  paint(document.querySelector('#brandMark'), document.querySelector('#brandTitle'), state.settings);
}

function preview(form) {
  paint(form.querySelector('[data-brand-mark-preview]'), form.querySelector('[data-brand-name-preview]'),
    Object.fromEntries(new FormData(form)));
}

export function brandFields() {
  const brand = selections(state.settings);
  return `<fieldset class="brand-fields">
    <legend>${t('brand.title')}</legend>
    <div class="brand-config-preview">
      <div class="brand-mark" data-brand-mark-preview data-mode="${brand.mode}" ${brand.mode === 'hidden' ? 'hidden' : ''} aria-hidden="true">${markHtml(brand)}</div>
      <bdi data-brand-name-preview>${esc(brand.name)}</bdi>
    </div>
    <div class="form-grid">
      <label class="field">${t('brand.label')}<input name="brand_name" dir="auto" maxlength="64" placeholder="Daybook" value="${esc(state.settings.brand_name || '')}"></label>
      <label class="field">${t('brand.mark')}<select name="brand_mark">${markModes.map(mode =>
        `<option value="${mode}" ${mode === brand.mode ? 'selected' : ''}>${t('brand.' + mode)}</option>`).join('')}</select></label>
      <label class="field full" data-brand-mode="initials" ${brand.mode !== 'initials' ? 'hidden' : ''}>
        ${t('brand.letters')}<input name="brand_initials" maxlength="24" dir="auto" value="${esc(state.settings.brand_initials || '')}" placeholder="DB">
      </label>
      <div class="field full" data-brand-mode="image" ${brand.mode !== 'image' ? 'hidden' : ''}>
        <label class="field">${t('brand.chooseImage')}<input type="file" id="brandImagePick" accept="image/png,image/jpeg,image/webp"></label>
        <span class="tiny">${t('brand.imageHelp')}</span>
        <div><button type="button" class="btn small ghost" data-action="clear-brand-image">${t('brand.clearImage')}</button></div>
      </div>
    </div>
    <input type="hidden" name="brand_image" value="${esc(brand.image)}">
  </fieldset>`;
}

async function resizeLogo(file) {
  if (!file || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5_000_000) {
    throw Error(plainT('brand.imageHelp'));
  }
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
    if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 25_000_000) {
      throw Error(plainT('brand.badImage'));
    }
    const canvas = document.createElement('canvas');
    const size = 96;
    canvas.width = canvas.height = size;
    const context = canvas.getContext('2d');
    const crop = Math.min(bitmap.width, bitmap.height);
    context.drawImage(bitmap, (bitmap.width - crop) / 2, (bitmap.height - crop) / 2, crop, crop, 0, 0, size, size);
    const image = canvas.toDataURL('image/png');
    if (!safeImage(image)) throw Error(plainT('brand.badImage'));
    return image;
  } catch {
    throw Error(plainT('brand.badImage'));
  } finally { bitmap?.close(); }
}

onChange(async ({ target }) => {
  const form = target.form;
  if (form?.id !== 'settingsForm') return;
  if (target.name === 'brand_mark') {
    form.querySelectorAll('[data-brand-mode]').forEach(field => { field.hidden = field.dataset.brandMode !== target.value; });
    preview(form);
  } else if (target.id === 'brandImagePick' && target.files.length) {
    const file = target.files[0];
    target.value = '';
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    target.disabled = true;
    try {
      const prepared = await resizeLogo(file);
      if (form.isConnected) {
        form.elements.brand_image.value = prepared;
        preview(form);
      }
    } finally {
      target.disabled = false;
      button.disabled = false;
    }
  }
});
onInput(({ target }) => {
  if (target.form?.id === 'settingsForm' && ['brand_name','brand_initials'].includes(target.name)) preview(target.form);
});
onClick({
  'clear-brand-image': ({ b }) => {
    b.form.elements.brand_image.value = '';
    preview(b.form);
  },
});

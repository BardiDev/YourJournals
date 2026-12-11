import { onClick, onSubmit } from '../../core/actions.js';
import { api } from '../../core/api.js';
import { closeModal, openModal, toast } from '../../core/dom.js';
import { plainT, t } from '../../core/i18n.js';
import { reloadRender } from '../../core/render.js';
import { esc, localDate } from '../../core/util.js';
import { FORMAT, decryptBackup, encryptBackup } from './backupCrypto.js';

const imports = new WeakMap();

export function backupControls() {
  return `<div class="settings-row"><div><strong>${esc(plainT('backup.protected'))}</strong><small>${esc(plainT('backup.hint'))}</small></div>
    <button class="btn primary" data-action="encrypted-backup">${esc(plainT('backup.export'))}</button></div>`;
}

export function storageControls() {
  return `<div class="settings-row"><div><strong>${esc(plainT('backup.efs'))}</strong><small>${esc(plainT('backup.efsHelp'))}</small>
    <small id="efsStatus" role="status"></small></div><button class="btn" data-action="storage-status">${esc(plainT('backup.check'))}</button></div>`;
}

export function downloadBackup(data, encrypted = false) {
  const blob = new Blob([JSON.stringify(data, null, encrypted ? 0 : 2)], {type:'application/json'});
  const url = URL.createObjectURL(blob), anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'daybook-' + (encrypted ? 'encrypted-' : '') + 'backup-' + localDate() + '.json';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function passphraseDialog(envelope = null) {
  if (!globalThis.crypto?.subtle) throw new Error(t('backup.secureContext'));
  const exporting = !envelope;
  const field = (name, label) => `<label class="field">${esc(plainT(label))}<input type="password" name="${name}"
    autocomplete="${exporting ? 'new-password' : 'off'}" required ${exporting ? 'minlength="12"' : ''}></label>`;
  openModal(esc(plainT(exporting ? 'backup.protected' : 'backup.unlock')), `<form id="backupPassphraseForm">
    <p>${esc(plainT(exporting ? 'backup.phraseHelp' : 'backup.unlockHelp'))}</p>
    ${field('passphrase','backup.passphrase')}${exporting ? field('repeat','backup.repeat') : ''}
    <div class="modal-actions"><button type="submit" class="btn primary">${esc(plainT(exporting ? 'backup.export' : 'backup.unlock'))}</button></div>
    </form>`, true);
  const form = document.getElementById('backupPassphraseForm');
  if (envelope) imports.set(form, envelope);
  form.elements.passphrase.focus();
}

async function restore(data) {
  if (!confirm(t('set.restore.confirm'))) return false;
  await api('/api/restore', 'POST', data);
  await reloadRender();
  toast(t('set.restore.done'));
  return true;
}

export async function readBackup(file) {
  const json = JSON.parse(await file.text());
  if (json?.format === FORMAT) {
    passphraseDialog(json);
  } else if (json && ('ciphertext' in Object(json) || 'kdf' in Object(json))) {
    throw new Error(t('backup.unlockFailed'));
  } else {
    await restore(json);
  }
}

onClick({
  'encrypted-backup': () => passphraseDialog(),
  'storage-status': async () => {
    const status = await api('/api/storage-status'), result = document.getElementById('efsStatus');
    if (result) result.textContent = t('backup.efs.' + status.efs);
  },
});

onSubmit({
  'backupPassphraseForm': async ({f, d}) => {
    const envelope = imports.get(f), button = f.querySelector('[type=submit]');
    if (button.disabled) return;
    if (!envelope && d.passphrase !== d.repeat) throw new Error(t('backup.mismatch'));
    button.disabled = true;
    try {
      if (envelope) {
        let data;
        try { data = await decryptBackup(envelope, d.passphrase); }
        catch { throw new Error(t('backup.unlockFailed')); }
        if (f.isConnected && await restore(data)) closeModal();
      } else {
        const data = await api('/api/backup');
        const encrypted = await encryptBackup(data, d.passphrase);
        if (f.isConnected) {
          downloadBackup(encrypted, true);
          closeModal();
          toast(t('set.backup.done'));
        }
      }
    } finally { button.disabled = false; }
  },
});

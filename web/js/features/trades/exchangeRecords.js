import { api } from '../../core/api.js';
import { cardHead, empty } from '../../core/dom.js';
import { dateLocale, nf, plainT, t } from '../../core/i18n.js';
import { esc } from '../../core/util.js';

const kinds = ['order', 'fill', 'tpsl'];
let kind = 'order', offset = 0;
export function selectRecordKind(value) { if (kinds.includes(value)) { kind = value; offset = 0; } }
export function pageRecords(delta) { offset = Math.max(0, offset + delta * 50); }

export function recordsPagination(action, offset, length, total) {
  const end = offset + length;
  return `<div class="actions record-controls">
    <button type="button" class="btn small record-previous" data-action="${action}" data-dir="-1" aria-label="${esc(plainT('xrec.prevPage'))}" ${offset ? '' : 'disabled'}>‹</button>
    <output dir="ltr">${nf(total ? offset + 1 : 0)}–${nf(end)} / ${nf(total)}</output>
    <button type="button" class="btn small record-next" data-action="${action}" data-dir="1" aria-label="${esc(plainT('xrec.nextPage'))}" ${end >= total ? 'disabled' : ''}>›</button>
  </div>`;
}

export function exchangeRecordsPanel() {
  const tabs = kinds.map(k => `<button type="button" class="${kind === k ? 'on' : ''}" aria-pressed="${kind === k}" data-action="exchange-kind" data-kind="${k}">${t('xrec.' + k)}</button>`).join('');
  return `<section class="card">${cardHead(t('tt.exchange'))}<div class="seg record-kinds" role="group" aria-label="${esc(plainT('tt.exchange'))}">${tabs}</div><div id="futuresRecords"><div class="empty" role="status">${t('xrec.loading')}</div></div></section>`;
}

export async function loadExchangeRecords() {
  const box = document.getElementById('futuresRecords');
  if (!box || box.dataset.loaded) return;
  box.dataset.loaded = '1';
  try {
    const data = await api('/api/bitunix/futures-records?kind=' + kind + '&offset=' + offset);
    if (!box.isConnected) return;
    const stamp = ms => ms > 0 ? new Date(ms).toLocaleString(dateLocale()) : '—';
    const show = value => esc(value === null || value === undefined || value === '' ? '—' : value);
    const headers = [t('xrec.id'),t('tm.symbol'),t('xrec.seen'),t('tf.dt'),t('xrec.fields')];
    const rows = data.rows.map(row => {
      const p = row.payload;
      const summary = kind === 'fill' ? [p.qty,p.price].map(show).join(' × ') : kind === 'tpsl' ? 'TP ' + show(p.tpPrice) + ' / SL ' + show(p.slPrice) : [p.side,p.orderType || p.type,p.status].filter(Boolean).map(esc).join(' · ');
      return `<tr><td class="value-ltr">${esc(row.record_id)}</td><td>${esc(row.symbol)}</td><td>${t('xrec.' + row.observed_as)}</td><td>${esc(stamp(row.event_ms))}</td>
        <td><details><summary>${summary || t('p.details')}</summary><pre class="raw-box">${esc(JSON.stringify(p,null,2))}</pre></details></td></tr>`;
    });
    box.innerHTML = (rows.length ? `<div class="table-wrap record-table" role="region" aria-label="${esc(plainT('tt.exchange'))}" tabindex="0"><table><thead><tr>${headers.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>` : empty(t('xrec.empty'))) +
      (data.total > 50 ? recordsPagination('exchange-page', offset, rows.length, data.total) : '');
  } catch (error) {
    box.textContent = error.message;
    delete box.dataset.loaded;
  }
}

/* Key-less import: pick the position-history CSV exported from the exchange website, map its columns, import.
 * Parsing happens in the browser; the server validates, de-duplicates and stores. */
// <generated-imports>
import { api } from '../../core/api.js';
import { $, openModal } from '../../core/dom.js';
import { nf, t } from '../../core/i18n.js';
import { esc } from '../../core/util.js';
import { table } from './histories.js';
import { marketField, selectedMarket } from './market.js';
// </generated-imports>

export const CSV_FIELDS = [
  ['symbol', true, ['symbol', 'pair', 'contract', 'instrument', 'trading pair', 'market']],
  ['market_type', false, ['market type', 'market_type', 'market']],
  ['side', true, ['side', 'direction', 'position side', 'type']],
  ['entry_price', true, ['avg entry price', 'entry price', 'open price', 'avg open price', 'average open price', 'entry']],
  ['exit_price', false, ['avg close price', 'close price', 'exit price', 'average close price', 'closing price', 'exit']],
  ['quantity', false, ['quantity', 'qty', 'max qty', 'size', 'amount', 'volume', 'closed qty']],
  ['leverage', false, ['leverage', 'lev']],
  ['margin', false, ['margin']],
  ['fee', false, ['fee', 'fees', 'commission', 'trading fee', 'total fee']],
  ['funding', false, ['funding', 'funding fee', 'funding fees']],
  ['pnl', false, ['realized pnl', 'realised pnl', 'pnl', 'realized profit', 'profit', 'closed pnl', 'profit and loss']],
  ['open_time', true, ['open time', 'opened', 'entry time', 'open date', 'opening time', 'created time', 'create time', 'time opened', 'open']],
  ['close_time', false, ['close time', 'closed', 'exit time', 'close date', 'closing time', 'update time', 'time closed']],
];
export let csv = null;   // { name, headers, rows, map, includesFees }

export function parseCsv(text) {
  text = text.replace(/^\uFEFF/, '');
  const first = text.split(/\r?\n/, 1)[0] || '';
  const delim = [',', ';', '\t'].map(d => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === delim) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some(x => x.trim() !== '')) rows.push(row); row = []; }
    else cur += c;
  }
  row.push(cur); if (row.some(x => x.trim() !== '')) rows.push(row);
  return rows;
}
export const norm = s => String(s).toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ').trim();
export function autoMap(headers) {
  const hs = headers.map(norm), map = {}, used = new Set();
  for (const [field, , names] of CSV_FIELDS) {
    let best = -1;
    for (const nm of names) { const i = hs.findIndex((h, k) => !used.has(k) && h === nm); if (i >= 0) { best = i; break; } }
    if (best < 0) for (const nm of names) { const i = hs.findIndex((h, k) => !used.has(k) && h.includes(nm)); if (i >= 0) { best = i; break; } }
    map[field] = best; if (best >= 0) used.add(best);
  }
  return map;
}
export function mapRows() {
  return csv.rows.map(r => Object.fromEntries(CSV_FIELDS.map(([f]) => [f, csv.map[f] >= 0 ? (r[csv.map[f]] ?? '').trim() : ''])));
}
export const missing = () => CSV_FIELDS.filter(([f, req]) => req && csv.map[f] < 0).map(([f]) => f);

export function csvImportModal() {
  if (!csv) return openModal(t('csv.title'), `<div class="warning good" style="margin:12px 0">${t('csv.hint')}</div><div class="field"><label>${t('csv.pick')}</label><input id="csvFile" type="file" accept=".csv,text/csv,text/plain"></div>`, true);
  const sample = csv.rows.slice(0, 3), mapped = mapRows().slice(0, 4), miss = missing();
  openModal(`${t('csv.title')} <span class="tiny">· ${esc(csv.name)} · ${nf(csv.rows.length)}</span>`, `<div id="csvMarket">${marketField(csv.market)}</div><p class="inline-note" style="margin-top:10px">${t('csv.map.hint')}</p>
  <div class="table-wrap" style="margin-top:12px"><table><thead><tr><th class="l">${t('csv.field')}</th><th>${t('csv.column')}</th><th class="l">${t('csv.sample')}</th></tr></thead><tbody>${CSV_FIELDS.map(([f, req]) => `<tr><td class="l">${t('csv.f.' + f)}${req ? ' <b class="negative">*</b>' : ''}</td><td><select data-csv-map="${f}"><option value="-1">—</option>${csv.headers.map((h, i) => `<option value="${i}" ${csv.map[f] === i ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select></td><td class="l tiny">${esc(csv.map[f] >= 0 ? sample.map(r => r[csv.map[f]] ?? '').join(' | ') : '')}</td></tr>`).join('')}</tbody></table></div>
  <label class="tiny" style="display:flex;gap:8px;align-items:center;margin:12px 0"><input type="checkbox" id="csvIncludes" ${csv.includesFees ? 'checked' : ''}> ${t('csv.includes')}</label>
  ${miss.length ? `<div class="warning bad">${t('csv.missing', { f: miss.map(f => t('csv.f.' + f)).join('، ') })}</div>` : `<div class="tiny">${t('csv.preview')}</div><div class="table-wrap"><table><thead><tr>${['symbol', 'side', 'entry_price', 'exit_price', 'open_time', 'pnl'].map(f => `<th>${t('csv.f.' + f)}</th>`).join('')}</tr></thead><tbody>${mapped.map(r => `<tr>${['symbol', 'side', 'entry_price', 'exit_price', 'open_time', 'pnl'].map(f => `<td>${esc(r[f] || '—')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`}
  <div class="modal-actions"><button class="btn primary" data-action="csv-import-run" ${miss.length ? 'disabled' : ''}>${t('csv.run', { n: nf(csv.rows.length) })}</button><button class="btn ghost" data-action="csv-reset">${t('csv.other')}</button></div>`);
}
export async function loadCsvFile(file) {
  const rows = parseCsv(await file.text());
  if (rows.length < 2) throw new Error(t('csv.empty'));
  csv = { name: file.name, headers: rows[0].map(h => h.trim()), rows: rows.slice(1), map: autoMap(rows[0]), includesFees: false, market: selectedMarket()==='spot'?'spot':'futures' };
  csvImportModal();
}
export function setCsvMap(field, idx) { if (csv) { csv.map[field] = Number(idx); csvImportModal(); } }
export function setCsvIncludes(on) { if (csv) csv.includesFees = !!on; }
export function resetCsv() { csv = null; csvImportModal(); }
export async function runCsvImport() {
  const rows = mapRows(); let created = 0, skipped = 0, errors = 0;
  for (let i = 0; i < rows.length; i += 400) {
    const res = await api('/api/import-csv', 'POST', { rows: rows.slice(i, i + 400), includes_fees: csv.includesFees, market_type: csv.market });
    created += res.created; skipped += res.skipped; errors += res.error_count;
  }
  csv = null;
  return { created, skipped, errors };
}

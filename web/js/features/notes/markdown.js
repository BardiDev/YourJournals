import { md, mdInline } from '../../domain/markdown.js';
import { esc } from '../../core/util.js';

const tokens = /`[^`]+`|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)|\[\[([^\[\]\n]+)\]\]/g;
export const titleKey = title => String(title).trim().normalize('NFKC').toLowerCase().replace(/ß/g, 'ss').replace(/ς/g, 'σ').normalize('NFKC');

export function notesMarkdown(body, notes) {
  const index = new Map(notes.filter(note => note.title.trim()).map(note => [titleKey(note.title), note.id]));
  return md(body, line => {
    let html = '';
    let cursor = 0;
    for (const match of line.matchAll(tokens)) {
      if (!match[1]) continue;
      html += mdInline(line.slice(cursor, match.index));
      const [target, alias] = match[1].split('|', 2);
      const label = esc(alias?.trim() || target.trim());
      const id = index.get(titleKey(target));
      html += Number.isSafeInteger(id)
        ? `<button class="wiki-link" type="button" data-action="note-open" data-id="${id}">${label}</button>`
        : `<span class="wiki-missing" title="${esc(target.trim())}">${label}</span>`;
      cursor = match.index + match[0].length;
    }
    return html + mdInline(line.slice(cursor));
  });
}

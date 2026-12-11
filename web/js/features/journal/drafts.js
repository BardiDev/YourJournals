/* Drafts stay in this tab's memory and survive page and widget re-renders. */
const drafts = new Map();
export function rememberDraft(form, day) {
  if (!form) return;
  const fields = Object.fromEntries(new FormData(form));
  drafts.set(day, fields);
}
export function forgetDraft(day) {drafts.delete(day);}
export function readDraft(day, journal) {
  const d = drafts.get(day);
  if (!d) return journal;
  let extra = {};
  try {extra=JSON.parse(journal.extra||'{}');} catch { /* Older entry */ }
  for(const [k,v] of Object.entries(d)) if(k.startsWith('x__')) extra[k.slice(3)]=v;
  return {...journal,...d,extra:JSON.stringify(extra)};
}
window.addEventListener('beforeunload', e => {if(drafts.size&&!document.documentElement.dataset.locked){e.preventDefault();e.returnValue='';}});


// <generated-imports>
import { $ } from '../../core/dom.js';
import { plainT, t } from '../../core/i18n.js';
import { S } from '../../core/state.js';
import { esc } from '../../core/util.js';
import { md } from '../../domain/markdown.js';
import { sel } from '../trades/newPosition.js';
// </generated-imports>
export function richField(name,value,ph,label=ph){return `<div class="rte"><div class="rte-bar">${[['bold','<b>B</b>','rte.bold'],['italic','<i>I</i>','rte.italic'],['mark','▮','rte.mark'],['strike','<s>S</s>','rte.strike'],['h','H','rte.h'],['ul','•','rte.ul'],['ol','1.','rte.ol'],['check','☑','rte.check'],['quote','❝','rte.quote'],['hr','—','rte.hr'],['link','🔗','rte.link']].map(([c,l,k])=>`<button type="button" data-rte="${c}" title="${esc(plainT(k))}">${l}</button>`).join('')}<span class="sp"></span><button type="button" data-rte="preview" title="${esc(plainT('rte.preview'))}">${t('rte.preview')}</button></div><textarea id="journalField-${esc(name)}" aria-label="${esc(label)}" name="${esc(name)}" placeholder="${esc(ph)}" rows="4">${esc(value||'')}</textarea></div>`}
export function rteApply(ta,cmd){
 const s=ta.selectionStart,e=ta.selectionEnd,v=ta.value,sel=v.slice(s,e);
 const wrap=(a,b,ph)=>{const x=sel||ph;ta.value=v.slice(0,s)+a+x+b+v.slice(e);ta.setSelectionRange(s+a.length,s+a.length+x.length)};
 const lines=fn=>{const ls=v.lastIndexOf('\n',s-1)+1;let le=v.indexOf('\n',e);if(le<0)le=v.length;const blk=v.slice(ls,le).split('\n').map(fn).join('\n');ta.value=v.slice(0,ls)+blk+v.slice(le);ta.setSelectionRange(ls,ls+blk.length)};
 let n=0;
 switch(cmd){
  case 'bold':wrap('**','**',t('rte.ph'));break;case 'italic':wrap('*','*',t('rte.ph'));break;case 'mark':wrap('==','==',t('rte.ph'));break;case 'strike':wrap('~~','~~',t('rte.ph'));break;
  case 'h':lines(l=>/^##\s/.test(l)?l.replace(/^##\s/,''):'## '+l);break;
  case 'ul':lines(l=>/^[-*]\s/.test(l)?l.replace(/^[-*]\s(\[[ xX]\]\s)?/,''):'- '+l);break;
  case 'ol':lines(l=>/^\d+[.)]\s/.test(l)?l.replace(/^\d+[.)]\s/,''):(++n)+'. '+l);break;
  case 'check':lines(l=>/^-\s\[[ xX]\]\s/.test(l)?l.replace(/^-\s\[[ xX]\]\s/,''):'- [ ] '+l.replace(/^[-*]\s/,''));break;
  case 'quote':lines(l=>/^>\s?/.test(l)?l.replace(/^>\s?/,''):'> '+l);break;
  case 'hr':{const ins=(s>0&&v[s-1]!=='\n'?'\n':'')+'---\n';ta.value=v.slice(0,s)+ins+v.slice(e);ta.setSelectionRange(s+ins.length,s+ins.length);break}
  case 'link':wrap('[','](https://)',t('rte.ph'));break}
 ta.focus();ta.dispatchEvent(new Event('input',{bubbles:true}))}
export function rtePreview(btn){const box=btn.closest('.rte'),ta=box.querySelector('textarea');let pv=box.querySelector('.rte-preview');const on=!pv;
 if(on){pv=document.createElement('div');pv.className='rte-preview md';pv.innerHTML=ta.value.trim()?md(ta.value):`<span class="tiny">${t('rte.empty')}</span>`;box.appendChild(pv);ta.hidden=true}else{pv.remove();ta.hidden=false;ta.focus()}
 btn.classList.toggle('on',on)}
export function rteKey(e){const ta=e.target;if(!(ta.tagName==='TEXTAREA'&&ta.closest&&ta.closest('.rte')))return;
 if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&!e.altKey){const k=e.key.toLowerCase();if(k==='b'){e.preventDefault();rteApply(ta,'bold');return}if(k==='i'){e.preventDefault();rteApply(ta,'italic');return}}
 if(e.key==='Enter'&&!e.shiftKey&&!e.ctrlKey&&!e.isComposing&&ta.selectionStart===ta.selectionEnd){const v=ta.value,pos=ta.selectionStart,ls=v.lastIndexOf('\n',pos-1)+1,line=v.slice(ls,pos);
  const m=line.match(/^(\s*)([-*]\s\[[ xX]\]\s|[-*]\s|(\d+)([.)])\s)(.*)$/);if(!m)return;e.preventDefault();
  if(!m[5].trim()){ta.value=v.slice(0,ls)+v.slice(pos);ta.setSelectionRange(ls,ls)}
  else{let marker=m[2];if(m[3])marker=(+m[3]+1)+m[4]+' ';else if(marker.includes('['))marker=marker.replace(/\[[xX]\]/,'[ ]');const ins='\n'+m[1]+marker;ta.value=v.slice(0,pos)+ins+v.slice(pos);ta.setSelectionRange(pos+ins.length,pos+ins.length)}
  ta.dispatchEvent(new Event('input',{bubbles:true}))}}

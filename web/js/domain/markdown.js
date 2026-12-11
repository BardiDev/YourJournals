/* Safe mini-markdown renderer (everything is escaped first). */
// <generated-imports>

import { esc } from '../core/util.js';

// </generated-imports>
export function mdInline(s){let h=esc(s);
 h=h.replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\*\*([^*]+?)\*\*/g,'<strong>$1</strong>').replace(/##([^#\s][^#]*?)##/g,'<strong>$1</strong>').replace(/==([^=]+?)==/g,'<mark>$1</mark>').replace(/~~([^~]+?)~~/g,'<s>$1</s>').replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g,'$1<em>$2</em>').replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,'<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');return h}
export function md(src, inline = mdInline){
 const lines=String(src||'').replace(/\r/g,'').split('\n');let out='',list=null,fence=null;const close=()=>{if(list){out+=`</${list}>`;list=null}};
 for(const line of lines){let m;
  if (/^\s*```/.test(line)) {
    close();
    if (fence === null) fence = [];
    else {out += '<pre><code>' + esc(fence.join('\n')) + '</code></pre>'; fence = null;}
    continue;
  }
  if (fence !== null) {fence.push(line);continue;}
  if(/^\s*$/.test(line)){close();continue}
  if(m=line.match(/^(#{1,4})\s+(.*)$/)){close();out+=`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`;continue}
  if(/^\s*(---|\*\*\*)\s*$/.test(line)){close();out+='<hr>';continue}
  if(m=line.match(/^\s*>\s?(.*)$/)){close();out+=`<blockquote>${inline(m[1])}</blockquote>`;continue}
  if(m=line.match(/^\s*[-*•]\s+\[( |x|X)\]\s+(.*)$/)){close();const on=m[1]!==' ';out+=`<div class="chk ${on?'on':''}"><i>${on?'✓':''}</i><span>${inline(m[2])}</span></div>`;continue}
  if(m=line.match(/^\s*[-*•]\s+(.*)$/)){if(list!=='ul'){close();out+='<ul>';list='ul'}out+=`<li>${inline(m[1])}</li>`;continue}
  if(m=line.match(/^\s*\d+[.)]\s+(.*)$/)){if(list!=='ol'){close();out+='<ol>';list='ol'}out+=`<li>${inline(m[1])}</li>`;continue}
  close();out+=`<p>${inline(line)}</p>`}
 if (fence !== null) out += '<pre><code>' + esc(fence.join('\n')) + '</code></pre>';
 close();return out}
export function mdPlain(s,n=140){const p=String(s||'').replace(/[#>*_=~`]|\[( |x)\]|\[([^\]]+)\]\([^)]*\)/g,(m,a,b)=>b||'').replace(/\s+/g,' ').trim();return p.length>n?p.slice(0,n)+'…':p}

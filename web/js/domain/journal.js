/* Journal domain: mood tag library, customizable sections, streak stats. */
// <generated-imports>
import { saveSettings } from '../core/api.js';
import { lang, plainT } from '../core/i18n.js';
import { jsonSetting, state, ui } from '../core/state.js';
import { N, addDays, localDate } from '../core/util.js';
// </generated-imports>
export function getDaily(date){return state.journals.find(x=>x.entry_date===date)}
export function getChecks(date){return state.checklistEntries.filter(x=>x.entry_date===date)}
export function score(value) {
 const number=N(value);
 return number!==null && number>=0 && number<=10 ? number : null;
}
export function journalStats(){
 const js=state.journals,dates=new Set(js.map(j=>j.entry_date));let streak=0,d=localDate();if(!dates.has(d))d=addDays(d,-1);while(dates.has(d)){streak++;d=addDays(d,-1)}
 const today=localDate(),since=addDays(today,-29),recent=js.filter(j=>j.entry_date>=since && j.entry_date<=today);
 const avg=k=>{
   const values=recent.map(j=>score(j[k])).filter(Number.isFinite);
   return values.length ? values.reduce((sum,n)=>sum+n,0)/values.length : null;
 };
 const month=localDate().slice(0,7);
 return {total:js.length,streak,avgMood:avg('mood_score'),avgEnergy:avg('energy'),avgFocus:avg('focus'),thisMonth:js.filter(j=>j.entry_date.startsWith(month)).length}}
export const DEFAULT_MOOD={
 fa:[{title:'خوشایند و مثبت',tags:['شاد','خوشحال','خوش‌بین','امیدوار','راضی','سپاسگزار','مشتاق','ذوق‌زده','سرزنده','باانگیزه','الهام‌گرفته','بااعتمادبه‌نفس','مفتخر','آرامش‌یافته','سبک‌بال']},
  {title:'آرام و متعادل',tags:['آرام','متعادل','متمرکز','حاضر در لحظه','بی‌طرف','عادی','کنجکاو','متفکر','درون‌گرا','نوستالژیک']},
  {title:'انرژی و برانگیختگی',tags:['پرانرژی','فعال','بی‌قرار','هیجان‌زده','مضطرب','نگران','ترسیده','تحت‌فشار','آشفته']},
  {title:'احساسات دشوار',tags:['غمگین','دلگیر','ناامید','دلسرد','تنها','خسته','بی‌انرژی','بی‌حوصله','بی‌علاقه','عصبانی','کلافه','دلخور','شرمنده','احساس گناه','حسود','سردرگم','مردد','آسیب‌پذیر','حساس','ناامن']},
  {title:'ارتباط و رابطه',tags:['محبوب','متصل به دیگران','حمایت‌شده','درک‌شده','قدردان دیگران','دلتنگ','طردشده','نادیده‌گرفته‌شده','دلخور از کسی','نیازمند خلوت']}],
 en:[{title:'Pleasant & positive',tags:['Happy','Joyful','Optimistic','Hopeful','Satisfied','Grateful','Enthusiastic','Excited','Lively','Motivated','Inspired','Confident','Proud','Relieved','Light-hearted']},
  {title:'Calm & balanced',tags:['Calm','Balanced','Focused','Present','Neutral','Ordinary','Curious','Thoughtful','Introspective','Nostalgic']},
  {title:'Energy & arousal',tags:['Energetic','Active','Restless','Thrilled','Anxious','Worried','Scared','Under pressure','Overwhelmed']},
  {title:'Difficult feelings',tags:['Sad','Gloomy','Hopeless','Discouraged','Lonely','Tired','Drained','Bored','Uninterested','Angry','Irritated','Resentful','Ashamed','Guilty','Envious','Confused','Hesitant','Vulnerable','Sensitive','Insecure']},
  {title:'Connection',tags:['Loved','Connected','Supported','Understood','Appreciative','Missing someone','Rejected','Overlooked','Upset with someone','Needing solitude']}]};
export function moodLib(){const l=jsonSetting('mood_lib_'+lang(),null);return Array.isArray(l)&&l.every(g=>g&&Array.isArray(g.tags))?l:JSON.parse(JSON.stringify(DEFAULT_MOOD[lang()]||DEFAULT_MOOD.en))}
export async function saveMoodLib(lib){await saveSettings({['mood_lib_'+lang()]:JSON.stringify(lib)})}
export function parseMoodTags(raw){if(Array.isArray(raw))return raw;try{const v=JSON.parse(raw||'[]');return Array.isArray(v)?v:[]}catch{return raw?[String(raw)]:[]}}
export function allUsedTags(){return [...new Set([...moodLib().flatMap(g=>g.tags),...state.journals.flatMap(j=>parseMoodTags(j.mood_tags))])]}
export const BUILTIN_SECS=['day_events','thoughts_feelings','self_insight','tomorrow_focus','free_note'];
export function journalSections(){const saved=jsonSetting('journal_sections',null);const lay=Array.isArray(saved)?saved.filter(x=>x&&x.id&&(BUILTIN_SECS.includes(x.id)||x.custom)):BUILTIN_SECS.map(id=>({id}));
 BUILTIN_SECS.forEach(id=>{if(!lay.some(x=>x.id===id))lay.push({id})});
 return lay.map(x=>({id:x.id,custom:!!x.custom,hidden:!!x.hidden,title:x.title||(x.custom?x.id:plainT('jsec.'+x.id+'.title')),prompt:x.prompt||(x.custom?'':plainT('jsec.'+x.id+'.prompt')),rawTitle:x.title||'',rawPrompt:x.prompt||''}))}
export function jExtra(j){try{return JSON.parse(j.extra||'{}')||{}}catch{return {}}}
export function secValue(j,sec){if(sec.custom)return jExtra(j)[sec.id]||'';return j[sec.id]||(sec.id==='free_note'?j.body||'':'')}
export function parseTaskLines(text){return String(text||'').split('\n').map(s=>s.trim().replace(/^([-*•–]\s*(\[[ xX]?\]\s*)?|\d+[.)]\s+|\[[ xX]?\]\s*)/,'').trim()).filter(Boolean)}
export function setSelectedDate(d){ui.selectedDate=d;ui.journalEditing=null}
export function isJournalEditing(){return ui.journalEditing===null?!getDaily(ui.selectedDate):ui.journalEditing}

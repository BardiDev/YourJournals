/* The single in-memory state: server data (`state`) and view state (`ui`). */
// <generated-imports>
import { localDate } from './util.js';
// </generated-imports>
export const state={journals:[],checklistItems:[],checklistEntries:[],events:[],trades:[],variables:{},tradeChecklistItems:[],rules:[],tasks:[],milestones:[],goalLists:[],goals:[],account:null,bitunixSample:null,marketDays:[],variableRows:[],syncStatus:null,rev:0,settings:{}};
export const ui={page:'home',selectedDate:localDate(),calendarAnchor:new Date(),selectedTradeId:null,moodPeriod:30,toolsTab:'calc',rulesTab:'life',goalsTab:'daily',taskDate:localDate(),
 tradeFilter:{q:'',status:'all',src:'all',side:'all',strategy:'',symbol:'',vision:'',from:'',to:'',preset:''},tradesTab:'positions',tradeLimit:100,advOpen:false,dashCal:null,chartRange:'1M',chartMode:'balance',varKind:null,varEdit:null,varQuery:'',syncing:false,warnings:[],dashEdit:false,journalEditing:null,journalFeed:false,journalArchive:{query:'',mood:''},tagPanelOpen:false,tagEdit:false,habitsOpen:false,secEdit:false};
export const PAGE_IDS=['home','journal','notes','goals','trades','analytics','calendar','time','rules','tools','variables','settings'];
export function S(key,def=''){const v=state.settings[key];return v===undefined||v===null||v===''?def:v}
export function jsonSetting(key,def){try{const v=JSON.parse(state.settings[key]||'null');return v===null||v===undefined?def:v}catch{return def}}

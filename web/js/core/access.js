import { api } from './api.js';
import { lang } from './i18n.js';
export const tr = (en,fa) => lang()==='fa'?fa:en;
export let accessState={};
export function remember(result){if(result.session)sessionStorage.setItem('daybook.session',result.session);}
export function lockScreen(){
 if(document.documentElement.dataset.locked) return;
 document.documentElement.dataset.locked='1';
 sessionStorage.removeItem('daybook.pretrade.draft');
 document.body.replaceChildren();
 location.replace('/login.html');
}
export async function inspectAccess(){
 accessState=await api('/api/access/status');
 if(accessState.enabled&&!accessState.unlocked){lockScreen();return false;}
 return true;
}
export async function keyCeremony(register,current=''){
 if(!window.PublicKeyCredential || !PublicKeyCredential.parseRequestOptionsFromJSON) throw Error(tr('Your browser does not support passkeys here.','مرورگر در این نشانی از کلید عبور پشتیبانی نمی‌کند.'));
 const action='/api/access/key-'+(register?'register':'login');
 const {ticket,options}=await api(action+'-start','POST',{current});
 const methods=PublicKeyCredential;
 const publicKey=register?methods.parseCreationOptionsFromJSON(options.publicKey):methods.parseRequestOptionsFromJSON(options.publicKey);
 const credential=await navigator.credentials[register?'create':'get']({publicKey});
 return api(action+'-finish','POST',{ticket,credential:credential.toJSON()});
}
export function watchAccess(){
 window.addEventListener('daybook-lock',lockScreen);
 let lastTouch=0;
 const touch=async e=>{
  if(!e.isTrusted||!accessState.enabled||Date.now()-lastTouch<60000)return;
  lastTouch=Date.now();try{await api('/api/access/touch','POST',{});}catch{}
 };
 document.addEventListener('pointerdown',touch);document.addEventListener('keydown',touch);
 setInterval(async()=>{try{await inspectAccess();}catch{}},30000);
 document.addEventListener('visibilitychange',async()=>{if(!document.hidden){try{await inspectAccess();}catch{}}});
 window.addEventListener('pageshow',async e=>{if(e.persisted)await inspectAccess();});
}

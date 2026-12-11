import {api} from './core/api.js';
import {tr,remember,keyCeremony} from './core/access.js';
import {applySavedAppearance} from './features/shell/appearance.js';
import {applyLang} from './core/i18n.js';
applyLang();
applySavedAppearance();
const el=id=>document.getElementById(id);
el('heading').textContent=tr('Unlock your journal','ورود به دفتر');el('label').textContent=tr('Password','رمز ورود');el('enter').textContent=tr('Unlock','ورود');
async function enter(fn){try{el('error').textContent='';remember(await fn());location.replace('/');}catch(e){el('error').textContent=e.message;}}
el('unlock').onsubmit=e=>{e.preventDefault();enter(()=>api('/api/access/login','POST',{password:e.target.password.value}));};
el('key').onclick=()=>enter(()=>keyCeremony(false));
el('key').textContent=tr('Use a passkey','ورود با کلید عبور');
try{const st=await api('/api/access/status');if(!st.enabled||st.unlocked)location.replace('/');el('key').hidden=!st.passkey||location.hostname!=='localhost';}catch(e){el('error').textContent=e.message;}


import { onClick,onSubmit } from '../../core/actions.js';
import { api } from '../../core/api.js';
import { accessState, inspectAccess, keyCeremony, lockScreen, remember, tr } from '../../core/access.js';
import { toast } from '../../core/dom.js';
import { render,setPage } from '../../core/render.js';

export function securityPanel(){
 const enabled=accessState.enabled;
 return `<section class="card security-card" id="accessPanel"><div class="card-head"><h3>${tr('Access & privacy','ورود و حریم خصوصی')}</h3><span>LOCAL ACCESS</span></div>
 <p>${tr('A password locks every data endpoint. Sessions lock after 30 minutes without interaction. Keep your password in a password manager.','رمز ورود از همهٔ مسیرهای دسترسی به داده محافظت می‌کند. نشست پس از 30 دقیقه بی‌فعالیتی قفل می‌شود. رمز را در مدیر رمز عبور نگه دار.')}</p>
 <form id="accessForm" autocomplete="off"><div class="form-grid">${enabled?`<label class="field">${tr('Current password','رمز فعلی')}<input type="password" name="current" autocomplete="current-password" required></label>`:''}
 <label class="field">${tr('New password (12+ characters)','رمز جدید (حداقل 12 نویسه)')}<input type="password" name="password" autocomplete="new-password" minlength="12" maxlength="1024"></label>
 <label class="field">${tr('Repeat password','تکرار رمز')}<input type="password" name="confirmation" autocomplete="new-password"></label></div>
 <div class="actions"><button class="btn primary" type="submit">${enabled?tr('Change password','تغییر رمز'):tr('Enable lock','فعال‌سازی قفل')}</button>${enabled?`<button class="btn" type="button" data-action="session-lock">${tr('Lock now','قفل کن')}</button><button class="btn ghost" type="button" data-action="disable-lock">${tr('Disable lock','غیرفعال‌سازی قفل')}</button>`:''}</div></form>
 ${enabled&&accessState.supported?(location.hostname==='localhost'?`<button class="btn" data-action="add-passkey">${accessState.passkey?tr('Replace passkey','جایگزینی کلید عبور'):tr('Register a passkey','ثبت کلید عبور / Windows Hello')}</button>`:`<a href="http://localhost:${location.port}/">${tr('Open localhost for passkeys','برای ثبت کلید عبور، برنامه را با localhost باز کن')}</a>`):''}
 <p class="tiny">${tr('The login lock does not encrypt SQLite. Use an encrypted drive or the Windows Protect-DaybookData script. Export encrypted backups for storage elsewhere.','قفل ورود فایل SQLite را رمز نمی‌کند. از دیسک رمزگذاری‌شده یا ابزار Protect-DaybookData ویندوز استفاده کن. بکاپ‌ها را برای نگهداری در محل دیگر رمز کن.')}</p></section>`;
}
onSubmit({accessForm: async({d})=>{
 if(d.password.length<12 || d.password!==d.confirmation)throw Error(tr('Check the length and confirmation.','طول رمز و تکرار آن را بررسی کن.'));
 remember(await api('/api/access/configure','POST',{current:d.current,password:d.password}));await inspectAccess();render();toast(tr('Lock enabled','قفل فعال شد'));
}});
onClick({
 'security-open':()=>{setPage('settings');document.querySelector('#accessPanel')?.scrollIntoView();},
 'session-lock':async()=>{await api('/api/access/logout','POST',{});sessionStorage.removeItem('daybook.session');lockScreen();},
 'disable-lock':async()=>{const current=document.querySelector('#accessForm [name=current]').value;if(!current)throw Error(tr('Enter the current password first.','اول رمز فعلی را وارد کن.'));if(!confirm(tr('Remove password and passkey protection?','رمز و کلید عبور غیرفعال شوند؟')))return;await api('/api/access/configure','POST',{disable:true,current});sessionStorage.removeItem('daybook.session');await inspectAccess();render();},
 'add-passkey':async()=>{const current=document.querySelector('#accessForm [name=current]').value;if(!current)throw Error(tr('Enter the current password first.','اول رمز فعلی را وارد کن.'));await keyCeremony(true,current);await inspectAccess();render();toast(tr('Passkey registered','کلید عبور ثبت شد'));}
});

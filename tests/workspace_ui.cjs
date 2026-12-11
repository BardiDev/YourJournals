/* npm install --no-save playwright, then run node tests/workspace_ui.cjs */
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const os = require('node:os');
const fs = require('node:fs/promises');
const path = require('node:path');
const net = require('node:net');
const {once} = require('node:events');
const wait = ms => new Promise(resolve=>setTimeout(resolve,ms));

async function main(){
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'daybook-ui-'));
 const socket=net.createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening');
 const port=socket.address().port;await new Promise(r=>socket.close(r));
 const url='http://127.0.0.1:'+port;
 const server=spawn(process.env.DAYBOOK_PYTHON||'python',['-m','daybook'],{cwd:path.join(__dirname,'..'),stdio:['ignore','ignore','inherit'],env:{...process.env,PORT:String(port),HOST:'127.0.0.1',DAYBOOK_DATA:tmp}});
 const stopped=once(server,'exit');let browser;
 try {
  let ready=false;
  for(let n=0;n<300;n++){try{ready=(await fetch(url+'/api/health')).ok}catch{} if(ready)break;if(server.exitCode!==null)throw Error('Server exited '+server.exitCode);await wait(100);}
  assert(ready,'temporary server');
  browser=await chromium.launch(process.env.DAYBOOK_BROWSER?{executablePath:process.env.DAYBOOK_BROWSER}:{});
  const page=await browser.newPage({viewport:{width:1246,height:750}});
  const errors=[];
  page.on('response',r=>{if(r.status()>=400)console.error('HTTP',r.status(),new URL(r.url()).pathname);});
  page.on('pageerror',err=>{errors.push(err.message);console.error(err.message);});
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  const go=id=>page.locator('#sideNav [data-page="'+id+'"]').click({timeout:4000});
  await page.goto(url.replace('127.0.0.1','localhost'));
  await go('settings');
  await page.click('[data-action=all-texts]');await page.fill('#catalogSearch','nav.time');
  await page.click('[data-action=pick-text][data-key="nav.time"]');
  await page.fill('#catalogForm textarea','زمان & برنامه');await page.click('#catalogForm button');
  await page.waitForFunction(()=>document.querySelector('#sideNav [data-page=time]').textContent.includes('زمان & برنامه'));
  for(const theme of ['light','read','dark']){
   await page.selectOption('[name=theme]',theme);
   await page.click('#settingsForm [type=submit]');
   await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
  }
  await page.selectOption('[name=ui_font]','custom');
  await page.fill('[name=ui_font_custom]','Tahoma');
  await page.selectOption('[name=note_font]','vazir');
  await page.click('#settingsForm [type=submit]');
  await page.waitForFunction(()=>document.documentElement.style.getPropertyValue('--font').includes('Tahoma'));
  await page.evaluate(()=>document.fonts.load('400 16px "Daybook Vazirmatn"','آزمایش'));
  assert(await page.evaluate(()=>document.fonts.check('400 16px "Daybook Vazirmatn"','آزمایش')));
  assert.equal(await page.locator('#brandMark img').getAttribute('src'),'/assets/daybook.svg');
  assert.equal(await page.locator('link[rel=icon]').getAttribute('href'),'/assets/daybook.svg');
  const brandResponse=await page.request.get(url+'/assets/daybook.svg');
  assert(brandResponse.ok());
  await page.fill('[name=brand_name]','QA دفتر');
  await page.selectOption('[name=brand_mark]','initials');
  await page.fill('[name=brand_initials]','دف');
  assert.equal(await page.locator('[data-brand-mark-preview]').innerText(),'دف');
  await page.click('#settingsForm [type=submit]');
  await page.waitForFunction(()=>document.querySelector('#brandMark').textContent==='دف');
  await page.reload();await go('settings');
  assert.equal(await page.locator('#brandTitle').innerText(),'QA دفتر');
  assert.equal(await page.locator('#brandMark').innerText(),'دف');
  await page.selectOption('[name=brand_mark]','image');
  await page.setInputFiles('#brandImagePick',path.join(__dirname,'..','docs','images','workspace-demo.png'));
  await page.waitForFunction(()=>document.querySelector('[name=brand_image]').value.startsWith('data:image/png;base64,'));
  await page.click('#settingsForm [type=submit]');
  await page.waitForFunction(()=>document.querySelector('#brandMark img')?.src.startsWith('data:image/png;base64,'));
  await page.reload();await go('settings');
  assert.match(await page.locator('#brandMark img').getAttribute('src'),/^data:image\/png;base64,/);
  await page.selectOption('[name=brand_mark]','hidden');
  await page.click('#settingsForm [type=submit]');
  await page.waitForFunction(()=>document.querySelector('#brandMark').hidden);
  assert.equal(await page.locator('#brandTitle').innerText(),'QA دفتر');
  await page.selectOption('[name=accent]','custom');
  await page.fill('[name=accent_custom]','#344a59');
  await page.selectOption('[name=density]','compact');
  await page.selectOption('[name=reading_width]','narrow');
  await page.selectOption('[name=motion]','still');
  await page.click('#settingsForm [type=submit]');
  await page.waitForFunction(()=>document.documentElement.dataset.accent==='custom' && document.documentElement.dataset.density==='compact');
  await page.keyboard.press('Control+k');
  await page.locator('#pageSearch').fill('notes');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.free-notes');
  await go('settings');
  await page.fill('#settingsForm [name=display_name]','unsaved name');
  await page.click('[data-action=reset-appearance]');
  await page.waitForFunction(()=>document.documentElement.dataset.accent==='copper');
  assert.equal(await page.locator('#brandMark img').getAttribute('src'),'/assets/daybook.svg');
  assert.equal(await page.locator('#brandTitle').innerText(),'Daybook');
  assert.equal(await page.inputValue('#settingsForm [name=display_name]'),'unsaved name');
  await page.click('#sidebarToggle');await page.waitForFunction(()=>getComputedStyle(document.querySelector('.sidebar')).display==='none');
  await page.click('#sidebarToggle');await go('journal');
  await page.fill('#journalForm [name=title]','Draft survives navigation');
  await go('time');await go('journal');
  assert.equal(await page.inputValue('#journalForm [name=title]'),'Draft survives navigation');
  await page.fill('#journalForm [name=tomorrow_focus]','Review one trade');
  await page.click('#journalForm [type=submit]');await page.waitForSelector('article.note');
  const journalDay=await page.inputValue('#journalDate');
  const yesterday=new Date(journalDay+'T12:00Z');yesterday.setUTCDate(yesterday.getUTCDate()-1);
  const oldDay=yesterday.toISOString().slice(0,10);
  async function addPosition(payload){
   const response=await page.request.post(url+'/api/trades',{headers:{'X-Daybook':'1'},data:{payload}});
   assert.equal(response.status(),200);
   return (await response.json()).id;
  }
  const mainPosition=await addPosition({symbol:'BTC',market_type:'spot',entry_datetime:journalDay+'T08:00',exit_datetime:journalDay+'T10:00',entry_mental_state:'QA Grounded',exit_mental_state:'QA Archived calm',net_pnl:12});
  await addPosition({symbol:'ETH',entry_datetime:journalDay+'T09:00',entry_mental_state:'QA Grounded'});
  await addPosition({symbol:'SOL',entry_datetime:oldDay+'T09:00',exit_datetime:journalDay+'T11:00',entry_mental_state:'QA Not today',exit_mental_state:'QA Archived calm',net_pnl:-3});
  await page.reload();await go('journal');
  assert.match(await page.locator('[data-trade-phase=opening]').innerText(),/QA Grounded/);
  assert.match(await page.locator('[data-trade-phase=closing]').innerText(),/QA Archived calm/);
  assert.doesNotMatch(await page.locator('[data-trade-phase=opening]').innerText(),/QA Not today/);
  assert.match(await page.locator('.day-trades-net').innerText(),/\+9/);
  await page.locator('#journalTrades summary').click();
  await page.locator('#journalTrades [data-action=edit-trade][data-id="'+mainPosition+'"]').click();
  assert.equal(await page.inputValue('[name=exit_mental_state]'),'QA Archived calm');
  await page.click('#modalRoot .close');
  await page.locator('.journal-tabs [data-page=notes]').click();
  async function writeNote(title,body){
   const previous=await page.locator('#freeNoteForm').count()?await page.getAttribute('#freeNoteForm','data-note-id'):null;
   await page.click('[data-action=note-new]');
   await page.waitForFunction(id=>{const f=document.querySelector('#freeNoteForm');return f && f.dataset.noteId!==id && !f.closest('[inert]');},previous);
   await page.fill('#freeNoteForm [name=title]',title);
   await page.fill('#freeNoteForm [name=body]',body);
   await page.click('#freeNoteForm [type=submit]');
   await page.waitForFunction(title => [...document.querySelectorAll('#notesList button')].some(b=>b.textContent===title),title);
  }
  await writeNote('QA Seed','**آزمایش ماندگاری**');
  await writeNote('QA Link','The other note is [[QA Seed|linked here]].');
  await page.click('[data-action=note-mode][data-mode=preview]');
  await page.locator('.free-note-preview .wiki-link').click();
  await page.waitForFunction(()=>document.querySelector('#freeNoteForm [name=title]')?.value==='QA Seed');
  assert.match(await page.locator('.notes-backlinks').innerText(),/QA Link/);
  await page.fill('#notesSearch','آزمایش');
  await page.waitForFunction(()=>document.querySelectorAll('#notesList button').length===1);
  await page.reload();await go('notes');
  await page.getByText('QA Seed',{exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('#freeNoteForm [name=title]')?.value==='QA Seed');
  assert.equal(await page.inputValue('#freeNoteForm [name=body]'),'**آزمایش ماندگاری**');
  await go('time');await page.fill('#timerForm [name=minutes]','7');await page.click('#timerForm button');
  await page.waitForSelector('#remaining');await page.reload();await go('time');await page.waitForSelector('#remaining');
  await page.click('[data-action=stop-timer]');
  await page.click('[data-action=add-event]');
  await page.fill('#eventForm [name=event_date]','2099-01-03');await page.fill('#eventForm [name=title]','Review');
  await page.fill('#eventForm [name=event_time]','18:00');await page.selectOption('#eventForm [name=remind_minutes]','15');
  await page.click('#eventForm [type=submit]');await page.click('[data-action=edit-event]');
  assert.equal(await page.inputValue('#eventForm [name=remind_minutes]'),'15');await page.click('.close');
  const ics={name:'review.ics',mimeType:'text/calendar',buffer:Buffer.from('BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:u1\nDTSTART:20990103T160000\nSUMMARY:Imported review\nEND:VEVENT\nEND:VCALENDAR')};
  await page.setInputFiles('#icalFile',ics);await page.getByText('Imported review',{exact:true}).waitFor();
  await page.setInputFiles('#icalFile',ics);
  await page.waitForFunction(()=>document.querySelector('#toast').textContent.includes('۱')||document.querySelector('#toast').textContent.includes('1'));
  const api=async()=>await (await page.request.get(url+'/api/data',{headers:{'X-Daybook':'1'}})).json();
  assert.equal((await api()).events.filter(e=>e.ical_uid==='u1').length,1);
  const screens=process.env.DAYBOOK_SHOTS;
  if(screens)await fs.mkdir(screens,{recursive:true});
  for(const mode of ['dark','light','read']){
   const response=await page.request.post(url+'/api/settings',{headers:{'X-Daybook':'1'},data:{theme:mode}});
   assert(response.ok());await page.reload();await page.waitForFunction(m=>document.documentElement.dataset.theme===m,mode);
   for(const lang of ['fa','en']){
   if(await page.getAttribute('html','lang')!==lang){await page.click('#langBtn');await page.waitForFunction(l=>document.documentElement.lang===l,lang);}
   assert.equal(await page.innerText('#langBtn'),lang==='fa'?'EN':'FA');
   assert.match(await page.innerText('#headerClock'),/^\d{2}:\d{2}$/);
   assert.doesNotMatch(await page.innerText('#topDate'),/[۰-۹٠-٩]/);
   for(const width of [1246,924,390]){
    await page.setViewportSize({width,height:746});
    for(const id of ['home','journal','notes','goals','trades','analytics','calendar','time','rules','tools','variables','settings']){
     if(width<=820){await page.click('#mobileNav [data-action=more-menu]');await page.click('#modalRoot [data-page="'+id+'"]');}
     else await go(id);
     if(id==='home'||id==='analytics'){
      const ranges=await page.locator('.chart-ranges button').allTextContents();
      assert(ranges.length>=6);
      assert(ranges.every(range=>/^(24H|1W|1M|3M|6M|1Y|All)$/.test(range.trim())), id+' range labels');
     }
     const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2);
     assert(!overflow,lang+'/'+width+'/'+id+' horizontal overflow');
     assert((await page.locator('#view').innerText()).trim().length>20,id+' body');
     if(screens && lang==='fa' && ['home','journal','notes','trades','analytics','calendar','time','settings'].includes(id) && (mode==='dark'&&width===1246||mode==='read'&&width===390))await page.screenshot({path:path.join(screens,mode+'-'+id+'-'+width+'.png')});
    }
   }
   await page.setViewportSize({width:1246,height:746});
  }
  }
  await go('settings');
  await page.selectOption('[name=ui_size]','large');
  await page.selectOption('[name=density]','spacious');
  await page.click('#settingsForm [type=submit]');
  await page.waitForFunction(()=>document.documentElement.dataset.uiSize==='large');
  await page.setViewportSize({width:320,height:746});
  for(const id of ['home','journal','notes','goals','trades','analytics','calendar','time','rules','tools','variables','settings']){
   await page.click('#mobileNav [data-action=more-menu]');
   await page.click('#modalRoot [data-page="'+id+'"]');
   const overflow=await page.evaluate(()=>{
    if(document.documentElement.scrollWidth<=innerWidth+2)return '';
    const out=[...document.querySelectorAll('#view *')].filter(el=>{
     const r=el.getBoundingClientRect();
     return r.width && (r.right>innerWidth+2 || r.left < -2) && !el.closest('table');
    }).map(el=>el.tagName+'.'+el.className).slice(0,12);
    return document.documentElement.scrollWidth+'px · '+out.join(', ');
   });
   assert(!overflow,id+' with large text at 320px: '+overflow);
  }
  await page.setViewportSize({width:1246,height:746});
  await page.click('#findBtn');await page.locator('#pageSearch').waitFor();
  assert(await page.evaluate(()=>document.querySelector('.app').inert));
  await page.keyboard.press('Escape');
  assert(await page.evaluate(()=>document.activeElement.id==='findBtn' && !document.querySelector('.app').inert));
  const loginPassword='test-only local passphrase';
  await page.fill('#accessForm [name=password]',loginPassword);await page.fill('#accessForm [name=confirmation]',loginPassword);
  await page.click('#accessForm [type=submit]');await page.locator('[data-action=session-lock]').waitFor();
  let apiResp=await page.request.get(url+'/api/backup',{headers:{'X-Daybook':'1'}});
  assert.equal(apiResp.status(),401);
  if(process.env.DAYBOOK_TEST_PASSKEYS){
   const cdp=await page.context().newCDPSession(page);
   await cdp.send('WebAuthn.enable');
   await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}});
   await page.fill('#accessForm [name=current]',loginPassword);
   await page.click('[data-action=add-passkey]');
   await page.waitForFunction(()=>document.querySelector('[data-action=add-passkey]')?.textContent.includes('Replace'));
  }
  await page.click('[data-action=session-lock]');await page.waitForURL('**/login.html');
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='read');
  assert.equal(await page.locator('.login-brand').getAttribute('src'),'/assets/daybook.svg');
  if(process.env.DAYBOOK_TEST_PASSKEYS){
   await page.click('#key');await page.waitForURL(/\/$/);await go('settings');
   await page.click('[data-action=session-lock]');await page.waitForURL('**/login.html');
  }
  await page.fill('#unlock [name=password]',loginPassword);await page.click('#enter');await page.waitForSelector('#sideNav [data-page=settings]');
  console.log('PASS access gate, logout, password login'+(process.env.DAYBOOK_TEST_PASSKEYS?' and WebAuthn enrollment + login':''));
  assert.deepEqual(errors,[]);
  console.log('PASS logo upload and persistence, title, initials, hide/reset, theme controls, language, journal, notes and layouts (12 pages × 3 widths × 2 languages × 3 themes)');
 }finally{if(browser)await browser.close();server.kill();await stopped;await fs.rm(tmp,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1;});


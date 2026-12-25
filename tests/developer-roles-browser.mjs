import {requireBrowser} from './browser-skip.mjs';
// 開發者分級（站長／協作者）：登入表單、選單內容、限定車、湖底車庫、故事草稿頁與降級時的收回。
const {chromium,devices}=await requireBrowser(import.meta.url,'developer-roles-browser');
import {readFileSync} from 'node:fs';
import {serveRepo} from './serve-repo.mjs';
const base='http://127.0.0.1:8000/',shots=process.env.SHOTS;
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const context=await browser.newContext({...devices['iPhone 13 landscape'],serviceWorkers:'block'});
await serveRepo(context,base);
await context.route('https://api.github.com/**',r=>r.fulfill({json:[]}));
await context.route('**/developer-credentials.js',r=>r.fulfill({body:readFileSync(new URL('./developer-credentials-fixture.js',import.meta.url)),contentType:'text/javascript'}));
const hook="window.__r={spawn:id=>spawnLimitedCar(id),teleport:id=>teleport(id),s:()=>({drv:drivingCar?.spec.id??null,out:garageCars.cars.filter(c=>c.spec.limited&&!c.secret).map(c=>c.spec.id),access:lakeGarage.access(),allowed:lakeGarage.allowed.spec.id,barred:lakeGarage.cars.filter(c=>!lakeGarage.canDrive(c)).map(c=>c.spec.id)})};let previous=performance.now();";
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8').replace('let previous=performance.now();',hook);
await context.route(base,r=>r.fulfill({body:html,contentType:'text/html'}));
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
await page.goto(base);await page.waitForFunction('window.__r',null,{timeout:240000});
const s=()=>page.evaluate('window.__r.s()');
const login=async(pass,ok=true)=>{await page.locator('#developerEntry').evaluate(e=>e.click());await page.fill('#devPass',pass);await page.locator('#devLoginForm [type=submit]').click();
 if(ok)await page.waitForFunction("!document.getElementById('devLogin').open");else await page.waitForFunction("document.getElementById('devLoginStatus').textContent.includes('不正確')");};
const shown=sel=>page.locator(sel).evaluate(e=>!e.hidden);
const cars=()=>page.locator('#devVehicleDock [data-limited]').evaluateAll(a=>a.filter(b=>!b.hidden).map(b=>b.dataset.limited));
const openTools=()=>page.evaluate("document.getElementById('devOrbRecords').click()"),closeTools=()=>page.evaluate("document.getElementById('devPanel').close()");
// 訪客
let v=await s();assert(!v.access&&!['zx','rmp4'].includes(v.allowed)&&['zx','rmp4'].every(id=>v.barred.includes(id)),'visitor '+JSON.stringify(v));
await login('wrong',false);assert(!await shown('#devOrb'),'wrong password logged in');await page.evaluate("document.getElementById('devLogin').close()");
// 協作者
await login('test-helper-pass');assert(await shown('#devOrb'),'helper orb');
let list=await cars();assert(list.length===8&&!list.includes('zx')&&!list.includes('rmp4'),'helper cars '+list);
v=await s();assert(v.access&&v.barred.slice().sort().join()==='rmp4,zx',   // ZX stands in the lake garage too since 2026-12-23; both are the owner's
 'helper lake garage '+JSON.stringify(v));
await openTools();for(const id of ['#devJournal','#devJournalTab','#devMenu a[href*="story-events"]','#devMenu a[href*="story-seeds"]'])assert(!await shown(id),id+' visible to helper');
assert(await shown('#devReport')&&await shown('#devMenu a[href*="zones"]'),'helper keeps reports and zones');
if(shots)await page.screenshot({path:shots+'/helper-panel.png'});
await page.locator('#devReport').click();await page.fill('#devRecordTitle','測試');assert((await page.evaluate("JSON.parse(localStorage.getItem('nknu-developer-drafts-v1'))[0].type"))==='report','helper draft type');await closeTools();
await page.locator('#start button').filter({hasText:'開始探索'}).first().evaluate(e=>e.click());await page.waitForTimeout(500);
await page.evaluate("window.__r.teleport('gate')");
for(const id of ['zx','rmp4']){await page.evaluate(i=>window.__r.spawn(i),id);v=await s();assert(!v.out.length&&v.drv===null,'helper spawned '+id);}
await page.evaluate("window.__r.spawn('big-bull')");assert((await s()).drv==='big-bull','helper may drive big-bull');
await page.evaluate("document.getElementById('devOrb').click();document.getElementById('devVehicleDock').open=true;");await page.waitForTimeout(300);
if(shots)await page.screenshot({path:shots+'/helper-cars.png'});
// 站長；降級成協作者時收回站長限定車
await page.evaluate("import('./developer-auth.js').then(a=>a.setDeveloperRole('owner'))");
list=await cars();assert(list.length===10,'owner cars '+list);assert((await s()).barred.length===0,'owner lake garage');
await openTools();assert(await shown('#devJournal')&&await shown('#devMenu a[href*="story-events"]'),'owner menu');
if(shots)await page.screenshot({path:shots+'/owner-panel.png'});
await page.locator('#devJournal').click();await page.fill('#devRecordTitle','站長紀錄');await closeTools();
await page.evaluate("window.__r.spawn('rmp4')");assert((await s()).drv==='rmp4','owner drives rmp4');
await page.evaluate("import('./developer-auth.js').then(a=>a.setDeveloperRole('helper'))");
v=await s();assert(v.drv===null&&!v.out.length,'downgrade must take rmp4 back '+JSON.stringify(v));
assert(await page.inputValue('#devRecordTitle')===''&&!(await page.locator('#devDraftList').innerText()).includes('站長紀錄'),'owner draft visible to helper');
await page.evaluate("import('./developer-auth.js').then(a=>a.logoutDeveloper())");assert(!await shown('#devOrb')&&!(await s()).access,'logout');
// 獨立頁：故事草稿只給站長，編輯器兩級都可
const story=await context.newPage();story.on('pageerror',e=>errors.push(String(e)));await story.goto(base+'story-events.html');
await story.fill('input[type=password]','test-helper-pass');await story.locator('form button').last().click();await story.waitForFunction("document.body.textContent.includes('協作者無法開啟這一頁')");assert(await story.locator('#app').isHidden(),'helper opened story page');
await story.fill('input[type=password]','test-owner-pass');await story.locator('form button').last().click();await story.waitForFunction("!document.getElementById('app').hidden");
const editor=await context.newPage();await editor.goto(base+'floorplan-editor.html');await editor.fill('input[type=password]','test-helper-pass');await editor.getByRole('button',{name:'進入',exact:true}).click();await editor.waitForFunction("!document.querySelector('input[type=password]')");
// 公路頁的直接選車
const drive=await context.newPage();drive.on('pageerror',e=>errors.push(String(e)));await drive.goto(base+'drive.html');await drive.waitForSelector('#startActions a',{timeout:240000,state:'attached'});
const picks=async role=>{await drive.evaluate(r=>import('./developer-auth.js').then(a=>a.setDeveloperRole(r)),role);return (await drive.locator('#devModels').textContent()).includes('RMP4');};
assert(!await picks('helper')&&await picks('owner'),'drive picker');
assert(!errors.length,errors.join('\n'));
console.log('PASS: helper/owner login, menus, limited cars, lake garage, downgrade, story page, editor and drive picker');
await browser.close();

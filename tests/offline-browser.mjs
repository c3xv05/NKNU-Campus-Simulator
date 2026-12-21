// Offline backup (sw.js, offline.js, vendor/three): three.js comes from the site itself (no CDN request), and once
// the game was opened online it opens again with the network cut, from the copies kept on the device.
// Needs a static server on 127.0.0.1:8000 (serves this checkout as is; no route overrides, real service worker).
import {requireBrowser} from './browser-skip.mjs';
const base='http://127.0.0.1:8000/',shots=process.env.SHOT_DIR;
const {chromium}=await requireBrowser(import.meta.url,'offline-browser');
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const context=await browser.newContext({viewport:{width:1000,height:640}});
// The page skips the service worker for automated browsers; this test wants the real one.
await context.addInitScript(()=>{Object.defineProperty(Navigator.prototype,'webdriver',{get:()=>false});localStorage.setItem('nknu-onboarding-v1','done');});
const external=[];context.on('request',r=>{const u=new URL(r.url());if(u.host!=='127.0.0.1:8000')external.push(r.url());});
await context.route('https://api.github.com/**',r=>r.fulfill({json:[]}));
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
const ready=async()=>{await page.waitForFunction("!document.getElementById('play').disabled",null,{timeout:300000});};
await page.goto(base);await ready();
await page.waitForFunction('navigator.serviceWorker.controller!==null',null,{timeout:60000});
assert(!external.some(u=>u.includes('jsdelivr')),'three.js must not come from a CDN '+external.join(' '));
// second online visit: now every file goes through the worker and is kept
await page.reload();await ready();
const kept=await page.evaluate("caches.open('nknu-offline-v1').then(c=>c.keys()).then(k=>k.map(r=>new URL(r.url).pathname))");
for(const f of ['/','/vendor/three/build/three.module.js','/data/campus.json','/data/elevation.json'])assert(kept.includes(f),'kept on device: '+f+' (have '+kept.length+')');
// network cut: the game still loads and starts
await context.setOffline(true);
await page.reload();await ready();
await page.getByRole('button',{name:'開始探索',exact:true}).click();await page.waitForTimeout(1500);
const state=await page.evaluate("({toast:document.getElementById('travelToast').textContent,online:navigator.onLine,canvas:!!document.querySelector('#scene canvas')})");
assert(!state.online&&state.canvas&&state.toast.includes('離線'),'offline start '+JSON.stringify(state));
await page.locator('#driveSettingsMenu summary').click();await page.waitForFunction("/已保留/.test(document.getElementById('offlineNote').textContent)",null,{timeout:30000});
const note=await page.locator('#offlineNote').textContent();assert(/已保留 \d+ 個檔案/.test(note)&&note.includes('離線中'),'offline note '+note);
if(shots)await page.screenshot({path:shots+'/offline-start.png'});
// heping.html was never opened on this device: it is honestly unavailable offline (no stale fallback to another page)
const other=await context.newPage();const res=await other.goto(base+'heping.html').catch(e=>null);
assert(!res||!res.ok(),'a page never opened is not available offline');
assert(!errors.length,'page errors: '+errors.join('\n'));
await browser.close();
console.log('offline browser checks passed ('+kept.length+' files kept)');

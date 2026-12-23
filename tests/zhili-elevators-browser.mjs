import {requireBrowser} from './browser-skip.mjs';
// Zhili lifts in the page: E calls the car, the doors open, walking in shows the floor panel, a floor key carries the player.
// Needs a static server on 127.0.0.1:8000 and THREE_MODULE_PATH pointing at three@0.160.1's build. SHOTS=<dir> saves pictures.
const {chromium}=await requireBrowser(import.meta.url,'zhili-elevators-browser');
import {readFileSync} from 'node:fs';
const base='http://127.0.0.1:8000/',three=process.env.THREE_MODULE_PATH||'/tmp/three.module.js',shots=process.env.SHOTS,phone=!!process.env.PHONE;
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const context=await browser.newContext(phone?{viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:2}:{viewport:{width:900,height:600},deviceScaleFactor:shots?2:1});
await context.route('https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js',r=>r.fulfill({path:three,contentType:'text/javascript'}));
await context.route('https://api.github.com/**',r=>r.fulfill({json:[]}));
// Software rendering is far too slow for a ride, so frames are drawn only for the pictures; the page's own loop runs as usual.
const hook=`{const draw=renderer.render.bind(renderer);window.__draw=false;renderer.render=(...a)=>{if(window.__draw){draw(...a);window.__draws=(window.__draws??0)+1;}};const surf=planSurfaces(campus,terrain).find(s=>s.elevators),L=surf.elevators,F=surf.frame;window.__el={labels:L.labels,
 s:()=>({p:F.toDrawing(player.position.x,player.position.z),y:player.position.y,floor:surf.floors.findIndex(f=>Math.abs(player.position.y-f.y)<.3),cars:L.cars.map(c=>({id:c.id,floor:c.floor,phase:c.phase,open:c.open}))}),
 pose:(p,fi,to)=>{const w=F.toWorld(...p),t=F.toWorld(...to);player.position.set(w[0],surf.floors[fi].y+.08,w[1]);yaw=Math.atan2(-(t[0]-w[0]),-(t[1]-w[1]));motion.heading=yaw;player.rotation.y=yaw;}};}let previous=performance.now();`;
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8').replace('let previous=performance.now();',hook);
await context.route(u=>u.pathname==='/'||u.pathname==='/index.html',r=>r.fulfill({body:html,contentType:'text/html'}));
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
await page.goto(base);await page.waitForFunction('window.__el',null,{timeout:240000});
await page.getByRole('button',{name:'開始探索',exact:true}).click();
await page.addStyleTag({content:'.story-card,#onboarding{display:none!important}'});
const s=()=>page.evaluate('window.__el.s()'),shot=async n=>{if(shots){await page.evaluate('window.__draws=0;window.__draw=true');await page.waitForFunction('window.__draws>2',null,{timeout:120000});await page.screenshot({path:shots+'/'+(phone?'phone-':'')+n+'.png'});await page.evaluate('window.__draw=false');}};
const until=async(test,what,ms=60000)=>{const end=Date.now()+ms;for(;;){const v=await s();if(test(v))return v;assert(Date.now()<end,'timeout '+what+' '+JSON.stringify(v));await page.waitForTimeout(150);}};
const call=()=>phone?page.locator('#actionPad button').filter({hasText:'電梯'}).click():page.keyboard.press('KeyE');
const car=(v,id)=>v.cars.find(c=>c.id===id),panel=()=>page.locator('#liftPanel').isVisible();
// South bank, 1F: lobby at x 40.5, 南1's door centre y 49.55.
await page.evaluate('window.__el.pose([39.9,50.4],1,[42.2,50.4])');await page.waitForTimeout(1200);assert(!(await panel()),'no panel in the lobby');await shot('lobby-closed');
await page.evaluate('window.__el.pose([40.9,49.55],1,[42.2,49.55])');await page.waitForTimeout(600);
assert((await page.locator('#info').innerText()).includes('叫電梯'),'call hint');
await call();await until(v=>car(v,'南1').phase==='open','doors open');await shot('open');
await page.evaluate('window.__el.pose([43.3,49.55],1,[42.2,49.55])');await page.waitForTimeout(800);assert(await panel(),'floor panel inside the car');await shot('inside');
const before=await s();
if(phone)await page.locator('#liftPanel button',{hasText:'8F'}).click();else await page.keyboard.press('Digit8');
let v=await until(q=>q.floor===8&&car(q,'南1').phase==='open','ride to 8F');
assert(Math.abs(v.y-before.y-7*3.6)<.05&&Math.hypot(v.p[0]-before.p[0],v.p[1]-before.p[1])<.02,'carried straight up '+JSON.stringify([before,v]));await shot('8F');
await page.locator('#liftPanel button',{hasText:'B1'}).click();v=await until(q=>q.floor===0&&car(q,'南1').phase==='open','ride to B1');await shot('B1');
if(!phone){await page.evaluate('window.__el.pose([43.3,49.55],0,[40,49.55])');await page.keyboard.down('w');v=await until(q=>q.p[0]<41.3,'walk out');await page.keyboard.up('w');await page.waitForTimeout(400);assert(v.floor===0&&!(await panel()),'left the car on B1');}
await page.evaluate('window.__el.pose([49.7,27.6],5,[49.7,25.9])');await page.waitForTimeout(500);await shot('north-5F');
assert(!errors.length,errors.join('\n'));await browser.close();console.log('PASS: Zhili lifts in the page');

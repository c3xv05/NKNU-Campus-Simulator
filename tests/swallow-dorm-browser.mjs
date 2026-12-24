// 燕窩 in the page: the place search finds a bedroom, a lift ride 1F -> 7F, the developer floor cut lists B1–7F, phone layout without errors.
// Needs a static server on 127.0.0.1:8000 and THREE_MODULE_PATH pointing at three@0.160.1's build. SHOTS=<dir> saves pictures. PHONE=1: landscape phone.
import {requireBrowser} from './browser-skip.mjs';
import {readFileSync} from 'node:fs';
const {chromium}=await requireBrowser(import.meta.url,'swallow-dorm-browser');
const base='http://127.0.0.1:8000/',three=process.env.THREE_MODULE_PATH||'/tmp/three.module.js',shots=process.env.SHOTS,phone=!!process.env.PHONE;
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const context=await browser.newContext(phone?{viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:1}:{viewport:{width:1100,height:680},deviceScaleFactor:1});
await context.route('https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js',r=>r.fulfill({path:three,contentType:'text/javascript'}));
await context.route('https://api.github.com/**',r=>r.fulfill({json:[]}));
await context.addInitScript(()=>localStorage.setItem('nknu-onboarding-v1','done'));
// As in zhili-elevators-browser: frames are drawn only for the pictures, the page's own loop runs as usual.
const hook=`{const draw=renderer.render.bind(renderer);window.__draw=false;renderer.render=(...a)=>{if(window.__draw){draw(...a);window.__draws=(window.__draws??0)+1;}};
 const surf=planSurfaces(campus,terrain).find(s=>s.osm===DORM_OSM),bank=surf.liftSurfaces.find(b=>b.osm.endsWith('-C')),L=bank.elevators,F=bank.frame;
 window.__dorm={floors:()=>buildingFloors(THREE,scene,campus,terrain,DORM_OSM).floors.map(f=>f.label),info:()=>({...renderer.info.render}),
 s:()=>({p:F.toDrawing(player.position.x,player.position.z),y:player.position.y,floor:bank.floors.findIndex(f=>Math.abs(player.position.y-f.y)<.3),cars:L.cars.map(c=>({id:c.id,floor:c.floor,phase:c.phase,open:c.open,o:c.opening,sh:c.shaft}))}),
 pose:(p,fi,to)=>{const w=F.toWorld(...p),t=F.toWorld(...to);player.position.set(w[0],bank.floors[fi].y+.08,w[1]);yaw=Math.atan2(-(t[0]-w[0]),-(t[1]-w[1]));motion.heading=yaw;player.rotation.y=yaw;}};}let previous=performance.now();`;
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8').replace('let previous=performance.now();',()=>hook);
await context.route(u=>u.pathname==='/'||u.pathname==='/index.html',r=>r.fulfill({body:html,contentType:'text/html'}));
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errors.push(m.text());});
await page.goto(base+'?time=10');await page.waitForFunction('window.__dorm',null,{timeout:240000});
await page.getByRole('button',{name:'開始探索',exact:true}).click();
await page.addStyleTag({content:'.story-card{display:none!important}'});
const s=()=>page.evaluate('window.__dorm.s()'),shot=async n=>{if(shots){await page.evaluate('window.__draws=0;window.__draw=true');await page.waitForFunction('window.__draws>0',null,{timeout:120000});await page.screenshot({path:shots+'/'+(phone?'phone-':'')+n+'.png'});await page.evaluate('window.__draw=false');}};
const until=async(test,what,ms=60000)=>{const end=Date.now()+ms;for(;;){const v=await s();if(test(v))return v;assert(Date.now()<end,'timeout '+what+' '+JSON.stringify(v));await page.waitForTimeout(150);}};
assert((await page.evaluate('window.__dorm.floors().join()'))==='B1,1F,2F,3F,4F,5F,6F,7F','floor cut storeys');
await page.evaluate("document.getElementById('roomSearchOpen').click()");
const box=page.locator('input[type=search],#roomSearch input,#roomSearchPanel input').filter({visible:true}).first();await box.fill('燕窩 315');await page.waitForTimeout(400);
const body=await page.locator('body').innerText();assert(/燕窩[\s\S]{0,40}315|315[\s\S]{0,40}燕窩/.test(body),'the search finds 燕窩 315');
await page.getByRole('button',{name:'傳送',exact:true}).filter({visible:true}).first().click();await page.waitForTimeout(500);
assert(await page.evaluate('window.__dorm.s().y')>30,'arrives on 3F');await shot('room-315');
let v=await s();const c=v.cars[0],mid=(c.o[1]+c.o[3])/2,front=c.o[0]-.7,centre=(c.sh[0]+c.sh[2])/2;
await page.evaluate(a=>window.__dorm.pose(...a),[[front,mid],1,[centre,mid]]);await page.waitForTimeout(600);
if(phone)await page.locator('#actionPad button').filter({hasText:'電梯'}).click();else await page.keyboard.press('KeyE');
await until(v=>v.cars[0].phase==='open'||v.cars[1].phase==='open','doors open');await shot('lift-open');
v=await s();const car=v.cars.find(q=>q.phase==='open'),y=(car.o[1]+car.o[3])/2;
await page.evaluate(a=>window.__dorm.pose(...a),[[centre,y],1,[front,y]]);await page.waitForTimeout(800);
const before=await s();await page.locator('.lift-panel:visible button',{hasText:'7F'}).click();
v=await until(q=>q.floor===7&&q.cars.find(k=>k.id===car.id).phase==='open','ride to 7F');assert(Math.abs(v.y-before.y-6*3.3)<.05,'carried straight up');await shot('lift-7F');
assert(!errors.length,errors.join('\n'));await browser.close();console.log('PASS: 燕窩 in the page'+(phone?' (phone)':''));

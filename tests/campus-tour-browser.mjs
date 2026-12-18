// Automatic guided tour (campus-tour.js): start from the cover button, the camera flies the stops while
// the player stays put, keys steer the tour only, Esc hands the camera back; ?tour=loop autostarts and wraps.
// Needs a static server on 127.0.0.1:8000 and THREE_DIR pointing at an installed three@0.160.1 package.
// Screenshots go to SHOT_DIR when it is set.
// Without Playwright or the server (e.g. the plain-node CI job) it reports SKIP instead of failing.
import {createRequire} from 'node:module';
import {readFileSync,existsSync} from 'node:fs';
const base='http://127.0.0.1:8000/',threeDir=process.env.THREE_DIR||'/tmp/node_modules/three',shots=process.env.SHOT_DIR;
let chromium;
try{({chromium}=createRequire(import.meta.url)('playwright'));await fetch(base+'campus-tour.js');}   // run with NODE_PATH=$(npm root -g) if not installed locally
catch{console.log('SKIP campus-tour-browser: needs Playwright and a static server on '+base);process.exit(0);}
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const hook="window.__tour={s:()=>({active:tour.active,paused:tour.state.paused,index:tour.state.index,phase:tour.state.phase,time:tour.state.time,n:tour.shots.length,title:document.querySelector('#tourOverlay .tour-title').textContent,overlay:!document.getElementById('tourOverlay').hidden,touring:document.body.classList.contains('touring'),tools:getComputedStyle(document.getElementById('tools')).display,cam:cam.position.toArray(),pos:player.position.toArray(),fogFar:scene.fog.far,camFar:cam.far}),jump:(i,t)=>tour.goTo(i,t??0)};let previous=performance.now();";
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8').replace('let previous=performance.now();',hook);
async function open(query=''){
 const context=await browser.newContext({viewport:{width:1100,height:680}});
 await context.route('https://cdn.jsdelivr.net/npm/three@0.160.1/**',r=>{
  const file=threeDir+new URL(r.request().url()).pathname.replace('/npm/three@0.160.1','');
  return existsSync(file)?r.fulfill({path:file,contentType:'text/javascript'}):r.abort();
 });
 await context.route('https://api.github.com/**',r=>r.fulfill({json:[]}));
 await context.route(u=>u.pathname==='/'||u.pathname==='/index.html',r=>r.fulfill({body:html,contentType:'text/html'}));
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(base+query);await page.waitForFunction('window.__tour',null,{timeout:240000});
 return {page,errors,context};
}
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
{
 const {page,errors,context}=await open(process.env.TOUR_QUERY||'');
 const s=()=>page.evaluate('window.__tour.s()');
 await page.waitForFunction("!document.getElementById('tourStart').disabled",null,{timeout:240000});
 const before=await s();assert(!before.active&&before.n===13,'tour idle with 13 stops '+JSON.stringify(before));
 await page.getByRole('button',{name:'🎬 觀看自動導覽'}).click();
 await page.waitForTimeout(2500);
 let v=await s();
 assert(v.active&&v.overlay&&v.touring&&v.tools==='none','tour UI should take over '+JSON.stringify(v));
 assert(v.title==='校門口'&&v.index===0,'first stop is the gate '+v.title);
 assert(v.camFar>1000,'far plane widened for aerial shots');
 if(shots)await page.screenshot({path:shots+'/tour-01-gate.png'});
 // keys steer the tour, not the player
 const pos0=v.pos;await page.keyboard.down('w');await page.waitForTimeout(800);await page.keyboard.up('w');
 v=await s();assert(dist(v.pos,pos0)<.01,'player must not move during the tour');
 const t0=v.time,cam0=v.cam;await page.waitForTimeout(1500);v=await s();assert(v.time>t0&&dist(v.cam,cam0)>.001,'camera should be flying '+(v.time-t0));
 await page.keyboard.press('Space');const p1=(await s()).time;await page.waitForTimeout(900);v=await s();
 assert(v.paused&&Math.abs(v.time-p1)<1e-6,'space pauses the tour');
 await page.keyboard.press('Space');
 await page.keyboard.press('ArrowRight');v=await s();assert(v.index===1&&v.title==='映月湖','→ goes to the next stop '+v.title);
 const ids=['gate','lake','jiyuan','canteen','yongxu','plaza','bio','technology','yanwo','field','biyin','library'];
 for(const [i,name] of process.env.TOUR_ALL?ids.map((id,i)=>[i,id]).slice(1):[[2,'jiyuan'],[5,'plaza'],[6,'bio'],[11,'library']]){
  await page.evaluate(`window.__tour.jump(${i},4)`);await page.waitForTimeout(1500);
  v=await s();assert(v.index===i&&v.phase==='orbit','jumped to stop '+i);
  if(shots)await page.screenshot({path:`${shots}/tour-${String(i+1).padStart(2,'0')}-${name}.png`});
 }
 await page.evaluate('window.__tour.jump(12,6)');await page.waitForTimeout(1500);v=await s();
 assert(v.title==='燕巢校區全景'&&v.cam[1]-v.pos[1]>150,'overview flies high '+JSON.stringify(v.cam));
 assert(v.fogFar>1000,'fog pushed back for the overview '+v.fogFar);
 if(shots)await page.screenshot({path:shots+'/tour-13-overview.png'});
 // single play ends by itself after the last stop
 await page.evaluate('window.__tour.jump(12,11.97)');await page.waitForFunction('!window.__tour.s().active',null,{timeout:120000});v=await s();
 assert(!v.active&&!v.touring&&v.tools!=='none','single tour ends after the overview '+JSON.stringify(v));
 assert(v.fogFar===650&&v.camFar===900,'fog and far plane restored');
 await page.waitForFunction('(()=>{const v=window.__tour.s();return Math.hypot(v.cam[0]-v.pos[0],v.cam[2]-v.pos[2])<20;})()',null,{timeout:120000});v=await s();assert(dist(v.cam,v.pos)<20,'camera returns to the player '+dist(v.cam,v.pos));
 // G starts it again, Esc stops
 await page.keyboard.press('g');v=await s();assert(v.active,'G starts the tour');
 await page.keyboard.press('Escape');v=await s();assert(!v.active&&!v.overlay,'Esc ends the tour');
 assert(!errors.length,'page errors: '+errors.join('\n'));
 await context.close();
}
{
 const {page,errors,context}=await open('?tour=loop');
 const s=()=>page.evaluate('window.__tour.s()');
 await page.waitForFunction('window.__tour.s().active',null,{timeout:240000});
 let v=await s();assert(v.touring&&v.title==='校門口','?tour=loop autostarts');
 await page.evaluate('window.__tour.jump(12,11.97)');await page.waitForFunction("window.__tour.s().phase==='travel'",null,{timeout:120000});v=await s();
 assert(v.active&&v.index===12&&v.phase==='travel','loop flies back toward the gate '+JSON.stringify(v));
 await page.keyboard.press('ArrowRight');v=await s();assert(v.active&&v.index===0,'loop wraps to the gate');
 assert(!errors.length,'page errors: '+errors.join('\n'));
 await context.close();
}
await browser.close();
console.log('campus tour browser checks passed');

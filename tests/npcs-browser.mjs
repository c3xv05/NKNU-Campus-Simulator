// NPCs and quests (npcs.js, user 2026-12-07): the three NPCs stand off the road and can be talked to
// with E; the freshman follows, goes ahead when the player rides or teleports, and finishes at the
// library; the tour stamps in order; turkeys are photographed from >= 5 m by day and hidden at night;
// the 抽水站之謎 quest follows the lake-garage notes; J opens the quest log.
// Serves the repository from disk through Playwright routes; needs THREE_MODULE_PATH pointing at three@0.160.1's build.
// Optional SHOTS=<dir> saves screenshots for a visual check.
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');   // run with NODE_PATH=$(npm root -g) if not installed locally
import {readFileSync} from 'node:fs';
import {serveRepo} from './serve-repo.mjs';
const base='http://127.0.0.1:8000/',three=process.env.THREE_MODULE_PATH||'/tmp/three.module.js',shots=process.env.SHOTS;
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
async function open(viewport,query=''){
  const context=await browser.newContext(viewport);
  await serveRepo(context,base);
  await context.route('https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js',r=>r.fulfill({path:three,contentType:'text/javascript'}));
  await context.route('https://api.github.com/**',r=>r.fulfill({json:[]}));
  const hook="window.__t={gameplay,canStand,roadNetwork,walkHeight,places,player,teleport,placePlayer,setYaw:v=>{yaw=v},guide:()=>guide.target,info:()=>info.textContent};let previous=performance.now();";
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8').replace('let previous=performance.now();',hook);
  for(const url of [base,base+'index.html',base+'index.html'+query])await context.route(url,r=>r.fulfill({body:html,contentType:'text/html'}));
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(base+'index.html'+query);await page.waitForFunction('window.__t',null,{timeout:240000});
  await page.evaluate(()=>localStorage.removeItem('nknu-quests-v1'));
  await page.getByRole('button',{name:'開始探索',exact:true}).click();await sleep(600);
  return {page,errors,context};
}
const {page,errors}=await open({viewport:{width:1100,height:720}},'?time=10');
const ev=(f,a)=>page.evaluate(f,a),shot=async n=>{if(shots)await page.screenshot({path:`${shots}/${n}.png`});};
const npcPos=id=>ev(i=>{const n=__t.gameplay.npcs.find(n=>n.id===i);return {...n.pos};},id);
const standBy=async(p,dx,dz,yaw)=>{await ev(([p,dx,dz,yaw])=>__t.placePlayer({x:p.x+dx,y:__t.walkHeight(p.x+dx,p.z+dz),z:p.z+dz},'',yaw),[p,dx,dz,yaw]);await sleep(600);};
const press=async(...keys)=>{for(const k of keys){await page.keyboard.press(k);await sleep(200);}};
const status=id=>ev(i=>[__t.gameplay.log.status(i),__t.gameplay.log.step(i)],id);

// 1. Every NPC stands on walkable ground, clear of the carriageway.
const spots=await ev(()=>__t.gameplay.npcs.map(n=>{const r=__t.roadNetwork.nearest(n.pos.x,n.pos.z);return {id:n.id,ok:__t.canStand(n.pos.x,n.pos.z),road:r?r.d-r.width/2:99};}));
for(const s of spots)assert(s.ok&&s.road>1,'NPC spot '+JSON.stringify(s));

// 2. Freshman: talk, accept, follows; riding sends them ahead; arrival + thanks completes.
await ev(()=>__t.teleport('gate'));await sleep(800);await shot('gate');
let f=await npcPos('freshman');await standBy(f,1.2,1.2,Math.PI*.25);
assert(await ev(()=>__t.gameplay.actionLabel(__t.player.position,'walk'))==='對話','no talk action near the freshman');
assert((await ev(()=>__t.info())).includes('小禾'),'no talk prompt');
await press('e');assert(await page.locator('#npcDialog').isVisible(),'dialog did not open');await shot('dialog');
await press('e','1');assert((await page.locator('#npcDialog').innerText()).includes('跟在你後面'),'accept line missing');await press('e');
assert(!(await page.locator('#npcDialog').isVisible()),'dialog stayed open');
assert(JSON.stringify(await status('freshman'))==='["active",0]','freshman not accepted');
assert((await ev(()=>__t.guide()?.owner))==='freshman','no guide to the library');
assert((await ev(()=>__t.gameplay.npcs[0].mode))==='follow','freshman not following');
// Headless frames are slow, so walk by moving the player in small steps (as walking would).
const f0=await npcPos('freshman');
for(let i=0;i<16;i++){await ev(()=>{const p=__t.player.position;p.z-=.35;p.y=__t.walkHeight(p.x,p.z);});await sleep(120);}
await sleep(1500);
const f1=await npcPos('freshman'),p1=await ev(()=>({...__t.player.position}));
assert(Math.hypot(f1.x-f0.x,f1.z-f0.z)>.2,'freshman did not follow');
assert(Math.hypot(p1.x-f1.x,p1.z-f1.z)<4,'freshman fell behind');
await press('r');await sleep(500);await press('r');
assert((await ev(()=>__t.gameplay.npcs[0].mode))==='ahead','riding did not send the freshman ahead');
await ev(()=>__t.teleport('library'));await sleep(900);
assert(JSON.stringify(await status('freshman'))==='["active",1]','arrival at the library not detected');
f=await npcPos('freshman');await standBy(f,1,1,0);await press('e','e','e');
assert((await status('freshman'))[0]==='done','freshman quest not completed');

// 3. Historian: accepts the mystery; the hint guides to a note.
const h=await npcPos('historian');await standBy(h,-1.5,0,-Math.PI/2);await shot('historian');
await press('e','e','e','1');await press('e');
assert(JSON.stringify(await status('mystery'))==='["active",0]','mystery not accepted');
await press('e','2');
assert((await ev(()=>__t.guide()))?.label==='提示：最近的紙條','hint did not guide to a note');await press('e');

// 4. Senior and tour: stamps only in order.
const s=await npcPos('senior'),cy=-2.42;await standBy(s,Math.sin(cy)*2.4,Math.cos(cy)*2.4,cy);await shot('senior');   // in front of the canteen door, camera away from the wall
await press('e','e','e','1','e');
assert(JSON.stringify(await status('tour'))==='["active",0]','tour not accepted');
const near=name=>ev(n=>{const p=__t.places.find(p=>p.name===n);for(const [x,z] of p.ring)for(const [dx,dz] of [[6,0],[-6,0],[0,6],[0,-6]])if(__t.canStand(x+dx,z+dz)){__t.placePlayer({x:x+dx,y:__t.walkHeight(x+dx,z+dz),z:z+dz},'',0);return true;}return false;},name);
await near('致理大樓');await sleep(500);
assert(JSON.stringify(await status('tour'))==='["active",0]','out-of-order stop stamped');
for(const [i,name] of ['詠絮樓','寰宇大樓','高斯大樓','致理大樓','科技大樓'].entries()){assert(await near(name),'no spot near '+name);await sleep(500);assert((await status('tour'))[1]===i+1,'stamp '+name);}
assert((await status('tour'))[0]==='done','tour not completed');

// 5. Turkeys: visible by day, too-close is refused, three photos finish the quest.
await ev(()=>__t.placePlayer({x:-32,y:__t.walkHeight(-32,-366),z:-366},'',0));await sleep(900);
assert(await ev(()=>__t.gameplay.turkeys.every(t=>t.group.visible)),'turkeys hidden by day');
assert((await status('turkey'))[0]==='active','sighting did not add the turkey quest');
const aim=()=>ev(()=>{const t=__t.gameplay.turkeys[0],p=__t.player.position;__t.setYaw(Math.atan2(-(t.x-p.x),-(t.z-p.z)));});
await aim();await sleep(300);await shot('turkeys');
for(let i=0;i<3;i++){await aim();await sleep(300);assert(await ev(()=>__t.gameplay.actionLabel(__t.player.position,'walk'))==='拍照','no photo action');await press('e');await sleep(2200);}
assert((await status('turkey'))[0]==='done','three photos did not finish: '+JSON.stringify(await ev(()=>__t.gameplay.log.data('turkey'))));
// Walking right up to a turkey scares it away.
await ev(()=>{const t=__t.gameplay.turkeys[1];__t.placePlayer({x:t.x+2,y:__t.walkHeight(t.x+2,t.z),z:t.z},'',Math.PI/2);});await sleep(500);
assert(await ev(()=>{const t=__t.gameplay.turkeys[1],p=__t.player.position;return t.flee>0||Math.hypot(t.x-p.x,t.z-p.z)>2.3;}),'turkey did not move away');

// 6. Quest log.
await press('j');assert(await page.locator('#questDialog').isVisible(),'J did not open the quest log');await shot('questlog');
assert((await page.locator('#questDialog li').count())===4,'quest log entries');await press('j');
assert(!(await page.locator('#questDialog').isVisible()),'J did not close the quest log');
assert(!errors.length,'page errors: '+errors.join('\n'));

// 7. Night: turkeys go home; phone layout shows the dialog above the controls.
const night=await open({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1},'?time=22');
await night.page.evaluate(()=>__t.placePlayer({x:-32,y:__t.walkHeight(-32,-366),z:-366},'',0));await sleep(900);
assert(await night.page.evaluate(()=>__t.gameplay.turkeys.every(t=>!t.group.visible)),'turkeys out at night');
await night.page.evaluate(()=>__t.teleport('gate'));await sleep(700);
const nf=await night.page.evaluate(()=>({...__t.gameplay.npcs[0].pos}));
await night.page.evaluate(p=>__t.placePlayer({x:p.x+1.2,y:__t.walkHeight(p.x+1.2,p.z+1.2),z:p.z+1.2},'',Math.PI*.25),nf);await sleep(600);
await night.page.locator('#padAct').click();await sleep(400);
const box=await night.page.locator('#npcDialog').boundingBox();
assert(box&&box.y+box.height<=844&&box.x>=0&&box.x+box.width<=390,'phone dialog off screen '+JSON.stringify(box));
if(shots)await night.page.screenshot({path:`${shots}/phone-dialog.png`});
assert(!night.errors.length,'phone page errors: '+night.errors.join('\n'));
await browser.close();
console.log('npcs browser ok');

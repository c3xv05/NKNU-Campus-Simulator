import {requireBrowser} from './browser-skip.mjs';
// ZX custom car (vehicles/zx): a developer summons it, the Blender-made ZX.glb loads and replaces the
// placeholder, the wheels and the steering wheel follow the driving, V looks through its own modelled
// cabin (no drive-cockpit.js overlay), T (or the phone 敞篷 button) folds the roof away, and the gate accepts the car.
// Needs a static server on 127.0.0.1:8000 and THREE_DIR pointing at an installed three@0.160.1 package.
// Screenshots go to SHOT_DIR when it is set.
import {createRequire} from 'node:module';
const {chromium}=await requireBrowser(import.meta.url,'zx-car-browser');
import {readFileSync,existsSync} from 'node:fs';
const base='http://127.0.0.1:8000/',threeDir=process.env.THREE_DIR||'/tmp/node_modules/three',shots=process.env.SHOT_DIR;
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const context=await browser.newContext({viewport:{width:1000,height:640}});
await context.route('https://cdn.jsdelivr.net/npm/three@0.160.1/**',r=>{
  const file=threeDir+new URL(r.request().url()).pathname.replace('/npm/three@0.160.1','');
  return existsSync(file)?r.fulfill({path:file,contentType:'text/javascript'}):r.abort();
});
await context.route('https://api.github.com/**',r=>r.fulfill({json:[]}));
const hook="window.__zx={door:()=>{const c=garageCars.cars.find(c=>c.spec.id==='zx'&&!c.secret);return c?{open:c.mesh.userData.doorOpen('L'),loaded:!!c.mesh.getObjectByName('ZX_body')}:null;},busy:()=>zxBoard.busy(),seated:()=>avatar.isSeated(),avatarVisible:()=>avatar.group.visible,s:()=>{const c=drivingCar,u=c?.mesh.userData;return{rpm:u?.zx?.engine?.rpm,gear:u?.zx?.engine?.label,screen:!!u?.zx?.screen,lit:u?.zx?.console?.lit??null,lever:u?.zx?.lever?.rotation.z??null,trip:u?.zx?.trip??0,mirror:u?.zx?.mirror?.count??-1,needle:u?.zx?.needles?.rpm?.quaternion.w??1,pass:!!u?.zx?.pass,snd:!!u?.soundReady,shifts:u?.zx?.engine?.shifts??0,load:u?.zx?.engine?.load??0,ownSnd:!!ownEngine,drv:c?.id??null,loaded:!!c?.mesh.getObjectByName('ZX_body'),cockpit:!!carCockpit,visible:!!c?.mesh.visible,roof:u?.zx?.roofOn,roofP:u?.zx?.roof??-1,rig:!!u?.zx?.roofRig,front:u?.zx?.roofRig?.front.pivot.position.toArray()??null,roofBtn:!document.getElementById('padRoof').hidden,roofParts:u?.zx?.roofParts.length??0,pivots:u?.frontPivots.length??0,spin:u?.spinMeshes.map(m=>m.rotation.x)??[],steer:c?.steer??0,wheel:u?.zx?.steeringWheel?.quaternion.toArray()??null,speed:motion.speed,gate:gateVehicle(),cam:cam.position.toArray(),pos:player.position.toArray()};},mirrorSet:()=>{const u=drivingCar.mesh.userData,ms=u.zx.mirror.set,out={};for(let i=0;i<12;i++)u.renderMirror(renderer,scene);for(const [k,m] of Object.entries(ms)){const px=new Uint8Array(64*64*4);renderer.readRenderTargetPixels(m.target,(m.target.width-64)>>1,(m.target.height-64)>>1,64,64,px);const c=new Set();for(let i=0;i<px.length;i+=4)c.add(px[i]<<16|px[i+1]<<8|px[i+2]);out[k]={n:m.count,live:m.glass.material===m.live,colours:c.size,door:m.glass.parent===u.zx.doors[k]?.node};}u.renderMirror(renderer,scene,false);out.off=Object.values(ms).every(m=>m.glass.material===m.plain);let hidden=0;drivingCar.mesh.traverse(o=>{if(!o.visible)hidden++;});out.hidden=hidden;return out;},hiddenNow:()=>{let n=0;drivingCar.mesh.traverse(o=>{if(!o.visible)n++;});return n;},mirrorNow:()=>{for(let i=0;i<4;i++)if(drivingCar.mesh.userData.renderMirror(renderer,scene))return drivingCar.mesh.visible&&renderer.shadowMap.autoUpdate&&renderer.getRenderTarget()===null;return false;},spawn:id=>spawnLimitedCar(id),pose:(x,z,h)=>{player.position.set(x,walkHeight(x,z),z);yaw=h;motion.heading=h;player.rotation.y=h;},view:()=>toggleView()};let previous=performance.now();";
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8').replace('let previous=performance.now();',hook);
await context.route(u=>u.pathname==='/'||u.pathname==='/index.html',r=>r.fulfill({body:html,contentType:'text/html'}));
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
await page.goto(base);await page.waitForFunction('window.__zx',null,{timeout:240000});
await page.getByRole('button',{name:'開始探索',exact:true}).click();
const s=()=>page.evaluate('window.__zx.s()');
const until=async(test,ms=120000)=>{const end=Date.now()+ms;for(;;){const v=await s();if(test(v))return v;assert(Date.now()<end,'timeout '+JSON.stringify(v));await page.waitForTimeout(300);}};
await page.evaluate("import('./developer-auth.js').then(a=>a.setDeveloperRole('owner'))");
await page.evaluate("window.__zx.spawn('zx')");
// ZX parks beside the player; E opens the scissor door (1.2 s), the character steps in, the door closes
const doorState=()=>page.evaluate('window.__zx.door()');
for(const end=Date.now()+120000;!(await doorState())?.loaded;){assert(Date.now()<end,'ZX model did not load');await page.waitForTimeout(300);}
assert((await s()).drv===null,'ZX must not be boarded on spawn');
await page.keyboard.press('e');
let maxOpen=0,sawThird=false,sawSeated=false;
for(const end=Date.now()+240000;;){const d=await doorState(),b=await page.evaluate('window.__zx.busy()');maxOpen=Math.max(maxOpen,d.open);if(await page.evaluate('window.__zx.seated()'))sawSeated=true;if(!b&&(await s()).drv==='zx')break;assert(Date.now()<end,'boarding did not finish');await page.waitForTimeout(250);}
assert(maxOpen>.95,'driver door should open fully '+maxOpen);
assert((await doorState()).open<.05,'door should be closed after boarding');
assert(sawSeated&&await page.evaluate('window.__zx.avatarVisible()'),'driver should sit visibly in the seat');
let v=await until(x=>x.drv==='zx'&&x.loaded);
assert(!v.cockpit,'ZX must not use the shared drive-cockpit overlay');
assert(v.pivots===2&&v.spin.length===4,'wheels should be wired '+JSON.stringify(v));
assert(v.roof===true&&v.roofParts>=2,'roof panel should be present '+JSON.stringify(v));
assert(v.gate==='zx','ZX may leave the campus gate (user 2026-12-23) '+v.gate);
await page.waitForTimeout(800);
if(shots)await page.screenshot({path:shots+'/zx-game-chase.png'});
// drive forward and steer: wheels spin, steering wheel turns
await page.keyboard.down('w');await page.keyboard.down('d');await page.waitForTimeout(1500);
v=await s();await page.keyboard.up('d');await page.keyboard.up('w');
assert(v.speed>1,'ZX should accelerate '+v.speed);
assert(v.screen&&v.rpm>1000&&/^[1-5]$/.test(v.gear),'live cluster should follow the speed '+JSON.stringify([v.screen,v.rpm,v.gear]));
assert(v.pass&&Math.abs(v.needle)<.995,'dial needle should leave its rest pose '+v.needle);
assert(v.lit&&!v.lit.roof&&v.lever>.02&&v.trip>0,'console should follow the car '+JSON.stringify([v.lit,v.lever,v.trip]));
assert(v.spin.some(a=>Math.abs(a)>.1),'wheels should spin '+JSON.stringify(v.spin));
assert(Math.abs(v.steer)>.05&&v.wheel&&Math.abs(v.wheel[3])<.999,'steering wheel should turn '+JSON.stringify(v));
// own V8: generated loops are playing (the shared car engine is off for ZX)
await until(x=>x.snd&&x.ownSnd,60000);
// folding roof: T folds the panel behind the seats in 3 s, T again unfolds it
assert(v.rig,'roof rig should be built');
const restFront=v.front;
await page.keyboard.press('t');
v=await until(x=>x.roof===false&&x.roofP>.4&&x.roofP<.7,240000);
if(shots)await page.screenshot({path:shots+'/zx-game-folding.png'});
v=await until(x=>x.roofP===1&&x.lit?.roof,240000);
assert(v.front[0]<restFront[0]-.6&&v.front[1]<restFront[1],'front panel should be stowed behind the seats '+JSON.stringify([restFront,v.front]));
if(shots)await page.screenshot({path:shots+'/zx-game-open.png'});
await page.keyboard.press('t');
v=await until(x=>x.roof===true&&x.roofP===0,240000);
assert(Math.hypot(v.front[0]-restFront[0],v.front[1]-restFront[1])<1e-6,'roof should return to its rest pose');
// first-person: own cabin, mesh stays visible, eye at the driver's seat
await page.evaluate('window.__zx.view()');await page.waitForTimeout(1500);
v=await s();
assert(v.visible&&!v.cockpit,'first person should look through the ZX cabin');
const dy=v.cam[1]-v.pos[1];assert(dy>.85&&dy<1.25,'eye height '+dy);
// live rear-view mirror: skipped at the lowest quality, so ask for one image here
assert(await page.evaluate('window.__zx.mirrorNow()'),'mirror should render and restore the car, shadows and target');
// side mirrors (user 2026-12-25): all three glasses live, the outer two ride on their doors, nothing of the car stays hidden
const hiddenBefore=await page.evaluate('window.__zx.hiddenNow()'),mir=await page.evaluate('window.__zx.mirrorSet()');
for(const k of ['C','L','R'])assert(mir[k]?.n>0&&mir[k].live&&mir[k].colours>8&&(k==='C'||mir[k].door),'mirror '+k+' '+JSON.stringify(mir));
assert(mir.off&&mir.hidden===hiddenBefore,'mirrors off / car parts restored '+JSON.stringify([mir,hiddenBefore]));
await page.waitForTimeout(600);
if(shots)await page.screenshot({path:shots+'/zx-game-cockpit.png'});
// back to third person, stop, and get out: door lifts, character steps out, door closes
await page.evaluate('window.__zx.view()');await page.waitForTimeout(300);
await page.keyboard.press('s');await page.waitForTimeout(100);
await until(x=>Math.abs(x.speed)<.3,20000);
await page.keyboard.press('e');
maxOpen=0;
for(const end=Date.now()+240000;;){const d=await doorState();maxOpen=Math.max(maxOpen,d.open);if(!(await page.evaluate('window.__zx.busy()'))&&(await s()).drv===null&&d.open<.05)break;assert(Date.now()<end,'getting out did not finish '+JSON.stringify(d));await page.waitForTimeout(250);}
assert(maxOpen>.95,'door should open to get out');
assert(!(await page.evaluate('window.__zx.seated()')),'character should be standing after getting out');
if(shots)await page.screenshot({path:shots+'/zx-game-out.png'});
assert(!errors.length,'page errors: '+errors.join(' | '));
await browser.close();
console.log('ZX browser checks passed');

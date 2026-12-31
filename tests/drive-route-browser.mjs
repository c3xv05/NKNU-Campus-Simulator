import {requireBrowser} from './browser-skip.mjs';
// 燕巢 ⇄ 和平 drive (user 2026-12-04): an air wall closes each campus gate; near it a driver is
// asked whether to go to the other campus, and only then can the car drive out, straight onto the
// road (no teleport). drive.html refuses to start without a handoff (cars cannot be summoned),
// drives like the campus cars, has an autopilot with time multiplier (manual is 1×), a minimap,
// stops at red lights, and drives straight into the other campus, where the car stays drivable;
// the trip back works the same way. Scooters are refused for the highway; the surface route via
// 民族路 (user 2026-12-05) takes scooters, which ride the whole way and arrive still riding.
// Serves the repository from disk through Playwright routes (no local server needed); needs THREE_MODULE_PATH pointing at three@0.160.1's build.
import {createRequire} from 'node:module';
const {chromium}=await requireBrowser(import.meta.url,'drive-route-browser');
import {readFileSync} from 'node:fs';
import {serveRepo} from './serve-repo.mjs';
const base='http://127.0.0.1:8000/',three=process.env.THREE_MODULE_PATH||'/tmp/three.module.js';
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const context=await browser.newContext({viewport:{width:1100,height:760}});
await serveRepo(context,base);
await context.route('https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js',r=>r.fulfill({path:three,contentType:'text/javascript'}));
await context.route('https://api.github.com/**',r=>r.fulfill({json:[]}));
const hook="window.__drive={teleport:id=>teleport(id),enterFirstCar:()=>{const c=garageCars.cars.find(c=>!c.spec.limited);enterCar(c);return c.spec.id;},moveTo:(x,z)=>{player.position.x=x;player.position.z=z;if(drivingCar){drivingCar.x=x;drivingCar.z=z;}},heading:h=>{motion.heading=h;if(drivingCar)drivingCar.yaw=h;},gateBlocks:(a,b,c,d)=>gateBlocks(a,b,c,d),state:()=>({x:player.position.x,z:player.position.z,driving:drivingCar&&drivingCar.spec.id,visitor:drivingCar&&drivingCar.id==='visitor',speed:motion.speed,gateOpen,gateRoute,riding:motion.riding,active})};let previous=performance.now();";
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8').replace('let previous=performance.now();',hook);
for(const url of [base,base+'index.html'])await context.route(url,r=>r.fulfill({body:html,contentType:'text/html'}));
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
const drive=expr=>page.evaluate(expr);

// 1. drive.html without a handoff: no way to start (visitor).
await page.goto(base+'drive.html');
await page.waitForSelector('#startActions a',{timeout:60000});
assert(await page.locator('#startActions button').count()===0,'visitor could start without a handoff');
assert((await page.locator('#startText').innerText()).includes('不能召喚'),'missing no-summon notice');
assert(await page.locator('#devPicker').isHidden(),'developer picker visible to visitors');

// 2. Yanchao gate: air wall for walkers and scooters; a driver is asked, then drives out.
await page.goto(base);await page.waitForFunction('window.__drive',null,{timeout:180000});
await page.getByRole('button',{name:'開始探索',exact:true}).click({timeout:120000});
await drive("window.__drive.teleport('gate')");await page.waitForTimeout(400);
assert(await drive('window.__drive.gateBlocks(-268,520,-268,530)'),'walker passed the gate air wall');
assert(await page.locator('#departHeping').isHidden(),'prompt shown while walking');
await page.keyboard.press('r');await page.waitForTimeout(400);
assert(await page.locator('#departHeping').isVisible(),'no prompt on a scooter at the gate');
assert(await page.locator('#departHepingButton').isDisabled(),'scooter allowed onto the highway');
assert(await page.locator('#departSurfaceButton').isEnabled(),'scooter may not take the surface route');
assert(await drive('window.__drive.gateBlocks(-272,524,-272,527)'),'scooter passed the gate air wall');
await page.keyboard.press('r');await page.waitForTimeout(300);
const model=await drive('window.__drive.enterFirstCar()');await page.waitForTimeout(300);
assert(await page.locator('#departHeping').isHidden(),'prompt shown inside the garage');
await drive('window.__drive.moveTo(-272,515)');await page.waitForTimeout(400);
assert((await page.locator('#departHepingNote').innerText()).includes('要前往和平校區')&&await page.locator('#departHepingButton').isEnabled()&&await page.locator('#departSurfaceButton').isEnabled(),'no question at the gate');
assert(await drive('window.__drive.gateBlocks(-272,524,-272,527)'),'closed gate let the car out');
await drive('window.__drive.heading(Math.PI)');await page.locator('#departHepingButton').click();await page.waitForTimeout(200);
assert(!(await drive('window.__drive.gateBlocks(-272,524,-272,527)')),'opened gate still blocks the car');
await Promise.all([page.waitForURL(/drive\.html\?route=highway/),drive('window.__drive.moveTo(-272,530)')]);

// 3. Drive: starts by itself where the car left the gate, same model, heading towards Heping.
await page.waitForFunction('window.driveDebug&&driveDebug.car.spec',null,{timeout:60000});await page.waitForTimeout(600);
let st=await drive('({id:driveDebug.car.spec.id,s:driveDebug.car.s,dir:driveDebug.car.dir,chunks:driveDebug.chunks.size,len:driveDebug.route.length,auto:driveDebug.car.autopilot})');
assert(st.id===model,'vehicle changed '+st.id+' vs '+model);
assert(st.dir===1&&st.s>0&&st.s<12&&!st.auto,'start pose '+JSON.stringify(st));
assert(st.chunks>=4,'chunks '+st.chunks);assert(st.len>23500&&st.len<25500,'length '+st.len);
assert(await page.locator('#minimapBox').isVisible(),'no minimap');
// manual driving: campus-style throttle and steering, fixed 1×
await page.keyboard.press('5');
assert(await drive('driveDebug.car.mult')===5&&await page.locator('#multipliers button:has-text("5×")').isDisabled(),'multiplier usable while driving manually');
// (wait for the result, not a fixed time: software rendering runs the simulation slower than the clock)
await page.keyboard.down('KeyW');await page.waitForTimeout(1500);await page.waitForFunction(`driveDebug.car.s>${st.s+5}`,null,{timeout:20000}).catch(()=>{});await page.keyboard.up('KeyW');
const manual=await drive('({s:driveDebug.car.s,v:driveDebug.car.v})');
assert(manual.s>st.s+5&&manual.v>3,'manual throttle '+JSON.stringify(manual));
// autopilot: real limits, multiplier allowed
await page.keyboard.press('c');await page.keyboard.press('4');await page.waitForTimeout(3000);
const auto=await drive('({s:driveDebug.car.s,mult:driveDebug.car.mult,auto:driveDebug.car.autopilot})');
assert(auto.auto&&auto.mult===10&&auto.s>manual.s+60,'autopilot '+JSON.stringify(auto));
for(const s of [3000,8000,14000,17000,21000,22500,24000]){
  await drive(`driveDebug.jumpTo(${s})`);await page.waitForTimeout(900);
  const c=await drive('({chunks:driveDebug.chunks.size,s:driveDebug.car.s})');
  assert(c.chunks>=2&&c.s>s-40&&c.s<s+900,'stream at '+s+' '+JSON.stringify(c));
}
// real speed limits (OSM maxspeed): 國1 100, 國10 100/80, city 50
const lim=await drive('[10000,12000,19000,23000].map(s=>driveDebug.route.frame(s).limit)');
assert(lim.join()==='100,80,100,50','limits '+lim);
// the car rides on the 鼎金 ramp, raised above the ground on the OSM ramp's deck
await drive('driveDebug.jumpTo(16650)');await page.waitForTimeout(500);
const fly=await drive('(()=>{const c=driveDebug.car,r=driveDebug.route,f=r.frame(c.s);return {y:c.mesh.position.y,road:r.heightAt(c.s,c.u),g:f.groundY,id:r.id,name:f.name.name};})()');
assert(fly.name==='鼎金系統交流道'&&Math.abs(fly.y-fly.road)<0.2&&fly.road-fly.g>1.5,'not on the 鼎金 ramp: '+JSON.stringify(fly));
// autopilot stops at a red light; running one by hand warns
const red=`(()=>{const j=driveDebug.route.signals.find(j=>j.s>2000&&j.s<5000);driveDebug.car.simTime=((42-j.s*0.37)%70+70)%70+70;return j;})()`;
const sig=await drive(`(()=>{driveDebug.setMultiplier(1);const j=${red};driveDebug.jumpTo(j.stopS-60);for(const t of driveDebug.traffic)t.mesh.parent&&t.mesh.parent.remove(t.mesh);driveDebug.traffic.length=0;driveDebug.car.v=0;return {stopS:j.stopS};})()`);
await page.waitForTimeout(9000);
await page.waitForFunction('driveDebug.car.v<0.6',null,{timeout:30000}).catch(()=>{});
const stopped=await drive('({front:driveDebug.car.s+driveDebug.car.spec.len/2,v:driveDebug.car.v})');
assert(stopped.front<=sig.stopS+0.2&&stopped.front>sig.stopS-25&&stopped.v<0.6,'autopilot did not stop at red '+JSON.stringify(stopped)+' '+sig.stopS);
assert((await page.locator('#signalHint').innerText()).includes('紅燈'),'no red-light hint');
await drive(`(()=>{const j=${red};driveDebug.setAutopilot(false,true);driveDebug.jumpTo(j.stopS-driveDebug.car.spec.len/2-3);driveDebug.car.v=14;})()`);
await page.waitForTimeout(700);
assert((await page.locator('#toast').innerText()).includes('闖紅燈'),'no red-light warning');
// turning back (autopilot) heads for Yanchao
await drive('driveDebug.setAutopilot(true,true);driveDebug.turnBack()');
// (on the freeway the car moves onto 國道北上, which runs that way: drive-network.js)
const tb=await drive('({dir:driveDebug.car.dir,nav:driveDebug.nav.id})');
assert(tb.dir===-1||(tb.nav==='highway-north'&&tb.dir===1),'turn back failed '+JSON.stringify(tb));
await drive('driveDebug.turnBack()');
assert(await drive('driveDebug.route.id')==='highway'&&await drive('driveDebug.car.dir')===1,'second turn back');

// 4. Reaching the Heping gate drives straight in; the car stays drivable there.
await drive('driveDebug.setAutopilot(true,true);driveDebug.jumpTo(driveDebug.route.length-80)');
await page.waitForURL(/heping\.html/,{timeout:60000});
await page.waitForFunction('window.hepingDrive&&window.hepingDrive.driving',null,{timeout:120000});await page.waitForTimeout(800);
const hp=await drive('({id:hepingDrive.car.spec.id,x:hepingDrive.player.position.x,z:hepingDrive.player.position.z,start:document.getElementById("start").hidden})');
assert(hp.id===model&&hp.start,'Heping arrival '+JSON.stringify(hp));
assert(hp.x>-145&&hp.x<-110&&hp.z>-30&&hp.z<10,'arrived away from the gate '+JSON.stringify(hp));
await page.keyboard.press('e');await page.waitForTimeout(300);
assert(!(await drive('hepingDrive.driving')),'cannot leave the car at Heping');
assert(await drive("JSON.parse(sessionStorage.getItem('nknu-heping-car')).vehicle")===model,'parked car not kept');
await page.keyboard.press('e');await page.waitForTimeout(300);
assert(await drive('hepingDrive.driving'),'cannot re-enter the car at Heping');

// 5. Heping gate: closed boundary until agreed; then out onto the real northbound highway route, back to Yanchao.
// the closed gate holds a scooter at the gate line, though the campus boundary lies further out (2026-12-31)
await drive('hepingDrive.player.position.set(-135,0,-14.2);hepingDrive.yaw=1.933;hepingDrive.carMotion.heading=1.933;hepingDrive.speed=0');await page.keyboard.down('KeyW');await page.waitForTimeout(2500);await page.keyboard.up('KeyW');
const held=await drive("import('./campus-link.js').then(m=>m.gateSide('heping',hepingDrive.player.position.x,hepingDrive.player.position.z).out)");
assert(held>-1.5&&held<.4,'closed Heping gate does not hold the scooter: '+held);
await drive('hepingDrive.player.position.set(-141,0,-12)');await page.waitForTimeout(500);
assert((await page.locator('#departNote').innerText()).includes('要前往燕巢校區')&&await page.locator('#departButton').isEnabled(),'no question at the Heping gate');
await drive("hepingDrive.carMotion.heading=1.933;hepingDrive.openGate('highway')");
await Promise.all([page.waitForURL(/drive\.html\?route=highway-north/,{timeout:20000}),drive('hepingDrive.player.position.set(-145,0,-10)')]);
await page.waitForFunction('window.driveDebug&&driveDebug.car.spec',null,{timeout:60000});await page.waitForTimeout(600);
const back=await drive('({dir:driveDebug.car.dir,s:driveDebug.car.s,len:driveDebug.route.length,id:driveDebug.car.spec.id})');
assert(back.dir===1&&back.s<20&&back.id===model,'trip back '+JSON.stringify(back));
assert((await page.locator('#progressText').innerText()).includes('燕巢'),'destination not Yanchao');
await drive('driveDebug.setAutopilot(true,true);driveDebug.jumpTo(driveDebug.route.length-80)');
await page.waitForURL(/index\.html/,{timeout:60000});
await page.waitForFunction('window.__drive&&window.__drive.state().driving',null,{timeout:180000});
const yc=await drive('window.__drive.state()');
assert(yc.driving===model&&yc.visitor&&yc.active&&yc.z<526&&yc.z>495,'Yanchao arrival '+JSON.stringify(yc));
assert(await drive("sessionStorage.getItem('nknu-campus-arrival')")===null,'arrival not consumed');

// 6. Surface route (民族路) by scooter: out of the Yanchao gate, ride to Heping, ride back.
await drive("window.__drive.teleport('gate')");await page.waitForTimeout(400);
if((await drive('window.__drive.state()')).driving)await page.keyboard.press('e');
if(!(await drive('window.__drive.state()')).riding)await page.keyboard.press('r');
await page.waitForTimeout(300);
await drive('window.__drive.moveTo(-272,515);window.__drive.heading(Math.PI)');await page.waitForTimeout(400);
assert((await drive('window.__drive.state()')).riding,'not riding at the gate');
await page.locator('#departSurfaceButton').click({timeout:120000});await page.waitForTimeout(200);
const gs=await drive('window.__drive.state()');assert(gs.gateOpen&&gs.gateRoute==='surface','surface gate '+JSON.stringify(gs));
assert(!(await drive('window.__drive.gateBlocks(-272,524,-272,527)')),'opened gate still blocks the scooter');
await Promise.all([page.waitForURL(/drive\.html\?route=surface/),drive('window.__drive.moveTo(-272,530)')]);
await page.waitForFunction('window.driveDebug&&driveDebug.car.spec',null,{timeout:60000});await page.waitForTimeout(600);
const sc=await drive('({id:driveDebug.car.spec.id,dir:driveDebug.car.dir,s:driveDebug.car.s,len:driveDebug.route.length,road:document.getElementById("roadName").textContent})');
assert(sc.id==='scooter'&&sc.dir===1&&sc.s<12&&sc.len>23000&&sc.len<24500,'surface start '+JSON.stringify(sc));
// at the 高楠公路 overpass the autopilot scooter rides the 機車專用道 bridge beside the deck (user 2026-12-10)
await drive('driveDebug.jumpTo(12120);driveDebug.setAutopilot(true,true);driveDebug.setMultiplier(1)');await page.waitForTimeout(3000);
const sp=await drive('(()=>{const c=driveDebug.car,r=driveDebug.route,f=r.frame(c.s),p=r.scooterAt(c.s,1);return {s:c.s,u:c.u,pu:p&&p.u,outer:f.outer,y:c.mesh.position.y,deck:f.y};})()');
assert(sp.pu&&Math.abs(sp.u-sp.pu)<0.6&&sp.u>sp.outer+1&&Math.abs(sp.y-0.03-sp.deck)<0.05&&sp.deck>3,'scooter bridge '+JSON.stringify(sp));
// scooters keep to the outermost lane on the autopilot, never above 90 km/h; 民族一路 has a median island
await drive('driveDebug.jumpTo(19000);driveDebug.setAutopilot(true,true);driveDebug.setMultiplier(5)');await page.waitForTimeout(2500);
const sl=await drive('(()=>{const c=driveDebug.car,f=driveDebug.route.frame(c.s);return {lane:c.lane,lanes:Math.round(f.lanes),u:c.u,outer:f.outer,island:f.island,name:f.name.name,limit:f.limit};})()');
assert(sl.name==='民族一路'&&sl.island>2&&sl.lane===sl.lanes-1&&sl.u>sl.outer-3.5,'scooter lane '+JSON.stringify(sl));
assert(sl.limit===50,'民族一路 limit '+sl.limit);
// 快慢車道分隔: the scooter rides the slow road beyond the separator island
assert(await drive('(()=>{const c=driveDebug.car,f=driveDebug.route.frame(c.s);return f.sep>0.6&&c.u>f.ownA+f.fast*f.laneW+f.sep;})()'),'scooter not on the slow road');
assert(await page.locator('#minimapBox').isVisible(),'no minimap on the surface route');
// roadside landmarks (OSM, generic models) are built in the streamed chunks around the car
const lm=await drive('(()=>{const n=[];for(const g of driveDebug.chunks.values())g.traverse(o=>{if(o.name.startsWith("landmark:")&&o.children.length)n.push(o.name.slice(9));});return n;})()');
assert(lm.length>=3,'no landmarks near 民族一路 '+JSON.stringify(lm));
await drive('driveDebug.setAutopilot(false,true);driveDebug.car.v=40');await page.keyboard.down('KeyW');await page.waitForTimeout(1500);await page.keyboard.up('KeyW');
assert(await drive('driveDebug.car.v')<=90/3.6+0.01,'scooter faster than 90 km/h');
// neither the separator island (快慢車道) nor the median island can be crossed outside a junction;
// the scooter turns left at an angle (still heading forward) from the slow road, then from the fast lane
const sepX=await drive('(()=>{const r=driveDebug.route,j=r.signals.find(j=>j.s>18500&&r.cs.island[j.i]>2&&r.frame(j.s-j.boxHalf-40).sep>0.6);const s=j.s-j.boxHalf-40;driveDebug.jumpTo(s);const c=driveDebug.car,f=r.frame(c.s);c.heading+=Math.PI/2-0.35;c.v=6;return {s,edge:f.ownA+f.fast*f.laneW+f.sep};})()');
await page.waitForTimeout(1500);
assert(await drive('driveDebug.car.u')>sepX.edge&&await drive('driveDebug.car.dir')===1,'scooter crossed the separator island');
await drive(`(()=>{driveDebug.jumpTo(${sepX.s});const c=driveDebug.car,f=driveDebug.route.frame(c.s);const u=f.ownA+0.5*f.laneW;c.u=u;c.x=f.x-f.tz*u;c.z=f.z+f.tx*u;c.heading+=Math.PI/2-0.35;c.v=6;})()`);
await page.waitForTimeout(1500);
assert(await drive('driveDebug.car.u')>0&&await drive('driveDebug.car.dir')===1,'scooter crossed the median island');
await drive('driveDebug.setAutopilot(true,true);driveDebug.jumpTo(driveDebug.route.length-80)');
await page.waitForURL(/heping\.html/,{timeout:60000});
await page.waitForFunction('window.hepingDrive&&window.hepingDrive.riding',null,{timeout:120000});await page.waitForTimeout(600);
const hr=await drive('({x:hepingDrive.player.position.x,z:hepingDrive.player.position.z,driving:hepingDrive.driving})');
assert(!hr.driving&&hr.x>-145&&hr.x<-110&&hr.z>-30&&hr.z<10,'Heping scooter arrival '+JSON.stringify(hr));
await drive('hepingDrive.player.position.set(-141,0,-12);hepingDrive.yaw=1.933;hepingDrive.speed=0');await page.waitForTimeout(500);
assert(await page.locator('#departButton').isDisabled()&&await page.locator('#departSurfaceButton').isEnabled(),'Heping scooter route choice');
await drive("hepingDrive.openGate('surface')");
await Promise.all([page.waitForURL(/drive\.html\?route=surface/,{timeout:20000}),drive('hepingDrive.player.position.set(-145,0,-10)')]);
await page.waitForFunction('window.driveDebug&&driveDebug.car.spec',null,{timeout:60000});await page.waitForTimeout(600);
const sb=await drive('({dir:driveDebug.car.dir,s:driveDebug.car.s,len:driveDebug.route.length,id:driveDebug.car.spec.id})');
assert(sb.dir===-1&&sb.s>sb.len-15&&sb.id==='scooter','surface trip back '+JSON.stringify(sb));
await drive('driveDebug.setAutopilot(true,true);driveDebug.jumpTo(80)');
await page.waitForURL(/index\.html/,{timeout:60000});
await page.waitForFunction('window.__drive&&window.__drive.state().riding',null,{timeout:180000});
const yr=await drive('window.__drive.state()');
assert(yr.riding&&!yr.driving&&yr.active&&yr.z<526&&yr.z>495,'Yanchao scooter arrival '+JSON.stringify(yr));
// 6b. 平面道路「國10下」 (user 2026-12-10): the first gate choice; under the 國10 viaduct the road has a
// wide planted median with the decks above it; the scooter rides the whole way to Heping.
await drive('window.__drive.moveTo(-272,515);window.__drive.heading(Math.PI)');await page.waitForTimeout(400);
const order=await page.locator('#departHeping button').evaluateAll(bs=>bs.map(b=>b.id));
assert(order[0]==='departN10Button'&&await page.locator('#departN10Button').isEnabled(),'國10下 not the first gate choice '+order);
await page.locator('#departN10Button').click();await page.waitForTimeout(200);
assert((await drive('window.__drive.state()')).gateRoute==='surface-n10','n10 gate');
await Promise.all([page.waitForURL(/drive\.html\?route=surface-n10/),drive('window.__drive.moveTo(-272,530)')]);
// read the start at once and move on: the test's scooter leaves the gate nearly across the road and
// would roll back over the gate line (back into campus) within about half a second
const n10=await (await page.waitForFunction('window.driveDebug&&driveDebug.car.spec&&({id:driveDebug.car.spec.id,dir:driveDebug.car.dir,s:driveDebug.car.s,len:driveDebug.route.length})',null,{timeout:60000})).jsonValue();
assert(n10.id==='scooter'&&n10.dir===1&&n10.s<12&&n10.len>23500&&n10.len<24800,'n10 start '+JSON.stringify(n10));
await drive('driveDebug.jumpTo(13600);driveDebug.setAutopilot(true,true);driveDebug.setMultiplier(1)');await page.waitForTimeout(3000);
const uv=await drive('(()=>{const c=driveDebug.car,r=driveDebug.route,f=r.frame(c.s);let deck=0;for(const g of driveDebug.chunks.values())g.traverse(o=>{if(o.name==="viaduct-underside")deck++;});return {name:f.name.name,island:f.island,u:c.u,ownA:f.ownA,outer:f.outer,under:r.underDeck[r.indexAt(c.s)],deck,lane:c.lane,lanes:Math.round(f.lanes)};})()');
assert(uv.name.startsWith('澄觀路')&&uv.island>20&&uv.under===1&&uv.deck>0&&uv.u>uv.ownA&&uv.u<uv.outer&&uv.lane===uv.lanes-1,'under the 國10 viaduct '+JSON.stringify(uv));
// 大中一路 at 鼎金 (user 2026-12-21): westbound on its layer-2 viaduct over 國1 and the ramps; back the
// other way the scooter rides eastbound 大中一路's own road (bridge, embankment) and rejoins the route
await drive('driveDebug.jumpTo(16900)');await page.waitForTimeout(600);
const dz=await drive('(()=>{const c=driveDebug.car,r=driveDebug.route,f=r.frame(c.s);return {id:r.id,name:f.name.name,h:c.mesh.position.y-f.groundY,opp:f.opp};})()');
assert(dz.id==='surface-n10'&&dz.name==='大中一路'&&dz.h>12&&dz.opp<0.1,'大中一路 westbound viaduct '+JSON.stringify(dz));
await drive('driveDebug.jumpTo(17700);driveDebug.turnBack();driveDebug.setMultiplier(5);window.__seq=[driveDebug.route.id];window.__far=0');
await page.waitForFunction("(()=>{const id=driveDebug.route.id;if(window.__seq.at(-1)!==id)window.__seq.push(id);if(!driveDebug.route.full)window.__far=Math.max(window.__far,-driveDebug.net.byId['surface-n10'].project(driveDebug.car.x,driveDebug.car.z,null).u);return id==='surface-n10'&&driveDebug.car.s<16200;})()",null,{timeout:120000,polling:'raf'});
const east=await drive('({seq:window.__seq.join(" → "),far:window.__far,dir:driveDebug.car.dir,nav:driveDebug.nav.id})');
assert(east.seq==='surface-n10 → ix:bp-dazhong-east → surface-n10'&&east.far>200&&east.dir===-1&&east.nav==='surface-n10','大中一路 eastbound bypass '+JSON.stringify(east));
await drive('driveDebug.turnBack();driveDebug.setMultiplier(1)');
assert(await drive('driveDebug.car.dir')===1,'turn back to Heping');
await drive('driveDebug.setAutopilot(true,true);driveDebug.jumpTo(driveDebug.route.length-80)');
await page.waitForURL(/heping\.html/,{timeout:60000});
await page.waitForFunction('window.hepingDrive&&window.hepingDrive.riding',null,{timeout:120000});await page.waitForTimeout(600);
const hn=await drive('({x:hepingDrive.player.position.x,z:hepingDrive.player.position.z})');
assert(hn.x>-145&&hn.x<-110&&hn.z>-30&&hn.z<10,'Heping arrival by 國10下 '+JSON.stringify(hn));
// a scooter handoff is refused on the highway
await drive(`sessionStorage.setItem('nknu-drive-handoff',JSON.stringify({route:'highway',vehicle:'scooter',from:'yanchao',pos:[3,6],heading:Math.PI,speed:0,at:Date.now()}))`);
await page.goto(base+'drive.html?route=highway');await page.waitForSelector('#startActions a',{timeout:60000});
assert(!(await drive('!!(window.driveDebug&&driveDebug.car.spec)')),'scooter allowed onto the highway');

// 7. Developer-limited supercars may also take the highway (user 2026-12-04).
for(const id of ['big-bull','super-truck']){
  await drive(`sessionStorage.setItem('nknu-drive-handoff',JSON.stringify({route:'highway',vehicle:'${id}',from:'yanchao',pos:[3,6],heading:Math.PI,speed:0,at:Date.now()}))`);
  await page.goto(base+'drive.html?route=highway');
  await page.waitForFunction('window.driveDebug&&driveDebug.car.spec',null,{timeout:60000});
  const got=await drive('({id:driveDebug.car.spec.id,inScene:!!driveDebug.car.mesh.parent})');
  assert(got.id===id&&got.inScene,'limited model '+id+' '+JSON.stringify(got));
}
// 8. One road network (user 2026-12-11): leave 國10 at 仁武 down the OSM ramp onto 澄觀路 (the
// 國10下 surface route), and come back up the entrance ramp onto 國10 northbound; scooters stay off ramps.
async function rideStrip(vehicle,startRoute,way,k0,steps){
  await drive(`sessionStorage.setItem('nknu-drive-handoff',JSON.stringify({route:'${startRoute}',vehicle:'${vehicle}',from:'yanchao',at:Date.now()}))`);
  await page.goto(base+'drive.html?route='+startRoute);
  await page.waitForFunction('window.driveDebug&&driveDebug.car.spec',null,{timeout:60000});
  await drive(`(()=>{const d=driveDebug,r=d.net.roads.find(r=>!r.full&&r.strip.ways.includes(${way})),k=${k0},c=d.car,tr=d.route;
    c.x=r.x[k];c.z=r.z[k];c.heading=Math.atan2(-r.tx[k],-r.tz[k]);const p=tr.project(c.x,c.z,null);c.s=p.s;c.u=p.u;c.dir=1;c.v=12;c.laneKeep=false;d.setAutopilot(false,true);})()`);   // the driver steers onto the ramp (no lane keeping)
  const roads=[];
  // a ramp leaving the road here is taken only while the wheel is held toward it (user 2026-12-14)
  const side=await drive(`(()=>{const d=driveDebug,e=(d.route.exitRamps||[]).find(e=>e.ramp.strip.ways.includes(${way})&&e.dir===d.car.dir);return e?e.side:0;})()`);
  const key=side>0?'KeyD':side<0?'KeyA':null;
  if(key)await page.keyboard.down(key);
  for(let t=0;t<steps;t++){
    await drive(`(()=>{const c=driveDebug.car,r=driveDebug.route;c.v=Math.max(c.v,${vehicle==='scooter'?8:14});if(!r.full){const f=r.frame(Math.max(0,Math.min(r.length,c.s)));c.heading=Math.atan2(-f.tx,-f.tz);}})()`);
    await page.waitForTimeout(400);
    const id=await drive('driveDebug.route.id');if(roads[roads.length-1]!==id)roads.push(id);
    if(key&&id.startsWith('ix:'))await page.keyboard.up(key);
    if(roads.length>1&&!id.startsWith('ix:'))break;   // joined a route
  }
  if(key)await page.keyboard.up(key);
  return {roads,nav:await drive('driveDebug.nav.id'),dir:await drive('driveDebug.car.dir'),warns:await drive('driveDebug.car.noScooterWarns'),url:page.url()};
}
const off=await rideStrip(model,'highway',155021905,30,150);
assert(off.roads.some(r=>r.startsWith('ix:155021905'))&&off.roads.at(-1)==='surface-n10'&&off.nav==='surface-n10'&&off.dir===1&&off.url.includes('route=surface-n10'),'國10 → 仁武 exit → 澄觀路 '+JSON.stringify(off));
const on=await rideStrip(model,'surface-n10',155021908,3,150);
assert(on.roads.includes('ix:155021908-275625586')&&on.roads.at(-1)==='highway-north'&&on.nav==='highway-north'&&on.dir===1,'澄觀路 → 仁武 entrance → 國10 north '+JSON.stringify(on));
// change route on the way (user 2026-12-12): driving 國10下 toward Heping with lane keeping on, a car
// keeping its lane drives on past 仁武; one steering left (the entrance climbs from the lanes into the
// median to the 國10 deck) takes the ramp and ends on 國10 southbound
async function n10Ramp(steerKey){
  await drive(`sessionStorage.setItem('nknu-drive-handoff',JSON.stringify({route:'surface-n10',vehicle:'${model}',from:'yanchao',at:Date.now()}))`);
  await page.goto(base+'drive.html?route=surface-n10');
  await page.waitForFunction('window.driveDebug&&driveDebug.car.spec',null,{timeout:60000});
  await drive('(()=>{driveDebug.jumpTo(12380);driveDebug.setAutopilot(false,true);driveDebug.car.v=12;})()');
  await drive("window.__seq=[];window.__seqTimer=setInterval(()=>{const id=driveDebug.route.id;if(window.__seq.at(-1)!==id)window.__seq.push(id);},16)");
  await page.keyboard.down('KeyW');
  if(steerKey){
    await page.waitForFunction('driveDebug.car.s>12440',null,{timeout:60000,polling:'raf'});
    await page.keyboard.down(steerKey);
    await page.waitForFunction("driveDebug.route.id!=='surface-n10'||driveDebug.car.s>12800",null,{timeout:60000,polling:'raf'});
    await page.keyboard.up(steerKey);
  }
  await page.waitForFunction("driveDebug.route.id.startsWith('highway')||(driveDebug.route.id==='surface-n10'&&driveDebug.car.s>12800)",null,{timeout:120000,polling:'raf'});
  await page.keyboard.up('KeyW');
  return {seq:(await drive('clearInterval(window.__seqTimer),window.__seq')).join(' → '),nav:await drive('driveDebug.nav.id')};
}
const keep=await n10Ramp(null);
assert(keep.seq==='surface-n10'&&keep.nav==='surface-n10','國10下 past 仁武 in lane '+JSON.stringify(keep));
const take=await n10Ramp('KeyA');
assert(take.seq==='surface-n10 → ix:155021906-759519562 → highway'&&take.nav==='highway','國10下 → 仁武 entrance (keys) → 國10 south '+JSON.stringify(take));
// a lane-change tap beside the 仁武 entrance, either way, keeps the car under 國10 (user 2026-12-14:
// the car was pulled onto the freeway)
for(const [at,k] of [[12520,'KeyA'],[12560,'KeyA'],[12520,'KeyD']]){
  await drive(`sessionStorage.setItem('nknu-drive-handoff',JSON.stringify({route:'surface-n10',vehicle:'${model}',from:'yanchao',at:Date.now()}))`);
  await page.goto(base+'drive.html?route=surface-n10');
  await page.waitForFunction('window.driveDebug&&driveDebug.car.spec',null,{timeout:60000});
  await drive("(()=>{driveDebug.jumpTo(12150);driveDebug.setAutopilot(false,true);driveDebug.car.v=16;window.__seq=[];window.__seqTimer=setInterval(()=>{const id=driveDebug.route.id;if(window.__seq.at(-1)!==id)window.__seq.push(id);},16);})()");
  await page.keyboard.down('KeyW');
  await page.waitForFunction(`driveDebug.car.s>${at}`,null,{timeout:60000,polling:'raf'});
  await page.keyboard.down(k);await page.waitForTimeout(350);await page.keyboard.up(k);
  await page.waitForFunction("driveDebug.route.id.startsWith('highway')||(driveDebug.route.id==='surface-n10'&&driveDebug.car.s>12950)",null,{timeout:120000,polling:'raf'});
  await page.keyboard.up('KeyW');
  const seq=(await drive('clearInterval(window.__seqTimer),window.__seq')).join(' → ');
  assert(seq==='surface-n10','lane-change tap at 仁武 '+at+' '+k+' '+seq);
}
const sbx=await rideStrip('scooter','surface-n10',155021908,1,10);
assert(sbx.roads.length===1&&sbx.roads[0]==='surface-n10'&&sbx.warns>0,'scooter entered a freeway ramp '+JSON.stringify(sbx));
// 大中一路 eastbound → 國10 at 鼎金 (user 2026-12-26): from 平面道路（國10下）along the connector up the
// on-ramp onto 高雄支線, without dropping back onto 大中一路 where the freeway crosses its junction
{
  await drive(`sessionStorage.setItem('nknu-drive-handoff',JSON.stringify({route:'surface-n10',vehicle:'${model}',from:'yanchao',at:Date.now()}))`);
  await page.goto(base+'drive.html?route=surface-n10');
  await page.waitForFunction('window.driveDebug&&driveDebug.car.spec',null,{timeout:60000});
  await drive(`(()=>{const d=driveDebug,r=d.net.roads.find(r=>!r.full&&r.strip.kind==='connector'&&r.strip.to==='261763594');d.jumpTo(17990);d.setAutopilot(false,true);
    d.setRoad(r,r.s[2],0,1);d.car.v=9;window.__seq=[];window.__low=0;
    window.__seqTimer=setInterval(()=>{const id=d.route.id;if(window.__seq.at(-1)!==id)window.__seq.push(id);if(/1323923798/.test(id)){const f=d.route.frame(d.car.s);window.__low=Math.min(window.__low,d.car.mesh.position.y-d.route.heightAt(d.car.s,d.car.u));}},16);})()`);
  await page.keyboard.down('KeyW');
  await page.waitForFunction("/^ix:(625705848|40667632)/.test(driveDebug.route.id)",null,{timeout:180000,polling:'raf'});
  await page.keyboard.up('KeyW');
  const dj=await drive('clearInterval(window.__seqTimer),{seq:window.__seq,low:window.__low}');
  assert(dj.seq[0].startsWith('ix:cn-')&&dj.seq.some(id=>id.startsWith('ix:25303532'))&&dj.seq.some(id=>id.startsWith('ix:1323923798'))&&!dj.seq.includes('surface-n10')&&dj.low>-0.3,'大中一路 → 國10 at 鼎金 '+JSON.stringify(dj));
}

assert(!errors.length,errors.join('\n'));
console.log('drive-route-browser: ok',model,Math.round(st.len),'m round trip; scooter surface round trip',Math.round(sc.len),'m');
await browser.close();

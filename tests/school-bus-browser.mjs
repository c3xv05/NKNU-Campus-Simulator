// School bus (user 2026-12-23): it waits at the Gauss Building stop, not at the main gate; it can be boarded along its
// whole length and driven off; the passenger view in drive.html sits inside the cabin. SHOTS=<dir> also saves pictures.
import {readFileSync} from 'node:fs';
import {requireBrowser} from './browser-skip.mjs';
import {serveRepo} from './serve-repo.mjs';
const {chromium}=await requireBrowser(import.meta.url,'school-bus-browser');
const base='http://127.0.0.1:8000/',assert=(ok,msg)=>{if(!ok)throw new Error(msg);},shots=process.env.SHOTS;
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
async function open(viewport){
 const context=await browser.newContext({viewport});await serveRepo(context,base);await context.route('https://api.github.com/**',r=>r.fulfill({json:[]}));
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8').replace('let previous=performance.now();','window.__g={garageCars,player,siteDetails,walkHeight,roadNetwork,interact,exitCar,movePlayer,get near(){return nearCar},get driving(){return drivingCar}};let previous=performance.now();');
 await context.route(base,r=>r.fulfill({body:html,contentType:'text/html'}));
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));return{context,page,errors};
}
async function campus(){
 const {context,page,errors}=await open({width:844,height:390});
 await page.goto(base,{waitUntil:'domcontentloaded'});await page.waitForFunction('window.__g',null,{timeout:240000});
 const at=await page.evaluate(()=>{const g=window.__g,buses=g.garageCars.cars.filter(c=>c.spec.id==='school-bus'),b=buses[0],r=g.siteDetails.gaussStop.reader,s=Math.sin(b.yaw),c=Math.cos(b.yaw);
  window.at=(f,q)=>[b.x-s*f+c*q,b.z-c*f-s*q];b.mesh.updateMatrixWorld(true);
  const wheels=[[3,1],[3,-1],[-2.35,1],[-2.35,-1]].map(([f,q])=>{const [x,z]=window.at(f,q),v=b.mesh.position.clone().set(q,0,-f).applyMatrix4(b.mesh.matrixWorld);return{gap:v.y-g.roadNetwork.surfaceHeight(x,z),road:g.roadNetwork.onMotorRoad(x,z)};});
  const [dx,dz]=window.at(4.28,1.24);return{n:buses.length,door:Math.hypot(dx-r.x,dz-r.z),wheels,reach:[-4,-2,0,2,4].every(f=>{const [x,z]=window.at(f,2.2);return g.garageCars.nearest(x,z,g.walkHeight(x,z))===b;})};});
 assert(at.n===1&&at.door<2&&at.reach,'bus at the Gauss stop '+JSON.stringify(at));assert(at.wheels.every(w=>w.road&&Math.abs(w.gap)<.06),'wheels on the road '+JSON.stringify(at.wheels));
 await page.evaluate(()=>{document.getElementById('play').click();});await page.waitForTimeout(500);
 await page.evaluate(()=>{const g=window.__g,[x,z]=window.at(-2,2.2);g.player.position.set(x,g.walkHeight(x,z),z);});
 await page.waitForFunction("window.__g.near?.id==='campus-bus'",null,{timeout:60000});if(shots)await page.screenshot({path:shots+'/campus.png'});
 const drove=await page.evaluate(()=>{const g=window.__g;g.interact();const b=g.driving,x=b.x,z=b.z;let ok=true;for(let i=0;i<30;i++)ok=g.movePlayer(-Math.sin(b.yaw)*.6,-Math.cos(b.yaw)*.6,.95)&&ok;window.__from=[x,z];return ok;});
 await page.waitForFunction("Math.hypot(window.__g.driving.x-window.__from[0],window.__g.driving.z-window.__from[1])>15",null,{timeout:60000});assert(drove,'the bus can leave the stop');
 const left=await page.evaluate(()=>{const g=window.__g,b=g.driving,order=b.mesh.rotation.order;g.exitCar();const p=g.player.position;return{order,pitch:b.mesh.rotation.x,free:!g.garageCars.blocked(p.x,p.z,.3,p.y)};});
 assert(left.order==='YXZ'&&left.pitch<-.01&&left.free,'bus stays on the slope, driver beside it '+JSON.stringify(left));
 assert(!errors.length,'campus page errors '+errors.join(' | '));await context.close();
}
async function ride(){
 const {context,page,errors}=await open({width:844,height:390});await page.goto(base+'drive.html');
 await page.evaluate(()=>sessionStorage.setItem('nknu-drive-handoff',JSON.stringify({route:'highway',vehicle:'school-bus',color:0xf2f0ea,passenger:true,from:'yanchao',at:Date.now()})));
 await page.goto(base+'drive.html?route=highway');await page.waitForFunction('window.driveDebug&&driveDebug.car.mesh&&driveDebug.car.passenger',null,{timeout:90000});
 for(const view of ['window','windowL','chase']){
  await page.evaluate(v=>{driveDebug.car.view=v;driveDebug.jumpTo(1500);},view);await page.waitForTimeout(2000);
  if(shots)await page.screenshot({path:`${shots}/ride-${view}.png`});
  const o=await page.evaluate(()=>{let k=null;driveDebug.car.mesh.traverse(m=>{if(m.name==='bus-glass')k=m.material.opacity;});return k;});
  assert(view==='chase'?o>.3:o<.2,`${view}: glass opacity ${o}`);
 }
 assert(!errors.length,'drive page errors '+errors.join(' | '));await context.close();
}
await Promise.all([campus(),ride()]);await browser.close();
console.log('school bus ok: waits at the Gauss stop, boards, drives off, passenger seat inside');

import {requireBrowser} from './browser-skip.mjs';
// ZX outside the Yanchao campus (user 2026-12-23): it drives the freeway in its own cabin with its own sound, folds its
// roof there, reaches a real sports car's top speed (332 km/h) without leaving the road, and arrives in Heping.
// Needs THREE_MODULE_PATH / vendor three; run with NODE_PATH=$(npm root -g). SHOT_DIR saves pictures.
const {chromium}=await requireBrowser(import.meta.url,'zx-road-browser');
import {serveRepo} from './serve-repo.mjs';
const base='http://127.0.0.1:8000/',shots=process.env.SHOT_DIR,assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
const context=await browser.newContext({viewport:{width:900,height:560}});
await serveRepo(context,base);await context.route('https://api.github.com/**',r=>r.fulfill({json:[]}));
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
const ev=e=>page.evaluate(e),shot=n=>shots?page.screenshot({path:`${shots}/zx-road-${n}.png`}):null;
await page.goto(base+'drive.html');
await ev("import('./developer-auth.js').then(a=>a.setDeveloperRole('owner'))");
await ev(`sessionStorage.setItem('nknu-drive-handoff',JSON.stringify({route:'highway',vehicle:'zx',from:'yanchao',at:Date.now()}))`);
await page.goto(base+'drive.html?route=highway');
await page.waitForFunction("window.driveDebug&&driveDebug.car.spec?.id==='zx'&&driveDebug.car.mesh.getObjectByName('ZX_body')&&driveDebug.car.mesh.userData.zx.screen",null,{timeout:120000});
await page.mouse.click(450,300);await page.keyboard.down('w');
await page.waitForFunction('driveDebug.car.mesh.userData.soundReady',null,{timeout:60000});
// freeway at speed: near the top (the last km/h take a minute, as in a real car) with the throttle down, light traffic removed, in the driver's seat
await ev(`(()=>{const d=driveDebug;d.jumpTo(8500);for(const t of d.traffic)t.gone=true;d.car.v=290/3.6;d.car.view='driver';})()`);
let top=0,off=0,s;const s0=await ev('driveDebug.car.s');
for(let i=0;i<24;i++){
  await page.waitForTimeout(500);
  s=await ev(`(()=>{const d=driveDebug,c=d.car,u=c.mesh.userData;for(const t of d.traffic)t.gone=true;const f=d.route.frame(c.s);c.v=Math.max(c.v,330.5/3.6);
    return{kmh:c.v*3.6,s:c.s,u:c.u,left:f.left,outer:f.outer,visible:c.mesh.visible,own:!!c.cockpit.own,gear:u.zx.engine.label,rpm:u.zx.engine.rpm,road:u.zx.engine.road,snd:u.soundReady,chunks:d.chunks.size,route:d.route.id};})()`);
  top=Math.max(top,s.kmh);if(s.u<s.left-1||s.u>s.outer+1)off++;
  if(i===6)await shot('driver');
}
assert(top>330.5&&top<=332.1,'top speed '+top+' '+JSON.stringify(s));
assert(s.s-s0>200&&off===0,'should stay on the carriageway '+JSON.stringify([s,off]));
assert(s.visible&&s.own&&s.road&&s.gear==='7'&&s.rpm<8000&&s.snd,'own cabin, long gears and sound '+JSON.stringify(s));
if(shots)(await import('node:fs')).writeFileSync(shots+'/zx-road-screen.png',Buffer.from((await ev("driveDebug.car.mesh.userData.zx.screen.canvas.toDataURL('image/png')")).split(',')[1],'base64'));
await ev(`driveDebug.car.view='chase'`);await page.waitForTimeout(900);await shot('chase');
await page.keyboard.up('w');await page.keyboard.press('t');
await page.waitForFunction('driveDebug.car.mesh.userData.zx.roof===1',null,{timeout:120000});await shot('open');
assert(await ev("sessionStorage.getItem('nknu-zx-open')")==='1','roof state should be kept');
// arrival in Heping: same car, own cabin, roof still open, held to the campus speed
await ev(`sessionStorage.setItem('nknu-campus-arrival',JSON.stringify({campus:'heping',vehicle:'zx',color:null,pos:[-131,-15],heading:1.2,speed:60,at:Date.now()}))`);
await page.goto(base+'heping.html');await page.waitForFunction("window.hepingDrive&&hepingDrive.car?.spec.id==='zx'&&hepingDrive.car.mesh.userData.zx.screen",null,{timeout:120000});
const h=await ev(`(()=>{const d=hepingDrive,u=d.car.mesh.userData;return{driving:d.driving,v:d.carMotion.speed*3.6,open:!u.zx.roofOn,road:u.zx.engine.road};})()`);
assert(h.driving&&h.v<=100.1&&h.open&&!h.road,'Heping arrival '+JSON.stringify(h));
await page.keyboard.press('v');await page.waitForTimeout(1500);await shot('heping');
assert(!errors.length,errors.join('\n'));
console.log('ZX road checks passed, top '+top.toFixed(1)+' km/h');await browser.close();

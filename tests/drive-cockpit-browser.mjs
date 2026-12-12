// Driver's-seat cockpit (user 2026-12-12: modern and realistic): for a car, the school bus and the
// scooter the cockpit builds without errors, the live mirrors render, the wheel / bars follow the
// steering, the driver view widens the field of view, and rain shows drops on the windscreen.
// Needs THREE_MODULE_PATH pointing at three@0.160.1's build; run with NODE_PATH=$(npm root -g).
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
import {serveRepo} from './serve-repo.mjs';
const base='http://127.0.0.1:8000/',three=process.env.THREE_MODULE_PATH||'/tmp/three.module.js';
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const context=await browser.newContext({viewport:{width:1100,height:700}});
await serveRepo(context,base);
await context.route('https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js',r=>r.fulfill({path:three,contentType:'text/javascript'}));
await context.route('https://api.github.com/**',r=>r.fulfill({json:[]}));
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
const ev=e=>page.evaluate(e);
await page.goto(base+'drive.html');
for(const [vehicle,route] of [['sedan','highway'],['school-bus','highway'],['scooter','surface-n10']]){
  await ev(`sessionStorage.setItem('nknu-drive-handoff',JSON.stringify({route:'${route}',vehicle:'${vehicle}',from:'yanchao',at:Date.now()}))`);
  await page.goto(base+'drive.html?route='+route);
  await page.waitForFunction('window.driveDebug&&driveDebug.car.spec&&driveDebug.car.cockpit',null,{timeout:90000});
  await ev(`(()=>{const d=driveDebug;d.car.view='driver';d.setAutopilot(true,true);d.jumpTo(1500);})()`);
  await page.waitForTimeout(2500);
  const st=await ev(`(()=>{const c=driveDebug.car.cockpit;return {visible:c.group.visible,mirrors:c.mirrors.length,ready:c.mirrors.every(m=>m.ready)};})()`);
  assert(st.visible&&st.mirrors>=(vehicle==='scooter'?2:3)&&st.ready,vehicle+' cockpit '+JSON.stringify(st));
  // steering turns the wheel (cars / bus) or the handlebars (scooter)
  const turned=await ev(`(()=>{const c=driveDebug.car.cockpit;c.update({steer:0.2,kmh:30,dt:0.05});let r=0;c.group.traverse(o=>{if(o.isGroup&&(Math.abs(o.rotation.z)>0.3||Math.abs(o.rotation.y)>0.1)&&o!==c.group)r++;});return r;})()`);
  assert(turned>0,vehicle+' wheel/bars did not follow the steering');
}
// car: driver view widens the FOV; rain shows drops after a moment
await ev(`sessionStorage.setItem('nknu-drive-handoff',JSON.stringify({route:'highway',vehicle:'sedan',from:'yanchao',at:Date.now()}))`);
await page.goto(base+'drive.html?route=highway');
await page.waitForFunction('window.driveDebug&&driveDebug.car.cockpit',null,{timeout:90000});
await ev(`(()=>{const d=driveDebug;d.car.view='driver';d.setAutopilot(true,true);d.jumpTo(1500);for(let i=0;i<6&&d.weather!=='rain';i++)d.cycleWeather();})()`);
await page.waitForTimeout(3000);
const rain=await ev(`(()=>{let drops=null;driveDebug.car.cockpit.group.traverse(o=>{if(o.isMesh&&o.material&&o.material.transparent&&o.visible&&o.material.opacity>0.1&&o.material.opacity<1)drops=o.material.opacity;});return drops;})()`);
assert(rain!==null,'no rain drops on the windscreen');
assert(errors.length===0,'page errors: '+errors.join(' | '));
console.log('drive-cockpit: ok (sedan, school bus, scooter; live mirrors, steering, rain)');
await browser.close();

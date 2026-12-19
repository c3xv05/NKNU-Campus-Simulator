import {requireBrowser} from './browser-skip.mjs';
// Route overview and aerial view (user 2026-12-19: look at the routes from above while developing).
// drive-overview.html draws the whole road network from the route data, lists the automatic checks
// and picks a road under the pointer; its 空中實景 link opens drive.html?fly=… with only a camera
// (no car can be driven: cars are never summoned). From a car, O pauses the trip for the aerial
// camera and O again returns to the car where it stopped.
const {chromium}=await requireBrowser(import.meta.url,'drive-overview-browser');
import {serveRepo} from './serve-repo.mjs';
const base='http://127.0.0.1:8000/';
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const context=await browser.newContext({viewport:{width:1200,height:780}});
await serveRepo(context,base);
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
const ev=expr=>page.evaluate(expr);

// 1. the overview: issues listed, a road picked at an issue, the fly link
await page.goto(base+'drive-overview.html');
await page.waitForFunction('window.driveOverview',null,{timeout:60000});
const n=await ev('driveOverview.issues.length');
assert(n>0&&await page.locator('#issues li').count()>0,'no issues listed');
await page.locator('#issues li').first().click();
await page.waitForTimeout(300);
assert(!(await page.locator('#info').isHidden()),'issue click did not select a road');
const fly=await page.locator('#flyBtn').getAttribute('href');
assert(/^\.\/drive\.html\?fly=-?\d+(\.\d+)?,-?\d+(\.\d+)?,-?\d/.test(fly),'fly link '+fly);
// picking the road at the centre of the view (an issue point lies on its road)
const picked=await ev('(()=>{const b=document.getElementById("map").getBoundingClientRect();const p=driveOverview.pick(b.width/2,b.height/2);return p&&p.r.id;})()');
assert(picked,'nothing picked at the issue point');
// the view is kept in the address
await page.waitForTimeout(400);
assert(/#-?\d+,-?\d+,\d/.test(page.url()),'view not in the address '+page.url());

// 2. the aerial view opened from the overview: camera only, no drivable car
await page.goto(base+fly.slice(2));
await page.waitForFunction('window.driveDebug&&driveDebug.aerial.on',null,{timeout:90000});
await page.waitForTimeout(2500);
let a=await ev('({only:driveDebug.aerial.only,visible:driveDebug.car.mesh.visible,chunks:driveDebug.chunks.size,start:document.getElementById("start").hidden,hud:document.getElementById("hud").hidden,where:document.getElementById("aerialWhere").textContent})');
assert(a.only&&!a.visible&&a.chunks>5&&a.start&&a.hud&&a.where!=='—','aerial-only view '+JSON.stringify(a));
const x0=await ev('driveDebug.aerial.x'),z0=await ev('driveDebug.aerial.z'),s0=await ev('driveDebug.car.s');
await page.keyboard.down('KeyW');await page.waitForTimeout(1200);await page.keyboard.up('KeyW');
const moved=await ev(`Math.hypot(driveDebug.aerial.x-(${x0}),driveDebug.aerial.z-(${z0}))`);
assert(moved>30&&await ev('driveDebug.car.s')===s0,'aerial W did not fly the camera ('+moved+')');
await page.keyboard.press('KeyO');
await page.waitForURL(/drive-overview\.html#/,{timeout:30000});

// 3. from a car: O pauses the trip, flies, and returns to the car where it stopped
await page.goto(base+'drive.html');
await page.waitForSelector('#startActions a',{timeout:60000});
await ev(`sessionStorage.setItem('nknu-drive-handoff',JSON.stringify({route:'surface-n10',vehicle:'sedan',from:'yanchao',at:Date.now()}))`);
await page.goto(base+'drive.html?route=surface-n10');
await page.waitForFunction('window.driveDebug&&driveDebug.car.spec',null,{timeout:60000});
await ev('driveDebug.jumpTo(9000);driveDebug.setAutopilot(false,true);driveDebug.car.v=0');
await page.waitForTimeout(500);
await page.keyboard.press('KeyO');
const before=await ev('({s:driveDebug.car.s,x:driveDebug.car.x,z:driveDebug.car.z})');
assert(await ev('driveDebug.aerial.on&&!driveDebug.aerial.only'),'O did not open the aerial view');
await page.keyboard.down('KeyW');await page.waitForTimeout(1200);await page.keyboard.up('KeyW');
a=await ev('({s:driveDebug.car.s,ax:driveDebug.aerial.x,ay:driveDebug.aerial.z,box:!document.getElementById("aerialBox").hidden})');
assert(Math.abs(a.s-before.s)<0.01&&a.box&&Math.hypot(a.ax-before.x,a.ay-before.z)>20,'car moved or camera did not fly '+JSON.stringify(a));
await page.keyboard.press('KeyO');
assert(!(await ev('driveDebug.aerial.on'))&&!(await page.locator('#hud').isHidden()),'O did not return to the car');

assert(!errors.length,errors.join('\n'));
console.log('drive-overview-browser: ok',n,'issues');
await browser.close();

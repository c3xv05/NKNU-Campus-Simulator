import {requireBrowser} from './browser-skip.mjs';
// Lake-bed garage under 碧茵湖 (road 492887729 dead end): the pump-house door opens, the turntable
// lift carries the player down and turns them to face the hall, visitors can drive only the one
// highlighted limited model, visitors need the door code (pieced together from hidden notes) while
// developers walk straight in, and a car can ride the lift back up and leave by the road.
// Needs a static server on 127.0.0.1:8000 and THREE_MODULE_PATH pointing at three@0.160.1's build.
import {createRequire} from 'node:module';
const {chromium}=await requireBrowser(import.meta.url,'lake-garage-browser');
import {readFileSync} from 'node:fs';
const base='http://127.0.0.1:8000/',three=process.env.THREE_MODULE_PATH||'/tmp/three.module.js';
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const context=await browser.newContext({viewport:{width:900,height:640}});
await context.route('https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js',r=>r.fulfill({path:three,contentType:'text/javascript'}));
await context.route('https://api.github.com/**',r=>r.fulfill({json:[]}));
const hook="window.__lg={g:lakeGarage,s:()=>({x:player.position.x,y:player.position.y,z:player.position.z,h:motion.heading,lift:lakeGarage.lift(),door:lakeGarage.doorOpen(),drv:drivingCar?.id??null,cars:lakeGarage.cars.length,limited:lakeGarage.cars.filter(c=>c.spec.limited).length,limitedIds:lakeGarage.cars.filter(c=>c.spec.limited).map(c=>c.spec.id)}),pose:(x,z,y,h)=>{player.position.set(x,y??walkHeight(x,z),z);yaw=h;motion.heading=h;player.rotation.y=h;},car:(x,z,h)=>{const c=drivingCar;player.position.set(x,lakeGarage.levels.hall,z);motion.heading=h;yaw=h;Object.assign(c,{x,z,yaw:h});},interact:()=>interact()};let previous=performance.now();";
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8').replace('let previous=performance.now();',hook);
await context.route(u=>u.pathname==='/'||u.pathname==='/index.html',r=>r.fulfill({body:html,contentType:'text/html'}));
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
await page.goto(base);await page.waitForFunction('window.__lg',null,{timeout:240000});
await page.getByRole('button',{name:'開始探索',exact:true}).click();
const s=()=>page.evaluate('window.__lg.s()');
const until=async(test,ms=300000)=>{const end=Date.now()+ms;for(;;){const v=await s();if(test(v))return v;assert(Date.now()<end,'timeout '+JSON.stringify(v));await page.waitForTimeout(300);}};
let v=await s();
// Every limited model is parked here (vehicles/lake-garage.js): DRIVE_MODELS' limited ones (超級卡車 + 7 supercars) and any later custom car.
const allLimited=await page.evaluate("import('./vehicles/garage-cars.js').then(m=>m.DRIVE_MODELS.filter(x=>x.limited).map(x=>x.id))");
assert(v.cars>=28&&allLimited.every(id=>v.limitedIds.includes(id))&&v.limited>=allLimited.length,'garage should hold ~30 cars with every limited model '+JSON.stringify({allLimited,v}));
const {surface,hall}=await page.evaluate('window.__lg.g.levels');
assert(Math.abs(surface-(-15.05))<.3&&surface-hall>6,'levels '+surface+' '+hall);
// Developers pass the door without a code.
await page.evaluate("import('./developer-auth.js').then(a=>a.setDeveloperRole('owner'))");
assert(await page.evaluate('window.__lg.g.access()'),'developer should have access');
await page.evaluate("import('./developer-auth.js').then(a=>a.logoutDeveloper())");
assert(!(await page.evaluate('window.__lg.g.access()')),'visitor must not have access before the code');
// A hidden note can be read.
await page.evaluate('window.__lg.pose(-12.5,-45.2,undefined,0)');await page.waitForTimeout(300);
await page.evaluate('window.__lg.interact()');
assert((await page.locator('#info').innerText()).includes('民國 43 年')&&(await page.evaluate('window.__lg.g.clues().found')).includes('library'),'library note should be readable');
// Visitors: the door stays shut and blocks; the keypad rejects a wrong code and accepts 195407.
await page.evaluate('window.__lg.pose(366,-61.4,undefined,-Math.PI/2)');await page.waitForTimeout(1500);
assert((await s()).door===0,'door must stay closed for visitors');
await page.keyboard.down('w');await page.waitForTimeout(1500);await page.keyboard.up('w');
assert((await s()).x<368,'closed door must block');
await page.evaluate('window.__lg.interact()');assert(await page.evaluate('window.__lg.g.dialogOpen()'),'keypad should open');
await page.fill('#lakeCode','20240101');await page.click('#lakeEnter');await page.waitForTimeout(300);
assert(await page.evaluate('window.__lg.g.dialogOpen()')&&(await page.locator('#lakeMsg').innerText()).includes('錯誤'),'wrong code accepted');
await page.fill('#lakeCode','195407');await page.click('#lakeEnter');await page.waitForTimeout(500);
assert(!(await page.evaluate('window.__lg.g.dialogOpen()'))&&await page.evaluate('window.__lg.g.access()'),'right code should unlock');
// Walk into the pump house; the door opens and the lift goes down, turning 90°.
await until(x=>x.door>.95);
await page.keyboard.down('w');await until(x=>x.x>370.5,120000);await page.keyboard.up('w');
v=await until(x=>!x.lift.moving&&x.lift.level==='bottom');
assert(Math.abs(v.y-hall)<.05&&Math.abs(v.h)<.05,'lift should land in the hall facing north '+JSON.stringify(v));
// Visitors: one random limited model is open, the others are locked.
const ids=await page.evaluate(()=>{const g=window.__lg.g,a=g.allowed,l=g.cars.find(c=>c.spec.limited&&c!==a);return{a:[a.x,a.z],l:[l.x,l.z],aid:a.id}});
await page.evaluate(([x,z])=>window.__lg.pose(x,z+(z<-90?3.4:-3.4),window.__lg.g.levels.hall,0),ids.l);await page.waitForTimeout(400);
await page.evaluate('window.__lg.interact()');await page.waitForTimeout(200);
assert((await s()).drv===null,'locked limited car must not be drivable by visitors');
await page.evaluate(([x,z])=>window.__lg.pose(x,z+(z<-90?3.4:-3.4),window.__lg.g.levels.hall,0),ids.a);await page.waitForTimeout(400);
await page.evaluate('window.__lg.interact()');await page.waitForTimeout(200);
assert((await s()).drv===ids.aid,'open car should be drivable');
// Drive it back onto the lift, ride up (turning to face the road) and leave westward.
await page.evaluate('window.__lg.car(371.85,-73,Math.PI)');
await page.keyboard.down('w');await until(x=>x.z>-63.2,120000);await page.keyboard.up('w');
v=await until(x=>!x.lift.moving&&x.lift.level==='top');
assert(Math.abs(v.y-surface)<.05&&Math.abs(v.h-Math.PI/2)<.05,'lift should return to the road facing west '+JSON.stringify(v));
await page.keyboard.down('w');v=await until(x=>x.x<362,120000);await page.keyboard.up('w');
assert(v.drv===ids.aid&&Math.abs(v.y-surface)<.6,'car should leave onto the road '+JSON.stringify(v));
assert(!errors.length,errors.join('\n'));
console.log('lake garage ok',JSON.stringify({cars:v.cars,limited:v.limited,surface:+surface.toFixed(2),hall:+hall.toFixed(2)}));
await browser.close();

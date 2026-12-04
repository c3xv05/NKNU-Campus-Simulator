// 燕巢 → 和平 highway drive (user 2026-12-04): the departure button appears only at the Yanchao
// gate while driving (scooters are refused for the highway), drive.html refuses to start without
// a handoff (cars cannot be summoned), streams chunks along the whole route, and arrives at Heping.
// Needs a static server on 127.0.0.1:8000 and THREE_MODULE_PATH pointing at three@0.160.1's build.
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');   // run with NODE_PATH=$(npm root -g) if not installed locally
import {readFileSync} from 'node:fs';
const base='http://127.0.0.1:8000/',three=process.env.THREE_MODULE_PATH||'/tmp/three.module.js';
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const context=await browser.newContext({viewport:{width:1100,height:760}});
await context.route('https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js',r=>r.fulfill({path:three,contentType:'text/javascript'}));
await context.route('https://api.github.com/**',r=>r.fulfill({json:[]}));
const hook="window.__drive={teleport:id=>teleport(id),enterFirstCar:()=>{const c=garageCars.cars.find(c=>!c.spec.limited);enterCar(c);return c.spec.id;},moveTo:(x,z)=>{player.position.x=x;player.position.z=z;if(drivingCar){drivingCar.x=x;drivingCar.z=z;}},ride:()=>toggleRide()};let previous=performance.now();";
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8').replace('let previous=performance.now();',hook);
await context.route(base,r=>r.fulfill({body:html,contentType:'text/html'}));
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));

// 1. drive.html without a handoff: no way to start (visitor).
await page.goto(base+'drive.html');
await page.waitForSelector('#startActions a',{timeout:60000});
assert(await page.locator('#startActions button').count()===0,'visitor could start without a handoff');
assert((await page.locator('#startText').innerText()).includes('不能召喚'),'missing no-summon notice');
assert(await page.locator('#devPicker').isHidden(),'developer picker visible to visitors');

// 2. Yanchao gate: walking → no button; scooter → refused; car → depart.
await page.goto(base);await page.waitForFunction('window.__drive',null,{timeout:180000});
await page.getByRole('button',{name:'開始探索',exact:true}).click();
await page.evaluate("window.__drive.teleport('gate')");await page.waitForTimeout(400);
assert(await page.locator('#departHeping').isHidden(),'depart shown while walking');
await page.keyboard.press('r');await page.waitForTimeout(400);
assert(await page.locator('#departHeping').isVisible(),'depart not shown on scooter at the gate');
assert(await page.locator('#departHepingButton').isDisabled(),'scooter allowed onto the highway');
await page.keyboard.press('r');await page.waitForTimeout(300);
const model=await page.evaluate('window.__drive.enterFirstCar()');await page.waitForTimeout(300);
assert(await page.locator('#departHeping').isHidden(),'depart shown inside the garage');
await page.evaluate('window.__drive.moveTo(-272,520)');await page.waitForTimeout(400);
assert(await page.locator('#departHepingButton').isEnabled(),'car cannot depart at the gate');
await Promise.all([page.waitForURL(/drive\.html\?route=highway/),page.locator('#departHepingButton').click()]);

// 3. Drive: handoff keeps the model, chunks stream, cruise moves, arrival reaches Heping.
await page.waitForSelector('#startActions button',{timeout:60000});
assert((await page.locator('#startText').innerText()).length>0,'no start text');
await page.locator('#startActions button').first().click();
await page.waitForTimeout(800);
let st=await page.evaluate('({id:driveDebug.car.spec.id,chunks:driveDebug.chunks.size,len:driveDebug.route.length})');
assert(st.id===model,'vehicle changed '+st.id+' vs '+model);
assert(st.chunks>=4,'chunks '+st.chunks);assert(st.len>23500&&st.len<25500,'length '+st.len);
await page.keyboard.press('c');await page.keyboard.press('5');
await page.waitForTimeout(4000);
const moved=await page.evaluate('driveDebug.car.s');assert(moved>60,'cruise did not move: '+moved);
for(const s of [3000,8000,14000,17000,21000,22500,24000]){
  await page.evaluate(s=>driveDebug.jumpTo(s),s);await page.waitForTimeout(900);
  const c=await page.evaluate('({chunks:driveDebug.chunks.size,s:driveDebug.car.s})');
  assert(c.chunks>=2&&c.s>s-40&&c.s<s+800,'stream at '+s+' '+JSON.stringify(c));
}
// 3b. 國道細節: the car rides on the 鼎金 flyover; cruise stops at a red light; running one warns.
await page.evaluate('driveDebug.jumpTo(17000)');await page.waitForTimeout(500);
const fly=await page.evaluate('driveDebug.car.mesh.position.y');assert(fly>14,'not on the flyover: '+fly);
const red=`(()=>{const j=driveDebug.route.signals.find(j=>j.s>2000&&j.s<5000);const c=driveDebug.car;c.simTime=((42-j.s*0.37)%70+70)%70+70;return j;})()`;
const sig=await page.evaluate(`(()=>{driveDebug.setMultiplier(1);const j=${red};driveDebug.jumpTo(j.stopS-60);for(const t of driveDebug.traffic)t.mesh.parent&&t.mesh.parent.remove(t.mesh);driveDebug.traffic.length=0;const c=driveDebug.car;c.v=0;c.cruise=true;return {stopS:j.stopS};})()`);
await page.waitForTimeout(9000);
const stopped=await page.evaluate('({front:driveDebug.car.s+driveDebug.car.spec.len/2,v:driveDebug.car.v})');
assert(stopped.front<=sig.stopS+0.2&&stopped.front>sig.stopS-25&&stopped.v<0.6,'cruise did not stop at red '+JSON.stringify(stopped)+' '+sig.stopS);
assert(await page.locator('#signalHint').isVisible()&&(await page.locator('#signalHint').innerText()).includes('紅燈'),'no red-light hint');
await page.evaluate(`(()=>{const j=${red};const c=driveDebug.car;c.cruise=false;driveDebug.jumpTo(j.stopS-c.spec.len/2-3);c.v=14;})()`);
await page.waitForTimeout(700);
assert((await page.locator('#toast').innerText()).includes('闖紅燈'),'no red-light warning');
await page.evaluate('driveDebug.jumpTo(driveDebug.route.length-30)');
await page.waitForSelector('#arrive:not([hidden])',{timeout:60000});
assert(await page.evaluate("sessionStorage.getItem('nknu-drive-handoff')")===null,'handoff not consumed on arrival');
assert(await page.locator('#arrive a[href="./heping.html"]').isVisible(),'no Heping link');
await page.screenshot({path:'/tmp/nknu-drive-arrive.png'});
// 4. Developer-limited supercars may also take the highway (user 2026-12-04).
for(const id of ['big-bull','super-truck']){
  await page.evaluate(id=>sessionStorage.setItem('nknu-drive-handoff',JSON.stringify({route:'highway',vehicle:id,at:Date.now()})),id);
  await page.goto(base+'drive.html?route=highway');
  await page.waitForSelector('#startActions button',{timeout:60000});
  await page.locator('#startActions button').first().click();await page.waitForTimeout(600);
  const got=await page.evaluate('({id:driveDebug.car.spec.id,inScene:!!driveDebug.car.mesh.parent})');
  assert(got.id===id&&got.inScene,'limited model '+id+' '+JSON.stringify(got));
}
assert(!errors.length,errors.join('\n'));
console.log('drive-route-browser: ok',model,Math.round(st.len),'m');
await browser.close();

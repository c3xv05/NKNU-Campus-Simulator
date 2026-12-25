import {requireBrowser} from './browser-skip.mjs';
// Developer-only limited vehicles (user 2026-12-04): 超級卡車 and the seven named supercars are hidden
// from visitors, spawned from the developer orb menu (one at a time), capped at their listed top
// speed on roads (86–100 km/h), and removed on developer logout. SHOTS=1 saves views of each.
// Serves the repository from disk through Playwright routes (tests/serve-repo.mjs); needs THREE_MODULE_PATH pointing at three@0.160.1's build.
import {createRequire} from 'node:module';
const {chromium}=await requireBrowser(import.meta.url,'limited-cars-browser');
import {readFileSync} from 'node:fs';
import {serveRepo} from './serve-repo.mjs';
const base='http://127.0.0.1:8000/',three=process.env.THREE_MODULE_PATH||'/tmp/three.module.js';
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const context=await browser.newContext({viewport:{width:1100,height:844}});
await serveRepo(context,base);
await context.route('https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js',r=>r.fulfill({path:three,contentType:'text/javascript'}));
await context.route('https://api.github.com/**',r=>r.fulfill({json:[]}));
const hook="window.__truck={state:()=>({driving:drivingCar?.spec.id??null,label:drivingCar?.label??null,speed:motion.speed*3.6,trucks:garageCars.cars.filter(c=>c.spec.limited&&!c.secret).length,inScene:garageCars.group.children.some(o=>o.name==='super-truck'||o.name.startsWith('limited-'))}),teleport:id=>teleport(id),spawn:()=>spawnSuperTruck(),look:(y,p)=>{yaw=y;pitch=p;},facing:()=>player.rotation.y,at:()=>[player.position.x,player.position.z],cap:()=>{const car=drivingCar,run=onRoad=>{const m={speed:0,heading:0};let top=0;for(let i=0;i<2000;i++){garageCars.stepCar(m,.02,1,0,car,onRoad,false);top=Math.max(top,m.speed*3.6);}return top;};const r={top:run(true),off:run(false),max:car.spec.maxKmh};car.mesh.position.set(car.x,car.y,car.z);return r;}};let previous=performance.now();";
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8').replace('let previous=performance.now();',hook);
await context.route(base,r=>r.fulfill({body:html,contentType:'text/html'}));
await context.addInitScript(()=>localStorage.setItem('nknu-quality-mode','low'));
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
await page.goto(base);await page.waitForFunction('window.__truck',null,{timeout:180000});
await page.getByRole('button',{name:'開始探索',exact:true}).click();
assert(await page.locator('#spawnSuperTruck').isHidden(),'button visible to visitors');
await page.evaluate('window.__truck.spawn()');assert(await page.evaluate('window.__truck.state().trucks')===0,'visitor spawned a truck');
await page.evaluate("import('./developer-auth.js').then(a=>a.setDeveloperRole('owner'))");
await page.evaluate("window.__truck.teleport('gate')");await page.waitForTimeout(300);
await page.locator('#devOrb').click();await page.locator('#devVehicleDock summary').click();await page.locator('#spawnSuperTruck').click();
let s=await page.evaluate('window.__truck.state()');assert(s.driving==='super-truck'&&s.inScene&&s.label.includes('超級卡車'),JSON.stringify(s));
await page.locator('#devOrb').click();await page.waitForTimeout(300);
await page.screenshot({path:'/tmp/nknu-super-truck.png'});
const facing=await page.evaluate('window.__truck.facing()'),spot=await page.evaluate('window.__truck.at()');
const expected={'big-bull':94,'benben-gt':88,'baobao-ma':86,'weimeng-long':100,'old-mac':95,'bao-jie':90,'ma-jin':98,'rmp4':99,'super-truck':95};
const caps={};
for(const id of Object.keys(expected)){
 // The menu itself was clicked for real above; here the same buttons are triggered directly (each real click waits seconds under software rendering).
 await page.locator(`[data-limited="${id}"]`).evaluate(b=>b.click());
 s=await page.evaluate('window.__truck.state()');assert(s.driving===id&&s.trucks===1&&s.inScene,JSON.stringify(s));
 // Swapping cars keeps the spot: it used to drift 2 m to the exit side each time and end up stuck beside the gate.
 const now=await page.evaluate('window.__truck.at()');assert(Math.hypot(now[0]-spot[0],now[1]-spot[1])<.05,id+' drifted '+JSON.stringify([spot,now]));
 const c=await page.evaluate('window.__truck.cap()');assert(Math.abs(c.top-expected[id])<.01&&c.max===expected[id]&&c.off<c.top,id+' cap '+JSON.stringify(c));caps[id]=+c.top.toFixed(2);
 if(process.env.SHOTS)for(const [name,turn] of [['side',Math.PI*.5],['front',Math.PI*.8],['rear',Math.PI*.2]]){await page.evaluate(([y])=>window.__truck.look(y,.12),[facing+turn]);await page.waitForTimeout(300);await page.screenshot({path:`/tmp/nknu-limited-${id}-${name}.png`,clip:{x:250,y:200,width:650,height:450}});}
 await page.evaluate(([y])=>window.__truck.look(y,.31),[facing]);
}
await page.keyboard.down('w');let top=0;
for(let i=0;i<60&&top<94.5;i++){await page.waitForTimeout(250);top=Math.max(top,(await page.evaluate('window.__truck.state()')).speed);}
await page.keyboard.up('w');
await page.screenshot({path:'/tmp/nknu-limited-driving.png'});
assert(top>20&&top<=95.01,'live acceleration '+top);
await page.evaluate("import('./developer-auth.js').then(a=>a.logoutDeveloper())");
s=await page.evaluate('window.__truck.state()');assert(s.driving===null&&s.trucks===0&&!s.inScene,JSON.stringify(s));
assert(!errors.length,errors.join('\n'));
console.log(JSON.stringify({result:'PASS',caps,liveKmh:+top.toFixed(1),checks:['hidden from visitors','developer spawn and board','every model spawns one at a time','listed top speeds 86–100 km/h','removed on logout','no JS errors']}));
await browser.close();

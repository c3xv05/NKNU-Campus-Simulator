// First-play onboarding (onboarding.js): after 開始探索 the card walks through moving, looking, the map and room
// search, each step finishing when the visitor does it; it is remembered, ❓ 操作說明 (inside ⚙ 設定) reopens it, ?tutorial=always
// forces it, and on a phone it shows touch hints without covering the minimap.
// Needs a static server on 127.0.0.1:8000 and THREE_DIR pointing at an installed three@0.160.1 package.
import {readFileSync,existsSync} from 'node:fs';
import {requireBrowser} from './browser-skip.mjs';
const base='http://127.0.0.1:8000/',threeDir=process.env.THREE_DIR||'/tmp/node_modules/three',shots=process.env.SHOT_DIR;
const {chromium,devices}=await requireBrowser(import.meta.url,'onboarding-browser');
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const hook="window.__onb={s:()=>({active:onboarding.active,step:onboarding.step,hidden:document.getElementById('onboarding').hidden,text:document.querySelector('#onboarding .onb-text').textContent,stored:localStorage.getItem('nknu-onboarding-v1'),pos:player.position.toArray()})};let previous=performance.now();";
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8').replace('let previous=performance.now();',hook);
async function setup(context){
 await context.route('https://cdn.jsdelivr.net/npm/three@0.160.1/**',r=>{
  const file=threeDir+new URL(r.request().url()).pathname.replace('/npm/three@0.160.1','');
  return existsSync(file)?r.fulfill({path:file,contentType:'text/javascript'}):r.abort();
 });
 await context.route('https://api.github.com/**',r=>r.fulfill({json:[]}));
 await context.route(u=>u.pathname==='/'||u.pathname==='/index.html',r=>r.fulfill({body:html,contentType:'text/html'}));
}
async function load(context,query=''){
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(base+query);await page.waitForFunction('window.__onb',null,{timeout:240000});
 await page.getByRole('button',{name:'開始探索',exact:true}).click();
 return {page,errors,s:()=>page.evaluate('window.__onb.s()')};
}
const until=async(s,test,what,ms=120000)=>{const end=Date.now()+ms;for(;;){const v=await s();if(test(v))return v;assert(Date.now()<end,what+' '+JSON.stringify(v));await new Promise(r=>setTimeout(r,250));}};
{
 const context=await browser.newContext({viewport:{width:1100,height:680}});await setup(context);
 const {page,errors,s}=await load(context);
 let v=await s();
 assert(v.active&&!v.hidden&&v.step==='move'&&v.text.includes('W A S D'),'first play shows the move step '+JSON.stringify(v));
 if(shots)await page.screenshot({path:shots+'/onboarding-1-move.png'});
 await page.keyboard.down('w');await until(s,v=>v.step==='look','walking finishes the move step');await page.keyboard.up('w');
 const box=await page.locator('#scene canvas').boundingBox(),cx=box.x+box.width*.6,cy=box.y+box.height*.55;
 await page.mouse.move(cx,cy);await page.mouse.down();
 for(let i=1;i<=30&&(await s()).step==='look';i++){await page.mouse.move(cx+i*12,cy+(i%2)*4);await page.waitForTimeout(120);}
 await page.mouse.up();
 await until(s,v=>v.step==='map','dragging finishes the look step');
 await page.keyboard.press('m');await until(s,v=>v.step==='room','opening the map finishes the map step');
 await page.keyboard.press('Escape');await page.waitForTimeout(300);
 await page.keyboard.press('f');await until(s,v=>v.step==='done','opening room search finishes the room step');
 await page.keyboard.press('Escape');await page.waitForTimeout(300);
 if(shots)await page.screenshot({path:shots+'/onboarding-5-done.png'});
 await page.locator('#onboarding .onb-next').click();
 v=await s();assert(!v.active&&v.hidden&&v.stored==='done','finishing hides and remembers it '+JSON.stringify(v));
 await page.close();
 // remembered: not shown again; ❓ reopens; 略過 closes
 const second=await load(context);v=await second.s();assert(!v.active&&v.hidden,'not shown on a second visit');
 await second.page.locator('#driveSettingsMenu summary').click();await second.page.locator('#helpOpen').click();v=await second.s();assert(v.active&&v.step==='move','❓ 操作說明 reopens it');
 await second.page.locator('#onboarding .onb-skip').click();v=await second.s();assert(!v.active&&v.hidden,'略過 closes it');
 await second.page.close();
 const forced=await load(context,'?tutorial=always');v=await forced.s();assert(v.active,'?tutorial=always forces it');
 assert(!errors.length&&!second.errors.length&&!forced.errors.length,'page errors: '+[...errors,...second.errors,...forced.errors].join('\n'));
 await context.close();
}
{
 const context=await browser.newContext({...devices['iPhone 13']});await setup(context);
 const {page,errors,s}=await load(context);
 const v=await s();assert(v.active&&v.text.includes('搖桿'),'phone shows the touch hint '+JSON.stringify(v));
 const card=await page.locator('#onboarding').boundingBox(),map=await page.locator('#mapbox').boundingBox(),menu=await page.locator('#hudMenuButton').boundingBox();
 const overlap=(a,b)=>a.x<b.x+b.width&&b.x<a.x+a.width&&a.y<b.y+b.height&&b.y<a.y+a.height;
 assert(!overlap(card,map)&&!overlap(card,menu),'card must not cover the minimap or menu '+JSON.stringify({card,map,menu}));
 if(shots)await page.screenshot({path:shots+'/onboarding-phone.png'});
 assert(!errors.length,'page errors: '+errors.join('\n'));
 await context.close();
}
await browser.close();
console.log('onboarding browser checks passed');

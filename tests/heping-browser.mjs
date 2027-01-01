// Heping page in a real browser (desktop, and phone in landscape): walking, riding, aerial view, map travel, safe arrivals, a lift ride
// in 行政大樓 and 圖書館, and the way back to Yanchao. Node version of tests/heping-browser.py.
// Usage: python3 -m http.server 8000 &  node tests/heping-browser.mjs [desktop|mobile]
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {requireBrowser} from './browser-skip.mjs';
const {chromium}=await requireBrowser(import.meta.url,'heping-browser');
const base='http://127.0.0.1:8000/',only=process.argv[2];
const js=readFileSync(new URL('../heping.js',import.meta.url),'utf8').replace('drawMaps();requestAnimationFrame(animate);','window.__heping={data,world,player,travel,lifts,planSurfaces,get state(){return{riding,aerial,yaw};}};drawMaps();requestAnimationFrame(animate);');
const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
for(const mobile of [false,true]){
 if(only&&(only==='mobile')!==mobile)continue;
 const context=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1000,height:640},hasTouch:mobile,isMobile:mobile}),page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&m.text().includes('Shader Error'))errors.push(m.text());});
 await page.route('**/heping.js',r=>r.fulfill({body:js,contentType:'text/javascript'}));await page.route('https://api.github.com/**',r=>r.fulfill({json:[]}));
 await page.goto(base+'heping.html?time=11&quality=low');
 await page.getByRole('button',{name:'開始探索',exact:true}).click({timeout:90000});await page.waitForFunction('window.__heping');
 const menu=async()=>{const m=page.locator('#hudMenuButton');if(await m.isVisible()&&await m.getAttribute('aria-expanded')!=='true')await m.click();};
 const at=()=>page.evaluate(()=>({x:__heping.player.position.x,y:__heping.player.position.y,z:__heping.player.position.z}));
 const before=await at();await page.keyboard.down('KeyW');await page.waitForTimeout(600);await page.keyboard.up('KeyW');assert.notDeepEqual(await at(),before,'walking moves');
 await page.keyboard.press('KeyR');assert(await page.evaluate(()=>__heping.state.riding),'riding');await page.keyboard.press('KeyR');
 await menu();await page.locator('#aerial').click();assert(await page.evaluate(()=>__heping.state.aerial),'aerial');await menu();await page.locator('#aerial').click();
 assert.deepEqual(await page.evaluate(()=>__heping.data.places.filter(p=>{__heping.travel(p.id);return __heping.world.blocked(__heping.player.position.x,__heping.player.position.z,.8);}).map(p=>p.name)),[],'every arrival is clear');
 // 活動中心 (user 2026-12-31: 進不去): map travel puts the player before the main doors, and going straight on leads in; a scooter is told why it stops.
 const uv=()=>page.evaluate(()=>{const p=__heping.player.position,a=-Math.PI/9;return -p.x*Math.sin(a)+p.z*Math.cos(a)-50;});
 await page.evaluate(()=>__heping.travel('179221838'));await page.keyboard.press('KeyR');assert(await page.evaluate(()=>__heping.state.riding));await page.keyboard.down('KeyW');
 await page.waitForFunction(()=>document.getElementById('info').textContent.includes('機車不能騎進大樓'),null,{timeout:40000});await page.keyboard.up('KeyW');await page.keyboard.press('KeyR');assert(await uv()<9,'the scooter stays outside');
 await page.evaluate(()=>__heping.travel('179221838'));await page.keyboard.down('KeyW');
 await page.waitForFunction(()=>{const p=__heping.player.position,a=-Math.PI/9;return -p.x*Math.sin(a)+p.z*Math.cos(a)-50>14;},null,{timeout:60000});await page.keyboard.up('KeyW');
 // Lifts: from 1F to the top floor, with the floor buttons.
 for(const [osm,top] of [[179221556,'10F'],[179221553,'5F']]){
  const y=await page.evaluate(([osm,top])=>{const s=__heping.planSurfaces.find(q=>q.osm===osm),q=s.elevators.cars[0].shaft,fl=l=>s.floors.find(f=>f.label===l).y,w=s.frame.toWorld((q[0]+q[2])/2,(q[1]+q[3])/2);__heping.player.position.set(w[0],fl('1F')+.08,w[1]);return[fl('1F'),fl(top)];},[osm,top]);
  const button=page.locator('.lift-panel:not([hidden]) button',{hasText:new RegExp('^'+top+'$')});await button.waitFor({timeout:20000});await button.evaluate(b=>b.click());   // a random campus event card may lie over it
  await page.waitForFunction(y=>Math.abs(__heping.player.position.y-y)<.3,y[1],{timeout:60000});
 }
 await page.evaluate(()=>__heping.travel('gate'));
 await menu();await page.locator('#top, #tools').getByRole('link',{name:'燕巢校區',exact:true}).click();await page.getByRole('button',{name:'開始探索',exact:true}).waitFor({timeout:120000});
 assert.deepEqual(errors,[]);console.log(`PASS: ${mobile?'mobile':'desktop'} walking, riding, aerial, safe arrivals, lifts to 10F / 5F, campus switch, no errors`);await context.close();
}
await browser.close();

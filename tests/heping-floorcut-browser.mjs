// Heping developer tools (user 2027-01-01): the aerial view sits in the developer menu, tilts by dragging, and offers a storey cut for every
// walkable building under the view centre; a cut is fully restored afterwards. Visitors keep the plain aerial view without the cut.
// Usage: python3 -m http.server 8000 &  node tests/heping-floorcut-browser.mjs [desktop|mobile] [screenshot folder]
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {requireBrowser} from './browser-skip.mjs';
const {chromium}=await requireBrowser(import.meta.url,'heping-floorcut-browser');
const only=process.argv[2],shots=process.argv[3];
const js=readFileSync(new URL('../heping.js',import.meta.url),'utf8').replace('drawMaps();requestAnimationFrame(animate);','window.__h={scene,player,orbit,camera,planSurfaces,setHeight:setAerialHeight,get aerial(){return aerial},get pitch(){return pitch}};drawMaps();requestAnimationFrame(animate);');
const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
async function run(mobile){
 const context=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1100,height:700},hasTouch:mobile,isMobile:mobile}),page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/heping.js',r=>r.fulfill({body:js,contentType:'text/javascript'}));await page.route('https://api.github.com/**',r=>r.fulfill({json:[]}));
 await page.goto('http://127.0.0.1:8000/heping.html?time=11&quality=low');
 await page.getByRole('button',{name:'開始探索',exact:true}).click({timeout:90000});await page.waitForFunction('window.__h');
 const role=r=>page.evaluate(async r=>{const a=await import('./developer-auth.js');a.setDeveloperRole(r);},r);
 const parent=()=>page.evaluate(()=>document.getElementById('aerialControls').parentElement.id);
 assert.equal(await parent(),'tools','visitors keep the tool-column button');
 await role('owner');assert.equal(await parent(),'devOrbTools');
 await page.locator('#devOrb').click();await page.locator('#aerial').click();assert(await page.evaluate(()=>__h.aerial));
 assert(await page.locator('#floorCutBox').isHidden());assert(await page.locator('#floorCutHint').isVisible(),'hint outside a building');
 if(!mobile){const p=await page.evaluate(()=>__h.pitch);await page.mouse.move(520,300);await page.mouse.down();await page.mouse.move(520,420,{steps:4});await page.mouse.up();assert(await page.evaluate(()=>__h.pitch)>p+.2,'dragging tilts the aerial view');}
 const count=()=>page.evaluate(()=>{let n=0,h=0;__h.scene.traverse(o=>{if(o.userData.floorCutOriginal)n++;if(o.name.startsWith('heping-label-')&&!o.visible)h++;});return[n,h];});
 for(const [osm,name,labels] of [[179221556,'行政大樓',['B1','3F']],[179221555,'教育大樓',['2F']],[179221553,'圖書館',['1F']],[179221837,'特教大樓＋愛閱館',['B1','2F','4F']],[179221838,'活動中心',['B1','1F','5F','9F']]]){
  // Fly over the middle of the building from outside.
  await page.evaluate(osm=>{const s=__h.planSurfaces.find(q=>q.osm===osm),pts=[];for(let x=-260;x<260;x+=2)for(let z=-260;z<260;z+=2)if(s.contains(x,z))pts.push([x,z]);
   const c=[0,1].map(i=>pts.reduce((a,p)=>a+p[i],0)/pts.length),d=p=>Math.hypot(p[0]-c[0],p[1]-c[1]);pts.sort((a,b)=>d(a)-d(b));__h.orbit.set(pts[0][0],0,pts[0][1]);},osm);
  await page.waitForFunction(n=>document.getElementById('floorCutBuilding').textContent===n,name,{timeout:20000});
  // Storeys from the building's own data (a surface also lists stair landings).
  const floors=JSON.parse(readFileSync(new URL(`../campuses/heping/buildings/${osm}/interior.json`,import.meta.url),'utf8')).floors.map(f=>[f.label,f.level]);
  const options=await page.locator('#floorCut option').allTextContents();assert.equal(options.length,floors.length+1,name);
  for(const label of labels){
   await page.locator('#floorCut').selectOption({label:label+' 以上隱藏'});
   const cut=await page.evaluate(()=>{let cut=null;__h.scene.traverse(o=>{if(o.userData.floorCutOriginal)cut=[o.material].flat()[0].clippingPlanes[0].constant;});return cut;});
   const i=floors.findIndex(f=>f[0]===label);assert(cut>floors[i][1]+1.5,`${name} ${label}: the storey stays`);if(floors[i+1])assert(cut<floors[i+1][1],`${name} ${label}: the next floor goes`);
   const lids=JSON.parse(readFileSync(new URL(`../campuses/heping/buildings/${osm}/interior.json`,import.meta.url),'utf8')).groups?.flatMap(g=>g.prisms).filter(p=>p.m==='ceiling'&&p.y0>floors[i][1]+2.15)||[];
   assert(lids.every(p=>p.y0>cut),`${name} ${label}: no ceiling is left over the storey`);
   if(shots){await page.evaluate(()=>{document.activeElement.blur();__h.setHeight(60);});await page.waitForTimeout(1200);await page.screenshot({path:`${shots}/${mobile?'m':'d'}-${osm}-${label}.png`});}
  }
  const [n,hidden]=await count();assert(n>0&&hidden>0);
  await page.locator('#floorCut').selectOption('');assert.deepEqual(await count(),[0,0],name+' fully restored');await page.evaluate(()=>document.activeElement.blur());
 }
 await page.locator('#floorCut').selectOption('1');const held=await page.evaluate(()=>{const o=__h.orbit;o.set(-48,0,-55);return document.getElementById('floorCutBuilding').textContent;});
 await page.waitForTimeout(400);assert.equal(await page.locator('#floorCutBuilding').textContent(),held,'a shown cut keeps its building');
 const before=await page.evaluate(()=>__h.player.position.toArray());await page.locator('#aerial').click();assert(!await page.evaluate(()=>__h.aerial));assert.deepEqual(await count(),[0,0]);assert.deepEqual(await page.evaluate(()=>__h.player.position.toArray()),before);
 await role(null);assert.equal(await parent(),'tools');
 await page.evaluate(()=>document.getElementById('aerial').click());await page.evaluate(()=>__h.orbit.set(-48,0,-55));await page.waitForTimeout(400);assert(await page.evaluate(()=>document.getElementById('floorCutBox').hidden),'visitors get no cut');
 assert.deepEqual(errors,[]);console.log(`PASS: ${mobile?'mobile landscape':'desktop'} developer aerial view and storey cut for 5 interiors`);await context.close();
}
try{await Promise.all([false,true].filter(m=>!only||(only==='mobile')===m).map(run));}finally{await browser.close();}

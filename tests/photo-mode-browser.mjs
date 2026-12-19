// Photo mode (photo-mode.js): P enters, the HUD hides, the free camera flies while the player stays put, the time
// slider and filters apply, 拍照 saves a JPEG of the screen with a preview, and Esc restores time, zoom and camera.
// Needs a static server on 127.0.0.1:8000 and THREE_DIR pointing at an installed three@0.160.1 package.
import {readFileSync,existsSync,writeFileSync} from 'node:fs';
import {requireBrowser} from './browser-skip.mjs';
const base='http://127.0.0.1:8000/',threeDir=process.env.THREE_DIR||'/tmp/node_modules/three',shots=process.env.SHOT_DIR;
const {chromium,devices}=await requireBrowser(import.meta.url,'photo-mode-browser');
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const hook="window.__ph={s:()=>({active:photoMode.active,body:document.body.className,tools:getComputedStyle(document.getElementById('tools')).display,cam:cam.position.toArray(),pos:player.position.toArray(),mode:dayNight.state.mode,hour:dayNight.state.hour,fov:cam.fov,filter:renderer.domElement.style.filter,preview:!document.querySelector('#photoUI .ph-preview').hidden,shots:photoMode.state.shots,last:photoMode.state.lastShot&&{size:photoMode.state.lastShot.blob.size,type:photoMode.state.lastShot.blob.type,w:photoMode.state.lastShot.width,h:photoMode.state.lastShot.height,name:photoMode.state.lastShot.name},canvas:[renderer.domElement.width,renderer.domElement.height],avatar:avatar.group.visible,tour:tour.active}),dataURL:()=>new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(photoMode.state.lastShot.blob);})};let previous=performance.now();";
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8').replace('let previous=performance.now();',hook);
async function open(options){
 const context=await browser.newContext(options);
 await context.route('https://cdn.jsdelivr.net/npm/three@0.160.1/**',r=>{const file=threeDir+new URL(r.request().url()).pathname.replace('/npm/three@0.160.1','');return existsSync(file)?r.fulfill({path:file,contentType:'text/javascript'}):r.abort();});
 await context.route('https://api.github.com/**',r=>r.fulfill({json:[]}));
 await context.route(u=>u.pathname==='/'||u.pathname==='/index.html',r=>r.fulfill({body:html,contentType:'text/html'}));
 await context.addInitScript(()=>localStorage.setItem('nknu-onboarding-v1','done'));
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(base+'?time=9');await page.waitForFunction('window.__ph',null,{timeout:240000});
 await page.getByRole('button',{name:'開始探索',exact:true}).click();
 return {context,page,errors,s:()=>page.evaluate('window.__ph.s()')};
}
const until=async(s,test,what,ms=120000)=>{const end=Date.now()+ms;for(;;){const v=await s();if(test(v))return v;assert(Date.now()<end,what+' '+JSON.stringify(v));await new Promise(r=>setTimeout(r,250));}};
const d2=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
{
 const {context,page,errors,s}=await open({viewport:{width:1100,height:680}});
 await page.waitForTimeout(800);
 let v=await s();const before={mode:v.mode,hour:v.hour,fov:v.fov},pos0=v.pos;
 await page.keyboard.press('p');v=await s();
 assert(v.active&&v.body.includes('photo-mode')&&v.tools==='none','P enters photo mode and hides the HUD '+JSON.stringify(v));
 const cam0=v.cam;
 await page.keyboard.down('w');await until(s,v=>d2(v.cam,cam0)>3,'W flies the camera');await page.keyboard.up('w');
 await page.keyboard.down('e');const y0=(await s()).cam[1];await until(s,v=>v.cam[1]>y0+1,'E raises the camera');await page.keyboard.up('e');
 v=await s();assert(d2(v.pos,pos0)<.01,'the player must not move in photo mode');
 // time, zoom, filter
 await page.locator('#photoUI .ph-time').fill('17.75');v=await s();assert(v.mode==='fixed'&&Math.abs(v.hour-17.75)<1e-6,'time slider sets the hour '+v.hour);
 await page.locator('#photoUI .ph-fov').fill('40');v=await s();assert(v.fov===40,'zoom sets the field of view');
 await page.locator('#photoUI [data-filter=morandi]').click();v=await s();assert(v.filter.includes('saturate(0.55)'),'filter applies to the canvas '+v.filter);
 await page.locator('#photoUI .ph-avatar').uncheck();await page.waitForTimeout(400);v=await s();assert(!v.avatar,'avatar can be hidden');
 await page.locator('#photoUI .ph-avatar').check();
 if(shots)await page.screenshot({path:shots+'/photo-mode-panel.png'});
 await page.keyboard.press('Space');
 v=await until(s,v=>v.preview&&v.shots===1,'Space takes a photo');
 assert(v.last.type==='image/jpeg'&&v.last.size>20000&&v.last.w===v.canvas[0]&&v.last.h===v.canvas[1]&&/^nknu-yanchao-\d{8}-\d{6}\.jpg$/.test(v.last.name),'photo is a full-size JPEG '+JSON.stringify(v.last));
 if(shots){writeFileSync(shots+'/photo-mode-shot.jpg',Buffer.from((await page.evaluate('window.__ph.dataURL()')).split(',')[1],'base64'));await page.screenshot({path:shots+'/photo-mode-preview.png'});}
 const href=await page.locator('#photoUI .ph-download').getAttribute('href');assert(href?.startsWith('blob:'),'download link points at the photo');
 await page.keyboard.press('Escape');v=await s();assert(v.active&&!v.preview,'Esc first closes the preview');
 await page.keyboard.press('Escape');v=await s();
 assert(!v.active&&!v.body.includes('photo-mode')&&v.tools!=='none','Esc leaves photo mode');
 assert(v.mode===before.mode&&Math.abs(v.hour-before.hour)<1e-6&&v.fov===before.fov&&v.filter==='','time, zoom and filter restored '+JSON.stringify({v,before}));
 await until(s,v=>d2(v.cam,v.pos)<20,'camera returns to the player');
 // the panel button enters too, and G does not start the tour while in photo mode
 await page.locator('#photoOpen').click();await page.keyboard.press('g');v=await s();
 assert(v.active&&!v.tour,'G is ignored in photo mode');
 await page.locator('#photoUI .ph-exit').click();v=await s();assert(!v.active,'返回遊戲 leaves');
 assert(!errors.length,'page errors: '+errors.join('\n'));
 await context.close();
}
{
 const {context,page,errors,s}=await open({...devices['iPhone 13']});
 await page.waitForTimeout(800);
 await page.locator('#hudMenuButton').click();await page.locator('#photoOpen').click();
 let v=await s();assert(v.active,'phone enters from the ☰ sheet');
 const stick=await page.locator('#joystick').boundingBox(),panel=await page.locator('#photoUI .ph-panel').boundingBox();
 const overlap=(a,b)=>a.x<b.x+b.width&&b.x<a.x+a.width&&a.y<b.y+b.height&&b.y<a.y+a.height;
 assert(stick&&stick.width>0&&!overlap(stick,panel),'joystick stays usable beside the panel '+JSON.stringify({stick,panel}));
 assert(await page.locator('#photoUI .ph-shoot').isVisible()&&!(await page.locator('#photoUI .ph-time').isVisible()),'phone starts folded with the shutter visible');
 if(shots)await page.screenshot({path:shots+'/photo-mode-phone-folded.png'});
 await page.locator('#photoUI .ph-collapse').click();
 assert(await page.locator('#photoUI .ph-up').isVisible()&&await page.locator('#photoUI .ph-shoot').isVisible(),'unfolded: lift buttons and shutter visible');
 if(shots)await page.screenshot({path:shots+'/photo-mode-phone.png'});
 assert(!errors.length,'page errors: '+errors.join('\n'));
 await context.close();
}
await browser.close();
console.log('photo mode browser checks passed');

// Two browser tabs in the same campus room see each other.
// Needs: python -m http.server 8000 (repo root) and, in server/multiplayer, `npx wrangler dev --port 8787`.
// Run:   node tests/multiplayer-browser.cjs   (not part of the CI *.mjs loop: it needs both servers)
const {chromium}=require('playwright');
const SITE=process.env.SITE||'http://127.0.0.1:8000';
const MP=process.env.MP_SERVER||'ws://127.0.0.1:8787';
const PAGE=process.env.PAGE||'index.html';
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};

(async()=>{
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const errors=[];
 async function player(name,color){
  const context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:1});
  // Optional local Three.js copy when the CDN is unreachable (same convention as tests/browser.py).
  if(process.env.THREE_MODULE_PATH)await context.route('https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js',r=>r.fulfill({path:process.env.THREE_MODULE_PATH,contentType:'text/javascript'}));
  await context.addInitScript(([n,c])=>localStorage.setItem('nknu-multiplayer-v1',JSON.stringify({name:n,color:c,auto:true})),[name,color]);
  const page=await context.newPage();page.on('pageerror',e=>errors.push(name+': '+e.message));
  await page.goto(`${SITE}/${PAGE}?mp=${encodeURIComponent(MP)}`);
  await page.getByRole('button',{name:'開始探索'}).click({timeout:180000});
  await page.waitForFunction(()=>document.querySelector('#multiplayerMenu .mp-status')?.textContent.startsWith('已連線'),null,{timeout:20000});
  return page;
 }
 const a=await player('阿明',1);
 const b=await player('小華',3);
 await a.waitForFunction(()=>document.querySelectorAll('#multiplayerMenu .mp-list li').length===2,null,{timeout:10000});
 const listA=await a.locator('#multiplayerMenu .mp-list').textContent();
 assert(listA.includes('小華'),'A should list B: '+listA);
 const listB=await b.locator('#multiplayerMenu .mp-list').textContent();
 assert(listB.includes('小華（你）')&&listB.includes('阿明'),'B list: '+listB);
 // B sees a remote avatar for A in the scene.
 await b.waitForFunction(()=>document.querySelector('#multiplayerMenu .mp-count')?.textContent==='2',null,{timeout:10000});
 // A gets on the scooter and drives; B sees the mode change.
 await a.keyboard.press('KeyR');
 await b.waitForFunction(()=>document.querySelector('#multiplayerMenu .mp-list').textContent.includes('騎車'),null,{timeout:5000});
 await a.keyboard.down('KeyW');await a.waitForTimeout(1500);await a.keyboard.up('KeyW');
 await b.waitForTimeout(800);
 // "前往" teleports B next to A.
 await b.locator('#multiplayerMenu summary').click();
 await b.getByRole('button',{name:'傳送到 阿明 旁邊'}).click();
 await b.waitForTimeout(500);
 const toast=await b.locator('#travelToast, #info').allInnerTexts();
 assert(toast.join(' ').includes('阿明'),'teleport toast: '+toast);
 await b.screenshot({path:process.env.SHOT||'multiplayer-b.png'});
 // Leaving removes the player on the other side.
 await a.close();
 await b.waitForFunction(()=>document.querySelectorAll('#multiplayerMenu .mp-list li').length===1,null,{timeout:10000});
 assert(!errors.length,'page errors: '+errors.join('\n'));
 console.log('multiplayer-browser: ok');
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});

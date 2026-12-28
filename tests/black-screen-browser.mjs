// 黑屏（2026-12-28）：自動畫質改解析度、載入中旋轉、開著地圖縮放、WebGL context 遺失，都不能留下空白畫布。
// node tests/black-screen-browser.mjs [quality|rotate|heping]（不帶參數全部跑）
import {requireBrowser} from './browser-skip.mjs';
import {serveRepo} from './serve-repo.mjs';
const {chromium}=await requireBrowser(import.meta.url,'black-screen-browser');
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);},base='http://127.0.0.1:8000/',only=process.argv[2];
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
// 繪圖緩衝區在畫面送出後就清掉，所以只能在同一個 rAF／resize 工作內讀。
const probe=()=>{
 const t=document.createElement('canvas');t.width=t.height=8;const g=t.getContext('2d',{willReadFrequently:true});
 const read=()=>{const c=document.querySelector('#scene canvas');if(!c)return null;g.clearRect(0,0,8,8);g.drawImage(c,0,0,8,8);return {w:c.width,blank:!g.getImageData(0,0,8,8).data.some(v=>v>0)};};
 window.__frames=[];window.__resized=[];const raf=window.requestAnimationFrame.bind(window);
 window.requestAnimationFrame=cb=>raf(n=>{cb(n);if(cb.name==='frame'||cb.name==='animate'){const r=read();if(r)window.__frames.push(r);}});
 window.__watchResize=()=>addEventListener('resize',()=>window.__resized.push(read()));
};
async function open(path,viewport){
 const context=await browser.newContext({viewport,deviceScaleFactor:2});await context.addInitScript(probe);await serveRepo(context,base);
 await context.route('https://api.github.com/**',r=>r.fulfill({json:[]}));
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));await page.goto(base+path);return{context,page,errors};
}
const start=async page=>{await page.waitForFunction(()=>!document.getElementById('play').disabled&&window.__frames.length>1,null,{timeout:240000});await page.evaluate(()=>document.getElementById('play').click());};
async function qualityCase(path){
 const {context,page,errors}=await open(path+'?quality=auto',{width:500,height:320});await start(page);
 await page.waitForFunction(()=>new Set(window.__frames.map(f=>f.w)).size>=2,null,{timeout:120000});   // 至少改過一次解析度
 const blank=await page.evaluate(()=>window.__frames.filter(f=>f.blank).length);
 assert(blank===0,`${path}: ${blank} 幀空白`);assert(!errors.length,errors.join('\n'));await context.close();console.log('PASS quality',path);
}
async function rotateCase(){
 const {context,page,errors}=await open('index.html',{width:320,height:500});
 await page.waitForSelector('#scene canvas',{state:'attached',timeout:120000});await page.setViewportSize({width:500,height:320});await start(page);
 const size=()=>page.evaluate(()=>{const s=document.querySelector('#scene canvas').style;return s.width+' '+s.height;});
 assert(await size()==='500px 320px','載入中旋轉後畫布尺寸 '+await size());
 await page.evaluate(()=>{window.__watchResize();document.getElementById('mapOpen').click();});
 await page.setViewportSize({width:640,height:340});await page.waitForFunction(()=>window.__resized.length>0,null,{timeout:60000});
 assert(await page.evaluate(()=>window.__resized.every(r=>!r.blank)),'開著地圖縮放後畫布空白');
 await page.evaluate(()=>document.getElementById('mapDialog').close());
 await page.evaluate(()=>{window.__ext=document.querySelector('#scene canvas').getContext('webgl2').getExtension('WEBGL_lose_context');window.__ext.loseContext();});
 await page.locator('#contextNotice').waitFor({timeout:30000});
 await page.getByRole('button',{name:'重新載入',exact:true}).waitFor({timeout:30000});
 await page.evaluate(()=>window.__ext.restoreContext());await page.locator('#contextNotice').waitFor({state:'hidden',timeout:30000});
 await page.evaluate(()=>{window.__frames.length=0;});await page.waitForFunction(()=>window.__frames.length>1,null,{timeout:120000});
 assert(await page.evaluate(()=>window.__frames.every(f=>!f.blank)),'還原後畫布空白');
 assert(!errors.length,errors.join('\n'));await context.close();console.log('PASS rotate / resize / context lost');
}
try{
 if(!only||only==='quality')await qualityCase('index.html');
 if(!only||only==='heping')await qualityCase('heping.html');
 if(!only||only==='rotate')await rotateCase();
}finally{await browser.close();}

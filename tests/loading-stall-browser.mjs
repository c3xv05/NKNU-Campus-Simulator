// 載入卡在 86%（2026-12-28）：看板圖片沒有回應時照樣載完；必要檔案沒有回應或程式出錯時要顯示原因與重新載入。
// node tests/loading-stall-browser.mjs [emblem|data|error|module]（不帶參數全部跑）
import {requireBrowser} from './browser-skip.mjs';
import {serveRepo} from './serve-repo.mjs';
const {chromium}=await requireBrowser(import.meta.url,'loading-stall-browser');
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);},base='http://127.0.0.1:8000/',only=process.argv[2];
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const CASES={
 emblem:['**/nknu-emblem.png',()=>{},null],
 data:['**/welcome-board/board.json',()=>{},'載入停住了'],
 error:['**/facilities/stadium/renderer.js',r=>r.fulfill({contentType:'text/javascript',body:'export const addStadium=()=>{throw new Error("測試錯誤")}'}),'測試錯誤'],
 module:['**/street-lamps.js',r=>r.fulfill({status:404,body:''}),'程式檔案下載失敗'],
};
try{for(const [name,[url,handler,expected]] of Object.entries(CASES)){
 if(only&&only!==name)continue;
 const context=await browser.newContext({viewport:{width:640,height:360}});await serveRepo(context,base);await context.route('https://api.github.com/**',r=>r.fulfill({json:[]}));await context.route(url,handler);
 const page=await context.newPage();await page.goto(base,{waitUntil:'commit'});
 if(expected){await page.locator('#loadRetry').waitFor({state:'attached',timeout:120000});assert(await page.locator('#loadRetry').evaluate(b=>{const r=b.getBoundingClientRect();return r.height>0&&r.top>=0&&r.bottom<=innerHeight;}),name+': 按鈕不在畫面內');const text=await page.locator('#panel').innerText();assert(text.includes(expected),name+': '+text);}
 else{await page.waitForFunction(()=>!document.getElementById('play').disabled,null,{timeout:120000});assert(await page.locator('#loadRetry').count()===0,name+': 不該出現錯誤');}
 if(process.env.SHOT_DIR)await page.screenshot({path:`${process.env.SHOT_DIR}/loading-${name}.png`});
 await context.close();console.log('PASS',name);
}}finally{await browser.close();}

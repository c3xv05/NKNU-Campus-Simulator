// 自動畫質（adaptive-quality.js）：用模擬的幀時間檢查升降級，不需要瀏覽器。
import assert from 'node:assert/strict';
const store=new Map();
const env={touch:0,coarse:false,w:1440,h:900};
Object.defineProperty(globalThis,'navigator',{configurable:true,get:()=>({webdriver:false,maxTouchPoints:env.touch})});
Object.assign(globalThis,{location:{search:''},document:{hidden:false},devicePixelRatio:2,
 localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},matchMedia:()=>({matches:env.coarse})});
Object.defineProperty(globalThis,'screen',{configurable:true,get:()=>({width:env.w,height:env.h})});
const {mountAdaptiveQuality,pixelRatioRange,isTablet}=await import('../adaptive-quality.js');
// cost(ratio,shadows) = 幀時間（毫秒）
function run(cost,seconds,options,keep=false){
 if(!keep)store.clear();
 let ratio=0,dips=0;const light={castShadow:true},q=mountAdaptiveQuality({getPixelRatio:()=>ratio,setPixelRatio:r=>{if(r<ratio)dips++;ratio=r;}},{...options,shadowLight:light});
 for(let now=1;now<seconds*1000;){q.tick(now);now+=cost(ratio,light.castShadow);}
 return{ratio,shadows:light.castShadow,dips};
}
const vsync=ms=>Math.ceil(ms/16.67-1e-6)*16.67;
// 裝置分級
assert.deepEqual(pixelRatioRange(),{maxRatio:2});assert.deepEqual(pixelRatioRange(1.5),{maxRatio:1.5});
Object.assign(env,{touch:5,coarse:true,w:1366,h:1024});assert.ok(isTablet());assert.deepEqual(pixelRatioRange(1.5),{maxRatio:2,startRatio:1.5});
Object.assign(env,{w:844,h:390});globalThis.devicePixelRatio=3;assert.ok(!isTablet());assert.deepEqual(pixelRatioRange(),{maxRatio:1.5});globalThis.devicePixelRatio=2;
const tablet={maxRatio:2,startRatio:1.5};
// 跑得動的平板：從 1.5 升到 2，陰影保留
assert.deepEqual(run(()=>16.67,60,tablet),{ratio:2,shadows:true,dips:0});
// 系統鎖 30 fps（低耗電模式）：降級沒用，要還原解析度與陰影
let r=run(()=>33.3,60,tablet);assert.equal(r.ratio,1.5);assert.equal(r.shadows,true);
// 瓶頸是繪製數量：解析度還原，關陰影有用就保持關
r=run((q,s)=>s?32:20,90,{maxRatio:2});assert.equal(r.ratio,2);assert.equal(r.shadows,false);
// 瓶頸是像素（內顯）：照樣降到跑得順的等級，含垂直同步把進步藏起來的情況
r=run(q=>5+q*q*9,90,{maxRatio:2});assert.ok(r.ratio<=1.25&&r.ratio>=1,String(r.ratio));assert.equal(r.shadows,true);
r=run(q=>vsync(2+q*q*7),90,{maxRatio:2});assert.ok(r.ratio<=1.25&&r.ratio>=1,'vsync '+r.ratio);
// 舊版留下的低等級不沿用；新版穩定的等級會沿用
store.clear();store.set('nknu-quality-level','0.75');assert.equal(run(()=>20,3,tablet,true).ratio,1.5);
store.set('nknu-quality-level-2','1.25');assert.equal(run(()=>20,3,tablet,true).ratio,1.25);
// 設定選單：立即套用、記住，切回自動會還原裝置預設
{store.clear();globalThis.devicePixelRatio=3;let ratio=0,disposed=0;
 const light={castShadow:true,shadow:{map:{dispose(){disposed++;}},mapSize:{x:1024,setScalar(v){this.x=v;}}}};
 const q=mountAdaptiveQuality({getPixelRatio:()=>ratio,setPixelRatio:r=>{ratio=r;}},{maxRatio:1.5,shadowLight:light});
 assert.equal(ratio,1.5);q.setMode('high');assert.deepEqual([ratio,light.castShadow,light.shadow.mapSize.x,disposed],[2,true,2048,1]);
 for(let now=1;now<60000;now+=80)q.tick(now);assert.equal(ratio,2,'固定模式不自動降');
 q.setMode('low');assert.deepEqual(q.state(),{mode:'low',ratio:1,shadows:false});assert.equal(store.get('nknu-quality-mode'),'low');
 q.setMode('bogus');assert.equal(q.state().mode,'low');
 q.setMode('auto');assert.deepEqual([ratio,light.castShadow,light.shadow.mapSize.x],[1.5,true,1024]);
 store.set('nknu-quality-mode','medium');mountAdaptiveQuality({getPixelRatio:()=>ratio,setPixelRatio:r=>{ratio=r;}},{maxRatio:2,shadowLight:light});assert.equal(ratio,1.5);}
console.log('adaptive quality OK');

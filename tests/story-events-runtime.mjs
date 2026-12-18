// 校園事件卡的觸發邏輯（純函式）：地點、時段、移動方式、每天一次、間隔、爬坡、抵達。
import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {createStoryDirector,inHours,readStore,effectChips} from '../campus-events.js';
import {STORY_TRIGGERS,STORY_TIMING,IMPLEMENTED_IDS} from '../data/story-event-triggers.js';
import {STORY_GROUPS,STORY_EVENT_CATALOG} from '../data/story-event-catalog.js';
const draft=JSON.parse(readFileSync(new URL('../docs/research/story-events-draft.json',import.meta.url)));
const review=JSON.parse(readFileSync(new URL('../docs/research/story-events-review.json',import.meta.url))).events;
const ids=new Set(Object.values(draft.campuses).flat().map(e=>e.id));
assert.equal(new Set(IMPLEMENTED_IDS).size,IMPLEMENTED_IDS.length,'each event triggers once');
const USER_EXCEPTIONS=['HP_13','YC_29'];   // 2026-12-18 使用者：奶蛙立牌未查證，但要做出來（期末專案）
for(const id of IMPLEMENTED_IDS){assert(ids.has(id),id);assert(!review[id].verify||USER_EXCEPTIONS.includes(id),id+' 待查證事件不上線');}
for(const id of ['HP_27','HP_30','HP_23','HP_24','HP_07','HP_14','YC_14','YC_04','YC_16'])assert(!IMPLEMENTED_IDS.includes(id),id+' 不在這一批');
// 開發者頁的已上線總覽必須和實際觸發條件同步
assert.deepEqual(STORY_EVENT_CATALOG.map(c=>c.id).sort(),[...IMPLEMENTED_IDS].sort(),'catalog lists exactly the live events');
for(const c of STORY_EVENT_CATALOG){assert(STORY_GROUPS.some(g=>g.key===c.group),c.id);assert(c.place&&c.time&&c.story,c.id);const campus=Object.entries(STORY_TRIGGERS).find(([,l])=>l.some(t=>t.id===c.id))[0];assert.equal(c.campus,campus,c.id+' campus');}
assert(inHours(23,[22,2])&&inHours(1,[22,2])&&!inHours(12,[22,2])&&inHours(16.8,[16.75,17.5]));
const today='2026-12-17',S=(o)=>({x:0,z:0,y:0,hour:12,mode:'walk',blocked:false,today,...o});
{ // place + hours + gap + once per day
 const d=createStoryDirector({campus:'yanchao',triggers:STORY_TRIGGERS.yanchao.filter(t=>t.id!=='YC_02'),random:()=>0});
 assert.equal(d.step(S({t:5,x:-225.76,z:-33.59})),null,'start delay');
 assert.equal(d.step(S({t:30,x:-225.76,z:-33.59,hour:9})),null,'outside lunch hours');
 const c=d.step(S({t:31,x:-225.76,z:-33.59}));assert.equal(c.id,'YC_11');d.markSeen('YC_11',0,today);
 assert.equal(d.step(S({t:40,x:-79.05,z:-183.79,hour:17})),null,'gap between cards');
 assert.equal(d.step(S({t:31+STORY_TIMING.gap,x:-79.05,z:-183.79,hour:17})).id,'YC_05');
 assert.equal(d.step(S({t:1000,x:-225.76,z:-33.59})).id!=='YC_11',true,'not twice a day');
}
{ // mode and climb
 const d=createStoryDirector({campus:'yanchao',triggers:STORY_TRIGGERS.yanchao.filter(t=>['YC_03','YC_07'].includes(t.id))});
 assert.equal(d.step(S({t:30,x:-279,z:512,mode:'walk'})),null,'scooter only');
 assert.equal(d.step(S({t:31,x:-279,z:512,mode:'scooter'})).id,'YC_03');
 const d2=createStoryDirector({campus:'yanchao',triggers:STORY_TRIGGERS.yanchao.filter(t=>t.id==='YC_07')});
 for(let t=30;t<80;t++)assert.equal(d2.step(S({t,x:t-30,y:(t-30)*.2})),null);
 assert.equal(d2.step(S({t:80,x:50,y:10.2})).id,'YC_07','10 m climb on foot');
 const d4=createStoryDirector({campus:'yanchao',triggers:STORY_TRIGGERS.yanchao.filter(t=>t.id==='YC_07')});
 d4.step(S({t:30,y:0}));assert.equal(d4.step(S({t:31,x:200,y:20})),null,'teleport is not a climb');assert.equal(d4.step(S({t:32,x:200.5,y:20.1})),null);
 const d3=createStoryDirector({campus:'yanchao',triggers:STORY_TRIGGERS.yanchao.filter(t=>t.id==='YC_07')});
 d3.step(S({t:30,y:0,mode:'scooter'}));assert.equal(d3.step(S({t:40,y:12,mode:'scooter'})),null,'riding does not count');
}
{ // first visit, arrival, random, blocked
 const d=createStoryDirector({campus:'yanchao'});assert.equal(d.step(S({t:3.5})).id,'YC_02');d.markSeen('YC_02',1,today);
 const d2=createStoryDirector({campus:'yanchao',store:d.store});assert.notEqual(d2.step(S({t:3.5,today:'2027-01-01'}))?.id,'YC_02','first visit only once ever');
 const h=createStoryDirector({campus:'heping',arrivedFrom:'yanchao'});assert.equal(h.step(S({t:4,hour:3})).id,'YC_12');
 const r=createStoryDirector({campus:'heping',random:()=>0});assert.equal(r.step(S({t:STORY_TIMING.randomAfter+1,hour:3,blocked:true})),null);assert.equal(r.step(S({t:STORY_TIMING.randomAfter+1,hour:3})).id,'HP_25');
}
{ // anchors: moving / time-limited NPCs and animals
 let dog=null;const d=createStoryDirector({campus:'yanchao',triggers:STORY_TRIGGERS.yanchao.filter(t=>t.id==='YC_08'),getAnchor:n=>n==='dog'?dog:null});
 assert.equal(d.step(S({t:30,x:10,z:10})),null,'dog not out');dog=[100,100];assert.equal(d.step(S({t:31,x:10,z:10})),null,'too far');
 dog=[12,13];assert.equal(d.step(S({t:32,x:10,z:10,mode:'scooter'})),null,'walk only');assert.equal(d.step(S({t:33,x:10,z:10})).id,'YC_08');
}
assert.deepEqual(readStore({getItem:()=>'{bad'}),{seen:{},log:[]});
assert.deepEqual(effectChips({money:-45,mood:15,energy:0}).map(c=>c.text),['心情 +15','金錢 -45']);
console.log(`PASS: ${IMPLEMENTED_IDS.length} story events wired (place, hours, mode, climb, first visit, arrival, random, once a day)`);

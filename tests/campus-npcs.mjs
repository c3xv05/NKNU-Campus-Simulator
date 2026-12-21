// NPC 名冊（data/campus-npcs.js）與 npc-actors.js 的純函式：欄位、時段、事件連結、朋友 NPC 確認規則、蓋章任務。
import assert from 'node:assert/strict';
import {CAMPUS_NPCS,NPC_KINDS,NPC_STATUS,npcsFor} from '../data/campus-npcs.js';
import {STORY_TRIGGERS} from '../data/story-event-triggers.js';
import {questState,questText,nextLine,insetLoop,hull,readQuests,NPC_QUEST_KEY} from '../npc-actors.js';

const BEHAVIOURS=new Set(['stand','sweep','jog','ball','look','read','notes','wave']);
const ids=new Set();
const hoursOk=h=>(Array.isArray(h[0])?h:[h]).every(([a,b])=>a>=0&&a<=24&&b>=0&&b<=24&&a!==b);
for(const n of CAMPUS_NPCS){
 assert.ok(!ids.has(n.id),'unique id '+n.id);ids.add(n.id);
 assert.ok(['yanchao','heping'].includes(n.campus),n.id+' campus');
 assert.ok(n.kind in NPC_KINDS&&n.status in NPC_STATUS,n.id+' kind/status');
 assert.ok(BEHAVIOURS.has(n.behaviour),n.id+' behaviour');
 assert.ok(n.name&&n.role&&n.place,n.id+' name/role/place');
 assert.ok(Array.isArray(n.hours)&&hoursOk(n.hours),n.id+' hours');
 assert.ok(n.lines?.length||n.quest,n.id+' has lines');
 if(['jog','ball'].includes(n.behaviour))assert.ok(n.count>=2,n.id+' crowd count');
 else if(n.behaviour==='ball')assert.ok(n.court);
 else assert.ok(n.at||n.near||n.court,n.id+' has a place to stand');
 // linked events exist on the same campus and use the NPC
 if(n.event){const t=STORY_TRIGGERS[n.campus].find(x=>x.id===n.event);assert.ok(t,n.id+' event wired');
  if(n.anchor)assert.equal(t.anchor,n.anchor,n.id+' event follows the NPC');else assert.equal(t.kind,'quest');}
 // friend NPCs only go live after the person agreed to every item on the card
 if(n.kind==='friend'&&n.status==='live')assert.ok(n.consent&&Object.values(n.consent).every(Boolean),n.id+' friend consent');
}
assert.ok(npcsFor('yanchao').length>=6&&npcsFor('heping').length>=6);
assert.ok(npcsFor('heping').every(n=>n.status==='live'));
// a pending friend stays out of the game, shows in preview
const pending={id:'friend-test',campus:'heping',kind:'friend',status:'pending'};CAMPUS_NPCS.push(pending);
assert.ok(!npcsFor('heping').includes(pending)&&npcsFor('heping',{includePending:true}).includes(pending));CAMPUS_NPCS.pop();

// quest state resets each day and lists what is left
const q=CAMPUS_NPCS.find(n=>n.quest).quest;
assert.equal(questText(q,questState({},q.id,'2026-12-21')),q.intro);
const all={[q.id]:{day:'2026-12-21',got:['愛閱館'],done:false}};
const st=questState(all,q.id,'2026-12-21');assert.ok(st.started&&st.got.length===1);
assert.ok(questText(q,st).includes('圖書館、活動中心')&&!questText(q,st).includes('愛閱館、'));
assert.equal(questText(q,{started:true,got:[...q.stations],done:false}),q.done);
assert.equal(questText(q,{started:true,got:[],done:true}),q.after);
assert.equal(questState(all,q.id,'2026-12-22').started,false,'yesterday does not count');
assert.equal(questText(q,{started:true,got:['圖書館'],done:false},['圖書館']),q.done,'only placed stations count');
assert.equal(questText(q,{started:true,got:[],done:false}),q.intro,'right after accepting, the intro is shown');
const mem={getItem:k=>k===NPC_QUEST_KEY?'{bad':null};assert.deepEqual(readQuests(mem),{});

// lines cycle, loops inset, hull
assert.equal(nextLine(['a','b'],3),'b');assert.equal(nextLine([],0),'');
const sq=hull([[0,0],[10,0],[10,10],[0,10],[5,5],[3,7]]);assert.equal(sq.length,4);
const ins=insetLoop(sq,2);assert.ok(ins.every(([x,z])=>x>0&&x<10&&z>0&&z<10));
console.log('PASS: NPC roster fields, event links, friend consent rule, stamp quest and track loop helpers');
import {trackLane} from '../npc-actors.js';
// ring between radius 30 and 40: the lane sits 1.2 m outside the inner edge, on the ring
const ring=(x,z)=>{const r=Math.hypot(x,z);return r>=30&&r<=40;},pts=[];for(let k=0;k<36;k++){const a=k/36*6.283;pts.push([Math.cos(a)*40,Math.sin(a)*40]);}
const lane=trackLane(ring,pts,1.2);assert.ok(lane&&lane.length>60&&lane.every(([x,z])=>ring(x,z)&&Math.hypot(x,z)<32),'lane on the inner part of the track');
console.log('PASS: track lane follows the inner edge');

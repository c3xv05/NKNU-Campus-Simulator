// Quest state (quests.js, user 2026-12-07): accept/advance/complete persist through storage, the tour
// stops exist as campus places, and the freshman follows the player's trail without overtaking.
import assert from 'node:assert/strict';import fs from 'node:fs';
import {QUESTS,TOUR_STOPS,QUEST_KEY,createQuestLog,createTrail,questById} from '../quests.js';

const store=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),m};};

// Definitions.
assert.deepEqual(QUESTS.map(q=>q.id),['freshman','tour','turkey','mystery']);
for(const q of QUESTS){assert.ok(q.title&&q.summary&&q.steps.length>0,q.id);}
const campus=JSON.parse(fs.readFileSync(new URL('../data/campus.json',import.meta.url)));
const names=new Set(campus.places.map(p=>p.name));
for(const s of TOUR_STOPS)assert.ok(names.has(s.place),'tour stop is not a campus place: '+s.place);
assert.equal(questById('tour').steps.length,TOUR_STOPS.length);

// State machine + persistence.
const s=store(),log=createQuestLog(s);
assert.equal(log.status('tour'),'none');assert.equal(log.objective('tour'),null);
assert.ok(log.accept('tour'));assert.ok(!log.accept('tour'),'accepted twice');assert.ok(!log.accept('nope'));
assert.equal(log.objective('tour'),questById('tour').steps[0]);
for(let i=1;i<TOUR_STOPS.length;i++){assert.equal(log.advance('tour'),'active');assert.equal(log.step('tour'),i);}
assert.equal(log.advance('tour'),'done');assert.equal(log.objective('tour'),'已完成');
assert.equal(log.advance('tour'),'done','advancing a finished quest changed it');
log.accept('turkey');log.setData('turkey',{photos:2});
const again=createQuestLog(s);
assert.equal(again.status('tour'),'done');assert.equal(again.data('turkey').photos,2);
assert.ok(JSON.parse(s.getItem(QUEST_KEY)).quests.turkey);
again.complete('turkey');assert.equal(again.status('turkey'),'done');
let changes=0;again.onChange(()=>changes++);again.reset();assert.equal(changes,1);assert.equal(again.status('tour'),'none');
// Broken storage is ignored, not fatal.
const bad=store();bad.setItem(QUEST_KEY,'{oops');assert.equal(createQuestLog(bad).status('tour'),'none');

// Trail following: keeps ~2.2 m behind, never passes the player, climbs with the trail.
const trail=createTrail(),npc={x:0,y:0,z:0};
for(let i=0;i<=100;i++)trail.push({x:i*.25,y:i*.02,z:0});           // player walked 25 m east, 2 m up
for(let k=0;k<400;k++)trail.follow(npc,.1);
assert.ok(Math.abs(npc.x-(25-2.2))<.3,'follower gap '+npc.x);
assert.ok(npc.x<25&&npc.y>1.5&&npc.y<2,'follower height '+npc.y);
const before=npc.x;trail.follow(npc,10);assert.ok(npc.x-before<1e-6,'follower moved without new trail');
trail.clear();assert.equal(trail.follow(npc,5),0);
console.log('quests ok');

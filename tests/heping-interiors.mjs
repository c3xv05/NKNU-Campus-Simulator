import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHepingWorld} from '../heping-world.js';
import {createPlanSurface} from '../buildings/zhili/interior.js';
import {buildRoomIndex,searchRooms,roomSpot} from '../room-search.js';

const data=JSON.parse(readFileSync(new URL('../campuses/heping/campus.json',import.meta.url)));
const OSMS=[179221556,179221553,179221555];
const adapter={places:data.buildings,buildings:data.buildings,planInteriors:{}};
const terrain={platformHeight:()=>0,height:()=>0};
for(const osm of OSMS){
 const intData=JSON.parse(readFileSync(new URL(`../campuses/heping/buildings/${osm}/interior.json`,import.meta.url)));
 // Mark exits open just like addZhiliInterior does at runtime
 for(const fl of intData.floors)for(const e of fl.exits)e.open=Boolean(e.forceOpen);
 adapter.planInteriors[osm]=intData;
}
const surfaces=OSMS.map(osm=>createPlanSurface(adapter,terrain,osm));
assert.equal(surfaces.length,3);
const world=createHepingWorld(data,surfaces);

// 1. Floor containment rule: no furniture box may protrude outside [0, floorHeight - slab]
for(const osm of OSMS){
 const d=adapter.planInteriors[osm],H=d.floorHeight,slab=d.slab||.2;
 for(const fl of d.floors){
  for(const f of fl.furniture||[]){
   assert(f.y[0]>=0&&f.y[1]<=H-slab+1e-6,`${osm} ${fl.key} furniture y=${f.y} violates floor containment`);
  }
 }
}

// 2. Helper to walk straight between two world points in small steps
function walkPath(pts,startY){
 const p={x:pts[0][0],y:startY,z:pts[0][1]};
 const sup0=world.supportAt(p.x,p.z,p.y);
 assert(sup0!==null,`No support at start (${p.x},${p.y},${p.z})`);
 p.y=sup0;
 for(let i=1;i<pts.length;i++){
  const dx=pts[i][0]-p.x,dz=pts[i][1]-p.z,dist=Math.hypot(dx,dz);
  const steps=Math.max(1,Math.ceil(dist/.12));
  for(let k=0;k<steps;k++){
   const ok=world.move(p,dx/steps,dz/steps,.28,false);
   assert(ok,`Blocked at step ${k}/${steps} toward seg ${i}: (${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)})`);
  }
 }
 return p;
}

const tf=osm=>{const t=adapter.planInteriors[osm].transform;return(x,y)=>[t.a*x-t.b*y+t.tx,t.b*x+t.a*y+t.tz];};
const admW=tf(179221556),libW=tf(179221553),eduW=tf(179221555);

// 3. Walk straight through 行政大樓 1F central 穿堂 (west roundabout -> east Vienna Forest)
const pBreeze=walkPath([admW(-11,0),admW(0,0),admW(11,0)],0.08);
assert(Math.abs(pBreeze.y)<.2,'Admin 1F breezeway stays at ground level');

// 4. Walk across North Skybridge (行政大樓 -> 圖書館) and South Skybridge (行政大樓 -> 教育大樓) on B1, 2F, 3F, 4F!
for(const [label,y] of [['B1',-3.52],['2F',3.68],['3F',7.28],['4F',10.88]]){
 // North skybridge: Admin corridor -> North Bridge -> Library south corridor
 const pN=walkPath([admW(0,-15),admW(0,-30),admW(0,-42),libW(23.3,4.5)],y);
 assert(Math.abs(pN.y-y)<.15,`North bridge ${label} height mismatch: ${pN.y} vs ${y}`);
 // South skybridge: Admin corridor -> South Bridge -> Education north corridor
 const pS=walkPath([admW(0,15),admW(0,30),admW(0,42),eduW(24.7,-6.0)],y);
 assert(Math.abs(pS.y-y)<.15,`South bridge ${label} height mismatch: ${pS.y} vs ${y}`);
}

// 5. Climb staircases in all 3 buildings!
// Admin north stair: 1F -> 2F (enter from east corridor x=0, y=-8.0 -> west to landing x=-8.0 -> turn north y=-10.2 -> east to x=0)
const pAdmUp=walkPath([admW(0,-7.8),admW(-8.0,-7.8),admW(-8.0,-10.0),admW(0,-10.0)],0.08);
assert(Math.abs(pAdmUp.y-3.68)<.35,`Admin stair 1F->2F failed, y=${pAdmUp.y}`);

// Library west stair: 1F -> 2F (entrance S at y=-1.8: enter south-west x=-32.4, walk north to landing y=-6.8, turn east x=-30.0, walk south to y=-0.5)
const pLibUp=walkPath([libW(-32.4,-0.5),libW(-32.4,-6.8),libW(-30.0,-6.8),libW(-30.0,-0.5)],0.08);
assert(Math.abs(pLibUp.y-3.68)<.35,`Library stair 1F->2F failed, y=${pLibUp.y}`);

// Education west stair: 1F -> 2F (entrance N at y=-4.2: enter north-east x=-28.5, walk south to landing y=1.3, turn west x=-31.0, walk north to y=-5.5)
const pEduUp=walkPath([eduW(-28.5,-5.5),eduW(-28.5,1.3),eduW(-31.0,1.3),eduW(-31.0,-5.5)],0.08);
assert(Math.abs(pEduUp.y-3.68)<.35,`Education stair 1F->2F failed, y=${pEduUp.y}`);

// Admin north stair: 9F -> 10F
const pAdm10=walkPath([admW(0,-7.8),admW(-8.0,-7.8),admW(-8.0,-10.0),admW(0,-10.0)],28.88);
assert(Math.abs(pAdm10.y-32.48)<.35,`Admin stair 9F->10F failed, y=${pAdm10.y}`);

// 6. Room search index covers all 3 buildings & finds key rooms with valid walkable spots!
const rooms=buildRoomIndex(adapter,terrain);
assert(rooms.length>=170,`Expected >=170 Heping rooms, got ${rooms.length}`);
for(const q of ['校長室','總務長室','0603','0701','01001','國際會議廳','圖書館 3F','教育 1105','1401']){
 const hits=searchRooms(rooms,q,{x:-48,z:-45});
 assert(hits.length>0,`Room search failed for "${q}"`);
 const spot=roomSpot(hits[0]);
 assert(spot,`No walkable spot for "${q}" (${hits[0].title})`);
}

console.log(`PASS: Heping 3 roundabout interiors (${rooms.length} searchable rooms, Admin B1–10F), 1F breezeway, B1 & 2F–4F skybridges, staircases, floor containment`);

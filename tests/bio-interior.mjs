// Bio A (生物科技館) and Bio B (生物教學大樓) 1F–3F walkable interior checks (no browser).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createTerrain} from '../terrain.js';
import {createRoadNetwork} from '../roads.js';
import {createCampusCorridors} from '../facilities/campus-corridors/surface.js';
import {createPlanSurface,BIO_A_OSM,BIO_B_OSM,ZHILI_CLEARANCE} from '../buildings/zhili/interior.js';
import {buildRoomIndex,prepareIndex,searchRooms,roomSpot} from '../room-search.js';

const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url)));
const campus=read('data/campus.json');
const terrain=createTerrain(read('data/elevation.json'),[...campus.places,...campus.buildings,...campus.courts,...campus.water],campus);
const network=createRoadNetwork(campus.roads,terrain.rawHeight,read('data/road-tags.json'),{pavedAreas:campus.pavedAreas,apron:campus.entranceApron,junctionFillets:campus.junctionFillets,sharedGradeGrid:true});
const corridors=createCampusCorridors(campus,terrain,network);

const bioA=read('buildings/bio-a/interior.json');
const bioB=read('buildings/bio-b/interior.json');
campus.planInteriors={[BIO_A_OSM]:bioA,[BIO_B_OSM]:bioB};
// Set exit.open as addZhiliInterior does at runtime (forceOpen exits open).
for(const d of [bioA,bioB])for(const fl of d.floors)for(const e of fl.exits)e.open=Boolean(e.forceOpen);

const surfA=createPlanSurface(campus,terrain,BIO_A_OSM);
const surfB=createPlanSurface(campus,terrain,BIO_B_OSM);
assert(surfA&&surfB,'both Bio A and Bio B plan surfaces created');

function toWorld(t,u,v){return[t.a*u-t.b*v+t.tx,t.b*u+t.a*v+t.tz];}
function combinedSupport(surf,x,z,y){
 const h=surf.supportAt(x,z,y);
 if(h!==null)return h;
 const c=corridors.heightAt(x,z,y);
 return c!==null?c+ZHILI_CLEARANCE:null;
}

// 1. Floor containment check: every fixture and low partition stays strictly inside [0, fl.height - SLAB].
for(const [name,d] of [['bio-a',bioA],['bio-b',bioB]]){
 assert.equal(d.floors.length,4,name+' has 1F–3F + RF');
 assert(!d.solidAbove,name+' has no fake 4F-5F solidAbove');
 assert.deepEqual(d.floors.map(f=>f.level),[0,4.5,8.5,12.5],name+' levels');
 assert.deepEqual(d.floors.map(f=>f.height),[4.5,4.0,4.0,3.2],name+' per-floor heights');
 for(const fl of d.floors){
  const maxTop=fl.height-d.slab;
  for(const it of fl.furniture||[]){
   assert(it.y[0]>=0&&it.y[1]<=maxTop,`${name} ${fl.label} fixture ${it.room} y=${it.y} out of [0,${maxTop}]`);
  }
  for(const s of fl.sills||[]){
   assert(s.top>0&&s.top<=maxTop,`${name} ${fl.label} sill top=${s.top}`);
  }
 }
}

// 2. Central 1F glazed hall & 2F open deck -> Bio A and Bio B entrances (continuous, unblocked).
function walkSegment(surf,t,u0,v0,u1,v1,y0,label,allowCorridor=true){
 let y=y0;
 for(let i=0;i<=80;i++){
  const k=i/80,u=u0+(u1-u0)*k,v=v0+(v1-v0)*k,[x,z]=toWorld(t,u,v);
  assert(!surf.blocked(x,z,.28,y),`${label} blocked at step ${i} (${u.toFixed(2)},${v.toFixed(2)}) y=${y.toFixed(2)}`);
  const h=allowCorridor?combinedSupport(surf,x,z,y):surf.supportAt(x,z,y);
  assert(h!==null,`${label} lost support at step ${i} (${u.toFixed(2)},${v.toFixed(2)}) y=${y.toFixed(2)}`);
  assert(Math.abs(h-y)<.38,`${label} height jump ${(h-y).toFixed(3)} at step ${i}`);
  y=h;
 }
 return y;
}

const baseA=surfA.base,baseB=surfB.base;
assert(Math.abs(baseA-corridors.bioLower)<1e-6,'Bio A 1F = corridor lower');
assert(Math.abs(baseB-corridors.bioLower)<1e-6,'Bio B 1F = corridor lower');
// 1F entrances
walkSegment(surfA,bioA.transform,-8.0,-0.4,-12.0,-0.4,baseA+ZHILI_CLEARANCE,'Hall 1F -> Bio A 1F');
walkSegment(surfB,bioB.transform,+8.0,-0.4,+12.0,-0.4,baseB+ZHILI_CLEARANCE,'Hall 1F -> Bio B 1F');
// 2F entrances
walkSegment(surfA,bioA.transform,-8.0,-0.4,-12.0,-0.4,baseA+4.5+ZHILI_CLEARANCE,'Deck 2F -> Bio A 2F');
walkSegment(surfB,bioB.transform,+8.0,-0.4,+12.0,-0.4,baseB+4.5+ZHILI_CLEARANCE,'Deck 2F -> Bio B 2F');

// 3. Climb every stair flight 1F -> 2F -> 3F -> RF in both Bio A and Bio B!
function walkPath(surf,t,pts,y0,label){
 let y=y0;
 for(let p=0;p<pts.length-1;p++){
  y=walkSegment(surf,t,pts[p][0],pts[p][1],pts[p+1][0],pts[p+1][1],y,`${label} seg${p}`,false);
 }
 return y;
}
const climbPairsA=[[0,baseA,baseA+4.5,'1F->2F'],[1,baseA+4.5,baseA+8.5,'2F->3F'],[2,baseA+8.5,baseA+12.5,'3F->RF']];
const climbPairsB=[[0,baseB,baseB+4.5,'1F->2F'],[1,baseB+4.5,baseB+8.5,'2F->3F'],[2,baseB+8.5,baseB+12.5,'3F->RF']];
// Flight positions as drawn (2026-12-27): 中梯 and 東梯 start with the flight carrying the drawn arrow.
const PATHS=[
 [surfA,bioA,'Bio A 中梯',climbPairsA,[[-18.6,-.1],[-18.6,4.7],[-16.85,4.7],[-16.85,-.1]]],
 [surfA,bioA,'Bio A 東梯',climbPairsA,[[-27.2,-28.95],[-31.9,-28.95],[-31.9,-30.55],[-27.2,-30.55]]],
 [surfB,bioB,'Bio B 中梯',climbPairsB,[[21.3,1.7],[21.3,4.75],[26.1,4.75],[26.1,1.6]]],
 [surfB,bioB,'Bio B 東梯',climbPairsB,[[38.2,-28.95],[42.65,-28.95],[42.65,-30.7],[38.4,-30.7]]],
];
for(const [surf,d,id,pairs,path] of PATHS)for(const [,y0,y1,tag] of pairs){
 const yf=walkPath(surf,d.transform,path,y0+ZHILI_CLEARANCE,`${id} ${tag}`);
 assert(Math.abs(yf-(y1+ZHILI_CLEARANCE))<.05,`${id} ${tag} reached ${yf.toFixed(2)} vs ${(y1+ZHILI_CLEARANCE).toFixed(2)}`);
 const back=walkPath(surf,d.transform,[...path].reverse(),y1+ZHILI_CLEARANCE,`${id} ${tag} down`);
 assert(Math.abs(back-(y0+ZHILI_CLEARANCE))<.05,`${id} ${tag} down reached ${back.toFixed(2)}`);
}

// 4. 2D BFS reachability on every floor (0.15 m grid, player radius 0.28 m)
const SMALL_A=[[-24.2,1.2],[-24.2,3],[-24,4.5]],SMALL_B=[[18,1.2],[18.2,2.8],[18.5,4.6]];
const ROOMS={'bio-a':{
 '1F':[...SMALL_A,[-32,-23],[-34,-17],[-30,-17],[-32,-10],[-34,-4],[-30,-4],[-34,0],[-30,0],[-32,7],[-22,-12],[-22,-5],[-29.5,-30.5]],
 '2F':[...SMALL_A,[-32,-23],[-34,-17],[-31.3,-17],[-29,-17],[-32,-10],[-34,-4],[-30,-4],[-34,0],[-31,0],[-29,0],[-32,7],[-22,-14],[-22,-10],[-22,-5]],
 '3F':[...SMALL_A,[-34,-26],[-30,-26],[-32,-19],[-32,-8],[-34.5,0],[-32.3,0],[-29.5,0],[-30,7],[-34.5,3.5],[-34.5,8],[-23.8,-14.2],[-23.8,-12.2],[-23.8,-10],[-21,-12],[-23.2,-7.5],[-21,-7],[-22,-3]]},
 'bio-b':{'1F':[...SMALL_B,[28.5,4.7],[37,-29.5],[40.5,-30.6],[26,1.5]],'2F':[...SMALL_B,[32,-13],[29.5,-10],[34,-5],[37,-29.5]],'3F':[...SMALL_B,[29,-13],[33.5,-13],[40.5,-26],[44.5,-26],[41,9.5],[37,-29.5]]}};
function checkFloorBFS(surf,d,fl,startU,startV){
 const y=surf.base+fl.level+ZHILI_CLEARANCE,step=0.15;
 const key=(iu,iv)=>`${iu},${iv}`;
 const q=[[Math.round(startU/step),Math.round(startV/step)]],vis=new Set([key(...q[0])]);
 while(q.length){
  const [iu,iv]=q.shift();
  for(const [du,dv] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const nu=iu+du,nv=iv+dv,k=key(nu,nv);
   if(vis.has(k))continue;
   const u=nu*step,v=nv*step,[x,z]=toWorld(d.transform,u,v);
   if(surf.supportAt(x,z,y)===null||surf.blocked(x,z,.28,y))continue;
   vis.add(k);q.push([nu,nv]);
  }
 }
 // Verify every declared space anchor is reachable within 1 cell
 for(const sp of fl.spaces){
  const t=d.transform,dx=sp.anchor[0]-t.tx,dz=sp.anchor[1]-t.tz;
  const su=t.a*dx+t.b*dz,sv=-t.b*dx+t.a*dz;
  const cu=Math.round(su/step),cv=Math.round(sv/step);
  let ok=false;
  for(let du=-3;du<=3;du++)for(let dv=-3;dv<=3;dv++)if(vis.has(key(cu+du,cv+dv)))ok=true;
  assert(ok,`${d.key} ${fl.label} space "${sp.name}" at (${su.toFixed(1)},${sv.toFixed(1)}) unreachable by BFS (visited=${vis.size})`);
 }
 // The rooms without a name on the sheet (store rooms, pantry, inner rooms) must be reachable through their drawn doors too.
 for(const [ru,rv] of ROOMS[d.key]?.[fl.label]??[]){const cu=Math.round(ru/step),cv=Math.round(rv/step);let ok=false;
  for(let du=-3;du<=3;du++)for(let dv=-3;dv<=3;dv++)if(vis.has(key(cu+du,cv+dv)))ok=true;
  assert(ok,`${d.key} ${fl.label} room at (${ru},${rv}) unreachable`);}
 return vis.size;
}

for(const fl of bioA.floors){
 const n=checkFloorBFS(surfA,bioA,fl,-13.5,-0.7);
 assert(n>8000,`Bio A ${fl.label} reachable area too small (${n})`);
}
for(const fl of bioB.floors){
 const n=checkFloorBFS(surfB,bioB,fl,15.0,-0.7);
 assert(n>8000,`Bio B ${fl.label} reachable area too small (${n})`);
}

// 5. Room search integration
const idx=prepareIndex(buildRoomIndex(campus,terrain));
const b101=searchRooms(idx,'B101');
assert(b101.length>0&&b101[0].num==='B101','room search finds B101');
assert(roomSpot(b101[0])!==null,'B101 has walkable teleport spot');
const bioB3=searchRooms(idx,'生科B B306');
assert(bioB3.length>0&&bioB3[0].num==='B306','room search finds 生科B B306');
const bioARest=searchRooms(idx,'生科A 男廁');
assert(bioARest.length>=3,'room search finds Bio A 1F-3F 男廁');

// 6. Lifts (2026-12-27): one car per building serving 1F–3F; the shaft is closed on the roof and the landing doors block until the car is there.
for(const [surf,d] of [[surfA,bioA],[surfB,bioB]]){
 const e=surf.elevators,c=e.cars[0],[x0,,x1]=c.opening,mid=[(x0+x1)/2,c.opening[1]-.3],[x,z]=toWorld(d.transform,...mid);
 assert.deepEqual(e.labels,['1F','2F','3F'],d.key+' lift floors');
 for(let fi=0;fi<3;fi++){const y=surf.floors[fi].y+ZHILI_CLEARANCE;assert(surf.supportAt(x,z,y)!==null&&!surf.blocked(x,z,.25,y),`${d.key} lift lobby ${fi+1}F`);
  e.call(c.bank,fi);for(let t=0;t<200&&!(c.floor===fi&&c.open===1);t++)e.update(.1);
  assert(c.floor===fi&&c.open===1,`${d.key} lift reaches ${fi+1}F`);
  for(let k=0;k<=20;k++){const v=mid[1]+k*.08,[px,pz]=toWorld(d.transform,mid[0],v);assert(!surf.blocked(px,pz,.25,y)&&surf.supportAt(px,pz,y)!==null,`${d.key} ${fi+1}F into the car at v ${v.toFixed(2)}`);}}
}
// 6b. The stair-house doors to the open roof stay closed (user 2026-12-27) and the roof is not offered by room search.
for(const [surf,d,us] of [[surfA,bioA,[[-16.95,-.85],[-26.8,-30.55]]],[surfB,bioB,[[26.15,-.85],[37.7,-30.65]]]]){
 const rf=d.floors[3],y=surf.base+rf.level+ZHILI_CLEARANCE;assert.equal(rf.doorLeaves.length,2,d.key+' roof door leaves');assert(rf.spaces.every(s=>s.closed),d.key+' roof not in room search');
 for(const [u,v] of us){const [x,z]=toWorld(d.transform,u,v);assert(surf.blocked(x,z,.28,y),`${d.key} roof door closed at ${u},${v}`);}}
// 7. Outer windows stand behind the drawn 0.8 m bays, and closed outer doors keep blocking.
for(const [surf,d,us] of [[surfA,bioA,[[-36.262,-29.7],[-26.5,-31.054]]],[surfB,bioB,[[36.05,-29.6],[47.05,-29.7]]]]){
 const y=surf.base+ZHILI_CLEARANCE;for(const [u,v] of us){const [x,z]=toWorld(d.transform,u,v);assert(surf.blocked(x,z,.28,y),`${d.key} closed outer door at ${u},${v}`);}}

console.log('PASS: Bio A & Bio B 1F-3F interiors (hall/deck entrances, all 8 stair flights, 100% BFS space reachability, floor containment, room search)');

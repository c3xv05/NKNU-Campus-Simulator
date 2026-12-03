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
 assert.equal(d.floors.length,3,name+' has 1F–3F');
 assert.deepEqual(d.floors.map(f=>f.level),[0,4.5,8.5],name+' levels');
 assert.deepEqual(d.floors.map(f=>f.height),[4.5,4.0,4.0],name+' per-floor heights');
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

// 3. Climb every stair flight 1F -> 2F -> 3F in both Bio A and Bio B!
function walkPath(surf,t,pts,y0,label){
 let y=y0;
 for(let p=0;p<pts.length-1;p++){
  y=walkSegment(surf,t,pts[p][0],pts[p][1],pts[p+1][0],pts[p+1][1],y,`${label} seg${p}`,false);
 }
 return y;
}
// Bio A 中梯 (1F->2F and 2F->3F): enter west flight (u=-18.55), go south to landing (v=4.75), turn east (u=-16.90), go north onto next floor (v=0.1)
for(const [flIdx,y0,y1] of [[0,baseA,baseA+4.5],[1,baseA+4.5,baseA+8.5]]){
 const yf=walkPath(surfA,bioA.transform,[[-18.55,0.2],[-18.55,4.75],[-16.90,4.75],[-16.90,0.1]],y0+ZHILI_CLEARANCE,`Bio A 中梯 ${flIdx+1}F->${flIdx+2}F`);
 assert(Math.abs(yf-(y1+ZHILI_CLEARANCE))<.05,`Bio A 中梯 reached ${yf.toFixed(2)} vs ${(y1+ZHILI_CLEARANCE).toFixed(2)}`);
}
// Bio A 東梯 (1F->2F and 2F->3F): enter south flight (v=-28.80), go west to landing (u=-32.35), turn north (v=-30.55), go east onto next floor (u=-27.8)
for(const [flIdx,y0,y1] of [[0,baseA,baseA+4.5],[1,baseA+4.5,baseA+8.5]]){
 const yf=walkPath(surfA,bioA.transform,[[-27.8,-28.80],[-32.35,-28.80],[-32.35,-30.55],[-27.8,-30.55]],y0+ZHILI_CLEARANCE,`Bio A 東梯 ${flIdx+1}F->${flIdx+2}F`);
 assert(Math.abs(yf-(y1+ZHILI_CLEARANCE))<.05,`Bio A 東梯 reached ${yf.toFixed(2)} vs ${(y1+ZHILI_CLEARANCE).toFixed(2)}`);
}
// Bio B 中梯 3-flight wrap around elevator (1F->2F and 2F->3F): west (u=21.20) south -> south (v=4.85) east -> east (u=25.95) north
for(const [flIdx,y0,y1] of [[0,baseB,baseB+4.5],[1,baseB+4.5,baseB+8.5]]){
 const yf=walkPath(surfB,bioB.transform,[[21.20,1.60],[21.20,4.85],[25.95,4.85],[25.95,1.50]],y0+ZHILI_CLEARANCE,`Bio B 中梯 ${flIdx+1}F->${flIdx+2}F`);
 assert(Math.abs(yf-(y1+ZHILI_CLEARANCE))<.05,`Bio B 中梯 reached ${yf.toFixed(2)} vs ${(y1+ZHILI_CLEARANCE).toFixed(2)}`);
}
// Bio B 東梯 (1F->2F and 2F->3F): enter south flight (v=-28.85), go east to landing (u=42.30), turn north (v=-30.80), go west onto next floor (u=37.1)
for(const [flIdx,y0,y1] of [[0,baseB,baseB+4.5],[1,baseB+4.5,baseB+8.5]]){
 const yf=walkPath(surfB,bioB.transform,[[37.1,-28.85],[42.30,-28.85],[42.30,-30.80],[37.1,-30.80]],y0+ZHILI_CLEARANCE,`Bio B 東梯 ${flIdx+1}F->${flIdx+2}F`);
 assert(Math.abs(yf-(y1+ZHILI_CLEARANCE))<.05,`Bio B 東梯 reached ${yf.toFixed(2)} vs ${(y1+ZHILI_CLEARANCE).toFixed(2)}`);
}

// 4. 2D BFS reachability on every floor (0.35 m grid, player radius 0.28 m)
function checkFloorBFS(surf,d,fl,startU,startV){
 const y=surf.base+fl.level+ZHILI_CLEARANCE,step=0.35;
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
  for(let du=-2;du<=2;du++)for(let dv=-2;dv<=2;dv++)if(vis.has(key(cu+du,cv+dv)))ok=true;
  assert(ok,`${d.key} ${fl.label} space "${sp.name}" at (${su.toFixed(1)},${sv.toFixed(1)}) unreachable by BFS (visited=${vis.size})`);
 }
 return vis.size;
}

for(const fl of bioA.floors){
 const n=checkFloorBFS(surfA,bioA,fl,-13.5,-0.7);
 assert(n>1500,`Bio A ${fl.label} reachable area too small (${n})`);
}
for(const fl of bioB.floors){
 const n=checkFloorBFS(surfB,bioB,fl,15.0,-0.7);
 assert(n>1500,`Bio B ${fl.label} reachable area too small (${n})`);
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

console.log('PASS: Bio A & Bio B 1F-3F interiors (hall/deck entrances, all 8 stair flights, 100% BFS space reachability, floor containment, room search)');

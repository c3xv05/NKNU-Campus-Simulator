import assert from 'node:assert/strict';import fs from 'node:fs';
import {createTerrain} from '../terrain.js';
import {createPlanSurface,HUANYU_OSM,ZHILI_OSM,ZHILI_CLEARANCE} from '../buildings/zhili/interior.js';
import {ringDistance} from '../planar.js';

// Huanyu (化學系館／寰宇大樓) 1F–3F vector-PDF interior + finish; 2F aligned to Central Plaza upper & S06 huanyuAccess; 4F–6F solid with plan windows.
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url))),d=read('buildings/huanyu/interior.json'),b=read('buildings/huanyu/building.json'),c=read('data/campus.json'),elev=read('data/elevation.json');
assert.equal(b.appearance.interiorKind,'plan');assert.equal(b.appearance.interiorFile,'./buildings/huanyu/interior.json');assert.equal(d.building,444867694);
assert.deepEqual(d.floors.map(f=>f.label),['1F','2F','3F']);
assert(Math.abs(d.solidAbove.from-14.4)<1e-9&&Math.abs(d.solidAbove.to-25.2)<1e-9,'4F–6F solidAbove');
assert.equal(d.facadeFloorOffset,1,'facadeFloorOffset=1 for B1 base');
assert.equal(d.signText,'寰宇大樓');
assert(d.finish&&d.finish.ceilingHeight>3,'Huanyu interior finish present');

const terrain=createTerrain(elev,[...c.places,...c.buildings,...c.water,...c.courts],{levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection});
c.planInteriors={[HUANYU_OSM]:d,[ZHILI_OSM]:read('buildings/zhili/interior.json')};
for(const fl of d.floors)for(const e of fl.exits)e.open=Boolean(e.forceOpen);
const surf=createPlanSurface(c,terrain,HUANYU_OSM),t=d.transform,base=surf.base;
const toD=(x,z)=>[t.a*(x-t.tx)+t.b*(z-t.tz),-t.b*(x-t.tx)+t.a*(z-t.tz)],toW=(x,y)=>[t.a*x-t.b*y+t.tx,t.b*x+t.a*y+t.tz];

// Verify exact elevation alignment: 1F = lower plaza, 2F = upper plaza!
const zhiliBase=terrain.platformHeight(c.places.find(p=>p.osm===ZHILI_OSM));
const lowerY=zhiliBase,upperY=zhiliBase+(c.courtyard.floorHeight||3.6);
assert(Math.abs((base+d.floors[0].level)-lowerY)<1e-3,'Huanyu 1F matches Central Plaza lower');
assert(Math.abs((base+d.floors[1].level)-upperY)<1e-3,'Huanyu 2F matches Central Plaza upper');

for(const [i,f] of d.floors.entries()){
 assert(Math.abs(f.level-(i+1)*3.6)<1e-9,f.label+' level');
 assert(f.ceilingTriangles?.length>10,f.label+' ceilingTriangles');
 assert(f.furniture?.length>=50,f.label+' furnished rooms ('+(f.furniture?.length||0)+')');
 for(const it of f.furniture){assert(it.y[0]>=0&&it.y[1]>it.y[0]&&it.y[1]<=3.15,`${f.label} furniture out of floor bounds: ${it.room} y=${it.y}`);}
 for(const dr of f.doors){assert(dr.frame&&dr.out,f.label+' door frame/out for '+dr.name);}
 if(i===2){assert.equal(f.stairs.length,0);continue;}
 assert.deepEqual(f.stairs.map(s=>s.id).sort(),['中梯','北梯','東南梯','西南梯'].sort());
 for(const s of f.stairs){assert.equal(s.treads.length,23);assert(Math.abs(Math.max(...s.treads.map(t=>t.height))-3.6)<1e-3);}
 if(i===1){const below=d.floors[0].stairs;for(const s of f.stairs)assert.deepEqual(s.rect,below.find(q=>q.id===s.id).rect,'stacked stair cores');}
}

// Verify 2F seamless connection from S06 huanyuAccess T-plaza -> 2F lobby -> 接未來廣場 -> Central Plaza upper!
const y2=base+d.floors[1].level+ZHILI_CLEARANCE;
const [haX,haZ]=toW(-20.2,-19.5); // on 2F west 露台 (meeting huanyuAccess stem at facade line)
assert(surf.supportAt(haX,haZ,y2)!==null&&!surf.blocked(haX,haZ,0.32,y2),'2F west 露台 walkable');
const [plX,plZ]=toW(6.0,6.0); // on 2F 接未來廣場 (over 101)
assert(surf.supportAt(plX,plZ,y2)!==null&&!surf.blocked(plX,plZ,0.32,y2),'2F 接未來廣場 walkable');
const inUpper=c.courtyard.floorRegions.upper.some(([outer,...holes])=>ringDistance(plX,plZ,outer)===0&&!holes.some(h=>ringDistance(plX,plZ,h)===0));
// Check that walking straight south-east from 2F 接未來廣場 enters Central Plaza upper
const [upX,upZ]=toW(10.0,15.5);
const overlapsUpper=c.courtyard.floorRegions.upper.some(([outer,...holes])=>ringDistance(upX,upZ,outer)===0&&!holes.some(h=>ringDistance(upX,upZ,h)===0));
assert(surf.supportAt(upX,upZ,y2)!==null&&overlapsUpper,'2F 接未來廣場 overlaps Central Plaza upper seamlessly');

// Full BFS reachability of every indoor space on 1F, 2F, 3F!
const R=0.32,STEP=0.25;
const unreachable=[];
for(const fl of d.floors){
 const y=base+fl.level+ZHILI_CLEARANCE,corr=fl.spaces.find(s=>s.type==='corridor'&&s.anchor),cd=toD(...corr.anchor);
 let seed=null;
 outer:for(let rad=0;rad<=3;rad+=0.25)for(let dx=-rad;dx<=rad;dx+=0.25)for(let dy=-rad;dy<=rad;dy+=0.25){
  const [wx,wz]=toW(cd[0]+dx,cd[1]+dy);if(!surf.blocked(wx,wz,R,y)&&surf.supportAt(wx,wz,y)!==null){seed=[Math.round((cd[0]+dx)/STEP),Math.round((cd[1]+dy)/STEP)];break outer;}}
 assert(seed,fl.label+' corridor seed');
 const vis=new Set([seed[0]+','+seed[1]]),q=[seed];
 while(q.length){const[gx,gy]=q.shift();for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=gx+dx,ny=gy+dy,key=nx+','+ny;if(vis.has(key))continue;
  const[wx,wz]=toW(nx*STEP,ny*STEP);if(surf.supportAt(wx,wz,y)!==null&&!surf.blocked(wx,wz,R,y)){vis.add(key);q.push([nx,ny]);}}}
 for(const sp of fl.spaces){if(!sp.anchor)continue;const ad=toD(...sp.anchor);let ok=false;
  for(let dx=-6;dx<=6&&!ok;dx++)for(let dy=-6;dy<=6&&!ok;dy++)if(vis.has((Math.round(ad[0]/STEP)+dx)+','+(Math.round(ad[1]/STEP)+dy)))ok=true;
  if(!ok)unreachable.push(`${fl.label}: ${sp.name} (${sp.type}) at [${ad[0].toFixed(1)},${ad[1].toFixed(1)}]`);}
}
assert.equal(unreachable.length,0,'Unreachable spaces:\n  '+unreachable.join('\n  '));

// Walk all 8 stair flights (1F->2F and 2F->3F across all 4 stair cores)
for(let fi=0;fi<2;fi++)for(const st of d.floors[fi].stairs){
 let y=base+d.floors[fi].level+ZHILI_CLEARANCE;
 for(const tr of st.treads){const[wx,wz]=toW((tr.rect[0]+tr.rect[2])/2,(tr.rect[1]+tr.rect[3])/2),sup=surf.supportAt(wx,wz,y);
  assert(sup!==null&&!surf.blocked(wx,wz,R,sup),`${d.floors[fi].label} ${st.id} blocked at h=${tr.height}`);y=sup;}
}
console.log('PASS: Huanyu 1F–3F vector-PDF interior, 2F aligned to Central Plaza upper & huanyuAccess, 100% space reachability, 8 stair flights, 4F–6F solid');

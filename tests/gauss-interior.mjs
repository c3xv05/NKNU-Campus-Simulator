import assert from 'node:assert/strict';import fs from 'node:fs';
import {createTerrain} from '../terrain.js';
import {createPlanSurface,GAUSS_OSM,ZHILI_OSM,ZHILI_CLEARANCE} from '../buildings/zhili/interior.js';
// Gauss (物理館) 1F–3F vector-PDF interior + finish; 4F–7F solid with plan windows.
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url))),d=read('buildings/gauss/interior.json'),b=read('buildings/gauss/building.json'),c=read('data/campus.json'),elev=read('data/elevation.json');
assert.equal(b.appearance.interiorKind,'plan');assert.equal(b.appearance.interiorFile,'./buildings/gauss/interior.json');assert.equal(d.building,444867692);
assert.deepEqual(d.floors.map(f=>f.label),['1F','2F','3F']);assert(Math.abs(d.solidAbove.from-10.8)<1e-9&&Math.abs(d.solidAbove.to-25.2)<1e-9);assert.equal(d.signText,'高斯大樓');
assert(d.finish&&d.finish.ceilingHeight>3,'Gauss interior finish present');
for(const [i,f] of d.floors.entries()){assert(Math.abs(f.level-i*3.6)<1e-9);assert(f.ceilingTriangles?.length>10,f.label+' ceilingTriangles');
 for(const dr of f.doors){assert(dr.frame&&dr.out,f.label+' door frame/out for '+dr.name);}
 if(i===2){assert.equal(f.stairs.length,0);continue;}
 assert.deepEqual(f.stairs.map(s=>s.id).sort(),['丁梯','丙梯','乙梯','甲梯'].sort());
 for(const s of f.stairs){assert.equal(s.treads.length,23);assert(Math.abs(Math.max(...s.treads.map(t=>t.height))-3.6)<1e-3);}
 if(i===1){const below=d.floors[0].stairs;for(const s of f.stairs)assert.deepEqual(s.rect,below.find(q=>q.id===s.id).rect,'stacked stair cores');}}
assert.equal(d.floors[0].exits.filter(e=>e.manual).length,3,'east main, west entrance, west court');
assert.equal(d.floors[1].exits.filter(e=>e.manual).length,2,'two 2F doors onto the 接未來廣場 deck');
const rooms=d.floors.flatMap(f=>f.doors.filter(x=>/^\d{3}/.test(x.name)).map(x=>x.name));
for(const n of ['101','102','105','106','107','108','109','110','201','202','203','204','205','206','207','301','302','303','304','305','306'])assert(rooms.some(r=>r.startsWith(n)),'door for '+n);
assert(c.courtyard.floorRegions.gaussCourt.length&&c.courtyard.floorRegions.gaussGarden.length);assert.equal(c.courtyard.gaussPodium.length,0);assert.equal(c.levelLink.insideGauss,true);
// Full BFS reachability of every indoor space (including 2F 門廳/未標示房間, 3F 甲梯, all toilets) and all 8 stair flights.
const terrain=createTerrain(elev,[...c.places,...c.buildings,...c.water,...c.courts],{levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection});
c.planInteriors={[GAUSS_OSM]:d,[ZHILI_OSM]:read('buildings/zhili/interior.json')};
for(const fl of d.floors)for(const e of fl.exits)e.open=true;
const surf=createPlanSurface(c,terrain,GAUSS_OSM),t=d.transform,base=surf.base;
const toD=(x,z)=>[t.a*(x-t.tx)+t.b*(z-t.tz),-t.b*(x-t.tx)+t.a*(z-t.tz)],toW=(x,y)=>[t.a*x-t.b*y+t.tx,t.b*x+t.a*y+t.tz];
const R=0.32,STEP=0.25;
for(const fl of d.floors){
 const y=base+fl.level+ZHILI_CLEARANCE,corr=fl.spaces.find(s=>s.type==='corridor'&&s.anchor),cd=toD(...corr.anchor);
 let seed=null;
 outer:for(let rad=0;rad<=3;rad+=0.25)for(let dx=-rad;dx<=rad;dx+=0.25)for(let dy=-rad;dy<=rad;dy+=0.25){
  const [wx,wz]=toW(cd[0]+dx,cd[1]+dy);if(!surf.blocked(wx,wz,R,y)&&surf.supportAt(wx,wz,y)!==null){seed=[Math.round((cd[0]+dx)/STEP),Math.round((cd[1]+dy)/STEP)];break outer;}}
 assert(seed,fl.label+' corridor seed');
 const vis=new Set([seed[0]+','+seed[1]]),q=[seed];
 while(q.length){const[gx,gy]=q.shift();for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=gx+dx,ny=gy+dy,key=nx+','+ny;if(vis.has(key))continue;
  const[wx,wz]=toW(nx*STEP,ny*STEP);if(surf.supportAt(wx,wz,y)!==null&&!surf.blocked(wx,wz,R,y)){vis.add(key);q.push([nx,ny]);}}}
 for(const sp of fl.spaces){if(sp.type==='elevator'||!sp.anchor)continue;const ad=toD(...sp.anchor);let ok=false;
  for(let dx=-3;dx<=3&&!ok;dx++)for(let dy=-3;dy<=3&&!ok;dy++)if(vis.has((Math.round(ad[0]/STEP)+dx)+','+(Math.round(ad[1]/STEP)+dy)))ok=true;
  assert(ok,`${fl.label} unreachable space: ${sp.name} (${sp.type})`);}
}
for(let fi=0;fi<2;fi++)for(const st of d.floors[fi].stairs){
 let y=base+d.floors[fi].level+ZHILI_CLEARANCE;
 for(const tr of st.treads){const[wx,wz]=toW((tr.rect[0]+tr.rect[2])/2,(tr.rect[1]+tr.rect[3])/2),sup=surf.supportAt(wx,wz,y);
  assert(sup!==null&&!surf.blocked(wx,wz,R,sup),`${d.floors[fi].label} ${st.id} blocked at h=${tr.height}`);y=sup;}
}
console.log('PASS: Gauss 1F–3F vector-PDF interior, 100% room/toilet/hall/stair reachability, 8 stair flights, finish & plaques, 4F–7F solid');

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
 for(const s of f.stairs){assert.equal(s.treads.length,19);assert(Math.abs(Math.max(...s.treads.map(t=>t.height))-3.42)<1e-3);}
 if(i===1){const below=d.floors[0].stairs;for(const s of f.stairs)assert.deepEqual(s.rect,below.find(q=>q.id===s.id).rect,'stacked stair cores');}
}

// Verify 2F seamless connection from S06 huanyuAccess T-plaza -> 2F lobby -> 接未來廣場 -> Central Plaza upper!
const y2=base+d.floors[1].level+ZHILI_CLEARANCE;
const [haX,haZ]=toW(-20.2,-19.5); // on 2F west 露台 (meeting huanyuAccess stem at facade line)
assert(surf.supportAt(haX,haZ,y2)!==null&&!surf.blocked(haX,haZ,0.32,y2),'2F west 露台 walkable');
const [plX,plZ]=toW(-10.0,0.5); // on Huanyu 2F drawn east 陽台
assert(surf.supportAt(plX,plZ,y2)!==null&&!surf.blocked(plX,plZ,0.32,y2),'2F east 陽台 walkable');
const [upX,upZ]=toW(5.0,14.0); // on untouched Central Plaza upper (化學系廣場)
const inUpper=c.courtyard.floorRegions.upper.some(([outer,...holes])=>ringDistance(upX,upZ,outer)===0&&!holes.some(h=>ringDistance(upX,upZ,h)===0));
assert(inUpper,'Untouched Central Plaza upper (化學系廣場) meets Huanyu 2F seamlessly');

// Full BFS reachability of every indoor space on 1F, 2F, 3F!
const R=0.32,STEP=0.1;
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
  for(let dx=-15;dx<=15&&!ok;dx++)for(let dy=-15;dy<=15&&!ok;dy++)if(vis.has((Math.round(ad[0]/STEP)+dx)+','+(Math.round(ad[1]/STEP)+dy)))ok=true;
  if(!ok)unreachable.push(`${fl.label}: ${sp.name} (${sp.type}) at [${ad[0].toFixed(1)},${ad[1].toFixed(1)}]`);}
}
assert.equal(unreachable.length,0,'Unreachable spaces:\n  '+unreachable.join('\n  '));

// Walk all 8 stair flights (1F->2F and 2F->3F across all 4 stair cores)
for(let fi=0;fi<2;fi++)for(const st of d.floors[fi].stairs){
 let y=base+d.floors[fi].level+ZHILI_CLEARANCE;
 for(const tr of st.treads){const[wx,wz]=toW((tr.rect[0]+tr.rect[2])/2,(tr.rect[1]+tr.rect[3])/2),sup=surf.supportAt(wx,wz,y);
  assert(sup!==null&&!surf.blocked(wx,wz,R,sup),`${d.floors[fi].label} ${st.id} blocked at h=${tr.height}`);y=sup;}
}
// 2026-12-23: every open door can be walked straight through, near its middle, from 0.6 m before to 0.6 m behind the wall.
for(const fl of d.floors){const y=base+fl.level+ZHILI_CLEARANCE,shut=[];
 for(const dr of [...fl.doors,...fl.exits.filter(e=>e.forceOpen)]){const [a,b2]=dr.line.map(p=>toD(...p)),len=Math.hypot(b2[0]-a[0],b2[1]-a[1]),u=[(b2[0]-a[0])/len,(b2[1]-a[1])/len];let ok=false;
  for(let s=.32;s<=len-.32+1e-6&&!ok;s+=.04)ok=[-.6,-.4,-.2,0,.2,.4,.6].every(o=>{const [x,z]=toW(a[0]+u[0]*s-u[1]*o,a[1]+u[1]*s+u[0]*o);return !surf.blocked(x,z,.25,y);});
  if(!ok)shut.push(`${dr.label||'exit'} at [${a.map(v=>v.toFixed(1))}] width ${len.toFixed(2)}`);}
 assert.deepEqual(shut,[],fl.label+' blocked doors');}
// The stairs really arrive: walking from the lower floor reaches the next floor level at each stair.
for(let fi=0;fi<2;fi++)for(const st of d.floors[fi].stairs){const goal=base+d.floors[fi+1].level+ZHILI_CLEARANCE,t0=st.treads[0].rect,s0=toW((t0[0]+t0[2])/2,(t0[1]+t0[3])/2),r=st.rect;
 const start=[Math.round((t0[0]+t0[2])/2/.1),Math.round((t0[1]+t0[3])/2/.1)],y0=surf.supportAt(...s0,base+d.floors[fi].level+ZHILI_CLEARANCE),seen=new Set(),q=[[...start,y0]];let up=false;
 while(q.length&&!up){const[gx,gy,y]=q.shift();if(Math.abs(y-goal)<.02){up=true;break;}
  for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=gx+dx,ny=gy+dy,x=nx*.1,v=ny*.1;if(x<r[0]-1.2||x>r[2]+1.2||v<r[1]-1.2||v>r[3]+1.2)continue;
   const w=toW(x,v),sy=surf.supportAt(...w,y);if(sy===null||Math.abs(sy-y)>.3||surf.blocked(...w,.25,sy))continue;const key=nx+','+ny+','+sy.toFixed(1);if(seen.has(key))continue;seen.add(key);q.push([nx,ny,sy]);}}
 assert(up,`${d.floors[fi].label} ${st.id} does not arrive at ${d.floors[fi+1].label}`);}
// 302/303 is a room of its own: nothing but its doors joins it to the 3F corridor (the wall piece at x -8.3..-7.9 was once missing).
assert(d.floors[2].walls.some(w=>w[0]<=-8.1&&w[2]>=-8.1&&w[1]<=-8&&w[3]>=-8),'3F corridor wall of 303 is closed');
// Wall pieces end at the corners of the outline, else the runtime painted outside walls with room paint.
for(const f of d.floors)for(const [x,y] of f.outline)for(const w of f.walls)for(const [o,v,u] of [[0,x,y],[1,y,x]])
 assert(!(w[o]+.101<v&&v<w[o+2]-.101&&w[1-o]-.29<u&&u<w[3-o]+.29),`${f.label} wall ${w} runs past the corner ${x},${y}`);
// Windows are the drawn ones (walls.json is read from the sheets).
const sheets=read('buildings/huanyu/walls.json'),near=(p,w)=>{const dx=w.b[0]-w.a[0],dy=w.b[1]-w.a[1],k=Math.max(0,Math.min(1,((p[0]-w.a[0])*dx+(p[1]-w.a[1])*dy)/(dx*dx+dy*dy||1)));return Math.hypot(p[0]-w.a[0]-k*dx,p[1]-w.a[1]-k*dy)<.4;},middle=w=>[(w.a[0]+w.b[0])/2,(w.a[1]+w.b[1])/2];
const brick={'1F':[[-58.87,-3.415],[-58.87,.085],[-38.61,17.4],[-38.61,21]]};   // 玻璃磚 on the sheet, drawn as windows
for(const f of d.floors){const extra=f.windows.filter(w=>!sheets[f.label].windows.some(q=>near(middle(w),q))&&!brick[f.label]?.some(b=>Math.hypot(b[0]-middle(w)[0],b[1]-middle(w)[1])<.05)),lost=sheets[f.label].windows.filter(q=>!f.windows.some(w=>near(middle(q),w)));
 assert.deepEqual(extra.map(middle),[],f.label+' windows the sheet does not draw');assert.deepEqual(lost.map(middle),[],f.label+' drawn windows missing');}
console.log('PASS: Huanyu 1F–3F vector-PDF interior, 2F aligned to Central Plaza upper & huanyuAccess, 100% space reachability, 8 stair flights, 4F–6F solid');

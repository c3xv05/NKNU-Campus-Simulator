import assert from 'node:assert/strict';import fs from 'node:fs';
import {createTerrain} from '../terrain.js';
import {createPlanSurface,SWALLOW_OSM,ZHILI_CLEARANCE} from '../buildings/zhili/interior.js';

// Swallow Restaurant (歸燕食巢) B1–4F vector-PDF walkable interior, toilets with 3D fixtures,
// 1F front colonnade & main entrance porch, cafeteria/library/classroom furniture, and 11 stacked stair flights.
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url)));
const d=read('buildings/swallow-restaurant/interior.json');
const b=read('buildings/swallow-restaurant/building.json');
const c=read('data/campus.json'),elev=read('data/elevation.json');

assert.equal(b.appearance.interiorKind,'plan');
assert.equal(b.appearance.interiorFile,'./buildings/swallow-restaurant/interior.json');
assert.equal(b.appearance.style,'canteen');
assert.equal(d.building,SWALLOW_OSM);
assert.equal(d.signText,'歸燕食巢');
assert.equal(d.palette?.outer,'#b2b1a7');
assert.deepEqual(d.floors.map(f=>f.label),['B1','1F','2F','3F','4F']);
assert.equal(d.floorHeight,4);
assert(d.finish&&d.finish.ceilingHeight>3.2,'Swallow interior finish present');

const terrain=createTerrain(elev,[...c.places,...c.buildings,...c.water,...c.courts],{levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection});
c.planInteriors={[SWALLOW_OSM]:d};
for(const fl of d.floors)for(const e of fl.exits)e.open=Boolean(e.forceOpen);
const surf=createPlanSurface(c,terrain,SWALLOW_OSM),t=d.transform,base=surf.base;
const toD=(x,z)=>[t.a*(x-t.tx)+t.b*(z-t.tz),-t.b*(x-t.tx)+t.a*(z-t.tz)];
const toW=(x,y)=>[t.a*x-t.b*y+t.tx,t.b*x+t.a*y+t.tz];

// Verify per-floor elevation, ceiling, furniture floor containment, doors, and stacked stairs
const expectedStairs={B1:['乙梯','甲梯'], '1F':['丙梯','乙梯','甲梯'], '2F':['丙梯','乙梯','甲梯'], '3F':['丙梯','乙梯','甲梯'], '4F':[]};
for(const [i,f] of d.floors.entries()){
 assert(Math.abs(f.level-(i-1)*4)<1e-9,f.label+' level');
 assert(f.ceilingTriangles?.length>=2,f.label+' ceilingTriangles');
 assert(f.furniture?.length>=40,f.label+' furnished ('+(f.furniture?.length||0)+')');
 for(const it of f.furniture){
  assert(it.y[0]>=0&&it.y[1]>it.y[0]&&it.y[1]<=3.35,`${f.label} furniture out of floor bounds: ${it.room} y=${it.y}`);
 }
 for(const dr of f.doors){
  assert(dr.frame&&dr.out,f.label+' door frame/out for '+dr.name);
 }
 assert.deepEqual(f.stairs.map(s=>s.id).sort(),expectedStairs[f.label],f.label+' stairs');
 for(const s of f.stairs){
  assert.equal(s.treads.length,27,`${f.label} ${s.id} treads (13+1+13)`);
  assert(Math.abs(Math.max(...s.treads.map(tr=>tr.height))-4.0)<1e-3,`${f.label} ${s.id} top height`);
 }
 if(i>0&&i<4){
  const below=d.floors[i-1].stairs;
  for(const s of f.stairs){
   const bSt=below.find(q=>q.id===s.id);
   if(bSt)assert.deepEqual(s.rect,bSt.rect,`${f.label} ${s.id} stacked rect`);
  }
 }
}

// Verify 1F seamless walk from outside front porch -> colonnade -> main entrance doors -> hall -> 梯廳 -> back exit apron
const R=0.32,y1=base+ZHILI_CLEARANCE;
for(const [dx,dy,desc] of [
 [0,-16.5,'1F front entrance porch'],
 [0,-12.5,'1F front colonnade'],
 [0,-10.3,'1F main front doorway'],
 [0,-5.0,'1F dining hall center'],
 [1.3,5.5,'1F elevator lobby'],
 [1.2,2.75,'1F elevator lobby north double doorway'],
 [0.42,10.3,'1F back exit left double doorway'],
 [2.25,10.3,'1F back exit right double doorway'],
 [1.3,12.0,'1F back terrace apron'],
 [-28.65,-.4,'1F west side exit threshold'],
 [28.65,-.5,'1F east side exit threshold'],
]){
 const [wx,wz]=toW(dx,dy);
 assert(surf.supportAt(wx,wz,y1)!==null&&!surf.blocked(wx,wz,R,y1),`${desc} must be walkable & unblocked`);
}
for(const [dx,dy,desc] of [[-29.2,-.4,'outside west side exit'],[29.2,-.5,'outside east side exit']]){
 const [wx,wz]=toW(dx,dy);
 assert(!surf.blocked(wx,wz,R,y1),`${desc} must be unblocked`);
}

// Full BFS reachability of every indoor space on all 5 floors (B1–4F) with full furniture/stall collision!
const STEP=0.25,unreachable=[];
for(const fl of d.floors){
 const y=base+fl.level+ZHILI_CLEARANCE;
 const corr=fl.spaces.find(s=>s.type==='corridor'&&s.anchor),cd=toD(...corr.anchor);
 let seed=null;
 outer:for(let rad=0;rad<=3;rad+=0.25)for(let dx=-rad;dx<=rad;dx+=0.25)for(let dy=-rad;dy<=rad;dy+=0.25){
  const [wx,wz]=toW(cd[0]+dx,cd[1]+dy);
  if(!surf.blocked(wx,wz,R,y)&&surf.supportAt(wx,wz,y)!==null){seed=[Math.round((cd[0]+dx)/STEP),Math.round((cd[1]+dy)/STEP)];break outer;}
 }
 assert(seed,fl.label+' corridor seed');
 const vis=new Set([seed[0]+','+seed[1]]),q=[seed];
 while(q.length){
  const [gx,gy]=q.shift();
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const nx=gx+dx,ny=gy+dy,key=nx+','+ny;
   if(vis.has(key))continue;
   const [wx,wz]=toW(nx*STEP,ny*STEP);
   if(surf.supportAt(wx,wz,y)!==null&&!surf.blocked(wx,wz,R,y)){vis.add(key);q.push([nx,ny]);}
  }
 }
 for(const sp of fl.spaces){
  if(!sp.anchor)continue;
  if(sp.type==='stair'&&(fl.label==='B1'||!/乙梯/.test(sp.name)))continue;   // closed stair doors (checked below): B1 all, 甲梯/丙梯 every floor
  const shut=(fl.label==='1F'&&sp.name==='108')||(fl.label==='2F'&&sp.name==='207')||(fl.label==='3F'&&sp.name==='307 儲藏室')||(fl.label==='4F'&&sp.name==='407 儲藏室');   // 1F–4F storage doors kept shut (user 2026-12-10)
  const ad=toD(...sp.anchor);
  let ok=false;
  for(let dx=-6;dx<=6&&!ok;dx++)for(let dy=-6;dy<=6&&!ok;dy++)if(vis.has((Math.round(ad[0]/STEP)+dx)+','+(Math.round(ad[1]/STEP)+dy)))ok=true;
  if(shut){assert(!ok,`${fl.label} ${sp.name} must be closed off (door shut)`);continue;}
  if(!ok)unreachable.push(`${fl.label}: ${sp.name} (${sp.type}) at [${ad[0].toFixed(1)},${ad[1].toFixed(1)}]`);
 }
}
assert.equal(unreachable.length,0,'Unreachable spaces:\n  '+unreachable.join('\n  '));

// 2026-11-30 audit regressions:
// - toilet doors sit on the hall-side wall line (dy≈3), never lengthwise through a narrow toilet room;
// - one door per doorway (no parallel duplicates); every lintel spans between walls;
// - 2F balconies are reached through the front-bay side doors drawn in floor-2F.pdf.
for(const fl of d.floors){
 for(const dr of fl.doors.filter(q=>q.kind==='toilet')){
  const [p,q]=dr.line.map(w=>toD(...w));
  assert(Math.abs(p[1]-q[1])<.05&&Math.abs(p[1]-3)<.4,`${fl.label} ${dr.label} door must lie on the hall wall line, got ${p} ${q}`);
 }
 for(const [i,a] of fl.doors.entries())for(const b of fl.doors.slice(i+1)){
  if(a.label!==b.label)continue;
  const ma=a.line.map(w=>toD(...w)),mb=b.line.map(w=>toD(...w)),ca=[(ma[0][0]+ma[1][0])/2,(ma[0][1]+ma[1][1])/2],cb=[(mb[0][0]+mb[1][0])/2,(mb[0][1]+mb[1][1])/2];
  assert(Math.hypot(ca[0]-cb[0],ca[1]-cb[1])>.6,`${fl.label} ${a.label} duplicate door`);
 }
 const touch=(r,e)=>fl.walls.some(w=>w[0]<=e[2]&&w[2]>=e[0]&&w[1]<=e[3]&&w[3]>=e[1]);
 for(const l of fl.lintels){
  const horiz=l[2]-l[0]>=l[3]-l[1];
  const ends=horiz?[[l[0]-.12,l[1],l[0],l[3]],[l[2],l[1],l[2]+.12,l[3]]]:[[l[0],l[1]-.12,l[2],l[1]],[l[0],l[3],l[2],l[3]+.12]];
  assert(ends.every(e=>touch(l,e)),`${fl.label} lintel ${l} must span between walls`);
 }
}
assert(d.floors[4].doors.some(q=>q.label==='403 女廁'),'4F women toilet door');
{
 const fl=d.floors[2],y=base+fl.level+ZHILI_CLEARANCE;
 const ok=(gx,gy)=>{const[wx,wz]=toW(gx*STEP,gy*STEP);return surf.supportAt(wx,wz,y)!==null&&!surf.blocked(wx,wz,R,y);};
 const seed=[0,Math.round(-5/STEP)],vis=new Set([seed.join()]),q=[seed];
 while(q.length){const[gx,gy]=q.shift();for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const n=[gx+dx,gy+dy],k=n.join();if(!vis.has(k)&&ok(...n)){vis.add(k);q.push(n);}}}
 for(const x of[-18,18])assert(vis.has([Math.round(x/STEP),Math.round(-12.5/STEP)].join()),`2F balcony at dx=${x} reachable from the dining hall`);
}

// Closed stair doors (常關式逃生門): B1 all stairwells (user 2026-12-02); 甲梯 and 丙梯 on every floor (user 2026-12-03,
// only the central 乙梯 is in daily use). The flights still land in the halls, but the doors keep walkers inside them.
for(const fl of d.floors){
 const y=base+fl.level+ZHILI_CLEARANCE,closed=fl.label==='B1'?['甲梯','乙梯']:['甲梯','丙梯'];
 const halls=fl.label==='4F'?d.floors[3].stairs:fl.stairs;   // 4F has no outgoing flight: use the hall rect below
 assert.equal(fl.fireDoors.length,halls.filter(s=>closed.includes(s.id)).length,fl.label+' fire doors');
 if(fl.label!=='B1')assert(halls.some(s=>s.id==='乙梯'),fl.label+' 乙梯 stays open');
 for(const st of halls.filter(s=>closed.includes(s.id))){
  const [wx,wz]=toW((st.rect[0]+st.rect[2])/2,st.rect[1]+.6);
  assert(surf.supportAt(wx,wz,y)!==null,`B1 ${st.id} landing walkable`);
  const ok=(gx,gy)=>{const[ax,az]=toW(gx*STEP,gy*STEP);return surf.supportAt(ax,az,y)!==null&&!surf.blocked(ax,az,R,y);};
  const seed=[Math.round(((st.rect[0]+st.rect[2])/2)/STEP),Math.round((st.rect[1]+.6)/STEP)],vis=new Set([seed.join()]),q=[seed];
  while(q.length&&vis.size<4000){const[gx,gy]=q.shift();for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const n=[gx+dx,gy+dy],k=n.join();if(!vis.has(k)&&ok(...n)){vis.add(k);q.push(n);}}}
  for(const k of vis){const[gx,gy]=k.split(',').map(Number);const x=gx*STEP,yy=gy*STEP;assert(x>=st.rect[0]-.5&&x<=st.rect[2]+.5&&yy>=st.rect[1]-.5&&yy<=st.rect[3]+.5,`B1 ${st.id}: closed door must keep walkers in the stair hall (reached ${x},${yy})`);}
 }
}
// Sunken loading yard (卸貨區): ramp from the road kerb down to the closed rolling shutter; yard sealed; parapets.
// User 2026-12-11: the ramp runs on to the kerb of road 381735518 and ends at the road / sidewalk height (~1.6 m below
// the restaurant platform), no longer standing above the road.
{
 const edge=d.site.walk.flat().filter(q=>q[2]>-2).reduce((m,q)=>Math.max(m,q[2]),-9);
 assert(edge<-1.2&&edge>-1.7,'ramp top meets the road below the platform, got '+edge);
 let y=null;
 for(let dy=-30.2;dy<=-15.75;dy+=.1){const [wx,wz]=toW(31.5,dy),h=surf.supportAt(wx,wz,y??base-1.55);if(y===null&&h===null)continue;assert(h!==null&&!surf.blocked(wx,wz,R,h),`ramp walkable at ${dy.toFixed(1)}`);if(y!==null)assert(Math.abs(h-y)<.1,`ramp smooth at ${dy.toFixed(1)}: ${h-base} after ${y-base}`);y=h;}
 assert(Math.abs(y-(base-4+ZHILI_CLEARANCE))<.25,'ramp reaches B1 at the shutter, got '+(y-base));
 {const [wx,wz]=toW(31,-15.2);assert(surf.blocked(wx,wz,R,y),'closed rolling shutter blocks');}
 {const [wx,wz]=toW(32,-29.8);const h=surf.supportAt(wx,wz,base-1.6);assert(h!==null&&Math.abs(h-ZHILI_CLEARANCE-(base-1.62))<.05,'ramp top at road height, got '+(h-base));}
 for(const [dx,dy] of [[28.9,-20],[35.2,-20],[32,-15.2]]){const [wx,wz]=toW(dx,dy);assert(surf.blocked(wx,wz,R,base+ZHILI_CLEARANCE),`ramp parapet at ${dx},${dy}`);}
 for(const b of d.site.boxes.filter(b=>b.block&&b.m==='outer'&&(b.r[0]===28.73||b.r[0]===35.03)&&b.r[3]-b.r[1]<1))assert(b.y[1]<=1.001&&b.y[1]>-0.4,'stepped parapet top '+b.y[1]);
 // user 2026-12-03: the yard is roofed; the deck is flush with the ground and can be walked over.
 assert(d.site.boxes.some(b=>b.y[1]>=0&&b.y[1]<.05&&b.r[0]<=29&&b.r[2]>=38.3&&b.r[1]<=-14.9&&b.r[3]>=-3.4),'yard roof deck');
 for(const [dx,dy] of [[33,-9],[37,-5]]){const [wx,wz]=toW(dx,dy);assert(!surf.blocked(wx,wz,R,base+ZHILI_CLEARANCE),`yard roof deck walkable at ${dx},${dy}`);}
 const fl=d.floors[2];const [bx,bz]=toW(0,11.2);assert(surf.supportAt(bx,bz,base+fl.level+ZHILI_CLEARANCE)===null,'2F back balcony is not walkable');
}
// user 2026-12-03: 3F = 健身房 west of the toilet line (door just left of the 男廁 door) + north-south ping-pong tables.
{
 const f3=d.floors[3],y3=base+f3.level+ZHILI_CLEARANCE;
 assert(f3.spaces.some(s=>s.name==='健身房')&&f3.doors.some(x=>x.label==='健身房'),'3F gym room and door');
 for(const dy of [-8,-4,0]){const [wx,wz]=toW(-10.85,dy);assert(surf.blocked(wx,wz,R,y3),`gym partition at dy ${dy}`);}
 {const [wx,wz]=toW(-10.85,2.15);assert(!surf.blocked(wx,wz,.3,y3),'gym doorway open beside the 男廁 door');}
 const tables=f3.furniture.filter(i=>i.room==='301 桌球區'&&i.m==='fabric');
 assert(tables.length>=12,`ping-pong tables ${tables.length}`);
 for(const t of tables)assert(Math.abs((t.r[3]-t.r[1])-2.74)<.01&&Math.abs((t.r[2]-t.r[0])-1.525)<.01&&t.r[0]>-10.75,'ping-pong table north-south (long side front-back), outside the gym');
 assert(!f3.furniture.some(i=>/圖書館/.test(i.room)),'library furniture removed');
 assert(f3.furniture.filter(i=>i.room==='健身房').length>40,'gym equipment');
}

// Walk all 11 stair flights (B1->1F: 2, 1F->2F: 3, 2F->3F: 3, 3F->4F: 3)
let flights=0;
for(let fi=0;fi<4;fi++){
 for(const st of d.floors[fi].stairs){
  let y=base+d.floors[fi].level+ZHILI_CLEARANCE;
  for(const tr of st.treads){
   const [wx,wz]=toW((tr.rect[0]+tr.rect[2])/2,(tr.rect[1]+tr.rect[3])/2);
   const sup=surf.supportAt(wx,wz,y);
   assert(sup!==null&&!surf.blocked(wx,wz,R,sup),`${d.floors[fi].label} ${st.id} blocked at h=${tr.height}`);
   y=sup;
  }
  // Verify top tread lands seamlessly onto upper floor level!
  const upperY=base+d.floors[fi+1].level+ZHILI_CLEARANCE;
  assert(Math.abs(y-upperY)<0.05,`${d.floors[fi].label} ${st.id} lands cleanly at ${d.floors[fi+1].label}`);
  flights++;
 }
}
assert.equal(flights,11,'Total 11 stair flights walked');

console.log(`PASS: Swallow Restaurant (歸燕食巢) B1–4F vector-PDF interior, 100% reachability across all 5 floors, ${flights} stair flights, floor containment, and flush 1F colonnade/porch`);

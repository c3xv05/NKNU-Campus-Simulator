import assert from 'node:assert/strict';import fs from 'node:fs';
import {createTerrain} from '../terrain.js';
import {createPlanSurface,HUANYU_OSM,ZHILI_OSM,ZHILI_CLEARANCE,planGroundCuts} from '../buildings/zhili/interior.js';
import {ringDistance} from '../planar.js';

// Huanyu (化學系館／寰宇大樓) B1–6F vector-PDF interior + finish; 2F aligned to Central Plaza upper & S06 huanyuAccess; three lifts; 101 stepped down.
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url))),d=read('buildings/huanyu/interior.json'),b=read('buildings/huanyu/building.json'),c=read('data/campus.json'),elev=read('data/elevation.json');
assert.equal(b.appearance.interiorKind,'plan');assert.equal(b.appearance.interiorFile,'./buildings/huanyu/interior.json');assert.equal(d.building,444867694);
assert.deepEqual(d.floors.map(f=>f.label),['B1','1F','2F','3F','4F','5F','6F']);
assert.equal(d.solidAbove,null,'no solid storeys');assert(Math.abs(d.roofLevel-25.2)<1e-9,'roof');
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
assert(Math.abs((base+d.floors[1].level)-lowerY)<1e-3,'Huanyu 1F matches Central Plaza lower');
assert(Math.abs((base+d.floors[2].level)-upperY)<1e-3,'Huanyu 2F matches Central Plaza upper');

const flights=f=>f.stairs.filter(s=>!s.tiers);
for(const [i,f] of d.floors.entries()){
 assert(Math.abs(f.level-i*3.6)<1e-9,f.label+' level');
 assert(f.ceilingTriangles?.length>10,f.label+' ceilingTriangles');
 assert(f.furniture?.length>=(i?50:20),f.label+' furnished rooms ('+(f.furniture?.length||0)+')');
 for(const it of f.furniture){assert(it.y[0]>=(it.room.startsWith('101')?-1.6:0)&&it.y[1]>it.y[0]&&it.y[1]<=(it.m==='tread'||it.room.endsWith('梯')?3.4:3.15),`${f.label} furniture out of floor bounds: ${it.room} y=${it.y}`);}
 for(const dr of f.doors){assert(dr.frame&&dr.out,f.label+' door frame/out for '+dr.name);}
 if(i===6){assert.equal(f.stairs.length,0);continue;}
 assert.deepEqual(flights(f).map(s=>s.id).sort(),(i?['中梯','北梯','東南梯','西南梯']:['中梯','西南梯']).sort());
 for(const s of flights(f)){assert.equal(s.treads.length,19);assert(Math.abs(Math.max(...s.treads.map(t=>t.height))-3.42)<1e-3);}
 if(i){const below=d.floors[i-1].stairs;for(const s of below)assert.deepEqual(s.tiers||s.rect,s.tiers||f.stairs.find(q=>q.id===s.id).rect,'stacked stair cores');}
}

// Verify 2F seamless connection from S06 huanyuAccess T-plaza -> 2F lobby -> 接未來廣場 -> Central Plaza upper!
const y2=base+d.floors[2].level+ZHILI_CLEARANCE;
const [haX,haZ]=toW(-20.2,-19.5); // on 2F west 露台 (meeting huanyuAccess stem at facade line)
assert(surf.supportAt(haX,haZ,y2)!==null&&!surf.blocked(haX,haZ,0.32,y2),'2F west 露台 walkable');
const [plX,plZ]=toW(-10.0,0.5); // on Huanyu 2F drawn east 陽台
assert(surf.supportAt(plX,plZ,y2)!==null&&!surf.blocked(plX,plZ,0.32,y2),'2F east 陽台 walkable');
const [upX,upZ]=toW(5.0,14.0); // on untouched Central Plaza upper (化學系廣場)
const inUpper=c.courtyard.floorRegions.upper.some(([outer,...holes])=>ringDistance(upX,upZ,outer)===0&&!holes.some(h=>ringDistance(upX,upZ,h)===0));
assert(inUpper,'Untouched Central Plaza upper (化學系廣場) meets Huanyu 2F seamlessly');

// Full BFS reachability of every indoor space on all seven floors!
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

// Walk every stair (1F->6F: four cores; the two up from B1 end behind the closed 1F doors, see below)
for(let fi=1;fi<6;fi++)for(const st of flights(d.floors[fi])){
 let y=base+d.floors[fi].level+ZHILI_CLEARANCE;
 for(const tr of st.treads){const[wx,wz]=toW((tr.rect[0]+tr.rect[2])/2,(tr.rect[1]+tr.rect[3])/2),sup=surf.supportAt(wx,wz,y);
  assert(sup!==null&&!surf.blocked(wx,wz,R,sup),`${d.floors[fi].label} ${st.id} blocked at h=${tr.height}`);y=sup;}
}
// 2026-12-23: every open door can be walked straight through, near its middle, from 0.6 m before to 0.6 m behind the wall.
for(const fl of d.floors){const shut=[];
 for(const dr of [...fl.doors,...fl.exits.filter(e=>e.forceOpen)]){const y=base+fl.level+(dr.raise||0)+ZHILI_CLEARANCE;const [a,b2]=dr.line.map(p=>toD(...p)),len=Math.hypot(b2[0]-a[0],b2[1]-a[1]),u=[(b2[0]-a[0])/len,(b2[1]-a[1])/len];let ok=false;
  for(let s=.32;s<=len-.32+1e-6&&!ok;s+=.04)ok=[-.6,-.4,-.2,0,.2,.4,.6].every(o=>{const [x,z]=toW(a[0]+u[0]*s-u[1]*o,a[1]+u[1]*s+u[0]*o);return !surf.blocked(x,z,.25,y);});
  if(!ok)shut.push(`${dr.label||'exit'} at [${a.map(v=>v.toFixed(1))}] width ${len.toFixed(2)}`);}
 assert.deepEqual(shut,[],fl.label+' blocked doors');}
// The stairs really arrive: walking from the lower floor reaches the next floor level at each stair.
for(let fi=0;fi<6;fi++)for(const st of flights(d.floors[fi])){const goal=base+d.floors[fi+1].level+ZHILI_CLEARANCE,t0=st.treads[0].rect,s0=toW((t0[0]+t0[2])/2,(t0[1]+t0[3])/2),r=st.rect;
 const start=[Math.round((t0[0]+t0[2])/2/.1),Math.round((t0[1]+t0[3])/2/.1)],y0=surf.supportAt(...s0,base+d.floors[fi].level+ZHILI_CLEARANCE),seen=new Set(),q=[[...start,y0]];let up=false;
 while(q.length&&!up){const[gx,gy,y]=q.shift();if(Math.abs(y-goal)<.02){up=true;break;}
  for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=gx+dx,ny=gy+dy,x=nx*.1,v=ny*.1;if(x<r[0]-1.2||x>r[2]+1.2||v<r[1]-1.2||v>r[3]+1.2)continue;
   const w=toW(x,v),sy=surf.supportAt(...w,y);if(sy===null||Math.abs(sy-y)>.3||surf.blocked(...w,.25,sy))continue;const key=nx+','+ny+','+sy.toFixed(1);if(seen.has(key))continue;seen.add(key);q.push([nx,ny,sy]);}}
 if(!fi){assert(!up,st.id+' from B1 is closed on 1F');continue;}
 assert(up,`${d.floors[fi].label} ${st.id} does not arrive at ${d.floors[fi+1].label}`);}
// 302/303 is a room of its own: nothing but its doors joins it to the 3F corridor (the wall piece at x -8.3..-7.9 was once missing).
assert(d.floors[3].walls.some(w=>w[0]<=-8.1&&w[2]>=-8.1&&w[1]<=-8&&w[3]>=-8),'3F corridor wall of 303 is closed');
// Wall pieces end at the corners of the outline, else the runtime painted outside walls with room paint.
for(const f of d.floors)for(const [x,y] of f.outline)for(const w of f.walls)for(const [o,v,u] of [[0,x,y],[1,y,x]])
 assert(!(w[o]+.101<v&&v<w[o+2]-.101&&w[1-o]-.29<u&&u<w[3-o]+.29),`${f.label} wall ${w} runs past the corner ${x},${y}`);
// Windows are the drawn ones (walls.json is read from the sheets).
const sheets=read('buildings/huanyu/walls.json'),near=(p,w)=>{const dx=w.b[0]-w.a[0],dy=w.b[1]-w.a[1],k=Math.max(0,Math.min(1,((p[0]-w.a[0])*dx+(p[1]-w.a[1])*dy)/(dx*dx+dy*dy||1)));return Math.hypot(p[0]-w.a[0]-k*dx,p[1]-w.a[1]-k*dy)<.4;},middle=w=>[(w.a[0]+w.b[0])/2,(w.a[1]+w.b[1])/2];
const brick={'1F':[[-58.87,-3.415],[-58.87,.085],[-38.61,17.4],[-38.61,21]]};   // 玻璃磚 on the sheet, drawn as windows
for(const f of d.floors){const extra=f.windows.filter(w=>!sheets[f.label].windows.some(q=>near(middle(w),q))&&!brick[f.label]?.some(b=>Math.hypot(b[0]-middle(w)[0],b[1]-middle(w)[1])<.05)),lost=sheets[f.label].windows.filter(q=>!f.windows.some(w=>near(middle(q),w)));
 assert.deepEqual(extra.map(middle),[],f.label+' windows the sheet does not draw');assert.deepEqual(lost.map(middle),[],f.label+' drawn windows missing');}
// Lifts (user 2026-12-23: 開放): 1F–6F, none stops on B1 (user 2026-12-30); walk in, ride to every floor it serves and walk out into the corridor; the same front wall on every floor.
{const L=surf.elevators,free=(p,fi,r=.3)=>{const y=surf.floors[fi].y+.08,w=toW(...p),h=surf.supportAt(...w,y);return h!==null&&Math.abs(h-y)<.02&&!surf.blocked(...w,r,y);};
 assert.deepEqual(L.cars.map(q=>[q.id,q.face]),[['中1','x0'],['中2','x0'],['南','y0']]);assert.deepEqual(L.labels,d.floors.map(f=>f.label));
 const at=(f,x,y)=>f.walls.some(r=>x>=r[0]&&x<=r[2]&&y>=r[1]&&y<=r[3]);
 for(const f of d.floors){if(f.label!=='B1')for(const y of [-6.7,-5,-4.8,-2.75])assert(at(f,-17.4,y)&&!at(f,-17.49,y),'even lift front '+f.label+' y'+y);for(const x of [-45.3,-43.2,-42.9])assert(at(f,x,-4.68)&&!at(f,x,-4.8),'south lift front '+f.label);}
 const path=(q,k)=>{const o=q.opening,s=q.shaft,x0=q.face==='x0',mid=x0?(o[1]+o[3])/2:(o[0]+o[2])/2,a=(x0?o[0]:o[1])-1,b=x0?(s[0]+s[2])/2:(s[1]+s[3])/2,v=a+(b-a)*k;return x0?[v,mid]:[mid,v];};
 const run=(p,fi,done)=>{let ride=null;for(let i=0;i<2000;i++){ride=L.update(.05,p,ride?ride.to:fi)??ride;if(done())return ride;}assert.fail('lift did not finish');};
 for(const q of L.cars)for(let to=0;to<7;to++){if(!L.serves(q,to)){assert.equal(to,0,'only B1 is skipped');L.request(q,to);assert(!q.queue.length,'no trip to a floor without a door');continue;}assert(to>0,q.id+' must not stop on B1');const from=q.floor===to?(to+3)%6+1:q.floor;
  if(q.floor!==from){L.request(q,from);run(null,-1,()=>q.floor===from&&q.phase==='open');}
  if(q.phase!=='open'){run(null,-1,()=>q.phase==='idle');assert(!free([(q.opening[0]+q.opening[2])/2,(q.opening[1]+q.opening[3])/2],from),'closed door blocks '+q.id);assert(L.near(path(q,.2),from)?.car.bank===q.bank,'call from the corridor');L.request(q,from);run(path(q,0),from,()=>q.phase==='open');}
  for(let k=0;k<=1;k+=.05)assert(free(path(q,k),from),`walk into ${q.id} on ${L.labels[from]} k${k.toFixed(2)}`);
  L.request(q,to);const ride=run(path(q,1),from,()=>q.floor===to&&q.phase==='open');assert(ride&&ride.car===q&&ride.to===to,'carried '+q.id);
  for(let k=1;k>=0;k-=.05)assert(free(path(q,k),to),`walk out of ${q.id} on ${L.labels[to]}`);}}
// 101: from the back entrance down the ten steps of the middle aisle, along the front, out of the side door, up the ten outside steps to 1F.
{const route=[[6.25,1.2],[6.25,12.1],[.2,12.1],[.2,13],[-2.1,13],[-2.1,9.35]];let y=base+3.6+ZHILI_CLEARANCE,low=y;
 for(let i=1;i<route.length;i++){const [a,b2]=[route[i-1],route[i]],n=Math.ceil(Math.hypot(b2[0]-a[0],b2[1]-a[1])/.08);
  for(let k=0;k<=n;k++){const p=[a[0]+(b2[0]-a[0])*k/n,a[1]+(b2[1]-a[1])*k/n],w=toW(...p),h=surf.supportAt(...w,y);assert(h!==null&&Math.abs(h-y)<.17&&!surf.blocked(...w,.3,h),`101 route blocked at ${p.map(v=>v.toFixed(2))} y${(y-base-3.6).toFixed(2)}`);y=h;low=Math.min(low,y);}}
 assert(Math.abs(low-(base+2+ZHILI_CLEARANCE))<1e-6&&Math.abs(y-(base+3.6+ZHILI_CLEARANCE))<1e-6,'101 front 1.6 m below 1F and back up');
 for(const p of [[-3.3,13],[-2,14.95],[13.3,10],[5,14.95],[-.9,11]])assert(surf.blocked(...toW(...p),.3,low),'101 pit wall at '+p);}
// 4F–6F balconies behind a drawn door can be walked and end at a parapet.
for(const [l,inside,edge] of [['4F',[-19.5,.6],[-19.5,1.6]],['5F',[-57.8,-3],[-58.95,-3]],['5F',[-34,.4],[-34,1.6]],['6F',[-57.8,-3],[-58.95,-3]],['6F',[-34,.4],[-34,1.6]]]){const y=base+d.floors.find(f=>f.label===l).level+ZHILI_CLEARANCE;
 assert(surf.supportAt(...toW(...inside),y)!==null&&!surf.blocked(...toW(...inside),.3,y),l+' balcony');assert(surf.blocked(...toW(...edge),.3,y),l+' balcony parapet');}
// B1 (2026-12-30): under 1F only, no outside opening or window, the water tank without a door, the stores under the stairs shut, nothing above its ceiling.
{const f=d.floors[0],y=base+ZHILI_CLEARANCE;assert.equal(f.exits.length,0);assert.equal(f.windows.length,0);assert.deepEqual(f.doors.map(q=>q.name).sort(),['B101','B102','B103','中梯','西南梯'].sort());
 for(const p of f.outline)assert(ringDistance(...toW(...p),d.site.groundOutline)<.02,'B1 lies inside the ground cut '+p);
 for(const q of f.furniture)assert(q.y[1]<=3.4,'B1 piece reaches into the 1F slab '+q.room);
 for(const [p,what] of [[[-48.7,-15.93],'B104'],[[-21.2,-2.87],'B105'],[[-28,-11.25],'B106 front'],[[-31.75,-15],'B106 side']])assert(surf.blocked(...toW(...p),.3,y),what+' closed');
 for(const n of ['B104','B105','B106'])assert(!f.spaces.some(s=>s.name.startsWith(n)),n+' is not offered by 找教室');
 // the half landings of the two stairs lie at the height of 1F's sunken hall: 1F walls must not block there
 for(const st of f.stairs){const r=st.treads[9].rect,w=toW((r[0]+r[2])/2,(r[1]+r[3])/2),h=surf.supportAt(...w,base+1.8+ZHILI_CLEARANCE);assert(Math.abs(h-base-1.8-ZHILI_CLEARANCE)<1e-6&&!surf.blocked(...w,.3,h),st.id+' landing');}
 for(const g of d.foundations.filter(q=>q.level>0))for(const p of g.ring)assert(ringDistance(...p,d.floors[1].outline)<.06,'1F base follows the rooms without a basement');}
// User 2026-12-30: students do not go down to B1. From the 1F corridor nobody gets below 1F at either stair, while the way up stays open.
{const f=d.floors[1],y0=base+f.level+ZHILI_CLEARANCE;assert.equal(f.doorLeaves.length,2);assert(d.floors[0].spaces.every(s=>s.closed),'B1 is not offered by 找教室');
 for(const st of flights(f).filter(s=>d.floors[0].stairs.some(q=>q.id===s.id))){const r=st.rect,out=st.entrance==='y0'?-1:1,edge=out<0?r[1]:r[3],sx=(st.treads[0].rect[0]+st.treads[0].rect[2])/2,seen=new Set(),q=[[Math.round(sx*10),Math.round((edge+out*.8)*10),y0]];let low=y0,high=y0;
  while(q.length){const[gx,gy,y]=q.shift();low=Math.min(low,y);high=Math.max(high,y);for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=gx+dx,ny=gy+dy,x=nx/10,v=ny/10;if(x<r[0]-1||x>r[2]+1||v<r[1]-2.2||v>r[3]+2.2)continue;
   const w=toW(x,v),sy=surf.supportAt(...w,y);if(sy===null||Math.abs(sy-y)>.5||surf.blocked(...w,.25,sy))continue;const key=nx+','+ny+','+sy.toFixed(1);if(seen.has(key))continue;seen.add(key);q.push([nx,ny,sy]);}}
  assert(low>y0-.02,st.id+' leads below 1F: '+(low-y0).toFixed(2));assert(high>y0+3.5,st.id+' still leads up to 2F');}}
// Terrain is cut under the whole 1F, also where no basement lies below it (grass came up through the floor, 2026-12-30).
{const cuts=planGroundCuts(d),hit=(x,z)=>cuts.some(t=>ringDistance(x,z,t)<1e-6);for(const t of d.floors.find(f=>f.label==='1F').slabTriangles){const c=[0,1].map(k=>(t[0][k]+t[1][k]+t[2][k])/3);assert(hit(...c),'terrain cut under 1F at '+c);}}
console.log('PASS: Huanyu B1–6F vector-PDF interior, 2F aligned to the upper plaza & huanyuAccess, every space, door, stair and lift walkable, 101 stepped');

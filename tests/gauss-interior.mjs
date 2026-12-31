import assert from 'node:assert/strict';import fs from 'node:fs';
import {createTerrain} from '../terrain.js';
import {createPlanSurface,planGroundCuts,GAUSS_OSM,ZHILI_OSM,ZHILI_CLEARANCE} from '../buildings/zhili/interior.js';
import {ringDistance} from '../planar.js';
// Gauss (物理系館) B1–7F read from its own sheets (2026-12-23, B1 2026-12-24): every room, door, stair and lift walkable, plaza floors joined without gaps.
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url))),d=read('buildings/gauss/interior.json'),b=read('buildings/gauss/building.json'),c=read('data/campus.json'),elev=read('data/elevation.json');
assert.equal(b.appearance.interiorKind,'plan');assert.equal(b.appearance.interiorFile,'./buildings/gauss/interior.json');assert.equal(d.building,444867692);
assert.deepEqual(d.floors.map(f=>f.label),['B1','1F','2F','3F','4F','5F','6F','7F']);assert.equal(d.solidAbove,null);assert(Math.abs(d.roofLevel-25.2)<1e-9);assert.equal(d.signText,'高斯大樓');
assert.deepEqual(c.planInteriors?.[GAUSS_OSM]??d,d,'campus data in step');
const terrain=createTerrain(elev,[...c.places,...c.buildings,...c.water,...c.courts],{levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection});
const zhili=read('buildings/zhili/interior.json');c.planInteriors={[GAUSS_OSM]:d,[ZHILI_OSM]:zhili};
for(const fl of d.floors)for(const e of fl.exits)e.open=Boolean(e.forceOpen);
const surf=createPlanSurface(c,terrain,GAUSS_OSM),t=d.transform,base=surf.base,zhiliBase=terrain.platformHeight(c.places.find(p=>p.osm===ZHILI_OSM));
assert(Math.abs(base+3.6-zhiliBase)<1e-3,'Gauss 2F = Zhili 1F = lower plaza');
const toD=(x,z)=>[t.a*(x-t.tx)+t.b*(z-t.tz),-t.b*(x-t.tx)+t.a*(z-t.tz)],toW=(x,y)=>[t.a*x-t.b*y+t.tx,t.b*x+t.a*y+t.tz];
const flights=f=>f.stairs.filter(s=>!s.tiers);
for(const [i,f] of d.floors.entries()){
 assert(Math.abs(f.level-(i-1)*3.6)<1e-9,f.label+' level');assert(f.ceilingTriangles?.length>10,f.label+' ceilingTriangles');assert(f.furniture.length+f.pieces.length>=200,f.label+' furnished');
 for(const it of f.furniture)assert(it.y[0]>=0&&it.y[1]>it.y[0]&&it.y[1]<=3.15,`${f.label} furniture out of floor bounds: ${it.room} y=${it.y}`);
 for(const q of f.sills)if(q.low)assert(q.top<=2.1,'low partitions stay in their storey');
 for(const dr of f.doors)assert(dr.frame&&dr.out,f.label+' door frame/out for '+dr.name);
 if(i===7){assert.equal(f.stairs.length,0);continue;}
 assert.deepEqual(flights(f).map(s=>s.id).sort(),['丁梯','丙梯','乙梯','甲梯'].sort());
 for(const s of flights(f)){assert.equal(s.treads.length,19);assert(Math.abs(Math.max(...s.treads.map(q=>q.height))-3.42)<1e-3);}
 if(i){const below=d.floors[i-1].stairs;for(const s of flights(f))assert.deepEqual(s.rect,below.find(q=>q.id===s.id).rect,'stacked stair cores');}}
// Every room number on the sheets has its own door.
const numbers=[[0,1,11],[1,1,10],[2,1,7],[3,1,6],[4,1,11],[5,1,7],[6,1,19],[7,1,19]].flatMap(([f,a,z])=>Array.from({length:z-a+1},(_,k)=>f?String(f*100+a+k):'B'+(a+k)));
const named=new Set(d.floors.flatMap(f=>f.doors.map(q=>q.name)));for(const n of numbers)assert(named.has(n),'door for '+n);
// Full BFS reachability of every open indoor space on all floors; the closed rooms (user 2026-12-30, scripts/close_rooms.py) and the back stage of 101 behind 102 cannot be reached
const R=0.32,STEP=0.1;
const unreachable=[],entered=[];d.floors[1].spaces.push({name:'101 後台（準備室側）',type:'service',closed:true,anchor:toW(-11.5,46.8)});
for(const fl of d.floors){
 const y=base+fl.level+ZHILI_CLEARANCE,corr=fl.spaces.find(s=>s.type==='corridor'&&s.anchor),cd=toD(...corr.anchor);
 let seed=null;
 outer:for(let rad=0;rad<=3;rad+=0.25)for(let dx=-rad;dx<=rad;dx+=0.25)for(let dy=-rad;dy<=rad;dy+=0.25){
  const [wx,wz]=toW(cd[0]+dx,cd[1]+dy);if(!surf.blocked(wx,wz,R,y)&&surf.supportAt(wx,wz,y)!==null){seed=[Math.round((cd[0]+dx)/STEP),Math.round((cd[1]+dy)/STEP)];break outer;}}
 assert(seed,fl.label+' corridor seed');
 const vis=new Set([seed[0]+','+seed[1]]),q=[seed];
 while(q.length){const[gx,gy]=q.shift();for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=gx+dx,ny=gy+dy,key=nx+','+ny;if(vis.has(key))continue;
  const[wx,wz]=toW(nx*STEP,ny*STEP);if(surf.supportAt(wx,wz,y)!==null&&!surf.blocked(wx,wz,R,y)){vis.add(key);q.push([nx,ny]);}}}
 for(const k of vis){const p=k.split(',').map(v=>v*STEP);for(const c2 of fl.closedRooms)if(ringDistance(...p,c2.ring)===0)entered.push(fl.label+' '+c2.name);}
 for(const sp of fl.spaces){if(!sp.anchor)continue;const ad=toD(...sp.anchor);let ok=false;
  for(let dx=-15;dx<=15&&!ok;dx++)for(let dy=-15;dy<=15&&!ok;dy++)if(vis.has((Math.round(ad[0]/STEP)+dx)+','+(Math.round(ad[1]/STEP)+dy)))ok=true;
  if(sp.closed){if(ok&&vis.has(Math.round(ad[0]/STEP)+','+Math.round(ad[1]/STEP)))entered.push(fl.label+' '+sp.name);}else if(!ok)unreachable.push(`${fl.label}: ${sp.name} (${sp.type}) at [${ad[0].toFixed(1)},${ad[1].toFixed(1)}]`);}
}
assert.equal(unreachable.length,0,'Unreachable spaces:\n  '+unreachable.join('\n  '));assert.deepEqual([...new Set(entered)],[],'closed rooms that can be entered');
// Door plates: number and name over an open room, the number alone over a closed one, none on a closed room without a number.
for(const f of d.floors){assert.equal(f.leafStyles.length,f.doorLeaves.length);for(const q of f.doors){const s=f.spaces.find(v=>(v.num||v.name)===q.name),num=/\d$/.test(q.name);if(num)assert(q.out&&q.sign?.code===q.name,`${f.label} ${q.name} plate`);if(s?.closed)assert(q.sign.code===(num?q.name:'')&&!q.sign.name,`${f.label} ${q.name} shows its number only`);else if(num)assert(q.sign.name,`${f.label} ${q.name} plate with name`);}}

// Walk all 28 stair flights (B1->7F across all 4 stair cores)
for(let fi=0;fi<7;fi++)for(const st of flights(d.floors[fi])){
 let y=base+d.floors[fi].level+ZHILI_CLEARANCE;
 for(const tr of st.treads){const[wx,wz]=toW((tr.rect[0]+tr.rect[2])/2,(tr.rect[1]+tr.rect[3])/2),sup=surf.supportAt(wx,wz,y);
  assert(sup!==null&&!surf.blocked(wx,wz,R,sup),`${d.floors[fi].label} ${st.id} blocked at h=${tr.height}`);y=sup;}
}
// 2026-12-23: every open door can be walked straight through, near its middle, from 0.6 m before to 0.6 m behind the wall.
for(const fl of d.floors){const shut=[];
 const closed=new Set(fl.spaces.filter(s=>s.closed).map(s=>s.num||s.name));for(const dr of [...fl.doors.filter(q=>!closed.has(q.name)),...fl.exits.filter(e=>e.forceOpen)]){const y=base+fl.level+(dr.raise||0)+ZHILI_CLEARANCE;const [a,b2]=dr.line.map(p=>toD(...p)),len=Math.hypot(b2[0]-a[0],b2[1]-a[1]),u=[(b2[0]-a[0])/len,(b2[1]-a[1])/len];let ok=false;
  for(let s=.32;s<=len-.32+1e-6&&!ok;s+=.04)ok=[-.6,-.4,-.2,0,.2,.4,.6].every(o=>{const [x,z]=toW(a[0]+u[0]*s-u[1]*o,a[1]+u[1]*s+u[0]*o);return !surf.blocked(x,z,.25,y);});
  if(!ok)shut.push(`${dr.label||'exit'} at [${a.map(v=>v.toFixed(1))}] width ${len.toFixed(2)}`);}
 assert.deepEqual(shut,[],fl.label+' blocked doors');}
// The stairs really arrive: walking from the lower floor reaches the next floor level at each stair.
for(let fi=0;fi<7;fi++)for(const st of flights(d.floors[fi])){const goal=base+d.floors[fi+1].level+ZHILI_CLEARANCE,t0=st.treads[0].rect,s0=toW((t0[0]+t0[2])/2,(t0[1]+t0[3])/2),r=st.rect;
 const start=[Math.round((t0[0]+t0[2])/2/.1),Math.round((t0[1]+t0[3])/2/.1)],y0=surf.supportAt(...s0,base+d.floors[fi].level+ZHILI_CLEARANCE),seen=new Set(),q=[[...start,y0]];let up=false;
 while(q.length&&!up){const[gx,gy,y]=q.shift();if(Math.abs(y-goal)<.02){up=true;break;}
  for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=gx+dx,ny=gy+dy,x=nx*.1,v=ny*.1;if(x<r[0]-1.2||x>r[2]+1.2||v<r[1]-1.2||v>r[3]+1.2)continue;
   const w=toW(x,v),sy=surf.supportAt(...w,y);if(sy===null||Math.abs(sy-y)>.3||surf.blocked(...w,.25,sy))continue;const key=nx+','+ny+','+sy.toFixed(1);if(seen.has(key))continue;seen.add(key);q.push([nx,ny,sy]);}}
 assert(up,`${d.floors[fi].label} ${st.id} does not arrive at ${d.floors[fi+1].label}`);}
// Wall pieces end at the corners of the outline, else the runtime painted outside walls with room paint.
for(const f of d.floors)for(const [x,y] of f.outline)for(const w of f.walls)for(const [o,v,u] of [[0,x,y],[1,y,x]])
 assert(!(w[o]+.101<v&&v<w[o+2]-.101&&w[1-o]-.29<u&&u<w[3-o]+.29),`${f.label} wall ${w} runs past the corner ${x},${y}`);
// Windows are the drawn ones (walls.json is read from the sheets).
const sheets=read('buildings/gauss/walls.json'),near=(p,w)=>{const dx=w.b[0]-w.a[0],dy=w.b[1]-w.a[1],k=Math.max(0,Math.min(1,((p[0]-w.a[0])*dx+(p[1]-w.a[1])*dy)/(dx*dx+dy*dy||1)));return Math.hypot(p[0]-w.a[0]-k*dx,p[1]-w.a[1]-k*dy)<.4;},middle=w=>[(w.a[0]+w.b[0])/2,(w.a[1]+w.b[1])/2];
for(const f of d.floors){const extra=f.windows.filter(w=>!sheets[f.label].windows.some(q=>near(middle(w),q))),lost=sheets[f.label].windows.filter(q=>!f.windows.some(w=>near(middle(q),w)));
 assert.deepEqual(extra.map(middle),[],f.label+' windows the sheet does not draw');assert.deepEqual(lost.map(middle),[],f.label+' drawn windows missing');}
// Lifts (user 2026-12-23: 開放): three cars on B1–7F; walk in, ride to every floor and walk out into the corridor; the same front wall on every floor.
{const L=surf.elevators,free=(p,fi,r=.3)=>{const y=surf.floors[fi].y+.08,w=toW(...p),h=surf.supportAt(...w,y);return h!==null&&Math.abs(h-y)<.02&&!surf.blocked(...w,r,y);};
 assert.deepEqual(L.cars.map(q=>[q.id,q.face]),[['西','y1'],['中1','x0'],['中2','x0']]);assert.deepEqual(L.labels,d.floors.map(f=>f.label));
 const path=(q,k)=>{const o=q.opening,s=q.shaft,x0=q.face==='x0',mid=x0?(o[1]+o[3])/2:(o[0]+o[2])/2,a=x0?o[0]-1:o[3]+1,b=x0?(s[0]+s[2])/2:(s[1]+s[3])/2,v=a+(b-a)*k;return x0?[v,mid]:[mid,v];};
 const run=(p,fi,done)=>{let ride=null;for(let i=0;i<2000;i++){ride=L.update(.05,p,ride?ride.to:fi)??ride;if(done())return ride;}assert.fail('lift did not finish');};
 for(const q of L.cars)for(let to=0;to<8;to++){const from=q.floor===to?(to+3)%8:q.floor;
  if(q.floor!==from){L.request(q,from);run(null,-1,()=>q.floor===from&&q.phase==='open');}
  if(q.phase!=='open'){run(null,-1,()=>q.phase==='idle');assert(!free(path(q,.5),from),'closed door blocks '+q.id);assert(L.near(path(q,.2),from)?.car.bank===q.bank,'call from the corridor');L.request(q,from);run(path(q,0),from,()=>q.phase==='open');}
  for(let k=0;k<=1;k+=.05)assert(free(path(q,k),from),`walk into ${q.id} on ${L.labels[from]} k${k.toFixed(2)}`);
  L.request(q,to);const ride=run(path(q,1),from,()=>q.floor===to&&q.phase==='open');assert(ride&&ride.car===q&&ride.to===to,'carried '+q.id);
  for(let k=1;k>=0;k-=.05)assert(free(path(q,k),to),`walk out of ${q.id} on ${L.labels[to]}`);}}
const walk=(route,y,what,max=.17)=>{for(let i=1;i<route.length;i++){const [a,b2]=[route[i-1],route[i]],n=Math.ceil(Math.hypot(b2[0]-a[0],b2[1]-a[1])/.08);
  for(let k=0;k<=n;k++){const p=[a[0]+(b2[0]-a[0])*k/n,a[1]+(b2[1]-a[1])*k/n],w=toW(...p),h=surf.supportAt(...w,y);assert(h!==null&&Math.abs(h-y)<max&&!surf.blocked(...w,.3,h),`${what} blocked at ${p.map(v=>v.toFixed(2))} y${(y-base).toFixed(2)}`);y=h;}}return y-base-ZHILI_CLEARANCE;};
// 101: up the outside stair to the ⊕130 row, down the north aisle by half steps, across the front, up the east aisle to the ⊕110 landing and down to the corridor.
assert(Math.abs(walk([[-14.9,39.1],[-14.9,34.6],[-12.75,34.6]],base+.1+ZHILI_CLEARANCE,'101 west stair')-1)<1e-6);
assert(Math.abs(walk([[-12.75,34.6],[-12.75,41]],base+1+ZHILI_CLEARANCE,'101 north aisle'))<1e-6);
assert(Math.abs(walk([[-12.75,41],[-6.2,43],[-6,47.65],[-.6,47.65],[-.6,49.9]],base+ZHILI_CLEARANCE,'101 east aisle')-.8)<1e-6);
assert(Math.abs(walk([[-.6,49.9],[-4,49.9],[-4,52.6]],base+.8+ZHILI_CLEARANCE,'101 back steps'))<1e-6);
assert(surf.blocked(...toW(-10.4,45.7),.3,base+ZHILI_CLEARANCE),'the partition of the revolving stage closes 101');
// 2F: north door, landing and outside stair down to the ground; 陽台 and 露台 in front of the hall end at parapets.
{const h=walk([[-53.9,31.5],[-53.9,29.45],[-60.2,29.45]],base+3.6+ZHILI_CLEARANCE,'north stair',.19);assert(h<.25&&h-(terrain.height(...toW(-60.6,29.45))-base)<.3,'north stair reaches the ground '+h);}
walk([[-30.3,59],[-30.3,68],[-29.3,69.9]],base+3.6+ZHILI_CLEARANCE,'2F 露台');for(const p of [[-29.3,70.45],[-32.3,68],[-35,66.45]])assert(surf.blocked(...toW(...p),.3,base+3.6+ZHILI_CLEARANCE),'2F parapet '+p);
// Plaza floors: no gap between the drawn rooms and the lower plaza / court, and no plaza floor inside a room.
{const inRegs=(k,x,z)=>c.courtyard.floorRegions[k].some(([o,...hs])=>ringDistance(x,z,o)===0&&!hs.some(h=>ringDistance(x,z,h)===0)),slabIn=(f,p)=>f.slab.some(([o,...hs])=>ringDistance(...p,o)===0&&!hs.some(h=>ringDistance(...p,h)===0));
 const z1=zhili.floors.filter(f=>['B1','1F'].includes(f.label)),gaps=[],over=[];
 for(let x=-48.8;x<=1.4;x+=.1)for(let y=40.2;y<=62;y+=.1){if(x<-39.6?y>48.3:x<-6.4?y<45.2||y>48.3:x<.3?y>50.7:false)continue;if(x<-45.8&&(y<43.2||y>45.4))continue;const p=[x,y],w=toW(x,y),room=slabIn(d.floors[2],p),deck=inRegs('lower',...w);
  if(!room&&!deck&&!z1.some(f=>ringDistance(x,y,f.outline)===0))gaps.push(p.map(v=>v.toFixed(1)).join());if(room&&deck&&ringDistance(x,y,d.floors[2].outline)===0&&![[.02,0],[-.02,0],[0,.02],[0,-.02]].some(o=>ringDistance(x+o[0],y+o[1],d.floors[2].outline)>0))over.push(p.map(v=>v.toFixed(1)).join());}
 assert.deepEqual(gaps.slice(0,20),[],'gaps in the 2F deck');assert.deepEqual(over.slice(0,20),[],'plaza floor inside 2F rooms');
 for(const [a,k] of [[[-28.7,47.5],'gaussCourt'],[[-14.9,43],'gaussCourt'],[[-20,40],'gaussCourt'],[[-36,38],'gaussGarden'],[[-46,32],'gaussGarden']])assert(inRegs(k,...toW(...a)),k+' at '+a);
 for(const ring of [...c.courtyard.floorTriangles.gaussCourt,...c.courtyard.floorTriangles.gaussGarden]){const m=[0,1].map(i=>ring.reduce((s,q)=>s+q[i],0)/3);assert(ringDistance(...toD(...m),d.floors[1].outline)>0,'court or garden inside a 1F room');}}
// West bank (facilities/gauss-west): flush with 1F at the west door and at the foot of the north stair, seamless at its free edges, walkable material only outside the rooms.
{const {createGaussWest}=await import('../facilities/gauss-west/surface.js'),{createRoadNetwork}=await import('../roads.js'),{motorPavementPlan:plan}=await import('../data/motor-pavement-plan.js');
 const net=createRoadNetwork(c.roads,terrain.rawHeight,JSON.parse(fs.readFileSync(new URL('../data/road-tags.json',import.meta.url))),{pavedAreas:c.pavedAreas,apron:c.entranceApron,junctionFillets:c.junctionFillets,sharedGradeGrid:true}),bank=createGaussWest(c,terrain,d.westBank,net),road=d.westBank.road;
 for(const p of [[-63.5,56],[-64.6,40],[-64.6,56],[-62.4,29.45],[-60,61.1]]){const h=bank.heightAt(...toW(...p));assert(h!==null&&Math.abs(h-base)<1e-6,'west bank level with 1F at '+p);}
 // S28 follows the orthophoto (2026-12-23): the grass must end at the asphalt edge at road height, and never lie on the road.
 for(let i=1;i<road.line.length;i++)for(const k of [.1,.5,.9]){const p=[0,1].map(n=>road.line[i-1][n]+(road.line[i][n]-road.line[i-1][n])*k);const h=bank.heightAt(...p);if(h!==null)assert(Math.abs(h-net.surfaceHeight(...p))<.06,'west bank joins the road edge at '+p);}
 for(const q of d.westBank.triangles){const m=[0,1].map(i=>q.reduce((s,v)=>s+v[i],0)/3);for(const r of plan.regions)if(ringDistance(...m,r[0])===0&&!r.slice(1).some(h=>ringDistance(...m,h)===0))assert(Math.min(...road.line.slice(1).map((b,i)=>{const a=road.line[i],dx=b[0]-a[0],dz=b[1]-a[1],u=Math.max(0,Math.min(1,((m[0]-a[0])*dx+(m[1]-a[1])*dz)/(dx*dx+dz*dz)));return Math.hypot(m[0]-a[0]-dx*u,m[1]-a[1]-dz*u);}))<.35,'west bank lies on the road at '+m);}
 for(const f of d.westBank.free)for(const k of [.35,.6,.97]){const p=[0,1].map(i=>f.line[0][i]+(f.line[1][i]-f.line[0][i])*k);assert(Math.abs(bank.profile(...p)-terrain.height(...p))<.02,'west bank joins the untouched ground');}
 for(const q of d.westBank.triangles){const m=toD(...[0,1].map(i=>q.reduce((s,v)=>s+v[i],0)/3));assert(ringDistance(...m,d.floors[1].outline)>0||Math.min(...d.floors[1].outline.map((a,i,o)=>{const b2=o[(i+1)%o.length],dx=b2[0]-a[0],dy=b2[1]-a[1],u=Math.max(0,Math.min(1,((m[0]-a[0])*dx+(m[1]-a[1])*dy)/(dx*dx+dy*dy)));return Math.hypot(m[0]-a[0]-dx*u,m[1]-a[1]-dy*u);}))<.06,'west bank inside a room');}
 const s32=c.campusTransitions.find(a=>a.id==='courtyard-s32').groundBlendPlan;for(const q of s32.footprints){const m=toD(...[0,1].map(i=>q.reduce((s,v)=>s+v[i],0)/3));assert(!(m[0]<-52.2&&m[0]>-72.6&&m[1]>28.7&&m[1]<30.2),'S32 soil over the north stair');}}
// B1 (2026-12-24): under 1F only, no outside door, stores under the stairs shut, the water tank closed, nothing of it above its ceiling.
{const f=d.floors[0],y=base-3.6+ZHILI_CLEARANCE;assert.equal(f.exits.length,0);assert.equal(f.windows.length,0);
 for(const p of f.outline)assert(ringDistance(...toW(...p),d.site.groundOutline)<.06,'B1 lies inside the ground cut '+p);
 for(const q of [...f.sills.map(s=>s.top),...f.furniture.map(s=>s.y[1])])assert(q<=3.05,'B1 piece reaches into 1F');
 for(const [p,what] of [[[-61.2,32],'甲梯 store'],[[-53.7,63.2],'乙梯 store'],[[-4.8,63.1],'丙梯 store'],[[-31.9,49.1],'丁梯 store']]){const w=toW(...p);
  const st=flights(f).find(s=>p[0]>=s.rect[0]&&p[0]<=s.rect[2]&&p[1]>=s.rect[1]&&p[1]<=s.rect[3]),door=f.furniture.find(q=>q.room===st.id+'下儲藏室');assert(door&&door.y[1]<1.6,what+' door ends under the landing');
  assert(surf.blocked(...toW((door.r[0]+door.r[2])/2,(door.r[1]+door.r[3])/2),.3,y),what+' shut');}
 assert(surf.blocked(...toW(-16,52),.3,y),'water tank is solid');
 for(const g of d.foundations.filter(q=>q.level===0))for(const [x,z] of g.ring)assert(ringDistance(x,z,f.outline)>-1e-9&&ringDistance(x,z,d.floors[1].outline)<.06,'1F base follows the rooms without a basement');}
// No brick of a storey below shows in either plaza floor (user 2026-12-24): the shared runtime stops it 12 cm lower wherever paving covers it.
{const src=fs.readFileSync(new URL('../buildings/zhili/interior.js',import.meta.url),'utf8');assert(src.includes('u?deck[0]-.12:y1'),'walls under the plaza floors end inside the slab');}
// No hillside inside 1F (2026-12-30): B1 lies under a part of it only, and a sheet of grass hung in 104.
{const f=d.floors.find(q=>q.label==='1F'),T=d.transform,cuts=planGroundCuts(d),left=[],xs=f.outline.map(p=>p[0]),ys=f.outline.map(p=>p[1]);
 for(let x=Math.min(...xs);x<Math.max(...xs);x+=.5)for(let y=Math.min(...ys);y<Math.max(...ys);y+=.5)if(ringDistance(x,y,f.outline)===0){const w=[T.a*x-T.b*y+T.tx,T.b*x+T.a*y+T.tz];if(!cuts.some(q=>ringDistance(...w,q)<.01))left.push([x,y]);}
 assert.deepEqual(left,[],'terrain left inside 1F');}
console.log('PASS: Gauss B1–7F vector-PDF interior, every open space, door, stair and lift walkable, closed rooms shut, 101 stepped, plaza floors joined');

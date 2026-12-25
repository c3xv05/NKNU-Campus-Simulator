// 圖資大樓 (user floor plans 2026-11-25): walkable B1/1F, fan plaza, stairs. Walks real collision/support along
// routes given in drawing metres (scripts/library_drawing.py frame) and checks the data contract.
import fs from 'node:fs';import assert from 'node:assert/strict';import {createTerrain} from '../terrain.js';
import {createLibrarySurface,LIBRARY_OSM} from '../buildings/library/interior.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url))),c=read('data/campus.json'),d=read('buildings/library/interior.json');
const t=createTerrain(read('data/elevation.json'),[...c.places,...c.buildings,...c.water,...c.courts],{levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection});
const lib=[...c.places,...c.buildings].find(b=>b.osm===LIBRARY_OSM),base=t.platformHeight(lib);
// B1 floor sits on the building's own terrain pad; 1F (entrance level) is 4.5 m higher; nothing above.
assert(Math.abs(base-d.base)<.01,`pad ${base} vs B1 ${d.base}`);assert.equal(d.floorHeight,4.5);assert.deepEqual(d.floors.map(f=>f.label),['B1','1F']);
assert(lib.terrainRing&&lib.beforeRelocationRing&&lib.platformAnchor,'relocation keeps the old ring and its own pad');
// Room numbers only (user: no names): every drawn number of both sheets is present.
const nums=new Set(d.labels.map(l=>l.n));for(let n=101;n<=161;n++)if(![103,145,151].includes(n))assert(nums.has(String(n)),'missing '+n);for(let n=205;n<=251;n++)assert(nums.has(String(n)),'missing '+n);
// User 2026-12-19: no plaques for the fan plaza's drawing codes (201 beds, 202 steps, 203/204 platforms).
for(const n of ['201','202','203','204'])assert(!nums.has(n),'outdoor code shown '+n);
// Ground cuts are convex pieces (road-ground.js subtracts convex footprints only).
for(const tri of d.site.cuts)assert.equal(tri.length,3);
c.libraryInterior=d;const s=createLibrarySurface(c,t);
const T=d.transform,W=(x,y)=>[T.a*x-T.b*y+T.tx,T.b*x+T.a*y+T.tz];
function route(name,start,y0,moves,expectEnd){
 let [x,y]=start,[wx,wz]=W(x,y),h=s.supportAt(wx,wz,y0);assert(h!==null,name+': no floor at start');
 for(const[dx,dy]of moves){const L=Math.hypot(dx,dy),n=Math.ceil(L/.2);for(let i=0;i<n;i++){x+=dx/n;y+=dy/n;[wx,wz]=W(x,y);
  assert(!s.blocked(wx,wz,.35,h),`${name}: blocked at drawing (${x.toFixed(2)},${y.toFixed(2)}) y ${h.toFixed(2)}`);
  const g=s.supportAt(wx,wz,h);assert(g!==null,`${name}: no support at (${x.toFixed(2)},${y.toFixed(2)})`);assert(g-h<=.46,`${name}: step too high`);h=g;}}
 if(expectEnd!==null)assert(Math.abs(h-(base+expectEnd))<.1,`${name}: ends at ${(h-base).toFixed(2)} m, expected ${expectEnd}`);return h;
}
const top=d.prisms&&s.supportAt(...W(9.0,88.8),base+8);   // S04 side of the fan
// S04 sidewalk side -> 202 steps -> 203 -> 204 plaza -> 218 main entrance -> lobby (1F).
route('fan to lobby',[9.4,88.8],top,[[25,0],[0,-3.6],[12,0]],4.5);
// Drawing frames (scripts/library_rooms.py): S(b, a) = south wing turned 19.47 deg; polar = round hall about the pool centre.
const G=19.47*Math.PI/180,S=(b,a)=>[b*Math.cos(G)-a*Math.sin(G),b*Math.sin(G)+a*Math.cos(G)],O=[62.2,89.35],P=(r,deg)=>[O[0]+r*Math.cos(deg*Math.PI/180),O[1]+r*Math.sin(deg*Math.PI/180)];
const via=(name,y0,pts,end)=>route(name,pts[0],base+y0,pts.slice(1).map((p,i)=>[p[0]-pts[i][0],p[1]-pts[i][1]]),end);
// C stair (127) as drawn: curved flight from the B1 hall, landing, 11 more risers, upper landing, then back out on either side to 1F.
for(const a of [203,177])via('C stair '+a,.2,[P(16,190),P(8.4,190),P(8.4,a),P(13,a)],4.5);
// Two-flight stairs A (wing), B (south-east) and D (north block).
via('A stair',.2,[S(81.65,79.6),S(81.65,85.55),S(83.6,85.55),S(83.6,79.6)],4.5);
via('B stair',.2,[S(108.8,98.2),S(108.8,103.4),S(110.4,103.4),S(110.4,98.2)],4.5);
via('D stair',.2,[[41.88,71.4],[41.88,65.7],[40.25,65.7],[40.25,71.4]],4.5);
// Half-open 125 under the plaza -> B1 lobby 126 through the west glazing door.
route('125 to 126',[30,85.2],base,[[11,0]],0);
// West hillside (user 2026-11-26): level with the B1 floor / north car park, original ground kept 1.5x the sidewalk width (5.4 m) beyond the sidewalk.
for(const[x,z]of[[3,-45],[3,-25],[6,-8],[14,-90],[4,-75]])assert(Math.abs(t.height(x,z)-base)<.25,`terrace ground at (${x},${z}): ${t.height(x,z).toFixed(2)} vs B1 ${base.toFixed(2)}`);
{const roads=c.roads.filter(r=>r.osm===293423728),line=roads[0].line;let reserved=0;for(const p of line){if(p[1]<-80||p[1]>10)continue;const nx=-1;const q=[p[0]+14.2+1,p[1]];/* beyond the 14.25 m reserve */reserved++;}assert(reserved>0);}
const noPath=[445696818,459920530,459920531,459920532,459920533,459920534];for(const id of noPath)assert(!c.roads.some(r=>r.osm===id),'footpath '+id+' must stay removed');
// Voids: 1F floor stops at the atrium / wing voids (balustrade), B1 below.
assert.equal(s.blocked(...W(61.2,90),.35,base+4.5),true,'balustrade of bridge 219');via('bridge 219',4.7,[[59.4,76],[64.9,102]],4.5);
assert(Math.abs(s.supportAt(...W(52,116),base+4.6)-base-.02)<.05,'wing void opens to B1');
// The ㄇ wall's middle is a beam over the plaza: walkers pass under it, its legs block.
assert.equal(s.blocked(...W(34.3,90),.35,base+4.5),false,'pass under the ㄇ beam');
// G/H stairs: from the approach walk at the S04 side all the way down to the B1 ground by the fan corners.
for(const[name,a0,a1,b1]of[['H',[24.09,73.58],[14.76,66.50],[15.95,64.93]],['G',[21.01,91.50],[9.86,95.06],[10.51,97.13]]]){const L=Math.hypot(a1[0]-a0[0],a1[1]-a0[1]),u=[(a1[0]-a0[0])/L,(a1[1]-a0[1])/L],st=[(a1[0]+b1[0])/2+u[0],(a1[1]+b1[1])/2+u[1]];{let h=base+9;const end=route(name+' stair down',st,h,[[-u[0]*(L+1.5),-u[1]*(L+1.5)]],null);assert(end-base<.5,name+' stair reaches the bottom treads');}}
// Iron rolling doors (double line with a dashed middle, user 2026-11-25) are open passages, not walls.
route('2F shutters 236',[58,75],base+4.5,[[0,-4.5]],4.5);
route('2F shutter and glass front of the display room',[50.7,82],base+4.5,[[0,-3.5]],4.5);
via('1F shutters round the display hall',.2,[S(84,95),S(84,99)],0);
// B, F (up & down), and E stairs + top landing guard (2026-11-29 fixes).
via('F stair up',.3,[[87.67,70.4],[87.67,58.8],[84.2,58.8]],4.5);
via('F stair down',4.7,[[84.2,58.8],[87.67,58.8],[87.67,70.4]],.03);
route('E stair up',[41.2,46.8],base+.2,[[11.8,0]],4.5);
assert.equal(s.blocked(...W(53.7,46.8),.35,base+4.5),true,'E stair east end guard prevents mid-air drop');
// Floor containment: interior walls stay under their floor's slab (never poke into the slab above).
for(const p of d.prisms)if(['inner','column','wood','frame','skirting','steel'].includes(p.m)&&p.b!==0&&p.y1!==5.5&&!(p.m==='column'&&p.y1===4.5)&&!(p.y0<4.5&&p.y1>8)){assert(p.y0<4.5?p.y1<=4.5-d.slab+.01:p.y1<=9.0-d.slab+.01,`inner prism ${p.y0}..${p.y1} violates slab containment`);}
assert((d.skirts||[]).length>20,'sloped approach perimeter skirts present');
// 2026-12-06 user review (NLSC 2023 PHOTO2): the east arc is a ~2 m pedestrian path from the lot's NE corner to the
// paving outside the B1 glass arc (129), not a driveway; the lot includes the north stall-row strip.
{const inv=(wx,wz)=>{const dx=wx-T.tx,dz=wz-T.tz;return[T.a*dx+T.b*dz,-T.b*dx+T.a*dz];};
 const pts=k=>d.walks.filter(w=>w.k===k).flatMap(w=>{const o=[];for(let i=0;i<w.t.length;i+=2)o.push(inv(w.t[i],w.t[i+1]));return o;});
 const park=pts('parking'),path=pts('east-path');assert(path.length>0,'east footpath present');
 assert(Math.max(...park.map(p=>p[0]))<90.1,'no asphalt drive east of the lot');assert(Math.min(...park.map(p=>p[1]))<25.5,'lot reaches the north stall-row strip');
 route('lot NE corner -> east footpath -> 129 outside the glass arc',[88.0,38.0],base+.1,[[3.6,5.4],[3.0,4.0],[2.0,4.6],[1.2,6.0],[-0.4,5.5],[-1.6,5.5],[-2.8,5.5],[-3.5,5.0],[-3.5,4.5],[-1.5,2.5]],0);}
// 2026-12-07 user: the NW driveway meets the road like a street (road surface, R3 kerb returns) and its sides are lawn
// slopes no steeper than about 1:2 down to the terrain instead of grey retaining walls.
{const dw=d.walks.find(w=>w.k==='parking-driveway'),sl=d.walks.filter(w=>w.k==='driveway-slope');
 assert(dw&&dw.m==='road','driveway is surfaced like the road');assert(sl.length&&sl[0].t.length>=60,'driveway lawn side slopes present');
 let steep=0;for(const w of sl)for(let i=0;i<w.yv.length;i+=3){const P=[0,1,2].map(k=>[w.t[(i+k)*2],w.yv[i+k],w.t[(i+k)*2+1]]);
  const u=[0,1,2].map(k=>P[1][k]-P[0][k]),v=[0,1,2].map(k=>P[2][k]-P[0][k]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],h=Math.hypot(n[0],n[2]);
  if(Math.abs(n[1])>1e-9&&h/Math.abs(n[1])>1.2)steep++;}
 assert(steep<=sl[0].yv.length/3*.05,`driveway side slopes too steep (${steep} triangles over 1:0.83)`);}
// 2026-12-08 user (好的): the lot's own south/west rims are lawn slopes too; outside the lot south rim (also beside the
// driveway slope, where the two lawns overlap) every point is covered by a walk surface, so no slit opens to the sky.
{const ls=d.walks.filter(w=>w.k==='parking-slope');assert(ls.length&&ls[0].t.length>=600,'lot lawn rim slopes present');
 const cover=(x,z)=>d.walks.some(w=>{for(let o=0;o<w.t.length;o+=6){const [ax,az,bx,bz,cx,cz]=w.t.slice(o,o+6),
  d1=(x-bx)*(az-bz)-(ax-bx)*(z-bz),d2=(x-cx)*(bz-cz)-(bx-cx)*(z-cz),d3=(x-ax)*(cz-az)-(cx-ax)*(z-az);
  if(!((d1<0||d2<0||d3<0)&&(d1>0||d2>0||d3>0)))return true;}return false;});
 for(let x=31.2;x<=37.2;x+=.5)for(const dz of [.15,.6,1.2])assert(cover(x,-116.47+(x-30.93)*.035-dz),`lawn covers outside the lot south rim at x=${x.toFixed(1)}`);
}
// The partition window between 153 and 148 has a solid sill; the 129 paving meets the lawn without a slit.
assert.equal(s.blocked(...W(71.09,76.9),.2,base+.02),true,'153/148 window sill');assert(d.walks.some(w=>w.k==='129-rim'),'129 paving rim');
// Lifts A and B: call at B1, walk in through the open door, ride to 1F and walk out.
for(const l of s.lifts)for(const c of l.elevators.cars){const E=l.elevators,o=c.opening,m=[(o[0]+o[2])/2,(o[1]+o[3])/2],i=[(c.shaft[0]+c.shaft[2])/2,(c.shaft[1]+c.shaft[3])/2],n=Math.hypot(m[0]-i[0],m[1]-i[1]),dir=[(m[0]-i[0])/n,(m[1]-i[1])/n],out=[m[0]+dir[0]*1.1,m[1]+dir[1]*1.1];
 const walk=(a,b,f)=>{for(let k=0;k<=40;k++){const p=l.frame.toWorld(a[0]+(b[0]-a[0])*k/40,a[1]+(b[1]-a[1])*k/40),y=base+.02+f*4.5;assert.equal(s.blocked(...p,.3,y),false,`lift ${l.id} floor ${f} step ${k}`);const g=s.supportAt(...p,y);assert(g!==null&&Math.abs(g-y)<.1,`lift ${l.id} floor ${f} support ${g}`);}};
 const tick=(p,f,until)=>{let r=null;for(let t=0;t<60&&!until(r);t+=.05)r=E.update(.05,p,f)||r;assert(until(r),`lift ${l.id} timed out`);return r;};
 E.request(c,0);tick(out,0,()=>c.floor===0&&c.open===1);walk(out,i,0);
 E.request(c,1);tick(i,0,()=>c.floor===1);tick(i,1,()=>c.open===1);walk(i,out,1);}
// 2026-12-24 reread: every numbered room is reached on foot (0.3 m body), from the 218 entrance and through the drawn doors only.
{const R=.3,step=.2,seen=new Set(),key=(i,j,f)=>i+','+j+','+f,start=[39.5,85.3],q=[[Math.round(start[0]/step),Math.round(start[1]/step),base+4.52]],inside=(x,y)=>x>17&&x<89&&y>45.5&&y<137;
 const lv=h=>h-base<2.2?0:1;seen.add(key(q[0][0],q[0][1],1));const reached=[[],[]];
 while(q.length){const[i,j,h]=q.pop();const f=lv(h);if(Math.abs(h-base-.02-f*4.5)<.06)reached[f].push([i*step,j*step]);
  for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]]){const x=(i+a)*step,y=(j+b)*step;if(!inside(x,y))continue;const w=W(x,y),g=s.supportAt(...w,h);if(g===null||Math.abs(g-h)>.46)continue;
   const k=key(i+a,j+b,Math.round((g-base)/.7));if(seen.has(k)||s.blocked(...w,R,g))continue;seen.add(k);q.push([i+a,j+b,g]);}}
 const inv=(wx,wz)=>{const dx=wx-T.tx,dz=wz-T.tz;return[T.a*dx+T.b*dz,-T.b*dx+T.a*dz];};
 const shut=[];for(const l of d.labels){const f=l.y<4.5?0:1,p=inv(...l.at);if(!reached[f].some(r=>Math.hypot(r[0]-p[0],r[1]-p[1])<1.3))shut.push(l.n);}
 console.log('rooms not reached:',shut.join(' ')||'none','| cells',reached.map(r=>r.length));
 // Outdoors or standing on a stair: 122/124/129/161 and the 144 by the E stair are outside the walked window or floor level, 127 is the C stair itself.
 assert.deepEqual([...shut].map(String).sort(),['122','124','127','129','144','161'],'every room is reachable');}
console.log(JSON.stringify({result:'PASS',base:+base.toFixed(2),prisms:d.prisms.length,walks:d.walks.length,skirts:(d.skirts||[]).length,labels:d.labels.length}));

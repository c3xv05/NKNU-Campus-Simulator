// Walkable 綜合館（特教大樓＋愛閱館）and 活動中心 (user 2026-12-31): every named space is reached on foot, storeys never cut into each other.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHepingWorld} from '../heping-world.js';
import {createRoomsSurface} from '../heping-rooms.js';
import {ringDistance} from '../planar.js';
import {buildRoomIndex,searchRooms,roomSpot} from '../room-search.js';

const read=p=>JSON.parse(readFileSync(new URL('../campuses/heping/'+p,import.meta.url)));
const data=read('campus.json'),only=process.argv[2],STEP=.2,C=Math.cos(-Math.PI/9),S=Math.sin(-Math.PI/9);
const W=(u,v)=>[u*C-v*S,u*S+v*C],G=(x,z)=>[x*C+z*S,-x*S+z*C];
const CASES=[['179221837',[-86,20],['B1','1F','2F','3F','4F']],['179221838',[-96,43],['B1','1F','2F','3F','4F','5F','6F','7F','8F','9F']]].filter(c=>!only||c[0]===only);
const surfaces=CASES.map(([osm])=>createRoomsSurface(read(`buildings/${osm}/interior.json`))),world=createHepingWorld(data,surfaces);

const edge=(x,z,r)=>Math.min(...r.map((a,i)=>{const b=r[(i+1)%r.length],dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));return Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz);}));
CASES.forEach(([osm,start,labels],n)=>{
 const d=read(`buildings/${osm}/interior.json`),surf=surfaces[n];
 assert.deepEqual(d.floors.map(f=>f.label),labels);
 // 1. Flood of small steps from the campus ground, and from every lift landing (5F lift lobby of 活動中心 has no stair on the sheet).
 const box=[1e9,1e9,-1e9,-1e9];for(const o of d.outline)for(const p of o){const[u,v]=G(...p);box[0]=Math.min(box[0],u-4);box[1]=Math.min(box[1],v-4);box[2]=Math.max(box[2],u+4);box[3]=Math.max(box[3],v+4);}
 const seen=new Map(),stack=[],at=(i,j)=>[start[0]+i*STEP,start[1]+j*STEP],push=(i,j,y)=>{const k=i+','+j,l=seen.get(k);if(l?.some(q=>Math.abs(q-y)<.12))return;l?l.push(y):seen.set(k,[y]);stack.push([i,j,y]);};
 const h0=world.supportAt(...W(...start),0);assert.equal(h0,0,'starts on the campus ground');push(0,0,h0);
 const flood=()=>{while(stack.length){const[i,j,y]=stack.pop();for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]]){const[u,v]=at(i+a,j+b);if(u<box[0]||u>box[2]||v<box[1]||v>box[3])continue;
  const[x,z]=W(u,v),h=world.supportAt(x,z,y);if(h===null||Math.abs(h-y)>.75||world.blocked(x,z,.28,h,false))continue;push(i+a,j+b,h);}}};
 const reached=(x,z,y,r=1.2)=>{const[u,v]=G(x,z),i=Math.round((u-start[0])/STEP),j=Math.round((v-start[1])/STEP),m=Math.ceil(r/STEP);for(let a=-m;a<=m;a++)for(let b=-m;b<=m;b++)if(seen.get((i+a)+','+(j+b))?.some(q=>Math.abs(q-y)<.5))return true;return false;};
 flood();
 const byLiftOnly=d.rooms.filter(r=>!reached(...r.at,r.y)).map(r=>r.f+' '+r.n);
 for(const b of surf.liftSurfaces){assert.deepEqual(b.floors.map(f=>f.label),labels,'the lifts stop on every floor');
  for(const f of b.floors){const o=b.elevators.cars[0].opening,[u,v]=G(...b.frame.toWorld(o[0]-.8,(o[1]+o[3])/2)),i=Math.round((u-start[0])/STEP),j=Math.round((v-start[1])/STEP),p=W(...at(i,j)),h=world.supportAt(...p,f.level);
   assert(Math.abs(h-f.level)<.1&&!world.blocked(...p,.28,h,false),`${f.label} lift landing is free`);push(i,j,h);}}
 flood();
 assert.deepEqual(d.rooms.filter(r=>!reached(...r.at,r.y)).map(r=>r.f+' '+r.n),[],`${osm}: every named space is reached`);
 if(osm==='179221838')assert.deepEqual(byLiftOnly.sort(),['5F 廁所','5F 弧形空間'],'all but the 5F lift lobby is reached by stairs too');
 // 2. Nobody walks into a shaft, and nobody ends up in the air: every reached spot above ground lies on a drawn surface of this building.
 for(const b of surf.liftSurfaces)for(const c of b.elevators.cars){const p=b.frame.toWorld((c.shaft[0]+c.shaft[2])/2,(c.shaft[1]+c.shaft[3])/2);for(const f of b.floors)assert(!reached(...p,f.level,.3),'closed lift doors keep walkers out of the shaft');}
 // 3. Floor containment: walls, columns and sanitary ware of one storey never pass through the floor of another.
 for(const p of d.groups[0].prisms){if(!['inner','white','column'].includes(p.m)||p.h)continue;const f0=p.f,r=f0?[]:p.p[0],spots=f0?Array.from({length:f0.length/6},(_,o)=>[0,1].map(k=>(f0[o*6+k]+f0[o*6+2+k]+f0[o*6+4+k])/3)):[[0,1].map(k=>r.reduce((s,q)=>s+q[k],0)/r.length)];
  const own=d.floors.find(f=>f.zones.some(q=>Math.abs(q.l-p.y0)<.13));   // rooms of one storey may lie a few steps apart (stage)
  for(const[x,z]of spots)if(f0||ringDistance(x,z,p.p[0])===0)for(const f of d.floors)for(const q of f.zones)if(f!==own&&p.y0<q.l-.25&&p.y1>q.l+.05&&ringDistance(x,z,q.p[0])===0&&edge(x,z,q.p[0])>.35&&!q.p.slice(1).some(o=>ringDistance(x,z,o)<.35))assert.fail(`${osm}: ${p.m} ${p.y0}–${p.y1} passes the ${f.label} floor at ${G(x,z).map(v=>v.toFixed(1))}`);}
 // 4. Storey labels, and scooters stay outside.
 for(const r of d.rooms){const a=surf.floorAt(...r.at,r.y+.02);if(!/平臺|花園|舞台上|露臺|露天/.test(r.n))assert(a&&a.label===r.f,`${r.f} ${r.n}: badge says ${a?.label}`);}
 assert(world.blocked(...d.rooms.find(r=>r.f==='1F').at,.5,.9,true),'no riding indoors');
 // 4b. Furniture and theatre seats (2026-12-31): every piece stands on the floor or row it belongs to and ends below the ceiling over it.
 const{transform:t,sets}=d.furniture,HUNG=new Set(['board','whiteboard','bulletin','screen','roller','projector','clock']),lids=d.groups[0].prisms.filter(p=>['ceiling','tread'].includes(p.m)).map(p=>({p,xs:p.p[0].map(q=>q[0]),zs:p.p[0].map(q=>q[1])})).map(q=>({...q,b:[Math.min(...q.xs),Math.min(...q.zs),Math.max(...q.xs),Math.max(...q.zs)]}));let pieces=0;
 assert(Math.abs(Math.hypot(t.a,t.b)-(osm==='179221837'?37/37.56:1))<1e-4,'furniture frame is not stretched');   // 綜合館: heping_outer.COMPLEX
 for(const s of sets)for(const[k,u,v,,,,h,z]of s.items){const x=t.a*u-t.b*v+t.tx,w=t.b*u+t.a*v+t.tz,y=s.y+z;pieces++;
  if(!HUNG.has(k)){const g=surf.supportAt(x,w,y);assert(g!==null&&Math.abs(g-y)<.06,`${s.f} ${k} at ${u}, ${v} hangs in the air or stands in the floor (${g} / ${y})`);}
  for(const{p,b}of lids)if(p.y0>y+.05&&p.y0<y+h&&x>b[0]&&x<b[2]&&w>b[1]&&w<b[3]&&ringDistance(x,w,p.p[0])===0&&!p.p.slice(1).some(o=>ringDistance(x,w,o)===0))assert.fail(`${s.f} ${k} at ${u}, ${v} reaches through the ceiling`);}
 assert(pieces>800);if(osm==='179221838')for(const[f,n]of[['2F',500],['3F',400]])assert(sets.find(s=>s.f===f).items.filter(i=>/^theatre/.test(i[0])).length>n-100,f+' seats of the hall');
});
// Map travel puts the player before an entrance; going straight on leads inside (user 2026-12-31).
for(const id of ['179221837','179221841','179221838']){
 if(only&&only!=='179221838'&&id==='179221838'||only==='179221838'&&id!==only)continue;
 const pl=data.places.find(p=>p.id===id),at={x:pl.position[0],y:0,z:pl.position[1]},s=surfaces.find(q=>(q.osms||[q.osm]).map(String).includes(id)||String(q.osm)===id);
 for(let i=0;i<160;i++)world.move(at,-Math.sin(pl.heading)*.1,-Math.cos(pl.heading)*.1,.3,false);
 assert(at.y>.5&&world.containsIndoor(at.x,at.z,at.y),`${pl.name}: straight in from the arrival, got ${JSON.stringify(at)}`);
}
// Outdoors nobody is refused over a basement that reaches further out than the building (user 2027-01-01: stuck at the road beside 活動中心).
for(const s of surfaces){const o=read(`buildings/${s.osm}/interior.json`).outline.flat().map(p=>G(...p)),us=o.map(p=>p[0]),vs=o.map(p=>p[1]);
 for(let u=Math.min(...us)-4;u<Math.max(...us)+4;u+=.15)for(let v=Math.min(...vs)-4;v<Math.max(...vs)+4;v+=.15){const[x,z]=W(u,v),h=s.supportAt(x,z,0);if(h!==null&&h<-.1&&!s.contains(x,z)&&world.inCampus(x,z)&&!world.containsIndoor(x,z))assert(world.supportAt(x,z,0)>-.1,`open ground at ${u.toFixed(1)}, ${v.toFixed(1)} beside ${s.osm}`);}}
if(!only||only==='179221838')for(const riding of [false,true])for(const[a,c]of[[[-95.3,34],[-95.3,46]],[[-110,34],[-110,46]],[[-80,34],[-80,46]],[[-62,45],[-72,45]],[[-62,70],[-72,70]]]){
 const p0=W(...a),p1=W(...c),p={x:p0[0],y:0,z:p0[1]},n=Math.ceil(Math.hypot(p1[0]-p0[0],p1[1]-p0[1])/.07);for(let i=0;i<n;i++)world.move(p,(p1[0]-p0[0])/n,(p1[1]-p0[1])/n,riding?.8:.3,riding);
 assert(Math.hypot(p.x-p1[0],p.z-p1[1])<.3,`${riding?'ride':'walk'} from the road at ${a} to 活動中心`);}
// 綜合館 stands with 愛閱館 (電算中心 on the sheet) at the west end, 特教大樓 at the east end (user 2026-12-31).
{const cx=n=>{const r=data.buildings.find(b=>b.name===n).ring;return r.reduce((a,p)=>a+p[0],0)/r.length;};assert(cx('愛閱館')<cx('特教大樓')-15);}
// B1 and 1F of 綜合館 follow the newer sheets (user 2027-01-01); the plant room and the workshop without a drawn door stay closed.
if(!only||only==='179221837'){const d=read('buildings/179221837/interior.json'),names=f=>d.rooms.filter(r=>r.f===f).map(r=>r.n);
 for(const n of ['7110','7111','7112','7113','7114','7115','7116'])assert(names('1F').some(q=>q.startsWith(n)),n);
 assert(names('1F').includes('愛閱創意廳')&&names('B1').some(q=>q.includes('愛閱共享廳')));assert(!names('B1').some(q=>/7003-1|機械|維修/.test(q)));}
// 5. Room search.
const adapter={places:data.buildings,buildings:data.buildings,planInteriors:{},rooms:surfaces},index=buildRoomIndex(adapter,{platformHeight:()=>0,height:()=>0});
for(const[osm,q]of[['179221837','特教'],['179221837','愛閱館 B1'],['179221838','禮堂'],['179221838','活動中心 9F'],['179221838','空中花園']]){if(only&&only!==osm)continue;const hit=searchRooms(index,q)[0];assert(hit,q);assert(roomSpot(hit),`${q}: ${hit.title} has a place to stand`);}
for(const e of index)assert(roomSpot(e),`${e.building} ${e.floor} ${e.title}: a place to stand`);
console.log(`PASS: Heping rooms ${CASES.map(c=>c[0]).join(', ')} (${index.length} spaces reached, lifts, floor containment, room search)`);

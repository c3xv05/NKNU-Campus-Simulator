import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHepingWorld} from '../heping-world.js';
import {createPlanSurface} from '../buildings/zhili/interior.js';
import {buildRoomIndex,searchRooms,roomSpot} from '../room-search.js';

const data=JSON.parse(readFileSync(new URL('../campuses/heping/campus.json',import.meta.url)));
const OSMS=[179221556,179221553,179221555];
const adapter={places:data.buildings,buildings:data.buildings,planInteriors:{}};
const terrain={platformHeight:()=>0,height:()=>0};
for(const osm of OSMS){
 const intData=JSON.parse(readFileSync(new URL(`../campuses/heping/buildings/${osm}/interior.json`,import.meta.url)));
 // Mark exits open just like addZhiliInterior does at runtime
 for(const fl of intData.floors)for(const e of fl.exits)e.open=Boolean(e.forceOpen);
 adapter.planInteriors[osm]=intData;
}
const surfaces=OSMS.map(osm=>createPlanSurface(adapter,terrain,osm));
assert.equal(surfaces.length,3);
const world=createHepingWorld(data,surfaces);

// 1. Floor containment rule: no furniture box may protrude outside [0, floorHeight - slab]
for(const osm of OSMS){
 const d=adapter.planInteriors[osm],H=d.floorHeight,slab=d.slab||.2;
 for(const fl of d.floors){
  for(const f of fl.furniture||[]){
   assert(f.y[0]>=0&&f.y[1]<=H-slab+1e-6,`${osm} ${fl.key} furniture y=${f.y} violates floor containment`);
  }
 }
}

// 2. Walk everywhere. A flood of small steps starts on the roundabout's walk and must reach every floor and every named room on foot
// (passages, steps, ramps, both stairs, tower toilets, bridges); room spots are the anchors used by the room search.
const C=Math.cos(-Math.PI/9),S=Math.sin(-Math.PI/9),toWorld=(u,v)=>[u*C-v*S,u*S+v*C],STEP=.2;   // a 0.9 m door leaves 0.3 m for the walker's centre
const start=toWorld(-60,-58.4),seen=new Map(),at=(i,j)=>[start[0]+(i*C-j*S)*STEP,start[1]+(i*S+j*C)*STEP];
const near=(x,z)=>{const u=x*C+z*S,v=-x*S+z*C;return u>-99&&u<-8&&v>-118&&v<0;};
{
 const stack=[[0,0,world.supportAt(start[0],start[1],0)]];seen.set('0,0',[stack[0][2]]);
 while(stack.length){
  const[i,j,y]=stack.pop();
  for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]]){
   const k=(i+a)+','+(j+b),[x,z]=at(i+a,j+b);if(!near(x,z))continue;
   const h=world.supportAt(x,z,y);if(h===null||Math.abs(h-y)>.75)continue;
   const levels=seen.get(k);if(levels?.some(q=>Math.abs(q-h)<.12))continue;
   if(world.blocked(x,z,.28,h,false))continue;
   levels?levels.push(h):seen.set(k,[h]);stack.push([i+a,j+b,h]);
  }
 }
}
const reached=(x,z,y,r=1.3)=>{const dx=x-start[0],dz=z-start[1],i=Math.round((dx*C+dz*S)/STEP),j=Math.round((-dx*S+dz*C)/STEP),n=Math.ceil(r/STEP);
 for(let a=-n;a<=n;a++)for(let b=-n;b<=n;b++)if(Math.hypot(a,b)*STEP<=r&&seen.get((i+a)+','+(j+b))?.some(q=>Math.abs(q-y)<1.2))return true;return false;};
// An anchor may lie on a table: then a reached spot within 4 m must see it (no wall, window sill or shut door between).
const visible=(osm,fl,s)=>{const t=adapter.planInteriors[osm].transform,n=t.a*t.a+t.b*t.b,D=(x,z)=>[(t.a*(x-t.tx)+t.b*(z-t.tz))/n,(-t.b*(x-t.tx)+t.a*(z-t.tz))/n],a=D(...s.anchor),solid=[...fl.walls,...(fl.sills||[]).map(q=>q.rect),...(fl.fireDoors||[])];
 const dx=s.anchor[0]-start[0],dz=s.anchor[1]-start[1],i=Math.round((dx*C+dz*S)/STEP),j=Math.round((-dx*S+dz*C)/STEP),m=Math.ceil(4/STEP);
 for(let u=-m;u<=m;u++)for(let v=-m;v<=m;v++){if(!seen.get((i+u)+','+(j+v))?.some(q=>Math.abs(q-fl.level)<1.2))continue;const p=D(...at(i+u,j+v));let ok=true;for(let k=0;k<=40&&ok;k++){const x=p[0]+(a[0]-p[0])*k/40,y=p[1]+(a[1]-p[1])*k/40;if(solid.some(r=>x>=r[0]&&x<=r[2]&&y>=r[1]&&y<=r[3]))ok=false;}if(ok)return true;}
 return false;};
const missing=[];
for(const osm of OSMS)for(const fl of [...adapter.planInteriors[osm].floors,...(adapter.planInteriors[osm].upperFloors||[])])for(const s of fl.spaces||[]){
 if(!/空橋(屋頂)?（往圖書館）$/.test(s.name)&&!s.name.endsWith('管道間')&&!visible(osm,fl,s))missing.push(`${osm} ${fl.label} ${s.name}`);
}
if(process.env.LIST){console.log(missing.join('\n'));console.log('cells',seen.size);if(process.env.DUMP){const{writeFileSync}=await import('node:fs');writeFileSync(process.env.DUMP,JSON.stringify([...seen].flatMap(([k,l])=>{const[i,j]=k.split(',').map(Number),p=at(i,j);return l.map(y=>[p[0],p[1],y]);})));}}
assert.deepEqual(missing,[],'every named room is reachable on foot');

// 3. The passages stay at ground level, and the library bridge is closed at both ends on every level (user 2026-12-25).
const tf=osm=>{const t=adapter.planInteriors[osm].transform;return(x,y)=>[t.a*x-t.b*y+t.tx,t.b*x+t.a*y+t.tz];},admW=tf(179221556);
for(const[u,v]of[[-62,-58.4],[-50,-58.4],[-31,-58.4],[-15,-62],[-78,-81],[-81,-90],[-78,-22]]){const[x,z]=toWorld(u,v);assert(reached(x,z,0,.6),`passage / walk at ${u},${v}`);}
for(const key of ['B1','1F','2F','3F','4F']){const y=adapter.planInteriors[179221556].floors.find(f=>f.key===key).level,[x,z]=admW(0,-32),[a,b]=admW(0,32);
 assert(!reached(x,z,y,.8),`${key} library bridge is shut at both ends`);assert(reached(a,b,y,.8),`${key} education bridge is open`);}

// 3b. Measured on the school's completion photos: parapet tops, passage lintels, windows on the bridges, an open walk on their roof.
for(const[osm,top,lintel]of[[179221556,41,6.8],[179221553,21.5,6.5],[179221555,21.5,6.5]]){const d=adapter.planInteriors[osm];
 assert(Math.abs(d.roofLevel+d.parapet-top)<.01,`${osm} parapet top`);assert(d.site.boxes.some(b=>b.y[0]===lintel&&b.r[2]-b.r[0]>9&&b.r[3]-b.r[1]>9),`${osm} passage lintel`);
 for(const fl of d.floors)for(const w of fl.windows)if(!w.inner)assert(w.head<=(fl.ceilingHeight??d.finish.ceilingHeight)||fl.key==='B1',`${osm} ${fl.key} window head under the ceiling`);}
for(const fl of adapter.planInteriors[179221556].floors){const n=fl.windows.filter(w=>Math.abs(w.a[1])>21).length;assert.equal(n,['B1','1F','2F','3F'].includes(fl.key)?48:0,`${fl.key} bridge windows`);}

// 4. Lifts: 行政大樓 serves B1–10F, 圖書館 B1–5F.
assert.deepEqual(surfaces[0].elevators.labels,adapter.planInteriors[179221556].floors.map(f=>f.label));assert(surfaces[1].elevators);

// 5. Room search finds key rooms with walkable spots.
const rooms=buildRoomIndex(adapter,terrain);
assert(rooms.length>=170,`Expected >=170 Heping rooms, got ${rooms.length}`);
for(const q of ['校長室','總務長室','0603','0701','01001','國際會議廳','圖書館 3F','教育 1105','1401']){
 const hits=searchRooms(rooms,q,{x:-48,z:-45});
 assert(hits.length>0,`Room search failed for "${q}"`);
 assert(roomSpot(hits[0]),`No walkable spot for "${q}" (${hits[0].title})`);
}

console.log(`PASS: Heping 3 roundabout interiors (${rooms.length} searchable rooms, all reached on foot), passages, bridges, lifts, floor containment`);

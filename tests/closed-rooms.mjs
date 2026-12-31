// Rooms behind permanently closed doors (user 2026-12-27, scripts/close_rooms.py): not offered by 找教室, opaque windows, nothing drawn inside,
// and the marked areas never cover a place that can be walked to.
import assert from 'node:assert/strict';import fs from 'node:fs';
import {createTerrain} from '../terrain.js';
import {createZhiliSurface,createPlanSurface,ZHILI_OSM,SWALLOW_OSM} from '../buildings/zhili/interior.js';
import {ringDistance} from '../planar.js';
import {buildRoomIndex,findRoom} from '../room-search.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url))),c=read('data/campus.json');
const terrain=createTerrain(read('data/elevation.json'),[...c.places,...c.buildings,...c.courts,...c.water],{levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection});
const zhili=read('buildings/zhili/interior.json'),swallow=read('buildings/swallow-restaurant/interior.json'),gauss=read('buildings/gauss/interior.json'),GAUSS_OSM=444867692;
c.planInteriors={[ZHILI_OSM]:zhili,[SWALLOW_OSM]:swallow,[GAUSS_OSM]:gauss};
const index=buildRoomIndex(c,terrain),floor=(d,l)=>[...d.floors,...(d.upperFloors||[])].find(f=>f.label===l);
const titles=(osm,l)=>index.filter(e=>e.osm===osm&&e.floor===l).map(e=>e.title);

for(const[l,names]of Object.entries({B1:['B01','B02','B03','B04','B06','B07'],'1F':['104','113-1','113-2','114','117','營繕組'],'2F':['208','214']}))
 for(const n of names){assert(floor(zhili,l).spaces.some(s=>s.closed&&s.name.startsWith(n)),`${l} ${n} is marked closed`);assert(!titles(ZHILI_OSM,l).some(t=>t.startsWith(n)),`${l} ${n} is not in the room search`);}
assert.deepEqual(titles(SWALLOW_OSM,'B1'),[],'the whole 歸燕食巢 B1 is behind closed doors');
for(const[l,n]of[['1F','108'],['2F','207'],['3F','307'],['4F','407']])assert(!titles(SWALLOW_OSM,l).some(t=>t.startsWith(n)),l+' storeroom '+n);
for(const n of['112','101','103','108'])assert(titles(ZHILI_OSM,'1F').some(t=>t.startsWith(n)),'open room '+n+' stays searchable');
// 高斯 (user 2026-12-30): plant rooms, stores, research laboratories and the staff lounge are shut; the rooms students use and the professors' 研究室 stay open.
for(const[l,open,shut]of[['B1',['B10'],['B1 ','B2','B3','B4','B5','B6','B7','B8','B9','B11','器材室','儲藏間']],['1F',['101','103','104','105','106','107','108','109','110'],['102','儲藏間']],['2F',['201','202','203','204','206','207'],['205']],
 ['3F',['301','304','305'],['302','303','306','氦氣回收室']],['4F',['402','403','404','405','406','407','408','409','410','411'],['401']],['5F',['501','502','503','505','506'],['504','507','儲藏室']],['6F',['602','609','616','618'],['601','619']],['7F',['702','709','716','718'],['701','719']]]){
 const t=titles(GAUSS_OSM,l);for(const n of open)assert(t.some(q=>q.startsWith(n)),`高斯 ${l} ${n} stays searchable`);for(const n of shut)assert(!t.some(q=>q.startsWith(n)),`高斯 ${l} ${n} is not in the room search`);}
for(const f of gauss.floors)for(const w of f.windows)assert.equal(Boolean(w.opaque),[.35,-.35].some(s=>f.closedRooms.some(r=>ringDistance((w.a[0]+w.b[0])/2+w.normal[0]*s,(w.a[1]+w.b[1])/2+w.normal[1]*s,r.ring)<.06)),`高斯 ${f.label} window ${w.a}`);
assert(index.every(e=>findRoom(index,e.id)),'ids still resolve');

// every window of a closed room is opaque, every other window stays clear
for(const l of['1F','2F']){const f=floor(zhili,l),near=w=>[.35,-.35].some(s=>f.closedRooms.some(r=>ringDistance((w.a[0]+w.b[0])/2+w.normal[0]*s,(w.a[1]+w.b[1])/2+w.normal[1]*s,r.ring)===0));
 assert(f.windows.some(w=>w.opaque&&w.inner)&&f.windows.some(w=>w.opaque&&!w.inner),l+': corridor and outer windows');
 for(const w of f.windows)assert.equal(Boolean(w.opaque),near(w),`${l} window ${w.a}`);}
for(const d of[zhili,swallow])for(const f of[...d.floors,...(d.upperFloors||[])])if(f.doorLeaves?.length)assert.equal(f.leafStyles.length,f.doorLeaves.length,f.label+': one style per leaf');

// flood from the corridors: no reachable spot lies in a closed room
const s=createZhiliSurface(c,terrain,ZHILI_OSM),st=.25;
for(const[l,at]of[['1F','門廳'],['2F','走廊'],['B1','門廳']]){const f=floor(zhili,l),a=f.spaces.find(q=>q.name.includes(at)&&q.anchor&&!q.closed);assert(a,l+' start');
 const y=s.base+f.level,seen=new Set(),q=[[Math.round(a.anchor[0]/st),Math.round(a.anchor[1]/st),y]];let n=0;
 while(q.length){const[i,j,h]=q.pop(),k=i+','+j;if(seen.has(k))continue;seen.add(k);const x=i*st,z=j*st,g=s.supportAt(x,z,h+.45);if(g===null||g===undefined||Math.abs(g-h)>.5||s.blocked(x,z,.25,g,false))continue;n++;
  if(Math.abs(g-y)<.3){const p=s.frame.toDrawing(x,z);for(const r of f.closedRooms)assert(ringDistance(p[0],p[1],r.ring)>0,`${l} ${r.name} covers a reachable place ${p.map(v=>v.toFixed(1))}`);}
  for(const[u,v]of[[1,0],[-1,0],[0,1],[0,-1]])q.push([i+u,j+v,g]);}
 assert(n>1000,`${l} flood covers the floor (${n})`);}
// 寰宇 (user 2026-12-30): rooms students do not enter have a leaf in every door, opaque windows, a plate with the number only, and are not offered by 找教室.
{const h=read('buildings/huanyu/interior.json'),H=444867694;c.planInteriors={[H]:h};const surf=createPlanSurface(c,terrain,H),rooms=buildRoomIndex(c,terrain).filter(e=>e.osm===H);
 for(const l of ['1F','2F','3F','4F','5F','6F']){const f=floor(h,l),shut=new Set(f.spaces.filter(s=>s.closed).map(s=>s.num)),y=surf.base+f.level;assert(shut.size>=6&&f.closedRooms.length===shut.size,l+' closed rooms');
  assert.equal(f.leafStyles.length,f.doorLeaves.length);assert(!rooms.some(e=>e.floor===l&&shut.has(e.num)),l+' search');
  for(const s of f.spaces)if(s.num&&!['toilet','stair'].includes(s.type))assert(f.doors.some(d=>d.name===s.num),`${l} ${s.num} has a door with its number`);
  for(const d of f.doors){if(!/^\d/.test(d.name))continue;assert(d.label.startsWith(d.name));assert.equal(Boolean(d.closed),shut.has(d.name));if(d.closed)assert.equal(d.label,d.name,'number only');
   if(d.closed){const[a,b]=d.line;for(let t=.05;t<1;t+=.1)assert(surf.blocked(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,.25,y+.05,false),`${l} ${d.name} is shut`);}}
  for(const w of f.windows){const n=[.35,-.35].some(s=>f.closedRooms.some(r=>ringDistance((w.a[0]+w.b[0])/2+w.normal[0]*s,(w.a[1]+w.b[1])/2+w.normal[1]*s,r.ring)===0));if(w.opaque||n)assert(w.opaque,`${l} window ${w.a}`);}
  const at=f.spaces.find(s=>s.type==='corridor').anchor,seen=new Set(),q=[[Math.round(at[0]/st),Math.round(at[1]/st),y]];
  while(q.length){const[i,j,g0]=q.pop(),k=i+','+j;if(seen.has(k))continue;seen.add(k);const x=i*st,z=j*st,g=surf.supportAt(x,z,g0+.45);if(g===null||g===undefined||Math.abs(g-y)>.5||surf.blocked(x,z,.25,g,false))continue;
   const p=surf.frame.toDrawing(x,z);for(const r of f.closedRooms)assert(ringDistance(p[0],p[1],r.ring)>0,`${l} ${r.name} can be entered at ${p.map(v=>v.toFixed(1))}`);
   for(const[u,v]of[[1,0],[-1,0],[0,1],[0,-1]])q.push([i+u,j+v,g]);}
  // the open rooms are still all reachable
  for(const s of f.spaces)if(!s.closed&&s.num&&s.num!=='101'){const p=[Math.round(s.anchor[0]/st),Math.round(s.anchor[1]/st)];let ok=false;for(let u=-7;u<8;u++)for(let v=-7;v<8;v++)ok||=seen.has((p[0]+u)+','+(p[1]+v))&&!surf.blocked((p[0]+u)*st,(p[1]+v)*st,.25,y,false);assert(ok,`${l} ${s.name} stays open`);}}
 assert(floor(h,'3F').doors.some(d=>d.name==='302'));}
console.log('Closed rooms passed: search, opaque windows, unreachable, door styles.');

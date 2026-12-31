// Rooms that could not be walked into (2026-12-27): doorways half covered by a wall, furniture across an entrance, a raised floor without a
// threshold, and 找教室 setting people down between two desks. From the arrival spot one must get out onto a large floor.
import assert from 'node:assert/strict';
import{readFileSync}from'node:fs';
import{createTerrain}from'../terrain.js';
import{PLAN_OSMS}from'../buildings/zhili/interior.js';
import{buildRoomIndex,roomSpot}from'../room-search.js';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url))),campus=read('data/campus.json');
const files={444867693:'zhili',444867692:'gauss',444867694:'huanyu',381732645:'swallow-restaurant',444867696:'bio-a',444867695:'bio-b'};
campus.planInteriors={};for(const o of PLAN_OSMS)campus.planInteriors[o]=read(`buildings/${files[o]}/interior.json`);
campus.technologyInterior=read('buildings/technology/interior.json');
const terrain=createTerrain(read('data/elevation.json'),[...campus.places,...campus.buildings,...campus.courts,...campus.water],{levelLink:campus.levelLink,courtyard:campus.courtyard,bioConnection:campus.bioConnection});
const index=buildRoomIndex(campus,terrain),ST=.16,NEED=Math.round(60/ST/ST);
// Everything a walking person (radius .25) reaches, up to 60 m2 and always further out first.
function area(s,p){
 const seen=new Set(),queue=[[0,0,p.y]];seen.add('0,0,'+Math.round(p.y/.3));
 for(let n=0;n<queue.length&&seen.size<NEED;n++){const[i,j,h]=queue[n];
  for(const[u,v]of[[1,0],[-1,0],[0,1],[0,-1]]){const x=p.x+(i+u)*ST,z=p.z+(j+v)*ST,g=s.supportAt(x,z,h+.45);if(g===null||Math.abs(g-h)>.5||s.blocked(x,z,.25,g,false))continue;
   const k=`${i+u},${j+v},${Math.round(g/.3)}`;if(!seen.has(k)){seen.add(k);queue.push([i+u,j+v,g]);}}}
 return seen.size*ST*ST;
}
const ROOMS={381961846:['1F 129','2F 204','2F 214','3F 323','3F 324','5F 502','5F 523'],444867695:['1F B101','1F B102','2F B202','3F B301','3F B302','3F B303'],444867692:['2F 202','3F 304','4F 403'],444867694:['3F 308','3F 312']};
let n=0;for(const[osm,rooms]of Object.entries(ROOMS))for(const r of rooms){
 const found=index.filter(e=>String(e.osm)===osm&&(e.floor+' '+e.title).split(' ').slice(0,2).join(' ')===r);assert(found.length,'missing '+r);
 for(const e of found){const p=roomSpot(e);assert(p,'no spot '+r);const a=area(e.surface,p);assert(a>=59,`${e.building} ${r}: only ${a.toFixed(1)} m2 within reach`);n++;}
}
// 214 / 323 stand on the raised rear floor (+1.28 m), never underneath it.
for(const[r,flat]of[['214','204'],['323','324']]){const room=n=>index.find(q=>q.osm===381961846&&q.num===n),up=roomSpot(room(r)).y-room(flat).floorY;assert(up>1.2&&up<1.4,`${r} stands ${up.toFixed(2)} m above its storey`);}
console.log(`Reach passed: ${n} rooms`);

// Room search: an index of the named spaces in every walkable interior (致理、高斯、寰宇、歸燕食巢、圖資、霽遠),
// built from the same interior data the renderer uses, so no extra files are fetched.
// Each entry knows its floor height and a walkable spot near its anchor for teleporting or guiding.
import {PLAN_OSMS,createPlanSurface} from './buildings/zhili/interior.js';
import {LIBRARY_OSM,createLibrarySurface} from './buildings/library/interior.js';
import {TECHNOLOGY_OSM,createTechnologySurface,technologyData} from './buildings/technology/interior.js';
import {DORM_OSM,createDormSurface,dormLabels} from './buildings/swallow-dorm/interior.js';
import {JIYUAN_OSM,createJiyuanSurface} from './buildings/foresight/surface.js';

// Short names people type; the first alias is shown in results.
const ALIASES={
 444867693:['致理','致理大樓','致理樓'],
 444867692:['高斯','高斯大樓','物理系館','物理'],
 444867694:['寰宇','寰宇大樓','化學系館','化學'],
 381732645:['歸燕食巢','歸燕','食巢','餐廳','學餐'],
 444867696:['生科A','生科A館','生物科技館','生技','生科'],
 444867695:['生科B','生科B館','生物教學大樓','生科'],
 [LIBRARY_OSM]:['圖資','圖資大樓','圖書館'],
 [TECHNOLOGY_OSM]:['科技','科技大樓','工教大樓','工教'],
 [DORM_OSM]:['燕窩','燕窩宿舍','宿舍'],
 [JIYUAN_OSM]:['霽遠','霽遠樓','宿舍'],
 179221556:['行政','行政大樓'],
 179221553:['圖書館','和平圖書館'],
 179221555:['教育','教育大樓'],
 179221837:['特教','特教大樓','綜合館'],
 179221841:['愛閱館','愛閱','綜合館'],
 179221838:['活動中心','活中'],
};
// A void has no floor and Zhili's 2F plaza belongs to the courtyard, so nobody can be sent there (2026-12-30).
const SKIP_TYPES=new Set(['garage','void','plaza']);
// The same room under a second name on the next floor: found by both names, listed once.
const SAME_ROOM={'444867693:1F:理學院階梯教室':'B05'};
const norm=s=>String(s??'').toLowerCase().replace(/[\s·・\-_／/]+/g,'');

export function buildRoomIndex(campus,terrain){
 const entries=[],seen=new Set(),all=[...campus.places,...campus.buildings];
 const nameOf=osm=>all.find(b=>b.osm===osm)?.name??ALIASES[osm]?.[0]??String(osm);
 function add(e){let key=e.osm+':'+e.floor+':'+(e.num||e.name);if(seen.has(key))key+='@'+Math.round(e.x)+','+Math.round(e.z);if(seen.has(key))return;seen.add(key);e.id=key;entries.push(e);}
 const planOsms=[...new Set([...PLAN_OSMS,...Object.keys(campus.planInteriors||{}).map(Number).filter(n=>Number.isFinite(n)&&n!==LIBRARY_OSM&&n!==JIYUAN_OSM&&n!==DORM_OSM&&n!==TECHNOLOGY_OSM)])];
 for(const osm of planOsms){
  const data=campus.planInteriors?.[osm],surface=createPlanSurface(campus,terrain,osm);if(!data||!surface)continue;
  for(const fl of surface.floors){
   if(!fl.spaces)continue;
   for(const s of fl.spaces){
    if(!s.anchor||s.closed||SKIP_TYPES.has(s.type)||SAME_ROOM[osm+':'+fl.label+':'+s.name])continue;   // closed: behind a permanently shut door (scripts/close_rooms.py)
    add({osm,building:nameOf(osm),floor:fl.label,num:s.num??null,name:s.name,type:s.type,x:s.anchor[0],z:s.anchor[1],floorY:fl.y,surface});
   }
  }
 }
 for(const[LIB,library,libSurface]of[[LIBRARY_OSM,campus.libraryInterior,createLibrarySurface(campus,terrain)],[TECHNOLOGY_OSM,technologyData(campus),createTechnologySurface(campus,terrain)]]){
  if(!library||!libSurface)continue;
  // Labels carry their height above the storey (2.6 m); the storey is the one whose level is just below.
  const floors=[...library.floors].sort((a,b)=>a.level-b.level);
  for(const l of library.labels||[]){
   const fl=floors.filter(f=>f.level<=l.y-1).pop()??floors[0];
   const up=LIB===TECHNOLOGY_OSM?Math.max(0,l.y-fl.level-2.45):0;   // rooms on a raised floor (214 / 323) are entered on it, not under it
   add({osm:LIB,building:nameOf(LIB),floor:fl.label,num:l.n,name:l.t?l.n+' '+l.t:l.n,type:'room',x:l.at[0],z:l.at[1],floorY:libSurface.base+fl.level+up,surface:libSurface});
  }
 }
 const dorm=campus.dormInterior,dormSurface=createDormSurface(campus,terrain);
 if(dorm&&dormSurface)for(const l of dormLabels(dorm)){const isNum=/^\d+$/.test(l.n);add({osm:DORM_OSM,building:nameOf(DORM_OSM),floor:l.floor.label,num:isNum?l.n:null,name:l.n,type:'room',x:l.at[0],z:l.at[1],floorY:dormSurface.base+l.floor.level,surface:dormSurface});}
 for(const s of campus.rooms||[])for(const r of s.rooms)add({osm:r.osm,building:nameOf(r.osm),floor:r.f,num:null,name:r.n,type:'room',x:r.at[0],z:r.at[1],floorY:r.y,surface:s});   // 和平 綜合館、活動中心 (heping-rooms.js)
 const jiyuan=createJiyuanSurface(campus,terrain);
 if(jiyuan){
  for(const f of jiyuan.floors)for(const s of f.spaces){
   if(s.kind==='bathroom'||!s.center)continue;
   const isNum=/^\d+$/.test(s.name);
   add({osm:JIYUAN_OSM,building:nameOf(JIYUAN_OSM),floor:f.floor+'F',num:isNum?s.name:null,name:s.name,type:s.kind,x:s.center[0],z:s.center[1],floorY:f.level,surface:jiyuan});
  }
 }
 for(const e of entries){
  e.aliases=(ALIASES[e.osm]||[e.building]).map(norm);
  e.title=(e.num&&!String(e.name).includes(e.num)?e.num+' ':'')+e.name;
  e.hay=norm(e.floor+' '+e.title+' '+e.type+' '+Object.entries(SAME_ROOM).filter(([k,num])=>k.startsWith(e.osm+':')&&num===String(e.num)).map(([k])=>k.split(':')[2]).join(' '));
 }
 return entries;
}

// Matching: a building alias anywhere in the query restricts results to that building; every remaining
// fragment must appear in the room text. Exact room numbers rank first; ties go to the nearest (near = player).
export function searchRooms(index,query,{limit=40,near=null}={}){
 const q=norm(query);if(!q)return[];
 const scored=[];
 for(const e of index){
  let rest=q,building=false;
  for(const a of [...e.aliases].sort((x,y)=>y.length-x.length))if(rest.includes(a)){rest=rest.replace(a,'');building=true;break;}
  if(!building){
   // A query that names some other building's alias excludes this entry.
   if(index.otherAlias?.(q,e))continue;
  }
  let score=building?10:0;
  if(rest){
   const num=norm(e.num);
   if(num&&num===rest)score+=100;
   else if(num&&num.startsWith(rest))score+=60;
   else if(e.hay.includes(rest))score+=30;
   else if(norm(e.floor+e.num)===rest)score+=90;
   else continue;
  }else if(!building)continue;
  scored.push({e,score,d:near?Math.hypot(e.x-near.x,e.z-near.z)+Math.abs(e.floorY-near.y)*8:0});
 }
 scored.sort((a,b)=>b.score-a.score||a.d-b.d||a.e.building.localeCompare(b.e.building)||a.e.floorY-b.e.floorY||String(a.e.num??a.e.name).localeCompare(String(b.e.num??b.e.name),'zh-Hant',{numeric:true}));
 return scored.slice(0,limit).map(s=>s.e);
}

// Attach the cross-building alias check once (kept off each entry to stay small).
export function prepareIndex(index){
 const all=[...new Set(index.flatMap(e=>e.aliases))].sort((a,b)=>b.length-a.length);
 index.otherAlias=(q,e)=>all.some(a=>q.includes(a)&&!e.aliases.includes(a));
 return index;
}

// Can somebody standing here walk about, or is it a pocket between a desk and its chair?
function roomy(s,x0,z0,y0){
 const st=.25,seen=new Set(['0,0']),queue=[[0,0,y0]];
 while(queue.length&&seen.size<60){const[i,j,h]=queue.shift();
  for(const[u,v]of[[1,0],[-1,0],[0,1],[0,-1]]){const k=`${i+u},${j+v}`;if(seen.has(k))continue;const x=x0+(i+u)*st,z=z0+(j+v)*st,g=s.supportAt(x,z,h+.3);
   if(g===null||h-g>.6||s.blocked(x,z,.3,g,false))continue;seen.add(k);queue.push([i+u,j+v,g]);}}
 return seen.size>=60;
}
// No wall between the room's anchor and the spot, so a better spot is never in the room next door (furniture does not count: prism
// buildings are looked at above it, the others tell walls and furniture apart).
function sameRoom(s,entry,x,z,h){
 const n=Math.max(1,Math.ceil(Math.hypot(x-entry.x,z-entry.z)/.1)),wall=s.wallAt??((X,Z)=>s.blocked(X,Z,.05,h+2.2,false));
 for(let i=0;i<=n;i++)if(wall(entry.x+(x-entry.x)*i/n,entry.z+(z-entry.z)*i/n,h))return false;return true;
}
// A walkable point near the anchor on the entry's own floor (furniture and walls are avoided), rather one with room to walk away from.
export function roomSpot(entry){
 const s=entry.surface,probe=entry.floorY+.15;let first=null;
 for(let r=0;r<=4;r+=.35){
  const n=r?Math.max(8,Math.round(r*10)):1;
  for(let i=0;i<n;i++){
   const a=i/n*Math.PI*2,x=entry.x+Math.cos(a)*r,z=entry.z+Math.sin(a)*r;
   const h=s.supportAt(x,z,probe);
   if(h===null||Math.abs(h-entry.floorY)>.7)continue;
   if(s.blocked(x,z,.4,h,false)||s.elevators?.carAt(s.frame.toDrawing(x,z))||s.inLift?.(x,z))continue;   // never inside a lift car
   if(!first){first={x,y:h,z};if(roomy(s,x,z,h))return first;continue;}
   if(r<=2.8&&sameRoom(s,entry,x,z,h)&&roomy(s,x,z,h))return{x,y:h,z};
  }
 }
 return first;
}

export function findRoom(index,id){return index.find(e=>e.id===id)??null;}

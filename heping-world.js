import {ringDistance} from './planar.js';
export const groundHeight=()=>0;
export const STEP_UP=.6,STEP_DOWN=.7;
export function triangleContains(x,z,t){
 const cross=(a,b)=>(b[0]-a[0])*(z-a[1])-(b[1]-a[1])*(x-a[0]);
 const c=t.map((a,i)=>cross(a,t[(i+1)%3]));return c.every(v=>v>=-.0001)||c.every(v=>v<=.0001);
}
// interiors: createInteriors(...) from heping-interior.js (walkable plan interiors); connectors: campuses/heping/connectors.json.
// Positions carry y: the open campus is the shared flat ground y=0, interiors add stairs and storeys.
export function createHepingWorld(data,{interiors=null,connectors=[]}={}){
 const trees=[];
 const columns=connectors.flatMap(c=>(c.columns||[]).map(q=>[q.reduce((s,p)=>s+p[0],0)/q.length,q.reduce((s,p)=>s+p[1],0)/q.length]));
 const solid=data.buildings.filter(b=>!(b.interior&&interiors?.byId(b.id)));
 // Campus triangles indexed on a 20 m grid: blocked() runs for every movement substep.
 const G=20,cells=new Map();
 for(const t of data.campusTriangles){const xs=t.map(p=>p[0]),zs=t.map(p=>p[1]);
  for(let i=Math.floor(Math.min(...xs)/G);i<=Math.floor(Math.max(...xs)/G);i++)for(let j=Math.floor(Math.min(...zs)/G);j<=Math.floor(Math.max(...zs)/G);j++){const k=i+','+j;if(!cells.has(k))cells.set(k,[]);cells.get(k).push(t);}}
 const inCampus=(x,z)=>(cells.get(Math.floor(x/G)+','+Math.floor(z/G))||[]).some(t=>triangleContains(x,z,t));
 // Walking/standing surface height near y (null: nothing to stand on).
 function height(x,z,y=0){const s=interiors?.support(x,z,y);return s?s.h:0;}
 function blocked(x,z,r=.35,y=0,riding=false){
  if(!inCampus(x,z))return true;
  if(trees.some(t=>Math.hypot(x-t.x,z-t.z)<r+.28))return true;
  if(columns.some(c=>Math.hypot(x-c[0],z-c[1])<r+.2))return true;
  if(solid.some(b=>ringDistance(x,z,b.ring)<r))return true;
  if(data.courts.some(c=>c.sport==='swimming'&&ringDistance(x,z,c.ring)<r))return true;
  if(interiors?.blocked(x,z,r,y,riding))return true;
  // No walking up a wall or dropping into a stair well / off a floor edge.
  const h=height(x,z,y);return h===null||h<y-STEP_DOWN||h>y+STEP_UP;
 }
 function move(position,dx,dz,r=.35,riding=false){
  // Short substeps prevent fast riding from tunnelling through a narrow building.
  const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.15));let moved=false;const y0=()=>position.y||0;
  const go=(x,z)=>{if(blocked(x,z,r,y0(),riding))return false;position.x=x;position.z=z;position.y=height(x,z,y0());return true;};
  for(let i=0;i<n;i++){
   const x=position.x+dx/n,z=position.z+dz/n;
   if(go(x,z)||go(x,position.z)||go(position.x,z))moved=true;
  }return moved;
 }
 return {inCampus,blocked,move,height,trees,columns};
}

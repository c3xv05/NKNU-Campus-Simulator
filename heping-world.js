import {ringDistance} from './planar.js';
export const groundHeight=()=>0;
export function triangleContains(x,z,t){
 const cross=(a,b)=>(b[0]-a[0])*(z-a[1])-(b[1]-a[1])*(x-a[0]);
 const c=t.map((a,i)=>cross(a,t[(i+1)%3]));return c.every(v=>v>=-.0001)||c.every(v=>v<=.0001);
}
// opts.outsideOk(x,z): the opened main gate lets a car leave the campus boundary (campus-link.js);
// opts.extraBlocked(x,z,r): e.g. a parked car.
export function createHepingWorld(data,planSurfaces=[],opts={}){
 const trees=[];
 const interiorIds=new Set(planSurfaces.flatMap(s=>s.osms||[s.osm]).map(String));
 const solidBuildings=data.buildings.filter(b=>!interiorIds.has(String(b.osm??b.id)));
 const inCampus=(x,z)=>data.campusTriangles.some(t=>triangleContains(x,z,t));
 const containsIndoor=(x,z)=>planSurfaces.some(s=>s.contains(x,z));
 function supportAt(x,z,y=0){
  let best=null,err=Infinity;
  for(const s of planSurfaces){
   const h=s.supportAt(x,z,y);
   if(h!==null){const e=Math.abs(h-y);if(e<err){best=h;err=e;}}
  }
  // A basement may reach further out than the building above it: outdoors its floor lies under the campus ground, never a pit (user 2027-01-01).
  if(best!==null&&!(Math.abs(y)<1.5&&best<y-.75&&!containsIndoor(x,z)))return best;
  // Above ground or below ground outside any interior floor/bridge: no floating off upper floors
  return Math.abs(y)<1.5?0:null;
 }
 function blocked(x,z,r=.35,y=0,riding=false){
  if(!inCampus(x,z)&&!opts.outsideOk?.(x,z))return true;
  if(opts.extraBlocked?.(x,z,r))return true;
  if(y>-1.5&&y<2.5){
   if((data.planters||[]).some(p=>p.center?Math.hypot(x-p.center[0],z-p.center[1])<p.radius+r:ringDistance(x,z,p.ring)<r))return true;   // ring wall and beds round the roundabout
   if(trees.some(t=>Math.hypot(x-t.x,z-t.z)<r+.28))return true;
   if(data.courts.some(c=>c.sport==='swimming'&&ringDistance(x,z,c.ring)<r))return true;
  }
  if(solidBuildings.some(b=>(b.groundRings||[b.ring]).some(g=>ringDistance(x,z,g)<r)))return true;   // groundRings: overhangs stay open below
  if(planSurfaces.some(s=>s.blocked(x,z,r,y,riding)))return true;
  return false;
 }
 function move(position,dx,dz,r=.35,riding=false){
  // Short substeps prevent fast riding from tunnelling through walls or skipping stair treads.
  const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.15));let moved=false;
  const tryStep=(nx,nz)=>{
   const cy=position.y||0,ny=supportAt(nx,nz,cy);
   if(ny===null||Math.abs(ny-cy)>.75)return false;
   if(blocked(nx,nz,r,ny,riding))return false;
   position.x=nx;position.y=ny;position.z=nz;return true;
  };
  for(let i=0;i<n;i++){
   const x=position.x+dx/n,z=position.z+dz/n;
   if(tryStep(x,z))moved=true;
   else if(tryStep(x,position.z))moved=true;
   else if(tryStep(position.x,z))moved=true;
  }
  return moved;
 }
 function groundKind(x,z,y=0){
  for(const s of planSurfaces){const k=s.groundKind?.(x,z,y);if(k)return k;}
  if(data.road.some(t=>triangleContains(x,z,t)))return'road';
  if(data.paths.some(t=>triangleContains(x,z,t)))return'tile';
  return'soft';
 }
 return {inCampus,blocked,move,supportAt,containsIndoor,groundKind,height:groundHeight,trees,planSurfaces};
}

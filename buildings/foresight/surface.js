import {ringDistance} from '../../planar.js';
export const JIYUAN_OSM=381731688;
export const INTERIOR_FLOOR_LIFT=.04,PLAYER_CLEARANCE=.08;
const prepared=new WeakMap();
const inside=(p,regions)=>regions.some(r=>ringDistance(...p,r[0])===0&&!r.slice(1).some(h=>ringDistance(...p,h)===0));
export function segmentDistance(x,z,a,b){const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);}
export function createJiyuanSurface(campus,terrain){
 if(prepared.has(campus))return prepared.get(campus);
 const data=campus.jiyuanInterior,building=[...campus.places,...campus.buildings].find(b=>b.osm===JIYUAN_OSM);
 if(!data||!building)return null;
 const scale=data.modelScale||1,lift=data.baseLift||0,base=terrain.platformHeight(building)+INTERIOR_FLOOR_LIFT*scale+lift;
 // The 1F hall stands `lift` above the entrance level (drawing: hall +50, lobby +20), so 1F checks reach that much lower.
 const below=f=>f.floor===1?.5+lift:.5;
 const floors=data.floors.map(f=>({...f,level:base+f.height,bounds:[Math.min(...f.regions[0][0].map(p=>p[0]))-.5,Math.min(...f.regions[0][0].map(p=>p[1]))-.5,Math.max(...f.regions[0][0].map(p=>p[0]))+.5,Math.max(...f.regions[0][0].map(p=>p[1]))+.5]}));
 const near=(f,x,z)=>x>=f.bounds[0]&&z>=f.bounds[1]&&x<=f.bounds[2]&&z<=f.bounds[3];
 const furniture=[];
 for(const f of floors)for(const s of f.spaces)if(s.kind==='bathroom')for(const fixture of s.fixtures)if(['sink','urinal'].includes(fixture.kind))furniture.push({floor:f.floor,center:fixture.center,radius:(fixture.kind==='sink'?.27:.18)*scale});
 function supportAt(x,z,y){
  // Stairs precede floors: the lower floor under a tread must never pull a walker down.
  let best=null,error=Infinity;
  for(const f of floors){if(!near(f,x,z)||y<f.level-below(f)||y>f.level+data.floorHeight+.6)continue;
   for(const stairs of f.stairs)if(ringDistance(x,z,stairs.outline||stairs.bounds)===0)for(const t of stairs.treads){const h=f.level+t.height+PLAYER_CLEARANCE,e=Math.abs(y-h);if(e<.44&&e<error&&ringDistance(x,z,t.ring)===0){best=h;error=e;}}
  }
  if(best!==null)return best;
  // Lobby below the hall and the step between them.
  for(const p of floors[0].platforms||[]){const h=base+p.height+PLAYER_CLEARANCE,e=Math.abs(y-h);if(e<.85&&e<error&&ringDistance(x,z,p.ring)===0){best=h;error=e;}}
  if(best!==null)return best;
  for(const f of floors)if(near(f,x,z)&&Math.abs(y-f.level-PLAYER_CLEARANCE)<.85&&inside([x,z],f.surfaceRegions))return f.level+PLAYER_CLEARANCE;
  return null;
 }
 function blocked(x,z,r,y,riding=false){
  // Ground planters (about 1m, x1.1) lie outside the floor bounds, so test them first.
  const g=floors[0];if(y<g.level+1.0*scale&&y>g.level-1.5-lift)for(const ring of g.planters||[])if(ringDistance(x,z,ring)<r)return true;
  for(const f of floors){if(!near(f,x,z)||y<f.level-below(f)||y>f.level+2.9*scale)continue;
   if(riding&&inside([x,z],f.regions))return true;
   for(const[a,b]of [...f.walls,...f.windows,...f.innerWindows||[]])if(segmentDistance(x,z,a,b)<r+.075*scale)return true;
   // Stall partitions are thin (4cm) but solid.
   for(const[a,b]of f.partitions||[])if(segmentDistance(x,z,a,b)<r+.02*scale)return true;
   for(const[a,b]of f.shaftWalls||[])if(segmentDistance(x,z,a,b)<r+.075*scale)return true;
   for(const ring of [...f.columns||[],...f.shafts||[]])if(ringDistance(x,z,ring)<r)return true;
   // Recessed safety door: low walls below the half landing, the facade above it.
   for(const[a,b]of f.alcoveWalls||[])if(y<f.level+1.8*scale&&segmentDistance(x,z,a,b)<r+.075*scale)return true;
   for(const[a,b]of f.lintels||[])if(y>f.level+1.8*scale&&segmentDistance(x,z,a,b)<r+.075*scale)return true;
   // The long 1F flights are closed underneath.
   for(const s of f.stairs)if(s.solidDrop!==undefined&&ringDistance(x,z,s.outline)<r)for(const t of s.treads)if(t.flight===0&&y<f.level+t.height-.45&&ringDistance(x,z,t.ring)<r)return true;
   for(const item of f.furniture||[])if(y<f.level+item.height*scale&&ringDistance(x,z,item.ring)<r)return true;
   for(const item of furniture)if(item.floor===f.floor&&Math.hypot(x-item.center[0],z-item.center[1])<r+item.radius)return true;
   if(inside([x,z],f.regions)&&supportAt(x,z,y)===null)return true;
  }
  return false;
 }
 const result={base,lift,floors,supportAt,blocked,contains:(x,z)=>inside([x,z],floors[0].regions)};prepared.set(campus,result);return result;
}
export function jiyuanSupportAt(x,z,y,campus,terrain){return createJiyuanSurface(campus,terrain)?.supportAt(x,z,y)??null;}

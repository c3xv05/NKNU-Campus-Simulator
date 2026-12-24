// Ground west of Gauss (2026-12-23): level with 1F inside the drawn 花圃 line, rising evenly to the road edge (S28) and, at the south end, to the
// untouched ground. Rendering and walking use the same function; the terrain itself is only cut out below the bank, never changed.
import {ringDistance} from '../../planar.js';
const lineDistance=(x,z,[a,b])=>{const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz)));return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);};
export function createGaussWest(campus,terrain,bank,network){
 if(!bank)return{footprints:[],triangles:[],heightAt:()=>null,profile:()=>null};
 const level=terrain.platformHeight(campus.places.find(a=>a.osm===campus.levelLink.to));
 const all=bank.footprints.flat(),w=Math.min(...all.map(p=>p[0])),e=Math.max(...all.map(p=>p[0])),n=Math.min(...all.map(p=>p[1])),s=Math.max(...all.map(p=>p[1]));
 const edge=bank.road.line,yard=(campus.campusTransitions||[]).find(t=>t.id==='courtyard-s32-yard')?.regions.map(r=>r[0])||[];
 const roadShare=(x,z)=>{if(network.onMotorRoad(x,z)||yard.some(r=>ringDistance(x,z,r)===0))return 1;let d=Infinity;for(let i=1;i<edge.length;i++)d=Math.min(d,lineDistance(x,z,[edge[i-1],edge[i]]));return Math.max(0,1-d/bank.road.width);};
 const profile=(x,z)=>{
  const r=roadShare(x,z);let h=level+(r?(network.surfaceHeight(x,z)-level)*r:0);
  // Under the asphalt sheet the road decides; beside it the free edge joins the terrain that was left alone.
  if(r<1)for(const f of bank.free){const k=1-lineDistance(x,z,f.line)/f.width;if(k>0)h+=(terrain.height(x,z)-h)*k*Math.min(1,(1-r)*4);}
  return h;
 };
 return{level,profile,triangles:bank.triangles,footprints:bank.footprints,heightAt:(x,z)=>x<w||x>e||z<n||z>s||!bank.footprints.some(t=>ringDistance(x,z,t)===0)?null:profile(x,z)};
}

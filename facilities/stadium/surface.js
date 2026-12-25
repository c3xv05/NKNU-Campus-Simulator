import {ringDistance} from '../../planar.js';
// 操場 and its surroundings (scripts/build-stadium.py -> site.json): one height field for drawing and walking, in world
// x / z with heights above the field's terrain platform. Same interface as the buildings' surfaces (planSurfaces).
export const FIELD_OSM=444902482,STEP_UP=.45;
const CELL=4,prepared=new WeakMap();
const keyOf=(x,z)=>Math.floor(x/CELL)*4096+Math.floor(z/CELL);
function file(cells,item,x0,z0,x1,z1){for(let i=Math.floor(x0/CELL);i<=Math.floor(x1/CELL);i++)for(let j=Math.floor(z0/CELL);j<=Math.floor(z1/CELL);j++){const k=i*4096+j,l=cells.get(k);if(l)l.push(item);else cells.set(k,[item]);}}
const NONE=[],STAND=new Set(['seat','tread','step']);
export function createStadiumSurface(campus,terrain){
 const cached=prepared.get(campus);if(cached)return cached;
 const data=campus.stadium,place=campus.places.find(p=>p.osm===FIELD_OSM);if(!data||!place)return null;
 const base=terrain.platformHeight(place),tris=new Map(),walls=new Map();
 for(const[m,v]of Object.entries(data.surfaces))for(let o=0;o<v.length;o+=9){const[ax,ah,az,bx,bh,bz,cx,ch,cz]=v.slice(o,o+9),d=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz);if(Math.abs(d)<1e-7)continue;
  file(tris,{ax,az,bx,bz,cx,cz,ah,bh,ch,d,m},Math.min(ax,bx,cx)-.01,Math.min(az,bz,cz)-.01,Math.max(ax,bx,cx)+.01,Math.max(az,bz,cz)+.01);}
 const R=1.6;   // widest query radius (cars)
 for(const r of data.rails)file(walls,{a:r.a,b:r.b,y0:Math.min(...r.h)-.1,y1:Math.max(...r.h)+1.05,t:.07},Math.min(r.a[0],r.b[0])-R,Math.min(r.a[1],r.b[1])-R,Math.max(r.a[0],r.b[0])+R,Math.max(r.a[1],r.b[1])+R);
 for(const r of data.walls)file(walls,{a:r.a,b:r.b,y0:r.h[0],y1:r.h[1],t:0},Math.min(r.a[0],r.b[0])-R,Math.min(r.a[1],r.b[1])-R,Math.max(r.a[0],r.b[0])+R,Math.max(r.a[1],r.b[1])+R);
 for(const b of data.boxes)if(b.b){const xs=b.p.map(p=>p[0]),zs=b.p.map(p=>p[1]);file(walls,{ring:b.p,y0:b.y0,y1:b.y1},Math.min(...xs)-R,Math.min(...zs)-R,Math.max(...xs)+R,Math.max(...zs)+R);}
 for(const[x,z,h]of data.lamps)file(walls,{a:[x,z],b:[x,z],y0:h-1,y1:h+16,t:.25},x-R-.3,z-R-.3,x+R+.3,z+R+.3);
 function hit(x,z){let best=null;for(const t of tris.get(keyOf(x,z))||NONE){const u=((t.bz-t.cz)*(x-t.cx)+(t.cx-t.bx)*(z-t.cz))/t.d,v=((t.cz-t.az)*(x-t.cx)+(t.ax-t.cx)*(z-t.cz))/t.d,w=1-u-v;if(u<-.006||v<-.006||w<-.006)continue;const h=t.ah*u+t.bh*v+t.ch*w;if(!best||h>best.h)best={h,m:t.m};}return best;}
 const heightAt=(x,z)=>{const q=hit(x,z);return q?base+q.h+.02:null;};
 const segment=(x,z,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],u=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));return Math.hypot(x-a[0]-dx*u,z-a[1]-dz*u);};
 const result={osm:'stadium',base,heightAt,
  supportAt(x,z,y){const h=heightAt(x,z);return h!==null&&h<=y+STEP_UP?h:null;},
  // Too high a step is a wall (retaining walls, sides of the stands); wheels stay off the seat rows and stairs.
  blocked(x,z,r,y,riding=false){
   const q=hit(x,z);if(q&&(base+q.h>y+STEP_UP+.06||riding&&STAND.has(q.m)))return true;
   for(const w of walls.get(keyOf(x,z))||NONE){if(base+w.y1<=y+.3||base+w.y0>=y+1.7)continue;if(w.ring?ringDistance(x,z,w.ring)<r:segment(x,z,w.a,w.b)<r+w.t)return true;}
   return false;},
  groundKind(x,z,y){const q=hit(x,z);return !q||Math.abs(base+q.h-y)>1||q.m==='grass'||q.m==='turf'?null:q.m==='asphalt'?'road':'tile';},
  contains:()=>false};   // outdoors
 prepared.set(campus,result);return result;
}

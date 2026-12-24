import {ringDistance} from '../../planar.js';
const cache=new WeakMap();
export function createHuanyuSurface(campus,terrain,network){
 const a=campus.huanyuAccess;if(!a||!network)return null;const saved=cache.get(network);if(saved?.campus===campus&&saved.terrain===terrain)return saved.surface;
 const building=campus.places.find(b=>b.osm===a.building),level=terrain.platformHeight(building)+(a.entranceFloor-1)*building.floorHeight,slope=a.bar.slope,vertices=[],indices=[],groups=[],triangles=[],cells=new Map(),cell=4;
 const along=(x,z)=>(x-slope.origin[0])*slope.direction[0]+(z-slope.origin[1])*slope.direction[1];
 function nearestEdge(x,z){let best=Infinity,result=null;const stations=a.bar.stations;for(let i=1;i<stations.length;i++){const p=stations[i-1].edge,q=stations[i].edge,dx=q[0]-p[0],dz=q[1]-p[1],t=Math.max(0,Math.min(1,((x-p[0])*dx+(z-p[1])*dz)/(dx*dx+dz*dz))),px=p[0]+dx*t,pz=p[1]+dz*t,d=Math.hypot(x-px,z-pz);if(d<best){best=d;result=[px,pz];}}return result;}
 function barHeight(x,z){return network.surfaceHeight(...nearestEdge(x,z))+.185;}
 // Level with the S06 sidewalk up to slope.origin (or to the kerb line itself where that lies nearer), then one even slope along the facade normal to Huanyu's 2F.
 function deckHeight(x,z){const e=nearestEdge(x,z),from=Math.max(0,along(...e)),t=Math.max(0,Math.min(1,(along(x,z)-from)/(slope.length-from))),h=network.surfaceHeight(...e)+.185;return h+(level-h)*t;}
 for(const [name,pieces]of Object.entries(a.triangles)){const from=indices.length;for(const points of pieces){const p=points.map(([x,z])=>[Math.fround(x),Math.fround(deckHeight(x,z)),Math.fround(z)]);if((p[1][0]-p[0][0])*(p[2][2]-p[0][2])-(p[1][2]-p[0][2])*(p[2][0]-p[0][0])>0)[p[1],p[2]]=[p[2],p[1]];const first=vertices.length/3;vertices.push(...p.flat());indices.push(first,first+1,first+2);const den=(p[1][2]-p[2][2])*(p[0][0]-p[2][0])+(p[2][0]-p[1][0])*(p[0][2]-p[2][2]);if(Math.abs(den)<1e-9)continue;const item={p,den};triangles.push(item);for(let z=Math.floor((Math.min(...p.map(p=>p[2]))-.0001)/cell);z<=Math.floor((Math.max(...p.map(p=>p[2]))+.0001)/cell);z++)for(let x=Math.floor((Math.min(...p.map(p=>p[0]))-.0001)/cell);x<=Math.floor((Math.max(...p.map(p=>p[0]))+.0001)/cell);x++){const key=x+','+z;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(item);}}
  groups.push({name,start:from,count:indices.length-from});}
 function heightAt(x,z){for(const {p,den}of cells.get(Math.floor(x/cell)+','+Math.floor(z/cell))||[]){const u=((p[1][2]-p[2][2])*(x-p[2][0])+(p[2][0]-p[1][0])*(z-p[2][2]))/den,v=((p[2][2]-p[0][2])*(x-p[2][0])+(p[0][0]-p[2][0])*(z-p[2][2]))/den,w=1-u-v;const tolerance=(a,b)=>.00005*Math.hypot(a[0]-b[0],a[2]-b[2])/Math.abs(den);if(u>=-tolerance(p[1],p[2])&&v>=-tolerance(p[2],p[0])&&w>=-tolerance(p[0],p[1]))return u*p[0][1]+v*p[1][1]+w*p[2][1];}return null;}
 const surface={level,vertices,indices,groups,heightAt,barHeight,deckHeight};cache.set(network,{campus,terrain,surface});return surface;
}
export function huanyuSupportAt(x,z,currentY,campus,terrain,network){const surface=createHuanyuSurface(campus,terrain,network),height=surface?.heightAt(x,z);return height!=null&&Math.abs(currentY-height-.08)<.85?height+.08:null;}

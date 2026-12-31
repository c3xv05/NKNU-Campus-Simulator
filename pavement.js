import {widthAtDistance} from './road-width.js';
import {subtract} from './road-ground.js';
export function routeSections(route){const total=route.length??route.points.reduce((sum,p,i)=>i?sum+Math.hypot(p.x-route.points[i-1].x,p.z-route.points[i-1].z):0,0);let distance=0;return route.points.map((p,i)=>{if(i)distance+=Math.hypot(p.x-route.points[i-1].x,p.z-route.points[i-1].z);const before=route.points[Math.max(0,i-1)],after=route.points[Math.min(route.points.length-1,i+1)];let dx=after.x-before.x,dz=after.z-before.z,l=Math.hypot(dx,dz)||1;return{x:p.x,z:p.z,nx:-dz/l,nz:dx/l,width:widthAtDistance(route,distance,total),distance};});}
// Densely sampled, already-rounded routes whose envelope is the plain offset strip (user 2026-12-11, S06 詠霽路):
// the per-vertex 16-gons (circumradius +1.9%) and per-segment rectangles left a 3-15 cm sawtooth along the
// asphalt edge and the sidewalk/planter that is clipped by it. Route ends keep their round caps.
// 清心路 218881798 (2026-12-31) likewise.
// S26 / S27 / S28 / S32 (user 2026-12-23) are sampled every metre along measured arcs, too.
export const SMOOTH_ENVELOPE=new Set([293423729,218881798,418049573,418049574,418049575,495017564]);
// Routes that continue each other through a plain node (no junction, equal width there): centre/edge lines and yellow
// grids are not clipped by the continuation's envelope, so the paint runs through the joint (S06 詠霽路 -> S07 at the
// 歸燕食巢 door, both 10.5 m at the node).
export const MARKING_CONTINUATIONS=new Map([[293423729,[382869349]],[382869349,[293423729]]]);
const caches=new WeakMap();
export function pavementIndex(network){
 if(caches.has(network))return caches.get(network);const size=16,buckets=new Map(),all=[];
 function add(points,osm,actual=false){const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]),item={points,osm,actual,west:Math.min(...xs),east:Math.max(...xs),north:Math.min(...zs),south:Math.max(...zs)};all.push(item);for(let z=Math.floor(item.north/size);z<=Math.floor(item.south/size);z++)for(let x=Math.floor(item.west/size);x<=Math.floor(item.east/size);x++){const k=x+','+z;if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(item);}}
 for(const route of network.routes){if(route.style.path)continue;const s=routeSections(route),half=route.width/2+.025;const at=(p,side)=>[p.x+p.nx*side*(p.width/2+.025),p.z+p.nz*side*(p.width/2+.025)];for(let i=1;i<s.length;i++)add([at(s[i-1],-1),at(s[i-1],1),at(s[i],1),at(s[i],-1)],route.osm);for(const p of s.filter((p,i)=>{if(!i||i===s.length-1)return true;if(SMOOTH_ENVELOPE.has(route.osm))return false;const a=s[i-1],b=s[i+1],dx=p.x-a.x,dz=p.z-a.z,ex=b.x-p.x,ez=b.z-p.z;return Math.abs(dx*ez-dz*ex)>1e-6;}))add(Array.from({length:16},(_,i)=>[p.x+Math.cos(i*Math.PI/8)*((p.width/2+.025)/Math.cos(Math.PI/16)),p.z+Math.sin(i*Math.PI/8)*((p.width/2+.025)/Math.cos(Math.PI/16))]),route.osm);}
 for(const segment of network.segments){if(segment.route.style.path||SMOOTH_ENVELOPE.has(segment.route.osm))continue;const {a,b,dx,dz,length,startWidth,endWidth}=segment,nx=-dz/length,nz=dx/length,ha=startWidth/2+.02,hb=endWidth/2+.02;add([[a.x+nx*ha,a.z+nz*ha],[b.x+nx*hb,b.z+nz*hb],[b.x-nx*hb,b.z-nz*hb],[a.x-nx*ha,a.z-nz*ha]],segment.route.osm);}
 // Exact rendered footprints stitch shoulders to pavement without a buffer gap.
 for(const route of network.routes){if(route.style.path)continue;const nodes=routeSections(route),half=route.width/2,at=(p,side)=>[p.x+p.nx*side*p.width/2,p.z+p.nz*side*p.width/2];for(let i=1;i<nodes.length;i++)add([at(nodes[i-1],-1),at(nodes[i-1],1),at(nodes[i],1),at(nodes[i],-1)],route.osm,true);if(!route.entrance)for(const p of [nodes[0],nodes.at(-1)])add(Array.from({length:20},(_,i)=>[p.x+Math.cos(i*Math.PI/10)*p.width/2,p.z+Math.sin(i*Math.PI/10)*p.width/2]),route.osm,true);}
 for(const triangle of network.apron?.footprints||[]){add(triangle,'entrance-apron',false);add(triangle,'entrance-apron',true);}
 for(const area of [...(network.pavedAreas||[]),...(network.junctionFillets||[])]){for(const ring of area.triangles||[area.ring]){add(ring,area.id,false);add(ring,area.id,true);}}
 for(const [i,ring] of (network.edgePavement||[]).entries()){add(ring,'curb-infill-'+i,false);add(ring,'curb-infill-'+i,true);}
 function candidates(points){const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]),w=Math.min(...xs),e=Math.max(...xs),n=Math.min(...zs),s=Math.max(...zs),found=new Set();for(let z=Math.floor(n/size);z<=Math.floor(s/size);z++)for(let x=Math.floor(w/size);x<=Math.floor(e/size);x++)for(const p of buckets.get(x+','+z)||[])if(p.west<=e&&p.east>=w&&p.north<=s&&p.south>=n)found.add(p);return found;}
 function clip(points,exclude,renderedOnly=false){const skip=Array.isArray(exclude)?o=>exclude.includes(o):o=>o===exclude;let pieces=[points.map(([x,z])=>[x,0,z])];for(const p of candidates(points)){if(skip(p.osm)||p.actual!==renderedOnly)continue;pieces=pieces.flatMap(s=>subtract(s,p.points)).filter(s=>Math.abs(s.reduce((sum,v,i)=>{const q=s[(i+1)%s.length];return sum+v[0]*q[2]-q[0]*v[2];},0))>.003);if(!pieces.length)break;}return pieces.map(p=>p.map(([x,,z])=>[x,z]));}
 const result={all,clip};caches.set(network,result);return result;
}

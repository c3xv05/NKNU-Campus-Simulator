// Pure geometry for the Bio A/B hillside (no THREE): the graded height field, the S01 retaining wall and the exact
// ground strips on both sides of it. Shared by terrain grading, rendering, walking and tests. See README.md.
import {biologySite as config} from './layout.js';
import {ringDistance} from '../../planar.js';
export {config as biologySiteConfig};
const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
const cache=new WeakMap();
export function createBiologySite(campus,network,terrain,source=config){
 const saved=cache.get(network);if(saved?.campus===campus&&saved.terrain===terrain&&saved.source===source)return saved.site;
 const site=build(campus,network,terrain,source);cache.set(network,{campus,terrain,source,site});return site;
}
function build(campus,network,terrain,source){
 const empty={config:source,stations:[],walls:[],footprints:[],target:()=>null,heightAt:()=>null,blocked:()=>false};
 const route=network.routes.find(r=>r.osm===source.road),places=[...campus.places,...campus.buildings];
 const bio=source.buildings.map(o=>places.find(p=>p.osm===o)).filter(Boolean);if(!route||bio.length!==source.buildings.length)return empty;
 const base=terrain.platformHeight(bio[0]),half=route.width/2,OFF=half+source.shoulder,rings=bio.map(b=>b.ring);
 // Route polyline with stations; the side whose normal points at the Bio buildings.
 const segs=[];let s0=0;for(let i=1;i<route.points.length;i++){const a=route.points[i-1],b=route.points[i],L=Math.hypot(b.x-a.x,b.z-a.z);if(!L)continue;segs.push({a,b,L,s0,dx:(b.x-a.x)/L,dz:(b.z-a.z)/L});s0+=L;}
 function nearestSeg(x,z){let best=null;for(const g of segs){const u=Math.max(0,Math.min(g.L,(x-g.a.x)*g.dx+(z-g.a.z)*g.dz)),px=g.a.x+g.dx*u,pz=g.a.z+g.dz*u,d=Math.hypot(x-px,z-pz);if(!best||d<best.d)best={g,u,d,px,pz};}return best;}
 const c=rings[0].reduce((s,p)=>[s[0]+p[0]/rings[0].length,s[1]+p[1]/rings[0].length],[0,0]),n0=nearestSeg(...c);
 const side=Math.sign((c[0]-n0.px)*-n0.g.dz+(c[1]-n0.pz)*n0.g.dx)||1;
 const normal=g=>[-g.dz*side,g.dx*side];
 function project(x,z){const hit=nearestSeg(x,z),[nx,nz]=normal(hit.g);return{s:hit.g.s0+hit.u,w:(x-hit.px)*nx+(z-hit.pz)*nz};}
 function point(s,w){let g=segs.find(q=>s>=q.s0&&s<=q.s0+q.L)??(s<0?segs[0]:segs.at(-1));const u=s-g.s0,[nx,nz]=normal(g);return[g.a.x+g.dx*u+nx*w,g.a.z+g.dz*u+nz*w];}
 const ss=rings.flat().map(p=>project(...p).s),core=[Math.min(...ss)-source.margin,Math.max(...ss)+source.margin],ext=[core[0]-source.blend,core[1]+source.blend];
 // Stations: S01 edge height and, uphill along the normal, the first other road's graded band (S05 side).
 const stations=[];
 for(let s=ext[0];s<=ext[1]+1e-9;s+=source.step){const edge=point(s,half-.05),H1=network.surfaceHeight(...edge)-.015;let w5=null,H5=null;
  for(let w=OFF;w<=160;w+=.5){const p=point(s,w),r=network.nearest(p[0],p[1],true);if(r&&!r.segment.route.style.path&&r.segment.route.osm!==source.road&&r.d<=r.width/2+source.upBand){w5=w;H5=network.surfaceHeight(...p)-.015;break;}}
  stations.push({s,H1,w5,H5});}
 function at(s){const k=Math.max(0,Math.min(stations.length-1.000001,(s-ext[0])/source.step)),i=Math.floor(k),t=k-i,a=stations[i],b=stations[i+1];if(a.w5===null||b.w5===null)return null;return{H1:a.H1+(b.H1-a.H1)*t,w5:a.w5+(b.w5-a.w5)*t,H5:a.H5+(b.H5-a.H5)*t};}
 // Terrace (+0..+500 ramps/stairs to S01): a linear fall from the 1F plaza (line[0]) to the road foot (line[1]).
 const terrace=campus.bioConnection?.stairs,tl=terrace?.line,tLen=tl?Math.hypot(tl[1][0]-tl[0][0],tl[1][1]-tl[0][1]):0,tFoot=tl?network.surfaceHeight(...tl[1]):0;
 const terraceLine=(x,z)=>{const u=Math.max(0,Math.min(1,((x-tl[0][0])*(tl[1][0]-tl[0][0])+(z-tl[0][1])*(tl[1][1]-tl[0][1]))/(tLen*tLen)));return base+(tFoot-base)*u;};
 const terraceEdge=(x,z)=>!tl||!terrace.ring?-Infinity:terraceLine(x,z)-source.slope*ringDistance(x,z,terrace.ring);
 // Target height: an even fall from the S05 band to the wall line, never below the 1F apron cone around the buildings
 // nor below the terrace edge (so the hillside meets the terrace sides instead of exposing them).
 function target(x,z){const p=project(x,z);if(p.s<ext[0]||p.s>ext[1]||p.w<OFF-1e-9)return null;const q=at(p.s);if(!q||p.w>q.w5)return null;
  const d=Math.min(...rings.map(r=>ringDistance(x,z,r)));if(d===0)return null;
  const hLin=q.H1+(q.H5-q.H1)*(p.w-OFF)/(q.w5-OFF),hB=base+source.lift-source.slope*Math.max(0,d-source.apron);
  return{h:Math.max(hLin,hB,terraceEdge(x,z)),weight:1-ease(Math.max(core[0]-p.s,p.s-core[1],0)/source.blend),s:p.s,w:p.w,H1:q.H1};}
 // Retaining wall: wherever the upper ground at the wall line stays above the S01 edge.
 const wallStations=[];for(let s=core[0];s<=core[1]+1e-9;s+=source.step){const q=at(s);if(!q)continue;const t=target(...point(s,OFF+.01));const top=t?t.h:q.H1;wallStations.push({s,H1:q.H1,top,height:top-q.H1});}
 const runs=[];let run=null;for(const w of wallStations){if(w.height>.02){if(!run)runs.push(run=[]);run.push(w);}else run=null;}
 const walls=runs.map(r=>{const first=r[0].s-source.step,last=r.at(-1).s+source.step,list=wallStations.filter(w=>w.s>=first-1e-9&&w.s<=last+1e-9);
  return list.map(w=>{const cap=Math.min(source.parapet,Math.max(0,w.height));return{...w,inner:point(w.s,OFF-source.wallThickness),outer:point(w.s,OFF),bottom:w.H1-source.footing,parapetTop:w.top+cap};});});
 // Exact ground strips: S01 edge -> wall face at road height, wall line -> strip end blending into the graded mesh.
 const strips=[];
 for(const r of runs){const from=r[0].s-source.stripExtend,to=r.at(-1).s+source.stripExtend;for(let s=Math.max(core[0],from);s<to-1e-9;s+=source.step){const e=Math.min(to,s+source.step);strips.push([s,e]);}}
 // Strips stop short of the terrace and its S01 apron (their own surfaces own that ground; the wall is ~0 m tall there).
 const avoid=[terrace?.ring,...(campus.campusTransitions||[]).filter(a=>a.id.startsWith('biology')).flatMap(a=>[...(a.regions||[]).map(r=>r[0]),...(a.footprints||[])])].filter(r=>r?.length>2);
 const clear=pts=>!pts.some(p=>avoid.some(r=>ringDistance(p[0],p[1],r)<.3));
 const lower=[],upper=[],footprints=[];
 for(const [a,b] of strips){if(!clear([point(a,half-.05),point(b,half-.05),point(a,OFF+source.strip),point(b,OFF+source.strip),point((a+b)/2,OFF),point((a+b)/2,OFF+source.strip/2)]))continue;const q=[point(a,half-.05),point(b,half-.05),point(b,OFF),point(a,OFF)],u=[point(a,OFF),point(b,OFF),point(b,OFF+source.strip),point(a,OFF+source.strip)];
  lower.push([q[0],q[1],q[2]],[q[0],q[2],q[3]]);upper.push([u[0],u[1],u[2]],[u[0],u[2],u[3]]);footprints.push([q[0],q[1],u[2]],[q[0],u[2],u[3]]);}
 const lowerHeight=(x,z)=>{const q=at(project(x,z).s);return(q?q.H1:network.surfaceHeight(x,z))-.01;};
 const upperHeight=(x,z)=>{const t=target(x,z),mesh=terrain.height(x,z);if(!t)return mesh;const k=ease((t.w-OFF)/source.strip);return t.h+(mesh-t.h)*k;};
 // Built on first use: the upper strip blends into the *graded* mesh, so it must not be sampled during gradeBiologySite.
 let surfaces=null;const getSurfaces=()=>surfaces??=[{id:'biology-s01-shoulder',triangles:lower,profile:lowerHeight},{id:'biology-s01-upper',triangles:upper,profile:upperHeight}].map(s=>({...s,...triangleIndex(s.triangles,s.profile)}));
 function heightAt(x,z){for(const s of getSurfaces()){const h=s.heightAt(x,z);if(h!==null)return h;}return null;}
 // Wall body blocks below its parapet top (a step of up to 0.25 m can be climbed).
 function blocked(x,z,r,y=-Infinity){for(const list of walls){if(list.length<2)continue;const p=project(x,z);if(p.s<list[0].s||p.s>list.at(-1).s)continue;const mid=OFF-source.wallThickness/2;if(Math.abs(p.w-mid)>=source.wallThickness/2+r)continue;
   const k=Math.max(0,Math.min(list.length-1.000001,(p.s-list[0].s)/source.step)),i=Math.floor(k),t=k-i,top=list[i].parapetTop*(1-t)+list[i+1].parapetTop*t,h=list[i].height*(1-t)+list[i+1].height*t;if(h>.05&&y<top-.25)return true;}return false;}
 return{config:source,base,offset:OFF,terraceLine,half,core,ext,stations,walls,get surfaces(){return getSurfaces();},footprints,project,point,target,heightAt,blocked};
}
// Triangle list with a barycentric lookup; vertex heights come from the profile (render and walk share them).
function triangleIndex(triangles,profile){const cells=new Map(),cell=4,tris=[];
 for(const tri of triangles){const p=tri.map(([x,z])=>[x,profile(x,z),z]),den=(p[1][2]-p[2][2])*(p[0][0]-p[2][0])+(p[2][0]-p[1][0])*(p[0][2]-p[2][2]);if(Math.abs(den)<1e-10)continue;const item={p,den};tris.push(item);
  const xs=p.map(v=>v[0]),zs=p.map(v=>v[2]);for(let i=Math.floor(Math.min(...xs)/cell);i<=Math.floor(Math.max(...xs)/cell);i++)for(let j=Math.floor(Math.min(...zs)/cell);j<=Math.floor(Math.max(...zs)/cell);j++){const k=i+','+j;if(!cells.has(k))cells.set(k,[]);cells.get(k).push(item);}}
 const heightAt=(x,z)=>{for(const {p,den}of cells.get(Math.floor(x/cell)+','+Math.floor(z/cell))||[]){const u=((p[1][2]-p[2][2])*(x-p[2][0])+(p[2][0]-p[1][0])*(z-p[2][2]))/den,v=((p[2][2]-p[0][2])*(x-p[2][0])+(p[0][0]-p[2][0])*(z-p[2][2]))/den,w=1-u-v;if(Math.min(u,v,w)>=-.00003)return u*p[0][1]+v*p[1][1]+w*p[2][1];}return null;};
 return{tris,heightAt};
}
// Terrain grading pass: run after road grading and before the corridor blends (gradeCampusCorridors calls it first).
export function gradeBiologySite(terrain,campus,network,source=config){
 const site=createBiologySite(campus,network,terrain,source);if(!site.stations.length)return 0;
 const mesh=terrain.mesh,areas=[...campus.places,...campus.buildings,...campus.courts,...campus.water].filter(a=>a.ring?.length>2),bio=campus.bioConnection,terraceRing=bio.stairs?.ring,bioRings=source.buildings.map(o=>[...campus.places,...campus.buildings].find(p=>p.osm===o)?.ring).filter(Boolean);
 const structures=[...(bio.corridor?.regions||[]).map(r=>r[0]),bio.ring,bio.corridor?.deckRing,bio.stairs?.ring,...(bio.sideStairs||[]).map(s=>s.well),...(campus.campusTransitions||[]).flatMap(a=>(a.regions||[]).map(r=>r[0]))].filter(r=>r?.length>2);
 const pts=[];for(const st of site.stations)if(st.w5!==null)for(const w of [site.offset,st.w5])pts.push(site.point(st.s,w));
 const west=Math.min(...pts.map(p=>p[0])),east=Math.max(...pts.map(p=>p[0])),north=Math.min(...pts.map(p=>p[1])),south=Math.max(...pts.map(p=>p[1]));let changed=0;
 for(let row=Math.max(0,Math.floor((north-mesh.north)/mesh.step));row<mesh.rows&&mesh.north+row*mesh.step<=south;row++)for(let col=Math.max(0,Math.floor((west-mesh.west)/mesh.step));col<mesh.columns&&mesh.west+col*mesh.step<=east;col++){
  const x=mesh.west+col*mesh.step,z=mesh.north+row*mesh.step;
  // Inside a Bio ring the ground is the 1F pad: footpath grading (e.g. 444867697) used to pull it down between shell and ring.
  if(bioRings.some(r=>ringDistance(x,z,r)===0)){mesh.heights[row*mesh.columns+col]=site.base+source.lift;changed++;continue;}
  // Inside the terrace the ground is clipped from view, but its vertices still shape the triangles across the terrace edge:
  // keep them on the terrace's linear fall so the hillside outside does not sag below the terrace sides.
  if(terraceRing&&ringDistance(x,z,terraceRing)===0){mesh.heights[row*mesh.columns+col]=site.terraceLine(x,z)-.05;changed++;continue;}
  const t=site.target(x,z);if(!t||t.weight<=0)continue;
  if(network.onMotorRoad(x,z)||network.siteLevelAt(x,z)!==null||areas.some(a=>ringDistance(x,z,a.ring)===0)||structures.some(r=>ringDistance(x,z,r)===0))continue;
  const r=network.nearest(x,z,true);if(r&&!r.segment.route.style.path&&r.segment.route.osm!==source.road&&r.d<=r.width/2+source.upBand)continue;
  const i=row*mesh.columns+col;mesh.heights[i]+=(t.h-mesh.heights[i])*t.weight;changed++;}
 return changed;
}

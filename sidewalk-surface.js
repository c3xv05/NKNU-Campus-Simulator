import {gradeGrid} from './grade-grid.js';
import {SIDEWALK_RISE,ROAD_SURFACE_LIFT} from './sidewalk-layout.js';
import {sidewalkRaises} from './data/sidewalk-raises.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const insideRing=(x,z,r)=>{let o=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const [ax,az]=r[i],[bx,bz]=r[j];if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)o=!o;}return o;};
// Extra lift of selected walkway areas (data/sidewalk-raises.js, e.g. the S07/S20/S22 island, user 2026-12-11):
// +max where the plain walkway is at or below `low`, fading with a smoothstep to 0 at `high`.
export function sidewalkRaiseAt(x,z,plain,areas=sidewalkRaises){for(const a of areas){if(!insideRing(x,z,a.ring))continue;const t=clamp((a.high-plain)/(a.high-a.low),0,1);return a.max*t*t*(3-2*t);}return 0;}
export function createSidewalkSurface(network,plan,groundHeight=network.groundHeight){
 const roadBaseAt=gradeGrid((x,z)=>network.surfaceHeight(x,z)+ROAD_SURFACE_LIFT,plan.step);const key=(x,z,size)=>Math.floor(x/size)+','+Math.floor(z/size);
 const boundaries=plan.regions.flat(),edgeCells=new Map(),edgeCell=4;
 for(const r of boundaries)for(let i=0;i<r.length;i++){const a=r[i],b=r[(i+1)%r.length],item={a,b};for(let z=Math.floor((Math.min(a[1],b[1])-.3)/edgeCell);z<=Math.floor((Math.max(a[1],b[1])+.3)/edgeCell);z++)for(let x=Math.floor((Math.min(a[0],b[0])-.3)/edgeCell);x<=Math.floor((Math.max(a[0],b[0])+.3)/edgeCell);x++){const k=x+','+z;if(!edgeCells.has(k))edgeCells.set(k,[]);edgeCells.get(k).push(item);}}
 function edgeDistance(x,z){let d=2;const cx=Math.floor(x/edgeCell),cz=Math.floor(z/edgeCell);for(let iz=cz-1;iz<=cz+1;iz++)for(let ix=cx-1;ix<=cx+1;ix++)for(const {a,b} of edgeCells.get(ix+','+iz)||[]){const dx=b[0]-a[0],dz=b[1]-a[1],t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1),0,1);d=Math.min(d,Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t));}return d;}
 const vertices=[],uv=[],edges=[],indices=[],vertexMap=new Map(),triangles=[],triangleCells=new Map(),triCell=4;
 function vertex(x,z){const k=x.toFixed(7)+','+z.toFixed(7);if(vertexMap.has(k))return vertexMap.get(k);const i=vertices.length/3;vertexMap.set(k,i);const plain=roadBaseAt(x,z)+SIDEWALK_RISE;vertices.push(Math.fround(x),Math.fround(plain+sidewalkRaiseAt(x,z,plain)),Math.fround(z));uv.push(x/2.4,z/2.4);edges.push(edgeDistance(x,z));return i;}
 for(const points of plan.triangles){const ids=points.map(p=>vertex(...p));indices.push(...ids);const p=ids.map(i=>[vertices[i*3],vertices[i*3+1],vertices[i*3+2]]),den=(p[1][2]-p[2][2])*(p[0][0]-p[2][0])+(p[2][0]-p[1][0])*(p[0][2]-p[2][2]);if(Math.abs(den)<1e-9)continue;const item={p,den};triangles.push(item);const xs=p.map(p=>p[0]),zs=p.map(p=>p[2]);for(let z=Math.floor(Math.min(...zs)/triCell);z<=Math.floor(Math.max(...zs)/triCell);z++)for(let x=Math.floor(Math.min(...xs)/triCell);x<=Math.floor(Math.max(...xs)/triCell);x++){const k=x+','+z;if(!triangleCells.has(k))triangleCells.set(k,[]);triangleCells.get(k).push(item);}}
 function heightAt(x,z){for(const {p,den} of triangleCells.get(key(x,z,triCell))||[]){const a=((p[1][2]-p[2][2])*(x-p[2][0])+(p[2][0]-p[1][0])*(z-p[2][2]))/den,b=((p[2][2]-p[0][2])*(x-p[2][0])+(p[0][0]-p[2][0])*(z-p[2][2]))/den,c=1-a-b;if(a>=-.00002&&b>=-.00002&&c>=-.00002)return a*p[0][1]+b*p[1][1]+c*p[2][1];}return null;}
  // Crosswalk curb ramps: smoothly slope from roadBase+0.004 at road edge to roadBase+SIDEWALK_RISE at sidewalk edge.
 const rampVertices=[],rampUv=[],tactilePositions=[],rampTriangles=[];
 for(const ramp of plan.curbRamps||[]){
  const [ox,oz]=ramp.origin,[nx,nz]=ramp.dir,depth=ramp.depth||1.5;
  const rampH=(x,z)=>{const t=clamp(((x-ox)*nx+(z-oz)*nz)/depth,0,1);return roadBaseAt(x,z)+.004+(SIDEWALK_RISE-.004)*t;};
  const up=(a,b,c)=>((b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]))>0?[a,c,b]:[a,b,c];
  for(const tri of ramp.triangles){
   const p=up(...tri.map(([x,z])=>[x,rampH(x,z),z]));
   for(const q of p){rampVertices.push(Math.fround(q[0]),Math.fround(q[1]),Math.fround(q[2]));rampUv.push(q[0]/2.4,q[2]/2.4);}
   const den=(p[1][2]-p[2][2])*(p[0][0]-p[2][0])+(p[2][0]-p[1][0])*(p[0][2]-p[2][2]);
   if(Math.abs(den)>=1e-9){const item={p,den};rampTriangles.push(item);const xs=p.map(q=>q[0]),zs=p.map(q=>q[2]);for(let z=Math.floor(Math.min(...zs)/triCell);z<=Math.floor(Math.max(...zs)/triCell);z++)for(let x=Math.floor(Math.min(...xs)/triCell);x<=Math.floor(Math.max(...xs)/triCell);x++){const k=x+','+z;if(!triangleCells.has(k))triangleCells.set(k,[]);triangleCells.get(k).push(item);}}
  }
  // Yellow tactile warning strip (導盲警示磚) near the road edge of the ramp (0.12..0.46 m from road edge).
  const tx=-nz,tz=nx;
  let uMin=Infinity,uMax=-Infinity;
  for(const [x,z] of ramp.ring){const u=(x-ox)*tx+(z-oz)*tz;uMin=Math.min(uMin,u);uMax=Math.max(uMax,u);}
  const pad=.15;
  if(uMax-uMin>.6){
   const pt=(u,s)=>{const x=ox+tx*u+nx*s,z=oz+tz*u+nz*s;return[x,rampH(x,z)+.008,z];};
   const a=pt(uMin+pad,.12),b=pt(uMax-pad,.12),c=pt(uMax-pad,.46),d=pt(uMin+pad,.46);
   for(const q of up(a,b,c))tactilePositions.push(...q);
   for(const q of up(a,c,d))tactilePositions.push(...q);
  }
 }
 const curbPositions=[];
 for(const ring of boundaries)for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length],count=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.625));for(let j=0;j<count;j++){const at=t=>{const x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;return[x,heightAt(x,z)??roadBaseAt(x,z)+SIDEWALK_RISE,z];},p0=at(j/count),q0=at((j+1)/count),dx=q0[0]-p0[0],dz=q0[2]-p0[2],length=Math.hypot(dx,dz)||1,nx=-dz/length,nz=dx/length,sign=heightAt((p0[0]+q0[0])/2+nx*.03,(p0[2]+q0[2])/2+nz*.03)===null?1:-1,top=t=>{const x=t[0]+nx*sign*.03,z=t[2]+nz*sign*.03;return[t[0],Math.max(t[1],groundHeight(x,z)+.04),t[2]];},foot=t=>{const x=t[0]+nx*sign*.03,z=t[2]+nz*sign*.03;return[x,Math.min(t[1]-SIDEWALK_RISE,groundHeight(x,z)-.04),z];},p=top(p0),q=top(q0),r=foot(p0),s=foot(q0);curbPositions.push(...p,...r,...q,...q,...r,...s);}}
 return{vertices,uv,edges,indices,curbPositions,rampVertices,rampUv,tactilePositions,triangles,rampTriangles,heightAt,roadBaseAt,gradeAt:(x,z)=>{const plain=roadBaseAt(x,z)+SIDEWALK_RISE;return plain+sidewalkRaiseAt(x,z,plain);}};
}

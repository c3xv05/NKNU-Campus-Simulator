import {libraryJunctionGrade} from './data/library-junction-grade.js';
// 圖資大樓 Y junction (S04/S05/S13, user 2026-12-18: grade uneven and too steep). Two steps on the current carriageway
// height, returned as one additive offset (0 = unchanged):
// 1. S13 falls at one even grade between the southwest junction core and the Y junction (centre-line lift onto the
//    straight grade, averaged over ±smoothing/2 so the grade changes have no crease, applied across the road with a lateral fade);
// 2. inside the junction disc the surface is replaced by the harmonic (Laplace) surface of its own rim, which removes
//    the fold at the island nose and evens the junction; the rim keeps the original heights, and the inner fade blends
//    the replacement back so the grade has no crease at the rim.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
export function createLibraryJunctionGrade(routes,current,config=libraryJunctionGrade){
 const route=routes.find(r=>r.osm===config.s13.road);if(!route)return null;
 const P=route.points,st=[0];for(let i=1;i<P.length;i++)st.push(st.at(-1)+Math.hypot(P[i].x-P[i-1].x,P[i].z-P[i-1].z));
 const pointAt=s=>{s=clamp(s,0,st.at(-1));let i=1;while(i<P.length-1&&st[i]<s)i++;const t=(s-st[i-1])/((st[i]-st[i-1])||1);return[P[i-1].x+(P[i].x-P[i-1].x)*t,P[i-1].z+(P[i].z-P[i-1].z)*t];};
 const c=config.s13,hs=current(...pointAt(c.start)),he=current(...pointAt(c.end));
 const lift=s=>s<=c.start||s>=c.end?0:hs+(he-hs)*(s-c.start)/(c.end-c.start)-current(...pointAt(s));
 const cache=new Map(),centreOffset=s=>{const k=Math.round(s*4);if(cache.has(k))return cache.get(k);let sum=0,n=0;for(let i=-4;i<=4;i++){const w=5-Math.abs(i);sum+=lift(k/4+i*c.smoothing/4)*w;n+=w;}const v=sum/n;cache.set(k,v);return v;};
 const reach=c.fade+1;
 function lane(x,z){let best=null;for(let i=1;i<P.length;i++){const p=P[i-1],q=P[i],dx=q.x-p.x,dz=q.z-p.z,l2=dx*dx+dz*dz||1,t=clamp(((x-p.x)*dx+(z-p.z)*dz)/l2,0,1),d=Math.hypot(x-p.x-dx*t,z-p.z-dz*t);if(!best||d<best.d)best={d,s:st[i-1]+t*(st[i]-st[i-1])};}
  if(!best||best.d>=reach||best.s<c.start-c.smoothing||best.s>c.end+c.smoothing)return{offset:0,weight:0,station:best?.s};const w=1-smooth((best.d-c.core)/(c.fade-c.core));return{offset:w?w*centreOffset(best.s):0,weight:w,station:best.s};}
 const field=(x,z)=>current(x,z)+lane(x,z).offset;
 // Harmonic surface of the junction disc on a 1 m grid (SOR), rim values from the S13-corrected field.
 const {center:[cx,cz],radius:R,blend}=config.disc,N=Math.ceil(R)+1,size=2*N+1,grid=new Float64Array(size*size),fixed=new Uint8Array(size*size);
 // Roads whose own cross sections must stay as they are (S05: level walkways across the road) are held as rim too.
 const keep=(config.disc.keepRoads||[]).flatMap(({road,left,right})=>routes.filter(r=>r.osm===road).map(r=>({points:r.points,left,right})));
 // left/right: reach on each side of the travel direction (positive cross product = left).
 // keepGap: how far past the reach the junction surface takes over (soft, so the offset has no step at the edge).
 const keepGap=config.disc.keepGap||3,keepDepth=(x,z)=>{let m=-Infinity;for(const {points,left,right} of keep){let best=null;for(let i=1;i<points.length;i++){const p=points[i-1],q=points[i],dx=q.x-p.x,dz=q.z-p.z,l2=dx*dx+dz*dz||1,t=clamp(((x-p.x)*dx+(z-p.z)*dz)/l2,0,1),d=Math.hypot(x-p.x-dx*t,z-p.z-dz*t);if(!best||d<best.d)best={d,side:dx*(z-p.z)-dz*(x-p.x)};}if(best)m=Math.max(m,(best.side>0?left:right)-best.d);}return m;};
 const kept=(x,z)=>keepDepth(x,z)>0,keepWeight=(x,z)=>smooth((-keepDepth(x,z))/keepGap);
 for(let j=0;j<size;j++)for(let i=0;i<size;i++){const x=cx+i-N,z=cz+j-N,k=j*size+i;grid[k]=field(x,z);fixed[k]=Math.hypot(x-cx,z-cz)>=R||kept(x,z)?1:0;}
 for(let it=0;it<config.disc.iterations;it++)for(let j=1;j<size-1;j++)for(let i=1;i<size-1;i++){const k=j*size+i;if(fixed[k])continue;grid[k]+=1.85*((grid[k-1]+grid[k+1]+grid[k-size]+grid[k+size])/4-grid[k]);}
 const harmonic=(x,z)=>{const u=x-cx+N,v=z-cz+N,i=clamp(Math.floor(u),0,size-2),j=clamp(Math.floor(v),0,size-2),fu=u-i,fv=v-j,k=j*size+i;return grid[k]*(1-fu)*(1-fv)+grid[k+1]*fu*(1-fv)+grid[k+size]*(1-fu)*fv+grid[k+size+1]*fu*fv;};
 function sample(x,z){const l=lane(x,z),r=Math.hypot(x-cx,z-cz);let offset=l.offset,weight=l.weight;
  if(r<R){const w=(1-smooth((r-(R-blend))/blend))*keepWeight(x,z);if(w){offset+=w*(harmonic(x,z)-field(x,z));weight=Math.max(weight,w);}}
  return{offset,weight:offset===0?0:weight,station:l.station};}
 return{config,route,stations:st,pointAt,startHeight:hs,endHeight:he,harmonic,sample,offset:(x,z)=>sample(x,z).offset};
}

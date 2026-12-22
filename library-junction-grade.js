import {libraryJunctionGrade} from './data/library-junction-grade.js';
// 圖資大樓 Y junction (S04/S05/S13, user 2026-12-18: grade uneven and too steep). Two steps on the current carriageway
// height, returned as one additive offset (0 = unchanged):
// 1. S13 falls at one even grade between the southwest junction core and the Y junction (centre-line lift onto the
//    straight grade, averaged over ±smoothing/2 so the grade changes have no crease, applied across the road with a lateral fade);
// 2. inside the junction disc the surface is replaced by the harmonic (Laplace) surface of its own rim, which removes
//    the fold at the island nose and evens the junction; the rim keeps the original heights, and the inner fade blends
//    the replacement back so the grade has no crease at the rim.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
function keeper(routes,d){
 // Roads whose own cross sections must stay as they are (S05: level walkways across the road): weight 0 within
 // left/right metres of the centre line (positive cross product = left), easing back to 1 over keepGap metres.
  const keep=(d.keepRoads||[]).flatMap(({road,left,right})=>routes.filter(r=>r.osm===road).map(r=>({points:r.points,left,right})));
  const keepGap=d.keepGap||3,keepDepth=(x,z)=>{let m=-Infinity;for(const {points,left,right} of keep){let best=null;for(let i=1;i<points.length;i++){const p=points[i-1],q=points[i],dx=q.x-p.x,dz=q.z-p.z,l2=dx*dx+dz*dz||1,t=clamp(((x-p.x)*dx+(z-p.z)*dz)/l2,0,1),dd=Math.hypot(x-p.x-dx*t,z-p.z-dz*t);if(!best||dd<best.d)best={d:dd,side:dx*(z-p.z)-dz*(x-p.x)};}if(best)m=Math.max(m,(best.side>0?left:right)-best.d);}return m;};
  const keepWeight=keep.length?(x,z)=>smooth((-keepDepth(x,z))/keepGap):()=>1;
  return{keepDepth,keepWeight,any:keep.length>0};
}
export function createLibraryJunctionGrade(routes,current,config=libraryJunctionGrade,onMotorRoad=null){
 const route=routes.find(r=>r.osm===config.s13.road);if(!route)return null;
 const P=route.points,st=[0];for(let i=1;i<P.length;i++)st.push(st.at(-1)+Math.hypot(P[i].x-P[i-1].x,P[i].z-P[i-1].z));
 const pointAt=s=>{s=clamp(s,0,st.at(-1));let i=1;while(i<P.length-1&&st[i]<s)i++;const t=(s-st[i-1])/((st[i]-st[i-1])||1);return[P[i-1].x+(P[i].x-P[i-1].x)*t,P[i-1].z+(P[i].z-P[i-1].z)*t];};
 // Kerb corner (config.kerbsAfter, user 2026-12-18 follow-up: the bend from the fan-plaza bay into S13 bulged into a
 // short crest): every line parallel to the kerb, at signed offset d, gets one cubic (Hermite) vertical curve over the
 // whole corner that keeps its own heights and grades at both ends, i.e. the longest, roundest crest those end grades
 // allow. The lift fades out across the kerb between core and fade metres (outer: the kerb tiles' side, narrower).
 function makeKerb(k,base){
  const L=k.line,ks=[0];for(let i=1;i<L.length;i++)ks.push(ks.at(-1)+Math.hypot(L[i][0]-L[i-1][0],L[i][1]-L[i-1][1]));const total=ks.at(-1);
  const seg=i=>{const [ax,az]=L[i-1],[bx,bz]=L[i],l=Math.hypot(bx-ax,bz-az);return[-(bz-az)/l,(bx-ax)/l];};
  const vn=L.map((_,i)=>{const a=seg(Math.max(1,i)),b=seg(Math.min(L.length-1,i+1)),x=a[0]+b[0],z=a[1]+b[1],l=Math.hypot(x,z);return[x/l,z/l];});
  const at=(s,d)=>{s=clamp(s,0,total);let i=1;while(i<L.length-1&&ks[i]<s)i++;const t=(s-ks[i-1])/((ks[i]-ks[i-1])||1),nx=vn[i-1][0]+(vn[i][0]-vn[i-1][0])*t,nz=vn[i-1][1]+(vn[i][1]-vn[i-1][1])*t,nl=Math.hypot(nx,nz);
   return[L[i-1][0]+(L[i][0]-L[i-1][0])*t+d*nx/nl,L[i-1][1]+(L[i][1]-L[i-1][1])*t+d*nz/nl];};
  const lines=new Map(),line=q=>{if(lines.has(q))return lines.get(q);const d=q/4,h=s=>base(...at(s,d)),h0=h(0),h1=h(total),m0=(h(3)-h0)/3,m1=(h1-h(total-3))/3,memo=new Map();
   const f=s=>{const r=Math.round(s*4);if(memo.has(r))return memo.get(r);const t=r/4/total,t2=t*t,t3=t2*t,v=(2*t3-3*t2+1)*h0+(t3-2*t2+t)*m0*total+(-2*t3+3*t2)*h1+(t3-t2)*m1*total-h(r/4);memo.set(r,v);return v;};lines.set(q,f);return f;};
  const lift=(s,d)=>{const q=Math.floor(d*4),u=d*4-q;return line(q)(s)*(1-u)+line(q+1)(s)*u;};
  let west=Infinity,east=-Infinity,north=Infinity,south=-Infinity;for(const [x,z] of L){west=Math.min(west,x);east=Math.max(east,x);north=Math.min(north,z);south=Math.max(south,z);}
  const reach=k.fade+1;
  const locate=(x,z)=>{if(x<west-reach||x>east+reach||z<north-reach||z>south+reach)return{w:0};let best=null;for(let i=1;i<L.length;i++){const [px,pz]=L[i-1],[qx,qz]=L[i],dx=qx-px,dz=qz-pz,l2=dx*dx+dz*dz||1,t=clamp(((x-px)*dx+(z-pz)*dz)/l2,0,1),d=Math.hypot(x-px-dx*t,z-pz-dz*t);if(!best||d<best.d)best={d,side:Math.sign(dx*(z-pz)-dz*(x-px))||1,s:ks[i-1]+t*(ks[i]-ks[i-1]),end:(t===0&&i===1)||(t===1&&i===L.length-1)};}
   const d=best.side*best.d,outer=k.outer&&d*k.outer.side>0,core=outer?k.outer.core:k.core,fade=outer?k.outer.fade:k.fade;
   if(best.end||best.d>=fade)return{w:0};const along=smooth(best.s/2)*smooth((total-best.s)/2);return{w:(1-smooth((best.d-core)/(fade-core)))*along,s:best.s,d};};
  const kept=keeper(routes,k),wAt=(x,z)=>{const l=locate(x,z);return l.w?{...l,w:l.w*kept.keepWeight(x,z)}:l;};
  const height=(x,z)=>{const h=base(x,z),{w,s,d}=wAt(x,z);return w?h+w*lift(s,d):h;};
  return{height,weight:(x,z)=>wAt(x,z).w};
 }
 const kerbs=[],prepared=current;
 const c=config.s13,hs=prepared(...pointAt(c.start)),he=prepared(...pointAt(c.end));
 // Centre-line target: the straight grade between start and end, the prepared heights outside; averaged over
 // ±smoothing/2 to round the two grade changes. Eased in below the start so the southwest junction core is untouched.
 const piece=s=>s<=c.start||s>=c.end?prepared(...pointAt(s)):hs+(he-hs)*(s-c.start)/(c.end-c.start);
 const cache=new Map(),centreOffset=s=>{const k=Math.round(s*4);if(cache.has(k))return cache.get(k);const sq=k/4;let sum=0,n=0;for(let i=-4;i<=4;i++){const w=5-Math.abs(i);sum+=piece(sq+i*c.smoothing/4)*w;n+=w;}
  const v=(sum/n-prepared(...pointAt(sq)))*smooth((sq-(c.start-c.smoothing/2))/(c.smoothing/2));cache.set(k,v);return v;};
 const reach=c.fade+1;
 function lane(x,z){let best=null,limit=Infinity;for(let i=1;i<P.length;i++){const p=P[i-1],q=P[i],dx=q.x-p.x,dz=q.z-p.z,l2=dx*dx+dz*dz||1,t=clamp(((x-p.x)*dx+(z-p.z)*dz)/l2,0,1),ex=x-p.x-dx*t,ez=z-p.z-dz*t;if(ex*ex+ez*ez>limit)continue;const d=Math.hypot(ex,ez);if(!best||d<best.d){best={d,s:st[i-1]+t*(st[i]-st[i-1])};limit=d*d*(1+1e-9);}}
  if(!best||best.d>=reach||best.s<c.start-c.smoothing||best.s>c.end+c.smoothing)return{offset:0,weight:0,station:best?.s,distance:best?.d};const w=1-smooth((best.d-c.core)/(c.fade-c.core));return{offset:w?w*centreOffset(best.s):0,weight:w,station:best.s,distance:best.d};}
 const field=(x,z)=>prepared(x,z)+lane(x,z).offset;
 // Harmonic surface of a disc on a 1 m grid (SOR), rim values from the field it smooths. Discs apply in order, each
 // to the result of the ones before (config.discs: the junction, then the kerb corner crest towards S13).
 function makeDisc(d,base){
  const [cx,cz]=d.center,R=d.radius,blend=d.blend,N=Math.ceil(R)+1,size=2*N+1,grid=new Float64Array(size*size),fixed=new Uint8Array(size*size);
  // Roads whose own cross sections must stay as they are (S05: level walkways across the road) are held as rim too.
  // left/right: reach on each side of the travel direction (positive cross product = left); keepGap: soft hand-over.
  const {keepDepth,keepWeight}=keeper(routes,d),keep={length:(d.keepRoads||[]).length};
  // mask (d.roadMargin): only the asphalt and the paving within roadMargin metres of it take part; the lawn and hillside
  // beyond neither move nor pull the paving (natural edge), so a crest along a kerb is rounded, not dragged to the slope.
  const inside=new Uint8Array(size*size).fill(1);
  if(d.roadMargin!==undefined&&onMotorRoad){const road=new Uint8Array(size*size);for(let j=0;j<size;j++)for(let i=0;i<size;i++)road[j*size+i]=onMotorRoad(cx+i-N,cz+j-N)?1:0;const m=Math.ceil(d.roadMargin);
   for(let j=0;j<size;j++)for(let i=0;i<size;i++){let hit=0;for(let b=-m;b<=m&&!hit;b++)for(let a=-m;a<=m&&!hit;a++){if(a*a+b*b>d.roadMargin*d.roadMargin)continue;const ii=i+a,jj=j+b;if(ii>=0&&jj>=0&&ii<size&&jj<size&&road[jj*size+ii])hit=1;}inside[j*size+i]=hit;}}
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){const x=cx+i-N,z=cz+j-N,k=j*size+i;grid[k]=base(x,z);let held=false;if(d.holdS13){const l=lane(x,z);held=l.distance<d.holdS13&&l.station<=(d.holdTo??c.end);}fixed[k]=Math.hypot(x-cx,z-cz)>=R||(keep.length&&keepDepth(x,z)>0)||held||!inside[k]?1:0;}
  for(let it=0;it<d.iterations;it++)for(let j=1;j<size-1;j++)for(let i=1;i<size-1;i++){const k=j*size+i;if(fixed[k]&&inside[k])continue;if(!inside[k])continue;let sum=0,n=0;for(const q of [k-1,k+1,k-size,k+size])if(inside[q]){sum+=grid[q];n++;}if(n)grid[k]+=1.85*(sum/n-grid[k]);}
  // Lawn just outside the mask follows the nearest paving offset, so the terrain blend sees no step.
  const offsetGrid=new Float64Array(size*size);for(let k=0;k<size*size;k++)offsetGrid[k]=inside[k]?grid[k]-base(cx+(k%size)-N,cz+Math.floor(k/size)-N):0;
  if(d.roadMargin!==undefined&&onMotorRoad){for(let pass=0;pass<6;pass++)for(let j=1;j<size-1;j++)for(let i=1;i<size-1;i++){const k=j*size+i;if(inside[k])continue;let sum=0,n=0;for(const q of [k-1,k+1,k-size,k+size]){sum+=offsetGrid[q];n++;}offsetGrid[k]=sum/n*.85;}
   for(let k=0;k<size*size;k++)if(!inside[k])grid[k]=base(cx+(k%size)-N,cz+Math.floor(k/size)-N)+offsetGrid[k];}
  const harmonic=(x,z)=>{const u=x-cx+N,v=z-cz+N,i=clamp(Math.floor(u),0,size-2),j=clamp(Math.floor(v),0,size-2),fu=u-i,fv=v-j,k=j*size+i;return grid[k]*(1-fu)*(1-fv)+grid[k+1]*fu*(1-fv)+grid[k+size]*(1-fu)*fv+grid[k+size+1]*fu*fv;};
  const weight=(x,z)=>{const r=Math.hypot(x-cx,z-cz);return r<R?(1-smooth((r-(R-blend))/blend))*keepWeight(x,z):0;};
  const height=(x,z)=>{const h=base(x,z),w=weight(x,z);return w?h+w*(harmonic(x,z)-h):h;};
  return{height,weight,harmonic};
 }
 let surface=field;const discs=[...kerbs];for(const d of config.discs){const disc=makeDisc(d,surface);discs.push(disc);surface=disc.height;}
 // Kerb crests rounded last (config.kerbsAfter), on top of the junction surface.
 for(const k of config.kerbsAfter||[]){const kerb=makeKerb(k,surface);discs.push(kerb);surface=kerb.height;}
 function sample(x,z){const l=lane(x,z);let weight=l.weight;for(const d of discs)weight=Math.max(weight,d.weight(x,z));
  if(!weight)return{offset:0,weight:0,station:l.station};const offset=surface(x,z)-current(x,z);return{offset,weight:offset===0?0:weight,station:l.station};}
 return{config,route,stations:st,pointAt,startHeight:hs,endHeight:he,discs,sample,offset:(x,z)=>sample(x,z).offset};
}

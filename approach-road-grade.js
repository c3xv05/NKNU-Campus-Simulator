import {approachRoadGrade} from './data/approach-road-grade.js';
// Additive height offset that gives the small roads behind 高斯 one even grade each and one shared junction height.
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
export function createApproachRoadGrade(routes,height,config=approachRoadGrade){
 const find=id=>routes.find(r=>r.osm===id),main=find(config.mainRoad.road);if(!main||config.chains.some(c=>c.roads.some(id=>!find(id))))return null;
 const chains=[];let junction=null;
 for(const c of config.chains){
  const points=[];for(const id of c.roads)for(const p of find(id).points)if(!points.length||Math.hypot(p.x-points.at(-1).x,p.z-points.at(-1).z)>.01)points.push({x:p.x,z:p.z});
  const s=[0];for(let i=1;i<points.length;i++)s.push(s.at(-1)+Math.hypot(points[i].x-points[i-1].x,points[i].z-points[i-1].z));
  const base=points.map(p=>height(p.x,p.z)),baseAt=q=>{for(let i=1;i<s.length;i++)if(q<=s[i])return base[i-1]+(base[i]-base[i-1])*(q-s[i-1])/(s[i]-s[i-1]);return base.at(-1);};
  const atJunction=c.start==='junction',from=atJunction?0:c.start,to=s.at(-1)+c.end;if(to-from<10||(atJunction&&!junction))return null;
  const h0=atJunction?junction.h:baseAt(from),h1=baseAt(to),piece=q=>q<=from?(atJunction?h0:baseAt(q)):q>=to?baseAt(q):h0+(h1-h0)*(q-from)/(to-from);
  // Averaging over +-smoothing m rounds the grade changes into short vertical curves.
  const target=q=>{const w=atJunction?Math.min(config.smoothing,q):config.smoothing;let sum=0,n=0;for(let k=-3;k<=3;k++){const wt=4-Math.abs(k);sum+=piece(q+k*w/3)*wt;n+=wt;}return sum/n;};
  const offsets=points.map((p,i)=>s[i]<=from-config.smoothing||s[i]>=to+config.smoothing?0:target(s[i])-base[i]);
  if(!junction){const end=find(c.roads[0]).points.at(-1),i=points.findIndex(p=>Math.hypot(p.x-end.x,p.z-end.z)<.01);junction={x:end.x,z:end.z,h:base[i]+offsets[i]};}
  chains.push({points,stations:s,offsets,from,to,grade:(h1-h0)/(to-from),target});
 }
 let west=Infinity,east=-Infinity,north=Infinity,south=-Infinity;for(const c of chains)c.points.forEach(p=>{west=Math.min(west,p.x);east=Math.max(east,p.x);north=Math.min(north,p.z);south=Math.max(south,p.z);});
 west-=config.fade;east+=config.fade;north-=config.fade;south+=config.fade;
 const nearest=(points,x,z)=>{let best=null;for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1))),d=Math.hypot(x-a.x-dx*t,z-a.z-dz*t);if(!best||d<best.d)best={d,i,t};}return best;};
 const mainPoints=main.points.filter(p=>p.x>west-20&&p.x<east+20&&p.z>north-20&&p.z<south+20);
 function sample(x,z){
  if(x<west||x>east||z<north||z>south)return{offset:0,weight:0};
  let sum=0,total=0,closest=Infinity;
  for(const c of chains){const q=nearest(c.points,x,z);if(q.d>=config.fade)continue;closest=Math.min(closest,q.d);const w=1/(q.d*q.d+.05)**2;sum+=w*(c.offsets[q.i-1]+(c.offsets[q.i]-c.offsets[q.i-1])*q.t);total+=w;}
  if(!total)return{offset:0,weight:0};
  const m=config.mainRoad,keep=smooth((nearest(mainPoints,x,z).d-m.clear)/(m.full-m.clear)),weight=(1-smooth((closest-config.core)/(config.fade-config.core)))*keep,offset=sum/total;
  return{offset:offset*weight,weight:Math.abs(offset)<1e-6?0:weight};
 }
 return{config,chains,junction,sample,offset:(x,z)=>sample(x,z).offset};
}

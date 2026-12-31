import {qingxinGrade} from './data/qingxin-grade.js';
import {qingxinSouthGrade} from './data/qingxin-south-grade.js';
// One additive height field for 清心路, the 環手星月大道 loop south of the 操場 and the ground beside them (user 2026-12-27: follow the
// real elevations). terrain.js adds it to the ground and roads.js to the shared road surface, so asphalt, sidewalks, lawn and
// walking move together. Lines with offset 0 hold the neighbouring roads (S01, S04, S13, ...) where they are.
const ease=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
const basis=t=>[(1-t)**3/6,(3*t**3-6*t*t+4)/6,(-3*t**3+3*t*t+3*t+1)/6,t**3/6];
// Evaluates one generated field {road:{core,fade,lines},hill:{...}}.
function createField({road,hill}){
const reach=road.fade+4,CELL=16,cells=new Map(),bucket=(x,z)=>Math.floor(x/CELL)*4096+Math.floor(z/CELL);
for(const line of road.lines)for(let i=1;i<line.length;i++){const a=line[i-1],b=line[i],s=[a[0],a[1],a[2],b[0]-a[0],b[1]-a[1],b[2]-a[2]];
 for(let u=Math.floor((Math.min(a[0],b[0])-reach)/CELL);u<=Math.floor((Math.max(a[0],b[0])+reach)/CELL);u++)for(let v=Math.floor((Math.min(a[1],b[1])-reach)/CELL);v<=Math.floor((Math.max(a[1],b[1])+reach)/CELL);v++){const k=u*4096+v;if(!cells.has(k))cells.set(k,[]);cells.get(k).push(s);}}
const box=[hill.x0+hill.step,hill.z0+hill.step,hill.x0+hill.step*(hill.columns-2),hill.z0+hill.step*(hill.rows-2)];
function hillOffset(x,z){if(x<=box[0]||x>=box[2]||z<=box[1]||z>=box[3])return 0;   // uniform cubic B-spline: no creases on the slope
 const u=(x-hill.x0)/hill.step,v=(z-hill.z0)/hill.step,i=Math.floor(u),j=Math.floor(v),a=basis(u-i),b=basis(v-j);let h=0;
 for(let r=0;r<4;r++)for(let c=0;c<4;c++)h+=a[c]*b[r]*hill.offsets[(j-1+r)*hill.columns+i-1+c];return h;}
return function(x,z){
 const slope=hillOffset(x,z),near=cells.get(bucket(x,z));if(!near)return slope;
 // Distance-weighted over all lines within reach (weight falls to zero there), so neither bends nor junctions make a step.
 let best=Infinity,sum=0,total=0;
 for(const [ax,az,ah,dx,dz,dh] of near){const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz))),d=(x-ax-dx*t)**2+(z-az-dz*t)**2,f=1-d/(reach*reach);if(f<=0)continue;best=Math.min(best,d);const w=f*f*Math.hypot(dx,dz)/(d+4)**3;sum+=w*(ah+dh*t);total+=w;}
 if(!total)return slope;const offset=sum/total;
 return offset+(slope-offset)*ease(road.core,road.fade,Math.sqrt(best));
}
}
export const qingxinOffset=createField(qingxinGrade);
// The south stretch from the gate circle eastward (user 2026-12-31, facilities/qingxin-south): the same rule, its own option.
export const qingxinSouthOffset=createField(qingxinSouthGrade);

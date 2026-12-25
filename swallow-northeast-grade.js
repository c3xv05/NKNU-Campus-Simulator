import {swallowNortheastGrade} from './data/swallow-northeast-grade.js';
// One additive height field for 環手星月大道 northeast of 燕窩 and the hillside outside it (user 2026-12-24/25). terrain.js adds it
// to the ground and roads.js to the shared road surface, so asphalt, sidewalks, lawn and walking all move by the same amount and
// no step or gap can open between them. It is zero at both road ends, at the building pads and at the 操場.
const ease=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
const {road,hill}=swallowNortheastGrade,line=road.points;   // [x, z, offset] about every 4 m along the centre line
const box=[hill.x0+hill.step,hill.z0+hill.step,hill.x0+hill.step*(hill.columns-2),hill.z0+hill.step*(hill.rows-2)];
const reach=[Math.min(...line.map(p=>p[0]))-road.fade,Math.min(...line.map(p=>p[1]))-road.fade,Math.max(...line.map(p=>p[0]))+road.fade,Math.max(...line.map(p=>p[1]))+road.fade];
const basis=t=>[(1-t)**3/6,(3*t**3-6*t*t+4)/6,(-3*t**3+3*t*t+3*t+1)/6,t**3/6];
function hillOffset(x,z){if(x<=box[0]||x>=box[2]||z<=box[1]||z>=box[3])return 0;   // uniform cubic B-spline: no creases on the slope
 const u=(x-hill.x0)/hill.step,v=(z-hill.z0)/hill.step,i=Math.floor(u),j=Math.floor(v),a=basis(u-i),b=basis(v-j);let h=0;
 for(let r=0;r<4;r++)for(let c=0;c<4;c++)h+=a[c]*b[r]*hill.offsets[(j-1+r)*hill.columns+i-1+c];return h;}
export function swallowNortheastOffset(x,z){
 const slope=hillOffset(x,z);if(x<reach[0]||z<reach[1]||x>reach[2]||z>reach[3])return slope;
 // Distance-weighted over the centre line, so there is no jump where two stretches of the bend are equally near.
 let best=Infinity,sum=0,total=0;
 for(let i=1;i<line.length;i++){const a=line[i-1],b=line[i],dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz))),d=(x-a[0]-dx*t)**2+(z-a[1]-dz*t)**2,w=1/(d+1)**3;best=Math.min(best,d);sum+=w*(a[2]+(b[2]-a[2])*t);total+=w;}
 const offset=sum/total;
 // Level across the carriageway and its sidewalks (core), then over to the hillside.
 return offset+(slope-offset)*ease(road.core,road.fade,Math.sqrt(best));
}

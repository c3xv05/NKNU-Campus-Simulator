// B05 理學院演講廳 follows the B1 and 1F sheets: 13 risers, 14 seat rows of 10 + 13 + 10, half steps in four aisles, one open void (2026-12-24).
import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createPlanSurface,ZHILI_OSM} from '../buildings/zhili/interior.js';
const d=JSON.parse(readFileSync(new URL('../buildings/zhili/interior.json',import.meta.url))),[B,F]=d.floors,T=d.transform,W=(x,y)=>[T.a*x-T.b*y+T.tx,T.b*x+T.a*y+T.tz];
const seats=[...B.pieces,...F.pieces].filter(p=>p.room==='理學院階梯教室');assert.equal(seats.length,14*33);
const rows=new Map();for(const s of seats)rows.set(s.at[0],(rows.get(s.at[0])||0)+1);assert.equal(rows.size,14);assert([...rows.values()].every(n=>n===33));
assert(!B.furniture.some(f=>f.room==='理學院階梯教室'),'the old block seats are gone');
const s=createPlanSurface({places:[{osm:ZHILI_OSM}],buildings:[],zhiliInterior:d},{platformHeight:()=>0,height:()=>0},ZHILI_OSM);
const H=d.floorHeight,step=H/13;
function walk(points,y,r=.3){let last=y,max=0;for(let k=1;k<points.length;k++){const[a,b]=[points[k-1],points[k]],n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.04);
 for(let i=1;i<=n;i++){const p=W(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n);assert(!s.blocked(...p,r,last),`blocked near ${(a[0]+(b[0]-a[0])*i/n).toFixed(2)},${(a[1]+(b[1]-a[1])*i/n).toFixed(2)} y ${last.toFixed(2)}`);const h=s.supportAt(...p,last);assert(h!==null,'support');max=Math.max(max,Math.abs(h-last));last=h;}}return[last,max];}
for(const y of[21.3,26.85,33.9,39.5]){const[top,rise]=walk([[8.5,y],[24.9,y]],-H+.08);assert(Math.abs(top)<.12,'aisle reaches 1F');assert(rise<step*.52,'aisle steps are half a riser');const[low]=walk([[24.9,y],[8.5,y]],top);assert(Math.abs(low+H)<.12,'and back down');}
// seats block on their own level only: the car park under the top rows stays free, the drawn B04 wall still closes it
assert(s.blocked(...W(22.95,30),.3,.05-step),'seat in row 13');assert(!s.blocked(...W(22.95,28),.3,-H+.08),'car park below');assert(s.blocked(...W(21.45,28),.3,-H+.08),'B04 wall');
// the void is one opening: no 1F floor left between the seating and the stage
for(const p of[[6.55,30],[6.2,25.6],[6.2,35.4],[12,30],[3,30]])assert.equal(s.supportAt(...W(...p),.08),null,'no 1F floor over '+p);
assert(Math.abs(s.supportAt(...W(22.5,30),.08)+step-.08)<.02,'row 13 stands one riser below 1F');
for(const p of[[23.5,30],[4,22.5],[4,38.5]])assert(Math.abs(s.supportAt(...W(...p),.08))<.12,'1F floor at '+p);
console.log('zhili hall ok');

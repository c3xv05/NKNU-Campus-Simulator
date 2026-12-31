import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHepingWorld} from '../heping-world.js';
const d=JSON.parse(readFileSync(new URL('../campuses/heping/campus.json',import.meta.url))),world=createHepingWorld(d);
assert.equal(d.id,'heping');assert(d.buildings.length>=21);assert.equal(d.excludedSchool,179137001);
const byId=Object.fromEntries(d.buildings.map(b=>[b.id,b]));
assert.equal(byId['179221556'].levels,10);assert.equal(byId['179221556'].height,41);assert.equal(byId['179221556'].tiers.length,6);assert.equal(byId['179221556'].groundRings.length,4);
assert.equal(byId['179221838'].levels,9);assert(byId['179221838'].tiers.length>30);
assert.equal(byId['179221553'].levels,5);assert.equal(byId['179221555'].levels,5);assert.equal(byId['179221946'].levels,5);
assert.equal(byId['179221841'].levels,4);assert.equal(byId['179221837'].levels,4);
assert.equal(byId['340553026'].levels,4);assert(byId['340553026'].tiers.some(t=>t.holes?.length===2),'綜合大樓: two courtyards');
assert.equal(byId['art-building'].name,'藝術大樓');assert.equal(byId['art-building'].levels,4);assert.equal(byId['art-building'].tiers[0].holes.length,1);assert(!byId['1562623205'],'shed not on the 2024 orthophoto');
assert.equal(byId['swimming-pool-house'].name,'游泳池更衣室');assert.equal(byId['swimming-pool-house'].levels,1);
assert.equal(byId['179163373'].levels,3);assert(Math.abs(byId['179163373'].height-22.1)<.01);assert.equal(byId['179222424'].levels,7);
assert.equal(byId['179222427'].name,'給水池');
for(const b of d.buildings)if(b.tiers)for(const t of b.tiers){assert(t.y1>t.y0&&t.y1<=b.height+1e-6,`${b.id} tier bounds`);assert(t.ring.length>=3);}
for(const place of [{name:'spawn',position:d.spawn},...d.places])for(const radius of [.35,.8])assert(!world.blocked(...place.position,radius),`${place.name}: safe arrival ${radius}`);
for(const b of d.buildings)for(const g of b.groundRings||[b.ring])assert(world.blocked(...g[0],.35),b.id);
// Outer buildings (user 2026-12-25): every pane and part lies within its building's height, panes have a length, and no roof covers a courtyard.
const inside=(r,x,z)=>{let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const[a,b]=r[i],[p,q]=r[j];if((b>z)!==(q>z)&&x<(p-a)*(z-b)/(q-b)+a)c=!c;}return c;};
const grid=(u,v)=>{const a=-Math.PI/9;return[u*Math.cos(a)-v*Math.sin(a),u*Math.sin(a)+v*Math.cos(a)];};
const outer=['179221946','340553026','art-building','179221837','179221841','179221838','179163373','179222424','research-old','swimming-pool-house','179221947','179221945','179221948','179221882','179222579','179222580','179221687','staff-west-2','staff-east-2','staff-south-1','staff-south-2','staff-south-3'];
for(const id of outer){const b=byId[id],f=b.facade;assert(f.glass.length>10,id+' windows');
 for(const[x0,z0,x1,z1,y0,y1]of f.glass)assert(y0>=0&&y1>y0&&y1<=b.height&&Math.hypot(x1-x0,z1-z0)>.15,id+' pane');
 for(const p of[...f.parts,...f.columns])assert(p.y1>p.y0&&p.y1<=b.height+.3,id+' part');}
for(const[id,u,v]of[['340553026',159.7,-185.5],['340553026',159.7,-126.7],['art-building',-94,152],['179221947',-111,-193],['179221948',-30,-190]])for(const t of[...byId[id].tiers,...byId[id].facade.parts])if(t.y1>1){const p=grid(u,v);assert(!inside(t.ring,...p)||(t.holes||[]).some(h=>inside(h,...p)),`${id}: courtyard covered at ${t.y0}`);}
{const p=grid(-112.5,102);assert(byId['179221838'].tiers.some(t=>t.y0>20&&inside(t.ring,...p)),'活動中心 upper slab');}
// Dormitories (user 2026-12-31): storeys of the school's evacuation plans, positions of the 2024 orthophoto (building grid), pitched roofs.
for(const[id,name,levels,u,v]of[['179221947','芝心樓',5,-110.9,-187.9],['179221945','蘭苑',5,-70.6,-188],['179221948','涵泳樓',4,-30.1,-187.7],['179221882','逸清樓',5,77.7,-124.9],['179222579','單身宿舍',2,5.6,231.5]]){
 const b=byId[id],xs=b.ring.map(q=>q[0]*Math.cos(Math.PI/9)-q[1]*Math.sin(Math.PI/9)),zs=b.ring.map(q=>q[0]*Math.sin(Math.PI/9)+q[1]*Math.cos(Math.PI/9)),mid=[(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...zs)+Math.max(...zs))/2];
 assert.equal(b.name,name);assert.equal(b.levels,levels,name);assert(Math.hypot(mid[0]-u,mid[1]-v)<1.5,`${name} at ${mid} instead of ${[u,v]}`);}
for(const id of['staff-south-1','staff-south-2','staff-south-3'])for(const g of byId[id].facade.gables){assert.equal(g.ring.length,4);assert(g.y1>g.y0);}
for(const[i,a]of d.buildings.entries())for(const b of d.buildings.slice(i+1))for(const g of a.groundRings||[a.ring])for(const h of b.groundRings||[b.ring])assert(!g.some(q=>inside(h,...q)),`${a.name} stands in ${b.name}`);
assert(world.blocked(9999,9999));
// A long attempted move cannot pass through a solid footprint.
for(const b of d.buildings){const zs=b.ring.map(p=>p[1]),xs=b.ring.map(p=>p[0]),z=(Math.min(...zs)+Math.max(...zs))/2,p={x:Math.min(...xs)-2,z};if(!world.blocked(p.x,p.z)){world.move(p,Math.max(...xs)-p.x+2,0);assert(!world.blocked(p.x,p.z));}}
console.log('PASS: separate Heping data, plan-adjusted heights/tiers, safe walk/ride arrivals, footprint/boundary collisions, substep movement');

// Heping plan interiors: every storey of 行政大樓, 教育大樓 and 圖書館 is reachable on foot from the open-air 1F passage
// through drawn doors and stairs, walls block, scooters stay outside, and the covered walkways connect the buildings.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHepingWorld} from '../heping-world.js';
import {createInteriors} from '../heping-interior.js';
const read=p=>JSON.parse(readFileSync(new URL('../campuses/heping/'+p,import.meta.url)));
const data=read('campus.json'),connectors=read('connectors.json');
const ids=data.buildings.filter(b=>b.interior).map(b=>b.id);assert.deepEqual(ids.sort(),['179221553','179221555','179221556']);
const interiors=createInteriors(ids.map(id=>read(`buildings/${id}/${data.buildings.find(b=>b.id===id).interior}`)));
const world=createHepingWorld(data,{interiors,connectors});
const START={admin:[0,0],education:[-25,0],library:[-24.5,0]};
const reached={};
for(const s of interiors.items){
 const [sx,sz]=s.frame.toWorld(...START[s.key]);assert(!world.blocked(sx,sz,.3,0),`${s.key} passage start`);
 // Flood fill on a 0.3 m grid in the building's own axes (walls are axis-aligned there).
 const S=.3,seen=new Set(),queue=[[...START[s.key],world.height(sx,sz,0)]],key=(u,v,y)=>`${Math.round(u/S)},${Math.round(v/S)},${Math.round(y/.3)}`;
 const floors={};let outside=0;
 while(queue.length){const [u,v,y]=queue.pop(),k=key(u,v,y);if(seen.has(k))continue;seen.add(k);const [x,z]=s.frame.toWorld(u,v);
  const fl=s.inside(x,z)?s.floorAt(x,z,y):null;if(fl&&Math.abs(y-s.floors.find(f=>f.label===fl).y)<.1)floors[fl]=(floors[fl]||0)+1;
  if(!s.inside(x,z)){outside++;if(!s.blocked(x,z,4,y,true))continue;}
  for(const [du,dv] of [[S,0],[-S,0],[0,S],[0,-S]]){const [mx,mz]=s.frame.toWorld(u+du/2,v+dv/2),[nx,nz]=s.frame.toWorld(u+du,v+dv);
   if(!world.blocked(mx,mz,.3,y)&&!world.blocked(nx,nz,.3,y))queue.push([u+du,v+dv,world.height(nx,nz,y)]);}
 }
 reached[s.key]=floors;
 for(const fl of s.floors){const area=floors[fl.label]*S*S,slab=fl.slab.reduce((a,r)=>a+Math.abs(r.reduce((t,p,i)=>t+p[0]*r[(i+1)%r.length][1]-r[(i+1)%r.length][0]*p[1],0)/2),0);
  assert(area>slab*.45,`${s.name} ${fl.label}: reached ${area.toFixed(0)} of ${slab.toFixed(0)} m²`);}
 assert(outside>200,`${s.name}: passage joins the open campus`);
 // Riding cannot enter; a walker cannot pass straight through the long facade.
 assert(world.blocked(...s.frame.toWorld(...START[s.key]),.8,0,true),`${s.key} scooter kept out`);
 const fs=s.spotOn('3F');assert(fs&&Math.abs(fs.y-7.22)<.01,`${s.key} 3F spot`);assert(!world.blocked(fs.x,fs.z,.35,fs.y));
}
// Connector columns block, the covered walkway between columns is free.
for(const c of connectors){assert(world.columns.length>=8);const r=c.ring,m=[(r[0][0]+r[2][0])/2,(r[0][1]+r[2][1])/2];assert(!world.blocked(...m,.35,0),c.name);}
const col=world.columns[0];assert(world.blocked(col[0],col[1],.35,0));
console.log('PASS: Heping interiors reachable on every storey',JSON.stringify(reached));

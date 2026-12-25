// Court halls (2026-12-24): court counts confirmed by the user, plans on the 2023 orthophoto, columns clear of play and paving, no step at the volleyball bank.
import fs from 'node:fs';import assert from 'node:assert/strict';
import {createTerrain} from '../terrain.js';import {createRoadNetwork} from '../roads.js';import {createSidewalkSurface} from '../sidewalk-surface.js';import {sidewalkPlan} from '../data/sidewalk-plan.js';
import {ringDistance} from '../planar.js';import {createCourtAccess,edgeDistance,inRegions} from '../facilities/sports-courts/access-surface.js';import {hallColumns,hallGrid,hallProfile} from '../facilities/sports-courts/halls.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url))),c=read('data/campus.json'),t=createTerrain(read('data/elevation.json'),[...c.places,...c.buildings,...c.water,...c.courts],c);
const n=createRoadNetwork(c.roads,t.rawHeight,read('data/road-tags.json'),{pavedAreas:c.pavedAreas,apron:c.entranceApron,junctionFillets:c.junctionFillets,sharedGradeGrid:true}),walk=createSidewalkSurface(n,sidewalkPlan,t.height),access=createCourtAccess(c,t,n,walk);
const u=c.sportsPerimeter.axis,v=[-u[1],u[0]],world=(a,b)=>[a*u[0]+b*v[0],a*u[1]+b*v[1]],local=([x,z])=>[x*u[0]+z*u[1],x*v[0]+z*v[1]];
const fields=c.courts.flatMap(a=>a.playingCourts),count=s=>fields.filter(f=>f.sport===s).length;
assert.deepEqual([count('basketball'),count('tennis'),count('volleyball')],[3,4,4]);
for(const f of fields.filter(f=>f.sport==='basketball'))assert(f.length===28&&f.width===15,'full-size basketball court');
// Courts never overlap each other.
const box=f=>{const p=f.ring.map(local);return[Math.min(...p.map(q=>q[0])),Math.max(...p.map(q=>q[0])),Math.min(...p.map(q=>q[1])),Math.max(...p.map(q=>q[1]))];};
for(let i=0;i<fields.length;i++)for(let j=0;j<i;j++){const a=box(fields[i]),b=box(fields[j]);assert(a[1]<b[0]||b[1]<a[0]||a[3]<b[2]||b[3]<a[2],fields[i].id+' overlaps '+fields[j].id);}
const path=c.roads.find(r=>r.osm===445696827),building=c.buildings.find(b=>b.osm===444902480);let columns=0;
for(const hall of c.sportsHalls){
 const [lo,hi,left,right]=hall.roof,profile=hallProfile(hall),grid=hallGrid(hall);assert(grid.along.length>1&&grid.across.length>1);
 for(const [a,b]of hallColumns(hall)){const p=world(a,b);columns++;
  assert(a>lo&&a<hi&&b>left&&b<right&&profile(a,b)>4.5,hall.id+' column outside its roof');
  for(const f of fields)assert(ringDistance(...p,f.ring)>.3,hall.id+' column on '+f.id);
  assert(!n.onMotorRoad(...p)&&walk.heightAt(...p)===null,hall.id+' column on paving');
  assert(ringDistance(...p,building.ring)>.2,hall.id+' column inside the long building');
  const [q,r]=path.line,d=Math.abs((r[0]-q[0])*(p[1]-q[1])-(r[1]-q[1])*(p[0]-q[0]))/Math.hypot(r[0]-q[0],r[1]-q[1]);assert(d>path.width/2+.2,hall.id+' column on the walk');}
}
const court=c.sportsHalls.filter(h=>h.courts);for(let i=0;i<court.length;i++)for(let j=0;j<i;j++){const a=court[i].roof,b=court[j].roof;assert(a[1]<b[0]||b[1]<a[0],'roofs overlap');}
// The bank round the volleyball court meets the slab and the untouched ground without a step.
const bank=access.surfaces.find(a=>a.id==='volleyball-shoulder'),level=t.platformHeight(c.courts.find(a=>a.sport==='volleyball'))+.07;let inner=0,outer=0;
for(const tri of bank.triangles)for(const [x,y,z]of tri.p){if(ringDistance(x,z,bank.inner)<.001){inner++;assert(Math.abs(y-level)<.01);}else if(edgeDistance(x,z,bank.outer)<.0005){outer++;assert(Math.abs(y-access.outsideFloorAt(x,z))<.01,'step at the edge of the volleyball bank');}}
assert(inner>50&&outer>50);
for(const s of access.surfaces.filter(s=>s.kind!=='stairs'))for(const f of fields)assert(!inRegions(...f.center,s.regions));
console.log('PASS: 3 basketball, 4 tennis and 4 volleyball courts apart from each other, columns clear of play, paving and the walk, roofs apart, volleyball bank without a step',{columns,inner,outer});

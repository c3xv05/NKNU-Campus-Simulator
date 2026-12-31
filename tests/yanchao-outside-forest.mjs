// Outside the Yanchao campus boundary is forest (user 2026-12-06).
import assert from 'node:assert/strict';import fs from 'node:fs';
import {createTerrain,ringDistance} from '../terrain.js';import {createRoadNetwork} from '../roads.js';
import {createLandscapeLayout} from '../landscape.js';import {coverAt} from '../landcover.js';
import {inYanchaoOutsideForest,yanchaoOutsideForest as F} from '../yanchao-outside-forest.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url)));
const c=read('data/campus.json'),g=read('data/elevation.json'),tags=read('data/road-tags.json');
const areas=[...c.places,...c.buildings,...c.courts,...c.water],terrain=createTerrain(g,areas),roads=createRoadNetwork(c.roads,terrain.height,tags),height=(x,z)=>roads.walkHeight(x,z,terrain.height(x,z));
const layout=createLandscapeLayout(c,roads,height),outside=layout.trees.filter(t=>t.outside&&!t.approach),inside=layout.trees.filter(t=>!t.outside);
assert(outside.length>5000,'dense forest outside the campus');
for(const t of inside)assert.equal(ringDistance(t.x,t.z,c.boundary),0,'campus trees stay inside');
for(const t of outside){assert(inYanchaoOutsideForest(t.x,t.z));assert.equal(coverAt(t.x,t.z),'forest');assert(ringDistance(t.x,t.z,c.boundary)>=F.boundaryClearance);
 const r=roads.nearest(t.x,t.z);assert(!r||r.d>=r.width/2+F.roadClearance,'no tree on a road');assert(!areas.some(a=>ringDistance(t.x,t.z,a.ring)<F.areaClearance),'no tree in the lake or on a gatehouse');}
// Clearings stay open: the main-gate drive-out corridor, the side gate and the road ends leaving campus.
for(const cl of F.clearings)for(const t of outside){if(cl.box)assert(!(t.x>=cl.box[0]&&t.z>=cl.box[1]&&t.x<=cl.box[2]&&t.z<=cl.box[3]),cl.id);else assert(Math.hypot(t.x-cl.circle[0],t.z-cl.circle[1])>cl.circle[2],cl.id);}
// No large holes: open ground well away from the boundary, roads, areas and clearings always has a tree nearby.
let checked=0;for(let z=F.extent.north+10;z<F.extent.south-10;z+=15)for(let x=F.extent.west+10;x<F.extent.east-10;x+=15){
 if(!inYanchaoOutsideForest(x,z)||ringDistance(x,z,c.boundary)<10)continue;const r=roads.nearest(x,z);if(r&&r.d<r.width/2+10)continue;if(areas.some(a=>ringDistance(x,z,a.ring)<10))continue;
 if(F.clearings.some(cl=>cl.box?x>=cl.box[0]-10&&z>=cl.box[1]-10&&x<=cl.box[2]+10&&z<=cl.box[3]+10:Math.hypot(x-cl.circle[0],z-cl.circle[1])<cl.circle[2]+10))continue;
 checked++;assert(outside.some(t=>Math.hypot(t.x-x,t.z-z)<F.spacing*1.2),`gap in the outside forest at ${x},${z}`);}
assert(checked>500);
console.log('PASS: forest outside the Yanchao campus',{outsideTrees:outside.length,checked});

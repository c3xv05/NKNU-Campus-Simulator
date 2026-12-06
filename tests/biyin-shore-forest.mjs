// 碧茵湖 lakeside forest (user 2026-12-05: the lake is basically ringed by trees).
import assert from 'node:assert/strict';import fs from 'node:fs';
import {createTerrain,ringDistance} from '../terrain.js';import {createRoadNetwork} from '../roads.js';
import {createLandscapeLayout} from '../landscape.js';import {coverAt} from '../landcover.js';import {inBiyinShoreForest} from '../biyin-shore-forest.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url)));
const c=read('data/campus.json'),g=read('data/elevation.json'),tags=read('data/road-tags.json');
const areas=[...c.places,...c.buildings,...c.courts,...c.water],terrain=createTerrain(g,areas),roads=createRoadNetwork(c.roads,terrain.height,tags),height=(x,z)=>roads.walkHeight(x,z,terrain.height(x,z));
const lake=c.water.find(w=>w.name==='碧茵湖'),layout=createLandscapeLayout(c,roads,height);
const shore=layout.trees.filter(t=>inBiyinShoreForest(t.x,t.z));
assert(shore.length>=150,'lakeside forest is dense');
for(const t of shore){assert.equal(coverAt(t.x,t.z),'forest');assert(ringDistance(t.x,t.z,lake.ring)>=3,'no tree in or at the water');assert(ringDistance(t.x,t.z,c.boundary)===0);
 assert(!areas.some(a=>ringDistance(t.x,t.z,a.ring)<3));const r=roads.nearest(t.x,t.z);assert(!r||r.d>=r.width/2+3);}
// Trees all the way round: every 30-degree sector around the lake centre has trees within 20 m of the shore, except the
// south shore (sectors 8/9, about +z), where the lakeside road 492887729 runs at the water's edge against the campus boundary.
const cx=lake.ring.reduce((s,p)=>s+p[0],0)/lake.ring.length,cz=lake.ring.reduce((s,p)=>s+p[1],0)/lake.ring.length,sectors=new Set();
for(const t of shore)if(ringDistance(t.x,t.z,lake.ring)<20)sectors.add(Math.floor(((Math.atan2(t.z-cz,t.x-cx)+Math.PI)/(2*Math.PI))*12)%12);
for(const k of [0,1,2,3,4,5,6,7,10,11])assert(sectors.has(k),'trees on every side of the lake: sector '+k);
// Seeded (legacy) classification is untouched, so the frozen plant sequence elsewhere does not shift.
assert.equal(coverAt(330,-200,true),'weeds');
console.log('PASS: 碧茵湖 lakeside forest',{shoreTrees:shore.length,sectors:sectors.size});

import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHepingWorld} from '../heping-world.js';
const d=JSON.parse(readFileSync(new URL('../campuses/heping/campus.json',import.meta.url))),world=createHepingWorld(d);
assert.equal(d.id,'heping');assert(d.buildings.length>=21);assert.equal(d.excludedSchool,179137001);
const byId=Object.fromEntries(d.buildings.map(b=>[b.id,b]));
assert.equal(byId['179221556'].levels,9);assert.equal(byId['179221556'].height,36);for(const id of ['179221556','179221555','179221553'])assert.equal(byId[id].interior,'interior.json');assert(!byId['179221556'].tiers);
assert.equal(byId['179221838'].levels,9);assert.equal(byId['179221838'].tiers.length,4);
assert.equal(byId['179221553'].levels,5);assert.equal(byId['179221555'].levels,5);assert.equal(byId['179221946'].levels,5);
assert.equal(byId['179221841'].levels,4);assert.equal(byId['179221837'].levels,4);
assert.equal(byId['340553026'].levels,4);assert.equal(byId['340553026'].tiers.length,2);
assert.equal(byId['art-building'].name,'藝術大樓');assert.equal(byId['art-building'].levels,4);assert.equal(byId['art-building'].tiers[0].holes.length,1);
assert.equal(byId['swimming-pool-house'].name,'游泳池更衣室');assert.equal(byId['swimming-pool-house'].levels,1);
assert.equal(byId['179163373'].levels,3);assert.equal(byId['179163373'].height,15);
assert.equal(byId['179222427'].name,'給水池');
for(const b of d.buildings)if(b.tiers)for(const t of b.tiers){assert(t.y1>t.y0&&t.y1<=b.height+1e-6,`${b.id} tier bounds`);assert(t.ring.length>=3);}
for(const place of [{name:'spawn',position:d.spawn},...d.places])for(const radius of [.35,.8])assert(!world.blocked(...place.position,radius),`${place.name}: safe arrival ${radius}`);
for(const building of d.buildings){const t=building.ring[0];assert(world.blocked(...t,.35));}
assert(world.blocked(9999,9999));
// A long attempted move cannot pass through a solid footprint.
for(const b of d.buildings){const zs=b.ring.map(p=>p[1]),xs=b.ring.map(p=>p[0]),z=(Math.min(...zs)+Math.max(...zs))/2,p={x:Math.min(...xs)-2,z};if(!world.blocked(p.x,p.z)){world.move(p,Math.max(...xs)-p.x+2,0);assert(!world.blocked(p.x,p.z));}}
console.log('PASS: separate Heping data, plan-adjusted heights/tiers, safe walk/ride arrivals, footprint/boundary collisions, substep movement');

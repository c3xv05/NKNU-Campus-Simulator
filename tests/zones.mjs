import assert from 'node:assert/strict';import fs from 'node:fs';import {zones} from '../zones.js';import {roadRegions} from '../data/road-regions.js';import {ringDistance} from '../terrain.js';
const c=JSON.parse(fs.readFileSync(new URL('../data/campus.json',import.meta.url))),inside=(x,z,p)=>ringDistance(x,z,p.ring)===0&&!(p.holes||[]).some(h=>ringDistance(x,z,h)===0);
// PR56 split R04 into R04-* vegetation sub-regions for display; the road-bounded regions remain the source of truth.
// 2026-12-02 (cf478bb, 環手星月大道 moved to clear 燕窩) cut a 13th region R14 north of 燕窩 (there is no R13).
assert.equal(roadRegions.length,13);assert.equal(new Set(roadRegions.map(z=>z.id)).size,13);assert.equal(new Set(zones.map(z=>z.id)).size,zones.length);assert(zones.some(z=>z.id.startsWith('R04-'))&&!zones.some(z=>z.id==='R04'));
for(const z of roadRegions){assert(/^R\d{2}$/.test(z.id));assert(!z.box,'New regions must be polygons, not a rectangular grid');assert(z.ring.length>=3);assert(inside(...z.label,z),z.id+' label is outside its road-bounded polygon');assert.equal(ringDistance(...z.label,c.boundary),0);assert(['confirmed','unconfirmed'].includes(z.status));for(const id of z.roadIds)assert(c.roads.some(r=>r.osm===id));}
let samples=0;for(let z=-540;z<530;z+=9)for(let x=-410;x<425;x+=11){const found=zones.filter(p=>inside(x,z,p));assert(found.length<=1,'Regions overlap');if(found.length)samples++;}assert(samples>2000);
console.log('PASS: 13 unique road-bounded polygon regions, interior labels, no rectangular boxes, non-overlap and no inherited A1-D3 answers');

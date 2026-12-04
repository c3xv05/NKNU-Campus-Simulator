import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createTerrain, ringDistance} from '../terrain.js';
import {createRoadNetwork} from '../roads.js';

const read = p => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url)));
const c = read('data/campus.json');
const all = [...c.places, ...c.buildings];
const t = createTerrain(read('data/elevation.json'), [...all, ...c.water, ...c.courts], {
  levelLink: c.levelLink, courtyard: c.courtyard, bioConnection: c.bioConnection
});
const make = o => createRoadNetwork(c.roads, t.rawHeight, read('data/road-tags.json'), {
  apron: c.entranceApron, pavedAreas: c.pavedAreas, junctionFillets: c.junctionFillets, sharedGradeGrid: true, ...o
});
const n = make({}), base = make({localFrontageGrade: false}), g = n.s06Grade;
assert(g, 'S06 frontage grade missing');

// 歸燕食巢, 飛燕, 詠絮樓 remain on the exact same flat plane.
const padSw = t.platformHeight(all.find(a => a.osm === 381732645));
const padFy = t.platformHeight(all.find(a => a.osm === 381734405));
const padYx = t.platformHeight(all.find(a => a.osm === 381735423));
assert(Math.abs(padSw - padFy) < 1e-9 && Math.abs(padSw - padYx) < 1e-9, 'Shared plane buildings must stay at identical height');

// S06 climbs ~1.5-2.0 m (~4.5-6.0%) from S21 junction (-217.2, -68.7) to S06xS07 (-237.7, -40.8).
const hS21 = n.surfaceHeight(-217.2, -68.7);
const hEnd = n.surfaceHeight(-237.7, -40.8);
const rise = hEnd - hS21;
assert(rise > 1.5 && rise < 2.1, `S06 S21->S07 rise out of range: ${rise.toFixed(3)} m`);

// S06xS07 junction and Swallow front street point keep their original ~50.10 m level.
assert(Math.abs(hEnd - base.surfaceHeight(-237.7, -40.8)) < 0.01, 'S06xS07 junction height moved');
assert(Math.abs(n.surfaceHeight(-236.5611, -42.35) + 0.185 - padSw) < 0.002, 'Swallow front street drifted from threshold');

// Yongxu forecourt stays flat and unchanged.
const yf = c.pavedAreas.find(a => a.id === 'yongxu-forecourt');
assert(Math.abs(n.surfaceHeight(...yf.anchor) - base.surfaceHeight(...yf.anchor)) < 0.002, 'Yongxu forecourt height moved');

// S06 climbs steadily across the modified frontage (z=-160..-46), never flat or downhill.
const r = g.route, s = g.stations;
let minSlope = Infinity, maxSlope = -Infinity;
for (let i = 1; i < r.points.length; i++) {
  const p = r.points[i - 1], q = r.points[i];
  if (p.z < -160 || q.z > -46) continue;
  const ds = s[i] - s[i - 1];
  const slope = (n.surfaceHeight(q.x, q.z) - n.surfaceHeight(p.x, p.z)) / ds;
  minSlope = Math.min(minSlope, slope);
  maxSlope = Math.max(maxSlope, slope);
}
assert(minSlope > 0.035 && maxSlope < 0.085, `S06 frontage grade out of range: ${(minSlope * 100).toFixed(2)}% .. ${(maxSlope * 100).toFixed(2)}%`);

// S21 rises smoothly from S06xS21 into Yongxu forecourt without dipping.
const s21 = n.routes.find(x => x.osm === 381735518);
let prevH = n.surfaceHeight(s21.points[0].x, s21.points[0].z);
for (let i = 1; i < s21.points.length; i++) {
  const h = n.surfaceHeight(s21.points[i].x, s21.points[i].z);
  assert(h >= prevH - 0.02, `S21 dipped at node ${i}: ${prevH.toFixed(3)} -> ${h.toFixed(3)}`);
  prevH = h;
}
assert(prevH - hS21 > 1.5, 'S21 should climb from S06 up to Yongxu forecourt');

// Far outside the ramp nothing changes.
assert.equal(n.surfaceHeight(r.points[80].x, r.points[80].z), base.surfaceHeight(r.points[80].x, r.points[80].z));
assert.equal(g.offset(-210, -210), 0);

// Smooth terrain blend: terrain beside/under S06 never pokes above S06 asphalt near restaurant-quarter.
const prot = [...c.places.filter(a => !a.height), ...c.water, ...c.courts].map(a => {
  const xs = a.ring.map(p => p[0]), zs = a.ring.map(p => p[1]);
  return {west: Math.min(...xs), east: Math.max(...xs), north: Math.min(...zs), south: Math.max(...zs), contains: (x, z) => ringDistance(x, z, a.ring) === 0};
});
n.gradeTerrain(t.mesh, prot);
for (let i = 195; i < r.points.length - 4; i++) {
  const p = r.points[i];
  const diff = t.height(p.x, p.z) - n.surfaceHeight(p.x, p.z);
  assert(diff < 0.2, `Terrain protrudes above S06 at (${p.x.toFixed(1)},${p.z.toFixed(1)}): +${diff.toFixed(3)} m`);
}

console.log('PASS: S06 climbs smoothly (~1.86 m) past Yongxu to Swallow while shared plane stays level', {
  hS21: +hS21.toFixed(3), hEnd: +hEnd.toFixed(3), rise: +rise.toFixed(3),
  minSlope: +(minSlope * 100).toFixed(2), maxSlope: +(maxSlope * 100).toFixed(2)
});

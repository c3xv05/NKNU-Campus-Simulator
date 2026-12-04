// 2026-12-04: 詠霽路 in front of 歸燕食巢 widened towards the canteen only (scripts/widen-swallow-frontage.py).
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createTerrain, ringDistance} from '../terrain.js';
import {createRoadNetwork} from '../roads.js';
import {widthAtDistance} from '../road-width.js';
import {sidewalkSections} from '../site-physics.js';

const read = p => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url)));
const c = read('data/campus.json');
const all = [...c.places, ...c.buildings];
const road = id => c.roads.find(r => r.osm === id);
const s06 = road(293423729), s07 = road(382869349);
const length = line => line.reduce((s, p, i) => i ? s + Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0, 0);

// Original data is kept and the shared node still joins S06 and S07.
for (const r of [s06, s07]) assert(r.beforeSwallowWidening?.line && r.swallowWidening, 'widening record missing');
assert.deepEqual(s06.line.at(-1), s07.line[0]);
const s21 = s06.beforeSwallowWidening.line.length - 2;
assert.deepEqual(s06.line.slice(0, s21 + 1), s06.beforeSwallowWidening.line.slice(0, s21 + 1), 'S06 may only move its last segment (after the S21 node)');
assert.deepEqual(s07.line.at(-1), s07.beforeSwallowWidening.line.at(-1));
assert.deepEqual(s07.preservedLine, s07.line);
// The S22 branch node and every other road end stay put.
const node = [-254.5, -29.5];
assert(s07.line.some(p => p[0] === node[0] && p[1] === node[1]), 'S22 branch node moved');

// Full 10.5 m width up to the node, tapering back to 7 m within 20 m on S07.
const L06 = length(s06.line), L07 = length(s07.line);
assert.equal(widthAtDistance(s06, L06, L06), 10.5);
assert.equal(widthAtDistance(s07, 0, L07), 10.5);
assert(Math.abs(widthAtDistance(s07, 20, L07) - 7) < 1e-9);

// Far (north-west) edge unchanged; canteen-side edge about 7 m from the old centre line.
const segDist = (x, z, line) => {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
};
const network = createRoadNetwork(c.roads, () => 0, {}, {apron: c.entranceApron, pavedAreas: c.pavedAreas, junctionFillets: c.junctionFillets});
const oldNode = s06.beforeSwallowWidening.line.at(-1);
let farMax = 0, nearMin = Infinity;
{
  const [a, b] = s06.beforeSwallowWidening.line.slice(-2), dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), far = [-dz / l, dx / l];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20, x = a[0] + dx * t, z = a[1] + dz * t;
    const oldTotal = length(s06.beforeSwallowWidening.line), oldHalf = widthAtDistance({...s06, widthTransition: s06.beforeSwallowWidening.widthTransition}, oldTotal - l * (1 - t), oldTotal) / 2;
    const fx = x + far[0] * (oldHalf - .05), fz = z + far[1] * (oldHalf - .05);
    assert(network.onMotorRoad(fx, fz), `far edge lost asphalt at ${fx.toFixed(1)},${fz.toFixed(1)}`);
    const ox = x + far[0] * (oldHalf + .6), oz = z + far[1] * (oldHalf + .6);
    if (network.onMotorRoad(ox, oz)) farMax++;
  }
}
assert.equal(farMax, 0, 'far edge moved outward');
// Canteen side at the old S06xS07 node: asphalt reaches ~6.5 m from the old centre line.
const toCanteen = [-212.8 - oldNode[0], -18.8 - oldNode[1]], tl = Math.hypot(...toCanteen);
for (const d of [5, 6.3]) assert(network.onMotorRoad(oldNode[0] + toCanteen[0] / tl * d, oldNode[1] + toCanteen[1] / tl * d), `canteen side not widened at ${d} m`);

// The canteen keeps a walkway in front: no asphalt within 3 m of its S06/S07-facing front wall (ring edge 3).
// (The S22 side keeps its earlier >=1.5 m clearance and is not part of this change.)
const canteen = all.find(a => a.osm === 381732645);
{
  const a = canteen.ring[3], b = canteen.ring[0];
  for (let k = 6; k <= 40; k++) {  // skip the S22 corner
    const x = a[0] + (b[0] - a[0]) * k / 40, z = a[1] + (b[1] - a[1]) * k / 40;
    for (const [ox, oz] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) if (ringDistance(x + ox, z + oz, canteen.ring) > 2.9) assert(!network.onMotorRoad(x + ox, z + oz), 'road too close to 歸燕食巢');
  }
}

// Sidewalk sections never sit on the widened road or in the canteen.
for (const s of sidewalkSections(c, network)) {
  const x = s.points.reduce((v, p) => v + p[0] / s.points.length, 0), z = s.points.reduce((v, p) => v + p[1] / s.points.length, 0);
  if (x < -265 || x > -195 || z < -85 || z > -10) continue;
  assert(!network.onMotorRoad(x, z), 'sidewalk on widened road');
  assert(ringDistance(x, z, canteen.ring) > 0, 'sidewalk in canteen');
}

// Walking surface stays continuous from the far side across the road and sidewalk to the canteen front.
const t = createTerrain(read('data/elevation.json'), [...all, ...c.water, ...c.courts], {levelLink: c.levelLink, courtyard: c.courtyard, bioConnection: c.bioConnection});
const full = createRoadNetwork(c.roads, t.rawHeight, read('data/road-tags.json'), {apron: c.entranceApron, pavedAreas: c.pavedAreas, junctionFillets: c.junctionFillets, sharedGradeGrid: true});
const protectedAreas = [...c.places.filter(a => !a.height), ...c.water, ...c.courts].map(a => {
  const xs = a.ring.map(p => p[0]), zs = a.ring.map(p => p[1]);
  return {west: Math.min(...xs), east: Math.max(...xs), north: Math.min(...zs), south: Math.max(...zs), contains: (x, z) => ringDistance(x, z, a.ring) === 0};
});
full.gradeTerrain(t.mesh, protectedAreas);
let maxStep = 0;
for (const along of [0.3, 0.5, 0.7]) {
  const [a, b] = [canteen.ring[3], canteen.ring[0]], x0 = a[0] + (b[0] - a[0]) * along, z0 = a[1] + (b[1] - a[1]) * along;
  const dir = [-0.66, -0.75];
  let prev = null;
  for (let d = 1.5; d <= 30; d += .25) {
    const x = x0 + dir[0] * d, z = z0 + dir[1] * d, y = full.walkHeight(x, z, t.height(x, z));
    if (prev !== null) maxStep = Math.max(maxStep, Math.abs(y - prev));
    prev = y;
  }
}
assert(maxStep < .2, `walking surface step ${maxStep.toFixed(3)} m`);
console.log('PASS: S06/S07 widened towards 歸燕食巢 only (far edge kept), 10.5→7 m taper before S22, sidewalk and walking surface continuous', {maxStep: +maxStep.toFixed(3)});

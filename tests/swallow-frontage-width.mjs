// 2026-12-04: 詠霽路 in front of 歸燕食巢 widened and re-centred on the NLSC map (scripts/widen-swallow-frontage.py);
// P06, the teleport arrival and the yellow grid sit at the main door; the S06/S07 sidewalk is continuous.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createTerrain, ringDistance} from '../terrain.js';
import {createRoadNetwork} from '../roads.js';
import {widthAtDistance} from '../road-width.js';
import {sidewalkSections} from '../site-physics.js';
import {roadMarkings} from '../data/road-markings.js';
import {sidewalkPlan} from '../data/sidewalk-plan.js';
import {createSidewalkSurface} from '../sidewalk-surface.js';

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
// 2026-12-11 (scripts/smooth-s06-centerline.py): corners rounded; the pre-smoothing line is kept and the S21 node is fixed.
const pre06 = s06.beforeS06Smoothing?.line || s06.line, pre07 = s07.beforeS06Smoothing?.line || s07.line;
assert.deepEqual(pre06.slice(0, s21 + 1), s06.beforeSwallowWidening.line.slice(0, s21 + 1), 'S06 may only move its last segment (after the S21 node)');
assert(s06.line.some(p => p[0] === -217.2 && p[1] === -68.7), 'S21 node moved');
assert.deepEqual(s06.line[0], pre06[0]);assert.deepEqual(s06.line.at(-1), pre06.at(-1));
assert.deepEqual(s07.line.at(-1), s07.beforeSwallowWidening.line.at(-1));
assert.deepEqual(s07.line.at(-1), pre07.at(-1));
assert.deepEqual(s07.preservedLine, s07.line);
// The S22 branch node and every other road end stay put.
const node = [-254.5, -29.5];
assert(s07.line.some(p => p[0] === node[0] && p[1] === node[1]), 'S22 branch node moved');

// Full 10.5 m width up to the node, tapering back to 7 m within 20 m on S07.
const L06 = length(s06.line), L07 = length(s07.line);
assert.equal(widthAtDistance(s06, L06, L06), 10.5);
assert.equal(widthAtDistance(s07, 0, L07), 10.5);
assert(Math.abs(widthAtDistance(s07, 20, L07) - 7) < 1e-9);

// Re-centred on the NLSC 2023 EMAP road (about 10 m wide, centre 3-4 m towards the canteen):
// along the last S06 segment both edges follow the shifted centre line at 10.5 m width.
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
{
  const [a, b] = s06.beforeSwallowWidening.line.slice(-2), dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
  const toCanteen = [dz / l, -dx / l];
  const shiftAt = d => {
    // offset of the new centre line from the old one, measured on the old line's normal
    const x = a[0] + dx * d / l, z = a[1] + dz * d / l;
    let lo = -1, hi = 6;
    for (let k = 0; k < 40; k++) {
      const m = (lo + hi) / 2;
      if (segDist(x + toCanteen[0] * m, z + toCanteen[1] * m, s06.line) < segDist(x + toCanteen[0] * (m + 1e-3), z + toCanteen[1] * (m + 1e-3), s06.line)) hi = m; else lo = m;
    }
    return (lo + hi) / 2;
  };
  assert(Math.abs(shiftAt(0)) < 1e-3, 'S21 node moved');
  // .15: the 2026-12-11 corner smoothing (scripts/smooth-s06-centerline.py) bends the line up to ~0.12 m.
  for (const d of [12, 18, 24]) assert(Math.abs(shiftAt(d) - 3.8) < .15, `S06 centre shift at ${d} m: ${shiftAt(d).toFixed(2)}`);
  for (let d = 6; d <= l - 5; d += 2) {
    const s = shiftAt(d), x = a[0] + dx * d / l, z = a[1] + dz * d / l;
    for (const side of [1, -1]) {
      const at = off => network.onMotorRoad(x + toCanteen[0] * (s + side * off), z + toCanteen[1] * (s + side * off));
      assert(at(5.1), `asphalt missing ${side > 0 ? 'canteen' : 'far'} side at ${d} m`);
      assert(!at(6), `asphalt beyond the ${side > 0 ? 'canteen' : 'far'} edge at ${d} m`);
    }
  }
}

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

// Main door axis (canteen interior frame: door at local y=-10.3, porch front y=-17.7, outward = -y).
const [A, B, TX, TZ] = [0.75241491, -0.65868946, -212.846097, -18.846136];
const local = (x, y) => [A * x - B * y + TX, B * x + A * y + TZ];
const porch = local(0, -17.7), out = [B, -A];
const axisOffset = ([x, z]) => Math.abs((x - porch[0]) * out[1] - (z - porch[1]) * out[0]);
// P06 leaves the porch front straight along the door axis and reaches the sidewalk.
const p06 = c.pedestrianLinks.find(l => l.id === 'P06');
assert(Math.hypot(p06.line[0][0] - porch[0], p06.line[0][1] - porch[1]) < .05, 'P06 must start at the porch front');
assert(axisOffset(p06.line[1]) < .05, 'P06 must follow the door axis');
// 2026-12-19 user: P06 is as wide as the entrance porch (1F drawing x -6.2..6.2).
assert(Math.abs(p06.width - 12.4) < .01, 'P06 as wide as the porch');
const p06Walk = createSidewalkSurface(network, sidewalkPlan);
for (const k of [-6, -3, 0, 3, 6]) { const d = 2, x = porch[0] + out[0] * d + A * k, z = porch[1] + out[1] * d + B * k; assert(p06Walk.heightAt(x, z) !== null, 'P06 paved across the porch width at ' + k); }
assert(network.onMotorRoad(p06.line[1][0] + out[0] * .3, p06.line[1][1] + out[1] * .3) && !network.onMotorRoad(porch[0] + out[0] * 6, porch[1] + out[1] * 6), 'P06 must reach the curb');
// Teleport arrival is just outside the porch on P06.
const arrival = c.places.find(a => a.osm === 381732645).arrival;
assert(axisOffset(arrival) < .3 && !network.onMotorRoad(...arrival) && Math.hypot(arrival[0] - porch[0], arrival[1] - porch[1]) < 3, 'arrival must be at the main door');
// The yellow no-stopping grid sits in the canteen-side lane in front of the door, fully on asphalt.
const grid = roadMarkings.yellowGrids.find(g => g.id === 'yongji-swallow');
{
  let acc = 0, p = null;
  for (let i = 1; i < s06.line.length && !p; i++) {
    const [ax, az] = s06.line[i - 1], [bx, bz] = s06.line[i], l = Math.hypot(bx - ax, bz - az);
    if (acc + l >= grid.distance) { const k = (grid.distance - acc) / l; p = {x: ax + (bx - ax) * k, z: az + (bz - az) * k, dx: (bx - ax) / l, dz: (bz - az) / l}; }
    acc += l;
  }
  const at = (side, fwd) => [p.x - p.dz * (side + grid.offset) + p.dx * fwd, p.z + p.dx * (side + grid.offset) + p.dz * fwd];
  assert(axisOffset(at(0, 0)) < 2.5, 'grid not in front of the door');
  const hw = Math.min(grid.width / 2, 5.25 - .35 - Math.abs(grid.offset));
  for (const s of [-hw, hw]) for (const f of [-grid.length / 2, grid.length / 2]) {
    const q = at(s, f);
    assert(network.onMotorRoad(...q), 'grid corner off the asphalt');
    // Side of the nearest centre-line segment (the line curves here since the 2026-12-11 smoothing).
    let near = null, nd = Infinity;
    for (let j = 1; j < s06.line.length; j++) { const [ax, az] = s06.line[j - 1], [bx, bz] = s06.line[j], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((q[0] - ax) * dx + (q[1] - az) * dz) / (dx * dx + dz * dz))), d = Math.hypot(q[0] - ax - dx * t, q[1] - az - dz * t); if (d < nd) { nd = d; near = [ax, az, dx, dz]; } }
    const canteenSide = Math.sign((q[0] - near[0]) * -near[3] + (q[1] - near[1]) * near[2]) === Math.sign(grid.offset);  // at(): +offset along (-dz, dx)
    assert(segDist(...q, s06.line) > .1 && segDist(...q, s06.line) < 5.25 && canteenSide, 'grid must stay in the canteen-side lane');
  }
}
// The S06 and S07 sidewalks join without a grass slot at the node (swallow-front-sidewalk-join).
{
  const inTri = (x, z, [[ax, az], [bx, bz], [cx, cz]]) => {
    const d1 = (x - bx) * (az - bz) - (ax - bx) * (z - bz), d2 = (x - cx) * (bz - cz) - (bx - cx) * (z - cz), d3 = (x - ax) * (cz - az) - (cx - ax) * (z - az);
    return !((d1 < -1e-9 || d2 < -1e-9 || d3 < -1e-9) && (d1 > 1e-9 || d2 > 1e-9 || d3 > 1e-9));
  };
  for (const q of [[-229.5, -33.7], [-230.5, -33.6], [-231.2, -34.6]]) assert(sidewalkPlan.triangles.some(tr => inTri(...q, tr)), `sidewalk gap at ${q}`);
}
console.log('PASS: S06/S07 widened and re-centred in front of 歸燕食巢, 10.5→7 m taper before S22, door-aligned walk/arrival/grid, sidewalk and walking surface continuous', {maxStep: +maxStep.toFixed(3)});

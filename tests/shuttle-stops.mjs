import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createTerrain } from '../terrain.js';
import { createRoadNetwork } from '../roads.js';
import { createSidewalkSurface } from '../sidewalk-surface.js';
import { sidewalkPlan } from '../data/sidewalk-plan.js';
import { gaussStopLayout, gaussBusBay } from '../facilities/gauss-stop/renderer.js';
import { SCHOOL_BUS } from '../vehicles/garage-cars.js';
import { busDoorForward } from '../vehicles/school-bus.js';
import { createHepingWorld } from '../heping-world.js';
import { CAMPUSES, HEPING_SHUTTLE_STOP, SHUTTLE_READER_RADIUS } from '../campus-link.js';

const read = p => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url)));

// 1. Yanchao: Gauss Building waiting shelter boarding card reader & alighting spot
const yc = read('data/campus.json');
const terrain = createTerrain(read('data/elevation.json'), [...yc.places, ...yc.buildings, ...yc.courts, ...yc.water], yc);
const network = createRoadNetwork(yc.roads, terrain.rawHeight, read('data/road-tags.json'), {
  sharedGradeGrid: true,
  pavedAreas: yc.pavedAreas,
  junctionFillets: yc.junctionFillets,
});
const sidewalk = createSidewalkSurface(network, sidewalkPlan, terrain.height);
const gs = gaussStopLayout(yc, sidewalk, terrain.height);

assert(gs && gs.reader, 'Gauss waiting shelter and card reader exist');
assert(sidewalk.heightAt(gs.reader.x, gs.reader.z) !== null, 'Gauss card reader sits on sidewalk');
const yDrop = gs.at(gs.length * 0.5, 0);
assert(sidewalk.heightAt(yDrop.x, yDrop.z) !== null, 'Yanchao alighting spot sits on sidewalk');
assert(!gs.blocked(yDrop.x, yDrop.z, 0.8, yDrop.y), 'Yanchao alighting spot is unobstructed');
assert(Math.hypot(yDrop.x - gs.reader.x, yDrop.z - gs.reader.z) > SHUTTLE_READER_RADIUS,
  'Yanchao alighting spot is outside reader trigger radius');
const yGateMid = [
  (CAMPUSES.yanchao.gate.a[0] + CAMPUSES.yanchao.gate.b[0]) / 2,
  (CAMPUSES.yanchao.gate.a[1] + CAMPUSES.yanchao.gate.b[1]) / 2,
];
assert(Math.hypot(yGateMid[0] - gs.reader.x, yGateMid[1] - gs.reader.z) > 100,
  'Yanchao main gate no longer overlaps shuttle reader');

// The bus itself waits beside the shelter (user 2026-12-23): on the asphalt, door at the reader, nose south, own lane only.
const bay = gaussBusBay(gs, (x, z) => network.walkHeight(x, z), { doorForward: busDoorForward(SCHOOL_BUS), width: SCHOOL_BUS.wid });
const fwd = [-Math.sin(bay.yaw), -Math.cos(bay.yaw)], side = [-fwd[1], fwd[0]];
assert(fwd[1] > 0.8, 'Bus faces south with the traffic on the shelter side');
assert(Math.hypot(bay.door.x - gs.reader.x, bay.door.z - gs.reader.z) < 2, 'Bus door is beside the card reader');
for (const f of [-5.3, 0, 5.3]) for (const q of [-1.24, 1.24]) {
  const x = bay.x + fwd[0] * f + side[0] * q, z = bay.z + fwd[1] * f + side[1] * q, road = network.nearest(x, z, true);
  assert(sidewalk.heightAt(x, z) === null && road.d < road.width / 2, `Bus corner ${f}/${q} is on the asphalt`);
  const c = network.nearest(bay.x, bay.z, true), lane = Math.hypot(x - bay.x, z - bay.z);
  assert(c.d > SCHOOL_BUS.wid / 2 && lane < 6, 'Bus keeps clear of the centre line');
}

// 2. Heping: Roundabout left-half boarding card reader & right-half alighting spot
const hp = read('campuses/heping/campus.json');
const world = createHepingWorld(hp, []);
const [rcx, rcz] = HEPING_SHUTTLE_STOP.roundaboutCenter;
const lx = -0.383, lz = -0.924; // left of gate-to-roundabout entry
const rx = 0.383, rz = 0.924;   // right of gate-to-roundabout entry

const hr = HEPING_SHUTTLE_STOP.reader;
const ha = HEPING_SHUTTLE_STOP.alighting;
const hs = HEPING_SHUTTLE_STOP.alightingSign;

const readerLeftDot = (hr.x - rcx) * lx + (hr.z - rcz) * lz;
const alightRightDot = (ha.x - rcx) * rx + (ha.z - rcz) * rz;
assert(readerLeftDot > 15, `Heping card reader must be on roundabout left half (got ${readerLeftDot.toFixed(2)})`);
assert(alightRightDot > 15, `Heping alighting spot must be on roundabout right half (got ${alightRightDot.toFixed(2)})`);

assert(world.inCampus(hr.x, hr.z) && !world.blocked(hr.x, hr.z, 0.35), 'Heping card reader is in campus and clear');
assert.equal(world.groundKind(hr.x, hr.z), 'tile', 'Heping card reader stands on paved walkway');

const standX = hr.x + hr.nx * 1.2, standZ = hr.z + hr.nz * 1.2;
assert(world.inCampus(standX, standZ) && !world.blocked(standX, standZ, 0.35), 'Standing spot in front of Heping card reader is clear');
assert(Math.hypot(standX - hr.x, standZ - hr.z) < SHUTTLE_READER_RADIUS, 'Standing spot triggers Heping shuttle prompt');

assert(world.inCampus(ha.x, ha.z) && !world.blocked(ha.x, ha.z, 0.35), 'Heping alighting spot is in campus and clear');
assert.equal(world.groundKind(ha.x, ha.z), 'tile', 'Heping alighting spot is on paved walkway');
assert(Math.hypot(ha.x - hr.x, ha.z - hr.z) > SHUTTLE_READER_RADIUS * 4, 'Heping alighting and boarding are on opposite halves of roundabout');
assert(Math.hypot(ha.x - hs.x, ha.z - hs.z) > 1.5, 'Heping alighting sign does not block alighting spot');

console.log('PASS: Yanchao Gauss shelter & Heping roundabout shuttle stops verified', {
  yanchaoReader: [+gs.reader.x.toFixed(2), +gs.reader.z.toFixed(2)],
  yanchaoAlighting: [+yDrop.x.toFixed(2), +yDrop.z.toFixed(2)],
  hepingReader: [hr.x, hr.z],
  hepingAlighting: [ha.x, ha.z],
});

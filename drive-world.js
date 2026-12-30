// Drive-route world (drive.html): streams roadside scenery along a pre-built route line
// (routes/<id>/route.json, scripts/build-drive-route.py). Only a corridor along the route is
// built; every chunk is generated from a seed so it looks the same each time it is re-created.
// Cross-sections, lanes, heights, buildings, trees, signals and signs are MODEL APPROXIMATIONS;
// junction positions and leg bearings come from the OSRM/OSM intersections. Every route uses the
// one common drive frame (x east, z south, origin = the Yanchao gate) and ground grid
// (routes/terrain.json, drive-terrain.js).
//
// Road bodies are built by one routine for every "strip": the route itself, the mainline that
// continues past our diverge / arrives before our merge ("ghosts"), other interchanges' ramps
// and urban cross streets. A strip exposes n, s, x, z, y, tx, tz, cs, lanes, flags, point(i,u).

import { addYanchaoGate, gateCovers, LINK_NAMES } from './drive-gate.js';
import { indexLandmarks, createLandmarkBuilder } from './drive-landmarks.js';

export const CHUNK_SAMPLES = 100; // 400 m at 4 m sampling

const LANE = { urban: 3.3, ramp: 3.6, freeway: 3.75 };
const KIND = ['urban', 'ramp', 'freeway'];
const DECK = 1.3;          // viaduct deck depth below the road surface
const PIER_SPACING = 30;   // m
const CROSS_HALF = 7.2;    // urban cross-street road half width (2 + 2 lanes)
const CROSS_WALK = 3.0;    // cross-street sidewalk width
const SIGNAL_CYCLE = [38, 3, 29]; // green, yellow, red (s, model)

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function movingAverage(values, window) {
  const n = values.length, out = new Float32Array(n);
  let sum = 0, a = 0, b = -1;
  for (let i = 0; i < n; i++) {
    const lo = Math.max(0, i - window), hi = Math.min(n - 1, i + window);
    while (b < hi) sum += values[++b];
    while (a < lo) sum -= values[a++];
    out[i] = sum / (b - a + 1);
  }
  return out;
}

function flags(n) {
  return { noRailL: new Uint8Array(n), noRailR: new Uint8Array(n), noWalkL: new Uint8Array(n), noWalkR: new Uint8Array(n), box: new Uint8Array(n), rampBox: new Uint8Array(n), skipSurface: new Uint8Array(n), noMedian: new Uint8Array(n), noPier: new Uint8Array(n),
    sec: new Uint8Array(n), cut: new Uint8Array(n), grow: new Uint8Array(n), exitIn: new Uint8Array(n), noEdgeR: new Uint8Array(n) };   // lane merges (drive-network.js LANE_MERGES)
}

// Rotate the forward vector clockwise (towards +u) by `deg` degrees.
function legDirection(tx, tz, deg) {
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return [c * tx - s * tz, c * tz + s * tx];
}

// Signal state for a junction at simulated time t (seconds); same for both directions of our road.
export function signalPhase(j, t) {
  const k = j.phaseOf || j;   // a shadowed junction runs on the clock of the junction drawing it
  const [g, y, r] = k.split || SIGNAL_CYCLE, cycle = g + y + r;
  const p = ((t + (k.phaseS ?? k.s) * 0.37 + (k.phaseShift || 0)) % cycle + cycle) % cycle;   // phaseS: the junction of the road that draws it
  if (p < g) return { state: 'green', left: g - p };
  if (p < g + y) return { state: 'yellow', left: g + y - p };
  return { state: 'red', left: cycle - p };
}

// ---------------------------------------------------------------------------------------------
// Straight strips (ghost mainlines, ramp stubs, cross streets)
// ---------------------------------------------------------------------------------------------
// `island` = planted median island width on divided arterials (urban only; 0 = painted centre line).
// `sep` = planted separator island between the `fast` inner lanes (快車道) and the slow lanes
// (慢車道) outside it (快慢車道分隔, urban only; 0 = none).
function crossSection(kindName, lanes, island = 0, sep = 0, fast = 0) {
  const w = LANE[kindName];
  if (kindName === 'urban') { const a = island > 0 ? island / 2 + 0.35 : 0.2; return { ownA: a, ownB: a + lanes * w + sep, outer: a + 0.4 + lanes * w + sep, opp: 1, sidewalk: CROSS_WALK, median: 0, rail: 0, laneW: w, island, sep, fast }; }
  if (kindName === 'freeway') return { ownA: 1.6, ownB: 1.6 + lanes * w, outer: 4.6 + lanes * w, opp: 1, sidewalk: 0, median: 1, rail: 1, laneW: w, island: 0, sep: 0, fast: 0 };
  const W = lanes * w;
  return { ownA: -W / 2, ownB: W / 2, outer: W / 2 + 1.6, opp: 0, sidewalk: 0, median: 0, rail: 1, laneW: w, island: 0, sep: 0, fast: 0 };
}

function makeStraight({ x0, z0, dx, dz, length, kindName, lanes, height, groundHeight = null, step = 4, roadOffset = 0, oneway = false }) {
  const n = Math.max(2, Math.round(length / step) + 1);
  const x = new Float64Array(n), z = new Float64Array(n), s = new Float64Array(n), y = new Float32Array(n), groundY = new Float32Array(n);
  const tx = new Float32Array(n).fill(dx), tz = new Float32Array(n).fill(dz);
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * length;
    x[i] = x0 + dx * t; z[i] = z0 + dz * t; s[i] = t; y[i] = height(t); groundY[i] = groundHeight ? groundHeight(t) : 0;
  }
  const c = crossSection(kindName, lanes), cs = {};
  if (oneway && kindName === 'urban') {
    const hw = (lanes * c.laneW) / 2;
    c.ownA = -hw; c.ownB = hw; c.outer = hw + 0.4; c.opp = 0; c.island = 0; c.sep = 0; c.fast = 0;
  }
  for (const k of Object.keys(c)) cs[k] = new Float32Array(n).fill(c[k]);
  cs.left = new Float32Array(n).fill(-c.outer);
  cs.oppA = cs.ownA; cs.oppB = cs.ownB; cs.islandOpp = cs.island;
  const kind = new Uint8Array(n).fill(KIND.indexOf(kindName)), laneArr = new Float32Array(n).fill(lanes);
  return {
    n, s, x, z, y, groundY, tx, tz, cs, kind, lanes: laneArr, lanesOpp: laneArr, env: new Uint8Array(n), flags: flags(n), roadOffset,
    point: (i, u) => [x[i] - tz[i] * u, z[i] + tx[i] * u],
  };
}

// ---------------------------------------------------------------------------------------------
// Route model: centre line, tangents, curvature, heights and blended cross-section per sample.
// u is the lateral offset (positive = right of the driving direction).
// ---------------------------------------------------------------------------------------------
// Lane centres of one direction as |u|, inner lane first. Where a route has its own carriageway
// edges (route.json carriageways, 國10下 at 仁武) lanes are counted from the outer edge, so the
// inner (ramp) lane opens and closes on the inner side and the through lanes keep their line.
export function laneOffsets(f, dir = 1) {
  const n = Math.max(1, Math.round(dir > 0 ? f.lanes : f.lanesOpp)), out = [];
  if (f.cw) { const b = dir > 0 ? f.ownB : f.oppB; for (let k = 0; k < n; k++) out.push(b - (n - k - 0.5) * f.laneW); return out; }
  const sep = f.sep > 0.6 && f.fast > 0 ? f.sep : 0;
  for (let k = 0; k < n; k++) out.push(f.ownA + (k + 0.5) * f.laneW + (sep && k >= f.fast ? sep : 0));
  return out;
}
// Half width of the planted median island on the side of u (+ = our side).
export const islandHalf = (f, u) => (u >= 0 ? f.island : f.islandOpp) / 2;

export function createRoute(data, { terrain = null, network = false } = {}) {
  const S = data.samples, n = S.x.length, step = data.step;
  const x = Float64Array.from(S.x), z = Float64Array.from(S.z);
  const y = S.y ? Float32Array.from(S.y) : new Float32Array(n);
  const groundY = S.groundY ? Float32Array.from(S.groundY) : new Float32Array(n);
  const s = new Float64Array(n);
  for (let i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]);
  const tx = new Float32Array(n), tz = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    const dx = x[b] - x[a], dz = z[b] - z[a], l = Math.hypot(dx, dz) || 1;
    tx[i] = dx / l; tz[i] = dz / l;
  }
  // Signed curvature (positive = turning right, centre on +u side).
  const kRaw = new Float32Array(n);
  for (let i = 2; i < n - 2; i++) {
    const c = tx[i - 2] * tz[i + 2] - tz[i - 2] * tx[i + 2];
    kRaw[i] = c / (s[i + 2] - s[i - 2]);
  }
  const curv = movingAverage(kRaw, 3);
  // Clamp curvature: the largest same-signed curvature nearby (smoothing underestimates corners).
  const curvClamp = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let pos = 0, neg = 0;
    for (let j = Math.max(1, i - 6); j <= Math.min(n - 2, i + 6); j++) {
      const k1 = (tx[j - 1] * tz[j + 1] - tz[j - 1] * tx[j + 1]) / (s[j + 1] - s[j - 1]);
      pos = Math.max(pos, kRaw[j], k1); neg = Math.min(neg, kRaw[j], k1);
    }
    curvClamp[i] = curv[i] >= 0 ? pos : neg;
  }

  const kind = new Uint8Array(n);
  for (let i = 0; i < n; i++) kind[i] = KIND.indexOf(data.names[S.name[i]].kind);
  const lanes = Float32Array.from(S.lanes);
  // Raw cross-section numbers, blended so every edge is continuous between road kinds.
  const raw = { ownA: [], ownB: [], outer: [], opp: [], sidewalk: [], median: [], rail: [], laneW: [], island: [], sep: [] };
  const fastN = S.fast ? Uint8Array.from(S.fast) : new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const c = crossSection(KIND[kind[i]], lanes[i], S.island ? S.island[i] : (data.names[S.name[i]].median || 0), S.sep ? S.sep[i] : 0, fastN[i]);
    if (KIND[kind[i]] === 'urban') c.sidewalk = LINK_NAMES.has(data.names[S.name[i]].name) ? 0 : 3.5;   // no sidewalk along 校區聯絡道
    for (const k of Object.keys(raw)) raw[k].push(c[k]);
  }
  const B = 12; // 48 m transitions
  const cs = {};
  for (const k of Object.keys(raw)) cs[k] = movingAverage(raw[k], B);
  cs.fast = fastN;
  cs.left = new Float32Array(n);
  for (let i = 0; i < n; i++) cs.left[i] = -cs.outer[i];
  // The other direction mirrors ours, except where the route has its own edges per direction
  // (route.json carriageways, user 2026-12-22: at 仁武 the lanes are not the same both ways).
  cs.oppA = cs.ownA; cs.oppB = cs.ownB; cs.islandOpp = cs.island;
  let lanesOpp = lanes, cw = null;
  const rampLanes = [];
  if (data.carriageways) {
    const C = data.carriageways, w = LANE.urban;
    cw = new Uint8Array(n); lanesOpp = Float32Array.from(lanes);
    cs.oppA = Float32Array.from(cs.ownA); cs.oppB = Float32Array.from(cs.ownB); cs.islandOpp = Float32Array.from(cs.island);
    for (let k = 0, m = C.own.b.length; k < m; k++) {
      const i = C.i0 + k, g = Math.min(1, (Math.min(k, m - 1 - k) + 1) / 13);   // from / into the general section over 48 m
      cw[i] = 1; cs.laneW[i] = w;
      const edges = (A, Bo, I, S) => { Bo[i] += (S.b[k] - Bo[i]) * g; A[i] += (S.b[k] - S.n[k] * w - A[i]) * g; I[i] += (2 * (S.b[k] - S.n[k] * w - 0.35) - I[i]) * g; };
      edges(cs.ownA, cs.ownB, cs.island, C.own); edges(cs.oppA, cs.oppB, cs.islandOpp, C.opp);
      cs.outer[i] = cs.ownB[i] + 0.4; cs.left[i] = -cs.oppB[i] - 0.4;
      lanes[i] = Math.floor(C.own.n[k] + 0.2); lanesOpp[i] = Math.floor(C.opp.n[k] + 0.2);
    }
    for (const r of C.ramp) rampLanes.push({ ...r, a: Math.min(r.s0, r.s1), b: Math.max(r.s0, r.s1) });
  }
  // The ramp-serving innermost lane of travel direction `dir` at distance `dist`, or null.
  const rampLaneAt = (dist, dir) => rampLanes.find(r => r.dir === dir && dist >= r.a && dist <= r.b) || null;
  // One-way stretch of a surface route (route.json samples.oneway, user 2026-12-21: 大中一路 at
  // 鼎金): only our carriageway is drawn; the other direction drives its own bypass strip (drive-
  // network.js). The far kerb closes in on our lanes over 48 m, across the planted island.
  if (S.oneway) {
    const w = movingAverage(Array.from(S.oneway, v => +v), 6);   // ±24 m
    for (let i = 0; i < n; i++) {
      if (w[i] <= 0) continue;
      cs.left[i] += (cs.ownA[i] - 0.4 - cs.left[i]) * w[i];
      cs.opp[i] *= 1 - w[i];
      if (cs.left[i] > cs.island[i] / 2 - 0.6) cs.island[i] = 0;   // drawn from the far kerb (see the island below)
    }
  }

  function indexAt(dist) {
    if (dist <= 0) return 0;
    if (dist >= s[n - 1]) return n - 2;
    let i = Math.min(n - 2, Math.floor(dist / step));
    while (i > 0 && s[i] > dist) i--;
    while (i < n - 2 && s[i + 1] < dist) i++;
    return i;
  }
  // Inner-side offsets are clamped below the local radius so ribbons never fold over.
  function clampU(i, u) {
    const k = curvClamp[i];
    if (k * u > 0) {
      const lim = 0.7 / Math.abs(k);
      if (Math.abs(u) > lim) return Math.sign(u) * lim;
    }
    return u;
  }
  function point(i, u) {
    const uc = clampU(i, u);
    return [x[i] - tz[i] * uc, z[i] + tx[i] * uc];
  }
  const fl = flags(n);
  // the open forecourt outside the Yanchao gate (drive_gate_link.py OPEN): no island to cross there, and
  // none is drawn beside the 警衛室 itself or where it is only painted (drive-gate.js hatch)
  if (data.campusLinks?.yanchao && S.island) {
    const atEnd = data.campusLinks.yanchao.end === 'end';
    fl.noIsland = new Uint8Array(n);
    for (let i = 0; i < n; i++) { const d = atEnd ? s[n - 1] - s[i] : s[i]; if (d < 9 || (d > 44 && d < 78)) fl.noIsland[i] = 1; else if (d <= 44) fl.box[i] = 1; }
  }
  const mark = (arr, s0, s1) => { for (let i = indexAt(s0); i < n && s[i] <= s1; i++) if (s[i] >= s0) arr[i] = 1; };

  // Spatial hash for "distance to any road" (route, interchange loops, ghosts, cross streets).
  const CELL = 40, hash = new Map();
  const key = (cx, cz) => cx * 73856093 ^ cz * 19349663;
  const addPoint = (px, pz, half) => {
    const k = key(Math.floor(px / CELL), Math.floor(pz / CELL));
    if (!hash.has(k)) hash.set(k, []);
    hash.get(k).push([px, pz, half]);
  };
  for (let i = 0; i < n; i++) { const [px, pz] = [x[i] - tz[i] * (cs.outer[i] + cs.left[i]) / 2, z[i] + tx[i] * (cs.outer[i] + cs.left[i]) / 2]; addPoint(px, pz, (cs.outer[i] - cs.left[i]) / 2 + cs.sidewalk[i]); }

  // --- junctions (positions and leg bearings from OSRM intersections) -----------------------
  const junctions = [];
  // Lateral offset of a point from the centre line near sample i, with the edges there.
  const lateral = (i, px, pz, reach = 40) => {
    let b = i, bd = Infinity;
    for (let k = Math.max(0, i - reach); k <= Math.min(n - 1, i + reach); k++) { const d = (x[k] - px) ** 2 + (z[k] - pz) ** 2; if (d < bd) { bd = d; b = k; } }
    return { i: b, u: (px - x[b]) * -tz[b] + (pz - z[b]) * tx[b], left: cs.left[b], outer: cs.outer[b] };
  };
  // Reviewed junctions (route.json legSpec, scripts/drive_city_line.py, user 2026-12-22): every
  // street has its own point on the centre line, bearing and width, so streets that meet the road
  // side by side or at a flat angle are drawn where they are; sidewalks open where a street passes.
  function specJunction(raw, j) {
    let boxHalf = 0;
    for (const g of raw.legSpec) {
      let t0 = g.start || 0;
      if (!t0) for (; t0 < 60; t0 += 0.5) { const q = lateral(j.i, g.x + g.dx * t0, g.z + g.dz * t0); if (q.u < q.left || q.u > q.outer) break; }
      const e = lateral(j.i, g.x + g.dx * t0, g.z + g.dz * t0), side = e.u > 0 ? 1 : -1;
      const sn = Math.max(0.42, Math.abs(g.dx * -tz[e.i] + g.dz * tx[e.i])), cn = g.dx * tx[e.i] + g.dz * tz[e.i];
      if (!g.start) boxHalf = Math.max(boxHalf, Math.abs(s[e.i] - raw.s) + g.half / sn + 0.5);
      j.legsGeo.push({ corner: g.corner, rel: raw.legs[raw.legSpec.indexOf(g)], side, dx: g.dx, dz: g.dz, x0: g.x, z0: g.z, t0, sn, cn, len: g.len, crossHalf: g.half, mouth: g.mouth || 0, plain: !!g.plain, skip: !!g.undrawn, oneway: g.oneway || 0 });
      for (let k = Math.max(0, j.i - 40); k <= Math.min(n - 1, j.i + 40); k++) for (const sd of [1, -1]) {
        const u = sd > 0 ? cs.outer[k] + 1.75 : cs.left[k] - 1.75, px = x[k] - tz[k] * u, pz = z[k] + tx[k] * u;
        const al = (px - g.x) * g.dx + (pz - g.z) * g.dz, la = Math.abs((px - g.x) * -g.dz + (pz - g.z) * g.dx);
        if (al > 0 && al < g.len && la < g.half + (g.corner ?? CROSS_WALK)) (sd > 0 ? fl.noWalkR : fl.noWalkL)[k] = 1;
      }
      if (raw.skipStub || g.undrawn) continue;
      for (let t = t0; t < t0 + g.len + 2; t += 6) addPoint(g.x + g.dx * t, g.z + g.dz * t, g.half + CROSS_WALK + 1);
    }
    // right-turn slip lanes past the corner islands (raw.slips): our sidewalk opens where they leave
    j.slipsGeo = (raw.slips || []).map(q => {
      const [a, b, c] = q.pts, pts = [], N = 28;
      for (let k = 0; k <= N; k++) {
        const t = k / N, m = 1 - t, dx = 2 * m * (b[0] - a[0]) + 2 * t * (c[0] - b[0]), dz = 2 * m * (b[1] - a[1]) + 2 * t * (c[1] - b[1]), l = Math.hypot(dx, dz);
        pts.push({ x: m * m * a[0] + 2 * m * t * b[0] + t * t * c[0], z: m * m * a[1] + 2 * m * t * b[1] + t * t * c[1], tx: dx / l, tz: dz / l });
      }
      const mid = pts[N / 2], out = Math.sign((mid.x - x[j.i]) * -mid.tz + (mid.z - z[j.i]) * mid.tx);   // side away from the junction
      const near = (px, pz) => { let d = Infinity; for (const p of pts) d = Math.min(d, Math.hypot(p.x - px, p.z - pz)); return d; };
      for (const p of pts) addPoint(p.x, p.z, q.half + CROSS_WALK + 1);
      for (let k = Math.max(0, j.i - 40); k <= Math.min(n - 1, j.i + 40); k++) for (const sd of [1, -1]) {
        const e = sd > 0 ? cs.outer[k] : cs.left[k];
        if ([0.5, 1.75, 3].some(w => near(x[k] - tz[k] * (e + sd * w), z[k] + tx[k] * (e + sd * w)) < q.half + 0.3)) (sd > 0 ? fl.noWalkR : fl.noWalkL)[k] = 1;
      }
      return { pts, half: q.half, out, near };
    });
    j.boxHalf = raw.box || boxHalf;
    if (!raw.minor) mark(fl.box, raw.s - j.boxHalf, raw.s + j.boxHalf);   // minor: the planted median stays closed
    // where the planted island only begins behind the junction, its taper is not planted before it: yellow line
    if (raw.paintBefore) { fl.paintIsland = fl.paintIsland || new Uint8Array(n); mark(fl.paintIsland, raw.s - raw.paintBefore, raw.s - j.boxHalf); }
    j.stopS = raw.s - j.boxHalf - 4.5;
    j.oppStopS = raw.s + j.boxHalf + 4.5;
  }
  for (const raw of data.junctions || []) {
    const i = indexAt(raw.s), j = { ...raw, i, legsGeo: [] };
    if (raw.legSpec) specJunction(raw, j);
    else if (raw.kind === 'urban') {
      let boxHalf = 0;
      const crossHalf = raw.oneway ? 3.7 : CROSS_HALF;
      for (let li = 0; li < raw.legs.length; li++) {
        const rel = raw.legs[li], legLen = (raw.legLengths && raw.legLengths[li]) || 64;
        const sn = Math.sin(rel * Math.PI / 180), cn = Math.cos(rel * Math.PI / 180);
        if (Math.abs(sn) < 0.42) continue;                 // nearly parallel branches are not drawn
        const side = sn > 0 ? 1 : -1, edge = side > 0 ? cs.outer[i] : -cs.left[i];
        const t0 = edge / Math.abs(sn), sCentre = raw.s + t0 * cn;
        const halfRoad = crossHalf / Math.abs(sn), halfAll = (crossHalf + CROSS_WALK) / Math.abs(sn);
        boxHalf = Math.max(boxHalf, Math.abs(sCentre - raw.s) + halfRoad + 0.5);
        mark(side > 0 ? fl.noWalkR : fl.noWalkL, sCentre - halfAll - 0.5, sCentre + halfAll + 0.5);
        const [dx, dz] = legDirection(tx[i], tz[i], rel);
        j.legsGeo.push({ rel, side, dx, dz, t0, sn: Math.abs(sn), cn, len: legLen, crossHalf });
        for (let t = t0; t < t0 + legLen + 2; t += 6) addPoint(x[i] + dx * t, z[i] + dz * t, crossHalf + CROSS_WALK + 1);
      }
      if (!j.legsGeo.length) continue;
      j.boxHalf = boxHalf;
      // an unsignalled side street on the 仁武 stretch joins one carriageway only: the lanes and the island run on
      if (raw.signal || raw.size > 3 || !(cw && cw[i])) mark(fl.box, raw.s - boxHalf, raw.s + boxHalf);
      j.stopS = raw.s - boxHalf - 4.5;
      j.oppStopS = raw.s + boxHalf + 4.5;
    } else if (raw.kind === 'interchange') {
      for (const rel of raw.legs) {
        const exit = Math.abs(rel) < 90, railFlag = rel < 0 ? fl.noRailL : fl.noRailR;
        if (exit) mark(railFlag, raw.s - 10, raw.s + 170); else mark(railFlag, raw.s - 170, raw.s + 10);
        const [dx, dz] = legDirection(tx[i], tz[i], exit ? Math.max(6, Math.abs(rel)) * Math.sign(rel || 1) : Math.min(-6 + 180, Math.abs(rel)) * Math.sign(rel || 1));
        j.legsGeo.push({ rel, exit, dx, dz });
        if (!network) for (let t = 0; t < 330; t += 8) addPoint(x[i] + dx * t, z[i] + dz * t, 8);
      }
    }
    junctions.push(j);
  }
  const signals = junctions.filter(j => j.signal && j.kind === 'urban');

  // --- ghost mainlines: the inner guardrail of our ramp stops in the gore -------------------
  const gore = data.gore || 300;
  // In the road network (drive-network.js) the OSM mainlines and ramps (routes/interchanges.json)
  // replace the ghost mainlines and the straight ramp stubs; the gore marks stay.
  const ghosts = (data.ghosts || []).map(g => {
    if (g.mode === 'continue') mark(fl.noRailL, g.s - 20, g.s + gore); else mark(fl.noRailL, g.s - gore, g.s + 20);
    const sign = g.mode === 'continue' ? 1 : -1;
    if (!network) for (let t = 0; t < g.length; t += 10) addPoint(g.x + g.tx * t * sign, g.z + g.tz * t * sign, crossSection('freeway', g.lanes).outer + 2);
    return g;
  }).filter(() => !network);

  // --- 機車專用道 beside urban overpasses (route.json scooterPaths): u is signed in the route
  // frame, `open` = transition progress from the outer lane (0) to the separate path (1).
  const scooterPaths = (data.scooterPaths || []).map(p => {
    const sp = { ...p, i1: p.i0 + p.u.length - 1 };
    for (let k = 0; k < p.u.length; k++) {
      const i = p.i0 + k, [px, pz] = point(i, p.u[k]);
      addPoint(px, pz, p.width / 2 + 0.5);
      if (p.open[k] > 0.05) mark(p.u[k] > 0 ? fl.noWalkR : fl.noWalkL, s[i] - 1, s[i] + 1);
    }
    return sp;
  });
  // The scooter path for travel direction `dir` at distance `dist` (interpolated), or null.
  function scooterAt(dist, dir) {
    for (const p of scooterPaths) {
      if (p.dir !== dir || dist < s[p.i0] || dist > s[p.i1]) continue;
      const i = Math.min(p.i1 - 1, indexAt(dist)), k = i - p.i0, t = Math.min(1, Math.max(0, (dist - s[i]) / ((s[i + 1] - s[i]) || 1)));
      const u = p.u[k] + (p.u[k + 1] - p.u[k]) * t, open = p.open[k] + (p.open[k + 1] - p.open[k]) * t;
      const yR = y[i] + (y[i + 1] - y[i]) * t, gR = groundY[i] + (groundY[i + 1] - groundY[i]) * t;
      return { path: p, u, open, width: p.width, deck: p.deck, y: p.deck ? yR : yR + (gR - yR) * open };
    }
    return null;
  }
  // --- viaducts overhead (route.json overhead, OSM line, model height/width): decks in the
  // route frame, each point [x, z, nearest sample, pier, optional height]. underDeck marks samples
  // under a deck (no median trees there).
  const underDeck = new Uint8Array(n);
  const underRamp = new Uint8Array(n);
  const overhead = (data.overhead || []).map(o => {
    const P = o.pts, m = P.length, half = o.width / 2;
    const L = [], R = [], Yt = [], H = [];
    for (let k = 0; k < m; k++) {
      const a = P[Math.max(0, k - 1)], b = P[Math.min(m - 1, k + 1)];
      let dx = b[0] - a[0], dz = b[1] - a[1];
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      L.push([P[k][0] + dz * half, P[k][1] - dx * half]); R.push([P[k][0] - dz * half, P[k][1] + dx * half]);
      const h = P[k].length > 4 && P[k][4] != null ? P[k][4] : o.height;
      H.push(h);
      Yt.push(groundY[P[k][2]] + h);
      const [px, pz] = P[k], i = P[k][2];
      if (o.ramp && k % 2 === 0) addPoint(px, pz, half + 2.5);
      const tl = Math.hypot(tx[i], tz[i]) || 1, u = ((px - x[i]) * -tz[i] + (pz - z[i]) * tx[i]) / tl;
      if (Math.abs(u) < half + 2 + Math.max(cs.outer[i], -cs.left[i])) {
        for (let j = Math.max(0, i - 2); j <= Math.min(n - 1, i + 2); j++) {
          underDeck[j] = 1;
          if (o.ramp && h < 1.8) underRamp[j] = 1;
        }
      }
    }
    return { ...o, L, R, Yt, H, hide: new Uint8Array(m) };   // hide: drawn by a freeway route (drive-network.js)
  });
  // Surface height at (dist, u): the ground-level scooter lane where u lies on it, else the road.
  function heightAt(dist, u) {
    const f = frame(dist);
    for (const dir of [1, -1]) {
      const sp = scooterAt(dist, dir);
      if (sp && !sp.deck && Math.abs(u - sp.u) <= sp.width / 2 + 0.6) return sp.y;
    }
    return f.y;
  }

  function clearance(px, pz) {
    // distance to the nearest road edge (negative = on a road)
    const cx = Math.floor(px / CELL), cz = Math.floor(pz / CELL);
    let best = Infinity;
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
      const list = hash.get(key(cx + a, cz + b));
      if (!list) continue;
      for (const [qx, qz, half] of list) {
        const d = Math.hypot(px - qx, pz - qz) - half;
        if (d < best) best = d;
      }
    }
    return best;
  }

  // Interpolated frame at distance `dist`.
  function frame(dist) {
    const i = indexAt(dist), t = Math.min(1, Math.max(0, (dist - s[i]) / ((s[i + 1] - s[i]) || 1)));
    const lerp = (arr) => arr[i] + (arr[i + 1] - arr[i]) * t;
    const tc = fl.cut[i] ? +(t >= 0.5) : t, lerpC = (arr) => arr[i] + (arr[i + 1] - arr[i]) * tc;   // the lanes change at once there
    const fx = tx[i] + (tx[i + 1] - tx[i]) * t, fz = tz[i] + (tz[i + 1] - tz[i]) * t, l = Math.hypot(fx, fz) || 1;
    return {
      i, t, x: x[i] + (x[i + 1] - x[i]) * t, z: z[i] + (z[i + 1] - z[i]) * t, y: lerp(y), groundY: lerp(groundY), tx: fx / l, tz: fz / l,
      grade: (y[i + 1] - y[i]) / ((s[i + 1] - s[i]) || 1),
      curv: lerp(curv), ownA: lerpC(cs.ownA), ownB: lerpC(cs.ownB), outer: lerpC(cs.outer), left: lerpC(cs.left),
      opp: lerpC(cs.opp), median: lerp(cs.median), rail: lerp(cs.rail), sidewalk: lerp(cs.sidewalk), laneW: lerpC(cs.laneW), sec: fl.sec[i], grow: fl.grow[t < 0.5 ? i : i + 1], exitIn: fl.exitIn[i], lanes: lanes[t < 0.5 ? i : i + 1],
      oppA: lerpC(cs.oppA), oppB: lerpC(cs.oppB), islandOpp: lerpC(cs.islandOpp), lanesOpp: lanesOpp[t < 0.5 ? i : i + 1], cw: cw ? cw[t < 0.5 ? i : i + 1] : 0,
      island: lerp(cs.island), box: fl.box[t < 0.5 ? i : i + 1], rampBox: fl.rampBox ? fl.rampBox[t < 0.5 ? i : i + 1] : 0, sep: lerp(cs.sep), fast: cs.fast[t < 0.5 ? i : i + 1],
      name: data.names[S.name[t < 0.5 ? i : i + 1]], env: S.env[i],
      limit: S.limit ? S.limit[t < 0.5 ? i : i + 1] : data.names[S.name[t < 0.5 ? i : i + 1]].limit,
    };
  }
  // Nearest route position (s along, u lateral, + = right) of a free point; `hint` is a nearby s
  // (searched ±100 m), or null for a whole-route search. Beyond either end the end segment is
  // extended, so s can be slightly < 0 or > length near the campus gates.
  function project(px, pz, hint = null, span = 25) {
    let a = 0, b = n - 2;
    if (hint !== null) { const c = indexAt(hint); a = Math.max(0, c - span); b = Math.min(n - 2, c + span); }
    let best = Infinity, out = { s: 0, u: 0, i: 0 };
    for (let i = a; i <= b; i++) {
      const dx = x[i + 1] - x[i], dz = z[i + 1] - z[i], L2 = dx * dx + dz * dz || 1;
      let f = ((px - x[i]) * dx + (pz - z[i]) * dz) / L2;
      f = Math.max(i === 0 ? -20 : 0, Math.min(i === n - 2 ? 20 : 1, f));
      const qx = x[i] + dx * f, qz = z[i] + dz * f, d = (px - qx) ** 2 + (pz - qz) ** 2;
      if (d < best) { best = d; const L = Math.sqrt(L2); out = { s: s[i] + f * L, u: ((px - qx) * -dz + (pz - qz) * dx) / L, i }; }
    }
    return out;
  }
  // Ground beside the road (shared terrain grid, drive-terrain.js): level with the road ground over
  // the carriageway, sidewalks and 3 m beyond, then blending into the terrain over TERRAIN_BLEND m.
  const TERRAIN_BLEND = 25;
  function groundAtU(i, u) {
    const g0 = groundY[i];
    if (!terrain) return g0;
    const a = cs.left[i] - cs.sidewalk[i] - 3, b = cs.outer[i] + cs.sidewalk[i] + 3;
    if (u >= a && u <= b) return g0;
    const d = Math.min(1, (u > b ? u - b : a - u) / TERRAIN_BLEND), tt = d * d * (3 - 2 * d);
    const [px, pz] = point(i, u);
    return g0 + (terrain.heightAt(px, pz) - g0) * tt;
  }
  const shadow = new Uint8Array(n);   // 1 = this stretch is drawn by another road of the network
  // Height of a reviewed side street `d` m from the centre line: our road's height at the kerb, then
  // the ground (highest across its width), so its end is not buried where the terrain rises.
  function legHeight(j, leg, d) {
    let h = -Infinity;
    for (const w of [-leg.crossHalf - 2, 0, leg.crossHalf + 2]) {
      const q = lateral(j.i, leg.x0 + leg.dx * d - leg.dz * w, leg.z0 + leg.dz * d + leg.dx * w, 45);
      h = Math.max(h, groundAtU(q.i, q.u));
    }
    return h + (y[j.i] - groundY[j.i]);
  }
  const splitOpp = () => { if (cs.oppB === cs.ownB) cs.oppB = Float32Array.from(cs.ownB); if (lanesOpp === lanes) out.lanesOpp = lanesOpp = Float32Array.from(lanes); };
  const out = { splitOpp, legHeight, cw, lanesOpp, rampLanes, rampLaneAt, data, n, step, shadow, hash, length: s[n - 1], x, z, y, groundY, s, tx, tz, curv, kind, lanes, cs, env: S.env, flags: fl, junctions, signals, ghosts, scooterPaths, overhead, underDeck, underRamp, scooterAt, heightAt, clearance, indexAt, point, groundAtU, terrain, clampU, frame, project };
  // Landmarks (OSM footprints / points; drive-landmarks.js): procedural scenery keeps out of them.
  const lm = indexLandmarks(out);
  out.landmarks = lm.list; out.landmarkHit = (x, z, pad = 0, except = null) => lm.hit(x, z, pad, except) || (except === null && lm.viewHit(x, z, pad)) || null;
  out.landmarkOnly = lm.hit; out.campusFront = lm.campusFront;
  return out;
}

// ---------------------------------------------------------------------------------------------
// Shared materials and textures
// ---------------------------------------------------------------------------------------------
function canvasTexture(THREE, w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createMaterials(THREE) {
  const facade = canvasTexture(THREE, 64, 64, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#4a5258'; g.fillRect(12, 16, 40, 30);           // window
    g.fillStyle = '#7d8a90'; g.fillRect(14, 18, 17, 26); g.fillRect(33, 18, 17, 26);
    g.fillStyle = '#d8d8d8'; g.fillRect(8, 46, 48, 4);              // sill / balcony edge
  });
  facade.wrapS = facade.wrapT = THREE.RepeatWrapping;
  const factory = canvasTexture(THREE, 64, 64, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e3e3e3'; for (let i = 0; i < 64; i += 8) g.fillRect(i, 0, 3, 64); // ribbed metal
    g.fillStyle = '#5c6468'; g.fillRect(0, 6, 64, 8);
  });
  factory.wrapS = factory.wrapT = THREE.RepeatWrapping;
  const noScooterTex = canvasTexture(THREE, 128, 320, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = 'rgba(236, 234, 226, 0.88)';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'bold 64px "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
    ['禁', '行', '機', '車'].forEach((ch, idx) => g.fillText(ch, w / 2, 46 + idx * 76));
  });
  const offset = (m, f) => Object.assign(m, { polygonOffset: true, polygonOffsetFactor: f, polygonOffsetUnits: f });
  const buildingMat = new THREE.MeshLambertMaterial({ map: facade, vertexColors: true, emissive: new THREE.Color(0x000000), emissiveIntensity: 0 });
  buildingMat.userData.nightGlow = true; buildingMat.userData.glowStrength = 0.22;
  const lampHeadMat = new THREE.MeshBasicMaterial({ color: 0xf3eedf });
  return {
    asphalt: new THREE.MeshLambertMaterial({ color: 0x55585a }),
    asphaltFreeway: new THREE.MeshLambertMaterial({ color: 0x5d6062 }),
    asphaltUnder: offset(new THREE.MeshLambertMaterial({ color: 0x57595b }), 3),   // ghosts / stubs under our road
    sidewalk: new THREE.MeshLambertMaterial({ color: 0xb9b2a6 }),
    curb: new THREE.MeshLambertMaterial({ color: 0x9c978f }),
    white: offset(new THREE.MeshBasicMaterial({ color: 0xe9e7e1 }), -2),
    yellow: offset(new THREE.MeshBasicMaterial({ color: 0xd9b54a }), -2),
    noScooter: offset(new THREE.MeshBasicMaterial({ map: noScooterTex, transparent: true, depthWrite: false }), -3),
    concrete: new THREE.MeshLambertMaterial({ color: 0xbdb9b0 }),
    deck: new THREE.MeshLambertMaterial({ color: 0xa8a49b }),
    deckUnder: new THREE.MeshLambertMaterial({ color: 0x9b978f, side: THREE.DoubleSide }),
    rail: new THREE.MeshLambertMaterial({ color: 0xa9adb0 }),
    post: new THREE.MeshLambertMaterial({ color: 0x6f7477 }),
    noise: new THREE.MeshLambertMaterial({ color: 0x8f9c92, side: THREE.DoubleSide }),
    noiseTop: new THREE.MeshLambertMaterial({ color: 0xb9c6c4, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
    building: buildingMat,
    factory: new THREE.MeshLambertMaterial({ map: factory, vertexColors: true }),
    roof: new THREE.MeshLambertMaterial({ vertexColors: true }),
    arcade: new THREE.MeshLambertMaterial({ color: 0x3e4245 }),
    trunk: new THREE.MeshLambertMaterial({ color: 0x6b5a48 }),
    leaves: new THREE.MeshLambertMaterial({ color: 0x6f8a62 }),
    leavesDark: new THREE.MeshLambertMaterial({ color: 0x55704f }),
    field: offset(new THREE.MeshLambertMaterial({ color: 0x9aa877 }), 2),
    island: new THREE.MeshLambertMaterial({ color: 0x7f9467 }),
    lamp: new THREE.MeshLambertMaterial({ color: 0x8d9295 }),
    lampHead: lampHeadMat,
    signGreen: new THREE.MeshLambertMaterial({ color: 0x2f6b4f }),
    signalBody: new THREE.MeshLambertMaterial({ color: 0x2b2e30 }),
    gateStone: new THREE.MeshLambertMaterial({ color: 0xd8d2c7 }),
    gateAccent: new THREE.MeshLambertMaterial({ color: 0x4e6b5c }),
    terrain: offset(new THREE.MeshLambertMaterial({ vertexColors: true }), 5),
  };
}

// ---------------------------------------------------------------------------------------------
// Geometry helpers (all coordinates relative to the chunk origin ox,oz)
// ---------------------------------------------------------------------------------------------
class Builder {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.idx = []; }
  get count() { return this.pos.length / 3; }
  vertex(x, y, z, nx, ny, nz, u = 0, v = 0, c = null) {
    this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.uv.push(u, v);
    if (c) this.col.push(c[0], c[1], c[2]);
    return this.count - 1;
  }
  quad(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }
  build(THREE) {
    if (!this.idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.col.length) g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

// Horizontal ribbon between offsets ua(i) and ub(i) at road height + yOff (down = facing down).
function ribbon(B, r, i0, i1, ua, ub, yOff, ox, oz, skip = null, down = false, bridgeSkip = false) {
  let prev = null, prevSk = true;
  for (let i = i0; i <= i1; i++) {
    const sk = !!(skip && skip(i));
    const adjVis = bridgeSkip && ((i > i0 && !(skip && skip(i - 1))) || (i < i1 && !(skip && skip(i + 1))));
    if (sk && !adjVis) { prev = null; prevSk = true; continue; }
    const baseY = typeof yOff === 'function' ? yOff(i) : r.y[i] + yOff;
    const yy = baseY + (sk && !down ? -0.006 : 0), ny = down ? -1 : 1;
    const [ax, az] = r.point(i, ua(i)), [bx, bz] = r.point(i, ub(i));
    const a = B.vertex(ax - ox, yy, az - oz, 0, ny, 0, 0, r.s[i] / 4);
    const b = B.vertex(bx - ox, yy, bz - oz, 0, ny, 0, 1, r.s[i] / 4);
    if (prev && !(prevSk && sk)) { if (down) B.quad(prev[0], a, b, prev[1]); else B.quad(prev[0], prev[1], b, a); }
    prev = [a, b]; prevSk = sk;
  }
}

// Vertical wall along offset u(i) between absolute heights yb(i) and yt(i).
function wall(B, r, i0, i1, u, yb, yt, ox, oz, facing = 1, skip = null) {
  let prev = null;
  for (let i = i0; i <= i1; i++) {
    if (skip && skip(i)) { prev = null; continue; }
    const [px, pz] = r.point(i, u(i));
    const nx = -r.tz[i] * facing, nz = r.tx[i] * facing;
    const a = B.vertex(px - ox, yb(i), pz - oz, nx, 0, nz, r.s[i] / 4, 0);
    const b = B.vertex(px - ox, yt(i), pz - oz, nx, 0, nz, r.s[i] / 4, 1);
    if (prev) { if (facing > 0) B.quad(prev[0], prev[1], b, a); else B.quad(prev[0], a, b, prev[1]); }
    prev = [a, b];
  }
}

// Right-turn slip lane of a reviewed junction: asphalt just below the two roads it joins, edge lines
// and an outer sidewalk only where it lies outside both, a zebra halfway.
function buildSlip(B, route, j, q, ox, oz) {
  const at = (p, u) => [p.x - p.tz * u, p.z + p.tx * u];
  const inRoads = ([px, pz], m) => {
    const p = route.project(px, pz, j.s), f = route.frame(p.s);
    return (p.u > f.left - m && p.u < f.outer + m) || j.legsGeo.some(o => (px - o.x0) * o.dx + (pz - o.z0) * o.dz > 0 && Math.abs((px - o.x0) * -o.dz + (pz - o.z0) * o.dx) < o.crossHalf + m);
  };
  // level with our road near it, with the cross street along it, never under the ground between them
  const yAt = ([px, pz]) => {
    const p = route.project(px, pz, j.s), f = route.frame(p.s);
    if (p.u > f.left - 0.3 && p.u < f.outer + 0.3) return f.y;
    const leg = j.legsGeo.find(o => o.side === Math.sign(p.u)) || j.legsGeo[0];
    const d = Math.max(0, (px - leg.x0) * leg.dx + (pz - leg.z0) * leg.dz);
    return Math.max(route.legHeight(j, leg, d), inRoads([px, pz], 0) ? -Infinity : route.groundAtU(p.i, p.u) + 0.03);
  };
  const strip = (M, ua, ub, dy, skip) => {
    for (let k = 0; k + 1 < q.pts.length; k++) {
      const [a, b] = [q.pts[k], q.pts[k + 1]], c = [at(a, ua), at(a, ub), at(b, ub), at(b, ua)];
      if (skip && c.some(skip)) continue;
      const v = c.map(w => M.vertex(w[0] - ox, yAt(w) + dy, w[1] - oz, 0, 1, 0));
      M.quad(v[0], v[1], v[2], v[3]);
    }
  };
  const h = q.half, o = q.out, lo = (a, b) => [Math.min(a, b), Math.max(a, b)];
  strip(B.under, -h, h, -0.012);
  for (const sd of [1, -1]) strip(B.white, ...lo(sd * (h - 0.35), sd * (h - 0.2)), 0.05, w => inRoads(w, 0.1));
  const walkSkip = w => inRoads(w, 0.05);
  strip(B.walk, ...lo(o * h, o * (h + CROSS_WALK)), 0.16, walkSkip);
  for (let k = 0; k + 1 < q.pts.length; k++) for (const u of [o * h, o * (h + CROSS_WALK)]) {
    const [a, b] = [at(q.pts[k], u), at(q.pts[k + 1], u)];
    if (walkSkip(a) || walkSkip(b) || walkSkip(at(q.pts[k], o * (h + CROSS_WALK))) || walkSkip(at(q.pts[k + 1], o * (h + CROSS_WALK)))) continue;
    const v = [[a, -0.3], [a, 0.16], [b, 0.16], [b, -0.3]].map(([w, dy]) => B.curb.vertex(w[0] - ox, yAt(w) + dy, w[1] - oz, 0, 1, 0));
    B.curb.quad(v[0], v[1], v[2], v[3]); B.curb.quad(v[3], v[2], v[1], v[0]);
  }
  const m = q.pts[q.pts.length >> 1];
  for (let u = -h + 0.6; u < h - 0.6; u += 1) {
    const v = [[-1.5, u], [-1.5, u + 0.5], [1.5, u + 0.5], [1.5, u]].map(([d, w]) => { const [px, pz] = at(m, w), c = [px + m.tx * d, pz + m.tz * d]; return B.white.vertex(c[0] - ox, yAt(c) + 0.05, c[1] - oz, 0, 1, 0); });
    B.white.quad(v[0], v[1], v[2], v[3]);
  }
}

// Oriented box (centre cx,cz on the ground, local +x axis = (ax,az)) with metre UVs.
function box(B, cx, cz, y0, w, d, h, ax, az, colour, uvScale = [3, 3.2], roof = null) {
  const bx = -az, bz = ax;
  const hw = w / 2, hd = d / 2;
  const corners = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([p, q]) => [cx + ax * p + bx * q, cz + az * p + bz * q]);
  const y1 = y0 + h;
  for (let k = 0; k < 4; k++) {
    const [x0, z0] = corners[k], [x1, z1] = corners[(k + 1) % 4];
    const len = Math.hypot(x1 - x0, z1 - z0);
    const nx = (z1 - z0) / len, nz = -(x1 - x0) / len;
    const su = len / uvScale[0], sv = h / uvScale[1];
    const a = B.vertex(x0, y0, z0, nx, 0, nz, 0, 0, colour);
    const b = B.vertex(x1, y0, z1, nx, 0, nz, su, 0, colour);
    const c = B.vertex(x1, y1, z1, nx, 0, nz, su, sv, colour);
    const e = B.vertex(x0, y1, z0, nx, 0, nz, 0, sv, colour);
    B.quad(a, e, c, b);
  }
  const R = roof || B;
  const rc = colour.map(v => v * 0.82);
  const r = corners.map(([px, pz]) => R.vertex(px, y1, pz, 0, 1, 0, 0, 0, rc));
  R.quad(r[0], r[3], r[2], r[1]);
}

// Flat quad on the road at frame f between s-offsets (a..b) and lateral (u0..u1).
function roadQuad(B, r, sA, sB, u0, u1, yOff, ox, oz, shift = 0) {   // shift: lateral change from sA to sB
  const fa = r.frame(sA), fb = r.frame(sB);
  const p = (f, u) => { const uc = r.clampU(f.i, u); return [f.x - f.tz * uc - ox, f.z + f.tx * uc - oz]; };
  const [ax, az] = p(fa, u0), [bx, bz] = p(fa, u1), [cx, cz] = p(fb, u1 + shift), [dx, dz] = p(fb, u0 + shift);
  const v = [B.vertex(ax, fa.y + yOff, az, 0, 1, 0), B.vertex(bx, fa.y + yOff, bz, 0, 1, 0), B.vertex(cx, fb.y + yOff, cz, 0, 1, 0), B.vertex(dx, fb.y + yOff, dz, 0, 1, 0)];
  B.quad(v[0], v[1], v[2], v[3]);
}

// Painted gore where a ramp comes alongside (drive-network.js LANE_MERGES): chevrons between the two
// lines g.L and g.R (this road's u per sample) from sample g.i0 (the nose) to g.i1 (the tip).
function buildGoreFill(B, r, g, i0, i1, ox, oz) {
  const P = (sv, k) => { const fr = r.frame(sv), t = fr.t, i = fr.i, a = g.L(i) + (g.L(i + 1) - g.L(i)) * t, b = g.R(i) + (g.R(i + 1) - g.R(i)) * t, u = a + (b - a) * k; return [fr.x - fr.tz * u - ox, fr.y + 0.055, fr.z + fr.tx * u - oz, b - a]; };
  const quad = (...ps) => { const v = ps.map(p => B.white.vertex(p[0], p[1], p[2], 0, 1, 0)); B.white.quad(v[0], v[1], v[2], v[3]); };
  for (let i = Math.max(i0, g.i0); i < Math.min(i1, g.i1); i++) {
    for (let d = 0; d < r.step; d += 2) {
      const sv = r.s[i] + d, w = P(sv, 0)[3];
      if (w < 0.4) continue;
      const back = Math.min(w * 0.45, 3), at = (ds, k) => P(Math.max(0, Math.min(r.length, sv + ds)), k);   // the V points against the traffic
      quad(at(back, 0), at(0, 0.5), at(0.6, 0.5), at(back + 0.6, 0));
      quad(at(0, 0.5), at(back, 1), at(back + 0.6, 1), at(0.6, 0.5));
    }
  }
  const skip = i => i < g.i0 || i >= g.i1;
  ribbon(B.white, r, i0, i1, i => g.R(i) - 0.08, i => g.R(i) + 0.08, 0.052, ox, oz, skip);
}

// ---------------------------------------------------------------------------------------------
// Road body for any strip: surface, sidewalks, markings, median, rails / parapets, viaduct.
// ---------------------------------------------------------------------------------------------
function buildRoadBody(B, r, i0, i1, ox, oz, inst, opt = {}) {
  const cs = r.cs, f = r.flags, Y = r.y, GY = r.groundY || new Float32Array(r.n);
  const dL = r.drawLeft || cs.left, dO = r.drawOuter || cs.outer;
  const trimL = r.trimL, trimR = r.trimR, noOpp = r.noOppDraw;
  const clr = i => Y[i] - GY[i];
  const isSwitchRamp = !!r.switchRamp;
  const elevated = i => clr(i) > (isSwitchRamp ? 0.15 : 0.8);
  const skipSurf = i => !!f.skipSurface[i];
  // surface (bridgeSkip closes 1-sample seam gaps under host roads)
  // (an OSM freeway carriageway strip has the freeway's asphalt: beside our route at an exit it shows next to ours)
  ribbon(opt.under ? B.under : (r.kind[i0] === 2 || isSwitchRamp || r.strip?.kind === 'mainline' ? B.roadFreeway : B.road), r, i0, i1, i => dL[i], i => dO[i], 0.02 + (isSwitchRamp ? -0.003 : (r.roadOffset || 0)), ox, oz, skipSurf, false, true);
  // sidewalks & curbs
  const noWalkR = i => cs.sidewalk[i] < 0.6 || f.noWalkR[i] || (trimR && trimR[i]) || elevated(i) || skipSurf(i);
  const noWalkL = i => cs.sidewalk[i] < 0.6 || f.noWalkL[i] || (trimL && trimL[i]) || elevated(i) || skipSurf(i);
  ribbon(B.walk, r, i0, i1, i => dO[i], i => dO[i] + cs.sidewalk[i], 0.16, ox, oz, noWalkR);
  ribbon(B.walk, r, i0, i1, i => dL[i] - cs.sidewalk[i], i => dL[i], 0.16, ox, oz, noWalkL);
  wall(B.curb, r, i0, i1, i => dO[i], i => Y[i], i => Y[i] + 0.16, ox, oz, -1, noWalkR);
  wall(B.curb, r, i0, i1, i => dL[i], i => Y[i], i => Y[i] + 0.16, ox, oz, 1, noWalkL);

  // markings
  const lw = 0.15;
  const line = (M, u, dashed, skip) => ribbon(M, r, i0, i1, i => u(i) - lw / 2, i => u(i) + lw / 2, 0.05, ox, oz,
    i => skipSurf(i) || (skip && skip(i)) || (dashed && Math.round(r.s[i] / 4) % 3 === 2));   // 4 m dash, 8 m gap at 4 m sampling
  const twoWay = i => cs.opp[i] > 0.5 && !(noOpp && noOpp[i]);
  const inBox = i => f.box[i] || (opt.markFrom && r.s[i] < opt.markFrom);
  const zone = i => !!(r.cw && r.cw[i]);
  // a ramp's opening in the island ends only the inner edge line there, not the lanes beside it
  const atBox = i => inBox(i) && !(zone(i) && f.rampBox[i] && !(opt.markFrom && r.s[i] < opt.markFrom));
  // (and only on the side of the ramp)
  const innerBox = (i, dir) => zone(i) && !atBox(i) ? r.rampLanes.some(q => q.dir === dir && Math.abs(r.s[i] - (q.kind === 'enter' ? q.s1 : q.s0)) < 60) && inBox(i) : inBox(i);
  const hasIsland = i => cs.island && cs.island[i] > 0.6 && !(f.paintIsland && f.paintIsland[i]) && !(noOpp && noOpp[i]);
  const isFreeway = i => cs.median[i] > 0.5 || hasIsland(i);   // divided: edge lines instead of the yellow centre line
  const narrowWedge = i => dO[i] - dL[i] < 1.05;
  // beside an acceleration lane (drive-network.js ACCEL_LANES) the edge line is a thick 穿越虛線
  const atAccel = (i, side) => (r.accelDashes || []).some(a => !a.u && a.side === side && r.s[i] >= a.s0 && r.s[i] < a.s1);
  for (const a of r.accelDashes || []) if (a.u) for (let i = i0; i < i1; i++) {   // (a line of its own, not the edge line)
    if (r.s[i] >= a.s0 && r.s[i] < a.s1 && !skipSurf(i)) roadQuad(B.white, r, r.s[i], r.s[i] + 2, a.u(i) - 0.15, a.u(i) + 0.15, 0.055, ox, oz);
  }
  if (r.accelDashes) for (let i = i0; i < i1; i++) for (const side of [1, -1]) {
    if (!atAccel(i, side) || skipSurf(i)) continue;
    const u = side > 0 ? cs.ownB[i] + 0.1 : -cs.oppB[i] - 0.1;
    roadQuad(B.white, r, r.s[i], r.s[i] + 2, u - 0.15, u + 0.15, 0.055, ox, oz);
  }
  line(B.white, i => Math.min(cs.ownB[i] + 0.1, dO[i] - 0.35), false, i => atBox(i) || (trimR && trimR[i]) || narrowWedge(i) || atAccel(i, 1) || f.cut[i] || f.noEdgeR[i]);
  line(B.white, i => Math.max(cs.ownA[i] - 0.1, dL[i] + 0.35), false, i => (twoWay(i) && !isFreeway(i)) || innerBox(i, 1) || (trimL && trimL[i]) || narrowWedge(i) || f.cut[i]);
  for (const g of r.goreFills || []) buildGoreFill(B, r, g, i0, i1, ox, oz);
  // Thick white dotted acceleration/deceleration guide line (台灣國道加減速車道寬白穿越虛線) along trimmed merge seam
  if ((trimL || trimR) && !r.accelSpan && !r.decelSpan && !r.noSeam) {   // (an ACCEL_LANES ramp: the dashes are on the freeway's edge line)
    for (let i = i0; i < i1; i++) {
      if (skipSurf(i) || f.sec[i] || dO[i] - dL[i] < 0.75) continue;
      if (trimL && trimL[i]) {
        const uDot = dL[i] + 0.32, sA = r.s[i] + 0.4, sB = Math.min(r.s[i + 1], r.s[i] + 2.4);
        if (sB - sA > 0.5) {
          const fa = r.frame(sA), fb = r.frame(sB);
          const p = (fr, u) => [fr.x - fr.tz * u - ox, fr.z + fr.tx * u - oz];
          const [ax, az] = p(fa, uDot - 0.14), [bx, bz] = p(fa, uDot + 0.14), [cx, cz] = p(fb, uDot + 0.14), [dx, dz] = p(fb, uDot - 0.14);
          const v = [B.white.vertex(ax, fa.y + 0.055, az, 0, 1, 0), B.white.vertex(bx, fa.y + 0.055, bz, 0, 1, 0), B.white.vertex(cx, fb.y + 0.055, cz, 0, 1, 0), B.white.vertex(dx, fb.y + 0.055, dz, 0, 1, 0)];
          B.white.quad(v[0], v[1], v[2], v[3]);
        }
      }
      if (trimR && trimR[i]) {
        const uDot = dO[i] - 0.32, sA = r.s[i] + 0.4, sB = Math.min(r.s[i + 1], r.s[i] + 2.4);
        if (sB - sA > 0.5) {
          const fa = r.frame(sA), fb = r.frame(sB);
          const p = (fr, u) => [fr.x - fr.tz * u - ox, fr.z + fr.tx * u - oz];
          const [ax, az] = p(fa, uDot - 0.14), [bx, bz] = p(fa, uDot + 0.14), [cx, cz] = p(fb, uDot + 0.14), [dx, dz] = p(fb, uDot - 0.14);
          const v = [B.white.vertex(ax, fa.y + 0.055, az, 0, 1, 0), B.white.vertex(bx, fa.y + 0.055, bz, 0, 1, 0), B.white.vertex(cx, fb.y + 0.055, cz, 0, 1, 0), B.white.vertex(dx, fb.y + 0.055, dz, 0, 1, 0)];
          B.white.quad(v[0], v[1], v[2], v[3]);
        }
      }
    }
  }
  // 快慢車道分隔: lane k sits beyond the separator when k >= fast
  const hasSep = i => cs.sep && cs.sep[i] > 0.6 && cs.fast[i] > 0;
  const laneLine = (i, k) => cs.ownA[i] + k * cs.laneW[i] + (hasSep(i) && k > cs.fast[i] ? cs.sep[i] : 0);
  if (r.cw) for (const dir of [1, -1]) {   // lanes counted from the outer edge; solid line beside the 機慢車道
    const nL = dir > 0 ? r.lanes : r.lanesOpp, edge = dir > 0 ? cs.ownB : cs.oppB;
    for (let k = 1; k < 5; k++) {          // k lanes outside this line
      const ramp = i => k === nL[i] - 1 && r.rampLaneAt(r.s[i], dir);
      line(B.white, i => dir * (edge[i] - k * cs.laneW[i]), k > 1, i => !zone(i) || nL[i] <= k || atBox(i) || ramp(i));
    }
    // the ramp lane's boundary: 穿越虛線 (short thick dashes), solid over the last 200 m before an entrance
    for (let i = i0; i < i1; i++) {
      const rl = zone(i) && r.rampLaneAt(r.s[i], dir);
      if (!rl || atBox(i) || skipSurf(i) || nL[i] < 3 || nL[i + 1] !== nL[i]) continue;
      const solid = rl.kind === 'enter' && Math.abs(rl.s1 - r.s[i]) < 200, sB = solid ? r.s[i + 1] : r.s[i] + 2;
      const uAt = s => { const q = r.frame(s); return dir * ((dir > 0 ? q.ownB : q.oppB) - (nL[i] - 1) * q.laneW); };
      const u = uAt(r.s[i]);
      roadQuad(B.white, r, r.s[i], sB, u - 0.15, u + 0.15, 0.055, ox, oz, uAt(sB) - u);
      // direction arrows in the lane: a slanted one toward the ramp, straight in the others
      if (r.s[i] % 60 >= r.step) continue;
      const at = (ds, du) => { const q = r.frame(r.s[i] + dir * ds); const uu = dir * ((dir > 0 ? q.ownB : q.oppB) - (nL[i] - 0.5 - lane) * q.laneW) + dir * du; return [q.x - q.tz * uu - ox, q.y + 0.055, q.z + q.tx * uu - oz]; };
      let lane = 0;
      const poly = pts => { const v = pts.map(([a, b]) => { const p = at(a, b); return B.white.vertex(p[0], p[1], p[2], 0, 1, 0); }); if (v.length === 4) B.white.quad(v[0], v[1], v[2], v[3]); else B.white.idx.push(v[0], v[1], v[2]); };
      for (lane = 0; lane < nL[i] - 1; lane++) {
        const slant = lane === 0 && rl.kind === 'enter' ? -0.55 : 0;   // the entrances leave on the left
        poly([[0, -0.1], [0, 0.1], [3, 0.1 + slant], [3, -0.1 + slant]]);
        poly([[3, -0.5 + slant], [3, 0.5 + slant], [4.8, slant * 1.6]]);
      }
    }
  }
  for (let k = 1; k < 6; k++) {
    const has = i => Math.round(r.lanes[i]) > k, atSep = i => hasSep(i) && k === cs.fast[i];
    const solid = i => (r.solidLanes || []).some(q => q.k === k && r.s[i] >= q.s0 && r.s[i] < q.s1);
    const apart = i => (r.ownDashes || []).some(q => q.k === k && r.s[i] >= q.s0 && r.s[i] < q.s1);   // (short dashes: accelDashes)
    if (r.solidLanes) line(B.white, i => laneLine(i, k), false, i => !has(i) || !solid(i) || f.cut[i]);
    line(B.white, i => laneLine(i, k), true, i => !has(i) || solid(i) || apart(i) || f.cut[i] || zone(i) || inBox(i) || atSep(i) || laneLine(i, k) < dL[i] + 0.7 || laneLine(i, k) > dO[i] - 0.7);
    line(B.white, i => -laneLine(i, k), true, i => Math.round(r.lanesOpp[i]) <= k || zone(i) || !twoWay(i) || inBox(i) || atSep(i) || -laneLine(i, k) < dL[i] + 0.7);
  }
  // Switchable ramp markings: directional forward arrows & deceleration transverse stripes (台灣國道匝道標線)
  if (isSwitchRamp) {
    for (let i = i0; i < i1; i++) {
      if (skipSurf(i) || skipSurf(Math.min(r.n - 1, i + 2)) || (trimL && trimL[i]) || (trimR && trimR[i])) continue;
      const sv = r.s[i];
      if (sv > 20 && sv < r.length - 25 && sv % 64 < r.step) {
        const sA = Math.max(0, sv - 2.2), sB = Math.min(r.length, sv + 1.8), sTip = Math.min(r.length, sv + 3.8);
        roadQuad(B.white, r, sA, sB, -0.18, 0.18, 0.055, ox, oz);
        const fBase = r.frame(sB), fTip = r.frame(sTip);
        const p = (fr, u) => { const uc = r.clampU(fr.i, u); return [fr.x - fr.tz * uc - ox, fr.z + fr.tx * uc - oz]; };
        const [lx, lz] = p(fBase, -0.75), [rx, rz] = p(fBase, 0.75), [tx2, tz2] = p(fTip, 0);
        const va = B.white.vertex(lx, fBase.y + 0.055, lz, 0, 1, 0);
        const vb = B.white.vertex(rx, fBase.y + 0.055, rz, 0, 1, 0);
        const vc = B.white.vertex(tx2, fTip.y + 0.055, tz2, 0, 1, 0);
        B.white.idx.push(va, vb, vc);
      }
      // Deceleration transverse stripes (減速標線) near the lower half of an exit ramp
      if (r.y[0] > r.y[r.n - 1] + 2 && sv > r.length * 0.55 && sv < r.length * 0.85 && sv % 28 < r.step) {
        for (const ds of [0, 1.4, 2.8]) {
          if (sv + ds + 0.35 < r.length) roadQuad(B.white, r, sv + ds, sv + ds + 0.35, cs.ownA[i] + 0.25, cs.ownB[i] - 0.25, 0.055, ox, oz);
        }
      }
    }
  }
  if (cs.sep) {   // separator island: kerbed planted strip with edge lines, open across junctions
    const noSep = i => !hasSep(i) || f.box[i] || skipSurf(i);
    const sA = i => cs.ownA[i] + cs.fast[i] * cs.laneW[i], sB = i => sA(i) + cs.sep[i];
    for (const sg of [1, -1]) {
      const no = i => noSep(i) || (sg < 0 && !twoWay(i));
      const a = i => sg > 0 ? sA(i) + 0.15 : -sB(i) + 0.15, b = i => sg > 0 ? sB(i) - 0.15 : -sA(i) - 0.15;
      ribbon(B.island, r, i0, i1, a, b, 0.2, ox, oz, no);
      wall(B.curb, r, i0, i1, a, i => Y[i], i => Y[i] + 0.2, ox, oz, -1, no);
      wall(B.curb, r, i0, i1, b, i => Y[i], i => Y[i] + 0.2, ox, oz, 1, no);
      line(B.white, i => sg * (sA(i) - 0.1), false, i => !hasSep(i) || inBox(i) || (sg < 0 && !twoWay(i)));
      line(B.white, i => sg * (sB(i) + 0.1), false, i => !hasSep(i) || inBox(i) || (sg < 0 && !twoWay(i)));
      for (let i = i0; i < i1; i++) {
        if (no(i) || no(i + 1) || !inst.shrubs || r.s[i] % 9 >= r.step) continue;
        const [px, pz] = r.point(i, sg * (sA(i) + sB(i)) / 2);
        inst.shrubs.push([px - ox, Y[i] + 0.2, pz - oz, r.s[i] + sg, 0.7, 0.5, 0.7]);
      }
    }
  }
  line(B.white, i => Math.max(-cs.oppB[i] - 0.1, dL[i] + 0.35), false, i => !twoWay(i) || atBox(i) || (trimL && trimL[i]) || atAccel(i, -1));
  line(B.white, i => -cs.oppA[i] + 0.1, false, i => !twoWay(i) || !isFreeway(i) || (hasIsland(i) && innerBox(i, -1)));
  line(B.yellow, () => 0.12, false, i => !twoWay(i) || isFreeway(i) || inBox(i));
  line(B.yellow, () => -0.12, false, i => !twoWay(i) || isFreeway(i) || inBox(i));

  // planted median island (divided arterials): raised kerbed strip, open across junctions and bridge ramp mouths
  const cutAt = (i, k) => r.islandCut && f.rampBox[i] ? r.islandCut[k][i] : Infinity;   // beside a ramp (drive-network.js cutIsland)
  const closed = i => f.box[i] && !(f.rampBox[i] && r.islandCut && Math.min(cs.island[i] / 2, cutAt(i, 0)) + Math.min(cs.islandOpp[i] / 2, cutAt(i, 1)) > 3);
  const noIsland = i => !hasIsland(i) || closed(i) || (f.noIsland && f.noIsland[i]) || skipSurf(i) || !!(r.underRamp && r.underRamp[i]);
  if (cs.island) {
    // (where a one-way stretch begins the far kerb cuts the island: it starts at that kerb)
    const half = i => Math.min(cs.island[i] / 2, cutAt(i, 0)), halfOpp = i => Math.min(cs.islandOpp[i] / 2, cutAt(i, 1)), near = i => Math.max(-halfOpp(i), cs.left[i]);
    ribbon(B.island, r, i0, i1, near, half, 0.2, ox, oz, noIsland);
    wall(B.curb, r, i0, i1, half, i => Y[i], i => Y[i] + 0.2, ox, oz, 1, noIsland);
    wall(B.curb, r, i0, i1, near, i => Y[i], i => Y[i] + 0.2, ox, oz, -1, i => noIsland(i) || cs.left[i] > -halfOpp(i));
    for (let i = i0; i < i1; i++) {
      if (noIsland(i) || noIsland(i + 1)) continue;
      const mid = (near(i) + half(i)) / 2;
      if (inst.shrubs && r.s[i] % 7 < r.step) { const [px, pz] = r.point(i, mid); inst.shrubs.push([px - ox, Y[i] + 0.2, pz - oz, r.s[i], 0.8, 0.55, 0.8]); }
      if (inst.islandTrees && !r.underDeck[i] && !elevated(i) && r.s[i] % 21 < r.step) { const [px, pz] = r.point(i, mid); inst.islandTrees.push([px - ox, Y[i] + 0.2, pz - oz]); }
    }
  }
  // median barrier
  const noMedian = i => cs.median[i] < 0.5 || f.noMedian[i] || (noOpp && noOpp[i]) || skipSurf(i);
  wall(B.concrete, r, i0, i1, () => 0.3, i => Y[i], i => Y[i] + 0.85, ox, oz, 1, noMedian);
  wall(B.concrete, r, i0, i1, () => -0.3, i => Y[i], i => Y[i] + 0.85, ox, oz, -1, noMedian);
  ribbon(B.concrete, r, i0, i1, () => -0.3, () => 0.3, 0.85, ox, oz, noMedian);

  if (r.medianTop) {   // barrier against the other direction's carriageway (drive-network.js HOST_LANES)
    const M = r.medianTop, none = i => !M[i], a = i => dL[i], b = i => dL[i] + 0.6, bot = i => Y[i] - 0.4, top = i => Y[i] + M[i];
    wall(B.concrete, r, i0, i1, b, bot, top, ox, oz, 1, none);
    wall(B.concrete, r, i0, i1, a, bot, top, ox, oz, -1, none);
    ribbon(B.concrete, r, i0, i1, a, b, i => Y[i] + M[i], ox, oz, none);
  }

  // guardrails at grade, concrete parapets on viaducts & switchable ramps (with solid retaining wall to ground)
  const sides = [
    { u: i => dO[i] + 0.3, sgn: 1, off: i => f.noRailR[i] || (trimR && trimR[i]), on: opt.railR ?? true },
    { u: i => dL[i] - 0.3, sgn: -1, off: i => f.noRailL[i] || !!(r.medianTop && r.medianTop[i]) || (trimL && trimL[i]), on: opt.railL ?? true },
  ];
  for (const sd of sides) {
    if (!sd.on) continue;
    const noRail = i => cs.rail[i] < 0.5 || sd.off(i) || skipSurf(i);
    const metal = i => noRail(i) || elevated(i);
    wall(B.rail, r, i0, i1, sd.u, i => Y[i] + 0.45, i => Y[i] + 0.8, ox, oz, -sd.sgn, metal);
    wall(B.rail, r, i0, i1, sd.u, i => Y[i] + 0.45, i => Y[i] + 0.8, ox, oz, sd.sgn, metal);
    for (let i = i0; i < i1; i++) if (!metal(i)) {
      const [px, pz] = r.point(i, sd.u(i) + sd.sgn * 0.15);
      inst.posts.push([px - ox, Y[i], pz - oz, 0, 1, 0.8, 1]);
    }
    const para = i => !elevated(i) || sd.off(i) || skipSurf(i);
    const uIn = i => sd.u(i) - sd.sgn * 0.2, uOut = i => sd.u(i) + sd.sgn * 0.1;
    wall(B.concrete, r, i0, i1, uIn, i => Y[i], i => Y[i] + 0.95, ox, oz, -sd.sgn, para);
    ribbon(B.concrete, r, i0, i1, sd.sgn > 0 ? uIn : uOut, sd.sgn > 0 ? uOut : uIn, 0.95, ox, oz, para);
    // deck fascia (outer face): on switchable ramps with clr <= DECK + 0.6, extend solid retaining wall to ground
    const fasciaBot = i => isSwitchRamp && clr(i) <= DECK + 0.6 ? GY[i] - 0.5 : Math.max(GY[i] - 0.3, Y[i] - DECK);
    wall(B.deck, r, i0, i1, uOut, fasciaBot, i => Y[i] + 0.95, ox, oz, sd.sgn, i => clr(i) < (isSwitchRamp ? 0.1 : 0.25) || sd.off(i) || skipSurf(i));
  }
  // deck underside
  ribbon(B.deckUnder, r, i0, i1, i => dL[i] - 0.4, i => dO[i] + 0.4, -DECK, ox, oz, i => clr(i) < DECK + 0.4 || skipSurf(i), true, true);
  // ramp street lamps along the outer parapet (every 36 m)
  if (isSwitchRamp) {
    for (let i = i0; i < i1; i++) {
      if (skipSurf(i) || r.s[i] % 36 >= r.step) continue;
      const sg = !(f.noRailR[i] || (trimR && trimR[i])) ? 1 : !(f.noRailL[i] || (trimL && trimL[i])) ? -1 : 0;
      if (!sg) continue;
      const uPole = sg > 0 ? dO[i] + 0.25 : dL[i] - 0.25;
      const [px, pz] = r.point(i, uPole), [hx, hz] = r.point(i, uPole - sg * 1.8);
      inst.poles.push([px - ox, Y[i] + 0.6, pz - oz, 0, 1.3, 9.2, 1.3]);
      inst.heads.push([hx - ox, Y[i] + 9.7, hz - oz, Math.atan2(-r.tz[i], r.tx[i]), 1, 1, 1]);
    }
  }
  // piers
  for (let i = i0; i < i1; i++) {
    if (f.noPier[i] || skipSurf(i) || dO[i] - dL[i] < 4.5 || clr(i) < DECK + 1.2 || (r.s[i] % PIER_SPACING) >= (r.s[i + 1] - r.s[i])) continue;
    const yaw = Math.atan2(r.tx[i], r.tz[i]);
    const [cx, cz] = r.point(i, (dL[i] + dO[i]) / 2);
    const cols = pierColumns(r, i, dL[i], dO[i], twoWay(i), opt.avoidPier);
    if (!cols.length) continue;
    for (const u of cols) {
      const [px, pz] = r.point(i, u);
      inst.piers.push([px - ox, GY[i] - 0.4, pz - oz, yaw, 1.5, clr(i) - DECK + 0.4, 1.5]);
    }
    inst.piers.push([cx - ox, Y[i] - DECK - 0.8, cz - oz, yaw, (dO[i] - dL[i]) * 0.8, 0.8, 1.8]);
  }
}

// Lateral positions of the columns under a deck at sample i. A column that would stand on a road below
// moves sideways under the deck (user 2026-12-22: 國10下 — onto the planted island, never on a lane);
// where the deck's middle is above a road the cross-beam needs a column on both sides.
export function pierColumns(r, i, left, outer, twoWay, avoid = null) {
  const cs = r.cs, want = twoWay ? [(cs.ownA[i] + outer) / 2, -(cs.oppA[i] - left) / 2] : [(left + outer) / 2];
  if (!avoid) return want;
  const bad = u => { const [px, pz] = r.point(i, u); return avoid(px, pz, r.y[i]); };
  const midBad = bad((left + outer) / 2);
  const cols = [];
  for (const u of want) {
    for (let k = 0; k <= 12; k++) {      // 0, 1 m inward, 1 m outward, 2 m inward ... 6 m
      const c = u - Math.sign(u || 1) * (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (twoWay ? 1 : 0);
      if (c < left + 1.2 || c > outer - 1.2 || (twoWay && Math.abs(c) < 2) || bad(c)) continue;
      cols.push(c); break;
    }
  }
  return midBad && (cols.length < 2) ? [] : cols;
}

// 機車專用道 beside an urban overpass (route.json scooterPaths): its own strip at offset u(i),
// opening from our outer lane like a gore; on a deck (same level as the overpass) with parapets
// and piers, or on the ground beside the overpass.
function buildScooterPath(B, r, sp, c0, c1, ox, oz, inst) {
  const a = Math.max(c0, sp.i0), b = Math.min(c1, sp.i1);
  if (a >= b) return;
  const sg = Math.sign(sp.u[sp.u.length >> 1]) || 1, cs = r.cs, w = sp.width;
  const k = i => i - sp.i0, open = i => sp.open[k(i)];
  const edge = i => sg > 0 ? cs.outer[i] : -cs.left[i];
  const pu = i => Math.abs(sp.u[k(i)]);
  const inner = i => { const o = open(i); return (edge(i) - 0.1) + (pu(i) - w / 2 - (edge(i) - 0.1)) * o * o; };
  const outerU = i => pu(i) + w / 2;
  const Y = i => sp.deck ? r.y[i] : r.y[i] + (r.groundY[i] - r.y[i]) * open(i);
  const clr = i => Y(i) - r.groundY[i];
  const U = f => i => sg * f(i);
  const lo = i => sg > 0 ? inner(i) : -outerU(i), hi = i => sg > 0 ? outerU(i) : -inner(i);
  ribbon(B.road, r, a, b, lo, hi, i => Y(i) + 0.03, ox, oz);
  // edge lines (the inner one once the path has left the road)
  const lw = 0.15, line = (u, skip) => ribbon(B.white, r, a, b, i => u(i) - lw / 2, i => u(i) + lw / 2, i => Y(i) + 0.06, ox, oz, skip);
  line(i => sg * (outerU(i) - 0.25), null);
  line(i => sg * (pu(i) - w / 2 + 0.25), i => open(i) < 0.98);
  if (!sp.deck) return;
  const elevated = i => clr(i) > 0.8;
  for (const [uf, face] of [[i => outerU(i) + 0.1, 1], [i => pu(i) - w / 2 - 0.1, -1]]) {
    const off = i => !elevated(i) || (face < 0 && open(i) < 0.98);
    wall(B.concrete, r, a, b, U(uf), i => Y(i), i => Y(i) + 0.95, ox, oz, -face * sg, off);
    wall(B.concrete, r, a, b, U(uf), i => Y(i), i => Y(i) + 0.95, ox, oz, face * sg, off);
    ribbon(B.concrete, r, a, b, i => sg * uf(i) - 0.1, i => sg * uf(i) + 0.1, i => Y(i) + 0.95, ox, oz, off);
    wall(B.deck, r, a, b, U(uf), i => Math.max(r.groundY[i], Y(i) - DECK), i => Y(i), ox, oz, face * sg, i => clr(i) < 0.25 || (face < 0 && open(i) < 0.98));
  }
  ribbon(B.deckUnder, r, a, b, lo, hi, i => Y(i) - DECK, ox, oz, i => clr(i) < DECK + 0.4, true);
  for (let i = a; i < b; i++) {
    if (clr(i) < DECK + 1.2 || (r.s[i] % PIER_SPACING) >= (r.s[i + 1] - r.s[i])) continue;
    const [px, pz] = r.point(i, sg * pu(i));
    inst.piers.push([px - ox, r.groundY[i], pz - oz, Math.atan2(r.tx[i], r.tz[i]), 1.2, clr(i) - DECK, 1.2]);
  }
}

// Viaducts above the corridor (route.overhead): deck slab, fascias, parapets and piers for the
// points whose nearest route sample lies in [c0, c1). World-space quads (OSM line, model height).
const OV_DEPTH = 1.8, OV_PARAPET = 1.0;
function buildOverhead(B, r, o, c0, c1, ox, oz, inst) {
  const P = o.pts, { L, R, Yt, H } = o;
  // quad facing (nx, ny, nz): the vertex order is flipped when its winding faces the other way
  const quad = (Bq, a, b, c, d, nx, ny, nz) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    if ((uy * vz - uz * vy) * nx + (uz * vx - ux * vz) * ny + (ux * vy - uy * vx) * nz < 0) [b, d] = [d, b];
    const ia = Bq.vertex(a[0] - ox, a[1], a[2] - oz, nx, ny, nz, 0, 0), ib = Bq.vertex(b[0] - ox, b[1], b[2] - oz, nx, ny, nz, 1, 0);
    const ic = Bq.vertex(c[0] - ox, c[1], c[2] - oz, nx, ny, nz, 1, 1), id = Bq.vertex(d[0] - ox, d[1], d[2] - oz, nx, ny, nz, 0, 1);
    Bq.quad(ia, ib, ic, id);
  };
  const side = (Bq, e0, e1, yb0, yb1, yt0, yt1, nx, nz) => quad(Bq, [e0[0], yb0, e0[1]], [e1[0], yb1, e1[1]], [e1[0], yt1, e1[1]], [e0[0], yt0, e0[1]], nx, 0, nz);
  for (let k = 0; k < P.length - 1; k++) {
    const i = P[k][2], iNext = P[k + 1][2];
    if (i < c0 || i >= c1 || (o.hide && (o.hide[k] || o.hide[k + 1])) || (r.shadow && r.shadow[i])) continue;
    const y0 = Yt[k], y1 = Yt[k + 1];
    const gy0 = r.groundY[i], gy1 = r.groundY[iNext];
    const h0 = H ? H[k] : o.height, h1 = H ? H[k + 1] : o.height;
    const l0 = L[k], l1 = L[k + 1], r0 = R[k], r1 = R[k + 1];
    let dx = P[k + 1][0] - P[k][0], dz = P[k + 1][1] - P[k][1];
    const len = Math.hypot(dx, dz) || 1; dx /= len; dz /= len;
    const yb0 = h0 < OV_DEPTH + 0.5 ? gy0 - 0.1 : y0 - OV_DEPTH;
    const yb1 = h1 < OV_DEPTH + 0.5 ? gy1 - 0.1 : y1 - OV_DEPTH;
    quad(o.ramp ? B.road : B.deck, [l0[0], y0, l0[1]], [r0[0], y0, r0[1]], [r1[0], y1, r1[1]], [l1[0], y1, l1[1]], 0, 1, 0);
    if (o.ramp) {
      // Double yellow centreline + dashed lane lines on the bridge deck
      const rx = -dz, rz = dx;   // right unit vector
      for (const u of [-0.14, 0.14]) {
        const a0 = [P[k][0] + rx * (u - 0.06), y0 + 0.04, P[k][1] + rz * (u - 0.06)];
        const b0 = [P[k][0] + rx * (u + 0.06), y0 + 0.04, P[k][1] + rz * (u + 0.06)];
        const b1 = [P[k + 1][0] + rx * (u + 0.06), y1 + 0.04, P[k + 1][1] + rz * (u + 0.06)];
        const a1 = [P[k + 1][0] + rx * (u - 0.06), y1 + 0.04, P[k + 1][1] + rz * (u - 0.06)];
        quad(B.yellow, a0, b0, b1, a1, 0, 1, 0);
      }
      if (k % 2 === 0) {
        for (const u of [-3.4, 3.4]) {
          const a0 = [P[k][0] + rx * (u - 0.06), y0 + 0.04, P[k][1] + rz * (u - 0.06)];
          const b0 = [P[k][0] + rx * (u + 0.06), y0 + 0.04, P[k][1] + rz * (u + 0.06)];
          const b1 = [P[k + 1][0] + rx * (u + 0.06), y1 + 0.04, P[k + 1][1] + rz * (u + 0.06)];
          const a1 = [P[k + 1][0] + rx * (u - 0.06), y1 + 0.04, P[k + 1][1] + rz * (u - 0.06)];
          quad(B.white, a0, b0, b1, a1, 0, 1, 0);
        }
      }
    }
    if (Math.min(h0, h1) >= OV_DEPTH + 0.5) {
      quad(B.deckUnder, [l0[0], y0 - OV_DEPTH, l0[1]], [r0[0], y0 - OV_DEPTH, r0[1]], [r1[0], y1 - OV_DEPTH, r1[1]], [l1[0], y1 - OV_DEPTH, l1[1]], 0, -1, 0);
    }
    for (const [e0, e1, sg] of [[l0, l1, 1], [r0, r1, -1]]) {
      const nx = dz * sg, nz = -dx * sg;   // outward
      const i0 = [e0[0] - nx * 0.25, e0[1] - nz * 0.25], i1 = [e1[0] - nx * 0.25, e1[1] - nz * 0.25];
      side(B.deck, e0, e1, yb0, yb1, y0, y1, nx, nz);
      side(B.concrete, e0, e1, y0, y1, y0 + OV_PARAPET, y1 + OV_PARAPET, nx, nz);
      side(B.concrete, i0, i1, y0, y1, y0 + OV_PARAPET, y1 + OV_PARAPET, -nx, -nz);
      quad(B.concrete, [e0[0], y0 + OV_PARAPET, e0[1]], [e1[0], y1 + OV_PARAPET, e1[1]], [i1[0], y1 + OV_PARAPET, i1[1]], [i0[0], y0 + OV_PARAPET, i0[1]], 0, 1, 0);
    }
    if (P[k][3] && h0 >= OV_DEPTH + 0.8) inst.piers.push([P[k][0] - ox, gy0, P[k][1] - oz, Math.atan2(dx, dz), 2.0, y0 - OV_DEPTH - gy0, 2.0]);
  }
}

// ---------------------------------------------------------------------------------------------
// Chunk builder
// ---------------------------------------------------------------------------------------------
const FACADE_COLOURS = [
  [0.86, 0.83, 0.77], [0.78, 0.76, 0.72], [0.84, 0.78, 0.70], [0.74, 0.77, 0.76], [0.88, 0.86, 0.82],
  [0.70, 0.66, 0.62], [0.80, 0.73, 0.66], [0.68, 0.72, 0.70], [0.90, 0.88, 0.84], [0.62, 0.60, 0.58],
];

function textSign(THREE, lines, { bg = '#2f6b4f', fg = '#f4f1ea', width = 512, sub = null } = {}) {
  const h = sub ? 256 : 200;
  const tex = canvasTexture(THREE, width, h, (g, w, hh) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, hh);
    g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, hh - 16);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'bold 76px "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
    g.fillText(lines[0], w / 2, sub ? 70 : hh / 2 - (lines[1] ? 32 : 0));
    if (lines[1]) { g.font = '40px "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif'; g.fillText(lines[1], w / 2, sub ? 140 : hh / 2 + 52); }
    if (sub) { g.font = 'bold 52px sans-serif'; g.fillText(sub, w / 2, 205); }
  });
  const mat = new THREE.MeshBasicMaterial({ map: tex });
  mat.userData.ownMap = true;
  return mat;
}

// Taiwan freeway 5-petal plum-blossom route shield (國道梅花標誌).
function drawPlumShield(g, cx, cy, r, num) {
  g.save();
  g.fillStyle = '#f6f6f2';
  g.strokeStyle = '#185436';
  g.lineWidth = Math.max(2, r * 0.1);
  for (let k = 0; k < 5; k++) {
    const a = -Math.PI / 2 + (k * Math.PI * 2) / 5;
    g.beginPath();
    g.arc(cx + Math.cos(a) * r * 0.44, cy + Math.sin(a) * r * 0.44, r * 0.48, 0, Math.PI * 2);
    g.fill(); g.stroke();
  }
  g.beginPath(); g.arc(cx, cy, r * 0.62, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#141a16';
  g.font = `bold ${Math.round(r * 0.92)}px sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(num), cx, cy + r * 0.04);
  g.restore();
}

// Taiwan red-ring speed limit circle (速限標誌).
function drawSpeedCircle(g, cx, cy, r, num) {
  g.save();
  g.fillStyle = '#f8f8f5';
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#d12c2c';
  g.lineWidth = r * 0.22;
  g.beginPath(); g.arc(cx, cy, r * 0.84, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#141414';
  g.font = `bold ${Math.round(r * 0.95)}px sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(num), cx, cy + r * 0.05);
  g.restore();
}

// Realistic Taiwan overhead gantry sign boards (green freeway, blue arterial, dark LED CMS, ramp boards).
function makeOverheadPanelMat(THREE, kind, spec, part = 'main') {
  const FONT = '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
  const w = kind === 'cms' ? 768 : 512;
  const h = kind === 'cms' ? 192 : (kind === 'ramp-exit' || kind === 'ramp-enter') ? 224 : 288;
  const tex = canvasTexture(THREE, w, h, (g, W, H) => {
    g.textBaseline = 'middle';
    if (kind === 'cms') {
      // Taiwan Freeway Bureau LED Variable Message Sign (資訊可變標誌)
      g.fillStyle = '#191d21'; g.fillRect(0, 0, W, H);
      g.strokeStyle = '#5d656c'; g.lineWidth = 8; g.strokeRect(6, 6, W - 12, H - 12);
      g.fillStyle = '#0e1114'; g.fillRect(148, 22, W - 170, H - 44);
      g.strokeStyle = '#394046'; g.lineWidth = 3; g.strokeRect(148, 22, W - 170, H - 44);
      drawPlumShield(g, 76, H / 2, 48, spec.shield || '10');
      g.textAlign = 'center';
      g.fillStyle = '#ffc13b';
      g.font = `bold 44px ${FONT}`;
      g.fillText(spec.lines[0] || '', 148 + (W - 170) / 2, H * 0.36);
      g.fillStyle = '#53ea85';
      g.font = `bold 38px ${FONT}`;
      g.fillText(spec.lines[1] || '', 148 + (W - 170) / 2, H * 0.68);
      return;
    }
    const isBlue = (kind === 'sf-advance' || kind === 'sf-enter') && (part === 'surface' || spec.bothBlue);
    g.fillStyle = isBlue ? '#1c5689' : '#1b6641';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = '#f4f4ee'; g.lineWidth = 8; g.strokeRect(10, 10, W - 20, H - 20);
    g.fillStyle = '#f6f6f0';

    if ((kind === 'hw-advance' || kind === 'hw-exit') && part === 'main') {
      drawPlumShield(g, 72, 74, 42, spec.shield || '10');
      g.textAlign = 'center';
      g.font = `bold 60px ${FONT}`; g.fillText(spec.mainDest, W * 0.57, 74);
      g.font = `28px sans-serif`; g.fillStyle = '#dbe7df'; g.fillText(spec.mainEn || '', W * 0.57, 134);
      g.fillStyle = '#f6f6f0'; g.font = `bold 74px sans-serif`;
      g.fillText('↓     ↓', W / 2, 224);
    } else if ((kind === 'hw-advance' || kind === 'hw-exit') && part === 'exit') {
      // Yellow-accent EXIT tab at top-right (台灣國道出口編號牌)
      g.fillStyle = '#f2d34c'; g.fillRect(W - 174, 14, 160, 56);
      g.fillStyle = '#141816'; g.textAlign = 'center';
      g.font = `bold 32px ${FONT}`; g.fillText(`出口 ${spec.exitNo || '6'}`, W - 94, 43);
      g.fillStyle = '#f6f6f0'; g.textAlign = 'left';
      g.font = `bold 58px ${FONT}`; g.fillText(spec.exitTitle, 32, 82);
      g.font = `32px ${FONT}`; g.fillStyle = '#e0ebe4'; g.fillText(spec.exitSub || '', 32, 144);
      g.fillStyle = '#f6f6f0'; g.textAlign = 'center';
      if (kind === 'hw-exit') {
        g.font = `bold 64px ${FONT}`; g.fillText('出口  ↗', W / 2, 224);
      } else {
        g.font = `bold 56px sans-serif`; g.fillText(`${spec.dist}   ↘`, W / 2, 224);
      }
    } else if ((kind === 'sf-advance' || kind === 'sf-enter') && part === 'freeway') {
      if (spec.bothBlue) {
        g.textAlign = 'center';
        g.font = `bold 52px ${FONT}`; g.fillText(spec.fwTitle, W / 2, 74);
        g.font = `32px ${FONT}`; g.fillStyle = '#d7e6f5'; g.fillText(spec.fwSub, W / 2, 132);
        g.fillStyle = '#f6f6f0'; g.font = `bold 50px ${FONT}`;
        g.fillText(spec.fwNote || `↙ 左轉  ${spec.dist || ''}`, W / 2, 218);
      } else {
        drawPlumShield(g, 70, 74, 40, spec.shield || '10');
        g.textAlign = 'left';
        g.font = `bold 48px ${FONT}`; g.fillText(spec.fwTitle, 124, 68);
        g.font = `32px ${FONT}`; g.fillStyle = '#dce8e0'; g.fillText(spec.fwSub, 124, 122);
        g.fillStyle = '#f2d34c'; g.textAlign = 'center';
        g.font = `bold 44px ${FONT}`;
        g.fillText(kind === 'sf-enter' ? '↖ 靠左進入匝道（禁行機車）' : `↖ 靠左進入  ${spec.dist}`, W / 2, 218);
      }
    } else if ((kind === 'sf-advance' || kind === 'sf-enter') && part === 'surface') {
      g.textAlign = 'center';
      g.font = `bold 52px ${FONT}`; g.fillText(spec.sfTitle, W / 2, 76);
      g.font = `32px ${FONT}`; g.fillStyle = '#d7e6f5'; g.fillText(spec.sfSub, W / 2, 134);
      g.fillStyle = '#f6f6f0'; g.font = `bold 72px sans-serif`; g.fillText('↓   ↓', W / 2, 220);
    } else if (kind === 'ramp-exit' || kind === 'ramp-enter') {
      if (spec.speed) drawSpeedCircle(g, 78, 92, 46, spec.speed);
      else drawPlumShield(g, 78, 92, 44, spec.shield || '10');
      g.textAlign = 'left';
      g.font = `bold 48px ${FONT}`; g.fillText(spec.title, 142, 68);
      g.font = `30px ${FONT}`; g.fillStyle = '#dce8e0'; g.fillText(spec.sub, 142, 118);
      g.fillStyle = '#f2d34c'; g.fillRect(14, H - 64, W - 28, 48);
      g.fillStyle = '#141816'; g.textAlign = 'center';
      g.font = `bold 34px ${FONT}`; g.fillText(spec.note, W / 2, H - 40);
    }
  });
  const mat = new THREE.MeshBasicMaterial({ map: tex });
  mat.userData.ownMap = true;
  return mat;
}

export function createChunkBuilder(THREE, route, mats, { roadOnly = false, network = null } = {}) {
  const signs = route.data.signs;
  const addLandmarks = createLandmarkBuilder(THREE, route, mats);
  const cylinder = new THREE.CylinderGeometry(0.09, 0.12, 1, 6); cylinder.translate(0, 0.5, 0);
  const crown = new THREE.IcosahedronGeometry(1, 0);
  const trunkGeo = new THREE.CylinderGeometry(0.14, 0.2, 1, 5); trunkGeo.translate(0, 0.5, 0);
  const lampHeadGeo = new THREE.BoxGeometry(0.9, 0.18, 0.35);
  const unitBox = new THREE.BoxGeometry(1, 1, 1); unitBox.translate(0, 0.5, 0);
  const lensGeo = new THREE.CircleGeometry(0.15, 12);
  const noScooterGeo = new THREE.PlaneGeometry(1.75, 4.4); noScooterGeo.rotateX(-Math.PI / 2);
  for (const g of [cylinder, crown, trunkGeo, lampHeadGeo, unitBox, lensGeo, noScooterGeo]) g.userData.shared = true;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v3 = new THREE.Vector3(), sc = new THREE.Vector3();

  function trs([x, y, z, yaw, sx, sy, sz]) {
    q.setFromAxisAngle(v3.set(0, 1, 0), yaw);
    return m4.compose(new THREE.Vector3(x, y, z), q, sc.set(sx, sy, sz)).clone();
  }
  function instanced(geo, mat, list) {
    if (!list.length) return null;
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((m, k) => mesh.setMatrixAt(k, trs(m)));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    return mesh;
  }

  // Traffic-signal pole with a mast arm over the lanes of one direction.
  function signalAssembly(group, r, sAt, uPole, uArm, facingYaw, lamps, ox, oz) {
    const f = r.frame(sAt);
    const pPole = r.point(f.i, uPole), pArm = r.point(f.i, uArm);
    const pole = new THREE.Mesh(cylinder, mats.post); pole.scale.set(1.6, 6.4, 1.6); pole.position.set(pPole[0] - ox, f.y, pPole[1] - oz); group.add(pole);
    const len = Math.hypot(pArm[0] - pPole[0], pArm[1] - pPole[1]);
    const arm = new THREE.Mesh(unitBox, mats.post); arm.scale.set(0.16, 0.16, len);
    arm.position.set((pPole[0] + pArm[0]) / 2 - ox, f.y + 6.0, (pPole[1] + pArm[1]) / 2 - oz);
    arm.rotation.y = Math.atan2(pArm[0] - pPole[0], pArm[1] - pPole[1]);
    arm.geometry = unitBox; arm.position.y -= 0.08; group.add(arm);
    for (const [hx, hz] of [pArm, r.point(f.i, uPole + (uArm - uPole) * 0.55)]) {
      const head = new THREE.Group();
      head.position.set(hx - ox, f.y + 5.45, hz - oz); head.rotation.y = facingYaw;
      const body = new THREE.Mesh(unitBox, mats.signalBody); body.scale.set(1.15, 0.42, 0.32); head.add(body);
      ['r', 'y', 'g'].forEach((k, n) => {
        const lens = new THREE.Mesh(lensGeo, lamps[k]); lens.position.set(-0.36 + n * 0.36, 0.21, 0.17); head.add(lens);
      });
      group.add(head);
    }
  }

  const sh = route.shadow;
  // scenery belongs to the nearest route of the network (drawn once where routes run close)
  const own = (px, pz) => !network || network.owns(route, px, pz);
  const clear = (px, pz) => own(px, pz) && !gateCovers(route.data.yanchaoGate, px, pz) ? route.clearance(px, pz) : -99;
  // Hide a ghost mainline / ramp stub wherever it runs on our own road at the same level; none of
  // its piers stands on our carriageway (single-route mode, without the network).
  function maskStripAgainstRoute(strip) {
    for (let i = 0; i < strip.n; i++) {
      const [cx, cz] = strip.point(i, 0);
      const p = route.project(cx, cz, null);
      const f = route.frame(Math.max(0, Math.min(route.length, p.s)));
      const sy = strip.y[i], dy = Math.abs(sy - f.y);
      const stripHalf = Math.max(Math.abs(strip.cs.left[i]), strip.cs.outer[i]);
      if (sy >= f.y - 1.0 && p.u >= f.left - stripHalf - 2.5 && p.u <= f.outer + stripHalf + 2.5) strip.flags.noPier[i] = 1;
      if (dy < 3.0 && Math.abs(p.u) < stripHalf + Math.max(Math.abs(f.left), f.outer) + 4) {
        if (p.u >= f.left - stripHalf * 0.5 && p.u <= f.outer + stripHalf * 0.5) strip.flags.noMedian[i] = 1;
        if (p.u >= f.left - 1.8 && p.u <= f.outer + 1.8) strip.flags.skipSurface[i] = 1;
        const [lx, lz] = strip.point(i, strip.cs.left[i]), pl = route.project(lx, lz, p.s);
        if (pl.u >= f.left - 1.2 && pl.u <= f.outer + 1.2) strip.flags.noRailL[i] = 1;
        const [rx, rz] = strip.point(i, strip.cs.outer[i]), pr = route.project(rx, rz, p.s);
        if (pr.u >= f.left - 1.2 && pr.u <= f.outer + 1.2) strip.flags.noRailR[i] = 1;
      }
    }
  }

  // A chunk is built in steps, so the page can spread one over several frames (user 2026-12-25: 國道行駛中
  // 的頓挫); called as a function it is built at once.
  function* buildSteps(c) {
    const i0 = c * CHUNK_SAMPLES, i1 = Math.min(route.n - 1, i0 + CHUNK_SAMPLES);
    if (i0 >= route.n - 1) return null;
    const ox = route.x[i0], oz = route.z[i0];
    const trunksIsland = [], crownsIsland = [], crownsIslandDark = [];
    const cs = route.cs, rand = rng(1000 + c * 7919);
    const group = new THREE.Group();
    group.userData = { chunk: c, ox, oz, signals: [] };
    const add = (geo, mat, name) => { if (!geo) return; const m = new THREE.Mesh(geo, mat); m.name = name; m.matrixAutoUpdate = false; group.add(m); return m; };
    const B = { terrain: new Builder(), road: new Builder(), roadFreeway: new Builder(), under: new Builder(), walk: new Builder(), curb: new Builder(), white: new Builder(), yellow: new Builder(), concrete: new Builder(), rail: new Builder(), deck: new Builder(), deckUnder: new Builder(), island: new Builder() };
    const inst = { posts: [], piers: [], poles: [], heads: [], shrubs: [], islandTrees: [] };
    const noise = new Builder(), noiseTop = new Builder();
    const bld = new Builder(), fac = new Builder(), roofs = new Builder(), arcade = new Builder(), fieldB = new Builder();
    const trunks = [], crowns = [], crownsDark = [];

    // --- sloping terrain ribbon following route.groundY (prevents flat ground plane slicing hillsides)
    const ENV_TERRAIN = [[0.27, 0.33, 0.18], [0.30, 0.32, 0.22], [0.33, 0.32, 0.28]];
    // (closer rows beside the stream valley at the Yanchao gate; the row shared with a plain chunk lies on that chunk's lines)
    const nearValley = i => !!route.data.yanchaoGate?.stream && Math.hypot(route.x[i], route.z[i]) < 900;
    const wide = [8, 18, 35, 65, 110, 180, 280];
    const valley = nearValley(i0) && nearValley(i1), tOut = valley ? [8, 13, 18, 24, 30, 35, 42, 50, 57, 65, 75, 86, 98, 110, 126, 143, 160, 180, 280] : wide;
    const joinsPlain = i => valley && ((i === i0 && i0 > 0 && !nearValley(i0 - CHUNK_SAMPLES)) || (i === i1 && i1 < route.n - 1 && !nearValley(Math.min(route.n - 1, i1 + CHUNK_SAMPLES))));
    let prevRow = null;
    for (let i = i0; i <= i1 && !roadOnly; i = i < i1 ? Math.min(i1, i + 2) : i1 + 1) {
      if (sh[i]) { prevRow = null; continue; }
      const col = ENV_TERRAIN[route.env[i]] || ENV_TERRAIN[0];
      const a = cs.left[i] - cs.sidewalk[i] - 3, b = cs.outer[i] + cs.sidewalk[i] + 3;
      const us = [...tOut.map(d => Math.min(-d, a - d)).reverse(), a, b, ...tOut.map(d => Math.max(d, b + d))];
      const flat = joinsPlain(i) && wide.map(d => [Math.min(-d, a - d), Math.max(d, b + d)]);
      const row = us.map((u, k) => {
        let [px, pz] = route.point(i, u), h = route.groundAtU(i, u);
        const d = flat && (k < tOut.length ? tOut[tOut.length - 1 - k] : k > tOut.length + 1 ? tOut[k - tOut.length - 2] : 0);
        if (d && !wide.includes(d)) {     // between two points of the plain chunk's row
          const j = wide.findIndex(w => w > d), sd = k < tOut.length ? 0 : 1, uA = j ? flat[j - 1][sd] : (sd ? b : a), uB = flat[j][sd], f = (u - uA) / (uB - uA || 1);
          h = route.groundAtU(i, uA) + (route.groundAtU(i, uB) - route.groundAtU(i, uA)) * f;
        }
        return B.terrain.vertex(px - ox, h - 0.16, pz - oz, 0, 1, 0, 0, 0, col);
      });
      if (prevRow) {
        for (let k = 0; k < row.length - 1; k++) {
          if (network && !network.singleRoute) {   // where routes run close, each draws the ground nearer to it (no gaps: any corner)
            const P = B.terrain.pos, at = v => [P[v * 3] + ox, P[v * 3 + 2] + oz];
            const q = [prevRow[k], prevRow[k + 1], row[k + 1], row[k]].map(at);
            if (!q.some(([px, pz]) => own(px, pz)) && !own((q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2)) continue;
          }
          B.terrain.quad(prevRow[k], prevRow[k + 1], row[k + 1], row[k]);
        }
      }
      prevRow = row;
    }

    // --- pier avoidance against lower ghost mainlines (e.g. Dingjin flyover over 國1/國10)
    const avoidMainPier = (px, pz, py) => {
      if (network && network.onLowerRoad(px, pz, py)) return true;
      for (const g of route.ghosts) {
        if (py <= g.y + 1.5) continue;
        const sgn = g.mode === 'continue' ? 1 : -1;
        const dx = px - g.x, dz = pz - g.z;
        const along = (dx * g.tx + dz * g.tz) * sgn;
        if (along < -10 || along > g.length + 10) continue;
        const lat = Math.abs(dx * -g.tz + dz * g.tx);
        if (lat <= crossSection('freeway', g.lanes).outer + 3.0) return true;
      }
      return false;
    };

    yield;
    // --- our road --------------------------------------------------------------------------
    buildRoadBody(B, route, i0, i1, ox, oz, inst, { avoidPier: avoidMainPier });

    yield;
    // --- interchange gore markings (台灣高速公路出入口白色楔形槽化線＋穿越虛線＋鼻端防撞桶)
    for (const g of route.gores || []) {
      const iNose = route.indexAt(g.sNose);
      if (route.cw && route.cw[iNose]) continue;   // 仁武: the ramp has its own lane, marked in buildRoadBody
      if (g.sNose < route.s[i0] || g.sNose >= route.s[i1] || sh[iNose] || route.flags.skipSurface[iNose]) continue;
      const fN = route.frame(Math.max(0, Math.min(route.length, g.sNose)));
      const oneWay = fN.opp < 0.5;
      const innerSide = !oneWay && fN.island > 0.6 && g.side < 0;
      const uBase = oneWay ? (g.side > 0 ? fN.ownB : fN.ownA) : (innerSide ? (g.dir > 0 ? fN.ownA : -fN.oppA) : (g.dir > 0 ? fN.ownB : -fN.oppB));
      const uSign = oneWay ? g.side : (innerSide ? -g.dir : g.dir * g.side);
      const sDir = (g.isExit ? 1 : -1) * (oneWay ? 1 : g.dir);
      const L = g.len || 28, W = g.width || (innerSide ? 2.8 : 2.5), sTip = Math.max(0, Math.min(route.length, g.sNose - sDir * L));
      const pAt = (sv, u) => {
        const fr = route.frame(Math.max(0, Math.min(route.length, sv)));
        const uc = innerSide ? route.clampU(fr.i, u) : u;
        return [fr.x - fr.tz * uc - ox, fr.y + 0.055, fr.z + fr.tx * uc - oz];
      };
      const quadW = (a, b, c, d) => {
        const va = B.white.vertex(a[0], a[1], a[2], 0, 1, 0), vb = B.white.vertex(b[0], b[1], b[2], 0, 1, 0);
        const vc = B.white.vertex(c[0], c[1], c[2], 0, 1, 0), vd = B.white.vertex(d[0], d[1], d[2], 0, 1, 0);
        B.white.quad(va, vb, vc, vd);
      };
      for (let t = 0; t < L; t += 4) {
        const t1 = Math.min(L, t + 4), s0 = sTip + sDir * t, s1 = sTip + sDir * t1;
        const w0 = (t / L) * W, w1 = (t1 / L) * W;
        quadW(pAt(s0, uBase - 0.08), pAt(s0, uBase + 0.08), pAt(s1, uBase + 0.08), pAt(s1, uBase - 0.08));
        quadW(pAt(s0, uBase + uSign * (w0 - 0.08)), pAt(s0, uBase + uSign * (w0 + 0.08)), pAt(s1, uBase + uSign * (w1 + 0.08)), pAt(s1, uBase + uSign * (w1 - 0.08)));
      }
      for (let t = 3; t <= L - 1.5; t += 2.0) {
        const w = (t / L) * W;
        if (w < 0.35) continue;
        const sIn = sTip + sDir * t, sOut = sTip + sDir * Math.max(0, t - w * 0.75);
        const ds = sDir * 0.45;
        quadW(pAt(sIn, uBase + uSign * 0.12), pAt(sOut, uBase + uSign * (w - 0.12)), pAt(sOut + ds, uBase + uSign * (w - 0.12)), pAt(sIn + ds, uBase + uSign * 0.12));
      }
      for (let d = 2; d < 46 && !g.noDashes; d += 4) {
        const sA = Math.max(0, Math.min(route.length, sTip - sDir * (d + 2)));
        const sB = Math.max(0, Math.min(route.length, sTip - sDir * d));
        if (Math.abs(sB - sA) > 0.5) roadQuad(B.white, route, Math.min(sA, sB), Math.max(sA, sB), uBase - 0.12, uBase + 0.12, 0.055, ox, oz);
      }
      if (g.isExit) for (let k = 0; k < 3; k++) {
        const [bx, by, bz] = pAt(g.sNose + sDir * (k * 1.1), uBase + uSign * (W * 0.52 + k * 0.18));
        const drum = new THREE.Mesh(cylinder, mats.yellow);
        drum.scale.set(2.8, 0.92, 2.8); drum.position.set(bx, by - 0.05, bz); group.add(drum);
        const cap = new THREE.Mesh(cylinder, mats.signalBody);
        cap.scale.set(2.9, 0.18, 2.9); cap.position.set(bx, by + 0.82, bz); group.add(cap);
      }
    }

    if (roadOnly) { addOverheadGantries(); return yield* assemble(); }   // interchange ramps: road + gores + overhead ramp gantry
    for (const sp of route.scooterPaths) buildScooterPath(B, route, sp, i0, i1, ox, oz, inst);
    for (const o of route.overhead) buildOverhead(B, route, o, i0, i1, ox, oz, inst);

    yield;
    // --- ghost mainlines anchored in this chunk -------------------------------------------
    for (const g of route.ghosts) {
      if (g.s < route.s[i0] || g.s >= route.s[i1]) continue;
      const sign = g.mode === 'continue' ? 1 : -1;
      const start = sign > 0 ? [g.x, g.z] : [g.x - g.tx * g.length, g.z - g.tz * g.length];
      const gGround = g.groundY ?? 0;
      const strip = makeStraight({ x0: start[0], z0: start[1], dx: g.tx, dz: g.tz, length: g.length, kindName: 'freeway', lanes: g.lanes, height: () => g.y, groundHeight: () => gGround, roadOffset: -0.004 });
      // its outer guardrail would cross our ramp in the gore
      for (let i = 0; i < strip.n; i++) if (sign > 0 ? strip.s[i] < 260 : strip.s[i] > g.length - 260) strip.flags.noRailR[i] = 1;
      maskStripAgainstRoute(strip);
      buildRoadBody(B, strip, 0, strip.n - 1, ox, oz, inst, { under: true });
      for (let i = 0; i < strip.n; i += 15) {
        if (strip.flags.noMedian[i] || strip.flags.skipSurface[i]) continue;
        const [px, pz] = strip.point(i, 0);
        inst.poles.push([px - ox, g.y, pz - oz, 0, 1.6, 11, 1.6]);
      }
    }

    yield;
    // --- junctions ---------------------------------------------------------------------------
    for (const j of route.junctions) {
      if (j.s < route.s[i0] || j.s >= route.s[i1] || sh[j.i]) continue;   // shadowed: the other road draws it
      const jy = route.y[j.i], jgy = route.groundY[j.i];
      if (j.kind === 'interchange') {
        if ((network && !network.singleRoute) || j.skipStub) continue;   // drawn from OSM as switchable ramp(s)
        for (const leg of j.legsGeo) {
          const base = route.frame(j.s);
          const leftSide = leg.rel < 0;
          const [sx, sz] = route.point(j.i, leftSide ? base.left + 2.2 : base.outer - 2.2);
          const L = 320;
          const height = leg.exit ? t => Math.max(jgy, jy - 0.045 * Math.max(0, t - 60)) : t => Math.max(jgy, jy - 0.045 * Math.max(0, L - t - 60));
          const x0 = leg.exit ? sx : sx + leg.dx * L, z0 = leg.exit ? sz : sz + leg.dz * L;
          const strip = makeStraight({ x0, z0, dx: leg.exit ? leg.dx : -leg.dx, dz: leg.exit ? leg.dz : -leg.dz, length: L, kindName: 'ramp', lanes: 1, height, groundHeight: () => jgy, roadOffset: -0.004 });
          for (let i = 0; i < strip.n; i++) if (leg.exit ? strip.s[i] < 150 : strip.s[i] > L - 150) (leftSide ? strip.flags.noRailR : strip.flags.noRailL)[i] = 1;
          maskStripAgainstRoute(strip);
          buildRoadBody(B, strip, 0, strip.n - 1, ox, oz, inst, { under: true });
        }
        continue;
      }
      // urban cross streets (in the network, not where another route or OSM strip draws that street
      // itself: user 2026-12-13 / 2026-12-20, doubled pavement and phantom stubs at 燕巢交流道)
      const onOther = (px, pz, py) => !!network && !network.singleRoute && network.roadsAt(px, pz, py, { margin: 0.5, exclude: route, dy: 1.2 })
        .some(c => !c.road.shadow[c.f.i]);
      if (!j.skipStub) for (const leg of j.legsGeo) {
        if (leg.skip) continue;
        const ch = leg.crossHalf || CROSS_HALF, len = leg.len || 64;
        const spec = leg.x0 !== undefined, bx = spec ? leg.x0 : route.x[j.i], bz = spec ? leg.z0 : route.z[j.i];
        const t0 = Math.max(0, leg.t0 - ch * Math.abs(leg.cn / leg.sn) - 1.5);
        const strip = makeStraight({ x0: bx + leg.dx * t0, z0: bz + leg.dz * t0, dx: leg.dx, dz: leg.dz, length: len, kindName: 'urban', lanes: spec ? Math.max(1, Math.floor((ch - 0.6) / (leg.oneway || ch < 5 ? 1.65 : 3.3) / (leg.oneway ? 1 : ch < 5 ? 2 : 1))) : 2, height: spec ? t => route.legHeight(j, leg, t0 + t) : () => jy, groundHeight: spec ? t => route.legHeight(j, leg, t0 + t) : () => jgy, roadOffset: -0.004, oneway: !!j.oneway || !!leg.oneway });
        const markFrom = leg.t0 - t0 + (spec && !j.signal ? 0 : 1.5) + (leg.mouth || 0), walkFrom = spec ? 0 : markFrom + CROSS_WALK / leg.sn;
        if (spec) {   // own width; its sidewalks stop at our road, at the other streets here and at other routes
          strip.cs.outer.fill(ch); strip.cs.left.fill(-ch);
          if (j.divided && !leg.plain) {   // planted median, lanes shared out between it and the kerb
            const w = (ch - 1.85) / strip.lanes[0];
            strip.cs.island.fill(2); strip.cs.ownA.fill(1.35); strip.cs.ownB.fill(ch - 0.5); strip.cs.laneW.fill(w);
            strip.underDeck = new Uint8Array(strip.n);
            for (let i = 0; i < strip.n; i++) if (strip.s[i] < markFrom + 5) strip.flags.box[i] = 1;
          }
          for (let i = 0; i < strip.n; i++) for (const sd of [1, -1]) {
            const hit = [0.3, CROSS_WALK / 2, CROSS_WALK - 0.2].some(w => {
              const [px, pz] = strip.point(i, sd * (ch + w)), p = route.project(px, pz, j.s), f = route.frame(p.s);
              if (p.u > f.left - 0.2 && p.u < f.outer + 0.2) return true;
              if ((j.slipsGeo || []).some(q => q.near(px, pz) < q.half + 0.3)) return true;
              if (j.legsGeo.some(o => o !== leg && (px - o.x0) * o.dx + (pz - o.z0) * o.dz > 0 && Math.abs((px - o.x0) * -o.dz + (pz - o.z0) * o.dx) < o.crossHalf + 0.2)) return true;
              return onOther(px, pz, jy);
            });
            if (hit) (sd > 0 ? strip.flags.noWalkR : strip.flags.noWalkL)[i] = 1;
          }
        }
        for (let i = 0; i < strip.n; i++) if (!spec && strip.s[i] < walkFrom) { strip.flags.noWalkL[i] = 1; strip.flags.noWalkR[i] = 1; }
        for (let i = 0; i < strip.n; i++) {
          const [px, pz] = strip.point(i, 0);
          if (strip.s[i] > markFrom && onOther(px, pz, jy)) { strip.flags.skipSurface[i] = 1; strip.flags.noWalkL[i] = 1; strip.flags.noWalkR[i] = 1; }
        }
        buildRoadBody(B, strip, 0, strip.n - 1, ox, oz, inst, { under: true, markFrom: markFrom + 4 });
        if (spec && leg.corner !== undefined) for (const sd of [1, -1]) {   // join its sidewalk to ours at the corner
          const cut = sd > 0 ? strip.flags.noWalkR : strip.flags.noWalkL;
          let a = 0; while (a < strip.n && cut[a]) a++;
          if (a >= strip.n) continue;
          const [ax, az] = strip.point(a, sd * ch), [bx2, bz2] = strip.point(a, sd * (ch + route.cs.sidewalk[j.i]));
          let best = null;
          for (let k = Math.max(0, j.i - 12); k <= Math.min(route.n - 1, j.i + 12); k++) {
            const side = leg.side, off = side > 0 ? route.flags.noWalkR : route.flags.noWalkL;
            if (off[k] || (k > 0 && off[k - 1] && k < j.i)) continue;
            const e = side > 0 ? route.cs.outer[k] : route.cs.left[k], [px, pz] = route.point(k, e), [qx, qz] = route.point(k, e + side * route.cs.sidewalk[k]);
            const d = Math.hypot(px - ax, pz - az);
            if (!best || d < best.d) best = { d, px, pz, qx, qz, y: route.y[k] };
          }
          if (!best || best.d > 9) continue;
          const ya = strip.y[a], up = (M, pts) => {
            const v = pts.map(([x, y, z]) => M.vertex(x - ox, y, z - oz, 0, 1, 0));
            M.quad(v[0], v[1], v[2], v[3]); M.quad(v[3], v[2], v[1], v[0]);
          };
          const h = 0.16;
          up(B.walk, [[ax, ya + h, az], [bx2, ya + h, bz2], [best.qx, best.y + h, best.qz], [best.px, best.y + h, best.pz]]);
          const cx = route.x[j.i], cz = route.z[j.i], low = 0.008;   // pavement up to the new kerb, just below ours
          up(B.under, [[ax, ya + low, az], [best.px, best.y + low, best.pz], [cx, jy + low, cz], [cx, jy + low, cz]]);
          up(B.curb, [[ax, ya, az], [ax, ya + h, az], [best.px, best.y + h, best.pz], [best.px, best.y, best.pz]]);
        }
        // One-way street directional arrows (e.g. 河北一路 westbound 315 deg, 河南路 eastbound 135 deg)
        if (j.oneway && j.onewayDir != null) {
          const rad = j.onewayDir * Math.PI / 180;
          const adx = Math.sin(rad), adz = -Math.cos(rad);
          const sign = (adx * leg.dx + adz * leg.dz) >= 0 ? 1 : -1;
          const fx = leg.dx * sign, fz = leg.dz * sign, rx = -fz, rz = fx;
          for (let ts = markFrom + 12; ts < len - 8; ts += 22) {
            for (const u of [-1.65, 1.65]) {
              const cx = strip.x[0] + leg.dx * ts - leg.dz * u, cz = strip.z[0] + leg.dz * ts + leg.dx * u;
              if (onOther(cx, cz, jy)) continue;
              const pt = (along, side) => B.white.vertex(cx + fx * along + rx * side - ox, jy + 0.055, cz + fz * along + rz * side - oz, 0, 1, 0);
              // arrow shaft + triangular head pointing along (fx, fz)
              B.white.quad(pt(-2.2, -0.18), pt(-2.2, 0.18), pt(0.8, 0.18), pt(0.8, -0.18));
              B.white.quad(pt(0.6, -0.65), pt(0.6, 0.65), pt(2.4, 0.0), pt(2.4, 0.0));
            }
          }
        }
        if (spec && !j.signal) continue;   // side streets without a signal have no zebra
        // crosswalk across the side street at its mouth
        const zs = markFrom + 1.2;
        for (let u = -ch + 0.6; u < ch - 0.4; u += 1.0) {
          const a = strip.point(0, u), b = strip.point(0, u + 0.5);
          if (onOther((a[0] + b[0]) / 2 + leg.dx * (zs + 1.5), (a[1] + b[1]) / 2 + leg.dz * (zs + 1.5), jy)) continue;
          const v = [[a, zs], [b, zs], [b, zs + 3], [a, zs + 3]].map(([[px, pz], t]) => B.white.vertex(px + leg.dx * t - ox, jy + 0.05, pz + leg.dz * t - oz, 0, 1, 0));
          B.white.quad(v[0], v[1], v[2], v[3]);
        }
      }
      for (const q of j.slipsGeo || []) buildSlip(B, route, j, q, ox, oz);
      if (!j.signal) continue;
      // zebra crossings across our road on both sides, stop lines, signal masts
      const f = route.frame(j.s);
      // (an approach another route draws has that route's zebra, stop line and waiting box)
      const drawn = sv => !sh[route.indexAt(Math.max(0, Math.min(route.length, sv)))];
      for (const sz of [j.s - j.boxHalf - 1.8, j.s + j.boxHalf + 1.8]) {
        const fz = route.frame(Math.max(0, Math.min(route.length, sz)));
        for (let u = f.left + 0.6; u < f.outer - 0.5; u += 1.0) {
          const uc = u + 0.25;
          if (!drawn(sz) || onOther(fz.x - fz.tz * uc, fz.z + fz.tx * uc, jy)) continue;
          roadQuad(B.white, route, sz - 1.5, sz + 1.5, u, u + 0.5, 0.05, ox, oz);
        }
      }
      const fs = route.frame(Math.max(0, j.stopS)), fo = route.frame(Math.min(route.length, j.oppStopS));
      if (drawn(j.stopS)) roadQuad(B.white, route, j.stopS, j.stopS + 0.4, fs.ownA, fs.ownB, 0.05, ox, oz);
      if (drawn(j.oppStopS)) roadQuad(B.white, route, j.oppStopS - 0.4, j.oppStopS, -fo.oppB, -fo.oppA, 0.05, ox, oz);
      // Scooter waiting box (機車停等區) ahead of the stop line on urban signalized junctions
      const boxLen = 3.2;
      for (const [sA, sB, u0, u1] of [[j.stopS - boxLen, j.stopS, fs.ownB - fs.laneW, fs.ownB], [j.oppStopS, j.oppStopS + boxLen, -fo.oppB, -fo.oppB + fo.laneW]]) {
        if (!drawn(sA)) continue;
        roadQuad(B.white, route, sA, sA + 0.2, u0, u1, 0.05, ox, oz);
        roadQuad(B.white, route, sA, sB, u0, u0 + 0.2, 0.05, ox, oz);
        roadQuad(B.white, route, sA, sB, u1 - 0.2, u1, 0.05, ox, oz);
      }
      // Two-stage scooter left-turn waiting box (機慢車兩段式左轉待轉區) at 4-way divided arterials
      if (j.size >= 4 && cs.island[j.i] > 0.6) {
        for (const [sA, sB, u0, u1] of [
          [j.s + j.boxHalf - 3.6, j.s + j.boxHalf - 0.6, f.outer - 2.6, f.outer - 0.3],
          [j.s - j.boxHalf + 0.6, j.s - j.boxHalf + 3.6, f.left + 0.3, f.left + 2.6],
        ]) {
          roadQuad(B.white, route, sA, sA + 0.22, u0, u1, 0.055, ox, oz);
          roadQuad(B.white, route, sB - 0.22, sB, u0, u1, 0.055, ox, oz);
          roadQuad(B.white, route, sA, sB, u0, u0 + 0.22, 0.055, ox, oz);
          roadQuad(B.white, route, sA, sB, u1 - 0.22, u1, 0.055, ox, oz);
        }
      }
      const lamps = { r: new THREE.MeshBasicMaterial({ color: 0x4a2020 }), y: new THREE.MeshBasicMaterial({ color: 0x4a4020 }), g: new THREE.MeshBasicMaterial({ color: 0x1f3a2a }) };
      const yawOurs = Math.atan2(-f.tx, -f.tz); // lenses (local +z) face the drivers approaching the stop line
      signalAssembly(group, route, j.stopS - 1, fs.outer + 0.8, (fs.ownA + fs.ownB) / 2 - 0.5, yawOurs, lamps, ox, oz);
      signalAssembly(group, route, j.oppStopS + 1, fo.left - 0.8, -(fo.oppA + fo.oppB) / 2 + 0.5, yawOurs + Math.PI, lamps, ox, oz);
      group.userData.signals.push({ junction: j, lamps });
    }

    // --- median-island trees (seeded, same each time the chunk is rebuilt) ---------------------
    for (const [px, py, pz] of inst.islandTrees) {
      const sc = 0.75 + rand() * 0.3;
      trunksIsland.push([px, py, pz, 0, sc, 2.4 * sc, sc]);
      (rand() < 0.5 ? crownsIsland : crownsIslandDark).push([px, py + 2.4 * sc + 1.4 * sc, pz, rand() * 6, 1.9 * sc, 1.7 * sc, 1.9 * sc]);
    }

    yield;
    // --- noise barriers (freeway through built-up areas, seeded stretches) ------------------
    if (route.kind[i0] === 2 && route.env[i0] > 0 && rand() < 0.65) {
      for (const sgn of [1, -1]) {
        const skip = i => sh[i] || cs.median[i] < 0.5 || cs.opp[i] < 0.9 || (sgn > 0 ? route.flags.noRailR[i] : route.flags.noRailL[i]);
        const u = sgn > 0 ? i => cs.outer[i] + 0.5 : i => cs.left[i] - 0.5;
        wall(noise, route, i0, i1, u, i => route.y[i] + 0.95, i => route.y[i] + 2.6, ox, oz, 1, skip);
        wall(noiseTop, route, i0, i1, u, i => route.y[i] + 2.6, i => route.y[i] + 4.3, ox, oz, 1, skip);
      }
    }

    // --- lamps -------------------------------------------------------------------------------
    for (let i = i0; i < i1; i++) {
      if (sh[i]) continue;
      const sv = route.s[i], yy = route.y[i];
      if (cs.median[i] > 0.5) {
        if (sv % 60 < route.step) {
          const [px, pz] = route.point(i, 0);
          inst.poles.push([px - ox, yy, pz - oz, 0, 1.6, 11, 1.6]);
          for (const sg of [1, -1]) {
            const [hx, hz] = route.point(i, sg * 2.2);
            inst.heads.push([hx - ox, yy + 10.9, hz - oz, Math.atan2(-route.tz[i], route.tx[i]), 1, 1, 1]);
          }
        }
      } else if (cs.island[i] > 0.6 && yy - route.groundY[i] > 0.8 && route.kind[i] === 0 && LINK_NAMES.has(route.frame(sv).name.name)) {   // on the island of the bridge before 深中路
        if (sv % 32 < route.step) {
          const [px, pz] = route.point(i, 0);
          inst.poles.push([px - ox, yy + 0.2, pz - oz, 0, 1.3, 8.5, 1.3]);
          for (const sg of [1, -1]) { const [hx, hz] = route.point(i, sg * 1.9); inst.heads.push([hx - ox, yy + 8.6, hz - oz, Math.atan2(-route.tz[i], route.tx[i]), 1, 1, 1]); }
        }
      } else if (cs.sidewalk[i] > 2 && sv % 36 < route.step && !route.flags.box[i]) {
        for (const sg of [1, -1]) {
          if (sg > 0 ? route.flags.noWalkR[i] : route.flags.noWalkL[i]) continue;
          const u = sg > 0 ? cs.outer[i] + 0.6 : cs.left[i] - 0.6;
          const [px, pz] = route.point(i, u), [hx, hz] = route.point(i, u - sg * 1.6);
          inst.poles.push([px - ox, yy, pz - oz, 0, 1.2, 8, 1.2]);
          inst.heads.push([hx - ox, yy + 7.9, hz - oz, Math.atan2(-route.tz[i], route.tx[i]), 1, 1, 1]);
        }
      }
    }

    yield;
    // --- roadside: buildings, fields, trees -------------------------------------------------
    const placeTree = (px, pz, scale, gy = 0) => {
      trunks.push([px - ox, gy - 0.6, pz - oz, 0, scale, 2.2 * scale + 0.6, scale]);
      (rand() < 0.5 ? crowns : crownsDark).push([px - ox, gy + 2.2 * scale + 1.6 * scale, pz - oz, rand() * 6, 2.3 * scale, 2.0 * scale, 2.3 * scale]);
    };
    for (const side of [1, -1]) {
      let i = i0 + Math.floor(rand() * 3);
      while (i < i1) {
        yield;
        if (sh[i]) { i += 2; continue; }
        const urban = cs.sidewalk[i] > 2.5 && route.kind[i] === 0;
        const env = route.env[i];
        const rName = route.data.names[route.data.samples.name[i]].name;
        if (route.data.yanchaoGate && LINK_NAMES.has(rName)) { i += 6; continue; }   // its forest: drive-gate.js
        if (urban && rName !== '校區聯絡道' && rName !== '嘉保路') {
          const w = env === 2 ? 4.5 + rand() * 4.5 : 6 + rand() * 10;
          const gap = env === 2 ? (rand() < 0.12 ? 6 + rand() * 10 : 0.2) : 4 + rand() * 22;
          const dense = env === 2 || (env === 1 && rand() < 0.7) || rand() < 0.35;
          const edge = side > 0 ? cs.outer[i] + cs.sidewalk[i] : -(cs.left[i] - cs.sidewalk[i]);
          if (dense) {
            const floors = env === 2 ? (rand() < 0.15 ? 7 + Math.floor(rand() * 8) : 3 + Math.floor(rand() * 3)) : 2 + Math.floor(rand() * 3);
            const d = 12 + rand() * 10, h = floors * 3.2;
            const u = side * (edge + 0.4 + d / 2);
            const [px, pz] = route.point(i, u);
            const ax = route.tx[i], az = route.tz[i];
            // keep clear of cross streets: test the frontage corners too
            const ok = [[0, 0], [w / 2, -d / 2], [-w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].every(([p, qd]) => clear(px + ax * p - az * qd * side, pz + az * p + ax * qd * side) > -0.5 && !route.landmarkHit(px + ax * p - az * qd * side, pz + az * p + ax * qd * side, 3)) && clear(px, pz) > d / 2 - 1 && !route.campusFront(px, pz);
            if (ok) {
              const gy = Math.min(route.groundAtU(i, u - side * d / 2), route.groundAtU(i, u + side * d / 2));
              const col = FACADE_COLOURS[Math.floor(rand() * FACADE_COLOURS.length)];
              box(bld, px - ox, pz - oz, gy + 3.4, w, d, h - 3.4, ax, az, col, [3, 3.2], roofs);
              const [qx, qz] = route.point(i, u + side * (env === 2 ? 1.6 : 0));
              box(arcade, qx - ox, qz - oz, gy - 2.5, w * 0.98, d - (env === 2 ? 3.2 : 0), 5.9, ax, az, [1, 1, 1]);
            }
          } else if (rand() < 0.6) {
            const ut = side * (edge + 3 + rand() * 6), [px, pz] = route.point(i, ut);
            if (clear(px, pz) > 1.5 && !route.landmarkHit(px, pz, 1)) placeTree(px, pz, 0.8 + rand() * 0.5, route.groundAtU(i, ut));
          }
          i += Math.max(1, Math.round((w + gap) / route.step));
          continue;
        }
        i += 2 + Math.floor(rand() * 4);
        if (i >= i1) break;
        const near = side > 0 ? cs.outer[i] + 6 : -cs.left[i] + 6;
        const env2 = route.env[i];
        const r = rand();
        if (r < 0.55) {
          const ut = side * (near + rand() * 70), [px, pz] = route.point(i, ut);
          if (clear(px, pz) > 3 && !route.landmarkHit(px, pz, 1)) placeTree(px, pz, 0.9 + rand() * 0.8, route.groundAtU(i, ut));
        } else if (r < 0.62 + env2 * 0.12) {
          const big = env2 > 0 || rand() < 0.4;
          const w = big ? 20 + rand() * 40 : 8 + rand() * 6, d = big ? 15 + rand() * 25 : 7 + rand() * 4;
          const h = big ? 6 + rand() * 6 : 3.4 * (1 + Math.floor(rand() * 3));
          const ub = side * (near + 25 + rand() * 120 + d / 2), [px, pz] = route.point(i, ub);
          if (clear(px, pz) > Math.max(w, d) / 2 + 4 && !route.landmarkHit(px, pz, Math.max(w, d) / 2 + 3)) {
            const gy2 = Math.min(...[-1, 1].map(k => route.groundAtU(i, ub + k * d / 2)), route.groundAtU(i, ub));
            const col = big ? [0.78 + rand() * 0.1, 0.80 + rand() * 0.08, 0.80 + rand() * 0.08] : FACADE_COLOURS[Math.floor(rand() * FACADE_COLOURS.length)];
            box(big ? fac : bld, px - ox, pz - oz, gy2 - 2.5, w, d, h + 2.5, route.tx[i], route.tz[i], col, big ? [4, 8] : [3, 3.2], roofs);
          }
        } else if (env2 === 0 && r < 0.8) {
          const uf = side * (near + 10 + rand() * 60), [px, pz] = route.point(i, uf);
          const w = 30 + rand() * 40, d = 20 + rand() * 30, gy2 = route.groundAtU(i, uf);
          if (clear(px, pz) > Math.max(w, d) / 2 && !route.landmarkHit(px, pz, Math.max(w, d) / 2)) {
            const ax = route.tx[i], az = route.tz[i], bx = -az, bz = ax;
            const cs4 = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([p, qq]) => fieldB.vertex(px - ox + ax * p + bx * qq, gy2 - 0.12, pz - oz + az * p + bz * qq, 0, 1, 0));
            fieldB.quad(cs4[0], cs4[3], cs4[2], cs4[1]);
          }
        }
      }
    }

    yield;
    // --- landmarks (schools, temples, hospitals, … from OSM) --------------------------------
    yield* addLandmarks(c, group, ox, oz, rand);

    // --- realistic steel truss overhead gantries (仁武交流道預告門架、LED CMS、平面入口門架、匝道上方提示板)
    function addTrussFrame(sgn, f, a, b, yaw, topY = 7.6) {
      const mid = (a + b) / 2, span = Math.abs(b - a);
      for (const u of [a, b]) {
        const [px, pz] = route.point(f.i, u);
        const pole = new THREE.Mesh(cylinder, mats.post);
        pole.scale.set(2.5, topY + 0.5, 2.5); pole.position.set(px - ox, f.y, pz - oz); sgn.add(pole);
        const base = new THREE.Mesh(unitBox, mats.concrete);
        base.scale.set(0.65, 0.9, 0.65); base.position.set(px - ox, f.y, pz - oz); sgn.add(base);
      }
      const [mx, mz] = route.point(f.i, mid);
      // Upper and lower steel truss chords + vertical struts
      for (const dy of [topY - 0.55, topY + 0.35]) {
        const chord = new THREE.Mesh(new THREE.BoxGeometry(span, 0.24, 0.28), mats.post);
        chord.position.set(mx - ox, f.y + dy, mz - oz); chord.rotation.y = yaw; sgn.add(chord);
      }
      const struts = Math.max(3, Math.round(span / 2.2));
      for (let k = 1; k < struts; k++) {
        const u = a + (b - a) * (k / struts), [sx, sz] = route.point(f.i, u);
        const st = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 0.14), mats.post);
        st.position.set(sx - ox, f.y + topY - 0.1, sz - oz); st.rotation.y = yaw; sgn.add(st);
      }
    }
    function mountPanel(sgn, f, u, yCenter, yaw, w, h, mat, backMat) {
      const [px, pz] = route.point(f.i, u);
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      panel.position.set(px - ox, f.y + yCenter, pz - oz); panel.rotation.y = yaw; sgn.add(panel);
      const back = new THREE.Mesh(new THREE.PlaneGeometry(w, h), backMat);
      back.position.copy(panel.position); back.rotation.y = yaw + Math.PI; sgn.add(back);
    }
    function addOverheadGantries() {
      for (const g of route.overheadGantries || []) {
        if (g.s < route.s[i0] || g.s >= route.s[i1] || sh[route.indexAt(g.s)]) continue;
        const f = route.frame(g.s), dir = g.dir || 1, yaw = Math.atan2(-f.tx * dir, -f.tz * dir);
        const oneWay = f.opp < 0.5;
        const a = oneWay ? f.left - 0.55 : (dir > 0 ? f.ownA - 0.55 : f.left - 0.55);
        const b = oneWay ? f.outer + 0.55 : (dir > 0 ? f.outer + 0.55 : -(f.oppA - 0.55));
        const mid = (a + b) / 2, span = Math.abs(b - a);
        const sgn = new THREE.Group();
        sgn.name = 'overhead-gantry:' + g.kind;
        const topY = oneWay ? 6.6 : 7.6;
        addTrussFrame(sgn, f, a, b, yaw, topY);
        if (g.kind === 'cms') {
          const w = Math.min(span - 1.0, 8.2), h = 2.05;
          const [mx, mz] = route.point(f.i, mid);
          const cab = new THREE.Mesh(new THREE.BoxGeometry(w + 0.25, h + 0.2, 0.55), mats.signalBody);
          cab.position.set(mx - ox, f.y + topY - 0.05, mz - oz); cab.rotation.y = yaw; sgn.add(cab);
          const fwdOff = 0.29;
          const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), makeOverheadPanelMat(THREE, 'cms', g));
          panel.position.set(mx - ox + Math.sin(yaw) * fwdOff, f.y + topY - 0.05, mz - oz + Math.cos(yaw) * fwdOff);
          panel.rotation.y = yaw; sgn.add(panel);
        } else if (g.kind === 'hw-advance' || g.kind === 'hw-exit') {
          const uMain = oneWay ? a + span * 0.27 : (dir > 0 ? f.ownA + (f.ownB - f.ownA) * 0.32 : -(f.oppA + (f.oppB - f.oppA) * 0.32));
          const uExit = oneWay ? b - span * 0.27 : (dir > 0 ? f.ownB - 1.4 : -(f.oppB - 1.4));
          const w = Math.min(span * 0.44, Math.abs(uExit - uMain) - 0.35, 5.0), h = 2.8;
          mountPanel(sgn, f, uMain, topY + 0.3, yaw, w, h, makeOverheadPanelMat(THREE, g.kind, g, 'main'), mats.signGreen);
          mountPanel(sgn, f, uExit, topY + 0.3, yaw, w, h, makeOverheadPanelMat(THREE, g.kind, g, 'exit'), mats.signGreen);
        } else if (g.kind === 'sf-advance' || g.kind === 'sf-enter') {
          const w = Math.min(span * 0.45, 4.4), h = 2.45;
          const uFw = dir > 0 ? f.ownA + (f.ownB - f.ownA) * 0.26 : -(f.oppA + (f.oppB - f.oppA) * 0.26);
          const uSf = dir > 0 ? f.ownA + (f.ownB - f.ownA) * 0.76 : -(f.oppA + (f.oppB - f.oppA) * 0.76);
          mountPanel(sgn, f, uFw, topY + 0.2, yaw, w, h, makeOverheadPanelMat(THREE, g.kind, g, 'freeway'), mats.signGreen);
          mountPanel(sgn, f, uSf, topY + 0.2, yaw, w, h, makeOverheadPanelMat(THREE, g.kind, g, 'surface'), mats.post);
        } else if (g.kind === 'ramp-exit' || g.kind === 'ramp-enter') {
          const w = Math.min(span - 0.6, 5.2), h = 2.25;
          mountPanel(sgn, f, mid, topY + 0.2, yaw, w, h, makeOverheadPanelMat(THREE, g.kind, g), mats.signGreen);
        }
        group.add(sgn);
      }
    }

    yield;
    // --- signs (southbound + northbound) ----------------------------------------------------
    function addSignList(list, dir) {
      for (const sg of list || []) {
        if (sg.s < route.s[i0] || sg.s >= route.s[i1] || sh[route.indexAt(sg.s)]) continue;
        // a street-name sign never stands in the mouth of a side street: on to the next sidewalk
        let at = sg.s;
        if (sg.kind === 'street' && route.junctions.some(j => j.legSpec && Math.abs(j.s - sg.s) < j.boxHalf)) {
          const off = dir > 0 ? route.flags.noWalkR : route.flags.noWalkL, k0 = route.indexAt(sg.s);
          for (let k = k0; k >= 0 && k < route.n && Math.abs(k - k0) < 12; k += dir) if (!off[k]) { at = route.s[k] + 0.5; break; }   // + 0.5: frame() must land on sample k
        }
        const f = route.frame(at), yaw = Math.atan2(-f.tx * dir, -f.tz * dir);
        if ((sg.kind === 'gantry' || sg.kind === 'exit') && (
          (dir < 0 && f.opp < 0.5) ||
          (route.overheadGantries || []).some(g => (g.dir || 1) === dir && Math.abs(g.s - at) < 120)
        )) continue;
        const sgn = new THREE.Group();
        if (sg.kind === 'gantry' || sg.kind === 'exit') {
          const oneWay = f.opp < 0.5;
          const a = oneWay ? f.left - 0.6 : (dir > 0 ? f.ownA - 0.6 : f.left - 0.6);
          const b = oneWay ? f.outer + 0.6 : (dir > 0 ? f.outer + 0.6 : -(f.oppA - 0.6));
          const mid = (a + b) / 2;
          addTrussFrame(sgn, f, a, b, yaw, 7.5);
          const panelW = sg.kind === 'exit' ? 4.4 : 5.4, panelH = sg.kind === 'exit' ? 1.8 : 2.7;
          const mat = sg.kind === 'exit' ? textSign(THREE, ['出口 ' + sg.lines[0]], { width: 512 }) : textSign(THREE, sg.lines, { sub: sg.distance });
          mountPanel(sgn, f, oneWay ? mid : dir > 0 ? f.ownB - 2.6 : -(f.oppB - 2.6), 7.5 + 0.2, yaw, panelW, panelH, mat, mats.signGreen);
        } else if (sg.kind === 'street') {
          const edge = dir > 0 ? f.outer + Math.max(0.8, route.cs.sidewalk[f.i] * 0.5) : f.left - Math.max(0.8, route.cs.sidewalk[f.i] * 0.5);
          const [px, pz] = route.point(f.i, edge);
          const pole = new THREE.Mesh(cylinder, mats.post); pole.scale.set(0.8, 3.4, 0.8); pole.position.set(px - ox, f.y, pz - oz); sgn.add(pole);
          const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.62), textSign(THREE, [sg.lines[0]], { bg: '#2b5d7a', width: 512 }));
          panel.position.set(px - ox, f.y + 3.2, pz - oz); panel.rotation.y = yaw; sgn.add(panel);
        }
        group.add(sgn);
      }
    }
    addOverheadGantries();
    addSignList(signs, 1);
    addSignList(route.data.northSigns, -1);

    // --- 禁行機車 stencils: inner lane on 3-lane divided arterials, every fast lane (快車道)
    // beside a slow road --------------------------------------------------------------------
    for (let i = i0; i < i1; i++) {
      const sepHere = cs.sep[i] > 0.6 && cs.fast[i] > 0;
      if (sh[i]) continue;
      const zone = !!(route.cw && route.cw[i]);
      if ((!sepHere && !zone && (cs.island[i] < 0.6 || Math.round(route.lanes[i]) < 3)) || route.flags.box[i]) continue;
      if (route.s[i] % 140 >= route.step) continue;
      const us = [];
      for (let k = 0; k < (sepHere ? cs.fast[i] : 1); k++) us.push(cs.ownA[i] + (k + 0.5) * cs.laneW[i]);
      // (at 仁武: every lane inside the middle one)
      for (const dir of [1, -1]) for (const uIn of zone ? laneOffsets(route.frame(route.s[i]), dir).slice(0, -2) : us) {
        const [px, pz] = route.point(i, dir * uIn);
        const m = new THREE.Mesh(noScooterGeo, mats.noScooter);
        m.position.set(px - ox, route.y[i] + 0.055, pz - oz);
        m.rotation.y = Math.atan2(-route.tx[i] * dir, -route.tz[i] * dir);
        group.add(m);
      }
    }

    // --- campus gate archways at route ends (dynamic from campusLinks) ----------------------
    function addCampusGate(sAt, label, dir) {
      const f = route.frame(sAt), yaw = Math.atan2(-f.tx * dir, -f.tz * dir);
      const gate = new THREE.Group();
      const [cx, cz] = route.point(f.i, 0);
      gate.position.set(cx - ox, f.y, cz - oz); gate.rotation.y = yaw;
      const halfSpan = Math.max(f.outer, -f.left) + 2.2;
      for (const sgn of [-1, 1]) {
        const pillar = new THREE.Mesh(unitBox, mats.gateStone);
        pillar.scale.set(1.6, 6.9, 1.8); pillar.position.set(sgn * halfSpan, -1.5, 0); gate.add(pillar);
        const cap = new THREE.Mesh(unitBox, mats.gateAccent);
        cap.scale.set(1.9, 0.35, 2.1); cap.position.set(sgn * halfSpan, 5.4, 0); gate.add(cap);
      }
      const lintel = new THREE.Mesh(unitBox, mats.gateStone);
      lintel.scale.set(halfSpan * 2 + 2.0, 1.35, 1.2); lintel.position.set(0, 5.45, 0); gate.add(lintel);
      const signMat = textSign(THREE, ['國立高雄師範大學', label], { bg: '#4e6b5c', fg: '#f4f1ea', width: 640 });
      for (const side of [1, -1]) {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(10, halfSpan * 1.4), 1.2), signMat);
        p.position.set(0, 6.12, side * 0.62); if (side < 0) p.rotation.y = Math.PI; gate.add(p);
      }
      const booth = new THREE.Mesh(unitBox, mats.gateStone);
      booth.scale.set(2.4, 4.3, 3.2); booth.position.set(halfSpan + 2.4, -1.5, -0.5); gate.add(booth);
      const roof = new THREE.Mesh(unitBox, mats.gateAccent);
      roof.scale.set(2.8, 0.25, 3.6); roof.position.set(halfSpan + 2.4, 2.8, -0.5); gate.add(roof);
      group.add(gate);
    }
    const startCampus = route.data.campusLinks?.heping?.end === 'start' ? '和平校區' : '燕巢校區';
    const endCampus = startCampus === '和平校區' ? '燕巢校區' : '和平校區';
    // the Yanchao gate is the campus page's own forecourt and 警衛室 (drive-gate.js, user 2026-12-22)
    const addGate = (sAt, label, dir) => {
      if (label !== '燕巢校區' || !route.data.yanchaoGate) return addCampusGate(sAt, label, dir);
      // (the forest reaches 440 m from the gate: search the road that far, or its trees hang at the gate's height)
      const groundAt = (x, z) => { const p = route.project(x, z, sAt, 170), i = route.indexAt(p.s); return z < 1 && route.terrain ? route.terrain.heightAt(x, z) : route.groundAtU(i, p.u); };
      addYanchaoGate(THREE, group, route.data.yanchaoGate, { ox, oz, groundAt, clear: route.clearance, sign: textSign(THREE, ['國立高雄師範大學', label], { bg: '#4e6b5c', fg: '#f4f1ea', width: 640 }), route, fromEnd: dir > 0 });
    };
    if (i0 === 0 && !sh[0]) addGate(1, startCampus, -1);
    if (i1 === route.n - 1 && !sh[route.n - 1]) addGate(route.length - 1, endCampus, 1);

    yield;
    return yield* assemble();

    // --- assemble ---------------------------------------------------------------------------
    function* assemble() {
    add(B.terrain.build(THREE), mats.terrain, 'terrain');
    add(B.road.build(THREE), mats.asphalt, 'road');
    add(B.roadFreeway.build(THREE), mats.asphaltFreeway, 'road');
    add(B.under.build(THREE), mats.asphaltUnder, 'road-branches');
    add(B.walk.build(THREE), mats.sidewalk, 'sidewalk');
    add(B.curb.build(THREE), mats.curb, 'curb');
    yield;
    add(B.white.build(THREE), mats.white, 'markings');
    add(B.yellow.build(THREE), mats.yellow, 'centre-line');
    add(B.concrete.build(THREE), mats.concrete, 'barriers');
    add(B.rail.build(THREE), mats.rail, 'guardrail');
    add(B.deck.build(THREE), mats.deck, 'viaduct-fascia');
    add(B.deckUnder.build(THREE), mats.deckUnder, 'viaduct-underside');
    add(B.island.build(THREE), mats.island, 'median-island');
    yield;
    add(noise.build(THREE), mats.noise, 'noise-barrier');
    add(noiseTop.build(THREE), mats.noiseTop, 'noise-barrier-glass');
    add(bld.build(THREE), mats.building, 'buildings');
    add(fac.build(THREE), mats.factory, 'factories');
    add(roofs.build(THREE), mats.roof, 'roofs');
    add(arcade.build(THREE), mats.arcade, 'arcades');
    add(fieldB.build(THREE), mats.field, 'fields');
    for (const [geo, mat, list, name] of [[cylinder, mats.post, inst.posts, 'rail-posts'], [unitBox, mats.concrete, inst.piers, 'piers'], [cylinder, mats.lamp, inst.poles, 'lamp-poles'], [lampHeadGeo, mats.lampHead, inst.heads, 'lamp-heads'],
      [trunkGeo, mats.trunk, trunks, 'trunks'], [crown, mats.leaves, crowns, 'crowns'], [crown, mats.leavesDark, crownsDark, 'crowns-dark'],
      [crown, mats.leavesDark, inst.shrubs.map(([x, y, z, sv, a, b, c]) => [x, y + 0.3, z, sv, a, b, c]), 'island-shrubs'],
      [trunkGeo, mats.trunk, trunksIsland, 'island-trunks'], [crown, mats.leaves, crownsIsland, 'island-crowns'], [crown, mats.leavesDark, crownsIslandDark, 'island-crowns-dark']]) {
      const m = instanced(geo, mat, list); if (m) { m.name = name; group.add(m); }
    }
    return group;
    }
  }
  return Object.assign(c => { const it = buildSteps(c); let r; do r = it.next(); while (!r.done); return r.value; }, { steps: buildSteps });
}

// Light the lamps of every signal in a chunk for simulated time t.
export function updateSignals(group, t) {
  for (const sg of group.userData.signals || []) {
    const { state } = signalPhase(sg.junction, t);
    sg.lamps.r.color.setHex(state === 'red' ? 0xff4a3a : 0x4a2020);
    sg.lamps.y.color.setHex(state === 'yellow' ? 0xffc23a : 0x4a4020);
    sg.lamps.g.color.setHex(state === 'green' ? 0x3cff8a : 0x1f3a2a);
  }
}

export function disposeGroup(group) {
  group.traverse(o => {
    if (o.isMesh || o.isInstancedMesh) {
      // shared primitive geometries (cylinder, crown, trunk, lamp head, box, lens) are kept alive
      if (!o.geometry.userData.shared) o.geometry.dispose();
      if (o.material?.userData?.ownMap) { o.material.map.dispose(); o.material.dispose(); }
    }
  });
  for (const sg of group.userData.signals || []) for (const m of Object.values(sg.lamps)) m.dispose();
}

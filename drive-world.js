// Drive-route world (drive.html): streams roadside scenery along a pre-built route line
// (routes/<id>/route.json, scripts/build-drive-route.py). Only a corridor along the route is
// built; every chunk is generated from a seed so it looks the same each time it is re-created.
// Cross-sections, lanes, buildings, trees and signs are MODEL APPROXIMATIONS (no OSM buildings
// or elevation yet); the route frame is its own (x east, z south, origin = route start).

export const CHUNK_SAMPLES = 100; // 400 m at 4 m sampling

const LANE = { urban: 3.3, ramp: 3.6, freeway: 3.75 };
const KIND = ['urban', 'ramp', 'freeway'];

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

// ---------------------------------------------------------------------------------------------
// Route model: centre line, tangents, curvature and blended cross-section per sample.
// u is the lateral offset (positive = right of the driving direction).
// ---------------------------------------------------------------------------------------------
export function createRoute(data) {
  const S = data.samples, n = S.x.length, step = data.step;
  const x = Float64Array.from(S.x), z = Float64Array.from(S.z);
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
  const ownA = new Float32Array(n), ownB = new Float32Array(n), outer = new Float32Array(n);
  const opp = new Float32Array(n), sidewalk = new Float32Array(n), median = new Float32Array(n), rail = new Float32Array(n);
  const laneW = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const k = KIND[kind[i]], L = lanes[i], w = LANE[k];
    laneW[i] = w;
    if (k === 'urban') {
      ownA[i] = 0.2; ownB[i] = 0.2 + L * w; outer[i] = ownB[i] + 0.4; opp[i] = 1; sidewalk[i] = 3.5;
    } else if (k === 'freeway') {
      ownA[i] = 1.6; ownB[i] = 1.6 + L * w; outer[i] = ownB[i] + 3.0; opp[i] = 1; median[i] = 1; rail[i] = 1;
    } else {
      const W = L * w; ownA[i] = -W / 2; ownB[i] = W / 2; outer[i] = W / 2 + 1.6; opp[i] = 0; rail[i] = 1;
    }
  }
  const B = 12; // 48 m transitions
  const cs = {
    ownA: movingAverage(ownA, B), ownB: movingAverage(ownB, B), outer: movingAverage(outer, B),
    opp: movingAverage(opp, B), sidewalk: movingAverage(sidewalk, B), median: movingAverage(median, B),
    rail: movingAverage(rail, B), laneW: movingAverage(laneW, B),
  };
  // Left edge: opposite carriageway mirrors ours; ramps are symmetric about the line.
  cs.left = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const rampLeft = -cs.outer[i];
    const twoWay = -cs.outer[i];
    cs.left[i] = cs.opp[i] * twoWay + (1 - cs.opp[i]) * rampLeft;
  }
  // Ramps: the centred own carriageway also needs a left edge mirror (already given by outer).

  // Spatial hash of the centre line for "distance to any part of the route" (interchange loops).
  const CELL = 40, hash = new Map();
  const key = (cx, cz) => cx * 73856093 ^ cz * 19349663;
  for (let i = 0; i < n; i++) {
    const k = key(Math.floor(x[i] / CELL), Math.floor(z[i] / CELL));
    if (!hash.has(k)) hash.set(k, []);
    hash.get(k).push(i);
  }
  function clearance(px, pz) {
    // distance to the nearest road edge (negative = on the road)
    const cx = Math.floor(px / CELL), cz = Math.floor(pz / CELL);
    let best = Infinity;
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
      const list = hash.get(key(cx + a, cz + b));
      if (!list) continue;
      for (const i of list) {
        const half = Math.max(cs.outer[i] + cs.sidewalk[i], -cs.left[i] + cs.sidewalk[i]);
        const d = Math.hypot(px - x[i], pz - z[i]) - half;
        if (d < best) best = d;
      }
    }
    return best;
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
      const lim = 0.8 / Math.abs(k);
      if (Math.abs(u) > lim) return Math.sign(u) * lim;
    }
    return u;
  }
  function point(i, u) {
    const uc = clampU(i, u);
    return [x[i] - tz[i] * uc, z[i] + tx[i] * uc];
  }
  // Interpolated frame at distance `dist`.
  function frame(dist) {
    const i = indexAt(dist), t = Math.min(1, Math.max(0, (dist - s[i]) / ((s[i + 1] - s[i]) || 1)));
    const lerp = (arr) => arr[i] + (arr[i + 1] - arr[i]) * t;
    const fx = tx[i] + (tx[i + 1] - tx[i]) * t, fz = tz[i] + (tz[i + 1] - tz[i]) * t, l = Math.hypot(fx, fz) || 1;
    return {
      i, t, x: x[i] + (x[i + 1] - x[i]) * t, z: z[i] + (z[i + 1] - z[i]) * t, tx: fx / l, tz: fz / l,
      curv: lerp(curv), ownA: lerp(cs.ownA), ownB: lerp(cs.ownB), outer: lerp(cs.outer), left: lerp(cs.left),
      opp: lerp(cs.opp), laneW: lerp(cs.laneW), lanes: lanes[t < 0.5 ? i : i + 1],
      name: data.names[S.name[t < 0.5 ? i : i + 1]], env: S.env[i],
    };
  }
  return { data, n, step, length: s[n - 1], x, z, s, tx, tz, curv, kind, lanes, cs, env: S.env, clearance, indexAt, point, clampU, frame };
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
  return {
    asphalt: new THREE.MeshLambertMaterial({ color: 0x55585a }),
    asphaltFreeway: new THREE.MeshLambertMaterial({ color: 0x5d6062 }),
    sidewalk: new THREE.MeshLambertMaterial({ color: 0xb9b2a6 }),
    curb: new THREE.MeshLambertMaterial({ color: 0x9c978f }),
    white: new THREE.MeshBasicMaterial({ color: 0xe9e7e1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    yellow: new THREE.MeshBasicMaterial({ color: 0xd9b54a, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    concrete: new THREE.MeshLambertMaterial({ color: 0xbdb9b0 }),
    rail: new THREE.MeshLambertMaterial({ color: 0xa9adb0 }),
    post: new THREE.MeshLambertMaterial({ color: 0x6f7477 }),
    noise: new THREE.MeshLambertMaterial({ color: 0x8f9c92, side: THREE.DoubleSide }),
    noiseTop: new THREE.MeshLambertMaterial({ color: 0xb9c6c4, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
    building: new THREE.MeshLambertMaterial({ map: facade, vertexColors: true }),
    factory: new THREE.MeshLambertMaterial({ map: factory, vertexColors: true }),
    roof: new THREE.MeshLambertMaterial({ vertexColors: true }),
    arcade: new THREE.MeshLambertMaterial({ color: 0x3e4245 }),
    trunk: new THREE.MeshLambertMaterial({ color: 0x6b5a48 }),
    leaves: new THREE.MeshLambertMaterial({ color: 0x6f8a62 }),
    leavesDark: new THREE.MeshLambertMaterial({ color: 0x55704f }),
    field: new THREE.MeshLambertMaterial({ color: 0x9aa877, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 }),
    lamp: new THREE.MeshLambertMaterial({ color: 0x8d9295 }),
    lampHead: new THREE.MeshBasicMaterial({ color: 0xf3eedf }),
    signGreen: new THREE.MeshLambertMaterial({ color: 0x2f6b4f }),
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

// Horizontal ribbon between offsets ua(i) and ub(i) at height y.
function ribbon(B, route, i0, i1, ua, ub, y, ox, oz, skip = null) {
  let prev = null;
  for (let i = i0; i <= i1; i++) {
    if (skip && skip(i)) { prev = null; continue; }
    const [ax, az] = route.point(i, ua(i)), [bx, bz] = route.point(i, ub(i));
    const a = B.vertex(ax - ox, y, az - oz, 0, 1, 0, 0, route.s[i] / 4);
    const b = B.vertex(bx - ox, y, bz - oz, 0, 1, 0, 1, route.s[i] / 4);
    if (prev) B.quad(prev[0], prev[1], b, a);
    prev = [a, b];
  }
}

// Vertical wall along offset u(i) from y0 to y1 (two-sided via two faces when `both`).
function wall(B, route, i0, i1, u, y0, y1, ox, oz, facing = 1, skip = null) {
  let prev = null;
  for (let i = i0; i <= i1; i++) {
    if (skip && skip(i)) { prev = null; continue; }
    const [px, pz] = route.point(i, u(i));
    const nx = -route.tz[i] * facing, nz = route.tx[i] * facing;
    const a = B.vertex(px - ox, y0, pz - oz, nx, 0, nz, route.s[i] / 4, 0);
    const b = B.vertex(px - ox, y1, pz - oz, nx, 0, nz, route.s[i] / 4, 1);
    if (prev) {
      if (facing > 0) B.quad(prev[0], prev[1], b, a); else B.quad(prev[0], a, b, prev[1]);
    }
    prev = [a, b];
  }
}

// Oriented box (centre cx,cz on the ground, yaw = angle of its local +x axis) with metre UVs.
function box(B, cx, cz, y0, w, d, h, ax, az, colour, uvScale = [3, 3.2], roof = null) {
  const bx = -az, bz = ax; // local depth axis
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

export function createChunkBuilder(THREE, route, mats) {
  const signs = route.data.signs;
  const cylinder = new THREE.CylinderGeometry(0.09, 0.12, 1, 6); cylinder.translate(0, 0.5, 0);
  const crown = new THREE.IcosahedronGeometry(1, 0);
  const trunkGeo = new THREE.CylinderGeometry(0.14, 0.2, 1, 5); trunkGeo.translate(0, 0.5, 0);
  const lampHeadGeo = new THREE.BoxGeometry(0.9, 0.18, 0.35);
  for (const g of [cylinder, crown, trunkGeo, lampHeadGeo]) g.userData.shared = true;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v3 = new THREE.Vector3(), sc = new THREE.Vector3();

  function instanced(geo, mat, list) {
    if (!list.length) return null;
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((m, k) => mesh.setMatrixAt(k, m));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    return mesh;
  }
  function trs(x, y, z, yaw, sx, sy, sz) {
    q.setFromAxisAngle(v3.set(0, 1, 0), yaw);
    return m4.compose(new THREE.Vector3(x, y, z), q, sc.set(sx, sy, sz)).clone();
  }

  return function buildChunk(c) {
    const i0 = c * CHUNK_SAMPLES, i1 = Math.min(route.n - 1, i0 + CHUNK_SAMPLES);
    if (i0 >= route.n - 1) return null;
    const ox = route.x[i0], oz = route.z[i0];
    const cs = route.cs, rand = rng(1000 + c * 7919);
    const group = new THREE.Group();
    group.userData = { chunk: c, ox, oz };
    const add = (geo, mat, name) => { if (!geo) return; const m = new THREE.Mesh(geo, mat); m.name = name; m.matrixAutoUpdate = false; group.add(m); return m; };

    // --- road surface --------------------------------------------------------------------
    const road = new Builder();
    ribbon(road, route, i0, i1, i => cs.left[i], i => cs.outer[i], 0.02, ox, oz);
    add(road.build(THREE), route.kind[i0] === 2 ? mats.asphaltFreeway : mats.asphalt, 'road');

    // --- sidewalks & curbs (urban) ---------------------------------------------------------
    const walk = new Builder(), curb = new Builder();
    const noWalk = i => cs.sidewalk[i] < 0.6;
    ribbon(walk, route, i0, i1, i => cs.outer[i], i => cs.outer[i] + cs.sidewalk[i], 0.16, ox, oz, noWalk);
    ribbon(walk, route, i0, i1, i => cs.left[i] - cs.sidewalk[i], i => cs.left[i], 0.16, ox, oz, noWalk);
    wall(curb, route, i0, i1, i => cs.outer[i], 0.0, 0.16, ox, oz, -1, noWalk);
    wall(curb, route, i0, i1, i => cs.left[i], 0.0, 0.16, ox, oz, 1, noWalk);
    add(walk.build(THREE), mats.sidewalk, 'sidewalk');
    add(curb.build(THREE), mats.curb, 'curb');

    // --- markings --------------------------------------------------------------------------
    const white = new Builder(), yellow = new Builder();
    const lw = 0.15;
    const line = (B, u, dashed, skip) => {
      // dashed: 4 m on / 6 m off (s based), solid otherwise
      ribbon(B, route, i0, i1, i => u(i) - lw / 2, i => u(i) + lw / 2, 0.05, ox, oz,
        i => (skip && skip(i)) || (dashed && (route.s[i] % 10) >= 4.5));
    };
    const twoWay = i => cs.opp[i] > 0.5;
    const isFreeway = i => cs.median[i] > 0.5;
    // edges of own carriageway
    line(white, i => cs.ownB[i] + 0.1, false);
    line(white, i => (twoWay(i) ? cs.ownA[i] - 0.05 : cs.ownA[i] - 0.1), false, i => twoWay(i) && !isFreeway(i));
    // lane dividers (own and opposite)
    for (let k = 1; k < 4; k++) {
      const has = i => Math.round(route.lanes[i]) > k;
      line(white, i => cs.ownA[i] + k * cs.laneW[i], true, i => !has(i));
      line(white, i => -(cs.ownA[i] + k * cs.laneW[i]), true, i => !has(i) || !twoWay(i));
    }
    line(white, i => -cs.ownB[i] - 0.1, false, i => !twoWay(i));
    line(white, i => -cs.ownA[i] + 0.05, false, i => !twoWay(i) || !isFreeway(i));
    // urban double yellow centre line
    line(yellow, () => 0.12, false, i => !twoWay(i) || isFreeway(i));
    line(yellow, () => -0.12, false, i => !twoWay(i) || isFreeway(i));
    add(white.build(THREE), mats.white, 'markings');
    add(yellow.build(THREE), mats.yellow, 'centre-line');

    // --- median barrier & guardrails --------------------------------------------------------
    const barrier = new Builder();
    const noMedian = i => cs.median[i] < 0.5;
    wall(barrier, route, i0, i1, () => 0.3, 0, 0.85, ox, oz, 1, noMedian);
    wall(barrier, route, i0, i1, () => -0.3, 0, 0.85, ox, oz, -1, noMedian);
    ribbon(barrier, route, i0, i1, () => -0.3, () => 0.3, 0.85, ox, oz, noMedian);
    add(barrier.build(THREE), mats.concrete, 'median-barrier');

    const rails = new Builder(), posts = [];
    const noRail = i => cs.rail[i] < 0.5;
    const railU = [i => cs.outer[i] + 0.3, i => (cs.opp[i] > 0.5 ? cs.left[i] - 0.3 : cs.left[i] - 0.3)];
    for (const u of railU) {
      wall(rails, route, i0, i1, u, 0.45, 0.8, ox, oz, -Math.sign(u(i0) || 1), noRail);
      wall(rails, route, i0, i1, u, 0.45, 0.8, ox, oz, Math.sign(u(i0) || 1), noRail);
      for (let i = i0; i < i1; i++) if (!noRail(i)) {
        const [px, pz] = route.point(i, u(i) + Math.sign(u(i)) * 0.15);
        posts.push(trs(px - ox, 0, pz - oz, 0, 1, 0.8, 1));
      }
    }
    add(rails.build(THREE), mats.rail, 'guardrail');
    const postMesh = instanced(cylinder, mats.post, posts); if (postMesh) group.add(postMesh);

    // --- noise barriers (freeway through built-up areas, seeded stretches) ------------------
    const noise = new Builder(), noiseTop = new Builder();
    const wantNoise = route.kind[i0] === 2 && route.env[i0] > 0 && rand() < 0.65;
    if (wantNoise) {
      const skip = i => cs.median[i] < 0.5 || cs.opp[i] < 0.9;
      for (const sgn of [1, -1]) {
        const u = sgn > 0 ? i => cs.outer[i] + 1.2 : i => cs.left[i] - 1.2;
        wall(noise, route, i0, i1, u, 0, 2.4, ox, oz, 1, skip);
        wall(noiseTop, route, i0, i1, u, 2.4, 4.2, ox, oz, 1, skip);
      }
    }
    add(noise.build(THREE), mats.noise, 'noise-barrier');
    add(noiseTop.build(THREE), mats.noiseTop, 'noise-barrier-glass');

    // --- lamps -------------------------------------------------------------------------------
    const poles = [], heads = [];
    for (let i = i0; i < i1; i++) {
      const sv = route.s[i];
      if (cs.median[i] > 0.5) {
        if (sv % 60 < route.step) {
          const [px, pz] = route.point(i, 0);
          poles.push(trs(px - ox, 0, pz - oz, 0, 1.6, 11, 1.6));
          for (const sg of [1, -1]) {
            const [hx, hz] = route.point(i, sg * 2.2);
            heads.push(trs(hx - ox, 10.9, hz - oz, Math.atan2(-route.tz[i], route.tx[i]), 1, 1, 1));
          }
        }
      } else if (cs.sidewalk[i] > 2 && sv % 36 < route.step) {
        for (const sg of [1, -1]) {
          const u = sg > 0 ? cs.outer[i] + 0.6 : cs.left[i] - 0.6;
          const [px, pz] = route.point(i, u), [hx, hz] = route.point(i, u - sg * 1.6);
          poles.push(trs(px - ox, 0, pz - oz, 0, 1.2, 8, 1.2));
          heads.push(trs(hx - ox, 7.9, hz - oz, Math.atan2(-route.tz[i], route.tx[i]), 1, 1, 1));
        }
      }
    }
    const poleMesh = instanced(cylinder, mats.lamp, poles); if (poleMesh) group.add(poleMesh);
    const headMesh = instanced(lampHeadGeo, mats.lampHead, heads); if (headMesh) group.add(headMesh);

    // --- roadside: buildings, fields, trees -------------------------------------------------
    const bld = new Builder(), fac = new Builder(), roofs = new Builder(), arcade = new Builder(), fieldB = new Builder();
    const trunks = [], crowns = [], crownsDark = [];
    const placeTree = (px, pz, scale) => {
      trunks.push(trs(px - ox, 0, pz - oz, 0, scale, 2.2 * scale, scale));
      (rand() < 0.5 ? crowns : crownsDark).push(trs(px - ox, 2.2 * scale + 1.6 * scale, pz - oz, rand() * 6, 2.3 * scale, 2.0 * scale, 2.3 * scale));
    };
    for (const side of [1, -1]) {
      // frontage buildings along urban streets (street-front rows, mostly 3–5 floors)
      let i = i0 + Math.floor(rand() * 3);
      while (i < i1) {
        const sv = route.s[i];
        const urban = cs.sidewalk[i] > 2.5 && route.kind[i] === 0;
        const env = route.env[i];
        if (urban && !(route.kind[i] === 0 && route.data.names[route.data.samples.name[i]].name === '校區聯絡道')) {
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
            if (route.clearance(px, pz) > d / 2 - 1) {
              const col = FACADE_COLOURS[Math.floor(rand() * FACADE_COLOURS.length)];
              box(bld, px - ox, pz - oz, 3.4, w, d, h - 3.4, ax, az, col, [3, 3.2], roofs);
              // ground floor arcade (騎樓-like recess) in the city, solid base elsewhere
              const [qx, qz] = route.point(i, u + side * (env === 2 ? 1.6 : 0));
              box(arcade, qx - ox, qz - oz, 0, w * 0.98, d - (env === 2 ? 3.2 : 0), 3.4, ax, az, [1, 1, 1]);
            }
          } else if (rand() < 0.6) {
            const [px, pz] = route.point(i, side * (edge + 3 + rand() * 6));
            if (route.clearance(px, pz) > 1.5) placeTree(px, pz, 0.8 + rand() * 0.5);
          }
          i += Math.max(1, Math.round((w + gap) / route.step));
          continue;
        }
        i += 2 + Math.floor(rand() * 4);
        // non-urban roadside: trees, fields, factories, farmhouses
        const near = side > 0 ? cs.outer[i] + 6 : -cs.left[i] + 6;
        const env2 = route.env[Math.min(i, route.n - 1)];
        if (i >= i1) break;
        const r = rand();
        if (r < 0.55) {
          const u = side * (near + rand() * 70);
          const [px, pz] = route.point(i, u);
          if (route.clearance(px, pz) > 3) placeTree(px, pz, 0.9 + rand() * 0.8);
        } else if (r < 0.62 + env2 * 0.12) {
          // factory / warehouse block or farmhouse
          const big = env2 > 0 || rand() < 0.4;
          const w = big ? 20 + rand() * 40 : 8 + rand() * 6, d = big ? 15 + rand() * 25 : 7 + rand() * 4;
          const h = big ? 6 + rand() * 6 : 3.4 * (1 + Math.floor(rand() * 3));
          const u = side * (near + 25 + rand() * 120 + d / 2);
          const [px, pz] = route.point(i, u);
          if (route.clearance(px, pz) > Math.max(w, d) / 2 + 4) {
            const col = big ? [0.78 + rand() * 0.1, 0.80 + rand() * 0.08, 0.80 + rand() * 0.08] : FACADE_COLOURS[Math.floor(rand() * FACADE_COLOURS.length)];
            box(big ? fac : bld, px - ox, pz - oz, 0, w, d, h, route.tx[i], route.tz[i], col, big ? [4, 8] : [3, 3.2], roofs);
          }
        } else if (env2 === 0 && r < 0.8) {
          // field patch
          const u = side * (near + 10 + rand() * 60), [px, pz] = route.point(i, u);
          const w = 30 + rand() * 40, d = 20 + rand() * 30;
          if (route.clearance(px, pz) > Math.max(w, d) / 2) {
            const ax = route.tx[i], az = route.tz[i], bx = -az, bz = ax;
            const cs4 = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([p, qq]) => fieldB.vertex(px - ox + ax * p + bx * qq, -0.12, pz - oz + az * p + bz * qq, 0, 1, 0));
            fieldB.quad(cs4[0], cs4[3], cs4[2], cs4[1]);
          }
        }
      }
    }
    add(bld.build(THREE), mats.building, 'buildings');
    add(fac.build(THREE), mats.factory, 'factories');
    add(roofs.build(THREE), mats.roof, 'roofs');
    add(arcade.build(THREE), mats.arcade, 'arcades');
    add(fieldB.build(THREE), mats.field, 'fields');
    const tm = instanced(trunkGeo, mats.trunk, trunks); if (tm) group.add(tm);
    const cm = instanced(crown, mats.leaves, crowns); if (cm) group.add(cm);
    const cd = instanced(crown, mats.leavesDark, crownsDark); if (cd) group.add(cd);

    // --- signs ------------------------------------------------------------------------------
    for (const sg of signs) {
      if (sg.s < route.s[i0] || sg.s >= route.s[i1]) continue;
      const f = route.frame(sg.s), yaw = Math.atan2(-f.tx, -f.tz);
      const sgn = new THREE.Group();
      if (sg.kind === 'gantry' || sg.kind === 'exit') {
        const a = f.ownA - 0.6, b = f.outer + 0.6, mid = (a + b) / 2, span = b - a;
        for (const u of [a, b]) {
          const [px, pz] = route.point(f.i, u);
          const pole = new THREE.Mesh(cylinder, mats.post); pole.scale.set(2.2, 7.6, 2.2); pole.position.set(px - ox, 0, pz - oz); sgn.add(pole);
        }
        const [mx, mz] = route.point(f.i, mid);
        const beam = new THREE.Mesh(new THREE.BoxGeometry(span, 0.35, 0.35), mats.post);
        beam.position.set(mx - ox, 7.3, mz - oz); beam.rotation.y = yaw + Math.PI / 2; sgn.add(beam);
        const [px, pz] = route.point(f.i, f.ownB - 2.6);
        const panelW = sg.kind === 'exit' ? 4.2 : 5.2, panelH = sg.kind === 'exit' ? 1.6 : 2.6;
        const mat = sg.kind === 'exit'
          ? textSign(THREE, ['出口 ' + sg.lines[0]], { width: 512 })
          : textSign(THREE, sg.lines, { sub: sg.distance });
        const panel = new THREE.Mesh(new THREE.PlaneGeometry(panelW, panelH), mat);
        panel.position.set(px - ox, 7.3 + panelH / 2 - 0.4, pz - oz); panel.rotation.y = yaw; sgn.add(panel);
        // back face
        const back = new THREE.Mesh(new THREE.PlaneGeometry(panelW, panelH), mats.signGreen);
        back.position.copy(panel.position); back.rotation.y = yaw + Math.PI; sgn.add(back);
      } else if (sg.kind === 'street') {
        const u = f.outer + Math.max(0.8, route.cs.sidewalk[f.i] * 0.5);
        const [px, pz] = route.point(f.i, u);
        const pole = new THREE.Mesh(cylinder, mats.post); pole.scale.set(0.8, 3.4, 0.8); pole.position.set(px - ox, 0, pz - oz); sgn.add(pole);
        const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.62), textSign(THREE, [sg.lines[0]], { bg: '#2b5d7a', width: 512 }));
        panel.position.set(px - ox, 3.2, pz - oz); panel.rotation.y = yaw; sgn.add(panel);
      }
      group.add(sgn);
    }
    return group;
  };
}

export function disposeGroup(group) {
  group.traverse(o => {
    if (o.isMesh || o.isInstancedMesh) {
      // shared primitive geometries (cylinder, crown, trunk, lamp head) are kept alive
      if (!o.geometry.userData.shared) o.geometry.dispose();
      if (o.material?.userData?.ownMap) { o.material.map.dispose(); o.material.dispose(); }
    }
  });
}

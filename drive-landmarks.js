// Landmarks along the drive routes (user 2026-12-05: 沿路經過的地標或學校). Positions, footprints and
// names come from OpenStreetMap (routes/source/landmarks-osm.json → route.json `landmarks`, built by
// scripts/build-drive-route.py). The models are generic per kind and are MODEL APPROXIMATIONS:
// school grounds with a track and classroom blocks, temples with a red hall and orange roof,
// churches, hospitals, malls, named high-rises, parks, stations, a flag and monuments. Each gets a
// name sign facing the road; procedural roadside buildings keep out of landmark footprints.
import { addHepingBuilding } from './heping-facades.js';
import { addSheds } from './heping-sheds.js';
import { addCultureCenter } from './drive-culture.js';

const SIGN_COLOURS = {
  school: ['#56705f', '#f4f1ea'], university: ['#4e5f6e', '#f4f1ea'], hospital: ['#f4f1ea', '#9b2d30'], temple: ['#7a2a22', '#e9c46a'],
  church: ['#f4f1ea', '#4e5f6e'], mall: ['#b49c94', '#ffffff'], library: ['#4f6f68', '#f4f1ea'], police: ['#2b5d7a', '#f4f1ea'],
  fire: ['#9b2d30', '#f4f1ea'], civic: ['#5f6b66', '#f4f1ea'], sports: ['#6d7a74', '#f4f1ea'], attraction: ['#6b4f3a', '#f4f1ea'],
  park: ['#6b4f3a', '#f4f1ea'], monument: ['#6b4f3a', '#f4f1ea'], station: ['#2f5f7a', '#ffffff'], tower: ['#5f6b66', '#f4f1ea'], flag: ['#6b4f3a', '#f4f1ea'],
};
const GROUND = { school: 0xc8bfa8, university: 0xbfc3b0, park: 0x8fa478, hospital: 0xc9c6bd, sports: 0xb7ae9f };
const EXTRUDE_COLOUR = {
  hospital: [0.91, 0.9, 0.87], mall: [0.81, 0.76, 0.70], library: [0.78, 0.80, 0.76], police: [0.80, 0.82, 0.84], fire: [0.86, 0.80, 0.76],
  civic: [0.84, 0.82, 0.77], sports: [0.76, 0.78, 0.78], attraction: [0.82, 0.76, 0.66], tower: null, school: [0.9, 0.87, 0.8], university: [0.84, 0.80, 0.74],
};
const TOWER_COLOURS = [[0.86, 0.83, 0.77], [0.78, 0.76, 0.72], [0.74, 0.77, 0.76], [0.88, 0.86, 0.82], [0.70, 0.66, 0.62], [0.80, 0.73, 0.66]];
// Morandi tones for the campus prototypes (routes/campuses.json)
const CAMPUS_COLOURS = [[0.86, 0.83, 0.78], [0.76, 0.70, 0.64], [0.80, 0.79, 0.74], [0.72, 0.74, 0.72], [0.82, 0.76, 0.72]];
const BLOCK_COLOURS = [[0.91, 0.87, 0.80], [0.73, 0.56, 0.47], [0.85, 0.83, 0.78], [0.80, 0.74, 0.66]];
export const MAJOR_KINDS = new Set(['school', 'university', 'hospital', 'mall', 'temple', 'church', 'station', 'sports', 'flag', 'monument', 'library']);

// ---------------------------------------------------------------------------------------------
// Polygon helpers (route frame, metres)
// ---------------------------------------------------------------------------------------------
export function polygonArea(p) { let a = 0; for (let i = 0; i < p.length; i++) { const [x0, z0] = p[i], [x1, z1] = p[(i + 1) % p.length]; a += x0 * z1 - x1 * z0; } return a / 2; }
export function insidePolygon(p, x, z) {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, zi] = p[i], [xj, zj] = p[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
function edgeDistance(p, x, z) {
  let best = Infinity;
  for (let i = 0; i < p.length; i++) {
    const [ax, az] = p[i], [bx, bz] = p[(i + 1) % p.length], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L));
    best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return best;
}
function longestEdge(p) {
  let best = 0, dir = [1, 0];
  for (let i = 0; i < p.length; i++) { const [ax, az] = p[i], [bx, bz] = p[(i + 1) % p.length], L = Math.hypot(bx - ax, bz - az); if (L > best) { best = L; dir = [(bx - ax) / L, (bz - az) / L]; } }
  return dir;
}

// Landmark index on the route: footprints (or a radius around point landmarks) for hit tests.
// Campuses passed on the drive (routes/campuses.json, scripts/fetch-drive-campuses.py) become
// university landmarks of every route that passes within `reach` metres (drive-network.js then
// lets the closest route draw them): outline = grounds, buildings = OSM footprints.
export function addCampusLandmarks(data, campuses, reach = 1400) {
  const S = data.samples, n = S.x.length, out = [];
  for (const c of campuses || []) {
    let best = Infinity, bi = 0;
    for (let i = 0; i < n; i += 2) for (const [x, z] of c.outline) { const d = Math.hypot(S.x[i] - x, S.z[i] - z); if (d < best) { best = d; bi = i; } }
    if (best > reach) continue;
    const cx = c.outline.reduce((a, p) => a + p[0], 0) / c.outline.length, cz = c.outline.reduce((a, p) => a + p[1], 0) / c.outline.length;
    const j = Math.min(n - 1, bi + 1), k = j - 1, tx = S.x[j] - S.x[k], tz = S.z[j] - S.z[k];
    const side = Math.sign((cx - S.x[bi]) * -tz + (cz - S.z[bi]) * tx) || 1;
    let sb = 0; for (let i = 1; i <= bi; i++) sb += Math.hypot(S.x[i] - S.x[i - 1], S.z[i] - S.z[i - 1]);
    out.push({ id: 'campus:' + c.id, name: c.name, label: c.label, kind: 'university', s: sb, side, dist: Math.round(best), levels: 0, poly: c.outline, buildings: c.buildings, grounds: c.grounds, gate: c.gate, gateAt: c.gateAt, sheds: c.sheds });
  }
  // the single landmarks of the campus and of its buildings (OSM way ids) are part of it now
  const own = new Set(out.flatMap(o => o.buildings.filter(b => b.osm).map(b => 'w' + b.osm)));
  data.landmarks = [...(data.landmarks || []).filter(l => !own.has(l.id) && !out.some(o => l.name === o.name)), ...out];
  return out.length;
}

// The Heping campus itself (campuses/heping/campus.json, the data of heping.html; user 2026-12-22: its
// buildings did not line up): moved into the drive frame by the gate link offset (campus-link.js), so
// what is seen from the road is what the campus page shows. Returns an addCampusLandmarks entry.
export function hepingCampus(data, offset) {
  const p2 = ([x, z]) => [x - offset[0], z - offset[1]], ring = r => r.map(p2), rings = l => (l || []).map(ring);
  return {
    id: 'heping', sheds: (data.sheds || []).map(s => ({ ...s, ring: ring(s.ring) })), name: '國立高雄師範大學和平校區', label: '高師大和平校區', outline: ring(data.boundary), gate: false,
    grounds: {
      ground: rings(data.ground), track: rings(data.track), road: rings(data.road), paths: rings(data.paths),
      courts: (data.courts || []).map(c => ({ sport: c.sport, poly: ring(c.ring) })),
    },
    buildings: data.buildings.map((b, k) => ({
      id: b.osm || k, osm: b.osm, name: b.name, levels: b.levels || 1, height: b.height, color: b.color, poly: ring(b.ring),
      tiers: (b.tiers?.length ? b.tiers : [{ y0: 0, y1: b.height, ring: b.ring }]).map(t => ({ y0: t.y0, y1: t.y1, color: t.color, poly: ring(t.ring), holes: rings(t.holes) })),
      facade: b.facade ? { b, offset } : null,   // the campus page's own walls and windows (heping-facades.js)
    })),
  };
}

export function indexLandmarks(route) {
  const list = (route.data.landmarks || []).map(l => {
    if (l.kind === 'station' && l.at && route.clearance) l = { ...l, at: stationSpot(route, l) };
    const pts = l.poly || [l.at], pad = l.poly ? 0 : 16;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const c = l.poly ? [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length] : l.at;
    return { ...l, i: route.indexAt(l.s), box: [x0 - pad, x1 + pad, z0 - pad, z1 + pad], centre: c, area: l.poly ? Math.abs(polygonArea(l.poly)) : 0 };
  });
  // inside a footprint (or within `pad` of it / of a point landmark)
  function hit(x, z, pad = 0, except = null) {
    for (const l of list) {
      if (l === except || x < l.box[0] - pad || x > l.box[1] + pad || z < l.box[2] - pad || z > l.box[3] + pad) continue;
      if (!l.poly) { if (Math.hypot(x - l.at[0], z - l.at[1]) < 16 + pad) return l; continue; }
      if (insidePolygon(l.poly, x, z) || (pad > 0 && edgeDistance(l.poly, x, z) < pad)) return l;
    }
    return null;
  }
  // View gaps: major landmarks set back from the road get a ~18 m opening in the procedural
  // street frontage, from the kerb to the landmark, plus a brown guide sign at the kerb.
  for (const l of list) {
    if (!MAJOR_KINDS.has(l.kind) || l.dist < 30) continue;
    const f = route.frame(l.s), u = l.side * (f.outer + f.sidewalk + 0.5);
    const a = [f.x - f.tz * u, f.z + f.tx * u];
    let b = l.centre;
    if (l.poly) b = l.poly.reduce((best, p) => Math.hypot(p[0] - a[0], p[1] - a[1]) < Math.hypot(best[0] - a[0], best[1] - a[1]) ? p : best, l.poly[0]);
    l.view = { a, b, box: [Math.min(a[0], b[0]) - 12, Math.max(a[0], b[0]) + 12, Math.min(a[1], b[1]) - 12, Math.max(a[1], b[1]) + 12] };
  }
  function viewHit(x, z, pad = 0) {
    for (const l of list) {
      const v = l.view; if (!v || x < v.box[0] - pad || x > v.box[1] + pad || z < v.box[2] - pad || z > v.box[3] + pad) continue;
      const dx = v.b[0] - v.a[0], dz = v.b[1] - v.a[1], L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - v.a[0]) * dx + (z - v.a[1]) * dz) / L));
      if (Math.hypot(v.a[0] + dx * t - x, v.a[1] + dz * t - z) < 9 + pad) return l;
    }
    return null;
  }
  // the strip between the road and a campus drawn from its own data is pavement and street trees
  // (和平校區, NLSC 2024 orthophoto): no procedural street houses there
  function campusFront(x, z, depth = 14) {
    return list.some(l => l.grounds && x > l.box[0] - depth && x < l.box[1] + depth && z > l.box[2] - depth && z < l.box[3] + depth && edgeDistance(l.poly, x, z) < depth);
  }
  return { list, hit, viewHit, campusFront };
}

// ---------------------------------------------------------------------------------------------
// Builder
// ---------------------------------------------------------------------------------------------
function signTexture(THREE, text, [bg, fg], vertical = false) {
  const c = document.createElement('canvas');
  c.width = vertical ? 160 : 1024; c.height = vertical ? 640 : 200;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(10, 10, c.width - 20, c.height - 20);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  const font = px => `bold ${px}px "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif`;
  if (vertical) {
    const chars = [...text].slice(0, 6), px = Math.min(110, Math.floor(560 / chars.length));
    g.font = font(px);
    chars.forEach((ch, k) => g.fillText(ch, c.width / 2, 40 + px / 2 + k * px));
  } else {
    let px = 110; g.font = font(px);
    while (px > 40 && g.measureText(text).width > c.width - 70) { px -= 4; g.font = font(px); }
    g.fillText(text, c.width / 2, c.height / 2 + 4, c.width - 60);
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const m = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }); m.userData.ownMap = true;
  return m;
}

function flagTexture(THREE) {
  const c = document.createElement('canvas'); c.width = 192; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#c4302b'; g.fillRect(0, 0, 192, 128);
  g.fillStyle = '#1f3d8a'; g.fillRect(0, 0, 96, 64);
  g.fillStyle = '#ffffff'; g.beginPath();
  for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12, r = k % 2 ? 13 : 24; g.lineTo(48 + Math.sin(a) * r, 32 - Math.cos(a) * r); }
  g.fill(); g.fillStyle = '#1f3d8a'; g.beginPath(); g.arc(48, 32, 11, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(48, 32, 9, 0, Math.PI * 2); g.fill();
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }); m.userData.ownMap = true;
  return m;
}

// A station's map point is often the middle of an underground station, on a road or in a cross street:
// its entrance stands beside our road at the nearest corner clear of both (model approximation).
export function stationSpot(route, l) {
  const [px, pz] = l.at, p = route.project(px, pz, l.s);
  for (let k = 0; k <= 80; k++) {
    const f = route.frame(p.s + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 2), side = Math.abs(p.u) < 1 ? l.side : Math.sign(p.u);
    const u = side > 0 ? Math.max(p.u, f.outer + 8) : Math.min(p.u, f.left - 8), x = f.x - f.tz * u, z = f.z + f.tx * u;
    if ([-4.5, 0, 4.5].every(w => route.clearance(x + f.tx * w, z + f.tz * w) > 3)) return [x, z];
  }
  return [px, pz];
}

export function createLandmarkBuilder(THREE, route, mats) {
  const L = route.landmarks.filter(l => !l.foreign);   // drive-network.js: drawn by the route passing closest
  const unit = new THREE.BoxGeometry(1, 1, 1); unit.translate(0, 0.5, 0);
  const cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 10); cyl.translate(0, 0.5, 0);
  const crown = new THREE.IcosahedronGeometry(1, 0);
  const gable = (() => { // unit gable prism: width 1 (x), depth 1 (z), height 1, ridge along x
    const g = new THREE.BufferGeometry(), v = [-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 1, 0, -0.5, 1, 0, -0.5, 0, 0.5, 0.5, 0, 0.5];
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setIndex([0, 3, 2, 0, 2, 1, 4, 5, 2, 4, 2, 3, 0, 4, 3, 1, 2, 5]); g.computeVertexNormals(); return g;
  })();
  const disc = new THREE.CircleGeometry(1, 40); disc.rotateX(-Math.PI / 2);
  const ring = new THREE.RingGeometry(0.84, 1, 48); ring.rotateX(-Math.PI / 2);
  for (const g of [unit, cyl, crown, gable, disc, ring]) g.userData.shared = true;
  const M = {
    temple: new THREE.MeshLambertMaterial({ color: 0x9b3b30 }), roof: new THREE.MeshLambertMaterial({ color: 0xc7793a, side: THREE.DoubleSide }),
    stone: new THREE.MeshLambertMaterial({ color: 0xb9b2a6 }), dark: new THREE.MeshLambertMaterial({ color: 0x3e4245 }),
    white: new THREE.MeshLambertMaterial({ color: 0xeeeae2 }), slate: new THREE.MeshLambertMaterial({ color: 0x8e8f8c, side: THREE.DoubleSide }),
    track: new THREE.MeshLambertMaterial({ color: 0xa86e5a, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    infield: new THREE.MeshLambertMaterial({ color: 0x8fa478, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    glass: new THREE.MeshLambertMaterial({ color: 0x9fb4bd, transparent: true, opacity: 0.6 }),
    fence: new THREE.MeshLambertMaterial({ color: 0xd8d2c6 }), gold: new THREE.MeshLambertMaterial({ color: 0xd9b54a }),
    cross: new THREE.MeshBasicMaterial({ color: 0xc4302b }), pole: mats.post, trunk: mats.trunk, leaves: mats.leaves, leavesDark: mats.leavesDark,
  };
  const ground = {};
  for (const [k, c] of Object.entries(GROUND)) ground[k] = new THREE.MeshLambertMaterial({ color: c, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const roofMats = new Map();   // shared per colour (kept for the session, like the other materials)
  const byChunk = new Map();
  for (const l of L) { const c = Math.floor(l.i / 100); if (!byChunk.has(c)) byChunk.set(c, []); byChunk.get(c).push(l); }

  const mesh = (geo, mat, x, y, z, sx, sy, sz, parent, yaw = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.y = yaw; parent.add(m); return m; };
  // Direction from a point towards the road (unit), and the yaw that makes local -z face it.
  function toRoad(l, x, z) {
    const f = route.frame(l.s), u = (x - f.x) * -f.tz + (z - f.z) * f.tx, s = Math.sign(u) || l.side;
    return [f.tz * s, -f.tx * s];
  }
  const yawFacing = ([dx, dz]) => Math.atan2(-dx, -dz);
  // Move a point away from the road until it keeps `need` metres of clearance.
  function clearOf(l, x, z, need) {
    const [dx, dz] = toRoad(l, x, z);
    for (let k = 0; k < 40 && route.clearance(x, z) < need; k++) { x -= dx * 2; z -= dz * 2; }
    return [x, z];
  }
  function sign(group, l, x, z, w, h, y, ox, oz, yaw) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), signTexture(THREE, l.kind === 'station' ? stationLabel(l) : l.name, SIGN_COLOURS[l.kind] || SIGN_COLOURS.civic));
    p.position.set(x - ox, y, z - oz); p.rotation.y = yaw; group.add(p); return p;
  }
  function flatPolygon(poly, y, mat, ox, oz, group, holes = []) {
    let contour = poly.map(([x, z]) => new THREE.Vector2(x - ox, z - oz));
    if (THREE.ShapeUtils.isClockWise(contour)) contour.reverse();
    const inner = holes.map(h => { const r = h.map(([x, z]) => new THREE.Vector2(x - ox, z - oz)); return THREE.ShapeUtils.isClockWise(r) ? r : r.reverse(); });
    const tris = THREE.ShapeUtils.triangulateShape(contour, inner);
    contour = contour.concat(...inner);
    const pos = [];
    for (const t of tris) for (const k of [t[0], t[2], t[1]]) pos.push(contour[k].x, y, contour[k].y);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); group.add(m); return m;
  }
  function extrude(poly, y0, h, colour, ox, oz, group, holes = []) {
    const pos = [], nor = [], uv = [], col = [], idx = [];
    for (const [ring, hole] of [[poly, false], ...holes.map(r => [r, true])]) walls(ring, (polygonArea(ring) > 0) !== hole);   // courtyards face inwards
    function walls(poly, ccw) { for (let i = 0; i < poly.length; i++) {
      const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % poly.length], len = Math.hypot(bx - ax, bz - az);
      if (len < 0.05) continue;
      let nx = (bz - az) / len, nz = -(bx - ax) / len; if (!ccw) { nx = -nx; nz = -nz; }
      const b = pos.length / 3;
      for (const [x, yy, z, u, v] of [[ax, y0, az, 0, 0], [bx, y0, bz, len / 3, 0], [bx, y0 + h, bz, len / 3, h / 3.2], [ax, y0 + h, az, 0, h / 3.2]]) {
        pos.push(x - ox, yy, z - oz); nor.push(nx, 0, nz); uv.push(u, v); col.push(...colour);
      }
      if (ccw) idx.push(b, b + 3, b + 2, b, b + 2, b + 1); else idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    } }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    group.add(new THREE.Mesh(g, mats.building));
    const key = colour.map(v => v.toFixed(3)).join();
    if (!roofMats.has(key)) roofMats.set(key, new THREE.MeshLambertMaterial({ color: new THREE.Color(colour[0] * 0.8, colour[1] * 0.8, colour[2] * 0.8) }));
    flatPolygon(poly, y0 + h, roofMats.get(key), ox, oz, group, holes);
  }
  const roadSafe = (poly, need = 0.5) => poly.every(([x, z]) => route.clearance(x, z) > need);
  const nearestEdgePoint = poly => {
    let best = Infinity, bp = poly[0];
    for (let i = 0; i < poly.length; i++) {
      const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % poly.length];
      for (let t = 0; t <= 1; t += 0.1) { const x = ax + (bx - ax) * t, z = az + (bz - az) * t, c = route.clearance(x, z); if (c > 1 && c < best) { best = c; bp = [x, z]; } }
    }
    return bp;
  };

  // --- kinds ------------------------------------------------------------------------------------
  // Campus with its OSM building footprints (routes/campuses.json, user 2026-12-12): each footprint
  // is extruded at its own terrain height (levels from OSM, else a model default); facades are
  // model approximations. The grounds stay on the shared terrain where it is not level.
  // Heping: same level ground, colours and stepped volumes as heping.js (which draws them at y = 0)
  const groundMats = new Map(), groundMat = c => groundMats.get(c) || groundMats.set(c, new THREE.MeshLambertMaterial({ color: c })).get(c);
  function campusGrounds(group, g, ox, oz) {
    const sheet = (tris, colour, y) => {
      const pos = [], nor = [];
      for (const [a, b, c] of tris) {
        const up = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0;
        for (const [x, z] of up ? [a, b, c] : [a, c, b]) { pos.push(x - ox, y, z - oz); nor.push(0, 1, 0); }
      }
      if (!pos.length) return;
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      group.add(new THREE.Mesh(geo, groundMat(colour)));
    };
    sheet(g.ground, '#97b887', 0); sheet(g.track, '#b36a56', 0); sheet(g.road, '#62696a', 0); sheet(g.paths, '#ded8c7', 0);
    for (const c of g.courts) flatPolygon(c.poly, 0.03, groundMat(c.sport === 'swimming' ? '#4cabc4' : c.sport === 'soccer' ? '#649d6d' : '#b58169'), ox, oz, group);
  }
  const hepingMats = new Map();
  const hepingMat = c => hepingMats.get(c) || hepingMats.set(c, new THREE.MeshLambertMaterial({ color: c })).get(c);
  function tieredBuilding(group, l, b, ox, oz) {
    if (b.facade) addHepingBuilding(THREE, group, b.facade.b, { material: hepingMat, offset: [b.facade.offset[0] + ox, b.facade.offset[1] + oz] });
    else for (const t of b.tiers) {
      const c = new THREE.Color(t.color || b.color);
      extrude(t.poly, t.y0, t.y1 - t.y0, [c.r, c.g, c.b], ox, oz, group, t.holes);
    }
    if (!b.name || Math.abs(polygonArea(b.poly)) < 300) return;
    const [fx, fz] = nearestEdgePoint(b.poly), dir = toRoad(l, fx, fz);
    sign(group, { ...l, name: b.name }, fx + dir[0] * 0.3, fz + dir[1] * 0.3, Math.min(12, 2 + b.name.length * 1.05), 1.5, Math.min(b.height - 1.2, 5.5), ox, oz, yawFacing(dir) + Math.PI);
  }
  function footprintCampus(group, l, ox, oz) {
    const base = group.position.y, H = (x, z) => (route.terrain ? route.terrain.heightAt(x, z) : base) - base;
    const hs = l.poly.map(([x, z]) => H(x, z)), lo = Math.min(...hs), hi = Math.max(...hs);
    if (hi - lo < 1.5) flatPolygon(l.poly, (lo + hi) / 2 - 0.05, ground[l.kind], ox, oz, group);
    for (let i = 0; i < l.poly.length; i++) {
      const [ax, az] = l.poly[i], [bx, bz] = l.poly[(i + 1) % l.poly.length], len = Math.hypot(bx - ax, bz - az);
      if (len < 1) continue;
      const k = Math.max(1, Math.ceil(len / 6)), yaw = Math.atan2(bx - ax, bz - az);
      for (let q = 0; q < k; q++) {   // short pieces that follow the slope
        const [px, pz] = [ax + (bx - ax) * q / k, az + (bz - az) * q / k], [qx, qz] = [ax + (bx - ax) * (q + 1) / k, az + (bz - az) * (q + 1) / k];
        if (route.clearance((px + qx) / 2, (pz + qz) / 2) < 1.5 || route.clearance(px, pz) < 1 || route.clearance(qx, qz) < 1) continue;
        const y = Math.min(H(px, pz), H(qx, qz)) - 0.3, top = Math.max(H(px, pz), H(qx, qz)) + 1.1;
        mesh(unit, M.fence, (px + qx) / 2 - ox, y, (pz + qz) / 2 - oz, 0.25, top - y, len / k, group, yaw);
      }
    }
    if (l.grounds) campusGrounds(group, l.grounds, ox, oz);
    if (l.sheds) addSheds(THREE, group, l.sheds, { ox, oz });
    let named = 0;
    for (const b of l.buildings) {
      if (b.tiers) { tieredBuilding(group, l, b, ox, oz); continue; }
      const poly = b.poly; if (!roadSafe(poly, 0.3)) continue;
      const bh = poly.map(([x, z]) => H(x, z)), y0 = Math.min(...bh) - 0.6, y1 = Math.max(...bh);
      const col = CAMPUS_COLOURS[Math.abs(b.id) % CAMPUS_COLOURS.length], h = b.levels * 3.6 + (y1 - y0);
      extrude(poly, y0, h, col, ox, oz, group);
      if (b.name && named < 14 && Math.abs(polygonArea(poly)) > 300) {
        named++;
        const [fx, fz] = nearestEdgePoint(poly), dir = toRoad(l, fx, fz), yaw = yawFacing(dir);
        sign(group, { ...l, name: b.name }, fx + dir[0] * 0.3, fz + dir[1] * 0.3, Math.min(12, 2 + b.name.length * 1.05), 1.5, y0 + Math.min(h - 1.2, 5.5), ox, oz, yaw + Math.PI);
      }
    }
    if (l.gate === false) return;   // the route ends in the campus gate itself
    const [gx0, gz0] = l.gateAt || nearestEdgePoint(l.poly), [gx, gz] = clearOf(l, gx0, gz0, 2.5), dir = toRoad(l, gx, gz);
    const g = new THREE.Group(); g.position.set(gx - ox, H(gx, gz), gz - oz); g.rotation.y = yawFacing(dir); group.add(g);
    mesh(unit, M.stone, -3.6, -0.5, 0, 0.8, 3.1, 0.8, g); mesh(unit, M.stone, 3.6, -0.5, 0, 0.8, 3.1, 0.8, g);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.25), signTexture(THREE, l.label || l.name, SIGN_COLOURS[l.kind]));
    plate.position.set(0, 2.1, -0.42); plate.rotation.y = Math.PI; g.add(plate);
    const back = plate.clone(); back.position.z = 0.42; back.rotation.y = 0; g.add(back);
    mesh(unit, M.dark, 0, 1.45, 0, 7.4, 0.12, 0.6, g);
  }
  function campus(group, l, ox, oz, rand, other) {
    if (l.buildings) return footprintCampus(group, l, ox, oz);
    const poly = l.poly, uni = l.kind === 'university';
    flatPolygon(poly, -0.05, ground[l.kind], ox, oz, group);
    // low perimeter wall (skipped where the drawn road is close)
    for (let i = 0; i < poly.length; i++) {
      const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % poly.length], len = Math.hypot(bx - ax, bz - az);
      if (len < 1 || route.clearance((ax + bx) / 2, (az + bz) / 2) < 1.5 || route.clearance(ax, az) < 1 || route.clearance(bx, bz) < 1) continue;
      mesh(unit, M.fence, (ax + bx) / 2 - ox, 0, (az + bz) / 2 - oz, 0.25, 1.1, len, group, Math.atan2(bx - ax, bz - az));
    }
    const [ex, ez] = longestEdge(poly), yawEdge = Math.atan2(ex, ez);
    // inner points (grid), best = largest distance to the edge
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const cand = [];
    for (let x = x0 + 6; x < x1; x += 10) for (let z = z0 + 6; z < z1; z += 10) {
      if (!insidePolygon(poly, x, z)) continue;
      const e = edgeDistance(poly, x, z), c = route.clearance(x, z);
      if (c > 6 && !other(x, z)) cand.push({ x, z, e, c });
    }
    let track = null;
    if (l.area > 11000 && cand.length) {
      const best = cand.reduce((a, b) => b.e > a.e ? b : a);
      const a = Math.min(58, best.e * 1.6), b = Math.min(a * 0.55, best.e * 0.9);
      if (b > 16) {
        track = { x: best.x, z: best.z, a, b };
        const t = mesh(ring, M.track, best.x - ox, 0.0, best.z - oz, b, 1, a, group, yawEdge);
        mesh(disc, M.infield, best.x - ox, 0.01, best.z - oz, b * 0.84, 1, a * 0.84, group, yawEdge);
        t.renderOrder = 1;
      }
    }
    const inTrack = (x, z, pad) => track && Math.hypot((x - track.x), (z - track.z)) < track.a + pad;
    const nBlocks = Math.max(1, Math.min(uni ? 6 : 4, Math.round(l.area / (uni ? 5000 : 4500))));
    const placed = [];
    const floors = l.levels || (uni ? 6 : 4);
    for (const p of cand.sort((a, b) => b.e - a.e)) {
      if (placed.length >= nBlocks) break;
      if (p.e < 9 || inTrack(p.x, p.z, 16) || placed.some(q => Math.hypot(q.x - p.x, q.z - p.z) < 34)) continue;
      let len = uni ? 48 : 42; const dep = 12;
      const corners = len => [[-len / 2, -dep / 2], [len / 2, -dep / 2], [len / 2, dep / 2], [-len / 2, dep / 2]].map(([a, b]) => [p.x + ex * a - ez * b, p.z + ez * a + ex * b]);
      while (len > 18 && !corners(len).every(([x, z]) => insidePolygon(poly, x, z) && route.clearance(x, z) > 4 && !other(x, z) && !inTrack(x, z, 4))) len -= 6;
      if (len <= 18) continue;
      placed.push(p);
      const col = BLOCK_COLOURS[Math.floor(rand() * BLOCK_COLOURS.length)];
      extrude(corners(len), 0, floors * 3.4, col, ox, oz, group);
    }
    // gate: two pillars and the name plate where the grounds come closest to the road
    const [gx0, gz0] = nearestEdgePoint(poly), [gx, gz] = clearOf(l, gx0, gz0, 2.5), dir = toRoad(l, gx, gz), yaw = yawFacing(dir);
    const g = new THREE.Group(); g.position.set(gx - ox, 0, gz - oz); g.rotation.y = yaw; group.add(g);
    mesh(unit, M.stone, -3.6, 0, 0, 0.8, 2.6, 0.8, g); mesh(unit, M.stone, 3.6, 0, 0, 0.8, 2.6, 0.8, g);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.25), signTexture(THREE, l.name, SIGN_COLOURS[l.kind]));
    plate.position.set(0, 2.1, -0.42); plate.rotation.y = Math.PI; g.add(plate);
    const back = plate.clone(); back.position.z = 0.42; back.rotation.y = 0; g.add(back);
    mesh(unit, M.dark, 0, 1.45, 0, 7.4, 0.12, 0.6, g);
    // flagpole inside the gate
    const [fx, fz] = [gx - dir[0] * 8, gz - dir[1] * 8];
    if (insidePolygon(poly, fx, fz)) mesh(cyl, M.pole, fx - ox, 0, fz - oz, 0.16, 10, 0.16, group);
  }
  function temple(group, l, ox, oz) {
    let [x, z] = l.poly ? [l.poly.reduce((a, p) => a + p[0], 0) / l.poly.length, l.poly.reduce((a, p) => a + p[1], 0) / l.poly.length] : l.at;
    [x, z] = clearOf(l, x, z, 10);
    const s = l.poly ? Math.max(0.9, Math.min(1.6, Math.sqrt(l.area) / 14)) : 1;
    const g = new THREE.Group(); g.position.set(x - ox, 0, z - oz); g.rotation.y = yawFacing(toRoad(l, x, z)); g.scale.setScalar(s); group.add(g);
    mesh(unit, M.stone, 0, 0, 0, 15, 0.45, 13, g);                       // platform
    mesh(unit, M.temple, 0, 0.45, 0.8, 10, 4.2, 7, g);                   // hall
    mesh(unit, M.roof, 0, 4.65, 0.8, 12.4, 0.35, 9.2, g);                // eave
    mesh(gable, M.roof, 0, 5.0, 0.8, 11.6, 2.2, 8.6, g);                 // roof
    mesh(unit, M.roof, 0, 7.15, 0.8, 9.6, 0.3, 0.45, g);                 // ridge
    for (const sx of [-1, 1]) { const tip = mesh(unit, M.roof, sx * 5.1, 7.1, 0.8, 1.3, 0.3, 0.4, g); tip.rotation.z = sx * 0.45; }   // swallowtail ends
    mesh(unit, M.gold, 0, 7.45, 0.8, 0.5, 0.7, 0.5, g);                  // ridge ornament
    for (const px of [-3.8, -1.3, 1.3, 3.8]) mesh(cyl, M.temple, px, 0.45, -3.4, 0.5, 4.2, 0.5, g);
    mesh(unit, M.dark, 0, 0.45, -2.68, 2.4, 2.9, 0.1, g);                // doorway
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.95), signTexture(THREE, l.name, SIGN_COLOURS.temple));
    plate.position.set(0, 3.85, -2.75); plate.rotation.y = Math.PI; g.add(plate);
    // incense burner in front
    mesh(cyl, M.dark, 0, 0.45, -6, 1.1, 1.2, 1.1, g);
  }
  function church(group, l, ox, oz) {
    let [x, z] = l.poly ? l.centre : l.at; [x, z] = clearOf(l, x, z, 10);
    const g = new THREE.Group(); g.position.set(x - ox, 0, z - oz); g.rotation.y = yawFacing(toRoad(l, x, z)); group.add(g);
    mesh(unit, M.white, 0, 0, 2, 11, 6.5, 18, g);
    const roof = mesh(gable, M.slate, 0, 6.5, 2, 18.6, 3.6, 11.6, g); roof.rotation.y = Math.PI / 2;
    mesh(unit, M.white, 0, 0, -8.5, 4, 13, 4, g);
    mesh(unit, M.slate, 0, 13, -8.5, 4.4, 0.5, 4.4, g);
    mesh(unit, M.white, 0, 13.5, -8.5, 0.35, 3.4, 0.35, g); mesh(unit, M.white, 0, 15.6, -8.5, 1.8, 0.35, 0.35, g);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.0), signTexture(THREE, l.name, SIGN_COLOURS.church));
    plate.position.set(0, 3.2, -10.55); plate.rotation.y = Math.PI; g.add(plate);
  }
  function building(group, l, ox, oz, rand) {
    const h = Math.max(1, l.levels) * (l.kind === 'tower' ? 3.1 : 3.6);
    let front = null;
    // A footprint that reaches the modelled road (OSM kerb vs. model lane widths) is shrunk
    // toward its centre until it clears; failing that the point model below is used.
    let poly = l.poly && l.area > 60 ? l.poly : null;
    if (poly && !roadSafe(poly, 0.3)) {
      const [cx, cz] = l.centre; poly = null;
      for (const k of [0.92, 0.84, 0.76, 0.68, 0.6]) {
        const q = l.poly.map(([x, z]) => [cx + (x - cx) * k, cz + (z - cz) * k]);
        if (roadSafe(q, 0.3)) { poly = q; break; }
      }
    }
    if (poly) {
      const col = EXTRUDE_COLOUR[l.kind] || TOWER_COLOURS[Math.floor(rand() * TOWER_COLOURS.length)];
      if (GROUND[l.kind] && l.area > 4000) flatPolygon(poly, -0.05, ground[l.kind], ox, oz, group);
      const sports = l.kind === 'sports' && l.area > 4000;
      extrude(poly, 0, sports ? 9 : h, col, ox, oz, group);
      front = nearestEdgePoint(poly);
      if (l.kind !== 'tower') {
        const dir = toRoad(l, front[0], front[1]), yaw = yawFacing(dir);
        const [px, pz] = [front[0] + dir[0] * 0.3, front[1] + dir[1] * 0.3];
        const top = sports ? 9 : h;
        sign(group, l, px, pz, Math.min(14, 2.2 + l.name.length * 1.05), 1.7, l.kind === 'mall' ? top - 2 : Math.min(top - 1.2, 6), ox, oz, yaw + Math.PI);
        if (l.kind === 'hospital') {
          const [cx, cz] = l.centre, cr = new THREE.Group(); cr.position.set(cx - ox, h + 0.2, cz - oz); group.add(cr);
          mesh(unit, M.cross, 0, 0, 0, 6, 0.3, 1.8, cr); mesh(unit, M.cross, 0, 0, 0, 1.8, 0.3, 6, cr);
        }
      }
      return;
    }
    // point landmark: a small building facing the road
    let [x, z] = l.at || l.centre; [x, z] = clearOf(l, x, z, 9);
    const dir = toRoad(l, x, z), yaw = yawFacing(dir), w = l.kind === 'hospital' ? 26 : 14, d = l.kind === 'hospital' ? 16 : 11;
    const corners = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([a, b]) => [x + Math.cos(yaw) * a + Math.sin(yaw) * b, z - Math.sin(yaw) * a + Math.cos(yaw) * b]);
    extrude(corners, 0, h, EXTRUDE_COLOUR[l.kind] || [0.84, 0.82, 0.77], ox, oz, group);
    sign(group, l, x + dir[0] * (d / 2 + 0.1), z + dir[1] * (d / 2 + 0.1), Math.min(12, 2 + l.name.length * 1.0), 1.5, Math.min(h - 1.2, 4.2), ox, oz, yaw + Math.PI);
  }
  function park(group, l, ox, oz, rand, other) {
    if (!l.poly) return monument(group, l, ox, oz);
    flatPolygon(l.poly, -0.05, ground.park, ox, oz, group);
    const [x0, x1, z0, z1] = l.box;
    let trees = 0;
    for (let x = x0 + 4; x < x1 && trees < 60; x += 11) for (let z = z0 + 4; z < z1 && trees < 60; z += 11) {
      const px = x + (rand() - 0.5) * 6, pz = z + (rand() - 0.5) * 6;
      if (!insidePolygon(l.poly, px, pz) || route.clearance(px, pz) < 3 || other(px, pz)) continue;
      const sc = 0.8 + rand() * 0.6; trees++;
      mesh(cyl, M.trunk, px - ox, 0, pz - oz, 0.32 * sc, 2.4 * sc, 0.32 * sc, group);
      const c = mesh(crown, rand() < 0.5 ? M.leaves : M.leavesDark, px - ox, 2.4 * sc + 1.6 * sc, pz - oz, 2.4 * sc, 2.0 * sc, 2.4 * sc, group); c.rotation.y = rand() * 6;
    }
    const [sx0, sz0] = nearestEdgePoint(l.poly), [sx, sz] = clearOf(l, sx0, sz0, 2), yaw = yawFacing(toRoad(l, sx, sz));
    const g = new THREE.Group(); g.position.set(sx - ox, 0, sz - oz); g.rotation.y = yaw; group.add(g);
    mesh(unit, M.stone, 0, 0, 0, Math.min(7, 1.6 + l.name.length * 0.7), 1.3, 0.8, g);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(6.6, 1.4 + l.name.length * 0.65), 0.8), signTexture(THREE, l.name, SIGN_COLOURS.park));
    plate.position.set(0, 0.68, -0.42); plate.rotation.y = Math.PI; g.add(plate);
  }
  function stationLabel(l) {
    const pre = l.station === 'subway' ? '捷運' : l.station === 'light_rail' ? '輕軌' : l.station === 'train' ? '台鐵' : '';
    return pre + l.name + (l.name.endsWith('站') ? '' : '站');
  }
  function station(group, l, ox, oz) {
    const [x, z] = l.at || l.centre;
    const dir = toRoad(l, x, z), g = new THREE.Group(); g.position.set(x - ox, 0, z - oz); g.rotation.y = yawFacing(dir); group.add(g);
    mesh(unit, M.stone, 0, 0, 0, 9, 0.2, 5, g);
    mesh(unit, M.glass, 0, 0.2, 0.4, 7, 2.8, 3.4, g);
    mesh(unit, M.dark, 0, 3.0, 0.2, 8.6, 0.3, 4.6, g);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(6, 0.9), signTexture(THREE, stationLabel(l), SIGN_COLOURS.station));
    plate.position.set(0, 3.75, -2.1); plate.rotation.y = Math.PI; g.add(plate);
    mesh(unit, M.dark, 0, 3.3, -2.05, 6.2, 0.9, 0.1, g);
  }
  function flag(group, l, ox, oz) {
    let [x, z] = l.at || l.centre; [x, z] = clearOf(l, x, z, 4);
    const dir = toRoad(l, x, z), g = new THREE.Group(); g.position.set(x - ox, 0, z - oz); g.rotation.y = yawFacing(dir); group.add(g);
    mesh(unit, M.stone, 0, 0, 0, 2.4, 0.6, 2.4, g);
    mesh(cyl, M.white, 0, 0.6, 0, 0.18, 14, 0.18, g);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.8), flagTexture(THREE)); f.position.set(2.2, 13, 0); g.add(f);
  }
  function monument(group, l, ox, oz) {
    let [x, z] = l.at || l.centre; [x, z] = clearOf(l, x, z, 3);
    const dir = toRoad(l, x, z), g = new THREE.Group(); g.position.set(x - ox, 0, z - oz); g.rotation.y = yawFacing(dir); group.add(g);
    const statue = /像$/.test(l.name);
    if (statue) { mesh(unit, M.stone, 0, 0, 0, 2.2, 1.8, 2.2, g); mesh(cyl, M.dark, 0, 1.8, 0, 0.8, 2.2, 0.8, g); const hd = mesh(crown, M.dark, 0, 4.3, 0, 0.42, 0.42, 0.42, g); hd.rotation.y = 0.5; }
    else mesh(unit, M.stone, 0, 0, 0, Math.min(6, 1.6 + l.name.length * 0.7), 1.3, 0.8, g);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(5.6, 1.4 + l.name.length * 0.65), 0.8), signTexture(THREE, l.name, SIGN_COLOURS.monument));
    plate.position.set(0, statue ? 1.0 : 0.68, statue ? -1.12 : -0.42); plate.rotation.y = Math.PI; g.add(plate);
  }

  // Brown guide sign at the kerb for landmarks set back from the road.
  function guideSign(group, l, ox, oz) {
    const f = route.frame(l.s), u = l.side * (f.outer + Math.max(0.8, f.sidewalk * 0.6));
    const x = f.x - f.tz * u, z = f.z + f.tx * u, yaw = yawFacing([f.tz * l.side, -f.tx * l.side]);
    const g = new THREE.Group(); g.position.set(x - ox, f.y, z - oz); g.rotation.y = yaw; group.add(g);
    const w = Math.min(5.2, 1.4 + l.name.length * 0.42);
    mesh(cyl, M.pole, -w / 2 + 0.2, 0, 0, 0.12, 3.4, 0.12, g); mesh(cyl, M.pole, w / 2 - 0.2, 0, 0, 0.12, 3.4, 0.12, g);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.75), signTexture(THREE, l.name, SIGN_COLOURS.attraction));
    plate.position.set(0, 2.9, -0.05); plate.rotation.y = Math.PI; g.add(plate);
  }

  function addSignatureAccent(g, l, ox, oz) {
    if (l.kind === 'station') return;   // 捷運文化中心站 is not the cultural centre: it stood across 中正路
    const [cx, cz] = l.centre, dir = toRoad(l, cx, cz), yaw = yawFacing(dir);
    const acc = new THREE.Group(); acc.position.set(cx - ox, 0, cz - oz); acc.rotation.y = yaw;
    if (l.name.includes('文藻')) {
      // European-style clock tower & terracotta gable spire
      mesh(unit, M.white, 0, 0, -4, 6.2, 16, 6.2, acc);
      mesh(gable, M.temple, 0, 16, -4, 6.8, 5.2, 6.8, acc);
      mesh(cyl, M.gold, 0, 21.2, -4, 0.35, 3.2, 0.35, acc);
      const clock = new THREE.Mesh(new THREE.CircleGeometry(1.4, 20), M.gold);
      clock.position.set(0, 13.2, -7.2); clock.rotation.y = Math.PI; acc.add(clock);
      g.add(acc);
    } else if (l.name.includes('大統百貨')) {
      // Signature stepped colorful department store crown & rooftop billboard
      mesh(unit, M.temple, 0, 18, 0, 24, 3.2, 18, acc);
      mesh(unit, M.gold, 0, 21.2, 0, 18, 2.0, 14, acc);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(16, 3.2), signTexture(THREE, '大統百貨 和平店', ['#b85d4b', '#fff8eb']));
      sign.position.set(0, 24.4, -7.2); sign.rotation.y = Math.PI; acc.add(sign);
      g.add(acc);
    } else if (l.name.includes('文化中心')) {
      // Grand symmetrical colonnade & stepped cultural pavilion
      mesh(unit, M.stone, 0, 0, 0, 34, 1.4, 24, acc);
      mesh(unit, M.white, 0, 1.4, 2, 28, 11, 18, acc);
      mesh(unit, M.slate, 0, 12.4, 2, 31, 1.6, 20, acc);
      for (let x = -11; x <= 11; x += 4.4) mesh(cyl, M.white, x, 1.4, -9.2, 0.85, 11, 0.85, acc);
      g.add(acc);
    } else if (l.name.includes('中正高級中學')) {
      // Main auditorium hall with pitched roof
      mesh(unit, M.white, 0, 0, -6, 22, 10, 14, acc);
      mesh(gable, M.temple, 0, 10, -6, 23, 3.6, 15, acc);
      g.add(acc);
    }
  }

  const culture = route.data?.culture;   // 高雄市文化中心 has its own plan (routes/culture-center.json)
  return function* addLandmarks(chunk, group, ox, oz, rand) {   // (in steps: drive-world.js buildSteps)
    const list = byChunk.get(chunk); if (!list) return 0;
    for (const l of list) {
      yield;
      if (culture?.inside.includes(l.id)) continue;   // a room of the main building
      if (l.view) guideSign(group, l, ox, oz);
      const other = (x, z) => { const h = route.landmarkOnly(x, z, 2, l); return !!h && h.kind !== 'park' && h.area < l.area; };
      const g = new THREE.Group(); g.name = 'landmark:' + l.name; g.userData.landmark = l.id;
      // on the shared terrain (drive-terrain.js) at the landmark, level with the road near it
      const [lx, lz] = l.centre || l.at || [0, 0];
      g.position.y = route.groundAtU && route.terrain ? route.groundAtU(l.i, route.project(lx, lz, l.s).u) : (route.groundY ? route.groundY[l.i] : 0);
      group.add(g);
      if (culture && l.id === culture.landmark) {
        addCultureCenter(THREE, g, culture, { ox, oz, base: g.position.y, heightAt: (x, z) => route.terrain ? route.terrain.heightAt(x, z) : g.position.y, clear: route.clearance, trunk: M.trunk, leaves: [M.leaves, M.leavesDark], sign: (w, h) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), signTexture(THREE, '高雄市文化中心', SIGN_COLOURS.civic)) });
        continue;
      }
      if ((l.kind === 'school' || l.kind === 'university') && l.poly && l.area > 2500) campus(g, l, ox, oz, rand, other);
      else if (l.kind === 'temple') temple(g, l, ox, oz);
      else if (l.kind === 'church') church(g, l, ox, oz);
      else if (l.kind === 'park') park(g, l, ox, oz, rand, other);
      else if (l.kind === 'station') station(g, l, ox, oz);
      else if (l.kind === 'flag') flag(g, l, ox, oz);
      else if (l.kind === 'monument') monument(g, l, ox, oz);
      else building(g, l, ox, oz, rand);
      addSignatureAccent(g, l, ox, oz);
    }
    return list.length;
  };
}

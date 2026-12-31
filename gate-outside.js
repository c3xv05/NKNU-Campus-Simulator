// Outside the Yanchao main gate, as seen from the campus page (user 2026-12-31): the divided 校區聯絡道 going down
// towards 深中路 and the old 深中路 beside it. Scenery only: walkers stop at the gate's air wall and a car that is let
// out changes to drive.html, which draws its own road (scripts/drive_gate_link.py; centre line and heights agree with it).
// Kerbs, the painted chevrons and the planted median are traced on the NLSC PHOTO2 2023 orthophoto (about half a metre),
// heights follow the drive's road and the 5 m contours of the NLSC 1/5000 map; trees and planting are approximations.
// Campus metres: x east, z south. Every line runs from north to south, so ground, asphalt and verges share ONE mesh of
// rows (no seam, step or gap between them). See facilities/main-gate/README.md.

// The terrain is cut out here (on its own 4 m grid lines) and replaced; south of z 580 the terrain has no data at all.
export const outsideCut = [[-300, 544], [-236, 544], [-236, 580], [-300, 580]];
const NORTH = 544, GRID_END = 580, SOUTH = 832, WEST = -380, EAST = -148;

// [z, x] lines; the first row is 0.3 m wider than the forecourt ring, like the asphalt band round it (road-renderer.js)
const LINES = {
  linkEast: [[544, -252.3], [550, -250.8], [560, -249], [570, -248], [580, -247.5], [600, -247], [660, -246.6], [700, -246.6], [760, -245.2], [785, -242], [804, -236]],
  linkWest: [[544, -262], [553, -263], [556, -262.9], [562, -262.5], [570, -261.6], [580, -260.9], [600, -260.1], [660, -260], [700, -260], [760, -258.4], [785, -255.5], [804, -250]],
  sideEast: [[544, -262], [553, -263], [555, -265.4], [558, -267.6], [562, -268.8], [570, -270], [580, -272], [592, -275], [604, -277.5], [620, -280.5], [660, -286.5], [700, -291.5], [730, -296], [744, -301], [756, -311], [770, -328], [790, -354], [804, -372]],
  sideWest: [[544, -274.3], [550, -274.4], [558, -275.4], [570, -278.2], [580, -281], [592, -284.2], [606, -287.4], [620, -289.6], [660, -295.4], [700, -300.4], [730, -305], [744, -313], [756, -326], [770, -345], [790, -371], [804, -380]],
  medianWest: [[552, -257.3], [560, -256.4], [570, -255.6], [580, -255.1], [592, -255], [600, -254.7], [660, -254.5], [700, -254.5], [760, -253], [785, -250], [804, -244.4]],
  medianEast: [[552, -257.3], [560, -255.4], [570, -254.1], [580, -253.1], [592, -252.6], [600, -252.3], [660, -252.1], [700, -252.1], [760, -250.6], [785, -247.6], [804, -242]],
};
const HATCH = [552, 592], ROAD_END = 804;
// [z, metres above the gate datum]
const LINK_GRADE = [[540, -0.4], [545, -0.6], [552, -1.3], [564, -2.8], [584, -4.9], [604, -6.9], [624, -8.9], [664, -12.8], [704, -16.8], [744, -20.9], [784, -25], [832, -28.6]];
const SIDE_GRADE = [[540, -0.4], [545, -0.6], [552, -1.2], [564, -2.2], [584, -3.7], [617, -6.2], [668, -11.2], [704, -14.6], [744, -17.6], [804, -22.6], [832, -24.6]];

const ease = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
function along(line, z) {
  let k = 1; while (k < line.length - 1 && line[k][0] < z) k++;
  const [a, b] = [line[k - 1], line[k]], t = Math.max(0, Math.min(1, (z - a[0]) / (b[0] - a[0])));
  return a[1] + (b[1] - a[1]) * t;
}
// Monotone grade without kinks: the table averaged over ±8 m.
const grade = (table, z) => { let s = 0; for (let d = -8; d <= 8; d += 2) s += along(table, z + d); return s / 9; };

export const outsideEdge = (name, z) => along(LINES[name], z);
export const outsideRoadEnd = ROAD_END;

// Distance from (x, z) to the asphalt of the link road and of 深中路 (0 on it), measured across the road.
function gaps(x, z) {
  const across = (w, e) => Math.max(0, along(LINES[w], z) - x, x - along(LINES[e], z)), end = Math.max(0, z - ROAD_END);
  return [Math.hypot(across('linkWest', 'linkEast'), end), Math.hypot(across('sideWest', 'sideEast') * (z > 740 ? 0.75 : 1), end)];
}
export function outsideAsphaltAt(x, z) { return z >= NORTH && z <= ROAD_END && Math.min(...gaps(x, z)) === 0; }

// groundAt(x, z): the campus terrain (valid to z 580). Returns the one height field of ground and asphalt.
export function createOutsideField(groundAt) {
  const fall = grade(LINK_GRADE, GRID_END);
  const base = (x, z) => z <= GRID_END ? groundAt(x, z)
    : groundAt(x, GRID_END) + (grade(LINK_GRADE, z) - fall) * Math.max(0.7, Math.min(1.4, 1 - (x + 268) * 0.0045));
  return (x, z) => {
    const b = base(x, z), [link, side] = gaps(x, z), near = Math.min(link, side);
    if (near >= 13) return b;
    const u = 1 / (link * link + 1e-3), v = 1 / (side * side + 1e-3);
    const road = (grade(LINK_GRADE, z) * u + grade(SIDE_GRADE, z) * v) / (u + v);
    return b + (road - b) * (1 - ease(1.5, 11, near)) * ease(NORTH, NORTH + 8, z);
  };
}

// Trees of the forest on both sides, the row on the median and a few on the grass wedge: own random sequence.
export function outsideTrees(groundAt) {
  const field = createOutsideField(groundAt), out = []; let s = 20261231;
  const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  const push = (x, z, size) => out.push({ x, z, y: field(x, z), size, tint: rnd(), outside: true, approach: true });
  for (let z = 530; z < SOUTH - 4; z += 7.5) for (let x = -374; x < EAST - 8; x += 7.5) {
    const px = x + (rnd() - 0.5) * 4.5, pz = z + (rnd() - 0.5) * 4.5, size = 1 + rnd() * 0.6, skip = rnd(), near = Math.min(...gaps(px, Math.max(NORTH, pz)));
    if (pz < GRID_END + 3 && (px < -300 || px > -236)) continue;                      // the campus forest stands there already
    if (near < 2.2 + 1.7 * size || (near > 45 && skip < 0.45)) continue;
    if (pz < ROAD_END && px > along(LINES.sideEast, pz) && px < along(LINES.linkWest, pz) && (pz < 600 || skip < 0.6)) continue;   // grass wedge
    push(px, pz, size);
  }
  for (let z = 600; z < ROAD_END; z += 13) push((along(LINES.medianWest, z) + along(LINES.medianEast, z)) / 2, z, 0.5 + rnd() * 0.12);
  for (const [x, z] of [[-265.2, 557.5], [-265.6, 586], [-265.8, 604], [-266.4, 618]]) push(x, z, 0.62);
  return out;
}

export function addGateOutside(THREE, scene, { groundAt, roadHeight, asphalt }) {
  const group = new THREE.Group(); group.name = 'gate-outside'; scene.add(group);
  const field = createOutsideField(groundAt), LIFT = 0.035;
  // The first row joins the forecourt asphalt (entranceApron ends at z 544) and the campus ground.
  const heightAt = (x, z) => z > NORTH ? field(x, z) : outsideAsphaltAt(x, z) ? roadHeight(x, z) + LIFT : groundAt(x, z);
  const batch = { ground: { p: [], c: [] }, asphalt: { p: [] }, white: { p: [] }, yellow: { p: [] }, kerb: { p: [] } };
  const forest = new THREE.Color(0x65815a), lawn = new THREE.Color(0x7f9b69), hedge = new THREE.Color(0x5f7d52), tint = new THREE.Color();
  const quad = (list, a, b, c, d) => list.push(...a, ...c, ...b, ...b, ...c, ...d);   // a b north row, c d south row

  const zs = []; for (let z = NORTH; z < GRID_END; z += 2) zs.push(z); for (let z = GRID_END; z <= SOUTH; z += 4) zs.push(z);
  const row = z => {
    const inner = z < GRID_END || z === GRID_END, w = inner ? -300 : WEST, e = inner ? -236 : EAST, q = Math.min(z, ROAD_END);
    const x = k => along(LINES[k], q), iw = Math.min(-300, x('sideWest') - 14), ie = -236;
    return { w: Math.min(w, iw), e, iw: inner ? -300 : iw, ie: inner ? -236 : Math.max(ie, x('linkEast') + 11), cuts: [x('sideWest'), x('sideEast'), x('linkWest'), x('linkEast')] };
  };
  // Points across one span; both rows use the same count, so every quad shares its corners.
  const span = (z, a, b, n, pinch) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, x = a + (b - a) * (pinch ? t ** pinch : t); return [x, heightAt(x, z), z]; });
  const spans = (z, r) => {
    const [a, b, c, d] = r.cuts;
    return [[span(z, r.iw, r.w, 20), 1], [span(z, a, r.iw, 18, 1.4), 1], [span(z, a, b, 3), 0], [span(z, b, c, 8), 2], [span(z, c, d, 4), 0], [span(z, d, r.ie, 14, 1.4), 1], [span(z, r.ie, r.e, 22), 1]];
  };
  for (let k = 1; k < zs.length; k++) {
    const z0 = zs[k - 1], z1 = zs[k], south = z0 >= GRID_END;
    const r0 = row(south ? z0 + 1e-6 : z0), r1 = row(z1 + (south ? 1e-6 : 0));
    const A = spans(z0, r0), B = spans(z1, r1);
    A.forEach(([p, kind], s) => {
      const q = B[s][0], road = kind === 0 && z0 < ROAD_END, flip = s < 2;
      for (let i = 1; i < p.length; i++) {
        const args = flip ? [p[i], p[i - 1], q[i], q[i - 1]] : [p[i - 1], p[i], q[i - 1], q[i]];
        if (road) { quad(batch.asphalt.p, ...args); continue; }
        const from = batch.ground.p.length; quad(batch.ground.p, ...args);
        for (let v = from; v < batch.ground.p.length; v += 3) {
          const x = batch.ground.p[v], z = batch.ground.p[v + 2], near = Math.min(...gaps(x, z));
          tint.copy(kind === 2 ? lawn : forest).lerp(lawn, kind === 2 ? 0 : (1 - ease(1, 5, near)) * ease(NORTH, NORTH + 14, z)).multiplyScalar(1 + Math.sin(x * 0.31 + z * 0.19) * 0.025);
          batch.ground.c.push(tint.r, tint.g, tint.b);
        }
      }
    });
  }
  // The terrain has its corners every 4 m, these rows elsewhere: a curtain up to the higher of the two closes the slit.
  // (At z 580 both sides already share their points.)
  for (const z of [NORTH]) {
    const points = spans(z, row(z)).flatMap(([p]) => p).sort((a, b) => a[0] - b[0]);
    const chord = x => { let k = 1; while (k < points.length - 1 && points[k][0] < x) k++; const [a, b] = [points[k - 1], points[k]], w = b[0] - a[0]; return w < 1e-6 ? a[1] : a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (x - a[0]) / w)); };
    for (let x = -300; x < -236; x += 0.5) {
      if (outsideAsphaltAt(x, z) || outsideAsphaltAt(x + 0.5, z)) continue;
      const y = [x, x + 0.5].map(v => Math.max(chord(v), groundAt(v, z)));
      batch.ground.p.push(x, y[0], z, x + 0.5, y[1], z, x, y[0] - 0.8, z, x, y[0] - 0.8, z, x + 0.5, y[1], z, x + 0.5, y[1] - 0.8, z);
      for (let v = 0; v < 6; v++) batch.ground.c.push(forest.r, forest.g, forest.b);
    }
  }

  // Lines and the median lie on the same rows.
  const strip = (list, name, u0, u1, from, to, lift, keep = () => true) => {
    const line = typeof name === 'function' ? name : z => along(LINES[name], z);
    for (let k = 1; k < zs.length; k++) for (let h = 0; h < 2; h++) {
      const a = zs[k - 1] + (zs[k] - zs[k - 1]) * h / 2, b = zs[k - 1] + (zs[k] - zs[k - 1]) * (h + 1) / 2;
      if (a < from || b > to || !keep(a)) continue;
      const P = (z, u) => { const x = line(z) + u; return [x, field(x, z) + lift, z]; };
      quad(list, P(a, u0), P(a, u1), P(b, u0), P(b, u1));
    }
  };
  strip(batch.white.p, 'linkEast', -0.5, -0.35, 546, ROAD_END, 0.02);
  strip(batch.white.p, 'linkWest', 0.35, 0.5, 562, ROAD_END, 0.02);
  strip(batch.white.p, 'sideWest', 0.4, 0.55, 556, ROAD_END, 0.02);
  strip(batch.white.p, 'sideEast', -0.55, -0.4, 562, ROAD_END, 0.02);
  strip(batch.yellow.p, z => (along(LINES.sideWest, z) + along(LINES.sideEast, z)) / 2, -0.06, 0.06, 558, ROAD_END, 0.02, z => (z - 558) % 10 < 4);
  for (const [name, u0, u1] of [['medianWest', -0.06, 0.06], ['medianEast', -0.06, 0.06]]) strip(batch.yellow.p, name, u0, u1, HATCH[0], HATCH[1], 0.02);
  for (let z = HATCH[0] + 4; z < HATCH[1] - 1; z += 1.2) {   // painted chevrons before the planted median
    const a = along(LINES.medianWest, z), b = along(LINES.medianEast, z), P = (x, zz) => [x, field(x, zz) + 0.02, zz];
    quad(batch.yellow.p, P(a, z), P(b, z - 0.9), P(a, z + 0.4), P(b, z - 0.5));
  }
  {   // planted median between kerbs, its nose rounded at the end of the chevrons
    const list = batch.ground, from = list.p.length, m = z => { const a = along(LINES.medianWest, z), b = along(LINES.medianEast, z), c = (a + b) / 2, h = (b - a) / 2 * Math.sqrt(Math.max(0.02, Math.min(1, (z - HATCH[1]) / 1.6))); return [c - h, c + h]; };
    const steps = [592, 592.3, 592.8, 593.6, ...zs.filter(z => z >= 596 && z <= ROAD_END)];
    for (let k = 1; k < steps.length; k++) {
      const [a, b] = [steps[k - 1], steps[k]], P = (x, z, y) => [x, field(x, z) + y, z], [a0, a1] = m(a), [b0, b1] = m(b);
      quad(list.p, P(a0 + 0.16, a, 0.2), P(a1 - 0.16, a, 0.2), P(b0 + 0.16, b, 0.2), P(b1 - 0.16, b, 0.2));
      for (const [p, q, o] of [[a0, b0, 1], [a1, b1, -1]]) {
        const top = [P(p, a, 0.17), P(p + o * 0.18, a, 0.17), P(q, b, 0.17), P(q + o * 0.18, b, 0.17)];
        quad(batch.kerb.p, ...(o > 0 ? top : [top[1], top[0], top[3], top[2]]));
        quad(batch.kerb.p, P(p, a, -0.1), P(p, a, 0.17), P(q, b, -0.1), P(q, b, 0.17));
      }
    }
    for (let v = from; v < list.p.length; v += 3) list.c.push(hedge.r, hedge.g, hedge.b);
  }

  const material = { ground: { vertexColors: true, roughness: 0.9 }, asphalt: { color: 0x4a4f54 }, white: { color: 0xe7e5dc }, yellow: { color: 0xe3b33c }, kerb: { color: 0xc4bdad } };
  for (const [name, { p, c }] of Object.entries(batch)) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    if (c) g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    g.computeVertexNormals();
    if (name === 'asphalt') g.setAttribute('uv', new THREE.Float32BufferAttribute(p.flatMap((v, i) => i % 3 ? [] : [v / 5, p[i + 2] / 5]), 2));   // as road-renderer.js
    const mesh = new THREE.Mesh(g, name === 'asphalt' && asphalt || new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide, ...material[name] }));
    mesh.name = 'gate-outside-' + name; mesh.receiveShadow = true; group.add(mesh);
  }
  return group;
}

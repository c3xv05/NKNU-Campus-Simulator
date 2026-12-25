// The Yanchao gate seen from the drive (user 2026-12-22: 燕巢校區門口那邊要修正). routes/yanchao-gate.json
// (scripts/drive_gate_link.py) holds the campus page's own forecourt, 警衛室, barriers and teardrop bed
// in the drive frame, plus the old 深中路 beside 校區聯絡道. Forest, colours and heights are model
// approximations. All of it is scenery: the campus page takes over at the gate line.

export const LINK_NAMES = new Set(['校區聯絡道', '燕巢校區入口']);
const FOREST = { x0: -95, x1: 175, z0: -95, z1: 440, cell: 5.6 };

const insideRing = (r, x, z) => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  return c;
};
const lineDistance = (l, x, z) => {
  let b = Infinity;
  for (let i = 1; i < l.length; i++) {
    const [ax, az] = l[i - 1], dx = l[i][0] - ax, dz = l[i][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    b = Math.min(b, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return b;
};

// Is (x, z) paved or built here (no procedural tree or house may stand on it)?
export function gateCovers(gate, x, z, pad = 2.5) {
  if (!gate || x < -120 || x > 120 || z < -120 || z > 260) return false;
  if (lineDistance(gate.sideRoad.line, x, z) < gate.sideRoad.width / 2 + pad) return true;
  return gate.paved.some(p => insideRing(p.ring, x, z) || lineDistance([...p.ring, p.ring[0]], x, z) < pad);
}

// groundAt(x, z): the rendered ground; clear(x, z): distance to the nearest drive road.
export function addYanchaoGate(THREE, group, gate, { ox, oz, groundAt, clear, sign, route, fromEnd }) {
  const root = new THREE.Group(); root.name = 'yanchao-gate'; group.add(root);
  const lam = c => new THREE.MeshLambertMaterial({ color: c });
  const M = { asphalt: lam(0x55595a), asphaltS: new THREE.MeshLambertMaterial({ color: 0x55595a, side: THREE.DoubleSide }), kerb: lam(0xc9c3b6), bed: lam(0x7f9166), white: lam(0xf1efe8), yellow: lam(0xd8b24a), cream: lam(0xe6decb), steel: lam(0x6f7a78), glass: lam(0x4a5c62), arm: lam(0xc9705f), trunk: lam(0x6b5a48), leafA: lam(0x5c7a4c), leafB: lam(0x4c6a43) };
  // paving is shaded as level ground, so its small triangles do not show
  const up = g => { const k = g.attributes.position.count * 3, a = new Float32Array(k); for (let i = 1; i < k; i += 3) a[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(a, 3)); };
  const box = (w, h, d, x, y, z, m, yaw = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x - ox, y, z - oz); b.rotation.y = yaw; root.add(b); return b; };
  const flat = (ring, holes, lift, mat) => {
    const V = r => r.map(([x, z]) => new THREE.Vector2(x, z));
    let c = V(ring); if (THREE.ShapeUtils.isClockWise(c)) c.reverse();
    const hs = holes.map(h => { const r = V(h); return THREE.ShapeUtils.isClockWise(r) ? r : r.reverse(); });
    const tris = THREE.ShapeUtils.triangulateShape(c, hs), P = c.concat(...hs), pos = [];
    // small triangles, so the sheet follows the ground
    const put = (a, b, c2) => {
      const e = [[a, b, c2], [b, c2, a], [c2, a, b]].map(q => [Math.hypot(q[0].x - q[1].x, q[0].y - q[1].y), q]).sort((p, q) => q[0] - p[0])[0];
      if (e[0] > 6) { const [p, q, r] = e[1], m = new THREE.Vector2((p.x + q.x) / 2, (p.y + q.y) / 2); put(p, m, r); put(m, q, r); return; }
      for (const v of [a, c2, b]) pos.push(v.x - ox, groundAt(v.x, v.y) + lift, v.y - oz);
    };
    for (const t of tris) put(P[t[0]], P[t[1]], P[t[2]]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); up(g);
    root.add(new THREE.Mesh(g, mat));
  };
  // a strip along a line, from u0 to u1 beside it, following the ground every few metres
  const strip = (line, u0, u1, lift, mat, keep = () => true, level = null) => {
    const pts = [];
    for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1], [bx, bz] = line[i], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 4));
      for (let k = 0; k < n; k++) pts.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
    }
    pts.push(line[line.length - 1]);
    for (let r = 0; r < 3; r++) for (let i = 1; i < pts.length - 1; i++) pts[i] = [(pts[i - 1][0] + 2 * pts[i][0] + pts[i + 1][0]) / 4, (pts[i - 1][1] + 2 * pts[i][1] + pts[i + 1][1]) / 4];
    const pos = [], idx = [];
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;
      for (const u of [u0, u1]) { const x = p[0] + nx * u, z = p[1] + nz * u; pos.push(x - ox, (level ? level(p[0], p[1], x, z) : groundAt(x, z)) + lift, z - oz); }
      if (i && keep(p[0], p[1], i)) idx.push(2 * i - 2, 2 * i - 1, 2 * i + 1, 2 * i - 2, 2 * i + 1, 2 * i);
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); up(g);
    root.add(new THREE.Mesh(g, mat));
  };

  // forecourt and roads inside the gate; teardrop bed with its kerb
  for (const p of gate.paved) flat(p.ring, p.holes, 0.02, M.asphalt);
  const bed = gate.flowerbed, n = bed.length, bc = bed.reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n], [0, 0]);
  flat(bed, [], 0.2, M.kerb); flat(bed.map(([x, z]) => [bc[0] + (x - bc[0]) * 0.8, bc[1] + (z - bc[1]) * 0.88]), [], 0.32, M.bed);

  // 警衛室 and the two barriers, as on the campus page
  const h = gate.gatehouse, [gx, gz] = h.center, gy = groundAt(gx, gz);
  box(h.width, h.height + 0.6, h.depth, gx, gy + h.height / 2 - 0.3, gz, M.cream);
  box(h.width + 0.8, 0.25, h.depth + 0.8, gx, gy + h.height, gz, M.steel);
  for (const sd of [-1, 1]) box(0.04, 1.35, h.depth - 2, gx + sd * (h.width / 2 + 0.03), gy + 2, gz, M.glass);
  for (const [bx, bz] of h.gates) {
    const side = Math.sign(bx - gx), post = gx + side * (h.width / 2 + 0.7), y = groundAt(bx, bz);
    box(0.4, 1.1, 0.4, post, y + 0.55, bz, M.steel);
    const arm = box(5.4, 0.12, 0.12, post + side * 0.6, y + 1.05, bz, M.arm);   // raised: the gate is open to the drive
    arm.geometry.translate(side * 2.7, 0, 0); arm.rotation.z = side * 1.25;
  }
  // name wall on the outer east side of the forecourt
  if (sign) {
    const x = 22.5, z = 3.5, y = groundAt(x, z);
    box(8, 2.5, 0.5, x + 2, y + 1.0, z, M.cream);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.1), sign); p.position.set(x + 2 - ox, y + 1.35, z + 0.27 - oz); root.add(p);
  }

  // old 深中路: two lanes, edge lines, dashed yellow centre
  const road = gate.sideRoad, half = road.width / 2, free = (x, z) => clear(x, z) > -1.5;
  // (level across; on a slope one even tilt, so that no edge stands more than 0.3 m off the ground)
  const level = (cx, cz, x, z) => {
    if (clear(cx, cz) < 6) return groundAt(x, z);
    const off = Math.hypot(x - cx, z - cz) || 1, dx = (x - cx) / off * half, dz = (z - cz) / off * half;
    const a = groundAt(cx + dx, cz + dz), b = groundAt(cx - dx, cz - dz), fall = (a - b) / 2;
    return Math.max(groundAt(cx, cz), (a + b) / 2) + Math.sign(fall) * Math.max(0, Math.abs(fall) - 0.3) * off / half;
  };
  strip(road.line, -half - 1.2, half + 1.2, -0.06, M.bed, (x, z) => z > 44, level);
  // (its verges come down to the ground: no edge seen from below)
  for (const sd of [-1, 1]) strip(road.line, ...[sd * (half + 1.2), sd * (half + 4)].sort((p, q) => p - q), -0.06, M.bed, (x, z) => z > 60 && clear(x, z) > 11,
    (cx, cz, x, z) => Math.hypot(x - cx, z - cz) > half + 2 ? groundAt(x, z) - 0.5 : level(cx, cz, x, z));
  strip(road.line, -half, half, 0.0, M.asphaltS, free, level);
  for (const sd of [-1, 1]) strip(road.line, sd * (half - 0.4) - 0.07, sd * (half - 0.4) + 0.07, 0.03, M.white, (x, z) => clear(x, z) > 2, level);
  strip(road.line, -0.07, 0.07, 0.03, M.yellow, (x, z, i) => clear(x, z) > 4 && i % 3 !== 0, level);

  // forecourt between the gate, the route and the mouth of 深中路 (rows from its west edge to under the route)
  {
    const pos = [], F = gate.forecourt, C = 6, edge = z => { let k = 1; while (k < F.length - 1 && F[k][0] < z) k++; const [a, b] = [F[k - 1], F[k]]; return a[1] + (b[1] - a[1]) * (z - a[0]) / (b[0] - a[0]); };
    const at = (z, c) => { const xl = edge(z), xr = z > 32 ? 6 : 9, x = xl + (xr - xl) * c / C; pos.push(x - ox, groundAt(x, z) - 0.03, z - oz); };
    for (let z = F[0][0]; z < F[F.length - 1][0] - 0.1; z += 2) for (let c = 0; c < C; c++) { const z2 = Math.min(z + 2, F[F.length - 1][0]); at(z, c); at(z2, c); at(z2, c + 1); at(z, c); at(z2, c + 1); at(z, c + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); up(g); root.add(new THREE.Mesh(g, M.asphalt));
  }
  // painted chevrons where the two directions part, before the planted median
  {
    const pos = [], [a, b] = gate.hatch, S = d => fromEnd ? route.length - d : d, V = (d, w) => { const f = route.frame(S(d)), u = w * f.island / 2; return [f.x - f.tz * u - ox, f.y + 0.025, f.z + f.tx * u - oz]; };
    const quad = (p, q, r, t) => pos.push(...p, ...q, ...r, ...p, ...r, ...t);
    for (let d = a; d < b; d += 2) for (const w of [-1, 1]) quad(V(d, w), V(d, w * 0.93), V(d + 2, w * 0.93), V(d + 2, w));
    for (let d = a; d < b - 2; d += 2) for (const w of [-0.93, 0]) quad(V(d + (w ? 1.6 : 0), w), V(d + (w ? 1.6 : 0) + 0.6, w), V(d + (w ? 0 : 1.6) + 0.6, w + 0.93), V(d + (w ? 0 : 1.6), w + 0.93));
    M.hatch = new THREE.MeshBasicMaterial({ color: 0xc9a548, side: THREE.DoubleSide });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); up(g); root.add(new THREE.Mesh(g, M.hatch));
  }

  // 面埔前溪 under the bridge
  if (gate.stream) strip(gate.stream.line, -gate.stream.width / 2, gate.stream.width / 2, 0.12, new THREE.MeshLambertMaterial({ color: 0x7f9a9c, side: THREE.DoubleSide }));

  // the bamboo and broadleaf forest on both sides (seeded, no trees on any pavement)
  let seed = 20261222; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const T = [[], []];
  for (let x = FOREST.x0; x < FOREST.x1; x += FOREST.cell) for (let z = FOREST.z0; z < FOREST.z1; z += FOREST.cell) {
    const px = x + rnd() * 5, pz = z + rnd() * 5, sc = 1.0 + rnd() * 0.9, k = rnd() < 0.5 ? 0 : 1, c = clear(px, pz);
    const reach = pz < 60 ? 125 : 50;
    if (c < 4 || c > reach || rnd() < (c > 60 ? 0.6 : c > 30 ? 0.45 : 0.15) || gateCovers(gate, px, pz, 3.5)) continue;
    // grass bank between the two roads, open lawn inside the campus north of the gate
    if (pz > 25 && pz < 125 && px > -12 && px < 14) continue;
    if (pz < -52 && px > -5) continue;
    if (pz > 265 && c < 2.8 * sc + 1) continue;   // no crown over the bridge's parapets
    if (gate.stream && lineDistance(gate.stream.line, px, pz) < 5) continue;
    // on the lowest ground around the trunk (steep valley banks); none on the bridge's abutments
    const near = [[0, 0], [2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]].map(([dx, dz]) => groundAt(px + dx, pz + dz)), low = Math.min(...near);
    if (Math.max(...near) - low > 3) continue;
    T[k].push([px, low, pz, sc, rnd() * 6]);
  }
  const trunk = new THREE.CylinderGeometry(0.16, 0.24, 1, 5), crown = new THREE.IcosahedronGeometry(1, 0), all = [...T[0], ...T[1]];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  const inst = (geo, mat, list, f) => { if (!list.length) return; const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((t, i) => m.setMatrixAt(i, f(t))); m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere?.(); m.name = 'gate-forest'; root.add(m); };
  inst(trunk, M.trunk, all, ([x, y, z, s]) => m4.compose(new THREE.Vector3(x - ox, y + 1.2 * s - 0.4, z - oz), q.identity(), new THREE.Vector3(s, 3.2 * s, s)).clone());
  T.forEach((l, k) => inst(crown, k ? M.leafB : M.leafA, l, ([x, y, z, s, r]) => m4.compose(new THREE.Vector3(x - ox, y + 4.4 * s, z - oz), q.setFromAxisAngle(Y, r), new THREE.Vector3(2.7 * s, 2.9 * s, 2.7 * s)).clone()));
  return all.length;
}

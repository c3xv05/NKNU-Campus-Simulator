// 高雄市文化中心, across 和平一路 from the Heping campus gate, seen from the drive (user 2026-12-22: 大概樣貌).
// The plan is routes/culture-center.json (OSM + NLSC 2024 orthophoto); heights, facades, trees and parked
// vehicles are MODEL APPROXIMATIONS. Everything on the ground follows the shared terrain.
const inRing = (r, x, z) => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  return c;
};

export function addCultureCenter(THREE, parent, D, { ox, oz, base, heightAt, clear, trunk, leaves, sign }) {
  const root = new THREE.Group(); root.name = 'culture-center'; parent.add(root);
  const H = (x, z) => heightAt(x, z) - base;
  const lam = (c, o = 0) => new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide, ...(o ? { polygonOffset: true, polygonOffsetFactor: -o, polygonOffsetUnits: -o } : {}) });
  const M = {
    paving: lam(0x8a8d89, 1), grass: lam(0x8c9f70, 2), plaza: lam(0xc6bfb1, 2), asphalt: lam(0x5d6163, 2), line: lam(0xe9e6dd, 4),
    berm: lam(0x7f9566), wall: lam(0xc2ae96), column: lam(0xd3c4ae), roof: lam(0xa9a399), fascia: lam(0xb9a68f), glass: lam(0x59676a), stone: lam(0xb5ada0), solar: lam(0x4a5a68),
    white: lam(0xe6e2d8), tyre: lam(0x3f4446), cars: [lam(0xe8e6e0), lam(0x8d9699), lam(0x4c5356), lam(0xa9837a)],
  };
  const geo = (pos, mat, level = false) => {
    if (!pos.length) return;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (level) { const n = new Float32Array(pos.length); for (let i = 1; i < n.length; i += 3) n[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); } else g.computeVertexNormals();
    root.add(new THREE.Mesh(g, mat));
  };
  // a sheet laid on the terrain in small triangles
  const sheet = (ring, lift, mat, cell = 7) => {
    let c = ring.map(([x, z]) => new THREE.Vector2(x, z)); if (THREE.ShapeUtils.isClockWise(c)) c.reverse();
    const pos = [], put = (a, b, d) => {
      const e = [[a, b, d], [b, d, a], [d, a, b]].map(q => [q[0].distanceTo(q[1]), q]).sort((p, q) => q[0] - p[0])[0];
      if (e[0] > cell) { const [p, q, r] = e[1], m = p.clone().add(q).multiplyScalar(0.5); put(p, m, r); put(m, q, r); return; }
      for (const v of [a, d, b]) pos.push(v.x - ox, H(v.x, v.y) + lift, v.y - oz);
    };
    for (const t of THREE.ShapeUtils.triangulateShape(c, [])) put(c[t[0]], c[t[1]], c[t[2]]);
    geo(pos, mat, true);
  };
  const box = (w, h, d, x, y, z, mat, yaw = 0, at = root) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); m.rotation.y = yaw; at.add(m); return m; };
  let seed = 20261222; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;

  sheet(D.site, 0.05, M.paving, 9);
  for (const g of [...D.grass, D.strip]) sheet(g, 0.09, M.grass);
  for (const g of [D.forecourt, D.entrance, D.scooters]) sheet(g, 0.1, M.plaza);
  sheet(D.parking, 0.1, M.asphalt);

  // --- main building: a square hall under one deep flat roof, columns all round, grass banks at its foot
  const [A, B, C, E] = D.main.ring, cx = (A[0] + B[0] + C[0] + E[0]) / 4, cz = (A[1] + B[1] + C[1] + E[1]) / 4;
  const L = Math.hypot(A[0] - B[0], A[1] - B[1]), W = Math.hypot(E[0] - A[0], E[1] - A[1]), ax = (A[0] - B[0]) / L, az = (A[1] - B[1]) / L;
  const yaw = Math.atan2(-az, ax), h0 = H(cx, cz), top = D.main.height, pod = 4.2;   // local x along B→A, z towards 五福一路's far side (south)
  const hall = new THREE.Group(); hall.position.set(cx - ox, h0, cz - oz); hall.rotation.y = yaw; root.add(hall);
  const world = (u, v) => [cx + ax * u - az * v, cz + az * u + ax * v];
  box(L - 6, pod + 3, W - 6, 0, -3, 0, M.stone, 0, hall);
  box(L - 14, top - pod - 3, W - 14, 0, pod, 0, M.wall, 0, hall);
  for (const s of [-1, 1]) {
    box(L - 30, 7, 0.4, 0, pod + 0.6, s * (W / 2 - 6.9), M.glass, 0, hall); box(0.4, 7, W - 30, s * (L / 2 - 6.9), pod + 0.6, 0, M.glass, 0, hall);
    for (let k = 0; k <= 14; k++) box(1.1, top - pod - 3, 1.5, -L / 2 + 4 + (L - 8) * k / 14, pod, s * (W / 2 - 4), M.column, 0, hall);
    for (let k = 1; k < 14; k++) box(1.5, top - pod - 3, 1.1, s * (L / 2 - 4), pod, -W / 2 + 4 + (W - 8) * k / 14, M.column, 0, hall);
  }
  box(L, 3.2, W, 0, top - 3.2, 0, M.fascia, 0, hall); box(L - 1.2, 0.3, W - 1.2, 0, top, 0, M.roof, 0, hall);
  box(62, 3.4, 34, -4, top + 0.3, 8, M.roof, 0, hall); box(74, 0.25, 12, 4, top + 0.32, -26, M.solar, 0, hall); box(30, 0.25, 34, -42, top + 0.32, 22, M.solar, 0, hall);
  // banks: north and south, open in the middle for the entrance steps (NLSC); lower planted edges east and west
  const bank = (u0, u1, v0, v1, f, hi) => {   // [u0,u1] along the wall, v0 at the wall → v1 outside, f = flare
    const P = [world(u0, v0), world(u1, v0), world(u1 + (u1 > 40 ? f : 0), v1), world(u0 - (u0 < -40 ? f : 0), v1)], pos = [], y = [h0 + hi, h0 + hi, 0, 0].map((q, i) => i < 2 ? q : H(...P[i]) - 0.1);
    const V = i => [P[i][0] - ox, y[i], P[i][1] - oz], G = i => [P[i][0] - ox, H(...P[i]) - 0.5, P[i][1] - oz];
    pos.push(...V(0), ...V(1), ...V(2), ...V(0), ...V(2), ...V(3), ...V(0), ...V(3), ...G(0), ...V(1), ...G(1), ...V(2)); geo(pos, M.berm);
  };
  for (const s of [-1, 1]) {
    const v0 = s * (W / 2 - 3), v1 = s * (W / 2 + (s > 0 ? 12 : 10));
    bank(-L / 2 + 1, -9.5, v0, v1, s > 0 ? 7 : 0, pod); bank(9.5, L / 2 - 1, v0, v1, s > 0 ? 7 : 0, pod);
    for (let k = 0; k < 10; k++) box(19, pod * (10 - k) / 10 + 2, 1.1, 0, -2, s * (W / 2 - 2.5 + k * 1.1), k % 2 ? M.stone : M.plaza, 0, hall);
    box(7, 1.6, W * 0.8, s * (L / 2 + 2.5), -0.8, 0, M.stone, 0, hall); box(6.2, 0.7, W * 0.8 - 1, s * (L / 2 + 2.5), 0.8, 0, M.berm, 0, hall);
  }
  { const p = sign(26, 3); p.position.set(L / 2 + 0.06, top - 1.6, 0); p.rotation.y = Math.PI / 2; hall.add(p); }

  // --- round plaza with two banks of stepped seats
  { const [px, pz] = D.plaza.centre, [r0, r1] = D.plaza.seat, disc = [];
    for (let k = 0; k < 40; k++) disc.push([px + Math.cos(k * Math.PI / 20) * D.plaza.radius, pz + Math.sin(k * Math.PI / 20) * D.plaza.radius]);
    sheet(disc, 0.12, M.plaza);
    const y = H(px, pz), tiers = 6, pos = [], rise = 0.55;
    for (const [a0, a1] of D.plaza.arcs) for (let t = 0; t < tiers; t++) {
      const ri = r0 + (r1 - r0) * t / tiers, ro = r0 + (r1 - r0) * (t + 1) / tiers, yt = y + rise * (t + 1), n = 20;
      for (let k = 0; k < n; k++) {
        const [a, b] = [k, k + 1].map(q => (a0 + (a1 - a0) * q / n) * Math.PI / 180), Q = (r, w, yy) => [px + Math.cos(w) * r - ox, yy, pz + Math.sin(w) * r - oz];
        const quad = (p, q, r, s) => pos.push(...p, ...q, ...r, ...p, ...r, ...s);
        quad(Q(ri, a, yt), Q(ri, b, yt), Q(ro, b, yt), Q(ro, a, yt)); quad(Q(ri, a, yt - rise), Q(ri, b, yt - rise), Q(ri, b, yt), Q(ri, a, yt));
        if (t === tiers - 1) quad(Q(ro, a, y - 1), Q(ro, b, y - 1), Q(ro, b, yt), Q(ro, a, yt));
      }
    }
    geo(pos, M.stone); }

  // --- small buildings and the trellis beside the gate
  for (const a of D.annexes) {
    const [p, q, r] = a.ring, w = Math.hypot(q[0] - p[0], q[1] - p[1]), d = Math.hypot(r[0] - q[0], r[1] - q[1]), th = Math.atan2(-(q[1] - p[1]), q[0] - p[0]);
    const x = (p[0] + r[0]) / 2, z = (p[1] + r[1]) / 2, y = H(x, z), g = new THREE.Group(); g.position.set(x - ox, y, z - oz); g.rotation.y = th; root.add(g);
    if (a.open) {
      for (let k = 0; k <= 5; k++) for (const s of [-1, 1]) box(0.25, a.height, 0.25, -w / 2 + 0.3 + (w - 0.6) * k / 5, 0, s * (d / 2 - 0.3), M.white, 0, g);
      for (let k = 0; k <= 16; k++) box(0.14, 0.2, d, -w / 2 + 0.1 + (w - 0.2) * k / 16, a.height, 0, M.white, 0, g);
      for (const s of [-1, 1]) box(w, 0.25, 0.2, 0, a.height - 0.25, s * (d / 2 - 0.3), M.white, 0, g);
    } else { box(w - 1, a.height + 1, d - 1, 0, -1, 0, M.wall, 0, g); box(w - 3, 1.5, d - 0.9, 0, 1.2, 0, M.glass, 0, g); box(w, 0.4, d, 0, a.height, 0, M.white, 0, g); }
  }

  // --- car park rows, a few parked cars, scooters
  const frame = ring => { // long axis of a parking ring
    let best = [0]; for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > best[0]) best = [l, p, q]; }
    const [l, p, q] = best, c = ring.reduce((a, r) => [a[0] + r[0] / ring.length, a[1] + r[1] / ring.length], [0, 0]), t = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
    return { l, at: (a, b) => [c[0] + t[0] * a - t[1] * b, c[1] + t[1] * a + t[0] * b], yaw: Math.atan2(-t[1], t[0]) };
  };
  { const f = frame(D.parking);
    for (const b of [-13.5, -4.5, 3.5, 13]) for (let a = -f.l / 2 + 4; a < f.l / 2 - 4; a += 2.7) {
      const [lx, lz] = f.at(a, b); if (!inRing(D.parking, lx, lz)) continue;
      box(0.12, 0.02, 4.8, lx - ox, H(lx, lz) + 0.12, lz - oz, M.line, f.yaw);
      const [x, z] = f.at(a + 1.35, b); if (rnd() > 0.55 || !inRing(D.parking, x, z)) continue;
      const m = M.cars[Math.floor(rnd() * 4)], y = H(x, z) + 0.1;
      box(1.7, 0.65, 4.2, x - ox, y + 0.3, z - oz, m, f.yaw); box(1.5, 0.5, 2.2, x - ox, y + 0.95, z - oz, M.tyre, f.yaw);
    }
    const s = frame(D.scooters);
    for (const b of [-6, -2, 2, 6]) for (let a = -s.l / 2 + 2; a < s.l / 2 - 2; a += 1.4) { const [x, z] = s.at(a, b); if (rnd() < 0.6 && inRing(D.scooters, x, z)) box(0.45, 0.9, 1.6, x - ox, H(x, z) + 0.15, z - oz, M.cars[Math.floor(rnd() * 4)], s.yaw); }
  }

  // --- trees: the street rows from OSM, and loosely over the lawns (thicker towards the roads)
  const cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 6).translate(0, 0.5, 0), crown = new THREE.IcosahedronGeometry(1, 0);
  const tree = (x, z, s) => {
    if (clear(x, z) < 3) return;
    const y = H(x, z), a = new THREE.Mesh(cyl, trunk), b = new THREE.Mesh(crown, leaves[rnd() < 0.5 ? 0 : 1]);
    a.position.set(x - ox, y - 0.2, z - oz); a.scale.set(0.5 * s, 3.4 * s, 0.5 * s); b.position.set(x - ox, y + 4.6 * s, z - oz); b.scale.set(3 * s, 2.5 * s, 3 * s); b.rotation.y = rnd() * 6; root.add(a, b);
  };
  for (const r of D.treeRows) for (let i = 1; i < r.length; i++) { const [p, q] = [r[i - 1], r[i]], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 8)); for (let k = 0; k <= n; k++) tree(p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n, 1 + rnd() * 0.25); }
  for (const g of [...D.grass, D.strip]) {
    const xs = g.map(p => p[0]), zs = g.map(p => p[1]);
    for (let x = Math.min(...xs) + 3; x < Math.max(...xs); x += 9) for (let z = Math.min(...zs) + 3; z < Math.max(...zs); z += 9) {
      const px = x + (rnd() - 0.5) * 6, pz = z + (rnd() - 0.5) * 6; if (inRing(g, px, pz) && rnd() < (g === D.strip ? 0.9 : 0.5)) tree(px, pz, 0.8 + rnd() * 0.55);
    }
  }
  return root;
}

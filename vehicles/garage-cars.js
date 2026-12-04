// Zhili B1 underground garage random parked & drivable cars (user 2026-11-29).
// Sleek aerodynamic ExtrudeGeometry profiles modeled after recent popular cars (SUVs, EV fastbacks,
// crossovers, hybrid sedans) and 2-3 sports cars / supercars with per-model speed caps (<=75 km/h
// for regular cars, up to 85 km/h for sports cars).

import { LIMITED_MODELS, buildLimitedCarMesh } from './limited-cars.js';

const KMH = 1 / 3.6;

const POPULAR_MODELS = [
  { id: 'suv', label: '現代休旅 SUV', style: 'suv', len: 4.58, wid: 1.85, h: 1.66, maxKmh: 70, topSpeed: 70 * KMH, accel: 9.2, colors: [0xf1f3f5, 0x8e969e, 0x2c343d, 0x5c6858, 0x3b5268] },
  { id: 'ev', label: '純電房車 EV', style: 'sedan', len: 4.68, wid: 1.85, h: 1.43, maxKmh: 75, topSpeed: 75 * KMH, accel: 11.8, colors: [0xf5f6f8, 0x394452, 0x1e2530, 0x2a4d7a, 0xa82a2a] },
  { id: 'cross', label: '都會跨界休旅', style: 'crossover', len: 4.42, wid: 1.81, h: 1.56, maxKmh: 62, topSpeed: 62 * KMH, accel: 8.6, colors: [0xe8eaed, 0x5b636b, 0x9b2d30, 0x3f6478, 0xc9b99b] },
  { id: 'sedan', label: '油電中型房車', style: 'sedan', len: 4.64, wid: 1.80, h: 1.44, maxKmh: 68, topSpeed: 68 * KMH, accel: 9.4, colors: [0xdfe3e8, 0x252a30, 0x6c757d, 0x2f4359, 0x8c7b6b] },
];

// Developer-only limited model (user 2026-12-04): angular stainless-steel electric pickup wedge,
// named 「超級卡車」, top speed 95 km/h. Only spawned from the developer orb menu; no brand marks.
export const SUPER_TRUCK = { id: 'super-truck', label: '超級卡車', style: 'super-truck', len: 5.68, wid: 2.03, h: 1.79, maxKmh: 95, topSpeed: 95 * KMH, accel: 15.8, colors: [0xb8bdc1], limited: true };

const SPORTS_MODELS = [
  { id: 'gt', label: '雙門跑車 GT', style: 'sports', len: 4.52, wid: 1.90, h: 1.27, maxKmh: 82, topSpeed: 82 * KMH, accel: 14.5, colors: [0xd62828, 0xf2b705, 0x1f6feb, 0xf2f4f8] },
  { id: 'coupe', label: '寬體性能跑車', style: 'sports', len: 4.58, wid: 1.93, h: 1.29, maxKmh: 84, topSpeed: 84 * KMH, accel: 15.2, colors: [0xe85d04, 0x0b5ed7, 0xc1121f, 0x2b2d42] },
  { id: 'super', label: '中置超跑', style: 'supercar', len: 4.56, wid: 1.98, h: 1.16, maxKmh: 85, topSpeed: 85 * KMH, accel: 16.5, colors: [0x6cc24a, 0xffc300, 0xd90429, 0x00a8e8] },
];

// Build a smooth extruded 3D body from a side-view profile [(z, y), ...] (forward = -Z).
function extrudeProfile(THREE, pts, width, bevel, mat) {
  const sh = new THREE.Shape();
  // Map side-view (z, y) -> 2D shape (x = -z, y = y), then rotateY(-PI/2) so shape +X aligns with -Z?
  // Simpler: shape (x = z, y = y), extrude along +Z (depth = width), center on Z=0, then rotateY(+PI/2) so old X -> -Z!
  // Wait: rotateY(-PI/2) maps (x, y, z) -> (-z, y, x). So shape (z_car, y_car) becomes x_world = -depth_z, y_world = y_car, z_world = z_car!
  pts.forEach(([z, y], i) => (i ? sh.lineTo(z, y) : sh.moveTo(z, y)));
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, {
    depth: width,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel * 0.7,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.translate(0, 0, -width / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildCarMesh(THREE, spec, colorHex) {
  const g = new THREE.Group();
  const L = spec.len, W = spec.wid, H = spec.h;
  const paint = new THREE.MeshStandardMaterial({ color: colorHex, metalness: 0.55, roughness: 0.22 });
  const darkTrim = new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.72, metalness: 0.15 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x162430, metalness: 0.35, roughness: 0.08, transparent: true, opacity: 0.84 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x161719, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd4dae0, metalness: 0.85, roughness: 0.2 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: spec.style === 'sports' || spec.style === 'supercar' ? 0xd92626 : 0x6c757d, roughness: 0.4 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff8ea, emissive: 0xfff4d4, emissiveIntensity: 0.45, roughness: 0.15 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xd92626, emissive: 0xd91e1e, emissiveIntensity: 0.5, roughness: 0.2 });

  const box = (w, h, d, mat, x, y, z, rx = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (rx) m.rotation.x = rx;
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };

  const isSuper = spec.style === 'supercar';
  const isSports = spec.style === 'sports';
  const isSuv = spec.style === 'suv';
  const isCross = spec.style === 'crossover';
  const wheelR = isSuv || isCross ? 0.36 : 0.33;
  const wheelW = isSports || isSuper ? 0.28 : 0.23;
  const cl = isSuper ? 0.13 : isSports ? 0.16 : isSuv ? 0.24 : 0.19;
  const belt = isSuper ? 0.62 : isSports ? 0.68 : isSuv ? 0.92 : isCross ? 0.84 : 0.74;
  const hL = L / 2;

  // 1. Streamlined lower body profile (side view: z from front -hL to rear +hL)
  let bodyPts;
  if (isSuper) {
    bodyPts = [
      [-hL, cl + 0.05], [-hL + 0.08, cl + 0.24], [-hL + 0.45, cl + 0.38], [-hL + 1.15, belt],
      [hL - 0.95, belt + 0.06], [hL - 0.18, belt + 0.02], [hL, belt - 0.08], [hL - 0.04, cl + 0.08],
      [hL - 0.28, cl], [-hL + 0.25, cl],
    ];
  } else if (isSports) {
    bodyPts = [
      [-hL, cl + 0.08], [-hL + 0.10, cl + 0.32], [-hL + 0.55, cl + 0.48], [-hL + 1.35, belt],
      [hL - 0.85, belt + 0.04], [hL - 0.12, belt - 0.02], [hL, belt - 0.12], [hL - 0.06, cl + 0.06],
      [hL - 0.30, cl], [-hL + 0.22, cl],
    ];
  } else if (isSuv || isCross) {
    bodyPts = [
      [-hL, cl + 0.10], [-hL + 0.08, cl + 0.44], [-hL + 0.36, belt - 0.06], [-hL + 1.18, belt],
      [hL - 0.18, belt + 0.02], [hL, belt - 0.12], [hL - 0.06, cl + 0.08], [hL - 0.25, cl], [-hL + 0.22, cl],
    ];
  } else {
    // Sleek EV / hybrid fastback sedan
    bodyPts = [
      [-hL, cl + 0.08], [-hL + 0.10, cl + 0.34], [-hL + 0.48, belt - 0.08], [-hL + 1.25, belt],
      [hL - 0.55, belt + 0.02], [hL - 0.06, belt - 0.06], [hL, belt - 0.16], [hL - 0.06, cl + 0.06],
      [hL - 0.26, cl], [-hL + 0.22, cl],
    ];
  }
  g.add(extrudeProfile(THREE, bodyPts, W * 0.86, 0.09, paint));

  // 2. Aerodynamic tapered greenhouse (cabin + curved roofline + sloped windshield/fastback)
  let cabPts;
  if (isSuper) {
    cabPts = [[-hL + 1.05, belt - 0.02], [-hL + 1.85, H], [hL - 1.40, H - 0.02], [hL - 0.55, belt + 0.02]];
  } else if (isSports) {
    cabPts = [[-hL + 1.25, belt - 0.02], [-hL + 1.98, H], [hL - 1.35, H - 0.02], [hL - 0.38, belt]];
  } else if (isSuv) {
    cabPts = [[-hL + 1.12, belt - 0.02], [-hL + 1.72, H], [hL - 0.58, H - 0.02], [hL - 0.16, belt]];
  } else if (isCross) {
    cabPts = [[-hL + 1.14, belt - 0.02], [-hL + 1.78, H], [hL - 0.78, H - 0.04], [hL - 0.20, belt]];
  } else {
    cabPts = [[-hL + 1.15, belt - 0.02], [-hL + 1.90, H], [hL - 1.25, H - 0.02], [hL - 0.36, belt]];
  }
  // Outer glass canopy + slightly narrower painted roof cap
  g.add(extrudeProfile(THREE, cabPts, W * (isSuper ? 0.68 : isSports ? 0.70 : 0.75), 0.06, glass));
  const roofCapPts = [
    [cabPts[1][0] + 0.06, H - 0.04], [cabPts[1][0] + 0.14, H + 0.025],
    [cabPts[2][0] - 0.08, cabPts[2][1] + 0.02], [cabPts[2][0], cabPts[2][1] - 0.04],
  ];
  g.add(extrudeProfile(THREE, roofCapPts, W * (isSuper ? 0.62 : isSports ? 0.64 : 0.70), 0.03, paint));

  // 3. Lower aero skirt, front splitter & rear diffuser
  box(W * 0.94, 0.08, L * 0.94, darkTrim, 0, cl + 0.02, 0);
  box(W * 0.88, 0.10, 0.14, darkTrim, 0, cl + 0.08, -hL + 0.04); // front grille/splitter
  box(W * 0.82, 0.14, 0.12, darkTrim, 0, cl + 0.09, hL - 0.03);  // rear diffuser

  // Roof rails for SUVs/crossovers
  if (isSuv || isCross) {
    const rLen = cabPts[2][0] - cabPts[1][0];
    const rMid = (cabPts[1][0] + cabPts[2][0]) / 2;
    for (const sx of [-1, 1]) box(0.045, 0.05, rLen * 0.86, darkTrim, sx * W * 0.34, H + 0.04, rMid);
  }

  // GT rear wing & side air intakes for sports cars / supercars
  if (isSports || isSuper) {
    const wingY = belt + (isSuper ? 0.24 : 0.19);
    box(W * 0.90, 0.045, 0.25, darkTrim, 0, wingY, hL - 0.26, 0.08);
    for (const sx of [-1, 1]) {
      box(0.05, wingY - belt + 0.04, 0.15, darkTrim, sx * W * 0.28, (wingY + belt) / 2, hL - 0.26);
      box(0.05, 0.22, 0.58, darkTrim, sx * (W * 0.48), cl + 0.30, 0.25); // side aero intake
    }
  }

  // Aerodynamic side mirrors
  for (const sx of [-1, 1]) {
    box(0.16, 0.08, 0.12, paint, sx * (W * 0.52), belt + 0.06, cabPts[0][0] + 0.26);
  }

  // Sleek LED headlights & full-width / sculpted taillights
  const hlY = cl + (belt - cl) * 0.62;
  for (const sx of [-1, 1]) {
    box(W * 0.22, 0.065, 0.08, headMat, sx * W * 0.32, hlY, -hL + 0.06);
    box(W * 0.24, 0.065, 0.07, tailMat, sx * W * 0.32, belt - 0.09, hL - 0.03);
  }
  if (spec.id === 'ev' || isSuper || isCross) {
    box(W * 0.78, 0.04, 0.06, tailMat, 0, belt - 0.09, hL - 0.02);
  }

  // 4 sculpted alloy wheels + brake calipers
  const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, wheelW, 18);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(wheelR * 0.65, wheelR * 0.65, wheelW + 0.02, 12);
  rimGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(wheelR * 0.22, wheelR * 0.22, wheelW + 0.035, 10);
  hubGeo.rotateZ(Math.PI / 2);
  const wheelZ = L * 0.31, wheelX = W * 0.46;
  const frontPivots = [], spinMeshes = [];
  for (const [isFront, wz] of [[true, -wheelZ], [false, wheelZ]]) {
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * wheelX, wheelR, wz);
      const wheel = new THREE.Group();
      wheel.add(new THREE.Mesh(wheelGeo, tireMat), new THREE.Mesh(rimGeo, rimMat), new THREE.Mesh(hubGeo, caliperMat));
      pivot.add(wheel);
      g.add(pivot);
      if (isFront) frontPivots.push(pivot);
      spinMeshes.push(wheel);
    }
  }

  g.userData = { headMat, frontPivots, spinMeshes, wheelR };
  return g;
}

// Faceted wedge pickup: flat steel panels, a single ridge line from the nose to the tonneau,
// full-width light bars, flared square arches. Front is -Z, units are metres.
function buildSuperTruckMesh(THREE, spec) {
  const g = new THREE.Group();
  const L = spec.len, W = spec.wid, H = spec.h, hL = L / 2;
  const steel = new THREE.MeshStandardMaterial({ color: 0xc4c8cb, metalness: 0.38, roughness: 0.42, flatShading: true, side: THREE.DoubleSide });
  const trim = new THREE.MeshStandardMaterial({ color: 0x24272b, roughness: 0.8, metalness: 0.1 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x141c24, metalness: 0.4, roughness: 0.06, transparent: true, opacity: 0.88, flatShading: true });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x151618, roughness: 0.92 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x3a3e43, metalness: 0.6, roughness: 0.35 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf4f8ff, emissiveIntensity: 0.45, roughness: 0.1 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xd92626, emissive: 0xd91e1e, emissiveIntensity: 0.55, roughness: 0.2 });
  const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  const box = (w, h, d, mat, x, y, z) => { const m = add(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; };
  // Hull as a convex faceted solid: each cross-section is a hexagon [halfWidth at sill, at belt, at top].
  const cl = 0.30, sill = cl + 0.10, belt = 1.02;
  const peakZ = -hL + 2.35;                                 // the roof apex sits over the front seats
  const sections = [
    // z, top y, top half-width, belt half-width
    [-hL, 0.90, 0.80, 0.94],
    [-hL + 0.10, 0.98, 0.86, 0.99],
    [peakZ, H, 0.62, 1.0],
    [hL - 0.05, 1.08, 0.84, 1.0],
    [hL, 1.02, 0.82, 0.97],
  ];
  const ring = ([z, top, tw, bw]) => [
    [-bw * 0.94, sill, z], [-bw, belt - 0.08, z], [-tw, top, z],
    [tw, top, z], [bw, belt - 0.08, z], [bw * 0.94, sill, z],
  ].map(([x, y, zz]) => new THREE.Vector3(x * W / 2 / 1.0, y, zz));
  const rings = sections.map(ring), pos = [], idx = [];
  for (const r of rings) for (const v of r) pos.push(v.x, v.y, v.z);
  const n = 6;
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < n; k++) {
    const a = i * n + k, b = i * n + (k + 1) % n, c = (i + 1) * n + k, d = (i + 1) * n + (k + 1) % n;
    idx.push(a, c, b, b, c, d);
  }
  for (let k = 1; k + 1 < n; k++) { idx.push(0, k + 1, k); const e = (rings.length - 1) * n; idx.push(e, e + k, e + k + 1); }
  const hull = new THREE.BufferGeometry();
  hull.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  hull.setIndex(idx);
  const flat = hull.toNonIndexed(); flat.computeVertexNormals();
  add(flat, steel);
  // Glass canopy sampled on the hull facets (side planes and roof) so it sits just outside them.
  const hullAt = z => {
    let i = 0; while (i + 2 < sections.length && sections[i + 1][0] < z) i++;
    const [z0, t0, w0, b0] = sections[i], [z1, t1, w1, b1] = sections[i + 1], t = (z - z0) / (z1 - z0);
    return [t0 + (t1 - t0) * t, w0 + (w1 - w0) * t, b0 + (b1 - b0) * t];
  };
  const glassRing = z => {
    const [top, tw, bw] = hullAt(z), side = f => [bw + (tw - bw) * f, belt - 0.08 + (top - belt + 0.08) * f];
    const [lx, ly] = side(0.2), [ux, uy] = side(0.9), out = 1.012;
    return [[-lx * out, ly, z], [-ux * out, uy, z], [-tw * 0.86, top + 0.012, z], [tw * 0.86, top + 0.012, z], [ux * out, uy, z], [lx * out, ly, z]]
      .map(([x, y, zz]) => [x * W / 2, y, zz]);
  };
  const glassRings = [-hL + 0.78, peakZ, peakZ + 1.25].map(glassRing), gp = [], gi = [];
  for (const r of glassRings) for (const v of r) gp.push(...v);
  for (let i = 0; i + 1 < glassRings.length; i++) for (let k = 0; k < 5; k++) {
    const a0 = i * 6 + k, a1 = a0 + 1, c0 = a0 + 6, c1 = a0 + 7;
    gi.push(a0, c0, a1, a1, c0, c1);
  }
  const gg = new THREE.BufferGeometry();
  gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
  gg.setIndex(gi);
  const gflat = gg.toNonIndexed(); gflat.computeVertexNormals();
  add(gflat, glass).material.side = THREE.DoubleSide;
  // B-pillar seam between the doors (steel strip across the glass).
  for (const sx of [-1, 1]) box(0.03, 0.42, 0.06, steel, sx * W / 2 * 0.95, belt + 0.26, peakZ + 0.15);
  // Dark lower cladding, square wheel arches and bumpers.
  box(W * 0.98, 0.16, L * 0.96, trim, 0, cl + 0.06, 0);
  const wheelR = 0.44, wheelW = 0.32, wheelZ = 1.92, wheelX = W / 2 - 0.2;
  // Flat hexagonal arch plates around each wheel opening.
  const archShape = new THREE.Shape([[-0.78, 0.08], [-0.66, 0.78], [-0.38, 1.02], [0.38, 1.02], [0.66, 0.78], [0.78, 0.08]].map(([u, v]) => new THREE.Vector2(u, v)));
  archShape.holes.push(new THREE.Path([[-0.6, 0.08], [-0.52, 0.66], [-0.3, 0.9], [0.3, 0.9], [0.52, 0.66], [0.6, 0.08]].map(([u, v]) => new THREE.Vector2(u, v))));
  const archGeo = new THREE.ExtrudeGeometry(archShape, { depth: 0.04, bevelEnabled: false });
  archGeo.rotateY(Math.PI / 2);
  for (const wz of [-wheelZ + 0.12, wheelZ - 0.06]) for (const sx of [-1, 1]) {
    const m = add(archGeo, trim); m.position.set(sx * (W / 2 + 0.005) - (sx < 0 ? 0.04 : 0), 0, wz);
  }
  box(W * 0.96, 0.2, 0.12, trim, 0, cl + 0.16, -hL + 0.04);
  box(W * 0.96, 0.24, 0.12, trim, 0, cl + 0.18, hL - 0.04);
  // Full-width light bars front and rear.
  box(W * 0.92, 0.035, 0.04, headMat, 0, 0.95, -hL + 0.07);
  box(W * 0.9, 0.05, 0.04, tailMat, 0, 1.0, hL + 0.005);
  // Tonneau seam and tailgate line (decoration only).
  box(W * 0.82, 0.012, 0.02, trim, 0, 1.36, peakZ + 1.2);
  box(W * 0.9, 0.012, 0.02, trim, 0, 0.62, hL + 0.005);
  // Wheels: chunky off-road tyres with flat aero covers.
  const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, wheelW, 20); wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(wheelR * 0.68, wheelR * 0.68, wheelW + 0.02, 8); rimGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(wheelR * 0.16, wheelR * 0.16, wheelW + 0.035, 6); hubGeo.rotateZ(Math.PI / 2);
  const frontPivots = [], spinMeshes = [];
  for (const [isFront, wz] of [[true, -wheelZ + 0.12], [false, wheelZ - 0.06]]) for (const sx of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.position.set(sx * wheelX, wheelR, wz);
    const wheel = new THREE.Group();
    wheel.add(new THREE.Mesh(wheelGeo, tireMat), new THREE.Mesh(rimGeo, rimMat), new THREE.Mesh(hubGeo, steel));
    pivot.add(wheel); g.add(pivot);
    if (isFront) frontPivots.push(pivot);
    spinMeshes.push(wheel);
  }
  g.name = 'super-truck';
  g.userData = { headMat, frontPivots, spinMeshes, wheelR };
  return g;
}

function extractB1Stalls(zhiliInterior) {
  const b1 = zhiliInterior?.floors?.[0];
  const lines = b1?.stallLines || [];
  const t = zhiliInterior?.transform;
  if (!b1 || !t || lines.length < 4) return [];
  const toWorld = (x, y) => [t.a * x - t.b * y + t.tx, t.b * x + t.a * y + t.tz];
  const walls = b1.walls || [];
  const nearWall = (cx, cy) => walls.some(w => cx >= w[0] - 0.7 && cx <= w[2] + 0.7 && cy >= w[1] - 0.7 && cy <= w[3] + 0.7);
  const stalls = [];
  for (let i = 0; i + 3 < lines.length; i += 4) {
    const s = lines.slice(i, i + 4);
    const x0 = Math.min(...s.map(r => r[0])), x1 = Math.max(...s.map(r => r[2]));
    const y0 = Math.min(...s.map(r => r[1])), y1 = Math.max(...s.map(r => r[3]));
    const dx = x1 - x0, dy = y1 - y0;
    if (Math.max(dx, dy) < 4.2 || Math.min(dx, dy) < 2.0) continue;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    if (nearWall(cx, cy)) continue;
    const [wx, wz] = toWorld(cx, cy);
    const [ax, az] = dx >= dy ? toWorld(cx + 1, cy) : toWorld(cx, cy + 1);
    const dirX = ax - wx, dirZ = az - wz;
    let yaw = Math.atan2(-dirX, -dirZ);
    if (Math.random() < 0.5) yaw += Math.PI;
    stalls.push({ x: wx, z: wz, yaw });
  }
  return stalls;
}

export function createGarageCars(THREE, parent, campus, terrain) {
  const data = campus.planInteriors?.[444867693] ?? campus.zhiliInterior;
  const building = [...(campus.places || []), ...(campus.buildings || [])].find(b => b.osm === 444867693);
  const group = new THREE.Group();
  group.name = 'zhili-b1-garage-cars';
  parent.add(group);
  const cars = [];
  if (!data || !building) {
    return { group, cars, nearest, blocked, stepCar, spawnLimited, removeLimited, spawnSuperTruck, removeSuperTruck: removeLimited, limitedModels: [SUPER_TRUCK, ...LIMITED_MODELS] };
  }
  const b1Y = terrain.platformHeight(building) + (data.floors[0]?.level ?? -3.6) + 0.08;
  const stalls = extractB1Stalls(data);
  for (let i = stalls.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [stalls[i], stalls[j]] = [stalls[j], stalls[i]];
  }
  const sportsCount = Math.min(stalls.length, 2 + Math.floor(Math.random() * 2)); // 2-3 sports cars
  const totalCount = Math.min(stalls.length, 11 + Math.floor(Math.random() * 4)); // 11-14 cars total

  for (let i = 0; i < totalCount; i++) {
    const isSports = i < sportsCount;
    const pool = isSports ? SPORTS_MODELS : POPULAR_MODELS;
    const spec = pool[Math.floor(Math.random() * pool.length)];
    const color = spec.colors[Math.floor(Math.random() * spec.colors.length)];
    const mesh = buildCarMesh(THREE, spec, color);
    const st = stalls[i];
    mesh.position.set(st.x, b1Y, st.z);
    mesh.rotation.y = st.yaw;
    group.add(mesh);
    cars.push({
      id: `car-${i + 1}`,
      label: `${spec.label}（極速 ${spec.maxKmh} km/h）`,
      spec,
      color,
      mesh,
      x: st.x,
      y: b1Y,
      z: st.z,
      yaw: st.yaw,
      steer: 0,
    });
  }

  function nearest(x, z, y, maxDist = 4.0, exclude = null) {
    let best = null, bestD = maxDist;
    for (const c of cars) {
      if (c === exclude) continue;
      if (Math.abs(y - c.y) > 2.0) continue;
      const d = Math.hypot(x - c.x, z - c.z);
      if (d < bestD) { best = c; bestD = d; }
    }
    return best;
  }

  function blocked(x, z, r, y, exclude = null) {
    for (const c of cars) {
      if (c === exclude) continue;
      if (Math.abs(y - c.y) > 1.8) continue;
      const dx = x - c.x, dz = z - c.z;
      if (dx * dx + dz * dz > 16) continue;
      const cos = Math.cos(c.yaw), sin = Math.sin(c.yaw);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      const hw = c.spec.wid / 2 + r * 0.85;
      const hl = c.spec.len / 2 + r * 0.85;
      if (Math.abs(lx) < hw && Math.abs(lz) < hl) return true;
    }
    return false;
  }

  function stepCar(motion, dt, throttle, steerInput, car, onRoad, indoor) {
    const cap = car.spec.topSpeed; // <= 75 km/h regular, <= 85 km/h sports, 86–100 km/h developer-only limited models
    const maxF = indoor ? Math.min(9.5, cap) : (onRoad ? cap : Math.min(13.5, cap * 0.72));
    const maxR = -5.5;
    if (throttle > 0.05) {
      motion.speed = Math.min(maxF, motion.speed + car.spec.accel * throttle * dt);
    } else if (throttle < -0.05) {
      if (motion.speed > 0.4) motion.speed = Math.max(0, motion.speed + 18.0 * throttle * dt);
      else motion.speed = Math.max(maxR, motion.speed + 7.5 * throttle * dt);
    } else {
      const drag = Math.min(Math.abs(motion.speed), 5.5 * dt);
      motion.speed -= Math.sign(motion.speed) * drag;
    }
    if (Math.abs(motion.speed) > 0.15) {
      const dir = motion.speed >= 0 ? 1 : -1;
      const turnRate = 1.95 * Math.min(1, Math.abs(motion.speed) / 3.2);
      motion.heading -= steerInput * turnRate * dir * dt;
    }
    car.steer += (-steerInput * 0.42 - car.steer) * Math.min(1, dt * 10);
    for (const p of car.mesh.userData.frontPivots) p.rotation.y = car.steer;
    const spin = -(motion.speed * dt) / car.mesh.userData.wheelR;
    for (const w of car.mesh.userData.spinMeshes) w.rotation.x += spin;
    car.mesh.userData.headMat.emissiveIntensity = 1.4;
    return {
      dx: -Math.sin(motion.heading) * motion.speed * dt,
      dz: -Math.cos(motion.heading) * motion.speed * dt,
    };
  }

  // Developer-only limited models (超級卡車 and the named supercars). At most one is on the map:
  // summoning another removes the previous one; summoning the same one moves it to (x,y,z).
  function spawnLimited(id, x, y, z, yaw) {
    const spec = [SUPER_TRUCK, ...LIMITED_MODELS].find(s => s.id === id);
    if (!spec) return null;
    let car = cars.find(c => c.spec === spec);
    if (!car) {
      removeLimited();
      const mesh = spec === SUPER_TRUCK ? buildSuperTruckMesh(THREE, spec) : buildLimitedCarMesh(THREE, spec);
      group.add(mesh);
      car = { id: spec.id, label: `${spec.label}（開發者限定 · 極速 ${spec.maxKmh} km/h）`, spec, mesh, x, y, z, yaw, steer: 0 };
      cars.push(car);
    }
    Object.assign(car, { x, y, z, yaw, steer: 0 });
    car.mesh.position.set(x, y, z);
    car.mesh.rotation.set(0, yaw, 0);
    return car;
  }
  function removeLimited() {
    for (let i = cars.length - 1; i >= 0; i--) if (cars[i].spec.limited) { group.remove(cars[i].mesh); cars.splice(i, 1); }
  }
  function spawnSuperTruck(x, y, z, yaw) { return spawnLimited(SUPER_TRUCK.id, x, y, z, yaw); }

  return { group, cars, nearest, blocked, stepCar, spawnLimited, removeLimited, spawnSuperTruck, removeSuperTruck: removeLimited, limitedModels: [SUPER_TRUCK, ...LIMITED_MODELS] };
}

// Drive-route scene (drive.html): every garage model plus the developer-only truck, so a car
// driven out of the Yanchao gate keeps its model and colour on the road to Heping.
// The developer-only supercars may drive the highway too (user 2026-12-04).
export const DRIVE_MODELS = [...POPULAR_MODELS, ...SPORTS_MODELS, SUPER_TRUCK, ...LIMITED_MODELS];
export function buildVehicleMesh(THREE, id, color) {
  const spec = DRIVE_MODELS.find(m => m.id === id);
  if (!spec) return null;
  const mesh = spec === SUPER_TRUCK ? buildSuperTruckMesh(THREE, spec)
    : spec.limited ? buildLimitedCarMesh(THREE, spec)
    : buildCarMesh(THREE, spec, color ?? spec.colors[0]);
  return { spec, mesh };
}

// Zhili B1 underground garage random parked & drivable cars (user 2026-11-29).
// Sleek aerodynamic ExtrudeGeometry profiles modeled after recent popular cars (SUVs, EV fastbacks,
// crossovers, hybrid sedans) and 2-3 sports cars / supercars with per-model speed caps (<=75 km/h
// for regular cars, up to 85 km/h for sports cars).

import { LIMITED_MODELS, buildLimitedCarMesh } from './limited-cars.js';
import { withGlbModel } from './glb-car.js';
import { ZX_SPEC, buildZxMesh } from './zx/zx-car.js';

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
// NKNU inter-campus shuttle bus (高師大校車): allowed on both highway and surface routes,
// parked near each campus gate so visitors at either campus can drive it out through the gate.
export const SCHOOL_BUS = { id: 'school-bus', label: '高師大校車', style: 'bus', bus: true, len: 10.6, wid: 2.48, h: 3.25, maxKmh: 65, topSpeed: 65 * KMH, accel: 5.4, colors: [0xf2f0ea] };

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

// The detailed models are Blender files (vehicles/everyday); the extruded build below only stands in while they load.
function buildCarMesh(THREE, spec, colorHex) {
  return withGlbModel(THREE, buildPlainCarMesh(THREE, spec, colorHex), `everyday/${spec.id}.glb`, colorHex);
}
function buildPlainCarMesh(THREE, spec, colorHex) {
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

// Faceted stainless-steel electric pickup wedge (no brand marks).
// Front is -Z, ground is Y = 0, units are metres.
function buildSuperTruckMesh(THREE, spec) {
  return withGlbModel(THREE, buildPlainSuperTruck(THREE, spec), 'limited/super-truck.glb', null);
}

function buildPlainSuperTruck(THREE, spec) {
  const g = new THREE.Group();
  const L = spec.len, W = spec.wid, H = spec.h, hL = L / 2, halfW = W / 2;

  const steel = new THREE.MeshPhysicalMaterial({ color: 0xd6dbe0, metalness: 0.48, roughness: 0.30, clearcoat: 0.28, flatShading: true });
  const steelDark = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 0.55, roughness: 0.36, flatShading: true });
  const trim = new THREE.MeshStandardMaterial({ color: 0x1b1e22, roughness: 0.82, metalness: 0.10 });
  const tonneauMat = new THREE.MeshStandardMaterial({ color: 0x1e2126, roughness: 0.70, metalness: 0.18, flatShading: true });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x0d151d, metalness: 0.18, roughness: 0.08, clearcoat: 0.9, flatShading: true });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.90, metalness: 0.04 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x2d3138, metalness: 0.55, roughness: 0.35 });
  const rimAccent = new THREE.MeshStandardMaterial({ color: 0x4b515b, metalness: 0.6, roughness: 0.3 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf4f8ff, emissiveIntensity: 0.75, roughness: 0.1 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xe61c24, emissive: 0xe61515, emissiveIntensity: 0.80, roughness: 0.18 });

  const add = (geo, mat) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };
  const box = (w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = add(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    return m;
  };

  // Key longitudinal coordinates (front = -hL, rear = +hL)
  const cl = 0.34;
  const frontWheelZ = -hL + 1.04;
  const rearWheelZ = hL - 1.02;
  const wheelR = 0.43, wheelW = 0.31;
  const hoodEndZ = -hL + 0.92;
  const peakZ = -hL + 2.38;     // sharp triangular roof apex over front seats
  const cabRearZ = peakZ + 1.28; // rear edge of cabin glass / start of tonneau bed

  // Helper to build a faceted loft with outward CCW normals (from +Z)
  const buildFacetedLoft = (rings, mats, toneFn, frontTone, rearTone) => {
    const n = rings[0].length, pos = [], groups = {};
    for (const r of rings) for (const v of r) pos.push(v[0], v[1], v[2]);
    const push = (t, a, b, c) => { (groups[t] ||= []).push(a, b, c); };
    for (let i = 0; i + 1 < rings.length; i++) {
      for (let k = 0; k < n; k++) {
        const k1 = (k + 1) % n;
        const a0 = i * n + k, a1 = i * n + k1, c0 = (i + 1) * n + k, c1 = (i + 1) * n + k1;
        const t = toneFn(i, k);
        if (!t) continue;
        push(t, a0, a1, c0);
        push(t, a1, c1, c0);
      }
    }
    const r0 = rings[0], c0i = pos.length / 3;
    let cx = 0, cy = 0, cz = 0;
    for (const v of r0) { cx += v[0]; cy += v[1]; cz += v[2]; }
    pos.push(cx / n, cy / n, cz / n);
    for (let k = 0; k < n; k++) push(frontTone, c0i, (k + 1) % n, k);
    const rL = rings[rings.length - 1], last = (rings.length - 1) * n, cLi = pos.length / 3;
    cx = cy = cz = 0;
    for (const v of rL) { cx += v[0]; cy += v[1]; cz += v[2]; }
    pos.push(cx / n, cy / n, cz / n);
    for (let k = 0; k < n; k++) push(rearTone, cLi, last + k, last + (k + 1) % n);
    for (const [t, idx] of Object.entries(groups)) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      const flat = geo.toNonIndexed();
      flat.computeVertexNormals();
      add(flat, mats[t]);
    }
  };

  // Exoskeleton sections: [z, sillY, beltY, topY, sillFrac, beltFrac, topFrac, topMat]
  // Notice the crisp continuous beltline crease rising gently from front (1.02) to rear tailgate (1.28),
  // and the straight roof triangle peaking at peakZ (H = 1.79) then sloping to tailgate (1.28).
  const secs = [
    [-hL,         cl + 0.14, 1.00, 1.00, 0.86, 0.94, 0.86, 'steel'],
    [-hL + 0.16,  cl + 0.04, 1.04, 1.06, 0.92, 0.99, 0.90, 'steel'],
    [hoodEndZ,    cl,        1.09, 1.24, 0.95, 1.00, 0.86, 'glass'],
    [peakZ,       cl,        1.14, H,    0.95, 1.00, 0.64, 'glass'],
    [cabRearZ,    cl,        1.20, 1.54, 0.95, 1.00, 0.72, 'tonneau'],
    [hL - 0.06,   cl + 0.04, 1.26, 1.28, 0.94, 1.00, 0.84, 'steel'],
    [hL,          cl + 0.14, 1.24, 1.24, 0.88, 0.96, 0.84, 'steel'],
  ];

  // Build 8-point CCW rings (bottom-center -> right sill -> right belt -> right top -> left top -> left belt -> left sill)
  const rings = secs.map(([zz, sY, bY, tY, sF, bF, tF]) => [
    [0, sY, zz],
    [sF * halfW, sY + 0.02, zz],
    [bF * halfW, bY, zz],
    [tF * halfW, tY, zz],
    [-tF * halfW, tY, zz],
    [-bF * halfW, bY, zz],
    [-sF * halfW, sY + 0.02, zz],
  ]);

  // Note: 7 vertices per ring -> segments:
  // 0: bottom-right, 1: right lower door (steel), 2: right upper greenhouse/sail (steel/glass),
  // 3: top surface (hood/windshield/tonneau), 4: left upper greenhouse/sail, 5: left lower door, 6: bottom-left
  buildFacetedLoft(
    rings,
    { steel, glass, tonneau: tonneauMat, trim },
    (i, seg) => {
      if (seg === 0 || seg === 6) return 'trim';
      if (seg === 3) return secs[i][7]; // hood (steel) -> windshield/roof (glass) -> tonneau (dark slatted)
      return 'steel';
    },
    'steel',
    'steel'
  );

  // Flush dark side windows inset cleanly on the sloped upper cabin facets (between hoodEndZ and cabRearZ)
  const interpSec = zz => {
    let i = 0;
    while (i + 2 < secs.length && secs[i + 1][0] < zz) i++;
    const a = secs[i], b = secs[i + 1], t = (zz - a[0]) / (b[0] - a[0]);
    return a.map((v, k) => typeof v === 'number' ? v + (b[k] - v) * t : v);
  };
  const sideWinPt = (zz, frac, s) => {
    const [, , bY, tY, , bF, tF] = interpSec(zz);
    const x = (bF + (tF - bF) * frac) * halfW + 0.012;
    const y = bY + (tY - bY) * frac;
    return [s * x, y, zz];
  };
  const addQuad = (p0, p1, p2, p3, mat) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([...p0, ...p1, ...p2, ...p0, ...p2, ...p3], 3));
    geo.computeVertexNormals();
    const m = add(geo, mat);
    m.material.side = THREE.DoubleSide;
  };
  for (const s of [-1, 1]) {
    // Front door window (triangle-trapezoid)
    addQuad(
      sideWinPt(hoodEndZ + 0.16, 0.08, s),
      sideWinPt(peakZ - 0.05, 0.08, s),
      sideWinPt(peakZ - 0.05, 0.86, s),
      sideWinPt(hoodEndZ + 0.34, 0.56, s),
      glass
    );
    // Rear door window (trapezoid tapering into the stainless sail pillar)
    addQuad(
      sideWinPt(peakZ + 0.08, 0.08, s),
      sideWinPt(cabRearZ - 0.04, 0.08, s),
      sideWinPt(cabRearZ - 0.10, 0.72, s),
      sideWinPt(peakZ + 0.08, 0.86, s),
      glass
    );
    // Iconic triangular black side mirror on angled stalk
    const mBase = sideWinPt(hoodEndZ + 0.28, 0.10, s);
    box(0.14, 0.03, 0.04, trim, mBase[0] + s * 0.05, mBase[1] + 0.01, mBase[2], 0, 0, s * 0.15);
    const tri = new THREE.Shape([new THREE.Vector2(0, -0.05), new THREE.Vector2(0.19, 0.01), new THREE.Vector2(0.02, 0.08)]);
    const mirGeo = new THREE.ExtrudeGeometry(tri, { depth: 0.09, bevelEnabled: false });
    mirGeo.translate(0, 0, -0.045);
    const mir = add(mirGeo, trim);
    mir.position.set(mBase[0] + s * 0.08, mBase[1] + 0.02, mBase[2] + 0.02);
    if (s < 0) mir.scale.x = -1;
  }

  // Tonneau vault slats (subtle horizontal ribs on the dark rear bed cover)
  for (let i = 1; i <= 7; i++) {
    const zz = cabRearZ + (hL - 0.14 - cabRearZ) * (i / 8);
    const [, , , tY, , , tF] = interpSec(zz);
    box(tF * W * 0.94, 0.016, 0.03, steelDark, 0, tY + 0.008, zz);
  }

  // Lower black rocker cladding + integrated trapezoidal wheel-arch flares (flush & ABOVE ground!)
  box(W * 0.96, 0.14, L * 0.96, trim, 0, cl + 0.05, 0);
  // Trapezoidal arch frame shape (outer bottom starts at y = cl = 0.34, NEVER touching/below ground!)
  const archOuter = [[-0.64, cl], [-0.52, 0.86], [-0.30, 0.98], [0.30, 0.98], [0.52, 0.86], [0.64, cl]];
  const archInner = [[-0.50, cl], [-0.42, 0.77], [-0.24, 0.88], [0.24, 0.88], [0.42, 0.77], [0.50, cl]];
  const archShape = new THREE.Shape(archOuter.map(([u, v]) => new THREE.Vector2(u, v)));
  archShape.holes.push(new THREE.Path(archInner.map(([u, v]) => new THREE.Vector2(u, v))));
  const archGeo = new THREE.ExtrudeGeometry(archShape, { depth: 0.06, bevelEnabled: false });
  archGeo.rotateY(Math.PI / 2);

  // Dark inner wheel-well backing plates so the arches read as deep dark cutouts
  const wellBackGeo = new THREE.Shape(archInner.map(([u, v]) => new THREE.Vector2(u, v)));
  const wellBack = new THREE.ShapeGeometry(wellBackGeo);
  wellBack.rotateY(Math.PI / 2);

  for (const wz of [frontWheelZ, rearWheelZ]) {
    for (const s of [-1, 1]) {
      const flare = add(archGeo, trim);
      flare.position.set(s * (halfW - 0.01) - (s < 0 ? 0.06 : 0), 0, wz);
      const back = add(wellBack, trim);
      back.position.set(s * (halfW - 0.025), 0, wz);
      back.material.side = THREE.DoubleSide;
    }
  }

  // Front & rear rugged matte-black bumpers + skid plates
  box(W * 0.94, 0.24, 0.16, trim, 0, cl + 0.14, -hL + 0.04);
  box(W * 0.62, 0.10, 0.14, steelDark, 0, cl + 0.02, -hL + 0.08, 0.35);
  box(W * 0.94, 0.26, 0.16, trim, 0, cl + 0.16, hL - 0.04);

  // Iconic full-width razor-thin white LED DRL lightbar (front) & red LED lightbar (rear)
  box(W * 0.92, 0.036, 0.05, headMat, 0, 1.00, -hL - 0.005);
  // Subtle recessed low-beam headlights in the matte-black front bumper
  for (const s of [-1, 1]) box(0.22, 0.045, 0.04, headMat, s * 0.66, cl + 0.20, -hL - 0.025);
  // Full-width red taillight bar across rear tailgate lip
  box(W * 0.92, 0.048, 0.05, tailMat, 0, 1.24, hL + 0.005);

  // Chunky off-road wheels with 7-spoke geometric aero wheel covers
  const tirePts = [
    new THREE.Vector2(wheelR * 0.62, -wheelW * 0.44),
    new THREE.Vector2(wheelR * 0.92, -wheelW * 0.50),
    new THREE.Vector2(wheelR, -wheelW * 0.38),
    new THREE.Vector2(wheelR, wheelW * 0.38),
    new THREE.Vector2(wheelR * 0.92, wheelW * 0.50),
    new THREE.Vector2(wheelR * 0.62, wheelW * 0.44),
  ];
  const tireGeo = new THREE.LatheGeometry(tirePts, 24); tireGeo.rotateZ(Math.PI / 2);
  const dishGeo = new THREE.CylinderGeometry(wheelR * 0.64, wheelR * 0.64, wheelW * 0.88, 14); dishGeo.rotateZ(Math.PI / 2);
  const capGeo = new THREE.CylinderGeometry(wheelR * 0.20, wheelR * 0.24, wheelW + 0.03, 7); capGeo.rotateZ(Math.PI / 2);
  const frontPivots = [], spinMeshes = [];
  const wheelX = halfW - wheelW / 2 - 0.01;
  for (const [isFront, wz] of [[true, frontWheelZ], [false, rearWheelZ]]) {
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(s * wheelX, wheelR, wz);
      const wheel = new THREE.Group();
      wheel.add(new THREE.Mesh(tireGeo, tireMat), new THREE.Mesh(dishGeo, rimMat), new THREE.Mesh(capGeo, rimAccent));
      // 7 geometric aero cover blades
      for (let i = 0; i < 7; i++) {
        const ang = (i / 7) * Math.PI * 2;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.025, wheelR * 0.52, 0.075), rimAccent);
        blade.position.set(s * (wheelW * 0.46), Math.cos(ang) * wheelR * 0.38, Math.sin(ang) * wheelR * 0.38);
        blade.rotation.x = ang;
        wheel.add(blade);
      }
      pivot.add(wheel);
      g.add(pivot);
      if (isFront) frontPivots.push(pivot);
      spinMeshes.push(wheel);
    }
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
    return { group, cars, nearest, blocked, stepCar, spawnLimited, spawnVisitor, removeLimited, spawnSuperTruck, removeSuperTruck: removeLimited, limitedModels: [ZX_SPEC, SUPER_TRUCK, ...LIMITED_MODELS], updateVisibility: () => {} };
  }
  const b1Y = terrain.platformHeight(building) + (data.floors[0]?.level ?? -3.6) + 0.08;
  // 地下 B1 的範圍（致理輪廓外推 6 m）：停在這裡的車從地面上看不到，鏡頭遠離時不必繪製。
  const ringX = building.ring.map(v => v[0]), ringZ = building.ring.map(v => v[1]);
  const b1Box = [Math.min(...ringX) - 6, Math.min(...ringZ) - 6, Math.max(...ringX) + 6, Math.max(...ringZ) + 6];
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
    const absV = Math.abs(motion.speed);
    // Fix 1 & 2 (2026-12-12): progressive steering damping + speed-sensitive steering softening
    // so high-speed campus driving stays composed without losing low-speed U-turn agility.
    car.steerSmooth = car.steerSmooth ?? 0;
    const smoothRate = absV > 12 ? 7.5 : 11.5;
    car.steerSmooth += (steerInput - car.steerSmooth) * Math.min(1, dt * smoothRate);
    if (absV > 0.15) {
      const dir = motion.speed >= 0 ? 1 : -1;
      const speedSoften = Math.min(1, 12.5 / Math.max(12.5, absV));
      const turnRate = 1.95 * Math.min(1, absV / 3.2) * speedSoften;
      motion.heading -= car.steerSmooth * turnRate * dir * dt;
    }
    car.steer += (-car.steerSmooth * 0.42 - car.steer) * Math.min(1, dt * 10);
    for (const p of car.mesh.userData.frontPivots) p.rotation.y = car.steer;
    const spin = -(motion.speed * dt) / car.mesh.userData.wheelR;
    for (const w of car.mesh.userData.spinMeshes) w.rotation.x += spin;
    car.mesh.userData.headMat.emissiveIntensity = 1.4;
    car.mesh.userData.onStep?.(car);
    return {
      dx: -Math.sin(motion.heading) * motion.speed * dt,
      dz: -Math.cos(motion.heading) * motion.speed * dt,
    };
  }

  // Developer-only limited models (超級卡車 and the named supercars). At most one is on the map:
  // summoning another removes the previous one; summoning the same one moves it to (x,y,z).
  function spawnLimited(id, x, y, z, yaw) {
    const spec = [ZX_SPEC, SUPER_TRUCK, ...LIMITED_MODELS].find(s => s.id === id);
    if (!spec) return null;
    let car = cars.find(c => c.spec === spec && !c.secret);
    if (!car) {
      removeLimited();
      const mesh = spec === ZX_SPEC ? buildZxMesh(THREE, spec) : spec === SUPER_TRUCK ? buildSuperTruckMesh(THREE, spec) : buildLimitedCarMesh(THREE, spec);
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
    for (let i = cars.length - 1; i >= 0; i--) if (cars[i].spec.limited && !cars[i].secret) { group.remove(cars[i].mesh); cars.splice(i, 1); }
  }
  function spawnSuperTruck(x, y, z, yaw) { return spawnLimited(SUPER_TRUCK.id, x, y, z, yaw); }
  // A car or school bus arriving from the drive (drive.html → campus gate): the same model and colour that left.
  function spawnVisitor(id, color, x, y, z, yaw) {
    const all = [...POPULAR_MODELS, ...SPORTS_MODELS, SCHOOL_BUS];
    const spec = all.find(s => s.id === id);
    if (!spec) return spawnLimited(id, x, y, z, yaw);
    for (let i = cars.length - 1; i >= 0; i--) if (cars[i].id === 'visitor') { group.remove(cars[i].mesh); cars.splice(i, 1); }
    const col = color ?? spec.colors[0];
    const mesh = spec === SCHOOL_BUS ? buildSchoolBusMesh(THREE, spec) : buildCarMesh(THREE, spec, col);
    mesh.position.set(x, y, z); mesh.rotation.y = yaw;
    group.add(mesh);
    const car = { id: 'visitor', label: `${spec.label}（極速 ${spec.maxKmh} km/h）`, spec, color: col, mesh, x, y, z, yaw, steer: 0 };
    cars.push(car);
    return car;
  }
  // Campus shuttle bus parked near the main gate (walk up and press E to drive out through the gate).
  function spawnCampusBus(x, y, z, yaw) {
    if (cars.some(c => c.id === 'campus-bus')) return cars.find(c => c.id === 'campus-bus');
    const mesh = buildSchoolBusMesh(THREE, SCHOOL_BUS);
    mesh.position.set(x, y, z); mesh.rotation.y = yaw;
    group.add(mesh);
    const bus = { id: 'campus-bus', label: `${SCHOOL_BUS.label}（極速 ${SCHOOL_BUS.maxKmh} km/h）`, spec: SCHOOL_BUS, color: SCHOOL_BUS.colors[0], mesh, x, y, z, yaw, steer: 0 };
    cars.push(bus);
    return bus;
  }

  /**
   * 效能（使用者 2026-12-09）：鏡頭離致理 B1 超過 showDistance 公尺時，隱藏還停在 B1 的車。
   * 只影響本群組裡、位於 B1 高度且在致理範圍內的車；開出車庫的車、校車、正在駕駛的車（keep）照常顯示。
   * forceShow：開發者剖面（floor cut）等需要從遠處看進地下室時傳 true。
   */
  function updateVisibility(viewX, viewZ, keep = null, forceShow = false, showDistance = 45) {
    const dx = Math.max(b1Box[0] - viewX, 0, viewX - b1Box[2]);
    const dz = Math.max(b1Box[1] - viewZ, 0, viewZ - b1Box[3]);
    const far = !forceShow && Math.hypot(dx, dz) > showDistance;
    if (campus.zhiliGarage) campus.zhiliGarage.group.visible = !far;
    for (const c of cars) {
      const m = c.mesh;
      if (m.parent !== group) continue;
      const p = m.position;
      const parkedInB1 = p.y < b1Y + 1.5 && p.x > b1Box[0] && p.x < b1Box[2] && p.z > b1Box[1] && p.z < b1Box[3];
      m.visible = !(far && parkedInB1 && c !== keep);
    }
  }

  return { group, cars, nearest, blocked, stepCar, spawnLimited, spawnVisitor, spawnCampusBus, removeLimited, updateVisibility, spawnSuperTruck, removeSuperTruck: removeLimited, limitedModels: [ZX_SPEC, SUPER_TRUCK, ...LIMITED_MODELS] };
}

export function buildSchoolBusMesh(THREE, spec = SCHOOL_BUS) {
  const g = new THREE.Group();
  const L = spec.len, W = spec.wid, H = spec.h, hL = L / 2;
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf2f0ea, metalness: 0.25, roughness: 0.35 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0x4e6b5c, metalness: 0.2, roughness: 0.45 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xc9a96e, metalness: 0.35, roughness: 0.35 });
  const darkTrim = new THREE.MeshStandardMaterial({ color: 0x1e2328, roughness: 0.72 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x182733, metalness: 0.35, roughness: 0.1, transparent: true, opacity: 0.86 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x17181b, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd0d6dc, metalness: 0.8, roughness: 0.25 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff8ea, emissive: 0xfff4d4, emissiveIntensity: 0.5, roughness: 0.15 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xd92626, emissive: 0xd91e1e, emissiveIntensity: 0.55, roughness: 0.2 });

  const addBox = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
  };
  // Main coach body + rounded roof cap + AC unit
  addBox(W, H - 0.52, L, bodyMat, 0, 0.48 + (H - 0.52) / 2, 0);
  addBox(W - 0.18, 0.14, L - 0.35, bodyMat, 0, H + 0.02, 0);
  addBox(1.55, 0.26, 3.6, new THREE.MeshStandardMaterial({ color: 0xd8dcd9, roughness: 0.5 }), 0, H + 0.18, -0.3);
  // NKNU Morandi sage + gold livery bands
  addBox(W + 0.03, 0.36, L + 0.02, stripeMat, 0, 1.12, 0);
  addBox(W + 0.04, 0.09, L + 0.03, goldMat, 0, 1.35, 0);
  // Front & rear bumpers
  addBox(W + 0.06, 0.36, 0.24, darkTrim, 0, 0.54, -hL - 0.06);
  addBox(W + 0.06, 0.36, 0.22, darkTrim, 0, 0.54, hL + 0.05);
  // Panoramic side windows, front windshield & rear window
  addBox(W + 0.03, 1.12, L - 1.1, glassMat, 0, 2.26, 0.1);
  addBox(W - 0.18, 1.48, 0.08, glassMat, 0, 2.15, -hL - 0.01);
  addBox(W - 0.32, 0.96, 0.08, glassMat, 0, 2.32, hL + 0.01);
  // Window pillars
  for (let z = -hL + 1.4; z <= hL - 1.2; z += 1.65) addBox(W + 0.05, 1.14, 0.11, darkTrim, 0, 2.26, z);
  // Side mirrors
  for (const sgn of [-1, 1]) {
    addBox(0.28, 0.06, 0.06, darkTrim, sgn * (W / 2 + 0.14), 2.38, -hL + 0.12);
    addBox(0.08, 0.38, 0.18, darkTrim, sgn * (W / 2 + 0.28), 2.22, -hL + 0.05);
  }
  // LED destination board (front)
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#14171a'; ctx.fillRect(0, 0, 512, 96);
    ctx.fillStyle = '#ffbe4f'; ctx.font = 'bold 46px "PingFang TC","Noto Sans TC",sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('高師大校車  燕巢 ⇄ 和平', 256, 50);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const ledMat = new THREE.MeshBasicMaterial({ map: tex });
    const led = new THREE.Mesh(new THREE.PlaneGeometry(1.78, 0.34), ledMat);
    led.position.set(0, 2.98, -hL - 0.03); led.rotation.y = Math.PI; g.add(led);
  }
  // Headlights & taillights
  for (const sgn of [-1, 1]) {
    addBox(0.42, 0.2, 0.08, headMat, sgn * (W / 2 - 0.34), 0.92, -hL - 0.03);
    addBox(0.36, 0.34, 0.08, tailMat, sgn * (W / 2 - 0.28), 1.04, hL + 0.03);
  }
  // Wheels (front steerable, rear dual-width)
  const wheelR = 0.50, spinMeshes = [], frontPivots = [];
  const wheelPositions = [[-W / 2 + 0.14, -hL + 1.95, true], [W / 2 - 0.14, -hL + 1.95, true], [-W / 2 + 0.16, hL - 2.35, false], [W / 2 - 0.16, hL - 2.35, false]];
  for (const [wx, wz, isFront] of wheelPositions) {
    const pivot = new THREE.Group(); pivot.position.set(wx, wheelR, wz);
    const spin = new THREE.Group();
    const w = isFront ? 0.30 : 0.42;
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(wheelR, wheelR, w, 20), tireMat); tire.rotation.z = Math.PI / 2;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(wheelR * 0.58, wheelR * 0.58, w + 0.02, 16), rimMat); rim.rotation.z = Math.PI / 2;
    spin.add(tire, rim); pivot.add(spin); g.add(pivot);
    spinMeshes.push(spin); if (isFront) frontPivots.push(pivot);
  }
  g.userData = { spinMeshes, frontPivots, headMat, tailMat, wheelR };
  return g;
}

// Drive-route scene (drive.html): every garage model, the NKNU school bus, plus developer-only
// limited models, so any vehicle driven out of a campus gate keeps its model and colour on the road.
export const DRIVE_MODELS = [...POPULAR_MODELS, ...SPORTS_MODELS, SCHOOL_BUS, SUPER_TRUCK, ZX_SPEC, ...LIMITED_MODELS];
export function buildVehicleMesh(THREE, id, color) {
  const spec = DRIVE_MODELS.find(m => m.id === id);
  if (!spec) return null;
  const mesh = spec === SCHOOL_BUS ? buildSchoolBusMesh(THREE, spec)
    : spec === SUPER_TRUCK ? buildSuperTruckMesh(THREE, spec)
    : spec === ZX_SPEC ? buildZxMesh(THREE, spec)
    : spec.limited ? buildLimitedCarMesh(THREE, spec)
    : buildCarMesh(THREE, spec, color ?? spec.colors[0]);
  return { spec, mesh };
}

// Developer-only limited supercars (redesign 2026-12-04).
// Each model is sculpted to match the real-world silhouette, proportions, and signature design
// cues of its prototype under the user's in-game nickname; no badges, logos or lettering.
// Units are metres, front is -Z, ground is Y = 0.
import { withGlbModel } from './glb-car.js';
import { buildRmp4Mesh } from './rmp4.js';

const KMH = 1 / 3.6;

const catmull = (p0, p1, p2, p3, t) => {
  const m1 = (p2 - p0) * 0.5, m2 = (p3 - p1) * 0.5, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p1 + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2 + (t3 - t2) * m2;
};

// Sample a station table smoothly (or linearly when faceted).
function sampleTable(st, steps, faceted) {
  const out = [];
  for (let i = 0; i + 1 < st.length; i++) {
    for (let j = 0; j < steps || (i + 2 === st.length && j === steps); j++) {
      const t = j / steps;
      const p = k => st[Math.max(0, Math.min(st.length - 1, k))];
      const row = [];
      for (let c = 0; c < st[0].length; c++) {
        if (typeof st[i][c] === 'string') {
          row.push(st[i][c]);
        } else if (faceted) {
          row.push(p(i)[c] + (p(i + 1)[c] - p(i)[c]) * t);
        } else {
          row.push(catmull(p(i - 1)[c], p(i)[c], p(i + 1)[c], p(i + 2)[c], t));
        }
      }
      out.push(row);
    }
  }
  return out;
}

// Build a closed lofted mesh from an array of rings (each ring = array of [x,y,z] going CCW when viewed from +Z).
function buildLoft(THREE, rings, mats, toneFn, { faceted = false, capFront = true, capRear = true, frontTone = 'paint', rearTone = 'paint' } = {}) {
  const n = rings[0].length;
  const pos = [];
  for (const r of rings) for (const v of r) pos.push(v[0], v[1], v[2]);
  const groups = {};
  const pushTri = (tone, a, b, c) => { (groups[tone] ||= []).push(a, b, c); };

  for (let i = 0; i + 1 < rings.length; i++) {
    for (let k = 0; k < n; k++) {
      const k1 = (k + 1) % n;
      const a0 = i * n + k, a1 = i * n + k1;
      const c0 = (i + 1) * n + k, c1 = (i + 1) * n + k1;
      const tone = toneFn ? toneFn(i, k) : 'paint';
      if (!tone) continue;
      pushTri(tone, a0, a1, c0);
      pushTri(tone, a1, c1, c0);
    }
  }
  if (capFront) {
    const r0 = rings[0];
    let cx = 0, cy = 0, cz = 0;
    for (const v of r0) { cx += v[0]; cy += v[1]; cz += v[2]; }
    const ci = pos.length / 3;
    pos.push(cx / n, cy / n, cz / n);
    for (let k = 0; k < n; k++) pushTri(frontTone, ci, (k + 1) % n, k);
  }
  if (capRear) {
    const last = (rings.length - 1) * n;
    const rL = rings[rings.length - 1];
    let cx = 0, cy = 0, cz = 0;
    for (const v of rL) { cx += v[0]; cy += v[1]; cz += v[2]; }
    const ci = pos.length / 3;
    pos.push(cx / n, cy / n, cz / n);
    for (let k = 0; k < n; k++) pushTri(rearTone, ci, last + k, last + (k + 1) % n);
  }

  const meshes = [];
  for (const [tone, idx] of Object.entries(groups)) {
    if (!idx.length || !mats[tone]) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    const out = faceted ? geo.toNonIndexed() : geo;
    out.computeVertexNormals();
    const mesh = new THREE.Mesh(out, mats[tone]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    meshes.push(mesh);
  }
  return meshes;
}

// Build a detailed multi-spoke 3D wheel (rounded tire + deep dish barrel + 3D spokes + brake rotor + stationary caliper).
function buildDetailedWheel(THREE, R, width, style, mats) {
  const wheel = new THREE.Group();
  const hw = width / 2;
  const rInner = R * 0.68;

  const tirePts = [
    new THREE.Vector2(rInner, -hw * 0.86),
    new THREE.Vector2(R * 0.90, -hw * 1.00),
    new THREE.Vector2(R * 0.98, -hw * 0.92),
    new THREE.Vector2(R, -hw * 0.72),
    new THREE.Vector2(R, hw * 0.72),
    new THREE.Vector2(R * 0.98, hw * 0.92),
    new THREE.Vector2(R * 0.90, hw * 1.00),
    new THREE.Vector2(rInner, hw * 0.86),
  ];
  const tireGeo = new THREE.LatheGeometry(tirePts, 28);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, mats.tire);
  tire.castShadow = true;
  wheel.add(tire);

  const lipGeo = new THREE.TorusGeometry(rInner + 0.012, 0.018, 10, 28);
  lipGeo.rotateY(Math.PI / 2);
  const lipOut = new THREE.Mesh(lipGeo, mats.rim);
  lipOut.position.x = hw * 0.82;
  wheel.add(lipOut);

  const barrelGeo = new THREE.CylinderGeometry(rInner, rInner, width * 0.82, 24, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  wheel.add(new THREE.Mesh(barrelGeo, mats.rimDark));

  const backGeo = new THREE.CircleGeometry(rInner * 0.96, 20);
  backGeo.rotateY(-Math.PI / 2);
  const back = new THREE.Mesh(backGeo, mats.dark);
  back.position.x = -hw * 0.4;
  wheel.add(back);

  const rotorGeo = new THREE.CylinderGeometry(rInner * 0.82, rInner * 0.82, 0.025, 22);
  rotorGeo.rotateZ(Math.PI / 2);
  const rotor = new THREE.Mesh(rotorGeo, mats.rotor);
  rotor.position.x = hw * 0.12;
  wheel.add(rotor);

  const hubGeo = new THREE.CylinderGeometry(R * 0.16, R * 0.19, 0.05, 14);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, mats.rim);
  hub.position.x = hw * 0.62;
  wheel.add(hub);

  const spokeGroup = new THREE.Group();
  spokeGroup.position.x = hw * 0.56;
  const addSpoke = (len, w, thick, ang, rOff, tilt = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(thick, len, w), mats.rim);
    m.position.set(0, Math.cos(ang) * rOff, Math.sin(ang) * rOff);
    m.rotation.x = ang + tilt;
    spokeGroup.add(m);
  };

  if (style === 'y5') {
    for (let i = 0; i < 5; i++) {
      const base = (i / 5) * Math.PI * 2;
      addSpoke(rInner * 0.52, 0.026, 0.032, base, rInner * 0.34, 0);
      addSpoke(rInner * 0.48, 0.020, 0.028, base + 0.22, rInner * 0.72, 0.28);
      addSpoke(rInner * 0.48, 0.020, 0.028, base - 0.22, rInner * 0.72, -0.28);
    }
  } else if (style === 'star5') {
    for (let i = 0; i < 5; i++) {
      const base = (i / 5) * Math.PI * 2;
      addSpoke(rInner * 0.88, 0.024, 0.032, base + 0.09, rInner * 0.50, 0.05);
      addSpoke(rInner * 0.88, 0.024, 0.032, base - 0.09, rInner * 0.50, -0.05);
    }
  } else {
    const count = style === 'multi12' ? 12 : 10;
    for (let i = 0; i < count; i++) {
      const base = (i / count) * Math.PI * 2;
      addSpoke(rInner * 0.88, 0.021, 0.030, base, rInner * 0.50, 0);
    }
  }
  wheel.add(spokeGroup);

  const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.065, rInner * 0.44, rInner * 0.24), mats.caliper);
  caliper.position.set(hw * 0.24, rInner * 0.35, -rInner * 0.42);
  caliper.rotation.x = 0.65;

  return { wheel, caliper };
}

export const LIMITED_MODELS = [
  // 1. 大牛
  {
    id: 'big-bull', label: '大牛', len: 4.78, wid: 2.03, h: 1.14,
    wheelR: 0.36, axle: [0.19, 0.77], cl: 0.11, faceted: true,
    maxKmh: 94, accel: 17.5,
    paint: 0xf26c0a, paint2: 0x15171b, rimColor: 0x1d2026, caliperColor: 0xf26c0a, wheelStyle: 'y5',
    // [zf, hoodY, fenderY, shoulderY, widthF, waistPinch, sillY]
    body: [
      [0.00, 0.34, 0.34, 0.30, 0.74, 0.00, 0.14],
      [0.05, 0.46, 0.52, 0.46, 0.90, 0.00, 0.11],
      [0.14, 0.62, 0.75, 0.66, 0.98, 0.00, 0.11],
      [0.24, 0.70, 0.78, 0.70, 0.99, 0.02, 0.11],
      [0.36, 0.74, 0.77, 0.72, 0.97, 0.04, 0.11],
      [0.52, 0.78, 0.80, 0.75, 0.98, 0.06, 0.11],
      [0.64, 0.84, 0.88, 0.82, 1.02, 0.02, 0.11],
      [0.78, 0.86, 0.92, 0.86, 1.03, 0.00, 0.12],
      [0.91, 0.82, 0.86, 0.80, 0.98, 0.00, 0.14],
      [0.97, 0.78, 0.80, 0.74, 0.94, 0.00, 0.18],
      [1.00, 0.72, 0.72, 0.64, 0.88, 0.00, 0.22],
    ],
    // [zf, baseY, roofY, baseHalfW, roofHalfW, mode]
    cabin: [
      [0.26, 0.70, 0.73, 0.76, 0.62, 'windshield'],
      [0.44, 0.74, 1.13, 0.78, 0.49, 'side'],
      [0.60, 0.79, 1.12, 0.75, 0.48, 'deck'],
      [0.75, 0.83, 0.96, 0.68, 0.46, 'deck'],
      [0.92, 0.80, 0.84, 0.56, 0.42, 'deck'],
    ],
    features(k) {
      const { box, cyl, z, surfY, sideX, m, W } = k;
      // Front angular carbon splitter tucked cleanly under the tapered nose
      box(W * 0.76, 0.036, 0.22, m.carbon, 0, 0.115, z(0.03));
      for (const s of [-1, 1]) {
        // Deep angular front bumper air intakes
        box(0.46, 0.18, 0.12, m.dark, s * 0.46, 0.24, z(0.025), 0, s * 0.22, 0);
        box(0.40, 0.022, 0.14, m.paint, s * 0.46, 0.24, z(0.020), 0, s * 0.22, s * 0.04);
        // Flush swept-back angular headlights (negative rx pitches nose DOWN!)
        const hy = surfY(0.075, 0.58);
        box(0.28, 0.045, 0.34, m.dark, s * 0.58, hy - 0.015, z(0.075), -0.38, s * 0.24, s * 0.06);
        box(0.24, 0.022, 0.28, m.head, s * 0.58, hy - 0.002, z(0.072), -0.38, s * 0.24, s * 0.06);
        // Huge angular side air intake scoop flush behind doors
        const sx = sideX(0.60, 0.52);
        box(0.10, 0.34, 0.74, m.dark, s * (sx - 0.05), 0.52, z(0.61), 0, s * 0.04, -s * 0.08);
        box(0.045, 0.36, 0.14, m.paint, s * (sx - 0.005), 0.52, z(0.68), 0, s * 0.10, -s * 0.08);
        // Flush carbon side skirt
        box(0.07, 0.045, 1.75, m.carbon, s * (W * 0.445), 0.125, z(0.49));
        // Sharp angular wing mirrors on stalks
        const mx = sideX(0.35, 0.73);
        box(0.13, 0.024, 0.04, m.dark, s * (mx + 0.03), 0.78, z(0.35), 0, 0, s * 0.25);
        box(0.17, 0.065, 0.11, m.paint, s * (mx + 0.10), 0.81, z(0.36), 0, s * 0.20, 0);
        // Recessed dark rear hexagonal tail housing + 3-chevron Y taillights
        box(0.56, 0.16, 0.08, m.dark, s * 0.56, 0.60, z(0.995));
        for (let j = 0; j < 3; j++) {
          const tx = s * (0.40 + j * 0.13);
          box(0.11, 0.026, 0.035, m.tail, tx, 0.635, z(1.003), 0, 0, s * 0.52);
          box(0.11, 0.026, 0.035, m.tail, tx, 0.575, z(1.003), 0, 0, -s * 0.52);
        }
        box(0.54, 0.14, 0.06, m.dark, s * 0.56, 0.42, z(0.992));
      }
      // Stepped dark V12 engine bay louvers on rear deck
      for (let i = 0; i < 4; i++) {
        const zf = 0.66 + i * 0.065;
        const y = surfY(zf, 0.0) + 0.085 - i * 0.018;
        box(0.84 - i * 0.04, 0.03, 0.22, m.carbon, 0, y, z(zf), 0.18, 0, 0);
      }
      // SVJ-style rear wing on twin struts + endplates
      box(1.62, 0.035, 0.26, m.carbon, 0, 0.96, z(0.95), 0.06, 0, 0);
      for (const s of [-1, 1]) {
        box(0.03, 0.16, 0.16, m.carbon, s * 0.42, 0.87, z(0.94));
        box(0.03, 0.14, 0.28, m.paint, s * 0.82, 0.94, z(0.95));
      }
      // Aggressive rear diffuser + central hexagonal quad exhaust
      box(1.52, 0.18, 0.16, m.carbon, 0, 0.21, z(0.985));
      for (const fx of [-0.52, -0.28, 0.28, 0.52]) box(0.03, 0.16, 0.20, m.dark, fx, 0.19, z(0.99));
      cyl(0.11, 0.12, m.dark, 0, 0.36, z(0.99), 'z', 6);
      for (const [ex, ey] of [[-0.055, 0.39], [0.055, 0.39], [-0.055, 0.33], [0.055, 0.33]]) {
        cyl(0.032, 0.14, m.chrome, ex, ey, z(0.995), 'z', 12);
      }
    },
  },

  // 2. 賓賓哥跑車
  {
    id: 'benben-gt', label: '賓賓哥跑車', len: 4.55, wid: 1.94, h: 1.29,
    wheelR: 0.35, axle: [0.21, 0.80], cl: 0.12, faceted: false,
    maxKmh: 88, accel: 14.8,
    paint: 0xc5cbd2, paint2: 0x16181c, rimColor: 0xbfc6ce, caliperColor: 0xd92626, wheelStyle: 'multi10',
    body: [
      [0.00, 0.44, 0.42, 0.36, 0.72, 0.00, 0.15],
      [0.05, 0.64, 0.62, 0.56, 0.89, 0.00, 0.12],
      [0.14, 0.77, 0.75, 0.69, 0.97, 0.00, 0.12],
      [0.26, 0.84, 0.81, 0.76, 0.99, 0.01, 0.12],
      [0.42, 0.89, 0.85, 0.81, 0.97, 0.03, 0.12],
      [0.58, 0.89, 0.88, 0.84, 0.98, 0.02, 0.12],
      [0.74, 0.90, 0.93, 0.87, 1.03, 0.00, 0.12],
      [0.86, 0.91, 0.92, 0.86, 1.01, 0.00, 0.13],
      [0.95, 0.86, 0.86, 0.78, 0.93, 0.00, 0.16],
      [1.00, 0.76, 0.74, 0.64, 0.82, 0.00, 0.22],
    ],
    cabin: [
      [0.42, 0.83, 0.87, 0.78, 0.64, 'windshield'],
      [0.57, 0.84, 1.28, 0.79, 0.54, 'side'],
      [0.72, 0.86, 1.24, 0.76, 0.50, 'rearGlass'],
      [0.86, 0.88, 1.03, 0.68, 0.44, 'rearGlass'],
      [0.94, 0.84, 0.87, 0.58, 0.38, 'deck'],
    ],
    features(k) {
      const { box, cyl, z, surfY, sideX, m, W } = k;
      // Flush integrated vertical-slat grille
      box(0.78, 0.28, 0.08, m.dark, 0, 0.38, z(0.008));
      box(0.81, 0.024, 0.09, m.chrome, 0, 0.52, z(0.006));
      box(0.76, 0.022, 0.09, m.chrome, 0, 0.24, z(0.006));
      for (let i = -6; i <= 6; i++) {
        box(0.016, 0.26, 0.095, m.chrome, i * 0.058, 0.38, z(0.004));
      }
      // Tapered lower front splitter & side cooling ducts
      box(W * 0.74, 0.036, 0.18, m.carbon, 0, 0.125, z(0.035));
      for (const s of [-1, 1]) {
        box(0.30, 0.14, 0.08, m.dark, s * 0.56, 0.25, z(0.028), 0, s * 0.26, 0);
        // Flush swept-back teardrop LED headlights (negative rx!)
        const hy = surfY(0.072, 0.60);
        box(0.25, 0.06, 0.34, m.dark, s * 0.60, hy - 0.028, z(0.072), -0.34, s * 0.26, s * 0.10);
        box(0.22, 0.03, 0.28, m.head, s * 0.60, hy - 0.012, z(0.068), -0.34, s * 0.26, s * 0.10);
        // Front fender side gill vent with twin chrome fins
        const fx = sideX(0.32, 0.62);
        box(0.04, 0.14, 0.30, m.dark, s * (fx - 0.005), 0.62, z(0.32));
        box(0.05, 0.018, 0.26, m.chrome, s * (fx + 0.002), 0.65, z(0.32));
        box(0.05, 0.018, 0.26, m.chrome, s * (fx + 0.002), 0.59, z(0.32));
        // Sculpted side mirrors
        const mx = sideX(0.46, 0.82);
        box(0.16, 0.075, 0.11, m.paint, s * (mx + 0.10), 0.89, z(0.46), 0, s * 0.15, 0);
        box(0.09, 0.025, 0.04, m.dark, s * (mx + 0.03), 0.86, z(0.46), 0, 0, s * 0.3);
        // Slim horizontal wrap-around taillights
        box(0.46, 0.052, 0.08, m.tail, s * 0.52, 0.72, z(0.992), 0, -s * 0.16, 0);
        // Quad chrome exhaust tips
        for (const dx of [0.46, 0.59]) {
          cyl(0.045, 0.12, m.chrome, s * dx, 0.24, z(0.99), 'z', 14);
          cyl(0.034, 0.13, m.dark, s * dx, 0.24, z(0.995), 'z', 12);
        }
      }
      // Integrated ducktail lip + black rear diffuser
      box(1.18, 0.03, 0.14, m.paint, 0, 0.88, z(0.96), -0.10, 0, 0);
      box(1.42, 0.17, 0.14, m.dark, 0, 0.23, z(0.985));
      for (const fx of [-0.30, -0.10, 0.10, 0.30]) box(0.025, 0.15, 0.18, m.carbon, fx, 0.21, z(0.99));
    },
  },

  // 3. 寶寶馬
  {
    id: 'baobao-ma', label: '寶寶馬', len: 4.79, wid: 1.89, h: 1.39,
    wheelR: 0.35, axle: [0.18, 0.78], cl: 0.13, faceted: false,
    maxKmh: 86, accel: 13.8,
    paint: 0x16529c, paint2: 0x16181c, roofCarbon: true, rimColor: 0xcfd6de, caliperColor: 0xd92626, wheelStyle: 'y5',
    body: [
      [0.00, 0.54, 0.52, 0.46, 0.78, 0.00, 0.15],
      [0.04, 0.73, 0.71, 0.65, 0.92, 0.00, 0.13],
      [0.14, 0.85, 0.83, 0.78, 0.98, 0.00, 0.13],
      [0.29, 0.91, 0.88, 0.85, 0.98, 0.01, 0.13],
      [0.48, 0.92, 0.90, 0.88, 0.97, 0.02, 0.13],
      [0.68, 0.94, 0.95, 0.91, 1.01, 0.00, 0.13],
      [0.82, 0.97, 0.96, 0.92, 1.00, 0.00, 0.13],
      [0.95, 0.96, 0.94, 0.88, 0.95, 0.00, 0.15],
      [1.00, 0.88, 0.86, 0.78, 0.88, 0.00, 0.20],
    ],
    cabin: [
      [0.30, 0.86, 0.90, 0.80, 0.68, 'windshield'],
      [0.44, 0.88, 1.38, 0.81, 0.62, 'side'],
      [0.65, 0.90, 1.37, 0.79, 0.60, 'rearGlass'],
      [0.82, 0.94, 0.98, 0.74, 0.54, 'deck'],
    ],
    features(k) {
      const { box, cyl, z, surfY, sideX, m, W } = k;
      // Flush tall frameless vertical double-kidney grille (horizontal slats)
      for (const s of [-1, 1]) {
        box(0.26, 0.44, 0.07, m.dark, s * 0.155, 0.44, z(0.008));
        box(0.28, 0.020, 0.075, m.carbon, s * 0.155, 0.66, z(0.007));
        box(0.28, 0.020, 0.075, m.carbon, s * 0.155, 0.22, z(0.007));
        for (let j = 0; j < 6; j++) {
          box(0.23, 0.015, 0.08, m.chrome, s * 0.155, 0.265 + j * 0.07, z(0.004));
        }
        // Outer M front bumper air intakes tucked into bumper corners
        box(0.28, 0.22, 0.08, m.dark, s * 0.56, 0.33, z(0.025), 0, s * 0.24, 0);
        // Flush slim angular twin-L LED headlights (negative rx!)
        const hy = surfY(0.045, 0.58);
        box(0.36, 0.07, 0.20, m.dark, s * 0.58, hy - 0.045, z(0.045), -0.18, s * 0.22, 0);
        box(0.32, 0.026, 0.16, m.head, s * 0.58, hy - 0.048, z(0.036), -0.18, s * 0.22, 0);
        // M front fender vertical breather gill
        const fx = sideX(0.29, 0.56);
        box(0.04, 0.22, 0.06, m.dark, s * (fx - 0.005), 0.56, z(0.29));
        // Flush gloss-black side skirt blade
        box(0.06, 0.045, 1.92, m.carbon, s * (W * 0.45), 0.145, z(0.49));
        // M aerodynamic twin-stalk wing mirrors
        const mx = sideX(0.39, 0.87);
        box(0.16, 0.075, 0.11, m.carbon, s * (mx + 0.10), 0.94, z(0.39), 0, s * 0.12, 0);
        box(0.09, 0.025, 0.04, m.carbon, s * (mx + 0.03), 0.90, z(0.39), 0, 0, s * 0.3);
        // Sculpted 3D L-shaped red LED taillights
        box(0.42, 0.05, 0.08, m.tail, s * 0.55, 0.80, z(0.996));
        box(0.08, 0.12, 0.08, m.tail, s * 0.72, 0.74, z(0.992));
        // Quad M exhaust pipes
        for (const dx of [0.36, 0.50]) {
          cyl(0.048, 0.12, m.chrome, s * dx, 0.25, z(0.995), 'z', 14);
          cyl(0.036, 0.13, m.dark, s * dx, 0.25, z(1.00), 'z', 12);
        }
      }
      // Tapered carbon front splitter, trunk lip spoiler & rear diffuser
      box(W * 0.78, 0.036, 0.16, m.carbon, 0, 0.135, z(0.03));
      box(1.34, 0.035, 0.10, m.carbon, 0, 0.975, z(0.965), -0.12, 0, 0);
      box(1.48, 0.19, 0.14, m.carbon, 0, 0.24, z(0.99));
      for (const fx of [-0.20, 0.0, 0.20]) box(0.025, 0.16, 0.18, m.dark, fx, 0.22, z(0.995));
    },
  },

  // 4. 威孟龍
  {
    id: 'weimeng-long', label: '威孟龍', len: 4.46, wid: 2.00, h: 1.20,
    wheelR: 0.36, axle: [0.20, 0.80], cl: 0.11, faceted: false,
    maxKmh: 100, accel: 18.5,
    paint: 0x1b4b94, paint2: 0x14171d, rimColor: 0xdbe2ea, caliperColor: 0x1b4b94, wheelStyle: 'multi12',
    toneFn: (zf, seg) => (zf > 0.58 || (seg >= 6 && seg <= 9 && zf > 0.06)) ? 'paint2' : 'paint',
    body: [
      [0.00, 0.42, 0.40, 0.34, 0.72, 0.00, 0.15],
      [0.06, 0.65, 0.66, 0.59, 0.91, 0.00, 0.11],
      [0.16, 0.77, 0.79, 0.72, 0.99, 0.00, 0.11],
      [0.30, 0.82, 0.82, 0.78, 0.99, 0.01, 0.11],
      [0.48, 0.84, 0.84, 0.81, 0.98, 0.02, 0.11],
      [0.64, 0.88, 0.90, 0.86, 1.02, 0.00, 0.11],
      [0.78, 0.92, 0.95, 0.89, 1.04, 0.00, 0.11],
      [0.92, 0.89, 0.90, 0.83, 0.97, 0.00, 0.14],
      [0.98, 0.82, 0.82, 0.74, 0.90, 0.00, 0.19],
      [1.00, 0.74, 0.72, 0.64, 0.82, 0.00, 0.24],
    ],
    cabin: [
      [0.29, 0.79, 0.82, 0.76, 0.62, 'windshield'],
      [0.45, 0.81, 1.19, 0.77, 0.52, 'side'],
      [0.60, 0.85, 1.17, 0.73, 0.50, 'deck'],
      [0.76, 0.88, 1.00, 0.64, 0.46, 'deck'],
      [0.90, 0.88, 0.90, 0.54, 0.40, 'deck'],
    ],
    features(k) {
      const { THREE, add, box, cyl, z, surfY, sideX, m } = k;
      // Iconic UPRIGHT horseshoe grille flush in front nose
      const hs = new THREE.Shape();
      hs.moveTo(-0.15, -0.17);
      hs.lineTo(0.15, -0.17);
      hs.lineTo(0.18, 0.04);
      hs.absarc(0, 0.04, 0.18, 0, Math.PI, false);
      hs.lineTo(-0.15, -0.17);
      const hsMesh = add(new THREE.ExtrudeGeometry(hs, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 3 }), m.dark);
      hsMesh.position.set(0, 0.36, z(-0.004));
      const hsRing = new THREE.Shape();
      hsRing.moveTo(-0.18, -0.19);
      hsRing.lineTo(0.18, -0.19);
      hsRing.lineTo(0.21, 0.04);
      hsRing.absarc(0, 0.04, 0.21, 0, Math.PI, false);
      hsRing.lineTo(-0.18, -0.19);
      const hole = new THREE.Path();
      hole.moveTo(-0.145, -0.155);
      hole.lineTo(0.145, -0.155);
      hole.lineTo(0.175, 0.04);
      hole.absarc(0, 0.04, 0.175, 0, Math.PI, false);
      hole.lineTo(-0.145, -0.155);
      hsRing.holes.push(hole);
      const hsRim = add(new THREE.ExtrudeGeometry(hsRing, { depth: 0.035, bevelEnabled: false }), m.chrome);
      hsRim.position.set(0, 0.36, z(-0.010));

      for (const s of [-1, 1]) {
        // Flanking lower horizontal front air intakes tucked flush into bumper
        box(0.42, 0.14, 0.08, m.dark, s * 0.52, 0.26, z(0.024), 0, s * 0.22, 0);
        // Flush slim rectangular-rounded headlights (negative rx!)
        const hy = surfY(0.075, 0.62);
        box(0.32, 0.06, 0.20, m.dark, s * 0.62, hy - 0.025, z(0.075), -0.28, s * 0.24, s * 0.06);
        box(0.28, 0.036, 0.15, m.head, s * 0.62, hy - 0.015, z(0.068), -0.28, s * 0.24, s * 0.06);
        // Signature chrome C-line cleanly framed along the door-to-rear-quarter transition
        const cx = sideX(0.56, 0.52);
        const cCurve = new THREE.TorusGeometry(0.31, 0.018, 8, 22, Math.PI * 0.96);
        const cMesh = add(cCurve, m.chrome);
        cMesh.rotation.y = s * Math.PI / 2;
        cMesh.rotation.z = Math.PI * 0.52;
        cMesh.position.set(s * (cx - 0.008), 0.51, z(0.565));
        box(0.07, 0.32, 0.36, m.dark, s * (cx - 0.03), 0.50, z(0.605));
        // Side mirrors
        const mx = sideX(0.36, 0.80);
        box(0.16, 0.07, 0.10, m.paint, s * (mx + 0.09), 0.86, z(0.36), 0, s * 0.15, 0);
        // Twin polished-aluminum roof air intake scoops
        cyl(0.115, 0.66, m.chrome, s * 0.27, 1.15, z(0.67), 'z', 18);
        cyl(0.088, 0.08, m.dark, s * 0.27, 1.15, z(0.595), 'z', 14);
        // Iconic 4 ROUND red taillights (2 per side)
        for (const dx of [0.46, 0.66]) {
          cyl(0.072, 0.06, m.tail, s * dx, 0.67, z(0.996), 'z', 20);
          cyl(0.045, 0.068, m.dark, s * dx, 0.67, z(0.999), 'z', 16);
        }
      }
      // Exposed metallic engine manifold fins
      box(0.42, 0.05, 0.80, m.dark, 0, 0.99, z(0.75));
      for (let i = -2; i <= 2; i++) box(0.035, 0.04, 0.72, m.chrome, i * 0.08, 1.01, z(0.75));
      box(1.56, 0.24, 0.06, m.dark, 0, 0.65, z(0.988));
      box(1.26, 0.032, 0.24, m.paint2, 0, 0.92, z(0.93), 0.04, 0, 0);
      // Wide central rectangular chrome exhaust outlet
      box(0.42, 0.14, 0.10, m.chrome, 0, 0.30, z(0.992));
      box(0.36, 0.095, 0.11, m.dark, 0, 0.30, z(0.996));
      box(1.48, 0.14, 0.14, m.dark, 0, 0.20, z(0.985));
    },
  },

  // 5. 老麥
  {
    id: 'old-mac', label: '老麥', len: 4.54, wid: 1.93, h: 1.20,
    wheelR: 0.35, axle: [0.19, 0.78], cl: 0.11, faceted: false,
    maxKmh: 95, accel: 17.8,
    paint: 0xff6600, paint2: 0x15171b, rimColor: 0x262930, caliperColor: 0xff6600, wheelStyle: 'y5',
    body: [
      [0.00, 0.34, 0.36, 0.30, 0.70, 0.00, 0.15],
      [0.05, 0.50, 0.58, 0.50, 0.89, 0.00, 0.11],
      [0.14, 0.66, 0.75, 0.67, 0.98, 0.00, 0.11],
      [0.25, 0.73, 0.77, 0.71, 0.98, 0.04, 0.11],
      [0.40, 0.76, 0.78, 0.74, 0.94, 0.09, 0.11],
      [0.56, 0.80, 0.84, 0.79, 0.96, 0.08, 0.11],
      [0.72, 0.86, 0.93, 0.86, 1.03, 0.02, 0.11],
      [0.86, 0.88, 0.91, 0.85, 1.00, 0.00, 0.13],
      [0.96, 0.84, 0.85, 0.78, 0.94, 0.00, 0.16],
      [1.00, 0.78, 0.78, 0.68, 0.88, 0.00, 0.22],
    ],
    cabin: [
      [0.26, 0.72, 0.76, 0.74, 0.58, 'windshield'],
      [0.44, 0.76, 1.19, 0.75, 0.47, 'side'],
      [0.62, 0.81, 1.13, 0.69, 0.44, 'rearGlass'],
      [0.78, 0.85, 0.96, 0.58, 0.38, 'rearGlass'],
      [0.90, 0.86, 0.87, 0.48, 0.32, 'deck'],
    ],
    features(k) {
      const { box, cyl, z, surfY, sideX, m, W } = k;
      // Tapered carbon front splitter + wide lower intake mouth
      box(W * 0.74, 0.036, 0.20, m.carbon, 0, 0.12, z(0.035));
      box(1.12, 0.13, 0.10, m.dark, 0, 0.22, z(0.022));
      for (const s of [-1, 1]) {
        // Flush sculpted dark "eye-socket" headlight pods + razor-thin white LED blade (negative rx!)
        const hy = surfY(0.075, 0.58);
        box(0.32, 0.12, 0.30, m.dark, s * 0.58, hy - 0.055, z(0.075), -0.38, s * 0.28, s * 0.08);
        box(0.28, 0.022, 0.24, m.head, s * 0.58, hy - 0.028, z(0.064), -0.38, s * 0.28, s * 0.08);
        // Sculpted dark double-skin dihedral door air channel tucked flush into pinched waist
        const dx = sideX(0.48, 0.52);
        box(0.07, 0.24, 0.96, m.dark, s * (dx - 0.055), 0.52, z(0.49), 0, -s * 0.05, -s * 0.08);
        // Flush carbon side skirt
        box(0.06, 0.045, 1.72, m.carbon, s * (W * 0.435), 0.125, z(0.49));
        // Slender stalk-mounted mirrors
        const mx = sideX(0.35, 0.74);
        box(0.14, 0.022, 0.035, m.carbon, s * (mx + 0.04), 0.79, z(0.35), 0, 0, s * 0.25);
        box(0.16, 0.06, 0.10, m.paint, s * (mx + 0.11), 0.82, z(0.36), 0, s * 0.18, 0);
        // Ultra-slim curved LED blade taillights
        box(0.50, 0.024, 0.07, m.tail, s * 0.56, 0.74, z(0.996), 0, -s * 0.14, s * 0.06);
        box(0.18, 0.022, 0.07, m.tail, s * 0.78, 0.71, z(0.985), 0, -s * 0.42, -s * 0.18);
        // High-mounted dual round titanium exhausts
        cyl(0.062, 0.12, m.chrome, s * 0.22, 0.58, z(0.996), 'z', 16);
        cyl(0.048, 0.13, m.dark, s * 0.22, 0.58, z(1.002), 'z', 14);
      }
      // Open dark rear mesh fascia + full-width active aero wing + multi-fin diffuser
      box(1.52, 0.34, 0.05, m.dark, 0, 0.56, z(0.994));
      box(1.56, 0.035, 0.30, m.paint, 0, 0.875, z(0.94), 0.08, 0, 0);
      box(1.48, 0.18, 0.16, m.carbon, 0, 0.22, z(0.985));
      for (const fx of [-0.50, -0.25, 0.0, 0.25, 0.50]) box(0.028, 0.16, 0.20, m.dark, fx, 0.20, z(0.99));
    },
  },

  // 6. 寶傑
  {
    id: 'bao-jie', label: '寶傑', len: 4.57, wid: 1.85, h: 1.28,
    wheelR: 0.34, axle: [0.18, 0.74], cl: 0.12, faceted: false,
    maxKmh: 90, accel: 15.5,
    paint: 0xeeefe9, paint2: 0x16181c, rimColor: 0x22252a, caliperColor: 0xe5b80b, wheelStyle: 'y5',
    body: [
      [0.00, 0.40, 0.44, 0.36, 0.72, 0.00, 0.15],
      [0.05, 0.55, 0.65, 0.56, 0.90, 0.00, 0.12],
      [0.14, 0.69, 0.79, 0.70, 0.98, 0.00, 0.12],
      [0.25, 0.78, 0.82, 0.77, 0.98, 0.01, 0.12],
      [0.42, 0.84, 0.85, 0.82, 0.96, 0.02, 0.12],
      [0.60, 0.88, 0.91, 0.86, 1.00, 0.00, 0.12],
      [0.75, 0.91, 0.95, 0.89, 1.04, 0.00, 0.12],
      [0.88, 0.89, 0.91, 0.85, 0.99, 0.00, 0.14],
      [0.96, 0.83, 0.84, 0.78, 0.93, 0.00, 0.17],
      [1.00, 0.74, 0.74, 0.66, 0.85, 0.00, 0.22],
    ],
    cabin: [
      [0.28, 0.79, 0.83, 0.78, 0.64, 'windshield'],
      [0.44, 0.82, 1.27, 0.79, 0.56, 'side'],
      [0.58, 0.86, 1.23, 0.77, 0.53, 'rearGlass'],
      [0.74, 0.89, 1.08, 0.72, 0.49, 'rearGlass'],
      [0.89, 0.88, 0.93, 0.63, 0.45, 'deck'],
      [0.96, 0.82, 0.84, 0.54, 0.40, 'deck'],
    ],
    features(k) {
      const { box, cyl, sph, z, surfY, sideX, m, W } = k;
      // Wide dark front radiator mouth + tapered front splitter
      box(1.26, 0.17, 0.10, m.dark, 0, 0.25, z(0.015));
      box(W * 0.76, 0.036, 0.18, m.carbon, 0, 0.13, z(0.03));
      for (const s of [-1, 1]) {
        // Dual hood nostrils flush on the sloped front hood (negative rx!)
        const ny = surfY(0.11, 0.23);
        box(0.22, 0.022, 0.20, m.dark, s * 0.23, ny - 0.004, z(0.11), -0.34, 0, 0);
        // Iconic sloped oval headlights NESTLED FLUSH in the raised front fenders (negative rx!)
        const hy = surfY(0.088, 0.59);
        const pod = sph(0.125, m.head, s * 0.59, hy - 0.038, z(0.088), 0.90, 0.50, 1.42);
        pod.rotation.x = -0.45;
        pod.rotation.y = s * 0.12;
        const bez = sph(0.132, m.dark, s * 0.59, hy - 0.044, z(0.090), 0.95, 0.48, 1.46);
        bez.rotation.x = -0.45;
        bez.rotation.y = s * 0.12;
        // Flush black side skirt
        box(0.055, 0.042, 1.68, m.carbon, s * (W * 0.445), 0.135, z(0.47));
        // Side mirrors
        const mx = sideX(0.36, 0.82);
        box(0.15, 0.07, 0.10, m.paint, s * (mx + 0.09), 0.89, z(0.36), 0, s * 0.14, 0);
        // SWAN-NECK rear wing pylons (top-mounted!)
        box(0.028, 0.26, 0.10, m.dark, s * 0.32, 0.98, z(0.90), -0.25, 0, 0);
        box(0.028, 0.06, 0.26, m.dark, s * 0.32, 1.11, z(0.945), 0.08, 0, 0);
        box(0.025, 0.13, 0.30, m.carbon, s * 0.78, 1.07, z(0.96));
        // Central dual round exhausts
        cyl(0.052, 0.12, m.chrome, s * 0.085, 0.25, z(0.995), 'z', 16);
        cyl(0.038, 0.13, m.dark, s * 0.085, 0.25, z(1.00), 'z', 14);
      }
      box(1.56, 0.035, 0.28, m.carbon, 0, 1.075, z(0.96), 0.06, 0, 0);
      // Slatted black rear engine deck grille
      for (let i = 0; i < 6; i++) {
        const zf = 0.77 + i * 0.028;
        box(0.76 - i * 0.03, 0.022, 0.06, m.dark, 0, surfY(zf, 0) + 0.07 - i * 0.018, z(zf), 0.35, 0, 0);
      }
      // Signature razor-thin full-width red LED light bar
      box(1.56, 0.032, 0.07, m.tail, 0, 0.74, z(0.996));
      box(1.58, 0.065, 0.05, m.dark, 0, 0.74, z(0.988));
      box(1.42, 0.17, 0.16, m.dark, 0, 0.22, z(0.985));
      for (const fx of [-0.46, -0.26, 0.26, 0.46]) box(0.025, 0.15, 0.20, m.carbon, fx, 0.20, z(0.99));
    },
  },

  // 7. 馬金
  {
    id: 'ma-jin', label: '馬金', len: 4.70, wid: 1.99, h: 1.12,
    wheelR: 0.36, axle: [0.20, 0.77], cl: 0.10, faceted: false,
    maxKmh: 98, accel: 18.2,
    paint: 0xcc1122, paint2: 0x121417, roofCarbon: true, rimColor: 0xd0d6dc, caliperColor: 0xe5b80b, wheelStyle: 'star5',
    body: [
      [0.00, 0.28, 0.34, 0.28, 0.70, 0.00, 0.14],
      [0.05, 0.42, 0.58, 0.48, 0.90, 0.00, 0.10],
      [0.14, 0.59, 0.76, 0.66, 0.99, 0.00, 0.10],
      [0.25, 0.69, 0.77, 0.70, 0.98, 0.03, 0.10],
      [0.42, 0.73, 0.76, 0.71, 0.93, 0.09, 0.10],
      [0.58, 0.78, 0.84, 0.78, 0.98, 0.06, 0.10],
      [0.74, 0.84, 0.92, 0.85, 1.04, 0.00, 0.10],
      [0.88, 0.85, 0.89, 0.82, 0.99, 0.00, 0.12],
      [0.96, 0.81, 0.83, 0.76, 0.94, 0.00, 0.16],
      [1.00, 0.75, 0.75, 0.66, 0.86, 0.00, 0.22],
    ],
    cabin: [
      [0.27, 0.69, 0.73, 0.70, 0.52, 'windshield'],
      [0.45, 0.74, 1.12, 0.70, 0.43, 'side'],
      [0.60, 0.79, 1.07, 0.65, 0.41, 'rearGlass'],
      [0.76, 0.83, 0.93, 0.56, 0.36, 'rearGlass'],
      [0.90, 0.83, 0.85, 0.46, 0.30, 'deck'],
    ],
    features(k) {
      const { box, cyl, z, surfY, sideX, m, W } = k;
      // Iconic F1-inspired central nose blade suspended over wide dark front intakes
      box(1.36, 0.15, 0.12, m.dark, 0, 0.21, z(0.022));
      box(W * 0.76, 0.036, 0.20, m.carbon, 0, 0.11, z(0.03));
      box(0.24, 0.08, 0.30, m.paint, 0, 0.29, z(0.018), -0.15, 0, 0);
      box(0.84, 0.028, 0.12, m.carbon, 0, 0.20, z(0.018));
      // Central hood air extractor vent flush on hood (negative rx!)
      const hvy = surfY(0.14, 0.0);
      box(0.44, 0.025, 0.30, m.dark, 0, hvy - 0.004, z(0.14), -0.32, 0, 0);

      for (const s of [-1, 1]) {
        // Long swept-back diagonal LED headlights flush along front fender crests (negative rx!)
        const hy = surfY(0.105, 0.60);
        box(0.13, 0.045, 0.50, m.dark, s * 0.60, hy - 0.024, z(0.105), -0.38, s * 0.16, s * 0.12);
        box(0.075, 0.024, 0.44, m.head, s * 0.60, hy - 0.010, z(0.100), -0.38, s * 0.16, s * 0.12);
        // Dramatic sculpted dark side air-intake scoop flush behind door
        const sx = sideX(0.55, 0.50);
        box(0.09, 0.28, 0.84, m.dark, s * (sx - 0.055), 0.50, z(0.56), 0, -s * 0.06, -s * 0.08);
        // Flush carbon lower side aero sill blade
        box(0.065, 0.05, 1.78, m.carbon, s * (W * 0.44), 0.125, z(0.49));
        // Iconic long slender stalk-mounted wing mirrors
        const mx = sideX(0.32, 0.72);
        box(0.20, 0.022, 0.032, m.carbon, s * (mx + 0.08), 0.80, z(0.32), 0, 0, s * 0.36);
        box(0.15, 0.06, 0.095, m.paint, s * (mx + 0.18), 0.84, z(0.33), 0, s * 0.16, 0);
        // Iconic SINGLE round red taillight per side (2 total)
        cyl(0.082, 0.065, m.tail, s * 0.66, 0.66, z(0.996), 'z', 22);
        cyl(0.048, 0.072, m.dark, s * 0.66, 0.66, z(1.00), 'z', 16);
        // Recessed black rear mesh grille below each taillight
        box(0.54, 0.18, 0.05, m.dark, s * 0.54, 0.46, z(0.994));
        // Iconic QUAD exhausts (twin duals: 2 left + 2 right)
        for (const dx of [0.46, 0.60]) {
          cyl(0.046, 0.12, m.chrome, s * dx, 0.25, z(0.995), 'z', 14);
          cyl(0.035, 0.13, m.dark, s * dx, 0.25, z(1.00), 'z', 12);
        }
      }
      // Subtle red V12 engine intake plenums visible under rear glass bay
      for (const s of [-1, 1]) {
        box(0.13, 0.06, 0.56, m.paint, s * 0.16, 0.88, z(0.74), 0.15, 0, 0);
      }
      // Aggressive rear carbon diffuser + central F1 rain light
      box(1.52, 0.18, 0.16, m.carbon, 0, 0.20, z(0.985));
      for (const fx of [-0.32, -0.12, 0.12, 0.32]) box(0.028, 0.16, 0.20, m.dark, fx, 0.18, z(0.99));
      box(0.06, 0.07, 0.04, m.tail, 0, 0.25, z(1.00));
    },
  },

  // 8. RMP4（使用者高度訂製旗艦雙門 GT：酒紅金屬漆、全景深色玻璃車頂、貫穿極細日行燈、立體刀鋒尾燈、中置雙出排氣、香檳金卡鉗）
  {
    id: 'rmp4', label: 'RMP4', ownerOnly: true, len: 4.74, wid: 1.98, h: 1.25,
    eye: [-0.37, 1.075, 0.50],   // driver's eye in the car (x right, y up, z back); EYE in blender/rmp4_interior.py
    wheelR: 0.355, axle: [0.20, 0.79], cl: 0.115, faceted: false,
    maxKmh: 99, accel: 17.8,
    paint: 0x5c0f1b, paint2: 0x16181c, roofGlass: true, rimColor: 0x8e959e, caliperColor: 0xcba662, wheelStyle: 'multi12',
    body: [
      [0.00, 0.41, 0.39, 0.34, 0.72, 0.00, 0.14],
      [0.05, 0.61, 0.59, 0.54, 0.89, 0.00, 0.115],
      [0.14, 0.75, 0.73, 0.68, 0.97, 0.00, 0.115],
      [0.27, 0.82, 0.80, 0.75, 0.99, 0.015, 0.115],
      [0.43, 0.87, 0.84, 0.80, 0.96, 0.035, 0.115],
      [0.58, 0.87, 0.88, 0.83, 0.99, 0.025, 0.115],
      [0.73, 0.88, 0.93, 0.87, 1.04, 0.00, 0.115],
      [0.86, 0.89, 0.91, 0.85, 1.01, 0.00, 0.125],
      [0.95, 0.84, 0.84, 0.77, 0.93, 0.00, 0.155],
      [1.00, 0.75, 0.73, 0.63, 0.82, 0.00, 0.215],
    ],
    cabin: [
      [0.41, 0.81, 0.85, 0.79, 0.64, 'windshield'],
      [0.56, 0.82, 1.24, 0.79, 0.54, 'side'],
      [0.71, 0.84, 1.21, 0.76, 0.50, 'rearGlass'],
      [0.86, 0.86, 1.01, 0.68, 0.43, 'rearGlass'],
      [0.94, 0.82, 0.85, 0.57, 0.37, 'deck'],
    ],
    features(k) {
      const { box, cyl, z, surfY, sideX, m, L, W } = k;
      // Ultra-slim full-width LED DRL blade tucked flush across the rounded nose
      box(W * 0.56, 0.017, 0.045, m.head, 0, 0.515, z(0.012));
      box(W * 0.58, 0.030, 0.048, m.dark, 0, 0.518, z(0.018));
      // Flush exposed carbon-fiber front splitter & lower intake mouth with gunmetal framing
      box(W * 0.70, 0.030, 0.18, m.carbon, 0, 0.122, z(0.046));
      box(W * 0.62, 0.17, 0.08, m.dark, 0, 0.265, z(0.022));
      box(W * 0.64, 0.016, 0.085, m.gunmetal, 0, 0.355, z(0.020));
      box(W * 0.66, 0.016, 0.085, m.carbon, 0, 0.18, z(0.024));
      for (const s of [-1, 1]) {
        // Subtle sculpted hood heat-extraction vents
        const hy = surfY(0.24, 0.36);
        box(0.18, 0.014, 0.26, m.dark, s * 0.36, hy - 0.005, z(0.24), -0.06, s * 0.08, 0);
        // Swept outer LED DRL wings + flush concealed dark main headlight recesses
        const hly = surfY(0.068, 0.56);
        box(0.24, 0.016, 0.12, m.head, s * 0.52, 0.522, z(0.036), -0.14, s * 0.42, s * 0.06);
        box(0.22, 0.034, 0.16, m.dark, s * 0.56, hly - 0.034, z(0.064), -0.24, s * 0.34, s * 0.08);
        // Sculpted outer lower aero intake ducts tucked inside front bumper curve
        box(0.26, 0.13, 0.08, m.dark, s * 0.54, 0.25, z(0.042), 0, s * 0.36, 0);
        box(0.26, 0.018, 0.10, m.carbon, s * 0.54, 0.178, z(0.042), 0, s * 0.36, 0);
        // Front fender aero side vent with gunmetal spear blade
        const fx = sideX(0.32);
        box(0.040, 0.13, 0.30, m.dark, s * (fx - 0.006), 0.59, z(0.32));
        box(0.048, 0.018, 0.36, m.gunmetal, s * (fx + 0.002), 0.62, z(0.34));
        // Exposed carbon-fiber side skirts
        const sx = sideX(0.50);
        box(0.075, 0.042, L * 0.44, m.carbon, s * (sx - 0.025), 0.13, z(0.50));
        // Sleek burgundy aerodynamic side mirrors on dark stalks
        const mx = sideX(0.45);
        box(0.15, 0.062, 0.10, m.paint, s * (mx + 0.095), 0.87, z(0.45), 0, s * 0.18, 0);
        box(0.085, 0.020, 0.038, m.dark, s * (mx + 0.028), 0.842, z(0.45), 0, 0, s * 0.32);
        // Razor-sharp 3D sculpted slim blade LED taillights tucked cleanly inside rear fenders
        box(0.40, 0.042, 0.068, m.dark, s * 0.45, 0.722, z(0.978), 0, -s * 0.22, 0);
        box(0.38, 0.020, 0.074, m.tail, s * 0.45, 0.725, z(0.984), 0, -s * 0.22, 0);
        box(0.18, 0.012, 0.068, m.tail, s * 0.56, 0.706, z(0.978), 0, -s * 0.28, -s * 0.12);
        // Vertical rear bumper aero outlet slots
        box(0.032, 0.18, 0.06, m.dark, s * 0.72, 0.45, z(0.958), 0, -s * 0.28, 0);
      }
      // Subtle low-profile sculpted carbon-fiber aero lip spoiler
      box(1.18, 0.026, 0.14, m.carbon, 0, 0.862, z(0.954), -0.13, 0, 0);
      for (const s of [-1, 1]) {
        box(0.036, 0.038, 0.10, m.carbon, s * 0.54, 0.844, z(0.956), -0.10, 0, 0);
      }
      // Sculpted exposed carbon-fiber rear diffuser tucked under rear bumper
      box(1.32, 0.17, 0.14, m.carbon, 0, 0.23, z(0.976));
      box(1.36, 0.020, 0.13, m.gunmetal, 0, 0.32, z(0.974));
      for (const fx of [-0.48, -0.32, -0.19, 0.19, 0.32, 0.48]) {
        box(0.022, 0.15, 0.17, m.carbon, fx, 0.212, z(0.982));
      }
      // Center-mounted dual large brushed-titanium exhaust tips (中置雙出)
      box(0.34, 0.11, 0.11, m.dark, 0, 0.232, z(0.974));
      for (const dx of [-0.088, 0.088]) {
        cyl(0.052, 0.13, m.titanium, dx, 0.232, z(0.986), 'z', 18);
        cyl(0.041, 0.14, m.dark, dx, 0.232, z(0.992), 'z', 14);
      }
    },
  },
].map(s => ({ ...s, style: 'limited', topSpeed: s.maxKmh * KMH, colors: [s.paint], limited: true }));

export function buildLimitedCarMesh(THREE, spec) {
  return withGlbModel(THREE, buildPlainLimitedMesh(THREE, spec), spec.id === 'big-bull' ? 'big-bull/BigBull.glb' : `limited/${spec.id}.glb`, null);
}
function buildPlainLimitedMesh(THREE, spec) {
  if (spec.id === 'rmp4') return buildRmp4Mesh(THREE, spec);
  const g = new THREE.Group();
  const L = spec.len, W = spec.wid, hL = L / 2, halfW = W / 2;
  const R = spec.wheelR;

  const paintMat = (color, extra = {}) => new THREE.MeshPhysicalMaterial({
    color, metalness: 0.38, roughness: 0.24, clearcoat: 0.85, clearcoatRoughness: 0.12,
    flatShading: !!spec.faceted, ...extra,
  });
  const m = {
    paint: paintMat(spec.paint),
    paint2: paintMat(spec.paint2 ?? 0x15171b),
    carbon: new THREE.MeshPhysicalMaterial({ color: 0x191c22, metalness: 0.25, roughness: 0.38, clearcoat: 0.45 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0f1822, metalness: 0.2, roughness: 0.06, clearcoat: 1.0, clearcoatRoughness: 0.04 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.78, metalness: 0.12 }),
    gunmetal: new THREE.MeshStandardMaterial({ color: 0x454b54, metalness: 0.72, roughness: 0.28 }),
    titanium: new THREE.MeshStandardMaterial({ color: 0xb9bfc6, metalness: 0.85, roughness: 0.24 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xe6ebf0, metalness: 0.82, roughness: 0.18 }),
    head: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff8e6, emissiveIntensity: 0.65, roughness: 0.1 }),
    tail: new THREE.MeshStandardMaterial({ color: 0xe61c24, emissive: 0xe61515, emissiveIntensity: 0.75, roughness: 0.18 }),
    tire: new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.88, metalness: 0.05 }),
    rim: new THREE.MeshStandardMaterial({ color: spec.rimColor ?? 0xd0d6dc, metalness: 0.78, roughness: 0.22 }),
    rimDark: new THREE.MeshStandardMaterial({ color: 0x22252b, metalness: 0.55, roughness: 0.42 }),
    rotor: new THREE.MeshStandardMaterial({ color: 0x9aa2ab, metalness: 0.72, roughness: 0.35 }),
    caliper: new THREE.MeshStandardMaterial({ color: spec.caliperColor ?? 0xd92626, metalness: 0.3, roughness: 0.35 }),
  };

  const add = (geo, mat) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };
  const z = zf => -hL + zf * L;

  // 1. Sample lower body stations densely
  const bodySamples = sampleTable(spec.body, spec.faceted ? 3 : 5, spec.faceted);
  const axleZs = spec.axle.map(z);
  const archR = R * 1.10;

  const archCutAt = zz => {
    let h = 0;
    for (const az of axleZs) {
      const dz = Math.abs(zz - az);
      if (dz < archR) h = Math.max(h, R + Math.sqrt(archR * archR - dz * dz));
    }
    return h;
  };

  const bodyRings = [];
  const ringMeta = [];
  for (const row of bodySamples) {
    const [zf, hoodY, fenderY, shoulderY, widthF, waistPinch, sillY] = row;
    const zz = z(zf);
    const bw = widthF * halfW;
    const archY = archCutAt(zz);
    const inArch = archY > sillY + 0.02;
    const tuck = inArch ? 0.25 : waistPinch * halfW;
    const flare = inArch ? 0.016 : 0;

    const sillX = Math.max(0.32, bw * 0.86 - (inArch ? 0.27 : 0));
    const lowY = sillY + (shoulderY - sillY) * 0.30;
    const lowX = Math.max(0.34, bw * 0.96 - (inArch && lowY < archY ? 0.27 : tuck * 0.7));
    const midY = sillY + (shoulderY - sillY) * 0.65;
    const midX = Math.max(0.36, bw * 1.00 - (inArch && midY < archY ? 0.25 : tuck) + (inArch && midY >= archY ? flare : 0));
    const shX = bw * 0.97 + (inArch && shoulderY >= archY ? flare : 0);
    const fendX = bw * 0.74;
    const midHoodX = bw * 0.38;
    const midHoodY = hoodY + (fenderY - hoodY) * 0.32;

    const right = [
      [0, sillY, zz],
      [sillX, sillY + 0.02, zz],
      [lowX, lowY, zz],
      [midX, midY, zz],
      [shX, shoulderY, zz],
      [fendX, fenderY, zz],
      [midHoodX, midHoodY, zz],
      [0, hoodY, zz],
    ];
    const left = [];
    for (let k = right.length - 2; k >= 1; k--) left.push([-right[k][0], right[k][1], zz]);
    bodyRings.push([...right, ...left]);
    ringMeta.push({ zf, hoodY, fenderY, shoulderY, bw, shX, fendX, midHoodX, midHoodY, sillY });
  }

  const bodyMeshes = buildLoft(
    THREE,
    bodyRings,
    m,
    (i, seg) => (spec.toneFn ? spec.toneFn(ringMeta[i].zf, seg) : 'paint'),
    { faceted: spec.faceted, capFront: true, capRear: true, frontTone: 'paint', rearTone: spec.paint2 && spec.toneFn ? spec.toneFn(1, 0) : 'paint' }
  );
  for (const mesh of bodyMeshes) g.add(mesh);

  const metaAt = zf => {
    let i = 0;
    while (i + 2 < ringMeta.length && ringMeta[i + 1].zf < zf) i++;
    const a = ringMeta[i], b = ringMeta[i + 1];
    const t = Math.max(0, Math.min(1, (zf - a.zf) / (b.zf - a.zf || 1)));
    const lerp = k => a[k] + (b[k] - a[k]) * t;
    return {
      hoodY: lerp('hoodY'), fenderY: lerp('fenderY'), shoulderY: lerp('shoulderY'),
      bw: lerp('bw'), shX: lerp('shX'), fendX: lerp('fendX'),
      midHoodX: lerp('midHoodX'), midHoodY: lerp('midHoodY'), sillY: lerp('sillY'),
    };
  };
  const surfY = (zf, xAbs) => {
    const r = metaAt(zf);
    const x = Math.abs(xAbs);
    if (x <= r.midHoodX) return r.hoodY + (r.midHoodY - r.hoodY) * (x / (r.midHoodX || 1));
    if (x <= r.fendX) return r.midHoodY + (r.fenderY - r.midHoodY) * ((x - r.midHoodX) / (r.fendX - r.midHoodX || 1));
    return r.fenderY + (r.shoulderY - r.fenderY) * Math.min(1, (x - r.fendX) / (r.shX - r.fendX || 1));
  };
  const sideX = zf => metaAt(zf).bw * 0.96;

  // 2. Sculpted separate greenhouse / cabin canopy
  const cabSamples = sampleTable(spec.cabin, spec.faceted ? 2 : 4, spec.faceted);
  const cabRings = [];
  const cabModes = [];
  for (const row of cabSamples) {
    const [zf, baseY, roofY, bFrac, rFrac, mode] = row;
    const zz = z(zf);
    const bx = bFrac * halfW, rx = rFrac * halfW;
    const y0 = baseY - 0.03;
    const yMid = y0 + (roofY - y0) * 0.56;
    const xMid = bx + (rx - bx) * 0.52;
    const crownY = roofY + 0.018;
    const ring = [
      [0, y0, zz],
      [bx, y0, zz],
      [xMid, yMid, zz],
      [rx, roofY, zz],
      [rx * 0.45, crownY, zz],
      [-rx * 0.45, crownY, zz],
      [-rx, roofY, zz],
      [-xMid, yMid, zz],
      [-bx, y0, zz],
    ];
    cabRings.push(ring);
    cabModes.push(mode);
  }
  const roofTone = spec.roofGlass ? 'glass' : spec.roofCarbon ? 'carbon' : (spec.toneFn ? spec.toneFn(0.5, 7) : 'paint');
  const cabMeshes = buildLoft(
    THREE,
    cabRings,
    m,
    (i, seg) => {
      const mode = cabModes[i];
      if (seg === 0 || seg === 8) return null;
      const isSide = seg === 1 || seg === 2 || seg === 6 || seg === 7;
      const isTop = seg === 3 || seg === 4 || seg === 5;
      if (mode === 'windshield') return isTop || isSide ? 'glass' : roofTone;
      if (mode === 'side') return isSide ? 'glass' : roofTone;
      if (mode === 'rearGlass') return isTop ? 'glass' : (seg === 2 || seg === 6 ? 'glass' : roofTone);
      return roofTone;
    },
    { faceted: spec.faceted, capFront: false, capRear: true, rearTone: spec.roofGlass ? 'paint' : roofTone }
  );
  for (const mesh of cabMeshes) g.add(mesh);

  // Subtle A-pillars framing the windshield
  const c0 = spec.cabin[0], c1 = spec.cabin[1];
  for (const s of [-1, 1]) {
    const p0 = new THREE.Vector3(s * c0[3] * halfW * 0.96, c0[1], z(c0[0]));
    const p1 = new THREE.Vector3(s * c1[4] * halfW * 1.02, c1[2], z(c1[0]));
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const len = dir.length();
    const pil = add(new THREE.CylinderGeometry(0.025, 0.030, len, 8), roofTone === 'carbon' ? m.carbon : m.paint);
    pil.position.copy(p0).addScaledVector(dir, 0.5);
    pil.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  }

  // 3. Recessed 3D dark wheel-well inner liners (radius R * 1.03 so they NEVER poke through low fenders!)
  for (const [isFront, zf] of [[true, spec.axle[0]], [false, spec.axle[1]]]) {
    const zz = z(zf);
    const ww = isFront ? 0.25 : 0.30;
    const archShell = new THREE.CylinderGeometry(R * 1.03, R * 1.03, ww + 0.06, 22, 1, true, 0, Math.PI);
    archShell.rotateZ(Math.PI / 2);
    for (const s of [-1, 1]) {
      const liner = add(archShell, m.dark);
      liner.position.set(s * (halfW - ww / 2 - 0.06), R, zz);
      liner.material.side = THREE.DoubleSide;
    }
  }

  // 4. Flat dark underbody floor tray
  const box = (w, h, d, mat, x, y, zz, rx = 0, ry = 0, rz = 0) => {
    const b = add(new THREE.BoxGeometry(w, h, d), mat);
    b.position.set(x, y, zz);
    b.rotation.set(rx, ry, rz);
    return b;
  };
  const cyl = (r, len, mat, x, y, zz, axis = 'z', seg = 18) => {
    const c = add(new THREE.CylinderGeometry(r, r, len, seg), mat);
    c.position.set(x, y, zz);
    if (axis === 'z') c.rotation.x = Math.PI / 2;
    else if (axis === 'x') c.rotation.z = Math.PI / 2;
    return c;
  };
  const sph = (r, mat, x, y, zz, sx = 1, sy = 1, sz = 1) => {
    const s = add(new THREE.SphereGeometry(r, 18, 12), mat);
    s.position.set(x, y, zz);
    s.scale.set(sx, sy, sz);
    return s;
  };
  box(W * 0.72, 0.04, L * 0.84, m.dark, 0, spec.cl + 0.02, 0);

  // 5. Car-specific signature features
  spec.features({ THREE, g, add, box, cyl, sph, z, surfY, sideX, m, L, W });

  // 6. Detailed multi-spoke 3D wheels with staggered widths & stationary calipers
  const frontPivots = [], spinMeshes = [];
  for (const [isFront, zf] of [[true, spec.axle[0]], [false, spec.axle[1]]]) {
    const ww = isFront ? 0.25 : 0.30;
    const wx = halfW - ww / 2 - 0.015;
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(s * wx, R, z(zf));
      const { wheel, caliper } = buildDetailedWheel(THREE, R, ww, spec.wheelStyle || 'y5', m);
      if (s < 0) {
        wheel.scale.x = -1;
        caliper.position.x = -caliper.position.x;
      }
      pivot.add(wheel, caliper);
      g.add(pivot);
      if (isFront) frontPivots.push(pivot);
      spinMeshes.push(wheel);
    }
  }

  g.name = 'limited-' + spec.id;
  g.userData = { headMat: m.head, frontPivots, spinMeshes, wheelR: R };
  return g;
}

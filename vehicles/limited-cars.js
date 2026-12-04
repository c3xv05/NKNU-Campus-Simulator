// Developer-only limited supercars (user 2026-12-04). Each model follows the proportions and
// signature shapes of a real car the user named, under the user's in-game nickname; no badges,
// logos or brand lettering are modelled. Units are metres, front is -Z.
//
// Body = a hull lofted through side/plan stations. Station: [zf, top, belt, beltHalf, roofHalf, glass]
//   zf: 0 nose .. 1 tail; top/belt: heights (m); beltHalf/roofHalf: fraction of the half width;
//   glass: 0 none, 1 side windows, 2 side windows + roof band (windshield / rear glass) to the next station.

const KMH = 1 / 3.6;

export const LIMITED_MODELS = [
  {
    id: 'big-bull', label: '大牛', len: 4.78, wid: 2.03, h: 1.14, wheelR: 0.36, axle: [0.185, 0.75], cl: 0.12, faceted: true,
    maxKmh: 94, accel: 17.5, paint: 0xf08a00,
    stations: [[0, .46, .40, .86, .60, 0], [.08, .62, .55, .95, .80, 0], [.30, .80, .72, 1, .78, 2], [.50, 1.14, .78, 1, .55, 1], [.64, 1.08, .80, 1, .55, 0], [.80, .92, .82, 1, .70, 0], [.95, .86, .80, .98, .85, 0], [1, .76, .68, .94, .85, 0]],
    features(k) {
      const { box, cyl, z, at, m } = k;
      for (const s of [-1, 1]) {
        box(.46, .045, .14, m.head, s * .6, at(.06).top - .04, z(.06), 0, s * .38, s * .06);
        box(.5, .16, .08, m.dark, s * .55, .30, z(.01), 0, s * .2);
        box(.06, .3, .9, m.dark, s * (at(.64).bw + .005), at(.64).belt - .14, z(.64), 0, 0, s * .15);
        box(.3, .05, .04, m.tail, s * .62, .64, z(1) - .01, 0, 0, s * .55);
        box(.3, .05, .04, m.tail, s * .62, .52, z(1) - .01, 0, 0, -s * .55);
      }
      box(.95, .03, .62, m.dark, 0, at(.78).top + .012, z(.78));
      box(1.45, .03, .22, m.dark, 0, at(.93).top + .05, z(.93));
      cyl(.075, .12, m.chrome, 0, .40, z(1) - .02, 'z', 6);
    },
  },
  {
    id: 'benben-gt', label: '賓賓哥跑車', len: 4.55, wid: 1.94, h: 1.29, wheelR: .35, axle: [.2, .78], cl: .12,
    maxKmh: 88, accel: 14.8, paint: 0xc9ccd0,
    stations: [[0, .52, .46, .82, .55, 0], [.06, .70, .62, .95, .80, 0], [.40, .86, .80, 1, .80, 2], [.58, 1.29, .86, 1, .55, 1], [.74, 1.18, .88, 1, .55, 2], [.88, .98, .90, 1, .75, 0], [.97, .92, .86, .98, .85, 0], [1, .80, .70, .94, .85, 0]],
    features(k) {
      const { box, cyl, z, at, m } = k;
      box(.64, .32, .06, m.dark, 0, .47, z(0) + .04);
      for (let i = -5; i <= 5; i++) box(.018, .3, .07, m.chrome, i * .055, .47, z(0) + .03);
      for (const s of [-1, 1]) {
        box(.38, .06, .2, m.head, s * .62, at(.05).top - .05, z(.05), 0, s * .32);
        box(.34, .045, .06, m.tail, s * .6, at(.98).top - .06, z(1) - .005);
        box(.03, .1, .3, m.dark, s * (at(.26).bw + .005), at(.26).belt - .16, z(.26));
        for (const dx of [.48, .6]) cyl(.045, .1, m.chrome, s * dx, .3, z(1) - .02, 'z');
      }
      box(1.3, .03, .16, k.m.paint, 0, at(.97).top + .02, z(.97));
    },
  },
  {
    id: 'baobao-ma', label: '寶寶馬', len: 4.79, wid: 1.89, h: 1.39, wheelR: .35, axle: [.17, .77], cl: .13,
    maxKmh: 86, accel: 13.8, paint: 0x1f5fa8,
    stations: [[0, .58, .52, .86, .60, 0], [.05, .74, .68, .96, .82, 0], [.30, .88, .84, 1, .85, 2], [.46, 1.39, .88, 1, .62, 1], [.66, 1.34, .88, 1, .62, 2], [.82, 1.0, .92, 1, .80, 0], [.97, .98, .90, .98, .85, 0], [1, .86, .76, .95, .85, 0]],
    features(k) {
      const { box, cyl, z, at, m } = k;
      for (const s of [-1, 1]) {
        box(.33, .52, .05, m.chrome, s * .18, .44, z(0) + .045);
        box(.28, .47, .06, m.dark, s * .18, .44, z(0) + .04);
        for (let i = 0; i < 5; i++) box(.012, .44, .065, m.chrome, s * (.08 + i * .05), .44, z(0) + .035);
        box(.4, .07, .18, m.head, s * .6, at(.04).top - .06, z(.04), 0, s * .26);
        box(.38, .06, .06, m.tail, s * .58, at(.98).top - .07, z(1) - .005);
        box(.08, .14, .06, m.tail, s * .74, at(.98).top - .14, z(1) - .005);
        for (const dx of [.52, .64]) cyl(.05, .1, m.chrome, s * dx, .32, z(1) - .02, 'z');
      }
      box(1.2, .025, .08, m.dark, 0, at(.97).top + .02, z(.97));
      box(1.1, .02, .9, m.dark, 0, at(.55).top + .006, z(.55));    // carbon roof panel
    },
  },
  {
    id: 'weimeng-long', label: '威孟龍', len: 4.46, wid: 2.0, h: 1.20, wheelR: .36, axle: [.19, .8], cl: .11,
    maxKmh: 100, accel: 18.5, paint: 0x1d3f7a, paint2: 0x16181b,
    tone: (zf, band) => zf > .56 || (zf > .3 && band >= 3 && band <= 5) ? 'paint2' : 'paint',
    stations: [[0, .50, .44, .80, .55, 0], [.07, .70, .62, .95, .85, 0], [.32, .82, .78, 1, .85, 2], [.48, 1.20, .82, 1, .55, 1], [.62, 1.17, .84, 1, .55, 0], [.80, 1.0, .86, 1, .75, 0], [.96, .92, .82, .98, .85, 0], [1, .82, .70, .94, .85, 0]],
    features(k) {
      const { box, cyl, sph, z, at, m, THREE, add } = k;
      const shoe = add(new THREE.TorusGeometry(.15, .025, 8, 24, Math.PI * 1.35), m.chrome);
      shoe.position.set(0, .45, z(0) + .02); shoe.rotation.z = -Math.PI * .175 - Math.PI / 2 + Math.PI;
      const fill = add(new THREE.CircleGeometry(.15, 24), m.dark); fill.position.set(0, .45, z(0) + .015); fill.rotation.y = Math.PI;
      for (const s of [-1, 1]) {
        for (const dx of [.56, .72]) sph(.065, m.head, s * dx, at(.06).top - .06, z(.06), 1, .8, 1);
        cyl(.13, .42, m.dark, s * .28, at(.66).top + .03, z(.68), 'z');
        box(.03, .24, .36, m.chrome, s * (at(.5).bw + .006), at(.5).belt - .08, z(.5));   // C-line accent
      }
      for (let i = -2; i <= 2; i++) box(.04, .04, .7, m.chrome, i * .14, at(.82).top + .02, z(.82));
      box(1.5, .04, .05, m.tail, 0, at(.98).top - .06, z(1) - .005);
      box(.28, .12, .06, m.dark, 0, .34, z(1) - .01);
      box(1.3, .03, .24, k.m.paint2, 0, at(.92).top + .04, z(.92));
    },
  },
  {
    id: 'old-mac', label: '老麥', len: 4.54, wid: 1.93, h: 1.20, wheelR: .35, axle: [.19, .78], cl: .11,
    maxKmh: 95, accel: 17.8, paint: 0xff7a00,
    stations: [[0, .46, .42, .82, .55, 0], [.06, .64, .58, .95, .85, 0], [.28, .78, .74, 1, .82, 2], [.46, 1.20, .78, 1, .55, 1], [.64, 1.10, .80, 1, .55, 2], [.80, .98, .84, 1, .72, 0], [.95, .92, .82, .98, .85, 0], [1, .84, .72, .95, .85, 0]],
    features(k) {
      const { box, cyl, z, at, m } = k;
      for (const s of [-1, 1]) {
        box(.34, .17, .2, m.dark, s * .6, at(.05).top - .1, z(.05), 0, s * .3);
        box(.3, .03, .05, m.head, s * .6, at(.05).top - .04, z(.04), 0, s * .3, s * .15);
        box(.06, .26, .72, m.dark, s * (at(.5).bw + .005), at(.5).belt - .13, z(.5));
        for (let i = 0; i < 3; i++) box(.36, .02, .04, m.tail, s * .58, at(.98).top - .04 - i * .05, z(1) - .005);
        cyl(.05, .1, m.chrome, s * .12, .66, z(1) - .02, 'z');
      }
      box(1.5, .03, .3, k.m.paint, 0, at(.95).top + .03, z(.95));
      box(1.2, .14, .05, m.dark, 0, .48, z(1) - .01);
    },
  },
  {
    id: 'bao-jie', label: '寶傑', len: 4.57, wid: 1.85, h: 1.28, wheelR: .34, axle: [.17, .7], cl: .12,
    maxKmh: 90, accel: 15.5, paint: 0xf4f4f2,
    stations: [[0, .56, .50, .86, .60, 0], [.06, .72, .62, .96, .80, 0], [.28, .84, .78, 1, .80, 2], [.45, 1.28, .84, 1, .55, 1], [.62, 1.20, .86, 1, .55, 2], [.78, 1.04, .90, 1, .72, 0], [.92, .95, .88, .98, .82, 0], [1, .80, .72, .94, .85, 0]],
    features(k) {
      const { box, cyl, z, at, m } = k;
      for (const s of [-1, 1]) {
        const lamp = cyl(.135, .14, m.chrome, s * .6, at(.08).top - .01, z(.075), 'z'); lamp.rotation.x = Math.PI / 2 - .35;
        const lens = cyl(.12, .15, m.head, s * .6, at(.08).top - .01, z(.07), 'z'); lens.rotation.x = Math.PI / 2 - .35;
        box(.03, .3, .08, m.dark, s * .3, at(.96).top + .15, z(.94));          // swan-neck stands
        cyl(.045, .1, m.chrome, s * .07, .32, z(1) - .02, 'z');
      }
      box(1.3, .12, .06, m.dark, 0, .3, z(0) + .03);
      box(1.6, .035, .05, m.tail, 0, at(.98).top - .06, z(1) - .006);
      box(1.6, .03, .3, m.dark, 0, at(.96).top + .3, z(.95));
    },
  },
  {
    id: 'lawan-fa', label: '拉完了法', len: 4.70, wid: 1.99, h: 1.12, wheelR: .36, axle: [.2, .76], cl: .1,
    maxKmh: 98, accel: 18.2, paint: 0xc8102e, paint2: 0x141414,
    tone: (zf, band, glass) => glass && band >= 3 && band <= 5 ? 'paint2' : 'paint',
    stations: [[0, .42, .38, .78, .50, 0], [.07, .60, .55, .94, .80, 0], [.30, .80, .76, 1, .70, 2], [.47, 1.12, .80, 1, .45, 1], [.62, 1.04, .82, 1, .48, 0], [.80, .96, .86, 1, .75, 0], [.96, .90, .82, .98, .85, 0], [1, .80, .70, .94, .85, 0]],
    features(k) {
      const { box, cyl, z, at, m } = k;
      box(1.1, .12, .26, m.dark, 0, .22, z(.04));
      box(.12, .05, .3, k.m.paint, 0, .32, z(.02));                        // nose blade
      for (const s of [-1, 1]) {
        box(.44, .05, .26, m.head, s * .6, at(.12).top - .03, z(.12), 0, s * .42);
        for (const dx of [.45, .68]) cyl(.075, .06, m.tail, s * dx, at(.98).top - .1, z(1) - .01, 'z');
        box(.06, .22, .6, m.dark, s * (at(.6).bw + .005), at(.6).belt - .14, z(.6));
      }
      for (const dx of [-.12, 0, .12]) cyl(.05, .1, m.chrome, dx, .42, z(1) - .02, 'z');
      box(1.2, .03, .14, k.m.paint, 0, at(.97).top + .02, z(.97));
    },
  },
].map(s => ({ ...s, style: 'limited', topSpeed: s.maxKmh * KMH, colors: [s.paint], limited: true }));

const catmull = (p0, p1, p2, p3, t) => {
  const m1 = (p2 - p0) * .5, m2 = (p3 - p1) * .5, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p1 + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2 + (t3 - t2) * m2;
};

export function buildLimitedCarMesh(THREE, spec) {
  const g = new THREE.Group();
  const L = spec.len, W = spec.wid, hL = L / 2, half = W / 2 * .94, cl = spec.cl;
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, metalness: .4, roughness: .32, flatShading: !!spec.faceted, ...o });
  const m = {
    paint: std(spec.paint), paint2: std(spec.paint2 ?? 0x16181b),
    glass: std(0x16222c, { metalness: .4, roughness: .06 }), dark: std(0x1c1e22, { roughness: .7, metalness: .15 }),
    chrome: std(0xe6eaee, { metalness: .3, roughness: .25 }),
    head: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff6e0, emissiveIntensity: .45, roughness: .1 }),
    tail: new THREE.MeshStandardMaterial({ color: 0xd92626, emissive: 0xd91e1e, emissiveIntensity: .55, roughness: .2 }),
  };
  const add = (geo, mat) => { const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh); return mesh; };

  // Sample the station table into rings.
  const st = spec.stations, rings = [];
  const steps = spec.faceted ? 1 : 5;
  for (let i = 0; i + 1 < st.length; i++) for (let j = 0; j < steps || (i + 2 === st.length && j === steps); j++) {
    const t = j / steps, p = k => st[Math.max(0, Math.min(st.length - 1, k))];
    const v = [0, 1, 2, 3, 4].map(c => spec.faceted ? p(i)[c] + (p(i + 1)[c] - p(i)[c]) * t : catmull(p(i - 1)[c], p(i)[c], p(i + 1)[c], p(i + 2)[c], t));
    rings.push({ zf: v[0], top: v[1], belt: v[2], bw: v[3] * half, rw: v[4] * half, glass: t === 1 ? 0 : st[i][5] });
  }
  const at = zf => {
    let i = 0; while (i + 2 < rings.length && rings[i + 1].zf < zf) i++;
    const a = rings[i], b = rings[i + 1], t = Math.max(0, Math.min(1, (zf - a.zf) / (b.zf - a.zf || 1)));
    return { top: a.top + (b.top - a.top) * t, belt: a.belt + (b.belt - a.belt) * t, bw: a.bw + (b.bw - a.bw) * t, rw: a.rw + (b.rw - a.rw) * t };
  };
  const z = zf => -hL + zf * L;
  // Cross-section: bottom, sill, belt, shoulder, roof on each side (10 vertices).
  const pos = [];
  const gauss = (zf, c, w) => Math.exp(-(((zf - c) / w) ** 2));
  for (const r of rings) {
    // Haunches over the wheels and rounded overhangs: the sill and floor curl up at both ends.
    const bw = r.bw * (1 + .045 * gauss(r.zf, spec.axle[1], .09) + .02 * gauss(r.zf, spec.axle[0], .08));
    const end = Math.max(0, .1 - r.zf, r.zf - .9) / .1, lift = end * end;
    const sy = r.belt + (r.top - r.belt) * .75, sw = bw + (r.rw - bw) * .8, zz = z(r.zf);
    const sill = cl + .14 + lift * (r.belt - cl - .14) * .55;
    const side = [[bw * (.8 - .1 * lift), cl + lift * .12], [bw * (.88 - .06 * lift), sill], [bw, r.belt], [sw, sy], [r.rw, r.top]];
    for (const [x, y] of side) pos.push(-x, y, zz);
    for (const [x, y] of [...side].reverse()) pos.push(x, y, zz);
  }
  const groups = { paint: [], paint2: [], glass: [] }, n = 10;
  for (let i = 0; i + 1 < rings.length; i++) for (let b = 0; b < n; b++) {
    const glass = rings[i].glass, glassBand = (glass >= 1 && (b === 2 || b === 6)) || (glass === 2 && b >= 3 && b <= 5);
    const tone = glassBand ? 'glass' : spec.tone ? spec.tone(rings[i].zf, b, glass) : 'paint';
    const a0 = i * n + b, a1 = i * n + (b + 1) % n, c0 = a0 + n, c1 = a1 + n;
    groups[tone].push(a0, c0, a1, a1, c0, c1);
  }
  const last = (rings.length - 1) * n;
  for (let k = 1; k + 1 < n; k++) groups.paint.push(0, k + 1, k, last, last + k, last + k + 1);
  for (const [tone, idx] of Object.entries(groups)) {
    if (!idx.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    const out = spec.faceted ? geo.toNonIndexed() : geo;
    out.computeVertexNormals();
    const mesh = add(out, m[tone]);
    mesh.material.side = THREE.DoubleSide;
  }

  // Helpers for the signature details.
  const box = (w, h, d, mat, x, y, zz, rx = 0, ry = 0, rz = 0) => { const b = add(new THREE.BoxGeometry(w, h, d), mat); b.position.set(x, y, zz); b.rotation.set(rx, ry, rz); return b; };
  const cyl = (r, len, mat, x, y, zz, axis = 'z', seg = 18) => { const c = add(new THREE.CylinderGeometry(r, r, len, seg), mat); c.position.set(x, y, zz); if (axis === 'z') c.rotation.x = Math.PI / 2; else if (axis === 'x') c.rotation.z = Math.PI / 2; return c; };
  const sph = (r, mat, x, y, zz, sx = 1, sy = 1, sz = 1) => { const s = add(new THREE.SphereGeometry(r, 16, 10), mat); s.position.set(x, y, zz); s.scale.set(sx, sy, sz); return s; };
  // Common: dark lower splitter/diffuser and mirrors.
  box(W * .8, .06, L * .9, m.dark, 0, cl + .03, 0);
  for (const s of [-1, 1]) {
    const mz = st.find(x => x[5] === 2)?.[0] ?? .3, a = at(mz + .04);
    box(.16, .07, .11, m.paint, s * (a.bw + .08), a.belt + .08, z(mz + .04));
  }
  spec.features({ THREE, g, add, box, cyl, sph, z, at, m, L, W });
  // Dark wheel wells on the body sides so the wheels read as sitting in arches.
  for (const zf of spec.axle) for (const s of [-1, 1]) {
    const well = add(new THREE.CircleGeometry(spec.wheelR * 1.16, 20, 0, Math.PI), m.dark);
    well.position.set(s * (at(zf).bw * 1.02 + .012), spec.wheelR, z(zf)); well.rotation.y = s * Math.PI / 2;
    well.material.side = THREE.DoubleSide;
  }

  // Wheels with multi-spoke rims and calipers.
  const R = spec.wheelR, ww = .27, wx = W / 2 - ww / 2 - .01;
  const tire = new THREE.CylinderGeometry(R, R, ww, 22); tire.rotateZ(Math.PI / 2);
  const rim = new THREE.CylinderGeometry(R * .7, R * .7, ww + .02, 10); rim.rotateZ(Math.PI / 2);
  const hub = new THREE.CylinderGeometry(R * .18, R * .18, ww + .04, 8); hub.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x151618, roughness: .92 });
  const caliper = new THREE.MeshStandardMaterial({ color: 0xd8b21c, roughness: .4 });
  const frontPivots = [], spinMeshes = [];
  for (const [front, zf] of [[true, spec.axle[0]], [false, spec.axle[1]]]) for (const s of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.position.set(s * wx, R, z(zf));
    const wheel = new THREE.Group();
    wheel.add(new THREE.Mesh(tire, tireMat), new THREE.Mesh(rim, m.chrome), new THREE.Mesh(hub, m.dark));
    const cal = new THREE.Mesh(new THREE.BoxGeometry(.05, .16, .22), caliper); cal.position.set(-s * .1, .12, 0);
    pivot.add(wheel, cal); g.add(pivot);
    if (front) frontPivots.push(pivot);
    spinMeshes.push(wheel);
  }
  g.name = 'limited-' + spec.id;
  g.userData = { headMat: m.head, frontPivots, spinMeshes, wheelR: R };
  return g;
}

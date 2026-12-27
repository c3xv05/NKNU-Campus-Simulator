// First-person cabins of the developer-limited cars (user 2026-12-25: 「接下來把限定車的內裝也做修改」).
// Every car has its own dashboard section, vents, console, seats, wheel and colours; the general idea follows
// real flagship cars of the same kind, the shapes are our own: no badges, no names, no lettering.
// RMP4 (vehicles/rmp4-cabin.js) and ZX (vehicles/zx/) have modelled cabins of their own and are not built here.
// Frame: driver's eye at the origin, -z forward, +x to the passenger, metres. Dials: limited-displays.js.
import { cabinKit, mergeStill } from './everyday-cabin.js';

const T = (upper, lower, seat, bolster, insert, leather, roof, stitch, ambient, accent, more) => ({ upper, lower, seat, bolster, insert, leather, roof, stitch, ambient, accent, ...more });
// face: instrument screen [w, h, x, y, z, tilt], px: its canvas. info: centre screen [w, h, x, y, z, tilt, turn].
export const LIMITED_CABINS = {
  'big-bull': { theme: T('#303033', '#47474b', '#86583a', '#39393c', ['carbon'], '#262628', '#2e2e31', '#d98548', '#e8813a', '#c8622a', { suede: true, pattern: 'hex' }),
    face: [.300, .100, 0, -.146, -.715, -.12], px: [660, 220], info: [.150, .176], ipx: [270, 317], roof: [.205, -.45], rim: { r: .180, t: .0185, flat: .74, corner: .12 }, build: bigBull },
  'benben-gt': { theme: T('#2f2f30', '#a59784', '#b3a591', '#38383a', ['alloy', '#2a2b2d'], '#303031', '#3c3c3d', '#cdbfa8', '#e6c49a', '#a8493d', { pattern: 'flute' }),
    face: [.330, .110, 0, -.146, -.715, -.12], px: [660, 220], info: [.245, .125, .345, -.183, -.640, -.10, -.14], ipx: [410, 209], roof: [.235, -.43], rim: { r: .180, t: .0180, flat: .80 }, build: benben },
  'baobao-ma': { theme: T('#33363a', '#868d92', '#8f979c', '#383c41', ['carbon'], '#2f3235', '#4a4e52', '#7fa3cc', '#7fa9d8', '#a8453c', { pattern: 'quilt' }),
    face: [.272, .112, -.008, -.146, -.690, -.10], px: [612, 252], info: [.312, .112, .284, -.146, -.690, -.10, -.16], ipx: [560, 201], roof: [.265, -.43], rim: { r: .184, t: .0195, flat: 9 }, build: baobao },
  'weimeng-long': { theme: T('#2b3440', '#4c6885', '#547392', '#2f3b48', ['alloy', '#a3a9ad'], '#2b323b', '#333c47', '#b9cbe0', '#a9cdf0', '#4a78ac', { pattern: 'quilt' }),
    face: [.330, .118, 0, -.141, -.715, -.12], px: [660, 236], info: [.150, .086, .350, -.232, -.5640, -.30, -.26], ipx: [340, 195], roof: [.215, -.44], rim: { r: .178, t: .0170, flat: .82 }, build: weimeng },
  'old-mac': { theme: T('#3a3b3c', '#a39a8d', '#aca294', '#414243', ['carbon'], '#333435', '#454647', '#e08a4a', '#f0d9b8', '#cc6a2e', { suede: true, pattern: 'flute' }),
    face: [.290, .056, 0, -.158, -.700, -.10], px: [725, 140], info: [.126, .196, .322, -.274, -.545, -.22, -.30], ipx: [252, 392], roof: [.215, -.46], rim: { r: .176, t: .0175, flat: .80 }, build: oldMac },
  'bao-jie': { theme: T('#2c2c2d', '#3e3e40', '#b5b1a8', '#2d2d2e', ['alloy', '#7d8183'], '#29292a', '#353536', '#d8bd62', '#e8cf8a', '#c9a530', { suede: true, pattern: 'check' }),
    face: [.390, .108, 0, -.146, -.715, -.12], px: [794, 220], info: [.196, .106, .350, -.268, -.5835, -.10, 0], ipx: [380, 206], roof: [.255, -.42], rim: { r: .178, t: .0180, flat: 9 }, build: baoJie },
  'ma-jin': { theme: T('#302d2d', '#743b3b', '#7e4342', '#2e2b2b', ['carbon'], '#2a2828', '#3a3636', '#d9a59a', '#e07a68', '#b8332c', { pattern: 'flute' }),
    face: [.350, .112, 0, -.146, -.715, -.12], px: [700, 224], info: [.176, .098, .350, -.256, -.5380, -.20, -.24], ipx: [380, 212], roof: [.205, -.45], rim: { r: .177, t: .0185, flat: .76, top: .92 }, build: maJin },
  'super-truck': { theme: T('#8f8e8a', '#46484a', '#b4b2ac', '#4a4c4e', ['fabric', '#5a5c5e'], '#333537', '#3b3d3f', '#7c7e80', '#f2efe6', '#a8493d', { suede: true, truck: true }),
    face: null, info: [.430, .244, .372, -.176, -.640, -.08, -.16], ipx: [640, 363], roof: [.300, -.44], rim: { r: .180, t: .0175, box: 4.2 }, build: superTruck },
};

// Rim outline: a circle, optionally cut flat at the bottom / top, faceted corners, or a rounded box.
export function limitedRim({ r, flat = 9, top = 9, corner = 0, box }) {
  return Array.from({ length: 48 }, (_, i) => {
    const a = i / 48 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    if (box) return [Math.sign(c) * Math.abs(c) ** (2 / box) * r * 1.06, Math.sign(s) * Math.abs(s) ** (2 / box) * r * .78, 0];
    let x = c * r, y = s * r;
    if (corner) { const f = 1 - corner * .5 * Math.abs(Math.sin(a * 3)) ** 2 * .5; x *= f; y *= f; }
    if (y < -r * flat) { y = -r * flat + (y + r * flat) * .12; x *= 1.04; }
    if (y > r * top) { y = r * top + (y - r * top) * .15; x *= 1.02; }
    return [x, y, 0];
  });
}

export function buildLimitedCabin({ THREE, parent, id, m, eyeY, cx, L, R, slab, beam, tube, box }) {
  const C = LIMITED_CABINS[id], st = new THREE.Group(); st.name = 'limited-cabin'; parent.add(st);
  const k = cabinKit(THREE, st, m, tube), half = (R - L) / 2, floorY = -(eyeY - .29), [roofY, roofZ] = C.roof;
  const c = { THREE, st, m, C, cx, L, R, half, floorY, roofY, roofZ, rearZ: m.theme.truck ? 1.20 : .62, slab, beam, tube, box, ...k };
  Object.assign(c, parts(c));
  C.build(c);
  c.roofLining(); c.floor();
  mergeStill(THREE, st);
  return { screen: c.screen || C.info.slice(2), clock: c.clock };   // where the live screen and clock face go
}

// ---------------------------------------------------------------------------------------------------------
// Building blocks. `sweep` bends every dashboard layer the same way, so vents, seams and lights follow it.
function parts(c) {
  const { THREE, st, m, cx, L, R, half, floorY, roofY, roofZ, rearZ, slab, beam, tube, box, add, smooth, lin, curve, skin, stitch, disc, ring, padded } = c;
  const P = {};
  const wrap = x => .13 * Math.abs((x - cx) / half) ** 4.5;
  P.bend = () => [0, 0];                                    // (x, z, y) → [dz, dy], set per car
  P.at = (x, z, y) => { const [dz, dy] = c.bend(x, z, y); return [x, y + dy, z + dz + wrap(x) * smooth(-1.05, -.62, z)]; };
  P.crease = pts => pts.flatMap((p, i) => i && i < pts.length - 1 ? [p, p] : [p]);
  P.layer = (pts, mat, a = L - .01, b = R + .01, n = 44) => skin(lin(a, b, n), x => pts.map(([z, y]) => c.at(x, z, y)), mat);
  P.line = (y, z, a = L, b = R, n = 26) => lin(a, b, n).map(x => c.at(x, z, y));
  P.hair = (y, z, r, mat, a, b) => st.add(tube(c.line(y, z, a, b), r, mat, false, 60));
  // Instrument hood: exponent `e` makes it round (2) or square (8); `facet` gives straight planes.
  P.hood = ({ hw, peak, e = 6, facet, mat = m.dash, depth = .035, seam = true, x = 0, base = -.198 }) => {
    const h = t => { const a = Math.abs(t); return base + (peak - base) * (facet ? Math.min(1, (1 - a) / (1 - facet)) : (1 - a ** e) ** (1 / Math.min(e, 2.4))); };
    skin(facet ? [-1, -facet, -facet, facet, facet, 1] : lin(-1, 1, 36), t => curve([[-.90, base + .010], [-.83, base + .010 + (h(t) - base - .010) * .62], [-.76, h(t) - .003], [-.68, h(t)], [-.628, h(t) - .004], [-.616, h(t) - .011], [-.628, h(t) - .018], [-.70, h(t) - .0185], [-.77, h(t) - .022]], 3).map(([z, y]) => [x + t * hw, y, z - depth * t * t]), mat);
    if (seam) stitch(lin(-.88, .88, 18).map(t => [x + t * hw, h(t) - .003, -.6265 - depth * t * t]), [0, .8, .6]);
  };
  // Slot vent between a and b with real slats.
  P.slot = (a, b, y0, y1, z, { slats = 3, trim = m.satin, keys = 1 } = {}) => {
    const p = (pts, mat) => c.layer(pts, mat, a, b, 10), h = (y0 - y1) / (slats + 1);
    p([[z - .030, y0], [z - .030, y1]], m.under);
    for (let i = 1; i <= slats; i++) p([[z - .024, y0 - h * i + .002], [z - .001, y0 - h * i - .001], [z - .001, y0 - h * i - .003], [z - .024, y0 - h * i]], m.under);
    for (const y of [y0, y1]) c.hair(y, z, .0016, trim, a, b);
    for (const x of [a, b]) st.add(beam(c.at(x, z, y0), c.at(x, z, y1), .0034, .004, trim));
    for (let i = 0; i < keys; i++) { const q = c.at(a + (b - a) * (i + .5) / keys, z + .002, (y0 + y1) / 2); add(box(.006, (y0 - y1) * .42, .008, m.gloss), ...q); }
  };
  // Round turbine vent; `n` blades.
  P.turbine = (x, y, z, r, { rx = -.12, ry = 0, n = 9, trim = m.chrome, glow = m.ambient, hub = m.satin } = {}) => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.set(rx, ry, 0, 'YXZ'); st.add(g);
    const put = (o, dz = 0) => { o.position.z = dz; g.add(o); return o; };
    const cup = new THREE.CylinderGeometry(r * 1.10, r * .80, .040, 32, 1, true); cup.rotateX(Math.PI / 2); put(new THREE.Mesh(cup, m.gloss), -.020);
    put(disc(r * .98, .002, m.under, 32), -.022); const o = put(ring(r * 1.05, r * .11, trim)); o.scale.z = .8; put(ring(r * .90, .0012, glow), .001);
    for (let i = 0; i < n; i++) { const b = box(r * .72, .0022, .012, m.alloy), a = i / n * Math.PI * 2; b.position.set(Math.cos(a) * r * .55, Math.sin(a) * r * .55, -.008); b.rotation.set(.55, 0, a, 'ZXY'); g.add(b); }
    put(disc(r * .25, .016, hub, 20), -.004); put(ring(r * .25, .0011, trim), .005);
  };
  // Tunnel / console: sections [z, y, half width], with its side walls down to the floor.
  P.tunnel = (pts, mat, { side = m.soft, rail = m.satin, dx = 0, smoothed = true, lift = 0 } = {}) => {
    const X = cx + dx, s = smoothed ? (() => { const a = curve(pts.map(p => [p[0], p[1]]), 5), w = curve(pts.map((p, i) => [i, p[2]]), 5); return a.map((p, i) => [...p, w[i][1]]); })() : c.crease(pts);
    const round = u => Math.abs(u) > .92 ? (Math.abs(u) - .92) / .08 : 0;
    skin([-1, -.985, -.96, -.92, -.5, 0, .5, .92, .96, .985, 1], u => s.map(([z, y, w]) => [X + u * w, y - .012 * round(u) ** 2, z - .008 * round(u) ** 2]), mat);
    for (const q of [-1, 1]) {
      skin([0, 1], v => s.map(([z, y, w]) => [X + q * (w + v * .004), v ? (lift ? y - lift : floorY) : y - .012, z - .008]), side, q < 0);
      if (rail) st.add(tube(s.filter((_, i) => i % 2 === 0).map(([z, y, w]) => [X + q * (w - .007), y + .0012, z]), .0019, rail, false, 60));
    }
    // puts a part on the slope at z, `h` above it, facing away from the surface
    c.on = (mesh, x, z, h = 0, rz = 0) => {
      let i = 1; while (i < s.length - 1 && s[i][0] < z) i++;
      const [a, b] = [s[i - 1], s[i]], t = (z - a[0]) / (b[0] - a[0] || 1), dz = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dz, dy) || 1, ny = dz / l, nz = -dy / l;
      return add(mesh, X + x, a[1] + dy * t + ny * h, z + nz * h, -Math.atan2(ny, nz), 0, rz);
    };
  };
  P.key = (x, z, w = .024, d = .016, mat = m.alloy, mark = true, h = .005) => { c.on(slab(w, d, .007, Math.min(w, d) * .22, mat, .0015), x, z, h); if (mark) c.on(box(w * .42, .0011, .001, m.lens), x, z, h + .0022); };
  P.knob = (x, z, r, mat = m.satin, glow = m.ambient, h = .018) => { c.on(disc(r, h, mat, 32), x, z, h / 2); c.on(ring(r * 1.02, .0014, m.chrome), x, z, h); c.on(ring(r * 1.22, .0010, glow), x, z, .002); c.on(box(.0016, r * .5, .001, m.lens), x, z + 0, h + .0006); };
  P.cup = (x, z, r = .036) => { c.on(disc(r, .002, m.under, 32), x, z, .001); c.on(ring(r, .0026, m.satin), x, z, .003); c.on(ring(r * .84, .0010, m.gloss), x, z, .002); };
  // Guarded start button.
  P.start = (x, z, guard = false) => { c.on(disc(.017, .010, m.accent, 30), x, z, .006); c.on(ring(.0195, .0026, m.chrome), x, z, .006); c.on(ring(.0110, .0008, m.lens), x, z, .0115); if (guard) for (const s of [-1, 1]) { c.on(slab(.005, .050, .020, .002, m.accent, .0015), x + s * .026, z, .020); } if (guard) c.on(slab(.057, .010, .020, .003, m.accent, .0015), x, z - .027, .022); };
  // Doors. top/insert/arm heights may climb along z through `rise`.
  P.doors = ({ insert = m.insert, lower = m.soft, rise = () => 0, arm = .05, pull = 'bar', facet = false, light = true, bulge = 1, speaker = true } = {}) => {
    for (const s of [-1, 1]) {
      const X = s < 0 ? L : R, zs = lin(-1.02, rearZ, 34), put = (o, y, z) => [X - s * o, y + rise(z), z], rest = z => smooth(-.52, -.34, z) * (1 - smooth(.28, .44, z)), S = facet ? c.crease : p => curve(p, 3);
      const face = (f, mat) => skin(zs, z => f(z).map(([o, y]) => put(o, y, z)), mat, s < 0);
      face(() => S([[-.075, -.262], [-.030, -.256], [.004, -.259], [.017, -.272], [.018, -.292], [.012, -.318]]), m.dash);
      face(() => S([[.009, -.320], [.002, -.345], [.003, -.375], [.010, -.402]]), insert);
      face(z => { const a = rest(z) * arm; return S([[.012, -.404], [.014 + a * .55, -.411], [.018 + a, -.421], [.020 + a * 1.05, -.442], [.018 + a * .8 * bulge, -.472], [.014 + a * .3 * bulge, -.505], [.012, -.545], [.012, -.60]]); }, lower);
      face(() => [[.012, -.60], [.013, -.602], [.038, -.606], [.044, -.62], [.042, -.70], [.030, floorY]], m.under);
      const run = (o, y, a = -.98, b = rearZ - .02, n = 24) => lin(a, b, n).map(z => put(o, y, z));
      st.add(tube(run(.0125, -.3195), .0015, m.satin, false, 50)); if (light) st.add(tube(run(.0125, -.4035), .0016, m.ambient, false, 50));
      stitch(run(.0165, -.270), [-s, .5, 0]);
      const y0 = rise(-.36);
      add(slab(.105, .032, .006, .010, m.gloss, .002), X - s * .010, -.356 + y0, -.36, 0, -s * Math.PI / 2); add(slab(.066, .011, .010, .004, m.chrome, .003), X - s * .019, -.354 + y0, -.352, 0, -s * Math.PI / 2);
      if (pull === 'strap') { for (const z of [-.20, -.02]) add(disc(.010, .008, m.satin, 16), X - s * .020, -.372 + rise(z), z, 0, -s * Math.PI / 2); st.add(skinStrap([put(.020, -.372, -.20), put(.040, -.392, -.15), put(.046, -.398, -.11), put(.040, -.392, -.07), put(.020, -.372, -.02)], .012, m.accent)); }
      else if (pull === 'blade') { const a = [.030, -.398, -.22], b = [.034, -.352, .04]; st.add(tube([put(.008, -.402, -.235), put(...a), put(.034, -.375, -.09), put(...b), put(.008, -.348, .055)], .0072, m.satin, false, 24)); st.add(tube([put(.0335, -.3835, -.135), put(.034, -.375, -.09), put(.0345, -.3665, -.045)], .0082, m.accent, false, 10)); }
      else st.add(tube([put(.012, -.405, -.215), put(.046, -.372, -.200), put(.052, -.360, -.12), put(.046, -.372, -.04), put(.012, -.405, -.025)], .0085, m.satin, false, 28));
      if (arm > .03) { add(slab(s < 0 ? .130 : .055, .036, .008, .008, m.gloss, .002), X - s * (arm * .75), -.4095 + rise(-.28), -.28, -Math.PI / 2, s * Math.PI / 2); for (let i = 0; i < (s < 0 ? 4 : 1); i++) add(slab(.024, .013, .007, .003, m.satin, .0015), X - s * (arm * .75 + (s < 0 ? (i % 2 ? .009 : -.009) : 0)), -.4045 + rise(-.28), -.28 + (s < 0 ? (i < 2 ? -.030 : .012) : 0), -Math.PI / 2 + .12, s * Math.PI / 2); }
      if (speaker) { add(disc(.046, .012, m.speaker, 36), X - s * .018, -.546, -.70, 0, -s * Math.PI / 2); add(ring(.048, .0026, m.satin), X - s * .0245, -.546, -.70, 0, -s * Math.PI / 2); }
      const topX = X - s * .10, railZ = rearZ - .20;
      st.add(tube([[topX + s * .012, roofY + .004, roofZ], [topX + s * .012, roofY + .020, 0], [topX + s * .012, roofY + .012, railZ]], .030, m.pillar, false, 24));
      st.add(beam([X - s * .02, -.25, rearZ + .02], [topX, roofY + .01, railZ], .07, .11, m.pillar));
      if (m.theme.truck) st.add(beam([X - s * .008, -.25, .36], [topX, roofY + .01, .30], .055, .085, m.pillar));
    }
  };
  const skinStrap = (path, w, mat) => { const q = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p))).getPoints(24), pos = [], idx = []; q.forEach((p, i) => { pos.push(p.x, p.y + w, p.z, p.x, p.y - w, p.z); if (i) { const a = i * 2 - 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2, a, a + 2, a + 1, a + 1, a + 2, a + 3); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.setAttribute('normal', new THREE.Float32BufferAttribute(q.flatMap(() => [-.6, .6, .5, -.6, .6, .5]), 3)); return new THREE.Mesh(g, mat); };
  // One-piece bucket seats: high bolsters, tapered shoulders and a head-rest grown out of the back.
  P.seats = ({ w = .235, bol = .070, shell = m.carbon, slots = true, height = .74, split = .58, head = .46, low = .27 } = {}) => {
    const seatTop = floorY + low;
    const cushion = (z0, z1) => q => { const e = q < .16 ? 1 - q / .16 : 0; return [seatTop + .045 * (1 - q) - .10 * e ** 2.2, z0 + (z1 - z0) * q + .012 * e, 1, -.25 * e]; };
    const back = q => { const y = seatTop + .02 + height * (1 - q), e = q < .06 ? 1 - q / .06 : 0; return [y - .02 * e * e, .10 + .26 * (1 - q) - .040 * Math.sin(Math.PI * q) - .025 * smooth(.30, .10, q) + .012 * e ** 2, .20, -1]; };
    const taper = q => w * (q < .24 ? head + (.10 * smooth(.10, .24, q)) : head + .10 + (1.02 - head - .10) * smooth(.24, .44, q));
    for (const x of [0, cx * 2]) {
      padded(x, w, cushion(-.45, .12), bol, split);
      add(box(w * 1.8, low - .07, .50, shell), x, floorY + (low - .07) / 2 + .01, -.17);
      if (!x) continue;                                     // the driver's own back-rest is behind the camera
      padded(x, taper, back, bol * .9, split, true, q => (.35 + .65 * smooth(.20, .42, q)) * (1 - .55 * smooth(.82, 1, q)));
      skin(lin(-1, 1, 12), u => lin(0, 1, 12).map(q => { const [y, z] = back(Math.max(q, .06)), top = smooth(0, .10, q); return [x + u * taper(q) * (.97 + .07 * top), seatTop + .008 + height * (1 - q), z + .012 + (.010 + .056 * smooth(.05, .45, q)) * (1 - u * u) * top]; }), shell);   // closes on the head-rest at the top
      if (slots) for (const s of [-1, 1]) { const [y, z] = back(.27); add(slab(.050, .020, .004, .008, m.under, .002), x + s * .062, y, z - .010, .2, Math.PI, s * .1); add(slab(.058, .028, .003, .011, m.satin, .001), x + s * .062, y, z - .006, .2, Math.PI, s * .1); }
      st.add(beam([x - .16, seatTop + .02, .10], [x - .235, floorY + .04, .10], .030, .004, m.under));
    }
    skin([L, R], x => [[-.13, rearZ + .10], [-.14, rearZ - .01], [-.20, rearZ - .03], [floorY, rearZ - .03]].map(([y, z]) => [x, y, z]), m.soft, true);
    stitch(lin(L + .05, R - .05, 8).map(x => [x, -.1405, rearZ - .012]), [0, .7, -.7]);
  };
  P.roofLining = () => {
    const rz1 = rearZ - .20;
    skin(lin(L + .07, R - .07, 14), x => { const t = (x - cx) / (half - .07); return curve([[roofZ - .035, -.030], [roofZ + .02, 0], [-.10, .030], [.25, .030], [rz1, .004]], 5).map(([z, y]) => [x, roofY + y - .018 * t * t, z - .03 * t * t]); }, m.headliner, true);
    skin(lin(L + .05, R - .05, 14), x => { const t = (x - cx) / half; return [[roofZ - .06, roofY + .015], [roofZ - .035, roofY - .012], [roofZ - .010, roofY - .006]].map(([z, y]) => [x, y - .018 * t * t, z - .03 * t * t]); }, m.under, true);
    st.add(tube(lin(-1, 1, 10).map(t => [cx + t * (half - .07), roofY + .006 - .018 * t * t, rz1 - .03 * t * t]), .024, m.pillar, false, 24));
    for (const x of [-.03, cx * 2 + .03]) add(slab(.31, .105, .012, .020, m.headliner, .004), x, roofY - .012, roofZ + .078, Math.PI / 2 - .06);
    add(slab(.115, .13, .022, .020, m.headliner, .005), cx + .01, roofY - .010, roofZ + .115, Math.PI / 2 - .08);
    for (const dx of [-.030, .030]) add(slab(.034, .026, .004, .008, m.lens, .001), cx + .01 + dx, roofY - .016, roofZ + .135, Math.PI / 2 - .08);
  };
  P.floor = () => {
    skin([L - .02, R + .02], x => [[-1.10, -.40], [-1.06, -.58], [-.98, floorY + .06], [-.90, floorY], [rearZ + .05, floorY]].map(([z, y]) => [x, y, z]), m.mat);
    for (const x of [0, cx * 2]) { add(slab(.38, .50, .010, .040, m.under, .004), x + (x ? .01 : -.02), floorY + .013, -.68, -Math.PI / 2); stitch([[x - .18, floorY + .018, -.90], [x - .18, floorY + .018, -.45], [x + .16, floorY + .018, -.45], [x + .16, floorY + .018, -.90]], [0, 1, 0]); }
    for (const [x, y, z, w, h, rx] of [[.02, .20, -.86, .070, .052, -.45], [.125, .13, -.86, .046, .150, -.55], [-.24, .13, -.88, .060, .19, -.55]]) { add(slab(w, h, .010, .010, m.alloy, .003), x, floorY + y, z, rx); for (let i = 0; i < 3; i++) add(box(w * .7, .003, .003, m.under), x, floorY + y + (i - 1) * h * .26, z + .006 - (i - 1) * h * .15, rx); }
    st.add(beam([.02, floorY + .20, -.87], [.02, -.52, -.93], .012, .016, m.under)); st.add(beam([.125, floorY + .13, -.87], [.125, -.52, -.93], .010, .014, m.under));
  };
  // Windscreen vents and tweeters on top of the dash.
  P.top = (y = -.177) => { for (let i = 0; i < 8; i++) add(box(.13, .003, .010, m.seam), cx - .53 + i * .152, y - .001, -.985); for (const x of [L + .085, R - .085]) { add(disc(.024, .004, m.speaker), x, y - .001, -.90, -Math.PI / 2); add(ring(.025, .0016, m.satin), x, y + .0005, -.90, -Math.PI / 2); } };
  P.bezel = ([w, h, x, y, z, rx, ry = 0], { r = .010, depth = .020, edge = .009, mat = m.gloss, rim } = {}) => { const g = slab(w + edge * 2, h + edge * 2, depth, r, mat, .003); add(g, x, y, z, rx, ry); if (rim) { const o = slab(w + edge * 2 + .006, h + edge * 2 + .006, depth * .6, r + .002, rim, .002), q = new THREE.Vector3(0, 0, -.006).applyEuler(new THREE.Euler(rx, ry, 0, 'YXZ')); add(o, x + q.x, y + q.y, z + q.z, rx, ry); } };
  return P;
}

// ---------------------------------------------------------------------------------------------------------
// 大牛: straight planes and hexagons; the centre bridge drops from the dash to the tunnel in one slab.
function bigBull(c) {
  const { THREE, st, m, C, cx, L, R, half, slab, box, beam, tube, add, lin, stitch, crease } = c;
  c.bend = (x, z) => [0, (z > -.80 ? .014 : 0) * (1 - Math.abs(x - cx) / half) * c.smooth(-.80, -.62, z)];
  c.layer(crease([[-1.12, -.182], [-.82, -.180], [-.63, -.200], [-.588, -.236]]), m.dash);
  stitch(c.line(-.199, -.628), [0, .8, .5]);
  c.layer(crease([[-.588, -.236], [-.604, -.244], [-.604, -.250]]), m.seam);
  c.layer(crease([[-.604, -.250], [-.570, -.276], [-.582, -.326]]), m.insert);
  c.hair(-.2775, -.5685, .0015, m.satin); c.hair(-.3275, -.5815, .0020, m.ambient);
  c.layer(crease([[-.584, -.330], [-.546, -.362], [-.552, -.430], [-.620, -.530], [-.840, -.650]]), m.soft);
  stitch(c.line(-.3655, -.5452), [0, .3, 1]);
  // hexagonal outlets
  const hex = (x, y, z, r, ry = 0, sx = 1.25) => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.set(-.10, ry, 0, 'YXZ'); st.add(g);
    const pts = q => Array.from({ length: 6 }, (_, i) => [Math.cos(i * Math.PI / 3) * q * sx, Math.sin(i * Math.PI / 3) * q, 0]);
    const s = new THREE.Shape(); pts(r).forEach((p, i) => i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])); const bk = new THREE.Mesh(new THREE.ShapeGeometry(s), m.under); bk.position.z = -.004; g.add(bk);
    const p = pts(r); for (let i = 0; i < 6; i++) { g.add(beam(p[i], p[(i + 1) % 6], .0062, .014, m.gloss)); const a = pts(r * .93); g.add(beam([a[i][0], a[i][1], .0075], [a[(i + 1) % 6][0], a[(i + 1) % 6][1], .0075], .0016, .0016, m.ambient)); }
    for (const dy of [-.40, 0, .40]) { const b = box(r * sx * (dy ? 1.45 : 1.85), .0026, .012, m.alloy); b.position.y = dy * r; g.add(b); } const kb = box(.007, r * 1.0, .012, m.satin); kb.position.z = .002; g.add(kb);
  };
  hex(L + .115, -.282, -.552, .034, .22); hex(R - .115, -.282, -.552, .034, -.22);
  hex(cx - .080, -.254, -.556, .029, .05); hex(cx, -.254, -.556, .029); hex(cx + .080, -.254, -.556, .029, -.05);
  c.hood({ hw: .198, peak: -.066, facet: .66 }); c.bezel(C.face, { r: .004 });
  // bridge and tunnel
  c.tunnel([[-.575, -.286, .128], [-.548, -.292, .120], [-.392, -.475, .098], [-.330, -.500, .132], [-.060, -.512, .138], [.60, -.512, .138]], m.dash, { smoothed: false, rail: m.ambient });
  const s = c.on(slab(.176, .204, .010, .006, m.gloss, .002), 0, -.4745, .004); c.screen = [cx, s.position.y, s.position.z, s.rotation.x, 0];
  c.on(slab(.232, .245, .006, .008, m.insert, .002), 0, -.190, .003);
  for (let i = 0; i < 5; i++) { const x = -.072 + i * .036; c.on(slab(.024, .034, .008, .003, m.alloy, .0015), x, -.345, .010); const t = new THREE.Mesh(new THREE.CylinderGeometry(.0026, .0038, .022, 10), m.chrome); add(t, cx + x, -.474, -.338, .5); }
  c.start(0, -.262, true);
  for (const [x, z] of [[-.078, -.275], [.078, -.275], [-.078, -.240], [.078, -.240]]) c.key(x, z, .036, .024, m.alloy);
  for (let i = 0; i < 3; i++) c.key(-.055 + i * .055, -.196, .042, .024, i ? m.alloy : m.accent, true, .008);
  c.cup(-.045, -.115, .033); c.on(slab(.075, .066, .004, .008, m.under, .002), .058, -.115, .004);
  c.on(slab(.21, .36, .036, .012, m.bolster, .010), 0, .15, .040); for (const s of [-1, 1]) stitch([[cx + s * .082, -.4715 + .010, -.01], [cx + s * .082, -.4715 + .010, .31]], [0, 1, 0]);
  c.top(-.180); c.doors({ facet: true, rise: z => .055 * c.smooth(-.55, .55, z), pull: 'blade', arm: .055 });
  c.seats({ w: .232, bol: .074 });
}

// 賓賓哥跑車: a long wing over four turbine vents, broad tunnel with two rows of round controls.
function benben(c) {
  const { st, m, C, cx, L, R, half, slab, beam, tube, box, add, curve, stitch, smooth, lin, skin } = c;
  c.bend = (x, z) => [.014 * smooth(-.70, -.58, z) * Math.cos((x - cx) / half * Math.PI), -.006 * (x - cx) / half * smooth(-.80, -.60, z)];
  c.layer(curve([[-1.12, -.180], [-.92, -.176], [-.76, -.184], [-.650, -.205], [-.606, -.226], [-.598, -.240], [-.612, -.248]]), m.dash);
  stitch(c.line(-.2215, -.6115), [0, .75, .66]);
  c.layer([[-.612, -.248], [-.618, -.254]], m.seam);
  c.layer(curve([[-.616, -.252], [-.600, -.262], [-.590, -.288], [-.594, -.318]], 3), m.gloss);
  c.hair(-.2530, -.6120, .0019, m.chrome); c.hair(-.3200, -.5920, .0019, m.chrome); c.hair(-.3250, -.5915, .0019, m.ambient);
  c.layer(curve([[-.598, -.330], [-.572, -.336], [-.556, -.356], [-.552, -.400], [-.566, -.460], [-.610, -.530], [-.720, -.605], [-.86, -.66]]), m.soft);
  stitch(c.line(-.3445, -.5640), [0, .6, .8]);
  for (let i = 0; i < 4; i++) { const x = cx - .126 + i * .084, p = c.at(x, -.572, -.287); c.turbine(...p, .0315, { ry: -.05 * (i - 1.5) }); }
  for (const s of [-1, 1]) { const x = s < 0 ? L + .105 : R - .105, p = c.at(x, -.574, -.287); c.turbine(...p, .0315, { ry: -s * .26 }); }
  c.hood({ hw: .208, peak: -.060, e: 4 }); c.bezel(C.face, { r: .020 });
  c.bezel(C.info, { r: .010, depth: .012, rim: m.satin }); add(slab(.10, .05, .03, .010, m.gloss, .004), cx, -.250, -.665, -.10);
  c.tunnel([[-.604, -.330, .172], [-.560, -.336, .170], [-.500, -.372, .164], [-.400, -.436, .156], [-.270, -.470, .150], [-.060, -.486, .146], [.60, -.488, .146]], m.gloss, { rail: m.chrome });
  // two fanned rows of ringed controls, start button at the head of the left one
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const x = s * (.118 - i * .009), z = -.470 + i * .056; if (s < 0 && !i) c.start(x, z); else { c.on(c.disc(.0165, .008, m.alloy, 28), x, z, .004); c.on(c.ring(.0180, .0018, m.chrome), x, z, .006); c.on(box(.010, .0012, .001, m.lens), x, z + .001, .0085); } }
  c.on(slab(.092, .076, .006, .010, m.satin, .002), 0, -.378, .006); c.on(slab(.084, .068, .004, .008, m.under, .001), 0, -.378, .008);
  const g = [cx, -.448, -.268]; add(slab(.046, .064, .012, .014, m.satin, .003), g[0], g[1] - .010, g[2], -Math.PI / 2 + .15); add(slab(.034, .050, .030, .012, m.leather, .006), g[0], g[1] + .026, g[2] - .004, -Math.PI / 2 + .30); add(slab(.022, .006, .004, .002, m.chrome, .001), g[0], g[1] + .032, g[2] + .014, -Math.PI / 2 + .30);
  c.cup(-.046, -.150); c.cup(.046, -.150);
  c.on(slab(.236, .40, .046, .030, m.bolster, .014), 0, .16, .052); for (const s of [-1, 1]) stitch([[cx + s * .092, -.4215, -.01], [cx + s * .092, -.4215, .33]], [0, 1, 0]);
  c.top(); c.doors({ insert: m.gloss, rise: z => .030 * Math.sin((z + 1) * 1.6), arm: .058 }); c.seats({ w: .245, bol: .058, slots: false, shell: m.under, head: .50 });
}

// 寶寶馬: one curved glass over a slim dash, red and blue thread, bucket seats with open sides.
function baobao(c) {
  const { st, m, C, cx, L, R, half, slab, beam, tube, box, add, curve, stitch, lin, skin, crease } = c;
  c.bend = (x, z) => [x < .15 ? 0 : -.018 * c.smooth(.15, .60, x) * c.smooth(-.75, -.60, z), 0];
  c.layer(curve([[-1.12, -.182], [-.90, -.182], [-.74, -.194], [-.650, -.212], [-.612, -.232], [-.606, -.246], [-.618, -.252]]), m.dash);
  stitch(c.line(-.2300, -.6140), [0, .75, .66]);
  c.layer([[-.618, -.252], [-.622, -.256]], m.seam);
  c.layer(crease([[-.616, -.256], [-.592, -.268], [-.586, -.294]]), m.dash);
  for (const [a, b] of [[L + .03, L + .185], [cx - .150, cx - .008], [cx + .008, cx + .150], [R - .20, R - .05]]) c.slot(a, b, -.262, -.286, -.583, { slats: 2 });
  c.layer(curve([[-.586, -.294], [-.574, -.306], [-.570, -.326], [-.576, -.346]], 3), m.insert);
  c.hair(-.2945, -.5845, .0016, m.satin); c.hair(-.3485, -.5745, .0017, m.ambient);
  c.layer(curve([[-.584, -.352], [-.560, -.358], [-.546, -.378], [-.544, -.420], [-.560, -.480], [-.620, -.555], [-.86, -.66]]), m.soft);
  stitch(c.line(-.3625, -.5550), [0, .5, .85]); stitch(c.line(-.3680, -.5510), [0, .4, .9], m.accent);
  // the glass: a single curved band carrying both screens
  const zAt = x => { const d = Math.max(0, x - .115); return -.6955 + .16 * d * d / (d + .012); }; for (const [d, mat, e] of [[-.004, m.gloss, .010], [-.012, m.satin, .013]]) { const f = x => [[-.146 + .056 + e, zAt(x) + d - .0066], [-.146 - .056 - e, zAt(x) + d + .0066]]; skin(lin(-.150 - e, .444 + e, 40), x => f(x).map(([y, z]) => [x, y, z]), mat); }
  st.add(tube(lin(-.150, .444, 20).map(x => [x, -.2145, zAt(x) + .008]), .0014, m.ambient, false, 40)); add(slab(.20, .030, .05, .008, m.under, .004), .12, -.216, -.715);
  c.screen = [.286, -.146, zAt(.286), -.10, -.156];
  c.tunnel([[-.600, -.330, .146], [-.560, -.338, .146], [-.510, -.385, .146], [-.420, -.452, .146], [-.300, -.476, .146], [-.060, -.488, .142], [.60, -.490, .142]], m.insert, {});
  for (let i = 0; i < 6; i++) c.key(-.090 + i * .036, -.528, .031, .015, i === 2 ? m.accent : m.gloss);
  c.on(slab(.200, .092, .006, .012, m.under, .002), 0, -.440, .003); c.on(slab(.076, .140, .004, .010, m.gloss, .001), .050, -.440, .006, Math.PI / 2 * 0);
  c.on(slab(.250, .150, .006, .012, m.gloss, .002), 0, -.262, .004);
  c.start(-.088, -.300); c.knob(.074, -.262, .026, m.alloy, m.ambient, .022);
  const p = [cx - .022, -.474, -.262]; add(slab(.040, .058, .008, .010, m.satin, .002), p[0], p[1] + .008, p[2], -Math.PI / 2 + .1); add(slab(.026, .040, .034, .010, m.leather, .005), p[0], p[1] + .044, p[2] - .006, -Math.PI / 2 + .42); add(box(.016, .001, .004, m.accent), p[0], p[1] + .050, p[2] + .010, .42);
  for (let i = 0; i < 3; i++) c.key(-.088, -.262 + i * .026, .034, .017, i === 0 ? m.accent : m.alloy, true, .008);
  for (let i = 0; i < 2; i++) c.key(.074, -.215 + i * .022, .040, .014, m.alloy, true, .008);
  c.cup(-.044, -.130); c.cup(.044, -.130);
  c.on(slab(.226, .38, .044, .024, m.bolster, .012), 0, .165, .050); for (const [s, t] of [[-1, m.stitch], [1, m.accent]]) stitch([[cx + s * .086, -.4265, 0], [cx + s * .086, -.4265, .33]], [0, 1, 0], t);
  c.top(-.181); c.doors({ rise: z => .020 * c.smooth(-.2, .5, z), arm: .056 }); c.seats({ w: .240, bol: .072 });
}

// 威孟龍: a lit metal arc runs from the roof behind the seats down to the dash; needle-thin centre spine.
function weimeng(c) {
  const { THREE, st, m, C, cx, L, R, half, floorY, roofY, roofZ, rearZ, slab, beam, tube, box, add, curve, stitch, lin, skin, disc, ring } = c;
  c.bend = (x, z) => [-.030 * Math.cos((x - cx) / half * Math.PI / 2) ** 6 * c.smooth(-.75, -.60, z) * 0, .010 * Math.cos((x - cx) / half * Math.PI) * c.smooth(-.85, -.62, z)];
  c.layer(curve([[-1.12, -.182], [-.90, -.180], [-.74, -.192], [-.640, -.212], [-.596, -.240], [-.582, -.272], [-.588, -.304]]), m.dash);
  stitch(c.line(-.2225, -.6190), [0, .8, .6]);
  c.layer(curve([[-.588, -.304], [-.576, -.310], [-.572, -.318], [-.578, -.326]], 3), m.insert);
  c.hair(-.3300, -.5790, .0017, m.ambient);
  c.layer(curve([[-.582, -.332], [-.558, -.340], [-.546, -.366], [-.548, -.420], [-.570, -.485], [-.640, -.565], [-.86, -.66]]), m.soft);
  stitch(c.line(-.3485, -.5535), [0, .5, .85]);
  for (const [a, b] of [[L + .03, L + .15], [R - .17, R - .05]]) c.slot(a, b, -.258, -.290, -.576, { slats: 2, trim: m.chrome });
  // round binnacle with a machined ring
  c.hood({ hw: .204, peak: -.056, e: 2.6 }); c.bezel(C.face, { r: .040 });
  c.bezel(C.info, { r: .014, depth: .018, edge: .006, rim: m.chrome });
  // spine: four stacked machined dials
  c.tunnel([[-.590, -.284, .040], [-.556, -.300, .042], [-.512, -.372, .044], [-.440, -.452, .050], [-.330, -.486, .070], [-.180, -.496, .098], [.60, -.498, .128]], m.insert, { rail: m.chrome, side: m.dash });
  for (let i = 0; i < 4; i++) c.knob(0, [-.538, -.510, -.474, -.426][i], .0205 + i * .0008, i === 3 ? m.satin : m.alloy, m.ambient, .020);
  const sel = new THREE.SphereGeometry(.020, 28, 18); sel.scale(.9, 1.3, 1.05); add(disc(.026, .006, m.chrome, 32), cx, -.483, -.318, -Math.PI / 2); add(new THREE.Mesh(new THREE.CylinderGeometry(.007, .009, .036, 18), m.chrome), cx, -.464, -.318); add(new THREE.Mesh(sel, m.leather), cx, -.432, -.320); add(ring(.0165, .0016, m.chrome), cx, -.418, -.320, Math.PI / 2);
  c.start(0, -.240); for (const s of [-1, 1]) c.key(s * .050, -.232, .028, .040, m.satin);
  c.on(slab(.190, .40, .040, .030, m.bolster, .014), 0, .13, .046);
  // the arc between the two seats
  const arc = (dx, r, mat) => { const p = [[.400, -.500], [.404, -.360], [.412, -.200], [.420, -.040], [.395, .110], [.290, roofY - .012], [.080, roofY + .012], [-.160, roofY + .008], [roofZ + .16, roofY - .008]]; st.add(tube(p.map(([z, y]) => [cx + dx, y, z]), r, mat, false, 60)); };
  arc(0, .014, m.chrome); arc(-.013, .0042, m.ambient); arc(.013, .0042, m.ambient);
  add(disc(.034, .012, m.chrome, 36), cx, -.494, .400, -Math.PI / 2); add(disc(.024, .010, m.satin, 36), cx, -.485, .400, -Math.PI / 2);
  skin([-.10, .10], x => [[.36, -.45], [.42, -.22], [.46, -.05]].map(([z, y]) => [cx + x, y, z]), m.soft, true);
  c.top(-.179); c.doors({ rise: z => .045 * Math.sin(Math.min(1, Math.max(0, (z + .9) / 1.4)) * Math.PI) - .010, arm: .055 }); c.seats({ w: .238, bol: .064, slots: false, shell: m.insert, head: .52 });
}

// 老麥: as little as possible. A folding strip display, an upright tablet and a bridge you can see under.
function oldMac(c) {
  const { THREE, st, m, C, cx, L, R, half, floorY, slab, beam, tube, box, add, curve, stitch, lin, skin, smooth } = c;
  c.bend = (x, z) => [0, -.018 * smooth(.10, .55, x) * (1 - smooth(.75, 1.05, x)) * smooth(-.90, -.65, z)];
  c.layer(curve([[-1.12, -.192], [-.90, -.194], [-.74, -.206], [-.640, -.226], [-.604, -.250], [-.608, -.268], [-.628, -.274]]), m.dash);
  stitch(c.line(-.2395, -.6150), [0, .75, .66]);
  c.layer([[-.628, -.274], [-.634, -.294]], m.seam);
  for (const [a, b] of [[L + .03, L + .21], [cx + .10, R - .06]]) c.slot(a, b, -.273, -.291, -.607, { slats: 1, keys: b - a > .3 ? 2 : 1 });
  c.layer(curve([[-.628, -.294], [-.606, -.300], [-.590, -.318], [-.588, -.350]], 4), m.soft);
  c.layer(curve([[-.588, -.350], [-.594, -.356], [-.606, -.420], [-.650, -.500], [-.86, -.62]]), m.dash);
  stitch(c.line(-.3115, -.5945), [0, .5, .85]); c.hair(-.3530, -.5895, .0016, m.ambient);
  // folding display on its hinge
  c.bezel(C.face, { r: .006, depth: .010, edge: .005, rim: m.carbon }); st.add(tube([[-.150, -.198, -.704], [.150, -.198, -.704]], .0065, m.satin, false, 8)); for (const x of [-.09, .09]) add(slab(.040, .024, .030, .004, m.gloss, .002), x, -.210, -.700);
  c.hood({ hw: .185, peak: -.112, e: 5, base: -.206 });
  // tablet
  c.bezel(C.info, { r: .012, depth: .012, edge: .007, rim: m.satin });
  // floating console with the space open beneath it
  c.tunnel([[-.600, -.330, .070], [-.550, -.352, .072], [-.500, -.392, .074], [-.420, -.436, .076], [-.280, -.462, .080], [-.060, -.476, .086], [.12, -.482, .120], [.60, -.486, .120]], m.carbon, { lift: .040, side: m.gloss });
  c.st.add(beam([cx, -.485, .10], [cx, floorY, .10], .20, .44, m.dash)); add(slab(.20, .50, .02, .03, m.under, .006), cx, floorY + .06, -.42, -Math.PI / 2);
  for (let i = 0; i < 3; i++) { c.on(slab(.046, .030, .010, .008, i === 1 ? m.satin : m.alloy, .002), 0, -.402 + i * .040, .009); c.on(box(.012, .0012, .001, m.lens), 0, -.402 + i * .040, .0125); }
  c.start(0, -.268); for (const s of [-1, 1]) c.key(s * .038, -.268, .018, .030, m.satin);
  c.on(slab(.060, .112, .004, .010, m.under, .002), 0, -.150, .004);
  c.on(slab(.200, .30, .036, .026, m.bolster, .012), 0, .200, .040); stitch([[cx, -.4355, .07], [cx, -.4355, .33]], [0, 1, 0]);
  c.top(-.193); c.doors({ insert: m.carbon, rise: z => -.050 * smooth(-.8, .3, z) + .012, arm: .038, bulge: .5 }); c.seats({ w: .226, bol: .070, height: .76 });
}

// 寶傑: upright and level. Five round dials, cloth-check seats, a lever you can hold and loops for door pulls.
function baoJie(c) {
  const { THREE, st, m, C, cx, L, R, half, floorY, roofY, rearZ, slab, beam, tube, box, add, curve, stitch, lin, skin, ring, disc, crease } = c;
  c.layer(curve([[-1.12, -.186], [-.90, -.184], [-.72, -.190], [-.640, -.200], [-.610, -.214], [-.602, -.228], [-.612, -.234]]), m.dash);
  stitch(c.line(-.2120, -.6130), [0, .75, .66]);
  c.layer([[-.612, -.234], [-.612, -.240]], m.seam);
  c.layer(crease([[-.612, -.240], [-.594, -.242], [-.592, -.300], [-.592, -.318]]), m.dash);
  // one level metal blade right across, the outlets under it
  c.layer(crease([[-.594, -.298], [-.584, -.300], [-.584, -.314], [-.594, -.316]]), m.insert); c.hair(-.2985, -.5845, .0010, m.ambient);
  for (const [a, b] of [[L + .03, L + .19], [cx - .180, cx - .108], [cx + .108, cx + .180], [R - .21, R - .05]]) c.slot(a, b, -.248, -.288, -.588, { slats: 3, trim: m.gloss });
  c.layer(curve([[-.594, -.318], [-.568, -.324], [-.554, -.344], [-.552, -.400], [-.562, -.460], [-.620, -.540], [-.86, -.66]]), m.soft);
  stitch(c.line(-.3330, -.5605), [0, .6, .8]);
  // binnacle: a low arch over five instruments, each with a turned ring
  c.hood({ hw: .238, peak: -.066, e: 3 }); c.bezel(C.face, { r: .050, edge: .004 });
  const [w, h, , fy, fz, rx] = C.face, f = new THREE.Group(); f.position.set(0, fy, fz); f.rotation.x = rx; st.add(f);
  for (const [u, r] of [[0, .0510], [-.0880, .0400], [.0880, .0400], [-.1600, .0315], [.1600, .0315]]) { const o = ring(r, .0020, m.satin); o.position.set(u, 0, .007); f.add(o); }
  // clock on the dash (its face is drawn live)
  const g = new THREE.Group(); c.clock = [.033, cx, -.158, -.700, -.25, -.30]; g.position.set(cx, -.158, -.700); g.rotation.set(-.25, -.30, 0, 'YXZ'); st.add(g); const can = new THREE.CylinderGeometry(.036, .040, .05, 36); can.rotateX(Math.PI / 2); const cm = new THREE.Mesh(can, m.dash); cm.position.z = -.026; g.add(cm); g.add(ring(.0345, .0022, m.satin));
  c.bezel(C.info, { r: .008, edge: .006 });
  c.tunnel([[-.596, -.330, .104], [-.550, -.338, .108], [-.516, -.386, .114], [-.440, -.462, .122], [-.320, -.496, .126], [-.060, -.506, .126], [.60, -.508, .126]], m.dash, { rail: m.insert });
  c.on(slab(.190, .052, .006, .008, m.gloss, .002), 0, -.530, .004); for (let i = 0; i < 5; i++) { c.on(slab(.026, .032, .008, .004, m.alloy, .0015), -.070 + i * .035, -.530, .010); c.on(box(.011, .0012, .001, m.lens), -.070 + i * .035, -.533, .0125); }
  c.on(slab(.200, .170, .006, .010, m.insert, .002), 0, -.330, .003);
  // short-throw lever with a yellow-marked ball
  const gx = cx - .022, gz = -.330, gy = -.489;
  skin(lin(0, 1, 28), u => { const a = -u * 2 * Math.PI; return lin(0, 1, 7).map(q => { const r = .034 * (1 - q) ** .8 + .0080 + .0022 * Math.sin(q * 17) * (1 - q); return [gx + Math.cos(a) * r, gy + q * .075, gz + Math.sin(a) * r * 1.12]; }); }, m.leather, true);
  add(new THREE.Mesh(new THREE.CylinderGeometry(.0062, .0070, .075, 18), m.chrome), gx, gy + .100, gz); add(new THREE.Mesh(new THREE.SphereGeometry(.0235, 28, 20), m.leather), gx, gy + .150, gz); add(disc(.0125, .003, m.accent, 24), gx, gy + .1722, gz, -Math.PI / 2); add(ring(.0200, .0014, m.satin), gx, gy + .139, gz, Math.PI / 2);
  c.start(.066, -.372); c.knob(.066, -.312, .019, m.alloy); c.key(.066, -.268, .036, .018);
  c.cup(-.040, -.170, .034); c.cup(.044, -.170, .034);
  c.on(slab(.200, .30, .034, .022, m.bolster, .012), 0, .150, .038); for (const s of [-1, 1]) stitch([[cx + s * .078, -.4585, .03], [cx + s * .078, -.4585, .28]], [0, 1, 0]);
  // half cage behind the seats
  const yb = roofY - .030, zb = rearZ - .10, X = q => cx + q * (half - .10), pipe = (pts, r = .017) => st.add(tube(pts, r, m.alloy, false, 40));
  pipe([[X(-1), floorY + .02, zb], [X(-1), -.10, zb], [X(-.98), yb - .07, zb], [X(-.86), yb, zb], [cx, yb + .004, zb], [X(.86), yb, zb], [X(.98), yb - .07, zb], [X(1), -.10, zb], [X(1), floorY + .02, zb]], .019);
  pipe([[X(-1), -.150, zb], [cx, -.150, zb], [X(1), -.150, zb]]); pipe([[X(-.95), yb - .05, zb + .004], [cx, -.06, zb + .004], [X(1), -.145, zb + .004]].map(p => p), .014);
  c.top(-.185); c.doors({ insert: m.dash, lower: m.soft, arm: .020, pull: 'strap', bulge: .4 }); c.seats({ w: .230, bol: .078 });
}

// 馬金: everything turns to the driver; a slotted metal gate on a bridge, round outlets standing proud.
function maJin(c) {
  const { THREE, st, m, C, cx, L, R, half, slab, beam, tube, box, add, curve, stitch, lin, skin, smooth, crease } = c;
  c.bend = (x, z) => [.030 * smooth(-.75, -.58, z) * Math.exp(-(((x - .42) / .16) ** 2)) - .020 * smooth(-.75, -.58, z) * smooth(.55, .85, x), 0];
  c.layer(curve([[-1.12, -.182], [-.90, -.180], [-.74, -.190], [-.650, -.206], [-.606, -.232], [-.602, -.252], [-.618, -.262]]), m.dash);
  stitch(c.line(-.2190, -.6225), [0, .8, .6]);
  c.layer([[-.618, -.262], [-.622, -.268]], m.seam);
  c.layer(curve([[-.620, -.266], [-.596, -.274], [-.584, -.296], [-.590, -.326]], 4), m.insert);
  c.hair(-.2665, -.6120, .0017, m.satin); c.hair(-.3290, -.5885, .0018, m.ambient);
  c.layer(curve([[-.594, -.332], [-.566, -.338], [-.548, -.360], [-.546, -.410], [-.562, -.470], [-.625, -.550], [-.86, -.66]]), m.soft);
  stitch(c.line(-.3465, -.5585), [0, .5, .85]);
  // outlets
  c.turbine(...c.at(L + .105, -.575, -.292), .034, { ry: .30, n: 7, trim: m.gloss, hub: m.accent }); c.turbine(...c.at(cx + .165, -.580, -.288), .034, { ry: -.22, n: 7, trim: m.gloss, hub: m.accent }); c.turbine(...c.at(R - .105, -.575, -.292), .034, { ry: -.28, n: 7, trim: m.gloss, hub: m.accent });
  c.hood({ hw: .212, peak: -.058, e: 3.4, mat: m.dash }); c.bezel(C.face, { r: .030 }); 
  c.bezel(C.info, { r: .012, edge: .007, rim: m.carbon });
  c.tunnel([[-.596, -.340, .120], [-.556, -.348, .114], [-.510, -.398, .104], [-.420, -.456, .100], [-.300, -.476, .108], [-.060, -.490, .124], [.60, -.492, .128]], m.insert, { rail: m.satin });
  // gate: a bright plate with three slots and pull tabs
  c.on(slab(.094, .150, .010, .012, m.satin, .003), 0, -.360, .010);
  for (let i = 0; i < 3; i++) { c.on(slab(.012, .034, .002, .0055, m.under, .0008), -.026 + i * .026, -.360, .0122); c.on(slab(.017, .012, .016, .004, i === 1 ? m.accent : m.chrome, .002), -.026 + i * .026, -.372 + i * .010, .026); }
  for (const [x, z] of [[-.040, -.420], [.040, -.420], [-.040, -.300], [.040, -.300]]) c.on(c.disc(.0036, .003, m.gloss, 12), x, z, .0125);
  c.start(0, -.246); for (const s of [-1, 1]) { c.key(s * .062, -.256, .034, .017); c.key(s * .062, -.232, .034, .017, m.gloss); }
  c.cup(0, -.150, .036); for (const s of [-1, 1]) c.key(s * .072, -.150, .022, .060, m.gloss, false);
  c.on(slab(.200, .34, .040, .026, m.bolster, .012), 0, .150, .044); for (const s of [-1, 1]) stitch([[cx + s * .076, -.4360, 0], [cx + s * .076, -.4360, .30]], [0, 1, 0]);
  c.top(-.180); c.doors({ rise: z => .060 * smooth(-.75, .10, z) - .015, arm: .052, pull: 'blade' }); c.seats({ w: .234, bol: .072 });
}

// 超級卡車: one flat shelf, one light line, one screen. No dials behind the wheel.
function superTruck(c) {
  const { THREE, st, m, C, cx, L, R, half, floorY, roofY, roofZ, rearZ, slab, beam, tube, box, add, stitch, lin, skin, crease, curve, padded } = c;
  c.layer(crease([[-1.26, -.196], [-.640, -.206], [-.590, -.222], [-.592, -.246]]), m.dash);
  c.layer(crease([[-.592, -.246], [-.612, -.250], [-.612, -.268], [-.588, -.272]]), m.seam); c.hair(-.2510, -.6005, .0030, m.ambient, L + .06, R - .06);
  c.layer(crease([[-.588, -.272], [-.560, -.284], [-.556, -.352], [-.585, -.372]]), m.dash);
  c.layer(crease([[-.585, -.372], [-.590, -.440], [-.660, -.540], [-.90, -.64]]), m.soft); stitch(c.line(-.2775, -.5745), [0, .8, .6]);
  c.layer(crease([[-1.05, -.1985], [-.98, -.1995]]), m.seam, L + .10, R - .10, 20);
  c.bezel(C.info, { r: .010, depth: .014, edge: .008, rim: m.satin }); add(slab(.16, .060, .10, .010, m.under, .004), cx + .01, -.262, -.660, -.35);
  // wide flat console: phone shelf, two cups, sliding lid
  c.tunnel([[-.600, -.392, .150], [-.540, -.410, .150], [-.470, -.470, .150], [-.430, -.490, .150], [.62, -.500, .150]], m.dash, { smoothed: false, rail: null });
  c.on(slab(.268, .150, .008, .010, m.under, .002), 0, -.350, .003); for (const s of [-1, 1]) { c.on(slab(.112, .132, .004, .008, m.gloss, .001), s * .063, -.350, .006, 0); }
  c.cup(-.060, -.205, .039); c.cup(.060, -.205, .039);
  c.on(slab(.268, .150, .010, .010, m.soft, .003), 0, -.075, .010); for (let i = 0; i < 6; i++) c.on(box(.250, .0022, .002, m.seam), 0, -.135 + i * .024, .0125);
  c.on(slab(.280, .46, .050, .016, m.bolster, .012), 0, .26, .056); stitch([[cx - .11, -.4305, .05], [cx - .11, -.4305, .47]], [0, 1, 0]); stitch([[cx + .11, -.4305, .05], [cx + .11, -.4305, .47]], [0, 1, 0]);
  c.doors({ facet: true, insert: m.dash, lower: m.soft, arm: .060 });
  for (const s of [-1, 1]) { const X = s < 0 ? L : R; st.add(beam([X - s * .02, -.25, -.62], [X - s * .10, roofY, roofZ], .026, .034, m.pillar)); }   // quarter-window post
  c.roofLining = () => {                                    // glass roof with a cross bar and slim visors
    st.add(beam([L + .06, roofY + .012, -.02], [R - .06, roofY + .012, -.02], .060, .024, m.headliner)); st.add(beam([L + .06, roofY + .008, rearZ - .22], [R - .06, roofY + .008, rearZ - .22], .10, .05, m.headliner));
    skin([L + .05, R - .05], x => [[roofZ - .06, roofY + .012], [roofZ - .035, roofY - .010], [roofZ + .10, roofY + .002]].map(([z, y]) => [x, y, z]), m.headliner, true); for (const x of [-.03, cx * 2 + .03]) add(slab(.33, .10, .012, .010, m.headliner, .003), x, roofY - .012, roofZ + .085, Math.PI / 2 - .06);
    add(slab(.115, .10, .020, .010, m.headliner, .004), cx + .01, roofY - .010, roofZ + .085, Math.PI / 2 - .08); for (const dx of [-.028, .028]) add(slab(.030, .022, .004, .004, m.lens, .001), cx + .01 + dx, roofY - .016, roofZ + .100, Math.PI / 2 - .08);
  };
  // broad flat seats and the rear bench
  const seatTop = floorY + .350, cu = (z0, z1) => q => { const e = q < .16 ? 1 - q / .16 : 0; return [seatTop + .035 * (1 - q) - .10 * e ** 2.2, z0 + (z1 - z0) * q + .012 * e, 1, -.25 * e]; }, bk = (z0, h) => q => { const y = seatTop + .02 + h * (1 - q), e = q < .12 ? 1 - q / .12 : 0; return [y - .02 * e * e, z0 + .18 * (1 - q) - .03 * Math.sin(Math.PI * q) + .06 * e ** 2, .20, -1]; };
  for (const x of [0, cx * 2]) { padded(x, .262, cu(-.47, .14), .036, .70); add(box(.46, .27, .52, m.under), x, floorY + .15, -.16); if (x) { padded(x, .255, bk(.10, .58), .038, .70, true); add(beam([x, seatTop - .02, .25], [x, seatTop + .56, .38], .44, .10, m.under)); add(slab(.27, .17, .070, .024, m.bolster, .012), x, seatTop + .71, .31, -.16); add(slab(.20, .110, .006, .014, m.seat, .003), x, seatTop + .71, .240, .16, Math.PI); } }
  padded(cx, .60, cu(.60, 1.04), .016, .84); padded(cx, .59, bk(1.0, .58), .018, .84, true); add(box(1.16, .27, .46, m.under), cx, floorY + .15, .84);
}

// ---------------------------------------------------------------------------------------------------------
// Steering wheels. `wheel` turns; the rim tube has been drawn already.
export function dressLimitedWheel({ THREE, wheel, m, id, rimR: r, rimT: t, slab, beam, tube, box, rimPts }) {
  const g = new THREE.Group(); wheel.add(g);
  const add = (mesh, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); g.add(mesh); return mesh; };
  const plate = (pts, depth, mat, bevel = .003, sharp = false) => { const s = new THREE.Shape(), q = pts.map(p => new THREE.Vector2(...p)); (sharp ? q : new THREE.SplineCurve([...q, q[0]]).getPoints(q.length * 5)).forEach((p, i) => i ? s.lineTo(p.x, p.y) : s.moveTo(p.x, p.y)); const e = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3 }); e.translate(0, 0, -depth); return new THREE.Mesh(e, mat); };
  const mir = (pts, s) => s > 0 ? pts : pts.map(([x, y]) => [-x, y]).reverse(), both = f => { f(-1); f(1); };
  const turned = (rad, h, mat, seg = 28) => { const e = new THREE.CylinderGeometry(rad, rad * 1.06, h, seg); e.rotateX(Math.PI / 2); return new THREE.Mesh(e, mat); }, hoop = (rad, w, mat) => new THREE.Mesh(new THREE.TorusGeometry(rad, w, 8, 32), mat);
  const seg = (a, b) => { const o = []; for (let d = a; d <= b; d += 7.5) o.push(rimPts[((Math.round(d / 7.5) % 48) + 48) % 48]); return o; };
  const wrapRim = (a, b, mat, k = 1.07) => g.add(tube(seg(a, b), t * k, mat, false, 26));
  const sewn = () => { const n = 150, cv = new THREE.CatmullRomCurve3(rimPts.map(p => new THREE.Vector3(...p)), true), a = new THREE.Vector3(), u = new THREE.Vector3(), pos = [], nor = []; for (let i = 0; i < n; i++) { cv.getPointAt(i / n, a); cv.getTangentAt(i / n, u); const l = Math.hypot(a.x, a.y), N = [-a.x / l * .77, -a.y / l * .77, .64], o = t * 1.09, p = [a.x + N[0] * o, a.y + N[1] * o, N[2] * o], S = [a.x / l * .0007, a.y / l * .0007, .00085], q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([v, w]) => [p[0] + u.x * .0026 * v + S[0] * w, p[1] + u.y * .0026 * v + S[1] * w, p[2] + S[2] * w]); for (const j of [0, 1, 2, 0, 2, 3]) { pos.push(...q[j]); nor.push(...N); } } const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); e.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.add(new THREE.Mesh(e, m.stitch)); };
  const mark = mat => { const y = Math.max(...rimPts.map(p => p[1])); g.add(tube([[-.010, y, 0], [0, y + .0003, 0], [.010, y, 0]], t * 1.08, mat, false, 6)); };
  const paddles = (mat, w = .034, h = .090, x = .118, y = .032, tip = 0) => both(s => { add(slab(w, h, .004, w * .34, mat, .002), s * x, y, -.032, 0, 0, s * -.22); if (tip) add(slab(w * .6, h * .22, .004, w * .2, m.alloy, .001), s * (x + h * .09), y + h * .40, -.030, 0, 0, s * -.22); });
  const pod = (list, w = .0130, h = .0090) => both(s => { for (const [x, y, mat = m.alloy] of list) { add(slab(w, h, .003, .0025, mat, .0008), s * x, y, .0128); add(box(w * .4, .0009, .0006, m.lens), s * x, y, .0140); } });
  const roller = (x, y) => both(s => { const e = new THREE.CylinderGeometry(.0062, .0062, .0105, 18); add(new THREE.Mesh(e, m.satin), s * x, y, .0118, 0, 0, Math.PI / 2); });
  const dial = (x, y, mat, ringMat = m.chrome, rad = .0140) => { add(turned(rad, .014, mat), x, y, .012); add(hoop(rad * 1.02, .0016, ringMat), x, y, .0190); add(box(.0016, rad * .62, .001, m.lens), x, y + rad * .3, .0195); };
  const W = r * .965;
  sewn();
  if (id === 'big-bull') {          // straight-edged spokes, six-sided boss, everything on the wheel
    wrapRim(-22.5, 30, m.grip); wrapRim(150, 202.5, m.grip); mark(m.accent);
    both(s => { g.add(plate(mir([[.030, .030], [.085, .024], [W, .032], [W, -.012], [.110, -.040], [.040, -.046]], s), .014, m.carbon, .003, true)); const b = plate(mir([[.062, .017], [.090, .0145], [r * .83, .020], [r * .83, -.006], [.106, -.028], [.066, -.030]], s), .004, m.gloss, .0015, true); b.position.z = .0085; g.add(b); g.add(plate(mir([[.012, -.050], [.040, -.046], [.062, -r * .70], [.040, -r * .715], [.020, -.085]], s), .012, m.carbon, .0025, true)); });
    pod([[.080, .006], [.080, -.014], [.104, -.004, m.accent], [.128, .008], [.128, -.008]]); dial(0, -.076, m.accent); paddles(m.carbon, .038, .150, .128, .026, 1);
    const hx = q => Array.from({ length: 6 }, (_, i) => [Math.cos(i * Math.PI / 3) * q * 1.05, Math.sin(i * Math.PI / 3) * q * .92 - .004]); const hub = plate(hx(.050), .020, m.leather, .008, true); hub.position.z = .026; g.add(hub); const a = hx(.038); for (let i = 0; i < 6; i++) g.add(beam([...a[i], .0350], [...a[(i + 1) % 6], .0350], .0018, .0012, m.satin));
  } else if (id === 'benben-gt') {  // twin bright spokes each side, two round selector keys below
    wrapRim(-22.5, 30, m.grip); wrapRim(150, 202.5, m.grip); wrapRim(247.5, 292.5, m.satin, 1.03);
    both(s => { for (const [y0, y1] of [[.024, .020], [-.012, -.012]]) g.add(plate(mir([[.036, y0], [W, y1], [W, y1 - .015], [.036, y0 - .020]], s), .012, m.satin, .003)); const b = plate(mir([[.070, .0195], [r * .84, .0165], [r * .80, -.022], [.070, -.0285]], s), .004, m.gloss, .0015); b.position.z = .0075; g.add(b); g.add(plate(mir([[.012, -.050], [.028, -.048], [.040, -r * .74], [.022, -r * .75]], s), .010, m.satin, .0025)); dial(s * r * .40, -.066, m.gloss, m.chrome, .0165); g.add(beam([s * .046, -.040, 0], [s * r * .34, -.060, .004], .010, .008, m.satin)); });
    pod([[.084, .010], [.084, -.014], [.128, .010], [.128, -.012]]); roller(.106, -.002); paddles(m.satin, .034, .080);
    add(turned(.052, .024, m.leather, 40), 0, -.004, .020); add(hoop(.043, .0018, m.chrome), 0, -.004, .0325); add(hoop(.0525, .0024, m.satin), 0, -.004, .030);
  } else if (id === 'baobao-ma') {  // thick round rim, two red keys on the upper spokes, blue and red thread
    wrapRim(-22.5, 37.5, m.grip, 1.10); wrapRim(142.5, 202.5, m.grip, 1.10); mark(m.accent);
    both(s => { g.add(plate(mir([[.030, .022], [.075, .020], [W, .030], [W, -.022], [.082, -.036], [.030, -.042]], s), .014, m.dash)); const b = plate(mir([[.066, .012], [.105, .013], [r * .84, .0175], [r * .82, -.014], [.100, -.024], [.066, -.026]], s), .004, m.gloss, .0015); b.position.z = .0085; g.add(b); add(slab(.030, .016, .008, .005, m.accent, .002), s * .070, .034, .012, 0, 0, s * .20); g.add(beam([s * .040, .018, .002], [s * .066, .030, .004], .014, .010, m.dash)); g.add(plate(mir([[.010, -.050], [.026, -.050], [.040, -.110], [.050, -r * .94], [.030, -r * .96], [.020, -.100]], s), .012, m.satin, .0025)); });
    pod([[.082, .002], [.082, -.014], [.130, .006], [.130, -.010]]); roller(.106, -.004); paddles(m.carbon, .036, .096, .120, .036, 1);
    const hub = plate([[-.056, .026], [-.030, .038], [0, .040], [.030, .038], [.056, .026], [.052, -.022], [.030, -.050], [0, -.056], [-.030, -.050], [-.052, -.022]], .020, m.leather, .009); hub.position.set(0, -.004, .026); g.add(hub); add(hoop(.017, .0014, m.satin), 0, -.004, .0350);
  } else if (id === 'weimeng-long') { // polished metal, few parts
    wrapRim(45, 135, m.carbon, 1.02); wrapRim(-22.5, 30, m.grip); wrapRim(150, 202.5, m.grip);
    both(s => { g.add(plate(mir([[.034, .018], [.080, .013], [W, .016], [W, -.010], [.080, -.020], [.034, -.032]], s), .013, m.chrome, .004)); const b = plate(mir([[.086, .0075], [r * .80, .0095], [r * .80, -.0045], [.086, -.0125]], s), .003, m.gloss, .001); b.position.z = .0085; g.add(b); });
    g.add(plate([[-.018, -.048], [.018, -.048], [.028, -r * .78], [-.028, -r * .78]], .012, m.chrome, .004)); add(turned(.0150, .014, m.accent), 0, -.090, .012); add(hoop(.0156, .0018, m.chrome), 0, -.090, .0195); dial(-.060, -.050, m.alloy); add(beam([-.036, -.030, .002], [-.056, -.046, .004], .010, .008, m.chrome)); g.add(beam([.036, -.030, .002], [.056, -.046, .004], .010, .008, m.chrome)); dial(.060, -.050, m.alloy);
    pod([[.096, -.002], [.122, .000]], .016, .0085); paddles(m.chrome, .030, .082, .112);
    add(turned(.046, .026, m.leather, 40), 0, -.004, .020); add(hoop(.0470, .0034, m.chrome), 0, -.004, .029); add(hoop(.032, .0009, m.stitch), 0, -.004, .0334);
  } else if (id === 'old-mac') {     // no buttons at all
    wrapRim(-22.5, 30, m.grip); wrapRim(150, 202.5, m.grip);
    both(s => { g.add(plate(mir([[.028, .024], [.070, .016], [W, .020], [W, -.004], [.078, -.016], [.030, -.036]], s), .012, m.carbon, .003)); g.add(tube([[s * .046, .0195, .004], [s * .080, .0155, .004], [s * W * .96, .0190, .003]], .0011, m.satin, false, 16)); g.add(plate(mir([[.012, -.044], [.026, -.042], [.048, -r * .75], [.032, -r * .765]], s), .011, m.carbon, .0025)); });
    paddles(m.carbon, .040, .100, .116, .024); const hub = plate([[-.046, .024], [0, .034], [.046, .024], [.040, -.022], [0, -.050], [-.040, -.022]], .018, m.leather, .009); hub.position.set(0, -.002, .024); g.add(hub); g.add(tube([[-.034, .013, .0335], [0, .020, .0335], [.034, .013, .0335], [.029, -.016, .0335], [0, -.036, .0335], [-.029, -.016, .0335]], .0010, m.stitch, true, 50));
  } else if (id === 'bao-jie') {     // round, slim, a yellow mark and one mode key
    wrapRim(-22.5, 30, m.grip); wrapRim(150, 202.5, m.grip); mark(m.accent);
    both(s => { g.add(plate(mir([[.032, .018], [.080, .014], [W, .014], [W, -.016], [.080, -.026], [.032, -.032]], s), .013, m.dash)); const b = plate(mir([[.066, .0085], [r * .80, .0080], [r * .78, -.0110], [.070, -.0190]], s), .004, m.satin, .0015); b.position.z = .0070; g.add(b); });
    g.add(plate([[-.016, -.048], [.016, -.048], [.026, -r * .95], [-.026, -r * .95]], .012, m.dash)); g.add(beam([-.0145, -.066, .004], [-.0215, -r * .88, .004], .0022, .003, m.satin)); g.add(beam([.0145, -.066, .004], [.0215, -r * .88, .004], .0022, .003, m.satin));
    pod([[.086, -.004], [.120, -.002]], .016, .0095); roller(.103, -.003); dial(r * .38, -.070, m.alloy, m.accent); g.add(beam([.034, -.038, .002], [r * .33, -.062, .004], .010, .008, m.dash)); paddles(m.alloy, .034, .076);
    add(turned(.0480, .024, m.leather, 40), 0, -.005, .021); add(hoop(.0385, .0010, m.stitch), 0, -.005, .0338);
  } else if (id === 'ma-jin') {      // flat top and bottom, start key, turning switch and lamp keys on the wheel
    wrapRim(-22.5, 30, m.grip); wrapRim(150, 202.5, m.grip); wrapRim(52.5, 127.5, m.carbon, 1.05); wrapRim(247.5, 292.5, m.carbon, 1.05);
    both(s => { g.add(plate(mir([[.028, .030], [.076, .030], [W, .024], [W, -.024], [.090, -.046], [.030, -.054]], s), .016, m.carbon)); const b = plate(mir([[.062, .0205], [.110, .0190], [r * .84, .0145], [r * .82, -.0150], [.100, -.032], [.062, -.038]], s), .003, m.gloss, .0012); b.position.z = .0085; g.add(b); g.add(plate(mir([[.012, -.052], [.030, -.052], [.054, -r * .72], [.034, -r * .735]], s), .012, m.carbon, .0025)); });
    pod([[.080, .012], [.128, .008], [.128, -.008]], .015, .0100); add(turned(.0135, .010, m.accent), -.076, -.016, .014); add(hoop(.0145, .0018, m.chrome), -.076, -.016, .0185); dial(.080, -.016, m.accent, m.satin, .0130); paddles(m.carbon, .036, .165, .132, .030);
    const hub = plate([[-.044, .028], [0, .036], [.044, .028], [.044, -.026], [0, -.048], [-.044, -.026]], .020, m.leather, .009); hub.position.set(0, -.002, .026); g.add(hub); g.add(tube([[-.033, .017, .0352], [0, .022, .0352], [.033, .017, .0352], [.033, -.018, .0352], [0, -.034, .0352], [-.033, -.018, .0352]], .0011, m.stitch, true, 50));
  } else {                           // 超級卡車: rounded box, plain boss, two scroll keys
    both(s => { g.add(plate(mir([[.030, .030], [r * 1.02, .026], [r * 1.02, -.014], [.030, -.034]], s), .014, m.soft, .003, true)); add(slab(.030, .038, .008, .008, m.gloss, .002), s * .112, .004, .012); const e = new THREE.CylinderGeometry(.0090, .0090, .014, 22); add(new THREE.Mesh(e, m.satin), s * .112, .004, .016, 0, 0, Math.PI / 2); for (const y of [.017, -.009]) add(box(.012, .0010, .0006, m.lens), s * .112, y, .0147); });
    const pad = slab(.128, .098, .026, .014, m.leather, .006); add(pad, 0, -.004, .030); add(slab(.090, .014, .014, .005, m.satin, .002), 0, -r * .72, .004); for (const s of [-1, 1]) g.add(beam([s * .030, -.050, .006], [s * .036, -r * .76, 0], .014, .010, m.soft));
  }
  mergeStill(THREE, g);
}

// 高師大校車：三維外型與看得見的車廂（使用者 2026-12-23「校車建模再優化」）。
// 模型近似：參考一般國道客運的比例，不是實際車輛的測繪；塗裝沿用原本的米白、莫蘭迪綠與金線，沒有使用校徽。
// Forward = -Z, right (door side) = +X, origin on the ground at the middle of the bus.
//
// The body is one skin: at every height y the plan outline is a rounded rectangle (halfWidth/front/rear), and the
// columns run around it. Panels, glass, door and lining are pieces of that same skin, so they always meet.
import { carEnvironment } from './glb-car.js';

const SAGE = 0x4e6b5c, GOLD = 0xc9a96e, CREAM = '#f2f0ea';
const FLOOR = 1.06, WHEEL_R = 0.5, ARCH_R = 0.62;
const SILL = 0.34, BELT = 1.56, HEAD = 2.68, FRONT_BELT = 1.3, ROOF_R = 0.26;

export function busAxles(spec) { return { front: -spec.len / 2 + 2.3, rear: spec.len / 2 - 2.95 }; }
// Middle of the front passenger door, measured from the middle of the bus toward its nose.
export function busDoorForward(spec) { return spec.len / 2 - 1.02; }

export function buildSchoolBus(THREE, spec) {
  const g = new THREE.Group(); g.name = 'school-bus';
  const hL = spec.len / 2, hW = spec.wid / 2, roofY = spec.h - ROOF_R - 0.05;
  const axle = busAxles(spec), hasDom = typeof document !== 'undefined', env = hasDom ? carEnvironment(THREE) : null;
  const std = o => new THREE.MeshStandardMaterial({ envMap: env, envMapIntensity: 0.6, ...o });
  const mats = {
    paint: std({ color: 0xffffff, map: hasDom ? liveryTexture(THREE, hL, axle) : null, metalness: 0.1, roughness: 0.3, envMapIntensity: 0.55 }),
    trim: std({ color: 0x1b2024, roughness: 0.55, metalness: 0.1, envMapIntensity: 0.35, side: THREE.DoubleSide }),
    rubber: std({ color: 0x17181a, roughness: 0.92, envMapIntensity: 0.15 }),
    metal: std({ color: 0xc6cbcf, metalness: 0.85, roughness: 0.3, envMapIntensity: 1 }),
    roofUnit: std({ color: 0xe4e4de, roughness: 0.5 }),
    gold: std({ color: GOLD, metalness: 0.4, roughness: 0.35 }),
    lining: std({ color: 0xcfcbc0, roughness: 0.9, envMapIntensity: 0.2, side: THREE.DoubleSide }),
    floor: std({ color: 0x6d6a64, roughness: 0.95, envMapIntensity: 0.1 }),
    seat: std({ color: 0x6f877a, roughness: 0.95, envMapIntensity: 0.1 }),
    cover: std({ color: 0xe9e4d8, roughness: 0.95, envMapIntensity: 0.1 }),
    amber: std({ color: 0xe08a2c, emissive: 0xd9731a, emissiveIntensity: 0.45, roughness: 0.3 }),
    lamp: std({ color: 0xfaf4e6, emissive: 0xf5ead2, emissiveIntensity: 0.35, roughness: 0.6 }),
    head: std({ color: 0xfff8ea, emissive: 0xfff4d4, emissiveIntensity: 0.5, roughness: 0.15 }),
    tail: std({ color: 0xb01c1c, emissive: 0xd91e1e, emissiveIntensity: 0.55, roughness: 0.25 }),
    glass: std({ color: 0x16211f, metalness: 0.2, roughness: 0.06, envMapIntensity: 0.9, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide }),
  };

  // ---- triangles collected per material, merged at the end ----
  const bins = {};
  const bin = k => (bins[k] ??= { P: [], N: [], U: [] });
  function tri(k, a, b, c, na, nb, nc, ua = [0, 0], ub = ua, uc = ua) {
    const o = bin(k); o.P.push(...a, ...b, ...c); o.N.push(...na, ...nb, ...nc); o.U.push(...ua, ...ub, ...uc);
  }
  function add(k, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const q = geo.index ? geo.toNonIndexed() : geo;
    q.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
    const o = bin(k), n = q.attributes.position.count;
    for (const v of q.attributes.position.array) o.P.push(v);
    for (const v of q.attributes.normal.array) o.N.push(v);
    for (let i = 0; i < n; i++) o.U.push(0.5, 0.99);
    geo.dispose(); q.dispose();
  }
  const box = (k, w, h, d, x, y, z, rx, ry, rz) => add(k, new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz);
  // box with rounded edges, for lamps, seats, bumpers and the roof unit
  function soft(k, w, h, d, r, x, y, z, rx, ry, rz) {
    const s = new THREE.Shape(), a = w / 2 - r, b = h / 2 - r, e = Math.min(r, d / 2 - 0.001);
    s.moveTo(-a, -b); s.lineTo(a, -b); s.lineTo(a, b); s.lineTo(-a, b); s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: d - 2 * e, bevelEnabled: true, bevelThickness: e, bevelSize: r, bevelSegments: 2, curveSegments: 1 });
    geo.translate(0, 0, -(d - 2 * e) / 2);
    add(k, geo, x, y, z, rx, ry, rz);
  }

  function rod(k, r, a, b) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), geo = new THREE.CylinderGeometry(r, r, d.length(), 8);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); A.add(B).multiplyScalar(0.5); add(k, geo, A.x, A.y, A.z);
  }

  // ---- skin ----
  const lerp = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));
  // side wall leans in slightly above the belt; nose and tail are raked above it
  const halfWidth = y => hW - 0.05 * Math.max(0, (y - BELT) / (roofY - BELT)) ** 1.3 - 0.035 * Math.max(0, (0.75 - y) / 0.4);
  const front = y => -hL + 0.34 * Math.max(0, (y - 1.15) / (roofY - 1.15)) ** 1.35 + 0.07 * Math.max(0, (0.8 - y) / 0.45);
  const rear = y => hL - 0.16 * Math.max(0, (y - 1.4) / (roofY - 1.4)) ** 1.4 - 0.05 * Math.max(0, (0.8 - y) / 0.45);
  const CROWN = 0.13;   // the nose bows forward toward its centre line
  const RF = 0.4, RB = 0.24;
  // column: {f:t} nose −1..1 | {fc:side,a:0..1} front corner | {s:side,z} side | {bc:side,a} rear corner | {b:t} tail
  function at(c, y, inset = 0) {
    const w = halfWidth(y) - inset, zf = front(y) + CROWN + inset, zb = rear(y) - inset;
    const rf = Math.max(0.05, RF - inset), rb = Math.max(0.05, RB - inset), bow = x => -CROWN * (1 - (x / w) ** 2);
    if (c.f !== undefined) { const x = c.f * (w - rf); return [x, y, zf + bow(x)]; }
    if (c.fc !== undefined) { const A = c.a * Math.PI / 2, x = w - rf + rf * Math.sin(A); return [c.fc * x, y, zf + rf - rf * Math.cos(A) + bow(x)]; }
    if (c.s !== undefined) return [c.s * w, y, c.z];
    if (c.bc !== undefined) { const A = c.a * Math.PI / 2; return [c.bc * (w - rb + rb * Math.cos(A)), y, zb - rb + rb * Math.sin(A)]; }
    return [c.b * (w - rb), y, zb];
  }
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = v => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  // livery picture: left side in the upper half, right side in the lower half; nose and tail continue the side's end colour
  const uv = p => { const t = Math.max(0.004, Math.min(0.996, (p[2] + hL) / (2 * hL))), v = Math.max(0.01, Math.min(0.985, p[1] / 3.3)); return p[0] < 0 ? [t, 0.5 + v / 2] : [1 - t, v / 2]; };
  // roof edge: heights above roofY run round the roof radius
  const roofRow = k => { const A = k * Math.PI / 2; return { y: roofY + ROOF_R * Math.sin(A), inset: ROOF_R * (1 - Math.cos(A)) }; };
  const pt = (c, row, off) => typeof row === 'number' ? at(c, row, -off) : at(c, roofY, row.inset - off).map((v, i) => i === 1 ? row.y : v);

  function patch(k, cols, rows, off = 0) {   // rows: heights, or a function of the column giving them
    const R = c => typeof rows === 'function' ? rows(c) : rows;
    const grid = cols.map(c => R(c).map(r => pt(c, r, off))), n = grid[0].length;
    const N = grid.map((col, i) => col.map((p, j) => {   // smooth normals across the patch
      const du = sub(grid[Math.min(i + 1, cols.length - 1)][j], grid[Math.max(i - 1, 0)][j]);
      const dv = sub(col[Math.min(j + 1, n - 1)], col[Math.max(j - 1, 0)]);
      return unit(cross(dv, du));
    }));
    for (let i = 0; i + 1 < cols.length; i++) for (let j = 0; j + 1 < n; j++) {
      const a = grid[i][j], b = grid[i + 1][j], c = grid[i + 1][j + 1], d = grid[i][j + 1], paint = k === 'paint';
      const mid = paint ? (a[0] + b[0] + c[0] + d[0]) / 4 : 0, U = p => paint ? uv([Math.abs(p[0]) * (mid < 0 ? -1 : 1) || (mid < 0 ? -1e-6 : 1e-6), p[1], p[2]]) : [0.5, 0.5];
      tri(k, a, c, b, N[i][j], N[i + 1][j + 1], N[i + 1][j], U(a), U(c), U(b));
      tri(k, a, d, c, N[i][j], N[i][j + 1], N[i + 1][j + 1], U(a), U(d), U(c));
    }
  }
  const span = (a, b, n, f) => Array.from({ length: n + 1 }, (_, i) => f(a + (b - a) * i / n));
  // Columns are listed nose → right side → tail → left side → nose (clockwise seen from above).
  const nose = span(-1, 1, 10, f => ({ f }));
  const cornerF = s => s > 0 ? span(0, 1, 6, a => ({ fc: 1, a })) : span(1, 0, 6, a => ({ fc: -1, a }));
  const cornerB = s => s > 0 ? span(0, 1, 5, a => ({ bc: 1, a })) : span(1, 0, 5, a => ({ bc: -1, a }));
  const tail = span(1, -1, 6, b => ({ b }));
  const zFront = y => front(y) + CROWN + RF;   // where the side wall starts
  const z0 = -hL + 0.88, z1 = hL - RB - 0.18;
  const sideCols = (s, a, b, step = 0.1) => { const n = Math.max(1, Math.ceil(Math.abs(b - a) / step)), c = span(a, b, n, z => ({ s, z })); return s > 0 ? c : c.reverse(); };
  const arch = c => { if (c.s === undefined) return SILL; let y = SILL; for (const z of [axle.front, axle.rear]) { const d = Math.abs(c.z - z); if (d < ARCH_R) y = Math.max(y, WHEEL_R + Math.sqrt(ARCH_R ** 2 - d * d)); } return y; };
  const spread = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
  const doorA = -hL + 0.62 + 0.0, doorB = -hL + 1.5;   // front door on the right side, ahead of the front axle

  // corner columns meet the side wall at a height-dependent z; a filler strip joins them to the first fixed column
  const joinF = (s, z, rows, k) => { const A = { fc: s, a: 1 }, B = { s, z }; patch(k, s > 0 ? [A, B] : [B, A], rows); };
  const joinB = (s, z, rows, k) => { const A = { s, z }, B = { bc: s, a: 0 }; patch(k, s > 0 ? [A, B] : [B, A], rows); };

  // 1. lower body: nose, tail, sides with wheel arches, right-hand door opening
  const lowF = spread(SILL, FRONT_BELT, 7), lowB = spread(SILL, BELT, 6);
  patch('paint', [...cornerF(-1), ...nose.slice(1, -1), ...cornerF(1)], lowF);
  patch('paint', [...cornerB(1), ...tail.slice(1, -1), ...cornerB(-1)], lowB);
  const low = c => spread(arch(c), BELT, 7);
  patch('paint', sideCols(-1, z0, z1, 0.05), low); joinB(-1, z1, lowB, 'paint');
  patch('paint', sideCols(1, doorB, z1, 0.05), low); joinB(1, z1, lowB, 'paint');
  joinF(-1, z0, spread(SILL, FRONT_BELT, 7), 'paint'); joinF(-1, z0, [FRONT_BELT, BELT], 'trim');
  // 2. roof with its rounded edge, and the crowned top
  const headRows = [HEAD, (HEAD + roofY) / 2, roofY], edge = spread(0, 1, 6).map(roofRow);
  const ringCols = [...cornerF(-1), ...nose.slice(1, -1), ...cornerF(1), ...sideCols(1, z0, z1, 1.2), ...cornerB(1), ...tail.slice(1, -1), ...cornerB(-1), ...sideCols(-1, z0, z1, 1.2)];
  ringCols.push(ringCols[0]);
  const noseCols = [...cornerF(-1), ...nose.slice(1, -1), ...cornerF(1)];
  patch('trim', [{ s: -1, z: z0 }, ...noseCols, { s: 1, z: z0 }], headRows);   // black visor over the windscreen
  patch('paint', [...sideCols(1, z0, z1, 1.2), ...cornerB(1), ...tail.slice(1, -1), ...cornerB(-1), ...sideCols(-1, z0, z1, 1.2)], headRows);
  patch('paint', ringCols, edge);
  for (let i = 0; i + 1 < ringCols.length; i++) {
    const row = roofRow(1), a = pt(ringCols[i], row, 0), b = pt(ringCols[i + 1], row, 0), up = p => [p[0] * 0.03, 1, 0];
    const A = [a[0] * 0.5, a[1] + 0.035, a[2]], B = [b[0] * 0.5, b[1] + 0.035, b[2]], C = [0, a[1] + 0.045, a[2]], D = [0, b[1] + 0.045, b[2]], w = [0.5, 0.985];
    for (const [p, q, r] of [[a, B, b], [a, A, B], [A, D, B], [A, C, D]]) tri('paint', p, q, r, up(p), up(q), up(r), w);
  }

  // 3. window band
  const band = [BELT, (BELT + HEAD) / 2, HEAD], frontBand = spread(FRONT_BELT, HEAD, 6);
  const pillarW = 0.09, glassFrom = -hL + 1.62, glassTo = z1 - 0.12, bays = 6, bay = (glassTo - glassFrom) / bays;
  patch('glass', noseCols.slice(2, -2), frontBand);                              // windscreen wraps into the corners
  patch('trim', noseCols.slice(0, 3), frontBand); patch('trim', noseCols.slice(-3), frontBand);
  joinF(-1, z0, band, 'trim');
  patch('glass', sideCols(-1, z0 + 0.05, glassFrom - pillarW, 0.3), band);     // driver's window
  patch('trim', sideCols(-1, z0, z0 + 0.05), band);
  for (const s of [-1, 1]) {
    for (let i = 0; i < bays; i++) {
      const a = glassFrom + i * bay, b = a + bay;
      patch('glass', sideCols(s, a + pillarW / 2, b - pillarW / 2, 0.4), band);
      patch('trim', sideCols(s, a - pillarW / 2, a + pillarW / 2), band);
      patch('trim', sideCols(s, a + pillarW / 2, b - pillarW / 2, 0.8), [HEAD - 0.2, HEAD - 0.175], 0.004);   // opening upper sash
    }
    patch('trim', sideCols(s, glassTo - pillarW / 2, z1), band); joinB(s, z1, band, 'trim');
    patch('trim', sideCols(s, s > 0 ? doorB : z0, z1, 1), [BELT - 0.035, BELT + 0.03], 0.006);
    patch('trim', sideCols(s, z0, z1, 1), [HEAD - 0.03, HEAD + 0.03], 0.006);
  }
  patch('trim', [...cornerB(1).slice(0, 5)], band); patch('trim', cornerB(-1).slice(1), band);
  patch('glass', [cornerB(1)[4], cornerB(1)[5], ...tail.slice(1, -1), cornerB(-1)[0], cornerB(-1)[1]], [1.78, 2.2, HEAD - 0.06]);
  patch('trim', [cornerB(1)[4], ...tail, cornerB(-1)[1]], [BELT, 1.78]); patch('trim', [cornerB(1)[4], ...tail, cornerB(-1)[1]], [HEAD - 0.06, HEAD]);

  // 4. front door: two glazed leaves in a black frame, sill step behind
  const doorRows = [0.46, 1.2, 1.9, HEAD], mid = (doorA + doorB) / 2;
  const doorFrontRows = spread(SILL, HEAD, 12);
  joinF(1, -hL + 0.9, doorFrontRows, 'trim');
  const dA = -hL + 0.9, dB = doorB + 0.0, dM = (dA + dB) / 2;
  patch('trim', sideCols(1, dA, dB), [SILL, 0.46]);
  for (const [a, b] of [[dA, dM], [dM, dB]]) {
    patch('glass', sideCols(1, a + 0.035, b - 0.035), doorRows);
    patch('trim', sideCols(1, a, a + 0.035), doorRows); patch('trim', sideCols(1, b - 0.035, b), doorRows);
    patch('trim', sideCols(1, a, b), [1.18, 1.23], 0.004);
  }
  patch('trim', sideCols(1, dB, glassFrom - pillarW / 2), band);
  for (const z of [dM - 0.07, dM + 0.07]) add('metal', new THREE.CylinderGeometry(0.014, 0.014, 0.6, 8), hW + 0.045, 1.35, z);
  for (let i = 0; i < 3; i++) box('floor', 0.62, 0.03, 0.56, hW - 0.36 - i * 0.1, 0.42 + i * 0.22, (dA + dB) / 2);
  box('gold', 0.012, 0.03, dB - dA - 0.04, hW - 0.01, 0.47, dM);

  // 5. wheel arches, underbody
  for (const z of [axle.front, axle.rear]) for (const s of [-1, 1]) {
    const inner = hW - 0.62, outer = halfWidth(0.8) - 0.004;
    const lip = new THREE.CylinderGeometry(ARCH_R, ARCH_R, outer - inner, 20, 1, true, 0, Math.PI);
    add('trim', lip, s * (inner + outer) / 2, WHEEL_R, z, 0, 0, Math.PI / 2);
    const bow = new THREE.TorusGeometry(ARCH_R + 0.012, 0.022, 6, 24, Math.PI); add('trim', bow, s * (outer + 0.004), WHEEL_R, z, 0, Math.PI / 2, 0);
    box('rubber', 0.03, 0.7, ARCH_R * 2, s * inner, 0.8, z);
  }
  box('rubber', spec.wid - 0.3, 0.06, axle.rear - axle.front - 1.3, 0, SILL + 0.05, (axle.front + axle.rear) / 2);
  box('rubber', spec.wid - 0.3, 0.06, axle.front - ARCH_R + hL - 0.3, 0, SILL + 0.05, (axle.front - ARCH_R - hL + 0.3) / 2);
  box('rubber', spec.wid - 0.3, 0.06, hL - axle.rear - ARCH_R - 0.2, 0, SILL + 0.05, (axle.rear + ARCH_R + hL - 0.2) / 2);
  for (const z of [axle.front, axle.rear]) add('rubber', new THREE.CylinderGeometry(0.09, 0.09, spec.wid - 0.7, 10), 0, WHEEL_R, z, 0, 0, Math.PI / 2);

  // 6. nose: lamps, grille, bumper, plate, wipers, mirrors
  const noseZ = (x, y) => { const w = halfWidth(y); return front(y) + CROWN - CROWN * (1 - (x / w) ** 2); };
  patch('trim', noseCols.slice(1, -1), [SILL + 0.02, 0.44, 0.52], 0.012);                                    // lower lip
  patch('trim', [{ f: -0.62 }, { f: -0.3 }, { f: 0 }, { f: 0.3 }, { f: 0.62 }], [0.6, 0.7, 0.8], 0.01);   // intake
  for (let i = 0; i < 3; i++) patch('metal', [{ f: -0.6 }, { f: 0 }, { f: 0.6 }], [0.64 + i * 0.055, 0.65 + i * 0.055], 0.018);
  for (const s of [-1, 1]) {
    const c = s > 0 ? [{ f: 0.68 }, ...cornerF(1).slice(0, 5)] : [...cornerF(-1).slice(2), { f: -0.68 }];
    patch('trim', c, [0.84, 0.95, 1.08], 0.01);                                              // smoked housing
    for (const [x, rad] of [[hW - 0.5, 0.068], [hW - 0.33, 0.06]]) {   // twin round lamps in chrome bezels
      const z = noseZ(x, 0.95) + (x > hW - 0.42 ? 0.018 : 0);
      add('head', new THREE.SphereGeometry(rad, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.45, 1), s * x, 0.955, z - 0.004, -Math.PI / 2);
      add('metal', new THREE.TorusGeometry(rad + 0.004, 0.008, 6, 20), s * x, 0.955, z - 0.01);
    }
    patch('head', c, [1.055, 1.075], 0.022);                                                    // daytime strip
    patch('amber', s > 0 ? cornerF(1).slice(3, 5) : cornerF(-1).slice(2, 4), [0.89, 0.96, 1.02], 0.021);
    patch('head', s > 0 ? [{ f: 0.78 }, { f: 0.95 }] : [{ f: -0.95 }, { f: -0.78 }], [0.64, 0.72], 0.02);   // fog lamps
    // wiper
    const wx = s * 0.42; box('rubber', 0.86, 0.022, 0.022, wx, FRONT_BELT + 0.1, noseZ(wx, FRONT_BELT + 0.1) - 0.035, 0, -s * 0.09, s * 0.06);
    // hanging mirrors on a bent arm from the upper corner
    const mx = s * (hW + 0.17), mz = -hL - 0.12;
    rod('trim', 0.024, [s * (hW - 0.12), 2.74, -hL + 0.5], [mx, 2.7, mz]); rod('trim', 0.024, [mx, 2.71, mz], [mx, 2.55, mz]);
    soft('trim', 0.24, 0.46, 0.11, 0.045, mx, 2.36, mz); box('metal', 0.19, 0.27, 0.006, mx, 2.42, mz + 0.058); box('metal', 0.19, 0.09, 0.006, mx, 2.21, mz + 0.058);
    box('amber', 0.02, 0.03, 0.07, s * 0.62, spec.h - 0.05, -hL + 0.7);                          // roof markers
    for (const z of [axle.front + 1.1, 0.4, axle.rear - 1.1, hL - 0.75]) box('amber', 0.014, 0.045, 0.1, s * (halfWidth(0.62) + 0.004), 0.62, z);
  }
  // 7. tail: lamp clusters, engine louvres, bumper, high brake light
  for (const s of [-1, 1]) {
    const x = s * (hW - RB - 0.02), cols = s > 0 ? cornerB(1).slice(1, 5) : cornerB(-1).slice(1, 5);
    patch('trim', cols, [0.8, 1.1, 1.4], 0.008); patch('tail', cols, [1.16, 1.36], 0.02); patch('amber', cols, [1.03, 1.12], 0.02); patch('tail', cols, [0.84, 0.99], 0.02);
    box('tail', 0.16, 0.05, 0.02, x * 0.8, 0.6, hL - 0.005);
  }
  patch('trim', [{ b: 0.62 }, { b: 0 }, { b: -0.62 }], [0.86, 1.4], 0.006);
  for (let i = 0; i < 7; i++) box('rubber', 1.18, 0.028, 0.03, 0, 0.92 + i * 0.07, rear(1) + 0.018, -0.5);
  patch('trim', [...cornerB(1).slice(1), ...tail.slice(1, -1), ...cornerB(-1).slice(0, -1)], [SILL + 0.02, 0.44, 0.52], 0.02);
  patch('tail', [{ b: 0.3 }, { b: -0.3 }], [HEAD + 0.05, HEAD + 0.09], 0.012);
  add('metal', new THREE.CylinderGeometry(0.045, 0.045, 0.16, 12, 1, true), -0.75, 0.33, hL - 0.06, Math.PI / 2);
  // 8. roof unit, hatch and rails
  const top = spec.h - 0.02;
  soft('roofUnit', 1.62, 0.2, 2.9, 0.08, 0, top + 0.08, 0.9);
  for (const z of [0.2, 1.6]) for (const x of [-0.38, 0.38]) add('trim', new THREE.CylinderGeometry(0.25, 0.25, 0.02, 20), x, top + 0.185, z);
  soft('roofUnit', 0.72, 0.07, 0.72, 0.03, 0, top + 0.02, -2.6); soft('roofUnit', 0.72, 0.07, 0.72, 0.03, 0, top + 0.02, 3.7);

  // 9. cabin, seen through the glass and from the passenger seat
  const inside = 0.045, cabF = -hL + 0.75, cabB = hL - 0.4;
  for (const s of [-1, 1]) {
    box('lining', 0.02, BELT - FLOOR, cabB - (s > 0 ? doorB : cabF), s * (hW - inside), (FLOOR + BELT) / 2, (cabB + (s > 0 ? doorB : cabF)) / 2);
    soft('lining', 0.42, 0.1, cabB - axle.front, 0.04, s * (hW - 0.3), HEAD - 0.04, (cabB + axle.front) / 2);   // luggage rack
    box('lamp', 0.05, 0.012, cabB - axle.front - 0.4, s * (hW - 0.56), HEAD + 0.06, (cabB + axle.front) / 2);
  }
  box('lining', spec.wid - 0.1, 0.02, cabB - cabF, 0, HEAD + 0.12, (cabB + cabF) / 2);
  box('lining', spec.wid - 0.12, 1.78 - FLOOR, 0.02, 0, (FLOOR + 1.78) / 2, cabB);
  box('floor', spec.wid - 0.1, 0.03, cabB - doorB, 0, FLOOR - 0.015, (cabB + doorB) / 2);
  box('floor', 1.55, 0.03, doorB - cabF, -hW + 0.05 + 0.775, FLOOR - 0.015, (doorB + cabF) / 2);
  box('cover', 0.012, 0.005, cabB - axle.front, 0.17, FLOOR + 0.002, (cabB + axle.front) / 2); box('cover', 0.012, 0.005, cabB - axle.front, -0.17, FLOOR + 0.002, (cabB + axle.front) / 2);
  const pitch = 0.82, firstRow = axle.front - 0.1, rowsN = Math.floor((cabB - 0.55 - firstRow) / pitch) + 1;
  const seat = (x, z) => {
    soft('seat', 0.45, 0.13, 0.46, 0.045, x, FLOOR + 0.43, z); soft('seat', 0.45, 0.78, 0.12, 0.05, x, FLOOR + 0.82, z + 0.27, 0.16);
    soft('cover', 0.36, 0.24, 0.14, 0.04, x, FLOOR + 1.1, z + 0.315, 0.16); box('trim', 0.34, 0.36, 0.05, x, FLOOR + 0.18, z + 0.06);
  };
  for (let r = 0; r < rowsN; r++) { const z = firstRow + r * pitch; for (const s of [-1, 1]) { seat(s * (hW - 0.33), z); seat(s * (hW - 0.8), z); box('trim', 0.045, 0.05, 0.36, s * (hW - 1.05), FLOOR + 0.62, z + 0.04); } }
  // driver's place
  seat(-0.65, -hL + 1.35);
  soft('trim', 1.5, 0.34, 0.42, 0.09, -0.42, FRONT_BELT - 0.06, -hL + 0.62, 0.2); soft('trim', 0.8, 0.26, 0.3, 0.08, 0.75, FRONT_BELT - 0.1, -hL + 0.55, 0.2);
  add('rubber', new THREE.TorusGeometry(0.23, 0.018, 8, 24), -0.65, FRONT_BELT + 0.16, -hL + 0.92, -0.95); add('trim', new THREE.CylinderGeometry(0.03, 0.03, 0.3, 8), -0.65, FRONT_BELT + 0.05, -hL + 0.8, 0.6);
  add('gold', new THREE.CylinderGeometry(0.016, 0.016, HEAD - FLOOR + 0.1, 8), 0.42, (HEAD + FLOOR) / 2 + 0.05, doorB + 0.08); add('gold', new THREE.CylinderGeometry(0.016, 0.016, 0.7, 8), 0.8, FLOOR + 0.8, doorB + 0.08, 0, 0, Math.PI / 2);
  box('trim', 0.7, 0.75, 0.025, 0.8, FLOOR + 0.4, doorB + 0.08);

  for (const [k, o] of Object.entries(bins)) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(o.P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(o.N, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(o.U, 2));
    const m = new THREE.Mesh(geo, mats[k]); m.name = 'bus-' + k; m.castShadow = k !== 'glass'; m.receiveShadow = k !== 'glass'; if (k === 'glass') m.renderOrder = 2; g.add(m);
  }

  // 10. signs
  if (hasDom) {
    const sign = (w, h, px, draw, x, y, z, ry, rx = 0, bend = null) => {
      const cv = document.createElement('canvas'); cv.width = px; cv.height = Math.round(px * h / w); draw(cv.getContext('2d'), cv.width, cv.height);
      const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
      const geo = new THREE.PlaneGeometry(w, h, bend ? 12 : 1, 1); if (bend) { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, -bend(p.getX(i))); }
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map })); m.name = 'bus-sign';
      m.rotation.order = 'YXZ'; m.rotation.set(rx, ry, 0); m.position.set(x, y, z); g.add(m);
    };
    const led = (text, size) => (c, w, h) => {
      c.fillStyle = '#121517'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffbe4f'; c.font = `bold ${h * size}px "PingFang TC","Noto Sans TC",sans-serif`;
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, h * 0.54, w * 0.95);
      c.fillStyle = 'rgba(18,21,23,.5)'; for (let i = 0; i < w; i += 4) c.fillRect(i, 0, 1, h); for (let i = 0; i < h; i += 4) c.fillRect(0, i, w, 1);
    };
    const plate = (c, w, h) => { c.fillStyle = '#f4f3ee'; c.fillRect(0, 0, w, h); c.strokeStyle = '#4e6b5c'; c.lineWidth = 6; c.strokeRect(5, 5, w - 10, h - 10); c.fillStyle = '#35493f'; c.font = `bold ${h * 0.62}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('NKNU', w / 2, h * 0.54); };
    sign(1.7, 0.27, 768, led('高師大校車  燕巢 ⇄ 和平', 0.62), 0, HEAD + 0.13, noseZ(0, HEAD + 0.13) - 0.02, Math.PI, -0.2, x => noseZ(x, HEAD + 0.13) - noseZ(0, HEAD + 0.13));
    sign(0.8, 0.17, 384, led('燕巢 ⇄ 和平', 0.68), hW + 0.004, HEAD - 0.12, glassFrom + 0.65, Math.PI / 2, -0.04);
    sign(0.46, 0.17, 256, plate, 0, 0.53, noseZ(0, 0.53) - 0.03, Math.PI); sign(0.46, 0.17, 256, plate, 0, 0.66, hL + 0.012, 0);
  }

  // 11. wheels: rounded tyre, dished steel rim, hub and nuts; twin tyres behind
  const spinMeshes = [], frontPivots = [], V = (x, y) => new THREE.Vector2(x, y), R = WHEEL_R;
  const tyreGeo = new THREE.LatheGeometry([V(0.29, -0.13), V(0.4, -0.145), V(0.47, -0.135), V(R - 0.005, -0.1), V(R, -0.05), V(R, 0.05), V(R - 0.005, 0.1), V(0.47, 0.135), V(0.4, 0.145), V(0.29, 0.13)], 32).rotateZ(Math.PI / 2);
  const rimGeo = deep => new THREE.LatheGeometry([V(0.3, -0.12), V(0.3, 0.115), V(0.275, 0.12), V(0.262, 0.06), V(0.2, 0.06 - deep), V(0.12, 0.075 - deep), V(0.115, 0.15 - deep), V(0.0, 0.16 - deep)], 28).rotateZ(-Math.PI / 2);
  for (const [z, isFront] of [[axle.front, true], [axle.rear, false]]) for (const s of [-1, 1]) {
    const pivot = new THREE.Group(), spin = new THREE.Group(); pivot.position.set(s * (hW - 0.2), R, z);
    const parts = isFront ? [0] : [0, -s * 0.31];
    for (const x of parts) { const t = new THREE.Mesh(tyreGeo, mats.rubber); t.position.x = x; t.castShadow = true; spin.add(t); }
    const rim = new THREE.Mesh(rimGeo(isFront ? 0.02 : 0.1), mats.metal); if (s < 0) rim.rotation.y = Math.PI; spin.add(rim);
    const nuts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.014, 0.014, 0.035, 6).rotateZ(Math.PI / 2), mats.metal, 10), M = new THREE.Matrix4();
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; nuts.setMatrixAt(i, M.makeTranslation(s * (isFront ? 0.062 : -0.018), 0.165 * Math.cos(a), 0.165 * Math.sin(a))); }
    spin.add(nuts); pivot.add(spin); g.add(pivot); spinMeshes.push(spin); if (isFront) frontPivots.push(pivot);
  }
  g.userData = { spinMeshes, frontPivots, headMat: mats.head, tailMat: mats.tail, wheelR: R,
    seatEye: [0.9, FLOOR + 1.26, firstRow + 4 * pitch],   // window seat, mirrored for the left side
    // passenger's seat: clearer panes, so the view out is not darkened
    setInside(on) { mats.glass.opacity = on ? 0.1 : 0.4; } };
  return g;
}

// Side picture of the whole bus (left side above, right side below), 0..len by 0..3.3 m.
function liveryTexture(THREE, hL, axle) {
  const W = 2048, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H * 2;
  const c = cv.getContext('2d'), L = 2 * hL, hex = v => '#' + v.toString(16).padStart(6, '0');
  for (const side of [0, 1]) {
    c.save(); c.translate(0, side * H); c.beginPath(); c.rect(0, 0, W, H); c.clip();
    const X = z => (side ? hL - z : z + hL) / L * W, Y = y => H - y / 3.3 * H;   // z: − = nose
    c.fillStyle = CREAM; c.fillRect(0, 0, W, H);
    // sage sweep: a low band at the nose rising behind the rear axle
    const sweep = (dy, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(X(-hL), Y(0.78 + dy)); c.lineTo(X(-1), Y(0.78 + dy)); c.bezierCurveTo(X(1.8), Y(0.78 + dy), X(2.2), Y(1.72 + dy), X(hL), Y(1.72 + dy)); c.lineTo(X(hL), Y(0)); c.lineTo(X(-hL), Y(0)); c.fill(); };
    sweep(0.13, '#b9c6bb'); sweep(0.06, hex(GOLD)); sweep(0, hex(SAGE));
    // panel gaps: luggage doors between the axles, engine and service flaps
    c.strokeStyle = 'rgba(25,32,30,.5)'; c.lineWidth = 2;
    const a = axle.front + 0.8, b = axle.rear - 0.8, n = 3;
    for (let i = 0; i < n; i++) { const p = X(a + (b - a) * i / n + 0.02), q = X(a + (b - a) * (i + 1) / n - 0.02); c.strokeRect(Math.min(p, q), Y(1.0), Math.abs(q - p), Y(0.42) - Y(1.0)); c.fillStyle = 'rgba(20,26,24,.6)'; c.fillRect((p + q) / 2 - 12, Y(0.5), 24, 5); }
    { const p = X(axle.rear + 0.85), q = X(hL - 0.5); c.strokeRect(Math.min(p, q), Y(1.42), Math.abs(q - p), Y(0.55) - Y(1.42)); c.fillStyle = 'rgba(20,26,24,.45)'; for (let i = 0; i < 6; i++) c.fillRect(Math.min(p, q) + 14, Y(1.3) + i * 11, Math.abs(q - p) - 28, 5); }
    c.beginPath(); c.moveTo(0, Y(1.5)); c.lineTo(W, Y(1.5)); c.strokeStyle = 'rgba(25,32,30,.16)'; c.stroke();
    c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillStyle = hex(SAGE);
    c.font = '700 60px "PingFang TC","Noto Sans TC","Noto Sans CJK TC",sans-serif'; c.fillText('高師大校車', X(-0.55), Y(1.29));
    c.font = '600 17px "Avenir Next","Helvetica Neue",Arial,sans-serif'; c.fillStyle = '#8a7650'; c.fillText('N K N U   S H U T T L E', X(-0.55), Y(1.02));
    c.restore();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

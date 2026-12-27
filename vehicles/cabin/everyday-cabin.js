// First-person cabins of the seven ordinary cars (user 2026-12-22: 「把一般車輛的內裝也做修改」).
// One parametric interior — wrapped dashboard, vents, trim insert, door cards, console, seats, floor and roof
// lining — with its own colours and materials per car. Generic designs of our own: no badges, no lettering.
// Frame: driver's eye at the origin, -z forward, +x to the passenger, metres. Used by drive-cockpit.js only for
// the 'standard' and 'sport' trims; limited cars, the bus and the scooter keep their own cockpits.
export const CABIN_THEMES = {
  sedan: { upper: '#4a4541', lower: '#c9bca6', seat: '#cdc1ad', bolster: '#b9ab95', insert: ['wood', '#7d5a41'], leather: '#3b3734', roof: '#d3ccbf', stitch: '#8f7a60', ambient: '#e4b896', shifter: 'lever' },
  ev: { upper: '#59646a', lower: '#cfd1cc', seat: '#d9d8d2', bolster: '#b7bdbb', insert: ['fabric', '#94a3a3'], leather: '#4a5257', roof: '#dadad5', stitch: '#7f9a9c', ambient: '#8fd0d4', shifter: 'dial', wideVent: true },
  cross: { upper: '#3f4546', lower: '#94786a', seat: '#9b7f71', bolster: '#4a4e4f', insert: ['alloy', '#a9acaa'], leather: '#35393a', roof: '#c8c3ba', stitch: '#d9a78f', ambient: '#e0a184', shifter: 'lever' },
  suv: { upper: '#4b4e4a', lower: '#8f927f', seat: '#b7a88d', bolster: '#6f7365', insert: ['wood', '#a48f74'], leather: '#3c3f3b', roof: '#cbc6b8', stitch: '#d8c9a8', ambient: '#e7c48f', shifter: 'lever', grabs: true },
  gt: { upper: '#35332f', lower: '#8d6a53', seat: '#94765f', bolster: '#7a5d4a', insert: ['alloy', '#8b8c8b'], leather: '#2f2c2a', roof: '#4a443e', stitch: '#dcb48f', ambient: '#e8a06a', accent: '#b4573a', shifter: 'stick' },
  coupe: { upper: '#2e3338', lower: '#53667a', seat: '#5c7086', bolster: '#30363c', insert: ['carbon'], leather: '#2a2d31', roof: '#3c4248', stitch: '#9dbbd6', ambient: '#7fb2dc', accent: '#5f8fb8', shifter: 'stick' },
  super: { upper: '#2b2a2c', lower: '#6d4245', seat: '#754a4c', bolster: '#2c2b2d', insert: ['carbon'], leather: '#262527', roof: '#38363a', stitch: '#d8746a', ambient: '#e0584c', accent: '#c23a2c', shifter: 'buttons' },
};

const SHADE = .58;   // the campus sun and sky add up to more than white: keeps the muted colours muted

// Colours and textures of one car. Everything created here is pushed to `owned` for disposal.
export function cabinMaterials(THREE, spec, owned, carbonTex, theme) {
  const T = theme || CABIN_THEMES[spec.id] || CABIN_THEMES[/sports|supercar/.test(spec.style || '') ? 'gt' : 'sedan'];
  let seed = 4711;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const tex = (size, perMetre, draw) => {
    const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(perMetre, perMetre);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; owned.push(t); return t;
  };
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const speckle = (g, n, hex, amp) => {
    const img = g.createImageData(n, n), c = rgb(hex);
    for (let i = 0; i < n * n; i++) { const v = (rnd() - .5) * amp; for (let k = 0; k < 3; k++) img.data[i * 4 + k] = c[k] + v; img.data[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0);
  };
  const pebble = (hex, k = 1) => tex(128, 9, (g, n) => {   // soft leather / moulded grain
    speckle(g, n, hex, 7 * k);
    for (let i = 0; i < 700; i++) { const x = rnd() * n, y = rnd() * n, r = 1.5 + rnd() * 2.2; g.strokeStyle = `rgba(0,0,0,${.05 * k})`; g.lineWidth = .8; g.beginPath(); g.arc(x, y, r, rnd() * 6, rnd() * 6 + 2.4); g.stroke(); g.fillStyle = `rgba(255,255,255,${.022 * k})`; g.fillRect(x, y, 1.4, 1.4); }
  });
  const perforated = hex => tex(64, 26, (g, n) => { speckle(g, n, hex, 6); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = 'rgba(0,0,0,.42)'; g.beginPath(); g.arc(x * 16 + (y % 2 ? 12 : 4), y * 16 + 8, 1.9, 0, 7); g.fill(); } });
  // Seat centres and soft tops of the limited cars.
  const PATTERNS = {
    hex: hex => tex(128, 11, (g, n) => { speckle(g, n, hex, 6); g.lineWidth = 3; const q = n / 2; for (const [ox, oy] of [[0, 0], [q, q / 2]]) for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) for (const y of [0, q]) { g.strokeStyle = 'rgba(0,0,0,.42)'; g.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.lineTo(ox + dx + Math.cos(a) * 26, y + oy + dy + Math.sin(a) * 26); } g.closePath(); g.stroke(); } }),
    check: hex => tex(64, 22, (g, n) => { speckle(g, n, hex, 6); g.fillStyle = '#141416'; for (const [x, y] of [[0, 0], [32, 32]]) { g.fillRect(x, y, 32, 32); } for (const [x, y] of [[32, 0], [0, 32]]) for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(x + k * 8, y); g.lineTo(x + k * 8 + 4, y); g.lineTo(x + k * 8 - 4, y + 32); g.lineTo(x + k * 8 - 8, y + 32); g.fill(); } }),
    quilt: hex => tex(128, 9, (g, n) => { speckle(g, n, hex, 6); for (const [w, c] of [[7, 'rgba(0,0,0,.13)'], [2.4, 'rgba(0,0,0,.45)']]) { g.lineWidth = w; g.strokeStyle = c; for (let i = -n; i <= n; i += n / 2) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + n, n); g.moveTo(i + n, 0); g.lineTo(i, n); g.stroke(); } } }),
    flute: hex => tex(64, 16, (g, n) => { speckle(g, n, hex, 5); for (const y of [0, 32]) { const l = g.createLinearGradient(0, y, 0, y + 32); l.addColorStop(0, 'rgba(0,0,0,.46)'); l.addColorStop(.22, 'rgba(255,255,255,.09)'); l.addColorStop(.6, 'rgba(255,255,255,.03)'); l.addColorStop(1, 'rgba(0,0,0,.34)'); g.fillStyle = l; g.fillRect(0, y, n, 32); } }),
  };
  const suede = hex => tex(128, 7, (g, n) => { speckle(g, n, hex, 9); for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '0,0,0' : '255,255,255'},.014)`; g.beginPath(); g.ellipse(rnd() * n, rnd() * n, 3 + rnd() * 5, 2 + rnd() * 3, rnd() * 3, 0, 7); g.fill(); } });
  const woven = hex => tex(64, 24, (g, n) => { speckle(g, n, hex, 10); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { g.fillStyle = (x + y) % 2 ? 'rgba(255,255,255,.10)' : 'rgba(0,0,0,.10)'; g.fillRect(x * 4, y * 4, 4, 4); } });
  const wood = hex => tex(256, 3.2, (g, n) => {
    speckle(g, n, hex, 8);
    for (let i = 0; i < 150; i++) { const y = rnd() * n, a = 1.5 + rnd() * 3, p = rnd() * 6; g.strokeStyle = rnd() < .62 ? `rgba(38,22,12,${.06 + rnd() * .17})` : `rgba(255,230,196,${.04 + rnd() * .08})`; g.lineWidth = .6 + rnd() * 1.5; g.beginPath(); for (let x = 0; x <= n; x += 8) g.lineTo(x, y + Math.sin(x / n * Math.PI * 2 + p) * a); g.stroke(); }
  });
  const brushed = hex => tex(128, 6, (g, n) => { speckle(g, n, hex, 4); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '0,0,0' : '255,255,255'},${rnd() * .09})`; g.fillRect(0, rnd() * n, n, .6 + rnd()); } });
  const speaker = tex(64, 30, (g, n) => { g.fillStyle = '#5b5e60'; g.fillRect(0, 0, n, n); g.fillStyle = '#17181a'; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.beginPath(); g.arc(x * 16 + (y % 2 ? 12 : 4), y * 16 + 8, 4.6, 0, 7); g.fill(); } });
  // Metal and piano black look through a small painted sphere map, because the scenes have no environment map.
  const matcap = (dark, mid, light, gloss) => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const l = g.createLinearGradient(0, 0, 0, 128); l.addColorStop(0, light); l.addColorStop(.40, mid); l.addColorStop(.53, dark); l.addColorStop(.66, mid); l.addColorStop(1, dark); g.fillStyle = l; g.fillRect(0, 0, 128, 128);
    const h = g.createRadialGradient(42, 30, 1, 42, 30, 34); h.addColorStop(0, `rgba(255,255,255,${gloss})`); h.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = h; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; owned.push(t); return new THREE.MeshMatcapMaterial({ matcap: t });
  };
  const phong = (map, shininess = 6, specular = 0x101010) => new THREE.MeshPhongMaterial({ color: new THREE.Color().setScalar(SHADE), map, shininess, specular });
  const basic = c => new THREE.MeshBasicMaterial({ color: c });
  const [kind, hue] = T.insert;
  const m = {
    dash: T.suede ? phong(suede(T.upper), 2, 0) : phong(pebble(T.upper, 1.3), 5), soft: phong(pebble(T.lower), 9), seat: phong((PATTERNS[T.pattern] || perforated)(T.seat), T.pattern === 'check' ? 1 : 8), bolster: phong(pebble(T.bolster), 10),
    leather: phong(pebble(T.leather), 14, 0x1c1c1c), grip: phong(perforated(T.leather), 8), headliner: phong(woven(T.roof), 1, 0), pillar: phong(woven(T.roof), 1, 0),
    insert: kind === 'carbon' ? phong(carbonTex(), 60, 0x1e1e1e) : kind === 'fabric' ? phong(woven(hue), 2, 0) : kind === 'wood' ? phong(wood(hue), 34, 0x2a2622) : phong(brushed(hue), 50, 0x2c2e2f),
    mat: phong(woven('#3a3a39'), 1, 0), under: phong(pebble('#2b2c2d'), 3), speaker: phong(speaker, 10),
    chrome: matcap('#3b4046', '#a7adb2', '#f3f5f6', .9), satin: matcap('#5a5e61', '#8f9497', '#c4c8ca', .3), alloy: matcap('#2e3236', '#5e6468', '#9aa0a4', .4), gloss: matcap('#0a0b0c', '#191b1e', '#4a5057', .5),
    stitch: new THREE.MeshPhongMaterial({ color: new THREE.Color(T.stitch).multiplyScalar(.7), shininess: 4, specular: 0 }), ambient: basic(T.ambient), seam: basic('#17181a'), lens: basic('#f2ead8'),
    accent: phong(pebble(T.accent || '#a8493d'), 20), carbon: kind === 'carbon' ? null : phong(carbonTex(), 60, 0x1e1e1e),
  };
  if (!m.carbon) m.carbon = m.insert;
  const capped = [m.chrome, m.satin, m.alloy, m.gloss], roof = [m.headliner, m.pillar];
  return { ...m, theme: T, setNight(on) { for (const x of capped) x.color.setScalar(on ? .42 : 1); for (const x of roof) x.color.setScalar(on ? SHADE * .6 : SHADE * 1.1); m.lens.color.set(on ? '#f2ead8' : '#c9c4b8'); m.ambient.color.set(T.ambient).multiplyScalar(on ? 1 : .72); } };
}

// Joins the still parts by material so the richer cabin does not cost more draw calls than the old one.
export function mergeStill(THREE, group) {
  group.updateMatrixWorld(true);
  const inv = group.matrixWorld.clone().invert(), sets = new Map(), gone = [];
  group.traverse(o => { if (o.isMesh) { if (!sets.has(o.material)) sets.set(o.material, []); sets.get(o.material).push(o); gone.push(o); } });
  const out = [];
  for (const [mat, list] of sets) {
    const pos = [], nor = [], uv = [];
    for (const o of list) {
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, M = inv.clone().multiply(o.matrixWorld), N = new THREE.Matrix3().getNormalMatrix(M), v = new THREE.Vector3(), P = g.attributes.position, Q = g.attributes.normal, U = g.attributes.uv;
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(Q, i).applyNormalMatrix(N); nor.push(v.x, v.y, v.z); uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0); }
      if (g !== o.geometry) g.dispose(); o.geometry.dispose();
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    out.push(new THREE.Mesh(g, mat));
  }
  group.clear(); for (const m of out) group.add(m);
}

// Shape tools shared by the ordinary cabins and the limited ones (limited-cabin.js); everything lands in `st`.
export function cabinKit(THREE, st, m, tube) {
  const add = (mesh, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz, 'YXZ'); st.add(mesh); return mesh; };
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // Surface through sections: f(i / nu) gives the points of one section; repeated points make a crease.
  function skin(us, f, mat, flip = false) {
    const S = us.map(f), n = S[0].length, pos = [], uv = [], idx = [];
    let uLen = 0;
    S.forEach((s, i) => {
      if (i) uLen += Math.hypot(...s[0].map((v, k) => v - S[i - 1][0][k]));
      let w = 0; s.forEach((p, j) => { if (j) w += Math.hypot(...p.map((v, k) => v - s[j - 1][k])); pos.push(...p); uv.push(uLen, w); });
    });
    for (let i = 0; i + 1 < S.length; i++) for (let j = 0; j + 1 < n; j++) { const a = i * n + j, b = a + n; if (flip) idx.push(a, b, a + 1, b, b + 1, a + 1); else idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, mat); st.add(mesh); return mesh;
  }
  const lin = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
  const curve = (pts, per = 4) => new THREE.SplineCurve(pts.map(p => new THREE.Vector2(...p))).getPoints((pts.length - 1) * per).map(p => [p.x, p.y]);
  // Dashed thread along a path; `n` is the way it faces.
  function stitch(path, n, mat = m.stitch, step = .0115, len = .0068, w = .0011) {
    const c = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p))), k = Math.floor(c.getLength() / step), pos = [], nor = [], N = new THREE.Vector3(...n).normalize(), a = new THREE.Vector3(), t = new THREE.Vector3(), s = new THREE.Vector3();
    for (let i = 0; i < k; i++) {
      c.getPointAt((i + .5) / k, a); c.getTangentAt((i + .5) / k, t); s.crossVectors(N, t).normalize().multiplyScalar(w); t.multiplyScalar(len / 2); a.addScaledVector(N, .0012);
      const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [a.x + t.x * u + s.x * v, a.y + t.y * u + s.y * v, a.z + t.z * u + s.z * v]);
      for (const j of [0, 1, 2, 0, 2, 3]) { pos.push(...q[j]); nor.push(N.x, N.y, N.z); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); st.add(new THREE.Mesh(g, mat));
  }
  const disc = (r, h, mat, seg = 28) => { const g = new THREE.CylinderGeometry(r, r * 1.05, h, seg); g.rotateX(Math.PI / 2); return new THREE.Mesh(g, mat); };
  const ring = (r, t, mat) => new THREE.Mesh(new THREE.TorusGeometry(r, t, 6, 26), mat);
  function padded(centre, w, f, bol, split = .60, upright = false, fade = () => 1) {   // f(k) → [y, z, ny, nz]: centre line and outward normal; bolsters rise beside it
    const ks = lin(0, 1, 16), off = u => bol * smooth(.50, .84, Math.abs(u)) - (upright ? .085 : .115) * smooth(.90, 1, Math.abs(u)) ** 1.6, W = typeof w === 'function' ? w : () => w, at = (u, k) => { const [y, z, ny, nz] = f(k), o = off(u) * fade(k); return [centre + u * W(k), y + ny * o, z + nz * o]; };
    const strip = (a, b, n, mat) => skin(lin(a, b, n), u => ks.map(k => at(u, k)), mat, upright);
    strip(-split, split, 10, m.seat); strip(-1, -split, 9, m.bolster); strip(split, 1, 9, m.bolster);
    for (const u of [-split, split]) stitch(lin(.10, .92, 10).map(k => at(u, k)), f(.5).slice(2).length ? [0, f(.5)[2], f(.5)[3]] : [0, 1, 0]);
    for (const k of [.30, .52, .74]) st.add(tube(lin(-split * .96, split * .96, 6).map(u => { const p = at(u, k); return [p[0], p[1] + .0006, p[2]]; }), .0016, m.bolster, false, 12));
  }
  return { add, smooth, lin, curve, skin, stitch, disc, ring, padded };
}

export function buildEverydayCabin({ THREE, parent, m, sport, eyeY, cx, L, R, roofY, roofZ, slab, beam, tube, box }) {
  const T = m.theme, st = new THREE.Group(); st.name = 'everyday-cabin'; parent.add(st);
  const { add, smooth, lin, curve, skin, stitch, disc, ring, padded } = cabinKit(THREE, st, m, tube);
  const half = (R - L) / 2, floorY = -(eyeY - .29), rearZ = sport ? .62 : 1.22;

  // --- dashboard: the ends sweep back into the doors -----------------------------------------------------
  const wrap = x => .13 * Math.abs((x - cx) / half) ** 4.5, xs = lin(L - .01, R + .01, 44);
  const across = (pts, mat) => skin(xs, x => pts.map(([z, y]) => [x, y, z + wrap(x) * smooth(-1.05, -.62, z)]), mat);
  const along = (y, z, a = L, b = R, n = 26) => lin(a, b, n).map(x => [x, y, z + wrap(x)]);
  across(curve([[-1.12, -.180], [-.95, -.177], [-.80, -.182], [-.70, -.192], [-.635, -.206], [-.600, -.222], [-.586, -.238], [-.592, -.250], [-.612, -.254]]), m.dash);
  stitch(along(-.2205, -.6005), [0, .75, .66]);
  across([[-.612, -.254], [-.616, -.292]], m.seam);
  // Vents: real slats in the outlets, the trim insert between them.
  const outlets = T.wideVent ? [[L + .03, L + .19], [cx - .20, R - .05]] : [[L + .03, L + .17], [cx - .165, cx - .012], [cx + .012, cx + .165], [R - .19, R - .05]];
  const part = (a, b, pts, mat, n = 12) => skin(lin(a, b, n), x => pts.map(([z, y]) => [x, y, z + wrap(x)]), mat);
  for (const [a, b] of outlets) {
    for (let k = 0; k < 3; k++) part(a + .004, b - .004, [[-.612, -.2605 - k * .0105], [-.590, -.2635 - k * .0105], [-.590, -.2650 - k * .0105], [-.612, -.2625 - k * .0105]], m.under);
    for (const y of [-.2535, -.2925]) st.add(tube(along(y, -.5885, a, b, 10), .0016, m.satin, false, 16));
    for (const x of [a, b]) st.add(beam([x, -.2925, -.5885 + wrap(x)], [x, -.2535, -.5885 + wrap(x)], .0032, .004, m.satin));
    for (let x = a + .04; x < b - .02; x += T.wideVent ? .16 : .06) add(box(.006, .014, .008, m.gloss), x, -.273, -.588 + wrap(x));
  }
  const stops = [L - .01, ...outlets.flat(), R + .01];
  for (let i = 0; i < stops.length; i += 2) if (stops[i + 1] - stops[i] > .012) part(stops[i], stops[i + 1], [[-.600, -.2535], [-.590, -.2560], [-.587, -.273], [-.587, -.2925]], T.wideVent ? m.dash : m.insert);
  // Trim insert, metal lines, a thin light strip, then the padded lower dash and the underside.
  across(curve([[-.590, -.2925], [-.580, -.305], [-.574, -.322], [-.576, -.342]], 3), m.insert);
  st.add(tube(along(-.2935, -.5885), .0017, m.chrome, false, 60));
  st.add(tube(along(-.3435, -.574), .0014, m.satin, false, 60));
  st.add(tube(along(-.3475, -.573), .0016, m.ambient, false, 60));
  const low = curve([[-.584, -.350], [-.562, -.355], [-.549, -.372], [-.545, -.41], [-.551, -.46], [-.572, -.505], [-.62, -.555], [-.72, -.61], [-.86, -.66]]);
  across(low, m.soft);
  const lowZ = y => { for (let i = 1; i < low.length; i++) if (low[i][1] <= y) { const [p, q] = [low[i - 1], low[i]]; return p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1] || 1); } return low.at(-1)[0]; };
  stitch(along(-.3585, lowZ(-.3585) + .0005), [0, .6, .8]);
  // Glovebox: a shut line and a flush pull.
  const gx0 = cx + .20, gx1 = R - .07, onLow = (x, y) => [x, y, lowZ(y) + wrap(x) + .0008];
  st.add(tube([...lin(gx0, gx1, 12).map(x => onLow(x, -.378)), ...lin(-.385, -.49, 6).map(y => onLow(gx1, y)), ...lin(gx1, gx0, 12).map(x => onLow(x, -.497)), ...lin(-.49, -.385, 6).map(y => onLow(gx0, y))], .0013, m.seam, true, 110));
  add(slab(.075, .014, .010, .006, m.satin, .002), (gx0 + gx1) / 2, -.392, lowZ(-.392) + wrap((gx0 + gx1) / 2) + .004, -.1);
  // Windscreen vents, light sensor and the two tweeters on top of the dash.
  for (let k = 0; k < 8; k++) add(box(.13, .003, .010, m.seam), cx - .53 + k * .152, -.1775, -.985);
  add(disc(.011, .006, m.gloss), cx + .04, -.177, -.92, -Math.PI / 2);
  for (const x of [L + .085, R - .085]) { add(disc(.026, .004, m.speaker), x, -.178, -.90, -Math.PI / 2); add(ring(.027, .0016, m.satin), x, -.1765, -.90, -Math.PI / 2); }

  // Instrument hood: an arched cowl instead of a square box.
  const hw = sport ? .205 : .213, peak = sport ? -.0595 : -.0585;
  skin(lin(-1, 1, 36), t => {
    const h = -.196 + (peak + .196) * (1 - Math.abs(t) ** 7) ** .5, x = t * hw;
    return curve([[-.90, -.186], [-.83, -.186 + (h + .186) * .62], [-.76, h - .003], [-.68, h], [-.628, h - .004], [-.616, h - .011], [-.628, h - .018], [-.70, h - .0185], [-.77, h - .022]], 3).map(([z, y]) => [x, y, z - .035 * t * t]);
  }, m.dash);
  stitch(lin(-.86, .86, 18).map(t => [t * hw, -.196 + (peak + .196) * (1 - Math.abs(t) ** 7) ** .5 - .003, -.6265 - .035 * t * t]), [0, .8, .6]);

  // --- centre stack and console ---------------------------------------------------------------------------
  const cw = .142, spine = curve([[-.600, -.296], [-.566, -.300], [-.553, -.318], [-.545, -.36], [-.528, -.415], [-.485, -.462], [-.41, -.487], [-.28, -.500], [-.10, -.505], [.08, -.505], [.44, -.505]], 5);
  const round = u => Math.abs(u) > .93 ? (Math.abs(u) - .93) / .07 : 0;
  skin([-1, -.985, -.965, -.93, -.5, 0, .5, .93, .965, .985, 1], u => spine.map(([z, y]) => [cx + u * cw, y - .012 * round(u) ** 2, z - .010 * round(u) ** 2]), sport ? m.dash : m.gloss);
  for (const s of [-1, 1]) skin([0, 1], k => spine.map(([z, y]) => [cx + s * (cw + k * .004), k ? floorY : y - .012, z - .010]), m.soft, s < 0);
  for (const s of [-1, 1]) st.add(tube(spine.filter((_, i) => i % 3 === 0 && i > 5).map(([z, y]) => [cx + s * (cw - .012), y + .0012, z]), .0019, m.satin, false, 40));
  if (T.grabs) for (const s of [-1, 1]) { st.add(tube([[cx + s * (cw + .012), -.415, -.50], [cx + s * (cw + .034), -.395, -.45], [cx + s * (cw + .036), -.425, -.34], [cx + s * (cw + .012), -.475, -.27]], .0125, m.bolster, false, 24)); }
  if (!sport) {   // climate: two ringed dials and a row of keys between them
    add(slab(.262, .050, .012, .010, m.gloss, .002), cx, -.337, -.540, -.12);
    for (const dx of [-.098, .098]) {
      add(disc(.0185, .020, m.satin), cx + dx, -.337, -.532, -.12); add(ring(.0192, .0017, m.chrome), cx + dx, -.3360, -.5225, -.12);
      add(box(.0018, .010, .002, m.lens), cx + dx, -.3250, -.5210, -.12); add(ring(.0245, .0009, m.ambient), cx + dx, -.337, -.5385, -.12);
    }
    for (let k = 0; k < 5; k++) { add(slab(.0205, .016, .006, .003, k === 2 ? m.accent : m.alloy, .0012), cx - .050 + k * .025, -.337, -.5335, -.12); if (k !== 2) add(box(.008, .0011, .001, m.lens), cx - .050 + k * .025, -.3345, -.5315, -.12); }
  }
  // Phone tray, selector, cup holders, armrest.
  add(slab(.150, .105, .006, .016, m.under, .002), cx, -.4835, -.425, -Math.PI / 2 + .20); add(slab(.112, .072, .004, .010, m.gloss, .0015), cx + .004, -.4780, -.425, -Math.PI / 2 + .20, 0, .03);
  add(slab(.120, .150, .008, .014, sport ? m.insert : m.insert, .002), cx, -.4945, -.262, -Math.PI / 2 + .04);
  const gz = -.262, gy = -.492;
  if (T.shifter === 'dial') { const k = new THREE.Mesh(new THREE.CylinderGeometry(.031, .033, .022, 40), m.satin); add(k, cx - .012, gy + .013, gz); add(ring(.0315, .0014, m.ambient), cx - .012, gy + .002, gz, Math.PI / 2); add(disc(.024, .002, m.gloss), cx - .012, gy + .0250, gz, -Math.PI / 2); for (let i = 0; i < 3; i++) add(slab(.020, .013, .005, .003, m.gloss, .001), cx + .042, gy + .006, gz - .034 + i * .034, -Math.PI / 2); }
  else if (T.shifter === 'buttons') { for (let i = 0; i < 4; i++) { add(slab(.036, .024, .010, .005, i ? m.alloy : m.accent, .002), cx - .026, gy + .009, gz - .051 + i * .034, -Math.PI / 2); add(box(.012, .001, .0016, m.lens), cx - .026, gy + .0115, gz - .051 + i * .034); } for (const i of [0, 1]) add(new THREE.Mesh(new THREE.CylinderGeometry(.0085, .0085, .030, 18), m.satin), cx + .030, gy + .012, gz - .02 + i * .045, 0, 0, Math.PI / 2); }
  else {
    const h = sport ? .078 : .062;   // stitched boot, metal neck and a two-tone knob
    skin(lin(0, 1, 28), u => { const a = -u * 2 * Math.PI; return lin(0, 1, 6).map(k => { const r = .036 * (1 - k) ** 1.5 + .0085 + .0022 * Math.sin(k * 15) * (1 - k); return [cx - .012 + Math.cos(a) * r, gy + k * h, gz + Math.sin(a) * r * 1.15 - k * .006]; }); }, m.leather, true);
    add(new THREE.Mesh(new THREE.CylinderGeometry(.008, .009, .020, 18), m.chrome), cx - .012, gy + h + .006, gz - .007);
    const knob = new THREE.SphereGeometry(.0215, 24, 18); knob.scale(sport ? .92 : .88, sport ? 1.05 : 1.35, sport ? 1 : 1.12); add(new THREE.Mesh(knob, m.leather), cx - .012, gy + h + .036, gz - .008);
    add(new THREE.Mesh(new THREE.TorusGeometry(.0185, .0018, 8, 28), m.chrome), cx - .012, gy + h + (sport ? .046 : .052), gz - .008, Math.PI / 2);
    for (let i = 0; i < 3; i++) add(slab(.018, .013, .005, .003, m.gloss, .001), cx + .042, gy + .006, gz - .040 + i * .034, -Math.PI / 2);
  }
  add(slab(.020, .026, .010, .005, m.satin, .002), cx + .042, gy + .010, gz + .066, -Math.PI / 2 - .2);
  for (const z of [-.128, -.046]) { add(disc(.036, .003, m.under), cx - .028, -.5030, z, -Math.PI / 2); add(ring(.0365, .0026, m.satin), cx - .028, -.5010, z, Math.PI / 2); add(ring(.031, .0011, m.gloss), cx - .028, -.5012, z, Math.PI / 2); }
  add(slab(.048, .150, .006, .010, m.under, .002), cx + .052, -.5020, -.088, -Math.PI / 2);
  add(slab(.196, .400, .050, .030, m.bolster, .014), cx, -.448, .235, -Math.PI / 2);
  stitch([[cx - .078, -.4335, .04], [cx - .078, -.4335, .43]], [0, 1, 0]); stitch([[cx + .078, -.4335, .04], [cx + .078, -.4335, .43]], [0, 1, 0]);

  // --- doors ------------------------------------------------------------------------------------------------
  for (const s of [-1, 1]) {
    const X = s < 0 ? L : R, zs = [...lin(-1.02, -.50, 6), ...lin(-.46, .46, 23), ...(sport ? [.54, rearZ] : lin(.52, rearZ, 10))], put = (o, y, z) => [X - s * o, y, z];
    const rest = z => smooth(-.50, -.36, z) * (1 - smooth(.30, .42, z)) + (sport ? 0 : smooth(.62, .74, z) * (1 - smooth(1.04, 1.16, z)));
    const face = (f, mat) => skin(zs, z => f(z).map(([o, y]) => put(o, y, z)), mat, s < 0);
    face(() => curve([[-.075, -.262], [-.030, -.256], [.004, -.259], [.017, -.272], [.018, -.292], [.012, -.318]], 3), m.dash);
    face(() => curve([[.009, -.320], [.003, -.345], [.004, -.375], [.010, -.402]], 3), m.insert);
    face(z => { const a = rest(z); return curve([[.012, -.404], [.014 + .036 * a, -.411], [.018 + .060 * a, -.421], [.020 + .063 * a, -.442], [.018 + .050 * a, -.472], [.014 + .020 * a, -.505], [.012, -.545], [.012, -.60]], 3); }, m.soft);
    face(() => [[.012, -.60], [.013, -.602], [.038, -.606], [.044, -.62], [.042, -.70], [.030, floorY]], m.under);
    const run = (o, y, a = -.98, b = rearZ - .02, n = 20) => lin(a, b, n).map(z => put(o, y, z));
    st.add(tube(run(.0125, -.3195), .0015, m.satin, false, 40)); st.add(tube(run(.0125, -.4035), .0015, m.ambient, false, 40));
    stitch(run(.0165, -.270), [-s, .5, 0]);
    // release lever, pull handle, window switches and the door speaker
    add(slab(.105, .034, .006, .012, m.gloss, .002), X - s * .010, -.356, -.36, 0, -s * Math.PI / 2); add(slab(.066, .012, .010, .005, m.chrome, .003), X - s * .019, -.354, -.352, 0, -s * Math.PI / 2);
    st.add(tube([put(.012, -.405, -.215), put(.046, -.372, -.200), put(.052, -.360, -.12), put(.046, -.372, -.04), put(.012, -.405, -.025)], .0085, m.satin, false, 28));
    add(slab(s < 0 ? .150 : .060, .042, .008, .008, m.gloss, .002), X - s * .050, -.4095, -.30, -Math.PI / 2, s * Math.PI / 2);
    for (let i = 0; i < (s < 0 ? 4 : 1); i++) add(slab(.024, .014, .007, .003, m.satin, .0015), X - s * (.050 + (s < 0 ? (i % 2 ? .010 : -.010) : 0)), -.4040, -.30 + (s < 0 ? (i < 2 ? -.032 : .012) : 0), -Math.PI / 2 + .12, s * Math.PI / 2);
    add(disc(.072, .006, m.speaker, 36), X - s * .020, -.560, -.27, 0, -s * Math.PI / 2); add(ring(.074, .0028, m.satin), X - s * .0235, -.560, -.27, 0, -s * Math.PI / 2);
    // Side window frame, centre pillar with the belt, roof rail and a grab handle.
    const topX = X - s * .10, railZ = rearZ - (sport ? .20 : .34);
    st.add(tube([[topX + s * .012, roofY + .004, roofZ], [topX + s * .012, roofY + .022, .0], [topX + s * .012, roofY + .018, railZ]], .030, m.pillar, false, 24));
    if (!sport) { st.add(beam([X - s * .008, -.25, .36], [topX, roofY + .01, .30], .055, .085, m.pillar)); st.add(beam([X - s * .040, -.62, .36], [topX - s * .026, roofY - .06, .315], .003, .046, m.under)); add(slab(.030, .060, .012, .010, m.under, .003), topX - s * .032, roofY - .055, .315, 0, -s * Math.PI / 2); }
    st.add(beam([X - s * .02, -.25, rearZ + .02], [topX, roofY + .01, railZ], .07, .11, m.pillar));
    st.add(tube([[topX - s * .012, roofY + .012, .02], [topX - s * .040, roofY - .018, .045], [topX - s * .040, roofY - .018, .165], [topX - s * .012, roofY + .012, .19]], .0072, m.pillar, false, 20));
  }

  // --- roof lining, visors, map light ----------------------------------------------------------------------
  const rz1 = rearZ - (sport ? .20 : .34);
  skin(lin(L + .07, R - .07, 14), x => { const t = (x - cx) / (half - .07); return curve([[roofZ - .035, -.030], [roofZ + .02, .000], [-.10, .034], [.25, .040], [rz1, .010]], 5).map(([z, y]) => [x, roofY + y - .018 * t * t, z - .03 * t * t]); }, m.headliner, true);
  skin(lin(L + .05, R - .05, 14), x => { const t = (x - cx) / half; return [[roofZ - .06, roofY + .015], [roofZ - .035, roofY - .012], [roofZ - .010, roofY - .006]].map(([z, y]) => [x, y - .018 * t * t, z - .03 * t * t]); }, m.under, true);
  for (const x of [-.03, cx * 2 + .03]) { add(slab(.33, .125, .014, .022, m.headliner, .004), x, roofY - .012, roofZ + .085, Math.PI / 2 - .06); stitch([[x - .14, roofY - .0165, roofZ + .035], [x + .14, roofY - .0165, roofZ + .035]], [0, -1, 0], m.under); }
  add(slab(.115, .13, .022, .020, m.headliner, .005), cx + .01, roofY - .010, roofZ + .115, Math.PI / 2 - .08);
  for (const dx of [-.030, .030]) { add(slab(.036, .030, .004, .008, m.lens, .001), cx + .01 + dx, roofY - .016, roofZ + .135, Math.PI / 2 - .08); add(slab(.018, .010, .004, .003, m.satin, .001), cx + .01 + dx, roofY - .018, roofZ + .085, Math.PI / 2 - .08); }

  // --- floor, footwells, pedals ------------------------------------------------------------------------------
  skin([L - .02, R + .02], x => [[-1.10, -.40], [-1.06, -.58], [-.98, floorY + .06], [-.90, floorY], [rearZ + .05, floorY]].map(([z, y]) => [x, y, z]), m.mat);
  for (const x of [0, cx * 2]) { add(slab(.40, .52, .010, .045, m.under, .004), x + (x ? .01 : -.02), floorY + .013, -.66, -Math.PI / 2); stitch([[x - .19, floorY + .018, -.90], [x - .19, floorY + .018, -.42], [x + .17, floorY + .018, -.42], [x + .17, floorY + .018, -.90]], [0, 1, 0]); }
  add(slab(.070, .052, .010, .010, m.alloy, .003), .02, floorY + .20, -.86, -.45); add(slab(.046, .150, .010, .012, m.alloy, .003), .125, floorY + .13, -.86, -.55); add(slab(.060, .19, .010, .014, m.alloy, .003), -.24, floorY + .13, -.88, -.55);
  st.add(beam([.02, floorY + .20, -.87], [.02, -.52, -.93], .012, .016, m.under)); st.add(beam([.125, floorY + .13, -.87], [.125, -.52, -.93], .010, .014, m.under));

  // --- seats: shaped cushions with bolsters and a contrasting perforated centre -----------------------------
  const seatTop = floorY + (sport ? .30 : .345);
  const cushion = (z0, z1) => k => { const e = k < .16 ? 1 - k / .16 : 0; return [seatTop + .035 * (1 - k) - .10 * e ** 2.2, z0 + (z1 - z0) * k + .012 * e, 1, -.25 * e]; };
  const back = (z0, h) => k => { const y = seatTop + .02 + h * (1 - k), e = k < .12 ? 1 - k / .12 : 0; return [y - .02 * e * e, z0 + .20 * (1 - k) + .035 * Math.sin(Math.PI * k) * -1 + .06 * e ** 2, .20, -1]; };
  padded(0, .255, cushion(-.47, .10), .050);
  add(box(.44, seatTop - floorY - .08, .50, m.under), 0, (seatTop + floorY) / 2 - .05, -.17);
  padded(cx * 2, .255, cushion(-.47, .16), .050); padded(cx * 2, .245, back(.10, sport ? .60 : .56), .055, .60, true);
  add(box(.44, seatTop - floorY - .08, .56, m.under), cx * 2, (seatTop + floorY) / 2 - .05, -.14);
  add(beam([cx * 2, seatTop - .02, .26], [cx * 2, seatTop + .55, .40], .42, .10, m.under));
  const hy = seatTop + (sport ? .69 : .68);
  add(slab(.25, .155, .070, .050, m.bolster, .018), cx * 2, hy, .315, -.16); add(slab(.17, .100, .006, .030, m.seat, .004), cx * 2, hy, .243, .16, Math.PI);
  for (const dx of [-.055, .055]) st.add(beam([cx * 2 + dx, seatTop + .55, .345], [cx * 2 + dx, hy, .36], .010, .010, m.chrome));
  if (sport) {   // two seats: a trimmed bulkhead behind them
    skin([L, R], x => [[-.13, rearZ + .10], [-.14, rearZ - .01], [-.20, rearZ - .03], [floorY, rearZ - .03]].map(([y, z]) => [x, y, z]), m.soft, true);
    stitch(lin(L + .05, R - .05, 8).map(x => [x, -.1405, rearZ - .012]), [0, .7, -.7]);
  } else {
    padded(cx, .56, k => { const [y, z, a, b] = cushion(.58, 1.06)(k); return [y - .01, z, a, b]; }, .020, .82); padded(cx, .55, k => { const [y, z, a, b] = back(1.0, .56)(k); return [y, z, a, b]; }, .022, .82, true);
    add(box(1.10, seatTop - floorY - .08, .46, m.under), cx, (seatTop + floorY) / 2 - .05, .86);
    skin([L, R], x => [[-.235, rearZ + .32], [-.235, rearZ - .02], [-.27, rearZ - .04], [-.50, rearZ - .02]].map(([y, z]) => [x, y, z]), m.dash, true);
    for (const x of [cx - .33, cx + .33]) add(slab(.22, .13, .055, .040, m.bolster, .014), x, seatTop + .64, 1.20, -.16);
  }
  mergeStill(THREE, st);
  return st;
}

// Steering wheel for the same cars. `wheel` is the turning group; the rim has already been drawn.
export function dressWheel({ THREE, wheel, m, sport, rimR, rimT, slab, beam, tube, box, rimPts }) {
  const g = new THREE.Group(); wheel.add(g);
  const add = (mesh, x, y, z, rx = 0, ry = 0, rz = 0) => { mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); g.add(mesh); return mesh; };
  const plate = (pts, depth, mat, bevel = .003) => { const s = new THREE.Shape(); new THREE.SplineCurve([...pts, pts[0]].map(p => new THREE.Vector2(...p))).getPoints(pts.length * 5).forEach((p, i) => i ? s.lineTo(p.x, p.y) : s.moveTo(p.x, p.y)); const e = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3 }); e.translate(0, 0, -depth); return new THREE.Mesh(e, mat); };
  // Perforated grips at a quarter to three with metal end rings, and the sewn seam inside the rim.
  const arc = (a, b) => rimPts.filter((_, i) => { const t = i / rimPts.length * 360, d = ((t - a) % 360 + 360) % 360; return d <= b - a; });
  for (const [a, b] of [[337.5, 390], [150, 202.5]]) {
    const p = [...arc(a, b)].sort((u, v) => u[1] - v[1]); g.add(tube(p, rimT * 1.07, m.grip, false, 24));
    for (const e of [p[0], p.at(-1)]) { const r = new THREE.Mesh(new THREE.TorusGeometry(rimT * 1.05, .0014, 8, 22), m.satin); const t = Math.atan2(e[1], e[0]); r.rotation.set(Math.PI / 2, 0, 0); r.rotation.order = 'ZXY'; r.rotation.z = t; r.position.set(...e); g.add(r); }
  }
  { const pos = [], nor = [], n = 150, c = new THREE.CatmullRomCurve3(rimPts.map(p => new THREE.Vector3(...p)), true), a = new THREE.Vector3(), t = new THREE.Vector3();
    for (let i = 0; i < n; i++) { c.getPointAt(i / n, a); c.getTangentAt(i / n, t); const l = Math.hypot(a.x, a.y), ix = -a.x / l, iy = -a.y / l, o = rimT * 1.09, N = [ix * .77, iy * .77, .64], P = [a.x + N[0] * o, a.y + N[1] * o, N[2] * o], S = [-iy * 0 - ix * .0011 * .64, -iy * .0011 * .64, .0011 * .77], q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [P[0] + t.x * .0026 * u + S[0] * v, P[1] + t.y * .0026 * u + S[1] * v, P[2] + S[2] * v]); for (const j of [0, 1, 2, 0, 2, 3]) { pos.push(...q[j]); nor.push(...N); } }
    const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); e.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); const w = new THREE.Mesh(e, m.stitch); g.add(w); }
  const mir = (pts, s) => s > 0 ? pts : pts.map(([x, y]) => [-x, y]).reverse();
  for (const s of [-1, 1]) {
    const r = rimR * .965;
    g.add(plate(mir([[.030, .024], [.075, .023], [r * .8, .021], [r, .026], [r, -.020], [r * .82, -.030], [.075, -.040], [.030, -.044]], s), .014, sport ? m.carbon : m.dash));
    const bez = plate(mir([[.066, .014], [.105, .0145], [r * .80, .013], [r * .86, .003], [r * .80, -.019], [.105, -.027], [.066, -.029]], s), .004, m.satin, .0015); bez.position.z = .0068; g.add(bez);
    const pod = plate(mir([[.069, .0112], [.105, .0118], [r * .79, .0102], [r * .835, .003], [r * .785, -.0162], [.105, -.0238], [.069, -.0258]], s), .003, m.gloss, .001); pod.position.z = .0092; g.add(pod);
    for (const [x, y] of [[.082, .001], [.082, -.016], [.128, .001], [.128, -.012]]) { add(slab(.0125, .0088, .003, .0025, m.alloy, .0008), s * x, y, .0128); add(box(.0050, .0009, .0006, m.lens), s * x, y, .0140); }
    const roll = new THREE.CylinderGeometry(.0062, .0062, .0105, 18); add(new THREE.Mesh(roll, m.satin), s * .105, -.006, .0118, 0, 0, Math.PI / 2);
    g.add(plate(mir([[.010, -.050], [.030, -.050], [.036, -.085], [.052, -rimR * (sport ? .76 : .92)], [.034, -rimR * (sport ? .775 : .945)], [.020, -.095]], s), .012, sport ? m.carbon : m.satin, .0025));
    if (sport) add(slab(.034, .088, .004, .012, m.alloy, .002), s * .118, .030, -.032, 0, 0, s * -.24);
  }
  // Airbag pad: a soft shield with a crease; plain, without an emblem.
  const w = sport ? .050 : .062, hub = plate([[-w, .026], [-w * .55, .037], [0, .040], [w * .55, .037], [w, .026], [w * .98, -.018], [w * .60, -.050], [0, -.058], [-w * .60, -.050], [-w * .98, -.018]], .020, m.leather, .009); hub.position.set(0, -.004, .026); g.add(hub);
  const line = [[-w * .80, .017], [0, .026], [w * .80, .017], [w * .72, -.018], [w * .40, -.040], [0, -.044], [-w * .40, -.040], [-w * .72, -.018]].map(([x, y]) => [x, y - .004, .0352]); g.add(tube(line, .0011, sport ? m.stitch : m.satin, true, 60));
  if (sport) {
    const top = rimPts.filter(p => p[1] > 0 && Math.abs(p[0]) < .040).sort((a, b) => a[0] - b[0]), y = Math.max(...top.map(p => p[1])); g.add(tube([[-.011, y, 0], [0, y + .0003, 0], [.011, y, 0]], rimT * 1.07, m.accent, false, 6));
    const dial = new THREE.CylinderGeometry(.0135, .0145, .012, 24); dial.rotateX(Math.PI / 2); add(new THREE.Mesh(dial, m.alloy), rimR * .36, -.062, .012); add(new THREE.Mesh(new THREE.TorusGeometry(.0138, .0016, 8, 26), m.accent), rimR * .36, -.062, .018); add(box(.0016, .009, .001, m.lens), rimR * .36, -.0585, .0185);
  }
  mergeStill(THREE, g);
}

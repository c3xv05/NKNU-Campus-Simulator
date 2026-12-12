// First-person driver cockpit for drive.html (user 2026-12-06; modern / realistic rework 2026-12-12).
// Attached to the camera when car.view === 'driver' (+x right, -z forward, origin = driver's eye).
// - Cars: sloped two-tone dashboard with grain, one curved glass display (digital cluster + centre
//   touchscreen showing the live nearby map), D-shaped three-spoke wheel with airbag pad, slim
//   A-pillars and headliner, frameless rear-view mirror and side mirrors with live reflections,
//   head-up display projected beyond the windscreen, ambient light strip, rain drops cleared by
//   the wipers.
// - School bus: wide flat transit dashboard, near-horizontal large wheel, wide cluster, door / PA
//   switch console, live mirrors, panoramic windscreen and opposed wipers.
// - Scooter: painted front cowl and handlebar cover, round colour TFT, grips with levers and oval
//   mirrors on stalks (live reflection).
// All parts are generic (no brand); the layout is a model approximation of current cars.
// Trims (user 2026-12-12): ordinary cars get a classic analogue cockpit (two needle dials, a small
// centre info display, a small centre screen); ordinary sports cars a race-styled one (carbon and
// suede, shift lights, race display, gauge pods, paddles, toggles, lower seat); developer-limited
// models keep the modern display cockpit above for now. Scooters use the retro cockpit (user's
// choice of four styles, 2026-12-12): cream headset, chrome bar and round chrome-ringed dial.

const MIRROR_FAR = 320;

export function cockpitTrim(spec) {
  if (spec.bus) return 'bus';
  if (spec.scooter) return 'scooter';
  if (spec.id === 'super-truck') return 'super-truck';
  if (spec.limited) return 'modern';
  return spec.style === 'sports' || spec.style === 'supercar' ? 'sport' : 'standard';
}
// Driver's eye height above the vehicle origin (sports & limited supercars sit lower).
export function driverEyeHeight(spec) {
  const trim = cockpitTrim(spec);
  return trim === 'scooter' ? 1.55 : trim === 'bus' ? 2.35 : trim === 'super-truck' ? 1.48 : trim === 'modern' ? 1.16 : trim === 'sport' ? 1.05 : 1.25;
}

export function createCockpit(THREE, spec, colorHex = 0x5c6f78, opts = {}) {
  const group = new THREE.Group();
  group.name = 'driver-cockpit';
  group.visible = false;
  // Inner group carries the body motion (pitch / roll / shift) relative to the driver's head.
  const cabin = new THREE.Group();
  group.add(cabin);

  const isBus = !!spec.bus;
  const isScooter = !!spec.scooter;
  const trim = cockpitTrim(spec);
  const sport = trim === 'sport';
  const isSuperTruck = trim === 'super-truck';
  const isFlagship = trim === 'modern';
  const eyeY = opts.eyeY ?? driverEyeHeight(spec);
  const isEV = spec.id === 'ev' || isSuperTruck;
  const paintColor = new THREE.Color(colorHex ?? 0x5c6f78);
  const owned = [];   // textures / render targets to dispose

  // --- Procedural textures -------------------------------------------------------------------
  function grainTexture(base, amp, size = 128, repeat = 6) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d'), img = g.createImageData(size, size), col = new THREE.Color(base);
    let seed = 1234567;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < size * size; i++) {
      const n = (rnd() - 0.5) * amp + (rnd() < 0.04 ? -amp * 0.6 : 0);
      img.data[i * 4] = Math.max(0, Math.min(255, col.r * 255 + n));
      img.data[i * 4 + 1] = Math.max(0, Math.min(255, col.g * 255 + n));
      img.data[i * 4 + 2] = Math.max(0, Math.min(255, col.b * 255 + n));
      img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
    t.colorSpace = THREE.SRGBColorSpace;
    owned.push(t);
    return t;
  }
  function canvasTexture(w, h) {
    const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    owned.push(tex);
    return { canvas, ctx: canvas.getContext('2d'), tex };
  }

  // --- Materials (two-tone: charcoal upper, warm greige soft-touch lower) ----------------------
  const phong = (color, shininess = 12, extra = {}) => new THREE.MeshPhongMaterial({ color, shininess, specular: 0x1c1c1c, ...extra });
  // Carbon-fibre twill (sports trim).
  function carbonTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#16171a'; g.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const hor = (x + y) % 2 === 0;
      const grd = hor ? g.createLinearGradient(x * 8, 0, x * 8 + 8, 0) : g.createLinearGradient(0, y * 8, 0, y * 8 + 8);
      grd.addColorStop(0, '#1b1c20'); grd.addColorStop(0.5, '#34363c'); grd.addColorStop(1, '#1b1c20');
      g.fillStyle = grd; g.fillRect(x * 8 + 0.5, y * 8 + 0.5, 7, 7);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 10); t.colorSpace = THREE.SRGBColorSpace;
    owned.push(t);
    return t;
  }
  const darkCabin = sport || isFlagship || isSuperTruck;
  const matDash = isSuperTruck ? phong(0xffffff, 2, { map: grainTexture(0x16181c, 16, 128, 12) })
    : isFlagship ? phong(0xffffff, 14, { map: grainTexture(0x17191e, 14, 128, 12), specular: 0x242830 })
    : sport ? phong(0xffffff, 3, { map: grainTexture(0x1d1d20, 18, 128, 12) })
    : phong(0xffffff, 8, { map: grainTexture(0x38393b, 12, 128, 10) });
  const matDashSoft = isSuperTruck ? phong(0xeceef1, 16, { specular: 0x2c2e32 })
    : isFlagship ? phong(0xffffff, 10, { map: grainTexture(0x1e2128, 12, 128, 10) })
    : sport ? phong(0xffffff, 6, { map: grainTexture(0x26272a, 10, 128, 8) })
    : phong(0xffffff, 6, { map: grainTexture(0x8f877d, 12, 128, 8) });
  const matTrim = phong(0x9aa4b0, 70, { specular: 0x6a727c });
  const matSatin = phong(0x4a4e53, 40, { specular: 0x333333 });
  const matLeather = sport ? phong(0xffffff, 3, { map: grainTexture(0x202023, 22, 128, 16) })
    : phong(0xffffff, 18, { map: grainTexture(0x1e1f21, 18, 128, 14), specular: 0x262626 });
  const matHeadliner = darkCabin ? phong(0xffffff, 2, { map: grainTexture(0x222429, 10, 128, 12) }) : phong(0xffffff, 2, { map: grainTexture(0xb9b2a7, 8, 128, 12) });
  const matPillar = darkCabin ? phong(0xffffff, 2, { map: grainTexture(0x1e2025, 10, 128, 6) }) : phong(0xffffff, 3, { map: grainTexture(0xa8a196, 8, 128, 6) });
  const matBlackGloss = phong(0x0d0e10, 90, { specular: 0x555555 });
  const matRubber = phong(0x141516, 4);
  const matPaint = phong(paintColor, isScooter ? 24 : 70, { specular: isScooter ? 0x2a2a2a : 0x666666 });
  const matStitch = new THREE.MeshBasicMaterial({ color: sport ? 0xc8412f : isFlagship ? 0x4db8ff : 0x9c8f80 });
  const matAmbient = new THREE.MeshBasicMaterial({ color: isSuperTruck ? 0xff2b38 : isFlagship ? 0x29cfff : 0xc9a88c });
  const matLedCyan = new THREE.MeshBasicMaterial({ color: 0x29cfff });
  const matLedMid = new THREE.MeshBasicMaterial({ color: 0x7e7cff });
  const matLedViolet = new THREE.MeshBasicMaterial({ color: 0xd93eff });
  const matVent = phong(0x17181a, 20);
  const matCarbon = phong(0xffffff, 80, { map: carbonTexture(), specular: 0x4a4a4a });
  const matRed = phong(0xc23a2c, 30, { specular: 0x442222 });
  const matChrome = phong(0xd9dde2, 120, { specular: 0xffffff });
  const matCream = phong(0xe6dcc6, 30, { specular: 0x333333 });
  const matBrown = phong(0x6b4a33, 14, { map: grainTexture(0x6b4a33, 16, 64, 4) });

  // Soft interior fill light so the cabin keeps its shape at night.
  const cabinLight = new THREE.PointLight(0xfff1de, 1.0, 2.6);
  cabinLight.position.set(0.15, 0.12, -0.15);
  cabin.add(cabinLight);
  const ambientGlowLight = (isFlagship || isSuperTruck) ? new THREE.PointLight(isSuperTruck ? 0xff3040 : 0x55aaff, 0.4, 2.2) : null;
  if (ambientGlowLight) { ambientGlowLight.position.set(0.28, -0.22, -0.54); cabin.add(ambientGlowLight); }

  // --- Geometry helpers ----------------------------------------------------------------------
  const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  function roundedRect(w, h, r) {
    const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }
  function slab(w, h, depth, r, mat, bevel = 0.004) {
    const geo = new THREE.ExtrudeGeometry(roundedRect(w, h, r), { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 6 });
    geo.translate(0, 0, -depth);
    return new THREE.Mesh(geo, mat);
  }
  // Side profile [[z, y], ...] (smoothed) extruded across the cabin width, centred on cx.
  function profile(pts, width, cx, mat, smooth = true) {
    const s = new THREE.Shape();
    const p = smooth ? new THREE.SplineCurve(pts.map(([z, y]) => new THREE.Vector2(-z, y))).getPoints(pts.length * 6) : pts.map(([z, y]) => new THREE.Vector2(-z, y));
    s.setFromPoints(p);
    const geo = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: false, curveSegments: 4 });
    geo.rotateY(Math.PI / 2);
    geo.translate(cx - width / 2, 0, 0);
    return new THREE.Mesh(geo, mat);
  }
  // A box spanning from a to b ([x, y, z]); thickness across, depth along `side`.
  function beam(a, b, thick, depth, mat) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A);
    const m = box(thick, d.length(), depth, mat);
    m.position.copy(A).add(B).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    return m;
  }
  const tube = (pts, r, mat, closed = false, seg = 64) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), closed), seg, r, 10, closed), mat);

  // --- Displays -------------------------------------------------------------------------------
  const clusterSize = isScooter ? [256, 256]
    : trim === 'standard' ? [512, 160] : [512, 176];
  const cluster = canvasTexture(...clusterSize);
  const matCluster = new THREE.MeshBasicMaterial({ map: cluster.tex, toneMapped: false });
  const info = isScooter ? null : canvasTexture(...(trim === 'standard' || sport ? [256, 160] : [384, 224]));
  const pods = sport ? canvasTexture(384, 128) : null;
  const matPods = pods ? new THREE.MeshBasicMaterial({ map: pods.tex, toneMapped: false }) : null;
  const shiftLeds = [];   // sports trim: shift-light LEDs along the cluster brow
  const matInfo = info ? new THREE.MeshBasicMaterial({ map: info.tex, toneMapped: false }) : null;
  const matGlass = new THREE.MeshPhongMaterial({ color: 0x000000, shininess: 120, specular: 0x888888, transparent: true, opacity: 0.18, depthWrite: false });

  // --- Live mirrors ---------------------------------------------------------------------------
  const mirrors = [];
  function liveMirror(w, h, res, camPos, yaw, fov, mat) {
    const rt = new THREE.WebGLRenderTarget(res[0], res[1], { depthBuffer: true });
    rt.texture.colorSpace = THREE.SRGBColorSpace;
    owned.push(rt);
    rt.texture.repeat.x = -1; rt.texture.offset.x = 1;   // mirror image
    const cam = new THREE.PerspectiveCamera(fov, w / h, 0.3, MIRROR_FAR);
    const m = mat || new THREE.MeshBasicMaterial({ map: rt.texture, toneMapped: false });
    if (mat) { mat.map = rt.texture; mat.needsUpdate = true; }
    const entry = { rt, cam, camPos: new THREE.Vector3(...camPos), yaw, mat: m, ready: false };
    mirrors.push(entry);
    return m;
  }
  // Mirror glass with a soft dark rim (frameless look) laid over the live image.
  function mirrorVignette(w, h, rear) {
    const { canvas, ctx, tex } = canvasTexture(256, Math.max(32, Math.round(256 * h / w)));
    const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    if (rear) {   // rear window outline seen through the cabin
      ctx.fillStyle = 'rgba(18,19,21,0.92)';
      ctx.fillRect(0, 0, W, H * 0.16); ctx.fillRect(0, H * 0.86, W, H * 0.14);
      ctx.fillRect(0, 0, W * 0.07, H); ctx.fillRect(W * 0.93, 0, W * 0.07, H);
      ctx.fillStyle = 'rgba(160,152,140,0.55)';   // rear headrests
      for (const x of [0.25, 0.75]) { ctx.beginPath(); ctx.ellipse(W * x, H * 0.9, W * 0.08, H * 0.2, 0, Math.PI, 0); ctx.fill(); }
    }
    const grd = ctx.createLinearGradient(0, 0, W, H);
    grd.addColorStop(0, 'rgba(255,255,255,0.10)'); grd.addColorStop(0.45, 'rgba(255,255,255,0)'); grd.addColorStop(1, 'rgba(0,0,0,0.12)');
    ctx.fillStyle = grd; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(12,12,14,0.95)'; ctx.lineWidth = 7; ctx.strokeRect(0, 0, W, H);
    tex.needsUpdate = true;
    return new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
  }
  function mirrorAssembly(parent, { w, h, pos, rotY = 0, rotX = 0, camPos, camYaw, fov, rear, housing, res }) {
    const g = new THREE.Group(); g.position.set(...pos); g.rotation.set(rotX, rotY, 0, 'YXZ');
    if (housing) g.add(housing);
    const back = slab(w + 0.008, h + 0.008, 0.012, Math.min(w, h) * 0.3, matRubber, 0.002);
    back.position.z = -0.004; g.add(back);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), liveMirror(w, h, res, camPos, camYaw, fov));
    glass.position.z = 0.0015; g.add(glass);
    const vig = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mirrorVignette(w, h, rear));
    vig.position.z = 0.0025; vig.renderOrder = 2; g.add(vig);
    parent.add(g);
    return g;
  }

  let wheelPivot = null, barPivot = null, hudMesh = null, hud = null, rainMesh = null, rain = null;
  const wipers = [];

  if (isScooter) buildScooter(); else buildCabin();

  // ============================================================================================
  // Lofted body across x (user 2026-12-12: no boxy handlebar covers). Each section is a
  // superellipse in (z, y); `at(t)` gives { zB, zF, yT, yB } for t in [-1, 1] (left to right).
  // Sections shrink to rounded tips at both ends. `dark(c, s)` returns the vertex shade for the
  // section angle (cos, sin) so the underside / rider side can be darker than the paint.
  function loft(at, { halfX, n = 2.5, nx = 40, nTheta = 36, dark = null }, mat) {
    const pos = [], col = [], idx = [], e = 2 / n;
    const ring = [];
    for (let i = 0; i <= nx; i++) {
      const t = -1 + (2 * i) / nx, at_ = at(t);
      const tip = Math.abs(t) < 0.82 ? 1 : Math.sqrt(Math.max(0.0004, 1 - ((Math.abs(t) - 0.82) / 0.18) ** 2));
      const zc = (at_.zB + at_.zF) / 2, a = (at_.zB - at_.zF) / 2 * tip, yc = (at_.yT + at_.yB) / 2, b = (at_.yT - at_.yB) / 2 * tip;
      ring.push([t * halfX, yc, zc]);
      for (let j = 0; j < nTheta; j++) {
        const th = (2 * Math.PI * j) / nTheta, c = Math.cos(th), sn = Math.sin(th);
        pos.push(t * halfX, yc + b * Math.sign(sn) * Math.abs(sn) ** e, zc + a * Math.sign(c) * Math.abs(c) ** e);
        const shade = dark ? dark(c, sn) : 1;
        col.push(shade, shade, shade);
      }
    }
    for (let i = 0; i < nx; i++) for (let j = 0; j < nTheta; j++) {
      const a = i * nTheta + j, b = (i + 1) * nTheta + j, c = i * nTheta + (j + 1) % nTheta, d = (i + 1) * nTheta + (j + 1) % nTheta;
      idx.push(a, b, c, b, d, c);
    }
    for (const [i, flip] of [[0, true], [nx, false]]) {   // end caps
      const centre = pos.length / 3;
      pos.push(...ring[i]); col.push(1, 1, 1);
      for (let j = 0; j < nTheta; j++) {
        const a = i * nTheta + j, c = i * nTheta + (j + 1) % nTheta;
        if (flip) idx.push(centre, a, c); else idx.push(centre, c, a);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = mat.clone(); m.vertexColors = true;
    return new THREE.Mesh(geo, m);
  }
  // Blend centre → wing section with an easing exponent (higher = flatter crown, sharper drop).
  function blend(C, W, k) { return t => { const f = Math.abs(t) ** k; const o = {}; for (const key in C) o[key] = C[key] + (W[key] - C[key]) * f; return o; }; }
  // Height of a loft's top surface at depth z on its centre section (to seat displays on it).
  function crownY(q, n, z) {
    const zc = (q.zB + q.zF) / 2, a = (q.zB - q.zF) / 2, yc = (q.yT + q.yB) / 2, b = (q.yT - q.yB) / 2;
    const c = Math.min(1, Math.abs(z - zc) / a);
    return yc + b * (1 - c ** n) ** (1 / n);
  }
  // ============================================================================================
  // Scooter cockpit, retro (user 2026-12-12, chosen from four styles): cream leg shield and compact
  // round headset, exposed chrome bar, chrome-ringed round dial, brown grips, chrome levers and
  // round chrome mirrors (live) on chrome stalks. The bars turn with the steering.
  function buildScooter() {
    barPivot = new THREE.Group();
    barPivot.position.set(0, -0.22, -0.48);
    cabin.add(barPivot);

    // Leg shield: rounded hump, narrower and lower toward the sides.
    const shieldAt = blend({ zB: -0.20, zF: -0.62, yT: -0.42, yB: -0.85 }, { zB: -0.27, zF: -0.56, yT: -0.53, yB: -0.85 }, 2.2);
    cabin.add(loft(shieldAt, { halfX: 0.29, n: 2.4 }, matCream));

    // Compact round headset; the chrome bar runs out of it to the grips.
    const C = { zB: 0.03, zF: -0.20, yT: 0.04, yB: -0.11 };
    barPivot.add(loft(blend(C, { zB: 0.05, zF: -0.07, yT: -0.03, yB: -0.10 }, 2.0), { halfX: 0.17, n: 2.0 }, matCream));
    const dialG = new THREE.Group(); dialG.position.set(0, crownY(C, 2.0, -0.05) + 0.008, -0.05); dialG.rotation.x = -1.0;
    const cupGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.02, 48); cupGeo.rotateX(Math.PI / 2); cupGeo.translate(0, 0, -0.01);
    dialG.add(new THREE.Mesh(cupGeo, matCream));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.006, 10, 48), matChrome); ring.position.z = 0.002; dialG.add(ring);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.056, 48), matCluster); disc.position.z = 0.0015; dialG.add(disc);
    barPivot.add(dialG);
    barPivot.add(tube([[-0.33, -0.07, 0.05], [-0.15, -0.075, 0.0], [0.15, -0.075, 0.0], [0.33, -0.07, 0.05]], 0.011, matChrome, false, 24));

    // Grips, switch housings, levers, mirrors.
    const mr = 0.0475;   // round mirror radius
    for (const sgn of [-1, 1]) {
      const gripGeo = new THREE.CylinderGeometry(0.0175, 0.0165, 0.13, 14); gripGeo.rotateZ(Math.PI / 2);
      const grip = new THREE.Mesh(gripGeo, matBrown);
      grip.position.set(sgn * 0.345, -0.068, 0.058); grip.rotation.y = sgn * -0.28; barPivot.add(grip);
      const podGeo = new THREE.CapsuleGeometry(0.021, 0.022, 6, 16); podGeo.rotateZ(Math.PI / 2); podGeo.scale(1, 1, 1.15);
      const pod = new THREE.Mesh(podGeo, matChrome);
      pod.position.set(sgn * 0.262, -0.064, 0.048); pod.rotation.y = sgn * -0.28; barPivot.add(pod);
      barPivot.add(tube([[sgn * 0.27, -0.06, 0.0], [sgn * 0.34, -0.058, 0.002], [sgn * 0.40, -0.06, 0.03]], 0.006, matChrome, false, 8));
      const top = [sgn * 0.28, 0.11, -0.05];
      barPivot.add(tube([[sgn * 0.20, -0.04, -0.02], [sgn * 0.25, 0.04, -0.04], top], 0.0055, matChrome, false, 10));
      const g = new THREE.Group(); g.position.set(top[0] + sgn * 0.02, top[1] + mr + 0.005, top[2]); g.rotation.set(-0.05, sgn * -0.25, 0, 'YXZ');
      const glassGeo = new THREE.CircleGeometry(mr, 32);
      glassGeo.attributes.uv.array.forEach((_, i, a) => { if (i % 2 === 0) { const k = i / 2; a[i] = glassGeo.attributes.position.getX(k) / (2 * mr) + 0.5; a[i + 1] = glassGeo.attributes.position.getY(k) / (2 * mr) + 0.5; } });
      const glass = new THREE.Mesh(glassGeo, liveMirror(2 * mr, 2 * mr, [144, 144], [sgn * 0.42, 0.2, 0.0], sgn * 0.12, 40));
      glass.position.z = 0.0015; g.add(glass);
      const cupG = new THREE.CylinderGeometry(mr + 0.006, mr + 0.004, 0.026, 32); cupG.rotateX(Math.PI / 2); cupG.translate(0, 0, -0.0145);
      g.add(new THREE.Mesh(cupG, matChrome));
      barPivot.add(g);
    }
  }

  // ============================================================================================
  function buildCabin() {
    const cx = isBus ? 0.65 : 0.35;          // cabin centre line relative to the driver
    const halfW = isBus ? 1.15 : 0.74;
    const L = cx - halfW, R = cx + halfW;    // inner side walls

    if (isBus) {
      // Wide flat transit dashboard and a deep cowl in front of it.
      cabin.add(profile([[-1.35, -0.36], [-1.0, -0.34], [-0.78, -0.33], [-0.70, -0.37], [-0.64, -0.52], [-0.66, -0.85], [-1.35, -0.85]], R - L, cx, matDash));
      const face = profile([[-0.705, -0.385], [-0.675, -0.46], [-0.665, -0.52], [-0.64, -0.52], [-0.65, -0.46], [-0.68, -0.38]], R - L - 0.1, cx, matDashSoft, false);
      cabin.add(face);
    } else if (isSuperTruck) {
      // Minimalist geometric Super Truck cabin: deep matte-black suede shelf + crisp white lower bar + red seam LED.
      cabin.add(profile([[-1.24, -0.175], [-0.96, -0.178], [-0.72, -0.190], [-0.58, -0.205], [-0.57, -0.235], [-0.72, -0.245], [-1.24, -0.245]], R - L, cx, matDash));
      // Pure white angular lower dash bar
      cabin.add(profile([[-0.575, -0.236], [-0.555, -0.250], [-0.535, -0.340], [-0.56, -0.360], [-0.72, -0.340], [-0.72, -0.245]], R - L, cx, matDashSoft));
      // Dark under-dash & angular center console
      cabin.add(profile([[-0.555, -0.355], [-0.53, -0.58], [-0.72, -0.62], [-0.72, -0.34]], R - L, cx, matBlackGloss));
      cabin.add(profile([[-0.64, -0.40], [-0.44, -0.48], [-0.18, -0.54], [-0.18, -0.80], [-0.64, -0.80]], 0.28, cx, matDash));
      // Crisp red seam ambient LED strip tucked cleanly between black suede shelf & white bar
      const redSeam = box(R - L - 0.08, 0.0045, 0.006, matAmbient);
      redSeam.position.set(cx, -0.236, -0.572); cabin.add(redSeam);
      // Matching white angular left door trim + red seam LED
      const doorWhite = profile([[-0.95, -0.245], [-0.55, -0.255], [0.28, -0.275], [0.28, -0.355], [-0.95, -0.345]], 0.09, L - 0.045, matDashSoft);
      cabin.add(doorWhite);
      const doorDark = profile([[-0.95, -0.345], [0.28, -0.355], [0.28, -0.75], [-0.95, -0.75]], 0.09, L - 0.045, matBlackGloss);
      cabin.add(doorDark);
      const doorLed = box(0.005, 0.0045, 1.15, matAmbient);
      doorLed.position.set(L + 0.004, -0.252, -0.34); cabin.add(doorLed);
      // Geometric windshield-base defroster cutouts
      for (let k = -2; k <= 2; k++) {
        const slot = box(0.16, 0.004, 0.07, matBlackGloss); slot.position.set(cx + k * 0.21, -0.174, -1.04); cabin.add(slot);
      }
    } else {
      // Upper dash: windscreen base slopes down from the driver's lip; soft-touch lower face.
      cabin.add(profile([[-1.08, -0.175], [-0.92, -0.178], [-0.76, -0.192], [-0.64, -0.205], [-0.585, -0.225], [-0.565, -0.27], [-0.555, -0.30], [-0.70, -0.31], [-1.08, -0.31]], R - L, cx, matDash));
      cabin.add(profile([[-0.567, -0.272], [-0.552, -0.302], [-0.535, -0.40], [-0.52, -0.58], [-0.70, -0.62], [-0.72, -0.31]], R - L, cx, matDashSoft));
      if (isFlagship) {          // Flagship limited supercars: dual-tier ice-blue -> violet-magenta ambient ribbon + glowing turbine vents
        const ledSegs = [
          [L + 0.06, L + 0.42, matLedViolet],
          [L + 0.42, cx + 0.04, matLedCyan],
          [cx + 0.04, cx + 0.38, matLedMid],
          [cx + 0.38, R - 0.06, matLedViolet],
        ];
        for (const [x0, x1, m] of ledSegs) {
          const amb = box(x1 - x0, 0.006, 0.006, m);
          amb.position.set((x0 + x1) / 2, -0.276, -0.562); cabin.add(amb);
        }
        const trimLine = box(R - L - 0.14, 0.007, 0.005, matTrim);
        trimLine.position.set(cx, -0.266, -0.564); cabin.add(trimLine);
        const stitch = box(R - L - 0.1, 0.0015, 0.002, matStitch);
        stitch.position.set(cx, -0.226, -0.586); cabin.add(stitch);
        // 5 glowing metallic turbine air vents (Example 1)
        const addTurbineVent = (vx, vy, vz, ry, glowMat) => {
          const vg = new THREE.Group(); vg.position.set(vx, vy, vz); vg.rotation.y = ry;
          vg.add(new THREE.Mesh(new THREE.TorusGeometry(0.029, 0.0045, 8, 24), matTrim));
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0022, 6, 22), glowMat); ring.position.z = -0.001; vg.add(ring);
          const back = new THREE.Mesh(new THREE.CircleGeometry(0.023, 18), matBlackGloss); back.position.z = -0.004; vg.add(back);
          const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.008, 10), matTrim); hub.rotation.x = Math.PI / 2; vg.add(hub);
          for (let k = 0; k < 4; k++) { const b = box(0.040, 0.0025, 0.004, matTrim); b.rotation.z = (k * Math.PI) / 4; vg.add(b); }
          cabin.add(vg);
        };
        addTurbineVent(L + 0.12, -0.244, -0.570, 0.16, matLedViolet);
        addTurbineVent(cx - 0.09, -0.246, -0.568, -0.04, matLedCyan);
        addTurbineVent(cx + 0.00, -0.246, -0.568, -0.06, matLedMid);
        addTurbineVent(cx + 0.09, -0.246, -0.568, -0.08, matLedViolet);
        addTurbineVent(R - 0.12, -0.244, -0.570, -0.18, matLedViolet);
      } else if (sport) {        // carbon strip with a red pinstripe and red stitching
        const strip = box(R - L - 0.16, 0.034, 0.004, matCarbon);
        strip.position.set(cx, -0.262, -0.566); strip.rotation.x = -0.3; cabin.add(strip);
        const pin = box(R - L - 0.16, 0.003, 0.003, matRed);
        pin.position.set(cx, -0.282, -0.561); cabin.add(pin);
        const stitch = box(R - L - 0.1, 0.0015, 0.002, matStitch);
        stitch.position.set(cx, -0.226, -0.586); cabin.add(stitch);
      } else {                   // ordinary car: one thin satin trim line
        const line = box(R - L - 0.16, 0.006, 0.004, matTrim);
        line.position.set(cx, -0.274, -0.563); cabin.add(line);
      }
      if (!isFlagship) {
        // Slim full-width air vents.
        for (const [x0, x1] of [[L + 0.04, L + 0.20], [cx - 0.2, cx + 0.2], [R - 0.2, R - 0.05]]) {
          const v = box(x1 - x0, 0.022, 0.03, matVent); v.position.set((x0 + x1) / 2, -0.247, -0.575); v.rotation.x = -0.2; cabin.add(v);
          for (let k = 1; k < 3; k++) { const fin = box(x1 - x0, 0.0025, 0.026, matSatin); fin.position.set((x0 + x1) / 2, -0.247 - 0.011 + k * 0.0073, -0.573); cabin.add(fin); }
        }
      }
      // Centre console rising into the dash (gear selector stalk lives on the column).
      const console = profile([[-0.66, -0.42], [-0.46, -0.50], [-0.20, -0.56], [-0.20, -0.80], [-0.66, -0.80]], 0.26, cx, isFlagship ? matBlackGloss : matDashSoft);
      cabin.add(console);
      if (isFlagship) {
        for (const [sgn, m] of [[-1, matLedCyan], [1, matLedViolet]]) {
          const rail = beam([cx + sgn * 0.132, -0.42, -0.64], [cx + sgn * 0.132, -0.555, -0.20], 0.006, 0.006, m);
          cabin.add(rail);
        }
      }
      // Driver door top + window line on the left.
      const door = profile([[-0.95, -0.30], [-0.55, -0.31], [0.30, -0.33], [0.30, -0.75], [-0.95, -0.75]], 0.10, L - 0.05, matDashSoft);
      cabin.add(door);
      if (isFlagship) {
        const doorLedTop = box(0.006, 0.006, 1.15, matLedViolet); doorLedTop.position.set(L + 0.004, -0.325, -0.34); cabin.add(doorLedTop);
        const doorLedLow = box(0.005, 0.005, 0.85, matLedCyan); doorLedLow.position.set(L + 0.004, -0.43, -0.28); cabin.add(doorLedLow);
      }
      // Glossy black windscreen-base trim and speaker grille.
      const grille = box(0.30, 0.002, 0.07, matSatin); grille.position.set(cx + 0.38, -0.176, -0.95); cabin.add(grille);
      for (let k = 0; k < 9; k++) {   // defroster slots along the windscreen base
        const slot = box(0.14, 0.002, 0.008, matVent); slot.position.set(cx - 0.62 + k * 0.155, -0.174, -1.0); cabin.add(slot);
      }
    }

    if (trim === 'standard') buildStandardInstruments(cx);
    else if (sport) buildSportInstruments(cx);
    else if (isSuperTruck) {
      // Super Truck: single large floating horizontal center touchscreen (no cluster behind wheel)
      const infoW = 0.42, infoH = 0.235;
      const infoGroup = new THREE.Group();
      infoGroup.position.set(cx + 0.02, -0.165, -0.62);
      infoGroup.rotation.set(-0.08, -0.12, 0, 'YXZ');
      infoGroup.add(slab(infoW + 0.018, infoH + 0.018, 0.022, 0.008, matBlackGloss, 0.003));
      const inScreen = new THREE.Mesh(new THREE.PlaneGeometry(infoW, infoH), matInfo); inScreen.position.z = 0.0035; infoGroup.add(inScreen);
      const inGlass = new THREE.Mesh(new THREE.PlaneGeometry(infoW + 0.014, infoH + 0.014), matGlass); inGlass.position.z = 0.0045; infoGroup.add(inGlass);
      cabin.add(infoGroup);
    } else if (isFlagship) {
      // Flagship Limited Supercars: Seamless Floating Panoramic Curved Dual-Screen (Example 2 hero feature)
      const dispY = -0.132, dispZ = -0.69, dispH = 0.126, clW = 0.31, infoW = 0.32;
      const pano = new THREE.Group();
      pano.position.set(0.155, dispY, dispZ);
      pano.rotation.set(-0.12, -0.07, 0, 'YXZ');
      // Continuous gloss-black floating glass housing spanning both displays with zero gap
      pano.add(slab(clW + infoW + 0.028, dispH + 0.020, 0.024, 0.014, matBlackGloss, 0.004));
      // Subtle neon top accent line spanning the panoramic glass
      const topBarL = box(clW + 0.004, 0.0035, 0.004, matLedCyan); topBarL.position.set(-infoW * 0.5, dispH * 0.5 + 0.008, 0.006); pano.add(topBarL);
      const topBarR = box(infoW + 0.004, 0.0035, 0.004, matLedViolet); topBarR.position.set(clW * 0.5, dispH * 0.5 + 0.008, 0.006); pano.add(topBarR);
      // Seamless left cluster + right live navigation map panes
      const clScreen = new THREE.Mesh(new THREE.PlaneGeometry(clW, dispH), matCluster);
      clScreen.position.set(-infoW * 0.5, 0, 0.0048); pano.add(clScreen);
      const inScreen = new THREE.Mesh(new THREE.PlaneGeometry(infoW, dispH), matInfo);
      inScreen.position.set(clW * 0.5, 0, 0.0048); pano.add(inScreen);
      const fullGlass = new THREE.Mesh(new THREE.PlaneGeometry(clW + infoW + 0.020, dispH + 0.014), matGlass);
      fullGlass.position.z = 0.0058; pano.add(fullGlass);
      cabin.add(pano);
      const mount = box(0.24, 0.048, 0.045, matSatin); mount.position.set(0.16, -0.19, -0.73); cabin.add(mount);
    } else {
      // --- School bus dual screens ----
      const dispY = -0.255, dispZ = -0.76, dispH = 0.12, clW = 0.40;
      const clusterGroup = new THREE.Group();
      clusterGroup.position.set(0, dispY, dispZ); clusterGroup.rotation.x = -0.35;
      clusterGroup.add(slab(clW + 0.02, dispH + 0.016, 0.03, 0.012, matBlackGloss, 0.004));
      const clScreen = new THREE.Mesh(new THREE.PlaneGeometry(clW, dispH), matCluster); clScreen.position.z = 0.0045; clusterGroup.add(clScreen);
      const clGlass = new THREE.Mesh(new THREE.PlaneGeometry(clW + 0.016, dispH + 0.012), matGlass); clGlass.position.z = 0.0055; clusterGroup.add(clGlass);
      cabin.add(clusterGroup);

      const infoW = 0.30, infoH = 0.17;
      const infoGroup = new THREE.Group();
      infoGroup.position.set(0.52, -0.20, dispZ + 0.02);
      infoGroup.rotation.set(-0.25, -0.30, 0, 'YXZ');
      infoGroup.add(slab(infoW + 0.02, infoH + 0.016, 0.03, 0.012, matBlackGloss, 0.004));
      const inScreen = new THREE.Mesh(new THREE.PlaneGeometry(infoW, infoH), matInfo); inScreen.position.z = 0.0045; infoGroup.add(inScreen);
      const inGlass = new THREE.Mesh(new THREE.PlaneGeometry(infoW + 0.016, infoH + 0.012), matGlass); inGlass.position.z = 0.0055; infoGroup.add(inGlass);
      cabin.add(infoGroup);
    }

    // --- Steering column + wheel --------------------------------------------------------------
    const wc = isBus ? [0, -0.44, -0.50] : sport ? [0, -0.345, -0.48] : trim === 'standard' ? [0, -0.362, -0.50] : [0, -0.335, -0.50];
    const tilt = isBus ? -1.0 : -0.38;
    const rimR = isBus ? 0.22 : sport ? 0.172 : trim === 'standard' ? 0.186 : 0.183, rimT = isBus ? 0.019 : sport ? 0.019 : 0.0175;
    const colLen = isBus ? 0.34 : 0.20;
    const colGeo = new THREE.CylinderGeometry(0.035, 0.05, colLen, 16); colGeo.rotateX(Math.PI / 2);
    const column = new THREE.Mesh(colGeo, matDash);
    // Rim top leans away from the driver (face looks up at the driver); column runs forward-down.
    const away = new THREE.Vector3(0, Math.sin(tilt), -Math.cos(tilt)).normalize();
    column.position.set(...wc).addScaledVector(away, colLen / 2 + 0.02);
    column.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), away);
    cabin.add(column);
    // Column stalks (indicator / wiper / gear selector; omitted on minimalist Super Truck).
    if (!isSuperTruck) {
      for (const [sgn, len] of [[-1, 0.13], [1, 0.12], [1, 0.09]]) {
        const s = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.008, len, 8), matSatin);
        s.rotation.z = sgn * (Math.PI / 2 - 0.25);
        s.position.set(sgn * (0.05 + len / 2), 0, 0).add(new THREE.Vector3(...wc)).addScaledVector(away, 0.07);
        if (len === 0.09) s.position.y -= 0.03;
        cabin.add(s);
      }
    }

    buildWheel(wc, tilt, rimR, rimT);

    // --- A-pillars, headliner, sun visors -----------------------------------------------------
    const roofY = isBus ? 0.42 : sport ? 0.242 : isSuperTruck ? 0.30 : 0.275, roofZ = isBus ? -0.75 : sport ? -0.42 : -0.44;
    const baseY = isBus ? -0.36 : -0.18, baseZ = isBus ? -1.30 : isSuperTruck ? -1.22 : -1.06;
    for (const [x0, x1] of [[L + 0.02, L + 0.10], [R - 0.02, R - 0.10]]) {
      const p = beam([x0, baseY, baseZ], [x1, roofY, roofZ], isBus ? 0.09 : 0.075, 0.06, matPillar);
      cabin.add(p);
      if (isSuperTruck) {   // rear door-frame mullion forming the signature triangular quarter window
        cabin.add(beam([x0, baseY - 0.07, -0.62], [x1, roofY, roofZ], 0.036, 0.04, matBlackGloss));
      }
      // pillar trim edge facing the glass
      const edge = beam([x0 + (x0 < cx ? 0.035 : -0.035), baseY, baseZ - 0.02], [x1 + (x0 < cx ? 0.035 : -0.035), roofY, roofZ - 0.02], 0.01, 0.03, matRubber);
      cabin.add(edge);
    }
    const headliner = profile([[roofZ - 0.02, roofY - 0.02], [roofZ + 0.08, roofY + 0.005], [0.4, roofY + 0.06], [0.4, roofY + 0.12], [roofZ - 0.02, roofY + 0.06]], R - L, cx, matHeadliner, false);
    cabin.add(headliner);
    for (const vx of [isBus ? 0.0 : -0.02, isBus ? 1.05 : 0.72]) {   // folded sun visors
      const v = slab(isBus ? 0.55 : 0.34, 0.018, 0.13, 0.01, matHeadliner, 0.004);
      v.rotation.x = Math.PI / 2 - 0.08; v.position.set(vx, roofY + 0.005, roofZ + 0.2); cabin.add(v);
    }

    // --- Rear-view mirror (frameless, live) and exterior side mirrors (live) -------------------
    const rearW = isBus ? 0.34 : 0.23, rearH = isBus ? 0.07 : 0.062;
    const rearPos = [isBus ? 0.75 : cx + 0.02, roofY - (isBus ? 0.12 : 0.095), roofZ - 0.02];
    const rearStalk = beam([rearPos[0], roofY - 0.01, roofZ - 0.03], [rearPos[0], rearPos[1] + 0.02, rearPos[2] - 0.01], 0.018, 0.018, matBlackGloss);
    cabin.add(rearStalk);
    const rearCam = isBus ? [cx, 0.75, 9.8] : [cx, Math.max(0.05, (spec.h || 1.45) - eyeY), (spec.len || 4.6) * 0.5 + 0.2];
    mirrorAssembly(cabin, { w: rearW, h: rearH, pos: rearPos, rotY: isBus ? -0.35 : -0.42, rotX: 0.22, camPos: rearCam, camYaw: 0, fov: 22, rear: !isBus, res: [256, 72] });

    const sideY = isBus ? -0.05 : -0.12, sideZ = isBus ? -1.0 : -0.86;
    for (const sgn of [-1, 1]) {
      const sx = sgn < 0 ? L - (isBus ? 0.30 : 0.13) : R + (isBus ? 0.30 : 0.13);
      const sw = isBus ? 0.22 : 0.17, sh = isBus ? 0.30 : 0.10;
      const housing = slab(sw + 0.03, sh + 0.03, 0.08, 0.03, isBus ? matBlackGloss : matPaint, 0.01);
      housing.position.z = -0.01;
      mirrorAssembly(cabin, {
        w: sw, h: sh, pos: [sx, sideY, sideZ], rotY: sgn * -0.42, camPos: [sx + sgn * 0.12, sideY + (isBus ? 0 : 0.02), sideZ + 0.1], camYaw: sgn * 0.20, fov: isBus ? 34 : 24,
        housing, res: isBus ? [96, 128] : [160, 96],
      });
    }

    if (isBus) {
      // Transit switch console to the right of the wheel: door / kneel / PA / hazard.
      const consoleBox = slab(0.34, 0.16, 0.06, 0.02, matDash, 0.006);
      consoleBox.position.set(0.40, -0.36, -0.66); consoleBox.rotation.x = -0.9; cabin.add(consoleBox);
      [0x6f9a83, 0x7590a8, 0xa86e66, 0xb39a6a, 0x7d8388, 0x7d8388].forEach((col, idx) => {
        const b = slab(0.026, 0.018, 0.006, 0.004, new THREE.MeshBasicMaterial({ color: col }), 0.002);
        b.position.set(0.33 + (idx % 3) * 0.04, -0.34 - Math.floor(idx / 3) * 0.03, -0.63); b.rotation.x = -0.9; cabin.add(b);
      });
    }

    // --- Windscreen: top shade band + rain drops (+ wipers) ------------------------------------
    const wsW = R - L + 0.1, wsTopY = roofY - 0.01, wsTopZ = roofZ - 0.04;
    const wsH = Math.hypot(wsTopY - baseY, wsTopZ - baseZ);
    const wsMid = [cx, (wsTopY + baseY) / 2, (wsTopZ + baseZ) / 2];
    const shade = canvasTexture(8, 128);
    const sg = shade.ctx.createLinearGradient(0, 0, 0, 128);
    sg.addColorStop(0, 'rgba(70,96,110,0.55)'); sg.addColorStop(0.18, 'rgba(70,96,110,0.18)'); sg.addColorStop(0.32, 'rgba(70,96,110,0.0)'); sg.addColorStop(1, 'rgba(255,255,255,0.03)');
    shade.ctx.fillStyle = sg; shade.ctx.fillRect(0, 0, 8, 128); shade.tex.needsUpdate = true;
    const shadeMesh = new THREE.Mesh(new THREE.PlaneGeometry(wsW, wsH), new THREE.MeshBasicMaterial({ map: shade.tex, transparent: true, depthWrite: false, toneMapped: false }));
    shadeMesh.position.set(...wsMid); shadeMesh.rotation.x = Math.atan2(wsTopZ - baseZ, wsTopY - baseY);
    shadeMesh.renderOrder = 3; cabin.add(shadeMesh);

    rain = canvasTexture(512, 256);
    rainMesh = new THREE.Mesh(new THREE.PlaneGeometry(wsW * 0.98, wsH * 0.98), new THREE.MeshBasicMaterial({ map: rain.tex, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    rainMesh.position.set(wsMid[0], wsMid[1], wsMid[2] - 0.003); rainMesh.rotation.x = shadeMesh.rotation.x; rainMesh.renderOrder = 3; rainMesh.visible = false;
    cabin.add(rainMesh);

    const wiperRoots = isBus ? [[cx - 0.85, 1], [cx + 0.85, -1]] : [[cx - 0.62, 1], [cx - 0.02, 1]];
    for (const [wx, dir] of wiperRoots) {
      const piv = new THREE.Group();
      piv.position.set(wx, baseY + 0.015, baseZ + 0.02);
      piv.rotation.x = shadeMesh.rotation.x;   // sweep in the glass plane
      const armLen = isBus ? 0.95 : 0.58;
      const arm = box(armLen, 0.012, 0.014, matRubber); arm.position.set(dir * armLen * 0.5, 0, 0.012); piv.add(arm);
      const blade = box(armLen * 0.78, 0.008, 0.02, matRubber); blade.position.set(dir * armLen * 0.6, 0, 0.004); piv.add(blade);
      cabin.add(piv);   // parked flat along the screen base, sweeping up the glass
      wipers.push({ piv, dir });
    }

    // --- Head-up display (virtual image ~2.4 m ahead, always on top) ---------------------------
    if (trim === 'modern') {
      hud = canvasTexture(256, 96);
      hudMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.50, 0.19), new THREE.MeshBasicMaterial({ map: hud.tex, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
      hudMesh.position.set(0.02, -0.19, -2.6); hudMesh.renderOrder = 10;
      cabin.add(hudMesh);
    }
  }

  // ============================================================================================
  // Steering wheels: squircle (super-truck), twin-spoke sport (flagship modern), D-shaped/flat (sports), round (ordinary car, bus).
  function buildWheel(wc, tilt, rimR, rimT) {
    wheelPivot = new THREE.Group();
    wheelPivot.position.set(...wc);
    wheelPivot.rotation.x = tilt;
    cabin.add(wheelPivot);
    const wheel = new THREE.Group(); wheelPivot.add(wheel);
    const rimPts = [];
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      let x, y;
      if (isSuperTruck) {
        const ca = Math.cos(a), sa = Math.sin(a);
        x = Math.sign(ca) * Math.pow(Math.abs(ca), 2 / 4.2) * (rimR * 1.06);
        y = Math.sign(sa) * Math.pow(Math.abs(sa), 2 / 4.2) * (rimR * 0.78);
      } else {
        x = Math.cos(a) * rimR; y = Math.sin(a) * rimR;
        const flatBottom = isFlagship || sport, flatTop = sport;
        if (flatBottom && y < -rimR * 0.80) { y = -rimR * 0.80 - (y + rimR * 0.80) * 0.12; x *= 1.04; }
        if (flatTop && y > rimR * 0.88) { y = rimR * 0.88 + (y - rimR * 0.88) * 0.15; x *= 1.03; }
      }
      rimPts.push([x, y, 0]);
    }
    wheel.add(tube(rimPts, rimT, matLeather, true, 120));
    if (isSuperTruck) {
      // Minimalist trapezoidal matte-black center hub + silver lower trim + thumb pods
      const pad = slab(0.13, 0.105, 0.028, 0.016, matDash, 0.005); pad.position.set(0, -0.005, 0.026); wheel.add(pad);
      const low = slab(0.082, 0.016, 0.018, 0.005, matTrim, 0.003); low.position.set(0, -rimR * 0.62, 0.008); wheel.add(low);
      for (const sgn of [-1, 1]) {
        const pod = slab(0.056, 0.044, 0.018, 0.008, matBlackGloss, 0.003);
        pod.position.set(sgn * 0.115, 0.005, 0.014); pod.rotation.z = sgn * -0.14; wheel.add(pod);
      }
      return;
    }
    for (const sgn of [-1, 1]) {   // thumb rests
      wheel.add(tube([[sgn * rimR * 0.97, 0.05, 0], [sgn * rimR * 1.0, 0, 0.002], [sgn * rimR * 0.97, -0.05, 0]], rimT * 1.18, matLeather, false, 12));
    }
    if (sport) {
      // Red 12 o'clock band, carbon spokes, suede pad, drive-mode rotary, aluminium paddles.
      const yTop = rimR * 0.885;
      wheel.add(tube([[-0.014, yTop, 0], [0, yTop + 0.0004, 0], [0.014, yTop, 0]], rimT * 1.06, matRed, false, 6));
      for (const sgn of [-1, 1]) {
        const spoke = slab(rimR * 0.66, 0.046, 0.016, 0.01, matCarbon, 0.003);
        spoke.position.set(sgn * rimR * 0.56, -0.01, 0.004); spoke.rotation.z = sgn * -0.06; wheel.add(spoke);
        for (let k = 0; k < 2; k++) {
          const btn = slab(0.014, 0.011, 0.003, 0.003, matBlackGloss, 0.001);
          btn.position.set(sgn * (rimR * 0.42 + k * 0.02), 0.0, 0.024); wheel.add(btn);
        }
        const paddle = slab(0.045, 0.075, 0.004, 0.012, matTrim, 0.002);
        paddle.position.set(sgn * 0.115, 0.03, -0.035); paddle.rotation.z = sgn * -0.35; wheel.add(paddle);
      }
      const low = slab(0.03, rimR * 0.62, 0.016, 0.008, matCarbon, 0.003); low.position.set(0, -rimR * 0.52, 0.0); wheel.add(low);
      const pad = slab(0.10, 0.078, 0.024, 0.025, matLeather, 0.007); pad.position.set(0, -0.008, 0.032); wheel.add(pad);
      const rotGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.012, 20); rotGeo.rotateX(Math.PI / 2);
      const rot = new THREE.Mesh(rotGeo, matRed); rot.position.set(rimR * 0.36, -0.045, 0.022); wheel.add(rot);
      return;
    }
    if (trim === 'standard') {
      // Classic three-spoke wheel: plastic spokes and a large pad with a chrome emblem.
      for (const sgn of [-1, 1]) {
        const spoke = slab(rimR * 0.64, 0.05, 0.018, 0.012, matDash, 0.004);
        spoke.position.set(sgn * rimR * 0.56, -0.02, 0.004); spoke.rotation.z = sgn * -0.12; wheel.add(spoke);
        for (let k = 0; k < 2; k++) {
          const btn = slab(0.016, 0.012, 0.003, 0.003, matSatin, 0.001);
          btn.position.set(sgn * (rimR * 0.44 + k * 0.022), -0.022, 0.028); wheel.add(btn);
        }
      }
      const low = slab(0.06, rimR * 0.6, 0.018, 0.014, matDash, 0.004); low.position.set(0, -rimR * 0.55, 0.0); wheel.add(low);
      const pad = slab(0.135, 0.105, 0.03, 0.04, matDash, 0.01); pad.position.set(0, -0.015, 0.036); wheel.add(pad);
      const emblem = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.0025, 8, 24), matChrome); emblem.position.set(0, -0.008, 0.05); wheel.add(emblem);
      return;
    }
    if (isFlagship) {
      // Flagship supercar: glowing cyan 12-o'clock marker, brushed silver twin horizontal spokes, metallic paddles
      wheel.add(tube([[-0.012, rimR, 0], [0, rimR + 0.001, 0], [0.012, rimR, 0]], rimT * 1.08, matLedCyan, false, 6));
      for (const sgn of [-1, 1]) {
        const spTop = slab(rimR * 0.60, 0.013, 0.014, 0.005, matTrim, 0.002);
        spTop.position.set(sgn * rimR * 0.54, 0.013, 0.004); wheel.add(spTop);
        const spBot = slab(rimR * 0.60, 0.013, 0.014, 0.005, matTrim, 0.002);
        spBot.position.set(sgn * rimR * 0.54, -0.016, 0.004); wheel.add(spBot);
        const paddle = slab(0.040, 0.072, 0.004, 0.010, matTrim, 0.002);
        paddle.position.set(sgn * 0.115, 0.025, -0.032); paddle.rotation.z = sgn * -0.32; wheel.add(paddle);
        wheel.add(beam([sgn * 0.024, -0.048, 0.0], [sgn * 0.042, -rimR * 0.78, -0.004], 0.013, 0.012, matTrim));
      }
      const hubGeo = new THREE.CylinderGeometry(0.052, 0.056, 0.030, 26); hubGeo.rotateX(Math.PI / 2);
      const hub = new THREE.Mesh(hubGeo, matLeather); hub.position.set(0, -0.006, 0.020); wheel.add(hub);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.0032, 8, 28), matTrim); ring.position.set(0, -0.006, 0.036); wheel.add(ring);
      return;
    }
    // Bus: satin side spokes with button pads, slim lower double spoke.
    for (const sgn of [-1, 1]) {
      const spoke = slab(rimR * 0.62, isBus ? 0.04 : 0.05, 0.018, 0.012, matDash, 0.004);
      spoke.position.set(sgn * rimR * 0.55, -0.012, 0.004); spoke.rotation.z = sgn * -0.08; wheel.add(spoke);
      const insert = slab(rimR * 0.36, 0.028, 0.004, 0.008, matSatin, 0.002);
      insert.position.set(sgn * rimR * 0.52, -0.012, 0.026); wheel.add(insert);
      for (let k = 0; k < 3; k++) {
        const btn = slab(0.013, 0.010, 0.003, 0.003, matBlackGloss, 0.001);
        btn.position.set(sgn * (rimR * 0.40 + k * 0.018), -0.012, 0.031); wheel.add(btn);
      }
      const tr = box(rimR * 0.5, 0.003, 0.003, matTrim);
      tr.position.set(sgn * rimR * 0.55, -0.04, 0.02); wheel.add(tr);
      wheel.add(beam([sgn * 0.022, -0.05, 0.0], [sgn * 0.045, -rimR * 0.78, -0.004], 0.014, 0.012, matSatin));
    }
    const pad = slab(isBus ? 0.15 : 0.12, isBus ? 0.11 : 0.095, 0.025, 0.035, matLeather, 0.008);
    pad.position.set(0, -0.012, 0.034); wheel.add(pad);
    const emblem = new THREE.Mesh(new THREE.TorusGeometry(0.0115, 0.0018, 8, 24), matTrim);
    emblem.position.set(0, -0.005, 0.044); wheel.add(emblem);
  }

  // Ordinary car: binnacle over two needle dials with a small info display between them, a small
  // centre screen set into the dash, climate knobs and a hazard button below it.
  function buildStandardInstruments(cx) {
    cabin.add(profile([[-0.80, -0.19], [-0.79, -0.083], [-0.70, -0.058], [-0.635, -0.062], [-0.615, -0.073], [-0.63, -0.080], [-0.70, -0.079], [-0.77, -0.19]], 0.37, 0, matDash));
    const face = new THREE.Group(); face.position.set(0, -0.143, -0.715); face.rotation.x = -0.12;
    const back = box(0.35, 0.12, 0.01, matVent); back.position.z = -0.008; face.add(back);
    face.add(new THREE.Mesh(new THREE.PlaneGeometry(0.33, 0.103), matCluster));
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.33, 0.103), matGlass); glass.position.z = 0.006; face.add(glass);
    for (const x of [-0.105, 0.105]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.0022, 8, 40), matChrome); ring.position.set(x, 0, 0.002); face.add(ring);
    }
    cabin.add(face);
    centreScreen(cx - 0.03, 0.17, 0.106);
    // climate knobs + hazard
    for (const dx of [-0.075, 0.075]) {
      const kg = new THREE.CylinderGeometry(0.019, 0.02, 0.022, 24); kg.rotateX(Math.PI / 2 - 0.35);
      const knob = new THREE.Mesh(kg, matSatin); knob.position.set(cx - 0.03 + dx, -0.318, -0.545); cabin.add(knob);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.0018, 6, 28), matChrome); ring.rotation.x = -0.35; ring.position.set(cx - 0.03 + dx, -0.316, -0.535); cabin.add(ring);
    }
    const hz = slab(0.026, 0.018, 0.008, 0.004, matRed, 0.002); hz.rotation.x = -0.35; hz.position.set(cx - 0.03, -0.312, -0.540); cabin.add(hz);
  }

  // Small centre screen set into the dash face (ordinary and sports cars).
  function centreScreen(x, w, h) {
    const g = new THREE.Group(); g.position.set(x, -0.232, -0.553); g.rotation.set(-0.30, -0.30, 0, 'YXZ');
    g.add(slab(w + 0.022, h + 0.02, 0.03, 0.01, matBlackGloss, 0.003));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(w, h), matInfo); scr.position.z = 0.0035; g.add(scr);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.01, h + 0.01), matGlass); gl.position.z = 0.0045; g.add(gl);
    cabin.add(g);
  }

  // Sports car: suede brow with shift lights over a race display, three gauge pods on the dash,
  // small centre screen, toggle switches and a red start button.
  function buildSportInstruments(cx) {
    cabin.add(profile([[-0.80, -0.19], [-0.79, -0.082], [-0.70, -0.057], [-0.635, -0.061], [-0.615, -0.073], [-0.63, -0.080], [-0.70, -0.079], [-0.77, -0.19]], 0.35, 0, matDash));
    const lip = box(0.33, 0.0015, 0.002, matStitch); lip.position.set(0, -0.0735, -0.617); cabin.add(lip);
    const face = new THREE.Group(); face.position.set(0, -0.144, -0.712); face.rotation.x = -0.12;
    const back = box(0.315, 0.117, 0.01, matVent); back.position.z = -0.008; face.add(back);
    face.add(new THREE.Mesh(new THREE.PlaneGeometry(0.295, 0.101), matCluster));
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.295, 0.101), matGlass); glass.position.z = 0.006; face.add(glass);
    cabin.add(face);
    // shift lights on top of the brow
    for (let k = 0; k < 10; k++) {
      const col = k < 4 ? 0x3fd47a : k < 7 ? 0xf2b33d : 0xe8443a;
      const m = new THREE.MeshBasicMaterial({ color: 0x1a1b1d, toneMapped: false });
      const led = box(0.013, 0.006, 0.006, m); led.position.set(-0.081 + k * 0.018, -0.0555, -0.66); cabin.add(led);
      shiftLeds.push({ m, col });
    }
    // three gauge pods (boost / oil temperature / oil pressure) on the dash, angled at the driver
    const pg = new THREE.Group(); pg.position.set(0.24, -0.168, -0.80); pg.rotation.set(-0.28, -0.32, 0, 'YXZ');
    pg.add(slab(0.18, 0.066, 0.05, 0.03, matCarbon, 0.004));
    const pface = new THREE.Mesh(new THREE.PlaneGeometry(0.165, 0.055), matPods); pface.position.z = 0.0045; pg.add(pface);
    for (const dx of [-0.055, 0, 0.055]) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.0265, 0.0025, 8, 32), matBlackGloss); r.position.set(dx, 0, 0.006); pg.add(r);
    }
    cabin.add(pg);
    centreScreen(cx - 0.03, 0.15, 0.094);
    // toggle switches (first one under a red guard) and a start button
    for (let k = 0; k < 5; k++) {
      const x = cx - 0.13 + k * 0.035;
      const base = slab(0.022, 0.03, 0.01, 0.004, matSatin, 0.002); base.rotation.x = -0.35; base.position.set(x, -0.33, -0.545); cabin.add(base);
      const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.004, 0.026, 8), matChrome);
      lever.position.set(x, -0.318, -0.532); lever.rotation.x = 0.6; cabin.add(lever);
      if (k === 0) { const guard = slab(0.026, 0.034, 0.016, 0.004, matRed, 0.002); guard.rotation.x = 0.4; guard.position.set(x, -0.315, -0.535); cabin.add(guard); }
    }
    const sbGeo = new THREE.CylinderGeometry(0.017, 0.019, 0.014, 28); sbGeo.rotateX(Math.PI / 2 - 0.35);
    const sb = new THREE.Mesh(sbGeo, matRed); sb.position.set(cx + 0.1, -0.325, -0.54); cabin.add(sb);
    const sbRing = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.0025, 6, 28), matChrome); sbRing.rotation.x = -0.35; sbRing.position.set(cx + 0.1, -0.324, -0.534); cabin.add(sbRing);
  }

  // ============================================================================================
  // Display drawing
  const FONT = '"PingFang TC","Noto Sans TC","Microsoft JhengHei",system-ui,sans-serif';
  const NUM = '"SF Pro Display","Helvetica Neue",Arial,sans-serif';
  let lastKey = '', mapAt = 0, lastDraw = 0;

  function signBadge(g, x, y, r, limit) {
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = '#f6f4f0'; g.fill();
    g.lineWidth = r * 0.22; g.strokeStyle = '#c8473c'; g.stroke();
    g.fillStyle = '#1b1d20'; g.font = `700 ${Math.round(r * 0.9)}px ${NUM}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(limit), x, y + 1);
  }

  function drawCluster(s) {
    if (isScooter) drawScooterRetro(s);
    else if (trim === 'standard') drawStandardCluster(s);
    else if (sport) { drawSportCluster(s); drawPods(s); }
    else drawModernCluster(s);
    cluster.tex.needsUpdate = true;
  }

  function drawModernCluster(s) {
    const { canvas, ctx: g } = cluster, w = canvas.width, h = canvas.height;
    const over = s.limit && s.kmh > s.limit + 5;
    const fg = '#eef0f2', dim = '#7f8890', accent = '#9fc3c9', warn = '#e0786b';
    g.fillStyle = '#050607'; g.fillRect(0, 0, w, h);
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, s.night ? '#0c1014' : '#11161b'); bg.addColorStop(1, '#050607');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    // Left: power meter arc; right: speed arc (thin, modern).
    const arc = (cx, cy, rad, frac, col, back = '#22282e') => {
      g.lineCap = 'round'; g.lineWidth = 5;
      g.strokeStyle = back; g.beginPath(); g.arc(cx, cy, rad, Math.PI * 0.8, Math.PI * 2.2); g.stroke();
      g.strokeStyle = col; g.beginPath(); g.arc(cx, cy, rad, Math.PI * 0.8, Math.PI * (0.8 + 1.4 * Math.max(0.002, Math.min(1, frac)))); g.stroke();
    };
    const power = Math.max(0, Math.min(1, s.power));
    arc(96, 98, 64, power, '#8fb9a0');
    g.fillStyle = dim; g.font = `500 13px ${NUM}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('POWER', 96, 98); g.fillStyle = fg; g.font = `600 20px ${NUM}`; g.fillText(`${Math.round(power * 100)}%`, 96, 124);
    arc(w - 96, 98, 64, s.kmh / 140, over ? warn : accent);
    g.fillStyle = dim; g.font = `500 13px ${NUM}`; g.fillText('RANGE', w - 96, 98);
    g.fillStyle = fg; g.font = `600 20px ${NUM}`; g.fillText(`${s.range} km`, w - 96, 124);
    // Centre: big speed
    g.fillStyle = over ? warn : fg; g.font = `300 74px ${NUM}`;
    g.fillText(String(s.kmh), w / 2, 78);
    g.fillStyle = dim; g.font = `500 15px ${NUM}`; g.fillText('km/h', w / 2, 120);
    // Gear row
    const gears = ['P', 'R', 'N', 'D'];
    gears.forEach((gr, i) => {
      g.fillStyle = gr === s.gear ? fg : '#3c444c';
      g.font = `${gr === s.gear ? 700 : 500} 17px ${NUM}`;
      g.fillText(gr, w / 2 - 36 + i * 24, 152);
    });
    // Top row: clock, outside temp, assistance icons, speed limit
    g.fillStyle = dim; g.font = `500 14px ${NUM}`; g.textAlign = 'left'; g.fillText(s.clock, 14, 16);
    g.textAlign = 'right'; g.fillText(s.temp, w - 14, 16);
    if (s.limit) signBadge(g, w / 2 + 92, 46, 17, s.limit);
    // lane-keeping icon
    g.lineWidth = 2.5; g.strokeStyle = s.laneKeep ? '#8fb9a0' : '#3c444c';
    g.beginPath(); g.moveTo(w / 2 - 104, 58); g.lineTo(w / 2 - 98, 32); g.moveTo(w / 2 - 80, 58); g.lineTo(w / 2 - 86, 32); g.stroke();
    if (s.autopilot) {
      g.strokeStyle = accent; g.lineWidth = 2.5; g.beginPath(); g.arc(w / 2 - 92, 76, 9, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.moveTo(w / 2 - 101, 76); g.lineTo(w / 2 - 83, 76); g.moveTo(w / 2 - 92, 76); g.lineTo(w / 2 - 92, 85); g.stroke();
    }
    // Road name strip
    g.textAlign = 'center'; g.fillStyle = '#aab3ba'; g.font = `500 15px ${FONT}`;
    g.fillText((s.roadName || '').slice(0, 14), w / 2, 16);
  }

  // --- Analogue dial (needle, ticks, numerals, red zone) ------------------------------------------
  const A0 = Math.PI * 0.75, SWEEP = Math.PI * 1.5;
  function dial(g, x, y, r, { value, min = 0, max, minor, major, every = 1, red = null, label = '', unit = '', night, face = 'dark', fontScale = 1, needle = '#e8653e', fmt = v => String(v) }) {
    const light = face === 'cream';
    const ink = light ? '#1d1c1a' : night ? '#f2dfc2' : '#eceff1';
    const grd = g.createRadialGradient(x, y - r * 0.3, r * 0.1, x, y, r);
    if (light) { grd.addColorStop(0, '#f6efdf'); grd.addColorStop(1, '#e3d8c0'); } else { grd.addColorStop(0, '#202326'); grd.addColorStop(1, '#0a0b0c'); }
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    const ang = v => A0 + SWEEP * (Math.max(min, Math.min(max, v)) - min) / (max - min);
    if (red != null) { g.strokeStyle = '#c8412f'; g.lineWidth = r * 0.07; g.beginPath(); g.arc(x, y, r * 0.86, ang(red), ang(max)); g.stroke(); }
    g.strokeStyle = ink; g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `600 ${Math.round(r * 0.19 * fontScale)}px ${NUM}`;
    let n = 0;
    for (let v = min; v <= max + 1e-6; v += minor) {
      const a = ang(v), isMajor = Math.abs(((v - min) / major) - Math.round((v - min) / major)) < 1e-6;
      const r0 = isMajor ? r * 0.78 : r * 0.84;
      g.lineWidth = isMajor ? r * 0.035 : r * 0.016;
      g.beginPath(); g.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); g.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92); g.stroke();
      if (isMajor && (n++ % every === 0)) g.fillText(fmt(Math.round(v * 10) / 10), x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62);
    }
    g.fillStyle = light ? '#5b554c' : '#8c959d'; g.font = `500 ${Math.round(r * 0.13 * fontScale)}px ${NUM}`;
    if (label) g.fillText(label, x, y + r * 0.36);
    if (unit) g.fillText(unit, x, y + r * 0.55);
    // needle
    const a = ang(value);
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = needle; g.beginPath(); g.moveTo(-r * 0.12, -r * 0.03); g.lineTo(r * 0.86, -r * 0.008); g.lineTo(r * 0.86, r * 0.008); g.lineTo(-r * 0.12, r * 0.03); g.closePath(); g.fill();
    g.restore();
    g.fillStyle = light ? '#2a2723' : '#25282b'; g.beginPath(); g.arc(x, y, r * 0.1, 0, Math.PI * 2); g.fill();
    g.strokeStyle = light ? '#8d8576' : '#55595e'; g.lineWidth = r * 0.02; g.stroke();
  }

  // Ordinary car: tachometer (power meter on the EV) | small info display | speedometer.
  function drawStandardCluster(s) {
    const { canvas, ctx: g } = cluster, w = canvas.width, h = canvas.height;
    g.fillStyle = '#060708'; g.fillRect(0, 0, w, h);
    const night = s.night;
    if (isEV) dial(g, 93, 80, 70, { value: s.power * 100, min: -20, max: 100, minor: 10, major: 20, label: 'POWER', unit: '%', night, red: null, fmt: v => v < 0 ? 'CHG' : String(v) });
    else dial(g, 93, 80, 70, { value: eng.rpm / 1000, max: 8, minor: 0.5, major: 1, red: 6.5, label: '×1000', unit: 'r/min', night });
    dial(g, 419, 80, 70, { value: s.kmh, max: 180, minor: 10, major: 20, every: 1, label: '', unit: 'km/h', night, fontScale: 0.9 });
    // centre info display (MID)
    const mx = 178, my = 16, mw = 156, mh = 128;
    g.fillStyle = night ? '#0d1216' : '#10171c'; g.beginPath(); g.roundRect(mx, my, mw, mh, 8); g.fill();
    g.strokeStyle = '#2a3238'; g.lineWidth = 2; g.stroke();
    const ink = night ? '#f0dcc0' : '#dfe6ea', dim = '#7d8a93';
    g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = dim; g.font = `500 13px ${NUM}`;
    g.fillText(s.clock, mx + 10, my + 15); g.textAlign = 'right'; g.fillText(s.temp, mx + mw - 10, my + 15);
    g.textAlign = 'center'; g.fillStyle = ink; g.font = `600 40px ${NUM}`;
    const gearTxt = s.gear === 'D' && !isEV ? `D${eng.gear}` : s.gear;
    g.fillText(gearTxt, mx + mw / 2 - 30, my + 56);
    g.font = `500 26px ${NUM}`; g.fillText(String(s.kmh), mx + mw / 2 + 40, my + 52);
    g.fillStyle = dim; g.font = `500 11px ${NUM}`; g.fillText('km/h', mx + mw / 2 + 40, my + 72);
    g.fillStyle = ink; g.font = `500 13px ${FONT}`; g.fillText((s.roadName || '').slice(0, 9), mx + mw / 2, my + 96);
    g.fillStyle = dim; g.font = `500 12px ${NUM}`; g.fillText(`ODO ${String(odo.km | 0).padStart(6, '0')} km`, mx + mw / 2, my + 116);
    // warning / status lamps
    if (s.limit) signBadge(g, mx + mw - 16, my + 52, 13, s.limit);
    g.fillStyle = s.laneKeep ? '#6fbf8a' : '#2d3439'; g.font = `700 12px ${NUM}`; g.fillText('LKA', mx + 22, my + 96);
    if (s.autopilot) { g.fillStyle = '#7fb6d9'; g.fillText('ACC', mx + mw - 22, my + 96); }
  }

  // Sports car: segmented rev arc with gear in the middle, digital speed, temperatures, G-meter.
  function drawSportCluster(s) {
    const { canvas, ctx: g } = cluster, w = canvas.width, h = canvas.height;
    g.fillStyle = '#030304'; g.fillRect(0, 0, w, h);
    const cx = 256, cy = 122, R = 96, a0 = Math.PI * 0.85, sw = Math.PI * 1.3, segs = 45;
    const frac = Math.min(1, eng.rpm / 9000);
    for (let i = 0; i < segs; i++) {
      const t = i / segs, rpm = t * 9000, a = a0 + sw * t, a1 = a0 + sw * (t + 0.8 / segs);
      const lit = t < frac;
      g.strokeStyle = !lit ? '#1b1c1f' : rpm >= 7200 ? '#e8443a' : rpm >= 6200 ? '#f2b33d' : '#e8eaec';
      g.lineWidth = 14; g.beginPath(); g.arc(cx, cy, R, a, a1); g.stroke();
    }
    g.fillStyle = '#7b8389'; g.font = `600 13px ${NUM}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let k = 0; k <= 9; k++) { const a = a0 + sw * k / 9; g.fillStyle = k >= 8 ? '#e8443a' : '#7b8389'; g.fillText(String(k), cx + Math.cos(a) * (R - 22), cy + Math.sin(a) * (R - 22)); }
    const gearTxt = s.gear === 'D' ? String(eng.gear) : s.gear;
    g.fillStyle = eng.rpm > 7600 ? '#e8443a' : '#f4f5f6'; g.font = `700 66px ${NUM}`; g.fillText(gearTxt, cx, cy - 18);
    g.fillStyle = '#f4f5f6'; g.font = `600 26px ${NUM}`; g.fillText(String(s.kmh), cx, cy + 30);
    g.fillStyle = '#7b8389'; g.font = `500 11px ${NUM}`; g.fillText('km/h', cx, cy + 50);
    // left: temperatures + drive mode
    g.textAlign = 'left';
    const bar = (y, label, v) => {
      g.fillStyle = '#7b8389'; g.font = `600 12px ${NUM}`; g.fillText(label, 14, y);
      g.fillStyle = '#1b1c1f'; g.fillRect(14, y + 10, 110, 7);
      g.fillStyle = v > 0.85 ? '#e8443a' : '#d8dadc'; g.fillRect(14, y + 10, 110 * v, 7);
    };
    bar(40, `WATER ${Math.round(eng.waterT)}°C`, (eng.waterT - 40) / 90);
    bar(80, `OIL ${Math.round(eng.oilT)}°C`, (eng.oilT - 40) / 110);
    g.fillStyle = '#c8412f'; g.font = `800 20px ${NUM}`; g.fillText('SPORT+', 14, 140);
    g.fillStyle = '#7b8389'; g.font = `500 12px ${NUM}`; g.fillText(s.clock, 14, 14);
    // right: G-meter
    const gx = 430, gy = 92, gr = 40;
    g.strokeStyle = '#2a2c30'; g.lineWidth = 2;
    g.beginPath(); g.arc(gx, gy, gr, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(gx, gy, gr / 2, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(gx - gr, gy); g.lineTo(gx + gr, gy); g.moveTo(gx, gy - gr); g.lineTo(gx, gy + gr); g.stroke();
    const gxv = Math.max(-1, Math.min(1, (s.lateral || 0) / 9.8)), gyv = Math.max(-1, Math.min(1, (s.accel || 0) / 9.8));
    g.fillStyle = '#e8443a'; g.beginPath(); g.arc(gx + gxv * gr, gy - gyv * gr, 5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#d8dadc'; g.font = `600 13px ${NUM}`; g.textAlign = 'center';
    g.fillText(`${Math.hypot(gxv, gyv).toFixed(2)} G`, gx, gy + gr + 16);
    if (s.limit) signBadge(g, w - 22, 22, 14, s.limit);
  }

  function drawPods(s) {
    if (!pods) return;
    const { canvas, ctx: g } = pods;
    g.fillStyle = '#060607'; g.fillRect(0, 0, canvas.width, canvas.height);
    const boost = -0.7 + Math.max(0, Math.min(1, s.power)) * 2.2 + (eng.rpm - 2000) / 20000;
    dial(g, 64, 64, 58, { value: boost, min: -1, max: 2, minor: 0.25, major: 1, label: 'BOOST', unit: 'bar', night: s.night, needle: '#e8443a', fontScale: 1.25 });
    dial(g, 192, 64, 58, { value: eng.oilT, min: 50, max: 150, minor: 10, major: 50, red: 130, label: 'OIL', unit: '°C', night: s.night, needle: '#e8443a', fontScale: 1.25 });
    dial(g, 320, 64, 58, { value: 1 + eng.rpm / 1400, max: 8, minor: 1, major: 2, label: 'OIL P', unit: 'bar', night: s.night, needle: '#e8443a', fontScale: 1.25 });
    pods.tex.needsUpdate = true;
  }

  // --- Scooter clusters ----------------------------------------------------------------------
  function drawScooterRetro(s) {
    const { canvas, ctx: g } = cluster, w = canvas.width, h = canvas.height, r = w / 2;
    g.fillStyle = '#d9d2c1'; g.fillRect(0, 0, w, h);
    dial(g, r, r, r - 4, { value: s.kmh, max: 120, minor: 5, major: 20, label: '', unit: 'km/h', night: s.night, face: 'cream', needle: '#1d1c1a', fontScale: 1.1 });
    // odometer drum
    const digits = String(odo.km | 0).padStart(5, '0');
    for (let i = 0; i < 5; i++) {
      g.fillStyle = '#1d1c1a'; g.fillRect(r - 50 + i * 20, r + 26, 18, 24);
      g.fillStyle = '#efe6d2'; g.font = `600 17px ${NUM}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(digits[i], r - 41 + i * 20, r + 39);
    }
    // red needle tip over the black needle
    const a = A0 + SWEEP * Math.min(1, s.kmh / 120);
    g.strokeStyle = '#b8322a'; g.lineWidth = 4; g.beginPath(); g.moveTo(r + Math.cos(a) * (r * 0.62), r + Math.sin(a) * (r * 0.62)); g.lineTo(r + Math.cos(a) * (r * 0.84), r + Math.sin(a) * (r * 0.84)); g.stroke();
  }

  function drawInfo(s, withMap) {
    if (!info) return;
    const { canvas, ctx: g } = info, w = canvas.width, h = canvas.height, S = w / 384;
    const px = v => Math.round(v * S);
    if (isSuperTruck) {
      const splitX = Math.round(w * 0.46);
      // Left 46%: dark minimalist vehicle telemetry + Cybertruck wedge silhouette
      g.fillStyle = s.night ? '#0d1015' : '#161b22'; g.fillRect(0, 0, splitX, h);
      g.fillStyle = '#8b96a4'; g.font = `600 ${px(13)}px ${NUM}`; g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillText(`${s.gear}  ${s.autopilot ? 'AUTO' : 'MANUAL'}`, px(12), px(18));
      const over = s.limit && s.kmh > s.limit + 5;
      g.fillStyle = over ? '#ff5d52' : '#f2f5f8'; g.font = `700 ${px(48)}px ${NUM}`;
      g.fillText(String(s.kmh), px(12), px(62));
      g.fillStyle = '#7e8997'; g.font = `600 ${px(12)}px ${FONT}`; g.fillText('km/h', px(14), px(92));
      // Angular Cybertruck silhouette
      g.save(); g.scale(S, S);
      g.strokeStyle = '#c8d0d8'; g.fillStyle = '#3c434d'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(22, 168); g.lineTo(82, 128); g.lineTo(154, 148); g.lineTo(152, 174); g.lineTo(22, 174); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#101318'; g.beginPath(); g.arc(48, 174, 12, 0, Math.PI * 2); g.arc(128, 174, 12, 0, Math.PI * 2); g.fill();
      g.restore();
      // Right 54%: live map (clipped cleanly to right half)
      if (withMap) {
        g.save(); g.beginPath(); g.rect(splitX, 0, w - splitX, h); g.clip();
        if (opts.drawMap) {
          try { g.translate(splitX, 0); opts.drawMap(g, w - splitX, h); } catch { g.fillStyle = '#202a36'; g.fillRect(0, 0, w - splitX, h); }
        } else { g.fillStyle = '#202a36'; g.fillRect(splitX, 0, w - splitX, h); }
        g.restore();
        if (s.night) { g.fillStyle = 'rgba(8,12,16,0.35)'; g.fillRect(splitX, 0, w - splitX, h); }
      }
      g.fillStyle = 'rgba(14,18,24,0.88)'; g.fillRect(splitX + px(8), px(8), w - splitX - px(16), px(30));
      g.fillStyle = '#edf2f7'; g.font = `600 ${px(13)}px ${FONT}`; g.textAlign = 'left';
      g.fillText((s.next || s.roadName || '校園行駛中').slice(0, 11), splitX + px(14), px(23));
      if (s.limit) signBadge(g, w - px(22), px(23), px(11), s.limit);
      // Bottom minimalist dock bar
      g.fillStyle = '#090b0e'; g.fillRect(0, h - px(26), w, px(26));
      g.fillStyle = '#6f7c8a';
      for (let i = 0; i < 6; i++) g.fillRect(splitX - px(84) + i * px(30), h - px(16), px(12), px(6));
      info.tex.needsUpdate = true;
      return;
    }
    if (withMap) {
      g.save();
      if (opts.drawMap) {
        try { opts.drawMap(g, w, h); } catch { g.fillStyle = '#3d4743'; g.fillRect(0, 0, w, h); }
      } else { g.fillStyle = '#3d4743'; g.fillRect(0, 0, w, h); }
      g.restore();
      if (s.night) { g.fillStyle = 'rgba(8,12,16,0.35)'; g.fillRect(0, 0, w, h); }
      g.save(); g.translate(w / 2, h / 2); g.scale(S, S); g.fillStyle = '#f2f4f5'; g.strokeStyle = '#2b3136'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(0, -11); g.lineTo(8, 8); g.lineTo(0, 4); g.lineTo(-8, 8); g.closePath(); g.fill(); g.stroke(); g.restore();
    }
    // status bar
    g.fillStyle = 'rgba(14,17,20,0.82)'; g.fillRect(0, 0, w, px(26));
    g.fillStyle = '#e6e9eb'; g.font = `600 ${px(14)}px ${NUM}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(s.clock, px(10), px(13));
    g.textAlign = 'right'; g.fillStyle = '#aeb6bc'; g.font = `500 ${px(13)}px ${NUM}`; g.fillText(S < 1 ? s.temp : `${s.temp}  ▮▮▮  LTE`, w - px(10), px(13));
    // next-manoeuvre card
    g.fillStyle = 'rgba(40,46,52,0.9)'; g.beginPath(); g.roundRect(px(8), px(32), w * (S < 1 ? 0.8 : 0.62), px(44), px(8)); g.fill();
    g.fillStyle = '#9fc3c9'; g.font = `700 ${px(22)}px ${NUM}`; g.textAlign = 'left'; g.fillText('↑', px(18), px(54));
    g.fillStyle = '#f2f4f5'; g.font = `600 ${px(S < 1 ? 19 : 15)}px ${FONT}`; g.fillText((s.next || s.roadName || '導航中').slice(0, S < 1 ? 10 : 15), px(40), px(54));
    if (s.limit) signBadge(g, w - px(26), px(54), px(15), s.limit);
    // bottom bar: remaining + media
    g.fillStyle = 'rgba(14,17,20,0.85)'; g.fillRect(0, h - px(30), w, px(30));
    g.fillStyle = '#e6e9eb'; g.font = `500 ${px(S < 1 ? 16 : 13)}px ${FONT}`; g.textAlign = 'left'; g.fillText((s.remain || '').split(' · ').slice(S < 1 ? 1 : 0).join(' · '), px(10), h - px(15));
    if (S >= 1) { g.textAlign = 'right'; g.fillStyle = '#aeb6bc'; g.fillText('♪ FM 98.9', w - px(10), h - px(15)); }
    info.tex.needsUpdate = true;
  }

  function drawHud(s) {
    if (!hud) return;
    const { canvas, ctx: g } = hud, w = canvas.width, h = canvas.height;
    g.clearRect(0, 0, w, h);
    const over = s.limit && s.kmh > s.limit + 5;
    const a = s.night ? 0.75 : 0.95;
    g.fillStyle = over ? `rgba(240,140,120,${a})` : `rgba(200,236,230,${a})`;
    g.font = `500 52px ${NUM}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(s.kmh), w / 2, 40);
    g.font = `500 14px ${NUM}`; g.fillText('km/h', w / 2, 76);
    if (s.limit) {
      g.lineWidth = 4; g.strokeStyle = `rgba(240,140,120,${a})`;
      g.beginPath(); g.arc(w / 2 + 84, 42, 19, 0, Math.PI * 2); g.stroke();
      g.fillStyle = `rgba(230,240,238,${a})`; g.font = `600 17px ${NUM}`; g.fillText(String(s.limit), w / 2 + 84, 43);
    }
    if (s.next) {
      g.fillStyle = `rgba(200,236,230,${a * 0.9})`; g.font = `600 26px ${NUM}`; g.fillText('↑', w / 2 - 86, 36);
      const m = /前方\s*([\d.]+\s*k?m)/.exec(s.next);
      if (m) { g.font = `500 13px ${NUM}`; g.fillText(m[1].replace(/\s/g, ''), w / 2 - 86, 64); }
    }
    hud.tex.needsUpdate = true;
  }

  function drawRain() {
    if (!rain) return;
    const { canvas, ctx: g } = rain, w = canvas.width, h = canvas.height;
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = 0.8 + Math.random() * Math.random() * 3.6;
      g.fillStyle = 'rgba(190,205,215,0.28)'; g.beginPath(); g.ellipse(x, y, r, r * 1.15, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.arc(x - r * 0.3, y - r * 0.35, r * 0.32, 0, Math.PI * 2); g.fill();
    }
    rain.tex.needsUpdate = true;
  }

  // ============================================================================================
  let wiperPhase = 0, wipeCount = 0, sinceWipe = 0, rainLevel = 0;
  // Simulated engine (tachometer, gear number, shift lights): a six-speed automatic; sports cars
  // hold gears higher. Scooters: CVT engine speed. Odometer starts at a plausible reading.
  const eng = { gear: 1, rpm: 800, waterT: 88, oilT: 92 };
  const odo = { km: 23000 + ((spec.id || '').length * 7919) % 40000, trip: 0 };
  const RATIOS = [0, 112, 64, 44, 33, 27, 22];
  function engineStep(kmh, accel, gear, dt) {
    const throttle = Math.max(0, Math.min(1, accel / ((spec.accel || 8) * 0.6)));
    let target;
    if (isScooter) target = Math.min(9800, 1600 + kmh * 72 + throttle * 2200);
    else if (isEV) target = 0;
    else if (gear === 'P' || gear === 'N') { eng.gear = 1; target = 820 + throttle * 1800; }
    else {
      const up = sport ? (throttle > 0.4 ? 7300 : 3800) : (throttle > 0.5 ? 4800 : 2300), down = sport ? 2600 : 1250;
      const ratio = gear === 'R' ? 90 : RATIOS[eng.gear];
      if (gear !== 'R') {
        if (kmh * ratio > up && eng.gear < 6) eng.gear++;
        else if (kmh * RATIOS[eng.gear] < down && eng.gear > 1) eng.gear--;
      }
      target = Math.max(780 + throttle * 600, kmh * (gear === 'R' ? 90 : RATIOS[eng.gear]) + throttle * (sport ? 900 : 450));
      target = Math.min(sport ? 8600 : 6800, target);
    }
    eng.rpm += (target - eng.rpm) * Math.min(1, dt * (sport ? 10 : 6));
    eng.waterT += ((sport ? 92 : 88) + throttle * 4 - eng.waterT) * Math.min(1, dt * 0.05);
    eng.oilT += ((sport ? 102 : 94) + throttle * 10 - eng.oilT) * Math.min(1, dt * 0.03);
    odo.km += kmh * dt / 3600; odo.trip += kmh * dt / 3600;
  }
  const motion = { pitch: 0, roll: 0, shift: 0, t: 0 };

  function update(s) {
    const st = { steer: 0, kmh: 0, limit: 0, autopilot: false, gear: 'D', roadName: '', rain: false, night: false, dt: 0.016,
      accel: 0, lateral: 0, laneKeep: true, clock: '', temp: '', next: '', remain: '', range: 0, power: 0, ...s };
    st.kmh = Math.round(st.kmh);
    if (!st.clock) { const d = new Date(); st.clock = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }
    if (!st.temp) st.temp = st.rain ? '22°C' : st.night ? '24°C' : '28°C';
    if (!st.range) st.range = 412;
    const dt = Math.min(0.1, st.dt);

    engineStep(st.kmh, st.accel, st.gear, dt);
    if (shiftLeds.length) {   // shift lights: fill from 5000 r/min, all flash at the limiter
      const n = Math.max(0, Math.min(10, Math.floor((eng.rpm - 5000) / 260)));
      const flash = eng.rpm > 7700 && Math.floor(motion.t * 12) % 2 === 0;
      shiftLeds.forEach((l, k) => l.m.color.setHex(eng.rpm > 7700 ? (flash ? 0x5aa8ff : 0x1a1b1d) : k < n ? l.col : 0x1a1b1d));
    }
    if (wheelPivot) wheelPivot.children[0].rotation.z = st.steer * (isBus ? 3.2 : 2.6);
    if (barPivot) barPivot.rotation.y = st.steer * 0.72;

    // Body motion: the cabin pitches under acceleration / braking and rolls in turns; the head
    // stays level (as a driver's eyes do), so the horizon is steady and the cabin moves.
    const k = 1 - Math.exp(-dt * 4);
    const tPitch = Math.max(-0.02, Math.min(0.02, -st.accel * 0.0028));
    const tRoll = Math.max(-0.02, Math.min(0.02, st.lateral * 0.0022)) * (isScooter ? 0 : 1);
    const tShift = Math.max(-0.02, Math.min(0.02, -st.accel * 0.003));
    motion.pitch += (tPitch - motion.pitch) * k; motion.roll += (tRoll - motion.roll) * k; motion.shift += (tShift - motion.shift) * k;
    motion.t += dt;
    const vib = Math.min(1, st.kmh / 90) * (isBus ? 0.0016 : 0.0009) + (st.kmh < 1 && !isScooter ? 0.0002 : 0);
    cabin.rotation.set(motion.pitch, 0, motion.roll);
    cabin.position.set(0, Math.sin(motion.t * 37) * vib + Math.sin(motion.t * 13.3) * vib * 0.6, motion.shift);

    // Wipers sweep while it rains; drops build up between sweeps and are cleared by each pass.
    rainLevel += ((st.rain ? 1 : 0) - rainLevel) * Math.min(1, dt * 0.8);
    if (wipers.length) {
      if (st.rain) {
        const prev = wiperPhase;
        wiperPhase = (wiperPhase + dt * 3.4) % (Math.PI * 2);
        if (wiperPhase < prev) { wipeCount++; sinceWipe = 0; drawRain(); }
        const sweep = (1 - Math.cos(wiperPhase)) * 0.5 * (isBus ? 1.25 : 1.45);
        for (const w of wipers) w.piv.rotation.z = w.dir * sweep;
      } else {
        for (const w of wipers) w.piv.rotation.z += (0 - w.piv.rotation.z) * Math.min(1, dt * 6);
        wiperPhase = 0;
      }
    }
    if (rainMesh) {
      sinceWipe += dt;
      const build = Math.min(1, sinceWipe / 1.6);
      if (rainLevel > 0.02 && !wipeCount) { drawRain(); wipeCount = 1; }
      rainMesh.material.opacity = rainLevel * (0.25 + 0.75 * build) * (wiperPhase > 0.2 && wiperPhase < 3.0 ? 0.55 : 1);
      rainMesh.visible = rainLevel > 0.02;
    }

    // Night: ambient strip glows, displays dim slightly, cabin light softer.
    cabinLight.intensity = st.night ? 0.6 : 1.0;
    if (ambientGlowLight) ambientGlowLight.intensity = st.night ? 0.78 : 0.34;
    if (!isSuperTruck && !isFlagship) matAmbient.color.setHex(st.night ? 0xe4b896 : 0x8e7e70);
    const trimTone = st.night ? 0.45 : 1;   // light trim (headliner / pillars / soft-touch) darkens at night
    matHeadliner.color.setScalar(trimTone); matPillar.color.setScalar(trimTone);
    if (!isSuperTruck) matDashSoft.color.setScalar(st.night ? 0.6 : 1);
    const dispTone = st.night ? 0.85 : 1;
    matCluster.color.setScalar(dispTone); if (matInfo) matInfo.color.setScalar(dispTone); if (matPods) matPods.color.setScalar(dispTone);

    lastDraw += dt; mapAt += dt;
    if (lastDraw >= 0.08) {
      lastDraw = 0;
      const key = `${Math.round(eng.rpm / 60)}|${eng.gear}|${Math.round(st.accel)}|${Math.round(st.lateral)}|${st.kmh}|${st.limit}|${st.autopilot}|${st.gear}|${st.roadName}|${st.night}|${st.laneKeep}|${st.clock}|${st.next}|${st.remain}|${Math.round(st.power * 20)}`;
      const mapDue = mapAt >= 0.25;
      if (key !== lastKey) { drawCluster(st); drawHud(st); }
      if (key !== lastKey || mapDue) { drawInfo(st, mapDue || !lastKey); if (mapDue) mapAt = 0; }
      lastKey = key;
    }
  }

  // Live mirrors: one mirror per frame (round-robin) at low resolution and a short far plane.
  let mirrorTurn = 0;
  const tmpV = new THREE.Vector3(), tmpE = new THREE.Euler(0, 0, 0, 'YXZ');
  function renderMirrors(renderer, scene, { hide = [], show = [], heading = 0, enabled = true } = {}) {
    if (!mirrors.length || !group.visible || !enabled) return;
    const m = mirrors[mirrorTurn++ % mirrors.length];
    group.updateMatrixWorld(true);
    tmpV.copy(m.camPos);
    if (isScooter) barPivot.localToWorld(tmpV); else cabin.localToWorld(tmpV);
    m.cam.position.copy(tmpV);
    tmpE.set(0, heading + Math.PI + m.yaw, 0, 'YXZ');
    m.cam.quaternion.setFromEuler(tmpE);
    const prevTarget = renderer.getRenderTarget(), prevGroup = group.visible;
    const restore = [];
    for (const o of hide) { restore.push([o, o.visible]); o.visible = false; }
    for (const o of show) { restore.push([o, o.visible]); o.visible = true; }
    group.visible = false;
    renderer.setRenderTarget(m.rt);
    renderer.render(scene, m.cam);
    renderer.setRenderTarget(prevTarget);
    group.visible = prevGroup;
    for (const [o, v] of restore) o.visible = v;
    m.ready = true;
  }

  function dispose() {
    for (const t of owned) t.dispose();
    group.traverse(o => {
      if (o.isMesh) {
        o.geometry.dispose();
        if (o.material) o.material.dispose();
      }
    });
  }

  return { group, update, renderMirrors, dispose, mirrors, trim, engine: eng };
}

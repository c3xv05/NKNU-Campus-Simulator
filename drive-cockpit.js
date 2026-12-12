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

const MIRROR_FAR = 320;

export function createCockpit(THREE, spec, colorHex = 0x5c6f78, opts = {}) {
  const group = new THREE.Group();
  group.name = 'driver-cockpit';
  group.visible = false;
  // Inner group carries the body motion (pitch / roll / shift) relative to the driver's head.
  const cabin = new THREE.Group();
  group.add(cabin);

  const isBus = !!spec.bus;
  const isScooter = !!spec.scooter;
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
  const matDash = phong(0xffffff, 8, { map: grainTexture(0x38393b, 12, 128, 10) });
  const matDashSoft = phong(0xffffff, 6, { map: grainTexture(0x8f877d, 12, 128, 8) });
  const matTrim = phong(0x8d9196, 60, { specular: 0x5a5a5a });
  const matSatin = phong(0x4a4e53, 40, { specular: 0x333333 });
  const matLeather = phong(0xffffff, 18, { map: grainTexture(0x1e1f21, 18, 128, 14), specular: 0x262626 });
  const matHeadliner = phong(0xffffff, 2, { map: grainTexture(0xb9b2a7, 8, 128, 12) });
  const matPillar = phong(0xffffff, 3, { map: grainTexture(0xa8a196, 8, 128, 6) });
  const matBlackGloss = phong(0x0d0e10, 90, { specular: 0x555555 });
  const matRubber = phong(0x141516, 4);
  const matPaint = phong(paintColor, isScooter ? 24 : 70, { specular: isScooter ? 0x2a2a2a : 0x666666 });
  const matStitch = new THREE.MeshBasicMaterial({ color: 0x9c8f80 });
  const matAmbient = new THREE.MeshBasicMaterial({ color: 0xc9a88c });
  const matVent = phong(0x17181a, 20);

  // Soft interior fill light so the cabin keeps its shape at night.
  const cabinLight = new THREE.PointLight(0xfff1de, 1.0, 2.6);
  cabinLight.position.set(0.15, 0.12, -0.15);
  cabin.add(cabinLight);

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
  const cluster = canvasTexture(isScooter ? 256 : 512, isScooter ? 256 : 176);
  const matCluster = new THREE.MeshBasicMaterial({ map: cluster.tex, toneMapped: false });
  const info = isScooter ? null : canvasTexture(384, 224);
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
  function buildScooter() {
    barPivot = new THREE.Group();
    barPivot.position.set(0, -0.26, -0.50);
    cabin.add(barPivot);

    // Front shield top / leg shield edge (fixed to the frame) — painted, visible at the bottom.
    const shield = profile([[-0.20, -0.60], [-0.30, -0.47], [-0.42, -0.42], [-0.56, -0.44], [-0.62, -0.60]], 0.46, 0, matPaint);
    cabin.add(shield);
    const shieldTrim = profile([[-0.19, -0.62], [-0.20, -0.595], [-0.30, -0.465], [-0.42, -0.415], [-0.43, -0.44], [-0.31, -0.49], [-0.21, -0.62]], 0.40, 0, matDash, false);
    cabin.add(shieldTrim);

    // Handlebar cover (turns with the bars): painted upper cowl wrapping a round TFT.
    const cowl = profile([[0.05, -0.06], [0.0, 0.01], [-0.08, 0.045], [-0.17, 0.03], [-0.20, -0.04], [-0.10, -0.07]], 0.36, 0, matPaint);
    barPivot.add(cowl);
    const lower = profile([[0.06, -0.06], [-0.10, -0.075], [-0.20, -0.045], [-0.19, -0.11], [0.04, -0.11]], 0.50, 0, matDash);
    barPivot.add(lower);
    // LED headlight lens seen over the cowl nose.
    const lens = slab(0.18, 0.025, 0.02, 0.012, new THREE.MeshBasicMaterial({ color: 0xe9eef2 }), 0.002);
    lens.position.set(0, 0.035, -0.175); lens.rotation.x = -0.5; barPivot.add(lens);

    // Round colour TFT, tilted toward the rider.
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.075, 0.018, 40), matBlackGloss);
    bezel.rotation.x = Math.PI / 2 - 0.75; bezel.position.set(0, 0.03, -0.035); barPivot.add(bezel);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.064, 40), matCluster);
    disc.rotation.x = -0.75; disc.position.set(0, 0.0368, -0.0285); barPivot.add(disc);

    // Exposed bar ends, grips, levers, switch pods, mirrors.
    for (const sgn of [-1, 1]) {
      const bar = tube([[sgn * 0.17, -0.08, 0.0], [sgn * 0.24, -0.075, 0.02], [sgn * 0.30, -0.07, 0.045]], 0.011, matSatin, false, 8);
      barPivot.add(bar);
      const gripGeo = new THREE.CylinderGeometry(0.0175, 0.0165, 0.13, 14); gripGeo.rotateZ(Math.PI / 2);
      const grip = new THREE.Mesh(gripGeo, matRubber);
      grip.position.set(sgn * 0.345, -0.068, 0.058); grip.rotation.y = sgn * -0.28; barPivot.add(grip);
      const pod = slab(0.05, 0.04, 0.04, 0.01, matDash, 0.004);
      pod.position.set(sgn * 0.265, -0.062, 0.05); pod.rotation.y = sgn * -0.28; barPivot.add(pod);
      const lever = tube([[sgn * 0.27, -0.06, 0.0], [sgn * 0.34, -0.058, 0.002], [sgn * 0.40, -0.06, 0.03]], 0.006, matTrim, false, 8);
      barPivot.add(lever);
      const stalk = tube([[sgn * 0.20, -0.04, -0.02], [sgn * 0.25, 0.04, -0.04], [sgn * 0.28, 0.11, -0.05]], 0.006, matBlackGloss, false, 10);
      barPivot.add(stalk);
      const housing = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), matBlackGloss);
      housing.scale.set(0.068, 0.045, 0.03); housing.rotation.x = -Math.PI / 2; housing.position.z = -0.003;
      const g = new THREE.Group(); g.position.set(sgn * 0.30, 0.135, -0.05); g.rotation.set(-0.05, sgn * -0.25, 0, 'YXZ');
      g.add(housing);
      const glassGeo = new THREE.CircleGeometry(1, 28); glassGeo.scale(0.064, 0.041, 1);
      const glass = new THREE.Mesh(glassGeo, liveMirror(0.128, 0.082, [160, 102], [sgn * 0.42, 0.2, 0.0], sgn * 0.12, 40));
      glass.position.z = 0.0015; g.add(glass);
      const rimGeo = new THREE.RingGeometry(0.93, 1.08, 32); rimGeo.scale(0.064, 0.041, 1);
      const rim = new THREE.Mesh(rimGeo, matBlackGloss); rim.position.z = 0.002; g.add(rim);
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
    } else {
      // Upper dash: windscreen base slopes down from the driver's lip; soft-touch lower face.
      cabin.add(profile([[-1.08, -0.175], [-0.92, -0.178], [-0.76, -0.192], [-0.64, -0.205], [-0.585, -0.225], [-0.565, -0.27], [-0.555, -0.30], [-0.70, -0.31], [-1.08, -0.31]], R - L, cx, matDash));
      cabin.add(profile([[-0.567, -0.272], [-0.552, -0.302], [-0.535, -0.40], [-0.52, -0.58], [-0.70, -0.62], [-0.72, -0.31]], R - L, cx, matDashSoft));
      // Ambient light strip and stitch line along the face.
      const amb = box(R - L - 0.22, 0.004, 0.004, matAmbient);
      amb.position.set(cx + 0.05, -0.276, -0.564); cabin.add(amb);
      const stitch = box(R - L - 0.1, 0.0015, 0.002, matStitch);
      stitch.position.set(cx, -0.226, -0.586); cabin.add(stitch);
      // Slim full-width air vents.
      for (const [x0, x1] of [[L + 0.04, L + 0.20], [cx - 0.2, cx + 0.2], [R - 0.2, R - 0.05]]) {
        const v = box(x1 - x0, 0.022, 0.03, matVent); v.position.set((x0 + x1) / 2, -0.247, -0.575); v.rotation.x = -0.2; cabin.add(v);
        for (let k = 1; k < 3; k++) { const fin = box(x1 - x0, 0.0025, 0.026, matSatin); fin.position.set((x0 + x1) / 2, -0.247 - 0.011 + k * 0.0073, -0.573); cabin.add(fin); }
      }
      // Centre console rising into the dash (gear selector stalk lives on the column).
      const console = profile([[-0.66, -0.42], [-0.46, -0.50], [-0.20, -0.56], [-0.20, -0.80], [-0.66, -0.80]], 0.26, cx, matDashSoft);
      cabin.add(console);
      // Driver door top + window line on the left.
      const door = profile([[-0.95, -0.30], [-0.55, -0.31], [0.30, -0.33], [0.30, -0.75], [-0.95, -0.75]], 0.10, L - 0.05, matDashSoft);
      cabin.add(door);
      // Glossy black windscreen-base trim and speaker grille.
      const grille = box(0.30, 0.002, 0.07, matSatin); grille.position.set(cx + 0.38, -0.176, -0.95); cabin.add(grille);
      for (let k = 0; k < 9; k++) {   // defroster slots along the windscreen base
        const slot = box(0.14, 0.002, 0.008, matVent); slot.position.set(cx - 0.62 + k * 0.155, -0.174, -1.0); cabin.add(slot);
      }
    }

    // --- One curved glass display: digital cluster (behind the wheel) + centre touchscreen ----
    const dispY = isBus ? -0.255 : -0.143, dispZ = isBus ? -0.76 : -0.70, dispH = isBus ? 0.12 : 0.098;
    const clW = isBus ? 0.40 : 0.30;
    const clusterGroup = new THREE.Group();
    clusterGroup.position.set(0, dispY, dispZ); clusterGroup.rotation.x = isBus ? -0.35 : -0.16;
    const clBody = slab(clW + 0.02, dispH + 0.016, 0.03, 0.012, matBlackGloss, 0.004); clusterGroup.add(clBody);
    const clScreen = new THREE.Mesh(new THREE.PlaneGeometry(clW, dispH), matCluster); clScreen.position.z = 0.0045; clusterGroup.add(clScreen);
    const clGlass = new THREE.Mesh(new THREE.PlaneGeometry(clW + 0.016, dispH + 0.012), matGlass); clGlass.position.z = 0.0055; clusterGroup.add(clGlass);
    cabin.add(clusterGroup);

    const infoW = isBus ? 0.30 : 0.29, infoH = isBus ? 0.17 : 0.168;
    const infoGroup = new THREE.Group();
    infoGroup.position.set(isBus ? 0.52 : clW / 2 + 0.005 + infoW / 2 * 0.97, isBus ? -0.20 : dispY + (infoH - dispH) / 2 - 0.004, dispZ + (isBus ? 0.02 : 0.025));
    infoGroup.rotation.set(isBus ? -0.25 : -0.12, isBus ? -0.30 : -0.17, 0, 'YXZ');
    const inBody = slab(infoW + 0.02, infoH + 0.016, 0.03, 0.012, matBlackGloss, 0.004); infoGroup.add(inBody);
    const inScreen = new THREE.Mesh(new THREE.PlaneGeometry(infoW, infoH), matInfo); inScreen.position.z = 0.0045; infoGroup.add(inScreen);
    const inGlass = new THREE.Mesh(new THREE.PlaneGeometry(infoW + 0.016, infoH + 0.012), matGlass); inGlass.position.z = 0.0055; infoGroup.add(inGlass);
    cabin.add(infoGroup);
    if (!isBus) {   // the display's slim mount into the dash
      const mount = box(0.08, 0.05, 0.05, matSatin); mount.position.set(0.30, -0.19, -0.74); cabin.add(mount);
    }

    // --- Steering column + wheel --------------------------------------------------------------
    const wc = isBus ? [0, -0.44, -0.50] : [0, -0.335, -0.50];
    const tilt = isBus ? -1.0 : -0.38;
    const rimR = isBus ? 0.22 : 0.183, rimT = isBus ? 0.019 : 0.0175;
    const colLen = isBus ? 0.34 : 0.20;
    const colGeo = new THREE.CylinderGeometry(0.035, 0.05, colLen, 16); colGeo.rotateX(Math.PI / 2);
    const column = new THREE.Mesh(colGeo, matDash);
    // Rim top leans away from the driver (face looks up at the driver); column runs forward-down.
    const away = new THREE.Vector3(0, Math.sin(tilt), -Math.cos(tilt)).normalize();
    column.position.set(...wc).addScaledVector(away, colLen / 2 + 0.02);
    column.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), away);
    cabin.add(column);
    // Column stalks (indicator / wiper / gear selector).
    for (const [sgn, len] of [[-1, 0.13], [1, 0.12], [1, 0.09]]) {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.008, len, 8), matSatin);
      s.rotation.z = sgn * (Math.PI / 2 - 0.25);
      s.position.set(sgn * (0.05 + len / 2), 0, 0).add(new THREE.Vector3(...wc)).addScaledVector(away, 0.07);
      if (len === 0.09) s.position.y -= 0.03;
      cabin.add(s);
    }

    wheelPivot = new THREE.Group();
    wheelPivot.position.set(...wc);
    wheelPivot.rotation.x = tilt;
    cabin.add(wheelPivot);
    const wheel = new THREE.Group(); wheelPivot.add(wheel);
    // D-shaped rim (flat bottom on cars), thicker grip zones at 9 and 3 o'clock.
    const rimPts = [];
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      let x = Math.cos(a) * rimR, y = Math.sin(a) * rimR;
      if (!isBus && y < -rimR * 0.80) { y = -rimR * 0.80 - (y + rimR * 0.80) * 0.12; x *= 1.04; }
      rimPts.push([x, y, 0]);
    }
    wheel.add(tube(rimPts, rimT, matLeather, true, 120));
    for (const sgn of [-1, 1]) {   // thumb rests
      const t = tube([[sgn * rimR * 0.97, 0.05, 0], [sgn * rimR * 1.0, 0, 0.002], [sgn * rimR * 0.97, -0.05, 0]], rimT * 1.18, matLeather, false, 12);
      wheel.add(t);
    }
    // Spokes: two satin side spokes with button pads, a slim lower double spoke.
    for (const sgn of [-1, 1]) {
      const spoke = slab(rimR * 0.62, isBus ? 0.04 : 0.05, 0.018, 0.012, matDash, 0.004);
      spoke.position.set(sgn * rimR * 0.55, -0.012, 0.004); spoke.rotation.z = sgn * -0.08; wheel.add(spoke);
      const insert = slab(rimR * 0.36, 0.028, 0.004, 0.008, matSatin, 0.002);
      insert.position.set(sgn * rimR * 0.52, -0.012, 0.026); wheel.add(insert);
      for (let k = 0; k < 3; k++) {
        const btn = slab(0.013, 0.010, 0.003, 0.003, matBlackGloss, 0.001);
        btn.position.set(sgn * (rimR * 0.40 + k * 0.018), -0.012, 0.031); wheel.add(btn);
      }
      const trim = box(rimR * 0.5, 0.003, 0.003, matTrim);
      trim.position.set(sgn * rimR * 0.55, -0.04, 0.02); wheel.add(trim);
      const low = beam([sgn * 0.022, -0.05, 0.0], [sgn * 0.045, -rimR * 0.78, -0.004], 0.014, 0.012, matSatin);
      wheel.add(low);
    }
    // Airbag pad + subtle generic emblem.
    const pad = slab(isBus ? 0.15 : 0.12, isBus ? 0.11 : 0.095, 0.025, 0.035, matLeather, 0.008);
    pad.position.set(0, -0.012, 0.034); wheel.add(pad);
    const emblem = new THREE.Mesh(new THREE.TorusGeometry(0.0115, 0.0018, 8, 24), matTrim);
    emblem.position.set(0, -0.005, 0.044); wheel.add(emblem);

    // --- A-pillars, headliner, sun visors -----------------------------------------------------
    const roofY = isBus ? 0.42 : 0.275, roofZ = isBus ? -0.75 : -0.44;
    const baseY = isBus ? -0.36 : -0.18, baseZ = isBus ? -1.30 : -1.06;
    for (const [x0, x1] of [[L + 0.02, L + 0.10], [R - 0.02, R - 0.10]]) {
      const p = beam([x0, baseY, baseZ], [x1, roofY, roofZ], isBus ? 0.09 : 0.075, 0.06, matPillar);
      cabin.add(p);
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
    const rearCam = isBus ? [cx, 0.75, 9.8] : [cx, 1.45 - 1.25, (spec.len || 4.6) * 0.5 - 0.2 + 0.4];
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
    if (!isBus) {
      hud = canvasTexture(256, 96);
      hudMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.50, 0.19), new THREE.MeshBasicMaterial({ map: hud.tex, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
      hudMesh.position.set(0.02, -0.19, -2.6); hudMesh.renderOrder = 10;
      cabin.add(hudMesh);
    }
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
    const { canvas, ctx: g } = cluster, w = canvas.width, h = canvas.height;
    const over = s.limit && s.kmh > s.limit + 5;
    const fg = '#eef0f2', dim = '#7f8890', accent = '#9fc3c9', warn = '#e0786b';
    if (isScooter) {
      const r = w / 2;
      const bg = g.createRadialGradient(r, r * 0.8, 10, r, r, r);
      bg.addColorStop(0, s.night ? '#141a1f' : '#1c242a'); bg.addColorStop(1, '#07090b');
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      // speed ring
      const frac = Math.min(1, s.kmh / 100);
      g.lineCap = 'round';
      g.strokeStyle = '#263039'; g.lineWidth = 14; g.beginPath(); g.arc(r, r, r - 22, Math.PI * 0.75, Math.PI * 2.25); g.stroke();
      g.strokeStyle = over ? warn : accent; g.beginPath(); g.arc(r, r, r - 22, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * frac)); g.stroke();
      g.fillStyle = over ? warn : fg; g.font = `600 86px ${NUM}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(String(s.kmh), r, r - 6);
      g.fillStyle = dim; g.font = `500 18px ${NUM}`; g.fillText('km/h', r, r + 42);
      g.fillStyle = dim; g.font = `500 16px ${NUM}`; g.fillText(s.clock, r, r + 78);
      // battery bar
      g.fillStyle = '#263039'; g.fillRect(r - 50, h - 40, 100, 8);
      g.fillStyle = '#8fb9a0'; g.fillRect(r - 50, h - 40, 72, 8);
      if (s.limit) signBadge(g, r + 72, r - 64, 20, s.limit);
      if (s.autopilot) { g.fillStyle = accent; g.font = `700 14px ${NUM}`; g.fillText('AUTO', r - 70, r - 64); }
      cluster.tex.needsUpdate = true;
      return;
    }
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
    cluster.tex.needsUpdate = true;
  }

  function drawInfo(s, withMap) {
    if (!info) return;
    const { canvas, ctx: g } = info, w = canvas.width, h = canvas.height;
    if (withMap) {
      g.save();
      if (opts.drawMap) {
        try { opts.drawMap(g, w, h); } catch { g.fillStyle = '#3d4743'; g.fillRect(0, 0, w, h); }
      } else { g.fillStyle = '#3d4743'; g.fillRect(0, 0, w, h); }
      g.restore();
      // night dimming
      if (s.night) { g.fillStyle = 'rgba(8,12,16,0.35)'; g.fillRect(0, 0, w, h); }
      // own-car chevron
      g.save(); g.translate(w / 2, h / 2); g.fillStyle = '#f2f4f5'; g.strokeStyle = '#2b3136'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(0, -11); g.lineTo(8, 8); g.lineTo(0, 4); g.lineTo(-8, 8); g.closePath(); g.fill(); g.stroke(); g.restore();
    }
    // status bar
    g.fillStyle = 'rgba(14,17,20,0.82)'; g.fillRect(0, 0, w, 26);
    g.fillStyle = '#e6e9eb'; g.font = `600 14px ${NUM}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(s.clock, 10, 13);
    g.textAlign = 'right'; g.fillStyle = '#aeb6bc'; g.font = `500 13px ${NUM}`; g.fillText(`${s.temp}  ▮▮▮  LTE`, w - 10, 13);
    // next-manoeuvre card
    g.fillStyle = 'rgba(40,46,52,0.9)'; g.beginPath(); g.roundRect(8, 32, w * 0.62, 44, 8); g.fill();
    g.fillStyle = '#9fc3c9'; g.font = `700 22px ${NUM}`; g.textAlign = 'left'; g.fillText('↑', 18, 54);
    g.fillStyle = '#f2f4f5'; g.font = `600 15px ${FONT}`; g.fillText((s.next || s.roadName || '導航中').slice(0, 15), 40, 54);
    if (s.limit) signBadge(g, w - 26, 54, 15, s.limit);
    // bottom bar: ETA / remaining + media
    g.fillStyle = 'rgba(14,17,20,0.85)'; g.fillRect(0, h - 30, w, 30);
    g.fillStyle = '#e6e9eb'; g.font = `500 13px ${FONT}`; g.textAlign = 'left'; g.fillText(s.remain || '', 10, h - 15);
    g.textAlign = 'right'; g.fillStyle = '#aeb6bc'; g.fillText('♪ FM 98.9', w - 10, h - 15);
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
  const motion = { pitch: 0, roll: 0, shift: 0, t: 0 };

  function update(s) {
    const st = { steer: 0, kmh: 0, limit: 0, autopilot: false, gear: 'D', roadName: '', rain: false, night: false, dt: 0.016,
      accel: 0, lateral: 0, laneKeep: true, clock: '', temp: '', next: '', remain: '', range: 0, power: 0, ...s };
    st.kmh = Math.round(st.kmh);
    if (!st.clock) { const d = new Date(); st.clock = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }
    if (!st.temp) st.temp = st.rain ? '22°C' : st.night ? '24°C' : '28°C';
    if (!st.range) st.range = 412;
    const dt = Math.min(0.1, st.dt);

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
    matAmbient.color.setHex(st.night ? 0xe4b896 : 0x8e7e70);
    const trimTone = st.night ? 0.45 : 1;   // light trim (headliner / pillars / soft-touch) darkens at night
    matHeadliner.color.setScalar(trimTone); matPillar.color.setScalar(trimTone); matDashSoft.color.setScalar(st.night ? 0.6 : 1);
    const dispTone = st.night ? 0.85 : 1;
    matCluster.color.setScalar(dispTone); if (matInfo) matInfo.color.setScalar(dispTone);

    lastDraw += dt; mapAt += dt;
    if (lastDraw >= 0.08) {
      lastDraw = 0;
      const key = `${st.kmh}|${st.limit}|${st.autopilot}|${st.gear}|${st.roadName}|${st.night}|${st.laneKeep}|${st.clock}|${st.next}|${st.remain}|${Math.round(st.power * 20)}`;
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

  return { group, update, renderMirrors, dispose, mirrors };
}

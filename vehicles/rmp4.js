// Dedicated high-detail sculpted 3D exterior builder for RMP4 (user bespoke flagship GT).
// Taut, chiseled, muscular flagship two-door GT bodywork (no blobby/over-streamlined curves):
// - Crisp hood shutline & powerdome creases, wide planted front bumper corners & deep trapezoidal honeycomb mouth
// - Razor-sharp full-width LED DRL blade + angular smoked headlamp recesses + wide winged carbon front splitter
// - Sharp fender shoulder crease, deep sculpted door air-channel, fender vent spear, exposed carbon side skirts
// - Seamless panoramic dark tinted glass fastback roof + flush body rails + gunmetal window molding
// - Chiseled Kammback rear deck, bold layered 3D glowing crimson blade taillights, recessed plate cove,
//   crisp carbon lip spoiler, aggressive 6-fin carbon diffuser & beveled center-mounted dual titanium exhausts
// - Concave 10-spoke split-Y forged gunmetal wheels + cross-drilled rotors + champagne-gold 6-piston calipers
// Units: metres, front = -Z, ground = Y = 0.

function makeEnvMap(THREE) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, 128);
  sky.addColorStop(0.00, '#e4ecf7');
  sky.addColorStop(0.20, '#96a5ba');
  sky.addColorStop(0.44, '#363d4b');
  sky.addColorStop(0.50, '#14171e');
  sky.addColorStop(0.56, '#242932');
  sky.addColorStop(1.00, '#0d0f14');
  g.fillStyle = sky;
  g.fillRect(0, 0, 256, 128);
  // Crisp overhead studio softbox strips for sharp automotive reflection lines
  g.fillStyle = 'rgba(255,250,242,0.95)';
  g.fillRect(16, 8, 96, 12);
  g.fillRect(144, 10, 92, 10);
  g.fillStyle = 'rgba(255,244,228,0.62)';
  g.fillRect(0, 32, 256, 4);
  const t = new THREE.CanvasTexture(c);
  if (THREE.EquirectangularReflectionMapping) t.mapping = THREE.EquirectangularReflectionMapping;
  if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeCarbonTex(THREE) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#15171b';
  g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const hor = (x + y) % 2 === 0;
      const grd = hor ? g.createLinearGradient(x * 8, 0, x * 8 + 8, 0) : g.createLinearGradient(0, y * 8, 0, y * 8 + 8);
      grd.addColorStop(0, '#16181c');
      grd.addColorStop(0.5, '#383c45');
      grd.addColorStop(1, '#16181c');
      g.fillStyle = grd;
      g.fillRect(x * 8 + 0.5, y * 8 + 0.5, 7, 7);
    }
  }
  const t = new THREE.CanvasTexture(c);
  if (THREE.RepeatWrapping) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(14, 14); }
  if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeHoneycombTex(THREE) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#07080b';
  g.fillRect(0, 0, 64, 64);
  g.strokeStyle = '#343944';
  g.lineWidth = 2.2;
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 10) {
      const ox = (y / 8) % 2 ? 5 : 0;
      g.beginPath();
      g.moveTo(x + ox + 2, y); g.lineTo(x + ox + 7, y);
      g.lineTo(x + ox + 9, y + 4); g.lineTo(x + ox + 7, y + 8);
      g.lineTo(x + ox + 2, y + 8); g.lineTo(x + ox, y + 4);
      g.closePath(); g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  if (THREE.RepeatWrapping) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 3); }
  return t;
}

function makeRotorTex(THREE) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const cx = 64, cy = 64;
  const grd = g.createRadialGradient(cx, cy, 16, cx, cy, 62);
  grd.addColorStop(0, '#5a6068');
  grd.addColorStop(0.45, '#aeb6c0');
  grd.addColorStop(0.85, '#8a929c');
  grd.addColorStop(1, '#585e66');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#20242a';
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    for (const r of [34, 44, 54]) {
      g.beginPath(); g.arc(cx + Math.cos(a + r * 0.012) * r, cy + Math.sin(a + r * 0.012) * r, 1.7, 0, Math.PI * 2); g.fill();
    }
  }
  return new THREE.CanvasTexture(c);
}

const catmull = (p0, p1, p2, p3, t) => {
  const m1 = (p2 - p0) * 0.5, m2 = (p3 - p1) * 0.5, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p1 + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2 + (t3 - t2) * m2;
};

function interpTable(tbl, zf) {
  if (zf <= tbl[0][0]) return tbl[0];
  if (zf >= tbl[tbl.length - 1][0]) return tbl[tbl.length - 1];
  let i = 0;
  while (i + 1 < tbl.length && tbl[i + 1][0] < zf) i++;
  const a = tbl[i], b = tbl[i + 1];
  const t = (zf - a[0]) / (b[0] - a[0] || 1);
  const p = k => tbl[Math.max(0, Math.min(tbl.length - 1, k))];
  const out = [zf];
  for (let c = 1; c < a.length; c++) {
    out.push(catmull(p(i - 1)[c], a[c], b[c], p(i + 2)[c], t));
  }
  return out;
}

function buildMeshFromRings(THREE, rings, mat, { capFront = true, capRear = true } = {}) {
  const n = rings[0].length;
  const pos = [];
  for (const r of rings) for (const v of r) pos.push(v[0], v[1], v[2]);
  const idx = [];
  for (let i = 0; i + 1 < rings.length; i++) {
    for (let k = 0; k < n; k++) {
      const k1 = (k + 1) % n;
      const a0 = i * n + k, a1 = i * n + k1;
      const c0 = (i + 1) * n + k, c1 = (i + 1) * n + k1;
      idx.push(a0, a1, c0, a1, c1, c0);
    }
  }
  if (capFront) {
    const r0 = rings[0];
    let cx = 0, cy = 0, cz = 0;
    for (const v of r0) { cx += v[0]; cy += v[1]; cz += v[2]; }
    const ci = pos.length / 3;
    pos.push(cx / n, cy / n, cz / n);
    for (let k = 0; k < n; k++) idx.push(ci, (k + 1) % n, k);
  }
  if (capRear) {
    const last = (rings.length - 1) * n;
    const rL = rings[rings.length - 1];
    let cx = 0, cy = 0, cz = 0;
    for (const v of rL) { cx += v[0]; cy += v[1]; cz += v[2]; }
    const ci = pos.length / 3;
    pos.push(cx / n, cy / n, cz / n);
    for (let k = 0; k < n; k++) idx.push(ci, last + k, last + (k + 1) % n);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// Concave 10-spoke split-Y forged wheel + drilled rotor + curved 6-piston champagne-gold caliper
function buildRmp4Wheel(THREE, R, width, m) {
  const wheel = new THREE.Group();
  const hw = width / 2;
  const rInner = R * 0.72;

  const tirePts = [
    new THREE.Vector2(rInner, -hw * 0.88),
    new THREE.Vector2(R * 0.90, -hw * 1.00),
    new THREE.Vector2(R * 0.985, -hw * 0.92),
    new THREE.Vector2(R, -hw * 0.70),
    new THREE.Vector2(R, hw * 0.70),
    new THREE.Vector2(R * 0.985, hw * 0.92),
    new THREE.Vector2(R * 0.90, hw * 1.00),
    new THREE.Vector2(rInner, hw * 0.88),
  ];
  const tireGeo = new THREE.LatheGeometry(tirePts, 32);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, m.tire);
  tire.castShadow = true;
  wheel.add(tire);

  const lipGeo = new THREE.TorusGeometry(rInner + 0.008, 0.015, 12, 32);
  lipGeo.rotateY(Math.PI / 2);
  const lipOut = new THREE.Mesh(lipGeo, m.rim);
  lipOut.position.x = hw * 0.86;
  wheel.add(lipOut);

  const barrelGeo = new THREE.CylinderGeometry(rInner, rInner, width * 0.86, 28, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  wheel.add(new THREE.Mesh(barrelGeo, m.rimDark));

  const backGeo = new THREE.CircleGeometry(rInner * 0.96, 24);
  backGeo.rotateY(-Math.PI / 2);
  const back = new THREE.Mesh(backGeo, m.dark);
  back.position.x = -hw * 0.42;
  wheel.add(back);

  const rotorGeo = new THREE.CylinderGeometry(rInner * 0.84, rInner * 0.84, 0.024, 28);
  rotorGeo.rotateZ(Math.PI / 2);
  const rotor = new THREE.Mesh(rotorGeo, m.rotor);
  rotor.position.x = hw * 0.14;
  wheel.add(rotor);

  const hubGeo = new THREE.CylinderGeometry(R * 0.14, R * 0.18, 0.055, 18);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, m.rim);
  hub.position.x = hw * 0.48;
  wheel.add(hub);

  const spokeGroup = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const base = (i / 5) * Math.PI * 2;
    for (const sgn of [-1, 1]) {
      const p0 = new THREE.Vector3(hw * 0.46, Math.cos(base + sgn * 0.08) * rInner * 0.24, Math.sin(base + sgn * 0.08) * rInner * 0.24);
      const p1 = new THREE.Vector3(hw * 0.64, Math.cos(base + sgn * 0.14) * rInner * 0.56, Math.sin(base + sgn * 0.14) * rInner * 0.56);
      const p2 = new THREE.Vector3(hw * 0.82, Math.cos(base + sgn * 0.26) * rInner * 0.97, Math.sin(base + sgn * 0.26) * rInner * 0.97);
      const spGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([p0, p1, p2]), 8, 0.011, 6, false);
      spokeGroup.add(new THREE.Mesh(spGeo, m.rim));
    }
  }
  wheel.add(spokeGroup);

  const calArc = new THREE.TorusGeometry(rInner * 0.72, 0.032, 10, 14, Math.PI * 0.36);
  calArc.rotateY(Math.PI / 2);
  const caliper = new THREE.Mesh(calArc, m.caliper);
  caliper.position.set(hw * 0.20, 0, 0);
  caliper.rotation.x = -0.35;

  return { wheel, caliper };
}

export function buildRmp4Mesh(THREE, spec) {
  const g = new THREE.Group();
  const L = spec.len, W = spec.wid, hL = L / 2, halfW = W / 2;
  const R = spec.wheelR;
  const z = zf => -hL + zf * L;

  const envMap = typeof document !== 'undefined' ? makeEnvMap(THREE) : null;
  const carbonMap = typeof document !== 'undefined' ? makeCarbonTex(THREE) : null;
  const grilleMap = typeof document !== 'undefined' ? makeHoneycombTex(THREE) : null;
  const rotorMap = typeof document !== 'undefined' ? makeRotorTex(THREE) : null;

  const m = {
    paint: new THREE.MeshPhysicalMaterial({
      color: 0x620c1b, metalness: 0.58, roughness: 0.18,
      clearcoat: 1.0, clearcoatRoughness: 0.05, envMap, envMapIntensity: 1.45,
    }),
    carbon: new THREE.MeshPhysicalMaterial({
      color: 0xffffff, map: carbonMap, metalness: 0.30, roughness: 0.28,
      clearcoat: 0.78, clearcoatRoughness: 0.12, envMap, envMapIntensity: 0.95,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0x0a1018, metalness: 0.25, roughness: 0.04,
      clearcoat: 1.0, clearcoatRoughness: 0.02, envMap, envMapIntensity: 1.6,
    }),
    lensDark: new THREE.MeshPhysicalMaterial({
      color: 0x0b0e14, metalness: 0.35, roughness: 0.05,
      clearcoat: 1.0, clearcoatRoughness: 0.02, envMap, envMapIntensity: 1.5,
    }),
    grille: new THREE.MeshStandardMaterial({ color: 0xffffff, map: grilleMap, roughness: 0.72, metalness: 0.22 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x101217, roughness: 0.76, metalness: 0.16 }),
    gunmetal: new THREE.MeshStandardMaterial({ color: 0x565d68, metalness: 0.85, roughness: 0.22, envMap, envMapIntensity: 1.15 }),
    titanium: new THREE.MeshStandardMaterial({ color: 0xc8ced6, metalness: 0.92, roughness: 0.18, envMap, envMapIntensity: 1.35 }),
    head: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfffaf0, emissiveIntensity: 1.55, roughness: 0.06 }),
    tail: new THREE.MeshStandardMaterial({ color: 0xff222a, emissive: 0xff161e, emissiveIntensity: 1.65, roughness: 0.10 }),
    tire: new THREE.MeshStandardMaterial({ color: 0x141619, roughness: 0.88, metalness: 0.05 }),
    rim: new THREE.MeshStandardMaterial({ color: 0x9aa2ac, metalness: 0.85, roughness: 0.20, envMap, envMapIntensity: 1.2 }),
    rimDark: new THREE.MeshStandardMaterial({ color: 0x1e2127, metalness: 0.60, roughness: 0.38 }),
    rotor: new THREE.MeshStandardMaterial({ color: 0xffffff, map: rotorMap, metalness: 0.75, roughness: 0.32 }),
    caliper: new THREE.MeshStandardMaterial({ color: 0xcba45a, metalness: 0.55, roughness: 0.28, envMap, envMapIntensity: 1.0 }),
  };

  const add = (geo, mat) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };
  const tube = (pts, r, mat, seg = 28, radSeg = 10, closed = false) =>
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), closed), seg, r, radSeg, closed), mat);

  // ============================================================================================
  // 1. Taut, chiseled flagship GT bodywork:
  //    Planted wide front/rear bumper corners, crisp shoulder crease, deep door air-channel,
  //    muscular rear haunches, and crisp Kammback tail (NO soft egg/soap-bar silhouette!).
  // Columns: [zf, hoodY, fenderY, shoulderY, widthF, waistPinch, sillY]
  const bodyTbl = [
    [0.000, 0.515, 0.510, 0.485, 0.79, 0.000, 0.340],  // crisp planted nose brow (lower mouth recessed below!)
    [0.018, 0.560, 0.575, 0.520, 0.90, 0.000, 0.190],  // crisp angular front bumper corners
    [0.055, 0.635, 0.670, 0.610, 0.955, 0.000, 0.125],
    [0.130, 0.725, 0.775, 0.715, 0.990, 0.000, 0.120],
    [0.215, 0.785, 0.825, 0.770, 1.005, 0.010, 0.120],
    [0.320, 0.825, 0.840, 0.795, 0.975, 0.055, 0.120], // sharp door scallop begins behind front fender
    [0.450, 0.845, 0.855, 0.815, 0.955, 0.075, 0.120], // deep taut door channel
    [0.580, 0.855, 0.885, 0.845, 0.985, 0.058, 0.120],
    [0.710, 0.865, 0.950, 0.895, 1.045, 0.008, 0.120], // crisp muscular rear haunch kick
    [0.810, 0.875, 0.955, 0.900, 1.045, 0.000, 0.125],
    [0.910, 0.860, 0.895, 0.845, 0.975, 0.000, 0.170],
    [0.975, 0.815, 0.835, 0.785, 0.905, 0.000, 0.255], // crisp planted Kammback rear corners
    [1.000, 0.775, 0.780, 0.735, 0.840, 0.000, 0.340], // taut chopped rear fascia (diffuser sits below 0.34!)
  ];

  const zfs = [];
  for (let i = 0; i <= 54; i++) {
    const u = i / 54;
    zfs.push(u);
  }
  const axleZs = spec.axle.map(z);
  const archR = R * 1.11;
  const archCutAt = zz => {
    let h = 0;
    for (const az of axleZs) {
      const dz = Math.abs(zz - az);
      if (dz < archR) h = Math.max(h, R + Math.sqrt(archR * archR - dz * dz));
    }
    return h;
  };

  const bodyRings = [];
  for (const zf of zfs) {
    const [, hoodY, fenderY, shoulderY, widthF, waistPinch, sillY] = interpTable(bodyTbl, zf);
    const zz = z(zf);
    const bw = widthF * halfW;
    const archY = archCutAt(zz);
    const inArch = archY > sillY + 0.025;
    const lipFlare = inArch ? 0.028 : 0;
    const scallop = waistPinch * halfW;

    const y0 = sillY;
    const y1 = sillY + (shoulderY - sillY) * 0.18;
    const y2 = sillY + (shoulderY - sillY) * 0.42;
    const y3 = sillY + (shoulderY - sillY) * 0.70;
    const y4 = shoulderY - 0.035; // crisp chiseled upper beltline crease!
    const y5 = shoulderY;

    const archInset = y => (inArch && y < archY ? 0.27 * Math.min(1, (archY - y) / 0.11) : 0);
    const xSill = Math.max(0.28, bw * 0.89 - archInset(y0));
    const x1 = Math.max(0.30, bw * 0.96 - archInset(y1) - scallop * 0.35);
    const x2 = Math.max(0.32, bw * 0.99 - archInset(y2) - scallop * 1.00);
    const x3 = Math.max(0.34, bw * 1.00 - archInset(y3) - scallop * 0.55 + (inArch && y3 >= archY ? lipFlare : 0));
    const x4 = Math.max(0.34, bw * 1.005 - archInset(y4) + (inArch && y4 >= archY ? lipFlare : 0)); // sharp shoulder crease!
    const xSh = bw * 0.94 + (inArch && y5 >= archY ? lipFlare * 0.6 : 0);

    // Crisp sculpted hood power-dome ridges (not soft round dome)
    const dome = zf > 0.03 && zf < 0.41 ? Math.sin(((zf - 0.03) / 0.38) * Math.PI) * 0.024 : 0;
    const xFend = bw * 0.78;
    const xRidge = bw * 0.44;
    const xMid = bw * 0.22;
    const yFend = fenderY;
    const yRidge = hoodY + (fenderY - hoodY) * 0.34 + dome;
    const yMid = hoodY + (fenderY - hoodY) * 0.06;

    const right = [
      [0, y0, zz],
      [xSill, y0 + 0.010, zz],
      [x1, y1, zz],
      [x2, y2, zz],
      [x3, y3, zz],
      [x4, y4, zz],
      [xSh, y5, zz],
      [xFend, yFend, zz],
      [xRidge, yRidge, zz],
      [xMid, yMid, zz],
      [0, hoodY, zz],
    ];
    const left = [];
    for (let k = right.length - 2; k >= 1; k--) left.push([-right[k][0], right[k][1], zz]);
    bodyRings.push([...right, ...left]);
  }
  g.add(buildMeshFromRings(THREE, bodyRings, m.paint, { capFront: true, capRear: true }));

  const bodyAt = zf => {
    const [, hoodY, fenderY, shoulderY, widthF, , sillY] = interpTable(bodyTbl, zf);
    return { zz: z(zf), bw: widthF * halfW, hoodY, fenderY, shoulderY, sillY };
  };

  // ============================================================================================
  // 2. Crisp fastback greenhouse & panoramic dark tinted glass roof
  const cabTbl = [
    [0.405, 0.80, 0.825, 0.78, 0.66],
    [0.460, 0.81, 1.010, 0.79, 0.61],
    [0.535, 0.82, 1.210, 0.79, 0.56],
    [0.620, 0.83, 1.248, 0.78, 0.53],
    [0.710, 0.85, 1.215, 0.76, 0.50],
    [0.805, 0.86, 1.105, 0.72, 0.45],
    [0.890, 0.86, 0.960, 0.66, 0.40],
    [0.950, 0.82, 0.850, 0.58, 0.35],
  ];
  const cabRings = [];
  const railPtsL = [], railPtsR = [];
  for (let i = 0; i <= 28; i++) {
    const zf = 0.405 + (0.950 - 0.405) * (i / 28);
    const [, baseY, roofY, bFrac, rFrac] = interpTable(cabTbl, zf);
    const zz = z(zf);
    const bx = bFrac * halfW, rx = rFrac * halfW;
    const y0 = baseY - 0.025;
    const crown = roofY + 0.015;
    const x1 = bx + (rx - bx) * 0.32, y1 = y0 + (roofY - y0) * 0.38;
    const x2 = bx + (rx - bx) * 0.72, y2 = y0 + (roofY - y0) * 0.76;
    const right = [
      [0, y0, zz], [bx, y0, zz], [x1, y1, zz], [x2, y2, zz], [rx, roofY, zz],
      [rx * 0.55, crown - 0.003, zz], [0, crown, zz],
    ];
    const left = [];
    for (let k = right.length - 2; k >= 1; k--) left.push([-right[k][0], right[k][1], zz]);
    cabRings.push([...right, ...left]);
    railPtsR.push([rx + 0.008, roofY - 0.002, zz]);
    railPtsL.push([-(rx + 0.008), roofY - 0.002, zz]);
  }
  g.add(buildMeshFromRings(THREE, cabRings, m.glass, { capFront: false, capRear: true }));

  tube(railPtsR, 0.024, m.paint, 32, 10);
  tube(railPtsL, 0.024, m.paint, 32, 10);

  // Crisp gunmetal side-window surround with sharp rear quarter kink
  for (const s of [-1, 1]) {
    const winLoop = [
      [s * 0.77 * halfW, 0.825, z(0.43)],
      [s * 0.58 * halfW, 1.175, z(0.53)],
      [s * 0.54 * halfW, 1.215, z(0.63)],
      [s * 0.55 * halfW, 1.145, z(0.74)],
      [s * 0.67 * halfW, 0.955, z(0.82)],
      [s * 0.74 * halfW, 0.875, z(0.76)],
      [s * 0.78 * halfW, 0.835, z(0.58)],
      [s * 0.77 * halfW, 0.825, z(0.43)],
    ];
    tube(winLoop, 0.009, m.gunmetal, 36, 8);
  }

  // ============================================================================================
  // 3. Aggressive Wide Front Fascia (matching Front 3/4 concept photo!):
  //    Wide recessed trapezoidal honeycomb grille, angular side air-curtain intakes,
  //    winged carbon-fiber front splitter, razor-sharp full-width LED DRL blade & smoked headlamps
  const grilleRings = [];
  for (let i = -12; i <= 12; i++) {
    const t = i / 12, at = Math.abs(t);
    const zf = 0.004 + at * at * 0.036;
    const b = bodyAt(zf);
    const x = t * b.bw * 0.95;
    const zz = z(zf) - 0.022;
    const topY = 0.365 - at * 0.022;
    const botY = 0.148 + (at > 0.80 ? (at - 0.80) * 0.12 : 0);
    grilleRings.push([[x, botY, zz], [x, topY, zz - 0.014], [x, topY, zz + 0.14], [x, botY, zz + 0.14]]);
  }
  g.add(buildMeshFromRings(THREE, grilleRings, m.grille, { capFront: false, capRear: false }));

  // Sculpted angular carbon-fiber front splitter blade + upturned side aero winglets + intake cheek dividers
  const splitPts = [], browPts = [];
  for (let i = -14; i <= 14; i++) {
    const t = i / 14, at = Math.abs(t);
    const zf = 0.000 + at * at * 0.044;
    const b = bodyAt(zf);
    const x = t * b.bw * 1.00;
    splitPts.push([x, 0.128 + (at > 0.86 ? (at - 0.86) * 0.26 : 0), z(zf) - 0.048]);
    browPts.push([x * 0.96, 0.378 - at * 0.020, z(zf) - 0.036]);
  }
  tube(splitPts, 0.022, m.carbon, 36, 8);
  tube(browPts, 0.015, m.carbon, 36, 8);
  // Twin angular carbon intake cheek dividers framing the central mouth & outer brake ducts
  for (const s of [-1, 1]) {
    tube([[s * 0.36, 0.145, z(0.010) - 0.042], [s * 0.44, 0.255, z(0.014) - 0.040], [s * 0.56, 0.355, z(0.020) - 0.035]], 0.018, m.carbon, 10, 8);
    tube([[s * 0.84, 0.165, z(0.038) - 0.028], [s * 0.88, 0.275, z(0.042) - 0.022], [s * 0.82, 0.360, z(0.036) - 0.025]], 0.018, m.carbon, 10, 8);
  }

  // Razor-sharp full-width LED DRL blade directly under the crisp nose brow + smoked headlamp recesses
  const drlPts = [];
  for (let i = -14; i <= 14; i++) {
    const t = i / 14, at = Math.abs(t);
    const zf = 0.000 + at * at * 0.046;
    const b = bodyAt(zf);
    const x = t * b.bw * 0.97;
    const y = 0.488 + at * at * 0.068;
    drlPts.push([x, y, z(zf) - 0.028]);
  }
  tube(drlPts.map(([x, y, zz]) => [x, y + 0.005, zz + 0.012]), 0.022, m.dark, 36, 8);
  tube(drlPts, 0.011, m.head, 40, 8);

  for (const s of [-1, 1]) {
    const podPts = [
      [s * 0.44, 0.542, z(0.016) - 0.022],
      [s * 0.66, 0.568, z(0.036) - 0.018],
      [s * 0.84, 0.595, z(0.062) - 0.012],
    ];
    tube(podPts, 0.028, m.lensDark, 14, 8);
    for (const [px, py, pz] of [[0.56, 0.558, z(0.028)], [0.71, 0.578, z(0.044)]]) {
      const proj = add(new THREE.SphereGeometry(0.016, 12, 10), m.head);
      proj.position.set(s * px, py, pz - 0.032);
    }
    // Flush sculpted hood heat-extraction vents
    tube([[s * 0.34, bodyAt(0.19).hoodY + 0.012, z(0.19)], [s * 0.36, bodyAt(0.28).hoodY + 0.012, z(0.28)]], 0.022, m.dark, 8, 6);
  }

  // ============================================================================================
  // 4. Crisp Side Aero: carbon side skirts, chiseled fender spear vent, teardrop mirrors
  for (const s of [-1, 1]) {
    const skirtPts = [];
    for (let i = 0; i <= 10; i++) {
      const zf = 0.27 + 0.43 * (i / 10);
      const b = bodyAt(zf);
      skirtPts.push([s * (b.bw * 0.96), 0.125, z(zf)]);
    }
    tube(skirtPts, 0.024, m.carbon, 18, 8);

    // Chiseled front fender vent + gunmetal spear blade
    const fx0 = bodyAt(0.28).bw * 0.98, fx1 = bodyAt(0.40).bw * 0.96;
    tube([[s * fx0, 0.60, z(0.28)], [s * fx1, 0.625, z(0.40)]], 0.020, m.dark, 10, 6);
    tube([[s * (fx0 + 0.012), 0.606, z(0.275)], [s * (fx1 + 0.012), 0.630, z(0.425)]], 0.010, m.gunmetal, 12, 8);

    // Aerodynamic teardrop side mirror on angled stalk
    const mx = bodyAt(0.44).bw * 0.93;
    tube([[s * (mx - 0.01), 0.835, z(0.44)], [s * (mx + 0.09), 0.865, z(0.445)]], 0.011, m.dark, 6, 8);
    const mirrorCap = add(new THREE.SphereGeometry(0.068, 16, 12), m.paint);
    mirrorCap.scale.set(1.35, 0.56, 0.88);
    mirrorCap.position.set(s * (mx + 0.12), 0.878, z(0.445));
    mirrorCap.rotation.y = s * 0.22;
    const mirrorGlass = add(new THREE.CircleGeometry(0.042, 16), m.glass);
    mirrorGlass.position.set(s * (mx + 0.125), 0.875, z(0.445) + 0.056);
    mirrorGlass.rotation.y = s * -0.18;
  }

  // ============================================================================================
  // 5. Chiseled Kammback Rear Fascia (matching Rear 3/4 concept photo!):
  //    Bold 3D glowing crimson blade LED taillights, recessed dark plate cove, crisp carbon lip spoiler,
  //    wide aggressive 6-fin carbon diffuser & beveled center-mounted dual titanium exhausts
  // Dark recessed rear taillight/badge channel bar & license plate cove
  const plateCove = add(new THREE.BoxGeometry(0.68, 0.18, 0.05), m.dark);
  plateCove.position.set(0, 0.50, z(0.996));

  for (const s of [-1, 1]) {
    // Bold, unmistakable 3D glowing crimson blade LED taillight wrapping across the Kammback rear face & quarter!
    const tlUpper = [
      [s * 0.24, 0.726, z(1.000) + 0.024],
      [s * 0.46, 0.734, z(1.000) + 0.022],
      [s * 0.68, 0.742, z(0.996) + 0.020],
      [s * 0.84, 0.748, z(0.978) + 0.014],
      [s * (bodyAt(0.945).bw * 1.005), 0.742, z(0.945)],
    ];
    const tlLower = [
      [s * 0.36, 0.704, z(1.000) + 0.024],
      [s * 0.58, 0.710, z(0.998) + 0.022],
      [s * 0.78, 0.718, z(0.984) + 0.018],
      [s * (bodyAt(0.955).bw * 1.005), 0.722, z(0.955)],
    ];
    // Dark smoked taillight recess framing the glowing red blades
    tube(tlUpper.map(([x, y, zz]) => [x, y - 0.008, zz - 0.010]), 0.030, m.lensDark, 20, 8);
    // Razor-sharp dual glowing crimson LED blades (upper main blade + hooked lower blade)
    tube(tlUpper, 0.0125, m.tail, 24, 8);
    tube(tlLower, 0.009, m.tail, 18, 8);
    // Vertical rear quarter aero exhaust vent slot
    tube([[s * (bodyAt(0.95).bw * 0.99), 0.38, z(0.955)], [s * (bodyAt(0.95).bw * 0.98), 0.58, z(0.958)]], 0.014, m.dark, 6, 6);
  }

  // Crisp sculpted carbon-fiber aero lip spoiler hugging the Kammback decklid edge
  const spPts = [];
  for (let i = -12; i <= 12; i++) {
    const t = i / 12, at = Math.abs(t);
    const zf = 0.982 - at * at * 0.022;
    const b = bodyAt(zf);
    spPts.push([t * b.bw * 0.78, b.hoodY + 0.034 + at * at * 0.008, z(zf)]);
  }
  tube(spPts, 0.024, m.carbon, 28, 8);

  // Wide aggressive carbon-fiber rear diffuser wrapping cleanly under the chopped rear bumper (y < 0.34)
  const diffTop = [], diffBot = [];
  for (let i = -12; i <= 12; i++) {
    const t = i / 12, at = Math.abs(t);
    const zf = 0.996 - at * at * 0.040;
    const b = bodyAt(zf);
    const x = t * b.bw * 0.94;
    const zz = z(zf) + 0.008;
    diffTop.push([x, 0.352 - at * 0.028, zz]);
    diffBot.push([x, 0.160 + at * 0.025, zz - 0.028]);
  }
  const diffRings = diffTop.map((tp, i) => {
    const bp = diffBot[i];
    return [bp, tp, [tp[0], tp[1], tp[2] - 0.18], [bp[0], bp[1], bp[2] - 0.18]];
  });
  g.add(buildMeshFromRings(THREE, diffRings, m.carbon, { capFront: false, capRear: false }));
  tube(diffTop, 0.012, m.gunmetal, 28, 8);

  // 6 sharp vertical carbon diffuser strakes
  for (const fx of [-0.58, -0.40, -0.22, 0.22, 0.40, 0.58]) {
    const at = Math.abs(fx) / 0.85;
    const zz = z(0.996 - at * at * 0.034) + 0.010;
    const fin = add(new THREE.BoxGeometry(0.020, 0.175, 0.22), m.carbon);
    fin.position.set(fx, 0.225, zz - 0.07);
  }

  // Center-mounted dual large beveled brushed-titanium exhaust tips (中置雙出)
  const exBox = add(new THREE.BoxGeometry(0.34, 0.12, 0.12), m.dark);
  exBox.position.set(0, 0.245, z(0.992) - 0.03);
  const tipPts = [
    new THREE.Vector2(0.046, -0.07),
    new THREE.Vector2(0.059, -0.07),
    new THREE.Vector2(0.059, 0.058),
    new THREE.Vector2(0.053, 0.072),
    new THREE.Vector2(0.046, 0.065),
    new THREE.Vector2(0.046, -0.07),
  ];
  const tipGeo = new THREE.LatheGeometry(tipPts, 24);
  tipGeo.rotateX(Math.PI / 2);
  for (const dx of [-0.090, 0.090]) {
    const tip = add(tipGeo, m.titanium);
    tip.position.set(dx, 0.245, z(0.998) + 0.008);
    const bore = add(new THREE.CylinderGeometry(0.045, 0.045, 0.13, 18), m.dark);
    bore.rotation.x = Math.PI / 2;
    bore.position.set(dx, 0.245, z(0.996));
  }

  // ============================================================================================
  // 6. Recessed wheel-well liners + flat underbody tray
  for (const [isFront, zf] of [[true, spec.axle[0]], [false, spec.axle[1]]]) {
    const zz = z(zf);
    const ww = isFront ? 0.26 : 0.31;
    const archShell = new THREE.CylinderGeometry(R * 1.04, R * 1.04, ww + 0.06, 24, 1, true, 0, Math.PI);
    archShell.rotateZ(Math.PI / 2);
    for (const s of [-1, 1]) {
      const liner = add(archShell, m.dark);
      liner.position.set(s * (halfW - ww / 2 - 0.05), R, zz);
      liner.material.side = THREE.DoubleSide;
    }
  }
  const under = add(new THREE.BoxGeometry(W * 0.72, 0.04, L * 0.80), m.dark);
  under.position.set(0, spec.cl + 0.02, 0);

  // ============================================================================================
  // 7. Forged concave 10-spoke split-Y wheels with champagne-gold calipers
  const frontPivots = [], spinMeshes = [];
  for (const [isFront, zf] of [[true, spec.axle[0]], [false, spec.axle[1]]]) {
    const ww = isFront ? 0.26 : 0.31;
    const wx = halfW - ww / 2 - 0.012;
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(s * wx, R, z(zf));
      const { wheel, caliper } = buildRmp4Wheel(THREE, R, ww, m);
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

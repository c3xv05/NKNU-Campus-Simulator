// The Yanchao main gate, shared by the campus page (site-details.js) and the drive (drive-gate.js):
// 警衛室, the two name walls, curved planters, barriers and road markings. Shapes follow the user's
// street-view screenshots (2026-04, north face 2015-02); every size is an estimate and no photo is used.
// All offsets are metres from the 警衛室 centre (x east, z south; south is outside the campus).

import { smoothLine } from './gate-bed.js';

const EAST_WALL = [10.2, 15.7], WEST_WALL = [-17.3, -11.8], WALL_Z = 0.3, PLANTER = 5.5;

// Quarter circle on the campus side of a wall, from its lane end round to the north.
function planterArc(side, steps = 10) {
  const [a, b] = side > 0 ? EAST_WALL : WEST_WALL, outer = side > 0 ? b : a, out = [];
  for (let i = 0; i <= steps; i++) { const t = i / steps * Math.PI / 2; out.push([outer - side * PLANTER * Math.cos(t), WALL_Z - PLANTER * Math.sin(t)]); }
  return out;
}

const segmentDistance = (x, z, [ax, az], [bx, bz]) => {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
};

// Is (x, z) within r of a wall or planter? centre = campus.gatehouse.center.
export function gateWallDistance(x, z, [cx, cz]) {
  const px = x - cx, pz = z - cz;
  let best = Infinity;
  for (const side of [-1, 1]) {
    const [a, b] = side > 0 ? EAST_WALL : WEST_WALL, arc = planterArc(side);
    best = Math.min(best, segmentDistance(px, pz, [a, WALL_Z], [b, WALL_Z]) - 0.3);
    for (let i = 1; i < arc.length; i++) best = Math.min(best, segmentDistance(px, pz, arc[i - 1], arc[i]) - 0.25);
  }
  return best;
}

export function buildGate(THREE, { center, gates, groundAt, ox = 0, oz = 0, open = false }) {
  const [cx, cz] = center, group = new THREE.Group(); group.name = 'yanchao-gate-model';
  const base = groundAt(cx, cz), at = (dx, dz) => groundAt(cx + dx, cz + dz);
  group.position.set(cx - ox, 0, cz - oz);

  const lam = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });
  const canvasTexture = (w, h, paint) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  };
  // ashlar blocks: one tile is 2 × 2 m
  const stoneMap = (tones, joint) => {
    const t = canvasTexture(128, 128, g => {
      g.fillStyle = joint; g.fillRect(0, 0, 128, 128);
      for (let row = 0; row < 4; row++) for (let col = -1; col < 4; col++) {
        g.fillStyle = tones[(row * 3 + col + 5) % tones.length];
        g.fillRect(col * 36 + (row % 2) * 18 + 1, row * 32 + 1, 34, 30);
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  };
  const M = {
    stone: lam(0xffffff, { map: stoneMap(['#a5825f', '#a07d5c', '#aa8864', '#9b795a'], '#7f6650') }),
    rubble: lam(0xffffff, { map: stoneMap(['#a6a096', '#a19c92', '#ada79c', '#9c978f'], '#85817a') }),
    brick: lam(0xffffff, { map: stoneMap(['#b9b5ad', '#aeaaa3', '#c2beb5', '#a8a49d'], '#98948d') }),
    concrete: lam(0xd9d4c9), shade: lam(0xaaa69c), dark: lam(0x3d4644), frame: lam(0x5f6865),
    glass: new THREE.MeshStandardMaterial({ color: 0x3f5a57, roughness: 0.5 }),
    yellow: lam(0xc9a95c), red: lam(0xb0695c), white: lam(0xeeeae0), pot: lam(0xa86f57),
    leaf: lam(0x71855f), bloom: lam(0xb9728a), soil: lam(0x8a735f),
  };
  M.glass.emissiveIntensity = 0; M.glass.userData.nightGlow = true; M.glass.userData.glowStrength = 0.55;

  const add = (geometry, material, x, y, z, parent = group) => {
    const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z);
    mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
  };
  // box by its edges (y from the 警衛室 ground), stone courses kept at 2 m a tile
  const box = (x0, x1, y0, y1, z0, z1, material) => {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0, g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
    const sizes = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let i = 0; i < uv.count; i++) { const [u, v] = sizes[Math.floor(i / 4)]; uv.setXY(i, uv.getX(i) * u / 2, uv.getY(i) * v / 2); }
    return add(g, material, (x0 + x1) / 2, base + (y0 + y1) / 2, (z0 + z1) / 2);
  };
  const text = (label, width, height, { color = '#3a3732', background = null, size = 0.78, fit = 0.96 } = {}) => {
    const t = canvasTexture(1024, Math.max(32, Math.round(1024 * height / width)), (g, w, h) => {
      if (background) { g.fillStyle = background; g.fillRect(0, 0, w, h); }
      g.fillStyle = color; g.font = `700 ${Math.round(h * size)}px "Noto Sans TC",serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(label, w / 2, h / 2 + h * 0.03, w * fit);
    });
    return new THREE.MeshLambertMaterial({ map: t, transparent: !background, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  };

  // ── paved island ──
  {
    const x0 = -3.3, x1 = 3.2, z0 = -6.4, z1 = 7.4, r = 2.6, s = new THREE.Shape();
    s.moveTo(x0 + r, -z0); s.lineTo(x1 - r, -z0); s.quadraticCurveTo(x1, -z0, x1, -z0 - r);
    s.lineTo(x1, -z1 + r); s.quadraticCurveTo(x1, -z1, x1 - r, -z1); s.lineTo(x0 + r, -z1);
    s.quadraticCurveTo(x0, -z1, x0, -z1 + r); s.lineTo(x0, -z0 - r); s.quadraticCurveTo(x0, -z0, x0 + r, -z0);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: false, curveSegments: 8 }); g.rotateX(-Math.PI / 2);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 1.2, uv.getY(i) / 1.2);
    add(g, M.brick, 0, base - 0.43, 0).castShadow = false;
  }

  // ── 警衛室: low block on the campus side, tower, two cantilevered wings ──
  const shell = box(-2.3, 2.3, -0.6, 3.5, -5, -1.4, M.stone); shell.name = 'entrance-guardhouse';
  box(-2.4, 2.4, 3.5, 3.66, -5.1, -1.4, M.shade);
  for (const x of [-1.1, 1.1]) { box(x - 0.5, x + 0.5, 1.5, 2.6, -5.06, -5, M.frame); box(x - 0.42, x + 0.42, 1.58, 2.52, -5.09, -5.05, M.glass); }
  box(-1.5, 1.5, -0.6, 7.3, -1.4, 1.3, M.stone);
  for (const side of [-1, 1]) {
    box(side > 0 ? 0.55 : -4.1, side > 0 ? 4.1 : -0.55, 5.8, 8.5, -1.3, 3.2, M.stone);
    box(side > 0 ? 1.5 : -2.4, side > 0 ? 2.4 : -1.5, 4.7, 5.8, -0.2, 1.1, M.concrete);
  }
  for (const [face, out] of [[-1.4, -1], [1.3, 1]]) {   // concrete lattice box on the north and south faces
    const z = d => face + out * d, b = (x0, x1, y0, y1, d0, d1, m) => box(x0, x1, y0, y1, Math.min(z(d0), z(d1)), Math.max(z(d0), z(d1)), m);
    b(-1, 1, 5.2, 7.4, 0, 0.12, M.dark);
    for (const [x0, x1, y0, y1] of [[-1, -0.7, 5.2, 7.4], [0.7, 1, 5.2, 7.4], [-0.7, 0.7, 5.2, 5.55], [-0.7, 0.7, 7.05, 7.4]]) b(x0, x1, y0, y1, 0, 0.62, M.concrete);
    for (const x of [-0.25, 0.25]) b(x - 0.05, x + 0.05, 5.55, 7.05, 0.12, 0.42, M.concrete);
    for (const y of [6.05, 6.55]) b(-0.7, 0.7, y - 0.05, y + 0.05, 0.12, 0.42, M.concrete);
  }

  // ── curved booth facing outside ──
  const R = 2.15, BZ = 2.9;
  const half = (r, y0, y1, material, open_ = false) => add(new THREE.CylinderGeometry(r, r, y1 - y0, 28, 1, open_, -Math.PI / 2, Math.PI), material, 0, base + (y0 + y1) / 2, BZ);
  box(-R, R, -0.6, 1.0, 1.3, BZ, M.stone); half(R, -0.6, 1.0, M.stone);
  box(-R - 0.14, R + 0.14, 1.0, 1.2, 1.3, BZ, M.concrete); half(R + 0.14, 1.0, 1.2, M.concrete);
  box(-R + 0.08, R - 0.08, 1.2, 2.85, 1.3, BZ, M.glass); half(R - 0.08, 1.2, 2.85, M.glass);
  for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + i * Math.PI / 6; add(new THREE.BoxGeometry(0.09, 1.65, 0.09), M.frame, Math.sin(a) * (R - 0.04), base + 2.025, BZ + Math.cos(a) * (R - 0.04)).rotation.y = a; }
  for (const side of [-1, 1]) {   // a door on each side, with posts at the back of the booth
    const x = side * R;
    box(Math.min(x, x + side * 0.05), Math.max(x, x + side * 0.05), 0, 2.4, 1.55, 2.55, M.frame);
    box(x - 0.12, x + 0.12, -0.6, 3.0, 2.72, 2.96, M.stone);
  }
  box(-R - 0.3, R + 0.3, 2.85, 3.05, 1.3, BZ, M.concrete); half(R + 0.3, 2.85, 3.05, M.concrete);
  box(-R - 0.35, R + 0.35, 3.05, 4.05, 1.3, BZ, M.concrete); half(R + 0.35, 3.05, 4.05, M.concrete);
  const curved = (r, y0, y1, label, options) => half(r, y0, y1, text(label, Math.PI * r, y1 - y0, options), true);
  // The name stands on the concrete band as raised dark characters, the English line on the slab edge below (user
  // 2026-12-31: legible from the road). The band is taller than on site so that the characters can be read.
  curved(R + 0.37, 3.12, 3.98, '國立高雄師範大學', { color: '#2f2a24', background: '#e4dfd4', size: 0.76, fit: 0.5 });
  curved(R + 0.32, 2.85, 3.05, 'NATIONAL KAOHSIUNG NORMAL UNIVERSITY', { background: '#d9d4c9', size: 0.8 });

  // ── lantern pillars and flower pots on the outside ──
  for (const x of [-2.75, 2.75]) {
    box(x - 0.18, x + 0.18, -0.1, 1.45, 5.2, 5.56, M.concrete); box(x - 0.16, x + 0.16, 1.45, 1.8, 5.22, 5.54, M.dark);
  }
  const potGeo = new THREE.CylinderGeometry(0.24, 0.17, 0.3, 10), leafGeo = new THREE.IcosahedronGeometry(0.34, 0), bloomGeo = new THREE.IcosahedronGeometry(0.19, 0);
  const pot = (dx, dz, y, i) => {
    add(potGeo, M.pot, dx, y + 0.15, dz); add(leafGeo, M.leaf, dx, y + 0.55, dz);
    add(bloomGeo, i % 3 ? M.bloom : M.leaf, dx + (i % 2 ? 0.14 : -0.14), y + 0.74, dz + 0.08);
  };
  for (let i = 0; i < 9; i++) { const a = -1.25 + i * 2.5 / 8, x = Math.sin(a) * 2.9, z = BZ + 0.2 + Math.cos(a) * 3.5; pot(x, z, base + 0.07, i); }

  // ── plants on the neck of the teardrop, north of the 警衛室 ──
  [[-0.9, -9.4], [0.3, -9.2], [-1.5, -11.2], [0.1, -11.6], [-0.8, -13.4], [0, -15.2]].forEach(([x, z], i) => pot(x, z, at(x, z) - base + 0.2, i + 1));

  // ── name walls: stone face, white frame with a slot and an overhanging cap ──
  for (const [[a, b], label, side] of [[WEST_WALL, 'YEN CHAO CAMPUS', -1], [EAST_WALL, '燕巢校區', 1]]) {
    const y = Math.min(at(a, WALL_Z), at((a + b) / 2, WALL_Z), at(b, WALL_Z)) - base, z0 = WALL_Z - 0.3, z1 = WALL_Z + 0.3;
    box(a, b, y - 1.2, y + 1.95, z0, z1, M.rubble);
    for (const x of [a, (a + b) / 2, b]) box(x - 0.14, x + 0.14, y + 1.95, y + 2.45, z0, z1, M.white);
    box(a - 0.14, a + 0.14, y - 1.2, y + 1.95, z0 - 0.04, z1 + 0.04, M.white);
    box(b - 0.14, b + 0.14, y - 1.2, y + 1.95, z0 - 0.04, z1 + 0.04, M.white);
    box(a, b, y + 1.95, y + 2.08, z0 - 0.06, z1 + 0.06, M.white);
    box(a - 0.35, b + 0.35, y + 2.45, y + 2.75, z0 - 0.25, z1 + 0.35, M.white);
    const w = side < 0 ? 4.6 : 3.2, h = 0.5;
    add(new THREE.PlaneGeometry(w, h), text(label, w, h, { color: '#3f3a33', size: 0.82 }), (a + b) / 2, base + y + 1.5, z1 + 0.012).castShadow = false;
  }

  // ── curved planters on the campus side of the walls ──
  for (const side of [-1, 1]) {
    const arc = planterArc(side);
    for (let i = 1; i < arc.length; i++) {
      const [ax, az] = arc[i - 1], [bx, bz] = arc[i], mx = (ax + bx) / 2, mz = (az + bz) / 2, y = at(mx, mz);
      const kerb = add(new THREE.BoxGeometry(Math.hypot(bx - ax, bz - az) + 0.06, 1.1, 0.45), M.concrete, mx, y - 0.1, mz);
      kerb.rotation.y = -Math.atan2(bz - az, bx - ax);
      if (i % 2) pot(mx, mz, y + 0.45, i);
    }
    const [a, b] = side > 0 ? EAST_WALL : WEST_WALL, outer = side > 0 ? b : a;
    for (const [rx, rz, i] of [[1.3, 1.3, 1], [2.6, 0.9, 2], [1.0, 2.7, 3], [2.4, 2.4, 4]]) {
      const x = outer - side * rx, z = WALL_Z - rz; add(leafGeo, M.leaf, x, at(x, z) + 0.3, z).scale.set(1.7, 1.1, 1.7);
    }
  }

  // ── barriers, one a lane ──
  for (const [gx] of gates) {
    const side = Math.sign(gx - cx), post = side > 0 ? 3.7 : -4.6, length = side > 0 ? 5.6 : 6, y = at(post, WALL_Z) - base;
    box(post - 0.22, post + 0.22, y - 0.2, y + 1.1, 0.08, 0.52, M.yellow);
    box(post - 0.23, post + 0.23, y + 0.7, y + 0.95, 0.07, 0.53, M.dark);
    const arm = new THREE.Group(); arm.position.set(post, base + y + 1.0, WALL_Z);
    for (let i = 0; i < 8; i++) add(new THREE.BoxGeometry(length / 8, 0.11, 0.11), i % 2 ? M.white : M.red, side * length * (i + 0.5) / 8, 0, 0, arm);
    if (open) arm.rotation.z = side * 1.25;
    group.add(arm);
    for (const dz of [-1.6, -0.9, 1.5, 2.2]) box(post - 0.06, post + 0.06, y - 0.1, y + 0.75, dz - 0.06, dz + 0.06, M.yellow);
  }
  return { group, shell, materials: M };
}

// Painted words, arrows and the speed table on the forecourt, laid on the paving.
export function buildGateMarkings(THREE, { center, groundAt }) {
  const [cx, cz] = center, group = new THREE.Group(); group.name = 'yanchao-gate-markings';
  const paint = (w, h, draw) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return new THREE.MeshLambertMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  };
  // a sheet draped on the ground; turn = direction of travel, 0 = north
  const drape = (dx, dz, width, length, material, turn = 0) => {
    const g = new THREE.PlaneGeometry(width, length, 2, Math.max(2, Math.ceil(length))); g.rotateX(-Math.PI / 2); g.rotateY(turn);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = cx + dx + p.getX(i), z = cz + dz + p.getZ(i); p.setXYZ(i, x, groundAt(x, z) + 0.035, z); }
    g.computeVertexNormals(); group.add(new THREE.Mesh(g, material));
  };
  const words = label => paint(128, 128 * label.length * 2, (g, w, h) => {
    g.fillStyle = '#eceae2'; g.font = '700 118px "Noto Sans TC",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    [...label].forEach((ch, i) => { g.save(); g.translate(w / 2, (i + 0.5) * h / label.length); g.scale(1, 1.9); g.fillText(ch, 0, 0); g.restore(); });
  });
  const arrow = bend => paint(128, 512, g => {
    g.strokeStyle = g.fillStyle = '#eceae2'; g.lineWidth = 18; g.beginPath(); g.moveTo(64, 500);
    if (bend) { g.lineTo(64, 190); g.quadraticCurveTo(64, 110, 64 + bend * 30, 100); g.stroke(); g.beginPath(); g.moveTo(64 + bend * 62, 92); g.lineTo(64 + bend * 14, 50); g.lineTo(64 + bend * 24, 150); }
    else { g.lineTo(64, 150); g.stroke(); g.beginPath(); g.moveTo(64, 10); g.lineTo(100, 160); g.lineTo(28, 160); }
    g.fill();
  });
  // outside: the incoming lanes
  drape(6, 9, 1.3, 8.5, words('汽車靠左'));
  drape(8.6, 9, 1.3, 8.5, words('機車靠右'));
  drape(6, 3, 1.1, 2.8, arrow(0)); drape(8.6, 3, 1.1, 2.8, arrow(0));
  // Inside: everything below is placed on the NLSC orthophoto (campus metres). The words are read from a blurred
  // picture: 出口 is clear, 機車道 / 汽車道 are the likeliest reading.
  const heading = ([ax, az], [bx, bz]) => Math.atan2(ax - bx, az - bz);   // direction of travel from a to b
  const along = (from, to, width, material) => drape((from[0] + to[0]) / 2 - cx, (from[1] + to[1]) / 2 - cz, width, Math.hypot(to[0] - from[0], to[1] - from[1]), material, heading(from, to));
  const plain = color => paint(8, 8, g => { g.fillStyle = color; g.fillRect(0, 0, 8, 8); });
  const white = plain('#eceae2'), yellow = plain('#e3b33c'), kerb = plain('#b9b4a6');
  const line = (points, width = 0.15, material = white) => {
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, e = 0.03 / l;
      along([a[0] - (b[0] - a[0]) * e, a[1] - (b[1] - a[1]) * e], [b[0] + (b[0] - a[0]) * e, b[1] + (b[1] - a[1]) * e], width, material);
    }
  };
  // entering: left-turn arrows only (user 2026-12-31: no 機車請右轉, and the arrow on the east side turns left)
  along([-252.4, 485.4], [-251.6, 480.6], 1.6, arrow(-1));
  along([-268, 471], [-272.8, 469.9], 1.5, arrow(-1));
  // leaving: 出口 and an arrow from 師大路, then separate scooter and car lanes before the speed table
  along([-294.2, 465.8], [-291.9, 473.2], 1.3, words('出口'));
  along([-291.6, 474], [-290.3, 478.4], 1.2, arrow(0));
  along([-279.7, 509.3], [-278, 515.6], 1.15, words('機車道'));
  along([-277.4, 508.7], [-275.7, 515], 1.15, words('汽車道'));
  line([[-283.4, 494], [-281.3, 501.5], [-278.7, 510.8], [-277, 517]]);
  line([[-276.6, 518.6], [-275.2, 523.6]]);
  // edge line round the west side of the teardrop
  line(smoothLine([[-277.7, 481], [-279.3, 484.6], [-279.7, 488.4], [-278.4, 492.8], [-276.7, 496.8], [-275.1, 500.7], [-273.5, 504.5], [-272.1, 508.2], [-271.2, 511.6], [-270.7, 514.6]], 3));
  // 師大路 lines carried into the mouth, and the stop line and centre line of 清心路
  const s02 = (z, offset) => [-301.2 + 0.2926 * (z - 429.2) + offset * 1.042, z];
  for (const o of [-0.1, 0.1]) line([s02(441.6, o), s02(450, o), s02(459.5, o)], 0.1, yellow);
  line([s02(441.6, 4.95), s02(450, 4.95), s02(457.5, 4.95)]);
  line([s02(441.6, -4.95), s02(450, -4.95), s02(459, -4.95)]);
  line([[-229, 471.6], [-229, 475.9]], 0.4);
  for (const o of [-0.1, 0.1]) line([[-228.8, 476.27 + o], [-226, 476.32 + o], [-220, 476.37 + o], [-213.6, 476.41 + o]], 0.1, yellow);
  // concrete gutter along the free kerbs (west and southeast)
  line(smoothLine([[-297.2, 461.5], [-296.6, 464.5], [-294.8, 473], [-292.7, 481.5], [-289.7, 491.5], [-286.3, 502.5], [-283.3, 511.5], [-281.4, 517]], 3), 0.35, kerb);
  line(smoothLine([[-216, 481.05], [-219.6, 481.5], [-226.1, 484.55], [-233.15, 488.6], [-238.7, 493.25], [-242.5, 498.9], [-245.7, 504.4], [-248.6, 510.1], [-250.4, 514.9], [-251.8, 518.6]], 3), 0.35, kerb);
  // speed table across the west lane
  along([-281, 519.4], [-270, 516.1], 1.3, plain('#d8cdb4'));
  return group;
}

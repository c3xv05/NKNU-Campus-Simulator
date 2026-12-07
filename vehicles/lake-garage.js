// Lake-bed garage under 碧茵湖 at the dead end of road 492887729 (x≈365, z≈-61).
// Surface: a plain concrete "pump house" whose west door sinks into the ground as you approach.
// Inside, a turntable lift lowers you (and your car) 6.2 m while turning 90° to face the hall.
// Lower level: a modern residence-style car gallery (stone, walnut, LED coves, hologram desk,
// server racks, robot arm, lake window) with 30 bays. Every limited model is parked here;
// visitors may drive one randomly chosen limited model, developers may drive them all.
import { DRIVE_MODELS, buildVehicleMesh } from './garage-cars.js';

// World layout (metres; X east, Z south). The road reaches the door heading east.
const BX0 = 367.8, BX1 = 375.9, BZ0 = -65.45, BZ1 = -57.35, WT = 0.35;     // pump house shell
const CAB = { x0: 368.15, x1: 375.55, z0: -65.1, z1: -57.7 };               // lift shaft (square)
const CX = (CAB.x0 + CAB.x1) / 2, CZ = (CAB.z0 + CAB.z1) / 2, DISC_R = 3.55;
const DOOR = { z0: -63.9, z1: -58.9, h: 4.2 };
const APRON = { x0: 365.3, x1: 368.15, z0: DOOR.z0, z1: DOOR.z1 };
const PASS = { x0: 368.65, x1: 375.05, z0: -70.0, z1: CAB.z0 };            // lower passage to the hall
const HALL = { x0: 318, x1: 378, z0: -106, z1: -70 };                       // lower hall interior
const DROP = 6.2, CLEAR = 4.5, CAB_CEIL = 4.45, LIFT_TIME = 6.5;
const BAY_W = 3.4, NORTH_ROW = { x0: 321.5, n: 15, z: -102.6 }, SOUTH_ROW = { x0: 319.5, n: 14, z: -73.4 };
const TURNTABLE = { x: 347, z: -88, r: 3.5 };

// Terrain/plant cut covering the apron and the pump house (keeps terrain out of the shaft).
export const LAKE_GARAGE_CUT = [[366.8, -65.55], [376.0, -65.55], [376.0, -57.25], [366.8, -57.25]];

const inRect = (x, z, r, m = 0) => x >= r.x0 - m && x <= r.x1 + m && z >= r.z0 - m && z <= r.z1 + m;
const smooth = t => t * t * (3 - 2 * t);

function textTexture(THREE, w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export function createLakeGarage(THREE, scene, { walkHeight, garageCars, isDeveloper, toast = () => {} }) {
  const Ys = walkHeight(367.2, -61.4);               // road level at the dead end
  const Yg = Ys - DROP;                               // hall floor
  const outside = new THREE.Group(); outside.name = 'lake-pump-house'; scene.add(outside);
  const inside = new THREE.Group(); inside.name = 'lake-garage-hall'; inside.visible = false; scene.add(inside);
  const carGroup = new THREE.Group(); carGroup.name = 'lake-garage-cars'; scene.add(carGroup);
  const blockers = [];
  const walls = [];                                   // collision boxes {x0,x1,z0,z1,y0,y1}

  // ---------- materials ----------
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .8, ...o });
  const glow = color => new THREE.MeshBasicMaterial({ color });
  const M = {
    concrete: std(0x8e908b, { roughness: .95 }),
    concreteDark: std(0x6f716d, { roughness: .95 }),
    steel: std(0x7b8186, { metalness: .6, roughness: .45 }),
    shaft: std(0x2a2e33, { metalness: .5, roughness: .4, emissive: 0x0b0d10 }),
    disc: std(0x3a3f45, { metalness: .7, roughness: .3, emissive: 0x0d0f12 }),
    floor: std(0x6f6a63, { metalness: .25, roughness: .22, emissive: 0x1f1d1a }),
    stone: std(0xd8d2c8, { roughness: .6, emissive: 0x3c3934 }),
    walnut: std(0x5b3f2d, { roughness: .55, emissive: 0x1d140e }),
    ceiling: std(0x1c1f23, { roughness: .7, emissive: 0x0a0b0d }),
    brass: std(0xb99c6b, { metalness: .85, roughness: .3, emissive: 0x2a2216 }),
    fabric: std(0xb9ad9f, { roughness: .95, emissive: 0x2a2622 }),
    sage: std(0x8f9c90, { roughness: .95, emissive: 0x1f2420 }),
    rug: std(0xa3978b, { roughness: 1, emissive: 0x24211e }),
    black: std(0x15171a, { metalness: .4, roughness: .35 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xa9cfe0, metalness: .2, roughness: .05, transparent: true, opacity: .22, depthWrite: false }),
    leaf: std(0x5f7a5a, { roughness: .9, emissive: 0x141c13 }),
    white: glow(0xf6f1e6), cyan: glow(0x63e4ff), gold: glow(0xf0c879), red: glow(0xff3b3b), green: glow(0x7dffb0),
  };
  const ledMats = [0, 1, 2].map(() => new THREE.MeshBasicMaterial({ color: 0x5cff9d }));

  // ---------- geometry helpers ----------
  function slab(x0, x1, y0, y1, z0, z1, mat, group, { collide = false, block = false, shadow = true } = {}) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    m.castShadow = shadow; m.receiveShadow = true; group.add(m);
    if (collide) walls.push({ x0, x1, z0, z1, y0, y1 });
    if (block) blockers.push(m);
    return m;
  }
  // Many small boxes of one material in a single draw call.
  function merged(list, mat, group) {
    const pos = [], nor = [];
    const tmp = new THREE.Matrix4();
    for (const [x0, x1, y0, y1, z0, z1] of list) {
      const g = new THREE.BoxGeometry(Math.max(.001, x1 - x0), Math.max(.001, y1 - y0), Math.max(.001, z1 - z0)).toNonIndexed();
      g.applyMatrix4(tmp.makeTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
      pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); g.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; group.add(m); return m;
  }
  function cyl(r, h, mat, x, y, z, group, seg = 24) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat); m.position.set(x, y + h / 2, z); group.add(m); return m;
  }
  function panel(tex, w, h, x, y, z, rotY, group, basic = true) {
    const mat = basic ? new THREE.MeshBasicMaterial({ map: tex }) : new THREE.MeshStandardMaterial({ map: tex, roughness: .8 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.y = rotY; group.add(m); return m;
  }

  // ======================= SURFACE: pump house =======================
  const top = Ys + 5.4, roofIn = Ys + CAB_CEIL, base = Yg - .5;
  // Apron in front of the door (solid so its sides close the terrain cut) with low retaining walls.
  slab(366.8, BX0, Ys - 1.6, Ys, BZ0, BZ1, M.concreteDark, outside);
  slab(366.8, BX0, Ys, Ys + 1.3, BZ0, DOOR.z0 - .2, M.concrete, outside, { collide: true });
  slab(366.8, BX0, Ys, Ys + 1.3, DOOR.z1 + .2, BZ1, M.concrete, outside, { collide: true });
  // Walls: west (door), south, east; north is open below the hall ceiling for the passage.
  slab(BX0, BX0 + WT, base, top, BZ0, DOOR.z0, M.concrete, outside, { collide: true, block: true });
  slab(BX0, BX0 + WT, base, top, DOOR.z1, BZ1, M.concrete, outside, { collide: true, block: true });
  slab(BX0, BX0 + WT, Ys + DOOR.h, top, DOOR.z0, DOOR.z1, M.concrete, outside, { block: true });
  slab(BX0, BX0 + WT, base, Ys - .05, DOOR.z0, DOOR.z1, M.concrete, outside, { collide: true });
  slab(BX0, BX1, base, top, BZ1 - WT, BZ1, M.concrete, outside, { collide: true, block: true });
  slab(BX1 - WT, BX1, base, top, BZ0, BZ1, M.concrete, outside, { collide: true, block: true });
  slab(BX0, BX1, Yg + CLEAR, top, BZ0, BZ0 + WT, M.concrete, outside, { collide: true, block: true });
  slab(BX0, PASS.x0, base, Yg + CLEAR, BZ0, BZ0 + WT, M.concrete, outside, { collide: true });
  slab(PASS.x1, BX1, base, Yg + CLEAR, BZ0, BZ0 + WT, M.concrete, outside, { collide: true });
  // Roof with parapet and a vent box.
  slab(BX0 - .1, BX1 + .1, roofIn, top - .2, BZ0 - .1, BZ1 + .1, M.concreteDark, outside, { block: true });
  merged([[BX0 - .1, BX1 + .1, top - .2, top + .25, BZ0 - .1, BZ0 + .1], [BX0 - .1, BX1 + .1, top - .2, top + .25, BZ1 - .1, BZ1 + .1],
    [BX0 - .1, BX0 + .1, top - .2, top + .25, BZ0, BZ1], [BX1 - .1, BX1 + .1, top - .2, top + .25, BZ0, BZ1]], M.concrete, outside);
  slab(372.4, 374.6, top - .2, top + .9, -60.4, -58.6, M.steel, outside);
  merged(Array.from({ length: 6 }, (_, i) => [372.35, 374.65, top + .05 + i * .14, top + .1 + i * .14, -60.45, -58.55]), M.concreteDark, outside);
  // Horizontal formwork reveals on the facade.
  merged([1.35, 2.7, 4.05].flatMap(h => [[BX0 - .02, BX0, Ys + h, Ys + h + .04, BZ0, DOOR.z0], [BX0 - .02, BX0, Ys + h, Ys + h + .04, DOOR.z1, BZ1],
    [BX0, BX1, Ys + h, Ys + h + .04, BZ1, BZ1 + .02]]), M.concreteDark, outside);
  // Intake pipes into the lake on the north side.
  for (const px of [370, 373.4]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(.32, .32, 4.2, 18), M.steel);
    pipe.rotation.x = Math.PI / 2; pipe.position.set(px, Ys + 3.1, BZ0 - 2.0); outside.add(pipe);
    const flange = new THREE.Mesh(new THREE.CylinderGeometry(.46, .46, .12, 18), M.concreteDark);
    flange.rotation.x = Math.PI / 2; flange.position.set(px, Ys + 3.1, BZ0 - .06); outside.add(flange);
  }
  // Utility signage and a faint cyan scanner — the only hint of what is inside.
  const sign = textTexture(THREE, 512, 256, (g, w, h) => {
    g.fillStyle = '#e9e4d8'; g.fillRect(0, 0, w, h); g.fillStyle = '#3d4a52'; g.fillRect(0, 0, w, 62);
    g.fillStyle = '#fff'; g.font = 'bold 38px sans-serif'; g.textAlign = 'center'; g.fillText('碧茵湖 第二抽水站', w / 2, 45);
    g.fillStyle = '#3d4a52'; g.font = 'bold 34px sans-serif'; g.fillText('非工作人員禁止進入', w / 2, 130);
    g.font = '24px sans-serif'; g.fillStyle = '#6a6f70'; g.fillText('PUMP STATION No.2 · AUTHORIZED ONLY', w / 2, 190);
    g.strokeStyle = '#c3a24a'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
  });
  panel(sign, 1.6, .8, BX0 - .03, Ys + 2.2, DOOR.z1 + .8, -Math.PI / 2, outside, false);
  slab(BX0 - .08, BX0, Ys + DOOR.h + .25, Ys + DOOR.h + .3, -62.2, -60.6, M.cyan, outside, { shadow: false });
  const beacon = slab(BX0 - .12, BX0, top - .9, top - .7, DOOR.z0 - .6, DOOR.z0 - .4, M.red, outside, { shadow: false });

  // Door: a single slab that sinks into a slot below the threshold.
  const door = new THREE.Group(); outside.add(door);
  slab(BX0, BX0 + .22, Ys, Ys + DOOR.h, DOOR.z0, DOOR.z1, M.steel, door, { block: true });
  merged([0.6, 1.2, 1.8, 2.4, 3.0, 3.6].map(h => [BX0 - .015, BX0, Ys + h, Ys + h + .03, DOOR.z0 + .05, DOOR.z1 - .05]), M.concreteDark, door);
  slab(BX0 - .02, BX0 + WT, Ys - .02, Ys + .005, DOOR.z0, DOOR.z1, M.steel, outside, { shadow: false });  // threshold plate

  // Shaft lining (dark panels + vertical light strips) from the pit to the cabin ceiling.
  const L = .05;
  merged([[CAB.x0, CAB.x0 + L, Yg - .3, roofIn, CAB.z0, DOOR.z0], [CAB.x0, CAB.x0 + L, Yg - .3, roofIn, DOOR.z1, CAB.z1],
    [CAB.x0, CAB.x0 + L, Ys + DOOR.h, roofIn, DOOR.z0, DOOR.z1], [CAB.x0, CAB.x0 + L, Yg - .3, Ys - .05, DOOR.z0, DOOR.z1],
    [CAB.x1 - L, CAB.x1, Yg - .3, roofIn, CAB.z0, CAB.z1], [CAB.x0, CAB.x1, Yg - .3, roofIn, CAB.z1 - L, CAB.z1],
    [CAB.x0, PASS.x0, Yg - .3, roofIn, CAB.z0, CAB.z0 + L], [PASS.x1, CAB.x1, Yg - .3, roofIn, CAB.z0, CAB.z0 + L],
    [PASS.x0, PASS.x1, Yg + CLEAR, roofIn, CAB.z0, CAB.z0 + L],
    [CAB.x0, CAB.x1, roofIn - .05, roofIn, CAB.z0, CAB.z1]], M.shaft, outside);
  merged([[CAB.x1 - L - .03, CAB.x1 - L, Yg, roofIn - .1, -64.2, -64.1], [CAB.x1 - L - .03, CAB.x1 - L, Yg, roofIn - .1, -58.7, -58.6],
    [CAB.x0 + 1, CAB.x0 + 1.1, Yg, roofIn - .1, CAB.z1 - L - .03, CAB.z1 - L], [CAB.x1 - 1.1, CAB.x1 - 1, Yg, roofIn - .1, CAB.z1 - L - .03, CAB.z1 - L]], M.cyan, outside);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.2, .05, 8, 64), M.white); ring.rotation.x = Math.PI / 2; ring.position.set(CX, roofIn - .08, CZ); outside.add(ring);
  slab(CAB.x0, CAB.x1, Yg - .6, Yg - .3, CAB.z0, CAB.z1, M.black, outside);                            // pit floor
  // Fixed corner landings at both levels (square minus the turntable disc).
  const cornerShape = new THREE.Shape();
  const hw = (CAB.x1 - CAB.x0) / 2 - L;
  cornerShape.moveTo(-hw, -hw); cornerShape.lineTo(hw, -hw); cornerShape.lineTo(hw, hw); cornerShape.lineTo(-hw, hw); cornerShape.closePath();
  const hole = new THREE.Path(); hole.absarc(0, 0, DISC_R + .04, 0, Math.PI * 2, true); cornerShape.holes.push(hole);
  for (const y of [Ys, Yg]) {
    const g = new THREE.ExtrudeGeometry(cornerShape, { depth: .25, bevelEnabled: false, curveSegments: 48 });
    g.rotateX(Math.PI / 2); const m = new THREE.Mesh(g, M.disc); m.position.set(CX, y, CZ); m.receiveShadow = true; outside.add(m);
  }
  // Turntable lift platform.
  const lift = { y: Ys, angle: 0, level: 'top', moving: false, from: null, to: null, t: 0, carrying: false, armed: true, still: 0 };
  const platform = new THREE.Group(); outside.add(platform);
  const discMesh = new THREE.Mesh(new THREE.CylinderGeometry(DISC_R, DISC_R, .3, 64), M.disc); discMesh.position.y = -.15; discMesh.receiveShadow = true; platform.add(discMesh);
  const discRing = new THREE.Mesh(new THREE.TorusGeometry(DISC_R - .12, .035, 6, 72), M.cyan); discRing.rotation.x = Math.PI / 2; discRing.position.y = .01; platform.add(discRing);
  for (let i = 0; i < 4; i++) {                           // direction chevrons
    const c = new THREE.Mesh(new THREE.BoxGeometry(.7, .012, .12), M.cyan); c.position.set(0, .01, -1.2 - i * .45); platform.add(c);
  }
  const piston = new THREE.Mesh(new THREE.CylinderGeometry(.45, .45, 1, 24), M.steel); platform.add(piston);
  platform.position.set(CX, Ys, CZ);

  // ======================= LOWER LEVEL =======================
  const H0 = HALL, ceil = Yg + CLEAR;
  // Passage from the shaft to the hall.
  slab(PASS.x0, PASS.x1, Yg - .3, Yg, PASS.z0, PASS.z1, M.floor, inside);
  slab(PASS.x0 - .4, PASS.x0, Yg - .3, ceil + .4, PASS.z0, BZ0, M.stone, inside, { collide: true, block: true });
  slab(PASS.x1, PASS.x1 + .4, Yg - .3, ceil + .4, PASS.z0, BZ0, M.stone, inside, { collide: true, block: true });
  slab(PASS.x0 - .4, PASS.x1 + .4, ceil, ceil + .4, PASS.z0, BZ0, M.ceiling, inside, { block: true });
  merged([[PASS.x0 + .1, PASS.x0 + .14, Yg, Yg + .06, PASS.z0, PASS.z1], [PASS.x1 - .14, PASS.x1 - .1, Yg, Yg + .06, PASS.z0, PASS.z1],
    [CX - .06, CX + .06, ceil - .04, ceil, PASS.z0, PASS.z1]], M.cyan, inside);
  // Hall shell.
  slab(H0.x0, H0.x1, Yg - .3, Yg, H0.z0, H0.z1, M.floor, inside);
  slab(H0.x0 - .4, H0.x1 + .4, ceil, ceil + .4, H0.z0 - .4, H0.z1 + .4, M.ceiling, inside, { block: true });
  slab(H0.x0 - .4, H0.x0, Yg - .3, ceil, H0.z0 - .4, H0.z1 + .4, M.stone, inside, { collide: true, block: true });
  slab(H0.x1, H0.x1 + .4, Yg - .3, ceil, H0.z0 - .4, H0.z1 + .4, M.stone, inside, { collide: true, block: true });
  slab(H0.x0, H0.x1, Yg - .3, ceil, H0.z0 - .4, H0.z0, M.stone, inside, { collide: true, block: true });
  slab(H0.x0, PASS.x0, Yg - .3, ceil, H0.z1, H0.z1 + .4, M.stone, inside, { collide: true, block: true });
  slab(PASS.x1, H0.x1, Yg - .3, ceil, H0.z1, H0.z1 + .4, M.stone, inside, { collide: true, block: true });
  slab(PASS.x0, PASS.x1, ceil - .3, ceil, H0.z1, H0.z1 + .4, M.stone, inside);
  // Walnut slat wainscot along the north and south walls, with a warm LED cove above.
  const slats = [];
  for (let x = H0.x0 + .2; x < H0.x1 - .2; x += .32) {
    slats.push([x, x + .2, Yg, Yg + 2.6, H0.z0, H0.z0 + .12]);
    if (x < PASS.x0 - .3 || x > PASS.x1 + .1) slats.push([x, x + .2, Yg, Yg + 2.6, H0.z1 - .12, H0.z1]);
  }
  merged(slats, M.walnut, inside);
  merged([[H0.x0, H0.x1, Yg + 2.62, Yg + 2.66, H0.z0, H0.z0 + .16], [H0.x0, PASS.x0, Yg + 2.62, Yg + 2.66, H0.z1 - .16, H0.z1],
    [PASS.x1, H0.x1, Yg + 2.62, Yg + 2.66, H0.z1 - .16, H0.z1]], M.gold, inside);
  // Ceiling: linear LED runs over both aisles + perimeter coves.
  merged([[H0.x0 + 2, H0.x1 - 2, ceil - .05, ceil, -96.4, -96.2], [H0.x0 + 2, H0.x1 - 2, ceil - .05, ceil, -79.7, -79.5],
    [H0.x0 + 2, H0.x1 - 2, ceil - .05, ceil, -102.7, -102.5], [H0.x0 + 2, H0.x1 - 2, ceil - .05, ceil, -73.5, -73.3],
    [H0.x0 + .4, H0.x0 + .55, ceil - .05, ceil, H0.z0 + .5, H0.z1 - .5], [H0.x1 - .55, H0.x1 - .4, ceil - .05, ceil, H0.z0 + .5, H0.z1 - .5]], M.white, inside);
  // Floor markings: bay lines (white), aisle edge lines (cyan), lane arrows.
  const lines = [];
  for (let i = 0; i <= NORTH_ROW.n; i++) { const x = NORTH_ROW.x0 + i * BAY_W; lines.push([x - .05, x + .05, Yg, Yg + .012, -105.6, -99.6]); }
  for (let i = 0; i <= SOUTH_ROW.n; i++) { const x = SOUTH_ROW.x0 + i * BAY_W; lines.push([x - .05, x + .05, Yg, Yg + .012, -76.4, -70.4]); }
  merged(lines, M.white, inside);
  merged([[H0.x0 + .6, H0.x1 - .6, Yg, Yg + .014, -99.55, -99.45], [H0.x0 + .6, PASS.x0 - .3, Yg, Yg + .014, -76.45, -76.35],
    [324, 362, Yg, Yg + .014, -93.15, -93.05], [324, 362, Yg, Yg + .014, -82.95, -82.85]], M.cyan, inside);
  const turntable = new THREE.Group(); turntable.position.set(TURNTABLE.x, Yg, TURNTABLE.z); inside.add(turntable);
  const tt = new THREE.Mesh(new THREE.CylinderGeometry(TURNTABLE.r, TURNTABLE.r + .1, .14, 64), M.disc); tt.position.y = .07; turntable.add(tt);
  const ttRing = new THREE.Mesh(new THREE.TorusGeometry(TURNTABLE.r + .05, .04, 6, 80), M.cyan); ttRing.rotation.x = Math.PI / 2; ttRing.position.y = .15; turntable.add(ttRing);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(3.2, .07, 8, 80), M.white); halo.rotation.x = Math.PI / 2; halo.position.set(TURNTABLE.x, ceil - .12, TURNTABLE.z); inside.add(halo);
  const halo2 = new THREE.Mesh(new THREE.TorusGeometry(2.4, .04, 8, 80), M.gold); halo2.rotation.x = Math.PI / 2; halo2.position.set(TURNTABLE.x, ceil - .14, TURNTABLE.z); inside.add(halo2);

  // Lounge (west of the turntable): rug, L sofa, coffee table, armchairs, plants, floor lamp.
  slab(325, 338.5, Yg, Yg + .02, -92.4, -83.6, M.rug, inside, { shadow: false });
  slab(325.6, 334.6, Yg, Yg + .45, -92.2, -91.2, M.fabric, inside, { collide: true });
  slab(325.6, 334.6, Yg + .45, Yg + 1.0, -92.2, -91.9, M.fabric, inside);
  slab(325.6, 326.6, Yg, Yg + .45, -91.2, -86.0, M.fabric, inside, { collide: true });
  slab(325.6, 325.9, Yg + .45, Yg + 1.0, -91.2, -86.0, M.fabric, inside);
  merged([[326.8, 328.4, Yg + .45, Yg + .62, -91.15, -90.3], [328.6, 330.2, Yg + .45, Yg + .62, -91.15, -90.3], [330.4, 332, Yg + .45, Yg + .62, -91.15, -90.3],
    [326.7, 327.5, Yg + .45, Yg + .62, -89.9, -88.3]], M.sage, inside);
  slab(328.6, 332.4, Yg + .38, Yg + .45, -89.4, -87.2, M.black, inside, { collide: true });
  slab(328.8, 332.2, Yg, Yg + .38, -89.2, -87.4, M.brass, inside);
  for (const [x, z] of [[335.8, -88.6], [335.8, -85.8]]) {
    slab(x - .5, x + .5, Yg, Yg + .42, z - .5, z + .5, M.sage, inside, { collide: true });
    slab(x + .3, x + .5, Yg + .42, Yg + .95, z - .5, z + .5, M.sage, inside);
  }
  cyl(.03, 1.7, M.brass, 337.9, Yg, -91.8, inside, 8); const shade = cyl(.32, .4, M.gold, 337.9, Yg + 1.7, -91.8, inside);
  for (const [x, z] of [[324.6, -92.8], [338.9, -83.9], [361.4, -92.6]]) {
    cyl(.35, .55, M.walnut, x, Yg, z, inside, 16);
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(.75, 1), M.leaf); leaf.position.set(x, Yg + 1.25, z); leaf.scale.y = 1.3; inside.add(leaf);
    walls.push({ x0: x - .4, x1: x + .4, z0: z - .4, z1: z + .4, y0: Yg, y1: Yg + 2 });
  }
  // Bar counter along the west wall.
  slab(318.2, 319.4, Yg, Yg + 1.1, -95.8, -80.2, M.walnut, inside, { collide: true });
  slab(318.2, 319.6, Yg + 1.1, Yg + 1.16, -95.8, -80.2, M.stone, inside);
  merged([[319.4, 319.42, Yg + .08, Yg + .12, -95.6, -80.4]], M.gold, inside);
  // Media wall above the bar: welcome + garage status board.
  const board = textTexture(THREE, 1024, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#0d1a24'); gr.addColorStop(1, '#16283a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#2c5a74'; g.lineWidth = 2; for (let x = 0; x < w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    g.fillStyle = '#63e4ff'; g.font = 'bold 64px sans-serif'; g.fillText('碧茵湖 湖底車庫', 56, 110);
    g.fillStyle = '#d9cfbf'; g.font = '30px sans-serif'; g.fillText('BIYIN LAKE · PRIVATE GARAGE · LEVEL −1', 58, 160);
    g.fillStyle = '#f0c879'; g.font = 'bold 34px sans-serif'; g.fillText('車位 30 · 限定車款 8 · 旋轉升降平台 在線', 58, 250);
    g.fillStyle = '#9fe8c0'; g.font = '28px monospace';
    ['> 湖水壓力 ........ 正常', '> 防水閘門 ........ 密封', '> 充電樁陣列 ...... 30 / 30', '> 系統狀態 ........ ONLINE'].forEach((t, i) => g.fillText(t, 58, 320 + i * 42));
  });
  slab(318, 318.15, Yg + 1.6, Yg + 4.1, -95.2, -80.8, M.black, inside);
  const boardMesh = panel(board, 14, 2.3, 318.16, Yg + 2.85, -88, Math.PI / 2, inside);

  // Lake window along the upper north wall (animated water light).
  const water = textTexture(THREE, 512, 128, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2f7f95'); gr.addColorStop(1, '#0b2a3a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(190,240,255,${.05 + Math.random() * .12})`; g.lineWidth = 1 + Math.random() * 2; g.beginPath(); const x = Math.random() * w, y = Math.random() * h * .6; g.moveTo(x, y); g.quadraticCurveTo(x + 20, y + 8, x + 40 + Math.random() * 30, y + Math.random() * 6); g.stroke(); }
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(220,250,255,.35)'; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(40,70,40,.6)'; for (let x = 0; x < w; x += 12) { const hh = 10 + Math.random() * 30; g.fillRect(x, h - hh, 3, hh); }
  });
  water.wrapS = THREE.RepeatWrapping; water.repeat.set(6, 1);
  const lakeWindow = panel(water, 54, 1.3, 348, Yg + 3.4, H0.z0 + .13, 0, inside);
  merged([[321, 375, Yg + 2.7, Yg + 2.76, H0.z0 + .1, H0.z0 + .2], [321, 375, Yg + 4.04, Yg + 4.1, H0.z0 + .1, H0.z0 + .2]], M.brass, inside);
  merged(Array.from({ length: 10 }, (_, i) => { const x = 321 + i * 6; return [x - .04, x + .04, Yg + 2.7, Yg + 4.1, H0.z0 + .1, H0.z0 + .2]; }), M.brass, inside);

  // Charging posts at every bay (rear wall side) with a cyan status ring.
  const posts = [], postLeds = [];
  for (let i = 0; i < NORTH_ROW.n; i++) { const x = NORTH_ROW.x0 + (i + .5) * BAY_W; posts.push([x - .15, x + .15, Yg, Yg + 1.4, -105.75, -105.45]); postLeds.push([x - .16, x + .16, Yg + 1.05, Yg + 1.12, -105.46, -105.43]); }
  for (let i = 0; i < SOUTH_ROW.n; i++) { const x = SOUTH_ROW.x0 + (i + .5) * BAY_W; posts.push([x - .15, x + .15, Yg, Yg + 1.4, -70.55, -70.25]); postLeds.push([x - .16, x + .16, Yg + 1.05, Yg + 1.12, -70.57, -70.54]); }
  merged(posts, M.black, inside); merged(postLeds, M.cyan, inside);

  // Command desk + hologram table east of the turntable.
  slab(354.4, 360.6, Yg, Yg + .85, -84.2, -83.4, M.black, inside, { collide: true });
  slab(354.2, 360.8, Yg + .85, Yg + .9, -84.4, -83.2, M.brass, inside);
  const screens = textTexture(THREE, 768, 256, (g, w, h) => {
    g.fillStyle = '#07131c'; g.fillRect(0, 0, w, h);
    for (let p = 0; p < 3; p++) {
      const ox = p * 256 + 12; g.strokeStyle = '#63e4ff'; g.lineWidth = 2; g.strokeRect(ox, 12, 232, 232);
      g.beginPath(); for (let i = 0; i < 40; i++) g.lineTo(ox + 8 + i * 5.5, 160 - Math.sin(i * .4 + p) * 40 - Math.random() * 18); g.stroke();
      g.fillStyle = '#f0c879'; g.font = 'bold 22px monospace'; g.fillText(['LIFT', 'POWER', 'HULL'][p] + ' OK', ox + 14, 44);
      g.fillStyle = '#7dffb0'; for (let i = 0; i < 6; i++) g.fillRect(ox + 14 + i * 36, 200, 26, 24 - (i * 7 % 20));
    }
  });
  for (let i = 0; i < 3; i++) {
    const s = panel(screens, 1.75, .9, 355.5 + i * 2, Yg + 1.55, -83.75, 0, inside); s.material.map = screens.clone(); s.material.map.needsUpdate = true;
    s.material.map.repeat.set(1 / 3, 1); s.material.map.offset.set(i / 3, 0); s.rotation.y = (1 - i) * .25;
    slab(355.5 + i * 2 - .9, 355.5 + i * 2 + .9, Yg + 1.08, Yg + 2.02, -83.86, -83.81, M.black, inside, { shadow: false });
  }
  const holo = new THREE.Group(); holo.position.set(357.5, Yg, -89.5); inside.add(holo);
  cyl(1.3, .9, M.black, 0, 0, 0, holo, 40); cyl(1.35, .06, M.brass, 0, .9, 0, holo, 40);
  walls.push({ x0: 356.1, x1: 358.9, z0: -90.9, z1: -88.1, y0: Yg, y1: Yg + 1 });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.25, 1.9, 40, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x63e4ff, transparent: true, opacity: .12, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  beam.position.y = 1.9; holo.add(beam);
  const holoMat = new THREE.MeshBasicMaterial({ color: 0x7ff0ff, wireframe: true, transparent: true, opacity: .75 });
  const globe = new THREE.Mesh(new THREE.IcosahedronGeometry(.6, 2), holoMat); globe.position.y = 1.95; holo.add(globe);
  const orbit1 = new THREE.Mesh(new THREE.TorusGeometry(.95, .015, 6, 64), M.cyan); orbit1.position.y = 1.95; holo.add(orbit1);
  const orbit2 = new THREE.Mesh(new THREE.TorusGeometry(.8, .012, 6, 64), M.gold); orbit2.position.y = 1.95; holo.add(orbit2);
  const scanRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, .02, 6, 64), M.cyan); scanRing.rotation.x = Math.PI / 2; holo.add(scanRing);

  // Server racks along the east wall with blinking status LEDs.
  const racks = [], leds = [[], [], []];
  for (let k = 0; k < 6; k++) {
    const z0 = -97.5 + k * 1.25;
    racks.push([376.6, 378, Yg, Yg + 2.3, z0, z0 + 1.1]);
    for (let r = 0; r < 9; r++) for (let c = 0; c < 4; c++) leds[(r * 4 + c + k) % 3].push([376.57, 376.6, Yg + .35 + r * .2, Yg + .4 + r * .2, z0 + .15 + c * .22, z0 + .2 + c * .22]);
  }
  merged(racks, M.black, inside); leds.forEach((l, i) => merged(l, ledMats[i], inside));
  walls.push({ x0: 376.6, x1: 378, z0: -97.5, z1: -89.85, y0: Yg, y1: Yg + 2.3 });
  merged([[376.5, 376.55, Yg + 2.35, Yg + 2.4, -97.5, -89.9]], M.cyan, inside);

  // Robot arm at the detailing corner (north-east).
  const arm = new THREE.Group(); arm.position.set(375.6, Yg, -101.2); inside.add(arm);
  cyl(.5, .35, M.black, 0, 0, 0, arm, 24);
  const yawJ = new THREE.Group(); yawJ.position.y = .35; arm.add(yawJ); cyl(.32, .4, M.steel, 0, 0, 0, yawJ, 20);
  const shoulder = new THREE.Group(); shoulder.position.y = .55; yawJ.add(shoulder);
  const up = slab(-.14, .14, 0, 1.5, -.14, .14, M.white, shoulder, { shadow: false }); up.material = new THREE.MeshStandardMaterial({ color: 0xe9e6df, roughness: .4, emissive: 0x2b2a27 });
  const elbow = new THREE.Group(); elbow.position.y = 1.5; shoulder.add(elbow);
  const fore = slab(-.11, .11, 0, 1.2, -.11, .11, M.steel, elbow, { shadow: false }); fore.material = up.material;
  const tip = new THREE.Mesh(new THREE.SphereGeometry(.12, 12, 8), M.cyan); tip.position.y = 1.25; elbow.add(tip);
  walls.push({ x0: 375, x1: 376.2, z0: -101.8, z1: -100.6, y0: Yg, y1: Yg + 2 });

  // Security arch at the passage mouth.
  merged([[PASS.x0 + .05, PASS.x0 + .2, Yg, ceil - .3, -70.2, -69.9], [PASS.x1 - .2, PASS.x1 - .05, Yg, ceil - .3, -70.2, -69.9],
    [PASS.x0 + .05, PASS.x1 - .05, ceil - .45, ceil - .3, -70.2, -69.9]], M.cyan, inside);
  const laser = slab(PASS.x0 + .2, PASS.x1 - .2, 0, .02, -70.07, -70.03, M.red, inside, { shadow: false });

  // ======================= cars =======================
  const limited = DRIVE_MODELS.filter(m => m.limited), regular = DRIVE_MODELS.filter(m => !m.limited);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const bays = [];
  for (let i = 0; i < NORTH_ROW.n; i++) bays.push({ x: NORTH_ROW.x0 + (i + .5) * BAY_W, z: NORTH_ROW.z, yaw: Math.PI, row: 'n', i });
  for (let i = 0; i < SOUTH_ROW.n; i++) bays.push({ x: SOUTH_ROW.x0 + (i + .5) * BAY_W, z: SOUTH_ROW.z, yaw: 0, row: 's', i });
  const truck = limited.find(m => m.id === 'super-truck') || limited[0];
  const supercars = limited.filter(m => m !== truck);
  const cars = [];
  function park(spec, x, z, yaw, color = pick(spec.colors)) {
    const built = buildVehicleMesh(THREE, spec.id, color);
    if (!built) return null;
    const mesh = built.mesh; mesh.traverse(o => { if (o.isMesh) o.castShadow = false; });
    mesh.position.set(x, Yg, z); mesh.rotation.y = yaw; carGroup.add(mesh);
    if (mesh.userData.headMat) mesh.userData.headMat.emissiveIntensity = .4;
    const car = { id: 'lake-' + spec.id + '-' + cars.length, spec, color, mesh, x, y: Yg, z, yaw, steer: 0, secret: true,
      label: `${spec.label}（${spec.limited ? '限定 · ' : ''}極速 ${spec.maxKmh} km/h）` };
    cars.push(car); garageCars.cars.push(car); return car;
  }
  // North row: the seven limited supercars in the middle bays; regular cars elsewhere. One bay per row stays free.
  for (const b of bays) {
    if (b.row === 'n' && b.i >= 4 && b.i < 4 + supercars.length) park(supercars[b.i - 4], b.x, b.z, b.yaw);
    else if ((b.row === 'n' && b.i === 0) || (b.row === 's' && b.i === SOUTH_ROW.n - 1)) continue;
    else { const s = pick(regular); park(s, b.x, b.z, b.yaw, pick(s.colors)); }
  }
  const showcase = park(truck, TURNTABLE.x, TURNTABLE.z, 0);
  const lakeLimited = cars.filter(c => c.spec.limited);
  const allowed = pick(lakeLimited);
  allowed.label = `${allowed.spec.label}（限定 · 極速 ${allowed.spec.maxKmh} km/h · 今日開放駕駛）`;
  // Highlight the car visitors may drive: a gold floor ring and a floating tag.
  const allowedRing = new THREE.Mesh(new THREE.TorusGeometry(3.0, .06, 6, 80), M.gold); allowedRing.rotation.x = Math.PI / 2; allowedRing.position.set(allowed.x, Yg + .03, allowed.z); inside.add(allowedRing);
  const tagTex = textTexture(THREE, 512, 128, (g, w, h) => {
    g.fillStyle = 'rgba(20,28,34,.85)'; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 28); g.fill(); g.strokeStyle = '#f0c879'; g.lineWidth = 5; g.stroke();
    g.fillStyle = '#f0c879'; g.font = 'bold 44px sans-serif'; g.textAlign = 'center'; g.fillText('★ 今日開放駕駛', w / 2, 62); g.fillStyle = '#e8e2d6'; g.font = '30px sans-serif'; g.fillText(allowed.spec.label, w / 2, 104);
  });
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tagTex, depthWrite: false })); tag.scale.set(3.2, .8, 1); tag.position.set(allowed.x, Yg + 3.0, allowed.z); inside.add(tag);

  function canDrive(car) { return !car?.secret || isDeveloper() || car === allowed; }

  // ======================= access: keypad + hidden clues =======================
  // Developers walk straight in. Visitors need the door code: the school's founding year and
  // month (民國43年7月 省立高雄女子師範學校 → 195407), pieced together from notes hidden on campus.
  // Only a hash is kept here; this is a game puzzle, not a security boundary.
  const CODE_HASH = '178fdb8c9732e1b8c33c1a9be8136c41ad2c3802069a994b306f1f0e25043611';
  const KEY = 'nknu-lake-garage';
  const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; } })();
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch {} };
  saved.found = Array.isArray(saved.found) ? saved.found : [];
  const access = () => isDeveloper() || saved.unlocked === true;
  const CLUES = [
    { id: 'gate', at: [-279.8, 510.4], title: '紙條 1 · 大門', text: '碧茵湖邊那間抽水站，從來沒抽過水。鐵門的密碼，是這所學校的「生日」。' },
    { id: 'library', at: [-12.5, -46], title: '紙條 2 · 圖資大樓', text: '這所大學最早是一所「女子師範學校」，創立於民國 43 年。（民國年 ＋ 1911 ＝ 西元年）' },
    { id: 'canteen', at: [-230.3, -36.6], title: '紙條 3 · 歸燕食巢', text: '校史沿革的第一格寫著：「43年7月 省立高雄女子師範學校」。' },
    { id: 'lake', at: [348, -58.5], title: '紙條 4 · 湖邊小路', text: '門禁格式：西元年 4 位 ＋ 月份 2 位，共 6 個數字。沿著這條路走到底。' },
  ];
  const paperMat = new THREE.MeshStandardMaterial({ color: 0xefe6d2, roughness: .9, emissive: 0x3a3428, side: THREE.DoubleSide });
  const stakeMat = std(0x6b5440, { roughness: .9 });
  const sparkMat = new THREE.SpriteMaterial({ color: 0xf6dc9a, transparent: true, opacity: .6, depthWrite: false, blending: THREE.AdditiveBlending });
  for (const c of CLUES) {
    const [x, z] = c.at, y = walkHeight(x, z);
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = (x * 7 + z * 3) % 6; scene.add(g);
    slab(-.04, .04, 0, .85, -.04, .04, stakeMat, g, { shadow: false });
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(.32, .24), paperMat); paper.position.set(0, .8, .05); paper.rotation.x = -.35; g.add(paper);
    const spark = new THREE.Sprite(sparkMat); spark.scale.setScalar(.35); spark.position.set(0, 1.05, .05); g.add(spark);
    c.y = y; c.spark = spark;
  }
  // Keypad beside the door.
  const padTex = textTexture(THREE, 128, 192, (g, w, h) => {
    g.fillStyle = '#1b2228'; g.fillRect(0, 0, w, h); g.fillStyle = '#63e4ff'; g.fillRect(12, 12, w - 24, 30);
    g.font = 'bold 22px monospace'; g.textAlign = 'center';
    for (let i = 0; i < 12; i++) { const r = Math.floor(i / 3), col = i % 3; g.fillStyle = '#3b464e'; g.fillRect(14 + col * 36, 56 + r * 33, 30, 27); g.fillStyle = '#e8e2d6'; g.fillText('123456789*0#'[i], 29 + col * 36, 77 + r * 33); }
  });
  panel(padTex, .3, .45, BX0 - .02, Ys + 1.35, DOOR.z0 - .55, -Math.PI / 2, outside);
  const padLed = slab(BX0 - .04, BX0, Ys + 1.62, Ys + 1.65, DOOR.z0 - .62, DOOR.z0 - .48, M.red, outside, { shadow: false });

  function nearClue(p) { return CLUES.find(c => Math.hypot(p.x - c.at[0], p.z - c.at[1]) < 2.4 && Math.abs(p.y - c.y) < 2.5) || null; }
  function readClue(c) {
    if (!saved.found.includes(c.id)) { saved.found.push(c.id); store(); }
    return `<strong>📜 ${c.title}</strong><div>${c.text}</div><small>已找到線索 ${saved.found.length} / ${CLUES.length}</small>`;
  }
  function nearKeypad(p) { return !access() && p.x < BX0 + .2 && p.x > BX0 - 6 && Math.abs(p.z - CZ) < 4.5 && Math.abs(p.y - Ys) < 2; }

  // Keypad dialog (Morandi palette, matching the room-search dialog).
  const dlg = document.createElement('dialog'); dlg.id = 'lakeKeypad';
  dlg.style.cssText = 'overflow:hidden;color:#f4f1ea;background:#56625d;border:1px solid #a39c8f;border-radius:20px;padding:18px;width:min(400px,94vw);box-shadow:0 20px 70px #0008';
  dlg.innerHTML = `<form method="dialog" style="display:grid;gap:10px">
    <div style="display:flex;justify-content:space-between;align-items:center"><strong style="font-size:18px">🔒 抽水站門禁</strong><button value="cancel" type="submit" style="padding:6px 12px;min-height:36px">✕</button></div>
    <p style="margin:0;font-size:13px;line-height:1.6;color:#e8e2d6">請輸入 6 位數字門禁密碼。</p>
    <input id="lakeCode" inputmode="numeric" autocomplete="off" maxlength="6" pattern="[0-9]*" placeholder="••••••" aria-label="門禁密碼"
      style="width:100%;min-width:0;box-sizing:border-box;font:inherit;font-size:26px;letter-spacing:10px;text-align:center;padding:10px;border-radius:11px;border:1px solid #a39c8f;background:#f4f6f2;color:#14232b">
    <p id="lakeMsg" role="status" style="margin:0;min-height:20px;font-size:13px;color:#e8cfc2"></p>
    <button id="lakeEnter" value="default" type="submit">確認</button>
    <details><summary style="cursor:pointer;font-size:13px">📜 已找到的線索</summary><div id="lakeClues" style="font-size:12px;line-height:1.7;margin-top:6px"></div></details>
  </form>`;
  document.body.append(dlg);
  dlg.addEventListener('keydown', e => e.stopPropagation());
  dlg.addEventListener('keyup', e => e.stopPropagation());
  const codeInput = dlg.querySelector('#lakeCode'), msg = dlg.querySelector('#lakeMsg');
  let wrong = 0;
  async function sha(text) {
    if (!globalThis.crypto?.subtle) return null;
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  async function tryCode(code) {
    if ((await sha(code.trim())) === CODE_HASH) { saved.unlocked = true; store(); return true; }
    return false;
  }
  dlg.querySelector('form').addEventListener('submit', async e => {
    if (e.submitter?.value === 'cancel') return;
    e.preventDefault();
    if (await tryCode(codeInput.value)) { dlg.close(); toast('🔓 密碼正確 · 鐵門開啟，歡迎來到湖底車庫', 3000); return; }
    wrong++; codeInput.value = '';
    msg.textContent = wrong >= 3 ? `密碼錯誤（${wrong} 次）· 提示：線索藏在大門、圖資大樓、歸燕食巢與湖邊小路` : '密碼錯誤';
  });
  function openKeypad() {
    if (access()) return;
    const list = CLUES.filter(c => saved.found.includes(c.id));
    dlg.querySelector('#lakeClues').innerHTML = list.length ? list.map(c => `<div><b>${c.title}</b>：${c.text}</div>`).join('') : '還沒有找到任何線索。校園裡藏著幾張紙條……';
    msg.textContent = ''; codeInput.value = ''; dlg.showModal(); codeInput.focus();
  }

  // ======================= queries =======================
  function supportAt(x, z, y) {
    if (inRect(x, z, CAB)) return Math.abs(y - lift.y) < 1.0 && (!lift.moving || lift.carrying) ? lift.y : null;
    if (Math.abs(y - Ys) < 1.6 && inRect(x, z, APRON)) return Ys;
    if (Math.abs(y - Yg) < 1.6 && (inRect(x, z, PASS) || inRect(x, z, HALL))) return Yg;
    return null;
  }
  function inGarage(x, z, y) {
    return (inRect(x, z, CAB) && y > Yg - 1 && y < Ys + 3) || (Math.abs(y - Yg) < 2.5 && (inRect(x, z, PASS) || inRect(x, z, HALL)));
  }
  const underground = (x, z, y) => inGarage(x, z, y) && y < Ys - 1;
  function circleRect(x, z, r, b) { const dx = Math.max(b.x0 - x, 0, x - b.x1), dz = Math.max(b.z0 - z, 0, z - b.z1); return dx * dx + dz * dz < r * r; }
  let doorOpen = 0;
  function blocked(x, z, r, y) {
    if (x < 300 || x > 400 || z < -120 || z > -50) return false;
    for (const w of walls) if (y < w.y1 - .2 && y + 1.7 > w.y0 && circleRect(x, z, r, w)) return true;
    if (doorOpen < .9 && Math.abs(y - Ys) < 1.6 && circleRect(x, z, r, { x0: BX0, x1: BX0 + WT, z0: DOOR.z0, z1: DOOR.z1 })) return true;
    if (circleRect(x, z, r, CAB) && (Math.abs(y - Ys) < 1.6 || Math.abs(y - Yg) < 1.6)) {
      const here = Math.abs(y - lift.y) < 1.0 && (!lift.moving || lift.carrying);
      if (!here) return true;
    }
    return false;
  }

  // ======================= per-frame =======================
  function start(level, carrying) {
    lift.moving = true; lift.from = lift.level; lift.to = level; lift.t = 0; lift.carrying = carrying; lift.still = 0;
    if (carrying) toast(level === 'bottom' ? '⬇ 旋轉升降平台啟動：下降至湖底車庫' : '⬆ 旋轉升降平台啟動：返回地面', 3000);
    else toast('呼叫升降平台中…', 2200);
  }
  let clock = 0, wasInside = false;
  function update(dt, p, speed, air, driving = null) {
    clock += dt;
    let ride = null;
    const onDisc = Math.hypot(p.x - CX, p.z - CZ) < 3.1 && Math.abs(p.y - lift.y) < .6;
    if (lift.moving) {
      const prevY = lift.y, prevA = lift.angle;
      lift.t = Math.min(1, lift.t + dt / LIFT_TIME);
      const s = smooth(lift.t), goingDown = lift.to === 'bottom';
      lift.y = goingDown ? Ys + (Yg - Ys) * s : Yg + (Ys - Yg) * s;
      lift.angle = goingDown ? s * Math.PI / 2 : (1 - s) * Math.PI / 2;
      if (lift.carrying) ride = { cx: CX, cz: CZ, da: lift.angle - prevA, y: lift.y, dy: lift.y - prevY };
      if (lift.t >= 1) {
        lift.moving = false; lift.level = lift.to;
        if (lift.carrying) { lift.armed = false; toast(lift.level === 'bottom' ? '已抵達湖底車庫 · 歡迎回來' : '已回到地面', 2400); }
        lift.carrying = false;
      }
    } else {
      if (onDisc && lift.armed && Math.abs(speed) < .35 && !air) { lift.still += dt; if (lift.still > 1.0) start(lift.level === 'top' ? 'bottom' : 'top', true); }
      else lift.still = 0;
      if (!inRect(p.x, p.z, CAB)) lift.armed = true;
      const level = Math.abs(p.y - Ys) < 1.6 ? 'top' : Math.abs(p.y - Yg) < 1.6 ? 'bottom' : null;
      if (level && level !== lift.level && inRect(p.x, p.z, CAB, 4.5) && !inRect(p.x, p.z, CAB)) start(level, false);
    }
    platform.position.y = lift.y; platform.rotation.y = lift.angle;
    const stroke = Math.max(.01, lift.y - Yg); piston.scale.y = stroke; piston.position.y = -.3 - stroke / 2;
    // Door sinks when someone is near at road level (or riding the lift).
    const nearDoor = (access() && Math.hypot(p.x - BX0, p.z - CZ) < 18 && Math.abs(p.y - Ys) < 4) || inRect(p.x, p.z, CAB);
    padLed.material = access() ? M.green : M.red;
    for (const c of CLUES) c.spark.material.opacity = .35 + .3 * Math.sin(clock * 2.5 + c.at[0]);
    doorOpen = Math.max(0, Math.min(1, doorOpen + (nearDoor ? 1 : -1) * dt / .9));
    door.position.y = -smooth(doorOpen) * (DOOR.h + .1);
    beacon.visible = Math.sin(clock * 4) > 0;

    const ins = inGarage(p.x, p.z, p.y);
    const showHall = ins || (inRect(p.x, p.z, CAB, 6) && p.y < Ys + 3);
    inside.visible = showHall;
    for (const c of cars) c.mesh.visible = showHall || !inRect(c.x, c.z, HALL);
    if (showHall) {
      water.offset.x = (water.offset.x + dt * .012) % 1;
      globe.rotation.y += dt * .5; globe.rotation.x += dt * .15; orbit1.rotation.x = clock * .7; orbit1.rotation.y = clock * .4; orbit2.rotation.z = clock * .9; orbit2.rotation.x = 1 + clock * .3;
      scanRing.position.y = 1.0 + (Math.sin(clock * 1.4) * .5 + .5) * 1.8; beam.material.opacity = .09 + .05 * Math.sin(clock * 3);
      ledMats.forEach((m, i) => m.color.setHex(Math.sin(clock * (2 + i) + i * 2) > -.2 ? 0x5cff9d : (i === 1 ? 0xffb347 : 0x1d3324)));
      laser.position.y = Yg + .3 + (Math.sin(clock * 1.7) * .5 + .5) * (CLEAR - .9);
      yawJ.rotation.y = Math.sin(clock * .5) * 1.2; shoulder.rotation.x = -.5 + Math.sin(clock * .7) * .25; elbow.rotation.x = 1.1 + Math.sin(clock * .9) * .35;
      halo.material.color.setHSL(.53, .9, .7 + .1 * Math.sin(clock * 2));
      allowedRing.scale.setScalar(1 + .04 * Math.sin(clock * 3)); tag.position.set(allowed.x, Yg + 3.0 + .1 * Math.sin(clock * 2), allowed.z);
      tag.visible = allowedRing.visible = inRect(allowed.x, allowed.z, HALL) && !isDeveloper();
      allowedRing.position.set(allowed.x, Yg + .03, allowed.z);
      // Showcase turntable keeps turning while its car sits on it.
      turntable.rotation.y += dt * .25;
      if (showcase && Math.hypot(showcase.x - TURNTABLE.x, showcase.z - TURNTABLE.z) < .3 && driving !== showcase) {
        showcase.yaw += dt * .25; showcase.mesh.rotation.y = showcase.yaw;
      }
    }
    if (ins && !wasInside && !isDeveloper()) toast(`湖底車庫 · 今日開放駕駛：${allowed.spec.label}（其餘限開發者）`, 3200);
    wasInside = ins;
    return ride;
  }
  function cameraFloor(px, pz, py) {
    if (!inGarage(px, pz, py)) return null;
    return inRect(px, pz, CAB) ? lift.y : Yg;
  }
  return {
    supportAt, blocked, update, canDrive, access, nearClue, readClue, nearKeypad, openKeypad, tryCode, dialogOpen: () => dlg.open,
    // For the 抽水站之謎 quest (npcs.js): where the notes stand and where to type the code.
    clueSpots: () => CLUES.map(c => ({ id: c.id, title: c.title, x: c.at[0], y: c.y, z: c.at[1], found: saved.found.includes(c.id) })),
    keypadSpot: { x: BX0 - 2, y: Ys, z: CZ },
    clues: () => ({ found: [...saved.found], total: CLUES.length, unlocked: saved.unlocked === true }), cameraFloor, blockers, cars, allowed,
    inside: inGarage, underground,
    footprint: LAKE_GARAGE_CUT, levels: { surface: Ys, hall: Yg },
    lift: () => ({ ...lift }), doorOpen: () => doorOpen,
  };
}

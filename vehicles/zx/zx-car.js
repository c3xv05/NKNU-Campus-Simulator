// ZX: the user's fully custom car (2026-12-13). Its body, cabin and screens are modelled in Blender
// (vehicles/zx/blender/zx_car.py) and exported to vehicles/zx/ZX.glb; this module only loads that file
// and wires it to the campus driving code. It does not use drive-cockpit.js: the first-person view looks
// through ZX's own modelled cabin. Units are metres, front is -Z, ground is Y = 0.
//
// Its V8 sound is in zx-sound.js. It is the owner's car (ownerOnly) and may leave the campus gates (user 2026-12-23);
// zx-cabin.js connects it to drive.html and heping.html. Where it parks is still undecided.

import { createZxScreen, createZxEngine, createZxConsole, createZxPassenger, MAX_RPM, speedMax } from './zx-screens.js';
import { createZxSound } from './zx-sound.js';
import { createZxMirrors } from './zx-mirror.js';
import { finishZxMaterials } from './zx-materials.js';

const KMH = 1 / 3.6;
const GLB_URL = new URL('./ZX.glb', import.meta.url).href;

export const ZX_SPEC = {
  id: 'zx', label: 'ZX', style: 'limited', limited: true, ownerOnly: true, ownCockpit: true,
  len: 4.40, wid: 2.02, h: 1.22, maxKmh: 100, topSpeed: 100 * KMH, accel: 18.5,
  // off campus (user 2026-12-23): like a real twin-turbo V8 mid-engine car, 332 km/h. Full-throttle acceleration in
  // m/s² is grip, then power / speed, minus air drag (0–200 km/h in 6.3 s, 0–300 in 20 s); on campus it stays at 100.
  roadTop: 332 * KMH, roadDrag: v => 0.000372 * v * v, roadAccel: v => Math.min(18.5, 291 / Math.max(1, v)) - 0.000372 * v * v,
  colors: [0x6fa8c8], paint: 0x6fa8c8,
  // driver's eye in the car frame (left seat), used by the first-person view
  eye: [-0.40, 1.03, 0.30],
};

// Blender frame -> game frame: glTF (Y-up) already maps Blender (x, y, z) to (x, z, -y);
// turning that by +90 degrees about Y puts the car's nose (Blender +X) on game -Z.
const MODEL_YAW = Math.PI / 2;
// steering-wheel column axis in the glTF frame (the wheel's face normal toward the driver)
const COLUMN_AXIS = [-Math.cos(0.38), Math.sin(0.38), 0];
// dial needles turn about the strip's normal (it leans back 0.20 rad): 270 degrees from zero to full scale
const DIAL_AXIS = [-Math.cos(0.20), Math.sin(0.20), 0], DIAL_SWEEP = 270 * Math.PI / 180;
const LEVER_TILT = 0.42;   // about the car's lateral axis, glTF frame
const WHEEL_RATIO = 5.2;   // steering-wheel turns per front-wheel angle
// scissor doors: Blender opens them with Euler YXZ (x = -s*9 deg, y = 80 deg) about the hinge; in the glTF
// frame that is Rx(x) * Rz(-y). Opening takes 1.2 s (user 2026-12-13).
const DOOR_OPEN = { lift: 80 * Math.PI / 180, splay: 9 * Math.PI / 180 };
const ROOF_KEY = 'nknu-zx-open', savedOpen = () => { try { return sessionStorage.getItem(ROOF_KEY) === '1'; } catch { return false; } };
export const DOOR_SECONDS = 1.2;
// folding targa (user 2026-12-15, option A): the black roof bar behind the seats lifts as a stowage lid,
// the rear half of the panel slides back under it, the front half folds over on top, the lid closes.
// Keyframes in the glTF frame (x forward, y up): [t, dx, dy, rotZ] relative to each part's rest pose.
export const ROOF_SECONDS = 3.0;
const ROOF_KEYS = {
  lid:   [[0, 0, 0, 0], [0.18, 0, 0, 0.66], [0.80, 0, 0, 0.66], [1, 0, 0, 0]],
  rear:  [[0, 0, 0, 0], [0.18, 0, 0.035, 0], [0.50, -0.385, -0.20, 0], [1, -0.385, -0.20, 0]],
  front: [[0, 0, 0, 0], [0.18, 0, 0.035, 0], [0.45, -0.39, 0.06, 0], [0.62, -0.60, 0.22, -Math.PI / 2],
          [0.80, -0.78, -0.12, -Math.PI], [1, -0.78, -0.12, -Math.PI]],
};
function sampleKeys(keys, t) {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1], u = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0] || 1)));
  const e = u * u * (3 - 2 * u);
  return [1, 2, 3].map(k => a[k] + (b[k] - a[k]) * e);
}

let gltfPromise = null;
function loadGltf() {
  if (!gltfPromise) {
    // dynamic import: GLTFLoader imports the bare 'three' specifier, mapped by the page's importmap
    gltfPromise = import('../../vendor/three/examples/jsm/loaders/GLTFLoader.js')
      .then(({ GLTFLoader }) => new Promise((resolve, reject) => new GLTFLoader().load(GLB_URL, resolve, undefined, reject)));
    gltfPromise.catch(err => { console.error('ZX.glb failed to load', err); gltfPromise = null; });
  }
  return gltfPromise;
}

export function buildZxMesh(THREE, spec = ZX_SPEC) {
  const g = new THREE.Group();
  g.name = 'limited-zx';
  // headlight material placeholder until the model arrives (the driving code sets its emissive intensity)
  const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf6f4ee, emissiveIntensity: 0.4 });
  const frontPivots = [], spinMeshes = [];
  const state = { engine: createZxEngine(), screen: null, screenAge: 1, console: null, lever: null, mirror: null, pass: null, sound: null, needles: {}, trip: 0, setDaylight: null, roofOn: !savedOpen(), roof: savedOpen() ? 1 : 0, roofRig: null, roofParts: [], steeringWheel: null, axis: new THREE.Vector3(...COLUMN_AXIS).normalize(),
    doors: { L: { node: null, open: 0, target: 0, side: 1 }, R: { node: null, open: 0, target: 0, side: -1 } } };
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
  const dialAxis = new THREE.Vector3(...DIAL_AXIS).normalize(), needleAt = { rpm: 0, speed: 0 };
  const turnNeedle = (name, goal, dt) => {
    if (!state.needles[name]) return;
    needleAt[name] += (Math.min(1, Math.max(0, goal)) - needleAt[name]) * (1 - Math.exp(-dt * 14));
    state.needles[name].quaternion.setFromAxisAngle(dialAxis, -needleAt[name] * DIAL_SWEEP);
  };
  const poseRoof = () => {
    if (!state.roofRig) return;
    for (const [name, rig] of Object.entries(state.roofRig)) {
      const [dx, dy, rz] = sampleKeys(ROOF_KEYS[name], state.roof);
      rig.pivot.position.set(rig.rest.x + dx, rig.rest.y + dy, rig.rest.z);
      rig.pivot.rotation.set(0, 0, rz);
    }
  };
  const poseDoor = d => {
    if (!d.node) return;
    const e = d.open * d.open * (3 - 2 * d.open);
    qa.setFromAxisAngle(X, -d.side * DOOR_OPEN.splay * e);
    qb.setFromAxisAngle(Z, -DOOR_OPEN.lift * e);
    d.node.quaternion.copy(d.base).multiply(qa.multiply(qb));
  };
  g.userData = {
    headMat, frontPivots, spinMeshes, wheelR: 0.35, zx: state,
    onStep(car) {
      if (state.steeringWheel) state.steeringWheel.quaternion.setFromAxisAngle(state.axis, (car.steer || 0) * WHEEL_RATIO);
    },
    // live wide screen; the driving loop calls this every frame with what the car is doing
    updateScreen(s, dt) {
      state.engine.step(s.kmh, dt, s.throttle);
      state.trip += Math.abs(s.kmh) * KMH * dt;
      turnNeedle('rpm', state.engine.rpm / MAX_RPM, dt); turnNeedle('speed', Math.abs(s.kmh) / speedMax(s.road), dt);
      if (state.lever) {   // the shift lever follows the gear: R forward, P/N upright, D back
        const goal = state.engine.label === 'R' ? -LEVER_TILT : state.engine.label === 'P' ? 0 : LEVER_TILT;
        state.lever.rotation.z += (goal - state.lever.rotation.z) * (1 - Math.exp(-dt * 10));
      }
      state.setDaylight?.(s.daylight);
      state.screenAge += dt;
      if (!state.screen || state.screenAge < (s.firstPerson ? 0.08 : 0.5)) return;
      state.screenAge = 0;
      const now = { ...s, gear: state.engine.label, rpm: state.engine.rpm, roofOn: state.roofOn, roof: state.roof, trip: state.trip,
        doorL: state.doors.L.open > 0.02, doorR: state.doors.R.open > 0.02 };
      state.screen.draw(now);
      state.console?.draw(now);
      state.pass?.draw(now);
    },
    // own V8 sound; bus = { ctx, out } of the page's audio. Call every frame while driving, muteSound() when leaving.
    updateSound(bus, dt, firstPerson) {
      state.sound ??= createZxSound(bus.ctx, bus.out);
      state.sound.update(state.engine, dt, { inside: firstPerson, open: state.roof > 0.3 || state.doors.L.open > 0.2 });
    },
    get soundReady() { return !!state.sound?.ready && state.sound.out.gain.value > 0.05; },
    muteSound() { state.sound?.mute(); },
    // live rear-view mirror, called just before the main render while driving in first person
    renderMirror(renderer, scene, enabled = true) { return state.mirror ? state.mirror.render(renderer, scene, g, state.mirrorParts, enabled) : false; },
    setDaylight: day => state.setDaylight?.(day),
    setDoor(tag, open) { state.doors[tag].target = open ? 1 : 0; },
    doorOpen: tag => state.doors[tag].open,
    tickDoors(dt) {
      const goal = state.roofOn ? 0 : 1;
      if (state.roof !== goal) {
        state.roof = goal > state.roof ? Math.min(goal, state.roof + dt / ROOF_SECONDS) : Math.max(goal, state.roof - dt / ROOF_SECONDS);
        poseRoof();
      }
      for (const d of Object.values(state.doors)) {
        if (d.open === d.target) continue;
        const step = dt / DOOR_SECONDS;
        d.open = d.target > d.open ? Math.min(d.target, d.open + step) : Math.max(d.target, d.open - step);
        poseDoor(d);
      }
    },
    setRoof(on) {
      state.roofOn = on;
      try { sessionStorage.setItem(ROOF_KEY, on ? '0' : '1'); } catch { /* private window */ }   // kept through the gates
      // the fold animation runs in tickDoors
      return on;
    },
  };

  // simple placeholder box so the car is visible and collidable while the file loads
  const placeholder = new THREE.Mesh(new THREE.BoxGeometry(spec.wid * 0.9, spec.h * 0.8, spec.len * 0.9),
    new THREE.MeshStandardMaterial({ color: spec.paint, roughness: 0.6, transparent: true, opacity: 0.35 }));
  placeholder.position.y = spec.h * 0.45;
  g.add(placeholder);

  loadGltf().then(gltf => {
    const model = gltf.scene.clone(true);
    model.rotation.y = MODEL_YAW;
    g.add(model);
    g.remove(placeholder);
    placeholder.geometry.dispose(); placeholder.material.dispose();
    g.updateMatrixWorld(true);

    const lit = new Set();
    model.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m) continue;
        if (/glass/i.test(m.name)) {
          // real-time friendly glass instead of the transmission pass
          m.transmission = 0; m.transparent = true; m.opacity = 0.28; m.depthWrite = false;
          m.color?.set?.(0x3a4446); m.roughness = 0.05; m.metalness = 0.2;
          o.castShadow = false;
        }
        if (m.name === 'ZX_led' && !lit.has(m)) { lit.add(m); g.userData.headMat = m; }
      }
    });

    state.setDaylight = finishZxMaterials(THREE, model);
    state.screen = createZxScreen(THREE);
    model.traverse(o => {
      if (!o.isMesh || o.material.name !== 'ZX_screen_wide') return;
      o.material.map = o.material.emissiveMap = state.screen.texture;
      o.material.color.set(0x404040); o.material.emissive.set(0xffffff); o.material.emissiveIntensity = 0.95;
      o.material.needsUpdate = true;
    });
    model.traverse(o => {
      if (!o.isMesh || o.material.name !== 'ZX_console_atlas' || !o.material.map) return;
      state.console ??= createZxConsole(THREE, o.material.map.image);
      o.material.map = o.material.emissiveMap = state.console.texture;
    });
    state.console?.draw({ roof: state.roof, roofOn: state.roofOn, trip: 0, daylight: 1, rpm: 0 });
    for (const name of ['rpm', 'speed']) state.needles[name] = model.getObjectByName('ZX_needle_' + name);
    model.traverse(o => {
      if (!o.isMesh || o.material.name !== 'ZX_screen_pass') return;
      state.pass = createZxPassenger(THREE);
      o.material.map = o.material.emissiveMap = state.pass.texture;
    });
    state.pass?.draw({ kmh: 0, rpm: 900, gear: 'P', roadName: '' });
    state.lever = model.getObjectByName('ZX_shift_lever');
    state.screen.draw({ kmh: 0, gear: 'P', rpm: 0, hour: 0, x: 0, z: 0, heading: 0, roads: [], gateDistance: null, roofOn: true });

    const byName = name => model.getObjectByName(name);
    // wheels: steer pivots (front) around a spinner, calipers steer but do not spin
    for (const corner of ['FL', 'FR', 'RL', 'RR']) {
      const wheel = byName('ZX_wheel_' + corner);
      if (!wheel) continue;
      const centre = new THREE.Vector3();
      wheel.getWorldPosition(centre);
      g.worldToLocal(centre);
      const pivot = new THREE.Group(), spinner = new THREE.Group();
      pivot.position.copy(centre);
      pivot.add(spinner);
      g.add(pivot);
      spinner.attach(wheel);
      const caliper = byName('ZX_wheel_' + corner + '_caliper');
      if (caliper) pivot.attach(caliper);
      spinMeshes.push(spinner);
      if (corner[0] === 'F') frontPivots.push(pivot);
      const box = new THREE.Box3().setFromObject(wheel);
      g.userData.wheelR = Math.max(0.3, (box.max.y - box.min.y) / 2);
    }

    state.steeringWheel = byName('ZX_steering_wheel');
    for (const tag of ['L', 'R']) {
      const d = state.doors[tag];
      d.node = byName('ZX_door_' + tag);
      if (d.node) { d.base = d.node.quaternion.clone(); poseDoor(d); }
    }
    // the side glasses move with their doors
    const glasses = {};
    model.traverse(o => { const m = o.isMesh && /^ZX_mirror(?:_([LR]))?$/.exec(o.material.name); if (m) glasses[m[1] || 'C'] = o; });
    for (const tag of ['L', 'R']) if (glasses[tag] && state.doors[tag].node) state.doors[tag].node.attach(glasses[tag]);
    state.mirrorParts = { body: byName('ZX_body'), L: state.doors.L.node, R: state.doors.R.node };
    state.mirror = createZxMirrors(THREE, glasses);
    model.traverse(o => { if (/^ZX_roof_/.test(o.name) || o.name === 'ZX_tonneau') state.roofParts.push(o); });
    // roof rig: one pivot per moving part, in the model (glTF) frame
    const rigFor = (names, pivotAt) => {
      const meshes = names.map(byName).filter(Boolean);
      if (!meshes.length) return null;
      const box = new THREE.Box3();
      model.updateMatrixWorld(true);
      const toModel = model.matrixWorld.clone().invert();
      for (const m of meshes) m.traverse(o => {   // a multi-material part loads as a group of meshes
        if (!o.isMesh) return;
        o.geometry.computeBoundingBox();
        box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld).applyMatrix4(toModel));
      });
      const pivot = new THREE.Group(), rest = pivotAt(box);
      pivot.position.copy(rest);
      model.add(pivot);
      model.updateMatrixWorld(true);
      for (const m of meshes) pivot.attach(m);
      return { pivot, rest };
    };
    const centre = b => b.getCenter(new THREE.Vector3());
    const rig = {
      lid: rigFor(['ZX_tonneau'], b => new THREE.Vector3(b.min.x, b.min.y + (b.max.y - b.min.y) * 0.6, 0)),   // hinge on its rear edge
      rear: rigFor(['ZX_roof_rear', 'ZX_roof_rear_glass'], centre),
      front: rigFor(['ZX_roof_front', 'ZX_roof_front_glass'], centre),
    };
    if (rig.lid && rig.rear && rig.front) state.roofRig = rig;
    poseRoof();
  }).catch(err => console.error('ZX model setup failed', err));

  return g;
}

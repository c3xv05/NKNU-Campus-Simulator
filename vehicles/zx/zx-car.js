// ZX: the user's fully custom car (2026-12-13). Its body, cabin and screens are modelled in Blender
// (vehicles/zx/blender/zx_car.py) and exported to vehicles/zx/ZX.glb; this module only loads that file
// and wires it to the campus driving code. It does not use drive-cockpit.js: the first-person view looks
// through ZX's own modelled cabin. Units are metres, front is -Z, ground is Y = 0.
//
// Still pending (see vehicles/zx/README.md): scissor-door get-in animation, its own engine sound,
// who may drive it, where it parks and whether it may leave the campus gate. Until those are decided it
// is a developer-limited car that stays on campus (campusOnly).

const KMH = 1 / 3.6;
const GLB_URL = new URL('./ZX.glb', import.meta.url).href;

export const ZX_SPEC = {
  id: 'zx', label: 'ZX', style: 'limited', limited: true, campusOnly: true, ownCockpit: true,
  len: 4.40, wid: 2.02, h: 1.22, maxKmh: 100, topSpeed: 100 * KMH, accel: 18.5,
  colors: [0x6fa8c8], paint: 0x6fa8c8,
  // driver's eye in the car frame (left seat), used by the first-person view
  eye: [-0.40, 1.03, 0.30],
};

// Blender frame -> game frame: glTF (Y-up) already maps Blender (x, y, z) to (x, z, -y);
// turning that by +90 degrees about Y puts the car's nose (Blender +X) on game -Z.
const MODEL_YAW = Math.PI / 2;
// steering-wheel column axis in the glTF frame (the wheel's face normal toward the driver)
const COLUMN_AXIS = [-Math.cos(0.38), Math.sin(0.38), 0];
const WHEEL_RATIO = 5.2;   // steering-wheel turns per front-wheel angle
// scissor doors: Blender opens them with Euler YXZ (x = -s*9 deg, y = 80 deg) about the hinge; in the glTF
// frame that is Rx(x) * Rz(-y). Opening takes 1.2 s (user 2026-12-13).
const DOOR_OPEN = { lift: 80 * Math.PI / 180, splay: 9 * Math.PI / 180 };
export const DOOR_SECONDS = 1.2;

let gltfPromise = null;
function loadGltf() {
  if (!gltfPromise) {
    // dynamic import: GLTFLoader imports the bare 'three' specifier, mapped by the page's importmap
    gltfPromise = import('https://cdn.jsdelivr.net/npm/three@0.160.1/examples/jsm/loaders/GLTFLoader.js')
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
  const state = { roofOn: true, roofParts: [], steeringWheel: null, axis: new THREE.Vector3(...COLUMN_AXIS).normalize(),
    doors: { L: { node: null, open: 0, target: 0, side: 1 }, R: { node: null, open: 0, target: 0, side: -1 } } };
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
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
    setDoor(tag, open) { state.doors[tag].target = open ? 1 : 0; },
    doorOpen: tag => state.doors[tag].open,
    tickDoors(dt) {
      for (const d of Object.values(state.doors)) {
        if (d.open === d.target) continue;
        const step = dt / DOOR_SECONDS;
        d.open = d.target > d.open ? Math.min(d.target, d.open + step) : Math.max(d.target, d.open - step);
        poseDoor(d);
      }
    },
    setRoof(on) {
      state.roofOn = on;
      for (const o of state.roofParts) o.visible = on;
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
    model.traverse(o => { if (/^ZX_roof_/.test(o.name)) state.roofParts.push(o); });
    g.userData.setRoof(state.roofOn);
  }).catch(() => {});

  return g;
}

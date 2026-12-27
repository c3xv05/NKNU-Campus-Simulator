// Cars modelled in Blender (vehicles/*/blender) and shown in the game. The caller's procedural mesh is the
// stand-in while the file loads, and stays if it cannot load. Every car of one model shares its geometry; parts
// are merged into a few material groups, and a decimated single-piece copy is drawn from FAR_DISTANCE on.
// A 'weave' material is drawn as carbon twill; CLEAR_COAT files get a lacquered metallic paint.
// Blender names used: shell, glass, wheel_XX, wheel_XX_caliper, far (an optional "BB_" style prefix is ignored).

import { carbonWeave } from './zx/zx-materials.js';

const FAR_DISTANCE = 16;
const CLEAR_COAT = /rmp4\.glb$/;   // the flagship's paint: deep metallic under lacquer (one car at a time, so the cost is small)
const MODEL_YAW = Math.PI / 2;   // glTF +X nose -> game -Z
const models = new Map();        // url -> { promise, model }
let shared = null;
export const carEnvironment = THREE => sharedMaterials(THREE).env;

function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }

function sharedMaterials(THREE) {
  if (shared) return shared;
  // soft sky over a dim ground with two light strips: gives paint, chrome and glass something to reflect
  const env = new THREE.CanvasTexture(canvas(256, 128, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    for (const [t, c] of [[0, '#d9dfe6'], [.30, '#aab3bd'], [.47, '#7d858d'], [.50, '#3d4144'], [.60, '#35373a'], [1, '#232527']]) sky.addColorStop(t, c);
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,253,247,.95)'; g.fillRect(14, 22, 96, 9); g.fillRect(146, 24, 92, 8);
  }));
  env.mapping = THREE.EquirectangularReflectionMapping; env.colorSpace = THREE.SRGBColorSpace;
  const shadow = new THREE.CanvasTexture(canvas(64, 128, (g, w, h) => {
    const im = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = Math.max(0, Math.abs(x + .5 - w / 2) / (w / 2) - .55) / .45, dy = Math.max(0, Math.abs(y + .5 - h / 2) / (h / 2) - .72) / .28;
      const d = Math.max(0, 1 - Math.hypot(dx, dy)); im.data[(y * w + x) * 4 + 3] = 120 * d * d * (3 - 2 * d);
    }
    g.putImageData(im, 0, 0);
  }));
  const std = o => new THREE.MeshStandardMaterial({ envMap: env, ...o });
  shared = {
    env, std,
    gloss: std({ vertexColors: true, metalness: .75, roughness: .3, envMapIntensity: .9 }),
    matte: std({ vertexColors: true, metalness: 0, roughness: .78, envMapIntensity: .25 }),
    glass: std({ color: 0x10181d, metalness: .2, roughness: .06, envMapIntensity: .8, transparent: true, opacity: .62, side: THREE.DoubleSide }),
    clearGlass: std({ color: 0x10181d, metalness: .2, roughness: .06, envMapIntensity: .7, transparent: true, opacity: .42, side: THREE.DoubleSide }),   // the coloured cabin shows
    solidGlass: std({ color: 0x0c1013, metalness: .3, roughness: .07, envMapIntensity: .8 }),
    tail: std({ color: 0x8a120e, emissive: 0xd81a10, emissiveIntensity: .75, roughness: .3 }),
    shadow: new THREE.MeshBasicMaterial({ color: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    paints: new Map(), weave: std({ metalness: .15, roughness: .36, envMapIntensity: .8 }),
  };
  carbonWeave(shared.weave);
  shared.shadow.map = shadow;
  return shared;
}

const groupOf = name => /weave$/.test(name) ? 'weave' : /paint$/.test(name) ? 'paint' : /glass$/.test(name) ? 'glass' : /(^|_)led$/.test(name) ? 'led' : /tail$/.test(name) ? 'tail'
  : /(bright|rim|lip|disc|lens|exhaust|carbon|caliper)$/.test(name) ? 'gloss' : 'matte';

// meshes -> { group: BufferGeometry } with positions in `frame` coordinates; material colours become vertex colours
function mergeByGroup(THREE, meshes, frame) {
  const lists = {};
  for (const o of meshes) (lists[groupOf(o.material.name)] ??= []).push(o);
  const out = {}, v = new THREE.Vector3(), mat = new THREE.Matrix4(), nm = new THREE.Matrix3();
  for (const [key, list] of Object.entries(lists)) {
    let n = 0, m = 0;
    for (const o of list) { n += o.geometry.attributes.position.count; m += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count; }
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Uint8Array(n * 3), I = n > 65535 ? new Uint32Array(m) : new Uint16Array(m);
    let a = 0, b = 0;
    for (const o of list) {
      const p = o.geometry.attributes.position, q = o.geometry.attributes.normal, ix = o.geometry.index, c = o.material.color, ao = o.geometry.attributes.color;
      mat.multiplyMatrices(frame, o.matrixWorld); nm.getNormalMatrix(mat);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(mat).toArray(P, (a + i) * 3);
        v.fromBufferAttribute(q, i).applyMatrix3(nm).normalize().toArray(N, (a + i) * 3);
        const k = ao ? 255 * ao.getX(i) : 255; C[(a + i) * 3] = c.r * k; C[(a + i) * 3 + 1] = c.g * k; C[(a + i) * 3 + 2] = c.b * k;   // baked occlusion, if any
      }
      const k = ix ? ix.count : p.count;
      for (let i = 0; i < k; i++) I[b + i] = a + (ix ? ix.getX(i) : i);
      a += p.count; b += k;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    if (key === 'gloss' || key === 'matte') g.setAttribute('color', new THREE.BufferAttribute(C, 3, true));
    g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); g.userData.shared = true;
    out[key] = g;
  }
  return out;
}

function prepare(THREE, scene) {
  scene.rotation.y = MODEL_YAW; scene.updateMatrixWorld(true);
  const parts = {};
  scene.traverse(o => {   // a part with several materials loads as a group of meshes
    if (!o.isMesh) return;
    let node = o; while (node.parent && node.parent !== scene) node = node.parent;
    (parts[node.name.replace(/^[A-Z]{2}_/, '')] ??= { node, meshes: [] }).meshes.push(o);
  });
  const id = new THREE.Matrix4(), model = { near: {}, far: {}, wheels: [], paint: 0xffffff };
  const body = [];
  for (const [name, { node, meshes }] of Object.entries(parts)) {
    const w = name.match(/^wheel_([FR][LR])(_caliper)?$/);
    if (name === 'far') model.far = mergeByGroup(THREE, meshes, id);
    else if (!w) body.push(...meshes);
    else {
      const c = new THREE.Vector3().setFromMatrixPosition(node.matrixWorld);
      let e = model.wheels.find(x => x.tag === w[1]); if (!e) model.wheels.push(e = { tag: w[1], hub: c });
      e[w[2] ? 'caliper' : 'wheel'] = mergeByGroup(THREE, meshes, new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
    }
  }
  model.near = mergeByGroup(THREE, body, id);
  scene.traverse(o => { if (o.isMesh && /paint$/.test(o.material.name)) model.paint = o.material.color.getHex(); if (o.isMesh) o.geometry.dispose(); });
  const box = new THREE.Box3(); for (const g of Object.values(model.near)) { g.computeBoundingBox(); box.union(g.boundingBox); }
  model.size = [box.max.x - box.min.x, box.max.z - box.min.z]; model.centreZ = (box.max.z + box.min.z) / 2;
  model.shadow = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); model.shadow.userData.shared = true;
  return model;
}

function load(THREE, file) {
  let e = models.get(file);
  if (!e) {
    e = { model: null }; models.set(file, e);
    // dynamic import: GLTFLoader imports the bare 'three' specifier, mapped by the page's importmap
    e.promise = import('../vendor/three/examples/jsm/loaders/GLTFLoader.js')
      .then(({ GLTFLoader }) => new GLTFLoader().loadAsync(new URL('./' + file, import.meta.url).href))
      .then(gltf => (e.model = prepare(THREE, gltf.scene)));
    e.promise.catch(() => models.delete(file));
  }
  return e;
}

function install(THREE, g, model, colour, clearCoat = false, clearGlass = false) {
  const M = sharedMaterials(THREE), ud = g.userData, hex = colour ?? model.paint;
  g.traverse(o => { if (o.isMesh && !o.geometry.userData.shared) { o.geometry.dispose(); for (const m of [o.material].flat()) { m.map?.dispose(); m.dispose(); } } });
  g.clear();
  const key = clearCoat ? 'coat' + hex : hex;
  if (!M.paints.has(key)) M.paints.set(key, clearCoat ? new THREE.MeshPhysicalMaterial({ envMap: M.env, color: hex, metalness: .55, roughness: .40, envMapIntensity: .95, clearcoat: 1, clearcoatRoughness: .04 })
    : M.std({ color: hex, metalness: .42, roughness: .2, envMapIntensity: 1.15 }));
  const led = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf8f5ec, emissiveIntensity: ud.headMat?.emissiveIntensity ?? .4, roughness: .2 });
  const mats = { paint: M.paints.get(key), weave: M.weave, gloss: M.gloss, matte: M.matte, glass: clearGlass ? M.clearGlass : M.glass, tail: M.tail, led };
  const add = (parent, set, far = false) => {
    for (const [k, geo] of Object.entries(set)) {
      const m = new THREE.Mesh(geo, far && k === 'glass' ? M.solidGlass : mats[k]);
      m.name = 'car-' + k; m.castShadow = k !== 'glass' || far; m.receiveShadow = true; parent.add(m);
    }
  };
  const near = new THREE.Group(), far = new THREE.Group(), lod = new THREE.LOD();
  add(near, model.near); add(far, model.far, true);
  ud.frontPivots.length = 0; ud.spinMeshes.length = 0;
  for (const w of model.wheels) {
    const pivot = new THREE.Group(), spin = new THREE.Group();
    pivot.position.copy(w.hub); pivot.add(spin); near.add(pivot); add(spin, w.wheel); if (w.caliper) add(pivot, w.caliper);
    ud.spinMeshes.push(spin); if (w.tag[0] === 'F') ud.frontPivots.push(pivot);
    ud.wheelR = w.hub.y;
  }
  lod.addLevel(near, 0); if (far.children.length) lod.addLevel(far, FAR_DISTANCE, .08);
  g.add(lod);
  const s = new THREE.Mesh(model.shadow, M.shadow);
  s.name = 'car-contact-shadow'; s.scale.set(model.size[0] * 1.16, 1, model.size[1] * 1.12); s.position.set(0, .015, model.centreZ); s.renderOrder = 1; g.add(s);
  ud.headMat = led; ud.glb = true;
}

export function withGlbModel(THREE, g, file, colour) {
  if (typeof document === 'undefined') return g;
  const e = load(THREE, file), coat = CLEAR_COAT.test(file), seeIn = /^(everyday|limited)\//.test(file) && !coat;
  if (e.model) install(THREE, g, e.model, colour, coat, seeIn);
  else e.promise.then(model => install(THREE, g, model, colour, coat, seeIn)).catch(err => console.warn('car model not loaded, keeping the simple one: ' + file, err));
  return g;
}

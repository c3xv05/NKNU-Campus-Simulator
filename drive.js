// 燕巢 ⇄ 和平 drive (drive.html). A car driven out through an opened campus gate (campus-link.js
// handoff) keeps its position, heading and speed on the pre-built route; scenery is streamed in
// 400 m chunks around it (drive-world.js). Driving works like on campus (W/S throttle and brake,
// A/D steer, reverse); the autopilot follows the lanes at the real speed limits and may run at a
// time multiplier, manual driving is always 1×. Either direction may be driven, and the car may
// turn back at any time; reaching a campus gate drives straight into that campus page.
// Cars and the school bus cannot be summoned: without a handoff only a developer may pick a model.
// The surface route (民族路) also takes scooters (campus scooter + rider); the highway never does.
// All routes and the OSM interchange ramps / mainlines are one road network (drive-network.js): the
// car drives one road at a time and moves onto another where it leaves its road onto it, so a
// driver may leave the freeway at an interchange for a surface road (scooters never enter a ramp).
import * as THREE from './vendor/three/build/three.module.js';
import { createTerrain } from './drive-terrain.js';
import {registerOffline} from './offline.js';
registerOffline();   // offline backup: pages opened once keep working without network (sw.js)
import { createMaterials, createChunkBuilder, disposeGroup, updateSignals, signalPhase, laneOffsets, islandHalf, CHUNK_SAMPLES } from './drive-world.js';
import { createNetwork, ROUTE_ORDER } from './drive-network.js';
import { DRIVE_MODELS, buildVehicleMesh } from './vehicles/garage-cars.js';
import { isDeveloper, canUseLimited } from './developer-auth.js';
import { CAMPUSES, DRIVE_HANDOFF, DRIVE_PROGRESS, CAMPUS_ARRIVAL, PROGRESS_MAX_AGE, ROUTES, routeAllows, gateSide, toCampus, readFresh, saveTimePref, readTimePref, saveAudioPref, readAudioPref, saveWeatherPref, readWeatherPref } from './campus-link.js';
import { createScooter, SCOOTER_OUTER_SCALE } from './scooter.js';
import { createAvatar } from './avatar.js';
import { MAJOR_KINDS, addCampusLandmarks, hepingCampus } from './drive-landmarks.js';
import { createBasemap } from './drive-basemap.js';
import { createDayNight } from './day-night.js';
import { createAmbientAudio } from './ambient-audio.js';
import { createCockpit, driverEyeHeight } from './drive-cockpit.js';
import { createZxCabin, tickZx, toggleZxRoof } from './vehicles/zx/zx-cabin.js';
import { mountDriveSettings, mountSteeringWheel } from './drive-controls.js';
import { mountStats } from './dev-stats.js';
import { mountAdaptiveQuality, pixelRatioRange } from './adaptive-quality.js';

const MULTIPLIERS = [1, 2, 5, 10, 20];
const KMH = 1 / 3.6;
const ROUTE_TOP = 120 * KMH;   // top speed on the open road (campus caps do not apply here)
const BUS_TOP = 100 * KMH;     // school bus freeway top speed
const SCOOTER_TOP = 90 * KMH;  // scooters (平面道路 only)
// The scooter (平面道路 only; the highway never allows scooters): campus scooter model with the rider.
const SCOOTER = { id: 'scooter', label: '機車', len: 1.9, width: 0.8, accel: 3.4, topSpeed: SCOOTER_TOP, scooter: true, colors: [null] };
function buildScooterMesh() {
  const g = new THREE.Group(), sc = createScooter(THREE), rider = createAvatar(THREE);
  sc.visible = true; sc.scale.setScalar(SCOOTER_OUTER_SCALE); rider.setRiding(true);
  g.add(sc, rider.group);
  return { spec: SCOOTER, mesh: g };
}
const LAT_ACC = 3.0;           // comfortable lateral acceleration for curve speeds (m/s²)
const STOP_DECEL = 3.2;
const MAX_SUB_DT = 0.05;       // fixed-timestep cap for high time multipliers (up to 20×)
const $ = id => document.getElementById(id);
const isEditable = el => !!(el && el.closest && el.closest('input,textarea,select,[contenteditable]'));
document.addEventListener('selectstart', e => { if (!isEditable(e.target)) e.preventDefault(); });
document.addEventListener('contextmenu', e => { if (matchMedia('(pointer:coarse)').matches && !isEditable(e.target)) e.preventDefault(); });
document.addEventListener('gesturestart', e => e.preventDefault(), { passive: false });

const params = new URLSearchParams(location.search);
// routeId / routeInfo / startCampus / endCampus: the route being followed (nav); it changes when the
// car moves onto another route of the network.
let routeId = ROUTES[params.get('route')] ? params.get('route') : 'surface-n10';
let routeInfo = ROUTES[routeId];
let startCampus = routeInfo.startCampus || 'yanchao';
let endCampus = routeInfo.endCampus || 'heping';
// on an interchange strip the destination is the one of the route followed before it (car.navDir)
const destFor = dir => ((route && !route.full) ? car.navDir : dir) > 0 ? endCampus : startCampus;

function readHandoff() {
  const h = readFresh(DRIVE_HANDOFF);
  if (!h || h.route !== routeId) return null;
  if (!routeAllows(routeId, h.vehicle)) return null;
  if (h.vehicle !== 'scooter' && !DRIVE_MODELS.some(m => m.id === h.vehicle)) return null;
  return h;
}
function readProgress() {
  try {
    const p = JSON.parse(sessionStorage.getItem(DRIVE_PROGRESS) || 'null');
    if (!p || p.route !== routeId || Date.now() - (p.at || 0) > PROGRESS_MAX_AGE) return null;
    if (!routeAllows(routeId, p.vehicle)) return null;
    if (p.vehicle !== 'scooter' && !DRIVE_MODELS.some(m => m.id === p.vehicle)) return null;
    return p;
  } catch { return null; }
}

// ---------------------------------------------------------------------------------------------
// Start panel (only shown without a handoff: visitors are sent to a campus, developers may test)
// ---------------------------------------------------------------------------------------------
const handoff = readHandoff() || readProgress();
let started = false;
function setLoadProgress(pct, label) {
  const v = Math.max(0, Math.min(100, Math.round(pct)));
  if ($('loadFill')) $('loadFill').style.width = v + '%';
  if ($('loadBar')) $('loadBar').setAttribute('aria-valuenow', String(v));
  if ($('loadPct')) $('loadPct').textContent = v + '%';
  if (label && $('loadLabel')) $('loadLabel').textContent = label;
}
if (!routeInfo.file) {
  if ($('loadBox')) $('loadBox').hidden = true;
  $('startTitle').textContent = routeInfo.label;
  $('startText').textContent = '平面道路路線製作中，目前請先選擇國道路線。';
  $('startActions').innerHTML = '<a class="button" href="./index.html">返回燕巢校區</a>';
  throw new Error('route not built yet');
}

setLoadProgress(25, '讀取路線資料…');
const [routeResList, terrainRes, ixRes, campusRes, basemapRes, hepingRes, gateRes, cultureRes] = await Promise.all([Promise.all(ROUTE_ORDER.map(id => fetch(ROUTES[id].file))), fetch('./routes/terrain.json'), fetch('./routes/interchanges.json'), fetch('./routes/campuses.json'), fetch('./routes/basemap.json'), fetch('./campuses/heping/campus.json'), fetch('./routes/yanchao-gate.json'), fetch('./routes/culture-center.json')]);
if (routeResList.some(r => !r.ok)) {
  $('loadBox')?.classList.add('error');
  setLoadProgress(100, '載入失敗');
  $('startText').textContent = '路線資料載入失敗，請重新整理後再試。';
  throw new Error('route fetch failed');
}
setLoadProgress(65, '建立路線…');
const routeDataList = await Promise.all(routeResList.map(r => r.json()));
// shared ground of every drive route (drive-terrain.js); without it the ground beside the road stays level
const terrain = terrainRes.ok ? createTerrain(await terrainRes.json()) : null;
const interchanges = ixRes.ok ? await ixRes.json() : null;   // OSM ramps and mainlines (build-drive-interchanges.py)
// campuses passed on the way (高科大建工, 樹德科大): OSM building footprints (fetch-drive-campuses.py)
const campuses = campusRes.ok ? (await campusRes.json()).campuses : [];
// the Heping campus at the end of every route: the data of heping.html, level at its gate
if (hepingRes.ok) {
  const heping = hepingCampus(await hepingRes.json(), CAMPUSES.heping.offset);
  campuses.push(heping);
  const S = routeDataList[0].samples;
  terrain?.flatten(heping.outline, S.groundY[S.groundY.length - 1]);
}
const culture = cultureRes.ok ? await cultureRes.json() : null;   // 高雄市文化中心 across from the Heping gate (drive-culture.js)
const yanchaoGate = gateRes.ok ? await gateRes.json() : null;   // what is seen around the Yanchao gate (drive_gate_link.py)
if (yanchaoGate?.stream) terrain?.carve(yanchaoGate.stream);   // the valley under the bridge before 深中路
for (const d of routeDataList) { addCampusLandmarks(d, campuses); d.yanchaoGate = yanchaoGate; d.culture = culture; }
// base map of the 2D maps: Kaohsiung roads, rail, water, districts (fetch-drive-basemap.py, Overture/OSM)
const basemap = basemapRes.ok ? createBasemap(await basemapRes.json()) : null;
const net = createNetwork({ routes: ROUTE_ORDER.map((id, k) => ({ id, data: routeDataList[k], info: ROUTES[id] })), interchanges, terrain, singleRoute: false });
// route: the road the car is on (a route or an interchange strip); nav: the route being followed
let route = net.byId[routeId], data = route.data, nav = route;
setLoadProgress(100, '載入完成');
if ($('loadBox')) $('loadBox').hidden = true;

function setupStart() {
  const km = (route.length / 1000).toFixed(1);
  $('startTitle').textContent = `${routeInfo.label} · 約 ${km} km`;
  const actions = $('startActions');
  actions.innerHTML = '';
  $('startText').innerHTML = routeInfo.allows.includes('scooter')
    ? `汽車與機車都不能召喚，必須從學校出發：<br>在燕巢校區開車（致理大樓 B1 車庫）或騎機車到大門，選擇「${routeInfo.label}」後直接出大門；和平校區的大門也可以出發。`
    : '汽車不能召喚，必須從學校開出來：<br>在燕巢校區（致理大樓 B1 車庫）上車，開到大門，選擇「國道」後直接開出大門；和平校區的大門也可以出發。國道不能騎機車。';
  for (const [href, text] of [['./index.html', '前往燕巢校區'], ['./heping.html', '前往和平校區']]) {
    const a = document.createElement('a'); a.className = 'button' + (href.includes('heping') ? ' secondary' : ''); a.href = href; a.textContent = text; actions.append(a);
  }
  const picker = $('devPicker');
  const refreshDev = () => {
    picker.hidden = !isDeveloper();
    if (picker.hidden) return;
    const list = $('devModels'); list.innerHTML = '';
    const models = [...(routeInfo.allows.includes('scooter') ? [SCOOTER] : []), ...DRIVE_MODELS.filter(m => !m.limited || canUseLimited(m))];
    for (const m of models) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'secondary';
      b.textContent = m.label + (m.limited ? '（限定）' : '');
      b.onclick = () => start({ vehicle: m.id, color: m.colors[0], from: $('devFromHeping').checked ? 'heping' : 'yanchao' }, true);
      list.append(b);
    }
    for (const other of ['highway', 'surface-n10', 'surface']) {
      if (other === routeId || (routeId === 'highway-north' && other === 'highway')) continue;
      const a = document.createElement('a');
      a.className = 'button secondary'; a.href = './drive.html?route=' + other; a.textContent = '改測' + ROUTES[other].label; list.append(a);
    }
    const ov = document.createElement('a');
    ov.className = 'button secondary'; ov.href = './drive-overview.html'; ov.textContent = '🗺 路線總覽／空中觀察'; list.append(ov);
  };
  refreshDev();
  window.addEventListener('campus-developer-auth', refreshDev);
}

// ---------------------------------------------------------------------------------------------
// Scene
// ---------------------------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
const perfStats = mountStats(renderer);
const quality = mountAdaptiveQuality(renderer, pixelRatioRange(1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
$('scene').append(renderer.domElement);
const scene = new THREE.Scene();
const SKY = new THREE.Color(0xc8d2d3);
scene.background = SKY;
scene.fog = new THREE.Fog(SKY, 260, 1500);
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.5, 4000);
scene.add(camera);
const hemi = new THREE.HemisphereLight(0xeef1ee, 0x6d6a5c, 1.15);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff3e2, 1.5); sun.position.set(-0.4, 1, 0.3); scene.add(sun); scene.add(sun.target);
const dayNight = createDayNight(THREE, { scene, hemi, sun, camera, skyClarity: .7 });
const savedTime = readTimePref();
if (savedTime) dayNight.setMode(savedTime.mode, savedTime.hour);
const audio = createAmbientAudio();
const savedAudio = readAudioPref();
if (savedAudio) { audio.setEnabled(savedAudio.enabled); audio.setVolume(savedAudio.volume); }
const startAudioOnce = () => { audio.start(); };
addEventListener('pointerdown', startAudioOnce, { once: true });
addEventListener('keydown', startAudioOnce, { once: true });

const groundColours = [new THREE.Color(0x8f9a76), new THREE.Color(0x98987f), new THREE.Color(0x9e9a90)];
const groundMat = new THREE.MeshLambertMaterial({ color: groundColours[0].clone(), polygonOffset: true, polygonOffsetFactor: 6, polygonOffsetUnits: 6 });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), groundMat);
ground.rotation.x = -Math.PI / 2; ground.position.y = -12; scene.add(ground);

// Distant hills (fog-free backdrop ring that follows the camera); higher to the east.
const hills = (() => {
  const seg = 96, R = 3200, pos = [], idx = [];
  for (let k = 0; k <= seg; k++) {
    const a = (k / seg) * Math.PI * 2, east = Math.max(0, Math.cos(a));
    const h = 60 + east * 260 + Math.sin(k * 1.7) * 30 + Math.sin(k * 0.53) * 45;
    pos.push(Math.cos(a) * R, -25, Math.sin(a) * R, Math.cos(a) * R, h, Math.sin(a) * R);
    if (k < seg) idx.push(2 * k, 2 * k + 1, 2 * k + 3, 2 * k, 2 * k + 3, 2 * k + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x9aa7a8, fog: false, side: THREE.DoubleSide }));
  m.renderOrder = -1; scene.add(m); return m;
})();

const mats = createMaterials(THREE);
const lampDay = new THREE.Color(0xf3eedf), lampNight = new THREE.Color(0xffe094);
const hillsDay = new THREE.Color(0x9aa7a8), hillsNight = new THREE.Color(0x1f2b3a);
dayNight.setLamps({
  setNight(n) {
    mats.lampHead.color.copy(lampDay).lerp(lampNight, n);
    hills.material.color.copy(hillsDay).lerp(hillsNight, n);
    mats.building.emissive.setHex(0xffd59a);
    mats.building.emissiveIntensity = n * 0.25;
  },
});
const builders = new Map();
const builderFor = r => { if (!builders.has(r.idx)) builders.set(r.idx, createChunkBuilder(THREE, r, mats, { roadOnly: !r.full, network: net })); return builders.get(r.idx); };
const chunkCentres = net.roads.map(r => {
  const list = [];
  for (let c = 0; c * CHUNK_SAMPLES < r.n - 1; c++) { const i = Math.min(r.n - 1, c * CHUNK_SAMPLES + CHUNK_SAMPLES / 2); list.push([r.x[i], r.z[i]]); }
  return list;
});
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), camWant = new THREE.Vector3();
let camReady = false;
const chunks = new Map();   // `${road idx}:${chunk}` → group
const world = { ox: 0, oz: 0 };

// Weather: clear / cloudy / rain (Kaohsiung afternoon thunderstorm)
const WEATHER_MODES = [
  { id: 'clear', label: '☀ 晴天' },
  { id: 'cloudy', label: '☁ 陰天' },
  { id: 'rain', label: '🌧 雷陣雨' },
];
let weather = readWeatherPref();
let nextThunderAt = 0;
const rainSystem = (() => {
  const count = 480, pos = new Float32Array(count * 6);
  for (let i = 0; i < count; i++) {
    const x = (Math.random() - 0.5) * 60, y = Math.random() * 26, z = (Math.random() - 0.5) * 60;
    pos[i * 6] = x; pos[i * 6 + 1] = y; pos[i * 6 + 2] = z;
    pos[i * 6 + 3] = x - 0.15; pos[i * 6 + 4] = y - 1.1; pos[i * 6 + 5] = z;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xd0dce4, transparent: true, opacity: 0.45 }));
  m.frustumCulled = false; m.visible = false; scene.add(m);
  return { mesh: m, pos, count };
})();
const cloudyTint = new THREE.Color(0x8e9699), rainTint = new THREE.Color(0x525c64);

function placeChunk(g) { g.position.set(g.userData.ox - world.ox, 0, g.userData.oz - world.oz); g.updateMatrixWorld(true); }
// Stream only the active main route and its switchable interchange ramps (Plan B: single-route rendering).
// Every kind of material met on the way is compiled before setting off: a sign or landmark of a new kind
// used to stop the picture for up to 0.2 s in mid-drive (user 2026-12-25). The samples stay in memory, so
// the graphics programs are not thrown away when the last sign of a kind goes out of sight.
let warmed = null;
function warmMaterials() {
  if (warmed) return;
  warmed = new THREE.Group();
  const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); tex.colorSpace = THREE.SRGBColorSpace; tex.needsUpdate = true;
  const plain = new THREE.BoxGeometry(1, 1, 1), tinted = plain.clone();
  tinted.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(plain.attributes.position.count * 3).fill(1), 3));
  const list = Object.values(mats).filter(m => m?.isMaterial);
  for (const side of [THREE.FrontSide, THREE.DoubleSide]) for (const transparent of [false, true]) list.push(
    new THREE.MeshBasicMaterial({ map: tex, side, transparent }), new THREE.MeshBasicMaterial({ side, transparent }),
    new THREE.MeshLambertMaterial({ map: tex, side, transparent }), new THREE.MeshLambertMaterial({ side, transparent }));
  for (const m of list) {
    warmed.add(new THREE.Mesh(m.vertexColors ? tinted : plain, m));
    if (!m.map && !m.vertexColors) warmed.add(new THREE.InstancedMesh(plain, m, 1));
  }
  renderer.compile(warmed, camera, scene);
}
let building = null;   // the chunk being built: { k, it (its steps), g }
function updateChunks() {
  const hx = -Math.sin(car.heading) * (car.v < 0 ? -1 : 1), hz = -Math.cos(car.heading) * (car.v < 0 ? -1 : 1);
  const want = new Map();
  // 空中觀察: every road around the point under the camera, farther the higher it flies
  const ox = aerial.on ? aerial.x : car.x, oz = aerial.on ? aerial.z : car.z, aerialR = aerialRadius();
  for (const r of net.activeRoadsFor(route, nav, car.s)) chunkCentres[r.idx].forEach(([x, z], c) => {
    const dx = x - ox, dz = z - oz, d = Math.hypot(dx, dz);
    if (d < (aerial.on ? aerialR : dx * hx + dz * hz > 0 ? 1500 : 700)) want.set(r.idx + ':' + c, [d, r, c]);
  });
  for (const [k, g] of chunks) if (!want.has(k)) { scene.remove(g); unbatch(k); disposeGroup(g); chunks.delete(k); }
  // Far chunks are built a few milliseconds per frame, in steps (a chunk built in one go was a frame
  // dropped on the freeway, user 2026-12-25); one that is already near is finished at once.
  if (building && !want.has(building.k)) building = null;
  const t0 = performance.now(), budget = aerial.on ? 24 : car.autopilot && car.mult >= 5 ? 10 : 3.5;
  for (const [k, [d, r, c]] of [...want].sort((a, b) => a[1][0] - b[1][0])) {
    if (chunks.has(k)) continue;
    const near = d < 450, spent = () => !near && performance.now() - t0 > budget;
    if (spent()) break;
    const job = building?.k === k ? building : { k, it: builderFor(r).steps(c), g: null, stage: 0 };
    if (!near) building = job;
    if (!job.stage) { let q; do q = job.it.next(); while (!q.done && !spent()); if (!q.done) break; job.g = q.value; job.stage = 1; }
    if (job === building) building = null;
    const g = job.g; if (!g) continue;
    if (job.stage === 1 && spent()) { job.stage = 2; building = job; break; }   // (merging and showing it: next frame)
    if (!r.full) batchStrip(k, g, chunkCentres[r.idx][c]);
    flattenChunk(g);
    placeChunk(g); if (g.children.length) scene.add(g); chunks.set(k, g);
  }
  flushBatches();
}
function rebase(x, z) {
  const dx = world.ox - Math.round(x), dz = world.oz - Math.round(z);
  world.ox = Math.round(x); world.oz = Math.round(z);
  // everything that keeps its place in the scene moves along: the camera flew off and back every 800 m
  camPos.x += dx; camPos.z += dz; camWant.x += dx; camWant.z += dz;
  for (const t of rampTraffic) { t.mesh.position.x += dx; t.mesh.position.z += dz; }
  for (const g of chunks.values()) placeChunk(g);
  for (const b of batches.values()) placeBatch(b);
}
// Interchange strips are short: each is one chunk of a dozen small meshes, and near 鼎金 some 70 of
// them stream at once. Their static meshes are merged per ~800 m cell and material (one draw call
// each), rebuilt only when a strip enters or leaves the cell (user 2026-12-13: a lighter freeway on
// an Intel MacBook Air). Signs and other objects stay in the strip's own group.
const BATCH_CELL = 800, batches = new Map(), batchOf = new Map();
function batchStrip(k, g, [cx, cz]) {
  const key = Math.floor(cx / BATCH_CELL) + ':' + Math.floor(cz / BATCH_CELL);
  const parts = [];
  for (const o of [...g.children]) {
    if (!(o.isMesh || o.isInstancedMesh) || o.material?.userData?.ownMap || !o.geometry.index && !o.isInstancedMesh) continue;
    parts.push(o); g.remove(o);
  }
  if (!parts.length) return;
  let b = batches.get(key);
  if (!b) { b = { key, ox: Math.floor(cx / BATCH_CELL) * BATCH_CELL, oz: Math.floor(cz / BATCH_CELL) * BATCH_CELL, members: new Map(), group: null, dirty: true }; batches.set(key, b); }
  b.members.set(k, { parts, ox: g.userData.ox, oz: g.userData.oz }); b.dirty = true; batchOf.set(k, b);
  g.userData.batched = parts;   // disposed with the chunk
}
// A road chunk's nested static meshes (signal masts, gantries, landmark models, …) are merged per
// material once, when the chunk is built; named placeholders keep the chunk's structure readable.
function mergeGeometries(list) {   // [[geometry, Matrix4 | null]] sharing one attribute layout
  let nv = 0, ni = 0;
  for (const [geo] of list) { nv += geo.attributes.position.count; ni += geo.index ? geo.index.count : geo.attributes.position.count; }
  const a0 = list[0][0].attributes, P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = a0.uv ? new Float32Array(nv * 2) : null, C = a0.color ? new Float32Array(nv * 3) : null, I = new Uint32Array(ni);
  const v3 = new THREE.Vector3(), nm = new THREE.Matrix3();
  let v = 0, w = 0;
  for (const [geo, M] of list) {
    const a = geo.attributes, cnt = a.position.count;
    if (M) nm.getNormalMatrix(M);
    for (let q = 0; q < cnt; q++) {
      v3.fromBufferAttribute(a.position, q); if (M) v3.applyMatrix4(M); v3.toArray(P, (v + q) * 3);
      v3.fromBufferAttribute(a.normal, q); if (M) v3.applyMatrix3(nm).normalize(); v3.toArray(N, (v + q) * 3);
      if (U) { U[(v + q) * 2] = a.uv.getX(q); U[(v + q) * 2 + 1] = a.uv.getY(q); }
      if (C) { C[(v + q) * 3] = a.color.getX(q); C[(v + q) * 3 + 1] = a.color.getY(q); C[(v + q) * 3 + 2] = a.color.getZ(q); }
    }
    if (geo.index) { const idx = geo.index.array; for (let q = 0; q < idx.length; q++) I[w + q] = idx[q] + v; w += idx.length; }
    else { for (let q = 0; q < cnt; q++) I[w + q] = v + q; w += cnt; }
    v += cnt;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  if (U) g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  if (C) g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere();
  return g;
}
const layoutOf = geo => geo.attributes.position && geo.attributes.normal && !geo.morphAttributes?.position
  ? (geo.attributes.uv ? 'u' : '') + (geo.attributes.color ? 'c' : '') : null;
function flattenChunk(g) {
  g.updateMatrixWorld(true);
  const sets = new Map(), victims = [];
  g.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material) || !o.visible) return;
    const lay = layoutOf(o.geometry); if (lay === null) return;
    const id = o.material.uuid + '|' + lay;
    if (!sets.has(id)) sets.set(id, { mat: o.material, name: o.name, list: [] });
    sets.get(id).list.push([o.geometry, o.matrixWorld.clone()]); victims.push(o);
  });
  let before = victims.length;
  if (before < 2) return;
  for (const o of victims) {   // leave an empty stand-in with the name (tests and debugging look for them)
    const stand = new THREE.Object3D(); stand.name = o.name; o.parent.add(stand); o.parent.remove(o);
    if (!o.geometry.userData.shared) o.geometry.dispose();
  }
  for (const { mat, name, list } of sets.values()) {
    const m = new THREE.Mesh(mergeGeometries(list), mat); m.name = 'merged:' + name; m.matrixAutoUpdate = false; g.add(m);
  }
}
function unbatch(k) {
  const b = batchOf.get(k); if (!b) return;
  const m = b.members.get(k); b.members.delete(k); batchOf.delete(k); b.dirty = true;
  for (const o of m.parts) if (!o.geometry.userData.shared) o.geometry.dispose();
}
function placeBatch(b) { if (b.group) { b.group.position.set(b.ox - world.ox, 0, b.oz - world.oz); b.group.updateMatrixWorld(true); } }
function flushBatches() {
  for (const [key, b] of batches) {
    if (!b.dirty) continue;
    b.dirty = false;
    if (b.group) { scene.remove(b.group); b.group.traverse(o => { if (o.isMesh && !o.geometry.userData.shared) o.geometry.dispose(); }); b.group = null; }
    if (!b.members.size) { batches.delete(key); continue; }
    const plain = new Map(), inst = new Map();
    for (const { parts, ox, oz } of b.members.values()) for (const o of parts) {
      const dx = ox - b.ox, dz = oz - b.oz;
      if (o.isInstancedMesh) {
        const id = o.geometry.uuid + '|' + o.material.uuid;
        if (!inst.has(id)) inst.set(id, { geo: o.geometry, mat: o.material, name: o.name, list: [] });
        for (let n = 0; n < o.count; n++) { const M = new THREE.Matrix4(); o.getMatrixAt(n, M); M.elements[12] += dx; M.elements[14] += dz; inst.get(id).list.push(M); }
      } else {
        const lay = layoutOf(o.geometry); if (lay === null) continue;
        const id = o.material.uuid + '|' + lay;
        if (!plain.has(id)) plain.set(id, { mat: o.material, name: o.name, list: [] });
        plain.get(id).list.push([o.geometry, dx, dz]);
      }
    }
    const group = new THREE.Group(); group.name = 'strip-batch:' + key;
    for (const { mat, name, list } of plain.values()) {
      const m = new THREE.Mesh(mergeGeometries(list.map(([geo, dx, dz]) => [geo, new THREE.Matrix4().makeTranslation(dx, 0, dz)])), mat);
      m.name = name; m.matrixAutoUpdate = false; group.add(m);
    }
    for (const { geo, mat, name, list } of inst.values()) {
      const m = new THREE.InstancedMesh(geo, mat, list.length); m.name = name; m.matrixAutoUpdate = false;
      list.forEach((M, n) => m.setMatrixAt(n, M)); m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); group.add(m);
    }
    b.group = group; placeBatch(b); scene.add(group);
  }
}

// ---------------------------------------------------------------------------------------------
// Player vehicle. Free position (x, z, heading like the campus pages: forward = (-sin h, -cos h))
// projected onto the route each frame as s (along) / u (lateral, + = right). dir = +1 travelling
// towards endCampus (increasing s), -1 towards startCampus.
// ---------------------------------------------------------------------------------------------
const car = { x: 0, z: 0, heading: 0, v: 0, s: 4, u: 0, dir: 1, lane: 0, steer: 0, spec: null, mesh: null, cockpit: null, autopilot: false, passenger: false, view: 'chase', mult: 5, simTime: 0, realTime: 0, done: false, redRuns: 0, maxKmh: 0, distance: 0, noScooterWarns: 0, overtakeAt: 0, laneKeep: true };
const CAR = car;          // the real car where a function shadows `car` with its view along the route followed
const curRoad = () => route;
const keys = {};
const touch = { left: false, right: false, gas: false, brake: false };

// Time at the real limits from each sample to either end of a route (for the ETA).
function etaTable(r) {
  if (r.eta) return r.eta;
  const d = r.data, toEnd = new Float64Array(r.n), toStart = new Float64Array(r.n);
  const lim = i => (d.samples.limit ? d.samples.limit[i] : d.names[d.samples.name[i]].limit) * KMH;
  for (let i = r.n - 2; i >= 0; i--) toEnd[i] = toEnd[i + 1] + (r.s[i + 1] - r.s[i]) / lim(i);
  for (let i = 1; i < r.n; i++) toStart[i] = toStart[i - 1] + (r.s[i] - r.s[i - 1]) / lim(i);
  return (r.eta = { toEnd, toStart });
}

const clampS = s => Math.max(0, Math.min(route.length, s));
function curveLimit(sFrom, ahead, dir = 1) {
  let v = Infinity;
  for (let d = 0; d <= ahead; d += 8) {
    const k = Math.abs(route.frame(clampS(sFrom + dir * d)).curv);
    if (k > 1e-4) v = Math.min(v, Math.sqrt(LAT_ACC / k) + d * 0.06);
  }
  return v;
}
function laneCentres(f, dir = 1) {
  return laneOffsets(f, dir).map(u => dir * u);
}
// 快慢車道分隔: the separator island between the fast and slow lanes (|u| range), or null.
const separator = f => f.sep > 0.6 && f.fast > 0 ? [f.ownA + f.fast * f.laneW, f.ownA + f.fast * f.laneW + f.sep] : null;
const headingFor = (f, dir) => Math.atan2(-f.tx * dir, -f.tz * dir);
function topSpeed() { return car.spec.scooter ? SCOOTER_TOP : car.spec.bus ? BUS_TOP : car.spec.roadTop ? car.spec.roadTop : Math.max(car.spec.topSpeed, car.spec.limited ? 130 * KMH : ROUTE_TOP); }
// Scooters keep to the outermost lane (機慢車道 side) on the autopilot.
// Cars take the inner lane; under 國10 at 仁武 (f.cw, user 2026-12-22) the middle, mixed one, because
// the lanes inside it serve the ramps and turns.
const preferredLane = (lanes, f = null) => car.spec && car.spec.scooter ? lanes.length - 1 : f && f.cw ? Math.max(0, lanes.length - 2) : f && freewayAt(f) ? Math.min(1, lanes.length - 1) : 0;   // freeway: beside the passing lane (user 2026-12-25)
// Lane index after the number of lanes changes: at 仁武 lanes open and close on the inner side, and where
// a ramp joins (f.grow, drive-network.js LANE_MERGES) the freeway's lanes are on the inner side of ours
// (f.grow 2: our lanes leave a freeway whose lanes stay on the inner side, TWO_LANE_EXITS).
const shiftLane = (lane, from, to, f) => Math.max(0, Math.min(to - 1, f.cw || (f.grow && to > from) || f.grow === 2 ? lane + to - from : lane));

// ---------------------------------------------------------------------------------------------
// Traffic signals (urban junctions; the phase is shared by both directions of our road)
// ---------------------------------------------------------------------------------------------
function nextSignal(front, dir = 1) {
  if (dir > 0) return route.signals.find(j => j.stopS > front - 0.5) || null;
  for (let k = route.signals.length - 1; k >= 0; k--) if (route.signals[k].oppStopS < front + 0.5) return route.signals[k];
  return null;
}
const stopLine = (j, dir) => dir > 0 ? j.stopS : j.oppStopS;
function signalLimit(front, v, dir = 1) {
  const j = nextSignal(front, dir);
  if (!j) return Infinity;
  const dist = (stopLine(j, dir) - front) * dir;
  if (dist > 160) return Infinity;
  const ph = signalPhase(j, car.simTime);
  if (ph.state === 'green') return Infinity;
  if (ph.state === 'yellow' && v * v / (2 * STOP_DECEL * 1.6) > dist) return Infinity;
  return Math.sqrt(2 * STOP_DECEL * Math.max(0, dist - 1));
}

// ---------------------------------------------------------------------------------------------
// Traffic (simple boxes in both directions, with brake lights and lane-drop overlap protection)
// ---------------------------------------------------------------------------------------------
const trafficColours = [0xf1f1ef, 0x2b2f33, 0x8e969e, 0x5d6870, 0x9b2d30, 0x3f6478, 0xc9b99b, 0xdfe3e8];
const tBody = new THREE.BoxGeometry(1.8, 0.8, 4.4); tBody.translate(0, 0.65, 0);
const tCab = new THREE.BoxGeometry(1.6, 0.6, 2.2); tCab.translate(0, 1.35, 0.2);
const tBusBody = new THREE.BoxGeometry(2.5, 2.9, 11); tBusBody.translate(0, 1.75, 0);
const tScooter = new THREE.BoxGeometry(0.6, 0.75, 1.8); tScooter.translate(0, 0.55, 0);
const tRider = new THREE.BoxGeometry(0.5, 0.75, 0.45); tRider.translate(0, 1.3, 0.1);
const tBrakeGeo = new THREE.BoxGeometry(1.5, 0.18, 0.08);
const tHeadGeo = new THREE.BoxGeometry(1.5, 0.18, 0.08);
const tHeadMat = new THREE.MeshBasicMaterial({ color: 0xfff5d6 });
const tBrakeDim = new THREE.MeshBasicMaterial({ color: 0x7a1c1c });
const tBrakeBright = new THREE.MeshBasicMaterial({ color: 0xff2b2b });
const riderMats = [0x3f6478, 0x9b2d30, 0xc9b99b, 0x2b2f33].map(c => new THREE.MeshLambertMaterial({ color: c }));
const scooterShare = () => route.allows.includes('scooter') ? 0.3 : 0;   // scooters only where they may ride
const glassMat = new THREE.MeshLambertMaterial({ color: 0x2c3a44 });
const bodyMats = trafficColours.map(c => new THREE.MeshLambertMaterial({ color: c }));
const traffic = [];
function trafficMesh(rand, scooter = false) {
  const g = new THREE.Group();
  let len = 4.4, ly = 0.72, lz = 2.22, sx = 1;
  if (scooter) { g.add(new THREE.Mesh(tScooter, bodyMats[Math.floor(rand * 997) % bodyMats.length]), new THREE.Mesh(tRider, riderMats[Math.floor(rand * 89) % riderMats.length])); len = 1.8; ly = 0.62; lz = 0.92; sx = 0.32; }
  else if (rand < 0.08) { g.add(new THREE.Mesh(tBusBody, bodyMats[Math.floor(rand * 97) % bodyMats.length])); len = 11; ly = 1.0; lz = 5.52; sx = 1.35; }
  else { g.add(new THREE.Mesh(tBody, bodyMats[Math.floor(rand * 997) % bodyMats.length]), new THREE.Mesh(tCab, glassMat)); }
  const head = new THREE.Mesh(tHeadGeo, tHeadMat); head.scale.x = sx; head.position.set(0, ly, -lz);
  const brake = new THREE.Mesh(tBrakeGeo, tBrakeDim); brake.scale.x = sx; brake.position.set(0, ly, lz);
  g.add(head, brake);
  g.userData.len = len; g.userData.brake = brake;
  scene.add(g); return g;
}
const freewayAt = f => route.full && route.kind[f.i] === 2;
// A car of the traffic changes lanes: over in about two seconds (t.shift: how far it still is from its lane).
function trafficLane(t, to, f) {
  const c = laneOffsets(f, t.dir); if (c[to] === undefined) return;
  t.shift = (t.shift || 0) + c[effLane(t, c.length)] - c[to]; t.lane = to; t.laneT = 3 + Math.random() * 3;
}
// On the freeway: past a slower car by the inner lane, and back to the right once past it.
function passing(t, k, list, f, nLanes, dt) {
  t.laneT = (t.laneT ?? Math.random() * 3) - dt;
  if (t.laneT > 0 || t.scooter || nLanes < 2 || f.exitIn || !freewayAt(f)) return;
  t.laneT = 0.6;
  const free = (lane, back, ahead) => !list.some(o => o !== t && !o.gone && effLane(o, nLanes) === lane && (o.s - t.s) * t.dir > -back && (o.s - t.s) * t.dir < ahead)
    && !(t.dir === car.dir && Math.abs((car.s - t.s) * t.dir - (ahead - back) / 2) < (ahead + back) / 2 && Math.abs(Math.abs(car.u) - Math.abs(laneCentres(f, t.dir)[lane])) < 2.6);
  if (t.lane === 0) { if (free(1, 14, 38)) trafficLane(t, 1, f); return; }
  if (t.lane === 1 && list.slice(k + 1).some(o => effLane(o, nLanes) === 1 && (o.s - t.s) * t.dir < 28 && o.want < t.want - 0.05) && free(0, 40, 30)) trafficLane(t, 0, f);
}
function spawnTraffic(s, dir) {
  if (s < 10 || s > route.length - 30) return null;
  const f = route.frame(s);
  if (dir < 0 && f.opp < 0.5) return null;
  const lanes = laneOffsets(f, dir).length, scooter = Math.random() < scooterShare();
  // the freeway's inner lane is for passing (user 2026-12-25): few cars, and faster ones
  const passing = freewayAt(f) && lanes > 1, fast = passing && Math.random() < 0.05;
  const t = { s, dir, scooter, lanes, lane: scooter ? lanes - 1 : passing ? (fast ? 0 : 1 + Math.floor(Math.random() * (lanes - 1))) : Math.floor(Math.random() * (f.cw ? lanes - 1 : lanes)), v: f.limit * KMH * (fast ? 1 : 0.85), want: fast ? 1.02 + Math.random() * 0.08 : 0.8 + Math.random() * 0.2, mesh: trafficMesh(Math.random(), scooter) };
  traffic.push(t); return t;
}
function clearTraffic() { for (const t of traffic) scene.remove(t.mesh); traffic.length = 0; for (const t of rampTraffic) scene.remove(t.mesh); rampTraffic.length = 0; }
function seedTraffic() {
  clearTraffic();
  for (const dir of [1, -1]) for (let d = -150; d < 1000; d += (dir === car.dir ? 45 : 70) + Math.random() * 70) spawnTraffic(car.s + car.dir * d, dir);
  for (const t of traffic) if (Math.abs(t.s - car.s) < 25 && t.dir === car.dir) t.s += car.dir * 40;
}
// The car moves onto another road: the cars around it drive on where they are (they used to vanish and
// new ones appeared, user 2026-12-25). Those on the new road's lanes become its traffic, the others go
// on along the road they were on; new cars only join far off.
function carryTraffic(from, fromDir) {
  if (from === route || !traffic.length && !rampTraffic.length) { seedTraffic(); return; }
  const all = [];
  for (const t of traffic) {
    const f = from.frame(Math.max(0, Math.min(from.length, t.s))), sp = t.scooter ? from.scooterAt(t.s, t.dir) : null;
    if (t.gone || t.dir < 0 && f.opp < 0.5) { scene.remove(t.mesh); continue; }
    const c = laneOffsets(f, t.dir), u = t.dir * (sp ? Math.abs(sp.u) : c[effLane(t, c.length)] + (t.scooter ? (t.side ?? 0.9) : (t.shift || 0)));
    all.push({ t, road: from, s: t.s, u, dir: t.dir, f });
  }
  for (const t of rampTraffic) all.push({ t, road: t.road, s: t.s, u: t.u, dir: t.dir || 1, f: t.road.frame(t.s), ramp: true });
  traffic.length = 0; rampTraffic.length = 0;
  for (const o of all) {
    const { t, f } = o, x = f.x - f.tz * o.u, z = f.z + f.tx * o.u, q = route.project(x, z, car.s, 330), g = route.frame(clampS(q.s));
    const dir = (f.tx * g.tx + f.tz * g.tz) * o.dir >= 0 ? 1 : -1, c = laneOffsets(g, dir);
    const k = c.reduce((b, v, i) => Math.abs(v - dir * q.u) < Math.abs(c[b] - dir * q.u) ? i : b, 0);
    const on = q.s > 5 && q.s < route.length - 5 && Math.abs(g.y - f.y) < 1.2 && Math.abs(f.tx * g.tx + f.tz * g.tz) > 0.9 && !(dir < 0 && g.opp < 0.5)
      && c.length && Math.abs(c[k] - dir * q.u) < g.laneW * 0.75;
    if (on) traffic.push({ s: q.s, dir, scooter: !!t.scooter, side: t.side, lanes: c.length, lane: k, shift: t.scooter ? 0 : dir * q.u - c[k], v: t.v, want: t.want || 0.85, mesh: t.mesh });
    else if (!t.scooter && Math.hypot(x - car.x, z - car.z) < 900 && all.length < 160) rampTraffic.push({ mesh: t.mesh, road: o.road, s: o.s, u: o.u, dir: o.dir, keepU: true, v: t.v, want: t.want, kind: o.ramp ? t.kind : 'through' });
    else scene.remove(t.mesh);
  }
  for (const dir of [1, -1]) for (let d = 320; d < 1000; d += (dir === car.dir ? 45 : 70) + Math.random() * 70) {
    const s = car.s + car.dir * d; if (!traffic.some(t => t.dir === dir && Math.abs(t.s - s) < 30)) spawnTraffic(s, dir);
  }
}
// Traffic on the 仁武 ramps (user 2026-12-22): a car in the lane that serves an entrance drives up
// it; cars also come down the exits. Seen while the player is on the surface road (changing roads
// clears and reseeds the traffic); a car leaves the scene at the ramp's far end.
const rampTraffic = [];
let rampSpawnAt = 0;
function trafficOntoRamp(t, f, dir) {
  if (!f.cw || t.scooter || t.lane !== 0) return false;
  const rl = route.rampLaneAt(clampS(t.s), dir);
  if (!rl || rl.kind !== 'enter' || (rl.s1 - t.s) * dir > 6) return false;
  const ex = (route.exitRamps || []).find(e => e.dir === dir && e.ramp.strip.ways.includes(rl.way));
  if (!ex) return false;
  const g = route.frame(clampS(t.s)), u = laneU(t, g), p = ex.ramp.project(g.x - g.tz * u, g.z + g.tx * u, 0);
  t.gone = true;
  rampTraffic.push({ mesh: t.mesh, road: ex.ramp, s: Math.max(0, p.s), u: p.u, v: t.v, kind: 'enter' });
  return true;
}
// Past the solid line of an exit (drive-network.js LANE_EXITS) the lanes belong to two roads: traffic in
// the lanes of the other road drives on along it.
function trafficOntoExit(t, sBefore, dir) {
  if (dir < 0 || t.scooter || !route.laneExits) return;
  const e = route.laneExits.find(q => sBefore < q.s && t.s >= q.s && t.lane >= q.from && t.lane <= q.to);
  if (!e) return;
  const g = route.frame(clampS(sBefore)), u = laneU(t, g), p = e.road.project(t.mesh.position.x + world.ox, t.mesh.position.z + world.oz, null), x = g.x - g.tz * u, z = g.z + g.tx * u, q = Math.hypot(t.mesh.position.x + world.ox - x, t.mesh.position.z + world.oz - z) < 30 ? p : e.road.project(x, z, null);
  t.gone = true;
  rampTraffic.push({ mesh: t.mesh, road: e.road, s: Math.max(0, q.s), u: q.u, keepU: true, v: t.v, kind: 'through' });
}
// Our road ends its other side here (it is drawn by the freeway's own strip from there on): the cars coming
// from ahead drive on along that strip instead of vanishing.
function oncomingLeaves(t, f) {
  if (t.scooter || !route.full) return;
  const u = laneU(t, f), x = f.x - f.tz * u, z = f.z + f.tx * u;
  let best = null;
  for (const r of net.roads) {
    if (r === route || r.full) continue;
    const p = r.project(x, z, null); if (p.s < 0.5 || p.s > r.length - 30) continue;
    const g = r.frame(p.s), off = Math.max(0, g.ownA - p.u, p.u - g.ownB);
    if (Math.abs(g.y - f.y) > 1 || g.tx * f.tx + g.tz * f.tz > -0.9 || off > 1.5 || Math.hypot(g.x - g.tz * p.u - x, g.z + g.tx * p.u - z) > 0.5) continue;
    if (!best || off < best.off) best = { r, p, g, off };
  }
  if (!best) return;
  const { r, p, g } = best;
  t.gone = true;
  rampTraffic.push({ mesh: t.mesh, road: r, s: p.s, u: p.u, uTo: Math.max(g.ownA + 1.5, Math.min(g.ownB - 1.5, p.u)), keepU: true, v: t.v, kind: 'through' });
}
// The car driven by hand (or its autopilot) in a lane that has become the ramp's goes on
// along the ramp; in a freeway lane beside our own ramp (uMax) it goes on along the freeway.
function exitLaneTransfer(sBefore) {
  if (!route.full || !route.laneExits || car.dir < 0 || car.v <= 0) return false;
  const e = route.laneExits.find(q => sBefore < q.s && car.s >= q.s && (car.u > (q.uMin ?? Infinity) || car.u < (q.uMax ?? -Infinity)) && usable(q.road));
  if (!e) return false;
  const p = e.road.project(car.x, car.z, null);
  setRoad(e.road, p.s, p.u, 1);
  return true;
}
function stepRampTraffic(dt) {
  const exits = route.full && route.rampLanes.length ? route.attachedRamps.filter(r => route.rampLanes.some(l => l.kind === 'exit' && r.strip.ways.includes(l.way))) : [];
  if (exits.length && car.simTime > rampSpawnAt) {
    rampSpawnAt = car.simTime + 9 + Math.random() * 10;
    const r = exits[Math.floor(Math.random() * exits.length)], sPre = (r.pre || 0) * r.step, s0 = sPre + (r.length - sPre) * 0.4;   // below the deck, out of the mainline
    if (rampTraffic.length < 6 && Math.hypot(r.x[r.indexAt(s0)] - car.x, r.z[r.indexAt(s0)] - car.z) < 900 && !rampTraffic.some(t => t.road === r && t.s < s0 + 25)) {
      rampTraffic.push({ mesh: trafficMesh(0.1 + Math.random() * 0.9), road: r, s: s0, u: 0, v: 11, kind: 'exit' });
    }
  }
  for (let k = rampTraffic.length - 1; k >= 0; k--) {
    const t = rampTraffic[k], r = t.road;
    let v = t.kind === 'through' ? r.frame(t.s).limit * KMH * 0.85 : 14;
    const dir = t.dir || 1; for (const o of rampTraffic) if (o !== t && o.road === r && (o.dir || 1) === dir && Math.abs(o.u - t.u) < 1.8 && (o.s - t.s) * dir > 0 && (o.s - t.s) * dir < 14) v = Math.min(v, o.v * 0.8);
    t.v = Math.max(0, t.v + Math.max(-7, Math.min(2.5, v - t.v)) * Math.min(1, dt));
    t.s += dir * t.v * dt; if (!t.keepU) t.u *= Math.max(0, 1 - dt * 0.8);
    if (t.uTo !== undefined) t.u += Math.sign(t.uTo - t.u) * Math.min(Math.abs(t.uTo - t.u), 1.2 * dt);
    if (t.kind === 'through' && (t.s < 2 || Math.hypot(t.mesh.position.x + world.ox - car.x, t.mesh.position.z + world.oz - car.z) > 1100)) { rampTraffic.splice(k, 1); scene.remove(t.mesh); continue; }
    if (t.s >= r.length - 2) {
      rampTraffic.splice(k, 1);
      // an exit's end lies in the inner lane of the surface road: go on there as ordinary traffic
      const rl = t.kind === 'exit' && route.full ? route.rampLanes.find(l => r.strip.ways.includes(l.way)) : null;
      if (rl) {
        const p = route.project(t.mesh.position.x + world.ox, t.mesh.position.z + world.oz, null), n = laneOffsets(route.frame(clampS(p.s)), rl.dir).length;
        traffic.push({ s: p.s, dir: rl.dir, scooter: false, lanes: n, lane: 0, v: t.v, want: 0.85, mesh: t.mesh });
      } else scene.remove(t.mesh);
      continue;
    }
    const f = r.frame(t.s);
    t.mesh.position.set(f.x - f.tz * t.u - world.ox, f.y + 0.03, f.z + f.tx * t.u - world.oz);
    t.mesh.rotation.order = 'YXZ'; t.mesh.rotation.set(Math.atan(f.grade) * dir, headingFor(f, dir), 0);
    t.mesh.visible = true;
    if (t.mesh.userData.brake) t.mesh.userData.brake.material = tBrakeDim;
  }
}
const effLane = (t, lanesCount) => t.scooter ? lanesCount - 1 : Math.min(t.lane, lanesCount - 1);
function laneU(t, f) {
  const sp = t.scooter ? route.scooterAt(t.s, t.dir) : null;
  if (sp) return sp.u;                          // 機車專用道 (signed in the route frame)
  const lanes = laneOffsets(f, t.dir), k = effLane(t, lanes.length);
  const u = lanes[k] + (t.scooter ? (t.side ?? 0.9) : (t.shift || 0));
  return t.dir > 0 ? u : -u;
}
// The lanes of the road change where a car of the traffic drives: its lane is renumbered, and it eases over
// from where it was (t.uAt), never in one hop. Returns the number of lanes.
function relane(t, f) {
  const dir = t.dir, nLanes = laneOffsets(f, dir).length;
  if (nLanes === t.lanes) return nLanes;
  // where a lane opens on the inner side, some of the cars beside it take it (the ramp or the turn)
  if (!(f.cw && nLanes > t.lanes && t.lane === 0 && !t.scooter && Math.random() < 0.45)) t.lane = shiftLane(t.lane, t.lanes, nLanes, f);
  if (f.exitIn && dir > 0 && nLanes > t.lanes && t.lane === t.lanes - 1 && !t.scooter && Math.random() < 0.6) t.lane = nLanes - 1;   // into the exit lane that opens
  t.lanes = nLanes;
  if (t.uAt !== undefined && !t.scooter) { t.shift = 0; const hop = t.uAt - Math.abs(laneU(t, f)); if (Math.abs(hop) < 6) t.shift = hop; }
  return nLanes;
}
function stepTraffic(dt) {
  for (const dir of [1, -1]) {
    const list = traffic.filter(t => t.dir === dir).sort((a, b) => (a.s - b.s) * dir);
    for (let k = 0; k < list.length; k++) {
      const t = list[k], half = t.mesh.userData.len / 2, f = route.frame(clampS(t.s));
      if (t.gone) continue;
      if (dir < 0 && f.opp < 0.5) { t.s -= t.v * dt; continue; }
      const nLanes = relane(t, f);
      if (t.shift) t.shift -= Math.sign(t.shift) * Math.min(Math.abs(t.shift), 1.9 * dt);
      passing(t, k, list, f, nLanes, dt);
      if (trafficOntoRamp(t, f, dir)) continue;
      let v = f.limit * KMH * t.want;
      v = Math.min(v, curveLimit(t.s, 40, dir));
      const front = t.s + dir * half, lim = signalLimit(front, t.v, dir);
      v = Math.min(v, lim);
      const lead = list.slice(k + 1).find(o => !o.gone && Math.abs(laneU(o, route.frame(clampS(o.s))) - laneU(t, f)) < 1.7);
      const gapLead = lead ? (lead.s - t.s) * dir : Infinity;
      if (lead && gapLead < 90) v = Math.min(v, lead.v * (gapLead < 12 ? 0.85 : 1) + Math.sqrt(2 * 2.5 * Math.max(0, gapLead - 14)));
      // the player in this lane: follow it, or stop for it when it comes the wrong way
      const du = Math.abs(car.u - laneU(t, f)), gapCar = (car.s - t.s) * dir;
      if (du < 2 && gapCar > 0 && gapCar < 40) v = car.dir === dir ? Math.min(v, Math.abs(car.v)) : 0;
      const prevV = t.v, sPrev = t.s;
      t.v += Math.max(-6, Math.min(2.5, v - t.v)) * Math.min(1, dt);
      t.v = Math.max(0, t.v);
      t.s += dir * t.v * dt;
      if (lim < 0.5) { const j = nextSignal(front, dir); if (j && (t.s + dir * half - stopLine(j, dir)) * dir > 0) { t.s = stopLine(j, dir) - dir * half; t.v = 0; } }
      if (lead) { const need = (lead.mesh.userData.len + t.mesh.userData.len) / 2 + 1.5; const over = need - (lead.s - t.s) * dir; if (over > 0) { t.s -= dir * Math.min(over, (over > 6 ? 40 : 4) * dt + Math.max(0, t.v - lead.v) * dt); t.v = Math.min(t.v, Math.max(lead.v, t.v - 9 * dt)); } }
      const needCar = (car.spec.len + t.mesh.userData.len) / 2 + 1.5;
      if (du < 2 && (car.s - t.s) * dir < needCar && (car.s - t.s) * dir > -needCar * 0.5) { t.s -= dir * Math.min(needCar - (car.s - t.s) * dir, 6 * dt + Math.max(0, t.v - Math.abs(car.v) * (car.dir === dir ? 1 : 0)) * dt); t.v = Math.min(t.v, Math.max(car.dir === dir ? Math.abs(car.v) : 0, t.v - 9 * dt)); }
      t.uAt = Math.abs(laneU(t, f));
      trafficOntoExit(t, sPrev, dir);
      if (!t.gone) { const g = route.frame(clampS(t.s)); if (dir > 0 || g.opp >= 0.5) { relane(t, g); t.uAt = Math.abs(laneU(t, g)); } else if (f.opp >= 0.5) oncomingLeaves(t, f); }
      if (t.mesh.userData.brake) t.mesh.userData.brake.material = (t.v < prevV - 0.05 || (t.v < 0.3 && lim < 1)) ? tBrakeBright : tBrakeDim;
    }
  }
  stepRampTraffic(dt);
  for (let k = traffic.length - 1; k >= 0; k--) {
    const t = traffic[k], d = (t.s - car.s) * car.dir;
    if (t.gone) { traffic.splice(k, 1); spawnTraffic(car.s + t.dir * (t.dir === car.dir ? 950 : -950), t.dir); continue; }
    if (d < -220 || d > 1150 || t.s < 5 || t.s > route.length - 25) {
      scene.remove(t.mesh); traffic.splice(k, 1);
      const sNew = t.dir !== car.dir || d < 0 ? car.s + car.dir * (950 + Math.random() * 150) : car.s - car.dir * 200;
      spawnTraffic(sNew, t.dir);
    }
  }
}

// Cross-street traffic at nearby urban signalized intersections: continuous motion with smooth braking and intersection clearing.
const crossCars = Array.from({ length: 6 }, (_, k) => ({
  mesh: trafficMesh((k * 0.37 + 0.19) % 1, false),
  sigId: -1, side: k % 2 ? -1 : 1, d: -26 - (k % 3) * 10, v: 0, maxV: 9.5 + (k % 3) * 1.4,
}));
for (const cc of crossCars) cc.mesh.visible = false;
// The two arms of a street crossing ours: legsGeo[0] and the one opposite it (null at a turn or a T: there
// the way across would be our own road). Its line p: > 0 along the first arm, < 0 along the other; arms
// out of line with each other are joined by an S (21.1 km: 24 m).
// Where our road is shadowed the junction of the road that draws the place counts; no cars on undrawn arms.
function crossPair(j) {
  if (j.crossPair === undefined) {
    const q = j.shadowed ? j.phaseOf : j, road = j.shadowed ? j.phaseRoad : route;
    const legs = q && !q.skipStub && !q.shadowed && Math.hypot(road.x[q.i] - route.x[j.i], road.z[q.i] - route.z[j.i]) < 15 ? q.legsGeo.filter(l => !l.skip) : [];
    const a = legs[0], b = legs.slice(1).sort((p, q) => a.dx * p.dx + a.dz * p.dz - a.dx * q.dx - a.dz * q.dz)[0];
    j.crossPair = a && b && a.dx * b.dx + a.dz * b.dz < -0.8 ? { legs: [a, b], q, road } : null;
  }
  return j.crossPair;
}
function crossPoint(j, p) {
  const { legs: [a, b], q, road } = crossPair(j), o = l => l.x0 !== undefined ? [l.x0, l.z0] : [road.x[q.i], road.z[q.i]];
  const [ax, az] = o(a), [bx, bz] = o(b), t = Math.max(0, Math.min(1, (p + 24) / 48)), w = t * t * (3 - 2 * t);
  return [(ax + a.dx * p) * w + (bx - b.dx * p) * (1 - w), (az + a.dz * p) * w + (bz - b.dz * p) * (1 - w)];
}
function updateCrossTraffic(simDt) {
  const nearSigs = route.signals.filter(j => Math.abs(j.s - car.s) < 320 && crossPair(j)).slice(0, 3);
  const wantKeys = new Set();
  const slotMap = new Map();
  for (const j of nearSigs) for (const side of [1, -1]) { const key = j.i * 2 + (side > 0 ? 1 : 0); wantKeys.add(key); slotMap.set(key, { j, side }); }
  const assigned = new Set();
  const free = [];
  for (const cc of crossCars) {
    const key = cc.sigId * 2 + (cc.side > 0 ? 1 : 0);
    if (cc.sigId >= 0 && wantKeys.has(key) && !assigned.has(key)) assigned.add(key);
    else { cc.sigId = -1; free.push(cc); }
  }
  for (const [key, { j, side }] of slotMap) {
    if (assigned.has(key) || !free.length) continue;
    const cc = free.pop();
    cc.sigId = j.i; cc.side = side;
    cc.d = -22 - ((j.i * 13 + (side > 0 ? 7 : 19)) % 28);
    cc.v = signalPhase(j, car.simTime).state === 'red' ? cc.maxV * 0.7 : 0;
  }
  const dt = Math.min(0.25, Math.max(0, simDt));
  for (const cc of crossCars) {
    const slot = cc.sigId >= 0 ? slotMap.get(cc.sigId * 2 + (cc.side > 0 ? 1 : 0)) : null;
    if (!slot) { cc.mesh.visible = false; continue; }
    const { j, side } = slot;
    const ph = signalPhase(j, car.simTime);
    const greenForCross = ph.state === 'red';
    const playerInBox = Math.abs(car.s - j.s) < 12;
    const stopD = -15.5;
    let targetV = cc.maxV;
    if ((!greenForCross || playerInBox) && cc.d < -13.0) {
      targetV = Math.sqrt(2 * 4.5 * Math.max(0, stopD - cc.d));
    }
    const prevV = cc.v;
    cc.v += Math.max(-6.5, Math.min(3.0, targetV - cc.v)) * Math.min(1, dt * 2.2);
    cc.v = Math.max(0, Math.min(cc.maxV, cc.v));
    cc.d += cc.v * dt;
    if ((!greenForCross || playerInBox) && cc.d > stopD && cc.d < -13.0 && prevV < 1.5) { cc.d = stopD; cc.v = 0; }
    if (cc.d > 58) { cc.d = -58; cc.v = greenForCross ? cc.maxV * 0.7 : 4; }
    const p = cc.d * side, pair = crossPair(j), leg = pair.legs[p >= 0 ? 0 : 1], jy = route.y[j.i];
    const [cx, cz] = crossPoint(j, p), [ex, ez] = crossPoint(j, p + side * 0.5), el = Math.hypot(ex - cx, ez - cz) || 1;
    const hx = (ex - cx) / el, hz = (ez - cz) / el, lat = pair.q.divided && !leg.plain ? 3.1 : 2.0;   // beside the cross street's planted median
    const px = cx - hz * lat, pz = cz + hx * lat;
    const yaw = Math.atan2(-hx, -hz);
    cc.mesh.visible = true;
    cc.mesh.position.set(px - world.ox, (leg.x0 !== undefined && Math.abs(cc.d) > 12 && pair.road.legHeight ? pair.road.legHeight(pair.q, leg, Math.abs(cc.d)) : jy) + 0.03, pz - world.oz);
    cc.mesh.rotation.set(0, yaw, 0);
    if (cc.mesh.userData.brake) cc.mesh.userData.brake.material = (cc.v < prevV - 0.04 || (cc.v < 0.3 && !greenForCross)) ? tBrakeBright : tBrakeDim;
  }
}

// ---------------------------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------------------------
function saveProgress() {
  if (!started || car.done || !car.spec || car.developerTest) return;
  try {
    sessionStorage.setItem(DRIVE_PROGRESS, JSON.stringify({
      route: routeId, road: route.id, navDir: navDir(), vehicle: car.spec.id, color: car.color, from: car.from, passenger: car.passenger,
      pos: [car.x, car.z], heading: car.heading, speed: car.v, s: car.s, u: car.u, dir: car.dir,
      simTime: car.simTime, realTime: car.realTime, redRuns: car.redRuns,
      maxKmh: car.maxKmh, distance: car.distance,
      autopilot: car.autopilot, mult: car.mult, at: Date.now(), resumed: true,
    }));
  } catch {}
}
addEventListener('pagehide', saveProgress);

let paTimer = 0, paMidDone = false, paNearDone = false;
function showPA(text, ms = 4200) {
  const b = $('paBanner'); if (!b) return;
  b.textContent = '🔊 校車廣播：' + text; b.hidden = false;
  clearTimeout(paTimer); paTimer = setTimeout(() => { b.hidden = true; }, ms);
}

function start(h, developerTest = false) {
  if (started) return;
  const built = h.vehicle === 'scooter' ? buildScooterMesh() : buildVehicleMesh(THREE, h.vehicle, h.color);
  if (!built) return;
  started = true;
  car.spec = built.spec; car.mesh = built.mesh; car.color = h.color; car.lean = 0; scene.add(car.mesh);
  buildCockpit();
  if ($('roofButton')) $('roofButton').hidden = !car.spec.ownCockpit;
  car.developerTest = developerTest;
  car.passenger = !!(h.passenger || params.get('passenger') === '1');
  car.from = h.from === 'heping' ? 'heping' : 'yanchao';
  if (h.pos) {
    car.x = h.pos[0]; car.z = h.pos[1]; car.heading = h.heading || 0; car.v = Math.max(0, h.speed || 0);
    if (h.road && net.byId[h.road] && !net.byId[h.road].full) { route = net.byId[h.road]; data = route.data; car.navDir = h.navDir === -1 ? -1 : 1; }
    const p = route.project(car.x, car.z, h.road === route.id ? h.s ?? null : null); car.s = p.s; car.u = p.u;
    const f = route.frame(clampS(car.s));
    car.dir = h.dir === 1 || h.dir === -1 ? h.dir : ((-Math.sin(car.heading) * f.tx - Math.cos(car.heading) * f.tz) >= 0 ? 1 : -1);
  } else {
    car.dir = car.from === startCampus ? 1 : -1;
    placeAt(car.dir > 0 ? 6 : route.length - 6);
  }
  if (h.resumed) {
    car.simTime = h.simTime || 0; car.realTime = h.realTime || 0; car.redRuns = h.redRuns || 0;
    car.maxKmh = h.maxKmh || 0; car.distance = h.distance || 0;
    if (MULTIPLIERS.includes(h.mult)) car.mult = h.mult;
  }
  if (car.passenger) car.view = 'window';
  car.lane = preferredLane(laneCentres(route.frame(clampS(car.s)), car.dir), route.frame(clampS(car.s)));
  rebase(car.x, car.z);
  updateChunks(); updateChunks();
  warmMaterials();
  seedTraffic();
  $('start').hidden = true; $('hud').hidden = false; $('minimapBox').hidden = false;
  $('hint').hidden = car.passenger || matchMedia('(pointer:coarse)').matches;
  $('touch').hidden = car.passenger || !matchMedia('(pointer:coarse)').matches;
  buildMultiplierButtons(); setAutopilot(car.passenger || (!!h.resumed && !!h.autopilot), true);
  if (car.passenger) { $('autoButton').disabled = true; $('turnButton').disabled = true; }
  refreshHudTools();
  if (!developerTest) { sessionStorage.removeItem(DRIVE_HANDOFF); saveProgress(); }
  const destLabel = CAMPUSES[destFor(car.dir)].label;
  if (car.passenger) {
    showPA(`各位同學您好，本班高師大校車${h.scheduleLabel ? '（' + h.scheduleLabel + '）' : ''}開往${destLabel}，預計行駛 ${(route.length / 1000).toFixed(1)} 公里，祝您旅途愉快。`, 5500);
  } else {
    toast(`${car.spec.label} · ${routeInfo.short} · ${h.resumed ? '已接續路程 · ' : ''}前往${destLabel}<br>按 C 自動駕駛（可加速），手動${car.spec.scooter ? '騎乘' : '駕駛'}為 1 倍速`, 3000);
  }
  last = performance.now();
  requestAnimationFrame(loop);
}
// ---------------------------------------------------------------------------------------------
// Road network (drive-network.js): the car drives one road at a time. Where it leaves its road onto
// another road at the same level (an interchange ramp, the mainline, the surface road below a ramp's
// end) it moves onto that road; scooters never enter a freeway road. The autopilot follows its route,
// or an interchange strip to its end and then the road it joins.
// ---------------------------------------------------------------------------------------------
const vehicleKind = () => car.spec.scooter ? 'scooter' : car.spec.id === 'school-bus' ? 'bus' : 'car';
// 國1 north of 鼎金 ends at the edge of the model too (user 2026-12-28): the ways onto it are drawn, and other cars
// use them, but the player's car stays on the road it is on: from 國10 westbound, straight on along 國1
// northbound (leadNorth), from 大中一路 eastbound.
for (const id of ['625705852-1090437786', '625705856-493930831', 'cn-2204725409-2289258310', '210397789-2204725409', '210397789-5440443321']) {
  const r = net.roads.find(q => q.id === 'ix:' + id); if (r) r.closed = true;
}
const usable = r => !r.bgOnly && !r.closed && r.allows.includes(vehicleKind());
const navDir = () => route.full ? car.dir : (car.navDir || 1);
// Follow route r: HUD, minimap, destination and gates; the address bar names it so a reload resumes it.
function setNav(r) {
  if (nav === r) return;
  nav = r; routeId = r.id; routeInfo = r.info; startCampus = r.startCampus; endCampus = r.endCampus;
  refreshNavCaches();
  try { const q = new URLSearchParams(location.search); q.set('route', routeId); history.replaceState(null, '', location.pathname + '?' + q); } catch {}
}
// Put the car on road r at (s, u) travelling dir (+1 = along r).
function setRoad(r, s, u, dir, quiet = false) {
  if (route.full) car.navDir = car.dir;
  const from = route, fromDir = car.dir;
  const changedNav = r.full && r !== nav;
  route = r; data = r.data;
  if (r.full) setNav(r);
  car.s = s; car.u = u; car.dir = dir; car.navS = null;
  const lanes = laneCentres(route.frame(clampS(s)), dir);
  car.lane = lanes.reduce((best, uu, k) => Math.abs(uu - u) < Math.abs(lanes[best] - u) ? k : best, 0);
  lastSign = -1; signToastAt = now() + 1500;   // no toast for the signs already passed on the new route
  carryTraffic(from, fromDir);
  if (r.full && dir < 0) { preferNatural(); if (route !== r) return; }
  if (quiet) return;
  if (changedNav) toast(`改走${routeInfo.short} · 前往${CAMPUSES[destFor(dir)].label}`, 2400);
  else if (!r.full) toast(`駛入 ${r.data.names[0].name}`, 1800);
}
// Roads eligible for transfer from the current road in singleRoute mode.
function activeTransferSet() {
  if (!net.singleRoute) return null;
  if (route.full) return new Set(route.attachedRamps || []);
  const s = new Set();
  for (const h of route.fromHits || []) s.add(h.route);
  for (const h of route.toHits || []) s.add(h.route);
  return s;
}
// Switchable ramp leaving `r` near `s` in travel direction `dir` (cars/buses only).
function nearbyExitRamp(r, s, dir) {
  if (!r || !r.full || !r.exitRamps || !r.exitRamps.length) return null;
  for (const e of r.exitRamps) {
    if (e.dir !== dir || !usable(e.ramp)) continue;
    const lo = Math.min(e.s, e.sEnd) - 35, hi = Math.max(e.s, e.sEnd) + 35;
    if (s >= lo && s <= hi) return e;
  }
  return null;
}
// Another road whose carriageway holds (x, z) at height y, entered in a direction it allows.
// off: the car has left its own road; otherwise (a strip running on a route) only the road that
// draws this stretch. Roads drawn by ours, or drawing ours here, are the same carriageway.
function wrongWayAhead(R, i, reach = 80) {
  const ow = R.data.samples.oneway;
  if (!ow) return false;
  for (let k = i; k >= 0 && R.s[i] - R.s[k] <= reach; k--) if (ow[k]) return true;
  return false;
}
function drawnByToEnd(R, i, idx) {
  for (let k = i; k < R.n - 1; k++) if (R.shadowBy[k] !== idx) return false;
  return true;
}
// (the strip's centre stays on the middle of our own carriageway, whichever road draws it)
function sameLineToEnd(R, s0) {
  let near = null;
  for (let s = s0; ; s = Math.min(R.length, s + 40)) {
    const g = R.frame(s), q = route.project(g.x, g.z, near), h = route.frame(q.s);
    if (Math.abs(q.u - (h.ownA + h.ownB) / 2) > 2.5 || h.tx * g.tx + h.tz * g.tz < 0.95) return false;
    if (s >= R.length) return true;
    near = q.s + 40;
  }
}
function oneCarriagewayAhead(R, i, reach = 1500) {
  if (R.kind[i] !== 2) return false;
  for (let k = i; k >= 0 && R.s[i] - R.s[k] <= reach; k--) if (R.cs.opp[k] < 0.5) return true;
  return false;
}
function findTransfer(x, z, y, off, fi, margin = off ? -0.8 : 1.5, side = 0) {
  const sg = Math.sign(car.v) || 1, fx = -Math.sin(car.heading) * sg, fz = -Math.cos(car.heading) * sg;
  const options = [];
  let blocked = null;
  const allow = activeTransferSet();
  for (const c of net.roadsAt(x, z, y, { margin, exclude: route, dy: 1.5, allow })) {
    // a ramp drawn by our road here is still taken (that is how it leaves); a twin route is not
    // (two routes both drawn here by a third one are twins too, e.g. every route at the Yanchao gate)
    if (off && ((c.road.full && (c.road.shadowBy[c.f.i] === route.idx || (route.shadowBy[fi] >= 0 && c.road.shadowBy[c.f.i] === route.shadowBy[fi]))) || (route.shadowBy[fi] === c.road.idx && (route.full || car.s < route.length * 0.5)))) continue;   // (a strip's far half does run on into the route drawing it: 仁武 exit onto 澄觀路)
    if (!off && c.road.idx !== route.shadowBy[fi]) continue;
    // never over an edge onto a hidden OSM twin of a route's own carriageway (a mainline strip the route draws)
    if (off && !c.road.full && c.road.strip.kind === 'mainline' && car.s < route.length - 0.5) {
      const by = net.roads[c.road.shadowBy[c.f.i]];
      if (by && by.full && usable(by) && (!route.full || by === route || route.shadowBy[fi] === by.idx)) continue;
    }
    // on a ramp's first half (still beside the road it leaves) back onto that road only by holding the wheel
    if (off && !route.full && c.road.full && car.s < route.length * 0.5 && car.dir * (Math.sign(car.v) || 1) > 0
      && !(car.steerSide && now() - (car.steerSince || 0) >= RAMP_HOLD_MS)) continue;
    // a ramp leaving our road here (仁武) is a choice: only while the wheel is held toward it
    if (route.full && !c.road.full) {
      const ex = (route.exitRamps || []).find(e => e.ramp === c.road && e.dir === car.dir);
      if (ex && !(car.steerSide === ex.side && now() - (car.steerSince || 0) >= RAMP_HOLD_MS)) continue;
    }
    // over a kerb (side -1 / +1 across our u): only a ramp moving away across that kerb is taken, not
    // one leaving the other way where it is wide enough to reach this edge (its start covering a
    // lane next to a median)
    if (side && !c.road.full) {
      const at = s => { const g = c.road.frame(Math.max(0, Math.min(c.road.length, s))); return route.project(g.x, g.z, car.s).u; };
      const ahead = c.s + 30 * (c.f.tx * -Math.sin(car.heading) + c.f.tz * -Math.cos(car.heading) >= 0 ? 1 : -1) * (Math.sign(car.v) || 1);
      if ((at(ahead) - at(c.s)) * side < 0) continue;
    }
    const dir = c.f.tx * fx + c.f.tz * fz >= 0 ? 1 : -1;
    if (c.f.opp < 0.5 && dir < 0) continue;
    // a hidden strip crossing a route's junction box is not handed to a route travelled backwards
    // into a one-way stretch just ahead (鼎金: 國10 eastbound across 大中一路, user 2026-12-26)
    if (!off && c.road.full && dir < 0 && wrongWayAhead(c.road, c.f.i)) continue;
    // not back onto a strip that ends here (over the kerb at the start of the next one), nor by the kerb
    // between the freeway and the ramp the car is being led onto west of 鼎金
    if (off && !c.road.full && dir > 0 && c.s > c.road.length - 1) continue;
    if (off && WEST_EXITS.some(e => ((route === e.main || e.leads.includes(route)) && c.road === e.ramp) || (route === e.ramp && car.s < route.length - 1))) continue;
    // nor onto a strip that is our own route's carriageway to its very end (a jump into its lane and back)
    if (off && route.full && !c.road.full && (drawnByToEnd(c.road, c.f.i, route.idx) || sameLineToEnd(c.road, c.s))) continue;
    // nor onto a route the wrong way where its other carriageway ends ahead (國1 at 鼎金)
    if (c.road.full && dir < 0 && oneCarriagewayAhead(c.road, c.f.i)) continue;
    if (!usable(c.road)) { blocked = c; continue; }
    options.push({ ...c, dir });
  }
  // a route travelled its own way, then a strip, then a route travelled backwards
  // (a route whose stretch here is drawn by another one comes after the one drawing it)
  // (at the fork west of 鼎金 the freeway comes first: followWestExit moves the car over to the ramp)
  const rank = o => WEST_EXITS.some(e => e.main === o.road) ? -1 : (o.road.full ? (o.dir > 0 ? 0 : 2) : 1) * 1000 + (o.road.shadow[o.f.i] ? 500 : 0) + o.road.idx;
  options.sort((a, b) => rank(a) - rank(b));
  if (!options.length && blocked && off && blocked.road.closed) {
    if (now() - (car.noScooterAt || 0) > 3000) { toast('國道1號往北不在模型範圍內，請沿原路行駛', 2600); car.noScooterAt = now(); }
    lastBump = now();   // (not also the guard rail's message)
  } else if (!options.length && blocked && off && blocked.road.bgOnly && now() - (car.noScooterAt || 0) > 3000) {
    toast('⛔ 非兩校區通行路線（往大社／旗山，前方空氣牆阻擋）', 2400); car.noScooterAt = now();
  } else if (!options.length && blocked && off && car.spec.scooter && now() - (car.noScooterAt || 0) > 3500) {
    toast('⛔ 機車不得行駛國道及交流道匝道', 2600); car.noScooterAt = now(); car.noScooterWarns++;
  }
  return options[0] || null;
}
// Manual driving on a route: a ramp that leaves it from inside its lanes (e.g. the 仁武 entrances
// from 國10下, whose start lies over the inner lane) is taken only when the driver holds the wheel
// toward the ramp's side for a moment while the car is on the ramp's lane (user 2026-12-14: a
// lane-change tap, either way, pulled the car onto the freeway); a car keeping or changing lanes
// drives on past it.
// At 仁武 the inner lane is the ramp's own lane (route.rampLanes): a car that stays in it drives up
// the ramp without steering (user 2026-12-22); the hold rule stays for every other lane.
const RAMP_HOLD_MS = 600;
// The entrance whose lane the car is settled in (0.6 s, so crossing it does not count), or null.
function watchRampLane() {
  const rl = route.full && car.v > 0 && car.u * car.dir > 0 && !car.spec.scooter ? route.rampLanes.find(r => r.kind === 'enter' && r.dir === car.dir
    && (car.s - r.s0) * r.dir >= 0 && (car.s - r.s1) * r.dir <= 15) : null;   // (a little past its end: the ramp starts there)
  let inLane = false;
  if (rl) {
    const f = route.frame(clampS(car.s)), g = route.frame(rl.s1 - rl.dir * 4), through = laneOffsets(g, rl.dir).length - 1;   // lanes that pass the ramp
    inLane = Math.abs(car.u) < (rl.dir > 0 ? f.ownB : f.oppB) - through * f.laneW;
  }
  if (!inLane) { car.rampLane = null; return; }
  if (car.rampLane !== rl) { car.rampLane = rl; car.rampLaneSince = now(); }
  if ((rl.s1 - car.s) * rl.dir < 250 && car.rampLaneTold !== rl) { car.rampLaneTold = rl; toast('內側車道直接上國道10號，續走平面道路請往右換車道', 3200); }
}
function rampAhead(x, z, p, f, steer = 0) {
  if (!route.full || car.v <= 0) return null;
  const nearEx = nearbyExitRamp(route, p.s, car.dir);
  if (!nearEx) return null;
  const inLane = !!car.rampLane && now() - car.rampLaneSince >= RAMP_HOLD_MS && car.steerSide !== -nearEx.side && nearEx.ramp.strip.ways.includes(car.rampLane.way);
  if (!inLane && (!steer || car.steerSide !== nearEx.side || now() - (car.steerSince || 0) < RAMP_HOLD_MS)) return null;
  const sg = Math.sign(car.v) || 1, fx = -Math.sin(car.heading) * sg, fz = -Math.cos(car.heading) * sg;
  const y = route.heightAt(clampS(car.s), car.u);
  for (const c of net.roadsAt(x, z, y, { margin: -1.2, exclude: route, dy: 0.8, allow: activeTransferSet() })) {
    if (c.road !== nearEx.ramp || c.s > c.road.length * 0.55 || c.s < 2) continue;
    if (c.f.tx * fx + c.f.tz * fz < 0.72 || !usable(c.road)) continue;   // its own way, cars/buses only
    if (Math.abs(c.u) < 3.0) return { ...c, dir: 1 };
  }
  return null;
}
// On a freeway, a car past the outer edge line and on the lane of a ramp that leaves there is on the ramp:
// from then on it follows the ramp, however briefly the wheel was turned (user 2026-12-25: 車身明明在匝道
// 上，卻被強制回主幹道 — lane keeping pulled it back into the freeway's outer lane). Back over the dashes
// of a deceleration lane it is on the freeway again.
const EDGE = 0.35;
function edgeTransfer() {
  if (car.v < 2 || car.dir < 0 || !['car', 'bus'].includes(vehicleKind())) return false;
  const s = clampS(car.s), f = route.frame(s), y = route.heightAt(s, car.u);
  if (!route.full) {
    const d = route.decelSpan;
    if (!d || car.u > f.ownA - EDGE || car.s > route.length * 0.5) return false;
    for (const c of net.roadsAt(car.x, car.z, y, { exclude: route, dy: 0.8 })) {
      if (!c.road.full || c.s > d.sSolid || !usable(c.road) || c.f.tx * f.tx + c.f.tz * f.tz < 0.9 || c.u > c.f.ownB - EDGE || c.u < c.f.ownA) continue;
      setRoad(c.road, c.s, c.u, 1, true); return true;
    }
    return false;
  }
  if (route.kind[f.i] !== 2 || car.u < f.ownB + EDGE) return false;
  for (const c of net.roadsAt(car.x, car.z, y, { exclude: route, dy: 0.8 })) {
    if (c.road.full || !usable(c.road) || (c.road.strip.kind === 'mainline' && c.road.shadowBy[c.f.i] >= 0) || c.f.tx * f.tx + c.f.tz * f.tz < 0.9 || c.u < c.f.ownA || c.u > c.f.ownB) continue;
    // one that leaves the freeway here (not one that joins it)
    const g = c.road.frame(Math.min(c.road.length, c.s + 90)), q = route.project(g.x, g.z, Math.min(route.length, s + 90));
    const here = route.project(c.f.x, c.f.z, s);
    if (c.road.decelSpan ? c.s > c.road.length * 0.5 : c.road.length < c.s + 30 || q.u - here.u < 1) continue;
    setRoad(c.road, c.s, c.u, 1); return true;
  }
  return false;
}
// After turning back on a route, follow the route that runs this way here, if there is one
// (e.g. 國道 → 國道北上), so the autopilot takes that direction's own ramps.
function preferNatural() {
  if (!route.full || car.dir > 0) return;
  const y = route.heightAt(clampS(car.s), car.u);
  for (const c of net.roadsAt(car.x, car.z, y, { margin: -3.5, exclude: route, dy: 0.8 })) {   // twin centre lines differ by a few metres
    if (!c.road.full || !usable(c.road) || c.road.endCampus !== startCampus) continue;
    if (c.f.tx * route.frame(clampS(car.s)).tx + c.f.tz * route.frame(clampS(car.s)).tz > -0.8) continue;
    const fc = c.road.frame(Math.max(0, Math.min(c.road.length, c.s)));
    setRoad(c.road, c.s, Math.max(fc.left + 1, Math.min(fc.outer - 1, c.u)), 1, true);
    return;
  }
}
// Autopilot / manual on an interchange strip: onto the route drawing this stretch, or at the strip's
// end onto the road it joins.
function stripTransfer() {
  if (route.full) return false;
  const fi = route.indexAt(clampS(car.s));
  // where a ramp leaves a road (its first half) it overlaps that road's lanes: a car driving on
  // along the ramp stays on it (user 2026-12-12: change to the freeway from 國10下); only the
  // merge end, or a car backing out, goes back onto the road it overlaps
  const diverging = car.s < route.length * 0.5 && car.dir * (Math.sign(car.v) || 1) > 0;
  if (route.shadowBy[fi] >= 0 && !diverging) {
    const tr = findTransfer(car.x, car.z, route.heightAt(clampS(car.s), car.u), false, fi);
    if (tr) { setRoad(tr.road, tr.s, tr.u, tr.dir); return true; }
  }
  if (car.s < route.length - 0.5) return false;
  const f = route.frame(route.length), x = f.x + f.tx * 1.5 - f.tz * car.u, z = f.z + f.tz * 1.5 + f.tx * car.u;
  // (a ramp's end may lie a little beyond the modelled width of the road it joins)
  const tr = findTransfer(x, z, f.y, true, route.n - 1, -4.5) || findTransfer(f.x + f.tx * 1.5, f.z + f.tz * 1.5, f.y, true, route.n - 1, -4.5);
  if (tr) { setRoad(tr.road, tr.s, tr.u, tr.dir); clampToRoad(); return true; }
  deadEnd();
  return false;
}
// A one-way stretch of a route (route.json samples.oneway, user 2026-12-21: 大中一路 at 鼎金):
// a car travelling the other way drives the bypass strip along that direction's real road; it is
// moved onto it as it passes the bypass start on the opposite lanes (stripTransfer brings it back).
function bypassTransfer(sBefore) {
  if (!route.full || !route.bypasses || !route.bypasses.length || car.v <= 0) return false;
  for (const b of route.bypasses) {
    if (b.dir !== car.dir || !usable(b.road)) continue;
    if ((b.sEnter - sBefore) * b.dir < 0 || (b.sEnter - car.s) * b.dir > 0) continue;   // crossed sEnter just now
    const p = b.road.project(car.x, car.z, 0), f = b.road.frame(Math.max(0, Math.min(b.road.length, p.s)));
    setRoad(b.road, Math.max(0, p.s), Math.max(f.left + 1, Math.min(f.outer - 1, p.u)), 1);
    clampToRoad();
    car.heading = headingFor(route.frame(clampS(car.s)), 1);
    return true;
  }
  return false;
}
// Keep the car inside the carriageway it has just joined.
function clampToRoad() {
  const f = route.frame(clampS(car.s)), [lo, hi] = roadBounds(f, car.u, car.s);
  car.u = Math.max(lo, Math.min(hi, car.u));
  const uc = route.clampU(f.i, car.u); car.x = f.x - f.tz * uc; car.z = f.z + f.tx * uc;
}
// 國10 west of 鼎金 ends at the edge of the model, with no way to turn round (user 2026-12-27): a car going
// straight on is led over to the ramp down to 大中一路, a little at a time, and drives down it. A car that
// joins 國10 beyond that ramp (from 國1 northbound) is led onto the 左營端 ramp down to 大中二路 instead.
// from / by: metres before (-) or along `main` where the leading begins, and where the car is on the ramp.
const WEST_EXITS = [
  { main: '340081690-2984391065', ramp: '340081689-2984391065', leads: ['564730367-3472884127', '625705853-1090437686'], from: -190, by: 96, tell: '國道往左營端不通，前方靠右下大中一路', name: '大中一路' },
  { main: '277512778-262678398', ramp: '277512777-262678398', leads: ['340081690-2204725528'], from: -190, by: 60, tell: '國道往左營端不通，前方靠右下大中二路', name: '大中二路' },
].map(e => {
  const strip = id => net.roads.find(r => r.id === 'ix:' + id), leads = e.leads.map(strip);
  return { ...e, main: strip(e.main), ramp: strip(e.ramp), leads };
}).filter(e => e.main && e.ramp && e.leads.every(Boolean));
// Where road r at s lies on such an exit: { e, d } with d as from / by above, or null.
function westExitAt(r, s) {
  if (r.full) return null;
  for (const e of WEST_EXITS) {
    if (r === e.main) return s <= e.by + 30 ? { e, d: s } : null;
    let d = s;
    for (const l of e.leads) { d -= l.length; if (r === l) return { e, d }; }
  }
  return null;
}
// The ramp's middle, or the outer lane before the ramp has left it, as u of the road the car is on.
function westExitU(w, s) {
  const f = route.frame(clampS(s)), lane = f.ownB - f.laneW / 2;
  if (w.d <= 0) return lane;
  const g = w.e.ramp.frame(w.d);
  return Math.max(lane, w.e.main.project(g.x, g.z, w.d).u);
}
// How far left the car may still be there (the lanes close one after the other), or null before that.
function westExitLimit(s) {
  const w = westExitAt(route, s);
  if (!w || w.d < w.e.from) return null;
  const t = Math.min(1, (w.d - w.e.from) / (w.e.by - w.e.from));
  return westExitU(w, s) - 9.4 * (1 - t);
}
function followWestExit() {
  const w = car.dir > 0 && car.v > 0 ? westExitAt(route, car.s) : null;
  if (!w) return false;
  if (car.westTold !== w.e) { car.westTold = w.e; toast(w.e.tell, 4200); }
  const lim = westExitLimit(car.s);
  if (lim === null) return false;
  if (car.u < lim) {
    const f = route.frame(clampS(car.s));
    car.u = lim; car.x = f.x - f.tz * lim; car.z = f.z + f.tx * lim;
  }
  const p = w.d > 24 ? w.e.ramp.project(car.x, car.z, w.d) : null;
  if (!p || (Math.abs(p.u) > 0.8 && w.d < w.e.by)) return false;
  setRoad(w.e.ramp, p.s, p.u, 1, true); clampToRoad();
  car.westTold = null; toast(`下匝道 · ${w.e.name}`, 2400);
  return true;
}
// 國1 northbound at 鼎金: the lanes that go straight on are closed to the player, so a car in them moves over with
// our route's own left lane as that bends away to 國10.
const NORTH_LEAD = { route: 'highway-north', from: 6190, to: 6420 };
const NORTH_STRIP = net.roads.find(r => r.id === 'ix:118106300-1328999858'), NORTH_ROUTE = net.roads.find(r => r.id === NORTH_LEAD.route);
function leadNorth(dt) {
  // the slip road beside it is wider than the ramp it ends on: in from its kerb before the end
  if (route === NORTH_STRIP && car.dir > 0 && car.s > 200) {
    const q = NORTH_ROUTE.project(car.x, car.z, null), g = NORTH_ROUTE.frame(Math.min(q.s + 25 + car.v * 0.6, 6275)), over = q.u - (g.outer - 1.1);
    if (over > 0) { const f = route.frame(car.s); car.u -= Math.min(over, (1.5 + 0.09 * car.v + 3 * over) * dt); car.x = f.x - f.tz * car.u; car.z = f.z + f.tx * car.u; }
    return;
  }
  if (route.id !== NORTH_LEAD.route || car.dir < 0 || car.s < NORTH_LEAD.from || car.s > NORTH_LEAD.to || car.u < -12) return;
  const f = route.frame(car.s), lim = f.ownA + f.laneW / 2 - 0.5;
  if (car.u >= lim) return;
  if (now() - (car.northTold || 0) > 20000) { car.northTold = now(); toast('國道1號往北不在模型範圍內，靠右往國道10號', 3200); }
  car.u = Math.min(lim, car.u + (1.5 + 0.09 * car.v) * dt); car.x = f.x - f.tz * car.u; car.z = f.z + f.tx * car.u;
}
// The end of a ramp onto a road outside the model.
function deadEnd() {
  if (now() - (car.deadEndAt || 0) < 5000) return;
  car.deadEndAt = now();
  toast(`${route.data.names[0].name}通往的道路不在模型範圍內，請倒車返回`, 3200);
}

// Put the car on the first lane of its direction at s (developer jumps and tests).
function placeAt(s) {
  car.s = Math.max(1, Math.min(route.length - 1, s));
  const f = route.frame(car.s), lanes = laneCentres(f, car.dir); car.u = lanes[car.spec ? preferredLane(lanes, f) : 0];
  [car.x, car.z] = route.point(f.i, car.u);
  const g = route.frame(car.s); const uc = route.clampU(g.i, car.u);
  car.x = g.x - g.tz * uc; car.z = g.z + g.tx * uc;
  car.heading = headingFor(g, car.dir);
}

const TIME_MODES = [
  { mode: 'real', hour: 14.5, label: '🌗 即時' },
  { mode: 'fixed', hour: 14.0, label: '☀ 白天' },
  { mode: 'fixed', hour: 17.75, label: '🌇 黃昏' },
  { mode: 'fixed', hour: 21.0, label: '🌙 夜晚' },
];
let timeIdx = (() => {
  if (!savedTime || savedTime.mode === 'real') return 0;
  let best = 1, bd = 99;
  for (let i = 1; i < TIME_MODES.length; i++) { const d = Math.abs(TIME_MODES[i].hour - savedTime.hour); if (d < bd) { bd = d; best = i; } }
  return best;
})();
const look = { yaw: 0, pitch: 0, dragging: false, pid: null, x: 0, y: 0, releasedAt: 0 };
function resetLook() { look.yaw = 0; look.pitch = 0; look.dragging = false; look.pid = null; }
renderer.domElement.addEventListener('pointerdown', e => {
  if (aerial.on && started) { aerialPointerDown(e); return; }
  if (!started || car.done || (e.pointerType === 'mouse' && e.button !== 0)) return;
  look.dragging = true; look.pid = e.pointerId; look.x = e.clientX; look.y = e.clientY;
  try { renderer.domElement.setPointerCapture(e.pointerId); } catch {}
});
renderer.domElement.addEventListener('pointermove', e => {
  if (aerial.drag) { aerialPointerMove(e); return; }
  if (!look.dragging || e.pointerId !== look.pid) return;
  const dx = e.clientX - look.x, dy = e.clientY - look.y;
  look.x = e.clientX; look.y = e.clientY;
  const maxYaw = car.view === 'chase' ? 2.8 : 1.35;
  const minP = car.view === 'chase' ? -0.2 : -0.28, maxP = car.view === 'chase' ? 0.65 : 0.42;
  look.yaw = Math.max(-maxYaw, Math.min(maxYaw, look.yaw - dx * 0.0055));
  look.pitch = Math.max(minP, Math.min(maxP, look.pitch + dy * 0.0042));
});
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  renderer.domElement.addEventListener(ev, e => {
    if (aerial.drag && (e.pointerId == null || e.pointerId === aerial.drag.id)) aerial.drag = null;
    if (!look.dragging || (e.pointerId != null && e.pointerId !== look.pid)) return;
    look.dragging = false; look.pid = null; look.releasedAt = now();
  });
}
renderer.domElement.addEventListener('dblclick', resetLook);

function refreshHudTools() {
  const viewLabels = { window: '📷 右窗', windowL: '📷 左窗', driver: '📷 駕駛座', chase: '📷 車尾' };
  if ($('viewButton')) $('viewButton').textContent = viewLabels[car.view] || '📷 車尾';
  if ($('timeButton')) $('timeButton').textContent = TIME_MODES[timeIdx].label;
  if ($('weatherButton')) $('weatherButton').textContent = (WEATHER_MODES.find(w => w.id === weather) || WEATHER_MODES[0]).label;
  if ($('audioButton')) $('audioButton').textContent = audio.state.enabled ? '🔊 音效' : '🔇 靜音';
  if ($('laneButton')) { $('laneButton').textContent = car.laneKeep ? '🛣 車道維持' : '🛣 車道維持：關'; $('laneButton').setAttribute('aria-pressed', String(car.laneKeep)); }
}
function toggleLaneKeep() {
  car.laneKeep = !car.laneKeep;
  try { sessionStorage.setItem('nknu-drive-lanekeep', car.laneKeep ? '1' : '0'); } catch {}
  refreshHudTools();
  toast(car.laneKeep ? '🛣 車道維持：開（不轉向時自動沿車道行駛）' : '車道維持：關', 1800);
}
// Driver's-seat cockpit (drive-cockpit.js): trim per vehicle class; scooters use the retro cockpit.
function buildCockpit() {
  if (car.cockpit) { scene.remove(car.cockpit.group); car.cockpit.dispose(); }
  car.cockpit = car.spec.ownCockpit ? createZxCabin(THREE, car.mesh) : createCockpit(THREE, car.spec, car.color ?? (car.spec.colors?.[0] || 0x5c6f78), {
    drawMap: (g, w, h) => drawNearbyTo(g, w, h, false), eyeY: driverEyeHeight(car.spec),
  });
  scene.add(car.cockpit.group);
}
function toggleRoof() { if (car.spec?.ownCockpit) toast(toggleZxRoof(car.mesh), 1500); }
function toggleView() {
  const order = car.spec && car.spec.bus ? ['window', 'windowL', 'chase', 'driver'] : ['chase', 'driver'];
  car.view = order[(order.indexOf(car.view) + 1) % order.length];
  resetLook();
  refreshHudTools();
}
function cycleTime() {
  timeIdx = (timeIdx + 1) % TIME_MODES.length;
  const tm = TIME_MODES[timeIdx];
  dayNight.setMode(tm.mode, tm.hour);
  saveTimePref(tm.mode, tm.hour);
  refreshHudTools();
  toast(`時間切換：${tm.label}`, 1500);
}
function cycleWeather() {
  const idx = (WEATHER_MODES.findIndex(w => w.id === weather) + 1) % WEATHER_MODES.length;
  weather = WEATHER_MODES[idx].id;
  saveWeatherPref(weather);
  refreshHudTools();
  toast(weather === 'rain' ? '🌧 高雄午後雷陣雨 · 路面濕滑請減速慢行' : `天氣切換：${WEATHER_MODES[idx].label}`, 2000);
}
function toggleAudio() {
  audio.start();
  const next = !audio.state.enabled;
  audio.setEnabled(next);
  saveAudioPref(next, audio.state.volume);
  refreshHudTools();
  toast(next ? '🔊 音效已開啟' : '🔇 音效已靜音', 1400);
}
function exitToCampus() {
  const target = CAMPUSES[car.from] || CAMPUSES.yanchao;
  sessionStorage.removeItem(DRIVE_PROGRESS);
  sessionStorage.removeItem(DRIVE_HANDOFF);
  car.done = true;
  location.assign(target.page);
}

function buildMultiplierButtons() {
  const box = $('multipliers'); box.innerHTML = '';
  MULTIPLIERS.forEach((m, k) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = m + '×'; b.title = `時間 ${m} 倍（鍵盤 ${k + 1}，自動駕駛時）`;
    b.onclick = () => setMultiplier(m); box.append(b);
  });
  refreshMultipliers();
}
function setMultiplier(m) {
  if (!car.autopilot && m !== 1) { toast('手動駕駛固定 1 倍速；按 C 開啟自動駕駛後可加速'); return; }
  car.mult = m; refreshMultipliers();
}
function refreshMultipliers() {
  const eff = car.autopilot ? car.mult : 1;
  for (const b of $('multipliers').children) {
    b.setAttribute('aria-pressed', String(b.textContent === eff + '×'));
    b.disabled = !car.autopilot && b.textContent !== '1×';
  }
  $('autoButton').setAttribute('aria-pressed', String(car.autopilot));
  $('autoButton').textContent = car.passenger ? '🚌 校車乘客模式' : (car.autopilot ? '🤖 自動駕駛：開' : '🤖 自動駕駛：關');
  const oneWay = started && route.frame(clampS(car.s)).opp < 0.5;
  $('turnButton').disabled = car.passenger || !car.autopilot || oneWay;
  $('turnButton').title = oneWay ? '單向匝道無法折返' : '自動駕駛時折返（B）';
}
function setAutopilot(on, quiet = false) {
  if (car.passenger && !on) return;
  if (on) {
    if (car.v < 0) car.v = 0;
    const f = route.frame(clampS(car.s));
    const lanes = laneCentres(f, car.dir);
    car.lane = lanes.reduce((best, u, k) => Math.abs(u - car.u) < Math.abs(lanes[best] - car.u) ? k : best, 0);
    if (car.mult === 1) car.mult = 5;
    car.laneFw = false;
  }
  car.autopilot = on;
  refreshMultipliers();
  if (!quiet) toast(on ? `自動駕駛：開（依實際速限行駛，${car.mult}× 時間）` : '自動駕駛：關 · 手動駕駛（1 倍速）');
}
// Turn back (autopilot): swap to the lanes of the other direction (blocked on one-way ramps).
function turnBack() {
  if (car.passenger) return;
  if (!car.autopilot) { toast('手動駕駛請自行迴轉；自動駕駛時按 B 折返'); return; }
  const f = route.frame(clampS(car.s));
  if (f.opp < 0.5) { toast('單向匝道無法折返，請駛離匝道後再折返', 2200); return; }
  car.dir = -car.dir; car.v = Math.min(car.v, 20 * KMH);
  const lanes = laneCentres(f, car.dir); car.lane = preferredLane(lanes, f); car.u = lanes[car.lane];
  lastSign = -1;
  seedTraffic();
  preferNatural();
  toast(`折返 · 前往${CAMPUSES[destFor(car.dir)].label}`);
}

let toastTimer = 0;
function toast(html, ms = 2000) { const t = $('toast'); t.innerHTML = html; t.classList.add('visible'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('visible'), ms); }

addEventListener('keydown', e => {
  if (!started || car.done) return;
  if (e.code === 'Escape' && $('mapModal') && !$('mapModal').hidden) { closeMapModal(); return; }
  keys[e.code] = true;
  if (e.repeat) return;
  if (e.code === 'KeyO' && !car.passenger) { toggleAerial(); return; }
  if (aerial.on) { if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault(); if (e.code === 'KeyM') toggleMinimapMode(); return; }
  if (e.code === 'KeyC' && !car.passenger) setAutopilot(!car.autopilot);
  if (e.code === 'KeyB' && !car.passenger) turnBack();
  if (e.code === 'KeyV') toggleView();
  if (e.code === 'KeyL') toggleLaneKeep();
  if (e.code === 'KeyT') toggleRoof();
  if (e.code === 'KeyM') toggleMinimapMode();
  if (!car.passenger && car.autopilot && (e.code === 'KeyA' || e.code === 'ArrowLeft' || e.code === 'KeyD' || e.code === 'ArrowRight')) {
    const f = route.frame(clampS(car.s)), lanes = laneCentres(f, car.dir);
    const delta = (e.code === 'KeyD' || e.code === 'ArrowRight') ? 1 : -1;
    car.lane = Math.max(0, Math.min(lanes.length - 1, car.lane + delta));
    car.laneAt = now();
  }
  const n = Number(e.key); if (n >= 1 && n <= MULTIPLIERS.length) setMultiplier(MULTIPLIERS[n - 1]);
  if (isDeveloper() && (e.code === 'BracketRight' || e.code === 'BracketLeft')) jumpTo(car.s + (e.code === 'BracketRight' ? 1000 : -1000));
  if (['ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => { keys[e.code] = false; });
for (const [id, k] of [['tLeft', 'left'], ['tRight', 'right'], ['tGas', 'gas'], ['tBrake', 'brake']]) {
  const b = $(id);
  b.addEventListener('pointerdown', e => { touch[k] = true; b.setPointerCapture(e.pointerId); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => { touch[k] = false; });
}
$('autoButton').onclick = () => { if (!car.passenger) setAutopilot(!car.autopilot); };
$('turnButton').onclick = turnBack;
if ($('viewButton')) $('viewButton').onclick = toggleView;
if ($('timeButton')) $('timeButton').onclick = cycleTime;
if ($('weatherButton')) $('weatherButton').onclick = cycleWeather;
if ($('audioButton')) $('audioButton').onclick = toggleAudio;
if ($('roofButton')) $('roofButton').onclick = toggleRoof;
if ($('laneButton')) $('laneButton').onclick = () => { if (started && !car.passenger) toggleLaneKeep(); };
try { if (sessionStorage.getItem('nknu-drive-lanekeep') === '0') car.laneKeep = false; } catch {}
if ($('exitButton')) $('exitButton').onclick = exitToCampus;
const hudToolsEl = document.querySelector('#hud .hud-tools') || $('hud');
const driveSettings = mountDriveSettings(hudToolsEl, { quality });
const steeringWheel = mountSteeringWheel({ showPedals: false });
const useHighwayWheel = () => started && !car.done && !car.passenger && !car.spec?.scooter && !car.autopilot && driveSettings.getSettings().highway === 'wheel';
$('minimap').onclick = () => toggleMinimapMode();
if ($('mapModeBtn')) $('mapModeBtn').onclick = () => toggleMinimapMode();
if ($('mapHeadingBtn')) $('mapHeadingBtn').onclick = () => toggleMinimapHeading();
if ($('mapExpandBtn')) $('mapExpandBtn').onclick = () => openMapModal();
if ($('mapCloseBtn')) $('mapCloseBtn').onclick = () => closeMapModal();
if ($('mapModal')) $('mapModal').addEventListener('click', e => { if (e.target === $('mapModal')) closeMapModal(); });
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); minimap.cacheKey = ''; });

function jumpTo(s) { if (route !== nav) { car.dir = navDir(); route = nav; data = nav.data; } placeAt(s); car.v = Math.min(car.v, 60 * KMH); rebase(car.x, car.z); seedTraffic(); lastSign = -1; }

let last = performance.now(), lastSaveAt = 0;
let lastSign = -1, lastBump = 0;
const now = () => performance.now();

function loop(t) {
  const realDt = Math.min(0.1, (t - last) / 1000); last = t;
  if (aerial.on) stepAerial(realDt);
  else if (!car.done) {
    // above ~160 km/h by hand (ZX): split the frame so one step never jumps past a car, kerb or ramp
    const n = car.autopilot ? 1 : Math.max(1, Math.ceil(Math.abs(car.v) * realDt / 2.2), Math.ceil(realDt / 0.05));
    for (let i = 0; i < n && !car.done; i++) step(realDt / n);
  }
  render(realDt);
  if (!car.done) requestAnimationFrame(loop);
}

// Road boundaries for the car body at s: the whole carriageway, or one side of a freeway median.
// Scooters may also ride a 機車專用道 on that side; once it has left the road (open = 1) the gap
// between the road edge and the path (a drop beside a deck, or a deck above the ground lane)
// cannot be crossed: [lo, hi] is then the band (road or path) nearer to u.
function scooterBand(s, u) {
  if (!car.spec.scooter) return null;
  const sp = route.scooterAt(clampS(s), Math.sign(u) || 1);
  if (!sp) return null;
  const a = Math.abs(sp.u) - sp.width / 2 + 0.4, b = Math.abs(sp.u) + sp.width / 2 - 0.4;
  return { sp, a, b };
}
function roadBounds(f, u, s = null) {
  const m = car.spec.scooter ? 0.5 : 1.0;
  const band = s === null ? null : scooterBand(s, u);
  if (band) {
    const [lo, hi] = roadBoundsPlain(f, u, m), sg = Math.sign(band.sp.u);
    if (band.sp.open < 0.98) return sg > 0 ? [lo, sg * band.b] : [-band.b, hi];
    const au = Math.abs(u), roadEdge = sg > 0 ? hi : -lo;
    if (au > (roadEdge + band.a) / 2) return sg > 0 ? [band.a, band.b] : [-band.b, -band.a];
    return [lo, hi];
  }
  let [lo, hi] = roadBoundsPlain(f, u, m);
  if (s !== null && !route.full && route.decelSpan && s < route.length * 0.5) lo = Math.min(lo, f.ownA - 1.2);   // (edgeTransfer takes it onto the freeway)
  // Relax the road edge / median boundary on the side of an active switchable ramp or cross-route
  // junction (switchZone) so the driver can steer smoothly onto another route without fighting a kerb wall.
  if (s !== null && !car.autopilot && route.full) {
    const ex = nearbyExitRamp(route, s, car.dir);
    if (ex) {
      const uDir = ex.side * car.dir;   // +1 = +u side, -1 = -u side
      if (uDir > 0) hi = Math.max(hi, f.outer + 14);
      else lo = Math.min(lo, f.left - 14);
      // If leaving across a planted median (e.g. 國10下 → 仁武內側入口), open the median side too
      if (f.island > 0.6) {
        if (car.dir > 0 && ex.side < 0) lo = Math.min(lo, -2);
        if (car.dir < 0 && ex.side < 0) hi = Math.max(hi, 2);
      }
    }
    for (const z of route.switchZones || []) {
      if (s < z.s0 || s > z.s1 || !usable(z.targetRoad)) continue;
      if (z.uSide > 0) hi = Math.max(hi, f.outer + 14);
      else lo = Math.min(lo, f.left - 14);
      if (f.island > 0.6) {
        if (z.uSide < 0 && u >= 0) lo = Math.min(lo, -2);
        if (z.uSide > 0 && u <= 0) hi = Math.max(hi, 2);
      }
    }
    // Never open a way across the median / planted island into the opposite carriageway (user
    // 2026-12-13: steering toward an inner ramp crossed the 國10下 island and the far side and
    // turned the trip back). Only a junction box lets a car cross to the other side.
    if (f.opp > 0.5 && !junctionBox(f) && (f.median > 0.5 || f.island > 0.6)) {
      const inner = f.island > 0.6 ? islandHalf(f, u) + 0.05 + m : 0.3 + m;
      if (u >= 0) lo = Math.max(lo, inner); else hi = Math.min(hi, -inner);
    }
  }
  return [lo, hi];
}
// Driving vs drawing (user 2026-12-13): flags.box opens a median / island for drawing; only a real
// junction box (not a ramp's drawing opening, flags.rampBox) lets a car cross it.
function junctionBox(f) { return !!f.box && !f.rampBox; }
function roadBoundsPlain(f, u, m) {
  const [lo, hi] = roadBoundsBase(f, u, m), sp = separator(f);
  if (!sp || junctionBox(f)) return [lo, hi];
  // separator island: fast and slow lanes join only across junctions
  const au = Math.abs(u), slow = au > (sp[0] + sp[1]) / 2;
  if (u >= 0) return slow ? [Math.max(lo, sp[1] + 0.1 + m), hi] : [lo, Math.min(hi, sp[0] - 0.1 - m)];
  return slow ? [lo, Math.min(hi, -sp[1] - 0.1 - m)] : [Math.max(lo, -sp[0] + 0.1 + m), hi];
}
function roadBoundsBase(f, u, m) {
  if (f.opp > 0.5 && f.median > 0.5) return u >= 0 ? [0.3 + m, f.outer - m] : [f.left + m, -0.3 - m];
  // air wall at non-drivable overhead bridge ramps (e.g. 民族陸橋 north ramp)
  if (f.opp > 0.5 && route.underRamp && route.underRamp[f.i]) { const e = Math.max(f.island / 2, 7.0) + 0.15; return u >= 0 ? [e + m, f.outer - m] : [f.left + m, -e - m]; }
  // planted median island: open only across junctions (turning / U-turn there)
  if (f.opp > 0.5 && f.island > 0.6 && !junctionBox(f)) { const e = islandHalf(f, u) + 0.05; return u >= 0 ? [e + m, f.outer - m] : [f.left + m, -e - m]; }
  return [f.left + m, f.outer - m];
}

function tryAutopilotOvertake(f, lanes, target) {
  if (car.spec.scooter || lanes.length < 2 || now() - car.overtakeAt < 2800) return;
  // 仁武 and the freeway: after passing, back to the middle lane when it is free (the lanes inside it lead
  // to the ramps, or are for passing)
  const fw = freewayAt(f), ahead = fw ? 60 : 45;
  if ((f.cw || fw) && car.overtook) {
    const home = preferredLane(lanes, f), step = car.lane + Math.sign(home - car.lane);
    if (car.lane === home) car.overtook = false;
    else if (traffic.every(t => t.dir !== car.dir || t.gone || (t.s - car.s) * car.dir < -15 || (t.s - car.s) * car.dir > ahead || Math.abs(laneU(t, route.frame(clampS(t.s))) - lanes[step]) > 2.2)) {
      car.lane = step; car.overtakeAt = now(); return;
    }
  }
  const frontSig = nextSignal(car.s + car.dir * car.spec.len / 2, car.dir);
  if (frontSig && (stopLine(frontSig, car.dir) - car.s) * car.dir < 90) return;
  let blocker = null;
  for (const t of traffic) {
    if (t.dir !== car.dir) continue;
    const gap = (t.s - car.s) * car.dir;
    if (gap <= 0 || gap > 30) continue;
    const tf = route.frame(clampS(t.s));
    if (Math.abs(laneU(t, tf) - car.u) < 1.9 && t.v < target - 2.2) { blocker = t; break; }
  }
  if (!blocker) return;
  for (const delta of fw && car.lane > 0 ? [-1] : [-1, 1]) {   // (on the freeway only on the left)
    const nl = car.lane + delta;
    if (nl < 0 || nl >= lanes.length) continue;
    if (nl === 0 && route.rampLaneAt && route.rampLaneAt(clampS(car.s), car.dir)) continue;   // not into the ramp lane
    if (separator(f) && !junctionBox(f) && (nl >= f.fast) !== (car.lane >= f.fast)) continue;   // not across the separator island
    const uCand = lanes[nl];
    const clear = traffic.every(t => {
      if (t.dir !== car.dir) return true;
      const gap = (t.s - car.s) * car.dir;
      if (gap < -15 || gap > 34) return true;
      return Math.abs(laneU(t, route.frame(clampS(t.s))) - uCand) > 2.2;
    });
    if (clear) { car.lane = nl; car.overtook = true; car.overtakeAt = now(); return; }
  }
}

function checkPassengerPA() {
  if (!CAR.passenger) return;
  const car = navView(), route = nav;
  const destLabel = CAMPUSES[destFor(car.dir)].label;
  const rem = car.dir > 0 ? route.length - car.s : car.s;
  if (!paMidDone && rem < route.length * 0.52 && rem > 1200) {
    paMidDone = true;
    showPA(`目前已行駛過半，前方持續前往${destLabel}，請繫好安全帶。`, 4500);
  }
  if (!paNearDone && rem < 650 && rem > 40) {
    paNearDone = true;
    showPA(`即將抵達${destLabel}大門，請各位同學準備隨身物品下車。`, 4800);
  }
}

function step(realDt) {
  const wheelMode = useHighwayWheel();
  steeringWheel.setVisible(wheelMode);
  const gas = !car.passenger && (keys.KeyW || keys.ArrowUp || touch.gas), brake = !car.passenger && (keys.KeyS || keys.ArrowDown || touch.brake);
  car.gas = gas && !brake ? 1 : 0;
  const keySteer = car.passenger ? 0 : ((keys.KeyD || keys.ArrowRight || touch.right ? 1 : 0) - (keys.KeyA || keys.ArrowLeft || touch.left ? 1 : 0));
  const steer = wheelMode ? steeringWheel.step(realDt, keySteer).steer : keySteer;
  const mult = car.autopilot ? car.mult : 1, totalDt = realDt * mult;
  car.realTime += realDt;
  if (now() - lastSaveAt > 1200) { lastSaveAt = now(); saveProgress(); }

  if (car.autopilot) {
    if (brake && !car.passenger) { setAutopilot(false); return; }
    // Handle lane change input once per frame: D (+1) always moves right (outer), A (-1) always moves left (inner)
    const f0 = route.frame(clampS(car.s)), lanes0 = laneCentres(f0, car.dir);
    if (steer && now() - (car.laneAt || 0) > 350) { car.lane = Math.max(0, Math.min(lanes0.length - 1, car.lane + steer)); car.laneAt = now(); car.overtook = false; }
    // Fixed-timestep sub-stepping so 10×/20× never overshoots signals, curves, or traffic
    const steps = Math.max(1, Math.ceil(totalDt / MAX_SUB_DT));
    const dt = totalDt / steps, subReal = realDt / steps;
    for (let st = 0; st < steps && !car.done; st++) {
      car.simTime += dt;
      const sBefore = car.s, frontBefore = car.s + car.dir * car.spec.len / 2;
      const jAhead = nextSignal(frontBefore, car.dir);
      const f = route.frame(clampS(car.s)), lanes = laneCentres(f, car.dir);
      // entering / leaving the 仁武 stretch: its through lane; inside it keep the same lane as others open or close
      if (!!f.cw !== !!car.laneCw || car.laneRoad !== route) { if (!!f.cw !== !!car.laneCw && car.laneRoad === route) car.lane = preferredLane(lanes, f); }
      else if (car.laneN && car.laneN !== lanes.length) car.lane = shiftLane(car.lane, car.laneN, lanes.length, f);
      { const fw = freewayAt(f); if (fw && !car.laneFw) car.overtook = true; car.laneFw = fw; }   // onto the freeway: over to its middle lane
      car.laneCw = f.cw; car.laneN = lanes.length; car.laneRoad = route;
      car.lane = Math.min(car.lane, lanes.length - 1);
      // our route leaves in the lane that opens on the right (燕巢交流道): one lane at a time toward it
      // (鼎金, 中正一路: to the first of the lanes that leave)
      if (f.exitIn && car.dir > 0 && car.lane < (f.exitIn > 1 ? f.exitIn : lanes.length - 1) && now() - (car.exitLaneAt || 0) > 500) { car.lane++; car.exitLaneAt = now(); car.overtook = false; }
      const rainCap = weather === 'rain' ? 0.88 : 1.0;
      const target = Math.min(f.limit * KMH * rainCap, curveLimit(car.s, 70, car.dir), signalLimit(frontBefore, car.v, car.dir), topSpeed());
      if (st === 0 && !(f.exitIn && car.dir > 0)) tryAutopilotOvertake(f, lanes, target);
      const accel = Math.min(car.spec.accel, 9) * 0.55;
      car.v += Math.max(-7, Math.min(accel, (target - car.v) * 1.5)) * dt;
      car.v = Math.max(0, car.v);
      blockByTraffic(dt);
      car.s += car.dir * car.v * dt;
      car.distance += Math.abs(car.s - sBefore);
      car.maxKmh = Math.max(car.maxKmh, Math.abs(car.v) * 3.6);
      const sp = car.spec.scooter ? route.scooterAt(clampS(car.s), car.dir) : null;
      const want = sp ? sp.u : lanes[car.lane] + (car.spec.scooter && car.lane === lanes.length - 1 ? car.dir * 0.8 : 0);
      const g = route.frame(clampS(car.s));
      if (f.sec && g.sec && Math.round(f.lanes) === Math.round(g.lanes) && Math.abs(g.ownA - f.ownA) < 1) car.u += g.ownA - f.ownA;   // beside a merging ramp likewise
      if (f.cw && g.cw) car.u += car.dir * (car.dir > 0 ? g.ownB - f.ownB : g.oppB - f.oppB);   // the lanes shift sideways there: move with them
      // into the lane like a driver: the sideways speed builds up and dies away (it used to start at full speed);
      // small corrections, where the lanes themselves shift, follow as before
      const off = want - car.u, vWant = off * 2.4, vMax = 2.6;
      car.uv = Math.abs(off) < 0.9 && Math.abs(car.uv || 0) < 0.3 ? 0 : (car.uv || 0);
      if (Math.abs(off) < 0.9 && !car.uv) car.u += off * Math.min(1, subReal * 2.4);
      else {
        const target = Math.max(-vMax, Math.min(vMax, vWant));
        car.uv += Math.max(-6 * subReal, Math.min(6 * subReal, target - car.uv));
        car.u += car.uv * subReal;
      }
      const uc = route.clampU(g.i, car.u);
      car.x = g.x - g.tz * uc; car.z = g.z + g.tx * uc; car.heading = headingFor(g, car.dir);
      if (followWestExit()) { car.lane = 0; continue; }
      if (exitLaneTransfer(sBefore)) continue;
      if (bypassTransfer(sBefore)) continue;   // (the signal ahead was the route's)
      if (!route.full && !stripTransfer() && car.s >= route.length - 0.5) { car.s = route.length - 0.5; car.v = 0; }
      if (jAhead && (stopLine(jAhead, car.dir) - (car.s + car.dir * car.spec.len / 2)) * car.dir < 0 && signalPhase(jAhead, car.simTime).state === 'red' && (stopLine(jAhead, car.dir) - frontBefore) * car.dir >= 0) {
        car.s = stopLine(jAhead, car.dir) - car.dir * car.spec.len / 2; car.v = 0;
      }
      checkPassengerPA();
      stepTraffic(dt);
      checkGates(sBefore);
    }
    return;
  }

  // Manual driving (always 1×): same handling as campus cars, steering softens at highway speed.
  car.simTime += realDt;
  const sBefore = car.s, frontBefore = car.s + car.dir * car.spec.len / 2;
  const jAhead = nextSignal(frontBefore, car.dir);
  const throttle = (gas ? 1 : 0) - (brake ? 1 : 0), cap = topSpeed();
  if (throttle > 0.05) car.v = Math.min(cap, car.v + (car.spec.roadAccel && car.v > 0 ? car.spec.roadAccel(car.v) : car.spec.accel) * throttle * realDt);
  else if (throttle < -0.05) car.v = car.v > 0.4 ? Math.max(0, car.v + 18 * throttle * realDt) : Math.max(-5.5, car.v + 7.5 * throttle * realDt);
  else car.v -= Math.sign(car.v) * Math.min(Math.abs(car.v), ((Math.abs(car.v) > 8 ? 1.2 : 5.5) + (car.spec.roadDrag?.(car.v) ?? 0)) * realDt);
  const absV = Math.abs(car.v);
  const nearEx = route.full ? nearbyExitRamp(route, car.s, car.dir) : null;
  if (Math.abs(steer) >= 0.01) car.lastSteerAt = now();
  // how long the driver has held the wheel to one side (a lane-change tap is not a ramp choice)
  const steerSide = steer > 0.3 ? 1 : steer < -0.3 ? -1 : 0;
  if (steerSide !== car.steerSide) { car.steerSide = steerSide; car.steerSince = now(); }
  car.steerSmooth = car.steerSmooth ?? 0;
  car.steerSmooth += (steer - car.steerSmooth) * Math.min(1, realDt * (absV > 12 ? 8 : 12));
  if (absV > 0.15) {
    const turnRate = 1.95 * Math.min(1, absV / 3.2) * Math.min(1, (nearEx ? 22 : 14) / absV);
    car.heading -= car.steerSmooth * turnRate * Math.sign(car.v) * realDt;
  }
  if (Math.abs(steer) < 0.01) keepLane(realDt);
  blockByTraffic(realDt);
  const nx = car.x - Math.sin(car.heading) * car.v * realDt, nz = car.z - Math.cos(car.heading) * car.v * realDt;
  const xBefore = car.x, zBefore = car.z;
  let p = route.project(nx, nz, car.s);
  let f = route.frame(clampS(p.s));
  let [lo, hi] = roadBounds(f, car.u, p.s);
  const [baseLo, baseHi] = roadBoundsPlain(f, car.u, car.spec.scooter ? 0.5 : 1.0);
  // leaving our road onto another one (or a strip reaching the route that draws it): change roads
  // (a strip ends exactly where the next one begins: with a margin there, a car making less than that in one
  // frame, i.e. any car below some 100 km/h, was put back to the end for ever, user 2026-12-27)
  const pastEnd = p.s > route.length + (route.full ? 0.5 : 0);
  const offRoad = p.u < lo || p.u > hi || p.s < -0.5 || pastEnd;
  const overEdge = p.u < baseLo || p.u > baseHi;
  const diverging = !route.full && p.s < route.length * 0.5 && car.dir * (Math.sign(car.v) || 1) > 0;   // leaving a road along a ramp (stripTransfer)
  // over the lane edge beside an exit ramp: onto it only while the driver holds the wheel that way
  const intoRamp = !!(nearEx && overEdge && car.steerSide === nearEx.side && now() - (car.steerSince || 0) >= RAMP_HOLD_MS);
  watchRampLane();
  // (held against the island kerb the next point is off the road: judge from where the car is)
  const ramp = offRoad ? rampAhead(car.x, car.z, route.project(car.x, car.z, car.s), f, steer) : rampAhead(nx, nz, p, f, steer);
  if (ramp) {
    // chosen: follow the ramp (heading along it, the wheel's turn spent), not slide off its far edge
    setRoad(ramp.road, ramp.s, Math.max(-1.6, Math.min(1.6, ramp.u)), ramp.dir);
    { const fr = route.frame(clampS(car.s)), uc = route.clampU(fr.i, car.u); car.x = fr.x - fr.tz * uc; car.z = fr.z + fr.tx * uc; car.heading = headingFor(fr, 1); car.steerSmooth = 0; }
    p = { s: car.s, u: car.u }; f = route.frame(clampS(p.s)); [lo, hi] = roadBounds(f, car.u, p.s);
  } else if (offRoad || intoRamp || (!route.full && route.shadowBy[f.i] >= 0 && !diverging)) {
    const atEnd = !route.full && pastEnd;
    const edgeSide = atEnd ? 0 : p.u < baseLo ? -1 : p.u > baseHi ? 1 : 0;
    const west = atEnd && WEST_EXITS.find(e => e.leads[0] === route), on = west && west.main.project(nx, nz, 0);   // always onto the freeway there, then led over
    const tr = west ? { road: west.main, s: Math.max(0, on.s), u: on.u, dir: 1 } : findTransfer(nx, nz, route.heightAt(clampS(car.s), car.u), offRoad || intoRamp, f.i, atEnd ? -4.5 : (nearEx ? -1.5 : undefined), edgeSide);
    if (tr) {
      setRoad(tr.road, tr.s, tr.u, tr.dir);
      p = { s: car.s, u: car.u }; f = route.frame(clampS(p.s)); [lo, hi] = roadBounds(f, car.u, p.s);
    } else if (atEnd) { p = { s: route.length + 0.5, u: p.u }; car.v = Math.min(car.v, 0); deadEnd(); }   // strip end without a road
  }
  let u = p.u;
  if (u < lo || u > hi) {
    u = Math.max(lo, Math.min(hi, u));
    // scrape along the kerb / barrier: lose speed and align with travel direction (never flip backwards on a sharp 90° ramp bend)
    car.v *= Math.max(0, 1 - 1.4 * realDt);
    const along = (-Math.sin(car.heading) * f.tx - Math.cos(car.heading) * f.tz) * Math.sign(car.v || 1);
    const keepDir = (f.opp < 0.8 || along > -0.55) ? car.dir : -car.dir;
    const want = headingFor(f, keepDir * Math.sign(car.v || 1));
    car.heading += Math.atan2(Math.sin(want - car.heading), Math.cos(want - car.heading)) * Math.min(1, realDt * 3.5);
    if (Math.abs(car.v) > 4 && now() - lastBump > 1800) { toast(f.median > 0.5 || f.rail > 0.5 ? '擦撞護欄' : (route.underRamp && route.underRamp[f.i] && Math.abs(u) < 9.5) ? '前方為陸橋引道，請走兩側平面車道' : f.island > 0.6 && Math.abs(u) < f.island ? '前方為分隔島，請在路口迴轉' : '靠近路緣，請回到車道'); lastBump = now(); }
  }
  // along the inner kerb of a sharp bend the nearest point of the line can stay the same: go on round it
  // (on a ramp as narrow as its bend is sharp also a little off the kerb)
  let round = false;
  if ((u !== p.u || !route.full) && !ramp && Math.abs(f.curv) > 0.01) {
    const fwd = (-Math.sin(car.heading) * f.tx - Math.cos(car.heading) * f.tz) * car.v * realDt;
    if ((p.s - sBefore) * Math.sign(fwd) < Math.abs(fwd) * 0.7 && Math.abs(p.s - sBefore) < 8) { p = { ...p, s: clampS(sBefore + fwd * 0.7) }; f = route.frame(p.s); round = true; }
  }
  const uc = route.clampU(f.i, u);
  car.s = p.s; car.u = u;
  // in a sharp corner a car still on the paving stays where it drove to: put back from (s, u) it was held at the
  // corner's pivot, or thrown back at each bend of the line, while the wheels turned (user 2026-12-27, 民族大中路口)
  // (everywhere, user 2026-12-28: at a slight bend of the line too a slow car was put back as far as it drove)
  if (u === p.u && !ramp && !round) { car.x = nx; car.z = nz; }
  else { car.x = f.x - f.tz * uc; car.z = f.z + f.tx * uc; }
  leadNorth(realDt);
  if (followWestExit() || exitLaneTransfer(sBefore) || bypassTransfer(sBefore) || edgeTransfer()) { p = { s: car.s, u: car.u }; f = route.frame(clampS(car.s)); }
  car.distance += Math.hypot(car.x - xBefore, car.z - zBefore);
  car.maxKmh = Math.max(car.maxKmh, Math.abs(car.v) * 3.6);
  // travel direction follows the motion along a true two-way road (never flip on one-way ramps or sharp interchange bends)
  const along = (-Math.sin(car.heading) * f.tx - Math.cos(car.heading) * f.tz) * Math.sign(car.v);
  if (Math.abs(car.v) > 0.8 && Math.abs(along) > 0.65 && f.opp >= 0.8) {
    const d = along > 0 ? 1 : -1;
    if (d !== car.dir) { car.dir = d; lastSign = -1; seedTraffic(); preferNatural(); toast(`折返 · 前往${CAMPUSES[destFor(car.dir)].label}`); }
  }
  // driving against the lanes of a fully two-way road (ignore ramp-to-urban transition zones where f.opp < 0.9)
  const wrongWay = f.opp > 0.9 && Math.abs(car.v) > 2 && car.dir * Math.sign(car.u) < 0 && Math.abs(car.u) > Math.max(1.8, (car.u > 0 ? f.ownA : f.oppA) + 0.6);
  if (wrongWay && now() - (car.wrongAt || 0) > 4000) { toast('⚠️ 逆向行駛！請回到右側車道', 2400); car.wrongAt = now(); }
  // scooter on the fast lanes beside a slow road (快慢車道分隔)
  const sepF = separator(f);
  if (car.spec.scooter && sepF && Math.abs(car.v) > 2 && car.dir * car.u > 0 && Math.abs(car.u) < sepF[0] && now() - (car.noScooterAt || 0) > 4500) {
    toast('⚠️ 快車道禁行機車，請行駛慢車道', 2400); car.noScooterAt = now(); car.noScooterWarns++;
  }
  // scooter entering innermost 禁行機車 lane on 3-lane divided arterials
  // (at 仁武 every lane inside the middle, mixed one: the inner car lane and the ramp lanes)
  if (car.spec.scooter && f.cw && Math.abs(car.v) > 2 && car.dir * car.u > 0 && now() - (car.noScooterAt || 0) > 4500) {
    const lanes = laneOffsets(f, car.dir);
    if (lanes.length >= 3 && Math.abs(car.u) < lanes[lanes.length - 2] - f.laneW / 2) {
      toast('⚠️ 內側車道禁行機車，請行駛中間或外側車道', 2400); car.noScooterAt = now(); car.noScooterWarns++;
    }
  }
  if (car.spec.scooter && !f.cw && !sepF && f.island > 0.6 && Math.round(f.lanes) >= 3 && Math.abs(car.v) > 2 && car.dir * car.u > 0) {
    const lat = Math.abs(car.u);
    if (lat >= f.ownA && lat < f.ownA + f.laneW && now() - (car.noScooterAt || 0) > 4500) {
      toast('⚠️ 內側車道禁行機車，請靠外側行駛', 2400); car.noScooterAt = now(); car.noScooterWarns++;
    }
  }
  // scooter on the overpass deck beside its 機車專用道
  if (car.spec.scooter && Math.abs(car.v) > 2) {
    const sp = route.scooterAt(clampS(car.s), car.dir);
    if (sp && sp.open > 0.98 && f.y - f.groundY > 1 && Math.abs(car.u) < Math.abs(sp.u) - sp.width / 2 && now() - (car.noScooterAt || 0) > 4500) {
      toast(`⚠️ 機車請行駛${sp.path.name}`, 2600); car.noScooterAt = now(); car.noScooterWarns++;
    }
  }
  // red light crossed in manual driving
  if (jAhead) {
    const line = stopLine(jAhead, car.dir), frontNow = car.s + car.dir * car.spec.len / 2;
    if ((line - frontBefore) * car.dir >= 0 && (frontNow - line) * car.dir > 0 && signalPhase(jAhead, car.simTime).state === 'red') {
      toast('⚠️ 闖紅燈！請在停止線前停車', 2400); car.redRuns++;
    }
  }
  checkPassengerPA();
  stepTraffic(realDt);
  checkGates(sBefore);
}

// Lane keeping (user 2026-12-12, on by default, L): with no steering input the car follows the road
// and settles into the lane it is in (the 機車專用道 for a scooter on one), so it never drifts into a
// kerb or barrier. Steering always wins: holding A/D changes lanes or leaves the road onto a ramp.
function keepLane(dt) {
  if (!car.laneKeep || car.v < 2) return;
  // not at the gate approaches / road ends (the campus link and road transfers steer there)
  if (route.full && (car.s < 40 || car.s > route.length - 40)) return;   // (ramps: from their start, to line up with the ramp)
  // after steering near a switchable interchange ramp, pause lane-keeping briefly so it never yanks back
  if (route.full && nearbyExitRamp(route, car.s, car.dir) && now() - (car.lastSteerAt || 0) < 1200) return;
  const f = route.frame(clampS(car.s));
  if (car.u < f.left - 0.5 || car.u > f.outer + 0.5) return;   // off the carriageway: leave it to the driver
  const along = -Math.sin(car.heading) * f.tx - Math.cos(car.heading) * f.tz;
  if (along * car.dir < 0.6) return;   // turning across the road or reversing: hands off
  const lanesAt = (fr, s) => {
    const out = laneCentres(fr, car.dir);
    if (car.spec.scooter) {
      const sp = route.scooterAt(clampS(s), car.dir);
      if (sp && sp.open > 0.98) out.push(sp.u); else out.push(out[out.length - 1] + car.dir * 0.8);
    }
    return out;
  };
  const lanes = lanesAt(f, car.s);
  const k = lanes.reduce((b, u, i) => Math.abs(u - car.u) < Math.abs(lanes[b] - car.u) ? i : b, 0);
  // aim at the same lane where it is L ahead (lanes shift where the road widens or narrows)
  const L = Math.max(8, car.v * 1.1), sL = clampS(car.s + car.dir * L);
  // (a lane that is the exit ramp's from there on: along the ramp)
  // (and beside our own ramp, uMax: a lane that stays the freeway's, along the freeway)
  const exit = car.dir > 0 && (route.laneExits || []).find(e => car.s < e.s && sL >= e.s && (e.uMax === undefined ? e.uMin && k >= e.from : k < e.main) && usable(e.road));
  if (exit) {
    const p = exit.road.project(car.x, car.z, null), h = exit.road.frame(Math.min(exit.road.length, p.s + L)), cc = laneCentres(h, 1), uu = cc[exit.uMax === undefined ? 0 : Math.min(k, cc.length - 1)];
    const w = Math.atan2(-(h.x - h.tz * uu - car.x), -(h.z + h.tx * uu - car.z));
    car.heading += Math.atan2(Math.sin(w - car.heading), Math.cos(w - car.heading)) * Math.min(1, dt * 2.6);
    return;
  }
  const g = route.frame(sL), ahead = lanesAt(g, sL);
  // the same lane there: counted from the outer edge where lanes open on the inner side
  const kA = (g.cw && f.cw) || g.grow === 2 ? Math.max(0, k + ahead.length - lanes.length) : Math.min(k, ahead.length - 1);
  const westU = car.dir > 0 ? westExitLimit(sL) : null;   // (being led over to the ramp west of 鼎金)
  const uc = route.clampU(g.i, westU === null ? ahead[kA] : Math.max(ahead[kA], westU));
  const px = g.x - g.tz * uc, pz = g.z + g.tx * uc;
  const want = Math.atan2(-(px - car.x), -(pz - car.z));
  car.heading += Math.atan2(Math.sin(want - car.heading), Math.cos(want - car.heading)) * Math.min(1, dt * 2.6);
}

// Stay behind the vehicle ahead in the player's lane.
// Cars ahead in our lane: the brakes come on in time and gently (at most BLOCK_DECEL), not the speed of the
// car ahead all at once (user 2026-12-25: 切換車道時的頓挫). One we have come alongside of in changing lanes
// makes room by keeping our pace while we slow down.
const BLOCK_DECEL = 8;
function blockByTraffic(dt) {
  const moveDir = car.autopilot ? car.dir : car.dir * Math.sign(car.v || 1), v0 = Math.abs(car.v);
  for (const t of traffic) {
    if (t.gone) continue;
    const gap = (t.s - car.s) * moveDir, need = (t.mesh.userData.len + car.spec.len) / 2 + 0.6;
    if (gap <= 0 || gap > need + v0 * v0 / BLOCK_DECEL + 2) continue;
    const f = route.frame(clampS(t.s)), du = Math.abs(laneU(t, f) - car.u);
    if (du >= 1.9) continue;
    const same = t.dir === moveDir, vt = same ? t.v : 0, room = gap - need;
    let v = vt + Math.sqrt(2 * BLOCK_DECEL * 0.8 * Math.max(0, room));
    if (room < 0 && same && vt > 3) { v = Math.max(vt, v0 - BLOCK_DECEL * 1.5 * dt); t.v = Math.max(t.v, Math.min(v0, t.v + 12 * dt)); }
    if (v < v0) car.v = Math.min(Math.abs(car.v), v) * Math.sign(car.v || 1);
    if (!car.autopilot && Math.abs(car.v) > 2 && gap < need + 0.5 && now() - lastBump > 1500) { toast('注意車距'); lastBump = now(); }
  }
}

// Reaching either campus gate drives straight into that campus page.
function checkGates() {
  if (!route.full) return;
  for (const [campus, near] of [[startCampus, car.s < 40], [endCampus, car.s > route.length - 40]]) {
    if (!near) continue;
    const [cx, cz] = toCampus(campus, car.x, car.z, routeId);
    const side = gateSide(campus, cx, cz);
    // only after having been clear of this gate line once: a car that leaves the gate at an angle
    // is not bounced straight back in (turning back right after leaving still works)
    if (side.out > 1.5) (car.gateClear ||= {})[campus] = true;
    if (!car.gateClear?.[campus]) continue;
    if (side.out < 0.3 && side.along > -0.2 && side.along < 1.2) { enterCampus(campus, cx, cz, side.out); return; }
  }
}
function enterCampus(campus, cx, cz, out) {
  car.done = true;
  const g = CAMPUSES[campus].gate, push = Math.max(0, out + CAMPUSES[campus].arriveDepth);   // come in past the gate line
  const pos = [cx - g.out[0] * push, cz - g.out[1] * push];
  sessionStorage.removeItem(DRIVE_HANDOFF);
  sessionStorage.removeItem(DRIVE_PROGRESS);
  const trip = { route: routeId, routeLabel: routeInfo.short, km: Number((car.distance / 1000).toFixed(1)), simSec: Math.round(car.simTime), realSec: Math.round(car.realTime), maxKmh: Math.round(car.maxKmh), redRuns: car.redRuns };
  sessionStorage.setItem(CAMPUS_ARRIVAL, JSON.stringify({ campus, vehicle: car.spec.id, color: car.color, pos, heading: car.heading, speed: Math.max(0, Math.min(car.v, 12)), passenger: car.passenger, from: 'drive', trip, at: Date.now() }));
  $('transitText').textContent = car.passenger ? `校車抵達${CAMPUSES[campus].label}` : `駛入${CAMPUSES[campus].label}`;
  $('transit').hidden = false;
  window.driveDebug.entered = campus;
  if (!window.driveDebug.holdNavigation) setTimeout(() => location.assign(CAMPUSES[campus].page), 250);
}

function placeMesh(mesh, s, u, heading, dir) {
  const f = route.frame(clampS(s));
  const uc = route.clampU(f.i, u);
  const x = f.x - f.tz * uc, z = f.z + f.tx * uc;
  mesh.position.set(x - world.ox, route.heightAt(clampS(s), u) + 0.03, z - world.oz);
  mesh.rotation.order = 'YXZ';
  mesh.rotation.set(Math.atan(f.grade) * dir, heading, 0);
  return f;
}

// Roads around the car for ZX's wide screen (its map draws in route coordinates, heading up).
const zxMap = { at: null, lines: [] };
function zxMapLines() {
  if (zxMap.at && zxMap.at[2] === route && Math.hypot(car.x - zxMap.at[0], car.z - zxMap.at[1]) < 120) return zxMap.lines;
  zxMap.at = [car.x, car.z, route];
  const line = (r, k, color) => {
    const pts = [];
    for (let i = Math.max(0, k - 120); i <= Math.min(r.n - 1, k + 120); i += 3) if (Math.hypot(r.x[i] - car.x, r.z[i] - car.z) < 1100) pts.push([r.x[i], r.z[i]]);
    return [color, r === route ? 22 : 13, pts];
  };
  zxMap.lines = [...net.nearSamples(car.x, car.z, 900)].filter(([ri]) => net.roads[ri] !== route).map(([ri, [k]]) => line(net.roads[ri], k, '#69757a'));
  zxMap.lines.push(line(route, route.frame(clampS(car.s)).i, '#a9c4b0'));
  return zxMap.lines;
}

function render(realDt) {
  const placeCar = () => { const f = placeMesh(car.mesh, car.s, car.u, car.heading, car.dir * Math.sign(car.v || 1)); car.mesh.position.x = car.x - world.ox; car.mesh.position.z = car.z - world.oz; return f; };
  const f = placeCar();
  const viewX = aerial.on ? aerial.x : car.x, viewZ = aerial.on ? aerial.z : car.z;
  if (Math.hypot(viewX - world.ox, viewZ - world.oz) > 800) { rebase(viewX, viewZ); placeCar(); }
  // what the scene follows: the car, or the point under the aerial camera
  const focus = aerial.on ? aerialFocus.set(aerial.x - world.ox, aerialGround(), aerial.z - world.oz) : car.mesh.position;
  const ud = car.mesh.userData, mult = car.autopilot ? car.mult : 1;
  if (ud.spinMeshes) for (const w of ud.spinMeshes) w.rotation.x -= (car.v * realDt * mult) / ud.wheelR;
  const keySteer = (keys.KeyD || keys.ArrowRight || touch.right ? 1 : 0) - (keys.KeyA || keys.ArrowLeft || touch.left ? 1 : 0);
  const steer = useHighwayWheel() ? steeringWheel.getSteer() : (car.steerSmooth ?? keySteer);
  const autoSteer = Math.max(-0.42, Math.min(0.42, -f.curv * car.dir * 38));
  car.steer += ((car.autopilot ? autoSteer : -steer * 0.42) - car.steer) * Math.min(1, realDt * 10);
  if (car.spec.scooter) {
    const targetLean = -car.steer * Math.min(1, Math.abs(car.v) / 14) * 0.55;
    car.lean += (targetLean - car.lean) * Math.min(1, realDt * 8);
    car.mesh.rotation.z = car.lean;
  } else { car.lean = 0; }
  if (ud.frontPivots) for (const w of ud.frontPivots) w.rotation.y = car.steer;
  if (ud.headMat) ud.headMat.emissiveIntensity = 0.6 + Math.max(dayNight.state.night, weather === 'rain' ? 0.6 : 0) * 1.4;
  for (const t of traffic) {
    const tf = route.frame(clampS(t.s));
    const u = laneU(t, tf), behind = (car.s - t.s) * car.dir;
    if (t.gone) continue;   // on a ramp now (stepRampTraffic)
    t.mesh.visible = !(t.dir < 0 && tf.opp < 0.5) && !(car.view === 'chase' && t.dir === car.dir && behind > 0 && behind < 16 && Math.abs(u - car.u) < 2.5);
    placeMesh(t.mesh, t.s, u, headingFor(tf, t.dir), t.dir);
  }
  updateCrossTraffic(realDt * mult);
  updateChunks();
  for (const g of chunks.values()) updateSignals(g, car.simTime);

  dayNight.update(focus, aerial.on ? focus.y : f.y);
  // Weather adjustments: tint sky/fog, animate 3D rain streaks, trigger distant thunder
  if (weather === 'cloudy') {
    scene.background.lerp(cloudyTint, 0.42); scene.fog.color.copy(scene.background); scene.fog.near = 200; scene.fog.far = 1150;
    sun.intensity *= 0.55;
  } else if (weather === 'rain') {
    scene.background.lerp(rainTint, 0.62); scene.fog.color.copy(scene.background); scene.fog.near = 110; scene.fog.far = 680;
    sun.intensity *= 0.32;
    if (now() > nextThunderAt) { nextThunderAt = now() + 9000 + Math.random() * 14000; audio.playThunder(); }
  } else {
    scene.fog.near = 260; scene.fog.far = 1500;
  }
  if (aerial.on) { scene.fog.near = Math.max(scene.fog.near, 350 + aerial.h * 1.6); scene.fog.far = Math.max(scene.fog.far, aerialRadius() + aerial.h * 1.5); }
  rainSystem.mesh.visible = weather === 'rain';
  if (weather === 'rain') {
    const pos = rainSystem.pos, drop = realDt * 28;
    for (let i = 0; i < rainSystem.count; i++) {
      let y = pos[i * 6 + 1] - drop;
      if (y < 0) y += 26;
      pos[i * 6 + 1] = y; pos[i * 6 + 4] = y - 1.15;
    }
    rainSystem.mesh.geometry.attributes.position.needsUpdate = true;
    rainSystem.mesh.position.set(focus.x, aerial.on ? focus.y : f.y, focus.z);
  }
  audio.update({ dt: realDt, daylight: dayNight.state.daylight, indoor: false, height: f.y, nearWater: null, rain: weather === 'rain' ? 1 : 0, walkSpeed: 0, ground: 'road', vehicle: car.spec.ownCockpit ? null : car.spec.scooter ? 'scooter' : 'car', speed: aerial.on ? 0 : car.v });

  if (car.spec.ownCockpit) {
    const nv = navView(), left = nv.dir > 0 ? nav.length - nv.s : nv.s;
    tickZx(car.mesh, { road: true, kmh: car.v * 3.6, throttle: car.autopilot ? undefined : car.gas, daylight: dayNight.state.daylight, hour: dayNight.hour(), x: car.x, z: car.z, heading: car.heading,
      lines: zxMapLines(), roadName: f.name?.name || '', gateDistance: left, goal: CAMPUSES[destFor(nv.dir)].label, firstPerson: car.view === 'driver', silent: aerial.on }, realDt, audio);
  }

  groundMat.color.lerp(groundColours[f.env], Math.min(1, realDt * 0.6));
  // Far backdrop plane stays well below per-chunk sloping terrain so it never slices hillside roads.
  ground.position.set(Math.round(focus.x / 50) * 50, Math.min(-10, (aerial.on ? focus.y : f.groundY) - 12), Math.round(focus.z / 50) * 50);
  hills.position.set(focus.x, 0, focus.z);
  ground.scale.setScalar(aerial.on ? 2 : 1);

  // Smooth auto-recenter after releasing drag-to-look
  if (!look.dragging && (Math.abs(look.yaw) > 1e-3 || Math.abs(look.pitch) > 1e-3) && now() - look.releasedAt > 1200) {
    const k = 1 - Math.exp(-realDt * 3.5);
    look.yaw *= (1 - k); look.pitch *= (1 - k);
    if (Math.abs(look.yaw) < 1e-3) look.yaw = 0;
    if (Math.abs(look.pitch) < 1e-3) look.pitch = 0;
  }

  const fwd = new THREE.Vector3(-Math.sin(car.heading), 0, -Math.cos(car.heading));
  const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
  const hasDebugCam = !!(debugView.cam || (debugView.eye && debugView.target) || debugView.top);
  const showCockpit = car.view === 'driver' && !hasDebugCam && !aerial.on;
  if (aerial.on) {
    // orbit over the focus point: pitch is the camera's angle below the horizon
    const back = aerial.h / Math.tan(aerial.pitch);
    camPos.set(focus.x + Math.sin(aerial.yaw) * back, focus.y + aerial.h, focus.z + Math.cos(aerial.yaw) * back);
    camera.position.copy(camPos); camLook.copy(focus);
    car.mesh.visible = !aerial.only;
  } else if ((car.view === 'window' || car.view === 'windowL') && car.spec.bus) {
    // Passenger's view from a window seat inside the bus (right or left side) with free-look
    const side = car.view === 'windowL' ? -1 : 1;
    const baseHeading = car.heading - side * 0.95 + look.yaw;
    const lookDir = new THREE.Vector3(-Math.sin(baseHeading), Math.sin(look.pitch) - 0.025, -Math.cos(baseHeading));
    const [ex, ey, ez] = car.mesh.userData.seatEye; car.mesh.updateMatrixWorld(true);
    camPos.set(ex * side, ey, ez).applyMatrix4(car.mesh.matrixWorld);   // stays in the seat on a slope
    camera.position.copy(camPos);
    camLook.copy(camPos).addScaledVector(lookDir, 18);
    car.mesh.visible = true;
  } else if (car.view === 'driver') {
    const eyeFwd = car.spec.eye ? -car.spec.eye[2] : car.spec.scooter ? -0.1 : car.spec.bus ? 4.2 : 0.2;
    const eyeY = driverEyeHeight(car.spec);
    camPos.copy(car.mesh.position).addScaledVector(fwd, eyeFwd).add(new THREE.Vector3(0, eyeY, 0));
    camPos.addScaledVector(right, car.spec.eye ? car.spec.eye[0] : car.spec.scooter ? 0 : car.spec.bus ? -0.65 : -0.35);
    if (car.spec.ownCockpit) { car.mesh.updateMatrixWorld(true); camPos.set(...car.spec.eye).applyMatrix4(car.mesh.matrixWorld); }   // stays in the seat on a slope
    camera.position.copy(camPos);
    const hLook = car.heading + look.yaw;
    const lookFwd = new THREE.Vector3(-Math.sin(hLook), 0, -Math.cos(hLook));
    camLook.copy(camPos).addScaledVector(lookFwd, 20).add(new THREE.Vector3(0, (f.grade * car.dir + Math.sin(look.pitch)) * 20, 0));
    car.mesh.visible = !!car.spec.ownCockpit;   // ZX: looking out of its own modelled cabin
  } else {
    car.mesh.visible = true;
    const chaseBack = car.spec.scooter ? 6 : car.spec.bus ? 14.5 : 9.5;
    const chaseUp = car.spec.scooter ? 2.6 : car.spec.bus ? 5.2 : 3.6;
    const orbitH = car.heading + look.yaw;
    const orbitFwd = new THREE.Vector3(-Math.sin(orbitH), 0, -Math.cos(orbitH));
    const up = Math.max(1.2, chaseUp + Math.sin(look.pitch) * chaseBack * 0.65);
    const back = chaseBack * Math.cos(Math.max(0, look.pitch) * 0.7);
    const want = car.mesh.position.clone().addScaledVector(orbitFwd, -back).add(new THREE.Vector3(0, up, 0));
    if (!camReady || look.dragging || camWant.distanceTo(want) > 60) { camPos.copy(want); camReady = true; }
    else if (realDt > 0) {
      // the exact answer for a target that moved evenly during the frame: a long frame does not change the distance
      const w = THREE.MathUtils.lerp(5, 8, Math.min(1, Math.abs(car.v) / 28)), q = Math.exp(-realDt * w), lag = (1 - q) / (w * realDt);
      for (const a of ['x', 'y', 'z']) camPos[a] = want[a] + (camPos[a] - camWant[a]) * q - (want[a] - camWant[a]) * lag;
    }
    camWant.copy(want);
    camera.position.copy(camPos);
    camLook.copy(car.mesh.position).addScaledVector(fwd, look.yaw ? 1.5 : 6).add(new THREE.Vector3(0, car.spec.bus ? 2.0 : 1.2, 0));
  }
  const inSeat = !aerial.on && !hasDebugCam && !!car.spec.bus && (car.view === 'window' || car.view === 'windowL');
  car.mesh.userData.setInside?.(inSeat);
  const wantNear = showCockpit || inSeat ? 0.05 : aerial.on ? 1.5 : 0.5, wantFar = aerial.on ? 9000 : 4000;
  if (camera.far !== wantFar) { camera.far = wantFar; camera.updateProjectionMatrix(); }
  // Driver's seat: a slightly wider view so the cluster and the top of the wheel both show.
  const wantFov = showCockpit && !car.spec.scooter ? 68 : 60;
  if (camera.near !== wantNear || camera.fov !== wantFov) { camera.near = wantNear; camera.fov = wantFov; camera.updateProjectionMatrix(); }
  if (car.cockpit) {
    car.cockpit.group.visible = showCockpit;
    if (showCockpit) {
      car.cockpit.group.position.copy(camPos);
      car.cockpit.group.rotation.order = 'YXZ';
      car.cockpit.group.rotation.set(Math.atan(f.grade) * car.dir, car.heading, car.spec.scooter ? car.lean * 0.75 : 0);
      const gear = Math.abs(car.v) < 0.2 ? 'P' : car.v < 0 ? 'R' : 'D';
      // Longitudinal / lateral acceleration (smoothed) for the cabin's body motion.
      const cm = car.cabinMotion || (car.cabinMotion = { v: car.v, h: car.heading, accel: 0, lateral: 0 });
      if (realDt > 0) {
        const dh = Math.atan2(Math.sin(car.heading - cm.h), Math.cos(car.heading - cm.h));
        const k = 1 - Math.exp(-realDt * 6);
        cm.accel += (Math.max(-12, Math.min(12, (car.v - cm.v) / realDt)) - cm.accel) * k;
        cm.lateral += (Math.max(-12, Math.min(12, car.v * dh / realDt)) - cm.lateral) * k;
      }
      cm.v = car.v; cm.h = car.heading;
      const hr = dayNight.hour(), progress = ($('progressText')?.textContent || '').split(' · ');
      car.cockpit.update({
        accel: cm.accel,
        lateral: cm.lateral,
        laneKeep: car.laneKeep,
        clock: `${String(Math.floor(hr) % 24).padStart(2, '0')}:${String(Math.floor((hr % 1) * 60)).padStart(2, '0')}`,
        next: $('nextSign')?.textContent || '',
        remain: progress.slice(0, 2).join(' · '),
        power: Math.min(1, 0.08 + Math.max(0, cm.accel) / (car.spec.accel || 8) + Math.abs(car.v) / (car.spec.topSpeed || 30) * 0.25),
        steer: car.steer,
        kmh: Math.abs(car.v) * 3.6,
        limit: f.limit || 0,
        autopilot: car.autopilot,
        gear,
        roadName: f.name?.name || '',
        rain: weather === 'rain',
        night: dayNight.state.night > 0.4,
        dt: realDt,
      });
    }
  }
  if (debugView.cam) { camera.position.copy(car.mesh.position).add(new THREE.Vector3(...debugView.cam)); camLook.copy(car.mesh.position); }
  if (debugView.eye && debugView.target) { camera.position.set(debugView.eye[0] - world.ox, debugView.eye[1], debugView.eye[2] - world.oz); camLook.set(debugView.target[0] - world.ox, debugView.target[1], debugView.target[2] - world.oz); }
  if (debugView.top) { camera.position.copy(car.mesh.position).add(new THREE.Vector3(0.01, debugView.top, 0)); camLook.copy(car.mesh.position); }
  camera.lookAt(camLook);
  // Live rear-view / side mirrors (one per frame, low resolution; skipped at the lowest quality).
  if (showCockpit && car.cockpit) car.cockpit.renderMirrors(renderer, scene, { heading: car.heading, show: [car.mesh], enabled: renderer.getPixelRatio() > 0.76 });
  renderer.render(scene, camera);
  perfStats(); quality.tick(performance.now());
  if (aerial.on) updateAerialHud(); else updateHud(f);
  drawMinimap();
}

// Passing a landmark (OSM): a short toast with its name (schools, temples, hospitals, …).
let passLandmarks = [];
let lastLandmarkS = null, landmarkToastAt = 0, signToastAt = 0;
// The car seen along the route followed (nav): its own s / dir there, also while on an interchange strip.
function navView() {
  if (route === nav) return car;
  const p = nav.project(car.x, car.z, car.navS ?? null);
  car.navS = p.s;
  return { ...car, s: p.s, u: p.u, dir: car.navDir || 1 };
}
function announceLandmarks() {
  const car = navView();
  const s = car.s;
  if (lastLandmarkS === null || Math.abs(s - lastLandmarkS) > 300) { lastLandmarkS = s; return; }
  const a = Math.min(lastLandmarkS, s), b = Math.max(lastLandmarkS, s);
  lastLandmarkS = s;
  const cd = car.autopilot && car.mult >= 10 ? 2800 : 1500;
  if (a === b || now() < landmarkToastAt) return;
  const l = passLandmarks.find(l => l.s > a && l.s <= b);
  if (l) { toast(`途經 ${l.name}`, 1600); landmarkToastAt = now() + cd; }
}

function updateHud(f) {
  announceLandmarks();
  const car = navView(), route = nav, data = nav.data, clampS = s => Math.max(0, Math.min(route.length, s));
  const kmh = Math.round(Math.abs(car.v) * 3.6);
  $('speedValue').textContent = kmh;
  const altEl = $('altitude');
  if (altEl) {
    const alt = Math.round(CAR.mesh.position.y);
    const pct = Math.round(f.grade * car.dir * 100);
    const arrow = pct >= 2 ? ` ↗${pct}%` : pct <= -2 ? ` ↘${Math.abs(pct)}%` : '';
    altEl.textContent = `海拔 ${alt} m${arrow}`;
  }
  $('limit').textContent = f.limit;
  $('limit').title = data.samples.limitOsm && data.samples.limitOsm[f.i] ? '速限（OpenStreetMap 標記）' : '速限（無標記路段：法定預設或模型值）';
  $('limit').classList.toggle('over', kmh > f.limit + 5);
  $('roadName').textContent = f.name.name;
  $('roadRef').hidden = !f.name.ref; $('roadRef').textContent = f.name.ref;
  const dest = destFor(car.dir);
  const left = car.dir > 0 ? Math.max(0, route.length - car.s) : Math.max(0, car.s);
  const done = car.dir > 0 ? car.s / route.length : 1 - car.s / route.length;
  $('progressFill').style.width = (100 * Math.max(0, Math.min(1, done))).toFixed(1) + '%';
  const i = route.indexAt(clampS(car.s)), mult = car.autopilot ? car.mult : 1, eta0 = etaTable(route);
  const eta = (car.dir > 0 ? eta0.toEnd[i] : eta0.toStart[i]) / mult;
  $('progressText').textContent = `前往${CAMPUSES[dest].label} · 剩 ${(left / 1000).toFixed(1)} km · 依速限約 ${formatDuration(eta)}（${mult}×）`;
  const signCd = car.autopilot && car.mult >= 10 ? 2600 : 0;
  if (car.dir > 0) {
    const next = data.signs.find(sg => sg.s > car.s + 2 && sg.kind !== 'gantry');
    $('nextSign').textContent = next ? `前方 ${formatDistance(next.s - car.s)} · ${next.kind === 'exit' ? '出口 ' : ''}${next.lines[0]}` : `前方 ${CAMPUSES[endCampus].label}`;
    const passed = data.signs.findIndex(sg => sg.s > car.s) - 1;
    if (passed !== lastSign && passed >= 0) { lastSign = passed; const sg = data.signs[passed]; if (now() >= signToastAt) { if (sg.kind === 'street') toast(`進入 ${sg.lines[0]}`, 1500); else if (sg.kind === 'exit') toast(`駛出 ${sg.lines[0]}`, 1700); signToastAt = now() + signCd; } }
  } else {
    const nSigns = data.northSigns || [];
    const next = nSigns.find(sg => sg.s < car.s - 2 && sg.kind !== 'gantry');
    $('nextSign').textContent = next ? `往${CAMPUSES[startCampus].label.slice(0, 2)} · 前方 ${formatDistance(car.s - next.s)} · ${next.kind === 'exit' ? '出口 ' : ''}${next.lines[0]}` : `往${CAMPUSES[startCampus].label.slice(0, 2)} · 前方 ${formatDistance(car.s)} ${CAMPUSES[startCampus].label}大門`;
    const passed = nSigns.findIndex(sg => sg.s < car.s) - 1;
    if (passed !== lastSign && passed >= 0) { lastSign = passed; const sg = nSigns[passed]; if (now() >= signToastAt) { if (sg.kind === 'street') toast(`進入 ${sg.lines[0]}`, 1500); else if (sg.kind === 'exit') toast(`駛出 ${sg.lines[0]}`, 1700); signToastAt = now() + signCd; } }
  }
  const oneWay = f.opp < 0.5;
  $('turnButton').disabled = car.passenger || !car.autopilot || oneWay;
  $('turnButton').title = oneWay ? '單向匝道無法折返' : '自動駕駛時折返（B）';
  const j = nextSignal(CAR.s + CAR.dir * car.spec.len / 2, CAR.dir), hint = $('signalHint');
  const dj = j ? (stopLine(j, CAR.dir) - (CAR.s + CAR.dir * car.spec.len / 2)) * CAR.dir : Infinity;
  if (dj < 220) {
    hint.hidden = false;
    const ph = signalPhase(j, car.simTime), label = { red: '紅燈', yellow: '黃燈', green: '綠燈' }[ph.state];
    hint.className = 'hud-signal ' + ph.state;
    hint.textContent = `路口 ${Math.max(0, Math.round(dj))} m · ${label} ${Math.ceil(ph.left)} s`;
  } else if (curRoad().full && !CAR.autopilot && !CAR.spec.scooter && curRoad().exitRamps?.length) {
    const ex = curRoad().exitRamps.find(e => e.dir === CAR.dir && usable(e.ramp) && (e.s - CAR.s) * CAR.dir > -30 && (e.s - CAR.s) * CAR.dir < 500);
    if (ex) {
      const d = Math.max(0, Math.round((ex.s - CAR.s) * CAR.dir));
      const arrow = ex.side > 0 ? '↗' : '↖', key = ex.side > 0 ? '靠右 D' : '靠左 A';
      hint.hidden = false;
      hint.className = 'hud-signal green';
      hint.textContent = `${arrow} ${ex.interchange || '交流道'} ${d > 0 ? d + ' m · ' : ''}${CAR.rampLane && ex.ramp.strip.ways.includes(CAR.rampLane.way) ? '本車道直上' : key + '可改走'}${ex.targetRoute.info.short}`;
    } else {
      hint.hidden = true;
    }
  } else {
    hint.hidden = true;
  }
}
const formatDistance = d => d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d / 10) * 10 + ' m';
function formatDuration(sec) { const m = Math.floor(sec / 60), s = Math.round(sec % 60); return m ? `${m} 分 ${s} 秒` : `${s} 秒`; }

// ---------------------------------------------------------------------------------------------
// Minimap & expandable full-route map (districts, key nodes, progress, labeled landmarks, live signals)
// ---------------------------------------------------------------------------------------------
const minimap = { zoom: false, headingUp: true, modalOpen: false, cacheKey: '', cache: document.createElement('canvas'), at: 0, modalAt: 0 };
let routeBox = null, routeNodes = [];
// Caches of the route followed (nav): its box, key nodes and passing landmarks.
function refreshNavCaches() {
  const route = nav, data = nav.data;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < route.n; i++) { x0 = Math.min(x0, route.x[i]); x1 = Math.max(x1, route.x[i]); z0 = Math.min(z0, route.z[i]); z1 = Math.max(z1, route.z[i]); }
  routeBox = { x0, x1, z0, z1 };
  routeNodes = nodesOf(route, data);
  passLandmarks = route.landmarks.filter(l => MAJOR_KINDS.has(l.kind) && (l.dist < 160 || (l.buildings && l.dist < 700)));
  minimap.cacheKey = '';
}
const ORIGIN_LL = data.origin || [120.404314, 22.781771];
const COS_LAT = Math.cos(ORIGIN_LL[1] * Math.PI / 180);
const toLonLat = (x, z) => [ORIGIN_LL[0] + x / (111320 * COS_LAT), ORIGIN_LL[1] - z / 110940];
const fromLonLat = (lon, lat) => [(lon - ORIGIN_LL[0]) * 111320 * COS_LAT, (ORIGIN_LL[1] - lat) * 110940];

function districtAt(x, z) {
  const known = basemap && basemap.districtAt(x, z); if (known) return known;
  const [lon, lat] = toLonLat(x, z);
  if (lat >= 22.748) return '燕巢區';
  if (lat >= 22.718) return lon >= 120.343 ? '大社區' : '楠梓區';
  if (lat >= 22.704) return lon >= 120.330 ? '仁武區' : '楠梓區';
  if (lat >= 22.684) return lon >= 120.330 ? '仁武區' : '左營區';
  if (lat >= 22.668) return lon >= 120.324 ? '三民區' : '左營區';
  if (lat >= 22.634) return '三民區';
  return '苓雅區';
}

const DISTRICT_ANCHORS = [
  ['燕巢區', 120.382, 22.778],
  ['大社區', 120.352, 22.732],
  ['楠梓區', 120.312, 22.735],
  ['仁武區', 120.354, 22.700],
  ['左營區', 120.302, 22.688],
  ['三民區', 120.328, 22.650],
  ['苓雅區', 120.326, 22.624],
].map(([name, lon, lat]) => {
  const [x, z] = fromLonLat(lon, lat);
  return { name, x, z };
});

function shortLandmarkName(name) {
  let s = String(name || '').trim();
  s = s.replace(/^高雄市(苓雅|三民|左營|楠梓|仁武|大社|燕巢)區/, '')
    .replace(/^高雄市立/, '')
    .replace(/^國立高雄師範大學和平校區$/, '高師大和平')
    .replace(/^國立高雄師範大學附屬高級中學$/, '高師大附中')
    .replace(/^私立/, '')
    .replace(/國民小學$/, '國小')
    .replace(/國民中學$/, '國中')
    .replace(/高級中學$/, '高中');
  return s.length > 7 ? s.slice(0, 7) + '…' : s;
}

const NODE_LABELS = [
  ['燕巢交流道', '燕巢IC', 1],
  ['高雄支線', '國10', 2],
  ['鼎金系統', '鼎金系統', 1],
  ['中山高速公路', '國1', 2],
  ['高雄交流道', '高雄IC', 1],
  ['橫山路', '台22橫山', 2],
  ['旗楠路', '旗楠路', 2],
  ['德民新橋', '德民新橋', 1],
  ['高楠公路', '高楠公路', 2],
  ['民族一路', '民族一路', 1],
  ['建國一路', '建國一路', 2],
];

function nodesOf(route, data) {
  const out = [];
  const used = new Set();
  const secs = data.sections || [];
  for (let k = 0; k < secs.length; k++) {
    const sec = secs[k], nm = data.names[sec.name]?.name || '';
    const nextS = k + 1 < secs.length ? secs[k + 1].s : route.length;
    const match = NODE_LABELS.find(([key]) => nm.includes(key));
    if (!match || used.has(match[1])) continue;
    used.add(match[1]);
    // Place highway/arterial labels near section midpoint; interchanges/bridges near entry
    const sAt = match[2] === 2 ? (sec.s + nextS) * 0.5 : sec.s + Math.min(220, (nextS - sec.s) * 0.35);
    const i = route.indexAt(Math.max(0, Math.min(route.length, sAt)));
    out.push({ s: sAt, i, x: route.x[i], z: route.z[i], label: match[1], prio: match[2], fullName: nm });
  }
  return out;
}
refreshNavCaches();

const LANDMARK_COLOR = {
  park: '#8fa478', school: '#6fa0a8', university: '#5c8fb0', hospital: '#d96b6b',
  temple: '#d98a4a', church: '#b5c2cc', mall: '#d19ca4', station: '#5ca9d6',
  sports: '#9ab08e', library: '#78a898',
};
const SIGNAL_COLOR = { red: '#e05a4f', yellow: '#e8c454', green: '#5ec483' };
const KIND_AHEAD = ['#e8cfc2', '#e0be8a', '#f2da9d'];
const KIND_DONE = ['#7d8a84', '#7d8a84', '#86948d'];

function refreshMapButtons() {
  if ($('mapModeBtn')) {
    $('mapModeBtn').textContent = minimap.zoom ? '附近' : '全程';
    $('mapModeBtn').setAttribute('aria-pressed', String(minimap.zoom));
  }
  if ($('mapHeadingBtn')) {
    $('mapHeadingBtn').hidden = !minimap.zoom;
    $('mapHeadingBtn').textContent = minimap.headingUp ? '車頭' : '北上';
    $('mapHeadingBtn').setAttribute('aria-pressed', String(minimap.headingUp));
  }
}
function toggleMinimapMode() {
  minimap.zoom = !minimap.zoom;
  minimap.cacheKey = '';
  minimap.at = 0;
  refreshMapButtons();
}
function toggleMinimapHeading() {
  minimap.headingUp = !minimap.headingUp;
  minimap.at = 0;
  refreshMapButtons();
}
// The expanded map: drag to pan, wheel / pinch / buttons to zoom (scale in px per metre).
const bigView = { scale: 0, cx: 0, cz: 0, follow: false, fit: null };
function bigZoom(k, px = null, py = null) {
  const cv = $('bigMap'); if (!cv || !bigView.fit) return;
  if (!bigView.scale) Object.assign(bigView, bigView.fit);
  const r = cv.getBoundingClientRect(), W = r.width, H = r.height;
  const ns = Math.max(bigView.fit.scale * 0.3, Math.min(1.6, bigView.scale * k));
  if (px !== null && !bigView.follow) {   // keep the point under the cursor fixed
    const wx = bigView.cx + (px - W / 2) / bigView.scale, wz = bigView.cz + (py - H / 2) / bigView.scale;
    bigView.cx = wx - (px - W / 2) / ns; bigView.cz = wz - (py - H / 2) / ns;
  }
  bigView.scale = ns; drawBigMap();
}
function bigPan(dx, dy) {
  if (!bigView.fit) return;
  if (!bigView.scale) Object.assign(bigView, bigView.fit);
  if (bigView.follow) { const c = navView(); bigView.cx = c.x; bigView.cz = c.z; bigView.follow = false; }
  bigView.cx -= dx / bigView.scale; bigView.cz -= dy / bigView.scale; drawBigMap(); refreshBigButtons();
}
function bigCentre() { if (!bigView.scale && bigView.fit) Object.assign(bigView, bigView.fit); bigView.follow = true; bigView.scale = Math.max(bigView.scale, 0.12); drawBigMap(); refreshBigButtons(); }
function bigFit() { bigView.scale = 0; bigView.follow = false; drawBigMap(); refreshBigButtons(); }
function refreshBigButtons() { if ($('mapFollowBtn')) $('mapFollowBtn').setAttribute('aria-pressed', String(bigView.follow)); }
(() => {
  const cv = $('bigMap'); if (!cv) return;
  const pts = new Map(); let pinch = 0;
  cv.addEventListener('wheel', e => { e.preventDefault(); const r = cv.getBoundingClientRect(); bigZoom(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; });
  cv.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); if (!p) return;
    if (pts.size === 1) bigPan(e.clientX - p[0], e.clientY - p[1]);
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) bigZoom(d / pinch); pinch = d;
    }
  });
  const up = e => { pts.delete(e.pointerId); pinch = 0; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('dblclick', e => { const r = cv.getBoundingClientRect(); bigZoom(2, e.clientX - r.left, e.clientY - r.top); });
  for (const [id, fn] of [['mapZoomIn', () => bigZoom(1.6)], ['mapZoomOut', () => bigZoom(1 / 1.6)], ['mapFollowBtn', bigCentre], ['mapFitBtn', bigFit]]) if ($(id)) $(id).onclick = fn;
})();
function openMapModal() {
  const m = $('mapModal'); if (!m) return;
  bigView.scale = 0; bigView.follow = false; refreshBigButtons();
  minimap.modalOpen = true;
  m.hidden = false;
  minimap.modalAt = 0;
  drawBigMap();
}
function closeMapModal() {
  const m = $('mapModal'); if (!m) return;
  minimap.modalOpen = false;
  m.hidden = true;
}
refreshMapButtons();

function drawOutlinedText(ctx, text, x, y, fill = '#f4f1ea', stroke = '#2c3531', lineW = 3) {
  ctx.lineJoin = 'round';
  ctx.lineWidth = lineW;
  ctx.strokeStyle = stroke;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

function drawOverviewTo(ctx, W, H, opts = {}) {
  const car = navView(), route = nav, clampS = s => Math.max(0, Math.min(route.length, s));
  const compact = !!opts.compact, detailed = !!opts.detailed;
  const pad = detailed ? 32 : compact ? 14 : 20;
  let scale = Math.min((W - 2 * pad) / Math.max(1, routeBox.x1 - routeBox.x0), (H - 2 * pad) / Math.max(1, routeBox.z1 - routeBox.z0));
  let cx = (routeBox.x0 + routeBox.x1) / 2, cz = (routeBox.z0 + routeBox.z1) / 2;
  const view = opts.view;   // the expanded map's own pan / zoom (bigView)
  if (view) { view.fit = { scale: scale * 0.82, cx, cz }; ({ scale, cx, cz } = view.scale ? view : view.fit); if (view.follow) { const c = navView(); cx = c.x; cz = c.z; } }
  const P = (x, z) => [W / 2 + (x - cx) * scale, H / 2 + (z - cz) * scale];

  ctx.fillStyle = '#49544f';
  ctx.fillRect(0, 0, W, H);
  if (basemap) ctx.drawImage(basemapLayer(W, H, scale, cx, cz, detailed), 0, 0, W, H);
  // Subtle coordinate grid
  ctx.strokeStyle = '#ffffff0d'; ctx.lineWidth = 1;
  const stepPx = detailed ? 56 : 36;
  for (let gx = stepPx; gx < W; gx += stepPx) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
  for (let gy = stepPx; gy < H; gy += stepPx) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }

  // District watermark labels (the base map draws its own)
  ctx.font = `700 ${detailed ? 12 : compact ? 9 : 10}px "PingFang TC","Noto Sans TC",sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#d9d2c544';
  if (!basemap) for (const d of DISTRICT_ANCHORS) {
    const [dx, dy] = P(d.x, d.z);
    if (dx > 14 && dx < W - 14 && dy > 16 && dy < H - 14) ctx.fillText(d.name, dx, dy);
  }

  // Route polyline: split into traveled vs remaining
  const carIdx = route.indexAt(clampS(car.s));
  const stride = detailed ? 3 : 6;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let i = 0; i < route.n - 1; i += stride) {
    const j = Math.min(route.n - 1, i + stride);
    const done = car.dir > 0 ? i < carIdx : i > carIdx;
    ctx.strokeStyle = done ? KIND_DONE[route.kind[i]] : KIND_AHEAD[route.kind[i]];
    ctx.lineWidth = detailed ? (route.kind[i] === 2 ? 5.5 : 4) : compact ? (route.kind[i] === 2 ? 3.2 : 2.4) : (route.kind[i] === 2 ? 4.2 : 3);
    ctx.beginPath(); ctx.moveTo(...P(route.x[i], route.z[i])); ctx.lineTo(...P(route.x[j], route.z[j])); ctx.stroke();
  }

  // Major landmarks dots on detailed big map
  if (detailed) {
    for (const l of route.landmarks) {
      if (!MAJOR_KINDS.has(l.kind)) continue;
      if (l.buildings) {   // campuses passed on the way (OSM outline and building footprints)
        ctx.fillStyle = '#c9b8a666'; ctx.beginPath(); l.poly.forEach(([x, z], k) => ctx[k ? 'lineTo' : 'moveTo'](...P(x, z))); ctx.closePath(); ctx.fill();
        if (scale > 0.25) { ctx.fillStyle = '#e8dccdcc'; for (const b of l.buildings) { ctx.beginPath(); b.poly.forEach(([x, z], k) => ctx[k ? 'lineTo' : 'moveTo'](...P(x, z))); ctx.closePath(); ctx.fill(); } }
        const [cx2, cy2] = P(...l.centre); ctx.font = '700 11px "PingFang TC","Noto Sans TC",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if (cx2 > 30 && cx2 < W - 30 && cy2 > 20 && cy2 < H - 20) drawOutlinedText(ctx, l.label || l.name, cx2, cy2, '#f0e2d0', '#26302c', 3);
        continue;
      }
      const [lx, ly] = P(...(l.at || [route.x[route.indexAt(l.s)], route.z[route.indexAt(l.s)]]));
      ctx.fillStyle = (LANDMARK_COLOR[l.kind] || '#d9d2c5') + 'bb';
      ctx.beginPath(); ctx.arc(lx, ly, 2.4, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Key nodes & campus endpoints with label de-overlap
  const placed = [];
  const fits = (bx, by, bw, bh) => {
    if (bx < 4 || bx + bw > W - 4 || by < 16 || by + bh > H - 4) return false;
    return placed.every(([ox, oy, ow, oh]) => bx > ox + ow + 2 || bx + bw + 2 < ox || by > oy + oh + 1 || by + bh + 1 < oy);
  };
  const placeLabel = (text, px, py, fontPx, color, dotR, dotCol) => {
    ctx.font = `700 ${fontPx}px "PingFang TC","Noto Sans TC",sans-serif`;
    const tw = ctx.measureText(text).width, th = fontPx + 2;
    ctx.fillStyle = dotCol; ctx.strokeStyle = '#2c3531'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(px, py, dotR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    const candidates = [
      [px + dotR + 4, py - th / 2],
      [px - dotR - 4 - tw, py - th / 2],
      [px - tw / 2, py - dotR - th - 2],
      [px - tw / 2, py + dotR + 2],
    ];
    for (const [lx, ly] of candidates) {
      if (fits(lx, ly, tw, th)) {
        placed.push([lx, ly, tw, th]);
        ctx.textAlign = 'left'; ctx.textBaseline = 'top';
        drawOutlinedText(ctx, text, lx, ly, color, '#26302c', 3);
        return true;
      }
    }
    return false;
  };

  const endFont = detailed ? 13 : compact ? 10 : 12;
  for (const [label, i] of [[CAMPUSES[startCampus].label.slice(0, 2), 0], [CAMPUSES[endCampus].label.slice(0, 2), route.n - 1]]) {
    const [px, pz] = P(route.x[i], route.z[i]);
    placeLabel(label, px, pz, endFont, '#ffffff', detailed ? 5 : 4, '#e8cfc2');
  }

  const nodeFont = detailed ? 11 : compact ? 9 : 10;
  const sortedNodes = [...routeNodes].sort((a, b) => a.prio - b.prio);
  for (const nd of sortedNodes) {
    if (compact && nd.prio > 1) continue;
    const [px, pz] = P(nd.x, nd.z);
    placeLabel(nd.label, px, pz, nodeFont, '#f4e6c8', detailed ? 3.5 : 2.8, '#f0d8a8');
  }

  // Car marker
  const [px, pz] = P(car.x, car.z);
  ctx.save(); ctx.translate(px, pz);
  ctx.fillStyle = '#ffdf8a33'; ctx.beginPath(); ctx.arc(0, 0, detailed ? 12 : 9, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(-car.heading);
  ctx.fillStyle = '#ffdf8a'; ctx.strokeStyle = '#26302c'; ctx.lineWidth = 2;
  const sz = detailed ? 8.5 : compact ? 6 : 7.5;
  ctx.beginPath(); ctx.moveTo(0, -sz); ctx.lineTo(sz * 0.72, sz * 0.78); ctx.lineTo(-sz * 0.72, sz * 0.78); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();

  // Top corner tags
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.font = `700 ${compact ? 9 : 11}px sans-serif`;
  drawOutlinedText(ctx, 'N ↑', 6, 5, '#f4f1ea', '#26302c', 2.5);
  ctx.textAlign = 'right';
  drawOutlinedText(ctx, `${(route.length / 1000).toFixed(1)} km`, W - 6, 5, '#e8cfc2', '#26302c', 2.5);
  if (detailed) {   // scale bar and data credit
    const m = [100, 200, 500, 1000, 2000, 5000].find(v => v * scale > 60) || 5000, bw = m * scale;
    ctx.strokeStyle = '#f4f1ea'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(10, H - 22); ctx.lineTo(10, H - 18); ctx.lineTo(10 + bw, H - 18); ctx.lineTo(10 + bw, H - 22); ctx.stroke();
    ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.font = '700 10px sans-serif';
    drawOutlinedText(ctx, m >= 1000 ? `${m / 1000} km` : `${m} m`, 14 + bw, H - 13, '#f4f1ea', '#26302c', 2.5);
    if (basemap) { ctx.textAlign = 'right'; ctx.font = '9px sans-serif'; drawOutlinedText(ctx, '© OpenStreetMap contributors · Overture Maps', W - 6, H - 4, '#d9d2c5', '#26302c', 2); }
  }
  ctx.textAlign = 'left';
}

// Base map layer cached per view (drawn again only when the view or size changes).
const baseCache = { key: '', cv: document.createElement('canvas') };
function basemapLayer(W, H, scale, cx, cz, detailed) {
  const dpr = Math.min(devicePixelRatio || 1, 2), key = [W, H, scale.toFixed(5), cx.toFixed(1), cz.toFixed(1), detailed, dpr].join();
  const c = detailed ? baseCache : (baseCache.small ||= { key: '', cv: document.createElement('canvas') });
  if (c.key === key) return c.cv;
  c.key = key; c.cv.width = Math.round(W * dpr); c.cv.height = Math.round(H * dpr);
  const ctx = c.cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const P = (x, z) => [W / 2 + (x - cx) * scale, H / 2 + (z - cz) * scale];
  const box = [cx - W / 2 / scale, cx + W / 2 / scale, cz - H / 2 / scale, cz + H / 2 / scale];
  basemap.draw(ctx, P, box, scale, { wide: detailed });
  const placed = [[W - 64, 20, 60, 160]], fits = (bx, by, bw, bh) => bx > 4 && bx + bw < W - 4 && by > 18 && by + bh < H - 18 && placed.every(([ox, oy, ow, oh]) => bx > ox + ow + 4 || bx + bw + 4 < ox || by > oy + oh + 2 || by + bh + 2 < oy);
  basemap.labels(ctx, P, box, scale, W, H, detailed ? fits : () => false, placed);
  return c.cv;
}

function drawNearbyTo(ctx, W, H, compact) {
  const span = 1200, scale = W / span;
  const rot = minimap.headingUp ? car.heading : 0;
  const cosR = Math.cos(rot), sinR = Math.sin(rot);
  const P = (x, z) => {
    const dx = x - car.x, dz = z - car.z;
    const rx = dx * cosR - dz * sinR, rz = dx * sinR + dz * cosR;
    return [W / 2 + rx * scale, H / 2 + rz * scale];
  };

  ctx.fillStyle = '#49544f';
  ctx.fillRect(0, 0, W, H);

  if (basemap) { const r = span * 0.75; basemap.draw(ctx, P, [car.x - r, car.x + r, car.z - r, car.z + r], scale); }

  // Subtle distance ring (300 m)
  ctx.strokeStyle = '#ffffff12'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(W / 2, H / 2, 300 * scale, 0, Math.PI * 2); ctx.stroke();

  // Other roads of the network around the car (the other routes, interchange ramps and mainlines)
  ctx.strokeStyle = '#8b9690aa'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [ri, [k]] of net.nearSamples(car.x, car.z, 760)) {
    const r = net.roads[ri];
    if (r === route) continue;
    ctx.lineWidth = Math.max(1.8, (r.cs.outer[k] - r.cs.left[k]) * scale);
    const a = Math.max(0, k - 200), b = Math.min(r.n - 1, k + 200);
    for (let i = a; i < b; i++) {
      if (r.shadow[i]) continue;
      ctx.beginPath(); ctx.moveTo(...P(r.x[i], r.z[i])); ctx.lineTo(...P(r.x[i + 1], r.z[i + 1])); ctx.stroke();
    }
  }

  // Nearby urban cross-street legs
  ctx.strokeStyle = '#7e8a84cc'; ctx.lineWidth = Math.max(1.8, 12 * scale);
  for (const j of route.junctions || []) {
    if (Math.abs(j.s - car.s) > 700 || !j.legsGeo) continue;
    for (const leg of j.legsGeo) {
      const [jx, jz] = leg.x0 !== undefined ? [leg.x0, leg.z0] : [route.x[j.i], route.z[j.i]];
      const len = leg.len || 70;
      ctx.beginPath();
      ctx.moveTo(...P(jx, jz));
      ctx.lineTo(...P(jx + leg.dx * len, jz + leg.dz * len));
      ctx.stroke();
    }
  }

  // Main route polyline around car
  const carIdx = route.indexAt(clampS(car.s));
  const lo = Math.max(0, carIdx - 220), hi = Math.min(route.n - 1, carIdx + 220);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let i = lo; i < hi; i++) {
    const done = car.dir > 0 ? i < carIdx : i > carIdx;
    ctx.strokeStyle = done ? KIND_DONE[route.kind[i]] : KIND_AHEAD[route.kind[i]];
    ctx.lineWidth = Math.max(2.5, (route.cs.outer[i] - route.cs.left[i]) * scale);
    ctx.beginPath(); ctx.moveTo(...P(route.x[i], route.z[i])); ctx.lineTo(...P(route.x[i + 1], route.z[i + 1])); ctx.stroke();
  }

  // Landmarks (polygons + colored dots + non-overlapping short labels)
  const placed = [];
  const fits = (bx, by, bw, bh) => {
    if (bx < 4 || bx + bw > W - 4 || by < 16 || by + bh > H - 4) return false;
    return placed.every(([ox, oy, ow, oh]) => bx > ox + ow + 2 || bx + bw + 2 < ox || by > oy + oh + 1 || by + bh + 1 < oy);
  };
  const labelCandidates = [];
  for (const l of route.landmarks) {
    if (Math.abs(l.s - car.s) > 680) continue;
    const col = LANDMARK_COLOR[l.kind] || '#d9d2c5';
    ctx.fillStyle = col + '88';
    let lx, ly;
    if (l.poly && l.poly.length >= 3) {
      let sx = 0, sz = 0;
      ctx.beginPath();
      l.poly.forEach(([x, z], k) => {
        sx += x; sz += z;
        const [px, pz] = P(x, z);
        if (k) ctx.lineTo(px, pz); else ctx.moveTo(px, pz);
      });
      ctx.closePath(); ctx.fill();
      [lx, ly] = P(sx / l.poly.length, sz / l.poly.length);
    } else if (l.at) {
      [lx, ly] = P(...l.at);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(lx, ly, 3, 0, Math.PI * 2); ctx.fill();
    } else continue;
    if (MAJOR_KINDS.has(l.kind) || l.kind === 'park') {
      labelCandidates.push({ name: shortLandmarkName(l.name), lx, ly, col, d: Math.abs(l.s - car.s) });
    }
  }
  labelCandidates.sort((a, b) => a.d - b.d);
  const lmFont = compact ? 8.5 : 10;
  ctx.font = `700 ${lmFont}px "PingFang TC","Noto Sans TC",sans-serif`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  for (const lc of labelCandidates) {
    if (lc.lx < 6 || lc.lx > W - 6 || lc.ly < 16 || lc.ly > H - 6) continue;
    const tw = ctx.measureText(lc.name).width, th = lmFont + 2;
    const tx = Math.max(4, Math.min(W - tw - 4, lc.lx - tw / 2));
    const ty = lc.ly - th / 2;
    if (fits(tx, ty, tw, th)) {
      placed.push([tx, ty, tw, th]);
      drawOutlinedText(ctx, lc.name, tx, ty, '#f4f1ea', '#26302c', 2.8);
    }
  }

  // Live traffic signals (real red/yellow/green state)
  for (const j of route.signals) {
    if (Math.abs(j.s - car.s) > 680) continue;
    const [px, pz] = P(route.x[j.i], route.z[j.i]);
    if (px < 0 || px > W || pz < 0 || pz > H) continue;
    const ph = signalPhase(j, car.simTime);
    ctx.fillStyle = SIGNAL_COLOR[ph.state] || '#f4f1ea';
    ctx.strokeStyle = '#26302c'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(px, pz, compact ? 3.0 : 3.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  // Nearby NPC traffic dots
  ctx.fillStyle = '#dce4e6cc';
  for (const t of traffic) {
    if (Math.abs(t.s - car.s) > 580) continue;
    const tf = route.frame(clampS(t.s)), u = laneU(t, tf);
    const [px, pz] = P(tf.x - tf.tz * u, tf.z + tf.tx * u);
    if (px < 2 || px > W - 2 || pz < 2 || pz > H - 2) continue;
    ctx.beginPath(); ctx.arc(px, pz, 1.8, 0, Math.PI * 2); ctx.fill();
  }

  // Player arrow (always centered; points UP in headingUp mode, rotates in north-up mode)
  ctx.save(); ctx.translate(W / 2, H / 2);
  ctx.rotate(minimap.headingUp ? 0 : -car.heading);
  ctx.fillStyle = '#ffdf8a'; ctx.strokeStyle = '#26302c'; ctx.lineWidth = 2;
  const sz = compact ? 6.5 : 8;
  ctx.beginPath(); ctx.moveTo(0, -sz); ctx.lineTo(sz * 0.72, sz * 0.78); ctx.lineTo(-sz * 0.72, sz * 0.78); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();

  // Compass indicator & scale
  ctx.save(); ctx.translate(15, 14);
  ctx.rotate(rot);
  ctx.fillStyle = '#e06c60'; ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(3, 1); ctx.lineTo(-3, 1); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f4f1ea'; ctx.beginPath(); ctx.moveTo(0, 7); ctx.lineTo(3, 1); ctx.lineTo(-3, 1); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.font = `700 ${compact ? 9 : 10}px sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  drawOutlinedText(ctx, 'N', 24, 9, '#f4f1ea', '#26302c', 2.5);
  ctx.textAlign = 'right';
  drawOutlinedText(ctx, '1.2 km', W - 6, 6, '#e8cfc2', '#26302c', 2.5);
  ctx.textAlign = 'left';
}

function drawBigMap() {
  const car = navView(), route = nav, data = nav.data, clampS = s => Math.max(0, Math.min(route.length, s));
  const cv = $('bigMap'); if (!cv) return;
  const rect = cv.getBoundingClientRect();
  const cssW = Math.max(260, Math.round(rect.width || 440));
  const cssH = Math.max(260, Math.round(rect.height || cssW));
  const dpr = Math.min(devicePixelRatio || 1, 2);
  if (cv.width !== Math.round(cssW * dpr) || cv.height !== Math.round(cssH * dpr)) {
    cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
  }
  const ctx = cv.getContext('2d');
  ctx.save(); ctx.scale(dpr, dpr);
  drawOverviewTo(ctx, cssW, cssH, { detailed: true, view: bigView });
  ctx.restore();

  const f = curRoad().frame(Math.max(0, Math.min(curRoad().length, CAR.s)));
  const distName = districtAt(car.x, car.z);
  const doneKm = ((car.dir > 0 ? car.s : route.length - car.s) / 1000).toFixed(1);
  const totalKm = (route.length / 1000).toFixed(1);
  if ($('mapModalTitle')) $('mapModalTitle').textContent = `${routeInfo.short} · ${distName} ${f.name.name}（${doneKm}/${totalKm} km）`;

  const list = $('mapMilestones');
  if (!list) return;
  const secs = data.sections || [];
  const items = secs.map((sec, idx) => {
    const nextS = idx + 1 < secs.length ? secs[idx + 1].s : route.length;
    const nm = data.names[sec.name];
    return { s0: sec.s, s1: nextS, label: (nm.ref ? nm.ref + ' ' : '') + nm.name };
  });
  const ordered = car.dir > 0 ? items : [...items].reverse();
  list.innerHTML = ordered.map(it => {
    const isCurrent = car.s >= it.s0 && car.s <= it.s1;
    const isPassed = car.dir > 0 ? car.s > it.s1 : car.s < it.s0;
    const rem = car.dir > 0 ? Math.max(0, it.s0 - car.s) : Math.max(0, car.s - it.s1);
    const badge = isCurrent ? '▶ 目前' : isPassed ? '✓ 已過' : `剩 ${formatDistance(rem)}`;
    return `<div class="ms-item${isCurrent ? ' current' : isPassed ? ' passed' : ''}"><span>${it.label}</span><small>${badge}</small></div>`;
  }).join('');
}

function drawMinimap() {
  if (now() - minimap.at < 90) return;
  minimap.at = now();
  const cv = $('minimap'); if (!cv) return;
  const rect = cv.getBoundingClientRect();
  const cssW = Math.round(rect.width || 220), cssH = Math.round(rect.height || 220);
  const compact = cssW <= 150;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  if (cv.width !== Math.round(cssW * dpr) || cv.height !== Math.round(cssH * dpr)) {
    cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
  }
  const ctx = cv.getContext('2d');
  ctx.save(); ctx.scale(dpr, dpr);
  if (minimap.zoom) drawNearbyTo(ctx, cssW, cssH, compact);
  else drawOverviewTo(ctx, cssW, cssH, { compact });
  ctx.restore();

  const f = route.frame(clampS(car.s));
  const nv = navView();
  const distName = districtAt(car.x, car.z);
  const doneKm = ((nv.dir > 0 ? nv.s : nav.length - nv.s) / 1000).toFixed(1);
  const totalKm = (nav.length / 1000).toFixed(1);
  if ($('mapInfo')) $('mapInfo').textContent = compact ? `${distName} · ${f.name.name}` : `${distName} · ${f.name.name} · ${doneKm}/${totalKm} km`;
  if (minimap.modalOpen && now() - minimap.modalAt > 350) { minimap.modalAt = now(); drawBigMap(); }
}

// ---------------------------------------------------------------------------------------------
// 空中觀察 (user 2026-12-19: look at the routes from the air while developing). From the car (O or
// 🛰) the trip pauses and the camera flies freely over the streamed scenery; O again returns to the
// car where it stopped. drive-overview.html opens it directly (?fly=x,z,heading&road=id) without
// any car: nothing can be driven then (cars are still never summoned), and leaving returns to the
// overview. Roads stream around the point under the camera, every road of the network, out to a
// radius that grows with the height (capped for slower GPUs).
// ---------------------------------------------------------------------------------------------
const AERIAL_MIN = 20, AERIAL_MAX = 650;
const aerial = { on: false, only: false, x: 0, z: 0, h: 140, yaw: 0, pitch: 0.9, drag: null, hudAt: 0 };
const aerialFocus = new THREE.Vector3();
function aerialRadius() { return Math.max(900, Math.min(2300, 700 + aerial.h * 2.6)); }
function aerialGround() { return terrain ? terrain.heightAt(aerial.x, aerial.z) : 0; }
const NET_BOX = (() => {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const r of net.roads) for (let i = 0; i < r.n; i += 8) { x0 = Math.min(x0, r.x[i]); x1 = Math.max(x1, r.x[i]); z0 = Math.min(z0, r.z[i]); z1 = Math.max(z1, r.z[i]); }
  return [x0 - 2000, x1 + 2000, z0 - 2000, z1 + 2000];
})();
function setAerialUi(on) {
  $('aerialBox').hidden = !on; $('aerialCross').hidden = !on;
  $('hud').hidden = on; $('hint').hidden = on || car.passenger || matchMedia('(pointer:coarse)').matches;
  $('touch').hidden = on || car.passenger || !matchMedia('(pointer:coarse)').matches;
  $('minimapBox').hidden = on && aerial.only;
  $('aerialExit').textContent = aerial.only ? '返回路線總覽' : '回到車上';
  if (on) steeringWheel.setVisible(false);
}
function toggleAerial(on = !aerial.on) {
  if (!started || car.done || car.passenger || aerial.only && !on) { if (aerial.only && !on) leaveAerialOnly(); return; }
  if (on === aerial.on) return;
  aerial.on = on; aerial.drag = null;
  if (on) {
    aerial.x = car.x; aerial.z = car.z; aerial.yaw = car.heading; aerial.h = 140; aerial.pitch = 0.9;
    for (const k of Object.keys(keys)) keys[k] = false;
    toast('🛰 空中觀察 · 車子已暫停<br>W A S D 移動 · 滾輪調高度 · O 回到車上', 2600);
  } else {
    rebase(car.x, car.z); camReady = false; last = performance.now();
    for (const k of Object.keys(keys)) keys[k] = false;
    toast('回到車上', 1200);
  }
  setAerialUi(on);
}
function leaveAerialOnly() {
  location.href = `./drive-overview.html#${aerial.x.toFixed(0)},${aerial.z.toFixed(0)},1.2`;
}
function stepAerial(dt) {
  const fast = keys.ShiftLeft || keys.ShiftRight ? 3 : 1, sp = Math.max(30, aerial.h * 1.2) * fast * dt;
  const mf = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const mr = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  const fx = -Math.sin(aerial.yaw), fz = -Math.cos(aerial.yaw);
  aerial.x = Math.max(NET_BOX[0], Math.min(NET_BOX[1], aerial.x + (fx * mf - fz * mr) * sp));
  aerial.z = Math.max(NET_BOX[2], Math.min(NET_BOX[3], aerial.z + (fz * mf + fx * mr) * sp));
  aerial.yaw += ((keys.KeyQ ? 1 : 0) - (keys.KeyE ? 1 : 0)) * 1.3 * dt;
  const climb = (keys.KeyR || keys.PageUp ? 1 : 0) - (keys.KeyF || keys.PageDown ? 1 : 0);
  if (climb) setAerialHeight(aerial.h * Math.exp(climb * 1.1 * dt));
  if (aerial.only) car.simTime = (car.simTime || 0) + dt;   // signals keep cycling
}
function setAerialHeight(h) { aerial.h = Math.max(AERIAL_MIN, Math.min(AERIAL_MAX, h)); }
function aerialPointerDown(e) {
  aerial.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey };
  try { renderer.domElement.setPointerCapture(e.pointerId); } catch {}
}
function aerialPointerMove(e) {
  const d = aerial.drag; if (e.pointerId !== d.id) return;
  const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY;
  if (d.pan) {
    // ground metres per screen pixel at the focus distance
    const dist = aerial.h / Math.sin(aerial.pitch), mpp = 2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / innerHeight;
    const fx = -Math.sin(aerial.yaw), fz = -Math.cos(aerial.yaw);
    aerial.x -= (-fz * dx - fx * dy / Math.sin(aerial.pitch)) * mpp;
    aerial.z -= (fx * dx - fz * dy / Math.sin(aerial.pitch)) * mpp;
  } else {
    aerial.yaw -= dx * 0.005;
    aerial.pitch = Math.max(0.3, Math.min(1.53, aerial.pitch + dy * 0.004));
  }
}
renderer.domElement.addEventListener('wheel', e => {
  if (!aerial.on) return;
  e.preventDefault(); setAerialHeight(aerial.h * Math.exp(e.deltaY * (e.deltaMode ? 0.04 : 0.0012)));
}, { passive: false });
renderer.domElement.addEventListener('contextmenu', e => { if (aerial.on) e.preventDefault(); });
function updateAerialHud() {
  if (now() - aerial.hudAt < 200) return;
  aerial.hudAt = now();
  $('aerialAlt').textContent = `高度 ${Math.round(aerial.h)} m · 地面海拔 ${aerialGround().toFixed(0)} m`;
  let best = null;
  for (const [ri, [i, d2]] of net.nearSamples(aerial.x, aerial.z, 120)) if (!best || d2 < best[2]) best = [ri, i, d2];
  if (best) {
    const r = net.roads[best[0]], nm = r.full ? r.info.short : r.data.names[0].name;
    const f = r.frame(r.s[best[1]]);
    $('aerialWhere').textContent = `${nm} · ${(r.s[best[1]] / 1000).toFixed(2)} km${f.name && f.name.name && f.name.name !== nm ? ' · ' + f.name.name : ''} · 路面高 ${f.y.toFixed(1)} m`;
  } else $('aerialWhere').textContent = (districtAt(aerial.x, aerial.z) || '') + '（附近沒有路線）';
  $('aerialOverview').href = `./drive-overview.html#${aerial.x.toFixed(0)},${aerial.z.toFixed(0)},1.2`;
}
$('aerialButton').onclick = () => toggleAerial();
$('aerialExit').onclick = () => toggleAerial(false);
$('aerialUp').onclick = () => setAerialHeight(aerial.h * 1.5);
$('aerialDown').onclick = () => setAerialHeight(aerial.h / 1.5);
// Opened from the route overview: no car to drive, only the camera (a hidden placeholder keeps the
// scene code that follows a car working).
function startAerialOnly(spec, roadId) {
  const [x, z, yaw] = String(spec).split(',').map(Number);
  if (!Number.isFinite(x) || !Number.isFinite(z)) { setupStart(); return; }
  const m = DRIVE_MODELS.find(m => !m.limited) || DRIVE_MODELS[0];
  const built = buildVehicleMesh(THREE, m.id, m.colors[0]); if (!built) { setupStart(); return; }
  started = true;
  car.spec = built.spec; car.mesh = built.mesh; car.mesh.visible = false; scene.add(car.mesh);
  car.developerTest = true; car.v = 0; car.simTime = 0;
  let r = net.byId[roadId];
  if (!r) { let best = null; for (const [ri, [, d2]] of net.nearSamples(x, z, 400)) if (!best || d2 < best[1]) best = [ri, d2]; r = best ? net.roads[best[0]] : nav; }
  if (r.full) setNav(r);
  route = r; data = r.data;
  const p = route.project(x, z, null); car.s = clampS(p.s); car.u = 0; car.dir = 1;
  const f = route.frame(car.s); car.x = f.x; car.z = f.z; car.heading = Math.atan2(-f.tx, -f.tz); car.lane = 0;
  aerial.on = true; aerial.only = true; aerial.x = x; aerial.z = z; aerial.yaw = Number.isFinite(yaw) ? yaw : car.heading;
  rebase(x, z); updateChunks(); updateChunks();
  $('start').hidden = true;
  setAerialUi(true);
  if ($('loadBox')) $('loadBox').hidden = true;
  last = performance.now();
  requestAnimationFrame(loop);
}

const debugView = { top: 0, cam: null };
window.driveDebug = { camera, get programs() { return renderer.info.programs.length; }, get stats() { const cnt = o => { let n = 0; o.traverse(q => { if ((q.isMesh || q.isInstancedMesh || q.isPoints || q.isLine) && q.visible) n++; }); return n; }; let inChunks = 0, inBatches = 0; for (const g of chunks.values()) inChunks += cnt(g); for (const b of batches.values()) if (b.group) inBatches += cnt(b.group); return { inChunks, inBatches, inScene: cnt(scene), chunks: chunks.size, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries }; }, debugView, rampTraffic, world, aerial, toggleAerial, get route() { return route; }, get nav() { return nav; }, net, setRoad, car, chunks, traffic, crossCars, jumpTo, start, setMultiplier, setAutopilot, turnBack, cycleWeather, get weather() { return weather; }, minimap, toggleMinimapMode, toggleMinimapHeading, openMapModal, closeMapModal, districtAt, look, resetLook, holdNavigation: false, entered: null, get world() { return world; } };

if (params.has('fly')) startAerialOnly(params.get('fly'), params.get('road'));
else if (handoff) start(handoff);
else setupStart();

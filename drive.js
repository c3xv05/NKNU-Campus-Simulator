// 燕巢 ⇄ 和平 drive (drive.html). A car driven out through an opened campus gate (campus-link.js
// handoff) keeps its position, heading and speed on the pre-built route; scenery is streamed in
// 400 m chunks around it (drive-world.js). Driving works like on campus (W/S throttle and brake,
// A/D steer, reverse); the autopilot follows the lanes at the real speed limits and may run at a
// time multiplier, manual driving is always 1×. Either direction may be driven, and the car may
// turn back at any time; reaching a campus gate drives straight into that campus page.
// Cars and the school bus cannot be summoned: without a handoff only a developer may pick a model.
// The surface route (民族路) also takes scooters (campus scooter + rider); the highway never does.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js';
import { createRoute, createMaterials, createChunkBuilder, disposeGroup, updateSignals, signalPhase, CHUNK_SAMPLES } from './drive-world.js';
import { DRIVE_MODELS, buildVehicleMesh } from './vehicles/garage-cars.js';
import { isDeveloper } from './developer-auth.js';
import { CAMPUSES, DRIVE_HANDOFF, CAMPUS_ARRIVAL, ROUTES, gateSide, toCampus, readFresh } from './campus-link.js';
import { createScooter, SCOOTER_OUTER_SCALE } from './scooter.js';
import { createAvatar } from './avatar.js';
import { MAJOR_KINDS } from './drive-landmarks.js';

const MULTIPLIERS = [1, 2, 5, 10, 20];
const KMH = 1 / 3.6;
const ROUTE_TOP = 120 * KMH;   // top speed on the open road (campus caps do not apply here)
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
const $ = id => document.getElementById(id);
const isEditable = el => !!(el && el.closest && el.closest('input,textarea,select,[contenteditable]'));
document.addEventListener('selectstart', e => { if (!isEditable(e.target)) e.preventDefault(); });
document.addEventListener('contextmenu', e => { if (matchMedia('(pointer:coarse)').matches && !isEditable(e.target)) e.preventDefault(); });
document.addEventListener('gesturestart', e => e.preventDefault(), { passive: false });

const params = new URLSearchParams(location.search);
const routeId = ROUTES[params.get('route')] ? params.get('route') : 'highway';
const routeInfo = ROUTES[routeId];

function readHandoff() {
  const h = readFresh(DRIVE_HANDOFF);
  if (!h || h.route !== routeId) return null;
  if (h.vehicle === 'scooter' ? !routeInfo.allows.includes('scooter') : !DRIVE_MODELS.some(m => m.id === h.vehicle)) return null;
  return h;
}

// ---------------------------------------------------------------------------------------------
// Start panel (only shown without a handoff: visitors are sent to a campus, developers may test)
// ---------------------------------------------------------------------------------------------
const handoff = readHandoff();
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
const routeRes = await fetch(routeInfo.file);
if (!routeRes.ok) {
  $('loadBox')?.classList.add('error');
  setLoadProgress(100, '載入失敗');
  $('startText').textContent = '路線資料載入失敗，請重新整理後再試。';
  throw new Error('route fetch failed');
}
setLoadProgress(65, '建立路線…');
const data = await routeRes.json();
const route = createRoute(data);
setLoadProgress(100, '載入完成');
if ($('loadBox')) $('loadBox').hidden = true;

function setupStart() {
  const km = (route.length / 1000).toFixed(1);
  $('startTitle').textContent = `${routeInfo.label} · 約 ${km} km`;
  const actions = $('startActions');
  actions.innerHTML = '';
  $('startText').innerHTML = routeId === 'surface'
    ? '汽車與機車都不能召喚，必須從學校出發：<br>在燕巢校區開車（致理大樓 B1 車庫）或騎機車到大門，選擇「平面道路」後直接出大門；和平校區的大門也可以出發。'
    : '汽車不能召喚，必須從學校開出來：<br>在燕巢校區（致理大樓 B1 車庫）上車，開到大門，選擇「國道」後直接開出大門；和平校區的大門也可以出發。國道不能騎機車。';
  for (const [href, text] of [['./index.html', '前往燕巢校區'], ['./heping.html', '前往和平校區']]) {
    const a = document.createElement('a'); a.className = 'button' + (href.includes('heping') ? ' secondary' : ''); a.href = href; a.textContent = text; actions.append(a);
  }
  const picker = $('devPicker');
  const refreshDev = () => {
    picker.hidden = !isDeveloper();
    if (picker.hidden) return;
    const list = $('devModels'); list.innerHTML = '';
    const models = [...(routeInfo.allows.includes('scooter') ? [SCOOTER] : []), ...DRIVE_MODELS];
    for (const m of models) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'secondary';
      b.textContent = m.label + (m.limited ? '（限定）' : '');
      b.onclick = () => start({ vehicle: m.id, color: m.colors[0], from: $('devFromHeping').checked ? 'heping' : 'yanchao' }, true);
      list.append(b);
    }
    const other = routeId === 'surface' ? 'highway' : 'surface', a = document.createElement('a');
    a.className = 'button secondary'; a.href = './drive.html?route=' + other; a.textContent = '改測' + ROUTES[other].label; list.append(a);
  };
  refreshDev();
  window.addEventListener('campus-developer-auth', refreshDev);
}

// ---------------------------------------------------------------------------------------------
// Scene
// ---------------------------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
$('scene').append(renderer.domElement);
const scene = new THREE.Scene();
const SKY = new THREE.Color(0xc8d2d3);
scene.background = SKY;
scene.fog = new THREE.Fog(SKY, 260, 1500);
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.5, 4000);
scene.add(new THREE.HemisphereLight(0xeef1ee, 0x6d6a5c, 1.15));
const sun = new THREE.DirectionalLight(0xfff3e2, 1.5); sun.position.set(-0.4, 1, 0.3); scene.add(sun);

const groundColours = [new THREE.Color(0x8f9a76), new THREE.Color(0x98987f), new THREE.Color(0x9e9a90)];
const groundMat = new THREE.MeshLambertMaterial({ color: groundColours[0].clone(), polygonOffset: true, polygonOffsetFactor: 6, polygonOffsetUnits: 6 });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), groundMat);
ground.rotation.x = -Math.PI / 2; ground.position.y = -0.3; scene.add(ground);

// Distant hills (fog-free backdrop ring that follows the camera); higher to the east.
const hills = (() => {
  const seg = 96, R = 3200, pos = [], idx = [];
  for (let k = 0; k <= seg; k++) {
    const a = (k / seg) * Math.PI * 2, east = Math.max(0, Math.cos(a));
    const h = 60 + east * 260 + Math.sin(k * 1.7) * 30 + Math.sin(k * 0.53) * 45;
    pos.push(Math.cos(a) * R, -5, Math.sin(a) * R, Math.cos(a) * R, h, Math.sin(a) * R);
    if (k < seg) idx.push(2 * k, 2 * k + 1, 2 * k + 3, 2 * k, 2 * k + 3, 2 * k + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x9aa7a8, fog: false, side: THREE.DoubleSide }));
  m.renderOrder = -1; scene.add(m); return m;
})();

const mats = createMaterials(THREE);
const buildChunk = createChunkBuilder(THREE, route, mats);
const chunks = new Map();
const world = { ox: 0, oz: 0 };

function placeChunk(g) { g.position.set(g.userData.ox - world.ox, 0, g.userData.oz - world.oz); g.updateMatrixWorld(true); }
function updateChunks(sCar) {
  const cur = Math.floor(route.indexAt(sCar) / CHUNK_SAMPLES);
  const ahead = car.dir > 0 ? [-1, 4] : [-4, 1];
  const want = new Set();
  for (let c = cur + ahead[0]; c <= cur + ahead[1]; c++) if (c >= 0 && c * CHUNK_SAMPLES < route.n - 1) want.add(c);
  for (const [c, g] of chunks) if (!want.has(c)) { scene.remove(g); disposeGroup(g); chunks.delete(c); }
  let built = 0;
  for (const c of [...want].sort((a, b) => Math.abs(a - cur) - Math.abs(b - cur))) {
    if (chunks.has(c)) continue;
    if (built >= 2 && Math.abs(c - cur) > 1) break;
    const g = buildChunk(c); if (!g) continue;
    placeChunk(g); scene.add(g); chunks.set(c, g); built++;
  }
}
function rebase(x, z) {
  world.ox = Math.round(x); world.oz = Math.round(z);
  for (const g of chunks.values()) placeChunk(g);
}

// ---------------------------------------------------------------------------------------------
// Player vehicle. Free position (x, z, heading like the campus pages: forward = (-sin h, -cos h))
// projected onto the route each frame as s (along) / u (lateral, + = right). dir = +1 travelling
// towards 和平 (increasing s), -1 towards 燕巢.
// ---------------------------------------------------------------------------------------------
const car = { x: 0, z: 0, heading: 0, v: 0, s: 4, u: 0, dir: 1, lane: 0, steer: 0, spec: null, mesh: null, autopilot: false, view: 'chase', mult: 5, simTime: 0, realTime: 0, done: false, redRuns: 0 };
const keys = {};
const touch = { left: false, right: false, gas: false, brake: false };

// Time at the real limits from each sample to either end (for the ETA).
const tToEnd = new Float64Array(route.n), tToStart = new Float64Array(route.n);
const limitAtSample = i => (data.samples.limit ? data.samples.limit[i] : data.names[data.samples.name[i]].limit) * KMH;
for (let i = route.n - 2; i >= 0; i--) tToEnd[i] = tToEnd[i + 1] + (route.s[i + 1] - route.s[i]) / limitAtSample(i);
for (let i = 1; i < route.n; i++) tToStart[i] = tToStart[i - 1] + (route.s[i] - route.s[i - 1]) / limitAtSample(i);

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
  const n = Math.max(1, Math.round(f.lanes)), out = [];
  for (let k = 0; k < n; k++) out.push(dir * (f.ownA + (k + 0.5) * f.laneW));
  return out;
}
const headingFor = (f, dir) => Math.atan2(-f.tx * dir, -f.tz * dir);
function topSpeed() { return car.spec.scooter ? SCOOTER_TOP : Math.max(car.spec.topSpeed, car.spec.limited ? 130 * KMH : ROUTE_TOP); }
// Scooters keep to the outermost lane (機慢車道 side) on the autopilot.
const preferredLane = lanes => car.spec && car.spec.scooter ? lanes.length - 1 : 0;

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
// Traffic (simple boxes in both directions)
// ---------------------------------------------------------------------------------------------
const trafficColours = [0xf1f1ef, 0x2b2f33, 0x8e969e, 0x5d6870, 0x9b2d30, 0x3f6478, 0xc9b99b, 0xdfe3e8];
const tBody = new THREE.BoxGeometry(1.8, 0.8, 4.4); tBody.translate(0, 0.65, 0);
const tCab = new THREE.BoxGeometry(1.6, 0.6, 2.2); tCab.translate(0, 1.35, 0.2);
const tBusBody = new THREE.BoxGeometry(2.5, 2.9, 11); tBusBody.translate(0, 1.75, 0);
const tScooter = new THREE.BoxGeometry(0.6, 0.75, 1.8); tScooter.translate(0, 0.55, 0);
const tRider = new THREE.BoxGeometry(0.5, 0.75, 0.45); tRider.translate(0, 1.3, 0.1);
const riderMats = [0x3f6478, 0x9b2d30, 0xc9b99b, 0x2b2f33].map(c => new THREE.MeshLambertMaterial({ color: c }));
const SCOOTER_SHARE = routeInfo.allows.includes('scooter') ? 0.3 : 0;   // scooters only where they may ride
const glassMat = new THREE.MeshLambertMaterial({ color: 0x2c3a44 });
const bodyMats = trafficColours.map(c => new THREE.MeshLambertMaterial({ color: c }));
const traffic = [];
function trafficMesh(rand, scooter = false) {
  const g = new THREE.Group();
  if (scooter) { g.add(new THREE.Mesh(tScooter, bodyMats[Math.floor(rand * 997) % bodyMats.length]), new THREE.Mesh(tRider, riderMats[Math.floor(rand * 89) % riderMats.length])); g.userData.len = 1.8; }
  else if (rand < 0.08) { g.add(new THREE.Mesh(tBusBody, bodyMats[Math.floor(rand * 97) % bodyMats.length])); g.userData.len = 11; }
  else { g.add(new THREE.Mesh(tBody, bodyMats[Math.floor(rand * 997) % bodyMats.length]), new THREE.Mesh(tCab, glassMat)); g.userData.len = 4.4; }
  scene.add(g); return g;
}
function spawnTraffic(s, dir) {
  if (s < 10 || s > route.length - 30) return null;
  const f = route.frame(s);
  if (dir < 0 && f.opp < 0.5) return null;
  const lanes = Math.max(1, Math.round(f.lanes)), scooter = Math.random() < SCOOTER_SHARE;
  const t = { s, dir, scooter, lane: scooter ? lanes - 1 : Math.floor(Math.random() * lanes), v: f.limit * KMH * 0.85, want: 0.8 + Math.random() * 0.2, mesh: trafficMesh(Math.random(), scooter) };
  traffic.push(t); return t;
}
function clearTraffic() { for (const t of traffic) scene.remove(t.mesh); traffic.length = 0; }
function seedTraffic() {
  clearTraffic();
  for (const dir of [1, -1]) for (let d = -150; d < 1000; d += (dir === car.dir ? 45 : 70) + Math.random() * 70) spawnTraffic(car.s + car.dir * d, dir);
  for (const t of traffic) if (Math.abs(t.s - car.s) < 25 && t.dir === car.dir) t.s += car.dir * 40;
}
function laneU(t, f) {
  const lanes = laneCentres(f), k = t.scooter ? lanes.length - 1 : Math.min(t.lane, lanes.length - 1);
  const u = lanes[k] + (t.scooter ? (t.side ?? 0.9) : 0);
  return t.dir > 0 ? u : -u;
}
function stepTraffic(dt) {
  for (const dir of [1, -1]) {
    const list = traffic.filter(t => t.dir === dir).sort((a, b) => (a.s - b.s) * dir);
    for (let k = 0; k < list.length; k++) {
      const t = list[k], half = t.mesh.userData.len / 2, f = route.frame(clampS(t.s));
      if (dir < 0 && f.opp < 0.5) { t.s -= t.v * dt; continue; }
      let v = f.limit * KMH * t.want;
      v = Math.min(v, curveLimit(t.s, 40, dir));
      const front = t.s + dir * half, lim = signalLimit(front, t.v, dir);
      v = Math.min(v, lim);
      const lead = list.slice(k + 1).find(o => o.lane === t.lane);
      const gapLead = lead ? (lead.s - t.s) * dir : Infinity;
      if (gapLead < 30) v = Math.min(v, lead.v * (gapLead < 12 ? 0.7 : 1));
      // the player in this lane: follow it, or stop for it when it comes the wrong way
      const du = Math.abs(car.u - laneU(t, f)), gapCar = (car.s - t.s) * dir;
      if (du < 2 && gapCar > 0 && gapCar < 40) v = car.dir === dir ? Math.min(v, Math.abs(car.v)) : 0;
      t.v += Math.max(-6, Math.min(2.5, v - t.v)) * Math.min(1, dt);
      t.v = Math.max(0, t.v);
      t.s += dir * t.v * dt;
      if (lim < 0.5) { const j = nextSignal(front, dir); if (j && (t.s + dir * half - stopLine(j, dir)) * dir > 0) { t.s = stopLine(j, dir) - dir * half; t.v = 0; } }
      if (lead) { const need = (lead.mesh.userData.len + t.mesh.userData.len) / 2 + 1.5; if ((lead.s - t.s) * dir < need) { t.s = lead.s - dir * need; t.v = Math.min(t.v, lead.v); } }
      const needCar = (car.spec.len + t.mesh.userData.len) / 2 + 1.5;
      if (du < 2 && (car.s - t.s) * dir < needCar && (car.s - t.s) * dir > -needCar * 0.5) { t.s = car.s - dir * needCar; t.v = Math.min(t.v, Math.abs(car.v)); }
    }
  }
  for (let k = traffic.length - 1; k >= 0; k--) {
    const t = traffic[k], d = (t.s - car.s) * car.dir;
    if (d < -220 || d > 1150 || t.s < 5 || t.s > route.length - 25) {
      scene.remove(t.mesh); traffic.splice(k, 1);
      const sNew = t.dir !== car.dir || d < 0 ? car.s + car.dir * (950 + Math.random() * 150) : car.s - car.dir * 200;
      spawnTraffic(sNew, t.dir);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------------------------
function start(h, developerTest = false) {
  if (started) return;
  const built = h.vehicle === 'scooter' ? buildScooterMesh() : buildVehicleMesh(THREE, h.vehicle, h.color);
  if (!built) return;
  started = true;
  car.spec = built.spec; car.mesh = built.mesh; car.color = h.color; scene.add(car.mesh);
  car.developerTest = developerTest;
  car.from = h.from === 'heping' ? 'heping' : 'yanchao';
  if (h.pos) {
    car.x = h.pos[0]; car.z = h.pos[1]; car.heading = h.heading || 0; car.v = Math.max(0, h.speed || 0);
    const p = route.project(car.x, car.z); car.s = p.s; car.u = p.u;
    const f = route.frame(clampS(car.s));
    car.dir = (-Math.sin(car.heading) * f.tx - Math.cos(car.heading) * f.tz) >= 0 ? 1 : -1;
  } else {
    car.dir = car.from === 'heping' ? -1 : 1;
    placeAt(car.dir > 0 ? 6 : route.length - 6);
  }
  car.lane = preferredLane(laneCentres(route.frame(clampS(car.s)), car.dir));
  rebase(car.x, car.z);
  updateChunks(car.s); updateChunks(car.s);
  seedTraffic();
  $('start').hidden = true; $('hud').hidden = false; $('minimapBox').hidden = false;
  $('hint').hidden = matchMedia('(pointer:coarse)').matches; $('touch').hidden = !matchMedia('(pointer:coarse)').matches;
  buildMultiplierButtons(); setAutopilot(false, true);
  toast(`${car.spec.label} · ${routeInfo.short} · 前往${CAMPUSES[car.dir > 0 ? 'heping' : 'yanchao'].label}<br>按 C 自動駕駛（可加速），手動${car.spec.scooter ? '騎乘' : '駕駛'}為 1 倍速`, 3000);
  last = performance.now();
  requestAnimationFrame(loop);
}
// Put the car on the first lane of its direction at s (developer jumps and tests).
function placeAt(s) {
  car.s = Math.max(1, Math.min(route.length - 1, s));
  const f = route.frame(car.s), lanes = laneCentres(f, car.dir); car.u = lanes[car.spec ? preferredLane(lanes) : 0];
  [car.x, car.z] = route.point(f.i, car.u);
  const g = route.frame(car.s); const uc = route.clampU(g.i, car.u);
  car.x = g.x - g.tz * uc; car.z = g.z + g.tx * uc;
  car.heading = headingFor(g, car.dir);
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
  $('autoButton').textContent = car.autopilot ? '🤖 自動駕駛：開' : '🤖 自動駕駛：關';
  $('turnButton').disabled = !car.autopilot;
}
function setAutopilot(on, quiet = false) {
  if (on) {
    if (car.v < 0) car.v = 0;
    const f = route.frame(clampS(car.s));
    const lanes = laneCentres(f, car.dir);
    car.lane = lanes.reduce((best, u, k) => Math.abs(u - car.u) < Math.abs(lanes[best] - car.u) ? k : best, 0);
    if (car.mult === 1) car.mult = 5;
  }
  car.autopilot = on;
  refreshMultipliers();
  if (!quiet) toast(on ? `自動駕駛：開（依實際速限行駛，${car.mult}× 時間）` : '自動駕駛：關 · 手動駕駛（1 倍速）');
}
// Turn back (autopilot): swap to the lanes of the other direction.
function turnBack() {
  if (!car.autopilot) { toast('手動駕駛請自行迴轉；自動駕駛時按 B 折返'); return; }
  car.dir = -car.dir; car.v = Math.min(car.v, 20 * KMH);
  const f = route.frame(clampS(car.s));
  const lanes = laneCentres(f, car.dir); car.lane = preferredLane(lanes); car.u = lanes[car.lane];
  seedTraffic();
  toast(`折返 · 前往${CAMPUSES[car.dir > 0 ? 'heping' : 'yanchao'].label}`);
}

let toastTimer = 0;
function toast(html, ms = 2000) { const t = $('toast'); t.innerHTML = html; t.classList.add('visible'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('visible'), ms); }

addEventListener('keydown', e => {
  if (!started || car.done) return;
  keys[e.code] = true;
  if (e.repeat) return;
  if (e.code === 'KeyC') setAutopilot(!car.autopilot);
  if (e.code === 'KeyB') turnBack();
  if (e.code === 'KeyV') car.view = car.view === 'chase' ? 'driver' : 'chase';
  if (e.code === 'KeyM') { minimap.zoom = !minimap.zoom; minimap.cacheKey = ''; }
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
$('autoButton').onclick = () => setAutopilot(!car.autopilot);
$('turnButton').onclick = turnBack;
$('minimap').onclick = () => { minimap.zoom = !minimap.zoom; minimap.cacheKey = ''; };
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

function jumpTo(s) { placeAt(s); car.v = Math.min(car.v, 60 * KMH); rebase(car.x, car.z); seedTraffic(); }

let last = performance.now();
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
let camReady = false, lastSign = -1, lastBump = 0;
const now = () => performance.now();

function loop(t) {
  const realDt = Math.min(0.05, (t - last) / 1000); last = t;
  if (!car.done) step(realDt);
  render(realDt);
  if (!car.done) requestAnimationFrame(loop);
}

// Road boundaries for the car body at s: the whole carriageway, or one side of a freeway median.
function roadBounds(f, u) {
  const m = car.spec.scooter ? 0.5 : 1.0;
  if (f.opp > 0.5 && f.median > 0.5) return u >= 0 ? [0.3 + m, f.outer - m] : [f.left + m, -0.3 - m];
  // planted median island: open only across junctions (turning / U-turn there)
  if (f.opp > 0.5 && f.island > 0.6 && !f.box) { const e = f.island / 2 + 0.05; return u >= 0 ? [e + m, f.outer - m] : [f.left + m, -e - m]; }
  return [f.left + m, f.outer - m];
}

function step(realDt) {
  const gas = keys.KeyW || keys.ArrowUp || touch.gas, brake = keys.KeyS || keys.ArrowDown || touch.brake;
  const steer = (keys.KeyD || keys.ArrowRight || touch.right ? 1 : 0) - (keys.KeyA || keys.ArrowLeft || touch.left ? 1 : 0);
  const mult = car.autopilot ? car.mult : 1, dt = realDt * mult;
  car.realTime += realDt; car.simTime += dt;
  const sBefore = car.s, frontBefore = car.s + car.dir * car.spec.len / 2;
  const jAhead = nextSignal(frontBefore, car.dir);

  if (car.autopilot) {
    if (brake) { setAutopilot(false); return; }
    const f = route.frame(clampS(car.s));
    const lanes = laneCentres(f, car.dir);
    if (steer && now() - (car.laneAt || 0) > 350) { car.lane = Math.max(0, Math.min(lanes.length - 1, car.lane + steer * car.dir)); car.laneAt = now(); }
    car.lane = Math.min(car.lane, lanes.length - 1);
    const target = Math.min(f.limit * KMH, curveLimit(car.s, 70, car.dir), signalLimit(frontBefore, car.v, car.dir), topSpeed());
    const accel = Math.min(car.spec.accel, 9) * 0.55;
    car.v += Math.max(-7, Math.min(accel, (target - car.v) * 1.5)) * dt;
    car.v = Math.max(0, car.v);
    blockByTraffic(dt);
    car.s += car.dir * car.v * dt;
    const want = lanes[car.lane] + (car.spec.scooter && car.lane === lanes.length - 1 ? car.dir * 0.8 : 0);
    car.u += (want - car.u) * Math.min(1, realDt * 2.2);
    const g = route.frame(clampS(car.s)), uc = route.clampU(g.i, car.u);
    car.x = g.x - g.tz * uc; car.z = g.z + g.tx * uc; car.heading = headingFor(g, car.dir);
    if (jAhead && (stopLine(jAhead, car.dir) - (car.s + car.dir * car.spec.len / 2)) * car.dir < -0 && signalPhase(jAhead, car.simTime).state === 'red' && (stopLine(jAhead, car.dir) - frontBefore) * car.dir >= 0) {
      car.s = stopLine(jAhead, car.dir) - car.dir * car.spec.len / 2; car.v = 0;
    }
  } else {
    // Same handling as the campus cars (garage-cars.js stepCar), with the open-road top speed;
    // steering softens at highway speed.
    const throttle = (gas ? 1 : 0) - (brake ? 1 : 0), cap = topSpeed();
    if (throttle > 0.05) car.v = Math.min(cap, car.v + car.spec.accel * throttle * realDt);
    else if (throttle < -0.05) car.v = car.v > 0.4 ? Math.max(0, car.v + 18 * throttle * realDt) : Math.max(-5.5, car.v + 7.5 * throttle * realDt);
    else car.v -= Math.sign(car.v) * Math.min(Math.abs(car.v), (Math.abs(car.v) > 8 ? 1.2 : 5.5) * realDt);
    if (Math.abs(car.v) > 0.15) {
      const turnRate = 1.95 * Math.min(1, Math.abs(car.v) / 3.2) * Math.min(1, 14 / Math.abs(car.v));
      car.heading -= steer * turnRate * Math.sign(car.v) * realDt;
    }
    blockByTraffic(realDt);
    const nx = car.x - Math.sin(car.heading) * car.v * realDt, nz = car.z - Math.cos(car.heading) * car.v * realDt;
    const p = route.project(nx, nz, car.s);
    const f = route.frame(clampS(p.s));
    const [lo, hi] = roadBounds(f, car.u);
    let u = p.u;
    if (u < lo || u > hi) {
      u = Math.max(lo, Math.min(hi, u));
      // scrape along the kerb / barrier: lose speed and turn with the road
      car.v *= Math.max(0, 1 - 1.6 * realDt);
      const along = (-Math.sin(car.heading) * f.tx - Math.cos(car.heading) * f.tz) * Math.sign(car.v || 1) >= 0 ? 1 : -1;
      const want = headingFor(f, along * Math.sign(car.v || 1));
      car.heading += Math.atan2(Math.sin(want - car.heading), Math.cos(want - car.heading)) * Math.min(1, realDt * 3);
      if (Math.abs(car.v) > 4 && now() - lastBump > 1800) { toast(f.median > 0.5 || f.rail > 0.5 ? '擦撞護欄' : f.island > 0.6 && Math.abs(u) < f.island ? '前方為分隔島，請在路口迴轉' : '靠近路緣，請回到車道'); lastBump = now(); }
    }
    const uc = route.clampU(f.i, u);
    car.s = p.s; car.u = u; car.x = f.x - f.tz * uc; car.z = f.z + f.tx * uc;
    // travel direction follows the motion along the road
    const along = (-Math.sin(car.heading) * f.tx - Math.cos(car.heading) * f.tz) * Math.sign(car.v);
    if (Math.abs(car.v) > 0.5 && Math.abs(along) > 0.3) {
      const d = along > 0 ? 1 : -1;
      if (d !== car.dir) { car.dir = d; seedTraffic(); toast(`折返 · 前往${CAMPUSES[d > 0 ? 'heping' : 'yanchao'].label}`); }
    }
    // driving against the lanes of a divided road
    const wrongWay = f.opp > 0.5 && Math.abs(car.v) > 2 && car.dir * Math.sign(car.u) < 0 && Math.abs(car.u) > 1.5;
    if (wrongWay && now() - (car.wrongAt || 0) > 4000) { toast('⚠️ 逆向行駛！請回到右側車道', 2400); car.wrongAt = now(); }
  }

  // red light crossed in manual driving
  if (jAhead && !car.autopilot) {
    const line = stopLine(jAhead, car.dir), frontNow = car.s + car.dir * car.spec.len / 2;
    if ((line - frontBefore) * car.dir >= 0 && (frontNow - line) * car.dir > 0 && signalPhase(jAhead, car.simTime).state === 'red') {
      toast('⚠️ 闖紅燈！請在停止線前停車', 2400); car.redRuns++;
    }
  }
  stepTraffic(dt);
  checkGates(sBefore);
}

// Stay behind the vehicle ahead in the player's lane.
function blockByTraffic(dt) {
  const moveDir = car.autopilot ? car.dir : car.dir * Math.sign(car.v || 1);
  for (const t of traffic) {
    const f = route.frame(clampS(t.s));
    const gap = (t.s - car.s) * moveDir, du = Math.abs(laneU(t, f) - car.u), need = (t.mesh.userData.len + car.spec.len) / 2 + 0.6;
    if (du < 1.9 && gap > 0 && gap < need + Math.abs(car.v) * dt) {
      car.v = t.dir === moveDir ? Math.min(Math.abs(car.v), t.v) * Math.sign(car.v || 1) : 0;
      if (!car.autopilot && Math.abs(car.v) > 2 && gap < need + 0.5 && now() - lastBump > 1500) { toast('注意車距'); lastBump = now(); }
    }
  }
}

// Reaching either campus gate drives straight into that campus page.
function checkGates() {
  for (const campus of ['yanchao', 'heping']) {
    const near = campus === 'yanchao' ? car.s < 40 : car.s > route.length - 40;
    if (!near) continue;
    const [cx, cz] = toCampus(campus, car.x, car.z);
    const side = gateSide(campus, cx, cz);
    if (side.out < 0.3 && side.along > -0.2 && side.along < 1.2) { enterCampus(campus, cx, cz, side.out); return; }
  }
}
function enterCampus(campus, cx, cz, out) {
  car.done = true;
  const g = CAMPUSES[campus].gate, push = Math.max(0, out + CAMPUSES[campus].arriveDepth);   // come in past the gate line
  const pos = [cx - g.out[0] * push, cz - g.out[1] * push];
  sessionStorage.removeItem(DRIVE_HANDOFF);
  sessionStorage.setItem(CAMPUS_ARRIVAL, JSON.stringify({ campus, vehicle: car.spec.id, color: car.color, pos, heading: car.heading, speed: Math.max(0, Math.min(car.v, 12)), from: 'drive', at: Date.now() }));
  $('transitText').textContent = `駛入${CAMPUSES[campus].label}`;
  $('transit').hidden = false;
  window.driveDebug.entered = campus;
  if (!window.driveDebug.holdNavigation) setTimeout(() => location.assign(CAMPUSES[campus].page), 250);
}

function placeMesh(mesh, s, u, heading, dir) {
  const f = route.frame(clampS(s));
  const uc = route.clampU(f.i, u);
  const x = f.x - f.tz * uc, z = f.z + f.tx * uc;
  mesh.position.set(x - world.ox, f.y + 0.03, z - world.oz);
  mesh.rotation.order = 'YXZ';
  mesh.rotation.set(Math.atan(f.grade) * dir, heading, 0);
  return f;
}

function render(realDt) {
  const f = placeMesh(car.mesh, car.s, car.u, car.heading, car.dir * Math.sign(car.v || 1));
  if (Math.hypot(car.x - world.ox, car.z - world.oz) > 800) { rebase(car.x, car.z); placeMesh(car.mesh, car.s, car.u, car.heading, car.dir); }
  const ud = car.mesh.userData, mult = car.autopilot ? car.mult : 1;
  if (ud.spinMeshes) for (const w of ud.spinMeshes) w.rotation.x -= (car.v * realDt * mult) / ud.wheelR;
  const steer = (keys.KeyD || keys.ArrowRight || touch.right ? 1 : 0) - (keys.KeyA || keys.ArrowLeft || touch.left ? 1 : 0);
  car.steer += ((car.autopilot ? 0 : -steer * 0.42) - car.steer) * Math.min(1, realDt * 10);
  if (ud.frontPivots) for (const w of ud.frontPivots) w.rotation.y = car.steer;
  for (const t of traffic) {
    const tf = route.frame(clampS(t.s));
    const u = laneU(t, tf), behind = (car.s - t.s) * car.dir;
    t.mesh.visible = !(t.dir < 0 && tf.opp < 0.5) && !(car.view === 'chase' && t.dir === car.dir && behind > 0 && behind < 16 && Math.abs(u - car.u) < 2.5);
    placeMesh(t.mesh, t.s, u, headingFor(tf, t.dir), t.dir);
  }
  updateChunks(car.s);
  for (const g of chunks.values()) updateSignals(g, car.simTime);

  groundMat.color.lerp(groundColours[f.env], Math.min(1, realDt * 0.6));
  ground.position.set(Math.round(car.mesh.position.x / 50) * 50, -0.3, Math.round(car.mesh.position.z / 50) * 50);
  hills.position.set(car.mesh.position.x, 0, car.mesh.position.z);

  const fwd = new THREE.Vector3(-Math.sin(car.heading), 0, -Math.cos(car.heading));
  if (car.view === 'driver') {
    camPos.copy(car.mesh.position).addScaledVector(fwd, car.spec.scooter ? -0.1 : 0.2).add(new THREE.Vector3(0, car.spec.scooter ? 1.55 : 1.25, 0));
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x); camPos.addScaledVector(right, car.spec.scooter ? 0 : -0.35);
    camera.position.copy(camPos); camLook.copy(camPos).addScaledVector(fwd, 20);
    car.mesh.visible = false;
  } else {
    car.mesh.visible = true;
    const want = car.mesh.position.clone().addScaledVector(fwd, car.spec.scooter ? -6 : -9.5).add(new THREE.Vector3(0, car.spec.scooter ? 2.6 : 3.6, 0));
    if (!camReady) { camPos.copy(want); camReady = true; }
    camPos.lerp(want, 1 - Math.exp(-realDt * 5));
    camera.position.copy(camPos);
    camLook.copy(car.mesh.position).addScaledVector(fwd, 6).add(new THREE.Vector3(0, 1.2, 0));
  }
  if (debugView.cam) { camera.position.copy(car.mesh.position).add(new THREE.Vector3(...debugView.cam)); camLook.copy(car.mesh.position); }
  if (debugView.eye && debugView.target) { camera.position.set(debugView.eye[0] - world.ox, debugView.eye[1], debugView.eye[2] - world.oz); camLook.set(debugView.target[0] - world.ox, debugView.target[1], debugView.target[2] - world.oz); }
  if (debugView.top) { camera.position.copy(car.mesh.position).add(new THREE.Vector3(0.01, debugView.top, 0)); camLook.copy(car.mesh.position); }
  camera.lookAt(camLook);
  renderer.render(scene, camera);
  updateHud(f);
  drawMinimap();
}

// Passing a landmark (OSM): a short toast with its name (schools, temples, hospitals, …).
const passLandmarks = route.landmarks.filter(l => MAJOR_KINDS.has(l.kind) && l.dist < 160);
let lastLandmarkS = null, landmarkToastAt = 0;
function announceLandmarks() {
  const s = car.s;
  if (lastLandmarkS === null || Math.abs(s - lastLandmarkS) > 300) { lastLandmarkS = s; return; }
  const a = Math.min(lastLandmarkS, s), b = Math.max(lastLandmarkS, s);
  lastLandmarkS = s;
  if (a === b || now() < landmarkToastAt) return;
  const l = passLandmarks.find(l => l.s > a && l.s <= b);
  if (l) { toast(`途經 ${l.name}`, 1800); landmarkToastAt = now() + 1500; }
}

function updateHud(f) {
  announceLandmarks();
  const kmh = Math.round(Math.abs(car.v) * 3.6);
  $('speedValue').textContent = kmh;
  $('limit').textContent = f.limit;
  $('limit').title = data.samples.limitOsm && data.samples.limitOsm[f.i] ? '速限（OpenStreetMap 標記）' : '速限（無標記路段：法定預設或模型值）';
  $('limit').classList.toggle('over', kmh > f.limit + 5);
  $('roadName').textContent = f.name.name;
  $('roadRef').hidden = !f.name.ref; $('roadRef').textContent = f.name.ref;
  const dest = car.dir > 0 ? 'heping' : 'yanchao';
  const left = car.dir > 0 ? Math.max(0, route.length - car.s) : Math.max(0, car.s);
  const done = car.dir > 0 ? car.s / route.length : 1 - car.s / route.length;
  $('progressFill').style.width = (100 * Math.max(0, Math.min(1, done))).toFixed(1) + '%';
  const i = route.indexAt(clampS(car.s)), mult = car.autopilot ? car.mult : 1;
  const eta = (car.dir > 0 ? tToEnd[i] : tToStart[i]) / mult;
  $('progressText').textContent = `前往${CAMPUSES[dest].label} · 剩 ${(left / 1000).toFixed(1)} km · 依速限約 ${formatDuration(eta)}（${mult}×）`;
  if (car.dir > 0) {
    const next = data.signs.find(sg => sg.s > car.s + 2 && sg.kind !== 'gantry');
    $('nextSign').textContent = next ? `前方 ${formatDistance(next.s - car.s)} · ${next.kind === 'exit' ? '出口 ' : ''}${next.lines[0]}` : '前方 和平校區';
    const passed = data.signs.findIndex(sg => sg.s > car.s) - 1;
    if (passed !== lastSign && passed >= 0) { lastSign = passed; const sg = data.signs[passed]; if (sg.kind === 'street') toast(`進入 ${sg.lines[0]}`, 1600); else if (sg.kind === 'exit') toast(`駛出 ${sg.lines[0]}`, 1800); }
  } else {
    $('nextSign').textContent = `往燕巢 · 前方 ${formatDistance(car.s)} 燕巢校區大門`;
  }
  const j = nextSignal(car.s + car.dir * car.spec.len / 2, car.dir), hint = $('signalHint');
  const dj = j ? (stopLine(j, car.dir) - (car.s + car.dir * car.spec.len / 2)) * car.dir : Infinity;
  hint.hidden = !(dj < 220);
  if (!hint.hidden) {
    const ph = signalPhase(j, car.simTime), label = { red: '紅燈', yellow: '黃燈', green: '綠燈' }[ph.state];
    hint.className = 'hud-signal ' + ph.state;
    hint.textContent = `路口 ${Math.max(0, Math.round(dj))} m · ${label} ${Math.ceil(ph.left)} s`;
  }
}
const formatDistance = d => d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d / 10) * 10 + ' m';
function formatDuration(sec) { const m = Math.floor(sec / 60), s = Math.round(sec % 60); return m ? `${m} 分 ${s} 秒` : `${s} 秒`; }

// ---------------------------------------------------------------------------------------------
// Minimap: whole route (north up) or a 1.2 km view around the car (M / tap to switch)
// ---------------------------------------------------------------------------------------------
const minimap = { zoom: false, cacheKey: '', cache: document.createElement('canvas'), at: 0 };
const routeBox = (() => {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < route.n; i++) { x0 = Math.min(x0, route.x[i]); x1 = Math.max(x1, route.x[i]); z0 = Math.min(z0, route.z[i]); z1 = Math.max(z1, route.z[i]); }
  return { x0, x1, z0, z1 };
})();
const KIND_COLOUR = ['#e8cfc2', '#c9b6a2', '#b49c94'];
function drawMinimap() {
  if (now() - minimap.at < 90) return;
  minimap.at = now();
  const cv = $('minimap'), ctx = cv.getContext('2d'), W = cv.width, H = cv.height, pad = 16;
  let scale, cx, cz;
  if (minimap.zoom) { scale = W / 1200; cx = car.x; cz = car.z; }
  else {
    scale = Math.min((W - 2 * pad) / (routeBox.x1 - routeBox.x0), (H - 2 * pad) / (routeBox.z1 - routeBox.z0));
    cx = (routeBox.x0 + routeBox.x1) / 2; cz = (routeBox.z0 + routeBox.z1) / 2;
  }
  const P = (x, z) => [W / 2 + (x - cx) * scale, H / 2 + (z - cz) * scale];
  const key = minimap.zoom ? '' : 'overview';
  if (!key || minimap.cacheKey !== key) {
    const c = minimap.cache; c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#56625d'; g.fillRect(0, 0, W, H);
    const stride = minimap.zoom ? 1 : 6;
    const lo = minimap.zoom ? Math.max(0, route.indexAt(clampS(car.s)) - 220) : 0, hi = minimap.zoom ? Math.min(route.n - 1, route.indexAt(clampS(car.s)) + 220) : route.n - 1;
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (let i = lo; i < hi; i += stride) {
      const j = Math.min(hi, i + stride);
      g.strokeStyle = KIND_COLOUR[route.kind[i]]; g.lineWidth = minimap.zoom ? Math.max(2, (route.cs.outer[i] - route.cs.left[i]) * scale) : (route.kind[i] === 2 ? 4 : 3);
      g.beginPath(); g.moveTo(...P(route.x[i], route.z[i])); g.lineTo(...P(route.x[j], route.z[j])); g.stroke();
    }
    if (minimap.zoom) for (const l of route.landmarks) {
      if (Math.abs(l.s - car.s) > 700) continue;
      g.fillStyle = l.kind === 'park' ? '#8fa47888' : l.kind === 'temple' ? '#c7793acc' : '#d9d2c5aa';
      if (l.poly) { g.beginPath(); l.poly.forEach(([x, z], k) => { const [px, pz] = P(x, z); if (k) g.lineTo(px, pz); else g.moveTo(px, pz); }); g.closePath(); g.fill(); }
      else { const [px, pz] = P(...l.at); g.beginPath(); g.arc(px, pz, 2.5, 0, Math.PI * 2); g.fill(); }
    }
    if (minimap.zoom) for (const j of route.signals) { const [px, pz] = P(route.x[j.i], route.z[j.i]); g.fillStyle = '#f4f1ea'; g.beginPath(); g.arc(px, pz, 2.5, 0, Math.PI * 2); g.fill(); }
    g.font = 'bold 12px "PingFang TC","Noto Sans TC",sans-serif'; g.fillStyle = '#f4f1ea';
    for (const [label, i, dx, dy] of [['燕巢', 0, 6, 4], ['和平', route.n - 1, 6, 4]]) {
      const [px, pz] = P(route.x[i], route.z[i]);
      g.beginPath(); g.arc(px, pz, 4, 0, Math.PI * 2); g.fill();
      g.fillText(label, px + dx, pz + dy);
    }
    minimap.cacheKey = key;
  }
  ctx.drawImage(minimap.cache, 0, 0);
  const [px, pz] = P(car.x, car.z);
  ctx.save(); ctx.translate(px, pz); ctx.rotate(-car.heading);
  ctx.fillStyle = '#ffdf8a'; ctx.strokeStyle = '#3a3f3d'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(6, 6); ctx.lineTo(-6, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#f4f1ea'; ctx.font = 'bold 11px sans-serif'; ctx.fillText('N ↑', 6, 14);
  ctx.textAlign = 'right'; ctx.fillText(minimap.zoom ? '1.2 km' : '全程', W - 6, 14); ctx.textAlign = 'left';
}

const debugView = { top: 0, cam: null };
window.driveDebug = { debugView, route, car, chunks, traffic, jumpTo, start, setMultiplier, setAutopilot, turnBack, minimap, holdNavigation: false, entered: null, get world() { return world; } };

if (handoff) start(handoff);
else setupStart();

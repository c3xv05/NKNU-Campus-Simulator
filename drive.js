// 燕巢 → 和平 drive (drive.html). A car driven out of the Yanchao gate (sessionStorage handoff
// from index.html) follows the pre-built route; scenery is streamed in 400 m chunks around it
// (drive-world.js). Cars and the school bus cannot be summoned here: without a handoff only a
// developer may pick a model for testing. Time runs at a selectable multiplier.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js';
import { createRoute, createMaterials, createChunkBuilder, disposeGroup, updateSignals, signalPhase, CHUNK_SAMPLES } from './drive-world.js';
import { DRIVE_MODELS, buildVehicleMesh } from './vehicles/garage-cars.js';
import { isDeveloper } from './developer-auth.js';

export const HANDOFF_KEY = 'nknu-drive-handoff';
const ARRIVAL_KEY = 'nknu-drive-arrival';
const ROUTES = { highway: { file: './routes/highway/route.json', label: '國道路線', allows: ['car', 'bus'] }, surface: { file: null, label: '平面道路（民族路）', allows: ['car', 'scooter'] } };
const MULTIPLIERS = [1, 2, 5, 10, 20];
const KMH = 1 / 3.6;
const ROUTE_TOP = 120 * KMH;   // top speed on the open road (campus caps do not apply here)
const LAT_ACC = 3.0;           // comfortable lateral acceleration for curve speeds (m/s²)
const $ = id => document.getElementById(id);

const params = new URLSearchParams(location.search);
const routeId = ROUTES[params.get('route')] ? params.get('route') : 'highway';
const routeInfo = ROUTES[routeId];

function readHandoff() {
  try {
    const h = JSON.parse(sessionStorage.getItem(HANDOFF_KEY) || 'null');
    if (!h || h.route !== routeId || Date.now() - h.at > 6 * 3600e3) return null;
    if (!DRIVE_MODELS.some(m => m.id === h.vehicle)) return null;
    return h;
  } catch { return null; }
}

// ---------------------------------------------------------------------------------------------
// Start panel
// ---------------------------------------------------------------------------------------------
const handoff = readHandoff();
let started = false;
if (!routeInfo.file) {
  $('startTitle').textContent = routeInfo.label;
  $('startText').textContent = '平面道路路線製作中，目前請先選擇國道路線。';
  $('startActions').innerHTML = '<a class="button" href="./index.html">返回燕巢校區</a>';
  throw new Error('route not built yet');
}

const data = await (await fetch(routeInfo.file)).json();
const route = createRoute(data);

function setupStart() {
  const km = (route.length / 1000).toFixed(1);
  $('startTitle').textContent = `${routeInfo.label} · 約 ${km} km`;
  const actions = $('startActions');
  actions.innerHTML = '';
  if (handoff) {
    const model = DRIVE_MODELS.find(m => m.id === handoff.vehicle);
    $('startText').innerHTML = `從燕巢校區大門駕駛 <strong>${model.label}</strong> 出發。<br>預設時間 5 倍速，按 C 可定速巡航（自動依速限行駛）。`;
    const go = document.createElement('button'); go.textContent = '出發'; go.onclick = () => start(handoff.vehicle, handoff.color);
    const back = document.createElement('a'); back.className = 'button secondary'; back.href = './index.html'; back.textContent = '返回燕巢校區';
    back.onclick = () => sessionStorage.removeItem(HANDOFF_KEY);
    actions.append(go, back);
    go.focus();
  } else {
    $('startText').innerHTML = '汽車不能召喚，必須從學校開出來：<br>到致理大樓 B1 車庫上車，開到燕巢校區大門後點「出發前往和平校區」。';
    const back = document.createElement('a'); back.className = 'button'; back.href = './index.html'; back.textContent = '前往燕巢校區';
    actions.append(back);
  }
  const picker = $('devPicker');
  const refreshDev = () => {
    picker.hidden = !isDeveloper();
    if (picker.hidden) return;
    const list = $('devModels'); list.innerHTML = '';
    for (const m of DRIVE_MODELS) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'secondary';
      b.textContent = m.label + (m.limited ? '（限定）' : '');
      b.onclick = () => start(m.id, m.colors[0], true);
      list.append(b);
    }
  };
  refreshDev();
  window.addEventListener('campus-developer-auth', refreshDev);
}
setupStart();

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
  const want = new Set();
  for (let c = cur - 1; c <= cur + 4; c++) if (c >= 0 && c * CHUNK_SAMPLES < route.n - 1) want.add(c);
  for (const [c, g] of chunks) if (!want.has(c)) { scene.remove(g); disposeGroup(g); chunks.delete(c); }
  // build at most two per frame, nearest first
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
// Player vehicle state (route coordinates: s along the line, u lateral, + = right)
// ---------------------------------------------------------------------------------------------
const car = { s: 4, u: 0, v: 0, latV: 0, spec: null, mesh: null, cruise: false, view: 'chase', mult: 5, simTime: 0, realTime: 0, arrived: false };
const keys = {};
const touch = { left: false, right: false, gas: false, brake: false };

// Time at the model limit from each sample to the end (for ETA).
const tLeft = new Float64Array(route.n);
for (let i = route.n - 2; i >= 0; i--) {
  const lim = data.names[data.samples.name[i]].limit * KMH;
  tLeft[i] = tLeft[i + 1] + (route.s[i + 1] - route.s[i]) / lim;
}

function curveLimit(sFrom, ahead) {
  let v = Infinity;
  for (let d = 0; d <= ahead; d += 8) {
    const k = Math.abs(route.frame(Math.min(route.length, sFrom + d)).curv);
    if (k > 1e-4) v = Math.min(v, Math.sqrt(LAT_ACC / k) + d * 0.06);
  }
  return v;
}

function laneCentres(f) {
  const n = Math.max(1, Math.round(f.lanes)), out = [];
  for (let k = 0; k < n; k++) out.push(f.ownA + (k + 0.5) * f.laneW);
  return out;
}

// ---------------------------------------------------------------------------------------------
// Traffic signals (urban junctions; the phase is shared by both directions of our road)
// ---------------------------------------------------------------------------------------------
const STOP_DECEL = 3.2;
// First signal whose stop line (in direction dir) is still ahead of a front bumper at `front`.
function nextSignal(front, dir = 1) {
  if (dir > 0) return route.signals.find(j => j.stopS > front - 0.5) || null;
  for (let k = route.signals.length - 1; k >= 0; k--) if (route.signals[k].oppStopS < front + 0.5) return route.signals[k];
  return null;
}
// Highest speed that still stops before the stop line of a red (or late yellow) signal.
function signalLimit(front, v, dir = 1) {
  const j = nextSignal(front, dir);
  if (!j) return Infinity;
  const dist = dir > 0 ? j.stopS - front : front - j.oppStopS;
  if (dist > 160) return Infinity;
  const ph = signalPhase(j, car.simTime);
  if (ph.state === 'green') return Infinity;
  // a yellow that cannot be stopped for comfortably is driven through
  if (ph.state === 'yellow' && v * v / (2 * STOP_DECEL * 1.6) > dist) return Infinity;
  return Math.sqrt(2 * STOP_DECEL * Math.max(0, dist - 1));
}

// ---------------------------------------------------------------------------------------------
// Traffic (simple boxes, same and opposite direction)
// ---------------------------------------------------------------------------------------------
const trafficColours = [0xf1f1ef, 0x2b2f33, 0x8e969e, 0x5d6870, 0x9b2d30, 0x3f6478, 0xc9b99b, 0xdfe3e8];
const tBody = new THREE.BoxGeometry(1.8, 0.8, 4.4); tBody.translate(0, 0.65, 0);
const tCab = new THREE.BoxGeometry(1.6, 0.6, 2.2); tCab.translate(0, 1.35, 0.2);
const tBusBody = new THREE.BoxGeometry(2.5, 2.9, 11); tBusBody.translate(0, 1.75, 0);
const glassMat = new THREE.MeshLambertMaterial({ color: 0x2c3a44 });
const bodyMats = trafficColours.map(c => new THREE.MeshLambertMaterial({ color: c }));
const traffic = [];
function trafficMesh(rand) {
  const g = new THREE.Group();
  const truck = rand < 0.08;
  if (truck) { g.add(new THREE.Mesh(tBusBody, bodyMats[Math.floor(rand * 97) % bodyMats.length])); g.userData.len = 11; }
  else { g.add(new THREE.Mesh(tBody, bodyMats[Math.floor(rand * 997) % bodyMats.length]), new THREE.Mesh(tCab, glassMat)); g.userData.len = 4.4; }
  scene.add(g); return g;
}
function spawnTraffic(s, dir) {
  const f = route.frame(s);
  if (dir < 0 && f.opp < 0.5) return null;
  const lanes = Math.max(1, Math.round(f.lanes));
  const lim = f.name.limit * KMH;
  const t = { s, dir, lane: Math.floor(Math.random() * lanes), v: lim * (0.8 + Math.random() * 0.2), want: 0.8 + Math.random() * 0.2, mesh: trafficMesh(Math.random()) };
  traffic.push(t); return t;
}
function clearTraffic() { for (const t of traffic) scene.remove(t.mesh); traffic.length = 0; }
function seedTraffic() {
  clearTraffic();
  for (let d = -150; d < 1000; d += 45 + Math.random() * 60) spawnTraffic(car.s + d, 1);
  for (let d = -150; d < 1000; d += 70 + Math.random() * 90) spawnTraffic(car.s + d, -1);
  for (const t of traffic) if (Math.abs(t.s - car.s) < 25 && t.dir > 0) t.s += 40;
}
function stepTraffic(dt) {
  const own = traffic.filter(t => t.dir > 0).sort((a, b) => a.s - b.s);
  for (let k = 0; k < own.length; k++) {
    const t = own[k], f = route.frame(Math.min(route.length - 1, t.s));
    let v = f.name.limit * KMH * t.want;
    v = Math.min(v, curveLimit(t.s, 40));
    const tFront = t.s + t.mesh.userData.len / 2, tLim = signalLimit(tFront, t.v, 1);
    v = Math.min(v, tLim);
    const lead = own.slice(k + 1).find(o => o.lane === t.lane);
    if (lead && lead.s - t.s < 30) v = Math.min(v, lead.v * (lead.s - t.s < 12 ? 0.7 : 1));
    // yield to the player when right behind it in the same lane
    const du = Math.abs(car.u - laneU(t, f)), gap = car.s - t.s;
    if (du < 2 && gap > 0 && gap < 22) v = Math.min(v, car.v);
    t.v += Math.max(-6, Math.min(2.5, v - t.v)) * Math.min(1, dt);
    t.s += t.v * dt;
    if (tLim < 0.5) { const j = nextSignal(tFront, 1); if (j && t.s + t.mesh.userData.len / 2 > j.stopS) { t.s = j.stopS - t.mesh.userData.len / 2; t.v = 0; } }
    // never drive into the car (or player) ahead in the same lane
    const needLead = lead ? (lead.mesh.userData.len + t.mesh.userData.len) / 2 + 1.5 : Infinity;
    if (lead && t.s > lead.s - needLead) { t.s = lead.s - needLead; t.v = Math.min(t.v, lead.v); }
    const needCar = (car.spec.len + t.mesh.userData.len) / 2 + 1.5;
    if (du < 2 && gap > -needCar && t.s > car.s - needCar && t.s < car.s) { t.s = car.s - needCar; t.v = Math.min(t.v, car.v); }
  }
  const opp = traffic.filter(t => t.dir < 0).sort((a, b) => b.s - a.s);
  for (let k = 0; k < opp.length; k++) {
    const t = opp[k], half = t.mesh.userData.len / 2, front = t.s - half;
    let v = route.frame(Math.max(0, t.s)).name.limit * KMH * t.want;
    const lim = signalLimit(front, t.v, -1);
    v = Math.min(v, lim);
    const lead = opp.slice(k + 1).find(o => o.lane === t.lane);
    t.v += Math.max(-6, Math.min(2.5, v - t.v)) * Math.min(1, dt);
    t.s -= t.v * dt;
    if (lim < 0.5) { const j = nextSignal(front, -1); if (j && t.s - half < j.oppStopS) { t.s = j.oppStopS + half; t.v = 0; } }
    if (lead) { const need = (lead.mesh.userData.len + t.mesh.userData.len) / 2 + 1.5; if (t.s < lead.s + need) { t.s = lead.s + need; t.v = Math.min(t.v, lead.v); } }
  }
  // recycle
  for (let k = traffic.length - 1; k >= 0; k--) {
    const t = traffic[k], d = t.s - car.s;
    if (d < -220 || d > 1150 || t.s < 0 || t.s > route.length - 30) {
      scene.remove(t.mesh); traffic.splice(k, 1);
      const ahead = t.dir < 0 || d < 0 ? car.s + 950 + Math.random() * 150 : car.s - 200;
      if (ahead > 0 && ahead < route.length - 40) spawnTraffic(ahead, t.dir);
    }
  }
}
function laneU(t, f) {
  const lanes = laneCentres(f), u = lanes[Math.min(t.lane, lanes.length - 1)];
  return t.dir > 0 ? u : -u;
}

// ---------------------------------------------------------------------------------------------
// Start / main loop
// ---------------------------------------------------------------------------------------------
function start(vehicleId, color, developerTest = false) {
  if (started) return;
  const built = buildVehicleMesh(THREE, vehicleId, color);
  if (!built) return;
  started = true;
  car.spec = built.spec; car.mesh = built.mesh; scene.add(car.mesh);
  car.developerTest = developerTest;
  const f = route.frame(car.s); car.u = laneCentres(f)[0];
  rebase(f.x, f.z);
  updateChunks(car.s); updateChunks(car.s);
  seedTraffic();
  $('start').hidden = true; $('hud').hidden = false; $('hint').hidden = matchMedia('(pointer:coarse)').matches; $('touch').hidden = !matchMedia('(pointer:coarse)').matches;
  buildMultiplierButtons();
  toast(`${car.spec.label} · ${routeInfo.label}<br>按 C 定速巡航`, 2600);
  last = performance.now();
  requestAnimationFrame(loop);
}

function buildMultiplierButtons() {
  const box = $('multipliers'); box.innerHTML = '';
  MULTIPLIERS.forEach((m, k) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = m + '×'; b.title = `時間 ${m} 倍（鍵盤 ${k + 1}）`;
    b.onclick = () => setMultiplier(m); box.append(b);
  });
  setMultiplier(car.mult);
}
function setMultiplier(m) {
  car.mult = m;
  for (const b of $('multipliers').children) b.setAttribute('aria-pressed', String(b.textContent === m + '×'));
}

let toastTimer = 0;
function toast(html, ms = 2000) { const t = $('toast'); t.innerHTML = html; t.classList.add('visible'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('visible'), ms); }

addEventListener('keydown', e => {
  if (!started) return;
  keys[e.code] = true;
  if (e.code === 'KeyC') { car.cruise = !car.cruise; toast(car.cruise ? '定速巡航：開（依速限與彎道自動行駛）' : '定速巡航：關'); }
  if (e.code === 'KeyV') { car.view = car.view === 'chase' ? 'driver' : 'chase'; }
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
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

function jumpTo(s) {
  car.s = Math.max(4, Math.min(route.length - 20, s));
  const f = route.frame(car.s); car.u = laneCentres(f)[0];
  rebase(f.x, f.z); seedTraffic();
}

let last = performance.now();
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
let camReady = false, lastSign = -1;

function loop(now) {
  const realDt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!car.arrived) step(realDt);
  render(realDt);
  requestAnimationFrame(loop);
}

function step(realDt) {
  const dt = realDt * car.mult;
  car.realTime += realDt; car.simTime += dt;
  const f = route.frame(car.s);
  const limit = f.name.limit * KMH;
  const gas = keys.KeyW || keys.ArrowUp || touch.gas, brake = keys.KeyS || keys.ArrowDown || touch.brake;
  const steer = (keys.KeyD || keys.ArrowRight || touch.right ? 1 : 0) - (keys.KeyA || keys.ArrowLeft || touch.left ? 1 : 0);
  if (brake && car.cruise) { car.cruise = false; toast('定速巡航：關'); }
  const accel = Math.min(car.spec.accel, 9) * 0.55;
  if (car.cruise && !gas) {
    const target = Math.min(limit, curveLimit(car.s, 70), signalLimit(car.s + car.spec.len / 2, car.v, 1));
    car.v += Math.max(-7, Math.min(accel, (target - car.v) * 1.5)) * dt;
  } else if (gas) car.v += accel * dt;
  else if (brake) car.v -= 8 * dt;
  else car.v -= Math.min(car.v, 0.6 * dt);
  car.v = Math.max(0, Math.min(car.spec.limited ? 130 * KMH : ROUTE_TOP, car.v));

  // collisions with traffic ahead in the same lane
  for (const t of traffic) {
    if (t.dir < 0) continue;
    const gap = t.s - car.s, du = Math.abs(laneU(t, route.frame(t.s)) - car.u), need = (t.mesh.userData.len + car.spec.len) / 2 + 0.6;
    if (du < 1.9 && gap > 0 && gap < need + car.v * dt) {
      car.v = Math.min(car.v, t.v); car.s = Math.min(car.s, t.s - need);
      if (car.cruise) { /* stay behind */ } else if (car.v > 2 && gap < need + 0.5 && now() - lastBump > 1500) { toast('注意車距'); lastBump = now(); }
    }
  }
  const frontBefore = car.s + car.spec.len / 2, jAhead = nextSignal(frontBefore, 1);
  car.s = Math.min(route.length - 2, car.s + car.v * dt);
  if (car.cruise && jAhead && jAhead.stopS - (car.s + car.spec.len / 2) < 1.5 && signalPhase(jAhead, car.simTime).state === 'red' && car.v < 0.3) car.v = 0;
  if (jAhead && frontBefore <= jAhead.stopS && car.s + car.spec.len / 2 > jAhead.stopS) {
    const ph = signalPhase(jAhead, car.simTime);
    if (ph.state === 'red') { if (car.cruise) { car.s = jAhead.stopS - car.spec.len / 2; car.v = 0; } else { toast('⚠️ 闖紅燈！請在停止線前停車', 2400); car.redRuns = (car.redRuns || 0) + 1; } }
  }

  // lateral: steering moves across lanes; lane assist when idle (real time, not multiplied)
  const g = route.frame(car.s);
  const lanes = laneCentres(g);
  const minU = g.ownA + 1.0, maxU = Math.max(minU, g.outer - 1.2);
  if (steer) car.latV += (steer * 3.2 - car.latV) * Math.min(1, realDt * 4);
  else {
    const near = lanes.reduce((a, b) => Math.abs(b - car.u) < Math.abs(a - car.u) ? b : a, lanes[0]);
    car.latV += (Math.max(-2.4, Math.min(2.4, (near - car.u) * 1.8)) - car.latV) * Math.min(1, realDt * 4);
  }
  if (car.v < 0.5) car.latV *= 0.8;
  car.u = Math.max(minU, Math.min(maxU, car.u + car.latV * realDt));

  stepTraffic(dt);
  if (car.s >= route.length - 6) arrive();
}
let lastBump = 0; const now = () => performance.now();

function placeOnRoute(mesh, s, u, extraYaw = 0) {
  const f = route.frame(s);
  const uc = route.clampU(f.i, u);
  const x = f.x - f.tz * uc, z = f.z + f.tx * uc;
  mesh.position.set(x - world.ox, f.y + 0.03, z - world.oz);
  mesh.rotation.order = 'YXZ';
  mesh.rotation.set(Math.atan(f.grade) * (extraYaw > 3 ? -1 : 1), Math.atan2(-f.tx, -f.tz) + extraYaw, 0);
  return { x, z, f };
}

function render(realDt) {
  const p = placeOnRoute(car.mesh, car.s, car.u, car.v > 1 ? -Math.atan2(car.latV, car.v) * 0.6 : 0);
  if (Math.hypot(p.x - world.ox, p.z - world.oz) > 800) { rebase(p.x, p.z); placeOnRoute(car.mesh, car.s, car.u); }
  const ud = car.mesh.userData;
  if (ud.spinMeshes) for (const w of ud.spinMeshes) w.rotation.x -= (car.v * realDt * car.mult) / ud.wheelR;
  if (ud.frontPivots) for (const w of ud.frontPivots) w.rotation.y = -car.latV * 0.06;
  for (const t of traffic) {
    const f = route.frame(Math.max(0, Math.min(route.length, t.s)));
    const u = laneU(t, f), behind = car.s - t.s;
    // hide cars that would sit between the chase camera and the player (or off the road)
    t.mesh.visible = !(t.dir < 0 && f.opp < 0.5) && !(car.view === 'chase' && behind > 0 && behind < 16 && Math.abs(u - car.u) < 2.5);
    placeOnRoute(t.mesh, t.s, u, t.dir < 0 ? Math.PI : 0);
  }
  updateChunks(car.s);
  for (const g of chunks.values()) updateSignals(g, car.simTime);

  // ground & backdrop follow the camera
  const env = p.f.env;
  groundMat.color.lerp(groundColours[env], Math.min(1, realDt * 0.6));
  ground.position.set(Math.round(car.mesh.position.x / 50) * 50, -0.3, Math.round(car.mesh.position.z / 50) * 50);
  ground.position.y = -0.3;
  hills.position.set(car.mesh.position.x, 0, car.mesh.position.z);

  // camera
  const fwd = new THREE.Vector3(-Math.sin(car.mesh.rotation.y), 0, -Math.cos(car.mesh.rotation.y));
  if (car.view === 'driver') {
    camPos.copy(car.mesh.position).addScaledVector(fwd, 0.2).add(new THREE.Vector3(0, 1.25, 0));
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x); camPos.addScaledVector(right, -0.35);
    camera.position.copy(camPos); camLook.copy(camPos).addScaledVector(fwd, 20);
    car.mesh.visible = false;
  } else {
    car.mesh.visible = true;
    const want = car.mesh.position.clone().addScaledVector(fwd, -9.5).add(new THREE.Vector3(0, 3.6, 0));
    if (!camReady) { camPos.copy(want); camReady = true; }
    camPos.lerp(want, 1 - Math.exp(-realDt * 5));
    camera.position.copy(camPos);
    camLook.copy(car.mesh.position).addScaledVector(fwd, 6).add(new THREE.Vector3(0, 1.2, 0));
  }
  if (debugView.cam) { camera.position.copy(car.mesh.position).add(new THREE.Vector3(...debugView.cam)); camLook.copy(car.mesh.position); }
  if (debugView.top) { camera.position.copy(car.mesh.position).add(new THREE.Vector3(0.01, debugView.top, 0)); camLook.copy(car.mesh.position); }
  camera.lookAt(camLook);
  renderer.render(scene, camera);
  updateHud(p.f);
}

function updateHud(f) {
  const kmh = Math.round(car.v * 3.6);
  $('speedValue').textContent = kmh;
  $('limit').textContent = f.name.limit;
  $('limit').classList.toggle('over', kmh > f.name.limit + 5);
  $('roadName').textContent = f.name.name;
  $('roadRef').hidden = !f.name.ref; $('roadRef').textContent = f.name.ref;
  const left = Math.max(0, route.length - car.s);
  $('progressFill').style.width = (100 * car.s / route.length).toFixed(1) + '%';
  const eta = tLeft[route.indexAt(car.s)] / car.mult;
  $('progressText').textContent = `剩 ${(left / 1000).toFixed(1)} km · 依速限約 ${formatDuration(eta)}（${car.mult}×）${car.cruise ? ' · 定速' : ''}`;
  const next = data.signs.find(sg => sg.s > car.s + 2 && sg.kind !== 'gantry');
  $('nextSign').textContent = next ? `前方 ${formatDistance(next.s - car.s)} · ${next.kind === 'exit' ? '出口 ' : ''}${next.lines[0]}` : '前方 和平校區';
  const j = nextSignal(car.s + car.spec.len / 2, 1), hint = $('signalHint');
  const dj = j ? j.stopS - (car.s + car.spec.len / 2) : Infinity;
  hint.hidden = !(dj < 220);
  if (!hint.hidden) {
    const ph = signalPhase(j, car.simTime), label = { red: '紅燈', yellow: '黃燈', green: '綠燈' }[ph.state];
    hint.className = 'hud-signal ' + ph.state;
    hint.textContent = `路口 ${Math.max(0, Math.round(dj))} m · ${label} ${Math.ceil(ph.left)} s`;
  }
  const passed = data.signs.findIndex(sg => sg.s > car.s) - 1;
  if (passed !== lastSign && passed >= 0) { lastSign = passed; const sg = data.signs[passed]; if (sg.kind === 'street') toast(`進入 ${sg.lines[0]}`, 1600); else if (sg.kind === 'exit') toast(`駛出 ${sg.lines[0]}`, 1800); }
}
const formatDistance = d => d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d / 10) * 10 + ' m';
function formatDuration(sec) { const m = Math.floor(sec / 60), s = Math.round(sec % 60); return m ? `${m} 分 ${s} 秒` : `${s} 秒`; }

function arrive() {
  car.arrived = true; car.v = 0;
  sessionStorage.removeItem(HANDOFF_KEY);
  sessionStorage.setItem(ARRIVAL_KEY, JSON.stringify({ route: routeId, vehicle: car.spec.id, at: Date.now() }));
  $('arriveText').innerHTML = `${routeInfo.label}全程 ${(route.length / 1000).toFixed(1)} km<br>模擬行車 ${formatDuration(car.simTime)} · 實際花費 ${formatDuration(car.realTime)}`;
  $('arrive').hidden = false;
}

const debugView = { top: 0 };
window.driveDebug = { debugView, route, car, chunks, traffic, jumpTo, start, setMultiplier, get world() { return world; } };

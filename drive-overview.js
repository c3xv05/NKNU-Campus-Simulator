// 路線總覽 (drive-overview.html, user 2026-12-19): a developer's top view of the whole drive road
// network, drawn from the route data only (no 3D scenery), to find and fix problems. It builds the
// same network as drive.html (drive-network.js), draws every road at its paved width over the 2D
// base map, marks viaducts, overlaps drawn by another road (shadows), ramp switch zones, signals and
// kilometres, lists the automatic checks of drive-inspect.js, and for any picked point copies the
// position or opens drive.html's aerial view there (?fly=x,z,heading). Read-only.
import { createTerrain } from './drive-terrain.js';
import { createNetwork, ROUTE_ORDER } from './drive-network.js';
import { ROUTES } from './campus-link.js';
import { createBasemap } from './drive-basemap.js';
import { inspectNetwork, roadLabel, ISSUE_KINDS } from './drive-inspect.js';

const $ = id => document.getElementById(id);
const COLORS = { highway: '#6f8aa3', 'highway-north': '#9a8fb0', 'surface-n10': '#7f9c86', surface: '#b98f86', ramp: '#c4a46e', mainline: '#98a3ac' };
const LEVEL_COLOR = ['#c8c3bb', '#9bab9d', '#c9a26b', '#b5776d'];
const LAYERS = [
  ['basemap', '高雄底圖', '#b9c2c0'],
  ['highway', ROUTES.highway.label, COLORS.highway],
  ['highway-north', ROUTES['highway-north'].label, COLORS['highway-north']],
  ['surface-n10', ROUTES['surface-n10'].label, COLORS['surface-n10']],
  ['surface', ROUTES.surface.label, COLORS.surface],
  ['ramp', '交流道匝道', COLORS.ramp],
  ['mainline', '主線延伸段（交流道資料）', COLORS.mainline],
  ['viaduct', '高架（離地 3 m 以上，深色外框）', '#4f5653'],
  ['shadow', '由其他道路接手繪製的段落（虛線）', '#8a8f8b'],
  ['switch', '可換到其他道路的區段', '#d9c27a'],
  ['signal', '號誌路口', '#b5776d'],
  ['km', '里程標記', '#5c615e'],
  ['issues', '自動檢查標記', '#b5776d'],
];
const layerOn = Object.fromEntries(LAYERS.map(([k]) => [k, true]));

// ---------------------------------------------------------------------------------------------
// data
// ---------------------------------------------------------------------------------------------
const get = p => fetch(p).then(r => { if (!r.ok) throw new Error(p); return r.json(); });
const [routeData, terrainDoc, ixDoc, baseDoc] = await Promise.all([
  Promise.all(ROUTE_ORDER.map(id => get(ROUTES[id].file))), get('./routes/terrain.json'), get('./routes/interchanges.json'), get('./routes/basemap.json').catch(() => null),
]);
const net = createNetwork({ routes: ROUTE_ORDER.map((id, k) => ({ id, data: routeData[k], info: ROUTES[id] })), interchanges: ixDoc, terrain: createTerrain(terrainDoc), singleRoute: false });
const basemap = baseDoc ? createBasemap(baseDoc) : null;
const issues = inspectNetwork(net);

// a darker tone of a road colour (km labels)
const shade = hex => '#' + [1, 3, 5].map(k => Math.round(parseInt(hex.slice(k, k + 2), 16) * 0.62).toString(16).padStart(2, '0')).join('');
// (a route's bypass, e.g. 大中一路 eastbound at 鼎金, belongs to its route)
const layerOf = r => r.full ? r.id : r.strip && r.strip.kind === 'bypass' ? r.strip.route : r.strip && r.strip.kind === 'mainline' ? 'mainline' : 'ramp';
const colorOf = r => COLORS[layerOf(r)];
// draw order: surface roads first, freeways on top
const ORDER = ['surface', 'surface-n10', 'mainline', 'ramp', 'highway-north', 'highway'];
const CHUNK = 48;
const roads = net.roads.map(r => {
  // centre of the paved width (carriageways may sit off the route's centre line) and its width
  const cx = new Float64Array(r.n), cz = new Float64Array(r.n), w = new Float32Array(r.n);
  for (let i = 0; i < r.n; i++) {
    const a = r.cs.left[i], b = r.cs.outer[i], m = (a + b) / 2;
    cx[i] = r.x[i] - r.tz[i] * m; cz[i] = r.z[i] + r.tx[i] * m; w[i] = b - a;
  }
  const chunks = [];
  for (let a = 0; a < r.n - 1; a += CHUNK) {
    const b = Math.min(r.n - 1, a + CHUNK);
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, wm = 0;
    for (let i = a; i <= b; i++) { x0 = Math.min(x0, cx[i]); x1 = Math.max(x1, cx[i]); z0 = Math.min(z0, cz[i]); z1 = Math.max(z1, cz[i]); wm = Math.max(wm, w[i]); }
    chunks.push({ a, b, box: [x0 - wm, x1 + wm, z0 - wm, z1 + wm] });
  }
  return { r, cx, cz, w, chunks, layer: layerOf(r), color: colorOf(r) };
}).sort((A, B) => ORDER.indexOf(A.layer) - ORDER.indexOf(B.layer));

let X0 = Infinity, X1 = -Infinity, Z0 = Infinity, Z1 = -Infinity;
for (const R of roads) for (const c of R.chunks) { X0 = Math.min(X0, c.box[0]); X1 = Math.max(X1, c.box[1]); Z0 = Math.min(Z0, c.box[2]); Z1 = Math.max(Z1, c.box[3]); }

// ---------------------------------------------------------------------------------------------
// view
// ---------------------------------------------------------------------------------------------
const cv = $('map'), upCv = document.createElement('canvas');
let ctx = cv.getContext('2d');
let W = 0, H = 0, dpr = 1;
const view = { cx: (X0 + X1) / 2, cz: (Z0 + Z1) / 2, scale: 0.05 };
let selected = null, activeIssue = -1, hover = null;

function fitAll() {
  view.cx = (X0 + X1) / 2; view.cz = (Z0 + Z1) / 2;
  view.scale = Math.min(W / (X1 - X0), H / (Z1 - Z0)) * 0.92;
}
function resize() {
  const box = cv.getBoundingClientRect(); dpr = Math.min(devicePixelRatio || 1, 2);
  W = box.width; H = box.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  draw();
}
const P = (x, z) => [W / 2 + (x - view.cx) * view.scale, H / 2 + (z - view.cz) * view.scale];
const toFrame = (px, py) => [view.cx + (px - W / 2) / view.scale, view.cz + (py - H / 2) / view.scale];
const visBox = (m = 0) => [view.cx - (W / 2 + m) / view.scale, view.cx + (W / 2 + m) / view.scale, view.cz - (H / 2 + m) / view.scale, view.cz + (H / 2 + m) / view.scale];
const meets = (a, b) => a[1] >= b[0] && a[0] <= b[1] && a[3] >= b[2] && a[2] <= b[3];

// base map, cached per view
const baseCache = { key: '', cv: document.createElement('canvas') };
function baseLayer() {
  const key = [W, H, dpr, view.cx.toFixed(1), view.cz.toFixed(1), view.scale.toFixed(6)].join();
  if (baseCache.key === key) return baseCache.cv;
  baseCache.key = key; baseCache.cv.width = cv.width; baseCache.cv.height = cv.height;
  const c = baseCache.cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
  basemap.draw(c, P, visBox(), view.scale, { wide: true });
  basemap.labels(c, P, visBox(), view.scale, W, H, () => false, []);
  return baseCache.cv;
}

let pending = false;
function draw() {
  if (pending) return; pending = true;
  requestAnimationFrame(() => { pending = false; render(); });
}

function strokeRuns(R, c, test, every) {
  // one path of the samples of chunk c passing test(i)
  const { cx, cz } = R; let open = false;
  ctx.beginPath();
  for (let i = c.a; i <= c.b; i += every) {
    const k = Math.min(i, c.b);
    if (test(k)) { const [px, py] = P(cx[k], cz[k]); if (open) ctx.lineTo(px, py); else { ctx.moveTo(px, py); open = true; } }
    else open = false;
  }
  if (open && (c.b - c.a) % every) { const k = c.b; if (test(k)) { const [px, py] = P(cx[k], cz[k]); ctx.lineTo(px, py); } }
  ctx.stroke();
}

function render() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#e9e5df'; ctx.fillRect(0, 0, W, H);
  if (basemap && layerOn.basemap) { ctx.globalAlpha = 0.32; ctx.drawImage(baseLayer(), 0, 0, W, H); ctx.globalAlpha = 1; }
  const box = visBox(40), sc = view.scale;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // samples per drawn vertex: about one vertex every 3 px
  const every = R => Math.max(1, Math.floor(3 / ((R.r.step || 4) * sc)));
  const shown = roads.filter(R => layerOn[R.layer]);
  // ground roads first; viaducts (with their casing) go to a layer drawn on top at reduced opacity,
  // so the roads under them stay visible without overlapping strokes darkening each other
  const elev = (r, i) => r.y[i] - r.groundY[i] > 3;
  const main = ctx;
  for (const up of [false, true]) {
    if (up) {
      if (upCv.width !== cv.width || upCv.height !== cv.height) { upCv.width = cv.width; upCv.height = cv.height; }
      ctx = upCv.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, upCv.width, upCv.height);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      if (layerOn.viaduct) for (const R of shown) {
        const r = R.r, e = every(R);
        for (const c of R.chunks) {
          if (!meets(c.box, box)) continue;
          ctx.strokeStyle = '#4f5653'; ctx.lineWidth = Math.max(4.5, R.w[(c.a + c.b) >> 1] * sc + 3);
          strokeRuns(R, c, i => elev(r, i) && !r.shadow[i], e);
        }
      }
    }
    for (const R of shown) {
      const r = R.r, e = every(R);
      for (const c of R.chunks) {
        if (!meets(c.box, box)) continue;
        const wpx = Math.max(R.r.full ? 3 : 1.8, R.w[(c.a + c.b) >> 1] * sc);
        ctx.strokeStyle = R.color; ctx.lineWidth = wpx; ctx.setLineDash([]);
        strokeRuns(R, c, i => elev(r, i) === up && (!r.shadow[i] || !layerOn.shadow), e);
        if (layerOn.shadow) {
          ctx.globalAlpha = 0.8; ctx.lineWidth = Math.max(1.2, Math.min(wpx, 3)); ctx.setLineDash([5, 4]);
          strokeRuns(R, c, i => elev(r, i) === up && !!r.shadow[i], e);
          ctx.setLineDash([]); ctx.globalAlpha = 1;
        }
      }
    }
    if (up) { ctx = main; ctx.globalAlpha = 0.7; ctx.drawImage(upCv, 0, 0, W, H); ctx.globalAlpha = 1; }
  }
  // switch zones (a road the car may change onto)
  if (layerOn.switch) for (const R of shown) for (const zn of R.r.switchZones || []) {
    const r = R.r, a = r.indexAt(Math.max(0, zn.s0)), b = r.indexAt(Math.min(r.length, zn.s1)) + 1;
    ctx.strokeStyle = '#d9c27aaa'; ctx.lineWidth = Math.max(4, (R.w[a] + 4) * sc);
    strokeRuns(R, { a, b: Math.min(r.n - 1, b) }, () => true, 1);
  }
  // ramp direction arrows
  if (sc > 0.25) for (const R of shown) {
    if (R.r.full) continue;
    const r = R.r, gap = Math.max(60, 90 / sc);
    for (let s = gap / 2; s < r.length; s += gap) {
      const i = r.indexAt(s), [px, py] = P(R.cx[i], R.cz[i]); if (px < -20 || py < -20 || px > W + 20 || py > H + 20) continue;
      const a = Math.atan2(r.tz[i], r.tx[i]), L = 6;
      ctx.strokeStyle = '#ffffffcc'; ctx.lineWidth = 1.6; ctx.beginPath();
      ctx.moveTo(px - Math.cos(a - 0.6) * L, py - Math.sin(a - 0.6) * L); ctx.lineTo(px, py); ctx.lineTo(px - Math.cos(a + 0.6) * L, py - Math.sin(a + 0.6) * L); ctx.stroke();
    }
  }
  // signals
  if (layerOn.signal && sc > 0.12) for (const R of shown) for (const j of R.r.signals || []) {
    const [px, py] = P(R.r.x[j.i], R.r.z[j.i]); if (px < -10 || py < -10 || px > W + 10 || py > H + 10) continue;
    ctx.fillStyle = '#b5776d'; ctx.strokeStyle = '#fbfaf7'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(px, py, sc > 0.3 ? 5 : 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  // kilometres along the full routes
  if (layerOn.km) {
    const stepKm = sc > 0.08 ? 1 : sc > 0.02 ? 5 : 10;
    ctx.font = '11px system-ui,sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    for (const R of shown) {
      if (!R.r.full) continue;
      const r = R.r;
      for (let km = stepKm; km * 1000 < r.length; km += stepKm) {
        const i = r.indexAt(km * 1000), [px, py] = P(R.cx[i], R.cz[i]); if (px < -30 || py < -30 || px > W + 30 || py > H + 30) continue;
        const nx = -r.tz[i], nz = r.tx[i], off = (R.w[i] * sc) / 2 + 4;
        const ax = px + nx * off, ay = py + nz * off;
        ctx.strokeStyle = R.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(ax + nx * 4, ay + nz * 4); ctx.stroke();
        const t = km + ' km';
        ctx.lineWidth = 3; ctx.strokeStyle = '#f5f2edcc'; ctx.strokeText(t, ax + nx * 6 - (nx < 0 ? ctx.measureText(t).width : 0), ay + nz * 6);
        ctx.fillStyle = R.color === COLORS.ramp ? '#4a4f4c' : shade(R.color); ctx.fillText(t, ax + nx * 6 - (nx < 0 ? ctx.measureText(t).width : 0), ay + nz * 6);
      }
    }
  }
  // issue markers
  if (layerOn.issues) {
    ctx.font = 'bold 10px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    listed().forEach(({ it, n }) => {
      const [px, py] = P(it.x, it.z); if (px < -20 || py < -20 || px > W + 20 || py > H + 20) return;
      const act = n === activeIssue, rad = act ? 11 : 8;
      ctx.fillStyle = LEVEL_COLOR[it.level]; ctx.strokeStyle = act ? '#3d423f' : '#fbfaf7'; ctx.lineWidth = act ? 2.5 : 1.5;
      ctx.beginPath(); ctx.arc(px, py, rad, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.fillText(String(n + 1), px, py + 0.5);
    });
  }
  // picked point
  for (const [pt, col] of [[hover, '#3d423f88'], [selected, '#3d423f']]) {
    if (!pt) continue;
    const [px, py] = P(pt.x, pt.z);
    ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(px, py, 7, 0, Math.PI * 2); ctx.stroke();
  }
  // scale bar
  const target = 120 / sc, mag = 10 ** Math.floor(Math.log10(target)), len = [1, 2, 5, 10].map(k => k * mag).filter(v => v <= target).pop();
  $('scaleBar').querySelector('span').style.width = (len * sc) + 'px';
  $('scaleBar').querySelector('small').textContent = len >= 1000 ? len / 1000 + ' km' : len + ' m';
  saveHash();
}

// ---------------------------------------------------------------------------------------------
// picking
// ---------------------------------------------------------------------------------------------
function pick(px, py) {
  const [x, z] = toFrame(px, py), rad = Math.max(8, 14 / view.scale);
  let best = null;
  for (const [ri, [i]] of net.nearSamples(x, z, rad + 30)) {
    const R = roads.find(R => R.r.idx === ri); if (!R || !layerOn[R.layer]) continue;
    const r = R.r, p = r.project(x, z, r.s[i]), f = r.frame(Math.max(0, Math.min(r.length, p.s)));
    const off = p.u < f.left ? f.left - p.u : p.u > f.outer ? p.u - f.outer : 0;   // 0 inside the paved width
    const d = off * view.scale;
    const pri = ORDER.indexOf(R.layer) + (r.shadow[f.i] ? -10 : 0);
    if (d <= 10 && (!best || d < best.d - 0.5 || (Math.abs(d - best.d) <= 0.5 && pri > best.pri))) best = { d, pri, r, s: Math.max(0, Math.min(r.length, p.s)), u: p.u, x, z, f };
  }
  return best;
}

function heading(r, s) { const f = r.frame(s); return Math.atan2(-f.tx, -f.tz); }
function describe(pt) {
  const { r, s, f } = pt, rows = [];
  const add = (k, v) => rows.push([k, v]);
  add('道路', roadLabel(r));
  add('代號', r.id);
  add('里程', (s / 1000).toFixed(3) + ' km' + (r.full ? '' : `／全長 ${(r.length / 1000).toFixed(2)} km`));
  add('位置', `x ${pt.x.toFixed(1)}，z ${pt.z.toFixed(1)}（離中線 ${pt.u.toFixed(1)} m）`);
  add('路面高度', f.y.toFixed(2) + ' m' + (f.y - f.groundY > 3 ? `（高架，離地 ${(f.y - f.groundY).toFixed(1)} m）` : ''));
  add('地面高度', f.groundY.toFixed(2) + ' m');
  add('坡度', (f.grade * 100).toFixed(1) + '%');
  add('彎道半徑', Math.abs(f.curv) > 1e-4 ? (1 / Math.abs(f.curv)).toFixed(0) + ' m' : '直線');
  add('路面寬', `${(f.outer - f.left).toFixed(1)} m（${f.left.toFixed(1)}～${f.outer.toFixed(1)}）`);
  add('車道', `${f.lanes || '—'}（每線 ${f.laneW ? f.laneW.toFixed(1) : '—'} m）` + (f.opp > 0.5 ? '，雙向' : ''));
  add('速限', (f.limit || '—') + ' km/h');
  if (f.name && f.name.name) add('路名', f.name.name + (f.name.ref ? `（${f.name.ref}）` : ''));
  const st = [];
  const by = r.shadowBy ? r.shadowBy[f.i] : -1;
  if (r.shadow[f.i]) st.push('這段路面由 ' + (by >= 0 ? roadLabel(net.roads[by]) : '其他道路') + ' 接手繪製');
  if (f.box) st.push(f.rampBox ? '匝道開口（只影響繪圖）' : '路口範圍');
  if (f.median > 0.5) st.push(`中央分隔 ${f.median.toFixed(1)} m`);
  if (f.island > 0.6) st.push(`分隔島 ${f.island.toFixed(1)} m`);
  for (const zn of r.switchZones || []) if (s >= zn.s0 && s <= zn.s1) st.push('可換到 ' + roadLabel(zn.targetRoad) + (zn.uSide > 0 ? '（右側）' : '（左側）'));
  for (const ex of r.exitRamps || []) if (Math.abs(s - ex.s) < 150) st.push(`附近出口匝道：${roadLabel(ex.ramp)}（${ex.side > 0 ? '右' : '左'}側，${ex.dir > 0 ? '順' : '逆'}向）`);
  if (st.length) add('狀態', st.join('；'));
  return rows;
}
function flyUrl(pt) {
  const h = heading(pt.r, pt.s);
  return `./drive.html?fly=${pt.x.toFixed(1)},${pt.z.toFixed(1)},${h.toFixed(3)}&road=${encodeURIComponent(pt.r.id)}`;
}
function select(pt) {
  selected = pt;
  $('info').hidden = !pt;
  if (pt) {
    $('infoTitle').textContent = roadLabel(pt.r);
    const dl = $('infoList'); dl.innerHTML = '';
    for (const [k, v] of describe(pt)) { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = k; dd.textContent = v; dl.append(dt, dd); }
    $('flyBtn').href = flyUrl(pt);
  }
  draw();
}
function positionText(pt) {
  return `[路線總覽] ${roadLabel(pt.r)}（${pt.r.id}）${(pt.s / 1000).toFixed(3)} km，x ${pt.x.toFixed(1)}，z ${pt.z.toFixed(1)}，路面高 ${pt.f.y.toFixed(2)} m`;
}
$('copyBtn').onclick = async () => {
  if (!selected) return;
  const t = positionText(selected);
  try { await navigator.clipboard.writeText(t); $('copyBtn').textContent = '已複製'; }
  catch { prompt('複製這段位置文字：', t); }
  setTimeout(() => { $('copyBtn').textContent = '複製位置'; }, 1400);
};

// ---------------------------------------------------------------------------------------------
// issues list
// ---------------------------------------------------------------------------------------------
const listed = () => issues.map((it, n) => ({ it, n })).filter(({ it }) => $('showMinor').checked || it.level > 0);
function renderIssues() {
  const ol = $('issues'); ol.innerHTML = '';
  const shown = listed();
  $('issueCount').textContent = `（${shown.length}）`;
  for (const { it, n } of shown) {
    const li = document.createElement('li'); li.dataset.n = n; if (n === activeIssue) li.className = 'active';
    const dot = document.createElement('span'); dot.className = 'dot lv' + it.level;
    const b = document.createElement('div');
    b.innerHTML = `<b>${n + 1}. ${it.label}</b>`;
    const sm = document.createElement('small');
    sm.textContent = `${it.roadLabel} · ${(it.s0 / 1000).toFixed(2)} km${it.s1 - it.s0 > 1 ? `（${Math.round(it.s1 - it.s0)} m）` : ''} · ${it.detail}`;
    li.append(dot, b, sm);
    li.onclick = () => goIssue(n);
    ol.append(li);
  }
}
function goIssue(n) {
  activeIssue = n; const it = issues[n];
  view.cx = it.x; view.cz = it.z; view.scale = Math.max(view.scale, 1.2);
  const r = net.byId[it.road], s = (it.s0 + it.s1) / 2;
  const f = r.frame(s);
  select({ r, s, u: 0, x: f.x, z: f.z, f, d: 0 });
  renderIssues();
}
$('showMinor').onchange = () => { renderIssues(); draw(); };

// layers
for (const [k, label, col] of LAYERS) {
  const l = document.createElement('label'); l.className = 'check';
  const i = document.createElement('input'); i.type = 'checkbox'; i.checked = true; i.onchange = () => { layerOn[k] = i.checked; draw(); };
  const sw = document.createElement('span'); sw.className = 'swatch'; sw.style.background = col;
  l.append(i, sw, document.createTextNode(label)); $('layers').append(l);
}

// ---------------------------------------------------------------------------------------------
// input: drag, wheel / pinch zoom, click to pick, hover tip
// ---------------------------------------------------------------------------------------------
const MIN_SCALE = 0.004, MAX_SCALE = 12;
function zoomAt(px, py, k) {
  const [x, z] = toFrame(px, py);
  view.scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, view.scale * k));
  view.cx = x - (px - W / 2) / view.scale; view.cz = z - (py - H / 2) / view.scale;
  draw();
}
cv.addEventListener('wheel', e => { e.preventDefault(); const b = cv.getBoundingClientRect(); zoomAt(e.clientX - b.left, e.clientY - b.top, Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0018))); }, { passive: false });
const pointers = new Map(); let drag = null, moved = 0, pinch = 0;
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pointers.set(e.pointerId, [e.clientX, e.clientY]); drag = [e.clientX, e.clientY]; moved = 0; cv.classList.add('dragging'); });
cv.addEventListener('pointermove', e => {
  const b = cv.getBoundingClientRect();
  if (pointers.has(e.pointerId)) {
    const prev = pointers.get(e.pointerId); pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 2) {
      const [p, q] = [...pointers.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (pinch) zoomAt((p[0] + q[0]) / 2 - b.left, (p[1] + q[1]) / 2 - b.top, d / pinch);
      pinch = d; moved += 10; return;
    }
    const dx = e.clientX - prev[0], dy = e.clientY - prev[1]; moved += Math.abs(dx) + Math.abs(dy);
    view.cx -= dx / view.scale; view.cz -= dy / view.scale; draw(); return;
  }
  const pt = pick(e.clientX - b.left, e.clientY - b.top), tip = $('tip');
  hover = pt; tip.hidden = !pt;
  if (pt) { tip.textContent = `${roadLabel(pt.r)} · ${(pt.s / 1000).toFixed(2)} km · 高 ${pt.f.y.toFixed(1)} m`; tip.style.left = (e.clientX - b.left + 14) + 'px'; tip.style.top = (e.clientY - b.top + 12) + 'px'; }
  draw();
});
const endPointer = e => {
  const wasClick = pointers.has(e.pointerId) && moved < 5 && pointers.size === 1;
  pointers.delete(e.pointerId); if (pointers.size < 2) pinch = 0;
  if (!pointers.size) { drag = null; cv.classList.remove('dragging'); }
  if (wasClick && e.type === 'pointerup') { const b = cv.getBoundingClientRect(); select(pick(e.clientX - b.left, e.clientY - b.top)); }
};
cv.addEventListener('pointerup', endPointer); cv.addEventListener('pointercancel', endPointer);
cv.addEventListener('pointerleave', () => { hover = null; $('tip').hidden = true; draw(); });
$('zoomIn').onclick = () => zoomAt(W / 2, H / 2, 1.6);
$('zoomOut').onclick = () => zoomAt(W / 2, H / 2, 1 / 1.6);
$('fitAll').onclick = () => { fitAll(); draw(); };

// view in the address (#x,z,scale) so a reload or a shared link opens the same place
let hashTimer = 0;
function saveHash() { clearTimeout(hashTimer); hashTimer = setTimeout(() => history.replaceState(null, '', `#${view.cx.toFixed(0)},${view.cz.toFixed(0)},${view.scale.toFixed(4)}`), 250); }
function readHash() {
  const m = location.hash.slice(1).split(',').map(Number);
  if (m.length === 3 && m.every(Number.isFinite) && m[2] > 0) { view.cx = m[0]; view.cz = m[1]; view.scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, m[2])); return true; }
  return false;
}

addEventListener('resize', resize);
{ const b = cv.getBoundingClientRect(); W = b.width; H = b.height; }
if (!readHash()) fitAll();
renderIssues();
$('loading').hidden = true;
resize();
// test / console hook
window.driveOverview = { net, issues, view, pick: (px, py) => pick(px, py), select, goIssue, render, layerOn };

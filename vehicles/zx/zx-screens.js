// ZX's one-piece wide screen (user: S4), drawn live. Information only, no touch input. Left of the strip is the
// driver's cluster centred on the steering wheel; the information area starts clear of the wheel rim.
// Real values: speed, gear, road name, clock, heading, map, distance to the gate, doors, roof.
// Model values: rpm comes from createZxEngine (a simple gearbox model); tyre pressures are fixed figures.

const W = 2600, H = 400, SCALE = 0.75;   // logical layout, canvas pixels per unit
const BG = '#101214', PANEL = '#1a1d20', FG = '#e8e4da', DIM = '#98a0a5', ACC = '#6fa8c8', AMBER = '#e0b021', RED = '#d8352a', OFF = '#3a3f44';
const FONT = '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
export const REDLINE = 8000, MAX_RPM = 9000, SPEED_MAX = 120;
const GEAR_TOP = [24, 42, 62, 82, 112];   // km/h at the redline in each gear (campus speeds, limit 100)

// Off campus (user 2026-12-23: a real sports car's top speed) the seven gears are long and the dial reads to 360.
const ROAD_TOP = [78, 118, 163, 212, 262, 315, 380], ROAD_SPEED_MAX = 360;
export const speedMax = road => (road ? ROAD_SPEED_MAX : SPEED_MAX);

/** Gearbox: gear and rpm from the road speed; the sound reads the same values. throttle (-1..1) is optional. */
export function createZxEngine() {
  const e = { gear: 1, rpm: 900, label: 'P', load: 0, shifts: 0, road: false };
  let last = 0, pull = 0, eager = 0, sinceShift = 1;
  e.step = (kmh, dt, throttle) => {
    const v = Math.abs(kmh), was = e.gear, top = e.road ? ROAD_TOP : GEAR_TOP;
    if (dt > 0) pull += ((v - last) / dt - pull) * (1 - Math.exp(-dt * 14));   // km/h per second
    last = v; sinceShift += dt;
    // without a throttle value it is read from how the car moves: pulling, cruising or slowing down
    let goalLoad = pull > 2 ? Math.min(1, 0.45 + pull / 25) : pull < -2 ? 0 : v < 0.5 ? 0.08 : 0.35;
    if (throttle > 0.05) goalLoad = Math.max(goalLoad, 0.9 * throttle + 0.1);
    e.load += (goalLoad - e.load) * (1 - Math.exp(-dt * 16));
    // on the road it changes up early when cruising and holds the gears when pushed
    eager += (e.load - eager) * (1 - Math.exp(-dt * (e.load > eager ? 6 : 0.7)));
    const up = e.road ? 0.40 + 0.55 * Math.min(1, Math.max(0, (eager - 0.3) / 0.5)) : 0.92, down = up * 0.76;
    e.gear = Math.min(e.gear, top.length);
    if (!e.road || sinceShift > 0.28) {
      while (e.gear < top.length && v > top[e.gear - 1] * up) { e.gear++; if (e.road) break; }
      if (e.gear === was) while (e.gear > 1 && v < top[e.gear - 2] * down) e.gear--;
    }
    if (e.gear !== was) sinceShift = 0;
    if (e.gear > was) e.shifts++;
    const reverse = kmh < -0.4, stopped = v < 0.2;
    const goal = Math.max(900, REDLINE * v / top[reverse ? 0 : e.gear - 1]);
    e.rpm += (Math.min(goal, MAX_RPM) - e.rpm) * (1 - Math.exp(-dt * 9));
    e.label = reverse ? 'R' : stopped ? 'P' : String(e.gear);
    return e;
  };
  return e;
}

export function createZxScreen(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE; canvas.height = H * SCALE;
  const g = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false; texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;   // glTF UVs
  const text = (s, x, y, size, color, align = 'left', weight = 600) => {
    g.font = `${weight} ${size}px ${FONT}`; g.textAlign = align; g.fillStyle = color; g.fillText(s, x, y);
  };

  // Dial faces under the physical bezels and needles (zx_car.py gauges(): same centres, radii and 270 degree sweep).
  function dial(cx, R, max, step, minor, red, label, figures) {
    g.save(); g.translate(cx, H / 2); g.scale(3.25, 3.571);   // millimetres on the strip
    g.fillStyle = '#0b0d0f'; g.beginPath(); g.arc(0, 0, R + 2.5, 0, 7); g.fill();
    const at = v => (135 + 270 * v / max) * Math.PI / 180;
    if (red < max) { g.lineWidth = R * 0.05; g.strokeStyle = RED; g.beginPath(); g.arc(0, 0, R - 1.6, at(red), at(max)); g.stroke(); }
    g.strokeStyle = DIM; g.lineWidth = R * 0.013;
    for (let v = 0; v <= max + 1e-6; v += minor) { const a = at(v); g.beginPath(); g.moveTo(Math.cos(a) * (R - 1), Math.sin(a) * (R - 1)); g.lineTo(Math.cos(a) * R * 0.92, Math.sin(a) * R * 0.92); g.stroke(); }
    g.textBaseline = 'middle';
    for (let v = 0; v <= max; v += step) text(String(v), Math.cos(at(v)) * R * 0.71, Math.sin(at(v)) * R * 0.71, figures, v >= red ? RED : FG, 'center', 600);
    if (label) text(label, 0, -R * 0.34, R * 0.13, DIM, 'center');
    g.textBaseline = 'alphabetic'; g.restore();
  }
  function cluster(s) {
    dial(552, 50, MAX_RPM / 1000, 1, 0.2, 7.5, '×1000 rpm', 9.5);
    s.road ? dial(253, 30.5, 360, 60, 20, 361, '', 6.2) : dial(253, 30.5, SPEED_MAX, 40, 10, SPEED_MAX + 1, '', 7.4);
    text(s.gear, 552, 342, 118, s.rpm > REDLINE * 0.94 ? RED : FG, 'center', 700);   // gear below the needle hub
    if (!s.road) text('km/h', 253, 282, 30, DIM, 'center');   // the 0–360 dial has no room for it
    text(String(Math.round(Math.abs(s.kmh))), 866, 236, 150, FG, 'center', 700);
    text('km/h', 866, 298, 42, DIM, 'center');
  }

  function carStatus(s) {
    const x = 1530, y = 112;
    g.lineWidth = 6; g.strokeStyle = FG; g.beginPath(); g.roundRect(x - 48, y, 96, 214, 34); g.stroke();
    g.lineWidth = 4; g.strokeStyle = DIM;
    g.beginPath(); g.moveTo(x - 48, y + 68); g.lineTo(x + 48, y + 68); if (s.roofOn) g.rect(x - 32, y + 82, 64, 58); g.stroke();
    g.lineWidth = 9; g.strokeStyle = AMBER;
    for (const [d, open] of [[-1, s.doorL], [1, s.doorR]]) if (open) { g.beginPath(); g.moveTo(x + d * 50, y + 74); g.lineTo(x + d * 92, y + 118); g.stroke(); }
    for (const [dx, dy, t] of [[-118, 56, '2.4'], [118, 56, '2.4'], [-118, 196, '2.6'], [118, 196, '2.6']]) text(t, x + dx, y + dy, 46, FG, 'center');
    text(s.doorL || s.doorR ? '車門開啟' : s.roofOn ? '車門已關' : '敞篷', x, 380, 38, s.doorL || s.doorR ? AMBER : ACC, 'center');
  }

  function map(s) {
    const x0 = 1720, y0 = 92, w = 868, h = 300, k = s.road ? 0.55 : 1.05, cx = x0 + w / 2, cy = y0 + h * 0.66;
    g.save(); g.beginPath(); g.roundRect(x0, y0, w, h, 18); g.clip();
    g.fillStyle = '#23282b'; g.fillRect(x0, y0, w, h);
    g.translate(cx, cy); g.rotate(s.heading); g.scale(k, k); g.translate(-s.x, -s.z);   // heading up
    g.lineCap = g.lineJoin = 'round';
    for (const [color, w, pts] of s.lines || []) {   // off campus: ready polylines in the same frame
      g.strokeStyle = color; g.lineWidth = w; g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.stroke();
    }
    for (const road of s.roads || []) {
      g.strokeStyle = road.osm === s.roadId ? '#a9c4b0' : '#69757a'; g.lineWidth = Math.max(8, road.width || 6);
      g.beginPath(); road.line.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.stroke();
    }
    g.restore();
    g.fillStyle = ACC; g.strokeStyle = BG; g.lineWidth = 5;
    g.beginPath(); g.moveTo(cx, cy - 28); g.lineTo(cx + 20, cy + 20); g.lineTo(cx, cy + 9); g.lineTo(cx - 20, cy + 20); g.closePath(); g.stroke(); g.fill();
    if (s.gateDistance != null) {
      const label = `${s.goal || '校門'} ${s.gateDistance < 1000 ? Math.round(s.gateDistance / 10) * 10 + ' m' : (s.gateDistance / 1000).toFixed(1) + ' km'}`;
      g.font = `600 42px ${FONT}`;
      const w0 = Math.max(282, g.measureText(label).width + 36);
      g.fillStyle = 'rgba(16,18,20,.8)'; g.beginPath(); g.roundRect(x0 + 14, y0 + h - 70, w0, 58, 12); g.fill();
      text(label, x0 + 32, y0 + h - 27, 42, FG);
    }
    const dirs = ['北', '東北', '東', '東南', '南', '西南', '西', '西北'];   // yaw 0 faces -Z (north), left turns are positive
    const dir = dirs[((Math.round(-s.heading / (Math.PI / 4)) % 8) + 8) % 8];
    text(dir, x0 + w - 24, y0 + 54, 44, ACC, 'right');
  }

  return {
    texture, canvas,
    draw(s) {
      g.setTransform(SCALE, 0, 0, SCALE, 0, 0);
      g.fillStyle = BG; g.fillRect(0, 0, W, H);
      cluster(s);
      g.fillStyle = PANEL; g.fillRect(1310, 0, W - 1310, H);
      text(s.roadName || '燕巢校區', 1340, 62, 54, FG);
      const m = Math.floor(s.hour * 60 + 1e-6), hh = String(Math.floor(m / 60) % 24).padStart(2, '0'), mm = String(m % 60).padStart(2, '0');
      text(`${hh}:${mm}`, W - 30, 62, 54, FG, 'right');
      carStatus(s); map(s);
      texture.needsUpdate = true;
    },
  };
}

// Centre console: one atlas texture for the key icons, the knob displays and the status strip. The glb holds it in
// neutral white (cells from zx_car.py console_atlas, 200 px grid); here the cells are tinted or rewritten.
const CELL = 200, KEY_CELLS = { roof: [0, 0], door: [1, 0], exhaust: [3, 0], light: [7, 0] };
export function createZxConsole(THREE, image) {
  const canvas = document.createElement('canvas');
  canvas.width = image.width; canvas.height = image.height;
  const g = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false; texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  const tint = (x, y, w, h, color) => { g.globalCompositeOperation = 'multiply'; g.fillStyle = color; g.fillRect(x, y, w, h); g.globalCompositeOperation = 'source-over'; };
  const text = (s, x, y, size, color, align) => { g.font = `600 ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(s, x, y); };
  let last = '';
  return {
    texture, canvas, lit: {},
    draw(s) {
      const doors = s.doorL || s.doorR, night = s.daylight < 0.45, volume = s.volume == null ? '—' : String(Math.round(s.volume * 20));
      this.lit = { roof: s.roof > 0, door: doors, light: night, exhaust: s.rpm > 5500 };
      const strip = [['車頂', s.roof === 0 ? '關閉' : s.roof === 1 ? '敞篷' : s.roofOn ? '關上中' : '收起中', s.roof > 0], ['車門', doors ? '開啟' : '已關', doors],
        ['大燈', night ? '開啟' : '日行', night], ['本趟', (s.trip / 1000).toFixed(1) + ' km', false]];
      const key = JSON.stringify([this.lit, strip, volume]);
      if (key === last) return false;
      last = key;
      g.drawImage(image, 0, 0);
      for (const [k, [c, r]] of Object.entries(KEY_CELLS)) tint(c * CELL, r * CELL, CELL, CELL, this.lit[k] ? (k === 'door' ? '#ffc83c' : '#78c4f0') : '#8d9296');
      tint(4 * CELL, CELL, CELL, 118, '#78c4f0');   // drive-mode knob
      g.fillStyle = '#050506'; g.fillRect(6 * CELL + 10, CELL + 30, CELL - 20, 95); text(volume, 6 * CELL + 100, CELL + 82, 88, FG, 'center');
      const y = 3 * CELL;
      g.fillStyle = '#050506'; g.fillRect(0, y, 1340, 104); g.fillStyle = '#16191c'; g.beginPath(); g.roundRect(4, y + 2, 1332, 100, 22); g.fill();
      strip.forEach(([a, b, on], i) => { text(a, 40 + i * 325, y + 54, 46, DIM, 'left'); text(b, 145 + i * 325, y + 54, 62, on ? (i === 1 ? AMBER : ACC) : FG, 'left'); });
      texture.needsUpdate = true;
      return true;
    },
  };
}

/** Slim passenger display between the arms of the dash skeleton. */
export function createZxPassenger(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 900; canvas.height = 180;
  const g = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false; texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  const text = (s, x, y, size, color, align = 'left') => { g.font = `600 ${size}px ${FONT}`; g.textAlign = align; g.fillStyle = color; g.fillText(s, x, y); };
  let last = '';
  return {
    texture, canvas,
    draw(s) {
      const kmh = Math.round(Math.abs(s.kmh)), bar = Math.round(s.rpm / MAX_RPM * 24), key = [kmh, bar, s.gear, s.roadName].join();
      if (key === last) return;
      last = key;
      g.fillStyle = BG; g.fillRect(0, 0, 900, 180);
      text(s.roadName || '燕巢校區', 36, 82, 58, FG);
      for (let i = 0; i < 24; i++) { g.fillStyle = i >= bar ? OFF : i >= 20 ? RED : ACC; g.fillRect(36 + i * 20, 116, 14, 32); }
      text(String(kmh), 730, 132, 128, FG, 'right'); text('km/h', 748, 132, 36, DIM);
      text(s.gear, 836, 76, 60, ACC, 'right');
      texture.needsUpdate = true;
    },
  };
}

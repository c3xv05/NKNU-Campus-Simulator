// ZX's one-piece wide screen (user: S4), drawn live. Information only, no touch input. Left of the strip is the
// driver's cluster centred on the steering wheel; the information area starts clear of the wheel rim.
// Real values: speed, gear, road name, clock, heading, map, distance to the gate, doors, roof.
// Model values: rpm comes from createZxEngine (a simple gearbox model); tyre pressures are fixed figures.

const W = 2600, H = 400, SCALE = 0.75;   // logical layout, canvas pixels per unit
const BG = '#101214', PANEL = '#1a1d20', FG = '#e8e4da', DIM = '#98a0a5', ACC = '#6fa8c8', AMBER = '#e0b021', RED = '#d8352a', OFF = '#3a3f44';
const FONT = '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
export const REDLINE = 8000, MAX_RPM = 9000;
const GEAR_TOP = [24, 42, 62, 82, 112];   // km/h at the redline in each gear (campus speeds, limit 100)

/** Simple gearbox: gear and rpm from the road speed. The later engine sound can read the same values. */
export function createZxEngine() {
  const e = { gear: 1, rpm: 900, label: 'P' };
  e.step = (kmh, dt) => {
    const v = Math.abs(kmh);
    while (e.gear < GEAR_TOP.length && v > GEAR_TOP[e.gear - 1] * 0.92) e.gear++;
    while (e.gear > 1 && v < GEAR_TOP[e.gear - 2] * 0.70) e.gear--;
    const reverse = kmh < -0.4, stopped = v < 0.2;
    const goal = Math.max(900, REDLINE * v / GEAR_TOP[reverse ? 0 : e.gear - 1]);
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

  function cluster(s) {
    const cx = 543, cy = 465, r = 403, n = 36, a0 = 200, sweep = 140;
    g.lineWidth = 34;
    for (let i = 0; i < n; i++) {
      const rpm = i / n * MAX_RPM, a = (a0 + i * sweep / n) * Math.PI / 180;
      g.strokeStyle = rpm >= s.rpm ? OFF : rpm >= REDLINE * 0.94 ? RED : rpm >= 6300 ? AMBER : ACC;
      g.beginPath(); g.arc(cx, cy, r, a, a + (sweep / n - 1) * Math.PI / 180); g.stroke();
    }
    text(s.gear, cx, 262, 180, s.rpm > REDLINE * 0.94 ? RED : FG, 'center', 700);
    // speed and rpm sit inside the arc, clear of its segments
    text(String(Math.round(Math.abs(s.kmh))), 330, 318, 112, FG, 'center', 700);
    text('km/h', 330, 366, 38, DIM, 'center');
    text((s.rpm / 1000).toFixed(1), 756, 318, 88, FG, 'center', 700);
    text('×1000 rpm', 756, 366, 34, DIM, 'center');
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
    const x0 = 1720, y0 = 92, w = 868, h = 300, k = 1.05, cx = x0 + w / 2, cy = y0 + h * 0.66;
    g.save(); g.beginPath(); g.roundRect(x0, y0, w, h, 18); g.clip();
    g.fillStyle = '#23282b'; g.fillRect(x0, y0, w, h);
    g.translate(cx, cy); g.rotate(s.heading); g.scale(k, k); g.translate(-s.x, -s.z);   // heading up
    g.lineCap = g.lineJoin = 'round';
    for (const road of s.roads || []) {
      g.strokeStyle = road.osm === s.roadId ? '#a9c4b0' : '#69757a'; g.lineWidth = Math.max(8, road.width || 6);
      g.beginPath(); road.line.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.stroke();
    }
    g.restore();
    g.fillStyle = ACC; g.strokeStyle = BG; g.lineWidth = 5;
    g.beginPath(); g.moveTo(cx, cy - 28); g.lineTo(cx + 20, cy + 20); g.lineTo(cx, cy + 9); g.lineTo(cx - 20, cy + 20); g.closePath(); g.stroke(); g.fill();
    if (s.gateDistance != null) {
      g.fillStyle = 'rgba(16,18,20,.8)'; g.beginPath(); g.roundRect(x0 + 14, y0 + h - 70, 282, 58, 12); g.fill();
      text(`校門 ${s.gateDistance < 1000 ? Math.round(s.gateDistance / 10) * 10 + ' m' : (s.gateDistance / 1000).toFixed(1) + ' km'}`, x0 + 32, y0 + h - 27, 42, FG);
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
      g.fillStyle = '#050506'; g.fillRect(0, y, 8 * CELL, 104); g.fillStyle = '#16191c'; g.beginPath(); g.roundRect(4, y + 2, 8 * CELL - 8, 100, 22); g.fill();
      strip.forEach(([a, b, on], i) => { text(a, 50 + i * 390, y + 54, 46, DIM, 'left'); text(b, 160 + i * 390, y + 54, 62, on ? (i === 1 ? AMBER : ACC) : FG, 'left'); });
      texture.needsUpdate = true;
      return true;
    },
  };
}

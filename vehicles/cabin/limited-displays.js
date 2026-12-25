// Instrument faces of the limited cars' cabins (limited-cabin.js), one design per car. Drawn on canvas; no badges.
const NUM = '"SF Pro Display","Helvetica Neue",Arial,sans-serif';
const TAU = Math.PI * 2;
export function drawLimitedCluster(id, canvas, s, eng, odo, { dial, signBadge }) {
  const g = canvas.getContext('2d'), w = canvas.width, h = canvas.height, cx = w / 2, cy = h / 2;
  const over = s.limit && s.kmh > s.limit + 5, gear = s.gear === 'D' ? String(eng.gear) : s.gear, rev = Math.min(1, eng.rpm / 9000), night = s.night, ink = night ? '#eadfce' : '#eef0f1', dim = '#7e868c', warn = '#dd5a49';
  const text = (t, x, y, size, col = ink, align = 'center', weight = 600) => { g.fillStyle = col; g.font = `${weight} ${size}px ${NUM}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(t, x, y); };
  const bar = (x, y, bw, v, col) => { g.fillStyle = '#1d2023'; g.fillRect(x, y, bw, 7); g.fillStyle = col; g.fillRect(x, y, bw * Math.max(0, Math.min(1, v)), 7); };
  const temps = (x, y, bw, col) => { text(`WATER ${Math.round(eng.waterT)}°`, x, y, 14, dim, 'left', 500); bar(x, y + 11, bw, (eng.waterT - 40) / 90, col); text(`OIL ${Math.round(eng.oilT)}°`, x, y + 40, 14, dim, 'left', 500); bar(x, y + 51, bw, (eng.oilT - 40) / 110, col); };
  const speed = (x, y, size, align = 'center') => { text(String(s.kmh), x, y, size, over ? warn : ink, align, 500); };
  const badge = (x, y, r) => { if (s.limit) signBadge(g, x, y, r, s.limit); };
  const clockLine = (x, y, align = 'left') => text(`${s.clock}  ${s.temp}`, x, y, 14, dim, align, 500);
  const trip = (x, y, align = 'center') => text(`${String(odo.km | 0).padStart(6, '0')} km`, x, y, 14, dim, align, 500);
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#060708'; g.fillRect(0, 0, w, h);
  if (id === 'big-bull') {           // rev scale folded round a hexagon
    const hot = '#e8813a', p = [[-190, 70], [-120, -78], [120, -78], [190, 70]].map(([x, y]) => [cx + x, cy + 14 + y]), len = p.slice(1).map((q, i) => Math.hypot(q[0] - p[i][0], q[1] - p[i][1])), sum = len.reduce((a, b) => a + b);
    const at = t => { let d = t * sum, i = 0; while (i < 2 && d > len[i]) d -= len[i++]; const k = d / len[i]; return [p[i][0] + (p[i + 1][0] - p[i][0]) * k, p[i][1] + (p[i + 1][1] - p[i][1]) * k, Math.atan2(p[i + 1][1] - p[i][1], p[i + 1][0] - p[i][0])]; };
    for (let i = 0; i < 54; i++) { const t = (i + .5) / 54, [x, y, a] = at(t); g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = t < rev ? (t > .84 ? warn : t > .70 ? hot : ink) : '#1f2225'; g.fillRect(-3, -11, 6, 19); g.restore(); }
    for (let i = 0; i <= 9; i++) { const [x, y, a] = at(i / 9); text(String(i), x - Math.sin(a) * -24, y + Math.cos(a) * 24, 15, i > 7 ? warn : dim); }
    text(gear, cx, cy + 6, 92, eng.rpm > 7600 ? warn : ink, 'center', 700); speed(cx, cy + 74, 36); text('km/h', cx + 58, cy + 78, 13, dim);
    temps(22, 96, 92, hot); clockLine(22, 24); text(s.autopilot ? 'CRUISE' : 'RACE', w - 22, 176, 19, hot, 'right', 800); trip(w - 22, 200, 'right'); badge(w - 38, 34, 21);
  } else if (id === 'benben-gt') {   // two needles, a quiet field between them
    dial(g, 112, cy, 100, { value: s.kmh, max: 320, minor: 10, major: 40, unit: 'km/h', night, needle: '#d8503e', fontScale: .82 }); dial(g, w - 112, cy, 100, { value: eng.rpm / 1000, max: 8, minor: .5, major: 1, red: 7, label: '×1000', night, needle: '#d8503e', fontScale: .9 });
    clockLine(cx, 24, 'center'); text(gear, cx, 82, 62, ink, 'center', 500); speed(cx, 138, 34); text('km/h', cx, 162, 12, dim); g.fillStyle = '#8c7a62'; g.fillRect(cx - 74, 180, 148, 1.5); trip(cx, 200); badge(cx + 82, 78, 19);
  } else if (id === 'baobao-ma') {   // two open brackets, road space in the middle
    const side = (sg, v, col) => { const n = 34; for (let i = 0; i < n; i++) { const t = i / (n - 1), y = h - 46 - t * (h - 92), x = cx + sg * (196 + 58 * Math.sin(t * Math.PI)); g.fillStyle = t < v ? col(t) : '#1f2327'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + sg * (22 + 8 * t), y - 2); g.lineTo(x + sg * (22 + 8 * t), y + 2); g.lineTo(x, y + 4); g.fill(); } };
    side(-1, s.kmh / 300, () => over ? warn : '#7fa9d8'); side(1, rev, t => t > .82 ? warn : '#e6e9eb');
    speed(cx - 88, cy - 10, 74); text('km/h', cx - 88, cy + 40, 14, dim); text((s.gear === 'D' ? 'M' : '') + gear, cx + 84, cy - 10, 70, eng.rpm > 7600 ? warn : ink); text(`${Math.round(eng.rpm / 50) * 50}`, cx + 84, cy + 40, 15, dim);
    for (const [i, col] of ['#7fa9d8', '#3f5f92', '#a8453c'].entries()) { g.fillStyle = col; g.fillRect(cx - 36 + i * 24, h - 26, 22, 4); } clockLine(26, 20); trip(w - 26, 20, 'right'); badge(cx, cy - 12, 21);
  } else if (id === 'weimeng-long') { // one large speed dial, two small power gauges
    dial(g, cx, cy, 112, { value: s.kmh, max: 450, minor: 10, major: 50, night, needle: '#e8edf2', fontScale: .74, unit: '' });
    g.fillStyle = '#0c0f13'; g.beginPath(); g.arc(cx, cy, 42, 0, TAU); g.fill(); g.strokeStyle = '#8fa3b8'; g.lineWidth = 2; g.stroke(); speed(cx, cy - 5, 38); text('km/h', cx, cy + 22, 12, dim);
    dial(g, 104, cy, 84, { value: s.power * 100, max: 100, minor: 10, major: 25, night, needle: '#a9cdf0', label: 'POWER', unit: '%', fontScale: 1 }); dial(g, w - 104, cy, 84, { value: eng.rpm / 1000, max: 8, minor: .5, major: 2, red: 6.8, night, needle: '#a9cdf0', unit: 'r/min', fontScale: 1 });
    text(gear, w - 104, cy + 28, 24, ink); badge(w - 24, 24, 18); text(s.clock, 14, 20, 14, dim, 'left', 500);
  } else if (id === 'old-mac') {     // a strip: revs above, gear and speed below
    const n = 60; for (let i = 0; i < n; i++) { const t = i / n; g.fillStyle = t < rev ? (t > .84 ? warn : t > .68 ? '#e89a54' : ink) : '#202225'; g.fillRect(24 + i * (w - 48) / n, 16, (w - 48) / n - 4, 26); }
    for (let i = 1; i <= 9; i++) text(String(i), 24 + i * (w - 48) / 9 - 6, 56, 13, i > 7 ? warn : dim); text(gear, cx, 100, 66, ink, 'center', 700); speed(cx - 74, 102, 48, 'right'); text('km/h', cx - 66, 116, 12, dim, 'left'); text(`${Math.round(eng.oilT)}° OIL`, cx + 78, 92, 15, dim, 'left', 500); text(`${Math.round(eng.waterT)}° WATER`, cx + 78, 114, 15, dim, 'left', 500); text(s.clock, 26, 104, 17, dim, 'left', 500); badge(w - 46, 102, 22);
  } else if (id === 'bao-jie') {     // five separate instruments; they match the turned rings of the binnacle
    const u = w / .390, N = '#e8e6df', d = (x, r, o) => dial(g, cx + x * u, cy, r * u, { night, needle: N, ...o });
    d(0, .0490, { value: eng.rpm / 1000, max: 10, minor: .5, major: 1, red: 8.4, label: '×1000', fontScale: .92 }); d(-.0880, .0385, { value: s.kmh, max: 320, minor: 20, major: 80, unit: 'km/h', fontScale: 1.05 }); d(.0880, .0385, { value: 1 + eng.rpm / 1500, max: 8, minor: 1, major: 2, label: 'OIL', unit: 'bar', fontScale: 1.05 }); d(-.1600, .0300, { value: eng.oilT, min: 50, max: 150, minor: 25, major: 50, red: 130, unit: '°C', fontScale: 1.2 }); d(.1600, .0300, { value: 62, max: 100, minor: 25, major: 50, unit: '%', fontScale: 1.2 });
    g.fillStyle = 'rgba(8,9,10,.92)'; g.beginPath(); g.roundRect(cx - 36, cy + 34, 72, 42, 6); g.fill(); text(gear, cx - 18, cy + 56, 28, eng.rpm > 7600 ? warn : '#d8bd62', 'center', 700); speed(cx + 16, cy + 56, 21); badge(cx + .1240 * u, 26, 17);
  } else {                           // 馬金: a pale rev counter in front, screens curving away on both sides
    const r = 104; dial(g, cx, cy + 2, r, { value: eng.rpm / 1000, max: 10, minor: .5, major: 1, red: 8.4, night, needle: '#c8382e', face: 'cream', fontScale: .95, unit: '' });
    g.fillStyle = '#17181a'; g.beginPath(); g.arc(cx, cy + 2, 38, 0, TAU); g.fill(); text(gear, cx, cy + 4, 50, eng.rpm > 7600 ? '#e8705c' : '#f3efe4', 'center', 700);
    const lx = 110; speed(lx, 84, 60); text('km/h', lx, 122, 14, dim); g.fillStyle = '#8e3a34'; g.fillRect(lx - 76, 142, 152, 2); clockLine(lx, 166, 'center'); trip(lx, 192);
    const rx = w - 178; temps(rx + 14, 74, 128, '#c96a58'); text(s.autopilot ? 'CRUISE' : 'SPORT', rx + 14, 180, 20, '#e07a68', 'left', 700); badge(w - 32, 34, 19);
  }
}

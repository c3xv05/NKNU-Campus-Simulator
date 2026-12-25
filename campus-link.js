// Campus ↔ drive-route link (user 2026-12-04): each campus gate has an air wall; driving through
// an opened gate enters the drive (drive.html), and reaching the other end drives straight in
// through that campus gate — no teleport. Positions are handed over in route coordinates, so the
// car keeps its place, heading and speed. All routes share one frame (Yanchao gate origin), so one
// offset per campus; it comes from routes/<id>/route.json
// campusLinks (tests/drive-route.mjs checks they match); gate lines are model approximations.
// Heading convention (same as the campus pages): forward = (-sin h, -cos h).

export const DRIVE_HANDOFF = 'nknu-drive-handoff';
export const DRIVE_PROGRESS = 'nknu-drive-progress';
export const CAMPUS_ARRIVAL = 'nknu-campus-arrival';
export const TIME_PREF = 'nknu-time-pref';
export const AUDIO_PREF = 'nknu-audio-pref';
export const WEATHER_PREF = 'nknu-weather-pref';
export const HANDOFF_MAX_AGE = 10 * 60 * 1000;
export const PROGRESS_MAX_AGE = 30 * 60 * 1000;
// Routes between the campuses. User rules: the highway allows cars and the school bus only,
// never scooters; the surface routes (國10下 = default, and 德民新橋, both via 民族路) allow scooters,
// cars and the school bus.
// highway (燕巢 → 和平) and highway-north (和平 → 燕巢) each use real directional OSRM ramps.
export const ROUTES = {
  highway: { file: './routes/highway/route.json', label: '國道路線', short: '國道', allows: ['car', 'bus'], startCampus: 'yanchao', endCampus: 'heping' },
  'highway-north': { file: './routes/highway-north/route.json', label: '國道北上路線', short: '國道北上', allows: ['car', 'bus'], startCampus: 'heping', endCampus: 'yanchao' },
  surface: { file: './routes/surface/route.json', label: '平面道路（德民新橋）', short: '平面道路（德民新橋）', allows: ['car', 'bus', 'scooter'], startCampus: 'yanchao', endCampus: 'heping' },
  // 平面道路「國10下」 (user 2026-12-10): 台22 → 和平路／澄觀路 under the 國10 viaduct → 大中一路 →
  // 民族一路. The default surface route and the autopilot's route; same gate end points as surface.
  'surface-n10': { file: './routes/surface-n10/route.json', label: '平面道路（國10下）', short: '平面道路（國10下）', allows: ['car', 'bus', 'scooter'], startCampus: 'yanchao', endCampus: 'heping' },
};
export const SHUTTLE_SCHEDULE = [
  { id: 'now', label: '立即發車（目前校園時間）', hour: null },
  { id: '0720', label: '07:20 · 晨間第一班（清晨）', hour: 7.33 },
  { id: '0930', label: '09:30 · 上午課間班次（上午）', hour: 9.5 },
  { id: '1215', label: '12:15 · 午間往返班次（正午）', hour: 12.25 },
  { id: '1730', label: '17:30 · 放學尖峰班次（黃昏）', hour: 17.65 },
  { id: '2030', label: '20:30 · 夜間末班校車（夜晚）', hour: 20.5 },
];
export const routeAllows = (route, vehicle) => {
  if (!ROUTES[route]) return false;
  const kind = vehicle === 'scooter' ? 'scooter' : vehicle === 'school-bus' ? 'bus' : 'car';
  return ROUTES[route].allows.includes(kind);
};

export function saveTimePref(mode, hour) {
  try { sessionStorage.setItem(TIME_PREF, JSON.stringify({ mode: mode === 'fixed' ? 'fixed' : 'real', hour: Number(hour) || 14.5 })); } catch {}
}
export function readTimePref() {
  try {
    const v = JSON.parse(sessionStorage.getItem(TIME_PREF) || 'null');
    if (v && (v.mode === 'real' || v.mode === 'fixed')) return v;
  } catch {}
  return null;
}
export function saveAudioPref(enabled, volume = 0.6) {
  try { sessionStorage.setItem(AUDIO_PREF, JSON.stringify({ enabled: !!enabled, volume: Number(volume) })); } catch {}
}
export function readAudioPref() {
  try {
    const v = JSON.parse(sessionStorage.getItem(AUDIO_PREF) || 'null');
    if (v && typeof v.enabled === 'boolean') return v;
  } catch {}
  return null;
}
export function saveWeatherPref(weather) {
  if (!['clear', 'cloudy', 'rain'].includes(weather)) return;
  try { sessionStorage.setItem(WEATHER_PREF, weather); } catch {}
}
export function readWeatherPref() {
  try {
    const v = sessionStorage.getItem(WEATHER_PREF);
    if (v === 'clear' || v === 'cloudy' || v === 'rain') return v;
  } catch {}
  return 'clear';
}
export function formatTripSummary(trip) {
  if (!trip || typeof trip.km !== 'number') return '';
  const m = Math.floor((trip.simSec || 0) / 60), s = Math.round((trip.simSec || 0) % 60);
  const dur = m ? `${m} 分 ${s} 秒` : `${s} 秒`;
  const parts = [`${trip.routeLabel || ''} ${trip.km.toFixed(1)} km`, `模擬 ${dur}`, `極速 ${trip.maxKmh || 0} km/h`];
  if (trip.redRuns > 0) parts.push(`闖紅燈 ${trip.redRuns} 次`);
  else parts.push('零違規');
  return parts.join(' · ');
}

function gate(a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
  const dir = [dx / len, dz / len];
  return { a, b, len, dir, out: [-dir[1], dir[0]] };
}

export const CAMPUSES = {
  // Gate line through both vehicle gates beside the 大門警衛室 (campus.json gate), across the apron.
  yanchao: { label: '燕巢校區', page: './index.html', end: 'start', offset: [-274.74, 524.84], gate: gate([-288, 526.25], [-249, 524.87]), prompt: 30, arriveDepth: 12 },
  // 和平一路側入口: the campus boundary (OSM way 113740778) around the route end.
  heping: { label: '和平校區', page: './heping.html', end: 'end', offset: [8511.08, -17377.57], gate: gate([-143.12, -25.88], [-133.18, 0.30]), prompt: 30, arriveDepth: 5 },
};
export const OTHER = { yanchao: 'heping', heping: 'yanchao' };
export const SHUTTLE_READER_RADIUS = 4.5;
// Heping campus roundabout near main gate (centre and radii: scripts/heping_roundabout.py, asphalt 12.3–19.8 m,
// entering from main gate along [0.924, -0.383]):
// - Left half (左半邊, north-northwest rim): card reader on paved walkway for boarding.
// - Right half (右半邊, south-southeast rim): alighting location on paved walkway.
export const HEPING_SHUTTLE_STOP = {
  roundaboutCenter: [-93.2, -28.01],
  reader: { x: -103.25, z: -47.13, nx: -0.383, nz: -0.924, width: 0.34, depth: 0.3, height: 1.4 },
  alighting: { x: -83.46, z: -9.43, heading: Math.atan2(-0.383, -0.924) },
  alightingSign: { x: -81.79, z: -9.82, nx: 0.383, nz: 0.924 },
};

// Signed distance from the gate line (positive = outside the campus) and position along it (0..1).
export function gateSide(campus, x, z) {
  const g = CAMPUSES[campus].gate, px = x - g.a[0], pz = z - g.a[1];
  return { out: px * g.out[0] + pz * g.out[1], along: (px * g.dir[0] + pz * g.dir[1]) / g.len };
}
export function withinGate(campus, x, z, margin = 0.05) {
  const { along } = gateSide(campus, x, z);
  return along > -margin && along < 1 + margin;
}
function routeOffset(campus, routeId) {
  return ROUTES[routeId]?.offsets?.[campus] || CAMPUSES[campus].offset;
}
export function toRoute(campus, x, z, routeId = null) { const o = routeOffset(campus, routeId); return [x - o[0], z - o[1]]; }
export function toCampus(campus, x, z, routeId = null) { const o = routeOffset(campus, routeId); return [x + o[0], z + o[1]]; }

export function readFresh(key) {
  try {
    const v = JSON.parse(sessionStorage.getItem(key) || 'null');
    if (v && Date.now() - (v.at || 0) < HANDOFF_MAX_AGE) return v;
  } catch {}
  return null;
}

// Leave `campus` through its gate on `route`: vehicle pose in campus coordinates → drive.html.
// When leaving Heping on the highway, automatically selects the real northbound route ('highway-north').
export function departCampus(campus, route, { vehicle, color, x, z, heading, speed, passenger = false, scheduleLabel = null }) {
  const actualRoute = (campus === 'heping' && route === 'highway') ? 'highway-north' : route;
  if (!routeAllows(actualRoute, vehicle)) return false;
  const pos = (x != null && z != null) ? toRoute(campus, x, z, actualRoute) : null;
  sessionStorage.removeItem(CAMPUS_ARRIVAL);
  sessionStorage.removeItem(DRIVE_PROGRESS);
  sessionStorage.setItem(DRIVE_HANDOFF, JSON.stringify({ route: actualRoute, vehicle, color, from: campus, pos, heading, speed, passenger: !!passenger, scheduleLabel, at: Date.now() }));
  location.href = './drive.html?route=' + actualRoute + (passenger ? '&passenger=1' : '');
  return true;
}

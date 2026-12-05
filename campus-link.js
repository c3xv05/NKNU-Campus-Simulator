// Campus ↔ drive-route link (user 2026-12-04): each campus gate has an air wall; driving through
// an opened gate enters the drive (drive.html), and reaching the other end drives straight in
// through that campus gate — no teleport. Positions are handed over in route coordinates, so the
// car keeps its place, heading and speed. Offsets come from routes/highway/route.json
// campusLinks (tests/drive-route.mjs checks they match); gate lines are model approximations.
// Heading convention (same as the campus pages): forward = (-sin h, -cos h).

export const DRIVE_HANDOFF = 'nknu-drive-handoff';
export const CAMPUS_ARRIVAL = 'nknu-campus-arrival';
export const HANDOFF_MAX_AGE = 10 * 60 * 1000;
// Routes between the campuses. User rules: the highway allows cars (and the future school bus)
// only, never scooters; the surface route (via 民族路) allows scooters and cars. Both routes start
// and end on the same gate points, so one campus offset serves both (tests/drive-route.mjs).
export const ROUTES = {
  highway: { file: './routes/highway/route.json', label: '國道路線', short: '國道', allows: ['car', 'bus'] },
  surface: { file: './routes/surface/route.json', label: '平面道路（民族路）', short: '平面道路', allows: ['car', 'scooter'] },
};
export const routeAllows = (route, vehicle) => !!ROUTES[route] && ROUTES[route].allows.includes(vehicle === 'scooter' ? 'scooter' : 'car');

function gate(a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
  const dir = [dx / len, dz / len];
  return { a, b, len, dir, out: [-dir[1], dir[0]] };
}

export const CAMPUSES = {
  // Gate line through both vehicle gates beside the 大門警衛室 (campus.json gate), across the apron.
  yanchao: { label: '燕巢校區', page: './index.html', end: 'start', offset: [-275.36, 525.84], gate: gate([-288, 526.25], [-249, 524.87]), prompt: 30, arriveDepth: 12 },
  // 和平一路側入口: the campus boundary (OSM way 113740778) around the route end.
  heping: { label: '和平校區', page: './heping.html', end: 'end', offset: [8510.47, -17376.57], gate: gate([-143.12, -25.88], [-133.18, 0.30]), prompt: 30, arriveDepth: 5 },
};
export const OTHER = { yanchao: 'heping', heping: 'yanchao' };

// Signed distance from the gate line (positive = outside the campus) and position along it (0..1).
export function gateSide(campus, x, z) {
  const g = CAMPUSES[campus].gate, px = x - g.a[0], pz = z - g.a[1];
  return { out: px * g.out[0] + pz * g.out[1], along: (px * g.dir[0] + pz * g.dir[1]) / g.len };
}
export function withinGate(campus, x, z, margin = 0.05) {
  const { along } = gateSide(campus, x, z);
  return along > -margin && along < 1 + margin;
}
export function toRoute(campus, x, z) { const o = CAMPUSES[campus].offset; return [x - o[0], z - o[1]]; }
export function toCampus(campus, x, z) { const o = CAMPUSES[campus].offset; return [x + o[0], z + o[1]]; }

export function readFresh(key) {
  try {
    const v = JSON.parse(sessionStorage.getItem(key) || 'null');
    if (v && Date.now() - (v.at || 0) < HANDOFF_MAX_AGE) return v;
  } catch {}
  return null;
}

// Leave `campus` through its gate on `route`: vehicle pose in campus coordinates → drive.html.
// vehicle is a garage model id, or 'scooter' (surface route only).
export function departCampus(campus, route, { vehicle, color, x, z, heading, speed }) {
  if (!routeAllows(route, vehicle)) return false;
  const [rx, rz] = toRoute(campus, x, z);
  sessionStorage.removeItem(CAMPUS_ARRIVAL);
  sessionStorage.setItem(DRIVE_HANDOFF, JSON.stringify({ route, vehicle, color, from: campus, pos: [rx, rz], heading, speed, at: Date.now() }));
  location.href = './drive.html?route=' + route;
  return true;
}

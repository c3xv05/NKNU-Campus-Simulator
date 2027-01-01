// Drive road network (drive.html): every route (routes/<id>/route.json) and every OSM interchange
// ramp / mainline (routes/interchanges.json) is one road of a single world in the common drive frame.
// Roads have a fixed priority (ROUTE_ORDER, then the interchange strips). Where a lower-priority road
// runs on a higher-priority one (same carriageway, same level) its stretch is "shadowed": the higher
// one draws it, with its junctions, signals and scenery. Scenery beside the roads is owned by the
// nearest route, so it is generated once. The car drives one road at a time and moves to another one
// where it leaves its own road onto it (drive.js): this is how a driver leaves the freeway at an
// interchange onto a surface road and back. Junction legs, lanes and heights stay MODEL APPROXIMATIONS.

import { createRoute, islandHalf, laneOffsets } from './drive-world.js';

// a junction shared by two crossing routes: green 32 s, yellow 3 s, red 35 s (green never overlaps)
const CROSS_SPLIT = [32, 3, 35];

export const ROUTE_ORDER = ['highway', 'highway-north', 'surface-n10', 'surface'];
const FREEWAY_REF = { 中山高速公路: '國道1號', 高雄支線: '國道10號' };

// route.json-like data for one interchange strip (one-way OSM motorway_link / motorway chain).
function stripRouteData(src, step) {
  const n = src.x.length, main = src.kind === 'mainline', conn = src.kind === 'connector', bypass = src.kind === 'bypass';
  // a connector (user 2026-12-20) is a surface street from a ramp end to a route: one lane, no rails;
  // a bypass (user 2026-12-21) is the other direction of a route where its real road leaves ours
  const name = main || conn || bypass ? src.name || '連絡道路' : `${src.interchange.replace(/交流道$/, '')}匝道${src.destination ? '（往' + src.destination + '）' : ''}`;
  return {
    id: 'ix:' + src.id, step,
    names: [{ name, ref: main ? FREEWAY_REF[src.name] || '' : '', kind: 'ramp', limit: main ? 100 : conn ? 40 : 50, road: main ? 'freeway' : conn || bypass ? 'urban' : 'ramp' }],
    samples: { x: src.x, z: src.z, y: src.y, groundY: src.groundY, lanes: new Array(n).fill(src.lanes), name: new Array(n).fill(0), env: new Array(n).fill(0) },
    junctions: [], signs: [], northSigns: [], ghosts: [], landmarks: [], scooterPaths: [], sections: [{ s: 0, name: 0 }],
  };
}

// Acceleration lanes as they are on the NLSC 2024 orthophoto (user 2026-12-22: longer merges, the photo
// decides). tip = end of the gore chevrons, solid = end of the solid line, end = end of the 穿越虛線
// (drive frame). wall = [m along from tip, m from the freeway's edge line to the parapet].
export const ACCEL_LANES = {
  '155021906-759519562': { route: 'highway', tip: [-4724.7, 9611.8], solid: [-4729.2, 9644.6], end: [-4765.3, 9843.4],
    wall: [[-40, 5.6], [0, 5.0], [33, 4.6], [95, 3.6], [165, 3.0]] },
  '155021908-275625586': { route: 'highway-north', tip: [-4498.5, 8012.2], solid: [-4502.5, 7948.3], end: [-4514.1, 7805.6],
    wall: [[-31, 5.6], [0, 5.3], [64, 4.6], [107, 4.0], [152, 3.5], [207, 3.0]] },
};
// Deceleration lanes of the 仁武 exits, read the same way (user 2026-12-25): start = where the dashes begin,
// solid = where they turn into the solid line, tip = start of the chevrons. wall = [m along from solid, m
// from the freeway's edge line to the parapet].
export const DECEL_LANES = {
  '155021905-1674673219': { route: 'highway', start: [-4535, 7831.6], solid: [-4526.2, 7949.9], tip: [-4525.4, 7962.8],
    wall: [[-119, 3.0], [-77, 4.4], [-47, 4.9], [-17, 5.7], [13, 6.3], [43, 6.8]] },
  '155021904-1674673207': { route: 'highway-north', start: [-4744.4, 9848.2], solid: [-4712.2, 9680.8], tip: [-4709.5, 9666],
    wall: [[-170, 3.0], [-110, 3.0], [-80, 3.5], [-50, 4.5], [-10, 5.0], [30, 5.7], [120, 6.8]] },
};
const ACCEL_OUT = 64;   // m from the end of the dashes to the middle of the freeway's outer lane

// Where a ramp of our own route joins the freeway (user 2026-12-23, 鼎金 first): lanes and lengths read on
// the NLSC orthophoto. The ramp lies beside the freeway's lanes, never on them: `host` keeps the inner lanes,
// the ramp's `ramp` lanes follow outside, and `down` (the freeway after the OSM node) has them all, plus
// `aux` lanes that end between `taper` and `end`. tip = end of the chevrons, solid = end of the solid line
// (from there a car may change lanes). shift = metres the ramp gives way to the right before the tip.
export const LANE_MERGES = [
  { route: 'highway', host: '28526273-313349652', down: '432348268-493930800', ramp: 2, aux: 0, tip: [-7671.9, 12792.8], solid: [-7662.5, 12860.1] },
  { route: 'highway-north', host: '625705854-453417943', down: '564730370-453417937', ramp: 2, aux: 1, tip: [-7415.4, 11777.2], solid: [-7383.3, 11760.9], taper: [-7283.1, 11702.6], end: [-7224.1, 11668.8] },
  { route: 'highway', host: '397131196-1674673371', down: null, ramp: 1, aux: 1, shift: 2, tip: [-3747.2, 3083.3], solid: [-3789.3, 3131.4], taper: [-3843.5, 3195.6], end: [-3900.7, 3262.5] },
];
// Lanes of a freeway strip where the OSM line is not their middle: [m along, left line, right line, lanes, left edge of the paving].
const HOST_LANES = {
  '28526273-313349652': [[60, -3.6, 3.6, 2, -5.2], [140, -7.2, 3.6, 3, -8.8], [1050, -7.2, 3.6, 3, -8.8], [1350, -9, 1.8, 3, -10.6], [1622, -9, 1.8, 3, -10.6]],
  // northbound 國1 past the exit to 國10: three lanes go on beside the ramp's two
  '625705856-493930831': [[380, -7.2, 3.6, 3, -8.8], [900, -7.2, 3.6, 3, -8.8], [980, -7.2, 7.2, 4, -8.8]],
  // 國10 and 國1 past the exits our route takes (LANE_EXITS rows below): the lanes that go on
  '740876920-1674673202': [[3108, -5.4, 5.4, 3, -7], [3112, -5.4, 1.8, 2, -7], [3236, -5.4, 1.8, 2, -7]],
  '625705853-1090437686': [[0, -5.4, 1.8, 2, -7], [430, -5.4, 1.8, 2, -7], [500, -5.4, 5.4, 3, -7]],
  '532763833-2222785428': [[680, -7.2, 7.2, 4, -8.8], [684, -7.2, 3.6, 3, -8.8], [820, -7.2, 3.6, 3, -8.8]],
  '625705850-2222785396': [[0, -7.2, 3.6, 3, -8.8], [120, -3.6, 7.2, 3, -5.2], [1690, -3.6, 7.2, 3, -5.2], [1752, -7.2, 7.2, 4, -8.8]],
  '625705854-453417943': [[60, -5.4, 5.4, 3, -7], [120, -2.3, 4.9, 2, -7], [180, -2.3, 4.9, 2, -7], [322, -5.4, 1.8, 2, -7]],
};
// Two ramps that run on side by side (same orthophoto): `strip` becomes the right-hand lane of the route's ramp.
const RAMP_PAIRS = [{ route: 'highway', strip: '40667632-453417955', solidTo: [-7696.2, 12618.5] }];

// Exits whose lane is a lane of the freeway itself (same orthophoto, user 2026-12-25). 高雄交流道: the fifth
// lane of 國1 goes on as the left lane of the two-lane ramp, whose right lane opens between `open` and `full`.
// 燕巢交流道: our own route leaves 國10 (drawn by `host`) in a fourth lane that opens there. solid = end of
// the dashes: from there the lanes are apart. dash = end of the dashes between the ramp's two lanes.
export const LANE_EXITS = {
  kaohsiung: { route: 'highway', ramp: '532763832-2222785428', lanes: 5, open: [-6924.2, 15320.1], full: [-6920.4, 15357.7], solid: [-6919.2, 15370.6], dash: [-6917.2, 15392.4] },
  yanchao: { route: 'highway-north', host: '277513832-1674673293', open: [-3867.8, 3237.8], full: [-3836.6, 3201.9], solid: [-3776.9, 3148.9] },
};

// The two freeway-to-freeway / city exits of our route (same orthophoto, user 2026-12-25): the right lane of the
// freeway is the exit's long before it leaves (short dashes from `dash`), a second one opens beside it between
// `open` and `full`, and from `solid` on the two are the ramp. hosts = the strips that carry the `main` lanes
// on, from `take`. follow = strips on the same ramp, which take its height past the nose.
export const TWO_LANE_EXITS = [
  { route: 'highway', main: 2, hosts: ['740876920-1674673202', '625705853-1090437686'], dash: [-6564.6, 11322.6], open: [-7133.2, 11616.3], full: [-7173.3, 11634.5], solid: [-7266.6, 11670.2],
    take: [-7133.2, 11616.3], follow: ['93838305-1090437686', '93838299-1090437786', '625705852-1090437786'] },
  { route: 'highway', main: 3, hosts: ['532763833-2222785428', '625705850-2222785396'], dash: [-6900.9, 15372.8], open: [-6955.4, 16575.5], full: [-6961.0, 16623.2], solid: [-6973.4, 16730.5], take: [-6886.0, 16016.1], follow: [] },
];

// Road extents at a frame (whole carriageway, both directions).
const extent = f => [f.left, f.outer];

const smooth01 = t => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };
const RAMP_SHOULDER = 1.6, RAMP_LANE = 3.6;

// Lane positions of LANE_MERGES / HOST_LANES / RAMP_PAIRS; returns what drawLaneMerges needs.
function applyLaneMerges(roads) {
  const strip = id => roads.find(r => r.id === 'ix:' + id), out = [];
  for (const [id, rows] of Object.entries(HOST_LANES)) {
    const H = strip(id); if (!H) continue;
    H.noSeam = true;   // the lanes are placed: no taper at its ends
    for (let i = 0; i < H.n; i++) {
      const s = H.s[i]; if (s < rows[0][0]) continue;
      let k = 0; while (k < rows.length - 2 && s > rows[k + 1][0]) k++;
      const p = rows[k], q = rows[k + 1], t = Math.max(0, Math.min(1, (s - p[0]) / (q[0] - p[0]))), mix = j => p[j] + (q[j] - p[j]) * t;
      H.cs.ownA[i] = mix(1); H.cs.ownB[i] = mix(2); H.lanes[i] = t < 0.5 ? p[3] : q[3];
      H.cs.laneW[i] = p[3] === q[3] ? (mix(2) - mix(1)) / p[3] : RAMP_LANE;
      H.cs.left[i] = mix(4); H.cs.outer[i] = H.cs.ownB[i] + RAMP_SHOULDER;
    }
  }
  // lateral position of road Q's values in road R's u at sample i
  const beside = (Q, R, i, hint) => { const p = Q.project(R.x[i], R.z[i], hint), f = Q.frame(Math.max(0, Math.min(Q.length, p.s))); return { s: p.s, A: f.ownA - p.u, B: f.ownB - p.u, L: f.left - p.u, O: f.outer - p.u, y: f.y, n: Math.round(f.lanes) }; };
  for (const m of RAMP_PAIRS) {
    const R = roads.find(r => r.id === m.route), S = strip(m.strip); if (!R || !S) continue;
    const cs = R.cs, iS = R.indexAt(R.project(S.x[S.n - 1], S.z[S.n - 1], null).s), iTo = R.indexAt(R.project(...m.solidTo, null).s);
    let iNose = 0, iAdj = 0; const SA = new Float32Array(R.n);
    for (let i = iS - 40; i <= iS; i++) {
      const q = beside(S, R, i, null); SA[i] = q.A;
      if (!iNose && q.L <= cs.outer[i]) iNose = i;
      if (!iAdj && q.A <= cs.ownB[i]) iAdj = i;
    }
    if (!iAdj) continue;
    const b0 = cs.ownB[iAdj];
    for (let i = iAdj; i <= iTo + 40 && i < R.n; i++) {
      const w = smooth01((i - iAdj) / 15), sB = i <= iS ? beside(S, R, i, null).B : 0;
      cs.ownA[i] += (-RAMP_LANE - cs.ownA[i]) * w; cs.ownB[i] = Math.max(RAMP_LANE, sB);
      cs.left[i] = cs.ownA[i] - RAMP_SHOULDER; cs.outer[i] = cs.ownB[i] + RAMP_SHOULDER;
      cs.laneW[i] = (cs.ownB[i] - cs.ownA[i]) / 2; R.lanes[i] = 2; R.flags.sec[i] = 1;
    }
    for (let i = iNose; i < iAdj; i++) SA[i] = Math.max(SA[i], cs.ownB[i]);
    SA[iAdj] = b0;
    R.flags.cut[iAdj - 1] = 1; S.noSeam = true;
    (R.goreFills ||= []).push({ i0: iNose, i1: iAdj, L: i => i >= iAdj ? b0 : cs.ownB[i], R: i => SA[i] });
    (R.solidLanes ||= []).push({ k: 1, s0: R.s[iAdj], s1: R.s[iTo] });
  }
  for (const m of LANE_MERGES) {
    const R = roads.find(r => r.id === m.route), H = strip(m.host), D = m.down && strip(m.down); if (!R || !H || (m.down && !D)) continue;
    const cs = R.cs, at = xz => R.indexAt(R.project(...xz, null).s), iTip = at(m.tip), iSolid = at(m.solid);
    const iNode = R.indexAt(R.project(H.x[H.n - 1], H.z[H.n - 1], null).s) + 1;   // first sample past the end of the host
    const iTaper = m.taper ? at(m.taper) : iNode, iEnd = m.end ? at(m.end) : iNode;
    // from iOut the route's own freeway section takes over, by iBase
    const iOut = !D ? iNode - 8 : m.aux ? iEnd + 6 : iNode + 31, iBase = !D ? iNode - 2 : m.aux ? iOut + 10 : iOut + 29;
    const iA = iTip - 40, N = Math.max(iBase, iEnd) + 2, base = {};
    for (const k of ['ownA', 'ownB', 'left', 'outer', 'laneW', 'opp', 'median']) base[k] = Float32Array.from(cs[k]);
    const h = [], w = m.ramp * RAMP_LANE;
    for (let i = iA; i <= N; i++) h[i] = beside(D && i >= iNode ? D : H, R, i, null);
    const raw = i => Math.max(-w / 2 + (m.shift || 0) * smooth01((i - iTip + 20) / 20), h[i].B);
    const own = [];
    for (let i = iA; i < iNode; i++) { let sum = 0, c = 0; for (let k = -3; k <= 3; k++) { const j = Math.max(iA, Math.min(iNode - 1, i + k)); if (Math.abs(j - i) <= Math.min(i - iA, iNode - 1 - i, 3)) { sum += raw(j); c++; } } own[i] = Math.max(sum / c, h[i].B); }
    const aux = i => m.aux ? RAMP_LANE * (1 - smooth01((i - iTaper) / Math.max(1, iEnd - iTaper))) : 0;
    let iOpp = iSolid; while (iOpp < iOut && (h[iOpp].A < 0 || base.opp[iOpp] < 0.98)) iOpp++;
    for (let i = iA; i <= N; i++) {
      let A, B, n, lw = RAMP_LANE, sh = RAMP_SHOULDER;
      if (i < iSolid) { A = own[i]; B = A + w; n = m.ramp; }
      else {
        const a = aux(i), g = smooth01((i - iOut) / (iBase - iOut)), nH = h[i].n;
        lw = (h[i].B - h[i].A) / nH;
        A = h[i].A; B = h[i].B; n = nH;
        if (D && i < iNode) { B = own[i] + w; n += m.ramp; }   // the freeway's lanes and ours, side by side
        if (g > 0) { A += (base.ownA[i] - A) * g; lw += ((D && !m.aux ? 3.75 : (base.ownB[i] - base.ownA[i]) / nH) - lw) * g; B = A + n * lw; sh += (base.outer[i] - base.ownB[i] - sh) * g; }
        if (!D || i >= iNode) { B += a; if (a > 2.2) n++; }
      }
      cs.ownA[i] = A; cs.ownB[i] = B; cs.laneW[i] = lw; R.lanes[i] = n; cs.outer[i] = B + sh;
      if (i < iOpp) { cs.opp[i] = 0; cs.median[i] = 0; cs.left[i] = A - RAMP_SHOULDER; } else cs.left[i] = i > iBase ? base.left[i] : Math.min(base.left[i], -cs.outer[i]);
      R.flags.sec[i] = 1;
    }
    R.flags.cut[iSolid - 1] = 1;
    for (let i = iSolid; i < iSolid + 25; i++) R.flags.grow[i] = 1;
    // the ramp comes level with the freeway where their paving meets
    let iNose = iA; while (iNose < iTip && h[iNose].O < own[iNose] - RAMP_SHOULDER) iNose++;
    const level = [];
    for (let i = iNose - 30; i <= iBase; i++) {
      const q = i < iA ? beside(H, R, i, null) : h[i], k = i < iNose ? smooth01((i - iNose + 30) / 30) : smooth01((iBase - i) / 6);
      level.push([i, D && i >= iNode ? D : H, q.s, k, R.y[i]]); R.y[i] += (q.y - R.y[i]) * k;
    }
    if (D) D.noSeam = true;
    for (const g of [...(H.gores || [])]) if (g.ramp === R) H.gores.splice(H.gores.indexOf(g), 1);   // (the older, shorter marking)
    let iT = iNose; while (iT < iSolid && own[iT] - h[iT].B > 0.05) iT++;
    (R.goreFills ||= []).push({ i0: iNose, i1: iT, L: i => h[i].B + 0.1, R: i => (i < iNode ? own[i] : h[i].B) - 0.1 });
    const sOn = (Q, i) => Q.project(R.x[i], R.z[i], null).s;
    (H.accelDashes ||= []).push({ s0: sOn(H, iSolid), s1: H.length + 1, side: 1 });
    if (D && m.aux) (D.accelDashes ||= []).push({ s0: 0, s1: sOn(D, iEnd), side: 1 });
    if (!D) (R.accelDashes ||= []).push({ s0: R.s[iNode], s1: R.s[iEnd], side: 1, u: i => cs.ownA[i] + H.lanes[H.n - 1] * cs.laneW[i] });
    out.push({ m, R, H, D, h, level, own, iA, iNode, iNose, iTip: iT, iSolid, iEnd, iLast: !D ? iNode - 1 : m.aux ? iOut + 6 : iNode });
  }
  return out;
}

// The ramp is drawn from the freeway's paving outward; where the freeway holds all of it, not at all.
function drawLaneMerges(list) {
  for (const { R, H, D, h, own, level, iA, iNode, iLast } of list) {
    const f = R.flags, cs = R.cs;
    for (const [i, Q, s, k, y0] of level) R.y[i] = y0 + (Q.frame(Math.max(0, Math.min(Q.length, s))).y - y0) * k;   // (the strips' heights are final now)
    if (D) for (let i = 0; i < 3; i++) {   // the freeway goes on at its full width from the node
      D.flags.skipSurface[i] = 0; D.drawLeft[i] = D.cs.left[i]; D.drawOuter[i] = D.cs.outer[i]; D.trimL[i] = D.trimR[i] = 0;
    }
    for (let i = iA; i <= iLast; i++) {
      const Q = D && i >= iNode ? D : H, e = h[i].O, o = cs.outer[i], left = (i < iNode && own[i] !== undefined ? own[i] : h[i].B) - RAMP_SHOULDER;
      if (R.noOppDraw) R.noOppDraw[i] = 1;
      R.trimR[i] = 0; f.noRailR[i] = 0;
      if (o <= e + 0.12) { f.skipSurface[i] = 1; R.trimL[i] = 1; R.drawLeft[i] = e - 0.2; R.drawOuter[i] = e; f.noRailL[i] = f.noRailR[i] = 1; continue; }
      f.skipSurface[i] = 0; R.drawOuter[i] = o;
      if (left < e + 0.3) {
        R.drawLeft[i] = e - 0.2; R.trimL[i] = 1; f.noRailL[i] = 1;
        const k = Q.indexAt(Math.max(0, Math.min(Q.length, h[i].s)));
        for (let j = Math.max(0, k - 2); j <= Math.min(Q.n - 1, k + 2); j++) Q.flags.noRailR[j] = 1;
      } else { R.drawLeft[i] = left; R.trimL[i] = 0; }
    }
    if (!D) {   // our own road takes the whole freeway over from here: one sample of overlap, no gap
      R.drawLeft[iLast] = cs.left[iLast]; R.drawOuter[iLast] = cs.outer[iLast]; f.skipSurface[iLast] = 0; R.trimL[iLast] = 0;
    }
    if (D) {   // past the node the ramp's paving keeps the line of the freeway before it for one sample
      R.drawLeft[iNode] = own[iNode - 1] + (own[iNode - 1] - own[iNode - 2]) + RAMP_SHOULDER - 0.2;
      R.drawOuter[iNode] = Math.max(cs.outer[iNode], h[iNode].O);
    }
  }
}

function applyLaneExits(roads) {
  const strip = id => roads.find(r => r.id === 'ix:' + id), out = {};
  { const m = LANE_EXITS.kaohsiung, R = roads.find(r => r.id === m.route), K = strip(m.ramp);
    if (R && K) {
      const cs = R.cs, at = xz => R.indexAt(R.project(...xz, null).s), iSolid = at(m.solid), i5 = iSolid - 50, B5 = cs.ownA[i5] + m.lanes * cs.laneW[i5];
      R.splitOpp();   // (the other direction keeps its lanes)
      let i0 = iSolid; while (i0 > i5 && Math.round(R.lanes[i0 - 1] * 100) < m.lanes * 100) i0--;
      const o5 = cs.outer[i0 - 1] - cs.ownB[i0 - 1];
      for (let i = i0 - 1; i < iSolid; i++) { R.lanes[i] = m.lanes; cs.ownB[i] = B5; cs.outer[i] = B5 + o5; }
      for (let i = iSolid; R.lanes[i] > m.lanes - 0.99; i++) { R.lanes[i] = m.lanes - 1; cs.ownB[i] = B5 - cs.laneW[i]; }
      for (let i = iSolid; i < iSolid + 40; i++) cs.outer[i] += (B5 + o5 - cs.outer[i]) * (1 - smooth01((i - iSolid - 12) / 28));   // paved on under the chevrons
      R.flags.cut[iSolid - 1] = 1;
      // the ramp's left lane lies on the fifth lane, its right lane opens beside it
      const at2 = xz => K.project(...xz, null).s, sOpen = at2(m.open), sFull = at2(m.full), sSolid = at2(m.solid), kc = K.cs, w = 2 * RAMP_LANE;
      const raw = i => { const p = R.project(K.x[i], K.z[i], null); return B5 - R.cs.laneW[iSolid] - p.u; }, line = [];   // the freeway's new edge line in the ramp's u
      for (let i = 0; i < K.n && K.s[i] < sSolid + 130; i++) {
        const e = raw(i), A = Math.max(-w / 2, e), g = smooth01((K.s[i] - sOpen) / (sFull - sOpen));
        line[i] = e;
        kc.ownA[i] = A; kc.ownB[i] = A + w; kc.left[i] = A - RAMP_SHOULDER; kc.outer[i] = A + RAMP_LANE + 3 * (1 - g) + (RAMP_LANE + RAMP_SHOULDER) * g; kc.laneW[i] = RAMP_LANE; K.lanes[i] = 2;
        kc.ownB[i] = Math.min(kc.ownB[i], kc.outer[i] - 0.4);
      }
      K.noSeam = true;
      let a = 0; while (a < line.length - 1 && (kc.ownA[a] - line[a] < 0.05 || K.s[a] < sSolid + 32)) a++;   // (chevrons 32 m on)
      let b = a; while (b < line.length - 1 && kc.ownA[b] - line[b] < 5) b++;
      (K.goreFills ||= []).push({ i0: a, i1: b, L: i => line[i] + 0.1, R: i => kc.ownA[i] - 0.1 });
      const sR = xz => R.project(...xz, null).s;
      (R.accelDashes ||= []).push({ s0: sR(m.open), s1: sR(m.solid), side: 1 });
      (R.accelDashes ||= []).push({ s0: sR(m.solid), s1: sR(m.dash), side: 1, u: () => B5 + 0.1 });
      (R.laneExits ||= []).push({ s: (R.s[iSolid - 1] + R.s[iSolid]) / 2, road: K, from: m.lanes - 1, to: 9, uMin: B5 - cs.laneW[iSolid] });
      out.kaohsiung = { R, K, iSolid };
    } }
  { const m = LANE_EXITS.yanchao, R = roads.find(r => r.id === m.route), H = strip(m.host);
    if (R && H) {
      const cs = R.cs, f = R.flags, at = xz => R.indexAt(R.project(...xz, null).s), iOpen = at(m.open), iFull = at(m.full), iSolid = at(m.solid);
      const iA = R.indexAt(R.project(H.x[0], H.z[0], null).s) + 1, base = {}, h = [];
      for (const k of ['ownA', 'ownB', 'left', 'outer', 'laneW', 'opp']) base[k] = Float32Array.from(cs[k]);
      const beside = i => { const p = H.project(R.x[i], R.z[i], null), q = H.frame(p.s); return { s: p.s, A: q.ownA - p.u, B: q.ownB - p.u, L: q.left - p.u, O: q.outer - p.u, n: Math.round(q.lanes) }; };
      let iEnd = iSolid; for (; iEnd < R.n - 2; iEnd++) { h[iEnd] = beside(iEnd); if (h[iEnd].O < -RAMP_LANE / 2 - RAMP_SHOULDER - 4) break; }
      for (let i = iA; i < iSolid; i++) h[i] = beside(i);
      const own = [];
      for (let i = iSolid; i <= iEnd; i++) own[i] = Math.max(-RAMP_LANE / 2, h[i].B);
      const u0 = 1.6;
      for (let i = iA; i <= iEnd; i++) {
        const q = h[i], g = smooth01((i - iA) / 8);
        if (i < iSolid) {
          const a = RAMP_LANE * smooth01((i - iOpen) / (iFull - iOpen));
          cs.ownA[i] = base.ownA[iA - 1] + (q.A - base.ownA[iA - 1]) * g; cs.laneW[i] = base.laneW[iA - 1] + ((q.B - q.A) / q.n - base.laneW[iA - 1]) * g;
          cs.ownB[i] = cs.ownA[i] + q.n * cs.laneW[i] + a; R.lanes[i] = q.n + (a > 2.2 ? 1 : 0);
          cs.outer[i] = cs.ownB[i] + RAMP_SHOULDER + (base.outer[iA - 1] - base.ownB[iA - 1] - RAMP_SHOULDER) * (1 - smooth01((i - iA) / (iFull - iA)));
          f.exitIn[i] = 1; f.noEdgeR[i] = +(i < iOpen + 4);   // (one edge line until the lane opens)
        } else { cs.ownA[i] = own[i]; cs.ownB[i] = own[i] + RAMP_LANE; cs.laneW[i] = RAMP_LANE; R.lanes[i] = 1; cs.outer[i] = cs.ownB[i] + RAMP_SHOULDER; }
        if (q.A < u0 - 0.2 || base.opp[i] < 0.98) { cs.opp[i] = 0; cs.median[i] = 0; }
        // the driving limit closes in from the median side as the ramp leaves
        if (cs.opp[i] < 0.5) cs.left[i] = i < iSolid ? q.A - RAMP_SHOULDER : q.A + (own[i] - q.A) * smooth01((i - iSolid) / Math.max(1, iEnd - iSolid)) - RAMP_SHOULDER;
      }
      for (let i = iOpen - 112; i < iA; i++) f.exitIn[i] = 1;   // our traffic and the autopilot keep right from here
      f.cut[iSolid - 1] = 1;
      let iNose = iSolid; while (iNose < iEnd && h[iNose].O > own[iNose] - RAMP_SHOULDER) iNose++;
      const level = [];
      for (let i = iA; i < iNose + 30; i++) { const q = h[i] || beside(i); level.push([i, q.s, i < iNose ? 1 : 1 - smooth01((i - iNose) / 30), R.y[i]]); }
      let a = iSolid; while (a < iNose && own[a] - h[a].B < 0.05) a++;
      (R.goreFills ||= []).push({ i0: a, i1: iNose, L: i => (h[i] || h[iEnd]).B + 0.1, R: i => own[Math.min(i, iEnd)] - 0.1 });
      const sH = xz => H.project(...xz, null).s;
      (H.accelDashes ||= []).push({ s0: sH(m.open), s1: sH(m.solid), side: 1 });
      (R.laneExits ||= []).push({ s: (R.s[iSolid - 1] + R.s[iSolid]) / 2, road: H, from: 0, to: h[iSolid - 1].n - 1, uMax: own[iSolid], main: h[iSolid - 1].n });
      for (const g of [...(H.gores || [])]) if (g.ramp === R) H.gores.splice(H.gores.indexOf(g), 1);
      out.yanchao = { R, H, h, own, level, iA, iSolid, iNose, iEnd };
    } }
  // the right lane is the exit's already, a second one opens beside it (鼎金 國10 → 國1, 國1 → 中正一路)
  out.two = [];
  for (const m of TWO_LANE_EXITS) {
    const R = roads.find(r => r.id === m.route), H = m.hosts.map(strip); if (!R || H.some(q => !q)) continue;
    const cs = R.cs, f = R.flags, at = xz => R.indexAt(R.project(...xz, null).s), iDash = at(m.dash), iOpen = at(m.open), iFull = at(m.full), iSolid = at(m.solid);
    R.splitOpp();
    const base = {}, h = [], own = [], nX = m.main + 1;
    for (const k of ['ownA', 'ownB', 'left', 'outer', 'laneW', 'opp']) base[k] = Float32Array.from(cs[k]);
    const beside = i => {
      let Q, p; for (Q of H) { p = Q.project(R.x[i], R.z[i], null); if (p.s <= Q.length) break; }
      const q = Q.frame(Math.max(0, Math.min(Q.length, p.s))); return { Q, s: p.s, A: q.ownA - p.u, B: q.ownB - p.u, L: q.left - p.u, O: q.outer - p.u };
    };
    // where the strips begin to draw the freeway
    const iA = at(m.take), PRE = 12;
    const w = 2 * RAMP_LANE, iLand = iSolid + 48, iFade = (() => { let i = iA; while (i > iDash && R.lanes[i - 1] < nX) i--; return i; })(), iRef = Math.min(iA, iOpen, iFade) - PRE;
    const lw0 = base.laneW[iRef], sh0 = base.outer[iRef] - base.ownB[iRef], A0 = base.ownA[iRef];
    const open = i => RAMP_LANE * smooth01((i - iOpen) / (iFull - iOpen));
    let iEnd = iSolid;
    for (; iEnd < R.n - 2; iEnd++) { h[iEnd] = beside(iEnd); if (iEnd >= iLand && h[iEnd].O < -w / 2 - RAMP_SHOULDER - 4) break; }
    for (let i = iA - PRE; i < iSolid; i++) h[i] = beside(i);
    for (let i = iSolid; i <= iEnd; i++) own[i] = Math.max(h[i].B, h[i].B + (-w / 2 - h[i].B) * smooth01((i - iSolid - 6) / 42));
    for (let i = iRef; i <= iEnd; i++) {
      if (i < iSolid) {
        const g = smooth01((i - iA + PRE) / PRE), a = open(i), q = h[i];   // (our own lines close in on the strip's before it takes over)
        cs.ownA[i] = A0 + (g ? (q.A - A0) * g : 0); cs.laneW[i] = lw0 + (g ? ((q.B - q.A) / m.main - lw0) * g : 0);
        cs.ownB[i] = cs.ownA[i] + nX * cs.laneW[i] + a; R.lanes[i] = nX + (a > 2.2 ? 1 : 0);
        cs.outer[i] = cs.ownB[i] + sh0 + (RAMP_SHOULDER - sh0) * smooth01((i - iA) / 25);
        if (i >= iA) { cs.opp[i] = 0; cs.median[i] = 0; cs.left[i] = q.A - RAMP_SHOULDER; }
      } else {
        cs.ownA[i] = own[i]; cs.ownB[i] = own[i] + w; cs.laneW[i] = RAMP_LANE; R.lanes[i] = 2; cs.outer[i] = cs.ownB[i] + RAMP_SHOULDER; cs.left[i] = own[i] - RAMP_SHOULDER; cs.opp[i] = 0; cs.median[i] = 0;
      }
    }
    for (let i = iSolid - 112; i < iSolid; i++) f.exitIn[i] = m.main;   // (the first lane that leaves)
    for (let i = iSolid; i < iSolid + 25; i++) f.grow[i] = 2;            // (and there the lanes are counted from the right)
    f.cut[iSolid - 1] = 1;
    let iNose = iSolid; while (iNose < iEnd && h[iNose].O > own[iNose] - RAMP_SHOULDER) iNose++;
    // level with the freeway to the nose, then back to its own height
    const level = [], BACK = 50, drop = h[iNose].Q.frame(Math.min(h[iNose].Q.length, h[iNose].s)).y - R.y[iNose], back = d => 1 - smooth01(d / BACK);
    for (let i = iA; i < iNose + BACK; i++) level.push(i < iNose ? { i, Q: h[i].Q, s: h[i].s, y: R.y[i] } : { i, y: R.y[i] + drop * back(i - iNose) });
    const after = m.follow.map(strip).filter(Boolean).map(S => ({ S, y: Float32Array.from(S.y, (y, i) => { const d = (R.project(S.x[0], S.z[0], null).s + S.s[i] - R.s[iNose]) / R.step; return d < 0 ? NaN : y + drop * back(d); }) }));
    let a = iSolid; while (a < iNose && own[a] - h[a].B < 0.05) a++;
    (R.goreFills ||= []).push({ i0: a, i1: iNose, L: i => (h[i] || h[iEnd]).B + 0.1, R: i => own[Math.min(i, iEnd)] - 0.1 });
    H.forEach((Q, k) => { const sH = i => Q.project(R.x[i], R.z[i], null).s; (Q.accelDashes ||= []).push({ s0: k ? 0 : sH(iA - 1), s1: k < H.length - 1 ? Q.length + 1 : sH(iSolid), side: 1 }); });
    const lineAt = k => i => cs.ownA[i] + k * cs.laneW[i];
    (R.accelDashes ||= []).push({ s0: R.s[iDash], s1: R.s[iA], side: 1, u: lineAt(m.main) }, { s0: R.s[iOpen], s1: R.s[iSolid], side: 1, u: lineAt(nX) });
    (R.ownDashes ||= []).push({ k: m.main, s0: R.s[iDash], s1: R.s[iSolid] }, { k: nX, s0: R.s[iOpen], s1: R.s[iSolid] });
    (R.laneExits ||= []).push({ s: (R.s[iSolid - 1] + R.s[iSolid]) / 2, road: h[iSolid].Q, from: 0, to: m.main - 1, uMax: own[iSolid], main: m.main });
    for (const Q of H) for (const g of [...(Q.gores || [])]) if (g.ramp === R) Q.gores.splice(Q.gores.indexOf(g), 1);
    out.two.push({ R, h, own, level, after, iA, iSolid, iNose, iEnd });
  }
  return out;
}

// Two places at 鼎金 where one road hands its paving to the next (user 2026-12-25).
function closeSeams(roads) {
  const hw = roads.find(r => r.id === 'highway'), hn = roads.find(r => r.id === 'highway-north'), strip = id => roads.find(r => r.id === 'ix:' + id);
  const edge = (R, Q, i, side) => { const p = Q.project(R.x[i], R.z[i], null), k = Q.indexAt(Math.max(0, Math.min(Q.length, p.s))), c = Math.sign(Q.tx[k] * R.tx[i] + Q.tz[k] * R.tz[i]) || 1, a = (Q.drawLeft || Q.cs.left)[k] - p.u, b = (Q.drawOuter || Q.cs.outer)[k] - p.u; return side > 0 ? Math.max(a * c, b * c) : Math.min(a * c, b * c); };
  // 國1 -> 國10: our ramp is unpaved but not covered by another road for ~40 m: only its bare deck showed.
  // The freeway holds it as far as its paving goes; the ramp paves the rest.
  if (hw && hn && hn.drawLeft) {
    const f = hn.flags; let a = hn.indexAt(6000); while (a < hn.n && !(f.skipSurface[a] && !hn.shadow[a])) a++;
    if (hn.s[a] < 7200) for (let i = a; i < hn.n; i++) {
      const e = edge(hn, hw, i, 1);
      if (hn.trimL[i] || e <= hn.cs.left[i] + 0.3) { hn.drawLeft[i - 1] = hn.cs.left[i - 1]; break; }   // (no wedge where the freeway's paving ends)
      if (hn.cs.outer[i] <= e + 0.12) { f.skipSurface[i] = 1; hn.shadow[i] = 1; hn.shadowBy[i] = hw.idx; hn.drawLeft[i] = e - 0.2; hn.drawOuter[i] = e; continue; }
      f.skipSurface[i] = 0; f.sec[i] = 1; hn.drawLeft[i] = e - 0.2; hn.drawOuter[i] = hn.cs.outer[i]; hn.trimL[i] = 1; f.noRailL[i] = 1; f.noRailR[i] = 0;
    }
  }
  // the roads there differ by up to 0.8 m: the ground each of them lays must stay below the others' paving
  const G = [hn, strip('625705856-493930831')];
  if (hw && G.every(Boolean)) for (const R of G) for (let i = 0; i < R.n; i++) {
    const at = hn.project(R.x[i], R.z[i], null).s;
    if (at < 6300 || at > 6900) continue;
    for (const Q of [hw, ...G]) {
      const p = Q.project(R.x[i], R.z[i], null), y = Q.frame(Math.max(0, Math.min(Q.length, p.s))).y;
      if (Math.abs(p.u) < 32 && Math.abs(y - R.y[i]) < 1.5) R.groundY[i] = Math.min(R.groundY[i], y - 0.05);
    }
  }
  // the northbound strip 118106300 ends 4 m before 國1 paves both directions: 國1 begins one sample earlier
  const N = strip('118106300-1328999858');
  if (hw && hw.noOppDraw && N) {
    const k = hw.indexAt(hw.project(N.x[N.n - 1], N.z[N.n - 1], null).s);
    for (let i = k; i <= k + 1; i++) { hw.noOppDraw[i] = 0; hw.drawLeft[i] = hw.cs.left[i]; if (hw.trimL) hw.trimL[i] = 0; }
  }
  // southbound the same: 國1 hands the northbound side over at 21.03 km, one sample late, not one early
  if (hw && hw.noOppDraw) {
    let k = hw.indexAt(hw.project(-6885, 16000, null).s) - 4; const end = k + 12; while (k < end && !hw.noOppDraw[k]) k++;
    if (k < end) for (let i = k; i <= k + 1; i++) { hw.noOppDraw[i] = 0; hw.drawLeft[i] = hw.cs.left[i]; if (hw.trimL) hw.trimL[i] = 0; }
  }
  // 鼎金 → 國1南下 handoff (2027-01-01): align 432348268 (SB) and 625705856 (NB) to hand off to
  // highway at the exact same cross-section where highway resumes two-way paving (~s=17908),
  // eliminating the staggered notch and 12 m overlap between 432348268 and highway.
  const s432 = strip('432348268-493930800'), s625 = strip('625705856-493930831');
  if (hw && s432 && s625 && hw.drawLeft && s432.drawLeft && s625.drawLeft) {
    let iHwStart = hw.indexAt(17880);
    while (iHwStart < hw.n && hw.flags.skipSurface[iHwStart]) iHwStart++;
    if (iHwStart < hw.n && hw.s[iHwStart] < 17960) {
      const sHand = hw.s[iHwStart];
      // Ensure highway draws full two-way width immediately from iHwStart (no half-width stutter)
      for (let i = iHwStart; i <= Math.min(hw.n - 1, iHwStart + 4); i++) {
        hw.flags.skipSurface[i] = 0;
        if (hw.noOppDraw) hw.noOppDraw[i] = 0;
        hw.drawLeft[i] = hw.cs.left[i];
        hw.drawOuter[i] = hw.cs.outer[i];
        if (hw.trimL) hw.trimL[i] = 0;
        if (hw.trimR) hw.trimR[i] = 0;
      }
      // Stop 432348268 cleanly at sHand (keeping 1-sample overlap for a tight butt joint)
      for (let i = 0; i < s432.n; i++) {
        const hs = hw.project(s432.x[i], s432.z[i], null).s;
        if (hs > sHand + 2) {
          s432.flags.skipSurface[i] = 1;
          s432.flags.noRailL[i] = s432.flags.noRailR[i] = 1;
        }
      }
      // Extend 625705856 by 1 sample to meet sHand cleanly with zero gap
      for (let i = 0; i < s625.n; i++) {
        const hs = hw.project(s625.x[i], s625.z[i], null).s;
        if (hs >= sHand - 6 && hs <= sHand + 4 && s625.flags.skipSurface[i]) {
          s625.flags.skipSurface[i] = 0;
          s625.drawLeft[i] = s625.cs.left[i];
          s625.drawOuter[i] = s625.cs.outer[i];
          s625.trimL[i] = s625.trimR[i] = 0;
          s625.flags.noRailL[i] = s625.flags.noRailR[i] = 1;
        }
      }
    }
  }
  // the ramp 361134897 goes on as the 12 m strip 816123215: no missing first metres
  const A = strip('361134897-2204725294'), B = strip('816123215-7205175048');
  if (A && B && B.drawLeft) for (let i = 0; i < 3 && i < B.n; i++) { B.flags.skipSurface[i] = 0; B.drawLeft[i] = B.cs.left[i]; B.drawOuter[i] = B.cs.outer[i]; B.trimL[i] = B.trimR[i] = 0; }
}

function drawLaneExits({ kaohsiung: a, yanchao: b, two = [] }) {
  if (a) { const { R, K } = a;   // the ramp's paving beyond the freeway's, and all of it where they part
    for (let i = 0; i < K.n; i++) {
      const p = R.project(K.x[i], K.z[i], null), e = R.frame(p.s).outer - p.u, f = K.flags;
      if (e < K.cs.left[i] - 2) break;
      if (K.cs.outer[i] <= e + 0.12) { f.skipSurface[i] = 1; K.drawLeft[i] = e - 0.2; K.drawOuter[i] = e; f.noRailL[i] = f.noRailR[i] = 1; continue; }
      f.skipSurface[i] = 0; K.drawOuter[i] = K.cs.outer[i]; K.trimR[i] = 0; f.noRailR[i] = 0;
      if (K.cs.left[i] < e + 0.3) { K.drawLeft[i] = e - 0.2; K.trimL[i] = 1; f.noRailL[i] = 1; const k = R.indexAt(p.s); for (let j = k - 2; j <= k + 2; j++) R.flags.noRailR[j] = 1; }
      else { K.drawLeft[i] = K.cs.left[i]; K.trimL[i] = 0; }
    } }
  const paveBeside = ({ R, h, own, iA, iSolid, iEnd }, host) => { const f = R.flags;
    for (let i = iA; i <= iEnd; i++) { const H = host(i);
      f.sec[i] = 1;   // (the host has the dashes)
      const e = h[i].O, o = R.cs.outer[i], left = (i < iSolid ? h[i].B : own[i]) - RAMP_SHOULDER;
      if (R.noOppDraw) R.noOppDraw[i] = 1;
      R.shadow[i] = 0; R.shadowBy[i] = -1; R.trimR[i] = 0; f.noRailR[i] = 0;
      if (o <= e + 0.12) { f.skipSurface[i] = 1; R.trimL[i] = 1; R.drawLeft[i] = e - 0.2; R.drawOuter[i] = e; f.noRailL[i] = f.noRailR[i] = 1; continue; }
      f.skipSurface[i] = 0; R.drawOuter[i] = o;
      if (left < e + 0.3) { R.drawLeft[i] = e - 0.2; R.trimL[i] = 1; f.noRailL[i] = 1; const k = H.indexAt(Math.max(0, Math.min(H.length, h[i].s))); for (let j = Math.max(0, k - 2); j <= k + 2; j++) H.flags.noRailR[j] = 1; }
      else { R.drawLeft[i] = left; R.trimL[i] = 0; }
    } };
  for (const e of two) { const { R, h, level, after, iA } = e;
    for (const q of level) R.y[q.i] = q.Q ? q.Q.frame(Math.max(0, Math.min(q.Q.length, q.s))).y : q.y;
    for (const { S, y } of after) for (let i = 0; i < S.n; i++) {
      if (y[i] === y[i]) { S.y[i] = y[i]; continue; }
      const p = R.project(S.x[i], S.z[i], null); if (Math.abs(p.u) < 6) S.y[i] = R.frame(p.s).y;   // (before the nose, hidden under ours: our height)
    }
    for (let i = iA - 1; i < e.iNose; i++) {   // the strips draw the freeway's lanes from here, whole
      const { Q, s } = h[i], j = Q.indexAt(Math.max(0, Math.min(Q.length, s)));
      for (const k of i < iA ? [j] : [j, Math.min(Q.n - 1, j + 1)]) { Q.flags.skipSurface[k] = Q.shadow[k] = 0; Q.shadowBy[k] = -1; Q.drawLeft[k] = Q.cs.left[k]; Q.drawOuter[k] = Q.cs.outer[k]; Q.trimL[k] = Q.trimR[k] = 0; Q.flags.noRailR[k] = 1; }
    }
    { const { Q, s } = h[iA - 1], j = Q.indexAt(Math.max(0, s)); for (let k = Math.max(0, j - 12); k < j; k++) Q.flags.skipSurface[k] = 1; Q.placed = 1; }   // (and not before)
    paveBeside(e, i => h[i].Q);
  }
  if (b) { const { R, H, level, iA } = b, f = R.flags;
    for (const [i, s, k, y0] of level) R.y[i] = y0 + (H.frame(Math.max(0, Math.min(H.length, s))).y - y0) * k;
    paveBeside(b, () => H);
    f.skipSurface[iA - 1] = 0; f.sec[iA - 1] = f.noEdgeR[iA - 1] = 1; R.drawLeft[iA - 1] = R.drawLeft[iA]; R.drawOuter[iA - 1] = R.cs.outer[iA - 1]; R.trimL[iA - 1] = 1; R.noOppDraw[iA - 1] = 1;   // (no notch where the host begins)
  }
}

export function createNetwork({ routes, interchanges = null, terrain = null, singleRoute = false }) {
  const roads = [];
  for (const r of routes) {
    const road = createRoute(r.data, { terrain, network: !singleRoute });
    Object.assign(road, { id: r.id, info: r.info, full: true, idx: roads.length, allows: r.info.allows, startCampus: r.info.startCampus || 'yanchao', endCampus: r.info.endCampus || 'heping', exitRamps: [], attachedRamps: [] });
    roads.push(road);
  }
  const allStrips = [];
  let laneMergeList = [], laneExitList = {};
  const hwMain = roads.find(r => r.id === 'highway');
  const extendStripHermite = (src, p0, t0, p1, t1, prepend) => {
    const dist = Math.hypot(p1.x - p0.x, p1.z - p0.z);
    const steps = Math.max(4, Math.round(dist / (interchanges.step || 4)));
    const s = dist, ex = [], ez = [], ey = [], eg = [];
    for (let k = prepend ? 0 : 1; k < (prepend ? steps : steps + 1); k++) {
      const u = k / steps, u2 = u * u, u3 = u2 * u;
      const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
      ex.push(h00 * p0.x + h10 * t0.x * s + h01 * p1.x + h11 * t1.x * s);
      ez.push(h00 * p0.z + h10 * t0.z * s + h01 * p1.z + h11 * t1.z * s);
      const sm = u2 * (3 - 2 * u);
      ey.push(p0.y + (p1.y - p0.y) * sm);
      eg.push(p0.g + (p1.g - p0.g) * sm);
    }
    return prepend
      ? { ...src, x: [...ex, ...src.x], z: [...ez, ...src.z], y: [...ey, ...src.y], groundY: [...eg, ...src.groundY] }
      : { ...src, x: [...src.x, ...ex], z: [...src.z, ...ez], y: [...src.y, ...ey], groundY: [...src.groundY, ...eg] };
  };
  for (const rawSt of interchanges ? interchanges.strips : []) {
    let st = rawSt;
    if (!singleRoute && hwMain && (st.id === '397131196-1674673371' || st.id === '277513832-1674673293')) {
      const fFull = hwMain.frame(6268);
      const latCenter = (fFull.ownA + fFull.ownB) / 2;
      if (st.id === '397131196-1674673371') {
        const n = st.x.length;
        const dx = st.x[n - 1] - st.x[n - 2], dz = st.z[n - 1] - st.z[n - 2], l = Math.hypot(dx, dz) || 1;
        const p0 = { x: st.x[n - 1], z: st.z[n - 1], y: st.y[n - 1], g: st.groundY[n - 1] };
        const p1 = { x: fFull.x - fFull.tz * latCenter, z: fFull.z + fFull.tx * latCenter, y: fFull.y, g: fFull.groundY };
        st = extendStripHermite(st, p0, { x: dx / l, z: dz / l }, p1, { x: fFull.tx, z: fFull.tz }, false);
      } else {
        const dx = st.x[1] - st.x[0], dz = st.z[1] - st.z[0], l = Math.hypot(dx, dz) || 1;
        const p0 = { x: fFull.x + fFull.tz * latCenter, z: fFull.z - fFull.tx * latCenter, y: fFull.y, g: fFull.groundY };
        const p1 = { x: st.x[0], z: st.z[0], y: st.y[0], g: st.groundY[0] };
        st = extendStripHermite(st, p0, { x: -fFull.tx, z: -fFull.tz }, p1, { x: dx / l, z: dz / l }, true);
      }
    } else if (!singleRoute && st.id === '641603886-6041945693') {
      const nextCd = interchanges.strips.find(x => x.id === '641603885-14028874855');
      if (nextCd && nextCd.x.length > 3) {
        const n = st.x.length, kT = 1;
        const dx = st.x[n - 1] - st.x[n - 2], dz = st.z[n - 1] - st.z[n - 2], l = Math.hypot(dx, dz) || 1;
        const dx2 = nextCd.x[kT + 1] - nextCd.x[kT], dz2 = nextCd.z[kT + 1] - nextCd.z[kT], l2 = Math.hypot(dx2, dz2) || 1;
        const bridged = extendStripHermite(
          st,
          { x: st.x[n - 1], z: st.z[n - 1], y: st.y[n - 1], g: st.groundY[n - 1] },
          { x: dx / l, z: dz / l },
          { x: nextCd.x[kT], z: nextCd.z[kT], y: nextCd.y[kT], g: nextCd.groundY[kT] },
          { x: dx2 / l2, z: dz2 / l2 },
          false
        );
        st = {
          ...bridged,
          x: [...bridged.x, ...nextCd.x.slice(kT + 1)],
          z: [...bridged.z, ...nextCd.z.slice(kT + 1)],
          y: [...bridged.y, ...nextCd.y.slice(kT + 1)],
          groundY: [...bridged.groundY, ...nextCd.groundY.slice(kT + 1)],
        };
      }
    }
    const accel = !singleRoute && ACCEL_LANES[st.id], accelRoute = accel && roads.find(r => r.id === accel.route);
    const rawN = st.x.length;
    if (accelRoute) {   // the ramp runs on beside the freeway to the end of its acceleration lane (placed below)
      const Q = accelRoute, a = Q.project(st.x[rawN - 1], st.z[rawN - 1], null), s1 = Q.project(...accel.end, null).s + ACCEL_OUT;
      const m = Math.max(0, Math.ceil((s1 - a.s) / 4)), ex = { x: [], z: [], y: [], groundY: [] };
      for (let k = 1; k <= m; k++) {
        const f = Q.frame(a.s + (s1 - a.s) * k / m);
        ex.x.push(f.x - f.tz * a.u); ex.z.push(f.z + f.tx * a.u); ex.y.push(f.y); ex.groundY.push(f.groundY);
      }
      st = { ...st, x: [...st.x, ...ex.x], z: [...st.z, ...ex.z], y: [...st.y, ...ex.y], groundY: [...st.groundY, ...ex.groundY] };
    }
    const decel = !singleRoute && DECEL_LANES[st.id], decelRoute = decel && roads.find(r => r.id === decel.route);
    let pre = 0;
    if (decelRoute) {   // the ramp starts where its deceleration lane does (placed below)
      const Q = decelRoute, a = Q.project(st.x[0], st.z[0], null), s0 = Q.project(...decel.start, null).s, ex = { x: [], z: [], y: [], groundY: [] };
      pre = Math.max(0, Math.ceil((a.s - s0) / 4));
      for (let k = 0; k < pre; k++) {
        const f = Q.frame(s0 + (a.s - s0) * k / pre);
        ex.x.push(f.x - f.tz * a.u); ex.z.push(f.z + f.tx * a.u); ex.y.push(f.y); ex.groundY.push(f.groundY);
      }
      st = { ...st, x: [...ex.x, ...st.x], z: [...ex.z, ...st.z], y: [...ex.y, ...st.y], groundY: [...ex.groundY, ...st.groundY] };
    }
    const road = createRoute(stripRouteData(st, interchanges.step || 4), { terrain, network: true });
    // a bypass carries the route's own traffic (scooters too); interchange strips cars / buses only
    Object.assign(road, { id: 'ix:' + st.id, strip: st, full: false, idx: roads.length, allows: st.kind === 'bypass' ? ['scooter', 'car', 'bus'] : ['car', 'bus'], oneway: true });
    if (accelRoute) { road.accel = accel; road.rawN = rawN; }
    if (decelRoute) { road.decel = decel; road.pre = pre; road.rawN = rawN; }
    if (st.kind === 'connector' || st.kind === 'bypass') { road.flags.noRailL.fill(1); road.flags.noRailR.fill(1); road.flags.noPier.fill(1); }
    allStrips.push(road);
    if (!singleRoute) roads.push(road);
  }

  // --- spatial index helper ------------------------------------------------------------------
  const CELL = 30, grid = new Map();
  const gkey = (cx, cz) => cx * 73856093 ^ cz * 19349663;
  const indexRoad = r => {
    for (let i = 0; i < r.n; i++) {
      const k = gkey(Math.floor(r.x[i] / CELL), Math.floor(r.z[i] / CELL));
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(r.idx, i);
    }
  };
  for (const r of roads) { r.shadowBy = new Int16Array(r.n).fill(-1); indexRoad(r); }

  // Nearest sample of every indexed road within `rad` m of (x, z): Map road idx → [i, d²].
  function nearSamples(x, z, rad, filter = null) {
    const out = new Map(), c = Math.ceil(rad / CELL), cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), r2 = rad * rad;
    for (let a = -c; a <= c; a++) for (let b = -c; b <= c; b++) {
      const list = grid.get(gkey(cx + a, cz + b)); if (!list) continue;
      for (let k = 0; k < list.length; k += 2) {
        const ri = list[k], i = list[k + 1];
        if (filter && !filter(roads[ri], i)) continue;
        const r = roads[ri], d2 = (r.x[i] - x) ** 2 + (r.z[i] - z) ** 2;
        if (d2 > r2) continue;
        const cur = out.get(ri);
        if (!cur || d2 < cur[1]) out.set(ri, [i, d2]);
      }
    }
    return out;
  }
  // Position of (x, z) on road r near sample i: { s, u, f } (f = frame at the clamped s).
  function locate(r, x, z, i) {
    const p = r.project(x, z, r.s[i]);
    return { s: p.s, u: p.u, f: r.frame(Math.max(0, Math.min(r.length, p.s))) };
  }
  // room for a viaduct column (1.5 m) on a road's planted island, clear of its kerb and of junctions; at a
  // ramp opening the island goes on beside the ramp, whose own strip keeps the column off its lanes (user 2026-12-25)
  const onIsland = (r, f, u) => f.island > 0.6 && Math.abs(u) < islandHalf(f, u) - 1.2 &&
    [-2, -1, 0, 1, 2].every(k => { const q = Math.max(0, Math.min(r.n - 1, f.i + k)); return !r.flags.box[q] || r.flags.rampBox[q]; });
  // at a ramp opening the planted island goes on up to the ramp's inner edge (user 2026-12-25: the 國10
  // columns stand on grass there, not in the middle of asphalt); drive-world.js draws it from these
  function cutIsland(r, i, u, half) {
    if (!r.islandCut) r.islandCut = [new Float32Array(r.n).fill(Infinity), new Float32Array(r.n).fill(Infinity)];
    const M = r.islandCut[u >= 0 ? 0 : 1]; M[i] = Math.min(M[i], Math.max(0, Math.abs(u) - half - 0.6));
  }
  const isHighwayId = id => id === 'highway' || id === 'highway-north';

  // --- singleRoute mode (Plan B, user 2026-12-12): render only one main route at a time ------
  // Keep only the interchange ramps that directly connect highway <-> surface routes so a driver
  // can leave the freeway onto a surface road (and back) without multi-route overlap or z-fighting.
  if (singleRoute) {
    const mainRoutes = roads.slice();
    const hitsMain = (x, z, y, tx, tz) => {
      const out = [];
      for (const Q of mainRoutes) {
        const near = nearSamples(x, z, 40, R => R === Q);
        const entry = near.get(Q.idx);
        if (!entry) continue;
        const { s, u, f } = locate(Q, x, z, entry[0]);
        if (s < -2 || s > Q.length + 2) continue;
        if (u < f.left - 4.5 || u > f.outer + 4.5) continue;
        if (Math.abs(Q.heightAt(Math.max(0, Math.min(Q.length, s)), u) - y) > 1.5) continue;
        const dot = tx * f.tx + tz * f.tz;
        if (Math.abs(dot) < 0.5) continue;
        out.push({ route: Q, id: Q.id, s, u, f, dir: dot >= 0 ? 1 : -1, dot });
      }
      return out;
    };
    const onPaved = (f, u, pad = 0) => {
      if (f.island > 0.6) { const au = Math.abs(u); return au >= islandHalf(f, u) - pad && au <= (u >= 0 ? f.outer : -f.left) + pad; }
      return u >= f.left - pad && u <= f.outer + pad;
    };
    for (const Q of mainRoutes) Q.gores = [];
    for (const st of allStrips) {
      if (st.strip.kind !== 'ramp') continue;
      const fromHits = hitsMain(st.x[0], st.z[0], st.y[0], st.tx[0], st.tz[0]);
      const toHits = hitsMain(st.x[st.n - 1], st.z[st.n - 1], st.y[st.n - 1], st.tx[st.n - 1], st.tz[st.n - 1]);
      if (!fromHits.length || !toHits.length) continue;
      const fromHw = fromHits.some(h => isHighwayId(h.id)), toHw = toHits.some(h => isHighwayId(h.id));
      if (fromHw === toHw) continue;   // only highway <-> surface switchable ramps
      st.idx = roads.length;
      st.shadowBy = new Int16Array(st.n).fill(-1);
      st.switchRamp = true;
      st.fromHits = fromHits;
      st.toHits = toHits;
      // Preferred origin/target routes: natural forward direction (dir > 0) first
      fromHits.sort((a, b) => (b.dir > 0 ? 1 : 0) - (a.dir > 0 ? 1 : 0) || a.route.idx - b.route.idx);
      toHits.sort((a, b) => (b.dir > 0 ? 1 : 0) - (a.dir > 0 ? 1 : 0) || a.route.idx - b.route.idx);
      st.fromRoute = fromHits[0].route;
      st.targetRoute = toHits[0].route;

      // --- Height alignment (user 2026-12-12): never sink below the deck while still on the origin
      // road, and transition smoothly via a cubic S-curve to the destination road's exact height.
      const fromQ = st.fromRoute, toQ = st.targetRoute;
      let iLeave = 0, hintF = fromHits[0].s;
      const maxLeave = Math.floor(st.n * 0.42);
      for (let i = 0; i <= maxLeave; i++) {
        const p = fromQ.project(st.x[i], st.z[i], hintF); hintF = p.s;
        const fq = fromQ.frame(Math.max(0, Math.min(fromQ.length, p.s)));
        if (onPaved(fq, p.u, 0.5)) iLeave = i;
        else if (i > 4) break;
      }
      let iJoin = st.n - 1, hintT = toHits[0].s;
      const minJoin = Math.ceil(st.n * 0.58);
      for (let i = st.n - 1; i >= minJoin; i--) {
        const p = toQ.project(st.x[i], st.z[i], hintT); hintT = p.s;
        const fq = toQ.frame(Math.max(0, Math.min(toQ.length, p.s)));
        if (onPaved(fq, p.u, 0.5)) iJoin = i;
        else if (i < st.n - 5) break;
      }
      st.iLeave = iLeave;
      st.iJoin = iJoin;
      hintF = fromHits[0].s;
      for (let i = 0; i <= iLeave; i++) {
        const p = fromQ.project(st.x[i], st.z[i], hintF); hintF = p.s;
        st.y[i] = fromQ.frame(Math.max(0, Math.min(fromQ.length, p.s))).y;
      }
      hintT = toHits[0].s;
      for (let i = st.n - 1; i >= iJoin; i--) {
        const p = toQ.project(st.x[i], st.z[i], hintT); hintT = p.s;
        st.y[i] = toQ.frame(Math.max(0, Math.min(toQ.length, p.s))).y;
      }
      const yA = st.y[iLeave], yB = st.y[iJoin], span = Math.max(1, iJoin - iLeave);
      for (let i = iLeave + 1; i < iJoin; i++) {
        const t = (i - iLeave) / span, sm = t * t * (3 - 2 * t);
        st.y[i] = Math.max(st.groundY[i], yA + (yB - yA) * sm);
      }
      // For climbing entrance ramps (surface -> elevated freeway), keep the entire climb laterally
      // outside the freeway deck edge so the ramp NEVER passes up through the highway floor, while
      // staying on the INNER (left) side of the frontage road (澄觀路), then taper smoothly inward
      // onto the freeway's outer lane only after reaching exact deck height.
      if (yB - yA > 1.5) {
        const mergeSpan = Math.min(20, Math.max(10, st.n - 1 - iJoin));
        const shiftEnd = Math.min(st.n - 1, iJoin + mergeSpan);
        // Project from null on the first sample (toHits[0].s is ~500 m away at the ramp end!).
        let hT = null, hF = fromHits[0].s;
        for (let i = iLeave + 1; i < shiftEnd; i++) {
          const p = toQ.project(st.x[i], st.z[i], hT); hT = p.s;
          const fq = toQ.frame(Math.max(0, Math.min(toQ.length, p.s)));
          const stHalf = Math.max(-st.cs.left[i], st.cs.outer[i]);
          const minU = fq.outer + stHalf + 0.5;
          const sg = p.u >= 0 ? 1 : -1;
          if (Math.abs(p.u) < minU) {
            let w = 1;
            if (i < iLeave + 4) { const a = (i - iLeave) / 4; w = a * a * (3 - 2 * a); }
            else if (i > iJoin) { const a = 1 - (i - iJoin) / mergeSpan; w = a * a * (3 - 2 * a); }
            let wantU = p.u + (sg * minU - p.u) * w;
            // Keep ramp strictly on the inner side of the frontage road (never push past its inner lane)
            if (fromQ && fromQ !== toQ) {
              const pf = fromQ.project(st.x[i], st.z[i], hF); hF = pf.s;
              const ff = fromQ.frame(Math.max(0, Math.min(fromQ.length, pf.s)));
              if (ff.island > 0.6) {
                const maxInner = Math.max(minU, (sg > 0 ? ff.ownA : ff.oppA) + 1.2);
                if (Math.abs(wantU) > maxInner) wantU = sg * maxInner;
              }
            }
            st.x[i] = fq.x - fq.tz * wantU;
            st.z[i] = fq.z + fq.tx * wantU;
          }
        }
        // Recompute arc-length s and unit tangents after lateral clearance shift
        st.s[0] = 0;
        for (let i = 1; i < st.n; i++) st.s[i] = st.s[i - 1] + Math.hypot(st.x[i] - st.x[i - 1], st.z[i] - st.z[i - 1]);
        st.length = st.s[st.n - 1];
        for (let i = 0; i < st.n; i++) {
          const a = Math.max(0, i - 1), b = Math.min(st.n - 1, i + 1);
          const dx = st.x[b] - st.x[a], dz = st.z[b] - st.z[a], l = Math.hypot(dx, dz) || 1;
          st.tx[i] = dx / l; st.tz[i] = dz / l;
        }
      }

      roads.push(st);
      indexRoad(st);

      // Register this ramp on every main route it leaves from or joins
      const connected = new Set([...fromHits.map(h => h.route), ...toHits.map(h => h.route)]);
      for (const Q of connected) Q.attachedRamps.push(st);
      for (const h of fromHits) {
        const kMid = Math.min(st.n - 1, Math.max(10, Math.round(st.n * 0.35)));
        const pMid = h.route.project(st.x[kMid], st.z[kMid], h.s);
        const du = (pMid.u - h.u) * h.dir;
        const side = du >= 0 ? 1 : -1;
        const pLeave = h.route.project(st.x[iLeave], st.z[iLeave], h.s);
        const sEnd = pLeave.s + h.dir * 45;
        h.route.exitRamps.push({
          ramp: st, s: h.s, sEnd, u: h.u, dir: h.dir, side,
          interchange: st.strip.interchange || '',
          targetRoute: st.targetRoute,
        });
        // Record gore zone on main route for Taiwan chevron hatching & diverge markings
        h.route.gores.push({ sStart: h.s, sNose: pLeave.s, dir: h.dir, side, isExit: true, ramp: st });
        for (const j of h.route.junctions) {
          if (j.kind === 'interchange' && Math.abs(j.s - h.s) < 260) j.skipStub = true;
        }
      }
      for (const h of toHits) {
        const kMid = Math.max(0, Math.min(st.n - 1, Math.round(st.n * 0.65)));
        const pMid = h.route.project(st.x[kMid], st.z[kMid], h.s);
        const du = (pMid.u - h.u) * h.dir;
        const side = du >= 0 ? 1 : -1;
        const pJoin = h.route.project(st.x[iJoin], st.z[iJoin], h.s);
        h.route.gores.push({ sStart: h.s, sNose: pJoin.s, dir: h.dir, side, isExit: false, ramp: st });
        for (const j of h.route.junctions) {
          if (j.kind === 'interchange' && Math.abs(j.s - h.s) < 260) j.skipStub = true;
        }
      }

      // Mask this ramp precisely against its connected main routes:
      // - skipSurface ONLY where the ramp is at the same height (dy < 0.35 m) AND strictly inside
      //   the main route's paved lanes (never in the planted median or outside the deck edge).
      // - noRailL / noRailR ONLY where that specific rail edge lies inside the main route's paved
      //   lanes at the same height (dy < 0.85 m), so the ramp keeps full concrete parapets everywhere else.
      for (const Q of connected) {
        const isFrom = fromHits.some(h => h.route === Q);
        const isPreferred = (isFrom ? fromHits : toHits).some(h => h.route === Q && h.dir > 0) || Q === st.targetRoute;
        for (let i = 0; i < st.n; i++) {
          const stripHalf = Math.max(-st.cs.left[i], st.cs.outer[i]);
          const near = nearSamples(st.x[i], st.z[i], 60, R => R === Q);
          const entry = near.get(Q.idx);
          if (!entry) continue;
          const { s, u, f } = locate(Q, st.x[i], st.z[i], entry[0]);
          if (s < -2 || s > Q.length + 2) continue;
          const sy = st.y[i], dy = Math.abs(sy - f.y);
          if (sy >= f.y - 1.0 && onPaved(f, u, stripHalf + 2.5)) st.flags.noPier[i] = 1;
          if (dy >= 2.2 || u < f.left - stripHalf - 4 || u > f.outer + stripHalf + 4) continue;
          if (dy < 0.85 && onPaved(f, u, stripHalf * 0.5)) st.flags.noMedian[i] = 1;
          // Same-level paved carriageway at flush ends: main route draws the shared asphalt; ramp always draws itself on the climb/descent
          if ((i <= st.iLeave || i >= st.iJoin) && dy < 0.15 && onPaved(f, u, -0.4)) {
            st.flags.skipSurface[i] = 1;
            if (st.shadowBy[i] < 0 || isPreferred) { st.shadow[i] = 1; st.shadowBy[i] = Q.idx; }
          }
          // Only hide a ramp's rail/parapet where that rail edge actually sits on the main route's paved deck
          if (dy < 0.85) {
            const [lx, lz] = st.point(i, st.cs.left[i]), pl = Q.project(lx, lz, s);
            if (onPaved(f, pl.u, 0.3)) st.flags.noRailL[i] = 1;
            const [rx, rz] = st.point(i, st.cs.outer[i]), pr = Q.project(rx, rz, s);
            if (onPaved(f, pr.u, 0.3)) st.flags.noRailR[i] = 1;
          }
          // Open main route's guardrail / planted median cleanly where the ramp crosses its edge
          if (dy < 1.0) {
            const qi = f.i;
            if (u + stripHalf >= f.outer - 1.8 && u - stripHalf <= f.outer + 1.8) {
              for (let k = Math.max(0, qi - 4); k <= Math.min(Q.n - 1, qi + 4); k++) Q.flags.noRailR[k] = 1;
            }
            if (u - stripHalf <= f.left + 1.8 && u + stripHalf >= f.left - 1.8) {
              for (let k = Math.max(0, qi - 4); k <= Math.min(Q.n - 1, qi + 4); k++) Q.flags.noRailL[k] = 1;
            }
            if (f.island > 0.6 && Math.abs(u) < islandHalf(f, u) + stripHalf + 0.8 && Math.abs(u) > islandHalf(f, u) - 4.5) {
              for (let k = Math.max(0, qi - 3); k <= Math.min(Q.n - 1, qi + 3); k++) { if (!Q.flags.box[k]) Q.flags.rampBox[k] = 1; Q.flags.box[k] = 1; cutIsland(Q, k, u, stripHalf); }
            }
          }
        }
        // Keep Q's roadside buildings/trees off this ramp
        for (let i = 0; i < st.n; i += 2) {
          const k = gkey(Math.floor(st.x[i] / 40), Math.floor(st.z[i] / 40));
          if (!Q.hash.has(k)) Q.hash.set(k, []);
          Q.hash.get(k).push([st.x[i], st.z[i], st.cs.outer[i] + 2.0]);
        }
      }
    }
    for (const Q of mainRoutes) {
      Q.exitRamps.sort((a, b) => a.s - b.s);
      Q.overheadGantries = [];
      for (const ex of Q.exitRamps) {
        const pushG = (sAt, spec) => {
          if (sAt > 40 && sAt < Q.length - 40) Q.overheadGantries.push({ s: sAt, dir: ex.dir, side: ex.side, ...spec });
        };
        if (isHighwayId(Q.id)) {
          const toHeping = (Q.id === 'highway' && ex.dir > 0) || (Q.id === 'highway-north' && ex.dir < 0);
          const mainDest = toHeping ? '高雄 · 左營' : '燕巢 · 旗山';
          const mainEn = toHeping ? 'Kaohsiung / Zuoying' : 'Yanchao / Qishan';
          const exitTitle = toHeping ? '仁武 · 大社' : '仁武 · 大樹';
          pushG(ex.s - ex.dir * 1000, { kind: 'hw-advance', dist: '1 km', exitNo: '6', shield: '10', mainDest, mainEn, exitTitle, exitSub: '澄觀路（國10下）', exitEn: 'Renwu' });
          pushG(ex.s - ex.dir * 500, { kind: 'hw-advance', dist: '500 m', exitNo: '6', shield: '10', mainDest, mainEn, exitTitle, exitSub: '澄觀路（國10下）', exitEn: 'Renwu' });
          pushG(ex.s - ex.dir * 260, { kind: 'cms', shield: '10', lines: ['前方 仁武出口 250 m', toHeping ? '往市區／國10下 請靠右行駛' : '往仁武／國10下 請靠右行駛'] });
          pushG(ex.s - ex.dir * 25, { kind: 'hw-exit', exitNo: '6', shield: '10', mainDest, mainEn, exitTitle, exitSub: '澄觀路（國10下）', exitEn: 'Renwu' });
        } else {
          const toHeping = ex.dir > 0;
          const fwTitle = toHeping ? '國道10號 西向' : '國道10號 東向';
          const fwSub = toHeping ? '往 左營 · 高雄' : '往 燕巢 · 旗山';
          const sfTitle = '澄觀路（國10下）';
          const sfSub = toHeping ? '往 民族一路 · 和平' : '往 鳳東路 · 燕巢';
          pushG(ex.s - ex.dir * 300, { kind: 'sf-advance', dist: '300 m', shield: '10', fwTitle, fwSub, sfTitle, sfSub });
          pushG(ex.s - ex.dir * 22, { kind: 'sf-enter', shield: '10', fwTitle, fwSub, sfTitle, sfSub });
        }
      }
    }
    for (const st of roads) {
      if (st.full || !st.switchRamp) continue;
      const isExit = st.y[0] > st.y[st.n - 1] + 2;
      const sMid = Math.round(st.length * 0.44);
      st.overheadGantries = [isExit
        ? { kind: 'ramp-exit', s: sMid, dir: 1, title: '仁武出口匝道', sub: '前方匯入 澄觀路（國10下）', note: '減速慢行', speed: 40 }
        : { kind: 'ramp-enter', s: sMid, dir: 1, title: '國道10號 入口匝道', sub: '前方匯入 國10 主線', note: '注意匯流 · 加速併入', shield: '10' }];
    }

    const onLowerRoad = (px, pz, py) => {
      const near = nearSamples(px, pz, 40, (r, i) => r.y[i] < py - 2.5);
      for (const [ri, [i]] of near) {
        const r = roads[ri], { s, u, f } = locate(r, px, pz, i);
        if (s < -1 || s > r.length + 1 || f.y >= py - 2.5) continue;
        if (onIsland(r, f, u)) continue;
        if (u >= f.left - f.sidewalk - 1.2 && u <= f.outer + f.sidewalk + 1.2) return true;
      }
      return false;
    };
    const roadsAt = (x, z, y, { margin = 0, exclude = null, dy = 1.5, allow = null } = {}) => {
      const out = [];
      for (const [ri, [i]] of nearSamples(x, z, 40)) {
        const r = roads[ri];
        if (r === exclude || (allow && !allow.has(r))) continue;
        const { s, u, f } = locate(r, x, z, i);
        if (s < -0.5 || s > r.length + 0.5) continue;
        const [a, b] = extent(f);
        if (u < a + margin || u > b - margin) continue;
        if (f.island > 0.6 && (!f.box || f.rampBox) && Math.abs(u) < islandHalf(f, u) + margin) continue;
        if (y !== null && Math.abs(r.heightAt(Math.max(0, Math.min(r.length, s)), u) - y) > dy) continue;
        out.push({ road: r, s, u, f, d: Math.abs(u) });
      }
      return out.sort((p, q) => p.road.idx - q.road.idx || p.d - q.d);
    };
    // Active roads to render for the current vehicle state (at most ONE main route at a time).
    function activeRoadsFor(currentRoad, navRoute, carS) {
      if (currentRoad.full) return [currentRoad, ...currentRoad.attachedRamps];
      const main = carS >= currentRoad.length * 0.45 && currentRoad.targetRoute ? currentRoad.targetRoute : navRoute;
      return [main, currentRoad];
    }
    return {
      singleRoute: true,
      roads, routes: mainRoutes, byId: Object.fromEntries(roads.map(r => [r.id, r])),
      nearSamples, clearance: null, owns: () => true, ownerAt: () => -1, onLowerRoad, roadsAt, activeRoadsFor,
    };
  }

  // --- Unified World (user 2026-12-13): all main routes + interchanges in ONE world ----------
  const mainRoutes = roads.filter(r => r.full);
  const onPaved = (f, u, pad = 0) => {
    if (f.island > 0.6) { const au = Math.abs(u); return au >= islandHalf(f, u) - pad && au <= (u >= 0 ? f.outer : -f.left) + pad; }
    return u >= f.left - pad && u <= f.outer + pad;
  };
  for (const Q of mainRoutes) { Q.gores = []; Q.switchZones = []; }

  // Where a switch ramp runs on the road it leaves or joins at the same height (i <= iLeave,
  // i >= iJoin), its body lies inside that road's own carriageway (user 2026-12-20, route overview:
  // the 仁武 exit ramp's last metres ran on beyond 澄觀路's edge and drew a stub over the sidewalk).
  function tuckEnds(st, fromQ, hintF, toQ, hintT) {
    let moved = false;
    const tuck = (Q, i, hint, w) => {
      const p = Q.project(st.x[i], st.z[i], hint), f = Q.frame(Math.max(0, Math.min(Q.length, p.s)));
      if (Math.abs(st.y[i] - f.y) > 0.4) return p.s;
      const half = Math.max(-st.cs.left[i], st.cs.outer[i]), sg = p.u >= 0 ? 1 : -1;
      const inner = f.island > 0.6 ? Math.max(sg > 0 ? f.ownA : f.oppA, islandHalf(f, p.u)) : f.opp > 0.5 ? Math.max(0, f.ownA) : -f.outer * sg;
      const lo = sg > 0 ? inner : f.left, hi = sg > 0 ? f.outer : -inner;   // the own side (or whole road)
      const a = Math.min(lo + half, (lo + hi) / 2), b = Math.max(hi - half, (lo + hi) / 2);
      // where a lane serves the ramp (route.json carriageways) the ramp runs on that lane's centre,
      // and on along the same line while the lane opens or closes beside it
      const zone = f.cw ? Q.rampLanes.find(r => st.strip.ways.includes(r.way)) : null;
      let want = Math.max(a, Math.min(b, p.u));
      if (zone) {
        const end = zone.kind === 'enter' ? zone.s1 : zone.s0, mid = (zone.s0 + zone.s1) / 2;   // the ramp's end of that lane
        const lanes = laneOffsets(Q.frame(end + (mid - end) * 0.1), sg).length;
        want = sg * ((sg > 0 ? f.ownB : f.oppB) - (lanes - 0.5) * f.laneW);
      }
      if (Math.abs(want - p.u) < 0.05) return p.s;
      const u = p.u + (want - p.u) * w;
      st.x[i] = f.x - f.tz * u; st.z[i] = f.z + f.tx * u; moved = true;
      return p.s;
    };
    // only on the surface road: on the freeway the ramp runs as a flush acceleration / deceleration
    // lane beside the carriageway (see the alignment below)
    const BLEND = 8, ease = t => t * t * (3 - 2 * t);
    let h = hintT;
    if (!isHighwayId(toQ.id)) for (let i = st.n - 1; i >= Math.max(0, st.iJoin - BLEND); i--) h = tuck(toQ, i, h, i >= st.iJoin ? 1 : ease(1 - (st.iJoin - i) / BLEND));
    h = hintF;
    if (!isHighwayId(fromQ.id)) for (let i = 0; i <= Math.min(st.n - 1, st.iLeave + BLEND); i++) h = tuck(fromQ, i, h, i <= st.iLeave ? 1 : ease(1 - (i - st.iLeave) / BLEND));
    if (!moved) return;
    st.s[0] = 0;
    for (let i = 1; i < st.n; i++) st.s[i] = st.s[i - 1] + Math.hypot(st.x[i] - st.x[i - 1], st.z[i] - st.z[i - 1]);
    st.length = st.s[st.n - 1];
    for (let i = 0; i < st.n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(st.n - 1, i + 1);
      const dx = st.x[b] - st.x[a], dz = st.z[b] - st.z[a], l = Math.hypot(dx, dz) || 1;
      st.tx[i] = dx / l; st.tz[i] = dz / l;
    }
    indexRoad(st);
  }
  // The ramp's lane from where it is level with the freeway to the end of its dashes: between the
  // freeway's edge line and the parapet of the orthophoto, then over into the outer lane.
  function placeAccelLane(st, Q) {
    const A = st.accel, j = st.iJoin, p0 = Q.project(st.x[j], st.z[j], null), f0 = Q.frame(p0.s), sg = p0.u >= 0 ? 1 : -1;
    const sTip = Q.project(...A.tip, null).s, sSolid = Q.project(...A.solid, null).s, sEnd = Q.project(...A.end, null).s;
    const table = (T, v) => { if (v <= T[0][0]) return T[0][1]; for (let k = 1; k < T.length; k++) if (v <= T[k][0]) { const t = (v - T[k - 1][0]) / (T[k][0] - T[k - 1][0]); return T[k - 1][1] + (T[k][1] - T[k - 1][1]) * t; } return T[T.length - 1][1]; };
    const mid = [[p0.s, Math.abs(p0.u) - f0.ownB], [Math.max(p0.s + 1, sTip), 2.3], [sSolid, 2.1], [sEnd, 1.5]];
    const sLast = sEnd + ACCEL_OUT;
    st.accelSpan = { sTip, sSolid, sEnd, side: sg };
    const limit = st.data.samples.limit = new Array(st.n).fill(st.data.names[0].limit);   // speed up here to the freeway's limit
    for (let i = j; i < st.n; i++) limit[i] = Math.max(limit[i], Q.frame(p0.s + (sLast - p0.s) * (i - j) / (st.n - 1 - j)).limit);
    for (let i = j; i < st.n; i++) {
      const s = p0.s + (sLast - p0.s) * (i - j) / (st.n - 1 - j), f = Q.frame(s), t = Math.min(1, Math.max(0, (s - sEnd) / (ACCEL_OUT - 4)));
      let c = table(mid, s);
      c += (-f.laneW / 2 - c) * t * t * (3 - 2 * t);
      const u = sg * (f.ownB + c);
      st.x[i] = f.x - f.tz * u; st.z[i] = f.z + f.tx * u; st.y[i] = f.y;
      if (s > sEnd) continue;
      st.iMerge = i;
      const blend = Math.min(1, (i - j) / 6), out = table(A.wall, s - sTip) - c, k = sg > 0 ? 'outer' : 'left';
      st.cs[k][i] += (sg * out - st.cs[k][i]) * blend;
      if (sg > 0) st.cs.ownB[i] = Math.min(st.cs.ownB[i], st.cs.outer[i] - 0.4);
    }
  }
  // The other way round for an exit: between the freeway's edge line and the parapet from the first dash
  // to where the ramp's own line has left the freeway's paving.
  function placeDecelLane(st, Q) {
    const A = st.decel, j = st.iLeave, p1 = Q.project(st.x[j], st.z[j], null), f1 = Q.frame(p1.s), sOf = xz => Q.project(...xz, null).s;
    const sStart = sOf(A.start), sSolid = sOf(A.solid), sTip = sOf(A.tip), c1 = p1.u - f1.ownB;
    const table = (T, v) => { if (v <= T[0][0]) return T[0][1]; for (let k = 1; k < T.length; k++) if (v <= T[k][0]) return T[k - 1][1] + (T[k][1] - T[k - 1][1]) * (v - T[k - 1][0]) / (T[k][0] - T[k - 1][0]); return T[T.length - 1][1]; };
    const mid = [[sStart, 1.5], [sSolid, 2.3], [p1.s, c1]];
    st.decelSpan = { sStart, sSolid, sTip };
    const limit = st.data.samples.limit = new Array(st.n).fill(st.data.names[0].limit);   // slow down in the lane, not before it
    for (let i = 0; i <= j; i++) {
      const s = sStart + (p1.s - sStart) * i / j, f = Q.frame(s), c = table(mid, s), u = f.ownB + c, k = Math.min(1, (j - i) / 6);
      st.x[i] = f.x - f.tz * u; st.z[i] = f.z + f.tx * u; st.y[i] = f.y;
      if (s < sSolid) limit[i] = Math.max(limit[i], f.limit);
      st.cs.outer[i] += (table(A.wall, s - sSolid) - c - st.cs.outer[i]) * k;
      st.cs.ownB[i] = Math.min(st.cs.ownB[i], st.cs.outer[i] - 0.4);
    }
    st.s[0] = 0;
    for (let i = 1; i < st.n; i++) st.s[i] = st.s[i - 1] + Math.hypot(st.x[i] - st.x[i - 1], st.z[i] - st.z[i - 1]);
    st.length = st.s[st.n - 1];
    for (let i = 0; i < st.n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(st.n - 1, i + 1), dx = st.x[b] - st.x[a], dz = st.z[b] - st.z[a], l = Math.hypot(dx, dz) || 1;
      st.tx[i] = dx / l; st.tz[i] = dz / l;
    }
    indexRoad(st);
  }
  // 1. Align switchable highway <-> surface ramps (仁武交流道 4 ramps) with smooth cubic elevation,
  //    strictly on the INNER (left) side of 澄觀路 (surface-n10) and clear of the 國10 deck edge.
  const hitsMainU = (x, z, y, tx, tz) => {
    const out = [];
    for (const Q of mainRoutes) {
      const near = nearSamples(x, z, 40, R => R === Q);
      const entry = near.get(Q.idx);
      if (!entry) continue;
      const { s, u, f } = locate(Q, x, z, entry[0]);
      if (s < -2 || s > Q.length + 2) continue;
      if (u < f.left - 4.5 || u > f.outer + 4.5) continue;
      if (Math.abs(Q.heightAt(Math.max(0, Math.min(Q.length, s)), u) - y) > 1.5) continue;
      const dot = tx * f.tx + tz * f.tz;
      if (Math.abs(dot) < 0.5) continue;
      out.push({ route: Q, id: Q.id, s, u, f, dir: dot >= 0 ? 1 : -1, dot });
    }
    return out;
  };
  for (const st of roads) {
    if (st.full || st.strip.kind !== 'ramp') continue;
    const fromHits = hitsMainU(st.x[0], st.z[0], st.y[0], st.tx[0], st.tz[0]);
    const toHits = hitsMainU(st.x[st.n - 1], st.z[st.n - 1], st.y[st.n - 1], st.tx[st.n - 1], st.tz[st.n - 1]);
    if (!fromHits.length || !toHits.length) continue;
    const fromHw = fromHits.some(h => isHighwayId(h.id)), toHw = toHits.some(h => isHighwayId(h.id));
    if (fromHw === toHw) continue;
    st.switchRamp = true;
    st.fromHits = fromHits;
    st.toHits = toHits;
    fromHits.sort((a, b) => (b.dir > 0 ? 1 : 0) - (a.dir > 0 ? 1 : 0) || a.route.idx - b.route.idx);
    toHits.sort((a, b) => (b.dir > 0 ? 1 : 0) - (a.dir > 0 ? 1 : 0) || a.route.idx - b.route.idx);
    st.fromRoute = fromHits[0].route;
    st.targetRoute = toHits[0].route;

    const fromQ = st.fromRoute, toQ = st.targetRoute;
    let iLeave = 0, hintF = fromHits[0].s;
    const maxLeave = (st.pre || 0) + Math.floor((st.rawN || st.n) * 0.42);
    for (let i = 0; i <= maxLeave; i++) {
      const p = fromQ.project(st.x[i], st.z[i], hintF); hintF = p.s;
      const fq = fromQ.frame(Math.max(0, Math.min(fromQ.length, p.s)));
      if (onPaved(fq, p.u, 0.5)) iLeave = i;
      else if (i > 4 + (st.pre || 0)) break;
    }
    let iJoin = st.n - 1, hintT = toHits[0].s;
    const minJoin = (st.pre || 0) + Math.ceil((st.rawN || st.n) * 0.58);
    for (let i = st.n - 1; i >= minJoin; i--) {
      const p = toQ.project(st.x[i], st.z[i], hintT); hintT = p.s;
      const fq = toQ.frame(Math.max(0, Math.min(toQ.length, p.s)));
      if (onPaved(fq, p.u, 0.5)) iJoin = i;
      else if (i < st.n - 5) break;
    }
    st.iLeave = iLeave;
    st.iJoin = iJoin;
    hintF = fromHits[0].s;
    for (let i = 0; i <= iLeave; i++) {
      const p = fromQ.project(st.x[i], st.z[i], hintF); hintF = p.s;
      st.y[i] = fromQ.frame(Math.max(0, Math.min(fromQ.length, p.s))).y;
    }
    hintT = toHits[0].s;
    for (let i = st.n - 1; i >= iJoin; i--) {
      const p = toQ.project(st.x[i], st.z[i], hintT); hintT = p.s;
      st.y[i] = toQ.frame(Math.max(0, Math.min(toQ.length, p.s))).y;
    }
    const yA = st.y[iLeave], yB = st.y[iJoin], span = Math.max(1, iJoin - iLeave);
    for (let i = iLeave + 1; i < iJoin; i++) {
      const t = (i - iLeave) / span, sm = t * t * (3 - 2 * t);
      st.y[i] = Math.max(st.groundY[i], yA + (yB - yA) * sm);
    }
    if (st.decel) placeDecelLane(st, fromQ);
    if (yB - yA > 1.5) {
      const mergeSpan = Math.min(20, Math.max(10, st.n - 1 - iJoin));
      const shiftEnd = Math.min(st.n - 1, iJoin + mergeSpan);
      let hT = null, hF = fromHits[0].s;
      for (let i = iLeave + 1; i < shiftEnd; i++) {
        const p = toQ.project(st.x[i], st.z[i], hT); hT = p.s;
        const fq = toQ.frame(Math.max(0, Math.min(toQ.length, p.s)));
        const stHalf = Math.max(-st.cs.left[i], st.cs.outer[i]);
        // beside the deck while the heights differ; where the ramp has reached the road's height it
        // runs flush over the shoulder as an acceleration / deceleration lane (user 2026-12-13: the
        // merge left a strip of open ground between ramp and road)
        const dyMain = Math.abs(st.y[i] - fq.y), kLift = Math.min(1, Math.max(0, (dyMain - 0.3) / 1.5));
        const flushU = fq.ownB + stHalf - 0.3;
        const minU = flushU + (fq.outer + stHalf + 0.5 - flushU) * kLift;
        const sg = p.u >= 0 ? 1 : -1;
        // also drawn in from just outside once level with the road, so no open strip remains
        const pullIn = Math.abs(p.u) >= minU && kLift < 1 && Math.abs(p.u) < minU + 8;
        if (Math.abs(p.u) < minU || pullIn) {
          let w = 1;
          if (i < iLeave + 4) { const a = (i - iLeave) / 4; w = a * a * (3 - 2 * a); }
          else if (i > iJoin) { const a = 1 - (i - iJoin) / mergeSpan; w = a * a * (3 - 2 * a); }
          if (pullIn) w *= 1 - kLift;
          let wantU = p.u + (sg * minU - p.u) * w;
          if (fromQ && fromQ !== toQ) {
            const pf = fromQ.project(st.x[i], st.z[i], hF); hF = pf.s;
            const ff = fromQ.frame(Math.max(0, Math.min(fromQ.length, pf.s)));
            if (ff.island > 0.6) {
              const maxInner = Math.max(minU, (sg > 0 ? ff.ownA : ff.oppA) + 1.2);
              if (Math.abs(wantU) > maxInner) wantU = sg * maxInner;
            }
          }
          st.x[i] = fq.x - fq.tz * wantU;
          st.z[i] = fq.z + fq.tx * wantU;
        }
      }
      if (st.accel) placeAccelLane(st, toQ);
      st.s[0] = 0;
      for (let i = 1; i < st.n; i++) st.s[i] = st.s[i - 1] + Math.hypot(st.x[i] - st.x[i - 1], st.z[i] - st.z[i - 1]);
      st.length = st.s[st.n - 1];
      for (let i = 0; i < st.n; i++) {
        const a = Math.max(0, i - 1), b = Math.min(st.n - 1, i + 1);
        const dx = st.x[b] - st.x[a], dz = st.z[b] - st.z[a], l = Math.hypot(dx, dz) || 1;
        st.tx[i] = dx / l; st.tz[i] = dz / l;
      }
      indexRoad(st);
    }

    tuckEnds(st, fromQ, fromHits[0].s, toQ, toHits[0].s);
    const connected = new Set([...fromHits.map(h => h.route), ...toHits.map(h => h.route)]);
    for (const Q of connected) Q.attachedRamps.push(st);
    for (const h of fromHits) {
      const kMid = Math.min(st.n - 1, Math.max(10, Math.round(st.n * 0.35)));
      const pMid = h.route.project(st.x[kMid], st.z[kMid], h.s);
      const side = (pMid.u - h.u) * h.dir >= 0 ? 1 : -1;
      const pLeave = h.route.project(st.x[iLeave], st.z[iLeave], h.s);
      const sEnd = pLeave.s + h.dir * 45;
      h.route.exitRamps.push({
        ramp: st, s: h.s, sEnd, u: h.u, dir: h.dir, side,
        interchange: st.strip.interchange || '', targetRoute: st.targetRoute,
      });
      h.route.gores.push({ sStart: h.s, sNose: pLeave.s, dir: h.dir, side, isExit: true, ramp: st });
      for (const j of h.route.junctions) {
        if (j.kind === 'interchange' && Math.abs(j.s - h.s) < 260) j.skipStub = true;
      }
    }
    for (const h of toHits) {
      const kMid = Math.max(0, Math.min(st.n - 1, Math.round(st.n * 0.65)));
      const pMid = h.route.project(st.x[kMid], st.z[kMid], h.s);
      const side = (pMid.u - h.u) * h.dir >= 0 ? 1 : -1;
      const pJoin = h.route.project(st.x[iJoin], st.z[iJoin], h.s);
      h.route.gores.push({ sStart: h.s, sNose: pJoin.s, dir: h.dir, side, isExit: false, ramp: st });
      for (const j of h.route.junctions) {
        if (j.kind === 'interchange' && Math.abs(j.s - h.s) < 260) j.skipStub = true;
      }
    }
  }
  for (const Q of mainRoutes) {
    Q.exitRamps.sort((a, b) => a.s - b.s);
    Q.overheadGantries = [];
    for (const ex of Q.exitRamps) {
      const pushG = (sAt, spec) => {
        if (sAt > 40 && sAt < Q.length - 40) Q.overheadGantries.push({ s: sAt, dir: ex.dir, side: ex.side, ...spec });
      };
      if (isHighwayId(Q.id)) {
        const toHeping = (Q.id === 'highway' && ex.dir > 0) || (Q.id === 'highway-north' && ex.dir < 0);
        const mainDest = toHeping ? '高雄 · 左營' : '燕巢 · 旗山';
        const mainEn = toHeping ? 'Kaohsiung / Zuoying' : 'Yanchao / Qishan';
        const exitTitle = toHeping ? '仁武 · 大社' : '仁武 · 大樹';
        pushG(ex.s - ex.dir * 1000, { kind: 'hw-advance', dist: '1 km', exitNo: '6', shield: '10', mainDest, mainEn, exitTitle, exitSub: '澄觀路（國10下）', exitEn: 'Renwu' });
        pushG(ex.s - ex.dir * 500, { kind: 'hw-advance', dist: '500 m', exitNo: '6', shield: '10', mainDest, mainEn, exitTitle, exitSub: '澄觀路（國10下）', exitEn: 'Renwu' });
        pushG(ex.s - ex.dir * 260, { kind: 'cms', shield: '10', lines: ['前方 仁武出口 250 m', toHeping ? '往市區／國10下 請靠右行駛' : '往仁武／國10下 請靠右行駛'] });
        pushG(ex.s - ex.dir * 25, { kind: 'hw-exit', exitNo: '6', shield: '10', mainDest, mainEn, exitTitle, exitSub: '澄觀路（國10下）', exitEn: 'Renwu' });
      } else {
        const toHeping = ex.dir > 0;
        const fwTitle = toHeping ? '國道10號 西向' : '國道10號 東向';
        const fwSub = toHeping ? '往 左營 · 高雄' : '往 燕巢 · 旗山';
        const sfTitle = '澄觀路（國10下）';
        const sfSub = toHeping ? '往 民族一路 · 和平' : '往 鳳東路 · 燕巢';
        pushG(ex.s - ex.dir * 300, { kind: 'sf-advance', dist: '300 m', shield: '10', fwTitle, fwSub, sfTitle, sfSub });
        pushG(ex.s - ex.dir * 22, { kind: 'sf-enter', shield: '10', fwTitle, fwSub, sfTitle, sfSub });
      }
    }
  }
  for (const st of roads) {
    if (st.full || !st.switchRamp) continue;
    const isExit = st.y[0] > st.y[st.n - 1] + 2;
    const sMid = Math.round(st.length * 0.44);
    st.overheadGantries = [isExit
      ? { kind: 'ramp-exit', s: sMid, dir: 1, title: '仁武出口匝道', sub: '前方匯入 澄觀路（國10下）', note: '減速慢行', speed: 40 }
      : { kind: 'ramp-enter', s: sMid, dir: 1, title: '國道10號 入口匝道', sub: '前方匯入 國10 主線', note: '注意匯流 · 加速併入', shield: '10' }];
  }
  // Dingjin System Interchange overhead gantries (2026-12-28): dual-panel advance/exit boards, CMS,
  // and ramp boards at the main freeway splits and Dazhong exits/entrance (model approximation).
  {
    const byId = Object.fromEntries(roads.map(r => [r.id, r]));
    const addG = (id, list) => {
      const r = byId[id]; if (!r) return;
      if (!r.overheadGantries) r.overheadGantries = [];
      for (const g of list) if (g.s > 20 && g.s < r.length - 20) r.overheadGantries.push(g);
    };
    // 國10 西向 → 鼎金系統 (highway, dir +1): split to 國1 南下/北上 at ~16170, then 國1 南/北 split at ~16413
    addG('highway', [
      { s: 15150, dir: 1, side: 1, kind: 'hw-advance', dist: '1 km', exitNo: '1', shield: '10', mainDest: '左營 · 大中路', mainEn: 'Zuoying / Dazhong', exitTitle: '鼎金系統', exitSub: '國道1號 南下 · 北上' },
      { s: 15680, dir: 1, side: 1, kind: 'hw-advance', dist: '500 m', exitNo: '1', shield: '10', mainDest: '左營 · 大中路', mainEn: 'Zuoying / Dazhong', exitTitle: '鼎金系統', exitSub: '國道1號 南下 高雄' },
      { s: 15930, dir: 1, side: 1, kind: 'cms', shield: '10', lines: ['前方 鼎金系統 250 m', '往國1南下請靠右 · 往大中路直行'] },
      { s: 16165, dir: 1, side: 1, kind: 'hw-exit', exitNo: '1', shield: '10', mainDest: '左營 · 大中路', mainEn: 'Zuoying / Dazhong', exitTitle: '國道1號', exitSub: '高雄 · 楠梓 · 鼎金系統' },
      { s: 16370, dir: 1, side: 1, kind: 'hw-exit', exitNo: '1A', shield: '1', mainDest: '高雄 · 國1南', mainEn: 'Kaohsiung (Fwy 1 S)', exitTitle: '楠梓 · 台南', exitSub: '國道1號 北上' },
      // 國1 北上 → 鼎金系統 (highway, dir -1): northbound lanes are drawn by highway up to ~18000
      { s: 19000, dir: -1, side: 1, kind: 'hw-advance', dist: '1 km', exitNo: '362', shield: '1', mainDest: '楠梓 · 台南', mainEn: 'Nanzi / Tainan', exitTitle: '鼎金系統', exitSub: '國道10號 燕巢 · 左營' },
      { s: 18500, dir: -1, side: 1, kind: 'hw-advance', dist: '500 m', exitNo: '362', shield: '1', mainDest: '楠梓 · 台南', mainEn: 'Nanzi / Tainan', exitTitle: '鼎金系統', exitSub: '國道10號 東向 燕巢' },
      { s: 18250, dir: -1, side: 1, kind: 'cms', shield: '1', lines: ['前方 鼎金系統 250 m', '往國10 燕巢／左營 請靠右行駛'] },
      { s: 18020, dir: -1, side: 1, kind: 'hw-exit', exitNo: '362', shield: '1', mainDest: '楠梓 · 台南', mainEn: 'Nanzi / Tainan', exitTitle: '國道10號', exitSub: '燕巢 · 旗山 · 左營' },
    ]);
    // 國1 北上 → 國10 東向匝道 (highway-north, unshadowed elevated ramp)
    addG('highway-north', [
      { s: 7150, dir: 1, side: 1, kind: 'ramp-enter', title: '國道10號 東向', sub: '往 仁武 · 燕巢 · 旗山', note: '注意匯流 · 加速併入', shield: '10' },
    ]);
    // 國10 西向過鼎金 → 下大中一路 / 大中二路 (interchange strips)
    addG('ix:625705853-1090437686', [
      { s: 380, dir: 1, side: 1, kind: 'hw-advance', dist: '300 m', exitNo: '1', shield: '10', mainDest: '左營端', mainEn: 'Zuoying End', exitTitle: '大中一路', exitSub: '民族一路 · 國10下' },
    ]);
    addG('ix:564730367-3472884127', [
      { s: 85, dir: 1, side: 1, kind: 'hw-exit', exitNo: '1', shield: '10', mainDest: '左營端', mainEn: 'Zuoying End', exitTitle: '大中一路', exitSub: '民族一路 · 國10下' },
    ]);
    addG('ix:340081689-2984391065', [
      { s: 110, dir: 1, side: 1, kind: 'ramp-exit', title: '大中一路 出口匝道', sub: '前方銜接 大中一路 · 民族一路', note: '長下坡 · 減速慢行', speed: 40 },
    ]);
    addG('ix:340081690-2204725528', [
      { s: 195, dir: 1, side: 1, kind: 'hw-exit', exitNo: '0', shield: '10', mainDest: '左營端', mainEn: 'Zuoying End', exitTitle: '大中二路', exitSub: '民族一路 · 自由路' },
    ]);
    addG('ix:277512777-262678398', [
      { s: 200, dir: 1, side: 1, kind: 'ramp-exit', title: '大中二路 出口匝道', sub: '前方銜接 大中二路 · 民族一路', note: '減速慢行', speed: 40 },
    ]);
    // 大中一路東向 → 上國10 東向入口匝道（含民族一路北上接近大中一路口的地面藍綠雙牌門架）
    // 以及大中一路西向接近民族一路口的雙藍方向門架（2026-12-30）
    addG('surface-n10', [
      { s: 17860, dir: 1, side: 1, kind: 'sf-advance', bothBlue: true, dist: '100 m', fwTitle: '民族一路 南下', fwSub: '往 和平校區 · 建國路', fwNote: '↙ 左轉  100 m', sfTitle: '大中二路 西向', sfSub: '往 高雄榮總 · 左營' },
      { s: 18200, dir: -1, side: 1, kind: 'sf-advance', dist: '250 m', shield: '10', fwTitle: '國道10號 東向', fwSub: '往 仁武 · 燕巢', sfTitle: '大中一路（國10下）', sfSub: '往 澄觀路 · 燕巢' },
      { s: 18015, dir: -1, side: 1, kind: 'sf-enter', shield: '10', fwTitle: '國道10號 東向', fwSub: '右轉大中一路上匝道', sfTitle: '大中一路（國10下）', sfSub: '右轉快車道 · 外側機慢車道' },
      { s: 17915, dir: -1, side: 1, kind: 'sf-enter', shield: '10', fwTitle: '國道10號（禁行機車）', fwSub: '靠左上匝道 · 往 國1南下 / 仁武', sfTitle: '大中一路 平面 · 機慢車道', sfSub: '直行快車道 · 靠右機慢車道' },
    ]);
    addG('ix:25303532-261763594', [
      { s: 160, dir: 1, side: 1, kind: 'ramp-enter', title: '國道10號 入口匝道', sub: '往 仁武 · 燕巢 · 旗山', note: '注意匯流 · 加速併入', shield: '10' },
    ]);
  }

  // --- shadows: routes on higher-priority routes ---------------------------------------------
  for (const R of roads) {
    if (!R.full || R.idx === 0) continue;
    for (let i = 0; i < R.n; i++) {
      const near = nearSamples(R.x[i], R.z[i], 24, Q => Q.full && Q.idx < R.idx);
      for (const [qi, [k]] of near) {
        const Q = roads[qi], { s, u, f } = locate(Q, R.x[i], R.z[i], k);
        if (s < 0 || s > Q.length) continue;
        const par = Math.abs(R.tx[i] * f.tx + R.tz[i] * f.tz);
        const half = Math.max(f.outer, -f.left), rHalf = Math.max(R.cs.outer[i], -R.cs.left[i]);
        // on it: centred on it, or (a carriageway peeling off it, user 2026-12-20) its whole paved width inside it
        const inside = u - rHalf >= f.left - 0.3 && u + rHalf <= f.outer + 0.3;
        if (Math.abs(R.y[i] - f.y) <= 0.8 && par >= 0.90 && (Math.abs(u) <= Math.max(3.5, half * 0.48) && rHalf <= half + 4 || inside)) {
          R.shadow[i] = 1; R.shadowBy[i] = qi;
          R.flags.skipSurface[i] = 1; R.flags.noPier[i] = 1;
          break;
        }
        // Same-level junction / diverge seam between two main routes: open overlapping rails/medians
        // and register a cross-route switchZone so the player can freely steer onto the other route.
        if (Math.abs(R.y[i] - f.y) < 1.2 && Math.abs(u) <= half + rHalf + 3.0) {
          const qiF = f.i;
          if (u + rHalf >= f.outer - 1.5 && u - rHalf <= f.outer + 3.0) {
            for (let m = Math.max(0, qiF - 4); m <= Math.min(Q.n - 1, qiF + 4); m++) Q.flags.noRailR[m] = 1;
          }
          if (u - rHalf <= f.left + 1.5 && u + rHalf >= f.left - 3.0) {
            for (let m = Math.max(0, qiF - 4); m <= Math.min(Q.n - 1, qiF + 4); m++) Q.flags.noRailL[m] = 1;
          }
          if (f.island > 0.6 && Math.abs(u) < islandHalf(f, u) + rHalf + 1.0) {
            for (let m = Math.max(0, qiF - 3); m <= Math.min(Q.n - 1, qiF + 3); m++) { Q.flags.box[m] = 1; Q.flags.rampBox[m] = 0; }
          }
          if (R.cs.island[i] > 0.6) {
            for (let m = Math.max(0, i - 3); m <= Math.min(R.n - 1, i + 3); m++) { R.flags.box[m] = 1; R.flags.rampBox[m] = 0; }
          }
          // Suppress duplicate overlapping asphalt inside Q's paved carriageway on diverge wedges
          if (Math.abs(R.y[i] - f.y) < 0.35 && onPaved(f, u, -0.5) && par > 0.78) {
            R.flags.skipSurface[i] = 1;
          }
          if (u >= 0) Q.switchZones.push({ s, uSide: 1, targetRoad: R });
          if (u <= 0) Q.switchZones.push({ s, uSide: -1, targetRoad: R });
          const pr = R.project(f.x, f.z, R.s[i]);
          if (pr.u >= 0) R.switchZones.push({ s: R.s[i], uSide: 1, targetRoad: Q });
          if (pr.u <= 0) R.switchZones.push({ s: R.s[i], uSide: -1, targetRoad: Q });
        }
      }
    }
  }
  // A route shadowed by one road with short breaks (two centre lines a few metres apart wander in
  // and out of the test) would draw its surface and markings over the other road in each break
  // (user 2026-12-13: overlapping pavement and markings on the surface roads): close breaks up to
  // ~40 m between runs drawn by the same road.
  for (const R of roads) {
    if (!R.full || R.idx === 0) continue;
    let last = -1;
    for (let i = 0; i < R.n; i++) {
      if (!R.shadow[i]) continue;
      if (last >= 0 && i - last > 1 && i - last <= 11 && R.shadowBy[i] === R.shadowBy[last]) {
        const Q = roads[R.shadowBy[i]];
        let ok = true;
        for (let j = last + 1; j < i && ok; j++) {
          const p = Q.project(R.x[j], R.z[j], null);
          const f = Q.frame(Math.max(0, Math.min(Q.length, p.s)));
          ok = Math.abs(R.y[j] - f.y) <= 1.0 && p.u >= f.left - 1 && p.u <= f.outer + 1;
        }
        if (ok) for (let j = last + 1; j < i; j++) { R.shadow[j] = 1; R.shadowBy[j] = R.shadowBy[i]; R.flags.skipSurface[j] = 1; R.flags.noPier[j] = 1; }
      }
      last = i;
    }
  }
  // Merge adjacent switchZones per road into compact [s0, s1] intervals
  for (const Q of mainRoutes) {
    const raw = Q.switchZones;
    raw.sort((a, b) => a.targetRoad.idx - b.targetRoad.idx || a.uSide - b.uSide || a.s - b.s);
    const merged = [];
    for (const z of raw) {
      const prev = merged[merged.length - 1];
      if (prev && prev.targetRoad === z.targetRoad && prev.uSide === z.uSide && z.s <= prev.s1 + 35) {
        prev.s1 = Math.max(prev.s1, z.s);
      } else {
        merged.push({ s0: z.s - 25, s1: z.s + 25, uSide: z.uSide, targetRoad: z.targetRoad });
      }
    }
    Q.switchZones = merged;
  }

  // --- a ramp landing in a planted median (e.g. 鼎金 → 大中一路) opens the island there ------------
  for (const st of roads) {
    if (st.full) continue;
    for (const [k0, step] of [[0, 1], [st.n - 1, -1]]) {
      for (const [qi, [k]] of nearSamples(st.x[k0], st.z[k0], 40, Q => Q.full)) {
        const Q = roads[qi];
        let lo = Infinity, hi = -Infinity;
        for (let i = k0; i >= 0 && i < st.n; i += step) {
          const { s, u, f } = locate(Q, st.x[i], st.z[i], k);
          if (s < 0 || s > Q.length || !(f.island > 0.6) || Math.abs(u) > islandHalf(f, u) || Math.abs(st.y[i] - f.y) > 1.5) break;
          lo = Math.min(lo, s); hi = Math.max(hi, s);
        }
        if (hi - lo < 4) continue;
        for (let i = Q.indexAt(lo - 12); i < Q.n && Q.s[i] <= hi + 12; i++) { Q.flags.box[i] = 1; Q.flags.rampBox[i] = 0; }
      }
    }
  }
  // Minzu/Dazhong merge seam (2026-12-28): surface-n10 turns left from 大中一路 onto 民族一路 and
  // converges with surface over ~70 m. Shadow the single corner sample where both drew two-way
  // 民族一路 3.9 m apart, and keep surface-n10's median flush until the centrelines align so it does
  // not cut into surface's inner lane.
  {
    const sfn = roads.find(r => r.id === 'surface-n10'), sf = roads.find(r => r.id === 'surface');
    if (sfn && sf) {
      for (let k = sfn.indexAt(17950); k <= sfn.indexAt(17965); k++) {
        const p = sf.project(sfn.x[k], sfn.z[k], null), i = sf.indexAt(p.s);
        if (sf.shadow[i] || !sf.shadow[Math.min(sf.n - 1, i + 1)]) continue;
        if (Math.hypot(sfn.x[k] - sf.x[i], sfn.z[k] - sf.z[i]) < 4.5 && Math.abs(sfn.tx[k] * sf.tx[i] + sfn.tz[k] * sf.tz[i]) > 0.9) {
          sf.shadow[i] = 1; sf.shadowBy[i] = sfn.idx; sf.flags.skipSurface[i] = 1; sf.flags.noPier[i] = 1;
        }
      }
      for (let i = sfn.indexAt(17970); i <= sfn.indexAt(18020); i++) {
        if (sfn.cs.island[i] > 0.6) { sfn.flags.box[i] = 1; sfn.flags.rampBox[i] = 0; }
      }
    }
  }
  // 鼎金 國1 北上過鼎金 (2026-12-28): the northbound mainline past 鼎金 and the ramps feeding only
  // into it end at the model boundary with no return; keep them drawn for scenery/traffic but block
  // player entry (N1 northbound main traffic is guided right onto 國10 eastbound in drive.js).
  const DINGJIN_N1N_BG = new Set([
    '625705852-1090437786', '210397789-5440443321', '93838306-1090437784',
    '93838303-1090437788', '625705856-493930831',
  ]);
  // 鼎金 往鼎力路／鼎力陸橋 (2026-12-30): 11 m dead-end onto unmodeled surface road; keep rendered, block entry.
  const DINGJIN_DINGLI_BG = new Set([
    '361134897-2204725294', '816123215-7205175048',
  ]);
  for (const st of roads) {
    if (!st.full && DINGJIN_N1N_BG.has(st.strip.id)) {
      st.bgOnly = true;
      st.bgOnlyMsg = '⛔ 國1北上過鼎金（往楠梓）不在模型範圍內';
    } else if (!st.full && DINGJIN_DINGLI_BG.has(st.strip.id)) {
      st.bgOnly = true;
      st.bgOnlyMsg = '⛔ 往鼎力路／鼎力陸橋不在模型範圍內';
    }
  }
  // --- 燕巢交流道 & 台22×嘉保路 integration (user 2026-12-20): remove broken short stubs at 台22,
  //     connect all Yanchao C-D & south connectors seamlessly, mark off-route Yanchao strips bgOnly,
  //     keep all freeway mainlines continuous, and build realistic parallel acceleration/deceleration tapers.
  let hwnShift = 0;
  if (!singleRoute) {
    const hw = roads.find(r => r.id === 'highway'), hwn = roads.find(r => r.id === 'highway-north');
    for (const st of roads) {
      if (!st.full && st.strip.interchange === '燕巢交流道') st.bgOnly = true;
    }
    if (hw) {
      const ebMain = roads.find(r => r.id === 'ix:277513832-1674673293');
      const wbMain = roads.find(r => r.id === 'ix:397131196-1674673371');
      if (ebMain && ebMain.n > 40) {
        const p0 = hw.project(ebMain.x[0], ebMain.z[0], null);
        const dy0 = hw.frame(Math.max(0, Math.min(hw.length, p0.s))).y - ebMain.y[0];
        if (Math.abs(dy0) > 0.05 && Math.abs(dy0) < 2.0) {
          for (let i = 0; i < 36; i++) {
            const a = 1 - i / 36, w = a * a * (3 - 2 * a);
            ebMain.y[i] += dy0 * w;
          }
        }
      }
      // Clean box & curb suppression where highway turns right off 台22 onto 嘉保路
      for (let i = hw.indexAt(5160); i <= hw.indexAt(5200); i++) {
        hw.flags.box[i] = 1; hw.flags.noWalkL[i] = 1;
      }
      // Keep 嘉保路 north (hw s=5320..5412) at full 2+2 width, then smoothly taper into the fork (5412..5476)
      const iJ0 = hw.indexAt(5320), iJ1 = hw.indexAt(5412), iJ2 = hw.indexAt(5476);
      const jL = hw.cs.left[iJ0], jO = hw.cs.outer[iJ0], jA = hw.cs.ownA[iJ0], jB = hw.cs.ownB[iJ0];
      for (let i = iJ0; i <= iJ2; i++) {
        const t = i <= iJ1 ? 0 : (i - iJ1) / Math.max(1, iJ2 - iJ1), w = 1 - t * t * (3 - 2 * t);
        hw.cs.outer[i] = hw.cs.outer[i] + Math.max(0, jO - hw.cs.outer[i]) * w;
        hw.cs.left[i] = hw.cs.left[i] + Math.min(0, jL - hw.cs.left[i]) * w;
        hw.cs.ownA[i] = hw.cs.ownA[i] + Math.max(0, jA - hw.cs.ownA[i]) * w;
        hw.cs.ownB[i] = hw.cs.ownB[i] + Math.max(0, jB - hw.cs.ownB[i]) * w;
        hw.cs.opp[i] = Math.max(hw.cs.opp[i], w);
      }
      // Lock highway to full 6-lane 國10 width from s=6260 onward (handoff from wbMain + ebMain)
      const iFullA = hw.indexAt(6260), iFullB = hw.indexAt(6284);
      const refL = hw.cs.left[iFullB], refO = hw.cs.outer[iFullB], refA = hw.cs.ownA[iFullB], refB = hw.cs.ownB[iFullB];
      for (let i = iFullA; i < iFullB; i++) {
        hw.cs.outer[i] = refO; hw.cs.left[i] = refL;
        hw.cs.ownA[i] = refA; hw.cs.ownB[i] = refB; hw.cs.opp[i] = 1;
      }
      // Gore markings on wbMain & ebMain at Yanchao physical noses
      if (wbMain) {
        wbMain.gores = wbMain.gores || [];
        const fNoseW = hw.frame(6010), pW = wbMain.project(fNoseW.x, fNoseW.z, null);
        wbMain.gores.push({ sStart: pW.s + 40, sNose: pW.s, dir: 1, side: 1, isExit: false, ramp: hw });
      }
      if (ebMain && hwn) {
        ebMain.gores = ebMain.gores || [];
        const fNoseE = hwn.frame(18532 + hwn.length - 24705.6), pE = ebMain.project(fNoseE.x, fNoseE.z, null);
        ebMain.gores.push({ sStart: pE.s - 40, sNose: pE.s, dir: 1, side: 1, isExit: true, ramp: hwn });
      }
    }
    if (hwn) {
      // Distances near 燕巢 below were read on the 24698.6 m line (7 m more since the 嘉保路 corner, user 2026-12-27); keep them at the same distance from
      // the Yanchao end when the Kaohsiung end of the route changes length (user 2026-12-22).
      hwnShift = hwn.length - 24705.6;
      // Smooth highway-north south exit left-turn (s=18828..18892) from R=25 m to R>=38 m
      const iA = Math.max(2, hwn.indexAt(18828 + hwnShift)), iB = Math.min(hwn.n - 3, hwn.indexAt(18892 + hwnShift));
      for (let pass = 0; pass < 6; pass++) {
        const nx = hwn.x.slice(iA, iB + 1), nz = hwn.z.slice(iA, iB + 1);
        for (let k = 1; k < nx.length - 1; k++) {
          const i = iA + k;
          nx[k] = 0.25 * hwn.x[i - 1] + 0.5 * hwn.x[i] + 0.25 * hwn.x[i + 1];
          nz[k] = 0.25 * hwn.z[i - 1] + 0.5 * hwn.z[i] + 0.25 * hwn.z[i + 1];
        }
        for (let k = 1; k < nx.length - 1; k++) { hwn.x[iA + k] = nx[k]; hwn.z[iA + k] = nz[k]; }
      }
      for (let i = Math.max(0, iA - 2); i <= Math.min(hwn.n - 1, iB + 2); i++) {
        const a = Math.max(0, i - 1), b = Math.min(hwn.n - 1, i + 1);
        const dx = hwn.x[b] - hwn.x[a], dz = hwn.z[b] - hwn.z[a], l = Math.hypot(dx, dz) || 1;
        hwn.tx[i] = dx / l; hwn.tz[i] = dz / l;
      }
      for (let i = Math.max(1, iA - 2); i <= Math.min(hwn.n - 2, iB + 2); i++) {
        const ds = Math.hypot(hwn.x[i + 1] - hwn.x[i - 1], hwn.z[i + 1] - hwn.z[i - 1]) || 1;
        hwn.curv[i] = (hwn.tx[i - 1] * hwn.tz[i + 1] - hwn.tz[i - 1] * hwn.tx[i + 1]) / ds;
      }
      // Snap both south 嘉保路 connectors AND the SE C-D entrance ramp (1541008526) flush onto smoothed hwn
      for (const [cid, atEnd, sAnchor] of [['ix:cn-6041945282-2152888118', true, 18871], ['ix:cn-6041945687-2152888118', false, 18877]]) {
        const fJoin = hwn.frame(sAnchor + hwnShift);
        const c = roads.find(r => r.id === cid);
        if (!c || c.n < 16) continue;
        const kEnd = atEnd ? c.n - 1 : 0;
        const dx0 = fJoin.x - c.x[kEnd], dz0 = fJoin.z - c.z[kEnd], dy0 = fJoin.y - c.y[kEnd];
        for (let k = 0; k < 16; k++) {
          const i = atEnd ? c.n - 1 - k : k;
          const a = 1 - k / 16, w = a * a * (3 - 2 * a);
          c.x[i] += dx0 * w; c.z[i] += dz0 * w; c.y[i] += dy0 * w;
        }
        indexRoad(c);
      }
      const seA = roads.find(r => r.id === 'ix:1541008526-2152888116');
      const seB = roads.find(r => r.id === 'ix:1541008526-14028874861');
      if (seA && seB) {
        const fSe = hwn.frame(18883 + hwnShift);
        const dx0 = fSe.x - seA.x[0], dz0 = fSe.z - seA.z[0], dy0 = fSe.y - seA.y[0];
        const tot = seA.n - 1 + 12;
        for (let i = 0; i < seA.n; i++) {
          const a = 1 - i / tot, w = a * a * (3 - 2 * a);
          seA.x[i] += dx0 * w; seA.z[i] += dz0 * w; seA.y[i] += dy0 * w;
        }
        for (let i = 0; i < Math.min(12, seB.n); i++) {
          const a = 1 - (seA.n - 1 + i) / tot, w = a * a * (3 - 2 * a);
          seB.x[i] += dx0 * w; seB.z[i] += dz0 * w; seB.y[i] += dy0 * w;
        }
        indexRoad(seA); indexRoad(seB);
      }
      // Level NE C-D exit ramp (1081659755) smoothly onto 嘉保路 northbound elevation
      const neExit = roads.find(r => r.id === 'ix:1081659755-6041945693');
      if (neExit && neExit.n > 28) {
        for (let k = 0; k < 26; k++) {
          const i = neExit.n - 1 - k;
          const p = hwn.project(neExit.x[i], neExit.z[i], null);
          const fh = hwn.frame(Math.max(0, Math.min(hwn.length, p.s)));
          const a = 1 - k / 26, w = a * a * (3 - 2 * a);
          neExit.y[i] += (fh.y - neExit.y[i]) * w;
        }
      }
    }
    // Remove all short stubs at 台22×嘉保路×義大路 ([-3718.5, 2334]) and phantom stubs at 燕巢 bridge
    for (const Q of mainRoutes) {
      for (const j of Q.junctions) {
        const fj = Q.frame(j.s);
        if (!j.legSpec && Math.hypot(fj.x - (-3718.5), fj.z - 2334.0) < 35) j.skipStub = true;   // (the reviewed junction there draws 義大路 whole)
        if (Q.id === 'highway-north' && (Math.abs(j.s - 18856 - hwnShift) < 25 || Math.abs(j.s - 18964 - hwnShift) < 25)) j.skipStub = true;
      }
    }
  }

  // --- strips against the routes: hidden where completely covered by a route at the same level -
  for (const st of roads) {
    if (st.full) continue;
    for (let i = 0; i < st.n; i++) {
      const near = nearSamples(st.x[i], st.z[i], 60, Q => Q.full);
      const stripHalf = Math.max(-st.cs.left[i], st.cs.outer[i]);
      for (const [qi, [k]] of near) {
        const Q = roads[qi], { s, u, f } = locate(Q, st.x[i], st.z[i], k);
        if (s < -2 || s > Q.length + 2 || Q.shadow[f.i]) continue;   // not drawn here: its drawing road decides
        const sy = st.y[i], dy = Math.abs(sy - f.y);
        if (sy >= f.y - 1.0 && u >= f.left - stripHalf - 2.5 && u <= f.outer + stripHalf + 2.5) st.flags.noPier[i] = 1;
        if (dy >= 3.0 || u < f.left - stripHalf - 4 || u > f.outer + stripHalf + 4) continue;
        if (u >= f.left - stripHalf * 0.5 && u <= f.outer + stripHalf * 0.5) st.flags.noMedian[i] = 1;
        const onIsland = f.island > 0.6 && !f.box && Math.abs(u) < islandHalf(f, u) - 0.5;
        if (st.switchRamp) {
          if ((i <= st.iLeave || i >= st.iJoin) && dy < 0.15 && onPaved(f, u, -0.4)) {
            st.flags.skipSurface[i] = 1;
            if (st.shadowBy[i] < 0 || qi < st.shadowBy[i]) { st.shadow[i] = 1; st.shadowBy[i] = qi; }
          }
          if (dy < 0.85) {
            const [lx, lz] = st.point(i, st.cs.left[i]), pl = Q.project(lx, lz, s);
            if (onPaved(f, pl.u, 0.3)) st.flags.noRailL[i] = 1;
            const [rx, rz] = st.point(i, st.cs.outer[i]), pr = Q.project(rx, rz, s);
            if (onPaved(f, pr.u, 0.3)) st.flags.noRailR[i] = 1;
          }
          if (dy < 1.0) {
            const qiF = f.i;
            if (u + stripHalf >= f.outer - 1.8 && u - stripHalf <= f.outer + 1.8) {
              for (let m = Math.max(0, qiF - 4); m <= Math.min(Q.n - 1, qiF + 4); m++) Q.flags.noRailR[m] = 1;
            }
            if (u - stripHalf <= f.left + 1.8 && u + stripHalf >= f.left - 1.8) {
              for (let m = Math.max(0, qiF - 4); m <= Math.min(Q.n - 1, qiF + 4); m++) Q.flags.noRailL[m] = 1;
            }
            if (f.island > 0.6 && Math.abs(u) < islandHalf(f, u) + stripHalf + 0.8 && Math.abs(u) > islandHalf(f, u) - 4.5) {
              for (let m = Math.max(0, qiF - 3); m <= Math.min(Q.n - 1, qiF + 3); m++) { if (!Q.flags.box[m]) Q.flags.rampBox[m] = 1; Q.flags.box[m] = 1; cutIsland(Q, m, u, stripHalf); }
            }
          }
        } else {
          // Freeway mainlines are NEVER chopped by narrower ramp/transition stretches:
          // Q only covers a mainline strip where Q is full twin-carriageway AND contains both edges of st.
          const parS = Math.abs(st.tx[i] * f.tx + st.tz[i] * f.tz);
          const isYcMain = st.strip.id === '397131196-1674673371' || st.strip.id === '277513832-1674673293';
          let coversMain;
          if (isYcMain) {
            coversMain = Q.id === 'highway' && s >= 6266;
          } else if (st.strip.kind === 'mainline') {
            coversMain = Q.id === 'highway' && Q.cs.opp[f.i] > 0.98 && u - stripHalf >= f.left - 0.85 && u + stripHalf <= f.outer + 0.85;
          } else if (st.strip.kind === 'connector' || st.strip.id === '1541008526-2152888116' || parS < 0.68) {
            coversMain = u >= f.left + 1.2 && u <= f.outer - 1.2;
          } else {
            coversMain = u - stripHalf >= f.left - 0.12 && u + stripHalf <= f.outer + 0.12;
          }
          if (dy < 1.2 && !onIsland && coversMain) {
            st.flags.skipSurface[i] = 1;
            if (st.shadowBy[i] < 0 || qi < st.shadowBy[i]) { st.shadow[i] = 1; st.shadowBy[i] = qi; }
          }
          // (a carriageway drawn by Q lies inside its edges and opens nothing: 國10's viaduct had no parapets, 2026-12-22)
          if (st.strip.kind === 'mainline' && !(coversMain && !onIsland) && dy < 1.2 && u >= f.left - stripHalf - 2.0 && u <= f.outer + stripHalf + 2.0) {
            const qiF = f.i;
            if (u < 0) for (let m = Math.max(0, qiF - 3); m <= Math.min(Q.n - 1, qiF + 3); m++) Q.flags.noRailL[m] = 1;
            else for (let m = Math.max(0, qiF - 3); m <= Math.min(Q.n - 1, qiF + 3); m++) Q.flags.noRailR[m] = 1;
          }
          const lap = st.strip.kind === 'mainline' ? 0.85 : 1.2;   // (as coversMain: from there on it is drawn, with its own rail)
          const [lx, lz] = st.point(i, st.cs.left[i]), pl = Q.project(lx, lz, s);
          if (pl.u >= f.left - lap && pl.u <= f.outer + lap) st.flags.noRailL[i] = 1;
          const [rx, rz] = st.point(i, st.cs.outer[i]), pr = Q.project(rx, rz, s);
          if (pr.u >= f.left - lap && pr.u <= f.outer + lap) st.flags.noRailR[i] = 1;
        }
      }
    }
  }

  // --- strips on other strips at their level ---------------------------------------------------
  const RANK = { mainline: 0, ramp: 1, connector: 2, bypass: 2 };
  for (const st of roads) {
    if (st.full || st.strip.kind === 'mainline') continue;
    const conn = st.strip.kind === 'connector' || st.strip.kind === 'bypass';
    for (let i = 0; i < st.n; i++) {
      if (st.shadow[i]) continue;
      const h = Math.max(-st.cs.left[i], st.cs.outer[i]);
      for (const [qi, [k]] of nearSamples(st.x[i], st.z[i], 40, (Q, j) => !Q.full && RANK[Q.strip.kind] < RANK[st.strip.kind] && !Q.shadow[j])) {
        const Q = roads[qi], { s, u, f } = locate(Q, st.x[i], st.z[i], k);
        if (s < -2 || s > Q.length + 2 || Math.abs(st.y[i] - f.y) > (conn ? 1.0 : 0.75)) continue;
        const parS = Math.abs(st.tx[i] * f.tx + st.tz[i] * f.tz);
        const inside = (conn || parS < 0.68)
          ? (u >= f.left + 1.2 && u <= f.outer - 1.2)
          : (u - h >= f.left - 0.12 && u + h <= f.outer + 0.12);
        if (inside) {
          st.shadow[i] = 1; st.shadowBy[i] = qi; st.flags.skipSurface[i] = 1;
          break;
        }
      }
    }
  }

  // --- Universal real-world ramp acceleration/deceleration taper & barrier opening -------------
  if (!singleRoute) {
    const ensureDraw = r => {
      if (!r.drawLeft) {
        r.drawLeft = Float32Array.from(r.cs.left);
        r.drawOuter = Float32Array.from(r.cs.outer);
        r.trimL = new Uint8Array(r.n);
        r.trimR = new Uint8Array(r.n);
      }
    };
    const openHostRail = (M, iM, rightSide, span = 3) => {
      const arr = rightSide ? M.flags.noRailR : M.flags.noRailL;
      for (let m = Math.max(0, iM - span); m <= Math.min(M.n - 1, iM + span); m++) arr[m] = 1;
    };
    const trimSampleAgainst = (R, i, M, fM, uC, cosT, keepOppHalf = false) => {
      const mL = M.drawLeft ? M.drawLeft[fM.i] : fM.left;
      const mO = M.drawOuter ? M.drawOuter[fM.i] : fM.outer;
      const curL = keepOppHalf ? Math.max(0, R.drawLeft[i]) : R.drawLeft[i], curO = R.drawOuter[i];
      const uA = uC + curL * cosT, uB = uC + curO * cosT;
      const uMin = Math.min(uA, uB), uMax = Math.max(uA, uB);
      const onIsland = fM.island > 0.6 && !fM.box && Math.abs(uC) < islandHalf(fM, uC) - 0.3;
      if (onIsland) return false;
      const same1LRamp = !R.switchRamp && !R.full && M.full && Math.round(M.lanes[fM.i]) <= 1 && Math.round(R.lanes[i]) <= 1 && Math.abs(uC) < 1.8;
      const tol = (R.switchRamp || R.full) ? 0.12 : (same1LRamp ? 1.85 : 0.65);
      if (uMin >= mL - tol && uMax <= mO + tol) {
        if (keepOppHalf) {
          R.drawOuter[i] = Math.min(R.drawOuter[i], 0.22);
          R.trimR[i] = 1; R.flags.noRailR[i] = 1;
          return true;
        }
        R.flags.skipSurface[i] = 1; R.flags.noRailL[i] = 1; R.flags.noRailR[i] = 1; R.flags.noPier[i] = 1;
        if (!R.full && !M.shadow[fM.i]) { R.shadow[i] = 1; R.shadowBy[i] = M.idx; }
        const isMainlineHandoff = (!R.full && R.strip.kind === 'mainline') || (R.full && R.cs.opp[i] > 0.85);
        if (!isMainlineHandoff) {
          const edgeTuck = (uC >= (mL + mO) / 2 ? mO - 0.15 : mL + 0.15) - uC;
          const uCollapsed = edgeTuck / (Math.abs(cosT) > 0.25 ? cosT : Math.sign(cosT || 1));
          R.drawLeft[i] = uCollapsed - 0.05; R.drawOuter[i] = uCollapsed + 0.05;
        }
        return true;
      }
      if (uMin < mO + 0.28 && uMax > mO + tol && uMin > mL - 0.5) {
        openHostRail(M, fM.i, true, 3);
        const outW = uMax - mO, tuck = Math.min(0.22, outW * 0.3);
        const targetIn = (mO - tuck - uC) / cosT;
        if (cosT > 0) {
          if (!keepOppHalf && targetIn > R.drawLeft[i]) { R.drawLeft[i] = Math.min(R.drawOuter[i] - 0.12, targetIn); R.trimL[i] = 1; R.flags.noRailL[i] = 1; }
        } else {
          if (targetIn < R.drawOuter[i]) { R.drawOuter[i] = Math.max(R.drawLeft[i] + 0.12, targetIn); R.trimR[i] = 1; R.flags.noRailR[i] = 1; }
        }
        return true;
      }
      if (uMax > mL - 0.28 && uMin < mL - tol && uMax < mO + 0.5) {
        openHostRail(M, fM.i, false, 3);
        const outW = mL - uMin, tuck = Math.min(0.22, outW * 0.3);
        const targetIn = (mL + tuck - uC) / cosT;
        if (cosT > 0) {
          if (targetIn < R.drawOuter[i]) { R.drawOuter[i] = Math.max(R.drawLeft[i] + 0.12, targetIn); R.trimR[i] = 1; R.flags.noRailR[i] = 1; }
        } else {
          if (!keepOppHalf && targetIn > R.drawLeft[i]) { R.drawLeft[i] = Math.min(R.drawOuter[i] - 0.12, targetIn); R.trimL[i] = 1; R.flags.noRailL[i] = 1; }
        }
        return true;
      }
      return false;
    };

    laneMergeList = applyLaneMerges(roads);
    laneExitList = applyLaneExits(roads);

    // 1. Renwu switchable ramps: un-skip 18 samples (72 m) along the freeway deck to form a real
    //    parallel acceleration/deceleration taper (0 -> 3.4 m), and place physical gore noses cleanly.
    const hwRef = roads.find(r => r.id === 'highway');
    for (const st of roads) {
      if (!st.switchRamp) continue;
      ensureDraw(st);
      const hostFrom = st.fromRoute.shadow[st.fromRoute.indexAt(st.fromRoute.project(st.x[st.iLeave], st.z[st.iLeave], null).s)] && hwRef ? hwRef : st.fromRoute;
      const pL0 = hostFrom.project(st.x[st.iLeave], st.z[st.iLeave], null), fL0 = hostFrom.frame(Math.max(0, Math.min(hostFrom.length, pL0.s)));
      if (fL0.island <= 0.6) {
        const TAP = 18, k0 = st.decelSpan ? 1 : Math.max(1, st.iLeave - TAP);
        for (let i = k0 - 1; i <= Math.min(st.n - 1, st.iLeave + 16); i++) {
          const p = hostFrom.project(st.x[i], st.z[i], st.decelSpan ? null : pL0.s), fM = hostFrom.frame(Math.max(0, Math.min(hostFrom.length, p.s)));
          if (Math.abs(st.y[i] - fM.y) > 0.85) continue;
          const cosT = st.tx[i] * fM.tx + st.tz[i] * fM.tz;
          if (Math.abs(cosT) < 0.68) continue;
          if (i >= k0 && i <= st.iLeave) st.flags.skipSurface[i] = 0;
          trimSampleAgainst(st, i, hostFrom, fM, p.u, cosT);
          if (!st.decelSpan && i >= k0 && i <= st.iLeave && !st.flags.skipSurface[i]) {
            const t = (i - k0 + 1) / (st.iLeave - k0 + 2), sm = t * t * (3 - 2 * t);
            if (st.trimL[i]) {
              const edgeU = ((p.u >= 0 ? fM.outer : fM.left) - p.u) / cosT;
              const outW = Math.max(0.08, (st.drawOuter[i] - edgeU) * sm);
              st.drawLeft[i] = edgeU - Math.min(0.22, outW * 0.3); st.drawOuter[i] = edgeU + outW;
            } else if (st.trimR[i]) {
              const edgeU = ((p.u >= 0 ? fM.outer : fM.left) - p.u) / cosT;
              const outW = Math.max(0.08, (edgeU - st.drawLeft[i]) * sm);
              st.drawOuter[i] = edgeU + Math.min(0.22, outW * 0.3); st.drawLeft[i] = edgeU - outW;
            }
          } else if (i === k0 - 1 && st.flags.skipSurface[i]) {
            const uE = ((p.u >= 0 ? fM.outer - 0.15 : fM.left + 0.15) - p.u) / cosT;
            st.drawLeft[i] = uE - 0.05; st.drawOuter[i] = uE + 0.05;
          }
        }
        const iPhys = Math.min(st.n - 1, st.iLeave + 7), pPhys = hostFrom.project(st.x[iPhys], st.z[iPhys], pL0.s);
        for (const g of hostFrom.gores || []) if (g.ramp === st && g.isExit) g.sNose = pPhys.s;
        if (st.decelSpan) {
          const at = xz => hostFrom.project(...xz, null).s, s0 = at(st.decel.start), sS = at(st.decel.solid), sT = at(st.decel.tip), side = pL0.u >= 0 ? 1 : -1, fN = hostFrom.frame(pPhys.s);
          for (const g of hostFrom.gores || []) if (g.ramp === st && g.isExit) { g.len = Math.abs(sT - g.sNose); g.width = Math.max(0.8, Math.abs(pPhys.u) - (side > 0 ? fN.ownB : fN.oppB) - 1.8); g.noDashes = true; }
          (hostFrom.accelDashes ||= []).push({ s0: Math.min(s0, sS), s1: Math.max(s0, sS), side });
          for (let i = 1; i <= st.iLeave; i++) { st.shadow[i] = 0; st.shadowBy[i] = -1; }
        }
      }
      const hostTo = st.targetRoute.shadow[st.targetRoute.indexAt(st.targetRoute.project(st.x[st.iJoin], st.z[st.iJoin], null).s)] && hwRef ? hwRef : st.targetRoute;
      const pJ0 = hostTo.project(st.x[st.iJoin], st.z[st.iJoin], null), fJ0 = hostTo.frame(Math.max(0, Math.min(hostTo.length, pJ0.s)));
      if (fJ0.island <= 0.6) {
        const TAP = 18, k1 = st.accelSpan ? st.iMerge : Math.min(st.n - 2, st.iJoin + TAP);   // (its own width: no artificial taper)
        for (let i = Math.max(0, st.iJoin - 16); i <= k1 + 1; i++) {
          const p = hostTo.project(st.x[i], st.z[i], pJ0.s), fM = hostTo.frame(Math.max(0, Math.min(hostTo.length, p.s)));
          if (Math.abs(st.y[i] - fM.y) > 0.85) continue;
          const cosT = st.tx[i] * fM.tx + st.tz[i] * fM.tz;
          if (Math.abs(cosT) < 0.68) continue;
          if (i >= st.iJoin && i <= k1) st.flags.skipSurface[i] = 0;
          trimSampleAgainst(st, i, hostTo, fM, p.u, cosT);
          if (!st.accelSpan && i >= st.iJoin && i <= k1 && !st.flags.skipSurface[i]) {
            const t = (k1 - i + 1) / (k1 - st.iJoin + 2), sm = t * t * (3 - 2 * t);
            if (st.trimL[i]) {
              const edgeU = ((p.u >= 0 ? fM.outer : fM.left) - p.u) / cosT;
              const outW = Math.max(0.08, (st.drawOuter[i] - edgeU) * sm);
              st.drawLeft[i] = edgeU - Math.min(0.22, outW * 0.3); st.drawOuter[i] = edgeU + outW;
            } else if (st.trimR[i]) {
              const edgeU = ((p.u >= 0 ? fM.outer : fM.left) - p.u) / cosT;
              const outW = Math.max(0.08, (edgeU - st.drawLeft[i]) * sm);
              st.drawOuter[i] = edgeU + Math.min(0.22, outW * 0.3); st.drawLeft[i] = edgeU - outW;
            }
          } else if (i === k1 + 1 && st.flags.skipSurface[i]) {
            const uE = ((p.u >= 0 ? fM.outer - 0.15 : fM.left + 0.15) - p.u) / cosT;
            st.drawLeft[i] = uE - 0.05; st.drawOuter[i] = uE + 0.05;
          }
        }
        const iPhys = Math.max(0, st.iJoin - 7), pPhys = hostTo.project(st.x[iPhys], st.z[iPhys], pJ0.s);
        for (const g of hostTo.gores || []) if (g.ramp === st && !g.isExit) g.sNose = pPhys.s;
        if (st.accelSpan) {   // edge line of the freeway beside it: solid up to `solid`, then 穿越虛線
          const at = xz => hostTo.project(...xz, null).s, sT = at(st.accel.tip), sS = at(st.accel.solid), sE = at(st.accel.end);
          for (const g of hostTo.gores || []) if (g.ramp === st && !g.isExit) { g.len = Math.abs(sT - g.sNose); g.width = 1.3; g.noDashes = true; }
          (hostTo.accelDashes ||= []).push({ s0: Math.min(sS, sE), s1: Math.max(sS, sE), side: pJ0.u >= 0 ? 1 : -1 });
          // a car stays on this lane until the dashes end, although the freeway's shoulder lies under it
          for (let i = st.iJoin; i <= st.iMerge; i++) { st.shadow[i] = 0; st.shadowBy[i] = -1; }
        }
      }
    }

    // Suppress redundant N1 northbound mainline strip ix:118106300-1328999858 (hw s=18337..18663):
    // highway already paves both directions of the 10-lane N1 mainline continuously here, so leaving
    // the last 120 m of 118106300 active cut a 3.9 m gap down the middle via noOppDraw (2027-01-01).
    {
      const n118 = roads.find(r => r.id === 'ix:118106300-1328999858');
      if (n118) {
        n118.flags.skipSurface.fill(1); n118.flags.noRailL.fill(1); n118.flags.noRailR.fill(1); n118.flags.noPier.fill(1);
      }
    }

    // 2. Highway & highway-north stretches alongside active unshadowed mainline strips
    for (const R of mainRoutes) {
      if (!isHighwayId(R.id)) continue;
      ensureDraw(R);
      R.noOppDraw = new Uint8Array(R.n);
      for (let i = 0; i < R.n; i++) {
        if (R.shadow[i] || R.flags.skipSurface[i] || R.kind[i] === 0) continue;
        if ((R.id === 'highway' && R.s[i] < 5800) || (R.id === 'highway-north' && R.s[i] > 18700 + hwnShift)) continue;
        const nearMains = nearSamples(R.x[i], R.z[i], 48, (M, j) => !M.full && M.strip.kind === 'mainline' && !M.flags.skipSurface[j] && Math.abs(M.y[j] - R.y[i]) < 1.5);
        if (!nearMains.size) continue;
        let hasOppMain = R.cs.opp[i] < 0.98 && R.cs.opp[i] > 0.005;
        const sameMains = [];
        for (const [mi, [k]] of nearMains) {
          const M = roads[mi], { s: sM, u: uC, f: fM } = locate(M, R.x[i], R.z[i], k);
          if (M.flags.skipSurface[fM.i] || M.shadow[fM.i]) continue;
          if (sM < -2 || sM > M.length + 2 || Math.abs(R.y[i] - fM.y) > 1.1) continue;
          const cosT = R.tx[i] * fM.tx + R.tz[i] * fM.tz;
          if (cosT < -0.68) hasOppMain = true;
          else if (cosT > 0.68) sameMains.push([M, fM, uC, cosT]);
        }
        if (hasOppMain && R.cs.opp[i] > 0.005) {
          R.noOppDraw[i] = 1;
          R.drawLeft[i] = Math.max(R.drawLeft[i], R.cs.ownA[i] - 1.6);
        }
        const keepOppHalf = !hasOppMain && R.cs.opp[i] > 0.5;
        for (const [M, fM, uC, cosT] of sameMains) {
          trimSampleAgainst(R, i, M, fM, uC, cosT, keepOppHalf);
          if (R.flags.skipSurface[i]) break;
        }
      }
      for (let i = 1; i < R.n; i++) {
        if (R.flags.skipSurface[i - 1] && !R.flags.skipSurface[i] && !R.noOppDraw[i] && R.cs.opp[i] > 0.5) {
          R.drawLeft[i - 1] = R.cs.left[i - 1];
        } else if (!R.flags.skipSurface[i - 1] && R.flags.skipSurface[i] && !R.noOppDraw[i - 1] && R.cs.opp[i - 1] > 0.5) {
          R.drawLeft[i] = R.cs.left[i];
        }
      }
    }

    // Hide the two split Yanchao north C-D ways now merged continuously into ix:641603886-6041945693
    const cdMerged = roads.find(r => r.id === 'ix:641603886-6041945693');
    if (cdMerged) {
      for (const dupId of ['ix:641603885-6041945692', 'ix:641603885-14028874855']) {
        const dup = roads.find(r => r.id === dupId);
        if (dup) {
          dup.flags.skipSurface.fill(1); dup.flags.noRailL.fill(1); dup.flags.noRailR.fill(1); dup.flags.noPier.fill(1);
        }
      }
    }

    // 3. All off-route ramps and secondary mainline merges against higher-priority roads
    //    (surface connectors keep full lane width at intersection mouths instead of needle-tapering)
    const stripOrder = r => (RANK[r.strip.kind] ?? 1) * 10 + (r.strip.interchange ? 0 : 5);
    for (const R of roads) {
      if (R.full || R.switchRamp || R.strip.kind === 'connector' || R.strip.id === '1541008526-2152888116' || R.strip.id === 'bp-dazhong-moto') continue;
      ensureDraw(R);
      R.roadOffset = -0.003;
      const rRank = RANK[R.strip.kind] ?? 1, rOrd = stripOrder(R);
      for (let i = 0; i < R.n; i++) {
        if (R.flags.skipSurface[i]) continue;
        const nearH = nearSamples(R.x[i], R.z[i], 48, (M, j) => {
          if (M === R || M.flags.skipSurface[j] || M.shadow[j] || Math.abs(M.y[j] - R.y[i]) >= 1.5) return false;
          if (M.full) return rRank > 0 || !isHighwayId(M.id);
          const mOrd = stripOrder(M);
          return mOrd < rOrd || (mOrd === rOrd && M.idx < R.idx);
        });
        for (const [mi, [k]] of nearH) {
          const M = roads[mi], { s: sM, u: uC, f: fM } = locate(M, R.x[i], R.z[i], k);
          if (M.flags.skipSurface[fM.i] || M.shadow[fM.i]) continue;
          if (sM < -2 || sM > M.length + 2 || Math.abs(R.y[i] - fM.y) > 1.45) continue;
          const cosT = R.tx[i] * fM.tx + R.tz[i] * fM.tz;
          if (Math.abs(cosT) < 0.68) continue;
          const mL = M.drawLeft ? M.drawLeft[fM.i] : fM.left, mO = M.drawOuter ? M.drawOuter[fM.i] : fM.outer;
          const rHalf = Math.max(R.cs.outer[i], -R.cs.left[i]);
          const dy = fM.y - R.y[i];
          if (cosT > 0 && Math.abs(dy) < 1.1 && uC >= mL - rHalf - 2.0 && uC <= mO + rHalf + 2.0) {
            const ty = Math.abs(dy) / 1.1, wy = 1 - ty * ty * (3 - 2 * ty);
            R.y[i] += dy * wy;
          }
          trimSampleAgainst(R, i, M, fM, uC, cosT);
          if (R.flags.skipSurface[i]) break;
        }
      }
      // Clean up isolated <= 3-sample orphan speckles sandwiched between hidden runs
      let k = 0;
      while (k < R.n) {
        while (k < R.n && R.flags.skipSurface[k]) k++;
        const a = k;
        while (k < R.n && !R.flags.skipSurface[k]) k++;
        if (a > 0 && k < R.n && k - a <= 3) {
          for (let m = a; m < k; m++) {
            R.flags.skipSurface[m] = 1; R.flags.noRailL[m] = 1; R.flags.noRailR[m] = 1;
            if (R.shadow[a - 1]) { R.shadow[m] = 1; R.shadowBy[m] = R.shadowBy[a - 1]; }
          }
        }
      }
    }

    // 4. End-of-visible-run smooth outer-edge Hermite taper (one-way ramp ends only; never chop twin carriageways)
    const isOneWayRampAt = (R, idx) => !R.full || R.cs.opp[idx] < 0.5 || !!(R.noOppDraw && R.noOppDraw[idx]);
    for (const R of roads) {
      if (!R.drawLeft || R.switchRamp || R.noSeam) continue;
      let i = 0;
      while (i < R.n) {
        while (i < R.n && R.flags.skipSurface[i]) i++;
        if (i >= R.n) break;
        const a = i;
        while (i < R.n && !R.flags.skipSurface[i]) i++;
        const b = i - 1, runLen = b - a + 1;
        if (runLen >= 4) {
          if (isOneWayRampAt(R, a) && (R.trimL[a] || R.trimR[a]) && (R.drawOuter[a] - R.drawLeft[a]) > 0.55) {
            const K = Math.min(16, Math.max(3, Math.floor(runLen * 0.42)));
            const trimLeft = !!R.trimL[a];
            for (let m = 0; m < K; m++) {
              const idx = a + m, t = (m + 0.35) / K, sm = t * t * (3 - 2 * t);
              const rawW = R.drawOuter[idx] - R.drawLeft[idx], oldTuck = Math.min(0.22, rawW * 0.23);
              if (trimLeft) {
                const edgeU = R.drawLeft[idx] + oldTuck, outW = Math.max(0.12, (R.drawOuter[idx] - edgeU) * sm);
                R.drawLeft[idx] = edgeU - Math.min(0.22, outW * 0.3); R.drawOuter[idx] = edgeU + outW;
              } else {
                const edgeU = R.drawOuter[idx] - oldTuck, outW = Math.max(0.12, (edgeU - R.drawLeft[idx]) * sm);
                R.drawOuter[idx] = edgeU + Math.min(0.22, outW * 0.3); R.drawLeft[idx] = edgeU - outW;
              }
            }
            if (a > 0 && R.flags.skipSurface[a - 1]) {
              const base = trimLeft ? R.drawLeft[a] : R.drawOuter[a];
              R.drawLeft[a - 1] = base - 0.05; R.drawOuter[a - 1] = base + 0.05;
            }
          }
          if (isOneWayRampAt(R, b) && (R.trimL[b] || R.trimR[b]) && (R.drawOuter[b] - R.drawLeft[b]) > 0.55) {
            const K = Math.min(16, Math.max(3, Math.floor(runLen * 0.42)));
            const trimLeft = !!R.trimL[b];
            for (let m = 0; m < K; m++) {
              const idx = b - m, t = (m + 0.35) / K, sm = t * t * (3 - 2 * t);
              const rawW = R.drawOuter[idx] - R.drawLeft[idx], oldTuck = Math.min(0.22, rawW * 0.23);
              if (trimLeft) {
                const edgeU = R.drawLeft[idx] + oldTuck, outW = Math.max(0.12, (R.drawOuter[idx] - edgeU) * sm);
                R.drawLeft[idx] = edgeU - Math.min(0.22, outW * 0.3); R.drawOuter[idx] = edgeU + outW;
              } else {
                const edgeU = R.drawOuter[idx] - oldTuck, outW = Math.max(0.12, (edgeU - R.drawLeft[idx]) * sm);
                R.drawOuter[idx] = edgeU + Math.min(0.22, outW * 0.3); R.drawLeft[idx] = edgeU - outW;
              }
            }
            if (b + 1 < R.n && R.flags.skipSurface[b + 1]) {
              const base = trimLeft ? R.drawLeft[b] : R.drawOuter[b];
              R.drawLeft[b + 1] = base - 0.05; R.drawOuter[b + 1] = base + 0.05;
            }
          }
        }
      }
    }
  }

  // --- the merging ramps of LANE_MERGES beside the freeway they join
  if (!singleRoute) {
    drawLaneMerges(laneMergeList);
    drawLaneExits(laneExitList);
    closeSeams(roads);
    // Dingjin branch exits & merge (2026-12-30): exit/merge dashes, painted gore wedges and open
    // rail throats on 國10W→大中一路, 國10W→大中二路 and 大中一路E→國10E (model approximation).
    {
      const strip = id => roads.find(r => r.id === 'ix:' + id);
      const openRail = (r, arr, s0, s1) => {
        if (!r) return;
        for (let i = r.indexAt(s0); i <= r.indexAt(s1) && i < r.n; i++) arr[i] = 1;
      };
      const addGore = (M, s0, s1, w0, w1) => {
        if (!M) return;
        const i0 = M.indexAt(s0), i1 = Math.min(M.n - 1, M.indexAt(s1));
        if (i1 <= i0) return;
        if (!M.drawOuter) M.drawOuter = Float32Array.from(M.cs.outer);
        const span = Math.max(1, i1 - i0);
        const wAt = i => {
          const t = Math.max(0, Math.min(1, (i - i0) / span));
          return w0 + (w1 - w0) * t;
        };
        for (let i = i0; i <= i1; i++) M.drawOuter[i] = Math.max(M.drawOuter[i], M.cs.ownB[i] + 0.1 + wAt(i) + 0.25);
        (M.goreFills ||= []).push({ i0, i1, L: i => M.cs.ownB[i] + 0.1, R: i => M.cs.ownB[i] + 0.1 + wAt(i) });
      };
      // 1. 國10W → 大中一路 exit
      const lead1 = strip('564730367-3472884127'), m1 = strip('340081690-2984391065'), r1 = strip('340081689-2984391065');
      if (lead1) (lead1.accelDashes ||= []).push({ s0: 40, s1: lead1.length + 1, side: 1 });
      if (m1) { (m1.accelDashes ||= []).push({ s0: 0, s1: 64, side: 1 }); addGore(m1, 64, 100, 0, 2.0); openRail(m1, m1.flags.noRailR, 0, 84); }
      if (r1) openRail(r1, r1.flags.noRailL, 0, 84);
      // 2. 國10W → 大中二路 exit
      const lead2 = strip('340081690-2204725528'), m2 = strip('277512778-262678398'), r2 = strip('277512777-262678398');
      if (lead2) (lead2.accelDashes ||= []).push({ s0: 160, s1: lead2.length + 1, side: 1 });
      if (m2) { (m2.accelDashes ||= []).push({ s0: 0, s1: 92, side: 1 }); addGore(m2, 92, 164, 0, 2.5); openRail(m2, m2.flags.noRailR, 0, 144); }
      if (r2) openRail(r2, r2.flags.noRailL, 0, 144);
      // 3. 大中一路E → 國10E merge
      const m3 = strip('277512395-5440442909'), r3 = strip('25303532-261763594');
      if (m3) { addGore(m3, 468, 516, 2.0, 0); (m3.accelDashes ||= []).push({ s0: 516, s1: m3.length + 1, side: 1 }); openRail(m3, m3.flags.noRailR, 480, m3.length); }
      if (r3) openRail(r3, r3.flags.noRailL, 290, r3.length);
    }
    for (const id of Object.keys(HOST_LANES)) {   // where such a strip takes over from a route: a little overlap, no gap
      const H = roads.find(r => r.id === 'ix:' + id); if (!H) continue;
      const f = H.flags.skipSurface; let a = 0; while (a < H.n && f[a]) a++;
      for (let i = Math.max(0, a - (H.placed ? 0 : 3)); a < H.n && i <= a + 1; i++) { f[i] = 0; H.drawLeft[i] = H.cs.left[i]; H.drawOuter[i] = H.cs.outer[i]; H.trimL[i] = H.trimR[i] = 0; }
      // median barrier where the other direction's paving begins (its height can differ by up to a metre)
      H.medianTop = new Float32Array(H.n);
      for (let i = 0; i < H.n; i++) {
        if (f[i]) continue;
        const [px, pz] = H.point(i, H.drawLeft[i] - 0.3);
        for (const [qi, [k]] of nearSamples(px, pz, 30, (Q, j) => Q !== H && !Q.flags.skipSurface[j] && Math.abs(Q.y[j] - H.y[i]) < 1.5 && Q.tx[j] * H.tx[i] + Q.tz[j] * H.tz[i] < -0.7)) {
          const Q = roads[qi], q = locate(Q, px, pz, k), L = (Q.drawLeft || Q.cs.left)[q.f.i], O = (Q.drawOuter || Q.cs.outer)[q.f.i];
          if (q.u > L - 0.9 && q.u < O + 0.9) H.medianTop[i] = Math.max(H.medianTop[i], 0.85, q.f.y - H.y[i] + 0.85);
        }
      }
    }
    // --- Guardrail reconciliation (2026-12-30): after all skipSurface, drawLeft/drawOuter, trim and
    //     medianTop are final, restore missing parapets on open elevated edges (including elevated
    //     sections of bypass bridges like bp-dazhong-east) and suppress any guardrail that falls
    //     inside another drawn road's carriageway at the same height.
    for (const r of roads) {
      if (!r.full && r.strip.kind === 'connector') continue;
      const dL = r.drawLeft || r.cs.left, dO = r.drawOuter || r.cs.outer;
      const elevThr = r.switchRamp ? 0.15 : 0.8;
      for (let i = 1; i < r.n - 1; i++) {
        if (r.flags.skipSurface[i]) continue;
        const elev = (r.y[i] - (r.groundY ? r.groundY[i] : 0)) > elevThr;
        for (const [isR, uEdge, arr, trim] of [
          [false, dL[i], r.flags.noRailL, r.trimL ? r.trimL[i] : 0],
          [true, dO[i], r.flags.noRailR, r.trimR ? r.trimR[i] : 0],
        ]) {
          if (trim || (!isR && r.medianTop && r.medianTop[i])) continue;
          const px = r.x[i] - r.tz[i] * uEdge, pz = r.z[i] + r.tx[i] * uEdge, py = r.y[i];
          let hasAdj = false, blocks = false;
          for (const [qi, [k]] of nearSamples(px, pz, 40)) {
            const o = roads[qi];
            if (o === r) continue;
            const p = o.project(px, pz, null);
            if (!p || p.s < -1 || p.s > o.length + 1) continue;
            const sC = Math.max(0, Math.min(o.length, p.s)), ok = o.indexAt(sC);
            if (o.flags.skipSurface[ok]) continue;
            const dy = Math.abs(o.frame(sC).y - py);
            const oL = o.drawLeft ? o.drawLeft[ok] : o.cs.left[ok], oO = o.drawOuter ? o.drawOuter[ok] : o.cs.outer[ok];
            if (dy < 1.8 && p.u >= oL - 2.5 && p.u <= oO + 2.5) hasAdj = true;
            const inOwn = p.u > o.cs.ownA[ok] + 0.35 && p.u < o.cs.ownB[ok] - 0.35;
            const inOpp = o.cs.opp[ok] > 0.5 && !(o.noOppDraw && o.noOppDraw[ok]) && p.u < -o.cs.oppA[ok] - 0.35 && p.u > -o.cs.oppB[ok] + 0.35;
            if (dy < 1.2 && (inOwn || inOpp)) { blocks = true; break; }
          }
          if (blocks) arr[i] = 1;
          else if (elev && arr[i] && !hasAdj) arr[i] = 0;
        }
      }
    }
  }

  // --- shared clearance: distance to the nearest edge of any road of the network --------------
  const hash = new Map(), HC = 40;
  for (const r of roads) for (const [k, list] of r.hash) {
    if (!hash.has(k)) hash.set(k, []);
    hash.get(k).push(...list);
  }
  for (const r of roads) if (!r.full) for (let i = 0; i < r.n; i += 2) {   // strips: every other sample
    const k = gkey(Math.floor(r.x[i] / HC), Math.floor(r.z[i] / HC));
    if (!hash.has(k)) hash.set(k, []);
    hash.get(k).push([r.x[i], r.z[i], r.cs.outer[i] + 1.5]);
  }
  function clearance(px, pz) {
    const cx = Math.floor(px / HC), cz = Math.floor(pz / HC);
    let best = Infinity;
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
      const list = hash.get(gkey(cx + a, cz + b)); if (!list) continue;
      for (const [qx, qz, half] of list) { const d = Math.hypot(px - qx, pz - qz) - half; if (d < best) best = d; }
    }
    return best;
  }
  for (const r of roads) r.clearance = clearance;

  // --- scenery ownership: the nearest route sample that is drawn by its own route ------------
  const OC = 20, owner = new Map();
  function ownerAt(x, z) {
    const cx = Math.floor(x / OC), cz = Math.floor(z / OC), k = gkey(cx, cz);
    if (owner.has(k)) return owner.get(k);
    const qx = (cx + 0.5) * OC, qz = (cz + 0.5) * OC;
    let best = -1;
    for (const rad of [60, 160, 360, 700]) {
      const near = nearSamples(qx, qz, rad, (r, i) => r.full && !r.shadow[i]);
      let bd = Infinity;
      for (const [ri, [, d2]] of near) if (d2 < bd) { bd = d2; best = ri; }
      if (best >= 0) break;
    }
    owner.set(k, best);
    return best;
  }
  const owns = (road, x, z) => { const o = ownerAt(x, z); return o < 0 || o === road.idx; };

  // --- landmarks: drawn by the route that passes closest -----------------------------------
  const lmBest = new Map();
  for (const r of roads) if (r.full) for (const l of r.landmarks) {
    const key = l.id ?? l.name + ':' + Math.round(l.centre?.[0] ?? 0);
    const cur = lmBest.get(key);
    if (!cur || l.dist < cur.l.dist) lmBest.set(key, { r, l });
  }
  for (const r of roads) if (r.full) for (const l of r.landmarks) {
    const key = l.id ?? l.name + ':' + Math.round(l.centre?.[0] ?? 0);
    l.foreign = lmBest.get(key).l !== l;
  }

  // --- signals of shadowed junctions follow the junction of the road that draws them ----------
  for (const R of roads) for (const j of R.junctions) {
    const q = R.shadowBy[j.i];
    if (q < 0) continue;
    j.shadowed = true;
    const Q = roads[q], p = Q.project(R.x[j.i], R.z[j.i], null);
    let best = null;
    for (const qj of Q.junctions) if (qj.signal && (!best || Math.abs(qj.s - p.s) < Math.abs(best.s - p.s))) best = qj;
    if (best && Math.abs(best.s - p.s) < 40) { j.phaseS = best.phaseS ?? best.s; j.phaseOf = best; j.phaseRoad = Q; }
  }

  // --- one junction where two routes meet (user 2026-12-13): a junction of a later route at the
  // place of an earlier route's junction runs on that junction's signal clock; the crossing road
  // gets the opposite phase, so the two routes never show green into each other
  for (const R of roads) {
    if (!R.full) continue;
    for (const j of R.junctions) {
      if (!j.signal || j.shadowed) continue;
      for (const Q of roads) {
        if (!Q.full || Q.idx >= R.idx) continue;
        const p = Q.project(R.x[j.i], R.z[j.i], null);
        if (p.s < 0 || p.s > Q.length || Math.abs(p.u) > 40) continue;
        let best = null;
        for (const qj of Q.junctions) if (qj.signal && !qj.shadowed && (!best || Math.abs(qj.s - p.s) < Math.abs(best.s - p.s))) best = qj;
        if (!best || Math.hypot(Q.x[best.i] - R.x[j.i], Q.z[best.i] - R.z[j.i]) > 30) continue;
        const par = Math.abs(R.tx[j.i] * Q.tx[best.i] + R.tz[j.i] * Q.tz[best.i]);
        j.mergedWith = { road: Q.id, s: best.s };
        j.phaseS = best.phaseS ?? best.s;
        if (par < 0.7) { best.split = j.split = CROSS_SPLIT; }
        else if (best.split) j.split = best.split;
        j.phaseShift = (best.phaseShift || 0) + (par < 0.7 ? CROSS_SPLIT[0] + CROSS_SPLIT[1] : 0);
        break;
      }
    }
  }

  // --- the 國10 deck over the corridor is the freeway itself where a freeway road runs there --
  for (const R of roads) for (const o of R.overhead) {
    for (let k = 0; k < o.pts.length; k++) {
      const [px, pz] = o.pts[k];
      const near = nearSamples(px, pz, 30, (r, i) => (r.full && r.kind[i] === 2) || r.strip?.kind === 'mainline');
      for (const [qi, [i]] of near) {
        const Q = roads[qi], { u, f } = locate(Q, px, pz, i);
        if (Math.abs(o.Yt[k] - f.y) < 4 && u >= f.left - o.width / 2 - 2 && u <= f.outer + o.width / 2 + 2) { o.hide[k] = 1; break; }
      }
    }
  }

  // --- piers never stand on a lower road's carriageway -------------------------------------
  function onLowerRoad(px, pz, py) {
    const near = nearSamples(px, pz, 40, (r, i) => r.y[i] < py - 2.5);
    for (const [ri, [i]] of near) {
      const r = roads[ri], { s, u, f } = locate(r, px, pz, i);
      if (s < -1 || s > r.length + 1 || f.y >= py - 2.5) continue;
      if (onIsland(r, f, u)) continue;
      if (u >= f.left - f.sidewalk - 1.2 && u <= f.outer + f.sidewalk + 1.2) return true;
    }
    return false;
  }

  // Roads whose carriageway contains (x, z) at about height y: [{ road, s, u, f }], nearest first.
  function roadsAt(x, z, y, { margin = 0, exclude = null, dy = 1.5 } = {}) {
    const out = [];
    for (const [ri, [i]] of nearSamples(x, z, 40)) {
      const r = roads[ri];
      if (r === exclude) continue;
      const { s, u, f } = locate(r, x, z, i);
      if (s < -0.5 || s > r.length + 0.5) continue;
      const [a, b] = extent(f);
      if (u < a + margin || u > b - margin) continue;
      if (f.island > 0.6 && (!f.box || f.rampBox) && Math.abs(u) < islandHalf(f, u) + margin) continue;   // on the planted median island
      if (y !== null && Math.abs(r.heightAt(Math.max(0, Math.min(r.length, s)), u) - y) > dy) continue;
      out.push({ road: r, s, u, f, d: Math.abs(u) });
    }
    return out.sort((p, q) => p.road.idx - q.road.idx || p.d - q.d);
  }

  // --- 中正一路 at 高雄交流道 (user 2026-12-22): 國道 opens out from its ramp there, 國道北上 already has
  // its full width; the one that draws the road paves the other's lanes as well
  {
    const D = roads.find(r => r.id === 'highway'), N = roads.find(r => r.id === 'highway-north');
    if (D && N) for (let i = 0; i < N.n; i++) {
      if (N.kind[i] !== 0 || !N.flags.skipSurface[i] || (N.shadow[i] && N.shadowBy[i] !== D.idx) || N.data.names[N.data.samples.name[i]].name !== '中正一路') continue;
      const p = D.project(N.x[i], N.z[i], null), k = D.indexAt(p.s);
      if (Math.abs(p.u) > 4 || D.tx[k] * N.tx[i] + D.tz[k] * N.tz[i] > -0.8) continue;
      if (!D.drawLeft) D.drawLeft = Float32Array.from(D.cs.left);
      for (let q = Math.max(0, k - 2); q <= Math.min(D.n - 1, k + 1); q++) D.drawLeft[q] = Math.min(D.drawLeft[q], p.u - N.cs.outer[i]);
    }
  }

  // --- a city street's sidewalk never crosses another road's pavement (user 2026-12-22: 中正一路,
  // 五福 × 和平, 高雄交流道): open it where another road is drawn at the same level
  const CITY = new Set(['中正一路', '五福一路', '和平一路']);
  for (const R of roads) {
    if (R.id !== 'highway' && R.id !== 'highway-north') continue;
    for (let i = 0; i < R.n; i++) {
      if (R.kind[i] !== 0 || !CITY.has(R.data.names[R.data.samples.name[i]].name) || R.flags.skipSurface[i]) continue;
      for (const sd of [1, -1]) {
        const arr = sd > 0 ? R.flags.noWalkR : R.flags.noWalkL;
        if (arr[i]) continue;
        const e = sd > 0 ? R.cs.outer[i] : R.cs.left[i];
        if ([0.4, 1.75, 3.2].some(w => { const u = e + sd * w; return roadsAt(R.x[i] - R.tz[i] * u, R.z[i] + R.tx[i] * u, R.y[i], { margin: 0.2, exclude: R, dy: 0.8 }).some(c => !c.road.flags.skipSurface[c.f.i]); })) arr[i] = 2;
      }
    }
  }

  // --- bypasses (user 2026-12-21): where a route is one-way (samples.oneway) its other direction
  // drives a bypass strip from the opposite lanes before the stretch to the opposite lanes after
  // it. drive.js moves a car travelling that way onto it at sEnter (and back at its end).
  for (const r of roads) if (r.full) r.bypasses = [];
  for (const st of roads) {
    if (st.full || st.strip.kind !== 'bypass' || st.strip.optional) continue;
    const Q = roads.find(r => r.full && r.id === st.strip.route);
    if (!Q) continue;
    const p0 = Q.project(st.x[0], st.z[0], null), f0 = Q.frame(Math.max(0, Math.min(Q.length, p0.s)));
    const p1 = Q.project(st.x[st.n - 1], st.z[st.n - 1], null);
    const dir = st.tx[0] * f0.tx + st.tz[0] * f0.tz >= 0 ? 1 : -1;
    st.bypassOf = Q;
    Q.bypasses.push({ road: st, dir, sEnter: p0.s + dir * 6, sLeave: p1.s });
  }

  return { singleRoute: false, roads, routes: roads.filter(r => r.full), byId: Object.fromEntries(roads.map(r => [r.id, r])), nearSamples, clearance, owns, ownerAt, onLowerRoad, roadsAt, activeRoadsFor: () => roads };
}

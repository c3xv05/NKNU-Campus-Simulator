// Drive road network (drive.html): every route (routes/<id>/route.json) and every OSM interchange
// ramp / mainline (routes/interchanges.json) is one road of a single world in the common drive frame.
// Roads have a fixed priority (ROUTE_ORDER, then the interchange strips). Where a lower-priority road
// runs on a higher-priority one (same carriageway, same level) its stretch is "shadowed": the higher
// one draws it, with its junctions, signals and scenery. Scenery beside the roads is owned by the
// nearest route, so it is generated once. The car drives one road at a time and moves to another one
// where it leaves its own road onto it (drive.js): this is how a driver leaves the freeway at an
// interchange onto a surface road and back. Junction legs, lanes and heights stay MODEL APPROXIMATIONS.

import { createRoute } from './drive-world.js';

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

// Road extents at a frame (whole carriageway, both directions).
const extent = f => [f.left, f.outer];

export function createNetwork({ routes, interchanges = null, terrain = null, singleRoute = false }) {
  const roads = [];
  for (const r of routes) {
    const road = createRoute(r.data, { terrain, network: !singleRoute });
    Object.assign(road, { id: r.id, info: r.info, full: true, idx: roads.length, allows: r.info.allows, startCampus: r.info.startCampus || 'yanchao', endCampus: r.info.endCampus || 'heping', exitRamps: [], attachedRamps: [] });
    roads.push(road);
  }
  const allStrips = [];
  for (const st of interchanges ? interchanges.strips : []) {
    const road = createRoute(stripRouteData(st, interchanges.step || 4), { terrain, network: true });
    // a bypass carries the route's own traffic (scooters too); interchange strips cars / buses only
    Object.assign(road, { id: 'ix:' + st.id, strip: st, full: false, idx: roads.length, allows: st.kind === 'bypass' ? ['scooter', 'car', 'bus'] : ['car', 'bus'], oneway: true });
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
      if (f.island > 0.6) { const au = Math.abs(u); return au >= f.island / 2 - pad && au <= f.outer + pad; }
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
                const maxInner = Math.max(minU, ff.ownA + 1.2);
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
            if (f.island > 0.6 && Math.abs(u) < f.island / 2 + stripHalf + 0.8 && Math.abs(u) > f.island / 2 - 4.5) {
              for (let k = Math.max(0, qi - 3); k <= Math.min(Q.n - 1, qi + 3); k++) { if (!Q.flags.box[k]) Q.flags.rampBox[k] = 1; Q.flags.box[k] = 1; }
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
        if (f.island > 0.6 && (!f.box || f.rampBox) && Math.abs(u) < f.island / 2 + margin) continue;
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
    if (f.island > 0.6) { const au = Math.abs(u); return au >= f.island / 2 - pad && au <= f.outer + pad; }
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
      const inner = f.island > 0.6 ? Math.max(f.ownA, f.island / 2) : f.opp > 0.5 ? Math.max(0, f.ownA) : -f.outer * sg;
      const lo = sg > 0 ? inner : -f.outer, hi = sg > 0 ? f.outer : -inner;   // the own side (or whole road)
      const a = Math.min(lo + half, (lo + hi) / 2), b = Math.max(hi - half, (lo + hi) / 2);
      const want = Math.max(a, Math.min(b, p.u));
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
              const maxInner = Math.max(minU, ff.ownA + 1.2);
              if (Math.abs(wantU) > maxInner) wantU = sg * maxInner;
            }
          }
          st.x[i] = fq.x - fq.tz * wantU;
          st.z[i] = fq.z + fq.tx * wantU;
        }
      }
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
          if (f.island > 0.6 && Math.abs(u) < f.island / 2 + rHalf + 1.0) {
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
          if (s < 0 || s > Q.length || !(f.island > 0.6) || Math.abs(u) > f.island / 2 || Math.abs(st.y[i] - f.y) > 1.5) break;
          lo = Math.min(lo, s); hi = Math.max(hi, s);
        }
        if (hi - lo < 4) continue;
        for (let i = Q.indexAt(lo - 12); i < Q.n && Q.s[i] <= hi + 12; i++) { Q.flags.box[i] = 1; Q.flags.rampBox[i] = 0; }
      }
    }
  }
  // --- strips against the routes: hidden where they run on a route at the same level ----------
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
        const onIsland = f.island > 0.6 && !f.box && Math.abs(u) < f.island / 2 - 0.5;
        if (st.switchRamp) {
          // Switchable Renwu ramps keep full solid asphalt across the entire climb/descent (iLeave..iJoin)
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
            if (f.island > 0.6 && Math.abs(u) < f.island / 2 + stripHalf + 0.8 && Math.abs(u) > f.island / 2 - 4.5) {
              // the island opens under the ramp for drawing only: a car may not cross it here (rampBox)
              for (let m = Math.max(0, qiF - 3); m <= Math.min(Q.n - 1, qiF + 3); m++) { if (!Q.flags.box[m]) Q.flags.rampBox[m] = 1; Q.flags.box[m] = 1; }
            }
          }
        } else {
          if (dy < 1.2 && !onIsland && u >= f.left - 1.8 && u <= f.outer + 1.8) { st.flags.skipSurface[i] = 1; if (st.shadowBy[i] < 0 || qi < st.shadowBy[i]) { st.shadow[i] = 1; st.shadowBy[i] = qi; } }
          const [lx, lz] = st.point(i, st.cs.left[i]), pl = Q.project(lx, lz, s);
          if (pl.u >= f.left - 1.2 && pl.u <= f.outer + 1.2) st.flags.noRailL[i] = 1;
          const [rx, rz] = st.point(i, st.cs.outer[i]), pr = Q.project(rx, rz, s);
          if (pr.u >= f.left - 1.2 && pr.u <= f.outer + 1.2) st.flags.noRailR[i] = 1;
        }
      }
    }
  }

  // --- strips on other strips at their level (user 2026-12-20, route overview): a connector (surface
  // street) on a ramp or mainline strip, and a ramp running inside a mainline strip's pavement (OSM
  // draws the deceleration / acceleration lane as its own way beside the mainline) are drawn once,
  // by the strip they run on.
  const RANK = { mainline: 0, ramp: 1, connector: 2, bypass: 2 };
  for (const st of roads) {
    if (st.full || st.strip.kind === 'mainline') continue;
    const conn = st.strip.kind === 'connector' || st.strip.kind === 'bypass';
    for (let i = 0; i < st.n; i++) {
      if (st.shadow[i]) continue;
      const h = Math.max(-st.cs.left[i], st.cs.outer[i]);
      for (const [qi, [k]] of nearSamples(st.x[i], st.z[i], 40, (Q, j) => !Q.full && RANK[Q.strip.kind] < RANK[st.strip.kind] && !Q.shadow[j])) {
        const Q = roads[qi], { s, u, f } = locate(Q, st.x[i], st.z[i], k);
        if (s < -2 || s > Q.length + 2 || Math.abs(st.y[i] - f.y) > (conn ? 1.0 : 0.5)) continue;
        if (conn ? u >= f.left - 1.8 && u <= f.outer + 1.8 : u >= f.left + h * 0.5 && u <= f.outer - h * 0.5) {
          st.shadow[i] = 1; st.shadowBy[i] = qi; st.flags.skipSurface[i] = 1;
          break;
        }
      }
    }
    // up to 3 samples on from a hidden run, a ramp centred on the same strip is hidden too (the run
    // otherwise ends a few metres short where the ramp starts to leave)
    if (conn) continue;
    for (let pass = 0; pass < 2; pass++) for (let i0 = 0; i0 < st.n; i0++) {
      const i = pass ? st.n - 1 - i0 : i0, prev = pass ? i + 1 : i - 1;
      if (st.shadow[i] || prev < 0 || prev >= st.n || !st.shadow[prev]) continue;
      for (let m = 0, j = i; m < 3 && j >= 0 && j < st.n && !st.shadow[j]; m++, j += pass ? -1 : 1) {
        const Q = roads[st.shadowBy[prev]], p = Q.project(st.x[j], st.z[j], null), s = p.s, u = p.u, f = Q.frame(Math.max(0, Math.min(Q.length, s)));
        if (s < -2 || s > Q.length + 2 || Math.abs(st.y[j] - f.y) > 0.5 || u < f.left || u > f.outer) break;
        st.shadow[j] = 1; st.shadowBy[j] = Q.idx; st.flags.skipSurface[j] = 1;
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
    if (best && Math.abs(best.s - p.s) < 40) { j.phaseS = best.phaseS ?? best.s; j.phaseOf = best; }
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
      if (f.island > 0.6 && (!f.box || f.rampBox) && Math.abs(u) < f.island / 2 + margin) continue;   // on the planted median island
      if (y !== null && Math.abs(r.heightAt(Math.max(0, Math.min(r.length, s)), u) - y) > dy) continue;
      out.push({ road: r, s, u, f, d: Math.abs(u) });
    }
    return out.sort((p, q) => p.road.idx - q.road.idx || p.d - q.d);
  }

  // --- bypasses (user 2026-12-21): where a route is one-way (samples.oneway) its other direction
  // drives a bypass strip from the opposite lanes before the stretch to the opposite lanes after
  // it. drive.js moves a car travelling that way onto it at sEnter (and back at its end).
  for (const r of roads) if (r.full) r.bypasses = [];
  for (const st of roads) {
    if (st.full || st.strip.kind !== 'bypass') continue;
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

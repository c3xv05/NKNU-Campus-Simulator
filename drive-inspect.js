// Developer checks of the drive road network (drive-overview.html, user 2026-12-19: a top view of
// the whole route network for finding and fixing problems). Pure data: it reads the roads that
// drive-network.js built and lists suspicious places, each with a road, distance and frame point.
// The thresholds are review hints, not rules of the road; a listed place is something to look at.

const KIND = {
  gap: { label: '取樣斷開', level: 3 },
  dangling: { label: '端點未接上其他道路', level: 3 },
  overlap: { label: '路面重疊（兩條都畫）', level: 2 },
  twin: { label: '同一條路畫成兩條', level: 3 },
  unpaved: { label: '自己的車道沒有路面', level: 3 },
  grade: { label: '坡度過陡／高度跳動', level: 2 },
  curve: { label: '急彎', level: 1 },
};
export const ISSUE_KINDS = KIND;

export function roadLabel(r) {
  if (r.full) return r.info && r.info.label || r.id;
  const nm = r.data.names && r.data.names[0] && r.data.names[0].name;
  return (nm || '匝道') + '（' + r.id + '）';
}

// Is the point (x, z, y) on the paved surface of road Q (within `pad` m of its edge and `dy` m height)?
function onPaved(Q, x, z, y, i, pad, dy, useDraw = false) {
  const a = Math.max(0, i - 3), b = Math.min(Q.n - 2, i + 3);
  for (let k = a; k <= b; k++) {
    const dx = Q.x[k + 1] - Q.x[k], dz = Q.z[k + 1] - Q.z[k], L2 = dx * dx + dz * dz || 1;
    let f = ((x - Q.x[k]) * dx + (z - Q.z[k]) * dz) / L2;
    // outside a bend a point beside the shared node lies in neither segment's own strip
    if (f < (k > 0 ? -0.4 : -0.05) || f > (k < Q.n - 2 ? 1.4 : 1.05)) continue;
    f = Math.max(0, Math.min(1, f));
    const L = Math.sqrt(L2), qx = Q.x[k] + dx * f, qz = Q.z[k] + dz * f;
    const u = ((x - qx) * -dz + (z - qz) * dx) / L;
    const fr = Q.frame(Q.s[k] + f * L);
    if (fr.island > 0.6 && !fr.box && Math.abs(u) < (u >= 0 ? fr.island : fr.islandOpp) / 2 - pad) continue;   // the planted island is not paved (unless opened)
    const qL = useDraw && Q.drawLeft ? Q.drawLeft[k] + (Q.drawLeft[k + 1] - Q.drawLeft[k]) * f : fr.left;
    const qO = useDraw && Q.drawOuter ? Q.drawOuter[k] + (Q.drawOuter[k + 1] - Q.drawOuter[k]) * f : fr.outer;
    if (u >= qL - pad && u <= qO + pad && Math.abs(fr.y - y) <= dy) return true;
  }
  return false;
}

export function inspectNetwork(net) {
  const issues = [];
  const add = (kind, r, i0, i1, detail) => {
    const im = Math.round((i0 + i1) / 2);
    issues.push({ kind, label: KIND[kind].label, level: KIND[kind].level, road: r.id, roadLabel: roadLabel(r),
      s0: r.s[i0], s1: r.s[i1], x: r.x[im], z: r.z[im], y: r.y[im], detail });
  };
  // Runs of flagged samples → one issue each (gaps of up to `join` samples joined).
  const runs = (r, test, kind, detail, join = 3) => {
    let start = -1, last = -1, worst = 0;
    const flush = () => { if (start >= 0) add(kind, r, start, last, detail(worst)); start = -1; worst = 0; };
    for (let i = 0; i < r.n; i++) {
      const v = test(i);
      if (v) { if (start >= 0 && i - last > join) flush(); if (start < 0) start = i; last = i; worst = Math.max(worst, v); }
    }
    flush();
  };

  for (const r of net.roads) {
    const step = r.step || 4;
    // 1. sample spacing gaps (a break in the centre line)
    runs(r, i => i > 0 && r.s[i] - r.s[i - 1] > step * 3 ? r.s[i] - r.s[i - 1] : 0, 'gap', v => `相鄰取樣相距 ${v.toFixed(0)} m`, 0);
    // 2. grade: height change per metre over ±2 samples (ramps may be steeper)
    const maxG = r.full ? 0.08 : 0.10;
    runs(r, i => {
      if (i < 2 || i > r.n - 3) return 0;
      const g = Math.abs(r.y[i + 2] - r.y[i - 2]) / ((r.s[i + 2] - r.s[i - 2]) || 1);
      return g > maxG ? g : 0;
    }, 'grade', v => `最大坡度 ${(v * 100).toFixed(1)}%`);
    for (const it of issues) if (it.kind === 'grade' && it.road === r.id && r.full && (it.s1 < 400 || r.length - it.s0 < 400)) { it.level = 1; it.detail += '（校門出入口段）'; }
    // 3. tight curves (outside junction boxes, where a route turns at the crossing)
    const minR = r.full ? 30 : 22;
    runs(r, i => {
      if (r.flags.box[i]) return 0;
      const k = Math.abs(r.curv[i]);
      return k > 1 / minR ? k : 0;
    }, 'curve', v => `最小半徑約 ${(1 / v).toFixed(0)} m`);
  }

  // 4. strip ends that land on no other road (mainline continuations end at the data edge; ramps
  // to surface streets the drive does not model end in the open)
  const modelledNames = new Set();
  for (const r of net.roads) if (r.full) for (const nm of r.data.names || []) if (nm.name) modelledNames.add(nm.name);
  for (const st of net.roads) {
    if (st.full) continue;
    for (const end of [0, st.n - 1]) {
      const x = st.x[end], z = st.z[end], y = st.y[end];
      let ok = false;
      for (const [ri, [i]] of net.nearSamples(x, z, 60)) {
        if (ri === st.idx) continue;
        if (onPaved(net.roads[ri], x, z, y, i, 1.5, 1.5)) { ok = true; break; }
      }
      if (!ok) {
        const main = st.strip && st.strip.kind === 'mainline';
        const surf = (st.strip && (end ? st.strip.toSurface : st.strip.fromSurface) || []).filter(n => n && !/^(tertiary|secondary|primary|residential|unclassified|機慢車道)$/.test(n));
        const modelled = surf.some(n => modelledNames.has(n));
        const note = main ? '（主線延伸段，資料範圍邊界可忽略）' : surf.length && !modelled ? `（接到未建模的地面道路：${surf.join('、')}）` : '';
        add('dangling', st, end, end, (end ? '終點' : '起點') + note);
        if (main || (surf.length && !modelled)) issues[issues.length - 1].level = 0;
      }
    }
  }

  // 5. two drawn surfaces on top of each other (neither shadowed nor a junction box)
  const drawn = (r, i) => !r.shadow[i] && !r.flags.box[i] && !r.flags.skipSurface[i];
  const seen = new Set();
  for (const r of net.roads) {
    let start = -1, last = -1, other = -1;
    const flush = () => {
      if (start >= 0 && r.s[last] - r.s[start] >= 8) {
        const key = [r.idx, other].sort().join(':') + ':' + Math.round(r.x[start] / 50) + ':' + Math.round(r.z[start] / 50);
        if (!seen.has(key)) {
          seen.add(key); add('overlap', r, start, last, '與 ' + roadLabel(net.roads[other]) + ' 的路面重疊');
          // two routes forking where one twin carriageway tapers into a one-way road (a gore drawn
          // by both, same height): worth a look, not an error
          const Q = net.roads[other], taper = R => R.full && Array.from({ length: last - start + 1 }, (_, k) => R.project(r.x[start + k], r.z[start + k], null)).some(p => { const o = R.cs.opp[R.frame(Math.max(0, Math.min(R.length, p.s))).i]; return o > 0.02 && o < 0.98; });
          if (r.full && Q.full && r.s[last] - r.s[start] <= 60 && (taper(r) || taper(Q))) { const it = issues[issues.length - 1]; it.level = 1; it.detail += '（雙向主線分岔漸變段）'; }
        }
      }
      start = -1;
    };
    for (let i = 0; i < r.n; i += 2) {
      let hit = -1;
      const nearEnd = !r.full && (r.s[i] < 40 || r.length - r.s[i] < 40);   // ramps fork and merge at their ends
      if (drawn(r, i) && !nearEnd) {
        const f = r.frame(r.s[i]);
        const dL = r.drawLeft ? r.drawLeft[i] : f.left, dO = r.drawOuter ? r.drawOuter[i] : f.outer;
        const half = (dO - dL) / 2, cu = (dO + dL) / 2;
        const cx = r.x[i] - r.tz[i] * cu, cz = r.z[i] + r.tx[i] * cu;   // centre of the paved width
        for (const [qi, [k]] of net.nearSamples(cx, cz, 45)) {
          if (qi === r.idx) continue;
          const Q = net.roads[qi]; if (!drawn(Q, k) || (!Q.full && (Q.s[k] < 40 || Q.length - Q.s[k] < 40))) continue;
          if (onPaved(Q, cx, cz, r.y[i], k, -Math.min(1.5, half * 0.4), 1.0, true)) { hit = qi; break; }
        }
      }
      if (hit >= 0 && (start < 0 || hit === other) && (start < 0 || i - last <= 6)) { if (start < 0) { start = i; other = hit; } last = i; }
      else { flush(); if (hit >= 0) { start = i; last = i; other = hit; } }
    }
    flush();
  }
  // 6. the same street drawn as two two-way roads side by side (user 2026-12-22, 中正一路): two routes
  // with the same road name, both drawn, running parallel at one level less than 30 m apart
  // 7. a stretch another road draws for a route must pave the route's own lanes
  const routes = net.roads.filter(r => r.full), nameOf = (r, i) => r.data.names[r.data.samples.name[i]].name;
  for (const r of routes) {
    runs(r, i => {
      if (r.kind[i] !== 0 || r.flags.skipSurface[i] || r.cs.opp[i] < 0.5) return 0;
      for (const [qi, [k]] of net.nearSamples(r.x[i], r.z[i], 30)) {
        const Q = net.roads[qi];
        if (qi <= r.idx || !Q.full || Q.kind[k] !== 0 || Q.flags.skipSurface[k] || Q.cs.opp[k] < 0.5 || nameOf(Q, k) !== nameOf(r, i)) continue;
        if (Math.abs(Q.y[k] - r.y[i]) > 1.5 || Math.abs(Q.tx[k] * r.tx[i] + Q.tz[k] * r.tz[i]) < 0.9) continue;
        return Math.max(0.1, Math.hypot(Q.x[k] - r.x[i], Q.z[k] - r.z[i]));
      }
      return 0;
    }, 'twin', v => `兩條路線各畫一條雙向道路，相距最多 ${v.toFixed(0)} m`);
    runs(r, i => {
      if (r.kind[i] !== 0 || !r.flags.skipSurface[i]) return 0;
      const a = r.cs.ownA[i], b = r.cs.ownB[i];
      let miss = 0;
      for (let u = a + 0.3; u <= b - 0.3; u += 0.8) {
        const x = r.x[i] - r.tz[i] * u, z = r.z[i] + r.tx[i] * u;
        if (![...net.nearSamples(x, z, 40)].some(([qi, [k]]) => qi !== r.idx && !net.roads[qi].flags.skipSurface[k] && onPaved(net.roads[qi], x, z, r.y[i], k, 0.4, 1.5, true))) miss += 0.8;
      }
      return miss;
    }, 'unpaved', v => `約 ${v.toFixed(1)} m 寬的車道沒有鋪面`);
    // short or narrow ones lie in junction boxes and tapers, where the side streets pave the rest
    for (const it of issues) if (it.road === r.id && ((it.kind === 'unpaved' && (it.s1 - it.s0 < 10 || parseFloat(it.detail.slice(2)) < 2)) || (it.kind === 'twin' && it.s1 - it.s0 < 10))) it.level = 1;
  }
  issues.sort((a, b) => b.level - a.level || a.road.localeCompare(b.road) || a.s0 - b.s0);
  return issues;
}

// Base map of the drive's 2D maps (routes/basemap.json, scripts/fetch-drive-basemap.py; Overture Maps,
// derived from OpenStreetMap, ODbL 1.0): major roads, railways, water and Kaohsiung district areas in
// the common drive frame. User 2026-12-12: the expanded map must show more than the current route, so
// a driver can tell where in Kaohsiung they are. 2D only; nothing here is built in 3D.

const ROAD_STYLE = {   // colour, width at 1 px/m (clamped), min. scale (px per m) to draw
  motorway: ['#d9b98f', 26, 1.2, 0], trunk: ['#d4bf9c', 22, 1.1, 0], primary: ['#c9c1b2', 18, 0.9, 0],
  secondary: ['#b4b0a6', 14, 0.7, 0.05], tertiary: ['#9ea39c', 10, 0.55, 0.12],
};
const ORDER = ['tertiary', 'secondary', 'primary', 'trunk', 'motorway'];

function prep(list) {
  return list.map(a => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < a.length; i += 2) { x0 = Math.min(x0, a[i]); x1 = Math.max(x1, a[i]); z0 = Math.min(z0, a[i + 1]); z1 = Math.max(z1, a[i + 1]); }
    return { p: a, b: [x0, x1, z0, z1] };
  });
}

function insideRing(a, x, z) {
  let c = false;
  for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2) {
    if ((a[i + 1] > z) !== (a[j + 1] > z) && x < a[i] + (z - a[i + 1]) * (a[j] - a[i]) / (a[j + 1] - a[i + 1])) c = !c;
  }
  return c;
}

export function createBasemap(doc) {
  const roads = {}; for (const k of ORDER) roads[k] = prep(doc.roads[k] || []);
  const land = prep(doc.land || []), rail = prep(doc.rail || []), water = prep(doc.water || []), rivers = prep(doc.rivers || []);
  const districts = (doc.districts || []).map(d => ({ name: d.name, at: d.at, rings: prep(d.rings) }));
  const names = doc.names || [];

  function districtAt(x, z) {
    for (const d of districts) for (const r of d.rings) if (x >= r.b[0] && x <= r.b[1] && z >= r.b[2] && z <= r.b[3] && insideRing(r.p, x, z)) return d.name;
    return null;
  }

  // P: frame -> canvas px; box: visible frame box [x0, x1, z0, z1]; scale: px per metre
  function path(ctx, P, items, box, close = false) {
    ctx.beginPath();
    for (const it of items) {
      const b = it.b; if (b[1] < box[0] || b[0] > box[1] || b[3] < box[2] || b[2] > box[3]) continue;
      const a = it.p; let [px, py] = P(a[0], a[1]); ctx.moveTo(px, py);
      for (let i = 2; i < a.length; i += 2) { [px, py] = P(a[i], a[i + 1]); ctx.lineTo(px, py); }
      if (close) ctx.closePath();
    }
  }

  function draw(ctx, P, box, scale, opts = {}) {
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (land.length) {   // sea everywhere, then the land of Kaohsiung / Pingtung
      const [ax, ay] = P(box[0], box[2]), [bx, by] = P(box[1], box[3]), [cx, cy] = P(box[0], box[3]), [dx, dy] = P(box[1], box[2]);
      ctx.fillStyle = '#5f7880'; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(dx, dy); ctx.lineTo(bx, by); ctx.lineTo(cx, cy); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#49544f'; path(ctx, P, land, box, true); ctx.fill();
    }
    // district areas (alternate soft tones) and borders
    districts.forEach((d, k) => { ctx.fillStyle = k % 2 ? '#4d5853' : '#4a5550'; path(ctx, P, d.rings, box, true); ctx.fill(); });
    ctx.strokeStyle = '#d9d2c540'; ctx.lineWidth = 1; ctx.setLineDash([5, 4]);
    for (const d of districts) { path(ctx, P, d.rings, box, true); ctx.stroke(); }
    ctx.setLineDash([]);
    // water
    ctx.fillStyle = '#6f8a92'; path(ctx, P, water, box, true); ctx.fill('evenodd');
    // rivers: thin, muted (user 2026-12-19: too many, too busy; small streams/drains are left out by fetch-drive-basemap.py)
    ctx.strokeStyle = '#6f8a92b0'; ctx.lineWidth = Math.max(0.8, Math.min(2.5, 18 * scale)); path(ctx, P, rivers, box); ctx.stroke();
    // railways
    ctx.strokeStyle = '#a89c94'; ctx.lineWidth = 1.4; ctx.setLineDash([6, 4]); path(ctx, P, rail, box); ctx.stroke(); ctx.setLineDash([]);
    // roads, minor first
    for (const k of ORDER) {
      const [col, w, maxW, minScale] = ROAD_STYLE[k];
      if (scale < minScale) continue;
      ctx.strokeStyle = col + (k === 'tertiary' ? 'aa' : 'dd'); ctx.lineWidth = Math.max(k === 'tertiary' ? 0.6 : 0.9, Math.min(w * scale, maxW * (opts.wide ? 3 : 1.8)));
      path(ctx, P, roads[k], box); ctx.stroke();
    }
    ctx.restore();
  }

  // district names (big, faint) and road names (when zoomed in), avoiding `fits` collisions
  function labels(ctx, P, box, scale, W, H, fits, placed) {
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `700 ${scale > 0.05 ? 14 : 12}px "PingFang TC","Noto Sans TC",sans-serif`; ctx.fillStyle = '#e8e1d455';
    for (const d of districts) {
      const [x, y] = P(d.at[0], d.at[1]); if (x < 20 || x > W - 20 || y < 20 || y > H - 20) continue;
      ctx.fillText(d.name, x, y);
    }
    if (scale > 0.07) {
      ctx.font = `600 ${scale > 0.2 ? 12 : 11}px "PingFang TC","Noto Sans TC",sans-serif`;
      const done = new Set();
      for (const [nm, x, z, ang, cls, len] of names) {
        if (done.has(nm) || len * scale < 24 || x < box[0] || x > box[1] || z < box[2] || z > box[3]) continue;
        const [px, py] = P(x, z), tw = ctx.measureText(nm).width + 6;
        if (!fits(px - tw / 2, py - 8, tw, 16)) continue;
        placed.push([px - tw / 2, py - 8, tw, 16]); done.add(nm);
        ctx.lineWidth = 3; ctx.strokeStyle = '#2c3531cc'; ctx.strokeText(nm, px, py);
        ctx.fillStyle = cls === 'motorway' ? '#f0d7ae' : '#ece6da'; ctx.fillText(nm, px, py);
      }
    }
    ctx.restore();
  }

  return { draw, labels, districtAt, source: doc.source };
}

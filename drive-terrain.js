// Shared ground height of the drive routes (routes/terrain.json, scripts/fetch-drive-terrain.py):
// one 40 m grid in the common drive frame (x east, z south, metres from the Yanchao gate),
// interpolated with Catmull-Rom bicubic weights. scripts/build-drive-route.py reads the same file
// with the same formula (terrain_height), so road groundY and the terrain drawn around it agree.
// Cells that are not stored (far from every route) repeat the nearest stored cell of their row,
// empty rows the nearest non-empty row.

function decodeRow(b64) {
  if (!b64) return null;
  const bin = atob(b64), n = bin.length >> 1, out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8);
    if (v & 0x8000) v -= 0x10000;
    out[i] = v / 100;
  }
  return out;
}

// Distance from (x, z) to a polygon, 0 inside it.
function outside(poly, x, z) {
  let best = Infinity, inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, az] = poly[j], [bx, bz] = poly[i], dx = bx - ax, dz = bz - az;
    if ((az > z) !== (bz > z) && x < ax + (z - az) / (bz - az) * dx) inside = !inside;
    const f = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - dx * f, z - az - dz * f));
  }
  return inside ? 0 : best;
}

export function createTerrain(data) {
  const { nx, nz, cell, x0, z0 } = data;
  const grid = new Float32Array(nx * nz);
  const filled = new Uint8Array(nz);
  for (let r = 0; r < nz; r++) {
    const [a, b64] = data.rows[r];
    const vals = decodeRow(b64);
    if (!vals || !vals.length) continue;
    filled[r] = 1;
    for (let c = 0; c < nx; c++) grid[r * nx + c] = vals[Math.max(0, Math.min(vals.length - 1, c - a))];
  }
  for (let r = 0; r < nz; r++) {
    if (filled[r]) continue;
    let k = 1;
    while (!(r - k >= 0 && filled[r - k]) && !(r + k < nz && filled[r + k]) && k < nz) k++;
    const src = r - k >= 0 && filled[r - k] ? r - k : r + k;
    if (src >= 0 && src < nz) grid.copyWithin(r * nx, src * nx, src * nx + nx);
  }
  const at = (c, r) => grid[Math.max(0, Math.min(nz - 1, r)) * nx + Math.max(0, Math.min(nx - 1, c))];
  const w = t => [((-0.5 * t + 1) * t - 0.5) * t, (1.5 * t - 2.5) * t * t + 1, ((-1.5 * t + 2) * t + 0.5) * t, (0.5 * t - 0.5) * t * t];
  const valleys = [];   // stream valleys (carve)
  const pads = [];   // level grounds laid into the grid (flatten)
  function gridAt(x, z) {
    const gx = (x - x0) / cell, gz = (z - z0) / cell;
    const c = Math.floor(gx), r = Math.floor(gz);
    const wx = w(gx - c), wz = w(gz - r);
    let h = 0;
    for (let j = 0; j < 4; j++) {
      const row = r - 1 + j;
      h += wz[j] * (wx[0] * at(c - 1, row) + wx[1] * at(c, row) + wx[2] * at(c + 1, row) + wx[3] * at(c + 2, row));
    }
    return h;
  }
  function heightAt(x, z) {
    let h = gridAt(x, z);
    for (const p of pads) {
      if (x < p.box[0] || x > p.box[1] || z < p.box[2] || z > p.box[3]) continue;
      const d = Math.max(0, outside(p.poly, x, z) - p.margin);
      if (d >= p.blend) continue;
      const t = d / p.blend, w1 = t * t * (3 - 2 * t);
      h = p.y + (h - p.y) * w1;
    }
    for (const v of valleys) if (x > v.box[0] && x < v.box[1] && z > v.box[2] && z < v.box[3]) h = Math.min(h, v.level(x, z));
    return h;
  }
  // Level the ground inside `poly` (and `margin` m around it) at y, easing back to the grid over `blend` m.
  function flatten(poly, y, margin = 40, blend = 60) {
    const xs = poly.map(p => p[0]), zs = poly.map(p => p[1]), r = margin + blend;
    pads.push({ poly, y, margin, blend, box: [Math.min(...xs) - r, Math.max(...xs) + r, Math.min(...zs) - r, Math.max(...zs) + r] });
  }
  // Cut a stream's valley into the ground: `line` the stream, `bed` its level, `bank` [[m from it, rise]], and from
  // `far[0]` m off `centre` on the bed rises by far[1] per metre (scripts/drive_gate_link.py bank(), same formula).
  function carve({ line, bed, bank, centre, far }) {
    const xs = line.map(p => p[0]), zs = line.map(p => p[1]), r = bank[bank.length - 1][0];
    valleys.push({ box: [Math.min(...xs) - r, Math.max(...xs) + r, Math.min(...zs) - r, Math.max(...zs) + r], level(x, z) {
      let d = Infinity;
      for (let i = 1; i < line.length; i++) {
        const [ax, az] = line[i - 1], dx = line[i][0] - ax, dz = line[i][1] - az, f = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        d = Math.min(d, Math.hypot(x - ax - dx * f, z - az - dz * f));
      }
      let k = 1; while (k < bank.length - 1 && d > bank[k][0]) k++;
      const [a, ya] = bank[k - 1], [b, yb] = bank[k];
      return bed + ya + (yb - ya) * (d - a) / (b - a) + Math.max(0, Math.hypot(x - centre[0], z - centre[1]) - far[0]) * far[1];
    } });
  }
  for (const p of data.pads || []) flatten(p.poly, p.y, p.margin, p.blend);
  return { heightAt, flatten, carve, cell, origin: data.origin };
}

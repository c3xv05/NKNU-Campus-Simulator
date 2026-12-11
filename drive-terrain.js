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
  function heightAt(x, z) {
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
  return { heightAt, cell, origin: data.origin };
}

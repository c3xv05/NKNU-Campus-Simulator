#!/usr/bin/env python3
"""Build the shared ground-height grid of the drive routes (user 2026-12-11: one map for all routes).

Every drive route (routes/<id>/route.json) and every ramp is drawn in one frame (local tangent
plane at the Yanchao gate, x east, z south, metres; FRAME_ORIGIN in scripts/build-drive-route.py),
and the ground under all of them comes from this one grid, so the same place has the same height
whichever road it is seen from. Source: Mapzen Terrain Tiles / USGS SRTM (terrarium, zoom 14),
the same source as scripts/sample-terrain.py (Yanchao campus) and the former per-route profiles.

Processing (MODEL APPROXIMATION of the bare ground):
- each 40 m cell = mean of 4 x 4 bilinear samples (10 m apart);
- south of the 橫山 hills (lat < 22.760, blended over 0.015 deg) SRTM surface spikes from tall
  buildings and viaducts are suppressed with a 25th-percentile lower envelope over +-200 m;
- Gaussian smoothing, sigma 70 m in the hills (lat > 22.75) and 120 m on the plain;
- only cells within KEEP m of a route line are stored (rows: [first column, base64 int16 cm]).

Writes routes/terrain.json (read by scripts/build-drive-route.py and drive-world.js/drive-terrain.js).
Usage: python scripts/fetch-drive-terrain.py
"""
import base64, datetime, io, json, math, sys, urllib.request
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ROUTES = ('highway', 'highway-north', 'surface', 'surface-n10')
ORIGIN = (120.40432, 22.78178)        # = FRAME_ORIGIN in build-drive-route.py
ZOOM = 14
CELL = 40.0
SUB = 4                               # sub-samples per cell side
MARGIN = 1200.0                       # bbox margin around the routes (m)
KEEP = 1000.0                         # cells kept within this distance of a route line (m)
CACHE = Path('/tmp/nknu-elevation-tiles')
R = 6371008.8
UA = {'User-Agent': 'NKNU-Campus-Simulator/1.0'}


def project(lon, lat):
    return (math.radians(lon - ORIGIN[0]) * R * math.cos(math.radians(ORIGIN[1])),
            -math.radians(lat - ORIGIN[1]) * R)


def unproject(x, z):
    return (ORIGIN[0] + math.degrees(x / (R * math.cos(math.radians(ORIGIN[1])))),
            ORIGIN[1] - math.degrees(z / R))


def tile(tx, ty):
    CACHE.mkdir(parents=True, exist_ok=True)
    f = CACHE / f'{ZOOM}-{tx}-{ty}.png'
    if not f.exists():
        url = f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{ZOOM}/{tx}/{ty}.png'
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as resp:
            f.write_bytes(resp.read())
    a = np.asarray(Image.open(f).convert('RGB'), dtype=np.float64)
    return a[:, :, 0] * 256 + a[:, :, 1] + a[:, :, 2] / 256 - 32768


def gauss1d(a, sigma_cells, axis):
    r = int(math.ceil(3 * sigma_cells))
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma_cells) ** 2)
    k /= k.sum()
    pad = [(0, 0)] * a.ndim
    pad[axis] = (r, r)
    p = np.pad(a, pad, mode='edge')
    out = np.zeros_like(a)
    n = a.shape[axis]
    for j, w in enumerate(k):
        sl = [slice(None)] * a.ndim
        sl[axis] = slice(j, j + n)
        out += w * p[tuple(sl)]
    return out


# Level ground laid into the grid (drive-terrain.js pads, build-drive-route.py terrain_height): the
# forecourt inside the Yanchao gate, which the smoothed hillside tilts sideways by 10 % (user 2026-12-22).
PADS = [{'poly': [[-22, -60], [32, -60], [32, 1], [-22, 1]], 'y': 91.4, 'margin': 0, 'blend': 40}]


def main():
    lines = []
    for rid in ROUTES:
        src = json.loads((ROOT / f'routes/source/{rid}-osrm.json').read_text())
        lines.append([project(lo, la) for lo, la in src['routes'][0]['geometry']['coordinates']])
    xs = [p[0] for l in lines for p in l]
    zs = [p[1] for l in lines for p in l]
    x0 = math.floor((min(xs) - MARGIN) / CELL) * CELL
    z0 = math.floor((min(zs) - MARGIN) / CELL) * CELL
    nx = int(math.ceil((max(xs) + MARGIN - x0) / CELL)) + 1
    nz = int(math.ceil((max(zs) + MARGIN - z0) / CELL)) + 1
    # sample positions (sub-cells) -> lon/lat -> terrarium pixel coordinates
    off = (np.arange(SUB) + 0.5) / SUB - 0.5
    gx = x0 + (np.arange(nx)[:, None] + off[None, :]).reshape(-1) * CELL
    gz = z0 + (np.arange(nz)[:, None] + off[None, :]).reshape(-1) * CELL
    lon = ORIGIN[0] + np.degrees(gx / (R * math.cos(math.radians(ORIGIN[1]))))
    lat = ORIGIN[1] - np.degrees(gz / R)
    scale = 2 ** ZOOM * 256
    px = (lon + 180.0) / 360.0 * scale - 0.5
    py = (1.0 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2.0 * scale - 0.5
    tx0, tx1 = int(px.min() // 256), int((px.max() + 1) // 256)
    ty0, ty1 = int(py.min() // 256), int((py.max() + 1) // 256)
    mosaic = np.zeros(((ty1 - ty0 + 1) * 256, (tx1 - tx0 + 1) * 256))
    for ty in range(ty0, ty1 + 1):
        for tx in range(tx0, tx1 + 1):
            mosaic[(ty - ty0) * 256:(ty - ty0 + 1) * 256, (tx - tx0) * 256:(tx - tx0 + 1) * 256] = tile(tx, ty)
    print(f'{(tx1 - tx0 + 1) * (ty1 - ty0 + 1)} tiles', file=sys.stderr)
    PX = px - tx0 * 256
    PY = py - ty0 * 256
    ix, iy = np.floor(PX).astype(int), np.floor(PY).astype(int)
    fx, fy = PX - ix, PY - iy
    # bilinear on the (z, x) sub-sample lattice
    IY, IX = iy[:, None], ix[None, :]
    FY, FX = fy[:, None], fx[None, :]
    m = mosaic
    sub = ((m[IY, IX] * (1 - FX) + m[IY, IX + 1] * FX) * (1 - FY)
           + (m[IY + 1, IX] * (1 - FX) + m[IY + 1, IX + 1] * FX) * FY)
    raw = sub.reshape(nz, SUB, nx, SUB).mean(axis=(1, 3))
    # despike the plain: 25th percentile over +-200 m, blended in south of 22.760
    cell_lat = ORIGIN[1] - np.degrees((z0 + np.arange(nz) * CELL) / R)
    w = int(round(200 / CELL))
    pad = np.pad(raw, w, mode='edge')
    win = np.lib.stride_tricks.sliding_window_view(pad, (2 * w + 1, 2 * w + 1))
    low = np.percentile(win.reshape(nz, nx, -1), 25, axis=2)
    t = np.clip((22.760 - cell_lat) / 0.015, 0, 1)[:, None]
    desp = np.where(raw > low, raw + (low - raw) * t, raw)
    # Gaussian: 70 m in the hills, 120 m on the plain (blended between 22.74 and 22.76)
    hill = gauss1d(gauss1d(desp, 70 / CELL, 0), 70 / CELL, 1)
    plain = gauss1d(gauss1d(desp, 120 / CELL, 0), 120 / CELL, 1)
    b = np.clip((cell_lat - 22.74) / 0.02, 0, 1)[:, None]
    ground = plain + (hill - plain) * b
    # keep only cells near a route line
    keep = np.zeros((nz, nx), dtype=bool)
    rc = int(math.ceil(KEEP / CELL))
    for l in lines:
        dense = []
        for (ax, az), (bx, bz) in zip(l, l[1:]):
            k = max(1, int(math.hypot(bx - ax, bz - az) / (CELL / 2)))
            dense += [(ax + (bx - ax) * j / k, az + (bz - az) * j / k) for j in range(k)]
        dense.append(l[-1])
        for x, z in dense:
            cx, cz = int(round((x - x0) / CELL)), int(round((z - z0) / CELL))
            for dz in range(-rc, rc + 1):
                span = int(math.sqrt(max(0, rc * rc - dz * dz)))
                if 0 <= cz + dz < nz:
                    keep[cz + dz, max(0, cx - span):min(nx, cx + span + 1)] = True
    cm = np.clip(np.round(ground * 100), -32000, 32000).astype('<i2')
    rows = []
    for r in range(nz):
        cols = np.nonzero(keep[r])[0]
        if not len(cols):
            rows.append([0, ''])
            continue
        a, bcol = int(cols[0]), int(cols[-1]) + 1
        rows.append([a, base64.b64encode(cm[r, a:bcol].tobytes()).decode()])
    out = {
        'note': 'Shared ground height of the drive routes (MODEL APPROXIMATION of bare ground): Mapzen Terrain Tiles / USGS SRTM '
                '(terrarium zoom 14) read on %s by scripts/fetch-drive-terrain.py; 40 m cells, plain despiked (25th percentile '
                '+-200 m south of 22.760) and Gaussian-smoothed (70 m hills / 120 m plain). Heights in cm, int16 little-endian, '
                'base64 per row from its first stored column; cells farther than %g m from every route are not stored.'
                % (datetime.date.today().isoformat(), KEEP),
        'origin': list(ORIGIN), 'cell': CELL, 'x0': x0, 'z0': z0, 'nx': nx, 'nz': nz, 'pads': PADS, 'rows': rows,
    }
    path = ROOT / 'routes/terrain.json'
    path.write_text(json.dumps(out, separators=(',', ':')) + '\n')
    gate = ground[int(round(-z0 / CELL)), int(round(-x0 / CELL))]
    print(f'{path.relative_to(ROOT)}: {nx} x {nz} cells, {keep.sum()} kept, {path.stat().st_size / 1024:.0f} KB, gate {gate:.1f} m')


if __name__ == '__main__':
    main()

"""Quantify how far the smoothed drive-route centre line (routes/<id>/route.json) strays from the
raw OSRM polyline (routes/source/<id>-osrm.json), and how coarse that raw polyline is.

Read-only diagnostic: writes nothing. Usage: python scripts/analyze-route-deviation.py [id ...]
Distances are metres in the route's local frame (same projection as build-drive-route.py).
"""
import json, math, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
R = 6371008.8


def project(lon, lat, lon0, lat0):
    return (math.radians(lon - lon0) * R * math.cos(math.radians(lat0)),
            -math.radians(lat - lat0) * R)


def seg_dist(p, a, b):
    ax, az = a; bx, bz = b; px, pz = p
    dx, dz = bx - ax, bz - az
    L2 = dx * dx + dz * dz
    t = 0.0 if L2 == 0 else max(0.0, min(1.0, ((px - ax) * dx + (pz - az) * dz) / L2))
    return math.hypot(px - (ax + t * dx), pz - (az + t * dz))


def analyze(rid):
    src = json.loads((ROOT / f'routes/source/{rid}-osrm.json').read_text())
    route = src['routes'][0]
    steps = [s for leg in route['legs'] for s in leg['steps']]
    lon0, lat0 = steps[0]['geometry']['coordinates'][0]
    raw, names = [], []
    for st in steps:
        for k, (lon, lat) in enumerate(st['geometry']['coordinates']):
            p = project(lon, lat, lon0, lat0)
            if raw and math.hypot(p[0] - raw[-1][0], p[1] - raw[-1][1]) < 0.01:
                continue
            raw.append(p); names.append(st.get('name') or st.get('ref') or '')
    gaps = [math.hypot(raw[i + 1][0] - raw[i][0], raw[i + 1][1] - raw[i][1]) for i in range(len(raw) - 1)]
    rj = json.loads((ROOT / f'routes/{rid}/route.json').read_text())
    xs, zs = rj['samples']['x'], rj['samples']['z']
    nm = [rj['names'][i] if isinstance(rj['names'][i], str) else str(rj['names'][i]) for i in range(len(rj['names']))]
    # deviation of each model sample from the raw polyline (bounded window search along the raw line)
    dev, j = [], 0
    for i in range(len(xs)):
        p = (xs[i], zs[i])
        best, bj = 1e18, j
        for k in range(max(0, j - 40), min(len(raw) - 1, j + 80)):
            d = seg_dist(p, raw[k], raw[k + 1])
            if d < best: best, bj = d, k
        j = bj; dev.append(best)
    n = len(dev)
    mean = sum(dev) / n
    srt = sorted(dev)
    print(f'== {rid}: raw OSRM pts {len(raw)} (median gap {sorted(gaps)[len(gaps)//2]:.1f} m, max gap {max(gaps):.0f} m), '
          f'model samples {n} (step {rj["step"]} m), length {rj["length"]:.0f} m')
    print(f'   deviation model->raw: mean {mean:.2f} m, p95 {srt[int(n*.95)]:.2f} m, max {srt[-1]:.2f} m; '
          f'>3 m: {sum(d>3 for d in dev)} samples ({100*sum(d>3 for d in dev)/n:.1f}%), >8 m: {sum(d>8 for d in dev)}')
    # worst stretches (merge samples >3 m separated by <60 m)
    runs, cur = [], None
    for i, d in enumerate(dev):
        if d > 3:
            if cur and i - cur[1] <= 15: cur[1] = i; cur[2] = max(cur[2], d)
            else:
                if cur: runs.append(cur)
                cur = [i, i, d]
    if cur: runs.append(cur)
    runs.sort(key=lambda r: -r[2])
    print('   worst stretches (s from start, peak deviation, road):')
    for a, b, m in runs[:12]:
        nid = rj['samples']['name'][(a + b) // 2]
        print(f'     s={a*rj["step"]/1000:6.2f}-{b*rj["step"]/1000:6.2f} km  peak {m:5.1f} m  {nm[nid]}')


for rid in (sys.argv[1:] or ['highway', 'surface']):
    analyze(rid)

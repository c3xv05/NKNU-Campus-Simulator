#!/usr/bin/env python3
"""校區聯絡道 between the Yanchao gate and 深中路 (user 2026-12-22: 燕巢校區門口那邊要修正).

The real road (OSM: two one-way ways ~10 m apart; NLSC 2023 orthophoto) is divided all the way: one
lane each way beside a planted median, ending at the gate in an open forecourt around the 警衛室,
out on its west side and in on its east side. OSRM followed the carriageway we drive on, so every
route drew a narrow two-way road of its own and the two directions had a gate each. All four routes
now take ONE centre line, the middle of the two OSM ways (routes/source/yanchao-gate-osm.json).

`python scripts/drive_gate_link.py` writes routes/yanchao-gate.json, what is seen around the gate
(drive-gate.js): forecourt, 警衛室, barriers and teardrop bed of data/campus.json moved into the drive
frame, and the old 深中路 beside it from OSM. Widths, forest and heights are model approximations.
"""
import json, math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'routes/source/yanchao-gate-osm.json'
OFFSET = (-274.74, 524.84)               # campus = drive + offset (campus-link.js)
NAMES = ('校區聯絡道', '燕巢校區入口', '')
END_X = 158.0                            # the bridge reaches 深中路
# from the middle of the campus page's two gates to where the two ways run side by side (orthophoto)
# (the start is set so that the 4 m samples of every route stay where they were beyond 深中路)
GATE_LINE = [(6.9, 0.54), (7.6, 9.0), (10.6, 21.0), (15.2, 34.0), (19.0, 47.0)]
SPLIT_Z = 58.0
LANES = 1.3                              # one wide lane each way, ~4.6 m (orthophoto ~5.5 m with its shoulder)
ISLAND_GATE = 10.1                       # m between the lanes at the 警衛室: they meet the two gates
ISLAND = 2.2
ISLAND_FULL = 12.0                       # m from the gate where it starts to narrow
ISLAND_DONE = 80.0
OPEN = (9.0, 44.0)                       # m from the gate: open forecourt, no island


def _load(project, lon0, lat0):
    d = json.loads(SRC.read_text())
    return {k: [project(lo, la, lon0, lat0) for lo, la in v] for k, v in d['lines'].items()}


def _nearest(P, x, z):
    best = None
    for (ax, az), (bx, bz) in zip(P, P[1:]):
        dx, dz = bx - ax, bz - az
        f = max(0.0, min(1.0, ((x - ax) * dx + (z - az) * dz) / ((dx * dx + dz * dz) or 1.0)))
        q = (ax + dx * f, az + dz * f)
        d = math.hypot(q[0] - x, q[1] - z)
        if best is None or d < best[0]:
            best = (d, q)
    return best[1]


def centre_line(project, lon0, lat0):
    L = _load(project, lon0, lat0)
    out, east = list(GATE_LINE), L['in']
    for (ax, az), (bx, bz) in zip(L['out'], L['out'][1:]):
        n = max(1, round(math.hypot(bx - ax, bz - az) / 5))
        for k in range(n):
            x, z = ax + (bx - ax) * k / n, az + (bz - az) * k / n
            if z < SPLIT_Z or x > END_X:
                continue
            q = _nearest(east, x, z)
            out.append(((x + q[0]) / 2, (z + q[1]) / 2))
    return out


def replace(route_id, pts, attrs, project, lon0, lat0):
    """The raw route points between the gate and 深中路 replaced by the shared line."""
    line = centre_line(project, lon0, lat0)
    rev = route_id == 'highway-north'
    if rev:
        pts, attrs = pts[::-1], attrs[::-1]
    k = next(i for i, p in enumerate(pts) if p[0] > END_X and p[1] > 400)
    while math.hypot(pts[k][0] - line[-1][0], pts[k][1] - line[-1][1]) < 12:
        k += 1
    d, mat, base = 0.0, [], attrs[0]
    for i, p in enumerate(line):
        if i:
            d += math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1])
        t = max(0.0, min(1.0, (d - ISLAND_FULL) / (ISLAND_DONE - ISLAND_FULL)))
        mat.append(dict(base, cityLanes=LANES, cityIsland=ISLAND_GATE + (ISLAND - ISLAND_GATE) * t))
    pts, attrs = line + pts[k:], mat + attrs[k:]
    return (pts[::-1], attrs[::-1]) if rev else (pts, attrs)


def mirror(route_id, points, attrs, length=430.0):
    """國道北上 comes in on 國道's own line, driven the other way."""
    if route_id != 'highway-north':
        return points, attrs
    T = json.loads((ROOT / 'routes/highway/route.json').read_text())
    P = list(zip(T['samples']['x'], T['samples']['z']))[:int(length / T['step']) + 1]
    tail = []
    for a, b in zip(P, P[1:]):
        n = max(1, round(math.hypot(b[0] - a[0], b[1] - a[1])))
        tail += [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(n)]
    tail = (tail + [P[-1]])[::-1]
    near = lambda q: min(range(max(0, len(points) - 700), len(points)), key=lambda k: math.hypot(points[k][0] - q[0], points[k][1] - q[1]))
    cut = near(tail[0])
    return points[:cut] + tail, attrs[:cut] + [dict(attrs[near(q)], twin=1.0) for q in tail]



def restore_junctions(old, out, s, fresh):
    if not old:
        return fresh
    ox, oz, step = old['samples']['x'], old['samples']['z'], old['step']
    at = [out[min(range(len(s)), key=lambda k: abs(s[k] - j['s']))] for j in fresh]
    res = list(fresh)
    for j in old['junctions']:
        i = min(len(ox) - 1, round(j['s'] / step))
        if any(math.hypot(p[0] - ox[i], p[1] - oz[i]) < 14 for p in at):
            continue
        k = min(range(len(out)), key=lambda q: math.hypot(out[q][0] - ox[i], out[q][1] - oz[i]))
        if math.hypot(out[k][0] - ox[i], out[k][1] - oz[i]) < 4:
            res.append(dict(j, s=round(s[k], 1)))
    return sorted(res, key=lambda j: j['s'])


def scene():
    from shapely.geometry import Polygon, LineString, box
    from shapely.ops import unary_union
    import sys
    sys.path.insert(0, str(ROOT / 'scripts'))
    c = json.loads((ROOT / 'data/campus.json').read_text())
    mv = lambda p: (p[0] - OFFSET[0], p[1] - OFFSET[1])
    window = box(-75, -95, 100, 1.2)      # inside the gate; outside it the route draws the road
    apron = Polygon([mv(p) for p in c['entranceApron']['ring']], [[mv(p) for p in h] for h in c['entranceApron'].get('holes', [])]).buffer(0)
    bed = Polygon([mv(p) for p in c['flowerbed']['ring']]).buffer(0)
    roads = [LineString([mv(p) for p in r['line']]).buffer((r.get('width') or 7) / 2, cap_style=2)
             for r in c['roads'] if len(r['line']) > 1 and LineString([mv(p) for p in r['line']]).intersects(window)]
    paved = unary_union([apron] + roads).intersection(window).buffer(4).buffer(-6).buffer(2).difference(bed).simplify(0.05)
    polys = list(paved.geoms) if hasattr(paved, 'geoms') else [paved]
    R2 = lambda ring: [[round(x, 2), round(z, 2)] for x, z in list(ring)[:-1]]
    g = c['gatehouse']
    from importlib import import_module
    bd = import_module("build-drive-route")
    L = _load(bd.project, *bd.FRAME_ORIGIN)
    out = {
        'note': 'Yanchao gate as seen from the drive, drive frame (scripts/drive_gate_link.py): data/campus.json forecourt, 警衛室, barriers, '
                'teardrop bed and roads minus the campus-link offset; 深中路 (OSM 218881804) beside it. © OpenStreetMap contributors (ODbL). '
                'Widths and heights are model approximations.',
        'paved': [{'ring': R2(p.exterior.coords), 'holes': [R2(h.coords) for h in p.interiors]} for p in polys if p.area > 20],
        'flowerbed': R2(bed.exterior.coords),
        'gatehouse': {'center': [round(v, 2) for v in mv(g['center'])], 'width': round(g['width'], 2), 'depth': g['depth'], 'height': g['height'],
                      'gates': [[round(v, 2) for v in mv(p)] for p in g['gates']]},
        'sideRoad': {'name': '深中路', 'width': 8.0, 'line': [[round(v, 2) for v in p] for p in L['side'] if p[1] > 30]},
        # forecourt outside the gate, west of the route's own surface: [z, west edge x] (NLSC 2023 orthophoto)
        'forecourt': [[0.6, -3.4], [8, -3.0], [16, -2.4], [24, -1.6], [31, -0.8], [36, -1.4], [41, -2.2]],
        'hatch': [44.0, 78.0],            # m from the gate: painted chevrons before the planted median
    }
    p = ROOT / 'routes/yanchao-gate.json'
    p.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(p.relative_to(ROOT), p.stat().st_size, 'bytes', len(out['paved']), 'paved')


if __name__ == '__main__':
    scene()

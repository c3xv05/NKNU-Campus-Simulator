#!/usr/bin/env python3
"""校區聯絡道 between the Yanchao gate and 深中路 (user 2026-12-22: 燕巢校區門口那邊要修正).

The real road (OSM: two one-way ways ~10 m apart; NLSC 2023 orthophoto) is divided all the way: one
lane each way beside a planted median, ending at the gate in an open forecourt around the 警衛室,
out on its west side and in on its east side. OSRM followed the carriageway we drive on, so every
route drew a narrow two-way road of its own and the two directions had a gate each. All four routes
now take ONE centre line, the middle of the two OSM ways (routes/source/yanchao-gate-osm.json).

`python scripts/drive_gate_link.py` writes routes/yanchao-gate.json, what is seen around the gate
(drive-gate.js): forecourt, 警衛室, barriers and teardrop bed of data/campus.json moved into the drive
frame, and the old 深中路 beside it from OSM; and the bridge before 深中路 into the four route.json files. Widths, forest and heights are model approximations.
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



# --- the bridge over 面埔前溪 before 深中路 (user 2026-12-25: 現實路先過一個橋才右轉) ----------------
# OSM: both ways are bridge=yes for ~165 m; NLSC orthophoto: one straight deck from the campus side to the
# junction. The deck keeps the road's own heights at both ends with one even ~2.5 % fall between them. The
# stream line and the shape of its banks follow the NLSC 1/5000 map (B5000, 5 m contours); the depth
# (~12 m under the deck) is read from the contours, the rest is a model approximation.
BRIDGE = (296.0, 476.0)                  # m from the gate
DECK_A, DECK_B, DECK_C, DECK_D = 268.0, 340.0, 460.0, 496.0   # vertical curves A-B and C-D, straight between
STREAM = [(260, 290), (230, 323), (194, 345.5), (155, 362), (122, 381.5), (89, 387.5), (47, 399.5), (20, 411.5), (-1, 434), (-17.5, 452), (-17.5, 491), (-11.5, 530)]
STREAM_BED = 46.0
BANK = [(0, 0), (3, 0), (10, 1.3), (40, 4.0), (55, 6.5), (70, 10.5), (85, 13.5), (100, 15.5), (140, 26.0)]   # m from the stream: rise above it
STREAM_FAR = (115.0, 0.12)               # beyond this distance from the bridge the bed rises (the valley is only needed here)


def bank(x, z):
    """Ground of the valley at (x, z): the terrain is cut down to it (drive-terrain.js carve, same formula)."""
    d = min(math.hypot(q[0] - x, q[1] - z) for q in [_nearest(STREAM, x, z)])
    k = next((i for i in range(1, len(BANK)) if d <= BANK[i][0]), len(BANK) - 1)
    (a, ya), (b, yb) = BANK[k - 1], BANK[k]
    mid = STREAM[4]
    return STREAM_BED + ya + (yb - ya) * (d - a) / (b - a) + max(0.0, math.hypot(x - mid[0], z - mid[1]) - STREAM_FAR[0]) * STREAM_FAR[1]


def bridge(route_id, x, z, y, ground):
    """Deck and valley heights for a route's samples (lists changed in place); idempotent."""
    n = len(x)
    order = range(n - 1, -1, -1) if route_id == 'highway-north' else range(n)
    s, seq = 0.0, []
    for k, i in enumerate(order):
        if k:
            j = seq[-1][1]
            s += math.hypot(x[i] - x[j], z[i] - z[j])
        if s > DECK_D + 12:
            break
        seq.append((s, i))
    at = lambda v: min(range(1, len(seq) - 1), key=lambda k: abs(seq[k][0] - v))
    a, d = at(DECK_A), at(DECK_D)
    ya, yd = y[seq[a][1]], y[seq[d][1]]
    ga = (y[seq[a][1]] - y[seq[a - 1][1]]) / (seq[a][0] - seq[a - 1][0])
    gd = (y[seq[d + 1][1]] - y[seq[d][1]]) / (seq[d + 1][0] - seq[d][0])
    sa, sd = seq[a][0], seq[d][0]
    g = 0.025                            # the even fall; it meets the end at DECK_C through the second curve
    yc = yd + g * 0.5 * (sd - DECK_C) - gd * 0.5 * (sd - DECK_C)
    yb = yc + g * (DECK_C - DECK_B)
    def herm(t, h, p0, m0, p1, m1):
        return (2*t**3 - 3*t**2 + 1) * p0 + (t**3 - 2*t**2 + t) * h * m0 + (-2*t**3 + 3*t**2) * p1 + (t**3 - t**2) * h * m1
    for v, i in seq[a + 1:d]:
        if v < DECK_B:
            h = DECK_B - sa; yy = herm((v - sa) / h, h, ya, ga, yb, -g)
        elif v <= DECK_C:
            yy = yc + g * (DECK_C - v)
        else:
            h = sd - DECK_C; yy = herm((v - DECK_C) / h, h, yc, -g, yd, gd)
        y[i] = round(yy, 3)
        # the ground: the road's own bank outside the bridge, the valley under it
        ground[i] = round(min(yy, bank(x[i], z[i])), 3) if BRIDGE[0] <= v <= BRIDGE[1] else y[i]
    return y, ground


def splice_bridge():
    """Write the bridge into the four routes (only the samples of the bridge change)."""
    for f in sorted((ROOT / 'routes').glob('*/route.json')):
        d = json.loads(f.read_text())
        S = d['samples']
        before = (list(S['y']), list(S['groundY']))
        bridge(d['id'], S['x'], S['z'], S['y'], S['groundY'])
        if before != (S['y'], S['groundY']):
            f.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')) + '\n')
        print(d['id'], sum(p != q for p, q in zip(before[0], S['y'])), 'deck samples changed')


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
        'stream': {'name': '面埔前溪', 'line': STREAM, 'bed': STREAM_BED, 'bank': BANK, 'centre': STREAM[4], 'far': STREAM_FAR, 'width': 5.0},
        'bridge': list(BRIDGE),
        'hatch': [44.0, 78.0],            # m from the gate: painted chevrons before the planted median
    }
    p = ROOT / 'routes/yanchao-gate.json'
    p.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(p.relative_to(ROOT), p.stat().st_size, 'bytes', len(out['paved']), 'paved')


if __name__ == '__main__':
    scene()
    splice_bridge()

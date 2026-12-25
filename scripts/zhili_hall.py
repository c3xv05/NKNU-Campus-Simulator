"""致理 B05 理學院演講廳: rake, seats, aisle steps, open void and hall-side wall linings, read from the B1 and 1F sheets (2026-12-24).

Drawn: thirteen risers (x 11.24 ... 23.24, 1.0 m apart) from the hall floor (-370 cm) up to 1F, fourteen seat rows (the first on the hall floor,
the last on 1F), 10 + 13 + 10 seats a row, and a half-height step (0.25 x 0.6 m) at every riser in each of the four aisles.
`apply(data)` edits only the B1 and 1F entries of interior.json inside the hall and is idempotent. build-zhili-interior.py calls it last;
`python scripts/zhili_hall.py` splices the committed file (a full rebuild would let the rest of B1 drift).
"""
import json
from pathlib import Path

from shapely import constrained_delaunay_triangles
from shapely.geometry import Polygon, box
from shapely.ops import unary_union

ROOM, RISERS, X0, XE = '理學院階梯教室', 13, 11.24, 23.24   # first and last riser
Y0, Y1 = 20.7, 40.3                                        # hall side walls (1F slab opening)
N, S = 20.862, 40.058                                      # visible faces of the side walls, one plane over both storeys
STEPS = [(21.0, 21.61), (26.53, 27.12), (33.61, 34.21), (39.24, 39.84)]     # aisle steps, B1 sheet
SEATS = [(21.76, 26.27, 10), (27.43, 33.33, 13), (34.53, 39.05, 10)]        # seat blocks, B1 sheet
SOFFIT = 2.76                                              # underside of the rake where it runs out over the car park (model value)
RAKE_AREA = [X0, Y0, XE + .16, Y1]
# 1F opening: seating, the stage void (挑空) and the two corner stairs in one piece, up to the drawn walls.
VOID = [(1.35, 24.8), (4.93, 24.8), (6.78, 22.98), (6.78, Y0), (XE, Y0), (XE, Y1), (6.72, Y1), (6.72, 38.05), (4.96, 36.42), (1.35, 36.42)]
B04_WALL = [[21.25, 20.71, 21.35, 40.16, 2.95], [21.35, 30.1, 21.66, 30.81, 2.78]]   # drawn thin wall and column; the fifth value is the top (below the rake)
MARK = 'hall'


def polys(g): return [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon']


def apply(data):
    B, F = data['floors'][:2]; H = data['floorHeight']; T = data['transform']; r3 = lambda v: round(v, 3)
    det = T['a'] ** 2 + T['b'] ** 2
    world = lambda p: [round(T['a'] * p[0] - T['b'] * p[1] + T['tx'], 4), round(T['b'] * p[0] + T['a'] * p[1] + T['tz'], 4)]
    draw = lambda q: ((T['a'] * (q[0] - T['tx']) + T['b'] * (q[1] - T['tz'])) / det, (-T['b'] * (q[0] - T['tx']) + T['a'] * (q[1] - T['tz'])) / det)
    tris = lambda g: [[world(q) for q in list(t.exterior.coords)[:-1]] for p in polys(g) if p.area > .002 for t in constrained_delaunay_triangles(p).geoms if t.area > 1e-5]
    void, rake = Polygon(VOID), box(*RAKE_AREA)

    def cut(triangles, area):   # clip a triangle list, leaving every triangle outside the area exactly as it was
        out = []
        for t in triangles:
            p = Polygon([draw(q) for q in t]); out += [t] if p.intersection(area).area < 1e-4 else tris(p.buffer(0).difference(area))
        return out

    # --- rake: solid steps; the two over the car park are hollow below SOFFIT. Aisle steps split the back of each tread so walking uses them.
    rise = H / RISERS; h = lambda i: round(rise * i, 4); treads = []
    def tread(x0, y0, x1, y1, height):
        for a, b, low in ((x0, min(x1, 21.24), None), (max(x0, 21.24), x1, SOFFIT)):
            if b - a > .001: treads.append({'rect': [r3(a), y0, r3(b), y1], 'height': round(height, 4), 'flight': 0, **({'bottom': low} if low else {})})
    for i in range(RISERS):   # i = level in front of riser i
        a, b = X0 + i - 1, X0 + i
        if i: tread(a, Y0, b - .25, Y1, h(i))
        y = Y0
        for s0, s1 in STEPS + [(Y1, Y1)]:
            if i and s0 > y: tread(b - .25, y, b, s0, h(i))
            if s1 > s0: tread(b - .25, s0, b, s1, h(i) + rise / 2)
            y = s1
    old = next(s for s in B['stairs'] if s['id'] == ROOM)
    old.update(rect=[X0 - .25, Y0, XE, Y1], hole=[6.6, Y0, XE, Y1], treads=treads, run=1.0, mat='tier')
    next(s for s in B['stairs'] if s['id'] == '舞台')['mat'] = 'stage'

    # --- seats: 108's fixed auditorium chair, backs against the next riser, facing the stage
    area = lambda p: [r3(p['at'][0] - .25), r3(p['at'][1] - p['w'] / 2), r3(p['at'][0] + .25), r3(p['at'][1] + p['w'] / 2)]
    gone = [f['r'] for f in B['furniture'] if f['room'] == ROOM] + [area(p) for p in F['pieces'] if p['room'] == ROOM]
    B['furniture'] = [f for f in B['furniture'] if f['room'] != ROOM]
    for fl in (B, F):
        fl['furnitureBlocks'] = [r for r in fl['furnitureBlocks'] if r not in gone]
        fl['pieces'] = [p for p in fl.get('pieces', []) if p['room'] != ROOM]
    data['site']['blocks'] = [b for b in data['site'].get('blocks', []) if b.get('for') != MARK]
    for row in range(RISERS + 1):
        x = X0 + row - .27 if row < RISERS else 24.04
        for a, b, count in SEATS:
            w = (b - a) / count; r = [r3(x - .22), a, r3(x + .27), b]
            for j in range(count):
                fl, z = (B, h(row)) if row < RISERS else (F, 0)
                fl['pieces'].append({'p': 'theatre', 'at': [r3(x), r3(a + (j + .5) * w)], 'f': 'x0', 'w': r3(w), 'd': .5, 'h': .95, 'z': z, 'room': ROOM})
            if row == RISERS: F['furnitureBlocks'] += [area(p) for p in F['pieces'][-count:]]
            else: data['site']['blocks'].append({'r': r, 'y': [r3(-H + h(row) + .05), r3(-H + h(row) + .95)], 'for': MARK})   # height-limited: the car park runs on below the top rows

    # --- walls: the B04 back wall as drawn, no raster slivers proud of the hall walls, the drawn column behind the stage
    def keep(w): return not (w[0] >= 21.0 and w[2] <= 21.76 and w[1] >= 20.70 and w[3] <= 40.165)
    walls = [w for w in B['walls'] if keep(w) and len(w) < 5 and w != [1.4, 30.16, 1.775, 30.885]]
    for w in walls:
        if w[0] == 6.65 and 6.8 < w[2] < 7 and w[1] >= 20.9 and w[3] <= 40.0: w[2] = 6.8
    B['walls'] = walls + B04_WALL + [[1.4, 30.16, 1.775, 30.885]]
    for l in B['lintels']:   # door heads end with the wall face, not in the hall
        if l[1] < 20.8 and l[3] > N and l[0] < 21.1: l[3] = N
        if l[1] > 39.6 and l[1] < S and l[0] < 21.1: l[1] = S
    B['lintels'] = [l for l in B['lintels'] if l[3] - l[1] > .01]
    seen = []; B['sills'] = [s for s in B['sills'] if s not in seen and not seen.append(s)]

    # --- linings [x0, y0, x1, y1, bottom, top, material]: B1 and 1F walls lie up to 15 cm apart on the two sheets and the slab edge showed between them
    door = 9.15; up = H + 3.0
    B['hallBoxes'] = [[door, Y0, XE, N, 0, up, 'inner'], [6.8, Y0, door, N, 2.26, up, 'inner'],
                      [door, S, XE, Y1, 0, up, 'inner'], [6.8, S, door, Y1, 2.26, up, 'inner'],
                      [6.7, N, 6.877, 22.97, 0, up, 'inner'], [6.66, 38.06, 6.852, S, 0, up, 'inner'],
                      [1.45, 24.7, 4.96, 24.862, 3.0, up, 'inner'], [2.375, 24.7, 4.96, 24.862, 0, 3.0, 'inner'], [1.36, 36.283, 4.96, 36.46, 3.0, up, 'inner'],
                      [1.25, 24.7, 1.452, 36.4, 3.38, up, 'inner'], [1.4, 30.158, 1.777, 30.887, 3.38, up, 'inner'],
                      [22.74, S, 23.7, 40.2, H, up, 'inner'],
                      [XE - .01, Y0, XE + .16, Y1, SOFFIT, H - .005, 'tier']]
    B['hallDiags'] = [{'a': d['a'], 'b': d['b'], 'w': .072, 'bottom': 3.36, 'top': up} for d in F['diagWalls'][:2]]
    F['skirtCuts'] = [[6.8, 20.6, XE, 20.87], [6.8, 40.05, XE, 40.2], [6.6, 20.8, 6.88, 23.1]]   # 1F skirting hidden behind the linings
    B['soffit'] = [21.24, Y0, XE + .16, Y1, SOFFIT]

    # --- floors and ceilings
    slab = unary_union([Polygon(r[0], r[1:]) for r in F['slab']])
    if slab.intersection(void).area > .01:
        slab = slab.difference(void).buffer(0); parts = [p for p in polys(slab) if p.area > .5]
        F['slab'] = [[[[r3(x), r3(y)] for x, y in list(ring.coords)[:-1]] for ring in (p.exterior, *p.interiors)] for p in parts]
        F['slabTriangles'] = cut(F['slabTriangles'], void)
    B['ceilingTriangles'] = cut(B['ceilingTriangles'], unary_union([void, box(6.7, Y0, XE, Y1)]))
    have = unary_union([Polygon([draw(q) for q in t]).buffer(.002) for t in F['ceilingTriangles']])   # the 1F plant room and 118 beside the stage had no ceiling, seen from the hall as dark corners
    F['ceilingTriangles'] = F['ceilingTriangles'] + tris(box(1.3, Y0, XE, 40.62).difference(have).buffer(-.004).buffer(.006, join_style=2))
    prep = unary_union([Polygon([(1.3, 20.8), (6.74, 20.8), (6.74, 22.98), (4.9, 24.72), (1.3, 24.72)]), Polygon([(1.3, 36.44), (4.92, 36.44), (6.7, 38.06), (6.7, 40.62), (1.3, 40.62)]), box(1.3, 15.55, 6.6, 20.65)])   # both 準備室 and the ragged edge over the toilets
    have = unary_union([Polygon([draw(q) for q in t]).buffer(.002) for t in B['ceilingTriangles']])
    prep = prep.difference(unary_union([void.buffer(.01), box(6.7, Y0, XE, Y1)]))
    if prep.difference(have).area > .05: B['ceilingTriangles'] = cut(B['ceilingTriangles'], prep) + tris(prep)   # one clean surface a room
    freed = box(21.35, 20.71, 21.72, 40.16).difference(box(21.35, 30.1, 21.66, 30.81))   # car park floor up to the thinner wall
    done = unary_union([Polygon([draw(q) for q in t]).buffer(.0005) for t in B['garageTriangles']])
    B['tileTriangles'] = cut(B['tileTriangles'], freed); B['garageTriangles'] = B['garageTriangles'] + tris(freed.difference(done).buffer(-.001).buffer(.001))
    # car park floor (and with it the green garage paint) had leaked under the seats and into the toilet west of the hall
    indoors = unary_union([box(1.2, 15.4, 21.24, 40.12), box(1.2, 40, 6.9, 44)]); leak = unary_union([Polygon([draw(q) for q in t]) for t in B['garageTriangles']]).intersection(indoors)
    if leak.area > .01: B['garageTriangles'] = cut(B['garageTriangles'], indoors); B['tileTriangles'] += tris(leak.buffer(-.002).buffer(.002, join_style=2))
    return data


if __name__ == '__main__':
    path = Path(__file__).resolve().parents[1] / 'buildings/zhili/interior.json'
    path.write_text(json.dumps(apply(json.loads(path.read_text())), ensure_ascii=False, separators=(',', ':')))

"""科技大樓 (technology) 1F-5F from the user's floor plans -> buildings/technology/interior.json (idempotent).

  python3 scripts/extract-technology-walls.py      # only after a change of the reader: PDFs -> walls.json
  node scripts/sample-technology-terrain.mjs       # only after a terrain change: terrain.json
  python3 scripts/build-technology-interior.py     # -> interior.json and the outline in building.json
  python3 scripts/build-building-catalog.py

Facts live in scripts/technology_rooms.py, furniture in scripts/technology_furniture.py. Heights are relative to the 1F floor.
"""
import json, math, sys
from pathlib import Path
import numpy as np
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import linemerge, unary_union
sys.path.insert(0, str(Path(__file__).resolve().parent))
import technology_drawing as TD
import technology_rooms as R
from technology_rooms import CEIL, FLOORS, H, LEVEL, P, UV, parts, trect

B = TD.B
SRC = json.loads((B / 'walls.json').read_text())
TER = json.loads((B / 'terrain.json').read_text())
SILL, HEAD, W2 = .9, 3.0, .075
W = TD.to_world
prisms, walks, rods, labels = [], [], [], []
FL = 0                                                 # index of the floor being built (geometry is drawn and tested per floor)
def terrain(x, y):
    i, j = min(max(x - TER['x0'], 0), TER['nx'] - 1.001), min(max(y - TER['y0'], 0), TER['ny'] - 1.001); a, b = int(i), int(j); u, v = i - a, j - b; g = lambda p, q: TER['h'][q * TER['nx'] + p]
    return (g(a, b) * (1 - u) + g(a + 1, b) * u) * (1 - v) + (g(a, b + 1) * (1 - u) + g(a + 1, b + 1) * u) * v
def wring(r): return [W(q) for q in r]
def lines(g): return [q for q in getattr(g, 'geoms', [g]) if q.geom_type in ('LineString', 'LinearRing') and q.length > 1e-3]
def tri(g): return [list(t.exterior.coords)[:3] for p in parts(g) for t in constrained_delaunay_triangles(p).geoms if t.area > 1e-5]
def prism(g, y0, y1, m, block=True, simplify=.002, f=None):
    for p in parts(g):
        p = p.simplify(simplify)
        if p.geom_type != 'Polygon' or p.area < 4e-4 or y1 - y0 < 1e-3: continue
        prisms.append({'p': [wring(list(r.coords)[:-1]) for r in (p.exterior, *p.interiors)], 'y0': round(y0, 3), 'y1': round(y1, 3), 'm': m, 'b': int(block), 'f': FL if f is None else f})
def walk(g, y, m, kind, f=None):
    t = [round(c, 3) for q in tri(g) for p in q for c in W(p)]
    if t: walks.append({'t': t, 'y': round(y, 4), 'm': m, 'k': kind, 'f': FL if f is None else f})
def slope(quads, m, kind, th=0, f=None):
    """Sloping surface: triangles [(x, y, height) x3]."""
    t, yv = [], []
    for q in quads:
        for x, y, h in q: t += [round(c, 3) for c in W((x, y))]; yv.append(round(h, 4))
    walks.append({'t': t, 'y': round(min(yv), 4), 'yv': yv, 'm': m, 'k': kind, 'f': FL if f is None else f, **({'th': th} if th else {})})
def rod(a, b, r=.02, m='rod'): rods.append({'a': [*W(a[:2]), round(a[2], 3)], 'b': [*W(b[:2]), round(b[2], 3)], 'r': r, 'm': m, 'f': FL})
def cells(g, step=7):
    if g.is_empty: return []
    x0, y0, x1, y1 = g.bounds
    return [q for i in range(int((x1 - x0) / step) + 1) for j in range(int((y1 - y0) / step) + 1) for q in parts(g.intersection(box(x0 + i * step, y0 + j * step, x0 + (i + 1) * step, y0 + (j + 1) * step)))]
def band(ls, w, cap=2): return unary_union([LineString(l).buffer(w / 2, cap_style=cap, join_style=2) for l in ls])

# ------------------------------------------------------------------ small building parts
def glass_wall(pts, y, top, door=None, mull=1.25, w=.12):
    L = LineString(pts); cut = lambda a, b, ww: LineString([L.interpolate(a), *[Point(p) for p in L.coords if a + .01 < L.project(Point(p)) < b - .01], L.interpolate(b)]).buffer(ww / 2, cap_style=2, join_style=2)
    spans = [(0, L.length)] if not door else [(0, door[0]), (door[1], L.length)]
    if door: prism(cut(*door, .04), y + 2.55, y + top - .2, 'glass'); prism(cut(*door, .1), y + 2.4, y + 2.55, 'frame')
    prism(cut(0, L.length, w), y + top - .2, y + top, 'trim')
    for a, b in spans:
        if b - a < .05: continue
        prism(cut(a, b, .1), y, y + .1, 'frame'); prism(cut(a, b, .04), y + .1, y + top - .2, 'glass'); prism(cut(a, b, .09), y + 2.4, y + 2.46, 'frame', False)
        n = max(1, round((b - a) / mull))
        for k in range(n + 1): p = L.interpolate(min(b - .03, max(a + .03, a + (b - a) * k / n))); prism(p.buffer(.045, 2), y, y + top - .2, 'frame', False)
def railing(line, y):
    L = LineString(list(line.coords))
    if L.length < .12: return
    prism(L.buffer(.012, cap_style=2, join_style=2), y + .1, y + .98, 'clear', False); prism(L.buffer(.04, cap_style=2, join_style=2), y, y + .08, 'steel', False); prism(L.buffer(.035, cap_style=2, join_style=2), y + 1.04, y + 1.09, 'steel', False)
    n = max(1, round(L.length / 1.4))
    for k in range(n + 1): p = L.interpolate(L.length * k / n); rod((p.x, p.y, y), (p.x, p.y, y + 1.05))
    prism(L.buffer(.05, cap_style=2, join_style=2), y, y + 1.1, None)
def stair_rail(p, drop=.25):                          # p = [(x, y, height)] along the nosings
    L = 0
    for k, a in enumerate(p):
        if k in (0, len(p) - 1) or L > 1.1: rod((*a[:2], a[2]), (*a[:2], a[2] + .92), .018); L = 0
        if k == len(p) - 1: break
        b = p[k + 1]; L += math.dist(a[:2], b[:2])
        rod((*a[:2], a[2] + .92), (*b[:2], b[2] + .92), .025); rod((*a[:2], a[2] + .5), (*b[:2], b[2] + .5), .012)
        prism(LineString([a[:2], b[:2]]).buffer(.03, cap_style=2), min(a[2], b[2]) - drop, max(a[2], b[2]) + 1.0, None)
def parapet(ls, y, h=1.1, m='outer', w=.16, foot=0):
    """Masonry parapet with a coping along open edges."""
    for l in ls:
        for g in cells(LineString(list(l.coords)).buffer(w / 2, cap_style=2, join_style=2), 8): prism(g, y - foot, y + h - .08, m)
        prism(LineString(list(l.coords)).buffer(w / 2 + .03, cap_style=2, join_style=2), y + h - .08, y + h, 'trim', False)
def edge(g, cut): 
    e = g.boundary.difference(cut) if not cut.is_empty else g.boundary
    if e.geom_type == 'MultiLineString': e = linemerge(e)
    return [l.simplify(.02) for l in lines(e) if l.length > .15]

def door(d, y, wall, dds):
    h, c, o = (np.array(v, float) for v in d); r = np.linalg.norm(c - h); u = (c - h) / r; n = np.array([-u[1], u[0]]); lo, hi = -.07, .07
    f = lambda a, b, s0, s1: Polygon([h + u * a + n * s0, h + u * b + n * s0, h + u * b + n * s1, h + u * a + n * s1])
    for a, b in ((-.22, -.04), (r + .04, r + .22)):       # thickness and offset of the wall beside the opening
        t = [float((np.array(v) - h) @ n) for p in parts(f(a, b, -.3, .3).intersection(wall)) if p.area > .004 for v in p.exterior.coords]
        if t and max(t) - min(t) < .32: lo, hi = min(t), max(t); break
    pair = any(np.linalg.norm(np.array(e[1]) - c) < .25 and e is not d for e in dds)
    prism(f(-.02, r + (0 if pair else .02), lo, hi), y + 2.15, (y + .01) // 4.2 * 4.2 + H - .01, 'inner'); prism(f(0, r, lo - .02, hi + .02), y + 2.1, y + 2.18, 'frame', False)
    for a, b in ((-.03, .03),) + (() if pair else ((r - .03, r + .03),)): prism(f(a, b, lo - .02, hi + .02), y, y + 2.18, 'frame', False)
    v = (o - h) / np.linalg.norm(o - h); w = np.array([-v[1], v[0]]); s = 1 if w @ u > 0 else -1
    leaf = lambda a, b, s0, s1: Polygon([h + v * a + w * s * s0, h + v * b + w * s * s0, h + v * b + w * s * s1, h + v * a + w * s * s1])
    prism(leaf(.04, r - .02, .0, .04), y + .02, y + 2.1, 'wood', False); prism(leaf(r - .14, r - .09, -.04, .08), y + 1.0, y + 1.1, 'steel', False)
    return f(0, r, -.3, .3), leaf(.0, r + .04, -.045, .06)
CLOSED = {'1F': [(75.95, 74.6), (46.7, 85.9)], '2F': [], '3F': [], '4F': [], '5F': [(55.4, 90.8)]}      # doors to B1, to the roof and to the slope stay shut
def doors_of(fl):
    out = []
    wet = unary_union([R.WZ, R.EZ, R.NZ[fl].buffer(-.1)]); skip = R.W_IN
    for d in SRC[fl]['doors']:
        h, c, o = d['h'], d['c'], d['o']; p = Point((h[0] + c[0]) / 2, (h[1] + c[1]) / 2)
        if d.get('noleaf') or not R.OUT[fl].buffer(.35).contains(p) or skip.contains(p): continue
        if d['r'] < .7 and wet.buffer(.05).contains(p): continue
        if fl == '5F' and trect(56.2, 80.4, 74.4, 86).contains(p) and d['r'] < .62: continue
        out.append((h, c, o))
    return out + list(R.EXTRA_DOORS.get(fl, []))

# ------------------------------------------------------------------ holes of the vertical circulation in the floors above
N_HOLE = unary_union([box(36.6, 8.5, 39.55, R.N_UP[0]), box(39.5, 8.5, 42.5, R.N_DN[-1]), Polygon(R.arc(R.NC, R.NR - .07, 180, 360))])
W_PLAT = trect(63.9, 89.0, 66.61, 91.5)
W_HOLE = R.W_IN.difference(W_PLAT)
S_HOLE = R.SPIRAL.difference(Point(R.SC).buffer(R.SR0)).intersection(R.sector(R.SC, 3.9, 6.8, 42, 198))
WELLS = unary_union([N_HOLE, W_HOLE, S_HOLE, R.RAMP])
FLOOR = {fl: R.OUT[fl].difference(R.VOIDS[fl]).difference(WELLS if i else R.RAMP) for i, fl in enumerate(FLOORS)}
DECK = {fl: unary_union(R.DECKS[fl]).difference(R.OUT[fl]) for fl in FLOORS}
CANOPY = unary_union([R.COVER, R.CANOPY_VOID]).buffer(.01)
GLASS_ROOF = R.OUT['4F'].difference(R.OUT['5F']).intersection(box(54, 58.3, 62, 69))
columns, walls_final, WINS = {}, {}, {}

for FL, fl in enumerate(FLOORS):
    y = LEVEL[fl]; out = R.OUT[fl]; ring = out.buffer(W2, join_style=2).difference(out.buffer(-W2, join_style=2))
    raised = unary_union([g for g, h in R.hall(fl)[0] if h > 1.27] + R.FOYERS) if fl in ('2F', '3F') else Polygon()
    dy = lambda p: R.REAR if raised.buffer(.12).contains(Point(p)) else 0.
    # columns
    cs = []
    for c in SRC[fl]['columns'] + [{'c': p, 'w': .8, 'h': .8, 'a': 30} for p in R.WING_COLUMNS]:
        x, z = c['c']; q = Point(x, z)
        if any(b.contains(q) for b in R.NO_COLUMN.get(fl, [])) or not (out.buffer(.6).contains(q) or DECK[fl].buffer(.6).contains(q) or (fl != '1F' and 19.5 < x < 59.6 and 8 < z < 59)): continue
        if 'w' in c and any(p.distance(q) < .5 for p in cs): continue
        if 'r' in c: g = q.buffer(c['r'], 12)
        else:
            a = math.radians(c.get('a', 0)); k, s = math.cos(a), math.sin(a); hw, hh = c['w'] / 2, c['h'] / 2
            g = Polygon([(x + p * k - r * s, z + p * s + r * k) for p, r in ((-hw, -hh), (hw, -hh), (hw, hh), (-hw, hh))])
        if g.area < .06 or g.intersects(R.WZ.buffer(-.4)) or g.intersects(R.EZ.buffer(-.4)): continue
        cs.append(g)
    C = columns[fl] = unary_union(cs)
    for g in cs: prism(g.difference(ring), y, y + H - .01, 'column')
    # walls: outline band + drawn partitions + hand-listed lines
    raw = unary_union([Polygon(r[0], r[1:]).buffer(0) for r in SRC[fl]['walls']]).intersection(out.buffer(-.02)).difference(ring.buffer(.12, join_style=2)).difference(unary_union(R.NOT_WALL[fl]))
    raw = raw.buffer(-.028, join_style=2).buffer(.028, join_style=2)
    raw = unary_union([p for p in parts(raw.buffer(.09, join_style=2)) if p.length / 2 > 2.3 or p.buffer(.15).intersects(ring)]).buffer(-.09, join_style=2) if not raw.is_empty else raw
    raw = unary_union([g for g in parts(raw) if g.buffer(-.19).is_empty or g.area > 1.5])
    inner = unary_union([raw, R._lines([l for l in R.HAND[fl]])]).intersection(out.buffer(.05))
    inner = inner.buffer(.06, join_style=2).buffer(-.06, join_style=2).difference(ring)
    entry = band([[P(75.1, 50.11), P(81.9, 50.11)]], .5)          # the glazed lobby front
    if fl == '1F': ring = ring.difference(band([l for l in R.SHUTTERS['1F'][:1]], .5))
    if fl == '2F': ring = ring.difference(box(65.52, 107, 67.66, 107.8))
    ring = ring.difference(entry)
    shut = unary_union([LineString(l).buffer(.25, cap_style=2) for l in R.SHUTTERS.get(fl, [])]) if R.SHUTTERS.get(fl) else Polygon()
    # jambs: join each door end to the wall it stands in (stubs shorter than the reader keeps, oblique ones included)
    dds = doors_of(fl); ref = unary_union([ring, inner, C]); jam = []
    for d in dds:
        for a, b in ((d[0], d[1]), (d[1], d[0])):
            if a is d[1] and any(math.dist(e[1], a) < .25 and e is not d for e in dds): continue
            r_ = math.dist(a, b); q = (a[0] + (a[0] - b[0]) / r_ * .03, a[1] + (a[1] - b[1]) / r_ * .03); g = Point(q).distance(ref)
            if .01 < g < .5: n_ = ref.exterior.interpolate(ref.exterior.project(Point(q))) if ref.geom_type == 'Polygon' else min((p.exterior.interpolate(p.exterior.project(Point(q))) for p in parts(ref)), key=lambda p: p.distance(Point(q))); jam.append(LineString([q, (n_.x + (n_.x - q[0]) / g * .06, n_.y + (n_.y - q[1]) / g * .06)]).buffer(.06, cap_style=2))
    inner = unary_union([inner, *jam]).difference(ring); gaps = unary_union([inner, ring, C]).buffer(.07, join_style=2).buffer(-.07, join_style=2).intersection(out)
    inner = gaps.difference(ring).difference(C).union(inner).difference(shut)
    # windows, on the outline or in a partition
    wins = [(w['a'], w['b']) for w in SRC[fl]['windows']] + list(R.EXTRA_WINDOWS.get(fl, [])); panes = []
    bad = unary_union(R.NO_WINDOW[fl] + [entry] + [LineString(l).buffer(.3) for l in R.SHUTTERS.get(fl, [])]); solid = unary_union([ring, inner])
    for a, b in wins:
        g = LineString([a, b]); m = g.interpolate(.5, normalized=True)
        if g.length < .45 or bad.contains(m) or not out.buffer(.4).contains(g): continue
        t = np.array([b[0] - a[0], b[1] - a[1]]) / g.length; e = None
        c = list(out.exterior.coords) if out.geom_type == 'Polygon' else [q for p in out.geoms for q in p.exterior.coords]
        for p, q in zip(c, c[1:]):                            # snap onto the outline segment it belongs to
            s = LineString([p, q])
            if s.length > .5 and s.distance(m) < .45 and abs((q[0] - p[0]) * t[1] - (q[1] - p[1]) * t[0]) / s.length < .05: e = LineString([s.interpolate(s.project(Point(a))), s.interpolate(s.project(Point(b)))]); break
        e = e or g
        if e.length < .45: continue
        panes.append((e, e is not g))
    WINS[fl] = [list(e.coords) for e, _ in panes]
    for e, ext in list(panes):                                # long ribbons: frames every 1.4 m
        hole = e.buffer(.24, cap_style=2).difference(C.buffer(.02)); core = e.buffer(W2, cap_style=2).difference(C.buffer(.01))
        if core.is_empty: continue
        solid = solid.difference(hole)
        lift = dy(e.centroid.coords[0]) if not ext else 0
        for g0, g1 in ((0, SILL), (HEAD, H)):
            if ext: prism(core.intersection(out.buffer(-.04)), y + g0, y + min(g1, H - .01), 'inner', False)
            prism(core.difference(out.buffer(-.04)) if ext else core, y + g0, y + (g1 if ext else min(g1, H - .01)), 'outer' if ext else 'inner', True)
        if ext: prism(core, y, y + SILL, None)
        prism(e.buffer(.02, cap_style=2).difference(C), y + SILL, y + HEAD, 'glass'); n = max(1, round(e.length / 1.4))
        for k in range(n + 1): q = e.interpolate(min(e.length - .03, max(.03, e.length * k / n))); prism(q.buffer(.04, 1), y + SILL, y + HEAD, 'frame', False)
        for q0, q1 in ((SILL, SILL + .05), (HEAD - .05, HEAD)): prism(e.buffer(.045, cap_style=2).difference(C), y + q0, y + q1, 'frame', False)
    # doors
    cut = []; ref = unary_union([ring, inner])
    for d in dds:
        m = ((d[0][0] + d[1][0]) / 2, (d[0][1] + d[1][1]) / 2); lift = dy(m) if dy(m) and dy((m[0] - .6, m[1])) else 0
        if any(math.dist(m, q) < 1.6 for q in CLOSED[fl]):
            L = LineString(d[:2]); prism(L.buffer(.045, cap_style=2), y + .02, y + 2.1, 'wood', False); continue
        cut += list(door(d, y + lift, ref, dds))
        if lift: prism(LineString(d[:2]).buffer(.07, cap_style=2), y, y + lift, 'inner')
    # drawn leaves of the closed doors sit in front of an unbroken wall
    solid = solid.difference(unary_union(cut)) if cut else solid
    ex, inn = solid.intersection(ring), solid.difference(ring).difference(C)
    inn = unary_union([p for p in parts(inn) if p.area > .002 and (p.length > .7 or p.distance(unary_union([ring, C, *[Point(q) for d in dds for q in d[:2]]])) < .16)])
    walls_final[fl] = unary_union([ex, inn])
    foot = 1.3 if fl == '1F' else 0
    for g in cells(ex.difference(out.buffer(-.04, join_style=2)), 9): prism(g, y - foot, y + H, 'outer')
    for g in cells(ex.intersection(out.buffer(-.04, join_style=2)), 9): prism(g, y, y + H - .01, 'inner')
    for g in cells(inn): prism(g, y, y + H - .01, 'inner')
    sk = inn.buffer(.012, join_style=2).difference(inn).intersection(out).difference(unary_union([ring, C, R.WZ, R.EZ, R.NZ[fl], raised.buffer(.2)] + (R.DECKS[fl] if fl == '1F' else [])))
    for g in cells(sk, 9): prism(g, y, y + .1, 'skirting', False, 0)
    # shutters: rolled up under the lintel, or down
    for a, b in R.SHUTTERS.get(fl, []):
        g = LineString([a, b]); prism(g.buffer(.15, cap_style=2), y + 2.9, y + H - .01, 'inner'); prism(g.buffer(.2, cap_style=2), y + 2.75, y + 3.15, 'steel', False)
        for t in (.05, g.length - .05): prism(g.interpolate(t).buffer(.06, 2), y, y + 2.9, 'steel', False)
    for a, b in R.SHUT.get(fl, []):
        g = LineString([a, b])
        for k in range(14): prism(g.buffer(.1 if k % 2 else .085, cap_style=2), y + .2 * k, y + .2 * (k + 1), 'steel', False)
    for a, b in R.FOLDING.get(fl, []):                        # half-open folding partition
        n = 14; q = [(a[0] + (.14 if k % 2 else -.14), a[1] + (b[1] - a[1]) * k / n) for k in range(n + 1)]; prism(LineString(q).buffer(.025, cap_style=2, join_style=2), y + .02, y + 2.9, 'wood', False); prism(LineString([a, b]).buffer(.16, cap_style=2), y, y + 2.9, None)
        prism(LineString([(33.0, 37.6), (33.0, 50.8)]).buffer(.06, cap_style=2), y + 2.9, y + 3.0, 'steel', False)
    # lobby front: glazing on every floor, sliding doors on 1F
    L = [P(75.1, 50.11), P(81.6, 50.11)]
    glass_wall(L, y, CEIL, (2.3, 4.5) if fl == '1F' else None); prism(band([L], .15), y + CEIL, y + H, 'outer'); prism(band([[P(74.6, 50.11), L[0]], [L[1], P(82.6, 50.11)]], .15).difference(C), y, y + H, 'outer')
    if fl == '1F':
        q = [P(77.4 - 1.25, 50.0), P(77.3, 50.0)], [P(79.7, 50.0), P(79.7 + 1.1, 50.0)]
        for l in q: prism(band([l], .035), .02, 2.38, 'glass', False)
    if fl == '2F': glass_wall([(58.75, 69.1), (63.65, 72.0)], y, CEIL); prism(band([[(58.6, 69.0), (63.8, 72.1)]], .15), y + CEIL, y + H, 'outer')

    # floor, slab, void edges
    F = FLOOR[fl]; walk(F, y + .006, 'floor', 'floor')
    if FL:
        prism(F.buffer(-.02), y - H + CEIL, y - .005, 'ceiling', False, f=FL - 1)
        below = R.OUT[FLOORS[FL - 1]]
        prism(R.OUT[fl].buffer(W2, join_style=2).difference(R.OUT[fl].buffer(-.06)).difference(below.buffer(W2 + .001, join_style=2)), y - H + CEIL, y, 'trim', False)
        prism(R.VOIDS[fl].buffer(.05, join_style=2).difference(R.VOIDS[fl]).intersection(F), y - H + CEIL - .01, y, 'white', False)
    if not DECK[fl].is_empty:
        walk(DECK[fl], y + (0 if FL else .003), 'paving', 'deck')
        if FL: prism(DECK[fl], y - H + CEIL, y - .005, 'ceiling', False, f=FL - 1); prism(DECK[fl].buffer(.09, join_style=2).difference(DECK[fl]).difference(R.OUT[fl]), y - H + CEIL, y + .02, 'trim', False)
        near = R.OUT[fl].buffer(.12)
        if fl == '1F':
            gates = unary_union([box(33.35, 7, 35.75, 9.6), box(43.25, 7, 45.75, 9.6), box(58, 25.0, 60, 30.1), box(36, 5, 43, 9.4), box(33.2, 29.5, 46, 37), box(20, 51.0, 24.0, 52)])
            parapet([l for d in R.DECKS['1F'] for l in edge(d.buffer(-.08, join_style=2), unary_union([gates, near, box(20.2, 30.0, 59, 30.4).intersection(R.PLAZA)]))], y, foot=1.2)
            for l in edge(box(33.1, 30.3, 40.1, 36.85), near):
                if l.intersects(box(40, 30.5, 40.2, 36.7)): railing(LineString([(40.1, 30.5), (40.1, 36.8)]), y)
            prism(box(33.4, 29.9, 40.2, 30.5), y, y + .55, 'trim'); prism(box(33.5, 30.0, 40.1, 30.4), y + .55, y + .62, 'soil', False)
            for x0, x1 in ((23.6, 32.0), (47.2, 54.6)): prism(box(x0, 7.75, x1, 8.75), y, y + .6, 'trim'); prism(box(x0 + .12, 7.87, x1 - .12, 8.63), y + .6, y + .7, 'soil', False)
        else: parapet(edge(DECK[fl].buffer(-.08, join_style=2), near), y)
    keep = unary_union([walls_final[fl], C]).buffer(.13)
    if FL:
        for v in parts(R.VOIDS[fl]):
            es = edge(v, unary_union([keep, out.boundary.buffer(.2), CANOPY.buffer(-9)]))
            if fl == '4F' and v.intersects(unary_union(R.SIDE4)): [railing(l, y) for l in es]; continue
            if v.intersects(R.LOBBY_VOID.buffer(-.5)):
                mid = band([[(55.3, 74.5), (60.85, 77.65)]], .4); es = edge(v, unary_union([keep, out.boundary.buffer(.2), mid]))
            parapet(es, y, 1.1, 'inner', .14)

    # floors above end here: roofs, terraces, eaves
    if FL < 4:
        up = R.OUT[FLOORS[FL + 1]]; top = out.difference(up).difference(DECK[FLOORS[FL + 1]]).difference(GLASS_ROOF if fl == '4F' else Polygon()); Y = y + H
        top = unary_union([p for p in parts(top.buffer(-.05).buffer(.05)) if p.area > .15])
        walk(top, Y, 'roof', 'roof'); prism(top.buffer(-.02), y + CEIL, Y - .005, 'ceiling', False)
        parapet([l for p in parts(top.buffer(.05, join_style=2)) for l in edge(p, unary_union([up.buffer(.15), DECK[FLOORS[FL + 1]].buffer(.15)]))], Y, .35, 'outer', .12)

# ------------------------------------------------------------------ canopies, glass roof over the stage, sun louvres, open concrete frame
FL = 0
walk(CANOPY.difference(R.OUT['2F']), H, 'roof', 'canopy'); prism(CANOPY.difference(R.OUT['2F']), H - .3, H - .005, 'trim', False); prism(CANOPY.difference(R.OUT['2F']).buffer(-.05), H - .32, H - .29, 'ceiling', False)
for x, z in R.COVER_COLUMNS: g = Polygon([(x + a * R.C30 - b * R.S30, z + a * R.S30 + b * R.C30) for a, b in ((-.4, -.4), (.4, -.4), (.4, .4), (-.4, .4))]); prism(g, -1, H - .3, 'outer')
prism(Polygon([(39.75, 81.0), (45.9, 84.5), (44.15, 86.75), (38.15, 83.3)]), 3.0, 3.22, 'trim', False)
FL = 3; Y = 4 * H; prism(GLASS_ROOF.buffer(-.05), Y - .12, Y - .06, 'glass', False); prism(GLASS_ROOF.difference(GLASS_ROOF.buffer(-.18)), Y - .3, Y + .1, 'trim', False); walk(GLASS_ROOF, Y - .06, None, 'glass-roof')
for i, (y0, Y) in enumerate(((105.75, 3 * H), (103.9, 4 * H))):
    FL = 3 + i
    for k in range(5): prism(box(57.2, y0 + .12 + .38 * k, 76.0, y0 + .24 + .38 * k), Y + H - .42, Y + H - .1, 'trim', False)
    for x in (57.27, 70.1, 75.9): prism(box(x - .08, y0, x + .08, y0 + 1.85), Y + H - .42, Y + H - .1, 'trim', False)
FL = 1; prism(R.BAY.buffer(.1), 2 * H - .3, 2 * H, 'trim', False)
YC = [9.25, 16.2, 23.2, 30.2, 37.2, 44.2, 51.2, 58.15]
for lev, z0, z1 in ((1, 9.25, 30.2), (2, 9.25, 58.15), (3, 9.25, 58.15), (4, 9.25, 58.15), (5, 16.2, 58.15)):
    FL = lev - 1; solid_up = unary_union([R.OUT[FLOORS[lev]], DECK[FLOORS[lev]]]) if lev < 5 else R.OUT['5F']
    for x0, x1, xi in ((20.35, 20.85, 24.9), (58.28, 58.78, 54.2)):
        fr = unary_union([box(x0, z0 - .25, x1, z1), *[box(min(x0, xi), c - .2, max(x1, xi), c + .2) for c in YC if z0 <= c <= z1]]).difference(solid_up.buffer(.08, join_style=2)); prism(fr, lev * H - .5, lev * H, 'trim', False)

# ------------------------------------------------------------------ stairs
def step(g, h, kind, th=.28, solid_from=None):
    prism(g.buffer(.004, join_style=2), h - th, h, 'tread', False); walk(g.buffer(.004, join_style=2), h, None, kind)
    if solid_from is not None and h - solid_from > .7: prism(g, solid_from, h - .5, None)
N_WALL = box(39.3, 8.99, 39.8, 13.45)
for FL, fl in enumerate(FLOORS):
    y = LEVEL[fl]; solid = y if fl == '1F' else None
    prism(N_WALL, y, y + H - .01 if FL < 4 else y + 1.1, 'inner')
    if FL == 4:                                           # the flights to the roof (north, west, spiral) are not built
        railing(LineString([(36.65, R.N_UP[0]), (39.3, R.N_UP[0])]), y); railing(LineString([P(66.61, 89.2), P(66.61, 91.5)]), y); railing(LineString([(29.8, 74.55), (31.25, 72.05)]), y); continue
    r = H / 30; u = R.N_UP
    for k in range(13): step(box(36.65, u[k + 1], 39.3, u[k]), y + r * (k + 1), 'north', solid_from=solid)
    step(unary_union([Polygon(R.arc(R.NC, R.NR - .07, 180, 360)), box(36.62, 8.85, 42.48, 9.26)]), y + 14 * r, 'north', solid_from=solid)
    d = R.N_DN
    for k in range(15): step(box(39.8, d[k], 42.45, d[k + 1]), y + r * (15 + k), 'north', solid_from=solid)
    stair_rail([(39.24, v, y + r * (k + 1)) for k, v in enumerate(u)]); stair_rail([(39.86, v, y + r * (15 + k)) for k, v in enumerate(d)])
    if FL: railing(LineString([(39.8, 13.79), (39.55, 13.79), (39.55, 13.5)]), y)
    # west stair
    r = .15; a, b, c = R.W_F1, R.W_F2, R.W_F3
    for k in range(6): step(trect(a[k], 89.2, a[k + 1], 91.5), y + r * (k + 1), 'west', solid_from=solid)
    step(R.W_IN.intersection(trect(68.4, 88, 72, 95)).union(trect(67.22, 91.8, 68.45, 94.2)), y + 7 * r, 'west', solid_from=solid)
    for k in range(13): step(trect(b[k + 1], 91.8, b[k], 94.2), y + r * (8 + k), 'west', solid_from=solid)
    step(R.W_IN.intersection(trect(58, 88, 62.11, 95)).union(trect(61.9, 91.8, 63.32, 94.2)), y + 21 * r, 'west', solid_from=solid)
    for k in range(6): step(trect(c[k], 89.2, c[k + 1], 91.5), y + r * (22 + k), 'west', solid_from=solid)
    prism(trect(62.0, 91.5, 68.5, 91.8), y, y + H - .01, 'inner')
    stair_rail([(*P(v, 91.42), y + r * (k + 1)) for k, v in enumerate(a)]); stair_rail([(*P(v, 91.42), y + r * (22 + k)) for k, v in enumerate(c)]); stair_rail([(*P(v, 91.9), y + r * (8 + k)) for k, v in enumerate(b)])
    # spiral
    s1, s2, s3 = R.S_LINES; sec = lambda a0, a1, n: R.sector(R.SC, R.SR0 - .02, R.SR1 - .05, a0, a1, n)
    ang = [(s1[k], s1[k + 1], k + 1) for k in range(9)] + [(s1[9], s2[0], 10)] + [(s2[k], s2[k + 1], 11 + k) for k in range(7)] + [(s2[7], s3[0], 18)] + [(s3[k], s3[k + 1], 19 + k) for k in range(9)]
    for a0, a1, k in ang: step(sec(a0, a1, 2 if a1 - a0 < 5 else 10), y + .15 * k, 'spiral', solid_from=solid)
    for rr in (R.SR0 + .08, R.SR1 - .14): stair_rail([(R.SC[0] + rr * math.cos(math.radians(t)), R.SC[1] + rr * math.sin(math.radians(t)), y + .15 * k) for a0, a1, k in ang for t in ((a0,) if a1 - a0 < 5 else (a0, (a0 + a1) / 2))] + [(R.SC[0] + rr * math.cos(math.radians(198)), R.SC[1] + rr * math.sin(math.radians(198)), y + H)])
    walk(R.sector(R.SC, R.SR0 - .02, R.SR1, 197.9, 231.5).difference(FLOOR[FLOORS[FL + 1]]), y + H, None, 'spiral')
for FL, fl in enumerate(FLOORS):                          # open edges of the wells
    y = LEVEL[fl]
    if FL: a, b = [(R.SC[0] + q * math.cos(math.radians(42)), R.SC[1] + q * math.sin(math.radians(42))) for q in (4.15, 6.5)]
    if FL == 4: railing(LineString([a, b]), y); railing(LineString([P(63.9, 89.2), P(63.9, 89.21)]), y)
    if FL == 0: railing(LineString([P(63.9, 89.2), P(63.9, 91.5)]), y)
    for g in cells(R.CORE, 3): prism(g, y, y + H - .01, 'inner')
    for l in R.LIFTS: prism(trect(*l['opening']), y + 2.25, y + H - .01, 'inner')
# ------------------------------------------------------------------ wheelchair ramp: one loop per storey
def _pairs():
    o, i, out = R.RAMP_OUT, R.RAMP_IN, []
    for k in range(len(o) - 1):
        n = max(1, round(math.dist(o[k], o[k + 1]) / 1.5))
        for j in range(n): t = j / n; out.append(((o[k][0] + (o[k + 1][0] - o[k][0]) * t, o[k][1] + (o[k + 1][1] - o[k][1]) * t), (i[k][0] + (i[k + 1][0] - i[k][0]) * t, i[k][1] + (i[k + 1][1] - i[k][1]) * t)))
    return out + [(o[-1], i[-1])]
PR = _pairs(); mid = [((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) for a, b in PR]; cum = [0.]
for a, b in zip(mid, mid[1:]): cum.append(cum[-1] + math.dist(a, b))
FLAT = 1.2; RAMP_LEN = cum[-1]; down = lambda s: min(1, max(0, (s - FLAT) / (RAMP_LEN - 2 * FLAT)))
for FL in range(4):
    y1 = LEVEL[FLOORS[FL + 1]]; hs = [y1 - H * down(s) for s in cum]; q = []
    for (a, b), (c, d), h0, h1 in zip(PR, PR[1:], hs, hs[1:]): q += [[(*a, h0), (*c, h1), (*d, h1)], [(*a, h0), (*d, h1), (*b, h0)]]
    slope(q, 'tread', 'ramp', .25)
    for (a, b), (c, d), h0, h1 in zip(PR, PR[1:], hs, hs[1:]):
        if b[0] > 25.4 and d[0] > 24.8 or math.dist(b, d) < .02: continue
        g = LineString([b, d]).buffer(.07, cap_style=2); prism(g, min(h0, h1) - .3, max(h0, h1) + .9, 'inner'); prism(LineString([b, d]).buffer(.09, cap_style=2), max(h0, h1) + .9, max(h0, h1) + .96, 'wood', False)
    for r_ in (.12,):                                         # handrail on the outer wall
        for (a, b), (c, d), h0, h1 in zip(PR, PR[1:], hs, hs[1:]):
            e = lambda p, q_: (p[0] + (q_[0] - p[0]) / math.dist(p, q_) * r_, p[1] + (q_[1] - p[1]) / math.dist(p, q_) * r_); rod((*e(a, b), h0 + .85), (*e(c, d), h1 + .85), .022)
FL = 0; prism(band([[(25.25, 68.5), (31.28, 71.98)]], .16), 0, 4 * H + 1.1, 'inner'); prism(band([[(31.28, 71.98), (33.0, 69.08)]], .14), 0, H - .3, 'inner')
walk(R.RAMP, -.02, 'paving', 'ramp-pit')

# ------------------------------------------------------------------ halls, foyers, garden
for FL, fl in ((1, '2F'), (2, '3F')):
    y = LEVEL[fl]; tiers, rows = R.hall(fl); shell = walls_final[fl].buffer(.004)
    for g, h in tiers:
        g = g.difference(shell)
        if h > .01: prism(g, y, y + h, 'floor', False); walk(g, y + h, None, 'hall')
    for g in R.FOYERS: g = g.difference(shell); prism(g, y, y + R.REAR, 'floor', False); walk(g, y + R.REAR, None, 'foyer')
    for fs in R.FOYER_STEPS:
        for g, h in fs: prism(g, y, y + h, 'tread', False); walk(g, y + h, None, 'foyer')
    s1, s2 = R.FOYER_STEPS; railing(LineString([P(78.5, 43.0), P(78.5, 43.55)]), y + R.REAR)
    for g in R.PLANTERS: prism(g, y, y + 1.75, 'white'); prism(g.buffer(-.08, join_style=2), y + 1.75, y + 1.82, 'soil', False)
    e = [(P(81.2 - .3 * k, 42.95)[0], P(81.2 - .3 * k, 42.95)[1], y + R.REAR * k / 10) for k in range(11)]; stair_rail(e); stair_rail([(40.02, 60.9 + .3 * k, y + R.REAR * k / 9) for k in range(9)])
    for g in cells(band([[(39.27, 63.35), (39.27, 69.0)], [(39.27, 69.0), (39.4, 70.2), (40.0, 71.6), (41.2, 73.3), (42.7, 74.6), (46.1, 76.6), P(78.5, 43.6)]], .1).difference(shell), 5): prism(g, y, y + R.REAR + 1.05, 'inner')
FL = 1; y = H; shell = columns['2F'].buffer(.004); g0 = R.GARDEN
prism(g0.difference(shell), y, y + R.GARDEN_H, 'trim', False); walk(g0, y + R.GARDEN_H + .004, 'paving', 'garden')
for g, h in R.GARDEN_STEPS: prism(g, y, y + h, 'trim', False); walk(g, y + h + .004, 'paving', 'garden')
for g in R.GARDEN_BEDS: g = g.difference(shell); prism(g, y, y + .95, 'white'); prism(g.buffer(-.12, join_style=2), y + .95, y + 1.02, 'soil', False)
for g in R.GARDEN_DIAMONDS: prism(g, y, y + .85, 'white'); prism(g.buffer(-.13, join_style=2), y + .85, y + .93, 'soil', False)
prism(R.OCT.difference(R.OCT.buffer(-.45, join_style=2)), y, y + .87, 'white'); prism(R.OCT.buffer(-.45, join_style=2), y, y + .72, 'soil', False); prism(box(38.6, 43.3, 40.5, 45.3), y, y + 1.0, 'trim')
parapet([LineString([(33.1, 36.95), (46.05, 36.95)])], y, 1.1, 'inner', .14)

# ------------------------------------------------------------------ roof: slab, skylights, stair heads, solar laboratory as plain massing
FL = 4; Y = 5 * H; out = R.OUT['5F']; SKY = R.ROOF_COURT; LV = R.LOBBY_VOID
PENT = Polygon([(38.75, 77.4), (40.5, 75.9), (42.5, 74.8), (45, 73.9), (48, 73.35), (51.7, 73.35), (55.2, 74.25), (57.6, 75.4), (60.7, 77.5), (62.6, 79.6), (64.6, 82.4), (66, 86), (66.6, 90), (66.5, 93.4), (56.3, 87.6), (54.0, 88.8), (48.9, 85.7), (48.8, 83.3)]).buffer(0)
HEADS = [(unary_union([PENT, R.SPIRAL]), 4.0), (R.NST, 3.2), (R.WST, 3.2)]; H_ALL = unary_union([g for g, h in HEADS])
roof = out.difference(SKY).difference(LV).difference(R.RAMP_VOID.intersection(box(0, 60, 20.2, 72)))
prism(roof.buffer(-.02), Y - H + CEIL, Y - .005, 'ceiling', False); walk(roof.difference(H_ALL), Y, 'roof', 'roof')
prism(out.difference(out.buffer(-.18, join_style=2)).difference(H_ALL), Y, Y + .9, 'outer'); prism(out.buffer(.1, join_style=2).difference(out.buffer(-.22, join_style=2)).difference(H_ALL), Y + .9, Y + .98, 'trim', False)
for g, h in HEADS:
    prism(g.difference(g.buffer(-.18, join_style=2)), Y, Y + h, 'outer'); hole = LV.buffer(.15, join_style=2) if h > 3.5 else Polygon()
    walk(g.difference(hole), Y + h, 'roof', 'roof'); prism(g.buffer(.12, join_style=2).difference(hole).difference(g.buffer(-.4, join_style=2)), Y + h - .3, Y + h + .02, 'trim', False)
prism(LV.buffer(.15, join_style=2).difference(LV), Y - H + CEIL, Y + 4.3, 'white')
ax, ay = LV.centroid.coords[0]; lc = [p for p in LV.exterior.coords[:-1]]; py = []
for a, b in zip(lc, lc[1:] + lc[:1]): py.append([(*a, Y + 4.3), (*b, Y + 4.3), (ax, ay, Y + 6.2)])
slope(py, 'glass', 'pyramid')
for a in lc: rod((*a, Y + 4.3), (ax, ay, Y + 6.2), .06, 'frame')
prism(SKY.buffer(.3, join_style=2).difference(SKY), Y - H + CEIL, Y + .7, 'trim'); x0, y0, x1, y1 = SKY.bounds; n = 12; cx, hw = (x0 + x1) / 2, (x1 - x0) / 2; rise = 2.6
vault = [(cx - hw * math.cos(math.pi * k / n), Y + .65 + rise * math.sin(math.pi * k / n)) for k in range(n + 1)]; q = []
for (xa, ha), (xb, hb) in zip(vault, vault[1:]): q += [[(xa, y0, ha), (xb, y0, hb), (xb, y1, hb)], [(xa, y0, ha), (xb, y1, hb), (xa, y1, ha)]]
for e in (y0, y1): q += [[(cx, e, Y + .65), (xa, e, ha), (xb, e, hb)] for (xa, ha), (xb, hb) in zip(vault, vault[1:])]
slope(q, 'glass', 'vault')
for e in (y0, 26.0, 30.2, 37.2, 44.2, 48.5, y1):
    for (xa, ha), (xb, hb) in zip(vault, vault[1:]): rod((xa, e, ha), (xb, e, hb), .07, 'frame')
for k in range(0, n + 1, 2): rod((vault[k][0], y0, vault[k][1]), (vault[k][0], y1, vault[k][1]), .04, 'frame')

# ------------------------------------------------------------------ site: the yard round the plaza is dug into the slope (terrain cut + retaining walls)
FL = 0
campus = json.loads((TD.ROOT / 'data/campus.json').read_text())
def inv(w): x, z = w[0] - TD.T[0], w[1] - TD.T[1]; return (TD._c * x + TD._s * z, -TD._s * x + TD._c * z)
ROADS = unary_union([LineString([inv(q) for q in r['line']]).buffer(r['width'] / 2 + .9) for r in campus['roads'] if r['width'] > 3 and r.get('line') and len(r['line']) > 1 and min(math.dist(inv(q), (40, 60)) for q in r['line']) < 120])
CORE1 = unary_union([R.OUT['1F'], DECK['1F'], CANOPY]).buffer(.02)
STAIR_W = box(4.9, 27.3, 10.35, 49.3); LAND_W = box(4.9, 25.6, 10.35, 27.3); COURT_W = unary_union([box(4.9, 49.3, 10.35, 61.7), box(10.3, 51.3, 24.6, 61.7)])
yard = unary_union([box(17.5, 5.1, 60.9, 30.2), box(17.5, 30, 20.6, 51.4)]).difference(ROADS); yard = max(parts(yard.buffer(-1).buffer(1, join_style=2)), key=lambda g: g.area)
FLAT_G = unary_union([yard, COURT_W]).difference(CORE1)
walk(FLAT_G.buffer(.05, join_style=2), -.004, 'paving', 'yard')          # laps under the thresholds and the yard walls
top = sum(terrain(x, 26.4) for x in (5.5, 7.5, 9.5)) / 3; n = 44; r = top / n
for k in range(n): g = box(4.9, 49.3 - .5 * (k + 1), 10.35, 49.3 - .5 * k); prism(g, max(-.3, r * (k + 1) - .5), r * (k + 1), 'trim', False); walk(g, r * (k + 1), 'paving', 'yard-stair')
walk(LAND_W, top, 'paving', 'yard-stair')
SITE = unary_union([CORE1, FLAT_G, STAIR_W, LAND_W]); level_w = lambda y_: min(top, max(0, r * math.ceil((49.3 - y_) / .5)))
# walls along the cut: they reach a hand above the ground behind; low edges stay open so that one can walk in
shell1 = unary_union([R.OUT['1F'].buffer(.12), DECK['1F'].buffer(.05), CANOPY.buffer(.05)])
for l in edge(SITE.simplify(.02), shell1):
    run = [Point(l.coords[0])]
    for u, v in zip(l.coords, l.coords[1:]): m = max(1, round(math.dist(u, v) / 1.5)); run += [Point(u[0] + (v[0] - u[0]) * k / m, u[1] + (v[1] - u[1]) * k / m) for k in range(1, m + 1)]   # keep every corner
    for a, b in zip(run, run[1:]):
        c = ((a.x + b.x) / 2, (a.y + b.y) / 2); onst = STAIR_W.union(LAND_W).buffer(.05).contains(Point(c)); base = level_w(min(a.y, b.y)) if onst else 0.
        if onst and c[1] < 25.7: continue                     # the head of the stair is open
        t = max(terrain(p[0] + dx, p[1] + dy) for p in ((a.x, a.y), c, (b.x, b.y)) for dx in (-.6, 0, .6) for dy in (-.6, 0, .6))
        if not onst and t < .32: prism(LineString([a, b]).buffer(.09), -.8, min(-.002, t), 'trim', False); continue
        h = max(t + .25, base + 1.0); prism(LineString([a, b]).buffer(.13), min(-.5, base - .5), h, 'planter'); prism(LineString([a, b]).buffer(.17), h, h + .08, 'trim', False)
# covered walkway to the east doors: level at the doors, on the natural ground at its outer end
a0, b0, b1, a1 = (58.6, 68.95), (63.75, 72.0), (73.75, 55.9), (68.0, 52.55); hend = (terrain(*a1) + terrain(*b1)) / 2 + .02
walk(R.CANOPY_VOID, .003, 'paving', 'east'); q = []
for k in range(12):
    f = lambda t, a, b: (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t); t0, t1 = k / 12, (k + 1) / 12; p = [(*f(t0, a0, a1), hend * t0), (*f(t1, a0, a1), hend * t1), (*f(t1, b0, b1), hend * t1), (*f(t0, b0, b1), hend * t0)]
    q += [[p[0], p[1], p[2]], [p[0], p[2], p[3]]]
    for u, v in ((p[0], p[1]), (p[3], p[2])): t = max(terrain(*u[:2]), terrain(*v[:2]), v[2]); prism(LineString([u[:2], v[:2]]).buffer(.09, cap_style=2), -.8, t + .45, 'outer'); prism(LineString([u[:2], v[:2]]).buffer(.13, cap_style=2), t + .45, t + .52, 'trim', False)
slope(q, 'paving', 'east'); prism(LineString([a1, b1]).buffer(.1, cap_style=2), -.8, hend - .02, 'trim', False)
CUT = unary_union([SITE, CANOPY]).buffer(.01).simplify(.03)
cuts = [wring(t) for t in tri(CUT)]

# ------------------------------------------------------------------ toilets
def frame(a): t = TD.THETA + math.radians(a); return {'a': math.cos(t), 'b': math.sin(t), 'tx': TD.T[0], 'tz': TD.T[1]}
FRAMES = {'N': frame(0), 'T': frame(30)}; toilets, wet = [], {f: [] for f in FLOORS}
def frect(fr, r): return box(*r) if fr == 'N' else trect(*r)
for FL, fl in enumerate(FLOORS):
    y = LEVEL[fl]; solid = unary_union([walls_final[fl], columns[fl]])
    for fr, room, pans, drs, fix, signs in R.toilets(fl):
        rec = {'signs': [{'p': list(p), 'n': list(n_), 't': k} for p, n_, k in signs], 'doors': drs, 'fittings': [], 'tileTop': 2.4, 'faces': [], 'floor': []}
        if room is not None:
            free = max(parts(room.buffer(.1, join_style=2).difference(solid).intersection(room.buffer(.06, join_style=2))), key=lambda g: g.area).simplify(.01); wet[fl].append(free); near = solid.buffer(.05)
            c = list(Polygon(free.exterior).exterior.coords); c = c if Polygon(c).exterior.is_ccw else c[::-1]
            for a, b in zip(c, c[1:]):
                win = unary_union([Polygon()])
                for g in lines(LineString([a, b]).intersection(near)):
                    if g.length < .06: continue
                    p0, p1 = g.coords[0], g.coords[-1]
                    if (p1[0] - p0[0]) * (b[0] - a[0]) + (p1[1] - p0[1]) * (b[1] - a[1]) < 0: p0, p1 = p1, p0
                    rec['faces'].append([round(v, 3) for v in (*p0, *p1)])
            rec['floor'] = [wring(t) for t in tri(free)]
        toilets.append({'frame': fr, 'level': y, 'floor': fl, 'furniture': fix, 'sills': pans, 'toilets': rec})
        for f in fix:
            if f['wc'] != 'squat': prism(frect(fr, f['r']), y, y + 1.0, None)
        for q_ in pans:
            t = list(q_['rect'])
            if q_['front']:
                wide = t[2] - t[0] >= t[3] - t[1]; k = min(.09, max(0, ((t[2] - t[0] if wide else t[3] - t[1]) - .02) / 2)); t = [t[0] + k, t[1], t[2] - k, t[3]] if wide else [t[0], t[1] + k, t[2], t[3] - k]
            prism(frect(fr, t), y, y + 1.9, None)
elevators = {'': {'frame': FRAMES['T'], 'specs': R.LIFTS}}
for FL, fl in enumerate(FLOORS):
    y = LEVEL[fl]; lean = lambda r_: frect('T', r_)
    for l in R.LIFTS: s_, o_ = l['shaft'], l['opening']; prism(lean([o_[0] + .05, o_[1] - .75, o_[2] - .05, o_[1] - .35]), y + .008, y + .016, 'tactile', False)

# ------------------------------------------------------------------ furniture and room numbers
import technology_furniture as TF
furniture = {}
for FL, fl in enumerate(FLOORS):
    y = LEVEL[fl]; obst = unary_union([walls_final[fl], columns[fl], *([N_WALL.buffer(.05)]), R.CORE])
    leaf = unary_union([Polygon([d[0], d[1], d[2]]).convex_hull.buffer(.12) for d in doors_of(fl)]); front = unary_union([LineString([d[0], d[1]]).buffer(.95, cap_style=2) for d in doors_of(fl)])
    tiers, rows = R.hall(fl) if fl in ('2F', '3F') else ([], [])
    items, lab = TF.furnish(fl, {'closers': [LineString([d[0], d[1]]) for d in doors_of(fl)] + [LineString(l) for l in R.SHUTTERS.get(fl, [])] + [LineString([(33.0, 37), (33.0, 51.4)])] * (fl == '1F'), 'out': R.OUT[fl], 'free': FLOOR[fl].difference(obst), 'doors': unary_union([leaf, front]), 'keep': unary_union([leaf, front, *[LineString(l).buffer(1.2) for l in R.SHUTTERS.get(fl, []) + R.FOLDING.get(fl, [])], *wet[fl], R.WZ, R.EZ, R.NZ[fl]]), 'win': unary_union([LineString(w).buffer(.1) for w in WINS[fl]]), 'tiers': tiers, 'rows': rows, 'walls': walls_final[fl]})
    furniture[fl] = items
    labels += [{'n': n_, **({'t': TF.NAMES[n_]} if TF.NAMES.get(n_) else {}), 'at': W(at), 'y': round(y + 2.45 + up, 2)} for n_, at, up in lab]

# ------------------------------------------------------------------ write
whole = max(parts(unary_union([*R.OUT.values(), DECK['1F'], *[DECK[f] for f in FLOORS[1:]]]).buffer(.3).buffer(-.3)), key=lambda g: g.area).simplify(.05)
ring_ = max(parts(unary_union([R.OUT[f] for f in FLOORS]).buffer(.06, join_style=2)), key=lambda g: g.area).simplify(.05)
data = {'version': 1, 'building': 381961846, 'key': 'technology', 'signText': '科技大樓', 'base': '1F', 'floorHeight': H, 'slab': round(H - CEIL, 2), 'transform': TD.transform(),
        'outline': wring(list(whole.exterior.coords)[:-1]), 'floors': [{'key': f, 'label': f, 'level': LEVEL[f], 'outline': wring(list(max(parts(unary_union([R.OUT[f], DECK[f]]).buffer(.05)), key=lambda g: g.area).simplify(.03).exterior.coords)[:-1])} for f in FLOORS],
        'prisms': prisms, 'walks': walks, 'rods': rods, 'labels': labels, 'frames': FRAMES, 'toilets': toilets, 'elevators': elevators, 'furniture': furniture, 'site': {'cuts': cuts},
        'source': {'drawings': [f'buildings/technology/source/{f}.pdf' for f in FLOORS + ['roof']], 'basis': '使用者提供之工教大樓平面圖（1F–5F、屋頂）：牆、門、窗、樓梯、坡道、電梯、挑空、廁所隔間以圖面為準；層高4.2m由圖上級數推算；家具除527電腦室外為模型初步配置；材質、窗台高度、欄杆樣式、屋頂量體為模型近似。'}}
(B / 'interior.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
bj = json.loads((B / 'building.json').read_text()); g = bj['geometry']
g.update(ring=wring(list(ring_.exterior.coords)[:-1]), height=5 * H, floors=5, floorHeight=H)
g['drawingPlacement'] = {'source': g['drawingPlacement']['source'], 'rotationDeg': 70, 'origin': [round(v, 3) for v in TD.T], 'method': '2026-12-24起由平面圖向量線直接換算（scripts/technology_drawing.py），取代手描外框；位置依國土測繪中心2023正射影像之車道、擋土牆與鋪面對位，旋轉70°。'}
bj['appearance'].update(interiorFile='./buildings/technology/interior.json', interiorKind='technology', customFacade=True, showEntrance=False)
(B / 'building.json').write_text(json.dumps(bj, ensure_ascii=False, indent=2) + '\n')
print('technology:', len(prisms), 'prisms', len(walks), 'walks', len(rods), 'rods', len(cuts), 'cuts', {f: len(furniture[f]) for f in FLOORS}, 'furniture', {f: len(doors_of(f)) for f in FLOORS}, 'doors', round((B / 'interior.json').stat().st_size / 1e6, 2), 'MB')

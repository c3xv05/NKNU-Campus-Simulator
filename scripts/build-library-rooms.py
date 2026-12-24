"""Interior of 圖資大樓 (2026-12-24 reread of the two floor-plan sheets): walls, doors, windows, stairs, toilets, lifts, atrium.

  python3 scripts/build-library-rooms.py --extract   # reads the PDFs once -> buildings/library/walls.json
  python3 scripts/build-library-rooms.py             # splices the interior into buildings/library/interior.json (idempotent)

Everything outside the building (fan plaza, G/H and E stairs, car park, lawns, terrain cuts) keeps its committed geometry: those entries carry
'g': 'site' in interior.json and come from scripts/build-library-interior.py, which calls this script at its end. Measurements: library_rooms.py.
"""
import json, math, sys
from pathlib import Path
import numpy as np
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString, MultiLineString, Point, Polygon, box
from shapely.geometry.polygon import orient
from shapely.ops import linemerge, unary_union
sys.path.insert(0, str(Path(__file__).resolve().parent))
import library_drawing as LD
import library_rooms as R
from library_rooms import ATRIUM, CEIL, FR, H, LEVEL, SLAB, S, disc, parts, pol, rect, sector, unS

B = LD.ROOT / 'buildings/library'


def extract():
    from importlib import util
    sp = util.spec_from_file_location('xlw', Path(__file__).resolve().parent / 'extract-library-walls.py'); X = util.module_from_spec(sp); sp.loader.exec_module(X)
    out, near = {}, unary_union(list(R.OUT.values())).buffer(1)
    r3 = lambda ring: [[round(float(x), 3), round(float(y), 3)] for x, y in ring]
    for fl in ('1F', '2F'):
        raw, s, arcs, quads = X.extract(fl)
        out[fl] = {'quads': [[r3(list(g.exterior.coords)[:-1]), int(lg), round(float(d), 3)] for g, lg, d in quads if d <= .2 and near.intersects(g)],
                   'arcs': [[*[round(float(v), 3) for v in a['c']], round(float(a['r']), 3), round(float(a['a0']), 4), round(float(a['a1']), 4)] for a in arcs if a.get('leaf') and .55 < a['r'] < 1.4],
                   'columns': [{'c': r3([c['c']])[0], 'r': round(float(c['r']), 3)} if c['r'] else {'c': r3([c['c']])[0], 'ring': r3(c['ring'])} for c in X.columns(fl)]}
        print(fl, {k: len(v) for k, v in out[fl].items()})
    (B / 'walls.json').write_text(json.dumps(out, separators=(',', ':')))


if '--extract' in sys.argv: extract()
SRC = json.loads((B / 'walls.json').read_text())
data = json.loads((B / 'interior.json').read_text())
W = LD.to_world
_c, _s = math.cos(LD.THETA), math.sin(LD.THETA)
def inv(w): x, z = w[0] - LD.T[0], w[1] - LD.T[1]; return (_c * x + _s * z, -_s * x + _c * z)
prisms, walks, rods, sheets = [], [], [], []
def wring(r): return [[round(v, 3) for v in W(q)] for q in r]
def tris(g):
    out = []
    for p in parts(g):
        for t in constrained_delaunay_triangles(p).geoms:
            if t.area > 1e-5: out += [round(c, 3) for q in list(t.exterior.coords)[:3] for c in W(q)]
    return out
def prism(g, y0, y1, m, block=True, simplify=.002):
    for p in parts(g):
        p = p.simplify(simplify)
        if p.geom_type != 'Polygon' or p.area < 4e-4 or y1 - y0 < 1e-3: continue
        prisms.append({'p': [wring(list(r.coords)[:-1]) for r in (p.exterior, *p.interiors)], 'y0': round(y0, 3), 'y1': round(y1, 3), 'm': m, 'b': int(block)})
def walk(g, y, m, kind):
    t = tris(g)
    if t: walks.append({'t': t, 'y': round(y, 4), 'm': m, 'k': kind})
def rod(a, b, r=.02, m='rod'): rods.append({'a': [*[round(v, 3) for v in W(a[:2])], round(a[2], 3)], 'b': [*[round(v, 3) for v in W(b[:2])], round(b[2], 3)], 'r': r, 'm': m})
def band(pts, w, cap=2): return LineString(pts).buffer(w / 2, cap_style=cap, join_style=2)
def cells(g, step=7):                                  # long connected walls in pieces, so collision tests stay local
    x0, y0, x1, y1 = g.bounds
    return [q for i in range(int((x1 - x0) / step) + 1) for j in range(int((y1 - y0) / step) + 1)
            for q in parts(g.intersection(box(x0 + i * step, y0 + j * step, x0 + (i + 1) * step, y0 + (j + 1) * step)))]

# ------------------------------------------------------------------ outer walls
SKIN = .02
FACE = {fl: unary_union([rect(fr, [t0, min(o, i), t1, max(o, i)] if ax == 'x' else [min(o, i), t0, max(o, i), t1]) for n, fr, ax, o, i, t0, t1, f in R.FACADES if fl in f.split()]) for fl in ('1F', '2F')}
def _piers(fl):
    """Drawn columns that reach the outer face, squared to the facade they stand in (4 mm over the joints: no light through rounding)."""
    out = []
    for n, fr, ax, o, i, t0, t1, f in R.FACADES:
        if fl not in f.split(): continue
        band = rect(fr, [t0, min(o, i), t1, max(o, i)] if ax == 'x' else [min(o, i), t0, max(o, i), t1])
        for c in SRC[fl]['columns']:
            g = Polygon(c['ring']).buffer(0).intersection(band) if 'ring' in c else Polygon()
            if g.area <= .12: continue
            t = [(q if fr == 'N' else R.unS(*q))[0 if ax == 'x' else 1] for q in g.exterior.coords]; a, b = max(t0, min(t) - .004), min(t1, max(t) + .004)
            out.append(rect(fr, [a, min(o, i), b, max(o, i)] if ax == 'x' else [min(o, i), a, max(o, i), b]))
    return unary_union(out)
PIER = {fl: _piers(fl) for fl in ('1F', '2F')}
def facade(fl):
    y = LEVEL[fl]; low, mid, high, full, skins, panes, exits = [], [], [], [], [], [], []
    runs = [(n, fr, ax, o, i, t0, t1, R.WINDOWS[n], None) for n, fr, ax, o, i, t0, t1, f in R.FACADES if fl in f.split()]
    for k, (fr, ax, o, i, t0, t1, f) in enumerate(R.THIN):
        if fl in f.split(): runs.append(('thin', fr, ax, o, i, t0, t1, R.THIN_WINDOWS.get(k, ([], []))[0], R.THIN_WINDOWS.get(k, ([], []))[1]))
    ex = [rect(fr, r) for f, fr, r, h in R.EXITS if f == fl]; heads = [h for f, fr, r, h in R.EXITS if f == fl]
    cols = unary_union([Polygon(c['ring']) if 'ring' in c else Point(c['c']).buffer(c['r']) for c in SRC[fl]['columns']]).buffer(.06)
    piers = PIER[fl]; done = piers          # the drawn columns reach the outer face
    for name, fr, ax, o, i, t0, t1, solid, dashed in runs:
        sg = 1 if i > o else -1
        R_ = lambda a, b, d0, d1: rect(fr, [a, min(d0, d1), b, max(d0, d1)] if ax == 'x' else [min(d0, d1), a, max(d0, d1), b])
        whole = R_(t0, t1, o, i).difference(done); skin = R_(t0, t1, i, i - sg * SKIN).difference(done); done = unary_union([done, whole])
        win = [w for w in solid if w[0] > t0 - .01 and w[1] < t1 + .01 and not any(R_(*w, o, i).intersects(e) for e in ex)]
        if dashed is None:                                    # the dashed cell between two solid windows (or a window and a column)
            edge = sorted([t0, t1, *[v for w in win for v in w]]); dashed = []
            marks = sorted([(w[0], w[1]) for w in win])
            for (a0, a1), (b0, b1) in zip(marks, marks[1:]):
                if .8 < b0 - a1 < 1.5: dashed.append((a1 + .1, b0 - .1))
        dashed = [w for w in dashed if w[1] - w[0] > .5 and not any(R_(*w, o, i).intersects(e) for e in ex) and R_(*w, o, i).intersection(cols).area < .02]
        ws = unary_union([R_(*w, o - sg, i + sg) for w in win]) if win else Polygon(); ds = unary_union([R_(*w, o - sg, i + sg) for w in dashed]) if dashed else Polygon()
        low.append(whole); mid.append(whole.difference(ws)); high.append(whole.difference(ws).difference(ds)); full.append(whole)
        skins.append((skin, ws, ds))
        dg = i - sg * min(.12, abs(i - o) * .5)
        for w, y0, y1 in [(w, R.SILL, R.HEAD) for w in win] + [(w, R.HIGH, R.HEAD) for w in dashed]:
            panes.append((R_(*w, dg - .02, dg + .02), y0, y1))
            for q in ((w[0], w[0] + .05), (w[1] - .05, w[1]), ((w[0] + w[1]) / 2 - .02, (w[0] + w[1]) / 2 + .02)): prism(R_(*q, dg - .035, dg + .035), y + y0 + .05, y + y1 - .05, 'frame', False)
            for a, b in ((y0, y0 + .05), (y1 - .05, y1)): prism(R_(*w, dg - .035, dg + .035), y + a, y + b, 'frame', False)
    E = unary_union(ex) if ex else Polygon(); U = lambda l: unary_union(l)
    sk = lambda f: U([f(*q) for q in skins])
    for g, y0, y1, m in ((U(low).difference(E), 0, R.SILL, 'outer'), (U(mid).difference(E), R.SILL, R.HIGH, 'outer'), (U(high), R.HIGH, R.HEAD, 'outer'), (U(full), R.HEAD, H, 'outer')):
        prism(g.difference(sk(lambda s, w, d: s)), y + y0, y + y1, m)
    for g, y0, y1 in ((sk(lambda s, w, d: s).difference(E), 0, R.SILL), (sk(lambda s, w, d: s.difference(w)).difference(E), R.SILL, R.HIGH), (sk(lambda s, w, d: s.difference(w).difference(d)), R.HIGH, R.HEAD), (sk(lambda s, w, d: s), R.HEAD, CEIL)):
        prism(g, y + y0, y + y1, 'inner', False)
    for e, h in zip(ex, heads):                               # lintel between the door head and the window band
        if h < R.HIGH: prism(e.intersection(U(full)), y + h, y + R.HIGH, 'outer')
    for g, y0, y1 in panes: prism(g, y + y0, y + y1, 'glass', False)
    prism(piers, y, y + H, 'trim')      # overlaps 4 mm: no light through rounded joints
    return unary_union([done, piers])

def glass_wall(pts, w, y, top=H, door=None, mull=1.25, solid=()):
    """Full-height glazing along a polyline: kick, pane, head, mullions; door = (from, to) metres along the line."""
    L = LineString(pts); cut = lambda a, b, ww=w: LineString([L.interpolate(a), *[Point(p) for p in L.coords if a + .01 < L.project(Point(p)) < b - .01], L.interpolate(b)]).buffer(ww / 2, cap_style=2, join_style=2)
    spans = [(0, L.length)]
    for a, b in ([door] if door else []) + list(solid): spans = [q for s0, s1 in spans for q in ((s0, min(s1, a)), (max(s0, b), s1)) if q[1] - q[0] > .02]
    for a, b in solid: prism(cut(a, b, w), y, y + top, 'outer')
    if door: prism(cut(*door, .05), y + 2.6, y + top - .25, 'glass'); prism(cut(*door, .1), y + 2.45, y + 2.6, 'frame')
    prism(cut(0, L.length, w), y + top - .25, y + top, 'trim')
    for a, b in spans:
        prism(cut(a, b, .1), y, y + .1, 'frame'); prism(cut(a, b, .05), y + .1, y + top - .25, 'glass'); prism(cut(a, b, .09), y + 2.5, y + 2.56, 'frame', False)
        n = max(1, round((b - a) / mull))
        for k in range(n + 1): p = L.interpolate(min(b - .03, max(a + .03, a + (b - a) * k / n))); prism(p.buffer(.045, 2), y, y + top - .25, 'frame', False)
    return L

# ------------------------------------------------------------------ balustrades (glass, steel posts and handrail: an approximation; the sheets only draw the line)
def railing(line, y, block=True):
    c = list(line.coords); L = LineString(c)
    if L.length < .12: return
    prism(L.buffer(.012, cap_style=2, join_style=2), y + .1, y + .98, 'clear', False)
    prism(L.buffer(.05, cap_style=2, join_style=2), y, y + .08, 'steel', False)
    prism(L.buffer(.035, cap_style=2, join_style=2), y + 1.04, y + 1.09, 'steel', False)
    n = max(1, round(L.length / 1.4))
    for k in range(n + 1): p = L.interpolate(L.length * k / n); rod((p.x, p.y, y), (p.x, p.y, y + 1.05), .02)
    if block: prism(L.buffer(.05, cap_style=2, join_style=2), y, y + 1.1, None)
def stair_rail(p):                                            # p = [(x, y, height)] along the nosings
    for a, b in zip(p, p[1:]):
        rod((*a[:2], a[2] + .92), (*b[:2], b[2] + .92), .025); rod((*a[:2], a[2] + .5), (*b[:2], b[2] + .5), .012); rod((*a[:2], a[2] + .2), (*b[:2], b[2] + .2), .012)
        prism(LineString([a[:2], b[:2]]).buffer(.03, cap_style=2), min(a[2], b[2]) - .25, max(a[2], b[2]) + 1.0, None)
    L = 0
    for k, a in enumerate(p):
        if k in (0, len(p) - 1) or L > 1.1: rod((*a[:2], a[2]), (*a[:2], a[2] + .92), .018); L = 0
        if k < len(p) - 1: L += math.dist(a[:2], p[k + 1][:2])

# ------------------------------------------------------------------ doors
def doors_of(fl, wall):
    """Drawn swing doors: (hinge, closed end, open end). The closed end is the one whose line continues into a wall behind the hinge."""
    out = []; wb = wall.buffer(.03)
    for x, y, r, a0, a1 in SRC[fl]['arcs']:
        p = Point(x, y)
        if r < .62 or not R.OUT[fl].buffer(.7).contains(p) or any(rect(f, q).contains(p) for f, q in R.DOOR_SKIP): continue
        if any(st.buffer(.0).contains(p) for st in (R.C_FOOT,)): continue
        e = [(x + r * math.cos(t), y + r * math.sin(t)) for t in (a0, a1)]
        def behind(q): return LineString([(x, y), (x - (q[0] - x) / r * .5, y - (q[1] - y) / r * .5)]).buffer(.05).intersection(wb).area
        def ahead(q): return LineString([(x + (q[0] - x) / r * (r + .05), y + (q[1] - y) / r * (r + .05)), (x + (q[0] - x) / r * (r + .4), y + (q[1] - y) / r * (r + .4))]).buffer(.05).intersection(wb).area
        k = 0 if behind(e[0]) + ahead(e[0]) >= behind(e[1]) + ahead(e[1]) else 1
        out.append(((x, y), e[k], e[1 - k]))
    out += [(h, c, o) for f, h, c, o in EXTRA_DOORS if f == fl]
    return out
EXTRA_DOORS = [('1F', S(64.98, 82.5), S(64.98, 83.33), S(65.8, 82.5)), ('1F', S(73.4, 82.45), S(73.4, 83.3), S(72.57, 82.45)),
               ('2F', (85.26, 59.68), (85.26, 58.84), (86.1, 59.68)), ('1F', (77.2, 91.05), (77.08, 91.9), (78.05, 91.2)), ('1F', (76.9, 92.75), (77.08, 91.9), (77.75, 92.88))]
NO_LINTEL = [(77.2, 91.05), (76.9, 92.75)]

def door(d, y, wall, dds, lintel=True):
    h, c, o = (np.array(v) for v in d); r = np.linalg.norm(c - h); u = (c - h) / r; n = np.array([-u[1], u[0]])
    # wall thickness beside the opening
    lo, hi = -.06, .06
    for base, dr in ((h, -u), (c, u)):
        q = Polygon([base + dr * .04 - n * .3, base + dr * .22 - n * .3, base + dr * .22 + n * .3, base + dr * .04 + n * .3]).intersection(wall)
        ps = [p for p in parts(q) if p.area > .004 and p.distance(Point(base)) < .3]
        if ps:
            t = [float((np.array(v) - h) @ n) for p in ps for v in p.exterior.coords]
            if max(t) - min(t) < .3: lo, hi = min(t), max(t); break
    f = lambda a, b, s0, s1: Polygon([h + u * a + n * s0, h + u * b + n * s0, h + u * b + n * s1, h + u * a + n * s1])
    pair = any(np.linalg.norm(np.array(e[1]) - c) < .2 and e is not d for e in dds)
    if lintel: prism(f(-.02, r + (0 if pair else .02), lo, hi), y + 2.15, y + CEIL, 'inner')
    prism(f(0, r, lo - .02, hi + .02), y + 2.1, y + 2.18, 'frame', False)
    for a, b in ((-.03, .03),) + (() if pair else ((r - .03, r + .03),)): prism(f(a, b, lo - .02, hi + .02), y, y + 2.18, 'frame', False)
    v = (o - h) / np.linalg.norm(o - h); w = np.array([-v[1], v[0]]); side = 1 if w @ u > 0 else -1
    leaf = lambda a, b, s0, s1: Polygon([h + v * a + w * side * s0, h + v * b + w * side * s0, h + v * b + w * side * s1, h + v * a + w * side * s1])
    prism(leaf(.04, r - .02, .0, .04), y + .02, y + 2.1, 'wood', False); prism(leaf(r - .14, r - .09, -.04, .08), y + 1.0, y + 1.1, 'steel', False)
    return f(-.0, r, -.3, .3), Polygon([h - w * .14, h + v * (r + .04) - w * .14, h + v * (r + .04) + w * .14, h + w * .14])

# ------------------------------------------------------------------ floors
F2 = R.OUT['2F'].difference(R.VOIDS).difference(R.STAIR_HOLES).difference(rect('S', [107.97, 99.35, 111.3, 104.45])).difference(box(39.29, 64.8, 42.69, 70.02)).difference(R.ROOF_216)
F2 = unary_union([F2, rect('S', [80.9, 80.5, 84.36, 80.71])])
LIFT_LOCAL = [[-.86, 9.95, .86, 11.83], [-.5, 11.83, .5, 11.99]]
_t = math.radians(R.A_LIFT_AT)
def LA(x, y): return (ATRIUM[0] + y * math.cos(_t) + x * math.sin(_t), ATRIUM[1] + y * math.sin(_t) - x * math.cos(_t))
def larect(r): return Polygon([LA(r[0], r[1]), LA(r[2], r[1]), LA(r[2], r[3]), LA(r[0], r[3])])
LIFT_A = larect([-.95, 9.85, .95, 11.99])
GAP_A = larect([-1.26, 11.4, 1.26, 12.6])
walls_final, site_old = {}, data['site'].setdefault('enclosure', {f['key']: f['outline'] for f in data['floors']})
columns = {}
for fl in ('1F', '2F'):
    y = LEVEL[fl]; quads = [(Polygon(q), bool(lg), d) for q, lg, d in SRC[fl]['quads']]
    outer = facade(fl)
    w = unary_union([R.drawn_walls(fl, quads), *[rect(*q) for q in R.HAND[fl]], *[sector(*q) for q in R.ROUND[fl]]]).difference(outer.buffer(.001))
    w = w.buffer(.07, join_style=2).buffer(-.07, join_style=2).difference(outer.buffer(.001)).intersection(R.OUT[fl])
    dds = doors_of(fl, unary_union([w, outer]))
    cut = []
    for d in dds: a, b = door(d, y, unary_union([w, outer]), dds, lintel=not any(math.dist(d[0], q) < .05 for q in NO_LINTEL) and not any(rect(fr, r).buffer(.3).contains(Point(d[0])) for f, fr, r, h in R.EXITS if f == fl)); cut += [a, b]
    slide = {'1F': [('N', [64.55, 50.84, 64.8, 51.82])], '2F': [('N', [64.55, 50.84, 64.8, 51.82])]}[fl]        # accessible toilets: sliding doors drawn beside the opening
    for fr, r in slide: q = rect(fr, r); cut.append(q); prism(rect(fr, [64.61, 50.8, 64.71, 51.86]), y + 2.1, y + CEIL, 'inner'); prism(box(64.72, 51.72, 64.76, 52.72), y + .02, y + 2.08, 'wood', False)
    w = w.difference(unary_union(cut))
    for f, r in R.INNER_WINDOWS:                                # drawn windows in a partition
        if f != fl: continue
        hole = box(r[0] - .03, r[1], r[2] + .03, r[3]); g = w.intersection(hole); w = w.difference(hole); prism(g.buffer(.012, join_style=2).difference(g).difference(w).intersection(box(r[0] - .1, r[1], r[2] + .1, r[3])), y, y + .1, 'skirting', False, 0); m = (r[0] + r[2]) / 2
        prism(g, y, y + R.SILL, 'inner'); prism(g, y + R.HEAD, y + CEIL, 'inner'); prism(box(m - .015, r[1], m + .015, r[3]), y + R.SILL, y + R.HEAD, 'glass')
        for a_, b_ in ((r[1], r[1] + .05), ((r[1] + r[3]) / 2 - .02, (r[1] + r[3]) / 2 + .02), (r[3] - .05, r[3])): prism(box(m - .035, a_, m + .035, b_), y + R.SILL + .05, y + R.HEAD - .05, 'frame', False)
        for a_, b_ in ((R.SILL, R.SILL + .05), (R.HEAD - .05, R.HEAD)): prism(box(m - .035, r[1], m + .035, r[3]), y + a_, y + b_, 'frame', False)
    w = unary_union([p for p in parts(w) if p.length > 1.1 or p.area > .1])
    walls_final[fl] = w
    for p in cells(w): prism(p, y, y + CEIL, 'inner')
    # columns
    cs = []
    for c in SRC[fl]['columns']:
        P = Polygon(c['ring']) if 'ring' in c else Point(c['c']).buffer(c['r'], 16); x, z = c['c']; r = c.get('r', 1)
        inside = R.OUT[fl].buffer(.35).contains(P.centroid)
        if r < .25:                                           # slim posts: under the F stair and outside the east glass / in gallery 220
            if x < 80: rod((x, z, y), (x, z, y + CEIL), r, 'column'); prism(P, y, y + 2, None)
            else: rod((x, z, 0), (x, z, 4.2 if z < 60 else H - 14 * H / 31 - .3), r, 'column'); prism(P, 0, 2, None)
            continue
        if r < .35:
            top = {True: 2.0, False: 2.45}[z > 100]
            rod((x, z, 0), (x, z, top), r, 'column'); prism(P, 0, top, None); continue
        under = fl == '1F' and Polygon([(18, 60), (40, 60), (40, 100), (18, 100)]).contains(P.centroid)
        if not inside and not under: continue
        if inside: P = P.difference(outer).intersection(R.OUT[fl].buffer(-.02))
        cs.append(P); void = fl == '1F' and R.VOIDS.buffer(-.1).intersects(P) and not F2.buffer(-.1).intersects(P)
        prism(P if P.intersection(FACE[fl]).area > .12 else P.difference(FACE[fl].buffer(.01)), y, y + (H if void else CEIL), 'column')   # no hairline in the facade
    columns[fl] = unary_union(cs)
    # drawn walls that face the open air (129 side, gallery 220) get the facade finish outside
    prism(w.buffer(.015, join_style=2).difference(w).difference(R.OUT[fl]).difference(FACE[fl].buffer(.03, join_style=2)).difference(columns[fl]).difference(outer), y, y + (CEIL if fl == '1F' else H), 'outer', False, 0)
    # skirting along the painted walls
    sk = w.buffer(.012, join_style=2).difference(w).intersection(R.OUT[fl]).difference(columns[fl]).difference(outer)
    wet = unary_union([rect(t['fr'], t['room']) for t in R.TOILETS[fl]]).buffer(.03)
    for p in cells(sk.difference(wet), 9): prism(p, y, y + .1, 'skirting', False, 0)
    # shutters: rolled up under the slab
    for a, b in R.SHUTTERS[fl]:
        g = LineString([a, b]); prism(g.buffer(.17, cap_style=2).difference(columns[fl]), y + CEIL - .45, y + CEIL, 'steel', False)
        L = g.length
        for t in (.04, L - .04): prism(g.interpolate(t).buffer(.05, 2), y, y + CEIL - .45, 'steel', False)

# lobby glass, east glass, gallery 220
LOBBY = [(39.04, 80.85), (37.53, 89.7)]
_L = math.dist(*LOBBY); _at = lambda yy: (yy - 80.85) / (89.7 - 80.85) * _L
glass_wall(LOBBY, .15, 0, door=(_at(84.0), _at(86.55)))
glass_wall(LOBBY, .15, H, door=(_at(84.0), _at(86.55)), solid=[(0, _at(81.6)), (_at(88.9), _L)])
for y in (0, H):                                              # the two sliding leaves stand open beside the entrance
    for a, b in ((_at(82.8), _at(84.0)), (_at(86.55), _at(87.75))):
        L = LineString(LOBBY); p, q = L.interpolate(a), L.interpolate(b); o = np.array([.985, .17]) * .12
        prism(LineString([(p.x + o[0], p.y + o[1]), (q.x + o[0], q.y + o[1])]).buffer(.02, cap_style=2), y + .02, y + 2.42, 'glass', False)
E1 = R.arc(14.97, -37.0, 56.7, 60); _LE = LineString(E1); glass_wall(E1, .15, 0, door=(_LE.project(Point(pol(14.97, 6.6))), _LE.project(Point(pol(14.97, 13.1)))))
glass_wall(R.arc(17.55, -30.9, 50.6, 60), .12, H)
for r0, r1, a0, a1 in R.ROUND_GLASS['1F']: glass_wall(R.arc((r0 + r1) / 2, a0, a1, 12), .1, 0, CEIL)
# head over the two double doors of the round wall
for a0, a1 in ((258.4, 266.8), (283.2, 290.9)): prism(sector(11.93, 12.04, a0, a1), 2.15, CEIL, 'inner')
# vestibule 152: glass sides, open front
for x0 in (65.71, 68.65): glass_wall([(x0, 45.95), (x0, 47.82)], .12, 0, CEIL, mull=1)
prism(box(65.65, 45.95, 68.73, 47.82), CEIL, H, 'trim', False)
# the glass front of the 2F north-west room (47.7-53.6): sliding door drawn open
glass_wall([(47.72, 80.68), (53.64, 80.68)], .1, H, CEIL, door=(2.0, 4.0))
glass_wall([(54.48, 72.75), (54.48, 79.75)], .06, H, CEIL, mull=1.75)

# slabs, ceilings, roof
E1old, E2old = (Polygon([inv(p) for p in site_old[k]]).buffer(0) for k in ('1F', '2F'))
O1, O2 = R.OUT['1F'], R.OUT['2F']
walk(O1, .006, 'floor', 'floor')
walk(E1old.difference(O1).difference(outer), 0, 'paving', 'edge')
walk(F2, H, 'floor', 'floor'); walk(LIFT_A.difference(F2), H, None, 'lift')
INNER2 = O2.buffer(-.05)                                      # slabs end inside the outer wall, never in its outer face
prism(F2.intersection(INNER2), CEIL, H - .005, 'ceiling', False)
prism(R.VOIDS.buffer(.03).intersection(F2), CEIL - .005, H, 'white', False)
walk(R.ROOF_216, H, 'roof', 'roof-216'); prism(R.ROOF_216.intersection(INNER2), CEIL, H - .005, 'ceiling', False)
for a in (80, 88): prism(rect('S', [103.4, a - .22, 107, a + .22]), CEIL - .3, H - .02, 'white', False)      # drawn beam pairs across the 216 void
deck = unary_union([Polygon([inv((w_['t'][o + j], w_['t'][o + j + 1])) for j in (0, 2, 4)]).buffer(.002) for w_ in data['walks'] if w_['k'] == 'plaza-204' for o in range(0, len(w_['t']), 6)])
joint = unary_union([deck, O2]).buffer(.4, join_style=2).buffer(-.4, join_style=2).difference(deck).difference(O2)
walk(joint, H, 'paving', 'edge-204'); prism(joint, CEIL, H - .005, 'ceiling', False)
DOME = 11.4; SKY = rect('S', [77.6, 81.0, 87.6, 90.6])       # the dome covers the whole round hall; the smaller dark roof light over the wing void: NLSC 2023 orthophoto
roof = O2.difference(disc(DOME)).difference(SKY)
prism(roof.intersection(INNER2), 2 * H - SLAB, 2 * H - .005, 'ceiling', False); walk(O2.difference(disc(DOME)).difference(SKY), 2 * H, 'roof', 'roof')
prism(O2.difference(O2.buffer(-.3)), 2 * H, 2 * H + 1.0, 'outer')
prism(disc(DOME + .3).difference(disc(DOME + .02)), 2 * H - SLAB, 2 * H + .6, 'trim'); prism(disc(DOME + .02).difference(disc(DOME)), 2 * H - SLAB, 2 * H + .6, 'white', False)
prism(SKY.buffer(.25, join_style=2).difference(SKY.buffer(.02, join_style=2)), 2 * H - SLAB, 2 * H + .5, 'trim'); prism(SKY.buffer(.02, join_style=2).difference(SKY), 2 * H - SLAB, 2 * H + .5, 'white', False); prism(SKY, 2 * H + .44, 2 * H + .5, 'glass', False)
for k in range(1, 5):
    for f in (lambda t: rect('S', [77.6 + 10 * t - .04, 81.0, 77.6 + 10 * t + .04, 90.6]), lambda t: rect('S', [77.6, 81.0 + 9.6 * t - .04, 87.6, 81.0 + 9.6 * t + .04])): prism(f(k / 5), 2 * H + .3, 2 * H + .43, 'frame', False)
RISE = .24; dome_at = lambda r: 2 * H + RISE * math.sqrt(max(0, DOME ** 2 - r * r))
domes = [{'c': W(ATRIUM), 'r': DOME, 'y': 2 * H, 's': RISE}]
prism(disc(7.0).difference(disc(6.5)), 8.45, 8.85, 'white', False)                                           # ring beam under the dome with its 14 struts
for k in range(14): a = 90 / 7 + k * 360 / 14; rod((*pol(6.8, a), 8.7), (*pol(7.6, a), dome_at(7.6)), .11, 'white')

# ------------------------------------------------------------------ atrium
walk(disc(2.45), .32, 'water', 'water'); prism(disc(2.95).difference(disc(2.45)), 0, .45, 'trim')
for r, h in ((1.5, .45), (1.25, .6), (.95, .78), (.65, .98), (.35, 1.2)): prism(disc(r).difference(disc(r - .3)) if r > .4 else disc(r), 0, h, 'trim', r == 1.5)
def leg(a, b, r, top):
    rod((*a, 0), (*b, top), r, 'white'); L = LineString([a, b]); prism(LineString([a, L.interpolate(min(L.length, L.length * 1.9 / top))]).buffer(r, 6), 0, 2.0, None)
for a, b in (((60.25, 84.9), (59.35, 82.35)), ((62.1, 84.6), (62.0, 81.8)), ((62.3, 94.0), (62.45, 97.0)), ((64.0, 93.7), (65.0, 96.2))): leg(a, b, .16, CEIL)   # legs of bridge 219
for a, b in (((72.2, 89.25), (77.05, 89.15)), ((71.45, 93.1), (76.0, 94.85))): leg(a, b, .2, CEIL)                                                             # long props of gallery 220
# balustrades round every void
cut_ = [GAP_A, sector(11.5, 12.4, R.C_S[0], R.C_S[1]), sector(11.5, 12.4, R.C_N[0], R.C_N[1]), rect('S', [80.9, 80.4, 84.41, 81.0]), columns['2F'].buffer(-.02), rect('S', [103, 72, 107.2, 72.75]), rect('S', [103, 96.4, 107.2, 97]),
        *[Polygon([S(*p) for p in q]) for q in ()]]
edge = R.VOIDS.boundary.difference(unary_union(cut_)); edge = linemerge(edge) if edge.geom_type == 'MultiLineString' else edge
for g in getattr(edge, 'geoms', [edge]):
    if g.length > .15: railing(g.simplify(.01), H)
for a, b in ((S(107.98, 99.33), S(109.56, 99.33)), ((41.1, 70.05), (42.69, 70.05)), (S(80.9, 80.68), S(82.88, 80.68)), (S(80.9, 80.68), S(80.9, 86.3))): railing(LineString([a, b]), H)

# ------------------------------------------------------------------ stairs
def flight_rail(key, i, side):
    st = R.STAIRS[key]; lines, (x0, x1) = st['f1'] if i == 1 else st['f2']; r = st['rise']; h0 = 0 if i == 1 else st['mid']; f = FR[st['fr']]; x = x0 if side == 0 else x1
    return [(*f(x, v), h0 + r * (k + (1 if k < len(lines) - 1 else 1))) for k, v in enumerate(lines)]
for key, st in R.STAIRS.items():
    for g, h in st['treads']:
        prism(g.buffer(.004, join_style=2), max(0, h - .28), h, 'tread', False); walk(g.buffer(.004, join_style=2), h, None, 'stair-' + key)
        if h > .7: prism(g, 0, h - .5, None)
for key in ('A', 'B', 'D'):
    st = R.STAIRS[key]; fr = st['fr']; l = st['land']
    if key == 'A':
        for i, s in ((1, 0), (1, 1), (2, 0), (2, 1)): stair_rail(flight_rail(key, i, s))
        m = st['mid']; stair_rail([(*S(*p), m) for p in ((80.95, 84.81), (80.95, 86.29), (84.31, 86.29), (84.31, 84.81))])
    else:
        (x0, x1), (X0, X1) = st['f1'][1], st['f2'][1]; a, b = min(x1, X1), max(x0, X0)
        lo, hi = sorted((st['f1'][0][0], st['f1'][0][-1])); r = [a, lo, b, hi]
        prism(rect(fr, r), 0, H + 1.0, 'inner')
# C: rails follow both sides of every flight and the edge of the upper landing
r_ = R.STAIRS['C']['rise']
def arm(a, lines, h0, up=1): return [(*pol(q, a), h0 + r_ * (k + 1)) for k, q in enumerate(lines)]
for a in R.C_MID: stair_rail(arm(a, R._low, 0) + arm(a, R._up, 7 * r_)[0:])
for a in (R.C_S[0], R.C_S[1], R.C_N[0], R.C_N[1]): stair_rail(arm(a, R._up[::-1], 18 * r_))
stair_rail([(*pol(9.33, R.C_S[0]), 18 * r_), *[(*p, 18 * r_) for p in R.arc(7.58, R.C_S[0], R.C_N[1], 14)], (*pol(9.33, R.C_N[1]), 18 * r_)])
# F: outside stair on the east side, two flights as drawn
fr_ = H / 31
def fl(g, h): prism(g, max(-.5, h - .3), h, 'tread', False); walk(g, h, None, 'stair-F'); (prism(g, -.5, h - .5, None) if h > .7 else None)
fl(box(85.69, 56.8, 88.36, 59.84), H)
hs = []; l1, l2 = R.F_LINES
for k, (a, b) in enumerate(zip(l1, l1[1:])): fl(box(86.98, a, 88.36, b), H - fr_ * (k + 1))
fl(box(86.98, 63.18, 88.36, 64.97), H - 14 * fr_)
for k, (a, b) in enumerate(zip(l2, l2[1:])): fl(box(86.98, a, 88.36, b), H - fr_ * (15 + k))
for x in (87.0, 88.33):
    stair_rail([(x, v, H - fr_ * k) for k, v in enumerate(l1)] + [(x, v, H - fr_ * (14 + k)) for k, v in enumerate(l2)])
for q in ([(86.98, 59.84), (85.74, 59.84)], [(85.74, 56.84), (88.32, 56.84), (88.32, 59.84)]): railing(LineString(q), H)
walk(box(85.69, 56.6, 88.4, 71.0).difference(O1), .03, 'paving', 'f-foot')

# ------------------------------------------------------------------ toilets
def frame(fr):
    t = LD.THETA + (R.ANG if fr == 'S' else 0); return {'a': math.cos(t), 'b': math.sin(t), 'tx': LD.T[0], 'tz': LD.T[1]}
toilets = []
for fl_ in ('1F', '2F'):
    y = LEVEL[fl_]; solid = unary_union([walls_final[fl_], columns[fl_], *[rect(f, r if f == 'N' else r) for f, r in ()]]); of = unary_union([rect(fr, [t0, min(o, i), t1, max(o, i)] if ax == 'x' else [min(o, i), t0, max(o, i), t1]) for n, fr, ax, o, i, t0, t1, f in R.FACADES if fl_ in f.split()])
    allw = unary_union([solid, of])
    for t in R.TOILETS[fl_]:
        fr = t['fr']; to = (lambda p: p) if fr == 'N' else unS; loc = lambda g: Polygon([to(p) for p in g.exterior.coords], [[to(p) for p in h.coords] for h in g.interiors])
        reg = rect(fr, t['room']).buffer(.12, join_style=2); aw = unary_union([loc(p) for p in parts(allw.intersection(reg.buffer(.5)))]); ofl = unary_union([loc(p) for p in parts(of.intersection(reg.buffer(.5)))]) if of.intersects(reg.buffer(.5)) else Polygon()
        free = max(parts(box(*t['room']).difference(aw).buffer(-.004)), key=lambda p: p.area); free = orient(free.simplify(.01), 1)
        faces, low = [], []
        for ring in [free.exterior]:
            c = list(ring.coords)
            for a, b in zip(c, c[1:]):
                e = LineString([a, b]); near = aw.buffer(.03)
                for g, bag in ((e.intersection(ofl.buffer(.03)), low), (e.intersection(near.difference(ofl.buffer(.031))), faces)):
                    for q in ([g] if g.geom_type == 'LineString' else getattr(g, 'geoms', [])):
                        if q.geom_type != 'LineString' or q.length < .06: continue
                        p0, p1 = q.coords[0], q.coords[-1]
                        if (p1[0] - p0[0]) * (b[0] - a[0]) + (p1[1] - p0[1]) * (b[1] - a[1]) < 0: p0, p1 = p1, p0
                        bag.append([round(v, 3) for v in (*p0, *p1)])
        wt = []; dr = Polygon([FR[fr](*p) for p in free.exterior.coords])
        for q in constrained_delaunay_triangles(dr).geoms:
            if q.area > 1e-4: wt.append(wring(list(q.exterior.coords)[:3]))
        base = {'signs': [{'p': list(p), 'n': n, 't': k} for p, n, k in t['signs']], 'doors': [], 'fittings': []}
        toilets.append({'frame': fr, 'level': y, 'floor': fl_, 'furniture': t['fix'], 'sills': t['pan'], 'toilets': {**base, 'tileTop': 2.4, 'faces': faces, 'floor': wt, 'doors': t['doors']}})
        if low: toilets.append({'frame': fr, 'level': y, 'floor': fl_, 'furniture': [], 'sills': [], 'toilets': {'signs': [], 'doors': [], 'fittings': [], 'tileTop': .88, 'faces': low, 'floor': []}})
        for f in t['fix']:
            if f['wc'] in ('grab', 'squat'): continue
            prism(rect(fr, f['r']), y, y + 1.0, None)
        for s in t['pan']:
            r = list(s['rect'])
            if s['front']:                                    # stiles beside a stall door give a little, so a walker fits the drawn 0.65 m doors
                wide = r[2] - r[0] >= r[3] - r[1]; L = (r[2] - r[0]) if wide else (r[3] - r[1]); k = min(.09, max(0, (L - .02) / 2))
                r = [r[0] + k, r[1], r[2] - k, r[3]] if wide else [r[0], r[1] + k, r[2], r[3] - k]
            prism(rect(fr, r), y, y + 1.9, None)

# ------------------------------------------------------------------ lifts
elevators = {'B': {'frame': frame('N'), 'specs': [{'id': 'B', 'bank': 'B電梯', 'face': 'y1', 'shaft': [42.98, 68.23, 44.7, 70.1], 'opening': [43.35, 70.1, 44.35, 70.26]}]},
             'A': {'frame': None, 'specs': [{'id': 'A', 'bank': 'A電梯', 'face': 'y1', 'shaft': LIFT_LOCAL[0], 'opening': LIFT_LOCAL[1]}]}}
o, ex, ey = (np.array(W(LA(*p))) for p in ((0, 0), (1, 0), (0, 1)))
elevators['A']['frame'] = {'a': round(float(ex[0] - o[0]), 6), 'b': round(float(ex[1] - o[1]), 6), 'tx': round(float(o[0]), 4), 'tz': round(float(o[1]), 4)}
assert abs((ey - o)[0] + elevators['A']['frame']['b']) < 1e-3 and abs((ey - o)[1] - elevators['A']['frame']['a']) < 1e-3, 'the A lift frame must be a rotation'
for fl_ in ('1F', '2F'): prism(box(43.35, 70.1, 44.35, 70.26), LEVEL[fl_] + 2.25, LEVEL[fl_] + CEIL, 'inner')
glassA = [[-.95, 9.85, -.88, 11.99], [.88, 9.85, .95, 11.99], [-.95, 9.85, .95, 9.92]]
for r in glassA: prism(larect(r), .02, 2 * H - SLAB, 'clear', False); prism(larect(r), 0, 2 * H - SLAB, None)
for x in (-.92, .92):
    for yy in (9.89, 11.95): prism(larect([x - .04, yy - .04, x + .04, yy + .04]), 0, 2 * H - SLAB, 'steel', False)
for y in (0, H):
    for q in ([-1.26, 11.85, -.5, 11.97], [.5, 11.85, 1.26, 11.97]): prism(larect(q), y, y + CEIL, 'inner')
    prism(larect([-.5, 11.85, .5, 11.97]), y + 2.25, y + CEIL, 'inner')
    prism(larect([-.45, 12.75, .45, 13.2]).intersection(Polygon([LA(-.32, 12.8), LA(.32, 12.8), LA(.32, 13.15), LA(-.32, 13.15)])), y + .006, y + .016, 'tactile', False)
for r in ([81.0, 80.11, 82.3, 80.4],): prism(rect('S', r), .006, .016, 'tactile', False)
prism(rect('S', [82.95, 80.11, 84.3, 80.4]), H, H + .012, 'tactile', False)

# ------------------------------------------------------------------ drawn furniture only: service counter, gates, water dispensers
counter = unary_union([box(50.08, 67.1, 50.7, 75.6), box(50.08, 67.1, 54.63, 67.75), box(54.05, 65.95, 54.63, 67.75), box(49.0, 75.0, 50.7, 75.6)])
prism(counter, H, H + .95, 'white'); prism(counter.buffer(.04, join_style=2), H + .95, H + 1.0, 'wood')
prism(box(47.2, 75.55, 48.0, 75.63), H, H + 1.0, 'wood')
for x in (50.74, 51.79, 52.84, 53.66): prism(box(x - .04, 72.0, x + .04, 72.8), H, H + 1.55, 'steel')
for fl_, q in (('1F', box(62.78, 56.38, 63.22, 56.95)), ('2F', box(62.78, 56.38, 63.22, 56.95)), ('1F', box(47.75, 63.72, 48.3, 64.22)), ('2F', box(42.86, 56.27, 43.32, 56.85)), ('1F', rect('S', [104.0, 96.75, 104.5, 97.2])), ('2F', rect('S', [104.0, 96.75, 104.5, 97.2]))):
    prism(q, LEVEL[fl_], LEVEL[fl_] + 1.35, 'steel'); c = q.centroid; prism(q.buffer(-.1, join_style=2), LEVEL[fl_] + 1.35, LEVEL[fl_] + 1.38, 'white', False)

# ------------------------------------------------------------------ splice
site = [p for p in data['prisms'] if p.get('g') == 'site'], [w_ for w_ in data['walks'] if w_.get('g') == 'site']
assert site[0] and site[1], 'interior.json carries no site entries: run scripts/build-library-interior.py first'
# The 129 paving stopped ~5 cm short of the lawn, over the terrain cut: a slit with sky in it. Close it with paving 4 mm lower.
def _inv(x, z): c, k = math.cos(LD.THETA), math.sin(LD.THETA); x, z = x - LD.T[0], z - LD.T[1]; return (c * x + k * z, -k * x + c * z)
_cover = unary_union([Polygon([_inv(*w_['t'][i + j:i + j + 2]) for j in (0, 2, 4)]).buffer(.002) for w_ in walks + site[1] for i in range(0, len(w_['t']), 6)] + [O1])
_slit = unary_union([Polygon([_inv(*q) for q in t]).buffer(.0005) for t in data['site']['cuts']]).difference(_cover).intersection(box(76, 82.5, 85, 106.2))
_slit = unary_union([g for g in parts(_slit) if g.area > .05 and g.buffer(-.15).is_empty]).buffer(.04, join_style=2).difference(O1)
walk(_slit, -.004, 'paving', '129-rim'); prism(_slit, -.6, -.006, 'trim', False)      # the lawn lies up to 7 cm lower there
data['prisms'] = prisms + site[0]; data['walks'] = walks + site[1]
data.update(rods=rods, domes=domes, toilets=toilets, elevators=elevators)
for f in data['floors']: f['outline'] = wring(list(R.OUT[f['key']].exterior.simplify(.01).coords)[:-1])
whole = max(parts(unary_union([O1, O2]).buffer(.01)), key=lambda p: p.area); data['outline'] = wring(list(whole.exterior.simplify(.01).coords)[:-1])
data['source']['basis'] = '使用者2026-11-25提供之一層、二層平面圖（圖面1F＝遊戲B1、圖面2F＝遊戲1F，無其他樓層）；2026-12-24重讀：牆、門、窗、樓梯、廁所、電梯位置以圖面為準（scripts/library_rooms.py）；層高4.5m為使用者確認之預設；窗台高度、欄杆樣式、材質為模型近似。'
(B / 'interior.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
print('library rooms:', len(prisms), 'prisms', len(walks), 'walks', len(rods), 'rods', len(toilets), 'toilet blocks;', {k: len(doors_of(k, walls_final[k])) for k in walls_final}, 'doors', round((B / 'interior.json').stat().st_size / 1e6, 2), 'MB')

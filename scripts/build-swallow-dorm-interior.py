"""燕窩 (OSM 444912221): walkable B1–7F, roofs and site from the user's floor plans
(buildings/swallow-dorm/source/dormitory-escape-plans.pdf pages 5–8) -> buildings/swallow-dorm/interior.json.

Coordinates are written in pixels of page 6 (2–6F, 200 dpi) because every number was read off that sheet; the other
sheets were brought onto it (page 5 x1.286, page 7 x1.02, page 8 separately in x and y: it is printed squashed).
The building is mirror-symmetric about x = 985 except for the centre. Three blocks share one room module:
 C centre block   (s, t) = page x, y - 311     W wings (s, t) = page x, y - 478
 E end blocks     turned 30 degrees about (305, 622), t runs from the north facade to the south one
and in all of them t = 0 facade, 98 / 126 corridor walls, 224 facade.
Storey heights are NOT on the drawings: B1 4.5 m and 3.3 m above are estimates (README).
Needs shapely >= 2.1, numpy, scipy and triangle.  Run: python scripts/build-swallow-dorm-interior.py, then build-building-catalog.py.
"""
import json, math, subprocess
from pathlib import Path
import numpy as np
from shapely import constrained_delaunay_triangles
from shapely.geometry import Polygon, LineString, Point, MultiPolygon, box as sbox
from shapely.ops import unary_union

root = Path(__file__).resolve().parents[1]
folder = root / 'buildings/swallow-dorm'
building = json.loads((folder / 'building.json').read_text())
place = building['geometry']['drawingPlacement']
K = place['metresPerPixel']; PX, PY = place['pivotPx']; ANG = math.radians(place['rotationDeg']); TX, TZ = place['translation']
CA, SA = math.cos(ANG), math.sin(ANG); C30, S30 = math.cos(math.radians(30)), .5
H1, H = 4.5, 3.3; SLAB = .2
LEVELS = {'B1': 0, '1F': H1, **{f'{n}F': H1 + H * (n - 1) for n in range(2, 8)}}
ROOF = H1 + H * 7; TERRACE = .6   # wing roofs: four risers above the 7F stair corridor (page 7)

def px(x, y): return ((x - PX) * K, (y - PY) * K)
def world(u, v): return (CA * u - SA * v + TX, SA * u + CA * v + TZ)
def at(bl, s, t, m=1):
    x, y = {'C': (s, 311 + t), 'W': (s, 478 + t), 'P': (s, t), 'E': (305 + s * C30 + t * S30, 622 - s * S30 + t * C30)}[bl]
    return px(x if m == 1 else 2 * PX - x, y)
def poly(bl, pts, m=1): return Polygon([at(bl, s, t, m) for s, t in pts])
def rect(bl, s0, t0, s1, t1, m=1): return poly(bl, [(s0, t0), (s1, t0), (s1, t1), (s0, t1)], m)
def parts(g):
    if g.is_empty: return []
    return [p for p in (g.geoms if hasattr(g, 'geoms') else [g]) if p.geom_type == 'Polygon' and p.area > 1e-4]
def tris(g):
    out = []
    for p in parts(g):
        for t in constrained_delaunay_triangles(p).geoms: out.append(list(t.exterior.coords)[:3])
    return out
def rnd(p): return [round(p[0], 3), round(p[1], 3)]
def wring(ring): return [rnd(world(*p)) for p in list(ring.coords)[:-1]]

OPENING = {'door': (0, 2.1), 'open': (0, 2.45), 'gap': (0, 2.95), 'win': (.9, 2.4), 'high': (1.6, 2.4), 'full': (.12, 2.6), 'glassdoor': (0, 2.45)}   # sill, head
class Group:
    indoor = None      # rooms and corridors of the storey: their side of an outside wall is painted
    """One storey (or several identical ones): prisms, walking surfaces and labels, heights relative to the storey."""
    def __init__(self, key, levels, h): self.key, self.levels, self.h, self.prisms, self.walks, self.labels = key, levels, h, [], [], []
    def solid(self, g, y0, y1, m='inner', block=True, inside=False):
        for p in parts(g):
            r = {'p': [wring(p.exterior)] + [wring(h) for h in p.interiors], 'y0': round(y0, 3), 'y1': round(y1, 3), 'm': m}
            if p.interiors or len(p.exterior.coords) > 14: r['f'] = [c for t in tris(p) for q in t for c in rnd(world(*q))]   # ready-made caps: ear clipping fails on touching rings
            if block: r['b'] = 1
            if inside: r['i'] = 1
            self.prisms.append(r)
    def walk(self, g, y, m=None, k=None, inside=False):
        t = [c for tri in tris(g) for p in tri for c in rnd(world(*p))]
        if not t: return
        w = {'t': t, 'y': round(y, 3)}
        if m: w['m'] = m
        if k: w['k'] = k
        if inside: w['i'] = 1
        self.walks.append(w)
    def label(self, n, uv): self.labels.append({'n': n, 'at': rnd(world(*uv)), 'y': 2.35})
    def wall(self, a, b, ops=(), th=.15, m='inner', y0=0, y1=None, ext=False, cap=True):
        """Wall along a-b (drawing metres). ops: (d0, d1, kind[, swing]) measured from a; kinds door, open, win, high, full, glassdoor."""
        y1 = self.h - SLAB if y1 is None else y1
        if ext: m = 'outer' if m == 'inner' else m; th = max(th, .2); y0 = y0 - SLAB if y0 == 0 else y0
        L = math.dist(a, b); e = ((b[0] - a[0]) / L, (b[1] - a[1]) / L); n = (-e[1], e[0]); ins = not ext
        def q(d0, d1, o0, o1): return Polygon([(a[0] + e[0] * d + n[0] * o, a[1] + e[1] * d + n[1] * o) for d, o in ((d0, o0), (d1, o0), (d1, o1), (d0, o1))])
        w = th / 2; ce = w - (.01 if ext else .04); pos = -ce if cap else 0; end = L + ce if cap else L
        if ext and self.indoor is not None:       # paint on the inner face of an outside wall
            gaps = [q(o[0], o[1], -1, 1) for o in ops]; o = w + .012
            for e0, e1 in ((-ce - .012, -ce + .002), (L + ce - .002, L + ce + .012)):      # and on a free end
                if cap: self.solid(q(e0, e1, -o, o).intersection(self.indoor), y0, y1, 'inner', block=False, inside=True)
            for lo, hi in ((-o, -w + .002), (w - .002, o)):
                strip = q(-w, L + w, lo, hi).intersection(self.indoor)
                if strip.area < .004: continue
                self.solid(strip.difference(unary_union(gaps)) if gaps else strip, y0, y1, 'inner', block=False, inside=True)
                for op_, gap in zip(ops, gaps):
                    s0, h0 = OPENING[op_[2]]; part = strip.intersection(gap)
                    if s0: self.solid(part, y0, s0, 'inner', block=False, inside=True)
                    if y1 > h0 + .01: self.solid(part, h0, y1, 'inner', block=False, inside=True)
        for op in sorted(ops):
            d0, d1, kind = op[:3]
            j = .003 if ext else 0         # outside pieces overlap a little, or light shows through the joints
            if d0 > pos: self.solid(q(pos - j, d0, -w, w), y0, y1, m, inside=ins)
            sill, head = OPENING[kind]
            floor = max(y0, 0) if y0 >= 0 else 0
            if ext or sill: self.solid(q(d0 - j, d1 + j, -w, w), y0, floor + sill, m, inside=ins) if floor + sill > y0 + .001 and sill else (self.solid(q(d0, d1, -w, w), y0, -.03, m, block=False) if y0 < -.03 else None)
            if y1 > floor + head + .01: self.solid(q(d0 - j, d1 + j, -w, w), floor + head, y1, m, inside=ins)
            if kind in ('win', 'high', 'full'):
                self.solid(q(d0, d1, -.02, .02), floor + sill, floor + head, 'glass')
                f = .045
                for y in ((floor + sill, floor + sill + .06), (floor + head - .06, floor + head)): self.solid(q(d0, d1, -f, f), *y, 'frame', block=False)
                k = max(1, round((d1 - d0) / 1.0))
                for i in range(k + 1):
                    c = d0 + .03 + (d1 - d0 - .06) * i / k; self.solid(q(c - .03, c + .03, -f, f), floor + sill + .06, floor + head - .06, 'frame', block=False)
            elif kind == 'door':
                for c in (d0, d1 - .05): self.solid(q(c, c + .05, -w - .02, w + .02), floor, floor + head, 'wood', block=False, inside=True)
                self.solid(q(d0, d1, -w - .02, w + .02), floor + head - .05, floor + head + .04, 'wood', block=False, inside=True)
                swing = op[3] if len(op) > 3 else 0    # open leaf standing at right angles inside the room
                if swing:
                    o = sorted((swing * (w + .02), swing * (w + .02 + d1 - d0 - .1))); self.solid(q(d0 + .05, d0 + .09, *o), floor + .02, floor + head - .05, 'wood', block=False, inside=True)
            elif kind == 'glassdoor':     # both leaves standing open, a glazed transom above
                for c, s in ((d0, 1), (d1 - .05, -1)): self.solid(q(c, c + .05, w, w + (d1 - d0) / 2 - .05), floor + .02, floor + 2.3, 'glass', block=False)
                for c in (d0, d1 - .06): self.solid(q(c, c + .06, -w, w), floor, floor + head, 'frame', block=False)
            pos = d1
        if end > pos: self.solid(q(pos, end, -w, w), y0, y1, m, inside=ins)
        if ext and self.key not in ('B1',):      # floor band on the facade, hidden in the slab indoors
            band = q(-w - .03, L + w + .03, -w - .04, w + .04); self.solid(band.difference(self.indoor) if self.indoor is not None else band, y0 + .005, y0 + SLAB - .01, 'trim', block=False)

def lin(G, bl, m, axis, c, lo, hi, ops=(), **kw):
    """Axis-parallel wall of a block: axis 's' runs along s at t=c, 't' along t at s=c. ops in block pixels."""
    a, b = ((lo, c), (hi, c)) if axis == 's' else ((c, lo), (c, hi))
    o = []
    for op in ops:
        o.append(((op[0] - lo) * K, (op[1] - lo) * K, op[2]) + ((op[3] * m,) if len(op) > 3 else ()))
    G.wall(at(bl, *a, m), at(bl, *b, m), o, **kw)

ED = .92 / K   # clear door width in px
def d(c, swing=0, w=ED): return (c - w / 2, c + w / 2, 'door', swing)
def win(c, w=1.7 / K, kind='win'): return (c - w / 2, c + w / 2, kind)

# ---------------------------------------------------------------- outlines (page px)
def footprints(kind):
    """Floor polygons: indoor rooms per half + centre, and open yards / balconies."""
    halves, yards = [], []
    for m in (1, -1):
        halves += [rect('E', -284, 34, -170, 98, m), rect('E', -170, 0, 3, 98, m), rect('E', -284, 98, 3, 126, m), rect('E', -225, 126, 3, 224, m), rect('E', -284, 126, -225, 197, m)]
        halves += [rect('W', 309, 0, 386, 98, m), rect('W', 386, 34, 500, 98, m), rect('W', 500, 0, 668, 98, m), rect('W', 309, 98, 720, 126, m), rect('W', 438, 126, 720, 224, m), junction(m)]
        halves += [rect('P', 668, 408, 720, 576, m)]
        halves += [rect('C', 658, 33, 775, 97, m)]
        yards += [rect('E', -286, -19, -170, 34, m), rect('W', 386, -18, 500, 34, m), rect('P', 658, 292, 775, 344, m)]
        if kind == '1F': halves.append(bay(m))
    halves += [rect('C', 775, 0, 1195, 97), rect('C', 668, 97, 1302, 127), rect('C', 720, 127, 1251, 223)]
    return unary_union([g.buffer(.004) for g in halves]).buffer(-.004), unary_union(yards)
def junction(m=1):
    e = at('E', 3, 0, m); f = at('E', 3, 138, m)
    return Polygon([at('P', 309, 600, m), at('P', 440, 600, m), at('P', 440, 702, m), at('P', 382, 737, m), f, e, at('P', 309, 619, m)]).buffer(0)
def bay(m=1): return poly('P', [(720, 594), (768, 594), (798, 623), (798, 672), (768, 702), (720, 702)], m)

TREAD_PX = {H: 37 / 9, H1: 46.5 / 13}
def two_flight(G, bl, m, xs, ts, ground, rise, up_first):
    """Half-turn stair: first flight on side up_first from t=ts towards the landing, second one back. xs=(x0, divider, x1)."""
    n = 10 if rise == H else 14; r = rise / (2 * n); step = TREAD_PX[rise]; run = step * (n - 1)
    x0, xd, x1 = xs; sgn = -1 if ground < ts else 1       # direction of the first flight in t
    turn = ts + sgn * TREAD_PX[H] * 9
    first, second = ((xd + 1, x1), (x0, xd - 1)) if up_first == 'hi' else ((x0, xd - 1), (xd + 1, x1))
    start = turn - sgn * run
    for i in range(n - 1):
        a, b = sorted((start + sgn * step * i, start + sgn * step * (i + 1))); y = r * (i + 1)
        g = rect(bl, first[0], a, first[1], b, m); G.solid(g, max(0, y - r - .16), y, 'tread', block=False, inside=True); G.walk(g, y)
        a, b = sorted((turn - sgn * step * i, turn - sgn * step * (i + 1))); y = rise / 2 + r * (i + 1)
        g = rect(bl, second[0], a, second[1], b, m); G.solid(g, y - r - .16, y, 'tread', block=False, inside=True); G.walk(g, y)
    a, b = sorted((turn, ground)); g = rect(bl, x0, a, x1, b, m)
    G.solid(g, rise / 2 - .2, rise / 2, 'tread', block=False, inside=True); G.walk(g, rise / 2)
    a, b = sorted((turn, start)); G.solid(rect(bl, xd - 1, a, xd + 1, b, m), 0, G.h - SLAB, 'inner', inside=True)
    return start
WS = dict(xs=(341, 363, 385), ts=67, ground=1.5, up_first='hi'); ES = dict(xs=(-282, -254.5, -227), ts=134, ground=195.5, up_first='lo')
def stair_hole(which, m, below):
    s = WS if which == 'W' else ES; sgn = -1 if s['ground'] < s['ts'] else 1; x0, xd, x1 = s['xs']
    main = rect(which, x0, min(s['ts'], s['ground']), x1, max(s['ts'], s['ground']), m)
    if below == H1:
        end = s['ts'] + sgn * TREAD_PX[H] * 9 - sgn * TREAD_PX[H1] * 13; side = (x0, xd - 1) if s['up_first'] == 'hi' else (xd + 1, x1)
        main = main.union(rect(which, side[0], min(s['ts'], end), side[1], max(s['ts'], end), m))
    return main
C_HOLE = rect('C', 890, 11, 937, 76); C_SHAFT = rect('C', 910, 33, 937, 54)
def centre_stair(G):
    r = H / 22; y = 0
    def step(g, y): G.solid(g, max(0, y - r - .16), y, 'tread', block=False, inside=True); G.walk(g, y)
    for i in range(7): y += r; step(rect('C', 937 - 27 / 7 * (i + 1), 54, 937 - 27 / 7 * i, 76), y)
    y += r; step(rect('C', 890, 54, 910, 76), y)
    for i in range(5): y += r; step(rect('C', 890, 54 - 21 / 5 * (i + 1), 910, 54 - 21 / 5 * i), y)
    y += r; step(rect('C', 890, 11, 910, 33), y)
    for i in range(7): y += r; step(rect('C', 910 + 27 / 7 * i, 11, 910 + 27 / 7 * (i + 1), 33), y)

LIFT = (8, 29, 43, 92); CARS_E = [(37, 60), (61, 84)]; DEPTH_E = (14, 41)     # end-block px: core, cars along t, car depth in s
CARS_C = [(14.5, 38.5), (40.5, 64.5)]; DEPTH_C = (995.2, 1022)
WALL = .16; HEAD = 2.25
def lift_core(G, kind, m=1):
    if kind == 'E':
        core = unary_union([rect('E', 3, 0, 8.5, 98, m), rect('E', *LIFT, m), poly('P', [(309, 604), (347, 604), (358.5, 626.2), (327, 642), (305.5, 622), (309, 619)], m), rect('E', 3, 91, 43, 98, m)]).buffer(0)
        shafts = unary_union([rect('E', DEPTH_E[0], a, DEPTH_E[1], b, m) for a, b in CARS_E])
        doors = [rect('E', DEPTH_E[1] - 2, (a + b) / 2 - 6.5, 47, (a + b) / 2 + 6.5, m) for a, b in CARS_E]
        core = core.difference(rect('E', DEPTH_E[1] + WALL / K, 20, 60, 98, m))
    else:
        core = rect('C', DEPTH_C[0] - WALL / K, 0, 1027, 96.5)
        shafts = unary_union([rect('C', DEPTH_C[0], a, DEPTH_C[1], b) for a, b in CARS_C])
        doors = [rect('C', 990, (a + b) / 2 - 6.5, DEPTH_C[0] + 2, (a + b) / 2 + 6.5) for a, b in CARS_C]
    g = core.difference(shafts.buffer(.002, join_style=2)); openings = unary_union(doors)     # overlapping cuts leave no zero-width spikes
    G.solid(g.difference(openings), 0, G.h - SLAB, 'inner', inside=True)
    G.solid(g.intersection(openings), HEAD, G.h - SLAB, 'inner', inside=True)

# ---------------------------------------------------------------- 1F and 2F–6F
FAC = [-137.5, -82.5, -27.5]; FACS = [-192, *FAC]; WROOM = [472, 528, 584.5, 640.5]
DOOR_W = {209: 528, 211: 584, 213: 639, 208: 472, 210: 528, 212: 584, 214: 639}
def toilets(G, bl, m, x0, x1, xm, y0, doors, balcony, west_window, xduct):
    """Toilet pair beside a drying yard: window wall with a door, divider, duct, parapet of the yard."""
    c = lambda f: x0 + (xduct - x0) * f
    lin(G, bl, m, 's', y0, x0, x1, [win(c(.2), 1.5 / K, 'high'), d(c(.42), -1), win(c(.7), 1.5 / K, 'high')], ext=True)
    lin(G, bl, m, 't', xm, y0, y0 + 38)
    G.solid(rect(bl, xduct, balcony, x1, y0, m), -SLAB, G.h - SLAB, 'outer')
    if G.key != '1F':
        lin(G, bl, m, 's', balcony, x0, xduct, ext=True, y1=1.1); lin(G, bl, m, 't', x0, balcony, y0, ext=True, y1=1.1)
        G.solid(rect(bl, x0, balcony, xduct, balcony + 1, m), 1.1, 1.16, 'trim')
        for x in (x0, x0 + (xduct - x0) / 2): G.solid(rect(bl, x - 1.4, balcony - 1.4, x + 3, balcony + 3, m), 1.1, G.h - SLAB, 'outer')
def bath(G, bl, m, x0, x1, side):
    """1F room with its own bathroom beside the corridor (page 5): box against the partition, door in its short side."""
    lo, hi = (x0, x0 + 34) if side < 0 else (x1 - 34, x1)
    lin(G, bl, m, 's', 126.5 + 30, lo, hi); x = hi if side < 0 else lo
    lin(G, bl, m, 't', x, 126.5, 156.5, [(141.5, 153.5, 'door')])

def half(G, m, kind):
    g1 = kind == '1F'; pre = '1' if g1 else '{f}'; left = m == 1
    num = (lambda a, b: pre + (a if left else b))
    # ---- end block
    lin(G, 'E', m, 's', 0, -170, 3, [win(c) for c in FAC], ext=True)
    lin(G, 'E', m, 's', 224, -225, 3, [win(c) for c in FACS], ext=True)
    lin(G, 'E', m, 't', 3, 0, 98, ext=True); lin(G, 'E', m, 't', 3, 126, 224, ext=True)
    lin(G, 'E', m, 's', 98, -284, 3, [d(-216, -1), d(-141, -1), d(-85, -1), d(-28.5, -1)])
    lin(G, 'E', m, 's', 126, -225, 3, [d(-196, 1), d(-138, 1), d(-84.5, 1), d(-28, 1)] if not g1 else [d(-214, 1), d(-121, 1), d(-101, 1), d(-7.5, 1)])
    for s in (-110, -55): lin(G, 'E', m, 't', s, 0, 98)
    lin(G, 'E', m, 't', -170, 0, 98, ext=True); 
    for s in (-165, -110, -55): lin(G, 'E', m, 't', s, 126, 224)
    lin(G, 'E', m, 't', -225, 126, 224, ext=True)
    lin(G, 'E', m, 't', -284, 34, 197, [win(66, 1.6 / K, 'high'), win(112), win(160, 1.2 / K)], ext=True)
    lin(G, 'E', m, 's', 197, -284, -225, [win(-254.5)], ext=True)
    toilets(G, 'E', m, -284, -170, -228, 34, None, -19, True, -186)
    for s, a, b in ((-137.5, '02', '40'), (-82.5, '04', '38'), (-27.5, '06', '36')): G.label(num(a, b), at('E', s, 80, m))
    for s, a, b in ((-195, '01', '41'), (-137.5, '03', '39'), (-82.5, '05', '37'), (-27.5, '07', '35')): G.label(num(a, b), at('E', s, 170, m))
    if g1:
        for x0, x1, side in ((-203, -165, 1), (-165, -132, -1), (-93, -55, 1), (-55, -20, -1)): bath(G, 'E', m, x0, x1, side)
    two_flight(G, 'E', m, rise=H, **ES)
    # ---- junction with the lift core
    lift_core(G, 'E', m)
    G.wall(at('P', 438, 702, m), at('P', 382, 737, m), [(1.2, 3.6, 'win')], ext=True); G.wall(at('P', 382, 737, m), at('E', 3, 138, m), ext=True)
    G.wall(at('P', 309, 604, m), at('P', 309, 619, m), ext=True)
    # ---- wing
    lin(G, 'W', m, 't', 309, 0, 126, [win(17, 1.0 / K), win(70, 1.2 / K), ((99.5, 124.5, 'glassdoor') if g1 and left else win(112))], ext=True)
    lin(G, 'W', m, 's', 0, 309, 386, [win(324, 1.2 / K), win(363, 1.6 / K)], ext=True)
    gate = g1 and left      # 女舍大門: no wall towards the strip, stair corner cut off (page 5)
    lin(G, 'W', m, 't', 340, 0, 80 if gate else 98); lin(G, 'W', m, 't', 386, 0, 98)
    if gate: G.wall(at('W', 340, 80), at('W', 354, 98))
    lin(G, 'W', m, 's', 0, 500, 668, [win(c) for c in WROOM[1:]], ext=True); lin(G, 'W', m, 't', 500, 0, 98, ext=True)
    lin(G, 'W', m, 't', 668, 0, 98, ext=False, th=.2)
    for s in (556, 613): lin(G, 'W', m, 't', s, 0, 98)
    lin(G, 'W', m, 's', 98, 354 if gate else 309, 720, ([] if gate else [d(329, -1)]) + [(365, 385, 'open'), d(393.5, -1), d(457, -1), d(528, -1), d(584, -1), d(639, -1), (683, 706, 'open')])
    toilets(G, 'W', m, 386, 500, 446, 34, None, -18, False, 484)
    lin(G, 'W', m, 's', 126, 438, 720, [d(472, 1), d(528, 1), d(584, 1), d(639, 1), (685, 706, 'open')])
    G.solid(rect('W', 438, 126, 445, 224, m), -SLAB, G.h - SLAB, 'inner', inside=True)
    for s in (500, 556, 613, 668): lin(G, 'W', m, 't', s, 126, 224)
    lin(G, 'W', m, 's', 224, 438, 720, [win(c) for c in WROOM] + [win(692, 1.9 / K)], ext=True)
    if g1 and left: lin(G, 'W', m, 's', 180, 445, 500, [d(482, 1)])   # 108 is split, 134 is not
    for s, a, b in ((528, '09', '33'), (584.5, '11', '31'), (640.5, '13', '29')): G.label(num(a, b), at('W', s, 78, m))
    for s, a, b in ((472, '08', '34'), (528, '10', '32'), (584.5, '12', '30'), (640.5, '14', '28')): G.label(num(a, b), at('W', s, 146, m))
    G.label('交誼廳', at('W', 693, 146, m))
    two_flight(G, 'W', m, rise=H, **WS)
    # ---- link and bay
    lin(G, 'P', m, 't', 668, 408, 478, [win(424, 1.2 / K), win(459, 1.4 / K)], ext=True)
    lin(G, 'P', m, 't', 720, 534, 604, [win(552, 1.2 / K), ((578.5, 593, 'glassdoor') if g1 else win(586, 1.0 / K))], ext=True)
    lin(G, 'C', m, 's', 127, 668, 720, [(683, 706, 'open')])
    G.solid(rect('P', 708, 438, 720, 490, m), 0, G.h - SLAB, 'inner', inside=True)
    if g1:
        G.wall(at('P', 720, 594, m), at('P', 768, 594, m), ext=True)
        ring = [(768, 594), (798, 623), (798, 672), (768, 702)]
        for a, b in zip(ring, ring[1:]):
            L = math.dist(at('P', *a), at('P', *b)); G.wall(at('P', *a, m), at('P', *b, m), [(.25, L - .25, 'full')], ext=True)
        G.wall(at('P', 768, 702, m), at('P', 720, 702, m), [(.4, 3.1, 'win')], ext=True)
    else:
        lin(G, 'P', m, 't', 720, 604, 702, ext=True)
        # south ledge with fins (drawn on 2–6F only)
        for k in range(5): x = 681 + 85 * k / 4; G.solid(rect('P', x - .8, 703, x + .8, 713, m), -SLAB, .55, 'trim')
        G.solid(rect('P', 681, 703, 766, 713, m), -SLAB, 0, 'trim'); G.solid(rect('P', 681, 711.4, 766, 713, m), 0, .5, 'trim')
        for x, y in ((722, 596), (766, 596), (722, 699), (766, 699)): G.solid(rect('P', x - 3.4, y - 3.4, x + 3.4, y + 3.4, m), 0, G.h, 'outer')

def centre(G, kind, seventh=False):
    g1 = kind == '1F'; pre = '1' if g1 else ('7' if seventh else '{f}')
    for m in (1, -1):
        toilets(G, 'C', m, 658, 775, 723, 33, None, -19, False, 760)
        lin(G, 'C', m, 't', 658, 33, 97, [win(66, 1.6 / K, 'high')], ext=True); lin(G, 'C', m, 's', 97, 658, 668, ext=True)
        lin(G, 'C', m, 't', 775, 0, 97, ext=True)
        lin(G, 'C', m, 's', 223, 720, 943 if m == 1 else 943, [win(747), win(803), win(860), win(915.5)], ext=True)
        lin(G, 'C', m, 't', 720, 127, 223, ext=True)
        for s in (775, 831, 888, 943): lin(G, 'C', m, 't', s, 127, 223)
    lin(G, 'C', 1, 's', 0, 775, 1195, [win(803.5), win(861), win(898.5, .9 / K), ((964, 990, 'glassdoor') if g1 else win(976.5, 1.5 / K)), win(1054.5), win(1110), win(1166.5)], ext=True)
    for s in (831, 887, 1027, 1082, 1138): lin(G, 'C', 1, 't', s, 0, 97, th=.2 if s in (887, 1027) else .15)
    lin(G, 'C', 1, 't', 960, 0, 97, [(67.5, 84, 'open')], th=.2)
    north = [d(713, -1), d(728.5, -1), d(802.5, -1), d(860, -1), d(919, -1, .8 / K), (962, 991, 'open')]
    north += [(1970 - b, 1970 - a, k, *r) for a, b, k, *r in (d(713, -1), d(728.5, -1), d(804, -1), d(860, -1), d(912.5, -1))]
    lin(G, 'C', 1, 's', 97, 668, 1302, north)
    south = [d(748.5, 1), d(804.5, 1), d(860, 1), d(916, 1)] if not g1 else [d(748.5, 1), d(823, 1), d(839, 1), d(934.5, 1)]
    south += [(1970 - b, 1970 - a, k, *r) for a, b, k, *r in ([d(748, 1), d(804.5, 1), d(861, 1), d(916.5, 1)] if not g1 else [d(748, 1), d(823, -1), d(839, -1), d(916.5, 1)])]
    south += [(948, 1022, 'open')] if g1 else [d(983, 1)]
    lin(G, 'C', 1, 's', 127, 720, 1250, south)
    # stair core, power room, lift
    G.solid(rect('C', 937, 0, 960, 14), 0, G.h - SLAB, 'inner', inside=True); G.solid(rect('C', 887, 1, 937, 11), 0, G.h - SLAB, 'inner', inside=True)
    lin(G, 'C', 1, 's', 77.5, 887, 940); lin(G, 'C', 1, 't', 940, 77.5, 97)
    G.solid(C_SHAFT, 0, G.h - SLAB, 'inner', inside=True)
    lift_core(G, 'C')
    if g1:      # lobby through to the garden terrace; 117 119 120 124 126 have bathrooms, 122 is split
        lin(G, 'C', 1, 's', 223, 943, 1027, [(949, 967, 'full'), (972, 998, 'glassdoor'), (1003, 1021, 'full')], ext=True)
        for m, x0, x1, side in ((1, 775, 831, -1), (1, 831, 888, 1), (1, 888, 943, -1), (-1, 775, 831, -1), (-1, 831, 888, 1)): bath(G, 'C', m, x0, x1, side)
        lin(G, 'C', -1, 's', 178, 888, 943, [d(902, 1)])
    else:
        lin(G, 'C', 1, 's', 198, 943, 1027, [win(956, 1.2 / K), (969, 1001, 'open'), win(1014, 1.2 / K)], ext=True)
        arc = [(943 + 84 * k / 16, 223 + 17 * math.sin(math.pi * k / 16)) for k in range(17)]
        for a, b in zip(arc, arc[1:]): G.wall(at('C', *a), at('C', *b), ext=True, y1=1.1)
        G.label('交誼廳' if seventh else '儲藏室', at('C', 985, 160))
    nums = [('16', '18', '21', '23', '25'), ('15', '17', '19', '20', '22', '24', '26', '27')] if not seventh else [('03', '05', '09', '11', '13'), ('01', '02', '04', '06', '08', '10', '12', '14')]
    for s, a in zip((803.5, 861, 1054.5, 1110, 1166.5), nums[0]): G.label(pre + a, at('C', s, 78))
    for s, a in zip((747, 803, 860, 915.5, 1054.5, 1110, 1167, 1223), nums[1]): G.label(pre + a, at('C', s, 172 if g1 else 147))
    if g1: G.label('男舍大門', at('C', 977, 14)); G.label('女舍大門', at('W', 320, 112))
def balcony7(): return Polygon([at('C', 943 + 84 * k / 16, 223 + 17 * math.sin(math.pi * k / 16)) for k in range(17)]).buffer(.05)

def slab(G, g, m='floor', ceiling=True, top=-.0):
    """Floor finish on a slab whose soffit is the ceiling of the storey below."""
    G.solid(g, -SLAB, -.015, 'ceiling' if ceiling else 'trim', block=False); G.walk(g, 0, m)

groups = []
CENTRE7 = unary_union([rect('C', 658, 33, 775, 97), rect('C', 658, 33, 775, 97, -1), rect('C', 775, 0, 1195, 97), rect('C', 668, 97, 1302, 127), rect('C', 720, 127, 1251, 223), rect('P', 668, 408, 720, 478), rect('P', 668, 408, 720, 478, -1)]).buffer(.004).buffer(-.004)
YARDS7 = unary_union([rect('P', 658, 292, 775, 344), rect('P', 658, 292, 775, 344, -1)])

floor1, yard1 = footprints('1F'); floorT, yardT = footprints('typ')
def holes(kind, below, end_right_b1=False):
    h = [stair_hole('W', m, below) for m in (1, -1)]
    if below == H1: h.append(stair_hole('E', -1, H1))
    else: h += [stair_hole('E', m, H) for m in (1, -1)] + [C_HOLE.difference(C_SHAFT)]
    return unary_union(h)

F1 = Group('1F', [LEVELS['1F']], H); F1.indoor = floor1
slab(F1, floor1.difference(holes('1F', H1))); slab(F1, yard1.difference(floor1), 'paving')
for m in (1, -1): half(F1, m, '1F')
centre(F1, '1F'); centre_stair(F1); groups.append(F1)

T = Group('typ', [LEVELS[f'{n}F'] for n in range(2, 7)], H)
typ = floorT.union(balcony7()); T.indoor = floorT.difference(rect('C', 943, 198, 1027, 245))
slab(T, typ.difference(holes('typ', H))); slab(T, yardT.difference(typ), 'paving')
for m in (1, -1): half(T, m, 'typ')
centre(T, 'typ'); centre_stair(T); groups.append(T)
# roof of the 1F bays (the open frame above them rises to the 7F canopy)
B2 = Group('bayroof', [LEVELS['2F']], H)
for m in (1, -1):
    b = bay(m); B2.solid(b.buffer(.15, join_style=2), -.35, .06, 'trim', block=False); B2.walk(b, .06, 'roof')
groups.append(B2)

# ---------------------------------------------------------------- 7F: centre block, stair heads and roof terraces
S = Group('7F', [LEVELS['7F']], H); S.indoor = CENTRE7.difference(rect('C', 943, 198, 1027, 245))
seven = CENTRE7.union(balcony7())
slab(S, seven.difference(C_HOLE.difference(C_SHAFT))); slab(S, YARDS7.difference(seven), 'paving')
centre(S, 'typ', True)
S.solid(rect('C', 935.6, 54, 937, 76), 0, 1.1, 'rail', inside=True)     # no flight goes up from 7F
for m in (1, -1):
    lin(S, 'P', m, 't', 668, 408, 478, [win(424, 1.2 / K), win(459, 1.4 / K)], ext=True); lin(S, 'P', m, 's', 478, 668, 720, ext=True)
    lin(S, 'C', m, 's', 127, 668, 720, [(683, 706, 'open')]); S.solid(rect('P', 708, 438, 720, 478, m), 0, H - SLAB, 'inner', inside=True)
    # wing: stair, strip and corridor of the stair head, lift machine room
    hw = stair_hole('W', m, H); head = unary_union([rect('W', 309, 0, 386, 126, m), rect('W', 386, 98, 445, 126, m)])
    slab(S, head.difference(hw))
    lin(S, 'W', m, 't', 309, 0, 126, [win(17, 1.0 / K), win(70, 1.2 / K), win(112)], ext=True); lin(S, 'W', m, 's', 0, 309, 386, [win(324, 1.2 / K), win(363, 1.6 / K)], ext=True)
    lin(S, 'W', m, 't', 386, 0, 98, ext=True); lin(S, 'W', m, 't', 340, 0, 98)
    lin(S, 'W', m, 's', 98, 309, 386, [d(329, -1), (365, 384, 'open')]); lin(S, 'W', m, 's', 98, 386, 445, ext=True); lin(S, 'W', m, 't', 445, 98, 126, ext=True)
    S.solid(rect('W', 364, 66, 385, 67.6, m), 0, 1.1, 'rail', inside=True); S.solid(rect('W', 362, 30, 364, 67, m), 0, 1.1, 'inner', inside=True)
    machine = junction(m).difference(rect('W', 424, 120, 470, 230, m)).difference(poly('P', [(445, 652), (362, 704), (360, 760), (445, 760)], m))
    S.solid(machine.buffer(-.1), -SLAB, 0, 'ceiling', block=False)
    S.solid(machine, 0, H - SLAB, 'outer')                                          # lift machine room, closed (page 7)
    n = 4; st = 5.0
    for i in range(n):                                                             # four steps up to the roof terrace
        y = TERRACE * (i + 1) / n; g = rect('W', 424, 126 + st * i, 445, 126 + st * (i + 1), m) if i < n - 1 else rect('W', 424, 126 + st * i, 445, 160, m)
        S.solid(g, -SLAB, y, 'tread', block=False); S.walk(g, y)
    lin(S, 'W', m, 't', 445, 126, 160, [(143.5, 157.5, 'gap')], ext=True, y1=H - SLAB); lin(S, 'W', m, 's', 160, 420, 445, ext=True)
    head2 = unary_union([head, rect('W', 420, 120, 445, 160, m), machine])
    # terrace of the wing
    terr = unary_union([rect('W', 445, 34, 720, 224, m), rect('W', 386, -18, 500, 98, m), rect('W', 500, 0, 668, 98, m), poly('P', [(386, 700), (445, 640), (445, 702), (438, 702), (382, 737), (376, 715)], m)]).buffer(.004).buffer(-.004)
    terr = terr.union(junction(m)).difference(head2).difference(rect('P', 658, 400, 722, 479.4, m))
    terr = max(parts(terr), key=lambda p: p.area)
    S.solid(terr, -SLAB, TERRACE - .02, 'trim', block=False); S.walk(terr, TERRACE, 'roof')
    edge = terr.exterior.buffer(.2, join_style=2).intersection(terr).difference(head2.buffer(.22, join_style=2)).difference(rect('P', 655, 400, 720, 480.5, m))
    S.solid(edge, TERRACE, TERRACE + 1.1, 'outer')
    skirt = terr.buffer(.1, join_style=2).difference(terr).difference(unary_union([head2, seven]).buffer(.05)); S.solid(skirt, -SLAB, TERRACE + 1.1, 'outer')
    # end block roof, stair head and the covered drying shed over the toilets
    er = unary_union([rect('E', -284, 34, 3, 126, m), rect('E', -170, 0, 3, 98, m), rect('E', -286, -19, -170, 34, m), rect('E', -225, 126, 3, 224, m), rect('E', -284, 126, -225, 197, m)]).buffer(.004).buffer(-.004)
    S.solid(er.difference(stair_hole('E', m, H)), -SLAB, -.015, 'ceiling', block=False)
    sh = rect('E', -284, 98, -225, 197, m); S.walk(sh.difference(stair_hole('E', m, H)), 0, 'floor'); S.walk(er.difference(sh), 0, 'roof')
    lin(S, 'E', m, 's', 98, -284, -219, ext=True); lin(S, 'E', m, 't', -225, 98, 224, [(105, 122, 'open')], ext=True); lin(S, 'E', m, 't', -284, 98, 197, [win(112), win(160, 1.2 / K)], ext=True); lin(S, 'E', m, 's', 197, -284, -225, [win(-254.5)], ext=True)
    x0, xd, x1 = ES['xs']; S.solid(rect('E', x0, 133.4, xd - 1, 135, m), 0, 1.1, 'rail', inside=True); S.solid(rect('E', xd - 1, 134, xd + 1, 171, m), 0, 1.1, 'inner', inside=True)
    lin(S, 'E', m, 's', -19, -286, -170, ext=True); lin(S, 'E', m, 't', -284, -19, 34, ext=True); S.solid(rect('E', -186, -19, -170, 34, m), 0, H - SLAB, 'outer')
    for s in (-283, -228): S.solid(rect('E', s - 3, 31, s + 3, 37, m), 0, H - SLAB, 'outer')
    par = [((-284, 37), (-284, 98)), ((-170, 0), (3, 0)), ((3, 0), (3, 224)), ((-225, 224), (3, 224))]
    for a, b in par: S.wall(at('E', *a, m), at('E', *b, m), ext=True, y1=1.1)
    # canopies: shed, stair heads, bay frame
    for g in (rect('E', -292, -27, -162, 42, m), rect('E', -292, 90, -217, 205, m), rect('P', 700, 585, 797, 712, m)): S.solid(g, H - SLAB, H, 'trim', block=False)
    for x, y in ((722, 596), (766, 596), (722, 699), (766, 699)): S.solid(rect('P', x - 3.4, y - 3.4, x + 3.4, y + 3.4, m), 0, H - SLAB, 'outer')
    for a, b in (((722, 596), (766, 596)), ((766, 596), (766, 699)), ((722, 699), (766, 699))): S.wall(at('P', *a, m), at('P', *b, m), y0=H - .75, y1=H - SLAB, m='outer', th=.3, cap=False)
    S.solid(head2.buffer(.25, join_style=2), H - SLAB, H, 'roof', block=False)
    S.label('頂樓平台', at('W', 584, 112, m)); S.labels[-1]['y'] = 2.35 + TERRACE; S.label('頂樓平台', at('E', -110, 112, m))
groups.append(S)

R = Group('roof', [ROOF], H)
rf = unary_union([seven, YARDS7])
R.solid(rf, -SLAB, 0, 'ceiling', block=False); R.walk(rf, 0.01, 'roof')
ring = rf.buffer(.1, join_style=2); R.solid(ring.difference(rf.buffer(-.12, join_style=2)), -SLAB, .9, 'outer'); R.solid(ring.buffer(.04, join_style=2).difference(ring), -.25, .02, 'trim', block=False)
core = rect('C', 887, 0, 1027, 97); R.solid(core, 0, 2.4, 'outer'); R.solid(core.buffer(.2, join_style=2), 2.4, 2.55, 'trim', block=False)
groups.append(R)

# ---------------------------------------------------------------- B1 (page 8)
B = Group('B1', [0], H1)
DINE = 782
b1 = []
for m in (1, -1):
    b1 += [rect('W', 386, 0, 614, 98, m), rect('W', 463, 98, DINE, 224, m), rect('W', 614, 0, 727, 98, m), rect('P', 727, 563, DINE, 580, m), rect('W', 309, 0, 386, 98, m), rect('W', 309, 98, 463, 126, m), junction(m), rect('C', 727, 0, 985, 223, m),
           rect('E', -284, 0, 3, 197, m), rect('E', -225, 197, 3, 224, m)]
base1 = unary_union([g.buffer(.004) for g in b1]).buffer(-.004); B.indoor = base1
B.walk(base1, 0, 'floor'); B.solid(base1, -.3, -.02, 'trim', block=False)
for m in (1, -1):
    # dining hall 餐廳
    lin(B, 'W', m, 's', 0, 309, 727, ext=True); lin(B, 'P', m, 't', 727, 478, 563, ext=True); lin(B, 'P', m, 's', 563, 727, DINE, ext=True)
    lin(B, 'P', m, 't', DINE, 563, 702, [(568, 594, 'full'), (601, 627, 'glassdoor'), (634, 660, 'full'), (668, 694, 'full')], ext=True)
    lin(B, 'P', m, 's', 702, 438, DINE, [win(c, 2.6 / K, 'full') for c in (492, 545, 598, 651, 704, 757)], ext=True)
    lin(B, 'P', m, 't', 614, 478, 529); lin(B, 'P', m, 't', 659, 478, 529); lin(B, 'P', m, 's', 529, 614, 727, [d(648, -1), d(676, -1)]); lin(B, 'P', m, 't', 659, 529, 563, [(538, 556, 'open')]); lin(B, 'P', m, 's', 563, 659, 727, [(684, 706, 'open')])
    B.label('廁所', at('P', 636, 505, m)); B.label('廁所', at('P', 692, 505, m)); B.label('餐廳', at('P', 600, 620, m))
    # kitchen side: stair, goods lift (closed), double door
    lin(B, 'W', m, 't', 463, 0, 126, [(103, 124, 'open')]); B.solid(rect('W', 438, 126, 463, 224, m), 0, H1 - SLAB, 'inner', inside=True)
    lin(B, 'W', m, 't', 386, 0, 98); lin(B, 'W', m, 't', 340, 0, 98); lin(B, 'W', m, 's', 98, 309, 463, [(365, 384, 'open'), (428, 446, 'open')]); B.solid(rect('W', 407, 15, 455, 72, m), 0, H1 - SLAB, 'inner', inside=True)
    lin(B, 'W', m, 't', 309, 0, 141, ext=True); two_flight(B, 'W', m, rise=H1, **WS); lift_core(B, 'E', m)
    L = math.dist(at('P', 438, 702), at('P', 382, 737)); B.wall(at('P', 438, 702, m), at('P', 382, 737, m), [(L / 2 - .95, L / 2 + .95, 'glassdoor')], ext=True); B.wall(at('P', 382, 737, m), at('E', 3, 138, m), ext=True)
    # end block
    for a, b in (((-284, 0), (3, 0)), ((-284, 0), (-284, 197)), ((-284, 197), (-225, 197)), ((-225, 197), (-225, 224)), ((3, 0), (3, 98)), ((3, 126), (3, 224))): B.wall(at('E', *a, m), at('E', *b, m), ext=True)
    lin(B, 'E', m, 's', 224, -225, 3, [(-222, -209, 'glassdoor')] if m == -1 else [], ext=True)
    lin(B, 'E', m, 't', 3, 98, 126, [(102, 122, 'open')], th=.2)
for a, b, ops in (((-284, 89), (-90, 89), []), ((-90, 0), (-90, 224), [(5.0, 6.0, 'door', 1), (7.6, 9.2, 'open')]), ((-90, 161), (3, 161), [(.7, 1.62, 'door', 1)])): B.wall(at('E', *a), at('E', *b), ops)
B.label('機房', at('E', -190, 45)); B.label('機房', at('E', -190, 150)); B.label('機房', at('E', -45, 195))
for a, b, ops in (((-260, 0), (-260, 85), []), ((-260, 85), (-204, 85), [(1.2, 2.12, 'door', -1)]), ((-204, 0), (-204, 224), [(7.2, 8.8, 'open')])): B.wall(at('E', *a, -1), at('E', *b, -1), ops)
two_flight(B, 'E', -1, rise=H1, **ES)
# K書中心, lobby, toilets, machine rooms
lin(B, 'C', 1, 's', 0, 727, 1243, ext=True)
for m in (1, -1):
    lin(B, 'C', m, 't', 727, 0, 223, ext=True); lin(B, 'C', m, 's', 223, 727, 945, [win(835, 1.6 / K, 'full'), win(780, 1.6 / K, 'full'), win(890, 1.6 / K, 'full')], ext=True)
    lin(B, 'C', m, 't', 945, 94, 223, [(101, 127, 'glassdoor')], th=.2); B.label('K書中心', at('C', 830, 150, m))
lin(B, 'C', 1, 't', 890, 0, 94); lin(B, 'C', 1, 's', 94, 890, 960); lin(B, 'C', 1, 't', 960, 0, 94, [d(80, 1)]); lift_core(B, 'C')
lin(B, 'C', 1, 's', 166, 945, 1025, [(949, 967, 'full'), (972, 998, 'glassdoor'), (1003, 1021, 'full')], th=.2)
groups.insert(0, B)

# ---------------------------------------------------------------- garden terrace 花圃看台 over the B1 court
court = unary_union([poly('P', [(DINE, 534), (985, 534), (985, 714), (806, 714), (800, 708), (DINE, 702)]), poly('P', [(DINE, 534), (985, 534), (985, 714), (806, 714), (800, 708), (DINE, 702)], -1)]).buffer(.004).buffer(-.004)
under = unary_union([rect('P', 720, 534, 985, 595), rect('P', 720, 534, 985, 595, -1), rect('P', 768, 590, 985, 714), rect('P', 768, 590, 985, 714, -1)])
deck = unary_union([court, under]).intersection(under.union(court)).difference(floor1).buffer(.004).buffer(-.004)
deck = max(parts(deck), key=lambda p: p.area)
D = Group('deck', [LEVELS['1F']], H)
spirals = [at('P', 837, 727, m) for m in (1, -1)]
deck = deck.difference(unary_union([Point(c).buffer(1.78) for c in spirals]))      # the terrace edge curves round the spiral stairs
D.solid(deck, -.25, -.02, 'ceiling', block=False); D.walk(deck, 0, 'paving')
gate = unary_union([Polygon([(c[0] - .62, c[1] - 2.6), (c[0] + .62, c[1] - 2.6), (c[0] + .62, c[1]), (c[0] - .62, c[1])]) for c in spirals])
free = deck.exterior.buffer(.12, join_style=2).intersection(deck).difference(floor1.buffer(.3, join_style=2)).difference(gate)
free = free.difference(rect('P', 700, 520, 790, 596)).difference(rect('P', 700, 520, 790, 596, -1))
D.solid(free, 0, .95, 'outer'); D.solid(free.buffer(.03, join_style=2), .95, 1.05, 'trim')
# raised bed with four skylights, from the 2023 orthophoto (positions approximate)
bed = Polygon([(-9, -3.2), (3.2, -3.2), (3.2, .4), (1.4, 2.0), (-7.2, 2.0), (-9, .4)])
inner = bed.buffer(-.25, join_style=2); sky = [sbox(x - .8, -2.7, x + .8, -1.1) for x in (-7.2, -2.9, 1.4)] + [sbox(5.4, -3.0, 7.0, -1.4)]
D.solid(bed.difference(inner), 0, .5, 'planter'); D.solid(inner.difference(unary_union(sky).buffer(.1)), 0, .42, 'soil')
small = sbox(5.2, .1, 7.2, 1.7); D.solid(small.difference(small.buffer(-.2, join_style=2)), 0, .5, 'planter'); D.solid(small.buffer(-.2, join_style=2), 0, .42, 'soil')
for m in (1, -1):   # 花圃 against the centre block (page 5)
    g = rect('P', 790, 536, 930, 548, m); D.solid(g.difference(g.buffer(-.18, join_style=2)), 0, .5, 'planter'); D.solid(g.buffer(-.18, join_style=2), 0, .42, 'soil')
for g in sky:
    D.solid(g.difference(g.buffer(-.1, join_style=2)), 0, .75, 'trim'); D.solid(g.buffer(-.1, join_style=2), .72, .78, 'glass')
plants = [{'at': rnd(world(x, y)), 'y': LEVELS['1F'] + .42, 'r': r} for x, y, r in ((-8.4, -.2, .5), (-6.4, .9, .6), (-5.0, -2.2, .55), (-4.6, .8, .5), (-2.6, .9, .65), (-.8, -2.0, .55), (-.5, .9, .5), (1.2, .9, .6), (2.6, -.3, .5), (2.7, -2.4, .4), (6.2, .9, .6))]
plants += [{'at': rnd(world(*at('P', x, 542, m))), 'y': LEVELS['1F'] + .42, 'r': .38} for m in (1, -1) for x in (800, 818, 836, 854, 872, 890, 908, 922)]
groups.append(D)
# court below: paving, columns, two long oval planters, spiral stairs
G0 = Group('court', [0], H1)
courtyard = unary_union([deck, *[g for m in (1, -1) for g in (bay(m), rect('P', 445, 702, 985, 742, m), poly('P', [(376, 737), (438, 700), (447, 700), (447, 742), (425, 742), (398, 757)], m))]]).union(unary_union([Point(c).buffer(2.4) for c in spirals])).buffer(.004).buffer(-.004).difference(base1)
courtyard = unary_union([p for p in parts(courtyard) if p.area > 5]).difference(unary_union([rect('E', -290, -20, 3, 224, m) for m in (1, -1)]))
G0.walk(courtyard, 0, 'paving'); G0.solid(courtyard, -.4, -.02, 'trim', block=False)
for m in (1, -1):
    for x, y in ((812, 706), (875, 706), (940, 706), (812, 600), (875, 600), (940, 600)): G0.solid(rect('P', x - 3.4, y - 3.4, x + 3.4, y + 3.4, m), 0, H1 - .25, 'column')
    o = LineString([at('P', 937.5, 630, m), at('P', 937.5, 700, m)]).buffer(1.25); G0.solid(o.difference(o.buffer(-.2)), 0, .5, 'planter'); G0.solid(o.buffer(-.2), 0, .42, 'soil')
    plants += [{'at': rnd(world(*at('P', 937.5, y, m))), 'y': .42, 'r': .5} for y in (632, 655, 678, 699)]
SP_R, SP_N, TURN = 1.6, 27, 540
def spiral(c, m):
    a0 = 90; r = H1 / SP_N; dth = TURN / (SP_N - 1) * -m
    pt = lambda a, q: (c[0] + q * math.cos(math.radians(a)), c[1] + q * math.sin(math.radians(a)))
    for i in range(SP_N - 1):
        a, b = a0 + dth * i, a0 + dth * (i + 1); y = r * (i + 1); mid = (a + b) / 2
        g = Polygon([pt(a, .12), pt(a, SP_R), pt(mid, SP_R), pt(b, SP_R), pt(b, .12)]).buffer(0)
        G0.solid(g, y - .1, y, 'steel', block=False); G0.walk(g, y)
        if 1 <= i < SP_N - 2: G0.solid(Polygon([pt(a, SP_R), pt(a, SP_R + .05), pt(mid, SP_R + .05), pt(b, SP_R + .05), pt(b, SP_R), pt(mid, SP_R)]).buffer(0), y - .1, y + 1.0, 'rail')
    G0.solid(Point(c).buffer(.12, 6), 0, H1 + 1.0, 'steel')
    # bridge from the last tread to the terrace edge
    g = sbox(c[0] - .62, c[1] - 2.3, c[0] + .62, c[1] - .35).difference(deck); G0.solid(g, H1 - .2, H1 - .02, 'steel', block=False); G0.walk(g, H1, 'paving')
    for s in (-1, 1): e = sorted((c[0] + s * .62, c[0] + s * .68)); G0.solid(sbox(e[0], c[1] - 2.3, e[1], c[1] - 1.45).difference(deck), H1 - .1, H1 + 1.0, 'rail')
for c, m in zip(spirals, (1, -1)): spiral(c, m)
groups.append(G0)

# foundation under every 1F part without a basement
found = unary_union([floor1, yard1]).difference(base1.buffer(.12, join_style=2)).difference(unary_union([deck, bay(1), bay(-1)]).buffer(.15))
FD = Group('foundation', [0], H1); FD.solid(found.buffer(.1, join_style=2).difference(base1.buffer(.02)), -1.5, H1 - SLAB, 'outer')
groups.append(FD)

# ---------------------------------------------------------------- ground: north bank up to 環手星月大道 (S11), two stepped entrances
# The terrain pad sits at B1 level all round; behind the building the real ground has to meet the 1F doors. Inside `bank`
# the terrain is cut and replaced by a smooth (harmonic) surface: 1F level at the north walls, B1 level at the south walls
# and the court, sloping along the two gable ends, the unchanged rendered terrain at
# its outer edge, stair slope beside the entrance steps. Roads, sidewalks and elevation data are not touched.
import triangle as tri_mesh
from scipy.sparse import lil_matrix
from scipy.sparse.linalg import spsolve
def heights(points):
    q = json.dumps({'ground': {str(i): p for i, p in enumerate(points)}})
    out = json.loads(subprocess.run(['node', str(root / 'scripts/library-heights.mjs'), '-'], input=q, capture_output=True, text=True, check=True).stdout)
    return [out[str(i)] for i in range(len(points))]
grid = json.loads((root / 'data/elevation.json').read_text()); GX, GZ = grid['west'], grid['north']
inv = lambda x, z: (CA * (x - TX) + SA * (z - TZ), -SA * (x - TX) + CA * (z - TZ))
ci = range(int((0 - GX) // 4), int((200 - GX) // 4) + 1); ri = range(int((-520 - GZ) // 4), int((-400 - GZ) // 4) + 1)
nodes = [(GX + 4 * c, GZ + 4 * r) for c in ci for r in ri]; sampled = heights(nodes)
MESH = {n: h[0] for n, h in zip(((c, r) for c in ci for r in ri), sampled)}
BASE = json.loads(subprocess.run(['node', '--input-type=module', '-e', "import fs from 'node:fs';import {createTerrain} from './terrain.js';const read=p=>JSON.parse(fs.readFileSync(p)),c=read('data/campus.json');const t=createTerrain(read('data/elevation.json'),[...c.places,...c.buildings,...c.water,...c.courts],{levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection});console.log(t.platformHeight([...c.places,...c.buildings].find(b=>b.osm===444912221)))"], cwd=root, capture_output=True, text=True, check=True).stdout)
def terrain(u, v):   # same triangles as the rendered terrain, relative to B1
    x, z = world(u, v); gx, gz = (x - GX) / 4, (z - GZ) / 4; c, r = int(gx // 1), int(gz // 1); a, b = gx - c, gz - r; m = MESH
    return (m[c, r] * (1 - a - b) + m[c + 1, r] * a + m[c, r + 1] * b if a + b <= 1 else m[c + 1, r] * (1 - b) + m[c, r + 1] * (1 - a) + m[c + 1, r + 1] * (a + b - 1)) - BASE
plans = json.loads(subprocess.run(['node', '--input-type=module', '-e', "import {motorPavementPlan as m} from './data/motor-pavement-plan.js';import {sidewalkPlan as s} from './data/sidewalk-plan.js';console.log(JSON.stringify([m.regions,[...s.regions,...s.footprints.map(f=>[f]),...s.roadsidePlanters.map(f=>[f])]]))"], cwd=root, capture_output=True, text=True, check=True).stdout)
window = Polygon([(-95, -60), (95, -60), (95, 45), (-95, 45)]); taken = []
for region in [r for g in plans for r in g]:
    xs = [p[0] for p in region[0]]; zs = [p[1] for p in region[0]]
    if max(xs) < 0 or min(xs) > 200 or max(zs) < -520 or min(zs) > -400: continue
    taken.append(Polygon([inv(*p) for p in region[0]], [[inv(*p) for p in h] for h in region[1:]]).buffer(0).intersection(window))
# the open-air theatre and north stand of the 操場 (scripts/build-stadium.py, run first) end the bank on this side
taken = unary_union([*taken, Polygon([inv(*p) for p in json.loads((root / 'facilities/stadium/site.json').read_text())['site']['ring']]).buffer(0).intersection(window)])
solidground = unary_union([floor1, yard1, base1]).buffer(.1, join_style=2)
F1Y = LEVELS['1F'] - .02
N = Group('site', [0], H1)
def entrance(origin, direction, width, flat, name):
    """Level forecourt from a door, then straight steps up to the existing ground 1.5 m short of the road."""
    L = math.hypot(*direction); ex, ey = direction[0] / L, direction[1] / L; nx, ny = -ey, ex; w = width / 2
    pt = lambda a, o: (origin[0] + ex * a + nx * o, origin[1] + ey * a + ny * o)
    road = taken.buffer(1.2); end = 1.0
    while end < 30 and not LineString([pt(0, 0), pt(end, 0)]).buffer(w, cap_style='flat').intersects(road): end += .1
    top = min(terrain(*pt(end, o)) for o in (-w, 0, w)); n = max(1, round((top - F1Y) / .16)); r = (top - F1Y) / n; tread = min(.36, (end - flat) / max(1, n - 1)); s0 = end - tread * (n - 1)
    quad = lambda a, b, o0=-w, o1=w: Polygon([pt(a, o0), pt(b, o0), pt(b, o1), pt(a, o1)])
    court = quad(-.6, s0); g = court.difference(floor1); N.solid(g, F1Y - .5, F1Y - .01, 'trim', block=False); N.walk(g, F1Y + .01, 'paving')
    for i in range(n - 1):
        y = F1Y + r * (i + 1); a, b = s0 + tread * i, s0 + tread * (i + 1)
        N.solid(quad(a, b), y - .45, y, 'tread', block=False); N.walk(quad(a, b), y)
        for o in ((-w, -w + .3), (w - .3, w)): N.solid(quad(a, b, *o), y - .45, y + .5, 'planter')
    print(name, 'steps', n, 'rise', round(r, 3), 'tread', round(tread, 3), 'length', round(end, 1), 'top', round(top, 2))
    def profile(p):
        a = (p[0] - origin[0]) * ex + (p[1] - origin[1]) * ey
        return F1Y if a <= s0 else min(top, F1Y + (a - s0) / tread * r + r * .5)
    return unary_union([court, quad(s0 - .01, end)]).difference(solidground), profile
strips = [entrance((-.6, -23.9), (0, -1), 5.0, 2.2, 'north door'), entrance((-49.3, -3.6), (-.72, -.69), 3.4, 3.0, 'west door')]
mask = Polygon([at('E', -284, 110), at('E', -420, 110), (-95, -45), (0, -60), (95, -45), at('E', -420, 110, -1), at('E', -284, 110, -1), at('E', -150, 110, -1), at('P', 420, 590, -1), at('P', 700, 590, -1), at('P', 985, 480), at('P', 700, 590), at('P', 420, 590), at('E', -150, 110)])
paths = unary_union([LineString([inv(*q) for q in r['line']]).buffer(r['width'] / 2 + 1.2) for r in json.loads((root / 'data/campus.json').read_text())['roads'] if any(0 < q[0] < 200 and -520 < q[1] < -390 for q in r['line'])])
# the west end block's yard almost touches the pavement: there the bank runs right up to the pavement edge
corner = Point(at('E', -284, -10)).buffer(5); pavement = taken
taken = unary_union([taken.buffer(1.2).difference(corner), taken.buffer(.01), paths.difference(corner)]); solidground = unary_union([solidground, courtyard]).buffer(.001).buffer(-.001)
bank = solidground.buffer(13).difference(solidground).difference(taken).difference(unary_union([s for s, _ in strips]))
bank = unary_union([p for p in parts(bank.buffer(-.15, join_style=2).buffer(.15, join_style=2)) if p.area > 8 or corner.intersects(p)]).simplify(.03)
bank = bank.difference(solidground).difference(unary_union([s for s, _ in strips]))
def conform(p, q):   # extra points where an edge crosses the triangles of the terrain mesh, and at most 1.2 m apart
    (x0, z0), (x1, z1) = world(*p), world(*q); ts = {0.0}
    for f0, f1, g in ((x0, x1, GX), (z0, z1, GZ), (x0 + z0, x1 + z1, GX + GZ)):
        if abs(f1 - f0) < 1e-9: continue
        lo, hi = sorted((f0, f1)); k = math.ceil((lo - g) / 4)
        while g + 4 * k < hi: ts.add((g + 4 * k - f0) / (f1 - f0)); k += 1
    ts = sorted(t for t in ts if 0 <= t < 1); out = []; L = math.dist(p, q)
    for a, b in zip(ts, ts[1:] + [1]):
        k = max(1, math.ceil((b - a) * L / 1.2)); out += [a + (b - a) * i / k for i in range(k)]
    return [(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t) for t in out]
free_wall = unary_union([LineString([at('E', -284, 6, m), at('E', -284, 187, m)]).buffer(.35) for m in (1, -1)])
bank_tris = 0
for piece in parts(bank):
    verts, segs, holes_ = [], [], []
    for ring in [piece.exterior, *piece.interiors]:
        pts = list(ring.coords)[:-1]; dense = [q for a, b in zip(pts, pts[1:] + pts[:1]) for q in conform(a, b)]; dense = [q for i, q in enumerate(dense) if math.dist(q, dense[i - 1]) > 1e-4]
        k = len(verts); verts += dense; segs += [(k + i, k + (i + 1) % len(dense)) for i in range(len(dense))]
    for h in piece.interiors: holes_.append(Polygon(h).representative_point().coords[0])
    opts = {'vertices': np.array(verts), 'segments': np.array(segs)}
    if holes_: opts['holes'] = np.array(holes_)
    m = tri_mesh.triangulate(opts, 'pYq25a1.6'); V, T3 = m['vertices'], m['triangles']; fixed = {}
    for i, q in enumerate(V):
        if not m['vertex_markers'][i][0]: continue
        pq = Point(q)
        on = next((f for g, f in strips if g.distance(pq) < .05), None)
        if on: fixed[i] = on(q)
        elif solidground.distance(pq) < .05:
            if not free_wall.contains(pq): fixed[i] = F1Y if mask.contains(pq) else -.02
        else: fixed[i] = terrain(*q)
    A = lil_matrix((len(V), len(V))); b_ = np.zeros(len(V))
    for t in T3:
        for k in range(3):
            i, j, o = t[k], t[(k + 1) % 3], t[(k + 2) % 3]; e1, e2 = V[i] - V[o], V[j] - V[o]; w = float(e1 @ e2) / abs(e1[0] * e2[1] - e1[1] * e2[0]) / 2
            A[i, i] += w; A[j, j] += w; A[i, j] -= w; A[j, i] -= w
    L_ = A.copy()
    while True:
        A = L_.copy(); b_[:] = 0
        for i, h in fixed.items(): A.rows[i] = [i]; A.data[i] = [1.0]; b_[i] = h
        h = spsolve(A.tocsr(), b_)
        # gable walls: where the ground outside is lower than B1 the bank may not sink below the building's underside
        low = [i for i in range(len(V)) if i not in fixed and h[i] < -.02 and m['vertex_markers'][i][0] and solidground.distance(Point(V[i])) < .05]
        if not low: break
        fixed.update((i, -.02) for i in low)
    flat, yv = [], []
    for t in T3:
        for i in t: flat += rnd(world(*V[i])); yv.append(round(float(h[i]), 3))
    N.walks.append({'t': flat, 'y': 0, 'yv': yv, 'm': 'grass', 'k': 'bank'}); bank_tris += len(T3)
groups.append(N)
rim = solidground.difference(unary_union([floor1, yard1, courtyard])).intersection(mask)      # 10 cm between the slab edge and the bank
N.solid(rim, F1Y - .5, F1Y - .005, 'outer', block=False)
wedge = unary_union([p for p in parts(solidground.buffer(1.6).intersection(corner).difference(unary_union([solidground, bank, pavement])))])
wedge = wedge.buffer(.25, join_style=2).difference(unary_union([floor1, yard1, bank]))      # level strip up to the kerb, running on below it
N.solid(wedge, F1Y - .6, F1Y - .004, 'trim', block=False); N.walk(wedge.difference(pavement), F1Y + .001, 'paving')
band = pavement.intersection(solidground.buffer(1.9)).intersection(corner.buffer(1)).difference(solidground)     # the pavement is 0.2-0.9 m higher here: a low wall carries its edge
for k in range(-14, 26):
    for c in parts(band.intersection(rect('E', -330, k * 6, -200, k * 6 + 6.05))):
        N.solid(c, F1Y - .6, min(terrain(*q) for q in c.exterior.coords) + .06, 'outer', block=False)
cover = unary_union([wedge.difference(pavement), solidground, courtyard, deck, bank, *[s for s, _ in strips]]).buffer(.01).buffer(-.01)
outer_cut = unary_union([Polygon(p.exterior) for p in parts(cover)])
# render-only underlay along the outer edge: seen at a flat angle no sky shows between the bank and the terrain
under = []
for p in parts(outer_cut):
    L = p.exterior.length; n = max(3, round(L / .6)); pts = [p.exterior.interpolate(L * i / n).coords[0] for i in range(n)]
    for a, b in zip(pts, pts[1:] + pts[:1]):
        mid = Point((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        if solidground.distance(mid) < .3 or math.dist(a, b) < 1e-3: continue
        e = ((b[0] - a[0]) / math.dist(a, b), (b[1] - a[1]) / math.dist(a, b)); nn = (e[1], -e[0])
        if p.contains(Point(mid.x + nn[0] * .05, mid.y + nn[1] * .05)): nn = (-nn[0], -nn[1])
        q = [(c[0] + nn[0] * o, c[1] + nn[1] * o) for c, o in ((a, -.12), (b, -.12), (b, .3), (a, .3))]; h = [terrain(*c) - .07 for c in q]
        for t in ((0, 1, 2), (0, 2, 3)): under.append((t, q, h))
N.walks.append({'t': [v for t, q, h in under for i in t for v in rnd(world(*q[i]))], 'y': 0, 'yv': [round(h[i], 3) for t, q, h in under for i in t], 'm': 'under', 'r': 1})
# the bank keeps its exact edge, so the cut follows it vertex by vertex
site = {'cuts': [[rnd(world(*p)) for p in t] for t in tris(cover)], 'plantCuts': [wring(p.simplify(.2).exterior) for p in parts(outer_cut)]}
print('bank triangles', bank_tris, 'cuts', len(site['cuts']), 'area', round(bank.area))

# ---------------------------------------------------------------- lifts (three banks), each in its own frame with the doors on its x0 face
def lift_frame(a, b, u0, v0):   # local (x, y) -> drawing (u, v) = [a -b; b a](x, y) + (u0, v0) -> world
    wa, wb = CA * a - SA * b, SA * a + CA * b; tx, tz = world(u0, v0); return {'a': wa, 'b': wb, 'tx': tx, 'tz': tz}
ou, ov = px(305, 622)
def cars(bank, shafts):
    return [{'id': f'{bank}{i + 1}', 'bank': bank, 'face': 'x0', 'shaft': [round(v, 3) for v in s], 'opening': [round(s[0] - WALL, 3), round((s[1] + s[3]) / 2 - 6.5 * K, 3), round(s[0], 3), round((s[1] + s[3]) / 2 + 6.5 * K, 3)]} for i, s in enumerate(shafts)]
e = [(-DEPTH_E[1] * K, a * K, -DEPTH_E[0] * K, b * K) for a, b in CARS_E]
lifts = [
 {'id': 'C', 'transform': lift_frame(1, 0, 0, 0), 'labels': ['B1', *[f'{n}F' for n in range(1, 8)]], 'elevators': cars('中棟電梯', [(at('C', DEPTH_C[0], a)[0], at('C', 0, a)[1], at('C', DEPTH_C[1], b)[0], at('C', 0, b)[1]) for a, b in CARS_C])},
 {'id': 'A', 'transform': lift_frame(-C30, S30, ou, ov), 'labels': ['B1', *[f'{n}F' for n in range(1, 7)]], 'elevators': cars('A棟電梯', [(s[0], -s[3], s[2], -s[1]) for s in e])},
 {'id': 'C2', 'transform': lift_frame(C30, S30, -ou, ov), 'labels': ['B1', *[f'{n}F' for n in range(1, 7)]], 'elevators': cars('C棟電梯', e)}]
outline = max(parts(unary_union([floor1, base1.buffer(.01)])), key=lambda p: p.area)
data = {'key': 'swallow-dorm', 'osm': building['geometry']['osm'], 'source': 'buildings/swallow-dorm/source/dormitory-escape-plans.pdf p5–8 (user floor plans); storey heights estimated',
 'floorHeight': H, 'slab': SLAB, 'floors': [{'key': k, 'label': k, 'level': round(v, 3)} for k, v in LEVELS.items()],
 'transform': {'a': CA, 'b': SA, 'tx': TX, 'tz': TZ}, 'outline': wring(outline.simplify(.02).exterior),
 'groups': [{'key': g.key, 'levels': [round(l, 3) for l in g.levels], 'prisms': g.prisms, 'walks': g.walks, 'labels': g.labels} for g in groups],
 'lifts': lifts, 'plants': plants, 'site': site}
(folder / 'interior.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n')
print('prisms', {g.key: len(g.prisms) for g in groups}, 'bytes', (folder / 'interior.json').stat().st_size)

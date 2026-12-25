"""操場 and its surroundings (user 2026-12-24): track, field, west / north stands, reviewing stand, the open-air theatre in
the north-west corner, the round plaza in the south, east stair and the banks round them -> facilities/stadium/site.json.

Plan measurements are read from the NLSC 2023 orthophoto (WMTS PHOTO2 z20) in the PHOTO FRAME: origin world (147, -325),
turned 13.3 deg so the straights run along y (x east, y south, metres; about +-0.3 m). Heights are NOT in any source: row
rises, wall, roof and stair heights are model values (README). Everything is one height field cut out of the terrain; its
outer edge follows the unchanged terrain triangles, so roads, sidewalks and data/elevation.json are not touched.
Rerun after any terrain / road change nearby, then scripts/build-swallow-dorm-interior.py (its bank stops at our edge).
Needs shapely >= 2.1, numpy, scipy, triangle.
"""
import json, math, subprocess
from pathlib import Path
import numpy as np, triangle as tri_mesh
from shapely import set_precision, STRtree
from shapely.geometry import Polygon, LineString, Point
from shapely.ops import unary_union, nearest_points, polygonize
from scipy.sparse import lil_matrix
from scipy.sparse.linalg import spsolve
root = Path(__file__).resolve().parents[1]
ANG, OX, OZ = math.radians(13.3), 147.0, -325.0
CA, SA = math.cos(ANG), math.sin(ANG)
world = lambda x, y: (OX + x * CA + y * SA, OZ - x * SA + y * CA)
local = lambda X, Z: ((X - OX) * CA - (Z - OZ) * SA, (X - OX) * SA + (Z - OZ) * CA)
G = json.loads(subprocess.run(['node', str(root / 'scripts/sample-stadium-ground.mjs')], capture_output=True, text=True, check=True).stdout)
FIELD = G['field']
def terrain(x, y):   # rendered terrain triangles, relative to the field
    X, Z = world(x, y); gx, gz = (X - G['west']) / 4, (Z - G['north']) / 4; c, r = int(gx // 1), int(gz // 1); a, b = gx - c, gz - r
    m = lambda i, j: G['heights'][(r + j) * G['columns'] + c + i]
    return (m(0, 0) * (1 - a - b) + m(1, 0) * a + m(0, 1) * b if a + b <= 1 else m(1, 0) * (1 - b) + m(0, 1) * (1 - a) + m(1, 1) * (a + b - 1)) - FIELD
parts = lambda g: [] if g.is_empty else [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and p.area > 1e-4]
rect = lambda x0, y0, x1, y1: Polygon([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])
def spline(pts, n=6):
    out = []
    for i in range(len(pts) - 1):
        p0, p1, p2, p3 = pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(len(pts) - 1, i + 2)]
        for k in range(n):
            t = k / n
            out.append(tuple(.5 * (2 * p1[d] + (p2[d] - p0[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t * t + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * t ** 3) for d in (0, 1)))
    return out + [pts[-1]]
def sector(c, r0, r1, a0, a1, step=4):   # degrees, 0 = east, 90 = south
    # Every arc round one centre lies on the same regular polygon, so neighbouring rows, aisles and floors share their edges exactly.
    k = lambda a: math.cos(math.radians(step / 2)) / math.cos(math.radians(a % step - step / 2))
    A = [a0] + [step * i for i in range(math.floor(a0 / step) + 1, math.ceil(a1 / step)) if step * i - a0 > 1e-6 and a1 - step * i > 1e-6] + [a1]
    at = lambda a, r: (c[0] + r * k(a) * math.cos(math.radians(a)), c[1] + r * k(a) * math.sin(math.radians(a)))
    return Polygon([at(a, r1) for a in A] + ([at(a, r0) for a in reversed(A)] if r0 else [] if a1 - a0 > 359 else [c])).buffer(0)

# ---------------------------------------------------------------- regions, first one wins: (polygon, height(x, y), material, kind)
R, EDGE = [], {}      # EDGE: smooth slope beside a flight, so the bank does not follow the single steps
def add(poly, h, m, kind='floor'): R.append((poly, h if callable(h) else (lambda x, y, h=h: h), m, kind))
RISE = .42
def rows(front, n, pitch, base, normal=None, aisles=(), rise=RISE):
    """Seat rows stepping back from `front` (polyline, uphill on the side of `normal`): seat edge strip + foot space, aisles with half steps."""
    P = np.array(front, float); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; N = np.stack([T[:, 1], -T[:, 0]], 1)
    if N[len(N) // 2] @ np.array(normal) < 0: N = -N
    at = lambda d: [tuple(q) for q in P + N * d]; strip = lambda a, b: Polygon(at(a) + at(b)[::-1]).buffer(0)
    for i in range(n):
        h = base + rise * (i + 1); s = strip(i * pitch, (i + 1) * pitch)
        for a in aisles:
            g = s.intersection(a); add(g.intersection(strip(i * pitch, (i + .5) * pitch)), h - rise / 2, 'step', 'stand'); add(g, h, 'step', 'stand')
        add(strip(i * pitch, i * pitch + .5), h, 'seat', 'stand'); add(s, h, 'tread', 'stand')
    return strip(0, n * pitch), at(n * pitch)

# West stand: lower tier 6 rows, cross aisle, upper tier 5 rows, walkway on top; the south end is lower (4 rows only).
X0, YN, PAV0, PAV1 = -53.2, -80.4, -14.7, 5.2
xa = lambda y, w=.6: rect(-61.3, y - w, X0 + .01, y + w); xb = lambda y, w=.6: rect(-67.35, y - w, -61.29, y + w)
LOW, MID, TOP = 1.1, 6 * RISE, 12 * RISE
lowtier = [(-58.6, 1.2), (-37.2, 1.2), (PAV0 - .6, 1.2), (PAV1 + .6, 1.2), (28.4, 1.2), (51.1, 1.2), (63.4, 1.2)]
def west(y0, y1, upper, n=6, walk=True):
    ai = [xa(y) for y, _ in lowtier if y0 - .1 < y < y1 + .1]; rows([(X0, y0), (X0, y1)], n, LOW, 0, (-1, 0), ai)
    if not walk: return
    add(rect(-61.3, y0, X0 - n * LOW, y1), MID, 'concrete', 'stand')
    if upper:
        rows([(-61.3, y0), (-61.3, y1)], 5, 1.2, MID, (-1, 0), [xb(y) for y, _ in lowtier if y0 - .1 < y < y1 + .1])
        add(rect(-69.3, y0, -67.3, y1), TOP, 'concrete', 'stand')
# Open-air theatre: floor, 6 rows round the west side, walkway, ramp down to the field, two small seat blocks beside the ramp.
TH, TF = (-58.2, -103.7), .8
ramp0, ramp1 = [(-47.5, -86.4), (-39.5, -95.2)], [(-51.7, -90.4), (-43.0, -99.3)]     # field line, theatre line
u = np.array(ramp0[1]) - np.array(ramp0[0]); L = np.linalg.norm(u); u /= L; back = np.array([u[1], -u[0]]); back = back if back[0] < 0 else -back
rd = 5.9
def ramph(x, y): return max(0., min(TF, ((x - ramp0[0][0]) * back[0] + (y - ramp0[0][1]) * back[1]) / rd * TF))
q = lambda s, d: tuple(np.array(ramp0[0]) + u * s + back * d)
add(Polygon([q(0, 0), q(L, 0), q(L, rd), q(0, rd)]), ramph, 'concrete')
for s0, s1, side in ((-7.9, 0, -1), (L, L + 7.0, 1)):
    rows([q(s0, 0), q(s0 + (s1 - s0) / 2, 0), q(s1, 0)], 5, 1.2, 0, back)
YS = lambda y: y
west(YN, PAV0, True); west(PAV1, 22.4, True); west(22.4, 51.7, False); west(51.7, 75.2, False, 4, False)
SEAT = (100, 318); TR, TW = 13.3, 1.0
for i in range(6):
    h = TF + RISE * (i + 1); r = TR + TW * i
    for a in (SEAT[0] + 3, 172, 236, SEAT[1] - 3):
        w = math.degrees(.6 / r); add(sector(TH, r, r + TW / 2, a - w, a + w), h - RISE / 2, 'step', 'stand'); add(sector(TH, r, r + TW, a - w, a + w), h, 'step', 'stand')
    add(sector(TH, r, r + .45, *SEAT), h, 'seat', 'stand'); add(sector(TH, r, r + TW, *SEAT), h, 'tread', 'stand')
add(sector(TH, TR + 6 * TW, TR + 6 * TW + 1.6, *SEAT), TF + 6 * RISE, 'concrete', 'stand')
add(unary_union([sector(TH, 0, TR, 0, 360), Polygon([ramp1[0], ramp1[1], q(L, rd + 5), q(0, rd + 5)])]), TF, 'court')
# North stand: 5 rows following the bend.
NF = spline([(-34.2, -100.1), (-27, -100.1), (-20, -100.1), (-5, -100.2), (6, -99.7), (15, -97.4), (23, -93.5), (30, -88.4), (36, -82.8), (41, -76.6)])
nline = LineString(NF)
def cross(x):   # aisle across the rows at photo x
    k = min(range(1, len(NF) - 1), key=lambda i: abs(NF[i][0] - x)); a, b = np.array(NF[k - 1]), np.array(NF[k + 1]); t = (b - a) / np.linalg.norm(b - a); n = np.array([t[1], -t[0]]); p = np.array(NF[k])
    return Polygon([tuple(p + t * s + n * d) for s, d in ((-.6, -.2), (.6, -.2), (.6, 7), (-.6, 7))])
nstand, nback = rows(NF, 5, 1.25, 0, (0, -1), [cross(x) for x in (-33.4, -13.3, 6.5, 23.5, 40)])
# Reviewing stand (roofed, middle of the west stand): platform level with the cross aisle, upper platform level with the walkway, rooms behind.
add(rect(-61.3, PAV0, -54.6, PAV1), MID, 'concrete', 'stand'); add(rect(-54.6, PAV0, X0, PAV1), 0, 'teal'); add(rect(-69.3, PAV0, -61.3, PAV1), TOP, 'concrete', 'stand')
add(rect(-75, PAV0, -69.3, PAV1), TOP, 'concrete', 'stand')
# South plaza: round court with three rows, stairs up to the field (north-east) and down towards the road corner (south-west).
PL, PH, PR = (-52.3, 97.9), -4.5, 15.2
a0, a1 = np.array((-42.6, 79.6)), np.array((-35.0, 86.0)); e = (a1 - a0) / np.linalg.norm(a1 - a0); down = np.array([-e[1], e[0]]); W1 = np.linalg.norm(a1 - a0)
def flight(o, along, dirn, width, h0, h1, tread=.3, name=''):
    n = max(1, round(abs(h1 - h0) / .16)); r = (h1 - h0) / n
    slope = lambda x, y: h0 + max(0, min(n, ((x - o[0]) * dirn[0] + (y - o[1]) * dirn[1]) / tread + .5)) * r
    for i in range(n - 1):
        p = [o + along * s + dirn * d for s, d in ((0, tread * i), (width, tread * i), (width, tread * (i + 1)), (0, tread * (i + 1)))]
        add(Polygon([tuple(v) for v in p]), h0 + r * (i + 1), 'step', 'stair'); EDGE[id(R[-1][1])] = slope
    print(name, 'stairs', n, 'x', round(abs(r), 3)); return tread * (n - 1)
flight(a0, e, down, W1, 0, PH, name='plaza - field')
sw = np.array([math.cos(math.radians(140)), math.sin(math.radians(140))]); al = np.array([-sw[1], sw[0]]); so = np.array(PL) + sw * (PR + 3.4) - al * 3.5
# iterate: the flight ends on the present ground
swend = -6.8
for _ in range(4): swend = terrain(*(so + sw * ((PH - swend) / .16 * .32 + .5) + al * 3.5)) + .02
swl = flight(so, al, sw, 7.0, PH, swend, .32, 'plaza - road corner')
add(Polygon([tuple(np.array(PL) + sw * (PR - 1) + al * -3.5), tuple(so), tuple(so + al * 7), tuple(np.array(PL) + sw * (PR - 1) + al * 3.5)]), PH, 'court')
for (g0, g1) in ((-34, 125), (155, 298)):
    for i in range(3): add(sector(PL, PR + 1.15 * i, PR + 1.15 * i + 1.15, g0, g1), PH + RISE * (i + 1), 'seat' if i < 2 else 'concrete', 'stand')
add(sector(PL, 0, PR, 0, 360), PH, 'court')
# East stair from the apron down to the road, with a landing.
ex, ey0, ey1 = 58.2, -8.6, -3.2; eend = -4.
for _ in range(4): eend = terrain(ex + (-eend) / .16 * .3 + .4, -6) + .02
el = flight(np.array([ex, ey0]), np.array([0, 1.]), np.array([1., 0]), ey1 - ey0, 0, eend, .3, 'east')

# Field level
C, RI, HS, BAND = (-.9, -5.1), 36.5, 42.2, 9.76
oval = lambda r: LineString([(C[0], C[1] - HS), (C[0], C[1] + HS)]).buffer(r, 40)
apron = Polygon([(X0, YN), (-47.5, -86.4), (-39.5, -95.2)] + NF + spline([(41, -76.6), (45.2, -68.5), (47.6, -61), (49.4, -53), (49.6, -48.2)], 4) + [(57, -48.2), (57, -30), (54.4, -30), (54.4, -10), (ex, -10), (ex, 1), (57.6, 30), (51.5, 31)]
    + spline([(50, 40), (48.6, 50), (45, 59.5), (39, 68.5), (31, 77), (22, 83.8), (12, 88.6), (0, 91.2), (-12, 92), (-22, 91.4), (-29.6, 90.4)], 5) + [tuple(a1), tuple(a0), (-47.6, 75.2), (X0, 75.2)]).buffer(0)
inner = oval(RI).intersection(apron); turf = inner.intersection(rect(-60, -54.6, 60, 44.4))
flat = [(turf, 'turf'), (inner, 'dust'), (rect(-47.3, -78, -37.4, 68), 'track'), (oval(RI + BAND), 'track'), (Point(C[0], C[1] - HS - 5.1).buffer(RI + BAND, 64), 'track2'),
        (rect(49.6, -30, 53.6, 30), 'track'), (rect(47, -41, 57, -30), 'sand'), (rect(45, -48.2, 57, -41), 'teal'), (rect(X0 - .1, 3.4, -47.3, 28.5), 'green'), (rect(X0 - .1, -90, -47.3, 76), 'teal'),
        (nline.buffer(2.4).intersection(rect(8, -100.4, 34, -84)), 'green'), (apron, 'pink')]
for g, m in flat: add(g.intersection(apron), 0, m)

# ---------------------------------------------------------------- site outline: structures + bank, clear of roads, sidewalks and 燕窩
hull = unary_union([g for g, *_ in R]).buffer(.02)
near = lambda ring: min(p[0] for p in ring) < 260 and max(p[0] for p in ring) > 10 and min(p[1] for p in ring) < -150 and max(p[1] for p in ring) > -460
polys = lambda rs: unary_union([Polygon([local(*p) for p in r[0]], [[local(*p) for p in h] for h in r[1:]]).buffer(0) for r in rs if near(r[0])])
roads, walks = polys(G['roads']), polys(G['walks'])
dorm = json.loads((root / 'buildings/swallow-dorm/interior.json').read_text()); solid = [Polygon([local(*p) for p in dorm['outline']])]
for g in dorm['groups']:
    if g['key'] in ('court', 'site'):
        for w in g['walks']:
            if w.get('k') != 'bank' and w.get('m') == 'paving': t = w['t']; solid += [Polygon([local(t[o + 2 * j], t[o + 2 * j + 1]) for j in range(3)]).buffer(.01) for o in range(0, len(t), 6)]
solid = unary_union(solid)
campus = json.loads((root / 'data/campus.json').read_text())
paths = unary_union([LineString([local(*p) for p in r['line']]).buffer(r['width'] / 2) for r in campus['roads'] if r['osm'] in (492887727, 492887729)])
forecourt = Polygon([(-75.05, -14.7), (-79, -15.5), (-84, -19), (-86.5, -27), (-95, -27), (-95, 4), (-84, 7), (-80, 4.5), (-75.05, 5.2)])   # asphalt behind the reviewing stand
swcorner = Polygon([tuple(so + sw * swl), tuple(so + sw * swl + al * 7), (-78, 114), (-90, 119), (-90, 127), (-76, 121)]).convex_hull
landing = rect(ex + el - .01, ey0 - .5, ex + el + 14, ey1 + .5)
doors = unary_union([forecourt, swcorner, landing])      # paved right up to the kerb
keep = unary_union([roads, walks, paths])
wide = hull.buffer(18).difference(hull.buffer(0).symmetric_difference(hull)).difference(keep.buffer(1.2).difference(doors)).difference(keep.buffer(.06)).difference(solid.buffer(5.2))
wide = max(parts(wide.buffer(-2.2, join_style=2).buffer(2.2, join_style=2).union(doors.difference(keep.buffer(.06)).intersection(hull.buffer(18)))), key=lambda p: p.area)
site = max(parts(set_precision(Polygon(wide.exterior).simplify(.04), .001)), key=lambda p: p.area)
print('site', round(site.area), 'm2; structures outside', round(hull.difference(site).area, 1))
taken = Polygon(); regions = []
for g, h, m, k in R:
    g = set_precision(g.intersection(site).difference(taken), .001)
    g = unary_union([p for p in parts(g) if p.area > .02])
    if g.is_empty: continue
    regions.append((g, h, m, k)); taken = unary_union([taken, g])
taken = taken.buffer(.012).buffer(-.012)
rest_ = parts(set_precision(site.difference(taken), .001)); grass = unary_union([p for p in rest_ if p.area > .5])
for p in rest_:      # slivers between structures: closed at the level of the lowest neighbour
    if p.area > .5: continue
    i = min((k for k in range(len(regions)) if regions[k][0].distance(p) < .02), key=lambda k: regions[k][1](*p.representative_point().coords[0]), default=None)
    if i is not None: regions.append((p, regions[i][1], regions[i][2], regions[i][3]))

edge = site.exterior; hulls = [g for g, *_ in regions]; tree = STRtree(hulls)
def region_at(p, tol=.0):
    P = Point(p); best = None
    for i in tree.query(P.buffer(.03)):
        if hulls[i].distance(P) <= tol: best = i if best is None else min(best, i)
    return best
SLOPE = .62
def rim_wave():      # the retaining wall round the theatre: its top follows a smoothed ground line instead of every nearby bend of the site edge
    A = np.radians(np.arange(0, 360, 4)); r = TR + 6 * TW + 1.6; h0 = TF + 6 * RISE; raw = []
    for a in A:
        P = Point(TH[0] + r * math.cos(a), TH[1] + r * math.sin(a)); s = edge.interpolate(edge.project(P)); d = s.distance(P); e_ = terrain(s.x, s.y); raw.append(e_ if d < .02 else max(h0, e_ - SLOPE * d) if e_ > h0 else min(h0, e_ + SLOPE * d))
    k = np.exp(-.5 * (np.minimum(np.arange(90), 90 - np.arange(90)) * 4 / 16) ** 2); k /= k.sum()
    return np.real(np.fft.ifft(np.fft.fft(raw) * np.fft.fft(k))), r
WAVE = None
def contact(p, i):
    """Ground height where the bank touches structure i: level with it when the bank can reach the site edge at SLOPE, else a wall is left."""
    P = Point(p); s = edge.interpolate(edge.project(P)); d = s.distance(P); e_ = terrain(s.x, s.y); h = EDGE.get(id(regions[i][1]), regions[i][1])(*p)
    if d < .02: return e_
    global WAVE
    WAVE = WAVE or rim_wave(); q_ = (p[0] - TH[0], p[1] - TH[1]); far = abs(math.hypot(*q_) - WAVE[1])
    if far < .06 and abs(h - TF - 6 * RISE) < .01:
        a = math.degrees(math.atan2(q_[1], q_[0])) % 360 / 4; k = int(a) % 90; v = WAVE[0][k] * (1 - a % 1) + WAVE[0][(k + 1) % 90] * (a % 1); w = min(1, d / 1.5)
        return v * w + e_ * (1 - w)
    return min(h - .03, e_ + SLOPE * d) if e_ < h else max(h - .03, e_ - SLOPE * d)
def touch(v, o):     # the same choice of structure as the bank mesh makes at its boundary points
    j = region_at(v, .02); return contact(v, o if j is None else j)
def conform(p, q_, step=1.2):   # extra points where an edge crosses the triangles of the terrain mesh
    (x0, z0), (x1, z1) = world(*p), world(*q_); ts = {0.0}; gx, gz = G['west'], G['north']
    for f0, f1, g in ((x0, x1, gx), (z0, z1, gz), (x0 + z0, x1 + z1, gx + gz)):
        if abs(f1 - f0) < 1e-9: continue
        lo, hi = sorted((f0, f1)); k = math.ceil((lo - g) / 4)
        while g + 4 * k < hi: ts.add((g + 4 * k - f0) / (f1 - f0)); k += 1
    ts = sorted(t for t in ts if 0 <= t < 1); out = []; L_ = math.dist(p, q_)
    for a, b in zip(ts, ts[1:] + [1]): k = max(1, math.ceil((b - a) * L_ / step)); out += [a + (b - a) * i / k for i in range(k)]
    return [(p[0] + (q_[0] - p[0]) * t, p[1] + (q_[1] - p[1]) * t) for t in out]
surf, faces, rails, walls = {}, {}, [], []
def put(store, m, pts):
    store.setdefault(m, []).extend(round(v, 3) for x, y, h in pts for X, Z in [world(x, y)] for v in (X, h, Z))
def mesh(poly, opts='p', dense=None):
    verts, segs, holes = [], [], []
    for ring in [poly.exterior, *poly.interiors]:
        pts = list(ring.coords)[:-1]
        if dense: pts = [q_ for a, b in zip(pts, pts[1:] + pts[:1]) for q_ in dense(a, b)]
        pts = [q_ for i, q_ in enumerate(pts) if math.dist(q_, pts[i - 1]) > 2e-4]; k = len(verts); verts += pts; segs += [(k + i, k + (i + 1) % len(pts)) for i in range(len(pts))]
    for h in poly.interiors: holes.append(Polygon(h).representative_point().coords[0])
    o = {'vertices': np.array(verts), 'segments': np.array(segs)}
    if holes: o['holes'] = np.array(holes)
    m = tri_mesh.triangulate(o, opts); return m['vertices'], m['triangles'], m.get('vertex_markers')
for g, h, m, k in regions:
    for p in parts(g):
        V, T, _ = mesh(p)
        for t in T: put(surf, m, [(*V[i], h(*V[i])) for i in t])
# ---------------------------------------------------------------- bank: harmonic between the site edge and the structures
paved = [(forecourt, 'asphalt'), (unary_union([swcorner, landing]), 'concrete')]
lane = LineString([(-69.2, -26.8), (-86.3, -27.2), (-85.6, -20), (-82, -16.4), (-75, -14.2)]).buffer(1.0, join_style=1)      # white path round the lawn north of the reviewing stand
bankh = {}
pieces = []
rest = grass
for g, m in [(lane.difference(rect(-75.05, -20, -60, 10)), 'concrete'), *paved]: pieces += [(p, m) for p in parts(set_precision(rest.intersection(g), .001)) if p.area > .5]; rest = set_precision(rest.difference(g), .001)
for whole in parts(grass):
    lines = unary_union([whole.boundary] + [p.boundary.intersection(whole.buffer(.01)) for p, _ in pieces])
    V, T, mk = mesh(whole, 'pYq25a4', conform); fixed = {}
    for i, v in enumerate(V):
        if not mk[i][0]: continue
        P = Point(v)
        if edge.distance(P) < .004: fixed[i] = terrain(*v)
        else:
            j = region_at(v, .02); fixed[i] = contact(v, j) if j is not None else None
    fixed = {i: h for i, h in fixed.items() if h is not None}
    A = lil_matrix((len(V), len(V))); B = np.zeros(len(V))
    for t in T:
        for k in range(3):
            i, j, o = t[k], t[(k + 1) % 3], t[(k + 2) % 3]; e1, e2 = V[i] - V[o], V[j] - V[o]; w = float(e1 @ e2) / max(1e-9, abs(e1[0] * e2[1] - e1[1] * e2[0])) / 2
            A[i, i] += w; A[j, j] += w; A[i, j] -= w; A[j, i] -= w
    for i, h in fixed.items(): A.rows[i] = [i]; A.data[i] = [1.0]; B[i] = h
    H = spsolve(A.tocsr(), B)
    for t in T:
        c = Point(V[t].mean(axis=0)); a, b, d = V[t]; tri = Polygon(V[t]); done = False
        hits = [(p, m) for p, m in pieces if p.intersects(tri)]
        if not hits: put(surf, 'grass', [(*V[i], H[i]) for i in t]); continue
        inv = np.linalg.inv(np.array([[*V[i], 1] for i in t])); coef = inv @ np.array([H[i] for i in t]); hh = lambda x, y: float(coef @ np.array([x, y, 1]))
        left = tri
        for p, m in hits + [(None, 'grass')]:
            part = left if p is None else left.intersection(p)
            if p is not None: left = left.difference(p)
            for s in parts(part):
                s = Polygon(s.exterior); cs = list(s.convex_hull.exterior.coords)[:-1] if s.convex_hull.area - s.area < 1e-6 else None
                if cs: [put(surf, m, [(*cs[o], hh(*cs[o])) for o in (0, k, k + 1)]) for k in range(1, len(cs) - 1)]
                else:
                    v2, t2, _ = mesh(s)
                    for t_ in t2: put(surf, m, [(*v2[i], hh(*v2[i])) for i in t_])
# ---------------------------------------------------------------- upright faces and railings along every height change
WALL = {'stand': 'concrete', 'stair': 'concrete', 'floor': 'concrete'}
lines = unary_union([g.boundary for g in hulls]); segs = []
for l in getattr(lines, 'geoms', [lines]):
    c = list(l.coords)
    for a, b in zip(c, c[1:]):
        if math.dist(a, b) > .004: segs.append((a, b))
# A narrow turf lip just below the outer edge closes hairline joints with the cut terrain and the road edges.
ring = list(edge.coords)
if not edge.is_ccw: ring = ring[::-1]
for a, b in zip(ring, ring[1:]):
    for p, q_ in (lambda c: zip(c, c[1:] + [b]))(conform(a, b)):
        L_ = math.dist(p, q_)
        if L_ < 1e-4: continue
        n = ((q_[1] - p[1]) / L_ * .16, -(q_[0] - p[0]) / L_ * .16); v = [(*c, terrain(*c) - .035) for c in (p, q_, (q_[0] + n[0], q_[1] + n[1]), (p[0] + n[0], p[1] + n[1]))]
        put(faces, 'verge', v[:3]); put(faces, 'verge', [v[0], v[2], v[3]])
for a, b in segs:
    L_ = math.dist(a, b); n = ((b[1] - a[1]) / L_, -(b[0] - a[0]) / L_); mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    i, j = (region_at((mid[0] + n[0] * o, mid[1] + n[1] * o)) for o in (.015, -.015))
    if i == j or (i is None and j is None): continue
    step = max(1, math.ceil(L_ / 1.2)) if None in (i, j) else 1
    pts = [(a[0] + (b[0] - a[0]) * k / step, a[1] + (b[1] - a[1]) * k / step) for k in range(step + 1)]
    for p, q_ in zip(pts, pts[1:]):
        hs = []
        for r, o in ((i, j), (j, i)): hs.append([regions[r][1](*v) if r is not None else touch(v, o) for v in (p, q_)])
        up, dn = (0, 1) if sum(hs[0]) > sum(hs[1]) else (1, 0); hi, lo = hs[up], hs[dn]; drop = max(hi[0] - lo[0], hi[1] - lo[1])
        lowgrass = (i, j)[dn] is None
        if drop < .003: continue
        d0 = .35 if lowgrass else .02; r = (i, j)[up]; own = regions[r] if r is not None else regions[(i, j)[dn]]
        m = 'concrete' if r is None else {'seat': 'riser', 'tread': 'riser', 'step': 'riser'}.get(own[2], 'concrete')
        put(faces, m, [(*p, hi[0]), (*q_, hi[1]), (*q_, lo[1] - d0)]); put(faces, m, [(*p, hi[0]), (*q_, lo[1] - d0), (*p, lo[0] - d0)])
        if r is None and drop > .4 and min(edge.distance(Point(p)), edge.distance(Point(q_))) < .02: walls.append((p, q_, [min(lo), min(hi)]))   # the ground outside stands higher: not to be walked up
        if drop > (.4 if own[3] == 'stair' else .6):
            s = 1 if up == 0 else -1; off = lambda v, k=.09 * s: (v[0] + n[0] * k, v[1] + n[1] * k)
            if r is not None and id(own[1]) in EDGE: hi = [EDGE[id(own[1])](*v) for v in (p, q_)]
            rails.append((off(p), off(q_), hi, 'parapet' if own[3] == 'stand' else 'metal'))
# Fence along the free edge of the apron (dark line on the photo), open at the east stair.
fence = LineString([c for c in apron.exterior.coords]); ring = list(apron.exterior.coords)
if not apron.exterior.is_ccw: ring = ring[::-1]
for a, b in zip(ring, ring[1:]):
    mid = Point((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    if grass.distance(mid) > .05 or (mid.y > ey0 - .1 and mid.y < ey1 + .1 and mid.x > 50): continue
    cuts = [a, b]
    if abs(a[0] - ex) < .01 and abs(b[0] - ex) < .01: cuts = [(ex, -10), (ex, ey0), (ex, ey1), (ex, 1)]
    for p, q_ in ((cuts[k], cuts[k + 1]) for k in range(0, len(cuts), 2)):
        if any(LineString([r[0], r[1]]).distance(Point((p[0] + q_[0]) / 2, (p[1] + q_[1]) / 2)) < .25 for r in rails): continue
        rails.append((p, q_, [0, 0], 'metal'))
if len([r for r in rails if abs(r[0][0] - ex) < .01 and abs(r[1][0] - ex) < .01]) == 0:
    for p, q_ in (((ex, -10), (ex, ey0)), ((ex, ey1), (ex, 1))): rails.append((p, q_, [0, 0], 'metal'))
# ---------------------------------------------------------------- painted lines (5 cm, on top of the track)
def stroke(pts, w=.05):
    for a, b in zip(pts, pts[1:]):
        L_ = math.dist(a, b)
        if L_ < 1e-6: continue
        n = ((b[1] - a[1]) / L_ * w / 2, -(b[0] - a[0]) / L_ * w / 2); c = [(a[0] + n[0], a[1] + n[1]), (b[0] + n[0], b[1] + n[1]), (b[0] - n[0], b[1] - n[1]), (a[0] - n[0], a[1] - n[1])]
        put(faces, 'line', [(*c[0], .014), (*c[1], .014), (*c[2], .014)]); put(faces, 'line', [(*c[0], .014), (*c[2], .014), (*c[3], .014)])
LANE = BAND / 8; W0 = C[0] - RI
for k in range(9): stroke(list(oval(RI + LANE * k).exterior.coords) if k else list(oval(RI + .02).exterior.coords), .05)
for k in range(9): stroke([(W0 - LANE * k, -78), (W0 - LANE * k, 68)])
START, FINISH = -63.0, 37.0      # exactly 100 m apart, both visible on the photo; 110 m hurdles start 10 m further back
for y in (START, START - 10, FINISH): stroke([(W0, y), (W0 - BAND, y)], .08)
SEG = {1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg'}
for lane_ in range(1, 9):       # lane numbers behind the start line, read when facing the finish (south)
    cx, cy, w, h = W0 - LANE * (lane_ - .5), START - 1.6, .22, .42
    P = {'a': ((-w, -h), (w, -h)), 'b': ((w, -h), (w, 0)), 'c': ((w, 0), (w, h)), 'd': ((-w, h), (w, h)), 'e': ((-w, 0), (-w, h)), 'f': ((-w, -h), (-w, 0)), 'g': ((-w, 0), (w, 0))}
    for s in SEG[lane_]: stroke([(cx - v[0], cy - v[1]) for v in P[s]], .1)
for x in (49.6 + k for k in range(5)): stroke([(x, -30), (x, 30)])
# ---------------------------------------------------------------- reviewing stand: rooms at the back, columns, shell roof; goals and flood lights
blocks, boxes = [], []
def box(poly, y0, y1, m, block=True): boxes.append({'p': [[round(v, 3) for v in world(*c)] for c in list(poly.exterior.coords)[:-1]], 'y0': round(y0, 3), 'y1': round(y1, 3), 'm': m, 'b': int(block)})
RB = TOP + 3.4
box(rect(-75, PAV0, -70.6, -6.4), TOP - 1.5, RB, 'white'); box(rect(-75, -3.1, -70.6, PAV1), TOP - 1.5, RB, 'white'); box(rect(-75.1, PAV0 - .1, -70.5, PAV1 + .1), RB, RB + .35, 'trim', False)
for y0, y1 in ((PAV0 + 1, -11), (-10, -7.4), (-2.1, .6), (1.4, PAV1 - .8)):
    for x in (-75.03, -70.57): box(rect(x - .03, y0, x + .03, y1), TOP + 1.0, TOP + 2.5, 'glass', False)
eave = lambda y: 1.25 * (1 - ((y - (PAV0 + PAV1) / 2) / ((PAV1 - PAV0) / 2)) ** 2)
def roofh(x): return 12.2 + (x + 75) / 21 * 1.6
n = 16; ys = [PAV0 + (PAV1 - PAV0) * i / n for i in range(n + 1)]; xs = [-75.2, -70, -65, -60, -56]
for t, m in ((0, 'roof'), (-.4, 'soffit')):
    for a, b in zip(ys, ys[1:]):
        for x0, x1 in list(zip(xs, xs[1:])) + [(-56, None)]:
            xa_, xb_ = (x1, x1) if x1 is not None else (-55 + eave(a), -55 + eave(b)); c = [(x0, a), (xa_, a), (xb_, b), (x0, b)]
            put(faces, m, [(*v, roofh(v[0]) + t) for v in c[:3]]); put(faces, m, [(*v, roofh(v[0]) + t) for v in (c[0], c[2], c[3])])
rim = [(-75.2, PAV0), *[(-55 + eave(y), y) for y in ys], (-75.2, PAV1), (-75.2, PAV0)]
for a, b in zip(rim, rim[1:]): put(faces, 'trim', [(*a, roofh(a[0])), (*b, roofh(b[0])), (*b, roofh(b[0]) - .4)]); put(faces, 'trim', [(*a, roofh(a[0])), (*b, roofh(b[0]) - .4), (*a, roofh(a[0]) - .4)])
for x, h0 in ((-73.5, RB + .3), (-61.9, TOP - .1), (-55.4, MID - .1)):
    for y in (PAV0 + .5, (PAV0 + PAV1) / 2, PAV1 - .5):
        if x == -55.4 and abs(y - (PAV0 + PAV1) / 2) < 1: continue       # open view from the platform
        box(rect(x - .25, y - .25, x + .25, y + .25), h0, roofh(x) - .3, 'trim', h0 < RB)
for y in (PAV0 + .8, PAV1 - .8): box(rect(-54.5, y - .6, -53.4, y + .6), -.05, 1.0, 'white')
for y, s in ((-52.6, -1), (42.0, 1)):       # football goals, 7.32 x 2.44 m
    for x in (-3.66, 3.66): box(rect(C[0] + x - .06, y - .06, C[0] + x + .06, y + .06), 0, 2.44, 'goal')
    box(rect(C[0] - 3.72, y - .06, C[0] + 3.72, y + .06), 2.38, 2.5, 'goal', False)
    for x in (-3.66, 3.66): box(rect(C[0] + x - .03, min(y, y + 1.6 * s), C[0] + x + .03, max(y, y + 1.6 * s)), 0, .08, 'goal', False)
lamps = [(-70.2, -57.5), (-62.3, 51), (1, 94), (50.6, 48.6), (58.5, -56)]
V3 = {}
# ---------------------------------------------------------------- trees: rows and clumps as on the photo, single positions are approximate
woods = unary_union([rect(-86, -108, -76, -30), rect(-83, 9, -71, 76), rect(-72, 38, -63.5, 62), rect(-83, 76, -72, 112), rect(49, -86, 63, -13), rect(56, 2, 66, 32),
                     LineString([(60, 30), (56, 48), (50, 62), (42, 74), (32, 84), (21, 92), (8, 97), (-3, 101), (-11, 107)]).buffer(4.5)])
clear = unary_union([taken.buffer(2.4), forecourt.buffer(1.5), swcorner.buffer(2), landing.buffer(2), lane.buffer(1.8), keep.buffer(2.6), *[Point(l).buffer(3) for l in lamps]])
woods = woods.intersection(site.buffer(-1.5)).difference(clear); rng = np.random.default_rng(20261224); trees = []
bx = woods.bounds
for x, y in rng.uniform((bx[0], bx[1]), (bx[2], bx[3]), (6000, 2)):
    if woods.contains(Point(x, y)) and all(math.dist((x, y), t[:2]) > 5.2 for t in trees): trees.append((x, y, .8 + .5 * rng.random(), rng.random()))
print('trees', len(trees))
# ---------------------------------------------------------------- output
def tris(poly):
    out = []
    for p in parts(poly):
        v, t, _ = mesh(p, 'p', conform); out += [[[round(c, 3) for c in world(*v[i])] for i in k] for k in t]
    return out
allv = np.array(surf['grass']).reshape(-1, 3)
def ground(x, y):
    X, Z = world(x, y); return float(allv[((allv[:, 0] - X) ** 2 + (allv[:, 2] - Z) ** 2).argmin()][1])
FILL = {'stand': '#c9c0ab', 'pink': '#d2a79e', 'track': '#a55247', 'turf': '#7db67e', 'dust': '#94655c', 'court': '#a3a297'}      # 2D maps
plan = []
def area(g, fill):
    for p in parts(g.buffer(.03).buffer(-.03).simplify(.12)): plan.append({'ring': [[round(c, 1) for c in world(*q_)] for q_ in list(p.exterior.coords)[:-1]], 'holes': [[[round(c, 1) for c in world(*q_)] for q_ in list(h.coords)[:-1]] for h in p.interiors], 'fill': FILL[fill]})
of = lambda test: unary_union([g for g, h, m, k in regions if test(m, k)])
area(apron, 'pink'); area(of(lambda m, k: m in ('track', 'track2')), 'track'); area(inner, 'dust'); area(turf, 'turf'); area(of(lambda m, k: k in ('stand', 'stair') or m == 'concrete'), 'stand'); area(of(lambda m, k: m == 'court'), 'court')
ring = lambda p: [[round(c, 3) for c in world(*q_)] for q_ in list(p.exterior.coords)[:-1]]
# ---------------------------------------------------------------- weld: corners of neighbours lying on a triangle's edge become its corners too (no hairlines of sky)
def weld(store, eps=.0035):
    cell = lambda x, z: (math.floor(x / .5), math.floor(z / .5)); grid, seen = {}, set()
    for v in store.values():
        for o in range(0, len(v), 3):
            k = tuple(v[o:o + 3])
            if k not in seen: seen.add(k); grid.setdefault(cell(k[0], k[2]), []).append(k)
    for m, v in store.items():
        new = []
        for o in range(0, len(v), 9):
            c = [tuple(v[o + 3 * k:o + 3 * k + 3]) for k in range(3)]; ring = []
            for a, b in zip(c, c[1:] + c[:1]):
                ring.append(a); dx, dz = b[0] - a[0], b[2] - a[2]; L2 = dx * dx + dz * dz
                if L2 < 1e-6: continue
                (i0, j0), (i1, j1) = cell(min(a[0], b[0]) - eps, min(a[2], b[2]) - eps), cell(max(a[0], b[0]) + eps, max(a[2], b[2]) + eps); on = []
                for i in range(i0, i1 + 1):
                    for j in range(j0, j1 + 1):
                        for w in grid.get((i, j), ()):
                            t = ((w[0] - a[0]) * dx + (w[2] - a[2]) * dz) / L2; l = t * math.sqrt(L2)
                            if l < .002 or l > math.sqrt(L2) - .002 or w in c: continue
                            if math.hypot(w[0] - a[0] - dx * t, w[2] - a[2] - dz * t) < eps and abs(w[1] - a[1] - (b[1] - a[1]) * t) < .02: on.append((t, w))
                last = None
                for t, w in sorted(on):
                    if last is None or math.hypot(w[0] - last[0], w[2] - last[2]) > 1e-6: ring.append(w); last = w
            if len(ring) == 3: new += v[o:o + 9]; continue
            q_ = tuple(round(sum(p[k] for p in c) / 3, 3) for k in range(3))
            for a, b in zip(ring, ring[1:] + ring[:1]): new += [*a, *b, *q_]
        store[m] = new
weld(surf)
out = {'key': 'stadium', 'source': 'NLSC PHOTO2 2023 orthophoto (plan); heights are model values, see README.md', 'frame': {'origin': [OX, OZ], 'angle': 13.3},
       'site': {'ring': ring(site), 'cuts': tris(site), 'plantCuts': [ring(Polygon(p.exterior).simplify(.1)) for p in parts(unary_union([taken, forecourt.intersection(site), swcorner.intersection(site), landing.intersection(site), lane.intersection(site)]).buffer(.9))]},
       'surfaces': surf, 'faces': faces, 'boxes': boxes,
       'rails': [{'a': [round(v, 3) for v in world(*a)], 'b': [round(v, 3) for v in world(*b)], 'h': [round(v, 3) for v in h], 'k': k} for a, b, h, k in rails],
       'walls': [{'a': [round(v, 3) for v in world(*a)], 'b': [round(v, 3) for v in world(*b)], 'h': [round(v, 3) for v in h]} for a, b, h in walls],
       'lamps': [[*[round(v, 2) for v in world(*p)], round(ground(*p), 2)] for p in lamps],
       'trees': [[*[round(v, 2) for v in world(x, y)], round(s, 2), round(t, 2)] for x, y, s, t in trees],
       'arrival': [round(v, 2) for v in world(-50, 30)], 'map': plan}
(root / 'facilities/stadium/site.json').write_text(json.dumps(out, separators=(',', ':')) + '\n')
print({m: len(v) // 9 for m, v in surf.items()}, {m: len(v) // 9 for m, v in faces.items()}, 'rails', len(rails), 'cuts', len(out['site']['cuts']), 'bytes', (root / 'facilities/stadium/site.json').stat().st_size)

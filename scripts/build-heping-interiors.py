"""Walkable interiors of the three Heping buildings round the roundabout (行政大樓, 圖書館, 教育大樓) from the school's floor plans.

Input: campuses/heping/buildings/<osm>/walls.json (scripts/extract-heping-walls.py). Output: interior.json beside it.
Frame: metres, +u east, +v south along the building grid (-20 deg), origin = centre of the main body. Read campuses/heping/README.md.

Levels (steps counted on the sheets; 22 risers a storey): ground 0, 1F = 5 risers = 0.818 m,
B1 = -2.782 m, each storey above 1F +3.6 m. The school's completion photo (總務處 電子報 123 期) confirms it: with the drawn window
positions as control points the storeys measure 3.58 m; window, soffit, parapet and passage heights below come from the same fit. 行政大樓's west towers (toilets) are entered from the half landings of the stairs, so
their floors lie half a storey lower than the floor on whose sheet they are drawn.
Usage: python3 scripts/build-heping-interiors.py [debug-dir]
"""
import json, math, sys
from pathlib import Path
import numpy as np, cv2
from shapely.geometry import Polygon, box, Point, LineString
from shapely.ops import unary_union
from shapely import constrained_delaunay_triangles

sys.path.insert(0, str(Path(__file__).resolve().parent))
from furnish import furnish_floor

root = Path(__file__).resolve().parents[1]
HP = root / 'campuses/heping/buildings'
ADM, LIB, EDU = '179221556', '179221553', '179221555'
CELL, H_, SLAB, R = .05, 3.6, .2, 3.6 / 22
L1 = round(5 * R, 3)                                         # 1F above the ground
PLACE = json.loads((root / 'campuses/heping/source/plan-placement.json').read_text())
# User 2026-12-25: the 1F link between 圖書館 and 行政大樓 (the left one seen from the roundabout) is a walled passage whose doors
# are shut at both ends. Other floors and the link to 教育大樓 stay open.
CLOSED_LINKS = {f: 'north' for f in ('B1', '1F', '2F', '3F', '4F')}   # library - 行政大樓 bridge: both end doors shut on every level (user 2026-12-25)
# Heights measured on the completion photos (+-0.1 m), relative to the storey's floor unless noted.
SILL, HEAD, SILL_1F, SILL_TOP, HEAD_TOP = .9, 2.98, .73, 1.1, 3.7
TOP_H = 4.7                                                   # top storey (its window heads stand at 3.7 m); the roof level behind the parapet is an estimate
SOFFIT = .8                                                   # the top storey's front beam hangs below its floor
PASS_TOP = {ADM: 6.8, LIB: 6.5, EDU: 6.5}                     # underside of the lintel over the passages, above the ground
PARAPET = {ADM: 41.0, LIB: 21.5, EDU: 21.5}                   # top of the parapet above the ground
DECK_RAIL = 1.43                                              # the bridges end with 3F: on 4F their roof is an open walk between parapets
LINK = 1.3                                                    # half width over the walls
FLOORS = {ADM: ['B1'] + [f'{i}F' for i in range(1, 11)], LIB: ['B1'] + [f'{i}F' for i in range(1, 6)], EDU: ['B1'] + [f'{i}F' for i in range(1, 6)]}
LINKED = ('B1', '1F', '2F', '3F', '4F')
def level(f): return round(L1 + H_ * (-1 if f == 'B1' else int(f[:-1]) - 1), 3)
def mirror(r): return [r[0], -r[3], r[2], -r[1]]            # 行政大樓's south half
def turn(r): return [r[0], -r[3], r[2], -r[1]]


# ------------------------------------------------------------------------------------------------ stairs
def dogleg(sid, axis, up, down, col_up, col_down, land, entrance, second=None):
    """22 risers: ten goings up, half landing (11th riser), ten goings back. up/down = (first, last) riser line of each flight along
    the axis, land = far wall. `second` overrides the return flight as [(from, to, risers above the floor)]."""
    def r(a0, a1, b):
        a = sorted((a0, a1)); q = [b[0], a[0], b[1], a[1]] if axis == 'v' else [a[0], b[0], a[1], b[1]]; return [round(x, 3) for x in q]
    g = (up[1] - up[0]) / 10; d = (down[1] - down[0]) / 10
    treads = [{'rect': r(up[0] + i * g, up[0] + (i + 1) * g, col_up), 'height': round((i + 1) * R, 4), 'flight': 0} for i in range(10)]
    treads += [{'rect': r(up[1], land, col_up), 'height': round(11 * R, 4), 'flight': -1}, {'rect': r(down[0], land, col_down), 'height': round(11 * R, 4), 'flight': -1}]
    lo, hi = sorted((col_up, col_down)); mid = [lo[1], hi[0]]
    treads.append({'rect': r(min(up[1], down[0]) if land > up[1] else max(up[1], down[0]), land, mid), 'height': round(11 * R, 4), 'flight': -1})
    if second: treads += [{'rect': r(a, b, col_down), 'height': round(n * R, 4), 'flight': 1 if n < 17 else -1} for a, b, n in second]
    else: treads += [{'rect': r(down[0] + i * d, down[0] + (i + 1) * d, col_down), 'height': round((12 + i) * R, 4), 'flight': 1} for i in range(10)]
    end = second[-1][1] if second else down[1]
    return {'id': sid, 'treads': treads, 'entrance': entrance, 'divider': r(up[0], up[1], mid), 'hole': r(up[0], land, (lo[0], hi[1])),
            'rect': r(min(up[0], end) if land > up[1] else max(up[0], end), land, (lo[0], hi[1])), 'run': round(abs(g), 3), 'landing': round(abs(land - up[1]), 3),
            '_holes': [r(up[0], land, col_up), r(end, land, col_down), r(up[0] if abs(up[0] - land) < abs(end - land) else end, land, mid)], '_guard': r(up[0], up[0] + (.08 if up[0] > up[1] else -.08), col_up)}


def adm_stair(s):
    f = (lambda a, b: (a, b)) if s < 0 else (lambda a, b: (-b, -a))
    return dogleg('北梯' if s < 0 else '南梯', 'u', (-3.6, -6.4), (-6.68, -3.88), f(-11.05, -8.88), f(-8.73, -6.55), -9.02, 'x1')
def long_stairs(edu, f):
    k = -1 if edu else 1                                     # 教育大樓 is the mirror image in v
    west_up, west_down = ((-33.45, -31.3), (-31.1, -28.96)); east_down, east_up = (28.9, 31.1), (31.3, 33.51)
    ent = 'y0' if edu else 'y1'; v = lambda *q: tuple(k * x for x in q)
    ground = [(k * a, k * b, n) for a, b, n in [(-3.94, -3.66, 12), (-3.66, -3.39, 13), (-3.39, -3.12, 14), (-3.12, -2.82, 15), (-2.82, -2.55, 16), (-2.55, .2, 17), (.2, .5, 18), (.5, .8, 19), (.8, 1.09, 20), (1.09, 1.39, 21)]]
    return [dogleg('西梯', 'v', v(-.87, -3.67), v(-3.94, -1.16), west_up, west_down, k * -6.18, ent, ground if f == 'B1' else None),
            dogleg('東梯', 'v', v(-.87, -3.67), v(-3.94, -1.16), east_up, east_down, k * -6.18, ent)]
def centre_stair():
    """圖書館 1F-5F: the half landing is round; strips follow the arc (centre 6.38,-1.59, radius 2.15)."""
    st = dogleg('中央梯', 'v', (2.09, -.69), (-.99, 1.79), (4.24, 6.25), (6.54, 8.55), -1.6, 'y1')
    for i in range(8):
        v1 = -1.6 - i * .26; half = math.sqrt(max(0, 2.15 ** 2 - ((v1 - .26) + 1.6) ** 2)) if i < 7 else .9
        st['treads'].append({'rect': [round(6.4 - half, 3), round(v1 - .26, 3), round(6.4 + half, 3), round(v1, 3)], 'height': round(11 * R, 4), 'flight': -1})
    arc = Polygon([(6.4 + 2.15 * math.cos(t), -1.6 - 2.15 * math.sin(t)) for t in np.linspace(0, math.pi, 25)])
    st['rect'] = [4.24, -3.75, 8.55, 2.09]; st['hole'] = [4.24, -3.75, 8.55, 2.09]; st['_holes'] += [arc, [1.75, -5.82, 4.02, 2.09], [8.77, -5.82, 11.07, 2.09], [4.0, -5.82, 8.8, -1.6]]   # the stair stands in an open well
    return st


# ------------------------------------------------------------------------------------------------ per building data
_L_BODY = box(-41.6, -6.4, 41.6, 6.4)
_L_BUMPS = [box(a, 6.3, b, 9.6) for a, b in ((-33.75, -28.65), (-19.35, -14.25), (14.25, 19.35), (28.65, 33.75))]
_PASS = box(-28.65, -6.5, -19.35, 6.5)                      # 穿堂 of 圖書館 (mirror in v for 教育大樓)
_A_BODY = box(-9.6, -20.8, 9.6, 20.8)
_A_TOWERS = [box(-12.8, -11.35, -9.0, -6.25), box(-12.8, 6.25, -9.0, 11.35)]
_A_HALL = unary_union([box(-9.6, -11.05, -9.0, -6.55), box(-9.6, 6.55, -9.0, 11.05)])   # the towers begin at the stair halls' west wall
_A_PASS = box(-9.7, -6.25, 9.7, 6.25)


def links(f): return [box(-LINK, -43.71, LINK, -20.75), box(-LINK, 20.75, LINK, 42.81)] if f in LINKED else []


def outline(o, f):
    if o == ADM:
        if f == 'B1': return unary_union([_A_BODY.difference(unary_union(_A_TOWERS)), *links(f)]).buffer(0)
        if f == '10F': return box(-12.8, -20.8, 9.6, 20.8).difference(unary_union(_A_TOWERS)).buffer(0)
        p = _A_BODY.difference(unary_union(_A_TOWERS))
        if f in ('1F', '2F'): p = p.difference(_A_PASS)
        return unary_union([p, *links(f)]).buffer(0)
    P = unary_union([_L_BODY, *_L_BUMPS]) if f != '5F' else box(-41.6, -6.4, 41.6, 9.6)
    if f == '1F': P = P.difference(_PASS)
    if f == '2F': P = P.difference(box(-28.65, -6.5, -19.35, 2.8))
    if o == EDU: P = Polygon([(x, -y) for x, y in P.exterior.coords]) if P.geom_type == 'Polygon' else unary_union([Polygon([(x, -y) for x, y in g.exterior.coords]) for g in P.geoms])
    return P.buffer(0)


def flip(o, r): return turn(r) if o == EDU else r
LIFTS = {
    ADM: [{'id': '北', 'bank': '北側電梯', 'face': 'x0', 'shaft': [2.45, -9.67, 4.15, -7.92], 'opening': [2.29, -9.3, 2.45, -8.3]},
          {'id': '南', 'bank': '南側電梯', 'face': 'x0', 'shaft': [2.45, 7.92, 4.15, 9.67], 'opening': [2.29, 8.3, 2.45, 9.3]}],
    LIB: [{'id': '西', 'bank': '西側電梯', 'face': 'x0', 'shaft': [-30.4, 7.7, -29.15, 9.25], 'opening': [-30.56, 8.0, -30.4, 8.9]}], EDU: []}
LIFT_BLOCK = {ADM: [[1.9, -11.3, 4.55, -6.3], [1.9, 6.3, 4.55, 11.3]], LIB: [[-30.69, 7.4, -28.7, 9.55]], EDU: []}

# Doors the swing reader leaves out: (a, b). `None` floors = all.
_STAIR_DOORS = [[[-1.45, -9.8], [-1.45, -7.8]], [[-1.45, 7.8], [-1.45, 9.8]]]
_ENDS = [[[-1.15, -20.6], [1.15, -20.6]], [[-1.15, 20.6], [1.15, 20.6]]]
MORE_DOORS = {
    ADM: {'B1': [*_STAIR_DOORS, *_ENDS, [[-1.45, -12.9], [-1.45, -11.4]], [[1.45, -12.9], [1.45, -11.4]], [[-1.45, 11.45], [-1.45, 12.95]], [[7.6, 6.4], [6.1, 6.4]]],
          '1F': [*_STAIR_DOORS, *_ENDS], '2F': [*_STAIR_DOORS, *_ENDS], '3F': [*_STAIR_DOORS, *_ENDS], '4F': [*_STAIR_DOORS, *_ENDS],
          '5F': [*_STAIR_DOORS, [[3.95, -4.95], [4.9, -4.95]]], '6F': [*_STAIR_DOORS, [[-.8, -6.4], [.75, -6.4]], [[-.8, 6.4], [.75, 6.4]]],
          '7F': [*_STAIR_DOORS, [[4.6, -12.9], [4.6, -11.45]]], '8F': _STAIR_DOORS, '9F': [*_STAIR_DOORS, [[1.42, -18.15], [1.42, -17.2]]],
          '10F': [*_STAIR_DOORS, [[-1.45, -15.3], [-1.45, -13.7]], [[1.45, -15.3], [1.45, -13.7]], [[-1.1, -6.4], [1.1, -6.4]], [[-1.1, 6.4], [1.1, 6.4]], [[-1.1, 11.2], [1.1, 11.2]]]},
    LIB: {}, EDU: {}}
EXITS = {ADM: {}, LIB: {f: [[[22.95, 6.1], [25.1, 6.1]]] for f in LINKED}, EDU: {f: [[[22.95, -6.1], [25.1, -6.1]]] for f in LINKED}}
MORE_WALLS, NOT_WALL, EDGE_OPEN, LOW = ({k: {} for k in (ADM, LIB, EDU)} for _ in range(4))


def put(table, o, floors, rects):
    for f in floors: table[o].setdefault(f, []).extend(rects)
"""Hand corrections, local metres. NOT_WALL: line work that is no wall. EDGE_OPEN: outline edges without a wall. LOW: parapets (rect, top)."""
_ALL_A = FLOORS[ADM]; _ALL_L = FLOORS[LIB]
for f in _ALL_A:
    NOT_WALL[ADM].setdefault(f, []).extend([[-9.0, -11.0, -1.75, -6.6], [-9.0, 6.6, -1.75, 11.0], [-9.5, -11.0, -9.0, -6.6], [-9.5, 6.6, -9.0, 11.0], [2.2, -9.8, 4.45, -7.8], [2.2, 7.8, 4.45, 9.8]])
    EDGE_OPEN[ADM].setdefault(f, []).extend(([] if f in ('B1', '10F') else [[-9.05, -11.0, -8.7, -6.6], [-9.05, 6.6, -8.7, 11.0]]) + [[-LINK, -43.8, LINK, -43.4], [-LINK, 42.5, LINK, 42.9]])


exec((root / 'scripts/heping_plan_notes.py').read_text())       # rooms, lettering and small corrections per floor


# ------------------------------------------------------------------------------------------------ raster helpers
class Grid:
    def __init__(s, b): s.ox, s.oy = b[0] - 1, b[1] - 1; s.W = int((b[2] - b[0] + 2) / CELL) + 1; s.H = int((b[3] - b[1] + 2) / CELL) + 1
    def px(s, p): return [int(round((p[0] - s.ox) / CELL)), int(round((p[1] - s.oy) / CELL))]
    def rect(s, r):
        m = np.zeros((s.H, s.W), np.uint8); a, b = s.px(r[:2]), s.px(r[2:]); m[max(0, min(a[1], b[1])):max(0, max(a[1], b[1])), max(0, min(a[0], b[0])):max(0, max(a[0], b[0]))] = 1; return m
    def poly(s, P):
        """Cell centres inside P."""
        yy = s.oy + (np.arange(s.H) + .5) * CELL; xx = s.ox + (np.arange(s.W) + .5) * CELL
        import shapely; X, Y = np.meshgrid(xx, yy); return shapely.contains_xy(P, X, Y).astype(np.uint8)
    def rects(s, mask):
        out, active = [], {}
        for y in range(s.H + 1):
            runs = set()
            if y < s.H:
                e = np.flatnonzero(np.diff(np.concatenate(([0], (mask[y] != 0).astype(np.int8), [0])))); runs = {(int(a), int(b)) for a, b in zip(e[::2], e[1::2])}
            nxt = {r: active.pop(r, y) for r in runs}
            for (a, b), y0 in active.items(): out.append([round(s.ox + a * CELL, 3), round(s.oy + y0 * CELL, 3), round(s.ox + b * CELL, 3), round(s.oy + y * CELL, 3)])
            active = nxt
        return out


def parts(P): return [] if P.is_empty else [P] if P.geom_type == 'Polygon' else [g for g in P.geoms if g.geom_type == 'Polygon']
def coords(P): return [[round(x, 3), round(y, 3)] for x, y in list(P.exterior.coords)[:-1]]
def one_ring(P):
    """The runtime wants a single ring: join separate wings by a 1 cm strip along the outer face of the passage between them."""
    gs = parts(P)
    if len(gs) == 1: return coords(gs[0])
    x0, y0, x1, y1 = P.bounds
    a, b = sorted(gs, key=lambda g: -g.area)[:2]; A, B = a.bounds, b.bounds
    if min(A[2], B[2]) < max(A[0], B[0]): s = box(min(A[2], B[2]) - .02, -.005, max(A[0], B[0]) + .02, .005); s = box(s.bounds[0], a.bounds[1] if abs(a.bounds[1]) > 6 else 0, s.bounds[2], (a.bounds[1] if abs(a.bounds[1]) > 6 else 0) + .01)
    else: s = box(9.59, min(A[3], B[3]) - .02, 9.6, max(A[1], B[1]) + .02)
    J = unary_union([P, s]).buffer(0); assert J.geom_type == 'Polygon', J.geom_type; return coords(J)


def split_corners(rs, P):
    out = list(rs)
    for x, y in [c for g in parts(P) for c in list(g.exterior.coords)[:-1]]:
        nxt = []
        for r in out:
            for o, v, w in ((0, x, y), (1, y, x)):
                if r[o] + .1 < v < r[o + 2] - .1 and r[1 - o] - .3 < w < r[3 - o] + .3:
                    a, b = list(r), list(r); a[o + 2] = b[o] = round(v, 3); nxt += [a, b]; break
            else: nxt.append(r)
        out = nxt
    return out


def corners(rs):
    """The sheets leave the square where two walls meet unhatched."""
    out = []
    for a in rs:
        for b in rs:
            q = [b[0], a[1], b[2], a[3]]                          # b's u range by a's v range
            if .04 < q[2] - q[0] < .62 and .04 < q[3] - q[1] < .62 and (abs(a[2] - b[0]) < .04 or abs(a[0] - b[2]) < .04) and (abs(b[3] - a[1]) < .04 or abs(b[1] - a[3]) < .04): out.append(q)
    return out


def near(a, b, d=.6): return math.dist([(a[0][i] + a[1][i]) / 2 for i in (0, 1)], [(b[0][i] + b[1][i]) / 2 for i in (0, 1)]) < d


# ------------------------------------------------------------------------------------------------ building
def build(o, debug):
    walls_all = json.loads((HP / o / 'walls.json').read_text()); order = FLOORS[o]; place = PLACE[o]
    a_, b_ = math.cos(math.radians(place['deg'])), math.sin(math.radians(place['deg']))
    T = {'a': round(a_, 8), 'b': round(b_, 8), 'tx': place['x'], 'tz': place['z']}
    world = lambda p: [round(T['a'] * p[0] - T['b'] * p[1] + T['tx'], 4), round(T['b'] * p[0] + T['a'] * p[1] + T['tz'], 4)]
    tris = lambda P: [[world(q) for q in list(t.exterior.coords)[:-1]] for g in parts(P) for t in constrained_delaunay_triangles(g).geoms if t.area > 1e-6]
    O_ = {f: outline(o, f) for f in order}; allp = unary_union([*O_.values(), *(_A_TOWERS if o == ADM else []), *(_LANDINGS if o == ADM else []), box(-41.6, -9.6, 41.6, 9.6) if o != ADM else box(-9.6, -6, 9.6, 6)])
    G = Grid(allp.bounds); site = {'boxes': [], 'blocks': [], 'walk': []}
    stairs = {f: ([] if f == order[-1] else [adm_stair(-1), adm_stair(1)] if o == ADM else long_stairs(o == EDU, f) + ([centre_stair()] if o == LIB and f != 'B1' else []) + ([SE_STAIR] if o == ADM and f == '1F' else [])) for f in order}
    floors, upper, exposed, facade = [], [], [], {}
    key = {ADM: 'heping-admin', LIB: 'heping-library', EDU: 'heping-education'}[o]

    def make(f, Pk, sheet, lv, not_wall, more_walls, more_doors, exits_, edge_open, low, spaces_def, label, st_here, st_below, opened=None, lift=True, sheet_name=None, clipto=None, height=None, wc=()):
        full = G.poly(Pk); walls = np.zeros((G.H, G.W), np.uint8)
        for r in sheet['walls'] + corners(sheet['walls']): walls |= G.rect(r)
        n, cl, sta, _ = cv2.connectedComponentsWithStats(walls, 8)          # lettering
        for i in range(1, n):
            w_, h_, area = sta[i][2] * CELL, sta[i][3] * CELL, sta[i][4] * CELL * CELL
            if area < .9 and max(w_, h_) < 1.5 and min(w_, h_) > .16: walls[cl == i] = 0
        for r in not_wall: walls &= 1 - G.rect(r)
        for r in more_walls: walls |= G.rect(r)
        # Exterior windows sit .4 m behind the column faces: the bay in front of each is outdoors.
        O = full.copy(); recess, bays, spandrels = [], {}, []
        if f != 'B1':
            for w in sheet['windows']:
                a, b = w['a'], w['b']; ax = 0 if abs(a[0] - b[0]) > abs(a[1] - b[1]) else 1; c = (a[1 - ax] + b[1 - ax]) / 2; m = (a[ax] + b[ax]) / 2
                for sg in (-1, 1):
                    d = None
                    for q in np.arange(.05, 1.8, .05):
                        p = [0, 0]; p[ax] = m; p[1 - ax] = c + sg * q; x, y = G.px(p)
                        if not full[min(max(y, 0), G.H - 1), min(max(x, 0), G.W - 1)]: d = q; break
                    if d is None or d < .32: continue
                    r = [0] * 4; r[ax], r[ax + 2] = min(a[ax], b[ax]) - .03, max(a[ax], b[ax]) + .03; e = sorted((c + sg * .1, c + sg * (d + .1))); r[1 - ax], r[3 - ax] = e
                    r = [round(round(v / CELL) * CELL, 3) for v in r]; recess.append(r); bays[id(w)] = (r, ax, sg); O &= 1 - G.rect(r); break
        P = Pk.difference(unary_union([box(*r) for r in recess])).buffer(0) if recess else Pk
        P = unary_union([g for g in parts(P) if g.area > .5]); O = G.poly(P)
        band = O & (1 - cv2.erode(np.pad(O, 1), np.ones((7, 7), np.uint8))[1:-1, 1:-1])   # shell at least 15 cm
        for r in edge_open: band &= 1 - G.rect(r)
        walls = (walls | band) & O
        for r in edge_open: walls &= 1 - G.rect(r)
        if lift:
            for r in LIFT_BLOCK[o]: walls |= G.rect(r) & O

        ops = [[d['a'], d['b'], 'door'] for d in sheet['doors']]
        ops = [q for q in ops if G.rect([min(q[0][0], q[1][0]) - .05, min(q[0][1], q[1][1]) - .05, max(q[0][0], q[1][0]) + .05, max(q[0][1], q[1][1]) + .05])[O == 1].any()]
        ops = [q for q in ops if not any(near(q, z) for z in NO_DOOR[o].get(f, []))]
        for a, b in more_doors: ops = [q for q in ops if not near(q, [a, b])] + [[a, b, 'door']]
        for a, b in exits_: ops = [q for q in ops if not near(q, [a, b])] + [[a, b, 'exit']]
        closed = walls.copy(); cuts = []
        for a, b, kind in ops:
            ax = 0 if abs(a[0] - b[0]) > abs(a[1] - b[1]) else 1
            r = [min(a[0], b[0]), min(a[1], b[1]), max(a[0], b[0]), max(a[1], b[1])]; c = (r[1 - ax] + r[3 - ax]) / 2; r[1 - ax], r[3 - ax] = c - .1, c + .1
            spans = []
            for e, sg in ((r[ax], -1), (r[ax + 2], 1)):
                hit = []
                for g_ in (.1, .2, .3, .4):
                    for d_ in np.arange(-.25, .251, .05):
                        p = [e + sg * g_] * 2; p[1 - ax] = c + d_ + .001; x, y = G.px(p)
                        if walls[min(y, G.H - 1), min(x, G.W - 1)]: hit.append(c + d_)
                    if hit: break
                if hit: spans.append((min(hit), max(hit)))
            if spans: lo_, hi_ = min(spans, key=lambda s: s[1] - s[0]); r[1 - ax], r[3 - ax] = lo_ - .02, max(hi_ + .02, lo_ + .1)
            if kind == 'exit': r[1 - ax], r[3 - ax] = c - .33, c + .33
            clear = list(r); clear[1 - ax] = c - .34; clear[3 - ax] = c + .34; walls &= 1 - G.rect(clear)
            for e, sg in ((r[ax], -1), (r[ax + 2], 1)):                       # jambs: the wall is drawn up to the frame
                for g_ in np.arange(.05, .46, CELL):
                    p0, p1 = [e + sg * g_] * 2, [e + sg * (g_ + CELL)] * 2; p0[1 - ax], p1[1 - ax] = r[1 - ax], r[3 - ax]
                    q = [min(p0[0], p1[0]), min(p0[1], p1[1]), max(p0[0], p1[0]), max(p0[1], p1[1])]
                    if (walls & G.rect(q)).any():
                        j = list(r); j[ax], j[ax + 2] = sorted((e, e + sg * (g_ + CELL))); walls |= G.rect(j) & O; break
                else: print(label, 'door', a, b, 'has no jamb at', round(e, 2))
            closed |= walls | G.rect(r); cuts.append((a, b, kind, r, ax))

        # Spaces: connected areas with the doors shut.
        spaces = [{'name': n_, 'num': None, 'type': t_, 'anchor': c_} for n_, t_, c_ in spaces_def]; shut = closed.copy()
        for w in sheet['windows']: shut |= G.rect([min(w['a'][0], w['b'][0]) - .05, min(w['a'][1], w['b'][1]) - .05, max(w['a'][0], w['b'][0]) + .05, max(w['a'][1], w['b'][1]) + .05]) & O
        n, cc = cv2.connectedComponents((O & (1 - cv2.morphologyEx(shut, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)))).astype(np.uint8), connectivity=4)
        lab = np.zeros((G.H, G.W), np.int32); owner = {}
        for i, s in enumerate(spaces):
            x, y = G.px(s['anchor']); c = int(cc[y, x])
            if not c: print('!!', label, s['name'], 'anchor stands in a wall', s['anchor']); continue
            owner.setdefault(c, []).append(i)
        yy, xx = np.mgrid[0:G.H, 0:G.W]
        for c, ids in owner.items():
            m = cc == c; d2 = np.stack([(xx[m] - G.px(spaces[i]['anchor'])[0]) ** 2 + (yy[m] - G.px(spaces[i]['anchor'])[1]) ** 2 for i in ids]); lab[m] = np.array(ids)[d2.argmin(0)] + 1
        for c in range(1, n):
            if c in owner: continue
            m = cc == c; area = m.sum() * CELL * CELL
            if area > .4: ys, xs = np.nonzero(m); print(f'{key} {label} unnamed {area:.1f} m2 u {G.ox + xs.min() * CELL:.1f}..{G.ox + xs.max() * CELL:.1f} v {G.oy + ys.min() * CELL:.1f}..{G.oy + ys.max() * CELL:.1f}')
            if area < 1.6: walls[m] = 1
        sp = lambda p: (lambda q: spaces[lab[q[1], q[0]] - 1] if 0 <= q[0] < G.W and 0 <= q[1] < G.H and lab[q[1], q[0]] else None)(G.px(p))
        doors, exits, fire, lint, ex_heads, posts = [], [], [], np.zeros((G.H, G.W), np.uint8), [], []
        for a, b, kind, r, ax in cuts:
            mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; pt = lambda d_: [mid[0] + (d_ if ax else 0), mid[1] + (0 if ax else d_)]; rr = [round(v, 3) for v in r]
            shut_here = CLOSED_LINKS.get(f) == 'north' and ((o == LIB and kind == 'exit') or (o == ADM and mid[1] < -20))
            if kind == 'exit':
                sg = 1 if o == LIB else -1; e = [r[0] - .06, r[1], r[2] + .06, r[3]]; ex_heads.append({'rect': [round(v, 3) for v in e], 'bottom': 2.24})
                if not shut_here: exits.append({'manual': False, 'forceOpen': True, 'header': False, 'rect': [rr], 'line': [world(a), world(b)], 'outside': world(pt(sg * .9)), 'inside': world(pt(-sg * .9))})
                doors.append({'name': '空橋', 'label': '', 'kind': 'exit', 'to': 'corridor', 'line': [world([r[0], mid[1]]), world([r[2], mid[1]])], 'frame': [round(r[3] - r[1], 3), 0], 'out': [0, sg]})
            else:
                lint |= G.rect(r); s = [sp(pt(-.6)), sp(pt(.6))]
                if all(s):
                    i = 0 if s[0]['type'] != 'corridor' else 1
                    if all(q['type'] != 'corridor' for q in s): i = 0 if s[0]['type'] in ('storage', 'toilet') else 1
                    room, sg = s[i], 1 if i == 0 else -1; o_ = [0, 0]; o_[1 - ax] = sg; A, B = [0, 0], [0, 0]; A[ax], B[ax] = r[ax], r[ax + 2]; A[1 - ax] = B[1 - ax] = (r[1 - ax] + r[3 - ax]) / 2
                    doors.append({'name': room['name'], 'label': room['name'], 'kind': {'storage': 'service', 'conference': 'office'}.get(room['type'], room['type']), 'to': 'corridor' if s[1 - i]['type'] == 'corridor' else 'room', 'line': [world(A), world(B)], 'frame': [round(max(.12, r[3 - ax] - r[1 - ax]), 3), 0], 'out': o_})
                elif not (o == ADM and abs(mid[1]) > 20): print(label, 'door at', [round(v, 2) for v in mid], 'opens on nothing', [q and q['name'] for q in s])
            if shut_here: c = mid[1]; fire.append([round(r[0], 3), round(c - .05, 3), round(r[2], 3), round(c + .05, 3)])
        if lift:
            for l in LIFTS[o]:
                s_, o_ = l['shaft'], list(l['opening']); o_[0] -= .42; o_[2] += .1; q = walls & G.rect(o_) & (1 - G.rect(s_)); lint |= q; walls &= 1 - (G.rect(s_) | G.rect(o_))

        # Windows: exterior sills .9 / heads 2.4; between rooms and corridor 1.1–2.25; B1 is lit by a strip just above the ground.
        final = walls.copy(); sills, heads, glass = [], [], []
        for w in sheet['windows']:
            a, b = list(w['a']), list(w['b']); ax = 0 if abs(a[0] - b[0]) > abs(a[1] - b[1]) else 1; c = (a[1 - ax] + b[1 - ax]) / 2; m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
            if any(q[0] <= m[0] <= q[2] and q[1] <= m[1] <= q[3] for q in NO_WINDOW[o].get(f, [])): continue
            def ins(d): p = list(m); p[1 - ax] += d; x, y = G.px(p); return bool(0 <= x < G.W and 0 <= y < G.H and O[y, x])
            out_ = next((sg for sg in (-1, 1) if not ins(sg * .75)), 0)
            if not ins(.12) and not ins(-.12): continue
            q = [min(a[0], b[0]), min(a[1], b[1]), max(a[0], b[0]), max(a[1], b[1])]; q[1 - ax], q[3 - ax] = c - .42, c + .42; cut = G.rect(q) & final
            if f == 'B1' and out_:                                             # glass near the outer face, through the whole wall
                q[1 - ax], q[3 - ax] = c - .75, c + .75; cut = G.rect(q) & final
            if cut.sum() < 6: continue
            nrm = [0, 0]
            if out_:
                nrm[1 - ax] = out_; ys = np.nonzero(cut.any(axis=0 if ax else 1))[0]; face = (G.ox if ax else G.oy) + (ys.max() + 1 if out_ > 0 else ys.min()) * CELL
                a[1 - ax] = b[1 - ax] = round(face, 3); si, he = (3.05, 3.29) if f == 'B1' else (1.5, 2.3) if any(z.contains(Point(m)) for z in wc) else (SILL_TOP, HEAD_TOP) if f == order[-1] else (SILL_1F if f == '1F' else SILL, HEAD)
                if id(w) in bays: spandrels.append((*bays[id(w)], a[ax], b[ax], si, he))
                rec = {'a': [round(v, 3) for v in a], 'b': [round(v, 3) for v in b], 'normal': nrm, 'sill': si, 'head': he}
            else: nrm[1 - ax] = 1; ys = np.nonzero(cut.any(axis=0 if ax else 1))[0]; rec = {'a': w['a'], 'b': w['b'], 'normal': nrm, 'inner': round((ys.max() - ys.min() + 1) * CELL, 3), 'sill': 1.1, 'head': 2.25}
            final &= 1 - cut; rs = G.rects(cut); sills += [{'rect': z, 'top': rec['sill']} for z in rs]; heads += [{'rect': z, 'bottom': rec['head']} for z in rs]; glass.append(rec)
        for r, top in low: final &= 1 - G.rect(r); sills.append({'rect': r, 'top': top, 'low': True})
        heads += ex_heads + [{'rect': r, 'bottom': h} for r, h in OPEN_HEADS[o].get(f, [])]
        if f == order[-1]: sills += [{'rect': s['_guard'], 'top': 1.0, 'low': True} for s in st_below]

        wrects = split_corners(G.rects(final), P); lints = G.rects(lint)
        # Furniture from the room names, clear of doors, openings and stairs.
        keep = np.zeros((G.H, G.W), np.uint8)
        for a, b, kind, r, ax in cuts: keep |= G.rect([r[0] - .2, r[1] - .2, r[2] + .2, r[3] + .2])
        for s in [*st_here, *st_below]: keep |= G.rect(s['rect'])
        for r in edge_open: keep |= G.rect(r)
        k_ = int(1.3 / CELL); keep = cv2.dilate(keep, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * k_ + 1,) * 2))
        for r in NO_FURNITURE[o].get(f, []): keep |= G.rect(r)
        fs = [{**s, 'kind': KIND.get(s['name']) or DEFAULT_KIND.get(s['type']), 'mask': (lab == i + 1).astype(np.uint8)} for i, s in enumerate(spaces) if s['type'] not in ('toilet', 'stair', 'corridor', 'storage', 'service')]
        furniture, fblocks = furnish_floor(fs, final, keep, O, G.H, G.W, CELL, G.ox, G.oy, CELL)
        top_ = (height or H_) - SLAB - .05
        furniture = [{**i, 'y': [round(max(0, i['y'][0]), 3), round(min(top_, i['y'][1]), 3)]} for i in furniture]
        if debug:
            im = np.full((G.H, G.W, 3), 255, np.uint8); im[full == 0] = (232, 236, 238); rng = np.random.default_rng(3); col = rng.integers(170, 245, (len(spaces) + 1, 3)); col[0] = (150, 150, 255)
            im[O == 1] = col[lab[O == 1]]; im[final == 1] = (60, 60, 60)
            for i in furniture: a, b = G.px(i['r'][:2]), G.px(i['r'][2:]); cv2.rectangle(im, a, b, (120, 90, 40), 1)
            for r in lints: cv2.rectangle(im, G.px(r[:2]), G.px(r[2:]), (0, 160, 0), -1)
            for w in glass: cv2.line(im, G.px(w['a']), G.px(w['b']), (230, 120, 0), 2)
            cv2.imwrite(f'{debug}/{key}-{label}.png', im)
        fl = {'key': f, 'label': label, 'level': lv, 'outline': one_ring(P), 'walls': wrects, 'lintels': lints, 'sills': sills, 'heads': heads, 'windows': glass, 'doors': doors, 'exits': exits, 'fireDoors': fire,
              'stairs': [{k: v for k, v in s.items() if k[0] != '_'} for s in st_here], 'furniture': furniture, 'furnitureBlocks': fblocks,
              'spaces': [{'name': s['name'], 'num': None, 'type': s['type'], 'anchor': world(s['anchor'])} for s in spaces], 'openAreas': []}
        slab = unary_union([P, *(opened or [])]).buffer(.006, join_style=2).buffer(-.006, join_style=2)
        holes = [h if isinstance(h, Polygon) else box(*h) for s in st_below for h in s['_holes']] + [box(*r) for r in SLAB_CUT[o].get(f, [])]
        slab = slab.difference(unary_union(holes)).buffer(0) if holes else slab
        ceil = P.difference(unary_union([h if isinstance(h, Polygon) else box(*h) for s in st_here for h in s['_holes']])).buffer(0) if st_here else P
        fl['_slab'], fl['_ceil'], fl['_P'], fl['_lab'] = slab, ceil, P, lab
        for r, ax, sg, a, b, si, he in spandrels:                             # white spandrel flush with the piers, a shadow line under each window
            q = list(box(*r).intersection(Pk).bounds); q[3 - ax if sg > 0 else 1 - ax] -= sg * .002; y0, y1 = lv - (SLAB if f == '1F' else 0), lv + (height or H_)
            b_ = lambda z, lo, hi, m, **k: site['boxes'].append({'r': [round(v, 3) for v in z], 'y': [round(lo, 3), round(hi, 3)], 'm': m, **k})
            b_(q, y0, lv + si, 'outer', **({'block': True} if f == '1F' else {})); b_(q, lv + he, y1, 'outer')
            g = list(q); g[ax], g[ax + 2] = sorted((a, b)); face = q[3 - ax if sg > 0 else 1 - ax]; g[1 - ax], g[3 - ax] = sorted((face - sg * .05, face + sg * .012)); b_(g, lv + si - .42, lv + si - .34, 'trim')
        return fl

    def finish(fl):
        slab, ceil = fl.pop('_slab'), fl.pop('_ceil'); fl.pop('_lab'); ps = [p for p in parts(slab) if p.area > .02]
        fl['slab'] = [[coords(p), *[[[round(x, 3), round(y, 3)] for x, y in h.coords][:-1] for h in p.interiors]] for p in ps]
        if fl.get('_low'): fl['extraCeilings'] = [{'height': _LOW_H, 'triangles': tris(fl.pop('_low'))}]
        fl['slabTriangles'] = tris(unary_union(ps)); fl['ceilingTriangles'] = tris(ceil); return fl

    empty = {'walls': [], 'windows': [], 'doors': []}
    for i, f in enumerate(order):
        sheet = walls_all.get(f, empty)
        sheet = {**sheet, 'windows': sheet['windows'] + MORE_WINDOWS[o].get(f, [])}
        if f == '10F': sheet = {'walls': [r for r in walls_all['9F']['walls'] if 6.2 < abs((r[1] + r[3]) / 2) < 11.4 and -9.1 < r[0] and r[2] < 4.9], 'doors': [], 'windows': TOP_WINDOWS}
        Pk = O_[f]
        opened = _LANDINGS if o == ADM and f == '1F' else [box(-28.7, 5.8, -19.3, 6.4) if o == LIB else box(-28.7, -6.4, -19.3, -5.8)] if f == '2F' and o != ADM else None
        fl = make(f, Pk, sheet, level(f), NOT_WALL[o].get(f, []), MORE_WALLS[o].get(f, []), MORE_DOORS[o].get(f, []), EXITS[o].get(f, []), EDGE_OPEN[o].get(f, []), LOW[o].get(f, []), SPACES[o][f], f, stairs[f], stairs[order[i - 1]] if i else [], opened, height=TOP_H if f == order[-1] else None)
        if f == order[-1]: fl['height'] = TOP_H; fl['ceilingHeight'] = 3.95
        if o == ADM and f == '4F': fl['_ceil'] = fl['_ceil'].difference(unary_union(links(f)))
        floors.append(fl)
        for r, h, room in toilets(o, f): fl['furniture'].append({'r': r, 'y': [0, h], 'm': 'white', 'room': room}); fl['furnitureBlocks'] += [r] if h > .5 else []
        for r in TUBS[o].get(f, []): fl['furniture'].append({'r': r, 'y': [0, .5], 'm': 'white'}); fl['furnitureBlocks'].append(r)
        fl['sills'] += [{'rect': r, 'top': 2.0, 'low': True} for r in stalls(o, f)]
        extras(o, f, fl, floors, site)
        if o == LIB and f in FLOORS[LIB][1:-1]:
            for t in np.linspace(0, math.pi, 17):
                u, v = 6.4 + 2.24 * math.cos(t), -1.6 - 2.24 * math.sin(t); site['boxes'].append({'r': [round(u - .06 - .2 * abs(math.sin(t)), 3), round(v - .06 - .2 * abs(math.cos(t)), 3), round(u + .06 + .2 * abs(math.sin(t)), 3), round(v + .06 + .2 * abs(math.cos(t)), 3)], 'y': [round(level(f) + 1.55, 3), round(level(f) + 11 * R + 1.05, 3)], 'm': 'inner', 'block': True})
    if o == ADM:                                                              # west towers: toilets on the half landings
        for n in range(1, 11):
            src = '1F' if n == 1 else f'{min(n, 9)}F'; lv = round(L1 - H_ / 2 + H_ * (n - 1), 3)
            for s, tw in ((-1, _A_TOWERS[0]), (1, _A_TOWERS[1])):
                x0, y0, x1, y1 = tw.bounds; clip = lambda r: [max(r[0], x0), max(r[1], y0), min(r[2], x1), min(r[3], y1)]
                sh = {'walls': [clip(r) for r in walls_all[src]['walls'] if r[0] < -9.0 and min(r[2], x1) > x0 and min(r[3], y1) - max(r[1], y0) > .01], 'doors': [d for d in walls_all[src]['doors'] if d['a'][0] < -8.9 and s * d['a'][1] > 0], 'windows': [w for w in walls_all[src]['windows'] if max(w['a'][0], w['b'][0]) < -9.2 and y0 < (w['a'][1] + w['b'][1]) / 2 < y1] if n > 1 else []}
                name = '儲藏室' if n == 1 else ('北側女廁' if s < 0 else '南側男廁'); lb = f'{n}F{"北" if s < 0 else "南"}塔'
                nw = [[-12.45, y0 + .3, -9.3, y1 - .3]]
                duct = [-10.4, -9.9, -9.3, -9.3] if s < 0 else [-10.4, 9.3, -9.3, 9.9]
                if n == 1: duct[0] = -11.2
                fl = make('T', tw, sh, lv, nw, [duct, [-9.3, y0, -9.0, y1], [-12.8, y0, -12.45, y1]], [], [], [], [], [(name, 'storage' if n == 1 else 'toilet', [-11.6, s * 7.6])], lb, [], [], None, False, wc=[tw], height=H_ / 2 + TOP_H if n == 10 else H_)
                fl['label'] = lb; fl['doors'] = [{**d, 'label': name} for d in fl['doors']]
                if n == 10: fl['height'] = round(H_ / 2 + TOP_H, 3)
                if n == 1: storeroom(fl, s, box, unary_union)
                else:
                    for r, h, room in tower_toilet(s, name): fl['furniture'].append({'r': r, 'y': [0, h], 'm': 'white', 'room': room}); fl['furnitureBlocks'] += [r] if h > .5 else []
                    fl['sills'] += [{'rect': r, 'top': 2.0, 'low': True} for r in tower_stalls(s)]
                upper.append(fl)
    # Photos: the top storey stands out over the windows on a front beam with ribs at the window piers; lintels close the passages above.
    lt = level(order[-1]); over = O_[order[-1]].difference(O_[order[-2]].buffer(.01, join_style=2)); over = unary_union([g for g in parts(over) if g.area > 1])
    if o == ADM: over = over.difference(unary_union(_A_TOWERS).buffer(.01, join_style=2))
    bx = lambda r, y0, y1, m='outer': site['boxes'].append({'r': [round(v, 3) for v in r], 'y': [round(y0, 3), round(y1, 3)], 'm': m})
    for g in parts(over):
        x0, y0, x1, y1 = g.bounds; ax = 1 if o == ADM else 0                  # runs along v at 行政大樓, along u at the wings
        front = [x0, y0, x0 + .25, y1] if o == ADM else [x0, y1 - .25, x1, y1] if o == LIB else [x0, y0, x1, y0 + .25]
        bx(front, lt - SOFFIT, lt)
        for c in np.arange(math.ceil((g.bounds[ax] + .3) / 1.6 - .5) * 1.6 + (0 if o == ADM else .8), g.bounds[ax + 2] - .25, 1.6):
            r = [x0, y0, x1, y1]; r[ax], r[ax + 2] = c - .1, c + .1; bx(r, lt - .55, lt - .01)
    # The slab edges are floor-coloured: a thin white strip covers them on every outer face.
    for f, lv in [*((f, level(f)) for f in order[1:]), (order[-1], lt + TOP_H)]:
        for g in parts(O_[f]):
            ring = coords(g)
            for a, b in zip(ring, ring[1:] + ring[:1]): bx([min(a[0], b[0]) - .006, min(a[1], b[1]) - .006, max(a[0], b[0]) + .006, max(a[1], b[1]) + .006], lv - SLAB - .01, lv + (.004 if lv > level(f) else -.004))
    if o == ADM:
        for tw in _A_TOWERS:                                                  # the pylons: plain white faces, floors half a storey off
            x0, y0, x1, y1 = tw.bounds; bx([x0 - .014, y0 - .012, x0 + .01, y1 + .012], 0, lt - .02)
            for n in range(1, 11): z = L1 - H_ / 2 + H_ * (n - 1); [bx([x0, v - .012, -9.6, v + .012], z - SLAB - .01, z + .004) for v in (y0, y1) if z > 0]
        for u in (-1.312, 1.09):                                              # parapets of the open walk on the bridges
            for a, b in ((-43.6, -20.8), (20.8, 42.7)): bx([u, a, u + .222, b], level('4F'), level('4F') + DECK_RAIL + .01)
    if o == ADM: bx([-9.59, -6.25, 9.59, 6.25], PASS_TOP[o], level('3F') - SLAB + .01)
    else: bx(flip(o, [-28.65, -6.39, -19.35, 6.39]), PASS_TOP[o], level('3F') - SLAB + .01)
    all_fl = floors + upper; top = O_[order[-1]]; roof = unary_union([top, *(_A_TOWERS if o == ADM else [])]).buffer(.006, join_style=2).buffer(-.006, join_style=2)
    for a, b in zip(order, order[1:]):
        Q = O_[a].difference(O_[b]).buffer(-.02).buffer(.02, join_style=2)
        if a == 'B1': continue
        if o == ADM: Q = Q.difference(unary_union([*_A_TOWERS, *links('4F')])); Q = Q.difference(_A_PASS) if a == '1F' else Q
        if Q.area > .5: exposed.append({'level': level(b), 'triangles': tris(Q)})
    union = unary_union([*O_.values(), roof, *(_LANDINGS if o == ADM else []), *([_A_PASS.intersection(_A_BODY)] if o == ADM else [])]).buffer(.012, join_style=2).buffer(-.012, join_style=2)
    if o == ADM:                                                              # stair and lift houses on the roof (屋頂平面圖)
        rl = round(level('10F') + TOP_H, 3)
        for s in (-1, 1): site['boxes'].append({'r': [-9.6, -11.35, 4.5, -6.25] if s < 0 else [-9.6, 6.25, 4.5, 11.35], 'y': [round(rl - .02, 3), round(rl + 2.9, 3)], 'm': 'outer'})
    for f in all_fl: finish(f); f.pop('_P')
    labels = [f['label'] for f in all_fl]
    out = {'version': 2, 'building': int(o), 'key': key, 'signText': {ADM: '樓大政行', LIB: '館書圖', EDU: '樓大育教'}[o], 'sign': None, 'floorHeight': H_, 'slab': SLAB, 'transform': T,
           'palette': {'outer': '#f1ede3', 'trim': '#cfc6b4', 'frame': '#4a4038', 'glassOutside': '#39443f'}, 'parapet': round(PARAPET[o] - level(order[-1]) - TOP_H, 3),
           'finish': {'wall': '#ece6d6', 'paint': {'floors': labels, 'color': '#d9d2c3'}, 'skirting': '#2c2d30', 'skirtingHeight': .1, 'tile': .6, 'ceilingHeight': 3.05, 'ceilingPanel': .6},
           'outline': coords(max(parts(union), key=lambda g: g.area)), 'elevators': LIFTS[o], 'towerOutline': coords(max(parts(roof), key=lambda g: g.area)), 'exposedRoofs': exposed,
           'source': {'plan': 'https://c.nknu.edu.tw/affair/Page.aspx?PN=117&SN=16&Kind=maintain', 'walls': f'campuses/heping/buildings/{o}/walls.json', 'basis': '牆、門、窗、樓梯、廁所取自校方各層平面圖線稿（scripts/extract-heping-walls.py）。',
                      'photos': 'https://c.nknu.edu.tw/affair/Page.aspx?PN=174&SN=259&Kind=dbhp', 'approximate': '層高 3.6 m、窗、底梁、女兒牆與穿堂高度由校方完工照反算（約 ±0.1 m）；頂樓屋面高度、材質、家具為模型近似。' + ('10F 無線稿，依既有房間表與 9F 核心推定。' if o == ADM else '')},
           'floors': floors, 'upperFloors': upper, 'facade': {}, 'roofTriangles': tris(roof), 'roofLevel': round(level(order[-1]) + TOP_H, 3), 'solidAbove': None, 'site': site}
    sg = SIGN[o]; out['sign'] = {'a': world(sg[0]), 'b': world(sg[1]), 'outside': world(sg[2]), 'level': sg[3], 'width': sg[4], 'letters': '#8c3227'}
    (HP / o / 'interior.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(key, ', '.join(f"{f['label']} w{len(f['walls'])} d{len(f['doors'])} g{len(f['windows'])}" for f in floors))


if __name__ == '__main__':
    from multiprocessing import Pool
    with Pool(3) as pool: pool.starmap(build, [(o, sys.argv[1] if len(sys.argv) > 1 else None) for o in (ADM, LIB, EDU)], 1)

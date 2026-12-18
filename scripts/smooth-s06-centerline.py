"""Round the remaining S06 (詠霽路, 293423729) centre-line corners (user 2026-12-11).

The prepared S06 line still had hard corners: 19° at the footway node [-204.8,-120.4] (396000113) and a
zig-zag of 9-14° turns around the S21 node left by scripts/widen-swallow-frontage.py, and an 11° corner
where S06 continues as S07 in front of 歸燕食巢. The user asked that
roads always turn in arcs. A local least-squares fairing (second differences + a pull towards the old
points) smooths only the window around each corner; the S05 junction start, the S21 node
([-217.2,-68.7]), the S06/S07 node and the S22 branch node ([-254.5,-29.5]) keep their exact positions, so every other road keeps its joints.
The footway 396000113 follows the moved S06 point. Idempotent: the original lines stay in
beforeS06Smoothing.
"""
import json, math
from pathlib import Path
import numpy as np

root = Path(__file__).resolve().parents[1]
path = root / 'data/campus.json'
c = json.loads(path.read_text())
S06, S07, FOOT = 293423729, 382869349, 396000113
road = next(r for r in c['roads'] if r['osm'] == S06)
s07 = next(r for r in c['roads'] if r['osm'] == S07)
s07.setdefault('beforeS06Smoothing', {k: s07[k] for k in ('line', 'preservedLine') if k in s07})
foot = next(r for r in c['roads'] if r['osm'] == FOOT)
road.setdefault('beforeS06Smoothing', {k: road[k] for k in ('line', 'preservedLine') if k in road})
foot.setdefault('beforeS06Smoothing', {k: foot[k] for k in ('line', 'preservedLine', 'sourceLine') if k in foot})
S21, S22 = [-217.2, -68.7], [-254.5, -29.5]
src06 = [list(p) for p in road['beforeS06Smoothing']['line']]
src07 = [list(p) for p in s07['beforeS06Smoothing']['line']]
k22 = src07.index(S22)
# S06 continues as S07 (both 詠霽路) through an 11° corner at their shared node: fair them as one line up to
# the S22 branch node, which keeps its position and tangent.
src = src06 + src07[1:k22 + 1]
foot_node = foot['beforeS06Smoothing']['line'][-1]
# Densify long straight pieces (up to 40 m) to <= 1 m so an arc can form around each corner.
dense = [src[0]]
for q in src[1:]:
    a = dense[-1]; k = max(1, math.ceil(math.dist(a, q) / 1.0))
    dense += [[a[0] + (q[0] - a[0]) * j / k, a[1] + (q[1] - a[1]) * j / k] for j in range(1, k)] + [q]
pts = np.array(dense, float)
n = len(pts)
dist = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))])
s21 = next(i for i, p in enumerate(dense) if p == S21)
k_foot = next(i for i, p in enumerate(dense) if p == foot_node)
k_join = next(i for i, p in enumerate(dense) if p == src06[-1])
near = lambda d: int(np.argmin(abs(dist - d)))
# Windows (index ranges) that are refitted; the two points at each window end stay fixed so the
# curve leaves the untouched line with the same tangent.
WINDOWS = [(near(dist[k_foot] - 30), near(dist[k_foot] + 30)), (near(dist[s21] - 30), n - 1)]
PINNED = {0, s21, k_join, n - 1}
WEIGHTS = [0.002, 0.1]  # pull towards the old points against the curvature energy, per window
# (the second window keeps the map-matched 3.8 m swallow-front offset of scripts/widen-swallow-frontage.py)


def fair(p, lo, hi, WEIGHT):
    """Move each free point only along its normal (shape kept away from the corner, no sliding)."""
    idx = list(range(lo, hi + 1))
    free = [i for i in idx if lo + 1 < i < hi - 1 and i not in PINNED]
    pos = {i: j for j, i in enumerate(free)}
    normal = {}
    for i in free:
        t = p[i + 1] - p[i - 1]; t = t / np.linalg.norm(t); normal[i] = np.array([-t[1], t[0]])
    rows, rhs = [], []
    for i in range(lo + 1, hi):  # spacing-aware second difference
        h0, h1 = np.linalg.norm(p[i] - p[i - 1]), np.linalg.norm(p[i + 1] - p[i])
        coef = ((i - 1, 2 / (h0 * (h0 + h1))), (i, -2 / (h0 * h1)), (i + 1, 2 / (h1 * (h0 + h1))))
        for axis in (0, 1):
            row = np.zeros(len(free)); b = 0.
            for k, w in coef:
                b -= w * p[k][axis]
                if k in pos: row[pos[k]] += w * normal[k][axis]
            rows.append(row); rhs.append(b)
    for i in free:
        row = np.zeros(len(free)); row[pos[i]] = WEIGHT
        rows.append(row); rhs.append(0.)
    sol, *_ = np.linalg.lstsq(np.array(rows), np.array(rhs), rcond=None)
    out = p.copy()
    for i in free: out[i] = p[i] + sol[pos[i]] * normal[i]
    return out


for (lo, hi), w in zip(WINDOWS, WEIGHTS):
    pts = fair(pts, lo, hi, w)

line = [[round(float(x), 4), round(float(z), 4)] for x, z in pts]
for i in PINNED: line[i] = dense[i]
road['line'] = line[:k_join + 1]
road['preservedLine'] = [list(p) for p in road['line']]
s07['line'] = line[k_join:] + [list(p) for p in src07[k22 + 1:]]
s07['preservedLine'] = [list(p) for p in s07['line']]
road['s06Smoothing'] = {
    'reference': '2026-12-11 使用者：道路要以圓弧過渡、不出現稜角。S06 中心線在 396000113 步道節點（19°）與 S21 節點附近（9–14° 鋸齒）做局部平順；S06 與 S07（同為詠霽路）在共用節點的 11° 轉折一併平順到 S22 岔口節點；S05 起點、S21 節點、S06×S07 節點、S22 節點位置不動，原線存 beforeS06Smoothing。',
    'windows': [list(w) for w in WINDOWS], 'weights': WEIGHTS}
new_foot = line[k_foot]
for key in ('line', 'preservedLine', 'sourceLine'):
    if key in foot['beforeS06Smoothing']:
        foot[key] = [list(p) for p in foot['beforeS06Smoothing'][key][:-1]] + [list(new_foot)]


def turns(L):
    out = []
    for i in range(1, len(L) - 1):
        a, b, q = L[i - 1], L[i], L[i + 1]
        t = math.atan2(q[1] - b[1], q[0] - b[0]) - math.atan2(b[1] - a[1], b[0] - a[0])
        t = (t + math.pi) % (2 * math.pi) - math.pi
        seg = (math.dist(a, b) + math.dist(b, q)) / 2
        out.append((abs(math.degrees(t)), seg / abs(t) if t else float('inf'), i))
    return out


line = road['line'][:-1] + s07['line'][:s07['line'].index(S22) + 1]  # the refitted stretch (S07 beyond S22 untouched)
worst = max(turns(line))
tight = min(turns(line), key=lambda t: t[1])
shift = max(math.dist(a, b) for a, b in zip(line, dense))
path.write_text(json.dumps(c, ensure_ascii=False, separators=(',', ':')) + '\n')
print(f'S06 smoothed: max turn {worst[0]:.1f}° at {worst[2]}, tightest radius {tight[1]:.1f} m at {tight[2]}, max shift {shift:.2f} m')

# The S21 junction corner fillets were cut for the old zig-zag: rebuild them (same rule as
# scripts/build-junction-fillets.py, 5 m closing inside a 14 m circle) for the S21 node only.
import sys
sys.path.insert(0, str(root / 'scripts'))
from road_shapes import motor_shape
from shapely.geometry import Point, Polygon
from shapely.ops import unary_union
from shapely import constrained_delaunay_triangles
circle = Point(S21).buffer(14, quad_segs=16)
pavement = motor_shape()
landmarks = unary_union([Polygon(a['ring']).buffer(.2) for a in c['places'] + c['buildings'] if a.get('height')])
patch = pavement.buffer(5, quad_segs=16).buffer(-5, quad_segs=16).difference(pavement).intersection(circle).difference(landmarks)
pieces = [q for q in (list(patch.geoms) if hasattr(patch, 'geoms') else [patch]) if q.geom_type == 'Polygon' and q.area > .01]
c['junctionFillets'] = [f for f in c['junctionFillets'] if not (f['id'].startswith('junction-fillet-') and '-swallow' not in f['id'] and Polygon(f['ring']).intersects(circle))]
r6 = lambda q: [[round(x, 6), round(z, 6)] for x, z in list(q.coords)[:-1]]
for i, q in enumerate(pieces):
    c['junctionFillets'].append({'id': f'junction-fillet-s21-{i}', 'ring': r6(q.exterior),
                                 'triangles': [r6(t.exterior) for t in constrained_delaunay_triangles(q).geoms if t.area > 1e-5]})
path.write_text(json.dumps(c, ensure_ascii=False, separators=(',', ':')) + '\n')
print('S21 junction fillets rebuilt:', [round(q.area, 2) for q in pieces])

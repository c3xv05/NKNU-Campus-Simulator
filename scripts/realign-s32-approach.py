"""Move S26, S27, S28 and S32 (south of 高斯 / 寰宇) onto the 2023 orthophoto roads (user 2026-12-23, option C+).

Measured centre lines are in facilities/plaza-south/layout.json `roads`. S26 / S28 / S32 become one smooth curve;
S27 moves east and is widened, its S05 node stays. The S05 centre
line keeps its shape: the junction is only a new point on it. The footpath 742398750 starts at the S28 / S32 node.
Corner fillets are rebuilt for the junctions of these roads only, by the rule of build-junction-fillets.py.
Idempotent (originals in beforeApproachRealign). Afterwards: build-plaza-south.py and the derived data inside the
window printed at the end; see facilities/plaza-south/README.md.
"""
import json, math
from pathlib import Path
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
from road_shapes import motor_shape

ROOT = Path(__file__).resolve().parents[1]
PATH = ROOT / 'data/campus.json'
S05, S26, S27, S28, S32, FOOT = 218881800, 418049573, 418049574, 418049575, 495017564, 742398750
c = json.loads(PATH.read_text())
L = json.loads((ROOT / 'facilities/plaza-south/layout.json').read_text())['roads']
R = {r['osm']: r for r in c['roads'] if r['osm'] in (S05, S26, S27, S28, S32, FOOT)}
for r in R.values():
    r.setdefault('beforeApproachRealign', {k: r[k] for k in ('line', 'sourceLine', 'preservedLine', 'width', 'buildingBypass', 'beforeBuildingBypass') if k in r})
old = {k: r['beforeApproachRealign'] for k, r in R.items()}
# The former detour round the old Gauss outline is superseded.
for r in R.values():
    r.pop('buildingBypass', None), r.pop('beforeBuildingBypass', None)


def spline(points, step=1.0):
    """Centripetal Catmull-Rom through the measured points, resampled evenly: bends are arcs, never corners."""
    p = [tuple(a) for a in points]
    p = [(2 * p[0][0] - p[1][0], 2 * p[0][1] - p[1][1]), *p, (2 * p[-1][0] - p[-2][0], 2 * p[-1][1] - p[-2][1])]
    out = []
    for a, b, d, e in zip(p, p[1:], p[2:], p[3:]):
        t = [0]
        for u, v in ((a, b), (b, d), (d, e)):
            t.append(t[-1] + math.sqrt(math.dist(u, v)))
        mix = lambda u, v, s0, s1, s: tuple((u[i] * (s1 - s) + v[i] * (s - s0)) / (s1 - s0) for i in (0, 1))
        n = max(2, math.ceil(math.dist(b, d) / step))
        for k in range(n):
            s = t[1] + (t[2] - t[1]) * k / n
            q1, q2, q3 = mix(a, b, t[0], t[1], s), mix(b, d, t[1], t[2], s), mix(d, e, t[2], t[3], s)
            out.append(mix(mix(q1, q2, t[0], t[2], s), mix(q2, q3, t[1], t[3], s), t[1], t[2], s))
    return [[round(x, 4), round(z, 4)] for x, z in [*out, p[-2]]]


# A point exactly on the S05 centre line; its shape does not change.
s05 = [list(p) for p in old[S05]['line']]
at = LineString(s05).project(Point(L['s05Node']))
J = [round(v, 4) for v in LineString(s05).interpolate(at).coords[0]]
i = next(i for i in range(1, len(s05)) if LineString(s05[:i + 1]).length > at)
R[S05]['line'] = s05[:i] + [J] + s05[i:]
if 'sourceLine' in old[S05]:
    src = [list(p) for p in old[S05]['sourceLine']]
    d = LineString(src).project(Point(J))
    k = next(k for k in range(1, len(src)) if LineString(src[:k + 1]).length > d)
    R[S05]['sourceLine'] = src[:k] + [J] + src[k:]

K, M = L['s27Node'], L['bend']
through = spline([J, *L['s26'], K, *L['s28'], M, *L['s32']])
cut = [through.index(p) for p in (K, M)]
R[S05]['preservedLine'] = [list(p) for p in R[S05]['line']]   # prepareRoadCurves keeps the rounded line and its new node
lines = {S26: through[:cut[0] + 1], S28: through[cut[0]:cut[1] + 1], S32: through[cut[1]:]}
was = [list(p) for p in old[S27]['line']]
lines[S27] = spline([K, *L['s27'], *was[-2:]])   # its S05 node and last straight stay
foot = [list(p) for p in old[FOOT]['line'] if p[1] < -166.5]
lines[FOOT] = [M, *foot]
for k, line in lines.items():
    r = R[k]
    r.update(line=line, sourceLine=[list(p) for p in line], preservedLine=[list(p) for p in line], curvesPrepared=True)
    if k != FOOT:
        r.update(width=L['width'], plainEdges=True)   # no painted edge lines on the orthophoto
    r['approachRealign'] = {'reference': L['reference']}

# Fillets: replace those of the former and new junctions of these roads.
former = [Point(p) for p in ((-64.8, -162.4), (-87.6, -155), (-124, -147.5))]
nodes = [Point(p) for p in (J, K, was[-1])]
near = unary_union([p.buffer(16) for p in former + nodes])
c['junctionFillets'] = [f for f in c['junctionFillets'] if not (f['id'].startswith(('junction-fillet-', 's32-approach-')) and Polygon(f['ring']).buffer(0).intersects(near))]
PATH.write_text(json.dumps(c, ensure_ascii=False, separators=(',', ':')) + '\n')
pave = motor_shape()
rad = L['filletRadius']
marks = unary_union([Polygon(a['ring']).buffer(.2) for a in c['places'] + c['buildings'] if a.get('height')])
# overlaps the carriageway by 15 cm, so no hairline is left between the pieces
patch = pave.buffer(rad, quad_segs=16).buffer(-rad, quad_segs=16).difference(pave)
patch = unary_union([p for p in getattr(patch, 'geoms', [patch]) if p.area > .04]).buffer(.15, join_style=2).intersection(pave.buffer(rad, quad_segs=16).buffer(-rad, quad_segs=16)).intersection(unary_union([p.buffer(14, quad_segs=16) for p in nodes])).difference(marks)
n = 0
for p in (patch.geoms if hasattr(patch, 'geoms') else [patch]):
    if p.geom_type != 'Polygon' or p.area < .04 or p.interiors:
        continue
    ring = lambda g: [[round(x, 6), round(z, 6)] for x, z in list(g.exterior.coords)[:-1]]
    c['junctionFillets'].append({'id': f's32-approach-{n}', 'ring': ring(p), 'triangles': [ring(t) for t in constrained_delaunay_triangles(p).geoms if t.area > 1e-5]})
    n += 1
PATH.write_text(json.dumps(c, ensure_ascii=False, separators=(',', ':')) + '\n')
print('S26/S28/S32 length %.1f m, %d fillets, S05 node %s' % (LineString(through).length, n, J))

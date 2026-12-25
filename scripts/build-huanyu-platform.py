"""Huanyu's west 2F access from S06: forecourt, bridge, planter and rails (user street-view photos 2026-12-24).
Measured in Huanyu drawing metres [lx, ly] (facade line ly = -21.17, road side negative); the road side follows the S06 sidewalk.
Writes campus.huanyuAccess only. Afterwards run build-huanyu-interior.py if the bridge moves, and build-building-catalog.py."""
import json, math
from pathlib import Path
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union, polygonize
from shapely import constrained_delaunay_triangles, set_precision
root = Path(__file__).resolve().parents[1]
c = json.loads((root / 'data/campus.json').read_text()); L = json.loads((root / 'facilities/huanyu-platform/layout.json').read_text())
T = json.loads((root / 'buildings/huanyu/interior.json').read_text())['transform']
W = lambda p: (T['a'] * p[0] - T['b'] * p[1] + T['tx'], T['b'] * p[0] + T['a'] * p[1] + T['tz'])
R = lambda r: Polygon([W(p) for p in ((r[0], r[1]), (r[2], r[1]), (r[2], r[3]), (r[0], r[3]))])
co = lambda r: [[round(x, 6), round(z, 6)] for x, z in list(r.coords)[:-1]]
b = next(b for b in c['places'] if b['osm'] == L['building']); p, q = b['ring'][L['frontEdge']], b['ring'][(L['frontEdge'] + 1) % len(b['ring'])]
entry = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]

# The S06 sidewalk's inner edge along the forecourt.
road = next(r for r in c['roads'] if r['osm'] == L['road']); line = LineString(road['line']); off = road['width'] / 2 + 3.6
def edge(d):
    v, a, e = line.interpolate(d), line.interpolate(d - .1), line.interpolate(d + .1); l = math.hypot(e.x - a.x, e.y - a.y); nx, nz = -(e.y - a.y) / l, (e.x - a.x) / l
    if (entry[0] - v.x) * nx + (entry[1] - v.y) * nz < 0: nx, nz = -nx, -nz
    return (v.x + nx * off, v.y + nz * off)
mid = line.project(Point(entry)); walk = [edge(mid + i * .5) for i in range(-60, 61)]
C, B = L['court'], L['bridge']
inside = Polygon(walk + [W((C[0] - 20, 5)), W((C[2] + 20, 5))] if W((C[0] - 20, 5))[1] and walk[-1][1] > walk[0][1] else walk + [W((C[2] + 20, 5)), W((C[0] - 20, 5))]).buffer(0)
court = R([C[0], C[1] - 15, C[2], C[3]]).intersection(inside); bridge = R([B[0], C[3], B[2], B[3]])
deck = set_precision(unary_union([court, bridge]).buffer(0), 1e-6)
assert deck.geom_type == 'Polygon'
stations = [{'edge': [round(v, 7) for v in s]} for s in walk if deck.buffer(1e-4).contains(Point(s))]

# Planter wall (world metres, from both photos): wall, seat arc, wall.
P = L['planter']; w0, a0, top, a1, w1 = P['start'], P['arc'][0], P['arc'][1], P['arc'][2], P['end']
def arc(p, m, q, n=14):
    D = 2 * (p[0] * (m[1] - q[1]) + m[0] * (q[1] - p[1]) + q[0] * (p[1] - m[1])); s = [v[0] ** 2 + v[1] ** 2 for v in (p, m, q)]
    x = (s[0] * (m[1] - q[1]) + s[1] * (q[1] - p[1]) + s[2] * (p[1] - m[1])) / D; z = (s[0] * (q[0] - m[0]) + s[1] * (p[0] - q[0]) + s[2] * (m[0] - p[0])) / D
    g = [math.atan2(v[1] - z, v[0] - x) for v in (p, m, q)]; r = math.hypot(p[0] - x, p[1] - z); turn = lambda t: (t % (2 * math.pi))
    span = turn(g[2] - g[0]); span = span if turn(g[1] - g[0]) < span else span - 2 * math.pi
    return [[round(x + r * math.cos(g[0] + span * i / n), 4), round(z + r * math.sin(g[0] + span * i / n), 4)] for i in range(n + 1)]
seat = arc(a0, top, a1); wall = [w0, *seat, w1]; bed = Polygon(wall + P['back']); assert bed.is_valid
pillar = W(L['pillar']['at'])

# Paving regions; one shared noding keeps their seams closed.
south = [s for s in walk if s[1] > w0[1]]; terrace = Polygon([w0, *seat, w1, pillar, W((C[0], L['pillar']['at'][1])), W((C[0] - 5, L['pillar']['at'][1] - 3)), *reversed(south)]).buffer(0).intersection(deck)
E = L['border']; N = L['bayLine']; far = -70
bay = R([N, far, C[2] + 1, C[3]]).intersection(deck).difference(terrace)
border = unary_union([R([N - E, far, N, C[3]]), R([C[0], C[3] - E, N, C[3]])]).intersection(court).difference(unary_union([terrace, bay]))
strip = unary_union([R([N - E - .14, far, N - E, C[3] - E]), R([C[0], C[3] - E - .14, N - E, C[3] - E])]).intersection(court).difference(unary_union([terrace, bay, border]))
slab = deck.difference(unary_union([terrace, bay, border, strip]))
regions = {'terrace': terrace, 'bay': bay, 'border': border, 'strip': strip, 'slab': slab}
lines = [deck.exterior] + [g.boundary for g in regions.values()]; x0, z0, x1, z1 = deck.bounds; step = 1.25
for i in range(math.floor(x0 / step), math.ceil(x1 / step) + 1): lines.append(LineString([(i * step, z0 - 1), (i * step, z1 + 1)]))
for i in range(math.floor(z0 / step), math.ceil(z1 / step) + 1): lines.append(LineString([(x0 - 1, i * step), (x1 + 1, i * step)]))
triangles = {k: [] for k in regions}
for cell in polygonize(unary_union([set_precision(l, 1e-5) for l in lines])):
    m = cell.representative_point()
    if not deck.contains(m): continue
    k = min(regions, key=lambda k: regions[k].distance(m))
    triangles[k] += [co(t.exterior) for t in constrained_delaunay_triangles(cell).geoms if t.area > 1e-7]

mouth = W((-19.87, 0)); start = min((s for s in walk), key=lambda s: LineString([W((-19.87, -60)), W((-19.87, -20))]).distance(Point(s)))
half = (B[2] - B[0]) / 2; m = (B[0] + B[2]) / 2; r = L['rails']; w = lambda l: [[round(v, 4) for v in W(p)] for p in l]
out = {**{k: L[k] for k in ('building', 'entranceFloor', 'frontEdge', 'road', 'reference')}, 'shape': 'forecourt', 'entry': entry, 'ring': co(deck.exterior),
       'bar': {'ring': co(court.exterior), 'stations': stations, 'slope': {'origin': [round(v, 6) for v in W((0, L['slope'][0]))], 'direction': [-T['b'], T['a']], 'length': round(L['slope'][1] - L['slope'][0], 4)}},
       'ramp': {'line': [[round(v, 6) for v in start], entry], 'width': round(2 * half, 3), 'ring': [[round(v, 6) for v in W(p)] for p in ((B[0], C[3]), (B[2], C[3]), (B[2], B[3]), (B[0], B[3]))]},
       'triangles': triangles, 'footprints': [co(t.exterior) for t in constrained_delaunay_triangles(deck).geoms if t.area > 1e-7],
       'rails': {k: [w(l) for l in v] for k, v in r.items()}, 'zigzag': {'line': w(L['zigzag']['line']), 'profile': L['zigzag']['profile']},
       'pillar': {**L['pillar'], 'at': [round(v, 4) for v in pillar]}, 'planter': {**{k: P[k] for k in ('heights', 'soil', 'thickness', 'backHeight')}, 'wall': wall, 'back': P['back'], 'bed': co(bed.exterior), 'plants': P['plants'], 'lamp': P['lamp']},
       'yellow': w(L['yellow']), 'axis': [T['a'], T['b']]}
c['huanyuAccess'] = out
(root / 'data/campus.json').write_text(json.dumps(c, ensure_ascii=False, separators=(',', ':')) + '\n')
print('Huanyu forecourt', round(deck.area, 1), 'm2;', {k: round(g.area, 1) for k, g in regions.items()}, 'stations', len(stations), 'bed', round(bed.area, 1), 'mesh', round(sum(Polygon(t).area for v in triangles.values() for t in v), 1))

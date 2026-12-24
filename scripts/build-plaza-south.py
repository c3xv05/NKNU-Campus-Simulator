"""Central plaza, south opening: straight tiled walk, planting beds, asphalt forecourt and plaza lawns.

Splices only this zone into data/campus.json (the full courtyard chain is not a fixed point of the committed data)
and is idempotent. build-campus-corridors.py calls it last, so a full rebuild keeps this layout. Source, sizes and
what is an approximation: facilities/plaza-south/README.md and layout.json.
"""
import json
import math
from pathlib import Path
from shapely.geometry import Polygon, Point, box
from shapely.ops import unary_union
from shapely import constrained_delaunay_triangles, set_precision
import subprocess

root = Path(__file__).resolve().parents[1]
load = lambda p: json.loads((root / p).read_text())
c, L = load('data/campus.json'), load('facilities/plaza-south/layout.json')
T = load('buildings/zhili/building.json')['geometry']['drawingFootprint']['transform']


def world(u, v):
    return (T['a'] * u - T['b'] * v + T['tx'], T['b'] * u + T['a'] * v + T['tz'])


def shape(points):
    return Polygon([world(*p) for p in points])


def spline(points, n=6):
    """Catmull-Rom through the given points: kerbs and lawn edges turn in arcs, not corners."""
    q = [points[0], *points, points[-1]]
    out = []
    for a, b, d, e in zip(q, q[1:], q[2:], q[3:]):
        for k in range(n):
            t = k / n
            out.append(tuple(.5 * (2 * b[i] + (d[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * d[i] - e[i]) * t * t + (3 * b[i] - a[i] - 3 * d[i] + e[i]) * t ** 3) for i in range(2)))
    return [*out, tuple(points[-1])]


def rect(u, v):
    return shape([(u[0], v[0]), (u[1], v[0]), (u[1], v[1]), (u[0], v[1])])


def coords(ring):
    return [[round(x, 7), round(z, 7)] for x, z in list(ring.coords)[:-1]]


def polygons(p, least=1e-6):
    return [a for a in (list(p.geoms) if hasattr(p, 'geoms') else [p]) if a.geom_type == 'Polygon' and a.area > least]


def regions(p):
    return [[coords(a.exterior), *[coords(h) for h in a.interiors]] for a in polygons(p)]


def triangles(p):
    return [coords(t.exterior) for a in polygons(p) for t in constrained_delaunay_triangles(a).geoms if t.area > 1e-7]


def union(rs):
    return unary_union([Polygon(r[0], r[1:]) for r in rs]).buffer(0)


def tessellate(p, step, diagonal=False):
    out = []
    w, n, e, s = p.bounds
    for i in range(math.floor(w / step), math.ceil(e / step)):
        for j in range(math.floor(n / step), math.ceil(s / step)):
            x, z = i * step, j * step
            for cell in ([Polygon([(x, z), (x + step, z), (x, z + step)]), Polygon([(x + step, z + step), (x, z + step), (x + step, z)])]
                         if diagonal else [box(x, z, x + step, z + step)]):
                out.extend(triangles(p.intersection(cell)))
    return out


js = """import fs from 'node:fs';import{createRoadNetwork}from'./roads.js';import{pavementIndex}from'./pavement.js';const c=JSON.parse(fs.readFileSync('data/campus.json')),n=createRoadNetwork(c.roads,()=>0,JSON.parse(fs.readFileSync('data/road-tags.json')),{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets});process.stdout.write(JSON.stringify(pavementIndex(n).all.filter(a=>!a.actual).map(a=>a.points)));"""
near = box(-160, -200, -95, -145)
motor = unary_union([set_precision(q, .0001) for p in json.loads(subprocess.check_output(['node', '--input-type=module', '-e', js], cwd=root))
                     for q in [Polygon(p).buffer(0)] if q.area > 1e-7 and q.intersects(near)])

court = c['courtyard']
floors = court['floorRegions']
huanyu = Polygon(load('buildings/huanyu/interior.json')['site']['groundOutline']).buffer(0)
gauss_int = load('buildings/gauss/interior.json')
gauss = unary_union([Polygon(gauss_int['site']['groundOutline']).buffer(0)] +
                    [Polygon(b['ring']) for b in c['places'] if b['osm'] == 444867692])
buildings = huanyu.union(gauss)
stairs = unary_union([Polygon(s['ring']) for s in c['levelLink']['stairs']])

# 1. The lower plaza ends in one straight edge across the opening; the scraps of the former curved ramp go.
W = L['walk']
top = W['u'][1]
first = 'southAccess' not in court   # the courtyard chain rebuilds `courtyard` from scratch; a splice on top of this layout keeps the edge as cut
lower = union(floors['lower'])
if first:
    E = L['eastEdge']   # close the slits between the plaza, the Gauss stair and the stepped planters
    fill = unary_union([rect([top, top + 1.8], [W['v'][0], 30.5]), rect(E['u'], [30.2, E['v']])]).difference(huanyu).difference(stairs)
    lower = lower.difference(rect([-60, top], [15.9, 30.2])).union(fill).buffer(.004, join_style=2).buffer(-.004, join_style=2)
    lower = union(regions(unary_union(polygons(lower, .01))))
    court['footprints'] += triangles(fill)

# 2. Tiled walk along Huanyu, then the asphalt forecourt down to the road; both follow one height profile.
wall = rect(L['retaining']['u'], L['retaining']['v'])
walk = rect(W['u'], W['v']).difference(huanyu).difference(lower)
joint = [world(W['u'][0], 20.35), world(W['u'][0], W['v'][1])]
yard = Polygon([joint[0], *spline(L['yard']['west']), *spline(L['yard']['east'] + [joint[1]])]).buffer(0).difference(motor.buffer(-.06)).difference(buildings).difference(walk)   # 6 cm under the road edge: no hairline
yard = max(polygons(yard), key=lambda p: p.area)
mid = sum(W['v']) / 2
line = [list(p) for p in L['line']] + [list(world(W['u'][0], mid)), list(world(top, mid))]
line = [[round(x, 7), round(z, 7)] for x, z in line]
both = unary_union([walk, yard]).buffer(0)
common = dict(road=495017564, line=line, width=round(W['v'][1] - W['v'][0], 3), flatEnd=W['flatEnd'], roadInset=2.25, targetFloor=1, linearGrade=True)
blend = both.buffer(L['groundBlend'], join_style=2).difference(both).difference(motor).difference(buildings).difference(wall).difference(stairs)
for key in ('lower', 'upper', 'gaussCourt', 'gaussGarden'):
    blend = blend.difference(lower if key == 'lower' else union(floors[key]))
# nothing beyond the retaining wall: that side is Gauss's sunken garden
blend = blend.difference(rect([-53, top + 8], [L['retaining']['v'][0], 60]))
blend = unary_union(polygons(blend, .01))
tile = dict(id='courtyard-s32', **common, regions=regions(walk), triangles=tessellate(walk, .75), footprints=triangles(walk),
            groundBlend=L['groundBlend'],
            groundBlendPlan=dict(width=L['groundBlend'], rings=[r[0] for r in regions(both)], regions=regions(blend),
                                 triangles=tessellate(blend, 1, True), footprints=triangles(blend) + triangles(wall)))
asphalt = dict(id='courtyard-s32-yard', surface='asphalt', **common, regions=regions(yard), triangles=tessellate(yard, .75), footprints=triangles(yard))
rest = [t for t in c['campusTransitions'] if not t['id'].startswith('courtyard-s32')]
c['campusTransitions'] = [tile, asphalt, *rest]

# 3. Flush lawns, round tree planter and paving bands inside the plaza (positions from the orthophoto).
lawn_old = Polygon(load('facilities/campus-plazas/layout.json')['zhiliHuanyuLawn']['ring']).buffer(0)
tree = Point(world(*L['tree']['center']))
lawns = {k: unary_union(polygons(shape([*spline(r['arc']), *r['rest']]).intersection(lower).difference(buildings), .05)) for k, r in L['lawns'].items()}
green = unary_union([lawn_old, *lawns.values()])
floors['lower'] = regions(lower)
floors['lowerLawn'] = regions(lower.intersection(green).buffer(0))
tri = court['floorTriangles']
tri['lower'] = triangles(lower)
tri['lowerTile'] = triangles(lower.difference(green).buffer(0))
tri['lowerLawn'] = triangles(lower.intersection(green).buffer(0))


def spots(cfg):
    lo, hi = cfg['u']
    n = max(1, round((hi - lo) / cfg['step']))
    out = []
    for i in range(n + 1):
        k = math.sin((i + 1) * 12.9898 + cfg['v'] * 7.13) * 43758.5453
        k -= math.floor(k)
        x, z = world(lo + (hi - lo) * i / n, cfg['v'] + (k - .5) * .22)
        out.append([round(x, 3), round(z, 3), round(cfg['size'] * (.86 + .28 * k), 3), *([cfg['top']] if 'top' in cfg else [])])   # 4th: soil height above the lower plaza
    return out


def kerb_lines(p, other):
    """Outline of p where it borders planting: not the walk/forecourt joint, plaza, walls or road."""
    skip = unary_union([other, lower, buildings, motor]).buffer(.06)
    out = []
    for q in polygons(p):
        rest = q.exterior.difference(skip)
        for g in (rest.geoms if hasattr(rest, 'geoms') else [rest]):
            pts = list(g.coords)
            out += [[[round(v, 4) for v in a], [round(v, 4) for v in b]] for a, b in zip(pts, pts[1:]) if math.dist(a, b) > .02]
    return out


def slats(b):
    """Dark .34 m strips every .8 m, across v (or along it where the band turns)."""
    (u0, u1), (v0, v1) = b['u'], b['v']
    lo, hi = (u0, u1) if b.get('across') else (v0, v1)
    for i in range(int((hi - lo) / .8 + 1e-6)):
        t = lo + .8 * i
        r = ((t, v0), (t + .34, v0), (t + .34, v1), (t, v1)) if b.get('across') else ((u0, t), (u1, t), (u1, t + .34), (u0, t + .34))
        yield [[round(q, 4) for q in world(*p)] for p in r]


M = L['motifs']
grid = [M['u'][0] + (M['u'][1] - M['u'][0]) * i / (M['count'] - 1) for i in range(M['count'])]
square = lambda u, v, h: [[round(q, 4) for q in world(u + a * h, v + b * h)] for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
court['southAccess'] = dict(
    reference=L['reference'],
    mouthCut=L['mouthCut'],
    kerbs={'courtyard-s32': kerb_lines(walk, yard), 'courtyard-s32-yard': kerb_lines(yard, walk)},
    retaining=dict(ring=coords(wall.exterior), above=L['retaining']['above']),
    fascia=[dict(line=[[round(q, 4) for q in world(*p)] for p in f['line']], **{k: v for k, v in f.items() if k != 'line'}) for f in L['fascia']],
    lawnEdges=[r[0] for g in lawns.values() for r in regions(g)],
    tree=dict(center=[round(tree.x, 4), round(tree.y, 4)], radius=L['tree']['radius'], height=L['tree']['height']),
    slats=[slat for b in L['bands'] for slat in slats(b)],
    terrace=[[round(q, 4) for q in world(L['terrace']['u'][a], L['terrace']['v'][b])] for a, b in ((0, 0), (1, 0), (1, 1), (0, 1))],
    trees=[dict(at=[round(q, 3) for q in world(*t['at'])], size=t['size'], kind=t['kind'], top=t.get('top', 0)) for t in L['trees']],
    motifs=[dict(frame=square(u, M['v'], M['size'] / 2), inner=square(u, M['v'], M['size'] / 2 - .22), core=square(u, M['v'], .34)) for u in grid],
    shrubs=[s for cfg in L['shrubs'] for s in spots(cfg)] + [[*(round(q, 3) for q in world(u, v)), size] for u, v, size in L['shrubPoints']])
(root / 'data/campus.json').write_text(json.dumps(c, ensure_ascii=False, separators=(',', ':')) + '\n')
print('Built plaza south opening: walk %.1f m², forecourt %.1f m², lawns %s m²' % (walk.area, yard.area, {k: round(g.area, 1) for k, g in lawns.items()}))

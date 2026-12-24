"""Upper plaza (中央廣場上層, Zhili 2F = Huanyu 2F) edge railings, planting, tree beds and shade sail -> data/plaza-upper.js.

Railing lines are DERIVED: every free edge of the upper plaza and of Huanyu's 2F deck that is not beside a building or a planter.
Source, user photo and approximations: facilities/plaza-upper/README.md. Rerun after the upper plaza floor, the Zhili 2F planters
(campus.zhiliCurbCuts.plaza), the Huanyu 2F deck or campus.huanyuAccess change. Only data/plaza-upper.js is written."""
import json
from pathlib import Path
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import unary_union, linemerge

root = Path(__file__).resolve().parents[1]
load = lambda p: json.loads((root / p).read_text())
L, c, zhili, huanyu = load('facilities/plaza-upper/layout.json'), load('data/campus.json'), load('buildings/zhili/interior.json'), load('buildings/huanyu/interior.json')
T, H = zhili['transform'], huanyu['transform']
to_d = lambda p: (T['a'] * (p[0] - T['tx']) + T['b'] * (p[1] - T['tz']), -T['b'] * (p[0] - T['tx']) + T['a'] * (p[1] - T['tz']))
def to_w(p, t=T): return [round(t['a'] * p[0] - t['b'] * p[1] + t['tx'], 4), round(t['b'] * p[0] + t['a'] * p[1] + t['tz'], 4)]
hy = lambda p: to_d(to_w(p, H))
parts = lambda G, kind: [g for g in getattr(G, 'geoms', [G]) if g.geom_type == kind and not g.is_empty]
region = lambda R, f: unary_union([Polygon([f(p) for p in r[0]], [[f(p) for p in h] for h in r[1:]]).buffer(0) for r in R])
ring = lambda P: [to_w(p) for p in list(P.exterior.coords)[:-1]]
second = lambda d: next(f for f in d['floors'] if f['label'] == '2F')

upper = region(c['courtyard']['floorRegions']['upper'], to_d)
zo, ho = Polygon(second(zhili)['outline']).buffer(0), Polygon([hy(p) for p in second(huanyu)['outline']]).buffer(0)
decks = region(second(huanyu)['slab'], hy).difference(ho.buffer(.02))
deck = unary_union([upper, *[g for g in parts(decks.buffer(-.05).buffer(.05), 'Polygon') if g.distance(upper) < .3]]).buffer(.12, join_style=2).buffer(-.12, join_style=2)
deck = max(parts(deck, 'Polygon'), key=lambda g: g.area)
planters = unary_union([Polygon([to_d(p) for p in i['ring']]) for i in c['zhiliCurbCuts']['plaza']['items'] if i['kind'] == 'planter'])

R = L['railing']; half = R['thickness'] / 2
# The drawn wall is one straight line along the south edge: the game floor steps by up to 35 cm there, so the railing base covers the step.
X = L['southEdgeX']
shell = unary_union([Polygon(deck.exterior), box(X, 20.6, 6, 57.76)]).difference(box(-5, 20.6, X, 60)).buffer(.02, join_style=2).buffer(-.02, join_style=2)
edge = max(parts(shell, 'Polygon'), key=lambda g: g.area).exterior.simplify(.08)
inner = Polygon(edge).buffer(-half, join_style=2).exterior
free = inner.difference(unary_union([zo.buffer(half + .14), ho.buffer(half + .14), planters.buffer(half + .02)]))
free = linemerge(free) if free.geom_type != 'LineString' else free
rails = [list(l.simplify(.02).coords) for l in parts(free, 'LineString') if l.length > .5]
rails += [[tuple(p) for p in l] for l in [*L['infill'], L['stairWell']]]   # infill: slot between the NW planter and the classroom wall

# Huanyu's west 2F access from S06 (campus.huanyuAccess): the free sides of the T, never along the sidewalk or on Huanyu's own terrace.
A = c['huanyuAccess']; T_deck = Polygon(A['ring']); walkway = LineString([q['edge'] for q in A['bar']['stations']])
hh = lambda p: (H['a'] * (p[0] - H['tx']) + H['b'] * (p[1] - H['tz']), -H['b'] * (p[0] - H['tx']) + H['a'] * (p[1] - H['tz']))
terrace = Polygon([to_w(p, H) for p in [(-60, -21.25), (30, -21.25), (30, 0), (-60, 0)]])
side = T_deck.buffer(-half, join_style=2).exterior.difference(unary_union([walkway.buffer(half + .05, cap_style=2), terrace]))
side = linemerge(side) if side.geom_type != 'LineString' else side
access = [[[round(v, 4) for v in p] for p in l.simplify(.05).coords] for l in parts(side, 'LineString') if l.length > .5]

E = L['edgeBed']; line = LineString(E['line'])
def strip(a, b):       # band between two offsets measured inward (to the right of the drawn direction or left, whichever lies on the deck)
    s = 1 if deck.contains(line.parallel_offset(1, 'left', join_style=2).interpolate(.5, normalized=True)) else -1
    off = lambda d: line.buffer(s * d, single_sided=True, join_style=2)
    return off(b).difference(off(a).buffer(1e-6)).difference(planters.buffer(.03))
big = lambda G: max(parts(G, 'Polygon'), key=lambda g: g.area)
bed, bench = big(strip(*E['bed'])), big(strip(*E['bench']))

S = L['sheet']; cal = lambda v, k: S[k][1] + (v - S[k][0]) * S[k][2]
beds, trees = [], []
for b in L['treeBeds']:
    (x0, x1), (y0, y1) = [[cal(v, 'x') for v in b['x']], [cal(v, 'y') for v in b['y']]]
    w, h = x1 - x0, y1 - y0; r = min(w, h) / 2; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    core = LineString([(x0 + r, cy), (x1 - r, cy)]) if w > h + .05 else LineString([(cx, y0 + r), (cx, y1 - r)]) if h > w + .05 else Point(cx, cy)
    P = core.buffer(r, quad_segs=6); beds.append({'id': b['id'], 'ring': ring(P), 'inner': ring(P.buffer(-L['treeBed']['rim']))})
    trees += [[*to_w((cal(x, 'x'), cal(y, 'y'))), b['size']] for x, y in b['trees']]

rim = L['hedge']['rim']
hedges = [ring(g) for p in c['zhiliCurbCuts']['plaza']['items'] if p['kind'] == 'planter' for g in parts(Polygon([to_d(q) for q in p['ring']]).buffer(-rim, join_style=2), 'Polygon')]
K = L['canopy']; dx, dz = K['photoOffset']; move = lambda P: [[round(x + dx, 3), round(z + dz, 3), h] for x, z, h in P]
canopy = {'north': move(K['north']), 'south': move(K['south']), 'poles': K['poles'], 'mast': {'foot': [round(K['mast']['foot'][0] + dx, 3), round(K['mast']['foot'][1] + dz, 3)], 'peak': K['mast']['peak']}}

# A post whose sail corner overhangs the edge stands on the deck just inside the railing and leans out to the corner.
from shapely.ops import nearest_points
stand = big(deck.buffer(-.7, join_style=2))
canopy['feet'] = [to_w(nearest_points(stand, Point(to_d(canopy['south' if v else 'north'][-1 if u else 0][:2])))[0].coords[0]) for u, v in K['poles']]

out = {'railing': R, 'rails': [[to_w(p) for p in l] for l in rails], 'stairSide': [to_w(p) for p in L['stairSide']], 'accessRails': access, 'edgeBed': {'ring': ring(bed), 'inner': ring(big(bed.buffer(-E['rim'], join_style=2))), 'height': E['bedHeight']},
       'edgeBench': {'ring': ring(bench), 'height': E['benchHeight']}, 'hedges': hedges, 'hedge': L['hedge'], 'treeBeds': beds, 'treeBed': L['treeBed'], 'trees': trees, 'canopy': canopy}
(root / 'data/plaza-upper.js').write_text('// Generated by scripts/build-plaza-upper.py; do not edit.\nexport const plazaUpper=' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
print('access', [(round(LineString(l).length, 1), l) for l in access])
print('rails', [(round(LineString(l).length, 1), [[round(v, 2) for v in p] for p in l]) for l in rails], '\nhedges', len(hedges), 'beds', len(beds), 'trees', len(trees), 'edge bed', round(bed.area, 1), 'bench', round(bench.area, 1))

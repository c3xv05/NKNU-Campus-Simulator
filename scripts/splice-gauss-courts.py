"""Fit the Central Plaza floors round Gauss to the drawn 1F/2F outlines (buildings/gauss/interior.json, 2026-12-23).

Only the pieces round Gauss change: the lower plaza (= Gauss 2F level: the 接未來廣場 deck over 101, the 陽台 round the garden, the notch at the
north-east exit and the joint with Zhili), the 1F west court and the garden, their triangles, the terrain cuts below them and the solid base.
Run it after scripts/build-plaza-south.py. Running it again gives the same result. scripts/build-teaching-courtyard.py is not needed (and is not idempotent)."""
import json
from pathlib import Path
from shapely.geometry import Polygon, Point, LineString, box
from shapely.ops import unary_union
from shapely import constrained_delaunay_triangles

root = Path(__file__).resolve().parents[1]
load = lambda p: json.loads((root / p).read_text())
campus, gauss, zhili = load('data/campus.json'), load('buildings/gauss/interior.json'), load('buildings/zhili/interior.json')
court, T = campus['courtyard'], gauss['transform']
det = T['a'] ** 2 + T['b'] ** 2
def to_d(p): x, z = p[0] - T['tx'], p[1] - T['tz']; return ((T['a'] * x + T['b'] * z) / det, (-T['b'] * x + T['a'] * z) / det)
def to_w(p): return [round(T['a'] * p[0] - T['b'] * p[1] + T['tx'], 7), round(T['b'] * p[0] + T['a'] * p[1] + T['tz'], 7)]
def polys(P): return [g for g in (P.geoms if hasattr(P, 'geoms') else [P]) if g.geom_type == 'Polygon' and g.area > 1e-4]
def get(regs): return unary_union([Polygon([to_d(p) for p in r[0]], [[to_d(p) for p in h] for h in r[1:]]).buffer(0) for r in regs])
def ring(r): return [to_w(p) for p in list(r.coords)[:-1]]
def regions(P): return [[ring(g.exterior), *[ring(h) for h in g.interiors]] for g in polys(P)]
def triangles(P): return [ring(t.exterior) for g in polys(P) for t in constrained_delaunay_triangles(g).geoms if t.area > 1e-6]
def clean(P): return P.buffer(-.02, join_style=2).buffer(.02, join_style=2)                 # drop slivers under 4 cm

flo = {f['key']: f for f in gauss['floors']}
rooms = {k: unary_union([Polygon(r[0], r[1:]).buffer(0) for r in flo[k]['slab']]) for k in ('1', '2')}
for k in rooms: rooms[k] = unary_union([rooms[k], Polygon(flo[k]['outline'])])          # stair wells are holes of the slab, not of the building
Z1 = unary_union([Polygon(f['outline']).buffer(0) for f in zhili['floors'] if f['label'] in ('B1', '1F')])
# The sloping flower bed beside 丙梯 (2026-11-23) ran on into the old, smaller shell: only the part outside the drawn 1F rooms stays.
beds = [p for p in court['planters'] if p['source'] == 'zhili-bed']
if beds:
    court['planters'] = [p for p in court['planters'] if p['source'] != 'zhili-bed'] + [{**beds[0], 'ring': [to_w(q) for q in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]}
                         for x0, y0, x1, y1 in ((-2.90, 62.45, 1.20, 63.20), (-6.26, 64.10, -3.40, 66.90), (-8.20, 66.55, -6.26, 66.90))]
solid = unary_union([Polygon([to_d(p) for p in s['ring']]) for s in campus['levelLink']['stairs']] + [Polygon([to_d(p) for p in s['ring']]) for s in court.get('planters', [])])
WINDOW = box(-54, 28, 2.2, 63.2)          # nothing outside is touched
old = {k: get(court['floorRegions'][k]) for k in ('lower', 'gaussCourt', 'gaussGarden')}

DECK = unary_union([box(-49.2, 43.0, -39.5, 45.6), box(-45.8, 39.9, -39.5, 48.5), box(-39.6, 45.08, -6.2, 48.5), box(-16.2, 33.6, 1.2, 48.5),
                    box(-6.3, 48.3, -3.3, 52.4), box(-3.5, 48.3, 1.2, 50.9), box(.3, 48.3, 1.2, 62.4), box(1.2, 61.2, 1.42, 62)])      # drawn 2F deck, and the strip to Zhili
joint = Z1.buffer(.6, join_style=2).intersection(rooms['2'].union(rooms['1']).buffer(.6, join_style=2)).intersection(box(-1, 33, 2.2, 62.4))
lower = unary_union([old['lower'], unary_union([DECK, joint]).difference(Z1).difference(solid.difference(box(-16.2, 33.6, -15.9, 45.1)))]).buffer(.001, join_style=2).buffer(-.001, join_style=2).difference(rooms['2'])
lower = unary_union([old['lower'].difference(WINDOW), clean(lower.intersection(WINDOW))]).buffer(.001, join_style=2).buffer(-.001, join_style=2)
ground = unary_union([old['gaussCourt'], box(-30.4, 37.1, -13.9, 48.5), box(-33.35, 45.9, -30.0, 48.5)]).difference(rooms['1']).difference(solid)
court_ = clean(ground)
garden = clean(unary_union([old['gaussGarden'], box(-39.7, 33.5, -30.2, 46.5), box(-52.3, 30.15, -30.2, 33.7)]).difference(rooms['1']).difference(court_).difference(solid).difference(unary_union([Polygon(r[0]) for r in flo['2']['slab']]).intersection(box(-56, 28, -52.1, 30.3))))
court_, garden = max(polys(court_), key=lambda g: g.area), unary_union([g for g in polys(garden) if g.area > 1])

lawn = get(court['floorRegions']['lowerLawn']); R, Tr = court['floorRegions'], court['floorTriangles']
R['lower'], R['gaussCourt'], R['gaussGarden'] = regions(lower), regions(court_), regions(garden)
Tr['lower'], Tr['lowerTile'], Tr['gaussCourt'], Tr['gaussGarden'] = triangles(lower), triangles(lower.difference(lawn).buffer(0)), triangles(court_), triangles(garden)
# Terrain cuts: keep every committed triangle and add what the new floors cover beyond them.
cut = unary_union([Polygon([to_d(p) for p in t]).buffer(0) for t in court['footprints']])
more = clean(unary_union([lower, court_, garden]).intersection(WINDOW).difference(cut.buffer(.002)).difference(solid))
beds_ = unary_union([Polygon([to_d(p) for p in q['ring']]) for q in court['planters'] if q['source'] == 'zhili-bed']).difference(cut.union(more).buffer(.002))
court['footprints'] += triangles(more) + triangles(clean(beds_))
ext = court['zhiliExtension']                                                              # solid base below the plaza: never inside the 1F rooms, the court or the garden
ext['baseRegions'] = regions(clean(get(ext['baseRegions']).difference(unary_union([rooms['1'], court_, garden, box(-16.2, 33.6, -13.9, 39.4)]).buffer(.03, join_style=2)).buffer(-.03, join_style=2).buffer(.03, join_style=2)))
ext['edges'] = [e for e in ext['edges'] if not rooms['2'].buffer(.3).contains(Point([(to_d(e['line'][0])[i] + to_d(e['line'][1])[i]) / 2 for i in (0, 1)]))]
# 2026-12-30: no rim runs on into a room of Huanyu 1F (one stood across classroom 103).
hy = load('buildings/huanyu/interior.json'); HT = hy['transform']
inside = Polygon([(HT['a'] * x - HT['b'] * y + HT['tx'], HT['b'] * x + HT['a'] * y + HT['tz']) for x, y in next(f for f in hy['floors'] if f['label'] == '1F')['outline']]).buffer(0)
for e in ext['edges']:
    if LineString(e['line']).intersection(inside).length > .05:
        rest = LineString(e['line']).difference(inside); e['line'] = [[round(v, 7) for v in p] for p in max(getattr(rest, 'geoms', [rest]), key=lambda g: g.length).coords]
# The S32 soil blend ends at the west bank (facilities/gauss-west) and the wall beside the 2F north stair.
lane = unary_union([Polygon([to_d(p) for p in t]).buffer(1e-6) for t in gauss['westBank']['footprints']] + [box(-67.9, 28.6, -52.2, 30.3)])
blend = next(t for t in campus['campusTransitions'] if t['id'] == 'courtyard-s32')['groundBlendPlan']
def trim(ts):
    out = []
    for t in ts:
        P = Polygon([to_d(p) for p in t])
        if P.intersection(lane).area < 1e-5: out.append(t); continue
        out += triangles(P.difference(lane))
    return out
if get(blend['regions']).intersection(lane).area > 1e-3: blend['regions'] = regions(clean(get(blend['regions']).difference(lane)))
blend['triangles'], blend['footprints'] = trim(blend['triangles']), trim(blend['footprints'])
(root / 'data/campus.json').write_text(json.dumps(campus, ensure_ascii=False, separators=(',', ':')) + '\n')
print('lower', round(lower.area, 1), 'was', round(old['lower'].area, 1), 'court', round(court_.area, 1), 'was', round(old['gaussCourt'].area, 1), 'garden', round(garden.area, 1), 'was', round(old['gaussGarden'].area, 1), 'new cuts', round(more.area, 1))

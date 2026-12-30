"""Compile the Gauss (物理系館／高斯大樓) B1–7F floor plans into a walkable interior (2026-12-23 rebuild; B1 2026-12-24).

Sources:
- buildings/gauss/walls.json (walls, windows and door swings read from source/floor-{B,1..7}.pdf by scripts/extract-gauss-walls.py)
- buildings/zhili/building.json (shared drawing-frame transform; Gauss is not shifted)
- buildings/gauss/building.json (base elevation = Gauss 1F at 35.198 m, floorHeight 3.6 m)
Output: buildings/gauss/interior.json. Same method as scripts/build-huanyu-interior.py: the drawing decides every wall, door and window.

Levels: 1F = base; 2F = base + 3.6 = Zhili 1F = lower Central Plaza; 3F–7F every 3.6 m; roof at 25.2 m; B1 = base − 3.6.
Rebuild order: this script, scripts/splice-gauss-courts.py (plaza floors follow the 1F/2F outlines), scripts/build-building-catalog.py.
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
walls_vec_data = json.loads((root / 'buildings/gauss/walls.json').read_text())
geom = json.loads((root / 'buildings/gauss/building.json').read_text())['geometry']
T = json.loads((root / 'buildings/zhili/building.json').read_text())['geometry']['drawingFootprint']['transform']
T = {q: T[q] for q in ('a', 'b', 'tx', 'tz')}

CELL, FLOOR_H, SLAB = .05, geom.get('floorHeight', 3.6), .2
ORDER = ALL_FLOORS = ['B', '1', '2', '3', '4', '5', '6', '7']
LEVEL = {k: round((ORDER.index(k) - 1) * FLOOR_H, 3) for k in ALL_FLOORS}
LABEL = {k: 'B1' if k == 'B' else k + 'F' for k in ALL_FLOORS}

# ---- exterior faces read off the sheets (Zhili drawing metres). Only enclosed space; the drawn 陽台／露台／平台 are OPEN areas.
WC_W, WC_M = box(-62.20, 51.70, -55.15, 55.10), box(-62.20, 57.25, -55.10, 60.60)          # south-west 女廁 / 男廁
WC_NM, WC_NW, WC_NW4 = box(-3.40, 57.25, .44, 62.20), box(-3.42, 50.80, .44, 55.41), box(-3.42, 48.36, .44, 55.41)
CORE = [WC_W, WC_M, WC_NM, box(-62.20, 30.20, -52.20, 33.70), box(-55.45, 57.25, -52.20, 64.10), box(-6.45, 57.25, -2.90, 64.10),   # 甲、乙、丙梯
        box(-55.40, 30.20, -52.20, 57.50), box(-59.20, 54.70, .44, 57.50),                      # corridors
        box(-33.50, 48.36, -25.00, 54.90), box(-52.42, 47.70, -48.80, 54.90)]                     # 丁梯, lobby, lifts
WEST = box(-64.40, 33.55, -55.15, 52.0)
OUTLINE = {
    'B': [box(-62.20, 30.20, -52.20, 33.70), box(-55.45, 57.25, -52.20, 64.10), box(-6.45, 57.25, -2.90, 64.10),            # 甲、乙、丙梯
          box(-64.40, 33.55, -55.15, 52.0), box(-55.40, 30.20, -52.20, 57.50), box(-52.42, 33.55, -45.75, 48.50),            # B11/B10, corridor, B4
          box(-62.20, 51.70, -55.15, 57.60), box(-56.05, 57.25, -55.15, 58.40), box(-52.42, 48.36, .44, 57.50),              # toilets, B3 … B1
          box(-52.42, 57.25, -6.26, 66.55), box(-3.45, 54.70, .44, 62.20)],                                                  # B9 … B5, 器材室
    '1': [*CORE, WC_NW, WEST, box(-52.42, 33.55, -39.56, 54.90), box(-39.70, 45.89, -33.35, 54.90), box(-25.30, 48.36, -8.12, 54.90),   # 104/103, 102
          box(-13.99, 33.62, 1.13, 49.10), box(-8.30, 48.95, .44, 54.90),                             # 101 and the landing in front of it
          box(-52.42, 57.25, -33.35, 66.55), box(-33.50, 57.25, -25.20, 64.12), box(-25.30, 57.25, -6.26, 66.55)],   # 107, 玄關, 106/105
    '2': [*CORE, WC_NW, WEST, box(-52.42, 33.55, -39.56, 39.99), box(-52.42, 33.55, -45.76, 43.05), box(-52.42, 42.90, -48.90, 45.70),   # 203, passage to the deck
          box(-52.42, 45.50, -45.76, 54.90), box(-52.42, 48.36, -33.35, 54.90), box(-25.30, 48.36, -6.26, 54.90), box(-6.45, 52.22, -3.20, 54.90),   # 202, 201, exit
          box(-52.42, 57.25, -39.58, 66.55), box(-39.70, 57.25, -36.60, 63.95), box(-36.75, 57.25, -21.95, 61.45),   # 205, middle rooms
          box(-22.10, 57.25, -18.75, 63.95), box(-18.95, 57.25, -6.26, 66.55)],                         # 204
    '3': [*CORE, WC_NW, WEST, box(-52.42, 33.55, -43.98, 39.99), box(-52.42, 33.55, -45.75, 45.70), box(-52.42, 45.50, -39.55, 54.90), box(-39.70, 48.36, -33.35, 54.90),
          box(-25.30, 48.36, -6.26, 54.90), box(-19.10, 45.52, -6.26, 54.90),
          box(-52.42, 57.25, -33.35, 64.10), box(-33.50, 54.70, -25.20, 61.45), box(-25.30, 57.25, -6.26, 64.10)],
    '4': [*CORE, WC_NW4, WEST, box(-52.42, 33.55, -43.81, 54.90), box(-43.95, 45.97, -33.35, 54.90), box(-25.30, 45.97, -6.26, 54.90), box(-6.45, 48.36, -3.20, 54.90),
          box(-52.42, 57.25, -6.26, 64.10)],
    '5': [*CORE, WC_NW4, box(-64.40, 33.55, -55.15, 45.95), box(-63.95, 45.80, -55.15, 48.90), box(-62.25, 48.75, -55.15, 52.0),   # 507 round its 陽台
          box(-52.42, 33.55, -43.78, 45.95), box(-52.42, 45.85, -33.35, 54.90), box(-25.30, 48.34, -3.20, 54.90), box(-18.80, 45.85, -6.26, 54.90),
          box(-52.42, 57.25, -36.60, 66.33), box(-36.75, 57.25, -21.85, 63.98), box(-22.0, 57.25, -6.26, 66.33)],
    '6': [*CORE, WC_NW4, box(-64.18, 33.55, -55.15, 51.98), box(-52.42, 33.55, -43.78, 46.0), box(-52.42, 45.97, -33.35, 54.90),
          box(-25.30, 48.36, -3.20, 54.90), box(-19.05, 45.97, -6.26, 54.90),
          box(-52.42, 57.25, -33.35, 66.33), box(-33.50, 57.25, -25.20, 64.10), box(-25.30, 57.25, -6.26, 66.33)],
}
OUTLINE = {k: unary_union(v).buffer(.001, join_style=2).buffer(-.001, join_style=2) for k, v in OUTLINE.items()}
OUTLINE['7'] = OUTLINE['6']
TOWER = OUTLINE['7']
HALL = [-13.99, 33.62, 1.13, 49.10]

# ---- open floors: 平台, 陽台, 露台. The 接未來廣場 deck and the 2F 陽台 round the garden belong to the lower Central Plaza (campus.courtyard).
SW_BALCONY = box(-62.20, 55.05, -59.10, 57.30)
NORTH_LANDING = box(-55.05, 28.68, -52.20, 30.25)      # outside stair at the 2F north door
SIDE = [-15.95, 33.62, -13.95, 39.25]                   # outside stair up to the upper west door of 101
OPEN = {
    'B': [],
    '1': [box(-62.95, 55.05, -59.10, 57.30), box(-33.40, 64.05, -25.25, 66.72), box(*SIDE)],        # the east porch stops at the inner edge of the S05 sidewalk, which lies up to 0.33 m higher (2026-12-30)
    '2': [SW_BALCONY, NORTH_LANDING, box(-39.60, 63.90, -36.50, 66.55), box(-36.65, 61.40, -22.0, 66.55), box(-22.15, 63.90, -18.90, 66.55), box(-32.40, 64.90, -26.30, 70.54)],
    '3': [SW_BALCONY, box(-44.0, 33.55, -39.56, 40.0), box(-52.42, 64.05, -39.58, 66.55), box(-19.10, 64.05, -6.26, 66.55), box(-6.30, 53.10, -3.35, 54.90)],
    '4': [SW_BALCONY, box(-33.40, 45.95, -25.25, 48.40)],
    '5': [SW_BALCONY, box(-64.40, 45.90, -62.20, 52.0), box(-33.40, 45.90, -18.75, 48.40), box(-36.65, 63.90, -21.95, 66.33)],
    '6': [SW_BALCONY], '7': [SW_BALCONY],
}
NOTCH = [box(-33.20, 65.40, -32.40, 66.60), box(-26.30, 65.40, -25.50, 66.60)]             # the 露台 necks in between its two columns
OPEN = {k: unary_union(v or [Polygon()]).difference(unary_union(NOTCH) if k == '2' else Polygon()).difference(OUTLINE[k]).buffer(-.01).buffer(.01, join_style=2) for k, v in OPEN.items()}


def split_at_corners(rs, P):
    """The runtime picks brick or wall paint per wall piece from its middle: cut pieces that run past a corner of the outline."""
    out = list(rs)
    for x, y in list(P.exterior.coords)[:-1]:
        nxt = []
        for r in out:
            done = False
            for o, v, w in ((0, x, y), (1, y, x)):
                if r[o] + .1 < v < r[o + 2] - .1 and r[1 - o] - .3 < w < r[3 - o] + .3:
                    a, b = list(r), list(r); a[o + 2] = b[o] = round(v, 3); nxt += [a, b]; done = True; break
            if not done: nxt.append(r)
        out = nxt
    return out


def free_edges(P, near, t_=.15):
    """Wall strips along the edges of P that do not lean on `near`."""
    out_ = []; near = near.buffer(.06)
    for g in ([P] if P.geom_type == 'Polygon' else P.geoms):
        if g.area < .5: continue
        ring = list(g.exterior.coords)
        for a, b in zip(ring, ring[1:]):
            rest = LineString([a, b]).difference(near)
            for s in ([rest] if rest.geom_type == 'LineString' else rest.geoms):
                if s.length < .3: continue
                strip = s.buffer(t_, cap_style=2).intersection(g)
                if strip.area > .02: out_.append([round(v, 3) for v in strip.bounds])
    return out_
PARAPET = {k: free_edges(OPEN[k], OUTLINE[k]) for k in ALL_FLOORS[2:]}
PARAPET['2'] = [r for r in PARAPET['2'] if not (r[1] < 30 and r[2] < -54.8)]                    # the landing is open to its stair
PLANTER = [[-37.05, 63.95, -36.65, 66.40], [-22.0, 63.95, -21.60, 66.40]]                    # 花台 between the 2F balconies
# Columns and beams standing free in front of the set-back fronts (the sheets cross these bays out: open down to the floor below).
FRAME = [{'r': [x, 65.85, round(x + .45, 2), 66.55], 'y': [7.2, 14.4], 'm': 'outer', 'block': True} for x in (-52.42, -46.18, -39.98, -36.90, -33.80, -25.32, -22.20, -19.12, -12.95, -6.71)]
FRAME += [{'r': [x, 65.0, round(x + .45, 2), 66.55], 'y': [3.6, 7.2], 'm': 'outer', 'block': True} for x in (-33.65, -25.50)]
FRAME += [{'r': [x, 63.65, round(x + .45, 2), 64.10], 'y': [3.6, 10.8], 'm': 'outer', 'block': True} for x in (-33.80, -25.35)]
FRAME += [{'r': r, 'y': [z - .45, z], 'm': 'outer'} for r, z in (
    ([-39.6, 65.90, -18.9, 66.30], 7.2), ([-33.35, 63.65, -25.35, 64.10], 7.2), ([-52.42, 65.90, -6.26, 66.30], 10.8),
    *[([x, 64.10, x + .45, 65.90], 10.8) for x in (-46.18, -39.98, -33.80, -25.32, -19.12, -12.95)],
    *[([-6.26, 48.36, .44, 48.90], z) for z in (7.2, 10.8)], *[([0.0, 48.90, .44, 50.85], z) for z in (7.2, 10.8)])]
FRAME += [{'r': [-.02, 48.36, .44, 48.98], 'y': [3.6, 10.8], 'm': 'outer', 'block': True}]
# Pilasters of the 6F/7F window bands (the wall itself is set back about 23 cm behind them).
for x in (-52.42, -49.4, -46.2, -43.2, -39.95, -36.95, -33.8): FRAME.append({'r': [x, 66.30, round(x + .45, 2), 66.55], 'y': [18.0, 25.2], 'm': 'outer'})
for x in (-25.32, -22.2, -19.1, -16.0, -12.95, -9.85, -6.71): FRAME.append({'r': [x, 66.30, round(x + .45, 2), 66.55], 'y': [18.0, 25.2], 'm': 'outer'})
for y in (33.55, 36.55, 39.55, 42.55, 45.55, 48.55, 51.55): FRAME.append({'r': [-64.40, y, -64.15, round(y + .45, 2)], 'y': [18.0, 25.2], 'm': 'outer'})
for x in (-52.42, -46.2, -39.95, -33.8, -25.32, -19.1, -12.95, -6.71): FRAME.append({'r': [x, 66.30, round(x + .45, 2), 66.55], 'y': [14.4, 18.0], 'm': 'outer'})
FRAME += [{'r': [-55.05, 28.68, -52.2, 30.2], 'y': [-.4, 3.4], 'm': 'outer', 'block': True}]        # solid under the north landing
FRAME += [{'r': r, 'y': [3.6, 4.15], 'm': 'outer', 'block': True} for r in PLANTER] + [{'r': [r[0] + .05, r[1] + .05, r[2] - .05, r[3] - .05], 'y': [4.15, 4.6], 'm': 'green'} for r in PLANTER]
# Outside stair of the 2F north door: 1.5 m wide as drawn. The sheet draws its last eleven goings only (it starts on higher ground
# there); in the game the ground lies at 1F, so the same flight runs on to it: 20 risers of 18 cm.
NORTH_STEPS = [{'rect': [round(-55.05 - (i + 1) * .28, 3), 28.72, round(-55.05 - i * .28, 3), 30.20], 'height': round(-.18 * (i + 1), 3), 'bottom': -4.0} for i in range(19)]
# West bank (facilities/gauss-west): the road beside Gauss (S28, on its orthophoto line since 2026-12-23) stands 0.5-4.2 m above 1F, the north stair
# 4.4 m. A wall beside the stair keeps the S32 side; the grass inside the drawn 花圃 line lies at 1F and rises evenly to the road edge.
FRAME += [{'r': [-67.0, 28.5, -52.2, 28.7], 'y': [-.6, 5.3], 'm': 'outer', 'block': True}]
# The walls that close the plaza edge against the garden and the court belong to facilities/plaza-south (retaining, fascia).
BANK_FREE = [[[-72.6, 64.2], [-55.4, 64.2], 3.0]]    # edge towards the untouched ground: line, width of the slope
BANK_ROAD, BANK_TUCK = 3.1, .3                       # width of the slope below the road edge, and how far the grass runs on under the asphalt
def west_roads():
    """Asphalt beside Gauss in drawing coordinates: the shared road plan (scripts/build-motor-pavement-plan.py) and the plaza forecourt."""
    det = T['a'] ** 2 + T['b'] ** 2
    draw = lambda p: ((T['a'] * (p[0] - T['tx']) + T['b'] * (p[1] - T['tz'])) / det, (-T['b'] * (p[0] - T['tx']) + T['a'] * (p[1] - T['tz'])) / det)
    text = (root / 'data/motor-pavement-plan.js').read_text(); plan = json.loads(text[text.index('{'):text.rindex('}') + 1])
    yard = next(t for t in json.loads((root / 'data/campus.json').read_text())['campusTransitions'] if t['id'] == 'courtyard-s32-yard')
    return unary_union([Polygon([draw(p) for p in r[0]], [[draw(p) for p in h] for h in r[1:]]).buffer(0).intersection(box(-90, 10, -50, 80)) for r in [*plan['regions'], *yard['regions']]])
def west_bank():
    parts = lambda P: [g for g in getattr(P, 'geoms', [P]) if g.geom_type == 'Polygon']
    roads = west_roads()
    area = max(parts(box(-72.6, 28.6, -52.2, 64.2).difference(roads.buffer(-BANK_TUCK)).difference(unary_union([OUTLINE['1'], OPEN['1']]).buffer(-.05, join_style=2)).difference(box(-55.5, 30.25, -50, 70))), key=lambda g: g.area)
    cells = [q for x in np.arange(-72.6, -52, .6) for y in np.arange(28.6, 64.3, .6) for q in parts(area.intersection(box(x, y, x + .6, y + .6)))]
    ts = [[world(p) for p in list(t.exterior.coords)[:3]] for q in cells for t in constrained_delaunay_triangles(q).geoms if t.area > 1e-6]
    edge = max(parts2(roads.boundary.intersection(box(-72.6, 27, -52.2, 66)).simplify(.01)), key=lambda l: l.length)
    return {'triangles': ts, 'footprints': [[world(p) for p in list(t.exterior.coords)[:3]] for t in constrained_delaunay_triangles(area).geoms if t.area > 1e-6],
            'road': {'line': [world(p) for p in edge.coords], 'width': BANK_ROAD},
            'free': [{'line': [world(a), world(b)], 'width': w} for a, b, w in BANK_FREE], 'reference': '圖面花圃線內地面為 1F（⊕0）；向外均勻升到 S28 路緣，南端接回原地形（模型取捨）'}
def parts2(L):
    from shapely.ops import linemerge
    L = linemerge(L) if L.geom_type == 'MultiLineString' else L
    return [g for g in getattr(L, 'geoms', [L]) if g.geom_type == 'LineString']


# Trapezoidal planters in front of the balconies, drawn as parallel lines with mitred corners: the same 花台 (上寬下窄) the user described
# for Zhili's 3F (2026-11-29); same runtime piece. pts = foot line, side = outward side, out = reach of the top.
def planter(k, pts, side, out_, a=False, b=False): return {'level': LEVEL[k], 'pts': pts, 'side': side, 'out': out_, 'flareStart': a, 'flareEnd': b}
PLANTERS = [planter('3', [[-52.20, 33.55], [-39.56, 33.55], [-39.56, 40.0], [-45.75, 40.0]], -1, 1.98),
            planter('3', [[-52.42, 64.10], [-52.42, 66.55], [-39.58, 66.55]], 1, 1.80, b=True), planter('3', [[-19.10, 66.55], [-6.26, 66.55], [-6.26, 64.10]], 1, 1.80, a=True),
            planter('5', [[-33.40, 45.90], [-18.70, 45.90]], -1, 2.56, True, True), planter('5', [[-39.70, 66.55], [-18.90, 66.55]], 1, 2.50, True, True)]

# ---- 101 視聽階梯教室: levels as drawn (⊕30 = the 1F floor): rows ⊕50…⊕130, 20 cm each, with 10 cm half steps in the aisles.
_BACK = box(-13.90, 33.72, 1.02, 49.05)
_E = [[(-13.95, 40.02), (-10.55, 40.02), (-4.22, 38.33), (-3.11, 39.45), (-4.80, 45.80), (-4.80, 49.1)],
      [(-13.95, 38.98), (-10.84, 38.98), (-2.76, 36.84), (-1.60, 37.98), (-3.76, 46.05), (-3.76, 49.1)],
      [(-13.95, 37.96), (-11.15, 37.96), (-1.05, 35.25), (-.04, 36.27), (-2.75, 46.36), (-2.75, 49.1)]]
def _behind(line): return Polygon([*line, (3, 49.1), (3, 32), (-13.95, 32)]).intersection(_BACK)
_R = [_behind(e) for e in _E]
_R4 = unary_union([Polygon([(-13.95, 36.93), (-11.40, 36.93), (-3.71, 34.87), (-3.71, 32), (-13.95, 32)]), Polygon([(3, 42.93), (-.70, 42.93), (-1.71, 46.62), (-1.71, 49.1), (3, 49.1)])]).intersection(_BACK)
_R5 = Polygon([(-13.95, 35.89), (-11.69, 35.89), (-7.84, 34.87), (-7.84, 32), (-13.95, 32)]).intersection(_BACK)
_HALF = [(box(-13.25, y, -12.27, y + .31), h) for y, h in ((40.02, .1), (38.98, .3), (37.96, .5), (36.93, .7), (35.89, .9))]
_HALF += [(box(-7.84, 33.72, -7.55, 34.87), .9), (box(-3.71, 33.72, -3.42, 34.87), .7), (box(-.62, 42.93, .40, 43.25), .7)]
_HALF += [(Polygon(q), h) for q, h in (([(-4.29, 38.65), (-4.07, 38.45), (-3.26, 39.29), (-3.47, 39.51)], .1), ([(-2.80, 37.18), (-2.60, 36.98), (-1.78, 37.82), (-1.98, 38.02)], .3), ([(-1.18, 35.55), (-.98, 35.35), (-.15, 36.20), (-.35, 36.40)], .5))]
_HALF += [(box(x, 47.18, x + .30, 48.16), h) for x, h in ((-5.11, .1), (-4.07, .3), (-3.05, .5), (-2.01, .7))]
_half = unary_union([p for p, _ in _HALF])
TIERS = [(_R[0].difference(_R[1]), .2), (_R[1].difference(_R[2]), .4), (_R[2].difference(_R4).difference(_R5), .6), (_R4.difference(_R5), .8), (_R5, 1.0)]
def poly_tread(P, h):
    P = P.buffer(0); out_ = []
    for g in ([P] if P.geom_type == 'Polygon' else P.geoms):
        if g.geom_type != 'Polygon' or g.area < .02: continue
        out_.append({'rect': [round(v, 3) for v in g.bounds], 'height': h, 'flight': 0, 'ring': [[round(x, 3), round(y, 3)] for x, y in list(g.exterior.coords)[:-1]],
                     'tris': [[[round(x, 3), round(y, 3)] for x, y in list(t.exterior.coords)[:-1]] for t in constrained_delaunay_triangles(g).geoms if t.area > 1e-6]})
    return out_
HALL_TREADS = [t for P, h in TIERS for t in poly_tread(P.difference(_half), h)] + [t for P, h in _HALF for t in poly_tread(P.buffer(.03, join_style=2), h)]
# Upper doors of 101: west door on the ⊕130 landing outside, east door on the ⊕110 landing beside the 女廁.
UP_WEST = {'a': [-13.96, 34.02], 'b': [-13.96, 35.20], 'y': 1.0}
UP_EAST = {'a': [-1.20, 49.03], 'b': [0.0, 49.03], 'y': .8}
SIDE_TREADS = [{'rect': [-15.80, round(39.25 - (i + 1) * .25, 3), -14.0, round(39.25 - i * .25, 3)], 'height': round(.1 * (i + 1), 3), 'flight': 0} for i in range(9)] + [{'rect': [-15.80, 33.72, -13.78, 37.0], 'height': 1.0, 'flight': -1}]
LOBBY_TREADS = [{'rect': [-4.78, round(51.55 - i * .25, 3), -3.30, round(51.80 - i * .25, 3)], 'height': round(.1 * (i + 1), 3), 'flight': 0} for i in range(3)]
LOBBY_TREADS += [{'rect': [-4.78, 49.05, -3.30, 51.05], 'height': .4, 'flight': -1}] + [{'rect': [round(-3.30 + i * .25, 3), 49.05, round(-3.05 + i * .25, 3), 50.85], 'height': round(.5 + .1 * i, 3), 'flight': 1} for i in range(3)]
LOBBY_TREADS += [{'rect': [-2.55, 48.90, .40, 50.85], 'height': .8, 'flight': -1}]

# ---- stairs as drawn: nine 25 cm goings a flight, a half landing against the outer wall, 20 risers of 18 cm, the same on every floor.
# `treads` runs from the lowest going to the landing, `up` is the half with the drawn UP arrow.
STAIR = {
    '甲梯': {'treads': (-57.90, -60.15), 'land': -61.62, 'across': (30.62, 33.55), 'axis': 'x', 'up': 1, 'entrance': 'x1'},
    '乙梯': {'treads': (60.10, 62.35), 'land': 63.66, 'across': (-54.98, -52.44), 'axis': 'y', 'up': 1, 'entrance': 'y0'},
    '丙梯': {'treads': (59.95, 62.20), 'land': 63.66, 'across': (-6.27, -3.35), 'axis': 'y', 'up': 1, 'entrance': 'y0'},
    '丁梯': {'treads': (52.20, 49.95), 'land': 48.52, 'across': (-33.36, -30.36), 'axis': 'y', 'up': 0, 'entrance': 'y1'},
}
# Lifts: one measured shaft set for every floor (as at Zhili and Huanyu): the large car of the west wing and the two of the lobby.
ELEVATORS = [[-52.42, 47.75, -48.85, 51.72], [-27.36, 50.0, -25.15, 54.88]]
LIFTS = [
    {'id': '西', 'bank': '西側電梯', 'face': 'y1', 'shaft': [-51.95, 49.05, -49.05, 51.52], 'opening': [-51.15, 51.52, -49.85, 51.72]},
    {'id': '中1', 'bank': '中央電梯', 'face': 'x0', 'shaft': [-27.16, 50.20, -25.40, 51.88], 'opening': [-27.36, 50.55, -27.16, 51.55]},
    {'id': '中2', 'bank': '中央電梯', 'face': 'x0', 'shaft': [-27.16, 52.15, -25.40, 53.85], 'opening': [-27.36, 52.48, -27.16, 53.48]},
]

# ---- doors the swing reader leaves out or puts at a leaf tip, measured on the sheets: [a, b]. GLASS = double-acting entrance doors.
_ALWAYS = [[[-56.30, 55.02], [-55.45, 55.02]], [[-57.02, 57.38], [-56.10, 57.38]], [[-2.42, 55.35], [-1.55, 55.35]], [[-2.55, 57.38], [-1.65, 57.38]],   # toilets
           [[-27.25, 49.12], [-27.25, 49.98]], [[-55.23, 30.85], [-55.23, 33.15]], [[-54.88, 57.38], [-52.46, 57.38]], [[-5.96, 57.38], [-3.58, 57.38]], [[-33.05, 54.77], [-30.68, 54.77]]]
_WEST2 = [[-48.92, 52.90], [-48.92, 54.70]]
# Dashed lines inside a wall, 2 m wide: the only way into B1 空調主機房 and the second one into B5 台電受電室, read as rolling shutters (捲門), drawn open.
SHUTTERS = [[[-5.90, 54.72], [-3.90, 54.72]], [[-9.22, 57.40], [-7.30, 57.40]]]
MORE_DOORS = {
    'B': [[[-56.60, 54.46], [-55.75, 54.46]], [[-56.60, 55.77], [-55.75, 55.77]], [[-55.23, 30.85], [-55.23, 33.15]], [[-54.95, 57.43], [-52.70, 57.43]], [[-6.02, 57.39], [-3.58, 57.39]], [[-3.35, 55.42], [-3.35, 56.28]],
          [[-49.02, 52.72], [-49.02, 54.70]], *SHUTTERS],
    '1': [*_ALWAYS, _WEST2, [[-16.70, 57.40], [-15.90, 57.40]], [[-15.65, 57.40], [-14.80, 57.40]]],
    '2': [*_ALWAYS, _WEST2, [[-55.25, 34.02], [-55.25, 35.81]]],
    '3': _ALWAYS, '4': [*_ALWAYS, [[-19.62, 54.75], [-18.95, 54.75]], [[-18.68, 54.75], [-16.94, 54.75]], [[-4.40, 54.75], [-3.45, 54.75]]],
    '5': [*_ALWAYS, [[-5.80, 54.75], [-4.0, 54.75]]], '6': [*_ALWAYS, [[-40.94, 54.70], [-40.08, 54.70]], [[-39.85, 54.70], [-39.01, 54.70]]],
}
MORE_DOORS['7'] = MORE_DOORS['6']
GLASS = {
    '1': [[[-31.15, 64.0], [-29.40, 64.0]], [[-29.25, 64.0], [-27.55, 64.0]], [[-59.13, 55.29], [-59.13, 57.14]], [[-29.65, 48.44], [-27.80, 48.44]]],
    '2': [[[-31.15, 61.36], [-29.40, 61.36]], [[-29.25, 61.36], [-27.55, 61.36]], [[-48.97, 43.42], [-48.97, 45.22]], [[-29.65, 48.44], [-27.80, 48.44]], [[-5.73, 52.33], [-3.80, 52.33]]],
}
# False door swings: seat toilets, wall symbols and leaves lying open against a wall; and doors handled as raised doors of 101.
DROP = {'B': [], '1': [(-56.28, 31.3), (-53.7, 58.34), (-4.8, 58.43), (-29.3, 63.93), (-14.0, 34.6), (-.6, 49.03), (-15.27, 57.4)], '2': [(-61.05, 60.2), (-29.8, 61.2), (-29.2, 48.44), (-.25, 57.6)],
        '3': [(-55.9, 30.76), (-.37, 57.6)], '4': [(-61.05, 60.28), (-55.9, 30.74), (-18.3, 54.75)], '5': [(-.26, 57.6)], '6': [(-39.97, 54.69)], '7': [(-39.97, 54.69)]}
# Lettering, leaf outlines and dimension marks read as wall.
_NW = [[-60.6, 51.2, -58.2, 51.69], [-63.6, 51.2, -61.2, 51.6], [-56.7, 30.62, -55.36, 31.0], [-56.7, 33.1, -55.36, 33.5]]
NOT_WALL = {k: list(_NW) for k in ALL_FLOORS}
NOT_WALL['B'] = [[-56.7, 30.62, -55.36, 31.0], [-56.7, 33.1, -55.36, 33.5], [-59.9, 30.42, -58.6, 30.9], [-61.0, 38.2, -58.0, 41.8], [-60.7, 45.98, -59.4, 47.8], [-51.0, 39.5, -47.0, 42.8], [-54.0, 63.0, -52.48, 63.78], [-4.6, 63.0, -3.38, 63.78], [-32.6, 48.62, -31.0, 49.0]]
NOT_WALL['1'] += [[-59.9, 36.0, -58.2, 36.85], [-46.4, 42.3, -44.5, 43.2], [-44.2, 60.95, -42.6, 61.8], [-60.4, 55.12, -59.30, 55.60], [-60.4, 56.95, -59.30, 57.24], [-58.97, 55.12, -58.0, 55.60], [-58.97, 56.95, -58.0, 57.24], [-29.38, 63.0, -29.27, 63.85]]
NOT_WALL['2'] += [[-50.1, 43.12, -49.08, 43.6], [-50.1, 45.05, -49.08, 45.48], [-29.45, 60.3, -29.2, 61.2], [-45.8, 60.8, -44.6, 62.6], [-48.0, 60.8, -45.9, 62.6]]
NOT_WALL['3'] += [[-61.7, 39.75, -57.2, 41.4], [-44.7, 59.95, -42.7, 60.85], [-16.8, 59.95, -14.6, 60.85], [-49.6, 36.3, -47.5, 37.3], [-47.8, 46.6, -46.9, 48.4]]
NOT_WALL['5'] += [[-59.3, 41.8, -57.7, 42.7], [-51.1, 46.05, -50.0, 46.5], [-50.1, 46.05, -49.15, 47.15], [-47.3, 61.1, -46.2, 61.9]]
# Short stretches drawn with a single line or broken by a symbol.
MORE_WALLS = {k: [[-48.98, 51.55, -48.85, 52.90], [-48.98, 54.70, -48.85, 54.83]] if k in '12345' else [] for k in ALL_FLOORS}
for _k in ALL_FLOORS[1:]: MORE_WALLS[_k] += [[-3.42, 50.80 if _k in '123' else 48.40, -3.28, 55.41], [-3.30, 54.65, -2.52, 55.41]]     # west wall and duct of the north 女廁
MORE_WALLS['B'] = [[-12.74, 48.36, -12.60, 54.80], [-13.98, 48.36, -12.47, 49.05], [-61.90, 54.40, -55.17, 54.52], [-56.73, 54.40, -56.61, 55.83], [-56.73, 55.71, -55.17, 55.83], [-55.30, 52.0, -55.17, 54.52], [-55.42, 55.71, -55.17, 58.40],   # toilets
                   [-56.06, 51.85, -55.17, 52.60], [-56.06, 57.42, -55.17, 58.40], [-24.28, 54.62, -13.0, 54.80], [-13.95, 53.95, -12.9, 54.80],     # ducts, south wall of B2
                   [-7.30, 57.30, -6.26, 58.18], [-3.40, 54.70, -2.48, 55.40], [-3.40, 57.30, -2.52, 58.18], [-3.40, 54.70, -3.25, 57.50]]
MORE_WALLS['1'] += [[-13.95, 43.30, -12.72, 43.42], [-8.25, 47.86, -8.12, 48.45], [-8.62, 48.30, -8.12, 49.06], [-8.27, 49.0, -8.12, 50.85], [-8.27, 52.62, -8.12, 54.83],
                    [-13.99, 48.38, -12.50, 49.06], [-6.70, 48.38, -6.25, 49.06], [-.02, 48.38, 1.13, 49.10], [-3.42, 50.80, .44, 50.95]]
MORE_WALLS['2'] += [[-55.31, 35.83, -55.16, 36.40]]
MORE_WALLS['5'] += [[-33.80, 57.0, -33.35, 57.68], [-25.35, 57.0, -24.90, 57.68], [-34.24, 57.33, -33.75, 57.47], [-24.95, 57.33, -24.37, 57.47], [-3.98, 54.70, -3.25, 54.83]]
MORE_WALLS['4'] += [[-4.62, 54.70, -4.40, 54.83], [-3.45, 54.70, -3.25, 54.83]]
# The slanted partition of 101 stands across the drawn circle (a revolving stage); the half behind it is open to 102 準備室.
STAGE = {'a': [-12.72, 43.36], 'b': [-8.19, 47.92], 'circle': [-10.48, 45.58, 3.0]}

SPACES_DEF = {}
TANK = [-18.37, 49.48, -14.10, 54.66]                       # 清水蓄水池 inside B2: a closed tank with a manhole on top
_COMMON = [('走廊', None, 'corridor', [-30.0, 56.1]), ('南翼走廊', None, 'corridor', [-53.8, 44.0]), ('南側女廁', None, 'toilet', [-58.0, 54.1]), ('南側男廁', None, 'toilet', [-58.0, 58.6]),
           ('北側女廁', None, 'toilet', [-1.9, 53.6]), ('北側男廁', None, 'toilet', [-1.9, 60.2]), ('儲藏間', None, 'service', [-26.4, 49.3]),
           ('甲梯', None, 'stair', [-57.0, 32.0]), ('乙梯', None, 'stair', [-53.7, 58.8]), ('丙梯', None, 'stair', [-4.8, 58.8]), ('丁梯', None, 'stair', [-31.9, 53.4])]
def rooms(k, *rows): SPACES_DEF[k] = _COMMON + [(f'{n} {nm}' if n else nm, n, tp, at) for n, nm, tp, at in rows]
_B = [c for c in _COMMON if c[0] not in ('走廊', '南側女廁', '南側男廁', '北側女廁', '北側男廁', '丁梯')]
SPACES_DEF['B'] = _B + [('走廊', None, 'corridor', [-42.0, 56.1]), ('東側走廊', None, 'corridor', [-16.0, 56.1]), ('電梯廳', None, 'corridor', [-28.8, 52.0]), ('丁梯', None, 'stair', [-31.6, 53.6]),
    ('女廁', None, 'toilet', [-57.3, 53.7]), ('男廁', None, 'toilet', [-57.6, 55.7]), ('器材室', None, 'service', [-1.4, 59.8]),
    *[(f'{n} {nm}', n, tp, at) for n, nm, tp, at in (('B1', '空調主機房', 'service', [-7.0, 51.5]), ('B2', '清水蓄水池', 'service', [-21.8, 51.5]), ('B3', '綜合工廠', 'classroom', [-41.0, 51.5]), ('B4', '固態物理實驗室', 'classroom', [-49.0, 41.0]),
      ('B5', '台電受電室', 'service', [-11.5, 62.0]), ('B6', '防空避難室', 'service', [-20.0, 62.0]), ('B7', '樣品準備室', 'service', [-29.5, 62.0]), ('B8', 'X-Ray實驗室', 'classroom', [-42.0, 59.6]), ('B9', '雷射實驗室', 'classroom', [-50.4, 59.4]),
      ('B10', '系學會校友會辦公室', 'office', [-60.0, 49.0]), ('B11', '原子物理實驗室', 'classroom', [-56.8, 43.6]))]]
C, O_, L_, S_, H_ = 'classroom', 'office', 'library', 'service', 'hall'
rooms('1', (None, '玄關', 'corridor', [-29.3, 60.5]), ('101', '視聽階梯教室', H_, [-8.0, 43.5]), ('102', '準備室', S_, [-17.0, 51.5]), ('103', '普通物理實驗室', C, [-37.5, 52.0]), ('104', '普通物理實驗室', C, [-47.5, 41.0]),
      ('105', '普通教室', C, [-11.0, 61.5]), ('106', '普通教室', C, [-20.5, 61.5]), ('107', '普通物理實驗室', C, [-43.0, 60.0]), ('108', '小型教室', C, [-60.0, 47.0]), ('109', '小型教室', C, [-60.0, 41.5]), ('110', '普通物理實驗室', C, [-60.0, 35.2]))
rooms('2', ('201', '電磁學實驗室', C, [-15.5, 51.0]), ('202', '電磁學實驗室', C, [-41.0, 51.0]), ('203', '系閱覽資料室', L_, [-47.5, 38.0]), ('204', '系辦公室及主任辦公室', O_, [-14.0, 60.0]), ('205', '會議室兼教師休息室', O_, [-46.0, 60.0]),
      ('206', '訪問教授研究室', O_, [-60.0, 49.0]), ('207', '熱學實驗室', C, [-60.0, 37.0]), (None, '門廳', 'corridor', [-29.3, 59.0]), (None, '門廳南側室', 'unknown', [-35.0, 59.0]), (None, '門廳北側室', 'unknown', [-23.6, 59.0]))
rooms('3', ('301', '地球科學實驗室', C, [-15.5, 51.0]), ('302', '高溫超導實驗室', C, [-41.0, 51.0]), ('303', '磁性材料實驗室', C, [-49.0, 38.5]), ('304', '近代物理實驗室', C, [-15.0, 61.5]), ('305', '近代物理實驗室', C, [-43.0, 61.5]),
      ('306', '電子物理實驗室', C, [-59.0, 43.0]), (None, '氦氣回收室', S_, [-47.4, 50.8]), (None, '交誼空間', 'corridor', [-29.3, 60.0]))
rooms('4', ('401', '光電實驗室', C, [-14.0, 51.5]), ('402', '小型教室', C, [-22.0, 53.0]), ('403', '光學實驗室', C, [-41.0, 52.5]), ('404', '光學實驗室', C, [-48.0, 38.5]), ('405', '普通教室', C, [-13.0, 62.0]), ('406', '小型教室', C, [-22.0, 62.0]),
      ('407', '小型教室', C, [-29.3, 62.0]), ('408', '小型教室', C, [-36.6, 62.0]), ('409', '普通教室', C, [-46.0, 62.0]), ('410', '小型教室', C, [-60.0, 47.0]), ('411', '電腦室', C, [-60.0, 42.0]))
rooms('5', ('501', '教材教法實驗室', C, [-14.0, 52.0]), ('502', '地球科學實驗室', C, [-41.0, 53.0]), ('503', '教材教法實驗室', C, [-48.0, 38.0]), ('504', '光電實驗室', C, [-14.0, 60.0]), ('505', '熱學實驗室', C, [-29.3, 62.3]),
      ('506', '教具展覽陳列室', C, [-46.0, 60.0]), ('507', '固態物理實驗室', C, [-59.0, 44.0]), (None, '儲藏室', S_, [-50.0, 47.0]))
for _k in '67':
    rooms(_k, (_k + '01', '器材室', S_, [-4.8, 52.5]), *[(_k + n, '教師專題研究室', C, at) for n, at in (('02', [-9.5, 52.5]), ('03', [-16.0, 52.5]), ('04', [-22.0, 52.5]), ('05', [-36.6, 53.0]), ('06', [-43.0, 53.0]), ('07', [-48.0, 44.5]),
          ('08', [-48.0, 38.5]), ('09', [-9.5, 59.0]), ('10', [-16.0, 59.0]), ('11', [-22.0, 59.0]), ('12', [-29.3, 59.0]), ('13', [-36.6, 59.5]), ('14', [-43.0, 59.5]), ('15', [-49.0, 59.5]), ('17', [-60.0, 44.0]), ('18', [-60.0, 38.0]))],
          (_k + '16', '訪問教授專題研究室', C, [-60.0, 47.2]), (_k + '19', '儲藏室', S_, [-47.8, 50.5]))

WALL_BAND = .22
OPEN_TO = {'corridor'}
WINDOWED = {'classroom', 'office', 'library', 'hall', 'service', 'unknown', 'corridor', 'toilet', 'stair'}

allb = unary_union([*OUTLINE.values(), *OPEN.values()]).bounds
ox, oy = allb[0] - 1, allb[1] - 1
W, H = int((allb[2] - allb[0] + 2) / CELL) + 1, int((allb[3] - allb[1] + 2) / CELL) + 1
def to_px(p): return [int(round((p[0] - ox) / CELL)), int(round((p[1] - oy) / CELL))]
def poly_mask(P):
    parts = [P] if P.geom_type == 'Polygon' else list(P.geoms)
    m = np.zeros((H, W), np.uint8)
    for p in parts:
        cv2.fillPoly(m, [np.array([to_px(q) for q in p.exterior.coords], np.int32)], 1)
        for h in p.interiors: cv2.fillPoly(m, [np.array([to_px(q) for q in h.coords], np.int32)], 0)
    return m
def rect_mask(r):
    m = np.zeros((H, W), np.uint8); a = to_px(r[:2]); b = to_px(r[2:])
    x0, x1 = max(0, min(a[0], b[0])), min(W - 1, max(a[0], b[0]))
    y0, y1 = max(0, min(a[1], b[1])), min(H - 1, max(a[1], b[1]))
    if x1 >= x0 and y1 >= y0: m[y0:y1 + 1, x0:x1 + 1] = 1
    return m
def world(p): return [round(T['a'] * p[0] - T['b'] * p[1] + T['tx'], 4), round(T['b'] * p[0] + T['a'] * p[1] + T['tz'], 4)]
def cell_rect(x0, y0, x1, y1): return [round(ox + x0 * CELL - CELL / 2, 3), round(oy + y0 * CELL - CELL / 2, 3), round(ox + x1 * CELL + CELL / 2, 3), round(oy + y1 * CELL + CELL / 2, 3)]
def rects(mask):
    out, active = [], {}
    for y in range(H + 1):
        runs = set()
        if y < H:
            e = np.flatnonzero(np.diff(np.concatenate(([0], (mask[y] != 0).astype(np.int8), [0]))))
            runs = {(int(s), int(q) - 1) for s, q in zip(e[::2], e[1::2])}
        nxt = {r: active.pop(r, y) for r in runs}
        for (s, e), y0 in active.items(): out.append(cell_rect(s, y0, e, y - 1))
        active = nxt
    return out
def ring_coords(P):
    if P.geom_type != 'Polygon': P = max(P.geoms, key=lambda g: g.area)
    return [[round(x, 3), round(y, 3)] for x, y in list(P.exterior.coords)[:-1]]
def tris(P):
    return [[world(q) for q in list(t.exterior.coords)[:-1]]
            for g in ([P] if P.geom_type == 'Polygon' else list(P.geoms))
            for t in constrained_delaunay_triangles(g).geoms if t.area > 1e-6]


def stair_layout(cfg):
    """Dog-leg stair from the drawn numbers: nine treads, a half landing as the tenth riser, nine treads back."""
    (t0, t1), land, (c0, c1) = cfg['treads'], cfg['land'], cfg['across']
    n, rise, go = 9, FLOOR_H / 20, (t1 - t0) / 9; mid = (c0 + c1) / 2
    first, second = ((c0, mid), (mid, c1)) if cfg['up'] == 0 else ((mid, c1), (c0, mid))
    def r(a0, a1, b):
        a = sorted((a0, a1)); q = [b[0], a[0], b[1], a[1]] if cfg['axis'] == 'y' else [a[0], b[0], a[1], b[1]]
        return [round(v, 3) for v in q]
    treads = [{'rect': r(t0 + i * go, t0 + (i + 1) * go, first), 'height': round((i + 1) * rise, 4), 'flight': 0} for i in range(n)]
    treads.append({'rect': r(t1, land, (c0, c1)), 'height': round(10 * rise, 4), 'flight': -1})
    treads += [{'rect': r(t1 - i * go, t1 - (i + 1) * go, second), 'height': round((11 + i) * rise, 4), 'flight': 1} for i in range(n)]
    return {'rect': r(t0, land, (c0, c1)), 'hole': r(t0, land, (c0, c1)), 'entrance': cfg['entrance'], 'treads': treads,
            'divider': r(t0, t1, (mid - .06, mid + .06)), 'run': round(abs(go), 3), 'landing': round(abs(land - t1), 3),
            'open': r(t0, t0 + (.08 if t0 > t1 else -.08), first)}


STAIRS = {sid: {'id': sid, **stair_layout(cfg)} for sid, cfg in STAIR.items()}


def toilet_parts(k):
    """Stalls, urinals and basins as drawn (heights are model approximations); the north 女廁 has two more bays from 4F up."""
    panels, fix = [], []
    P = lambda *r: panels.append([round(v, 3) for v in r])
    F = lambda room, r, h: fix.append({'r': [round(v, 3) for v in r], 'y': [0, h], 'm': 'white', 'room': room})
    if k == 'B':   # three squat stalls and a wheelchair stall (殘障用廁所) each, four urinals
        X = (-60.78, -59.68, -58.58, -57.47)
        for room, y0, y1, front, s in (('女廁', 51.95, 53.14, 53.14, 1), ('男廁', 56.30, 57.45, 56.30, -1)):
            back = y0 if s > 0 else y1
            for x in X[1:]: P(x - .02, y0, x + .02, y1)
            for x in X[:-1]: P(x, front - .02, x + .20, front + .02); F(room, [x + .40, *sorted((back + s * .22, back + s * .87)), x + .70, 0], .2); fix[-1]['r'] = [fix[-1]['r'][i] for i in (0, 1, 3, 2)]
            for a in sorted(((back, back + s * 1.60), (54.38, 54.40) if s > 0 else (54.52, 54.54))): P(X[0] - .02, min(a), X[0] + .02, max(a))
            F(room, [-61.55, *sorted((back + s * .08, back + s * .78))], .7); fix[-1]['r'] = [-61.55, fix[-1]['r'][1], -61.10, fix[-1]['r'][2]]
            F(room, [-57.08, *sorted((back + s * .03, back + s * .53))], .85); fix[-1]['r'] = [-57.08, fix[-1]['r'][1], -56.50, fix[-1]['r'][2]]
        for x in (-59.55, -58.80, -58.05, -57.19): F('男廁', [x - .18, 54.54, x + .18, 54.87], .95)
        for x in (-59.91, -59.17, -58.42, -57.68): P(x - .02, 54.54, x + .02, 54.98)
        return panels, fix
    X = (-60.65, -59.55, -58.40, -57.30)
    for room, y0, y1, front, back in (('南側女廁', 51.90, 53.25, 53.25, 52.0), ('南側男廁', 59.30, 60.47, 59.30, 60.40)):
        for x in X[1:]: P(x - .02, y0, x + .02, y1)
        for x in X[:-1]: P(x, front - .02, x + .30, front + .02); F(room, [x + .40, back + .15 if back < 55 else back - .85, x + .70, back + .80 if back < 55 else back - .20], .2)
    P(-60.67, 51.90, -60.63, 54.05); F('南側女廁', [-61.42, 52.02, -60.98, 52.72], .78); P(-60.67, 58.80, -60.63, 60.47); P(-60.67, 57.45, -60.63, 57.88); F('南側男廁', [-61.42, 59.72, -60.98, 60.42], .78)
    for x in (-60.05, -59.2, -58.45, -57.72): F('南側男廁', [x - .18, 57.45, x + .18, 57.78], .95)
    F('南側女廁', [-56.92, 51.95, -56.30, 52.45], .85); F('南側男廁', [-55.62, 59.0, -55.12, 59.55], .85)
    Y = (50.88, 51.90, 52.92, 53.95) if k in '123' else (49.43, 50.45, 51.45, 52.45, 53.45)
    for y in Y[0 if k > '3' else 1:]: P(-.95, y - .02, .32, y + .02)
    for y in Y[:-1]: P(-.97, y, -.93, y + .30); F('北側女廁', [-.55, y + .38, .10, y + .68], .2)
    P(-.97, Y[-1] + .85, -.93, 55.30); F('北側女廁', [-.62, 54.60, -.18, 55.30], .78)
    if k > '3': P(-.97, 48.80, -.93, 48.95)                                                            # 工具間
    for y in ((51.90, 53.30) if k in '123' else (50.90, 52.22)): F('北側女廁', [-3.22, y - .29, -2.72, y + .29], .85)
    for y in (58.97, 60.0, 61.0): P(-.95, y - .02, .32, y + .02); P(-.97, y, -.93, y + .28); F('北側男廁', [-.55, y + .36, .10, y + .66], .2)
    P(-.97, 57.45, -.93, 58.10); F('北側男廁', [-.62, 57.45, -.18, 58.15], .78); F('北側男廁', [-3.22, 58.45, -2.72, 59.03], .85)
    for y in (59.80, 60.62, 61.40): F('北側男廁', [-3.24, y - .18, -2.92, y + .18], .95)
    return panels, fix


def lecture_hall():
    """101: single seats with writing boards along every row, screen on the slanted partition, lectern; seats are model approximations."""
    fix, blocks = [], []
    def F(r, y0, y1, m, block=False):
        r = [round(v, 3) for v in r]; fix.append({'r': r, 'y': [round(y0, 3), round(y1, 3)], 'm': m, 'room': '101 視聽階梯教室'})
        if block: blocks.append(r)
    def seat(x, y, h, side):
        n, s = ((0, 1), (1, 0)) if side == 'n' else ((-1, 0), (0, 1))          # n = towards the stage
        def at(a0, a1, b0, b1): p = [x + s[0] * a0 + n[0] * b0, y + s[1] * a0 + n[1] * b0, x + s[0] * a1 + n[0] * b1, y + s[1] * a1 + n[1] * b1]; return [min(p[0], p[2]), min(p[1], p[3]), max(p[0], p[2]), max(p[1], p[3])]
        F(at(-.23, .23, -.2, .22), h + .40, h + .46, 'fabric'); F(at(-.23, .23, -.26, -.2), h + .44, h + .90, 'fabric'); F(at(-.04, .04, -.04, .04), h, h + .40, 'metal'); F(at(-.23, .12, .12, .34), h + .68, h + .71, 'wood')
        blocks.append([round(v, 3) for v in at(-.25, .25, -.26, .30)])
    for i, back in enumerate((_E[1], _E[2], [(-13.95, 36.93), (-11.40, 36.93), (-3.71, 34.87)])):
        (x0, y0), (x1, y1) = back[1], back[2]; h = .2 * (i + 1); x = -11.75
        while x < x1 - .85:
            y = y0 + (y1 - y0) * max(0, (x - x0)) / (x1 - x0); seat(x, y + .30, h, 'n'); x += .62
        if i < 2:
            (x2, y2), (x3, y3) = back[3], back[4]; y = y2 + .95
            while y < 46.9: x = x2 + (x3 - x2) * min(1, (y - y2) / (y3 - y2)); seat(x - .30, y, h, 'e'); y += .62
    for y in np.arange(37.6, 46.8, .62):
        if y < 42.2 or y > 44: seat(.55 if y < 44 else .35, float(y), .6 if y < 42.9 else .8, 'e')
    for x in np.arange(-11.2, -8.3, .62): seat(float(x), 34.25, 1.0, 'n')
    F([-7.6, 44.2, -6.9, 44.7], 0, 1.1, 'wood', True)
    c, r = STAGE['circle'][:2], STAGE['circle'][2]
    (ax, ay), (bx, by) = STAGE['a'], STAGE['b']; L = math.dist(STAGE['a'], STAGE['b']); u = ((bx - ax) / L, (by - ay) / L); n = (u[1], -u[0]); q = lambda t, d: [round(ax + u[0] * t + n[0] * d, 3), round(ay + u[1] * t + n[1] * d, 3)]
    diag = [{'a': STAGE['a'], 'b': STAGE['b'], 'w': .06, 'm': 'inner'}, {'a': q(1.3, .075), 'b': q(L - 1.3, .075), 'w': .012, 'bottom': 1.0, 'top': 2.75, 'm': 'screen'}]
    line = LineString([STAGE['a'], STAGE['b']]); k_ = int(L / .12); only = [[round(p.x - .1, 3), round(p.y - .1, 3), round(p.x + .1, 3), round(p.y + .1, 3)] for p in (line.interpolate(i / k_, normalized=True) for i in range(k_ + 1))]
    return fix, blocks, diag, only


def cut_window(w, O, walls):
    """Drawn sash -> (record, cut mask). Exterior when open air lies within 0.9 m on one side; the whole wall depth is opened."""
    a, b = w['a'], w['b']; ax = 0 if abs(a[0] - b[0]) > abs(a[1] - b[1]) else 1
    m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; n = [0, 0]
    def cell(p): q = to_px(p); return q if 0 <= q[0] < W and 0 <= q[1] < H else None
    def indoor(k_): p = list(m); p[1 - ax] += k_; c = cell(p); return bool(c and O[c[1], c[0]])
    def thick(sg):   # wall depth beyond the sash
        k_ = 0.
        while k_ < .5:
            p = list(m); p[1 - ax] += sg * k_; c = cell(p)
            if not c or not walls[c[1], c[0]]: break
            k_ += .025
        return k_
    if not (indoor(-.12) or indoor(.12)): return None
    out_ = next((sg for sg in (-1, 1) if not indoor(sg * .9)), 0)
    t = [thick(-1), thick(1)]; r = [min(a[0], b[0]), min(a[1], b[1]), max(a[0], b[0]), max(a[1], b[1])]
    r[1 - ax] -= max(t[0], .1) + .03; r[3 - ax] += max(t[1], .1) + .03
    if out_:
        r[1 - ax if out_ < 0 else 3 - ax] += out_ * .3; n[1 - ax] = out_
        p, q = list(a), list(b); p[1 - ax] += out_ * .12; q[1 - ax] += out_ * .12
        return {'a': [round(v, 3) for v in p], 'b': [round(v, 3) for v in q], 'normal': n}, rect_mask(r)
    n[1 - ax] = 1
    return {'a': a, 'b': b, 'normal': n, 'inner': round(max(.1, t[0] + t[1]), 3)}, rect_mask(r)


def under_stairs():
    """B1: the 儲藏室 under each stair as drawn: walls below the first flight and the landing, a closed door; everything ends under the stair above it."""
    low, doors_ = [], []
    for sid, cfg in STAIR.items():
        (t0, t1), (c0, c1) = cfg['treads'], cfg['across']; mid = (c0 + c1) / 2; go = (t1 - t0) / 9; rise = FLOOR_H / 20; sg = 1 if go > 0 else -1
        def r(a0, a1, b0, b1):
            a, b = sorted((a0, a1)), sorted((b0, b1)); return [round(v, 3) for v in ([b[0], a[0], b[1], a[1]] if cfg['axis'] == 'y' else [a[0], b[0], a[1], b[1]])]
        inner_ = -1 if cfg['up'] else 1                                          # the open half lies on this side of the middle
        for i in range(1, 9): low.append({'rect': r(t0 + i * go, t0 + (i + 1) * go, mid, mid - inner_ * .08), 'top': round((i + 1) * rise - .19, 3), 'low': True})
        far = c0 if cfg['up'] else c1; low.append({'rect': r(t1, t1 + sg * .1, mid - inner_ * .08, far), 'top': 1.59, 'low': True})
        e = far - inner_ * .12; doors_.append({'r': r(t1 - sg * .03, t1, e, e - inner_ * .72), 'y': [0, 1.55], 'm': 'wood', 'room': sid + '下儲藏室'})
    return low, doors_


def tank():
    x0, y0, x1, y1 = TANK; q = lambda r, a, b, m: {'r': [round(v, 3) for v in r], 'y': [a, b], 'm': m, 'room': 'B2 清水蓄水池'}
    out_ = [q([x0, y0, x1, y1 - .06], 0, 2.3, 'white'), q([x0 + .72, y0 + .74, x0 + 1.52, y0 + 1.54], 2.3, 2.38, 'steel')]
    out_ += [q([x0 - .28, y0 + y, x0 - .23, y0 + y + .05], 0, 2.6, 'steel') for y in (.34, .82)]
    return out_ + [q([x0 - .28, y0 + .34, x0 - .24, y0 + .87], z, z + .04, 'steel') for z in [round(.3 * i, 2) for i in range(1, 9)]]


INNER_WINDOW = (1.1, 2.25)   # corridor windows as at Zhili (the sheets give no heights)
floors_out, stairs_by_floor = [], {}

for k in ALL_FLOORS:
    Pk = OUTLINE[k]; O = poly_mask(Pk); sheet = walls_vec_data[LABEL[k]]
    er = max(1, int(round(WALL_BAND / CELL)))
    inner = cv2.erode(O, np.ones((2 * er + 1, 2 * er + 1), np.uint8)); band = O & (1 - cv2.erode(O, np.ones((7, 7), np.uint8)))   # shell at least 15 cm, thicker where drawn

    walls = np.zeros((H, W), np.uint8)
    for r in sheet['walls']: walls |= rect_mask(r)
    for r in NOT_WALL[k]: walls &= 1 - rect_mask(r)
    walls = (walls | band) & O
    n, cl, st, _ = cv2.connectedComponentsWithStats(walls, 8)   # lettering
    for i in range(1, n):
        x, y, w_, h_, area = st[i]
        if area * CELL * CELL < .7 and max(w_, h_) * CELL < 1.35 and not (min(w_, h_) * CELL < .56 and max(w_, h_) * CELL > .68 and area > .85 * w_ * h_): walls[cl == i] = 0   # free-standing columns stay
    for r in MORE_WALLS[k]: walls |= rect_mask(r) & O
    for r in ([-52.0, 51.76, -48.95, 52.2], [-27.7, 50.0, -27.4, 54.0]): walls &= 1 - rect_mask(r)   # even lift fronts
    for r in ELEVATORS: walls |= rect_mask(r) & O   # one set of shaft walls for every floor

    # Doors: every drawn swing plus the measured rest; the opening goes through the whole wall.
    openings = [[d['a'], d['b'], 'door'] for d in sheet['doors'] if not any(math.dist([(d['a'][0] + d['b'][0]) / 2, (d['a'][1] + d['b'][1]) / 2], q) < .45 for q in DROP[k])]
    for a, b in MORE_DOORS[k]:
        openings = [o for o in openings if math.dist([(o[0][i] + o[1][i]) / 2 for i in (0, 1)], [(a[i] + b[i]) / 2 for i in (0, 1)]) > .75]
        openings.append([a, b, 'door'])
    openings += [[a, b, 'glass'] for a, b in GLASS.get(k, [])]
    closed = walls.copy(); cuts = []
    for a, b, kind in openings:
        ax = 0 if abs(a[0] - b[0]) > abs(a[1] - b[1]) else 1
        r = [min(a[0], b[0]), min(a[1], b[1]), max(a[0], b[0]), max(a[1], b[1])]; probe = list(r); probe[1 - ax] -= .32; probe[3 - ax] += .32
        c = (r[1 - ax] + r[3 - ax]) / 2; r[1 - ax], r[3 - ax] = c - .1, c + .1
        spans = []   # wall thickness beside the opening: the thinner end counts (a column often stands at the other)
        for e in (r[ax], r[ax + 2]):
            sg = -1 if e == r[ax] else 1; hit = []
            for g_ in (.1, .2, .3, .4):
                for d_ in np.arange(-.25, .251, .05):
                    p = [e + sg * g_] * 2; p[1 - ax] = c + d_; q = to_px(p)
                    if walls[q[1], q[0]]: hit.append(c + d_)
                if hit: break
            if hit: spans.append((min(hit), max(hit)))
        if spans: lo_, hi_ = min(spans, key=lambda s: s[1] - s[0]); r[1 - ax], r[3 - ax] = lo_ - .02, max(hi_ + .02, lo_ + .1)
        for sg in (-1, 1):   # an outside door is cut through to the outer face
            for d_ in np.arange(.1, .61, .05):
                p = [0, 0]; p[ax] = (r[ax] + r[ax + 2]) / 2; p[1 - ax] = c + sg * d_; q = to_px(p)
                if not O[q[1], q[0]]: i_ = 1 - ax if sg < 0 else 3 - ax; r[i_] = (min if sg < 0 else max)(r[i_], c + sg * (d_ + .06)); break
        clear_ = list(r); clear_[1 - ax] = min(c - .34, r[1 - ax]); clear_[3 - ax] = max(c + .34, r[3 - ax])
        walls &= 1 - rect_mask(clear_)
        for e, sg in ((r[ax], -1), (r[ax + 2], 1)):   # jambs: the wall is drawn up to the frame, a few cm beside the leaf
            for g_ in np.arange(.05, .46, CELL):
                p0, p1 = [e + sg * g_] * 2, [e + sg * g_] * 2; p0[1 - ax], p1[1 - ax] = r[1 - ax], r[3 - ax]
                if (walls & rect_mask([*p0, *p1])).any():
                    if g_ > .05: j_ = list(r); j_[ax], j_[ax + 2] = sorted((e + sg * .03, e + sg * g_)); walls |= rect_mask(j_) & O
                    break
            else: print(f'{k}F door {a} {b}: no jamb at', round(e, 2))
        closed = closed | walls | rect_mask(r); cuts.append((a, b, kind, r, ax))

    # Spaces: connected areas with the doors shut; an area with several names is shared out by the nearest anchor.
    spaces = [{'name': nm, 'num': num, 'type': tp, 'anchor': anc} for nm, num, tp, anc in SPACES_DEF[k]]
    closed_ = closed.copy()
    for w in sheet['windows']:
        r = [min(w['a'][0], w['b'][0]), min(w['a'][1], w['b'][1]), max(w['a'][0], w['b'][0]), max(w['a'][1], w['b'][1])]; closed_ |= rect_mask([r[0] - .03, r[1] - .03, r[2] + .03, r[3] + .03]) & O
    if k == '1':
        for d_ in (UP_WEST, UP_EAST): closed_ |= rect_mask([d_['a'][0] - .08, d_['a'][1] - .08, d_['b'][0] + .08, d_['b'][1] + .08])   # raised doors
        for t_ in np.linspace(0, 1, 90): closed_ |= rect_mask([v + d_ for d_ in (-.06, .06) for v in (STAGE['a'][0] + t_ * (STAGE['b'][0] - STAGE['a'][0]), STAGE['a'][1] + t_ * (STAGE['b'][1] - STAGE['a'][1]))])
    n, cc = cv2.connectedComponents((O & (1 - cv2.morphologyEx(closed_, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)))).astype(np.uint8), connectivity=4)
    lab = np.zeros((H, W), np.int32); owner = {}
    for i, s in enumerate(spaces):
        px = to_px(s['anchor']); c = int(cc[px[1], px[0]])
        if not c: raise SystemExit(f"{k}F {s['name']}: anchor stands in a wall")
        owner.setdefault(c, []).append(i)
    yy, xx = np.mgrid[0:H, 0:W]
    for c, ids in owner.items():
        m = cc == c
        d2 = np.stack([(xx[m] - to_px(spaces[i]['anchor'])[0]) ** 2 + (yy[m] - to_px(spaces[i]['anchor'])[1]) ** 2 for i in ids])
        lab[m] = np.array(ids)[d2.argmin(0)] + 1
        if len(ids) > 1: print(f'{k}F one area:', ' + '.join(spaces[i]['name'] for i in ids))
    for c in range(1, n):   # pockets without a name are closed ducts
        m = cc == c
        if c not in owner:
            area = m.sum() * CELL * CELL
            if area > .4: ys, xs = np.nonzero(m); print(f'{k}F unnamed {area:.1f} m2 at x{ox + xs.min() * CELL:.1f}..{ox + xs.max() * CELL:.1f} y{oy + ys.min() * CELL:.1f}..{oy + ys.max() * CELL:.1f}')
            if area < 2.5: walls[m] = 1

    door_list, exits, swing, posts, exit_heads = [], [], [], [], []
    lintel_mask = np.zeros((H, W), np.uint8)
    def space_at(p):
        q = to_px(p); i = int(lab[q[1], q[0]]) if 0 <= q[0] < W and 0 <= q[1] < H else 0
        return spaces[i - 1] if i else None
    for a, b, kind, r, ax in cuts:
        mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; pt = lambda d_: [mid[0] + (d_ if ax else 0), mid[1] + (0 if ax else d_)]
        sides = [space_at(pt(sg * .6)) for sg in (-1, 1)]; outside = [not Pk.contains(Point(pt(sg * .6))) for sg in (-1, 1)]
        if any(outside):
            sg = -1 if outside[0] else 1
            exits.append({'manual': False, 'forceOpen': True, 'rect': [[round(v, 3) for v in r]], 'line': [world(a), world(b)], 'outside': world(pt(sg * .9)), 'inside': world(pt(-sg * .9))})
            if kind != 'glass':   # the lintel closes right on the door frame (top 2.248) and reaches into both jambs
                e_ = (0, .06) if ax else (.06, 0); exits[-1]['header'] = False
                exit_heads.append({'rect': [round(v, 3) for v in (r[0] - e_[0], r[1] - e_[1], r[2] + e_[0], r[3] + e_[1])], 'bottom': 2.24})
        else: lintel_mask |= rect_mask(r)
        if kind == 'glass': swing.append({'a': a, 'b': b}); continue
        if any(outside): room, to, sg = (sides[1] or sides[0]) if outside[0] else sides[0], 'outside', -1 if outside[0] else 1
        else:
            if not all(sides): print(f'{k}F door at {mid} opens on nothing', [s and s['name'] for s in sides]); continue
            i = 0 if sides[0]['type'] not in OPEN_TO else 1
            if all(s['type'] not in OPEN_TO for s in sides): i = 0 if sides[0]['type'] == 'service' else 1
            room, to, sg = sides[i], 'corridor' if sides[1 - i]['type'] in OPEN_TO else 'room', 1 if i == 0 else -1
        c0, c1 = r[1 - ax], r[3 - ax]; A, B_ = [0, 0], [0, 0]; A[ax], B_[ax] = r[ax], r[ax + 2]; A[1 - ax] = B_[1 - ax] = (c0 + c1) / 2
        o = [0, 0]; o[1 - ax] = sg
        door_list.append({'name': str(room['num'] or room['name']), 'label': room['name'], 'kind': room['type'], 'to': to, 'line': [world(A), world(B_)], 'frame': [round(max(.12, c1 - c0), 3), 0], 'out': o})
    if k in ('1', '2'):   # mullion between the two pairs of the front entrance
        y = GLASS[k][0][0][1]; posts.append([-29.40, y - .06, -29.25, y + .06])

    for l_ in LIFTS:   # hollow cars and door gaps; the header stays over each landing door
        s_, o_ = [[r[0] + CELL / 2, r[1] + CELL / 2, r[2] - CELL / 2, r[3] - CELL / 2] for r in (l_['shaft'], l_['opening'])]
        ax_, up_ = (0 if l_['face'] == 'x0' else 1), l_['face'] == 'y1'; o_[ax_] -= .1 if up_ else .2; o_[ax_ + 2] += .2 if up_ else .1
        lintel_mask |= walls & rect_mask(o_) & (1 - rect_mask(s_)); walls &= 1 - (rect_mask(s_) | rect_mask(o_))
    if k == '1':   # the two upper doors of 101
        for d_ in (UP_WEST, UP_EAST):
            (x0, y0), (x1, y1) = d_['a'], d_['b']; o_ = [x0 - .3, y0, x1 + .3, y1] if x0 == x1 else [x0, y0 - .3, x1, y1 + .3]
            cut = walls & rect_mask(o_); walls &= 1 - cut; exit_heads += [{'rect': q, 'bottom': round(2.24 + d_['y'], 3)} for q in rects(cut)]

    walls_final = walls.copy()
    stairs = [{q: v for q, v in s.items() if q != 'open'} for s in STAIRS.values()] if k != ORDER[-1] else []
    stairs_by_floor[k] = stairs

    exit_polys = []
    sills, heads, glass = [], [], []
    for w in sheet['windows']:
        got = cut_window(w, O, walls_final)
        if not got: continue
        rec, m = got; cut = m & walls_final
        if cut.sum() < 8: print(f'{k}F window without wall', w); continue
        mid = [(w['a'][0] + w['b'][0]) / 2, (w['a'][1] + w['b'][1]) / 2]
        wc = any(Point(mid).within(z.buffer(.1)) for z in (WC_W, WC_M, WC_NM, WC_NW4 if k > '3' else WC_NW))
        rec['sill'], rec['head'] = INNER_WINDOW if 'inner' in rec else (1.5, 2.3) if wc else (.9, 2.4)
        walls_final &= 1 - cut; rr = rects(cut)
        sills += [dict(rect=q, top=rec['sill']) for q in rr]; heads += [dict(rect=q, bottom=rec['head']) for q in rr]; glass.append(rec)

    if posts: g0 = next(r for a, b, kd, r, ax in cuts if kd == 'glass'); heads.append({'rect': [round(v, 3) for v in (posts[0][0], g0[1], posts[0][2], g0[3])], 'bottom': 2.4})
    if k == ORDER[-1]: sills += [{'rect': s['open'], 'top': 1.0, 'low': True} for s in STAIRS.values()]   # guard at the head of the last flight
    panels, wc_fix = toilet_parts(k)
    sills += [{'rect': [round(v, 3) for v in r], 'top': 2.0, 'low': True} for r in panels]
    if k == 'B': store, wc_more = under_stairs(); under_ = [{'r': q['rect'], 'y': [0, q['top']], 'm': 'inner', 'room': '梯下儲藏室'} for q in store]; wc_fix += wc_more; blocked_ = rect_mask(TANK)
    else: blocked_ = np.zeros((H, W), np.uint8)

    # Room furniture from room names (scripts/furnish.py); 1.4 m kept clear around all doors, corridor openings, exits and stair halls.
    def to_drawing(p):
        return [T['a'] * (p[0] - T['tx']) + T['b'] * (p[1] - T['tz']), -T['b'] * (p[0] - T['tx']) + T['a'] * (p[1] - T['tz'])]
    keep = np.zeros((H, W), np.uint8)
    for dr in door_list:
        a, b = to_drawing(dr['line'][0]), to_drawing(dr['line'][1])
        keep |= rect_mask([min(a[0], b[0]) - .2, min(a[1], b[1]) - .2, max(a[0], b[0]) + .2, max(a[1], b[1]) + .2])
    # Also protect every real open doorway where a corridor touches a non-corridor room
    corr_mask = np.zeros((H, W), np.uint8)
    for idx, sp in enumerate(spaces):
        if sp['type'] in OPEN_TO: corr_mask |= (lab == (idx + 1)).astype(np.uint8)
    keep |= (cv2.dilate(corr_mask, np.ones((5, 5), np.uint8)) & (lab > 0) & (1 - corr_mask) & (1 - walls_final)).astype(np.uint8)
    for e in exits:
        for r in e['rect']: keep |= rect_mask(r)
    for hr in STAIRS.values(): keep |= rect_mask(hr['rect'])
    rad_px = int(round(1.4 / CELL))
    keep = cv2.dilate(keep, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * rad_px + 1, 2 * rad_px + 1)))
    spaces_with_mask = [{**sp, 'mask': (lab == (idx + 1)).astype(np.uint8) & (1 - blocked_)} for idx, sp in enumerate(spaces) if sp['type'] not in ('toilet', 'stair') and sp['num'] != '101']
    furniture, fblocks = furnish_floor(spaces_with_mask, walls_final, keep, O, H, W, CELL, ox, oy, CELL)
    if k == 'B':
        furniture += [{'r': [a[0] - .1, y - .12, b[0] + .1, y + .12], 'y': [2.26, 2.62], 'm': 'steel', 'room': '捲門'} for a, b in SHUTTERS for y in (a[1] + (-.2 if a[1] < 56 else .2),)]
        furniture += tank(); fblocks += [TANK, [TANK[0] - .28, TANK[1] + .3, TANK[0], TANK[1] + .9]]
    furniture += wc_fix; fblocks += [f['r'] for f in wc_fix if f['y'][1] > .5 and '儲藏室' not in f['room']]
    if k == 'B': furniture += under_
    heads += exit_heads; extra = {}
    if k == '1':
        hall, hall_blocks, diag, only = lecture_hall(); furniture += hall; fblocks += hall_blocks; extra = {'diagWalls': diag, 'blockOnly': only}
        sills.append({'rect': [-4.92, 49.10, -4.78, 51.90], 'top': 1.35, 'low': True})                    # guard of the steps to the ⊕110 landing
        for d_, o_, t_ in ((UP_WEST, [-1, 0], 'outside'), (UP_EAST, [0, 1], 'corridor')):
            door_list.append({'name': '101', 'label': '101 視聽階梯教室', 'kind': 'hall', 'to': t_, 'line': [world(d_['a']), world(d_['b'])], 'frame': [.14, 0], 'out': o_, 'raise': d_['y']})
    if k == '2': next(e for e in exits if abs(to_drawing(e['line'][0])[1] - 30.5) < .3)['steps'] = NORTH_STEPS

    wall_rects = split_at_corners(rects(walls_final.astype(np.uint8)), Pk)
    floors_out.append({
        'key': k, 'label': LABEL[k], 'level': LEVEL[k], 'outline': ring_coords(Pk),
        'walls': wall_rects,
        'lintels': rects(lintel_mask.astype(np.uint8)),
        'sills': sills, 'heads': heads, 'windows': glass,
        'doors': door_list, 'exits': exits, 'swingDoors': swing, 'doorPosts': posts, 'stairs': stairs,
        'furniture': furniture, 'furnitureBlocks': fblocks, **extra,
        'spaces': [{'name': s['name'], 'num': s.get('num'), 'type': s['type'], 'anchor': world(s['anchor'])} for s in spaces]
    })

for i, fl in enumerate(floors_out):
    slab = OUTLINE[fl['key']]
    open_ = OPEN.get(fl['key'])
    if open_ is not None: slab = unary_union([slab, open_]).buffer(.012, join_style=2).buffer(-.012, join_style=2)
    if i > 0:
        for st in stairs_by_floor[ORDER[i - 1]]: slab = slab.difference(box(*st['hole']))
    slab = slab.buffer(0); parts = [slab] if slab.geom_type == 'Polygon' else list(slab.geoms)
    fl['slab'] = [[ring_coords(p), *[[[round(x, 3), round(y, 3)] for x, y in h.coords][:-1] for h in p.interiors]] for p in parts if p.area > .5]
    fl['slabTriangles'] = [[world(q) for q in list(t.exterior.coords)[:-1]] for p in parts for t in constrained_delaunay_triangles(p).geoms if t.area > 1e-6]
    if open_ is not None:
        fl['tileTriangles'] = tris(slab.intersection(OUTLINE[fl['key']]).buffer(0)); fl['outdoorTriangles'] = tris(open_.buffer(0))
    # T-bar ceiling triangles for indoor spaces only (excludes stairwells going up and 2F outdoor decks)
    ceil = OUTLINE[fl['key']]
    for st in fl['stairs']: ceil = ceil.difference(box(*st['hole']))
    fl['ceilingTriangles'] = tris(ceil.buffer(0))
    if fl['key'] == '1':
        tier = {'tiers': True, 'noCeilHole': True, 'hole': [0, 0, .001, .001], 'run': 1.0, 'landing': 0, 'entrance': 'y1'}
        fl['stairs'] = fl['stairs'] + [{'id': '101 階梯座位', 'rect': [-13.95, 33.70, 1.05, 49.08], **tier, 'treads': HALL_TREADS}, {'id': '101 側梯', 'rect': [-15.80, 33.70, -13.76, 39.25], **tier, 'treads': SIDE_TREADS},
                                       {'id': '101 後門台階', 'rect': [-4.78, 48.88, .40, 51.80], **tier, 'treads': LOBBY_TREADS}]

top = OUTLINE[ORDER[-1]]
exposed = []
for a, b in zip(ORDER, ORDER[1:]):
    R = OUTLINE[a].difference(OUTLINE[b]).buffer(0)
    if b in OPEN: R = R.difference(OPEN[b].buffer(.02)).buffer(0)
    if R.area > 1:
        exposed.append({'level': LEVEL[b], 'triangles': tris(R)})

side = [[SIDE[0], SIDE[1], SIDE[0] + .15, SIDE[3]], [SIDE[0], SIDE[1], SIDE[2], SIDE[1] + .10]]   # parapet of the outside stair of 101
out = {
    'version': 2, 'building': 444867692, 'key': 'gauss', 'signText': '高斯大樓',
    'sign': {'a': world([-32.0, 64.10]), 'b': world([-26.6, 64.10]), 'outside': world([-29.3, 65.1]), 'level': LEVEL['1'] + 2.95, 'width': 3.6},
    'floorHeight': FLOOR_H, 'slab': SLAB, 'transform': T,
    'finish': {'wall': '#ece6d6', 'paint': {'floors': [LABEL[k] for k in ORDER], 'color': '#d9d2c3'}, 'skirting': '#2c2d30', 'skirtingHeight': .1, 'tile': .6, 'ceilingHeight': 3.05, 'ceilingPanel': .6},
    'outline': ring_coords(unary_union([*OUTLINE.values(), *OPEN.values()]).buffer(.012, join_style=2).buffer(-.012, join_style=2)),
    'foundationRing': ring_coords(OUTLINE['1']), 'foundations': [{'level': 0, 'ring': ring_coords(g)} for g in OUTLINE['1'].difference(OUTLINE['B']).buffer(-.02, join_style=2).buffer(.02, join_style=2).geoms if g.area > .5] + [{'level': LEVEL['B'], 'ring': ring_coords(OUTLINE['B'])}], 'elevators': LIFTS,
    'towerOutline': ring_coords(TOWER), 'exposedRoofs': exposed,
    'source': {
        'walls': 'buildings/gauss/walls.json',
        'basis': 'B1～7F牆、門、窗、樓梯、廁所全部取自各層平面圖線稿（scripts/extract-gauss-walls.py）。',
        'approximate': '窗台與窗楣高度、門扇材質、廁所隔間高度、欄牆高度、外挑花台高度、101座位、電梯車廂、家具為模型近似。',
        'scope': 'B1～7F可步行室內與三座電梯。'
    },
    'floors': floors_out, 'facade': {}, 'roofTriangles': tris(top),
    'roofLevel': LEVEL[ORDER[-1]] + FLOOR_H, 'solidAbove': None, 'planters3F': PLANTERS,
    'westBank': west_bank(),
    'site': {'blocks': [{'r': q['rect'], 'y': [LEVEL['B'], round(LEVEL['B'] + q['top'], 3)]} for q in under_stairs()[0]],
             'groundOutline': [world(q) for q in ring_coords(unary_union([OUTLINE['1'], OPEN['1']]).buffer(.01, join_style=2))],
             'boxes': [{'r': [round(v, 3) for v in r], 'y': [0, 2.0], 'm': 'outer', 'block': True} for r in side]
                      + [{'r': r, 'y': [LEVEL[k], round(LEVEL[k] + 1.0, 3)], 'm': 'outer', 'block': True} for k, rs in PARAPET.items() for r in rs] + FRAME}
}
from close_rooms import apply_gauss   # closed rooms and door plates (user 2026-12-30)
out = apply_gauss(out)
(root / 'buildings/gauss/interior.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
print('Gauss interior:', ', '.join(f"{f['label']} walls {len(f['walls'])} doors {len(f['doors'])} windows {len(f['windows'])} exits {len(f['exits'])} stairs {len(f['stairs'])}" for f in floors_out))

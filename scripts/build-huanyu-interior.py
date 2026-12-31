"""Compile the Huanyu (化學系館／寰宇大樓) 1F–6F floor plans into a walkable interior.

Sources:
- buildings/huanyu/walls.json (vector wall extraction from source/floor-{1..6}.pdf via scripts/extract-huanyu-walls.py)
- buildings/zhili/building.json (shared drawing-frame transform)
- buildings/huanyu/building.json (base elevation = B1 at 35.198 m, floorHeight = 3.6 m)
Output: buildings/huanyu/interior.json.

Elevations (aligned to Central Plaza & S06 huanyuAccess):
- base = 35.198 m (B1, solid foundation down to terrain)
- 1F = base + 3.6 = 38.798 m (= Zhili 1F = Central Plaza lower)
- 2F = base + 7.2 = 42.398 m (= Zhili 2F = Central Plaza upper = S06 huanyuAccess T-plaza)
- 3F = base + 10.8 = 45.998 m
- 4F–6F = base + 14.4 / 18.0 / 21.6 m, roof at 25.2 m (walkable since 2026-12-23, user). 101 steps down 1.6 m below 1F (HALL).
"""
import json, math, sys
from pathlib import Path
import numpy as np, cv2
from shapely.geometry import Polygon, box, Point, LineString
from shapely.ops import unary_union
from shapely import constrained_delaunay_triangles

sys.path.insert(0, str(Path(__file__).resolve().parent))
from furnish_pieces import footprint, furnish as furnish_pieces, mask_polygon, seat_blocks

root = Path(__file__).resolve().parents[1]
walls_vec_data = json.loads((root / 'buildings/huanyu/walls.json').read_text())
geom = json.loads((root / 'buildings/huanyu/building.json').read_text())['geometry']
_Tz = json.loads((root / 'buildings/zhili/building.json').read_text())['geometry']['drawingFootprint']['transform']
# User-verified rigid shift in Zhili drawing metres (2026-12-04 1F/2F dual-floor alignment tool):
# Huanyu 1F 101 south wall sits flush against Zhili 1F north wall (eliminating the (-156.4,-229.0) gap),
# while 2F 接未來廣場 docks cleanly to Zhili 2F 化學系廣場.
DX, DY = 8.92, 0.52
T = {
    'a': _Tz['a'], 'b': _Tz['b'],
    'tx': round(_Tz['tx'] + _Tz['a'] * DX - _Tz['b'] * DY, 6),
    'tz': round(_Tz['tz'] + _Tz['b'] * DX + _Tz['a'] * DY, 6),
}

CELL, FLOOR_H, SLAB = .05, geom.get('floorHeight', 3.6), .2
ALL_FLOORS = ['B', '1', '2', '3', '4', '5', '6', 'R']   # B1 and the walkable roof since 2026-12-30
ORDER = ALL_FLOORS
# Huanyu base is B1 (0.0); 1F = 3.6 (lower plaza), 2F = 7.2 (upper plaza), 3F = 10.8, 4F..6F = 14.4..21.6.
LEVEL = {k: {'B': 0, 'R': 7}.get(k) * FLOOR_H if k in 'BR' else int(k) * FLOOR_H for k in ALL_FLOORS}
LABEL = {k: 'B1' if k == 'B' else k + 'F' for k in ALL_FLOORS}

# Exterior faces read off the sheets (Zhili drawing metres, 2026-12-23). Only enclosed space: the drawn 平台／陽台 are OPEN areas.
TOILET_S = [box(-56.23, -14.40, -49.07, -11.03), box(-56.23, -8.23, -49.07, -4.90)]
TOILET_N = [box(9.95, -16.27, 16.60, -11.03)]
STAIRS_OUT = [box(-49.33, -18.40, -46.0, -11.0), box(6.40, -18.40, 9.97, -11.0)]
CORRIDORS = [box(-53.60, -11.15, -45.9, -8.10), box(-49.10, -8.30, -45.93, 19.40)]
OUTLINE = {
    '1': unary_union([*TOILET_S, *TOILET_N, *STAIRS_OUT, *CORRIDORS,
        box(-46.15, -21.17, -24.43, 1.67), box(-24.60, -18.20, -14.95, -1.0), box(-15.20, -21.17, 6.45, -1.0),   # main block; 玄關 set back to its door line
        box(6.35, -11.15, 13.53, -8.0), box(-0.95, -8.20, 13.53, 14.97),                                          # corridor end, 102, 101
        box(-59.03, -5.10, -49.0, 15.87), box(-56.40, 15.70, -49.0, 19.43),                                       # 111, 112, 東南梯
        box(-46.0, 1.55, -31.50, 15.87), box(-46.0, 15.70, -38.47, 22.97)]).buffer(0),                            # 113, 114
    '2': unary_union([*TOILET_S, *TOILET_N, *STAIRS_OUT, *CORRIDORS,
        box(-46.15, -21.17, -31.60, -11.0), box(-31.80, -18.23, -28.10, -11.0), box(-28.20, -15.63, -11.50, -11.0),   # 207, 206, 大廳
        box(-11.60, -18.23, -7.90, -11.0), box(-8.10, -21.17, 6.45, -11.0),                                           # 202, 201
        box(-46.15, -11.15, 6.45, -1.0), box(-46.15, -1.2, -38.50, 1.67), box(6.35, -11.15, 13.33, -8.0),              # corridor, 203-210, 216
        box(-46.0, 1.55, -41.63, 5.0), box(-46.0, 4.90, -38.47, 8.60), box(-46.0, 8.35, -31.53, 15.87),                # passage to the terrace, 214, 215
        box(-46.0, 15.70, -38.47, 22.97), box(-59.03, -5.10, -49.0, 12.13), box(-56.15, 12.0, -49.0, 15.87),
        box(-56.40, 15.70, -49.0, 19.43)]).buffer(0),
    '3': unary_union([*TOILET_S, *TOILET_N, *STAIRS_OUT, *CORRIDORS,
        box(-46.15, -18.23, -24.43, -11.0), box(-24.60, -15.60, -15.10, -11.0), box(-15.30, -18.23, 6.45, -11.0),      # 304-306, 交誼空間, 301
        box(-46.15, -11.15, 6.45, -1.0), box(-46.15, -1.2, -31.50, 1.40), box(-8.20, -1.2, 6.45, 1.47),                # 307, 308, 314, 303, 302
        box(6.35, -11.15, 13.53, -8.0),
        box(-46.0, 1.30, -38.47, 8.60), box(-46.0, 8.40, -36.37, 22.97),                                              # 312, 313
        box(-59.03, -5.10, -49.0, 15.87), box(-56.40, 15.70, -49.0, 19.43)]).buffer(0),
    '4': unary_union([*TOILET_S, *TOILET_N, *STAIRS_OUT, *CORRIDORS,
        box(-46.15, -18.23, 6.45, -11.0), box(-46.15, -11.15, 6.45, -.65), box(-42.7, -1.2, -24.45, 1.65), box(-15.25, -1.2, 6.45, 1.65),   # 401-405, 406-410
        box(6.35, -11.15, 13.53, -8.0), box(-46.0, -.8, -36.35, 15.93),                                               # corridor end, 413, 414, 415
        box(-59.03, -5.10, -49.0, 15.87), box(-56.40, 15.70, -49.0, 19.43)]).buffer(0),
}
# 5F and 6F differ only in the middle of the west front: 504 stands behind a 露台, 604 a little further out.
_TOP = [*TOILET_S, *TOILET_N, *STAIRS_OUT, box(-53.60, -11.15, -45.9, -8.10), box(-49.35, -8.30, -45.93, 20.75),
        box(-46.15, -21.17, -28.15, -11.0), box(-28.3, -18.10, -11.6, -11.0), box(-11.70, -21.17, 6.45, -11.0),              # 501-507
        box(-46.15, -11.15, 13.53, -.70), box(-42.7, -1.0, -35.45, 1.65), box(-31.95, -1.0, -24.45, 1.65), box(-8.30, -1.0, 6.45, 1.65),   # 508-514
        box(-46.0, -1.0, -36.35, 15.90), box(-46.0, 15.70, -38.47, 23.0),                                             # 518-521
        box(-56.35, -5.10, -49.0, -1.6), box(-59.03, -1.80, -49.0, 15.87), box(-56.40, 15.70, -49.0, 19.43)]
OUTLINE['5'] = unary_union(_TOP).buffer(0)
OUTLINE['6'] = unary_union([*_TOP, box(-24.75, -18.45, -15.0, -17.0)]).buffer(0)

# B1 (floor-B.pdf) lies under the west part of the building only, between the 西南梯 and the 中梯.
OUTLINE['B'] = unary_union([box(-49.33, -18.40, -46.0, -4.70), box(-46.15, -21.17, -24.43, -1.0), box(-24.60, -11.62, -20.50, -1.0)]).buffer(0)
# Roof: the 6F sheet draws all four stairs going on up, and the 2023 orthophoto shows their halls standing on the roof; there is no roof sheet.
ROOF_HALLS = {'北梯': [6.40, -18.40, 9.97, -11.0], '西南梯': [-49.33, -18.40, -46.0, -11.0], '中梯': [-24.60, -8.15, -20.83, -1.0], '東南梯': [-56.40, 15.70, -49.0, 19.43]}
ROOF_H = 3.0   # estimate
OUTLINE['R'] = unary_union([box(*r) for r in ROOF_HALLS.values()])


def split_at_corners(rs, P):
    """The runtime picks brick or wall paint per wall piece from its middle, so a piece running past a corner of the outline
    showed room paint outside (or brick inside). Cut such pieces at the corner."""
    out = list(rs)
    for x, y in [q for g in ([P] if P.geom_type == 'Polygon' else P.geoms) for q in list(g.exterior.coords)[:-1]]:
        nxt = []
        for r in out:
            done = False
            for o, v, w in ((0, x, y), (1, y, x)):
                if r[o] + .1 < v < r[o + 2] - .1 and r[1 - o] - .3 < w < r[3 - o] + .3:
                    a, b = list(r), list(r); a[o + 2] = b[o] = round(v, 3); nxt += [a, b]; done = True; break
            if not done: nxt.append(r)
        out = nxt
    return out


TOWER = OUTLINE['6']

# Load existing Central Plaza upper polygon (in drawing coords) so 2F balcony bridges cleanly up to it
# WITHOUT ever overlapping existing upper-plaza tiles or protruding past existing railings.
_campus = json.loads((root / 'data/campus.json').read_text())
def _to_d(p):
    return (T['a'] * (p[0] - T['tx']) + T['b'] * (p[1] - T['tz']), -T['b'] * (p[0] - T['tx']) + T['a'] * (p[1] - T['tz']))
EXISTING_UPPER = unary_union([
    Polygon([_to_d(q) for q in reg[0]], [[_to_d(q) for q in h] for h in reg[1:]]).buffer(0)
    for reg in _campus['courtyard']['floorRegions']['upper']
]).buffer(0)

# 2F outdoor walkable decks (open to sky, tiled):
# - West 露台／陽台 meets S06 huanyuAccess T-plaza flush at y=-21.00
# - East 陽台 follows floor-2.pdf's own drawn 2F balcony & terrace, strictly minus EXISTING_UPPER (zero overlap!)
# The bridge rails fold back into the terrace and leave a small open well beside each column (floor-2.pdf).
DECK_WEST_2F = box(-28.25, -21.00, -11.55, -15.35).difference(unary_union([OUTLINE['2'], box(-24.40, -21.1, -23.03, -19.92), box(-16.67, -21.1, -15.35, -19.92)]))
DECK_EAST_2F = unary_union([
    box(-38.90, -1.35, 13.55, 2.10),     # East 陽台 along 209–203 (exact floor-2.pdf balcony)
    box(-1.50, -7.85, 13.55, 16.00),     # North-east 接未來廣場 over 1F 101 (clipped strictly against EXISTING_UPPER)
    box(-41.70, -1.35, -31.50, 8.60),    # South-middle terrace between 209/210 and 214/215
]).difference(EXISTING_UPPER).difference(OUTLINE['2']).buffer(0)
DECK_2F = unary_union([DECK_WEST_2F, DECK_EAST_2F]).buffer(0)

# 1F drawn 平台 (paved, under the 2F or open to the sky). The ground outside the west and south ones lies about 3.5 m lower in the
# game (the sheets draw a few steps), so their outer edges carry a 1.0 m parapet instead of an exit.
OPEN_1F = unary_union([box(-24.80, -21.17, -14.95, -18.05), box(-57.5, -11.15, -53.5, -8.10), box(-51.80, 19.30, -45.95, 22.97),
                       box(-3.33, 9.23, -0.85, 14.97)]).difference(OUTLINE['1']).buffer(0)
PARAPET = {'1': [[-24.45, -21.17, -15.15, -21.02], [-57.5, -11.15, -57.35, -8.1], [-56.25, -11.15, -53.6, -11.0], [-57.5, -11.15, -56.2, -11.0], [-57.5, -8.25, -56.2, -8.1],
                 [-51.80, 19.40, -51.65, 22.97], [-51.80, 22.82, -46.0, 22.97], [-51.80, 19.40, -49.1, 19.55],
                 [-3.33, 9.23, -3.18, 14.97], [-3.33, 14.82, -0.95, 14.97]],   # 101's side stair: only the pit wall; the glazed porch above it is facilities/plaza-nook (user photo 2026-12-24)
           '2': [[-28.4, -21.0, -28.25, -18.2], [-11.55, -21.0, -11.4, -18.2]]}   # the terrace ends (solid: one could step off 7 m, 2026-12-24); its front and the bridge carry the round rail of facilities/huanyu-platform
# 陽台 nobody can walk onto (the sheets draw only windows towards them): parapets round the roof slab. [rect, floor]
BALCONY = [([-56.23, -11.05, -56.08, -8.2], '2'), ([-56.23, -11.05, -56.08, -8.2], '3'),
           ([-59.03, 12.1, -58.88, 15.87], '2'), ([-59.03, 15.72, -56.2, 15.87], '2'),
           *[(r, k) for k in '23' for r in ([-49.17, 19.4, -49.02, 22.97], [-49.17, 22.82, -46.0, 22.97])],
           ([-31.7, -21.17, -28.25, -21.0], '2'), ([-11.6, -21.17, -8.0, -21.0], '2'),
           ([-46.15, -21.17, -31.6, -21.0], '3'), ([-46.15, -21.0, -46.0, -18.4], '3'), ([-31.75, -21.0, -31.6, -18.2], '3'),
           ([-8.1, -21.17, 6.45, -21.0], '3'), ([-8.1, -21.0, -7.95, -18.2], '3'), ([6.3, -21.0, 6.45, -18.4], '3'),
           ([-31.65, 8.4, -31.5, 15.87], '3'), ([-36.4, 8.4, -31.5, 8.55], '3'), ([-36.4, 15.72, -31.5, 15.87], '3')]

# 4F–6F 陽台／露台: floor slab, tiles and a 1 m parapet along every free edge (some are reached by a drawn door, the rest have windows only).
_WB = box(-56.23, -11.05, -53.55, -8.15)
OPEN = {'1': OPEN_1F, '2': DECK_2F,
        '4': unary_union([_WB, box(-24.55, -.8, -15.15, 1.65), box(-49.10, 19.35, -36.35, 22.97), box(-46.1, 15.85, -36.35, 22.97)]),
        '5': unary_union([_WB, box(-28.3, -21.17, -11.6, -18.0), box(-59.03, -5.10, -56.2, -1.7), box(-35.55, -.8, -31.85, 1.65), box(-24.55, -.8, -8.2, 1.65), box(-49.35, 20.6, -45.9, 23.0)]),
        '6': unary_union([_WB, box(-28.3, -21.17, -24.6, -18.0), box(-15.15, -21.17, -11.6, -18.0), box(-59.03, -5.10, -56.2, -1.7), box(-35.55, -.8, -31.85, 1.65), box(-49.35, 20.6, -45.9, 23.0)])}
for _k in '456': OPEN[_k] = OPEN[_k].difference(OUTLINE[_k]).buffer(-.01).buffer(.01, join_style=2)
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
for _k in '456': PARAPET[_k] = free_edges(OPEN[_k], OUTLINE[_k])
OPEN['R'] = OUTLINE['6'].difference(OUTLINE['R']).buffer(0)
# Closed volumes and plant on the roof, placed from the orthophoto (heights and shapes are estimates): the raised roofs over the toilets, the
# room west of the 中梯 and the machine room of the south lift.
ROOF_BLOCKS = [[9.97, -16.15, 16.38, -11.0], [-56.38, -14.25, -49.33, -11.0], [-29.40, -8.15, -24.60, -1.0], [-48.30, -5.0, -41.50, 1.50]]
ROOF_BLOCKS = [list(box(*r).intersection(OUTLINE['6']).bounds) for r in ROOF_BLOCKS]
_up = unary_union([box(*r) for r in [*ROOF_HALLS.values(), *ROOF_BLOCKS]]).buffer(.02, join_style=2)
ROOF_EDGE = [[round(v, 3) for v in g.bounds] for r in free_edges(OUTLINE['6'], Point(500, 500), .2) for d in [box(*r).difference(_up)] for g in ([d] if d.geom_type == 'Polygon' else d.geoms) if g.area > .01]   # the raised walls close the rest
# Plant on the deck: [rect, bottom, top, material, round]; blocked up to head height.
ROOF_PLANT = [([-37.6, -20.2, -34.9, -17.1], 0, 2.2, 'white', 0), ([-37.2, -19.9, -35.3, -18.0], 2.2, 2.3, 'dark', 1),                              # cooling tower
              ([-43.4, -16.9, -39.4, -14.5], 0, 1.7, 'metal', 0), ([-4.2, -16.9, -.2, -14.5], 0, 1.7, 'metal', 0),                                 # air handlers
              ([-39.4, -16.2, -4.2, -15.5], .5, 1.1, 'white', 0), *[([x, -16.1, x + .12, -15.6], 0, .5, 'steel', 0) for x in range(-38, -5, 4)],     # the long white duct on its feet
              *[([x, -19.9, x + 1.5, -18.4], a, b, m, 1) for x in (-43.6, -41.8, -2.6, -.9) for a, b, m in ((0, .35, 'trim'), (.35, 2.05, 'tank'))]]   # yellow water tanks# Free-standing columns and beams in front of the set-back 3F／4F (the sheets cross these bays out: open down to the floor below); they carry 5F.
FRAME = [{'r': [x, -21.17, x + .45, -20.4], 'y': [7.2 if x in (-24.85, -15.35) else 10.8, 17.8], 'm': 'outer', 'block': True} for x in (-46.2, -39.1, -31.95, -24.85, -15.35, -8.2, -1.1, 5.95)]
FRAME += [{'r': [-24.85, -21.17, -14.9, -21.02], 'y': [-.3, 3.6], 'm': 'outer'}]   # face of the 1F platform beside the narrower drawn bridge
FRAME += [{'r': [-45.75, -20.8, 5.95, -20.45], 'y': [13.95, 14.4], 'm': 'outer'}, {'r': [13.08, -1.3, 13.53, -.7], 'y': [7.2, 17.8], 'm': 'outer', 'block': True}]
FRAME += [{'r': r, 'y': [z - .45, z], 'm': 'outer'} for z in (10.8, 14.4) for r in ([13.13, -7.95, 13.48, -1.3], [6.45, -1.2, 13.08, -.8])]

# 101 視聽階梯教室. The sheet gives no levels, but the entrances and the projection room stand at the north end on 1F, the south-west side
# door opens onto a landing at the foot of ten drawn risers, and the 2F terrace lies right above: so the rows step DOWN to the south.
# Ten risers of 16 cm: 1.6 m (model value, user 2026-12-23: 自行判斷); nine rows 1.0 m deep, then the level front with the blackboard.
RISE, HALL_DROP = .16, 1.6
HALL = [-.70, 2.4, 13.10, 14.75]
HALL_TREADS = [[HALL[0], round(2.4 + i, 3), HALL[2], round(3.4 + i, 3), round(-RISE * (i + 1), 3)] for i in range(9)] + [[HALL[0], 11.4, HALL[2], HALL[3], -HALL_DROP]]
SIDE_DOOR = [[-.93, 12.45], [-.93, 13.58]]
SIDE_TREADS = [[-3.18, round(9.42 + i * .25, 3), -1.0, round(9.67 + i * .25, 3), round(-RISE * (i + 1), 3)] for i in range(9)] + [[-3.18, 11.67, -1.0, 14.82, -HALL_DROP]]
DOOR_SILL = [-1.0, SIDE_DOOR[0][1], HALL[0], SIDE_DOOR[1][1], -HALL_DROP]
SIDE_PIT = [-3.18, 9.42, -1.0, 14.82]
PIT = unary_union([box(*r[:4]) for r in HALL_TREADS + SIDE_TREADS + [DOOR_SILL]]).buffer(.001, join_style=2).buffer(-.001, join_style=2)

# Stairs as drawn: nine 27 cm goings a flight, a half landing against the outer wall, 20 risers of 18 cm. `treads` runs from the
# lowest going to the landing, `up` is the half with the drawn break mark (the flight going up). The same on every floor.
STAIR = {
    '北梯':   {'treads': (-13.90, -16.33), 'land': -17.93, 'across': (6.50, 9.53), 'axis': 'y', 'up': 1, 'entrance': 'y1'},
    '中梯':   {'treads': (-5.10, -2.67), 'land': -1.42, 'across': (-24.35, -20.97), 'axis': 'y', 'up': 0, 'entrance': 'y0'},
    '西南梯': {'treads': (-13.90, -16.33), 'land': -17.93, 'across': (-48.95, -46.15), 'axis': 'y', 'up': 1, 'entrance': 'y1'},
    '東南梯': {'treads': (-52.27, -54.70), 'land': -55.90, 'across': (15.93, 18.98), 'axis': 'x', 'up': 0, 'entrance': 'x1'},
}
# Lifts (user 2026-12-23: 開放): the shaft blocks are solid except for the drawn cars and door gaps, one set for every floor.
ELEVATORS = [[-17.43, -6.85, -15.25, -2.65], [-45.95, -4.72, -42.55, -1.35]]
UPPER = ['1F', '2F', '3F', '4F', '5F', '6F']   # only the south car is drawn on B1; none on the roof
# User 2026-12-30: students do not go down to B1. The way down is walled off on 1F with a permanently closed door, no lift stops there and 找教室
# leaves its rooms out. B1 itself stays built; set this to False to open it again.
B1_SHUT = True
LIFTS = [
    {'id': '中1', 'floors': UPPER, 'bank': '中央電梯', 'face': 'x0', 'shaft': [-17.30, -6.60, -15.60, -4.90], 'opening': [-17.46, -6.24, -17.30, -5.22]},
    {'id': '中2', 'floors': UPPER, 'bank': '中央電梯', 'face': 'x0', 'shaft': [-17.30, -4.60, -15.60, -2.90], 'opening': [-17.46, -4.20, -17.30, -3.18]},
    {'id': '南', 'floors': UPPER if B1_SHUT else ['B1', *UPPER], 'bank': '南側電梯', 'face': 'y0', 'shaft': [-45.45, -4.60, -42.80, -1.90], 'opening': [-44.90, -4.76, -43.47, -4.60]},
]

# Doors the swing reader leaves out (double-acting pairs, toilets, leaves lying on a wall), measured on the sheets: [a, b].
# GLASS are the double-acting entrance doors: glass leaves, always passable.
_WC = [[[-50.27, -8.17], [-49.33, -8.17]], [[-50.95, -11.07], [-50.03, -11.07]], [[11.80, -12.83], [11.80, -11.80]], [[13.37, -12.83], [13.37, -11.80]]]
SHUTTERS = [[[-43.13, -11.25], [-41.02, -11.25]], [[-36.36, -8.05], [-34.24, -8.05]]]   # dashed 2.1 m gaps of B102 and B101: rolling shutters, drawn open (as in 高斯 B1)
MORE_DOORS = {
    'B': [[[-42.52, -7.43], [-42.52, -5.50]], *SHUTTERS],
    'R': [[[7.05, -11.08], [8.90, -11.08]], [[-48.60, -11.08], [-46.75, -11.08]], [[-23.65, -8.08], [-21.80, -8.08]], [[-49.08, 16.50], [-49.08, 18.35]]],
    '1': [*_WC, [[-42.52, -7.43], [-42.52, -5.57]], [[-45.97, 16.47], [-45.97, 17.5]], [[0.10, -4.30], [2.07, -4.30]], [[10.43, -4.30], [12.40, -4.30]]],
    '2': [*_WC, [[-23.9, -8.07], [-21.3, -8.07]], [[-49.17, 16.17], [-49.17, 18.73]],
          *[[[x, -1.33], [x + .77, -1.33]] for x in (-37.83, -30.70, -13.83, -6.93)]],
    '3': [*_WC, [[-3.5, -8.07], [-1.73, -8.07]], [[-.07, -8.07], [1.73, -8.07]], [[-49.17, 16.17], [-49.17, 18.73]]],
    '4': [*_WC, [[-49.21, 16.2], [-49.21, 18.75]], [[-17.39, -2.6], [-17.39, -1.7]], [[-20.42, -.72], [-18.55, -.72]]],
    '5': [*_WC, [[-49.18, 16.1], [-49.18, 18.65]], [[-45.92, 19.4], [-45.92, 20.35]], [[-58.33, -1.73], [-57.4, -1.73]], [[-35.55, .1], [-35.55, 1.1]]],
    '6': [*_WC, [[-49.26, 16.1], [-49.26, 18.65]], [[-45.99, 19.35], [-45.99, 20.3]], [[-58.42, -1.75], [-57.5, -1.75]], [[-35.55, .15], [-35.55, 1.12]], [[6.6, -11.33], [9.25, -11.33]]],
}
GLASS = {
    '1': [[[-21.73, -18.10], [-19.95, -18.10]], [[-19.80, -18.10], [-18.0, -18.10]], [[-20.4, -1.33], [-18.5, -1.33]],
          [[-53.53, -10.60], [-53.53, -8.63]], [[-48.5, 19.37], [-46.57, 19.37]]],
    '2': [[[-21.73, -15.50], [-19.95, -15.50]], [[-19.80, -15.50], [-18.0, -15.50]], [[-20.4, -1.33], [-18.5, -1.33]],
          [[-41.68, 2.33], [-41.68, 4.23]], [[7.60, -8.07], [9.73, -8.07]], [[10.0, -8.07], [12.1, -8.07]]],
    '3': [], '4': [], '5': [], '6': [], 'B': [], 'R': [],
}
# 玻璃磚 panels of 111 and 114 (drawn as hatched strips).
GLASS_BRICK = {'1': [[[-58.75, -4.23], [-58.75, -2.6]], [[-58.75, -.73], [-58.75, .9]], [[-38.73, 16.5], [-38.73, 18.3]], [[-38.73, 20.07], [-38.73, 21.93]]]}
# Lettering and leaf outlines read as wall.
NOT_WALL = {'B': [[-33.45, -7.35, -32.4, -6.65], [-39.55, -4.85, -38.97, -4.05], [-49.10, -12.65, -48.72, -11.40], [-46.42, -12.65, -46.17, -11.40], [-20.95, -2.90, -20.70, -1.55]], 'R': [], '1': [[2.9, -5.95, 3.4, -4.95], [-54, -11.0, -52.4, -10.62], [-54, -8.6, -52.4, -8.25], [-20.0, -18.0, -19.7, -17.0], [-42.4, -4.0, -39, -2.5], [-21.0, -2.5, -20.4, -1.55], [-33.25, .2, -32.9, 1.25]],
            '2': [[-42.0, -15.6, -39.5, -14.3], [-42.0, .5, -39.6, 1.5], [-54.6, -4.83, -53.5, -4.3], [-20.0, -15.4, -19.7, -14.3], [-21.0, -2.5, -20.4, -1.55]], '3': [], '4': [],
            '5': [[-25.45, -8.0, -24.6, -6.7]], '6': [[-25.55, -8.05, -24.6, -6.7]]}
# Room lettering of 5F/6F (研, 師 … read as wall): [centre x, y] of the names.
for _k, _dy in (('5', 0), ('6', -.05)):
    NOT_WALL[_k] += [[x - 1.75, y - .75 + _dy, x + 1.75, y + 1.2 + _dy] for x, y in ((-42.5, -16), (-33.5, -16), (-20, -14.8), (-6, -16.2), (2.8, -16), (-39, -4), (-28, -3.3), (-6, -4.8), (4.1, -4.8), (-53.6, 3.2), (-53.6, 12.2), (-41, 4.9), (-41.2, 12.8))]

for _k in NOT_WALL: NOT_WALL[_k] += [[-56.0, -14.22, -51.6, -14.0], [-55.9, -8.08, -52.0, -7.9]]   # stall hatching
# Short stretches drawn with a single line or broken by a symbol.
_ALL = [[11.76, -12.93, 13.40, -12.84], [9.70, -11.22, 11.86, -11.10], [11.74, -11.80, 11.86, -11.10]]   # lobby of the north toilets
MORE_WALLS = {
    'B': [[-31.10, -11.30, -24.40, -11.17], [-42.60, -5.50, -42.47, -4.70], [-42.60, -8.15, -42.47, -7.43]], 'R': [],
    '1': [*_ALL, [-20.98, -6.80, -20.83, -1.10], [-42.62, -8.15, -42.47, -7.43], [-46.05, 17.5, -45.92, 18.7]],
    '2': [*_ALL, [-20.98, -8.15, -20.83, -1.10], [-49.24, 18.73, -49.09, 19.40]],
    '3': [*_ALL, [-8.32, -8.10, -7.95, -7.96], [-20.98, -8.15, -20.83, -1.10], [-49.24, 18.73, -49.09, 19.40]],
    '4': [*_ALL, [-17.47, -1.72, -17.32, -.75], [-38.6, -12.1, -37.9, -11.2], [-20.98, -8.0, -20.83, -.75], [-49.28, 18.75, -49.13, 19.40]],
    '5': [*_ALL, [-38.6, -12.2, -37.9, -11.3], [-1.6, -12.2, -.9, -11.3], [-50.15, -1.75, -49.2, -1.05], [-20.98, -8.1, -20.83, -.8], [-49.25, 18.65, -49.10, 19.40]],
    '6': [*_ALL, [-38.7, -12.2, -38.0, -11.3], [-1.7, -12.2, -1.0, -11.3], [-50.2, -1.8, -49.3, -1.05], [-20.98, -8.1, -20.83, -.8], [-49.33, 18.65, -49.18, 19.40]],
}

# Room & space definitions per floor: (name, num, type, anchor_drawing_xy)
# Used for automatic doorway labeling, corridor-facing plaques, windows, and BFS reachability tests.
SPACES_DEF = {
    'B': [
        ('走廊', None, 'corridor', [-34.0, -9.7]),
        ('B101 受電室', 'B101', 'service', [-32.0, -4.5]),
        ('B102 空調主機房', 'B102', 'service', [-39.0, -15.5]),
        ('B103 瓦斯間', 'B103', 'service', [-40.8, -4.0]),
        ('B106 清水蓄水池', 'B106', 'service', [-28.2, -16.0]),
        ('中梯', None, 'stair', [-22.6, -6.4]),
        ('西南梯', None, 'stair', [-47.6, -12.6]),
    ],
    'R': [('北梯', None, 'stair', [8.0, -12.6]), ('中梯', None, 'stair', [-22.6, -6.4]), ('西南梯', None, 'stair', [-47.6, -12.6]), ('東南梯', None, 'stair', [-50.6, 17.5])],
    '1': [
        ('走廊', None, 'corridor', [-20.0, -9.7]),
        ('南翼走廊', None, 'corridor', [-47.6, 5.0]),
        ('玄關', None, 'corridor', [-20.0, -14.5]),
        ('116 儲藏間', '116', 'service', [-16.4, -2.0]),
        ('101 視聽階梯教室', '101', 'hall', [6.0, 1.2]),
        ('102 控制／放映室', '102', 'service', [6.0, -3.5]),
        ('103 普通教室', '103', 'classroom', [0.0, -16.0]),
        ('105 普通教室', '105', 'classroom', [-10.0, -16.0]),
        ('106 教具製作室', '106', 'classroom', [-8.0, -4.5]),
        ('107 普通教室', '107', 'classroom', [-30.0, -16.0]),
        ('108 普通教室', '108', 'classroom', [-41.0, -16.0]),
        ('109 玻璃加工器材室', '109', 'service', [-28.5, -4.0]),
        ('110 大型儲藏室', '110', 'service', [-38.5, -4.0]),
        ('111 化學藥品室(1)', '111', 'service', [-54.0, -1.0]),
        ('112 化學藥品室(2)', '112', 'service', [-54.0, 9.0]),
        ('113 玻璃加工器材室', '113', 'service', [-39.0, 8.0]),
        ('114 水處理室', '114', 'service', [-42.5, 19.5]),
        ('115 儲藏室', '115', 'service', [-44.3, -0.3]),
        ('北側男廁', None, 'toilet', [10.9, -14.6]),
        ('北側女廁', None, 'toilet', [14.2, -13.5]),
        ('南側男廁', None, 'toilet', [-53.0, -12.8]),
        ('南側女廁', None, 'toilet', [-53.0, -6.8]),
        ('北梯', None, 'stair', [8.0, -13.2]),
        ('中梯', None, 'stair', [-22.6, -6.0]),
        ('西南梯', None, 'stair', [-47.6, -13.2]),
        ('東南梯', None, 'stair', [-51.4, 17.5]),
    ],
    '2': [
        ('走廊', None, 'corridor', [-20.0, -9.7]),
        ('南翼走廊', None, 'corridor', [-47.6, 5.0]),
        ('201 物理化學實驗室', '201', 'classroom', [4.2, -12.5]),
        ('202 副室', '202', 'office', [-10.0, -14.5]),
        ('217 儲藏間', '217', 'service', [-16.4, -2.0]),
        ('203 系學會室', '203', 'office', [2.5, -4.5]),
        ('204 小型教室', '204', 'classroom', [-4.8, -4.5]),
        ('205 小型教室', '205', 'classroom', [-11.8, -4.5]),
        ('206 副室', '206', 'office', [-30.0, -14.5]),
        ('207 普通化學實驗', '207', 'classroom', [-40.3, -12.3]),
        ('208 小型教室', '208', 'classroom', [-28.5, -4.5]),
        ('209 小型教室', '209', 'classroom', [-35.5, -4.5]),
        ('210 瓦斯存放室', '210', 'service', [-40.8, -4.5]),
        ('211 有機實驗室', '211', 'classroom', [-50.4, -2.9]),
        ('213 副室', '213', 'office', [-54.0, 13.5]),
        ('214 副室', '214', 'office', [-42.5, 7.0]),
        ('215 分析實驗室', '215', 'classroom', [-40.0, 14.0]),
        ('216 儲藏室', '216', 'service', [-44.3, -0.3]),
        ('北側男廁', None, 'toilet', [10.9, -14.6]),
        ('北側女廁', None, 'toilet', [14.2, -13.5]),
        ('南側男廁', None, 'toilet', [-53.0, -12.8]),
        ('南側女廁', None, 'toilet', [-53.0, -6.8]),
        ('北梯', None, 'stair', [8.0, -13.2]),
        ('中梯', None, 'stair', [-22.6, -6.0]),
        ('西南梯', None, 'stair', [-47.6, -13.2]),
        ('東南梯', None, 'stair', [-51.4, 17.5]),
    ],
    '3': [
        ('走廊', None, 'corridor', [-20.0, -9.7]),
        ('南翼走廊', None, 'corridor', [-47.6, 5.0]),
        ('交誼空間', None, 'corridor', [-20.0, -13.5]),
        ('315 儲藏間', '315', 'service', [-16.4, -2.0]),
        ('301 系閱覽資料室', '301', 'library', [-4.0, -14.5]),
        ('303 系辦公室／302 系主任辦公室', '303', 'office', [-4.0, -4.5]),
        ('304 小型教室', '304', 'classroom', [-28.5, -14.5]),
        ('305 小型教室', '305', 'classroom', [-35.5, -14.5]),
        ('306 小型教室', '306', 'classroom', [-42.5, -14.5]),
        ('307 小型教室', '307', 'classroom', [-28.5, -4.5]),
        ('308 教材教法實驗室', '308', 'classroom', [-33.5, -7.0]),
        ('309 原子吸收光譜儀', '309', 'classroom', [-54.0, -1.0]),
        ('310 原子吸收光譜儀', '310', 'classroom', [-54.0, 6.0]),
        ('311 極譜儀室', '311', 'classroom', [-54.0, 13.0]),
        ('312 有機分析實驗室', '312', 'classroom', [-42.5, 9.0]),
        ('313 元素分析', '313', 'classroom', [-41.5, 19.5]),
        ('314 儲藏室', '314', 'service', [-44.3, -0.3]),
        ('北側男廁', None, 'toilet', [10.9, -14.6]),
        ('北側女廁', None, 'toilet', [14.2, -13.5]),
        ('南側男廁', None, 'toilet', [-53.0, -12.8]),
        ('南側女廁', None, 'toilet', [-53.0, -6.8]),
        ('北梯', None, 'stair', [8.0, -13.2]),
        ('中梯', None, 'stair', [-22.6, -6.0]),
        ('西南梯', None, 'stair', [-47.6, -13.2]),
        ('東南梯', None, 'stair', [-51.4, 17.5]),
    ],
    '4': [
        ('走廊', None, 'corridor', [-20.0, -9.7]),
        ('南翼走廊', None, 'corridor', [-47.6, 5.0]),
        ('401 紅外光譜', '401', 'classroom', [0.5, -12.2]),
        ('402 紅外光譜', '402', 'classroom', [-12, -12.6]),
        ('403 紫外光譜', '403', 'classroom', [-21, -12.6]),
        ('404 液相分析室', '404', 'classroom', [-31.8, -12.8]),
        ('405 液相分析室', '405', 'classroom', [-41, -12.6]),
        ('406 磁天平室', '406', 'classroom', [2.6, -7]),
        ('407 核磁共振', '407', 'classroom', [-4.5, -7]),
        ('408 核磁共振', '408', 'classroom', [-11.5, -7]),
        ('409 紫外光譜', '409', 'classroom', [-28, -7]),
        ('410 GC-MS', '410', 'classroom', [-38, -7]),
        ('411 專題研究室', '411', 'classroom', [-50.5, -3]),
        ('412 專題研究室', '412', 'classroom', [-50.5, 7]),
        ('413 氣相分析室', '413', 'classroom', [-44.8, 3.3]),
        ('414 氣相分析室', '414', 'classroom', [-44.6, 10.6]),
        ('415 儲藏室', '415', 'service', [-44.3, 0.5]),
        ('416 儲藏間', '416', 'service', [-16.2, -1.8]),
        ('北側男廁', None, 'toilet', [10.9, -14.6]), ('北側女廁', None, 'toilet', [14.2, -13.5]),
        ('南側男廁', None, 'toilet', [-53.0, -12.8]), ('南側女廁', None, 'toilet', [-53.0, -6.8]),
        ('北梯', None, 'stair', [8.0, -13.2]), ('中梯', None, 'stair', [-22.6, -6.0]),
        ('西南梯', None, 'stair', [-47.6, -13.2]), ('東南梯', None, 'stair', [-51.4, 17.5]),
    ],
    '5': [
        ('走廊', None, 'corridor', [-20.0, -9.7]),
        ('南翼走廊', None, 'corridor', [-47.6, 5.0]),
        ('501 專題研究室', '501', 'classroom', [0.6, -12.4]),
        ('502 教師研究實驗室', '502', 'classroom', [-9.8, -12.4]),
        ('503 教授室', '503', 'office', [-12.4, -12.4]),
        ('504 專題研究室', '504', 'classroom', [-17, -12.4]),
        ('505 教授室', '505', 'office', [-27, -12.4]),
        ('506 教師研究實驗室', '506', 'classroom', [-30, -12.4]),
        ('507 專題研究室', '507', 'classroom', [-41, -12.4]),
        ('508 教授室', '508', 'office', [11.4, -7]),
        ('509 教師研究實驗室', '509', 'classroom', [8, -7]),
        ('510 教師研究實驗室', '510', 'classroom', [-9.8, -7]),
        ('511 教授室', '511', 'office', [-12.4, -7]),
        ('512 專題研究室', '512', 'classroom', [-30.2, -7]),
        ('513 教授室', '513', 'office', [-34.6, -7]),
        ('514 教師研究實驗室', '514', 'classroom', [-37, -7]),
        ('515 教授室', '515', 'office', [-50.2, -2.6]),
        ('516 教師研究實驗室', '516', 'classroom', [-50.4, 0.4]),
        ('517 專題研究室', '517', 'classroom', [-50.4, 10]),
        ('518 專題研究室', '518', 'classroom', [-44.8, 2.7]),
        ('519 教師研究實驗室', '519', 'classroom', [-44.8, 17.5]),
        ('520 教授室', '520', 'office', [-44.8, 20]),
        ('521 儲藏室', '521', 'service', [-44.3, 0.4]),
        ('522 儲藏間', '522', 'service', [-16.2, -2.0]),
        ('北側男廁', None, 'toilet', [10.9, -14.6]), ('北側女廁', None, 'toilet', [14.2, -13.5]),
        ('南側男廁', None, 'toilet', [-53.0, -12.8]), ('南側女廁', None, 'toilet', [-53.0, -6.8]),
        ('北梯', None, 'stair', [8.0, -13.2]), ('中梯', None, 'stair', [-22.6, -6.0]),
        ('西南梯', None, 'stair', [-47.6, -13.2]), ('東南梯', None, 'stair', [-51.4, 17.5]),
    ],
    '6': [
        ('走廊', None, 'corridor', [-20.0, -9.7]),
        ('南翼走廊', None, 'corridor', [-47.6, 5.0]),
        ('601 專題研究室', '601', 'classroom', [0.6, -12.4]),
        ('602 教師研究實驗室', '602', 'classroom', [-9.8, -12.4]),
        ('603 教授室', '603', 'office', [-12.4, -12.4]),
        ('604 專題研究室', '604', 'classroom', [-17, -12.4]),
        ('605 教授室', '605', 'office', [-27, -12.4]),
        ('606 教師研究實驗室', '606', 'classroom', [-30, -12.4]),
        ('607 專題研究室', '607', 'classroom', [-41, -12.4]),
        ('608 教授室', '608', 'office', [11.4, -7]),
        ('609 教師研究實驗室', '609', 'classroom', [8, -7]),
        ('610 教師研究實驗室', '610', 'classroom', [-9.8, -7]),
        ('611 教授室', '611', 'office', [-12.4, -7]),
        ('612 專題研究室', '612', 'classroom', [-30.2, -7]),
        ('613 教授室', '613', 'office', [-34.6, -7]),
        ('614 教師研究實驗室', '614', 'classroom', [-37, -7]),
        ('615 教授室', '615', 'office', [-50.2, -2.6]),
        ('616 教師研究實驗室', '616', 'classroom', [-50.4, 0.4]),
        ('617 專題研究室', '617', 'classroom', [-50.4, 10]),
        ('618 專題研究室', '618', 'classroom', [-44.8, 2.7]),
        ('619 教師研究實驗室', '619', 'classroom', [-44.8, 17.5]),
        ('620 教授室', '620', 'office', [-44.8, 20]),
        ('621 儲藏室', '621', 'service', [-44.3, 0.4]),
        ('622 儲藏間', '622', 'service', [-16.2, -2.0]),
        ('北側男廁', None, 'toilet', [10.9, -14.6]), ('北側女廁', None, 'toilet', [14.2, -13.5]),
        ('南側男廁', None, 'toilet', [-53.0, -12.8]), ('南側女廁', None, 'toilet', [-53.0, -6.8]),
        ('北梯', None, 'stair', [8.0, -13.2]), ('中梯', None, 'stair', [-22.6, -6.0]),
        ('西南梯', None, 'stair', [-47.6, -13.2]), ('東南梯', None, 'stair', [-51.4, 17.5]),
    ],
}

WALL_BAND = .22
OPEN_TO = {'corridor'}
WINDOWED = {'classroom', 'office', 'library', 'hall', 'service', 'unknown', 'corridor', 'toilet', 'stair'}

allb = unary_union([*OUTLINE.values(), DECK_2F]).bounds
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

BASEMENT_STAIRS = ('中梯', '西南梯')   # the 北梯 and 東南梯 start on 1F
def stairs_from(k): return [s for sid, s in STAIRS.items() if k != ORDER[-1] and (k != 'B' or sid in BASEMENT_STAIRS)]


def under_stairs(k):
    """The 儲藏室 drawn under the lowest flight of each stair (B1: B104, B105; 1F: 北梯, 東南梯): walls below the first flight and the landing
    and a closed door; everything ends under the stair above it."""
    low, doors_ = [], []
    for sid, cfg in STAIR.items():
        if (sid in BASEMENT_STAIRS) != (k == 'B'): continue
        (t0, t1), (c0, c1) = cfg['treads'], cfg['across']; mid = (c0 + c1) / 2; go = (t1 - t0) / 9; rise = FLOOR_H / 20; sg = 1 if go > 0 else -1
        def r(a0, a1, b0, b1):
            a, b = sorted((a0, a1)), sorted((b0, b1)); return [round(v, 3) for v in ([b[0], a[0], b[1], a[1]] if cfg['axis'] == 'y' else [a[0], b[0], a[1], b[1]])]
        inner_ = -1 if cfg['up'] else 1                                          # the open half lies on this side of the middle
        for i in range(1, 9): low.append({'rect': r(t0 + i * go, t0 + (i + 1) * go, mid, mid - inner_ * .08), 'top': round((i + 1) * rise - .19, 3), 'low': True})
        far = c0 if cfg['up'] else c1; low.append({'rect': r(t1, t1 + sg * .1, mid - inner_ * .08, far), 'top': 1.59, 'low': True})
        e = far - inner_ * .12; doors_.append({'r': r(t1 - sg * .03, t1, e, e - inner_ * .82), 'y': [0, 1.55], 'm': 'wood', 'room': sid + '下儲藏室'})
    return low, doors_


def shut_basement():
    """1F: the flight down to B1 is closed off (B1_SHUT): a wall with a closed steel door across its head, and a wall beside the rising flight that
    steps up under the second flight, so nobody can look or fall into the well. -> walls, door head, leaf, stepped sides (rect, top), frame pieces."""
    walls, heads, leaves, sides, frame = [], [], [], [], []
    for sid, end in (('中梯', -21.0), ('西南梯', -49.02)):                          # end: face of the stair hall wall beside the way down
        cfg = STAIR[sid]; (t0, t1), (c0, c1) = cfg['treads'], cfg['across']; mid = (c0 + c1) / 2; go = (t1 - t0) / 9; rise = FLOOR_H / 20
        dn = -1 if cfg['up'] else 1; out = 1 if t0 > t1 else -1                     # dn: side of the way down, out: towards the hall
        q = lambda x0, y0, x1, y1: [round(v, 3) for v in (min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1))]
        y0, y1 = t0, t0 + out * .15; near = mid - dn * .06; c = (near + end) / 2; a, b = c - .46, c + .46
        lo, hi = sorted((near, end))
        walls += [q(lo, y0, a, y1), q(b, y0, hi, y1)]; heads.append({'rect': q(a, y0, b, y1), 'bottom': 2.18})
        ym = (y0 + y1) / 2; leaves.append(q(a, ym - .025, b, ym + .025))
        for r, y in ((q(a - .05, y0 - .015, a, y1 + .015), [0, 2.23]), (q(b, y0 - .015, b + .05, y1 + .015), [0, 2.23]), (q(a, y0 - .015, b, y1 + .015), [2.18, 2.23])):
            frame.append({'r': r, 'y': y, 'm': 'steel', 'room': sid})
        for i in range(9): sides.append((q(mid, t0 + i * go, mid + dn * .1, t0 + (i + 1) * go), round(min((19 - i) * rise - .19, FLOOR_H - SLAB), 3), sid))
    return walls, heads, leaves, sides, frame


def basement_plant():
    """B101 / B102 / B103: equipment named by the rooms only (the sheet draws none), kept clear of the shutters and doors. Model approximation."""
    out_, block = [], []
    def add(room, r, a, b, m): out_.append({'r': [round(v, 3) for v in r], 'y': [round(a, 3), round(b, 3)], 'm': m, 'room': room})
    R = 'B101 受電室'
    for y, back in ((-2.6, 1), (-5.3, 0)):                                       # two rows of switchgear cabinets, doors facing the aisle between them
        for i in range(8):
            x = -36.4 + i * 1.0; f = y if back else y + 1.0; o = -.02 if back else .02
            add(R, [x + .01, y, x + .99, y + 1.0], .1, 2.1, 'metal'); add(R, [x + .01, y + .03, x + .99, y + .97], 0, .1, 'dark')
            q = lambda a0, a1: [x + a0, min(f, f + o), x + a1, max(f, f + o)]
            add(R, q(.06, .94), .2, 1.35, 'steel'); add(R, q(.06, .94), 1.42, 2.02, 'steel'); add(R, q(.84, .88), .7, .95, 'dark')
            o *= 1.6; add(R, q(.2, .48), 1.6, 1.86, 'white'); add(R, q(.6, .66), 1.7, 1.76, 'red'); add(R, q(.74, .8), 1.7, 1.76, 'green')
        block.append([-36.4, y, -28.4, y + 1.0])
    R = 'B102 空調主機房'
    for x in (-44.2, -39.8):                                                     # two chillers: frame, evaporator and condenser shells, compressor, control panel
        y0, y1 = -19.6, -15.8
        add(R, [x, y0, x + 1.9, y1], 0, .15, 'trim')
        for a in (.15, 1.05): add(R, [x + a, y0 + .1, x + a + .7, y1 - .1], .35, 1.05, 'green'); add(R, [x + a + .08, y0 + .02, x + a + .62, y1 - .02], .43, .97, 'dark')
        for y in (y0 + .5, y1 - .7): add(R, [x + .1, y, x + 1.8, y + .2], .15, .42, 'dark')
        add(R, [x + .5, y0 + .9, x + 1.4, y0 + 2.5], 1.05, 1.75, 'metal'); add(R, [x + .6, y1 - .5, x + 1.3, y1 - .2], 1.05, 1.95, 'white'); add(R, [x + .75, y1 - .2, x + 1.15, y1 - .18], 1.5, 1.75, 'dark')
        for a in (.35, 1.25): add(R, [x + a, y0 + .3, x + a + .25, y0 + .55], 1.05, 2.75, 'white')
        block.append([x, y0, x + 1.9, y1])
    add(R, [-44.1, -19.35, -34.0, -19.1], 2.5, 2.75, 'white')                      # header pipe to the pumps
    for x in (-36.4, -35.2, -34.0):
        add(R, [x, -19.5, x + .7, -18.2], 0, .2, 'trim'); add(R, [x + .15, -18.95, x + .55, -18.3], .25, .7, 'green'); add(R, [x + .12, -19.4, x + .58, -19.0], .2, .85, 'dark'); add(R, [x + .24, -19.32, x + .46, -19.1], .85, 2.5, 'white')
        block.append([x, -19.5, x + .7, -18.2])
    R = 'B103 瓦斯間'
    for i in range(8): add(R, [-39.45, -5.6 + i * .42, -39.13, -5.28 + i * .42], .04, 1.35, 'metal'); add(R, [-39.35, -5.5 + i * .42, -39.23, -5.38 + i * .42], 1.35, 1.52, 'dark')
    for z_ in (.55, 1.1): add(R, [-39.5, -5.7, -39.46, -2.2], z_, z_ + .05, 'steel')
    add(R, [-39.02, -5.6, -38.98, -2.3], 1.7, 1.76, 'orange')
    return out_, block + [[-39.5, -5.7, -39.0, -2.2]]


def toilet_parts():
    """Stalls, urinals, basins as drawn (identical on every floor; heights are model approximations)."""
    panels, fix = [], []
    P = lambda *r: panels.append(list(r))
    F = lambda room, r, h: fix.append({'r': r, 'y': [0, h], 'm': 'white', 'room': room})
    X = [-56.1, -54.93, -53.76, -52.59, -51.42]                       # four stalls in each south toilet
    for y0, y1, front, room, pan in ((-14.27, -13.1, -13.1, '南側男廁', -14.0), (-6.38, -5.05, -6.38, '南側女廁', -5.75)):
        for x in X[1:]: P(x - .02, y0, x + .02, y1)
        for x in X[:-1]: P(x + .82, front - .02, x + 1.19, front + .02); F(room, [x + .28, pan, x + .92, pan + .32], .38)
    for x in (-55.6, -54.7, -53.95, -53.1, -52.3): F('南側男廁', [x - .18, -11.5, x + .18, -11.18], .95)
    F('南側男廁', [-49.75, -13.8, -49.2, -12.8], .85); F('南側女廁', [-51.38, -5.62, -50.08, -5.08], .85)
    Y = [-16.05, -15.0, -13.93, -12.88]                                # three stalls in each north toilet
    for x0, x1, front, room, pan in ((11.93, 13.2, 11.93, '北側男廁', 12.45), (15.03, 16.35, 15.03, '北側女廁', 15.5)):
        for y in Y[1:]: P(x0, y - .02, x1, y + .02)
        for y in Y[:-1]: P(front - .02, y, front + .02, y + .32); F(room, [pan, y + .36, pan + .32, y + .98], .38)
    for y in (-15.4, -14.6, -13.85): F('北側男廁', [9.72, y - .18, 10.05, y + .18], .95)
    F('北側男廁', [9.75, -13.3, 10.32, -12.35], .85); F('北側女廁', [15.75, -12.75, 16.35, -11.35], .85)
    return panels, fix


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


def lecture_hall():
    """101: desks and seats on every row facing the south front (aisles at both walls and in the middle), lectern and blackboard; the pit's side walls."""
    fix, items = [], []
    def put(p, x, y, f, z, w, d, h): items.append({'p': p, 'at': [round(x, 3), round(y, 3)], 'f': f, 'w': w, 'd': d, 'h': h, 'z': round(z, 3), 'room': '101 視聽階梯教室'})
    for x0, y0, x1, y1, h in HALL_TREADS[:9]:
        fix.append({'r': [HALL[0], round(y1 - .05, 3), HALL[2], round(y1, 3)], 'y': [round(h, 3), round(h + .004, 3)], 'm': 'metal', 'room': '101 視聽階梯教室'})
        for a, b in ((.75, 5.55), (6.95, 11.75)):
            put('hallbench', (a + b) / 2, y1 - .225, 'y0', h, round(b - a, 3), .35, .75)
            for i in range(8): put('theatre', a + .3 + i * .6, y0 + .3, 'y1', h, .52, .46, .95)
    f = -HALL_DROP; at = (HALL[0] + HALL[2]) / 2
    put('board', at, HALL[3] - .075, 'y0', f + .9, 6.0, .08, 1.25); put('roller', at, HALL[3] - .1, 'y0', 2.6, 3.6, .1, .1); put('projector', at, 9.2, 'y1', 2.85, .38, .34, .3)
    put('podium', 10.15, 13.2, 'y0', f, 1.1, .6, 1.0); put('folding', 6.2, 13.1, 'y1', f, 1.8, .6, .74); put('clock', 3.4, 2.44, 'y1', 2.6, .3, .04, .3)
    side = [[HALL[0], 2.4, HALL[0] + .03, SIDE_DOOR[0][1]], [HALL[0], SIDE_DOOR[1][1], HALL[0] + .03, HALL[3]], [HALL[2] - .03, 2.4, HALL[2], HALL[3]], [HALL[0], HALL[3] - .03, HALL[2], HALL[3]]]
    boxes = [{'r': [round(v, 3) for v in r], 'y': [f, 0], 'm': 'inner'} for r in side]
    boxes += [{'r': r, 'y': [f - .4, 0], 'm': 'outer'} for r in ([-3.33, 9.42, -3.18, 14.97], [-3.33, 14.82, -.95, 14.97])]
    boxes += [{'r': [-3.47, 9.38, -3.33, 14.98], 'y': [f - .4, 0], 'm': 'trim'}]     # kerb closing the 12 cm slot between the plaza paving and this wall (2026-12-24)
    return fix, items, {'depth': HALL_DROP, 'rects': [HALL], 'boxes': boxes}


INNER_WINDOW = (1.1, 2.25)   # corridor windows as at Zhili (the sheets give no heights)
floors_out, stairs_by_floor = [], {}

for k in ALL_FLOORS:
    Pk = OUTLINE[k]; O = poly_mask(Pk); sheet = walls_vec_data[LABEL[k]] if k != 'R' else {'walls': [], 'windows': [], 'doors': []}
    er = max(1, int(round(WALL_BAND / CELL)))
    inner = cv2.erode(O, np.ones((2 * er + 1, 2 * er + 1), np.uint8)); band = O & (1 - cv2.erode(O, np.ones((7, 7), np.uint8)))   # shell at least 15 cm, thicker where drawn

    walls = np.zeros((H, W), np.uint8)
    for r in sheet['walls']: walls |= rect_mask(r)
    for r in NOT_WALL[k]: walls &= 1 - rect_mask(r)
    for r in MORE_WALLS[k]: walls |= rect_mask(r)
    walls = (walls | band) & O
    n, cl, st, _ = cv2.connectedComponentsWithStats(walls, 8)   # lettering
    for i in range(1, n):
        x, y, w_, h_, area = st[i]
        if area * CELL * CELL < .7 and max(w_, h_) * CELL < 1.35 and not (min(w_, h_) * CELL < .56 and max(w_, h_) * CELL > .68 and area > .85 * w_ * h_): walls[cl == i] = 0   # free-standing columns stay
    for r in ([-17.8, -6.95, -17.48, -2.75], [-45.7, -5.1, -42.7, -4.77]): walls &= 1 - rect_mask(r)   # even lift fronts
    for r in ELEVATORS if k != 'R' else []: walls |= rect_mask(r) & O   # one set of shaft walls for every floor

    # Doors: every drawn swing plus the measured rest; the opening goes through the whole wall.
    openings = [[d['a'], d['b'], 'door'] for d in sheet['doors'] if not (abs(d['a'][0] - d['b'][0]) < .1 and -50.3 < d['a'][0] < -49.7)]   # (1F: the leaf of the south 男廁)
    if k == '1': openings = [o for o in openings if not (abs(o[0][0] - SIDE_DOOR[0][0]) < .3 and 12 < o[0][1] < 13)]   # 101's side door stands at the foot of the pit
    for a, b in MORE_DOORS[k]:
        openings = [o for o in openings if math.dist([(o[0][i] + o[1][i]) / 2 for i in (0, 1)], [(a[i] + b[i]) / 2 for i in (0, 1)]) > 1.0]
        openings.append([a, b, 'door'])
    openings += [[a, b, 'glass'] for a, b in GLASS[k]]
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
        clear_ = list(r); clear_[1 - ax] = c - .34; clear_[3 - ax] = c + .34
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
    if k in ('1', '2'):   # mullion between the two pairs of the west entrance
        y = GLASS[k][0][0][1]; posts.append([-19.95, y - .06, -19.80, y + .06])

    for l_ in [l for l in LIFTS if LABEL[k] in l['floors']]:   # hollow cars and door gaps; the header stays over each landing door
        s_, o_ = [[r[0] + CELL / 2, r[1] + CELL / 2, r[2] - CELL / 2, r[3] - CELL / 2] for r in (l_['shaft'], l_['opening'])]
        ax_ = 0 if l_['face'] == 'x0' else 1; o_[ax_] -= .2; o_[ax_ + 2] += .1
        lintel_mask |= walls & rect_mask(o_) & (1 - rect_mask(s_)); walls &= 1 - (rect_mask(s_) | rect_mask(o_))
    if k == '1': walls &= 1 - rect_mask([SIDE_DOOR[0][0] - .3, SIDE_DOOR[0][1], SIDE_DOOR[0][0] + .3, SIDE_DOOR[1][1]])

    walls_final = walls.copy()
    stairs = [{q: v for q, v in s.items() if q != 'open'} for s in stairs_from(k)]
    stairs_by_floor[k] = stairs

    exit_polys = []
    sills, heads, glass = [], [], []
    for w in sheet['windows'] + [{'a': a, 'b': b} for a, b in GLASS_BRICK.get(k, [])]:
        got = cut_window(w, O, walls_final)
        if not got: continue
        rec, m = got; cut = m & walls_final
        if cut.sum() < 8: print(f'{k}F window without wall', w); continue
        mid = [(w['a'][0] + w['b'][0]) / 2, (w['a'][1] + w['b'][1]) / 2]
        wc = any(Point(mid).within(z.buffer(.1)) for z in TOILET_S + TOILET_N)
        rec['sill'], rec['head'] = INNER_WINDOW if 'inner' in rec else (1.5, 2.3) if wc else (.9, 2.4)
        walls_final &= 1 - cut; rr = rects(cut)
        sills += [dict(rect=q, top=rec['sill']) for q in rr]; heads += [dict(rect=q, bottom=rec['head']) for q in rr]; glass.append(rec)

    if posts: g0 = next(r for a, b, kd, r, ax in cuts if kd == 'glass'); heads.append({'rect': [round(v, 3) for v in (posts[0][0], g0[1], posts[0][2], g0[3])], 'bottom': 2.4})
    if k == ORDER[-1]: sills += [{'rect': s['open'], 'top': 1.0, 'low': True} for s in STAIRS.values()]   # guard at the head of the last flight
    panels, wc_fix = toilet_parts() if k not in 'BR' else ([], [])
    sills += [{'rect': [round(v, 3) for v in r], 'top': 2.0, 'low': True} for r in panels]

    under_ = []
    if k in 'B1':
        store, store_doors = under_stairs(k); under_ = store_doors + [{'r': q['rect'], 'y': [0, q['top']], 'm': 'inner', 'room': '梯下儲藏室'} for q in store]

    def to_drawing(p):
        return [T['a'] * (p[0] - T['tx']) + T['b'] * (p[1] - T['tz']), -T['b'] * (p[0] - T['tx']) + T['a'] * (p[1] - T['tz'])]
    # Room furniture from the room names (scripts/furnish_pieces.py, user 2026-12-30): detailed pieces drawn by buildings/zhili/furniture.js.
    ways = [[to_drawing(p) for p in d['line']] for d in door_list + exits]
    named = [(sp['name'], mask_polygon(m, ox, oy, CELL, sp['anchor'])) for idx, sp in enumerate(spaces) if sp['type'] not in ('toilet', 'stair') and sp['num'] != '101' and k != 'B' for m in [(lab == (idx + 1)).astype(np.uint8)] if m.any()]
    pieces, fblocks, remarks = furnish_pieces('huanyu', k, named, ways, [(w['a'], w['b']) for w in glass]); furniture = []
    for q in remarks: print(k, 'furniture', q)
    if k == 'B':
        plant, plant_blocks = basement_plant(); furniture += plant; fblocks += plant_blocks
        furniture += [{'r': [a[0] - .1, y - .12, b[0] + .1, y + .12], 'y': [2.26, 2.62], 'm': 'steel', 'room': '捲門'} for a, b in SHUTTERS for y in (a[1] + (-.2 if a[1] < -10 else .2),)]   # shutter boxes on the room side
    furniture += under_
    furniture += wc_fix; fblocks += [f['r'] for f in wc_fix if f['y'][1] > .5]
    pit = None
    heads += exit_heads
    extra = {}
    if k == 'R': extra = {'height': ROOF_H, 'ceilingHeight': ROOF_H - SLAB - .1, 'wallRings': [ring_coords(box(*r)) for r in ROOF_HALLS.values()], 'plainOutdoor': True}
    if k == '1':
        hall_fix, hall, pit = lecture_hall(); furniture += hall_fix; pieces += hall; fblocks += seat_blocks(hall)
        heads.append({'rect': [-1.0, SIDE_DOOR[0][1] - .045, -.7, SIDE_DOOR[1][1] + .03], 'bottom': round(2.25 - HALL_DROP, 3)})
        door_list.append({'name': '101 側門', 'label': '101 側門', 'kind': 'exit', 'to': 'outside', 'line': [world(SIDE_DOOR[0]), world(SIDE_DOOR[1])], 'frame': [.24, 0], 'out': [-1, 0], 'raise': -HALL_DROP})

    wall_rects = split_at_corners(rects(walls_final.astype(np.uint8)), Pk)
    # The wall raster ends up to 8 cm beside an exterior door: let the wall over the door reach it and close the slit beside the leaf with frame.
    for e in exits:
        r = e['rect'][0]; ax = 0 if r[2] - r[0] > r[3] - r[1] else 1; o = 1 - ax
        near = [w for w in wall_rects if min(w[o + 2], r[o + 2]) - max(w[o], r[o]) > .03]
        lo = max([w[ax + 2] for w in near if 0 < r[ax] - w[ax + 2] <= .08], default=None); hi = min([w[ax] for w in near if 0 < w[ax] - r[ax + 2] <= .08], default=None)
        for v, i in ((lo, ax), (hi, ax + 2)):
            if v is None: continue
            p_ = list(r); p_[ax], p_[ax + 2] = (v, r[ax]) if i == ax else (r[ax + 2], v)
            posts.append([round(q, 3) for q in p_])
        if lo is not None: r[ax] = round(lo, 3)
        if hi is not None: r[ax + 2] = round(hi, 3)
    cut_ = lambda qs: [{**q, 'rect': r} for q in qs for r in split_at_corners([q['rect']], Pk)]; sills, heads = cut_(sills), cut_(heads)   # they take brick or paint the same way
    leaves = []
    if k == '1' and B1_SHUT:
        shut_walls, shut_heads, leaves, sides, frame = shut_basement(); wall_rects += shut_walls; heads += shut_heads
        furniture += [{'r': r, 'y': [0, top], 'm': 'inner', 'room': room} for r, top, room in sides] + frame
    # Slits of 9-16 cm between a wall and the column beside it (seen through from the corridor, 2026-12-30) are reading errors, never drawn openings.
    keep = unary_union([box(*[min(p[0], q[0]) - .05, min(p[1], q[1]) - .05, max(p[0], q[0]) + .05, max(p[1], q[1]) + .05]) for d in door_list + exits for p, q in [[to_drawing(v) for v in d['line']]]] + [box(*b) for b in ELEVATORS] + [box(*q['rect']) for q in sills + heads])
    solid_, fills = unary_union([box(*w[:4]) for w in wall_rects]), []
    for i, u in enumerate(wall_rects if k not in 'BR' else []):
        for v in wall_rects:
            for ax in (0, 1):
                o = 1 - ax; gap = v[ax] - u[ax + 2]; lo, hi = max(u[o], v[o]), min(u[o + 2], v[o + 2])
                if not (.09 < gap < .16 and .07 < hi - lo < .3): continue
                q = [0, 0, 0, 0]; q[ax], q[ax + 2], q[o], q[o + 2] = u[ax + 2], v[ax], lo, hi; g = box(*q)
                ends = []
                for z in (lo - .08, hi): e = list(q); e[o], e[o + 2] = z, z + .08; ends.append(box(*e).intersection(solid_).area < .3 * box(*e).area)      # open on both faces of the wall
                if all(ends) and g.intersection(solid_).area < .1 * g.area and g.intersection(keep).area < .1 * g.area and [round(z, 3) for z in q] not in fills: fills.append([round(z, 3) for z in q])
    if fills: print(LABEL[k], 'slits closed', fills)
    wall_rects += fills
    floors_out.append({
        'key': k, 'label': LABEL[k], 'level': LEVEL[k], 'outline': ring_coords(Pk if k != 'R' else OUTLINE['6']), **extra,
        'walls': wall_rects,
        'lintels': rects(lintel_mask.astype(np.uint8)),
        'sills': sills, 'heads': heads, 'windows': glass,
        'doors': door_list, 'exits': exits, 'swingDoors': swing, 'doorPosts': posts, 'stairs': stairs,
        'furniture': furniture, 'furnitureBlocks': fblocks, 'pieces': pieces, **({'pit': pit} if pit else {}), **({'doorLeaves': leaves, 'leafStyles': ['steel'] * len(leaves)} if leaves else {}),
        **({'closedRooms': [{'name': 'B1', 'ring': ring_coords(Pk)}]} if k == 'B' and B1_SHUT else {}),
        'spaces': [{'name': s['name'], 'num': s.get('num'), 'type': s['type'], 'anchor': world(s['anchor']), **({'closed': True} if s['num'] == 'B106' or k == 'B' and B1_SHUT else {})} for s in spaces if k != 'R']
    })

for d in next(f for f in floors_out if f['key'] == '3')['doors']:   # one drawn room, two names: the north door is 302, the other two 303 (floor-3.pdf)
    if d['name'] == '303': north = to_drawing(d['line'][1])[0] > 1; d.update({'name': '302', 'label': '302 系主任辦公室'} if north else {'label': '303 系辦公室'})
for d in next(f for f in floors_out if f['key'] == '1')['doors']:
    if d['name'] == '101 側門': d.update(name='101', label='101 視聽階梯教室', kind='hall')

for i, fl in enumerate(floors_out):
    slab = OUTLINE[fl['key']]
    open_ = OPEN.get(fl['key'])
    if open_ is not None: slab = unary_union([slab, open_]).buffer(.012, join_style=2).buffer(-.012, join_style=2)
    if fl['key'] == '1': slab, open_ = slab.difference(PIT), open_.difference(PIT)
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
    if fl['key'] == '1':   # after the slabs: the sunken hall and its outside steps need no hole in the floor above
        no_hole = {'tiers': True, 'noCeilHole': True, 'hole': [0, 0, .001, .001], 'run': 1.0, 'landing': 0}
        fl['stairs'] = fl['stairs'] + [{'id': '101 階梯座位', 'rect': HALL, 'entrance': 'y0', **no_hole, 'treads': [{'rect': r[:4], 'height': r[4], 'flight': 0} for r in HALL_TREADS + [DOOR_SILL]]},
                                       {'id': '101 側梯', 'rect': [-3.18, 9.42, HALL[0], 14.82], 'entrance': 'y0', **no_hole, 'treads': [{'rect': r[:4], 'height': r[4], 'flight': 0} for r in SIDE_TREADS + [DOOR_SILL]]}]

def polys(P): return [P] if P.geom_type == 'Polygon' else list(P.geoms)


def roof_works():
    """Raised closed volumes, rims of the stair halls and the plant seen on the orthophoto. Heights are estimates."""
    z, out_ = LEVEL['R'], []
    def add(r, y0, y1, m, block=False): out_.append({'r': [round(v, 3) for v in r], 'y': [round(z + y0, 3), round(z + y1, 3)], 'm': m, **({'block': True} if block else {})})
    def rim(r, y):
        x0, y0, x1, y1 = r[0] - .1, r[1] - .1, r[2] + .1, r[3] + .1
        for q in ([x0, y0, x1, y0 + .25], [x0, y1 - .25, x1, y1], [x0, y0 + .25, x0 + .25, y1 - .25], [x1 - .25, y0 + .25, x1, y1 - .25]): add(q, y, y + .25, 'trim')
    for r in ROOF_HALLS.values(): rim(r, ROOF_H)
    for r in ROOF_BLOCKS: add(r, 0, 2.7, 'outer', True); add([r[0] - .1, r[1] - .1, r[2] + .1, r[3] + .1], 2.7, 2.9, 'trim')
    for r in ROOF_EDGE: add(r, 0, .9, 'outer'); add([r[0] - .02, r[1] - .02, r[2] + .02, r[3] + .02], .9, 1.0, 'trim')
    for r, y0, y1, m, rd in ROOF_PLANT: add(r, y0, y1, m); out_[-1].update({'round': True} if rd else {})
    for r, face in ((ROOF_BLOCKS[2], 'y0'), (ROOF_BLOCKS[3], 'y0')): c = (r[0] + r[2]) / 2; add([c - .45, r[1] - .04, c + .45, r[1]], 0, 2.1, 'steel')   # closed doors
    return out_


top = OUTLINE[ORDER[-1]]
exposed = []
for a, b in zip(ORDER, ORDER[1:]):
    R = OUTLINE[a].difference(OUTLINE[b]).buffer(0)
    if b in OPEN: R = R.difference(OPEN[b].buffer(.02)).buffer(0)
    if b == '2':
        R = unary_union([R, OPEN_1F]).difference(OUTLINE[b]).difference(DECK_2F.buffer(.05)).difference(EXISTING_UPPER.buffer(.05)).buffer(0)
    if R.area > 1:
        if b == '2': R = R.difference(box(-3.5, 9.2, -1.55, 15.0))   # over 101's side stair: the glazed porch has its own roof (facilities/plaza-nook, user photo 2026-12-24)
        exposed.append({'level': LEVEL[b], 'triangles': tris(R)})

out = {
    'version': 2, 'building': 444867694, 'key': 'huanyu', 'signText': '寰宇大樓',
    'sign': {'a': world([-21.5, -15.50]), 'b': world([-18.2, -15.50]), 'outside': world([-19.87, -16.5]), 'level': LEVEL['2'] + 3.05, 'width': 3.6},
    'floorHeight': FLOOR_H, 'slab': SLAB, 'transform': T,
    'facadeFloorOffset': 1,
    'finish': {'wall': '#ece6d6', 'paint': {'floors': [LABEL[k] for k in ORDER], 'color': '#d9d2c3'}, 'skirting': '#2c2d30', 'skirtingHeight': .1, 'tile': .6, 'ceilingHeight': 3.05, 'ceilingPanel': .6},
    'outline': ring_coords(unary_union([*OUTLINE.values(), *OPEN.values()]).buffer(.012, join_style=2).buffer(-.012, join_style=2)),
    'foundationRing': ring_coords(OUTLINE['1'].difference(PIT)),
    'foundations': [{'level': LEVEL['1'], 'ring': ring_coords(g)} for g in polys(OUTLINE['1'].difference(PIT).difference(OUTLINE['B']).buffer(-.02, join_style=2).buffer(.02, join_style=2)) if g.area > .5] + [{'level': LEVEL['B'], 'ring': ring_coords(OUTLINE['B'])}],
    'elevators': LIFTS,
    'towerOutline': ring_coords(TOWER), 'exposedRoofs': exposed,
    'source': {
        'walls': 'buildings/huanyu/walls.json',
        'basis': 'B1～6F牆、門、窗全部取自各層平面圖線稿（scripts/extract-huanyu-walls.py）。',
        'approximate': '窗台與窗楣高度、門扇材質、廁所隔間高度、欄牆高度、101階梯級高與座位、電梯車廂、家具為模型近似；屋頂沒有圖面，位置依6F圖與2023正射影像，高度與設備為估計。',
        'scope': 'B1～6F可步行室內、可上人屋頂與三座電梯。' + ('B1不開放（1F梯口常閉門）。' if B1_SHUT else '')
    },
    'floors': floors_out, 'facade': {}, 'roofTriangles': tris(top),
    'roofLevel': LEVEL['R'] + ROOF_H, 'parapetLevel': LEVEL['R'],
    'solidAbove': None,
    'site': {'cuts': [[world(q) for q in ((r[0], r[1]), (r[2], r[1]), (r[2], r[3]), (r[0], r[3]))] for r in (HALL, SIDE_PIT, DOOR_SILL)],   # terrain under the sunken 101 (no 1F slab there)
             'groundOutline': [world(q) for q in ring_coords(unary_union([OUTLINE['1'], OPEN_1F]).buffer(.01, join_style=2))],
             'boxes': [{'r': r, 'y': [round(LEVEL[k] - (SLAB if k == '3' else 0), 3), round(LEVEL[k] + 1.0, 3)], 'm': 'outer'} for r, k in BALCONY]
                      + [{'r': r, 'y': [round(LEVEL[k] - (HALL_DROP if k == '1' and r[0] > -4 else 0), 3), round(LEVEL[k] + (.02 if k == '1' and r[0] > -4 else 1.0), 3)], 'm': 'outer', 'block': True} for k, rs in PARAPET.items() for r in rs] + FRAME + roof_works(),
             'blocks': [{'r': r, 'y': [LEVEL['R'], LEVEL['R'] + 1.0]} for r in ROOF_EDGE] + [{'r': r, 'y': [LEVEL['R'], LEVEL['R'] + 2.0]} for r in ([-37.6, -20.2, -34.9, -17.1], [-43.4, -16.9, -.2, -14.5], [-43.6, -19.9, -40.3, -18.4], [-2.6, -19.9, .6, -18.4])] + [{'r': q['rect'], 'y': [LEVEL[k], round(LEVEL[k] + q['top'], 3)]} for k in 'B1' for q in under_stairs(k)[0]]
                       + ([{'r': r, 'y': [LEVEL['1'], round(LEVEL['1'] + h, 3)]} for r, h, _ in shut_basement()[3]] if B1_SHUT else [])
                       + [{'r': r, 'y': [LEVEL['R'], LEVEL['R'] + 1.9]} for r in ([-15.9, -21.17, 6.45, -20.25], [-46.15, -21.17, -23.8, -20.25])]}   # behind the slanted eaves of facade.js
}
from close_rooms import apply_huanyu   # rooms students do not enter (user 2026-12-30)
out = apply_huanyu(out)
(root / 'buildings/huanyu/interior.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
print('Huanyu interior:', ', '.join(f"{f['label']} walls {len(f['walls'])} doors {len(f['doors'])} windows {len(f['windows'])} exits {len(f['exits'])} stairs {len(f['stairs'])}" for f in floors_out))

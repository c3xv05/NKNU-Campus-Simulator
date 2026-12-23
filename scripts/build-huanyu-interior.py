"""Compile Huanyu (化學系館／寰宇大樓) 1F–3F floor plans into a walkable interior and plan-driven facade.

Sources:
- buildings/huanyu/walls.json (vector wall extraction from source/floor-{1,2,3}.pdf via scripts/extract-huanyu-walls.py)
- buildings/zhili/building.json (shared drawing-frame transform)
- buildings/huanyu/building.json (base elevation = B1 at 35.198 m, floorHeight = 3.6 m)
Output: buildings/huanyu/interior.json.

Elevations (aligned to Central Plaza & S06 huanyuAccess):
- base = 35.198 m (B1, solid foundation down to terrain)
- 1F = base + 3.6 = 38.798 m (= Zhili 1F = Central Plaza lower)
- 2F = base + 7.2 = 42.398 m (= Zhili 2F = Central Plaza upper = S06 huanyuAccess T-plaza)
- 3F = base + 10.8 = 45.998 m
- 4F–6F = solid volume (14.4..25.2 m above base) with plan-driven facade windows.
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
ALL_FLOORS = ['1', '2', '3', '4', '5', '6']
ORDER = ['1', '2', '3']
# Huanyu base is B1 (0.0); 1F = 3.6 (lower plaza), 2F = 7.2 (upper plaza), 3F = 10.8, 4F..6F = 14.4..21.6.
LEVEL = {k: int(k) * FLOOR_H for k in ALL_FLOORS}
LABEL = {k: k + 'F' for k in ALL_FLOORS}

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
}


def split_at_corners(rs, P):
    """The runtime picks brick or wall paint per wall piece from its middle, so a piece running past a corner of the outline
    showed room paint outside (or brick inside). Cut such pieces at the corner."""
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


OUTLINE.update({k: OUTLINE['3'] for k in ALL_FLOORS[3:]})
TOWER = OUTLINE['3']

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
DECK_WEST_2F = box(-28.25, -21.00, -11.55, -15.35).difference(OUTLINE['2'])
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
                 [-3.33, 9.23, -3.18, 14.97], [-3.33, 14.82, -0.95, 14.97]],
           '2': [[-28.25, -21.05, -23.60, -20.85], [-15.45, -21.05, -11.55, -20.85]]}   # flanking the 8 m huanyuAccess arrival
# 陽台 nobody can walk onto (the sheets draw only windows towards them): parapets round the roof slab. [rect, floor]
BALCONY = [([-56.23, -11.05, -56.08, -8.2], '2'), ([-56.23, -11.05, -56.08, -8.2], '3'),
           ([-59.03, 12.1, -58.88, 15.87], '2'), ([-59.03, 15.72, -56.2, 15.87], '2'),
           *[(r, k) for k in '23' for r in ([-49.17, 19.4, -49.02, 22.97], [-49.17, 22.82, -46.0, 22.97])],
           ([-31.7, -21.17, -28.25, -21.0], '2'), ([-11.6, -21.17, -8.0, -21.0], '2'), ([-28.4, -21.0, -28.25, -18.2], '2'), ([-11.55, -21.0, -11.4, -18.2], '2'),
           ([-46.15, -21.17, -31.6, -21.0], '3'), ([-46.15, -21.0, -46.0, -18.4], '3'), ([-31.75, -21.0, -31.6, -18.2], '3'),
           ([-8.1, -21.17, 6.45, -21.0], '3'), ([-8.1, -21.0, -7.95, -18.2], '3'), ([6.3, -21.0, 6.45, -18.4], '3'),
           ([-31.65, 8.4, -31.5, 15.87], '3'), ([-36.4, 8.4, -31.5, 8.55], '3'), ([-36.4, 15.72, -31.5, 15.87], '3')]

# Stairs as drawn: nine 27 cm goings a flight, a half landing against the outer wall, 20 risers of 18 cm. `treads` runs from the
# lowest going to the landing, `up` is the half with the drawn break mark (the flight going up). The same on every floor.
STAIR = {
    '北梯':   {'treads': (-13.90, -16.33), 'land': -17.93, 'across': (6.50, 9.53), 'axis': 'y', 'up': 1, 'entrance': 'y1'},
    '中梯':   {'treads': (-5.10, -2.67), 'land': -1.42, 'across': (-24.35, -20.97), 'axis': 'y', 'up': 0, 'entrance': 'y0'},
    '西南梯': {'treads': (-13.90, -16.33), 'land': -17.93, 'across': (-48.95, -46.15), 'axis': 'y', 'up': 1, 'entrance': 'y1'},
    '東南梯': {'treads': (-52.27, -54.70), 'land': -55.90, 'across': (15.93, 18.98), 'axis': 'x', 'up': 0, 'entrance': 'x1'},
}
# Solid lift shafts and the drawn car openings (steel doors, shut).
ELEVATORS = [[-17.43, -6.85, -15.25, -2.65], [-45.95, -4.90, -42.55, -1.35]]
LIFT_DOORS = [[-17.47, -6.15, -17.41, -5.25], [-17.47, -4.15, -17.41, -3.2], [-44.9, -4.96, -43.45, -4.88]]

# Doors the swing reader leaves out (double-acting pairs, toilets, leaves lying on a wall), measured on the sheets: [a, b].
# GLASS are the double-acting entrance doors: glass leaves, always passable.
_WC = [[[-50.27, -8.17], [-49.33, -8.17]], [[-50.95, -11.07], [-50.03, -11.07]], [[11.80, -12.83], [11.80, -11.80]], [[13.37, -12.83], [13.37, -11.80]]]
MORE_DOORS = {
    '1': [*_WC, [[-42.52, -7.43], [-42.52, -5.57]], [[-45.97, 16.47], [-45.97, 17.5]], [[0.10, -4.30], [2.07, -4.30]], [[10.43, -4.30], [12.40, -4.30]]],
    '2': [*_WC, [[-23.9, -8.07], [-21.3, -8.07]], [[-49.17, 16.17], [-49.17, 18.73]],
          *[[[x, -1.33], [x + .77, -1.33]] for x in (-37.83, -30.70, -13.83, -6.93)]],
    '3': [*_WC, [[-3.5, -8.07], [-1.73, -8.07]], [[-.07, -8.07], [1.73, -8.07]], [[-49.17, 16.17], [-49.17, 18.73]]],
}
GLASS = {
    '1': [[[-21.73, -18.10], [-19.95, -18.10]], [[-19.80, -18.10], [-18.0, -18.10]], [[-20.4, -1.33], [-18.5, -1.33]],
          [[-53.53, -10.60], [-53.53, -8.63]], [[-48.5, 19.37], [-46.57, 19.37]]],
    '2': [[[-21.73, -15.50], [-19.95, -15.50]], [[-19.80, -15.50], [-18.0, -15.50]], [[-20.4, -1.33], [-18.5, -1.33]],
          [[-41.68, 2.33], [-41.68, 4.23]], [[7.60, -8.07], [9.73, -8.07]], [[10.0, -8.07], [12.1, -8.07]]],
    '3': [],
}
# 玻璃磚 panels of 111 and 114 (drawn as hatched strips).
GLASS_BRICK = {'1': [[[-58.75, -4.23], [-58.75, -2.6]], [[-58.75, -.73], [-58.75, .9]], [[-38.73, 16.5], [-38.73, 18.3]], [[-38.73, 20.07], [-38.73, 21.93]]]}
# Lettering and leaf outlines read as wall.
NOT_WALL = {'1': [[2.9, -5.95, 3.4, -4.95], [-54, -11.0, -52.4, -10.62], [-54, -8.6, -52.4, -8.25], [-20.0, -18.0, -19.7, -17.0], [-42.4, -4.0, -39, -2.5], [-21.0, -2.5, -20.4, -1.55], [-33.25, .2, -32.9, 1.25]],
            '2': [[-42.0, -15.6, -39.5, -14.3], [-42.0, .5, -39.6, 1.5], [-54.6, -4.83, -53.5, -4.3], [-20.0, -15.4, -19.7, -14.3], [-21.0, -2.5, -20.4, -1.55]], '3': []}

for _k in NOT_WALL: NOT_WALL[_k] += [[-56.0, -14.22, -51.6, -14.0], [-55.9, -8.08, -52.0, -7.9]]   # stall hatching
# Short stretches drawn with a single line or broken by a symbol.
_ALL = [[11.76, -12.93, 13.40, -12.84], [9.70, -11.22, 11.86, -11.10], [11.74, -11.80, 11.86, -11.10]]   # lobby of the north toilets
MORE_WALLS = {
    '1': [*_ALL, [-20.98, -6.80, -20.83, -1.10], [-42.62, -8.15, -42.47, -7.43], [-46.05, 17.5, -45.92, 18.7]],
    '2': [*_ALL, [-20.98, -8.15, -20.83, -1.10], [-49.24, 18.73, -49.09, 19.40]],
    '3': [*_ALL, [-8.32, -8.10, -7.95, -7.96], [-20.98, -8.15, -20.83, -1.10], [-49.24, 18.73, -49.09, 19.40]],
}

# Room & space definitions per floor: (name, num, type, anchor_drawing_xy)
# Used for automatic doorway labeling, corridor-facing plaques, windows, and BFS reachability tests.
SPACES_DEF = {
    '1': [
        ('走廊', None, 'corridor', [-20.0, -9.7]),
        ('南翼走廊', None, 'corridor', [-47.6, 5.0]),
        ('玄關', None, 'corridor', [-20.0, -14.5]),
        ('116 儲藏間', '116', 'service', [-16.4, -2.0]),
        ('101 視聽階梯教室', '101', 'hall', [6.0, 6.0]),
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
            row = mask[y]; x = 0
            while x < W:
                if row[x]:
                    s = x
                    while x < W and row[x]: x += 1
                    runs.add((s, x - 1))
                else: x += 1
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


def facade_windows(k):
    """4F–6F: the windows of the floor's own sheet, moved straight onto the (3F-shaped) solid volume they look out of."""
    P = OUTLINE[k]; ring = list(P.exterior.coords); ccw = 1 if P.exterior.is_ccw else -1; out_ = []
    for w in walls_vec_data[LABEL[k]]['windows']:
        a, b = w['a'], w['b']; ax = 0 if abs(a[0] - b[0]) > abs(a[1] - b[1]) else 1; m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; best = None
        for p, q in zip(ring, ring[1:]):
            L = math.dist(p, q)
            if L < 1 or abs(p[1 - ax] - q[1 - ax]) > .01: continue
            lo, hi = sorted((p[ax], q[ax])); d = p[1 - ax] - m[1 - ax]
            if min(a[ax], b[ax]) < lo - .05 or max(a[ax], b[ax]) > hi + .05: continue
            t = [(q[0] - p[0]) / L, (q[1] - p[1]) / L]; n = [t[1] * ccw, -t[0] * ccw]
            if not (-.3 < d * n[1 - ax] < .75 or -3.3 < d * n[1 - ax] < -2.4): continue   # its own wall, or a bay the 3F outline lacks
            if best is None or abs(d) < abs(best[0]): best = (d, p[1 - ax], n)
        if not best: continue
        A, B_ = list(a), list(b); A[1 - ax] = B_[1 - ax] = best[1]
        wc = any(Point(m).within(z.buffer(.1)) for z in TOILET_S + TOILET_N)
        out_.append({'a': [round(v, 3) for v in A], 'b': [round(v, 3) for v in B_], 'normal': [round(v, 4) + 0 for v in best[2]], 'sill': 1.5 if wc else .9, 'head': 2.3 if wc else 2.4})
    return out_


INNER_WINDOW = (1.1, 2.25)   # corridor windows as at Zhili (the sheets give no heights)
floors_out, stairs_by_floor, facade = [], {}, {}

for k in ALL_FLOORS:
    if k not in ORDER: facade[LABEL[k]] = facade_windows(k); continue
    Pk = OUTLINE[k]; O = poly_mask(Pk); sheet = walls_vec_data[LABEL[k]]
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
    for r in ELEVATORS: walls |= rect_mask(r) & O

    # Doors: every drawn swing plus the measured rest; the opening goes through the whole wall.
    openings = [[d['a'], d['b'], 'door'] for d in sheet['doors'] if not (abs(d['a'][0] - d['b'][0]) < .1 and -50.3 < d['a'][0] < -49.7)]   # (1F: the leaf of the south 男廁)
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

    door_list, exits, swing, posts = [], [], [], []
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

    walls_final = walls.copy()
    stairs = [{q: v for q, v in s.items() if q != 'open'} for s in STAIRS.values()] if k != ORDER[-1] else []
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
    sills += [{'rect': r, 'top': 1.0, 'low': True} for r in PARAPET.get(k, [])]
    if k == ORDER[-1]: sills += [{'rect': s['open'], 'top': 1.0, 'low': True} for s in STAIRS.values()]   # guard at the head of the last flight
    panels, wc_fix = toilet_parts()
    sills += [{'rect': [round(v, 3) for v in r], 'top': 2.0, 'low': True} for r in panels]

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
    spaces_with_mask = [{**sp, 'mask': (lab == (idx + 1)).astype(np.uint8)} for idx, sp in enumerate(spaces) if sp['type'] not in ('toilet', 'stair')]
    furniture, fblocks = furnish_floor(spaces_with_mask, walls_final, keep, O, H, W, CELL, ox, oy, CELL)
    furniture += wc_fix; fblocks += [f['r'] for f in wc_fix if f['y'][1] > .5]
    furniture += [{'r': r, 'y': [0, 2.1], 'm': 'steel', 'room': '電梯門'} for r in LIFT_DOORS]

    wall_rects = split_at_corners(rects(walls_final.astype(np.uint8)), Pk)
    floors_out.append({
        'key': k, 'label': LABEL[k], 'level': LEVEL[k], 'outline': ring_coords(Pk),
        'walls': wall_rects,
        'lintels': rects(lintel_mask.astype(np.uint8)),
        'sills': sills, 'heads': heads, 'windows': glass,
        'doors': door_list, 'exits': exits, 'swingDoors': swing, 'doorPosts': posts, 'stairs': stairs,
        'furniture': furniture, 'furnitureBlocks': fblocks,
        'spaces': [{'name': s['name'], 'num': s.get('num'), 'type': s['type'], 'anchor': world(s['anchor'])} for s in spaces]
    })

for i, fl in enumerate(floors_out):
    slab = OUTLINE[fl['key']]
    if fl['key'] == '2':
        slab = unary_union([slab, DECK_2F]).buffer(0)
    if fl['key'] == '1': slab = unary_union([slab, OPEN_1F]).buffer(0)
    open_ = {'1': OPEN_1F, '2': DECK_2F}.get(fl['key'])
    if i > 0:
        for st in stairs_by_floor[ORDER[i - 1]]: slab = slab.difference(box(*st['hole']))
    slab = slab.buffer(0); parts = [slab] if slab.geom_type == 'Polygon' else list(slab.geoms)
    fl['slab'] = [[ring_coords(p), *[[[round(x, 3), round(y, 3)] for x, y in h.coords][:-1] for h in p.interiors]] for p in parts if p.area > .5]
    fl['slabTriangles'] = [[world(q) for q in list(t.exterior.coords)[:-1]] for p in parts for t in constrained_delaunay_triangles(p).geoms if t.area > 1e-6]
    if open_ is not None:
        fl['tileTriangles'] = tris(slab.intersection(OUTLINE[fl['key']]).buffer(0)); fl['outdoorTriangles'] = tris(open_)
    # T-bar ceiling triangles for indoor spaces only (excludes stairwells going up and 2F outdoor decks)
    ceil = OUTLINE[fl['key']]
    for st in fl['stairs']: ceil = ceil.difference(box(*st['hole']))
    fl['ceilingTriangles'] = tris(ceil.buffer(0))

top = OUTLINE[ORDER[-1]]
exposed = []
for a, b in zip(ORDER, ORDER[1:]):
    R = OUTLINE[a].difference(OUTLINE[b]).buffer(0)
    if b == '2':
        R = unary_union([R, OPEN_1F]).difference(OUTLINE[b]).difference(DECK_2F.buffer(.05)).difference(EXISTING_UPPER.buffer(.05)).buffer(0)
    if R.area > 1:
        exposed.append({'level': LEVEL[b], 'triangles': tris(R)})

out = {
    'version': 2, 'building': 444867694, 'key': 'huanyu', 'signText': '寰宇大樓',
    'sign': {'a': world([-21.5, -15.50]), 'b': world([-18.2, -15.50]), 'outside': world([-19.87, -16.5]), 'level': LEVEL['2'] + 3.05, 'width': 3.6},
    'floorHeight': FLOOR_H, 'slab': SLAB, 'transform': T,
    'facadeFloorOffset': 1,
    'finish': {'wall': '#ece6d6', 'paint': {'floors': ['1F', '2F', '3F'], 'color': '#d9d2c3'}, 'skirting': '#2c2d30', 'skirtingHeight': .1, 'tile': .6, 'ceilingHeight': 3.05, 'ceilingPanel': .6},
    'outline': ring_coords(unary_union([*[OUTLINE[k] for k in ORDER], OPEN_1F, DECK_2F])),
    'towerOutline': ring_coords(TOWER), 'exposedRoofs': exposed,
    'source': {
        'walls': 'buildings/huanyu/walls.json',
        'basis': '1F～3F牆、門、窗全部取自平面圖線稿（scripts/extract-huanyu-walls.py）；4F～6F窗位取自各層圖面。',
        'approximate': '窗台與窗楣高度、門扇材質、廁所隔間高度、欄牆高度、家具為模型近似。',
        'scope': '1F～3F可步行室內，4F～6F實心量體（外形沿用3F）。'
    },
    'floors': floors_out, 'facade': facade, 'roofTriangles': tris(top),
    'roofLevel': LEVEL[ORDER[-1]] + FLOOR_H,
    'solidAbove': {'from': LEVEL[ORDER[-1]] + FLOOR_H, 'to': LEVEL[ALL_FLOORS[-1]] + FLOOR_H},
    'site': {'groundOutline': [world(q) for q in ring_coords(unary_union([OUTLINE['1'], OPEN_1F]).buffer(.01, join_style=2))],
             'boxes': [{'r': r, 'y': [LEVEL[k] - (SLAB if k == '3' else 0), LEVEL[k] + 1.0], 'm': 'outer'} for r, k in BALCONY]}
}
(root / 'buildings/huanyu/interior.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
print('Huanyu interior:', ', '.join(f"{f['label']} walls {len(f['walls'])} doors {len(f['doors'])} windows {len(f['windows'])} exits {len(f['exits'])} stairs {len(f['stairs'])}" for f in floors_out), '| facade windows', {k: len(v) for k, v in facade.items()})

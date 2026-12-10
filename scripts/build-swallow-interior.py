"""Compile Swallow Restaurant (歸燕食巢) B1–4F floor plans into a walkable interior and plan-driven facade.

Sources:
- buildings/swallow-restaurant/walls.json (vector wall extraction from source/floor-{B1,1F,2F,3F,4F}.pdf
  via scripts/extract-swallow-walls.py)
- buildings/swallow-restaurant/building.json (57.6 x 20.6 m orthophoto-placed main body)
Output: buildings/swallow-restaurant/interior.json.

Drawing coordinate frame (metres, centered on the 57.6 x 20.6 m main body A–C x axes 1–10):
- dx in [-28.80, +28.80]: SW (axis 1) -> NE (axis 10)
- dy in [-10.30, +10.30]: NW front (axis C) -> SE back (axis A); front colonnade C–D at dy in [-14.7, -10.3]
- Rigid world transform aligns [-28.8..+28.8, -10.3..+10.3] identically onto building.json geometry.ring.

Elevations (aligned to restaurant-quarter terrace at platformHeight ~ 50.2856 m):
- B1: level = -4.0 m (underground strictly within the 57.6 x 20.6 m main body)
- 1F: level =  0.0 m (flush with restaurant-quarter terrace, P06 & P01; covered front colonnade & central entrance porch)
- 2F: level = +4.0 m (2F dining hall + central front bay + open-to-sky side balconies over 1F colonnade)
- 3F: level = +8.0 m (圖書館 301 + central front window bay)
- 4F: level = +12.0 m (partitioned classrooms/offices/meeting rooms on west + open activity hall on east + front bay)
- Roof: +16.0 m with 0.9 m parapet.
"""
import json, math, sys
from collections import deque
from pathlib import Path
import numpy as np, cv2
from shapely.geometry import Polygon, box, Point, LineString
from shapely.ops import unary_union
from shapely import constrained_delaunay_triangles

sys.path.insert(0, str(Path(__file__).resolve().parent))
from furnish import furnish_floor

root = Path(__file__).resolve().parents[1]
walls_vec_data = json.loads((root / 'buildings/swallow-restaurant/walls.json').read_text())
geom = json.loads((root / 'buildings/swallow-restaurant/building.json').read_text())['geometry']

# Exact rigid transform matching scripts/relocate-swallow-quarter.py (building.json ring):
# u = (cos(-41.2 deg), sin(-41.2 deg)) along dx; n = (-u_y, u_x) along dy.
_th = math.radians(-41.2)
_a, _b = math.cos(_th), math.sin(_th)
_nx, _ny = -_b, _a
_tx, _tz = -213.9 + 1.6 * _nx, -20.05 + 1.6 * _ny
T = {'a': round(_a, 8), 'b': round(_b, 8), 'tx': round(_tx, 6), 'tz': round(_tz, 6)}

CELL, FLOOR_H, SLAB = .05, 4.0, .20
ORDER = ['B', '1', '2', '3', '4']
LEVEL = {'B': -FLOOR_H, '1': 0.0, '2': FLOOR_H, '3': 2 * FLOOR_H, '4': 3 * FLOOR_H}
LABEL = {'B': 'B1', '1': '1F', '2': '2F', '3': '3F', '4': '4F'}

# Main 57.6 x 20.6 m architectural core (axes 1..10 x A..C)
MAIN_BOX = box(-28.80, -10.30, 28.80, 10.30)
COLONNADE_1F = unary_union([
    box(-28.80, -14.70, 28.80, -10.30),  # 1F covered front colonnade (C–D, 4.4 m deep)
    box(-6.20, -17.70, 6.20, -14.70),    # 1F central main entrance porch (D–D')
]).buffer(0)
BACK_APRON_1F = box(-10.60, 10.30, 10.60, 13.00)  # 1F back exit terrace toward P01 / Feiyan
BALCONY_2F = unary_union([
    box(-28.80, -14.70, -6.20, -10.30),  # 2F west open balcony over 1F colonnade
    box(6.20, -14.70, 28.80, -10.30),    # 2F east open balcony over 1F colonnade
]).buffer(0)
FRONT_BAY_2F = box(-6.20, -17.50, 6.20, -10.30)   # 2F enclosed central front bay
FRONT_BAY_34 = box(-3.85, -14.80, 3.85, -10.30)   # 3F/4F enclosed central front bay (7.7 x 4.5 m)

# Indoor wall outlines (used for exterior wall bands, windows & ceilings)
INDOOR_OUTLINE = {
    'B': MAIN_BOX,
    '1': MAIN_BOX,
    '2': unary_union([MAIN_BOX, FRONT_BAY_2F]).buffer(0),
    '3': unary_union([MAIN_BOX, FRONT_BAY_34]).buffer(0),
    '4': unary_union([MAIN_BOX, FRONT_BAY_34]).buffer(0),
}
# Full floor outline (includes exterior colonnade/porches/balconies for collision & support)
FLOOR_OUTLINE = {
    'B': MAIN_BOX,
    '1': unary_union([MAIN_BOX, COLONNADE_1F, BACK_APRON_1F]).buffer(0),
    '2': unary_union([MAIN_BOX, FRONT_BAY_2F, BALCONY_2F]).buffer(0),
    '3': INDOOR_OUTLINE['3'],
    '4': INDOOR_OUTLINE['4'],
}
TOWER = INDOOR_OUTLINE['4']

# Stacked stair cores (verified from PDF vector walls across B1–4F):
# 甲梯 & 乙梯 span B1–4F; 丙梯 spans 1F–4F (B1 east corner is B110/B111).
STAIR_ALL = {
    # 1F (floor-1F.pdf CAD jambs): 甲梯 x=-28.23..-27.02, 乙梯 y=3.41..4.57, 丙梯 x=27.02..28.23.
    # 2F–4F (floor-2F/3F/4F.pdf CAD jambs): 甲梯 x=-26.22..-25.01, 丙梯 x=24.98..26.19.
    '甲梯': {'rect': [-28.50, 2.85, -24.90, 10.00], 'entrance': 'y0', 'door': ('y0', .55, 1.5),
             'doorByFloor': {'1': ('y0', .243, 1.21), '2': ('y0', .801, 1.21), '3': ('y0', .801, 1.21), '4': ('y0', .801, 1.21)}, 'floors': {'B', '1', '2', '3', '4'}},
    '乙梯': {'rect': [3.55, 2.85, 7.00, 10.00],     'entrance': 'y0', 'door': ('x0', .16, 1.16), 'floors': {'B', '1', '2', '3', '4'}},
    '丙梯': {'rect': [24.90, 2.85, 28.50, 10.00],   'entrance': 'y0', 'door': ('y0', .45, 1.5),
             'doorByFloor': {'1': ('y0', .757, 1.21), '2': ('y0', .190, 1.21), '3': ('y0', .190, 1.21), '4': ('y0', .190, 1.21)}, 'floors': {'1', '2', '3', '4'}},
}

# Stacked solid vertical shafts across B1–4F:
# Elevators #1 & #2 (west side of 梯廳) + Utility/dumbwaiter shaft east of 乙梯
ELEVATORS = [
    [-3.30, 2.85, -0.75, 7.75],   # 行動不便者電梯 #1 & 客用電梯 #2
    [7.05, 2.65, 8.55, 10.05],    # 管道間 + 送餐梯 #3/#4 (north face flush with 乙梯 north wall y=2.65)
]

# Exterior exits on 1F (flush with restaurant-quarter terrace at level 0.0 -> forceOpen=True)
MANUAL_EXITS = {
    '1': [
        {'line': [[-3.00, -10.30], [3.00, -10.30]], 'forceOpen': True},   # Front main entrance between the door columns (三樘推拉門, user 2026-12-09)
        {'line': [[-0.45, 10.30], [3.12, 10.30]], 'forceOpen': True},     # Back main exit from 梯廳 toward P01 & Feiyan (floor-1F.pdf: two double doors, mullion at x=1.33)
        {'line': [[-28.80, -1.36], [-28.80, 0.36]], 'forceOpen': True},   # West side exit (floor-1F.pdf: double door y=-1.36..0.36)
        {'line': [[28.80, -1.36], [28.80, 0.36]], 'forceOpen': True},     # East side exit (floor-1F.pdf: double door y=-1.36..0.36)
    ],
    # 2F front lounge -> open balconies over the 1F colonnade: floor-2F.pdf draws one swing door in
    # each side wall of the front bay, next to the main facade line (without them the balconies
    # were enclosed and unreachable).
    '2': [
        {'line': [[-6.20, -10.75], [-6.20, -11.65]], 'forceOpen': True},  # West balcony door
        {'line': [[6.20, -10.75], [6.20, -11.65]], 'forceOpen': True},    # East balcony door
    ],
}

# Structural columns (0.70 x 0.70 m) in open halls & 1F colonnade
HALL_COLS_B = [[-24.85, 2.65, -24.15, 3.35], [-17.85, 2.65, -17.15, 3.35], [3.15, 2.65, 3.55, 3.35], [10.15, 2.65, 10.85, 3.35], [17.15, 2.65, 17.85, 3.35], [24.15, 2.65, 24.85, 3.35]]
COLONNADE_COLS_1F = [[cx - .35, -14.70, cx + .35, -14.00] for cx in (-28.45, -24.50, -17.50, -10.50, -3.50, 3.50, 10.50, 17.50, 24.50, 28.45)]
PORCH_PIERS_1F = [[-6.20, -17.70, -5.45, -14.70], [5.45, -17.70, 6.20, -14.70]]

# Room & space definitions per floor: (name, num, type, anchor_drawing_xy)
SPACES_DEF = {
    # 2026-12 sheets (floor-B1/1F/2F.pdf): names as printed on the drawing; unnamed spaces get a plain description.
    'B': [
        ('B1 走廊', None, 'corridor', [-14.0, 1.0]),
        ('B1 梯廳', None, 'corridor', [1.3, 5.3]),
        ('B101 課外活動組', 'B101', 'hall', [-4.5, -5.5]),
        ('B1 西北空間', None, 'storage', [-26.5, -5.5]),
        ('機房(西)', None, 'equipment', [-21.5, -5.5]),
        ('機房(中)', None, 'equipment', [-16.0, -5.5]),
        ('水塔', None, 'equipment', [-23.8, 3.8]),
        ('機房(南)', None, 'equipment', [-14.2, 6.5]),
        ('B1 儲藏室', None, 'storage', [1.2, 9.0]),
        ('B1 北側空間', None, 'storage', [6.8, -4.5]),
        ('洗菜、洗碗區', None, 'service', [17.5, -6.5]),
        ('伙房', None, 'service', [17.5, 5.5]),
        ('休息間', None, 'office', [22.8, -2.0]),
        ('卸貨通道', None, 'service', [26.8, -7.5]),
        ('瓦斯桶放置區', None, 'storage', [27.4, -3.3]),
        ('南北貨存放區', None, 'storage', [26.8, 1.2]),
        ('儲藏室', None, 'storage', [26.8, 6.5]),
        ('B1 男廁', None, 'toilet', [-9.4, 6.5]),
        ('B1 女廁', None, 'toilet', [-5.0, 6.5]),
        ('甲梯', None, 'stair', [-26.7, 3.6]),
        ('乙梯', None, 'stair', [5.2, 3.6]),
    ],
    '1': [
        ('1F 用餐座位', '101', 'corridor', [0.0, -4.5]),
        ('麵食部（西）', None, 'corridor', [-23.1, 8.6]),
        ('麵食部（東）', None, 'corridor', [-19.4, 8.6]),
        ('早餐店', None, 'corridor', [-15.8, 8.6]),
        ('飲料店', None, 'corridor', [-12.6, 8.6]),
        ('自助餐', None, 'corridor', [16.0, 8.6]),
        ('關東煮', None, 'corridor', [22.9, 8.6]),
        ('飲料店（東北）', None, 'corridor', [26.3, -6.0]),
        ('書局', None, 'library', [-23.0, -6.0]),
        ('1F 梯廳', '104', 'corridor', [1.3, 5.8]),
        ('1F 男廁', '103', 'toilet', [-9.5, 6.5]),
        ('1F 殘障廁所', '103', 'toilet', [-7.2, 4.1]),
        ('1F 女廁', '103', 'toilet', [-5.0, 6.5]),
        ('108', '108', 'storage', [-2.0, 9.0]),
        ('甲梯', None, 'stair', [-26.7, 3.6]),
        ('乙梯', None, 'stair', [5.2, 3.6]),
        ('丙梯', None, 'stair', [26.7, 3.6]),
    ],
    '2': [
        ('2F 梯廳走廊', '204', 'corridor', [0.0, -4.5]),
        ('2F 西側走廊', None, 'corridor', [-16.0, 1.8]),
        ('頂好影印店', None, 'copy', [0.0, -13.5]),
        ('學生輔導中心主任室', None, 'office', [-26.7, -6.0]),
        ('研究小間(西)', None, 'office', [-22.4, -7.5]),
        ('研究小間(東)', None, 'office', [-11.0, -7.5]),
        ('學生輔導中心辦公室', None, 'office', [-14.0, -2.0]),
        ('學輔中心測驗室', None, 'office', [-27.7, 0.5]),
        ('個別諮商室(乙)', None, 'lounge', [-22.9, 4.2]),
        ('個別諮商室(甲)', None, 'lounge', [-19.3, 4.2]),
        ('團體諮商室', None, 'conference', [-14.2, 6.5]),
        ('SR201 撞球室', 'SR201', 'recreation', [16.0, -1.0]),
        ('2F 男廁', '203', 'toilet', [-9.5, 6.5]),
        ('2F 殘障廁所', '203', 'toilet', [-7.2, 4.1]),
        ('2F 女廁', '203', 'toilet', [-5.0, 6.5]),
        ('207', '207', 'storage', [-2.0, 9.0]),
        ('甲梯', None, 'stair', [-26.7, 3.6]),
        ('乙梯', None, 'stair', [5.2, 3.6]),
        ('丙梯', None, 'stair', [26.7, 3.6]),
    ],
    '3': [
        ('301 桌球區', '301', 'corridor', [0.0, -4.5]),
        ('健身房', None, 'recreation', [-18.0, -4.5]),
        ('304 梯廳', '304', 'corridor', [1.3, 5.8]),
        ('303 男廁', '303', 'toilet', [-9.5, 6.5]),
        ('303 行動不便者廁所', '303', 'toilet', [-7.2, 4.1]),
        ('303 女廁', '303', 'toilet', [-5.0, 6.5]),
        ('307 儲藏室', '307', 'storage', [-2.0, 9.0]),
        ('302 甲梯', '302', 'stair', [-26.7, 3.6]),
        ('305 乙梯', '305', 'stair', [5.2, 3.6]),
        ('306 丙梯', '306', 'stair', [26.7, 3.6]),
    ],
    '4': [
        ('4F 走廊', None, 'corridor', [-14.0, 1.0]),
        ('4F 梯廳', '404', 'corridor', [1.3, 5.8]),
        ('411 東側多功能大廳', '411', 'corridor', [16.0, -2.5]),
        ('401 研討教室(西)', '401', 'classroom', [-23.0, -5.5]),
        ('402 研討教室(中)', '402', 'classroom', [-10.5, -5.5]),
        ('404 多功能會議室', '404', 'conference', [2.0, -3.5]),
        ('404A 前棟閱覽室', '404A', 'library', [0.0, -12.5]),
        ('408 社團辦公室(1)', '408', 'office', [-22.8, 6.5]),
        ('409 社團辦公室(2)', '409', 'office', [-19.2, 6.5]),
        ('410 活動研討室', '410', 'club', [-14.2, 6.5]),
        ('403 男廁', '403', 'toilet', [-9.5, 6.5]),
        ('403 行動不便者廁所', '403', 'toilet', [-7.2, 4.1]),
        ('403 女廁', '403', 'toilet', [-5.0, 6.5]),
        ('407 儲藏室', '407', 'storage', [-2.0, 9.0]),
        ('甲梯', None, 'stair', [-26.7, 3.6]),
        ('405 乙梯', '405', 'stair', [5.2, 3.6]),
        ('406 丙梯', '406', 'stair', [26.7, 3.6]),
    ],
}

# Partitions measured on the 2026-12 sheets (drawing metres; gaps are the drawn doorways).
SOUTH_PILASTERS_1F = (-24.5, -10.5, 10.5, 17.5, 24.5)
# 1F 書局 automatic sliding door (user 2026-12-09): the sheet's double door in the bookstore's south wall.
# 1F main entrance (user 2026-12-09): three double-acting push/pull glass doors between the entrance columns; only the
# middle one opens, the left and right ones are locked (closed leaves block). Jambs and mullions follow the sheet.
_LOBBY_NORTH_DOORS_234 = {
    'doors': [{'a': [-0.62, 2.75], 'b': [1.14, 2.75], 'locked': False},
              {'a': [1.34, 2.75], 'b': [3.10, 2.75], 'locked': False}],
    'posts': [[-0.75, 2.65, -0.62, 2.85], [1.14, 2.65, 1.34, 2.85], [3.10, 2.65, 3.15, 2.85]],
}
SWING_DOORS = {
    '1': {'doors': [{'a': [-2.65, -10.20], 'b': [-0.975, -10.20], 'locked': True},
                    {'a': [-0.825, -10.20], 'b': [0.825, -10.20], 'locked': False},
                    {'a': [0.975, -10.20], 'b': [2.65, -10.20], 'locked': True},
                    # Elevator lobby north double door (用餐區 ⇄ 1F 梯廳, floor-1F.pdf CAD jambs x=0.32..2.08)
                    {'a': [0.32, 2.75], 'b': [2.08, 2.75], 'locked': False},
                    # Back exit two double doors (floor-1F.pdf CAD jambs x=-0.45..1.33..3.12)
                    {'a': [-0.45, 10.20], 'b': [1.27, 10.20], 'locked': False},
                    {'a': [1.39, 10.20], 'b': [3.12, 10.20], 'locked': False},
                    # West & east side entrance double doors (floor-1F.pdf y=-1.36..0.36)
                    {'a': [-28.70, -1.36], 'b': [-28.70, 0.36], 'locked': False},
                    {'a': [28.70, -1.36], 'b': [28.70, 0.36], 'locked': False}],
          'posts': [[-3.15, -10.30, -2.65, -10.10], [-0.975, -10.30, -0.825, -10.10],
                    [0.825, -10.30, 0.975, -10.10], [2.65, -10.30, 3.15, -10.10],
                    [1.27, 10.10, 1.39, 10.30]]},
    # 2F–4F (user 2026-12-10): two double push/pull glass doors across the elevator lobby north opening (same style as 1F).
    '2': {'doors': [*_LOBBY_NORTH_DOORS_234['doors'],
                    {'a': [-0.90, -10.30], 'b': [0.90, -10.30], 'locked': False},   # 頂好影印店 double door
                    {'a': [6.20, -5.00], 'b': [6.20, -3.25], 'locked': False}],     # SR201 撞球室 double door
          'posts': list(_LOBBY_NORTH_DOORS_234['posts'])},
    '3': _LOBBY_NORTH_DOORS_234,
    '4': _LOBBY_NORTH_DOORS_234,
}
AUTO_DOORS = {'1': [{'a': [-23.925, -1.35], 'b': [-22.225, -1.35], 'side': [0, -1]}]}

# Shared structural pilasters along north (axis C) and south (axis A) exterior walls for 2F–4F (0.75 m squares on CAD sheets)
_NORTH_PILASTERS_234 = [[cx - .375, -10.10, cx + .375, -9.60] for cx in (-24.5, -17.5, -10.5, -3.5, 3.5, 10.5, 17.5, 24.5)]
_SOUTH_PILASTERS_234 = [[cx - .375, 9.60, cx + .375, 10.10] for cx in (-24.5, -17.5, -10.5, 10.5, 17.5, 24.5)]

PARTITIONS = {
    'B-east': [
        [10.80, -10.10, 10.95, -3.85], [10.80, -2.85, 10.95, 5.45], [10.80, 7.15, 10.95, 10.10],   # 伙房 west wall, 2 doors
        [13.75, -3.85, 17.35, -3.72],                                                               # 洗菜區 half partition
        [21.00, -3.90, 23.55, -3.75], [21.00, -0.30, 23.55, -0.15], [21.00, -3.90, 21.15, -0.15],    # 休息間 (doors at its east end)
        [17.15, 2.65, 17.85, 3.35],                                                                 # column
        [24.85, -10.10, 25.00, -8.10], [24.85, -6.50, 25.00, 0.95], [24.85, 2.60, 25.00, 3.55], [24.85, 5.15, 25.00, 10.10],
        [26.10, -4.92, 26.45, -4.77], [27.55, -4.92, 28.60, -4.77],                                 # 卸貨通道 south wall, 2 doors
        [26.20, -4.92, 26.35, -1.60], [26.20, -1.75, 28.60, -1.60],                                 # 瓦斯桶放置區
        [25.00, 3.17, 28.60, 3.32],                                                                 # 南北貨 | 儲藏室
    ],
    '1': [
        [-28.60, -1.42, -23.95, -1.28], [-22.20, -1.42, -17.25, -1.28], [-17.40, -10.10, -17.25, -1.28],  # 復文書局
        [-17.62, 3.35, -17.48, 10.10], [-14.12, 3.45, -13.98, 10.10],                                     # 麵食部 | 早餐店 | 飲料店
        [-21.28, 3.35, -21.14, 10.10],                                     # user 2026-12-09: 麵食部 split into two stalls (not on the sheet)
        # north-wall pilasters (0.75 m squares on the sheet, inside the facade wall on the C axis grid)
        *[[cx - .375, -10.10, cx + .375, -9.60] for cx in (-24.5, -17.5, -10.5, 10.5, 17.5, 24.5)],
        [-3.85, -10.30, -3.15, -9.62], [3.15, -10.30, 3.85, -9.62],          # entrance columns (sheet: x ±3.15..±3.85, through the wall)
        [20.93, 3.35, 21.07, 10.10],                                         # 自助餐 | 關東煮: midway between the 17.5 and 24.5 columns (user 2026-12-09)
        [24.125, -10.10, 24.265, -2.14],                                     # 飲料店（東北）: flush with the west face of the 24.5 north pilaster (user 2026-12-09)
        # south-wall pilasters (square + centre dot on the sheet) that the pair extraction missed (user 2026-12-09)
        *[[cx - .375, 9.60, cx + .375, 10.10] for cx in SOUTH_PILASTERS_1F],
        # elevator lobby north partition (floor-1F.pdf: double door x=0.32..2.08 between elevator & 乙梯)
        [-0.75, 2.65, 0.32, 2.85], [2.08, 2.65, 3.15, 2.85],
    ],
    '2': [
        [-24.70, -10.10, -24.55, -3.45], [-24.70, -2.50, -24.55, -1.50], [-28.60, -1.65, -24.55, -1.50],   # 主任室
        [-20.33, -10.10, -20.18, -6.05], [-20.33, -5.05, -20.18, -4.65], [-24.55, -4.80, -20.18, -4.65],   # 研究小間(西)
        [-15.70, -10.10, -15.55, -6.05], [-15.70, -5.05, -15.55, -4.65], [-15.70, -4.80, -6.18, -4.65],    # 研究小間(東)
        [-6.33, -10.10, -6.18, -0.85], [-6.33, 0.15, -6.18, 0.70],                                          # 辦公室 east wall + door
        [-25.25, 0.55, -6.18, 0.70],                                                                        # 辦公室 | 走廊 (door at its west end)
        [-26.70, -1.50, -26.55, 1.20], [-26.70, 2.05, -26.55, 2.65],                                        # 測驗室
        [-24.70, 2.93, -23.85, 3.08], [-22.90, 2.93, -20.70, 3.08], [-19.75, 2.93, -12.67, 3.08], [-11.75, 2.93, -10.90, 3.08],
        [-21.15, 3.00, -21.00, 10.10], [-17.65, 3.00, -17.50, 10.10],                                       # 諮商室 dividers
        [6.13, -10.10, 6.28, -5.00], [6.13, -3.25, 6.28, 2.70],                                             # SR201 west wall, double door
        [-6.20, -10.38, -0.90, -10.22], [0.90, -10.38, 6.20, -10.22],                                       # 頂好影印店 front, double door
        *_NORTH_PILASTERS_234, *_SOUTH_PILASTERS_234,
        [-3.85, -14.70, -3.15, -14.00], [3.15, -14.70, 3.85, -14.00],                                       # 頂好影印店 interior columns
    ],
    # user 2026-12-03: the toilet block's west wall runs on to the front wall; everything west of it is the 健身房,
    # entered by a 1.4 m doorway at the wall's south end, just left of the 男廁 door.
    '3': [
        [-10.95, -10.30, -10.75, 1.45],
        *_NORTH_PILASTERS_234, *_SOUTH_PILASTERS_234,
        [-3.85, -14.65, -3.15, -13.95], [3.15, -14.65, 3.85, -13.95],                                       # 3F front-bay corner columns
    ],
    '4': [
        *_NORTH_PILASTERS_234, *_SOUTH_PILASTERS_234,
        [-3.85, -14.65, -3.15, -13.95], [3.15, -14.65, 3.85, -13.95],                                       # 404A front-bay corner columns
    ],
}

# Stair doors that stay shut (rendered as normally-closed steel fire doors). user 2026-12-02: B1 stairwell doors closed;
# user 2026-12-03: 甲梯 (west) and 丙梯 (east) are emergency stairs, closed with 常關式逃生門 on every floor -- only the
# central 乙梯 is used day to day.
CLOSED_STAIRS = {'甲梯': set(ORDER), '丙梯': set(ORDER), '乙梯': {'B'}}
# B1 loading-bay door (east wall, drawing steps 上/下 at y -9.9..-8.6): closed, a leaf on each face (user 2026-12).
# 1F–4F storage rooms (108/207/307/407): doors kept shut (user 2026-12-10).
DOOR_LEAVES = {'B': [[28.80, -9.85, 28.86, -8.65], [28.52, -9.85, 28.58, -8.65]],
               '1': [[-0.88, 7.95, -0.82, 8.80]],
               '2': [[-0.88, 7.95, -0.82, 8.80]],
               '3': [[-0.88, 7.95, -0.82, 8.80]],
               '4': [[-0.88, 7.95, -0.82, 8.80]]}

# Furniture kinds for the 2026-12 room names that scripts/furnish.py's keywords do not know (passed as 'kind').
FURNISH_KIND = {'學生輔導中心主任室': 'principal', '研究小間(西)': 'office', '研究小間(東)': 'office', '學輔中心測驗室': 'office',
                '個別諮商室(乙)': 'lounge', '個別諮商室(甲)': 'lounge', '團體諮商室': 'conference', '休息間': 'lounge',
                '書局': None, '健身房': None, '南北貨存放區': 'storage', '瓦斯桶放置區': 'storage', '水塔': None}

WALL_BAND = .22
OPEN_TO = {'corridor'}
WINDOWED = {'copy', 'recreation', 'lounge', 'classroom', 'office', 'library', 'hall', 'service', 'conference', 'club', 'storage', 'equipment', 'corridor', 'toilet'}

allb = unary_union(list(FLOOR_OUTLINE.values())).bounds
ox, oy = allb[0] - 1.0, allb[1] - 1.0
W, H = int((allb[2] - allb[0] + 2.0) / CELL) + 1, int((allb[3] - allb[1] + 2.0) / CELL) + 1


def to_px(p): return [int(round((p[0] - ox) / CELL)), int(round((p[1] - oy) / CELL))]
def world(p): return [round(T['a'] * p[0] - T['b'] * p[1] + T['tx'], 4), round(T['b'] * p[0] + T['a'] * p[1] + T['tz'], 4)]
def to_drawing(p): return [T['a'] * (p[0] - T['tx']) + T['b'] * (p[1] - T['tz']), -T['b'] * (p[0] - T['tx']) + T['a'] * (p[1] - T['tz'])]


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


def cell_rect(x0, y0, x1, y1):
    return [round(ox + x0 * CELL - CELL / 2, 3), round(oy + y0 * CELL - CELL / 2, 3),
            round(ox + x1 * CELL + CELL / 2, 3), round(oy + y1 * CELL + CELL / 2, 3)]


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


def ring_coords(P): return [[round(x, 3), round(y, 3)] for x, y in list(P.exterior.coords)[:-1]]


def tris(P):
    return [[world(q) for q in list(t.exterior.coords)[:-1]]
            for g in ([P] if P.geom_type == 'Polygon' else list(P.geoms))
            for t in constrained_delaunay_triangles(g).geoms if t.area > 1e-6]


def stair_layout(rect, entrance):
    """Two-flight 180-deg turning stair matching 3F CAD spec (13 risers/flight = 26 risers, 15.38 cm rise, ~33 cm run)."""
    x0, y0, x1, y1 = rect; along_x = entrance in ('x0', 'x1')
    L = (x1 - x0) if along_x else (y1 - y0); Wd = (y1 - y0) if along_x else (x1 - x0)
    per = 13; h = FLOOR_H / (2 * per)
    land = max(1.25, min(1.50, (L - per * .28) / 2)); run = (L - 2 * land) / per
    def r(a0, a1, b0, b1):
        if along_x:
            ax = (x0 + a0, x0 + a1) if entrance == 'x0' else (x1 - a1, x1 - a0); return [round(ax[0], 3), round(y0 + b0, 3), round(ax[1], 3), round(y0 + b1, 3)]
        ay = (y0 + a0, y0 + a1) if entrance == 'y0' else (y1 - a1, y1 - a0); return [round(x0 + b0, 3), round(ay[0], 3), round(x0 + b1, 3), round(ay[1], 3)]
    treads = [{'rect': r(land + i * run, land + (i + 1) * run, 0, Wd / 2), 'height': round((i + 1) * h, 4), 'flight': 0} for i in range(per)]
    treads.append({'rect': r(L - land, L, 0, Wd), 'height': round(per * h, 4), 'flight': -1})
    treads += [{'rect': r(L - land - (i + 1) * run, L - land - i * run, Wd / 2, Wd), 'height': round((per + 1 + i) * h, 4), 'flight': 1} for i in range(per)]
    return treads, r(land, L, 0, Wd), run, land, r(land, L - land, Wd / 2 - .07, Wd / 2 + .07)


def add_toilet_core(k, walls, band, solid):
    """Build exact 1F–4F (and B1) toilet partition walls, stall dividers, and 3D toilet fixtures per floor-3F/1F/B1.pdf.

    All stall partitions & fixtures obey the Floor Containment Rule (strictly within y in [0, 1.95]).
    Returns (furniture_items, furniture_blocks).
    """
    items, blocks = [], []

    def add_item(r, y0, y1, m, room, block=True):
        rr = [round(r[0], 3), round(r[1], 3), round(r[2], 3), round(r[3], 3)]
        items.append({'r': rr, 'y': [round(y0, 3), round(y1, 3)], 'm': m, 'room': room})
        if block: blocks.append(rr)

    def add_wall(r):
        walls[:] |= rect_mask(r) & (1 - solid)

    def clear_rect(r):
        walls[:] &= 1 - (rect_mask(r) & (1 - band) & (1 - solid))

    # Clear messy PDF double-line fixture ticks inside the toilet block [-10.95.. -3.35, 2.85.. 10.05]
    clear_rect([-10.95, 2.80, -3.35, 10.05])

    if k == 'B':
        # B1 toilets (B114 / B124): west/east rooms inside [-10.95..-3.35, 2.85..10.05]
        add_wall([-10.95, 2.85, -10.75, 10.05])  # west outer partition
        add_wall([-3.55, 2.85, -3.35, 10.05])    # east partition against elevator shaft
        add_wall([-10.95, 2.85, -10.15, 3.05])   # north wall west of male door
        add_wall([-8.85, 2.85, -5.85, 3.05])     # north wall between male & female doors
        add_wall([-4.55, 2.85, -3.35, 3.05])     # north wall east of female door
        add_wall([-7.25, 2.85, -7.05, 10.05])    # center divider between B114 & B124
        # Male B114 fixtures (x in [-10.75..-7.25])
        for yy in (4.8, 5.9, 7.0):
            add_item([-10.72, yy - .18, -10.32, yy + .18], 0.0, 1.00, 'white', 'B114 男廁')  # urinals
        for yy in (4.5, 5.6):
            add_item([-7.80, yy - .26, -7.28, yy + .26], 0.0, 0.85, 'white', 'B114 男廁')    # sinks
        for idx, xx in enumerate((-10.4, -9.2, -8.0)):
            if idx > 0:
                add_item([xx - .58, 8.35, xx - .52, 10.00], 0.12, 1.90, 'trim', 'B114 男廁')
            add_item([xx - .25, 9.20, xx + .25, 9.90], 0.0, 0.40, 'white', 'B114 男廁')
        # Female B124 fixtures (x in [-7.05..-3.55])
        for yy in (4.5, 5.6, 6.7):
            add_item([-4.10, yy - .26, -3.58, yy + .26], 0.0, 0.85, 'white', 'B124 女廁')    # sinks
        for idx, xx in enumerate((-6.5, -5.3, -4.1)):
            if idx > 0:
                add_item([xx - .58, 8.35, xx - .52, 10.00], 0.12, 1.90, 'trim', 'B124 女廁')
            add_item([xx - .25, 9.20, xx + .25, 9.90], 0.0, 0.40, 'white', 'B124 女廁')
        return items, blocks

    # 1F–4F exact toilet layout per floor-3F.pdf (男廁 / 行動不便者廁所 / 女廁):
    # Outer enclosure walls of the toilet block [-10.95..-3.35, 2.85..10.05]
    add_wall([-10.95, 2.85, -10.75, 10.05])  # west wall (男廁 west)
    add_wall([-3.55, 2.85, -3.35, 10.05])    # east wall (女廁 east, against elevators)
    # North wall with 3 clean 1.25 m doorways:
    #   男廁 door: [-10.60 .. -9.35]
    #   行動不便者廁所 door: [-8.00 .. -6.75]
    #   女廁 door: [-5.80 .. -4.55]
    add_wall([-10.95, 2.85, -10.60, 3.05])
    add_wall([-9.35, 2.85, -8.00, 3.05])
    add_wall([-6.75, 2.85, -5.80, 3.05])
    add_wall([-4.55, 2.85, -3.35, 3.05])
    # Accessible toilet enclosure ([-8.40..-6.20, 2.85..5.25])
    add_wall([-8.45, 2.85, -8.25, 5.35])
    add_wall([-6.35, 2.85, -6.15, 5.35])
    add_wall([-8.45, 5.20, -6.15, 5.40])
    # Central spine wall separating Male stalls (west) & Female stalls (east) south of accessible toilet
    add_wall([-7.40, 5.35, -7.20, 10.05])

    # 1) 男廁 (Male Toilet: x in [-10.75..-7.40], aisle x in [-10.30..-8.55])
    # 5 wall-mounted urinals along west wall
    for yy in (4.5, 5.5, 6.5, 7.5, 8.5):
        add_item([-10.72, yy - .18, -10.32, yy + .18], 0.0, 1.00, 'white', '男廁')
    add_item([-10.72, 9.25, -10.22, 9.80], 0.0, 0.30, 'white', '男廁')  # mop sink at SW corner
    # 2 sinks along east side of accessible wall (x in [-8.95..-8.48])
    for yy in (3.65, 4.60):
        add_item([-8.98, yy - .28, -8.48, yy + .28], 0.0, 0.85, 'white', '男廁')
    # 4 stalls along center spine (x in [-8.55..-7.40], y in [5.40..10.00], facing west)
    for idx in range(4):
        sy0 = 5.45 + idx * 1.12
        sy1 = sy0 + 1.12
        if idx > 0:
            add_item([-8.55, sy0 - .03, -7.40, sy0 + .03], 0.12, 1.90, 'trim', '男廁')
        # Innermost stall (idx==3) gets western seat toilet; others squat toilets
        h_fix = 0.50 if idx == 3 else 0.40
        add_item([-8.12, (sy0 + sy1) / 2 - .24, -7.48, (sy0 + sy1) / 2 + .24], 0.0, h_fix, 'white', '男廁')

    # 2) 行動不便者廁所 (Accessible Toilet: x in [-8.25..-6.35], y in [3.05..5.20])
    add_item([-8.18, 4.25, -7.52, 4.95], 0.0, 0.50, 'white', '行動不便者廁所')   # western seat toilet
    add_item([-6.90, 4.45, -6.38, 5.05], 0.0, 0.85, 'white', '行動不便者廁所')   # accessible sink

    # 3) 女廁 (Female Toilet: x in [-7.20..-3.55], aisle x in [-6.00..-4.70])
    # 3 sinks along east wall next to elevator shaft
    for yy in (3.65, 4.55, 5.45):
        add_item([-4.08, yy - .28, -3.58, yy + .28], 0.0, 0.85, 'white', '女廁')
    # 4 west-side stalls (x in [-7.20..-6.05], facing east)
    for idx in range(4):
        sy0 = 5.45 + idx * 1.12
        sy1 = sy0 + 1.12
        if idx > 0:
            add_item([-7.20, sy0 - .03, -6.05, sy0 + .03], 0.12, 1.90, 'trim', '女廁')
        h_fix = 0.50 if idx == 3 else 0.40
        add_item([-7.12, (sy0 + sy1) / 2 - .24, -6.48, (sy0 + sy1) / 2 + .24], 0.0, h_fix, 'white', '女廁')
    # 3 east-side stalls (x in [-4.65..-3.55], y in [6.15..9.50], facing west)
    for idx in range(3):
        sy0 = 6.15 + idx * 1.12
        sy1 = sy0 + 1.12
        add_item([-4.65, sy0 - .03, -3.55, sy0 + .03], 0.12, 1.90, 'trim', '女廁')
        add_item([-4.22, (sy0 + sy1) / 2 - .24, -3.62, (sy0 + sy1) / 2 + .24], 0.0, 0.40, 'white', '女廁')
    add_item([-4.65, 9.50, -3.55, 9.56], 0.12, 1.90, 'trim', '女廁')
    add_item([-4.15, 9.60, -3.60, 10.00], 0.0, 0.30, 'white', '女廁')  # mop sink

    return items, blocks


def add_elevator_doors_and_dispenser(k):
    """Recessed brushed-steel elevator doors facing 梯廳 (x=-0.75) and corridor water dispenser."""
    items, blocks = [], []
    # 2 elevator door frames on east face of shaft (x=-0.75)
    for cy in (4.15, 6.45):
        items.append({'r': [-0.76, cy - .62, -0.71, cy + .62], 'y': [0.0, 2.20], 'm': 'steel', 'room': '梯廳'})
        items.append({'r': [-0.73, cy - .015, -0.69, cy + .015], 'y': [0.0, 2.15], 'm': 'dark', 'room': '梯廳'})
    # Water dispenser inside 梯廳 along west edge of 乙梯 wall (facing west into 梯廳, x=3.12..3.50, y=5.5..6.3)
    dr = [3.08, 5.55, 3.52, 6.25]
    items.append({'r': dr, 'y': [0.0, 1.38], 'm': 'steel', 'kind': 'dispenser', 'face': 'x0', 'room': '梯廳'})
    blocks.append(dr)
    return items, blocks


# 1F 用餐座位 zones: between the walls and the seating-edge squares of floor-1F.pdf (user 2026-12-09).
DINING_ZONES_1F = ((-17.25, -3.90), (3.90, 24.125))   # east zone ends at the 飲料店（東北） wall
DINING_ZONE_Y = (-9.60, -2.14)      # inner face of the north-wall pilasters .. north edge of the square row
SET_X, SET_Y = 1.85, 1.70           # rotated set footprint: table 0.85 + chairs both sides; table length 1.7
AISLE_X, AISLE_Y = 0.80, 0.55   # chair-side aisle (between sets side by side) / table-end aisle


def dining_grid(x0, y0, x1, y1, margin=.45):
    """Centres of rotated dining sets filling a zone evenly, every set fully inside it (margin to its edges)."""
    out = []
    def axis(a0, a1, size, aisle):
        span = a1 - a0 - 2 * margin
        n = max(1, int((span - size) // (size + aisle)) + 1)
        gap = (span - n * size) / n
        return [a0 + margin + gap / 2 + size / 2 + i * (size + gap) for i in range(n)]
    for cx in axis(x0, x1, SET_X, AISLE_X):
        for cy in axis(y0, y1, SET_Y, AISLE_Y):
            out.append((round(cx, 3), round(cy, 3)))
    return out


def add_canteen_and_hall_furniture(k, keep, walls_final):
    """Custom cafeteria (1F/2F), library (3F), activity hall (4F east), and B1 kitchen/tank furnishing.

    Every piece checks the 1.4 m keepout mask & wall mask so zero doors/stairs/aisles are ever blocked,
    and every vertical range strictly satisfies y in [0, 2.2] (Floor Containment Rule).
    """
    items, blocks = [], []

    def rect_clear(r, pad=.15, walls_only=False):
        a = to_px([r[0] - pad, r[1] - pad]); b = to_px([r[2] + pad, r[3] + pad])
        x0, x1 = max(0, min(a[0], b[0])), min(W - 1, max(a[0], b[0]))
        y0, y1 = max(0, min(a[1], b[1])), min(H - 1, max(a[1], b[1]))
        if x1 < x0 or y1 < y0: return False
        return not ((not walls_only and keep[y0:y1 + 1, x0:x1 + 1].any()) or walls_final[y0:y1 + 1, x0:x1 + 1].any())

    def add_box(r, y0, y1, m, room, block=True):
        rr = [round(r[0], 3), round(r[1], 3), round(r[2], 3), round(r[3], 3)]
        items.append({'r': rr, 'y': [round(y0, 3), round(y1, 3)], 'm': m, 'room': room})
        if block: blocks.append(rr)

    def add_dining_set(cx, cy, w=1.6, d=0.85, room='餐廳大廳', top_m='wood', rot=False):
        """Cafeteria dining table + 4 chairs on the two long sides.

        rot=False: long side along drawing x, chairs north & south; rot=True: turned 90 degrees, long side
        along drawing y, chairs east & west."""
        def R(r):   # rectangle written in the unrotated frame (offsets from the centre) -> drawing frame
            if not rot: return [cx + r[0], cy + r[1], cx + r[2], cy + r[3]]
            return [cx + r[1], cy + r[0], cx + r[3], cy + r[2]]
        if not rect_clear(R([-w / 2, -d / 2 - .50, w / 2, d / 2 + .50]), pad=.08): return
        # Table top + metal end frames
        add_box(R([-w / 2, -d / 2, w / 2, d / 2]), 0.70, 0.75, top_m, room, block=True)
        add_box(R([-w / 2 + .06, -d / 2 + .08, -w / 2 + .12, d / 2 - .08]), 0.0, 0.70, 'metal', room, block=False)
        add_box(R([w / 2 - .12, -d / 2 + .08, w / 2 - .06, d / 2 - .08]), 0.0, 0.70, 'metal', room, block=False)
        # 2 dining chairs on each long side
        for ox_c in (-w * .26, w * .26):
            for side in (-1, 1):
                sy = side * (d / 2 + .28)
                cr = [ox_c - .21, sy - .20, ox_c + .21, sy + .20]
                add_box(R(cr), 0.42, 0.46, 'fabric', room, block=True)
                add_box(R([cr[0] + .03, cr[1] + .03, cr[0] + .07, cr[3] - .03]), 0.0, 0.42, 'metal', room, block=False)
                add_box(R([cr[2] - .07, cr[1] + .03, cr[2] - .03, cr[3] - .03]), 0.0, 0.42, 'metal', room, block=False)
                by0 = cr[3] - .04 if side > 0 else cr[1]
                add_box(R([cr[0], by0, cr[2], by0 + .04]), 0.46, 0.86, 'fabric', room, block=False)

    def add_shelf(r, h, levels, faces, room, books=True):
        """Bookcase / gondola on footprint r: wood carcass, shelf boards and rows of book spines.

        faces: sides the books face, any of 'x0','x1','y0','y1' (two opposite sides = double-sided island)."""
        add_box(r, 0.0, 0.08, 'dark', room, block=True)                       # plinth
        along_x = (r[2] - r[0]) >= (r[3] - r[1])
        if along_x:
            for ex in (r[0], r[2] - .03): add_box([ex, r[1], ex + .03, r[3]], 0.0, h, 'wood', room, block=False)
        else:
            for ey in (r[1], r[3] - .03): add_box([r[0], ey, r[2], ey + .03], 0.0, h, 'wood', room, block=False)
        add_box(r, h - .03, h, 'wood', room, block=False)                     # top
        if len(faces) == 1:   # back panel on the wall side
            sd = faces[0]; t = .02
            back = {'y0': [r[0], r[3] - t, r[2], r[3]], 'y1': [r[0], r[1], r[2], r[1] + t],
                    'x0': [r[2] - t, r[1], r[2], r[3]], 'x1': [r[0], r[1], r[0] + t, r[3]]}[sd]
            add_box(back, 0.08, h - .03, 'wood', room, block=False)
        else:
            mid = [r[0], (r[1] + r[3]) / 2 - .01, r[2], (r[1] + r[3]) / 2 + .01] if along_x else [(r[0] + r[2]) / 2 - .01, r[1], (r[0] + r[2]) / 2 + .01, r[3]]
            add_box(mid, 0.08, h - .03, 'wood', room, block=False)
        step = (h - .11) / levels
        spines = ('fabric', 'green', 'board', 'white', 'wood', 'fabric', 'dark')
        for i in range(levels):
            y0 = .08 + i * step
            add_box(r, y0, y0 + .025, 'wood', room, block=False)               # shelf board
            if not books: continue
            for sd in faces:
                depth = .2
                if along_x:
                    band = [r[1] + .03, r[1] + .03 + depth] if sd == 'y0' else [r[3] - .03 - depth, r[3] - .03]
                    L, a0, cut = r[2] - r[0] - .1, r[0] + .05, lambda a, b: [a, band[0], b, band[1]]
                else:
                    band = [r[0] + .03, r[0] + .03 + depth] if sd == 'x0' else [r[2] - .03 - depth, r[2] - .03]
                    L, a0, cut = r[3] - r[1] - .1, r[1] + .05, lambda a, b: [band[0], a, band[1], b]
                n = max(1, int(L / .45))
                for j in range(n):   # blocks of books with gaps and varied heights, one colour per block
                    a = a0 + j * L / n + .02; b = a0 + (j + 1) * L / n - .02
                    hh = step * (.55 + .3 * ((i * 7 + j * 3) % 5) / 4)
                    add_box(cut(a, b), y0 + .025, y0 + .025 + min(hh, step - .06), spines[(i * 3 + j) % len(spines)], room, block=False)

    def add_bookstore():
        """1F 書局 (user 2026-12-09: name 書局, automatic door, layout left to the model). Inside x -28.6..-17.4,
        y -10.1..-1.42; windows on the north and west walls, solid partition on the east, door at x -23.9..-22.2 south."""
        G = '書局'
        # tall wall bookcases on the solid east partition and the south wall west of the door
        add_shelf([-17.84, -9.50, -17.42, -4.10], 2.10, 5, ['x0'], G)
        add_shelf([-28.40, -1.86, -24.40, -1.44], 2.10, 5, ['y0'], G)
        # low bookcases under the windows (top below the 0.85 m sill), between the north pilasters
        add_shelf([-28.35, -10.08, -24.95, -9.62], 0.78, 2, ['y1'], G)
        add_shelf([-24.05, -10.08, -17.95, -9.62], 0.78, 2, ['y1'], G)
        add_shelf([-28.58, -8.90, -28.16, -2.50], 0.78, 2, ['x1'], G)
        # double-sided island bookcases (north-south) west of the door axis
        for ix in (-26.30, -24.40):
            for iy0, iy1 in ((-8.70, -6.50), (-5.50, -3.30)):
                add_shelf([ix - .30, iy0, ix + .30, iy1], 1.50, 4, ['x0', 'x1'], G)
        # new-book display tables (平台) east of the door axis: wood top, white base, stacks of books lying flat
        for ty0 in (-7.30, -5.20):
            t = [-21.90, ty0, -20.30, ty0 + .90]
            add_box([t[0] + .08, t[1] + .08, t[2] - .08, t[3] - .08], 0.0, 0.72, 'white', G, block=True)
            add_box(t, 0.72, 0.78, 'wood', G, block=True)
            for j, bx in enumerate((-21.75, -21.33, -20.91, -20.49)):
                for q, by in enumerate((ty0 + .12, ty0 + .48)):
                    add_box([bx, by, bx + .3, by + .3], 0.78, 0.78 + .05 + .04 * ((j + q) % 3), ('fabric', 'green', 'board', 'white')[(j + 2 * q) % 4], G, block=False)
        # stationery / magazine gondola between the tables and the east bookcases
        add_shelf([-19.45, -8.70, -18.95, -5.20], 1.20, 3, ['x0', 'x1'], G)
        # checkout counter by the door (staff side to the south), POS screen and a back counter on the south wall
        add_box([-21.40, -3.50, -18.60, -2.95], 0.0, 0.95, 'white', G, block=True)
        add_box([-21.45, -3.55, -18.55, -2.90], 0.95, 1.00, 'wood', G, block=False)
        add_box([-20.40, -3.20, -20.00, -3.00], 1.00, 1.32, 'screen', G, block=False)
        add_box([-19.60, -3.30, -19.20, -3.00], 1.00, 1.10, 'dark', G, block=False)        # register
        add_shelf([-21.40, -1.86, -18.10, -1.44], 1.80, 4, ['y0'], G)

    if k == '1':
        # 1F stalls (2026-12 sheet): 麵食部 / 早餐店 / 飲料店 behind their partitions, 自助餐 in the east bay.
        for bx0, bx1, room in ((-24.0, -21.42, '麵食部（西）'), (-21.0, -17.95, '麵食部（東）'), (-17.15, -14.45, '早餐店'), (-13.70, -11.30, '飲料店'), (11.5, 20.6, '自助餐'), (21.4, 24.6, '關東煮')):
            # user 2026-12-10: every stall but 自助餐 serves over a counter at its very front (the stall's open north edge on
            # the column line); everything behind it is the prep area. 自助餐 keeps its mid-depth serving line.
            fy = 6.75 if room == '自助餐' else 3.45
            gw = room == '關東煮'   # its east end sits behind the 24.5 column, so the vendors' gap is at the west partition
            cx0, cx1 = (bx0 + .9, bx1) if gw else (bx0, bx1 - .9)
            front_c = [cx0, fy, cx1, fy + .9]   # a 0.9 m gap at the partition end lets the vendors in behind
            if rect_clear(front_c, pad=.05, walls_only=True):   # behind the stall partitions: the door keep-out does not reach in here
                add_box(front_c, 0.0, 0.90, 'white', room, block=True)
                add_box(front_c, 0.90, 0.96, 'steel', room, block=False)
                add_box([cx0 + .2, fy + .02, cx1 - .2, fy + .08], 0.96, 1.32, 'glass', room, block=False)   # sneeze guard
                for px in (cx0 + .4, (cx0 + cx1) / 2, cx1 - .4):
                    add_box([px - .04, fy + .03, px + .04, fy + .11], 0.96, 2.45, 'steel', room, block=False)
                add_box([cx0 + .3, fy + .01, cx1 - .3, fy + .13], 2.15, 2.55, 'board', room, block=False)   # menu board
            if room != '自助餐':   # prep area: a stainless work table with a sink basin in the middle of the stall
                prep = [bx0 + .95, 6.30, bx1 - .25, 7.00] if gw else [bx0 + .25, 6.30, bx1 - .95, 7.00]   # 0.9 m aisle on the counter-gap side to reach the back counter
                if prep[2] - prep[0] > 1.0 and rect_clear(prep, pad=.05, walls_only=True):
                    add_box(prep, 0.0, 0.86, 'steel', room, block=True)
                    sx = prep[2] - .7 if gw else prep[0] + .1
                    add_box([sx, 6.40, sx + .6, 6.90], 0.80, 0.87, 'dark', room, block=False)   # sink basin
                    add_box([sx + .28, 6.60, sx + .32, 6.64], 0.87, 1.15, 'metal', room, block=False)  # faucet
            segs = [[bx0, bx1]]   # back counter, split around the south-wall pilasters
            for px in SOUTH_PILASTERS_1F:
                segs = [q for a, b in segs for q in ([[a, b]] if b <= px - .5 or a >= px + .5 else [[a, px - .5], [px + .5, b]]) if q[1] - q[0] > .8]
            for sx0, sx1 in segs:
                back_c = [sx0, 9.15, sx1, 9.85]
                if rect_clear(back_c, pad=.05, walls_only=True):
                    add_box(back_c, 0.0, 0.88, 'steel', room, block=True)
                    add_box([sx0 + .2, 9.55, sx1 - .2, 9.85], 1.55, 2.05, 'metal', room, block=False)
        add_bookstore()
        # 飲料店（東北） (user 2026-12-09): north-east corner stall behind the x 24.125 wall, open to the south. Front counter on the
        # seating-edge line with a 0.9 m gap at the east wall; back counter under the north window (kept below the 0.85 m sill).
        G = '飲料店（東北）'
        add_box([24.40, -3.05, 27.70, -2.30], 0.0, 0.90, 'white', G, block=True)
        add_box([24.40, -3.05, 27.70, -2.30], 0.90, 0.96, 'steel', G, block=False)
        add_box([24.60, -2.36, 27.50, -2.30], 0.96, 1.32, 'glass', G, block=False)
        add_box([24.40, -10.08, 28.55, -9.40], 0.0, 0.84, 'steel', G, block=True)
        add_box([28.00, -9.00, 28.55, -4.20], 0.0, 0.88, 'steel', G, block=True)            # side prep counter on the east wall
        add_box([24.30, -6.00, 24.34, -4.60], 1.20, 2.00, 'board', G, block=False)          # menu board on the partition
        for dy in (-8.70, -8.05, -7.40):                                                     # tea urns / dispensers on the prep counter
            add_box([28.08, dy, 28.50, dy + .50], 0.88, 1.45, 'steel', G, block=False)
            add_box([28.04, dy + .18, 28.08, dy + .32], 1.00, 1.08, 'dark', G, block=False)  # tap
        add_box([28.05, -6.60, 28.50, -5.60], 0.88, 1.30, 'white', G, block=False)          # sealing machine
        for dx in (25.0, 25.35, 25.70):                                                      # cup stacks on the front counter
            add_box([dx, -2.95, dx + .12, -2.83], 0.96, 1.22, 'white', G, block=False)
        # 關東煮 (user 2026-12-09): an oden cooker with a divided steaming tray on the front counter.
        add_box([22.50, 3.55, 24.00, 4.25], 0.96, 1.18, 'steel', '關東煮', block=False)
        for i in range(3):
            add_box([22.56 + i * .48, 3.61, 22.96 + i * .48, 4.19], 1.18, 1.20, 'dark', '關東煮', block=False)
        # 用餐座位 (user 2026-12-09): the 0.75 m squares on the sheet are the seating-area edge marks, not columns.
        # Tables stay inside the zones they close off with the walls (south edge y -2.14, inner edges x -/+3.9;
        # west zone ends at the 復文書局 wall) and are turned 90 degrees: long side north-south, chairs east/west.
        for zx0, zx1 in DINING_ZONES_1F:
            for cx, cy in dining_grid(zx0, DINING_ZONE_Y[0], zx1, DINING_ZONE_Y[1]):
                add_dining_set(cx, cy, w=1.7, d=0.85, room='1F 用餐座位', top_m='wood', rot=True)

    elif k == '2':
        # SR201 撞球室: ten pool tables, basketball machines, whack-a-mole and the 運動器材區 racks (floor-2F.pdf).
        for cx, cy in [(x, -8.15) for x in (9.58, 13.5, 17.05, 20.55, 23.92, 27.2)] + [(x, -4.53) for x in (17.08, 20.58, 23.83, 27.22)]:
            tr = [cx - .75, cy - 1.27, cx + .75, cy + 1.27]
            add_box(tr, 0.0, 0.70, 'wood', 'SR201 撞球室', block=True)
            add_box([tr[0] + .1, tr[1] + .1, tr[2] - .1, tr[3] - .1], 0.70, 0.80, 'green', 'SR201 撞球室', block=False)
            for a, b in (([tr[0], tr[1]], [tr[2], tr[1] + .1]), ([tr[0], tr[3] - .1], [tr[2], tr[3]]),
                         ([tr[0], tr[1]], [tr[0] + .1, tr[3]]), ([tr[2] - .1, tr[1]], [tr[2], tr[3]])):
                add_box([a[0], a[1], b[0], b[1]], 0.70, 0.84, 'wood', 'SR201 撞球室', block=False)   # cushions
        for y0, y1 in ((3.87, 5.08), (5.42, 6.63), (7.0, 8.25), (8.53, 9.75)):
            add_box([21.87, y0, 24.33, y1], 0.0, 0.95, 'dark', 'SR201 撞球室', block=True)             # 籃球機 lane
            add_box([24.08, y0 + .05, 24.33, y1 - .05], 0.95, 2.35, 'white', 'SR201 撞球室', block=False)  # backboard
            add_box([23.70, (y0 + y1) / 2 - .2, 24.08, (y0 + y1) / 2 + .2], 1.85, 1.90, 'metal', 'SR201 撞球室', block=False)  # hoop
        add_box([19.05, 8.53, 21.13, 9.67], 0.0, 0.90, 'board', 'SR201 撞球室', block=True)              # 打地鼠機
        add_box([19.15, 9.35, 21.03, 9.62], 0.90, 1.70, 'screen', 'SR201 撞球室', block=False)
        for i in range(4):
            x0 = 11.3 + i * .87
            add_box([x0, 3.6, x0 + .75, 5.2], 0.0, 1.30, 'steel', 'SR201 撞球室', block=True)              # 運動器材區
        for i in range(6):
            x0 = 11.3 + i * .9
            add_box([x0, 7.7, x0 + .78, 9.2], 0.0, 1.30, 'steel', 'SR201 撞球室', block=True)
        # 頂好影印店: copiers along the front wall and a service counter facing the door.
        for cx in (-4.6, -3.0, 3.0, 4.6):
            cr = [cx - .45, -17.15, cx + .45, -16.50]
            if rect_clear(cr, pad=.05):
                add_box(cr, 0.0, 1.05, 'white', '頂好影印店', block=True)
                add_box([cr[0] + .05, cr[1] + .05, cr[2] - .05, cr[3] - .3], 1.05, 1.20, 'dark', '頂好影印店', block=False)
        add_box([-2.6, -13.2, 2.6, -12.55], 0.0, 1.00, 'wood', '頂好影印店', block=True)
        add_box([-2.6, -13.2, 2.6, -12.55], 1.00, 1.05, 'white', '頂好影印店', block=False)

    elif k == '3':
        # user 2026-12-03: 3F = 健身房 (west of the toilet line) + 301 桌球區 (east-west ping-pong tables everywhere else).
        G = '健身房'
        # Treadmills facing the front windows, then exercise bikes.
        for cx in (-27.3, -26.0, -24.7, -23.4, -22.1, -20.8):
            r = [cx - .42, -9.70, cx + .42, -7.75]
            if not rect_clear(r, pad=.05): continue
            add_box([r[0], r[1] + .25, r[2], r[3]], 0.0, 0.22, 'dark', G)                                # belt deck
            add_box([r[0], r[1] + .25, r[0] + .06, r[3] - .3], 0.22, 0.32, 'metal', G, block=False)         # side rails
            add_box([r[2] - .06, r[1] + .25, r[2], r[3] - .3], 0.22, 0.32, 'metal', G, block=False)
            add_box([r[0] + .02, r[1] + .25, r[0] + .08, r[1] + .35], 0.0, 1.30, 'metal', G, block=False)   # uprights
            add_box([r[2] - .08, r[1] + .25, r[2] - .02, r[1] + .35], 0.0, 1.30, 'metal', G, block=False)
            add_box([r[0], r[1] + .10, r[2], r[1] + .40], 1.20, 1.42, 'screen', G, block=False)            # console
        for cx in (-18.6, -17.3, -16.0, -14.7, -13.4):
            r = [cx - .28, -9.60, cx + .28, -8.30]
            if not rect_clear(r, pad=.05): continue
            add_box([r[0], r[1], r[2], r[3]], 0.0, 0.10, 'dark', G)                                         # base
            add_box([cx - .05, r[1] + .25, cx + .05, r[1] + .40], 0.10, 1.05, 'metal', G, block=False)      # handlebar post
            add_box([r[0] + .04, r[1] + .12, r[2] - .04, r[1] + .32], 1.05, 1.12, 'dark', G, block=False)
            add_box([cx - .07, r[3] - .55, cx + .07, r[3] - .40], 0.10, 0.80, 'metal', G, block=False)      # seat post
            add_box([cx - .14, r[3] - .62, cx + .14, r[3] - .30], 0.80, 0.88, 'fabric', G, block=False)
            add_box([cx - .20, r[1] + .45, cx + .20, r[1] + .80], 0.25, 0.60, 'steel', G, block=False)     # flywheel
        # Dumbbell rack along the new partition, with a rubber-floored free-weight zone in front of it.
        add_box([-14.6, -7.0, -11.0, -1.0], 0.0, 0.02, 'dark', G, block=False)
        dr = [-11.65, -6.6, -11.0, -2.2]
        if rect_clear(dr, pad=.02, walls_only=True):
            add_box(dr, 0.0, 0.08, 'metal', G)
            for (y0, y1) in ((0.08, 0.12), (0.52, 0.56)):
                add_box(dr, y0 + .3, y1 + .3, 'metal', G, block=False)
            for i in range(10):
                yy = -6.4 + i * .42
                for z in (0.42, 0.86):
                    add_box([-11.55, yy - .09, -11.10, yy + .09], z, z + .14, 'dark', G, block=False)
        for (bx, by) in ((-13.4, -5.6), (-13.4, -3.0)):                                                 # flat benches
            add_box([bx - .6, by - .16, bx + .6, by + .16], 0.36, 0.46, 'fabric', G)
            add_box([bx - .5, by - .05, bx - .4, by + .05], 0.0, 0.36, 'metal', G, block=False)
            add_box([bx + .4, by - .05, bx + .5, by + .05], 0.0, 0.36, 'metal', G, block=False)
        # Two power racks with barbells and a bench inside.
        for cx in (-25.4, -21.2):
            cy = -3.6
            r = [cx - .7, cy - 1.0, cx + .7, cy + 1.0]
            add_box(r, 0.0, 0.03, 'dark', G, block=False)
            for px in (r[0], r[2] - .08):
                for py in (r[1], r[3] - .08):
                    add_box([px, py, px + .08, py + .08], 0.0, 2.15, 'steel', G)
            add_box([r[0], r[1], r[2], r[1] + .08], 2.07, 2.15, 'steel', G, block=False)
            add_box([r[0], r[3] - .08, r[2], r[3]], 2.07, 2.15, 'steel', G, block=False)
            add_box([cx - 1.1, r[1] + .2, cx + 1.1, r[1] + .25], 1.30, 1.35, 'metal', G, block=False)      # bar on hooks
            for sx in (-1.0, .9):
                add_box([cx + sx, r[1] + .02, cx + sx + .08, r[1] + .43], 1.12, 1.53, 'dark', G, block=False)  # plates
            add_box([cx - .16, cy - .6, cx + .16, cy + .6], 0.36, 0.46, 'fabric', G)
        # Plate tree and kettlebells beside the racks.
        add_box([-23.5, -1.2, -23.1, -0.8], 0.0, 1.30, 'metal', G)
        for i, z in enumerate((0.25, 0.65, 1.05)):
            add_box([-23.75, -1.25, -22.85, -0.75], z, z + .05, 'dark', G, block=False)
        for i in range(6):
            kx = -27.9 + i * .45
            add_box([kx - .14, -0.6, kx + .14, -0.32], 0.0, 0.30, 'dark', G)
        # Multi-station cable machine and leg press in the back bay (between 甲梯 and the toilets).
        cm = [-23.6, 7.6, -19.2, 9.7]
        if rect_clear(cm, pad=.02, walls_only=True):
            add_box([cm[0], cm[1], cm[2], cm[1] + .12], 0.0, 0.10, 'steel', G)
            for px in (cm[0], (cm[0] + cm[2]) / 2 - .06, cm[2] - .12):
                add_box([px, cm[3] - .5, px + .12, cm[3] - .38], 0.0, 2.10, 'steel', G)
            add_box([cm[0], cm[3] - .5, cm[2], cm[3] - .38], 1.98, 2.10, 'steel', G, block=False)
            add_box([cm[0] + .3, cm[3] - .45, cm[0] + .7, cm[3] - .1], 0.10, 1.10, 'dark', G)           # weight stacks
            add_box([cm[2] - .7, cm[3] - .45, cm[2] - .3, cm[3] - .1], 0.10, 1.10, 'dark', G)
            add_box([cm[0], cm[1], cm[2], cm[3]], 0.0, 0.02, 'dark', G, block=False)
            add_box([-22.0, 7.9, -20.8, 8.4], 0.40, 0.50, 'fabric', G)                                    # seat
        lp = [-16.2, 5.0, -14.4, 7.4]
        if rect_clear(lp, pad=.05):
            add_box([lp[0], lp[1], lp[2], lp[3]], 0.0, 0.12, 'steel', G)
            add_box([lp[0] + .45, lp[1] + .2, lp[2] - .45, lp[1] + 1.0], 0.30, 0.55, 'fabric', G, block=False)  # reclined seat
            add_box([lp[0] + .3, lp[3] - .7, lp[2] - .3, lp[3] - .55], 0.40, 1.10, 'metal', G, block=False)     # foot sled
            add_box([lp[0], lp[3] - .2, lp[0] + .1, lp[3]], 0.12, 1.40, 'steel', G, block=False)
            add_box([lp[2] - .1, lp[3] - .2, lp[2], lp[3]], 0.12, 1.40, 'steel', G, block=False)
        # Stretching mats and a mirror strip on the back wall of the bay.
        for mx in (-17.0, -15.6, -14.2, -12.8):
            add_box([mx - .3, 8.0, mx + .3, 9.75], 0.0, 0.02, 'fabric', G, block=False)
        add_box([-16.9, 9.80, -11.2, 9.84], 0.30, 2.00, 'glass', G, block=False)
        # 301 桌球區: ping-pong tables (2.74 x 1.525 m, 0.76 m high) laid north-south -- long side along the drawing's
        # front-back axis (user 2026-12-03) -- with room to play at each end.
        T_L, T_W = 2.74, 1.525
        def add_pingpong(cx, cy, end=1.1):
            play = [cx - T_W / 2 - .45, cy - T_L / 2 - end, cx + T_W / 2 + .45, cy + T_L / 2 + end]
            if not rect_clear(play, pad=.0): return False
            tr = [cx - T_W / 2, cy - T_L / 2, cx + T_W / 2, cy + T_L / 2]
            add_box(tr, 0.71, 0.76, 'fabric', '301 桌球區')
            add_box([cx - .012, tr[1], cx + .012, tr[3]], 0.76, 0.762, 'white', '301 桌球區', block=False)   # centre line
            for e in ((tr[0], tr[1], tr[2], tr[1] + .02), (tr[0], tr[3] - .02, tr[2], tr[3]),
                      (tr[0], tr[1], tr[0] + .02, tr[3]), (tr[2] - .02, tr[1], tr[2], tr[3])):
                add_box(list(e), 0.76, 0.762, 'white', '301 桌球區', block=False)
            add_box([tr[0] - .15, cy - .01, tr[2] + .15, cy + .01], 0.76, 0.9125, 'white', '301 桌球區', block=False)  # net
            for lx in (tr[0] + .2, tr[2] - .25):
                for ly in (tr[1] + .25, tr[3] - .3):
                    add_box([lx, ly, lx + .05, ly + .05], 0.0, 0.71, 'dark', '301 桌球區', block=False)
            return True
        for cy in (-7.0, -1.9):
            for i in range(11):
                add_pingpong(-8.6 + i * 3.4, cy)
        for i in range(5):
            add_pingpong(10.6 + i * 3.1, 6.7)
        for cx in (-1.6, 1.6):
            add_pingpong(cx, -12.4, end=.65)

    elif k == '4':
        # 4F East Open Activity Hall (411): ping-pong / recreation tables + study/activity tables
        for cx, cy in ((13.5, -6.0), (20.5, -6.0)):
            tr = [cx - 1.37, cy - 0.76, cx + 1.37, cy + 0.76]
            if rect_clear(tr, pad=.3):
                add_box(tr, 0.72, 0.76, 'green', '411 東側多功能大廳', block=True)
                add_box([tr[0] + .15, tr[1] + .1, tr[0] + .22, tr[3] - .1], 0.0, 0.72, 'metal', '411 東側多功能大廳', block=False)
                add_box([tr[2] - .22, tr[1] + .1, tr[2] - .15, tr[3] - .1], 0.0, 0.72, 'metal', '411 東側多功能大廳', block=False)
                add_box([cx - .02, tr[1], cx + .02, tr[3]], 0.76, 0.91, 'white', '411 東側多功能大廳', block=False)
        for cx in (13.5, 18.5, 23.5):
            for cy in (-1.0, 5.8, 8.4):
                add_dining_set(cx, cy, w=1.8, d=0.90, room='411 東側多功能大廳', top_m='wood')

    elif k == 'B':
        # B106 concrete water tank inside B113 (drawn 5.05 x 4.60 m in floor-B1.pdf, clear of B113 doorway)
        tk = [-22.80, 5.05, -18.55, 9.25]
        add_box(tk, 0.0, 2.20, 'trim', '水塔', block=True)
        # B102 central kitchen stainless prep islands (south & north of cold-storage boxes)
        for cx in (14.5, 18.5, 22.0):
            for cy in (-7.5, -5.2, 3.2, 6.2):
                pr = [cx - 1.1, cy - 0.55, cx + 1.1, cy + 0.55]
                if rect_clear(pr, pad=.1):
                    add_box(pr, 0.0, 0.88, 'steel', '伙房', block=True)

    return items, blocks


def window_plan(k, O, lab, spaces, skip):
    """Windows along indoor outline edges where a windowed space meets the exterior."""
    P = INDOOR_OUTLINE[k]; coords = list(P.exterior.coords); orient = 1 if P.exterior.is_ccw else -1
    if k == 'B':
        return []  # Underground basement has no exterior windows
    wins = []
    for (ax, ay), (bx, by) in zip(coords, coords[1:]):
        L = math.hypot(bx - ax, by - ay)
        if L < 1.8: continue
        tx, ty = (bx - ax) / L, (by - ay) / L; nx, ny = ty * orient, -tx * orient
        probe = []
        for t in np.arange(.35, L - .35, .15):
            q = [ax + tx * t - nx * .65, ay + ty * t - ny * .65]; px = to_px(q)
            i = int(lab[px[1], px[0]]) if 0 <= px[0] < W and 0 <= px[1] < H else 0
            probe.append((t, i))
        runs = []
        for t, i in probe:
            if runs and runs[-1][2] == i and abs(t - runs[-1][1] - .15) < 1e-5: runs[-1][1] = t
            else: runs.append([t, t, i])
        if k == '1':
            # 1F hall: 用餐座位 / 自助餐 are one open room whose labels meet at an arbitrary BFS front; a run that only
            # changes label (no wall cell between) is one stretch of facade, so the windows follow the pilaster bays.
            merged = []
            for r in runs:
                if (merged and r[2] and merged[-1][2] and abs(r[0] - merged[-1][1] - .15) < 1e-5
                        and spaces[r[2] - 1]['type'] == spaces[merged[-1][2] - 1]['type'] == 'corridor'):
                    merged[-1][1] = r[1]
                else: merged.append(list(r))
            runs = merged
        for t0, t1, i in runs:
            if not i: continue
            s = spaces[i - 1]
            if s['type'] not in WINDOWED: continue
            span = t1 - t0
            small = s['type'] in ('toilet', 'stair', 'storage')
            if span < (1.2 if small else 2.0): continue
            # Wide bright canteen/library windows matching CAD 480 cm / 160 cm bays
            n = max(1, int(round((span - .6) / (2.5 if small else 3.4))))
            pitch = span / n; width = min(1.0 if small else 2.4, pitch - .65)
            for j in range(n):
                c = t0 + pitch * (j + .5)
                a = [ax + tx * (c - width / 2), ay + ty * (c - width / 2)]
                b = [ax + tx * (c + width / 2), ay + ty * (c + width / 2)]
                mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
                if k == '1' and abs(nx) > .5 and mid[1] > .2: continue
                if any(Polygon(e).buffer(.75).contains(Point(mid)) for e in skip): continue
                sill, head = (1.6, 2.4) if s['type'] == 'toilet' else (.85, 2.65)
                wins.append({'a': [round(v, 3) for v in a], 'b': [round(v, 3) for v in b], 'normal': [round(nx, 4), round(ny, 4)], 'sill': sill, 'head': head})
    return wins


floors_out, stairs_by_floor = [], {}
import os, tempfile
scratch = Path(os.environ.get('SWALLOW_DEBUG_DIR', Path(tempfile.gettempdir()) / 'swallow_built'))
scratch.mkdir(parents=True, exist_ok=True)

for k in ORDER:
    Pk_in = INDOOR_OUTLINE[k]
    Pk_full = FLOOR_OUTLINE[k]
    O_in = poly_mask(Pk_in)
    O_full = poly_mask(Pk_full)
    er = max(1, int(round(WALL_BAND / CELL)))
    inner = cv2.erode(O_in, np.ones((2 * er + 1, 2 * er + 1), np.uint8))
    band = O_in & (1 - inner)

    solid = np.zeros((H, W), np.uint8)
    for er_r in ELEVATORS:
        solid |= rect_mask(er_r) & O_in

    # Load extracted vector walls strictly clipped to indoor outline
    vec_mask = np.zeros((H, W), np.uint8)
    for r in walls_vec_data[LABEL[k]]['walls']:
        a = to_px(r[:2]); b = to_px(r[2:])
        x0, x1 = max(0, min(a[0], b[0])), min(W - 1, max(a[0], b[0]))
        y0, y1 = max(0, min(a[1], b[1])), min(H - 1, max(a[1], b[1]))
        if x1 >= x0 and y1 >= y0:
            vec_mask[y0:y1 + 1, x0:x1 + 1] = 1
    walls = (vec_mask | band | solid) & O_in

    # Remove isolated text/label boxes & CAD callout artifacts (e.g. B101..B121 room-number frames, 4F notes box)
    n, cl, st, _ = cv2.connectedComponentsWithStats(walls, 8)
    for i in range(1, n):
        area = st[i, cv2.CC_STAT_AREA] * CELL * CELL
        span = max(st[i, cv2.CC_STAT_WIDTH], st[i, cv2.CC_STAT_HEIGHT]) * CELL
        comp = cl == i
        if not (band & comp).any() and not (solid & comp).any():
            # Drop floating room-tag boxes / leader text rectangles (< 3.5 m2 and < 3.5 m span)
            if area < 3.5 and span < 3.5:
                walls[comp] = 0

    # Clear stray dimension-line ticks just inside the stair/elevator header zone on 1F/2F/3F/4F
    if k in ('1', '2', '3', '4'):
        # Keep the open hall crystal clear of any dimension/text artifacts while preserving structural columns
        walls &= 1 - (rect_mask([-28.4, -9.9, 28.4, 2.55]) & (1 - band) & (1 - solid))
        # Clear front bay interior (2F/3F/4F) of any stray text/callout ticks
        if k == '2':
            walls &= 1 - (rect_mask([-5.9, -17.2, 5.9, -9.8]) & (1 - band))
        elif k in ('3', '4'):
            walls &= 1 - (rect_mask([-3.55, -14.5, 3.55, -9.8]) & (1 - band))
        # Clear south-side open hall bays (west of toilets & east of utility shaft) and toilet corridor approach
        walls &= 1 - (rect_mask([-24.6, 2.6, -11.0, 9.95]) & (1 - band) & (1 - solid))
        walls &= 1 - (rect_mask([8.6, 2.6, 24.6, 9.95]) & (1 - band) & (1 - solid))
        walls &= 1 - (rect_mask([-11.2, 2.2, -3.3, 2.84]) & (1 - band) & (1 - solid))
        # Clear elevator lobby (梯廳: x in [-0.70..+3.50], y in [2.5..10.0]) completely open to the hall!
        walls &= 1 - (rect_mask([-0.70, 2.4, 3.50, 9.95]) & (1 - band) & (1 - solid))
        # Clear 5 cm vector-wall overhang north of 乙梯 + utility shaft (keep flush at y=2.65)
        walls &= 1 - (rect_mask([3.30, 2.40, 8.75, 2.63]) & (1 - band) & (1 - solid))
        if k == '1':
            # Clear stray extracted south-wall fragment east of utility shaft (x 8.6..10.05)
            walls &= 1 - (rect_mask([8.60, 9.80, 10.05, 10.08]) & (1 - band) & (1 - solid))
        # Clear 儲藏室 (108/207/307/407) interior & doorway first, then add clean partition (CAD jambs y=7.83..8.69)
        walls &= 1 - (rect_mask([-3.25, 7.80, -0.60, 10.00]) & (1 - band) & (1 - solid))
        walls |= rect_mask([-3.30, 7.75, -0.75, 7.95])
        walls |= rect_mask([-3.30, 7.75, -3.10, 10.05])
        walls |= rect_mask([-0.95, 8.80, -0.75, 10.05])
        # Add freestanding structural columns along axis B in open halls (4F room doors align around -24.5 & -17.5)
        for col in HALL_COLS_B:
            cm = rect_mask(col) & O_in
            walls |= cm
            solid |= cm

    if k == '1':
        # Add 1F front colonnade columns & main entrance piers (outside MAIN_BOX, inside O_full!)
        for col in COLONNADE_COLS_1F + PORCH_PIERS_1F:
            walls |= rect_mask(col) & O_full

    if k == '4':
        # Build exact 4F west-half partitions & doors per floor-4F.pdf CAD door-leaf positions!
        # 1) North rooms corridor wall (y = -1.15..-0.95, x = -28.6..+3.55) with doorways:
        #    401 doors: [-28.50..-27.50] and [-18.67..-17.67]
        #    402 doors: [-17.46..-16.46] and [-4.62..-3.62]
        #    404 door:  [+2.40..+3.40]
        for x0, x1 in ((-27.50, -18.67), (-17.67, -17.46), (-16.46, -4.62), (-3.62, 2.40), (3.40, 3.55)):
            walls |= rect_mask([x0, -1.15, x1, -0.95])
        # Vertical dividers between 401 | 402 | 404 | 411:
        walls |= rect_mask([-17.65, -10.10, -17.45, -0.95])
        walls |= rect_mask([-3.65, -10.10, -3.45, -0.95])
        walls |= rect_mask([3.40, -10.10, 3.60, -0.95])
        # Partition between 404 and 404A (central front bay) along y=-10.20 with doorway [-3.09..-2.09]
        walls |= rect_mask([-3.85, -10.30, -3.09, -10.10])
        walls |= rect_mask([-2.09, -10.30, 3.85, -10.10])
        # 2) South-west rooms (408, 409, 410) along axis A–B (x = -24.7..-10.95, y = 2.85..10.05):
        #    North corridor wall at y = 2.85..3.05 with doorways aligned around -24.5 & -17.5 B-axis columns:
        #    408 door: [-24.15..-23.15]
        #    409 door: [-18.98..-17.98]
        #    410 doors: [-17.14..-16.14] and [-11.97..-10.97]
        for x0, x1 in ((-24.90, -24.15), (-23.15, -18.98), (-17.98, -17.14), (-16.14, -11.97), (-10.97, -10.90)):
            walls |= rect_mask([x0, 2.85, x1, 3.05])
        walls |= rect_mask([-21.10, 2.85, -20.90, 10.05])  # 408 | 409
        walls |= rect_mask([-17.60, 2.85, -17.40, 10.05])  # 409 | 410

    if k == 'B':
        # Clean B1 vector walls: ensure every room doorway per floor-B1.pdf is >= 1.25 m clear!
        # Remove B106 drawn double-line inner tank box & stray ticks inside B113 (replaced with clean 2.2 m tank prism)
        walls &= 1 - (rect_mask([-24.2, 3.4, -18.0, 9.7]) & (1 - band))
        # Ensure B1 elevator lobby B116 (x in [-0.70..+3.50], y in [2.4..7.8]) & B108 doorway are clean
        walls &= 1 - (rect_mask([-0.70, 2.2, 3.45, 7.65]) & (1 - band) & (1 - solid))
        # Ensure B108 (south of B116, [-0.70..+3.45, 7.75..10.05]) has clean north doorway into B116
        walls &= 1 - (rect_mask([0.5, 7.4, 2.2, 8.2]) & (1 - band) & (1 - solid))
        # Ensure B107 main corridor & every room doorway from B107 / B116 / B102 is wide open:
        for clr in [
            [-28.2, -0.8, -11.5, 2.6],     # B107 west corridor spine clear
            [-11.5, 0.2, 3.2, 2.7],        # B107 east corridor spine clear
            [-26.2, -2.0, -24.8, -0.4],    # B103 door
            [-23.8, -2.0, -22.2, -0.4],    # B104 door
            [-17.2, -2.0, -15.6, -0.4],    # B105 door
            [-11.4, -0.2, -9.6, 1.4],      # B101 west double door
            [1.4, -0.2, 3.2, 1.4],         # B101 east double door
            [-24.2, 2.4, -22.4, 3.8],      # B113 water tank room door
            [-16.8, 2.4, -15.0, 3.8],      # B118 mechanical room door
            [3.1, -0.2, 4.4, 2.6],         # B121 door from B116/corridor
            [8.6, 2.4, 11.4, 6.6],         # B116 -> passage south of B121 -> B102!
            [9.8, 5.2, 11.6, 7.2],         # B102 west door
            [24.0, -7.8, 25.4, -6.0],      # B102 -> B119 door
            [24.0, 0.6, 25.4, 2.4],        # B102 -> B111 door
            [24.0, 4.4, 25.4, 6.2],        # B102 -> B110 door
            [25.2, -6.4, 27.6, -4.6],      # B119 -> B111 door
        ]:
            walls &= 1 - (rect_mask(clr) & (1 - band) & (1 - solid))
        # Ensure B116 connects around north of 乙梯 / east of utility shaft to B102 (through [7.0..10.5, 0.5..2.8])!
        walls &= 1 - (rect_mask([2.8, 0.5, 11.2, 2.75]) & (1 - band) & (1 - solid))

    # 2026-12 sheets (floor-B1/1F/2F.pdf): most room partitions are drawn as single lines, which the paired-line
    # wall extraction cannot see; they are measured on the sheets (local metres) and laid in here.
    part_mask = np.zeros((H, W), np.uint8)
    for r in PARTITIONS.get(k, []):
        pm = rect_mask(r) & O_in
        walls |= pm
        part_mask |= pm
    if k == 'B':
        # 伙房 / 洗菜洗碗區 and the east service strip were re-planned: drop the old freezer rooms and room-tag boxes first.
        for clr in ([11.05, -9.95, 24.80, 9.95], [25.05, -9.95, 28.55, 9.95]):
            walls &= 1 - (rect_mask(clr) & (1 - band) & (1 - solid))
        for r in PARTITIONS['B-east']:
            walls |= rect_mask(r) & O_in

    # Build real walkable toilet partitions & 3D fixtures!
    toilet_items, toilet_blocks = add_toilet_core(k, walls, band, solid)
    elev_items, elev_blocks = add_elevator_doors_and_dispenser(k)

    # Stacked stair cores on this floor
    active_stairs = {sid: cfg for sid, cfg in STAIR_ALL.items() if k in cfg['floors']}
    stairs = []
    if k != ORDER[-1]:
        next_k = ORDER[ORDER.index(k) + 1]
        for sid, cfg in active_stairs.items():
            if next_k not in cfg['floors']: continue
            rect = cfg['rect']
            treads, hole, run, land, divider = stair_layout(rect, cfg['entrance'])
            stairs.append({'id': sid, 'rect': rect, 'entrance': cfg['entrance'], 'treads': treads, 'hole': hole, 'divider': divider, 'run': round(run, 3), 'landing': round(land, 3)})

    halls = {sid: cfg['rect'] for sid, cfg in active_stairs.items()}
    door_leaves = list(DOOR_LEAVES.get(k, []))
    fire_doors = []
    door_list = []
    lintel_mask = np.zeros((H, W), np.uint8)
    if k == '1':
        # Header above the 1F elevator lobby north double door (x=0.32..2.08, y=2.65..2.85)
        lintel_mask |= rect_mask([0.32, 2.65, 2.08, 2.85]) & (1 - walls)
    elif k in ('2', '3', '4'):
        # Header above the 2F–4F elevator lobby north dual double doors (x=-0.62..3.10, y=2.65..2.85)
        lintel_mask |= rect_mask([-0.75, 2.65, 3.15, 2.85]) & (1 - walls)
    stair_door_mask = np.zeros((H, W), np.uint8)
    stair_ring_mask = np.zeros((H, W), np.uint8)
    for sid, (x0, y0, x1, y1) in halls.items():
        inside = rect_mask([x0, y0, x1, y1])
        ring = rect_mask([x0 - .2, y0 - .2, x1 + .2, y1 + .2]) & (1 - inside) & O_in
        walls[inside > 0] = 0
        walls |= ring
        side, pos, width = active_stairs[sid].get('doorByFloor', {}).get(k, active_stairs[sid]['door'])
        if side in ('x0', 'x1'):
            xx = x0 - .2 if side == 'x0' else x1
            c = y0 + (y1 - y0) * pos
            c = min(max(c, y0 + width / 2 + .05), y1 - width / 2 - .05)
            r = [xx - .05, c - width / 2, xx + .25, c + width / 2]
            d_line = [world([xx + .1, c - width / 2]), world([xx + .1, c + width / 2])]
            out_n = [-1, 0] if side == 'x0' else [1, 0]
        else:
            yy = y0 - .2 if side == 'y0' else y1
            c = x0 + (x1 - x0) * pos
            c = min(max(c, x0 + width / 2 + .05), x1 - width / 2 - .05)
            r = [c - width / 2, yy - .05, c + width / 2, yy + .25]
            d_line = [world([c - width / 2, yy + .1]), world([c + width / 2, yy + .1])]
            out_n = [0, -1] if side == 'y0' else [0, 1]
        d_sel = rect_mask(r) & walls & (1 - band)
        walls &= 1 - d_sel
        stair_ring_mask |= rect_mask([x0 - .2, y0 - .2, x1 + .2, y1 + .35]) & (1 - inside) & O_in & (1 - d_sel)
        lintel_mask |= d_sel
        stair_door_mask |= d_sel
        ap = {'x0': [r[0] - 1.3, r[1] - .2, r[0], r[3] + .2], 'x1': [r[2], r[1] - .2, r[2] + 1.3, r[3] + .2],
              'y0': [r[0] - .2, r[1] - 1.3, r[2] + .2, r[1]], 'y1': [r[0] - .2, r[3], r[2] + .2, r[3] + 1.3]}[side]
        walls &= 1 - (rect_mask(ap) & (1 - band) & (1 - ring) & (1 - solid) & (1 - part_mask))
        door_list.append({'name': sid, 'label': sid, 'kind': 'stair', 'to': 'corridor', 'line': d_line, 'frame': [.2, 0], 'out': out_n})
        if k in CLOSED_STAIRS.get(sid, ()):
            # the flights still reach the landing behind the closed door
            fire_doors.append([xx + .07, c - width / 2, xx + .13, c + width / 2] if side in ('x0', 'x1') else [c - width / 2, yy + .07, c + width / 2, yy + .13])
    stairs_by_floor[k] = stairs

    # Exterior entrances (1F main front, back, west, east doors)
    exits = []
    for ex_cfg in MANUAL_EXITS.get(k, []):
        a0, a1 = ex_cfg['line']
        horiz = abs(a1[1] - a0[1]) < abs(a1[0] - a0[0]); p = [(a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2]
        r = [min(a0[0], a1[0]) - (0 if horiz else .50), min(a0[1], a1[1]) - (.50 if horiz else 0),
             max(a0[0], a1[0]) + (0 if horiz else .50), max(a0[1], a1[1]) + (.50 if horiz else 0)]
        sel = rect_mask(r) & (band | (walls & (1 - part_mask))); probe = None
        ex, ey = a1[0] - a0[0], a1[1] - a0[1]; el = math.hypot(ex, ey); nx, ny = -ey / el, ex / el
        for sgn in (1, -1):
            q = [p[0] + sgn * nx * .9, p[1] + sgn * ny * .9]
            if not Pk_in.contains(Point(q)): probe = q; break
        if probe is None: probe = [p[0] + nx * .9, p[1] + ny * .9]
        exits.append({
            'manual': True, 'forceOpen': bool(ex_cfg.get('forceOpen', False)),
            'rect': rects(sel), 'line': [world(a0), world(a1)],
            'outside': world(probe), 'inside': world([2 * p[0] - probe[0], 2 * p[1] - probe[1]])
        })
        inx, iny = -nx, -ny
        if not Pk_in.contains(Point(p[0] + inx * .9, p[1] + iny * .9)): inx, iny = nx, ny
        quad = Polygon([(a0[0] - ex / el * .15, a0[1] - ey / el * .15), (a1[0] + ex / el * .15, a1[1] + ey / el * .15),
                        (a1[0] + ex / el * .15 + inx * 1.4, a1[1] + ey / el * .15 + iny * 1.4),
                        (a0[0] - ex / el * .15 + inx * 1.4, a0[1] - ey / el * .15 + iny * 1.4)])
        walls &= 1 - (poly_mask(quad) & (1 - solid) & (1 - stair_ring_mask) & (1 - part_mask))

    walls_final = walls.copy()
    for e in exits:
        for r in e['rect']: walls_final &= 1 - rect_mask(r)

    # Detect REAL doorway openings from walls_final FIRST so we can temporarily seal doorways during room-label BFS!
    # A real doorway sits IN a wall line: at least one flank must be the end of a wall that runs
    # along the gap (short extent across it).  Inside a narrow room (<= 2.65 m) both "flanks" are
    # the room's side walls, which run across the gap; such runs are not doorways (this used to
    # turn the 1.85 m accessible toilet and the 2.1 m deep toilet vestibules into fake doors).
    FLANK_MAX = int(round(.6 / CELL))

    def cross_extent(y_i, x_i, horiz):
        # length (cells) of the contiguous wall through the flank cell, measured across the gap line
        if not (0 <= y_i < H and 0 <= x_i < W):
            return 0
        cand = [y_i + o for o in range(-4, 5) if 0 <= y_i + o < H and walls_final[y_i + o, x_i]] if horiz else \
               [x_i + o for o in range(-4, 5) if 0 <= x_i + o < W and walls_final[y_i, x_i + o]]
        if not cand:
            return 0
        c0 = min(cand, key=lambda v: abs(v - (y_i if horiz else x_i)))
        n = 1
        if horiz:
            a = c0 - 1
            while a >= 0 and walls_final[a, x_i]: n += 1; a -= 1
            a = c0 + 1
            while a < H and walls_final[a, x_i]: n += 1; a += 1
        else:
            a = c0 - 1
            while a >= 0 and walls_final[y_i, a]: n += 1; a -= 1
            a = c0 + 1
            while a < W and walls_final[y_i, a]: n += 1; a += 1
        return n

    def in_wall_line(y_i, s, e, horiz):
        if horiz:
            ext = [cross_extent(y_i, s - 1, True), cross_extent(y_i, e + 1, True)]
        else:
            ext = [cross_extent(s - 1, y_i, False), cross_extent(e + 1, y_i, False)]
        return any(0 < v <= FLANK_MAX for v in ext)

    h_gap_mask = np.zeros((H, W), np.uint8)
    w_flank_h = cv2.dilate(walls_final, np.ones((9, 1), np.uint8))
    for y_i in range(2, H - 2):
        row = walls_final[y_i]; rf = w_flank_h[y_i]
        tr = np.flatnonzero(rf[:-1] != rf[1:])
        for a, b in zip(tr, tr[1:]):
            if rf[a] and not rf[a + 1] and rf[b + 1]:
                s_x, e_x = a + 1, b; gap_w = (e_x - s_x + 1) * CELL
                if 0.65 <= gap_w <= 2.65 and row[s_x:e_x + 1].sum() == 0 and (row[max(0, s_x - 8):s_x].sum() >= 2 or row[e_x + 1:min(W, e_x + 9)].sum() >= 2) and in_wall_line(y_i, s_x, e_x, True):
                    h_gap_mask[y_i, s_x:e_x + 1] = 1

    v_gap_mask = np.zeros((H, W), np.uint8)
    w_flank_v = cv2.dilate(walls_final, np.ones((1, 9), np.uint8))
    for x_i in range(2, W - 2):
        col = walls_final[:, x_i]; cf = w_flank_v[:, x_i]
        tr = np.flatnonzero(cf[:-1] != cf[1:])
        for a, b in zip(tr, tr[1:]):
            if cf[a] and not cf[a + 1] and cf[b + 1]:
                s_y, e_y = a + 1, b; gap_h = (e_y - s_y + 1) * CELL
                if 0.65 <= gap_h <= 2.65 and col[s_y:e_y + 1].sum() == 0 and (col[max(0, s_y - 8):s_y].sum() >= 2 or col[e_y + 1:min(H, e_y + 9)].sum() >= 2) and in_wall_line(x_i, s_y, e_y, False):
                    v_gap_mask[s_y:e_y + 1, x_i] = 1

    # Multi-source BFS space labeling with doorways temporarily sealed so room labels stay strictly inside each room!
    spaces = [{'name': nm, 'num': num, 'type': tp, 'anchor': anc} for nm, num, tp, anc in SPACES_DEF[k]]
    door_seal = (h_gap_mask > 0) | (v_gap_mask > 0) | (stair_door_mask > 0)
    free_sealed = (inner > 0) & (walls_final == 0) & (~door_seal)
    free_mask = (inner > 0) & (walls_final == 0)
    lab = np.zeros((H, W), np.int32)
    q_bfs = deque()
    for i, sp in enumerate(spaces, 1):
        ax, ay = to_px(sp['anchor'])
        seeded = False
        for rad in range(0, 18):
            for dy in range(-rad, rad + 1):
                for dx in range(-rad, rad + 1):
                    qx, qy = ax + dx, ay + dy
                    if 0 <= qx < W and 0 <= qy < H and free_sealed[qy, qx] and lab[qy, qx] == 0:
                        lab[qy, qx] = i; q_bfs.append((qx, qy, i)); seeded = True; break
                if seeded: break
            if seeded: break
    # Pass 1: flood inside sealed rooms (never crosses doorways!)
    while q_bfs:
        cx_i, cy_i, sid_i = q_bfs.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx_i, ny_i = cx_i + dx, cy_i + dy
            if 0 <= nx_i < W and 0 <= ny_i < H and free_sealed[ny_i, nx_i] and lab[ny_i, nx_i] == 0:
                lab[ny_i, nx_i] = sid_i
                q_bfs.append((nx_i, ny_i, sid_i))
    # Pass 2: fill any unlabelled doorway pixels from their adjacent rooms
    for py_i, px_i in np.argwhere((lab > 0) & free_mask):
        q_bfs.append((int(px_i), int(py_i), int(lab[py_i, px_i])))
    while q_bfs:
        cx_i, cy_i, sid_i = q_bfs.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx_i, ny_i = cx_i + dx, cy_i + dy
            if 0 <= nx_i < W and 0 <= ny_i < H and free_mask[ny_i, nx_i] and lab[ny_i, nx_i] == 0:
                lab[ny_i, nx_i] = sid_i
                q_bfs.append((nx_i, ny_i, sid_i))

    stair_boxes = [box(r[0] - .25, r[1] - .25, r[2] + .25, r[3] + .25) for r in halls.values()]
    exit_lines = [LineString(e['line']) for e in exits]

    def process_gap_mask(gmask, horiz):
        n_c, cl_c, _, _ = cv2.connectedComponentsWithStats(gmask, 8)
        for i in range(1, n_c):
            ys, xs = np.nonzero(cl_c == i)
            w_m = (xs.max() - xs.min() + 1) * CELL; h_m = (ys.max() - ys.min() + 1) * CELL
            length = w_m if horiz else h_m; thick = h_m if horiz else w_m
            if not (0.65 <= length <= 2.65 and 0.05 <= thick <= 0.75): continue
            cx = ox + (xs.min() + xs.max()) / 2 * CELL; cy = oy + (ys.min() + ys.max()) / 2 * CELL
            if any(sb.contains(Point(cx, cy)) for sb in stair_boxes): continue
            if any(el.distance(Point(world([cx, cy]))) < 1.1 for el in exit_lines): continue
            # A real doorway cannot have a solid wall running right across its centreline (e.g. a pilaster bay in front of a partition)
            xm_i, ym_i = int(round((xs.min() + xs.max()) / 2)), int(round((ys.min() + ys.max()) / 2))
            if horiz:
                if walls_final[max(0, ys.min() - 10):ys.min(), xm_i].any() or walls_final[ys.max() + 1:min(H, ys.max() + 11), xm_i].any():
                    continue
            else:
                if walls_final[ym_i, max(0, xs.min() - 10):xs.min()].any() or walls_final[ym_i, xs.max() + 1:min(W, xs.max() + 11)].any():
                    continue
            def sp_at(dx_m, dy_m):
                qx = min(W - 1, max(0, int(round((cx + dx_m - ox) / CELL))))
                qy = min(H - 1, max(0, int(round((cy + dy_m - oy) / CELL))))
                idx = int(lab[qy, qx])
                return spaces[idx - 1] if idx > 0 else None
            if horiz:
                s_neg, s_pos = sp_at(0, -.85), sp_at(0, .85)
                if not s_neg or not s_pos or s_neg is s_pos: s_neg, s_pos = sp_at(0, -1.3), sp_at(0, 1.3)
            else:
                s_neg, s_pos = sp_at(-.85, 0), sp_at(.85, 0)
                if not s_neg or not s_pos or s_neg is s_pos: s_neg, s_pos = sp_at(-1.3, 0), sp_at(1.3, 0)
            if not s_neg or not s_pos or s_neg is s_pos: continue
            if s_neg['type'] == 'stair' or s_pos['type'] == 'stair': continue
            if s_pos['type'] in OPEN_TO and s_neg['type'] not in OPEN_TO:
                room, target, out_n = s_neg, 'corridor', ([0, 1] if horiz else [1, 0])
            elif s_neg['type'] in OPEN_TO and s_pos['type'] not in OPEN_TO:
                room, target, out_n = s_pos, 'corridor', ([0, -1] if horiz else [-1, 0])
            elif s_neg['type'] not in OPEN_TO and s_pos['type'] not in OPEN_TO:
                room = s_neg if s_neg['type'] in ('service', 'storage', 'equipment') else s_pos
                out_n = ([0, 1] if horiz else [1, 0]) if room is s_neg else ([0, -1] if horiz else [-1, 0])
                target = 'room'
            else:
                continue
            if horiz:
                a_pt, b_pt = [ox + xs.min() * CELL, cy], [ox + xs.max() * CELL, cy]
                yl = [y_i for y_i in range(ys.min(), ys.max() + 1) if xs.min() > 0 and walls_final[y_i, xs.min() - 1]]
                yr = [y_i for y_i in range(ys.min(), ys.max() + 1) if xs.max() + 1 < W and walls_final[y_i, xs.max() + 1]]
                y_flank = min([s for s in (yl, yr) if s], key=len, default=[])
                if y_flank:
                    lr = [a_pt[0], oy + min(y_flank) * CELL, b_pt[0], oy + max(y_flank) * CELL]
                    thick = (max(y_flank) - min(y_flank) + 1) * CELL
                else:
                    lr = [a_pt[0], cy - max(.09, thick / 2), b_pt[0], cy + max(.09, thick / 2)]
            else:
                a_pt, b_pt = [cx, oy + ys.min() * CELL], [cx, oy + ys.max() * CELL]
                xt = [x_i for x_i in range(xs.min(), xs.max() + 1) if ys.min() > 0 and walls_final[ys.min() - 1, x_i]]
                xb = [x_i for x_i in range(xs.min(), xs.max() + 1) if ys.max() + 1 < H and walls_final[ys.max() + 1, x_i]]
                x_flank = min([s for s in (xt, xb) if s], key=len, default=[])
                if x_flank:
                    lr = [ox + min(x_flank) * CELL, a_pt[1], ox + max(x_flank) * CELL, b_pt[1]]
                    thick = (max(x_flank) - min(x_flank) + 1) * CELL
                else:
                    lr = [cx - max(.09, thick / 2), a_pt[1], cx + max(.09, thick / 2), b_pt[1]]
            # Parallel gap runs in a double wall line describe the same doorway: keep only one.
            mid = Point(world([(a_pt[0] + b_pt[0]) / 2, (a_pt[1] + b_pt[1]) / 2]))
            if any(dd['label'] == room['name'] and LineString(dd['line']).distance(mid) < .45 for dd in door_list):
                continue
            lintel_mask[:] |= rect_mask(lr) & (1 - walls_final) & inner
            label_num = str(room['num']) if room.get('num') is not None else room['name']
            door_list.append({
                'name': label_num, 'label': room['name'], 'kind': room['type'], 'to': target,
                'line': [world(a_pt), world(b_pt)], 'frame': [round(max(.16, thick), 3), 0], 'out': out_n
            })

    process_gap_mask(h_gap_mask, True)
    process_gap_mask(v_gap_mask, False)

    # Cut windows along indoor exterior perimeter
    exit_polys = [[[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]] for e in exits for r in e['rect']]
    wins = window_plan(k, O_in, lab, spaces, exit_polys)
    sills, heads, glass = [], [], []
    for w in wins:
        a, b = w['a'], w['b']; r = [min(a[0], b[0]), min(a[1], b[1]), max(a[0], b[0]), max(a[1], b[1])]
        r = [r[0] - (.35 if abs(w['normal'][0]) > .5 else 0), r[1] - (.35 if abs(w['normal'][1]) > .5 else 0),
             r[2] + (.35 if abs(w['normal'][0]) > .5 else 0), r[3] + (.35 if abs(w['normal'][1]) > .5 else 0)]
        cut = rect_mask(r) & band & walls_final
        if cut.sum() < 8: continue
        walls_final &= 1 - cut; rr = rects(cut)
        sills += [dict(rect=q, top=w['sill']) for q in rr]
        heads += [dict(rect=q, bottom=w['head']) for q in rr]
        glass.append({'a': a, 'b': b, 'normal': w['normal'], 'sill': w['sill'], 'head': w['head']})

    # 2F side balcony 1.1 m outer parapets (strictly on 2F floor surface via low=True)
    if k == '2':
        sills += [
            {'rect': [-28.80, -14.70, -6.20, -14.48], 'top': 1.10, 'low': True},
            {'rect': [-28.80, -14.70, -28.58, -10.30], 'top': 1.10, 'low': True},
            {'rect': [6.20, -14.70, 28.80, -14.48], 'top': 1.10, 'low': True},
            {'rect': [28.58, -14.70, 28.80, -10.30], 'top': 1.10, 'low': True},
        ]

    # Build 1.4 m keepout mask around doors, exits, stair halls, toilets & elevators before placing furniture
    keep = np.zeros((H, W), np.uint8)
    for dr in door_list:
        a, b = to_drawing(dr['line'][0]), to_drawing(dr['line'][1])
        keep |= rect_mask([min(a[0], b[0]) - .2, min(a[1], b[1]) - .2, max(a[0], b[0]) + .2, max(a[1], b[1]) + .2])
    corr_mask = np.zeros((H, W), np.uint8)
    for idx, sp in enumerate(spaces):
        if sp['type'] in OPEN_TO: corr_mask |= (lab == (idx + 1)).astype(np.uint8)
    keep |= (cv2.dilate(corr_mask, np.ones((5, 5), np.uint8)) & (lab > 0) & (1 - corr_mask) & (1 - walls_final)).astype(np.uint8)
    for e in exits:
        for r in e['rect']: keep |= rect_mask(r)
    for hr in halls.values(): keep |= rect_mask(hr)
    # Keep elevator lobby & toilet entrances completely clear
    keep |= rect_mask([-11.2, 1.5, 8.8, 10.2])
    rad_px = int(round(1.4 / CELL))
    keep = cv2.dilate(keep, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * rad_px + 1, 2 * rad_px + 1)))

    # Automatic room furniture from scripts/furnish.py (for named closed rooms on B1 & 4F)
    spaces_with_mask = [{**sp, 'kind': FURNISH_KIND.get(sp['name']), 'mask': (lab == (idx + 1)).astype(np.uint8)} for idx, sp in enumerate(spaces) if sp['type'] not in ('toilet', 'stair', 'corridor')]
    auto_items, auto_blocks = furnish_floor(spaces_with_mask, walls_final, keep, O_in, H, W, CELL, ox, oy, CELL)

    # Custom cafeteria / library / hall / kitchen furniture
    hall_items, hall_blocks = add_canteen_and_hall_furniture(k, keep, walls_final)

    furniture = toilet_items + elev_items + auto_items + hall_items
    fblocks = toilet_blocks + elev_blocks + auto_blocks + hall_blocks

    floors_out.append({
        'key': k, 'label': LABEL[k], 'level': LEVEL[k], 'outline': ring_coords(Pk_full),
        'wallOutline': ring_coords(Pk_in),
        'walls': rects(walls_final.astype(np.uint8)),
        'lintels': rects(lintel_mask.astype(np.uint8)),
        'sills': sills, 'heads': heads, 'windows': glass,
        'doors': door_list, 'exits': exits, 'stairs': stairs, 'doorLeaves': [[round(v, 3) for v in r] for r in door_leaves], 'fireDoors': [[round(v, 3) for v in r] for r in fire_doors],
        'furniture': furniture, 'furnitureBlocks': fblocks, 'autoDoors': AUTO_DOORS.get(k, []), 'swingDoors': SWING_DOORS.get(k, {}).get('doors', []), 'doorPosts': SWING_DOORS.get(k, {}).get('posts', []),
        'spaces': [{'name': s['name'], 'num': s.get('num'), 'type': s['type'], 'anchor': world(s['anchor'])} for s in spaces]
    })

    # Render quick built-plan inspection PNG to scratch/
    vis = np.full((H, W, 3), 248, np.uint8)
    vis[O_full > 0] = (238, 236, 228)
    vis[O_in > 0] = (245, 243, 236)
    vis[walls_final > 0] = (40, 40, 200)
    for it in furniture:
        a_p = to_px(it['r'][:2]); b_p = to_px(it['r'][2:])
        cv2.rectangle(vis, tuple(a_p), tuple(b_p), (70, 145, 85), -1)
    for st in stairs:
        a_p = to_px(st['rect'][:2]); b_p = to_px(st['rect'][2:])
        cv2.rectangle(vis, tuple(a_p), tuple(b_p), (200, 140, 40), 2)
    for sp in spaces:
        ap = to_px(sp['anchor'])
        cv2.circle(vis, tuple(ap), 4, (200, 30, 180), -1)
    cv2.imwrite(str(scratch / f'swallow-built-{LABEL[k]}.png'), vis)

# Slabs (with stair holes punched for incoming stairs from floor below) and T-bar ceilings
for i, fl in enumerate(floors_out):
    slab = FLOOR_OUTLINE[fl['key']]
    if i > 0:
        for st in stairs_by_floor[ORDER[i - 1]]:
            slab = slab.difference(box(*st['hole']))
    slab = slab.buffer(0); parts = [slab] if slab.geom_type == 'Polygon' else list(slab.geoms)
    fl['slab'] = [[ring_coords(p), *[[[round(x, 3), round(y, 3)] for x, y in h.coords][:-1] for h in p.interiors]] for p in parts if p.area > .5]
    fl['slabTriangles'] = [[world(q) for q in list(t.exterior.coords)[:-1]] for p in parts for t in constrained_delaunay_triangles(p).geoms if t.area > 1e-6]
    # T-bar ceiling covers indoor rooms (plus 1F covered colonnade) excluding outgoing stair holes
    ceil = INDOOR_OUTLINE[fl['key']]
    if fl['key'] == '1':
        ceil = unary_union([ceil, COLONNADE_1F]).buffer(0)
    for st in fl['stairs']:
        ceil = ceil.difference(box(*st['hole']))
    fl['ceilingTriangles'] = tris(ceil.buffer(0))

# Exposed roofs where lower floors project past upper floors (e.g. 2F side balconies & 2F front bay wings under 3F)
exposed = []
for a, b in zip(ORDER, ORDER[1:]):
    if a == 'B': continue
    if a == '1': continue  # 1F colonnade is covered by 2F balcony slab; back apron is open outdoor ground
    R = INDOOR_OUTLINE[a].difference(INDOOR_OUTLINE[b]).buffer(0)
    if R.area > 1:
        exposed.append({'level': LEVEL[b], 'triangles': tris(R)})

top = INDOOR_OUTLINE[ORDER[-1]]

# ---- Sunken loading yard (卸貨區) and its ramp, floor-B1.pdf 2026-12 (user 2026-12: "做下沉卸貨區+斜坡", shutter closed) ----
# The yard floor is at B1 (-4.0 m) under a concrete roof deck flush with the ground (user 2026-12-03: the yard has a
# ceiling; floor-1F.pdf draws it dashed below the grade); a 6 m wide ramp climbs north from the rolling shutter (drawn at
# y -15.44..-14.93) to grade.  The drawing ends the ramp at y -27.66, but in the game road 381735518 (OSM position,
# unchanged) already covers the ramp's north-east corner, so the ramp top follows that road edge there.  The road
# edge (where the 7 m road ends) and its walk height (= the restaurant-quarter platform, 0.0 m here) were measured
# from the live road network: edge y = -27.62 + 1.595 * (x - 33.5) for x > 33.48.  Heights are relative to the
# building base (restaurant-quarter platform); the terrain there is flat at the base.
YARD = [29.03, -14.93, 38.33, -3.38]
RAMP_X = [29.03, 30.03, 31.03, 32.03, 33.03, 33.48, 34.25, 35.03]
RAMP_Y0, RAMP_TOP, RAMP_N = -15.44, -27.66, 16
def ramp_top_y(x): return max(RAMP_TOP, -27.62 + 1.595 * (x - 33.5))
def ramp_point(x, t): return [x, RAMP_Y0 + (ramp_top_y(x) - RAMP_Y0) * t, -FLOOR_H + FLOOR_H * t]
site_walk = []
for x0, x1 in zip(RAMP_X, RAMP_X[1:]):
    for i in range(RAMP_N):
        a, b = ramp_point(x0, i / RAMP_N), ramp_point(x1, i / RAMP_N)
        c, d = ramp_point(x1, (i + 1) / RAMP_N), ramp_point(x0, (i + 1) / RAMP_N)
        site_walk += [[a, b, c], [a, c, d]]
for t in tris(box(28.80, YARD[1], YARD[2], YARD[3])):
    site_walk.append([to_drawing(q) + [-FLOOR_H] for q in t])
site_walk += [[[29.03, -14.93, -FLOOR_H], [35.03, -14.93, -FLOOR_H], [35.03, RAMP_Y0, -FLOOR_H]], [[29.03, -14.93, -FLOOR_H], [35.03, RAMP_Y0, -FLOOR_H], [29.03, RAMP_Y0, -FLOOR_H]]]
site_walk = [[[round(v, 3) for v in q] for q in t] for t in site_walk]
PARAPET, FOOT = 1.0, -FLOOR_H - .25
site_boxes = []
def wall_box(r, y0=FOOT, y1=PARAPET):
    site_boxes.append({'r': r, 'y': [y0, y1], 'm': 'outer', 'block': True})
    site_boxes.append({'r': [r[0] - .03, r[1] - .03, r[2] + .03, r[3] + .03], 'y': [y1, y1 + .06], 'm': 'trim'})
wall_box([28.73, RAMP_TOP, 29.03, -10.30])                  # ramp / yard west retaining wall (colonnade side)
wall_box([35.03, -24.70, 35.33, -14.93])                    # ramp east retaining wall, stops at the road edge
wall_box([35.03, -15.20, 38.58, -14.93], FOOT, 0.0)         # yard north (under the roof deck)
wall_box([38.33, -15.20, 38.58, -3.12], FOOT, 0.0)          # yard east
wall_box([28.80, -3.38, 38.58, -3.12], FOOT, 0.0)           # yard south
wall_box([29.03, -15.40, 35.03, -14.93], -.75)              # beam + parapet over the shutter (edge of the deck above the ramp)
# Roof deck over the yard: 0.3 m concrete slab, top 2 cm above the ground so the ground reads as continuous; lights below.
site_boxes.append({'r': [28.80, -14.93, 38.33, -3.38], 'y': [-.30, .02], 'm': 'trim'})
for lx in (31.5, 35.8):
    for ly in (-11.5, -6.8):
        site_boxes.append({'r': [lx - .6, ly - .06, lx + .6, ly + .06], 'y': [-.36, -.30], 'm': 'lamp'})
# Rolling shutter (鐵捲門), closed: steel curtain with slat grooves and guide rails.
site_boxes.append({'r': [29.03, -15.30, 35.03, -15.08], 'y': [-FLOOR_H, -.75], 'm': 'steel', 'block': True})
for k in range(1, 13):
    h = -FLOOR_H + k * .25
    site_boxes.append({'r': [29.10, -15.33, 34.96, -15.30], 'y': [round(h - .012, 3), round(h + .012, 3)], 'm': 'dark'})
for x0 in (29.03, 34.91):
    site_boxes.append({'r': [x0, -15.40, x0 + .12, -14.98], 'y': [-FLOOR_H, -.75], 'm': 'metal'})
site_boxes.append({'r': [29.10, -15.42, 34.96, -15.30], 'y': [-FLOOR_H, -FLOOR_H + .06], 'm': 'dark'})   # bottom bar
site_boxes = [{**b, 'r': [round(v, 3) for v in b['r']], 'y': [round(v, 3) for v in b['y']]} for b in site_boxes]
# 2F back balcony (陽台, 7.15 m wide behind 207): built for its looks, no door and not walkable (user 2026-12).
for r, y0, y1, m in (([-3.575, 10.30, 3.575, 11.90], FLOOR_H - SLAB, FLOOR_H, 'outer'),
                     ([-3.575, 11.70, 3.575, 11.90], FLOOR_H, FLOOR_H + 1.10, 'outer'),
                     ([-3.575, 10.30, -3.375, 11.90], FLOOR_H, FLOOR_H + 1.10, 'outer'),
                     ([3.375, 10.30, 3.575, 11.90], FLOOR_H, FLOOR_H + 1.10, 'outer'),
                     ([-3.60, 11.68, 3.60, 11.92], FLOOR_H + 1.10, FLOOR_H + 1.16, 'trim')):
    site_boxes.append({'r': r, 'y': [y0, y1], 'm': m})
# Terrain is cut over the yard and ramp (convex pieces, outer wall faces).
cut_polys = [box(28.73, -15.40, 38.58, -3.12), Polygon([(28.73, -15.40), (35.33, -15.40), (35.33, -24.70), (33.48, -27.66), (28.73, -27.66)])]
site_cuts = [[world(q) for q in list(t.exterior.coords)[:-1]] for P in cut_polys for t in constrained_delaunay_triangles(P).geoms if t.area > 1e-4]

out = {
    'version': 2, 'building': 381732645, 'key': 'swallow', 'signText': '歸燕食巢',
    'palette': {'outer': '#b2b1a7', 'trim': '#c5c4ba'},
    'sign': {
        'a': world([-4.2, -17.70]), 'b': world([4.2, -17.70]),
        'outside': world([0.0, -18.70]), 'level': 3.35, 'width': 5.2
    },
    'floorHeight': FLOOR_H, 'slab': SLAB, 'transform': T,
    'finish': {'wall': '#f0ece0', 'skirting': '#2c2d30', 'skirtingHeight': .1, 'tile': .6, 'ceilingHeight': 3.35, 'ceilingPanel': .6},
    'outline': ring_coords(unary_union(list(FLOOR_OUTLINE.values()))),
    'towerOutline': ring_coords(TOWER),
    'exposedRoofs': exposed,
    'source': {
        'walls': 'buildings/swallow-restaurant/walls.json',
        'basis': '歸燕食巢 B1～4F 向量 CAD 平面圖（source/floor-{B1,1F,2F,3F,4F}.pdf）抽牆、三座疊放樓梯（甲／乙／丙梯）、男女與行動不便者廁所隔間及衛浴器具、雙電梯廳與飲水機、1F前側拱廊門廊與餐檯餐桌、2F前棟交誼廳與陽台、3F圖書館書架閱覽桌、4F研討教室／會議室／社團辦公室／東側大廳。',
        'scope': 'B1～4F 全棟可步行室內。'
    },
    'floors': floors_out,
    'roofTriangles': tris(top),
    'roofLevel': LEVEL[ORDER[-1]] + FLOOR_H,
    'site': {'groundOutline': [world(q) for q in list(MAIN_BOX.exterior.coords)[:-1]],
             'walk': site_walk, 'boxes': site_boxes, 'cuts': site_cuts}
}

(root / 'buildings/swallow-restaurant/interior.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
print('Swallow interior:', ', '.join(
    f"{f['label']}(walls={len(f['walls'])}, doors={len(f['doors'])}, wins={len(f['windows'])}, exits={len(f['exits'])}, stairs={len(f['stairs'])}, furn={len(f['furniture'])})"
    for f in floors_out
))

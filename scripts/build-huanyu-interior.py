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

# Clean orthogonal exterior outlines in Zhili drawing metres, matched directly to extracted PDF walls.
OUTLINE = {
    '1': unary_union([
        box(-46.20, -21.00, 6.44, -1.20),    # Main spine (103,105,107,108, 玄關, 106,109,110, corridor)
        box(-24.65, -22.25, -15.10, -17.50), # 1F west 玄關 / 平台 recess
        box(6.20, -18.45, 9.95, -11.15),     # 北梯 + 儲藏室
        box(9.50, -16.25, 16.50, -10.80),    # 北側男廁 / 女廁
        box(6.20, -11.30, 15.20, -7.80),     # 北側走廊（含北側女廁前廳）
        box(-1.10, -8.15, 13.55, 14.95),     # 101 視聽階梯教室 + 102 控制／放映室
        box(-3.45, 9.40, -0.90, 14.95),      # 101 南側出口梯間
        box(-32.25, -1.50, -24.40, 1.50),    # 109 玻璃加工器材室東側突出
        box(-49.40, -17.95, -46.00, -11.00), # 西南梯
        box(-56.30, -14.45, -49.10, -10.95), # 南側男廁
        box(-59.10, -11.30, -45.90, -8.00),  # 南側廁所中廊／平台（銜接主走廊）
        box(-56.30, -8.25, -49.10, -4.85),   # 南側女廁
        box(-59.10, -5.05, -49.05, 19.45),   # 南翼西側 (111, 112, 儲藏室, 東南梯)
        box(-49.25, -8.25, -45.90, 19.45),   # 南翼走廊 + 南側貨梯 + 115
        box(-46.10, -1.50, -31.50, 15.85),   # 113 玻璃加工器材室
        box(-46.10, 15.65, -38.45, 22.95),   # 114 水處理室
        box(-51.85, 19.25, -45.90, 22.95),   # 南側平台
    ]).buffer(0),
    '2': unary_union([
        box(-46.20, -21.00, -31.50, -11.00), # 207 普通化學實驗
        box(-31.70, -18.20, -28.05, -11.00), # 206 副室
        box(-11.75, -18.20, -8.05, -11.00),  # 202 副室
        box(-8.20, -21.00, 6.44, -11.00),    # 201 物理化學實驗室
        box(-46.20, -15.55, 6.44, -1.15),    # 2F 中央大廳 + 主走廊 + 203–205, 208–210
        box(6.20, -18.30, 9.95, -11.15),     # 北梯
        box(9.50, -16.25, 16.50, -10.80),    # 北側男廁 / 女廁
        box(6.20, -11.30, 15.20, -7.65),     # 北側走廊（含北側女廁前廳、通接未來廣場）
        box(-49.40, -17.95, -46.00, -11.00), # 西南梯
        box(-56.30, -14.45, -49.10, -10.95), # 南側男廁
        box(-56.30, -8.25, -49.10, -4.85),   # 南側女廁
        box(-52.80, -11.30, -45.90, -4.85),  # 南側廁所前廳與走廊
        box(-59.10, -5.05, -49.05, 15.90),   # 211 有機實驗室 + 213 副室
        box(-56.45, 15.70, -49.05, 19.45),   # 東南梯
        box(-49.25, -8.25, -45.90, 19.45),   # 南翼走廊 + 南側貨梯
        box(-46.10, -1.85, -42.50, 1.55),    # 216 儲藏室
        box(-46.10, 5.10, -38.65, 9.00),     # 214 副室
        box(-46.10, 8.65, -31.50, 15.90),    # 215 分析實驗室（中段）
        box(-46.10, 15.70, -38.45, 22.95),   # 215 分析實驗室（南段）
    ]).buffer(0),
    '3': unary_union([
        box(-46.20, -18.25, -24.40, -11.00), # 304, 305, 306 小型教室
        box(-24.60, -15.65, -15.10, -11.00), # 交誼空間
        box(-15.35, -18.25, 6.44, -11.00),   # 301 系閱覽資料室
        box(-46.20, -11.30, 6.44, -1.15),    # 主走廊 + 302, 303, 307, 308
        box(-8.20, -1.35, 6.44, 1.55),       # 302 / 303 東側突出
        box(6.20, -18.45, 9.95, -11.15),     # 北梯
        box(9.50, -16.25, 16.50, -10.80),    # 北側男廁 / 女廁
        box(6.20, -11.30, 15.20, -7.80),     # 北側走廊（含北側女廁前廳）
        box(-49.40, -17.95, -46.00, -11.00), # 西南梯
        box(-56.30, -14.45, -49.10, -10.95), # 南側男廁
        box(-56.30, -8.25, -49.10, -4.85),   # 南側女廁
        box(-52.80, -11.30, -45.90, -4.85),  # 南側廁所前廳與走廊
        box(-59.10, -5.05, -49.05, 15.90),   # 309, 310 原子吸收光譜儀 + 311 樣品儀室
        box(-56.45, 15.70, -49.05, 19.45),   # 東南梯
        box(-49.25, -8.25, -45.90, 19.45),   # 南翼走廊 + 南側貨梯
        box(-46.10, -1.50, -31.50, 1.55),    # 308 教材教法實驗室南側 + 314 儲藏室
        box(-46.10, 1.35, -38.45, 15.90),    # 312 有機分析實驗室
        box(-46.10, 15.70, -36.40, 22.95),   # 313 元素分析
    ]).buffer(0),
}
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
DECK_WEST_2F = box(-28.25, -21.00, -11.55, -15.35)
DECK_EAST_2F = unary_union([
    box(-38.90, -1.35, 13.55, 2.10),     # East 陽台 along 209–203 (exact floor-2.pdf balcony)
    box(-1.50, -7.85, 13.55, 16.00),     # North-east 接未來廣場 over 1F 101 (clipped strictly against EXISTING_UPPER)
    box(-46.10, -1.35, -31.50, 9.00),    # South-middle terrace between 209/210/216 and 214/215
    box(-49.25, 19.25, -45.90, 22.95),   # South-wing south 陽台
]).difference(EXISTING_UPPER).difference(OUTLINE['2']).buffer(0)
DECK_2F = unary_union([DECK_WEST_2F, DECK_EAST_2F]).buffer(0)

# Four stacked stair cores (identical rects across 1F–3F, verified from PDF vector walls).
STAIR = {
    '北梯':   {'rect': [6.45, -17.95, 9.50, -12.35],   'entrance': 'y1', 'door': ('y1', .5, 1.4)},
    '中梯':   {'rect': [-24.40, -6.90, -20.95, -1.55], 'entrance': 'y0', 'door': ('y0', .5, 1.5)},
    '西南梯': {'rect': [-49.20, -17.90, -46.20, -12.15], 'entrance': 'y1', 'door': ('y1', .5, 1.4)},
    '東南梯': {'rect': [-56.25, 15.95, -49.55, 19.00],  'entrance': 'x1', 'door': ('x1', .5, 1.4)},
}
# Solid elevator shafts (stacked across 1F–3F)
ELEVATORS = [
    [-17.45, -6.85, -15.20, -2.75],  # 中央電梯 (2 shafts)
    [-45.95, -4.60, -42.70, -1.85],  # 南側貨梯 (1 shaft)
]

# Exterior entrances (drawing coords [a0, a1], forceOpen for plaza/T-plaza level connections).
MANUAL_EXITS = {
    '1': [
        {'line': [[-22.2, -22.15], [-19.2, -22.15]], 'forceOpen': False},                # West 玄關 (S06 hill side, auto-glazed if ground > 1F)
        {'line': [[-20.85, -1.25], [-18.70, -1.25]], 'forceOpen': True},                 # East central 平台 -> Lower Plaza
        {'line': [[-3.30, 14.90], [-1.30, 14.90]], 'forceOpen': True},                   # 101 south-east exit -> Lower Plaza
        {'line': [[-48.60, 19.35], [-46.40, 19.35]], 'forceOpen': True},                 # South-wing 平台 -> Lower Plaza
    ],
    '2': [
        {'line': [[-21.79, -15.45], [-17.95, -15.45]], 'forceOpen': True},               # West main entrance (exact 4-door PDF span) <- 露台 <- huanyuAccess T-plaza
        {'line': [[-20.85, -1.20], [-18.60, -1.20]], 'forceOpen': True},                 # East central passage -> 陽台 -> Upper Plaza
        {'line': [[6.50, -7.75], [12.80, -7.75]], 'forceOpen': True, 'header': False},   # North-east corridor -> 接未來廣場 -> Upper Plaza
        {'line': [[-45.95, 2.00], [-45.95, 4.00]], 'forceOpen': True},                   # South-wing corridor double-door -> 2F middle terrace (between 216 & 214)
        {'line': [[-48.60, 19.35], [-46.40, 19.35]], 'forceOpen': True},                 # South-wing south 陽台
    ],
    '3': [],
}

# Room & space definitions per floor: (name, num, type, anchor_drawing_xy)
# Used for automatic doorway labeling, corridor-facing plaques, windows, and BFS reachability tests.
SPACES_DEF = {
    '1': [
        ('走廊', None, 'corridor', [-20.0, -9.7]),
        ('南翼走廊', None, 'corridor', [-47.6, 5.0]),
        ('玄關', None, 'corridor', [-20.0, -14.5]),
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
        ('北側男廁', None, 'toilet', [11.0, -13.5]),
        ('北側女廁', None, 'toilet', [14.5, -13.5]),
        ('南側男廁', None, 'toilet', [-53.0, -12.8]),
        ('南側女廁', None, 'toilet', [-53.0, -6.8]),
        ('北梯', None, 'stair', [8.0, -12.8]),
        ('中梯', None, 'stair', [-22.6, -6.4]),
        ('西南梯', None, 'stair', [-47.7, -12.6]),
        ('東南梯', None, 'stair', [-50.1, 17.5]),
    ],
    '2': [
        ('走廊', None, 'corridor', [-20.0, -9.7]),
        ('南翼走廊', None, 'corridor', [-47.6, 5.0]),
        ('201 物理化學實驗室', '201', 'classroom', [4.2, -12.5]),
        ('202 副室', '202', 'office', [-10.0, -14.5]),
        ('203 系學會室', '203', 'office', [2.5, -4.5]),
        ('204 小型教室', '204', 'classroom', [-4.8, -4.5]),
        ('205 小型教室', '205', 'classroom', [-11.8, -4.5]),
        ('206 副室', '206', 'office', [-30.0, -14.5]),
        ('207 普通化學實驗', '207', 'classroom', [-39.0, -16.0]),
        ('208 小型教室', '208', 'classroom', [-28.5, -4.5]),
        ('209 小型教室', '209', 'classroom', [-35.5, -4.5]),
        ('210 瓦斯存放室', '210', 'service', [-40.8, -4.5]),
        ('211 有機實驗室', '211', 'classroom', [-54.0, 5.0]),
        ('213 副室', '213', 'office', [-54.0, 13.5]),
        ('214 副室', '214', 'office', [-42.5, 7.0]),
        ('215 分析實驗室', '215', 'classroom', [-40.0, 14.0]),
        ('216 儲藏室', '216', 'service', [-44.3, -0.3]),
        ('北側男廁', None, 'toilet', [11.0, -13.5]),
        ('北側女廁', None, 'toilet', [14.5, -13.5]),
        ('南側男廁', None, 'toilet', [-53.0, -12.8]),
        ('南側女廁', None, 'toilet', [-53.0, -6.8]),
        ('北梯', None, 'stair', [8.0, -12.8]),
        ('中梯', None, 'stair', [-22.6, -6.4]),
        ('西南梯', None, 'stair', [-47.7, -12.6]),
        ('東南梯', None, 'stair', [-50.1, 17.5]),
    ],
    '3': [
        ('走廊', None, 'corridor', [-20.0, -9.7]),
        ('南翼走廊', None, 'corridor', [-47.6, 5.0]),
        ('交誼空間', None, 'corridor', [-20.0, -13.5]),
        ('301 系閱覽資料室', '301', 'library', [-4.0, -14.5]),
        ('302 系主任辦公室', '302', 'office', [2.5, -4.5]),
        ('303 系辦公室', '303', 'office', [-8.5, -4.5]),
        ('304 小型教室', '304', 'classroom', [-28.5, -14.5]),
        ('305 小型教室', '305', 'classroom', [-35.5, -14.5]),
        ('306 小型教室', '306', 'classroom', [-42.5, -14.5]),
        ('307 小型教室', '307', 'classroom', [-28.5, -4.5]),
        ('308 教材教法實驗室', '308', 'classroom', [-37.0, -4.5]),
        ('309 原子吸收光譜儀', '309', 'classroom', [-54.0, -1.0]),
        ('310 原子吸收光譜儀', '310', 'classroom', [-54.0, 6.0]),
        ('311 樣品儀室', '311', 'classroom', [-54.0, 13.0]),
        ('312 有機分析實驗室', '312', 'classroom', [-42.5, 9.0]),
        ('313 元素分析', '313', 'classroom', [-41.5, 19.5]),
        ('314 儲藏室', '314', 'service', [-44.3, -0.3]),
        ('北側男廁', None, 'toilet', [11.0, -13.5]),
        ('北側女廁', None, 'toilet', [14.5, -13.5]),
        ('南側男廁', None, 'toilet', [-53.0, -12.8]),
        ('南側女廁', None, 'toilet', [-53.0, -6.8]),
        ('北梯', None, 'stair', [8.0, -12.8]),
        ('中梯', None, 'stair', [-22.6, -6.4]),
        ('西南梯', None, 'stair', [-47.7, -12.6]),
        ('東南梯', None, 'stair', [-50.1, 17.5]),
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


def stair_layout(rect, entrance):
    x0, y0, x1, y1 = rect; along_x = entrance in ('x0', 'x1')
    L = (x1 - x0) if along_x else (y1 - y0); Wd = (y1 - y0) if along_x else (x1 - x0)
    per = 11; h = FLOOR_H / (2 * per)
    land = max(.9, min(1.35, (L - per * .25) / 2)); run = (L - 2 * land) / per
    def r(a0, a1, b0, b1):
        if along_x:
            ax = (x0 + a0, x0 + a1) if entrance == 'x0' else (x1 - a1, x1 - a0); return [ax[0], y0 + b0, ax[1], y0 + b1]
        ay = (y0 + a0, y0 + a1) if entrance == 'y0' else (y1 - a1, y1 - a0); return [x0 + b0, ay[0], x0 + b1, ay[1]]
    treads = [{'rect': r(land + i * run, land + (i + 1) * run, 0, Wd / 2), 'height': round((i + 1) * h, 4), 'flight': 0} for i in range(per)]
    treads.append({'rect': r(L - land, L, 0, Wd), 'height': round(per * h, 4), 'flight': -1})
    treads += [{'rect': r(L - land - (i + 1) * run, L - land - i * run, Wd / 2, Wd), 'height': round((per + 1 + i) * h, 4), 'flight': 1} for i in range(per)]
    return treads, r(land, L, 0, Wd), run, land, r(land, L - land, Wd / 2 - .06, Wd / 2 + .06)


def window_plan(k, O, lab, spaces, skip):
    """Windows along outline edges where a windowed room meets the facade (drawing metres)."""
    P = OUTLINE[k]; coords = list(P.exterior.coords); orient = 1 if P.exterior.is_ccw else -1
    wins = []
    for (ax, ay), (bx, by) in zip(coords, coords[1:]):
        L = math.hypot(bx - ax, by - ay)
        if L < 1.8: continue
        tx, ty = (bx - ax) / L, (by - ay) / L; nx, ny = ty * orient, -tx * orient
        probe = []
        for t in np.arange(.3, L - .3, .15):
            q = [ax + tx * t - nx * .65, ay + ty * t - ny * .65]; px = to_px(q)
            i = int(lab[px[1], px[0]]) if 0 <= px[0] < W and 0 <= px[1] < H else 0
            probe.append((t, i))
        runs = []
        for t, i in probe:
            if runs and runs[-1][2] == i and abs(t - runs[-1][1] - .15) < 1e-5: runs[-1][1] = t
            else: runs.append([t, t, i])
        for t0, t1, i in runs:
            if not i: continue
            s = spaces[i - 1]
            if s['type'] not in WINDOWED: continue
            span = t1 - t0
            small = s['type'] in ('toilet', 'stair')
            if span < (1.2 if small else 2.0): continue
            n = max(1, int(round((span - .6) / (2.4 if small else 3.2))))
            pitch = span / n; width = min(.9 if small else 2.0, pitch - .7)
            for j in range(n):
                c = t0 + pitch * (j + .5)
                a = [ax + tx * (c - width / 2), ay + ty * (c - width / 2)]
                b = [ax + tx * (c + width / 2), ay + ty * (c + width / 2)]
                mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
                if any(Polygon(e).buffer(.7).contains(Point(mid)) for e in skip): continue
                sill, head = (1.5, 2.3) if s['type'] == 'toilet' else (.9, 2.4)
                wins.append({'a': [round(v, 3) for v in a], 'b': [round(v, 3) for v in b], 'normal': [round(nx, 4), round(ny, 4)], 'sill': sill, 'head': head})
    return wins


floors_out, stairs_by_floor, facade = [], {}, {}
lab_3f, spaces_3f = None, None

for k in ALL_FLOORS:
    Pk = OUTLINE[k]; O = poly_mask(Pk)
    er = max(1, int(round(WALL_BAND / CELL)))
    inner = cv2.erode(O, np.ones((2 * er + 1, 2 * er + 1), np.uint8)); band = O & (1 - inner)

    if k not in ORDER:
        facade[LABEL[k]] = window_plan(k, O, lab_3f, spaces_3f, [])
        continue

    solid = np.zeros((H, W), np.uint8)
    for er_r in ELEVATORS:
        solid |= rect_mask(er_r) & O

    # Build walls directly from PDF vector extraction (walls.json) + exterior band + elevator shafts
    vec_mask = np.zeros((H, W), np.uint8)
    for r in walls_vec_data[LABEL[k]]['walls']:
        a = to_px(r[:2]); b = to_px(r[2:])
        x0, x1 = max(0, min(a[0], b[0])), min(W - 1, max(a[0], b[0]))
        y0, y1 = max(0, min(a[1], b[1])), min(H - 1, max(a[1], b[1]))
        if x1 >= x0 and y1 >= y0:
            vec_mask[y0:y1 + 1, x0:x1 + 1] = 1
    walls = (vec_mask | band | solid) & O

    # Drop tiny isolated noise islands (Chinese text strokes / fixture ticks) not touching exterior band or elevators
    n, cl, st, _ = cv2.connectedComponentsWithStats(walls, 8)
    for i in range(1, n):
        area = st[i, cv2.CC_STAT_AREA] * CELL * CELL
        span = max(st[i, cv2.CC_STAT_WIDTH], st[i, cv2.CC_STAT_HEIGHT]) * CELL
        comp = cl == i
        if area < 0.70 and span < 1.35 and not (band & comp).any() and not (solid & comp).any():
            walls[comp] = 0

    # Clean toilet stall dividers inside male/female toilets so toilets are walkable rooms (consistent with Gauss)
    for tr in [
        [10.0, -15.8, 16.0, -11.3],     # North male/female toilets
        [-55.8, -14.0, -49.5, -11.4],   # South male toilet
        [-55.8, -7.8, -49.5, -5.2],     # South female toilet
    ]:
        # Keep only outer partition walls (within 0.35m of toilet border) and clear internal stall ticks
        # Keep center dividing wall between north male/female toilet (x≈12.6..13.2)
        m_t = rect_mask(tr) & (1 - band) & (1 - solid)
        if tr[0] > 0:
            m_t &= 1 - rect_mask([12.4, -16.0, 13.3, -11.2])
        walls &= 1 - m_t

    # Ensure toilet entry doorways have >= 1.2 m clear passage from corridor
    for clr in [
        [10.2, -11.8, 11.7, -10.5],     # North male toilet entry from north corridor
        [12.9, -11.8, 14.8, -8.6],      # North female toilet entry from north corridor
        [-52.4, -11.8, -50.2, -10.3],   # South male toilet entry from south toilet vestibule
        [-52.4, -8.8, -50.2, -7.2],     # South female toilet entry from south toilet vestibule
        [-52.4, -11.5, -46.2, -8.4],    # Corridor -> south toilet vestibule & SW stair approach
    ]:
        walls &= 1 - (rect_mask(clr) & (1 - band) & (1 - solid))

    # Floor-specific cleanups & PDF double-line partition walls missed by repeating_lines filter (2026-12-04):
    if k == '1':
        # Restore 102 控制／放映室 east wall (y=-0.95..-0.82) and 105/107 solid walls flanking 玄關 from floor-1.pdf
        for ew in [
            [3.10, -0.95, 5.48, -0.82],
            [6.91, -0.95, 9.45, -0.82],
            [-15.05, -20.50, -14.80, -18.30],   # 105 south wall facing 玄關
            [-24.95, -20.50, -24.70, -18.30],   # 107 north wall facing 玄關
        ]:
            walls |= rect_mask(ew) & O
        # Clear 1F 玄關 interior glass/door line at y=-17.95 (actual exit is on exterior wall)
        walls &= 1 - (rect_mask([-24.2, -18.5, -15.5, -17.3]) & (1 - band))
        # Clear 1F 102 控制／放映室 & 101 視聽階梯教室 corridor double-doors
        walls &= 1 - (rect_mask([0.5, -6.2, 2.8, -4.0]) & (1 - band))
        walls &= 1 - (rect_mask([10.5, -6.2, 12.6, -4.0]) & (1 - band))
        walls &= 1 - (rect_mask([8.38, -5.05, 9.35, -4.65]) & (1 - band))  # 102 north door
        walls &= 1 - (rect_mask([5.48, -1.10, 6.91, -0.65]) & (1 - band))  # 102 -> 101 east opening
        # Clear 115 儲藏室 door to south corridor & 114 水處理室 door to south corridor
        walls &= 1 - (rect_mask([-46.4, -1.2, -45.2, 0.2]) & (1 - band))
        walls &= 1 - (rect_mask([-46.4, 16.5, -45.2, 18.2]) & (1 - band))
    elif k == '2':
        # Restore 202 副室, 206 副室, 211/213 副室, and 210 west wall from floor-2.pdf (exact PDF double-line coords)
        for ew in [
            [-11.60, -18.22, -11.47, -11.21],   # 202 south wall
            [-8.07, -18.09, -7.94, -11.64],     # 202 / 201 dividing wall
            [-11.42, -11.33, -9.85, -11.21],    # 202 corridor wall (door at x=-9.85..-8.07)
            [-31.79, -18.09, -31.67, -11.64],   # 206 / 207 dividing wall
            [-28.26, -18.22, -28.14, -11.21],   # 206 north wall
            [-29.94, -11.33, -28.37, -11.21],   # 206 corridor wall (door at x=-31.67..-29.94)
            [-59.05, 11.98, -49.22, 12.11],     # 211 / 213 dividing wall
            [-56.10, 12.80, -55.98, 15.74],     # 213 west wall (balcony recess)
            [-49.22, 13.30, -49.09, 15.74],     # 213 corridor wall (door at y=12.11..13.30)
            [-42.75, -7.60, -42.50, -4.60],     # 210 south/west solid wall
        ]:
            walls |= rect_mask(ew) & O
        # Clear 2F 210 瓦斯存放室 & 216 儲藏室 & 214 副室 & 213 副室 doorways to corridor
        walls &= 1 - (rect_mask([-46.4, -1.2, -45.2, 0.2]) & (1 - band))   # 216 door
        walls &= 1 - (rect_mask([-46.4, 5.6, -45.2, 7.6]) & (1 - band))    # 214 door
        walls &= 1 - (rect_mask([-49.35, 12.15, -48.95, 13.28]) & (1 - band))  # 213 door
        walls &= 1 - (rect_mask([-42.0, -8.5, -40.2, -7.4]) & (1 - band))  # 210 door
        # Clear 2F north-east corridor opening onto 接未來廣場 (east of 203)
        walls &= 1 - (rect_mask([6.6, -8.2, 13.4, -7.2]) & (1 - solid))
    elif k == '3':
        # Clear 3F 314 儲藏室 & 313 元素分析 & 302 系主任辦公室 doorways
        walls &= 1 - (rect_mask([-46.4, -1.2, -45.2, 0.2]) & (1 - band))   # 314 door
        walls &= 1 - (rect_mask([-46.4, 16.5, -45.2, 18.2]) & (1 - band))  # 313 door
        walls &= 1 - (rect_mask([0.5, -8.5, 2.5, -7.4]) & (1 - band))      # 302 door
        walls &= 1 - (rect_mask([-49.6, 12.2, -48.6, 14.0]) & (1 - band))  # 311 door

    # Stacked stair cores: identical rect on every floor, clean 0.2m wall, one corridor door, 1.3m clear approach.
    prev = stairs_by_floor.get(ORDER[ORDER.index(k) - 1], []) if k != ORDER[0] else []
    stairs = []
    if k != ORDER[-1]:
        for sid, cfg in STAIR.items():
            rect = cfg['rect']
            treads, hole, run, land, divider = stair_layout(rect, cfg['entrance'])
            stairs.append({'id': sid, 'rect': rect, 'entrance': cfg['entrance'], 'treads': treads, 'hole': hole, 'divider': divider, 'run': round(run, 3), 'landing': round(land, 3)})
    halls = {sid: cfg['rect'] for sid, cfg in STAIR.items()}
    door_list = []
    lintel_mask = np.zeros((H, W), np.uint8)
    for sid, (x0, y0, x1, y1) in halls.items():
        inside = rect_mask([x0, y0, x1, y1]); ring = rect_mask([x0 - .2, y0 - .2, x1 + .2, y1 + .2]) & (1 - inside) & O
        walls[inside > 0] = 0; walls |= ring
        side, pos, width = STAIR[sid]['door']
        if side in ('x0', 'x1'):
            xx = x0 - .2 if side == 'x0' else x1; c = y0 + (y1 - y0) * pos; c = min(max(c, y0 + width / 2), y1 - width / 2)
            r = [xx - .05, c - width / 2, xx + .25, c + width / 2]
            d_line = [world([xx + .1, c - width / 2]), world([xx + .1, c + width / 2])]
            out_n = [-1, 0] if side == 'x0' else [1, 0]
        else:
            yy = y0 - .2 if side == 'y0' else y1; c = x0 + (x1 - x0) * pos; c = min(max(c, x0 + width / 2), x1 - width / 2)
            r = [c - width / 2, yy - .05, c + width / 2, yy + .25]
            d_line = [world([c - width / 2, yy + .1]), world([c + width / 2, yy + .1])]
            out_n = [0, -1] if side == 'y0' else [0, 1]
        d_sel = rect_mask(r) & walls & (1 - band)
        walls &= 1 - d_sel
        lintel_mask |= d_sel
        ap = {'x0': [r[0] - 1.3, r[1] - .2, r[0], r[3] + .2], 'x1': [r[2], r[1] - .2, r[2] + 1.3, r[3] + .2],
              'y0': [r[0] - .2, r[1] - 1.3, r[2] + .2, r[1]], 'y1': [r[0] - .2, r[3], r[2] + .2, r[3] + 1.3]}[side]
        walls &= 1 - (rect_mask(ap) & (1 - band) & (1 - ring) & (1 - solid))
        door_list.append({'name': sid, 'label': sid, 'kind': 'stair', 'to': 'corridor', 'line': d_line, 'frame': [.2, 0], 'out': out_n})
    stairs_by_floor[k] = stairs

    # Exterior entrances (clear band + 1.4m inward approach)
    exits = []
    for ex_cfg in MANUAL_EXITS.get(k, []):
        a0, a1 = ex_cfg['line']
        horiz = abs(a1[1] - a0[1]) < abs(a1[0] - a0[0]); p = [(a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2]
        r = [min(a0[0], a1[0]) - (0 if horiz else .50), min(a0[1], a1[1]) - (.50 if horiz else 0),
             max(a0[0], a1[0]) + (0 if horiz else .50), max(a0[1], a1[1]) + (.50 if horiz else 0)]
        sel = rect_mask(r) & (band | walls); probe = None
        ex, ey = a1[0] - a0[0], a1[1] - a0[1]; el = math.hypot(ex, ey); nx, ny = -ey / el, ex / el
        for sgn in (1, -1):
            q = [p[0] + sgn * nx * .9, p[1] + sgn * ny * .9]
            if not Pk.contains(Point(q)): probe = q; break
        if probe is None: probe = [p[0] + nx * .9, p[1] + ny * .9]
        ex_obj = {
            'manual': True, 'forceOpen': bool(ex_cfg.get('forceOpen', False)),
            'rect': rects(sel), 'line': [world(a0), world(a1)],
            'outside': world(probe), 'inside': world([2 * p[0] - probe[0], 2 * p[1] - probe[1]])
        }
        if ex_cfg.get('header') is False: ex_obj['header'] = False
        exits.append(ex_obj)
        # Clear 1.4m inward approach
        inx, iny = -nx, -ny
        if not Pk.contains(Point(p[0] + inx * .9, p[1] + iny * .9)): inx, iny = nx, ny
        quad = Polygon([(a0[0] - ex / el * .15, a0[1] - ey / el * .15), (a1[0] + ex / el * .15, a1[1] + ey / el * .15),
                        (a1[0] + ex / el * .15 + inx * 1.4, a1[1] + ey / el * .15 + iny * 1.4),
                        (a0[0] - ex / el * .15 + inx * 1.4, a0[1] - ey / el * .15 + iny * 1.4)])
        walls &= 1 - (poly_mask(quad) & (1 - solid))

    walls_final = walls.copy()
    for e in exits:
        for r in e['rect']: walls_final &= 1 - rect_mask(r)

    # Detect REAL doorway openings directly from walls_final BEFORE space BFS, then seal them during BFS
    # so neither corridors nor rooms can ever leak across a doorway into each other!
    h_gap_mask = np.zeros((H, W), np.uint8)
    for y_i in range(2, H - 2):
        row = walls_final[y_i]
        tr = np.flatnonzero(row[:-1] != row[1:])
        for a, b in zip(tr, tr[1:]):
            if row[a] and not row[a + 1] and row[b + 1]:
                s_x, e_x = a + 1, b; gap_w = (e_x - s_x + 1) * CELL
                if 0.65 <= gap_w <= 2.65 and row[max(0, s_x - 6):s_x].sum() >= 2 and row[e_x + 1:min(W, e_x + 7)].sum() >= 2:
                    h_gap_mask[y_i, s_x:e_x + 1] = 1

    v_gap_mask = np.zeros((H, W), np.uint8)
    for x_i in range(2, W - 2):
        col = walls_final[:, x_i]
        tr = np.flatnonzero(col[:-1] != col[1:])
        for a, b in zip(tr, tr[1:]):
            if col[a] and not col[a + 1] and col[b + 1]:
                s_y, e_y = a + 1, b; gap_h = (e_y - s_y + 1) * CELL
                if 0.65 <= gap_h <= 2.65 and col[max(0, s_y - 6):s_y].sum() >= 2 and col[e_y + 1:min(H, e_y + 7)].sum() >= 2:
                    v_gap_mask[s_y:e_y + 1, x_i] = 1

    # Flood-fill space labels from each space anchor inside non-wall interior with doorways sealed
    spaces = [{'name': nm, 'num': num, 'type': tp, 'anchor': anc} for nm, num, tp, anc in SPACES_DEF[k]]
    free_mask = (inner > 0) & (walls_final == 0)
    sealed_free = free_mask & (h_gap_mask == 0) & (v_gap_mask == 0)
    lab = np.zeros((H, W), np.int32)
    from collections import deque
    q_bfs = deque()
    def seed_at(pt, sid_i):
        ax, ay = to_px(pt)
        for rad in range(0, 18):
            for dy in range(-rad, rad + 1):
                for dx in range(-rad, rad + 1):
                    qx, qy = ax + dx, ay + dy
                    if 0 <= qx < W and 0 <= qy < H and sealed_free[qy, qx] and lab[qy, qx] == 0:
                        lab[qy, qx] = sid_i; q_bfs.append((qx, qy, sid_i)); return True
        return False
    for i, sp in enumerate(spaces, 1):
        if sp['name'] == '走廊':
            for cx_s in np.arange(-46.0, 14.5, 1.5):
                seed_at([float(cx_s), -9.7], i)
        elif sp['name'] == '南翼走廊':
            for cy_s in np.arange(-7.0, 18.5, 1.5):
                seed_at([-47.6, float(cy_s)], i)
        else:
            seed_at(sp['anchor'], i)
    while q_bfs:
        cx_i, cy_i, sid_i = q_bfs.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx_i, ny_i = cx_i + dx, cy_i + dy
            if 0 <= nx_i < W and 0 <= ny_i < H and sealed_free[ny_i, nx_i] and lab[ny_i, nx_i] == 0:
                lab[ny_i, nx_i] = sid_i
                q_bfs.append((nx_i, ny_i, sid_i))
    # Fill any remaining unsealed free pixels (e.g. inside doorways / vestibules) from adjacent labeled pixels
    q2 = deque((x_i, y_i, int(lab[y_i, x_i])) for y_i, x_i in zip(*np.nonzero(lab > 0))
               if any(0 <= x_i+dx < W and 0 <= y_i+dy < H and free_mask[y_i+dy, x_i+dx] and lab[y_i+dy, x_i+dx] == 0 for dx, dy in ((1,0),(-1,0),(0,1),(0,-1))))
    while q2:
        cx_i, cy_i, sid_i = q2.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx_i, ny_i = cx_i + dx, cy_i + dy
            if 0 <= nx_i < W and 0 <= ny_i < H and free_mask[ny_i, nx_i] and lab[ny_i, nx_i] == 0:
                lab[ny_i, nx_i] = sid_i
                q2.append((nx_i, ny_i, sid_i))

    stair_boxes = [box(r[0] - .25, r[1] - .25, r[2] + .25, r[3] + .25) for r in halls.values()]
    exit_lines = [LineString(e['line']) for e in exits]

    def process_gap_mask(gmask, horiz):
        n_c, cl_c, _, _ = cv2.connectedComponentsWithStats(gmask, 8)
        for i in range(1, n_c):
            ys, xs = np.nonzero(cl_c == i)
            w_m = (xs.max() - xs.min() + 1) * CELL; h_m = (ys.max() - ys.min() + 1) * CELL
            length = w_m if horiz else h_m; thick = h_m if horiz else w_m
            if not (0.65 <= length <= 2.65 and 0.05 <= thick <= 0.95): continue
            cx = ox + (xs.min() + xs.max()) / 2 * CELL; cy = oy + (ys.min() + ys.max()) / 2 * CELL
            if any(sb.contains(Point(cx, cy)) for sb in stair_boxes): continue
            if any(el.distance(Point(world([cx, cy]))) < 1.1 for el in exit_lines): continue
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
                room = s_neg if s_neg['type'] in ('service', 'unknown') else s_pos
                out_n = ([0, 1] if horiz else [1, 0]) if room is s_neg else ([0, -1] if horiz else [-1, 0])
                target = 'room'
            else:
                continue
            if horiz:
                a_pt, b_pt = [ox + xs.min() * CELL, cy], [ox + xs.max() * CELL, cy]
                lr = [a_pt[0], cy - max(.09, thick / 2), b_pt[0], cy + max(.09, thick / 2)]
            else:
                a_pt, b_pt = [cx, oy + ys.min() * CELL], [cx, oy + ys.max() * CELL]
                lr = [cx - max(.09, thick / 2), a_pt[1], cx + max(.09, thick / 2), b_pt[1]]
            lintel_mask[:] |= rect_mask(lr) & (1 - walls_final) & inner
            label_num = str(room['num']) if room.get('num') is not None else room['name']
            door_list.append({
                'name': label_num, 'label': room['name'], 'kind': room['type'], 'to': target,
                'line': [world(a_pt), world(b_pt)], 'frame': [round(max(.16, thick), 3), 0], 'out': out_n
            })

    process_gap_mask(h_gap_mask, True)
    process_gap_mask(v_gap_mask, False)

    # Window openings cut through outer band
    exit_polys = [[[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]] for e in exits for r in e['rect']]
    wins = window_plan(k, O, lab, spaces, exit_polys)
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

    if k == '2':
        # 1.0 m balcony parapets flanking the 8 m huanyuAccess arrival at y = -21.00
        sills += [
            {'rect': [-28.25, -21.05, -23.60, -20.85], 'top': 1.0, 'low': True},
            {'rect': [-15.45, -21.05, -11.55, -20.85], 'top': 1.0, 'low': True},
        ]
    if k == '3':
        lab_3f, spaces_3f = lab.copy(), list(spaces)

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
    for hr in halls.values(): keep |= rect_mask(hr)
    rad_px = int(round(1.4 / CELL))
    keep = cv2.dilate(keep, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * rad_px + 1, 2 * rad_px + 1)))
    spaces_with_mask = [{**sp, 'mask': (lab == (idx + 1)).astype(np.uint8)} for idx, sp in enumerate(spaces)]
    furniture, fblocks = furnish_floor(spaces_with_mask, walls_final, keep, O, H, W, CELL, ox, oy, CELL)

    floors_out.append({
        'key': k, 'label': LABEL[k], 'level': LEVEL[k], 'outline': ring_coords(Pk),
        'walls': rects(walls_final.astype(np.uint8)),
        'lintels': rects(lintel_mask.astype(np.uint8)),
        'sills': sills, 'heads': heads, 'windows': glass,
        'doors': door_list, 'exits': exits, 'stairs': stairs,
        'furniture': furniture, 'furnitureBlocks': fblocks,
        'spaces': [{'name': s['name'], 'num': s.get('num'), 'type': s['type'], 'anchor': world(s['anchor'])} for s in spaces]
    })

for i, fl in enumerate(floors_out):
    slab = OUTLINE[fl['key']]
    if fl['key'] == '2':
        slab = unary_union([slab, DECK_2F]).buffer(0)
    if i > 0:
        for st in stairs_by_floor[ORDER[i - 1]]: slab = slab.difference(box(*st['hole']))
    slab = slab.buffer(0); parts = [slab] if slab.geom_type == 'Polygon' else list(slab.geoms)
    fl['slab'] = [[ring_coords(p), *[[[round(x, 3), round(y, 3)] for x, y in h.coords][:-1] for h in p.interiors]] for p in parts if p.area > .5]
    fl['slabTriangles'] = [[world(q) for q in list(t.exterior.coords)[:-1]] for p in parts for t in constrained_delaunay_triangles(p).geoms if t.area > 1e-6]
    # T-bar ceiling triangles for indoor spaces only (excludes stairwells going up and 2F outdoor decks)
    ceil = OUTLINE[fl['key']]
    for st in fl['stairs']: ceil = ceil.difference(box(*st['hole']))
    fl['ceilingTriangles'] = tris(ceil.buffer(0))

top = OUTLINE[ORDER[-1]]
exposed = []
for a, b in zip(ORDER, ORDER[1:]):
    R = OUTLINE[a].difference(OUTLINE[b]).buffer(0)
    if b == '2':
        R = R.difference(DECK_2F.buffer(.05)).difference(EXISTING_UPPER.buffer(.05)).buffer(0)
    if R.area > 1:
        exposed.append({'level': LEVEL[b], 'triangles': tris(R)})

out = {
    'version': 2, 'building': 444867694, 'key': 'huanyu', 'signText': '寰宇大樓',
    'sign': {'a': world([-22.40, -15.45]), 'b': world([-19.00, -15.45]), 'outside': world([-20.70, -16.45]), 'level': LEVEL['2'] + 3.05, 'width': 3.6},
    'floorHeight': FLOOR_H, 'slab': SLAB, 'transform': T,
    'facadeFloorOffset': 1,
    'finish': {'wall': '#ece6d6', 'skirting': '#2c2d30', 'skirtingHeight': .1, 'tile': .6, 'ceilingHeight': 3.05, 'ceilingPanel': .6},
    'outline': ring_coords(unary_union([*[OUTLINE[k] for k in ORDER], DECK_2F])),
    'towerOutline': ring_coords(TOWER), 'exposedRoofs': exposed,
    'source': {
        'walls': 'buildings/huanyu/walls.json',
        'basis': '化學系館（寰宇大樓）1F～3F向量PDF線稿抽牆（scripts/extract-huanyu-walls.py）＋四座疊放梯間＋門框與走廊門牌＋室內裝修；2F露台接S06入口平台、2F接未來廣場齊平中央廣場上層；4F～6F實心量體依3F圖面開窗。',
        'scope': '1F～3F可步行室內，4F～6F實心量體。'
    },
    'floors': floors_out, 'facade': facade, 'roofTriangles': tris(top),
    'roofLevel': LEVEL[ORDER[-1]] + FLOOR_H,
    'solidAbove': {'from': LEVEL[ORDER[-1]] + FLOOR_H, 'to': LEVEL[ALL_FLOORS[-1]] + FLOOR_H},
    'site': {'groundOutline': [world(q) for q in list(OUTLINE['1'].exterior.coords)[:-1]]}
}
(root / 'buildings/huanyu/interior.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
print('Huanyu interior:', ', '.join(f"{f['label']} walls {len(f['walls'])} doors {len(f['doors'])} windows {len(f['windows'])} exits {len(f['exits'])} stairs {len(f['stairs'])}" for f in floors_out), '| facade windows', {k: len(v) for k, v in facade.items()})

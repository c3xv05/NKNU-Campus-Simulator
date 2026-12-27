"""Compile the reviewed Zhili floor plans into a walkable B1–2F interior and a plan-driven facade.

Sources: buildings/zhili/plan.json (user-confirmed reading of the 1:250 drawings, drawing metres)
and buildings/zhili/building.json (tower ring, drawingFootprint placement).
Output: buildings/zhili/interior.json.

Every floor uses its own outline from the drawings (1F includes the podium / lecture hall and the
north lobby; 2F and 3F+ use the tower). Walls are the interfaces between the plan's room regions
plus a 0.25 m outer wall band; stair halls are fully walled with one door on the side shown in the
drawing; exterior walls get window openings where a room meets the facade. 3F+ is a solid volume
whose facade windows come from the same plan. Door/window positions and sizes are model
approximations read from the drawings, not survey data.
"""
import json, math
from pathlib import Path
import numpy as np, cv2
from shapely.geometry import Polygon, box, Point, LineString
from shapely.ops import unary_union
from shapely import constrained_delaunay_triangles
import sys; sys.path.insert(0, str(Path(__file__).resolve().parent)); from furnish import furnish_floor; import zhili_toilets as WC

root = Path(__file__).resolve().parents[1]
plan = json.loads((root / 'buildings/zhili/plan.json').read_text())
geom = json.loads((root / 'buildings/zhili/building.json').read_text())['geometry']
T = geom['drawingFootprint']['transform']
TOWER = Polygon(geom['drawingFootprint']['drawingRing']).buffer(0)
# User 2026-11-24: the triangular bay east of 乙梯 is glazing from 1F to 8F (every sheet draws it), and the SE toilet
# block reaches the drawn east wall x64.79 and south wall y64.35 (the ring stopped at x63.8 / y63.9).
# Lifts (user 2026-12-23): two in each bank, every one stopping at B1–8F. The sheets draw both cars only on B1 / 1F and one per bank above; the user confirmed
# that all four run on every floor. 'shaft' = the car's outer box, 'opening' = landing door through the 0.15 m front wall, 'face' = lobby side of the car.
LIFTS = [
    {'id': '南1', 'bank': '南側電梯', 'face': 'x0', 'shaft': [42.30, 48.70, 44.33, 50.35], 'opening': [42.14, 49.02, 42.30, 50.07]},
    {'id': '南2', 'bank': '南側電梯', 'face': 'x0', 'shaft': [42.30, 50.50, 44.33, 52.15], 'opening': [42.14, 50.87, 42.30, 51.92]},
    {'id': '北1', 'bank': '北側電梯', 'face': 'y1', 'shaft': [48.03, 23.82, 49.68, 25.85], 'opening': [48.28, 25.85, 49.33, 26.01]},
    {'id': '北2', 'bank': '北側電梯', 'face': 'y1', 'shaft': [49.83, 23.82, 51.48, 25.85], 'opening': [50.23, 25.85, 51.28, 26.01]},
]
# Lift / stair cores (user 2026-12-23: walls round the lifts misread, and the wall between lifts and stair differed per floor). Measured on all nine sheets: the walls
# are 0.12 m (stair halls) and 0.15 m (lift shafts) everywhere, 2F/3F/4F/7F/8F agree within 3 cm; the 5F / 6F sheets draw the whole north core 0.28 m too far north /
# 0.57 m too far south although the shafts and stairs stack. So one set of walls serves every floor, and the flights fill the drawn clear width of their hall.
CORE_STAIR = {'乙梯': {'B': [61.45, 55.27, 65.66, 58.26], '1': [61.05, 55.30, 65.72, 58.30]}, '丙梯': {'B': [47.95, 20.59, 53.21, 23.65], '1': [46.84, 20.59, 53.21, 23.65]}, '甲梯': {'B': [36.46, 46.53, 39.44, 53.09], '1': [36.46, 46.53, 39.44, 53.12]},
              '丁梯': {'B': [44.96, 4.38, 48.24, 10.32], '1': [44.62, 4.48, 47.92, 10.68]}}
def core_walls(k):
    """(clear boxes, wall boxes, doors {name: [(a, b, wall thickness)]}, doors to drop [box]) of the two lift / stair cores on floor k, drawing metres."""
    B, up_ = k == 'B', k not in ('B', '1')
    clear = [[46.40, 20.60, 53.56, 23.66], [46.86, 20.0, 52.94, 20.60], [47.70, 23.40, 53.56, 25.86], [47.70, 25.80, 52.94, 26.56], [46.40, 23.40, 47.80, 23.90], [53.50, 24.6, 53.72, 25.84],   # north core
             [36.32, 46.54, 39.73, 53.30], [39.20, 53.24, 39.80, 53.44], [39.56, 47.5, 39.82, 48.95], [42.0, 48.10, 44.56, 53.30]]                                                                                       # south core
    walls = [[47.83 if B else 46.72, 20.47, 53.33, 20.59], [53.21, 20.47, 53.33, 26.01], [52.95, 20.14, 53.64, 20.63], [52.95, 25.85, 53.65, 26.34],   # hall north and east wall, two columns
             [47.80, 23.65, 53.33, 26.01],                                                                                            # lift bank incl. pipe shafts; its north face is the 0.15 m stair wall
             [36.34, 46.41, 36.46, 53.24], [39.44, 46.41, 39.56, 51.92 if B else 53.24],
             [42.14, 48.48, 44.83 if B else 44.50, 53.24], [44.36, 50.0, 44.83, 50.68]]
    doors = {}
    if B:
        clear += [[41.80, 48.36, 42.14, 49.75], [39.56, 48.24, 41.95, 49.0], [47.70, 26.0, 48.02, 27.68], [44.5, 48.36, 45.04, 53.30]]
        walls += [[47.83, 20.47, 47.95, 22.42], [47.83, 23.55, 47.95, 23.80], [36.34, 53.09, 39.56, 53.22], [39.44, 53.0, 39.56, 53.22], [41.95, 48.46, 42.16, 48.60], [47.80, 26.0, 47.95, 27.70]]
        doors = {'丙梯': [([47.89, 22.42], [47.89, 23.55], .12)], '甲梯': [([39.50, 51.92], [39.50, 53.0], .12)], '電梯廳': [([39.56, 48.53], [41.95, 48.53], .14)]}
    else:
        clear += [[36.32, 53.20, 36.72, 54.86], [44.30, 53.26, 44.56, 54.88]]
        walls += [[46.72, 20.47, 46.84, 21.10], [46.72, 23.33, 46.84, 23.80], [46.72, 23.65, 47.85, 23.80], [36.34, 53.12, 36.80, 53.24], [39.08, 53.12, 39.56, 53.24], [36.34, 53.20, 36.46, 54.90], [44.36, 53.20, 44.50, 54.90]]
        doors = {'丙梯': [([46.78, 21.10], [46.78, 23.33], .12)], '甲梯': [([36.80, 53.18], [39.08, 53.18], .12)]}
        walls.append([44.36, 47.90, 44.50, 48.60])
        clear.append([46.40, 20.20, 46.92, 20.45])
        if k == '1':
            clear.append([39.56, 48.15, 42.14, 48.70]); walls.append([40.50, 48.48, 42.16, 48.63]); doors['營繕組儲藏室'] = [([39.56, 48.555], [40.50, 48.555], .15)]
        else:
            clear.append([42.0, 47.50, 42.52, 48.50]); walls.append([42.14, 47.40, 42.26, 47.62]); doors['走廊／門廳'] = [([42.20, 47.62], [42.20, 48.48], .12)]
    return clear, walls, doors
def yi_walls(k):
    """(clear, walls) round 乙梯 (user 2026-12-23: its walls were full of errors): the hall sat 3-5 cm off the drawn one, so emptying it rubbed out
    its north wall (1F, 2F, 5F opened into the classroom next door) and the short walls beside the bay glass. Same measured walls on 1F-8F; B1 has its own."""
    if k == 'B':
        return ([[53.56, 54.60, 64.10, 55.14], [58.60, 55.27, 65.62, 55.44], [64.0, 54.60, 66.0, 58.24], [58.60, 57.40, 59.20, 58.24], [60.45, 58.0, 64.10, 58.24]],
                [[53.50, 55.14, 65.80, 55.27], [58.56, 54.81, 59.25, 55.27], [64.16, 54.81, 65.86, 55.27], [65.66, 54.81, 65.86, 58.73], [64.16, 58.26, 65.86, 58.73],
                 [58.65, 58.26, 59.13, 58.73], [59.01, 57.64, 59.13, 58.30], [64.24, 54.50, 64.44, 54.90]])
    return ([[56.80, 55.08, 64.20, 55.50], [60.70, 55.30, 65.62, 58.30], [65.40, 55.10, 67.2, 58.30], [64.50, 54.60, 65.80, 54.84], [58.61, 57.84, 58.95, 58.30], [58.40, 57.40, 58.95, 57.63], [58.30, 57.95, 58.60, 58.29]],
            [[56.62, 55.16, 65.72, 55.30], [58.52, 54.85, 59.22, 55.30], [64.12, 54.84, 65.74, 55.30], [65.62, 54.84, 65.74, 55.72], [65.62, 57.88, 65.74, 58.76],
             [58.62, 57.64, 58.80, 57.80], [58.65, 57.64, 58.80, 58.34]])
def ding_walls(k):
    """(clear, walls, doors) round 丁梯 (2026-12-24): the hall was read 0.2 m too small, its east wall was 0.7 m thick with the window in a deep niche, and 6F-8F
    had lost that window. The sheets draw 0.12 m walls between two columns, the same on 1F-8F; B1 has its own."""
    if k == 'B':
        return ([[44.96, 4.38, 48.24, 10.32]], [[44.83, 4.38, 44.96, 10.45], [48.24, 4.38, 48.46, 10.45], [47.95, 4.18, 48.46, 4.62], [47.75, 10.32, 48.46, 10.78], [46.20, 10.32, 47.80, 10.45]],
                {'丁梯': [([44.98, 10.385], [46.20, 10.385], .13)]})
    return ([[44.62, 4.48, 48.50, 10.68], [44.66, 10.80, 47.92, 10.97]],
            [[44.50, 4.40, 44.62, 9.47], [44.50, 10.68, 47.95, 10.80], [47.92, 4.40, 48.04, DING_WINDOW[0]], [47.92, DING_WINDOW[1], 48.04, 10.70], [47.92, 4.26, 48.42, 4.65], [47.92, 10.35, 48.42, 10.80]],
            {'丁梯': [([44.56, 9.47], [44.56, 10.66], .12)]})
DING_RECESS = box(48.04, 4.65, 48.60, 10.35)   # outside: the thin wall stands back between its two columns, 1F-8F
DING_WINDOW = (8.70, 9.80)   # drawn on every sheet from 1F to 8F, in the thin east wall
CORE_DOOR_ZONE = [box(44.3, 9.3, 45.0, 10.75), box(44.92, 10.2, 46.3, 10.5), box(46.3, 20.3, 53.35, 24.4), box(36.2, 46.05, 42.6, 53.4)]   # drawn doors read in here are replaced by core_walls' doors (several were stair break marks)
NO_WINDOWS = {'1': [box(21.2, 48.0, 21.7, 55.4), box(16.2, 47.9, 21.5, 48.4), box(1.1, 20.3, 11.4, 21.0), box(11.0, 15.4, 11.6, 20.8)]}   # user 2026-11-24: 己梯 side/top walls; user 2026-12-04: open-air corner beside 演講廳空調機房 has solid walls (no windows)
NO_WINDOWS.update({k_: [box(35.2, 4.1, 35.6, 10.7), box(35.2, 4.1, 42.1, 4.6), box(64.5, 58.8, 65.0, 64.4), box(58.6, 64.1, 64.8, 64.6)] for k_ in '2345678'})   # toilets: the drawn windows are placed by zhili_toilets.py
NO_WINDOWS['1'] += [box(15.9, 43.9, 19.0, 45.6), *NO_WINDOWS['2'], box(21.4, 54.9, 26.3, 55.6)]
BUILT_TOILETS = {
    '1': unary_union([box(58.6, 58.2, 64.8, 64.4), box(21.4, 46.2, 26.4, 55.3), box(35.5, 4.5, 42.1, 10.9)]),
    **{k_: unary_union([box(58.6, 58.2, 64.8, 64.4), box(35.5, 4.5, 42.1, 10.9)]) for k_ in ('2', '3', '4', '5', '6', '7', '8')},
}   # 1F–8F toilets drawn from the sheet (scripts/zhili_toilets.py), not sealed
# 3F exterior trapezoidal planters (花台, 上寬下窄梯形結構 + 45° 斜角收邊與 L 型轉角, user 2026-11-29 from floor-3F.pdf):
# pts: wall polyline ordered so outward normal is to the LEFT of each segment (or specify side=+1/-1).
# flareStart / flareEnd: true for free ends that flare outward 45° from bottom to top; false where abutting another wall.
PLANTERS_3F = [
    {'pts': [[47.85, 10.65], [53.30, 10.65], [53.30, 20.40]], 'side': -1, 'flareStart': False, 'flareEnd': False},  # 317 NE L-wrap
    {'pts': [[33.10, 14.00], [33.10, 22.80]], 'side': 1, 'flareStart': True, 'flareEnd': True},                     # 316/314 west
    {'pts': [[44.60, 31.20], [44.60, 41.20]], 'side': 1, 'flareStart': True, 'flareEnd': True},                     # 310 west
    {'pts': [[61.30, 30.25], [64.40, 30.25], [64.40, 43.00]], 'side': -1, 'flareStart': False, 'flareEnd': True},   # 311/309 NE L-wrap
    {'pts': [[20.20, 46.40], [31.60, 46.40]], 'side': -1, 'flareStart': True, 'flareEnd': True},                    # 302/304 north
    {'pts': [[20.20, 66.60], [31.60, 66.60]], 'side': 1, 'flareStart': True, 'flareEnd': True},                     # 301/303 south
    {'pts': [[48.60, 66.60], [58.95, 66.60], [58.95, 64.36]], 'side': 1, 'flareStart': True, 'flareEnd': False},    # 307 SE L-wrap
]
BAY = Polygon([(64.3, 54.85), (65.72, 54.85), (65.72, 55.7), (66.97, 56.8), (65.72, 57.9), (65.72, 58.8), (64.3, 58.8)])
BAY_GLASS = [([65.70, 55.68], [66.92, 56.8], [.7, -.714]), ([66.92, 56.8], [65.70, 57.92], [.7, .714])]
TOILET_SE = box(63.7, 58.7, 64.79, 64.35)
TOWER = unary_union([TOWER.difference(box(64.4, 54.8, 66.0, 58.85)), BAY, TOILET_SE, box(58.6, 63.8, 64.79, 64.35)]).buffer(.01, join_style=2).buffer(-.01, join_style=2)
# User 2026-11-28 (2B): recess 2F outline to the true exterior walls behind the south (203-205) and east (門廳) terraces;
# the terrace floors stay outside as open slabs with 1.1 m parapets (no doors onto the terraces).
TERRACE_2F_S = box(31.55, 64.4, 48.55, 66.8)
TERRACE_2F_E = box(59.35, 25.85, 64.5, 30.45)
OUTLINE_2F = TOWER.difference(unary_union([TERRACE_2F_S, TERRACE_2F_E])).buffer(0)
TERRACE_2F_SLABS = unary_union([
    box(31.55, 64.35, 48.55, 66.6),
    box(36.2, 66.5, 44.6, 70.6),   # user 2026-11-29 (#2): 2F south balcony extends over the 1F main entrance
    box(59.3, 25.85, 64.4, 30.5),
])
TERRACE_2F_PARAPETS = [
    {'rect': [31.55, 66.4, 36.25, 66.6], 'top': 1.1, 'low': True},
    {'rect': [44.55, 66.4, 48.55, 66.6], 'top': 1.1, 'low': True},
    {'rect': [36.2, 66.4, 36.4, 70.6], 'top': 1.1, 'low': True},
    {'rect': [44.4, 66.4, 44.6, 70.6], 'top': 1.1, 'low': True},
    {'rect': [36.2, 70.4, 44.6, 70.6], 'top': 1.1, 'low': True},
    {'rect': [64.2, 25.85, 64.4, 30.5], 'top': 1.1, 'low': True},
    {'rect': [59.35, 25.85, 64.4, 26.05], 'top': 1.1, 'low': True},
]
CELL, FLOOR_H, SLAB = .1, geom.get('floorHeight', 3.6), .2
ALL_FLOORS = ['B', '1', '2', '3', '4', '5', '6', '7', '8']
ORDER = list(ALL_FLOORS)  # user 2026-11-29: full B1–8F walkable interior!
LEVEL = {k: (i - 1) * FLOOR_H for i, k in enumerate(ALL_FLOORS)}
LABEL = {'B': 'B1', **{k: k + 'F' for k in ALL_FLOORS[1:]}}
# 1F outline read from the 1F drawing: podium (lecture hall, west lobby, 戊梯) + tower + north lobby to x=64.4.
# The covered area under 2F at the south end (x<26.7, y>55.2) and the 己梯 corner stay outdoors.
# User 2026-11-24: the 1F wall beside 己梯 is the drawn toilet wall x21.35–21.5 (no windows), and the wall above it is
# the drawn y48.1 line (the strip x16.25–21.35, y46.3–48.15 is indoors).
# User 2026-12-04: the rectangle west of 演講廳空調機房 (x=1.2..11.25, y=15.5..20.6) is open-air 1F terrace over B1 (south/west edges are single lines, not walls), connecting directly to the lower plaza at the same level.
AC_TERRACE_1F = box(1.2, 15.5, 11.25, 20.6)
OUTLINE_1F = Polygon([(11.25, 15.5), (33.1, 15.5), (33.1, 10.8), (35.4, 10.8), (35.4, 4.3), (48.4, 4.3), (48.4, 10.8), (53.2, 10.8),
                      (53.2, 20.3), (61.3, 20.3), (61.3, 25.8), (64.4, 25.8), (64.4, 54.9), (65.8, 54.9), (65.8, 58.8), (63.8, 58.8),
                      (63.8, 63.9), (58.6, 63.9), (58.6, 66.6), (26.7, 66.6), (26.7, 55.2), (21.35, 55.2), (21.35, 48.15), (16.25, 48.15), (16.25, 46.3), (6.3, 46.3),
                      (6.3, 43.9), (1.2, 43.9), (1.2, 20.6), (11.25, 20.6)]).buffer(0)
# B1 garage: only the part under the 1F building for now (parts under outdoor paving are pending).
B1_PLAN = unary_union([Polygon(p).buffer(0) for f in plan['floors'] if f['key'] == 'B' for p in f['footprint']])
# B1 (user 2026-11-18: build B1 too): the drawing's B1 wherever a 1F floor or the paved lower plaza / connection covers it.
camp = json.loads((root / 'data/campus.json').read_text())
def drawing(p):
    x, z = p[0] - T['tx'], p[1] - T['tz']; return (T['a'] * x + T['b'] * z, -T['b'] * x + T['a'] * z)
covered = [Polygon([drawing(q) for q in r[0]]).buffer(0) for r in camp['courtyard']['floorRegions']['lower']]
covered += [Polygon([drawing(q) for q in camp['levelLink']['ring']]).buffer(0), Polygon([drawing(q) for q in camp['teachingAccess']['lowerLanding']]).buffer(0)]
# The existing 便利商店 stairs (pre-drawing game layout) reach ~1.2 m past the drawing's south edge; keep 0.3 m clear of
# them on B1 and the 1F podium until the steps are redone from the Zhili drawing (pending user decision with Gauss).
STAIR_KEEP = unary_union([Polygon([drawing(q) for q in st['ring']]).buffer(.3, join_style=2) for st in camp['levelLink']['stairs']]
                       + [Polygon([drawing(q) for q in camp['teachingAccess'][k]]).buffer(.3, join_style=2) for k in ('frontApron', 'gapFootprint') if camp.get('teachingAccess', {}).get(k)])
# User 2026-11-23: B1 walls follow the drawing. B02/B03 and the strip below them (x7.07-26.8, y55-66.6) belong to the drawing's B1 even
# though the 1F outline / lower plaza stop short. Where the old south teaching stairs (STAIR_KEEP) overlap, the basement is NOT hollowed
# out: the outline keeps its notch there, so the stair mass stays solid ground and nobody can fall through it.
# The stepped planters beside the main steps (campus.courtyard.planters, source 'zhili') stand on the ground there: B1 must not
# cover them with its outer wall (user 2026-11-23), so the strip stops short of them.
PLANTERS_Z = unary_union([Polygon([drawing(q) for q in pl['ring']]) for pl in camp['courtyard'].get('planters', []) if pl.get('source') == 'zhili']).buffer(.1, join_style=2)
B1_SW = box(7.07, 55.0, 26.8, 66.6).difference(PLANTERS_Z)
# Current 1F sheet (user 2026-11-19: "以我後來上傳的平面圖為準"): 全家超商B區 extends south of the old west-lobby
# front to y≈50.2 (7.8 m wide, x 8.5–16.25); west of it is the open 學生休憩廣場.
OUTLINE_1F = unary_union([OUTLINE_1F, box(8.5, 46.2, 16.25, 50.25)]).buffer(.05, join_style=2).buffer(-.05, join_style=2)
OUTLINE_1F = unary_union([OUTLINE_1F.difference(box(64.4, 54.8, 66.0, 58.85)), BAY, TOILET_SE, box(58.6, 63.8, 64.79, 64.35),
                          box(16.26, 55.18, 21.4, 55.3), box(16.26, 54.89, 16.7, 55.59)])   # user 2026-11-24: drawn wall + column south of 己梯.buffer(.01, join_style=2).buffer(-.01, join_style=2)
OUTLINE_1F = OUTLINE_1F.difference(STAIR_KEEP.difference(box(21.35, 46.0, 22.5, 56.0)).difference(box(16.0, 55.15, 21.5, 55.33))).buffer(0)   # the 1F toilet wall stays on its drawn line x21.35 beside 己梯
B1_OUTLINE = B1_PLAN.intersection(unary_union([OUTLINE_1F, AC_TERRACE_1F, *covered, B1_SW]).buffer(.3).buffer(-.3)).intersection(box(-50, -50, 200, 66.6)).buffer(0)
# User 2026-11-29 (zhili-editor): the west face beside 己梯 stands on the hand-drawn wall line x26.25 (drawn wall
# x26.2–26.4), not 0.5 m inside it; the strip joins the 1F floor (it was lower-plaza paving at the same level).
# Added after B1_OUTLINE so the basement is unchanged.
OUTLINE_1F = unary_union([OUTLINE_1F, box(26.17, 55.2, 26.75, 66.78), box(26.17, 66.55, 28.03, 66.78)]).buffer(.01, join_style=2).buffer(-.01, join_style=2)
if B1_OUTLINE.geom_type != 'Polygon': B1_OUTLINE = max(B1_OUTLINE.geoms, key=lambda g: g.area)
B1_OUTLINE = B1_OUTLINE.difference(STAIR_KEEP)
if B1_OUTLINE.geom_type != 'Polygon': B1_OUTLINE = max(B1_OUTLINE.geoms, key=lambda g: g.area)
# The old stair footprint (STAIR_KEEP) lies inside the basement outline at 己梯; punching it out left a walled-off box in the driveway
# (user 2026-11-22). The stairs rise from the plaza above B1, so the basement floor continues underneath: drop interior holes.
B1_OUTLINE = Polygon(B1_OUTLINE.exterior).buffer(0)
# B1 driveway (user 2026-11-19 "地下室加入車道以及停車格"): the drawing's 車道 loop and the ramp to the 車道入口 on the
# south edge. In the game the ground at the ramp mouth is ~0.16 m below B1, so the ramp is a level cutting open to the sky.
RAMP = box(1.76, 58.0, 7.07, 66.6)
# User 2026-11-22 (B1 SE corner): the 1F outline notches the basement here (toilet block x59.0-64.9 / y58.7-64.4 and the
# B01 east wall at x59.1 were clipped by 0.45-1 m). The drawing's B1 walls run to those lines, so restore them.
B1_SE_FIX = unary_union([box(58.6, 58.7, 64.9, 64.4), box(58.6, 64.0, 59.15, 66.6)])
B1_OUTLINE = unary_union([B1_OUTLINE, B1_SE_FIX.intersection(B1_PLAN.buffer(.3))]).buffer(0)
B1_OUTLINE = unary_union([B1_OUTLINE, RAMP.intersection(B1_PLAN.buffer(.2))]).buffer(.05, join_style=2).buffer(-.05, join_style=2)
if B1_OUTLINE.geom_type != 'Polygon': B1_OUTLINE = max(B1_OUTLINE.geoms, key=lambda g: g.area)
B1_OUTLINE = B1_OUTLINE.simplify(.05)
# Frozen (2026-12-24): the plaza data B1_OUTLINE is derived from has moved on since the basement was approved, so a rerun used to shift the garage mouth and the
# corner beside the planters. The approved ring is kept; delete the file only to re-derive the basement on purpose.
_b1f = root / 'buildings/zhili/b1-outline.json'
if _b1f.exists(): B1_OUTLINE = Polygon(json.loads(_b1f.read_text())['ring'])
OUTLINE = {'B': B1_OUTLINE, '1': OUTLINE_1F, '2': OUTLINE_2F, **{k: TOWER for k in ALL_FLOORS[3:]}}
# 理學院階梯教室 (user): one double-height hall over B1 and 1F; stage at B1 level, seating tiers rise to the 1F lobby.
# Superseded for the finished hall by scripts/zhili_hall.py (2026-12-24, 13 risers / 14 rows as on the 1F sheet); RAKE and SEAT_BLOCKS only seed the build.
# User 2026-11-24 (new B1/1F sheets): 11 tiers, 1.0 m deep, tier lines x11.24…21.24 (back wall of B04 at x21.3); the first tread starts x10.24.
RAKE = {'rect': [10.24, 20.9, 21.24, 40.1], 'tiers': 11}
# Seats from the sheet: columns on every tread against the next riser; y blocks 21.65–26.15 (10), 27.3–33.3 (13), 34.45–38.95 (10).
SEAT_BLOCKS = [(21.65, 26.15, 10), (27.3, 33.3, 13), (34.45, 38.95, 10)]
# 舞台 (+0.8 m, drawing −290 cm over the −370 cm hall floor) x1.4–6.74, y24.7–36.3 with a 4-step stair at each corner notch down to the hall.
# User 2026-11-24 (2nd pass): the 準備室 floors are the SAME raised platform (solid down to the B1 floor), joined to the stage by the doorway beside
# the west wall; the 戊梯 hall below the lower 準備室 climbs from the 門廳 (3 steps) to a landing at stage height (door to the 準備室), then 戊梯 up to 1F.
# A 0.2 m curb above the stage floor runs along the stage front and the sides of the corner stairs (not a full wall).
STAGE_H, STAGE_MIRROR, CURB_TOP = .8, 61.0, 1.0
STAGE_POLY = [(1.45, 24.7), (4.96, 24.7), (5.84, 25.68), (6.74, 26.52), (6.74, 34.48), (5.84, 35.32), (4.96, 36.3), (1.45, 36.3)]
PREP_TOP = [(1.45, 21.05), (6.8, 21.05), (6.8, 22.96), (4.96, 24.7), (1.45, 24.7)]
PREP_BOT = [(1.45, 36.3), (4.96, 36.3), (6.8, 38.04), (6.8, 40.8), (1.45, 40.8)]   # the lower room runs to its door wall y40.7
STAIR_QUAD = [(4.96, 24.68), (6.4, 23.4), (7.24, 24.34), (5.84, 25.68)]   # top corner stair (W, N, E, S); the bottom one is its mirror
STAGE_WALLS = [((6.8, 21.0), (6.8, 22.96), .07, None), ((2.4, 24.7), (4.96, 24.7), .05, None),
               ((6.8, 22.96), (4.96, 24.7), .07, None)]   # user 2026-11-25: the slanted 準備室 wall beside each corner stair is a real full-height wall (was only a 1 m curb)          # full-height room walls (rect walls, exact)
STAGE_CURBS = [((5.84, 25.68), (7.24, 24.34), .07, CURB_TOP), ((5.84, 25.68), (6.74, 26.52), .07, CURB_TOP),
               ((6.74, 26.52), (6.74, 34.48), .07, CURB_TOP)]   # diagonal ones are drawn as true rotated boxes (no raster teeth)
# 戊梯 (B1): small flight from the 門廳, landing at stage height, lower flight W, half landing, upper flight E up to the 1F floor (2.8 m over 14 risers)
WU_TREADS = [[6.5, 42.45, 6.75, 43.95, .2], [6.25, 42.45, 6.5, 43.95, .4], [6.0, 42.45, 6.25, 43.95, .6], [4.95, 40.7, 6.74, 42.45, .8], [4.95, 42.45, 6.0, 43.95, .8]]
WU_TREADS += [[round(4.95 - (i + 1) * 2.0 / 6, 3), 42.5, round(4.95 - i * 2.0 / 6, 3), 43.95, round(1.0 + .2 * i, 2)] for i in range(6)]
WU_TREADS += [[1.5, 41.0, 2.95, 43.95, 2.2]]
WU_TREADS += [[round(2.95 + i * 2.0 / 7, 3), 41.0, round(2.95 + (i + 1) * 2.0 / 7, 3), 42.45, round(2.4 + .2 * i, 2)] for i in range(7)]
WU_HOLE = [1.5, 41.0, 4.95, 43.95]
# 庚梯 (user 2026-11-28, 5A): straight B1->1F stair in the north lobby corridor (B1 x11.1..14.1 up E -> landing -> 1F x16.5..21.1, y15.6..17.9).
GENG_TREADS = [[round(11.1 + i * 0.3, 3), 15.6, round(11.1 + (i + 1) * 0.3, 3), 17.9, round(0.15 * (i + 1), 3)] for i in range(9)]
GENG_TREADS += [[13.8, 15.6, 16.5, 17.9, 1.35]]
GENG_TREADS += [[round(16.5 + i * 4.6 / 15, 3), 15.6, round(16.5 + (i + 1) * 4.6 / 15, 3), 17.9, round(1.35 + 0.15 * (i + 1), 3)] for i in range(15)]
GENG_HOLE = [16.5, 15.6, 21.1, 17.9]
GENG_RAILS_1F = [
    {'rect': [16.45, 17.85, 21.15, 17.98], 'top': 1.05, 'low': True},
    {'rect': [16.4, 15.55, 16.55, 17.98], 'top': 1.05, 'low': True},
]
# 1F 108 視聽教室 (user 2026-11-28, 6A): stage/screen on the EAST (x52.8), 9 tiered seating rows climbing WEST (0.12 m each -> +1.08 m),
# raised west back aisle + 放映室 (+1.08 m), and north 6-step stair (x36.7..37.9, y28.35..30.0) climbing WEST to the NW door landing.
H108 = 1.08
HALL108_TREADS = [[round(45.4 - (i + 1) * 1.1, 3), 30.52, round(45.4 - i * 1.1, 3), 39.85, round(0.12 * (i + 1), 3)] for i in range(8)]
HALL108_TREADS += [[33.35, 30.52, 36.6, 39.85, H108]]   # raised west aisle + 放映室 platform (strictly inside y=30.46 corridor wall)
HALL108_TREADS += [[33.65, 30.25, 36.25, 30.52, H108]]  # NW doorway threshold bridging exterior landing to 108 interior (user 2026-11-29)
HALL108_TREADS += [[33.35, 28.95, 36.65, 30.30, H108]]  # NW exterior landing flush against 108 north wall (y=30.29)
HALL108_TREADS += [[round(37.85 - (i + 1) * 0.2, 3), 28.95, round(37.85 - i * 0.2, 3), 30.30, round(0.18 * (i + 1), 3)] for i in range(6)]
RAISED_DOOR_ZONE_1F = box(33.0, 28.3, 36.7, 40.1).buffer(.12)
# 1F: the slanted walls round the stage void (挑空) were raster teeth; now true rotated boxes (user 2026-11-25). (a, b, half thickness)
FLOOR_DIAGS = {'1': [((6.78, 23.05), (5.0, 24.82), .07), ((5.03, 36.45), (6.55, 37.96), .07),
                      ((34.55, 33.55), (35.06, 34.06), .065), ((35.06, 36.99), (34.55, 37.5), .065)]}   # 放映室 corners; the stage-edge line (5.9,25.7) is not a wall (2026-12-23)
STAGE_VOID_1F = [1.45, 24.95, 6.5, 36.3]   # nothing stands inside the void between the stage and the 2F level except what the plan draws on its rim
RAMP_EAST_WALL = [7.05, 60.1, 7.45, 62.4]   # driveway east wall (user 2026-11-25): one continuous full-height wall, no gap above/between the old low sills
RAISED_DOOR_ZONE = unary_union([Polygon(PREP_BOT), Polygon(PREP_TOP), Polygon(STAGE_POLY), box(4.95, 40.7, 6.8, 42.5)]).buffer(.12)   # floors at stage height (+0.8): doors there are raised with the floor
def hall_ceiling(slab):
    """Suspended ceiling over B05's double height: the 1F holes over the seating and the stage, closed over the thin edge between them."""
    holes = [Polygon(h) for p in getattr(slab, 'geoms', [slab]) for h in p.interiors]
    holes = [h for h in holes if h.area > 30 and h.bounds[0] < 8]
    return unary_union(holes).buffer(.15, join_style=2)


# B1: ceiling drops boxed in under the S05 sidewalk, which dips to 0.94 m below 1F over the northeast toilet and B01 (x0, y0, x1, y1, bottom, top).
BULKHEADS_B1 = [[63.7, 58.76, 64.55, 64.135, 2.6, 2.76], [63.68, 58.76, 63.76, 64.135, 2.6, 2.995], [59.125, 63.42, 64.55, 64.135, 2.6, 2.76], [59.125, 63.4, 63.7, 63.48, 2.6, 2.995], [58.5, 63.45, 58.95, 66.46, 2.6, 2.76], [58.48, 63.45, 58.56, 66.46, 2.6, 2.995], [7.45, 61.9, 7.7, 61.957, 0, 3.0]]   # last: paint over the brick edge in the B03 corner
HALL_OPEN_1F = [6.6, 20.7, 21.4, 40.3]   # no 1F slab or partitions over the seating; the stage void is the plan void (挑空). The current 1F sheet (2026-11-19) shows 演講廳空調機房 and 118 全家超商A區 as 1F rooms west of it.
HALL_CLEAR_B1 = [6.4, 20.8, 21.1, 40.2]  # seating volume on B1 (B05 rows, B04 under the rake)
FREE = {'classroom', 'office', 'library', 'hall', 'corridor', 'toilet', 'stair', 'service', 'mech', 'balcony', 'plaza', 'unknown', 'garage'}
OPEN_TO = {'corridor', 'plaza', 'garage'}
WINDOWED = {'classroom', 'office', 'library', 'hall', 'service', 'mech', 'unknown', 'corridor', 'toilet', 'stair'}
WALL_BAND = .25
# Stair cores: switchback entrance end and the door read from the drawings (side, position along it).
STAIR = {'甲梯': {'entrance': 'y1', 'door': ('y1', .5, 1.6)}, '乙梯': {'entrance': 'x0', 'door': ('x0', .5, 1.4)},
         '丙梯': {'entrance': 'x0', 'door': ('x0', .5, 1.4)}, '丁梯': {'entrance': 'y1', 'door': ('x0', .82, 1.1)}}
# 己梯 (user 2026-11-18 "己梯要蓋"): open straight stair from the 1F ±0 paving (y55.3) up to the 2F plaza (y48.7);
# the 2F floor is open over it and its top opens onto the plaza.
DRIVE_CLEAR_B1 = [1.76, 59.3, 7.04, 60.5]   # garage mouth: no wall across the driveway ramp (2026-11-22)
# User 2026-11-23: the driveway floor is a real slope from the garage mouth (B1 floor) down to the sidewalk-tile pad at the road
# (y66.6). Measured in the running game: B1 floor top 35.449, pad top 35.129 -> drop 0.32 m (scripts/ + interior.js ramp mesh).
RAMP_SLOPE = {'rect': [1.76, 60.5, 7.07, 66.6], 'tileFrom': 99, 'drop': -1.05}   # default only: interior.js re-measures it from the live road height; negative = the ramp climbs to the road
DRIVE_OPEN_B1 = [1.75, 59.62, 7.07, 62.3]   # driveway ramp aisle: open to the sky (no ceiling), 2026-11-22
VOID_CLEAR_2F = [16.3, 58.2, 21.2, 66.8]   # 2F corner void (挑空): no outer walls on the west and south sides, only the corner column (user 2026-11-22 photo)
# 己梯 (stair x19.32-21.44, y48.65-53.08, fixed) against the wall north of it: 1F toilet wall at x21.95 and the 2F meeting-room wall at x21.45.
STAIR_WALL_FILL = {'2': [[21.45, 48.6, 21.5, 53.1]]}   # 1F: the drawn wall x21.35–21.5 already meets the stair (user 2026-11-24)
OPEN_2F = [19.0, 46.3, 21.45, 55.4]     # walls cleared (top landing opens onto the plaza)
# Open (semi-outdoor) outline edges, no wall (user 2026-11-19): 2F west of 己梯 between the two columns opens onto
# the upper plaza walkway.
OPEN_EDGES = {'1': [[59.3, 20.1, 60.78, 20.6], [61.0, 20.8, 61.6, 26.2], [61.3, 25.6, 64.7, 26.2], [64.1, 25.7, 64.7, 30.25]],   # 1F: open arcade outside 郵局 and the east lobby (only a column is drawn there; the user's editor strokes asked for it too)
              '2': [[16.2, 46.85, 16.9, 55.05]]}
VOID_NORTH_2F = [16.3, 57.6, 21.34, 58.3]   # 2F 挑空 north edge: the plan draws the plaza parapet running on here, not a wall (street photo 2012-03, user 2026-12-24)
SEMI_OPEN_2F = [16.0, 46.0, 21.5, 67.0]     # 2F under the overhang beside 己梯 and the 挑空: outdoors, so brick walls, daylight tiles and no suspended ceiling
# 2F slab open over the flight; its south-west edge is the drawn S-curved parapet.
HOLE_2F = [[19.0, 48.7], [21.45, 48.7], [21.45, 55.4], [21.2, 55.34], [20.88, 55.05], [20.72, 54.7], [20.6, 54.4], [20.4, 54.05], [20.1, 53.8], [19.8, 53.63], [19.45, 53.46], [19.2, 53.15], [19.0, 52.8]]  # B05 演講廳 double door to the south 門廳
# Entrances on the 1F outline (drawing metres): north lobby, corridor south end, east main lobby, two west-lobby doors.
HALL803_X = [28.69, 29.70, 30.69, 31.70, 32.70, 33.69, 34.71]   # 8F 803 階梯教室: the drawn risers; 12 cm each is estimated (as in 108)
# the drawn platform outline: two corner cuts joined to the straight front by arcs; its height is estimated
HALL803_STAGE = [(24.16, 58.55), (25.12, 59.54), (25.36, 59.86), (25.51, 60.22), (25.57, 60.61), (25.57, 63.49), (25.51, 63.91), (25.36, 64.27), (25.12, 64.57), (24.16, 65.56)]
HALL803_TREADS = [[x_, 57.90, (HALL803_X + [36.36])[i_ + 1], 66.42, round(.12 * (i_ + 1), 3)] for i_, x_ in enumerate(HALL803_X)]
MANUAL_EXITS = {'B': [[[1.9, 66.6], [6.95, 66.6]]],   # 車道入口 (ramp mouth)
                '1': [[[11.35, 17.27], [11.35, 18.80]],   # 演講廳門廳 to the plaza nook: the whole drawn double door, kept shut (user 2026-12-24)
                      [[64.4, 26.6], [64.4, 29.4]], [[26.17, 55.4], [26.17, 57.5]], [[36.6, 66.6], [42.7, 66.6]],
                      [[6.7, 46.3], [8.45, 46.3]], [[11.4, 50.25], [13.35, 50.25]]],   # west lobby + 全家超商B區 south automatic door (user 2026-11-28)
                # 2F: balcony doors onto the plaza walkway, corridor west end onto the plaza.
                '2': [[[33.4, 26.6], [33.4, 29.8]], [[16.5, 55.4], [16.5, 57.5]],
                      [[36.62, 30.4], [38.58, 30.4]]]}   # the drawn 2 m opening from the 陽台 to the roof garden (2026-12-24)

allb = unary_union(list(OUTLINE.values())).bounds
ox, oy = allb[0] - 1, allb[1] - 1
W, H = int((allb[2] - allb[0] + 2) / CELL) + 1, int((allb[3] - allb[1] + 2) / CELL) + 1
xs_grid, ys_grid = np.arange(W)[None, :], np.arange(H)[:, None]
def to_px(p): return [int(round((p[0] - ox) / CELL)), int(round((p[1] - oy) / CELL))]
def mask_of(polys, evenodd=False):
    m = np.zeros((H, W), np.uint8)
    if evenodd:
        for p in polys:
            t = np.zeros_like(m); cv2.fillPoly(t, [np.array([to_px(q) for q in p], np.int32)], 1); m ^= t
    else: cv2.fillPoly(m, [np.array([to_px(q) for q in p], np.int32) for p in polys if len(p) > 2], 1)
    return m
def poly_mask(P):
    parts = [P] if P.geom_type == 'Polygon' else list(P.geoms)
    m = np.zeros((H, W), np.uint8)
    for p in parts:
        cv2.fillPoly(m, [np.array([to_px(q) for q in p.exterior.coords], np.int32)], 1)
        for h in p.interiors: cv2.fillPoly(m, [np.array([to_px(q) for q in h.coords], np.int32)], 0)
    return m
def rect_mask(r):
    m = np.zeros((H, W), np.uint8); a = to_px(r[:2]); b = to_px(r[2:]); m[max(a[1], 0):b[1] + 1, max(a[0], 0):b[0] + 1] = 1; return m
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
def near(m, r=.35): return cv2.distanceTransform((1 - m).astype(np.uint8), cv2.DIST_L2, 3) * CELL <= r
disk = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
# Fine wall output (user 2026-11-24: wall thicknesses did not match the drawing). The 0.1 m raster above decides
# topology (doors, rooms, sealing, furniture); the emitted wall boxes are redrawn on a 0.025 m grid so every wall
# drawn on the sheet keeps the sheet's own thickness instead of growing to whole 0.1 m cells (+0.02 m buffer).
FS = 4; FINE = CELL / FS; fox, foy = ox - CELL / 2, oy - CELL / 2
def up(m): return np.repeat(np.repeat(m.astype(np.uint8), FS, 0), FS, 1)
def fine_poly(P, m=None):
    m = np.zeros((H * FS, W * FS), np.uint8) if m is None else m
    tf = lambda c: np.array([[int(round(((x - fox) / FINE - .5) * 16)), int(round(((y - foy) / FINE - .5) * 16))] for x, y in c], np.int32)
    for g in ([P] if P.geom_type == 'Polygon' else list(getattr(P, 'geoms', []))):
        if g.is_empty or g.geom_type != 'Polygon': continue
        cv2.fillPoly(m, [tf(g.exterior.coords)], 1, shift=4)
        for h in g.interiors: cv2.fillPoly(m, [tf(h.coords)], 0, shift=4)
    return m
def fine_rects(mask):
    out, active = [], {}
    Hf, Wf = mask.shape
    for y in range(Hf + 1):
        runs = set()
        if y < Hf:
            row = mask[y]; d = np.diff(np.concatenate([[0], row.astype(np.int8), [0]]))
            runs = set(zip(np.nonzero(d == 1)[0].tolist(), (np.nonzero(d == -1)[0] - 1).tolist()))
        nxt = {r: active.pop(r, y) for r in runs}
        for (s_, e_), y0 in active.items(): out.append([round(fox + s_ * FINE, 3), round(foy + y0 * FINE, 3), round(fox + (e_ + 1) * FINE, 3), round(foy + y * FINE, 3)])
        active = nxt
    return out
def ring_coords(P): return [[round(x, 3), round(y, 3)] for x, y in list(P.exterior.coords)[:-1]]

# 乙梯 flights as drawn (user 2026-12-23): x of the first riser per floor and the going; eleven goings later the half landing begins.
YI_FLIGHT = {'B': (61.56, .26), '1': (61.79, .26), 'up': (61.52, .261)}
# The other three as drawn too (2026-12-24): first riser on the entrance side and the 26 cm going (they were stretched to 32-35 cm over the hall).
FLIGHT = {'乙梯': YI_FLIGHT, '甲梯': {'B': (50.35, .26), 'up': (50.67, .261)}, '丙梯': {'B': (49.27, .26), 'up': (48.97, .26)}, '丁梯': {'B': (8.47, .26), 'up': (8.75, .261)}}


def stair_layout(rect, entrance, first=None):
    x0, y0, x1, y1 = rect; along_x = entrance in ('x0', 'x1')
    L = (x1 - x0) if along_x else (y1 - y0); Wd = (y1 - y0) if along_x else (x1 - x0)
    per = 11; h = FLOOR_H / (2 * per)
    land = max(.9, min(1.4, (L - per * .26) / 2)); run = (L - 2 * land) / per; start = land
    if first: start = {'x0': first[0] - x0, 'x1': x1 - first[0], 'y0': first[0] - y0, 'y1': y1 - first[0]}[entrance]; run = first[1]; land = L - start - per * run
    def r(a0, a1, b0, b1):
        if along_x:
            ax = (x0 + a0, x0 + a1) if entrance == 'x0' else (x1 - a1, x1 - a0); return [ax[0], y0 + b0, ax[1], y0 + b1]
        ay = (y0 + a0, y0 + a1) if entrance == 'y0' else (y1 - a1, y1 - a0); return [x0 + b0, ay[0], x0 + b1, ay[1]]
    treads = [{'rect': r(start + i * run, start + (i + 1) * run, 0, Wd / 2), 'height': round((i + 1) * h, 4), 'flight': 0} for i in range(per)]
    treads.append({'rect': r(L - land, L, 0, Wd), 'height': round(per * h, 4), 'flight': -1})
    treads += [{'rect': r(L - land - (i + 1) * run, L - land - i * run, Wd / 2, Wd), 'height': round((per + 1 + i) * h, 4), 'flight': 1} for i in range(per)]
    return treads, r(start, L, 0, Wd), run, land, r(start, L - land, Wd / 2 - .06, Wd / 2 + .06)

plans = {f['key']: f for f in plan['floors']}
import zhili_rooms as ZR
import importlib.util as _ilu
_spec = _ilu.spec_from_file_location('zhili_walls', root / 'scripts/extract-zhili-walls.py'); EXTRACT = _ilu.module_from_spec(_spec); _spec.loader.exec_module(EXTRACT)
def line_raster(label):
    """Every drawn line of this floor's PDF on the generator grid (needs PyMuPDF)."""
    m = np.zeros((H, W), np.uint8)
    for q in EXTRACT.segments(label):
        cv2.line(m, tuple(to_px(q[:2])), tuple(to_px(q[2:])), 1, 1)
    return m
ROOMISH = {'classroom', 'office', 'service', 'mech', 'unknown', 'library'}
def relabel_rooms(k, spaces, closed, WF, O):
    """Rooms from the current sheet (user 2026-11-19, 1F): every region enclosed by the drawn walls and door leaves
    that holds a room number in the sheet's text becomes a room named by that text; the old plan's rooms (not
    corridors, halls, toilets, stairs) are replaced. Halls/corridors/toilets keep the plan's outlines."""
    import re
    m = closed.copy()
    for d in WF['doors']: m |= poly_mask(LineString([d['hinge'], d['closed']]).buffer(.06, cap_style=2))
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, disk(8))   # doorway gaps without a drawn leaf (<= 1.6 m) close a room too
    n, lab_r, st, _ = cv2.connectedComponentsWithStats((O & (1 - m)).astype(np.uint8), 4)
    words = {}
    for w in WF['labels']:
        px = to_px(w['at'])
        if 0 <= px[0] < W and 0 <= px[1] < H and lab_r[px[1], px[0]] > 0: words.setdefault(int(lab_r[px[1], px[0]]), []).append(w)
    keep_masks = np.zeros((H, W), np.uint8)
    for s in spaces:
        if s['type'] in ('hall', 'toilet', 'stair', 'elevator', 'void'): keep_masks |= s['mask']
    rooms = []
    isnum = lambda t: re.fullmatch(r'\d{3}(-\d)?', t)
    pieces = []
    for i, ws in words.items():
        nums = [w for w in ws if isnum(w['text'])]
        area = st[i, 4] * CELL * CELL; comp = (lab_r == i).astype(np.uint8)
        if not nums and 3 <= area <= 400 and (keep_masks[comp > 0] > 0).mean() <= .5:   # 郵局, 全家超商 A–C 區, 營繕組儲藏室
            pieces.append((comp, ws)); continue
        if not nums:   # unnumbered label inside a leaking region: the old plan room under its first word
            w0 = ws[0]; old = next((s for s in spaces if s['type'] in ROOMISH and s['mask'][to_px(w0['at'])[1], to_px(w0['at'])[0]]), None)
            if old is not None:
                piece = (old['mask'] & comp).astype(np.uint8); nn, pl = cv2.connectedComponents(piece, connectivity=4); j = pl[to_px(w0['at'])[1], to_px(w0['at'])[0]]
                if j: pieces.append(((pl == j).astype(np.uint8), [w for w in ws if pl[to_px(w['at'])[1], to_px(w['at'])[0]] == j]))
            continue
        if len(nums) == 1 and 3 <= area <= 400 and (keep_masks[comp > 0] > 0).mean() <= .5:
            pieces.append((comp, ws)); continue
        # Region leaks into the corridor or holds several rooms: take the old plan room under each number, cut by the
        # new walls, and give it the text lines below that number.
        for nw in nums:
            old = next((s for s in spaces if s['type'] in ROOMISH and s['mask'][to_px(nw['at'])[1], to_px(nw['at'])[0]]), None)
            if old is None: continue
            piece = (old['mask'] & comp).astype(np.uint8)
            nn, pl = cv2.connectedComponents(piece, connectivity=4); px = to_px(nw['at'])
            j = pl[px[1], px[0]]
            if j == 0: continue
            mine = [w for w in ws if pl[to_px(w['at'])[1], to_px(w['at'])[0]] == j and (not isnum(w['text']) or w is nw)]
            pieces.append(((pl == j).astype(np.uint8), mine))
    for comp, ws in pieces:
        ws = sorted(ws, key=lambda w: (round(w['at'][1], 0), w['at'][0]))
        num = next((w['text'] for w in ws if isnum(w['text'])), None)
        text = ''.join(w['text'] for w in ws if w['text'] != num)   # the sheet breaks names over lines (鋼琴練／習教室)
        kind = 'classroom' if '教室' in text or '研討室' in text else 'office'
        cs, _ = cv2.findContours(comp, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE); c = max(cs, key=cv2.contourArea)
        poly = [[round(ox + x * CELL, 3), round(oy + y * CELL, 3)] for x, y in c.reshape(-1, 2)]
        ys, xs = np.nonzero(comp)
        rooms.append({'name': f'{num} {text}' if num else text, 'num': num, 'type': kind, 'mask': comp, 'polys': [poly],
                      'anchor': [round(ox + xs.mean() * CELL, 3), round(oy + ys.mean() * CELL, 3)], 'source': 'current-sheet'})
    print(f'  {LABEL[k]} rooms from the current sheet:', ', '.join(r['name'] for r in rooms))
    return [s for s in spaces if s['type'] not in ROOMISH] + rooms
def fit_hall(rect, ink):
    """Fit a stair hall rect to this floor's drawn walls: march outward from inside the hall to the first wall on each
    side; a side with no wall nearby keeps the given edge."""
    x0, y0, x1, y1 = rect; out = list(rect); m = ink.copy()
    m[rect_mask([x0 + .45, y0 + .45, x1 - .45, y1 - .45]) > 0] = 0   # ignore the drawn divider / treads
    for i, (axis, sgn) in enumerate([(0, -1), (1, -1), (0, 1), (1, 1)]):
        hits = []
        for t in np.linspace(.25, .75, 7):
            p = [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]; p[axis] = rect[i] - sgn * .45
            for step in range(0, 12):
                q = list(p); q[axis] = p[axis] + sgn * step * CELL; px = to_px(q)
                if 0 <= px[0] < W and 0 <= px[1] < H and m[px[1], px[0]]: hits.append(q[axis] - sgn * CELL / 2); break
        if len(hits) >= 4: out[i] = round(float(np.median(hits)), 3)
    return out
GAP_REPORT = []
# User 2026-12-23 (3F–8F walls compared with their sheets): drawn wall ends between two doors and the slanted corner at 乙梯
# that the line reading leaves open (drawing metres, box or polygon).
_SLANT = [[55.69, 54.22], [55.84, 54.2], [56.75, 55.15], [56.75, 55.3], [56.68, 55.3], [55.69, 54.34]]
DRAWN_WALLS = {'2': [[48.85, 60.6, 49.02, 61.9], [55.69, 30.35, 55.84, 30.72]],   # 205's east wall (an old clearing stroke round the room name cut a hole in it) and the jamb of 211
               '1': [[6.87, 20.71, 23.74, 20.85], [11.13, 20.1, 11.83, 20.85], [16.13, 20.1, 16.83, 20.85], [21.13, 20.1, 21.83, 20.85], [1.42, 30.18, 1.76, 30.88],   # 演講廳
                     [16.14, 40.28, 16.27, 40.55], [44.5, 10.70, 45.8, 10.83], [44.5, 9.3, 44.63, 9.52], [44.39, 48.42, 44.53, 54.9], [55.7, 40.43, 56.0, 40.57], [60.8, 20.25, 61.3, 20.73],
                     [26.2, 54.9, 26.66, 55.6], [26.2, 57.42, 26.68, 57.8], [21.24, 54.9, 21.71, 55.6],   # columns beside the west entrance and 己梯
                     [8.45, 45.4, 8.65, 47.0], [59.07, 25.84, 59.23, 26.0]],
               '3': [[55.69, 30.35, 56.2, 30.6], [55.69, 30.35, 55.84, 30.75], [23.95, 55.15, 24.4, 55.3], [28.25, 57.67, 28.5, 57.8], [26.33, 57.67, 26.48, 58.1], [36.28, 57.67, 36.43, 58.1]],
               '4': [_SLANT, [55.69, 50.17, 56.0, 50.4], [55.69, 37.03, 56.0, 37.25], [29.98, 55.15, 30.32, 55.3]],
               '5': [_SLANT, [36.28, 57.67, 36.43, 58.1], [41.0, 30.26, 42.05, 30.46]],
               '6': [[55.69, 50.05, 55.84, 50.34], [55.69, 50.23, 56.05, 50.38], [26.33, 57.67, 26.48, 58.1], [36.28, 57.67, 36.43, 58.1]],
               '7': [[24.2, 55.15, 24.35, 55.3], [26.33, 57.67, 26.48, 58.1], [36.28, 57.67, 36.43, 58.1], [44.33, 57.67, 44.48, 58.1], [46.28, 57.67, 46.55, 57.8]],
               '8': [_SLANT, [55.69, 45.05, 55.84, 45.5], [55.69, 45.33, 56.75, 45.48], [55.69, 31.55, 55.84, 31.85], [55.69, 54.08, 55.84, 54.3], [55.69, 30.35, 56.7, 30.55], [55.69, 30.2, 55.84, 30.75], [55.69, 27.17, 55.84, 27.4], [55.69, 40.26, 55.84, 40.75], [46.58, 57.67, 46.85, 57.8]]}
# East lobby forecourt (user 2026-12-23, as drawn): the coarse tiles are level with 1F, the fine tiles are the S05 sidewalk, and the slanted lines between
# them are a stair of four risers. The sidewalk lies above 1F here (0.57 m at the north end of the stair falling evenly to 0.23 m at the south end), so it
# leads UP to the street; each tread follows that fall so every riser is even across its going. Kerb walls as drawn hold the sidewalk north and south of it.
ARCADE_Y = (25.08, 30.32)                                                   # stair / forecourt between the two drawn kerbs
ARCADE_LINES = [(63.46, 64.39), (63.855, 64.79), (64.235, 65.16), (64.615, 65.545)]   # x of the four drawn lines at those two y
ARCADE_TOP = (.568, .235)                                                   # sidewalk above 1F along the outer line
ARCADE_KERB = [([61.18, 20.73, 61.31, 22.5], .84), ([61.18, 22.5, 61.31, 25.08], .8)]
ARCADE_STAIR = Polygon([(ARCADE_LINES[0][0], ARCADE_Y[0]), (ARCADE_LINES[0][1], ARCADE_Y[1]), (66, ARCADE_Y[1]), (66, ARCADE_Y[0])])
def arcade_site():
    """Drawing-frame walk triangles, painted groups, kerb boxes and the ring where sidewalk paving and terrain give way."""
    (ya, yb), walk, tile, tread, riser = ARCADE_Y, [], [], [], []
    def quad(a, b, c, d): return [[a, b, c], [a, c, d]]
    n = 4; at = lambda i, k: (ARCADE_LINES[i][k], (ya, yb)[k]); h = lambda j, k: round(ARCADE_TOP[k] * j / n, 4)
    x25 = ARCADE_LINES[0][0] + (25.8 - ya) / (yb - ya) * (ARCADE_LINES[0][1] - ARCADE_LINES[0][0])
    tile += quad([61.3, ya, 0], [ARCADE_LINES[0][0], ya, 0], [round(x25, 3), 25.8, 0], [61.3, 25.8, 0])   # the strip of forecourt outside the tower outline
    for i in range(n):
        (x0, y0), (x1, y1) = at(i, 0), at(i, 1)
        riser += quad([x0, y0, h(i, 0) - .02], [x1, y1, h(i, 1) - .02], [x1, y1, h(i + 1, 1)], [x0, y0, h(i + 1, 0)])
        if i < n - 1:
            (u0, v0), (u1, v1) = at(i + 1, 0), at(i + 1, 1)
            tread += quad([x0, y0, h(i + 1, 0)], [u0, v0, h(i + 1, 0)], [u1, v1, h(i + 1, 1)], [x1, y1, h(i + 1, 1)])
    walk = tile + tread
    boxes = [{'r': [61.18, 24.98, 64.82, 25.08], 'y': [-.3, .8], 'm': 'trim'}, {'r': [61.18, 24.98, 64.82, 25.08], 'y': [-.3, 1.3], 'block': True},   # guard: nobody steps down over the kerb
             {'r': [64.4, 30.32, 65.55, 30.43], 'y': [-.3, .3], 'm': 'trim'}]
    cut = [[61.1, 25.03], [ARCADE_LINES[3][0] - .009, 25.03], [ARCADE_LINES[3][1] + .009, 30.37], [64.35, 30.37], [64.35, 30.55], [61.1, 30.55]]   # up to the wall face at y30.46
    return walk, [{'m': 'tile', 't': tile}, {'m': 'tread', 't': tread}, {'m': 'riser', 't': riser}], boxes, cut
# 2026-12-23 (user: 1F walls are still misread): (rect, sill, head, panes). Entrance side panels, 郵局 east window wall, 114, 106-2 and the 放映室 window (its floor is raised).
GLAZED = {'1': [([36.42, 64.27, 38.8, 64.39], .1, 2.4, 3), ([42.05, 64.27, 44.38, 64.39], .1, 2.4, 3), ([59.09, 20.72, 59.2, 25.85], .9, 2.4, 3),
                ([26.87, 40.16, 28.05, 40.29], .9, 2.4, 1), ([44.52, 45.25, 44.65, 46.08], .9, 2.4, 1), ([34.99, 34.57, 35.12, 36.48], 1.9, 2.85, 1),
                ([16.37, 48.03, 18.63, 48.16], .9, 2.4, 3)]}   # last: three-pane window north of 己梯 (user 2026-12-23: the sheet decides; it replaces two hand-drawn doors)
# Main entrances. All are glass doors (user 2026-12-23), leaves and posts as drawn: north and south two double doors, east single + double + single.
GLASS_DOORS = {'1': [{'a': [11.49, 17.24], 'b': [11.49, 18.84], 'locked': True},   # plaza nook: kept shut behind the lowered roller grille (user 2026-12-24)
                     {'a': [28.32, 15.74], 'b': [29.79, 15.74], 'locked': False}, {'a': [29.89, 15.74], 'b': [31.38, 15.74], 'locked': False},
                    {'a': [38.88, 64.35], 'b': [40.37, 64.35], 'locked': False}, {'a': [40.45, 64.35], 'b': [42.03, 64.35], 'locked': False},   # south and east entrances: glass too (user 2026-12-23)
                    {'a': [59.15, 26.58], 'b': [59.15, 27.40], 'locked': False, 'single': True}, {'a': [59.15, 27.50], 'b': [59.15, 29.07], 'locked': False}, {'a': [59.15, 30.11], 'b': [59.15, 29.17], 'locked': False, 'single': True}]}
DOOR_POSTS = {'1': [[29.79, 15.68, 29.89, 15.80], [40.37, 64.29, 40.45, 64.41], [59.10, 27.40, 59.20, 27.50], [59.10, 29.07, 59.20, 29.17]]}
# ... and the slabs built between an open door leaf and the wall behind it (nothing is drawn there).
LEAF_BLOBS = {'1': [[16.27, 45.7, 16.5, 46.08], [16.39, 47.55, 16.5, 47.9], [16.39, 48.3, 16.5, 48.6], [23.5, 46.29, 23.8, 46.5],
                    [37.8, 30.47, 38.12, 30.98], [37.8, 39.82, 38.12, 40.32], [23.15, 20.87, 23.36, 21.3], [23.15, 39.7, 23.36, 40.15],   # tier lines of 108 and 演講廳
                    [53.345, 47.05, 53.62, 47.36], [15.7, 40.33, 16.72, 40.62], [42.0, 48.1, 44.35, 48.4]],   # hydrant box, bits at the shop door, a doubled wall behind the lift
              '2': [[55.86, 30.61, 56.7, 30.9]],
              '3': [[16.68, 54.85, 17.4, 55.14], [16.68, 55.32, 17.19, 55.75], [26.05, 57.83, 26.31, 58.3], [26.5, 57.83, 26.72, 58.3], [26.05, 54.3, 26.31, 54.87], [26.5, 54.3, 26.72, 54.87], [44.52, 54.2, 44.85, 54.87], [55.86, 30.62, 56.6, 30.8], [55.86, 40.6, 56.6, 40.8]],
              '4': [[31.05, 54.3, 31.31, 54.87], [44.52, 54.2, 44.85, 54.87], [55.86, 44.95, 56.7, 45.25]],
              '5': [[x0, 54.3, x1, 54.87] for x0, x1 in ((21.05, 21.31), (26.05, 26.31), (31.05, 31.31), (35.95, 36.26))] + [[x - .3, 57.83, x, 58.7] for x in (26.31, 31.31)] + [[55.86, 45.05, 56.7, 45.25], [55.86, 50.42, 56.7, 50.65], [52.3, 50.0, 52.88, 50.21]],
              '6': [[55.86, 26.02, 56.7, 26.35], [55.86, 50.0, 56.7, 50.22]],
              '7': [[21.05, 54.3, 21.31, 54.87], [31.05, 54.3, 31.31, 54.87], [26.05, 54.3, 26.31, 54.87], [35.95, 54.3, 36.26, 54.87], [55.86, 26.02, 56.7, 26.35], [55.86, 30.6, 56.6, 30.8]],
              '8': [[35.95, 54.3, 36.26, 54.87], [55.86, 30.58, 56.7, 30.8], [55.2, 26.02, 55.67, 26.35], [55.86, 26.02, 56.75, 26.35], [55.86, 40.1, 56.7, 40.37], [55.86, 40.57, 56.7, 40.8]]}
UPPER_WALLS = [[44.36, 53.15, 44.5, 54.7], [58.64, 57.67, 58.79, 58.35]]   # behind the water dispenser of the south lift bank, and the corner of the southeast 女廁
WALLS = json.loads((root / 'buildings/zhili/walls.json').read_text())['floors']
INNER_WINDOW = (1.1, 2.25)   # corridor windows: sill and head above the floor, head level with the door heads (not on the drawings; confirmed by the user 2026-12-23)
def fill_door_gaps(rects, door_lines, others, report=None, label=''):
    """User 2026-11-25: a door frame must meet the wall beside it. Where a wall lies within 0.8 m of a door end along the same wall line but a gap is left
    (raster cut, clearance, thin lintel strips), fill it with a wall as thick as that neighbouring wall, so its faces stay flush with the wall (no recess).
    Larger gaps are only reported: they are usually real openings."""
    def cov(R, x, y): return any(r[0] - 1e-6 <= x <= r[2] + 1e-6 and r[1] - 1e-6 <= y <= r[3] + 1e-6 for r in R)
    R = list(rects) + list(others); add = []
    for (A, B) in door_lines:
        vert = abs(A[0] - B[0]) < abs(A[1] - B[1]); c = A[0] if vert else A[1]
        lo, hi = sorted((A[1], B[1])) if vert else sorted((A[0], B[0]))
        for end, sg in ((lo, -1), (hi, 1)):
            hit = None
            for k in range(0, int(2.6 / .0125)):
                t = end + sg * k * .0125; pt = (c, t) if vert else (t, c)
                if any((min(q[0][1], q[1][1]) - .1 <= t <= max(q[0][1], q[1][1]) + .1 and abs(q[0][0] - c) < .5) if vert else (min(q[0][0], q[1][0]) - .1 <= t <= max(q[0][0], q[1][0]) + .1 and abs(q[0][1] - c) < .5)
                       for q in door_lines if q is not (A, B) and not (q[0] == A and q[1] == B)) and k * .0125 > .02: break   # another door starts here
                if cov(R, *pt): hit = k * .0125; break
            if hit is None or hit <= .04: continue
            if hit > .8:
                if report is not None and hit <= 2.6: report.append((label, [round(v, 2) for v in A], [round(v, 2) for v in B], round(end, 2), round(hit, 2)))
                continue
            t_hit = end + sg * (hit + .02); span = []
            for k in range(-40, 41):
                cc = c + k * .0125; pt = (cc, t_hit) if vert else (t_hit, cc)
                if cov(R, *pt): span.append(cc)
            seg = [v for v in span if abs(v - c) < .4]
            if not seg: continue
            c0, c1 = min(seg), max(seg); a0, a1 = sorted((end, end + sg * (hit + .01)))
            add.append([round(c0, 3), round(a0, 3), round(c1, 3), round(a1, 3)] if vert else [round(a0, 3), round(c0, 3), round(a1, 3), round(c1, 3)])
    return add
def snap_doors(doors, edits):
    """User 2026-11-25: doors sit square in their wall. Drawn swing arcs give hinge->closed chords a degree or three off axis (and two leaves of one
    double door, or doors side by side in one wall, disagree by a few cm), so every chord is made exactly axis-aligned, doors that share a wall line
    take one common wall coordinate, and a drawn door that sits on top of a hand-placed one (front and back of the same opening) is dropped."""
    out = []
    for d in doors:
        h, c = np.array(d['hinge'], float), np.array(d['closed'], float); v = c - h
        if abs(v[0]) < abs(v[1]): cross = (h[0] + c[0]) / 2; h[0] = c[0] = cross; axis = 'x'
        else: cross = (h[1] + c[1]) / 2; h[1] = c[1] = cross; axis = 'y'
        out.append({**d, 'hinge': h.tolist(), 'closed': c.tolist(), '_axis': axis})
    manual = [(np.array(e['a'], float), np.array(e['b'], float)) for e in edits if e['kind'] == 'door']
    def seg(d):
        i = 1 if d['_axis'] == 'x' else 0; lo, hi = sorted((d['hinge'][i], d['closed'][i])); j = 1 - i; return i, lo, hi, d['hinge'][j]
    keep = []
    for d in out:
        i, lo, hi, cross = seg(d); dup = False
        for a_, b_ in manual:   # a hand-placed door in the same wall line and overlapping span replaces the drawn one
            ax = 'x' if abs(b_[0] - a_[0]) < abs(b_[1] - a_[1]) else 'y'
            if ax != d['_axis']: continue
            l2, h2 = sorted((a_[i], b_[i])); c2 = a_[1 - i]
            if abs(c2 - cross) < .6 and min(hi, h2) - max(lo, l2) > .3 * min(hi - lo, h2 - l2): dup = True; break
        d['_dup'] = dup; keep.append(d)   # flagged, not removed: exterior-entrance detection still reads the drawn arc
    out = keep; par = list(range(len(out)))
    def find(i):
        while par[i] != i: par[i] = par[par[i]]; i = par[i]
        return i
    for a in range(len(out)):
        for b in range(a + 1, len(out)):
            if out[a]['_axis'] != out[b]['_axis']: continue
            i, la, ha, ca = seg(out[a]); _, lb, hb, cb = seg(out[b])
            if abs(ca - cb) < .35 and max(la, lb) - min(ha, hb) < .3: par[find(a)] = find(b)   # side by side (or overlapping) in one wall line
    groups = {}
    for a in range(len(out)): groups.setdefault(find(a), []).append(a)
    for g in groups.values():
        i0 = out[g[0]]['_axis']; ci = 0 if i0 == 'x' else 1; mean = float(np.mean([out[a]['hinge'][ci] for a in g]))
        for a in g: out[a]['hinge'][ci] = out[a]['closed'][ci] = round(mean, 3)
    return out
# Manual wall / door / opening edits by the user (致理牆門編輯器), grouped by floor label.
OVERRIDES = {}
for _ed in json.loads((root / 'buildings/zhili/overrides.json').read_text()).get('edits', []): OVERRIDES.setdefault(_ed['floor'], []).append(_ed)
for _fl in ('1F', '2F', '3F', '4F', '5F', '6F', '7F', '8F'):   # glazed bay beside 乙梯 (user 2026-11-24 / 2026-11-29)
    for _i, (_a, _b, _n) in enumerate(BAY_GLASS): OVERRIDES.setdefault(_fl, []).append({'id': f'bay-{_fl}-{_i}', 'floor': _fl, 'kind': 'window', 'a': _a, 'b': _b, 'normal': _n, 'sill': .12, 'head': FLOOR_H - .3})
# All toilets (user 2026-12-23: 2F–8F identical; 1F and B1 with the same recess entrance and fittings) come from scripts/zhili_toilets.py; editor strokes still win.
for _fl in WC.FLOORS: OVERRIDES[_fl] = WC.edits(_fl) + OVERRIDES.get(_fl, [])
TYPICAL = {}
for s in plans['4']['spaces']:
    if s['type'] == 'stair' and s['name'] in STAIR:
        m = mask_of(s['polys']) & poly_mask(TOWER.buffer(-WALL_BAND)); ys, xs = np.nonzero(m); TYPICAL[s['name']] = cell_rect(xs.min(), ys.min(), xs.max(), ys.max())

def floor_spaces(k, inner):
    out = []
    for s in plans[k]['spaces']:
        if s['type'] in ('planter', 'steps', 'drive', 'void') and s['type'] != 'void' or not s['polys']: continue
        m = mask_of(s['polys'], evenodd=s['type'] == 'garage') & inner
        if m.sum() >= 30: out.append({**s, 'mask': m})
    # Hairlines drawn across one space (floor patterns, dashed lines) split it into pieces whose 0.1 m gap would
    # become a wall (user 2026-11-19: a wall across the 1F corridor). Close such gaps inside each space, without
    # growing into any other space.
    allm = np.zeros((H, W), np.uint8)
    for s in out: allm |= s['mask']
    for s in out:
        r = 5 if s['type'] in OPEN_TO else 3
        closed = cv2.morphologyEx(s['mask'], cv2.MORPH_CLOSE, np.ones((r, r), np.uint8)) & inner
        s['mask'] = closed & ~(allm & (1 - s['mask'])).astype(bool)
        s['mask'] = s['mask'].astype(np.uint8)
    return out

def window_plan(k, O, spaces, skip):
    """Windows along outline edges where a windowed room meets the facade (drawing metres)."""
    lab = np.zeros((H, W), np.int32)
    for i, s in enumerate(spaces, 1): lab[s['mask'] > 0] = i
    P = OUTLINE[k]; coords = list(P.exterior.coords); orient = 1 if P.exterior.is_ccw else -1
    wins = []
    for (ax, ay), (bx, by) in zip(coords, coords[1:]):
        L = abs(bx - ax) + abs(by - ay)
        if L < 1.6: continue
        tx, ty = (bx - ax) / L, (by - ay) / L; nx, ny = ty * orient, -tx * orient  # outward normal
        probe = []
        for t in np.arange(.3, L - .3, .1):
            q = [ax + tx * t - nx * .6, ay + ty * t - ny * .6]; px = to_px(q)
            i = lab[px[1], px[0]] if 0 <= px[0] < W and 0 <= px[1] < H else 0
            probe.append((t, i))
        runs = []
        for t, i in probe:
            if runs and runs[-1][2] == i and abs(t - runs[-1][1] - .1) < 1e-6: runs[-1][1] = t
            else: runs.append([t, t, i])
        for t0, t1, i in runs:
            if not i: continue
            s = spaces[i - 1]
            if s['type'] not in WINDOWED: continue
            span = t1 - t0
            small = s['type'] in ('toilet', 'stair')
            if span < (1.2 if small else 1.8): continue
            n = max(1, int(round((span - .6) / (2.4 if small else 3.2))))
            pitch = span / n; width = min(.9 if small else 2.0, pitch - .7)
            for j in range(n):
                c = t0 + pitch * (j + .5); a = [ax + tx * (c - width / 2), ay + ty * (c - width / 2)]; b = [ax + tx * (c + width / 2), ay + ty * (c + width / 2)]
                mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
                if any(Polygon(e).buffer(.6).contains(Polygon([(mid[0] - .01, mid[1] - .01), (mid[0] + .01, mid[1] - .01), (mid[0], mid[1] + .01)])) for e in skip): continue
                sill, head = (1.5, 2.3) if s['type'] == 'toilet' else (.9, 2.4)
                wins.append({'a': [round(v, 3) for v in a], 'b': [round(v, 3) for v in b], 'normal': [nx, ny], 'sill': sill, 'head': head})
    return wins

def sheet_windows(k, spaces, skip):
    """Facade windows where the sheet draws them (user 2026-12-23, replacing the evenly spaced window_plan): each window symbol
    within 0.5 m of a parallel outline edge, moved onto that edge. Sill and head are not on the plan (model values)."""
    P = OUTLINE[k]; coords = list(P.exterior.coords); orient = 1 if P.exterior.is_ccw else -1; wins = []
    for (ax, ay), (bx, by) in zip(coords, coords[1:]):
        L = math.hypot(bx - ax, by - ay)
        if L < .8 or min(abs(bx - ax), abs(by - ay)) > .05: continue
        tx, ty = (bx - ax) / L, (by - ay) / L; nx, ny = ty * orient, -tx * orient; runs = []
        for w in WALLS[LABEL[k]].get('frames', []):
            q = [((x - ax) * tx + (y - ay) * ty, (x - ax) * nx + (y - ay) * ny) for x, y in (w['a'], w['b'])]
            if abs(q[0][1] - q[1][1]) > .1 or abs(q[0][1]) > .5: continue
            t0, t1 = max(.12, min(q[0][0], q[1][0])), min(L - .12, max(q[0][0], q[1][0]))
            if t1 - t0 >= .45: runs.append([t0, t1])
        joined = []
        for t0, t1 in sorted(runs):
            if joined and t0 < joined[-1][1] + .15: joined[-1][1] = max(t1, joined[-1][1])
            else: joined.append([t0, t1])
        for t0, t1 in joined:
            n = max(1, round((t1 - t0) / 1.9))
            for j in range(n):
                u0, u1 = t0 + (t1 - t0) * j / n, t0 + (t1 - t0) * (j + 1) / n; a, b = [ax + tx * u0, ay + ty * u0], [ax + tx * u1, ay + ty * u1]
                if any(Polygon(e).buffer(.6).contains(Point((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) for e in skip): continue
                wins.append({'a': [round(v, 3) for v in a], 'b': [round(v, 3) for v in b], 'normal': [nx, ny], 'sill': .9, 'head': 2.4})
    return wins

floors_out, stairs_by_floor, facade = [], {}, {}
for k in ALL_FLOORS:
    Pk = OUTLINE[k]; O = poly_mask(Pk); inner = cv2.erode(O, np.ones((2 * int(WALL_BAND / CELL) + 1,) * 2, np.uint8)); band = O & (1 - inner)
    spaces = floor_spaces(k, inner)
    if k not in ORDER:  # solid floors: facade windows only
        facade[LABEL[k]] = [w for w in window_plan(k, O, [s for s in spaces if s['type'] != 'void'], []) if not BAY.buffer(.05).contains(Point((w['a'][0] + w['b'][0]) / 2, (w['a'][1] + w['b'][1]) / 2))] + \
                           []   # the bay glass of 3F–8F is cut into the hollowed 乙梯 hall (upperFloors)
        continue
    free = np.zeros((H, W), np.uint8); solid = np.zeros((H, W), np.uint8); void = np.zeros((H, W), np.uint8)
    for s in spaces:
        if s['type'] == 'elevator': ys, xs = np.nonzero(s['mask']); solid[ys.min():ys.max() + 1, xs.min():xs.max() + 1] = 1
        elif s['type'] == 'void': void |= s['mask']
        elif s['type'] in FREE: free |= s['mask']
    lab = np.zeros((H, W), np.int32)
    for i, sp in enumerate(spaces, 1):
        if sp['type'] in FREE: lab[sp['mask'] > 0] = i
    # Walls and doors read straight from the drawing's line work (scripts/extract-zhili-walls.py -> walls.json):
    # every drawn double line is a wall, every swing arc is a door, gaps without a leaf stay open (user 2026-11-19).
    WF = {**WALLS[LABEL[k]], 'doors': snap_doors(WALLS[LABEL[k]]['doors'], OVERRIDES.get(LABEL[k], []))}
    ink = np.zeros((H, W), np.uint8)
    for ring, holes in zip(WF['walls'], WF['wallHoles']):
        if len(ring) > 2: ink |= poly_mask(Polygon(ring, [h for h in holes if len(h) > 2]).buffer(.02, join_style=2))
    ink &= O
    ink_fine = np.zeros((H * FS, W * FS), np.uint8)
    for ring, holes in zip(WF['walls'], WF['wallHoles']):
        if len(ring) > 2: fine_poly(Polygon(ring, [h for h in holes if len(h) > 2]).buffer(0), ink_fine)
    ink_sheet = ink.copy()   # rooms are named from the sheet's own complete line work
    if LABEL[k] in WC.FLOORS:   # the toilets are drawn from one measured layout; each sheet's own (few cm shifted) lines would double the walls
        for r in WC.layout(LABEL[k]).ink: ink &= 1 - rect_mask(r); fz_ = np.zeros_like(ink_fine); fine_poly(box(*r), fz_); ink_fine &= 1 - fz_
    walls = (ink | band | solid) & O
    doors = np.zeros((H, W), np.uint8); door_list = []
    if WF.get('labels') and k != 'B':   # B1 (current sheet) labels are mostly curves; keep plan.json rooms
        spaces = relabel_rooms(k, spaces, ink_sheet | band | solid, WF, O)
    space_polys = [(sp, unary_union([Polygon(q).buffer(0) for q in sp['polys'] if len(q) > 2])) for sp in spaces if sp['type'] in FREE]
    def space_at(q):   # smallest plan space containing q (the corridor polygon wraps around the rooms)
        hits = [(g.area, i) for i, (sp, g) in enumerate(space_polys) if g.buffer(.15).contains(Point(*q))]
        return space_polys[min(hits)[1]][0] if hits else None
    toilet_polys = [g for sp, g in space_polys if sp['type'] == 'toilet']; toilet_doors = []
    for d in WF['doors']:
        if d.get('_dup'): continue   # a hand-placed door already stands in this opening
        h, c, o = np.array(d['hinge']), np.array(d['closed']), np.array(d['open'])
        mid = (h + c) / 2; nrm = (o - h) / max(np.hypot(*(o - h)), 1e-6)
        if any(e_['kind'] == 'nodoor' and e_['rect'][0] <= mid[0] <= e_['rect'][2] and e_['rect'][1] <= mid[1] <= e_['rect'][3] for e_ in OVERRIDES.get(LABEL[k], [])): continue   # user: drawn swing that is a stall front, not a room door
        def side(sg):   # first room met walking 0.6–1.6 m into that side (plan outlines stop short of some walls)
            hits = [space_at(mid + sg * nrm * t) for t in (.6, 1.0, 1.6)]
            return next((sp for sp in hits if sp and sp['type'] not in OPEN_TO), None) or next((sp for sp in hits if sp), None)
        sides = [side(1), side(-1)]
        # User 2026-11-19: toilets are not built for now — their doors are walled up and the rooms sealed below.
        if k != 'B' and not (k in BUILT_TOILETS and BUILT_TOILETS[k].contains(Point(*mid))) and (any(sp and sp['type'] == 'toilet' for sp in sides) or (not any(sides) and any(g.buffer(1.0).contains(Point(*mid)) for g in toilet_polys))):
            toilet_doors.append((h, c)); continue
        room = next((sp for sp in sides if sp and sp['type'] not in OPEN_TO), None) or next((sp for sp in sides if sp), None)
        if room is None or not Pk.buffer(.3).contains(Point(*mid)): continue
        other = next((sp for sp in sides if sp is not room), None)
        # Opening: the full chord from hinge to the closed-leaf end, through the wall thickness (raster rounding of the
        # jambs must not narrow it).
        u_ = (c - h) / max(np.hypot(*(c - h)), 1e-6)   # 8 cm past each end: rasterised jambs must not pinch a 0.8 m leaf
        doors |= poly_mask(LineString([h - u_ * .08, c + u_ * .08]).buffer(.2, cap_style=2))
        label = str(room['num']) if room.get('num') is not None else room['name']
        door_list.append({'name': label, 'kind': room['type'], 'to': (other['type'] if other else 'outside'), 'double': d.get('double', False),
                          'line': [world(list(h)), world(list(c))], 'drawing': [d['hinge'], d['closed']]})
    walls &= 1 - (doors & (1 - solid) & (1 - band))
    # Stair halls: same rect on every floor, a 0.2 m wall all round, one door where the drawing puts it.
    prev = stairs_by_floor.get(ORDER[ORDER.index(k) - 1], []) if k != ORDER[0] else []
    stairs = []
    if k != ORDER[-1]:
        upper = {s['name'] for s in plans[ORDER[ORDER.index(k) + 1]]['spaces'] if s['type'] == 'stair'}
        for s in spaces:
            if s['type'] != 'stair' or s['name'] not in upper or s['name'] not in STAIR: continue
            ys, xs = np.nonzero(s['mask']); rect = cell_rect(xs.min(), ys.min(), xs.max(), ys.max())
            if s['name'] in CORE_STAIR: rect = list(CORE_STAIR[s['name']]['B' if k == 'B' else '1'])
            elif k == '1': rect = fit_hall(TYPICAL[s['name']], ink)
            elif k != 'B': rect = list(next(st_['rect'] for st_ in stairs_by_floor['1'] if st_['id'] == s['name']))
            if k != 'B' and s['name'] == '乙梯': rect = [rect[0], rect[1], min(rect[2], 65.72), rect[3]]   # east end on the bay's side walls
            treads, hole, run, land, divider = stair_layout(rect, STAIR[s['name']]['entrance'], FLIGHT[s['name']].get(k, FLIGHT[s['name']]['up']))
            extra = []
            bay_landing = None
            if k != 'B' and s['name'] == '乙梯':
                # User 2026-11-24 / 2026-11-29: smooth triangular half-landing slab running into the glazed bay (no 10 cm jagged teeth).
                lh = next(t['height'] for t in treads if t['flight'] == -1); inner = BAY.buffer(-.12, join_style=2).intersection(box(65.6, 55.70, 67.1, 57.90))   # between the two short walls beside the glass
                bay_poly = inner.intersection(box(rect[2], rect[1], 67.1, rect[3])).buffer(0)
                if not bay_poly.is_empty:
                    bay_tris = [[world(q) for q in list(t.exterior.coords)[:-1]] for g_ in ([bay_poly] if bay_poly.geom_type == 'Polygon' else bay_poly.geoms) for t in constrained_delaunay_triangles(g_).geoms if t.area > 1e-6]
                    bay_landing = {'height': lh, 'triangles': bay_tris}
                for xb in np.arange(rect[2], 66.9, .1):
                    sl = inner.intersection(box(xb, rect[1], xb + .1, rect[3]))
                    if sl.is_empty or sl.area < .005: continue
                    b_ = sl.bounds; extra.append([round(xb, 3), round(b_[1], 3), round(xb + .1, 3), round(b_[3], 3)])
                treads += [{'rect': r_, 'height': lh, 'flight': -1, 'bay': True} for r_ in extra]
            st_obj = {'id': s['name'], 'rect': rect, 'entrance': STAIR[s['name']]['entrance'], 'treads': treads, 'hole': hole, 'divider': divider, 'run': round(run, 3), 'landing': round(land, 3), 'extraHoles': extra}
            if bay_landing: st_obj['bayLanding'] = bay_landing
            stairs.append(st_obj)
    halls = {st['id']: st['rect'] for st in prev + stairs if st['id'] in STAIR}
    lines = line_raster(LABEL[k])
    for sid, hr in halls.items():
        # Treads and the divider are generated. The hall's walls follow this floor's drawing (user 2026-11-19: 2F
        # halls were offset and 乙梯 lost its walls): the rect is fitted to the drawn walls, and every side except
        # the door side gets a wall wherever the drawing has a line along it; drawn doors stay open.
        x0, y0, x1, y1 = hr if sid in [st['id'] for st in stairs] else fit_hall(hr, ink)
        inside = rect_mask([x0, y0, x1, y1]); walls[inside > 0] = 0; doors[inside > 0] = 0
        for side, r in {'x0': [x0 - .2, y0 - .2, x0, y1 + .2], 'x1': [x1, y0 - .2, x1 + .2, y1 + .2],
                        'y0': [x0 - .2, y0 - .2, x1 + .2, y0], 'y1': [x0 - .2, y1, x1 + .2, y1 + .2]}.items():
            if side == STAIR[sid]['door'][0]: continue
            band_r = rect_mask([r[0] - .3, r[1] - .3, r[2] + .3, r[3] + .3]) & (1 - inside)
            along = (r[2] - r[0]) > (r[3] - r[1])
            cover = (band_r & lines).any(axis=0 if along else 1)
            span = (band_r.any(axis=0) if along else band_r.any(axis=1))
            if span.sum() and cover[span > 0].mean() >= .6: walls |= rect_mask(r) & O & (1 - doors)
    if k == '1': walls &= 1 - rect_mask(HALL_OPEN_1F); doors &= 1 - rect_mask(HALL_OPEN_1F)
    if k == 'B':
        walls &= 1 - rect_mask(HALL_CLEAR_B1); doors &= 1 - rect_mask(HALL_CLEAR_B1)
        x0, y0, x1, y1 = RAKE['rect']; n = RAKE['tiers']; d = (x1 - x0) / n
        stairs.append({'id': '理學院階梯教室', 'rect': RAKE['rect'], 'entrance': 'x0', 'tiers': True, 'hole': HALL_OPEN_1F,
                       'treads': [{'rect': [round(x0 + i * d, 3), y0, round(x0 + (i + 1) * d, 3), y1], 'height': round(FLOOR_H * (i + 1) / n, 4), 'flight': 0} for i in range(n)],
                       'run': round(d, 3), 'landing': 0})
        # Raised platform (stage + 準備室), corner stairs graded along the flight, 戊梯: all on the 2.5 cm grid so diagonal edges have no 10 cm teeth.
        Xf = (fox + (np.arange(W * FS) + .5) * FINE).astype(np.float32)[None, :]; Yf = (foy + (np.arange(H * FS) + .5) * FINE).astype(np.float32)[:, None]
        mir = lambda Q: [(x, STAGE_MIRROR - y) for x, y in Q]
        plat = unary_union([Polygon(STAGE_POLY), Polygon(PREP_TOP), Polygon(PREP_BOT)]); plat_m = fine_poly(plat); step_m = {}
        for sign in (1, -1):
            Q = STAIR_QUAD if sign == 1 else mir(STAIR_QUAD)
            qm = fine_poly(Polygon(Q)); Wq, Nq = np.array(Q[0]), np.array(Q[1]); u = (Nq - Wq) / np.hypot(*(Nq - Wq))
            a_ = (Xf - Wq[0]) * u[0] + (Yf - Wq[1]) * u[1]
            for lo, hi, h_ in ((-9, .68, STAGE_H), (.68, 1.03, .6), (1.03, 1.38, .4), (1.38, 9, .2)):
                m_ = qm & ((a_ >= lo) & (a_ < hi)).astype(np.uint8)
                if h_ == STAGE_H: plat_m |= m_
                else: step_m.setdefault(h_, np.zeros_like(plat_m)); step_m[h_] |= m_
        st_treads = [{'rect': r_, 'height': STAGE_H, 'flight': 0} for r_ in fine_rects(plat_m)]
        for h_, m_ in step_m.items(): st_treads += [{'rect': r_, 'height': h_, 'flight': 0} for r_ in fine_rects(m_)]
        stairs.append({'id': '舞台', 'rect': [1.4, 21.0, 7.3, 40.85], 'entrance': 'x0', 'tiers': True, 'mat': 'wood', 'hole': [0, 0, .001, .001], 'treads': st_treads, 'run': .3, 'landing': 0})
        stairs.append({'id': '戊梯', 'rect': [1.4, 40.75, 6.8, 44.0], 'entrance': 'x1', 'tiers': True, 'hole': WU_HOLE, 'treads': [{'rect': r_[:4], 'height': r_[4], 'flight': 0} for r_ in WU_TREADS], 'run': .3, 'landing': 0})
        stairs.append({'id': '庚梯', 'rect': [11.1, 15.6, 21.1, 17.9], 'entrance': 'x0', 'tiers': True, 'hole': GENG_HOLE, 'treads': [{'rect': r_[:4], 'height': r_[4], 'flight': 0} for r_ in GENG_TREADS], 'run': .3, 'landing': 0})
    if k == '1':
        stairs.append({'id': '108 視聽教室', 'rect': [33.1, 28.35, 45.4, 40.0], 'entrance': 'x1', 'tiers': True, 'noCeilHole': True, 'hole': [0, 0, .001, .001], 'treads': [{'rect': r_[:4], 'height': r_[4], 'flight': 0} for r_ in HALL108_TREADS], 'run': 1.1, 'landing': 0})
    if k == '8':
        stairs.append({'id': '803 講台', 'rect': [24.16, 58.55, 25.57, 65.56], 'entrance': 'x1', 'tiers': True, 'mat': 'wood', 'noCeilHole': True, 'hole': [0, 0, .001, .001], 'treads': [{'rect': [24.16, 58.55, 25.57, 65.56], 'height': ZR.STAGE_803, 'flight': 0, 'ring': [list(q_) for q_ in HALL803_STAGE], 'tris': [[[round(v, 3) for v in q_] for q_ in list(t_.exterior.coords)[:-1]] for t_ in constrained_delaunay_triangles(Polygon(HALL803_STAGE)).geoms]}], 'run': 1.4, 'landing': 0})
        stairs.append({'id': '803 階梯教室', 'rect': [28.69, 57.90, 36.36, 66.42], 'entrance': 'x0', 'tiers': True, 'noCeilHole': True, 'hole': [0, 0, .001, .001], 'treads': [{'rect': r_[:4], 'height': r_[4], 'flight': 0} for r_ in HALL803_TREADS], 'run': 1.0, 'landing': 0})
    stairs_by_floor[k] = stairs
    # Exterior entrances (drawing positions); runtime decides open, stepped or glazed from the ground outside.
    exits = []
    for (a0, a1) in MANUAL_EXITS.get(k, []):
        horiz = abs(a1[1] - a0[1]) < 1e-6; p = [(a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2]
        r = [min(a0[0], a1[0]) - (0 if horiz else .45), min(a0[1], a1[1]) - (.45 if horiz else 0), max(a0[0], a1[0]) + (0 if horiz else .45), max(a0[1], a1[1]) + (.45 if horiz else 0)]
        sel = rect_mask(r) & (band | walls); probe = None
        for sgn in (1, -1):
            q = [p[0] + (0 if horiz else sgn * .8), p[1] + (sgn * .8 if horiz else 0)]
            if not Pk.buffer(-.01).contains(Polygon([(q[0] - .01, q[1] - .01), (q[0] + .01, q[1] - .01), (q[0], q[1] + .01)])): probe = q
        exits.append({'manual': True, 'rect': rects(sel), 'line': [world(a0), world(a1)], 'outside': world(probe), 'inside': world([2 * p[0] - probe[0], 2 * p[1] - probe[1]])} | ({'header': False} if k == 'B' or (k == '1' and a0[0] == 64.4) else {}))   # driveway mouth: no beam across the opening (user 2026-11-23)
    # Drawn exterior doors (swing arcs on the outline) not covered above: open when level with the ground
    # outside, otherwise glazed (runtime).
    manual_mid = [((a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2) for a0, a1 in MANUAL_EXITS.get(k, [])]
    for d in WF['doors']:
        if k in '345678': break   # no door leads outside above 2F (518's door, 0.4 m from the facade, was cut through it)
        h, c = np.array(d['hinge']), np.array(d['closed']); mid = (h + c) / 2
        if d['r'] < .7 or Pk.exterior.distance(Point(*mid)) > .45 or any(np.hypot(mid[0] - q[0], mid[1] - q[1]) < 1.6 for q in manual_mid): continue
        if any(e_['kind'] == 'noexit' and e_['rect'][0] <= mid[0] <= e_['rect'][2] and e_['rect'][1] <= mid[1] <= e_['rect'][3] for e_ in OVERRIDES.get(LABEL[k], [])): continue   # user: a drawn door that is not an exterior exit
        u = (c - h) / max(np.hypot(*(c - h)), 1e-6); nrm = np.array([-u[1], u[0]])
        out_p = mid + nrm * .8
        if Pk.buffer(-.01).contains(Point(*out_p)): out_p = mid - nrm * .8
        if Pk.buffer(-.01).contains(Point(*out_p)): continue
        strip = LineString([h, c]).buffer(.45, cap_style=2)
        sel = poly_mask(strip) & (band | walls)
        if sel.sum() < 3: continue
        exits.append({'manual': False, 'drawn': True, 'rect': rects(sel), 'line': [world(list(h)), world(list(c))], 'outside': world(list(out_p)), 'inside': world(list(2 * mid - out_p))})
        manual_mid.append(tuple(mid))
    if k == '2': walls &= 1 - rect_mask(OPEN_2F); doors &= 1 - rect_mask(OPEN_2F)
    if k == '2': walls &= 1 - rect_mask(VOID_CLEAR_2F); doors &= 1 - rect_mask(VOID_CLEAR_2F)
    if k == '2': walls &= 1 - rect_mask(VOID_NORTH_2F); doors &= 1 - rect_mask(VOID_NORTH_2F)
    if k == 'B': walls &= 1 - rect_mask(DRIVE_CLEAR_B1); doors &= 1 - rect_mask(DRIVE_CLEAR_B1)
    # Seal the toilets (not built yet): wall up their doors, then clear the partitions and fixtures inside each
    # closed toilet room so it reads as one empty, unreachable room.
    sealed = np.zeros((H, W), np.uint8)
    for h, c in toilet_doors:
        shut = poly_mask(LineString([h, c]).buffer(.1, cap_style=2)); walls |= shut & O; doors &= 1 - shut
    tmask = np.zeros((H, W), np.uint8)
    for g in toilet_polys: tmask |= poly_mask(g) if k != 'B' and not (k in BUILT_TOILETS and BUILT_TOILETS[k].intersects(g)) else 0   # B1 toilets and BUILT_TOILETS come from scripts/zhili_toilets.py
    zone = cv2.dilate(tmask, disk(6))
    n_t, lab_t, st_t, _ = cv2.connectedComponentsWithStats((O & (1 - walls) & (1 - band)).astype(np.uint8), 4)
    user_door_zone = np.zeros((H, W), np.uint8)   # user 2026-11-29: a door drawn in the editor always leads somewhere, so the room behind it is never sealed
    for ed in OVERRIDES.get(LABEL[k], []):
        if ed['kind'] == 'door' and not ed.get('closed'): user_door_zone |= poly_mask(LineString([ed['a'], ed['b']]).buffer(.6, cap_style=2))
    for i in range(1, n_t):
        comp = lab_t == i
        if st_t[i, 4] * CELL * CELL < 20 and (zone[comp] > 0).mean() > .3 and not (user_door_zone & comp).any(): sealed[comp] = 1
    if sealed.any():
        room_t = cv2.morphologyEx(sealed, cv2.MORPH_CLOSE, disk(9)) & O
        cs_t, _ = cv2.findContours(room_t, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE); room_t = np.zeros_like(room_t)
        cv2.drawContours(room_t, cs_t, -1, 1, -1); room_t &= O
        core = cv2.erode(room_t, np.ones((3, 3), np.uint8))
        walls &= 1 - (core & (1 - solid)); walls |= room_t & (1 - core); doors &= 1 - room_t
        near_t = cv2.dilate(room_t, disk(8))
        exits = [e for e in exits if not any(near_t[to_px(drawing(q))[1], to_px(drawing(q))[0]] for q in [e['inside']]) or e.get('manual')]
    # User edits from the 致理牆門編輯器 page (buildings/zhili/overrides.json) win over the automatic reading.
    ov_sills, ov_fixtures, door_leaves = [], [], []; ov_fine = np.zeros((H * FS, W * FS), np.uint8); ov_wall = np.zeros((H, W), np.uint8)   # ov_wall: user wall strips survive the small-blob filter
    _ovs = OVERRIDES.get(LABEL[k], [])
    O_user = O.copy()   # hand-drawn walls may also stand on the same-level plaza just outside the 2F outline (podium-roof terrace)
    if k == '2':
        O_user |= poly_mask(unary_union([Polygon(q).buffer(0) for sp in plans['2']['spaces'] if sp['type'] == 'plaza' for q in sp['polys']] + [OUTLINE_1F.difference(TOWER)]).buffer(0))
    # User 2026-11-29: doors win over walls (processed last), and hand-drawn walls reach the wall they point at.
    for ed in [e for e in _ovs if e['kind'] != 'door'] + ['__extend__'] + [e for e in _ovs if e['kind'] == 'door']:
        if ed == '__extend__':
            for ew in _ovs:
                if ew['kind'] != 'wall' or ew.get('top') or ew.get('w') or ew.get('source'): continue   # only plain editor walls; reviewed walls keep their exact ends
                pa, pb = np.array(ew['a'], float), np.array(ew['b'], float); ln = np.hypot(*(pb - pa))
                if ln < 1e-6: continue
                uu, w_ = (pb - pa) / ln, float(ew.get('w', .08))
                for end, dv in ((pa, -uu), (pb, uu)):
                    for s_ in np.arange(w_ + .05, 1.0001, .025):
                        q = to_px(end + dv * s_)
                        if not (0 <= q[0] < W and 0 <= q[1] < H) or not O[q[1], q[0]] or doors[q[1], q[0]]: break   # never run into a door opening
                        if walls[q[1], q[0]]:
                            if s_ > w_ + .06:
                                g_ = LineString([end, end + dv * s_]).buffer(w_, cap_style=2)
                                m_ = poly_mask(g_) & O; walls |= m_; ov_wall |= m_; fine_poly(g_, ov_fine)
                            break
                    else:
                        # nothing straight ahead: close a short sideways slit (< 0.35 m) to the nearest wall (e.g. the bay band)
                        own = poly_mask(LineString([pa, pb]).buffer(w_ + .03, cap_style=2))
                        c0 = to_px(end); r_ = int(.35 / CELL) + 1; best = None
                        for yy in range(max(0, c0[1] - r_), min(H, c0[1] + r_ + 1)):
                            for xx in range(max(0, c0[0] - r_), min(W, c0[0] + r_ + 1)):
                                if walls[yy, xx] and not own[yy, xx] and not doors[yy, xx]:
                                    d_ = math.hypot(xx - c0[0], yy - c0[1])
                                    if d_ * CELL <= .35 and (best is None or d_ < best[0]): best = (d_, xx, yy)
                        if best and best[0] * CELL > w_:
                            tgt = np.array([ox + best[1] * CELL, oy + best[2] * CELL])
                            g_ = LineString([end, tgt]).buffer(w_, cap_style=2)
                            m_ = poly_mask(g_) & O; walls |= m_; ov_wall |= m_; fine_poly(g_, ov_fine)
            continue
        if ed['kind'] in ('noexit', 'nodoor', 'window'): continue
        if ed['kind'] == 'clear':   # rect: drop generated walls inside (exterior band / solid cores stay)
            walls &= 1 - (rect_mask(ed['rect']) & (1 - solid) & (1 - band)); continue
        if ed['kind'] == 'fixture':   # rect, h (top above floor), m (material): sinks, toilets, urinals ...
            r_ = [round(float(v), 3) for v in ed['rect']]
            ov_fixtures.append({'r': r_, 'y': [float(ed.get('y0', 0)), float(ed['h'])], 'm': ed.get('m', 'white'), 'room': ed.get('room', '廁所'), **{q_: ed[q_] for q_ in ('wc', 'face', 'basins') if q_ in ed}}); continue
        a_, b_ = np.array(ed['a'], float), np.array(ed['b'], float)
        if ed['kind'] == 'wall' and ed.get('top'):   # low partition (e.g. toilet stall, 'top' metres, half-thickness 'w')
            w_ = float(ed.get('w', .04)); L_ = LineString([a_, b_]).buffer(w_, cap_style=2)
            xs_, ys_ = L_.exterior.xy
            ov_sills.append({'rect': [round(min(xs_), 3), round(min(ys_), 3), round(max(xs_), 3), round(max(ys_), 3)], 'top': float(ed['top']), 'low': True, **({'wc': ed['wc']} if ed.get('wc') else {}), **({'front': True} if ed.get('front') else {})})
            walls &= 1 - poly_mask(L_); continue
        if ed['kind'] == 'wall':
            strip = poly_mask(LineString([a_, b_]).buffer(float(ed.get('w', .08)), cap_style=2)) & O_user; walls |= strip; doors &= 1 - strip; ov_wall |= strip; fine_poly(LineString([a_, b_]).buffer(float(ed.get('w', .08)), cap_style=2), ov_fine)
        else:
            u_ = (b_ - a_) / max(np.hypot(*(b_ - a_)), 1e-6)
            cut = poly_mask(LineString([a_ - u_ * .05, b_ + u_ * .05]).buffer(.3, cap_style=2))
            # A long stroke along a wall (user: 以平面圖為準) clears the generated blobs but keeps the exterior wall band.
            keep_band = band if np.hypot(*(b_ - a_)) >= 2.5 and not ed.get('band') else 0   # 'band': true = the user really opens the outer wall
            walls &= 1 - (cut & (1 - solid) & (1 - keep_band))
            if ed['kind'] == 'door' and ed.get('closed'):   # closed leaf standing cleanly inside the opening (no wall/frame overlap)
                nn_ = np.array([-u_[1], u_[0]])
                lf = Polygon([a_ + u_ * .01 - nn_ * .045, b_ - u_ * .01 - nn_ * .045, b_ - u_ * .01 + nn_ * .045, a_ + u_ * .01 + nn_ * .045]).bounds
                door_leaves.append([round(lf[0], 3), round(lf[1], 3), round(lf[2], 3), round(lf[3], 3)])
            if ed['kind'] == 'door':
                # the leaf's swing area in front of and behind the opening is cleared of generated wall bits (line-work
                # blobs, sealed-room rims); cores, the exterior band and hand-drawn walls stay
                n_s = np.array([-u_[1], u_[0]]); dep = min(max(np.hypot(*(b_ - a_)), .6), 1.0)
                swing = poly_mask(Polygon([a_ + u_ * .02 + n_s * dep, b_ - u_ * .02 + n_s * dep, b_ - u_ * .02 - n_s * dep, a_ + u_ * .02 - n_s * dep]))
                walls &= 1 - (swing & (1 - solid) & (1 - band) & (1 - ov_wall))
                doors |= poly_mask(LineString([a_, b_]).buffer(.2, cap_style=2))
                mid = (a_ + b_) / 2; n_ = np.array([-u_[1], u_[0]])
                sides = [space_at(mid + n_ * .8), space_at(mid - n_ * .8)]
                room = next((sp for sp in sides if sp and sp['type'] not in OPEN_TO), None) or next((sp for sp in sides if sp), None)
                if ed.get('label'): room = {'type': 'toilet', 'name': ed['label']}
                label = (str(room['num']) if room.get('num') is not None else room['name']) if room else '門'
                door_list.append({'name': label, 'kind': room['type'] if room else 'unknown', 'to': 'manual', 'manual': True,
                                  'line': [world(list(a_)), world(list(b_))], 'drawing': [ed['a'], ed['b']]})
    # A hand-drawn wall closes any drawn swing / exit it is laid over (user 2026-11-29: 1F west face beside 己梯).
    if ov_wall.any():
        _ovd = cv2.dilate(ov_wall, np.ones((3, 3), np.uint8))
        def _under_user_wall(pa, pb):   # most of the opening line lies inside a hand-drawn wall strip
            pa, pb = np.array(pa, float), np.array(pb, float); hit = 0
            for s_ in np.linspace(.1, .9, 9):
                q_ = to_px(pa + (pb - pa) * s_); hit += 0 <= q_[0] < W and 0 <= q_[1] < H and bool(_ovd[q_[1], q_[0]])
            return hit >= 7
        def _exit_on_user_wall(e):
            tot = hit = 0
            for r in e['rect']:
                m_ = rect_mask(r); tot += int(m_.sum()); hit += int((m_ & _ovd).sum())
            return tot > 0 and hit >= .5 * tot
        exits = [e for e in exits if e.get('manual') or not (_under_user_wall(drawing(e['line'][0]), drawing(e['line'][1])) or _exit_on_user_wall(e))]
        _uw = [LineString([e_['a'], e_['b']]) for e_ in _ovs if e_['kind'] == 'wall' and not e_.get('top')]
        door_list[:] = [d for d in door_list if d.get('manual') or not (_under_user_wall(*d['drawing']) or any(LineString(d['drawing']).intersects(g_) for g_ in _uw))]   # a hand-drawn wall crossing a drawn door replaces it
    _man = [d for d in door_list if d.get('manual')]; _keep = [d for d in door_list if not d.get('manual')]
    _man.sort(key=lambda d: (round(d['drawing'][0][0] if abs(d['drawing'][0][0] - d['drawing'][1][0]) < .05 else d['drawing'][0][1], 1), min(d['drawing'][0][1], d['drawing'][1][1]) if abs(d['drawing'][0][0] - d['drawing'][1][0]) < .05 else min(d['drawing'][0][0], d['drawing'][1][0])))
    merged_doors = []
    for d in _man:
        a_, b_ = np.array(d['drawing'][0], float), np.array(d['drawing'][1], float)
        for m in merged_doors:
            ma, mb = np.array(m['drawing'][0], float), np.array(m['drawing'][1], float); mu = (mb - ma) / max(np.hypot(*(mb - ma)), 1e-6)
            off = lambda q: abs((q - ma)[0] * mu[1] - (q - ma)[1] * mu[0])
            if off(a_) > .08 or off(b_) > .08: continue
            ts = sorted([0, float(np.dot(mb - ma, mu)), float(np.dot(a_ - ma, mu)), float(np.dot(b_ - ma, mu))])
            s0, s1 = sorted([float(np.dot(a_ - ma, mu)), float(np.dot(b_ - ma, mu))]); e1 = float(np.dot(mb - ma, mu))
            if s0 > e1 + .12 or s1 < -.12: continue
            lo, hi = ts[0], ts[-1]; na, nb = ma + mu * lo, ma + mu * hi
            m['drawing'] = [[round(float(na[0]), 3), round(float(na[1]), 3)], [round(float(nb[0]), 3), round(float(nb[1]), 3)]]
            m['line'] = [world(m['drawing'][0]), world(m['drawing'][1])]; m['double'] = True
            break
        else:
            merged_doors.append(d)
    door_list[:] = _keep + merged_doors
    diag_walls, block_only, curb_sills = [], [], []
    if k == 'B':   # 準備室 room walls (exact rects) and the stage curbs; diagonal ones are rotated boxes at runtime (diagWalls) with a collision-only fine raster
        walls &= 1 - (rect_mask([1.5, 21.05, 6.95, 40.6]) & (1 - solid) & (1 - band))
        walls &= 1 - (rect_mask([1.5, 41.0, 4.95, 43.95]) & (1 - solid) & (1 - band))   # 戊梯 well: generated lines are not walls
        m_ = poly_mask(LineString([(6.8, 40.0), (6.8, 40.7)]).buffer(.07, cap_style=2)) & O; walls |= m_; doors &= 1 - m_; ov_wall |= m_   # east wall of the lower 準備室 down to its door wall
        for lst in (STAGE_WALLS, STAGE_CURBS):
            for (pa, pb, w_, top_) in lst:
                for (qa, qb) in (((pa[0], pa[1]), (pb[0], pb[1])), ((pa[0], STAGE_MIRROR - pa[1]), (pb[0], STAGE_MIRROR - pb[1]))):
                    axis = abs(qa[0] - qb[0]) < 1e-6 or abs(qa[1] - qb[1]) < 1e-6
                    g_ = LineString([qa, qb]).buffer(w_, cap_style=2)
                    if axis and top_ is None:
                        m_ = poly_mask(g_) & O; walls |= m_; doors &= 1 - m_; ov_wall |= m_
                    elif axis:
                        b_ = g_.bounds; curb_sills.append({'rect': [round(v, 3) for v in b_], 'top': top_, 'low': True})
                    else:
                        diag_walls.append({'a': [round(qa[0], 3), round(qa[1], 3)], 'b': [round(qb[0], 3), round(qb[1], 3)], 'w': w_, 'top': top_})
                        block_only += fine_rects(fine_poly(g_))
    for (pa, pb, w_) in FLOOR_DIAGS.get(k, []):   # slanted walls drawn as true rotated boxes (collision keeps a fine raster); the raster teeth are cleared first
        g_ = LineString([pa, pb]).buffer(w_, cap_style=2)
        walls &= 1 - (poly_mask(LineString([pa, pb]).buffer(.24, cap_style=2)) & (1 - solid) & (1 - band))
        ux, uy = (pb[0] - pa[0]), (pb[1] - pa[1]); ln_ = math.hypot(ux, uy); ex, ey = ux / ln_ * .06, uy / ln_ * .06   # 6 cm overlap into the straight walls it meets
        diag_walls.append({'a': [round(pa[0] - ex, 3), round(pa[1] - ey, 3)], 'b': [round(pb[0] + ex, 3), round(pb[1] + ey, 3)], 'w': w_, 'top': None})
        block_only += fine_rects(fine_poly(g_))
    if k == '1': walls &= 1 - (rect_mask(STAGE_VOID_1F) & (1 - solid) & (1 - band))   # stage void: no leftover wall bits or beams inside it
    doors &= 1 - walls   # lintel strips over drawn door openings
    walls_final = walls & (1 - doors)
    for e in exits:
        for r in e['rect']: walls_final &= 1 - rect_mask(r)
    # 2026-11-24 (user): the 己梯 must touch the wall on its north side; the wall is thickened toward the stair, the stair stays put.
    for r in STAIR_WALL_FILL.get(k, []): walls_final |= rect_mask(r)
    # Weld hairline slits (< 0.2 m) between wall pieces so no sliver of daylight shows between them (user 2026-11-24); doors/exits stay open.
    weld = cv2.morphologyEx(walls_final.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8)) & (1 - doors)
    for e in exits:
        for r in e['rect']: weld &= 1 - rect_mask(r)
    walls_final = weld.astype(np.uint8)
    n, cl, st, _ = cv2.connectedComponentsWithStats(walls_final.astype(np.uint8), 8)
    for i in range(1, n):
        if st[i, 4] * CELL * CELL < .3 and not (band & (cl == i)).any() and not (solid & (cl == i)).any() and not (ov_wall & (cl == i)).any(): walls_final[cl == i] = 0
    # Window openings cut through the outer band: sill below, head above, glass in between.
    exit_polys = [[[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]] for e in exits for r in e['rect']]
    wins = sheet_windows(k, spaces, exit_polys) if k != 'B' else []
    wins = [w for w in wins if not any(g.contains(Point((w['a'][0] + w['b'][0]) / 2, (w['a'][1] + w['b'][1]) / 2)) for g in NO_WINDOWS.get(k, []))]
    sills, heads, glass = list(ov_sills) + curb_sills, [], []
    for w in wins:
        a, b = w['a'], w['b']; r = [min(a[0], b[0]), min(a[1], b[1]), max(a[0], b[0]), max(a[1], b[1])]
        r = [r[0] - (.4 if abs(w['normal'][0]) > .5 else 0), r[1] - (.4 if abs(w['normal'][1]) > .5 else 0), r[2] + (.4 if abs(w['normal'][0]) > .5 else 0), r[3] + (.4 if abs(w['normal'][1]) > .5 else 0)]
        cut = rect_mask(r) & band & walls_final & (1 - ov_wall)   # a hand-drawn wall stays solid (user 2026-11-29)
        if cut.sum() < 5: continue
        walls_final &= 1 - cut; rr = rects(cut); sills += [dict(rect=q, top=w['sill']) for q in rr]; heads += [dict(rect=q, bottom=w['head']) for q in rr]
        glass.append({'a': a, 'b': b, 'normal': w['normal'], 'sill': w['sill'], 'head': w['head']})
    # Hand-placed windows (overrides.json kind 'window': a, b along the wall, outward normal, sill, head): cut through any wall, not just the outer band.
    for ed in OVERRIDES.get(LABEL[k], []):
        if ed['kind'] != 'window': continue
        a, b, nrm = ed['a'], ed['b'], ed['normal']
        if abs(nrm[0]) > .2 and abs(nrm[1]) > .2:
            cut = poly_mask(LineString([a, b]).buffer(.32, cap_style=2)) & walls_final
        else:
            r = [min(a[0], b[0]), min(a[1], b[1]), max(a[0], b[0]), max(a[1], b[1])]
            dp_ = float(ed.get('depth', .45)); r = [r[0] - (dp_ if abs(nrm[0]) > .5 else 0), r[1] - (dp_ if abs(nrm[1]) > .5 else 0), r[2] + (dp_ if abs(nrm[0]) > .5 else 0), r[3] + (dp_ if abs(nrm[1]) > .5 else 0)]
            cut = rect_mask(r) & walls_final
        if cut.sum() < 5: continue
        walls_final &= 1 - cut; rr = rects(cut); sills += [dict(rect=q, top=ed['sill']) for q in rr]; heads += [dict(rect=q, bottom=ed['head']) for q in rr]
        glass.append({'a': a, 'b': b, 'normal': nrm, 'sill': ed['sill'], 'head': ed['head']})
    garage_poly, stall_lines, garage_lights = None, [], []
    if k == 'B':
        # Ramp cutting: its side walls are retaining walls standing ~1 m above the outside ground (low walls, not full height).
        rr = rect_mask([1.4, 60.2, 7.45, 66.9]); rw = (walls_final & rr).astype(np.uint8); walls_final &= 1 - rr
        sills += [dict(rect=q, top=2.5) for q in rects(rw)]
        # User 2026-11-25: the driveway's east side must be one sealed wall. The drawn wall x7.15-7.45 stopped at y60.16, the low sills after it left a
        # 0.9 m gap above B03 and a hole at y61.26-62.16; it now runs full height to the B03 corner, and the west end of the ramp wall is closed too.
        sills = [q for q in sills if q.get('wc') or not (q['rect'][0] >= 7.0 and q['rect'][1] < 62.0 and q['rect'][3] <= 62.4)]
        walls_final |= rect_mask(RAMP_EAST_WALL)
        sills += [dict(rect=[7.05, 62.16, 7.15, 62.4], top=2.5), dict(rect=[1.75, 65.96, 1.95, 66.66], top=2.5)]
        for q in sills:   # one wall face along the whole east side of the ramp (x7.05), no 0.2 m step where the wall turns into the retaining wall
            if q['rect'][0] < 7.05 < q['rect'][2] and q['rect'][1] >= 62.0: q['rect'][0] = 7.05
        # Garage: concrete floor, painted stalls and tube lights instead of tiles and a T-bar ceiling.
        gm = np.zeros((H, W), np.uint8)
        for s in spaces:
            if s['type'] == 'garage': gm |= s['mask']
        gm |= rect_mask([1.76, 58.0, 7.07, 66.6]) & O
        gm = cv2.morphologyEx(gm & O, cv2.MORPH_CLOSE, disk(3))
        # User 2026-11-25: no concrete wedges where a door opens into a tiled room. Split the floor at walls and doorways; a pocket that is mostly tile
        # (rooms behind a door) loses any garage cells that leaked in, and the doorway itself takes the room's tile so the pattern runs through the door.
        barrier = (walls_final | doors).astype(np.uint8)
        n_c, lab_c = cv2.connectedComponents((O & (1 - barrier)).astype(np.uint8), connectivity=4)
        tile_pocket = np.zeros((H, W), np.uint8)
        for i_c in range(1, n_c):
            comp = lab_c == i_c
            if gm[comp].mean() < .5 or (comp.sum() * CELL * CELL < 80 and not (comp & rect_mask([1.5, 56.0, 7.2, 66.7])).any()): gm[comp] = 0; tile_pocket |= comp.astype(np.uint8)   # rooms behind doors are tile
        gm &= 1 - (cv2.dilate(tile_pocket, disk(3)) & doors)
        for dr_ in door_list:   # whatever is left: on the room side of each door the doorway and the swing area are tile
            a_, b_ = [np.array(drawing(q)) for q in dr_['line']]; u_ = (b_ - a_) / max(np.hypot(*(b_ - a_)), 1e-6); n_ = np.array([-u_[1], u_[0]]); m_ = (a_ + b_) / 2
            if any((space_at(m_ + n_ * .8 * sg) or {}).get('type') not in (None, 'garage') for sg in (1, -1)) or dr_['kind'] != 'garage':   # the doorway itself takes the room's tile
                gm &= 1 - poly_mask(Polygon([a_ - u_ * .2 - n_ * .45, b_ + u_ * .2 - n_ * .45, b_ + u_ * .2 + n_ * .45, a_ - u_ * .2 + n_ * .45]))
            for sg in (1, -1):
                tp_ = (space_at(m_ + n_ * .8 * sg) or {}).get('type')
                if tp_ not in (None, 'garage'):
                    side = Polygon([a_ - u_ * .15, b_ + u_ * .15, b_ + u_ * .15 + n_ * sg * 1.5, a_ - u_ * .15 + n_ * sg * 1.5])
                    gm &= 1 - (poly_mask(side) & (1 - walls_final))
        cs_g, hi_g = cv2.findContours(gm, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE); gp = []
        for i_g, c_g in enumerate(cs_g):
            if hi_g[0][i_g][3] != -1 or cv2.contourArea(c_g) < 50: continue
            holes_g = [[[ox + x * CELL, oy + y * CELL] for x, y in cs_g[j].reshape(-1, 2)] for j in range(len(cs_g)) if hi_g[0][j][3] == i_g and len(cs_g[j]) > 2]
            gp.append(Polygon([[ox + x * CELL, oy + y * CELL] for x, y in c_g.reshape(-1, 2)], holes_g).buffer(0))
        garage_poly = unary_union(gp).intersection(Pk).buffer(0)
        # User 2026-11-25: concrete must not leak through a doorway into a tiled room (grey door-swing wedges on the tiles): whatever the plan calls a
        # room, corridor or stair hall (anything but 車道／停車場) is tile, so the garage paint stops at the wall line.
        non_garage = unary_union([g for sp, g in space_polys if sp['type'] != 'garage' and sp['type'] not in ('plaza', 'unknown')])
        garage_poly = garage_poly.difference(non_garage.buffer(-.04)).buffer(0)
        garage_poly = garage_poly.difference(box(43.6, 53.1, 44.9, 54.95)).buffer(0)   # the corner of the lift hall beside 甲梯 behind the shafts had garage floor and no ceiling
        for st_ in plans['B'].get('stalls', []):
            P_ = Polygon(st_)
            if not Pk.buffer(-.1).contains(P_.centroid): continue
            x0_, y0_, x1_, y1_ = P_.bounds; t_ = .06
            stall_lines += [[x0_ - t_, y0_ - t_, x1_ + t_, y0_ + t_], [x0_ - t_, y1_ - t_, x1_ + t_, y1_ + t_], [x0_ - t_, y0_ - t_, x0_ + t_, y1_ + t_], [x1_ - t_, y0_ - t_, x1_ + t_, y1_ + t_]]
        inner_g = garage_poly.buffer(-1.0)
        for gx in np.arange(Pk.bounds[0] + 2, Pk.bounds[2], 4.8):
            for gy in np.arange(Pk.bounds[1] + 2, Pk.bounds[3], 4.8):
                if inner_g.contains(Point(gx, gy)) and not RAMP.contains(Point(gx, gy)): garage_lights.append([round(gx, 2), round(gy, 2)])
    for r in OPEN_EDGES.get(k, []):
        walls_final &= 1 - rect_mask(r)
        hit = lambda q: q[0] < r[2] and q[2] > r[0] and q[1] < r[3] and q[3] > r[1]
        sills = [s for s in sills if not hit(s['rect'])]; heads = [s for s in heads if not hit(s['rect'])]
        glass = [g for g in glass if not hit([min(g['a'][0], g['b'][0]), min(g['a'][1], g['b'][1]), max(g['a'][0], g['b'][0]), max(g['a'][1], g['b'][1])])]
    # Furniture from room names (scripts/furnish.py); 1.3 m kept clear around doors, exits and stair halls.
    keep = doors.copy()
    for dr in door_list:   # authoritative door positions (world) -> drawing
        (a, b) = [drawing(q) for q in dr['line']]
        keep |= rect_mask([min(a[0], b[0]) - .2, min(a[1], b[1]) - .2, max(a[0], b[0]) + .2, max(a[1], b[1]) + .2])
    for e in exits:
        for r in e['rect']: keep |= rect_mask(r)
    for st in stairs:
        if not st.get('tiers'): keep |= rect_mask(st['rect'])
    for sid, hr in halls.items(): keep |= rect_mask(hr)
    if k == '2': keep |= rect_mask(OPEN_2F)
    if k == 'B':   # doorways between the 準備室 and the stage beside the west wall stay clear of shelves
        for r_ in ([1.4, 23.2, 2.5, 25.2], [1.4, 35.4, 2.5, 37.4]): keep |= rect_mask(r_)
    keep = cv2.dilate(keep.astype(np.uint8), disk(int(1.3 / CELL)))
    furniture, fblocks = ([], []) if k in ('1', '3', '4', '5', '6', '7', '8') else furnish_floor([sp for sp in spaces if not (k == 'B' and sp['name'].startswith('B04'))], walls_final, keep, O, H, W, CELL, ox, oy, CELL)   # 3F-8F: empty walkable rooms first (user 2026-11-29); toilets/elevators/dispensers still built
    furniture += ov_fixtures; fblocks += [f['r'] for f in ov_fixtures if f['y'][1] > .3 and f.get('wc') not in ('grab', 'loop')]
    if k == '1':  # 108 視聽教室 (user 2026-11-28, 6A): east-facing tiered seating, screen & lectern on east wall, raised 放映室 on west
        sills = list(sills) + GENG_RAILS_1F
        pieces = ZR.rooms_1f(); fblocks += ZR.blocks(pieces)   # 1F rooms (user 2026-12-24): scripts/zhili_rooms.py, drawn by buildings/zhili/furniture.js
    if k == '8': pieces = ZR.rooms_8f(HALL803_X, .12); fblocks += ZR.blocks(pieces)
    if k == 'B':  # 理學院階梯教室: fixed seats on each rake tier (aisles at both ends and down the middle)
        rk = next(st for st in stairs if st.get('tiers'))
        y0r, y1r = RAKE['rect'][1], RAKE['rect'][3]; ym = (y0r + y1r) / 2
        for t in rk['treads']:   # one seat column per tier, seats against the next riser (sheet: 10 / 13 / 10 seats per column, aisles 1.15 m)
            r = t['rect']; h = t['height']; xb = r[2]
            for ya, yb, cnt in SEAT_BLOCKS:
                pitch = (yb - ya) / cnt
                for j in range(cnt):
                    y0s = ya + j * pitch + .035; y1s = ya + (j + 1) * pitch - .035
                    seat = [round(xb - .48, 3), round(y0s, 3), round(xb - .06, 3), round(y1s, 3)]
                    furniture += [{'r': seat, 'y': [h, h + .45], 'm': 'fabric', 'room': '理學院階梯教室'},
                                  {'r': [round(xb - .12, 3), round(y0s, 3), round(xb - .06, 3), round(y1s, 3)], 'y': [h + .45, h + .95], 'm': 'fabric', 'room': '理學院階梯教室'}]
                    fblocks.append(seat)
        for it in furniture:   # lectern, 準備室 shelves: standing on the raised platform
            if it['room'].startswith('舞台') or it['room'] == '準備室': it['y'] = [round(it['y'][0] + STAGE_H, 3), round(it['y'][1] + STAGE_H, 3)]
    # Fine walls: cells that came from the drawn line work or a user wall strip are replaced by those exact shapes;
    # everything else (exterior band, cores, stair-hall walls, welds) keeps its cell outline.
    protect = (band | solid).astype(np.uint8)
    for r in STAIR_WALL_FILL.get(k, []): protect |= rect_mask(r)
    exact = (ink | ov_wall).astype(np.uint8)
    wf = up(walls_final) & (up(protect) | ink_fine | ov_fine | up(1 - exact))
    # Re-weld hairlines (< 0.2 m) between pieces on the fine grid; doors, openings and exits stay open.
    shut = up(doors)
    for e in exits:
        for r in e['rect']: shut |= up(rect_mask(r))
    wf = (cv2.morphologyEx(wf, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8)) & up(walls_final | (exact & (1 - doors)))) | wf
    wf &= 1 - shut | up(walls_final)
    # Align adjacent doors along the same wall (user 2026-11-29 #10): pairs within 0.35 m gap and <0.25 m normal offset share one exact wall line.
    for _i in range(len(door_list)):
        da, db = door_list[_i]['drawing']
        _ha = abs(da[1] - db[1]) < .05; _va = abs(da[0] - db[0]) < .05
        if not (_ha or _va): continue
        for _j in range(_i + 1, len(door_list)):
            dc, de = door_list[_j]['drawing']
            _hc = abs(dc[1] - de[1]) < .05; _vc = abs(dc[0] - de[0]) < .05
            if _ha and _hc:
                _gap = max(min(dc[0], de[0]) - max(da[0], db[0]), min(da[0], db[0]) - max(dc[0], de[0]))
                if 0.002 < abs(da[1] - dc[1]) < .25 and _gap < .35:
                    _ym = round((da[1] + dc[1]) / 2, 3)
                    for _d in (door_list[_i], door_list[_j]):
                        _d['drawing'] = [[_d['drawing'][0][0], _ym], [_d['drawing'][1][0], _ym]]
                        _d['line'] = [world(_d['drawing'][0]), world(_d['drawing'][1])]
            elif _va and _vc:
                _gap = max(min(dc[1], de[1]) - max(da[1], db[1]), min(da[1], db[1]) - max(dc[1], de[1]))
                if 0.002 < abs(da[0] - dc[0]) < .25 and _gap < .35:
                    _xm = round((da[0] + dc[0]) / 2, 3)
                    for _d in (door_list[_i], door_list[_j]):
                        _d['drawing'] = [[_xm, _d['drawing'][0][1]], [_xm, _d['drawing'][1][1]]]
                        _d['line'] = [world(_d['drawing'][0]), world(_d['drawing'][1])]
    # Merge true double doors (two tip-to-tip leaves of the SAME room with gap <= 0.08 m and no perpendicular partition wall at their meeting point)
    # into one single wide opening so there is no center jamb post and no duplicate room plaque (user 2026-11-29).
    _merged_idx = set()
    _merged_doors = []
    for _i in range(len(door_list)):
        if _i in _merged_idx: continue
        d1 = door_list[_i]; da, db = d1['drawing']
        _ha = abs(da[1] - db[1]) < .05; _va = abs(da[0] - db[0]) < .05
        found = None
        if _ha or _va:
            for _j in range(_i + 1, len(door_list)):
                if _j in _merged_idx: continue
                d2 = door_list[_j]
                if d2.get('name') != d1.get('name'): continue
                dc, de = d2['drawing']
                _hc = abs(dc[1] - de[1]) < .05; _vc = abs(dc[0] - de[0]) < .05
                if _ha and _hc and abs(da[1] - dc[1]) < .08:
                    _gap = max(min(dc[0], de[0]) - max(da[0], db[0]), min(da[0], db[0]) - max(dc[0], de[0]))
                    if -0.12 <= _gap <= 0.08:
                        mx_ = (min(max(da[0], db[0]), max(dc[0], de[0])) + max(min(da[0], db[0]), min(dc[0], de[0]))) / 2
                        my_ = (da[1] + dc[1]) / 2
                        # Check if a perpendicular partition wall meets this midpoint (if so, keep as 2 single doors)
                        px1, py1 = int((mx_ - fox) / FINE), int((my_ - .45 - foy) / FINE)
                        px2, py2 = int((mx_ - fox) / FINE), int((my_ + .45 - foy) / FINE)
                        has_part = (0 <= py1 < wf.shape[0] and 0 <= px1 < wf.shape[1] and wf[py1, px1]) or (0 <= py2 < wf.shape[0] and 0 <= px2 < wf.shape[1] and wf[py2, px2])
                        if not has_part:
                            x0_, x1_ = min(da[0], db[0], dc[0], de[0]), max(da[0], db[0], dc[0], de[0])
                            found = (_j, [[x0_, my_], [x1_, my_]]); break
                elif _va and _vc and abs(da[0] - dc[0]) < .08:
                    _gap = max(min(dc[1], de[1]) - max(da[1], db[1]), min(da[1], db[1]) - max(dc[1], de[1]))
                    if -0.12 <= _gap <= 0.08:
                        mx_ = (da[0] + dc[0]) / 2
                        my_ = (min(max(da[1], db[1]), max(dc[1], de[1])) + max(min(da[1], db[1]), min(dc[1], de[1]))) / 2
                        px1, py1 = int((mx_ - .45 - fox) / FINE), int((my_ - foy) / FINE)
                        px2, py2 = int((mx_ + .45 - fox) / FINE), int((my_ - foy) / FINE)
                        has_part = (0 <= py1 < wf.shape[0] and 0 <= px1 < wf.shape[1] and wf[py1, px1]) or (0 <= py2 < wf.shape[0] and 0 <= px2 < wf.shape[1] and wf[py2, px2])
                        if not has_part:
                            y0_, y1_ = min(da[1], db[1], dc[1], de[1]), max(da[1], db[1], dc[1], de[1])
                            found = (_j, [[mx_, y0_], [mx_, y1_]]); break
        if found:
            _j, _span = found; _merged_idx.add(_j)
            _merged_doors.append({**d1, 'double': True, 'drawing': _span, 'line': [world(_span[0]), world(_span[1])]})
        else:
            _merged_doors.append(d1)
    door_list = _merged_doors
    # Merge door-gap wall patches into wf first so there are ZERO wall-wall or wall-lintel overlaps (z-fighting).
    _gap_rects = fill_door_gaps(fine_rects(wf), [tuple(drawing(q) for q in dd_['line']) for dd_ in door_list if np.hypot(*(np.array(drawing(dd_['line'][0])) - np.array(drawing(dd_['line'][1])))) > .3], [q['rect'] for q in sills] + [r_ for e_ in exits for r_ in e_['rect']], GAP_REPORT, LABEL[k])
    for _gr in _gap_rects: fine_poly(box(*_gr), wf)
    # Clear exit openings and inner door passages from wf so no wall box ever overlaps an exit header or doorway.
    _door_clear = np.zeros_like(wf)
    for e_ in exits:
        for r_ in e_['rect']: fine_poly(box(*r_), _door_clear)
    for dr in door_list:
        a2, b2 = [np.array(drawing(q)) for q in dr['line']]; L2 = np.hypot(*(b2 - a2))
        if L2 < .3: continue
        u2 = (b2 - a2) / L2; n2 = np.array([-u2[1], u2[0]])
        fine_poly(Polygon([a2 + u2 * .02 - n2 * .25, b2 - u2 * .02 - n2 * .25, b2 - u2 * .02 + n2 * .25, a2 + u2 * .02 + n2 * .25]), _door_clear)
    wf &= 1 - _door_clear
    # Lintels: one box per door, as thick as the wall at its jambs (never overlapping wf).
    lint = np.zeros_like(wf); lint_up = np.zeros_like(wf)
    raise_h = STAGE_H if k == 'B' else H108
    for dr in door_list:
        a2, b2 = [np.array(drawing(q)) for q in dr['line']]; L2 = np.hypot(*(b2 - a2))
        if L2 < .3: continue
        if k == 'B' and RAISED_DOOR_ZONE.contains(Point(*((a2 + b2) / 2))): dr['raise'] = STAGE_H   # user 2026-11-25: doors on the stage-height floor rise with it (frame head and lintel were 0.8 m too low)
        if k == '1' and RAISED_DOOR_ZONE_1F.contains(Point(*((a2 + b2) / 2))): dr['raise'] = H108
        u2 = (b2 - a2) / L2; n2 = np.array([-u2[1], u2[0]]); lo, hi = [], []
        for pnt in (a2 - u2 * .12, b2 + u2 * .12, a2 - u2 * .2, b2 + u2 * .2, a2 - u2 * .45, b2 + u2 * .45):
            ts = [t for t in np.arange(-.4, .401, FINE / 2) if (lambda q: 0 <= q[1] < wf.shape[0] and 0 <= q[0] < wf.shape[1] and wf[q[1], q[0]])([int((pnt[0] + n2[0] * t - fox) / FINE), int((pnt[1] + n2[1] * t - foy) / FINE)])]
            runs_ = []   # contiguous pieces of wall across the jamb: the one nearest the door line is the door's wall
            for t in ts:
                if runs_ and t - runs_[-1][1] < FINE * 1.1: runs_[-1][1] = t
                else: runs_.append([t, t])
            runs_ = [v for v in runs_ if v[0] <= 0 <= v[1] or (v[0] > -.39 and v[1] < .39)]   # cut off by the search window: a partition meeting the door at right angles, not the door's own wall (headers hung 0.3 m inside the room, 2026-12-27)
            if runs_:
                q_ = min(runs_, key=lambda v: max(v[0], -v[1], 0)); lo.append(q_[0]); hi.append(q_[1])
        if not lo and not dr.get('manual'):   # nothing to frame: drop it only where the user re-drew the walls around it
            mid_ = (a2 + b2) / 2
            if any(e_['kind'] in ('wall', 'open', 'door') and LineString([e_['a'], e_['b']]).distance(Point(*mid_)) < .6 for e_ in OVERRIDES.get(LABEL[k], [])):
                dr['_nowall'] = True; continue
        if lo:   # a column beside the door is thicker than the wall the door stands in: take the thinnest reading (2026-12-24; headers used to be as deep as the column)
            thick_ = [h_ - l_ for l_, h_ in zip(lo, hi)]; i_ = min((i for i in range(len(lo)) if thick_[i] >= .08), key=lambda i: thick_[i], default=0)
            t0, t1 = float(lo[i_]), float(hi[i_])
        else: t0, t1 = -.1, .1
        if t1 - t0 < .08: t0, t1 = -.1, .1
        if dr['kind'] == 'toilet' and WC.thin_frame(LABEL[k], (a2 + b2) / 2): t0, t1 = -.07, .07   # recess corners would read as thick walls
        dr['frame'] = [round(t1 - t0, 3), round((t0 + t1) / 2, 3)] if t1 - t0 <= .45 else [.25, 0.0]   # thicker readings (door beside a solid core) fall back to a 0.25 m frame   # user 2026-11-24: every door gets a frame (jambs + head) as thick as the wall at its jambs; centre offset along the normal
        fine_poly(Polygon([a2 - u2 * .08 + n2 * t0, b2 + u2 * .08 + n2 * t0, b2 + u2 * .08 + n2 * t1, a2 - u2 * .08 + n2 * t1]), lint_up if dr.get('raise') else lint)
    lint &= 1 - wf; lint_up &= 1 - wf
    # 1F ADA ramp corner portico opening (user 2026-11-29, floor-1F-current.pdf): open x=42.7..44.25 at y=66.2..66.7 so the ADA ramp landing enters the portico with no wall blocking the turn.
    if k == '1':
        _clr1 = np.zeros_like(wf); fine_poly(box(42.7, 66.15, 44.25, 66.75), _clr1); wf &= 1 - _clr1
        heads.append({'rect': [42.7, 66.46, 44.25, 66.66], 'bottom': 2.4})
    # 2F 204/205 wall gap fixes + 203-205 balcony floor-to-ceiling windows & 204 center glass doors (user 2026-11-29).
    if k == '2':
        fine_poly(box(36.02, 57.66, 36.90, 57.84), wf)   # close 204 north corridor wall gap beside west door
        fine_poly(box(46.17, 57.75, 46.35, 64.30), wf)   # close 204-205 partition wall gap (no door between 204 & 205)
        # Replace standard south balcony windows (y=64.26..64.46, x=31.65..48.85) with floor-to-ceiling glazing (203/205 + 204 sides) and open center glass doors (204 x=38.85..41.85).
        _clr2 = np.zeros_like(wf); fine_poly(box(31.65, 64.15, 48.85, 64.55), _clr2); wf &= 1 - _clr2
        fine_poly(box(34.35, 64.18, 34.52, 64.46), wf)   # 203/204 pier
        fine_poly(box(46.17, 64.18, 46.35, 64.46), wf)   # 204/205 pier
        sills = [q_ for q_ in sills if not (q_['rect'][1] >= 64.1 and q_['rect'][3] <= 64.6 and q_['rect'][0] >= 31.5 and q_['rect'][2] <= 49.0)]
        glass = [g_ for g_ in glass if not (abs(g_['a'][1] - 64.4) < .35 and abs(g_['b'][1] - 64.4) < .35 and min(g_['a'][0], g_['b'][0]) >= 31.5 and max(g_['a'][0], g_['b'][0]) <= 49.0)]
        heads.append({'rect': [31.65, 64.26, 48.85, 64.46], 'bottom': 2.4})
        for gx0, gx1 in [(31.70, 34.32), (34.55, 36.70), (36.70, 38.85), (41.85, 44.00), (44.00, 46.15), (46.38, 48.85)]:
            glass.append({'a': [gx0, 64.40], 'b': [gx1, 64.40], 'normal': [0, 1], 'sill': 0.05, 'head': 2.4})
            block_only.append([gx0, 64.30, gx1, 64.50])
        # Center two glass-door leaves (x=38.85..41.85): open walkable portal onto 2F south balcony with side glass door frames.
        door_list.append({'name': '204 陽台門', 'kind': 'balcony', 'drawing': [[38.85, 64.38], [41.85, 64.38]], 'line': [world([38.85, 64.38]), world([41.85, 64.38])], 'frame': [0.20, 0.0], 'manual': True})
    # Fix 乙梯 triangular bay jagged raster teeth on 1F-8F: clear raster boxes in x>65.62, y=55.5..58.1 and use smooth rotated diagWalls.
    if k != 'B':
        _clr_bay = np.zeros_like(wf); fine_poly(box(65.62, 55.55, 67.2, 58.05), _clr_bay); wf &= 1 - _clr_bay
        sills = [q_ for q_ in sills if not (q_['rect'][2] > 65.65 and q_['rect'][1] < 58.1 and q_['rect'][3] > 55.5)]
        heads = [q_ for q_ in heads if not (q_['rect'][2] > 65.65 and q_['rect'][1] < 58.1 and q_['rect'][3] > 55.5)]
        for a_, b_, _ in BAY_GLASS:
            diag_walls.append({'a': a_, 'b': b_, 'w': 0.11, 'bottom': 0.0, 'top': 0.12, 'm': 'outer'})
            diag_walls.append({'a': a_, 'b': b_, 'w': 0.11, 'bottom': FLOOR_H - 0.30, 'top': FLOOR_H - SLAB, 'm': 'outer'})
            # painted inner face of the band between two storeys' glass (it showed brick inside the stairwell)
            ia_, ib_ = [[round(q_[0] - _[0] * .118, 3), round(q_[1] - _[1] * .118, 3)] for q_ in (a_, b_)]
            if k == '1': diag_walls.append({'a': ia_, 'b': ib_, 'w': .008, 'bottom': 0.0, 'top': .12, 'm': 'inner'})
            diag_walls.append({'a': ia_, 'b': ib_, 'w': .008, 'bottom': FLOOR_H - .30, 'top': FLOOR_H + .12 if k != '8' else FLOOR_H - SLAB, 'm': 'inner'})
    # 3F-6F balconies (陽台, user 2026-11-29): open-air exterior edges with 1.1 m brick parapets (女兒牆), no full-height outer wall.
    if k in ('3', '4', '5', '6'):
        for sp in spaces:
            if sp['type'] != 'balcony' and '陽台' not in sp.get('name', ''): continue
            if not sp.get('polys'): continue
            bx0, by0, bx1, by1 = Polygon(sp['polys'][0]).bounds
            _clrb = np.zeros_like(wf)
            if by1 > 65.8:   # south balcony (303/305/306/605): open south face at y=66.4..66.6 + 1.1 m parapet
                fine_poly(box(bx0, 66.25, bx1, 66.75), _clrb); wf &= 1 - _clrb
                glass = [g_ for g_ in glass if not (abs(g_['a'][1] - 66.6) < .35 and min(g_['a'][0], g_['b'][0]) >= bx0 - .2 and max(g_['a'][0], g_['b'][0]) <= bx1 + .2)]
                sills = [q_ for q_ in sills if not (q_['rect'][1] >= 66.2 and q_['rect'][0] >= bx0 - .2 and q_['rect'][2] <= bx1 + .2)]
                heads = [q_ for q_ in heads if not (q_['rect'][1] >= 66.2 and q_['rect'][0] >= bx0 - .2 and q_['rect'][2] <= bx1 + .2)]
                sills.append({'rect': [round(bx0, 2), 66.40, round(bx1, 2), 66.60], 'top': 1.1, 'low': True})
            elif bx1 > 60.8 and by1 < 27.0:   # east balcony beside 315/415: open east face at x=61.1..61.4 + 1.1 m parapet
                fine_poly(box(61.0, by0, 61.5, by1), _clrb); wf &= 1 - _clrb
                glass = [g_ for g_ in glass if not (abs(g_['a'][0] - 61.3) < .35 and min(g_['a'][1], g_['b'][1]) >= by0 - .2 and max(g_['a'][1], g_['b'][1]) <= by1 + .2)]
                sills = [q_ for q_ in sills if not (q_['rect'][0] >= 60.95 and q_['rect'][1] >= by0 - .2 and q_['rect'][3] <= by1 + .2)]
                heads = [q_ for q_ in heads if not (q_['rect'][0] >= 60.95 and q_['rect'][1] >= by0 - .2 and q_['rect'][3] <= by1 + .2)]
                sills.append({'rect': [61.10, round(by0, 2), 61.30, round(by1, 2)], 'top': 1.1, 'low': True})
    # West end of the corridor, 3F-8F: the sheets draw only a low wall between the two columns outside the corridor window, not a full-height one (2026-12-27; its height is an estimate).
    if k in '345678':
        _clrw = np.zeros_like(wf); fine_poly(box(16.3, 55.69, 17.14, 57.34), _clrw); wf &= 1 - _clrw
        sills.append({'rect': [16.45, 55.69, 16.65, 57.36], 'top': 1.1, 'low': True})
    # Clean both elevator banks (user 2026-11-29): 2 elevator shafts + sealed X machine room + water dispenser in low curb facing corridor.
    if k in ALL_FLOORS:
        _clr_el = np.zeros_like(wf)
        fine_poly(box(42.05, 48.35, 44.50, 54.55), _clr_el)   # south elevator bank + machine shaft + dispenser bay
        fine_poly(box(46.70, 23.65, 52.80, 26.15), _clr_el)   # north elevator bank + machine shaft + dispenser bay
        wf &= 1 - _clr_el
        # No water dispenser is drawn on B1 and 5F (the north one stood in the B1 driveway), 2026-12-24.
        # South bank: 2 shafts (y48.4..52.2) facing west + sealed X machine shaft (y52.2..53.2) + low curb & west-facing water dispenser (y53.25..54.45)
        fine_poly(box(42.20, 48.40, 44.45, 53.22), wf)
        if k not in ('B', '5'): sills.append({'rect': [42.70, 53.25, 44.30, 54.45], 'top': 0.12, 'low': True})
        if k not in ('B', '5'): furniture.append({'r': [43.25, 53.52, 44.15, 54.18], 'y': [0.12, 1.48], 'm': 'steel', 'room': '飲水機', 'kind': 'dispenser', 'face': 'x0'})
        if k not in ('B', '5'): fblocks.append([43.20, 53.48, 44.20, 54.22])
        # North bank: 2 shafts (x47.8..51.6) facing south + sealed X machine shaft (x51.6..52.7) + low curb & south-facing water dispenser (x46.75..47.8)
        fine_poly(box(47.80, 23.75, 52.72, 26.05), wf)
        if k not in ('B', '5'): sills.append({'rect': [46.75, 23.85, 47.78, 25.60], 'top': 0.12, 'low': True})
        if k not in ('B', '5'): furniture.append({'r': [46.96, 24.45, 47.62, 25.35], 'y': [0.12, 1.48], 'm': 'steel', 'room': '飲水機', 'kind': 'dispenser', 'face': 'y1'})
        if k not in ('B', '5'): fblocks.append([46.96, 24.45, 47.62, 25.35])
    # Close user-requested doors (104, 114, 117, 113-1, 113-2, 演講廳空調機房, 庚梯左側, 208, 214) with solid wood door leaves.
    CLOSED_DOOR_NAMES = {'104', '114', '117', '113-1', '113-2', '208', '214'}
    for dr in door_list:
        a2, b2 = [np.array(drawing(q)) for q in dr['line']]
        mid2 = (a2 + b2) / 2
        should_close = (
            dr.get('name') in CLOSED_DOOR_NAMES
            or (k == '1' and abs(mid2[0] - 2.45) < .8 and abs(mid2[1] - 20.6) < .5)       # 演講廳空調機房
            or (k == '1' and abs(mid2[0] - 11.52) < .4 and 17.0 <= mid2[1] <= 19.2)       # 庚梯左側雙開門
        )
        if should_close:
            L2 = np.hypot(*(b2 - a2))
            if L2 > .25:
                u2 = (b2 - a2) / L2; n2 = np.array([-u2[1], u2[0]])
                pts_leaf = [a2 - n2 * .035, b2 - n2 * .035, b2 + n2 * .035, a2 + n2 * .035]
                xs_l, ys_l = [p[0] for p in pts_leaf], [p[1] for p in pts_leaf]
                door_leaves.append([round(min(xs_l), 3), round(min(ys_l), 3), round(max(xs_l), 3), round(max(ys_l), 3)])
    # Compute full display label and corridor-facing normal for every door plaque (user 2026-11-29).
    corr_mask = np.zeros((H, W), np.uint8)
    for sp in spaces:
        if sp['type'] in ('corridor', 'plaza', 'garage'): corr_mask |= sp['mask']
    sp_by_num = {sp.get('num'): sp['name'] for sp in spaces if sp.get('num')}
    for dr in door_list:
        a2, b2 = [np.array(drawing(q)) for q in dr['line']]; L2 = np.hypot(*(b2 - a2))
        if L2 < .3: continue
        u2 = (b2 - a2) / L2; n2 = np.array([-u2[1], u2[0]]); mid2 = (a2 + b2) / 2
        p_pos, p_neg = to_px(mid2 + n2 * .7), to_px(mid2 - n2 * .7)
        c_pos = (0 <= p_pos[1] < H and 0 <= p_pos[0] < W and corr_mask[p_pos[1], p_pos[0]] > 0)
        c_neg = (0 <= p_neg[1] < H and 0 <= p_neg[0] < W and corr_mask[p_neg[1], p_neg[0]] > 0)
        out_n = n2 if (c_pos and not c_neg) else (-n2 if (c_neg and not c_pos) else n2)
        dr['out'] = [round(float(out_n[0]), 3), round(float(out_n[1]), 3)]
        nm = dr.get('name', '')
        full = sp_by_num.get(nm, nm)
        if len(full) > 12: full = full.split('(')[0].replace('教務處燕巢教務組', '').replace('學生事務', '').strip() or nm
        dr['label'] = full
    for q_ in sills:   # floor containment (AGENTS.md): only walls of the outer shell may reach into the slab; interior sills stand on their own floor
        if not q_.get('low') and Pk.exterior.distance(box(*q_['rect'])) > .5: q_['low'] = True
    if k == '2':   # bits left of the dashed equipment boxes beside 202 and 丙梯, a stub at the plaza column and a stroke of the 走廊 label: no wall is drawn there
        for r_ in ([32.2, 55.35, 32.5, 55.62], [46.25, 23.25, 46.84, 23.86], [46.35, 20.68, 46.84, 21.02], [16.3, 46.3, 16.7, 46.9], [44.2, 15.6, 44.49, 16.3]):
            _clr3 = np.zeros_like(wf); fine_poly(box(*r_), _clr3); wf &= 1 - _clr3
    for r_ in LEAF_BLOBS.get(k, []): _clr3 = np.zeros_like(wf); fine_poly(box(*r_), _clr3); wf &= 1 - _clr3
    for r_ in DRAWN_WALLS.get(k, []) + (UPPER_WALLS if k in '345678' else []): fine_poly(Polygon(r_) if len(r_) > 4 or not np.isscalar(r_[0]) else box(*r_), wf)
    if k == '1':   # outline-corner blob between the two leaves of the 全家超商B區 door, and one beside the 男廁 door: nothing is drawn there
        for r_ in ([8.62, 46.12, 9.2, 46.84], [23.96, 46.32, 24.46, 46.5]):
            _clr3 = np.zeros_like(wf); fine_poly(box(*r_), _clr3); wf &= 1 - _clr3
    # Outer windows: the sheet's own frame lines were read as a thin wall standing right behind the glass. Where the sheet draws a window there, the room side is opened.
    for g_ in glass:
        (ax, ay), (bx, by), (nx, ny) = g_['a'], g_['b'], g_['normal']
        if min(abs(nx), abs(ny)) > .2: continue
        i_ = 0 if abs(ny) > .5 else 1; lo_, hi_ = sorted((g_['a'][i_], g_['b'][i_])); line_ = g_['a'][1 - i_]; sg_ = -1 if (nx, ny)[1 - i_] > 0 else 1
        drawn_ = sum(max(0, min(hi_, max(w['a'][i_], w['b'][i_])) - max(lo_, min(w['a'][i_], w['b'][i_]))) for w in WF.get('frames', []) if abs(w['a'][i_] - w['b'][i_]) > .4 and abs(w['a'][1 - i_] - line_) < .6)
        if drawn_ < .5 * (hi_ - lo_): continue
        q_ = [0] * 4; q_[i_], q_[i_ + 2] = lo_, hi_; q_[1 - i_], q_[3 - i_] = sorted((line_, line_ + sg_ * .7))
        _clr4 = np.zeros_like(wf); fine_poly(box(*q_), _clr4); wf &= 1 - _clr4
    # Windows between rooms and corridors (1F: opening layer; 2F: read from the window symbol): user 2026-12-23, these were built as blank walls. The exact wall thickness is
    # cut on the fine grid; the outer facade, toilets and hand-drawn walls keep what they have. Sill / head heights are not on the plan (model values).
    for w_ in WF.get('windows', []):
        a_, b_ = np.array(w_['a']), np.array(w_['b']); mid_ = (a_ + b_) / 2; ax_ = 0 if abs(b_[0] - a_[0]) > abs(b_[1] - a_[1]) else 1
        if Pk.exterior.distance(Point(*mid_)) < .5 or any(g_.buffer(.2).intersects(LineString([a_, b_])) for g_ in toilet_polys): continue
        lo_, hi_ = a_[ax_] + .04, b_[ax_] - .04; c_ = mid_[1 - ax_]
        probe = np.zeros_like(wf); q_ = [0] * 4; q_[ax_], q_[ax_ + 2], q_[1 - ax_], q_[3 - ax_] = lo_, hi_, c_ - .3, c_ + .3; fine_poly(box(*q_), probe)
        ys_, xs_ = np.nonzero(probe); block = wf[ys_.min():ys_.max() + 1, xs_.min():xs_.max() + 1]; own = ov_fine[ys_.min():ys_.max() + 1, xs_.min():xs_.max() + 1]
        if ax_ == 0: block, own = block.T, own.T   # rows along the wall, columns across it
        c0 = block.shape[1] // 2
        if block[:, c0 - 1:c0 + 2].max(1).mean() < .95 or own[:, c0].mean() > .5: continue
        across = np.nonzero(block.mean(0) > .5)[0]; origin = (fox, foy)[1 - ax_] + (xs_ if ax_ else ys_).min() * FINE - FINE / 2
        t0_, t1_ = origin + across.min() * FINE, origin + (across.max() + 1) * FINE
        if t1_ - t0_ > .5: continue
        q_[ax_], q_[ax_ + 2], q_[1 - ax_], q_[3 - ax_] = lo_, hi_, t0_ + FINE / 2, t1_ - FINE / 2
        cut_ = np.zeros_like(wf); fine_poly(box(*q_), cut_); hole = [q for q in fine_rects(cut_)][0]; wf &= 1 - cut_
        sills.append({'rect': hole, 'top': INNER_WINDOW[0], 'low': True}); heads.append({'rect': hole, 'bottom': INNER_WINDOW[1]})
        m0, m1 = [(hole[0] + hole[2]) / 2, (hole[1] + hole[3]) / 2], [(hole[0] + hole[2]) / 2, (hole[1] + hole[3]) / 2]; m0[ax_], m1[ax_] = hole[ax_], hole[ax_ + 2]
        glass.append({'a': [round(v, 3) for v in m0], 'b': [round(v, 3) for v in m1], 'normal': [0, 1] if ax_ == 0 else [1, 0], 'sill': INNER_WINDOW[0], 'head': INNER_WINDOW[1], 'inner': round(hole[3 - ax_] - hole[1 - ax_], 3)})
    for r_, sill_, head_, n_ in GLAZED.get(k, []):   # glazing the sheet draws inside walls that were hand-drawn or audited as solid
        ax_ = 0 if r_[2] - r_[0] > r_[3] - r_[1] else 1; cut_ = np.zeros_like(wf); q_ = list(r_); q_[1 - ax_] -= .16; q_[3 - ax_] += .16; fine_poly(box(*q_), cut_); wf &= 1 - cut_
        sills.append({'rect': r_, 'top': sill_, 'low': True}); heads.append({'rect': r_, 'bottom': head_}); block_only.append(r_); mid_ = (r_[1 - ax_] + r_[3 - ax_]) / 2
        for j_ in range(n_):
            m0, m1 = [mid_, mid_], [mid_, mid_]; m0[ax_], m1[ax_] = (r_[ax_] + (r_[ax_ + 2] - r_[ax_]) * t_ / n_ for t_ in (j_, j_ + 1))
            glass.append({'a': [round(v, 3) for v in m0], 'b': [round(v, 3) for v in m1], 'normal': [0, 1] if ax_ == 0 else [1, 0], 'sill': sill_, 'head': head_, 'inner': round(r_[3 - ax_] - r_[1 - ax_], 3)})
    if LABEL[k] in WC.FLOORS:   # inside the toilets keep exactly the measured walls (no 10 cm raster bumps); window cuts stay open
        keep_f = ov_fine | up(band & walls_final)
        for q_ in sills:
            if not q_.get('wc'): fz_ = np.zeros_like(wf); fine_poly(box(*q_['rect']), fz_); keep_f &= 1 - fz_
        for r in WC.layout(LABEL[k]).fine:
            fz_ = np.zeros_like(wf); fine_poly(box(*r), fz_); wf = np.where(fz_ > 0, keep_f, wf).astype(np.uint8)
    # Lift / stair cores: the same measured walls on every floor (see core_walls), then the working lifts: hollow the four cars and open their landing doors.
    core_clear, core_solid, core_doors = core_walls(k); yi_clear, yi_solid = yi_walls(k); core_clear += yi_clear; core_solid += yi_solid
    ding_clear, ding_solid, ding_doors = ding_walls(k); core_clear += ding_clear; core_solid += ding_solid; core_doors.update(ding_doors)
    if k != 'B':
        in_ding = lambda x, y: x > 47.5 and 4.7 < y < 10.6
        glass = [g_ for g_ in glass if not in_ding(*[(g_['a'][i] + g_['b'][i]) / 2 for i in (0, 1)])]
        sills, heads = ([q_ for q_ in l_ if not in_ding((q_['rect'][0] + q_['rect'][2]) / 2, (q_['rect'][1] + q_['rect'][3]) / 2)] for l_ in (sills, heads))
        w_ = [47.92, DING_WINDOW[0], 48.04, DING_WINDOW[1]]
        glass.append({'a': [48.04, DING_WINDOW[1]], 'b': [48.04, DING_WINDOW[0]], 'normal': [1.0, 0.0], 'sill': .9, 'head': 2.4}); sills.append({'rect': w_, 'top': .9}); heads.append({'rect': w_, 'bottom': 2.4})
    if k == '1': _z = np.zeros_like(wf); fine_poly(box(36.5, 53.26, 38.0, 53.75), _z); lint &= 1 - _z   # header of a door that is not drawn, hanging south of 甲梯
    if k == '8': _z = np.zeros_like(wf); fine_poly(box(36.6, 53.28, 39.4, 53.75), _z); lint &= 1 - _z; wf &= 1 - _z   # the same doors read twice
    if k == '2':   # corridor door onto the plaza walk: one double door in the drawn wall, its leaves folded into the recess (there was a second door and a block)
        core_clear += [[21.64, 55.36, 22.55, 57.65], [21.2, 55.66, 21.7, 57.32]]; core_solid += [[21.50, 57.30, 21.63, 57.70]]; core_clear.append([36.5, 30.0, 38.7, 30.5]); core_solid += [[36.4, 30.26, 36.62, 30.46], [38.58, 30.26, 38.8, 30.46]]   # clean jambs at the opening from the 陽台
        for e_ in exits:
            if abs(drawing(e_['line'][0])[1] - 30.4) < .05: e_['rect'] = [[36.62, 30.26, 38.58, 30.46]]
        core_doors['中央廣場（屋頂 +3.70）'] = [([21.565, 55.66], [21.565, 57.30], .13)]
    def carve(m, boxes):
        c_ = np.zeros_like(m); [fine_poly(box(*r_), c_) for r_ in boxes]; return c_
    _z = carve(wf, core_clear); wf &= 1 - _z; lint &= 1 - _z; lint_up &= 1 - _z
    wf |= carve(wf, core_solid); lint &= 1 - wf
    wf &= 1 - carve(wf, [lift_['shaft'] for lift_ in LIFTS] + [lift_['opening'] for lift_ in LIFTS])
    lint |= carve(wf, [lift_['opening'] for lift_ in LIFTS]) & (1 - carve(wf, [lift_['shaft'] for lift_ in LIFTS])) & (1 - wf)
    zones_ = CORE_DOOR_ZONE + ([box(21.2, 55.5, 22.5, 57.5)] if k == '2' else [])
    in_core = lambda d_: any(g_.contains(LineString(d_['drawing']).centroid) for g_ in zones_)
    kinds_ = {d_['name']: d_ for d_ in door_list if in_core(d_)}; at_ = min((i_ for i_, d_ in enumerate(door_list) if in_core(d_)), default=len(door_list))
    fresh_ = []
    for name_, list_ in core_doors.items():
        for a_, b_, t_ in list_:
            fresh_.append({**{q_: v_ for q_, v_ in kinds_.get(name_, {'kind': 'stair'}).items() if q_ not in ('raise', '_nowall')}, 'name': name_, 'drawing': [a_, b_], 'line': [world(a_), world(b_)], 'frame': [t_, 0.0]})
            ax_ = 0 if a_[1] == b_[1] else 1; r_ = [0] * 4; r_[ax_], r_[ax_ + 2], r_[1 - ax_], r_[3 - ax_] = a_[ax_], b_[ax_], a_[1 - ax_] - t_ / 2, a_[1 - ax_] + t_ / 2
            hole_ = carve(wf, [r_]); lint |= hole_ & (1 - wf)
    door_list[:] = [d_ for d_ in door_list[:at_] if not in_core(d_)] + fresh_ + [d_ for d_ in door_list[at_:] if not in_core(d_)]
    if k == 'B':   # 乙梯's double door stands in the 12 cm wall as drawn, not in a 50 cm beam
        zone_ = carve(wf, [[58.70, 55.27, 59.45, 57.86]]); lint &= 1 - zone_; lint_up &= 1 - zone_; lint |= carve(wf, [[59.01, 55.27, 59.13, 57.64]]) & (1 - wf)
        for d_ in door_list:
            if box(59.0, 55.2, 59.2, 57.8).contains(LineString(d_['drawing'])): d_.update({'drawing': [[59.07, 55.29], [59.07, 57.62]], 'line': [world([59.07, 55.29]), world([59.07, 57.62])], 'frame': [.12, 0.0]})
    walls_out = fine_rects(wf)
    if k == '1':   # the pier west of the 己梯 window: only its east 0.1 m stands clear of the shop wall, so that part is its own box and gets a brick face outside
        walls_out = [p_ for w in walls_out for p_ in ([[w[0], w[1], 16.25, w[3]], [16.25, *w[1:]]] if 47.9 < w[1] < 48.0 and 16 < w[0] < 16.2 and w[2] < 16.5 else [w])]
    if k != 'B':   # the wall south of 丁梯 runs on outdoors past the column: that part is its own box, so it gets its brick
        walls_out = [p_ for w in walls_out for p_ in ([[w[0], w[1], 48.425, w[3]], [48.425, *w[1:]]] if 10.7 < w[1] < 10.95 and w[0] < 48.4 and w[2] > 48.5 else [w])]
    if k == 'B':   # the column inside the south-east 女廁 is its own box: merged with the outer wall its end was painted brick
        walls_out = [p_ for w in walls_out for p_ in ([[w[0], w[1], 64.7, w[3]], [64.7, *w[1:]]] if 58.2 < w[1] < 58.8 and 60.5 < w[0] < 64.65 and w[2] > 65 else [w])]
    # Prevent fixture/furniture boxes from shallowly clipping into full-height walls (z-fighting / 穿模).
    for it in furniture:
        rx0, ry0, rx1, ry1 = it['r']
        for wx0, wy0, wx1, wy1 in walls_out:
            ox_ = min(rx1, wx1) - max(rx0, wx0); oy_ = min(ry1, wy1) - max(ry0, wy0)
            if ox_ <= 0.005 or oy_ <= 0.005: continue
            if ox_ < oy_ and ox_ < 0.2:
                if rx0 < wx0 < rx1 and wx1 >= rx1: rx1 = round(wx0 - 0.005, 3)
                elif wx0 <= rx0 < wx1 and wx1 < rx1: rx0 = round(wx1 + 0.005, 3)
            elif oy_ <= ox_ and oy_ < 0.2:
                if ry0 < wy0 < ry1 and wy1 >= ry1: ry1 = round(wy0 - 0.005, 3)
                elif wy0 <= ry0 < wy1 and wy1 < ry1: ry0 = round(wy1 + 0.005, 3)
        if rx1 - rx0 > 0.04 and ry1 - ry0 > 0.04: it['r'] = [rx0, ry0, rx1, ry1]
    toilets = None
    if LABEL[k] in WC.FLOORS:   # stall doors, signs, and the tiled faces / floor of each room, read off the walls just built
        solid_w = unary_union([box(*w) for w in walls_out] + [box(*q['rect']) for q in sills if not q.get('wc')]).buffer(.004, join_style=2)
        toilets = {**WC.extras(LABEL[k]), 'tileTop': WC.TILE_TOP, 'faces': [], 'floor': []}
        door_cut = unary_union([LineString(d['drawing']).buffer(.12, cap_style=3) for d in door_list if d['kind'] == 'toilet'])
        for rect_, seed_ in WC.layout(LABEL[k]).rooms:
            free_ = box(*rect_).difference(solid_w).difference(unary_union([box(*q) for q in WC.layout(LABEL[k]).recesses])); free_ = next(g for g in ([free_] if free_.geom_type == 'Polygon' else free_.geoms) if g.contains(Point(*seed_)))
            toilets['floor'] += [[world(q) for q in list(t.exterior.coords)[:-1]] for t in constrained_delaunay_triangles(free_).geoms if t.area > 1e-6]
            for hole_, ring_ in [(False, free_.exterior), *((True, h_) for h_ in free_.interiors)]:
                c_ = list(ring_.coords); area2 = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(c_, c_[1:])); ccw = (area2 > 0) != hole_   # free floor on the left of a→b
                for p_, q_ in zip(c_, c_[1:]):
                    seg = LineString([p_, q_]).difference(door_cut)
                    for g_ in ([seg] if seg.geom_type == 'LineString' else seg.geoms):
                        if g_.length < .02: continue
                        (xa, ya), (xb, yb) = g_.coords[0], g_.coords[-1]
                        if solid_w.distance(Point((xa + xb) / 2, (ya + yb) / 2)) > .02: continue   # an opening, not a wall face
                        toilets['faces'].append([round(v, 3) for v in ((xa, ya, xb, yb) if ccw else (xb, yb, xa, ya))])
    if k == '1':
        for r_, top_ in ARCADE_KERB: furniture.append({'r': r_, 'y': [0, top_], 'm': 'trim', 'room': '騎樓'}); block_only.append(r_)
    floors_out.append({**({'toilets': toilets} if toilets else {}), 'garagePoly': garage_poly, 'stallLines': [[round(v, 3) for v in r] for r in stall_lines], 'garageLights': garage_lights, **({'swingDoors': GLASS_DOORS[k], 'doorPosts': DOOR_POSTS[k]} if k in GLASS_DOORS else {}), 'openAreas': [OPEN_2F] if k == '2' else ([DRIVE_OPEN_B1] if k == 'B' else ([[29.4, 15.55, 31.8, 24.55]] if k == '1' else [])), 'key': k, 'label': LABEL[k], 'level': LEVEL[k], 'outline': ring_coords(Pk), 'walls': walls_out, 'diagWalls': diag_walls, 'blockOnly': block_only, 'lintels': fine_rects(lint) + [r_ + [raise_h] for r_ in fine_rects(lint_up)],
                       'sills': sills, 'heads': heads, 'windows': glass, 'furniture': furniture, 'furnitureBlocks': fblocks, **({'pieces': pieces} if k in ('1', '8') else {}), 'doors': [d for d in door_list if not d.get('_nowall')], 'doorLeaves': [q for q in door_leaves if not any(LineString([g_['a'], g_['b']]).distance(box(*q)) < .1 for g_ in GLASS_DOORS.get(k, []))], 'exits': exits, 'stairs': stairs, 'voidMask': void,
                       'spaces': [{'name': s['name'], 'num': s.get('num'), 'type': s['type'], 'anchor': world(s['anchor']) if s['anchor'] else None} for s in spaces]})

for i, fl in enumerate(floors_out):
    slab = OUTLINE[fl['key']]
    if fl['key'] == 'B': slab = slab.difference(box(*RAMP_SLOPE['rect'])); fl['ramp'] = RAMP_SLOPE
    if i > 0:
        for st in stairs_by_floor[ORDER[i - 1]]:
            slab = slab.difference(box(*st['hole']))
            for r_ in st.get('extraHoles', []): slab = slab.difference(box(*r_).buffer(.01, join_style=2))
    vm = fl.pop('voidMask')
    if vm.any():
        cs, _ = cv2.findContours(vm, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        for c in cs:
            pts = [[ox + x * CELL, oy + y * CELL] for x, y in c.reshape(-1, 2)]
            if len(pts) > 2: slab = slab.difference(Polygon(pts).buffer(0))
    if fl['key'] == '2': slab = slab.difference(Polygon(HOLE_2F))
    if fl['key'] not in ('B', '1'): slab = slab.difference(DING_RECESS.union(box(48.0, 4.65, 48.1, 10.35)))   # its edge ends inside the wall, else it flickers through the brick; 1F keeps its floor there: it covers the basement
    ceil = slab.buffer(0)
    if fl['key'] == '1': ceil = ceil.difference(DING_RECESS)
    if fl['key'] != 'B': fl['wallOutline'] = ring_coords(Polygon(fl['outline']).difference(unary_union([DING_RECESS, box(16.0, 55.2, 17.27, 57.42)] if i >= 3 else [DING_RECESS])).buffer(0))   # 3F-8F: the recess outside the corridor's west window is outdoors
    if fl['key'] == '1':
        ceil = unary_union([ceil, box(*GENG_HOLE)]); slab = slab.difference(ARCADE_STAIR)
    if fl['key'] == '2':
        slab = unary_union([slab, TERRACE_2F_SLABS])
        fl['outline'] = ring_coords(unary_union([OUTLINE['2'], TERRACE_2F_SLABS]).buffer(0))
        fl['sills'] = list(fl.get('sills', [])) + TERRACE_2F_PARAPETS
    slab = slab.buffer(0); parts = [slab] if slab.geom_type == 'Polygon' else list(slab.geoms)
    fl['slab'] = [[ring_coords(p), *[[[round(x, 3), round(y, 3)] for x, y in h.coords][:-1] for h in p.interiors]] for p in parts if p.area > .5]
    fl['slabTriangles'] = [[world(q) for q in list(t.exterior.coords)[:-1]] for p in parts for t in constrained_delaunay_triangles(p).geoms if t.area > 1e-6]
    if fl['key'] == '2':
        outdoor = unary_union([TERRACE_2F_SLABS, box(*SEMI_OPEN_2F)])
        fl['wallOutline'] = ring_coords(Polygon(fl['outline']).difference(unary_union([box(*SEMI_OPEN_2F), DING_RECESS])).buffer(0))
        # the open terraces keep daylight tiles; the indoor tiles are unlit and would glow outside at night
        for name, area in (('tileTriangles', slab.difference(outdoor)), ('outdoorTriangles', slab.intersection(outdoor))):
            fl[name] = [[world(q) for q in list(t.exterior.coords)[:-1]] for p in getattr(area, 'geoms', [area]) if p.geom_type == 'Polygon' and p.area > .01 for t in constrained_delaunay_triangles(p).geoms if t.area > 1e-6]
    # Suspended T-bar ceiling (user 2026-11-19): over the floor, open over stair halls (this floor's flights and the
    # ones arriving from below that continue upward), the 己梯 opening and the double-height lecture hall.
    for st in stairs_by_floor[fl['key']] + (stairs_by_floor[ORDER[i - 1]] if i > 0 else []):
        if st.get('noCeilHole'): continue
        if st.get('id') == '庚梯' and fl['key'] == '1': continue
        ceil = ceil.difference(box(*st['rect']).buffer(.05, join_style=2))
        for r_ in st.get('extraHoles', []): ceil = ceil.difference(box(*r_).buffer(.05, join_style=2))
        if st.get('tiers') and st.get('id') == '理學院階梯教室': ceil = ceil.difference(box(*HALL_OPEN_1F))
    for r in fl['openAreas']: ceil = ceil.difference(box(*r))
    if fl['key'] == 'B': fl['bulkheads'] = BULKHEADS_B1
    if fl['key'] == '1': ceil = ceil.union(hall_ceiling(slab))   # B05 is lit by its own ceiling, not by the underside of the plaza (user 2026-12-24)
    if fl['key'] == '2': ceil = ceil.difference(box(*SEMI_OPEN_2F))
    gpoly = fl.pop('garagePoly')
    if gpoly is not None and not gpoly.is_empty:
        ceil = ceil.difference(gpoly)
        if fl['key'] == 'B':   # the halls' ceilings must end at their doors: 0.3-0.5 m flaps hung out over the driveway (2026-12-27)
            solid_ = unary_union([box(*r_[:4]) for r_ in fl["walls"] + fl["lintels"]]).buffer(.03, join_style=2)
            pieces_ = ceil.difference(solid_)
            ceil = ceil.difference(unary_union([g_.buffer(.04) for g_ in getattr(pieces_, 'geoms', [pieces_]) if g_.area < 1.6 and g_.distance(gpoly) < .08]))
        tp = slab.difference(gpoly).buffer(0); gp2 = slab.intersection(gpoly).buffer(0)
        tri = lambda P: [[world(q) for q in list(t.exterior.coords)[:-1]] for g in ([P] if P.geom_type == 'Polygon' else [x for x in getattr(P, 'geoms', []) if x.geom_type == 'Polygon']) if g.area > .2 for t in constrained_delaunay_triangles(g).geoms if t.area > 1e-6]
        fl['tileTriangles'] = tri(tp); fl['garageTriangles'] = tri(gp2)
        # Dashed lane curves from the drawing (scripts/extract-zhili-lanes.py): white paint on the garage floor, user 2026-11-23.
        lane_f = root / 'buildings/zhili/lanes.json'
        if fl['key'] == 'B' and lane_f.exists():
            lanes = unary_union([Polygon(q).buffer(0) for q in json.loads(lane_f.read_text()).get('B1', []) if len(q) > 2]).intersection(gp2).buffer(0)
            fl['laneTriangles'] = [[world(q) for q in list(t.exterior.coords)[:-1]] for g in (list(lanes.geoms) if hasattr(lanes, 'geoms') else [lanes]) if g.geom_type == 'Polygon' and g.area > .005 for t in constrained_delaunay_triangles(g).geoms if t.area > 1e-7]
    ceil = ceil.buffer(0); cparts = [ceil] if ceil.geom_type == 'Polygon' else [g for g in ceil.geoms if g.geom_type == 'Polygon']
    fl['ceilingTriangles'] = [[world(q) for q in list(t.exterior.coords)[:-1]] for p in cparts if p.area > .5 for t in constrained_delaunay_triangles(p).geoms if t.area > 1e-6]
# ---- 乙梯 stacked up to 8F (user 2026-11-24: 3F and above are hollowed out and the stair is built) ----
# The upper floors stay a solid brick volume (facade windows only) except this stair hall: the same two-flight stair as 1F
# (same rect and treads, landing running on into the glazed bay) on every floor, band walls round the hall, the bay glass
# as real window openings. Only 乙梯 climbs; its hall is closed off from the rest of each solid floor.
HALL_O = Polygon([(60.8, 55.01), (65.72, 55.01), (65.72, 55.7), (66.97, 56.8), (65.72, 57.9), (65.72, 59.11), (60.8, 59.11)]).intersection(TOWER).buffer(0)
st_ji = next(st for st in stairs_by_floor['1'] if st['id'] == '乙梯')
def stair_holes(st): return [box(*st['hole'])] + [box(*r_).buffer(.01, join_style=2) for r_ in st.get('extraHoles', [])]
def tris(P): return [[world(q) for q in list(t.exterior.coords)[:-1]] for g in ([P] if P.geom_type == 'Polygon' else [x for x in P.geoms if x.geom_type == 'Polygon']) if g.area > .05 for t in constrained_delaunay_triangles(g).geoms if t.area > 1e-6]
def regions(P): return [[ring_coords(g), *[[[round(x, 3), round(y, 3)] for x, y in h.coords][:-1] for h in g.interiors]] for g in ([P] if P.geom_type == 'Polygon' else [x for x in P.geoms if x.geom_type == 'Polygon']) if g.area > .05]
upper_floors = []
solid_above = None
top = TOWER.buffer(0)
hall_roof = HALL_O
if ORDER[-1] != ALL_FLOORS[-1]:
    hall_mask = poly_mask(HALL_O); hall_band = hall_mask & (1 - cv2.erode(hall_mask, np.ones((2 * int(WALL_BAND / CELL) + 1,) * 2, np.uint8)))
    for k in ALL_FLOORS[ALL_FLOORS.index(ORDER[-1]):]:
        ent = {'key': k, 'label': LABEL[k], 'level': LEVEL[k], 'hall': True, 'outline': ring_coords(HALL_O), 'walls': [], 'lintels': [], 'sills': [], 'heads': [], 'windows': [], 'doors': [], 'doorLeaves': [], 'exits': [],
               'furniture': [], 'furnitureBlocks': [], 'openAreas': [], 'spaces': [], 'slab': [], 'slabTriangles': [], 'stairs': [], 'stallLines': [], 'garageLights': []}
        if k != '8': ent['stairs'] = [{**st_ji, 'treads': [dict(t) for t in st_ji['treads']]}]
        if k != ORDER[-1]:
            wm = hall_band.copy(); sills_, heads_, glass_, diag_ = [], [], [], []
            wm &= 1 - poly_mask(box(65.62, 55.4, 67.3, 58.2))
            for a_, b_, n_ in BAY_GLASS:
                diag_.append({'a': a_, 'b': b_, 'w': 0.11, 'bottom': 0.0, 'top': 0.12, 'm': 'outer'})
                diag_.append({'a': a_, 'b': b_, 'w': 0.11, 'bottom': FLOOR_H - 0.30, 'top': FLOOR_H - SLAB, 'm': 'outer'})
                glass_.append({'a': a_, 'b': b_, 'normal': n_, 'sill': .12, 'head': FLOOR_H - .3})
            sl = HALL_O
            for h_ in stair_holes(st_ji): sl = sl.difference(h_)
            sl = sl.buffer(0)
            ent.update({'walls': fine_rects(up(wm)), 'diagWalls': diag_, 'sills': sills_, 'heads': heads_, 'windows': glass_, 'slab': regions(sl), 'slabTriangles': tris(sl)})
        upper_floors.append(ent)
    roof_hole = unary_union(stair_holes(st_ji))
    top = TOWER.difference(roof_hole).buffer(0)
    solid_above = {'from': LEVEL[ORDER[-1]] + FLOOR_H, 'to': LEVEL[ALL_FLOORS[-1]] + FLOOR_H}
solid_ring = TOWER.difference(HALL_O); assert solid_ring.geom_type == 'Polygon' and not list(solid_ring.interiors), solid_ring.geom_type
out = {'version': 2, 'building': 444867693, 'floorHeight': FLOOR_H, 'slab': SLAB, 'transform': T,
       # Interior finish (user 2026-11-19): square floor tiles, off-white walls, black skirting, light-steel (T-bar)
       # suspended ceiling with recessed lights.
       'finish': {'tile': .6, 'wall': '#efe9da', 'skirting': '#1c1c1e', 'skirtingHeight': .1, 'ceilingHeight': 3.0, 'ceilingPanel': .6, 'paint': {'floors': ['B1', '1F', '2F', '3F', '4F', '5F', '6F', '7F', '8F'], 'color': '#d9d2c3'}}, 'foundationRing': ring_coords(OUTLINE['B'].difference(box(*RAMP_SLOPE['rect']))), 'outline': ring_coords(unary_union([OUTLINE[k] for k in ORDER] + [TERRACE_2F_SLABS])),
       'towerOutline': ring_coords(TOWER), 'solidRing': ring_coords(solid_ring), 'upperFloors': upper_floors, 'hallRoofTriangles': tris(hall_roof) if solid_above else [], 'hallRoofLevel': LEVEL[ALL_FLOORS[-1]] + FLOOR_H, 'podiumRoofLevel': LEVEL['2'],
       'elevators': LIFTS,
       'planters3F': [{**p_, 'level': LEVEL['3']} for p_ in PLANTERS_3F],
       'source': {'plan': 'buildings/zhili/plan.json', 'basis': '使用者確認的平面圖判讀；B1–8F 全棟可走室內，3F 外圈梯形花台與 3F–6F 陽台女兒牆；門窗尺寸為模型近似。',
                  'scope': '使用者2026-11-29：B1–8F 全棟開放行走，3F–8F 先做結構牆、門窗、四座樓梯、電梯廳與飲水機、廁所、空房間。'},
       'floors': floors_out, 'facade': facade, 'roofTriangles': [[world(q) for q in list(t.exterior.coords)[:-1]] for t in constrained_delaunay_triangles(top).geoms if t.area > 1e-6],
       'roofLevel': LEVEL[ORDER[-1]] + FLOOR_H, 'solidAbove': solid_above}
p2 = plans['2']; plaza = unary_union([Polygon(q).buffer(0) for sp in p2['spaces'] if sp['type'] == 'plaza' for q in sp['polys']] + [OUTLINE_1F.difference(TOWER), box(8.2, 15.5, 11.25, 20.6)]).buffer(.05).buffer(-.05)
def wrings(P): return [[world(q) for q in list(g.exterior.coords)[:-1]] for g in ([P] if P.geom_type == 'Polygon' else P.geoms) if g.area > 1]
out['site'] = {'groundOutline': [world(q) for q in list(OUTLINE_1F.exterior.coords)[:-1]], 'tower': [world(q) for q in list(TOWER.exterior.coords)[:-1]], 'plaza': wrings(plaza.difference(TOWER)),
               'reference': '1F外框（含裙樓）作中央廣場下層的建物範圍；2F中央廣場＝致理2F圖面廣場＋裙樓屋頂，扣塔樓。'}
w_, p_, b_, c_ = arcade_site(); c_ = [world(q) for q in c_]
out['site'].update({'walk': w_, 'paving': p_, 'boxes': b_, 'cuts': [[c_[0], c_[1], c_[2]], [c_[0], c_[2], c_[3]], [c_[0], c_[3], c_[4]], [c_[0], c_[4], c_[5]]], 'sidewalkCut': c_})
from zhili_hall import apply as build_hall   # B05: 13 risers, 14 seat rows, aisle steps, open void (2026-12-24)
out = build_hall(json.loads(json.dumps(out)))
from close_rooms import apply_zhili   # rooms behind closed doors (user 2026-12-27)
out = apply_zhili(out)
(root / 'buildings/zhili/interior.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
print('Zhili interior:', ', '.join(f"{f['label']} walls {len(f['walls'])} doors {len(f['doors'])} windows {len(f['windows'])} exits {len(f['exits'])} stairs {len(f['stairs'])}" for f in floors_out), '| facade windows', {k: len(v) for k, v in facade.items()})

"""Compile Bio A (生物科技館, OSM 444867696) and Bio B (生物教學大樓, OSM 444867695) 1F–3F and their roofs into walkable interiors.

2026-12-27 (user: 生科大樓內部問題非常多): walls, columns, windows and doors come straight from the sheets (buildings/bio-*/walls.json,
scripts/extract-bio-walls.py); the drawing decides everywhere, as for 致理, 寰宇 and 高斯. Outer windows stand at the inner wall line behind
0.8 m deep bays, as drawn. Measured by hand below: outer faces (BASE), stairs, lifts, toilets, store rooms and the few doors the swing reader
leaves out. Estimates: every height, the ceilings, the roof houses. Read buildings/bio-a/README.md.
Frame: scripts/biology_drawing.py (u = A -> B, v = away from S01), metres. Output: buildings/bio-{a,b}/interior.json.
"""
import json, math
from pathlib import Path
import numpy as np, cv2
from shapely.geometry import Polygon, Point, box
from shapely.ops import transform, unary_union
from shapely import constrained_delaunay_triangles, contains_xy

root = Path(__file__).resolve().parents[1]
_layout = json.loads((root / 'facilities/biology-layout/layout.json').read_text())
T = {'a': round(_layout['axis'][0], 9), 'b': round(_layout['axis'][1], 9), 'tx': round(_layout['joint'][0], 7), 'tz': round(_layout['joint'][1], 7)}
CELL, SLAB = .05, .2
FLOORS = ['1F', '2F', '3F']
LEVEL, HEIGHT, CEIL = {'1F': 0., '2F': 4.5, '3F': 8.5, 'RF': 12.5}, {'1F': 4.5, '2F': 4., '3F': 4., 'RF': 3.2}, {'1F': 3.5, '2F': 3.2, '3F': 3.2}
OPEN_TO = {'corridor', 'lobby'}
R = lambda *r: [round(float(v), 3) for v in r]
B = lambda rs: unary_union([box(*r) for r in rs]).buffer(0)
def both(d): return {f: d for f in FLOORS}
def vs(u0, u1, spans): return [[u0, a, u1, b] for a, b in spans]


# ---------------------------------------------------------------- stairs
def run(axis, start, step, n, across, risers, k0, flight):
    """n treads from `start` in steps of `step` along axis; the first one is riser number k0."""
    out = []
    for i in range(n):
        a = sorted((start + i * step, start + (i + 1) * step))
        out.append({'rect': R(a[0], across[0], a[1], across[1]) if axis == 0 else R(across[0], a[0], across[1], a[1]), 'height': (k0 + i) / risers, 'flight': flight})
    return out


def finish(st, fh):
    for t in st['treads']: t['height'] = round(t['height'] * fh, 4)
    return st


def stairs_a(fl):
    fh, one = HEIGHT[fl], fl == '1F'; n = 13 if one else 12; s = .38 if one else .67; g = (3.80 - s) / n; N = 2 * n + 2
    up, down = (-19.35, -17.82), (-17.58, -16.08)
    mid = {'id': '中梯', 'rect': R(-19.35, s, -16.08, 5.58), 'hole': R(-19.35, s, -16.08, 5.58), 'entrance': 'y0', 'divider': R(-17.82, s, -17.58, 3.9), 'run': round(g, 3), 'landing': 1.78,
           'treads': run(1, s, g, n, up, N, 1, 0) + [{'rect': R(-19.35, 3.8, -16.08, 5.58), 'height': (n + 1) / N, 'flight': -1}] + run(1, 3.8, -g, n, down, N, n + 2, 1)}
    n = 12 if one else 11; s = -27.80 if one else -28.05; g = (-30.93 - s) / n; N = 2 * n + 2
    east = {'id': '東梯', 'rect': R(-32.8, -31.28, s, -28.27), 'hole': R(-32.8, -31.28, s, -28.27), 'entrance': 'x1', 'divider': R(-31.0, -29.87, s, -29.67), 'run': round(-g, 3), 'landing': 1.87,
            'treads': run(0, s, g, n, (-29.67, -28.27), N, 1, 0) + [{'rect': R(-32.8, -31.28, -30.93, -28.27), 'height': (n + 1) / N, 'flight': -1}] + run(0, -30.93, -g, n, (-31.28, -29.87), N, n + 2, 1)}
    return [finish(mid, fh), finish(east, fh)]


def stairs_b(fl):
    fh, one = HEIGHT[fl], fl == '1F'; m = 6 if one else 4; N = 18 + m
    mid = {'id': '中梯', 'rect': R(20.42, 3.87 - .26 * m, 27.0, 5.5), 'hole': R(20.42, 3.87 - .26 * m, 27.0, 5.5), 'entrance': 'y0', 'lining': True, 'run': .26, 'landing': 1.6,
           'treads': run(1, 2.83, .26, 4, (20.42, 22.23), N, 1, 0) + [{'rect': R(20.42, 3.87, 22.28, 5.5), 'height': 5 / N, 'flight': -1}]
                     + run(0, 22.28, .26, 11, (3.88, 5.5), N, 6, 1) + [{'rect': R(25.14, 3.87, 27.0, 5.5), 'height': 17 / N, 'flight': -1}] + run(1, 3.87, -.26, m, (25.2, 27.0), N, 18, 2)}
    n = 12 if one else 11; s = 38.66 if one else 38.89; g = (41.77 - s) / n; N = n + 12
    east = {'id': '東梯', 'rect': R(s, -31.36, 43.53, -28.25), 'hole': R(s, -31.36, 43.53, -28.25), 'entrance': 'x0', 'divider': R(s, -29.96, 41.85, -29.65), 'run': round(g, 3), 'landing': 1.76,
            'treads': run(0, s, g, n, (-29.65, -28.25), N, 1, 0) + [{'rect': R(41.77, -31.36, 43.53, -28.25), 'height': (n + 1) / N, 'flight': -1}] + run(0, 41.77, -.26, 10, (-31.36, -29.96), N, n + 2, 1)}
    return [finish(mid, fh), finish(east, fh)]


# Openings in the slab above each storey: the arriving flight, the landing, and the starting flight from where the next storey's own flight begins.
HOLES = {'bio-a': {'2F': [[-17.70, .38, -16.08, 5.58], [-19.35, .67, -17.70, 5.58], [-32.8, -31.28, -27.80, -29.77], [-32.8, -29.77, -28.05, -28.27]],
                   '3F': [[-19.35, .67, -16.08, 5.58], [-32.8, -31.28, -28.05, -28.27]], 'RF': [[-19.35, .67, -16.08, 5.58], [-32.8, -31.28, -28.05, -28.27]]},
         'bio-b': {'2F': [[20.42, 2.83, 22.23, 5.5], [22.2, 3.88, 25.25, 5.5], [25.2, 2.31, 27.0, 5.5], [39.17, -31.36, 43.53, -29.8], [38.89, -29.8, 43.53, -28.25]],
                   **{f: [[20.42, 2.83, 22.23, 5.5], [22.2, 3.88, 25.25, 5.5], [25.2, 2.83, 27.0, 5.5], [39.17, -31.36, 43.53, -29.8], [38.89, -29.8, 43.53, -28.25]] for f in ('3F', 'RF')}}}


# ---------------------------------------------------------------- toilets and store rooms (the same on every floor)
def low(*r): return {'rect': R(*r), 'top': 2.0, 'low': True}
def fixture(room, r, h, flip=False): return {'r': R(*r), 'y': [0, h], 'm': 'white', 'room': room, **({'flip': True} if flip else {})}
def boxf(r, y0, y1, m, room='茶水間'): return {'r': R(*r), 'y': [y0, y1], 'm': m, 'room': room}
SINK, SQUAT, SEAT, URINAL, MOP = .84, .40, .48, .92, .30

A = {
    'key': 'bio-a', 'osm': 444867696, 'sign': '生科 A 館', 'stairs': stairs_a, 'door_side': 1,
    'lift': {'solid': [-22.63, 2.02, -19.37, 5.71], 'spec': {'id': '中', 'bank': '中央電梯', 'face': 'y0', 'shaft': [-21.75, 2.17, -19.9, 4.96], 'opening': [-21.4, 2.0, -20.25, 2.17]}},
    'clear': {'all': [[-24.95, -1.45, -10.3, .25], [-27.55, -27.2, -25.4, 11.2], [-25.12, .43, -22.6, 5.58], [-22.62, .2, -15.93, 5.56], [-16.02, .25, -9.95, 5.47], [-32.79, -31.27, -27.6, -28.28]],   # store rooms, core, toilets, 東梯: stamped below
              '1F': [], '2F': [[-32.5, 1.0, -32.1, 1.85], [-25.05, -13.05, -24.2, -12.55], [-27.95, -31.3, -27.55, -29.7]], '3F': [[-10.0, -1.5, -9.75, .3], [-12.8, -2.2, -11.9, -.2], [-22.22, -13.4, -21.9, -12.2], [-22.1, -4.97, -21.4, -4.65], [-24.55, -8.22, -24.25, -7.95]]},
    'walls': {'all': [[-22.62, .3, -22.47, 2.1], [-19.62, .3, -19.38, 5.7], [-16.06, .3, -15.92, 5.6],                                                    # lift lobby and stair walls
                      # toilets
                      [-16.05, .3, -13.12, .42], [-12.22, .3, -9.85, .42], [-15.92, .42, -14.17, 1.2], [-14.17, .42, -14.05, 1.2], [-15.92, 1.2, -13.12, 1.32], [-15.92, 1.32, -15.4, 3.25],
                      [-15.92, 3.25, -14.32, 3.37], [-13.42, 2.42, -13.3, 3.45], [-13.3, 2.42, -13.15, 2.54], [-13.42, 3.45, -11.75, 3.57], [-11.87, 3.57, -11.75, 4.47], [-13.42, 4.47, -11.75, 4.6],
                      [-13.42, 4.6, -13.3, 5.5], [-12.23, 1.32, -12.11, 2.42], [-12.23, 2.42, -10.13, 2.54], [-10.84, 3.45, -10.13, 3.57], [-10.4, 3.57, -10.13, 5.3], [-10.13, .42, -9.85, 5.5],
                      # two store rooms and the pantry
                      [-25.25, .3, -22.47, .43], [-22.62, .3, -22.47, 5.7], [-23.25, .43, -22.5, 2.0], [-25.2, 2.0, -22.5, 2.14], [-23.25, 2.14, -22.5, 3.93], [-25.2, 3.93, -22.5, 4.05]],
              '1F': [[-32.93, -28.27, -31.3, -28.1], [-31.41, -31.35, -27.95, -31.2]], '2F': [], '3F': [[-25.2, -11.24, -24.6, -11.03], [-25.2, -7.0, -24.2, -5.1]]},
    'panels': [low(-15.92, 4.33, -14.45, 4.40), *[low(-14.47, a, -14.43, b) for a, b in ((3.37, 3.62), (4.18, 4.5), (5.07, 5.47))], low(-13.44, 3.57, -13.40, 3.72), low(-13.44, 4.27, -13.40, 4.47),
               low(-11.80, 4.6, -11.76, 4.7), low(-11.80, 5.2, -11.76, 5.5)],
    'fixtures': [fixture('女廁', (-15.35, 1.5, -14.87, 2.1), SINK), fixture('女廁', (-15.35, 2.47, -14.87, 3.07), SINK), fixture('女廁', (-15.58, 3.72, -15.02, 4.0), SQUAT), fixture('女廁', (-15.58, 4.64, -15.02, 4.94), SQUAT),
                 fixture('女廁', (-12.85, 3.87, -12.27, 4.15), SQUAT, True), fixture('男廁', (-12.9, 4.87, -12.35, 5.15), SQUAT), fixture('無障礙廁所', (-10.72, .72, -10.14, 1.1), SEAT, True),
                 fixture('無障礙廁所', (-10.62, 1.6, -10.14, 2.17), SINK, True), fixture('男廁', (-10.62, 2.72, -10.14, 3.32), SINK, True), *[fixture('男廁', (-10.72, a, -10.4, b), URINAL) for a, b in ((3.72, 4.05), (4.37, 4.72), (4.98, 5.32))],
                 fixture('清潔用水槽（廁所）', (-14.03, .5, -13.55, 1.08), MOP),
                 boxf((-24.7, 5.0, -22.62, 5.6), 0, .85, 'trim'), boxf((-24.72, 4.98, -22.62, 5.6), .85, .88, 'steel'), boxf((-24.0, 5.1, -23.35, 5.5), .88, .885, 'dark')],
    'leaves': [([-23.30, .77, -23.25, 1.70], 'wood'), ([-23.30, 2.6, -23.25, 3.5], 'wood'), ([-13.21, .47, -13.15, 1.14], 'wood')],
    'spaces': [('無障礙廁所', 'restroom', (-11.2, 1.55)), ('女廁', 'restroom', (-14.2, 2.5)), ('男廁', 'restroom', (-11.3, 3.9)), ('梯廳', 'lobby', (-13.5, -.7)), ('走廊', 'corridor', (-27., -10.))],
    'rooms': {f: [] for f in FLOORS},
    'drop': [(-25.3, 1.8, -24.2, 2.2), (-19.5, .3, -19.1, 2.4), (-16.7, 2., -15.9, 2.5), (-14.2, .4, -13.8, 1.1)],
    'windows': {'1F': [], '2F': [], '3F': [((-10.1, -1.45), (-10.1, .25))]},
    # Doors the swing reader misses or misreads: [a, b]; an entry replaces what was read within 1 m.
    'doors': {'all': [((-25.23, 1.18), (-25.23, 1.98)), ((-25.05, 3.99), (-24.25, 3.99)), ((-25.23, 4.13), (-25.23, 4.92))],
              '1F': [*[((-27.74, a), (-27.74, b)) for a, b in ((-27.5, -25.97), (-20.97, -19.44), (-16.09, -15.26), (-14.5, -12.94), (-7.91, -6.38), (2.76, 4.29), (9.29, 10.82))],
                     *[((-25.23, a), (-25.23, b)) for a, b in ((-14.5, -12.94), (-7.97, -7.15), (-3.0, -2.2))], ((-32.0, -15.88), (-32.0, -15.06)),
                     *[((a, v), (a + .8, v)) for v in (-5.6, 1.79) for a in (-35.56, -29.24)]],
              '2F': [], '3F': [((-27.74, -14.5), (-27.74, -12.97)), ((-33.02, 5.27), (-33.02, 6.1)), ((-33.02, -.33), (-33.02, .65)), ((-31.6, -.33), (-31.6, .65)),
                               ((-25.23, -12.24), (-25.23, -11.24)), ((-25.23, -11.03), (-25.23, -10.12))]},
    'closed': {'1F': [((-36.262, -30.501), (-36.262, -28.825)), ((-27.356, -31.054), (-25.599, -31.054))]},   # outer doors away from the hall stay shut (user 2026-12-03)
    'opaque': {'1F': [[-37, -32.5, -32.9, -28.3]]},                                                          # the room behind them: nobody can enter
    'porch': [-10.06, -1.51, -9.5, .3], 'main_door': {f: ((-10.14, -1.35), (-10.14, .2)) for f in ('1F', '2F')},
    'roof_houses': {'walls': [[-22.6, -.95, -22.4, 5.85], [-22.6, 5.65, -15.86, 5.85], [-16.06, -.95, -15.86, 5.85], [-22.6, -.95, -15.86, -.75], [-33.0, -31.58, -32.8, -28.07], [-33.0, -31.5, -26.7, -31.3], [-33.0, -28.27, -26.7, -28.07], [-26.9, -31.5, -26.7, -28.07]],
                    'doors': [([-17.5, -.95, -16.4, -.75], ((-17.5, -.85), (-16.4, -.85))), ([-26.9, -31.1, -26.7, -30.05], ((-26.8, -31.1), (-26.8, -30.05)))],
                    'guards': [[-19.35, .55, -17.70, .67], [-19.47, .55, -19.35, 2.1], [-28.05, -29.77, -27.93, -28.27]],
                    'rings': [[-22.6, -.95, -15.86, 5.85], [-33.0, -31.5, -26.7, -28.07]], 'anchor': (-30.0, -10.0)},
    'ornaments': [[-36.6, -24.0, -35.5, -21.2, 13.45], [-36.6, -11.0, -35.5, -8.0, 13.45], [-36.6, 4.0, -35.5, 7.0, 13.45], [-22.8, -12.5, -20.4, -10.5, 13.3], [-14.2, 2.2, -11.0, 4.6, 13.35]],
}

B_ = {
    'key': 'bio-b', 'osm': 444867695, 'sign': '生科 B 館', 'stairs': stairs_b, 'door_side': -1,
    'lift': {'solid': [22.23, .6, 25.2, 3.88], 'spec': {'id': '中', 'bank': '中央電梯', 'face': 'y0', 'shaft': [22.6, .8, 24.3, 3.27], 'opening': [22.8, .58, 23.97, .8]}},
    'clear': {'all': [[10.2, -1.4, 35.3, .25], [36.25, -27.2, 38.35, 11.2], [16.72, .43, 20.27, 5.65], [20.1, -1.0, 27.15, .28], [20.15, .28, 27.1, 5.4], [10.0, .25, 16.7, 5.47], [38.3, -31.35, 43.5, -28.26]],
              '1F': [[27.1, .8, 27.6, 1.6]], '2F': [[31.2, .52, 31.5, 1.35], [31.7, .52, 31.95, 1.35], [27.1, .8, 27.6, 1.6], [38.66, -27.45, 39.1, -21.85]], '3F': [[31.2, .52, 31.5, 1.35], [31.7, .52, 31.95, 1.35], [27.1, .8, 27.6, 1.6], [25.6, .8, 27.6, 1.7]]},
    'walls': {'all': [[20.28, .3, 20.42, 5.6], [27.0, .3, 27.15, 5.6],
                      [9.85, .3, 12.25, .43], [13.15, .3, 19.3, .43], [12.12, 1.32, 12.25, 2.55], [10.13, 2.42, 12.25, 2.55], [13.15, 1.33, 15.6, 1.45], [14.18, .43, 14.3, 1.33], [14.3, .43, 15.6, 1.33],
                      [15.6, .43, 16.67, 3.25], [14.87, 3.13, 15.6, 3.25], [16.55, 3.25, 16.72, 5.6], [15.1, 5.23, 16.6, 5.4], [13.15, 2.43, 13.6, 3.47], [11.9, 3.47, 13.63, 3.58], [11.9, 3.58, 12.03, 4.47],
                      [11.9, 4.47, 13.63, 4.59], [13.5, 4.59, 13.63, 5.5], [10.13, 3.76, 10.85, 3.87], [10.13, 3.87, 10.4, 5.23], [9.85, .43, 10.13, 5.5],
                      [16.6, .3, 19.33, .43], [19.2, .3, 19.33, 3.62], [16.7, 1.97, 19.3, 2.09], [16.7, 3.62, 19.33, 3.75], [19.2, 3.6, 20.35, 3.75], [16.67, 2.09, 17.18, 3.62], [16.67, .43, 16.8, 5.6]],
              '1F': [[25.2, .6, 27.0, .75], [42.08, -31.7, 42.23, -28.2]], '2F': [], '3F': []},
    'panels': [low(15, 4.18, 16.55, 4.25), low(14.98, 3.47, 15.02, 4.0), low(14.98, 3.25, 15.02, 3.47), low(14.98, 4.48, 15.02, 5.25), low(13.58, 3.75, 13.62, 4.47), low(11.90, 4.59, 11.94, 4.75), low(11.90, 5.28, 11.94, 5.5)],
    'fixtures': [fixture('女廁', (15.12, 1.6, 15.6, 2.17), SINK, True), fixture('女廁', (15.12, 2.4, 15.6, 2.98), SINK, True), fixture('女廁', (15.55, 3.6, 16.1, 3.87), SQUAT, True), fixture('女廁', (15.55, 4.6, 16.1, 4.87), SQUAT, True),
                 fixture('女廁', (12.47, 3.87, 13.0, 4.15), SQUAT), fixture('男廁', (12.5, 4.88, 13.05, 5.15), SQUAT, True), fixture('無障礙廁所', (10.14, .75, 10.7, 1.1), SEAT), fixture('無障礙廁所', (10.14, 1.6, 10.62, 2.15), SINK),
                 fixture('男廁', (10.14, 2.85, 10.66, 3.43), SINK), fixture('男廁', (10.4, 4.05, 10.7, 4.5), URINAL), fixture('男廁', (10.4, 4.85, 10.7, 5.27), URINAL), fixture('清潔用水槽（廁所）', (13.6, .55, 14.12, 1.12), MOP),
                 boxf((16.8, 3.75, 17.3, 5.1), 0, .85, 'trim'), boxf((16.8, 5.1, 18.47, 5.7), 0, .85, 'trim'), boxf((16.8, 3.75, 17.32, 5.08), .85, .88, 'steel'), boxf((16.8, 5.08, 18.49, 5.7), .85, .88, 'steel'), boxf((17.6, 5.2, 18.25, 5.6), .88, .885, 'dark')],
    'leaves': [([16.83, .55, 16.88, 1.50], 'wood'), ([17.23, 2.2, 17.28, 3.2], 'wood'), ([13.18, .5, 13.24, 1.15], 'wood')],
    'spaces': [('無障礙廁所', 'restroom', (11.15, 1.9)), ('男廁', 'restroom', (11.15, 4.1)), ('女廁', 'restroom', (14.3, 2.5)), ('梯廳', 'lobby', (15., -.7)), ('走廊', 'corridor', (37.2, -10.))],
    'rooms': {'1F': [('B101', (42.8, -21.5)), ('B102', (42.8, -8.5)), ('B103', (42.8, 5.0)), ('B104', (33.2, 3.0)), ('B105', (31.0, -8.5))],
              '2F': [('B201', (42.8, -21.5)), ('B202', (42.8, -8.5)), ('B203', (42.8, 5.0)), ('B204', (33.8, 3.2)), ('B205', (28.8, 3.2))],
              '3F': [('B301', (42.8, -19.5)), ('B302', (42.8, -8.5)), ('B303', (42.8, 4.0)), ('B304', (33.8, 3.2)), ('B305', (28.8, 3.2)), ('B306', (31.0, -6.0))]},
    'drop': [(20.0, 1.9, 20.4, 4.7), (22.0, 1.9, 22.3, 4.1), (25.1, 1.9, 25.4, 4.1), (27.5, -15.1, 28.25, -14.8), (34.6, -15.1, 35.6, -14.8), (35.0, -1.6, 36.2, -1.3), (35.0, .2, 36.2, .32), (46.1, -28.1, 47.1, -27.99), (39.0, 11.0, 39.9, 11.6),
             (46.15, 11.0, 47.1, 11.6), (27.5, 5.6, 28.6, 6.0), (34.55, 5.6, 35.6, 6.0), (26.4, -2.3, 26.9, -2.0)],
    'windows': {f: [] for f in FLOORS},
    'doors': {'all': [((19.26, .82), (19.26, 1.6)), ((19.26, 2.75), (19.26, 3.55)), ((19.45, 3.67), (20.25, 3.67)), ((36.05, -1.44), (36.05, .27))],
              '1F': [((36.04, .57), (36.04, 1.33))], '2F': [((38.56, -27.18), (38.56, -26.36))], '3F': [((41.29, -23.85), (42.17, -23.85)), ((42.42, -23.85), (43.29, -23.85))]},
    'closed': {'1F': [((36.05, -30.508), (36.05, -28.755)), ((47.05, -30.54), (47.05, -28.81))]},
    'opaque': {'1F': [[43.75, -32.6, 48, -28.2]]},
    'porch': [9.5, -1.5, 9.8, .1], 'main_door': {f: ((9.88, -1.42), (9.88, .04)) for f in ('1F', '2F')},
    'roof_houses': {'walls': [[20.22, -.95, 20.42, 5.7], [20.22, 5.5, 27.2, 5.7], [27.0, -.95, 27.2, 5.7], [20.22, -.95, 27.2, -.75], [37.6, -31.56, 37.8, -28.05], [37.6, -31.56, 43.73, -31.36], [37.6, -28.25, 43.73, -28.05], [43.53, -31.56, 43.73, -28.05]],
                    'doors': [([25.6, -.95, 26.7, -.75], ((25.6, -.85), (26.7, -.85))), ([37.6, -31.2, 37.8, -30.15], ((37.7, -31.2), (37.7, -30.15)))],
                    'guards': [[20.42, 2.71, 22.23, 2.83], [38.77, -29.8, 38.89, -28.25]],
                    'rings': [[20.22, -.95, 27.2, 5.7], [37.6, -31.56, 43.73, -28.05]], 'anchor': (37.0, -10.0)},
    'ornaments': [[46.2, -24.5, 47.3, -21.5, 13.45], [46.2, -10.5, 47.3, -7.5, 13.45], [46.2, 4.0, 47.3, 7.0, 13.45], [28.4, -12.0, 31.2, -9.8, 13.3], [11.2, 2.2, 14.5, 4.6, 13.35]],
}

# ---------------------------------------------------------------- outer faces (columns, casings, pipe ducts, floor edges), read off the sheets
_DUCT = [(-25.56, -23.78), (-19.06, -17.25), (-12.53, -10.72), (-6., -4.18), (.54, 2.32), (7.04, 8.85)]
def base_a(fl):
    P = B([[-37.1, -28.26, -24.43, 11.53], *vs(-37.18, -37, _DUCT), *vs(-24.5, -24.35, [(-31.79, -30.49), (-28.68, -27.37), *_DUCT[:2]]), [-24.5, -15.21, -19.0, -1.9], *vs(-19.1, -18.82, _DUCT[2:4]),
           *vs(-19.1, -18.91, [(-15.21, -14.35), (-8.9, -7.8), (-2.36, -1.9)]), [-18.95, -2.07, -18.38, -1.8], [-16.6, -2.07, -16.06, -1.8], [-24.5, -1.91, -9.87, 5.71], [-14.1, -2.07, -11.7, -1.8], [-10.55, -2.17, -9.87, -1.8],
           [-16.06, -2.9, -15.4, -1.8], [-16.06, 5.6, -15.4, 6.38], [-24.5, 5.6, -14.4, 5.87], [-10.7, 5.6, -9.87, 5.87], [-9.9, -1.91, -9.73, 2.58], [-32.92, -31.58, -24.43, -27.9], [-27.87, -31.79, -27.4, -31.4], [-25.57, -31.79, -24.4, -31.4]])
    P = P.difference(box(-24.79, 5.87, -24, 12))
    if fl == '1F': P = P.union(box(-37.1, -32.32, -32.8, -27.9)).difference(box(-37.3, -30.55, -36.38, -28.8)).difference(box(-32.75, -31.8, -27.9, -31.43))
    if fl != '3F': P = P.union(box(-9.8, -1.51, -9.64, .3))   # threshold up to the hall / deck floor
    return P.buffer(0)
def base_b(fl):
    P = B([[35.27, -28.25, 47.81, 11.56], *vs(35.16, 35.3, [(-31.86, -30.53), (-28.72, -27.37), *_DUCT[:2]]), *vs(47.7, 47.92, _DUCT), [26.86, -15.2, 35.4, -1.9], *vs(26.69, 26.9, _DUCT[2:4]), *vs(26.78, 26.9, [(-15.2, -14.35), (-8.9, -7.8), (-2.36, -1.9)]),
           [9.73, -1.91, 35.6, 5.63], [11.7, -2.07, 14.7, -1.8], *[[a, -2.14, b, -1.8] for a, b in ((9.73, 10.39), (16.01, 17.3), (19.1, 21.1), (23.16, 24.1), (26.17, 27.66))], [16.01, -2.9, 16.67, -1.8], [16.01, 5.6, 16.67, 6.38],
           [18.5, 5.5, 35.6, 6.02], [14.96, 5.5, 18.6, 5.87], [9.73, 5.5, 10.8, 5.87], [35.27, -31.86, 43.76, -27.9]]).difference(box(35, 6.02, 35.6, 12))
    if fl == '1F': P = P.union(box(43.6, -32.34, 47.81, -27.9)).difference(box(35.0, -30.5, 35.98, -28.75)).difference(box(47.12, -30.55, 48.1, -28.78))
    if fl != '3F': P = P.union(box(9.67, -1.5, 9.8, .1))
    return P.buffer(0)
A['base'], B_['base'] = base_a, base_b


# ---------------------------------------------------------------- compiler
def world(p): return [round(T['a'] * p[0] - T['b'] * p[1] + T['tx'], 4), round(T['b'] * p[0] + T['a'] * p[1] + T['tz'], 4)]
def polys(P): return [g for g in ([P] if P.geom_type == 'Polygon' else getattr(P, 'geoms', [])) if g.geom_type == 'Polygon' and g.area > .005]
def ring(P): return [R(*q) for q in list(max(polys(P), key=lambda g: g.area).exterior.coords)[:-1]]
def regions(P): return [[[R(*q) for q in list(r.coords)[:-1]] for r in (g.exterior, *g.interiors)] for g in polys(P)]
def tris(P): return [[world(q) for q in list(t.exterior.coords)[:-1]] for g in polys(P) for t in constrained_delaunay_triangles(g).geoms if t.area > 1e-5]
def tidy(P): return P.buffer(.012, join_style=2).buffer(-.024, join_style=2).buffer(.012, join_style=2)
def decompose(P):
    """Exact rectangles of an axis-aligned polygon."""
    if P.is_empty: return []
    pts = [q for g in polys(P) for r in (g.exterior, *g.interiors) for q in r.coords]; xs, ys = sorted({round(p[0], 3) for p in pts}), sorted({round(p[1], 3) for p in pts}); act, out = {}, []
    for y0, y1 in zip(ys, ys[1:]):
        runs = []
        for x0, x1 in zip(xs, xs[1:]):
            if P.contains(Point((x0 + x1) / 2, (y0 + y1) / 2)):
                if runs and runs[-1][1] == x0: runs[-1] = (runs[-1][0], x1)
                else: runs.append((x0, x1))
        nxt = {}
        for q in runs: nxt[q] = act.pop(q, y0)
        out += [[q[0], s, q[1], y0] for q, s in act.items()]; act = nxt
    return [r for r in out + [[q[0], s, q[1], ys[-1]] for q, s in act.items()] if min(r[2] - r[0], r[3] - r[1]) > .015]


def build(cfg):
    key = cfg['key']; sheet = json.loads((root / f'buildings/{key}/walls.json').read_text()); bases = {f: tidy(cfg['base'](f)) for f in FLOORS}
    allb = unary_union(list(bases.values())).bounds; ox, oy = round(allb[0] - 1, 2), round(allb[1] - 1, 2); W, H = int((allb[2] - ox + 1) / CELL) + 1, int((allb[3] - oy + 1) / CELL) + 1
    px = lambda p: [int(round((p[0] - ox) / CELL)), int(round((p[1] - oy) / CELL))]
    # Outlines are snapped to the cell edges, so wall pieces and outline share their faces exactly (else brick slivers show indoors).
    snap = lambda P: transform(lambda x, y: (np.round(ox + (np.round((np.asarray(x) - ox) / CELL - .5) + .5) * CELL, 3), np.round(oy + (np.round((np.asarray(y) - oy) / CELL - .5) + .5) * CELL, 3)), P).buffer(0)
    bases = {f: snap(P) for f, P in bases.items()}; tower = bases['3F']
    gx, gy = np.meshgrid(ox + np.arange(W) * CELL, oy + np.arange(H) * CELL)
    pmask = lambda P: contains_xy(P, gx, gy).astype(np.uint8)
    def rmask(r):
        m = np.zeros((H, W), np.uint8); a, b = px(r[:2]), px(r[2:]); m[max(0, a[1]):max(0, b[1] + 1), max(0, a[0]):max(0, b[0] + 1)] = 1; return m
    def rects(mask):
        out, act = [], {}
        for y in range(H + 1):
            runs = set()
            if y < H: e = np.flatnonzero(np.diff(np.concatenate(([0], (mask[y] != 0).astype(np.int8), [0])))); runs = {(int(s), int(q) - 1) for s, q in zip(e[::2], e[1::2])}
            nxt = {r: act.pop(r, y) for r in runs}
            for (s, e), y0 in act.items(): out.append(R(ox + s * CELL - CELL / 2, oy + y0 * CELL - CELL / 2, ox + e * CELL + CELL / 2, oy + (y - 1) * CELL + CELL / 2))
            act = nxt
        return out
    at = lambda m, p: m[px(p)[1], px(p)[0]] if 0 <= px(p)[0] < W and 0 <= px(p)[1] < H else 0
    def split_at_corners(rs, P):   # the runtime picks brick or paint per piece from its middle: cut pieces that run past a corner of the outline
        out = list(rs)
        for x, y in [q for g in polys(P) for q in list(g.exterior.coords)[:-1]]:
            nxt = []
            for r in out:
                for o, v, w in ((0, x, y), (1, y, x)):
                    if r[o] + .1 < v < r[o + 2] - .1 and r[1 - o] - .3 < w < r[3 - o] + .3:
                        a, b = list(r), list(r); a[o + 2] = b[o] = round(v, 3); nxt += [a, b]; break
                else: nxt.append(r)
            out = nxt
        return out

    floors, blocks, boxes, outlines = [], [], [], {}
    for fl in FLOORS:
        S, base = sheet[fl], bases[fl]; fh = HEIGHT[fl]; stairs = cfg['stairs'](fl)
        ww = [(w['a'], w['b'], w['t'], kind) for kind in ('windows', 'high') for w in S[kind]] + [(list(a), list(b), .15, 'windows') for a, b in cfg['windows'][fl]]
        ww = [w for w in ww if not any(d[0] <= (w[0][0] + w[1][0]) / 2 <= d[2] and d[1] <= (w[0][1] + w[1][1]) / 2 <= d[3] for d in cfg['drop'])]
        raw = np.zeros((H, W), np.uint8)
        for r in S['walls'] + S['columns']: raw |= rmask(r)
        solid = np.zeros((H, W), np.uint8)
        for r in S['columns']: solid |= rmask(r)

        # Window bays: the outer windows stand back behind the columns and ducts; the bay in front of them is outside the rooms.
        bays, wins = [box(*cfg['porch'])] if fl in cfg['main_door'] else [], []   # the main door stands back from the outer face
        for a, b, t, kind in ww:
            ax = 0 if abs(a[0] - b[0]) > abs(a[1] - b[1]) else 1; m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
            if not base.buffer(-.02).contains(Point(m)): continue
            p = lambda along, d: [along, m[1] + d] if ax == 0 else [m[0] + d, along]
            side, depth = 0, 9
            for sg in (-1, 1):
                d = next((k * .02 for k in range(1, 75) if not base.contains(Point(p(m[ax], sg * k * .02)))), None)
                if d is not None and d < min(depth, 1.35): side, depth = sg, d
            lo, hi = min(a[ax], b[ax]), max(a[ax], b[ax]); face = t / 2 + .005
            bay = bool(side) and depth - face > .3
            if bay:
                for _ in range(16):
                    if not at(raw, p(lo - .04, side * (face + .28))): lo -= .025
                    if not at(raw, p(hi + .04, side * (face + .28))): hi += .025
                q0, q1 = p(lo, side * face), p(hi, side * (depth + .2)); bays.append(box(min(q0[0], q1[0]), min(q0[1], q1[1]), max(q0[0], q1[0]), max(q0[1], q1[1])))
            wins.append({'ax': ax, 'm': m, 'lo': min(a[ax], b[ax]), 'hi': max(a[ax], b[ax]), 't': t, 'side': side if side and depth < 1.35 else 0, 'bay': bay, 'kind': kind})
        O = tidy(base.difference(snap(unary_union(bays))).buffer(0)) if bays else base
        O = snap(max(polys(O), key=lambda g: g.area)); outlines[fl] = O; om = pmask(O)
        band = om & (1 - cv2.erode(om, np.ones((7, 7), np.uint8)))

        walls = raw & om
        for r in cfg['clear']['all'] + cfg['clear'][fl]: walls &= 1 - rmask(r)
        walls |= band
        n, cl, st, _ = cv2.connectedComponentsWithStats(walls, 8)   # lettering
        for i in range(1, n):
            if st[i][4] * CELL * CELL < .7 and max(st[i][2:4]) * CELL < 1.35 and not (solid[cl == i]).any(): walls[cl == i] = 0
        for r in cfg['walls']['all'] + cfg['walls'][fl]: walls |= rmask(r) & om
        walls |= solid & om; walls |= rmask(cfg['lift']['solid']) & om

        # Doors: the opening goes through the whole wall, jambs are closed up to the frame.
        doors = [(d['a'], d['b'], 'door') for d in S['doors']]
        def put(lst, kind):
            for a, b in lst:
                c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
                doors[:] = [d for d in doors if math.dist(c, [(d[0][0] + d[1][0]) / 2, (d[0][1] + d[1][1]) / 2]) > .75]; doors.append((list(a), list(b), kind))
        put(cfg['doors'][fl] + cfg['doors']['all'], 'door'); put(cfg['closed'].get(fl, []), 'closed')
        if fl in cfg['main_door']: put([cfg['main_door'][fl]], 'exit')
        closed = walls.copy(); cuts = []
        for a, b, kind in doors:
            ax = 0 if abs(a[0] - b[0]) > abs(a[1] - b[1]) else 1; r = [min(a[0], b[0]), min(a[1], b[1]), max(a[0], b[0]), max(a[1], b[1])]; c = (r[1 - ax] + r[3 - ax]) / 2; spans = []
            for e, sg in ((r[ax], -1), (r[ax + 2], 1)):
                hit = []
                for g_ in (.1, .2, .3, .4):
                    for d_ in np.arange(-.25, .251, .05):
                        p = [e + sg * g_] * 2; p[1 - ax] = c + d_
                        if at(walls, p): hit.append(c + d_)
                    if hit: break
                if hit: spans.append((min(hit), max(hit)))
            if spans: s = min(spans, key=lambda s: s[1] - s[0]); r[1 - ax], r[3 - ax] = s[0] - .02, max(s[1] + .02, s[0] + .1)
            else: r[1 - ax], r[3 - ax] = c - .07, c + .07
            q = list(r); q[1 - ax], q[3 - ax] = c - .3, c + .3; walls &= 1 - rmask(q)
            for e, sg in ((r[ax], -1), (r[ax + 2], 1)):
                for g_ in np.arange(.05, .5, CELL):
                    p0, p1 = [e + sg * g_] * 2, [e + sg * g_] * 2; p0[1 - ax], p1[1 - ax] = r[1 - ax], r[3 - ax]
                    if (walls & rmask([*p0, *p1])).any():
                        if g_ > .05: j = list(r); j[ax], j[ax + 2] = sorted((e + sg * .03, e + sg * g_)); walls |= rmask(j) & om
                        break
                else: print(f'{key} {fl} door {a} {b}: no jamb at {e:.2f}')
            cuts.append((a, b, kind, r, ax))
        closed |= walls
        for *_, r, ax in cuts: closed |= rmask(r)

        # Named spaces; pockets without a name are closed ducts when small.
        spaces = [{'name': (f'{fl} {nm}' if tp in OPEN_TO else nm), 'type': tp, 'anchor': an} for nm, tp, an in cfg['spaces']] + [{'num': nm, 'name': nm, 'type': 'classroom', 'anchor': an} for nm, an in cfg['rooms'][fl]]
        n, cc = cv2.connectedComponents((om & (1 - closed)).astype(np.uint8), connectivity=4); owner = {}
        for i, s in enumerate(spaces):
            c = int(at(cc, s['anchor']))
            if not c: raise SystemExit(f"{key} {fl} {s['name']}: anchor stands in a wall")
            owner.setdefault(c, []).append(i)
        yy, xx = np.mgrid[0:H, 0:W]; lab = np.zeros((H, W), np.int32)
        for c, ids in owner.items():
            m = cc == c; lab[m] = np.array(ids)[np.stack([(xx[m] - px(spaces[i]['anchor'])[0]) ** 2 + (yy[m] - px(spaces[i]['anchor'])[1]) ** 2 for i in ids]).argmin(0)] + 1
            if len(ids) > 1: print(f'{key} {fl} one area:', ' + '.join(spaces[i]['name'] for i in ids))
        reach = np.zeros((H, W), np.uint8)
        for c in range(1, n):
            m = cc == c; area = m.sum() * CELL * CELL; ys, xs = np.nonzero(m)
            if c not in owner and area < 1.05 and not any(r[0] - .1 < ox + xs.mean() * CELL < r[2] + .1 and r[1] - .1 < oy + ys.mean() * CELL < r[3] + .1 for r in [s['rect'] for s in stairs]): walls[m] = 1
            elif c not in owner and '-v' in __import__('sys').argv: print(f'{key} {fl} room {area:.1f} m2 u {ox + xs.min() * CELL:.1f}..{ox + xs.max() * CELL:.1f} v {oy + ys.min() * CELL:.1f}..{oy + ys.max() * CELL:.1f}')
        where = lambda p: (lambda i: spaces[i - 1] if i else None)(int(at(lab, p)))

        door_list, exits, heads, lint, leaves, styles = [], [], [], np.zeros((H, W), np.uint8), [r for r, _ in cfg['leaves']], [s for _, s in cfg['leaves']]
        for a, b, kind, r, ax in cuts:
            mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; pt = lambda d: [mid[0] + (d if ax else 0), mid[1] + (0 if ax else d)]; c0, c1 = r[1 - ax], r[3 - ax]
            sides = [where(pt(sg * .5)) for sg in (-1, 1)]; closet = fl == '1F' and any(abs(mid[0] - u) < .4 and mid[1] < -30 and ax for u in (-28.2, 39.02))
            if closet: boxes.append({'r': R(*r), 'y': [2.24, 4.0], 'm': 'inner'})   # under the flight: no full-height lintel
            elif kind == 'exit':
                sg = cfg['door_side']; e_ = (0, .06) if ax else (.06, 0)
                exits.append({'manual': False, 'forceOpen': True, 'header': False, 'rect': [R(*r)], 'line': [world(a), world(b)], 'outside': world(pt(sg * .9)), 'inside': world(pt(-sg * .9))}); heads.append({'rect': R(r[0] - e_[0], r[1] - e_[1], r[2] + e_[0], r[3] + e_[1]), 'bottom': 2.24})
            else: lint |= rmask(r)
            if kind == 'closed': l = list(r); l[1 - ax], l[3 - ax] = (c0 + c1) / 2 - .025, (c0 + c1) / 2 + .025; leaves.append(R(*l)); styles.append('steel')
            i = next((i for i, s in enumerate(sides) if s and s['type'] not in OPEN_TO), 0 if (sides[1] and sides[1]['type'] in OPEN_TO) else 1); s = sides[i] or {'name': '', 'type': 'room'}
            P0, P1 = [0, 0], [0, 0]; P0[ax], P1[ax] = r[ax], r[ax + 2]; P0[1 - ax] = P1[1 - ax] = (c0 + c1) / 2; o = [0, 0]; o[1 - ax] = 1 if i == 0 else -1
            other = sides[1 - i]
            if s['type'] == 'classroom' and not (other and other['type'] in OPEN_TO): s = {'name': '', 'type': 'room'}   # an inner door carries no room number
            door_list.append({'name': s['name'], 'label': s.get('num', s['name']), 'kind': s['type'], 'to': 'outside' if kind != 'door' else 'corridor', 'line': [world(P0), world(P1)], 'frame': [round(max(.12, c1 - c0), 3), 0], 'out': o})

        L = cfg['lift']['spec']; s_, o_ = [[r[0] + CELL / 2, r[1] + CELL / 2, r[2] - CELL / 2, r[3] - CELL / 2] for r in (L['shaft'], L['opening'])]; o_[1] -= .2; o_[3] += .1
        lint |= walls & rmask(o_) & (1 - rmask(s_)); walls &= 1 - (rmask(s_) | rmask(o_))

        # Windows, high corridor windows and side lights beside the doors.
        sills, glass = [], []
        for w in wins:
            ax, m, t, sg = w['ax'], w['m'], w['t'], w['side']; r = [0, 0, 0, 0]; r[ax], r[ax + 2] = w['lo'], w['hi']; r[1 - ax], r[3 - ax] = m[1 - ax] - t / 2 - .06, m[1 - ax] + t / 2 + .06
            if sg and not w['bay']: r[1 - ax if sg < 0 else 3 - ax] += sg * .3
            cut = rmask(r) & walls
            if cut.sum() < 8: print(f'{key} {fl} window without wall', m); continue
            wc = abs(m[0]) < 16.5 and 5.4 < m[1] < 6; land = next((tr['height'] for s in stairs for tr in s['treads'] if tr['flight'] < 0 and tr['rect'][0] - .4 < m[0] < tr['rect'][2] + .4 and tr['rect'][1] - .4 < m[1] < tr['rect'][3] + .4), None) if sg else None
            if land is not None and not (fl == '1F' and any(q[0] < m[0] < q[2] for q in cfg['opaque']['1F'])): sill = min(land + .9, fh - .85) if land + .3 < fh - .85 else land + .1; sill, head = round(sill, 2), round(min(sill + 1.3, fh - .3), 2)
            elif w['kind'] == 'high': sill, head = 2.3, 2.9
            elif not sg: sill, head = (1.1, 2.25)
            else: sill, head = (1.5, 2.3) if wc else (.9, 2.45)
            walls &= 1 - cut; rr = rects(cut); sills += [dict(rect=q, top=sill) for q in rr]; heads += [dict(rect=q, bottom=head) for q in rr]
            a, b, nrm = [0, 0], [0, 0], [0, 0]; a[ax], b[ax] = w['lo'], w['hi']; a[1 - ax] = b[1 - ax] = m[1 - ax] + sg * .1; nrm[1 - ax] = sg or 1
            rec = {'a': R(*a), 'b': R(*b), 'normal': nrm, 'sill': sill, 'head': head, **({} if sg else {'inner': round(max(.1, t), 3)})}
            if any(q[0] < m[0] < q[2] and q[1] < m[1] < q[3] for q in cfg['opaque'].get(fl, [])): rec['opaque'] = True
            glass.append(rec)

        wall_rects = split_at_corners(rects(walls), O)
        if fl == '1F':   # closets below the north flights: partitions stop under the treads; the landing's end wall hangs over the room below
            st = stairs[1]; lane2 = [t for t in st['treads'] if t['flight'] == 1]; dv = st['divider']
            for t in lane2: wall_rects.append([t['rect'][0], round(dv[1] - .02, 3), t['rect'][2], round(dv[3], 3), round(t['height'] - .2, 3)])
            q = [-31.41, -31.28, -31.26, -28.27] if key == 'bio-a' else [42.08, -31.36, 42.23, -28.25]; wall_rects = [w for w in wall_rects if len(w) == 5 or not (w[0] > q[0] - .1 and w[2] < q[2] + .1 and w[1] > -31.5 and w[3] < -28)] + [q + [2.0]]
            wall_rects += [R(-28.28, -30.12, -28.12, -29.85) + [3.9], R(-28.28, -31.31, -28.12, -30.97) + [3.9]] if key == 'bio-a' else [R(38.94, -30.57, 39.1, -29.9) + [3.9], R(38.94, -31.4, 39.1, -31.41) + [3.9]][:1]
            h = R(-32.95, -31.4, -32.8, -28.2) if key == 'bio-a' else R(43.53, -31.5, 43.72, -28.2); wall_rects = [w for w in wall_rects if not (w[0] > h[0] - .1 and w[2] < h[2] + .12 and w[1] > -31.6 and w[3] < -28)]
            heads.append({'rect': h, 'bottom': 2.05}); blocks.append({'r': h, 'y': [2.05, 4.3]})
            for s in stairs:
                for t in s['treads']:
                    if .3 < t['height'] < 2.15 and t['flight'] >= 0: blocks.append({'r': t['rect'], 'y': [0, round(t['height'] - .05, 3)]})
        holes = B(cfg_holes[fl]) if (cfg_holes := HOLES[key]).get(fl) else Polygon()
        slab = base.difference(holes).buffer(0); ceil = O.difference(B([s['hole'] for s in stairs])).buffer(0)
        furniture = [dict(f) for f in cfg['fixtures']]
        floors.append({'label': fl, 'level': LEVEL[fl], 'height': fh, 'ceilingHeight': CEIL[fl], 'outline': ring(O), 'slab': regions(slab), 'slabTriangles': tris(slab), 'tileTriangles': tris(slab.intersection(O).buffer(0)), 'ceilingTriangles': tris(ceil),
                       'walls': wall_rects, 'sills': sills + cfg['panels'], 'heads': heads, 'windows': glass, 'lintels': rects(lint), 'doors': door_list, 'doorLeaves': leaves, 'leafStyles': styles, 'exits': exits, 'stairs': stairs,
                       'furniture': furniture, 'furnitureBlocks': [f['r'] for f in furniture if f['y'][0] == 0 and f['y'][1] > .45], 'spaces': [{**({'num': s['num']} if s.get('num') else {}), 'name': s['name'], 'type': s['type'], 'anchor': world(s['anchor'])} for s in spaces]})

    # Roof (12.5 m, user 2026-12-04: three storeys, open roof with stair houses); layout of the houses is a model approximation around the drawn stairs.
    rh = cfg['roof_houses']; slab = tower.difference(B(HOLES[key]['RF'])).buffer(0); rw = [box(*r) for r in rh['walls']]; cutw = B([r for r, _ in rh['doors']])
    rwalls = decompose(unary_union(rw).difference(cutw)) + [cfg['lift']['solid']]; shed = B(rh['rings']); r0, r1 = [ring(box(*r)) for r in rh['rings']]
    shut = []   # user 2026-12-27: nobody normally goes up, so the doors from the stair houses to the open roof stay closed
    for r, _ in rh['doors']:
        o = 1 if r[2] - r[0] > r[3] - r[1] else 0; q, c = list(r), (r[o] + r[o + 2]) / 2; q[o], q[o + 2] = c - .025, c + .025; shut.append(R(*q))
    floors.append({'label': 'RF', 'level': LEVEL['RF'], 'height': HEIGHT['RF'], 'roof': True, 'outline': ring(tower), 'wallOutline': r0 + [r0[0]] + r1 + [r1[0], r0[0]], 'slab': regions(slab), 'slabTriangles': tris(slab), 'tileTriangles': tris(slab.intersection(shed)), 'ceilingTriangles': tris(shed.buffer(-.1, join_style=2)), 'ceilingHeight': 2.95,
                   'walls': [R(*r) for r in rwalls], 'sills': [{'rect': R(*r), 'top': 1.1, 'low': True} for r in decompose(tower.difference(tower.buffer(-.22, join_style=2)))] + [{'rect': R(*r), 'top': 1.0, 'low': True} for r in rh['guards']], 'heads': [], 'windows': [],
                   'lintels': [R(*r) for r, _ in rh['doors']], 'doors': [{'name': '', 'label': '', 'kind': 'room', 'to': 'outside', 'line': [world(q) for q in l], 'frame': [.2, 0], 'out': [0, 1]} for _, l in rh['doors']], 'doorLeaves': shut, 'leafStyles': ['steel'] * len(shut), 'exits': [], 'stairs': [], 'furniture': [], 'furnitureBlocks': [],
                   'spaces': [{'name': '頂樓（RF）', 'type': 'rooftop', 'anchor': world(rh['anchor']), 'closed': True}]})

    # Outside: concrete floor bands, plinth, parapet coping and pilasters (NKNU 97-99 report photos); the 1F room under the open roof gets a kerb.
    M = lambda r, y0, y1, m, block=False: boxes.append({'r': R(*r), 'y': [y0, y1], 'm': m, **({'block': True} if block else {})})
    frame = lambda P, o, i: P.buffer(o, join_style=2).difference(P.buffer(-i, join_style=2))
    gate = [box(min(a[0], b[0]) - .45, a[1] - .1, max(a[0], b[0]) + .45, b[1] + .1) for a, b in cfg['main_door'].values()]
    for r in decompose(frame(bases['2F'], .08, .1).difference(unary_union(gate))): M(r, 4.3, 4.58, 'trim')
    for y0, y1 in ((8.3, 8.58), (12.25, 12.6)):
        for r in decompose(frame(tower, .08, .1)): M(r, y0, y1, 'trim')
    for r in decompose(frame(tower, .08, .24)): M(r, 13.58, 13.72, 'trim')
    shut = [box(min(a[0], b[0]) - .4, min(a[1], b[1]) - .4, max(a[0], b[0]) + .4, max(a[1], b[1]) + .4) for a, b in cfg['closed']['1F']]
    for r in decompose(frame(outlines['1F'], .04, .03).difference(unary_union(gate + shut))): M(r, 0, .88, 'steel')
    for c in sheet['3F']['columns']:
        p = Point((c[0] + c[2]) / 2, (c[1] + c[3]) / 2)
        if not tower.contains(p) or tower.exterior.distance(p) > .65: continue
        q = tower.exterior.interpolate(tower.exterior.project(p)); M((q.x - .22, q.y - .22, q.x + .22, q.y + .22), 12.5, 13.95, 'trim')
    low_roof = bases['1F'].difference(bases['2F'].buffer(.03, join_style=2)).buffer(-.2).buffer(.2, join_style=2)
    for r in decompose(frame(low_roof, 0, .13).difference(bases['2F'].buffer(.05, join_style=2))): M(r, 4.3, 5.2, 'outer')
    for r in rh['rings']: M((r[0] - .1, r[1] - .1, r[2] + .1, r[3] + .1), 15.5, 15.82, 'outer'); M((r[0] - .2, r[1] - .2, r[2] + .2, r[3] + .2), 15.82, 15.94, 'trim')
    for x0, y0, x1, y1, h in cfg['ornaments']: M((x0, y0, x1, y1), 12.5, h, 'outer', True); M((x0 - .05, y0 - .05, x1 + .05, y1 + .05), h, h + .1, 'trim')

    a, b = cfg['main_door']['2F']; u = a[0] + .5 * cfg['door_side']; u = (-9.73 if key == 'bio-a' else 9.73)
    out = {'building': cfg['osm'], 'key': key, 'floorHeight': 4., 'floorLevels': [LEVEL[f] for f in LEVEL], 'slab': SLAB, 'palette': {'outer': '#a65b44', 'trim': '#adb1af'},
           'finish': {'tile': .6, 'wall': '#f2ede2', 'paint': {'floors': [*FLOORS, 'RF'], 'color': '#dcd6c8'}, 'skirting': '#2c2f33', 'skirtingHeight': .1, 'ceilingPanel': .6, 'ceilingHeight': 3.2},
           'signText': cfg['sign'], 'sign': {'a': world((u, -1.35)), 'b': world((u, .15)), 'outside': world((u + 1.15 * cfg['door_side'], -.6)), 'level': 7.55, 'width': 3.2}, 'transform': T,
           'source': {'walls': f'buildings/{key}/walls.json', 'basis': '1F～3F 牆、柱、門、窗取自平面圖線稿（scripts/extract-bio-walls.py）。', 'approximate': '窗台與窗楣高度、走廊高窗、天花板、隔間高度、屋突配置與屋頂飾物為模型近似。'},
           'outline': ring(tidy(unary_union(list(bases.values())))), 'foundationRing': ring(bases['1F']), 'elevators': [cfg['lift']['spec']], 'exposedRoofs': [{'level': 4.5, 'triangles': tris(low_roof.difference(bases['2F']))}], 'roofLevel': 12.5, 'roofTriangles': [],
           'site': {'boxes': boxes, 'blocks': blocks}, 'floors': floors}
    path = root / f'buildings/{key}/interior.json'; path.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
    print(f'{key}: {path.stat().st_size // 1024} KB', *(f"{f['label']} walls {len(f['walls'])} doors {len(f['doors'])} windows {len(f['windows'])}" for f in floors))


if __name__ == '__main__':
    build(A); build(B_)

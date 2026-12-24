"""圖資大樓 interior read from its two floor-plan sheets (2026-12-24 reread; the drawing decides, as for Zhili / Huanyu / Gauss).

Everything is measured in drawing metres (scripts/library_drawing.py). Two local frames are used: N = the drawing itself (north
block, atrium) and S = the south wing, turned 19.47 deg: S(b, a) with b across the wing (west -> east) and a along it (north -> south).
The atrium, the C stair, the east glass and gallery 220 are all circles about one point (ATRIUM).
Keys '1F' / '2F' are the sheet names: 1F = game B1 (level 0), 2F = game 1F (+4.5 m).
"""
import math
from pathlib import Path
import numpy as np
from shapely import affinity
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box
from shapely.geometry.polygon import orient
from shapely.ops import unary_union

H, SLAB = 4.5, .3
CEIL = H - SLAB
LEVEL = {'1F': 0.0, '2F': H}
ANG = math.radians(19.47)
ATRIUM = (62.2, 89.35)
_C, _S = math.cos(ANG), math.sin(ANG)


def S(b, a): return (b * _C - a * _S, b * _S + a * _C)
def unS(p): return (p[0] * _C + p[1] * _S, -p[0] * _S + p[1] * _C)
def N(x, y): return (x, y)
FR = {'N': N, 'S': S}
def rect(fr, r): f = FR[fr]; return Polygon([f(r[0], r[1]), f(r[2], r[1]), f(r[2], r[3]), f(r[0], r[3])])
def pol(r, deg): t = math.radians(deg); return (ATRIUM[0] + r * math.cos(t), ATRIUM[1] + r * math.sin(t))
def arc(r, a0, a1, n=None):
    n = n or max(2, int(abs(a1 - a0) / 2.5) + 1); return [pol(r, a0 + (a1 - a0) * i / (n - 1)) for i in range(n)]
def sector(r0, r1, a0, a1): return Polygon(arc(r1, a0, a1) + arc(r0, a1, a0))
def disc(r): return Polygon(arc(r, 0, 357.5, 144))
def parts(g): return [] if g.is_empty else [g] if g.geom_type == 'Polygon' else [p for p in getattr(g, 'geoms', []) if p.geom_type == 'Polygon']

# ------------------------------------------------------------------ outlines (outer wall faces)
_lobby = [(38.69, 80.8), (39.05, 80.8), (37.55, 89.7)]
NORTH = box(38.69, 47.82, 85.69, 80.36)
SE_BAY = box(80.62, 80.3, 85.69, 80.8)                     # the last two facade cells south of 154 / 249
WING = rect('S', [64.9, 72.1, 111.9, 105.06])
WING_NW = rect('S', [64.9, 72.1, 106.9, 72.49])            # between the lobby column and 116-121 the wing starts at the inner line
_mid = Polygon([(39.05, 80.3), (37.45, 90.0), S(66, 72.6), S(100.4, 72.6), S(100.4, 74), (60, 100), (77, 80.3)]).buffer(0)
VESTIBULE = box(65.77, 45.95, 68.73, 47.9)
def _region(r, end): return Polygon([(74.1, 80.3), *arc(r, end[0], end[1]), S(100.3, 73.2), (66, 100), (62, 90)]).buffer(0)
OUT = {
    '1F': unary_union([NORTH, SE_BAY, WING.difference(WING_NW), _mid, _region(15.02, (-37.0, 56.7)), VESTIBULE]).buffer(.01).buffer(-.01),
    '2F': unary_union([NORTH, SE_BAY, WING.difference(WING_NW), _mid, _region(17.62, (-30.9, 50.6))]).buffer(.01).buffer(-.01),
}
OUT = {k: Polygon(max(parts(v), key=lambda p: p.area).exterior) for k, v in OUT.items()}

# ------------------------------------------------------------------ voids and slab of the entrance floor
W_EDGE = ((58.48, 77.9), (63.5, 101.33)); E_EDGE = ((60.92, 77.38), (65.88, 100.8))    # balustrades of bridge 219
def _side(line, sgn):
    (x0, y0), (x1, y1) = line; d = np.array([x1 - x0, y1 - y0]); d /= np.linalg.norm(d); n = np.array([-d[1], d[0]]) * sgn
    a, b = np.array([x0, y0]) - d * 40, np.array([x1, y1]) + d * 40; return Polygon([a, b, b + n * 60, a + n * 60])
_r12 = disc(11.95)
VOID_W = _r12.intersection(_side(W_EDGE, 1))
VOID_E = Polygon([E_EDGE[0], *[p for p in arc(11.95, -96, -48.7)], (70.2, 80.3), (74.1, 80.3), *arc(14.95, -37.2, 56.8), pol(12.2, 68.5), E_EDGE[1]]).buffer(0)
VOID_WING = rect('S', [73.47, 80.64, 96.33, 96.48]).difference(rect('S', [84.36, 80.0, 88.38, 82.82]))      # 210 is a platform
VOID_216 = rect('S', [103.49, 72.8, 106.95, 96.5])
ROOF_216 = rect('S', [106.95, 72.7, 111.35, 96.5])          # flat roof over 116-121 (the drawn arrows are its drainage falls)
VOIDS = unary_union([VOID_W, VOID_E, VOID_WING, VOID_216])

# ------------------------------------------------------------------ stairs: riser lines from the sheets
A_LIFT_AT = 122.7                                            # bearing of the A lift: middle of the gap in the round wall
def _flight(fr, axis, lines, lo, hi, h0, rise):
    """treads between successive drawn riser lines; tread i stands (i + 1) risers above h0."""
    out = []
    for i, (p, q) in enumerate(zip(lines, lines[1:])):
        r = [lo, min(p, q), hi, max(p, q)] if axis == 'y' else [min(p, q), lo, max(p, q), hi]
        out.append((rect(fr, r), h0 + rise * (i + 1)))
    return out
def _lines(a, b, n): return [a + (b - a) * i / (n - 1) for i in range(n)]
STAIRS = {}
def _u_stair(key, fr, f1, x1, f2, x2, land, rises):
    r = H / rises; n1 = len(f1); t = _flight(fr, 'y', f1, *x1, 0, r)
    t.append((rect(fr, land), r * n1)); t += _flight(fr, 'y', f2, *x2, r * n1, r)
    STAIRS[key] = {'fr': fr, 'treads': t, 'f1': (f1, x1), 'f2': (f2, x2), 'land': land, 'rise': r, 'mid': r * n1}
    assert abs(r * (n1 + len(f2)) - H) < 1e-6, key
_u_stair('A', 'S', _lines(80.71, 84.81, 17), (80.95, 82.34), _lines(84.81, 80.71, 17), (82.92, 84.31), [80.95, 84.81, 84.31, 86.29], 34)
_u_stair('B', 'S', _lines(99.10, 102.69, 15), (108.07, 109.47), _lines(102.69, 99.35, 14), (109.68, 111.08), [108.07, 102.69, 111.08, 104.18], 29)
_u_stair('D', 'N', _lines(70.03, 66.43, 15), (41.16, 42.59), _lines(66.69, 70.02, 14), (39.53, 40.96), [39.53, 64.9, 42.59, 66.43], 29)
STAIRS['D']['treads'].append((box(39.53, 66.43, 40.96, 66.69), STAIRS['D']['mid']))      # the upper flight starts one riser line later
# C: every riser is an arc about the pool centre. 7 risers, rest landing, 11 risers to the upper landing, then two side flights of 11.
C_MID, C_N, C_S = (183.0, 196.8), (196.8, 208.85), (170.75, 183.0)
_cr = H / 29; _ct = []
_low = _lines(15.0, 13.47, 7); _up = _lines(11.9, 9.33, 11)
for i, (p, q) in enumerate(zip(_low, _low[1:])): _ct.append((sector(q, p, *C_MID), _cr * (i + 1)))
_ct.append((sector(11.9, 13.47, *C_MID), _cr * 7))
for i, (p, q) in enumerate(zip(_up, _up[1:])): _ct.append((sector(q, p, *C_MID), _cr * (8 + i)))
_ct.append((sector(7.55, 9.33, C_S[0], C_N[1]), _cr * 18))
for sec in (C_N, C_S):
    for i, (q, p) in enumerate(zip(_up[::-1], _up[::-1][1:])): _ct.append((sector(q, p, *sec), _cr * (19 + i)))
STAIRS['C'] = {'treads': _ct, 'rise': _cr}
C_FOOT = unary_union([sector(7.55, 11.95, C_S[0], C_N[1]), sector(11.9, 15.0, *C_MID)])
STAIR_HOLES = unary_union([rect('S', [80.95, 80.71, 84.31, 86.29]), rect('S', [82.34, 80.71, 82.92, 84.9]),
                           rect('S', [108.0, 99.35, 111.13, 104.22]), box(39.48, 64.85, 42.64, 70.02)])
F_LINES = (_lines(59.84, 63.18, 14), _lines(64.97, 69.07, 17))                            # F: 14 risers, rest landing, 17 risers

# ------------------------------------------------------------------ facades: solid three-line cells = windows, dashed cells = high windows
SILL, HEAD, HIGH = .9, 3.4, 2.4                               # model heights
FACADES = [   # name, frame, axis the wall runs along, outer line, inner line, from, to, floors
    ('north', 'N', 'x', 47.82, 48.41, 38.69, 85.69, '1F 2F'), ('west', 'N', 'y', 38.69, 39.29, 47.82, 66.9, '1F'), ('west', 'N', 'y', 38.69, 39.29, 47.82, 80.8, '2F'),
    ('east', 'N', 'y', 85.69, 85.1, 47.82, 80.8, '1F 2F'), ('southeast', 'N', 'x', 80.8, 80.21, 80.62, 85.69, '1F 2F'),
    ('wing west', 'S', 'y', 64.9, 65.5, 84.98, 105.06, '1F'), ('wing west', 'S', 'y', 64.9, 65.5, 72.1, 105.06, '2F'),
    ('wing south', 'S', 'x', 105.06, 104.45, 64.9, 111.9, '1F 2F'), ('wing east', 'S', 'y', 111.9, 111.3, 72.1, 105.06, '1F 2F'),
    ('wing north', 'S', 'x', 72.1, 72.69, 106.9, 111.9, '1F 2F'),
]
THIN = [      # single thin outer walls (drawn 0.15 m): frame, axis, outer line, inner line, from, to, floors
    ('N', 'y', 38.69, 38.84, 66.9, 80.8, '1F'), ('S', 'y', 64.9, 65.06, 72.1, 84.98, '1F'),
    ('S', 'x', 85.03, 84.9, 65.0, 65.5, '1F'), ('N', 'x', 66.8, 66.93, 38.69, 39.29, '1F'), ('S', 'x', 72.45, 72.6, 100.7, 106.95, '1F 2F'),
]
_n = {'x': [(40.78, 41.63), (42.76, 43.61), (44.73, 45.58), (48.78, 49.63), (50.76, 51.61), (52.73, 53.6), (54.72, 55.64), (56.78, 57.62), (58.76, 59.59), (60.73, 61.6), (62.7, 63.64), (64.78, 65.62), (66.76, 67.6),
             (68.73, 69.6), (70.71, 71.64), (72.78, 73.62), (74.76, 75.59), (78.81, 79.64), (80.78, 81.62), (82.76, 83.59)],
      'y': [(48.82, 49.77), (50.91, 51.75), (52.89, 53.72), (54.86, 55.77), (56.82, 57.77), (58.91, 59.75), (60.89, 61.72), (62.86, 63.77), (64.82, 65.77), (66.9, 67.75), (68.89, 69.72), (70.86, 71.77), (72.82, 73.77),
             (74.9, 75.75), (76.87, 77.72), (78.85, 79.77)]}
_s = {'x': [(66.98, 67.83), (68.96, 69.81), (70.93, 71.78), (74.98, 75.83), (76.96, 77.81), (78.93, 79.8), (80.95, 81.85), (82.98, 83.83), (84.95, 85.8), (86.95, 87.85), (88.95, 89.85), (90.98, 91.83), (92.95, 93.8), (94.95, 95.84),
             (96.95, 97.85), (98.98, 99.83), (100.95, 101.8), (105.0, 105.85), (106.98, 107.82), (108.95, 109.8)],
      'y': [(73.12, 74.05), (75.17, 76.01), (77.14, 77.99), (79.12, 80.03), (81.1, 82.04), (83.16, 84.01), (85.12, 85.99), (87.1, 88.04), (89.1, 90.04), (91.15, 92.01), (93.11, 93.99), (95.1, 96.04), (97.1, 98.03), (99.14, 100.0), (101.12, 101.98), (103.1, 104.04)]}
# the drawn solid-line windows; between two of them (or beside a column) the sheet draws a dashed cell = high window
WINDOWS = {'north': _n['x'], 'west': _n['y'], 'east': _n['y'], 'southeast': [(81.77, 82.6), (83.74, 84.7)], 'wing west': _s['y'], 'wing south': _s['x'], 'wing east': _s['y'], 'wing north': [(107.98, 108.83), (109.96, 110.88)]}
THIN_WINDOWS = {0: ([(76.84, 77.67), (78.81, 79.71)], [(77.75, 78.73)]), 1: ([(73.14, 74.06), (75.18, 76.03)], [(74.14, 75.1)])}
FACADE_COLUMNS = {'north': [38.69, 47.17, 54.19, 62.19, 70.19, 77.2, 85.69], 'west': [47.82, 56.3, 64.3, 72.3, 80.8], 'east': [47.82, 56.3, 64.3, 72.3, 80.8], 'southeast': [85.69]}
EXITS = [     # openings through outer walls: floor, frame, rect (generous across the wall), head height
    ('1F', 'N', [38.5, 70.64, 39.4, 71.79], 2.2), ('1F', 'S', [64.7, 82.47, 65.3, 84.2], 2.2),
    ('1F', 'S', [111.2, 97.12, 112.0, 98.0], 2.2), ('2F', 'N', [85.0, 57.95, 85.8, 59.7], 2.2), ('1F', 'N', [65.77, 47.7, 68.57, 48.5], 2.4),
]

# ------------------------------------------------------------------ walls that are listed by hand (cores: fixtures, shafts and text hide the lines)
CORE = {'1F': [('N', [62.64, 48.41, 65.77, 56.35]), ('N', [39.29, 59.75, 44.95, 64.8]), ('N', [39.3, 64.8, 44.95, 70.4]), ('S', [103.01, 98.0, 107.98, 104.45]), ('S', [107.68, 98.6, 111.3, 104.45]),
               ('S', [65.06, 78.2, 69.0, 81.06]), ('N', [65.77, 45.9, 68.73, 49.8]), ('S', [64.9, 79.9, 66.8, 85.1]), ('N', [68.5, 64.7, 69.7, 65.95])],
        '2F': [('N', [62.64, 48.41, 66.66, 50.74]), ('N', [62.64, 50.64, 65.7, 56.35]), ('N', [39.29, 59.75, 44.95, 64.8]), ('N', [39.3, 64.8, 44.95, 70.4]), ('S', [103.01, 98.0, 107.98, 104.45]), ('S', [107.68, 98.6, 111.3, 104.45]),
               ('S', [65.5, 98.6, 71.95, 104.45]), ('N', [68.5, 64.7, 69.7, 65.95]), ('N', [38.8, 72.3, 47.4, 73.86])]}
_west_core = [('N', r) for r in ([39.29, 59.75, 46.75, 59.9], [44.38, 59.9, 44.95, 61.28], [43.18, 61.18, 43.4, 61.28], [43.18, 61.18, 43.28, 62.0], [39.29, 61.76, 43.28, 61.87], [40.24, 61.65, 42.1, 61.76],
    [43.18, 62.85, 43.28, 63.04], [43.18, 62.95, 44.95, 63.04], [43.88, 62.95, 44.95, 64.66], [39.29, 64.66, 44.95, 64.8], [41.87, 61.87, 41.95, 63.05],
    [42.69, 64.8, 42.83, 70.3], [42.83, 67.79, 44.95, 68.23], [44.82, 64.8, 44.95, 64.97], [44.82, 65.86, 44.95, 68.1],                       # 134 and the lift
    [42.69, 68.08, 42.98, 70.26], [44.7, 68.08, 44.95, 70.26], [42.83, 70.1, 43.35, 70.26], [44.35, 70.1, 44.95, 70.26])]
_south_core = [('S', r) for r in ([102.91, 98.43, 104.4, 98.53], [102.91, 98.43, 103.01, 104.45], [104.3, 98.43, 104.4, 98.6], [104.3, 99.47, 106.45, 99.57], [106.35, 98.43, 106.45, 98.6], [106.35, 98.43, 107.83, 98.55],
    [106.7, 98.08, 107.83, 98.55], [104.9, 99.47, 105.0, 104.45], [104.9, 99.47, 105.4, 100.98], [104.79, 100.7, 104.9, 102.3], [105.0, 103.15, 105.98, 104.45])]
HAND = {
    '1F': _west_core + _south_core + [('S', [107.68, 99.1, 107.97, 104.45]), ('S', [107.83, 97.55, 107.97, 99.12])] +
          [('N', r) for r in ([62.64, 49.38, 63.32, 50.74], [63.24, 49.3, 63.79, 49.38], [62.64, 50.52, 64.7, 50.74], [64.66, 50.64, 64.77, 50.74], [65.61, 48.41, 65.77, 50.74],
              [64.61, 50.74, 64.71, 50.84], [64.61, 51.82, 64.71, 52.95], [62.64, 52.85, 64.8, 52.95], [65.65, 52.85, 65.77, 56.35], [62.64, 56.25, 65.77, 56.35],
              [65.77, 49.6, 66.33, 49.75], [68.02, 49.6, 68.73, 49.75])] +
          [('S', r) for r in ([65.04, 78.28, 65.2, 78.37], [66.04, 78.28, 69.1, 78.37], [67.33, 78.28, 67.43, 80.1], [64.91, 80.05, 69.1, 80.15], [65.9, 80.15, 66.6, 81.05], [96.8, 72.55, 98.05, 72.95], [98.0, 72.5, 98.3, 72.62], [68.92, 103.15, 69.9, 104.45], [65.87, 103.95, 66.84, 104.45])] + [('N', [68.58, 64.62, 69.05, 65.9]), ('N', [68.58, 64.62, 70.1, 64.76])],
    '2F': _west_core + _south_core + [('S', [107.81, 97.93, 107.98, 104.45])] +
          [('N', r) for r in ([62.64, 48.72, 63.32, 50.74], [63.32, 49.43, 63.5, 49.52], [64.2, 49.43, 64.29, 50.74], [62.64, 50.64, 65.77, 50.74], [66.6, 50.64, 66.66, 50.74],
              [64.62, 50.74, 64.71, 50.84], [64.62, 51.82, 64.71, 52.95], [62.64, 52.85, 64.77, 52.95], [65.6, 52.85, 65.69, 56.35], [62.64, 56.25, 65.69, 56.35])] +
          [('S', r) for r in ([65.5, 98.99, 65.8, 99.14], [66.72, 98.99, 66.99, 99.14], [66.84, 98.7, 66.99, 104.45], [66.84, 98.7, 68.36, 98.8], [68.27, 98.7, 68.36, 98.86], [68.27, 99.68, 69.0, 99.79],
              [68.82, 99.68, 68.92, 104.45], [69.8, 98.7, 69.9, 99.8], [69.8, 98.7, 71.88, 98.8], [71.78, 98.7, 71.88, 104.45], [68.92, 103.15, 69.9, 104.45], [65.87, 103.95, 66.84, 104.45])] + [('N', [68.58, 64.62, 69.6, 65.9]), ('N', [69.6, 64.65, 70.1, 64.76]), ('N', [39.29, 72.7, 45.9, 72.82]), ('N', [46.7, 72.7, 47.2, 72.82]), ('N', [47.08, 73.85, 47.2, 79.8])],
}
# round walls: (r0, r1, from, to)
ROUND = {'1F': [(11.92, 12.05, 228.6, 258.4), (11.92, 12.05, 301.9, 310.5), (11.92, 12.05, 128.6, 146.2), (11.92, 12.05, 70.0, 116.8)], '2F': []}
ROUND_GLASS = {'1F': [(11.93, 12.04, 272.5, 283.2), (11.93, 12.04, 290.9, 301.9)], '2F': []}
# not walls: text, furniture lines, balustrades and floor marks that also run as double lines
_ring = disc(15.6).intersection(box(40, 80.45, 90, 110)).difference(LineString([(45.01, 92.87), (51.62, 95.21)]).buffer(.3)).difference(LineString([(66.7, 100.55), (73.31, 102.89)]).buffer(.35))
# rolling shutters (double line with a dashed middle = open, user 2026-11-25): centre lines from column to column
SHUTTERS = {'1F': [((62.66, 77.13), (68.56, 77.13)), ((39.53, 108.37), (37.16, 115.07)), ((37.43, 115.63), (43.19, 117.68)), ((44.04, 117.98), (50.73, 120.35)), ((51.58, 120.65), (58.27, 123.01)), ((59.12, 123.32), (64.89, 125.37))],
            '2F': [((54.63, 72.31), (61.76, 72.31)), ((62.63, 72.31), (69.74, 72.31)), ((70.63, 72.31), (76.75, 72.31)), ((47.72, 80.31), (53.66, 80.31)), ((77.2, 72.76), (77.2, 79.81)), ((54.19, 72.75), (54.19, 79.77))]}
JUNK = {'1F': [[62.6, 56.36, 63.7, 57.2], [47.75, 62.4, 48.05, 64.2], [47.8, 64.1, 49.7, 64.6], [62.7, 76.8, 63.2, 77.1]], '2F': [[62.6, 56.36, 63.7, 57.2], [65.7, 53.4, 66.4, 55.6], [42.8, 56.2, 43.5, 57.2]]}      # sinks, taps and text
DOOR_SKIP = [('N', [62.6, 48.5, 65.0, 56.3]), ('N', [39.2, 59.8, 41.9, 64.8]), ('S', [103.0, 101.9, 104.3, 104.4]), ('S', [105.0, 100.9, 107.75, 104.45]), ('S', [67.0, 103.2, 68.8, 104.45]), ('S', [69.8, 100.9, 71.78, 104.45])]

# ------------------------------------------------------------------ toilets (shared model kit: buildings/zhili/toilets.js), local frames
def _fx(wc, face, at, back, basins=None, r=None):
    if r is None:
        w, d = {'seat': (.21, .7), 'squat': (.2, .85), 'urinal': (.18, .3), 'basin': (.27, .5), 'mop': (.29, .5), 'grab': (.35, .08)}[wc]
        r = {'x0': [back, at - w, back + d, at + w], 'x1': [back - d, at - w, back, at + w], 'y0': [at - w, back, at + w, back + d], 'y1': [at - w, back - d, at + w, back]}[face]
    o = {'wc': wc, 'face': face, 'r': [round(v, 3) for v in r]}
    if basins: o['basins'] = basins
    return o
def _pan(r, front=False, screen=False): return {'rect': r, 'wc': 'screen' if screen else 'panel', 'top': 1.35 if screen else 1.95, 'front': front}
def _door(a, b, out): return {'a': a, 'b': b, 'out': out, 'locked': False}
def _stall_row(x, y0, gaps, y1, out, t=.05):
    """front panels at x (vertical row) with door gaps [(from, to)], hinged at the low end."""
    p, d, e = [], [], y0
    for g0, g1 in gaps:
        if g0 - e > .02: p.append(_pan([x - t / 2, e, x + t / 2, g0], True))
        d.append(_door([x, g0], [x, g1], out)); e = g1
    if y1 - e > .02: p.append(_pan([x - t / 2, e, x + t / 2, y1], True))
    return p, d
def _wc(fr, room, fix, pan, doors, signs): return {'fr': fr, 'room': room, 'fix': fix, 'pan': pan, 'doors': doors, 'signs': signs}
def _toilets():
    T = {'1F': [], '2F': []}
    # north block, by the lift: 138 / 226 women, 139 / 227 men (same on both sheets)
    for fl in T:
        T[fl].append(_wc('N', [39.29, 59.9, 44.38, 61.76], [_fx('seat', 'y1', 39.75, 61.76), _fx('urinal', 'y1', 40.67, 61.65), _fx('urinal', 'y1', 41.58, 61.65), _fx('vanity', 'y1', 0, 0, [42.5], [42.1, 61.22, 43.18, 61.76])],
            [_pan([41.14, 61.15, 41.18, 61.65], screen=True), _pan([40.175, 60.6, 40.225, 61.76], True)], [_door([40.2, 59.95], [40.2, 60.6], [1, 0])], [([44.1, 61.28], [0, 1], 'm')]))
        p, d = _stall_row(40.705, 61.87, [(62.0, 62.65), (63.08, 63.73), (64.05, 64.62)], 64.66, [1, 0])
        T[fl].append(_wc('N', [39.29, 61.87, 43.88, 64.66], [_fx('seat', 'x0', 62.32, 39.29), _fx('squat', 'y0', 39.98, 62.95), _fx('mop', 'x0', 64.37, 39.7), _fx('vanity', 'x1', 0, 0, [63.43, 64.26], [43.33, 63.05, 43.88, 64.66])],
            p + [_pan([39.29, 62.79, 40.7, 62.84]), _pan([39.68, 63.95, 40.7, 64.0])], d, [([43.28, 62.0], [1, 0], 'f')]))
        # south wing: 113 / 212 men, 114 / 213 women
        T[fl].append(_wc('S', [103.01, 98.53, 104.9, 104.45], [_fx('vanity', 'x1', 0, 0, [100.28], [104.37, 99.58, 104.9, 100.7]), _fx('urinal', 'x1', 101.1, 104.79), _fx('urinal', 'x1', 101.87, 104.79), _fx('mop', 'x1', 102.77, 104.9), _fx('seat', 'x1', 103.67, 104.9)],
            [_pan([104.3, 101.47, 104.79, 101.51], screen=True), _pan([103.89, 102.26, 104.9, 102.31]), _pan([103.77, 103.19, 104.9, 103.24]), _pan([103.865, 102.26, 103.915, 102.47], True)],
            [_door([103.89, 102.47], [103.89, 103.1], [-1, 0]), _door([103.03, 103.21], [103.77, 103.21], [0, -1])], [([104.4, 99.47], [1, 0], 'm')]))
        p, d = _stall_row(106.43, 101.0, [(101.2, 101.87), (102.25, 102.92)], 103.15, [1, 0])
        T[fl].append(_wc('S', [105.0, 99.57, 107.68 if fl == '1F' else 107.81, 104.45], [_fx('vanity', 'x0', 0, 0, [99.9, 100.63], [105.4, 99.58, 105.96, 100.95]), _fx('seat', 'x0', 101.55, 105.0), _fx('seat', 'x0', 102.6, 105.0), _fx('squat', 'x0', 103.77, 106.36)],
            p + [_pan([105.0, 100.98, 106.43, 101.03]), _pan([105.0, 102.03, 106.43, 102.08]), _pan([105.0, 103.09, 106.97, 103.14])], d + [_door([106.97, 103.11], [107.66, 103.11], [0, -1])], [([106.35, 99.47], [-1, 0], 'f')]))
    # north entrance hall, 1F sheet: 151 men, 150 accessible, 149 women
    T['1F'] += [
        _wc('N', [62.64, 48.41, 65.61, 50.64], [_fx('seat', 'x0', 48.86, 62.64), _fx('urinal', 'y1', 63.62, 50.52), _fx('urinal', 'y1', 64.28, 50.52), _fx('vanity', 'x1', 0, 0, [48.95], [65.07, 48.44, 65.61, 49.27])],
            [_pan([63.98, 50.03, 64.02, 50.52], screen=True), _pan([64.67, 50.03, 64.71, 50.52], screen=True)], [_door([63.76, 48.46], [63.76, 49.12], [1, 0])], [([64.71, 50.74], [0, 1], 'm')]),
        _wc('N', [62.64, 50.74, 64.61, 52.85], [_fx('basin', 'x0', 51.07, 62.64), _fx('seat', 'x0', 52.45, 62.64), _fx('grab', 'y1', 63.3, 52.85)], [], [], [([64.71, 52.3], [1, 0], 'a')])]
    p, d = _stall_row(63.89, 52.95, [(53.15, 53.8), (54.2, 54.85), (55.35, 56.0)], 56.25, [1, 0])
    T['1F'].append(_wc('N', [62.64, 52.95, 65.65, 56.25], [_fx('seat', 'x0', 53.45, 62.64), _fx('seat', 'x0', 54.52, 62.64), _fx('squat', 'y1', 63.18, 56.2), _fx('vanity', 'x1', 0, 0, [54.47, 55.31], [65.12, 54.05, 65.65, 55.68]), _fx('mop', 'x1', 55.97, 65.65)],
        p + [_pan([62.64, 53.95, 63.89, 54.0]), _pan([62.64, 55.02, 63.89, 55.07])], d, [([65.77, 53.3], [1, 0], 'f')]))
    # 2F sheet: 243 men, 242 accessible, 241 women
    T['2F'] += [
        _wc('N', [63.32, 48.41, 66.66, 50.64], [_fx('seat', 'y1', 63.72, 50.64), _fx('urinal', 'y1', 64.58, 50.64), _fx('urinal', 'y1', 65.23, 50.64), _fx('vanity', 'x1', 0, 0, [48.95], [66.1, 48.44, 66.66, 49.27])],
            [_pan([64.95, 50.15, 64.99, 50.64], screen=True), _pan([65.64, 50.15, 65.68, 50.64], screen=True)], [_door([63.5, 49.47], [64.2, 49.47], [0, -1])], [([65.4, 50.74], [0, 1], 'm')]),
        _wc('N', [62.64, 50.74, 64.62, 52.85], [_fx('basin', 'x0', 51.15, 62.64), _fx('seat', 'x0', 52.38, 62.64), _fx('grab', 'y1', 63.25, 52.85)], [], [], [([64.71, 52.3], [1, 0], 'a')])]
    p, d = _stall_row(63.81, 52.95, [(53.15, 53.8), (54.2, 54.85), (55.35, 56.0)], 56.25, [1, 0])
    T['2F'].append(_wc('N', [62.64, 52.95, 65.6, 56.25], [_fx('seat', 'x0', 53.45, 62.64), _fx('seat', 'x0', 54.52, 62.64), _fx('squat', 'y1', 63.18, 56.2), _fx('vanity', 'x1', 0, 0, [54.45, 55.3], [65.05, 54.05, 65.6, 55.68]), _fx('mop', 'x1', 55.97, 65.6)],
        p + [_pan([62.64, 53.95, 63.81, 54.0]), _pan([62.64, 55.02, 63.81, 55.07])], d, [([65.69, 53.3], [1, 0], 'f')]))
    # 1F 105: two small private toilets off 106 and 107; 2F 206 men and 207 women in the south-west corner
    T['1F'] += [_wc('S', [65.06, 78.37, 67.33, 80.05], [_fx('basin', 'y1', 65.75, 80.05), _fx('seat', 'y1', 66.55, 80.05)], [], [], [([66.25, 78.28], [0, -1], 'm')]),
                _wc('S', [67.43, 78.37, 69.0, 80.05], [_fx('seat', 'x0', 78.83, 67.43), _fx('basin', 'x0', 79.55, 67.43)], [], [], [([69.1, 78.95], [1, 0], 'f')])]
    T['2F'].append(_wc('S', [66.99, 98.8, 68.82, 104.45], [_fx('vanity', 'x1', 0, 0, [100.22, 101.1], [68.27, 99.8, 68.82, 101.55]), _fx('urinal', 'x1', 102.0, 68.82), _fx('urinal', 'x1', 102.92, 68.82), _fx('seat', 'x1', 103.92, 68.82)],
        [_pan([68.32, 102.42, 68.82, 102.46], screen=True), _pan([67.7, 103.4, 68.82, 103.45], True)], [_door([67.02, 103.42], [67.7, 103.42], [0, -1])], [([68.36, 99.75], [1, 0], 'm')]))
    p, d = _stall_row(70.355, 100.95, [(101.2, 101.87), (102.22, 102.9)], 103.15, [1, 0])
    T['2F'].append(_wc('S', [68.92, 98.8, 71.78, 104.45], [_fx('vanity', 'y0', 0, 0, [70.35, 71.23], [69.92, 98.8, 71.76, 99.34]), _fx('seat', 'x0', 101.53, 68.92), _fx('seat', 'x0', 102.6, 68.92), _fx('squat', 'x0', 103.77, 70.28)],
        p + [_pan([68.92, 100.95, 70.36, 101.0]), _pan([68.92, 102.03, 70.36, 102.08]), _pan([68.92, 103.09, 71.08, 103.14])], d + [_door([71.08, 103.11], [71.76, 103.11], [0, -1])], [([69.8, 99.2], [-1, 0], 'f')]))
    return T
TOILETS = _toilets()

# ------------------------------------------------------------------ walls from the double lines
def drawn_walls(fl, quads):
    """Union of the drawn double-line bands inside the outer walls, without the hand-listed cores."""
    inner = OUT[fl]
    for name, fr, ax, o, i, t0, t1, fls in FACADES:
        if fl in fls.split(): inner = inner.difference(rect(fr, [t0, min(o, i) - .02, t1, max(o, i) + .02] if ax == 'x' else [min(o, i) - .02, t0, max(o, i) + .02, t1]))
    long_ = [g for g, lg, d in quads if lg and .06 <= d <= .2]; L = unary_union(long_)
    near = L.buffer(.04)
    short = [g for g, lg, d in quads if not lg and .06 <= d <= .2 and g.intersects(near)]
    w = unary_union([L, *short]).intersection(inner)
    for fr, r in CORE[fl]: w = w.difference(rect(fr, r))
    w = w.difference(disc(12.4)).difference(unary_union([LineString(g).buffer(.22) for g in SHUTTERS[fl]]))
    w = w.difference(LineString([(39.12, 80.7), (37.5, 89.9)]).buffer(.4)).difference(STAIR_HOLES.buffer(.15)).difference(rect('S', [80.7, 80.3, 84.5, 86.5]))
    for r in JUNK[fl]: w = w.difference(box(*r))
    if fl == '1F': w = w.difference(_ring)
    if fl == '2F': w = w.difference(box(47.6, 80.0, 54.7, 80.9)).difference(box(54.3, 72.6, 54.7, 80))
    if fl == '2F': w = w.difference(VOIDS.buffer(.35)).difference(_region(18.6, (-30, 50)).difference(NORTH))
    return w
INNER_WINDOWS = [('1F', (71.04, 76.37, 71.14, 77.42))]      # between 153 and 148

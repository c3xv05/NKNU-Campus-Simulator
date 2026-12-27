"""Compile Bio A (生物科技館) and Bio B (生物教學大樓) 1F–3F floor plans into walkable interiors.

Sources:
- buildings/bio-a/walls.json, buildings/bio-b/walls.json (from scripts/extract-bio-walls.py)
- facilities/biology-layout/layout.json (shared rigid transform & S05 T-stem joint)
- buildings/bio-a/building.json, buildings/bio-b/building.json (floorLevels [0, 4.5, 8.5, 12.5, 16.5, 20.5])
Outputs:
- buildings/bio-a/interior.json
- buildings/bio-b/interior.json

User choices (2026-12-03):
- Both Bio A and Bio B: 1F–3F walkable interior, 4F–5F solid shell with plan-driven facade windows.
- Empty rooms (open doorways, no classroom/lab furniture); Bio B labeled B101–B306, Bio A unnumbered.
- 1F–3F walkable restrooms with stall partitions and basic 3D fixtures (strict floor containment).
- Central 1F glazed hall & 2F open deck entrances OPEN into both Bio A and Bio B; far-end 1F exterior doors CLOSED.
"""
import json, math, sys
from pathlib import Path
import numpy as np, cv2
from shapely.geometry import Polygon, box, Point
from shapely.ops import unary_union
from shapely import constrained_delaunay_triangles

root = Path(__file__).resolve().parents[1]
layout = json.loads((root / 'facilities/biology-layout/layout.json').read_text())
T_AXIS = layout['axis']
T_JOINT = layout['joint']
# Exact rigid transform matching biology_drawing.Frame.world(u, v):
#   wx = a*u - b*v + tx, wz = b*u + a*v + tz
TRANSFORM = {
    'a': round(T_AXIS[0], 9),
    'b': round(T_AXIS[1], 9),
    'tx': round(T_JOINT[0], 7),
    'tz': round(T_JOINT[1], 7),
}

CELL = 0.05
SLAB = 0.20
FLOOR_LEVELS = [0.0, 4.5, 8.5, 12.5]
FLOOR_HEIGHTS = {'1F': 4.5, '2F': 4.0, '3F': 4.0}
FLOOR_Z = {'1F': 0.0, '2F': 4.5, '3F': 8.5}
CEIL_H = {'1F': 3.5, '2F': 3.2, '3F': 3.2}
# Verified from official NKNU 97-99 engineering report photos (pages 3 & 7):
# terracotta red-orange brick main facade + light grey washed-stone concrete bands/frames/parapet.
PALETTE = {'outer': '#a65b44', 'trim': '#adb1af'}
FINISH = {'tile': 0.6, 'wall': '#f2ede2', 'skirting': '#2c2f33', 'skirtingHeight': 0.10, 'ceilingPanel': 0.6, 'ceilingHeight': 3.2}


def to_world(u, v):
    return [round(TRANSFORM['a'] * u - TRANSFORM['b'] * v + TRANSFORM['tx'], 4),
            round(TRANSFORM['b'] * u + TRANSFORM['a'] * v + TRANSFORM['tz'], 4)]


def triangulate_world(poly):
    if poly.is_empty:
        return []
    tris = []
    geoms = list(poly.geoms) if hasattr(poly, 'geoms') else [poly]
    for g in geoms:
        if g.geom_type != 'Polygon' or g.area < 1e-4:
            continue
        for t in constrained_delaunay_triangles(g).geoms:
            if t.area < 1e-5:
                continue
            pts = [to_world(x, y) for x, y in list(t.exterior.coords)[:-1]]
            tris.append(pts)
    return tris


def poly_to_regions(poly):
    if poly.is_empty:
        return []
    out = []
    geoms = list(poly.geoms) if hasattr(poly, 'geoms') else [poly]
    for g in geoms:
        if g.geom_type != 'Polygon' or g.area < 1e-4:
            continue
        ext = [[round(x, 4), round(y, 4)] for x, y in list(g.exterior.coords)[:-1]]
        holes = [[[round(x, 4), round(y, 4)] for x, y in list(h.coords)[:-1]] for h in g.interiors]
        out.append([ext, *holes])
    return out


def ccw_ring(poly):
    coords = list(poly.exterior.coords)[:-1]
    area = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(coords, coords[1:] + coords[:1]))
    if area < 0:
        coords = coords[::-1]
    return [[round(x, 4), round(y, 4)] for x, y in coords]


def rects_from_mask(mask, ox, oy):
    H, W = mask.shape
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
        for (s, e), y0 in active.items():
            out.append([round(ox + s * CELL, 3), round(oy + y0 * CELL, 3),
                        round(ox + (e + 1) * CELL, 3), round(oy + y * CELL, 3)])
        active = nxt
    return out


def make_u_stair(sid, rect, entrance, fh, divider_thick=0.22):
    """Build a standard two-flight U-turn stair with landing and divider."""
    x0, y0, x1, y1 = rect
    w, h = x1 - x0, y1 - y0
    n_half = 12 if fh <= 4.1 else 13
    treads = []
    if entrance in ('y0', 'y1'):
        # Flights run along y, landing at opposite y end
        land_len = min(1.35, h * 0.30)
        run_len = h - land_len
        mid_x = (x0 + x1) / 2
        d0, d1 = mid_x - divider_thick / 2, mid_x + divider_thick / 2
        if entrance == 'y0':
            ly0, ly1 = y1 - land_len, y1
            ry0, ry1 = y0, ly0
            divider = [round(d0, 3), round(ry0 + 0.10, 3), round(d1, 3), round(ly0, 3)]
            # Flight 0 (west): y0 -> ly0 going up 0..0.5*fh
            for k in range(n_half):
                ty0 = ry0 + run_len * k / n_half
                ty1 = ry0 + run_len * (k + 1) / n_half
                treads.append({'rect': [round(x0, 3), round(ty0, 3), round(d0, 3), round(ty1, 3)],
                               'height': round(fh * 0.5 * (k + 1) / n_half, 4), 'flight': 0})
            treads.append({'rect': [round(x0, 3), round(ly0, 3), round(x1, 3), round(ly1, 3)],
                           'height': round(fh * 0.5, 4), 'flight': -1})
            # Flight 1 (east): ly0 -> y0 going up 0.5*fh..fh
            for k in range(n_half):
                ty1 = ly0 - run_len * k / n_half
                ty0 = ly0 - run_len * (k + 1) / n_half
                treads.append({'rect': [round(d1, 3), round(ty0, 3), round(x1, 3), round(ty1, 3)],
                               'height': round(fh * 0.5 + fh * 0.5 * (k + 1) / n_half, 4), 'flight': 1})
        else:
            ly0, ly1 = y0, y0 + land_len
            ry0, ry1 = ly1, y1
            divider = [round(d0, 3), round(ly1, 3), round(d1, 3), round(ry1 - 0.10, 3)]
            for k in range(n_half):
                ty1 = ry1 - run_len * k / n_half
                ty0 = ry1 - run_len * (k + 1) / n_half
                treads.append({'rect': [round(x0, 3), round(ty0, 3), round(d0, 3), round(ty1, 3)],
                               'height': round(fh * 0.5 * (k + 1) / n_half, 4), 'flight': 0})
            treads.append({'rect': [round(x0, 3), round(ly0, 3), round(x1, 3), round(ly1, 3)],
                           'height': round(fh * 0.5, 4), 'flight': -1})
            for k in range(n_half):
                ty0 = ly1 + run_len * k / n_half
                ty1 = ly1 + run_len * (k + 1) / n_half
                treads.append({'rect': [round(d1, 3), round(ty0, 3), round(x1, 3), round(ty1, 3)],
                               'height': round(fh * 0.5 + fh * 0.5 * (k + 1) / n_half, 4), 'flight': 1})
    else:
        # Flights run along x, landing at opposite x end
        land_len = min(1.35, w * 0.30)
        run_len = w - land_len
        mid_y = (y0 + y1) / 2
        d0, d1 = mid_y - divider_thick / 2, mid_y + divider_thick / 2
        if entrance == 'x1':
            lx0, lx1 = x0, x0 + land_len
            rx0, rx1 = lx1, x1
            divider = [round(lx1, 3), round(d0, 3), round(rx1 - 0.10, 3), round(d1, 3)]
            # Flight 0 (south): x1 -> lx1
            for k in range(n_half):
                tx1 = rx1 - run_len * k / n_half
                tx0 = rx1 - run_len * (k + 1) / n_half
                treads.append({'rect': [round(tx0, 3), round(d1, 3), round(tx1, 3), round(y1, 3)],
                               'height': round(fh * 0.5 * (k + 1) / n_half, 4), 'flight': 0})
            treads.append({'rect': [round(lx0, 3), round(y0, 3), round(lx1, 3), round(y1, 3)],
                           'height': round(fh * 0.5, 4), 'flight': -1})
            # Flight 1 (north): lx1 -> x1
            for k in range(n_half):
                tx0 = lx1 + run_len * k / n_half
                tx1 = lx1 + run_len * (k + 1) / n_half
                treads.append({'rect': [round(tx0, 3), round(y0, 3), round(tx1, 3), round(d0, 3)],
                               'height': round(fh * 0.5 + fh * 0.5 * (k + 1) / n_half, 4), 'flight': 1})
        else:
            lx0, lx1 = x1 - land_len, x1
            rx0, rx1 = x0, lx0
            divider = [round(rx0 + 0.10, 3), round(d0, 3), round(lx0, 3), round(d1, 3)]
            for k in range(n_half):
                tx0 = rx0 + run_len * k / n_half
                tx1 = rx0 + run_len * (k + 1) / n_half
                treads.append({'rect': [round(tx0, 3), round(d1, 3), round(tx1, 3), round(y1, 3)],
                               'height': round(fh * 0.5 * (k + 1) / n_half, 4), 'flight': 0})
            treads.append({'rect': [round(lx0, 3), round(y0, 3), round(lx1, 3), round(y1, 3)],
                           'height': round(fh * 0.5, 4), 'flight': -1})
            for k in range(n_half):
                tx1 = lx0 - run_len * k / n_half
                tx0 = lx0 - run_len * (k + 1) / n_half
                treads.append({'rect': [round(tx0, 3), round(y0, 3), round(tx1, 3), round(d0, 3)],
                               'height': round(fh * 0.5 + fh * 0.5 * (k + 1) / n_half, 4), 'flight': 1})
    return {'id': sid, 'rect': [round(v, 3) for v in rect], 'entrance': entrance, 'divider': divider, 'treads': treads}


def make_bio_b_wrap_stair(fh):
    """Bio B central 3-flight stair wrapping around the elevator shaft (west -> south -> east)."""
    # West flight: x=[20.35, 22.05], y=[2.10, 4.10] (6 risers)
    # SW landing:  x=[20.35, 22.05], y=[4.10, 5.60]
    # South flight: x=[22.05, 25.15], y=[4.15, 5.60] (11 risers)
    # SE landing:  x=[25.15, 26.80], y=[4.10, 5.60]
    # East flight: x=[25.15, 26.80], y=[1.95, 4.10] (7 risers)
    n0, n1, n2 = 6, 11, 7
    tot = n0 + n1 + n2
    treads = []
    # Flight 0 (west, going south)
    for k in range(n0):
        y0 = 1.95 + (4.10 - 1.95) * k / n0
        y1 = 1.95 + (4.10 - 1.95) * (k + 1) / n0
        treads.append({'rect': [20.35, round(y0, 3), 22.05, round(y1, 3)],
                       'height': round(fh * (k + 1) / tot, 4), 'flight': 0})
    # SW landing
    treads.append({'rect': [20.35, 4.10, 22.05, 5.60], 'height': round(fh * n0 / tot, 4), 'flight': -1})
    # Flight 1 (south, going east)
    for k in range(n1):
        x0 = 22.05 + (25.15 - 22.05) * k / n1
        x1 = 22.05 + (25.15 - 22.05) * (k + 1) / n1
        treads.append({'rect': [round(x0, 3), 4.15, round(x1, 3), 5.60],
                       'height': round(fh * (n0 + k + 1) / tot, 4), 'flight': 1})
    # SE landing
    treads.append({'rect': [25.15, 4.10, 26.80, 5.60], 'height': round(fh * (n0 + n1) / tot, 4), 'flight': -1})
    # Flight 2 (east, going north)
    for k in range(n2):
        y1 = 4.10 - (4.10 - 1.95) * k / n2
        y0 = 4.10 - (4.10 - 1.95) * (k + 1) / n2
        treads.append({'rect': [25.15, round(y0, 3), 26.80, round(y1, 3)],
                       'height': round(fh * (n0 + n1 + k + 1) / tot, 4), 'flight': 2})
    return {'id': '中梯', 'rect': [20.30, 1.90, 26.85, 5.65], 'entrance': 'y0', 'treads': treads}


def bio_a_restrooms():
    """Bio A 1F–3F restrooms (exact match to 1 cm/px zoom of floor-2.pdf).
    Returns (clear_box, solid_walls, low_sills, fixtures, spaces).
    """
    clear_box = [-16.05, 0.35, -9.85, 5.65]
    # Full-height enclosure walls (stopping at fh - SLAB)
    walls = [
        # Janitor nook & pipe chase north wall
        [-16.00, 0.40, -13.15, 0.56],
        [-16.00, 0.40, -15.84, 1.45],
        [-15.05, 0.40, -14.88, 1.38],
        [-14.12, 0.40, -13.96, 1.38],
        [-16.00, 1.28, -13.15, 1.44],
        # Accessible toilet enclosure (door on west wall v=0.56..1.70)
        [-12.22, 0.40, -9.88, 0.56],
        [-12.22, 1.70, -12.06, 2.60],
        [-12.22, 2.46, -9.88, 2.62],
        # Women's west plumbing chase wall
        [-16.00, 1.44, -15.40, 3.35],
        # Women's / Men's central privacy baffle wall (u=-13.48..-13.32)
        [-13.48, 2.48, -13.32, 3.65],
        # Divider between Women's east stall & Men's stall (solid)
        [-13.48, 3.65, -12.05, 3.80],
        [-13.48, 4.55, -12.05, 4.70],
        [-12.20, 3.65, -12.05, 4.70],
        [-13.48, 4.55, -13.32, 5.60],
        # Short modesty wall north of men's urinals
        [-10.85, 3.55, -9.90, 3.68],
    ]
    # Low stall partitions (low=True so they stand strictly on fl.y, never poking into floor below!)
    sills = [
        {'rect': [-16.00, 3.35, -14.35, 3.45], 'top': 1.90, 'low': True},
        {'rect': [-16.00, 4.38, -14.35, 4.48], 'top': 1.90, 'low': True},
    ]
    fixtures = [
        # Janitor mop sink
        {'r': [-13.94, 0.62, -13.42, 1.14], 'y': [0, 0.30], 'm': 'white', 'room': '茶水間廁'},
        # Accessible toilet: seat toilet + sink
        {'r': [-10.62, 0.86, -10.02, 1.36], 'y': [0, 0.48], 'm': 'white', 'room': '無障礙廁所'},
        {'r': [-10.55, 1.75, -10.02, 2.28], 'y': [0, 0.84], 'm': 'white', 'room': '無障礙廁所'},
        # Women's 2 sinks + 3 squat toilets
        {'r': [-15.38, 1.60, -14.88, 2.15], 'y': [0, 0.84], 'm': 'white', 'room': '女廁'},
        {'r': [-15.38, 2.55, -14.88, 3.10], 'y': [0, 0.84], 'm': 'white', 'room': '女廁'},
        {'r': [-15.65, 3.75, -15.00, 4.10], 'y': [0, 0.40], 'm': 'white', 'room': '女廁'},
        {'r': [-15.65, 4.78, -15.00, 5.13], 'y': [0, 0.40], 'm': 'white', 'room': '女廁'},
        {'r': [-13.00, 3.98, -12.38, 4.33], 'y': [0, 0.40], 'm': 'white', 'room': '女廁'},
        # Men's 1 sink + 3 urinals + 1 squat toilet
        {'r': [-10.72, 2.76, -10.16, 3.34], 'y': [0, 0.84], 'm': 'white', 'room': '男廁'},
        {'r': [-10.72, 3.76, -10.32, 4.14], 'y': [0, 0.92], 'm': 'white', 'room': '男廁'},
        {'r': [-10.72, 4.36, -10.32, 4.74], 'y': [0, 0.92], 'm': 'white', 'room': '男廁'},
        {'r': [-10.72, 4.96, -10.32, 5.34], 'y': [0, 0.92], 'm': 'white', 'room': '男廁'},
        {'r': [-13.00, 4.92, -12.38, 5.27], 'y': [0, 0.40], 'm': 'white', 'room': '男廁'},
    ]
    spaces = [
        {'name': '無障礙廁所', 'type': 'restroom', 'anchor': to_world(-11.20, 1.55)},
        {'name': '女廁', 'type': 'restroom', 'anchor': to_world(-14.20, 2.50)},
        {'name': '男廁', 'type': 'restroom', 'anchor': to_world(-11.30, 3.90)},
    ]
    return clear_box, walls, sills, fixtures, spaces


def bio_b_restrooms():
    """Bio B 1F–3F restrooms (mirror of Bio A, exact match to 1 cm/px zoom of floor-2.pdf)."""
    clear_box = [9.85, 0.35, 16.55, 5.65]
    walls = [
        # Accessible toilet enclosure (door on east wall v=0.56..1.70)
        [9.88, 0.40, 12.18, 0.56],
        [12.02, 1.70, 12.18, 2.60],
        [9.88, 2.46, 12.18, 2.62],
        # Janitor nook & pipe chase north wall
        [13.10, 0.40, 15.65, 0.56],
        [13.96, 0.40, 14.12, 1.38],
        [13.10, 1.28, 15.65, 1.44],
        [15.60, 0.40, 16.50, 3.25],  # Pipe shaft east of sinks
        # Men's / Women's central privacy baffle wall
        [13.18, 2.50, 13.34, 3.65],
        # Divider between Women's west stall & Men's stall
        [12.05, 3.65, 13.48, 3.80],
        [12.05, 4.55, 13.48, 4.70],
        [12.05, 3.65, 12.20, 4.70],
        [13.32, 4.55, 13.48, 5.60],
        # Short modesty wall north of men's urinals
        [9.90, 3.78, 10.75, 3.92],
    ]
    sills = [
        {'rect': [14.80, 3.30, 16.50, 3.40], 'top': 1.90, 'low': True},
        {'rect': [14.80, 4.35, 16.50, 4.45], 'top': 1.90, 'low': True},
    ]
    fixtures = [
        # Accessible toilet: seat toilet + sink
        {'r': [10.02, 0.86, 10.62, 1.36], 'y': [0, 0.48], 'm': 'white', 'room': '無障礙廁所'},
        {'r': [10.02, 1.75, 10.55, 2.28], 'y': [0, 0.84], 'm': 'white', 'room': '無障礙廁所'},
        # Janitor mop sink
        {'r': [13.42, 0.62, 13.94, 1.14], 'y': [0, 0.30], 'm': 'white', 'room': '茶水間廁'},
        # Men's 1 sink + 2 urinals + 1 squat toilet
        {'r': [10.10, 2.86, 10.64, 3.44], 'y': [0, 0.84], 'm': 'white', 'room': '男廁'},
        {'r': [10.28, 4.06, 10.68, 4.46], 'y': [0, 0.92], 'm': 'white', 'room': '男廁'},
        {'r': [10.28, 4.86, 10.68, 5.26], 'y': [0, 0.92], 'm': 'white', 'room': '男廁'},
        {'r': [12.30, 4.95, 12.94, 5.30], 'y': [0, 0.40], 'm': 'white', 'room': '男廁'},
        # Women's 2 sinks + 3 squat toilets
        {'r': [15.05, 1.65, 15.55, 2.20], 'y': [0, 0.84], 'm': 'white', 'room': '女廁'},
        {'r': [15.05, 2.48, 15.55, 3.03], 'y': [0, 0.84], 'm': 'white', 'room': '女廁'},
        {'r': [15.40, 3.65, 16.04, 4.00], 'y': [0, 0.40], 'm': 'white', 'room': '女廁'},
        {'r': [15.40, 4.70, 16.04, 5.05], 'y': [0, 0.40], 'm': 'white', 'room': '女廁'},
        {'r': [12.30, 3.95, 12.94, 4.30], 'y': [0, 0.40], 'm': 'white', 'room': '女廁'},
    ]
    spaces = [
        {'name': '無障礙廁所', 'type': 'restroom', 'anchor': to_world(11.15, 1.55)},
        {'name': '男廁', 'type': 'restroom', 'anchor': to_world(11.15, 4.10)},
        {'name': '女廁', 'type': 'restroom', 'anchor': to_world(14.30, 2.50)},
    ]
    return clear_box, walls, sills, fixtures, spaces


def detect_exterior_windows(outline_poly, wmask, ox, oy, exits, stair_rects):
    """Find open gaps along the exterior perimeter where the PDF has windows (not solid piers or exits)."""
    H, W = wmask.shape
    ring = ccw_ring(outline_poly)
    windows, sills, heads = [], [], []
    exit_boxes = [box(min(e['line'][0][0], e['line'][1][0]) - 0.35, min(e['line'][0][1], e['line'][1][1]) - 0.35,
                      max(e['line'][0][0], e['line'][1][0]) + 0.35, max(e['line'][0][1], e['line'][1][1]) + 0.35)
                  for e in exits]
    for i in range(len(ring)):
        a, b = ring[i], ring[(i + 1) % len(ring)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        L = math.hypot(dx, dy)
        if L < 1.5:
            continue
        ux, uy = dx / L, dy / L
        # Outward normal for CCW ring in +x right, +y down: right-hand normal is (uy, -ux) -> verify with midpoint
        nx, ny = uy, -ux
        mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        if outline_poly.contains(Point(mx + nx * 0.25, my + ny * 0.25)):
            nx, ny = -nx, -ny
        # Sample along edge every 10 cm, checking 25 cm inward whether wall exists
        n_steps = max(2, int(L / 0.10))
        open_run = None
        runs = []
        for k in range(n_steps + 1):
            t = L * k / n_steps
            px, py = a[0] + ux * t - nx * 0.14, a[1] + uy * t - ny * 0.14
            # Check if near an exit
            near_exit = any(eb.contains(Point(px, py)) for eb in exit_boxes)
            ix, iy = int(round((px - ox) / CELL)), int(round((py - oy) / CELL))
            solid = False
            if 0 <= ix < W and 0 <= iy < H:
                # Check a small 3x3 neighborhood
                y_lo, y_hi = max(0, iy - 2), min(H, iy + 3)
                x_lo, x_hi = max(0, ix - 2), min(W, ix + 3)
                solid = wmask[y_lo:y_hi, x_lo:x_hi].sum() >= 6
            is_win = (not solid) and (not near_exit) and (0.35 < t < L - 0.35)
            if is_win:
                if open_run is None:
                    open_run = [t, t]
                else:
                    open_run[1] = t
            else:
                if open_run is not None:
                    if open_run[1] - open_run[0] >= 0.75:
                        runs.append(open_run)
                    open_run = None
        if open_run is not None and open_run[1] - open_run[0] >= 0.75:
            runs.append(open_run)
        for t0, t1 in runs:
            pa = [round(a[0] + ux * t0, 3), round(a[1] + uy * t0, 3)]
            pb = [round(a[0] + ux * t1, 3), round(a[1] + uy * t1, 3)]
            windows.append({'a': pa, 'b': pb, 'normal': [round(nx, 4), round(ny, 4)], 'sill': 0.90, 'head': 2.55})
            # Sill & head wall strips along the exterior edge (20 cm thick inward)
            xs = [pa[0], pb[0], pa[0] - nx * 0.22, pb[0] - nx * 0.22]
            ys = [pa[1], pb[1], pa[1] - ny * 0.22, pb[1] - ny * 0.22]
            r = [round(min(xs), 3), round(min(ys), 3), round(max(xs), 3), round(max(ys), 3)]
            sills.append({'rect': r, 'top': 0.90})
            heads.append({'rect': r, 'bottom': 2.55})
    return windows, sills, heads


def stamp_rect(mask, ox, oy, r, val):
    H, W = mask.shape
    x0 = max(0, int(math.floor((r[0] - ox) / CELL)))
    x1 = min(W, int(math.ceil((r[2] - ox) / CELL)))
    y0 = max(0, int(math.floor((r[1] - oy) / CELL)))
    y1 = min(H, int(math.ceil((r[3] - oy) / CELL)))
    if x1 > x0 and y1 > y0:
        mask[y0:y1, x0:x1] = val


def build_one(cfg):
    bname = cfg['key']
    osm = cfg['osm']
    wdata = json.loads((root / f'buildings/{bname}/walls.json').read_text())
    u0, v0, u1, v1 = wdata['bounds']
    ox, oy = u0, v0
    W = int((u1 - u0) / CELL) + 2
    H = int((v1 - v0) / CELL) + 2

    outlines = cfg['outlines']
    overall_poly = unary_union(list(outlines.values())).buffer(0)
    tower_poly = outlines['3F']

    floors_out = []
    facade = {}

    for fl in ['1F', '2F', '3F']:
        fh = FLOOR_HEIGHTS[fl]
        poly = outlines[fl]
        # 1. Rasterize extracted PDF walls inside this floor's outline
        raw_mask = np.zeros((H, W), np.uint8)
        for r in wdata[fl]['walls']:
            stamp_rect(raw_mask, ox, oy, r, 1)

        # Clip strictly inside outline
        out_mask = np.zeros((H, W), np.uint8)
        pts = np.array([[int(round((x - ox) / CELL)), int(round((y - oy) / CELL))] for x, y in list(poly.exterior.coords)[:-1]], np.int32)
        cv2.fillPoly(out_mask, [pts], 1)
        wmask = raw_mask & out_mask

        # 2. Clear stair wells, restrooms, and any noise zones before placing clean elements
        for sr in cfg['stair_clear'](fl):
            stamp_rect(wmask, ox, oy, sr, 0)
        rclear, rwalls, rsills, rfixtures, rspaces = cfg['restrooms']()
        stamp_rect(wmask, ox, oy, rclear, 0)
        for cr in cfg['extra_clears'].get(fl, []):
            stamp_rect(wmask, ox, oy, cr, 0)

        # 3. Detect exterior window openings from the cleaned raw perimeter BEFORE stamping solid perimeter
        exits_cfg = cfg['exits'].get(fl, [])
        windows, sills, heads = detect_exterior_windows(poly, wmask, ox, oy, exits_cfg, cfg['stair_clear'](fl))

        # 4. Stamp crisp 22 cm exterior perimeter wall, then cut out windows and exits
        eroded = cv2.erode(out_mask, np.ones((9, 9), np.uint8))  # ~20 cm inward border
        perim = (out_mask > 0) & (eroded == 0)
        wmask[perim] = 1
        # Cut window openings from full-height wall mask (sills & heads fill below/above)
        for w in windows:
            nx, ny = w['normal']
            xs = [w['a'][0], w['b'][0], w['a'][0] - nx * 0.30, w['b'][0] - nx * 0.30]
            ys = [w['a'][1], w['b'][1], w['a'][1] - ny * 0.30, w['b'][1] - ny * 0.30]
            stamp_rect(wmask, ox, oy, [min(xs), min(ys), max(xs), max(ys)], 0)

        # 5. Add clean restroom walls, solid elevator shafts, and extra interior partition fixes
        for rw in rwalls:
            stamp_rect(wmask, ox, oy, rw, 1)
        for el in cfg['elevators']:
            stamp_rect(wmask, ox, oy, el, 1)
        for ew in cfg['extra_walls'].get(fl, []):
            stamp_rect(wmask, ox, oy, ew, 1)

        # 6. Clear doorway openings (stair entrances, room doorways that need opening, exterior exits)
        for dr in cfg['door_cuts'].get(fl, []):
            stamp_rect(wmask, ox, oy, dr, 0)

        # Build exits
        exits_out = []
        for ex in exits_cfg:
            (ax, ay), (bx, by) = ex['line']
            horiz = abs(by - ay) < abs(bx - ax)
            if horiz:
                er = [min(ax, bx), ay - 0.16, max(ax, bx), ay + 0.16]
                out_d = [((ax + bx) / 2), ay + (0.6 if ex.get('out_dir', 1) > 0 else -0.6)]
                in_d = [((ax + bx) / 2), ay - (0.6 if ex.get('out_dir', 1) > 0 else -0.6)]
            else:
                er = [ax - 0.16, min(ay, by), ax + 0.16, max(ay, by)]
                out_d = [ax + (0.6 if ex.get('out_dir', 1) > 0 else -0.6), (ay + by) / 2]
                in_d = [ax - (0.6 if ex.get('out_dir', 1) > 0 else -0.6), (ay + by) / 2]
            stamp_rect(wmask, ox, oy, [er[0] - 0.10, er[1] - 0.10, er[2] + 0.10, er[3] + 0.10], 0)
            exits_out.append({
                'line': [to_world(ax, ay), to_world(bx, by)],
                'outside': to_world(*out_d),
                'inside': to_world(*in_d),
                'rect': [[round(v, 3) for v in er]],
                'forceOpen': ex.get('forceOpen', True),
                'manual': True,
            })

        # 7. Slab & stair holes
        stairs = cfg['stairs'](fl, fh)
        slab_poly = poly
        # Cut stair wells on 2F and 3F (so players climbing from floor below emerge cleanly!)
        if fl in ('2F', '3F'):
            for hole in cfg['slab_holes'](fl):
                slab_poly = slab_poly.difference(hole).buffer(0)
        # Also remove solid elevator core from ceiling (not needed in slab, elevator is blocked by wall)
        ceil_poly = slab_poly
        for el in cfg['elevators']:
            ceil_poly = ceil_poly.difference(box(*el)).buffer(0)

        # 8. Doors (lintels, frames, corridor plaques for labeled Bio B rooms)
        doors_out = []
        lintels = []
        for d in cfg['doors'].get(fl, []):
            (ax, ay), (bx, by) = d['line']
            horiz = abs(by - ay) < abs(bx - ax)
            lr = [min(ax, bx), ay - 0.08, max(ax, bx), ay + 0.08] if horiz else [ax - 0.08, min(ay, by), ax + 0.08, max(ay, by)]
            lintels.append([round(v, 3) for v in lr])
            doors_out.append({
                'line': [to_world(ax, ay), to_world(bx, by)],
                'frame': [0.16, 0.0],
                'label': d.get('label', ''),
                'name': d.get('name', d.get('label', '')),
                'kind': d.get('kind', 'classroom'),
                'out': d.get('out'),
            })

        # Also add restroom entrance lintels
        sills.extend(rsills)

        # 9. Extract merged wall rectangles
        wall_rects = rects_from_mask(wmask, ox, oy)

        # 10. Spaces (for room-search.js & BFS tests)
        spaces = list(cfg['spaces'].get(fl, [])) + rspaces

        fl_obj = {
            'label': fl,
            'level': FLOOR_Z[fl],
            'height': fh,
            'ceilingHeight': CEIL_H[fl],
            'outline': ccw_ring(poly),
            'slab': poly_to_regions(slab_poly),
            'slabTriangles': triangulate_world(slab_poly),
            'ceilingTriangles': triangulate_world(ceil_poly),
            'walls': wall_rects,
            'sills': sills,
            'heads': heads,
            'windows': windows,
            'lintels': lintels,
            'doors': doors_out,
            'exits': exits_out,
            'stairs': stairs,
            'furniture': rfixtures,
            'furnitureBlocks': [],
            'spaces': spaces,
        }
        floors_out.append(fl_obj)

    # ------------------------------------------------------------------
    # RF (4F rooftop, level = 12.5 m, user 2026-12-04):
    # Actual Bio A/B buildings have 3 storeys; RF is an open rooftop with
    # enclosed stair/elevator penthouses (樓梯間屋突) and small raised
    # architectural ornaments/parapets.
    # ------------------------------------------------------------------
    rf_cfg = cfg['rooftop']
    rf_h = 3.2
    rf_slab_poly = tower_poly
    for hole in cfg['slab_holes']('RF'):
        rf_slab_poly = rf_slab_poly.difference(hole).buffer(0)

    # Perimeter parapet (1.10 m tall, 22 cm thick inward) + exterior architectural trim verified from NKNU photos:
    # - Horizontal light-grey concrete slab bands at 2F (4.5 m), 3F (8.5 m), and RF cornice (12.5 m)
    # - Roof parapet coping cap (13.60..13.72 m) and raised corner/bay parapet pilasters
    # - 1F dark-grey washed-stone plinth (0.0..0.90 m, steel material) along exterior walls (skipping exits)
    rf_sills = []
    facade_boxes = []
    t_ring = ccw_ring(tower_poly)
    exits_1f = cfg['exits'].get('1F', [])
    exit_1f_boxes = [box(min(e['line'][0][0], e['line'][1][0]) - 0.5, min(e['line'][0][1], e['line'][1][1]) - 0.5,
                         max(e['line'][0][0], e['line'][1][0]) + 0.5, max(e['line'][0][1], e['line'][1][1]) + 0.5)
                     for e in exits_1f]
    for i in range(len(t_ring)):
        a, b = t_ring[i], t_ring[(i + 1) % len(t_ring)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        L = math.hypot(dx, dy)
        if L < 0.2:
            continue
        nx, ny = dy / L, -dx / L
        mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        if tower_poly.contains(Point(mx + nx * 0.25, my + ny * 0.25)):
            nx, ny = -nx, -ny
        xs = [a[0], b[0], a[0] - nx * 0.22, b[0] - nx * 0.22]
        ys = [a[1], b[1], a[1] - ny * 0.22, b[1] - ny * 0.22]
        parapet_r = [round(min(xs), 3), round(min(ys), 3), round(max(xs), 3), round(max(ys), 3)]
        rf_sills.append({'rect': parapet_r, 'top': 1.10, 'low': True})
        # Light-grey concrete parapet coping & horizontal floor-slab bands protruding 8 cm outside facade
        oxs = [a[0] + nx * 0.08, b[0] + nx * 0.08, a[0] - nx * 0.24, b[0] - nx * 0.24]
        oys = [a[1] + ny * 0.08, b[1] + ny * 0.08, a[1] - ny * 0.24, b[1] - ny * 0.24]
        band_r = [round(min(oxs), 3), round(min(oys), 3), round(max(oxs), 3), round(max(oys), 3)]
        facade_boxes.append({'r': band_r, 'y': [13.58, 13.72], 'm': 'trim', 'block': False})
        for y0, y1 in [(4.30, 4.58), (8.30, 8.58), (12.25, 12.60)]:
            facade_boxes.append({'r': band_r, 'y': [y0, y1], 'm': 'trim', 'block': False})
        # 1F washed-stone grey base plinth along non-exit walls
        if not any(eb.contains(Point(mx, my)) for eb in exit_1f_boxes):
            pxs = [a[0] + nx * 0.05, b[0] + nx * 0.05, a[0] - nx * 0.04, b[0] - nx * 0.04]
            pys = [a[1] + ny * 0.05, b[1] + ny * 0.05, a[1] - ny * 0.04, b[1] - ny * 0.04]
            facade_boxes.append({'r': [round(min(pxs), 3), round(min(pys), 3), round(max(pxs), 3), round(max(pys), 3)],
                                 'y': [0.0, 0.88], 'm': 'steel', 'block': False})
        # Small raised concrete parapet pilasters along long roof edges (~6.5 m bay spacing, matching NKNU photos)
        if L >= 6.0:
            n_bays = max(1, int(round(L / 6.5)))
            for k in range(n_bays + 1):
                u_p = a[0] + dx * k / n_bays - nx * 0.08
                v_p = a[1] + dy * k / n_bays - ny * 0.08
                facade_boxes.append({'r': [round(u_p - 0.22, 3), round(v_p - 0.22, 3), round(u_p + 0.22, 3), round(v_p + 0.22, 3)],
                                     'y': [12.50, 13.95], 'm': 'trim', 'block': False})

    rf_walls = list(cfg['elevators']) + list(rf_cfg['walls'])
    rf_lintels = list(rf_cfg.get('lintels', []))
    rf_spaces = [{'name': '頂樓（RF）', 'type': 'rooftop', 'anchor': to_world(*rf_cfg['anchor'])}]

    floors_out.append({
        'label': 'RF',
        'level': 12.5,
        'height': rf_h,
        'outline': t_ring,
        'slab': poly_to_regions(rf_slab_poly),
        'slabTriangles': triangulate_world(rf_slab_poly),
        'tileTriangles': [],
        'ceilingTriangles': [],
        'walls': rf_walls,
        'sills': rf_sills,
        'heads': [],
        'windows': [],
        'lintels': rf_lintels,
        'doors': [],
        'exits': [],
        'stairs': [],
        'furniture': [],
        'furnitureBlocks': [],
        'spaces': rf_spaces,
    })

    data = {
        'building': osm,
        'key': bname,
        'floorHeight': 4.0,
        'floorLevels': FLOOR_LEVELS,
        'slab': SLAB,
        'palette': PALETTE,
        'finish': FINISH,
        'signText': cfg['signText'],
        'sign': cfg['sign'],
        'transform': TRANSFORM,
        'outline': ccw_ring(overall_poly),
        'foundationRing': ccw_ring(outlines['1F']),
        'roofLevel': 12.5,
        'roofTriangles': [],
        'site': {'boxes': rf_cfg['boxes'] + facade_boxes},
        'floors': floors_out,
    }
    out_path = root / f'buildings/{bname}/interior.json'
    out_path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
    print(f'Wrote {out_path.relative_to(root)} ({out_path.stat().st_size // 1024} KB)')
    return data


# ==============================================================================
# Bio A (生物科技館, OSM 444867696)
# ==============================================================================
BIO_A_OUTLINES = {
    '1F': unary_union([
        box(-37.17, -32.10, -24.28, 5.81),
        box(-37.17, 5.60, -24.70, 11.60),
        box(-24.50, -15.29, -18.86, -2.11),
        box(-24.70, -2.11, -9.65, 5.81),
    ]).buffer(0),
    '2F': unary_union([
        box(-37.17, -32.10, -24.28, 5.81),
        box(-37.17, 5.60, -24.70, 11.60),
        box(-24.50, -15.29, -18.86, -2.11),
        box(-24.70, -2.11, -9.65, 5.81),
    ]).buffer(0),
    '3F': unary_union([
        box(-37.17, -28.00, -24.28, 5.81),
        box(-33.20, -31.70, -24.28, -27.80),
        box(-37.17, 5.60, -24.70, 11.60),
        box(-24.50, -15.29, -18.86, -2.11),
        box(-24.70, -2.11, -9.65, 5.81),
    ]).buffer(0),
}

BIO_A_CFG = {
    'key': 'bio-a',
    'osm': 444867696,
    'signText': '生科 A 館',
    'sign': {
        'a': to_world(-9.65, -1.80),
        'b': to_world(-9.65, 0.80),
        'outside': to_world(-8.50, -0.50),
        'level': 7.55,
        'width': 3.2,
    },
    'outlines': BIO_A_OUTLINES,
    'elevators': [[-22.45, 2.15, -19.65, 5.75]],
    'stair_clear': lambda fl: [
        [-19.50, 0.45, -16.00, 5.55],     # 中梯
        [-33.15, -31.50, -28.15, -27.85], # 東梯
    ],
    'stairs': lambda fl, fh: [
        make_u_stair('中梯', [-19.35, 0.60, -16.10, 5.45], 'y0', fh),
        make_u_stair('東梯', [-33.00, -31.35, -28.25, -28.00], 'x1', fh),
    ],
    'slab_holes': lambda fl: [
        box(-19.35, 0.60, -16.10, 5.45),
        box(-33.00, -31.35, -28.25, -28.00),
    ],
    'restrooms': bio_a_restrooms,
    'exits': {
        '1F': [{'line': [[-9.65, -1.15], [-9.65, 0.39]], 'out_dir': +1, 'forceOpen': True}],
        '2F': [{'line': [[-9.65, -1.15], [-9.65, 0.39]], 'out_dir': +1, 'forceOpen': True}],
        '3F': [],
    },
    'extra_clears': {
        '1F': [[-37.0, -31.9, -32.8, -28.1]],  # clean north-west corner lobby behind closed exterior door
        '2F': [[-37.0, -31.9, -33.2, -28.1]],
        '3F': [],
    },
    'extra_walls': {
        '1F': [
            [-19.55, 0.50, -19.35, 5.75],  # 中梯 west wall (separating from elevator)
            [-16.10, 0.50, -15.95, 5.75],  # 中梯 east wall (separating from restrooms)
            [-33.15, -31.45, -33.00, -27.95],  # 東梯 west wall
        ],
        '2F': [
            [-19.55, 0.50, -19.35, 5.75],
            [-16.10, 0.50, -15.95, 5.75],
            [-33.15, -31.45, -33.00, -27.95],
        ],
        '3F': [
            [-19.55, 0.50, -19.35, 5.75],
            [-16.10, 0.50, -15.95, 5.75],
            [-33.15, -31.45, -33.00, -27.95],
        ],
    },
    'rooftop': {
        'anchor': (-27.0, -10.0),
        'walls': [
            # 中梯＋電梯屋突 (open rooftop doorway on north u=-17.60..-16.10)
            [-19.55, 0.40, -19.35, 5.75],
            [-16.10, 0.40, -15.90, 5.75],
            [-19.55, 5.55, -15.90, 5.75],
            [-19.55, 0.40, -17.65, 0.60],
            # 東梯屋突 (open rooftop doorway on east v=-31.35..-29.80)
            [-33.20, -31.65, -33.00, -27.85],
            [-33.20, -31.65, -28.05, -31.45],
            [-33.20, -28.05, -28.05, -27.85],
            [-28.25, -29.75, -28.05, -27.85],
        ],
        'lintels': [
            [-17.65, 0.40, -16.10, 0.60],
            [-28.25, -31.45, -28.05, -29.75],
        ],
        'boxes': [
            # 中梯＋電梯屋突 roof slab & trim
            {'r': [-22.55, 0.30, -15.80, 5.85], 'y': [15.50, 15.82], 'm': 'outer', 'block': False},
            {'r': [-22.65, 0.20, -15.70, 5.95], 'y': [15.82, 15.94], 'm': 'trim', 'block': False},
            # 東梯屋突 roof slab & trim
            {'r': [-33.30, -31.75, -27.95, -27.75], 'y': [15.50, 15.82], 'm': 'outer', 'block': False},
            {'r': [-33.40, -31.85, -27.85, -27.65], 'y': [15.82, 15.94], 'm': 'trim', 'block': False},
            # Small raised rooftop architectural accents / mechanical curbs (凸起小裝飾)
            {'r': [-36.90, -25.0, -35.80, -22.2], 'y': [12.50, 13.45], 'm': 'outer', 'block': True},
            {'r': [-36.95, -25.05, -35.75, -22.15], 'y': [13.45, 13.55], 'm': 'trim', 'block': False},
            {'r': [-36.90, -11.5, -35.80, -8.5], 'y': [12.50, 13.45], 'm': 'outer', 'block': True},
            {'r': [-36.95, -11.55, -35.75, -8.45], 'y': [13.45, 13.55], 'm': 'trim', 'block': False},
            {'r': [-36.90, 4.0, -35.80, 7.0], 'y': [12.50, 13.45], 'm': 'outer', 'block': True},
            {'r': [-36.95, 3.95, -35.75, 7.05], 'y': [13.45, 13.55], 'm': 'trim', 'block': False},
            {'r': [-21.8, -12.5, -19.4, -10.5], 'y': [12.50, 13.30], 'm': 'outer', 'block': True},
            {'r': [-21.85, -12.55, -19.35, -10.45], 'y': [13.30, 13.40], 'm': 'trim', 'block': False},
            {'r': [-14.2, 2.2, -11.0, 4.6], 'y': [12.50, 13.35], 'm': 'outer', 'block': True},
            {'r': [-14.25, 2.15, -10.95, 4.65], 'y': [13.35, 13.45], 'm': 'trim', 'block': False},
        ],
    },
    'door_cuts': {
        '1F': [
            [-19.30, 0.20, -16.15, 0.65],      # 中梯 entrance
            [-28.35, -31.20, -27.90, -28.10],  # 東梯 entrance
            [-13.20, 0.25, -12.15, 1.50],      # Restroom vestibule entry
            [-33.20, -29.80, -32.90, -28.60],  # NW corner room doorway
            # Main corridor west-side room doors (u=-28.3..-27.7)
            [-28.45, -14.80, -27.55, -13.00],  # Mid-west big lab north door
            [-28.45, -8.00, -27.55, -6.20],    # Mid-west big lab south door
            [-28.45, -2.50, -27.55, -1.00],    # Small west offices
            [-28.45, 2.80, -27.55, 4.50],      # South-west big lab north door
            [-28.45, 9.20, -27.55, 10.90],     # South-west big lab south door
            # Interior connecting doors between small west rooms
            [-34.00, -15.40, -32.30, -14.60],  # NW small room south door
            [-30.20, -15.40, -28.70, -14.60],  # NE small room south door
            [-36.10, -5.80, -34.60, -5.00],    # SW small room 1
            [-30.50, -5.80, -29.00, -5.00],    # SW small room 2
            [-36.10, 1.40, -34.60, 2.20],      # SW small room 3
            [-30.50, 1.40, -29.00, 2.20],      # SW small room 4
            # Main corridor east-side middle bulge doors (u=-25.8..-24.8)
            [-25.90, -14.60, -24.70, -12.80],  # East bulge north lab
            [-25.90, -8.00, -24.70, -6.40],    # East bulge south lab
            [-25.90, -3.50, -24.70, -2.00],    # East bulge south door
        ],
        '2F': [
            [-19.30, 0.20, -16.15, 0.65],
            [-28.35, -31.20, -27.90, -28.10],
            [-13.20, 0.25, -12.15, 1.50],
            [-33.60, -18.80, -32.10, -18.00],  # NW small room north door
            [-31.80, 1.40, -30.50, 2.20],      # SW small room door
        ],
        '3F': [
            [-19.30, 0.20, -16.15, 0.65],
            [-28.35, -31.20, -27.90, -28.10],
            [-13.20, 0.25, -12.15, 1.50],
            [-25.90, -14.40, -24.70, -12.80],  # East bulge rooms
            [-25.90, -11.60, -24.70, -10.00],
            [-25.90, -7.80, -24.70, -6.20],
            [-25.90, -3.80, -24.70, -2.20],
            [-28.45, -1.00, -27.55, 0.50],     # SW rooms
            [-34.20, 1.40, -32.60, 2.20],
            [-34.50, 4.60, -33.20, 5.40],
            [-33.80, 4.80, -32.40, 6.20],
        ],
    },
    'doors': {'1F': [], '2F': [], '3F': []},
    'spaces': {
        '1F': [
            {'name': '1F 梯廳', 'type': 'lobby', 'anchor': to_world(-13.50, -0.70)},
            {'name': '1F 走廊', 'type': 'corridor', 'anchor': to_world(-27.00, -10.00)},
        ],
        '2F': [
            {'name': '2F 梯廳', 'type': 'lobby', 'anchor': to_world(-13.50, -0.70)},
            {'name': '2F 走廊', 'type': 'corridor', 'anchor': to_world(-27.00, -10.00)},
        ],
        '3F': [
            {'name': '3F 梯廳', 'type': 'lobby', 'anchor': to_world(-13.50, -0.70)},
            {'name': '3F 走廊', 'type': 'corridor', 'anchor': to_world(-27.00, -10.00)},
        ],
    },
}


# ==============================================================================
# Bio B (生物教學大樓, OSM 444867695)
# ==============================================================================
BIO_B_OUTLINES = {
    '1F': unary_union([
        box(9.68, -2.13, 35.50, 5.94),
        box(26.47, -15.31, 35.50, -2.00),
        box(35.16, -32.20, 47.97, 11.63),
    ]).buffer(0),
    '2F': unary_union([
        box(9.68, -2.13, 35.50, 5.94),
        box(26.47, -15.31, 35.50, -2.00),
        box(35.16, -32.20, 47.97, 11.63),
    ]).buffer(0),
    '3F': unary_union([
        box(9.68, -2.13, 35.50, 5.94),
        box(26.47, -15.31, 35.50, -2.00),
        box(35.16, -32.20, 43.20, -27.80),
        box(35.16, -28.00, 47.97, 11.63),
    ]).buffer(0),
}

BIO_B_CFG = {
    'key': 'bio-b',
    'osm': 444867695,
    'signText': '生科 B 館',
    'sign': {
        'a': to_world(9.68, 0.80),
        'b': to_world(9.68, -1.80),
        'outside': to_world(8.50, -0.50),
        'level': 7.55,
        'width': 3.2,
    },
    'outlines': BIO_B_OUTLINES,
    'elevators': [[22.10, 0.75, 25.10, 4.10]],
    'stair_clear': lambda fl: [
        [20.25, 1.85, 26.85, 5.75],    # 中梯 (3-flight wrap around elevator)
        [37.45, -31.80, 43.15, -27.85], # 東梯
    ],
    'stairs': lambda fl, fh: [
        make_bio_b_wrap_stair(fh),
        make_u_stair('東梯', [37.55, -31.65, 43.05, -27.95], 'x0', fh),
    ],
    'slab_holes': lambda fl: [
        box(20.35, 2.00, 26.80, 5.65).difference(box(22.10, 0.75, 25.10, 4.10)),
        box(37.55, -31.65, 43.05, -27.95),
    ],
    'restrooms': bio_b_restrooms,
    'exits': {
        '1F': [{'line': [[9.68, -1.51], [9.68, 0.41]], 'out_dir': -1, 'forceOpen': True}],
        '2F': [{'line': [[9.68, -1.51], [9.68, 0.41]], 'out_dir': -1, 'forceOpen': True}],
        '3F': [],
    },
    'extra_clears': {
        '1F': [[43.10, -32.0, 47.7, -28.1]],
        '2F': [[43.10, -32.0, 47.7, -28.1]],
        '3F': [],
    },
    'extra_walls': {
        '1F': [
            [20.20, 0.45, 20.35, 5.80],   # 中梯 west wall
            [26.80, 1.85, 26.95, 5.80],   # 中梯 east wall
            [43.05, -31.80, 43.20, -27.90], # 東梯 east wall
        ],
        '2F': [
            [20.20, 0.45, 20.35, 5.80],
            [26.80, 1.85, 26.95, 5.80],
            [43.05, -31.80, 43.20, -27.90],
        ],
        '3F': [
            [20.20, 0.45, 20.35, 5.80],
            [26.80, 1.85, 26.95, 5.80],
            [43.05, -31.80, 43.20, -27.90],
        ],
    },
    'rooftop': {
        'anchor': (37.0, -10.0),
        'walls': [
            # 中梯＋電梯屋突 (open rooftop doorway on north-east u=25.15..26.80)
            [20.20, 0.65, 20.38, 5.85],
            [26.78, 0.65, 26.96, 5.85],
            [20.20, 5.65, 26.96, 5.85],
            [20.20, 0.65, 22.10, 0.85],
            # 東梯屋突 (open rooftop doorway on west v=-31.60..-30.00)
            [43.02, -31.80, 43.22, -27.85],
            [37.45, -31.80, 43.22, -31.60],
            [37.45, -28.05, 43.22, -27.85],
            [37.45, -29.95, 37.65, -27.85],
        ],
        'lintels': [
            [25.10, 0.65, 26.78, 0.85],
            [37.45, -31.60, 37.65, -29.95],
        ],
        'boxes': [
            # 中梯＋電梯屋突 roof slab & trim
            {'r': [20.10, 0.55, 27.06, 5.95], 'y': [15.50, 15.82], 'm': 'outer', 'block': False},
            {'r': [20.00, 0.45, 27.16, 6.05], 'y': [15.82, 15.94], 'm': 'trim', 'block': False},
            # 東梯屋突 roof slab & trim
            {'r': [37.35, -31.90, 43.32, -27.75], 'y': [15.50, 15.82], 'm': 'outer', 'block': False},
            {'r': [37.25, -32.00, 43.42, -27.65], 'y': [15.82, 15.94], 'm': 'trim', 'block': False},
            # Small raised rooftop architectural accents / mechanical curbs (凸起小裝飾)
            {'r': [46.55, -24.5, 47.65, -21.5], 'y': [12.50, 13.45], 'm': 'outer', 'block': True},
            {'r': [46.50, -24.55, 47.70, -21.45], 'y': [13.45, 13.55], 'm': 'trim', 'block': False},
            {'r': [46.55, -10.5, 47.65, -7.5], 'y': [12.50, 13.45], 'm': 'outer', 'block': True},
            {'r': [46.50, -10.55, 47.70, -7.45], 'y': [13.45, 13.55], 'm': 'trim', 'block': False},
            {'r': [46.55, 4.0, 47.65, 7.0], 'y': [12.50, 13.45], 'm': 'outer', 'block': True},
            {'r': [46.50, 3.95, 47.70, 7.05], 'y': [13.45, 13.55], 'm': 'trim', 'block': False},
            {'r': [28.0, -12.0, 30.8, -9.8], 'y': [12.50, 13.30], 'm': 'outer', 'block': True},
            {'r': [27.95, -12.05, 30.85, -9.75], 'y': [13.30, 13.40], 'm': 'trim', 'block': False},
            {'r': [11.2, 2.2, 14.5, 4.6], 'y': [12.50, 13.35], 'm': 'outer', 'block': True},
            {'r': [11.15, 2.15, 14.55, 4.65], 'y': [13.35, 13.45], 'm': 'trim', 'block': False},
        ],
    },
    'door_cuts': {
        '1F': [
            [20.35, 1.60, 22.05, 2.15],    # 中梯 west entrance
            [25.15, 1.60, 26.80, 2.05],    # 中梯 east entrance
            [37.20, -31.20, 37.65, -28.10], # 東梯 entrance
            [12.10, 0.25, 13.15, 1.50],    # Restroom vestibule entry
            [26.85, 0.40, 29.00, 0.80],    # B104 north door
            [38.30, -14.55, 39.50, -13.65], # B102: 0.9 m clear, the drawn single leaf (2026-12-27)
            [37.80, -1.50, 39.50, -0.60],  # B103 north door
            [37.80, 9.40, 39.05, 11.00],   # B103 south door
            [42.80, -29.80, 43.50, -28.40], # NE corner room door
        ],
        '2F': [
            [20.35, 1.60, 22.05, 2.15],
            [25.15, 1.60, 26.80, 2.05],
            [37.20, -31.20, 37.65, -28.10],
            [12.10, 0.25, 13.15, 1.50],
            [27.50, 0.20, 29.00, 0.80],    # B205 north door
            [31.80, 0.20, 33.30, 0.80],    # B204 north door
            [37.80, -27.40, 39.50, -26.50], # B201 north door
            [38.30, -14.55, 39.50, -13.65], # B202 north door
            [38.70, -27.15, 39.10, -16.80], # B201: a dashed line read as a row of small wall blocks
            [37.80, -16.80, 39.05, -15.00], # B201 south door
            [37.80, -1.50, 39.50, -0.60],  # B203 north door
            [37.80, 9.40, 39.05, 11.00],   # B203 south door
        ],
        '3F': [
            [20.35, 1.60, 22.05, 2.15],
            [25.15, 1.60, 26.80, 2.05],
            [37.20, -31.20, 37.65, -28.10],
            [38.30, -22.65, 38.75, -21.75], # B301 (2026-12-27: door positions as drawn)
            [38.30, -14.55, 39.50, -13.65], # B302
            [38.30, 3.42, 38.75, 4.32],     # B303
            [12.10, 0.25, 13.15, 1.50],
            [27.50, 0.20, 29.00, 0.80],    # B305 north door
            [31.80, 0.20, 33.30, 0.80],    # B304 north door
            [29.50, -11.40, 31.10, -10.40], # 3F mid-west sub-room door
            [37.80, 8.20, 39.05, 9.80],    # 3F south-east corner room door
        ],
    },
    'doors': {
        '1F': [
            {'line': [[38.50, -27.40], [38.50, -26.50]], 'label': 'B101', 'out': [-1, 0]},
            {'line': [[38.50, -14.55], [38.50, -13.65]], 'label': 'B102', 'out': [-1, 0]},
            {'line': [[38.50, -1.50], [38.50, -0.60]], 'label': 'B103', 'out': [-1, 0]},
            {'line': [[27.40, 0.60], [28.90, 0.60]], 'label': 'B104', 'out': [0, -1]},
            {'line': [[35.50, -3.50], [35.50, -1.80]], 'label': 'B105', 'out': [1, 0]},
        ],
        '2F': [
            {'line': [[38.50, -27.40], [38.50, -26.50]], 'label': 'B201', 'out': [-1, 0]},
            {'line': [[38.50, -14.55], [38.50, -13.65]], 'label': 'B202', 'out': [-1, 0]},
            {'line': [[38.50, -1.50], [38.50, -0.60]], 'label': 'B203', 'out': [-1, 0]},
            {'line': [[31.80, 0.60], [33.20, 0.60]], 'label': 'B204', 'out': [0, -1]},
            {'line': [[27.50, 0.60], [28.90, 0.60]], 'label': 'B205', 'out': [0, -1]},
        ],
        '3F': [
            {'line': [[38.50, -22.65], [38.50, -21.75]], 'label': 'B301', 'out': [-1, 0]},
            {'line': [[38.50, -14.55], [38.50, -13.65]], 'label': 'B302', 'out': [-1, 0]},
            {'line': [[38.50, 3.42], [38.50, 4.32]], 'label': 'B303', 'out': [-1, 0]},
            {'line': [[31.80, 0.60], [33.20, 0.60]], 'label': 'B304', 'out': [0, -1]},
            {'line': [[27.50, 0.60], [28.90, 0.60]], 'label': 'B305', 'out': [0, -1]},
            {'line': [[35.50, -3.50], [35.50, -1.80]], 'label': 'B306', 'out': [1, 0]},
        ],
    },
    'spaces': {
        '1F': [
            {'num': 'B101', 'name': 'B101', 'type': 'classroom', 'anchor': to_world(42.8, -21.5)},
            {'num': 'B102', 'name': 'B102', 'type': 'classroom', 'anchor': to_world(42.8, -8.5)},
            {'num': 'B103', 'name': 'B103', 'type': 'classroom', 'anchor': to_world(42.8, 5.0)},
            {'num': 'B104', 'name': 'B104', 'type': 'classroom', 'anchor': to_world(31.5, 3.2)},
            {'num': 'B105', 'name': 'B105', 'type': 'classroom', 'anchor': to_world(31.0, -8.5)},
            {'name': '1F 梯廳', 'type': 'lobby', 'anchor': to_world(15.0, -0.7)},
        ],
        '2F': [
            {'num': 'B201', 'name': 'B201', 'type': 'classroom', 'anchor': to_world(42.8, -21.5)},
            {'num': 'B202', 'name': 'B202', 'type': 'classroom', 'anchor': to_world(42.8, -8.5)},
            {'num': 'B203', 'name': 'B203', 'type': 'classroom', 'anchor': to_world(42.8, 5.0)},
            {'num': 'B204', 'name': 'B204', 'type': 'classroom', 'anchor': to_world(33.2, 3.2)},
            {'num': 'B205', 'name': 'B205', 'type': 'classroom', 'anchor': to_world(28.8, 3.2)},
            {'name': '2F 梯廳', 'type': 'lobby', 'anchor': to_world(15.0, -0.7)},
        ],
        '3F': [
            {'num': 'B301', 'name': 'B301', 'type': 'classroom', 'anchor': to_world(42.8, -19.5)},
            {'num': 'B302', 'name': 'B302', 'type': 'classroom', 'anchor': to_world(42.8, -8.5)},
            {'num': 'B303', 'name': 'B303', 'type': 'classroom', 'anchor': to_world(42.8, 4.0)},
            {'num': 'B304', 'name': 'B304', 'type': 'classroom', 'anchor': to_world(33.2, 3.2)},
            {'num': 'B305', 'name': 'B305', 'type': 'classroom', 'anchor': to_world(28.8, 3.2)},
            {'num': 'B306', 'name': 'B306', 'type': 'classroom', 'anchor': to_world(31.0, -6.0)},
            {'name': '3F 梯廳', 'type': 'lobby', 'anchor': to_world(15.0, -0.7)},
        ],
    },
}


if __name__ == '__main__':
    build_one(BIO_A_CFG)
    build_one(BIO_B_CFG)

"""Compile Gauss (物理館) 1F–3F floor plans into a walkable interior and plan-driven facade.

Sources:
- buildings/gauss/walls.json (vector wall extraction from source/floor-{1,2,3}.pdf via scripts/extract-gauss-walls.py)
- buildings/gauss/plan.json (space labels, outlines, deck2F, stairCores, floorOffsets)
- buildings/zhili/building.json (shared drawing-frame transform)
Output: buildings/gauss/interior.json.

2026-11-29 audit fix:
- Replaced legacy room-boundary wall inference + midpoint door carving (which turned door-swing arcs into curved walls,
  sealed 2F 門廳 & flanking rooms, blocked 3F 甲梯, and clipped the S05 sign) with vector PDF walls from walls.json.
- Bridged exterior door-swing V-notches on 1F–3F outlines, added 1F recessed entrance porch slab (平台 +30CM),
  added door frames, corridor-facing plaques, and interior finish (tiles, off-white inner walls, T-bar ceiling).
"""
import json, math
from pathlib import Path
import numpy as np, cv2
from shapely.geometry import Polygon, box, Point, LineString
from shapely.ops import unary_union
from shapely import constrained_delaunay_triangles

root = Path(__file__).resolve().parents[1]
plan = json.loads((root / 'buildings/gauss/plan.json').read_text())
walls_vec_data = json.loads((root / 'buildings/gauss/walls.json').read_text())
geom = json.loads((root / 'buildings/gauss/building.json').read_text())['geometry']
T = json.loads((root / 'buildings/zhili/building.json').read_text())['geometry']['drawingFootprint']['transform']
CELL, FLOOR_H, SLAB = .05, geom.get('floorHeight', 3.6), .2
ALL_FLOORS = ['1', '2', '3', '4', '5', '6', '7']
ORDER = ['1', '2', '3']
LEVEL = {k: (int(k) - 1) * FLOOR_H for k in ALL_FLOORS}
LABEL = {k: k + 'F' for k in ALL_FLOORS}
plan_floors = {f['key']: f for f in plan['floors']}

# Bridge small V-shaped door-swing notches that the legacy raster outline traced along exterior doors.
OUTLINE_FIXES = {
    '1': [
        box(-58.85, 55.3, -57.9, 56.8),    # 1F west entrance V-notch
        box(-31.3, 63.1, -27.3, 64.15),    # 1F east main entrance (玄關) V-notch
        box(-15.1, 41.4, -14.4, 43.5),     # 1F 101 west exit V-notch
        box(-29.7, 48.4, -28.3, 49.7),     # 1F west court exit V-notch
        box(-1.6, 61.0, -0.7, 62.0),       # 1F east male toilet corner notch
    ],
    '2': [
        box(-31.2, 59.8, -27.3, 61.35),    # 2F 門廳 south exterior wall V-notch
        box(-29.7, 48.4, -28.3, 49.6),     # 2F deck exit #1 V-notch
        box(-50.3, 42.9, -48.9, 45.2),     # 2F deck exit #0 V-notch
        box(-6.0, 52.1, -3.1, 53.2),       # 2F east female toilet north V-notch
        box(-1.6, 60.8, -0.7, 61.9),       # 2F east male toilet corner notch
    ],
    '3': [
        box(-56.46, 30.4, -55.0, 32.1),    # 3F 甲梯 north-east 45-deg notch (was blocking 甲梯)
        box(-1.6, 60.8, -0.7, 61.9),       # 3F east male toilet corner notch
    ],
}

OUTLINE = {}
for k in ORDER:
    P = Polygon(plan_floors[k]['outline']).buffer(0)
    if k in OUTLINE_FIXES:
        P = unary_union([P, *OUTLINE_FIXES[k]]).buffer(0)
    OUTLINE[k] = P
OUTLINE.update({k: OUTLINE['3'] for k in ALL_FLOORS[3:]})
TOWER = OUTLINE['3']
DECK = Polygon(plan['deck2F']['ring']).buffer(0)
# 1F recessed entrance porch (平台 +30CM on floor-1.pdf): tiled slab covering the pocket between 玄關 and S05 sidewalk.
PORCH_1F = box(-33.6, 63.9, -25.1, 66.22)

FREE = {'classroom', 'office', 'library', 'hall', 'corridor', 'toilet', 'stair', 'service', 'unknown'}
OPEN_TO = {'corridor'}
WINDOWED = {'classroom', 'office', 'library', 'hall', 'service', 'unknown', 'corridor', 'toilet', 'stair'}
WALL_BAND = .22
STAIR = {'甲梯': {'entrance': 'x1', 'door': ('x1', .5, 1.3)}, '乙梯': {'entrance': 'y0', 'door': ('y0', .5, 1.3)},
         '丙梯': {'entrance': 'y0', 'door': ('y0', .5, 1.3)}, '丁梯': {'entrance': 'y1', 'door': ('y1', .5, 1.3)}}
TYPICAL = plan['stairCores']['rects']

off = plan['floorOffsets']['v']; MP = 0.0817 * 200 / 250
def dz(k, dx, dy):
    ox, oy = off[k]; return ((dx * 1.28 / 2 + ox - 1084.5) * MP - 6.17, (dy * 1.28 / 2 + oy - 611) * MP + 66.6)

# Exterior doors read from the drawings: (point, width, wall).
EXIT_POINTS = {'1': [(dz('1', 1119, 1058), 3.0, 'y'), (dz('1', 428, 872), 1.8, 'x'), (dz('1', 1130, 690), 1.6, 'y')],
               '2': [(dz('2', 588, 535), 1.6, 'x'), (dz('2', 1068, 632), 1.6, 'y')]}
def cast_exit(P, pt, width, wall):
    px, py = pt
    ray = LineString([(px - 40, py), (px + 40, py)]) if wall == 'x' else LineString([(px, py - 40), (px, py + 40)])
    hit = P.exterior.intersection(ray); pts = [hit] if hit.geom_type == 'Point' else list(getattr(hit, 'geoms', []))
    q = min(pts, key=lambda h: h.distance(Point(pt)))
    if wall == 'x': return [[round(q.x, 3), round(py - width / 2, 3)], [round(q.x, 3), round(py + width / 2, 3)]]
    return [[round(px - width / 2, 3), round(q.y, 3)], [round(px + width / 2, 3), round(q.y, 3)]]
MANUAL_EXITS = {k: [cast_exit(OUTLINE[k], p, w, wl) for p, w, wl in v] for k, v in EXIT_POINTS.items()}

allb = unary_union([*OUTLINE.values(), PORCH_1F]).bounds
ox, oy = allb[0] - 1, allb[1] - 1
W, H = int((allb[2] - allb[0] + 2) / CELL) + 1, int((allb[3] - allb[1] + 2) / CELL) + 1
xs_grid, ys_grid = np.arange(W)[None, :], np.arange(H)[:, None]
def to_px(p): return [int(round((p[0] - ox) / CELL)), int(round((p[1] - oy) / CELL))]
def mask_of(polys):
    m = np.zeros((H, W), np.uint8)
    cv2.fillPoly(m, [np.array([to_px(q) for q in p], np.int32) for p in polys if len(p) > 2], 1)
    return m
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
def near(m, r=.35): return cv2.distanceTransform((1 - m).astype(np.uint8), cv2.DIST_L2, 3) * CELL <= r
def ring_coords(P): return [[round(x, 3), round(y, 3)] for x, y in list(P.exterior.coords)[:-1]]

def stair_layout(rect, entrance):
    x0, y0, x1, y1 = rect; along_x = entrance in ('x0', 'x1')
    L = (x1 - x0) if along_x else (y1 - y0); Wd = (y1 - y0) if along_x else (x1 - x0)
    per = 11; h = FLOOR_H / (2 * per)
    land = max(.9, min(1.4, (L - per * .26) / 2)); run = (L - 2 * land) / per
    def r(a0, a1, b0, b1):
        if along_x:
            ax = (x0 + a0, x0 + a1) if entrance == 'x0' else (x1 - a1, x1 - a0); return [ax[0], y0 + b0, ax[1], y0 + b1]
        ay = (y0 + a0, y0 + a1) if entrance == 'y0' else (y1 - a1, y1 - a0); return [x0 + b0, ay[0], x0 + b1, ay[1]]
    treads = [{'rect': r(land + i * run, land + (i + 1) * run, 0, Wd / 2), 'height': round((i + 1) * h, 4), 'flight': 0} for i in range(per)]
    treads.append({'rect': r(L - land, L, 0, Wd), 'height': round(per * h, 4), 'flight': -1})
    treads += [{'rect': r(L - land - (i + 1) * run, L - land - i * run, Wd / 2, Wd), 'height': round((per + 1 + i) * h, 4), 'flight': 1} for i in range(per)]
    return treads, r(land, L, 0, Wd), run, land, r(land, L - land, Wd / 2 - .06, Wd / 2 + .06)

plans = {k: plan_floors[k if k in plan_floors else '3'] for k in ALL_FLOORS}

def floor_spaces(k, inner):
    out = []
    for s in plans[k]['spaces']:
        if s['type'] in ('planter', 'steps', 'drive', 'terrace') or not s['polys']: continue
        m = mask_of(s['polys']) & inner
        if m.sum() >= 30: out.append({**s, 'mask': m})
    allm = np.zeros((H, W), np.uint8)
    for s in out: allm |= s['mask']
    for s in out:
        r = 9 if s['type'] in OPEN_TO else 5
        closed = cv2.morphologyEx(s['mask'], cv2.MORPH_CLOSE, np.ones((r, r), np.uint8)) & inner
        s['mask'] = (closed & ~(allm & (1 - s['mask'])).astype(bool)).astype(np.uint8)
    return out

def window_plan(k, O, spaces, skip):
    """Windows along outline edges where a windowed room meets the facade (drawing metres)."""
    lab = np.zeros((H, W), np.int32)
    for i, s in enumerate(spaces, 1): lab[s['mask'] > 0] = i
    P = OUTLINE[k]; coords = list(P.exterior.coords); orient = 1 if P.exterior.is_ccw else -1
    wins = []
    for (ax, ay), (bx, by) in zip(coords, coords[1:]):
        L = math.hypot(bx - ax, by - ay)
        if L < 1.6: continue
        tx, ty = (bx - ax) / L, (by - ay) / L; nx, ny = ty * orient, -tx * orient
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
                if any(Polygon(e).buffer(.6).contains(Point(mid)) for e in skip): continue
                sill, head = (1.5, 2.3) if s['type'] == 'toilet' else (.9, 2.4)
                wins.append({'a': [round(v, 3) for v in a], 'b': [round(v, 3) for v in b], 'normal': [round(nx, 4), round(ny, 4)], 'sill': sill, 'head': head})
    return wins

floors_out, stairs_by_floor, facade = [], {}, {}
for k in ALL_FLOORS:
    Pk = OUTLINE[k]; O = poly_mask(Pk)
    er = max(1, int(round(WALL_BAND / CELL)))
    inner = cv2.erode(O, np.ones((2 * er + 1, 2 * er + 1), np.uint8)); band = O & (1 - inner)
    spaces = floor_spaces(k, inner)
    if k not in ORDER:
        facade[LABEL[k]] = window_plan(k, O, [s for s in spaces if s['type'] != 'void'], [])
        continue

    # Solid elevator shafts & void masks
    solid = np.zeros((H, W), np.uint8); void = np.zeros((H, W), np.uint8)
    for s in spaces:
        if s['type'] == 'elevator':
            ys, xs = np.nonzero(s['mask'])
            if len(ys): solid[ys.min():ys.max() + 1, xs.min():xs.max() + 1] = 1
        elif s['type'] == 'void':
            void |= s['mask']

    # Build walls directly from PDF vector extraction (walls.json) + exterior band + elevator shafts!
    vec_mask = np.zeros((H, W), np.uint8)
    for r in walls_vec_data[LABEL[k]]['walls']:
        a = to_px(r[:2]); b = to_px(r[2:])
        x0, x1 = max(0, min(a[0], b[0])), min(W - 1, max(a[0], b[0]))
        y0, y1 = max(0, min(a[1], b[1])), min(H - 1, max(a[1], b[1]))
        if x1 >= x0 and y1 >= y0:
            vec_mask[y0:y1 + 1, x0:x1 + 1] = 1
    walls = (vec_mask | band | solid) & O

    # Clean interior noise inside 101 auditorium & large rooms: drop tiny wall islands < 0.35 m2 not touching band/solid
    n, cl, st, _ = cv2.connectedComponentsWithStats(walls, 8)
    for i in range(1, n):
        area = st[i, cv2.CC_STAT_AREA] * CELL * CELL
        span = max(st[i, cv2.CC_STAT_WIDTH], st[i, cv2.CC_STAT_HEIGHT]) * CELL
        comp = cl == i
        if area < 0.35 and span < 1.0 and not (band & comp).any() and not (solid & comp).any():
            walls[comp] = 0

    # Clear double-door leaf lines inside 2F 門廳 south exterior wall (bridge left a clean straight wall)
    if k == '2':
        walls &= 1 - (rect_mask([-30.4, 59.5, -28.2, 61.0]) & (1 - band))
    # Preserve 1F structural corner column between 甲梯 and 110 (matches floor-1.pdf & stacked 2F/3F column)
    if k == '1':
        walls |= rect_mask([-56.25, 33.70, -55.125, 34.35]) & O

    # Stacked stair cores: identical rect on every floor, clean 0.2m wall, one corridor door, 1.2m clear approach.
    prev = stairs_by_floor.get(ORDER[ORDER.index(k) - 1], []) if k != ORDER[0] else []
    stairs = []
    if k != ORDER[-1]:
        for s in spaces:
            if s['type'] != 'stair' or s['name'] not in STAIR or any(q['id'] == s['name'] for q in stairs): continue
            rect = TYPICAL[s['name']]
            treads, hole, run, land, divider = stair_layout(rect, STAIR[s['name']]['entrance'])
            stairs.append({'id': s['name'], 'rect': rect, 'entrance': STAIR[s['name']]['entrance'], 'treads': treads, 'hole': hole, 'divider': divider, 'run': round(run, 3), 'landing': round(land, 3)})
    halls = {st['id']: st['rect'] for st in prev + stairs if st['id'] in STAIR}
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

    # Exterior entrances (drawing positions); clear door leaves and 1.4m inward approach.
    exits = []
    for (a0, a1) in MANUAL_EXITS.get(k, []):
        horiz = abs(a1[1] - a0[1]) < abs(a1[0] - a0[0]); p = [(a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2]
        r = [min(a0[0], a1[0]) - (0 if horiz else .45), min(a0[1], a1[1]) - (.45 if horiz else 0),
             max(a0[0], a1[0]) + (0 if horiz else .45), max(a0[1], a1[1]) + (.45 if horiz else 0)]
        sel = rect_mask(r) & (band | walls); probe = None
        ex, ey = a1[0] - a0[0], a1[1] - a0[1]; el = math.hypot(ex, ey); nx, ny = -ey / el, ex / el
        for sgn in (1, -1):
            q = [p[0] + sgn * nx * .8, p[1] + sgn * ny * .8]
            if not Pk.contains(Point(q)): probe = q; break
        exits.append({'manual': True, 'rect': rects(sel), 'line': [world(a0), world(a1)], 'outside': world(probe), 'inside': world([2 * p[0] - probe[0], 2 * p[1] - probe[1]])})
    for (a0, a1) in MANUAL_EXITS.get(k, []):
        ex, ey = a1[0] - a0[0], a1[1] - a0[1]; el = math.hypot(ex, ey); nx, ny = -ey / el, ex / el; mx, my = (a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2
        if Pk.contains(Point(mx - nx * .8, my - ny * .8)): nx, ny = -nx, -ny
        quad = Polygon([(a0[0] - ex / el * .15, a0[1] - ey / el * .15), (a1[0] + ex / el * .15, a1[1] + ey / el * .15),
                        (a1[0] + ex / el * .15 + nx * 1.4, a1[1] + ey / el * .15 + ny * 1.4), (a0[0] - ex / el * .15 + nx * 1.4, a0[1] - ey / el * .15 + ny * 1.4)])
        walls &= 1 - poly_mask(quad)

    walls_final = walls.copy()
    for e in exits:
        for r in e['rect']: walls_final &= 1 - rect_mask(r)

    # Ensure toilet entry doorways have >= 0.95 m clear passage (PDF toilet entries are narrow ~0.85-1.0 m)
    for sp in spaces:
        if sp['type'] != 'toilet': continue
        ys_t, xs_t = np.nonzero(sp['mask'])
        if not len(ys_t): continue
        tx0, tx1 = ox + xs_t.min() * CELL, ox + xs_t.max() * CELL
        ty0, ty1 = oy + ys_t.min() * CELL, oy + ys_t.max() * CELL
        # East male toilet (beside 丙梯, x > -4, y > 57): clear entry at north side y≈57.1..58.2
        if tx0 > -5 and ty0 > 56:
            walls_final &= 1 - (rect_mask([-3.4, 57.0, -2.1, 58.3]) & (1 - band) & (1 - solid))
        # East female toilet on 3F (x > -4, y < 56): clear entry at south side y≈54.5..55.6
        if k == '3' and tx0 > -5 and ty1 < 56.5:
            walls_final &= 1 - (rect_mask([-3.4, 54.4, -2.1, 55.6]) & (1 - band) & (1 - solid))
        # West female toilet (x < -54, y in 51..56): clear entry on east corridor side x≈-55.6..-54.4
        if tx1 < -53 and ty0 > 50 and ty1 < 57:
            walls_final &= 1 - (rect_mask([-55.8, 52.8, -54.5, 54.3]) & (1 - band) & (1 - solid))

    # Build space label map (dilated by 0.65m into non-wall areas so notched plan.json room polygons reach the wall)
    lab = np.zeros((H, W), np.int32)
    for i, sp in enumerate(spaces, 1):
        if sp['type'] in FREE: lab[sp['mask'] > 0] = i
    # Fill unlabeled interior pixels with nearest space id (14 steps * 0.05m = 0.70m) into non-wall interior
    lab_f = lab.copy()
    k3 = np.ones((3, 3), np.uint8)
    for _ in range(14):
        mx = cv2.dilate(lab_f.astype(np.float32), k3).astype(np.int32)
        fill = (lab_f == 0) & (mx > 0) & (walls_final == 0) & (inner > 0)
        if not fill.any(): break
        lab_f[fill] = mx[fill]
    lab = lab_f

    # Detect REAL doorway openings directly from walls_final:
    # A doorway is a clear 0.70..2.35 m gap between two collinear wall ends separating two different spaces.
    # Scan horizontal walls (rows) and vertical walls (cols) to find wall-to-wall gaps!
    found_doors = []
    # 1) Horizontal wall gaps (doorway along x, normal along y) — fast edge scan
    h_gap_mask = np.zeros((H, W), np.uint8)
    w_flank_h = cv2.dilate(walls_final, np.ones((9, 1), np.uint8))
    for y_i in range(2, H - 2):
        row = walls_final[y_i]
        rf = w_flank_h[y_i]
        tr = np.flatnonzero(rf[:-1] != rf[1:])
        for a, b in zip(tr, tr[1:]):
            if rf[a] and not rf[a + 1] and rf[b + 1]:
                s_x, e_x = a + 1, b
                gap_w = (e_x - s_x + 1) * CELL
                if 0.60 <= gap_w <= 2.65 and row[s_x:e_x + 1].sum() == 0 and (row[max(0, s_x - 8):s_x].sum() >= 2 or row[e_x + 1:min(W, e_x + 9)].sum() >= 2):
                    h_gap_mask[y_i, s_x:e_x + 1] = 1

    # 2) Vertical wall gaps (doorway along y, normal along x) — fast edge scan
    v_gap_mask = np.zeros((H, W), np.uint8)
    w_flank_v = cv2.dilate(walls_final, np.ones((1, 9), np.uint8))
    for x_i in range(2, W - 2):
        col = walls_final[:, x_i]
        cf = w_flank_v[:, x_i]
        tr = np.flatnonzero(cf[:-1] != cf[1:])
        for a, b in zip(tr, tr[1:]):
            if cf[a] and not cf[a + 1] and cf[b + 1]:
                s_y, e_y = a + 1, b
                gap_h = (e_y - s_y + 1) * CELL
                if 0.60 <= gap_h <= 2.65 and col[s_y:e_y + 1].sum() == 0 and (col[max(0, s_y - 8):s_y].sum() >= 2 or col[e_y + 1:min(H, e_y + 9)].sum() >= 2):
                    v_gap_mask[s_y:e_y + 1, x_i] = 1

    stair_boxes = [box(r[0] - .25, r[1] - .25, r[2] + .25, r[3] + .25) for r in halls.values()]
    exit_lines = [LineString(e['line']) for e in exits]

    def process_gap_mask(gmask, horiz):
        n_c, cl_c, st_c, _ = cv2.connectedComponentsWithStats(gmask, 8)
        for i in range(1, n_c):
            ys, xs = np.nonzero(cl_c == i)
            w_m = (xs.max() - xs.min() + 1) * CELL
            h_m = (ys.max() - ys.min() + 1) * CELL
            length = w_m if horiz else h_m
            thick = h_m if horiz else w_m
            if not (0.60 <= length <= 2.65 and 0.05 <= thick <= 0.75):
                continue
            cx = ox + (xs.min() + xs.max()) / 2 * CELL
            cy = oy + (ys.min() + ys.max()) / 2 * CELL
            # Skip if inside/at a stair core (stairs already have their own doors) or exterior exit
            if any(sb.contains(Point(cx, cy)) for sb in stair_boxes): continue
            if any(el.distance(Point(world([cx, cy]))) < 1.0 for el in exit_lines): continue
            # Sample spaces on both sides (0.7m away along normal)
            def sp_at(dx_m, dy_m):
                qx = min(W - 1, max(0, int(round((cx + dx_m - ox) / CELL))))
                qy = min(H - 1, max(0, int(round((cy + dy_m - oy) / CELL))))
                idx = int(lab[qy, qx])
                return spaces[idx - 1] if idx > 0 else None
            if horiz:
                s_neg, s_pos = sp_at(0, -.75), sp_at(0, .75)
                if not s_neg or not s_pos or s_neg is s_pos:
                    s_neg, s_pos = sp_at(0, -1.1), sp_at(0, 1.1)
            else:
                s_neg, s_pos = sp_at(-.75, 0), sp_at(.75, 0)
                if not s_neg or not s_pos or s_neg is s_pos:
                    s_neg, s_pos = sp_at(-1.1, 0), sp_at(1.1, 0)
            if not s_neg or not s_pos or s_neg is s_pos: continue
            if s_neg['type'] in ('elevator', 'stair') or s_pos['type'] in ('elevator', 'stair'): continue
            # Pick the room and the corridor/target side
            if s_pos['type'] in OPEN_TO and s_neg['type'] not in OPEN_TO:
                room, target, out_n = s_neg, 'corridor', ([0, 1] if horiz else [1, 0])
            elif s_neg['type'] in OPEN_TO and s_pos['type'] not in OPEN_TO:
                room, target, out_n = s_pos, 'corridor', ([0, -1] if horiz else [-1, 0])
            elif s_neg['type'] not in OPEN_TO and s_pos['type'] not in OPEN_TO:
                # Room-to-room door (e.g. 氦氣回收室 <-> 302/303)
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

    # Window openings cut through the outer band: sill below, head above, glass in between.
    exit_polys = [[[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]] for e in exits for r in e['rect']]
    wins = window_plan(k, O, [s for s in spaces if s['type'] != 'void'], exit_polys)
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

    floors_out.append({
        'key': k, 'label': LABEL[k], 'level': LEVEL[k], 'outline': ring_coords(Pk),
        'walls': rects(walls_final.astype(np.uint8)),
        'lintels': rects(lintel_mask.astype(np.uint8)),
        'sills': sills, 'heads': heads, 'windows': glass,
        'doors': door_list, 'exits': exits, 'stairs': stairs, 'voidMask': void,
        'spaces': [{'name': s['name'], 'num': s.get('num'), 'type': s['type'], 'anchor': world(s['anchor']) if s.get('anchor') else None} for s in spaces]
    })

def tris(P):
    return [[world(q) for q in list(t.exterior.coords)[:-1]]
            for g in ([P] if P.geom_type == 'Polygon' else list(P.geoms))
            for t in constrained_delaunay_triangles(g).geoms if t.area > 1e-6]

for i, fl in enumerate(floors_out):
    slab = OUTLINE[fl['key']]
    if fl['key'] == '1':
        slab = unary_union([slab, PORCH_1F]).buffer(0)
    if i > 0:
        for st in stairs_by_floor[ORDER[i - 1]]: slab = slab.difference(box(*st['hole']))
    vm = fl.pop('voidMask')
    if vm.any():
        cs, _ = cv2.findContours(vm, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        for c in cs:
            pts = [[ox + x * CELL, oy + y * CELL] for x, y in c.reshape(-1, 2)]
            if len(pts) > 2: slab = slab.difference(Polygon(pts).buffer(0))
    slab = slab.buffer(0); parts = [slab] if slab.geom_type == 'Polygon' else list(slab.geoms)
    fl['slab'] = [[ring_coords(p), *[[[round(x, 3), round(y, 3)] for x, y in h.coords][:-1] for h in p.interiors]] for p in parts if p.area > .5]
    fl['slabTriangles'] = [[world(q) for q in list(t.exterior.coords)[:-1]] for p in parts for t in constrained_delaunay_triangles(p).geoms if t.area > 1e-6]
    # T-bar ceiling triangles for interior finish (excludes stairwells going up from this floor and the 1F outdoor porch)
    ceil = OUTLINE[fl['key']]
    for st in fl['stairs']: ceil = ceil.difference(box(*st['hole']))
    fl['ceilingTriangles'] = tris(ceil.buffer(0))

top = OUTLINE[ORDER[-1]]
exposed = []
for a, b in zip(ORDER, ORDER[1:]):
    R = OUTLINE[a].difference(OUTLINE[b]).difference(DECK.buffer(.05)).buffer(0)
    if R.area > 1: exposed.append({'level': LEVEL[b], 'triangles': tris(R)})

out = {
    'version': 2, 'building': 444867692, 'key': 'gauss', 'signText': '高斯大樓',
    'floorHeight': FLOOR_H, 'slab': SLAB, 'transform': T,
    'finish': {'wall': '#ece6d6', 'skirting': '#2c2d30', 'skirtingHeight': .1, 'tile': .6, 'ceilingHeight': 3.05, 'ceilingPanel': .6},
    'outline': ring_coords(unary_union([*[OUTLINE[k] for k in ORDER], PORCH_1F])),
    'towerOutline': ring_coords(TOWER), 'exposedRoofs': exposed,
    'source': {
        'plan': 'buildings/gauss/plan.json', 'walls': 'buildings/gauss/walls.json',
        'basis': '物理館1F～3F向量PDF線稿抽牆（scripts/extract-gauss-walls.py）＋四座疊放梯間＋門框與走廊門牌＋室內裝修；4F～7F實心量體依3F圖面開窗。',
        'scope': '1F～3F可步行室內，4F～7F實心量體。'
    },
    'floors': floors_out, 'facade': facade, 'roofTriangles': tris(top),
    'roofLevel': LEVEL[ORDER[-1]] + FLOOR_H,
    'solidAbove': {'from': LEVEL[ORDER[-1]] + FLOOR_H, 'to': LEVEL[ALL_FLOORS[-1]] + FLOOR_H},
    'site': {'groundOutline': [world(q) for q in list(unary_union([OUTLINE['1'], PORCH_1F]).exterior.coords)[:-1]]}
}
(root / 'buildings/gauss/interior.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
print('Gauss interior:', ', '.join(f"{f['label']} walls {len(f['walls'])} doors {len(f['doors'])} windows {len(f['windows'])} exits {len(f['exits'])} stairs {len(f['stairs'])}" for f in floors_out), '| facade windows', {k: len(v) for k, v in facade.items()})

"""Site works of 圖資大樓 (user upload 2026-11-25): fan plaza, G/H and E stairs, car park, lawns, terrain cuts, building.json.

The rooms themselves come from scripts/build-library-rooms.py, which this script runs at its end. The heights here follow the live
terrain, so a rerun is not a fixed point of the committed data: only rerun it for a change outside the building.

Sources: buildings/library/source/floor-1F.pdf / floor-2F.pdf, read by scripts/library_drawing.py (frame, scale,
orthophoto placement) and scripts/extract-library-walls.py (wall pairs, door swings, columns).
User answers 2026-11-25:
  - drawing 1F = game B1 (level 0 here), drawing 2F = game 1F (+4.5 m); nothing above; 4.5 m storeys.
  - 2F (game 1F) is the entrance level from the west plaza 204, lower than S04: 202 = steps up to S04,
    201 = flower beds, 203 = platform with short steps down to 204, 204 = plaza deck over the half-open 125.
  - G/H stairs run from the 1F ground at the fan corners up to the S04 side (1F sheet: break line + dashed top).
  - The big arc through 204 is a thin ㄇ-shaped wall: both ends stand on the ground, the dashed middle is a beam
    over an opening people walk through.
  - 2F voids (central rectangle, 216, atrium halves) open to 1F; pool 128 has water; 129 is outdoor paving.
  - E/F stairs as drawn, parking only painted, room numbers only (no names), empty rooms, doors open.
Output: the 'g': 'site' entries of buildings/library/interior.json (world coordinates; heights relative to data.base = B1 floor).
"""
import json, math, subprocess, sys
from pathlib import Path
import numpy as np
from shapely.geometry import Polygon, MultiPolygon, Point, LineString, box
from shapely.ops import unary_union
from shapely import affinity
from shapely import constrained_delaunay_triangles

sys.path.insert(0, str(Path(__file__).resolve().parent))
import library_drawing as LD

root = LD.ROOT
B = root / 'buildings/library'
H = 4.5                     # storey height (user: default 4.5 m)
SLAB = .3

# ------------------------------------------------------------------ frame of the outdoor works (drawing metres)
FAN_C = (46.9, 86.75)
# 1F: everything east of the 1F glass arc between the north block and the wing is outdoor 129.
EAST_OUT_1F = Polygon([(74.2, 80.81), (95, 80.81), (95, 107.4), (81.5, 105.6), (73.31, 102.6), (70.3, 101.8), (73.0, 99.2), (75.0, 96.3),
                       (76.2, 93.0), (76.7, 90.0), (76.6, 87.0), (75.6, 83.5)])

# ------------------------------------------------------------------ helpers
def parts(g): return [] if g.is_empty else [g] if g.geom_type == 'Polygon' else [p for p in getattr(g, 'geoms', []) if p.geom_type == 'Polygon']
W = LD.to_world
def wring(p): return [W(q) for q in list(p.exterior.coords)[:-1]]
def wpoly(p): return [wring(p)] + [[W(q) for q in list(h.coords)[:-1]] for h in p.interiors]
def tris(g):
    out = []
    for p in parts(g):
        for t in constrained_delaunay_triangles(p).geoms:
            if t.area > 1e-5: out += [c for q in list(t.exterior.coords)[:3] for c in W(q)]
    return [round(v, 3) for v in out]

prisms, walks, glass, leaves = [], [], [], []
def prism(g, y0, y1, m, block=True):
    for p in parts(g.buffer(0) if not g.is_valid else g):
        if p.area < 1e-3 or y1 - y0 < 1e-3: continue
        prisms.append({'p': wpoly(p.simplify(.005)), 'y0': round(y0, 3), 'y1': round(y1, 3), 'm': m, 'b': 1 if block else 0})
def walk(g, y, m, render=True, kind=''):
    t = tris(g)
    if t: walks.append({'t': t, 'y': round(y, 4), 'm': m if render else None, 'k': kind})

# ------------------------------------------------------------------ enclosures the site was fitted to (frozen 2026-11-25 outlines)
data = json.loads((B / 'interior.json').read_text())
def _drawing(w):
    c, s = math.cos(LD.THETA), math.sin(LD.THETA); x, z = w[0] - LD.T[0], w[1] - LD.T[1]; return (c * x + s * z, -s * x + c * z)
E1, E2 = (Polygon([_drawing(q) for q in data['site']['enclosure'][k]]).buffer(0) for k in ('1F', '2F'))

# ------------------------------------------------------------------ fan plaza (2F level) and outdoor works
# Heights: the S04 sidewalk beside the fan's outer edge fixes the plaza; B1 = sidewalk - (4.5 + 0.3 + ~1.0 of 202 steps).
_q = {'walk': {'s04': W((7.4, 86.8)), 's04n': W((8.6, 80.0)), 's04s': W((8.6, 93.5))}, 'raw': {'anchor': W(E1.centroid.coords[0])}}
SH = json.loads(subprocess.run(['node', str(root / 'scripts/library-heights.mjs'), json.dumps(_q)], capture_output=True, text=True, check=True).stdout)
SIDEWALK = round((SH['s04'] + SH['s04n'] + SH['s04s']) / 3, 3)
BASE = round(SIDEWALK - H - 1.3, 2)
top_rel = SIDEWALK - BASE                         # S04 sidewalk relative to B1
L203 = H + .3
fanC = Point(FAN_C)
def annulus(r0, r1): return fanC.buffer(r1, 128).difference(fanC.buffer(r0, 128))
def half(a, b, keep):      # half-plane on the side of line a->b that contains point keep
    a, b = np.array(a), np.array(b); d = b - a; n = np.array([-d[1], d[0]]); n /= np.linalg.norm(n)
    if (np.array(keep) - a) @ n < 0: n = -n
    P = [a - d * 10, b + d * 10]; return Polygon([P[0], P[1], P[1] + n * 200, P[0] + n * 200])
H_IN = ((26.76, 73.14), (15.95, 64.93)); H_OUT = ((24.09, 73.58), (14.76, 66.50))     # H stair sides
G_IN = ((21.01, 91.50), (9.86, 95.06)); G_OUT = ((23.65, 92.94), (10.51, 97.13))      # G stair sides
fan = annulus(25.6, 37.35).intersection(half(*H_OUT, (15, 82))).intersection(half(*G_IN, (15, 82)))
D1 = ((13.40, 69.93), (18.37, 72.56)); D2 = ((12.07, 73.21), (20.59, 76.64)); D4 = ((18.73, 87.45), (9.55, 87.83)); D5 = ((15.26, 90.37), (9.69, 91.16))
outer = annulus(28.6, 37.35).intersection(fan)
s202n = outer.intersection(half(*D1, (16, 75))).intersection(half(*D2, (16, 72)))
s202s = outer.intersection(half(*D4, (13, 89))).intersection(half(*D5, (13, 88)))
beds = outer.difference(s202n).difference(s202s)
wide = annulus(26.0, 37.35).intersection(fan)
gap202 = unary_union([wide.intersection(half(*D1, (16, 75))).intersection(half(*D2, (16, 72))), wide.intersection(half(*D4, (13, 89))).intersection(half(*D5, (13, 88)))])
pebble = annulus(27.95, 28.6).intersection(fan).difference(gap202.buffer(.1))
EDGE204 = [(23.5, 74.3), (21.3, 78.9), (20.7, 82.2), (20.15, 85.5), (20.6, 90.6)]
deck = Polygon(EDGE204 + [(34.3, 97.8), (37.0, 89.8), (38.69, 80.6), (38.69, 72.4)]).buffer(0)
deck = deck.intersection(half((38.70, 72.56), (23.87, 74.20), (30, 85))).intersection(half((20.80, 91.57), (34.18, 98.04), (30, 85)))
p203 = annulus(25.6, 28.6).intersection(fan).difference(pebble).difference(deck)   # from the 204 edge (drain line) to the pebble planter
fan = fan.difference(deck)
grate = LineString(EDGE204).buffer(.18, cap_style=2).intersection(deck.buffer(.2))
# 125 (half-open, B1 level) under the deck; the deck rests on the drawn columns and on the 203 structure
walk(deck, 0.0, 'paving', kind='plaza-b1')
prism(deck, H - .45, H, 'ceiling', False)
walk(deck, H, 'paving', kind='plaza-204')
prism(grate, H - .02, H + .005, 'steel', False)
nparapet = LineString([(38.70, 72.2), (23.9, 73.82)]).buffer(.18, cap_style=2)
sparapet = LineString([(20.9, 91.2), (34.3, 97.7)]).buffer(.18, cap_style=2)
for pp in (nparapet, sparapet): prism(pp, H - .6, H + 1.1, 'outer')
# 203 platform (two short risers up from 204), pebble planter, 202 steps up to S04, 201 beds
prism(p203, -.5, L203, 'trim'); walk(p203, L203, 'paving', kind='203')
walk(p203.intersection(LineString(EDGE204).buffer(.45)), H + .15, None, render=False, kind='203-step')
prism(p203.intersection(LineString(EDGE204).buffer(.45)).difference(deck), H - .3, H + .15, 'trim')
prism(pebble, -.5, L203 + .35, 'planter'); walk(pebble, L203 + .3, 'pebble', kind='pebble')
radii = [28.6, 30.35, 32.1, 33.85, 35.6, 37.35]; nst = len(radii) - 1; rise = (top_rel - L203) / nst
for k in range(nst):
    r0, r1 = radii[k], radii[k + 1]
    for st_ in (s202n, s202s):
        ring = annulus(r0, r1).intersection(st_)
        hk = L203 + rise * (k + 1)
        prism(ring, -.5, hk, 'tread'); walk(ring, hk, None, render=False, kind='202')
# 201 beds step with the 202 flights beside them: each radial band is a raised planter 0.45 m above that step.
for k in range(nst):
    r0, r1 = radii[k], radii[k + 1]
    band = annulus(r0, r1).intersection(beds)
    if band.is_empty: continue
    hk = L203 + rise * (k + 1) + .45
    prism(band, -.5, hk, 'planter'); walk(band.buffer(-.15), hk + .005, 'soil', kind='bed')
# Walk between the fan's top edge and the S04 sidewalk (orthophoto: curved paved strip), at sidewalk height;
# the G/H stair heads land on it.
H_N = ((26.76, 73.14), (15.95, 64.93)); G_S = ((23.65, 92.94), (10.51, 97.13))
approach = annulus(37.35, 41.4).intersection(half(*H_N, (15, 82)).buffer(1.2)).intersection(half(*G_S, (15, 82)).buffer(1.2))
# The site outline / terrain cuts use the raw approach buffered by 0.05 m (see `ground`); pave that rim too so the
# S04 kerb-side tiles meet the approach with no see-through slit (2026-12-04, facilities/library-junction).
approach_raw = approach
approach = approach.buffer(.05, join_style=2).difference(fanC.buffer(37.35, 128))
# Sloped: the inner edge meets the fan top, the outer edge the live S04 roadside walking height.
_at = tris(approach); _pts = {f'p{i}': [_at[2 * i], _at[2 * i + 1]] for i in range(len(_at) // 2)}
# outer rim at the kerb-side tile top (road + 0.185), not the lower ground walking height, so the tiles meet it flush
_hw = json.loads(subprocess.run(['node', str(root / 'scripts/library-heights.mjs'), json.dumps({'sidewalk': _pts})], capture_output=True, text=True, check=True).stdout)
def _inv(w):   # world -> drawing
    c, s = math.cos(LD.THETA), math.sin(LD.THETA); x, z = w[0] - LD.T[0], w[1] - LD.T[1]; return (c * x + s * z, -s * x + c * z)
_yv = []
for i in range(len(_at) // 2):
    d = _inv(_pts[f'p{i}']); r = math.dist(d, FAN_C); k = min(1, max(0, (r - 37.35) / 4.05))   # linear across the whole 4.05 m approach width
    _yv.append(round(top_rel * (1 - k) + (_hw[f'p{i}'] - BASE) * k, 3))
walks.append({'t': _at, 'y': round(top_rel, 4), 'yv': _yv, 'm': 'paving', 'k': 'approach'})
def approach_height(w):
    best = None
    for i in range(0, len(_at) // 2, 3):
        (ax, az), (bx, bz), (cx, cz) = [(_at[2 * (i + j)], _at[2 * (i + j) + 1]) for j in range(3)]
        dd = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz)
        if abs(dd) < 1e-12: continue
        l1 = ((bz - cz) * (w[0] - cx) + (cx - bx) * (w[1] - cz)) / dd; l2 = ((cz - az) * (w[0] - cx) + (ax - cx) * (w[1] - cz)) / dd; l3 = 1 - l1 - l2
        if min(l1, l2, l3) >= -1e-6: return _yv[i] * l1 + _yv[i + 1] * l2 + _yv[i + 2] * l3
        e = -min(l1, l2, l3)
        if best is None or e < best[0]: best = (e, _yv[i] * l1 + _yv[i + 1] * l2 + _yv[i + 2] * l3)
    return best[1]
prism(approach, -.5, min(_yv) - .02, 'trim')
# Sloped masonry skirt around the approach perimeter so no hollow gap shows under the high (north) side.
skirts = []
for p in parts(approach):
    rc = [W(q) for q in list(p.exterior.coords)[:-1]]
    for i in range(len(rc)):
        a, b = rc[i], rc[(i + 1) % len(rc)]
        ya, yb = round(approach_height(a), 3), round(approach_height(b), 3)
        skirts.append({'a': a, 'b': b, 'y0': -.5, 'ya': ya, 'yb': yb, 'm': 'trim'})
# retaining face under 203 toward 125 and the colonnade drawn on 1F (123)
prism(LineString(EDGE204).buffer(.25, cap_style=2).difference(deck), -.3, H, 'outer')

# G / H stairs: from the B1 ground at the fan corner up to the S04 side (landings where the drawing breaks)
def straight_stair(inner_line, outer_line, name, rises):
    (a0, a1), (b0, b1) = inner_line, outer_line
    a0, a1, b0, b1 = map(np.array, (a0, a1, b0, b1))
    L = np.linalg.norm(a1 - a0); u = (a1 - a0) / L
    n = rises
    end = (a1 + b1) / 2 + u * .3; wv = W(tuple(end))
    top = approach_height(wv)                        # land exactly on the sloped approach walk at the stair head
    for i in range(n):
        t0, t1 = i / n, (i + 1) / n
        q = Polygon([a0 + (a1 - a0) * t0, a0 + (a1 - a0) * t1, b0 + (b1 - b0) * t1, b0 + (b1 - b0) * t0])
        h = top * (i + 1) / n
        prism(q, -.5, h, 'tread'); walk(q, h, None, render=False, kind='stair-' + name)
    # head landing: from the last tread out onto the approach walk (no gap at the stair head)
    land = Polygon([a1 - u * .05, b1 - u * .05, b1 + u * 1.8, a1 + u * 1.8])
    prism(land, -.5, top, 'tread'); walk(land, top, None, render=False, kind='stair-' + name)
    # inner and outer stepped side walls (1.0 m parapet) + outer head-landing guard against the ~2 m terrain drop
    for i in range(n):
        t0, t1 = i / n, (i + 1) / n
        hi = top * (i + 1) / n + 1.0
        for p0, p1 in ((a0, a1), (b0, b1)):
            seg = LineString([p0 + (p1 - p0) * t0, p0 + (p1 - p0) * t1]).buffer(.12, cap_style=2)
            prism(seg, -.5, hi, 'outer')
    prism(LineString([b1, b1 + u * 1.8]).buffer(.12, cap_style=2), -.5, top + 1.0, 'outer')
    return top
# H: inner side line first point is the corner by the deck; G likewise
straight_stair(((24.09, 73.58), (14.76, 66.50)), ((26.76, 73.14), (15.95, 64.93)), 'H', 30)
straight_stair(((21.01, 91.50), (9.86, 95.06)), ((23.65, 92.94), (10.51, 97.13)), 'G', 29)

# ㄇ-shaped thin wall: two legs on the ground, beam over the plaza (dashed middle on the sheet)
MC, MR0, MR1 = (-11.2277, 76.74), 46.23, 46.55
def arcband(a0, a1):
    t = np.radians(np.linspace(a0, a1, 40))
    o = [(MC[0] + MR1 * math.cos(x), MC[1] + MR1 * math.sin(x)) for x in t]
    i = [(MC[0] + MR0 * math.cos(x), MC[1] + MR0 * math.sin(x)) for x in t[::-1]]
    return Polygon(o + i)
TOPW = 2 * H + .6
# 2026-12-19 user: the north leg stood on the 204 deck (-3.4..8.6 deg, all of it on the deck) and blocked the platform.
# Drawing: 2F solid -22.2..-0.2 / 35.5..41.7, dashed between; on the 1F (= game B1) sheet the arc reaches the ground
# only to -5.6 deg, where 204 begins. So that leg stands on the B1 ground beside the building (-22.2..-5.6, clear of the
# deck) and the beam spans the whole deck from there.
prism(arcband(-22.2, -5.6).difference(deck.buffer(.05)), -1.0, TOPW, 'portal')
prism(arcband(35.2, 41.65), -1.0, TOPW, 'portal')
prism(arcband(-5.6, 35.2), H + 3.2, TOPW, 'portal')

# E stair (north, along the wall); the F stair is part of build-library-rooms.py
def flight(x0, x1, ya, yb, h0, h1, n, axis='y', name='F'):
    for i in range(n):
        if axis == 'y': q = box(x0, ya + (yb - ya) * i / n, x1, ya + (yb - ya) * (i + 1) / n)
        else: q = box(ya + (yb - ya) * i / n, x0, ya + (yb - ya) * (i + 1) / n, x1)
        q = Polygon(q.exterior.coords)
        h = h0 + (h1 - h0) * (i + 1) / n
        prism(q, min(h0, h1) - .5, h, 'tread', False); walk(q, h, None, render=False, kind='stair-' + name)
flight(45.8, 47.8, 41.9, 52.3, 0.0, H, 26, axis='x', name='E')         # E梯 along the north wall (rises east to H)
flight(45.8, 47.8, 52.3, 53.7, H, H, 1, axis='x', name='E')            # E梯 top landing
prism(box(41.5, 45.6, 53.9, 45.8), 0, H + 1.0, 'outer')                # E梯 north parapet
prism(box(53.7, 45.6, 53.9, 47.9), 0, H + 1.0, 'outer')                # E梯 east end guard (prevents mid-air drop)


# Paved walk round the B1 facades (drawing: dashed perimeter path), full north parking lot (NLSC 2023 PHOTO2),
# sloped NW entrance/exit driveway to S11 (218881799/399830914), and the curved east footpath.
# 2026-12-06 user review against PHOTO2 z20: the lot's north stall row sits on the lit strip y 25.3-30.8 (x 48.5-90)
# and the lot reaches x 90 on the east; the east arc is a pedestrian path (user: 人行步道, ~2 m, palms on its inner
# side) from the lot's NE corner to the paving outside the B1 glass arc (129), not a service driveway.
PARK = unary_union([box(40.0, 28.2, 90.0, 47.85), box(48.5, 25.3, 90.0, 28.3)]).difference(box(41.4, 45.5, 54.1, 47.95))
# 2026-12-08 user: the lot's NW corner ran into the S11 sidewalk. All stalls west of the driveway turn crosswise (long
# axis east-west, entered from the north-south driveway lane) with their east ends on the driveway's west edge (x 55.2
# where it meets the lot), and the whole west side of the lot steps back to 0.4 m behind their west ends (follow-up:
# 西側全部改成橫向). A paved walk north of the E stair parapet keeps the E stair foot joined to the lot.
NW_STALL_E = 55.2; NW_STALL_W = NW_STALL_E - 5.5; NW_STALL_N = 26.9; NW_STALLS = 6
PARK = PARK.difference(box(39.0, 24.0, NW_STALL_W - .4, 48.0))
E_STAIR_WALK = box(40.2, 43.8, NW_STALL_W - .35, 45.8)
EAST_PATH_LINE = LineString([
    (89.0, 40.8), (91.6, 43.4), (94.6, 47.4), (96.6, 52.0), (97.8, 58.0), (97.4, 63.5), (95.8, 69.0), (93.0, 74.5),
    (89.0, 79.5), (85.5, 84.0), (84.0, 86.5)
])
EAST_PATH = EAST_PATH_LINE.buffer(1.0, cap_style=1, join_style=1).difference(E1.buffer(.2)).difference(box(85.9, 56.6, 88.4, 71.0)).difference(PARK)

# NW entrance/exit driveway connecting S11 road edge (draw ~(55.8, 7.2), world ~(39, -136))
# smoothly up to north parking lot edge (draw ~(58.5, 28.2), BASE+0.012).
NW_END = 25.4
NW_START = 5.0   # 2026-12-06: mouth starts on the widened S10/S11 apron (was 7.2, which left a lawn sliver beside the taper)
NW_X0 = 55.8 - (58.1 - 55.8) * 2.2 / 18.2   # same centre line, extended back to NW_START
nw_mouth_w = W((NW_X0, NW_START))
nw_road_h = json.loads(subprocess.check_output([
    'node', '--input-type=module', '-e',
    f"import fs from 'node:fs';import{{createRoadNetwork}}from'./roads.js';import{{createTerrain}}from'./terrain.js';"
    f"const c=JSON.parse(fs.readFileSync('data/campus.json')),t=createTerrain(JSON.parse(fs.readFileSync('data/elevation.json')),[...c.places,...c.buildings,...c.water,...c.courts],{{levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection}});"
    f"const n=createRoadNetwork(c.roads,t.rawHeight,JSON.parse(fs.readFileSync('data/road-tags.json')),{{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets,sharedGradeGrid:true}});"
    f"process.stdout.write(JSON.stringify(n.surfaceHeight({nw_mouth_w[0]},{nw_mouth_w[1]})+.035));"
], cwd=root))
nw_rel_start = round(nw_road_h - BASE, 4)
nw_rel_end = 0.012
def nw_rel_at(dy):
    t = max(0.0, min(1.0, (dy - NW_START) / (NW_END - NW_START)))
    return nw_rel_start + (nw_rel_end - nw_rel_start) * (t * t * (3.0 - 2.0 * t))

nw_steps = 12   # the driveway now ends on the lot's north stall-row strip (NW_END)
nw_polys = []
for k in range(nw_steps):
    t0, t1 = k / nw_steps, (k + 1) / nw_steps
    y0 = NW_START + (NW_END - NW_START) * t0
    y1 = NW_START + (NW_END - NW_START) * t1
    cx0 = NW_X0 + (58.1 - NW_X0) * t0
    cx1 = NW_X0 + (58.1 - NW_X0) * t1
    hw0 = 3.8 + 1.4 * max(0.0, 1.0 - t0 * 2.5) ** 2
    hw1 = 3.8 + 1.4 * max(0.0, 1.0 - t1 * 2.5) ** 2
    # 2026-12-07: the west edge steps in 0.9 m past the mouth (6.7 m two-way drive) so the lawn can fall to the
    # S11 sidewalk, which runs 0.5 m lower and only 0.25 m away, at no more than about 1:2
    wl0 = hw0 - .9 * max(0.0, min(1.0, (y0 - 8.0) / 3.0)); wl1 = hw1 - .9 * max(0.0, min(1.0, (y1 - 8.0) / 3.0))
    strip = Polygon([(cx0 - wl0, y0), (cx0 + hw0, y0), (cx1 + hw1, y1), (cx1 - wl1, y1)])
    nw_polys.append(strip)
NW_RAW = unary_union(nw_polys).buffer(0)

# 2026-12-07 user: tidy where the driveway meets the road. The mouth gets R3 m kerb returns flaring into the
# S10/S11 apron, the driveway is surfaced like the road (no colour change at the kerb; it stops 0.3 m inside the
# carriageway instead of painting over it) and its heights ease into the shared road surface within 4 m of the kerb.
# Its sides become lawn slopes (at most 1:2) down to the graded terrain, ending before any sidewalk tile, instead of
# grey retaining walls standing up to 1.3 m out of the lawn.
_mpt = (root / 'data/motor-pavement-plan.js').read_text()
_mp = json.loads(_mpt[_mpt.index('motorPavementPlan=') + len('motorPavementPlan='):].strip().rstrip(';'))
_near = lambda r: min(x for x, z in r) < 64 and max(x for x, z in r) > 18 and min(z for x, z in r) < -116 and max(z for x, z in r) > -152   # bbox overlap: long regions have few vertices
_road = [Polygon([_inv(q) for q in reg[0]], [[_inv(q) for q in h] for h in reg[1:]]).buffer(0) for reg in _mp['regions'] if _near(reg[0])]
_road += [Polygon([_inv(q) for q in f['ring']]).buffer(0) for f in json.loads((root / 'data/campus.json').read_text())['junctionFillets'] if _near(f['ring'])]
ROAD_D = unary_union(_road).buffer(0)
_zone = box(NW_X0 - 14, NW_START - 8, NW_X0 + 14, NW_START + 10)
_closed = unary_union([NW_RAW, ROAD_D]).buffer(3.0, 32).buffer(-3.0, 32)
_ret = [q for q in parts(_closed.intersection(_zone).difference(ROAD_D).difference(NW_RAW))
        if .05 < q.area < 25 and q.distance(NW_RAW) < .02 and q.distance(ROAD_D) < .02]
NW_DRIVE = unary_union([NW_RAW, *_ret]).buffer(0)
NW_PAVE = NW_DRIVE.difference(ROAD_D.buffer(-.3))
_nwt = tris(NW_PAVE)
_nwp = [_inv((_nwt[2 * i], _nwt[2 * i + 1])) for i in range(len(_nwt) // 2)]
from shapely.ops import nearest_points
_kerb = lambda d: (lambda q: W((q.x, q.y)))(nearest_points(ROAD_D, Point(d))[0])   # road height where the drive meets it
_rq = {f'v{i}': _kerb(d) for i, d in enumerate(_nwp)}
_rh = json.loads(subprocess.run(['node', str(root / 'scripts/library-heights.mjs'), json.dumps({'road': _rq})], capture_output=True, text=True, check=True).stdout)
# 2026-12-27: S11's junction is back on its real height (facilities/qingxin-road), so the drive now goes DOWN 3.4 m to the lot:
# one even grade from the kerb to the lot edge, rounded over 12 % of the way at each end (never the steeper S-curve).
def nw_height(d, road_rel):
    near, far = ROAD_D.distance(Point(d)), max(0.0, NW_END - d[1]); t = near / (near + far or 1); a = .12
    t = t * t / (2 * a) if t < a else 1 - a - (1 - t) ** 2 / (2 * a) if t > 1 - a else t - a / 2
    return road_rel + (nw_rel_end - road_rel) * min(1.0, t / (1 - a))
_nwyv = [round(nw_height(d, _rh[f'v{i}'] + .04 - BASE), 4) for i, d in enumerate(_nwp)]
walks.append({'t': _nwt, 'y': round((nw_rel_start + nw_rel_end) / 2, 4), 'yv': _nwyv, 'm': 'road', 'k': 'parking-driveway'})

# Side slopes: walk the driveway outline every 0.5 m (off the carriageway and the lot end edge), find the nearest offset
# where a 1:2 lawn slope meets the graded terrain, and stop before sidewalk tiles.
_ring = LineString(NW_DRIVE.exterior.coords)
_corners = {round(_ring.project(Point(c)), 4) for c in NW_DRIVE.exterior.coords[:-1] if c[1] > NW_END - .05}
_dists = sorted({round(i * .5, 4) for i in range(int(_ring.length / .5))} | _corners)
_samples = []
for dd in _dists:
    P = _ring.interpolate(dd); Pa = _ring.interpolate(dd - .2); Pb = _ring.interpolate(dd + .2)
    tx, ty = Pb.x - Pa.x, Pb.y - Pa.y; l = math.hypot(tx, ty) or 1; nx, ny = ty / l, -tx / l
    if NW_DRIVE.contains(Point(P.x + nx * .3, P.y + ny * .3)): nx, ny = -nx, -ny
    # skip the part over the road and the lot end edge, but keep the two end corners: their slope (diagonal, tucked
    # under the lot) closes the last half metre to the lot rim
    if ROAD_D.distance(P) < .05 or (P.y > NW_END - .05 and dd not in _corners): continue
    _samples.append(((P.x, P.y), (nx, ny)))
_OFF = [.25 * j for j in range(1, 21)]
def lawn_slopes(samples, inner_height, blocked, kerb_query=None, smooth=0, closed=False, flush=False):
    """Lawn slopes (at most about 1:2) from a paved edge down/up to the graded terrain.
    samples: [(point, outward unit normal)] along the edge in order; inner_height(i, point) gives the edge height
    (relative to BASE); blocked(i, q) stops the search outward. A sidewalk tile or roadside planter met on the way
    (or just beyond) ends the lawn on its top edge, so its cut side never shows. Returns (tris, yv, polys, profile)."""
    offs = _OFF + [_OFF[-1] + .25]   # one sample past the last offset: the overhang's terrain gradient
    gq = {f's{i}_{j}': W((p[0] + n[0] * o, p[1] + n[1] * o)) for i, (p, n) in enumerate(samples) for j, o in enumerate(offs)}
    gh = json.loads(subprocess.run(['node', str(root / 'scripts/library-heights.mjs'), '-'], input=json.dumps({
        'ground': gq, 'road': kerb_query or {}}), capture_output=True, text=True, check=True).stdout)
    prof = []
    for i, (p, n) in enumerate(samples):
        hin = inner_height(i, p, gh)
        best = None; gentlest = None
        for j, o in enumerate(_OFF):
            g, tile, top = gh[f's{i}_{j}']
            q = (p[0] + n[0] * o, p[1] + n[1] * o)
            if blocked(i, p, q): break
            if tile:
                best = (max(o - .125, .1), top - BASE, True, None); break
            # terrain just beyond the end: the lawn's 0.15 m overhang follows the terrain's own gradient there
            gn = gh[f's{i}_{j + 1}'][0] - BASE if not gh[f's{i}_{j + 1}'][1] else g - BASE
            best = (o, g - BASE, False, gn, j)
            # where the hillside itself falls faster than 1:2 the lawn never catches it: keep the gentlest meeting point
            if gentlest is None or abs(hin - (g - BASE)) / o < gentlest[0] - 1e-6: gentlest = (abs(hin - (g - BASE)) / o, best)
            if abs(hin - (g - BASE)) <= o * .5:
                for jj in range(j + 1, min(j + 5, len(_OFF))):
                    if gh[f's{i}_{jj}'][1]: best = (_OFF[jj] - .125, gh[f's{i}_{jj}'][2] - BASE, True, None); break
                break
        else:
            if gentlest: best = gentlest[1]
        prof.append((p, n, hin, best))
    if smooth:   # even out the lawn width along the edge (noisy widths read as streaks); heights re-read at the new offset
        sm = []
        for k, (p, n, hin, b) in enumerate(prof):
            if b is None or b[2]: sm.append(b); continue
            near = [prof[m][3][4] for m in range(max(0, k - smooth), min(len(prof), k + smooth + 1))
                    if prof[m][3] is not None and not prof[m][3][2] and math.dist(prof[m][0], p) <= .55 * smooth + .05]
            j = int(round(sum(near) / len(near)))
            g = gh[f's{k}_{j}'][0] - BASE; gn = gh[f's{k}_{j + 1}'][0] - BASE if not gh[f's{k}_{j + 1}'][1] else g
            sm.append(b if gh[f's{k}_{j}'][1] else (_OFF[j], g, False, gn, j))
        prof = [(p, n, h, b) for (p, n, h, _), b in zip(prof, sm)]
    tris_, yv, polys = [], [], []
    for (p0, n0, h0, b0), (p1, n1, h1, b1) in zip(prof, prof[1:] + (prof[:1] if closed else [])):
        if math.dist(p0, p1) > .8 or b0 is None or b1 is None: continue
        # flush edges get a short lawn band too (flush=True): it covers the terrain-cut rim, which otherwise opens a sky slit
        if abs(h0 - b0[1]) < .03 and abs(h1 - b1[1]) < .03 and not flush: continue
        # the lawn runs past the terrain-cut rim along the terrain's gradient, so no slit shows at the cut edge
        # (onto a tile / planter edge the overhang stays 1 cm under its top instead)
        ov = [.15 if b[2] else .3 for b in (b0, b1)]   # tiles: 0.15 m just under their top; terrain: 0.3 m along its gradient
        q0, q1 = [(p[0] + n[0] * (b[0] + o), p[1] + n[1] * (b[0] + o)) for p, n, b, o in ((p0, n0, b0, ov[0]), (p1, n1, b1, ov[1]))]
        g0, g1 = [b[1] - .01 if b[2] else b[1] + (b[3] - b[1]) * o / .25 for b, o in ((b0, ov[0]), (b1, ov[1]))]
        for tri in ((p0, p1, q1, h0, h1, g1), (p0, q1, q0, h0, g1, g0)):
            tris_ += [c for v in tri[:3] for c in W(v)]; yv += [round(v, 4) for v in tri[3:]]
        polys.append(Polygon([p0, p1, (p1[0] + n1[0] * b1[0], p1[1] + n1[1] * b1[0]), (p0[0] + n0[0] * b0[0], p0[1] + n0[1] * b0[0])]).buffer(0))
    return tris_, yv, polys, prof

_slope_t, _slope_yv, _slope_polys, _prof = lawn_slopes(
    _samples, lambda i, p, gh: nw_height(p, gh[f'r{i}'] + .04 - BASE),
    lambda i, p, q: ROAD_D.distance(Point(q)) < .3 or ROAD_D.distance(Point(p)) < .4,   # under the lot it is hidden
    {f'r{i}': _kerb(p) for i, (p, n) in enumerate(_samples)}, flush=True)
for (p0, n0, h0, b0), (p1, n1, h1, b1) in zip(_prof, _prof[1:]):
    if math.dist(p0, p1) <= .8:   # a thin trim skirt just under every driveway side edge closes the terrain cut from below
        skirts.append({'a': W(p0), 'b': W(p1), 'y0': -2.8, 'ya': round(h0 - .02, 4), 'yb': round(h1 - .02, 4), 'm': 'trim'})
walks.append({'t': [round(v, 3) for v in _slope_t], 'y': round(nw_rel_start, 4), 'yv': _slope_yv, 'm': 'lawn', 'k': 'driveway-slope'})
NW_SLOPES = unary_union(_slope_polys).buffer(.02) if _slope_polys else Polygon()

apron = unary_union([E1.buffer(2.2, join_style=2).difference(E1), PARK, box(40.2, 45.8, 42.1, 47.9), E_STAIR_WALK]).difference(deck.buffer(.3)).difference(fan.buffer(.3))
apron = apron.difference(box(85.9, 56.6, 88.4, 71.0)).difference(box(41.9, 45.5, 54.0, 47.85))
walk(apron.difference(PARK), .0, 'paving', kind='apron')   # incl. where the east path overlaps it (that piece was walked by neither)
walk(EAST_PATH.buffer(.15).difference(apron).difference(PARK).difference(E1.buffer(.2)), .0, 'paving', kind='east-path')   # paving 15 cm past the terrain-cut rim
walk(EAST_OUT_1F.intersection(E2).difference(apron), .0, 'paving', kind='129')
walk(PARK, .012, 'asphalt', kind='parking')

# Outer masonry curb skirts along the north parking lot (seal against the hillside)
park_east_union = PARK
for ring_coords in [list(p.exterior.coords) for p in parts(park_east_union.simplify(0.4))]:
    for i in range(len(ring_coords) - 1):
        a, b = ring_coords[i], ring_coords[i + 1]
        if math.hypot(b[0] - a[0], b[1] - a[1]) < 0.2:
            continue
        mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        if E1.distance(Point(mx, my)) < 0.4 or NW_DRIVE.distance(Point(mx, my)) < 0.4:
            continue
        skirts.append({'a': W(a), 'b': W(b), 'y0': -2.8, 'ya': 0.012, 'yb': 0.012, 'm': 'trim'})

# 2026-12-07 user (好的): the lot's own rims stand up to 2 m above the lawn on the west and south (grey walls); they
# get the same lawn slopes as the driveway sides. Edges against paving (apron, building, east path, driveway) are left.
# The driveway's own lawn slopes are not paving: the two lawns overlap there and the higher one shows (both are fills
# above the terrain), so the lot rim beside the driveway slope gets no grey wall and no slit.
# The walk from the E stair foot to the lot (E_STAIR_WALK, paving at 0) shares the lot's outline and lawn slopes.
# 2026-12-09 user (一併處理): the whole B1 apron round the building joins the outline, so every free paving rim gets the
# lawn (a short band where it is flush with the lawn: the terrain-cut rim showed sky along the west terrace before).
_APRON_ALL = apron.difference(PARK)
# the B1 ground under the 204 deck (half-open 125, at 0) meets the lawn along the deck's outer edge too
# (and the 129 paving outside the glass arc and the east footpath, also at 0)
_LOTW = unary_union([PARK, E_STAIR_WALK, _APRON_ALL, deck, EAST_OUT_1F.intersection(E2), EAST_PATH]).buffer(0)
_paved = unary_union([E1, EAST_PATH, NW_DRIVE, EAST_OUT_1F, deck, fan, p203, approach_raw,
                      box(40.2, 45.5, 54.1, 47.95)]).difference(_LOTW).buffer(.05)
def _out(a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]; l = math.hypot(dx, dy); n = (dy / l, -dx / l)
    m = ((a[0] + b[0]) / 2 + n[0] * .3, (a[1] + b[1]) / 2 + n[1] * .3)
    return n if not _LOTW.contains(Point(m)) else (-n[0], -n[1])
_lt, _lyv, _lpolys = [], [], []
for _part in parts(_LOTW):
    if _part.area < 1.0: continue
    _lc = list(_part.exterior.simplify(.01).coords)[:-1]
    _lsamples = []
    for _k in range(len(_lc)):
        _a, _b = _lc[_k], _lc[(_k + 1) % len(_lc)]
        if math.dist(_a, _b) < 1e-6: continue
        _n = _out(_a, _b); _n0 = _out(_lc[_k - 1], _a)
        _ang = math.atan2(_n0[0] * _n[1] - _n0[1] * _n[0], _n0[0] * _n[0] + _n0[1] * _n[1])
        _bis = (_n0[0] + _n[0], _n0[1] + _n[1]); _bl = math.hypot(*_bis) or 1
        if not _LOTW.contains(Point(_a[0] + _bis[0] / _bl * .3, _a[1] + _bis[1] / _bl * .3)) and abs(_ang) > .05:
            # convex corner: a fan of normals turning from the previous edge's to this edge's, so the lawn rounds it
            _st = max(2, int(math.ceil(abs(_ang) / math.radians(15)))); _a0 = math.atan2(_n0[1], _n0[0])
            _fan = [(math.cos(_a0 + _ang * t / _st), math.sin(_a0 + _ang * t / _st)) for t in range(_st + 1)]
        else:
            _fan = [(_bis[0] / _bl, _bis[1] / _bl)]
        _cnt = max(1, int(math.dist(_a, _b) / .5))
        for _P, _nn in [(_a, f) for f in _fan] + [((_a[0] + (_b[0] - _a[0]) * t / _cnt, _a[1] + (_b[1] - _a[1]) * t / _cnt), _n) for t in range(1, _cnt)]:
            if _paved.contains(Point(_P[0] + _nn[0] * .3, _P[1] + _nn[1] * .3)): continue
            _lsamples.append((_P, _nn))
    if len(_lsamples) < 2: continue
    _t, _yv, _pl, _ = lawn_slopes(_lsamples, lambda i, p, gh: .012 if PARK.distance(Point(p)) < .01 else 0.0,
                                  lambda i, p, q: _paved.contains(Point(q)) or ROAD_D.distance(Point(q)) < .3, smooth=2, closed=True, flush=True)
    _lt += _t; _lyv += _yv; _lpolys += _pl
def keep_lower(ta, ya, tb, yb):
    """In a cutting (both lawns rise from the paving, 2026-12-27) the lower lawn is the ground: cut each lawn away where the
    other one is lower. Fills (below the lot) keep both, as before."""
    def sheets(t, y):
        out = []
        for i in range(0, len(y), 3):
            q = [(t[2 * (i + k)], t[2 * (i + k) + 1]) for k in range(3)]; (ax, az), (bx, bz), (cx, cz) = q; h = y[i:i + 3]
            det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az)
            if abs(det) < 1e-6: continue
            gx = ((h[1] - h[0]) * (cz - az) - (h[2] - h[0]) * (bz - az)) / det; gz = ((h[2] - h[0]) * (bx - ax) - (h[1] - h[0]) * (cx - ax)) / det
            out.append((Polygon(q), gx, gz, h[0] - gx * ax - gz * az))
        return out
    A, B = sheets(ta, ya), sheets(tb, yb)
    paving = unary_union([PARK, E_STAIR_WALK, _APRON_ALL, NW_DRIVE]); paving = unary_union([Polygon([W(q) for q in r.exterior.coords], [[W(q) for q in h.coords] for h in r.interiors]).buffer(0) for r in parts(paving)])
    def cut(own, other):
        ot, oy = [], []
        for g, gx, gz, k in own:
            c = g.centroid; rest = g if gx * c.x + gz * c.y + k < .012 else g.difference(paving)   # a lawn in a cutting never lies over the paving
            for o, ox, oz, ok in other:
                if not o.intersects(g): continue
                both = o.intersection(g)
                if both.area < 1e-6: continue
                # half plane where the other lawn is lower and still above the lot
                for a, b, c in ((gx - ox, gz - oz, k - ok), (ox, oz, ok - .012)):
                    l = math.hypot(a, b)
                    if l < 1e-9:
                        if c <= 0: both = Polygon()
                    else:
                        cx, cz = both.centroid.coords[0] if not both.is_empty else (0, 0); d = (a * cx + b * cz + c) / l
                        fx, fz = cx - a / l * d, cz - b / l * d; ux, uz = -b / l, a / l; r = 60
                        both = both.intersection(Polygon([(fx - ux * r, fz - uz * r), (fx + ux * r, fz + uz * r), (fx + ux * r + a / l * r, fz + uz * r + b / l * r), (fx - ux * r + a / l * r, fz - uz * r + b / l * r)]))
                    if both.is_empty: break
                if both.area > 1e-6: rest = rest.difference(both)
            for p in parts(rest):
                for tr in constrained_delaunay_triangles(p).geoms:
                    if tr.area > 1e-6:
                        q = list(tr.exterior.coords)[:3]; ot += [c for v in q for c in v]; oy += [round(gx * x + gz * z + k, 4) for x, z in q]
        return ot, oy
    return cut(A, B), cut(B, A)
(_dt, _dyv), (_lt, _lyv) = keep_lower(_slope_t, _slope_yv, _lt, _lyv)
next(w for w in walks if w['k'] == 'driveway-slope').update(t=[round(v, 3) for v in _dt], yv=_dyv)
walks.append({'t': [round(v, 3) for v in _lt], 'y': .012, 'yv': _lyv, 'm': 'lawn', 'k': 'parking-slope'})
LOT_SLOPES = unary_union(_lpolys).buffer(.02) if _lpolys else Polygon()

# East footpath edges: thin trim skirts below the paving close the terrain-cut rim (otherwise sky shows through as
# light-blue slivers from a low viewpoint, 2026-12-06 first-person check).
_open = unary_union([PARK, apron, EAST_OUT_1F]).buffer(.3)
for ring_coords in [list(p.exterior.coords) for p in parts(EAST_PATH.buffer(.15).simplify(0.05))]:   # under the paving edge, outside the cut rim
    for i in range(len(ring_coords) - 1):
        a, b = ring_coords[i], ring_coords[i + 1]
        if math.hypot(b[0] - a[0], b[1] - a[1]) < 0.05 or _open.contains(Point((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)):
            continue
        skirts.append({'a': W(a), 'b': W(b), 'y0': -2.8, 'ya': 0.0, 'yb': 0.0, 'm': 'trim'})

# Painted parking bays: south row east of the E stair, crosswise bays west of the NW driveway, north-east row
paint = []
for i in range(10):
    x = 66.4 + i * 2.45
    paint.append(LineString([(x, 39.8), (x, 45.6)]).buffer(.06))
paint.append(LineString([(66.4, 45.6), (88.45, 45.6)]).buffer(.06))
_ys = NW_STALL_N + NW_STALLS * 2.5
for i in range(NW_STALLS + 1):   # crosswise stalls west of the driveway (2026-12-08): six bays y 26.9-41.9, back line at their west end
    y = NW_STALL_N + i * 2.5
    paint.append(LineString([(NW_STALL_W, y), (NW_STALL_E, y)]).buffer(.06))
paint.append(LineString([(NW_STALL_W, NW_STALL_N), (NW_STALL_W, _ys)]).buffer(.06))
for i in range(11):   # north-east stall row on the lit strip (PHOTO2: stall lines y 25.3-30.8, x ~63-89)
    x = 63.0 + i * 2.5
    paint.append(LineString([(x, 25.8), (x, 31.0)]).buffer(.06))
paint.append(LineString([(63.0, 25.8), (88.0, 25.8)]).buffer(.06))
prism(unary_union(paint).intersection(PARK), .0, .03, 'paint', False)

# ------------------------------------------------------------------ terrain / ground cut
ground = unary_union([E1, deck, fan, p203, apron, PARK, EAST_PATH, NW_DRIVE, NW_SLOPES, approach_raw, EAST_OUT_1F.intersection(E2)]).buffer(.05)
# The lot's lawn slopes only cut the terrain (site.cuts). They stay out of groundOutline, which also trims the sidewalk
# tiles (build-sidewalk-plan.py): the slopes end on the tiles' top edge, and cutting the tiles would let the next rebuild
# run the slopes further over where the tiles were. The driveway slopes stay in it as committed on 2026-12-07.
ground_cut = unary_union([ground, NW_SLOPES.buffer(.05), LOT_SLOPES.buffer(.05)])
site_ring = unary_union([E1.buffer(2.4), deck.buffer(1.0), box(40, 28, 90.5, 48), box(48, 25, 90.5, 29), EAST_PATH.buffer(0.6), box(85.6, 55, 89, 72)]).buffer(0)
site_ring = max(parts(site_ring), key=lambda p: p.area).simplify(.3)

# The terrain cut is the paved site grown by 5 cm; along the outer edge that rim had nothing over it, so the sky showed
# through as thin light-blue slivers (north stair head, west edge). Close each uncovered rim piece with a thin edge
# strip whose top is the lowest neighbouring walk surface (2026-12-04).
def _rim_fill():
    from shapely.geometry import Polygon as _P
    wtris = []
    for w in walks:
        t = w['t']
        for o in range(0, len(t), 6):
            ys = [w['yv'][o // 2 + j] for j in range(3)] if w.get('yv') else [w['y']] * 3
            wtris.append((_P([(t[o], t[o + 1]), (t[o + 2], t[o + 3]), (t[o + 4], t[o + 5])]), ys))
    cover = unary_union([p for p, _ in wtris if p.area > 1e-9] + [_P(p['p'][0], p['p'][1:]).buffer(0) for p in prisms] + [_P(data['site']['enclosure']['1F']).buffer(0)])
    gw = unary_union([_P([W(q) for q in list(p.simplify(.05).exterior.coords)]).buffer(0) for p in parts(ground_cut)])
    rim = gw.difference(gw.buffer(-.3, join_style=2)).difference(cover)
    n = 0
    for piece in parts(rim):
        if piece.area < 2e-4: continue
        near = piece.buffer(.2)
        hs = [y for p, ys in wtris if p.intersects(near) for y in ys]
        if not hs: continue
        top = min(hs)
        prisms.append({'p': [[[round(x, 4), round(z, 4)] for x, z in list(piece.buffer(.02, join_style=2).exterior.coords)[:-1]]],
                       'y0': round(top - .6, 3), 'y1': round(top, 3), 'm': 'trim', 'b': 0})
        n += 1
    return n
print('rim fill pieces', _rim_fill())

for e in prisms + walks: e['g'] = 'site'
data.update(base=BASE, transform=LD.transform(), prisms=prisms, walks=walks, skirts=skirts)
data['site'].update(groundOutline=wring(ground if ground.geom_type == 'Polygon' else max(parts(ground), key=lambda p: p.area)),
    cuts=[[W(q) for q in list(tr.exterior.coords)[:3]] for p in parts(ground_cut.simplify(.05)) for tr in constrained_delaunay_triangles(p).geoms if tr.area > 1e-4],   # convex pieces (road-ground.js subtracts convex footprints)
    outlineRings=[wring(p) for p in parts(ground)], terrainRing=wring(site_ring), anchor=W(E1.centroid.coords[0]))
out = data
geo = json.loads((B / 'building.json').read_text())
g = geo['geometry']
g.setdefault('beforeRelocationRing', g['ring'])
outline_poly = unary_union([E1, E2]).buffer(.01)
outline_poly = max(parts(outline_poly), key=lambda p: p.area).simplify(.2)
g['ring'] = [[round(v, 3) for v in W(q)] for q in list(outline_poly.exterior.coords)[:-1]]
g['terrainRing'] = [[round(v, 3) for v in q] for q in out['site']['terrainRing']]
g['platformAnchor'] = [round(v, 3) for v in out['site']['anchor']]
g['platformOffset'] = round(BASE - SH['anchor'], 3)
g.update(height=2 * H, floors=2, floorHeight=H, basementFloors=0)
g['arrival'] = [round(v, 2) for v in W((5.37, 99.07))]  # visitor teleport: kerb-side tiles at the fan plaza's SW corner (2026-12-04: the former spot (4.5, 89.0) is now the S04 roadside bay, facilities/library-junction)
g['drawingPlacement'] = {'source': 'buildings/library/source/floor-1F.pdf, floor-2F.pdf', 'metresPerPoint': LD.S, 'rotationDeg': math.degrees(LD.THETA), 'translation': list(LD.T),
                         'levels': '圖面1F＝遊戲B1（B1地面＝base），圖面2F＝遊戲1F（+4.5m，西側扇形廣場204入口）；使用者2026-11-25確認無其他樓層',
                         'base': BASE, 's04Sidewalk': SIDEWALK}
(B / 'building.json').write_text(json.dumps(geo, ensure_ascii=False, indent=2) + '\n')
(B / 'interior.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
print('library site:', len(prisms), 'prisms', len(walks), 'walk surfaces')
subprocess.run([sys.executable, str(root / 'scripts/build-library-rooms.py')], check=True)

"""Read walls and doors straight from the vector line work of the Zhili floor-plan PDFs.

User 2026-11-19: the walkable interior treated many drawn doors as walls and missed many walls, because
walls were inferred from room-region boundaries and doors were guessed at the middle of shared walls.
This script reads the drawing itself:

- Wall  = the band between two parallel drawn lines 0.05–0.42 m apart that overlap along their length
          (the drawings draw every wall / partition as a double line), plus columns (small closed squares
          attached to walls). Repeating parallel patterns (stair treads, seat rows, paving) are excluded.
- Door  = a swing arc (a chain of short segments fitting a circle, R 0.46–1.4 m, a 76–110 deg quarter arc (urinals and basins draw shallower bowls), or 150–200 deg for double-acting leaves). The hinge is
          the circle centre; the opening is the chord along the wall; the whole swing sector is kept clear.
- Openings without a leaf are simply gaps in the drawn double lines and stay open.

Output (drawing metres, plan.json frame): buildings/zhili/walls.json and review images
buildings/zhili/review/walls-<floor>.png (walls red, doors green with the swing, openings visible).
Requires PyMuPDF (pip install pymupdf), OpenCV, Shapely 2.
"""
import json, sys, math
from pathlib import Path
import numpy as np, cv2
import pymupdf as fitz
from shapely.geometry import Polygon, box, Point, LineString
from shapely.ops import unary_union

root = Path(__file__).resolve().parents[1]
B = root / 'buildings/zhili'
plan = json.loads((B / 'plan.json').read_text())
FLOORS = ['B1', '1F', '2F', '3F', '4F', '5F', '6F', '7F', '8F']
KEY = {'B1': 'B', **{f: f[:-1] for f in FLOORS[1:]}}
S = 0.0817 * 110 / 72            # metres per PDF point (1:250 A3 printed on A4)
# Page -> drawing frame (plan.json): x = -page_y*S + tx, y = page_x*S + ty; offsets fitted per page against plan.json.
OFFSET = {'B1': (90.06, -0.68), '1F': (91.86, 1.3), '2F': (89.32, -1.8), '3F': (97.58, 1.3), '4F': (104.96, -0.02),
          '5F': (98.74, -0.24), '6F': (103.4, 0.52), '7F': (101.64, -1.32), '8F': (99.66, 1.36)}
PAIR_MIN, PAIR_MAX, OVERLAP_MIN = .05, .42, .12
C = .025                          # raster cell for components / images


# User 2026-11-19: the current 1F plan (致理大樓一樓平面圖, 單位公分; rooms 113-1/113-2, 102-1/102-2, 全家超商…)
# replaces the old 1F sheet. It is drawn north-up like the plan frame: x = s*page_x + ox, y = s*page_y + oy, fitted
# to the old 1F walls (mean residual 2.7 cm).
SOURCE = {'1F': {'file': 'floor-1F-current.pdf', 'affine': (0.1313, 0.0, -15.6777, 0.0, 0.1313, -0.5572),
               # Its dimension numbers are drawn as curves and fit small false arcs (R 0.46–0.55); real doors here are
               # R >= 0.6 m swinging >= 60 deg, and leaves under 0.75 m must hinge right on a wall (甲梯's double door).
               'minDoorR': .6, 'minDoorSpan': 60, 'onWallBelowR': .75,
               # User 2026-12-23 (wrong walls inside 1F): this sheet keeps its CAD layers. Room names, dimension numbers and
               # lines ('' / TX), furniture and stairs (TO), paving (I) and symbols are never wall faces. '0' and 'CD' mix
               # drawn partitions with seats and grey dimensions, so there only long pairs count.
               'noteLayers': {'', 'TX', '1-TX', 'TO', '1-TO', 'I', '1-I', '3', 'AD', 'PAPER'}, 'longOnlyLayers': {'0', 'CD'}, 'columnLayers': {'1-CO', 'CO'},
               # Door leaves and window frames: a leaf standing open beside a wall must not pair with the wall's own face.
               'openingLayers': {'DOOR', '1-DOOR'}},
          # User 2026-11-24: the current basement plan (致理大樓地下室平面圖, 2021, 單位公分; B01 保管組倉庫, B04 館藏室)
          # replaces the 2011 B1 sheet. North-up like the plan frame; fitted to the old B1 line work by chamfer matching
          # (outer walls and columns within a few cm).
          'B1': {'file': 'floor-B1-current.pdf', 'affine': (0.1375705, 0.0, -20.6301, 0.0, 0.1375705, -2.8773),
                 'minDoorR': .6, 'minDoorSpan': 60, 'onWallBelowR': .75,
                 # Long strokes that pair up like walls but are not: the 2722.5 dimension across the drive, the stall
                 # divider lines through parking 10–21 and 9, and the beam line inside B07 (columns are short strokes and stay).
                 'notWalls': [[26.2, 10.9, 53.7, 12.1], [32.8, 17.0, 33.8, 41.0], [41.3, 15.8, 42.3, 22.3], [58.05, 20.2, 58.5, 30.6]]}}


# 走廊 / 陽台 / room-number lettering on the sheets without layers that was read as pieces of wall (user 2026-12-23).
LABELS = {'3F': [[42.6, 15.2, 44.46, 16.4], [33, 65.25, 35, 66.4], [39.4, 65.25, 41.4, 66.4], [45.9, 65.25, 48, 66.4]],
          '4F': [[39.4, 65.25, 41.4, 66.4], [45.9, 65.25, 48, 66.4]],
          '5F': [[33, 65.25, 35, 66.4], [39.4, 65.25, 41.4, 66.4], [45.9, 65.25, 48, 66.4]],
          '6F': [[39.4, 65.25, 41.6, 66.4]], '8F': [[29.4, 57.86, 33.8, 58.7], [34.4, 64.8, 36.15, 66.3],
                 [24.14, 58.0, 25.8, 65.8], [26.9, 58.8, 36.1, 65.1], [31.3, 65.0, 36.2, 66.38]],   # 803: platform, seats and the step edge
          }
LABELS['3F'].append([36.45, 48.7, 38.0, 49.9])   # the break line of 甲梯
LABELS['4F'].append([55.86, 44.2, 56.5, 45.0])   # D9, a door number written in the swing
LABELS['5F'].append([50.3, 22.6, 51.6, 23.56])   # the break line of 丙梯
# Dashed boxes of wall equipment (hydrants), at the same places on every tower floor: not walls.
EQUIPMENT = [[52.05, 30.1, 52.95, 30.36], [31.6, 55.32, 32.5, 55.62], [53.36, 46.5, 53.6, 47.4], [45.85, 20.68, 46.7, 21.0]]
SASH_FLOORS = {'2F', '3F', '4F', '5F', '6F', '7F', '8F'}   # sheets without CAD layers whose windows are read from the symbol itself (each compared with its sheet)


# User 2026-12-23: two sheets are not drawn to the same measure as the others, so their walls missed the shell, the toilets
# and the stairs. Fitted on the ~57 columns every tower floor shares (3F/4F/7F/8F agree within 1 cm): 6F is drawn 2 %
# smaller (up to 0.9 m off; residual <= 3 cm); 5F is 0.28 m off north of the lift lobby (residual <= 6 cm).
REGISTER = {'6F': (([0, 100], [-.914, 101.064]), ([0, 100], [-1.020, 100.961])),
            '5F': (([0, 100], [0, 100]), ([-100, 25.8, 30.4, 100], [-99.72, 26.08, 30.4, 100]))}


# Swings never found as one arc: 419's crosses the written door number, 318's touches the wall corner, and the west leaf of
# 803's double door crosses the platform line.
MISSED = {'3F': [{'c': [41.99, 10.86], 'r': .83, 'a0': math.pi / 2, 'a1': math.pi, 'segs': [], 'leaf': True}],
          '4F': [{'c': [55.77, 45.12], 'r': .87, 'a0': -math.pi / 2, 'a1': 0.0, 'segs': [], 'leaf': True}],
          '8F': [{'c': [55.77, 54.08], 'r': .83, 'a0': -math.pi / 2, 'a1': 0.0, 'segs': [], 'leaf': True},   # 808 south
                 {'c': [24.70, 57.735], 'r': 1.15, 'a0': 0.0, 'a1': math.pi / 2, 'segs': [], 'leaf': True}]}

TURNED = {'5F': [[44.52, 10.79]], '8F': [[55.72, 45.4]]}   # hinges of 524's and 808's north doors: the open leaf lies on the wall beside it and was taken for the closed one


def page_of(fl):
    src = SOURCE.get(fl)
    page = fitz.open(B / f"source/{src['file'] if src else f'floor-{fl}.pdf'}")[0]
    if src: a, b, c, d, e, f = src['affine']; tf = lambda q: (a * q.x + b * q.y + c, d * q.x + e * q.y + f)
    else: tx, ty = OFFSET[fl]; tf = lambda q: (-q.y * S + tx, q.x * S + ty)
    if fl in REGISTER:
        raw, (xs, ys) = tf, REGISTER[fl]; tf = lambda q: (lambda x, y: (float(np.interp(x, *xs)), float(np.interp(y, *ys))))(*raw(q))
    return page, tf


def segments(fl, door_layer=False):
    """All line work in drawing metres; with door_layer=True also a mask of the strokes on the sheet's door layer and a
    class per stroke from its CAD layer (0 = may be a wall face, 1 = annotation / furniture, 2 = wall face only when long, 3 = column outline, 4 = door leaf
    or window frame)."""
    page, tf = page_of(fl)
    out, layer, kind = [], [], []
    src = SOURCE.get(fl, {}); dc = src.get('doorColor'); notes, longs, cols, opens = (src.get(q, ()) for q in ('noteLayers', 'longOnlyLayers', 'columnLayers', 'openingLayers'))
    for d in page.get_drawings():
        on = dc is None or (d.get('color') is not None and all(abs(a - b) < .01 for a, b in zip(d['color'], dc)))
        kd = 1 if d.get('layer') in notes else 2 if d.get('layer') in longs else 3 if d.get('layer') in cols else 4 if d.get('layer') in opens else 0
        for it in d['items']:
            pts = []
            if it[0] == 'l': pts = [it[1], it[2]]
            elif it[0] == 'qu': q = it[1]; pts = [q.ul, q.ur, q.lr, q.ll, q.ul]
            elif it[0] == 're': r = it[1]; pts = [r.tl, r.tr, r.br, r.bl, r.tl]
            elif it[0] == 'c':   # Bézier (door swings in the current 1F sheet): sample as short segments
                P = [it[1], it[2], it[3], it[4]]
                pts = [fitz.Point(*[(1 - t) ** 3 * P[0][i] + 3 * (1 - t) ** 2 * t * P[1][i] + 3 * (1 - t) * t * t * P[2][i] + t ** 3 * P[3][i] for i in (0, 1)]) for t in np.linspace(0, 1, 33)]
            for a_, b_ in zip(pts, pts[1:]):
                out.append((*tf(a_), *tf(b_))); layer.append(on); kind.append(kd)
    s = np.array(out); layer = np.array(layer); kind = np.array(kind)
    L = np.hypot(s[:, 2] - s[:, 0], s[:, 3] - s[:, 1])
    return (s[L > 1e-4], layer[L > 1e-4], kind[L > 1e-4]) if door_layer else s[L > 1e-4]


def labels(fl):
    """Room labels from the sheet's text (only sheets with real text), grouped into lines per room."""
    page, tf = page_of(fl)
    words = page.get_text('words')
    if not words: return []
    out = []
    for w in words:
        cx, cy = tf(fitz.Point((w[0] + w[2]) / 2, (w[1] + w[3]) / 2))
        out.append({'text': w[4], 'at': [round(cx, 3), round(cy, 3)]})
    return out


def geometry(s):
    d = s[:, 2:] - s[:, :2]; L = np.hypot(d[:, 0], d[:, 1]); u = d / L[:, None]
    th = np.mod(np.arctan2(u[:, 1], u[:, 0]), np.pi)
    u = np.stack([np.cos(th), np.sin(th)], 1); n = np.stack([-u[:, 1], u[:, 0]], 1)
    t1 = (s[:, :2] * u).sum(1); t2 = (s[:, 2:] * u).sum(1)
    return L, th, u, n, (s[:, :2] * n).sum(1), np.minimum(t1, t2), np.maximum(t1, t2)


def pairs(s, minlen=.1, exclude=()):
    """Parallel overlapping pairs: returns list of (i, j, signed distance from i, t0, t1)."""
    L, th, u, n, o, ta, tb = geometry(s)
    idx = np.nonzero(L >= minlen)[0]
    if len(exclude): idx = np.setdiff1d(idx, np.fromiter(exclude, int))
    step = math.radians(.5); bk = np.round(th / step).astype(int) % 360
    res = []
    for b in np.unique(bk[idx]):
        A = idx[bk[idx] == b]
        Bc = idx[np.isin(bk[idx], [(b - 1) % 360, b, (b + 1) % 360])]
        ref = b * step; ur = np.array([math.cos(ref), math.sin(ref)]); nr = np.array([-ur[1], ur[0]])
        def proj(I):
            # reference frame of this bucket (handles wrap at 0/180 by using the actual endpoints)
            m = (s[I, :2] + s[I, 2:]) / 2; t1 = s[I, :2] @ ur; t2 = s[I, 2:] @ ur
            return m @ nr, np.minimum(t1, t2), np.maximum(t1, t2)
        oa, a0, a1 = proj(A); ob, b0, b1 = proj(Bc)
        order = np.argsort(ob); ob, b0, b1, Bs = ob[order], b0[order], b1[order], Bc[order]
        lo = np.searchsorted(ob, oa - PAIR_MAX); hi = np.searchsorted(ob, oa + PAIR_MAX, 'right')
        for k in range(len(A)):
            if hi[k] <= lo[k]: continue
            sl = slice(lo[k], hi[k]); d = ob[sl] - oa[k]; j = Bs[sl]
            t0 = np.maximum(a0[k], b0[sl]); t1 = np.minimum(a1[k], b1[sl])
            ok = (np.abs(d) >= PAIR_MIN) & (t1 - t0 >= OVERLAP_MIN) & (np.abs(np.sin(th[j] - th[A[k]])) < math.sin(math.radians(.8)))
            ok &= (j > A[k]) | ~np.isin(j, A)
            for jj, dd, x0, x1 in zip(j[ok], d[ok], t0[ok], t1[ok]):
                res.append((int(A[k]), int(jj), float(dd), float(x0), float(x1), ur, nr))
    return res


def pattern_lines(s, prs):
    """Lines with parallel overlapping partners at a similar 0.15–0.6 m spacing on both sides (stair treads,
    seat rows, hatching)."""
    side = {}
    L = np.hypot(s[:, 2] - s[:, 0], s[:, 3] - s[:, 1])
    for i, j, d, t0, t1, *_ in prs:
        a, b = L[i], L[j]
        if min(a, b) < .55 * max(a, b) or t1 - t0 < .7 * min(a, b): continue   # columns / stubs beside a wall are not a pattern
        if .15 <= abs(d) <= .6:
            side.setdefault(i, []).append(d); side.setdefault(j, []).append(-d)
    out = set()
    for i, ds in side.items():
        pos = [d for d in ds if d > 0]; neg = [-d for d in ds if d < 0]
        if pos and neg and any(abs(a - b) / max(a, b) < .3 for a in pos for b in neg): out.add(i)
    return out


def find_arcs(s, seed=1):
    """Door swings: clusters of short connected segments (the drawings trace curves as tiny steps, often doubled)
    in which RANSAC finds circles R 0.46–1.4 m spanning 50–110 deg; a double door's two arcs touch and are split."""
    L = np.hypot(s[:, 2] - s[:, 0], s[:, 3] - s[:, 1])
    short = np.nonzero((L < .3) & (L > 1e-3))[0]
    # Group by touching ink on a 2 cm raster (endpoint snapping alone splits the traced curves).
    G = .02; lo = s[short, :2].min(0) - .1
    shp = tuple((np.ceil((np.maximum(s[short, :2].max(0), s[short, 2:].max(0)) - lo) / G) + 3).astype(int))[::-1]
    r = np.zeros(shp, np.uint8)
    for i in short: cv2.line(r, tuple(np.round((s[i, :2] - lo) / G).astype(int)), tuple(np.round((s[i, 2:] - lo) / G).astype(int)), 1, 1)
    _, comp = cv2.connectedComponents(r, connectivity=8)
    mids = np.round(((s[short, :2] + s[short, 2:]) / 2 - lo) / G).astype(int)
    starts = np.round((s[short, :2] - lo) / G).astype(int)
    groups = {}
    for i, q in zip(short, starts): groups.setdefault(int(comp[q[1], q[0]]), []).append(i)
    rng = np.random.default_rng(seed); arcs = []
    for segs in groups.values():
        P = np.concatenate([s[segs, :2], s[segs, 2:], (s[segs, :2] + s[segs, 2:]) / 2])
        P = np.unique(np.round(P, 3), axis=0)
        ext = np.ptp(P, axis=0)
        if len(P) < 10 or max(ext) < .35 or max(ext) > 15: continue
        rest = P
        for _ in range(16):
            if len(rest) < 10: break
            best = None
            for _ in range(400):
                a, b, c = rest[rng.choice(len(rest), 3, replace=False)]
                M = np.array([[b[0] - a[0], b[1] - a[1]], [c[0] - a[0], c[1] - a[1]]]) * 2
                if abs(np.linalg.det(M)) < 1e-6: continue
                cx, cy = np.linalg.solve(M, [b @ b - a @ a, c @ c - a @ a]); R = math.hypot(a[0] - cx, a[1] - cy)
                if not (.46 <= R <= 1.4): continue
                inl = np.abs(np.hypot(rest[:, 0] - cx, rest[:, 1] - cy) - R) < .04
                if best is None or inl.sum() > best[0].sum(): best = (inl, cx, cy, R)
            if best is None or best[0].sum() < 10: break
            inl, cx, cy, R = best
            Q = P[np.abs(np.hypot(P[:, 0] - cx, P[:, 1] - cy) - R) < .04]   # judge continuity on all points (touching arcs share some)
            ang = np.sort(np.mod(np.arctan2(Q[:, 1] - cy, Q[:, 0] - cx), 2 * np.pi))
            gaps = np.diff(np.r_[ang, ang[0] + 2 * np.pi]); k = int(np.argmax(gaps)); span = 2 * np.pi - gaps[k]
            # continuous: no internal gap larger than 12 deg; enough points along it
            internal = np.delete(gaps, k)
            rest = rest[~inl]
            if internal.size and internal.max() > math.radians(12): continue
            if span > math.radians(300) and len(Q) >= 2 * np.pi * R / .06:
                # two double-acting leaves on one mullion: split the circle along the drawn leaf line through it
                Ls = np.hypot(s[:, 2] - s[:, 0], s[:, 3] - s[:, 1]); mid = (s[:, :2] + s[:, 2:]) / 2
                d = np.abs((s[:, 2] - s[:, 0]) * (cy - s[:, 1]) - (s[:, 3] - s[:, 1]) * (cx - s[:, 0])) / np.maximum(Ls, 1e-9)
                cand = np.nonzero((d < .05) & (np.abs(Ls - 2 * R) < .3 * R) & (np.hypot(mid[:, 0] - cx, mid[:, 1] - cy) < .15))[0]
                if len(cand):
                    th = math.atan2(s[cand[0], 3] - s[cand[0], 1], s[cand[0], 2] - s[cand[0], 0])
                    for t0 in (th, th + np.pi):
                        arcs.append({'c': [float(cx), float(cy)], 'r': float(R), 'a0': float(t0), 'a1': float(t0 + np.pi), 'segs': segs, 'leaf': True})
                continue
            # single swing (quarter arc) or double-acting leaf drawn as a half circle
            if not (math.radians(50) <= span <= math.radians(110) or math.radians(150) <= span <= math.radians(200)): continue
            if len(Q) < span * R / .06: continue
            a0 = ang[(k + 1) % len(ang)]
            arcs.append({'c': [float(cx), float(cy)], 'r': float(R), 'a0': float(a0), 'a1': float(a0 + span), 'segs': segs})
    # de-duplicate (doubled line work)
    out = []
    for a in arcs:
        if not any(math.hypot(a['c'][0] - b['c'][0], a['c'][1] - b['c'][1]) < .08 and abs(a['r'] - b['r']) < .08 and abs((a['a0'] + a['a1'] - b['a0'] - b['a1']) / 2 % (2 * np.pi)) < .5 for b in out): out.append(a)
    return out


def steady_arcs(s, runs=6):
    """find_arcs samples at random and one run misses or misplaces a few swings: keep every swing that at least two runs
    agree on, each as its most central fit (user 2026-12-23: 409 had lost leaves of its two double doors)."""
    groups = []
    for seed in range(1, runs + 1):
        for a in find_arcs(s, seed):
            m = (a['a0'] + a['a1']) / 2
            for g in groups:
                b = g[0][1]; dm = (m - (b['a0'] + b['a1']) / 2 + np.pi) % (2 * np.pi) - np.pi
                if math.hypot(a['c'][0] - b['c'][0], a['c'][1] - b['c'][1]) < .3 and abs(dm) < .7: g.append((seed, a)); break
            else: groups.append([(seed, a)])
    out = []
    for g in groups:
        if len({q for q, _ in g}) < 2: continue
        med = np.median([[*a['c'], a['r']] for _, a in g], axis=0)
        out.append(min((a for _, a in g), key=lambda a: np.abs(np.array([*a['c'], a['r']]) - med).sum()))
    return out


def mask_from(geoms, shape, org):
    m = np.zeros(shape, np.uint8)
    for g in geoms:
        for p in ([g] if g.geom_type == 'Polygon' else getattr(g, 'geoms', [])):
            if p.is_empty: continue
            cv2.fillPoly(m, [np.round((np.array(p.exterior.coords) - org) / C).astype(np.int32)], 1)
            for h in p.interiors: cv2.fillPoly(m, [np.round((np.array(h.coords) - org) / C).astype(np.int32)], 0)
    return m


def extract(fl):
    s, layer, kind = segments(fl, door_layer=True)
    key = KEY[fl]; fp = [Polygon(p).buffer(0) for f in plan['floors'] if f['key'] == key for p in f['footprint']]
    region = unary_union(fp).buffer(1.5)
    import shapely
    keep = shapely.intersects(region, shapely.linestrings(s.reshape(-1, 2, 2))); s, layer, kind = s[keep], layer[keep], kind[keep]
    for r in SOURCE.get(fl, {}).get('notWalls', []):
        inside = (np.minimum(s[:, 0], s[:, 2]) >= r[0]) & (np.maximum(s[:, 0], s[:, 2]) <= r[2]) & (np.minimum(s[:, 1], s[:, 3]) >= r[1]) & (np.maximum(s[:, 1], s[:, 3]) <= r[3])
        long_ = np.hypot(s[:, 2] - s[:, 0], s[:, 3] - s[:, 1]) > .9
        s, layer, kind = s[~(inside & long_)], layer[~(inside & long_)], kind[~(inside & long_)]
    for r in LABELS.get(fl, []) + (EQUIPMENT if fl in SASH_FLOORS - {'2F'} else []):   # strokes that are not walls close to a wall
        inside = (np.minimum(s[:, 0], s[:, 2]) >= r[0]) & (np.maximum(s[:, 0], s[:, 2]) <= r[2]) & (np.minimum(s[:, 1], s[:, 3]) >= r[1]) & (np.maximum(s[:, 1], s[:, 3]) <= r[3])
        s, layer, kind = s[~inside], layer[~inside], kind[~inside]
    arcs = find_arcs(s[layer]) if fl not in SASH_FLOORS - {'2F'} else steady_arcs(s[layer]) + MISSED.get(fl, [])
    if fl in SOURCE:
        arcs = [a for a in arcs if a['r'] >= SOURCE[fl]['minDoorR'] and a['a1'] - a['a0'] >= math.radians(SOURCE[fl]['minDoorSpan'])]
    # Door leaves: straight lines from a swing's hinge to one arc end (length ~R). They are not wall faces.
    leaves = set()
    for a in arcs:
        c = np.array(a['c']); R = a['r']
        for t in (a['a0'], a['a1'], (a['a0'] + a['a1']) / 2):
            e = c + R * np.array([math.cos(t), math.sin(t)])
            for P, Q in ((s[:, :2], s[:, 2:]), (s[:, 2:], s[:, :2])):
                hit = (np.hypot(*(P - c).T) < .08) & (np.hypot(*(Q - e).T) < .12)
                leaves.update(np.nonzero(hit)[0].tolist())
                if hit.any(): a['leaf'] = True
                if hit.any() and fl in SASH_FLOORS - {'2F'}:   # the leaf's other line and its end strokes: beside a wall they paired with the wall's face
                    v = np.array([math.cos(t), math.sin(t)]); al = [(q - c) @ v for q in (s[:, :2], s[:, 2:])]; ac = [np.abs((q - c) @ np.array([-v[1], v[0]])) for q in (s[:, :2], s[:, 2:])]
                    on_leaf = (np.minimum(*al) > -.05) & (np.maximum(*al) < R + .08) & (np.maximum(*ac) < .075) & (np.abs(al[0] - al[1]) > .5 * R)
                    leaves.update(np.nonzero(on_leaf)[0].tolist())
    prs = pairs(s, exclude=leaves | set(np.nonzero(kind == 1)[0].tolist())); pat = pattern_lines(s, prs)
    arc_segs = set()
    quads, sure = [], []   # sure: short pairs on the wall layer itself (returns, jambs), walls even where nothing long touches them
    for i, j, d, t0, t1, u, n in prs:
        if i in pat or j in pat or i in arc_segs or j in arc_segs: continue
        mi = (s[i, :2] + s[i, 2:]) / 2; base = n * (mi @ n)
        p0 = base + u * t0; p1 = base + u * t1
        Lmin = min(np.hypot(*(s[i, 2:] - s[i, :2])), np.hypot(*(s[j, 2:] - s[j, :2])))
        if (kind[i] in (2, 4) or kind[j] in (2, 4)) and (kind[i] != kind[j] or (kind[i] == 2 and Lmin < .95)): continue   # a wall's two faces share a layer
        quads.append((Polygon([p0, p1, p1 + n * d, p0 + n * d]).buffer(.012, join_style=2), Lmin >= (.8 if kind[i] == 4 else .95)))
        if SOURCE.get(fl, {}).get('noteLayers') and kind[i] == kind[j] == 0: sure.append(quads[-1][0])
    minx, miny, maxx, maxy = region.bounds; org = np.array([minx, miny])
    shape = (int((maxy - miny) / C) + 2, int((maxx - minx) / C) + 2)
    # Short pairs (both lines < 0.95 m: jambs, returns, but also text strokes) count only where they touch a long wall.
    wall = mask_from([q for q, long_ in quads if long_], shape, org)
    short = mask_from([q for q, long_ in quads if not long_], shape, org) & (1 - wall)
    n_, lab, st, _ = cv2.connectedComponentsWithStats(short, 8); slab_ = lab
    touch = np.unique(lab[(cv2.dilate(wall, np.ones((3, 3), np.uint8)) > 0) & (lab > 0)])
    # Inside toilets the short pairs are fixtures and the room-name text: keep only the partitions (long pairs).
    toilets = [Polygon(q).buffer(0).buffer(-.25) for f in plan['floors'] if f['key'] == key for sp in f['spaces'] if sp['type'] == 'toilet' for q in sp['polys']]
    toil = mask_from(toilets, shape, org) if toilets else np.zeros(shape, np.uint8)
    wall |= (np.isin(lab, touch).astype(np.uint8) | mask_from(sure, shape, org)) & (1 - toil)
    # Columns / solid blocks: small fully enclosed empty cells (0.04–1.2 m²) touching a wall.
    ink = np.zeros(shape, np.uint8)
    boxed = np.zeros(shape, np.uint8)   # columns recognised by their drawn box alone
    for q in s[kind != 1]:
        a = np.round((q[:2] - org) / C).astype(int); b = np.round((q[2:] - org) / C).astype(int)
        cv2.line(ink, tuple(a), tuple(b), 1, 1)
    colink = np.zeros(shape, np.uint8)
    for q in s[kind == 3]:
        a = np.round((q[:2] - org) / C).astype(int); b = np.round((q[2:] - org) / C).astype(int)
        cv2.line(colink, tuple(a), tuple(b), 1, 3)
    drawn_cols = np.zeros(shape, np.uint8)   # cells outlined on the sheet's column layer: columns with or without a wall beside them
    inv = (1 - (ink | wall)).astype(np.uint8)
    n_, lab, st, _ = cv2.connectedComponentsWithStats(inv, 4)
    near_wall = cv2.dilate(wall, np.ones((3, 3), np.uint8))
    stairs_ = mask_from([Polygon(q).buffer(0) for f in plan['floors'] if f['key'] == key for sp in f['spaces'] if sp['type'] in ('stair', 'elevator') for q in sp['polys']], shape, org)
    for c in range(1, n_):
        area = st[c, 4] * C * C; w_, h_ = st[c, 2] * C, st[c, 3] * C
        if .08 <= area <= .9 and max(w_, h_) <= 1.5 and area >= .6 * w_ * h_:
            comp = lab == c; border = cv2.dilate(comp.astype(np.uint8), np.ones((5, 5), np.uint8)) & (1 - comp)
            if colink[border > 0].mean() > .6: wall[comp | (border > 0)] = 1; drawn_cols[comp] = 1; continue
        # User 2026-12-23 (upper floors): a clean empty box 0.36–0.5 m thick is a column or a wall niche even when no long wall was
        # read beside it; without it the short wall pieces next to it were lost too and left holes into the rooms.
        if fl in SASH_FLOORS - {'2F'} and .34 <= min(w_, h_) <= .5 and .55 <= max(w_, h_) <= 1.45 and area >= .93 * w_ * h_:
            comp = lab == c
            if toil[comp].mean() < .5 and stairs_[comp].mean() < .5: boxed[cv2.dilate(comp.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0] = 1
        if .08 <= area <= .9 and max(w_, h_) <= 1.1 and area >= .6 * w_ * h_ and max(w_, h_) <= 2.5 * min(w_, h_):
            comp = lab == c
            border = cv2.dilate(comp.astype(np.uint8), np.ones((5, 5), np.uint8)) & (1 - comp)
            if (near_wall[border > 0]).mean() > .12 and toil[comp].mean() < .5: wall[comp] = 1
    if boxed.any():   # then the short pairs that touch a column or, through each other, a wall
        wall |= boxed; drawn_cols |= boxed
        for _ in range(4):
            hit = np.unique(slab_[(cv2.dilate(wall, np.ones((5, 5), np.uint8)) > 0) & (slab_ > 0)]); wall |= np.isin(slab_, hit).astype(np.uint8) & (1 - toil)
    wall = cv2.morphologyEx(wall, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    # Fixed seating rows (lecture halls): the row edges are drawn as double lines but are not walls.
    seats = [Polygon(q).buffer(0).buffer(-.5) for f in plan['floors'] if f['key'] == key for sp in f['spaces']
             if any(w in sp['name'] for w in ('階梯教室', '演講廳')) for q in sp['polys']]
    if seats: wall &= 1 - mask_from(seats, shape, org)
    if fl in SOURCE:
        # Light partitions on the current sheet are one continuous stroke (106-1/106-2): a single line >= 2 m that is
        # not part of a repeating pattern and runs from wall to wall becomes a 0.1 m wall.
        Ls = np.hypot(s[:, 2] - s[:, 0], s[:, 3] - s[:, 1]); dw = cv2.distanceTransform((1 - wall).astype(np.uint8), cv2.DIST_L2, 3) * C
        zones = [Polygon(q).buffer(0).buffer(.3) for f in plan['floors'] if f['key'] == key for sp in f['spaces'] if sp['type'] in ('stair', 'hall') for q in sp['polys']]
        def near_wall(q):
            ij = np.round((np.array(q) - org) / C).astype(int)
            return 0 <= ij[0] < shape[1] and 0 <= ij[1] < shape[0] and dw[ij[1], ij[0]] <= .2
        thin = []
        cand = np.nonzero(Ls >= 1.0)[0]
        ang = np.mod(np.arctan2(s[cand, 3] - s[cand, 1], s[cand, 2] - s[cand, 0]), np.pi)
        for i in np.nonzero(Ls >= 2.0)[0]:
            if i in pat or kind[i] == 1 or not (near_wall(s[i, :2]) and near_wall(s[i, 2:])): continue
            a = math.atan2(s[i, 3] - s[i, 1], s[i, 2] - s[i, 0]) % math.pi
            if min(a, abs(a - math.pi / 2), math.pi - a) > math.radians(2): continue   # void / shaft crosses
            # steps and paving: several similar parallel strokes within 1.5 m
            u = np.array([math.cos(a), math.sin(a)]); n = np.array([-u[1], u[0]])
            par = cand[np.abs(np.sin(ang - a)) < .03]
            d = np.abs(((s[par, :2] + s[par, 2:]) / 2 - s[i, :2]) @ n); same = (d > .15) & (d < 1.5) & (np.abs(Ls[par] - Ls[i]) < .3 * Ls[i])
            if same.sum() >= 2: continue
            ln = LineString([s[i, :2], s[i, 2:]])
            if Ls[i] < 3.5 and any(z.intersects(ln) for z in zones): continue   # treads are short; a stair hall's side wall is long
            thin.append(ln.buffer(.05, cap_style=2))
        if thin: wall |= mask_from(thin, shape, org) & (1 - (mask_from(seats, shape, org) if seats else 0))
    # Drop isolated pieces (text glyphs, furniture symbols): keep components with extent >= 1.6 m.
    n_, lab, st, _ = cv2.connectedComponentsWithStats(wall, 8)
    for c in range(1, n_):
        if math.hypot(st[c, 2], st[c, 3]) * C < 1.6 and not drawn_cols[lab == c].any(): wall[lab == c] = 0
    # Doors: keep each swing sector clear and record the opening chord along the wall.
    doors = []
    toilet_zone = [Polygon(q).buffer(0).buffer(1.5) for f in plan['floors'] if f['key'] == key for sp in f['spaces'] if sp['type'] == 'toilet' for q in sp['polys']]
    def has_leaf(a):
        c = np.array(a['c']); R = a['r']
        for t in (a['a0'], a['a1']):
            v = np.array([math.cos(t), math.sin(t)]); A, Bq = s[:, :2] - c, s[:, 2:] - c; ta, tb = A @ v, Bq @ v
            da = np.abs(A[:, 0] * v[1] - A[:, 1] * v[0]); db = np.abs(Bq[:, 0] * v[1] - Bq[:, 1] * v[0])
            if ((da < .05) & (db < .05) & (np.abs(np.minimum(ta, tb)) < .12) & (np.maximum(ta, tb) > .6 * R)).any(): return True
        return bool(a.get('leaf'))
    stair_cores = [Polygon(q).buffer(0).buffer(-.6) for f in plan['floors'] if f['key'] == key for sp in f['spaces'] if sp['type'] == 'stair' for q in sp['polys']]
    wall0 = wall.copy()
    dwall = cv2.distanceTransform((1 - wall).astype(np.uint8), cv2.DIST_L2, 3) * C
    dink = cv2.distanceTransform((1 - ink).astype(np.uint8), cv2.DIST_L2, 3) * C
    for a in arcs:
        cx, cy = a['c']; R = a['r']
        hp = np.round((np.array([cx, cy]) - org) / C).astype(int)
        if fl in SOURCE and R < SOURCE[fl]['onWallBelowR'] and 0 <= hp[0] < shape[1] and 0 <= hp[1] < shape[0] and dwall[hp[1], hp[0]] > .15: continue
        if not (0 <= hp[0] < shape[1] and 0 <= hp[1] < shape[0]) or (dwall[hp[1], hp[0]] > (1.0 if fl in SOURCE else .6) and not a.get('leaf')): continue   # a swing hinges on a wall (or has its drawn leaf)
        if any(sp.contains(Point(cx, cy)) for sp in stair_cores): continue   # stair arrows / handrail ends
        if fl in SASH_FLOORS - {'2F'} and R < .65 and not any(t.contains(Point(cx, cy)) for t in toilet_zone): continue   # room doors are R 0.68–1.2 m on these sheets; smaller fits are break lines, lettering and wall ends
        # User 2026-11-19: urinals / basins were read as doors. Inside toilets a swing must be a full quarter arc
        # or have its straight leaf drawn from the hinge; urinal bowls are shallow arcs with no leaf.
        # Urinal symbols (angular bowls) also fit circles but their 'hinge' floats in open floor: in toilets the hinge
        # must sit on a wall.
        if fl not in SOURCE and any(t.contains(Point(cx, cy)) for t in toilet_zone):   # the current sheet's size rule already drops urinals
            if dwall[hp[1], hp[0]] > .2: continue
            if a['a1'] - a['a0'] < math.radians(76) and not has_leaf(a): continue
        e0 = np.array([cx + R * math.cos(a['a0']), cy + R * math.sin(a['a0'])]); e1 = np.array([cx + R * math.cos(a['a1']), cy + R * math.sin(a['a1'])])
        c = np.array([cx, cy])
        # The closed-leaf end lies on the wall line: the wall continues behind the hinge in the opposite direction.
        def wall_behind(e):
            v = (e - c) / R; cnt = 0
            for t in np.arange(.08, .5, .04):
                q = np.round((c - v * t - org) / C).astype(int)
                if 0 <= q[0] < shape[1] and 0 <= q[1] < shape[0] and wall0[q[1], q[0]]: cnt += 1
            return cnt
        if a['a1'] - a['a0'] > math.radians(140):   # double-acting: closed leaf at the middle of the half circle
            am = (a['a0'] + a['a1']) / 2; closed, open_ = np.array([cx + R * math.cos(am), cy + R * math.sin(am)]), e1
        else:
            # The drawn leaf is a straight line from the hinge to the open end; fall back to the wall behind the hinge.
            def leaf(e):
                v = (e - c) / R; A, Bq = s[:, :2] - c, s[:, 2:] - c
                ta, tb = A @ v, Bq @ v; da = np.abs(A[:, 0] * v[1] - A[:, 1] * v[0]); db = np.abs(Bq[:, 0] * v[1] - Bq[:, 1] * v[0])
                ok = (da < .05) & (db < .05) & (np.abs(np.maximum(ta, tb) - R) < .15 * R) & (np.minimum(ta, tb) > -.1 * R) & (np.minimum(ta, tb) < .25 * R)
                return int(ok.sum())
            l0, l1 = leaf(e0), leaf(e1)
            if l0 != l1: closed, open_ = (e1, e0) if l0 > l1 else (e0, e1)
            else: closed, open_ = (e0, e1) if wall_behind(e0) >= wall_behind(e1) else (e1, e0)
            if any(math.dist(q, c) < .15 for q in TURNED.get(fl, [])): closed, open_ = open_, closed
            if fl in SASH_FLOORS - {'2F'}:   # 518, 814: a leaf standing open along the facade is not a door in the facade
                to_shell = lambda e: region.buffer(-1.5).exterior.distance(Point(*((c + e) / 2)))
                if to_shell(closed) < .4 and to_shell(open_) > to_shell(closed) + .25: closed, open_ = open_, closed
        sector = Polygon([c] + [[cx + R * math.cos(t), cy + R * math.sin(t)] for t in np.linspace(a['a0'], a['a1'], 16)])
        v = (closed - c) / R; nrm = (open_ - c) / R
        # opening strip through the wall thickness (both faces), from hinge to the closed-leaf end
        strip = Polygon([c - nrm * .35, closed - nrm * .35, closed + nrm * .05, c + nrm * .05])
        clear = unary_union([sector.buffer(.03), strip])
        wall &= 1 - mask_from([clear], shape, org)
        doors.append({'hinge': [round(cx, 3), round(cy, 3)], 'r': round(R, 3), 'closed': [round(v, 3) for v in closed], 'open': [round(v, 3) for v in open_],
                      'line': [[round(v, 3) for v in c], [round(v, 3) for v in closed]]})
    # Merge double doors (two hinges facing each other on one opening).
    for d in doors: d['double'] = any(o is not d and np.hypot(*(np.array(o['closed']) - d['closed'])) < .25 for o in doors)
    cs, hier = cv2.findContours(wall, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
    polys = []
    if hier is not None:
        for i, c in enumerate(cs):
            if hier[0][i][3] != -1: continue
            ext = (c.reshape(-1, 2) * C + org)
            holes = [(cs[j].reshape(-1, 2) * C + org) for j in range(len(cs)) if hier[0][j][3] == i]
            if len(ext) < 3: continue
            P = Polygon(ext, [h for h in holes if len(h) >= 3]).buffer(0).simplify(.02)
            for g in ([P] if P.geom_type == 'Polygon' else P.geoms):
                if g.area > .01: polys.append(g)
    return s, polys, doors, (org, shape, wall)


def window_bars(fl):
    """Windows on the sheet's opening layer: long parallel frame lines, cut into the ~1.8 m panels the sheet uses."""
    if not SOURCE.get(fl, {}).get('openingLayers'): return []
    s, _, kind = segments(fl, door_layer=True); s = s[kind == 4]; out = []
    for axis in (0, 1):   # 0: runs along x, 1: along y
        g = []
        for i, j, d, t0, t1, u, n in pairs(s):
            if t1 - t0 < .6 or abs(d) > .2 or abs(u[axis]) < .999: continue
            base = n * (((s[i, :2] + s[i, 2:]) / 2) @ n)
            g.append(Polygon([base + u * t0, base + u * t1, base + u * t1 + n * d, base + u * t0 + n * d]).buffer(.03, join_style=2))
        for P in getattr(unary_union(g), 'geoms', []):
            b = [v + e for v, e in zip(P.bounds, (.03, .03, -.03, -.03))]; lo, hi = b[axis], b[axis + 2]; mid = (b[1 - axis] + b[3 - axis]) / 2
            if hi - lo < 1.2 or b[3 - axis] - b[1 - axis] > .25: continue
            m = max(1, round((hi - lo) / 1.8))
            for q in range(m):
                p0, p1 = [mid, mid], [mid, mid]; p0[axis], p1[axis] = lo + (hi - lo) * q / m, lo + (hi - lo) * (q + 1) / m
                out.append({'a': [round(float(v), 3) for v in p0], 'b': [round(float(v), 3) for v in p1]})
    return sorted(out, key=lambda w: (w['a'], w['b']))


def sash_windows(fl, sash=.6, least=1.2, split=True):
    """Windows on a sheet without layers. Every window is drawn the same way (also on the layered 1F sheet, which this reproduces):
    two or more overlapping sash lines (0.6–2.2 m) running strictly between the two continuous faces of the wall."""
    s = segments(fl); out = []
    for ax in (0, 1):   # 0: runs along x, 1: along y
        h = s[np.abs(s[:, 3 - ax] - s[:, 1 - ax]) < .012]
        lo, hi, c = np.minimum(h[:, ax], h[:, ax + 2]), np.maximum(h[:, ax], h[:, ax + 2]), (h[:, 1 - ax] + h[:, 3 - ax]) / 2
        def covered(line, a, b):   # share of a..b drawn on this line
            t, e = 0, a
            for p, q in sorted((max(a, lo[i]), min(b, hi[i])) for i in np.nonzero((np.abs(c - line) <= .017) & (hi > a) & (lo < b))[0]):
                if q > e: t += q - max(p, e); e = q
            return t / (b - a)
        runs = []
        for a, b, m in sorted((lo[i], hi[i], c[i]) for i in np.nonzero((hi - lo >= sash) & (hi - lo <= 2.2))[0]
                              if all(any(covered(c[i] + sg * w, lo[i], hi[i]) > .97 for w in (.03, .06, .09)) for sg in (-1, 1))):
            for g in runs:
                if abs(g[2][0] - m) < .1 and a < g[1] + .05: g[1] = max(g[1], b); g[2].append(m); break
            else: runs.append([a, b, [m]])
        for a, b, ms in runs:
            if len(ms) < 2 or b - a < least: continue
            mid = (min(ms) + max(ms)) / 2; n = max(1, round((b - a) / 1.8)) if split else 1
            for q in range(n):
                p0, p1 = [mid, mid], [mid, mid]; p0[ax], p1[ax] = a + (b - a) * q / n, a + (b - a) * (q + 1) / n
                out.append({'a': [round(float(v), 3) for v in p0], 'b': [round(float(v), 3) for v in p1]})
    return sorted(out, key=lambda w: (w['a'], w['b']))


def render(fl, s, polys, doors, org, shape):
    sc = 2  # px per raster cell
    img = np.full((shape[0] * sc, shape[1] * sc, 3), 255, np.uint8)
    P = lambda p: tuple(np.round((np.array(p) - org) / C * sc).astype(int))
    for q in s: cv2.line(img, P(q[:2]), P(q[2:]), (190, 190, 190), 1, cv2.LINE_AA)
    over = img.copy()
    for g in polys:
        cv2.fillPoly(over, [np.array([P(q) for q in g.exterior.coords], np.int32)], (40, 40, 220))
        for h in g.interiors: cv2.fillPoly(over, [np.array([P(q) for q in h.coords], np.int32)], (255, 255, 255))
    img = cv2.addWeighted(over, .85, img, .15, 0)
    for d in doors:
        c = np.array(d['hinge']); R = d['r']
        a0 = math.degrees(math.atan2(d['closed'][1] - c[1], d['closed'][0] - c[0])); a1 = math.degrees(math.atan2(d['open'][1] - c[1], d['open'][0] - c[0]))
        da = (a1 - a0 + 540) % 360 - 180
        cv2.ellipse(img, P(c), (int(R / C * sc),) * 2, 0, a0, a0 + da, (30, 160, 30), 2, cv2.LINE_AA)
        cv2.line(img, P(c), P(d['open']), (30, 160, 30), 2, cv2.LINE_AA)
        cv2.line(img, P(d['line'][0]), P(d['line'][1]), (0, 200, 0), 6, cv2.LINE_AA)
    # 10 m grid ticks in drawing metres
    for gx in range(int(org[0]) // 10 * 10, int(org[0] + shape[1] * C) + 1, 10):
        cv2.putText(img, f'x{gx}', (P((gx, org[1]))[0] + 3, 30), cv2.FONT_HERSHEY_SIMPLEX, .9, (120, 120, 120), 2)
        cv2.line(img, (P((gx, 0))[0], 0), (P((gx, 0))[0], 12), (120, 120, 120), 2)
    for gy in range(int(org[1]) // 10 * 10, int(org[1] + shape[0] * C) + 1, 10):
        cv2.putText(img, f'y{gy}', (3, P((org[0], gy))[1] - 4), cv2.FONT_HERSHEY_SIMPLEX, .9, (120, 120, 120), 2)
    return img


if __name__ == '__main__':
    out = {'version': 1, 'source': 'buildings/zhili/source/floor-*.pdf vector line work', 'frame': 'plan.json drawing metres',
           'method': 'walls = bands between parallel double lines 0.05–0.42 m apart + columns; doors = swing arcs (hinge, closed-leaf end); gaps without arcs are open',
           'floors': {}}
    (B / 'review').mkdir(exist_ok=True)
    for fl in (sys.argv[1:] or FLOORS):
        s, polys, doors, (org, shape, wall) = extract(fl)
        out['floors'][fl] = {'walls': [[[round(x, 3), round(y, 3)] for x, y in list(g.exterior.coords)[:-1]] + ([] if not g.interiors else []) for g in polys],
                             'wallHoles': [[[[round(x, 3), round(y, 3)] for x, y in list(h.coords)[:-1]] for h in g.interiors] for g in polys],
                             'doors': doors, 'labels': labels(fl), **({'windows': w} if (w := sash_windows(fl) if fl in SASH_FLOORS else window_bars(fl)) else {}),
                             **({'frames': sash_windows(fl, .28, .5, False)} if fl != 'B1' else {})}   # every window symbol, also the 0.7 m ones beside columns: the facade windows
        cv2.imwrite(str(B / f'review/walls-{fl}.png'), render(fl, s, polys, doors, org, shape))
        (B / f'review/walls-{fl}.json').write_text(json.dumps({'org': [float(org[0]), float(org[1])], 'pxPerMetre': 2 / C}))
        print(fl, 'segments', len(s), 'wall polygons', len(polys), 'area', round(sum(g.area for g in polys), 1), 'doors', len(doors))
    if sys.argv[1:] and (B / 'walls.json').exists():   # only the named floors are re-read; the others keep their data
        out['floors'] = {**json.loads((B / 'walls.json').read_text())['floors'], **out['floors']}
    if out['floors']:
        (B / 'walls.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))

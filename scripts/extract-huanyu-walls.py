"""Read walls, windows and doors straight from the line work of the Huanyu (化學系館／寰宇大樓) floor plans.

2026-12-23 (user: 牆、門、窗一律以平面圖為準): 1F–3F walls are the double lines, windows are the drawn sash symbols (both on the
facade and beside the corridor) and doors are the drawn swings; nothing is spaced evenly or cut by hand any more.
4F–6F give their windows only (solid volume). Sheets are 1:300 (S = 0.0254 / 72 * 300 m/pt), rotated 90° into the Zhili
drawing frame. Output (Zhili drawing metres): buildings/huanyu/walls.json.
"""
import importlib.util, json, math
from pathlib import Path
import numpy as np, cv2
import pymupdf as fitz

root = Path(__file__).resolve().parents[1]
B = root / 'buildings/huanyu'

# Exact 1:300 scale (m/pt) and rigid alignment into Zhili drawing metres:
#   zx = -(y_pt - off_y) * S + CX
#   zy = +(x_pt - off_x) * S + CY
# Aligned so 2F west 露台 lands dead-center on huanyuAccess T-plaza, 2F 接未來廣場 connects seamlessly
# to courtyard.floorRegions.upper, and the building footprint matches buildings/huanyu/building.json.
S = 0.0254 / 72.0 * 300.0  # 0.105833333 m/pt
CX, CY = 22.921, -34.982
# Per-floor PDF page offsets (pt) relative to floor-2.pdf, measured from central & south elevator shafts (< 1 cm error).
OFFSETS = {
    'B': (+67.56, -103.46),   # line-raster correlation with the 1F sheet (columns, south lift, both stairs; ±2 cm)
    '1': (-2.16, +7.84),
    '2': (0.0, 0.0),
    '3': (-7.76, -6.64),
    '4': (-40.16, -6.14), '5': (-37.32, -3.31), '6': (-14.65, +0.94),   # line-raster correlation with the 2F sheet (±5 cm)
}

FLOORS = ['B1', '1F', '2F', '3F', '4F', '5F', '6F']
KEY = {'B1' if k == 'B' else f'{k}F': k for k in OFFSETS}
_sp = importlib.util.spec_from_file_location('zhili_walls', root / 'scripts/extract-zhili-walls.py')
zhili = importlib.util.module_from_spec(_sp); _sp.loader.exec_module(zhili)   # window and door symbol readers
PAIR_MIN, PAIR_MAX, OVERLAP_MIN = .06, .48, .25
C = .025  # 2.5 cm extraction grid


# Line work that is not wall: stair treads, toilet stalls (built from the measured layout in build-huanyu-interior.py),
# lift cars, projection-room steps and floor tiles. [x0, y0, x1, y1] per floor.
TOILETS = [[-56.0, -14.1, -49.3, -11.2], [-56.0, -8.0, -49.3, -5.15], [9.75, -16.0, 11.65, -11.2], [11.85, -16.0, 13.2, -11.0], [13.5, -16.0, 16.3, -11.2]]
NOT_WALL = {
    # B1: open door leaves, lettering with its leader lines, the first treads and the 儲藏室 under both stairs (built in build-huanyu-interior.py).
    'B1': [[-49.12, -12.65, -48.7, -11.4], [-46.45, -12.65, -46.24, -11.4], [-23.95, -7.94, -23.7, -6.6], [-21.45, -7.94, -21.2, -6.6], [-42.42, -7.6, -41.3, -5.3],
           [-49.12, -17.9, -46.22, -13.8], [-24.38, -5.2, -20.76, -1.6], [-39.6, -5.6, -38.95, -4.0], [-30.9, -16.8, -26.2, -11.4], [-33.9, -7.9, -26.2, -6.7], [-45.5, -4.6, -42.95, -1.95]],
    '1F': [*TOILETS, [6.6, -17.9, 9.5, -12.7], [-49.0, -17.8, -46.25, -12.45], [-24.3, -6.65, -21.1, -1.6], [-55.9, 16.0, -50.65, 18.95],
           [3.35, -5.9, 9.3, -5.0], [-3.2, 9.4, -1.05, 12.6], [-62, -11.0, -53.75, -8.35], [-24.3, -23, -15.2, -18.3], [-54, 19.6, -51.7, 24]],
    '2F': [*TOILETS, [6.6, -17.9, 9.5, -11.4], [-49.0, -17.8, -46.25, -11.4], [-24.3, -7.9, -21.1, -1.6], [-55.9, 16.0, -49.4, 18.95],
           [-31.5, -20.8, -8.2, -18.35], [-28.0, -23, -11.7, -15.65], [-55.95, -10.9, -53.7, -8.35], [-49.0, 19.55, -46.2, 24],
           [-58.8, 12.2, -56.2, 15.7], [-41.55, 1.75, -31.5, 4.85], [-38.4, -.9, 14, 8.3], [-1.5, -.9, 14, 17], [6.55, -7.85, 13.6, 17]],
    '3F': [*TOILETS, [6.6, -17.9, 9.5, -11.4], [-49.0, -17.8, -46.25, -11.4], [-24.3, -7.9, -21.1, -1.6], [-55.9, 16.0, -49.4, 18.95],
           [-46.2, -24, 6.4, -18.35], [-24.3, -21, -15.3, -15.7], [-55.95, -10.9, -53.7, -8.35], [-49.0, 19.55, -46.2, 24],
           [-36.25, 1.6, -28, 22], [6.6, -7.85, 14, 2]],
}
# 4F–6F: the same cores; 陽台／露台 hatching, the crossed-out openings over the floor below and the roof edges seen from above.
_UP = [*TOILETS, [6.6, -17.9, 9.5, -11.4], [-49.0, -17.8, -46.25, -11.4], [-24.3, -7.9, -21.1, -1.6], [-55.9, 16.0, -49.4, 18.95], [-55.95, -10.9, -53.75, -8.35]]
NOT_WALL['4F'] = [*_UP, [-46.6, -24, 6.6, -18.3], [-24.4, -.55, -15.3, 1.9], [6.6, -7.75, 14, 2], [-49.0, 19.55, -34, 24], [-45.8, 16.1, -34, 24], [-36.3, 12, -33, 24]]
NOT_WALL['5F'] = [*_UP, [-28.1, -24, -11.75, -18.3], [-58.9, -4.8, -56.4, -1.95], [-35.4, -.75, -32.0, 1.9], [-24.4, -.55, -8.4, 5], [-49.2, 20.9, -46.2, 24]]
NOT_WALL['6F'] = [*_UP, [-28.0, -24, -24.7, -18.2], [-15.0, -24, -11.8, -18.2], [-58.9, -4.8, -56.4, -1.95], [-35.4, -.75, -32.0, 1.9], [-49.2, 20.9, -46.2, 24]]
# Ducts drawn with a cross (管道間): closed shafts, the same on every floor.
SHAFTS = [[-45.95, -12.15, -45.15, -11.2], [-31.7, -12.15, -30.95, -11.2], [-8.8, -12.15, -7.95, -11.2], [5.5, -12.15, 6.4, -11.2],
          [-25.25, -8.1, -24.45, -6.95], [-1.6, -8.1, -.85, -6.95], [-16.25, -8.1, -15.2, -6.8], [-50.15, 7.8, -49.1, 8.55],
          [-45.95, 8.5, -44.95, 9.45], [-49.95, -12.2, -49.1, -11.1], [-49.95, -5.9, -49.1, -5.0], [9.7, -12.0, 10.4, -11.1],
          [-46.0, -1.45, -42.55, -.85]]


def page_of(fl):
    k = KEY[fl]
    ox, oy = OFFSETS[k]
    page = fitz.open(B / f'source/floor-{k}.pdf')[0]
    def tf(q):
        return (-(q.y - oy) * S + CX, (q.x - ox) * S + CY)
    return page, tf


def segments(fl):
    page, tf = page_of(fl)
    out = []
    for d in page.get_drawings():
        for it in d['items']:
            pts = []
            if it[0] == 'l': pts = [it[1], it[2]]
            elif it[0] == 'qu': q = it[1]; pts = [q.ul, q.ur, q.lr, q.ll, q.ul]
            elif it[0] == 're': r = it[1]; pts = [r.tl, r.tr, r.br, r.bl, r.tl]
            elif it[0] == 'c':
                P = [it[1], it[2], it[3], it[4]]
                pts = [fitz.Point(*[(1 - t) ** 3 * P[0][i] + 3 * (1 - t) ** 2 * t * P[1][i] + 3 * (1 - t) * t * t * P[2][i] + t ** 3 * P[3][i] for i in (0, 1)]) for t in np.linspace(0, 1, 25)]
            for a_, b_ in zip(pts, pts[1:]):
                # Skip page border lines (outside 10..585 x 10..830 pt)
                if not (10 < a_.x < 585 and 10 < a_.y < 830 and 10 < b_.x < 585 and 10 < b_.y < 830):
                    continue
                out.append((*tf(a_), *tf(b_)))
    s = np.array(out, dtype=float)
    L = np.hypot(s[:, 2] - s[:, 0], s[:, 3] - s[:, 1])
    return s[L > 1e-4]


def geometry(s):
    d = s[:, 2:] - s[:, :2]; L = np.hypot(d[:, 0], d[:, 1]); u = d / L[:, None]
    th = np.mod(np.arctan2(u[:, 1], u[:, 0]), np.pi)
    u = np.stack([np.cos(th), np.sin(th)], 1); n = np.stack([-u[:, 1], u[:, 0]], 1)
    t1 = (s[:, :2] * u).sum(1); t2 = (s[:, 2:] * u).sum(1)
    return L, th, u, n, (s[:, :2] * n).sum(1), np.minimum(t1, t2), np.maximum(t1, t2)


def axis_aligned_pairs(s, minlen=.28, exclude=()):
    """Parallel overlapping horizontal/vertical pairs (all Huanyu walls are axis-aligned)."""
    L, th, u, n, o, ta, tb = geometry(s)
    tol = math.radians(2.0)
    is_h = (th <= tol) | (th >= math.pi - tol)
    is_v = np.abs(th - math.pi / 2) <= tol
    idx_all = np.nonzero((L >= minlen) & (is_h | is_v))[0]
    if len(exclude): idx_all = np.setdiff1d(idx_all, np.fromiter(exclude, int))
    res = []
    for orient, mask in [('h', is_h), ('v', is_v)]:
        I = idx_all[mask[idx_all]]
        if len(I) < 2: continue
        if orient == 'h':
            oo = (s[I, 1] + s[I, 3]) / 2
            a0 = np.minimum(s[I, 0], s[I, 2]); a1 = np.maximum(s[I, 0], s[I, 2])
        else:
            oo = (s[I, 0] + s[I, 2]) / 2
            a0 = np.minimum(s[I, 1], s[I, 3]); a1 = np.maximum(s[I, 1], s[I, 3])
        diff = oo[None, :] - oo[:, None]
        ov0 = np.maximum(a0[:, None], a0[None, :]); ov1 = np.minimum(a1[:, None], a1[None, :])
        ok = (I[:, None] < I[None, :]) & (np.abs(diff) >= PAIR_MIN) & (np.abs(diff) <= PAIR_MAX) & (ov1 - ov0 >= OVERLAP_MIN)
        ii, jj = np.nonzero(ok)
        for p, q in zip(ii, jj):
            o0, o1 = min(float(oo[p]), float(oo[q])), max(float(oo[p]), float(oo[q]))
            t0, t1 = float(ov0[p, q]), float(ov1[p, q])
            rect = [t0, o0, t1, o1] if orient == 'h' else [o0, t0, o1, t1]
            res.append((orient, rect))
    return res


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
            out.append([round(ox + s * C - C / 2, 3), round(oy + y0 * C - C / 2, 3),
                        round(ox + e * C + C / 2, 3), round(oy + (y - 1) * C + C / 2, 3)])
        active = nxt
    return out


def extract_floor(fl):
    s = segments(fl)
    ox, oy = -65.0, -32.0
    W, H = int(90.0 / C) + 2, int(60.0 / C) + 2
    m = np.zeros((H, W), np.uint8)
    def fill(r, v):
        x0, y0, x1, y1 = [int(round((q - o) / C)) for q, o in zip(r, (ox, oy, ox, oy))]
        m[max(0, y0):y1 + 1, max(0, x0):x1 + 1] = v
    for _, r in axis_aligned_pairs(s): fill(r, 1)
    for r in NOT_WALL[fl]: fill(r, 0)
    for r in [q for q in SHAFTS if fl != 'B1' or q[0] > -49] + ([[-39.8, 15.8, -38.45, 16.75]] if fl in ('3F', '5F', '6F') else []): fill(r, 1)
    n, cl, st, _ = cv2.connectedComponentsWithStats(m, 8)   # text strokes and fixtures
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] * C * C < .3 and max(st[i, cv2.CC_STAT_WIDTH], st[i, cv2.CC_STAT_HEIGHT]) * C < 1.35: m[cl == i] = 0
    return s, m, rects_from_mask(m, ox, oy), (ox, oy)


def door_leaves(s, m, org):
    """Closed position of every drawn swing (R >= 0.7 m): the arc end that bridges a gap in a wall line, not the open leaf."""
    def wall(p, r=.07):
        x, y = [int(round((q - o) / C)) for q, o in zip(p, org)]; k = int(r / C)
        return m[max(0, y - k):y + k + 1, max(0, x - k):x + k + 1].any()
    cand = []
    for a in zhili.steady_arcs(s):
        if a['r'] < .7: continue
        for t in (a['a0'], a['a1']):
            q = round(t / (math.pi / 2)) % 4
            if abs((t - q * math.pi / 2 + math.pi) % (2 * math.pi) - math.pi) > .3: continue
            d = [(1, 0), (0, 1), (-1, 0), (0, -1)][q]; h, r = a['c'], a['r']
            cand.append({'h': h, 't': [h[0] + d[0] * r, h[1] + d[1] * r], 'd': d, 'r': r})
    out = []
    for c in cand:
        h, t, d, r = c['h'], c['t'], c['d'], c['r']
        behind = any(wall([h[0] - d[0] * k, h[1] - d[1] * k]) for k in (.08, .16, .26))
        ahead = any(wall([t[0] + d[0] * k, t[1] + d[1] * k]) for k in (.05, .14, .24))
        mate = any(o is not c and o['d'] == (-d[0], -d[1]) and math.dist(o['t'], t) < .3 for o in cand)
        clear = not any(wall([h[0] + d[0] * r * f, h[1] + d[1] * r * f], .03) for f in (.3, .5, .7))
        if behind and (ahead or mate) and clear: out.append({'a': h, 'b': t, 'mate': mate and not ahead})
    return out


def doors(s, m, org):
    """Leaves joined into openings (double doors; a double-acting leaf is drawn twice) -> {'a','b','twoWay'}."""
    out = []
    for l in door_leaves(s, m, org):
        ax = 0 if abs(l['a'][0] - l['b'][0]) > abs(l['a'][1] - l['b'][1]) else 1
        c = (l['a'][1 - ax] + l['b'][1 - ax]) / 2; lo, hi = sorted((l['a'][ax], l['b'][ax]))
        for g in out:
            if g['ax'] == ax and abs(g['c'] - c) < .3 and lo < g['hi'] + .2 and hi > g['lo'] - .2:
                g['lo'], g['hi'] = min(g['lo'], lo), max(g['hi'], hi); g['n'] += 1; break
        else: out.append({'ax': ax, 'c': c, 'lo': lo, 'hi': hi, 'n': 1})
    res = []
    for g in out:
        p, q = [g['c'], g['c']], [g['c'], g['c']]; p[g['ax']], q[g['ax']] = g['lo'], g['hi']
        res.append({'a': [round(v, 3) for v in p], 'b': [round(v, 3) for v in q], 'leaves': g['n']})
    return sorted(res, key=lambda d: (d['a'], d['b']))


def windows(fl, s):
    zhili.segments = lambda _: s
    return zhili.sash_windows(fl, .5, .8, False)


def read_floor(fl):
    s, m, wall_rects, org = extract_floor(fl)
    return fl, {'walls': wall_rects, 'windows': windows(fl, s), 'doors': doors(s, m, org)}


if __name__ == '__main__':
    from multiprocessing import Pool
    out = {'scale': S, 'center': [CX, CY], 'offsets': OFFSETS}
    with Pool(4) as pool: out.update(pool.map(read_floor, FLOORS, chunksize=1))
    for fl in KEY: print(fl, {k: len(v) for k, v in out[fl].items()})
    (B / 'walls.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))

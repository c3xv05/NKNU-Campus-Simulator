"""Read walls, columns, windows and doors straight from the line work of the Bio A (生物科技館) and Bio B (生物教學大樓) floor plans.

2026-12-27 (user: 生科大樓內部問題非常多; 牆、門、窗一律以平面圖為準): walls are the double lines, columns the drawn squares, windows the sash
symbol (one line between the two wall faces, closed by a tick at both ends), high windows the dashed line inside a wall, doors the drawn
swings. Nothing is spaced evenly or cut by hand any more. Frame: scripts/biology_drawing.py, metres from the S05 T-stem joint
(u = A -> B along the page, v = away from S01). Output: buildings/bio-{a,b}/walls.json; compiled by scripts/build-bio-interiors.py.
"""
import importlib.util, json, sys
from pathlib import Path
import numpy as np, cv2
import pymupdf as fitz

sys.path.insert(0, str(Path(__file__).resolve().parent))
import biology_drawing as D

root = Path(__file__).resolve().parents[1]
_sp = importlib.util.spec_from_file_location('huanyu_walls', root / 'scripts/extract-huanyu-walls.py')
hy = importlib.util.module_from_spec(_sp); _sp.loader.exec_module(hy)   # double-line, swing and raster readers
C = hy.C

# Per-floor PDF page offsets (pt) relative to floor-1.pdf, verified from the lift shaft diagonals (< 0.5 cm).
OFFSETS = {'bio-a': {'1': (0.0, 0.0), '2': (-2.880, -22.080), '3': (+70.320, +8.640)},
           'bio-b': {'1': (0.0, 0.0), '2': (-12.960, +75.240), '3': (0.000, -0.600)}}
BOUNDS = {'bio-a': (-38.0, -33.0, -9.2, 12.2), 'bio-b': (9.2, -33.0, 48.6, 12.2)}
FLOORS = ['1F', '2F', '3F']


def tf_point(bname, k, q):
    ox, oy = OFFSETS[bname][k]; F = D.Frame([0, 0], [0, 0], [0, 0])
    return (F.local_a if bname == 'bio-a' else F.local_b)(q.x - ox, q.y - oy)


def segments(bname, fl):
    k = fl[0]; page = fitz.open(root / f'buildings/{bname}/source/floor-{k}.pdf')[0]
    u0, v0, u1, v1 = BOUNDS[bname]; out = []
    for d in page.get_drawings():
        for it in d['items']:
            pts = []
            if it[0] == 'l': pts = [it[1], it[2]]
            elif it[0] == 'qu': q = it[1]; pts = [q.ul, q.ur, q.lr, q.ll, q.ul]
            elif it[0] == 're': r = it[1]; pts = [r.tl, r.tr, r.br, r.bl, r.tl]
            elif it[0] == 'c':
                P = it[1:5]
                pts = [fitz.Point(*[(1 - t) ** 3 * P[0][i] + 3 * (1 - t) ** 2 * t * P[1][i] + 3 * (1 - t) * t * t * P[2][i] + t ** 3 * P[3][i] for i in (0, 1)]) for t in np.linspace(0, 1, 21)]
            for a, b in zip(pts, pts[1:]): out.append((*tf_point(bname, k, a), *tf_point(bname, k, b)))
    s = np.array(out, dtype=float); x, y = s[:, ::2], s[:, 1::2]
    return s[(x.max(1) > u0) & (x.min(1) < u1) & (y.max(1) > v0) & (y.min(1) < v1) & (np.hypot(x[:, 1] - x[:, 0], y[:, 1] - y[:, 0]) > 1e-4)]


def columns(s):
    """Drawn squares of 0.5-0.75 m."""
    def side(o):
        a = s[(np.abs(s[:, 1 - o] - s[:, 3 - o]) < .01)]; L = np.abs(a[:, o] - a[:, o + 2])
        a = a[(L > .5) & (L < .75)]
        return [(min(q[o], q[o + 2]), max(q[o], q[o + 2]), (q[1 - o] + q[3 - o]) / 2) for q in a]
    H, V, out = side(0), side(1), []
    near = lambda p, q: all(abs(i - j) < .02 for i, j in zip(p, q))
    for x0, x1, y0 in H:
        for a, b, x in V:
            if abs(a - y0) > .02 or abs(x - x0) > .02: continue
            if any(near(h, (x0, x1, b)) for h in H) and any(near(v, (a, b, x1)) for v in V):
                r = [round(float(v), 3) for v in (x0, y0, x1, b)]
                if not any(near(r, o) for o in out): out.append(r)
    return sorted(out)


def sashes(s):
    """(windows, high windows): single lines running strictly inside a wall, with end ticks / drawn dashed."""
    win, high = [], []
    for ax in (0, 1):
        o = 1 - ax; h = s[np.abs(s[:, o] - s[:, o + 2]) < .012]; p = s[np.abs(s[:, ax] - s[:, ax + 2]) < .012]
        lo, hi, c = np.minimum(h[:, ax], h[:, ax + 2]), np.maximum(h[:, ax], h[:, ax + 2]), (h[:, o] + h[:, o + 2]) / 2
        plo, phi, pc = np.minimum(p[:, o], p[:, o + 2]), np.maximum(p[:, o], p[:, o + 2]), (p[:, ax] + p[:, ax + 2]) / 2
        def faces(m, a, b):   # the wall face on each side of the line, or None
            res = []
            for sg in (-1, 1):
                hit = None
                for w in sorted({round(abs(float(q)), 3) for q in (c - m)[(np.sign(c - m) == sg) & (np.abs(c - m) > .025) & (np.abs(c - m) < .13)]}):
                    t, e = 0, a
                    for i in sorted(np.nonzero((np.abs(c - m - sg * w) < .012) & (hi > a) & (lo < b))[0], key=lambda i: lo[i]):
                        q0, q1 = max(e, lo[i]), min(b, hi[i])
                        if q1 > q0: t += q1 - q0; e = q1
                    if t > .95 * (b - a): hit = m + sg * w; break
                if hit is None: return None
                res.append(hit)
            return res
        tick = lambda t, f: bool(((np.abs(pc - t) < .07) & (plo < f[0] + .03) & (phi > f[1] - .03)).any())
        dashes = []
        for a, b, m in zip(lo, hi, c):
            if not .25 < b - a < 2.4: continue
            f = faces(m, a, b)
            if not f or f[1] - f[0] > .2: continue
            if tick(a, f) and tick(b, f): win.append((ax, float(m), float(a), float(b), f))
            elif .3 < b - a < .75: dashes.append((ax, float(m), float(a), float(b), f))
        dashes.sort(key=lambda d: (round(d[1], 1), d[2])); runs = []
        for d in dashes:
            if runs and abs(runs[-1][1] - d[1]) < .03 and -.1 < d[2] - runs[-1][3] < .42: runs[-1][3] = max(runs[-1][3], d[3]); runs[-1][5] += 1
            else: runs.append([*d, 1])
        high += [r[:5] for r in runs if r[5] >= 2]
    def rec(w):
        ax, m, a, b, f = w; m = (f[0] + f[1]) / 2; p, q = [m, m], [m, m]; p[ax], q[ax] = a, b
        return {'a': [round(float(v), 3) for v in p], 'b': [round(float(v), 3) for v in q], 't': round(float(f[1] - f[0]), 3)}
    def unique(ws):
        out = []
        for w in ws:
            if not any(max(abs(i - j) for i, j in zip(w['a'] + w['b'], o['a'] + o['b'])) < .08 for o in out): out.append(w)
        return sorted(out, key=lambda w: (w['a'], w['b']))
    return unique([rec(w) for w in win]), unique([rec(w) for w in high])


def read_floor(job):
    bname, fl = job; s = segments(bname, fl); u0, v0, u1, v1 = BOUNDS[bname]; ox, oy = u0 - 1, v0 - 1
    m = np.zeros((int((v1 - oy + 1) / C), int((u1 - ox + 1) / C)), np.uint8); cols = columns(s)
    for r in [r for _, r in hy.axis_aligned_pairs(s, .24)] + cols:
        x0, y0, x1, y1 = [int(round((q - o) / C)) for q, o in zip(r, (ox, oy, ox, oy))]; m[max(0, y0):y1 + 1, max(0, x0):x1 + 1] = 1
    win, high = sashes(s)
    return bname, fl, {'walls': hy.rects_from_mask(m, ox, oy), 'columns': cols, 'windows': win, 'high': high, 'doors': hy.doors(s, m, (ox, oy))}


if __name__ == '__main__':
    from multiprocessing import Pool
    with Pool(4) as pool: res = pool.map(read_floor, [(b, f) for b in BOUNDS for f in FLOORS], chunksize=1)
    for b in BOUNDS:
        out = {f: d for n, f, d in res if n == b}
        for f in FLOORS: print(b, f, {k: len(v) for k, v in out[f].items()})
        (root / f'buildings/{b}/walls.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))

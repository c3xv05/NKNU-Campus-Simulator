"""Read walls, columns, windows, rolling shutters and door swings from the 科技大樓 floor-plan PDFs (the drawing decides).

The building has two grids: the courtyard / south-east blocks (0 deg) and the west wing with its link (turned -30 deg: its walls run at 120 and 30 deg). Every sheet is read once
per grid with the axis-aligned wall readers of the Huanyu / Zhili extractors on line work turned by that angle; windows (cross marks) and
door swings are read at any angle; curved walls are measured by
hand in build-technology-interior.py. Output (roof-sheet drawing metres, scripts/technology_drawing.py): buildings/technology/walls.json.
"""
import importlib.util, json, math, sys
from pathlib import Path
import numpy as np, cv2
import shapely
from shapely.geometry import Polygon, box, LineString
from shapely.ops import unary_union
from shapely import affinity
sys.path.insert(0, str(Path(__file__).resolve().parent))
import technology_drawing as D

root = D.ROOT
def load(name, file):
    sp = importlib.util.spec_from_file_location(name, root / 'scripts' / file); m = importlib.util.module_from_spec(sp); sp.loader.exec_module(m); return m
HU = load('hu_walls', 'extract-huanyu-walls.py'); ZW = HU.zhili
FLOORS = ['1F', '2F', '3F', '4F', '5F']
GRIDS = (0, -30)


def turn(s, deg):
    """Segments turned by deg about the origin (n x 2k array)."""
    c, q = math.cos(math.radians(deg)), math.sin(math.radians(deg)); o = np.array(s, dtype=float)
    for i in range(0, o.shape[1], 2): x, y = o[:, i].copy(), o[:, i + 1].copy(); o[:, i], o[:, i + 1] = c * x - q * y, q * x + c * y
    return o


def columns(s):
    """Closed squares (0.7-1.1 m) and circles of the column grid: white cells of the rendered line work."""
    k = 50; W, H = int(82 * k), int(122 * k); im = np.full((H, W), 255, np.uint8)
    for a in s: cv2.line(im, (int(round(a[0] * k)), int(round(a[1] * k))), (int(round(a[2] * k)), int(round(a[3] * k))), 0, 1)
    n, cl, st, cen = cv2.connectedComponentsWithStats((im > 0).astype(np.uint8), connectivity=4); out = []
    for i in range(1, n):
        x, y, w, h, a = st[i]
        if not (.3 * k * k < a < 1.15 * k * k and max(w, h) < 1.5 * k): continue
        cs, _ = cv2.findContours((cl[y:y + h, x:x + w] == i).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        p = max(cs, key=cv2.contourArea).reshape(-1, 2).astype(np.float32)
        (cx, cy), (rw, rh), ang = cv2.minAreaRect(p); area = cv2.contourArea(p)
        if min(rw, rh) < .5 * k or max(rw, rh) / min(rw, rh) > 1.25: continue
        c = [round((cx + x) / k, 3), round((cy + y) / k, 3)]; f = area / (rw * rh)
        if .74 < f < .83 and min(rw, rh) > .75 * k: out.append({'c': c, 'r': round((rw + rh) / 4 / k + .01, 3)})
        elif f > .95 and min(rw, rh) > .74 * k: out.append({'c': c, 'w': round(rw / k + .02, 3), 'h': round(rh / k + .02, 3), 'a': round(ang, 1)})
    return out


def shutters(s):
    """Double line with a dashed line along its middle = rolling shutter (same convention as the library sheets)."""
    out = []; L = np.hypot(s[:, 2] - s[:, 0], s[:, 3] - s[:, 1])
    for ax in (0, 1):
        h = s[(np.abs(s[:, 3 - ax] - s[:, 1 - ax]) < .012) & (L > .3) & (L < .75)]
        lo, hi, c = np.minimum(h[:, ax], h[:, ax + 2]), np.maximum(h[:, ax], h[:, ax + 2]), (h[:, 1 - ax] + h[:, 3 - ax]) / 2
        used = set()
        for i in np.argsort(lo):
            if i in used: continue
            run = [i]
            while True:
                nx = [j for j in range(len(lo)) if j not in run and abs(c[j] - c[i]) < .02 and .1 < lo[j] - hi[run[-1]] < .45]
                if not nx: break
                run.append(min(nx, key=lambda j: lo[j]))
            if len(run) >= 3:
                used.update(run); a, b = [c[i]] * 2, [c[i]] * 2; a[ax], b[ax] = lo[run[0]] - .1, hi[run[-1]] + .1
                out.append({'a': a, 'b': b})
    return out


def windows(s):
    """Every window carries a cross in its middle: a 0.6 m tick across the wall. It runs to the nearest jamb lines on either side."""
    d = s[:, 2:] - s[:, :2]; L = np.hypot(d[:, 0], d[:, 1]); u = d / L[:, None]; mid = (s[:, :2] + s[:, 2:]) / 2; out = []
    for i in np.nonzero((L > .55) & (L < .75))[0]:
        n, c = u[i], mid[i]; w = np.array([-n[1], n[0]]); rel = mid - c
        a, b = rel @ w, rel @ n; par, per = np.abs(u @ w) > .995, np.abs(u @ n) > .995
        sash = par & (np.abs(b) < .13) & (np.abs(a) < L / 2) & (L > .35) & (L < 2.3)
        if sash.sum() < 2: continue
        jamb = per & (L > .07) & (L < .3) & (np.abs(b) < .12); lo, hi = a[jamb & (a < -.2) & (a > -1.7)], a[jamb & (a > .2) & (a < 1.7)]
        ends = np.concatenate([(a - L / 2)[sash], (a + L / 2)[sash]])
        lo, hi = (lo.max() if len(lo) else ends.min()), (hi.min() if len(hi) else ends.max())
        if hi - lo < .5 or hi - lo > 2.8: continue
        off = float(np.median(b[sash])); c = c + n * off
        if any(math.dist(c, o['c']) < .2 for o in out): continue
        out.append({'c': c.tolist(), 'a': (c + w * lo).round(3).tolist(), 'b': (c + w * hi).round(3).tolist()})
    for o in out: del o['c']
    return out


def swings(s):
    """Door swings at any angle: chains of short segments that fit a quarter circle, with the open leaf drawn from the centre to one end.
    -> [{'h': hinge, 'c': closed end, 'o': open end, 'r'}]"""
    d = s[:, 2:] - s[:, :2]; L = np.hypot(d[:, 0], d[:, 1]); I = np.nonzero(L < .26)[0]; key = lambda p: (round(p[0] / .012), round(p[1] / .012)); at = {}
    for i in I:
        for e in (0, 2): at.setdefault(key(s[i, e:e + 2]), []).append((i, e))
    def nexts(p, i):
        k = key(p); return [(j, e) for a in (-1, 0, 1) for b in (-1, 0, 1) for j, e in at.get((k[0] + a, k[1] + b), []) if j != i and math.dist(s[j, e:e + 2], p) < .013]
    used, chains = set(), []
    for i in I:
        if i in used: continue
        used.add(i); pts = [tuple(s[i, :2]), tuple(s[i, 2:])]
        for end in (1, 0):
            cur = i
            while True:
                p, q = (pts[-1], pts[-2]) if end else (pts[0], pts[1]); far = (pts[-6:][0] if end else pts[:6][-1]); v = np.subtract(p, far); best = None
                for j, e in nexts(p, cur):
                    if j in used: continue
                    o = tuple(s[j, 2 - e:4 - e]); w = np.subtract(o, p); cs = float(v @ w / (np.hypot(*v) * np.hypot(*w) + 1e-12))
                    if cs > .1 and (best is None or cs > best[0]): best = (cs, j, o)
                if best is None: break
                used.add(best[1]); cur = best[1]; pts.append(best[2]) if end else pts.insert(0, best[2])
        if len(pts) >= 5: chains.append(np.array(pts))
    long_ = s[L > .4]; out = []
    def leaf(c, e):   # a line drawn between hinge and end
        n = np.subtract(e, c); r = np.hypot(*n); n = n / r; a, b = long_[:, :2] - c, long_[:, 2:] - c
        off = np.maximum(np.abs(a[:, 0] * n[1] - a[:, 1] * n[0]), np.abs(b[:, 0] * n[1] - b[:, 1] * n[0])); t0, t1 = np.minimum(a @ n, b @ n), np.maximum(a @ n, b @ n)
        ok = (off < .07) & (t0 < .25) & (t1 > r - .2); return float((np.abs(t1 - r)[ok]).min()) if ok.any() else 9.
    def fit(p):
        A = np.c_[2 * p, np.ones(len(p))]; sol, *_ = np.linalg.lstsq(A, (p ** 2).sum(1), rcond=None); c = sol[:2]; r = math.sqrt(max(sol[2] + c @ c, 0))
        return c, r, np.abs(np.hypot(*(p - c).T) - r).max()
    for q in chains:
        if np.hypot(*(q.max(0) - q.min(0))) > 2.4: continue
        fits = [(f[2] + .004 * (i + j), f, q[i:len(q) - j]) for i in range(4) for j in range(4) if len(q) - i - j >= 5 for f in [fit(q[i:len(q) - j])] if .5 < f[1] < 1.25]
        if not fits: continue
        _, (c, r, err), p = min(fits, key=lambda f: f[0])
        if err > .05: continue
        a = np.unwrap(np.arctan2(p[:, 1] - c[1], p[:, 0] - c[0])); span = abs(a[-1] - a[0])
        if not math.radians(55) < span < math.radians(115): continue
        l0, l1 = leaf(c, p[0]), leaf(c, p[-1])
        if min(l0, l1) > .3: out.append({'h': c.round(3).tolist(), 'c': p[0].round(3).tolist(), 'o': p[-1].round(3).tolist(), 'r': round(r, 3), 'noleaf': True}); continue
        o, k = (p[0], p[-1]) if l0 <= l1 else (p[-1], p[0]); un = (k - c) / np.hypot(*(k - c))
        out.append({'h': c.round(3).tolist(), 'c': (c + un * r).round(3).tolist(), 'o': o.round(3).tolist(), 'r': round(r, 3), 'both': bool(max(l0, l1) < .3)})
    return out


def merge_windows(cross, sash):
    """Cross-marked windows first; the long classroom ribbons of 3F have no cross and come from the sash reader."""
    seen = [LineString([w['a'], w['b']]) for w in cross]
    return cross + [{'a': w['a'], 'b': w['b']} for w in sash if math.dist(w['a'], w['b']) > 1 and not any(g.distance(LineString([w['a'], w['b']])) < .15 for g in seen)]


def read_floor(fl):
    raw = D.segments(fl); res = {'walls': [], 'windows': [], 'doors': [d for d in swings(raw) if not d.get('noleaf')], 'shutters': [], 'columns': columns(raw)}
    for g in GRIDS:
        s = turn(raw, g)
        rects = [r for _, r in HU.axis_aligned_pairs(s)]
        polys = [box(*r).buffer(.004, join_style=2) for r in rects]; u = unary_union(polys)
        keep = [p for p in getattr(u, 'geoms', [u]) if p.area > .16 or max(p.bounds[2] - p.bounds[0], p.bounds[3] - p.bounds[1]) > 1.2]
        back = lambda p: turn(np.array([p]), -g)[0].round(3).tolist()
        for p in keep:
            q = affinity.rotate(p, -g, origin=(0, 0)).simplify(.004)
            res['walls'].append([[[round(v, 3) for v in t] for t in r.coords[:-1]] for r in (q.exterior, *q.interiors)])
        for w in HU.windows(fl, s): res['windows'].append({'a': back(w['a']), 'b': back(w['b'])})
        for w in shutters(s): res['shutters'].append({'a': back(w['a']), 'b': back(w['b']), 'g': g})
    res['windows'] = merge_windows(windows(raw), res['windows'])
    return fl, res


if __name__ == '__main__':
    from multiprocessing import Pool
    with Pool(5) as pool: out = dict(pool.map(read_floor, FLOORS, chunksize=1))
    for fl in FLOORS: print(fl, {k: len(v) for k, v in out[fl].items()})
    (D.B / 'walls.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))

"""Read the outlines and windows of the outer Heping buildings from their own floor plans (user 2026-12-25: 平面圖為準).

Output campuses/heping/buildings/<id>/walls.json, per storey: `outline` (outer faces; whatever is drawn round the building, so 1F
includes its steps), `windows` (outer and inner, straight walls only) in the building's local frame: metres, +u = east along the
building grid, +v = south. The origin is the page corner of the first sheet; scripts/heping_outer.py places it on the campus.
Sheets are registered on each other by their own line work (columns and stairs stand above each other).
Only needed again when a plan or a reading rule changes.
"""
import importlib.util, json, sys
from pathlib import Path
import numpy as np, cv2
import pymupdf as fitz

root = Path(__file__).resolve().parents[1]
B = root / 'campuses/heping/buildings'
sp = importlib.util.spec_from_file_location('huanyu_walls', root / 'scripts/extract-huanyu-walls.py'); hy = importlib.util.module_from_spec(sp); sp.loader.exec_module(hy)
A3 = .07056                 # 1:200 on A3: metres per point
A4 = A3 * 2 ** .5           # the same sheet printed on A4
# id -> (metres per point, page -> (u, v), reference sheet, sheets). Scales agree with the written dimensions.
NS = lambda x, y: (-y, x); SN = lambda x, y: (y, -x)
BUILDINGS = {
    '179221946': (A4 * 1.5, NS, '2F', ['B1', '1F', '2F', '3F', '4F', '5F']),                       # 文學大樓: 5.00 m bays
    '340553026': (A4 * 1.5, lambda x, y: (-x, -y), '4F', ['1F', '2F', '4F']),                      # 綜合大樓
    'art-building': (A4, lambda x, y: (x, y), '3F', ['1F', '2F', '3F', '4F']),                     # 藝術大樓
    '179221837': (18.0 / 251.2, SN, '2F', ['B1', '1F', '2F', '3F', '4F']),                         # 綜合館（愛閱館、特教大樓）: 18 x 37 m
    '179221838': (A3 * 2, SN, '4F', ['B1', '1F', '2F', '3F', '4F', '5F', '6F', '7F', '8F', '9F']),  # 活動中心: hall 26.8 x 29.0 m
    '179163373': (A3, NS, '3F', ['B1', '1F', '2F', '3F']),                                         # 體育館: 47.6 m
}
OWN_SCALE = {('179163373', '2F'): A4, ('179221838', '1F'): .12445, ('179221838', 'B1'): .12445}
# Newer sheets drawn the other way up and at their own scale (user 2027-01-01: 綜合館 B1 and 1F): metres per point and the page position of one column
# with its place in the frame of the other storeys. Both grids agree with the older sheets to 1 cm.
COLUMN = {('179221837', '1F'): (.063032, (685.29, 471.58), (.2175, 1.6)), ('179221837', 'B1'): (.047713, (558.78, 491.69), (20.52, 1.6))}
# Drawn, but not recognised: double doors whose leaves are filled shapes, a door with a dimension line along it, windows behind a stair; the roller shutter of the plant room.
ALSO = {('179221837', '1F'): {'doors': [((13.424, 5.728), (15.44, 5.728)), ((16.884, 16.249), (18.876, 16.249)), ((7.19, 13.607), (8.15, 13.607))], 'windows': [((37.633, 8.033), (37.633, 10.673)), ((37.633, 10.794), (37.633, 13.441))]},
        ('179221837', 'B1'): {'doors': [((25.64, 9.93), (25.64, 11.65)), ((22.72, 13.6), (24.15, 13.6))]}}
WALKABLE = ('179221837', '179221838')
DEBUG = None
Q = .05                     # outline raster, m


def raw(path):
    out = []
    for d in fitz.open(path)[0].get_drawings():
        c = d.get('color')
        if c and abs(c[0] - c[1]) < .01 and .6 < c[0] < .95: continue          # grey sheet frame
        for it in d['items']:
            if it[0] == 'l': pts = [it[1], it[2]]
            elif it[0] == 're': r = it[1]; pts = [r.tl, r.tr, r.br, r.bl, r.tl]
            elif it[0] == 'qu': q = it[1]; pts = [q.ul, q.ur, q.lr, q.ll, q.ul]
            elif it[0] == 'c':
                b = [np.array([q.x, q.y]) for q in it[1:]]
                pts = [fitz.Point(*(b[0] * (1 - t) ** 3 + 3 * b[1] * t * (1 - t) ** 2 + 3 * b[2] * t * t * (1 - t) + b[3] * t ** 3)) for t in np.linspace(0, 1, 9)]
            else: continue
            out += [(a.x, a.y, b.x, b.y) for a, b in zip(pts, pts[1:])]
    s = np.array(out, float); return s[np.hypot(s[:, 2] - s[:, 0], s[:, 3] - s[:, 1]) > 1e-3]


def local(bid, fl):
    if (bid, fl) in COLUMN:
        k, (x, y), (u, v) = COLUMN[bid, fl]; s = raw(B / bid / f'source/floor-{fl}.pdf'); return np.stack([u + (x - s[:, 0]) * k, v + (y - s[:, 1]) * k, u + (x - s[:, 2]) * k, v + (y - s[:, 3]) * k], 1)
    k, turn, *_ = BUILDINGS[bid]; k = OWN_SCALE.get((bid, fl), k); s = raw(B / bid / f'source/floor-{fl}.pdf') * k
    return np.stack([*turn(s[:, 0], s[:, 1]), *turn(s[:, 2], s[:, 3])], 1)


def lines(s, org, shape, q=Q):
    m = np.zeros(shape, np.uint8)
    for a in s: cv2.line(m, *[tuple(int(round((a[i + j] - org[j]) / q)) for j in (0, 1)) for i in (0, 2)], 1, 1)
    return m


def frame(s): lo = np.minimum(s[:, :2].min(0), s[:, 2:].min(0)) - .5; hi = np.maximum(s[:, :2].max(0), s[:, 2:].max(0)) + .5; return lo, (int((hi[1] - lo[1]) / Q), int((hi[0] - lo[0]) / Q))


def drawing(s):
    """Line work of the building only: the largest connected piece that is not the sheet border."""
    lo, shape = frame(s); m = cv2.morphologyEx(lines(s, lo, shape), cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    n, cl, st, _ = cv2.connectedComponentsWithStats(m, 8)
    ok = [j for j in range(1, n) if st[j][3] < .95 * shape[0] and st[j][2] < .95 * shape[1]]
    return lo, (cl == max(ok, key=lambda j: st[j][4])).astype(np.uint8)


def outline(lo, m):
    h = cv2.copyMakeBorder(m, 2, 2, 2, 2, cv2.BORDER_CONSTANT); cv2.floodFill(h, np.zeros((h.shape[0] + 2, h.shape[1] + 2), np.uint8), (0, 0), 2)
    solid = cv2.morphologyEx((h != 2).astype(np.uint8), cv2.MORPH_OPEN, np.ones((9, 9), np.uint8))
    out = []
    for r in cv2.findContours(solid, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0]:
        if cv2.contourArea(r) * Q * Q > 8: out.append(np.round((cv2.approxPolyDP(r, 2.2, True)[:, 0] - 2) * Q + lo, 2))
    return out


def offset(ref, m):
    """Shift (px) that brings line work m onto ref."""
    H, W = max(ref.shape[0], m.shape[0]) * 2, max(ref.shape[1], m.shape[1]) * 2
    f = [np.fft.rfft2(cv2.GaussianBlur(a.astype(np.float32), (3, 3), 0), (H, W)) for a in (ref, m)]
    c = np.fft.irfft2(f[0] * np.conj(f[1]), (H, W)); y, x = np.unravel_index(c.argmax(), c.shape)
    return np.array([x - W if x > W / 2 else x, y - H if y > H / 2 else y], float)


# Washrooms on the sheets [u0, v0, u1, v1]: sanitary ware is read there and the partitions are low (scripts/build-heping-rooms.py).
_C4, _C6 = [[15, 13.5, 21.7, 18.6], [45.5, 10.5, 51, 14.4]], [[17, 9.5, 24.5, 14.4]]
_M = [[16.5, 7.6, 18.1, 13.8], [16.8, 4.1, 20.4, 7.7], [16.8, 13.7, 20.4, 17.4]]
WASHROOMS = {'179221837': {'1F': [[17.6, 5.4, 20.4, 7.9]], '2F': _M, '3F': _M, '4F': _M},
             '179221838': {'1F': [[7.3, 6.4, 13.1, 14.3], [43.3, 62.2, 47.1, 64.2]], '2F': [[5, 19.9, 9.6, 23.9], [7.3, 62.3, 12.5, 69], [15, 66, 22.5, 69], [48.7, 65.7, 55, 71.4]],
                           '3F': [[9.8, 37.2, 14.6, 42.6], [9.8, 62.5, 14.6, 67.6]], '4F': _C4, '5F': [*_C4, [7.3, 62.2, 12.8, 69]], '6F': _C6,
                           '7F': [*_C6, [7.3, 62.2, 14, 69]], '8F': [[7.3, 62.2, 14, 69]]}}


def symbols(s, zones):
    """Free-standing square and round columns, and sanitary ware inside the washrooms: small groups of lines that touch each other."""
    P = np.round(np.vstack([s[:, :2], s[:, 2:]]) / .02).astype(int); n = len(s); ids = {}; par = list(range(n))
    def find(i):
        while par[i] != i: par[i] = par[par[i]]; i = par[i]
        return i
    for i, q in enumerate(map(tuple, P)):
        for d in ((0, 0), (1, 0), (0, 1), (1, 1), (-1, 0), (0, -1)):
            j = ids.get((q[0] + d[0], q[1] + d[1]))
            if j is not None: par[find(i % n)] = find(j)
        ids[q] = i % n
    groups = {}
    for i in range(n): groups.setdefault(find(i), []).append(i)
    col, rnd, ware = [], [], []
    for g in groups.values():
        a = s[g].reshape(-1, 2); lo, hi = a.min(0), a.max(0); w, h = hi - lo; c = (lo + hi) / 2; r = np.hypot(*(a - c).T)
        box = [round(float(v), 3) for v in (*lo, *hi)]
        if len(g) > 11 and .5 < w < 1.2 and abs(w - h) < .05 and np.ptp(r) < .03: rnd.append([round(float(c[0]), 3), round(float(c[1]), 3), round(float(w / 2), 3)])
        elif .22 < w < .85 and .22 < h < .85 and len(g) > 7 and any(z[0] < c[0] < z[2] and z[1] < c[1] < z[3] for z in zones): ware.append(box)
    H = s[(np.abs(s[:, 1] - s[:, 3]) < .01)]; H = np.stack([np.minimum(H[:, 0], H[:, 2]), H[:, 1], np.maximum(H[:, 0], H[:, 2])], 1)
    V = s[(np.abs(s[:, 0] - s[:, 2]) < .01)]; V = np.stack([V[:, 0], np.minimum(V[:, 1], V[:, 3]), np.maximum(V[:, 1], V[:, 3])], 1)
    for x0, y, x1 in H:
        d = x1 - x0
        if not .4 < d < 1.15: continue
        m = H[(np.abs(H[:, 0] - x0) < .03) & (np.abs(H[:, 2] - x1) < .03) & (H[:, 1] > y + .4) & (H[:, 1] < y + 1.15)]
        for _, y1, _ in m[:1]:
            if all(((np.abs(V[:, 0] - x) < .03) & (np.abs(V[:, 1] - y) < .03) & (np.abs(V[:, 2] - y1) < .03)).any() for x in (x0, x1)) and .7 < d / (y1 - y) < 1.43: col.append([round(float(v), 3) for v in (x0, y, x1, y1)])
    return {'columns': sorted(map(list, {tuple(c) for c in col})), 'rounds': rnd, 'ware': ware}


def inside(s, lo, hi):
    """Partitions, doors and slanted / curved wall lines of the buildings people can walk into (scripts/build-heping-rooms.py)."""
    c = hy.C; ox, oy = lo - 1; doors, leaves = [], []
    for turn in (0, 1):
        m = np.zeros((int((hi[1] - oy + 1) / c) + 2, int((hi[0] - ox + 1) / c) + 2), np.uint8)
        for _, r in hy.axis_aligned_pairs(s, exclude=leaves):
            x0, y0, x1, y1 = [int(round((q - o) / c)) for q, o in zip(r, (ox, oy, ox, oy))]; m[y0:y1 + 1, x0:x1 + 1] = 1
        n, cl, st, _ = cv2.connectedComponentsWithStats(m, 8)
        for i in range(1, n):
            if st[i, 4] * c * c < .3 and max(st[i, 2], st[i, 3]) * c < 1.1: m[cl == i] = 0
        if turn: break
        doors = hy.doors(s, m, (ox, oy)); found = set()                  # an open leaf standing along a wall is not part of that wall
        L = np.hypot(s[:, 2] - s[:, 0], s[:, 3] - s[:, 1])
        for d in doors:
            a, b = np.array(d['a'], float), np.array(d['b'], float); e = b - a; w = np.hypot(*e); e = e / w
            along = np.abs((s[:, 2] - s[:, 0]) * e[0] + (s[:, 3] - s[:, 1]) * e[1]) < .05 * L
            for p in (a, b):
                near = np.minimum(np.hypot(*(s[:, :2] - p).T), np.hypot(*(s[:, 2:] - p).T)) < .16
                found |= set(np.nonzero(along & near & (((L > .42 * w) & (L < .56 * w)) | ((L > .85 * w) & (L < 1.1 * w))))[0].tolist())
        leaves = sorted(found)
    return {'walls': hy.rects_from_mask(m, ox, oy), 'doors': doors}


def draw(out, s, d, lo, hi, k=36):
    """Reading aid only (never commit: it shows the sheet's own lines)."""
    P = lambda x, y: (int((x - lo[0]) * k), int((y - lo[1]) * k)); im = np.full((P(*hi)[1], P(*hi)[0], 3), 255, np.uint8)
    for r in d['walls']: cv2.rectangle(im, P(*r[:2]), P(*r[2:]), (170, 200, 255), -1)
    for u in range(int(lo[0]), int(hi[0]) + 1): cv2.line(im, P(u, lo[1]), P(u, hi[1]), (200, 200, 200) if u % 5 else (90, 200, 90), 1); cv2.putText(im, str(u), P(u, lo[1] + .4), 0, .4, (0, 120, 0), 1)
    for v in range(int(lo[1]), int(hi[1]) + 1): cv2.line(im, P(lo[0], v), P(hi[0], v), (200, 200, 200) if v % 5 else (90, 200, 90), 1); cv2.putText(im, str(v), P(lo[0], v), 0, .4, (0, 120, 0), 1)
    for a in s: cv2.line(im, P(*a[:2]), P(*a[2:]), (60, 60, 60), 1)
    for w in d['windows']: cv2.line(im, P(*w['a']), P(*w['b']), (220, 120, 0), 4)
    for q in d['doors']: cv2.line(im, P(*q['a']), P(*q['b']), (0, 140, 0), 5)
    cv2.imwrite(out, im)


def read(bid):
    _, _, ref, sheets = BUILDINGS[bid]; segs = {f: local(bid, f) for f in sheets}; dr = {f: drawing(s) for f, s in segs.items()}
    lo0, m0 = dr[ref]; zero = np.round(outline(lo0, m0)[0].min(0), 2); out = {}
    for f in sheets:
        lo, m = dr[f]; d = zero if (bid, f) in COLUMN else lo0 - lo + offset(m0, m) * Q
        s = segs[f] + np.tile(d, 2); o = [r + d for r in outline(lo, m)]
        out[f] = (s, o, lo + d, m)
    res = {}
    for f, (s, o, lo, m) in out.items():
        s = s - np.tile(zero, 2); lo = lo - zero; hi = lo + np.array(m.shape[::-1]) * Q
        k = (np.minimum(s[:, 0], s[:, 2]) > lo[0]) & (np.maximum(s[:, 0], s[:, 2]) < hi[0]) & (np.minimum(s[:, 1], s[:, 3]) > lo[1]) & (np.maximum(s[:, 1], s[:, 3]) < hi[1])
        res[f] = {'outline': [np.round(r - zero, 2).tolist() for r in o], 'windows': [{'a': w['a'], 'b': w['b']} for w in hy.windows(f, s[k])]}
        if bid in WALKABLE: res[f].update(inside(s[k], lo, hi)); res[f].update(symbols(s[k], WASHROOMS[bid].get(f, [])))
        for key, more in ALSO.get((bid, f), {}).items(): res[f][key] += [{'a': list(a), 'b': list(b)} for a, b in more]
        if DEBUG and bid in WALKABLE: draw(f'{DEBUG}/{bid}-{f}.png', s[k], res[f], lo, hi)
    return bid, res


if __name__ == '__main__':
    from multiprocessing import Pool
    DEBUG = next((a[6:] for a in sys.argv if a.startswith('debug=')), None); args = [a for a in sys.argv[1:] if '=' not in a]
    want = [b for b in BUILDINGS if not args or b in args]
    with Pool(4) as pool:
        for bid, res in pool.imap_unordered(read, want):
            (B / bid / 'walls.json').write_text(json.dumps({'basis': 'scripts/extract-heping-outer.py', **res}, ensure_ascii=False, separators=(',', ':')) + '\n')
            print(bid, {f: ([len(r) for r in d['outline']], len(d['windows'])) for f, d in res.items()}, flush=True)

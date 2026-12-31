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


def read(bid):
    _, _, ref, sheets = BUILDINGS[bid]; segs = {f: local(bid, f) for f in sheets}; dr = {f: drawing(s) for f, s in segs.items()}
    lo0, m0 = dr[ref]; zero = None; out = {}
    for f in sheets:
        lo, m = dr[f]; d = lo0 - lo + offset(m0, m) * Q
        s = segs[f] + np.tile(d, 2); o = [r + d for r in outline(lo, m)]
        out[f] = (s, o, lo + d, m)
    zero = np.round(out[ref][1][0].min(0), 2); res = {}
    for f, (s, o, lo, m) in out.items():
        s = s - np.tile(zero, 2); lo = lo - zero; hi = lo + np.array(m.shape[::-1]) * Q
        k = (np.minimum(s[:, 0], s[:, 2]) > lo[0]) & (np.maximum(s[:, 0], s[:, 2]) < hi[0]) & (np.minimum(s[:, 1], s[:, 3]) > lo[1]) & (np.maximum(s[:, 1], s[:, 3]) < hi[1])
        res[f] = {'outline': [np.round(r - zero, 2).tolist() for r in o], 'windows': [{'a': w['a'], 'b': w['b']} for w in hy.windows(f, s[k])]}
    return bid, res


if __name__ == '__main__':
    from multiprocessing import Pool
    want = [b for b in BUILDINGS if not sys.argv[1:] or b in sys.argv[1:]]
    with Pool(4) as pool:
        for bid, res in pool.imap_unordered(read, want):
            (B / bid / 'walls.json').write_text(json.dumps({'basis': 'scripts/extract-heping-outer.py', **res}, ensure_ascii=False, separators=(',', ':')) + '\n')
            print(bid, {f: ([len(r) for r in d['outline']], len(d['windows'])) for f, d in res.items()}, flush=True)

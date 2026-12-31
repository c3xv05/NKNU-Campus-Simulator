"""Read walls, windows and doors of the three Heping buildings round the roundabout from their own floor plans (user 2026-12-25:
平面圖為準). Same readers as Zhili / Huanyu; output campuses/heping/buildings/<osm>/walls.json in the building's local frame:
metres, +u = east along the building grid, +v = south, origin = centre of the main body.

Sheets are printed without a usable scale, so each plan is scaled by its own drawn outer faces (they agree with the written
dimensions: 83.2 m for 圖書館 / 教育大樓, 41.3 + 0.3 m by 18.9 + 0.3 m for 行政大樓).
"""
import importlib.util, json, sys
from pathlib import Path
import numpy as np, cv2
import pymupdf as fitz

root = Path(__file__).resolve().parents[1]
B = root / 'campuses/heping/buildings'


def load(name, file):
    sp = importlib.util.spec_from_file_location(name, root / 'scripts' / file); m = importlib.util.module_from_spec(sp); sp.loader.exec_module(m); return m


hy = load('huanyu_walls', 'extract-huanyu-walls.py'); zhili = hy.zhili
C = hy.C
LONG = 83.2                       # 圖書館 / 教育大樓, outer faces
ADM_L, ADM_D = 41.6, 19.2         # 行政大樓 main body, outer faces
# plan -> (sheet, outer faces on the page turned upright: x0, x1, y0, y1 of the main body in pt, orientation)
# orientation: lib = left is west; edu = left is east (sheet upside down); adm = the unrotated page has north to the right.
LIB, EDU, ADM = '179221553', '179221555', '179221556'
PLANS = {}


def raw(path):
    p = fitz.open(path)[0]; H = p.rect.height; out = []
    for d in p.get_drawings():
        c = d.get('color')
        if c and abs(c[0] - c[1]) < .01 and .8 < c[0] < .9: continue          # grey sheet frame
        for it in d['items']:
            if it[0] == 'l': pts = [it[1], it[2]]
            elif it[0] == 'qu': q = it[1]; pts = [q.ul, q.ur, q.lr, q.ll, q.ul]
            else: continue
            for a, b in zip(pts, pts[1:]): out.append((H - a.y, a.x, H - b.y, b.x))
    s = np.array(out, float); return s[np.hypot(s[:, 2] - s[:, 0], s[:, 3] - s[:, 1]) > 1e-3]


def local(s, osm, x0, x1, y0, y1):
    """Page points -> local metres; both page axes are scaled by the drawn body."""
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    X = lambda q: q - cx; Y = lambda q: q - cy
    if osm == ADM:
        k = ADM_L / (x1 - x0); j = ADM_D / (y1 - y0)
        return np.stack([Y(s[:, 1]) * j, -X(s[:, 0]) * k, Y(s[:, 3]) * j, -X(s[:, 2]) * k], 1)
    k = LONG / (x1 - x0); sg = 1 if osm == LIB else -1
    return sg * k * np.stack([X(s[:, 0]), Y(s[:, 1]), X(s[:, 2]), Y(s[:, 3])], 1)


# Main body on the turned page (pt): x0, x1, y0, y1. 行政大樓 only needs its east face (y1): depth and length share one scale.
def adm(x0, x1, y1): return x0, x1, y1 - ADM_D * (x1 - x0) / ADM_L, y1
PLANS = {
    LIB: {'B1': ('5-B', 67.2, 733.7, 377.8, 480.5), '1F': ('1-2', 67.2, 733.7, 377.8, 480.5), '2F': ('1-2', 66.7, 733.2, 89.3, 191.8),
          '3F': ('3-4', 67.2, 733.7, 377.8, 480.5), '4F': ('3-4', 66.7, 733.2, 89.3, 191.8), '5F': ('5-B', 66.7, 733.2, 89.3, 191.8)},
    EDU: {'B1': ('5-B', 66.7, 733.2, 400.3, 502.8), '1F': ('1-2', 66.7, 733.2, 400.3, 502.8), '2F': ('1-2', 66.7, 733.2, 114.0, 216.7),
          '3F': ('3-4', 66.7, 733.2, 400.3, 502.8), '4F': ('3-4', 66.7, 733.2, 114.0, 216.7), '5F': ('5-B', 66.7, 733.2, 114.0, 216.7)},
    ADM: {'B1': ('B', *adm(229.28, 948.56, 590.38)), '1F': ('1', *adm(169.88, 932.9, 609.1)), '2F': ('2', *adm(194.72, 914.18, 596.86)), '3F': ('3', *adm(171.5, 934.52, 603.88)),
          '4F': ('4', *adm(241.7, 961.16, 637.36)), '5F': ('5', *adm(260.24, 979.7, 612.7)), '6F': ('6', *adm(167.72, 930.74, 592.36)), '7F': ('7', *adm(247.1, 966.56, 595.42)),
          '8F': ('8', *adm(242.06, 961.52, 599.56)), '9F': ('9', *adm(208.04, 927.5, 584.98))},
}

def clip(s, r):
    m = (np.minimum(s[:, 0], s[:, 2]) > r[0]) & (np.maximum(s[:, 0], s[:, 2]) < r[2]) & (np.minimum(s[:, 1], s[:, 3]) > r[1]) & (np.maximum(s[:, 1], s[:, 3]) < r[3]); return s[m]


def segments(osm, fl):
    sheet, *body = PLANS[osm][fl]
    s = local(raw(B / osm / f'source/floor-{sheet}.pdf'), osm, *body)
    return clip(s, [-15, -23, 12, 23] if osm == ADM else [-44, -13, 44, 13])


def read_floor(key):
    osm, fl = key; s = segments(osm, fl)
    ox, oy = (-16., -24.) if osm == ADM else (-45., -14.)
    W, H = int(-2 * ox / C) + 2, int(-2 * oy / C) + 2; m = np.zeros((H, W), np.uint8)
    def fill(r, v):
        x0, y0, x1, y1 = [int(round((q - o) / C)) for q, o in zip(r, (ox, oy, ox, oy))]; m[max(0, y0):y1 + 1, max(0, x0):x1 + 1] = v
    for _, r in hy.axis_aligned_pairs(s): fill(r, 1)
    n, cl, st, _ = cv2.connectedComponentsWithStats(m, 8)
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] * C * C < .3 and max(st[i, cv2.CC_STAT_WIDTH], st[i, cv2.CC_STAT_HEIGHT]) * C < 1.1: m[cl == i] = 0
    return key, {'walls': hy.rects_from_mask(m, ox, oy), 'windows': hy.windows(fl, s), 'doors': hy.doors(s, m, (ox, oy))}


def draw(osm, fl, data, out, k=40):
    s = segments(osm, fl); lo = np.array([-14, -22] if osm == ADM else [-43, -11]); hi = -lo; hi[0] = 11 if osm == ADM else 43
    im = np.full((int((hi[1] - lo[1]) * k), int((hi[0] - lo[0]) * k), 3), 255, np.uint8); P = lambda x, y: (int((x - lo[0]) * k), int((y - lo[1]) * k))
    for r in data['walls']: cv2.rectangle(im, P(*r[:2]), P(*r[2:]), (170, 200, 255), -1)
    for a in s: cv2.line(im, P(*a[:2]), P(*a[2:]), (90, 90, 90), 1)
    for w in data['windows']: cv2.line(im, P(*w['a']), P(*w['b']), (220, 120, 0), 4)
    for d in data['doors']: cv2.line(im, P(*d['a']), P(*d['b']), (0, 140, 0), 5)
    cv2.imwrite(str(out), im)


if __name__ == '__main__':
    from multiprocessing import Pool
    want = sys.argv[1:]; keys = [(o, f) for o in PLANS for f in PLANS[o] if not want or o in want]
    with Pool() as pool: res = pool.map(read_floor, keys, chunksize=1)
    for osm in {o for o, _ in keys}:
        out = {'basis': 'scripts/extract-heping-walls.py', **{f: d for (o, f), d in res if o == osm}}
        (B / osm / 'walls.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n')
        for f, d in out.items():
            if f != 'basis': print(osm, f, {k: len(v) for k, v in d.items()})

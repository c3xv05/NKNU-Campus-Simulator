"""Read walls, windows and doors straight from the line work of the Gauss (物理系館／高斯大樓) floor plans, B1–7F (B1 added 2026-12-24).

2026-12-23 (user: 牆、門、窗一律以平面圖為準): walls are the double lines, windows are the drawn sash symbols (facade and corridor side)
and doors are the drawn swings; nothing is spaced evenly or cut by hand any more. Uses the symbol readers of the Huanyu and Zhili extractors.
Output (Zhili drawing metres, the frame of buildings/gauss/plan.json): buildings/gauss/walls.json.
"""
import importlib.util, json
from pathlib import Path
import numpy as np, cv2
import pymupdf as fitz

root = Path(__file__).resolve().parents[1]
B = root / 'buildings/gauss'
_sp = importlib.util.spec_from_file_location('huanyu_walls', root / 'scripts/extract-huanyu-walls.py')
hy = importlib.util.module_from_spec(_sp); _sp.loader.exec_module(hy)

plan = json.loads((B / 'plan.json').read_text())
F = plan['drawingToZhiliMetres']; MP = F['metresPerPixel']; K = 110.0 / 72.0
# Page offsets (px) of every sheet, from matching the west lift, the central lifts and the 乙, 丙, 丁 stairs with the 3F sheet (±3 cm).
OFFSETS = {k: tuple(v) for k, v in plan['floorOffsets']['v'].items()}
FLOORS = ['B1', '1F', '2F', '3F', '4F', '5F', '6F', '7F']
C = hy.C
AREA = (-70.0, 24.0, 4.0, 73.0)

# Line work that is not wall, on every floor: stair treads and halls, lift cars, toilet stalls (built from the measured layout).
CORES = [[-61.65, 30.72, -55.4, 33.4], [-54.85, 58.0, -52.55, 63.45], [-6.2, 58.0, -3.55, 63.45], [-33.25, 48.65, -30.55, 54.5]]
TOILETS = [[-61.65, 52.05, -56.05, 54.8], [-61.65, 57.5, -55.5, 60.25], [-3.15, 57.95, .12, 61.65]]
TOILET_NE = {'low': [-3.15, 51.15, .12, 55.0], 'high': [-3.15, 48.95, .12, 55.0]}   # 1F–3F two basins and three stalls; 4F–7F one stall more
TOILETS_B1 = [[-61.80, 52.05, -56.10, 54.36], [-56.20, 52.70, -55.36, 54.36], [-61.80, 54.60, -56.78, 57.38], [-56.55, 55.90, -55.44, 57.38]]   # the B1 toilets have their own layout
NOT_WALL = {
    'B1': [*TOILETS_B1, [-70, 24, -64.7, 73], [-18.75, 49.35, -13.9, 54.45], [-24.0, 49.6, -18.3, 51.3], [-52, 66.7, 4, 73], [-26, 24, -16, 48.2], [.5, 24, 4, 73], [-60.7, 30.7, -60.1, 33.4],
           [-54.6, 62.3, -53.5, 62.6], [-5.6, 62.1, -4.7, 62.4], [-32.0, 49.8, -30.4, 50.1]],
    '1F': [TOILET_NE['low'], [-70, 24, -64.6, 73], [-70, 61.0, -55.55, 73], [-70, 55.15, -62.15, 57.2], [-52.2, 24, -30.2, 33.4], [-39.4, 24, -16.1, 45.9], [-33.2, 45.0, -14.1, 48.2],
           [-16.1, 33.9, -14.1, 41.2], [-13.6, 34.0, .3, 48.7], [-33.2, 64.3, -25.4, 73], [-52, 66.65, 4, 73], [-5.2, 49.2, -1.6, 52.0], [-15, 41.4, -14.1, 43.4]],
    '2F': [TOILET_NE['low'], [-59, 24, -52, 29.9], [-45.7, 40.1, -16, 48.2], [-48.9, 43.1, -45.5, 45.4], [-16.3, 24, 4, 48.3], [-6.2, 48.4, 4, 50.7], [-6.2, 50, -3.55, 52.1],
           [-61.7, 55.1, -59.45, 57.2], [-39.5, 64.05, -18.9, 73], [-36.6, 61.6, -22.3, 73]],
    '3F': [TOILET_NE['low'], [-52.2, 24, -37, 33.4], [-43.8, 33.8, -37, 42.5], [-45.6, 40.0, -37, 45.4], [-6.15, 49.0, .1, 50.7], [-6.15, 50.7, -3.55, 54.6], [-61.7, 55.1, -59.45, 57.2],
           [-33.2, 61.6, -25.5, 63.6], [-52, 64.2, -6.6, 73], [-70, 66.6, 4, 73], [-55, 64.3, -52.4, 73], [-6.3, 64.3, 4, 73], [-39.5, 24, -33.4, 48.3], [-25.2, 24, -19.4, 48.3]],
    '4F': [TOILET_NE['high'], [-61.7, 55.1, -59.45, 57.2], [-33.2, 46.4, -25.4, 48.2], [-52, 64.2, -6.6, 73]],
    '5F': [TOILET_NE['high'], [-61.7, 55.1, -59.45, 57.2], [-37, 24, -16, 45.7], [-33.2, 46.0, -19.0, 48.2], [-36.6, 64.1, -22.1, 65.8], [-70, 66.6, 4, 73], [-63.9, 49.0, -62.3, 51.7]],
    '6F': [TOILET_NE['high'], [-61.7, 55.1, -59.45, 57.2], [-33.3, 64.2, -25.4, 73]],
    '7F': [TOILET_NE['high'], [-61.7, 55.1, -59.45, 57.2], [-33.3, 64.2, -25.4, 73]],
}


def segments(fl):
    ox, oy = OFFSETS[fl[0]]; page = fitz.open(B / f'source/floor-{fl[0]}.pdf')[0]; H = page.rect.height
    tf = lambda q: (((H - q.y) * K + ox - F['pixelX']) * MP + F['zhiliX'], (q.x * K + oy - F['pixelY']) * MP + F['zhiliY'])
    out = []
    for d in page.get_drawings():
        for it in d['items']:
            pts = []
            if it[0] == 'l': pts = [it[1], it[2]]
            elif it[0] == 'qu': q = it[1]; pts = [q.ul, q.ur, q.lr, q.ll, q.ul]
            elif it[0] == 're': r = it[1]; pts = [r.tl, r.tr, r.br, r.bl, r.tl]
            elif it[0] == 'c':
                P = it[1:5]
                pts = [fitz.Point(*[(1 - t) ** 3 * P[0][i] + 3 * (1 - t) ** 2 * t * P[1][i] + 3 * (1 - t) * t * t * P[2][i] + t ** 3 * P[3][i] for i in (0, 1)]) for t in np.linspace(0, 1, 25)]
            out += [(*tf(a), *tf(b)) for a, b in zip(pts, pts[1:])]
    s = np.array(out); x, y = s[:, ::2], s[:, 1::2]
    keep = (x.min(1) > AREA[0]) & (x.max(1) < AREA[2]) & (y.min(1) > AREA[1]) & (y.max(1) < AREA[3]) & (np.hypot(x[:, 1] - x[:, 0], y[:, 1] - y[:, 0]) > 1e-4)
    return s[keep]


def read_floor(fl):
    s = segments(fl); ox, oy = AREA[0] - 1, AREA[1] - 1
    m = np.zeros((int((AREA[3] - oy + 1) / C), int((AREA[2] - ox + 1) / C)), np.uint8)
    def fill(r, v):
        x0, y0, x1, y1 = [int(round((q - o) / C)) for q, o in zip(r, (ox, oy, ox, oy))]
        m[max(0, y0):y1 + 1, max(0, x0):x1 + 1] = v
    for _, r in hy.axis_aligned_pairs(s): fill(r, 1)
    for r in CORES + ([] if fl == 'B1' else TOILETS) + NOT_WALL[fl]: fill(r, 0)
    n, cl, st, _ = cv2.connectedComponentsWithStats(m, 8)   # text strokes and fixtures
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] * C * C < .3 and max(st[i, cv2.CC_STAT_WIDTH], st[i, cv2.CC_STAT_HEIGHT]) * C < 1.2: m[cl == i] = 0
    return fl, {'walls': hy.rects_from_mask(m, ox, oy), 'windows': [w for w in hy.windows(fl, s) if not (fl == '1F' and abs(w['a'][0] - w['b'][0]) < .05 and -29.5 < w['a'][0] < -29.1)],   # 1F: where the leaves of the 玄關 doors meet
                'doors': hy.doors(s, m, (ox, oy))}


if __name__ == '__main__':
    from multiprocessing import Pool
    with Pool(4) as pool: out = dict(pool.map(read_floor, FLOORS, chunksize=1))
    for fl in FLOORS: print(fl, {k: len(v) for k, v in out[fl].items()})
    (B / 'walls.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))

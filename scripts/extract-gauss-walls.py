"""Read walls and doors straight from the vector line work of the Gauss (物理系館) floor-plan PDFs (1F–3F).

Reuses the double-line wall + quarter-circle swing-arc door extraction from scripts/extract-zhili-walls.py,
tuned for Gauss's 1:200 CAD sheets (axis-aligned walls, filtering Chinese text strokes and auditorium seating).
Output (Zhili drawing metres, buildings/gauss/plan.json frame): buildings/gauss/walls.json.
"""
import json, math
from pathlib import Path
import numpy as np, cv2
import pymupdf as fitz
from shapely.geometry import Polygon, box, Point, LineString
from shapely.ops import unary_union

root = Path(__file__).resolve().parents[1]
B = root / 'buildings/gauss'
plan = json.loads((B / 'plan.json').read_text())
off = plan['floorOffsets']['v']
MP = plan['drawingToZhiliMetres']['metresPerPixel']
PX0 = plan['drawingToZhiliMetres']['pixelX']
PY0 = plan['drawingToZhiliMetres']['pixelY']
ZX0 = plan['drawingToZhiliMetres']['zhiliX']
ZY0 = plan['drawingToZhiliMetres']['zhiliY']
K_SCALE = 110.0 / 72.0

FLOORS = ['1F', '2F', '3F']
KEY = {'1F': '1', '2F': '2', '3F': '3'}
PAIR_MIN, PAIR_MAX, OVERLAP_MIN = .06, .45, .28
C = .025


def page_of(fl):
    k = KEY[fl]
    ox, oy = off[k]
    page = fitz.open(B / f'source/floor-{k}.pdf')[0]
    H_pt = page.rect.height
    def tf(q):
        vx = (H_pt - q.y) * K_SCALE + ox
        vy = q.x * K_SCALE + oy
        return ((vx - PX0) * MP + ZX0, (vy - PY0) * MP + ZY0)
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
                pts = [fitz.Point(*[(1 - t) ** 3 * P[0][i] + 3 * (1 - t) ** 2 * t * P[1][i] + 3 * (1 - t) * t * t * P[2][i] + t ** 3 * P[3][i] for i in (0, 1)]) for t in np.linspace(0, 1, 33)]
            for a_, b_ in zip(pts, pts[1:]):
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


def axis_aligned_pairs(s, minlen=.30, exclude=()):
    """Parallel overlapping horizontal/vertical pairs (all Gauss interior walls are axis-aligned)."""
    L, th, u, n, o, ta, tb = geometry(s)
    # Keep only nearly horizontal (0 / pi) or vertical (pi/2) lines within 2 degrees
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


def repeating_lines(s):
    """Lines belonging to a regular parallel grid (stair treads, balcony tiles, auditorium seating)."""
    L, th, u, n, o, ta, tb = geometry(s)
    idx = np.nonzero(L >= .22)[0]
    step = math.radians(1); bk = np.round(th / step).astype(int) % 180
    drop = set()
    for b in np.unique(bk[idx]):
        I = idx[bk[idx] == b]
        if len(I) < 5: continue
        ref = b * step; ur = np.array([math.cos(ref), math.sin(ref)]); nr = np.array([-ur[1], ur[0]])
        oo = ((s[I, :2] + s[I, 2:]) / 2) @ nr; t1 = s[I, :2] @ ur; t2 = s[I, 2:] @ ur
        a0, a1 = np.minimum(t1, t2), np.maximum(t1, t2)
        order = np.argsort(oo); I, oo, a0, a1 = I[order], oo[order], a0[order], a1[order]
        for i in range(len(I)):
            ov = (np.minimum(a1[i], a1) - np.maximum(a0[i], a0)) >= .4 * np.minimum(a1[i] - a0[i], a1 - a0)
            ov &= (np.abs(oo - oo[i]) <= 2.5) & (np.abs(oo - oo[i]) >= .08)
            if ov.sum() >= 5:
                ds = np.diff(np.sort(oo[ov | (np.arange(len(I)) == i)]))
                ds = ds[(ds >= .08) & (ds <= .65)]
                if len(ds) >= 4:
                    med = np.median(ds)
                    if (np.abs(ds - med) <= .04).sum() >= 4:
                        drop.add(int(I[i]))
    return drop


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
    k = KEY[fl]
    pl_fl = next(f for f in plan['floors'] if f['key'] == k)
    outline = Polygon(pl_fl['outline']).buffer(0)
    s = segments(fl)
    bb = outline.buffer(.8)
    b0, b1, b2, b3 = bb.bounds
    in_bb = (np.maximum(s[:, 0], s[:, 2]) >= b0) & (np.minimum(s[:, 0], s[:, 2]) <= b2) & \
            (np.maximum(s[:, 1], s[:, 3]) >= b1) & (np.minimum(s[:, 1], s[:, 3]) <= b3)
    s = s[in_bb]

    rep = repeating_lines(s)
    prs = axis_aligned_pairs(s, minlen=.30, exclude=rep)

    allb = outline.buffer(.6).bounds
    ox, oy = allb[0], allb[1]
    W = int((allb[2] - allb[0]) / C) + 2
    H = int((allb[3] - allb[1]) / C) + 2
    def to_px(p): return [int(round((p[0] - ox) / C)), int(round((p[1] - oy) / C))]

    wmask = np.zeros((H, W), np.uint8)
    for _, r in prs:
        p0 = to_px(r[:2]); p1 = to_px(r[2:])
        x0, x1 = max(0, min(p0[0], p1[0])), min(W - 1, max(p0[0], p1[0]))
        y0, y1 = max(0, min(p0[1], p1[1])), min(H - 1, max(p0[1], p1[1]))
        wmask[y0:y1 + 1, x0:x1 + 1] = 1

    # Remove tiny isolated components (remaining Chinese text / 101 seating ticks): keep if span >= 1.1m or area >= 0.55m2
    n, cl, st, _ = cv2.connectedComponentsWithStats(wmask, 8)
    for i in range(1, n):
        area = st[i, cv2.CC_STAT_AREA] * C * C
        span = max(st[i, cv2.CC_STAT_WIDTH], st[i, cv2.CC_STAT_HEIGHT]) * C
        if span < 1.1 and area < 0.55:
            wmask[cl == i] = 0

    wall_rects = rects_from_mask(wmask, ox, oy)
    print(f'{fl}: segs={len(s)}, repeating={len(rep)}, pairs={len(prs)}, wall_rects={len(wall_rects)}, area={wmask.sum()*C*C:.1f}m2')
    return s, wmask, wall_rects, (ox, oy, W, H), outline


if __name__ == '__main__':
    scratch = Path('/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/67ba01c2-8b3a-4fdd-82be-f991a7f57f82/scratch')
    out_data = {}
    for fl in FLOORS:
        s, wmask, wall_rects, (ox, oy, W, H), outline = extract_floor(fl)
        out_data[fl] = {'walls': wall_rects}
        vis = np.full((H, W, 3), 248, np.uint8)
        def to_px(p): return (int(round((p[0] - ox) / C)), int(round((p[1] - oy) / C)))
        for seg in s:
            cv2.line(vis, to_px(seg[:2]), to_px(seg[2:]), (215, 215, 215), 1)
        vis[wmask > 0] = (50, 50, 210)
        cv2.polylines(vis, [np.array([to_px(q) for q in outline.exterior.coords], np.int32)], True, (220, 120, 40), 2)
        vis2 = cv2.resize(vis, (W // 2, H // 2), interpolation=cv2.INTER_AREA)
        cv2.imwrite(str(scratch / f'gauss-vec2-{fl}.png'), vis2)
    (B / 'walls.json').write_text(json.dumps(out_data, ensure_ascii=False, separators=(',', ':')))
    print('Wrote buildings/gauss/walls.json')

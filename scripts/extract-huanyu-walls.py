"""Read walls straight from the vector line work of the Huanyu (化學系館／寰宇大樓) floor-plan PDFs (1F–3F).

Reuses the double-line axis-aligned wall extraction from scripts/extract-gauss-walls.py,
tuned for Huanyu's 1:300 CAD sheets (S = 0.0254 / 72 * 300 m/pt, 90° rotated into the Zhili drawing frame).
Output (Zhili drawing metres): buildings/huanyu/walls.json.
"""
import json, math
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
    '1': (-2.16, +7.84),
    '2': (0.0, 0.0),
    '3': (-7.76, -6.64),
}

FLOORS = ['1F', '2F', '3F']
KEY = {'1F': '1', '2F': '2', '3F': '3'}
PAIR_MIN, PAIR_MAX, OVERLAP_MIN = .06, .48, .25
C = .025  # 2.5 cm extraction grid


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


def repeating_lines(s):
    """Lines belonging to a regular parallel grid (stair treads, balcony/deck tiles, toilet tile hatch)."""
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
            ov &= (np.abs(oo - oo[i]) <= 3.0) & (np.abs(oo - oo[i]) >= .08)
            if ov.sum() >= 5:
                ds = np.diff(np.sort(oo[ov | (np.arange(len(I)) == i)]))
                ds = ds[(ds >= .08) & (ds <= 1.0)]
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
    s = segments(fl)
    # Bounding box covering all of Huanyu in Zhili drawing metres (excluding title text in lower-right)
    # Title text '化學系館 X層平面圖 S:1/300' is around zx in [-35..-10], zy in [10..26] on 1F/2F/3F
    ox, oy = -65.0, -32.0
    W = int(90.0 / C) + 2   # zx in [-65 .. +25]
    H = int(60.0 / C) + 2   # zy in [-32 .. +28]

    rep = repeating_lines(s)
    prs = axis_aligned_pairs(s, minlen=.28, exclude=rep)

    def to_px(p): return [int(round((p[0] - ox) / C)), int(round((p[1] - oy) / C))]
    wmask = np.zeros((H, W), np.uint8)
    for _, r in prs:
        p0 = to_px(r[:2]); p1 = to_px(r[2:])
        x0, x1 = max(0, min(p0[0], p1[0])), min(W - 1, max(p0[0], p1[0]))
        y0, y1 = max(0, min(p0[1], p1[1])), min(H - 1, max(p0[1], p1[1]))
        if x1 >= x0 and y1 >= y0:
            wmask[y0:y1 + 1, x0:x1 + 1] = 1

    # Remove tiny isolated components (Chinese text strokes / fixture ticks)
    n, cl, st, _ = cv2.connectedComponentsWithStats(wmask, 8)
    for i in range(1, n):
        area = st[i, cv2.CC_STAT_AREA] * C * C
        span = max(st[i, cv2.CC_STAT_WIDTH], st[i, cv2.CC_STAT_HEIGHT]) * C
        if span < 0.9 and area < 0.45:
            wmask[cl == i] = 0

    wall_rects = rects_from_mask(wmask, ox, oy)
    print(f'{fl}: segs={len(s)}, repeating={len(rep)}, pairs={len(prs)}, wall_rects={len(wall_rects)}, area={wmask.sum()*C*C:.1f}m2')
    return s, wmask, wall_rects, (ox, oy, W, H)


if __name__ == '__main__':
    scratch = Path('/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/97a818a5-7f63-4f1b-b00a-5268d678fc1d/scratch')
    scratch.mkdir(parents=True, exist_ok=True)
    out_data = {
        'scale': S,
        'center': [CX, CY],
        'offsets': OFFSETS,
    }
    for fl in FLOORS:
        s, wmask, wall_rects, (ox, oy, W, H) = extract_floor(fl)
        out_data[fl] = {'walls': wall_rects}
        # Render annotated inspection image with 5 m coordinate grid
        vis = np.full((H, W, 3), 248, np.uint8)
        def to_px(p): return (int(round((p[0] - ox) / C)), int(round((p[1] - oy) / C)))
        # 5 m grid lines
        for gx in range(-65, 26, 5):
            cv2.line(vis, to_px((gx, oy)), to_px((gx, oy + H * C)), (230, 235, 240), 1)
        for gy in range(-30, 29, 5):
            cv2.line(vis, to_px((ox, gy)), to_px((ox + W * C, gy)), (230, 235, 240), 1)
        for seg in s:
            cv2.line(vis, to_px(seg[:2]), to_px(seg[2:]), (195, 195, 195), 1)
        vis[wmask > 0] = (40, 40, 210)
        vis2 = cv2.resize(vis, (W // 3, H // 3), interpolation=cv2.INTER_AREA)
        # Draw coordinate labels on downscaled image
        for gx in range(-60, 25, 10):
            px_x = int(round((gx - ox) / C / 3))
            cv2.putText(vis2, f'x={gx}', (px_x + 2, 16), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (100, 100, 100), 1)
        for gy in range(-30, 26, 10):
            px_y = int(round((gy - oy) / C / 3))
            cv2.putText(vis2, f'y={gy}', (4, px_y - 3), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (100, 100, 100), 1)
        cv2.imwrite(str(scratch / f'huanyu-vec-{fl}.png'), vis2)
    (B / 'walls.json').write_text(json.dumps(out_data, ensure_ascii=False, separators=(',', ':')))
    print('Wrote buildings/huanyu/walls.json')

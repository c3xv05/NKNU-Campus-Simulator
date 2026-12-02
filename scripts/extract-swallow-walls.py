"""Read walls straight from the vector line work of the Swallow Restaurant (歸燕食巢) floor-plan PDFs (B1–4F).

Uses the exact 5760 x 2060 cm (5750 x 2050 cm on B1) dimension lines on each CAD sheet to map
every floor into the shared Swallow drawing coordinate frame (metres, centered on the 57.6 x 20.6 m
main body A–C x axes 1–10; dx in [-28.8, +28.8] SW->NE, dy in [-10.3, +10.3] NW front->SE back).
Output (Swallow drawing metres): buildings/swallow-restaurant/walls.json.
"""
import json, math
from pathlib import Path
import numpy as np, cv2
import pymupdf as fitz

root = Path(__file__).resolve().parents[1]
B = root / 'buildings/swallow-restaurant'

# Per-floor exact calibration measured from each PDF's 5760x2060 cm (B1: 5750x2050 cm) dimension lines:
# (filename, raw_y0_axis10, raw_y1_axis1, raw_x0_axisC, raw_x1_axisA, width_m, depth_m, clip_rect_pt)
# Clip rect excludes page border, dimension lines, title block and notes outside the plan geometry.
SHEETS = {
    '3F': ('floor-3F.pdf', 127.72, 731.80, 148.80, 363.60, 57.60, 20.60, (95, 115, 395, 745)),
    '4F': ('floor-4F.pdf', 117.88, 660.04, 231.84, 424.56, 57.60, 20.60, (175, 105, 455, 675)),
}

# 2026-12 user-supplied landscape sheets (B1/1F/2F): page points = (xm + dx*s, ym + dy*s), s measured from the
# 5750/5760 cm axis dimension lines; dy grows towards the back (page down). Geometry is kept only inside the
# include rectangles (local metres) so dimension lines, the dashed 1F colonnade on B1 and the notes stay out.
LANDSCAPE = {
    'B1': ('floor-B1.pdf', 9.499, 393.14, 322.62, [(-29.5, -10.75, 29.3, 10.75), (28.6, -15.0, 39.0, -2.9)]),
    '1F': ('floor-1F.pdf', 9.47, 404.34, 341.558, [(-29.6, -16.8, 29.6, 10.75), (-8.0, 10.3, 8.0, 13.6)]),
    '2F': ('floor-2F.pdf', 9.338, 433.1, 327.9, [(-29.6, -14.0, 29.6, 10.75), (-4.5, 10.3, 4.5, 12.6)]),
}

FLOORS = ['B1', '1F', '2F', '3F', '4F']
PAIR_MIN, PAIR_MAX, OVERLAP_MIN = .06, .48, .25
C = .025  # 2.5 cm extraction grid


def page_of(fl):
    fname, y0, y1, x0, x1, wm, hm, clip = SHEETS[fl]
    ym, xm = (y0 + y1) / 2.0, (x0 + x1) / 2.0
    sy, sx = wm / (y1 - y0), hm / (x1 - x0)
    page = fitz.open(B / 'source' / fname)[0]
    def tf(q):
        return ((ym - q.y) * sy, (q.x - xm) * sx)
    return page, tf, clip


def landscape_segments(fl):
    fname, sc, xm, ym, keep = LANDSCAPE[fl]
    page = fitz.open(B / 'source' / fname)[0]
    inside = lambda p: any(r[0] <= p[0] <= r[2] and r[1] <= p[1] <= r[3] for r in keep)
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
                a = ((a_.x - xm) / sc, (a_.y - ym) / sc); b = ((b_.x - xm) / sc, (b_.y - ym) / sc)
                if inside(a) and inside(b): out.append((*a, *b))
    s = np.array(out, dtype=float)
    L = np.hypot(s[:, 2] - s[:, 0], s[:, 3] - s[:, 1])
    return s[L > 1e-4]


def segments(fl):
    if fl in LANDSCAPE: return landscape_segments(fl)
    page, tf, clip = page_of(fl)
    cx0, cy0, cx1, cy1 = clip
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
                if not (cx0 <= a_.x <= cx1 and cy0 <= a_.y <= cy1 and cx0 <= b_.x <= cx1 and cy0 <= b_.y <= cy1):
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
    ox, oy = -32.0, -21.0
    W = int(74.0 / C) + 2   # dx in [-32 .. +42] (covers B117 east wing to +38.3)
    H = int(38.0 / C) + 2   # dy in [-21 .. +17] (covers D' porch -19 to south steps +15)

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

    # Remove tiny isolated components (text strokes / fixture ticks)
    n, cl, st, _ = cv2.connectedComponentsWithStats(wmask, 8)
    for i in range(1, n):
        area = st[i, cv2.CC_STAT_AREA] * C * C
        span = max(st[i, cv2.CC_STAT_WIDTH], st[i, cv2.CC_STAT_HEIGHT]) * C
        if span < 0.75 and area < 0.35:
            wmask[cl == i] = 0

    wall_rects = rects_from_mask(wmask, ox, oy)
    print(f'{fl}: segs={len(s)}, repeating={len(rep)}, pairs={len(prs)}, wall_rects={len(wall_rects)}, area={wmask.sum()*C*C:.1f}m2')
    return s, wmask, wall_rects, (ox, oy, W, H)


if __name__ == '__main__':
    import os, tempfile
    scratch = Path(os.environ.get('SWALLOW_DEBUG_DIR', Path(tempfile.gettempdir()) / 'swallow_vec'))
    scratch.mkdir(parents=True, exist_ok=True)
    out_data = {'sheets': {**{k: list(v[:7]) for k, v in SHEETS.items()}, **{k: ['landscape', *v[:4]] for k, v in LANDSCAPE.items()}}}
    for fl in FLOORS:
        s, wmask, wall_rects, (ox, oy, W, H) = extract_floor(fl)
        out_data[fl] = {'walls': wall_rects}
        vis = np.full((H, W, 3), 248, np.uint8)
        def to_px(p): return (int(round((p[0] - ox) / C)), int(round((p[1] - oy) / C)))
        for gx in range(-30, 42, 5):
            cv2.line(vis, to_px((gx, oy)), to_px((gx, oy + H * C)), (230, 235, 240), 1)
        for gy in range(-20, 17, 5):
            cv2.line(vis, to_px((ox, gy)), to_px((ox + W * C, gy)), (230, 235, 240), 1)
        # Draw main 57.6 x 20.6 m reference box in light green
        cv2.rectangle(vis, to_px((-28.8, -10.3)), to_px((28.8, 10.3)), (120, 210, 120), 2)
        for seg in s:
            cv2.line(vis, to_px(seg[:2]), to_px(seg[2:]), (195, 195, 195), 1)
        vis[wmask > 0] = (40, 40, 210)
        vis2 = cv2.resize(vis, (W // 2, H // 2), interpolation=cv2.INTER_AREA)
        for gx in range(-30, 42, 5):
            px_x = int(round((gx - ox) / C / 2))
            cv2.putText(vis2, f'{gx}', (px_x + 2, 14), cv2.FONT_HERSHEY_SIMPLEX, 0.38, (90, 90, 90), 1)
        for gy in range(-20, 17, 5):
            px_y = int(round((gy - oy) / C / 2))
            cv2.putText(vis2, f'{gy}', (4, px_y - 3), cv2.FONT_HERSHEY_SIMPLEX, 0.38, (90, 90, 90), 1)
        cv2.imwrite(str(scratch / f'swallow-vec-{fl}.png'), vis2)
    (B / 'walls.json').write_text(json.dumps(out_data, ensure_ascii=False, separators=(',', ':')))
    print('Wrote buildings/swallow-restaurant/walls.json')

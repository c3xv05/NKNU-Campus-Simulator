"""Read walls straight from the vector line work of Bio A (生物科技館) and Bio B (生物教學大樓) floor plans (1F–3F).

Uses the shared biology drawing frame (scripts/biology_drawing.py) so every coordinate is in
metres relative to the S05 T-stem joint (u = A→B along -north, v = S01→S05 along -east).
Outputs:
- buildings/bio-a/walls.json
- buildings/bio-b/walls.json
"""
import json, math, sys
from pathlib import Path
import numpy as np, cv2
import pymupdf as fitz

sys.path.insert(0, str(Path(__file__).resolve().parent))
import biology_drawing as D

root = Path(__file__).resolve().parents[1]

# Per-floor PDF page offsets (pt) relative to floor-1.pdf, verified from elevator shaft X-diagonals (< 0.5 cm).
OFFSETS = {
    'bio-a': {
        '1': (0.0, 0.0),
        '2': (-2.880, -22.080),
        '3': (+70.320, +8.640),
    },
    'bio-b': {
        '1': (0.0, 0.0),
        '2': (-12.960, +75.240),
        '3': (0.000, -0.600),
    },
}

# Bounding boxes in drawing metres covering each building (excluding title text / dimension lines / link plaza).
BOUNDS = {
    'bio-a': (-40.0, -36.0, -8.0, 14.0),   # u in [-40..-8], v in [-36..+14] (HALL_A_END u ≈ -9.65)
    'bio-b': (8.0, -36.0, 50.0, 14.0),     # u in [+8..+50], v in [-36..+14] (HALL_B_END u ≈ +9.68)
}

FLOORS = ['1F', '2F', '3F']
KEY = {'1F': '1', '2F': '2', '3F': '3'}
PAIR_MIN, PAIR_MAX, OVERLAP_MIN = .06, .48, .22
C = .025  # 2.5 cm extraction grid


def tf_point(bname, fl_key, q):
    ox, oy = OFFSETS[bname][fl_key]
    px, py = q.x - ox, q.y - oy
    if bname == 'bio-a':
        return D.Frame([0, 0], [0, 0], [0, 0]).local_a(px, py)
    return D.Frame([0, 0], [0, 0], [0, 0]).local_b(px, py)


def segments(bname, fl):
    k = KEY[fl]
    page = fitz.open(root / f'buildings/{bname}/source/floor-{k}.pdf')[0]
    u0, v0, u1, v1 = BOUNDS[bname]
    out = []
    for d in page.get_drawings():
        for it in d['items']:
            pts = []
            if it[0] == 'l': pts = [it[1], it[2]]
            elif it[0] == 'qu': q = it[1]; pts = [q.ul, q.ur, q.lr, q.ll, q.ul]
            elif it[0] == 're': r = it[1]; pts = [r.tl, r.tr, r.br, r.bl, r.tl]
            elif it[0] == 'c':
                P = [it[1], it[2], it[3], it[4]]
                pts = [fitz.Point(*[(1 - t) ** 3 * P[0][i] + 3 * (1 - t) ** 2 * t * P[1][i] + 3 * (1 - t) * t * t * P[2][i] + t ** 3 * P[3][i] for i in (0, 1)]) for t in np.linspace(0, 1, 21)]
            for a_, b_ in zip(pts, pts[1:]):
                if not (10 < a_.x < 585 and 10 < a_.y < 830 and 10 < b_.x < 585 and 10 < b_.y < 830):
                    continue
                ua, va = tf_point(bname, k, a_)
                ub, vb = tf_point(bname, k, b_)
                if (u0 - 2 <= ua <= u1 + 2 and v0 - 2 <= va <= v1 + 2) or (u0 - 2 <= ub <= u1 + 2 and v0 - 2 <= vb <= v1 + 2):
                    out.append((ua, va, ub, vb))
    s = np.array(out, dtype=float)
    L = np.hypot(s[:, 2] - s[:, 0], s[:, 3] - s[:, 1])
    return s[L > 1e-4]


def geometry(s):
    d = s[:, 2:] - s[:, :2]; L = np.hypot(d[:, 0], d[:, 1]); u = d / L[:, None]
    th = np.mod(np.arctan2(u[:, 1], u[:, 0]), np.pi)
    u = np.stack([np.cos(th), np.sin(th)], 1); n = np.stack([-u[:, 1], u[:, 0]], 1)
    t1 = (s[:, :2] * u).sum(1); t2 = (s[:, 2:] * u).sum(1)
    return L, th, u, n, (s[:, :2] * n).sum(1), np.minimum(t1, t2), np.maximum(t1, t2)


def axis_aligned_pairs(s, minlen=.24, exclude=()):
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


def extract_building(bname, vis_dir=None):
    u0, v0, u1, v1 = BOUNDS[bname]
    ox, oy = u0, v0
    W = int((u1 - u0) / C) + 2
    H = int((v1 - v0) / C) + 2
    out_data = {'offsets': OFFSETS[bname], 'bounds': list(BOUNDS[bname])}
    for fl in FLOORS:
        s = segments(bname, fl)
        rep = repeating_lines(s)
        prs = axis_aligned_pairs(s, minlen=.24, exclude=rep)

        def to_px(p): return [int(round((p[0] - ox) / C)), int(round((p[1] - oy) / C))]
        wmask = np.zeros((H, W), np.uint8)
        for _, r in prs:
            p0 = to_px(r[:2]); p1 = to_px(r[2:])
            x0, x1 = max(0, min(p0[0], p1[0])), min(W - 1, max(p0[0], p1[0]))
            y0, y1 = max(0, min(p0[1], p1[1])), min(H - 1, max(p0[1], p1[1]))
            if x1 >= x0 and y1 >= y0:
                wmask[y0:y1 + 1, x0:x1 + 1] = 1

        n, cl, st, _ = cv2.connectedComponentsWithStats(wmask, 8)
        for i in range(1, n):
            area = st[i, cv2.CC_STAT_AREA] * C * C
            span = max(st[i, cv2.CC_STAT_WIDTH], st[i, cv2.CC_STAT_HEIGHT]) * C
            if span < 0.85 and area < 0.40:
                wmask[cl == i] = 0

        wall_rects = rects_from_mask(wmask, ox, oy)
        out_data[fl] = {'walls': wall_rects}
        print(f'{bname} {fl}: segs={len(s)}, rep={len(rep)}, pairs={len(prs)}, rects={len(wall_rects)}, area={wmask.sum()*C*C:.1f}m2')

        if vis_dir:
            vis = np.full((H, W, 3), 248, np.uint8)
            def pt(p): return (int(round((p[0] - ox) / C)), int(round((p[1] - oy) / C)))
            for gx in range(int(u0), int(u1) + 1, 2):
                col = (210, 220, 230) if gx % 10 == 0 else (236, 239, 242)
                cv2.line(vis, pt((gx, oy)), pt((gx, oy + H * C)), col, 1)
            for gy in range(int(v0), int(v1) + 1, 2):
                col = (210, 220, 230) if gy % 10 == 0 else (236, 239, 242)
                cv2.line(vis, pt((ox, gy)), pt((ox + W * C, gy)), col, 1)
            for seg in s:
                cv2.line(vis, pt(seg[:2]), pt(seg[2:]), (185, 185, 185), 1)
            vis[wmask > 0] = (40, 40, 210)
            vis2 = cv2.resize(vis, (W // 2, H // 2), interpolation=cv2.INTER_AREA)
            for gx in range(int(u0), int(u1) + 1, 4):
                cv2.putText(vis2, f'{gx}', (int((gx - ox) / C / 2) + 2, 16), cv2.FONT_HERSHEY_SIMPLEX, 0.4, (80, 80, 80), 1)
            for gy in range(int(v0), int(v1) + 1, 4):
                cv2.putText(vis2, f'{gy}', (4, int((gy - oy) / C / 2) - 2), cv2.FONT_HERSHEY_SIMPLEX, 0.4, (80, 80, 80), 1)
            cv2.imwrite(str(vis_dir / f'{bname}-vec-{fl}.png'), vis2)

    out_path = root / f'buildings/{bname}/walls.json'
    out_path.write_text(json.dumps(out_data, ensure_ascii=False, separators=(',', ':')))
    print(f'Wrote {out_path.relative_to(root)}')


if __name__ == '__main__':
    scratch = Path('/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/c38cd4b9-7bd9-4574-897b-199680d7fd20/scratch/bio_vec')
    scratch.mkdir(parents=True, exist_ok=True)
    for b in ['bio-a', 'bio-b']:
        extract_building(b, scratch)

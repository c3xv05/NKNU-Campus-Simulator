"""Walkable interiors for the three buildings around the Heping roundabout (行政大樓 A, 教育大樓 B, 圖書館 C),
read from the official floor-plan PDFs in campuses/heping/plans (see scripts/heping_plans.py).

Output: campuses/heping/buildings/<id>/interior.json in building-local metres (u, v; world transform in 'frame').
Every floor: wall rectangles ('walls'), glazed partitions / windows ('glass'), door swings, slab polygons;
stairs come from STAIRS below (positions read from the gridded review images, see campuses/heping/review/).
Run: python scripts/build-heping-interiors.py  (then python scripts/build-heping.py)
"""
import json, math, sys
from pathlib import Path
import numpy as np, cv2
from shapely.geometry import Polygon, box, mapping
from shapely.ops import unary_union
sys.path.insert(0, str(Path(__file__).resolve().parent))
import heping_plans as H

ROOT = H.ROOT; C = H.C
OUT = ROOT / 'campuses/heping/buildings'; REVIEW = ROOT / 'campuses/heping/review'
BUILDINGS = {
    'admin': {'id': '179221556', 'name': '行政大樓', 'floors': ['B1', '1F', '2F', '3F', '4F', '5F', '6F', '7F', '8F', '9F', 'R'], 'H': 3.6, 'ref': '3F'},
    'education': {'id': '179221555', 'name': '教育大樓', 'floors': ['B1', '1F', '2F', '3F', '4F', '5F'], 'H': 3.6, 'ref': '3F'},
    'library': {'id': '179221553', 'name': '圖書館', 'floors': ['B1', '1F', '2F', '3F', '4F', '5F'], 'H': 3.6, 'ref': '3F'},
}
SEGS = {}
REFINE = {}
LEVEL = lambda f: -1 if f == 'B1' else (99 if f == 'R' else int(f[:-1]))


def shift(m, dy, dx):
    out = np.zeros_like(m); h, w = m.shape
    ys, yd = (slice(dy, h), slice(0, h - dy)) if dy >= 0 else (slice(0, h + dy), slice(-dy, h))
    xs, xd = (slice(dx, w), slice(0, w - dx)) if dx >= 0 else (slice(0, w + dx), slice(-dx, w))
    out[ys, xs] = m[yd, xd]; return out


def to_canvas(m, org, corg, cshape):
    out = np.zeros(cshape, np.uint8); oy, ox = np.round((org - corg)[::-1] / C).astype(int)
    h, w = m.shape; out[oy:oy + h, ox:ox + w] = m[:cshape[0] - oy, :cshape[1] - ox][:h, :w]; return out


def register(ref, mov):
    """Translation (cells) that best overlays mov onto ref (both same canvas), by FFT cross-correlation of blurred masks."""
    a = cv2.GaussianBlur(ref.astype(np.float32), (0, 0), 3); b = cv2.GaussianBlur(mov.astype(np.float32), (0, 0), 3)
    F = np.fft.rfft2(a) * np.conj(np.fft.rfft2(b)); r = np.fft.irfft2(F, a.shape)
    dy, dx = np.unravel_index(np.argmax(r), r.shape)
    if dy > a.shape[0] // 2: dy -= a.shape[0]
    if dx > a.shape[1] // 2: dx -= a.shape[1]
    return int(dy), int(dx)


def rects(mask):
    """Greedy axis-aligned rectangle cover of a cell mask: row runs merged downward while identical."""
    out = []; h, w = mask.shape; open_ = {}
    for y in range(h + 1):
        row = mask[y] if y < h else np.zeros(w, np.uint8)
        d = np.diff(np.r_[0, row.astype(int), 0]); runs = set(zip(np.nonzero(d == 1)[0], np.nonzero(d == -1)[0]))
        for k in list(open_):
            if k not in runs: out.append((k[0], open_.pop(k), k[1], y))
        for k in runs:
            if k not in open_: open_[k] = y
    return out


def build(key):
    cfg = BUILDINGS[key]; data = {}
    for fl in cfg['floors']:
        wall, glass, org, doors, s = H.wall_mask(key, fl); data[fl] = (wall, glass, org, doors); SEGS[(key, fl)] = H.segments(key, fl) + ((H.segments(key, fl, True),) if key == 'admin' else ())
    allorg = np.min([d[2] for d in data.values()], 0) - 20
    ext = np.max([d[2] + np.array(d[0].shape[::-1]) * C for d in data.values()], 0) + 20
    cshape = tuple(np.ceil((ext - allorg) / C).astype(int))[::-1]
    canv = {fl: (to_canvas(w, o, allorg, cshape), to_canvas(g, o, allorg, cshape)) for fl, (w, g, o, _) in data.items()}
    ref = canv[cfg['ref']][0] | canv[cfg['ref']][1]
    offs = {}
    for fl in cfg['floors']:
        offs[fl] = (0, 0) if fl == cfg['ref'] else register(ref, canv[fl][0] | canv[fl][1])
    # Refine on the stair cores only (stacked on every floor; facade rhythms can lock the whole-sheet match one bay off).
    def core_windows():
        rows = ref.sum(1); cols = ref.sum(0)
        return rows, cols
    REFINE[key] = offs
    # Local origin: centre of the reference floor's main body (rows/columns of the two strongest facade lines).
    rows = ref.sum(1); cols = ref.sum(0)
    def faces(prof, minsep):
        i = int(np.argmax(prof)); p2 = prof.copy(); p2[max(0, i - int(minsep / C)):i + int(minsep / C)] = 0; j = int(np.argmax(p2)); return sorted((i, j))
    long_u = key != 'admin'
    if long_u: v0, v1 = faces(rows, 8); nz = np.nonzero(cols > 3)[0]; u0, u1 = nz[0], nz[-1]
    else: u0, u1 = faces(cols, 8); nz = np.nonzero(rows > 3)[0]; v0, v1 = nz[0], nz[-1]
    cu = allorg[0] + (u0 + u1) / 2 * C; cv = allorg[1] + (v0 + v1) / 2 * C
    for fl in cfg['floors']:
        if fl == cfg['ref']: continue
        mov = canv[fl][0]; best = None
        win = np.zeros_like(ref)
        for st in STAIRS[key]:
            a = st['area']; l = st['landing']; r = [min(a[0], l[0]) - 2.5, min(a[1], l[1]) - 2.5, max(a[2], l[2]) + 2.5, max(a[3], l[3]) + 2.5]
            i0, j0 = int((r[0] + cu - allorg[0]) / C), int((r[1] + cv - allorg[1]) / C); i1, j1 = int((r[2] + cu - allorg[0]) / C), int((r[3] + cv - allorg[1]) / C)
            win[max(j0, 0):j1, max(i0, 0):i1] = 1
        A = cv2.dilate(canv[cfg['ref']][0], np.ones((3, 3), np.uint8)) & win
        for ddy in range(-16, 17):
            for ddx in range(-16, 17):
                sc = int((shift(mov, offs[fl][0] + ddy, offs[fl][1] + ddx) & A).sum())
                if best is None or sc > best[0]: best = (sc, ddy, ddx)
        offs[fl] = (offs[fl][0] + best[1], offs[fl][1] + best[2])
    print(key, 'main body', round((u1 - u0) * C, 2), 'x', round((v1 - v0) * C, 2), 'offsets', offs)
    floors = []
    for fl in cfg['floors']:
        dy, dx = offs[fl]; w = shift(canv[fl][0], dy, dx); g = shift(canv[fl][1], dy, dx)
        loc = lambda ix, iy: [round(allorg[0] + ix * C - cu, 3), round(allorg[1] + iy * C - cv, 3)]
        W = [loc(x0, y0) + loc(x1, y1) for x0, y0, x1, y1 in rects(w)]
        G = [loc(x0, y0) + loc(x1, y1) for x0, y0, x1, y1 in rects(g)]
        sh = np.array([dx * C, dy * C]) + data[fl][2] * 0
        dd = [{k: ([round(a + b - c, 3) for a, b, c in zip(v, sh, (cu, cv))] if k != 'r' else round(v, 3)) for k, v in d.items()} for d in data[fl][3]]
        # Slab: everything enclosed by walls/glass once door and window gaps are bridged.
        k = 3.0; ker = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(k / C) | 1, int(k / C) | 1))
        m = cv2.morphologyEx(w | g, cv2.MORPH_CLOSE, ker)
        cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        slab = unary_union([Polygon([loc(*p) for p in c.reshape(-1, 2)]).buffer(0) for c in cs if len(c) >= 3 and cv2.contourArea(c) * C * C > 20]).buffer(.3, join_style=2).buffer(-.3, join_style=2).simplify(.05).buffer(0)
        floors.append({'floor': fl, 'level': LEVEL(fl), 'walls': W, 'glass': G, 'doors': dd,
                       'slab': [list(map(list, p.exterior.coords)) for p in getattr(slab, 'geoms', [slab]) if not p.is_empty]})
        SEGS[(key, fl)] = [q - np.array([cu - dx * C, cv - dy * C] * 2) for q in SEGS[(key, fl)]]
        print(f'  {fl}: walls {len(W)} glass {len(G)} doors {len(dd)} slab {round(slab.area, 1)} m2')
    return floors


def review(key, floors):
    REVIEW.mkdir(parents=True, exist_ok=True); k = 24
    allp = np.array([p for f in floors for w in f['walls'] for p in (w[:2], w[2:])])
    mn = allp.min(0) - 2; mx = allp.max(0) + 2
    (REVIEW / f'{key}.json').write_text(json.dumps({'origin': mn.tolist(), 'px_per_m': k}))
    for f in floors:
        img = np.full((int((mx[1] - mn[1]) * k), int((mx[0] - mn[0]) * k), 3), 255, np.uint8)
        P = lambda p: (int((p[0] - mn[0]) * k), int((p[1] - mn[1]) * k))
        for x in range(int(mn[0]), int(mx[0]) + 1):
            cv2.line(img, P((x, mn[1])), P((x, mx[1])), (150, 150, 150) if x % 5 == 0 else (225, 225, 225), 1)
            if x % 5 == 0: cv2.putText(img, str(x), P((x + .1, mn[1] + 1)), cv2.FONT_HERSHEY_SIMPLEX, .35, (0, 0, 0), 1)
        for y in range(int(mn[1]), int(mx[1]) + 1):
            cv2.line(img, P((mn[0], y)), P((mx[0], y)), (150, 150, 150) if y % 5 == 0 else (225, 225, 225), 1)
            if y % 5 == 0: cv2.putText(img, str(y), P((mn[0] + .1, y - .1)), cv2.FONT_HERSHEY_SIMPLEX, .35, (0, 0, 0), 1)
        for grp in SEGS.get((key, f['floor']), []):
            for q in grp: cv2.line(img, P(q[:2]), P(q[2:]), (120, 120, 120), 1)
        for p in f['slab']: cv2.polylines(img, [np.array([P(q) for q in p], np.int32)], True, (0, 170, 0), 2)
        for r in f['walls']: cv2.rectangle(img, P(r[:2]), P(r[2:]), (40, 40, 220), -1)
        for r in f['glass']: cv2.rectangle(img, P(r[:2]), P(r[2:]), (220, 140, 40), -1)
        for d in f['doors']: cv2.circle(img, P(d['hinge']), 3, (0, 140, 0), -1)
        cv2.imwrite(str(REVIEW / f'{key}-{f["floor"]}.png'), img)


# ---------------------------------------------------------------------------------------------------------------
# Hand-read pieces (local metres from the gridded review crops, campuses/heping/review/<key>-<floor>.png).
# Switchback stairs: 'area' = both flights between the divider ends, 'axis' the flight direction, 'start' the floor-side
# edge, 'landing' the half-landing beyond the far edge, 'split' the divider line, 'low' which half rises first.
STAIRS = {
    'admin': [dict(name='北梯', area=[-7.3, -10.7, -4.4, -6.6], axis='u', start=-4.4, landing=[-8.8, -10.7, -7.3, -6.6], split=-8.75, low='-', floors=('B1', 'R')),
              dict(name='南梯', area=[-7.3, 6.8, -4.4, 10.7], axis='u', start=-4.4, landing=[-8.8, 6.8, -7.3, 10.7], split=8.75, low='+', floors=('B1', 'R'))],
    'education': [dict(name='西梯', area=[-34.2, .9, -29.9, 4.0], axis='v', start=.9, landing=[-34.2, 4.0, -29.9, 6.1], split=-32.12, low='-', floors=('B1', '5F')),
                  dict(name='東梯', area=[28.5, .9, 32.9, 4.0], axis='v', start=.9, landing=[28.5, 4.0, 32.9, 6.1], split=31.1, low='+', floors=('B1', '5F'))],
    'library': [dict(name='西梯', area=[-33.9, -4.0, -29.7, -.8], axis='v', start=-.8, landing=[-33.9, -5.0, -29.7, -4.0], split=-31.9, low='-', floors=('B1', '5F')),
                dict(name='東梯', area=[28.9, -4.0, 33.1, -.8], axis='v', start=-.8, landing=[28.9, -5.0, 33.1, -4.0], split=31.0, low='+', floors=('B1', '5F')),
                dict(name='中央圓梯', area=[4.1, -1.2, 8.5, 2.4], axis='v', start=2.4, landing=[4.1, -3.7, 8.5, -1.2], split=6.3, low='-', floors=('2F', '5F'), round=[6.3, -1.3, 2.25])],
}
# 圖書館 2F: bridge over the 1F-2F through-passage (drawn as the two double lines between the wings), low parapets.
BRIDGES = {'library': [dict(floor='2F', rect=[-29.4, 2.7, -19.5, 6.6], parapets=[[-29.4, 2.7, -19.5, 2.95], [-29.4, 6.35, -19.5, 6.6]])]}
# Frames (world): centre and grid angle. 行政大樓 keeps its orthophoto placement; 教育/圖書館 slide along their long axis so
# the drawn connector doors (local u 22.4-25.0) line up with the 行政大樓 central corridor (local u -2.0..1.0), and their
# depth centre stays where the orthophoto-fitted footprint had it (the old footprint drew 教育's toilet bumps on the wrong side).
DEG = -20.0
OUTLINE_FLOOR = {'admin': '3F', 'education': '5F', 'library': '5F'}
# Double-height through-passages: 行政大樓 1F (open passage, 2F drawn as void ✕), 教育/圖書館 west 1F–2F passage.
VOIDS = {'admin': {'1F': [[-14, -6.15, 12, 6.35]], '2F': [[-14, -6.15, 12, 6.35]]},
         'education': {'1F': [[-29.95, -12, -19.85, 12]], '2F': [[-29.95, -12, -19.85, 12]]},
         'library': {'1F': [[-29.35, -12, -19.75, 12]], '2F': [[-29.35, -12, -19.75, 12]]}}
CORRIDOR = {'admin': (-2.0, 1.0), 'education': (22.4, 25.0), 'library': (22.5, 24.9)}
FRAME0 = {'admin': (-47.8, -45.5, 0.0), 'education': (-54.5, 8.2, 3.45), 'library': (-86.2, -82.8, -0.55)}
WALL_H = 3.4


def rot(deg):
    a = math.radians(deg); return math.cos(a), math.sin(a)


def world(fr, u, v):
    ca, sa = rot(fr['deg']); return [round(fr['cx'] + u * ca - v * sa, 3), round(fr['cz'] + u * sa + v * ca, 3)]


def frames():
    ca, sa = rot(DEG); out = {}
    proj = lambda x, z: (x * ca + z * sa, -x * sa + z * ca)
    au, av = proj(*FRAME0['admin'][:2]); acor = au + sum(CORRIDOR['admin']) / 2
    for k, (x, z, dv) in FRAME0.items():
        u, v = proj(x, z); v += dv
        if k != 'admin': u = acor - sum(CORRIDOR[k]) / 2
        out[k] = {'cx': round(u * ca - v * sa, 3), 'cz': round(u * sa + v * ca, 3), 'deg': DEG}
    return out


def stair_pieces(st, floors, H):
    """Flights and landings of a switchback for each storey between st['floors']."""
    names = [f['floor'] for f in floors]; lo, hi = names.index(st['floors'][0]), names.index(st['floors'][1])
    a = st['area']; ax = 0 if st['axis'] == 'u' else 1; far = a[ax] if abs(a[ax] - st['start']) > abs(a[ax + 2] - st['start']) else a[ax + 2]
    sp = st['split']; gap = .12
    halves = {'-': [a[0], a[1], a[2], a[3]], '+': [a[0], a[1], a[2], a[3]]}
    if ax == 0: halves['-'][3] = sp - gap; halves['+'][1] = sp + gap
    else: halves['-'][2] = sp - gap; halves['+'][0] = sp + gap
    low, high = halves[st['low']], halves['+' if st['low'] == '-' else '-']
    flights, landings = [], []
    for i in range(lo, hi):
        y = floors[i]['y']; ny = floors[i + 1]['y']; mid = (y + ny) / 2
        flights.append({'rect': [round(c, 3) for c in low], 'axis': st['axis'], 'from': st['start'], 'to': far, 'y0': y, 'y1': mid})
        flights.append({'rect': [round(c, 3) for c in high], 'axis': st['axis'], 'from': far, 'to': st['start'], 'y0': mid, 'y1': ny})
        landings.append({'rect': st['landing'], 'y': mid, 'round': st.get('round')})
    return flights, landings, [names[j] for j in range(lo + 1, hi + 1)]


def cut(rs, w):
    """Axis-aligned rectangles minus rectangle w (pieces outside it)."""
    out = []
    for r in rs:
        if r[2] <= w[0] or r[0] >= w[2] or r[3] <= w[1] or r[1] >= w[3]: out.append(r); continue
        if r[0] < w[0]: out.append([r[0], r[1], w[0], r[3]])
        if r[2] > w[2]: out.append([w[2], r[1], r[2], r[3]])
        x0, x1 = max(r[0], w[0]), min(r[2], w[2])
        if r[1] < w[1]: out.append([x0, r[1], x1, w[1]])
        if r[3] > w[3]: out.append([x0, w[3], x1, r[3]])
    return [[round(c, 3) for c in q] for q in out if q[2] - q[0] > .01 and q[3] - q[1] > .01]


def finish(key, floors):
    cfg = BUILDINGS[key]; H = cfg['H']; fr = frames()[key]
    for f in floors: f['y'] = round((10 if f['floor'] == 'R' else f['level']) * H, 3) if f['floor'] != 'B1' else -H
    for f in floors:
        if f['floor'] != 'B1': f['y'] = round((f['level'] - 1) * H, 3) if f['floor'] != 'R' else round(9 * H, 3)
    stairs = []
    holes = {f['floor']: [] for f in floors}
    for st in STAIRS[key]:
        fl, ld, above = stair_pieces(st, floors, H)
        rect = [min(st['area'][0], st['landing'][0]), min(st['area'][1], st['landing'][1]), max(st['area'][2], st['landing'][2]), max(st['area'][3], st['landing'][3])]
        for n in above: holes[n].append(rect)
        # Inside the well the sheets differ (break lines, arrows, slightly different flights): keep only one clean divider.
        names = [f['floor'] for f in floors]; lo, hi = names.index(st['floors'][0]), names.index(st['floors'][1])
        a = st['area']; div = [a[0], st['split'] - .1, a[2], st['split'] + .1] if st['axis'] == 'u' else [st['split'] - .1, a[1], st['split'] + .1, a[3]]
        # The well is rebuilt the same on every storey: side walls along the flights, an end wall behind the landing,
        # the floor-side edge open; drawn lines within 0.45 m of it are dropped (1F sheets draw longer first flights).
        ax = 0 if st['axis'] == 'u' else 1; T = .2
        lo_end = st['start'] < (a[ax] + a[ax + 2]) / 2
        cutr = list(rect); side = [1, 3] if ax == 0 else [0, 2]
        cutr[side[0]] -= .45; cutr[side[1]] += .45
        EXT = st.get('approach', 1.5)   # floor landing in front of the flights, kept clear of drawn lines
        if lo_end: cutr[ax + 2] += .45; cutr[ax] -= EXT
        else: cutr[ax] -= .45; cutr[ax + 2] += EXT
        own = []; sr = list(rect)
        if lo_end: sr[ax] -= EXT
        else: sr[ax + 2] += EXT
        if ax == 1: own += [[sr[0] - T, sr[1], sr[0], sr[3]], [sr[2], sr[1], sr[2] + T, sr[3]]]
        else: own += [[sr[0], sr[1] - T, sr[2], sr[1]], [sr[0], sr[3], sr[2], sr[3] + T]]
        if not st.get('round'):
            if ax == 1: own.append([rect[0] - T, rect[3], rect[2] + T, rect[3] + T] if lo_end else [rect[0] - T, rect[1] - T, rect[2] + T, rect[1]])
            else: own.append([rect[2], rect[1] - T, rect[2] + T, rect[3] + T] if lo_end else [rect[0] - T, rect[1] - T, rect[0], rect[3] + T])
        for f in floors[lo:hi + 1]:
            f['walls'] = cut(f['walls'], cutr) + [[round(c, 3) for c in q] for q in own] + ([[round(c, 3) for c in div]] if f is not floors[hi] else [])
            f['glass'] = cut(f['glass'], cutr)
        stairs.append({'name': st['name'], 'flights': fl, 'landings': ld, 'divider': st['split'], 'axis': st['axis'], 'area': st['area']})
    # Slabs: the full footprint (best-closed sheet) on every storey, minus the drawn double-height passages.
    ref = unary_union([Polygon(p) for f in floors if f['floor'] == OUTLINE_FLOOR[key] for p in f['slab']])
    for f in floors:
        if f['floor'] == 'R': continue
        sl = ref
        for r in VOIDS.get(key, {}).get(f['floor'], []): sl = sl.difference(box(*r))
        f['slab'] = [list(map(list, p.exterior.coords)) for p in getattr(sl, 'geoms', [sl]) if p.area > 1]
    outline = unary_union([Polygon(p) for f in floors for p in f['slab']])
    for i, f in enumerate(floors):
        f['holes'] = holes[f['floor']]
        sl = unary_union([Polygon(p) for p in f['slab']])
        above = unary_union([Polygon(p) for p in floors[i + 1]['slab']]) if i + 1 < len(floors) else Polygon()
        roof = sl.difference(above.buffer(.05)).buffer(-.05).buffer(.05)
        f['roof'] = [list(map(list, p.exterior.coords)) for p in getattr(roof, 'geoms', [roof]) if not p.is_empty and p.area > 2]
        # Facade windows (教育/圖書館): long thin wall pieces on the outline become sill + glass + header.
        bd = sl.boundary; win = []; keep = []
        for r in f['walls']:
            w_, h_ = r[2] - r[0], r[3] - r[1]
            c = Polygon([(r[0], r[1]), (r[2], r[1]), (r[2], r[3]), (r[0], r[3])]).centroid
            if key != 'admin' and max(w_, h_) >= .9 and min(w_, h_) <= .5 and bd.distance(c) < .45: win.append(r)
            else: keep.append(r)
        f['walls'] = keep; f['windows'] = win + f.pop('glass')
        for b in BRIDGES.get(key, []):
            if b['floor'] == f['floor']: f.setdefault('extraSlabs', []).append(b['rect']); f.setdefault('low', []).extend(b['parapets'])
    # 中央圓梯: the half-round wall behind the landing is drawn as arcs (not double lines): add it as short wall pieces.
    for st in STAIRS[key]:
        if not st.get('round'): continue
        cu, cv_, R = st['round']; pieces = []
        for k in range(12):
            t0, t1 = math.pi + k * math.pi / 12, math.pi + (k + 1) * math.pi / 12
            pu, pv = cu + R * math.cos((t0 + t1) / 2), cv_ + R * math.sin((t0 + t1) / 2); hw = .2
            pieces.append([round(pu - hw, 3), round(pv - hw, 3), round(pu + hw, 3), round(pv + hw, 3)])
        for f in floors:
            if f['floor'] in st['floors'] or STAIRS[key] and f['level'] >= int(st['floors'][0][0]) and f['level'] <= int(st['floors'][1][0]): f['walls'] += pieces
    ring = outline.buffer(.3, join_style=2).buffer(-.3, join_style=2)
    ring = max(getattr(ring, 'geoms', [ring]), key=lambda g: g.area).simplify(.15)
    return {'key': key, 'building': cfg['id'], 'name': cfg['name'], 'frame': fr, 'floorHeight': H, 'wallHeight': WALL_H,
            'slab': .2, 'floors': floors, 'stairs': stairs, 'footprint': [list(map(list, ring.exterior.coords))[:-1]],
            'source': 'campuses/heping/plans (高師大總務處營繕組 各大樓平面圖); scripts/build-heping-interiors.py'}


def connectors(all_):
    """Covered walkways at ground level from the 行政大樓 corridor ends to the 教育/圖書館 connector doors (和平配置圖)."""
    a = all_['admin']; fa = a['frame']; out = []
    u0, u1 = CORRIDOR['admin']
    for k, sign in (('education', 1), ('library', -1)):
        b = all_[k]; fb = b['frame']; ca, sa = rot(DEG)
        # v of the facing faces in the shared grid
        av = -fa['cx'] * sa + fa['cz'] * ca; bv = -fb['cx'] * sa + fb['cz'] * ca
        fa_face = av + sign * 20.8
        fp = Polygon(b['footprint'][0]); ys = [p[1] for p in fp.exterior.coords]
        cu = sum(CORRIDOR[k]) / 2; line = LineString_([(cu, -30), (cu, 30)]).intersection(fp)
        vs = [p[1] for p in line.coords] if not line.is_empty else ys
        fb_face = bv + (min(vs) if sign > 0 else max(vs))
        vmin, vmax = sorted((fa_face, fb_face))
        au = fa['cx'] * ca + fa['cz'] * sa
        pts = lambda U0, V0, U1, V1: [[round(U * ca - V * sa, 3), round(U * sa + V * ca, 3)] for U, V in ((U0, V0), (U1, V0), (U1, V1), (U0, V1))]
        out.append({'name': f'行政大樓－{b["name"]}連廊', 'ring': pts(au + u0 - .3, vmin, au + u1 + .3, vmax), 'height': 3.0,
                    'columns': [pts(au + uu - .15, vv - .15, au + uu + .15, vv + .15) for uu in (u0 - .15, u1 + .15) for vv in np.arange(vmin + 1.5, vmax - 1, 3.5)]})
    return out


from shapely.geometry import LineString as LineString_

if __name__ == '__main__':
    done = {}
    for key in BUILDINGS:
        fl = build(key); review(key, fl)
        done[key] = finish(key, fl)
        (OUT / BUILDINGS[key]['id'] / 'interior.json').write_text(json.dumps(done[key], ensure_ascii=False, separators=(',', ':')))
        raw = OUT / BUILDINGS[key]['id'] / 'interior.raw.json'
        if raw.exists(): raw.unlink()
    (ROOT / 'campuses/heping/connectors.json').write_text(json.dumps(connectors(done), ensure_ascii=False, indent=1))
    print('frames', {k: v['frame'] for k, v in done.items()})

"""Shared reader for the Heping floor-plan PDFs (行政大樓 / 教育大樓 / 圖書館, 營繕組各大樓平面圖).

Each plan is read from the vector line work into building-local metres (u east-north-east along the campus grid,
v south-south-east), the same frame scripts/apply-heping-plans.py uses for the exterior footprints:

- wall  = band between two parallel drawn lines 0.05-0.42 m apart (method of scripts/extract-zhili-walls.py);
- door  = swing arc (circle fit) hinged on a wall; its swing sector and opening are kept clear;
- the floor slab = the area enclosed by the walls (closing bridges door and window gaps).

Sheet layout (read from the sheets' own titles): 教育/圖書館 put two floors on one A4 page, the HIGHER floor on the
left half; 行政大樓 has one floor per page with walls on the yellow layer and doors on the blue layer.
Orientation: 行政大樓 sheets are drawn north-up (stair/toilet cores toward the roundabout on the west);
教育大樓 sheets have north (toward 行政大樓) on the page right, 圖書館 has south (toward 行政大樓) on the page right.
"""
import importlib.util, math
from pathlib import Path
import numpy as np, cv2
import pymupdf as fitz
from shapely.geometry import Polygon, Point, LineString, box
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[1]
PLANS = ROOT / 'campuses/heping/plans'
spec = importlib.util.spec_from_file_location('zw', ROOT / 'scripts/extract-zhili-walls.py')
ZW = importlib.util.module_from_spec(spec); spec.loader.exec_module(ZW)
C = .05                     # raster cell (m)
A4_250 = 0.3528e-3 * 250 * math.sqrt(2)   # 1:250 drawn on A3, printed on A4: metres per PDF point
ADMIN_S = 0.05456           # 行政大樓 sheets: the 4130 dimension spans 757 pt, 1812 spans 333 pt

YELLOW, BLUE, RED = (1.0, 1.0, 0.0), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0)

# sheet, page half ('L' / 'R' / None), page -> local rotation.
SHEETS = {
    'admin': {f: (f'admin/{f}.pdf', None) for f in ['B1', '1F', '2F', '3F', '4F', '5F', '6F', '7F', '8F', '9F', 'R']},
    'education': {'1F': ('education/1F-2F.pdf', 'R'), '2F': ('education/1F-2F.pdf', 'L'), '3F': ('education/3F-4F.pdf', 'R'),
                  '4F': ('education/3F-4F.pdf', 'L'), '5F': ('education/5F-B1.pdf', 'L'), 'B1': ('education/5F-B1.pdf', 'R')},
    'library': {'1F': ('library/1F-2F.pdf', 'R'), '2F': ('library/1F-2F.pdf', 'L'), '3F': ('library/3F-4F.pdf', 'R'),
                '4F': ('library/3F-4F.pdf', 'L'), '5F': ('library/5F-B1.pdf', 'L'), 'B1': ('library/5F-B1.pdf', 'R')},
}
# page (x right, y down, metres) -> local (u, v); all proper rotations (no mirror).
ROT = {'admin': lambda x, y: (x, y), 'education': lambda x, y: (y, -x), 'library': lambda x, y: (-y, x)}


def _bez(P, n=17):
    return [fitz.Point(*[(1 - t) ** 3 * P[0][i] + 3 * (1 - t) ** 2 * t * P[1][i] + 3 * (1 - t) * t * t * P[2][i] + t ** 3 * P[3][i] for i in (0, 1)]) for t in np.linspace(0, 1, n)]


def raw(bid, fl):
    """Segments (page points) with colour; restricted to the plan's half of the page."""
    file, half = SHEETS[bid][fl]
    page = fitz.open(PLANS / file)[0]
    out = []
    for d in page.get_drawings():
        col = tuple(round(c, 3) for c in (d.get('color') or (0, 0, 0)))
        for it in d['items']:
            if it[0] == 'l': pts = [it[1], it[2]]
            elif it[0] == 'qu': q = it[1]; pts = [q.ul, q.ur, q.lr, q.ll, q.ul]
            elif it[0] == 're': r = it[1]; pts = [r.tl, r.tr, r.br, r.bl, r.tl]
            elif it[0] == 'c': pts = _bez(it[1:5])
            else: continue
            for a, b in zip(pts, pts[1:]):
                L = math.hypot(b.x - a.x, b.y - a.y)
                if 1e-4 < L < 300: out.append((a.x, a.y, b.x, b.y, col))
    seg = np.array([o[:4] for o in out]); col = [o[4] for o in out]
    m = (seg[:, 0] + seg[:, 2]) / 2; my = (seg[:, 1] + seg[:, 3]) / 2
    keep = (my > 60) & (my < 800) if bid != 'admin' else np.ones(len(seg), bool)
    if half == 'L': keep &= (m > 60) & (m < 280)
    if half == 'R': keep &= (m > 330) & (m < 530)
    return seg[keep], [c for c, k in zip(col, keep) if k]


def scale_of(bid):
    return ADMIN_S if bid == 'admin' else A4_250


def segments(bid, fl, green=False):
    """(walls, doors) segment arrays in local metres BEFORE registration (origin arbitrary)."""
    seg, col = raw(bid, fl); s = scale_of(bid); rot = ROT[bid]
    P = np.array([[*rot(a * s, b * s), *rot(c * s, d * s)] for a, b, c, d in seg])
    if bid == 'admin':
        wall = np.array([c == YELLOW for c in col]); door = np.array([c == BLUE for c in col]); colm = np.array([c == RED for c in col])
        if green: return P[np.array([c == (0.0, 1.0, 0.0) for c in col])]
        return P[wall], P[door], P[colm]
    return P, P, P[:0]


def wall_mask(bid, fl):
    s_w, s_d, s_c = segments(bid, fl)
    arcs = ZW.find_arcs(s_d)
    leaves = set()
    for a in arcs:
        c = np.array(a['c']); R = a['r']
        for t in (a['a0'], a['a1']):
            e = c + R * np.array([math.cos(t), math.sin(t)])
            for P, Q in ((s_w[:, :2], s_w[:, 2:]), (s_w[:, 2:], s_w[:, :2])):
                hit = (np.hypot(*(P - c).T) < .08) & (np.hypot(*(Q - e).T) < .12)
                leaves.update(np.nonzero(hit)[0].tolist())
    allp = np.concatenate([s_w[:, :2], s_w[:, 2:], s_d[:, :2], s_d[:, 2:]])
    org = allp.min(0) - 2; shape = tuple((np.ceil((allp.max(0) + 2 - org) / C)).astype(int))[::-1]
    def mask(geoms):
        m = np.zeros(shape, np.uint8)
        for g in geoms:
            for p in ([g] if g.geom_type == 'Polygon' else g.geoms):
                cv2.fillPoly(m, [np.round((np.array(p.exterior.coords) - org) / C).astype(np.int32)], 1)
        return m
    def quads(s, exclude=()):
        prs = ZW.pairs(s, exclude=exclude); pat = ZW.pattern_lines(s, prs); out = []
        for i, j, d, t0, t1, u, n in prs:
            if i in pat or j in pat: continue
            mi = (s[i, :2] + s[i, 2:]) / 2; base = n * (mi @ n)
            p0 = base + u * t0; p1 = base + u * t1
            Lmin = min(np.hypot(*(s[i, 2:] - s[i, :2])), np.hypot(*(s[j, 2:] - s[j, :2])))
            out.append((Polygon([p0, p1, p1 + n * d, p0 + n * d]).buffer(.015, join_style=2), Lmin >= .9))
        return out
    qs = quads(s_w, leaves)
    wall = mask([q for q, l in qs if l])
    short = mask([q for q, l in qs if not l]) & (1 - wall)
    n_, lab, st, _ = cv2.connectedComponentsWithStats(short, 8)
    touch = np.unique(lab[(cv2.dilate(wall, np.ones((3, 3), np.uint8)) > 0) & (lab > 0)])
    wall |= np.isin(lab, touch[touch > 0]).astype(np.uint8)
    if len(s_c):   # 行政大樓 columns: red squares on the column layer
        ink = np.zeros(shape, np.uint8)
        for q in s_c: cv2.line(ink, tuple(np.round((q[:2] - org) / C).astype(int)), tuple(np.round((q[2:] - org) / C).astype(int)), 1, 1)
        cs, _ = cv2.findContours(ink, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        for c in cs:
            x, y, w, h = cv2.boundingRect(c)
            if 3 <= w <= 16 and 3 <= h <= 16: wall[y:y + h + 1, x:x + w + 1] = 1
    wall = cv2.morphologyEx(wall, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    n_, lab, st, _ = cv2.connectedComponentsWithStats(wall, 8)
    for c in range(1, n_):
        if math.hypot(st[c, 2], st[c, 3]) * C < 1.4: wall[lab == c] = 0
    # 行政大樓 windows and glazed corridor partitions: long double lines on the blue (door/window) layer.
    glass = np.zeros(shape, np.uint8)
    if bid == 'admin':
        # Drawn as single (doubled 3 cm) strokes 1.2 m long between mullions; door leaves start at a swing hinge.
        Ld = np.hypot(s_d[:, 2] - s_d[:, 0], s_d[:, 3] - s_d[:, 1]); axis = np.minimum(np.abs(s_d[:, 2] - s_d[:, 0]), np.abs(s_d[:, 3] - s_d[:, 1])) < .03
        hinges = np.array([a['c'] for a in arcs]) if arcs else np.zeros((0, 2))
        near = lambda P: (np.hypot(*(P[:, None, :] - hinges[None]).transpose(2, 0, 1)).min(1) < .12) if len(hinges) else np.zeros(len(P), bool)
        sel = (Ld > .25) & axis & ~near(s_d[:, :2]) & ~near(s_d[:, 2:])
        for q in s_d[sel]: cv2.line(glass, tuple(np.round((q[:2] - org) / C).astype(int)), tuple(np.round((q[2:] - org) / C).astype(int)), 1, 2)
        glass = cv2.morphologyEx(glass, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)) & (1 - wall)
    # Doors: hinge must sit on (or right next to) a wall.
    dw = cv2.distanceTransform((1 - wall).astype(np.uint8), cv2.DIST_L2, 3) * C
    doors = []
    for a in arcs:
        cx, cy = a['c']; R = a['r']; hp = np.round((np.array([cx, cy]) - org) / C).astype(int)
        if not (0 <= hp[0] < shape[1] and 0 <= hp[1] < shape[0]) or dw[hp[1], hp[0]] > .35 or R > 1.25: continue
        e0 = np.array([cx + R * math.cos(a['a0']), cy + R * math.sin(a['a0'])]); e1 = np.array([cx + R * math.cos(a['a1']), cy + R * math.sin(a['a1'])])
        def wall_behind(e):
            v = (e - np.array([cx, cy])) / R; cnt = 0
            for t in np.arange(.1, .6, .05):
                q = np.round((np.array([cx, cy]) - v * t - org) / C).astype(int)
                if 0 <= q[0] < shape[1] and 0 <= q[1] < shape[0] and wall[q[1], q[0]]: cnt += 1
            return cnt
        span = a['a1'] - a['a0']
        if span > math.radians(140): am = (a['a0'] + a['a1']) / 2; closed = np.array([cx + R * math.cos(am), cy + R * math.sin(am)])
        else: closed = e0 if wall_behind(e0) >= wall_behind(e1) else e1
        c = np.array([cx, cy]); v = (closed - c) / R; nrm = np.array([-v[1], v[0]])
        sector = Polygon([c] + [[cx + R * math.cos(t), cy + R * math.sin(t)] for t in np.linspace(a['a0'], a['a1'], 16)])
        strip = Polygon([c - nrm * .4, closed - nrm * .4, closed + nrm * .4, c + nrm * .4])
        cut = 1 - mask([unary_union([sector.buffer(.03), strip])]); wall &= cut; glass &= cut
        doors.append({'hinge': [float(cx), float(cy)], 'closed': closed.tolist(), 'r': float(R)})
    return wall, glass, org, doors, s_w


def mask_polys(wall, org):
    cs, hier = cv2.findContours(wall, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
    out = []
    if hier is None: return out
    for i, c in enumerate(cs):
        if hier[0][i][3] != -1 or len(c) < 3: continue
        holes = [cs[j].reshape(-1, 2) * C + org for j in range(len(cs)) if hier[0][j][3] == i and len(cs[j]) >= 3]
        P = Polygon(c.reshape(-1, 2) * C + org, holes).buffer(0)
        out += [g for g in ([P] if P.geom_type == 'Polygon' else P.geoms) if g.area > .01]
    return out

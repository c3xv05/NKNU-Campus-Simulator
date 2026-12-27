"""Ground round 科技大樓 (user photos 2012/3, 2017/10, 2026/4 + the B1 and 1F sheets), called by scripts/build-technology-interior.py.

Levels relative to 1F: west tiled parking and north yard 0, east terrace -1.2 (eight risers of the drawn stair), brick forecourt about
-1.95, light wells and the yard at the glass stair tower -4.2 (B1). Everything between these areas and the untouched terrain is one
smooth (harmonic) lawn / forecourt surface that carries the terrain's own heights along its outer edge. Roads are never changed.
"""
import json, math, subprocess
import numpy as np, triangle
from scipy.sparse import lil_matrix
from scipy.sparse.linalg import spsolve
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import linemerge, unary_union
from shapely.prepared import prep
import technology_drawing as TD
import technology_rooms as R
from technology_rooms import H, P, parts, trect

B1, TERRACE, FORE, RISE = -H, -1.2, -1.95, .15
A1, B1P, B0, A0 = (68.0, 52.55), (73.75, 55.9), (63.75, 72.0), (58.6, 68.95)            # covered slope to the lobby: outer end, inner end
E_ = ((B1P[0] - A1[0]) / math.dist(A1, B1P), (B1P[1] - A1[1]) / math.dist(A1, B1P)); N_ = (E_[1], -E_[0])
def loc(s, n): return (A1[0] + E_[0] * s + N_[0] * n, A1[1] + E_[1] * s + N_[1] * n)
def lrect(s0, n0, s1, n1): return Polygon([loc(s0, n0), loc(s1, n0), loc(s1, n1), loc(s0, n1)])
RAMP_X, RAMP_Y = (48.6, 92.0), (114.3, 119.3)


def build(c):
    prism, walk, slope, rod, terrain = c['prism'], c['walk'], c['slope'], c['rod'], c['terrain']
    inv = lambda w: (TD._c * (w[0] - TD.T[0]) + TD._s * (w[1] - TD.T[1]), -TD._s * (w[0] - TD.T[0]) + TD._c * (w[1] - TD.T[1]))
    campus = json.loads((TD.ROOT / 'data/campus.json').read_text())
    js = "import {motorPavementPlan as m} from './data/motor-pavement-plan.js';import {sidewalkPlan as s} from './data/sidewalk-plan.js';console.log(JSON.stringify([m.regions,[...s.regions,...s.footprints.map(f=>[f]),...s.roadsidePlanters.map(f=>[f])]]))"
    taken = []
    for region in [r for g in json.loads(subprocess.run(['node', '--input-type=module', '-e', js], cwd=TD.ROOT, capture_output=True, text=True, check=True).stdout) for r in g]:
        q = [inv(p) for p in region[0]]
        if max(p[0] for p in q) < -20 or min(p[0] for p in q) > 110 or max(p[1] for p in q) < -15 or min(p[1] for p in q) > 135: continue
        taken.append(Polygon(q, [[inv(p) for p in h] for h in region[1:]]).buffer(0).intersection(box(-20, -15, 110, 135)))
    lanes = unary_union([LineString([inv(q) for q in r['line']]).buffer(r['width'] / 2, cap_style=2) for r in campus['roads'] if r['width'] > 3 and r.get('line') and len(r['line']) > 1 and min(math.dist(inv(q), (40, 60)) for q in r['line']) < 120])
    ROAD = unary_union([*taken, lanes]).buffer(.3).buffer(-.25)

    # ---------------------------------------------------------------- areas with their own level
    core = unary_union([R.OUT['1F'], *R.DECKS['1F'], R.CANOPY_VOID]).buffer(.01).buffer(-.01)
    cover = R.COVER
    well_e = Polygon([(58.7, 30.2), (65.9, 30.2), (67.1, 30.7), (67.6, 32), (67.6, 52.35), (68.0, 52.55), (73.75, 55.9), (75.1, 56.6), (75.85, 58), (75.95, 72.1), (63.8, 72.1), (58.6, 69.0), (58.6, 58.2)])
    well_w = Polygon([(10.4, 30.2), (20.6, 30.2), (20.6, 51.3), (12.6, 51.3), (11.1, 50.7), (10.4, 49.2)])
    south = (13.0, 106.55)                                          # yard: from the wing's corner along the drawn wall to the drive
    yard = Polygon([P(74.6, 50.11), P(74.6, 85.6), (35.0, 119.3), (RAMP_X[0], RAMP_Y[1]), (RAMP_X[0], RAMP_Y[0])] + R.arc((48.6, 112.95), 1.35, 90, 270, 10) + [(57.4, 111.6), (57.4, 91.05), (50, 80)])
    tiles = unary_union([box(4.9, 49.3, 10.45, 61.7), box(10.3, 51.3, 24.6, 61.7), Polygon([(-2.6, 97.9), P(55.95, 86.0), P(55.95, 57.0), (20.2, 73), (19.9, 71.3), (4.9, 71.3), (4.9, 85.2)]), Point(R.RC).buffer(9.9, 32).intersection(box(-9, 50, 5, 85))])
    strip = lambda p: TERRACE * min(1, max(0, (p[1] - 9) / 13))
    top = min(terrain(x, 26.6) for x in (5.2, 7.6, 10.1)); west = lambda p: top * min(1, max(0, (49.3 - p[1]) / 22.0))
    PLAT = lrect(-.25, 0, 12.2, 1.3).union(lrect(6.6, -2.4, 12.2, .1)); n_steps = 4
    head = terrain(RAMP_X[1], 116.8); run = RAMP_X[1] - RAMP_X[0]
    def drive(p):                                                   # eased at both ends
        t = min(1, max(0, (p[0] - RAMP_X[0]) / run)); e = .07; k = 1 / (1 - e)
        return B1 + (head - B1) * (k * t * t / (2 * e) if t < e else 1 - k * (1 - t) ** 2 / (2 * e) if t > 1 - e else k * (t - e / 2))
    pads = [  # name, area, level, material, foot wall material
        ('well', unary_union([well_e, R.BALC_E.difference(box(50, 30, 56.05, 60)), well_w, R.BALC_W.difference(box(23.05, 30, 30, 60))]), lambda p: B1, 'lawn'),
        ('yard-b1', yard, lambda p: B1, 'asphalt'),
        ('drive', box(RAMP_X[0], RAMP_Y[0], RAMP_X[1], RAMP_Y[1]), drive, 'asphalt'),
        ('north', box(17.5, 5.1, 58.8, 30.2).difference(R.STAIR_E), lambda p: 0., 'paving'),
        ('strip', box(58.46, 5.1, 60.9, 30.2), strip, 'paving'),
        ('bed', unary_union([box(60.9, 29.2, 68.9, 30.2), box(67.6, 30.1, 68.9, 52.2)]), lambda p: TERRACE, 'lawn'),
        ('tiles', tiles, lambda p: 0., 'paving'),
        ('west', box(4.9, 27.3, 10.4, 49.3), west, 'asphalt'),
        ('plat', PLAT, lambda p: TERRACE, 'paving')]
    lv = lambda h: lambda p: h
    for k in range(n_steps): pads.append(('step', lrect(-.25, 1.3 + .33 * k, 12.2, 1.3 + .33 * (k + 1)), lv(TERRACE - RISE * (k + 1)), 'concrete'))
    n_low = 4                                                       # photo: eight or nine; the game's road lies higher here, so five risers meet the forecourt
    for k in range(n_low): pads.append(('step', box(60.9 + .33 * k, 25.2, 60.9 + .33 * (k + 1), 29.2), lv(TERRACE - RISE * (k + 1)), 'concrete'))
    for k in range(7): pads.append(('step', box(58.46 - .3 * (k + 1), 25.05, 58.46 - .3 * k, 30.1), lv(TERRACE + RISE * (k + 1)), 'concrete'))
    core_solid = unary_union([R.OUT['1F'], R.PLAZA, R.CANOPY_VOID]); used = unary_union([core_solid, cover.intersection(core_solid), ROAD]); out = []
    for name, g, lev, m in pads:
        g = g.difference(used); g = unary_union([p for p in parts(g.buffer(-.02, join_style=2).buffer(.02, join_style=2)) if p.area > .05]); used = used.union(g.buffer(.001)); out.append((name, g, lev, m))
    pads = out; PAD = unary_union([g for _, g, _, _ in pads])

    # ---------------------------------------------------------------- the smooth surface in between
    fore_area = Polygon([(60.5, 25.1), (64, 24.2), (70, 21), (76, 17.5), (81, 15.5), (95, 15.5), (95, 71.9), (60.5, 71.9)])
    window = unary_union([unary_union([core, PAD]).buffer(8.5), fore_area.buffer(.2), box(76, 71, 95, 110), box(60, 2.5, 95, 30)]).intersection(box(-8.4, 2.5, 95, 121.6)).difference(ROAD)
    window = max(parts(window.buffer(-.4).buffer(.4).intersection(window)), key=lambda p: p.area); window = Polygon(window.exterior).simplify(.05); window = max(parts(window.difference(ROAD)), key=lambda p: p.area); window = Polygon(window.exterior)
    bank = unary_union([p for p in parts(window.difference(unary_union([core_solid, PAD]).buffer(.003))) if p.area > .3]).buffer(-.004, join_style=2).buffer(.004, join_style=2)
    bank = unary_union([p for p in parts(bank) if p.area > .3])
    G0, G1, S = c['ter']['x0'], c['ter']['z0'], c['ter']['step']
    def conform(p, q, d):
        (x0, z0), (x1, z1) = TD.to_world(p), TD.to_world(q); ts = {0.}
        for f0, f1, g in ((x0, x1, G0), (z0, z1, G1), (x0 + z0, x1 + z1, G0 + G1)):
            if abs(f1 - f0) < 1e-9: continue
            lo, hi = sorted((f0, f1)); k = math.ceil((lo - g) / S)
            while g + S * k < hi: ts.add((g + S * k - f0) / (f1 - f0)); k += 1
        ts = sorted(t for t in ts if 0 <= t < 1); r = []; L = math.dist(p, q)
        for a, b in zip(ts, ts[1:] + [1]): k = max(1, math.ceil((b - a) * L / d)); r += [a + (b - a) * i / k for i in range(k)]
        return [(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t) for t in r]
    outer = LineString(window.exterior.coords)
    level = {}                                                      # where the lawn meets a level area flush
    fixed_lines = [(unary_union([g for n, g, _, _ in pads if n == 'tiles']), lambda p: 0.), (next(g for n, g, _, _ in pads if n == 'west'), west), (LineString([(RAMP_X[1], RAMP_Y[0]), (RAMP_X[1], RAMP_Y[1])]), lambda p: head),
                   (LineString([loc(-.25, 1.3 + .33 * n_steps), loc(12.2, 1.3 + .33 * n_steps)]), lambda p: FORE), (LineString([(60.9 + .33 * n_low, 25.2), (60.9 + .33 * n_low, 29.2)]), lambda p: TERRACE - RISE * (n_low + 1))]
    edges, faces = [], {'lawn': [], 'brick': [], 'asphalt': []}
    apron = Polygon([(RAMP_X[1], RAMP_Y[0]), (RAMP_X[1] + 5.5, RAMP_Y[0]), (RAMP_X[1] + 8, 124), (RAMP_X[1] - 3, 124), (RAMP_X[1] - 3, RAMP_Y[1]), (RAMP_X[1], RAMP_Y[1])]).union(Polygon([(10.4, 27.3), (10.9, 14.5), (8, 16), (3.2, 27.3)]))
    for piece in parts(bank):
        V, sg, hs = [], [], []; key = {}
        def add(p):
            k = (round(p[0], 3), round(p[1], 3))
            if k not in key: key[k] = len(V); V.append(p)
            return key[k]
        for ring in [piece.exterior, *piece.interiors]:
            q = list(ring.coords)
            dense = [add(p) for a, b in zip(q, q[1:]) if math.dist(a, b) > 1e-6 for p in conform(a, b, 1.0)]
            sg += [(a, b) for a, b in zip(dense, dense[1:] + dense[:1]) if a != b]
        for h in piece.interiors: hs.append(Polygon(h).representative_point().coords[0])
        for area in (fore_area, *parts(apron)):                     # change of paving: constrained edge
            for l in c['lines'](LineString(area.exterior.coords).intersection(piece.buffer(-.02))):
                l = l.simplify(.001); n = max(1, round(l.length / 1.)); q = [add(l.interpolate(l.length * i / n).coords[0]) for i in range(n + 1)]; sg += [(a, b) for a, b in zip(q, q[1:]) if a != b]
        o = {'vertices': np.array(V), 'segments': np.array(sorted({tuple(sorted(s)) for s in sg}))}
        if hs: o['holes'] = np.array(hs)
        m = triangle.triangulate(o, 'pYq22a1.8'); V, F = m['vertices'], m['triangles']; bd = LineString(piece.exterior.coords).union(unary_union([LineString(h.coords) for h in piece.interiors])) if piece.interiors else LineString(piece.exterior.coords)
        fix = {}
        for i, q in enumerate(V):
            pq = Point(q)
            if bd.distance(pq) > .01: continue
            on = next((f for g, f in fixed_lines if g.distance(pq) < .03), None)
            if on: fix[i] = on(q)
            elif outer.distance(pq) < .03: fix[i] = terrain(*q)
        A = lil_matrix((len(V), len(V))); b_ = np.zeros(len(V))
        for t in F:
            for k in range(3):
                i, j, o_ = t[k], t[(k + 1) % 3], t[(k + 2) % 3]; e1, e2 = V[i] - V[o_], V[j] - V[o_]; w = float(e1 @ e2) / max(1e-9, abs(e1[0] * e2[1] - e1[1] * e2[0])) / 2
                A[i, i] += w; A[j, j] += w; A[i, j] -= w; A[j, i] -= w
        for i, h in fix.items(): A.rows[i] = [i]; A.data[i] = [1.]; b_[i] = h
        h = spsolve(A.tocsr(), b_) if fix else np.zeros(len(V))
        count = {}
        for t in F:
            ce = Point(V[t].mean(0)); faces['brick' if fore_area.contains(ce) else 'asphalt' if apron.contains(ce) else 'lawn'].append([(*V[i], float(h[i])) for i in t])
            for k in range(3): e = tuple(sorted((int(t[k]), int(t[(k + 1) % 3])))); count[e] = count.get(e, 0) + 1
        edges += [((*V[a], float(h[a])), (*V[b], float(h[b]))) for (a, b), n in count.items() if n == 1]
    for m, q in faces.items():
        if q: slope(q, m, 'bank' if m == 'lawn' else 'forecourt')
    for name, g, lev, m in pads:
        if name in ('strip', 'west', 'drive'):
            x0, y0, x1, y1 = g.bounds; d = 0 if name == 'drive' else 1; q = []; n = max(1, round((x1 - x0 if d == 0 else y1 - y0) / 1.2)); a0, a1 = (x0, x1) if d == 0 else (y0, y1)
            for k in range(n):
                u, v = a0 + (a1 - a0) * k / n, a0 + (a1 - a0) * (k + 1) / n
                q += [[(x, y, lev((x, y))) for x, y in t] for t in c['tri'](g.intersection(box(u, y0 - 1, v, y1 + 1) if d == 0 else box(x0 - 1, u, x1 + 1, v)))]
            slope(q, m, 'site')
        elif name == 'step': h = lev(None); prism(g.buffer(.004, join_style=2), h - .5, h - .002, 'concrete', False); walk(g.buffer(.004, join_style=2), h, 'concrete', 'site')
        else: walk(g.buffer(.03, join_style=2) if name == 'north' else g, lev((0, 0)) - .004, m, 'site')
    walk(R.CANOPY_VOID, .003, 'paving', 'site')
    for g, h in ((box(56.1, 25.0, 56.36, 30.1), 0.), (box(60.65, 25.2, 60.9, 29.2), TERRACE), (lrect(-.25, 1.05, 12.2, 1.3), TERRACE)): prism(g, h - .6, h - .012, 'concrete', False)      # top risers

    # ---------------------------------------------------------------- walls and railings where two levels meet
    prepped = [(n, g, prep(g.buffer(.02)), lev) for n, g, lev, _ in pads]; solid = prep(R.OUT['1F'].buffer(.05)); core_p = prep(core_solid.buffer(.05)); nosing = unary_union([cover.buffer(.35), box(56, 25.15, 61.0, 29.25)])
    def at(q): return next(((n, lev(q)) for n, g, pp, lev in prepped if pp.contains(Point(q))), None)
    def rail(a, b, h, h1=None):
        h1 = h if h1 is None else h1; l = LineString([a, b]); n = max(1, round(l.length / .6))
        for z in (.95, .5): rod((*a, h + z), (*b, h1 + z), .028 if z > .9 else .015, 'rail')
        for k in range(n): q = l.interpolate(l.length * k / n); y = h + (h1 - h) * k / n; rod((q.x, q.y, y), (q.x, q.y, y + .95), .014, 'rail')
        prism(l.buffer(.06, cap_style=2), min(h, h1) - .1, max(h, h1) + 1.2, None)
    open_ = unary_union([R.STAIR_E.buffer(.05), LineString([(RAMP_X[1], RAMP_Y[0] + .3), (RAMP_X[1], RAMP_Y[1] - .3)]).buffer(.2)])
    mouth = LineString([A1, B1P]).buffer(.3)
    def meet(a, b, hi, lo, guard=True):
        """Tiled wall from the lower level up to the higher one, on the line a-b, with a curb and railing above a real drop."""
        if hi - lo < .04: return
        if mouth.contains(Point((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)): guard = False      # never a curb or railing across the entrance
        l = LineString([a, b]); drop = hi - lo; prism(l.buffer(.1, cap_style=1, quad_segs=3), lo - .4, hi + (.12 if drop > .55 and guard else -.006), 'outer')
        if drop > .55 and guard: prism(l.buffer(.13, cap_style=1, quad_segs=3), hi + .12, hi + .2, 'trim', False); rail(a, b, hi + .2)
    fronts = [g for g, _ in fixed_lines[-2:]]
    for a, b in edges:
        mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); L = math.dist(a[:2], b[:2])
        if L < .02 or outer.distance(Point(mid)) < .02: continue
        n = ((b[1] - a[1]) / L, -(b[0] - a[0]) / L); hit = next((z for s in (.07, -.07) for z in [at((mid[0] + n[0] * s, mid[1] + n[1] * s))] if z), None)
        if hit is None or open_.contains(Point(mid)): continue
        h = max(a[2], b[2]); lo_h = min(a[2], b[2]); lv = hit[1]
        if hit[0] == 'step' and any(f.distance(Point(mid)) < .05 for f in fronts): meet(a[:2], b[:2], max(h, lv), lo_h, False)      # foot of a flight: a plain riser, nothing in the way
        elif hit[0] == 'step': meet(a[:2], b[:2], max(h, lv) + .35, min(lo_h, lv), False) if abs(h - lv) > .06 else None
        elif h > lv: meet(a[:2], b[:2], h, lv)
        else: meet(a[:2], b[:2], lv, lo_h)
    for i, (na, ga, pa, la) in enumerate(prepped):
        for nb, gb, pb, lb in prepped[i + 1:]:
            if na == nb == 'step' or ga.distance(gb) > .02: continue
            if {na, nb} in ({'plat', 'step'}, {'strip', 'step'}, {'tiles', 'west'}, {'yard-b1', 'drive'}): continue
            shared = ga.boundary.intersection(gb.buffer(.02))
            for l in c['lines'](linemerge(shared) if shared.geom_type == 'MultiLineString' else shared):
                if l.length < .15: continue
                n = max(1, math.ceil(l.length / 1.2)); pt = [l.interpolate(l.length * k / n) for k in range(n + 1)]
                for u, v in zip(pt, pt[1:]):
                    q = ((u.x + v.x) / 2, (u.y + v.y) / 2); x, y = la(q), lb(q); meet((u.x, u.y), (v.x, v.y), max(x, y), min(x, y))
    # level ground beside the stair in the terrace strip and the open ends of decks
    for g, lev in ((g, lev) for n, g, _, lev in prepped if n in ('strip',)):
        shared = g.boundary.intersection(core_solid.buffer(.05))
        for l in c['lines'](linemerge(shared) if shared.geom_type == 'MultiLineString' else shared):
            for a, b in zip(l.coords, l.coords[1:]):
                n = max(1, math.ceil(math.dist(a, b) / 2)); q = [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(n + 1)]
                for u, v in zip(q, q[1:]):
                    m_ = ((u[0] + v[0]) / 2, (u[1] + v[1]) / 2)
                    if not open_.contains(Point(m_)): meet(u, v, 0, min(lev(u), lev(v)), False)

    # ---------------------------------------------------------------- covered slope: eight steps outside, -1.2 at its mouth, level at the doors
    q = []; f = lambda t, a, b: (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
    for k in range(20):
        t0, t1 = k / 20, (k + 1) / 20; p = [(*f(t0, A0, A1), TERRACE * t0), (*f(t1, A0, A1), TERRACE * t1), (*f(t1, B0, B1P), TERRACE * t1), (*f(t0, B0, B1P), TERRACE * t0)]; q += [[p[0], p[1], p[2]], [p[0], p[2], p[3]]]
        for u, v in ((p[0], p[1]), (p[3], p[2])): lo = min(u[2], v[2]); hi = max(u[2], v[2]); l = LineString([u[:2], v[:2]]); prism(l.buffer(.09, cap_style=2), lo - .45, hi + .3, 'outer'); rail(u[:2], v[:2], u[2] + .3, v[2] + .3)
    lip = (.12 / math.dist(A0, A1)); u, v = f(-lip, A0, A1), f(-lip, B0, B1P); q += [[(*u, 0.), (*A0, 0.), (*B0, 0.)], [(*u, 0.), (*B0, 0.), (*v, 0.)]]      # laps over the lobby floor: no slit at the doors
    slope(q, 'paving', 'site', .3)
    cut = unary_union([window, core_solid, PAD]); cut = Polygon(max(parts(cut.buffer(.01).buffer(-.01)), key=lambda p: p.area).exterior)
    # hidden strip below the outer rim: no gap of sky between lawn and terrain at a flat angle
    under = []; ring = list(window.exterior.coords)
    for a, b in zip(ring, ring[1:]):
        for u, v in zip(*(lambda d: (d, d[1:] + [b]))(conform(a, b, 1.))):
            L = math.dist(u, v)
            if L < .02: continue
            n = ((v[1] - u[1]) / L, -(v[0] - u[0]) / L); w = [(z[0] + n[0] * s, z[1] + n[1] * s) for z, s in ((u, -.2), (v, -.2), (v, .2), (u, .2))]; w = [(*z, terrain(*z) - .08) for z in w]; under += [[w[0], w[1], w[2]], [w[0], w[2], w[3]]]
    slope(under, 'lawn', 'under')
    keep = unary_union([core_solid, PAD, *[Polygon([p[:2] for p in t]) for m in ('brick', 'asphalt') for t in faces[m]]]).buffer(1.2)
    print('site: lawn', len(faces['lawn']), 'forecourt', len(faces['brick']), 'west ramp top', round(top, 2), 'drive top', round(head, 2), 'heights', round(min(p[2] for f_ in faces.values() for t in f_ for p in t), 2), round(max(p[2] for f_ in faces.values() for t in f_ for p in t), 2))
    return {'cut': cut, 'keep': keep, 'wells': pads[0][1], 'yard': pads[1][1], 'rim': [q for a, b in zip(ring, ring[1:]) for q in conform(a, b, 1.) if bank.distance(Point(q)) < .02], 'bed': next(g for n, g, _, _ in pads if n == 'bed')}

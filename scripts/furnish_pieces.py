"""Detailed furniture of 寰宇大樓 and 高斯大樓 (user 2026-12-30: 「把寰宇和高斯的家具升級成致理那種細緻版」).

furnish(key, rooms, doors, windows, ceiling) returns the pieces of one floor in drawing metres ({p, at, f, w, d, h, z, room}, drawn by
buildings/zhili/furniture.js) and the footprints that stop walking. The sheets draw no furniture in these rooms: what stands in a room follows
from the room name written on the sheet, the position is a model approximation. Every solid piece stays inside its room, off the walls, the door
swings, the windows (tall pieces) and the other pieces; every door of a room must stay connected with every other one (checked at the end).
The placing helpers are those of 科技大樓 (scripts/technology_furniture.py).
"""
import math
import numpy as np
from shapely.geometry import LineString, Point, box
from shapely.ops import unary_union
import technology_furniture as TF

TF.SIZE.update({'labisland': (3.0, 1.5, .9), 'labsink': (1.5, .7, .88), 'labwall': (1.5, .7, .88), 'fumehood': (1.5, .85, 2.3), 'reagent': (.9, .45, 1.9), 'flamcab': (.9, .45, 1.65), 'instrument': (1.8, .8, .76),
                'gasrack': (.9, .34, 1.5), 'dewar': (.6, .6, 1.35), 'nmr': (1.5, 1.5, 2.4), 'magnet': (1.4, .9, 1.35), 'opttable': (2.4, 1.2, .9), 'mechbench': (1.8, .75, .8), 'heatbench': (1.8, .75, .8), 'xray': (1.5, 1.1, 2.0),
                'glassbench': (1.8, .8, .82), 'purifier': (1.5, .6, 1.8), 'chiller': (3.4, 1.7, 1.9), 'pump': (.7, 1.3, 1.5), 'globe': (.45, .45, 1.1), 'telescope': (.9, 1.1, 1.6), 'theatreT': (.52, .5, .95), 'hallbench': (4.8, .35, .75), 'stool': (.45, .45, .5)})
SIZE, WALL, OPP, footprint = TF.SIZE, TF.WALL, TF.OPP, TF.footprint
SIDES = ('x0', 'x1', 'y0', 'y1')
TOP = {'instrument': 1.35, 'labbench': 1.4, 'desk': 1.2, 'labwall': 1.25, 'labsink': 1.2, 'workbench': 1.0}    # with what stands on it
WALK = .35                                                     # half width of the walker used for the way-through check

def mask_polygon(mask, ox, oy, cell, at=None):
    """Polygon of a room mask (rows = y), exact to the cell; of several parts the one with the name (at), else the largest."""
    runs = []
    for y in np.nonzero(mask.any(1))[0]:
        xs = np.nonzero(mask[y])[0]
        runs += [box(ox + r[0] * cell, oy + y * cell, ox + (r[-1] + 1) * cell, oy + (y + 1) * cell) for r in np.split(xs, np.nonzero(np.diff(xs) > 1)[0] + 1)]
    g = unary_union(runs).buffer(-.02, join_style=2).buffer(.02, join_style=2).simplify(.03)
    parts = sorted(getattr(g, 'geoms', [g]), key=lambda q: -q.area)
    return next((q for q in parts if at is not None and q.area > 4 and q.distance(Point(at)) < .1), parts[0])

class Room(TF.Room):
    open_ = Point(1e6, 1e6).buffer(.1)                         # all spaces of the floor: a side without a wall is no wall
    def __init__(s, poly, keep, win, full=None):
        super().__init__(poly, keep, 0, win); s.full = full or poly
    def put(s, p, x, y, f, w=None, d=None, h=None, z=0, gap=.02, force=False): return super().put(p, x, y, f, w, d, h, z, gap, force)
    def wall(s, p, side, t, w=None, d=None, h=None, z=0, gap=.02):
        """Against a real wall of the room only (not the cut edge of a zone); boards also need plain wall over their whole width."""
        W, D, _ = SIZE[p]; W, D = w or W, d or D; c = s.wallpos(side, t, W, D)
        if c is None: return False
        sg = -1 if side[1] == '0' else 1; q = W / 2 - .05; e = c + sg * (D / 2 + .22); k = c + sg * (D / 2 + .07); near = LineString([(k, t - q), (k, t + q)] if side[0] == 'x' else [(t - q, k), (t + q, k)]); back = LineString([(e, t - q), (e, t + q)] if side[0] == 'x' else [(t - q, e), (t + q, e)])
        if back.intersection(s.full).length > .05 or near.intersection(s.open_).length > (.05 if p in WALL else .4 * W): return False
        if p in WALL and p not in ('roller', 'projector', 'clock') and (back.buffer(.3).intersects(s.win) or any(back.distance(g) < .35 for g in s.gaps)): return False
        if p in WALL and any(k['p'] in WALL and k['f'] == OPP[side] and p != 'roller' and k['p'] != 'roller' and abs(k['at'][1 if side[0] == 'x' else 0] - t) < (k['w'] + W) / 2 + .05 for k in s.items): return False
        if p in ('board', 'whiteboard', 'bulletin') and any(k['p'] not in WALL and TOP.get(k['p'], k['h']) > z + .1 and footprint(k).intersects(back.buffer(.6)) for k in s.items): return False
        if p not in WALL and (s.items and any(k['p'] in ('board', 'whiteboard', 'bulletin') and k['f'] == OPP[side] and TOP.get(p, SIZE[p][2] if h is None else h) > k['z'] + .1 and abs(k['at'][1 if side[0] == 'x' else 0] - t) < (k['w'] + W) / 2 for k in s.items)): return False
        return super().wall(p, side, t, w, d, h, z, gap)
    def writing(s, sides, w=1.8): return any(s.line('whiteboard', q, 1, w=w, z=z) for z in (.95, 1.4) for q in sides)
    def glass(s, side):
        """Length of window on one side."""
        lo, hi, a, b = s.x0, s.x1, s.y0, s.y1; e = {'x0': box(lo - .6, a, lo + .3, b), 'x1': box(hi - .3, a, hi + .6, b), 'y0': box(lo, a - .6, hi, a + .3), 'y1': box(lo, b - .3, hi, b + .6)}[side]
        return s.win.intersection(e).area / .2
    def gates(s, side):
        e = {'x0': s.x0, 'x1': s.x1, 'y0': s.y0, 'y1': s.y1}[side]; k = 0 if side[0] == 'x' else 1
        return sum(abs((g.centroid.x, g.centroid.y)[k] - e) < .4 for g in s.gaps if g.distance(s.full) < .4)
    def front(s):
        """Wall for the blackboard: no doors, as little glass as possible, a short side first."""
        return min(SIDES, key=lambda q: (s.gates(q) * 2 + s.glass(q) + (.6 if s.length(q) > s.length('x0' if q[0] == 'y' else 'y0') + .3 else 0), q))
    def length(s, side): a, b = s.span(side); return b - a
    def bright(s): return max(SIDES, key=lambda q: (s.glass(q) - 6 * s.gates(q), q))
    def frame(s, fr):
        """at(depth from the front wall, position along it), lateral range, depth."""
        hor = fr[0] == 'x'; sg = 1 if fr[1] == '0' else -1; a, b = s.span(fr); e = {'x0': s.x0, 'x1': s.x1, 'y0': s.y0, 'y1': s.y1}[fr]
        return (lambda d, t: (e + sg * d, t) if hor else (t, e + sg * d)), a, b, (s.x1 - s.x0 if hor else s.y1 - s.y0)
    def line(s, p, side, n=99, m=.15, **k): a, b = s.span(side); return s.along(p, side, a + m, b - m, n=n, **k)
    def blank(s): return sorted(SIDES, key=lambda q: s.glass(q) + s.gates(q))

def teaching_wall(R, fr, wide=4.4):
    at, a, b, L = R.frame(fr); m = (a + b) / 2; w = min(wide, (b - a) * .55)
    ok = R.wall('board', fr, m, w, z=.9) or R.line('board', fr, 1, w=min(w, 3.0), z=.9) or R.line('whiteboard', fr, 1, z=.95)
    if ok: t = next(i for i in R.items if i['p'] in ('board', 'whiteboard')); m = t['at'][1 if fr[0] == 'x' else 0]; R.wall('roller', fr, m, min(2.2, w * .7), z=2.6); R.put('projector', *at(min(3.2, L * .5), m), fr, z=2.8)
    for q in (.3, -.3, .38, -.38):
        if R.put('podium', *at(1.0, (a + b) / 2 + (b - a) * q), OPP[fr]): break
    return m

# ---------------------------------------------------------------- rooms
def classroom(R, o):
    """Seats in groups with aisles, so that everybody can reach a seat."""
    fr = o.get('front') or R.front(); at, a, b, L = R.frame(fr); back = OPP[fr]; teaching_wall(R, fr); P = .66; A = .9   # wide enough for 找教室 to set somebody down (room-search.js roomSpot)
    best = max(((g * k, g, k) for g in (1, 2, 3) for k in range(1, 9) if g * k * P + (k - 1) * A <= b - a - 1.2), default=(1, 1, 1)); _, g, k = best; w0 = g * k * P + (k - 1) * A; v0 = 2.9 if L > 7.5 else 2.55
    for r in range(max(1, int((L - v0 - 1.0 + (.4 if L < 7.5 else 0)) / 1.25) + 1)):
        for c in range(k):
            for i in range(g): R.put('seatB', *at(v0 + r * 1.25, (a + b) / 2 - w0 / 2 + c * (g * P + A) + (i + .5) * P), fr, gap=.01)
    R.along('bulletin', back, a + .4, b - .4, z=.95, n=2, step=2.4); R.line('clock', back, 1, z=2.5); R.line('cabinet', back, 2, h=1.0); R.line('bins', back, 1)
    for s in R.blank(): R.line('bins', s, 1) if not any(i['p'] == 'bins' for i in R.items) else 0
def island_rows(R, fr, start=2.5, end=1.35, side=1.5, piece='labisland', depth=1.5, seat='roundstool', long=3.6, stools=True):
    at, a, b, L = R.frame(fr); hor = fr[0] == 'x'; room = L - start - end; m = max(1, int((room + 1.1) / (min(long, 2.6) + 1.1))) if room > 4.6 else 1; w = min(long, (room - (m - 1) * 1.1) / m)
    if w < 1.3: return 0
    pitch = depth + (1.0 if stools else 0) + .72; n = max(1, int((b - a - 2 * side + .72 + .02) / pitch)); t0 = (a + b) / 2 - (n - 1) * pitch / 2; c = 0
    for i in range(n):
        for j in range(m):
            v = start + (room - m * w - (m - 1) * 1.1) / 2 + w / 2 + j * (w + 1.1); f = 'y1' if hor else 'x1'
            for ww in (w, w - .6, w - 1.2):
                if ww >= 1.3 and R.put(piece, *at(v, t0 + i * pitch), f, ww, depth, gap=.1): break
            else: continue
            c += 1
            if stools:
                k = max(1, int(ww / .85))
                for q in range(k):
                    for s in (-1, 1): R.put(seat, *at(v + (q + .5) * ww / k - ww / 2, t0 + i * pitch + s * (depth / 2 + .24)), {'y': ('y0', 'y1'), 'x': ('x0', 'x1')}['y' if hor else 'x'][s < 0])
    return c
def benchsides(R, sides, n=9, skip=0):
    """Laboratory benches along the windows, a sink in every second one."""
    for s in sides:
        a, b = R.span(s); t = a + .15 + .75; k = skip
        while t + .75 <= b - .1 and n > 0:
            if R.wall('labsink' if k % 2 == 0 else 'labwall', s, t): t += 1.5; k += 1; n -= 1
            else: t += .15
def chemlab(R, o):
    fr = o.get('front') or R.front(); back = OPP[fr]; sides = [s for s in SIDES if s[0] != fr[0]]; win = max(sides, key=lambda s: R.glass(s) - 6 * R.gates(s)); teaching_wall(R, fr)
    benchsides(R, [win], 6); R.line('fumehood', back, o.get('hoods', 3)); other = OPP[win]
    R.line('reagent', back, 2); R.line('flamcab', back, 1); R.line('reagent', other, 2); R.line('flamcab', other, 1) if not any(i['p'] == 'flamcab' for i in R.items) else 0
    if not any(i['p'] == 'fumehood' for i in R.items): R.line('fumehood', other, 2)
    island_rows(R, fr, 2.4, 2.2); benchsides(R, [other], 3); R.line('gasrack', fr, 1); R.line('bins', back, 1) or R.line('bins', other, 1)
def physlab(R, o):
    fr = o.get('front') or R.front(); back = OPP[fr]; at, a, b, L = R.frame(fr); p = o.get('p', 'mechbench'); w, d, _ = SIZE[p]; W = b - a; teaching_wall(R, fr); sides = [s for s in SIDES if s[0] != fr[0]]
    for q, s, n in o.get('walls', [('cabinet', 'b', 4), ('reagent', 'b', 1)]): [R.line(q, back, n)] if s == 'b' else [R.line(q, k, n) for k in sides]
    step = d + o.get('gapd', 1.28); best = max(((g * k, g, k) for g in (1, 2) for k in range(1, 7) if g * k * (w + .06) + (k - 1) * .95 <= W - 1.5), default=(1, 1, 1)); _, g, k = best; w0 = g * k * (w + .06) + (k - 1) * .95; start = 2.6; end = 1.95
    for r in range(max(0, int((L - start - end) / step + .1)) + 1):
        for c in range(k):
            for i in range(g):
                t = (a + b) / 2 - w0 / 2 + c * (g * (w + .06) + .95) + (i + .5) * (w + .06)
                if R.put(p, *at(start + r * step, t), back):
                    for q in ((-.42, .42) if w < 2.2 else (-.75, 0, .75)): R.put('roundstool', *at(start + r * step + d / 2 + .24, t + q), fr)
    for q, s, n in o.get('late', []): [R.line(q, k, n) for k in (sides if s == 's' else [back] if s == 'b' else [fr])]
    R.line('bulletin', back, 2, z=.95, step=2.6); R.line('bins', back, 1)
def instruments(R, o):
    """Room of one kind of instrument: the instruments on their tables along the plain walls, benches under the windows, an island if there is room."""
    walls = [s for s in R.blank()]; n = o.get('n', 4); win = R.bright()
    for s in walls:
        if n <= 0 or s == win: continue
        before = len(R.items); k = R.line('instrument', s, n, m=.3); n -= k
        for it in [i for i in R.items[before:] if i['p'] == 'instrument']:
            x, y = it['at']; g = .78; f = it['f']; R.put('task', x + (g if f == 'x1' else -g if f == 'x0' else 0), y + (g if f == 'y1' else -g if f == 'y0' else 0), OPP[f])
    benchsides(R, [win], 4); mn = min(R.x1 - R.x0, R.y1 - R.y0)
    if o.get('gas', 1): [R.line('gasrack', s, 1) for s in walls[:2]]
    if o.get('mid') == 'nmr':
        cx, cy = (R.x0 + R.x1) / 2, (R.y0 + R.y1) / 2; [R.put('nmr', cx, cy + q, 'x1', gap=.55) for q in (0, .6, -.6) if not any(i['p'] == 'nmr' for i in R.items)]; [R.line('dewar', s, 1, gap=.1) for s in walls[:3]]; R.line('server', walls[0], 1) or R.line('server', walls[1], 1)
    elif o.get('mid') == 'magnet': R.put('magnet', (R.x0 + R.x1) / 2, (R.y0 + R.y1) / 2, 'x0', gap=.6); R.line('dewar', walls[0], 1, gap=.1)
    elif mn > 5.5: long = 'x0' if R.x1 - R.x0 > R.y1 - R.y0 else 'y0'; island_rows(R, long, 1.9, 1.9, 2.0, long=3.0)
    for q in ('reagent', 'cabinet', 'flamcab')[:o.get('cab', 2)]: any(R.line(q, s, 1) for s in walls)
    R.writing(walls); any(R.line('bins', s, 1) for s in walls)
def desks(R, side, n=9, w=1.3, space=.12):
    """Desks against one wall with their chairs."""
    a, b = R.span(side); t = a + .15 + w / 2; k = 0
    while t + w / 2 <= b - .1 and k < n:
        q = len(R.items)
        if R.wall('desk', side, t, w):
            x, y = R.items[q]['at']; f = R.items[q]['f']; g = .68; R.put('task', x + (g if f == 'x1' else -g if f == 'x0' else 0), y + (g if f == 'y1' else -g if f == 'y0' else 0), OPP[f]); k += 1; t += w + space
        else: t += .15
    return k
def research(R, o):
    """Research laboratory: desks along the windows, an island or tables in the middle, hoods and cupboards along the plain walls."""
    chem = o.get('chem', 1); win = R.bright(); wl = [s for s in R.blank() if s != win]; desks(R, win, o.get('desks', 5))
    if chem: any(R.line('fumehood', s, 1) for s in wl); [R.line('reagent', s, 1) for s in wl[:2]]; any(R.line('flamcab', s, 1) for s in wl)
    else: [R.line('instrument', s, 1) for s in wl[:2]]; any(R.line('rack', s, 1) for s in wl)
    any(R.line('bookcase', s, 2) for s in wl); D = R.x1 - R.x0 if win[0] == 'x' else R.y1 - R.y0
    if chem: island_rows(R, win if D > 7.5 else ('y0' if win[0] == 'x' else 'x0'), 2.5 if D > 7.5 else 1.5, 1.3 if D > 7.5 else 1.5, 1.6 if D > 7.5 else 2.3, long=3.2)
    else: TF_seminar(R, 2.2)
    benchsides(R, wl[:2], 3) if chem else 0
    R.writing(wl); any(R.line('bins', s, 1, w=.64) for s in wl)
def TF_seminar(R, w=2.4, d=1.1, chair='chair'):
    hor = R.x1 - R.x0 > R.y1 - R.y0; cx, cy = (R.x0 + R.x1) / 2, (R.y0 + R.y1) / 2; f = 'y1' if hor else 'x1'
    for dx, dy in ((0, 0), (0, .5), (0, -.5), (.5, 0), (-.5, 0), (0, 1), (0, -1), (1, 0), (-1, 0)):
        if R.put('meeting', cx + dx, cy + dy, f, w, d, gap=.45):
            n = max(2, int(w / .7))
            for k in range(n):
                t = (k + .5) * w / n - w / 2
                for q, g in ((-1, '1'), (1, '0')): R.put(chair, *((cx + dx + t, cy + dy + q * (d / 2 + .3)) if hor else (cx + dx + q * (d / 2 + .3), cy + dy + t)), ('y' if hor else 'x') + g)
            return True
    return False
def professor(R, o):
    """Teacher's research room of 高斯 6F / 7F: desk by the window, bookcases, a table for discussions, one experiment bench."""
    win = o.get('win') or R.bright(); at, a, b, L = R.frame(win); v = o.get('v', 0) % 2; t = a + (b - a) * (.36 if v else .64); wl = [s for s in SIDES if s[0] != win[0]]; s0, s1 = wl if v else wl[::-1]
    if not R.put('execdesk', *at(2.0, t), win, 1.7, .8): R.put('execdesk', *at(2.0, a + b - t), win, 1.7, .8)
    R.put('exec', *at(1.15, t), OPP[win]) or R.put('exec', *at(1.15, a + b - t), OPP[win])
    R.line('bookcase', s0, 3); q = len(R.items); R.line(o.get('p', 'labbench'), s1, 1 + (L > 7), h=.8)
    for it in R.items[q:]: x, y = it['at']; g = .65; f = it['f']; R.put('roundstool', x + (g if f == 'x1' else -g if f == 'x0' else 0), y + (g if f == 'y1' else -g if f == 'y0' else 0), OPP[f])
    m = (a + b) / 2
    for dd in (4.6, 4.2, 5.0, 3.8):
        if L - dd > 1.2 and R.put('meeting', *at(dd, m), 'y1' if win[0] == 'x' else 'x1', 1.4, .9, gap=.35):
            for u, f in ((-.98, OPP[win]), (.98, win)): R.put('chair', *at(dd + u, m), f)
            break
    R.line('cabinet', OPP[win], 2); R.writing((s1, s0, OPP[win]), 1.6); R.line('plant', win, 1); R.line('bins', s1, 1, w=.64) or R.line('bins', OPP[win], 1, w=.64)
def office(R, o):
    win = o.get('win') or R.bright(); TF.office(R, {'win': win, 'v': o.get('v', 0)})
    any(R.line('bins', s, 1, w=.64) for s in R.blank())
def prep(R, o):
    """Preparation room beside a laboratory (副室): bench with sink under the window, chemicals, one desk."""
    win = R.bright(); wl = [s for s in SIDES if s[0] != win[0]]; benchsides(R, [win], 2); R.line('reagent', wl[0], 2); R.line('rack', wl[0], 1); desks(R, wl[1], 1, 1.2); R.line('labwall', wl[1], 1); R.line('flamcab', wl[1], 1); any(R.line('bins', s, 1, w=.64) for s in R.blank())
def storage(R, o):
    p = o.get('p', 'rack'); R.keep = R.keep.buffer(.1); small = R.poly.area < 9
    if small:
        for s in R.blank(): R.line(p, s, 2, w=.8 if min(R.x1 - R.x0, R.y1 - R.y0) < 1.4 else None, d=.36 if min(R.x1 - R.x0, R.y1 - R.y0) < 2.4 else None, m=.03)
        any(R.line('boxes', s, 1, w=.7, d=.55) for s in SIDES) if R.poly.area > 5 else 0; return
    TF.storage(R, {'p': p, 'boxes': o.get('boxes', 1)})
    for q, n in o.get('more', []): any(R.line(q, s, n) for s in SIDES)
def glasswork(R, o):
    """玻璃加工器材室: burner tables in the middle, tube racks along the walls."""
    wl = R.blank(); R.line('rack', wl[0], 4); R.line('kiln', wl[1], 1, gap=.2) or R.line('kiln', wl[2], 1, gap=.2); R.line('gasrack', wl[1], 1); R.line('cabinet', wl[1], 2); fr = wl[0]; at, a, b, L = R.frame(fr)
    n = min(3, max(1, int((b - a - 2.0) / 2.6))); P = 3.0 if L > 10 else 2.1
    for r in range(min(3, max(1, int((L - 2.6) / P)))):
        for c in range(n):
            t = (a + b) / 2 + (c - (n - 1) / 2) * (3.4 if L > 10 else 2.6)
            if R.put('glassbench', *at(2.1 + r * P, t), OPP[fr], gap=.2): R.put('roundstool', *at(2.1 + r * P + .68, t), fr)
    benchsides(R, [R.bright()], 2); any(R.line('bins', s, 1) for s in wl)
def water(R, o):
    wl = R.blank(); R.line('purifier', wl[0], 3, step=1.8); R.line('purifier', wl[1], 1); R.line('pump', wl[1], 2, gap=.2); R.line('panel', wl[0], 1, d=.3); benchsides(R, [R.bright()], 2); R.line('rack', wl[2], 2)
    R.put('desk', (R.x0 + R.x1) / 2, (R.y0 + R.y1) / 2, 'y1', gap=.6) and R.put('task', (R.x0 + R.x1) / 2, (R.y0 + R.y1) / 2 + .68, 'y0')
def gas(R, o): [R.line('gasrack', s, 5, gap=.05) for s in R.blank()[:2]]; R.line('panel', R.blank()[0], 1, d=.25) or R.line('panel', R.blank()[2], 1, d=.25)
def club(R, o):
    """系學會: sofas and a table, lockers, notice board."""
    wl = R.blank(); R.line('lockers', wl[0], 2); R.line('bookcase', wl[0], 1); R.line('sofa', wl[1], 1); TF_seminar(R, 2.4); desks(R, wl[1], 1) or desks(R, wl[2], 1); any(R.line('fridge', s, 1, w=.65, d=.65, h=1.6) for s in wl); any(R.line('bulletin', s, 1, z=1.0) for s in wl); R.writing(wl); any(R.line('bins', s, 1) for s in wl); R.line('plant', R.bright(), 1)
def reading(R, o):
    """系閱覽資料室: open shelves at one end, reading tables, a counter by the first door."""
    hor = R.x1 - R.x0 > R.y1 - R.y0; fr = ('x0' if hor else 'y0') if not o.get('flip') else ('x1' if hor else 'y1'); at, a, b, L = R.frame(fr); n = max(2, int(L * .4 / 1.55)); w = .9; m = int((b - a - 2.4) / w)
    R.line('bookcase', fr, 9)
    for r in range(n):
        for k in range(m):
            t = a + (b - a - m * w) / 2 + (k + .5) * w
            for q, f in ((0, fr), (.36, OPP[fr])): R.put('bookcase', *at(1.75 + r * 1.6 + q, t), f, w - .02, gap=.005)
    v = 1.75 + n * 1.6 + 1.6; f = 'y1' if hor else 'x1'
    while v < L - 1.3:
        for t in ([(a + b) / 2] if b - a < 7.5 else [a + (b - a) * .3, a + (b - a) * .7]):
            if R.put('meeting', *at(v, t), 'x1' if hor else 'y1', 2.4, 1.1, gap=.1):
                for i in (-.75, 0, .75):
                    for q in (-1, 1): R.put('chair', *at(v + q * .85, t + i), fr if q > 0 else OPP[fr])
        v += 3.0
    R.line('bookcase', OPP[fr], 6); any(R.line('counter', s, 1, w=1.8, gap=.3) for s in ()); any(R.line('printer', s, 1) for s in SIDES); any(R.line('plant', s, 2, step=3) for s in SIDES); any(R.line('bins', s, 1) for s in SIDES)
def admin(R, o):
    """Department office: desks in pairs, cupboards, and the head's end with a desk and sofas."""
    hor = R.x1 - R.x0 > R.y1 - R.y0; fr = o.get('head', 'x1' if hor else 'y1'); at, a, b, L = R.frame(fr); m = (a + b) / 2
    R.put('execdesk', *at(1.9, m), fr) or R.put('execdesk', *at(1.9, m - .8), fr) or R.put('execdesk', *at(1.9, m + .8), fr); ex = next((i for i in R.items if i['p'] == 'execdesk'), None)
    if ex: t = ex['at'][1 if hor else 0]; R.put('exec', *at(1.05, t), OPP[fr])
    R.line('bookcase', fr, 3)
    for t, f in ((m - 1.25, 1), (m + 1.25, 0)): R.put('sofa', *at(4.4, t), ('y' if hor else 'x') + str(f), 1.8)
    R.put('coffee', *at(4.4, m), 'y1' if hor else 'x1'); R.wall('panel', fr, m) if False else 0
    for k in range(int((b - a - 2.9) / .92)): R.put('cabinet', *at(6.1, a + 1.4 + (k + .5) * .92), OPP[fr], gap=.005)
    v = 8.0
    while v < L - 1.6:
        for t in (m - 1.6, m - .2, m + 1.2, m + 2.6)[:max(1, int((b - a - 2.0) / 1.5))]:
            if R.put('desk', *at(v, t), OPP[fr], 1.3): R.put('task', *at(v + .68, t), fr)
        v += 2.3
    R.line('cabinet', OPP[fr], 5); [R.line('archive', s, 3) for s in R.blank()[:2]]; any(R.line('printer', s, 1) for s in SIDES); R.writing(SIDES); any(R.line('plant', s, 2, step=4) for s in SIDES); any(R.line('bins', s, 1) for s in SIDES)
def meeting(R, o):
    hor = R.x1 - R.x0 > R.y1 - R.y0; fr = o.get('front', 'x0' if hor else 'y0'); at, a, b, L = R.frame(fr); m = (a + b) / 2; w = min(6.6, L * .5); d = 1.6; c = 1.9 + w / 2; f = 'y1' if hor else 'x1'
    if R.put('meeting', *at(c, m), f, w, d, gap=.3):
        n = int(w / .74)
        for k in range(n):
            for q in (-1, 1): R.put('task', *at(c - w / 2 + (k + .5) * w / n, m + q * (d / 2 + .36)), ('y' if hor else 'x') + ('1' if q < 0 else '0'))
    R.wall('whiteboard', fr, m, z=.95); R.wall('roller', fr, m, z=2.6); R.put('projector', *at(3, m), fr, z=2.8); v = c + w / 2 + 2.6                 # teachers' lounge at the other end
    for t, g in ((m - 1.3, 1), (m + 1.3, 0)): R.put('sofa', *at(v, t), ('y' if hor else 'x') + str(g), 2.0)
    R.put('coffee', *at(v, m), f); R.line('bookcase', OPP[fr], 3); R.line('backbar', OPP[fr], 1) or any(R.line('backbar', s, 1) for s in R.blank()); any(R.line('plant', s, 2, step=5) for s in SIDES); any(R.line('bins', s, 1) for s in SIDES); [R.line('cabinet', s, 3, h=1.0) for s in SIDES]
def computers(R, o):
    fr = R.front(); at, a, b, L = R.frame(fr); teaching_wall(R, fr); w = 1.2; g, k = max(((g, k) for g in (2, 3, 4) for k in (1, 2, 3) if g * k * w + (k - 1) * .85 <= b - a - 1.4), key=lambda q: q[0] * q[1]); w0 = g * k * w + (k - 1) * .85
    for r in range(int((L - 4.2) / 1.6) + 1):
        for c in range(k):
            for i in range(g):
                t = (a + b) / 2 - w0 / 2 + c * (g * w + .85) + (i + .5) * w
                if R.put('desk', *at(2.7 + r * 1.6, t), OPP[fr], w - .02, gap=.005): R.put('task', *at(2.7 + r * 1.6 + .66, t), fr)
    [R.line(q, s, n) for q, n in (('server', 1), ('printer', 1), ('cabinet', 2), ('bins', 1)) for s in (OPP[fr],)]
def gallery(R, o):
    for s in SIDES: R.line('showcase', s, 9, step=1.5, m=.3)
    at, a, b, L = R.frame('x0' if R.x1 - R.x0 > R.y1 - R.y0 else 'y0'); hor = R.x1 - R.x0 > R.y1 - R.y0
    for v in np.arange(2.6, L - 2.0, 2.7):
        for t in (a + (b - a) * .36, a + (b - a) * .66): R.put('showcase', *at(float(v), t), 'y1' if hor else 'x1', 1.4, .7, 1.2, gap=.4)
    [R.line('bulletin', s, 2, z=1.0, step=3) for s in SIDES]; any(R.line('telescope', s, 1) for s in SIDES)
def workshop(R, o):
    wl = R.blank(); R.line('lathe', wl[0], 2, gap=.3); R.line('drillpress', wl[0], 2, gap=.2); R.line('bandsaw', wl[1], 1, gap=.2); R.line('rack', wl[1], 2); R.line('toolboard', wl[2], 2, z=.95); R.line('workbench', wl[2], 2); fr = 'x0' if R.x1 - R.x0 > R.y1 - R.y0 else 'y0'; at, a, b, L = R.frame(fr)
    for v in np.arange(2.8, L - 1.8, 3.0): R.put('workbench', *at(float(v), (a + b) / 2), 'y1' if fr[0] == 'x' else 'x1', gap=.4) and [R.put('roundstool', *at(float(v) + q, (a + b) / 2 + .7), 'y0' if fr[0] == 'x' else 'x0') for q in (-.4, .4)]
    any(R.line('bins', s, 1) for s in wl)
def plantroom(R, o):
    hor = R.x1 - R.x0 > R.y1 - R.y0; at, a, b, L = R.frame('x1' if hor else 'y1')
    for v in (3.0, 7.4): R.put('chiller', *at(v, (a + b) / 2 - .3), 'y1' if hor else 'x1', gap=.4)
    for s in R.blank(): R.line('pump', s, 3 - sum(i['p'] == 'pump' for i in R.items), gap=.25, step=1.1) if sum(i['p'] == 'pump' for i in R.items) < 3 else 0
    any(R.line('panel', s, 2, d=.35, w=.8) for s in R.blank())
def power(R, o):
    at, a, b, L = R.frame('y1'); 
    for t in np.arange(a + 1.9, b - 1.3, 2.4): R.put('transformer', *at(1.5, float(t)), 'y0', gap=.35)
    [R.line('panel', s, 6, d=.5, h=2.1, m=.4) for s in ('x0', 'x1')]
    for t in np.arange(a + 2.0, b - 2.0, .92): R.put('panel', *at(4.6, float(t)), 'y0', d=.6, h=2.1, gap=0)
def shelter(R, o): [R.line('bench', s, 3, step=2.1, m=.6) for s in R.blank()[:3]]; any(R.line('boxes', s, 2) for s in SIDES); any(R.line('bins', s, 1) for s in SIDES)
def helium(R, o): wl = R.blank(); R.line('compressor', wl[0], 1, gap=.2) or R.line('compressor', wl[1], 1, gap=.2); [R.line('dewar', s, 3, gap=.12, step=.9) for s in wl[:2]]; any(R.line('gasrack', s, 2) for s in wl); any(R.line('panel', s, 1, d=.3) for s in wl)
def projection(R, o): desks(R, R.bright(), 2); any(R.line('server', s, 1) for s in R.blank()); any(R.line('cabinet', s, 2) for s in R.blank()); any(R.line('rack', s, 1) for s in R.blank())
def crafts(R, o):
    """教具製作室: work tables with chairs, tool boards, material racks."""
    fr = R.front(); at, a, b, L = R.frame(fr); [R.line('rack', OPP[fr], 3)]; R.line('cabinet', OPP[fr], 2); R.line('toolboard', fr, 2, z=.95); R.line('whiteboard', fr, 1, z=.95); island_rows(R, fr, 1.6, 1.8, 1.3, 'workbench', .9, long=2.2); any(R.line('drillpress', s, 1, gap=.15) for s in SIDES); benchsides(R, [R.bright()], 1); any(R.line('bins', s, 1) for s in SIDES)
def lobby(R, o):
    b = R.bright(); wl = R.blank()
    [R.line('bulletin', s, 2, z=1.0, step=2.6) for s in wl[:3]]; [R.line('bench', s, 2, step=2.3, m=.8) for s in wl[:3]]; R.line('plant', b, 3, step=2.2, m=.4); any(R.line('bins', s, 1) for s in wl)
def commons(R, o):
    """交誼空間: sofas round low tables at the windows, open to the corridor."""
    win = o.get('win') or R.bright(); at, a, b, L = R.frame(win); t = a + 1.7
    while t + 1.4 < b:
        R.put('sofa', *at(.62, t), OPP[win], 2.0); R.put('coffee', *at(1.65, t), OPP[win])
        if L > 3.4: [R.put('stool', *at(2.45, t + q), win, .45, .45) for q in (-.35, .35)]
        t += 3.2
    R.line('plant', win, 3, step=3.2, m=.1); any(R.line('bulletin', s, 1, z=1.0) for s in R.blank()); any(R.line('bins', s, 1) for s in R.blank())
def corridor(R, o):
    """Notice boards on plain corridor walls; nothing stands in the way."""
    for s in SIDES: R.line('bulletin', s, 4, z=1.0, step=o.get('step', 6), m=2)

# room name -> layout; the first match counts
C1 = ('cabinet', 'b', 3)
BY_NAME = [
 ('101 視聽', None), ('普通教室', classroom), ('小型教室', classroom), ('放映室', projection), ('教具製作室', crafts), ('教具展覽', gallery), ('玻璃加工', glasswork), ('化學藥品室', (storage, {'p': 'reagent', 'boxes': 0, 'more': [('flamcab', 2)]})), ('水處理室', water), ('瓦斯', gas),
 ('系學會室', club), ('校友會', club), ('副室', prep), ('系閱覽', reading), ('系辦公室', admin), ('會議室', meeting), ('電腦室', computers), ('核磁共振', (instruments, {'mid': 'nmr', 'n': 2, 'gas': 0})), ('磁天平', (instruments, {'mid': 'magnet', 'n': 3})), ('原子吸收', (instruments, {'n': 4})), ('光譜', instruments), ('分析室', instruments), ('GC-MS', instruments), ('極譜', instruments), ('元素分析', (instruments, {'n': 4})),
 ('教師專題研究室', professor), ('訪問教授', professor), ('專題研究室', research), ('教師研究實驗室', (research, {'desks': 3})), ('教授室', office),
 ('X-Ray', (physlab, {'p': 'labbench', 'walls': [('xray', 'b', 3), ('cabinet', 'b', 2)]})), ('雷射', (physlab, {'p': 'opttable', 'gapd': 1.3})), ('光電', (physlab, {'p': 'opttable', 'gapd': 1.3, 'late': [('instrument', 's', 1)]})), ('光學', (physlab, {'p': 'opttable', 'gapd': 1.3})), ('熱學', (physlab, {'p': 'heatbench'})),
 ('高溫超導', (physlab, {'p': 'labbench', 'walls': [('dewar', 'b', 2), ('gasrack', 'b', 1), ('cabinet', 'b', 2)], 'late': [('magnet', 's', 1), ('dewar', 's', 1)]})), ('磁性材料', (physlab, {'p': 'labbench', 'walls': [('magnet', 'b', 2), ('cabinet', 'b', 2)], 'late': [('instrument', 's', 1)]})), ('固態', (physlab, {'p': 'labbench', 'walls': [('kiln', 'b', 1), ('cabinet', 'b', 3), ('dewar', 'b', 1)], 'late': [('instrument', 's', 1)]})),
 ('原子物理', (physlab, {'p': 'labbench', 'walls': [('gasrack', 'b', 1), ('cabinet', 'b', 3)], 'late': [('instrument', 's', 1)]})), ('近代物理', (physlab, {'p': 'labbench', 'late': [('instrument', 's', 1)]})), ('電子物理', (physlab, {'p': 'labbench'})), ('電磁學', (physlab, {'p': 'labbench'})), ('地球科學', (physlab, {'p': 'folding', 'walls': [('showcase', 'b', 2), ('cabinet', 'b', 2)], 'late': [('globe', 's', 2), ('telescope', 's', 1), ('showcase', 's', 1)]})), ('普通物理', physlab),
 ('教材教法實驗室', physlab), ('化學實驗', chemlab), ('有機', chemlab), ('分析實驗室', chemlab), ('綜合工廠', workshop), ('樣品準備室', (research, {'desks': 0})), ('空調主機房', plantroom), ('受電室', power), ('避難室', shelter), ('氦氣', helium), ('準備室', (storage, {'p': 'cabinet', 'more': [('labbench', 2)]})),
 ('器材室', storage), ('儲藏', storage), ('水池', None), ('門廳南側室', (storage, {'p': 'archive'})), ('門廳北側室', (storage, {'p': 'archive'})), ('玄關', lobby), ('門廳', lobby), ('交誼空間', commons), ('南翼走廊', corridor), ('東側走廊', corridor), ('走廊', corridor)]
OVERRIDE = {('gauss', '2', '202'): {'front': 'x1'}, ('gauss', '1', '102'): {'rect': (-25.2, 48.4, -8.2, 54.8)}}                                                  # (building, floor key, start of the room name): options

def layout(name, o):
    for k, v in BY_NAME:
        if k in name:
            if v is None: return None, {}
            f, q = v if isinstance(v, tuple) else (v, {}); return f, {**q, **o}
    return None, {}

def furnish(building, key, rooms, doors, windows, ceiling=3.3, skip=(), extra_keep=()):
    """rooms: [(name, polygon)], doors: [(a, b)], windows: [(a, b)], extra_keep: polygons to stay clear of. Returns pieces, blocks, remarks."""
    gaps = [LineString(d) for d in doors]; win = unary_union([LineString(w).buffer(.1) for w in windows] + [Point(1e6, 1e6).buffer(.1)]); pieces, remarks = [], []
    keep = unary_union([g.buffer(1.05, cap_style=2) for g in gaps] + [g.buffer(.18, cap_style=3) for g in gaps] + list(extra_keep)); TF.Room.gaps = gaps; Room.open_ = unary_union([p for _, p in rooms])
    for i, (name, poly) in enumerate(rooms):
        o = next((v for (b, f, n), v in OVERRIDE.items() if (b, f) == (building, key) and name.startswith(n)), {}); kind, o = layout(name, {'v': i, **o})
        if kind is None or name in skip: continue
        full = poly.buffer(-.012, join_style=2); zones = [(kind, o)]; items, used = [], []
        for fn, q in zones:
            z = full.intersection(box(*q['rect'])) if 'rect' in q else full; z = max(getattr(z, 'geoms', [z]), key=lambda g: g.area)
            R = Room(z, keep.intersection(poly.buffer(1)), win.intersection(poly.buffer(.8)), full); R.used = used; fn(R, {**q}); items += R.items
        own = [g for g in gaps if g.distance(poly) < .4]; body = poly.buffer(.05, join_style=2)
        def state(its):
            """(doors that cannot be reached from each other, floor nobody can reach)."""
            walk = body.difference(unary_union([footprint(k) for k in its if k['p'] not in WALL])).buffer(-WALK); parts = [g for g in getattr(walk, 'geoms', [walk]) if not g.is_empty]
            if not parts: return 9, poly.area
            at = {min(range(len(parts)), key=lambda j: parts[j].distance(g)) for g in own} or {max(range(len(parts)), key=lambda j: parts[j].area)}
            return len(at) - 1, sum(g.area for j, g in enumerate(parts) if j not in at)
        now = state(items)
        for _ in range(8):                                     # take the piece away that stands in the way
            if kind is corridor or (now[0] == 0 and now[1] < 1.0): break
            best = min(((*state(items[:j] + items[j + 1:]), -j) for j, k in enumerate(items) if k['p'] not in WALL), default=None)
            if best is None or best[:2] >= now: break
            del items[-best[2]]; now = best[:2]
        if kind is not corridor and (now[0] or now[1] > 1.0): remarks.append((name, 'way through', now[0], round(now[1], 1)))
        n = sum(k['p'] not in WALL for k in items)
        if n < 3 and kind is not corridor and poly.area > 4: remarks.append((name, 'only', n))
        for k in items:
            if k['p'] == 'projector': k['z'] = round(ceiling - .45, 3)
            if k['p'] == 'roller': k['z'] = round(min(k['z'], ceiling - .15), 3)
            pieces.append({**k, 'room': name})
    return pieces, seat_blocks(pieces), remarks

def seat_blocks(pieces): return [[round(v, 3) for v in footprint(k).bounds] for k in pieces if k['p'] not in WALL]

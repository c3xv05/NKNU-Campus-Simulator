"""Preliminary furniture of 科技大樓 (user 2026-12-24: 「內部先初步做傢俱」). Room uses are the names on the drawings; positions are
model approximations except 527, whose seats are drawn. Every item stays inside its room, off door swings and off other items.

ROOMS[floor] = (number, seed point in drawing metres, kind, options). Options: rect = clip in the room's own axes, a = 30 for the rotated wings,
front = wall the class looks at (x0, x1, y0, y1), win = window side of an office.
Items: {p: piece, at: [x, y], f: facing side, a: extra rotation in degrees, w, d, h, z} for buildings/zhili/furniture.js.
"""
import math
from shapely import affinity
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
from technology_rooms import P, UV
SIZE = {'seatB': (.6, .95, .83), 'theatre': (.5, .48, .95), 'podium': (1.1, .6, 1.0), 'projector': (.38, .34, .3), 'clock': (.3, .04, .3), 'desk': (1.3, .7, .75), 'execdesk': (1.8, .85, .76), 'task': (.56, .56, .98), 'exec': (.64, .6, 1.18),
        'chair': (.46, .5, .84), 'cabinet': (.9, .45, 1.8), 'bookcase': (.9, .34, 1.9), 'archive': (.9, .5, 2.0), 'rack': (1.2, .5, 1.9), 'printer': (.62, .62, 1.1), 'plant': (.4, .4, 1.2), 'bins': (.96, .3, .54), 'basin': (.7, .5, .84),
        'server': (.6, .85, 2.0), 'fridge': (.8, .75, 2.05), 'boxes': (1.0, .8, .4), 'coffee': (1.1, .55, .42), 'bench': (1.65, .5, .8), 'sofa': (1.8, .8, .8), 'meeting': (2.4, 1.1, .75), 'folding': (1.8, .6, .74), 'panel': (.9, .3, 2.0), 'lockers': (1.2, .45, 1.8),
        'ahu': (2.2, 1.0, 1.9), 'counter': (2.4, .6, 1.05), 'backbar': (1.8, .6, .92), 'board': (4.4, .08, 1.25), 'whiteboard': (2.4, .06, 1.15), 'bulletin': (1.8, .05, 1.1), 'screen': (2.4, .1, 1.7), 'roller': (2.4, .1, .1), 'medicine': (.9, .4, 1.8),
        'labbench': (1.8, .75, .8), 'roundstool': (.34, .34, .46), 'workbench': (1.8, .8, .85), 'lathe': (1.9, .85, 1.35), 'drillpress': (.55, .75, 1.75), 'bandsaw': (.75, .7, 1.85), 'tablesaw': (1.5, 1.2, .9), 'engine': (.95, .65, 1.15), 'weldbooth': (1.15, .9, 2.0),
        'kiln': (1.1, 1.1, 1.65), 'wheel': (.65, .75, .6), 'drafting': (1.05, .7, .95), 'compressor': (1.5, .6, 1.2), 'spraybooth': (2.6, 1.3, 2.3), 'showcase': (1.2, .5, 1.85), 'toolboard': (2.0, .06, 1.1), 'transformer': (1.6, 1.2, 1.9), 'pressbrake': (2.2, 1.0, 1.7), 'sinkrow': (2.4, .5, .85), 'booth': (1.0, .8, 1.35)}
WALL = {'board', 'whiteboard', 'bulletin', 'screen', 'roller', 'projector', 'clock', 'toolboard'}
YAW = {'y1': 0, 'x1': 90, 'y0': 180, 'x0': 270}
OPP = {'x0': 'x1', 'x1': 'x0', 'y0': 'y1', 'y1': 'y0'}
def footprint(it):
    if it['p'] in WALL: return None
    w, d, _ = SIZE[it['p']]; w, d = it.get('w', w), it.get('d', d)
    if it['f'][0] == 'x': w, d = d, w
    return affinity.rotate(box(it['at'][0] - w / 2, it['at'][1] - d / 2, it['at'][0] + w / 2, it['at'][1] + d / 2), it.get('a', 0), origin=tuple(it['at']))

class Room:
    def __init__(s, poly, keep, a=0, win=None):
        s.poly, s.keep, s.a, s.items, s.used, s.win = poly, keep, a, [], [], win
        s.loc = affinity.rotate(poly, -a, origin=(0, 0)); s.x0, s.y0, s.x1, s.y1 = s.loc.bounds
    def out(s, x, y): c, k = math.cos(math.radians(s.a)), math.sin(math.radians(s.a)); return x * c - y * k, x * k + y * c
    def put(s, p, x, y, f, w=None, d=None, h=None, z=0, gap=.02, force=False):
        W, D, H = SIZE[p]; X, Y = s.out(x, y); it = {'p': p, 'at': [round(X, 3), round(Y, 3)], 'f': f, 'w': w or W, 'd': d or D, 'h': h or H}
        if s.a: it['a'] = s.a
        if z: it['z'] = round(z, 3)
        q = footprint(it)
        if q is not None and not force:
            g = q.buffer(gap, join_style=2)
            if not s.poly.contains(q) or g.intersects(s.keep) or any(g.intersects(u) for u in s.used): return False
        if q is not None: s.used.append(q)
        s.items.append(it); return True
    def wallpos(s, side, t, w, d):
        """Centre position against the wall on `side` at coordinate t, or None."""
        lo, hi = (s.x0, s.x1) if side[0] == 'x' else (s.y0, s.y1); sg = 1 if side[1] == '0' else -1; e = lo if sg > 0 else hi
        for k in range(30):
            c = e + sg * (.02 + d / 2 + .05 * k); r = box(c - d / 2, t - w / 2, c + d / 2, t + w / 2) if side[0] == 'x' else box(t - w / 2, c - d / 2, t + w / 2, c + d / 2)
            if s.loc.contains(r): return c
        return None
    def wall(s, p, side, t, w=None, d=None, h=None, z=0, gap=.02):
        W, D, H = SIZE[p]; c = s.wallpos(side, t, w or W, d or D)
        if c is None: return False
        f = OPP[side]; x, y = (c, t) if side[0] == 'x' else (t, c)
        if p in WALL:                                        # needs a wall right behind it
            sg = -1 if side[1] == '0' else 1; b = (x + sg * .3, y) if side[0] == 'x' else (x, y + sg * .3)
            if s.loc.buffer(.02).contains(Point(b)) or any(Point(s.out(*b)).distance(k) < (w or W) / 2 for k in s.gaps): return False
        elif (h or H) > 1.0 and s.win is not None and Point(s.out(x, y)).buffer((w or W) / 2).intersects(s.win): return False
        return s.put(p, x, y, f, w, d, h, z, gap)
    def along(s, p, side, a, b, w=None, step=None, n=99, **k):
        w0 = w or SIZE[p][0]; t = a + w0 / 2; m = 0
        while t + w0 / 2 <= b + .01 and m < n:
            if s.wall(p, side, t, w, **k): m += 1; t += step or w0 + .02
            else: t += .15
        return m
    def span(s, side): return (s.y0, s.y1) if side[0] == 'x' else (s.x0, s.x1)
    gaps = []

def office(R, o):
    win = o['win']; far = OPP[win]; sg = 1 if win[1] == '0' else -1; hor = win[0] == 'x'; a, b = R.span(win); m = (a + b) / 2
    e = (R.x0 if sg > 0 else R.x1) if hor else (R.y0 if sg > 0 else R.y1); at = lambda d, t: (e + sg * d, t) if hor else (t, e + sg * d)
    sd = ('y0', 'y1') if hor else ('x0', 'x1'); v = o.get('v', 0) % 3; s0, s1 = sd if v != 1 else sd[::-1]; lean = -.25 if s0[1] == '1' else .25
    R.put('desk', *at(1.62, m + lean), win, 1.5, .75); R.put('task', *at(.8, m + lean), far)
    lo, hi = (R.x0, R.x1) if hor else (R.y0, R.y1)
    R.along('bookcase', s0, lo + .7, hi - 1.0, n=3); R.along('cabinet', s1, lo + .3, hi - .8, n=1 + v % 2); R.along('archive', s0, lo + .4, hi - .8, n=1)
    for q in (-.35, .35): R.put('chair', *at(2.5, m + lean + q), win)
    if R.poly.area > 21: R.along('sofa', s1, lo + 1.2, hi - 1.0, w=1.5, n=1)
    R.along('whiteboard', s1, lo + .5, hi - .9, w=1.5, z=1.0, n=1); R.along('plant', win, a, b, n=1)
def classroom(R, o):
    fr = o['front']; hor = fr[0] == 'x'; sg = 1 if fr[1] == '0' else -1; a, b = R.span(fr); m = (a + b) / 2; e = (R.x0 if sg > 0 else R.x1) if hor else (R.y0 if sg > 0 else R.y1); L = (R.x1 - R.x0) if hor else (R.y1 - R.y0)
    at = lambda d, t: (e + sg * d, t) if hor else (t, e + sg * d); back = OPP[fr]
    R.wall('board', fr, m, min(4.4, (b - a) * .55), z=.9); R.wall('roller', fr, m, 2.2, z=2.72); R.put('projector', *at(min(3.2, L * .55), m), fr, z=2.9)
    px = m + (b - a) * .32; R.put('podium', *at(1.05, px), back) or R.put('podium', *at(1.05, 2 * m - px), back)
    n = int((b - a - .5) / 1.02); rows = int((L - 2.35) / 1.12); w0 = (n - 1) * 1.02
    for r in range(rows):
        for c in range(n): R.put('seatB', *at(2.45 + r * 1.12, m - w0 / 2 + c * 1.02), fr, gap=.05)
    R.along('bulletin', back, a + .5, b - .5, z=.95, n=2, step=2.4); R.along('clock', back, m - .3, m + .6, z=2.5, n=1); R.along('bins', back, a + .2, b, n=1); R.along('cabinet', back, a + .2, b, n=1, h=1.0)
def seminar(R, o):
    hor = R.x1 - R.x0 > R.y1 - R.y0; L, W = (R.x1 - R.x0, R.y1 - R.y0) if hor else (R.y1 - R.y0, R.x1 - R.x0); cx, cy = (R.x0 + R.x1) / 2 + o.get('dx', 0), (R.y0 + R.y1) / 2 + o.get('dy', 0)
    w = max(1.8, min(o.get('w', 7), L - 2.9)); d = min(1.5, max(1.0, W - 3.2)); f = 'y1' if hor else 'x1'
    if not R.put('meeting', cx, cy, f, w, d): w -= 1; R.put('meeting', cx, cy, f, w, d)
    n = max(2, int(w / .72)); ch = o.get('chair', 'chair')
    for k in range(n):
        t = (k + .5) * w / n - w / 2
        for q, g in ((-1, '1'), (1, '0')): R.put(ch, *((cx + t, cy + q * (d / 2 + .3)) if hor else (cx + q * (d / 2 + .3), cy + t)), ('y' if hor else 'x') + g)
    A = ('x0', 'x1') if hor else ('y0', 'y1'); done = [R.wall('whiteboard', s, (cy if hor else cx) + k, min(2.4, W * .55), z=.95) for k in (0,) for s in A]
    if any(done): s = A[done.index(True)]; R.wall('roller', s, cy if hor else cx, 2.0, z=2.72)
    R.put('projector', cx, cy, A[0], z=2.9)
    for s in (('y0', 'y1') if hor else ('x0', 'x1')): R.along('cabinet', s, *([R.x0 + .2, R.x1 - .2] if hor else [R.y0 + .2, R.y1 - .2]), n=2 if W > 4 else 1, h=1.0); 
    R.along('plant', A[1], *R.span(A[1]), n=1)
def benches(R, o):
    """Rows of teaching benches across the room, stools (or chairs) behind each."""
    fr = o['front']; hor = fr[0] == 'x'; sg = 1 if fr[1] == '0' else -1; a, b = R.span(fr); m = (a + b) / 2 + o.get('off', 0); e = (R.x0 if sg > 0 else R.x1) if hor else (R.y0 if sg > 0 else R.y1); L = (R.x1 - R.x0) if hor else (R.y1 - R.y0); back = OPP[fr]
    at = lambda d, t: (e + sg * d, t) if hor else (t, e + sg * d); p, seat = o.get('p', 'labbench'), o.get('seat', 'roundstool'); w, d, _ = SIZE[p]; w = o.get('w', w); per = o.get('per', 2); step = o.get('step', 1.9)
    if not o.get('plain'):
        R.wall('board', fr, m, min(4.4, (b - a) * .5), z=.9) or R.along('whiteboard', fr, a + .4, b - .4, z=.95, n=1); R.wall('roller', fr, m, 2.2, z=2.72); R.put('projector', *at(3.6, m), fr, z=2.9); R.put('podium', *at(1.1, m + min(3, (b - a) * .3)), back)
    s0 = o.get('start', 2.6); group = o.get('group', 2); aisle = o.get('aisle', 1.25); y = a + o.get('side', .9); T = []
    while y + w <= b - .5:
        for k in range(group):
            if y + w <= b - .5: T.append(y + w / 2); y += w + (o.get('sep', .02))
        y += aisle
    if T: sh = ((a + o.get('side', .9)) + (b - .5) - T[0] - T[-1]) / 2 * .6; T = [t + sh for t in T]
    for r in range(int((L - s0 - o.get('end', 1.3)) / step) + 1):
        for t in T:
            if R.put(p, *at(s0 + r * step, t), back, o.get('w')):
                for k in range(per): R.put(seat, *at(s0 + r * step + d / 2 + SIZE[seat][1] / 2 + .06, t + ((k + .5) / per - .5) * w), fr)
    for s in o.get('store', [back]): R.along(o.get('sp', 'cabinet'), s, *[v + q for v, q in zip(R.span(s), (.3, -.3))], n=o.get('sn', 4))
    R.along('bins', back, a, b, n=1)
def storage(R, o):
    R.keep = R.keep.buffer(.3)                                # leave a way in past the racks
    p = o.get('p', 'rack'); w, d, _ = SIZE[p]; hor = R.x1 - R.x0 > R.y1 - R.y0
    for s in (('y0', 'y1') if hor else ('x0', 'x1')): R.along(p, s, *R.span(s))
    if (R.y1 - R.y0 if hor else R.x1 - R.x0) > 4.6:
        lo, hi, a, b = (R.y0, R.y1, R.x0, R.x1) if hor else (R.x0, R.x1, R.y0, R.y1); k = lo + 2.2
        while k + d < hi - 1.6:
            t = a + 1.3 + w / 2
            while t + w / 2 < b - 1.2: [R.put(p, *((t, k + q) if hor else (k + q, t)), ('y' if hor else 'x') + g) for q, g in ((0, '0'), (d + .03, '1'))]; t += w + .02
            k += 2 * d + 1.5
    if o.get('boxes', 1): R.along('boxes', 'x0' if hor else 'y0', *R.span('x0' if hor else 'y0'), n=2)
def workshop(R, o):
    """Benches in islands plus machines along the walls: list of (piece, side, count)."""
    for p, s, n, *ab in o.get('walls', []): R.along(p, s, *(ab or [v + q for v, q in zip(R.span(s), (.3, -.3))]), n=n, **({'z': .95} if p == 'toolboard' else {'gap': .15}))
    for p, x0, y0, nx, ny, sx, sy, f, st in o.get('grid', []):
        for i in range(nx):
            for j in range(ny):
                x, y = x0 + i * sx, y0 + j * sy
                if R.put(p, x, y, f, gap=.25) and st:
                    D = SIZE[p][1] / 2 + .28
                    for q in ((-.45, .45) if SIZE[p][0] > 1.2 else (0,)): R.put(st, *((x + q, y + (D if f == 'y1' else -D)) if f[0] == 'y' else (x + (D if f == 'x1' else -D), y + q)), OPP[f])
def library(R, o):
    s = o['shelf']; a, b = R.span(s)
    for q in o.get('walls', [s]): R.along('bookcase', q, *R.span(q))
    seminar(R, {'w': o.get('w', 3.6), **{k: o[k] for k in ('dx', 'dy') if k in o}})
def adminoffice(R, o):
    f = o.get('front', 'y0'); y = R.y0 + 2.0 + o.get('dy', 0)
    if o.get('counter'): x, yy, ff, w = o['counter']; R.put('counter', x, yy, ff, w)
    while y < R.y1 - 1.2:
        for x in o['cols']:
            if R.put('desk', x, y, 'y1', 1.4): R.put('task', x, y + .7, 'y0')
        y += 1.95
    for s in o.get('store', ['x0']): R.along(o.get('sp', 'cabinet'), s, *R.span(s), n=6)
    R.along('printer', o.get('ps', 'y0'), *R.span(o.get('ps', 'y0')), n=1); R.along('plant', 'y1', *R.span('y1'), n=1); R.along('whiteboard', 'y1', *R.span('y1'), z=1.0, n=1, w=1.8)
def pantry(R, o): R.wall('backbar', o['s'], sum(R.span(o['s'])) / 2 + o.get('t', 0), o.get('w', 1.6), .5) or R.along('backbar', o['s'], *R.span(o['s']), w=1.1, d=.5, n=1); R.along('fridge', o['s2'], *R.span(o['s2']), w=.65, d=.65, h=1.7, n=1); R.along('bins', o['s2'], *R.span(o['s2']), n=1, w=.64)
def gallery(R, o):
    for s in o.get('walls', []): s, *ab = [s] if isinstance(s, str) else s; R.along('showcase', s, *(ab or [v + q for v, q in zip(R.span(s), (.4, -.4))]), step=o.get('step', 1.9))
    for x, y, f in o.get('isle', []): R.put('showcase', x, y, f, 1.4, .7, 1.3)
    for s in o.get('bul', []): R.along('bulletin', s, *[v + q for v, q in zip(R.span(s), (.6, -.6))], z=1.0, step=2.6, w=2.0)
    for x, y, f in o.get('seats', []): R.put('bench', x, y, f)
    for s in o.get('plants', []): R.along('plant', s, *R.span(s), step=3.2)
def power(R, o):
    for k in range(3): R.put('transformer', R.x0 + 2.2 + k * 2.9, (R.y0 + R.y1) / 2 - .4, 'y1')
    for s in ('y0', 'x1', 'x0'): R.along('panel', s, *[v + q for v, q in zip(R.span(s), (.4, -.4))], w=.9, d=.5, h=2.1, n=6)
def machine(R, o): R.along(o['p'], o['s'], *R.span(o['s']), n=o.get('n', 2), gap=.2); R.along('panel', o.get('s2', o['s']), *R.span(o.get('s2', o['s'])), n=1); R.along('rack', o.get('s2', o['s']), *R.span(o.get('s2', o['s'])), n=2)
def custom(R, o):
    for i in o['items']: R.put(*i) if i[0] not in WALL else R.wall(i[0], i[1], i[2], i[3], z=i[4])
def none(R, o): pass

W_, E_ = 'x0', 'x1'
def _research(n0, ys, x, win, order=1): return [(f'{n0}-{k}', (x, y), office, {'win': win, 'v': i}) for i, (k, y) in enumerate(ys)]
ROOMS = {
 '1F': [
  ('113', (28, 45), workshop, {'walls': [('cabinet', 'y1', 6), ('toolboard', 'x0', 2), ('rack', 'x0', 2)], 'grid': [('engine', 25.6, 33.0, 2, 4, 2.6, 2.3, 'x1', None), ('workbench', 26.0, 43.6, 2, 3, 3.4, 2.3, 'y1', 'roundstool')]}),
  ('113', (44.6, 45), workshop, {'rect': (33.3, 37, 46.0, 51.3), 'walls': [('toolboard', 'y0', 4), ('drillpress', 'y0', 6)], 'grid': [('workbench', 35.6, 40.6, 4, 5, 2.6, 2.15, 'y1', 'roundstool')]}),
  ('113', (50, 45), workshop, {'rect': (46.7, 37, 56.0, 58), 'walls': [('lathe', 'y0', 1)], 'grid': [('pressbrake', 49.0, 40.4, 2, 1, 3.6, 3, 'y1', None), ('lathe', 48.8, 43.6, 2, 4, 3.6, 2.2, 'y1', None), ('workbench', 50.0, 53.2, 2, 2, 2.9, 2.3, 'y1', None)]}),
  ('113', (50, 61), workshop, {'rect': (46.6, 58, 58, 64.1), 'walls': [('kiln', 'x1', 2), ('toolboard', 'y1', 3)], 'grid': [('weldbooth', 47.45, 63.45, 4, 1, 1.32, 1, 'y0', None), ('workbench', 49.6, 59.7, 1, 1, 1, 1, 'y1', None)]}),
  ('117', (31.5, 33.5), storage, {}), ('117', (47.6, 33.3), storage, {}), ('118', (52.6, 33.5), adminoffice, {'cols': (50.9, 53.6), 'store': ['x1'], 'dy': -.4}),
  ('122', (42.9, 54.2), adminoffice, {'cols': (41.4, 44.0), 'store': ['y1'], 'dy': -.6}), ('112', (27.7, 59.3), storage, {'p': 'rack'}),
  ('124', (44.6, 70.2), storage, {'p': 'rack'}), ('125', (54.1, 68.8), workshop, {'walls': [('spraybooth', 'y0', 2), ('rack', 'x0', 2), ('cabinet', 'x1', 2)], 'grid': [('workbench', 53.6, 68.4, 1, 1, 2.4, 2, 'y1', None)]}),
  ('126', (52.5, 76.3), machine, {'a': 30, 'p': 'compressor', 's': 'x1', 's2': 'y0'}), ('103', (24, 74), adminoffice, {'cols': (23.4,), 'store': ['x0'], 'dy': 0}), ('104', (27.5, 77), storage, {'a': 30, 'p': 'rack'}),
  ('105', (30.6, 80.5), adminoffice, {'a': 30, 'cols': (64.6, 67.0), 'store': ['x0'], 'dy': -1.1}), ('107', (32, 77.5), storage, {'a': 30, 'rect': (64.0, 49.5, 70.0, 52.95)}),
  ('102', (22.6, 91.3), workshop, {'a': 30, 'rect': (55.9, 56.5, 74.6, 85.6), 'walls': [('toolboard', 'y0', 3), ('cabinet', 'y0', 5), ('drillpress', 'x0', 3), ('bandsaw', 'x0', 4), ('rack', 'x1', 5)],
    'grid': [('tablesaw', 59.2, 60.4, 1, 3, 1, 3.2, 'x1', None), ('lathe', 58.8, 70.6, 1, 4, 1, 2.8, 'x1', None), ('workbench', 63.6, 60.0, 3, 9, 3.0, 2.45, 'y1', 'roundstool')]}),
  ('127', (70.7, 84.7), power, {'rect': (65.6, 77.5, 76, 85.9)}), ('128', (70, 88), storage, {}), ('129', (74, 88), storage, {'rect': (70.45, 86.3, 75.5, 90.3)}),
  ('130', (66.7, 97.4), workshop, {'rect': (57.4, 90, 76, 107.3), 'walls': [('kiln', 'y0', 4, 62.6, 68.8), ('rack', 'x1', 5)], 'grid': [('sinkrow', 57.85, 92.2, 1, 2, 1, 2.45, 'x1', None), ('sinkrow', 75.6, 103.2, 1, 2, 1, 2.45, 'x0', None), ('wheel', 60.6, 93.0, 2, 6, 1.6, 1.7, 'x1', 'roundstool'), ('workbench', 65.4, 93.4, 3, 6, 3.0, 2.2, 'y1', 'roundstool')]}),
  ('', (62, 88), workshop, {'rect': (57.4, 86.5, 62, 90), 'walls': [('rack', 'x0', 2)]}),
  ('120', (44, 78), gallery, {'a': 30, 'rect': (74, 38, 92, 50), 'seats': [(77.0, 47.9, 'y0'), (79.2, 47.9, 'y0')], 'plants': []}), ('111', (61.8, 83), pantry, {'s': 'x1', 's2': 'y1', 'w': 1.2, 'rect': (59, 81, 62.9, 84.2)}),
 ],
 '2F': [
  *_research('212', [(k, 56.4 - 3.49 * (k - 1)) for k in range(1, 13)], 26, 'x0'), *_research('212', [(k, 18 + 3.49 * (k - 18)) for k in range(18, 30)], 53, 'x1'),
  ('212-13', (25.4, 12), office, {'win': 'x0'}), ('212-14', (30.3, 12.2), office, {'win': 'y0', 'v': 1}), ('212-15', (34.8, 13), office, {'win': 'y0', 'rect': (33.4, 9, 36.6, 16.2)}), ('212-16', (44.2, 13), office, {'win': 'y0', 'v': 1, 'rect': (42.8, 9, 45.9, 16.2)}), ('212-17', (48.3, 12.2), office, {'win': 'y0'}),
  ('204', (17, 85), adminoffice, {'a': 30, 'rect': (57.6, 62.5, 62.3, 80), 'cols': (59.0, 61.0), 'store': ['x1'], 'sp': 'rack'}), ('202', (11.6, 99.5), benches, {'a': 30, 'front': 'y1', 'p': 'folding', 'seat': 'chair', 'per': 3, 'step': 1.5, 'group': 1, 'aisle': 1.0, 'sn': 0}),
  ('205', (25, 90), adminoffice, {'a': 30, 'rect': (64.9, 62, 71.3, 77), 'cols': (67.0, 69.2), 'store': ['x0'], 'sp': 'bookcase'}), ('207', (31, 80), seminar, {'a': 30, 'rect': (65, 55.6, 74.6, 62), 'w': 3}), ('203', (22, 103), storage, {'a': 30, 'rect': (66.45, 73.5, 74.6, 86), 'p': 'archive', 'boxes': 0}),
  ('222', (70.4, 77.7), library, {'shelf': 'y0', 'walls': ['y0', 'x0'], 'w': 4.5, 'dx': .8, 'dy': .6}), ('223', (71.7, 87.4), seminar, {'w': 4.6, 'chair': 'task'}), ('224', (71.7, 93.9), custom, {'items': [('sofa', 72.2, 91.6, 'y1', 2.2), ('coffee', 72.2, 92.9, 'y1'), ('sofa', 72.2, 94.3, 'y0', 2.2), ('sofa', 74.9, 93.0, 'x0', 1.5), ('backbar', 69.6, 96.2, 'y0', 1.8), ('fridge', 71.2, 96.1, 'y0'), ('cabinet', 73.5, 96.2, 'y0'), ('plant', 75.3, 96.0, 'y0'), ('meeting', 69.6, 93.7, 'y1', 1.4, .9), ('chair', 69.6, 92.9, 'y1'), ('chair', 69.6, 94.5, 'y0')]}),
  ('225', (71.5, 101.7), storage, {'p': 'archive'}), ('217', (61, 94), adminoffice, {'rect': (57.4, 86.6, 65.4, 101.2), 'cols': (59.4, 61.9), 'store': ['x1'], 'counter': (62.6, 88.6, 'y0', 3.0), 'dy': 1.6}), ('218', (61.5, 104.5), office, {'win': 'x0', 'v': 1}),
  ('210', (26.8, 60.4), storage, {}), ('211', (30.7, 60.2), pantry, {'s': 'x1', 's2': 'y0', 'w': 1.5}), ('211', (61.5, 83.1), pantry, {'s': 'x1', 's2': 'y1', 'w': 1.2}),
 ],
 '3F': [
  *[('318' if y > 20 else '', (26.8, y), seminar, {'w': 3.4}) for y in (11.2, 15.7, 20.7)], *[('', (52.3, y), classroom, {'front': 'x1'}) for y in (15.7, 20.7)], *[('', (x, y), classroom, {'front': 'y0'}) for y in (26.8, 33.8, 40.8) for x in (25.6, 53.6)],
  *[('317' if x < 30 else '', (x, 47.7), classroom, {'front': 'y0'}) for x in (26, 53.1)], ('315', (25.6, 54.8), classroom, {'front': 'y0'}), ('', (53.6, 54.8), classroom, {'front': 'y0'}),
  ('310', (26.8, 60.4), storage, {}), ('311', (30.7, 60.2), pantry, {'s': 'x1', 's2': 'y0', 'w': 1.5}), ('311', (61.5, 83.1), pantry, {'s': 'x1', 's2': 'y1', 'w': 1.2}),
  ('', (25, 81), benches, {'a': 30, 'rect': (55.9, 50.3, 69.8, 61.8), 'front': 'x0', 'p': 'folding', 'seat': 'chair', 'per': 3, 'step': 1.5, 'w': 1.8, 'group': 2, 'aisle': 1.3, 'start': 3.2, 'store': ['x1'], 'sn': 3}),
  ('307', (15.5, 84), storage, {'a': 30, 'rect': (54.5, 62.2, 58.8, 67.4)}), ('312', (20, 86.8), storage, {'a': 30, 'p': 'showcase'}), ('312', (23.5, 88.3), storage, {'a': 30, 'p': 'showcase'}), ('313', (26.6, 90.2), office, {'a': 30, 'win': 'y0'}),
  ('', (16.1, 95.3), workshop, {'a': 30, 'walls': [('toolboard', 'y0', 2), ('cabinet', 'y0', 6), ('rack', 'y1', 2)], 'grid': [('workbench', 58.6, 71.0, 3, 4, 3.1, 2.2, 'y1', 'roundstool')]}),
  ('303', (8.5, 100), storage, {'a': 30, 'rect': (55, 79.6, 59.6, 86)}), ('', (14, 102.5), storage, {'a': 30, 'rect': (60, 79.5, 71.0, 83), 'p': 'rack'}), ('304', (20.5, 109), storage, {'a': 30, 'rect': (71.6, 80, 74.6, 86)}),
  ('', (27.3, 97.4), seminar, {'a': 30, 'w': 3.4}), ('', (25.1, 104.8), seminar, {'a': 30, 'rect': (71.6, 72.5, 76, 79.7), 'w': 3.4}),
  ('324', (70.4, 78), gallery, {'rect': (65.6, 72, 76, 87.4), 'walls': ['y0', ('x0', 72.4, 84.0)], 'step': 1.45, 'isle': [(68.8, 76.8, 'y1'), (72.0, 76.8, 'y1'), (68.8, 80.6, 'y1'), (72.0, 80.6, 'y1')]}),
  ('325', (66, 88.9), storage, {}), ('326', (72.4, 88.9), storage, {}), ('', (71.3, 99), benches, {'front': 'y0', 'seat': 'roundstool', 'w': 1.8, 'step': 1.9}), ('', (61.9, 91.5), gallery, {'walls': ['y0'], 'step': 1.5}), ('', (61.9, 100.6), benches, {'front': 'y0', 'w': 1.8, 'group': 2, 'side': .7, 'step': 1.9}),
 ],
 '4F': [
  ('414', (27, 12), benches, {'rect': (23, 9, 33.1, 16.6), 'front': 'x0', 'plain': 1, 'start': 1.5, 'step': 2.2, 'group': 1, 'aisle': .8}), ('414', (48, 12), benches, {'rect': (46.2, 9, 51.6, 16.6), 'front': 'y0', 'plain': 1, 'store': [], 'start': 1.5, 'step': 2.2, 'group': 1, 'aisle': .8}),
  ('413', (23.7, 19.8), storage, {}), ('413', (55.4, 19.8), storage, {}),
  ('412', (27, 33), benches, {'rect': (22, 23.4, 32.9, 44), 'front': 'y0', 'w': 1.8, 'group': 2, 'aisle': 1.2, 'step': 1.95, 'side': .8}), ('412', (27, 50), benches, {'rect': (20.4, 44.2, 32.9, 58), 'front': 'y0', 'plain': 1, 'p': 'desk', 'seat': 'task', 'per': 1, 'w': 1.3, 'group': 3, 'aisle': 1.2, 'step': 1.75, 'start': 2.2}),
  ('415', (52, 33), benches, {'rect': (46.3, 23.4, 57.2, 44), 'front': 'y0', 'w': 1.8, 'group': 2, 'aisle': 1.2, 'step': 1.95, 'side': .8}), ('415', (52, 50), workshop, {'rect': (46.3, 44.2, 58.7, 58), 'walls': [('server', 'y1', 4), ('cabinet', 'y1', 4)], 'grid': [('labbench', 48.6, 46.4, 3, 5, 3.4, 2.15, 'y1', 'roundstool')]}),
  ('422', (42.8, 60.2), storage, {}), ('417', (42.6, 70.1), workshop, {'grid': [('booth', 41.0, 66.2, 2, 4, 1.9, 1.7, 'x1', None)], 'walls': [('panel', 'y0', 1)]}),
  ('418', (51.8, 64), benches, {'rect': (45.6, 59, 57, 72.5), 'front': 'y0', 'w': 1.8, 'group': 1, 'aisle': 1.0, 'step': 2.0, 'side': .6, 'start': 2.4}), ('423', (52.3, 76), office, {'a': 30, 'win': 'y0', 'rect': (81, 37.5, 85.2, 42)}),
  ('407', (24, 82), benches, {'a': 30, 'rect': (55.9, 52, 69.8, 67), 'front': 'y0', 'p': 'desk', 'seat': 'task', 'per': 1, 'w': 1.2, 'group': 4, 'aisle': 1.2, 'step': 1.6, 'start': 3.0, 'store': []}),
  ('403', (17.6, 85.6), storage, {'a': 30}), ('404', (21, 86.5), storage, {'a': 30}), ('405', (25.5, 89), seminar, {'a': 30, 'rect': (63.9, 62.4, 70, 67.4), 'w': 2.4}),
  ('402', (18, 98), benches, {'a': 30, 'rect': (56, 67.8, 74.6, 86), 'front': 'y0', 'w': 1.8, 'group': 2, 'aisle': 1.3, 'step': 2.1, 'start': 3.0, 'store': ['x0', 'x1'], 'sn': 3}),
  ('427-1', (67.3, 75), office, {'win': 'y0'}), ('427-2', (70.7, 74.4), office, {'win': 'y0', 'v': 1}), ('427-3', (74.2, 74.4), office, {'win': 'y0', 'rect': (72.6, 72, 76, 77.3)}),
  ('426', (69, 92), benches, {'rect': (63.4, 78, 76, 103.8), 'front': 'y0', 'w': 1.8, 'group': 2, 'aisle': 1.3, 'step': 2.05, 'store': ['x0'], 'sn': 5}), ('424', (60.1, 91.9), adminoffice, {'cols': (59.6, 61.7), 'store': ['y1'], 'dy': 0}), ('425', (60, 100), seminar, {'rect': (57.4, 96.7, 63, 103.8), 'w': 3.4}),
  ('410', (26.8, 60.3), storage, {}), ('411', (30.7, 60.2), pantry, {'s': 'x1', 's2': 'y0', 'w': 1.5}), ('411', (61.5, 83.1), pantry, {'s': 'x1', 's2': 'y1', 'w': 1.2}),
 ],
 '5F': [
  *_research('514', [(k, 56.5 - 3.5 * (k - 1)) for k in range(1, 13)], 27.7, 'x0'), *_research('514', [(k, 56.5 - 3.5 * (k - 17)) for k in range(17, 29)], 51.4, 'x1'), *[(f'514-{k}', (x, 11.8), office, {'win': 'y0', 'v': k}) for k, x in ((13, 24.6), (14, 27.9), (15, 31.3), (16, 34.8), (29, 44.3), (30, 47.7))],
  ('515', (45, 65), workshop, {'walls': [('cabinet', 'y0', 5), ('panel', 'y0', 2)], 'grid': [('labbench', 42.2, 61.6, 5, 5, 3.0, 2.3, 'y1', 'roundstool')]}), ('517', (60, 72.9), office, {'a': 30, 'win': 'y0'}),
  ('526', (68.6, 76.4), benches, {'front': 'y0', 'p': 'drafting', 'per': 1, 'group': 2, 'sep': .35, 'aisle': .9, 'side': .8, 'end': 2.8, 'step': 1.75, 'start': 2.5, 'store': []}),
  ('527', (73.5, 77.8), none, {}), ('525', (73.3, 87.1), seminar, {'w': 4.2}), ('518', (62.5, 85.3), storage, {}),
  ('522', (61.7, 97.5), benches, {'rect': (57.4, 90.4, 66.2, 103.8), 'front': 'y0', 'p': 'drafting', 'per': 1, 'group': 3, 'sep': .4, 'aisle': .9, 'side': .6, 'step': 1.75, 'start': 2.9, 'store': []}),
  ('523', (67.8, 95.7), storage, {}), ('523', (67.8, 101), storage, {'rect': (66.4, 98.3, 69.3, 103.8)}), ('524', (73, 97), benches, {'rect': (69.5, 90.4, 75.4, 103.8), 'front': 'y0', 'p': 'desk', 'seat': 'task', 'per': 1, 'w': 1.2, 'group': 2, 'aisle': .75, 'side': 1.0, 'step': 1.6, 'start': 2.9, 'store': []}),
  ('513', (24, 82), benches, {'a': 30, 'rect': (55.9, 50, 69.8, 61.9), 'front': 'x0', 'p': 'desk', 'seat': 'task', 'per': 1, 'w': 1.3, 'group': 2, 'aisle': 1.2, 'step': 1.9, 'start': 2.2, 'plain': 1, 'store': ['x1'], 'sp': 'bookcase', 'sn': 4}),
  ('505', (17.5, 85.5), office, {'a': 30, 'win': 'x0'}), ('507', (21.6, 86.4), office, {'a': 30, 'win': 'y0'}), ('512', (26, 88.9), seminar, {'a': 30, 'w': 2.6}),
  ('504', (17, 96), benches, {'a': 30, 'rect': (56, 68, 71.5, 80), 'front': 'y0', 'w': 1.8, 'group': 2, 'aisle': 1.3, 'step': 2.0, 'start': 2.8, 'store': []}),
  ('', (33, 92), gallery, {'a': 30, 'rect': (70.4, 51, 74.6, 68), 'walls': ['x0'], 'step': 2.4}),
  *[('502', q, storage, {'a': 30, 'rect': r, 'p': 'medicine', 'keep': [(x + k * 9.5, z + k * 5.5) for k in (0, 1) for x, z in ((10.1, 100.5), (11.2, 101.3), (9.4, 103.3))]}) for q, r in (((7.5, 101.5), (55.8, 83.2, 60, 86.1)), ((11.5, 104), (60.1, 83.2, 64, 86.1)), ((16.5, 107), (67.2, 83.2, 70.4, 86.1)), ((20, 109.5), (71, 83.2, 74.5, 86.1)))],
  ('510', (26.8, 60.3), storage, {}), ('511', (30.5, 60.0), pantry, {'s': 'y0', 's2': 'x0', 'w': 1.2}), ('511', (61.6, 83), pantry, {'s': 'x1', 's2': 'y1', 'w': 1.2, 'rect': (59, 81, 62.9, 84.2)}),
 ],
}
# Room names written on the drawings (numbers are shown in the game, names are searchable).
NAMES = {'102': '木工工場', '112': '', '113': '機械工場', '122': '教師實驗室', '124': '全系綜合儲藏室', '125': '噴漆室', '126': '空氣壓縮機室', '127': '變電室', '130': '陶瓷教學實驗室', '202': '教材教法實驗室', '203': '系所儲藏室', '204': '媒體教具製作室', '205': '南區工教輔導發展中心',
         '207': '系學會', '215': '演講廳', '217': '系辦公室', '218': '系主任室', '222': '系所圖書資料室', '223': '系所會議室', '224': '教師休息室', '225': '系所儲藏室', '303': '工具室', '304': '儲藏室', '307': '半成品室', '312': '成品室', '313': '辦公室', '310': '儲藏室', '311': '茶水間',
         '315': '普通教室', '317': '小型教室', '318': '研討室', '322': '視聽教室', '323': '放映室', '324': '學生作品陳列室', '325': '材料室', '326': '準備室', '402': '電子傳播教學實驗室', '407': '微電腦輔助教學發展及教學實驗室', '412': '微處理機教學實驗室', '415': '自動控制教學實驗室',
         '417': '模擬機室', '418': '電機控制教學實驗室', '426': '高科技教學實驗室', '504': '國文教學實驗室', '513': '專題研究室／實驗室', '515': '能源教學實驗室', '522': '製圖室（一）', '524': '製圖室（二）電腦繪圖', '525': '評圖室', '526': '設計教室', '527': '電腦室'}
NAMES.update({f'{a}-{k}': '研究室' for a, n in (('212', 29), ('514', 30)) for k in range(1, n + 1)})
def rooms(ctx):
    g = ctx['free'].difference(unary_union([l.buffer(.16, cap_style=3) for l in ctx['closers']])).buffer(-.05).buffer(.05); return [p for p in getattr(g, 'geoms', [g]) if p.area > 2]
def furnish(fl, ctx):
    comps = rooms(ctx); items, labels = [], []; Room.gaps = [l.buffer(.1) for l in ctx['closers']]; miss = []
    for n, seed, kind, o in ROOMS[fl]:
        c = next((p for p in comps if p.contains(Point(seed))), None) or min(comps, key=lambda p: p.distance(Point(seed)))
        if 'rect' in o:
            q = affinity.rotate(box(*o['rect']), o.get('a', 0), origin=(0, 0)); c = max((g for p in comps for g in getattr(p.intersection(q), 'geoms', [p.intersection(q)])), key=lambda g: g.area)
            if c.area < 1: miss.append((n, 'rect')); continue
        if c.area > 400: miss.append((n, round(c.area)))
        near = c.buffer(1); R = Room(c.buffer(0), (ctx['doors'] if kind is pantry else ctx['keep']).intersection(near), o.get('a', 0), ctx['win'].intersection(near)); R.keep = unary_union([R.keep, *[Point(q).buffer(1.) for q in o.get('keep', [])]]); kind(R, o)      # keep: drawn doors without a leaf
        if fl == '5F' and n == '527': room527(R)
        items += R.items; q = c.representative_point(); labels += [(n, (q.x, q.y), 0.)] if n else []
        if len(R.items) < 2: miss.append((n, 'few', len(R.items)))
    if ctx['rows']: hall(ctx, items, fl); labels += [('215' if fl == '2F' else '322', (50, 64), .9), ('214' if fl == '2F' else '323', (40.6, 70.8), 1.28)]
    corridor(fl, ctx, items, comps)
    if miss: print(fl, 'check', miss)
    return items, labels
def room527(R):
    """The seats and the counter along the windows are drawn on the 5F sheet."""
    for k in range(10): y = 74.2 + .82 * k; R.put('folding', 72.95, y, 'x0', .8, .6); R.put('chair', 72.42 - .02, y, 'x1')
    for x, y, f in ((74.0, 73.0, 'y1'), (75.3, 73.0, 'y1')): R.put('desk', x, y, f, 1.2, .65); R.put('chair', x, y + .65, 'y0')
    for y in (74.6, 76.0, 79.8, 81.2): R.put('desk', 76.6, y, 'x0', 1.2, .65); R.put('chair', 75.95, y, 'x1')
def hall(ctx, items, fl):
    """Theatre seats on every tier, following the three straight stretches of the drawn rows; stage furniture on 2F."""
    H = {round(h, 4): g for g, h in ctx['tiers']}; body = ctx['free']; n = len(ctx['rows']); used = []
    for i, r in enumerate(ctx['rows']):
        h = 1.28 * (1 - (i + 1) / n)
        for a, b, f, ang in ((r[0], r[1], 'x1', 0), (r[2], r[3], 'x1', 30), (r[4], r[5], 'x1', -60)):
            L = math.dist(a, b); ux, uy = (b[0] - a[0]) / L, (b[1] - a[1]) / L; lo = 1.2 if ang == 0 else .35; m = int((L - lo - .35) / .53)
            if ang == -60: ang = math.degrees(math.atan2(-ux, uy)); 
            elif ang == 30: ang = math.degrees(math.atan2(-ux, uy))
            nx, ny = math.cos(math.radians(ang)), math.sin(math.radians(ang))
            for k in range(m):
                t = lo + (k + .5) * .53 + (L - lo - .35 - m * .53) / 2; x, y = a[0] + ux * t + nx * .3, a[1] + uy * t + ny * .3
                it = {'p': 'theatre', 'at': [round(x, 3), round(y, 3)], 'f': f, 'w': .5, 'd': .48, 'h': .95, 'z': round(h, 3)}
                if abs(ang) > .01: it['a'] = round(ang, 2)
                q = footprint(it)
                if not body.contains(q) or q.intersects(ctx['keep']) or any(q.buffer(-.02).intersects(u) for u in used): continue
                used.append(q); items.append(it)
    z = .3 if fl == '2F' else 0
    if fl == '2F': items += [{'p': 'podium', 'at': [57.0, 60.6], 'f': 'x0', 'a': 0, 'w': 1.1, 'd': .6, 'h': 1.0, 'z': z}, {'p': 'meeting', 'at': [58.3, 63.4], 'f': 'x0', 'a': -30, 'w': 2.2, 'd': .8, 'h': .75, 'z': z}, *[{'p': 'chair', 'at': [round(58.72 + d * .5, 3), round(63.16 + d * .866, 3)], 'f': 'x0', 'a': -30, 'w': .46, 'd': .5, 'h': .84, 'z': z} for d in (-.6, 0, .6)]]
    items += [{'p': 'desk', 'at': [40.75, 70.9], 'f': 'x0', 'w': 1.3, 'd': .7, 'h': .75, 'z': 1.28}, {'p': 'task', 'at': [40.05, 70.9], 'f': 'x1', 'w': .56, 'd': .56, 'h': .98, 'z': 1.28}] if False else []
def corridor(fl, ctx, items, comps):
    """Benches, notice boards and plants of the court corridors and the lobby."""
    c = max(comps, key=lambda p: p.area) if fl != '1F' else next(p for p in comps if p.contains(Point(44, 78)))
    R = Room(c, ctx['keep'], 0, None); R.used = [q for q in map(footprint, items) if q is not None]; T = Room(c, ctx['keep'], 30, None); T.used = R.used
    if fl in ('2F', '3F', '5F'):
        for y in (27.0, 41.0) if fl != '2F' else (22, 30): R.put('bench', 32.0 if fl == '5F' else 32.3, y, 'x0'); R.put('bench', 47.2 if fl == '5F' else 46.9, y, 'x1')
        for x in (34.4, 44.6): R.put('plant', x, 56.2, 'y0')
    for u in (77.6, 79.6): T.put('bench', u, 49.2, 'y0')
    T.put('plant', 75.6, 49.5, 'y0'); T.put('bins', 83.3, 48.9, 'x1'); items += R.items + T.items

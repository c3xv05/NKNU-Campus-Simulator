"""Photographed outside of 科技大樓 (Google street view 2012/3 and 2026/4, user photo 2017/10), called by build-technology-interior.py.

Only additions in front of the drawn walls: the glazed stair tower, B1 shutters and windows, awnings, rooftop frame colours, planting.
Counts and sizes are read by eye from the photos; the drawing still decides every wall, door and window.
"""
import math
from shapely.geometry import LineString, Point, Polygon, box
import technology_rooms as R
from technology_rooms import H, P, UV, arc, sector, trect


def build(c):
    prism, rod, site = c['prism'], c['rod'], c['site']
    # ---------------------------------------------------------------- stair tower: concrete drum with a pointed curtain wall
    cx, r0, r1 = 121., R.SR1 + .10, R.SR1 + .16; foot, apex, n = -.15, 5 * H + 2.2, 19; hh = (apex - foot) / n
    half = lambda y: 60 * (1 - (y - foot) / (apex - foot)) ** .8 + 3
    prism(sector(R.SC, R.SR1 - .02, R.SR1 + .08, 32, 208, 40), -H - .3, 5 * H + 4.0, 'concrete', False)
    for k in range(n):
        y0 = foot + hh * k; w = half(y0 + hh / 2); prism(sector(R.SC, r0 - .04, r1, cx - w, cx + w, max(3, round(w / 4))), y0, y0 + hh, 'curtain', False)
        prism(sector(R.SC, r0, r1 + .05, cx - half(y0), cx + half(y0), max(3, round(w / 4))), y0 - .03, y0 + .03, 'mullion', False)
        for j in range(-8, 9):
            a = cx + j * 7.5
            if abs(j * 7.5) < w: prism(sector(R.SC, r0, r1 + .05, a - .25, a + .25, 1), y0, y0 + hh, 'mullion', False)
        for s in (-1, 1): prism(sector(R.SC, r0, r1 + .07, cx + s * w - .5, cx + s * w + .5, 1), y0, y0 + hh, 'concrete', False)

    # ---------------------------------------------------------------- B1 fronts (the storey itself is not built: everything stays shut)
    def panel(rect, y0, y1, m='shutter', ribs=True):
        prism(rect, y0, y1, m, False)
        if ribs:
            for k in range(int((y1 - y0) / .3)): prism(rect.buffer(.018, join_style=2), y0 + .3 * k + .27, y0 + .3 * k + .3, 'steel', False)
    wing = lambda v0, v1, d=.1: trect(74.62, v0, 74.68 + d, v1)
    for a, b in ((92.4, 97.1), (98.4, 103.2)): panel(box(57.24, a, 57.34, b), -H, -H + 3.2); prism(box(57.1, a - .1, 57.34, b + .1), -H + 3.2, -H + 3.5, 'pinkband', False)
    panel(box(57.24, 104.3, 57.34, 105.4), -H, -H + 2.2, 'steel', False)
    for a, b in ((51.2, 54.2), ): panel(wing(a, b), -H, -H + 3.0)
    prism(wing(61.0, 64.4), -H, -H + 2.7, 'dark', False); prism(wing(60.7, 64.7, 1.1), -H + 2.75, -H + 2.9, 'trim', False)      # glazed door under a canopy
    for v in (61.0, 62.1, 63.2, 64.3): prism(wing(v, v + .08, .14), -H, -H + 2.7, 'steel', False)
    panel(wing(67.0, 69.4), -H, -H + 2.1, 'steel', False); panel(wing(77.0, 80.2), -H, -H + 2.2, 'steel', False); prism(wing(57.4, 58.6), -H + 1.2, -H + 2.5, 'dark', False)
    for a, b in ((31.4, 36.0), (38.4, 43.0), (45.4, 50.0), (52.4, 57.0)):
        for x in (56.12, 22.96):
            if x < 40 and a > 50: continue
            g = box(x - .05, a, x + .05, b); prism(g, -3.3, -1.3, 'dark', False); prism(g.buffer(.05, join_style=2), -3.38, -3.3, 'trim', False)
            for k in range(1, 4): t = a + (b - a) * k / 4; prism(box(x - .08, t - .04, x + .08, t + .04), -3.3, -1.3, 'steel', False)

    for a, b in ((62.35, 67.35), (68.25, 73.35), (74.3, 79.35)): panel(trect(55.74, a, 56.06, b), 0, 3.0); prism(trect(55.68, a - .05, 56.1, b + .05), 3.0, 3.25, 'pinkband', False)      # 102, drawn dashed; down in the 2026 photo
    # ---------------------------------------------------------------- green awnings over the photographed windows
    def awning(a, b, y, out):
        L = math.dist(a, b); u = ((b[0] - a[0]) / L, (b[1] - a[1]) / L); n = (-u[1], u[0])
        if not out(((a[0] + b[0]) / 2 + n[0], (a[1] + b[1]) / 2 + n[1])): n = (-n[0], -n[1])
        for k in range(3): q = [(p[0] + n[0] * d + u[0] * s, p[1] + n[1] * d + u[1] * s) for p, d, s in ((a, .08 + .26 * k, -.1), (b, .08 + .26 * k, .1), (b, .08 + .26 * (k + 1), .1), (a, .08 + .26 * (k + 1), -.1))]; prism(Polygon(q), y + 3.06 - .11 * k, y + 3.11 - .11 * k, 'awning', False)
    count = 0
    for f, fl in enumerate(R.FLOORS):
        whole = R.OUT[fl].buffer(.1); out = lambda p: not whole.contains(Point(p))
        for w in c['WINS'][fl]:
            a, b = w[0], w[-1]; mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); u, v = UV(mid); L = math.dist(a, b)
            if L < 1.3 or whole.buffer(-.6).contains(Point(mid)): continue
            yard_wing, outer_wing = abs(u - 74.9) < 1.2 and v > 51, abs(u - 55.6) < 1.3 and v > 60
            court = fl == '1F' and 55.8 < mid[0] < 56.4 and 31 < mid[1] < 58
            if court or yard_wing and (f in (0, 1, 3) or f == 4 and v < 68) or outer_wing and f in (1, 3, 4) or abs(mid[0] - 57.4) < .3 and mid[1] > 91 and f in (1, 2, 4): awning(a, b, R.LEVEL[fl], out); count += 1
    # ---------------------------------------------------------------- palms in the wells and hedges on the terrace beds
    def palm(x, y, z, h):
        rod((x, y, z), (x, y, z + h), .1, 'trunk')
        for k in range(9):
            a = math.radians(40 * k + 13 * x); ca, sa = math.cos(a), math.sin(a); q = [(x + ca * d, y + sa * d, z + h + e) for d, e in ((0, 0), (.8, .45), (1.6, .35), (2.2, -.25))]
            for i, (u, v) in enumerate(zip(q, q[1:])): rod(u, v, (.11, .13, .07)[i], 'palm')
    for i, y in enumerate((32.5, 35.5, 38.6, 41.4, 44.6, 47.6)): palm(13.0 + (i % 2) * 1.8, y, -H, 6.4 + (i % 3) * .5)
    for y in (33.6, 38.2, 43.0, 47.6): palm(68.3, y, -1.2, 3.4)
    for x in (62.6, 65.2): palm(x, 29.7, -1.2, 3.0)
    for k in range(20):
        y = 31 + k * 1.02
        if site['bed'].contains(Point(68.3, y)): prism(Point(68.3, y).buffer(.42, 2), -1.22, -.75 + .12 * (k % 3), 'hedge', False)
    print('facade:', count, 'awnings')

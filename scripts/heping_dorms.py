"""Heping dormitories and staff houses (user 2026-12-31: 修正). Imported by apply-heping-plans.py. Exteriors only.

Positions and outlines: NLSC 2024 orthophoto in the building grid (U along the buildings, V across, absolute). Storeys, room bays and widths:
the school's evacuation plans 和平校區宿舍疏散避難地圖. Look and the levels +1.1 / +1.2 / +1.5 / +5.0: the photos and sheets in
和平校區學生宿舍群整體改善計畫書 (115 年); only its photos of the present state are used, never the renderings of the planned works.
Storey height 3.3 (3.5 at 逸清樓) and everything about the staff houses are estimates, see campuses/heping/README.md."""
import math
from shapely.geometry import Point, Polygon, box
from shapely.ops import unary_union
from heping_outer import DARK, GREY, PALE, STONE, WHITE, Outer, polys

EVAC = "https://sso.nknu.edu.tw/Services/Web/Default.aspx?webIdx=595&menuId=507"
PLAN = "https://sso.nknu.edu.tw/Services/Web/Default.aspx?webIdx=595&menuId=2077"
TILE, RIB, PALM = "#dcd8cd", "#cfcabd", "#8f8676"
SRC = "位置與外框依 NLSC 2024 正射影像；樓層與開間依校方宿舍疏散避難地圖"


def out(o, *a, levels_src=EVAC, **k):
    d = o.spec(*a, **k); d["planSource"] = levels_src
    return d


def disc(u, v, r, a0=0, a1=360, n=10):
    return Polygon([(u + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), v + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + (a1 - a0 < 360))])


def steps(o, u0, u1, v0, v1, h, n, color=STONE):
    """A flight between u0 and u1 that rises to h at v1."""
    for i in range(n):
        a = v0 + (v1 - v0) * i / n; o.part(box(u0, min(a, v1), u1, max(a, v1)), h * i / n, h * (i + 1) / n, color)


def zhixin():
    """芝心樓: 5F round a courtyard; short sides in seven bays between fins, long sides with a 0.9 m recess of four bays."""
    o = Outer("179221947", 0, 0); F1, H = 1.2, 3.3; lv = lambda n: F1 + H * n; ROOF = lv(5)
    U0, U1, V0, V1 = -125.2, -96.5, -205.2, -170.6
    g = box(U0, V0, U1, V1).difference(box(U0 - 1, -195.6, U0 + .9, -180)).difference(box(U1 - .9, -195.6, U1 + 1, -180))
    yard = Polygon([(-113.6, -196.6), (-108.4, -196.6), (-106.9, -195.2), (-106.9, -179.8), (-115.3, -179.8), (-115.3, -195.2)])
    o.roofed(g.difference(yard), 0, ROOF, TILE, [lv(i) for i in range(1, 5)], .7); o.stand(g)
    n, w = 7, (U1 - U0) / 7
    for i in range(5):
        f = lv(i)
        for v in (V0, V1):
            for k in range(n):
                if i == 0 and k == 3 and v == V1: continue
                c = U0 + w * (k + .5); o.pane((c - 1.35, v), (c + 1.35, v), f + 1., f + 2.5, g)
        for u in (U0 + .9, U1 - .9): o.row((u, -195.3), (u, -180.3), 4, 2., f + .9, f + 2.6, g)
        for y0, y1 in ((f - .12, f + .95),):                                        # tiled parapets of the galleries round the courtyard
            if i: o.part(yard.difference(yard.buffer(-.18, join_style=2)), y0, y1, WHITE)
        o.ribbon(Polygon(yard.exterior), f + 1., f + 2.6, lambda *a: True, .4)
    for v, s in ((V0, -1), (V1, 1)):
        for k in range(n + 1):
            for d in ((-.35, .35) if 0 < k < n else (.35,) if k == 0 else (-.35,)):  # paired fins between the bays
                c = U0 + w * k + d; o.part(box(c - .1, min(v, v + s * .55), c + .1, max(v, v + s * .55)), F1, ROOF, RIB)
    for u, s in ((U0 + .9, -1), (U1 - .9, 1)):
        for k in range(5):
            c = -195.4 + 3.8 * k; o.part(box(min(u, u + s * .5), c - .14, max(u, u + s * .5), c + .14), F1, ROOF, RIB)
    o.part(disc(-111, -180.2, 2.1, 180, 360), 0, ROOF + 2., WHITE)                    # round stair in the courtyard
    o.tier(box(-109.9, -189.6, -106.9, -186), 0, ROOF + 1.6, WHITE)                   # lift tower
    o.tier(box(-113.5, -181.5, -108.9, -174), ROOF, ROOF + 2.6, GREY); o.tier(box(-113.4, -205, -109, -196.7), ROOF, ROOF + 2.9, TILE)
    c = (U0 + U1) / 2
    o.part(box(c - 2.6, V1, c + 2.6, V1 + 2.2), 0, F1, STONE); steps(o, c - 2.6, c + 2.6, V1 + 4.4, V1 + 2.2, F1, 7)
    o.part(box(c - 3, V1, c + 3, V1 + 2.4), F1 + 2.9, F1 + 3.2, WHITE); o.pane((c - 1.7, V1), (c + 1.7, V1), F1, F1 + 2.6, g)
    o.stand(box(c - 2.6, V1 - .2, c + 2.6, V1 + 4.4))
    o.sign("芝心樓", c, V1 + 2.4, 0, 1, F1 + 3.75, .7)
    return out(o, "芝心樓", 5, g, SRC + "（五樓）；四周直立肋板、內凹窗、中庭圓梯與電梯塔依 115 年改善計畫書現況照片；1F 標高 +1.2 依該計畫書；層高 3.3m 依照片比例估計，校名字與門廊為估計", TILE)


def lanyuan():
    """蘭苑: 1F canteen and shops under a +5.0 m terrace; 2F–5F a slab of eleven 3.6 m bays with half-round balconies."""
    o = Outer("179221945", 0, 0); T, H = 5., 3.3; lv = lambda n: T + H * (n - 1); ROOF = lv(5)
    base = unary_union([box(-94.4, -204.6, -46.8, -183.6), box(-84.2, -184, -57.2, -171.3)])
    slab, ends = box(-91, -204.2, -51.2, -188.9), unary_union([box(-94.6, -204, -90.9, -193), box(-51.3, -204, -47.4, -193)])
    o.tier(base, 0, T, TILE); o.tier(base.difference(base.buffer(-.3, join_style=2)).difference(slab.buffer(.4)).difference(box(-59, -186, -57, -181)), T, T + .85, TILE); o.stand(base)
    body = unary_union([slab, ends])
    o.tier(slab, T, ROOF, WHITE, [lv(i) for i in range(2, 5)]); o.roofed(ends, T, ROOF - .4, TILE, [], .7)
    o.tier(box(-91.4, -205.2, -50.8, -188), ROOF, ROOF + .35, "#7f9b88"); o.tier(box(-84.8, -199.6, -57.3, -193), ROOF + .35, ROOF + 2.4, GREY)   # green roof, plant room
    o.part(box(-91.4, -205.35, -50.8, -204.5), T - .9, T + .15, RIB)                 # tiled ledge over 1F on 同慶路
    w = (slab.bounds[2] - slab.bounds[0]) / 11
    for k in range(11):
        c = -91 + w * (k + .5)
        for i in range(1, 5):
            f = lv(i)
            for v, s in ((-204.2, -1), (-188.9, 1)):
                o.pane((c - 1.15, v), (c + 1.15, v), f + .5, f + 2.7, slab)
                if i > 1: o.part(disc(c, v, 1.05, 180 if s < 0 else 0, 360 if s < 0 else 180, 6), f - .12, f + .9, WHITE)
        o.pane((c - 1.4, -204.6), (c + 1.4, -204.6), 2.4, 3.9, base)
        for v in (-204.2, -188.9): o.part(box(c - w / 2 - .12, min(v, v + math.copysign(.25, v + 196)), c - w / 2 + .12, max(v, v + math.copysign(.25, v + 196))), T, ROOF, WHITE)
    for u in (-94.5, -47.5):
        for i in range(1, 5): o.pane((u, -199.8), (u, -197.6), lv(i) + .8, lv(i) + 2.4, ends)
    # shop front below the terrace: square posts, tall glass with a transom, deep tiled fascia
    n = 7; s = 27 / n
    for k in range(n):
        a = -84.2 + s * k; o.pane((a + .35, -171.3), (a + s - .35, -171.3), .75, 2.75, base); o.pane((a + .35, -171.3), (a + s - .35, -171.3), 3., 3.7, base)
    for k in range(n + 1): o.part(box(-84.2 + s * k - .22, -171.4, -84.2 + s * k + .22, -170.9), 0, 4, TILE)
    o.part(box(-84.6, -171.5, -56.8, -170.5), 3.95, T + .85, TILE)
    o.part(box(-84.6, -170.2, -56.8, -169.7), 0, .55, TILE); o.part(box(-84.6, -171.5, -56.8, -170.1), 0, .45, "#6d6350"); o.stand(box(-84.6, -171.5, -56.8, -169.7))      # palm bed
    for a, b in ((-93.6, -85), (-56, -47.6)): o.pane((a, -183.6), (b, -183.6), .6, 3., base)
    steps(o, -57.3, -53.2, -171.4, -182.2, T, 14); o.part(box(-57.3, -183.7, -53.2, -182.2), 0, T, TILE); o.stand(box(-57.3, -183.7, -53.2, -171.4))
    for u in (-76, -65.4): o.column(u, -179.3, .28, T, T + 2.6, PALM); o.part(disc(u, -179.3, 1.75), T + 2.5, T + 3., PALM)                  # mushroom shades
    for u in (-76, -70.6, -65): o.column(u, -184, .3, T, T + 2.5, "#e8d9d2")
    o.part(box(-77.2, -185.6, -63.8, -182.3), T + 2.5, T + 2.8, "#a9bfb6")
    return out(o, "蘭苑", 5, base, SRC + "（五樓；1F 餐廳與商店，2–5F 寢室每間 3.6m）；半圓陽台、二樓露臺、蕈形涼亭與 1F 門面依 115 年改善計畫書現況照片，露臺標高 +5.0 依該計畫書；層高 3.3m 為估計", WHITE)


def hanyong_front(o, F1, lv, ROOF):
    """South front after the user's street view (May 2014, 2026-12-31): symmetric, two window bands a storey, set back between piers."""
    C, WALL, FACE, SHADE, FRAME, RED = -30.15, -175.1, -174.3, "#d3cdbf", "#8d8b7f", "#7d2f2c"
    bays = [(C + d, w) for d, w in ((-9.5, 1.5), (-4.2, 1.55), (0, 1.55), (4.2, 1.55), (9.5, 1.5))]
    front = box(-44.7, -180.8, -15.6, WALL)
    # piers between the bays, end piers, fascia; short brackets hang from the fascia beside every bay
    piers = [(-44.7, -44.2), (C - 11.7, C - 11), (C - 8, C - 7.2), (C - 6.6, C - 5.75), (C - 2.65, C - 1.55)]
    piers += [(2 * C - y, 2 * C - x) for x, y in piers]
    for x, y in piers:
        low = lv(1) - .2 if abs((x + y) / 2 - C) < 3 else 0                          # the two inner ones end on the porch roof
        o.part(box(x, WALL, y, FACE), low, ROOF + .4, SHADE)
    o.part(box(-44.7, WALL - .25, -15.6, FACE), ROOF + .4, ROOF + 1, TILE)
    for c, w in bays:
        for u in (c - w - .06, c + w + .06): o.column(u, FACE + .06, .07, ROOF - 1.1, ROOF + .4, TILE, False)
    for i in range(4):
        f = lv(i)
        for k, (c, w) in enumerate(bays):
            if i == 0 and k in (1, 2, 3): continue
            for y in (f + .7, f + 2.):
                o.pane((c - 1.3, WALL), (c + 1.3, WALL), y, y + .8, front)
                if i < 2:                                                            # wooden louvres on 1F and 2F, sliding windows above
                    for n in range(5): o.part(box(c - 1.3, WALL, c + 1.3, WALL + .09), y + .04 + .165 * n, y + .1 + .165 * n, FRAME)
        for d in (-13.0, 13.0): o.pane((C + d - .65, WALL), (C + d + .65, WALL), f + 1.55, f + 2.3, front)     # stair halls at both ends
    for k, i in ((0, 0), (0, 1), (0, 2), (0, 3), (1, 2), (1, 3), (2, 2), (2, 3)):    # air conditioners under the lower band
        c = bays[k][0] + .9; y = lv(i) + (.05 if i < 2 or k == 0 else .5); o.part(box(c - .4, WALL, c + .4, WALL + .4), y, y + .55, WHITE)
    for d in (-9.5, 9.5): o.pane((C + d - 1.4, WALL), (C + d + 1.4, WALL), .1, .75, front)                     # openings below 1F
    o.part(box(-44.7, WALL, -15.6, FACE), 0, .04, STONE)                           # ground strip between the piers
    # railing on the roof between the stair halls
    x0, x1 = C - 11.3, C + 11.3
    for y in (1.16, 1.32, 1.48): o.part(box(x0, FACE - .1, x1, FACE - .05), ROOF + y - .02, ROOF + y + .02, DARK)
    for n in range(17):
        u = x0 + (x1 - x0) * n / 16; o.column(u, FACE - .075, .03, ROOF + 1, ROOF + 1.5, DARK, False)
    # porch: flat roof with a coffered underside, two columns, glazed hall in the middle, a large window on both sides
    top, out_ = lv(1) + .35, FACE + 2.2
    o.part(box(C - 7.2, WALL, C + 7.2, out_), top - .15, top, TILE)
    o.part(box(C - 7.2, WALL, C + 7.2, out_).difference(box(C - 7., WALL - 1, C + 7., out_ - .2)), top - .65, top - .15, TILE)
    for n in range(1, 12): o.part(box(C - 7 + 14 * n / 12 - .06, WALL, C - 7 + 14 * n / 12 + .06, out_ - .2), top - .45, top - .15, TILE)
    for n in range(1, 3): o.part(box(C - 7, WALL + (out_ - .2 - WALL) * n / 3 - .06, C + 7, WALL + (out_ - .2 - WALL) * n / 3 + .06), top - .45, top - .15, TILE)
    for d in (-2.1, 2.1): o.part(box(C + d - .24, FACE - .48, C + d + .24, FACE), 0, top - .15, SHADE)
    back = box(-44, -181, -16, -177.4)
    o.pane((C - 1.9, -177.4), (C + 1.9, -177.4), F1 + .03, F1 + 2.9, back)
    for d in (-4.4, 4.4): o.pane((C + d - 1.5, -177.4), (C + d + 1.5, -177.4), F1 + .8, F1 + 2.8, back)
    steps(o, C - 2.1, C + 2.1, FACE + 3.3, FACE, F1, 9)
    for s in (-1, 1):                                                                # sloping side walls, in thin layers
        w = lambda l: box(C + s * 2.2 - .1, FACE, C + s * 2.2 + .1, FACE + l)
        o.part(w(3.3), 0, .75, TILE)
        for n in range(24): o.part(w(3.3 * (1 - (n + .5) / 24)), .75 + F1 * n / 24, .75 + F1 * (n + 1) / 24, TILE)
    o.stand(box(C - 2.3, FACE - .2, C + 2.3, FACE + 3.3))
    o.sign("涵泳樓", C, out_ - .25, 0, 1, top + .5, 1., RED, gap=1.9)
    o.sign("FEMALE DORMITORY", C, out_, 0, 1, top - .33, .3, gap=.75)


def hanyong_forecourt(o):
    """Clipped hedge along the road (NLSC 2024: no gap before the steps), white iron fence and two busts behind it (street view 2014).
    The way in is from the 蘭苑 side. Who the busts show is not known; heights and the fence's ends are estimates."""
    U0, U1, V = -46.5, -12.5, -168.2; bed = box(U0, V - .1, U1, V + .9)
    o.part(bed, 0, .06, STONE); o.part(box(U0 + .05, V + .05, U1 - .05, V + .85), .06, .85, "#5f7f58"); o.stand(bed)
    for y in (.25, .75): o.part(box(U0, V - .02, U1, V + .02), y - .02, y + .02, "#f1f0ea")
    n = round((U1 - U0) / .25)
    for i in range(n + 1):
        post = i % 20 == 0 or i == n; o.column(U0 + (U1 - U0) * i / n, V, .07 if post else .018, .06, 1.05 if post else .95, "#f1f0ea", False)
    for u in (-43.9, -15.4):
        v = -169.; base = box(u - .35, v - .3, u + .35, v + .3); o.stand(base)
        o.part(base, 0, .5, STONE); o.part(box(u - .25, v - .2, u + .25, v + .2), .5, .62, WHITE)
        o.part(box(u - .38, v - .19, u + .38, v + .19), .62, .92, WHITE); o.part(box(u - .28, v - .16, u + .28, v + .16), .92, 1.02, WHITE)
        for r, y0, y1 in ((.09, 1.02, 1.1), (.13, 1.1, 1.18), (.165, 1.18, 1.36), (.12, 1.36, 1.43)): o.column(u, v, r, y0, y1, WHITE)


def hanyong():
    """涵泳樓: 4F round a courtyard."""
    o = Outer("179221948", 0, 0); F1, H = 1.2, 3.2; lv = lambda n: F1 + H * n; ROOF = lv(4)
    g = unary_union([box(-44.5, -201, -15.6, -194.8), box(-43.8, -195, -16.2, -180.6), box(-44.7, -180.8, -15.6, -174.3)]); yard = box(-36.7, -194.6, -23.6, -185.2)
    solid = g.difference(yard).difference(box(-50, -175.1, -10, -174)); porch = box(-36.9, -177.4, -23.4, -174)
    o.tier(solid.difference(porch), 0, lv(1), TILE); o.roofed(solid, lv(1), ROOF, TILE, [], .7); o.tier(porch.difference(box(-50, -174.3, -10, -170)), 0, F1, STONE); o.stand(g)
    o.tier(box(-15.7, -181.7, -11.2, -178.4), 0, ROOF + 1.2, WHITE); o.stand(box(-15.7, -181.7, -11.2, -178.4))       # lift tower on the east side
    for i in range(4):
        f = lv(i)
        for a, b, m in ((-44.4, -36.9, 2), (-36.9, -23.4, 3), (-23.4, -15.7, 2)): o.row((a, -201), (b, -201), m, 2.6, f + .95, f + 2.55, solid)
        for u in (-43.8, -16.2): o.row((u, -194.6), (u, -181), 3, 2.4, f + .95, f + 2.55, g)
        if i: o.part(yard.difference(yard.buffer(-.18, join_style=2)), f - .12, f + .95, WHITE)
        o.ribbon(yard, f + 1.05, f + 2.6, lambda *a: True, .4)
    for u in (-44.6, -36.9, -32.4, -27.9, -23.4, -15.8): o.part(box(u - .2, -201.3, u + .2, -201), F1, ROOF, RIB)
    hanyong_front(o, F1, lv, ROOF); hanyong_forecourt(o)
    return out(o, "涵泳樓", 4, g, SRC + "（四樓）；南向正面依使用者提供的 2014 年 5 月街景（每層兩排窗、門廊、階梯、校名字），尺寸由照片比例換算；1F 標高 +1.2 依 115 年改善計畫書；層高 3.2m 以照片比例與正射影像影子核對（總高約 15m）；其餘三面與東側電梯塔高度為估計", TILE)


def yiqing():
    """逸清樓: 5F, two octagonal halls under skylights joined by a middle bay."""
    o = Outer("179221882", 0, 0); F1, H = 1.5, 3.5; lv = lambda n: F1 + H * n; ROOF = lv(5); M = 77.7; C = -124.8
    half = [(42.8, -131.6), (49.4, -131.6), (53.5, -136.6), (53.5, -139.1), (67.4, -139.1), (67.4, -136.6), (72, -131.2), (M, -131.2), (M, -118.4), (72, -118.4), (67.4, -113.1), (67.4, -110.7), (53.5, -110.7), (53.5, -113.1), (49.4, -118.2), (42.8, -118.2)]
    west = Polygon(half); east = Polygon([(2 * M - u, v) for u, v in half]); g = unary_union([west, east]).buffer(.01, join_style=2)
    wells = unary_union([box(u - 1.55, a, u + 1.55, b) for u in (60.4, 2 * M - 60.4) for a, b in ((-140, -135.4), (-114.4, -110))]); body = g.difference(wells)
    sky = [disc(u, C, 6.4, 22.5, 382.5, 8) for u in (60.2, 95.2)]
    o.roofed(body, 0, ROOF, WHITE, [lv(i) for i in range(1, 5)], .9); o.tier(box(75, -120.5, 82.5, -118.5), ROOF, ROOF + 2.6, WHITE)
    for s in sky:
        for r, y0, y1, c in ((0, ROOF, ROOF + .9, "#dfe5e6"), (-1.8, ROOF + .9, ROOF + 1.7, "#cdd9de"), (-3.8, ROOF + 1.7, ROOF + 2.3, "#cdd9de")): o.tier(s.buffer(r, join_style=2), y0, y1, c)
    ground = g
    for u in (60.4, 2 * M - 60.4):                                                    # open fire stairs in the slots of the four gables
        for a, b in ((-142, -135.4), (-114.4, -109.3)):
            o.tier(box(u - 1.5, a, u + 1.5, b), 0, lv(4) + 1.1, GREY, [lv(i) for i in range(5)]); ground = ground.union(box(u - 1.5, a, u + 1.5, b))
    o.stand(ground)
    for i in range(5):
        f = lv(i)
        for p, q in o.edges(g):
            l = math.hypot(q[0] - p[0], q[1] - p[1]); m = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
            if l < 4 or (i == 0 and abs(m[0] - M) < 4): continue
            if abs(p[1] - q[1]) < .1 and l > 13:                                       # gables: two rooms either side of the stair
                a, b = sorted((p[0], q[0])); o.row((a, p[1]), (a + 5.3, p[1]), 2, 1.7, f + .95, f + 2.5, g); o.row((b - 5.3, p[1]), (b, p[1]), 2, 1.7, f + .95, f + 2.5, g)
            else: o.row(p, q, max(1, round(l / 3.3)), 1.9, f + .95, f + 2.5, g)
        if i: o.part(g.buffer(.12, join_style=2).difference(g).difference(wells.buffer(.2)), f - .15, f + .15, "#d5d2c9")
    for v, s in ((-131.2, -1), (-118.4, 1)):                                           # raised landings and wide flights on both sides
        far = v + s * 5.5; o.part(box(73.4, min(v, far), 82, max(v, far)), F1 - .3, F1, STONE); o.part(box(73.4, min(v, far), 82, max(v, far)), 0, F1 - .3, DARK)
        steps(o, 74.8, 80.6, far + s * 3, far, F1, 9); o.pane((74.6, v), (80.8, v), F1, F1 + 2.7, g)
        for u in (73.5, 81.9): o.part(box(u - .1, min(v, far), u + .1, max(v, far)), F1, F1 + 1., WHITE)
        for a, b in ((73.4, 74.8), (80.6, 82)): o.part(box(a, far - .1, b, far + .1), F1, F1 + 1., WHITE)
        o.stand(box(73.4, min(v, far), 82, max(v, far))); o.stand(box(74.8, min(far, far + s * 3), 80.6, max(far, far + s * 3)))
    o.sign("逸清樓", M, -118.4, 0, 1, lv(1) + .3, .8); o.sign("逸清樓", M, -131.2, 0, -1, lv(1) + .3, .8)
    return out(o, "逸清樓", 5, g, SRC + "（五樓）；兩側大階梯與四座室外梯依疏散圖，天窗依正射影像；高度依影子長度與文學大樓比較，約 ±1.5m；白牆與架高 1F 依總務處電子報 35 期照片；半地下餐廳的下沉地面沒有做（校區採平地）；窗為估計", WHITE)


def single():
    """單身宿舍: scalloped long sides."""
    o = Outer("179222579", 0, 0); H = 3.3
    main = unary_union([box(-5.6, 225.2, 10, 238.4), *[disc(-3.7 + 3.35 * i, 225.4, 1.62, 180, 360) for i in range(5) if i], *[disc(-4 + 3.2 * i, 238.2, 1.55, 0, 180) for i in range(4)]])
    wing = box(9.8, 222, 16.9, 239.6); g = unary_union([main, wing])
    o.roofed(main, 0, 2 * H, WHITE, [H], .6); o.roofed(wing.difference(main), 0, H, TILE, [], .9); o.stand(g)
    for i in range(2):
        f = H * i
        for u in (-5.6,): o.row((u, 226), (u, 238), 3, 1.8, f + .9, f + 2.4, main)
        for k in range(4): o.pane((-1.15 + 3.35 * k, 223.75), (.45 + 3.35 * k, 223.75), f + .9, f + 2.4); o.pane((-4.7 + 3.2 * k, 239.8), (-3.3 + 3.2 * k, 239.8), f + .9, f + 2.4)
    o.row((16.9, 223), (16.9, 239), 4, 1.8, .9, 2.4, wing)
    return out(o, "單身宿舍", 2, g, "弧形邊依和平配置圖（R 棟）與 NLSC 2024 正射影像；沒有照片與樓層資料，二層、層高、窗依影子估計", WHITE)


def house(bid, name, g, levels, note, gable=None, color=PALE, extra=()):
    """A staff house: flat roof, or a pitched one over `gable` (u0, v0, u1, v1), ridge along u."""
    o = Outer(bid, 0, 0); H = 3.2; top = H * levels
    if gable: o.tier(g, 0, top, color)
    else: o.roofed(g, 0, top, color, [H * i for i in range(1, levels)], .7)
    foot = g
    for e in extra: o.tier(e, 0, 2.9, TILE); foot = foot.union(e)
    for p in polys(foot): o.stand(p)
    for i in range(levels):
        for p, q in o.edges(g):
            l = math.hypot(q[0] - p[0], q[1] - p[1])
            if l > 4: o.row(p, q, max(1, round(l / 3.6)), 1.6, H * i + .9, H * i + 2.3, g)
    d = out(o, name, levels, foot, note, color); d["minor"] = True      # listed, but without a label on the map
    if gable:
        u0, v0, u1, v1 = gable; e = .5
        d["facade"]["gables"] = [{"ring": [o.w(u0 - e, v0 - e), o.w(u1 + e, v0 - e), o.w(u1 + e, v1 + e), o.w(u0 - e, v1 + e)], "y0": top, "y1": top + 1.9, "color": "#5d666b"}]
        d["height"] = round(top + 1.9, 3)
    return d


def staff():
    n = "和平配置圖 Q 棟；外框依 NLSC 2024 正射影像；沒有照片，層數與高度依影子估計，窗與顏色為估計"
    w1 = unary_union([box(-125.9, 201.3, -108.9, 209.6), box(-122.7, 200.4, -112, 210.5)]); w2 = unary_union([box(-102.4, 201.2, -84.5, 209.8), box(-99.3, 200.3, -87.6, 210.6)])
    e1 = unary_union([box(90.4, 109.2, 108.7, 120.2), box(94.7, 108.4, 98.8, 110), box(102.2, 108.6, 105.2, 110)]); e2 = box(90.3, 125.3, 108.7, 137.2)
    return {"179222580": house("179222580", "教職員宿舍（西 1）", w1, 2, n), "staff-west-2": house("staff-west-2", "教職員宿舍（西 2）", w2, 2, n),
            "staff-south-1": house("staff-south-1", "教職員宿舍（南 1）", box(-126.6, 224, -85.7, 233.9), 1, n, (-126.6, 224, -85.7, 233.9)),
            "staff-south-2": house("staff-south-2", "教職員宿舍（南 2）", box(-82.6, 225.2, -52.3, 233.9), 1, n, (-82.6, 225.2, -52.3, 233.9), extra=[box(-72.4, 233.9, -67.6, 240.4)]),
            "staff-south-3": house("staff-south-3", "教職員宿舍（南 3）", box(-28.6, 222.8, -9.2, 234.2), 1, n + "；配置圖上它西邊的另一棟在正射影像上已是停車場，沒有畫", (-28.6, 222.8, -9.2, 234.2), extra=[box(-14.1, 234.2, -8.6, 240.3)]),
            "179221687": house("179221687", "教職員宿舍（東 1）", e1, 2, n + "；配置圖上南邊的兩棟在正射影像上已是草地，沒有畫"), "staff-east-2": house("staff-east-2", "教職員宿舍（東 2）", e2, 2, n)}


def substation():
    o = Outer("substation", 0, 0); g = Polygon([(-10.9, -207.9), (1.6, -207.9), (1.6, -194.2), (-4.8, -194.2), (-4.8, -199.8), (-10.9, -199.8)])
    o.roofed(g, 0, 3.8, WHITE, parapet=.3); o.stand(g); o.row((-10.9, -207.9), (1.6, -207.9), 4, 1.6, 2.2, 3., g); o.row((1.6, -207), (1.6, -195), 3, 1.6, 2.2, 3., g)
    return {**out(o, "變電站", 1, g, "名稱依 115 年宿舍改善計畫書平面，外框依 NLSC 2024 正射影像；高度與窗為估計", WHITE, levels_src=PLAN), "minor": True}


def water_tank():
    """給水池 (179222427): rectangular concrete structure east of substation on NLSC 2024 orthophoto; height estimated."""
    o = Outer("179222427", 0, 0); g = box(5.5, -210.5, 17.5, -191.5)
    o.roofed(g, 0, 4.8, GREY, parapet=.6); o.stand(g)
    o.row((5.5, -208), (5.5, -194), 3, 1.4, 2.8, 3.8, g); o.row((17.5, -208), (17.5, -194), 3, 1.4, 2.8, 3.8, g)
    return {**out(o, "給水池", 1, g, "依校方和平配置圖名稱「給水池」，位置與外框改對 NLSC 2024 正射影像；高度與立面為估計", GREY), "minor": True}


def dorm_specs():
    return {"179221947": zhixin(), "179221945": lanyuan(), "179221948": hanyong(), "179221882": yiqing(), "179222579": single(), **staff(), "substation": substation(), "179222427": water_tank()}

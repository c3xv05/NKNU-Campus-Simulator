"""Outer Heping buildings (user 2026-12-25: exteriors first; dormitories: heping_dorms.py). Imported by apply-heping-plans.py.

Shapes and window positions: the school's floor plans (walls.json, scripts/extract-heping-outer.py). Position: NLSC 2024 orthophoto in the
building grid of heping_roundabout.py (U along the buildings, V across). Heights: measured on photos where there is one (gym, activity
centre, research building, old library), otherwise estimates (EST). See campuses/heping/README.md for what is fact and what is not."""
import json, math
from pathlib import Path
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
from heping_roundabout import grid

ROOT = Path(__file__).resolve().parents[1]
DIR = ROOT / "campuses/heping/buildings"
PLAN_PAGE = "https://c.nknu.edu.tw/affair/Page.aspx?PN=117&SN=16&Kind=maintain"
WHITE, PALE, STONE, GREY, DARK = "#e9e7e1", "#ddd6c8", "#c9c4b8", "#b9b7b0", "#4a4d50"


def polys(g):
    return [p for p in getattr(g, "geoms", [g]) if p.geom_type == "Polygon" and p.area > .05]


def clean(g, r=.35, simplify=.12):
    """Drop slivers and door notches narrower than 2r, keep corners square."""
    return g.buffer(r, join_style=2).buffer(-2 * r, join_style=2).buffer(r, join_style=2).simplify(simplify)


class Outer:
    def __init__(self, bid, u0, v0, k=1):
        """k = factor from walls.json metres to true metres; negative turns the sheet by 180 degrees."""
        self.k = k; self.u0, self.v0, self.tiers, self.ground = u0, v0, [], []
        self.glass, self.parts, self.columns, self.signs, self.missed = [], [], [], [], 0
        path = DIR / bid / "walls.json"
        self.walls = json.loads(path.read_text()) if path.exists() else {}

    def w(self, u, v): return grid(self.u0 + u * self.k, self.v0 + v * self.k)
    def ring(self, r): return [self.w(u, v) for u, v in list(r.coords)[:-1]]

    def floor(self, key, r=.35):
        return clean(unary_union([Polygon(o).buffer(0) for o in self.walls[key]["outline"]]), r)

    def tier(self, g, y0, y1, color=PALE, floors=()):
        for p in polys(g):
            t = {"y0": round(y0, 3), "y1": round(y1, 3), "ring": self.ring(p.exterior), "color": color, "floorYs": [round(f, 3) for f in floors if y0 + .5 < f < y1 - .5]}
            if p.interiors: t["holes"] = [self.ring(i) for i in p.interiors]
            self.tiers.append(t)

    def roofed(self, g, y0, roof, color=PALE, floors=(), parapet=1.0):
        """A block with a parapet round its flat roof."""
        self.tier(g, y0, roof, color, floors)
        self.tier(g.difference(g.buffer(-.25, join_style=2)), roof, roof + parapet, color)

    def galleried(self, g, strip, y0, y1, color=PALE, step=4.2):
        """One storey whose corridor `strip` is open to the outside: rooms, floor slab, parapet and posts. Returns the rooms."""
        rooms, hall = clean(g.difference(strip), .1), g.intersection(strip)
        self.tier(rooms, y0, y1, color); self.tier(hall, max(0, y0 - .25), y0 + .03, color)
        rail = hall.intersection(g.boundary.buffer(.2, join_style=2, cap_style=2)).difference(rooms.buffer(.05)); self.part(rail, y0, y0 + 1.1, color)
        for p, q in self.edges(g):
            l = math.hypot(q[0] - p[0], q[1] - p[1]); n = max(1, round(l / step))
            for i in range(n):
                u, v = p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n
                if hall.distance(Point(u, v)) < .05 and rooms.distance(Point(u, v)) > .6: self.column(u, v, .16, y0, y1, color, False)
        return rooms

    def stand(self, g):
        """What touches the ground: walking is blocked here, and grass, road and paths stop at it."""
        self.ground += [self.ring(p.exterior) for p in polys(g)]

    def terrace(self, g, h, steps=3, run=.32, color=STONE):
        for i in range(steps):
            self.tier(g.buffer(run * i, join_style=2), 0, h * (steps - i) / steps, color)
        self.stand(g.buffer(run * (steps - 1), join_style=2))

    def part(self, g, y0, y1, color):
        for p in polys(g):
            self.parts.append({"ring": self.ring(p.exterior), "y0": round(y0, 3), "y1": round(y1, 3), "color": color})
            if p.interiors: self.parts[-1]["holes"] = [self.ring(i) for i in p.interiors]

    def column(self, u, v, r, y0, y1, color=PALE, round_=True):
        self.columns.append({"at": self.w(u, v), "r": r, "y0": round(y0, 3), "y1": round(y1, 3), "color": color, "round": round_})

    def pane(self, a, b, y0, y1, g=None, off=.05):
        """Glass on the wall a-b; `g` = the block it belongs to (tells which side is outside)."""
        (ax, ay), (bx, by) = a, b
        d = math.hypot(bx - ax, by - ay)
        if d < .2: return
        nx, ny = (by - ay) / d, -(bx - ax) / d
        if g is not None and g.contains(Point((ax + bx) / 2 + nx * .1, (ay + by) / 2 + ny * .1)): nx, ny = -nx, -ny
        p, q = self.w(ax + nx * off, ay + ny * off), self.w(bx + nx * off, by + ny * off)
        self.glass.append([*p, *q, round(y0, 3), round(y1, 3)])

    def edges(self, g):
        for p in polys(g):
            for r in [p.exterior, *p.interiors]:
                c = list(r.coords)
                yield from zip(c, c[1:])

    def project(self, key, g, y0, y1, reach=1.8, only=None):
        """Put every window drawn on sheet `key` on the nearest parallel wall of the block `g`."""
        out = []
        for win in self.walls[key]["windows"]:
            a, b = win["a"], win["b"]
            m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
            if only and not only(*m): continue
            dx, dy = b[0] - a[0], b[1] - a[1]; l = math.hypot(dx, dy)
            if l < .3: continue
            best = None
            for p, q in self.edges(g):
                ex, ey = q[0] - p[0], q[1] - p[1]; el = math.hypot(ex, ey)
                if el < .4 or abs(dx * ey - dy * ex) / l / el > .17: continue
                t = lambda s: ((s[0] - p[0]) * ex + (s[1] - p[1]) * ey) / el
                off = abs((m[0] - p[0]) * ey - (m[1] - p[1]) * ex) / el
                t0, t1 = sorted((t(a), t(b))); t0, t1 = max(t0, .12), min(t1, el - .12)
                if off < reach and t1 - t0 > .3 and (best is None or off < best[0]):
                    best = (off, (p[0] + ex * t0 / el, p[1] + ey * t0 / el), (p[0] + ex * t1 / el, p[1] + ey * t1 / el))
            if best is None: self.missed += 1; continue
            out.append((best[1], best[2])); self.pane(best[1], best[2], y0, y1, g)
        return out

    def ribbon(self, g, y0, y1, keep, margin=0.):
        """A continuous band of glass on the walls whose middle satisfies keep(u, v, outward normal u, outward normal v)."""
        for p, q in self.edges(g):
            l = math.hypot(q[0] - p[0], q[1] - p[1])
            if l < .15: continue
            nx, ny = (q[1] - p[1]) / l, -(q[0] - p[0]) / l; m = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
            if g.contains(Point(m[0] + nx * .05, m[1] + ny * .05)): nx, ny = -nx, -ny
            if not keep(*m, nx, ny): continue
            k = margin / l if l > 2 * margin + .5 else 0
            at = lambda t: (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)
            self.pane(at(k), at(1 - k), y0, y1, g)

    def row(self, a, b, n, w, y0, y1, g=None):
        """n windows of width w spread evenly from a to b."""
        l = math.hypot(b[0] - a[0], b[1] - a[1]); at = lambda s: (a[0] + (b[0] - a[0]) * s / l, a[1] + (b[1] - a[1]) * s / l)
        for i in range(n):
            c = l * (i + .5) / n; self.pane(at(c - w / 2), at(c + w / 2), y0, y1, g)

    def sign(self, text, u, v, nu, nv, y, size, color="#2f3133", vertical=False, gap=1.25):
        o, n = self.w(u, v), self.w(u + nu, v + nv)
        self.signs.append({"text": text, "at": o, "normal": [round(n[0] - o[0], 4), round(n[1] - o[1], 4)], "y": y, "size": size, "color": color, "vertical": vertical, "gap": gap})

    def spec(self, name, levels, footprint, note, color=PALE):
        height = max(t["y1"] for t in self.tiers)
        foot = max(polys(clean(footprint, .5, .3)), key=lambda p: p.area)
        print(f"{name}: {len(self.glass)} panes, {self.missed} drawn windows inside or unmatched")
        return {"name": name, "color": color, "levels": levels, "height": round(height, 3), "ring": self.ring(foot.exterior), "tiers": self.tiers, "groundRings": self.ground,
                "facade": {"glass": self.glass, "parts": self.parts, "columns": self.columns, "signs": self.signs}, "confidence": note, "planSource": PLAN_PAGE}


def literature():
    """文學大樓: 5F over a half-sunk basement. North face after the photo of the present state in the dormitory plan (115 年 3 月, printed page 46): columns every
    drawn bay, a concrete band at every floor, tiled walls, basement windows; measured on it by perspective: 1F +1.9 (the sheet draws about 12 risers), storey 3.6,
    sill 0.9, head 2.6. The south face has the same columns and windows on the sheets and gets the same bands (EST)."""
    o = Outer("179221946", -100.3, -153.5); F1, H, M = 1.9, 3.6, 48.65; lv = lambda n: F1 + H * n; WALL, BAND = "#cfcab9", "#aeaba2"
    f2, f3, f4, f5 = (o.floor(k) for k in ("2F", "3F", "4F", "5F")); both = lambda a, b, c, d: [box(a, b, c, d), box(2 * M - c, b, 2 * M - a, d)]
    body = f2.intersection(box(2.5, -1, 94.9, 24)); porch = unary_union(both(17.2, -1, 20.6, 4.9)); body1 = body.difference(porch)
    # the octagons at both ends stand on a platform with steps all round their outer half
    for m in (1, -1):
        ring = Polygon([(-2, 10.8), (-2, 20.9), (3.1, 26.1), (12, 26.1), (12, 5.6), (3.1, 5.6)]); half = box(-9, 0, 6.6, 40)
        for k in range(12):
            g = ring.buffer(-2.4 + 2.4 / 11 * (k + 1), join_style=2).intersection(half) if k < 11 else None
            if k == 0: o.tier(Polygon([(q if m > 0 else 2 * M - q, v) for q, v in ring.buffer(-2.4, join_style=2).intersection(half).exterior.coords]), 0, F1, STONE)
            if g is not None: o.tier(Polygon([(q if m > 0 else 2 * M - q, v) for q, v in g.exterior.coords]), 0, F1 * (11 - k) / 12, STONE)
        o.stand(Polygon([(q if m > 0 else 2 * M - q, v) for q, v in ring.intersection(half).exterior.coords]))
    def flight(u0, u1, v, dv, n=12):                                                     # straight flight down from the platform edge v
        for a, b in ((u0, u1), (2 * M - u1, 2 * M - u0)):
            for k in range(n - 1): o.tier(box(a, min(v + dv * k, v + dv * (k + 1)), b, max(v + dv * k, v + dv * (k + 1))), 0, F1 * (n - 1 - k) / n, STONE)
            for q in (a - .15, b):
                for k in range(n - 1): o.part(box(q, min(v + dv * k, v + dv * (k + 1)), q + .15, max(v + dv * k, v + dv * (k + 1))), 0, F1 * (n - 1 - k) / n + .75, BAND)
            o.stand(box(a - .15, min(v, v + dv * (n - 1)), b + .15, max(v, v + dv * (n - 1))))
    flight(17.95, 20.05, 1.3, -.283); flight(18.6, 21.6, 19.6, .283)
    for g in both(17.2, 1.3, 20.6, 5): o.tier(g, 0, F1, STONE)
    for g in both(17, 14, 21.8, 19.6): o.tier(g, 0, F1, STONE); o.stand(g)
    o.terrace(box(44.8, 15, 52.7, 22.6), F1, 12, .3)
    # solid blocks
    o.tier(body, 0, F1, WALL); o.tier(body1, F1, lv(1), WALL); o.stand(body); o.tier(f2, lv(1), lv(2), WALL); o.tier(f3, lv(2), lv(3), WALL); o.tier(f4, lv(3), lv(4), WALL); o.roofed(f5, lv(4), lv(5), WALL)
    for k, g, n in (("1F", body1, 0), ("2F", f2, 1), ("3F", f3, 2), ("4F", f4, 3), ("5F", f5, 4)): o.project(k, g, lv(n) + .9, lv(n) + 2.6)
    o.project("2F", body1, lv(0) + .9, lv(0) + 2.6, only=lambda u, v: 22 < u < 75.5)      # the 1F sheet draws these windows as bare lines; the photo shows them under those of 2F
    o.project("B1", body, .38, 1.05, only=lambda u, v: 22 < u < 75.5 and v < 2.5)
    for n, g in ((2, f3), (3, f4)):                                                      # windows behind the drawn X boxes of 3F-4F, set on the box fronts
        for u0, u1 in ((22.5, 30.9), (32.6, 40.9), (56.6, 64.9), (66.6, 74.9)):
            for v in (.6, 16.1): o.row((u0, v), (u1, v), 2, 3.6, lv(n) + .9, lv(n) + 2.6, g)
    # columns and floor bands
    cols = [(21.7, 1), (26.65, 0), (31.7, 1), (36.65, 0), (41.7, 1), (46.7, 1), (50.7, 1), (55.7, 1), (60.7, 0), (65.7, 1), (70.7, 0), (75.7, 1)]
    for u, high in cols:
        for a, b in ((.7, 1.45), (15.3, 16.05)): o.part(box(u - .27, a, u + .27, b), 0, lv(5) if high else lv(2), BAND)
    for a, b in ((.98, 1.42), (15.33, 15.77)):
        for n in range(3): o.part(box(21.9, a, 75.5, b).difference(porch).difference(box(43, 15, 54.5, 17)), lv(n) - (.83 if n < 2 else .5), lv(n), BAND)
        for n in (3, 4): o.part(box(41.9, a, 55.5, b).difference(box(43, 15, 54.5, 17)), lv(n) - .6, lv(n), BAND)
    for u in (1.2, 96.1):
        for v in (13.4, 18.3): o.column(u, v, .3, F1, lv(1), round_=False)
    for g in both(18.6, 4.93, 20.2, 5): o.pane((g.bounds[0], 4.9), (g.bounds[2], 4.9), F1 + .05, F1 + 2.3, body1)
    hedge = box(6, -4.9, 90, -4.1).difference(unary_union(both(17.2, -6, 20.8, 0)))      # clipped hedge along the road, open at the two flights
    o.part(hedge, 0, .75, "#5f7f58"); o.stand(hedge)
    return o.spec("文學大樓", 5, f3.union(f2), "平面、窗位依校方 B1–5F 平面圖，位置依 NLSC 2024 正射影像；北面柱、樓板帶、半地下室窗與標高（1F +1.9m、層高 3.6m、窗台 0.9m、窗頂 2.6m）依 115 年宿舍改善計畫書第 46 頁現況照以透視換算；南面沿用相同做法、兩端八角廳與屋頂女兒牆高度為估計", "#cfcab9")


def science():
    """綜合大樓: long face east, two courtyards; 1F-2F with the 宏遠廳 diamond to the west. The school has no 3F sheet: 3F uses the 4F one."""
    o = Outer("340553026", 136.5, -204.); F1, H = .45, 3.6; lv = lambda n: F1 + H * n
    courts = unary_union([box(17, 12, 29.5, 25), box(17, 70.8, 29.5, 83.8)])
    f1, f2, f4 = (o.floor(k).difference(courts) for k in ("1F", "2F", "4F"))
    arms = box(-17, 44.1, -5.5, 51.6)
    hall = Polygon([(7.2, 34.4), (20.6, 47.8), (7.2, 61.2), (-6.2, 47.8)])                    # 宏遠廳, turned 45 deg (sheet and orthophoto)
    walks = unary_union([LineString(l).buffer(1.2, cap_style=2) for l in (((14.6, 27.6), (4, 38.2)), ((14.6, 68.1), (4, 57.5)))])
    f1 = f2 = clean(unary_union([f4, hall, walks]), .1)
    strip = unary_union([c.buffer(3.1, join_style=2) for c in courts.geoms] + [box(29.9, 36.6, 33.6, 59.2), LineString([(19, 23), (12.5, 29.5)]).buffer(1.6), LineString([(19, 72.8), (12.5, 66.3)]).buffer(1.6)]); o.tier(f1, 0, F1)
    rooms = [o.galleried(g, strip, lv(n), lv(n + 1)) for n, g in enumerate((f1, f2, f4, f4))]; o.roofed(f4, lv(4) - .3, lv(4))
    o.tier(hall, lv(2), lv(2) + .6)
    o.stand(f1.union(courts.buffer(.1)))
    o.terrace(arms, F1, 2)
    for n, (k, g) in enumerate(zip(("1F", "2F", "4F", "4F"), rooms)):
        a, b = lv(n) + .9, lv(n) + 2.6; o.project(k, g, a, b)
        for v0, v1 in ((.3, 40.3), (55.4, 95.4)): o.row((42.5, v0), (42.5, v1), 20, 1.45, a, b, g)            # east front: 4 m bays, two windows each
        for v0, v1 in ((15.9, 24.4), (71.4, 79.9)): o.row((6.1, v0), (6.1, v1), 4, 1.7, a, b, g)
    return o.spec("綜合大樓", 4, f1, "平面、窗位依校方 1F／2F／4F 平面圖（校方沒有 3F 圖，3F 沿用 4F），位置依 NLSC 2024 正射影像；沒有照片，層高 3.6m、窗高與顏色為估計")


def art():
    """藝術大樓: ring round a court, 4F on the west wing only."""
    o = Outer("art-building", -129., 133.6); F1, H = .3, 3.6; lv = lambda n: F1 + H * n
    court = box(14.2, 15.6, 40.8, 42.4)
    f1, f2, f3 = (o.floor(k).difference(court) for k in ("1F", "2F", "3F")); f4 = o.floor("4F")
    strip = box(10.7, 13.2, 43.8, 45.3); o.tier(f1, 0, F1)
    rooms = [o.galleried(g, strip, lv(n), lv(n + 1)) for n, g in enumerate((f1, f2, f3))]; o.tier(f3, lv(3) - .3, lv(3))
    for g in (box(35, 26, 41, 32.4), box(14, 36.6, 19, 42.4)): o.tier(g, 0, lv(3) + .9)                      # stairs standing in the court
    o.tier(f3.difference(f4.buffer(.02)).difference(f3.buffer(-.25, join_style=2)), lv(3), lv(3) + .9)
    rooms.append(o.galleried(f4, strip, lv(3), lv(4))); o.roofed(f4, lv(4) - .3, lv(4)); o.tier(box(23.5, 21.5, 32.5, 38), 0, 3.2, GREY)            # low roof in the court (orthophoto; height EST)
    o.part(box(1.2, 58.2, 50.5, 64.4), 3.0, 3.15, "#8fae9d"); [o.column(u, 64, .1, 0, 3.0, GREY) for u in range(2, 51, 8)]          # green metal lean-to (orthophoto; height EST)
    o.stand(Polygon(polys(f1)[0].exterior))
    for n, (k, g) in enumerate(zip(("1F", "2F", "3F", "4F"), rooms)): o.project(k, g, lv(n) + .9, lv(n) + 2.6)
    return o.spec("藝術大樓", 4, f3, "OSM 缺失建物；平面、窗位依校方 1F–4F 平面圖（1–3F 回字中庭、4F 只有西翼），位置依 NLSC 2024 正射影像；沒有照片，層高 3.6m、窗高與顏色為估計")


# 綜合館 stands turned by 180 degrees: sheet u = 0 (特教系) is its EAST end, sheet v = 0 its SOUTH side (3F sheet on the NLSC 2024 orthophoto,
# 配置圖 building E; user 2026-12-31). The factor corrects walls.json, read 1.5 % too large: drawn columns 37.00 x 18.00 m apart, read 37.56 x 18.27.
COMPLEX = (-44.99, 32.3, -37 / 37.56)


def complex_():
    """綜合館 = 特教大樓 (east part, sheet u < 20.5) + 愛閱館 (west part, the former library / 電算中心). All u, v are sheet coordinates, see COMPLEX. Heights from 總務處電子報 34 期圖2 (the old library)."""
    out = {}
    o = Outer("179221837", *COMPLEX)
    # 特教大樓: 1F-2F stand back behind tall columns; 3F-4F overhang and are blank at the outer (east) end.
    low = o.floor("1F").intersection(box(-1, 1, 17.8, 20.02)); up = o.floor("3F").intersection(box(-2, 0, 20.25, 22))
    BOT, TOP = 6.95, 14.15
    o.terrace(box(-1.6, .4, 20.3, 21.2), .6, 3); o.tier(low, .6, BOT, "#c8bfae"); o.roofed(up, BOT, TOP, "#cbc3b4")
    o.project("2F", low, 4.98, 6.3, only=lambda u, v: u < 17.8); o.project("1F", low, 1.6, 3.6, only=lambda u, v: u < 17.8)
    for key, s, h in (("3F", 8.6, 9.5), ("4F", 11.8, 12.7)):
        for a, b in o.project(key, up, s, h, only=lambda u, v: u < 20): hood(o, a, b, s, h)
    for v in (1.3, 7.7, 13.8, 20.): o.column(-.7, v, .32, .6, BOT, "#d8d2c4", False)
    for u in (4.1, 8.2, 12.3, 16.3):
        for v in (1.0, 20.4): o.column(u, v, .3, .6, BOT, "#d8d2c4", False)
    for i in range(12): o.part(box(-1.2, 8.3 + i * .42, .0, 8.42 + i * .42), BOT, TOP + .2, "#e3dfd4")          # upright fins in the end recess
    out["179221837"] = o.spec("特教大樓", 4, up, "綜合館東側（圖面「特教系」）；平面、窗位依校方平面圖（1F 為 2024 年版），位置依正射影像，高度依舊圖書館照片（總務處電子報 34 期）反算，約 ±0.5m；東側＝特教大樓（使用者 2026-12-31 確認）", "#cbc3b4")
    e = Outer("179221837", *COMPLEX)
    low = box(20.3, 1.5, 38, 20.02); up = e.floor("3F").intersection(box(20.3, -1, 40, 22)); BOT, TOP = 5.17, 15.05
    e.terrace(box(20.35, .4, 39.4, 21.1), .6, 3); e.tier(low, .6, BOT, "#c8bfae"); e.roofed(up, BOT, TOP, "#cbc3b4")
    e.project("1F", low, 2.74, 5.0, only=lambda u, v: u > 20.3)
    for key, s, h in (("2F", 6.58, 7.54), ("3F", 9.46, 10.36), ("4F", 12.58, 13.5)):
        for a, b in e.project(key, up, s, h, only=lambda u, v: u > 20.3): hood(e, a, b, s, h)
    for u in (23.5, 28.3, 33.1, 37.8):
        for v in (.9, 20.6): e.column(u, v, .28, .6, BOT, "#d8d2c4", False)
    out["179221841"] = e.spec("愛閱館", 4, up, "綜合館西側（圖面「電算中心」、舊圖書館）；平面、窗位依校方平面圖（1F 為 2024 年版），位置依正射影像，高度依舊圖書館照片（總務處電子報 34 期）反算，約 ±0.5m；西側＝愛閱館（使用者 2026-12-31 確認）", "#cbc3b4")
    return out


def hood(o, a, b, s, h):
    """White concrete lintel box and sill of the old library windows."""
    l = math.hypot(b[0] - a[0], b[1] - a[1]); e = .25 / l
    p, q = (a[0] - (b[0] - a[0]) * e, a[1] - (b[1] - a[1]) * e), (b[0] + (b[0] - a[0]) * e, b[1] + (b[1] - a[1]) * e)
    o.part(LineString([p, q]).buffer(.45, cap_style=2), h, h + .35, "#e6e2d8"); o.part(LineString([p, q]).buffer(.22, cap_style=2), s - .16, s, "#e6e2d8")


def activity():
    """活動中心. Photos (電子報 95 期圖3／圖4、120 期圖7): 13 alternating bands of 1.9 m over an open ground floor, one storey = two bands."""
    o = Outer("179221838", -126.5, 50.); B, Z0 = 1.9, 4.6                                 # band height, soffit of 2F
    z = lambda k: Z0 + (13 - k) * B + B                                                   # top of band k (1 = roof band, 13 = lowest)
    LIGHT, DEEP = "#cfc6c4", "#98a0a8"
    f3, f4, f5, f6, f8, f9 = (o.floor(k, .3) for k in ("3F", "4F", "5F", "6F", "8F", "9F"))
    south = f3.intersection(box(-1, 26.1, 70, 80)); north = f3.intersection(box(-1, -1, 70, 27.2))

    def banded(g, k0, k1):                                                                # bands k0 (top) .. k1 (bottom)
        for k in range(k0, k1 + 1): o.tier(g, z(k) - B, z(k), DEEP if k % 2 else LIGHT)

    # 1F: read from the 1F sheet (glazed halls set back under the building), on the stepped terrace.
    ground = unary_union([box(7.2, 0, 15.1, 26.1), box(10.1, 10.4, 41.2, 37.2), box(39, 10.4, 47.8, 22.6), box(7.2, 37, 50, 69), box(43, 62, 50, 71)])
    pier = box(39, 0, 44.3, 3)
    apron = clean(Polygon(o.walls["1F"]["outline"][0]).buffer(0), 1.2, .3)
    o.terrace(max(polys(apron), key=lambda p: p.area), .9, 5, .35)
    o.tier(ground, .9, Z0, LIGHT); o.tier(box(50, 61, 57.5, 77.5), .9, Z0 - .8, LIGHT)
    west = o.tier
    bay = f4.intersection(box(39, -1, 56, 14.6))                                         # the wave-shaped bay of 4F-6F
    wing = box(7.2, 0, 44.3, 8.5)                                                        # 5F-8F span over the north entrance
    banded(north, 10, 13); banded(south, 10, 13)
    banded(box(7.2, 0, 15.1, 6.3).difference(north), 10, 13)
    banded(unary_union([f4.intersection(box(-1, -1, 70, 27.2)), bay]), 8, 9); banded(f4.intersection(box(-1, 26.1, 70, 80)), 8, 9)
    block5 = unary_union([f4.intersection(box(-1, -1, 23.9, 26.1)), f4.intersection(box(39, -1, 56, 27.2)), wing]); banded(block5, 6, 7)
    # the pier under the bay stands on the ground
    o.tier(pier, .9, Z0, LIGHT); banded(pier, 10, 13)
    hall5 = f5.intersection(box(-1, 34.9, 70, 80)); banded(hall5, 6, 7)
    small_arc = f6.intersection(box(-1, -1, 22, 26.1))
    six = unary_union([small_arc, wing, bay, f6.intersection(box(7, -1, 52.2, 14.6)), f6.intersection(box(6, 62, 21.8, 78)), f6.intersection(box(37.8, 69, 44, 78))]); banded(six, 4, 5)
    banded(f6.intersection(box(21.8, 62, 43.7, 69)), 5, 5)                                # 6F south-east: roof terrace with a parapet, no storey above it
    lean = box(39.5, 14.6, 49, 27); o.tier(lean, z(6), z(6) + 3.2, "#d9d5cc"); o.part(box(39, 14.4, 51.5, 27.4), z(6) + 3.2, z(6) + 3.45, "#7f8a83")
    # North wing: 7F with the parapet round the 8F roof terrace (band 1). The long slab (7F + 8F) spans the open 6F and stands one band higher:
    # its roof measures 30.9 m on 120 期圖7 (camera solved from the pier and the east block), so 8F = 27.4-31.2 m and the drum is 8F + 9F.
    slab = f8.intersection(box(7, -1, 44.4, 78)); long = slab.intersection(box(7, 14.2, 22, 78)); banded(slab.difference(long), 1, 3)
    o.tier(long, z(5), z(2), DEEP); o.tier(long, z(2), z(1), LIGHT); o.tier(long, z(1), z(1) + B, DEEP)
    o.tier(box(9.6, 62.2, 17.4, 69), z(1) + B, z(1) + 2 * B + .3, DEEP)                    # 9F: the room on the roof at the south end
    tower = Point(14.5, 13.9).buffer(7.35, quad_segs=8); o.tier(tower, z(1), z(1) + 6.5, "#aab0b5")
    lift = box(15, 14.5, 24.2, 26); [o.tier(lift, z(1) + i * B, z(1) + (i + 1) * B, LIGHT if i % 2 == 0 else DEEP) for i in range(4)]
    stair = box(40.3, 9.8, 50.9, 14.5); banded(stair, 1, 3); o.tier(stair, z(1), z(1) + B, LIGHT); o.tier(box(40.3, 11.5, 45, 14.5), z(1) + B, z(1) + 2 * B, DEEP)
    # Ribbon windows: light bands 12, 10, 8, 6, 4, 2.
    east = lambda lo, hi: (lambda u, v, nu, nv: nu > .2 and lo < v < hi)
    for k, g in ((12, north), (10, north), (8, f4)): o.ribbon(g, z(k) - B, z(k), lambda u, v, nu, nv: u > 38 and v < 27 and (nu > .2 or (nv < -.5 and u > 44)), .25)
    for k, g in ((6, block5),): o.ribbon(g, z(k) - B, z(k), lambda u, v, nu, nv: u > 44.2 and v < 27 and nu > .1, .05)
    o.ribbon(bay, z(4) - B, z(4), lambda u, v, nu, nv: u > 44.2 and v < 9.7, .05)
    for k in (12, 10, 8): o.ribbon(f4 if k == 8 else south, z(k) - B, z(k), lambda u, v, nu, nv: u > 45.6 and 37.4 < v < 71 and nu > .2, .05)
    for k in (2, 4):
        o.pane((16.6, 0), (44, 0), z(k) - B, z(k), slab)
    # Window walls drawn on the sheets (three lines close together). 8F: the row one band below the top on 120 期圖7, set above the 8F floor (28.3).
    for u in (21.7, 7.2): o.pane((u, 26.2), (u, 61.9), 25.5, 27.4, long); o.pane((u, 26.2), (u, 61.9), 28.9, 30.6, long)
    o.pane((21.7, 65.5), (21.7, 68.5), 28.9, 30.6, long)
    for k in (12, 10, 8): o.ribbon(f4 if k == 8 else south, z(k) - B, z(k), lambda u, v, nu, nv: u < 7.1 and 37.1 < v < 62.7 and nu < -.05, .05)     # wave-shaped west lounge
    o.pane((16.4, 62.1), (39.3, 62.1), z(6) - B, z(6), hall5); o.pane((21.9, 69), (37.6, 69), z(6) - B, z(6), hall5)          # 5F south rooms
    o.ribbon(tower, z(1) + 1.9, z(1) + 3.5, lambda *a: True)
    for a, b in (((41.2, 23.), (41.2, 36.5)), ((10.1, 27.), (10.1, 36.5)), ((50, 38), (50, 61)), ((16.5, 10.4), (38.8, 10.4))): o.pane(a, b, 1., 4.2, ground)
    for u, v in ((44.5, 26), (44.5, 31), (44.5, 36), (50.8, 13), (50.8, 19.5), (50.8, 26), (53.5, 46), (53.5, 51), (53.5, 56)): o.column(u, v, .42, .9, Z0, LIGHT)
    for v in (45, 50, 55, 60): o.column(2.6 if v < 60 else 5, v, .42, .9, Z0, LIGHT)
    for v in (7, 13, 19): o.column(2.6, v, .42, .9, Z0, LIGHT)
    for i, c in enumerate("活動中心"): o.sign(c, 11.2, 0, 0, -1, round(z(4 + 2 * i) - B / 2, 3), 1.75)
    foot = unary_union([north, south, f4, wing, hall5])
    return o.spec("活動中心", 9, foot, "各層外框依校方 1F–9F 平面圖，位置依 NLSC 2024 正射影像；橫帶、窗帶、圓塔、波浪凸窗、立體字與高度（每條橫帶 1.9m、層高 3.8m，約 ±0.3m）依總務處電子報 95、120 期照片；共九層（使用者 2026-12-30 確認電梯到 9F）：北側最上面一條橫帶是 8F 露台的女兒牆，圓塔＝8F＋9F，長條樓 7F–8F 屋頂 31.2m", LIGHT)


def gym():
    """體育館. All heights measured on 電子報 121 期圖1 (west front)."""
    o = Outer("179163373", 62.2, 36.5); TOP = 21.5
    wings, core = box(0, 8.4, 57, 42.8), box(10.1, .1, 48.6, 51.1)
    body = unary_union([wings, core]); link = box(5.2, 5, 53.5, 46.5)
    o.terrace(box(-2.6, 8.4, 0, 42.8), 1.85, 1); o.terrace(box(-3.0, 20.2, -2.6, 31), 1.85, 6, .42, WHITE)
    o.roofed(body, 0, TOP - 1, WHITE); o.tier(link, 0, TOP - .2, WHITE); o.stand(body.union(link))
    for u, v in ((5.3, 3.8), (53.3, 3.8), (5.3, 47.5), (53.3, 47.5)):
        c = Point(u, v).buffer(3.75, quad_segs=6); o.tier(c, 0, TOP + .6, WHITE); o.stand(c)
    for u, s in ((0, 1), (57, -1)):
        for a, b in ((9.9, 19.9), (20.7, 30.7), (31.4, 41.3)):
            o.pane((u, a), (u, b), 14.3, 16.3, body); o.pane((u, a), (u, b), 8.4, 10.2, body)
        for a, b in ((9.9, 19.) , (32.2, 41.3)): o.pane((u, a), (u, b), 2.74, 4.46, body)
        for a, b in ((9.9, 15.2), (36., 41.3)): o.pane((u, a), (u, b), 12.7, 13., body)
    for v in (.1, 51.1):
        for a, b in ((12, 23.4), (24.2, 34.5), (35.3, 46.7)):
            for y0, y1 in ((14.3, 16.3), (8.4, 10.2), (2.74, 4.46)): o.pane((a, v), (b, v), y0, y1, body)
    for u in (5.2, 53.5):
        for v in (7.95, 43.35): o.pane((u, v - .42), (u, v + .42), 2, 16, link)
    o.part(box(-2.8, 19.7, .1, 31.5), 4.68, 7.03, WHITE); o.pane((0, 20.2), (0, 31), 1.9, 4.65, body)
    o.sign("館育體", -2.8, 25.6, -1, 0, 5.9, 1.15, gap=1.9)
    return o.spec("體育館", 3, unary_union([body, link]), "平面依校方 B1–3F 平面圖，位置依 NLSC 2024 正射影像；高度、窗帶、入口雨庇與立體字依總務處電子報 121 期照片反算，約 ±0.5m；北、東、南側窗依西側推估", WHITE)


def research():
    """研究大樓 (2020): no floor plan published. Outline from the orthophoto, heights and front from 電子報 109 期圖3."""
    o = Outer("179222424", 0, 0); H = 3.96; ROOF = 27.3; L = "#e4e4e0"
    n, sw, s = box(80, -202.6, 114.8, -190), box(80, -179.5, 97, -166.4), box(96.9, -179.5, 108, -171.2)
    body = unary_union([n, sw, s, box(85, -190.1, 91.5, -179.4), box(103, -190.1, 108, -179.4)]); tower = box(105.8, -186.5, 114.6, -174.2)
    o.roofed(body, 0, ROOF, L, [H * i for i in range(1, 7)]); o.roofed(tower, 0, 31.65, L); o.stand(Polygon(unary_union([body, tower]).exterior))
    o.part(box(97, -171.3, 111, -163.5), 3.95, 4.6, "#a7a7a6"); [o.column(u, -164.6, .4, 0, 3.95, L, False) for u in (98, 110)]
    for i in range(1, 7):
        f = H * i
        for g, a, b in ((s, 97.2, 105.2),): o.part(box(a, -171.3, b, -170), f - .12, f + 1.05, DARK) if i > 1 else None; o.pane((a + .3, -171.2), (b - .3, -171.2), f + .1, f + 2.4, body)
        for j in range(4): a = 81.2 + j * 4; o.pane((a, -166.4), (a + 3, -166.4), f + .9, f + 2.6, body); o.part(box(a, -166.5, a + 3, -165.9), f - .1, f + .85, "#d8cfc4")
        o.part(box(114.7, -200.5, 115.9, -197), f - .12, f + 1.05, DARK); o.pane((114.8, -200.3), (114.8, -197.2), f + .1, f + 2.4, body)
    for i in range(7):
        f = H * i
        for v in (-180.2, -184.6): o.pane((114.6, v - .45), (114.6, v + .45), f + 1., f + 2.3, tower)
        o.part(box(110.4, -178, 114.95, -173.85), f + 3.35, f + 3.95, L); o.pane((110.5, -174.2), (114.9, -174.2), f + .05, f + 3.35, tower, .3); o.pane((114.6, -174.), (114.6, -177.9), f + .05, f + 3.35, tower, .3)
        o.row((81, -202.6), (114, -202.6), 8, 2., f + .9, f + 2.6, body)
        for v0, v1 in ((-201.5, -191), (-178.5, -167.5)): o.row((80, v0), (80, v1), 3, 1.8, f + .9, f + 2.6, body)
    for i, c in enumerate("研究大樓"): o.sign(c, 109.2, -174.2, 0, 1, round(25.6 - i * 1.5, 2), 1.25)
    new = o.spec("研究大樓", 7, unary_union([body, tower]), "2020 年完工，地上七層；校方沒有公開平面圖，外框依 NLSC 2024 正射影像，高度、陽台、角窗與立體字依總務處電子報 109 期照片反算，約 ±0.5m；北、西側窗為推估", L)
    p = Outer("179222424", 0, 0)
    old = Polygon([(43.2, -195.5), (48.2, -199.2), (55.8, -199.2), (57.3, -198.2), (57.3, -200.5), (62.4, -205.6), (69.9, -205.6), (74.1, -200.6), (73.6, -193.6), (68.2, -194), (64, -189.5), (58, -189.5), (55, -191.8),
                   (54.3, -181), (56, -181), (58, -183), (65, -183), (69, -178.7), (73.9, -178.7), (73.9, -172.5), (69, -167.8), (62.6, -167.8), (57.5, -173), (56.3, -174.6), (48.2, -174.6), (43.2, -179.2)])
    p.roofed(old, 0, 14.4, "#c3bfb6", [3.6, 7.2, 10.8]); p.stand(old)
    for i in range(4): p.ribbon(old, 3.6 * i + .9, 3.6 * i + 2.5, lambda *a: True, .5)
    prev = p.spec("研究生宿舍", 4, old, "OSM 舊「研究大樓」輪廓的西半，正射影像上仍在；名稱依使用者 2026-12-30：研究生宿舍，即舊研究大樓；四樓依校方宿舍疏散避難地圖，層高、窗為估計", "#c3bfb6")
    return {"179222424": new, "research-old": prev}


def pool_house():
    o = Outer("swimming-pool-house", 76.8, 122.5); g = box(0, 0, 11.9, 59)
    o.roofed(g, 0, 3.6, PALE, parapet=.5); o.stand(g); o.row((0, 1), (0, 58), 14, 2.2, 2., 2.9, g)
    return o.spec("游泳池更衣室", 1, g, "OSM 缺失建物；依校方游泳池 1F 平面圖（11.6×58.7m）與 NLSC 2024 正射影像；高度與窗為估計")


def outer_specs():
    return {"179221946": literature(), "340553026": science(), "art-building": art(), **complex_(), "179221838": activity(), "179163373": gym(), **research(), "swimming-pool-house": pool_house()}


REMOVED = {1562623205}      # OSM shed south of the track: not on the 2024 orthophoto

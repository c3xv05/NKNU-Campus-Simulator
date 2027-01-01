"""Walkable interiors of 綜合館（特教大樓＋愛閱館）and 活動中心 from the school's floor plans (user 2026-12-31).

    python3 scripts/build-heping-rooms.py [179221837] [179221838]

Input: campuses/heping/buildings/<osm>/walls.json (walls, doors, columns and sanitary ware read from the sheets by
extract-heping-outer.py) and the measured outside of heping_outer.py (window bands). Output: interior.json beside it, drawn and
walked by heping-rooms.js. Coordinates: metres on the sheets, u east, v south along the building; heights above the campus ground.
What is drawn and what is estimated: campuses/heping/README.md (2026-12-31)."""
import json, math, sys
from pathlib import Path
from shapely.geometry import LineString, Point, Polygon, box
from shapely.affinity import translate
from heping_outer import COMPLEX, Outer, complex_, activity, polys
import heping_furniture as HF
from heping_prisms import Model, RAIL, SLAB, lines, parts, run, sector, seg, strip, union

DIR = Path(__file__).resolve().parents[1] / "campuses/heping/buildings"
EXT = .2                                                    # outside walls


class Building:
    def __init__(self, bid, place, facades, colour):
        self.o = o = Outer(bid, *place); self.M = Model(o.w); self.sheets = o.walls; self.colour = colour; self.floors = []; self.spaces = []; self.names = []; self.stairfoot = {}; self.walls = {}; self.seats = []; self.debug = {}
        O, U, V = o.w(0, 0), o.w(1, 0), o.w(0, 1); a, b = U[0] - O[0], U[1] - O[1]; c, d = V[0] - O[0], V[1] - O[1]; D = a * d - b * c
        inv = lambda x, z: ((d * (x - O[0]) - c * (z - O[1])) / D, (a * (z - O[1]) - b * (x - O[0])) / D)
        self.site = union([Polygon([inv(*p) for p in g]).buffer(0) for f in facades for g in f.get("groundRings") or [f["ring"]]])            # hole in the campus lawn
        self.panes = [(inv(g[0], g[1]), inv(g[2], g[3]), g[4], g[5]) for f in facades for g in f["facade"]["glass"]]

    def storey(self, label, sheet, zones, *, osm, open_=None, holes=(), voids=(), cut=(), add=(), stairs=(), contact=(), panes=(), doors=(), skip=(), shut=(), exits=(), caps=(),
               over=None, below=None, fascia=.9, roof=None, parapet=1.0, colour=None, rounds=(), above=None, keep=None, inner=None, windows=True, rail_skip=(), stalls=(), posts=(), mouths=()):
        """zones: [(polygon, level, height to the next floor)] of the enclosed part. stairs: footprints without floor (already built); contact: edges where people step on or off."""
        M, S = self.M, self.sheets[sheet]; colour = colour or self.colour; kinds = [((*q, None, None, None)[3:5]) for q in zones]; zones = [q[:3] for q in zones]; encl = union([z for z, _, _ in zones]).buffer(.001, join_style=2); T = lambda r: translate(r, *(inner or (0, 0)))
        lay = sheet; hole = union([*holes, *voids]); stairs = union(stairs); opened = open_ or []
        ext = strip(encl, EXT); W = union([T(box(*r)) for r in S["walls"]]).intersection(encl)
        drop = [box(*c) for c in cut] + ([stairs.buffer(-.03)] if not stairs.is_empty else [])
        for v in voids: drop.append(v.boundary.buffer(.22).difference(union([keep])))
        W = W.difference(union(drop)) if drop else W
        W = union([W, *add]).intersection(encl).union(ext).buffer(.004, join_style=2).buffer(-.004, join_style=2)
        half = W.intersection(union([box(*r) for r in stalls])).difference(ext) if stalls else Point(0, 0).buffer(0); W = W.difference(half)       # partitions round the toilet stalls
        col = union([T(box(*c)) for c in S.get("columns", [])] + [box(*c) for c in posts] + [Point(u, v).buffer(r, quad_segs=4) for u, v, r in rounds]); everywhere = encl.union(union([p for p, _ in opened]))
        gap = union([box(*c) for c in mouths])
        if mouths: W, ext = W.difference(gap), ext.difference(gap)
        W0 = W; level_at = lambda p: min([l for z, l, _ in zones if z.buffer(.03).contains(Point(p))], default=zones[0][1])
        # openings: [(polygon, sill, head)]
        ops = []
        dl = [(T(LineString([d["a"], d["b"]]))) for d in S["doors"]]; dl = [d for d in dl if not any(box(*k).contains(d.centroid) for k in skip)] + [LineString(d) for d in doors]
        for d in dl:
            m = d.interpolate(.5, normalized=True)
            if not encl.buffer(.05).contains(m) or stairs.buffer(-.1).contains(m): continue
            closed = next((k[2] for k in shut if Point(k[:2]).distance(m) < .9), None); a, b = d.coords; y = min(level_at((m.x + dx, m.y + dy_)) for dx in (-.35, .35) for dy_ in (-.35, .35))
            W = W.union(seg(a, b, .15).difference(W.buffer(.001)).intersection(encl)); ops.append((seg(a, b, .64), y - .02, y + 2.12, "door"))
            M.door(a, b, y, y + 2.12, W, closed)
        for a, b, *k in exits:                               # glass doors standing open; transom above
            y = level_at(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)); head = k[0] if k else y + 2.4
            ops.append((seg(a, b, .64), y - .02, head, "door"))
            for q in (0, 1):
                e = (a, b)[q]; f = (b, a)[q]; l = math.dist(a, b); c = (e[0] + (f[0] - e[0]) * .05 / l, e[1] + (f[1] - e[1]) * .05 / l); M.solid(seg(e, c, .22), y, head, "frame", False)
        if windows:
            for a, b, y0, y1 in [*self.panes, *panes]:
                g = seg(a, b, .7); m = LineString([a, b]).interpolate(.5, normalized=True)
                if ext.distance(m) > .3 or ext.intersection(g).area < .02: continue
                y = level_at((m.x, m.y))
                if not any(z.distance(m) < .35 and l - .25 < (y0 + y1) / 2 < l + H - .1 for z, l, H in zones): continue
                k = seg(a, b, .9).intersection(ext.buffer(.12)); ops.append((k, y0, y1, "win"))
                door = [e for e in exits if LineString(e[:2]).distance(m) < 3 and seg(*e[:2], .5).intersects(LineString([a, b]))]
                ln = LineString([a, b]).difference(union([seg(*e[:2], .8) for e in door])) if door else LineString([a, b])
                e = ext.buffer(-.02)
                for p in lines(ln):
                    c = list(p.coords)[0], list(p.coords)[-1]; mid = p.interpolate(.5, normalized=True); q = min(parts(e), key=lambda z: z.distance(mid)); n = q.exterior.interpolate(q.exterior.project(mid))
                    M.pane(*c, y0, y1)
        self.walls[label] = W0.union(col); self.stairfoot[label] = union([stairs.buffer(1.25), *[LineString(c).buffer(1.25) for c in contact], *[seg(*e[:2], .3).buffer(1.4) for e in exits]])
        # rooms for the furniture (heping_furniture.py): floor between walls and closed doorways
        shutdoors = union([seg(*d.coords, .3).buffer(.18, join_style=2) for d in dl] + [seg(a, b, .3) for a, b, *_ in exits])
        for z, l, H in zones:
            free = z.difference(hole).difference(stairs).difference(W0.union(col).union(half).union(shutdoors).buffer(.01))
            for q in [max(parts(c.buffer(.3, join_style=2).intersection(free)), key=lambda k: k.area) for c in parts(free.buffer(-.3, join_style=2), .3)]: self.spaces.append({"f": label, "l": l, "H": H, "p": q, "doors": [list(d.coords) for d in dl] + [[a, b] for a, b, *_ in exits], "ware": bool(S.get("ware")) and any(q.contains(T(box(*r)).centroid) for r in S["ware"])})
        # walls per zone
        out = strip(encl, .07); tops = []
        for (z, l, H), (paint, tile) in zip(zones, kinds):
            up = l + H - SLAB; paint = paint or colour; w = W.intersection(z)
            M.wall(w.difference(ext), l, l + H - .012, [(p, s, h, k) for p, s, h, k in ops], caps=caps)
            M.wall(w.intersection(ext), l - SLAB, up, ops, outside=out, colour=paint)
            M.solid(half.intersection(z), l + .12, l + 2., "white")
            for c in parts(col.intersection(z).difference(W)): M.solid(c, l, min([up] + [t for g, t in caps if g.intersects(c)]), "column")
            fl = z.difference(hole).difference(stairs); M.walk(fl, l, tile or "floor", "tile")
            M.solid(fl.difference(ext), l - SLAB, l - .004, "ceiling", False)
            tops.append((z, l + H))
        for p, l in opened:
            p = p.difference(encl).difference(hole).difference(stairs); M.walk(p, l, "deck", "tile"); rim = strip(everywhere, .1).intersection(p); M.solid(p.difference(rim), l - SLAB, l - .004, "soffit", False);
            if below is not None: M.solid(p.difference(rim).intersection(below).difference(hole), l - SLAB - .02, l - SLAB - .005, "ceiling", False)      # white ceiling where a terrace covers rooms
            M.banded(rim, l - SLAB, l - .004, colour, False)
            for c in parts(col.intersection(p)): M.solid(c, l, l + zones[0][2] - SLAB, "column")
        # overhangs: soffit and the band below the floor
        if below is not None:
            for z, l in [*[q[:2] for q in zones], *[(p.difference(encl), l) for p, l in opened]]:
                g = z.difference(below.buffer(.02, join_style=2)).difference(hole).difference(stairs)
                if g.area < .3: continue
                r = strip(everywhere, EXT).intersection(g.buffer(.02)); M.solid(g.difference(r), l - fascia, l - fascia + .12, "soffit", False); M.banded(r, l - fascia, l - SLAB, colour)
                M.banded(g.boundary.buffer(.05).intersection(below.boundary.buffer(.12)).difference(below), l - fascia + .12, l - SLAB, colour, False)
        # railings along free edges
        block = W0.union(col).buffer(.13); touch = union([LineString(c).buffer(.16) for c in contact] + [box(*c) for c in rail_skip]); every = [*[q[:2] for q in zones], *[(p.difference(encl), l) for p, l in opened]]
        for i, (z, l) in enumerate(every):
            f = z.difference(hole).difference(stairs); e = f.boundary.difference(block).difference(touch)
            for j, (z2, l2) in enumerate(every):
                if i != j and abs(l - l2) < .45: e = e.difference(z2.difference(hole).difference(stairs).buffer(.05))
            outdoor = i >= len(zones); r = e.buffer(.09, cap_style=2, join_style=2).intersection(f.buffer(.001))
            r = union(parts(r, .02))
            if outdoor: M.banded(r, l, l + RAIL, colour)
            else: M.solid(r, l, l + RAIL, "inner")
            self.debug.setdefault(label, []).append(("rail", r))
        # roof
        if roof is not None:
            for z, l in tops:
                g = z.intersection(roof)
                if g.area < .2: continue
                M.solid(g.difference(ext), l - SLAB, l, "roof", False); M.solid(g.difference(ext), l - SLAB - .02, l - SLAB - .005, "ceiling", False); M.banded(ext.intersection(g), l - SLAB, l, colour)
                M.banded(strip(roof, EXT).intersection(g), l, l + parapet, colour, False)
        # sanitary ware
        for r in S.get("ware", []):
            c = T(box(*r)).centroid; l = level_at((c.x, c.y)); w, d = r[2] - r[0], r[3] - r[1]; a, b = sorted((w, d)); g = T(box(*r))
            sink = .8 * b <= a and b > .42; long = b > .5 and a < .36; seat = b > .6
            if long: M.solid(g, l, l + .14, "white", False, True)                                         # squat pan
            elif seat: M.solid(g, l, l + .42, "white", True, True)
            elif b < .56 and a < .5 and not sink and w * d < .2: M.solid(g, l + .45, l + 1.1, "white", False, True)      # urinal
            else: M.solid(g, l + .72, l + .86, "white", True, True)                                       # basin
        self.debug.setdefault(label, []).extend([("wall", W), ("half", half), ("col", col), ("ops", union([o[0] for o in ops]).intersection(W) if ops else Point(0, 0)), ("stairs", stairs), ("hole", hole)])
        self.floors.append({"label": label, "osm": osm, "level": round(zones[0][1], 3), "zones": [{"p": [M.ring(p.exterior)] + [M.ring(h) for h in p.interiors], "l": round(l, 3)} for z, l, _ in zones for p in parts(z.difference(hole), .5)]})
        return encl

    def room(self, name, label, osm, u, v, level): self.names.append((name, label, u, v)); self.M.rooms.append({"n": name, "f": label, "osm": osm, "at": self.M.q((u, v)), "y": round(level, 3)})

    def write(self, osms, apron, lifts=None, extra=None):
        self.M.walk(self.site.buffer(.02).difference(apron), -.022, "lawn")
        O, U = self.o.w(0, 0), self.o.w(1000, 0); sets, blocks = HF.furnish(str(osms[0]), self, self.seats)
        for q, y0, y1 in blocks: self.M.solid(q, y0 + .02, y1, "wood", True, draw=False)
        extra = {**(extra or {}), "furniture": {"transform": {"a": round((U[0] - O[0]) / 1000, 7), "b": round((U[1] - O[1]) / 1000, 7), "tx": O[0], "tz": O[1]}, "sets": sets}}
        out = {"version": 1, "osm": osms[0], "osms": osms, "source": "campuses/heping/source floor plans (private); scripts/build-heping-rooms.py", "floors": self.floors, "rooms": self.M.rooms,
               "outline": [self.M.ring(p.exterior) for p in polys(self.foot)], "groups": [{"key": "plan", "levels": [0], **self.M.out()}], "lifts": lifts or [], **(extra or {})}
        p = DIR / str(osms[0]) / "interior.json"; p.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n")
        print(osms[0], len(self.M.prisms), "prisms", len(self.M.rooms), "rooms", p.stat().st_size // 1024, "KB")




def rect(*b): return box(*b)


# ============================================================ 綜合館：特教大樓（東）＋愛閱館（西）. Sheet coordinates; the sheet stands turned by 180 degrees (heping_outer.COMPLEX), so v = 0 is the south side
def complex_rooms():
    f = complex_(); O = 179221837; E = 179221841
    kh = [(6.95, "khaki"), (99, "pale")]; B = Building("179221837", COMPLEX, [f["179221837"], f["179221841"]], kh); M = B.M
    W1, W2, W3, W4 = .6, 3.9, 7.1, 10.2; E0, E1, E2, E3, E4 = -1.8, 1.88, 5.56, 8.6, 11.7; WT, ET = 14.15, 15.05
    mid = lambda a, b: round(a + (b - a) * 15 / 23, 3); L1, L2, L3 = mid(E1, E2), mid(E2, E3), mid(E3, E4)
    core = union([box(18.0, 7.7, 20.68, 13.8), box(16.75, 4.1, 20.5, 7.72), box(16.75, 13.75, 20.5, 17.4)])       # landing and washrooms at half level
    low = union([box(.2, 1.5, 12.62, 20), box(12.4, 5.5, 20.5, 8), box(12.4, 7.9, 20.68, 13.6), box(12.4, 13.5, 16.65, 20), box(16.4, 13.5, 20.5, 16.5), box(16.35, 1.65, 20.6, 5.6)])
    east1 = box(20.45, 1.62, 37.88, 19.9).difference(box(20, 8, 20.68, 13.5)); up2 = union([box(.2, 1.5, 12.62, 20), box(12.4, 1.65, 16.8, 20), box(16.4, 1.65, 20.5, 4.12), box(16.4, 7.7, 18.05, 13.8)]).difference(core)
    east = box(20.45, 0, 39.35, 21.5).difference(box(37.85, 8, 40, 13.5)).difference(box(20, 7.9, 20.68, 13.6)); up3 = box(-1.4, .75, 20.5, 20.7).difference(box(-2, 8.02, .1, 13.48)).difference(core).difference(box(20.45, 0, 21, 22))
    blank = box(16.75, 17.4, 20.5, 20.55)                                                  # enclosed space without a door (3F, 4F)
    # --- stairs
    main, flank = (20.7, 9.47, 24.66, 12.05), ((20.7, 8.0, 22.72, 9.38), (20.7, 12.13, 22.72, 13.5)); wall = union([box(*r) for r in B.sheets["1F"]["walls"]])
    def sides(r, d="EW"): g = box(*r); return g.boundary.difference(LineString([(r[0], r[1]), (r[0], r[3])]).buffer(.03)).difference(LineString([(r[2], r[1]), (r[2], r[3])]).buffer(.03))
    M.flight(run(*main, "W", 14), E0, W1, E0, sides(main), None)                               # B1 → west 1F
    for lo, land, hi in ((E1, L1, E2), (E2, L2, E3), (E3, L3, E4)): M.flight(run(*main, "W", 14), lo, land, None, sides(main), None, under=False)
    for land, hi in ((W1, E1), (L1, E2), (L2, E3), (L3, E4)):
        for r in flank: M.flight(run(*r, "E", 7), land, hi, W1 - .2 if land == W1 else None, sides(r), wall, solid=land == W1, under=False)
        if land == W1:
            for r in flank: M.solid(box(*r), E0, W1 - .2, "inner")
    ne = [box(36.1, 8.02, 36.35, 8.95), box(36.35, 8.02, 36.6, 8.95), box(36.6, 8.02, 37.62, 8.95), *run(36.6, 8.95, 37.62, 12.1, "S", 11)]; nef = union(ne); neh = union(ne[2:])
    for a, b in ((E0, E1), (E1, E2), (E2, E3), (E3, E4)): M.flight(ne, a, b, None, union([LineString([(36.6, 8.95), (36.6, 12.1)]), LineString([(36.1, 8.95), (36.6, 8.95)])]), None, under=a == E0)
    w12 = [*run(17.95, 4.35, 19.2, 5.5, "E", 5), box(19.2, 4.3, 20.4, 5.5), *run(19.2, 3.1, 20.4, 4.3, "N", 5), box(19.2, 1.87, 20.4, 3.1), *run(16.75, 1.87, 19.2, 3.05, "W", 10)]
    M.flight(w12, W1, W2, None, union([LineString([(17.95, 4.35), (19.2, 4.35)]), LineString([(19.2, 4.3), (19.2, 3.1)]), LineString([(16.75, 3.05), (19.2, 3.05)])]), None)
    wu = [*run(12.55, 3.45, 13.65, 6.4, "N", 11), box(12.55, 1.9, 13.65, 3.45), *run(13.65, 1.9, 14.4, 3.25, "E", 3)]; wh = union([box(12.55, 1.9, 13.65, 5.2), box(13.65, 1.9, 14.4, 3.25)])
    r_ = union([LineString([(13.65, 6.4), (13.65, 3.25)]), LineString([(13.65, 3.25), (14.4, 3.25)])])
    for a, b in ((W2, W3), (W3, W4)): M.flight(wu, a, b, None, r_, None, under=a == W2)
    M.flight(wu[:8], W4, W4 + 9 * .24, None, r_, None, under=False); M.solid(box(12.55, 6.3, 13.65, 6.36), W4, W4 + 1.1, "steel")      # up to the roof: gate shut
    # --- terrace round the building
    apron = box(-1.6, .4, 39.4, 21.2); foot1 = low.union(east1); outside = apron.difference(foot1)
    M.solid(outside, W1 - SLAB, W1 - .004, "stone", False); M.walk(outside, W1, "deck", "tile"); M.solid(strip(apron, .3), 0, W1 - SLAB, "stone", False)
    for i in (1, 2): r = apron.buffer(.32 * i, join_style=2).difference(apron.buffer(.32 * (i - 1), join_style=2)); h = W1 * (3 - i) / 3; M.solid(r, 0, h, "stone", False); M.walk(r, h)
    M2 = [(20.3, 8.0, 20.9, 9.4), (20.3, 9.5, 20.9, 12.05), (20.3, 12.15, 20.9, 13.5)]           # the main stair opens to the landings
    # --- storeys (cut: lettering and stair lines that the reader took for walls)
    TXT = {"1F": [(23, 9.3, 33.3, 12.6), (19.7, 8.02, 20.4, 13.4), (16.5, 15.1, 17, 16.2), (18.8, 15.1, 19.1, 16.2), (16.3, 1.9, 16.68, 5.5), (7.19, 13.75, 7.6, 19.6), (8.0, 8.0, 12.7, 8.5), (4.36, 9.5, 4.9, 12.4)]}
    B.foot = apron.buffer(.7, join_style=2).union(east).union(up3); entry = lambda v0, v1: ((20.7, v0), (20.7, v1))
    lanes = [((20.7, 8), (20.7, 13.5)), ((22.72, 8), (22.72, 13.5))]; nes = [((36.6, 8), (36.6, 8.95)), ((36.1, 8), (36.1, 8.95)), ((36.6, 12.1), (37.62, 12.1))]
    B.storey("B1", "B1", [(box(20.45, 1.55, 37.9, 19.8), E0, E1 - E0)], osm=E, cut=[(21.9, 9.3, 24.8, 12.2), (36.0, 8.02, 37.6, 10.8), (24.9, 15.1, 25.53, 19.6)], shut=[(23.4, 13.6, "steel")], mouths=M2, colour=[(99, "khaki")],
             panes=[((21, 1.6), (37.4, 1.6), .85, 1.4), ((21, 19.75), (37.4, 19.75), .85, 1.4), ((37.85, 2.2), (37.85, 7.4), .85, 1.4), ((37.85, 14.2), (37.85, 19.3), .85, 1.4)])
    for v in (1.84, 19.51): M.solid(box(20.75, v - .02, 25.45, v + .02), .8, 1.45, "white", False)   # the plant room (shutter down) and the workshop 7003-1 (no door drawn) are closed: nobody looks in
    lower = [box(20.7, 9.47, 24.66, 12.05), box(20.7, 8, 22.72, 13.5)]
    B.storey("1F", "1F", [(low, W1, W2 - W1), (east1, E1, E2 - E1)], osm=O, stairs=[*lower, neh, union(w12)], mouths=M2, cut=[(36.4, 9, 37.6, 13.4), (16.7, 1.9, 19.25, 5.5), *TXT["1F"]], colour=kh,
             contact=[*lanes, ((24.66, 9.47), (24.66, 12.05)), *nes, ((17.95, 4.35), (17.95, 5.5)), ((16.45, 1.95), (16.45, 5.45))], exits=[((16.45, 1.95), (16.45, 5.45), 3.3)])
    lane2 = [box(20.7, 8, 22.72, 13.5), neh]; con2 = [*lanes, *nes, ((14.4, 1.9), (14.4, 3.25)), ((12.55, 6.4), (13.65, 6.4)), ((16.75, 1.87), (16.75, 3.05))]
    wcut = [(12.5, 1.9, 13.8, 7.6), (13.6, 1.85, 14.5, 3.4), (36.0, 8.02, 37.6, 13.4), (19.8, 8.02, 20.4, 13.4)]; words = lambda u0, u1: (u0, 9.6, u1, 12); skip2 = [(12.4, 5.0, 13.8, 5.4)]
    st2 = [(18.75, 4.72, 20.42, 7.3), (16.78, 14.6, 18.4, 17.1), (16.68, 9.4, 17.92, 9.9), (16.68, 11.7, 17.92, 12.1), (16.6, 8.9, 16.75, 12.6)]; post = [(25.43, 1.35, 25.83, 1.9), (25.43, 19.6, 25.83, 20.2)]
    B.storey("2F", "2F", [(up2, W2, W3 - W2), (core, L1, L2 - L1), (east, E2, E3 - E2)], osm=O, stairs=[*lane2, union(w12[6:])], cut=[*wcut, (16.3, 1.87, 20.4, 3.95), words(9.5, 14.5), words(23, 29.3)], contact=con2, mouths=M2, colour=kh, rail_skip=skip2, stalls=st2, posts=post, below=foot1, fascia=.38)
    B.storey("3F", "3F", [(up3, W3, W4 - W3), (core, L2, L3 - L2), (east, E3, E4 - E3)], osm=O, stairs=[*lane2, wh], cut=[*wcut, words(5.5, 10.5), words(24, 31.2)], add=[], contact=con2, mouths=M2, colour=kh, rail_skip=skip2, stalls=st2, posts=post, below=up2.union(east).union(core), fascia=.3)
    B.storey("4F", "4F", [(up3, W4, WT - W4), (core, L3, WT - L3), (east, E4, ET - E4)], osm=O, stairs=[*lane2, wh], cut=[*wcut, words(5, 10.5), (12, 8.6, 16.3, 10.1), words(24, 31.2)], contact=con2, mouths=M2, colour=kh, rail_skip=skip2, stalls=st2, posts=post, roof=up3.union(core).union(east))
    # --- names: B1 and 1F from the sheets of 2021 / 2024 (user 2027-01-01; people's names stay out), 2F-4F from the older ones, where only 特教系 and 電算中心 are written
    for n, u, v in (("7110 聽力檢查室", 14.4, 16.8), ("7111 綜合教室", 9.7, 16.8), ("7112 影印器材室", 5.7, 16.8), ("7113 特教系主任室", 2.2, 16.8), ("7114 特教系辦公室", 2.2, 10.5), ("7115 特教中心辦公室", 4.4, 5.0), ("7116 銅網隔離聽力檢查室", 10.5, 4.5), ("特教系", 10, 10.7), ("廁所", 18.4, 7.2)): B.room(n, "1F", O, u, v, W1)
    B.room("愛閱創意廳", "1F", E, 28, 10.8, E1)
    for n, u, v in (("7002／7003 愛閱共享廳", 29.5, 10.8), ("7001-1 計畫辦公室一", 27.7, 17.2), ("7001-2 計畫辦公室二", 31.7, 17.2), ("7001-3 資教中心辦公室", 35.7, 17.2)): B.room(n, "B1", E, u, v, E0)
    for lb, l, e, land in (("2F", W2, E2, L1), ("3F", W3, E3, L2), ("4F", W4, E4, L3)):
        B.room("特教系", lb, O, 10, 10.2, l); B.room("電算中心", lb, E, 27, 10.6, e)
        B.room("廁所（南側）", lb, O, 18.2, 6.2, land); B.room("廁所（北側）", lb, O, 19.2, 16.6, land); B.room("廁所（特教系側）", lb, O, 17.1, 8.4, l)
        for n, u, v in (("南側空間", 28, 4.8), ("北側空間", 28, 17), ("西側空間", 35, 10.6)): B.room("電算中心" + n, lb, E, u, v, e)
    B.write([O, E], apron.buffer(.64, join_style=2)); return B



# ============================================================ 活動中心
F = {1: .9, 2: 5.5, 3: 9.3, 4: 13.1, 5: 16.9, 6: 20.7, 7: 24.5, 8: 28.3, 9: 31.2, "B1": -3.3}


def activity_rooms():
    f = activity(); O = 179221838; BAND = 1.9; zb = lambda k: 4.6 + (13 - k) * BAND + BAND
    paint = [(4.6, "light")] + [(zb(k), "deep" if k % 2 else "light") for k in range(13, 0, -1)] + [(zb(1) + BAND, "light"), (zb(1) + 2 * BAND, "deep"), (99, "light")]
    longp = [(27.4, "deep"), (29.3, "light"), (99, "deep")]; drum = [(29.3, "light"), (99, "drum")]
    B = Building("179221838", (-126.5, 50.), [f], paint); M = B.M; o = B.o; fl = {k: max(polys(o.floor(f"{k}F", .3).intersection(box(-3, -1, 58.9, 80))), key=lambda p: p.area) if k == 2 else o.floor(f"{k}F", .3) for k in range(2, 10)}      # 2F: without the dimension lines beside it
    B4 = lambda *b: box(*b); NONE = Point(-99, -99).buffer(.01)
    apron = max(polys(Polygon(o.walls["1F"]["outline"][0]).buffer(0).buffer(-.3).buffer(.3)), key=lambda p: p.area)
    # --- stairs: footprints, flights
    n2 = lambda d: max(6, round(d / .174 / 2) - 1)
    A, Bs, E, T = box(9.2, 1, 13.4, 5.4), box(15.7, 32.9, 20.9, 37), box(41.2, 10.6, 44.55, 13.4), box(8.6, 73.9, 11.9, 77.2).union(Point(8.6, 75.55).buffer(1.65, quad_segs=8).intersection(box(5, 70, 8.6, 80)))
    rings = {k: v.boundary for k, v in (("A", A), ("B", Bs), ("E", E), ("T", T))}
    for a, b in (("B1", 1), (1, 2), (2, 3), (3, 4), (4, 5), (5, 6), (6, 7), (7, 8), (8, 9)):
        y0, y1 = F[a], F[b]; n = n2(y1 - y0); u = a == "B1"
        if b <= 7: dl(M, y0, y1, (10.7, 1, 13.4, 2.5), (10.7, 4, 13.4, 5.4), box(9.2, 1, 10.7, 5.4), n, "W", u)
        if b <= 2: dl(M, y0, y1, (15.7, 35.3, 19, 37), (15.7, 32.9, 19, 34.7), box(19, 32.9, 20.9, 37), n, "E", u)
        if b <= 8: dl(M, y0, y1, (41.2, 12.1, 43.6, 13.4), (41.2, 10.6, 43.6, 11.9), box(43.6, 10.6, 44.55, 13.4), n, "E", u)
        dl(M, y0, y1, (8.6, 73.9, 11.9, 75.3), (8.6, 75.75, 11.9, 77.2), T.intersection(box(5, 70, 8.6, 80)), n, "W", u)
    g = [*run(41.35, 71.1, 43.3, 73.1, "S", 7), box(41.2, 73.1, 43.3, 75.35), *[sector((41.2, 72.3), 1.2, 3.05, 90 + 11.25 * i, 101.25 + 11.25 * i, 2) for i in range(8)], *run(38.15, 71.1, 40, 72.3, "N", 4)]; G = union(g)
    gr = union([LineString([(41.35, 71.1), (41.35, 73.1)]), LineString([(40, 71.1), (40, 72.3)]), LineString([(41.2 + 1.2 * math.cos(math.radians(a)), 72.3 + 1.2 * math.sin(math.radians(a))) for a in range(90, 181, 9)])])
    for a in range(1, 6): M.flight(g, F[a], F[a + 1], None, gr, None, under=a == 1)
    c = [*run(35, 19.7, 37, 21.2, "E", 8), box(37, 19.7, 38.7, 21.3), *run(37, 21.3, 38.7, 25.3, "S", 15)]; C = union(c)
    M.flight(c, F[1], F[2], None, union([LineString([(35, 19.7), (38.7, 19.7), (38.7, 25.3)]), LineString([(35, 21.2), (37, 21.2)]), LineString([(37, 21.3), (37, 25.3)])]), None)
    N = box(10.4, 26.2, 14.4, 29.2); dl(M, F[2], F[3], (11.8, 27.9, 14.4, 29.2), (11.8, 26.2, 14.4, 27.5), box(10.4, 26.2, 11.8, 29.2), 10, "W", True)
    H_ = box(50.6, 62.9, 53.9, 64.8)
    for y0, y1, u in ((6.4, F[3], True), (F[3], F[4], False)): dl(M, y0, y1, (51.2, 63.95, 53.9, 64.8), (51.2, 62.9, 53.9, 63.75), box(50.6, 62.9, 51.2, 64.8), n2(y1 - y0), "W", u)
    i_ = [*run(4.9, 51.7, 6.9, 54.2, "S", 10), box(4.9, 54.2, 6.9, 54.9), *run(4.9, 54.9, 6.9, 57.4, "S", 10)]; I = union(i_); ir = union([LineString([(4.9, 51.7), (4.9, 57.4)]), LineString([(6.9, 51.7), (6.9, 57.4)])])
    M.flight(i_, F[2], F[3], None, ir, None); M.flight(i_, F[3], F[4], None, ir, None, under=False)
    # --- outdoor stair at the northwest: podium, flight to the 2F landing, on to the 3F terrace, on to the 4F terrace
    Y = 1.9
    for i in range(6):
        p = box(15.1, 2.4 + .36 * i, 21 - .38 * i, 6.35); q = box(15.1, 2.76 + .36 * i, 20.62 - .38 * i, 6.35) if i < 5 else NONE; h = .9 + (i + 1) / 6; r = p.difference(q); M.solid(r, .9, h - .003, "stone", False); M.walk(r, h, "deck", "tile")
    M.solid(box(17.25, 6.35, 20.9, 10.4), .9, 2.4, "stone"); D1 = run(15.15, 6.35, 17.2, 10.45, "S", 15); D2 = [*run(17.2, 11.5, 19.9, 13.4, "E", 10), box(19.9, 11.5, 21, 13.4), *run(21, 11.5, 24, 13.4, "E", 11)]
    M.flight(D1, Y, F[2], .9, LineString([(17.2, 6.35), (17.2, 10.45)]), None); M.solid(box(15.1, 6.35, 15.2, 10.45), 5.5, 6.55, "light")
    M.flight(D2, F[2], F[3], None, union([LineString([(17.2, 11.5), (24, 11.5)])]), None)
    K1 = [*run(28.9, 13.6, 31.5, 15.55, "E", 10), box(31.5, 13.6, 33.6, 15.55), *run(33.6, 13.6, 36.2, 15.55, "E", 10)]; K1f = union(K1)
    M.flight(K1, F[3], F[4], None, union([LineString([(28.9, 13.6), (36.2, 13.6)]), LineString([(28.9, 15.55), (36.2, 15.55)])]), None)
    # 4F terrace -> 5F garden: two flights meeting on a landing, then on through the edge of the garden
    yk = round(F[4] + 15 * 3.8 / 22, 3); kr = union([LineString([(25.8, 35.05), (37.2, 35.05)])])
    M.flight(run(25.8, 35.0, 30, 37.0, "E", 14), F[4], yk, None, kr, None); M.flight(run(33, 35.0, 37.2, 37.0, "W", 14), F[4], yk, None, kr, None); kl = box(30, 35, 33, 37.25)
    M.solid(kl, F[4], yk - .003, "light"); M.walk(kl, yk, "deck", "tile"); M.solid(box(30, 35, 33, 35.12), yk, yk + RAIL, "light"); M.flight(run(30, 37.2, 33, 39, "S", 6), yk, F[5], None, None, None, under=False); Kh = box(30, 37.0, 33, 39)
    M.solid(box(29.85, 37.3, 33.15, 39.15), yk - .5, yk - .35, "ceiling", False); M.solid(box(30, 37.1, 33, 37.36), F[4] - .2, yk - .003, "inner")      # the steps pass through the top of the hall in a casing
    for q in (box(29.85, 37.3, 30, 39.15), box(33, 37.3, 33.15, 39.15), box(29.85, 39, 33.15, 39.15)): M.solid(q, yk - .35, F[5] - .19, "inner")
    # --- shared outlines
    pier = box(39, 0, 44.4, 3.1); lift = box(21.75, 19.45, 24.35, 25.6); shafts = [(22.0, 20.3, 23.5, 21.9), (22.0, 23.2, 23.5, 24.8)]; opens = [(21.7, 20.6, 22.0, 21.5), (21.7, 23.6, 22.0, 24.5)]
    liftw = lift.difference(union([box(*q) for q in shafts])); LC = [(21.65, 19.3, 24.6, 25.75)]; LD = [((21.88, 20.6), (21.88, 21.5)), ((21.88, 23.6), (21.88, 24.5))]
    tw = box(11.85, 68.9, 16.05, 77.5).union(box(8.65, 73.7, 16.05, 77.5)).union(Point(8.65, 75.6).buffer(1.9, quad_segs=8)); se = box(37.9, 68.9, 43.5, 72.35).union(box(41.2, 72, 43.5, 75.6)).union(Point(41.2, 72.3).buffer(3.3, quad_segs=8).intersection(box(37, 72.3, 41.3, 77)))
    lob = box(15.0, 13.45, 21.85, 26.1).union(lift); nw = box(7.2, 0, 15.1, 6.45)
    TC = [(8.7, 73.8, 12.2, 77.3), (6, 73.6, 8.7, 77.5)]; AC = [(9.3, .95, 13.7, 5.45)]; EC = [(41.1, 10.55, 44.6, 13.5)]; GC = [(38.05, 71, 43.35, 75.35)]
    con = {"A": [((13.4, 1), (13.4, 2.5)), ((13.4, 4), (13.4, 5.4))], "E": [((41.2, 10.6), (41.2, 11.9)), ((41.2, 12.1), (41.2, 13.4))], "T": [((11.9, 73.9), (11.9, 75.3)), ((11.9, 75.75), (11.9, 77.2))], "G": [((38.1, 71.1), (40, 71.1)), ((41.35, 71.1), (43.3, 71.1))],
           "B": [((15.7, 32.9), (15.7, 34.7)), ((15.7, 35.3), (15.7, 37))], "I": [((4.9, 51.7), (6.9, 51.7)), ((4.9, 57.4), (6.9, 57.4))], "H": [((53.9, 62.9), (53.9, 63.75)), ((53.9, 63.95), (53.9, 64.8))], "N": [((14.4, 26.2), (14.4, 27.5))]}
    CO = lambda ks: [q for k in ks for q in con[k]]; common = dict(osm=O, posts=[])
    # --- B1 (car park): under the terrace; both ramps shut
    b1 = box(7.3, -9.3, 56.4, 71.4).union(box(5.9, 58, 16.05, 77.5)).difference(box(5, 73.6, 8.65, 78)).union(Point(8.65, 75.6).buffer(1.9)).difference(box(16.05, 71.4, 60, 80))
    holes = union([A, Bs, E, T])
    B.storey("B1", "B1", [(b1, F["B1"], 3.2)], osm=O, cut=[*LC, *TC, *AC, (15.6, 32.85, 20.7, 36.95), *EC], add=[liftw], doors=LD, colour=[(99, "stone")], windows=False, rounds=[(53.5, 47.5, .35), (53.5, 52.5, .35), (53.5, 57.4, .35)])
    M.solid(b1.difference(holes), -.3, -.1, "ceiling", False); M.walk(b1.difference(apron), -.02)
    for h in (A, Bs, E, T): M.solid(h.buffer(.12, join_style=2).difference(h), -.32, .72, "inner")
    for a, b in (((7.4, -5.5), (7.4, -.1)), ((7.4, 52.6), (7.4, 58))): M.solid(seg(a, b, .5), F["B1"], F["B1"] + 2.6, "steel")
    # --- terrace and 1F
    g1 = union([box(15, 10.4, 24.15, 37.2), box(24, 10.8, 41.35, 37.2), box(10.05, 26, 15.1, 37.2), box(7.2, 0, 15.1, 26.1), box(39, 10.4, 44, 22.8), box(39, 14.2, 47.8, 22.8), Point(44, 14.2).buffer(3.8, quad_segs=10).intersection(box(43.9, 10, 48, 14.3)), tw, se,
                Polygon([(7.2, 37), (41.35, 37), (41.35, 42.1), (45.8, 42.1), (50.9, 47.2), (50.9, 62.2), (50.55, 62.2), (50.55, 71.4), (43.4, 71.4), (43.4, 69), (37.8, 69), (37.8, 66), (25.2, 66), (22.2, 69), (7.2, 69)])])
    out = apron.difference(g1); inner_ = apron.buffer(-1.75, join_style=2); base = out.intersection(inner_); block = box(17.25, 6.35, 20.9, 10.4)
    M.solid(base, F[1] - .2, F[1] - .004, "stone", False); M.walk(base.difference(block), F[1], "deck", "tile")
    for i in range(5):
        r = apron.buffer(-.35 * i, join_style=2).difference(apron.buffer(-.35 * (i + 1), join_style=2)).difference(g1); h = .9 * (i + 1) / 6; M.solid(r, 0, h - .003, "stone", False); M.walk(r, h, "deck", "tile")
    M.solid(strip(inner_, .25), 0, F[1] - .2, "stone", False)
    B.storey("1F", "1F", [(g1, F[1], 4.6, None, "paving")], stairs=[A, Bs, E, T], cut=[*LC, *TC, *AC, *EC, *GC, (15.6, 32.85, 20.7, 36.95), (34.9, 19.5, 38.8, 25.4), (43.4, 71.1, 48, 74)], add=[liftw], doors=LD, contact=CO("ABET"),
             panes=[((24.6, 10.9), (38.7, 10.9), 1.0, 3.7), ((41.25, 23.2), (41.25, 36.9), 1.0, 3.7), ((10.15, 26.6), (10.15, 36.8), 1.0, 3.7)],
             exits=[((28.2, 10.9), (29.2, 10.9)), ((30.3, 10.9), (32.2, 10.9)), ((34, 10.9), (35, 10.9)), ((10.15, 28.6), (10.15, 30.4)), ((41.25, 29.1), (41.25, 31)), ((41.25, 34.1), (41.25, 36)), ((30.6, 66), (32.5, 66)), ((37.98, 69.15), (37.98, 70.1)), ((50.47, 62.45), (50.47, 63.4)), ((15.9, 73.9), (15.9, 75.3))], **common)
    e2 = fl[2].difference(union([box(50.25, 71.35, 60, 80), box(55.02, 30, 60, 80), pier, box(15.1, -1, 24, 13.45)])); under = union([fl[2], fl[3], fl[4]])
    pts = [((r[0] + r[2]) / 2, (r[1] + r[3]) / 2, box(*r)) for r in B.sheets["1F"]["columns"]] + [(u, v, Point(u, v).buffer(.36, quad_segs=4)) for u, v in ((3.35, 7.3), (1.5, 14), (3.35, 20.7), (5.4, 42.5), (2.2, 52.5), (43.7, 25.6), (43.7, 32.5), (43.7, 37.5), (50.5, 14), (50.5, 18.5), (50.5, 25.6), (50.5, 42.5), (53.5, 47.5), (53.5, 52.5), (53.5, 57.4))]
    canopy = fl[2].intersection(union([box(50.25, 71.35, 60, 80), box(55.02, 62, 60, 80)]))
    for u, v, p in pts:
        if g1.buffer(.2).contains(Point(u, v)) or pier.contains(Point(u, v)): continue
        top = 4.6 if e2.buffer(.3).contains(Point(u, v)) or under.difference(canopy).buffer(.3).contains(Point(u, v)) else 3.5 if canopy.buffer(.6).contains(Point(u, v)) else None
        if top: M.solid(p, .5, top + .02, "light")
    M.solid(canopy, 3.5, 3.55, "soffit", False); M.solid(canopy, 3.55, 3.8, "light", False); M.banded(pier, .5, 12.2, paint)
    # --- 2F with the hall
    stage = union([fl[2].intersection(box(43.35, 37, 55.02, 71.4)), Polygon([(43.4, 43.15), (42.35, 43.15), (42.35, 44), (43.1, 45.3), (42.6, 47), (42.1, 50), (42, 52.6), (42.1, 55.2), (42.6, 58.2), (43.1, 59.9), (42.35, 61.2), (42.35, 62.05), (43.4, 62.05)])]).difference(se); main2 = e2.difference(stage)
    void2 = Polygon([(20.75, 18.7), (39, 18.7), (39, 25.35), (35, 25.35), (35, 29.6), (20.75, 29.6)]).difference(lift.buffer(.05)).difference(box(20, 18, 21.9, 25.8))
    s2 = [*[box(42.35, 42.2, 43.35, 43.15)], box(42.35, 62.05, 43.35, 63), box(43.5, 67.1, 44.4, 68.9)]
    for q, d in ((s2[0], "S"), (s2[1], "N")): M.flight(run(*q.bounds, d, 4), F[2], 6.4, None, None, None, solid=True, under=False)
    st3 = run(*s2[2].bounds, "E", 4); M.flight(st3, F[2], 6.4, None, None, None, solid=True, under=False)
    M.solid(strip(stage, .12).intersection(box(41.9, 43.2, 43.6, 62)), F[2], 6.38, "stage"); land2 = box(15.1, 10.45, 24.05, 13.45)
    B.storey("2F", "2F", [(main2, F[2], 3.8), (stage.difference(s2[2]), 6.4, 2.9, None, "hallfloor")], stairs=[A, Bs, E, T, G, *s2], voids=[void2], cut=[*LC, *TC, *AC, *EC, *GC, (15.6, 32.7, 20.7, 36.95), (34.9, 19.5, 38.8, 25.6), (4.8, 51.6, 7, 57.5), (29.2, 51.8, 32.5, 53.3), (28.9, 42, 31, 43), (42, 42.1, 43.3, 43.2), (42, 62, 43.3, 63.1), (50.5, 62.75, 54, 65), (11.6, 26.15, 14.6, 29.25), (43.3, 67, 44.5, 69), (43.8, 51, 46.9, 53.5)],
             add=[liftw], doors=LD, contact=[*CO("ABETG"), ((37, 25.3), (38.7, 25.3))], mouths=[(43.2, 67.15, 43.75, 68.85)], shut=[(55, 65.3, "steel")], below=g1, open_=[(land2, F[2])], rail_skip=[(41.5, 43.1, 43.7, 62.1), (42.2, 42, 43.6, 43.3), (42.2, 61.9, 43.6, 63.1), (43.3, 66.9, 44.6, 69), (15.0, 10.3, 17.3, 10.6), (17.1, 11.4, 17.3, 13.5), (23.9, 10.4, 24.1, 13.5)], posts=[], osm=O,
             rounds=[(3.35, 7.3, .35), (1.5, 14, .35), (3.35, 20.7, .35), (5.4, 42.5, .35), (2.2, 52.5, .35)])
    stalls = [s for s in B.spaces if s["f"] == "2F" and s["p"].buffer(.01).contains(Point(30, 48))][0]["p"].intersection(box(15.4, 37.6, 39.6, 68.6)); foot = B.stairfoot["2F"]
    gates2 = union([seg(*d, .3).buffer(1.1) for d in B.spaces[-1]["doors"]]); free2 = stalls.difference(union([foot, gates2]))
    for i in range(19):
        if i not in (0, 9): B.seats += HF.seat_rows(free2, "2F", F[2], 38.6 - 1.08 * i, 39.2, 65.7, (42.3, 49, 56, 62.8))
    # --- 3F: gallery round the hall, raked seats, lecture theatre in the west arc
    hallv = Polygon([(23.6, 39.05), (43.3, 39.05), (43.3, 43), (47.3, 43), (50.2, 45.8), (50.2, 59.3), (47.3, 62.1), (43.3, 62.1), (43.3, 66), (23.6, 66)]); tower = box(43.1, 38, 56, 70); diag = [seg((47.2, 43), (50.2, 45.9), .15), seg((47.2, 62.1), (50.2, 59.2), .15), seg((43.3, 43), (47.3, 43), .15), seg((43.3, 62.1), (47.3, 62.1), .15), box(50.12, 45.8, 50.3, 59.3)]
    wave = fl[3].intersection(box(-2, 37, 14.6, 62.9)); lv = wave.intersection(union([box(-2, 42.75, 7.45, 47.55), box(-2, 47.5, 4.85, 62.6)])).buffer(-.2, join_style=2).buffer(.02).difference(box(-2, 42, 14, 42.95)); terr3 = union([box(24.05, 8.5, 39.05, 13.5), box(24.05, 13.45, 36.25, 15.75)])
    void3 = Polygon([(21.85, 18.7), (39, 18.7), (39, 32.3), (18.7, 32.3), (18.7, 26), (21.85, 26)]).difference(lift.buffer(.05)); e3 = fl[3].difference(union([terr3, pier, box(15.1, -1, 24.1, 13.45)]))
    FR, RR = [22.8 - 6.5 / 6 * i for i in range(7)], [14.75 - 1.05 * i for i in range(5)]; rows = [(box(FR[i + 1], 37.35, FR[i], 68.85), F[3] + 1.7 / 6 * (i + 1)) for i in range(6)]; rows[5] = (box(14.75, 37.35, FR[5], 68.85), 11.0)
    vom = box(11.4, 51.05, 14.75, 53.95); rear = [(box(RR[i + 1], 37.35, RR[i], 68.85).difference(vom), 11 + .42 * (i + 1)) for i in range(4)]; aisles = (38.5, 42.3, 49, 56, 62.8, 66.6)
    caps = [(r, h - .47) for r, h in rear] + [(box(14.3, 37.3, 16, 68.9), 10.98)]
    for r, h in rows: M.solid(r, F[3], h - .003, "seat", False); M.walk(r, h, "hallfloor", "tile"); M.solid(r, F[3], h - .32, "seat", True, draw=False)
    for r, h in rear: M.solid(r, h - .45, h - .003, "seat", False); M.walk(r, h, "hallfloor", "tile"); M.solid(r, h - .45, h - .4, "seat", True, draw=False)
    for v in aisles:
        for i in range(6): b = box(FR[i], v - .5, FR[i] + .4, v + .5); h = F[3] + 1.7 / 6 * (i + .5); M.solid(b, h - .14, h - .003, "tread", False); M.walk(b, h)
        for i in range(5): b = box(RR[i], v - .5, RR[i] + .4, v + .5); h = 11 + .42 * (i + .5); M.solid(b, h - .21, h - .003, "tread", False); M.walk(b, h)
    M.flight(run(11.4, 51.05, 14.75, 53.95, "E", 9), F[3], 11.0, None, None, None)
    for i in range(4):
        for v in (50.93, 53.95): M.solid(box(max(RR[i + 1], 11.28), v, RR[i], v + .12), 11 + .42 * (i + 1) - .45, 11 + .42 * (i + 1) + .95, "inner")
    M.solid(box(11.28, 50.93, 11.4, 54.07), 12.1, 13.63, "inner")
    arc3 = fl[3].intersection(box(-2, -1, 14.2, 27)).buffer(-.2); lect = arc3.intersection(Polygon([(-3, -3.8), (4.8, 4), (7.2, 6.45), (12, 6.45), (12, 21.4), (7.2, 21.4), (4.8, 24), (-3, 31.8)]))
    for i in range(5):
        a = Point(15.2, 14); r = lect.difference(a.buffer(8.2 + 1.18 * i, quad_segs=24)); r = r.intersection(a.buffer(8.2 + 1.18 * (i + 1) if i < 4 else 30, quad_segs=24)); h = F[3] + .17 * (i + 1); M.solid(r, F[3], h - .003, "seat", False); M.walk(r, h, "hallfloor", "tile")
    M.solid(box(24.3, 8.75, 38.9, 9.7), F[3], F[3] + .5, "stone"); M.solid(box(24.35, 8.8, 38.85, 9.65), F[3] + .5, F[3] + .54, "soil", False)
    B.storey("3F", "3F", [(e3, F[3], 3.8)], stairs=[A, E, T, G, box(4.9, 51.7, 6.9, 57.4), H_, N], voids=[void3, hallv, lv], keep=tower, cut=[*LC, *TC, *AC, *EC, *GC, (4.8, 51.6, 7, 57.5), (10.2, 26.15, 14.6, 29.25), (14.3, 51.05, 14.95, 53.95), (11.2, 51.1, 14.5, 53.9), (15.5, 37.4, 23.4, 68.8), (4, 6.5, 11.9, 21.3), (50.4, 62.8, 54, 64.9)],
             add=[liftw, *diag, seg((4.8, 4), (7.2, 6.4), .15), seg((4.8, 24), (7.2, 21.45), .15), box(10, 50.93, 14.75, 51.05), box(10, 53.95, 14.75, 54.07), box(14.6, 37.2, 14.75, 51), box(14.6, 54, 14.75, 69)], doors=LD, contact=CO("AETGIHN"), below=e2, open_=[(terr3, F[3])], caps=caps,
             rail_skip=[(23.9, 11.4, 24.2, 13.5)], rounds=[(3.35, 7.3, .35), (1.5, 14, .35), (3.35, 20.7, .35)], osm=O)
    # fixed seats: balcony (drawn rows and aisles), lecture theatre, stalls of the hall (estimated)
    hall = box(14.95, 37.6, 60, 68.6); posts3 = union([box(*c).buffer(.05) for c in B.sheets["3F"].get("columns", [])])
    for i in range(1, 5): B.seats += HF.seat_rows(rows[i][0].buffer(.03).difference(posts3).intersection(hall), "3F", rows[i][1], FR[i + 1] + .3, 37.8, 68.4, aisles)
    B.seats += HF.seat_rows(rows[0][0].difference(posts3), "3F", rows[0][1], FR[1] + .3, 37.8, 68.4, aisles)
    for i, (r, h) in enumerate(rear): B.seats += HF.seat_rows(r.buffer(.03).difference(posts3).intersection(box(10.6, 37.6, 60, 68.6)), "3F", h, RR[i + 1] + .3, 37.8, 68.4, aisles)
    for i in range(5):
        a = Point(15.2, 14); g = lect.difference(a.buffer(8.2 + 1.18 * i, quad_segs=48)).buffer(-.05).difference(posts3); B.seats += HF.seat_arc(g, "3F", F[3] + .17 * (i + 1), (15.2, 14), 8.2 + 1.18 * i + .85, (-24, 24))
    # --- 4F
    north4 = fl[4].intersection(box(-3, -1, 15.1, 26.15)); east4 = fl[4].intersection(box(39.05, -1, 56, 27.1)); south4 = fl[4].intersection(box(-3, 37.1, 60, 80)); e4 = union([north4, lob, east4, south4])
    v4w = north4.intersection(Polygon([(-3, -3.8), (4.8, 4), (7.2, 6.45), (12.1, 6.45), (12.1, 8.2), (14.15, 8.2), (14.15, 19.75), (12.1, 19.75), (12.1, 21.45), (7.2, 21.45), (4.8, 24), (-3, 31.8)])).buffer(-.1)
    v4s = union([box(10.55, 37.35, 43.3, 68.85), hallv]); terr4 = union([box(7.2, 26, 45.25, 37.15), box(21.8, 15.7, 39.1, 26.1), box(36.2, 13.5, 39.1, 15.8)]).difference(lob); sky = box(27.5, 21.5, 35.5, 29.5)
    for p in (Polygon([(7.35, 26.2), (17.1, 26.2), (17.1, 28.6), (12.5, 28.6), (10.8, 29.6), (9.8, 31.5), (9.65, 37), (7.35, 37)]), box(18.7, 26.2, 23.2, 28.6), box(12.7, 35.25, 22.5, 37)): M.solid(p, F[4], F[4] + .5, "stone"); M.solid(p.buffer(-.15), F[4] + .5, F[4] + .54, "soil", False)
    M.solid(sky.buffer(.4, join_style=2).difference(sky), F[4] - .2, F[4] + .75, "light"); M.solid(sky, F[4] + .66, F[4] + .7, "glass", False)
    for i in range(1, 4): [M.solid(q, F[4] + .6, F[4] + .74, "frame", False) for q in (box(27.5 + 2 * i - .05, 21.5, 27.5 + 2 * i + .05, 29.5), box(27.5, 21.5 + 2 * i - .05, 35.5, 21.5 + 2 * i + .05))]
    B.storey("4F", "4F", [(e4, F[4], 3.8)], stairs=[A, E, T, G, box(4.9, 51.7, 6.9, 57.4), H_], holes=[sky], voids=[v4w, v4s], keep=union([tower, box(-3, -1, 15.2, 27), box(9, 36, 45, 37.45), box(9, 68.75, 45, 70)]), cut=[*LC, *TC, *AC, *EC, *GC, (4.7, 50.5, 7.1, 57.5), (10.4, 37.4, 23.9, 68.7), (23.3, 38.7, 43.1, 39.5), (23.3, 65.6, 43.1, 66.4), (50.4, 62.8, 54, 64.9)],
             add=[liftw, *diag, seg((4.8, 4), (7.2, 6.4), .15), seg((4.8, 24), (7.2, 21.45), .15)], doors=LD, mouths=[(30, 36.9, 33, 37.5)], contact=[*CO("AETGH"), con["I"][1], ((10.55, 37.3), (10.55, 68.9))], below=e3.union(terr3), open_=[(terr4, F[4])], rail_skip=[(27, 21, 36, 30), (36.1, 13.5, 36.3, 15.7), (29.9, 37, 33.1, 37.3)], rounds=[(5.4, 42.5, .35), (2.2, 52.5, .35)], osm=O)
    # --- 5F: roof garden with the round stage and the rising rows
    arc5 = fl[7].intersection(box(-1, 5.8, 15.1, 26.1)); rooms5s = box(7.2, 62.1, 43.6, 69.05); ne5 = box(37.3, 37.2, 44, 42.75); e5 = union([nw, arc5, box(7.2, 6, 15.1, 26.1), lob, fl[4].intersection(box(39.05, -1, 56, 27.1)), rooms5s, ne5, tw, se])
    garden = fl[5].intersection(box(-3, 37.15, 60, 71.5)).difference(e5); arct = fl[5].intersection(box(-3, 0, 7.3, 26.2)).difference(e5); ce = Point(40.3, 52.6); disc = lambda r: ce.buffer(r, quad_segs=24); R = [4.6, 5.6, 6.6, 7.5, 8.5, 9.5, 10.5, 12.1]
    half = box(40.3, 38, 56, 66).difference(rooms5s).difference(ne5).difference(se); seats = disc(12.1).difference(disc(4.6)).intersection(half); path = Polygon([(37.35, 39.2), (14.5, 39.2), (10.5, 42), (7.8, 46), (6.8, 50), (6.8, 55), (8, 58.5), (10, 60), (12.7, 60.2), (12.7, 62.2), (37.35, 62.2)])
    beds = [garden.intersection(box(-3, 37.35, 37.2, 62)).buffer(-.12).difference(path).difference(box(29.6, 37, 33.4, 39.6)), Polygon([(22, 42.7), (22, 51.6), (18, 51.6), (14.6, 49.5), (14.6, 46.8), (18, 43), (21, 41.2), (30, 41.2), (30, 42.7)]), box(33, 41.2, 37.1, 42.7), Polygon([(22, 53.6), (22, 61.9), (15.6, 61.9), (15.6, 56.5), (18.5, 53.6)])]
    for p in beds: M.solid(p, F[5], F[5] + .4, "stone"); M.solid(p.buffer(-.15), F[5] + .4, F[5] + .44, "soil", False)
    M.solid(disc(3), F[5], F[5] + .297, "stone", False); M.walk(disc(3), F[5] + .3, "deck", "tile"); up = 3.8 / 7
    for i in range(6):
        r = disc(R[i + 1]).difference(disc(R[i])).intersection(half); h = F[5] + up * (i + 1); M.solid(r, F[5], h - .003, "stone", False); M.walk(r, h, "deck", "tile"); M.solid(r, F[5], h - .6, "stone", True, draw=False)
    for i in range(7):
        r = union([sector((40.3, 52.6), R[i] - .4, R[i], a - 5, a + 5, 3) for a in (-48, 0, 48)]); h = F[5] + up * (i + .5); M.solid(r, h - up / 2, h - .003, "light", False); M.walk(r, h)
    M.solid(seats, F[5] - .2, F[5] - .01, "ceiling", False)
    ring6 = disc(12.1).difference(disc(10.5)).intersection(half); M.solid(ring6, F[5], F[6] - .2, "light", True)
    B.storey("5F", "5F", [(e5, F[5], 3.8)], stairs=[A, E, T, G], holes=[Kh, seats], cut=[*LC, *TC, *AC, *EC, *GC, (39.2, 43, 47, 62)], add=[liftw], doors=[*LD, ((43.9, 41.2), (43.9, 42.15)), ((43.5, 62.9), (43.5, 63.9)), ((7.3, 23.6), (7.3, 24.7))], contact=[*CO("AETG"), ((30, 39), (33, 39))], below=e4.union(v4s), open_=[(garden, F[5]), (arct, F[5])], panes=[((41.1, 27), (42.7, 27), 17.9, 19.8)],
             roof=ne5.difference(box(39.1, 27, 43.9, 42.75)), rail_skip=[(39.5, 40, 53, 66), (29.7, 37, 33.3, 37.4)], rounds=[], osm=O)
    for u in (7.7, 21.2): M.solid(Point(u, 37.6).buffer(.5, quad_segs=4), F[5], 23.62, "light")
    # --- 6F
    bay6 = fl[6].intersection(box(39, -1, 52.3, 14.5)); arc6 = fl[6].intersection(box(-1, 5.8, 15.1, 26.1)); e6 = union([nw, arc6, box(7.2, 6, 15.1, 26.1), lob, box(15, 0, 44.35, 14.5), bay6, box(7.2, 62.1, 21.8, 69.05), tw, se]); v6 = fl[6].intersection(box(-1, 6.5, 15, 23)).buffer(-.2, join_style=2).difference(box(-1, 0, 20, 6.5))
    terr6 = [box(39.05, 14.5, 52.2, 27.05).union(box(39.1, 27, 44.0, 42.75)), ring6, box(21.8, 62.1, 43.6, 69.05).difference(se)]
    arcline = LineString([(40.3 + 10.5 * math.cos(math.radians(a)), 52.6 + 10.5 * math.sin(math.radians(a))) for a in range(-90, 91, 3)])
    for u, v in ((39.6, 26.6), (45.2, 26.6), (51.2, 26.6), (51.2, 15)): M.solid(box(u - .15, v - .15, u + .15, v + .15), F[6], zb(6) + 3.22, "light")
    B.storey("6F", "6F", [(e6, F[6], 3.8)], stairs=[A, E, T, G], voids=[], holes=[v6], keep=None, cut=[*LC, *TC, *AC, *EC, *GC], add=[liftw], doors=[*LD, ((40.05, 14.4), (41.2, 14.4))], contact=[*CO("AET"), con["G"][0], arcline], below=e5.union(seats), open_=[(terr6[0], F[6]), (terr6[1], F[6]), (terr6[2], F[6])], roof=se.union(arc6.intersection(box(-1, 0, 7.2, 27))), osm=O)
    # --- 7F
    long = box(7.2, 26, 21.8, 62.15); s7 = box(7.2, 62.1, 21.8, 69.05); wing = box(7.2, 0, 44.35, 14.5); est = box(39.05, 10.4, 45.75, 14.5); e7 = union([wing, box(7.2, 14, 15.1, 26.1), lob, long, s7, tw, est]); t7 = fl[7].intersection(box(44.3, -1, 53, 14.5)).difference(e7)
    lp = dict(); n7 = union([wing, box(7.2, 14, 15.1, 26.05), lob, est]).difference(box(0, 26.02, 22, 30)); l7 = union([long, s7, tw]).difference(n7)
    B.storey("7F", "7F", [(n7, F[7], 3.8), (l7, F[7], 3.8, longp)], stairs=[A, E, T], cut=[*LC, *TC, *AC, *EC], add=[liftw], doors=LD, contact=[con["A"][1], *CO("ET")], below=e6, open_=[(t7, F[7])], osm=O)
    # --- 8F
    dr = Point(14.6, 14).buffer(7.4, quad_segs=16).intersection(box(7.2, 6, 22, 14.05)); n8 = union([dr, box(7.2, 14, 21.85, 26.05), lob.intersection(box(15, 14, 25, 26.05))]); l8 = union([long, s7, tw]).difference(n8); e8 = union([n8, l8, est]); t8 = box(7.2, 0, 44.35, 14.5).difference(e8)
    for p in (box(7.45, .25, 44.1, 1.7), box(42.4, 1.7, 44.1, 9.9), box(7.45, 1.7, 8.9, 6.6), box(22.4, 12.8, 39.0, 14.3)): M.solid(p, F[8], F[8] + .5, "stone"); M.solid(p.buffer(-.12), F[8] + .5, F[8] + .54, "soil", False)
    B.storey("8F", "8F", [(n8, F[8], 2.9, drum), (l8, F[8], 2.9, longp), (est, F[8], 4.8, paint)], stairs=[E, T], cut=[*LC, *TC, *EC, (13.9, 13, 15.1, 14.4)], add=[liftw], doors=LD, contact=[con["E"][0], *CO("T")], exits=[((21.72, 12.3), (20.95, 10.45))], below=e7, open_=[(t8, F[8])], roof=est, rounds=[(14.6, 7.9, .3), (14.6, 14, .5)], osm=O)
    # --- 9F: round hall, lift lobby, roof terrace, room at the south end
    d9 = Point(14.6, 14).buffer(7.4, quad_segs=16).union(box(14.6, 14, 21.85, 21.4)); l9 = union([box(18.05, 18.3, 21.85, 26.1), lift]); s9 = box(9.6, 64.15, 17.5, 69.05).union(tw); d9_ = d9.difference(l9); t9 = box(7.2, 14, 21.85, 69.05).difference(union([d9, l9, s9]))
    B.storey("9F", "9F", [(d9_, F[9], 4.2, drum), (l9, F[9], 4.2, paint), (s9, F[9], 3.4, [(99, "deep")])], stairs=[T], cut=[*LC, *TC, (17.1, 23.4, 18.0, 26.2)], add=[liftw], doors=LD, contact=[con["T"][1]], below=e8, open_=[(t9, F[9])], roof=union([d9, l9, s9]), parapet=.5, rounds=[(14.6, 7.9, .3), (14.6, 14, .5)], osm=O)
    M.flight(run(17.15, 23.7, 17.95, 25.9, "N", 8), F[9], F[9] + 9 * .24, None, None, None); M.solid(box(17.1, 25.95, 18, 26.02), F[9], F[9] + 1.1, "steel"); M.solid(box(17.08, 23.6, 17.14, 26.02), F[9], F[9] + 2.9, "steel")
    # --- names: 禮堂 and 舞台 are written on the sheets; the others say what is drawn there
    for n, k, u, v, dy in ACTIVITY_ROOMS: B.room(n, "B1" if k == "B1" else f"{k}F", O, u, v, F[k] + dy)
    B.foot = union([apron, *fl.values()]); a, b = o.w(0, 0), o.w(1, 0)
    lifts = [{"id": "lift", "transform": {"a": round(b[0] - a[0], 9), "b": round(b[1] - a[1], 9), "tx": a[0], "tz": a[1]}, "labels": ["B1", *[f"{k}F" for k in range(1, 10)]],
              "elevators": [{"id": f"lift{i + 1}", "bank": "電梯", "face": "x0", "shaft": list(s_), "opening": list(q)} for i, (s_, q) in enumerate(zip(shafts, opens))]}]
    B.write([O], apron, lifts, {"omit": ["columns"]}); return B


ACTIVITY_ROOMS = [("地下停車場", "B1", 30, 20, 0), ("地下室南側空間", "B1", 25, 68, 0), ("大廳", 1, 30, 27, 0), ("廁所", 1, 14, 8.7, 0), ("西側空間", 1, 10, 20, 0), ("東北側空間", 1, 44, 19, 0), ("南側大空間（西）", 1, 18, 52, 0), ("南側空間（東北）", 1, 42, 47, 0), ("南側空間（東南）", 1, 42, 58, 0),
    ("禮堂", 2, 28, 52, 0), ("舞台", 2, 46.5, 52, .9), ("後台", 2, 51.3, 52, .9), ("禮堂前廳", 2, 10, 46, 0), ("大廳上層", 2, 30, 34, 0), ("弧形空間", 2, 8, 14, 0), ("東側空間", 2, 47, 20, 0), ("廁所（西南）", 2, 11, 65.5, 0), ("廁所（西北）", 2, 9, 21.5, 0), ("北側空間", 2, 31, 11, 0),
    ("禮堂樓座", 3, 23.1, 47, 0), ("階梯講堂", 3, 11, 14, 0), ("大廳上層", 3, 42, 30, 0), ("東側空間", 3, 47, 20, 0), ("禮堂樓座前廳", 3, 9, 60, 0), ("後台上層", 3, 51.3, 52, 0), ("北側露臺", 3, 27, 12, 0),
    ("禮堂樓座後排", 4, 9, 50, 0), ("屋頂平臺", 4, 25, 32, 0), ("東側空間", 4, 45, 20, 0), ("西側交誼空間", 4, 3, 50, 0), ("廁所", 4, 15.6, 17, 0), ("後台上層", 4, 51.3, 52, 0),
    ("空中花園", 5, 24.5, 52.6, 0), ("露天圓形舞台", 5, 40.3, 52.6, .3), ("弧形空間", 5, 10, 14, 0), ("東側空間", 5, 45, 20, 0), ("南側空間", 5, 28, 65, 0), ("廁所", 5, 15.6, 17, 0),
    ("北側空間", 6, 32, 6, 0), ("東側平臺", 6, 45, 20, 0), ("露天座位上層平臺", 6, 51.5, 52.6, 0), ("南側空間", 6, 14, 65, 0), ("南側平臺", 6, 30, 65, 0), ("凸窗空間", 6, 46, 7, 0),
    ("北側空間", 7, 30, 6, 0), ("長廳", 7, 14, 45, 0), ("南側空間", 7, 19, 65.5, 0), ("凸窗平臺", 7, 46, 8, 0), ("長廳", 8, 14, 45, 0), ("圓弧空間", 8, 11, 12, 0), ("北側屋頂平臺", 8, 30, 6, 0), ("圓形空間", 9, 12, 12, 0), ("屋頂平臺", 9, 14, 40, 0), ("南側空間", 9, 13, 67, 0)]


def dl(M, y0, y1, a, c, landing, n, d, under):
    """Two-flight stair with its handrails along the well."""
    back = {"E": "W", "W": "E"}[d]; mid = lambda r, s: (r[1], r[3])[s]; inner = [LineString([(r[0], y), (r[2], y)]) for r, y in ((a, a[3] if a[3] <= c[1] else a[1]), (c, c[1] if a[3] <= c[1] else c[3]))]
    lb = landing.bounds; side = lb[0] if d == "E" else lb[2]; lo, hi = sorted((a, c), key=lambda r: r[1]); inner.append(LineString([(side + (.02 if d == "E" else -.02), lo[3]), (side + (.02 if d == "E" else -.02), hi[1])]))
    return M.flight([*run(*a, d, n), landing, *run(*c, back, n)], y0, y1, None, union(inner), None, under=under)


if __name__ == "__main__":
    want = [a for a in sys.argv[1:] if a.isdigit()]
    for bid, make in (("179221837", complex_rooms), ("179221838", activity_rooms)):
        if want and bid not in want: continue
        b = make(); dbg = next((a[6:] for a in sys.argv if a.startswith("debug=")), None)
        if dbg: import pickle; pickle.dump({"debug": b.debug, "prisms": b.M.prisms, "walks": b.M.walks}, open(f"{dbg}/dbg{bid}.pkl", "wb"))

"""Walkable plan buildings as world-coordinate prisms (the format of buildings/swallow-dorm/interior.json): walls, openings, floors,
stairs and railings from plan polygons. Used by build-heping-rooms.py for buildings with curved walls and split levels.

Plan coordinates (u, v) are the metres of walls.json (scripts/extract-heping-outer.py); `at` turns them into campus coordinates."""
import math
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString, MultiLineString, Point, Polygon, box
from shapely.ops import unary_union

SLAB, RAIL = .2, 1.05
TILE = 9.                                    # prisms are cut into tiles, so that a walking query only tests nearby pieces


def parts(g, least=.0015):
    return [p for p in getattr(g, "geoms", [g]) if p.geom_type == "Polygon" and p.area > least]


def tris(g):
    return [list(t.exterior.coords)[:3] for p in parts(g) for t in constrained_delaunay_triangles(p).geoms if t.area > 1e-5]


def lines(g):
    return [l for l in getattr(g, "geoms", [g]) if l.geom_type == "LineString" and l.length > .02] if not g.is_empty else []


def union(gs): return unary_union([g for g in gs if g is not None and not g.is_empty])


def seg(a, b, w=.4): return LineString([a, b]).buffer(w / 2, cap_style=2)


def strip(g, w, side=-1):
    """Band of width w along the inside (side -1) or outside of the edge of g."""
    return g.difference(g.buffer(-w, join_style=2)) if side < 0 else g.buffer(w, join_style=2).difference(g)


class Model:
    def __init__(self, at):
        self.at, self.prisms, self.walks, self.rooms, self.floors, self.bars = at, [], [], [], [], []

    def q(self, p): x, z = self.at(*p); return [round(x, 3), round(z, 3)]
    def ring(self, r): return [self.q(p) for p in list(r.coords)[:-1]]

    def solid(self, g, y0, y1, m, block=True, inside=False, draw=True):
        if y1 - y0 < .004: return
        for p0 in parts(g):
            a, b, c, d = p0.bounds
            if c - a > TILE * 1.5 or d - b > TILE * 1.5:
                n = [box(i * TILE, j * TILE, (i + 1) * TILE, (j + 1) * TILE) for i in range(int(a // TILE), int(c // TILE) + 1) for j in range(int(b // TILE), int(d // TILE) + 1)]
                pieces = [q for t in n for q in parts(p0.intersection(t))]
            else: pieces = [p0]
            for p in pieces:
                p = p.simplify(.004)
                r = {"p": [self.ring(p.exterior)] + [self.ring(h) for h in p.interiors], "y0": round(y0, 3), "y1": round(y1, 3), "m": m}
                if p.interiors or len(p.exterior.coords) > 12: r["f"] = [c for t in tris(p) for q in t for c in self.q(q)]
                if block: r["b"] = 1
                if inside: r["i"] = 1
                if not draw: r["h"] = 1
                self.prisms.append(r)

    def walk(self, g, y, m=None, k=None):
        t = [c for tri in tris(g) for p in tri for c in self.q(p)]
        if not t: return
        w = {"t": t, "y": round(y, 3)}
        if m: w["m"] = m
        if k: w["k"] = k
        self.walks.append(w)

    # ------------------------------------------------------------------ walls
    def banded(self, g, y0, y1, colour, block=True):
        """Outside wall painted in horizontal bands: colour = [(upper edge, material), ...] from below."""
        lo = y0
        for top, m in colour:
            if top <= lo + .004: continue
            self.solid(g, lo, min(top, y1), m, block); lo = min(top, y1)
            if lo >= y1 - .004: return

    def wall(self, g, y0, y1, openings=(), outside=None, colour=None, caps=()):
        """Wall area g from y0 to y1. openings: (polygon, sill, head, kind). `outside` = the strip of g seen from outdoors.
        caps: (polygon, y): lower ceilings (under raked seats)."""
        def put(h, a, b):
            for area, top in caps:
                low = h.intersection(area)
                if not low.is_empty: one(low, a, min(b, top)); h = h.difference(area)
            one(h, a, b)
        def one(h, a, b):
            if b - a < .004 or h.is_empty: return
            if outside is None: self.solid(h, a, b, "inner"); return
            self.banded(h.intersection(outside), a, b, colour); self.solid(h.difference(outside), a, b, "inner")
        rest = g
        for poly, sill, head, kind in openings:
            o = rest.intersection(poly)
            if o.is_empty or o.area < .003: continue
            rest = rest.difference(poly)
            put(o, y0, max(y0, min(sill, y1))); put(o, max(y0, min(head, y1)), y1)
        put(rest, y0, y1)

    def pane(self, a, b, y0, y1, frame=True, step=1.25, block=True):
        self.solid(seg(a, b, .04), y0, y1, "glass", block)
        if not frame: return
        l = math.dist(a, b); f = lambda s: (a[0] + (b[0] - a[0]) * s / l, a[1] + (b[1] - a[1]) * s / l)
        for y in ((y0, y0 + .06), (y1 - .06, y1)): self.solid(seg(a, b, .1), *y, "frame", False)
        n = max(1, round(l / step))
        for i in range(n + 1):
            c = min(l - .03, max(.03, l * i / n)); self.solid(seg(f(c - .03), f(c + .03), .1), y0 + .06, y1 - .06, "frame", False)

    def door(self, a, b, y, top, walls, closed=None):
        """Frame and lintel of a drawn door; closed = material of a leaf that never opens."""
        g = seg(a, b, .15); self.solid(g.difference(walls.buffer(.001)), y + 2.12, top, "inner")
        l = math.dist(a, b); f = lambda s: (a[0] + (b[0] - a[0]) * s / l, a[1] + (b[1] - a[1]) * s / l)
        for s in ((0, .05), (l - .05, l)): self.solid(seg(f(s[0]), f(s[1]), .2), y, y + 2.12, "wood", False, True)
        self.solid(seg(a, b, .2), y + 2.07, y + 2.14, "wood", False, True)
        if closed:
            self.solid(seg(a, b, .06), y, y + 2.08, closed)
            if l > 1.3: self.solid(seg(f(l / 2 - .012), f(l / 2 + .012), .075), y, y + 2.07, "frame", False)

    # ------------------------------------------------------------------ stairs
    def flight(self, steps, y0, y1, base=None, rail=None, walls=None, solid=False, under=True):
        """steps: tread polygons in climbing order; the floor above is the riser after the last one. Returns the footprint."""
        n = len(steps) + 1; r = (y1 - y0) / n; foot = union(steps); base = y0 if base is None else base
        for i, s in enumerate(steps):
            h = y0 + r * (i + 1); self.lids = [*getattr(self, "lids", []), (s, base if solid else max(base, h - r - .14))]; self.solid(s, base if solid else max(base, h - r - .14), h, "tread", False); self.walk(s, h)
            if under and h - .55 > base + .3 and h - r - .14 < base + 1.75: self.solid(s, base, h - .55, "tread", True, draw=False)     # no headroom underneath
        if rail is not None:
            wall = walls.buffer(.16) if walls is not None else None
            for i, s in enumerate(steps):
                h = y0 + r * (i + 1)
                for l in lines(rail.intersection(s.buffer(.012))):
                    if wall is not None: l = l.difference(wall)
                    for k in lines(l):
                        g = k.buffer(.025, cap_style=2); self.bar(k, h, r, steps, i); self.solid(g, h - .1, h + .92, "rail", True, draw=False)
                        c = k.interpolate(.5, normalized=True); self.solid(c.buffer(.03, quad_segs=1), h - .05, h + .86, "rail", False)
        return foot

    def bar(self, k, h, r, steps, i):
        """Sloping handrail and a middle bar over one tread; level along a landing."""
        a, b = k.coords[0], k.coords[-1]; l = math.dist(a, b); sign = 1 if i + 1 < len(steps) else -1; c = steps[i + sign].centroid if len(steps) > 1 else None
        m = steps[i].centroid; t = 0
        if c is not None and steps[i].area <= 1.7 * min(s.area for s in steps):
            w = math.dist((c.x, c.y), (m.x, m.y)); t = sign * ((b[0] - a[0]) * (c.x - m.x) + (b[1] - a[1]) * (c.y - m.y)) / (l * w); t = 0 if abs(t) < .5 else math.copysign(1, t)
        A, B = self.q(a), self.q(b)
        for y in (.9, .45): self.bars.append([A[0], round(h + y - t * r / 2, 3), A[1], B[0], round(h + y + t * r / 2, 3), B[1]])

    def out(self): return {"prisms": self.prisms, "walks": self.walks, "bars": self.bars}


def run(x0, y0, x1, y1, d, n):
    """n equal treads of a straight flight in the rectangle; d = climbing direction 'E' 'W' 'N' 'S' (u to the east, v to the south)."""
    if d in "EW":
        w = (x1 - x0) / n; t = [box(x0 + w * i, y0, x0 + w * (i + 1), y1) for i in range(n)]; return t if d == "E" else t[::-1]
    w = (y1 - y0) / n; t = [box(x0, y0 + w * i, x1, y0 + w * (i + 1)) for i in range(n)]; return t if d == "S" else t[::-1]


def sector(c, r0, r1, a0, a1, n=6):
    p = lambda r, a: (c[0] + r * math.cos(math.radians(a)), c[1] + r * math.sin(math.radians(a)))
    k = [a0 + (a1 - a0) * i / n for i in range(n + 1)]
    return Polygon([p(r1, a) for a in k] + ([p(r0, a) for a in k[::-1]] if r0 else [c]))

"""Heping's roundabout, main entrance and the roads and walks round it, measured on the NLSC 2024 orthophoto (user 2026-12-25).

Grid coordinates (U, V) in metres: the buildings' own axes, turned -20 deg from east / south, same origin as the campus.
Edges come from the photo; planter heights and colours are estimates. Used by scripts/build-heping.py."""
import math
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import unary_union
from shapely import constrained_delaunay_triangles
from shapely.affinity import affine_transform

C, S = math.cos(math.radians(-20)), math.sin(math.radians(-20))
def grid(u, v): return [round(u * C - v * S, 3), round(u * S + v * C, 3)]
def turn(g): return affine_transform(g, [C, -S, S, C, 0, 0])
def tri(g): return [[[round(x, 3), round(y, 3)] for x, y in list(t.exterior.coords)[:3]] for t in constrained_delaunay_triangles(turn(g)).geoms]
def ring(g): return [[round(x, 3), round(y, 3)] for x, y in list(turn(g).exterior.coords)[:-1]]
def line(w, *p): return LineString(p).buffer(w / 2, cap_style=2, join_style=1)

CENTRE, R_IN, R_OUT, R_WALL = (-78.0, -58.2), 12.3, 19.8, 11.3
disc = lambda r: Point(CENTRE).buffer(r, quad_segs=24)

# OSM ways drawn anew here (the ring, the entrance, the west and east roads, paths round the ring; 423628041/2 are the link bridges).
OSM_REPLACED = {179173576, 179173669, 782085376, 179173715, 179172973, 179221563, 179221689, 179222610, 179222660, 179222683, 179222686, 423628041, 423628042,
                1577438122, 1577438123, 1577438124, 1577438125}      # the last four: old diagonal walks of 逸清樓, which stands 6 m further SE (2026-12-31)


def osm_line(i, pts):
    """OSM ways that go on beyond the measured part start from it."""
    cut = {179173496: (2, [(-109, 39)]), 179173062: (3, [(6.9, -126.9)]), 179173175: (1, [(6.9, -157.4)]), 179173315: None, 179173563: None, 179221881: None, 179221889: None}
    if i not in cut: return pts
    if i == 179173315: return [*pts[:4], grid(127.9, -102.4), grid(6.9, -102.4)]      # straight along the south side of 逸清樓, as on the orthophoto
    if i == 179221881: return [grid(77.7, -102.4), grid(77.7, -118)]
    if i == 179221889: return [grid(77.7, -154.5), grid(77.7, -131)]
    if i == 179173563: return [grid(6.9, -157.2), grid(-1, -160.6), grid(-8, -162.2), grid(-16, -162.7), grid(-107.5, -162.7)]      # south of the dormitories: straight, 8 m with the parking bays (orthophoto)
    k, head = cut[i]; return [*[grid(*q) for q in head], *pts[k:]]


_road = unary_union([line(7, (-107.5, -163), (-107.5, -50)), line(8, (-108, -50), (-108, 2)), line(8, (-108, 2), (-109, 6), (-109, 41)), box(-115.5, -147, -110.9, -83), box(-117.4, 13, -112.9, 40),
                     line(5.6, (-107, 7.2), (6.9, 7.2)), line(6.4, (6.9, -160), (6.9, 27)), line(6.2, (6.9, 26.5), (8.5, 31), (13, 33.6), (27, 34), (40.2, 31.6)), line(4.4, (4, -102.4), (56, -102.4)),
                     box(-131, -65.3, -92, -50.6), line(8, (-107.5, -162.7), (-14, -162.7)), disc(R_OUT)])
_road = _road.buffer(3.4, quad_segs=6).buffer(-3.4, quad_segs=6).difference(disc(R_IN))
# Both sides of the main gate (user's street views, 2026-12-31): rounded corners with a red kerb, a slab round a D-shaped bed; the lane between them
# is 10.5 m wide at the pillars.
def _corner(u0, v0, u1, v1, r_a, r_b):
    """Box with rounded corners on the campus side (r_a at v0, r_b at v1)."""
    b = box(u0, v0, u1, v1)
    for r, v, s in ((r_a, v0, 1), (r_b, v1, -1)):
        q = box(u1 - r, min(v, v + s * r), u1, max(v, v + s * r)); b = b.difference(q).union(q.intersection(Point(u1 - r, v + s * r).buffer(r, quad_segs=10)))
    return b


GATE_N = _corner(-126.4, -83, -110.9, -64.9, .1, 5.6).union(_corner(-117.5, -83, -110.9, -62.8, .1, 6)).buffer(2.5, quad_segs=8).buffer(-2.5, quad_segs=8)
GATE_S = _corner(-126.4, -54, -110.5, -41.2, 6, 4.5)
_BED_N, _BED_S = _corner(-116.2, -74, -112.9, -65, .8, 3), _corner(-116.2, -51.6, -112.7, -42.8, 3, 3)
_road = _road.union(box(-126.4, -65, -110, -54)).difference(GATE_N).difference(GATE_S)
ROADS = turn(_road)

_beds = {"edu": box(-80.4, -34, -76, -24), "lib": box(-79.5, -93.4, -75.6, -83), "admN": box(-54, -63.7, -47, -61.3), "admS": box(-54, -55.3, -47, -52.9)}
_walks = unary_union([disc(R_OUT + 1.7), box(-82.3, -40, -72.95, 4.5), box(-82.3, -126.5, -72.95, -77), box(-60, -65.35, -20, -52.85), box(-21, -64.3, 3.8, -60), box(1.2, -107, 3.8, 4.5), box(-104, 2.5, 1.3, 4.5),
                      box(-104.2, -150, -102.5, -65), box(-104.2, -50, -102.5, 4.5)]).difference(disc(R_IN))
_walks = unary_union([_walks, box(-84.6, -169.8, -53.2, -165.9), box(-56.9, -171.6, -53.2, -165.9), box(-53.4, -171., -23.4, -169.4)])      # in front of 蘭苑 and 涵泳樓
_walks = unary_union([_walks, GATE_N.difference(box(-117.5, -83, -110, -74.6)), GATE_S.difference(box(-119, -41.9, -110, -40))])
PATHS = turn(_walks.difference(unary_union(list(_beds.values()))).difference(_road))

# Things that stand on the ground and stop people and vehicles: the island's ring wall and the beds in the walks.
# Arrival spots of the travel list: in front of the passages, clear of the beds.
ARRIVALS = {"179221556": grid(-45.6, -58.2), "179221553": grid(-77.6, -81.6), "179221555": grid(-78, -35.6)}
GATE_BEDS = [{"name": n, "ring": ring(b), "height": .65, "stone": True, "source": "NLSC 2024 正射影像與使用者街景；高度與植栽為模型近似"} for n, b in (("大門花圃（北）", _BED_N), ("大門花圃（南）", _BED_S))]
PLANTERS = [{"name": "圓環花圃", "center": grid(*CENTRE), "radius": R_WALL, "height": 0.45, "ring": ring(Point(CENTRE).buffer(R_WALL, quad_segs=12)), "flower": [6.2, 8.6], "source": "NLSC 2024 正射影像；高度與植栽為模型近似"}] + \
           [{"name": n, "ring": ring(b), "height": 0.3, "source": "NLSC 2024 正射影像；高度與植栽為模型近似"} for n, b in (("教育大樓步道花圃", _beds["edu"]), ("圖書館步道花圃", _beds["lib"]), ("行政大樓步道花圃（北）", _beds["admN"]), ("行政大樓步道花圃（南）", _beds["admS"]))] + GATE_BEDS
# Lawns with trees on the photo that OSM does not map as green (north of the ring).
LAWNS = [ring(box(-101.5, -95.5, -83, -70)), ring(box(-72, -95.5, -43, -67))]
_kerb = lambda g: g.exterior.buffer(.14).intersection(g).intersection(box(-118.4, -76, -110, -41))
_bump = [box(-124.4, -64.6 + i * .5, -124.05, -64.35 + i * .5) for i in range(21)]          # speed hump before the gate
DECOR = [{"color": "#b5604f", "triangles": tri(unary_union([_kerb(GATE_N), _kerb(GATE_S)]))}, {"color": "#d8b64a", "triangles": tri(unary_union(_bump))},
         {"color": "#cfc7b2", "triangles": tri(disc(R_IN).difference(disc(R_WALL - .1)))},
         {"color": "#c39a8d", "triangles": tri(unary_union([box(-82.3, -38.9, -72.95, -36.6), box(-82.3, -80.2, -72.95, -77.8), box(-59.3, -64.4, -57.6, -52.7), box(1.2, -107, 3.7, -64.4), box(1.2, -59.9, 3.7, 2.4)]).difference(_road))}]


def _marks():
    m = []; a = lambda u0, v0, u1, v1: m.append([grid(u0, v0), grid(u1, v1)])
    a(-110.95, -147, -110.95, -83)
    for i in range(23): a(-111, -147 + i * 2.9, -115.2, -145.6 + i * 2.9)          # angled bays, west road
    a(-106.1, -151, -106.1, -80)
    for i in range(13): a(-106.1, -151 + i * 5.9, -104.2, -151 + i * 5.9)
    a(-112.9, 14, -112.9, 39.5)
    for i in range(10): a(-117.3, 14 + i * 2.8, -112.9, 14 + i * 2.8)
    for v0, n in ((-143, 6), (-94, 8), (-44, 7)):                                  # east road
        a(7.4, v0, 7.4, v0 + n * 5.8); [a(7.4, v0 + i * 5.8, 9.9, v0 + i * 5.8) for i in range(n + 1)]
    a(-83, 8, -44, 8); [a(-83 + i * 6.5, 8, -83 + i * 6.5, 9.9) for i in range(7)]
    a(-124, -58.35, -112, -58.35); a(-124, -58.65, -112, -58.65)                    # double line in the entrance
    return m


MARKS = _marks()

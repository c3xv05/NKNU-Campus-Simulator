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

# All OSM campus roads, paths and steps replaced by orthophoto-measured geometry below (2026-12-25 roundabout + 2026-12-31 outer roads & dorms).
OSM_REPLACED = {179173576, 179173669, 782085376, 179173715, 179172973, 179221563, 179221689, 179222610, 179222660, 179222683, 179222686, 423628041, 423628042,
                1577438122, 1577438123, 1577438124, 1577438125,
                179171453, 179172673, 179172719, 179173062, 179173175, 179173183, 179173200, 179173315, 179173401, 179173496, 179173563,
                179221839, 179221843, 179221881, 179221889, 179222469, 179222558, 440504462, 1577438120, 1577438121}


def osm_line(i, pts):
    """Fallback passthrough for any non-replaced OSM way."""
    return pts


# Campus boundary (excluding attached high school OSM 179137001), aligned to NLSC 2024 orthophoto perimeter walls.
BOUNDARY = turn(Polygon([(-131.0, -215.5), (183.5, -215.5), (186.0, 103.0), (111.0, 103.0), (111.0, 186.0), (24.0, 186.0), (24.0, 242.5), (-131.5, 242.5)]))
SCHOOL = turn(Polygon([(33.0, -99.0), (128.0, -99.0), (128.0, -105.0), (186.0, -105.0), (186.0, 22.0), (33.0, 22.0)]))

_road = unary_union([
    # Central roundabout, main entrance, west/east/south campus core roads (2026-12-25)
    line(7, (-107.5, -163), (-107.5, -50)), line(8, (-108, -50), (-108, 2)), line(8, (-108, 2), (-109, 6), (-109, 40.5)),
    box(-115.5, -147, -110.9, -83), box(-117.4, 13, -112.9, 39),
    line(5.6, (-107, 7.2), (6.9, 7.2)), line(6.4, (6.9, -163), (6.9, 27)),
    line(6.2, (6.9, 26.5), (8.5, 31), (13, 33.6), (27, 34), (40.2, 31.6), (46, 29)),
    box(-131, -65.3, -92, -50.6), disc(R_OUT),
    # North dorm road (8 m with parking bays per PR #339) & northeast loop (研究大樓/逸清樓/綜合大樓)
    line(8, (-107.5, -162.7), (-14, -162.7)), line(5.6, (-16, -162.7), (-8, -162.2), (-1, -160.6), (6.9, -157.2)),
    line(5.6, (6.9, -160), (42, -160)), line(4.0, (40, -163.5), (98, -163.5)), line(4.0, (40, -157.0), (98, -157.0)),
    line(4.5, (42, -163.5), (42, -157.0)), line(4.5, (96, -163.5), (96, -157.0)), line(5.6, (96, -160), (115, -160)),
    line(5.0, (115, -160), (119.5, -166), (119.5, -195)),
    line(5.4, (115, -160), (124, -146), (124.5, -102.4)),
    line(5.0, (6.9, -102.4), (124.5, -102.4)),
    # South-west road (活動中心/藝術大樓 east side) & south dormitory lane
    line(6.0, (-109, 40), (-68, 40)),
    line(4.5, (-68, 40), (-67.2, 128), (-68.5, 134), (-68.5, 215)),
    line(4.4, (-126, 215), (15, 215)),
    # Gym C-shaped ring road (north, west, south; east side is pedestrian walkway)
    line(5.5, (46, 29), (117, 29)), line(6.5, (46, 29), (46, 91)), line(5.5, (33, 91), (119, 91)),
])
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
_walks = unary_union([
    disc(R_OUT + 1.7), box(-82.3, -40, -72.95, 4.5), box(-82.3, -126.5, -72.95, -77),
    box(-60, -65.35, -20, -52.85), box(-21, -64.3, 3.8, -60), box(1.2, -107, 3.8, 4.5),
    box(-104, 2.5, 1.3, 4.5), box(-104.2, -150, -102.5, -65), box(-104.2, -50, -102.5, 4.5),
    # Dorms (涵泳樓 forecourt from 蘭苑 side per PR #339), substation/water tank, 逸清樓 entries, track/gym/east dorms & pool
    box(-84.6, -169.8, -53.2, -165.9), box(-56.9, -171.6, -53.2, -165.9), box(-53.4, -171., -23.4, -169.4),
    box(2.2, -195.0, 4.8, -160.0),
    box(76.2, -157.0, 79.2, -141.5), box(76.2, -110.0, 79.2, -102.4),
    box(-68.0, 32.5, 10.0, 35.2),
    box(119.2, 29.0, 122.0, 91.0),
    box(82.5, 91.0, 86.0, 122.5), box(82.5, 120.5, 90.5, 124.5),
    box(33.5, 91.0, 36.5, 185.0), box(33.5, 182.0, 95.0, 185.0),
]).difference(disc(R_IN))
_walks = unary_union([_walks, GATE_N.difference(box(-117.5, -83, -110, -74.6)), GATE_S.difference(box(-119, -41.9, -110, -40))])
PATHS = turn(_walks.difference(unary_union(list(_beds.values()))).difference(_road))

# Track (400 m oval) and sports courts / swimming pool, measured on NLSC 2024 orthophoto.
_track_axis = LineString([(-17.5, 83.0), (-17.5, 165.0)])
TRACK_OUTER = turn(_track_axis.buffer(47.0, quad_segs=24))
TRACK_INNER = turn(_track_axis.buffer(36.5, quad_segs=24))
COURTS = [
    {"osm": 179222458, "name": "足球場", "sport": "soccer", "ring": ring(box(-51.5, 75.0, 16.5, 173.0))},
    {"osm": 179222456, "name": "跳遠/三級跳", "sport": "athletics", "ring": ring(box(-42.0, 61.0, 8.0, 67.0))},
    {"osm": 179222457, "name": "擲部", "sport": "athletics", "ring": ring(box(5.0, 177.0, 14.0, 186.0))},
    {"osm": 179163710, "name": "swimming_pool", "sport": "swimming", "ring": ring(box(43.0, 121.0, 73.0, 179.0))},
    {"osm": 179163375, "name": "籃排球場", "sport": "basketball", "ring": ring(box(122.0, 27.0, 144.5, 62.5))},
    {"osm": 179163377, "name": "籃排球場", "sport": "volleyball", "ring": ring(box(122.0, 64.5, 144.5, 99.5))},
    {"osm": 179163370, "name": "網球場-硬地", "sport": "tennis", "ring": ring(box(151.5, 24.5, 166.5, 60.5))},
    {"osm": 179163380, "name": "網球場-硬地", "sport": "tennis", "ring": ring(box(167.5, 24.5, 182.5, 60.5))},
    {"osm": 179163368, "name": "網球場-草地", "sport": "tennis", "ring": ring(box(151.5, 62.5, 166.5, 98.5))},
    {"osm": 589592831, "name": "網球場-草地", "sport": "tennis", "ring": ring(box(167.5, 62.5, 182.5, 98.5))},
]

# Things that stand on the ground and stop people and vehicles: the island's ring wall and the beds in the walks.
# Arrival spots of the travel list: in front of the passages, clear of the beds.
ARRIVALS = {"179221556": grid(-45.6, -58.2), "179221553": grid(-77.6, -81.6), "179221555": grid(-78, -35.6),
            "179221838": grid(-95.3, 43),       # 活動中心: at the foot of the steps before the main (north) doors, facing them
            "179221837": grid(-59.2, 35.45), "179221841": grid(-62.6, 8.66)}   # 綜合館: before its south door (特教大樓) and its north door (愛閱館)
ARRIVAL_HEADINGS = {"179221838": -2.7925, "179221837": .3491, "179221841": -2.7925}   # player yaw; 0 looks along -z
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
    for i in range(22): a(-111, -147 + i * 2.9, -115.2, -145.6 + i * 2.9)          # angled bays, west road
    a(-106.1, -151, -106.1, -80)
    for i in range(13): a(-106.1, -151 + i * 5.9, -104.2, -151 + i * 5.9)
    a(-112.9, 14, -112.9, 38.5)
    for i in range(9): a(-117.3, 14 + i * 2.8, -112.9, 14 + i * 2.8)
    for v0, n in ((-143, 6), (-94, 8), (-44, 7)):                                  # east road
        a(7.4, v0, 7.4, v0 + n * 5.8); [a(7.4, v0 + i * 5.8, 9.9, v0 + i * 5.8) for i in range(n + 1)]
    a(-83, 8, -44, 8); [a(-83 + i * 6.5, 8, -83 + i * 6.5, 9.9) for i in range(7)]
    a(-124, -58.35, -112, -58.35); a(-124, -58.65, -112, -58.65)                    # double line in the entrance
    return m


MARKS = _marks()

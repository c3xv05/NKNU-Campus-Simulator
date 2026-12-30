#!/usr/bin/env python3
"""Build a drive-route scene file from an OSRM route (routes/source/<id>-osrm.json).

Output routes/<id>/route.json: a smoothed centre line resampled every STEP metres in a
local frame (x east, z south, metres, origin = route start), with per-sample road kind
(urban / ramp / freeway), lanes per direction, speed limit, roadside environment, road
name, and a list of signs.  Lanes, limits, widths and environments are MODEL
APPROXIMATIONS keyed by road name (see routes/README.md); OSRM only gives the line.

Usage: python scripts/build-drive-route.py highway
"""
import base64, json
import re, math, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import drive_city_line as city  # noqa: E402
import drive_gate_link as gate_link  # noqa: E402
STEP = 4.0  # metres between output samples

# Road-name rules (model approximations, not surveyed): kind, lanes per direction, km/h.
RULES = {
    'highway': [
        ('', 'urban', 1, 30),            # campus access road (unnamed depart step)
        ('深中路', 'urban', 2, 60), ('深興路', 'urban', 2, 60), ('大仁路', 'urban', 2, 60),
        ('橫山路', 'urban', 2, 60), ('嘉保路', 'urban', 2, 50),
        ('燕巢交流道', 'ramp', 1, 50),
        ('高雄支線', 'freeway', 2, 100),
        ('鼎金系統交流道', 'ramp', 2, 60),
        ('中山高速公路', 'freeway', 3, 100),
        ('高雄交流道', 'ramp', 2, 50),
        ('中正一路', 'urban', 3, 50), ('五福一路', 'urban', 2, 50), ('輔仁路', 'urban', 1, 40),
        ('四維一路', 'urban', 1, 50), ('四維二路', 'urban', 1, 50), ('和平一路', 'urban', 2, 50),
        ('和平校區入口', 'urban', 1, 20),
    ],
    'highway-north': [
        ('', 'urban', 1, 20),            # campus access road (Heping entrance / Yanchao gate)
        ('和平一路', 'urban', 2, 50), ('五福一路', 'urban', 2, 50), ('四維二路', 'urban', 1, 50), ('四維一路', 'urban', 1, 50),
        ('輔仁路', 'urban', 1, 40), ('中正一路', 'urban', 3, 50),
        ('高雄交流道', 'ramp', 2, 40),
        ('中山高速公路', 'freeway', 3, 100),
        ('鼎金系統交流道', 'ramp', 2, 60),
        ('高雄支線', 'freeway', 2, 100),
        ('燕巢交流道', 'ramp', 1, 40),
        ('嘉保路', 'urban', 2, 50),
        ('橫山路', 'urban', 2, 60), ('大仁路', 'urban', 2, 60), ('深興路', 'urban', 2, 60), ('深中路', 'urban', 2, 60),
        ('燕巢校區入口', 'urban', 1, 30),
    ],
    # 平面道路 (user 2026-12-04: 民族路). Cars and scooters; no freeway. Lanes per direction are
    # model approximations (OSM lanes where tagged); the planted median width is in MEDIAN below.
    'surface': [
        ('', 'urban', 1, 30),
        ('深中路', 'urban', 2, 60), ('深興路', 'urban', 2, 60), ('大仁路', 'urban', 2, 60),
        ('橫山路', 'urban', 2, 60), ('鳳東路', 'urban', 2, 50), ('鳳旗路', 'urban', 2, 50),
        ('旗楠路', 'urban', 2, 60), ('檨仔橋', 'urban', 2, 60),
        # 土庫一路 / 建國一路: 2 lanes each way read from the NLSC 2024 orthophoto (2026-12-10, model
        # reading at two points each; OSM has no lanes tag there except a short 建國一路 stretch = 2).
        ('土庫一路', 'urban', 2, 50), ('德民新橋', 'urban', 2, 50), ('德民路', 'urban', 2, 50),
        ('高楠公路', 'urban', 3, 60), ('民族一路', 'urban', 3, 50), ('建國一路', 'urban', 2, 50),
        ('和平一路', 'urban', 2, 50), ('和平校區入口', 'urban', 1, 20),
    ],
    # 平面道路「國10下」 (user 2026-12-10): 台22 to 鳳山厝, then 鳳澄路 and the one-way frontage roads
    # on both sides of the 國10 viaduct (和平路 / 澄觀路, OSM lanes where tagged, else 2), 大中一路
    # and 民族一路 as the other surface route. Lanes per direction are model approximations.
    'surface-n10': [
        ('', 'urban', 1, 30),
        ('深中路', 'urban', 2, 60), ('深興路', 'urban', 2, 60), ('大仁路', 'urban', 2, 60),
        ('橫山路', 'urban', 2, 60), ('鳳東路', 'urban', 2, 50), ('鳳澄路', 'urban', 2, 50),
        ('和平路一段', 'urban', 2, 50), ('和平路二段', 'urban', 2, 60),
        ('澄觀路二段', 'urban', 2, 50), ('澄觀路一段', 'urban', 2, 50), ('澄觀路', 'urban', 2, 50),
        ('大中一路', 'urban', 2, 50),
        ('民族一路', 'urban', 3, 50), ('建國一路', 'urban', 2, 50),
        ('和平一路', 'urban', 2, 50), ('和平校區入口', 'urban', 1, 20),
    ],
}
# 國10下 at 仁武 (user 2026-12-22): each direction has its own kerb and lane count. Three lanes: the
# inner car lane (禁行機車), the middle lane (mixed) and the outer 機慢車道. At a 國10 ramp the inner of the
# three IS the ramp's lane (user follow-up; the NLSC 2024 orthophoto shows the same): it runs on up the
# entrance, or comes down from the exit; two lanes pass beside the ramp and the inner lane opens again
# behind it. More than three only at the 仁雄路 / 水管路 junctions, where the photo shows more.
# (route s, metres from the route line to the OUTER lane edge, lanes); lanes are counted from that
# edge, so the inner lane opens and closes on the inner side. Read from the orthophoto unrolled along
# the route; moved outward beside the climbing ramps so that no ramp stands on the lanes (model).
# Whether the inner lane runs on where the 國10 deck hides the road was confirmed by the user, not seen in the photo.
# None = the general outer edge there (OSM lines; between two None entries it is followed all the way).
# 6.7-11.0 km and 13.1-16.4 km (user 2026-12-22, "the other stretches too"): the photo shows the same
# inner + middle + slow lane each way and no ramps; the third lane is taken from the island. `ramp`: the innermost lane serves a 國10 ramp (s0 -> s1 in
# travel order; enter = towards the freeway, exit = coming off it).
CARRIAGEWAYS = {'surface-n10': {
    'own': [(6656, None, 2), (6716, None, 3), (11028, None, 3), (11100, 26.6, 3), (11190, 28.6, 3), (11212, 28.8, 3), (11254, 28.9, 2), (11440, 28.8, 2),
            (11478, 28.7, 3), (11600, 28.2, 3), (11680, 27.2, 3), (11730, 24.9, 4), (11800, 20.7, 4), (11868, 16.6, 4),
            (11904, 15.2, 3), (11990, 14.8, 3), (12092, 15.4, 3), (12128, 16.2, 3), (12200, 17.6, 3), (12250, 19.9, 3),
            (12300, 22.5, 3), (12350, 25.3, 3), (12400, 28.0, 3), (12450, 30.6, 3), (12494, 33.5, 3), (12537, 36.4, 2),
            (12560, 37.2, 2), (12610, 36.6, 2), (12690, 35.6, 2), (12735, 33.2, 2), (12780, 31.4, 3), (12850, 29.8, 3),
            (12984, 27.1, 3), (13020, 26.0, 3), (13084, None, 3), (16428, None, 3), (16488, None, 2)],
    'opp': [(6656, None, 2), (6716, None, 3), (11028, None, 3), (11100, 26.2, 3), (11200, 29.0, 3), (11295, 31.6, 3), (11340, 31.4, 2), (11445, 30.7, 2),
            (11488, 30.4, 3), (11600, 31.2, 3), (11700, 34.0, 3), (11770, 37.0, 3), (11810, 38.6, 4), (11860, 40.0, 4),
            (11912, 43.6, 5), (12050, 43.2, 5), (12130, 42.0, 5), (12200, 39.3, 5), (12250, 36.5, 5), (12300, 33.5, 5),
            (12370, 32.0, 5), (12405, 31.8, 3.7), (12435, 31.7, 3), (12470, 31.4, 2), (12500, 30.8, 2), (12700, 30.4, 2),
            (12745, 30.2, 3), (12900, 29.4, 3), (13000, 26.8, 3), (13084, None, 3), (16428, None, 3), (16488, None, 2)],
    'ramp': [{'dir': 1, 'way': 155021905, 'kind': 'exit', 's0': 11480, 's1': 11680},
             {'dir': 1, 'way': 155021906, 'kind': 'enter', 's0': 12140, 's1': 12496},
             {'dir': -1, 'way': 155021904, 'kind': 'exit', 's0': 12360, 's1': 12270},
             {'dir': -1, 'way': 155021908, 'kind': 'enter', 's0': 11770, 's1': 11492}],
}}
CARRIAGEWAY_SMOOTH = 5   # samples each side, twice (the lane edges run in curves, not corners)
# OSRM step names that only describe a few metres of a side lane are folded into the main road.
NAME_ALIAS = {'surface': {'高楠公路1003巷': '高楠公路'}}
# Planted median island (m) on divided arterials (MODEL APPROXIMATION, not surveyed).
MEDIAN = {'surface': {'高楠公路': 2.0, '民族一路': 2.4},
          'surface-n10': {'民族一路': 2.4}}
# Medians measured from OSM (user 2026-12-10, 平面道路「國10下」): on these names each direction is
# its own one-way OSM way and the two carriageways run on either side of the 國10 viaduct piers
# (median 20-45 m). Per sample, the opposite-direction way of the same name (routes/source/<id>-side-ways.json)
# at centre distance D gives median = D - 0.7 - lanes * 3.3 (our lanes mirrored), median-filtered over
# +-MEDIAN_OSM_WINDOW m and written as samples.island. Where none is found the name's MEDIAN value is kept.
MEDIAN_OSM = {'surface-n10': ('和平路一段', '和平路二段', '澄觀路二段', '澄觀路一段', '澄觀路', '大中一路')}
MEDIAN_OSM_RANGE = (4.0, 70.0)
MEDIAN_OSM_WINDOW = 40
MEDIAN_OSM_MIN = 1.2
MEDIAN_OSM_END = 60.0
MEDIAN_OSM_RATE = 0.1   # max change of the median per metre (pull-down envelope: no swerving carriageways)
# Roadside environment by latitude (rural north of the first value, urban south of the second).
ENV_LAT = {'highway': (22.745, 22.690), 'highway-north': (22.745, 22.690), 'surface': (22.755, 22.728),
           'surface-n10': (22.755, 22.700)}
# Model-display labels for refs.
REF_LABEL = {'10': '國道10號', '1': '國道1號', '22': '台22線'}
REF_LABEL_ROUTE = {'surface': {'1': '台1線', '1戊': '台1戊線', '22': '台22線', '22; 186': '台22線'},
                   'surface-n10': {'1': '台1線', '1戊': '台1戊線', '22': '台22線', '22; 186': '台22線', '高46-1': '高46-1'}}
# Gantry texts before each exit / system interchange (model text, simplified).
EXIT_SIGNS = {
    'highway': [
        # (step name where the exit ramp starts, lines on the sign)
        ('鼎金系統交流道', ['鼎金系統', '國道1號 南下 高雄']),
        ('高雄交流道', ['高雄', '中正一路 出口']),
    ],
    'highway-north': [
        ('鼎金系統交流道', ['鼎金系統', '國道10號 東向 燕巢']),
        ('燕巢交流道', ['燕巢', '台22線 出口']),
    ],
}
# Reverse-direction gantry/exit texts (for turning back mid-trip).
NORTH_EXIT_SIGNS = {
    'highway': [
        ('鼎金系統交流道', ['鼎金系統', '國道10號 東向 燕巢']),
        ('燕巢交流道', ['燕巢', '台22線 出口']),
    ],
    'highway-north': [
        ('鼎金系統交流道', ['鼎金系統', '國道1號 南下 高雄']),
        ('高雄交流道', ['高雄', '中正一路 出口']),
    ],
}
ARRIVAL_NAME = {'highway': '和平校區入口', 'surface': '和平校區入口', 'surface-n10': '和平校區入口', 'highway-north': '燕巢校區入口'}
DEPART_NAME = {'highway': '校區聯絡道', 'surface': '校區聯絡道', 'surface-n10': '校區聯絡道', 'highway-north': '和平校區入口'}
# Vertical profile (MODEL APPROXIMATION, not surveyed): freeway mainlines on viaducts, the
# system interchange ramp flies over at a higher level, surface bridges arch modestly, ramps climb at <= GRADE.
ELEVATION = {
    'highway': {'高雄支線': 6.0, '中山高速公路': 8.0},
    'highway-north': {'中山高速公路': 8.0, '高雄支線': 6.0},
}
ELEVATION_PEAK = {
    'surface': {'德民新橋': 4.5, '檨仔橋': 3.2},
}
GRADE = 0.045
# 鼎金系統交流道 (user 2026-12-21: the ramp from 國10 was drawn twice): the route's own ramp no
# longer flies over at a model 16 m; it takes the road heights of the OSM interchange strips it
# runs on (routes/interchanges.json, scripts/build-drive-interchanges.py), so the network draws one
# ramp. A route sample takes the nearest strip within STRIP_RANGE m running the same way; gaps
# between matched samples are interpolated and the ends fade over STRIP_FADE m to the route's own
# profile. Rebuild: build-drive-route.py highway highway-north, then build-drive-interchanges.py,
# then both again until the heights stop changing (scripts/build-drive-route.py prints the change).
STRIP_RAMPS = {'highway': {'鼎金系統交流道'}, 'highway-north': {'鼎金系統交流道'}}
STRIP_RANGE = 4.0
STRIP_FADE = 40.0
STRIP_SMOOTH = 8.0    # m each side, moving average over the matched heights
STRIP_MAINLINE = 1.5   # m: a mainline strip counts this much farther than a ramp strip
# Freeway viaducts follow OSM (user 2026-12-10): a freeway sample is drawn on its viaduct level
# only where most of the tagged OSM length within VIADUCT_WINDOW m (each side) is bridge=*.
# 國10 is tagged as bridges throughout; 國1 between 鼎金 and 高雄交流道 is untagged roadway with
# 40-60 m bridges every ~400 m (over cross streets, which the model does not draw), so it sits on
# the ground. Stretches with no tagged way nearby keep the ELEVATION level.
VIADUCT_WINDOW = 300.0
VIADUCT_SHARE = 0.5
# Urban overpasses from OSM (user 2026-12-10): an urban stretch tagged bridge=* with layer >= 1 for
# at least OVERPASS_MIN m (e.g. 高楠公路 over the 縱貫線 railway and 後勁溪 at 楠梓, 528 m) rises to
# OVERPASS_HEIGHT (MODEL APPROXIMATION of a rail overpass deck) with its ramps inside the tagged
# span. Shorter / layer-less bridges (river crossings) stay level; ELEVATION_PEAK names keep their
# own height. A junction on a raised span is an error (signals must stay on the ground).
OVERPASS_MIN = 300.0
OVERPASS_HEIGHT = 7.0   # per OSM layer (as build-drive-interchanges.py LAYER_CLEARANCE)
# The lookup runs from our own carriageway (beside a planted island the line is up to ~35 m away).
# 大中一路 westbound at 鼎金 (user 2026-12-21: the surface road there was wrong) is a layer-2 bridge
# (OSM 25303538/25303530/882216257, 717 m) over 國1 and the interchange ramps: 14 m. Its rise may
# start OVERPASS_APPROACH m (before, after) outside the tagged span where no junction is near (the
# short ground way before the bridge); the far end (a junction 170 m on) comes down inside the span.
OVERPASS_APPROACH = {'surface-n10': (100.0, 0.0)}
# One-way stretches of a surface route (user 2026-12-21): where the other direction's real road
# leaves ours (大中一路 eastbound swings up to ~230 m south over its own bridge and embankment, OSM
# 184383568/25303535/1539057700/1092322827), the route draws only our carriageway there; the other
# direction drives a bypass strip along its OSM ways (scripts/build-drive-interchanges.py BYPASSES,
# drive-network.js). (s0, s1) in route metres; the bypass leaves / rejoins the opposite lanes
# outside them.
ONEWAY_SPANS = {'surface-n10': [(16500.0, 17380.0)]}
# The bypass strips: OSM ways in travel order; the strip starts on the opposite lanes at route
# metre `enter` and ends on them at `leave` (outside the one-way span), OSM nodes between.
BYPASSES = {'surface-n10': [
    {'id': 'dazhong-east', 'name': '大中一路', 'lanes': 2, 'enter': 17490.0, 'leave': 16340.0,
     'ways': [184383568, 25303535, 1539057700, 1092322827, 25303523]},
]}
# 機車專用道 at the 高楠公路 overpass (user 2026-12-10): scooters leave the main deck. Southbound
# (dir 1) they ride the parallel scooter-only bridge (OSM 25724904, bridge layer 1, at the same deck
# level), northbound (dir -1) the ground-level lane beside the overpass (OSM 23787576/7, 313225089).
# The OSM ways (routes/source/scooter-paths-osm.json, scripts/fetch-drive-scooter-paths.py) give
# the lateral offset u(s) where they run parallel, within SCOOTER_MAX_U of the route line; beyond that span
# (where the real lane bends away under ramps) the offset is held constant until the main road is
# back on the ground (MODEL APPROXIMATION), and `blend` (north end, south end) m transitions lead
# from / back to the outermost lane. The path keeps SCOOTER_CLEAR m between its inner edge and our road edge.
SCOOTER_PATHS = {
    'surface': [
        {'dir': 1, 'deck': True, 'name': '機車專用道（往高雄市區、楠梓方向）',
         'ways': [799123656, 25724904, 25724915], 'span': (11960.0, 12740.0), 'blend': (36.0, 60.0)},
        {'dir': -1, 'deck': False, 'name': '機車專用道（往橋頭／後勁方向）',
         'ways': [23787576, 23787577, 313225089], 'span': (11940.0, 12680.0), 'blend': (36.0, 60.0)},
    ],
}
# 快慢車道分隔 (user 2026-12-10): on FRONTAGE_NAMES each direction is mapped in OSM as two
# parallel one-way ways of the same name, the fast road (快車道, 2-3 lanes, often motorcycle=no)
# and the slow road (慢車道, 1-2 lanes) beyond a planted separator island. OSRM follows one of
# them; the other comes from routes/source/surface-side-ways.json (scripts/fetch-drive-side-ways.py).
# Where a same-direction way of the same name runs parallel within FRONTAGE_RANGE m, the cross
# section becomes fast lanes + separator + slow lanes (samples.fast / samples.sep): fast lanes =
# that road's OSM lanes (else FRONTAGE_FAST), slow lanes = its OSM lanes (else FRONTAGE_SLOW), and
# the separator = centre distance minus half of both roads (clamped). The line is aligned so that
# the road OSRM follows sits on its OSM way. The other direction mirrors ours (MODEL APPROXIMATION).
FRONTAGE_NAMES = {'surface': ('高楠公路', '民族一路'), 'surface-n10': ('民族一路',)}
FRONTAGE_RANGE = (3.0, 18.0)
FRONTAGE_FAST = 2
FRONTAGE_SLOW = 1
FRONTAGE_SEP = (1.2, 6.0)
FRONTAGE_MIN_RUN = 150.0
# 國10 viaduct overhead (user 2026-12-10, 平面道路「國10下」): the OSM 國道10號 carriageways near the
# route (routes/source/<id>-viaduct.json) are drawn as elevated decks in the route frame, resampled
# every OVERHEAD_STEP m and kept within OVERHEAD_RANGE m of the line. Deck height above the ground
# and width are MODEL APPROXIMATIONS (OSM gives the line, lanes and bridge tags only). A pier every
# PIER_EVERY points, left out where it would stand on our road (|u| < road edge + 1 m) or in a junction.
OVERHEAD_STEP = 4.0
OVERHEAD_RANGE = 220.0
OVERHEAD_HEIGHT = 9.0
OVERHEAD_LANE_W = 3.5
OVERHEAD_SHOULDER = 2.0
SCOOTER_WIDTH = 3.0
SCOOTER_MAX_U = 16.5
SCOOTER_CLEAR = 1.2
GHOST_LENGTH = 700.0   # mainline drawn beyond our diverge / before our merge
GORE = 300.0           # ramp distance near a diverge / merge without the inner guardrail
SIGNAL_SPACING = 120.0
# Real speed limits (user 2026-12-04: 校外速限比照現實): OSM maxspeed tags of the ways the route
# follows (routes/source/<id>-osm-maxspeed.json). Untagged roads use the legal default for roads
# without a limit sign (道路交通安全規則 §93: 50 km/h); untagged freeway ramps use a model value.
LEGAL_DEFAULT = 50
UNTAGGED_RAMP = {'鼎金系統交流道': 60}
UNTAGGED_RAMP_DEFAULT = 40
# Campus frames joined at the route ends (user 2026-12-04: drive straight out of / into the
# campus gates). campus = route + offset near that end (both are local east/south planes).
CAMPUS_FRAMES = {
    'highway': {'yanchao': ('start', [120.407, 22.7865]), 'heping': ('end', [120.3213, 22.6255])},
    'highway-north': {'heping': ('start', [120.3213, 22.6255]), 'yanchao': ('end', [120.407, 22.7865])},
    'surface': {'yanchao': ('start', [120.407, 22.7865]), 'heping': ('end', [120.3213, 22.6255])},
    'surface-n10': {'yanchao': ('start', [120.407, 22.7865]), 'heping': ('end', [120.3213, 22.6255])},
}
ROUTE_TITLE = {
    'highway': '國道路線：燕巢 → 國10 → 國1 → 和平',
    'highway-north': '國道北上：和平 → 國1 → 國10 → 燕巢',
    'surface': '平面道路（德民新橋）：燕巢 → 台22 → 高楠公路 → 民族一路 → 和平',
    'surface-n10': '平面道路（國10下）：燕巢 → 台22 → 和平路／澄觀路（國10下）→ 大中一路 → 民族一路 → 和平',
}

R = 6371008.8
# Common frame of every drive route and ramp (user 2026-12-11: highway and surface roads on one
# map): local tangent plane at the Yanchao gate, x east, z south, metres.
FRAME_ORIGIN = (120.40432, 22.78178)
ROAD_VCURVE = 30.0   # m, Gaussian vertical curve of every road's ground along it (model)
ROAD_MAX_GRADE = 0.12
_TERRAIN = None


def terrain_height(x, z):
    """Ground height (m) from routes/terrain.json, Catmull-Rom bicubic like drive-terrain.js."""
    global _TERRAIN
    if _TERRAIN is None:
        d = json.loads((ROOT / 'routes/terrain.json').read_text())
        nx, nz = d['nx'], d['nz']
        grid, filled = [[0.0] * nx for _ in range(nz)], [False] * nz
        for r, (a, b64) in enumerate(d['rows']):
            if not b64:
                continue
            raw = base64.b64decode(b64)
            vals = [int.from_bytes(raw[2 * i:2 * i + 2], 'little', signed=True) / 100 for i in range(len(raw) // 2)]
            if not vals:
                continue
            filled[r] = True
            grid[r] = [vals[max(0, min(len(vals) - 1, c - a))] for c in range(nx)]
        for r in range(nz):
            if filled[r]:
                continue
            k = 1
            while not (r - k >= 0 and filled[r - k]) and not (r + k < nz and filled[r + k]) and k < nz:
                k += 1
            src = r - k if r - k >= 0 and filled[r - k] else r + k
            if 0 <= src < nz:
                grid[r] = list(grid[src])
        _TERRAIN = (d, grid)
    d, grid = _TERRAIN
    nx, nz, cell = d['nx'], d['nz'], d['cell']
    gx, gz = (x - d['x0']) / cell, (z - d['z0']) / cell
    c, r = math.floor(gx), math.floor(gz)
    def w(t):
        return [((-0.5 * t + 1) * t - 0.5) * t, (1.5 * t - 2.5) * t * t + 1, ((-1.5 * t + 2) * t + 0.5) * t, (0.5 * t - 0.5) * t * t]
    wx, wz = w(gx - c), w(gz - r)
    h = 0.0
    for j in range(4):
        row = grid[max(0, min(nz - 1, r - 1 + j))]
        h += wz[j] * sum(wx[i] * row[max(0, min(nx - 1, c - 1 + i))] for i in range(4))
    for p in d.get('pads', []):   # level grounds, as drive-terrain.js flatten()
        t = max(0.0, _outside(p['poly'], x, z) - p['margin']) / p['blend']
        if t < 1.0:
            h = p['y'] + (h - p['y']) * t * t * (3 - 2 * t)
    return h


def _outside(poly, x, z):
    best, inside = math.inf, False
    for (ax, az), (bx, bz) in zip(poly[-1:] + poly[:-1], poly):
        dx, dz = bx - ax, bz - az
        if (az > z) != (bz > z) and x < ax + (z - az) / dz * dx:
            inside = not inside
        f = max(0.0, min(1.0, ((x - ax) * dx + (z - az) * dz) / ((dx * dx + dz * dz) or 1.0)))
        best = min(best, math.hypot(x - ax - dx * f, z - az - dz * f))
    return 0.0 if inside else best

# Landmarks along the routes (user 2026-12-05): named OSM features from
# routes/source/landmarks-osm.json (scripts/fetch-drive-landmarks.py) within LANDMARK_RANGE m of
# the route line. Footprints and positions are OSM; heights default per kind (MODEL APPROXIMATION
# where building:levels is missing); the models drawn for them are generic per kind.
LANDMARK_RANGE = 260.0
LANDMARK_EXCLUDE = {'中庭', '圖書館', 'Butterfly garden', '高雄市市有綠化閒置土地'}
LANDMARK_LEVELS = {'hospital': 8, 'mall': 6, 'library': 4, 'tower': 15, 'attraction': 2, 'police': 3, 'fire': 3, 'civic': 6, 'school': 4, 'university': 6, 'sports': 2}


def project(lon, lat, lon0, lat0):
    x = math.radians(lon - lon0) * R * math.cos(math.radians(lat0))
    z = -math.radians(lat - lat0) * R
    return x, z


def real_limits(route_id, out, out_attr, lon0, lat0):
    path = ROOT / f'routes/source/{route_id}-osm-maxspeed.json'
    if not path.exists():
        return None, None
    src = json.loads(path.read_text())
    pts = [project(lon, lat, lon0, lat0) for lon, lat in src['coordinates']]
    seg_limit, seg_osm = [None] * (len(pts) - 1), [0] * (len(pts) - 1)
    prev = None
    for run in src['runs']:
        val, osm = None, 0
        ms = run.get('maxspeed')
        if ms and ms.split()[0].isdigit():
            val, osm = int(ms.split()[0]), 1
        elif run.get('way') is None:
            val = prev            # node not looked up: continue the previous way's value
        elif run.get('highway') == 'motorway_link':
            val = UNTAGGED_RAMP.get(run.get('name'), UNTAGGED_RAMP_DEFAULT)
        else:
            val = LEGAL_DEFAULT
        val = val or LEGAL_DEFAULT
        for k in range(run['from'], run['to']):
            seg_limit[k], seg_osm[k] = val, osm
        prev = val
    limits, osm_flags, cur = [], [], 0
    for (x, z) in out:
        best, bk = 1e18, cur
        for k in range(max(0, cur - 3), min(len(seg_limit), cur + 40)):
            (ax, az), (bx, bz) = pts[k], pts[k + 1]
            dx, dz = bx - ax, bz - az
            L = dx * dx + dz * dz or 1.0
            f = max(0.0, min(1.0, ((x - ax) * dx + (z - az) * dz) / L))
            d = (ax + dx * f - x) ** 2 + (az + dz * f - z) ** 2
            if d < best:
                best, bk = d, k
        cur = bk
        limits.append(seg_limit[bk]); osm_flags.append(seg_osm[bk])
    # a limit that changes for less than 150 m (tagging seams) keeps the previous value
    i, n = 0, len(limits)
    while i < n:
        j = i
        while j < n and limits[j] == limits[i]:
            j += 1
        if i > 0 and j < n and (j - i) * STEP < 150:
            for k in range(i, j):
                limits[k] = limits[i - 1]
        i = j
    return limits, osm_flags


# Carriageway alignment (user 2026-12-09: route accuracy). OSM maps dual carriageways as two
# one-way ways and OSRM follows the one we drive on, so its line is the centre of OUR carriageway.
# drive-world.js draws a two-way road centred on the route line with our lanes on the right
# (u = ownA .. ownA + lanes * laneW), so on one-way OSM roads the line is moved left by the
# distance to the centre of our lanes; the real lanes then sit on the OSM line. Roads tagged
# two-way (a single OSM way, e.g. 四維一路) keep the line on the road centre. Ramps are drawn
# centred and stay put. Lane widths / ownA mirror drive-world.js crossSection().
LANE_W = {'urban': 3.3, 'ramp': 3.6, 'freeway': 3.75}
ONEWAY_SOURCES = ('highway', 'surface', 'surface-n10')   # routes with an OSM node -> way lookup
ALIGN_BLEND = 60   # 1 m samples each side: ~120 m lateral transitions
ALIGN_END = 150.0  # metres at each campus end where the line stays where the gate links expect it


def own_lane_centre(kind, lanes, median):
    if kind == 'freeway':
        return 1.6 + lanes * LANE_W['freeway'] / 2
    if kind == 'urban':
        return (median / 2 + 0.35 if median > 0 else 0.2) + lanes * LANE_W['urban'] / 2
    return 0.0


def oneway_names():
    """OSRM step name -> True when most of the length of its looked-up OSM ways is oneway=yes.

    Pooled over the routes with a node -> way lookup (highway, surface); highway-north has none of
    its own and uses the same table (the same dual carriageways in the other direction)."""
    tag_path = ROOT / 'routes/source/osm-way-tags.json'
    if not tag_path.exists():
        return {}
    tags = json.loads(tag_path.read_text())['ways']
    yes, known = {}, {}
    for rid in ONEWAY_SOURCES:
        way_path = ROOT / f'routes/source/{rid}-osm-maxspeed.json'
        if way_path.exists():
            _oneway_lengths(rid, tags, json.loads(way_path.read_text()), yes, known)
    return {nm: yes.get(nm, 0.0) >= 0.5 * L for nm, L in known.items() if L > 0}


def _oneway_lengths(rid, tags, src, yes, known):
    co = src['coordinates']
    lon0, lat0 = co[0]
    pts = [project(lon, lat, lon0, lat0) for lon, lat in co]
    seg = [None] * (len(pts) - 1)
    for run in src['runs']:
        t = tags.get(str(run['way'])) if run.get('way') else None
        for k in range(run['from'], run['to']):
            seg[k] = None if t is None else t.get('oneway') == 'yes'
    steps = [st for leg in json.loads((ROOT / f'routes/source/{rid}-osrm.json').read_text())['routes'][0]['legs'] for st in leg['steps']]
    cur = 0
    for st in steps:
        name = NAME_ALIAS.get(rid, {}).get(st.get('name', ''), st.get('name', ''))
        c = [project(lon, lat, lon0, lat0) for lon, lat in st['geometry']['coordinates']]
        for (ax, az), (bx, bz) in zip(c, c[1:]):
            L = math.hypot(bx - ax, bz - az)
            mx, mz = (ax + bx) / 2, (az + bz) / 2
            best, bk = 1e18, cur
            for k in range(max(0, cur - 3), min(len(seg), cur + 60)):
                (px, pz), (qx, qz) = pts[k], pts[k + 1]
                dx, dz = qx - px, qz - pz
                f = max(0.0, min(1.0, ((mx - px) * dx + (mz - pz) * dz) / ((dx * dx + dz * dz) or 1.0)))
                d = (px + dx * f - mx) ** 2 + (pz + dz * f - mz) ** 2
                if d < best:
                    best, bk = d, k
            cur = bk
            if seg[bk] is not None:
                known[name] = known.get(name, 0.0) + L
                yes[name] = yes.get(name, 0.0) + (L if seg[bk] else 0.0)


# Lane counts from OSM (user 2026-12-10: route accuracy). Where the way under a point carries a
# `lanes` tag, lanes per direction = lanes (oneway=yes) or half of it rounded up (two-way); untagged
# stretches keep the RULES value (model approximation). highway-north has no node -> way lookup of
# its own: on freeway / urban roads it takes the southbound carriageway beside it (anti-parallel,
# within LANES_OPPOSITE m), assuming the same count both ways; its ramps keep the rule value.
LANES_OWN = 15.0
LANES_OPPOSITE = 60.0
LANES_MIN_RUN = 150.0   # metres; shorter OSM changes keep the value before them
LANE_TAPER = 50.0       # metres per added / dropped lane (OSM counts jump, e.g. 鼎金 ramp 1 -> 國1 5)


def _osm_segments(rid, tags, value):
    """Per OSRM coordinate segment of `rid`: value(tags of the way under it), None where unknown."""
    path = ROOT / f'routes/source/{rid}-osm-maxspeed.json'
    if not path.exists():
        return [], None
    src = json.loads(path.read_text())
    co = src['coordinates']
    segs = [None] * (len(co) - 1)
    for run in src['runs']:
        t = tags.get(str(run['way'])) if run.get('way') else None
        val = value(t) if t is not None else None
        for k in range(run['from'], run['to']):
            segs[k] = val
    return segs, co


def osm_values(route_id, points, attrs, lon0, lat0, value, offset=None):
    """value(tags) of the OSM way under each point (None where unknown / unmatched).

    Own carriageway within LANES_OWN m; highway-north (no lookup of its own) reads the southbound
    carriageway beside it (anti-parallel, within LANES_OPPOSITE m) except on its ramps.
    offset: per point, metres to the right of the line where our lanes run (the centre of our
    carriageway beside a wide planted island, e.g. 大中一路 at 鼎金, ~33 m off the line)."""
    n = len(points)
    tag_path = ROOT / 'routes/source/osm-way-tags.json'
    if not tag_path.exists():
        return [None] * n
    tags = json.loads(tag_path.read_text())['ways']
    opposite = route_id == 'highway-north'
    segs, co = _osm_segments('highway' if opposite else route_id, tags, value)
    if not co:
        return [None] * n
    P = [project(lon, lat, lon0, lat0) for lon, lat in co]
    CELL, grid = 50.0, {}
    for k in range(len(P) - 1):
        if segs[k] is None:
            continue
        (ax, az), (bx, bz) = P[k], P[k + 1]
        for cx in range(int(math.floor(min(ax, bx) / CELL)) - 1, int(math.floor(max(ax, bx) / CELL)) + 2):
            for cz in range(int(math.floor(min(az, bz) / CELL)) - 1, int(math.floor(max(az, bz) / CELL)) + 2):
                grid.setdefault((cx, cz), []).append(k)
    limit = LANES_OPPOSITE if opposite else LANES_OWN
    vals = [None] * n
    for i, (x, z) in enumerate(points):
        if opposite and attrs[i]['kind'] == 'ramp':
            continue
        a, b = points[max(0, i - 3)], points[min(n - 1, i + 3)]
        tx, tz = b[0] - a[0], b[1] - a[1]
        tl = math.hypot(tx, tz) or 1.0
        if offset is not None and offset[i]:
            x, z = x - tz / tl * offset[i], z + tx / tl * offset[i]   # right of travel = (-tz, tx)
        best, bv = limit, None
        for k in grid.get((int(math.floor(x / CELL)), int(math.floor(z / CELL))), ()):
            (ax, az), (bx, bz) = P[k], P[k + 1]
            dx, dz = bx - ax, bz - az
            L = math.hypot(dx, dz) or 1.0
            dot = (dx * tx + dz * tz) / (L * tl)
            if (dot > -0.7) if opposite else (dot < 0.7):
                continue
            f = max(0.0, min(1.0, ((x - ax) * dx + (z - az) * dz) / (L * L)))
            d = math.hypot(ax + dx * f - x, az + dz * f - z)
            if d < best:
                best, bv = d, segs[k]
        vals[i] = bv
    return vals


def _osm_lanes(t):
    if str(t.get('lanes', '')).isdigit() and int(t['lanes']) > 0:
        n = int(t['lanes'])
        return n if t.get('oneway') == 'yes' else (n + 1) // 2
    return None


def lane_counts(route_id, points, attrs, lon0, lat0):
    """Per-point lanes per direction and a flag (1 = from an OSM lanes tag)."""
    rules = [a['lanes'] for a in attrs]
    n = len(points)
    vals = osm_values(route_id, points, attrs, lon0, lat0, _osm_lanes)
    out = [v if v is not None else rules[i] for i, v in enumerate(vals)]
    for i, a in enumerate(attrs):
        if a['name'] == '嘉保路' and out[i] < rules[i]:
            out[i] = rules[i]
    flag = [1 if v is not None else 0 for v in vals]
    # merge runs shorter than LANES_MIN_RUN (tagging seams, junction nodes) into the run before
    arc = [0.0]
    for i in range(1, n):
        arc.append(arc[-1] + math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]))
    i = 0
    while i < n:
        j = i
        while j < n and out[j] == out[i]:
            j += 1
        if i > 0 and j < n and arc[j - 1] - arc[i] < LANES_MIN_RUN:
            for k in range(i, j):
                out[k], flag[k] = out[i - 1], flag[i - 1]
        i = j
    return out, flag


def frontage(route_id, points, attrs, lon0, lat0):
    """Per point: (role, fast lanes, slow lanes, separator m) with role 'fast' / 'slow' / None."""
    n = len(points)
    path = ROOT / f'routes/source/{route_id}-side-ways.json'
    none = [(None, 0, 0, 0.0)] * n
    if not path.exists():
        return none
    side = json.loads(path.read_text())['ways']
    segs = []
    for w in side.values():
        if w['tags'].get('oneway') != 'yes':
            continue
        P = [project(lon, lat, lon0, lat0) for lon, lat in w['coordinates']]
        lanes = _osm_lanes(w['tags'])
        for a, b in zip(P, P[1:]):
            segs.append((a, b, w['tags']['name'], lanes))
    CELL, grid = 40.0, {}
    for k, ((ax, az), (bx, bz), _, _) in enumerate(segs):
        for cx in range(int(math.floor(min(ax, bx) / CELL)) - 1, int(math.floor(max(ax, bx) / CELL)) + 2):
            for cz in range(int(math.floor(min(az, bz) / CELL)) - 1, int(math.floor(max(az, bz) / CELL)) + 2):
                grid.setdefault((cx, cz), []).append(k)
    own = osm_values(route_id, points, attrs, lon0, lat0, _osm_lanes)
    raw = []
    for i, (x, z) in enumerate(points):
        if attrs[i]['name'] not in FRONTAGE_NAMES.get(route_id, ()) or attrs[i]['kind'] != 'urban':
            raw.append(None); continue
        a, b = points[max(0, i - 3)], points[min(n - 1, i + 3)]
        tx, tz = b[0] - a[0], b[1] - a[1]
        tl = math.hypot(tx, tz) or 1.0
        tx, tz = tx / tl, tz / tl
        best = None
        for k in grid.get((int(math.floor(x / CELL)), int(math.floor(z / CELL))), ()):
            (ax, az), (bx, bz), name, lanes = segs[k]
            if name != attrs[i]['name']:
                continue
            dx, dz = bx - ax, bz - az
            L = math.hypot(dx, dz) or 1.0
            if (dx * tx + dz * tz) / L < 0.9:
                continue
            f = ((x - ax) * dx + (z - az) * dz) / (L * L)
            if f < 0 or f > 1:
                continue
            qx, qz = ax + dx * f, az + dz * f
            u = (qx - x) * -tz + (qz - z) * tx          # + = right of travel
            if FRONTAGE_RANGE[0] <= abs(u) <= FRONTAGE_RANGE[1] and (best is None or abs(u) < abs(best[0])):
                best = (u, lanes)
        raw.append(best)
    # merge short runs (junction nodes, way seams) into the run before
    role = ['slow' if r and r[0] < 0 else 'fast' if r else None for r in raw]
    arc = [0.0]
    for i in range(1, n):
        arc.append(arc[-1] + math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]))
    i = 0
    while i < n:
        j = i
        while j < n and role[j] == role[i]:
            j += 1
        if arc[j - 1] - arc[i] < FRONTAGE_MIN_RUN:
            fill = role[i - 1] if i > 0 else (role[j] if j < n else None)
            for k in range(i, j):
                role[k] = fill
        i = j
    # separator from the centre distance, averaged over each run (+-20 m window)
    res = []
    for i in range(n):
        if role[i] is None:
            res.append((None, 0, 0, 0.0)); continue
        mine = own[i] or (FRONTAGE_SLOW if role[i] == 'slow' else FRONTAGE_FAST)
        dist, other, cnt = 0.0, None, 0
        for k in range(max(0, i - 20), min(n, i + 21)):
            if raw[k] and role[k] == role[i] and ((raw[k][0] < 0) == (role[i] == 'slow')):
                dist += abs(raw[k][0]); cnt += 1
                other = other or raw[k][1]
        if not cnt:
            res.append(res[-1] if res and res[-1][0] == role[i] else (role[i], 0, 0, 0.0)); continue
        dist /= cnt
        fast_n, slow_n = (other or FRONTAGE_FAST, mine) if role[i] == 'slow' else (mine, other or FRONTAGE_SLOW)
        sep = max(FRONTAGE_SEP[0], min(FRONTAGE_SEP[1], dist - (fast_n + slow_n) * LANE_W['urban'] / 2))
        res.append((role[i], fast_n, slow_n, sep))
    return [r if r[1] else (None, 0, 0, 0.0) for r in res]


def taper_lanes(values, points):
    """Pull-down envelope: lane counts grow / shrink by at most one lane per LANE_TAPER metres."""
    v = list(values)
    for i in range(1, len(v)):
        ds = math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])
        v[i] = min(v[i], v[i - 1] + ds / LANE_TAPER)
    for i in range(len(v) - 2, -1, -1):
        ds = math.hypot(points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1])
        v[i] = min(v[i], v[i + 1] + ds / LANE_TAPER)
    return v


def median_osm(route_id, points, attrs, lon0, lat0):
    """Per point: the median measured from the opposite OSM carriageway (MEDIAN_OSM), else None."""
    names = MEDIAN_OSM.get(route_id, ())
    n = len(points)
    path = ROOT / f'routes/source/{route_id}-side-ways.json'
    if not names or not path.exists():
        return [None] * n
    segs = []
    for w in json.loads(path.read_text())['ways'].values():
        if w['tags'].get('oneway') == 'yes' and w['tags'].get('name') in names:
            P = [project(lon, lat, lon0, lat0) for lon, lat in w['coordinates']]
            segs += [(a, b, w['tags']['name']) for a, b in zip(P, P[1:])]
    CELL, grid = 40.0, {}
    reach = int(math.ceil(MEDIAN_OSM_RANGE[1] / CELL))
    for k, ((ax, az), (bx, bz), _) in enumerate(segs):
        for cx in range(int(math.floor(min(ax, bx) / CELL)), int(math.floor(max(ax, bx) / CELL)) + 1):
            for cz in range(int(math.floor(min(az, bz) / CELL)), int(math.floor(max(az, bz) / CELL)) + 1):
                grid.setdefault((cx, cz), []).append(k)
    raw = []
    for i, (x, z) in enumerate(points):
        if attrs[i]['name'] not in names or attrs[i]['kind'] != 'urban':
            raw.append(None); continue
        a, b = points[max(0, i - 3)], points[min(n - 1, i + 3)]
        tx, tz = b[0] - a[0], b[1] - a[1]
        tl = math.hypot(tx, tz) or 1.0
        tx, tz = tx / tl, tz / tl
        best, cx0, cz0 = None, int(math.floor(x / CELL)), int(math.floor(z / CELL))
        seen = set()
        for cx in range(cx0 - reach, cx0 + reach + 1):
            for cz in range(cz0 - reach, cz0 + reach + 1):
                for k in grid.get((cx, cz), ()):
                    if k in seen:
                        continue
                    seen.add(k)
                    (ax, az), (bx, bz), name = segs[k]
                    if name != attrs[i]['name']:
                        continue
                    dx, dz = bx - ax, bz - az
                    L = math.hypot(dx, dz) or 1.0
                    if (dx * tx + dz * tz) / L > -0.9:      # opposite direction only
                        continue
                    f = ((x - ax) * dx + (z - az) * dz) / (L * L)
                    if f < 0 or f > 1:
                        continue
                    u = (ax + dx * f - x) * -tz + (az + dz * f - z) * tx   # + = right of travel
                    if -MEDIAN_OSM_RANGE[1] <= u <= -MEDIAN_OSM_RANGE[0] and (best is None or u > best):
                        best = u
        raw.append(None if best is None else max(MEDIAN_OSM_MIN, -best - 0.7 - attrs[i]['lanes'] * LANE_W['urban']))
    # running median over +-window (junction nodes / slip roads give outliers), gaps inside a name run filled
    W = MEDIAN_OSM_WINDOW
    res = []
    for i in range(n):
        if attrs[i]['name'] not in names:
            res.append(None); continue
        vals = sorted(v for v in raw[max(0, i - W):i + W + 1] if v is not None)
        res.append(vals[len(vals) // 2] if len(vals) >= W // 2 else None)
    i = 0
    while i < n:
        if res[i] is not None or attrs[i]['name'] not in names:
            i += 1; continue
        j = i
        while j < n and res[j] is None and attrs[j]['name'] in names:
            j += 1
        lo = res[i - 1] if i > 0 and res[i - 1] is not None else None
        hi = res[j] if j < n and res[j] is not None else None
        for k in range(i, j):
            if lo is not None and hi is not None:
                res[k] = lo + (hi - lo) * (k - i + 1) / (j - i + 1)
            else:
                res[k] = lo if lo is not None else hi
        i = j
    # pull-down envelope (the name's MEDIAN value, or 0, outside the measured names)
    fixed = MEDIAN.get(route_id, {})
    v = [r if r is not None else (fixed.get(attrs[i]['name']) or 0.0) for i, r in enumerate(res)]
    # the last / first MEDIAN_OSM_END m next to an unmeasured road take that road's value (turns there)
    arc = [0.0]
    for i in range(1, n):
        arc.append(arc[-1] + math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]))
    for i in range(1, n):
        if (res[i] is None) != (res[i - 1] is None):
            k = i if res[i] is None else i - 1          # the unmeasured side
            j = i - 1 if res[i] is None else i          # step into the measured side
            step = -1 if res[i] is None else 1
            while 0 <= j < n and res[j] is not None and abs(arc[j] - arc[k]) < MEDIAN_OSM_END:
                v[j] = min(v[j], v[k]); j += step
    for i in range(1, n):
        ds = math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])
        v[i] = min(v[i], v[i - 1] + ds * MEDIAN_OSM_RATE)
    for i in range(n - 2, -1, -1):
        ds = math.hypot(points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1])
        v[i] = min(v[i], v[i + 1] + ds * MEDIAN_OSM_RATE)
    return [v[i] if res[i] is not None else None for i in range(n)]


# One map (user 2026-12-11): 國道北上 runs the same roads as 國道 the other way, but OSRM follows the
# other carriageway, so its smoothed line lies 0-20 m beside 國道's and both drew a full two-way road
# there (overlapping lanes, user 2026-12-12). Where the same named road (not a ramp) runs the other
# way within TWIN_MAX m, the line is moved onto the twin's centre line and the heights follow it
# (TWIN_FADE m transitions; both routes end on the same gate points, TWIN_END), so drive-network.js draws
# that stretch once. Interchange ramps stay each route's own.
TWIN = {'highway-north': 'highway'}
TWIN_MAX = 20.0
TWIN_FADE = 80.0
TWIN_END = 20.0
TWIN_ALIAS = {'燕巢校區入口': '校區聯絡道'}


def twin_snap(route_id, points, attrs):
    """Returns (points, attrs) with attrs['twin'] = the snap weight (0..1)."""
    tid = TWIN.get(route_id)
    if not tid:
        return points, attrs
    T = json.loads((ROOT / f'routes/{tid}/route.json').read_text())
    tx_, tz_ = T['samples']['x'], T['samples']['z']
    tname = [T['names'][k] for k in T['samples']['name']]
    grid = {}
    for i in range(len(tx_) - 1):
        grid.setdefault((int(tx_[i] // 50), int(tz_[i] // 50)), []).append(i)
    n = len(points)
    hit = [None] * n
    beside_ramp = [False] * n   # the twin route is on one of its ramps close by
    for j in range(n):
        x, z = points[j]
        a, b = points[max(0, j - 3)], points[min(n - 1, j + 3)]
        dx, dz = b[0] - a[0], b[1] - a[1]
        L = math.hypot(dx, dz) or 1.0
        best = None
        for gx in range(int(x // 50) - 1, int(x // 50) + 2):
            for gz in range(int(z // 50) - 1, int(z // 50) + 2):
                for i in grid.get((gx, gz), []):
                    ex, ez = tx_[i + 1] - tx_[i], tz_[i + 1] - tz_[i]
                    el = math.hypot(ex, ez) or 1.0
                    t = max(0.0, min(1.0, ((x - tx_[i]) * ex + (z - tz_[i]) * ez) / el / el))
                    px, pz = tx_[i] + ex * t, tz_[i] + ez * t
                    d = math.hypot(x - px, z - pz)
                    if best is None or d < best[0]:
                        best = (d, i + t, px, pz, (dx * ex + dz * ez) / L / el, i)
        if best and best[0] < 60.0 and tname[best[5]]['kind'] == 'ramp':
            beside_ramp[j] = True
        if not best or best[0] > TWIN_MAX or best[4] > -0.9:
            continue
        tn = tname[best[5]]
        if attrs[j]['kind'] == 'ramp' or tn['kind'] == 'ramp':
            continue
        # the same road: same name (the campus access road is named per direction), or two urban
        # streets whose names change at slightly different points near a junction
        same = TWIN_ALIAS.get(attrs[j]['name'], attrs[j]['name']) == TWIN_ALIAS.get(tn['name'], tn['name'])
        if not same and not (attrs[j]['kind'] == tn['kind'] == 'urban' and best[0] < 8.0):
            continue
        hit[j] = best
    # fade from the nearest snapped point over TWIN_FADE m (1 m samples)
    arc = [0.0]
    for i in range(1, n):
        arc.append(arc[-1] + math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]))
    last = [None] * n
    k = None
    for j in range(n):
        if hit[j]:
            k = j
        last[j] = k
    nxt = [None] * n
    k = None
    for j in range(n - 1, -1, -1):
        if hit[j]:
            k = j
        nxt[j] = k
    # interchange ramps keep their own line and heights (their ends are solved against them), and
    # so does the road beside the twin's ramps: there the transition lies on the snapped side
    ramp_d = [math.inf] * n
    k = None
    for j in range(n):
        if attrs[j]['kind'] == 'ramp' or (beside_ramp[j] and not hit[j]):
            k = j
        if k is not None:
            ramp_d[j] = arc[j] - arc[k]
    k = None
    for j in range(n - 1, -1, -1):
        if attrs[j]['kind'] == 'ramp' or (beside_ramp[j] and not hit[j]):
            k = j
        if k is not None:
            ramp_d[j] = min(ramp_d[j], arc[k] - arc[j])
    res, out_attr = [], []
    for j in range(n):
        cands = [k for k in (last[j], nxt[j]) if k is not None and abs(arc[k] - arc[j]) < TWIN_FADE]
        if not cands:
            res.append(points[j]); out_attr.append(dict(attrs[j], twin=0.0))
            continue
        k = min(cands, key=lambda k: abs(arc[k] - arc[j]))
        t = 1.0 - abs(arc[k] - arc[j]) / TWIN_FADE
        w = t * t * (3 - 2 * t)
        e = max(0.0, min(1.0, min(arc[j], arc[-1] - arc[j]) / TWIN_END))
        w *= e * e * (3 - 2 * e)
        r = max(0.0, min(1.0, ramp_d[j] / TWIN_FADE))
        w *= r * r * (3 - 2 * r)
        ox, oz = hit[k][2] - points[k][0], hit[k][3] - points[k][1]
        res.append((points[j][0] + ox * w, points[j][1] + oz * w))
        out_attr.append(dict(attrs[j], twin=w))
    return res, out_attr


def twin_corner(route_id, out, out_attr):
    """橫山路／嘉保路 (user 2026-12-27): 國道北上 turned the corner up to 10 m inside the road that 國道 draws there,
    across its sidewalk. The samples between the two straights follow the twin's line; the ones beyond stay."""
    if route_id != 'highway-north':
        return out, out_attr
    T = json.loads((ROOT / f'routes/{TWIN[route_id]}/route.json').read_text())['samples']
    H = list(zip(T['x'], T['z']))[::-1]
    c = min(range(len(H)), key=lambda i: math.hypot(H[i][0] + 3723.0, H[i][1] - 2340.0))
    ends = []
    for h in (c - 12, c + 8):
        ends.append((h, min(range(len(out)), key=lambda i: math.hypot(out[i][0] - H[h][0], out[i][1] - H[h][1]))))
    (h0, a), (h1, b) = ends
    line = [out[a]] + H[h0 + 1:h1] + [out[b]]
    arc = [0.0]
    for p, q in zip(line, line[1:]):
        arc.append(arc[-1] + math.hypot(q[0] - p[0], q[1] - p[1]))
    m = round(arc[-1] / STEP)
    new, attr = [], []
    for k in range(1, m):
        d = arc[-1] * k / m
        i = max(j for j in range(len(arc) - 1) if arc[j] <= d)
        t = (d - arc[i]) / (arc[i + 1] - arc[i])
        new.append((line[i][0] + (line[i + 1][0] - line[i][0]) * t, line[i][1] + (line[i + 1][1] - line[i][1]) * t))
        attr.append(dict(out_attr[a + round((b - a) * k / m)], twin=1.0))
    return out[:a + 1] + new + out[b:], out_attr[:a + 1] + attr + out_attr[b:]


def twin_heights(route_id, out, out_attr, samples):
    """Where twin_snap moved the line onto the twin route, take the twin's road and ground heights."""
    tid = TWIN.get(route_id)
    if not tid:
        return
    T = json.loads((ROOT / f'routes/{tid}/route.json').read_text())
    tx_, tz_, ty, tg = T['samples']['x'], T['samples']['z'], T['samples']['y'], T['samples']['groundY']
    grid = {}
    for i in range(len(tx_) - 1):
        grid.setdefault((int(tx_[i] // 50), int(tz_[i] // 50)), []).append(i)
    for j, (x, z) in enumerate(out):
        w = out_attr[j].get('twin') or 0.0
        if w <= 0:
            continue
        best = None
        for gx in range(int(x // 50) - 1, int(x // 50) + 2):
            for gz in range(int(z // 50) - 1, int(z // 50) + 2):
                for i in grid.get((gx, gz), []):
                    ex, ez = tx_[i + 1] - tx_[i], tz_[i + 1] - tz_[i]
                    el = math.hypot(ex, ez) or 1.0
                    t = max(0.0, min(1.0, ((x - tx_[i]) * ex + (z - tz_[i]) * ez) / el / el))
                    d = math.hypot(x - tx_[i] - ex * t, z - tz_[i] - ez * t)
                    if best is None or d < best[0]:
                        best = (d, i, t)
        if not best:
            continue
        _, i, t = best
        y = ty[i] + (ty[i + 1] - ty[i]) * t
        g = tg[i] + (tg[i + 1] - tg[i]) * t
        samples['y'][j] = round(samples['y'][j] + (y - samples['y'][j]) * w, 3)
        samples['groundY'][j] = round(samples['groundY'][j] + (g - samples['groundY'][j]) * w, 3)


def strip_heights(route_id, out, out_attr, samples):
    """Route ramps in STRIP_RAMPS take the road height of the OSM interchange strip they run on."""
    names = STRIP_RAMPS.get(route_id)
    path = ROOT / 'routes/interchanges.json'
    if not names or not path.exists():
        return
    strips = json.loads(path.read_text())['strips']
    segs = {}
    for st in strips:
        x, z, y = st['x'], st['z'], st['y']
        for i in range(len(x) - 1):
            segs.setdefault((int(x[i] // 20), int(z[i] // 20)), []).append((x[i], z[i], y[i], x[i + 1], z[i + 1], y[i + 1], st['kind'] == 'ramp'))
    n = len(out)
    ys = samples['y']
    hit = [None] * n
    prev = None   # the strip height matched just before: where strips cross in plan, keep to ours
    for j in range(n):
        if out_attr[j]['kind'] != 'ramp' or out_attr[j]['name'] not in names:
            prev = None
            continue
        x, z = out[j]
        a, b = out[max(0, j - 2)], out[min(n - 1, j + 2)]
        dx, dz = b[0] - a[0], b[1] - a[1]
        L = math.hypot(dx, dz) or 1.0
        best = None
        for gx in range(int(x // 20) - 1, int(x // 20) + 2):
            for gz in range(int(z // 20) - 1, int(z // 20) + 2):
                for (x0, z0, y0, x1, z1, y1, link) in segs.get((gx, gz), []):
                    ex, ez = x1 - x0, z1 - z0
                    el = math.hypot(ex, ez) or 1.0
                    if (dx * ex + dz * ez) / L / el < 0.9:   # the same way only
                        continue
                    t = max(0.0, min(1.0, ((x - x0) * ex + (z - z0) * ez) / el / el))
                    d = math.hypot(x - x0 - ex * t, z - z0 - ez * t)
                    yv = y0 + (y1 - y0) * t
                    # nearest in plan; once on a strip, the one continuing its height (a strip
                    # crossing over or under ours is metres away in height); where the ramp leaves
                    # the mainline lanes, the ramp strip rather than the mainline beside it
                    key = d + (2.0 * abs(yv - prev) if prev is not None else 0.0) + (0.0 if link else STRIP_MAINLINE)
                    if d < STRIP_RANGE and (best is None or key < best[0]):
                        best = (key, yv)
        if best:
            hit[j] = prev = best[1]
    idx = [j for j in range(n) if hit[j] is not None]
    if not idx:
        return
    target = list(ys)
    for a, b in zip(idx, idx[1:]):
        for j in range(a, b + 1):
            target[j] = hit[a] + (hit[b] - hit[a]) * (j - a) / max(1, b - a)
    # a short vertical curve over the matched heights (strip changes, solver steps)
    seg = target[idx[0]:idx[-1] + 1]
    k = int(STRIP_SMOOTH / STEP)
    for j in range(idx[0], idx[-1] + 1):
        q = j - idx[0]
        lo, hi = max(0, q - k), min(len(seg), q + k + 1)
        r = min(q - lo, hi - 1 - q)
        target[j] = sum(seg[q - r:q + r + 1]) / (2 * r + 1)
    fade = int(STRIP_FADE / STEP)
    w = [0.0] * n
    for j in range(idx[0], idx[-1] + 1):
        w[j] = 1.0
    for k in range(1, fade + 1):
        f = 1.0 - k / (fade + 1)
        f = f * f * (3 - 2 * f)
        for j in (idx[0] - k, idx[-1] + k):
            if 0 <= j < n:
                w[j] = max(w[j], f)
        for j in (idx[0] - k,):
            if 0 <= j < n:
                target[j] = hit[idx[0]]
        for j in (idx[-1] + k,):
            if 0 <= j < n:
                target[j] = hit[idx[-1]]
    change = 0.0
    for j in range(n):
        if w[j] > 0:
            v = round(ys[j] + (target[j] - ys[j]) * w[j], 3)
            change = max(change, abs(v - ys[j]))
            ys[j] = v
    print(f'{route_id}: {len(idx)} ramp samples on OSM strips ({", ".join(sorted(names))}), max height change {change:.2f} m')


def align_carriageway(route_id, points, attrs):
    """Shift the 1 m smoothed line left onto the road centre where OSM is one-way (see above)."""
    oneway = oneway_names()
    ends = {'', ARRIVAL_NAME.get(route_id), DEPART_NAME.get(route_id)}
    med = MEDIAN.get(route_id, {})
    def centre(a):
        m = a['median'] if a.get('median') is not None else med.get(a['name'], 0.0)
        if a.get('role'):   # 快慢車道: put the road OSRM follows (fast or slow) on its OSM way
            base, w = (m / 2 + 0.35 if m > 0 else 0.2), LANE_W['urban']
            slow_n = a['lanesFull'] - a['fast']
            return base + a['fast'] * w / 2 if a['role'] == 'fast' else base + a['fast'] * w + a['sep'] + slow_n * w / 2
        return own_lane_centre(a['kind'], a['lanes'], m)
    raw = [centre(a) if a['name'] not in ends and oneway.get(a['name']) else 0.0 for a in attrs]
    d = blend(raw, ALIGN_BLEND)
    n, res = len(points), []
    arc = [0.0]
    for i in range(1, n):
        arc.append(arc[-1] + math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]))
    for i in range(n):   # smoothstep to zero at both campus ends
        t = max(0.0, min(1.0, min(arc[i], arc[-1] - arc[i]) / ALIGN_END))
        d[i] *= t * t * (3 - 2 * t)
    for i, (x, z) in enumerate(points):
        a, b = points[max(0, i - 3)], points[min(n - 1, i + 3)]
        tx, tz = b[0] - a[0], b[1] - a[1]
        l = math.hypot(tx, tz) or 1.0
        tx, tz = tx / l, tz / l
        res.append((x + tz * d[i], z - tx * d[i]))   # left of travel (drive-world point(): right = (-tz, tx))
    return res, d


def campus_links(route_id, out, lon0, lat0):
    links = {}
    for campus, (end, origin) in CAMPUS_FRAMES.get(route_id, {}).items():
        x, z = out[0] if end == 'start' else out[-1]
        lon = lon0 + math.degrees(x / (R * math.cos(math.radians(lat0))))
        lat = lat0 - math.degrees(z / R)
        cx, cz = project(lon, lat, origin[0], origin[1])
        links[campus] = {'end': end, 'offset': [round(cx - x, 2), round(cz - z, 2)]}
    return links


def landmark_kind(tags):
    a, name = tags.get('amenity'), tags.get('name', '')
    if a in ('school', 'kindergarten'):
        return 'school'
    if a in ('university', 'college'):
        return 'university'
    if a == 'hospital':
        return 'hospital'
    if a == 'place_of_worship':
        return 'church' if tags.get('religion') == 'christian' or '教會' in name or '堂' == name[-1:] and '天主' in name else 'temple'
    if a == 'library':
        return 'library'
    if a == 'police':
        return 'police'
    if a == 'fire_station':
        return 'fire'
    if a == 'townhall':
        return 'civic'
    if tags.get('leisure') == 'park':
        return 'park'
    if tags.get('leisure') in ('stadium', 'sports_centre'):
        return 'sports'
    if tags.get('shop') in ('mall', 'department_store'):
        return 'mall'
    if tags.get('railway') == 'station':
        return 'station'
    if tags.get('tourism') in ('attraction', 'museum'):
        return 'flag' if '國旗' in name else 'attraction'
    if 'historic' in tags:
        return 'monument'
    return 'tower'


def carriageways(route_id, samples, attrs):
    """Per-direction lane edges for the CARRIAGEWAYS stretch: outer edge b and lanes n per sample."""
    spec = CARRIAGEWAYS.get(route_id)
    if not spec:
        return None
    # the tables use the stationing before the shared Yanchao gate link (drive_gate_link.py), one sample longer
    spec = {k: [dict(r, s0=r['s0'] - STEP, s1=r['s1'] - STEP) for r in v] if k == 'ramp' else [(q - STEP, b, n) for q, b, n in v] for k, v in spec.items()}
    i0, i1 = int(spec['own'][0][0] / STEP), int(spec['own'][-1][0] / STEP)
    res = {'i0': i0, 'source': 'NLSC 2024 orthophoto (PHOTO2), model reading; user 2026-12-22', 'ramp': spec['ramp']}
    for side in ('own', 'opp'):
        # None = the general outer edge, moved outward where the island is too narrow for a third lane
        def general(i, n):
            return 0.35 + max(samples['island'][i] / 2 + samples['lanes'][i] * LANE_W['urban'], n * LANE_W['urban'])
        pts = [(s, general(int(s / STEP), n) if b is None else b, n) for s, b, n in spec[side]]
        free = [b is None for _, b, _ in spec[side]]
        assert int(pts[0][0] / STEP) == i0 and int(pts[-1][0] / STEP) == i1, 'both sides span the same stretch'
        B, N, k = [], [], 0
        for i in range(i0, i1 + 1):
            while k < len(pts) - 2 and i * STEP > pts[k + 1][0]:
                k += 1
            (s0, b0, n0), (s1, b1, n1) = pts[k], pts[k + 1]
            f = min(1.0, max(0.0, (i * STEP - s0) / (s1 - s0)))
            N.append(n0 + (n1 - n0) * f)
            B.append(general(i, N[-1]) if free[k] and free[k + 1] else b0 + (b1 - b0) * f)
        for _ in range(2):
            W = CARRIAGEWAY_SMOOTH
            B = [sum(B[j - min(W, j, len(B) - 1 - j):j + min(W, j, len(B) - 1 - j) + 1]) / (2 * min(W, j, len(B) - 1 - j) + 1) for j in range(len(B))]
        res[side] = {'b': [round(v, 2) for v in B], 'n': [round(v, 2) for v in N]}
    return res


def carriageway_edges(cw, i, side, base, outer):
    """(inner, outer) lane edges at sample i on one side, else the general ones."""
    if cw and cw['i0'] <= i < cw['i0'] + len(cw[side]['b']):
        b, n = cw[side]['b'][i - cw['i0']], cw[side]['n'][i - cw['i0']]
        return b - n * LANE_W['urban'], b + 0.4
    return base, outer


def scooter_paths(route_id, out, s, lanes, out_attr, elev, lon0, lat0):
    """機車專用道 beside urban overpasses (SCOOTER_PATHS): per-sample lateral offset u (signed in
    the route frame, + = right of the southbound direction) and transition progress `open`."""
    specs = SCOOTER_PATHS.get(route_id)
    if not specs:
        return []
    src = json.loads((ROOT / 'routes/source/scooter-paths-osm.json').read_text())['ways']
    n = len(out)
    res = []
    for p in specs:
        d = p['dir']
        i0 = min(range(n), key=lambda i: abs(s[i] - p['span'][0]))
        i1 = min(range(n), key=lambda i: abs(s[i] - p['span'][1]))
        a0, a1 = max(0, i0 - 60), min(n - 1, i1 + 60)
        # project the OSM ways (densified to ~2 m) onto the route line
        hits = {}
        for w in p['ways']:
            pts = [project(lon, lat, lon0, lat0) for lon, lat in src[str(w)]['coordinates']]
            for (ax, az), (bx, bz) in zip(pts, pts[1:]):
                m = max(1, int(math.hypot(bx - ax, bz - az) / 2))
                for k in range(m + 1):
                    px, pz = ax + (bx - ax) * k / m, az + (bz - az) * k / m
                    best = None
                    for i in range(a0, a1):
                        dx, dz = out[i + 1][0] - out[i][0], out[i + 1][1] - out[i][1]
                        L2 = dx * dx + dz * dz or 1.0
                        f = max(0.0, min(1.0, ((px - out[i][0]) * dx + (pz - out[i][1]) * dz) / L2))
                        qx, qz = out[i][0] + dx * f, out[i][1] + dz * f
                        dd = (px - qx) ** 2 + (pz - qz) ** 2
                        if best is None or dd < best[0]:
                            L = math.sqrt(L2)
                            best = (dd, s[i] + f * L, ((px - qx) * -dz + (pz - qz) * dx) / L)
                    _, sp, up = best
                    if up * d > 0 and abs(up) <= SCOOTER_MAX_U:
                        hits.setdefault(round(sp / STEP), []).append(abs(up))
        core = {}
        for i in range(i0, i1 + 1):
            if i in hits:
                core[i] = sum(hits[i]) / len(hits[i])
        if not core:
            raise SystemExit(f'{route_id}: scooter path {p["name"]} has no OSM geometry near the route')
        known = sorted(core)
        u_abs = []
        for i in range(i0, i1 + 1):
            if i in core:
                v = core[i]
            elif i < known[0]:
                v = core[known[0]]
            elif i > known[-1]:
                v = core[known[-1]]
            else:
                lo = max(k for k in known if k < i); hi = min(k for k in known if k > i)
                v = core[lo] + (core[hi] - core[lo]) * (i - lo) / (hi - lo)
            u_abs.append(v)
        u_abs = blend(u_abs, 3)
        bn0, bn1 = int(p['blend'][0] / STEP), int(p['blend'][1] / STEP)
        us, opens = [], []
        for k, i in enumerate(range(i0, i1 + 1)):
            a = out_attr[i]
            med = MEDIAN.get(route_id, {}).get(a['name']) or 0
            base = (med / 2 + 0.35 if med > 0 else 0.2)
            edge = base + 0.4 + lanes[i] * LANE_W['urban']
            lane_c = base + (lanes[i] - 0.5) * LANE_W['urban']
            full = max(u_abs[k], edge + SCOOTER_CLEAR + SCOOTER_WIDTH / 2)
            t = min(1.0, k / bn0, (i1 - i0 - k) / bn1)
            if t < 1.0 and elev[i] > 0.3:
                raise SystemExit(f'{route_id}: scooter path {p["name"]} transition at {s[i]:.0f} m is on the raised road')
            t = t * t * (3 - 2 * t)
            us.append(round(d * (lane_c + (full - lane_c) * t), 2))
            opens.append(round(t, 3))
        res.append({'name': p['name'], 'dir': d, 'deck': p['deck'], 'width': SCOOTER_WIDTH,
                    'i0': i0, 's0': round(s[i0], 1), 's1': round(s[i1], 1), 'u': us, 'open': opens})
    return res


# Junctions laid out from the NLSC 2024 orthophoto where the OSRM nodes gave several streets on top of
# each other (user 2026-12-22, 14.1 km: one divided street came out as two streets 16 m apart plus two
# diagonal ones for its right-turn slip lanes). (x, z) = drive frame; `rel` = bearing from our heading;
# slips = right-turn lanes as [start, control, end] of a quadratic curve, half = half width.
# (shared by the two surface routes, which run the same 民族一路 / 和平一路)
CITY_JUNCTIONS = [{'at': (-9112.7, 14044.7), 'drop': 30.0, 'box': 22.0, 'half': 14.5, 'len': 90, 'rels': [-79.3, 100.7]},
                  # 21.1 km (surface): the two arms are 24 m out of line
                  {'at': (-9194.9, 14945.6), 'drop': 30.0, 'box': 29.0, 'half': 0, 'len': 90, 'rels': [],
                   'extra': [{'from': (-9193.9, 14931.64), 'to': (-9131.06, 14922.09), 'half': 10.5, 'len': 90, 'mouth': 14.0, 'plain': True},
                             {'from': (-9195.61, 14955.58), 'to': (-9256.31, 14963.28), 'half': 12.5, 'len': 90, 'mouth': 7.0}]},
                  {'at': (-8853.4, 16850.0), 'drop': 30.0, 'box': 25.0, 'half': [17.5, 12.5], 'len': 90, 'rels': [-65.0, 115.0]}]
# Shared by all four routes (user 2026-12-27): 橫山路 at the 樹德科大 gate (4.3 km), a T (5.08 km) and where 嘉保路 leaves it
# (5.18 km). The arm there is the road of the other routes, which draw it (`undrawn`); 義大路 is one straight divided
# road, 300 m of it (user 2026-12-27; never the short stubs removed on 2026-12-21).
SHUDE_GATE = {'at': (-3002.62, 1872.93), 'drop': 30.0, 'box': 23.0, 'half': 0, 'len': 60, 'rels': [],
              'extra': [{'from': (-3000.95, 1871.84), 'to': (-2973.55, 1913.67), 'half': 12.0, 'len': 60, 'mouth': 5.0}]}
# the signalled T just before it (5.08 km)
HENGSHAN_T = {'at': (-3640.0, 2284.4), 'drop': 12.0, 'box': 16.5, 'half': 0, 'len': 64, 'rels': [],
              'extra': [{'from': (-3637.47, 2282.79), 'to': (-3610.22, 2324.69), 'half': 7.0, 'len': 64, 'mouth': 0.0, 'plain': True}]}
def jiabao_junction(dx, dz):
    return {'at': (-3723.0, 2340.0), 'drop': 30.0, 'box': 22.0, 'half': 0, 'len': 60, 'rels': [],
            'extra': [{'from': (-3723.0, 2338.0), 'to': (-3723.0 + dx * 50, 2338.0 + dz * 50), 'half': 9.0, 'len': 60, 'mouth': 0.0, 'plain': True, 'undrawn': True},
                      {'from': (-3727.85, 2337.68), 'to': (-3821.85, 1940.66), 'half': 10.0, 'len': 300, 'mouth': 0.0}]}
HENGSHAN_ON, JIABAO = (-0.835, 0.55), (0.234, 0.972)
# 大中一路 × 民族一路 (2026-12-30): unify the 5 fragmented OSRM junctions into one 4-way divided
# intersection; surface draws 大中二路 west, surface-n10 draws 大中一路 east, each marks the other's
# drawn arms `undrawn` so sidewalks open cleanly without double paving or corner stubs.
def dazhong_minzu(for_sfn):
    c = (-8735.28, 11432.49)
    west = {'from': c, 'to': (-8873.01, 11407.40), 'half': 13.5, 'len': 140, 'mouth': 4.0, **({'undrawn': True} if for_sfn else {})}
    if for_sfn:
        other = {'from': c, 'to': (-8726.13, 11383.33), 'half': 15.0, 'len': 60, 'mouth': 0.0, 'undrawn': True}
    else:
        other = {'from': c, 'to': (-8690.42, 11454.58), 'half': 12.5, 'len': 60, 'mouth': 0.0, 'undrawn': True}
    return {'at': c, 'drop': 45.0, 'box': 22.0, 'half': 0, 'len': 140, 'rels': [], 'extra': [west, other]}
REVIEWED_JUNCTIONS = {
    'highway': [SHUDE_GATE, HENGSHAN_T, jiabao_junction(*HENGSHAN_ON)],
    'highway-north': [SHUDE_GATE, HENGSHAN_T, jiabao_junction(*HENGSHAN_ON)],
    'surface-n10': [SHUDE_GATE, HENGSHAN_T, jiabao_junction(*JIABAO), dazhong_minzu(True), {'at': (-5252.4, 10674.8), 'drop': 60.0, 'box': 15.5, 'half': 14.0, 'len': 90, 'rels': [-91.3, 88.7],
                     'slips': [[[-5216.75, 10637.55], [-5239.67, 10644.79], [-5265.53, 10622.68]],
                               [[-5285.26, 10635.59], [-5277.51, 10665.37], [-5301.58, 10683.71]],
                               [[-5181.26, 10655.68], [-5217.22, 10683.79], [-5210.49, 10727.09]],
                               [[-5234.33, 10735.35], [-5256.36, 10710.71], [-5302.03, 10723.49]]]},
                    # user 2026-12-25: three wide divided streets that OSRM gives as two streets 16-20 m apart
                    # (11.9 km: a divided street and a divided diagonal one in one box, right-turn lanes past the corner islands)
                    {'at': (-4562.2, 8682.4), 'drop': 125.0, 'box': 21.0, 'half': 17.5, 'len': 125, 'rels': [-90.0, 90.0], 'mouth': [34.0, 0.0],
                     'extra': [{'from': (-4532.66, 8685.07), 'to': (-4491.79, 8663.48), 'half': 15.5, 'len': 125, 'mouth': 22.0}],
                     'slips': [[[-4497.82, 8563.49], [-4500.92, 8605.67], [-4424.8, 8612.32]],
                               [[-4533.8, 8764.31], [-4516.4, 8716.76], [-4450.66, 8724.44]]]}, *CITY_JUNCTIONS],
    # 11.3 km: 德民路 meets 高楠公路 and our route turns left onto it; the other two arms go straight on from ours
    'surface': [SHUDE_GATE, HENGSHAN_T, jiabao_junction(*JIABAO), dazhong_minzu(False), {'at': (-8664.01, 5406.66), 'drop': 30.0, 'box': 19.0, 'paintBefore': 80.0, 'half': 0, 'len': 90, 'rels': [],
                 'extra': [{'from': (-8664.01, 5406.66), 'to': (-8728.08, 5442.73), 'half': 11.0, 'len': 90, 'mouth': 0.0, 'plain': True},
                           {'from': (-8666.86, 5407.52), 'to': (-8689.12, 5330.63), 'half': 11.6, 'len': 90, 'mouth': 0.0}]},
                *CITY_JUNCTIONS],
}


def reviewed_junctions(route_id, junctions, out, s, bearing_at):
    for J in REVIEWED_JUNCTIONS.get(route_id, []):
        i = min(range(len(out)), key=lambda k: math.hypot(out[k][0] - J['at'][0], out[k][1] - J['at'][1]))
        junctions = [j for j in junctions if abs(j['s'] - s[i]) > J['drop']]
        spec = []
        halves = J['half'] if isinstance(J['half'], list) else [J['half']] * len(J['rels'])
        mouths = J.get('mouth') or [0] * len(J['rels'])   # extra depth of the box before a street's crosswalk
        for rel, half, mouth in zip(J['rels'], halves, mouths):
            b = math.radians(bearing_at(i) + rel)
            spec.append({'x': J['at'][0], 'z': J['at'][1], 'dx': round(math.sin(b), 5), 'dz': round(-math.cos(b), 5), 'half': half, 'len': J['len'], **({'mouth': mouth} if mouth else {})})
        legs = list(J['rels'])
        for e in J.get('extra', []):   # a street with its own axis (from -> to, away from the junction)
            dx, dz = e['to'][0] - e['from'][0], e['to'][1] - e['from'][1]
            l = math.hypot(dx, dz)
            spec.append({'x': e['from'][0], 'z': e['from'][1], 'dx': round(dx / l, 5), 'dz': round(dz / l, 5), 'half': e['half'], 'len': e['len'], 'mouth': e['mouth'], **{k: True for k in ('plain', 'undrawn') if e.get(k)}})
            legs.append(round((math.degrees(math.atan2(dx, -dz)) - bearing_at(i) + 180) % 360 - 180, 1))
        junctions.append({'s': round(s[i], 1), 'kind': 'urban', 'legs': legs, 'legSpec': spec, 'size': len(spec) + 2,
                          'signal': True, 'box': J['box'], 'divided': True, 'slips': [{'pts': q, 'half': 2.75} for q in J.get('slips', [])], **({'paintBefore': J['paintBefore']} if J.get('paintBefore') else {})})
    return sorted(junctions, key=lambda j: j['s'])


def overhead_viaduct(route_id, out, samples, junction_s, cw=None):
    """Overhead viaducts above the route corridor: [{name, ref, width, height, pts: [[x, z, i, pier, ...], ...]}]."""
    path = ROOT / f'routes/source/{route_id}-viaduct.json'
    lon0, lat0 = samples['_origin']
    n = len(out)
    res = []
    if path.exists():
        CELL, grid = 50.0, {}
        for i, (x, z) in enumerate(out):
            grid.setdefault((int(x // CELL), int(z // CELL)), []).append(i)
        def nearest(x, z):
            best, bi = 1e18, None
            cx, cz = int(x // CELL), int(z // CELL)
            r = int(math.ceil(OVERHEAD_RANGE / CELL)) + 1
            for gx in range(cx - r, cx + r + 1):
                for gz in range(cz - r, cz + r + 1):
                    for i in grid.get((gx, gz), ()):
                        d = (out[i][0] - x) ** 2 + (out[i][1] - z) ** 2
                        if d < best:
                            best, bi = d, i
            return math.sqrt(best), bi
        def road(i, u):   # |u| range of the carriageway on that side (kerb to kerb)
            isl = samples['island'][i] if 'island' in samples else 0.0
            a = isl / 2 if isl > 0 else 0.0
            a, b = carriageway_edges(cw, i, 'own' if u >= 0 else 'opp', a + 0.35, a + 0.75 + samples['lanes'][i] * LANE_W['urban'] + samples['sep'][i])
            return a - 0.35, b
        ways = json.loads(path.read_text())['ways']
        for wid in sorted(ways, key=int):
            w = ways[wid]
            P = [project(lon, lat, lon0, lat0) for lon, lat in w['coordinates']]
            pts = []
            for a, b in zip(P, P[1:]):
                L = math.hypot(b[0] - a[0], b[1] - a[1])
                k = max(1, int(round(L / OVERHEAD_STEP)))
                pts += [(a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k) for j in range(k)]
            pts.append(P[-1])
            lanes = int(w['tags'].get('lanes', '2').split(';')[0])
            runs, cur = [], []
            for k, (x, z) in enumerate(pts):
                d, i = nearest(x, z)
                if i is None or d > OVERHEAD_RANGE:
                    if len(cur) > 1:
                        runs.append(cur)
                    cur = []
                    continue
                tx, tz = out[min(n - 1, i + 1)][0] - out[max(0, i - 1)][0], out[min(n - 1, i + 1)][1] - out[max(0, i - 1)][1]
                tl = math.hypot(tx, tz) or 1.0
                u = ((x - out[i][0]) * -tz + (z - out[i][1]) * tx) / tl
                near = [road(j, u) for j in (max(0, i - 1), i, min(n - 1, i + 1))]
                ra, rb = min(e[0] for e in near), max(e[1] for e in near)
                on_road = ra - 1.0 < abs(u) < rb + 1.0
                near_j = any(abs(samples_s(i) - js) < 30 for js in junction_s)
                pier = 1 if k % 8 == 0 and not on_road and not near_j else 0
                cur.append([round(x, 2), round(z, 2), i, pier])
            if len(cur) > 1:
                runs.append(cur)
            for r in runs:
                res.append({'name': '國道10號', 'ref': w['tags'].get('ref', ''), 'way': int(wid),
                            'width': lanes * OVERHEAD_LANE_W + OVERHEAD_SHOULDER, 'height': OVERHEAD_HEIGHT, 'pts': r})
    res.extend(minzu_overpass(route_id, out, samples, junction_s))
    return res


# 民族陸橋 (user 2026-12-20): main car viaduct along 民族一路 from 九如路口 over 凱旋一路 and
# 建國一路 down to 八德一路. Span length and heading come from OSM southbound & northbound main
# bridge ways (routes/source/minzu-overpass.json), aligned to the route's widened central median
# so the surface side roads flank the viaduct cleanly; width (14 m, 2+2 lanes), deck clearance
# (7.0 m) and ramp length (115 m each end) are MODEL APPROXIMATIONS.
MINZU_BRIDGE_WIDTH = 14.0
MINZU_BRIDGE_HEIGHT = 7.0
MINZU_BRIDGE_RAMP = 115.0
MINZU_ISLAND_WIDTH = 16.0
MINZU_ISLAND_Z = (15735.0, 16055.0)
MINZU_ISLAND_TAPER = 55.0


def minzu_overpass(route_id, out, samples, junction_s):
    """Build 民族陸橋 main viaduct above 民族一路 / 民族建國路口 for surface routes."""
    if route_id not in ('surface', 'surface-n10'):
        return []
    path = ROOT / 'routes/source/minzu-overpass.json'
    if not path.exists():
        return []
    lon0, lat0 = samples['_origin']
    ways = json.loads(path.read_text())['ways']
    def chain(ids, rev=False):
        pts = []
        for wid in ids:
            c = [project(lo, la, lon0, lat0) for lo, la in ways[wid]['coordinates']]
            if rev:
                c = list(reversed(c))
            if pts and math.hypot(pts[-1][0] - c[0][0], pts[-1][1] - c[0][1]) < 1.0:
                c = c[1:]
            pts.extend(c)
        return pts
    sb = chain(['243803587', '25725030', '25670370'])
    nb = chain(['309887493', '910673937', '25670362'], rev=True)
    # Resample both OSM carriageways by z from north ramp foot to south ramp foot and average
    def x_at_z(poly, zt):
        for (x0, z0), (x1, z1) in zip(poly, poly[1:]):
            if (z0 <= zt <= z1) or (z1 <= zt <= z0):
                t = (zt - z0) / ((z1 - z0) or 1.0)
                return x0 + (x1 - x0) * t
        return poly[0][0] if abs(zt - poly[0][1]) < abs(zt - poly[-1][1]) else poly[-1][0]
    z0 = 15722.5
    z1 = min(sb[-1][1], nb[-1][1])
    total_z = z1 - z0
    steps_n = max(2, int(round(total_z / OVERHEAD_STEP)))
    n = len(out)
    i_start = max(0, n - 800)
    # Compute the uniform lateral shift between the OSM bridge centreline and our route's 民族一路
    # centreline (caused by OSRM following the west surface side road), so the bridge sits squarely
    # inside the widened central median without shifting the route itself.
    x_shifts = []
    for zt in (15760.0, 15840.0, 15920.0, 16000.0):
        bx = 0.5 * (x_at_z(sb, zt) + x_at_z(nb, zt))
        bi = min(range(i_start, n), key=lambda i: abs(out[i][1] - zt))
        x_shifts.append(out[bi][0] - bx)
    dx_align = sum(x_shifts) / len(x_shifts)
    raw_pts = []
    for k in range(steps_n + 1):
        zt = z0 + total_z * k / steps_n
        xt = 0.5 * (x_at_z(sb, zt) + x_at_z(nb, zt)) + dx_align
        raw_pts.append((xt, zt))
    arc = [0.0]
    for a, b in zip(raw_pts, raw_pts[1:]):
        arc.append(arc[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    total_len = arc[-1]
    def nearest(px, pz):
        best, bi = 1e18, i_start
        for i in range(i_start, n):
            d = (out[i][0] - px) ** 2 + (out[i][1] - pz) ** 2
            if d < best:
                best, bi = d, i
        return math.sqrt(best), bi
    j_pts = [(out[min(n - 1, round(js / STEP))][0], out[min(n - 1, round(js / STEP))][1]) for js in junction_s]
    pts = []
    for k, (px, pz) in enumerate(raw_pts):
        d_end = min(arc[k], total_len - arc[k])
        t = min(1.0, max(0.0, d_end / MINZU_BRIDGE_RAMP))
        h = 0.03 + (MINZU_BRIDGE_HEIGHT - 0.03) * (t * t * (3.0 - 2.0 * t))
        _, i = nearest(px, pz)
        tx = out[min(n - 1, i + 1)][0] - out[max(0, i - 1)][0]
        tz = out[min(n - 1, i + 1)][1] - out[max(0, i - 1)][1]
        tl = math.hypot(tx, tz) or 1.0
        u = abs(((px - out[i][0]) * -tz + (pz - out[i][1]) * tx) / tl)
        isl = samples['island'][i] if 'island' in samples else 0.0
        outer = (isl / 2 + 0.35 if isl > 0 else 0.2) + 0.4 + samples['lanes'][i] * LANE_W['urban'] + samples['sep'][i]
        on_road = not (u < isl / 2 - 1.2 or u > outer + 1.2)
        near_j = any(math.hypot(px - jx, pz - jz) < 34.0 for jx, jz in j_pts)
        pier = 1 if (k % 8 == 0 and h >= 3.2 and not on_road and not near_j) else 0
        pts.append([round(px, 2), round(pz, 2), i, pier, round(h, 3)])
    return [{
        'name': '民族陸橋', 'ref': '台1線', 'way': 25670370,
        'width': MINZU_BRIDGE_WIDTH, 'height': MINZU_BRIDGE_HEIGHT,
        'ramp': True, 'pts': pts,
    }]


def samples_s(i):
    return i * STEP


def build_landmarks(route_id, out, s, lon0, lat0):
    path = ROOT / 'routes/source/landmarks-osm.json'
    if not path.exists():
        return []
    feats = json.loads(path.read_text())['features']
    n = len(out)
    def nearest(px, pz):
        best, bi = 1e18, 0
        for i in range(0, n, 2):
            d = (out[i][0] - px) ** 2 + (out[i][1] - pz) ** 2
            if d < best:
                best, bi = d, i
        for i in range(max(0, bi - 2), min(n, bi + 3)):
            d = (out[i][0] - px) ** 2 + (out[i][1] - pz) ** 2
            if d < best:
                best, bi = d, i
        return math.sqrt(best), bi
    result = []
    for fid, f in feats.items():
        tags = f['tags']
        name = tags.get('name', '')
        if name in LANDMARK_EXCLUDE:
            continue
        kind = landmark_kind(tags)
        pts = [project(lo, la, lon0, lat0) for lo, la in f['geom']]
        if len(pts) > 2 and pts[0] == pts[-1]:
            pts = pts[:-1]
        cx, cz = sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
        dc, ic = nearest(cx, cz)
        dmin = min(nearest(px, pz)[0] for px, pz in pts[::max(1, len(pts) // 12)]) if len(pts) > 1 else dc
        if dmin > LANDMARK_RANGE or dc > LANDMARK_RANGE + 200:
            continue
        i2 = min(n - 1, ic + 1); i1 = max(0, ic - 1)
        tx, tz = out[i2][0] - out[i1][0], out[i2][1] - out[i1][1]
        side = 1 if (cx - out[ic][0]) * -tz + (cz - out[ic][1]) * tx >= 0 else -1
        lv = 0
        m = re.match(r'\s*(\d+)', tags.get('building:levels') or '')
        if m:
            lv = int(m.group(1))
        elif re.match(r'\s*[\d.]+', tags.get('height') or ''):
            lv = max(1, round(float(re.match(r'\s*([\d.]+)', tags['height']).group(1)) / 3.2))
        item = {'id': fid, 'name': name, 'kind': kind, 's': round(s[ic], 1), 'side': side, 'dist': round(dc, 1),
                'levels': lv or LANDMARK_LEVELS.get(kind, 0)}
        if tags.get('station'):
            item['station'] = tags['station']
        if len(pts) >= 3:
            item['poly'] = [[round(x, 1), round(z, 1)] for x, z in pts]
        else:
            item['at'] = [round(pts[0][0], 1), round(pts[0][1], 1)]
        result.append(item)
    result.sort(key=lambda l: l['s'])
    return result


def rule_for(route_id, name):
    for key, kind, lanes, limit in RULES[route_id]:
        if key == name:
            return kind, lanes, limit
    return 'urban', 2, 50


def resample(points, attrs, step):
    """points: [(x,z)], attrs: per-point dict (attribute of the segment starting at it)."""
    out, out_attr = [points[0]], [attrs[0]]
    carry = 0.0
    for i in range(len(points) - 1):
        (ax, az), (bx, bz) = points[i], points[i + 1]
        seg = math.hypot(bx - ax, bz - az)
        if seg < 1e-9:
            continue
        d = step - carry
        while d <= seg:
            t = d / seg
            out.append((ax + (bx - ax) * t, az + (bz - az) * t))
            out_attr.append(attrs[i])
            d += step
        carry = seg - (d - step)
    if math.hypot(out[-1][0] - points[-1][0], out[-1][1] - points[-1][1]) > step * 0.3:
        out.append(points[-1]); out_attr.append(attrs[-1])
    else:
        out[-1] = points[-1]   # the route must end exactly on its end point (campus gate lines)
    return out, out_attr


def smooth(points, sigmas, step):
    """Variable-width Gaussian smoothing; endpoints are kept."""
    n = len(points)
    res = list(points)
    for i in range(1, n - 1):
        sg = sigmas[i]
        if sg <= 0:
            continue
        k = int(3 * sg / step)
        k = min(k, i, n - 1 - i)  # symmetric window keeps ends anchored
        if k <= 0:
            continue
        sx = sz = sw = 0.0
        for j in range(i - k, i + k + 1):
            w = math.exp(-0.5 * ((j - i) * step / sg) ** 2)
            sx += points[j][0] * w; sz += points[j][1] * w; sw += w
        res[i] = (sx / sw, sz / sw)
    return res


def blend(values, window):
    """Moving average (used to fade widths / sigmas between road kinds)."""
    n, out = len(values), []
    for i in range(n):
        a, b = max(0, i - window), min(n, i + window + 1)
        out.append(sum(values[a:b]) / (b - a))
    return out


def build(route_id):
    src = json.loads((ROOT / f'routes/source/{route_id}-osrm.json').read_text())
    route = src['routes'][0]
    steps = [s for leg in route['legs'] for s in leg['steps']]
    lon0, lat0 = FRAME_ORIGIN   # one frame for every route (user 2026-12-11: one map)

    pts, attrs = [], []
    for si, st in enumerate(steps):
        coords = st['geometry']['coordinates']
        if len(coords) < 2:
            continue
        name = st.get('name', '')
        ref = st.get('ref') or ''
        if name in NAME_ALIAS.get(route_id, {}):
            name = NAME_ALIAS[route_id][name]
            ref = attrs[-1]['ref'] if attrs else ref
        if not name and si > len(steps) // 2:
            name = ARRIVAL_NAME.get(route_id, '和平校區入口')
        kind, lanes, limit = rule_for(route_id, name)
        a = dict(step=si, name=name, ref=ref, kind=kind, lanes=lanes, limit=limit)
        for k, (lon, lat) in enumerate(coords):
            p = project(lon, lat, lon0, lat0)
            if pts and k == 0 and math.hypot(p[0] - pts[-1][0], p[1] - pts[-1][1]) < 0.01:
                attrs[-1] = a
                continue
            pts.append(p); attrs.append(a)

    if route_id in city.ROUTES:   # 中正一路 / 五福一路: one centre line for both 國道 routes (user 2026-12-22)
        pts, attrs = city.replace(route_id, pts, attrs, project, lon0, lat0)
    pts, attrs = gate_link.replace(route_id, pts, attrs, project, lon0, lat0)   # 校區聯絡道: one divided road (user 2026-12-22)
    fine, fine_attr = resample(pts, attrs, 1.0)
    sig_raw = [{'freeway': 45.0, 'ramp': 16.0, 'urban': 11.0}[a['kind']] for a in fine_attr]
    sig = blend(sig_raw, 30)
    sm = smooth(fine, sig, 1.0)
    sm = smooth(sm, [s * 0.5 for s in sig], 1.0)
    lane_n, lane_osm = lane_counts(route_id, sm, fine_attr, lon0, lat0)
    front = frontage(route_id, sm, fine_attr, lon0, lat0)
    lane_n = [f[1] + f[2] if f[0] else v for v, f in zip(lane_n, front)]
    lane_t = taper_lanes(lane_n, sm)
    lane_t = [a.get('cityLanes', v) for a, v in zip(fine_attr, lane_t)]
    # where the lane taper leaves no slow lane beside the fast ones, there is no separator
    front = [f if f[0] and lane_t[i] >= f[1] + 1 - 1e-6 else (None, 0, 0, 0.0) for i, f in enumerate(front)]
    fine_attr = [dict(a, lanes=lane_t[i], lanesFull=lane_n[i], lanesOsm=lane_osm[i], role=front[i][0], fast=front[i][1], sep=front[i][3])
                 for i, a in enumerate(fine_attr)]
    med_osm = median_osm(route_id, sm, fine_attr, lon0, lat0)
    fine_attr = [dict(a, median=a.get('cityIsland', med_osm[i])) for i, a in enumerate(fine_attr)]
    sm, align_d = align_carriageway(route_id, sm, fine_attr)
    sm, fine_attr = twin_snap(route_id, sm, fine_attr)
    sm, fine_attr = city.gate_bend(route_id, sm, fine_attr)
    sm, fine_attr = gate_link.mirror(route_id, sm, fine_attr)
    out, out_attr = resample(sm, fine_attr, STEP)
    out, out_attr = twin_corner(route_id, out, out_attr)

    n = len(out)
    lanes = blend([float(a['lanes']) for a in out_attr], 10)  # ~40 m width transitions
    freeway_w = blend([1.0 if a['kind'] == 'freeway' else 0.0 for a in out_attr], 12)

    # Roadside environment by latitude band (model approximation of land use).
    def env_at(i):
        x, z = out[i]
        lat = lat0 - math.degrees(z / R)
        north, south = ENV_LAT.get(route_id, ENV_LAT['highway'])
        if lat > north:
            return 'rural'
        if lat > south:
            return 'suburban'
        return 'urban'

    s = [i * STEP for i in range(n)]
    s[-1] = s[-2] + math.hypot(out[-1][0] - out[-2][0], out[-1][1] - out[-2][1])

    names, name_idx = [], {}
    def nid(a):
        key = (a['name'], a['ref'])
        if key not in name_idx:
            name_idx[key] = len(names)
            label = a['name'] or DEPART_NAME.get(route_id, '校區聯絡道')
            names.append({'name': label, 'ref': REF_LABEL_ROUTE.get(route_id, REF_LABEL).get(a['ref'], a['ref']), 'kind': a['kind'], 'limit': a['limit']})
            med = MEDIAN.get(route_id, {}).get(a['name'])
            if med:
                names[-1]['median'] = med
        return name_idx[key]

    limits, limit_src = real_limits(route_id, out, out_attr, lon0, lat0)
    if not limits:
        limits = [a['limit'] for a in out_attr]
        limit_src = [0] * n

    envs = ['rural', 'suburban', 'urban']
    samples = {
        'x': [round(p[0], 2) for p in out],
        'z': [round(p[1], 2) for p in out],
        'lanes': [round(v, 2) for v in lanes],
        'freeway': [round(v, 3) for v in freeway_w],
        'name': [nid(a) for a in out_attr],
        'env': [envs.index(env_at(i)) for i in range(n)],
        'limit': limits,
        'limitOsm': limit_src,
        'lanesOsm': [a['lanesOsm'] for a in out_attr],
        'fast': [a['fast'] for a in out_attr],
        'sep': [round(a['sep'], 2) for a in out_attr],
    }
    if MEDIAN_OSM.get(route_id) or route_id in ('surface', 'surface-n10') or route_id in city.ROUTES:   # per-sample planted median (OSM-measured, else the name's value)
        isl = [a['median'] if a.get('median') is not None else (MEDIAN.get(route_id, {}).get(a['name']) or 0.0)
               for a in out_attr]
        if route_id in ('surface', 'surface-n10'):
            # Widen the median beside 民族陸橋 (九如路口 to 建國路口) so both surface carriageways pass outside the 14 m viaduct.
            za, zb = MINZU_ISLAND_Z
            tp = MINZU_ISLAND_TAPER
            for i, a in enumerate(out_attr):
                if a['name'] != '民族一路':
                    continue
                z = out[i][1]
                if za - tp < z < zb + tp:
                    w0 = min(1.0, max(0.0, (z - (za - tp)) / tp))
                    w1 = min(1.0, max(0.0, ((zb + tp) - z) / tp))
                    w = min(w0, w1)
                    w = w * w * (3.0 - 2.0 * w)
                    isl[i] = max(isl[i], isl[i] + (MINZU_ISLAND_WIDTH - isl[i]) * w)
        # Keep per-sample median transitions smooth (<= 0.50 m per 4 m step) across road-name changes
        for i in range(1, len(isl)):
            if isl[i] > isl[i - 1] + 0.50:
                isl[i] = isl[i - 1] + 0.50
        for i in range(len(isl) - 2, -1, -1):
            if isl[i] > isl[i + 1] + 0.50:
                isl[i] = isl[i + 1] + 0.50
        samples['island'] = [round(v, 2) for v in isl]
    if ONEWAY_SPANS.get(route_id):   # only our carriageway is drawn here (see ONEWAY_SPANS)
        samples['oneway'] = [1 if any(a <= i * STEP <= b for a, b in ONEWAY_SPANS[route_id]) else 0 for i in range(n)]

    # --- ground: the shared terrain grid (routes/terrain.json, scripts/fetch-drive-terrain.py) ----------
    # Real elevation (SRTM; ~93 m at the Yanchao gate, ~55 m at 深中路, ~30 m on 橫山路, 6-15 m on
    # the Kaohsiung plain), the same field for every route and ramp, so shared places agree.
    field = [terrain_height(x, z) for x, z in out]
    # vertical curve along the road (ROAD_VCURVE m Gaussian, one-sided kernels kept symmetric at
    # the ends so the gate heights stay); the terrain beside the road blends into the grid
    ground_y = list(field)
    kv = int(3 * ROAD_VCURVE / STEP)
    for i in range(n):
        k = min(kv, i, n - 1 - i)
        if k <= 0:
            continue
        sv = sw = 0.0
        for j in range(i - k, i + k + 1):
            w = math.exp(-0.5 * ((j - i) * STEP / ROAD_VCURVE) ** 2)
            sv += field[j] * w; sw += w
        ground_y[i] = sv / sw
    # grade cap (ROAD_MAX_GRADE): forward then backward envelope keeping both ends (the gates)
    for rng_ in (range(1, n), range(n - 2, -1, -1)):
        for i in rng_:
            j = i - 1 if rng_.step == 1 else i + 1
            lim = ROAD_MAX_GRADE * STEP
            ground_y[i] = min(max(ground_y[i], ground_y[j] - lim), ground_y[j] + lim)
    samples['groundY'] = [round(v, 3) for v in ground_y]

    # --- vertical clearance profile above ground (viaducts & bridges) ----------------------
    level = ELEVATION.get(route_id, {})
    peaks = ELEVATION_PEAK.get(route_id, {})
    bridge = osm_values(route_id, out, out_attr, lon0, lat0, lambda t: bool(t.get('bridge')))
    win = int(VIADUCT_WINDOW / STEP)
    viaduct = []
    for i in range(n):
        # mainline samples only, so both freeway routes (one per carriageway side) agree on the deck
        # where one of them is on its ramp (user 2026-12-11: one map)
        known = [bridge[k] for k in range(max(0, i - win), min(n, i + win + 1)) if bridge[k] is not None and out_attr[k]['kind'] == 'freeway']
        viaduct.append(True if not known else sum(known) >= VIADUCT_SHARE * len(known))
    target = [0.0] * n
    for i, a in enumerate(out_attr):
        if a['kind'] == 'freeway':
            target[i] = level.get(a['name'], 6.0) if viaduct[i] else 0.0
        elif a['name'] in peaks and a['kind'] == 'urban':
            # Keep bridge ramps inside the bridge span so adjacent intersections stay at ground level.
            margin = 7
            if i >= margin and i < n - margin and out_attr[i - margin]['name'] == a['name'] and out_attr[i + margin]['name'] == a['name']:
                target[i] = peaks[a['name']]
    isl_ = samples.get('island') or [0.0] * n
    own_u = [own_lane_centre('urban', samples['lanes'][i], isl_[i]) if a['kind'] == 'urban' else 0.0 for i, a in enumerate(out_attr)]
    overpass = osm_values(route_id, out, out_attr, lon0, lat0,
                          lambda t: int(t.get('layer', '0')) if t.get('bridge') and str(t.get('layer', '0')).lstrip('-').isdigit() and int(t.get('layer', '0')) >= 1 else 0,
                          offset=own_u)
    overpass_spans = []
    before, after = OVERPASS_APPROACH.get(route_id, (0.0, 0.0))
    i = 0
    while i < n:
        if not overpass[i] or out_attr[i]['kind'] != 'urban' or out_attr[i]['name'] in peaks:
            i += 1; continue
        j = i
        while j < n and overpass[j] and out_attr[j]['kind'] == 'urban':
            j += 1
        if (j - i) * STEP >= OVERPASS_MIN and not any(out_attr[k]['name'] in peaks for k in range(i, j)):
            a0, a1 = (i + 2, j - 2) if not before else (i, j - 2)
            for k in range(a0, a1):   # keep the ends (and the vertical curve) inside the span
                target[k] = max(target[k], OVERPASS_HEIGHT * overpass[k])
            # approach ramps outside the tagged span (OVERPASS_APPROACH): pull the start up
            for k in range(max(0, i - int(before / STEP)), i):
                target[k] = max(target[k], target[i] - GRADE * (i - k) * STEP)
            for k in range(j, min(n, j + int(after / STEP))):
                target[k] = max(target[k], target[j - 3] - GRADE * (k - j + 3) * STEP)
            overpass_spans.append((max(0, i - int(before / STEP)) * STEP, (min(n, j + int(after / STEP)) - 1) * STEP))
        i = j
    i = 0
    while i < n:  # ramps: interpolate between the levels on either side (+ optional peak)
        if out_attr[i]['kind'] != 'ramp':
            i += 1; continue
        j = i
        while j < n and out_attr[j]['kind'] == 'ramp':
            j += 1
        y0 = target[i - 1] if i > 0 else 0.0
        y1 = target[j] if j < n else 0.0
        for k in range(i, j):
            f = (k - i) / max(1, j - 1 - i)
            target[k] = y0 + (y1 - y0) * f
            pk = peaks.get(out_attr[k]['name'])
            if pk is not None:
                target[k] = max(target[k], pk)
        i = j
    elev = list(target)
    for i in range(1, n):          # pull-down envelope: never steeper than GRADE
        elev[i] = min(elev[i], elev[i - 1] + GRADE * STEP)
    for i in range(n - 2, -1, -1):
        elev[i] = min(elev[i], elev[i + 1] + GRADE * STEP)
    elev = blend(elev, 6)          # ~50 m vertical curves
    elev = [0.0 if target[i] == 0 and out_attr[i]['kind'] == 'urban' and v < 0.05 else max(0.0, v) for i, v in enumerate(elev)]
    samples['y'] = [round(ground_y[i] + elev[i], 3) for i in range(n)]
    twin_heights(route_id, out, out_attr, samples)
    strip_heights(route_id, out, out_attr, samples)
    gate_link.bridge(route_id, [p[0] for p in out], [p[1] for p in out], samples['y'], samples['groundY'])   # over 面埔前溪

    # --- junctions from OSRM intersections (real locations and leg bearings) --------------
    def bearing_at(i, span=2):
        a, b = max(0, i - span), min(n - 1, i + span)
        dx, dz = out[b][0] - out[a][0], out[b][1] - out[a][1]
        return math.degrees(math.atan2(dx, -dz)) % 360

    def ang_diff(a, b):
        return abs((a - b + 180) % 360 - 180)

    def clean_urban_legs(i, abs_bearings):
        """Drop legs aligned with our own local incoming/outgoing road and deduplicate near-parallel branches."""
        fwd = bearing_at(i)
        # Local road directions ~16 m before and after the junction (avoids false hits from a previous turn)
        b_in = bearing_at(max(0, i - 4), 2)
        b_out = bearing_at(min(n - 1, i + 4), 2)
        own_back = (b_in + 180) % 360
        kept = []
        for b in abs_bearings:
            if ang_diff(b, own_back) < 26 or ang_diff(b, b_out) < 26:
                continue
            if any(ang_diff(b, kb) < 28 for kb in kept):
                continue
            kept.append(b)
        return [round((b - fwd + 180) % 360 - 180, 1) for b in kept]

    transitions = [i for i in range(1, n) if out_attr[i]['kind'] != out_attr[i - 1]['kind']]
    junctions = []
    for si, st in enumerate(steps):
        for x in st.get('intersections', []):
            if len(x['bearings']) < 3:
                continue
            px, pz = project(*x['location'], lon0, lat0)
            best, bd = None, 25.0
            for i in range(n):
                d = math.hypot(out[i][0] - px, out[i][1] - pz)
                if d < bd:
                    best, bd = i, d
            if best is None or best < 3 or best > n - 4:
                continue
            kind = out_attr[best]['kind']
            fwd = bearing_at(best)
            is_turn = st['maneuver']['location'] == x['location'] and st['maneuver']['type'] in ('turn', 'end of road')
            raw_b = [b for k, b in enumerate(x['bearings']) if k != x.get('in') and k != x.get('out')]
            if kind == 'urban':
                legs = clean_urban_legs(best, raw_b)
                # At a Y-turn (e.g. 建國一路 turning south onto 和平一路 while 建國一路 continues SE),
                # the continuing leg can be <25 deg from the mid-curve tangent at `best`; step 1-3 samples
                # along the turn where the outgoing tangent separates cleanly from the continuation.
                if is_turn and all(abs(math.sin(math.radians(r))) < 0.42 for r in legs):
                    for delta in (1, -1, 2, -2, 3):
                        cand = best + delta
                        if 3 <= cand <= n - 4:
                            clegs = clean_urban_legs(cand, raw_b)
                            if any(abs(math.sin(math.radians(r))) >= 0.48 for r in clegs):
                                best, legs = cand, clegs
                                break
            else:
                legs = [round((b - fwd + 180) % 360 - 180, 1) for b in raw_b]
            if not legs:
                continue
            # drive-world.js draws no branch closer than ~25 deg to the road (|sin| < 0.42) and drops a
            # junction left without one; drop it here too so its signal does not suppress the next one
            if kind == 'urban' and all(abs(math.sin(math.radians(r))) < 0.42 for r in legs):
                continue
            # User 2026-12-11: Yanchao's campus access road (校區聯絡道 / 燕巢校區入口) has no
            # intermediate public cross streets between the campus gate and turning onto 深中路.
            road_label = out_attr[best]['name'] or DEPART_NAME.get(route_id, '校區聯絡道')
            if kind == 'urban' and road_label in ('校區聯絡道', '燕巢校區入口') and not is_turn:
                continue
            if kind == 'urban':
                if any(abs(s[best] - j['s']) < 14 for j in junctions):
                    continue
                junctions.append({'s': round(s[best], 1), 'kind': 'urban', 'legs': legs, '_abs': raw_b, 'turn': is_turn, 'size': len(x['bearings'])})
            elif kind == 'freeway' and min((abs(s[best] - s[t]) for t in transitions), default=1e9) > 120:
                junctions.append({'s': round(s[best], 1), 'kind': 'interchange', 'legs': legs, 'size': len(x['bearings'])})
    junctions.sort(key=lambda j: j['s'])
    # Merge split divided-road intersections across a sharp turn (e.g. 民族建國路口 has two 6-way OSM
    # nodes 44 m apart across the ~60 deg turn from 民族一路 onto 建國一路) into one clean 4-way junction.
    merged = []
    idx = 0
    while idx < len(junctions):
        j = junctions[idx]
        if (idx + 1 < len(junctions) and j['kind'] == 'urban' and junctions[idx + 1]['kind'] == 'urban'
                and junctions[idx + 1]['s'] - j['s'] < 55.0):
            j2 = junctions[idx + 1]
            i1 = min(n - 1, round(j['s'] / STEP))
            i2 = min(n - 1, round(j2['s'] / STEP))
            turn_ang = ang_diff(bearing_at(max(0, i1 - 8), 4), bearing_at(min(n - 1, i2 + 8), 4))
            if turn_ang > 35.0 and (j['size'] >= 5 or j2['size'] >= 5):
                im = (i1 + i2) // 2
                # Prefer bearings from the later (straighter cross-street) node first when deduplicating
                comb_b = list(j2.get('_abs', [])) + list(j.get('_abs', []))
                # At a split turn, widen deduplication slightly (35 deg) so skewed ramp/carriageway legs collapse to one
                fwd = bearing_at(im)
                b_in = bearing_at(max(0, i1 - 10), 4)
                b_out = bearing_at(min(n - 1, i2 + 10), 4)
                own_back = (b_in + 180) % 360
                kept = []
                for b in comb_b:
                    if ang_diff(b, own_back) < 35 or ang_diff(b, b_out) < 35:
                        continue
                    if any(ang_diff(b, kb) < 35 for kb in kept):
                        continue
                    kept.append(b)
                legs = [round((b - fwd + 180) % 360 - 180, 1) for b in kept]
                legs = [r for r in legs if abs(math.sin(math.radians(r))) >= 0.42]
                if legs:
                    merged.append({'s': round(s[im], 1), 'kind': 'urban', 'legs': legs, 'turn': True, 'size': max(4, len(legs) + 2)})
                idx += 2
                continue
        j.pop('_abs', None)
        merged.append(j)
        idx += 1
    junctions = merged
    if route_id in ('surface', 'surface-n10'):
        for j in junctions:
            if j['kind'] != 'urban':
                continue
            ji = min(n - 1, round(j['s'] / STEP))
            jz = out[ji][1]
            # 民族建國路口: align 民族二路 south leg to OSM heading (~184.3 deg) and extend 220 m so
            # 民族陸橋's south ramp (landing at z≈16236) connects flush onto 民族二路's paved road.
            if 16060 <= jz <= 16125 and len(j['legs']) == 2:
                fwd = bearing_at(ji)
                south_rel = round((184.3 - fwd + 180) % 360 - 180, 1)
                lens = []
                new_legs = []
                for r in j['legs']:
                    ab = (fwd + r) % 360
                    if ang_diff(ab, 184.3) < 25:
                        new_legs.append(south_rel)
                        lens.append(220)
                    else:
                        new_legs.append(r)
                        lens.append(64)
                j['legs'] = new_legs
                j['legLengths'] = lens
            # 河北一路 (z≈16379, OSM way 83790366 oneway=yes NW 315 deg) & 河南路 (z≈16415, OSM way 83790351 oneway=yes SE 135 deg)
            elif 16368 <= jz <= 16395:
                j['oneway'] = True
                j['onewayDir'] = 315
            elif 16400 <= jz <= 16430:
                j['oneway'] = True
                j['onewayDir'] = 135
    for a0, a1 in overpass_spans:
        on = [j['s'] for j in junctions if a0 <= j['s'] <= a1 and elev[min(n - 1, round(j['s'] / STEP))] > 0.05]
        if on:
            raise SystemExit(f'{route_id}: junctions {on} on the raised overpass {a0:.0f}-{a1:.0f} m')
    last_signal = -1e9
    for j in junctions:
        if j['kind'] != 'urban':
            continue
        want = j['size'] >= 4 or j.pop('turn', False)
        j.pop('turn', None)
        j['signal'] = bool(want and j['s'] - last_signal >= SIGNAL_SPACING)
        if j['signal']:
            last_signal = j['s']
    for j in junctions:
        j.pop('turn', None)

    # --- mainline continuing past our diverge / arriving before our merge ------------------
    def tangent_at(i):
        a, b = max(0, i - 3), min(n - 1, i + 3)
        dx, dz = out[b][0] - out[a][0], out[b][1] - out[a][1]
        l = math.hypot(dx, dz) or 1
        return dx / l, dz / l
    if route_id in city.ROUTES:
        old = ROOT / f'routes/{route_id}/route.json'
        junctions = city.keep_junctions(json.loads(old.read_text()) if old.exists() else None, out, s, junctions)
        junctions += city.junctions(route_id, out, s, bearing_at)
        junctions.sort(key=lambda j: j['s'])
    if route_id in ('surface', 'surface-n10'):
        # the 4 m sampling shifts when the line changes elsewhere and the OSRM filter then drops a
        # junction or two far away: committed junctions stay (re-measured along the new line)
        old = ROOT / f'routes/{route_id}/route.json'
        junctions = gate_link.restore_junctions(json.loads(old.read_text()) if old.exists() else None, out, s, junctions)
    junctions = reviewed_junctions(route_id, junctions, out, s, bearing_at)
    ghosts = []
    for i in transitions:
        a, b = out_attr[i - 1], out_attr[i]
        if a['kind'] == 'freeway' and b['kind'] == 'ramp':
            mode, k, src = 'continue', max(0, i - 10), a
        elif a['kind'] == 'ramp' and b['kind'] == 'freeway':
            mode, k, src = 'approach', min(n - 1, i + 10), b
        else:
            continue
        tx, tz = tangent_at(k)
        # Anchor on the mainline's road centre: inside the ~120 m carriageway-alignment blend the
        # transition sample sits between the mainline centre and the ramp, so extend the centre
        # line from a sample beyond the blend along its tangent instead.
        far = max(0, min(n - 1, i - 40 if mode == 'continue' else i + 40))
        ftx, ftz = tangent_at(far)
        gx, gz = out[far][0] + ftx * (s[i] - s[far]), out[far][1] + ftz * (s[i] - s[far])
        ghosts.append({'s': round(s[i], 1), 'mode': mode, 'x': round(gx, 2), 'z': round(gz, 2), 'tx': round(tx, 5), 'tz': round(tz, 5),
                       'y': round(samples['y'][i], 2), 'groundY': round(samples['groundY'][i], 2), 'lanes': src['lanesFull'], 'length': GHOST_LENGTH, 'name': src['name']})

    # Sections (first sample of each new road name) for HUD and street signs.
    sections = []
    for i, a in enumerate(out_attr):
        if not sections or sections[-1]['name'] != samples['name'][i]:
            sections.append({'s': round(s[i], 1), 'name': samples['name'][i]})

    signs = []
    for step_name, lines in EXIT_SIGNS.get(route_id, []):
        start = next((i for i, a in enumerate(out_attr) if a['name'] == step_name), None)
        if start is None:
            continue
        for before in (1500, 500):
            if s[start] - before > 0:
                signs.append({'s': round(s[start] - before, 1), 'kind': 'gantry', 'lines': lines, 'distance': f'{before/1000:g} km' if before >= 1000 else f'{before} m'})
        signs.append({'s': round(s[start], 1), 'kind': 'exit', 'lines': lines})
    for sec in sections[1:]:
        nm = names[sec['name']]
        if nm['kind'] == 'urban':
            signs.append({'s': sec['s'], 'kind': 'street', 'lines': [nm['name']]})
    signs.sort(key=lambda g: g['s'])

    # Reverse-direction signs: gantries + street signs at section far ends.
    north_signs = []
    for step_name, lines in NORTH_EXIT_SIGNS.get(route_id, []):
        end_i = next((i for i in range(n - 1, -1, -1) if out_attr[i]['name'] == step_name), None)
        if end_i is None:
            continue
        for before in (1500, 500):
            if s[end_i] + before < s[-1]:
                north_signs.append({'s': round(s[end_i] + before, 1), 'kind': 'gantry', 'lines': lines, 'distance': f'{before/1000:g} km' if before >= 1000 else f'{before} m'})
        north_signs.append({'s': round(s[end_i], 1), 'kind': 'exit', 'lines': lines})
    for idx_s in range(len(sections) - 1):
        sec = sections[idx_s]
        nxt = sections[idx_s + 1]
        nm = names[sec['name']]
        if nm['kind'] == 'urban' and nm['name'] != ARRIVAL_NAME.get(route_id):
            north_signs.append({'s': nxt['s'], 'kind': 'street', 'lines': [nm['name']]})
    north_signs.sort(key=lambda g: g['s'], reverse=True)

    result = {
        'version': 3,
        'id': route_id,
        'title': ROUTE_TITLE.get(route_id, route_id),
        'origin': [lon0, lat0],
        'frame': 'common drive frame: local tangent plane at the Yanchao gate (origin), x east, z south, metres; ground samples.groundY from routes/terrain.json, road height samples.y (model)',
        'step': STEP,
        'length': round(s[-1], 1),
        'source': 'routes/source/%s-osrm.json (OSRM, © OpenStreetMap contributors, ODbL 1.0)' % route_id,
        'approximation': 'Smoothed line, lanes, widths, limits, terrain and roadside environment are model approximations, not surveyed.',
        'names': names,
        'sections': sections,
        'signs': signs,
        'northSigns': north_signs,
        'junctions': junctions,
        'ghosts': ghosts,
        'gore': GORE,
        'elevation': 'shared ground grid routes/terrain.json (Mapzen Terrarium / USGS SRTM, smoothed) + freeway viaducts %s where OSM tags most of +-%g m as bridge (else on the ground), ramp/bridge peaks %s, max ramp grade %.1f%%' % (ELEVATION.get(route_id), VIADUCT_WINDOW, ELEVATION_PEAK.get(route_id), GRADE * 100),
        'campusLinks': campus_links(route_id, out, lon0, lat0),
        'landmarks': build_landmarks(route_id, out, s, lon0, lat0),
        'scooterPaths': scooter_paths(route_id, out, s, lanes, out_attr, elev, lon0, lat0),
        'landmarkSource': 'routes/source/landmarks-osm.json (api.openstreetmap.org, © OpenStreetMap contributors, ODbL 1.0); models are generic per kind (model approximation)',
        'samples': samples,
    }
    cw = carriageways(route_id, samples, out_attr)
    if cw:
        result['carriageways'] = cw
    samples['_origin'] = (lon0, lat0)
    over = overhead_viaduct(route_id, out, samples, [j['s'] for j in junctions], cw)
    del samples['_origin']
    if over:
        result['overhead'] = over
        srcs = []
        if (ROOT / f'routes/source/{route_id}-viaduct.json').exists():
            srcs.append(f'routes/source/{route_id}-viaduct.json')
        if any(o.get('name') == '民族陸橋' for o in over):
            srcs.append('routes/source/minzu-overpass.json')
        result['overheadSource'] = ('%s (api.openstreetmap.org, © OpenStreetMap contributors, ODbL 1.0); '
                                    'deck height and width are model approximations' % ' + '.join(srcs))
    out_dir = ROOT / 'routes' / route_id
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / 'route.json').write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f'{route_id}: {len(result["landmarks"])} landmarks')
    print(f'{route_id}: {n} samples, {s[-1]/1000:.2f} km, {len(names)} names, {len(signs)} signs, {len(junctions)} junctions ({sum(1 for j in junctions if j.get("signal"))} signals), {len(ghosts)} ghosts, max clearance {max(elev):.1f} m')


if __name__ == '__main__':
    for rid in (sys.argv[1:] or ['highway']):
        build(rid)

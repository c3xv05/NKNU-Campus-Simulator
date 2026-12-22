"""中正一路 → 五福一路 of the two 國道 routes (user 2026-12-22: 合併中正一路並重整這幾個路口).

OSM draws both roads as two one-way ways 9-22 m apart and OSRM follows the one we drive on, so
國道 and 國道北上 each drew a full two-way road beside the other. Here both routes take ONE centre
line, the middle of the two OSM carriageways (routes/source/zhongzheng-wufu-osm.json), with the
same lanes and planted median as a function of the position along it; 國道北上 drives it the other
way. The junctions are a reviewed list (OSM street bearings, NLSC 2024 orthophoto for the zebra
crossings and signals) instead of the OSRM intersections. Lanes, widths and medians are model
approximations; 中正地下道 and the light rail are not modelled.
"""
import json, math
from pathlib import Path

SRC = Path(__file__).resolve().parents[1] / 'routes/source/zhongzheng-wufu-osm.json'
ROADS = ('中正一路', '五福一路')
ROUTES = ('highway', 'highway-north')
X_RAMP_S, X_RAMP_N = -7014.0, -6960.0    # 國道 comes down here / 國道北上 goes up here
BEND = (-8446.0, -8528.0)                # x: one curve across the 中正 × 五福 × 凱旋 junction
NAME_X = -8482.0                         # 中正一路 | 五福一路
LANES = 4                                # per direction on 中正一路 (NLSC 2024 orthophoto, ~28 m kerb to kerb)
LANES_WUFU = 2
LANES_RAMP = 3
LANE_W = 3.3
ISLAND_MIN = 1.2
GATE_TURN = (-8673.6, 17369.0)           # the turn from 和平一路 into the campus
GATE_LENGTH = 60.0                       # m from the Heping gate where 國道北上 takes 國道's own bend

# (x, z) = where the street meets 中正 / 五福 in OSM (moved onto the centre line along its bearing);
# bearing clockwise from north, away from the junction; half = half road width.
# box = zebra crossings before / after the junction centre (m, along the road, orthophoto);
# `minor`: an unsignalled side street, the planted median stays closed.
def _leg(x, z, brg, half=7.2, length=64, oneway=0, start=0, corner=None):
    leg = {'x': x, 'z': z, 'brg': brg, 'half': half, 'len': length}
    if oneway: leg['oneway'] = oneway     # 1 = away from the junction, -1 = towards it
    if start: leg['start'] = start        # m from the centre where its kerbs and zebra begin
    if corner is not None: leg['corner'] = corner   # m of our sidewalk opened beside the street (default 3); the corner is paved
    return leg

JUNCTIONS = [
    {'name': '體育場路', 'at': (-7171, 17175), 'legs': [_leg(-7171, 17185, 200, 5.0)], 'minor': True},
    {'name': '建民路', 'at': (-7271, 17137), 'legs': [_leg(-7271, 17126, 20, 5.0)], 'minor': True},
    {'name': '輔仁路', 'at': (-7382, 17096), 'legs': [_leg(-7377, 17088, 19), _leg(-7388, 17106, 200)], 'signal': True},
    {'name': '巷', 'at': (-7460, 17068), 'legs': [_leg(-7460, 17078, 200, 3.5)], 'minor': True},
    {'name': '175巷／206巷', 'at': (-7586, 17023), 'legs': [_leg(-7596, 17029, 195, 3.5), _leg(-7576, 17017, 18, 3.5)], 'minor': True},
    {'name': '正言路', 'at': (-7691, 16985), 'legs': [_leg(-7684, 16979, 18), _leg(-7699, 16991, 200)], 'signal': True},
    {'name': '福德二路／福德三路', 'at': (-7855, 16921), 'legs': [_leg(-7853, 16913, 12), _leg(-7858, 16931, 196)], 'signal': True},
    {'name': '巷', 'at': (-8014, 16912), 'legs': [_leg(-8014, 16921, 182, 3.5)], 'minor': True},
    {'name': '建民路325巷', 'at': (-8155, 16901), 'legs': [_leg(-8155, 16891, 14, 3.5)], 'minor': True},
    {'name': '福安路', 'at': (-8200, 16899), 'legs': [_leg(-8200, 16910, 183)], 'signal': True},
    # 中正 × 大順 × 河北 × 河南: zebras at x -8280 and -8345 on the orthophoto
    {'name': '大順三路', 'at': (-8312, 16893), 'box': 30.0, 'signal': True,
     'legs': [_leg(-8318, 16881, 322, 5.0), _leg(-8301, 16905, 148, 5.0, oneway=1),
              _leg(-8306, 16882, 37, 8.5), _leg(-8331, 16903, 151, 5.0, oneway=1)]},
    # 中正 × 五福 × 凱旋 × 中正二路: zebras at x -8463 and -8515
    {'name': '凱旋路', 'at': (-8486, 16887), 'box': 27.0, 'signal': True,
     'legs': [_leg(-8484, 16871, 342), _leg(-8477, 16891, 160), _leg(-8519, 16878, 274, 7.2, 110, start=52)]},
    {'name': '同慶路93巷', 'at': (-8630, 16939), 'legs': [_leg(-8629, 16942, 162, 3.5, oneway=1)], 'minor': True},
    {'name': '五福一路41巷', 'at': (-8655, 16948), 'legs': [_leg(-8654, 16951, 161, 3.5, oneway=1)], 'signal': True},
    # 五福 × 和平: its other two arms are drawn by the surface routes along 和平一路
    {'name': '和平一路', 'at': (-8799, 16997), 'legs': [_leg(-8802, 16997, 251), _leg(-8802, 16997, 342)], 'signal': True, 'skipStub': True, 'box': 19.0},
    # 和平 × 同慶路 beside the campus' north-west corner: ~9 m street between 蘭苑／芝心樓 and the shops
    # (NLSC 2024 orthophoto, zebras ~10 m either side); west is only the 文化中心 car park entrance (OSM service)
    {'name': '同慶路', 'at': (-8729, 17221), 'box': 12.0, 'signal': True, 'legs': [_leg(-8702, 17211, 70.2, 4.5), _leg(-8740, 17225, 250.6, 3.5)]},
    # 和平校門 (user 2026-12-22): 和平一路 runs straight on south, the routes turn off it to the gate
    {'name': '和平校門', 'at': GATE_TURN, 'box': 15.8, 'legs': [_leg(-8677.6, 17368.6, 160.7, 5.6, corner=2.2)], 'signal': True},
]
# 高雄交流道: every arm is an OSM ramp / connector strip or the other route
RAMP_JUNCTIONS = {
    'highway': [{'name': '高雄交流道', 'at': (-7019, 17228), 'legs': [_leg(-7014, 17230, 109), _leg(-7014, 17230, 179)], 'signal': True, 'skipStub': True, 'box': 17.0}],
    'highway-north': [{'name': '高雄交流道', 'at': (-7022, 17227), 'legs': [_leg(-7014, 17230, 359), _leg(-7014, 17230, 179)], 'signal': True, 'skipStub': True, 'box': 22.0},
                      {'name': '高雄交流道', 'at': (-6963, 17247), 'legs': [_leg(-6963, 17247, 109), _leg(-6963, 17247, 179)], 'signal': False, 'skipStub': True, 'box': 17.0}],
}


def _nearest(P, x, z):
    best = None
    for (ax, az), (bx, bz) in zip(P, P[1:]):
        dx, dz = bx - ax, bz - az
        f = max(0.0, min(1.0, ((x - ax) * dx + (z - az) * dz) / ((dx * dx + dz * dz) or 1.0)))
        q = (ax + dx * f, az + dz * f)
        d = math.hypot(q[0] - x, q[1] - z)
        if best is None or d < best[0]:
            best = (d, q)
    return best


def _middle(west, east):
    """Points every ~5 m of the westbound carriageway, moved halfway to the eastbound one: (x, z, distance)."""
    out = []
    for (ax, az), (bx, bz) in zip(west, west[1:]):
        n = max(1, round(math.hypot(bx - ax, bz - az) / 5))
        for k in range(n):
            x, z = ax + (bx - ax) * k / n, az + (bz - az) * k / n
            d, q = _nearest(east, x, z)
            out.append(((x + q[0]) / 2, (z + q[1]) / 2, d))
    d, q = _nearest(east, *west[-1])
    return out + [((west[-1][0] + q[0]) / 2, (west[-1][1] + q[1]) / 2, d)]


def _smooth(v, w):
    return [sum(v[max(0, i - w):i + w + 1]) / len(v[max(0, i - w):i + w + 1]) for i in range(len(v))]


def centre_line(project, lon0, lat0):
    """[(x, z, name, lanes, island)] from the 國1 ramps to 和平一路."""
    src = {r['name']: r for r in json.loads(SRC.read_text())['roads']}
    mids = {}
    for nm in ROADS:
        P = {k: [project(lo, la, lon0, lat0) for lo, la in src[nm][k]['coordinates']] for k in ('west', 'east')}
        mids[nm] = _middle(P['west'], P['east'])
    zz = [p for p in mids['中正一路'] if BEND[0] <= p[0] <= X_RAMP_N]
    wf = [p for p in mids['五福一路'] if p[0] <= BEND[1]]
    # carriageway distance: the ways converge at junction nodes, so average over +-60 m
    D = _smooth([p[2] for p in zz], 12)
    x = _smooth([p[0] for p in zz], 4); z = _smooth([p[1] for p in zz], 4)
    line = [(x[i] if 4 <= i < len(zz) - 4 else zz[i][0], z[i] if 4 <= i < len(zz) - 4 else zz[i][1], D[i]) for i in range(len(zz))]
    a, b = line[-1], wf[0]
    ta = (line[-1][0] - line[-8][0], line[-1][1] - line[-8][1]); tb = (wf[7][0] - wf[0][0], wf[7][1] - wf[0][1])
    L = math.hypot(b[0] - a[0], b[1] - a[1])
    ta = [v / math.hypot(*ta) * L for v in ta]; tb = [v / math.hypot(*tb) * L for v in tb]
    for k in range(1, 20):   # Hermite curve across the junction
        t = k / 20
        h = (2 * t ** 3 - 3 * t * t + 1, t ** 3 - 2 * t * t + t, -2 * t ** 3 + 3 * t * t, t ** 3 - t * t)
        line.append((h[0] * a[0] + h[1] * ta[0] + h[2] * b[0] + h[3] * tb[0], h[0] * a[1] + h[1] * ta[1] + h[2] * b[1] + h[3] * tb[1], a[2]))
    line += wf
    ramp = lambda v, v0, v1: max(0.0, min(1.0, (v - v0) / (v1 - v0)))
    out = []
    for px, pz, d in line:
        name = ROADS[0] if px > NAME_X else ROADS[1]
        if name == ROADS[0]:
            # 國道 lands on the full width; 國道北上 narrows towards its ramp east of there
            lanes = LANES_RAMP + (LANES - LANES_RAMP) * ramp(-px, 6960, 7010)
            isl = max(ISLAND_MIN, d - 0.7 - LANES * LANE_W) * min(ramp(-px, 7050, 7110), ramp(px, -8482, -8430))
        else:   # the four lanes of the junction run out over the first ~100 m of 五福一路
            lanes = LANES - (LANES - LANES_WUFU) * ramp(-px, 8520, 8620)
            isl = 0.0
        out.append((px, pz, name, lanes, isl))
    return out


def replace(route_id, pts, attrs, project, lon0, lat0):
    """The raw route points with everything named 中正一路 / 五福一路 replaced by the shared line."""
    on = [i for i, a in enumerate(attrs) if a['name'] in ROADS]
    i0, i1 = on[0], on[-1]
    line = centre_line(project, lon0, lat0)
    if route_id == 'highway':
        line = [p for p in line if p[0] <= X_RAMP_S]
    else:
        line = line[::-1]
    A = {nm: next(a for a in attrs if a['name'] == nm) for nm in ROADS}
    mid = [(p[0], p[1]) for p in line]
    mat = [dict(A[p[2]], lanes=p[3], cityLanes=p[3], cityIsland=p[4]) for p in line]
    head, ha = pts[:i0], attrs[:i0]
    tail, ta = pts[i1 + 1:], attrs[i1 + 1:]
    # drop neighbours within 6 m of the new ends (junction nodes of the replaced carriageway)
    while head and math.hypot(head[-1][0] - mid[0][0], head[-1][1] - mid[0][1]) < 6:
        head.pop(); ha.pop()
    while tail and math.hypot(tail[0][0] - mid[-1][0], tail[0][1] - mid[-1][1]) < 6:
        tail.pop(0); ta.pop(0)
    return head + mid + tail, ha + mat + ta


def gate_bend(route_id, points, attrs):
    """國道北上 leaves the Heping gate on 國道's bend, driven the other way (its own OSRM line wiggled up to
    6 m off it, so the corner and its sidewalks were drawn twice). points: ~1 m apart, after twin_snap."""
    if route_id != 'highway-north':
        return points, attrs
    T = json.loads((SRC.parents[1] / 'highway/route.json').read_text())['samples']
    P = list(zip(T['x'], T['z']))[::-1]
    bend, d = [P[0]], 0.0
    for a, b in zip(P, P[1:]):
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        n = max(1, round(L))
        bend += [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(1, n + 1)]
        d += L
        if d >= GATE_LENGTH:
            break
    near = lambda q, m: min(range(m), key=lambda k: math.hypot(points[k][0] - q[0], points[k][1] - q[1]))
    m = min(len(points), 200)
    cut = near(bend[-1], m)
    return bend[:-1] + points[cut:], [dict(attrs[near(q, m)], twin=1.0) for q in bend[:-1]] + attrs[cut:]


def junctions(route_id, out, s, bearing_at):
    """The reviewed junction list as route.json junctions, by distance along this route."""
    res = []
    for J in RAMP_JUNCTIONS[route_id] + JUNCTIONS:
        i = min(range(len(out)), key=lambda k: math.hypot(out[k][0] - J['at'][0], out[k][1] - J['at'][1]))
        fwd = bearing_at(i)
        tx, tz = math.sin(math.radians(fwd)), -math.cos(math.radians(fwd))
        legs, spec = [], []
        for g in J['legs']:
            dx, dz = math.sin(math.radians(g['brg'])), -math.cos(math.radians(g['brg']))
            # back along the street onto our centre line: signed distance across it / sine
            u = (g['x'] - out[i][0]) * -tz + (g['z'] - out[i][1]) * tx
            sn = dx * -tz + dz * tx
            k = u / sn if abs(sn) > 0.3 else 0.0
            legs.append(round((g['brg'] - fwd + 180) % 360 - 180, 1))
            q = {'x': round(g['x'] - dx * k, 2), 'z': round(g['z'] - dz * k, 2), 'dx': round(dx, 5), 'dz': round(dz, 5), 'half': g['half'], 'len': g['len']}
            for key in ('oneway', 'start', 'corner'):
                if key in g: q[key] = g[key]
            spec.append(q)
        j = {'s': round(s[i], 1), 'kind': 'urban', 'legs': legs, 'legSpec': spec, 'size': len(legs) + 2, 'signal': J.get('signal', False), 'place': J['name']}
        for key in ('box', 'minor', 'skipStub'):
            if key in J: j[key] = J[key]
        res.append(j)
    return res


def keep_junctions(old, out, s, fresh):
    """Outside the reviewed stretch keep the committed junctions (they are not a fixed point of the
    OSRM filter, see routes/README.md), re-measured along the new line."""
    if not old:
        return fresh
    ox, oz, step = old['samples']['x'], old['samples']['z'], old['step']
    res = []
    for j in old['junctions']:
        i = min(len(ox) - 1, round(j['s'] / step))
        if j.get('legSpec') or math.hypot(ox[i] - GATE_TURN[0], oz[i] - GATE_TURN[1]) < 20 or math.hypot(ox[i] + 8729, oz[i] - 17221) < 12 or (-8812 < ox[i] < -6900 and 16800 < oz[i] < 17290 and not (ox[i] < -8600 and oz[i] > 17030)):
            continue
        k = min(range(len(out)), key=lambda q: math.hypot(out[q][0] - ox[i], out[q][1] - oz[i]))
        res.append(dict(j, s=round(s[k], 1)))
    return res

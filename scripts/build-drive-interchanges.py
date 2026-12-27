"""Interchange ramps and mainlines of the drive routes from OSM (user 2026-12-11: ramps in their
real places and curves, both directions, never rising out of the ground; the highway and the
surface roads on one map so a driver can leave the freeway).

Input: routes/source/interchanges-osm.json (scripts/fetch-drive-interchanges.py), the four
routes/<id>/route.json (common frame, scripts/build-drive-route.py) and routes/terrain.json.
Output: routes/interchanges.json — one strip per chain of OSM motorway_link / motorway ways
between branch points, in the common drive frame, with 4 m samples x, z, y (road surface) and
groundY.

Heights (model approximation, solved together for every strip of an interchange):
- a strip running along a freeway route (or its own ramp) takes that route's road height;
- a ramp end touching a surface road takes that road's height (a route's, else the ground);
- bridges (OSM bridge/layer) aim at the ground + a clearance per layer, other parts at the ground;
- a least-squares vertical curve joins them, and strips crossing in plan are pushed apart to at
  least SEPARATION m; the result is checked against MAX_GRADE.
Usage: python scripts/build-drive-interchanges.py   (after build-drive-route.py; DEBUG_SEP=1 / DEBUG_AT=x,z print diagnostics)
"""
import importlib.util, json, math, os, sys
from collections import defaultdict
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('bdr', ROOT / 'scripts/build-drive-route.py')
bdr = importlib.util.module_from_spec(spec); spec.loader.exec_module(bdr)
terrain_height, project, FRAME_ORIGIN = bdr.terrain_height, bdr.project, bdr.FRAME_ORIGIN

ROUTE_IDS = ['highway', 'highway-north', 'surface', 'surface-n10']
NOT_ROADS = {'proposed', 'construction', 'abandoned', 'footway', 'path', 'cycleway', 'steps', 'pedestrian', 'bridleway', 'corridor', 'platform', 'razed'}
AT_GRADE = 0.5           # m: roads off the routes sit on a low embankment above the ground grid
SOLVE_STEP = 8.0
OUT_VCURVE = 10.0
FLOOR_EASE = 40.0       # m, Gaussian along each strip on the interpolated heights        # m between height unknowns
STEP = 4.0              # m between output samples
LAYER_CLEARANCE = 7.0   # m per OSM layer on bridges (model)
MAINLINE_CLEARANCE = {'高雄支線': 6.0, '中山高速公路': 8.0}   # as build-drive-route.py ELEVATION
SEPARATION = 5.4        # m road surface to road surface where strips cross (deck + clearance)
MAX_GRADE = 0.065
CONNECT_MAX = 900.0     # m: longest surface-street connector from a ramp end to a route (user 2026-12-20)
CONNECT_OFFSET = 1.9    # m: a one-way connector keeps to its own (right) half of the street
CONNECT_NEAR = 6.0      # m beyond a route's half width (lanes only): drive-network.js joins a ramp end within 4.5 m of the paved edge
W_ANCHOR, W_BRIDGE, W_GROUND, W_CURVE, W_GRADE = 400.0, 1.0, 0.08, 100000.0, 0.5
W_MERGE = 20.0   # overlapping pavement where strips merge: one level (user 2026-12-21)
MERGE_REACH = 300.0   # m back from the merge node


def lanes_of(tags, link):
    try:
        return max(1, int(str(tags.get('lanes', '')).split(';')[0]))
    except ValueError:
        return 1 if link else 2


def layer_of(tags):
    try:
        return int(tags.get('layer', '0'))
    except ValueError:
        return 0


def load_routes():
    routes = {}
    for rid in ROUTE_IDS:
        d = json.loads((ROOT / f'routes/{rid}/route.json').read_text())
        S = d['samples']; n = len(S['x'])
        x, z, y = np.array(S['x']), np.array(S['z']), np.array(S['y'])
        gy = np.array(S['groundY'])
        kinds = np.array([d['names'][k]['kind'] for k in S['name']])
        # a route ramp drawn from these strips (build-drive-route.py STRIP_RAMPS, e.g. 鼎金) takes
        # its heights from them: it is neither an anchor nor an obstacle here (no feedback loop)
        dup = bdr.STRIP_RAMPS.get(rid, set())
        kinds = np.array(['stripRamp' if d['names'][k]['kind'] == 'ramp' and d['names'][k]['name'] in dup else kd
                          for k, kd in zip(S['name'], kinds)])
        lanes = np.array(S['lanes'])
        island = np.array(S.get('island') or [0.0] * n)
        sep = np.array(S.get('sep') or [0.0] * n)
        half = np.where(kinds == 'freeway', 4.6 + lanes * 3.75,
                        np.where(kinds == 'ramp', lanes * 1.8 + 1.6, island / 2 + 0.35 + lanes * 3.3 + sep + 0.4))
        tx, tz = np.gradient(x), np.gradient(z)
        l = np.hypot(tx, tz) + 1e-9
        tx, tz = tx / l, tz / l
        # a one-way stretch (samples.oneway) is only our carriageway: centre and half-width on it
        ow = np.array(S.get('oneway') or [0] * n) > 0
        if ow.any():
            off = np.where(ow, island / 2 + 0.35 + lanes * 3.3 / 2, 0.0)
            x, z = x - tz * off, z + tx * off
            half = np.where(ow, lanes * 3.3 / 2 + 0.8, half)
        routes[rid] = dict(x=x, z=z, y=y, gy=gy, kind=kinds, half=half, tx=tx, tz=tz, n=n)
    return routes


def nearest_route(routes, px, pz, kinds=None):
    """[(rid, i, dist, u)] of the nearest sample per route (u signed lateral)."""
    out = []
    for rid, r in routes.items():
        d2 = (r['x'] - px) ** 2 + (r['z'] - pz) ** 2
        if kinds is not None:
            d2 = np.where(np.isin(r['kind'], kinds), d2, np.inf)
        i = int(np.argmin(d2))
        if not np.isfinite(d2[i]):
            continue
        u = (px - r['x'][i]) * -r['tz'][i] + (pz - r['z'][i]) * r['tx'][i]
        out.append((rid, i, math.sqrt(d2[i]), u))
    return out


def route_y(r, i, px, pz, key='y'):
    """Road height of route r at the point's projection, between its samples (not the nearest one's)."""
    a = (px - r['x'][i]) * r['tx'][i] + (pz - r['z'][i]) * r['tz'][i]
    j = i + 1 if a >= 0 else i - 1
    if j < 0 or j >= len(r[key]):
        return float(r[key][i])
    d = math.hypot(r['x'][j] - r['x'][i], r['z'][j] - r['z'][i]) or 1.0
    t = min(1.0, abs(a) / d)
    return float(r[key][i] + (r[key][j] - r[key][i]) * t)


def chaikin(P, keep_ends=True, rounds=2):
    for _ in range(rounds):
        if len(P) < 3:
            return P
        Q = [P[0]]
        for a, b in zip(P[:-1], P[1:]):
            Q.append((0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]))
            Q.append((0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]))
        Q.append(P[-1])
        if keep_ends:
            Q = [P[0]] + Q[2:-2] + [P[-1]] if len(Q) > 4 else Q
        P = Q
    return P


def resample(P, step):
    d = [0.0]
    for a, b in zip(P[:-1], P[1:]):
        d.append(d[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    L = d[-1]
    m = max(1, round(L / step))
    out, k = [], 0
    for j in range(m + 1):
        t = L * j / m
        while k < len(P) - 2 and d[k + 1] < t:
            k += 1
        f = (t - d[k]) / ((d[k + 1] - d[k]) or 1)
        out.append((P[k][0] + (P[k + 1][0] - P[k][0]) * f, P[k][1] + (P[k + 1][1] - P[k][1]) * f, t))
    return out, L


def bypass_chain(rid, bp, W, xy):
    """Chain (as build() makes them) of a route bypass: the route's opposite-lane centre at
    bp['enter'], the OSM nodes of bp['ways'] whose route metre lies between enter and leave, and the
    opposite-lane centre at bp['leave'] (24 m lead-ins along the lanes at both ends)."""
    d = json.loads((ROOT / f'routes/{rid}/route.json').read_text())
    S = d['samples']
    X, Z = np.array(S['x']), np.array(S['z'])
    tx, tz = np.gradient(X), np.gradient(Z); l = np.hypot(tx, tz) + 1e-9; tx, tz = tx / l, tz / l
    st = d['step']
    isl = S.get('island') or [0.0] * len(X)
    def lane(s):   # opposite carriageway centre at route metre s (point, tags)
        i = int(round(s / st))
        u = -((isl[i] / 2 + 0.35 if isl[i] > 0 else 0.2) + S['lanes'][i] * 3.3 / 2)
        return (float(X[i] - tz[i] * u), float(Z[i] + tx[i] * u)), {}
    def onroute(px, pz):   # (s, u, i, u of the opposite lane centre there) of the nearest route sample
        i = int(np.argmin((X - px) ** 2 + (Z - pz) ** 2))
        uo = -((isl[i] / 2 + 0.35 if isl[i] > 0 else 0.2) + S['lanes'][i] * 3.3 / 2)
        return i * st, float((px - X[i]) * -tz[i] + (pz - Z[i]) * tx[i]), i, uo
    enter, leave = bp['enter'], bp['leave']
    lo, hi = min(enter, leave), max(enter, leave)
    sgn = 1 if leave > enter else -1
    pts = [lane(enter - sgn * 24), lane(enter)]
    last, nodes_at = None, []
    for w in bp['ways']:
        tags = W[str(w)]['tags']
        for nd in W[str(w)]['nodes']:
            nd = str(nd)
            if nd == last or nd not in xy:
                continue
            last = nd
            s_ = onroute(*xy[nd])[0]
            if lo + 8 < s_ < hi - 8:
                pts.append((xy[nd], tags)); nodes_at.append((len(pts) - 1, nd))
    pts += [lane(leave), lane(leave + sgn * 24)]
    P = [p for p, _ in pts]
    dn = [0.0]
    for a, b in zip(P[:-1], P[1:]):
        dn.append(dn[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    smp, L = resample(chaikin(P), STEP)
    scale = L / (dn[-1] or 1)
    def tags_at(t):
        t /= scale
        k = max(0, min(len(P) - 2, next((k for k in range(len(dn) - 1) if dn[k + 1] >= t), len(dn) - 2)))
        return pts[k + 1][1]   # the way of the edge before node k + 1 ({} on the lead-ins)
    spans = bdr.ONEWAY_SPANS.get(rid, [])
    c = {'nodes': [f'{rid}@{enter:.0f}', f'{rid}@{leave:.0f}'], 'ways': list(bp['ways']), 'link': False,
         'name': bp['name'], 'dest': '', 'lanes': bp['lanes'], 'oneway': True, 'L': L, 'smp': smp, 'tags_at': tags_at,
         'bypass': dict(bp, route=rid), 'inSpan': lambda s: any(a - 30 <= s <= b + 30 for a, b in spans)}
    c['onroute'] = onroute
    c['nodeAt'] = [(dn[k] * scale, nd) for k, nd in nodes_at]   # OSM node -> arc along the strip
    return c


def connect_and_prune(src, xy, routes, chains, vid, anchored, y):
    """Connector strips (one-way, along the OSM street) from ramp ends on streets the routes do not
    follow to the nearest route, within CONNECT_MAX m. Returns (connector strips, unused set)."""
    import heapq
    W = src['ways']
    fwd, rev = defaultdict(list), defaultdict(list)
    for wid, w in W.items():
        hw = w['tags'].get('highway')
        if hw in ('motorway', 'motorway_link') or hw in NOT_ROADS or hw is None:
            continue
        if w['tags'].get('name') == '迴轉道':
            continue   # a median U-turn lane: a connector follows the street itself, never turns round onto it
        nodes = [str(n) for n in w['nodes']]
        ow = w['tags'].get('oneway')
        if ow == '-1':
            nodes = nodes[::-1]
        for a, b in zip(nodes[:-1], nodes[1:]):
            if a not in xy or b not in xy:
                continue
            d = math.dist(xy[a], xy[b])
            fwd[a].append((b, d, wid)); rev[b].append((a, d, wid))
            if ow not in ('yes', '-1'):
                fwd[b].append((a, d, wid)); rev[a].append((b, d, wid))

    both = defaultdict(list)
    for g in (fwd, rev):
        for a_, lst in g.items():
            for b_, d_, w_ in lst:
                both[a_].append((b_, d_, w_))

    def on_route(nd):
        x, z = xy[nd]
        best = None
        for rid, i, dist, u in nearest_route(routes, x, z, kinds=['urban']):
            if dist < routes[rid]['half'][i] - 0.5 and (best is None or dist < best[2]):
                best = (rid, i, dist)
        return best

    def near_route(nd):
        # (drive-network.js joins a ramp end to a route within 4.5 m of its paved edge at the same height; one
        # farther out is left in the open: 鼎金 大中一路 eastbound onto 國10, 9 m beyond the modelled
        # carriageway, user 2026-12-26, gets a connector along its street like any other)
        x, z = xy[nd]
        return any(dist < routes[rid]['half'][i] + CONNECT_NEAR for rid, i, dist, u in nearest_route(routes, x, z))

    def search(nd, graph):
        best, prev, pq = {nd: 0.0}, {}, [(0.0, nd)]
        while pq:
            d, a = heapq.heappop(pq)
            if d > best.get(a, 1e9):
                continue
            r = on_route(a)
            if r and a != nd:
                path = [a]
                while path[-1] != nd:
                    path.append(prev[path[-1]][0])
                ways = []
                for q in path[:-1]:
                    w_ = prev[q][1]
                    if not ways or ways[-1] != w_:
                        ways.append(w_)
                return d, r, path[::-1], ways[::-1]
            for b, l, wid in graph[a]:
                if d + l < CONNECT_MAX and d + l < best.get(b, 1e9):
                    best[b] = d + l; prev[b] = (a, wid); heapq.heappush(pq, (d + l, b))
        return None

    def interchange_of(nd):
        lon, lat = src['nodes'][nd][:2]
        return next((nm for nm, (w_, s_, e_, n_) in src['interchanges'].items() if w_ <= lon <= e_ and s_ <= lat <= n_), '')

    starts, ends = defaultdict(list), defaultdict(list)
    for c in chains:
        starts[c['nodes'][0]].append(c); ends[c['nodes'][-1]].append(c)
    connectors, made = [], {}

    def connector(nd, at_end, c):
        """One-way street strip from ramp end nd to a route (at_end) or from a route to ramp start nd."""
        key = (nd, at_end)
        if key in made:
            return made[key]
        # along the street's legal direction; failing that, along the street either way (a divided
        # street's other carriageway in OSM is drawn as this connector's own side: model approximation)
        hit = search(nd, fwd if at_end else rev) or search(nd, both)
        made[key] = None
        if not hit:
            return None
        d, (rid, i, _), path, ways = hit
        P = [xy[q] for q in path]          # ramp end -> route
        if not at_end:
            P = P[::-1]                     # route -> ramp start
        smp, L = resample(chaikin(P), STEP)
        if len(smp) < 2:
            return None
        X = np.array([q[0] for q in smp]); Z = np.array([q[1] for q in smp]); T = np.array([q[2] for q in smp])
        tx, tz = np.gradient(X), np.gradient(Z); l = np.hypot(tx, tz) + 1e-9; tx /= l; tz /= l
        # keep right of the street centre, easing in from the ramp end (which lies on the centre)
        ramp_t = 0.0 if at_end else L
        k = np.clip(np.abs(T - ramp_t) / 24.0, 0, 1); k = k * k * (3 - 2 * k)
        X = X - tz * CONNECT_OFFSET * k; Z = Z + tx * CONNECT_OFFSET * k
        G = np.array([terrain_height(px, pz) for px, pz in zip(X, Z)])
        y_ramp = float(y[vid[nd]])
        rx, rz = (X[-1], Z[-1]) if at_end else (X[0], Z[0])
        ri = min(range(routes[rid]['n']), key=lambda q: (routes[rid]['x'][q] - rx) ** 2 + (routes[rid]['z'][q] - rz) ** 2)
        y_route = route_y(routes[rid], ri, rx, rz)
        y0, y1 = (y_ramp, y_route) if at_end else (y_route, y_ramp)
        d0, d1 = y0 - (G[0] + AT_GRADE), y1 - (G[-1] + AT_GRADE)
        t = T / (L or 1)
        Y = G + AT_GRADE + d0 * (1 - t) + d1 * t
        # light smoothing of the ground-following profile (ends kept)
        Ys = Y.copy()
        for q in range(1, len(Y) - 1):
            a, b = max(0, q - 3), min(len(Y), q + 4)
            Ys[q] = Y[a:b].mean()
        Y = Ys
        names = [W[w]['tags'].get('name') for w in ways if W[w]['tags'].get('name')]
        strip = {
            'id': f"cn-{path[0]}-{path[-1]}", 'interchange': interchange_of(nd),
            'kind': 'connector', 'name': names[0] if names else '', 'destination': '', 'lanes': 1, 'oneway': True,
            'ways': [int(w) for w in ways], 'from': nd if at_end else f'{path[-1]}@route-{nd}', 'to': f'{path[-1]}@route-{nd}' if at_end else nd,
            'fromSurface': None, 'toSurface': None, 'on': [rid],
            'x': [round(float(v), 2) for v in X], 'z': [round(float(v), 2) for v in Z],
            'y': [round(float(v), 3) for v in Y], 'groundY': [round(float(v), 3) for v in G],
        }
        made[key] = strip
        connectors.append(strip)
        return strip

    motor_at = defaultdict(set)
    for wid, w in W.items():
        if w['tags'].get('highway') in ('motorway', 'motorway_link'):
            for q in w['nodes']:
                motor_at[str(q)].add(wid)
    for c in chains:
        if not c.get('link'):
            continue
        for at_end in (True, False):
            nd = c['nodes'][-1] if at_end else c['nodes'][0]
            if vid[nd] in anchored or (starts[nd] if at_end else ends[nd]) or near_route(nd):
                continue
            if len(motor_at[nd] - set(c['ways'])) or not (fwd[nd] or rev[nd]):
                continue   # meets an unfetched motorway way / the data edge: a continuation, not a dead end
            st = connector(nd, at_end, c)
            if os.environ.get('IX_DEBUG'):
                print('  end', c['ways'][:2], 'end' if at_end else 'start', nd, [round(v) for v in xy[nd]], '->', st and (st['name'], st['on'], len(st['x']) * STEP))
    return [st for st in made.values() if st], set()


def build():
    src = json.loads((ROOT / 'routes/source/interchanges-osm.json').read_text())
    W, N = src['ways'], src['nodes']
    lon0, lat0 = FRAME_ORIGIN
    xy = {k: project(v[0], v[1], lon0, lat0) for k, v in N.items()}
    routes = load_routes()

    # --- directed edges of motorway / motorway_link ways, and the surface roads at each node -----
    road = {wid: w for wid, w in W.items() if w['tags'].get('highway') in ('motorway', 'motorway_link')}
    surface_at = defaultdict(set)
    for wid, w in W.items():
        if wid in road or w['tags'].get('highway') in NOT_ROADS:
            continue
        for nd in w['nodes']:
            surface_at[str(nd)].add(w['tags'].get('name') or w['tags'].get('highway'))
    out_e, in_e = defaultdict(list), defaultdict(list)
    edges = []
    for wid, w in road.items():
        nodes = [str(n) for n in w['nodes']]
        if w['tags'].get('oneway') == '-1':
            nodes = nodes[::-1]
        for a, b in zip(nodes[:-1], nodes[1:]):
            if a not in xy or b not in xy:
                continue   # outside the fetched boxes: the way is cut there
            e = len(edges)
            edges.append((a, b, wid))
            out_e[a].append(e); in_e[b].append(e)
    def key(nd):
        return len(out_e[nd]) != 1 or len(in_e[nd]) != 1 or nd in surface_at or road[edges[out_e[nd][0]][2]]['tags'].get('highway') != road[edges[in_e[nd][0]][2]]['tags'].get('highway')
    # --- chains between key nodes ---------------------------------------------------------------
    chains, used = [], set()
    for e0 in range(len(edges)):
        if e0 in used or not key(edges[e0][0]):
            continue
        path, e = [edges[e0][0]], e0
        wids = []
        while True:
            used.add(e)
            a, b, wid = edges[e]
            path.append(b)
            if not wids or wids[-1] != wid:
                wids.append(wid)
            if key(b) or out_e[b][0] in used:
                break
            e = out_e[b][0]
        chains.append({'nodes': path, 'ways': wids})
    # loops without key nodes (none expected)
    left = [e for e in range(len(edges)) if e not in used]
    if left:
        print(f'warning: {len(left)} edges in closed loops skipped', file=sys.stderr)

    # --- solve vertices: key nodes shared, chain interiors every SOLVE_STEP m -----------------
    vid, V = {}, []   # V: dict(x, z, ground, target, wt, anchor, layer)
    def vertex(px, pz, tag=None):
        if tag is not None and tag in vid:
            return vid[tag]
        V.append({'x': px, 'z': pz})
        k = len(V) - 1
        if tag is not None:
            vid[tag] = k
        return k
    for c in chains:
        P = [xy[n] for n in c['nodes']]
        tags = [road[w]['tags'] for w in c['ways']]
        c['link'] = tags[0].get('highway') == 'motorway_link'
        c['name'] = next((t.get('name') for t in tags if t.get('name')), '')
        c['dest'] = next((t.get('destination') for t in tags if t.get('destination')), '')
        c['lanes'] = max(lanes_of(t, c['link']) for t in tags)
        c['oneway'] = all(t.get('oneway') in ('yes', '-1') for t in tags) or not c['link']
        # per original node: bridge clearance target of the way it belongs to (edge before it)
        node_way = []
        for k in range(len(c['nodes'])):
            e = next(e for e in (in_e[c['nodes'][k]] if k else out_e[c['nodes'][0]]) if edges[e][2] in c['ways'])
            node_way.append(road[edges[e][2]]['tags'])
        P2 = chaikin(P)
        smp, L = resample(P2, STEP)
        c['L'] = L
        c['smp'] = smp
        # bridge flag along the output samples: from the original node polyline arc length
        dn = [0.0]
        for a, b in zip(P[:-1], P[1:]):
            dn.append(dn[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
        scale = L / (dn[-1] or 1)
        # (bound now: a closure over the loop's P / dn / node_way read the LAST chain's tags for every
        # chain, so no bridge or layer was ever seen and the 鼎金 國10 viaducts lay on the ground,
        # user 2026-12-27)
        def tags_at(t, P=P, dn=dn, scale=scale, node_way=node_way):
            t /= scale
            k = max(0, min(len(P) - 2, next((k for k in range(len(dn) - 1) if dn[k + 1] >= t), len(dn) - 2)))
            return node_way[k + 1]
        c['tags_at'] = tags_at
        m = max(1, round(L / SOLVE_STEP))
        c['solve'] = []
        for j in range(m + 1):
            t = L * j / m
            if j == 0:
                k = vertex(*P[0], tag=c['nodes'][0])
            elif j == m:
                k = vertex(*P[-1], tag=c['nodes'][-1])
            else:
                # point on the smoothed line at arc t
                q = min(len(smp) - 1, round(t / L * (len(smp) - 1)))
                k = vertex(smp[q][0], smp[q][1])
            c['solve'].append((t, k))

    # --- bypasses (build-drive-route.py BYPASSES, user 2026-12-21): the other direction of a route
    # along its own OSM ways where it leaves the route, solved with the interchange strips
    for rid, bps in bdr.BYPASSES.items():
        for bp in bps:
            c = bypass_chain(rid, bp, W, xy)
            m = max(1, round(c['L'] / SOLVE_STEP))
            c['solve'] = []
            for j in range(m + 1):
                q = min(len(c['smp']) - 1, round(j / m * (len(c['smp']) - 1)))
                tag = c['nodes'][0] if j == 0 else c['nodes'][-1] if j == m else None
                c['solve'].append((c['L'] * j / m, vertex(c['smp'][q][0], c['smp'][q][1], tag=tag)))
            # a ramp starting / ending on the bypass's street (鼎金: the 國1 on-ramp from 大中一路
            # eastbound) shares its vertex there, so the two are joined, not crossing
            for ta, nd in c['nodeAt']:
                if nd in vid:
                    j = min(range(1, m), key=lambda q: abs(c['solve'][q][0] - ta))
                    c['solve'][j] = (c['solve'][j][0], vid[nd])
            chains.append(c)
    bypass_v = {k: c for c in chains if c.get('bypass') for t, k in c['solve']}

    # --- per-vertex terms ------------------------------------------------------------------------
    nV = len(V)
    ground = np.array([terrain_height(v['x'], v['z']) for v in V])
    target = ground + AT_GRADE
    wt = np.full(nV, W_GROUND)
    layer = np.zeros(nV)
    bridge = np.zeros(nV, dtype=bool)
    is_link = np.zeros(nV, dtype=bool)
    anchored = {}   # vertex -> route id
    tangent = np.zeros((nV, 2))
    for c in chains:
        sv = c['solve']
        for j, (t, k) in enumerate(sv):
            a, b = sv[max(0, j - 1)][1], sv[min(len(sv) - 1, j + 1)][1]
            dx, dz = V[b]['x'] - V[a]['x'], V[b]['z'] - V[a]['z']
            l = math.hypot(dx, dz) or 1
            tangent[k] = (dx / l, dz / l)
            tg = c['tags_at'](t)
            ly = layer_of(tg)
            if tg.get('bridge') and ly >= 0:
                cl = (MAINLINE_CLEARANCE.get(c['name'], 6.0) + max(0, ly - 1) * LAYER_CLEARANCE) if not c['link'] else max(1, ly) * LAYER_CLEARANCE
                if ground[k] + cl > target[k] or wt[k] < W_BRIDGE:
                    target[k] = ground[k] + cl; wt[k] = W_BRIDGE
            layer[k] = max(layer[k], ly if tg.get('bridge') else 0)
            bridge[k] |= bool(tg.get('bridge'))
            is_link[k] |= c['link']
    # bypasses: on their route's opposite lanes (outside its one-way stretch) at the route's height
    for k, c in bypass_v.items():
        r, (s_, u_, i_, uo) = routes[c['bypass']['route']], c['onroute'](V[k]['x'], V[k]['z'])
        if not c['inSpan'](s_) and abs(u_ - uo) < 5.0:
            target[k] = route_y(r, i_, V[k]['x'], V[k]['z']); wt[k] = W_ANCHOR; anchored[k] = c['bypass']['route']
    # anchors: along a freeway route or its own ramp
    pre = {}
    for k in range(nV):
        if k in bypass_v:
            continue
        for rid, i, dist, u in nearest_route(routes, V[k]['x'], V[k]['z'], kinds=['freeway', 'ramp']):
            r = routes[rid]
            par = abs(tangent[k][0] * r['tx'][i] + tangent[k][1] * r['tz'][i])
            raised = r['y'][i] - r['gy'][i] > 3.0
            if dist < r['half'][i] + 0.5 and par > 0.94 and (raised == bool(bridge[k]) or not is_link[k]):
                pre[k] = (target[k], wt[k])
                target[k] = route_y(r, i, V[k]['x'], V[k]['z']); wt[k] = W_ANCHOR; anchored[k] = rid
                break
    # anchors along one strip that disagree by more than MAX_GRADE are not one road: where the twin
    # routes overlap, one's opposite lanes may stand ~1 m off the other driven there (whose own ramp
    # is no anchor, STRIP_RAMPS), and a ramp anchored to both by turns dived to the ground (鼎金
    # 93838305, user 2026-12-27); the first run holds, the later ones are released
    for c in chains:
        last = None
        for t_, k in c['solve']:
            if k not in pre:
                continue
            if last and abs(target[k] - last[1]) > MAX_GRADE * (t_ - last[0]) + 0.1 and anchored[k] != last[2]:
                target[k], wt[k] = pre.pop(k); del anchored[k]
                continue
            last = (t_, target[k], anchored[k])
    # mainline beside a freeway route (merge / diverge areas): the route's viaduct clearance
    for k in range(nV):
        if is_link[k] or k in anchored or k in bypass_v:
            continue
        for rid, i, dist, u in nearest_route(routes, V[k]['x'], V[k]['z'], kinds=['freeway', 'ramp']):
            r = routes[rid]
            par = abs(tangent[k][0] * r['tx'][i] + tangent[k][1] * r['tz'][i])
            if dist < 80 and par > 0.9:
                target[k] = ground[k] + max(0.0, r['y'][i] - r['gy'][i]); wt[k] = max(wt[k], W_BRIDGE)
                break
    # anchors: ramp ends on surface roads
    surface_end = {}
    beside_route = set()
    for c in chains:
        for nd in (c['nodes'][0], c['nodes'][-1]):
            k = vid[nd]
            if nd not in surface_at or k in anchored:
                continue
            best = min(nearest_route(routes, V[k]['x'], V[k]['z'], kinds=['urban']), key=lambda q: q[2] - routes[q[0]]['half'][q[1]])
            rid, i, dist, u = best
            if dist < routes[rid]['half'][i] + 4:
                target[k] = route_y(routes[rid], i, V[k]['x'], V[k]['z']); anchored[k] = rid
            else:
                target[k] = ground[k] + AT_GRADE
                # just off a route (a side road beside it): no steeper than MAX_GRADE from the
                # nearest vertex pinned to a route on a strip meeting at this node
                near = [(math.hypot(V[q]['x'] - V[k]['x'], V[q]['z'] - V[k]['z']), q)
                        for c2 in chains if nd in (c2['nodes'][0], c2['nodes'][-1]) for _, q in c2['solve'] if q in anchored]
                if near:
                    d, q = min(near)
                    if d < 30.0:
                        lim = MAX_GRADE * d
                        target[k] = min(max(target[k], target[q] - lim), target[q] + lim)
                        beside_route.add(k)   # the output floor eases in from it as from a route
            wt[k] = W_ANCHOR
            surface_end[nd] = sorted(surface_at[nd])

    # --- least squares: anchors/targets + vertical curvature + grade --------------------------
    rows = []   # (idx list, coef list, rhs, weight)
    for k in range(nV):
        rows.append(([k], [1.0], target[k], wt[k]))
    trip = []
    for c in chains:
        sv = c['solve']
        for j in range(1, len(sv) - 1):
            trip.append((sv[j - 1], sv[j], sv[j + 1]))
        for j in range(len(sv) - 1):
            (t0, a), (t1, b) = sv[j], sv[j + 1]
            rows.append(([a, b], [-1.0, 1.0], 0.0, W_GRADE))
    # across key nodes: every (incoming, outgoing) chain pair continues smoothly
    ends_in, ends_out = defaultdict(list), defaultdict(list)
    for c in chains:
        sv = c['solve']
        if len(sv) >= 2:
            ends_in[c['nodes'][-1]].append((sv[-2], sv[-1]))
            ends_out[c['nodes'][0]].append((sv[0], sv[1]))
    for nd in set(ends_in) & set(ends_out):
        for (p, q) in ends_in[nd]:
            for (q2, r2) in ends_out[nd]:
                h1, h2 = q[0] - p[0], r2[0] - q2[0]
                trip.append(((0.0, p[1]), (h1, q[1]), (h1 + h2, r2[1])))
    for (ta, a), (tb, b), (tc, cc) in trip:
        h1, h2 = (tb - ta) or 1, (tc - tb) or 1
        # second derivative scaled to SOLVE_STEP
        s = SOLVE_STEP ** 2 * 2 / (h1 + h2)
        rows.append(([a, b, cc], [s / h1, -s / h1 - s / h2, s / h2], 0.0, W_CURVE))

    fixed = {k: target[k] for k in anchored} | {k: target[k] for k in range(nV) if wt[k] >= W_ANCHOR}
    free = [k for k in range(nV) if k not in fixed]
    col = {k: n for n, k in enumerate(free)}
    def solve(extra):
        """Least squares over the free vertices; anchored ones are hard (fixed)."""
        A = np.zeros((len(free), len(free))); bvec = np.zeros(len(free))
        for idx, co, rhs, w in rows + extra:
            r0 = rhs - sum(c * fixed[i] for i, c in zip(idx, co) if i in fixed)
            fr = [(col[i], c) for i, c in zip(idx, co) if i not in fixed]
            for i1, c1 in fr:
                bvec[i1] += w * c1 * r0
                for i2, c2 in fr:
                    A[i1, i2] += w * c1 * c2
        sol = np.linalg.solve(A + np.eye(len(free)) * 1e-9, bvec)
        y = np.array([fixed.get(k, 0.0) for k in range(nV)])
        y[free] = sol
        return y

    # --- crossings: plan overlaps between unconnected strips (and the routes) -----------------
    # graph distance between vertices, to skip pairs that merge / diverge
    adj = defaultdict(list)
    for c in chains:
        sv = c['solve']
        for (t0, a), (t1, b) in zip(sv[:-1], sv[1:]):
            adj[a].append((b, t1 - t0)); adj[b].append((a, t1 - t0))
    def near_set(k, lim=160.0):
        seen, todo = {k: 0.0}, [k]
        while todo:
            a = todo.pop()
            for b, l in adj[a]:
                d = seen[a] + l
                if d < lim and d < seen.get(b, 1e9):
                    seen[b] = d; todo.append(b)
        return seen
    width = np.zeros(nV)
    for c in chains:
        w = c['lanes'] * (3.6 if c['link'] else 3.75) / 2 + (1.6 if c['link'] else 1.8)
        for t, k in c['solve']:
            width[k] = max(width[k], w)
    # merges: where two strips joining at a node still overlap in plan before it (a ramp lane beside
    # the mainline), their surfaces are one level, not one drawn ~1 m over the other (from the node
    # back, while they still overlap, within MERGE_REACH m along both)
    # (merges only: coupling the diverges too lifted the 鼎金 stack, tried 2026-12-21)
    meet = defaultdict(list)
    for c in chains:
        if len(c['solve']) >= 2:
            meet[c['nodes'][-1]].append(c)
    for cs_ in meet.values():
        for a_ in range(len(cs_)):
            for b_ in range(a_ + 1, len(cs_)):
                A, B = cs_[a_]['solve'], cs_[b_]['solve']
                if any(k in anchored for _, k in A + B):
                    continue   # on a route (its ramp heights follow these strips, 鼎金): left as solved
                A = [(A[-1][0] - t_, k) for t_, k in A[::-1]]   # arc back from the merge node
                B = [(B[-1][0] - t_, k) for t_, k in B[::-1]]
                for ta, ka in A[1:]:
                    if ta > MERGE_REACH:
                        break
                    d2, kb = min(((V[ka]['x'] - V[kb]['x']) ** 2 + (V[ka]['z'] - V[kb]['z']) ** 2, kb) for tb, kb in B if tb <= ta + 40)
                    if math.sqrt(d2) >= (width[ka] + width[kb]) * 0.8:
                        break
                    rows.append(([ka, kb], [1.0, -1.0], 0.0, W_MERGE))
    def seg_x(p0, p1, q0, q1):
        """Intersection (t, u) of segments p0-p1 and q0-q1, or None."""
        rx, rz = p1[0] - p0[0], p1[1] - p0[1]; sx, sz = q1[0] - q0[0], q1[1] - q0[1]
        den = rx * sz - rz * sx
        if abs(den) < 1e-9:
            return None
        qpx, qpz = q0[0] - p0[0], q0[1] - p0[1]
        t = (qpx * sz - qpz * sx) / den; u = (qpx * rz - qpz * rx) / den
        return (t, u) if 0 <= t <= 1 and 0 <= u <= 1 else None
    def footprint(sv, j, t, lim):
        """vertices of a chain within lim m (arc) of the point t along its segment j."""
        at = sv[j][0] + (sv[j + 1][0] - sv[j][0]) * t
        return [k for tt, k in sv if abs(tt - at) <= lim]
    cell = 60.0
    segs = defaultdict(list)   # grid of chain segments
    for ci, c in enumerate(chains):
        sv = c['solve']
        for j in range(len(sv) - 1):
            a, b = V[sv[j][1]], V[sv[j + 1][1]]
            for gx in range(int(min(a['x'], b['x']) // cell), int(max(a['x'], b['x']) // cell) + 1):
                for gz in range(int(min(a['z'], b['z']) // cell), int(max(a['z'], b['z']) // cell) + 1):
                    segs[(gx, gz)].append((ci, j))
    pairs, seen_x = set(), set()
    for cell_segs in segs.values():
        for n1 in range(len(cell_segs)):
            for n2 in range(n1 + 1, len(cell_segs)):
                (ca, ja), (cb, jb) = cell_segs[n1], cell_segs[n2]
                if ca == cb or (ca, ja, cb, jb) in seen_x:
                    continue
                seen_x.add((ca, ja, cb, jb))
                A, B = chains[ca]['solve'], chains[cb]['solve']
                a0, a1, b0, b1 = A[ja][1], A[ja + 1][1], B[jb][1], B[jb + 1][1]
                hit = seg_x((V[a0]['x'], V[a0]['z']), (V[a1]['x'], V[a1]['z']), (V[b0]['x'], V[b0]['z']), (V[b1]['x'], V[b1]['z']))
                if not hit:
                    continue
                ka, kb = (a0 if hit[0] < 0.5 else a1), (b0 if hit[1] < 0.5 else b1)
                if kb in near_set(ka) or (anchored.get(ka) and anchored.get(ka) == anchored.get(kb)):
                    continue
                ta, tb = tangent[ka], tangent[kb]
                sn = max(0.2, abs(ta[0] * tb[1] - ta[1] * tb[0]))
                lim = min(60.0, (width[ka] + width[kb]) / sn + 4)
                for k in footprint(A, ja, hit[0], lim):
                    pairs.add((k, kb) if k < kb else (kb, k))
                for k in footprint(B, jb, hit[1], lim):
                    pairs.add((k, ka) if k < ka else (ka, k))
    # strips over / under the route roads they do not join (surface routes, freeway routes)
    x0 = min(v['x'] for v in V) - 100; x1 = max(v['x'] for v in V) + 100
    z0 = min(v['z'] for v in V) - 100; z1 = max(v['z'] for v in V) + 100
    route_pairs = set()
    for rid, r in routes.items():
        for i in range(r['n'] - 1):
            px, pz, qx, qz = r['x'][i], r['z'][i], r['x'][i + 1], r['z'][i + 1]
            if not (x0 < px < x1 and z0 < pz < z1) or r['kind'][i] == 'stripRamp' or r['kind'][i + 1] == 'stripRamp':
                continue
            cand = set()
            for gx in range(int(min(px, qx) // cell), int(max(px, qx) // cell) + 1):
                for gz in range(int(min(pz, qz) // cell), int(max(pz, qz) // cell) + 1):
                    cand.update(segs.get((gx, gz), []))
            for ci, j in cand:
                A = chains[ci]['solve']
                a0, a1 = A[j][1], A[j + 1][1]
                hit = seg_x((V[a0]['x'], V[a0]['z']), (V[a1]['x'], V[a1]['z']), (px, pz), (qx, qz))
                if not hit:
                    continue
                ka = a0 if hit[0] < 0.5 else a1
                if ka in anchored or anchored.get(ka) == rid or any(anchored.get(q) == rid for q in near_set(ka)):
                    continue
                ta = tangent[ka]
                sn = max(0.2, abs(ta[0] * r['tz'][i] - ta[1] * r['tx'][i]))
                lim = min(60.0, (width[ka] + r['half'][i]) / sn + 4)
                for k in footprint(A, j, hit[0], lim):
                    route_pairs.add((k, rid, i))

    extra = []
    y = solve(extra)
    floor_ = set()
    for it in range(10):
        bad = 0
        for k in range(nV):   # nothing sinks into the ground unless OSM puts it below (layer < 0)
            if y[k] < ground[k] + AT_GRADE - 0.15 and k not in floor_ and k not in anchored:
                floor_.add(k); extra.append(([k], [1.0], ground[k] + AT_GRADE, 200.0)); bad += 1
        for k, j in pairs:
            if abs(y[k] - y[j]) >= SEPARATION:
                continue
            hi, lo = (k, j) if (layer[k], y[k]) >= (layer[j], y[j]) else (j, k)
            extra.append(([hi, lo], [1.0, -1.0], SEPARATION + 0.3, 40.0)); bad += 1
        for k, rid, i in route_pairs:
            ry = routes[rid]['y'][i]
            if abs(y[k] - ry) >= SEPARATION:
                continue
            above = y[k] >= ry or ry - SEPARATION - 0.3 < ground[k]
            extra.append(([k], [1.0], ry + (SEPARATION + 0.3) * (1 if above else -1), 40.0)); bad += 1
        if not bad:
            break
        y = solve(extra)
    if os.environ.get('DEBUG_AT'):   # developer aid: constraints near a point
        qx, qz = map(float, os.environ['DEBUG_AT'].split(','))
        for k in range(nV):
            if math.hypot(V[k]['x'] - qx, V[k]['z'] - qz) < 30:
                print('v', k, round(V[k]['x']), round(V[k]['z']), 'y', round(y[k], 1), 'g', round(ground[k], 1), 'tgt', round(target[k], 1), wt[k], anchored.get(k), 'link', is_link[k], 'br', bridge[k])
        for idx, co, rhs, w in extra:
            if any(math.hypot(V[i]['x'] - qx, V[i]['z'] - qz) < 40 for i in idx):
                print('extra', [(i, round(V[i]['x']), round(V[i]['z']), round(y[i], 1), round(ground[i], 1), layer[i], anchored.get(i)) for i in idx], co, round(rhs, 1), w)
        for k, j in pairs:
            if math.hypot(V[k]['x'] - qx, V[k]['z'] - qz) < 40 or math.hypot(V[j]['x'] - qx, V[j]['z'] - qz) < 40:
                print('pair', [(q, round(V[q]['x']), round(V[q]['z']), round(y[q], 1), layer[q], 'bp' if q in bypass_v else '') for q in (k, j)])
        for k, rid, i in route_pairs:
            if math.hypot(V[k]['x'] - qx, V[k]['z'] - qz) < 40:
                print('routepair', k, rid, i, round(routes[rid]['y'][i], 1), round(y[k], 1))
    if os.environ.get('DEBUG_WAY'):   # developer aid: one chain's vertices and their constraints
        wq = os.environ['DEBUG_WAY']
        for c in chains:
            if wq in [str(w) for w in c['ways']]:
                for t_, k in c['solve']:
                    pr = [(j, round(y[j], 1), 'bp' if j in bypass_v else '') for a, j in pairs if a == k] + [(a, round(y[a], 1), 'bp' if a in bypass_v else '') for a, j in pairs if j == k]
                    rp = [(rid, i, round(routes[rid]['y'][i], 1)) for kk, rid, i in route_pairs if kk == k]
                    print(round(t_), k, round(V[k]['x']), round(V[k]['z']), 'y', round(y[k], 1), 'g', round(ground[k], 1), 'tgt', round(target[k], 1), wt[k], anchored.get(k), pr[:2], rp[:2])
    if os.environ.get('DEBUG_SEP'):
        bad = sorted([(abs(y[k] - y[j]), k, j) for k, j in pairs if abs(y[k] - y[j]) < SEPARATION - 0.5])
        for dv, k, j in bad[:12]:
            print('sep', round(dv, 2), [(q, round(V[q]['x']), round(V[q]['z']), round(y[q], 1), round(ground[q], 1), anchored.get(q), 'L' if is_link[q] else 'M', layer[q]) for q in (k, j)])
        badr = sorted([(abs(y[k] - routes[rid]['y'][i]), k, rid, i) for k, rid, i in route_pairs if abs(y[k] - routes[rid]['y'][i]) < SEPARATION - 0.5])
        for dv, k, rid, i in badr[:12]:
            print('rsep', round(dv, 2), k, round(V[k]['x']), round(V[k]['z']), round(y[k], 1), anchored.get(k), 'L' if is_link[k] else 'M', rid, i, routes[rid]['kind'][i], round(routes[rid]['y'][i], 1))
        print(len(bad), len(badr))
    # report
    worst_sep = min([abs(y[k] - y[j]) for k, j in pairs] + [abs(y[k] - routes[rid]['y'][i]) for k, rid, i in route_pairs] + [99])
    worst_anchor = max(abs(y[k] - target[k]) for k in anchored)

    # --- ramp ends on surface streets the routes do not follow (user 2026-12-20, route overview:
    # ramps ended in the open). A ramp end on a street reaches a route along that street within
    # CONNECT_MAX m: a one-way connector strip follows the OSM street there. A ramp that reaches
    # no route (its street is not modelled) is left out, with the ramps that only lead to it, so
    # no drivable road ends in a field. Mainline continuations (data edge) stay.
    connectors, _ = connect_and_prune(src, xy, routes, chains, vid, anchored, y)

    # --- output strips ------------------------------------------------------------------------
    strips, worst_grade = [], 0.0
    for c in chains:
        sv = c['solve']
        ts = np.array([t for t, k in sv]); ys = np.array([y[k] for t, k in sv])
        X = [p[0] for p in c['smp']]; Z = [p[1] for p in c['smp']]; T = np.array([p[2] for p in c['smp']])
        Y = np.interp(T, ts, ys)
        # light vertical curve (the ends stay: they are shared with the next strips)
        Ys, kv = Y.copy(), int(3 * OUT_VCURVE / STEP)
        for i in range(1, len(Y) - 1):
            k = min(kv, i, len(Y) - 1 - i)
            w = np.exp(-0.5 * (np.arange(-k, k + 1) * STEP / OUT_VCURVE) ** 2)
            Ys[i] = float(np.dot(w, Y[i - k:i + k + 1]) / w.sum())
        Y = Ys
        G = [terrain_height(px, pz) for px, pz in zip(X, Z)]
        # never below the ground grid away from the routes; eased in over FLOOR_EASE m from a
        # sample that follows a route (whose smoothed road ground may lie below the grid)
        at = [t for t, k in sv if k in anchored or k in beside_route]
        # (a sample between two such solve points, SOLVE_STEP apart, still follows the route: measured
        # from the run, not the nearest point, or every other sample is lifted a few cm, user 2026-12-25)
        far = np.array([max(0.0, min([abs(tt - a) for a in at] + [1e9]) - SOLVE_STEP) for tt in T])
        f = np.clip(far / FLOOR_EASE, 0, 1)
        Y = Y + f * np.maximum(0, np.array(G) + AT_GRADE - 0.1 - Y)
        if len(T) > 1:
            worst_grade = max(worst_grade, float(np.max(np.abs(np.diff(Y) / np.maximum(np.diff(T), 1e-6)))) if not all(k in anchored for t, k in sv) else 0.0)
        if c.get('bypass'):
            bp = c['bypass']
            strips.append({
                'id': f"bp-{bp['id']}", 'interchange': '', 'kind': 'bypass', 'route': bp['route'],
                'name': bp['name'], 'destination': '', 'lanes': bp['lanes'], 'oneway': True,
                'ways': [int(w) for w in bp['ways']], 'from': f"{bp['route']}@{bp['enter']:.0f}", 'to': f"{bp['route']}@{bp['leave']:.0f}",
                'fromSurface': None, 'toSurface': None, 'on': [bp['route']],
                'x': [round(v, 2) for v in X], 'z': [round(v, 2) for v in Z],
                'y': [round(float(v), 3) for v in Y], 'groundY': [round(v, 3) for v in G],
            })
            continue
        ic = next((nm for nm, (w_, s_, e_, n_) in src['interchanges'].items()
                   if w_ <= N[c['nodes'][len(c['nodes']) // 2]][0] <= e_ and s_ <= N[c['nodes'][len(c['nodes']) // 2]][1] <= n_), '')
        strips.append({
            'id': f"{c['ways'][0]}-{c['nodes'][0]}",
            'interchange': ic,
            'kind': 'ramp' if c['link'] else 'mainline',
            'name': c['name'], 'destination': c['dest'], 'lanes': c['lanes'], 'oneway': c['oneway'],
            'ways': [int(w) for w in c['ways']],
            'from': c['nodes'][0], 'to': c['nodes'][-1],
            'fromSurface': surface_end.get(c['nodes'][0]), 'toSurface': surface_end.get(c['nodes'][-1]),
            'on': sorted({anchored[k] for t, k in sv if k in anchored}),
            'x': [round(v, 2) for v in X], 'z': [round(v, 2) for v in Z],
            'y': [round(float(v), 3) for v in Y], 'groundY': [round(v, 3) for v in G],
        })
    # a connector starts (ends) exactly where its ramp ends (starts), at the ramp's output height
    for cn in connectors:
        at_end = '@route' not in cn['from']
        nd = cn['from'] if at_end else cn['to']
        ramp = next((s_ for s_ in strips if (s_['to'] if at_end else s_['from']) == nd), None)
        if not ramp:
            continue
        k, kr = (0, -1) if at_end else (-1, 0)
        cn['x'][k], cn['z'][k] = ramp['x'][kr], ramp['z'][kr]
        dy = ramp['y'][kr] - cn['y'][k]
        n_ = len(cn['y'])
        for q in range(min(n_, 10)):
            j = q if at_end else n_ - 1 - q
            cn['y'][j] = round(cn['y'][j] + dy * (1 - q / 10), 3)
    strips += connectors
    for s_ in strips:
        g = max([abs(s_['y'][i + 1] - s_['y'][i]) / STEP for i in range(len(s_['y']) - 1)] + [0])
        if g > MAX_GRADE:
            print(f"  steep {g * 100:.1f}% {s_['interchange']} {s_['kind']} {s_['name']} ways {s_['ways'][:3]} L={len(s_['x']) * STEP:.0f} on={s_['on']} y {s_['y'][0]:.1f}->{s_['y'][-1]:.1f}")
    out = {
        'version': 1,
        'frame': 'common drive frame (scripts/build-drive-route.py FRAME_ORIGIN): x east, z south, metres',
        'source': 'routes/source/interchanges-osm.json (api.openstreetmap.org, © OpenStreetMap contributors, ODbL 1.0)',
        'approximation': 'OSM lines (corner-smoothed); heights, widths and lanes are model approximations solved by scripts/build-drive-interchanges.py',
        'step': STEP, 'separation': SEPARATION,
        'interchanges': src['interchanges'],
        'strips': strips,
    }
    path = ROOT / 'routes/interchanges.json'
    path.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f'connectors: {len(connectors)}')
    print(f'{path.relative_to(ROOT)}: {len(strips)} strips ({sum(s["kind"] == "ramp" for s in strips)} ramps), {nV} height vertices, '
          f'{len(pairs)} strip crossings + {len(route_pairs)} route crossings (min separation {worst_sep:.2f} m), '
          f'max anchor error {worst_anchor:.2f} m, max free grade {worst_grade * 100:.1f}%, {path.stat().st_size / 1024:.0f} KB')


if __name__ == '__main__':
    build()

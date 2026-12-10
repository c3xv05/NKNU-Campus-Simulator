"""Fetch the source data of a drive route that has fixed OSRM waypoints (user 2026-12-10).

Currently: surface-n10 (平面道路「國10下」: 台22 → 鳳澄路 → 和平路 / 澄觀路 under the 國10
viaduct → 大中一路 → 民族一路 → 和平). Without the waypoints OSRM takes the 國10 itself (or small
streets around 鼎金), so they are part of the source. The script

1. asks router.project-osrm.org for the route through WAYPOINTS[id] (steps, node annotations)
   and writes routes/source/<id>-osrm.json;
2. downloads the OSM map around the line in ~1 km boxes (api.openstreetmap.org /api/0.6/map,
   waits and retries on errors) and writes
   - routes/source/<id>-osm-maxspeed.json: the OSRM nodes with the OSM way under each segment and
     its maxspeed (same format as highway / surface),
   - the tags of those ways merged into routes/source/osm-way-tags.json,
   - routes/source/<id>-side-ways.json: one-way ways named FRONTAGE_NAMES or MEDIAN_OSM near the
     line (fast / slow carriageways and the opposite carriageway, see build-drive-route.py),
   - routes/source/<id>-viaduct.json: the 國10 (高雄支線) motorway carriageways near the line, drawn
     overhead by drive-world.js.
Data (c) OpenStreetMap contributors, ODbL 1.0.
Usage: python scripts/fetch-drive-route-source.py surface-n10 [--cache FILE]   (cache = downloaded map, reused)
"""
import importlib.util, json, math, sys, time, urllib.error, urllib.request
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
UA = {'User-Agent': 'nknu-campus-simulator-route-build/1.0'}
# (lon, lat, snap radius m or None). Mid nodes of the southbound one-way ways under 國10
# (OSM 216631987, 738261139, 564684812, 822597910, 294650137, 277509893) and 大中一路 westbound.
WAYPOINTS = {
    'surface-n10': [
        (120.40432, 22.78178, None),           # 燕巢大門
        (120.3612779, 22.7374689, 8),          # 和平路一段
        (120.3594914, 22.7209785, 8),          # 和平路二段
        (120.3601021, 22.7064999, 8),          # 澄觀路二段
        (120.3542786, 22.6867272, 8),          # 澄觀路一段
        (120.3445718, 22.682052, 8),           # 澄觀路
        (120.3380873, 22.6791083, 8),          # 澄觀路（鼎金）
        (120.323291, 22.676789, 8),            # 大中一路
        (120.315312, 22.655489, None),         # 民族一路（與 surface 相同）
        (120.31995, 22.62564, None),           # 和平校區入口
    ],
}
KEEP = ('name', 'ref', 'highway', 'oneway', 'lanes', 'bridge', 'layer')
SIDE_KEEP = ('name', 'highway', 'oneway', 'lanes', 'motorcycle', 'bridge', 'layer')
BOX = 1000.0
VIADUCT_REF = '10'

spec = importlib.util.spec_from_file_location('B', ROOT / 'scripts/build-drive-route.py')
B = importlib.util.module_from_spec(spec)
spec.loader.exec_module(B)


def get(url, key='elements'):
    for attempt in range(7):
        try:
            return json.load(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120))
        except (urllib.error.URLError, ConnectionError, TimeoutError) as e:
            print('retry', e)
            time.sleep(15 * (attempt + 1))
    sys.exit('giving up on ' + url)


def main(rid):
    wps = WAYPOINTS[rid]
    url = ('https://router.project-osrm.org/route/v1/driving/' + ';'.join(f'{a},{b}' for a, b, _ in wps)
           + '?overview=full&geometries=geojson&steps=true&annotations=nodes&radiuses='
           + ';'.join('unlimited' if r is None else str(r) for _, _, r in wps))
    osrm = get(url)
    if osrm.get('code') != 'Ok':
        sys.exit(f'OSRM: {osrm.get("code")} {osrm.get("message")}')
    route = osrm['routes'][0]
    # (the demo server's node ids lose precision above 2^31-ish; nodes are matched by position below)
    for leg in route['legs']:
        leg.pop('annotation', None)
    (ROOT / f'routes/source/{rid}-osrm.json').write_text(json.dumps(osrm, ensure_ascii=False) + '\n')
    names = [st.get('name') for leg in route['legs'] for st in leg['steps']]
    if any(n == '高雄支線' for n in names):
        sys.exit('route takes the freeway')
    line = route['geometry']['coordinates']
    lon0, lat0 = line[0]
    # ~1 km boxes along the line
    boxes, cur, run = [], [line[0]], 0.0
    for a, b in zip(line, line[1:]):
        cur.append(b)
        run += math.hypot(*(p - q for p, q in zip(B.project(*a, lon0, lat0), B.project(*b, lon0, lat0))))
        if run >= BOX:
            boxes.append(cur); cur, run = [b], 0.0
    if len(cur) > 1:
        boxes.append(cur)
    nodes, ways = {}, {}
    pad = 0.0009
    cache = Path(CACHE) if CACHE else None
    if cache and cache.exists():
        c = json.loads(cache.read_text())
        nodes, ways = {int(k): v for k, v in c['nodes'].items()}, {int(k): v for k, v in c['ways'].items()}
        boxes = []
    for k, box in enumerate(boxes):
        lo = [min(c[0] for c in box) - pad, min(c[1] for c in box) - pad, max(c[0] for c in box) + pad, max(c[1] for c in box) + pad]
        for e in get('https://api.openstreetmap.org/api/0.6/map.json?bbox=' + ','.join(f'{v:.5f}' for v in lo))['elements']:
            if e['type'] == 'node':
                nodes[e['id']] = [e['lon'], e['lat']]
            elif e['type'] == 'way' and 'highway' in e.get('tags', {}):
                ways[e['id']] = e
        print(f'box {k + 1}/{len(boxes)}: {len(ways)} ways')
        time.sleep(3)
    if cache:
        cache.write_text(json.dumps({'nodes': nodes, 'ways': ways}))
    # route coordinates -> OSM nodes (same position to ~0.3 m; OSRM rounds to 6 decimals)
    grid = {}
    for nid, (lon, lat) in nodes.items():
        grid.setdefault((round(lon * 1e4), round(lat * 1e4)), []).append(nid)
    nodes_seq, seq_pos = [], []
    for lon, lat in line:
        best = None
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for nid in grid.get((round(lon * 1e4) + dx, round(lat * 1e4) + dy), ()):
                    d = abs(nodes[nid][0] - lon) + abs(nodes[nid][1] - lat)
                    if d < 4e-6 and (best is None or d < best[0]):
                        best = (d, nid)
        nid = best[1] if best else None
        if nid is None or not nodes_seq or nodes_seq[-1] != nid:
            nodes_seq.append(nid)
            seq_pos.append(nodes[nid] if nid is not None else [lon, lat])
    # node -> way runs (same format as the other <id>-osm-maxspeed.json)
    pair = {}
    for w in ways.values():
        for a, b in zip(w['nodes'], w['nodes'][1:]):
            pair[(a, b)] = pair[(b, a)] = w
    unmatched = sum(n is None for n in nodes_seq)
    if unmatched > 3:
        sys.exit(f'{unmatched} route points without an OSM node')
    coords = seq_pos
    runs, used = [], set()
    for k in range(len(nodes_seq) - 1):
        w = pair.get((nodes_seq[k], nodes_seq[k + 1])) if nodes_seq[k] is not None and nodes_seq[k + 1] is not None else None
        t = w['tags'] if w else {}
        key = w['id'] if w else None
        if runs and runs[-1]['way'] == key:
            runs[-1]['to'] = k + 1
        else:
            runs.append({'way': key, 'name': t.get('name'), 'highway': t.get('highway'), 'maxspeed': t.get('maxspeed'), 'from': k, 'to': k + 1})
        if w:
            used.add(w['id'])
    today = date.today().isoformat()
    (ROOT / f'routes/source/{rid}-osm-maxspeed.json').write_text(json.dumps({
        'note': f'OSM ways along the OSRM {rid} route (router.project-osrm.org, annotations=nodes, waypoints in '
                f'scripts/fetch-drive-route-source.py) with their maxspeed tags, read from api.openstreetmap.org on {today} '
                'by scripts/fetch-drive-route-source.py. Segments whose way was not resolved (way null) keep the previous '
                'value. Data © OpenStreetMap contributors, ODbL 1.0.',
        'coordinates': coords, 'runs': runs}, ensure_ascii=False) + '\n')
    tag_path = ROOT / 'routes/source/osm-way-tags.json'
    tags = json.loads(tag_path.read_text())
    for wid in sorted(used):
        tags['ways'][str(wid)] = {k: ways[wid]['tags'][k] for k in KEEP if k in ways[wid]['tags']}
    tags['ways'] = dict(sorted(tags['ways'].items(), key=lambda kv: int(kv[0])))
    tags['note'] = tags['note'].split(' Ways of ')[0] + f' Ways of {rid} added on {today} by scripts/fetch-drive-route-source.py.'
    tag_path.write_text(json.dumps(tags, ensure_ascii=False, indent=0) + '\n')
    pts = [B.project(lon, lat, lon0, lat0) for lon, lat in line]

    def near(c, dist):
        for lon, lat in c:
            x, z = B.project(lon, lat, lon0, lat0)
            if any(math.hypot(x - px, z - pz) < dist for px, pz in pts[::2]):
                return True
        return False

    def keep(w, keys, dist):
        c = [nodes[n] for n in w['nodes'] if n in nodes]
        return {'tags': {k: w['tags'][k] for k in keys if k in w['tags']}, 'coordinates': c} if len(c) > 1 and near(c, dist) else None

    side_names = tuple(B.FRONTAGE_NAMES.get(rid, ())) + tuple(B.MEDIAN_OSM.get(rid, ()))
    side = {str(w['id']): v for w in ways.values() if w['tags'].get('name') in side_names
            and w['tags'].get('oneway') == 'yes' and (v := keep(w, SIDE_KEEP, 75.0))}
    (ROOT / f'routes/source/{rid}-side-ways.json').write_text(json.dumps({
        'note': f'OSM one-way ways named {"/".join(side_names)} near the {rid} route (fast / slow carriageways '
                'and the opposite carriageway for the measured median), read from '
                f'api.openstreetmap.org on {today} by scripts/fetch-drive-route-source.py. Data © OpenStreetMap contributors, ODbL 1.0.',
        'ways': side}, ensure_ascii=False, separators=(',', ':')) + '\n')
    via = {str(w['id']): v for w in ways.values() if w['tags'].get('highway') == 'motorway'
           and w['tags'].get('ref') == VIADUCT_REF and (v := keep(w, ('name', 'ref', 'oneway', 'lanes', 'bridge', 'layer'), 80.0))}
    (ROOT / f'routes/source/{rid}-viaduct.json').write_text(json.dumps({
        'note': f'OSM 國道{VIADUCT_REF}號 carriageways near the {rid} route, read from api.openstreetmap.org on {today} by '
                'scripts/fetch-drive-route-source.py. Data © OpenStreetMap contributors, ODbL 1.0.',
        'ways': via}, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f'{rid}: {route["distance"]:.0f} m, {len(runs)} runs, {len(used)} ways, {len(side)} side ways, {len(via)} viaduct ways')


CACHE = None
if __name__ == '__main__':
    a = sys.argv[1:]
    if '--cache' in a:
        CACHE = a[a.index('--cache') + 1]; del a[a.index('--cache'):a.index('--cache') + 2]
    main(a[0] if a else 'surface-n10')

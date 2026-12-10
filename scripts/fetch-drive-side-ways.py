"""Fetch the OSM carriageways beside the surface route (user 2026-12-10: 快慢車道分隔).

On 高楠公路 / 民族一路 each direction is mapped as two parallel one-way ways: the fast road
(快車道, often motorcycle=no) and the slow road (慢車道) beyond a separator island. OSRM follows
one of them; the route builder needs the other. This script walks the OSRM line of the surface
route (routes/source/surface-osrm.json) in ~1 km boxes, downloads each box (/api/0.6/map.json,
waits and retries on HTTP 429), and keeps the highway ways named in FRONTAGE_NAMES
(scripts/build-drive-route.py) that come within SIDE_RANGE m of the line, with their tags
(name, highway, oneway, lanes, motorcycle, bridge, layer) and [lon, lat] nodes.
Writes routes/source/surface-side-ways.json. Data (c) OpenStreetMap contributors, ODbL 1.0.
Usage: python scripts/fetch-drive-side-ways.py
"""
import importlib.util, json, math, sys, time, urllib.error, urllib.request
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'routes/source/surface-side-ways.json'
KEEP = ('name', 'highway', 'oneway', 'lanes', 'motorcycle', 'bridge', 'layer')
SIDE_RANGE = 45.0
BOX_POINTS = 1000.0   # metres of route per box

spec = importlib.util.spec_from_file_location('B', ROOT / 'scripts/build-drive-route.py')
B = importlib.util.module_from_spec(spec)
spec.loader.exec_module(B)


def get(url):
    for attempt in range(7):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'nknu-campus-simulator-route-build/1.0'})
            return json.load(urllib.request.urlopen(req, timeout=120))['elements']
        except urllib.error.HTTPError:
            time.sleep(20 * (attempt + 1))
    sys.exit('giving up on ' + url)


def main():
    line = json.loads((ROOT / 'routes/source/surface-osrm.json').read_text())['routes'][0]['geometry']['coordinates']
    lon0, lat0 = line[0]
    pts = [B.project(lon, lat, lon0, lat0) for lon, lat in line]
    names = set(B.FRONTAGE_NAMES['surface'])
    # route stretches on the named roads (from the OSRM steps) -> boxes of ~1 km
    steps = [st for leg in json.loads((ROOT / 'routes/source/surface-osrm.json').read_text())['routes'][0]['legs'] for st in leg['steps']]
    coords = [c for st in steps if st.get('name') in names for c in st['geometry']['coordinates']]
    boxes, cur, run = [], [], 0.0
    for a, b in zip(coords, coords[1:]):
        cur.append(a)
        run += math.hypot(*(p - q for p, q in zip(B.project(*a, lon0, lat0), B.project(*b, lon0, lat0))))
        if run >= BOX_POINTS:
            cur.append(b); boxes.append(cur); cur, run = [b], 0.0
    if len(cur) > 1:
        boxes.append(cur)
    pad = 0.0006
    ways, nodes = {}, {}
    for k, box in enumerate(boxes):
        lo = [min(c[0] for c in box) - pad, min(c[1] for c in box) - pad, max(c[0] for c in box) + pad, max(c[1] for c in box) + pad]
        for e in get('https://api.openstreetmap.org/api/0.6/map.json?bbox=' + ','.join(f'{v:.5f}' for v in lo)):
            if e['type'] == 'node':
                nodes[e['id']] = [e['lon'], e['lat']]
            elif e['type'] == 'way' and e.get('tags', {}).get('name') in names and 'highway' in e['tags']:
                ways[e['id']] = e
        print(f'box {k + 1}/{len(boxes)}: {len(ways)} ways')
        time.sleep(3)
    keep = {}
    for wid, e in sorted(ways.items()):
        c = [nodes[n] for n in e['nodes'] if n in nodes]
        near = False
        for lon, lat in c:
            x, z = B.project(lon, lat, lon0, lat0)
            if any(math.hypot(x - px, z - pz) < SIDE_RANGE + 30 for px, pz in pts[::3]):
                near = True; break
        if near and len(c) > 1:
            keep[str(wid)] = {'tags': {k: e['tags'][k] for k in KEEP if k in e['tags']}, 'coordinates': c}
    OUT.write_text(json.dumps({
        'note': 'OSM ways named %s near the surface route, read from api.openstreetmap.org on %s by '
                'scripts/fetch-drive-side-ways.py. Data © OpenStreetMap contributors, ODbL 1.0.' % ('/'.join(sorted(names)), date.today().isoformat()),
        'ways': keep}, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f'{len(keep)} ways -> {OUT.relative_to(ROOT)}')


if __name__ == '__main__':
    main()

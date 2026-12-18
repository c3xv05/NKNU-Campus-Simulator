"""Fetch the OSM roads of the four interchanges on the drive routes (user 2026-12-11: ramps in
their real places, and leaving the freeway for the surface roads).

For each interchange in INTERCHANGES the OSM map (api.openstreetmap.org /api/0.6/map) is read in
small tiles over its box, and every highway=* way there is kept with its nodes and the tags in KEEP.
Writes routes/source/interchanges-osm.json. Data (c) OpenStreetMap contributors, ODbL 1.0.
Usage: python scripts/fetch-drive-interchanges.py [--cache FILE]   (cache = downloaded tiles, reused)
"""
import json, math, sys, time, urllib.error, urllib.request
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
UA = {'User-Agent': 'nknu-campus-simulator-route-build/1.0'}
# name: (west, south, east, north) — boxes around the ramps of each interchange (OSRM steps / OSM)
INTERCHANGES = {
    '燕巢交流道': (120.3605, 22.7495, 120.3770, 22.7640),
    '仁武交流道': (120.3520, 22.6900, 120.3680, 22.7160),
    '鼎金系統交流道': (120.3130, 22.6590, 120.3420, 22.6850),
    '高雄交流道': (120.3290, 22.6200, 120.3440, 22.6440),
}
TILE = 0.006
KEEP = ('name', 'ref', 'highway', 'oneway', 'lanes', 'bridge', 'layer', 'tunnel', 'junction', 'destination', 'maxspeed', 'motorcycle')


def get(url):
    for attempt in range(7):
        try:
            return json.load(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120))
        except (urllib.error.URLError, ConnectionError, TimeoutError) as e:
            print('retry', e, file=sys.stderr)
            time.sleep(15 * (attempt + 1))
    sys.exit('giving up on ' + url)


def main(cache=None):
    tiles = json.loads(Path(cache).read_text()) if cache and Path(cache).exists() else {}
    nodes, ways, boxes = {}, {}, {}
    for name, (w, s, e, n) in INTERCHANGES.items():
        boxes[name] = [w, s, e, n]
        nxt, nyt = math.ceil((e - w) / TILE), math.ceil((n - s) / TILE)
        for i in range(nxt):
            for j in range(nyt):
                bb = [w + i * TILE, s + j * TILE, min(e, w + (i + 1) * TILE), min(n, s + (j + 1) * TILE)]
                key = ','.join(f'{v:.4f}' for v in bb)
                if key not in tiles:
                    els = get('https://api.openstreetmap.org/api/0.6/map.json?bbox=' + key)['elements']
                    hw = [x for x in els if x['type'] == 'way' and 'highway' in x.get('tags', {})]
                    need = {nd for x in hw for nd in x['nodes']}
                    tiles[key] = {'ways': hw, 'nodes': [x for x in els if x['type'] == 'node' and x['id'] in need]}
                    if cache:
                        Path(cache).write_text(json.dumps(tiles))
                    print(name, key, len(hw), file=sys.stderr)
                    time.sleep(1.0)
                for x in tiles[key]['nodes']:
                    nodes[x['id']] = [x['lon'], x['lat']]
                for x in tiles[key]['ways']:
                    old = ways.get(x['id'])
                    if old is None or len(x['nodes']) > len(old['nodes']):
                        ways[x['id']] = {'tags': {k: x['tags'][k] for k in KEEP if k in x['tags']}, 'nodes': x['nodes']}
    used = {nd for w in ways.values() for nd in w['nodes']}
    out = {
        'note': f'OSM highway ways around the interchanges of the drive routes, read tile by tile from api.openstreetmap.org '
                f'(/api/0.6/map) on {date.today().isoformat()} by scripts/fetch-drive-interchanges.py. A way crossing a box edge '
                'keeps only the nodes read. Data © OpenStreetMap contributors, ODbL 1.0.',
        'interchanges': boxes,
        'ways': {str(k): ways[k] for k in sorted(ways)},
        'nodes': {str(k): [round(nodes[k][0], 7), round(nodes[k][1], 7)] for k in sorted(used) if k in nodes},
    }
    path = ROOT / 'routes/source/interchanges-osm.json'
    path.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n')
    links = sum(1 for w in ways.values() if w['tags'].get('highway') == 'motorway_link')
    print(f'{path.relative_to(ROOT)}: {len(ways)} ways ({links} motorway_link), {len(out["nodes"])} nodes, {path.stat().st_size / 1024:.0f} KB')


if __name__ == '__main__':
    a = sys.argv[1:]
    main(a[a.index('--cache') + 1] if '--cache' in a else None)

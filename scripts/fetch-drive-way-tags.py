"""Fetch the OSM tags of the ways the drive routes follow (user 2026-12-09: route accuracy).

Reads the way ids in routes/source/<id>-osm-maxspeed.json (highway, surface), downloads their tags
from api.openstreetmap.org (/api/0.6/ways.json, 25 per request, waits and retries on HTTP 429)
and writes routes/source/osm-way-tags.json with the tags the route builder uses
(name, ref, highway, oneway, lanes, bridge, layer). Data (c) OpenStreetMap contributors, ODbL 1.0.
Usage: python scripts/fetch-drive-way-tags.py [--cache FILE]   (cache = raw tag JSON keyed by way id)
"""
import json, sys, time, urllib.error, urllib.request
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'routes/source/osm-way-tags.json'
KEEP = ('name', 'ref', 'highway', 'oneway', 'lanes', 'bridge', 'layer')
ROUTES = ('highway', 'surface', 'surface-n10')


def main(cache):
    ids = set()
    for rid in ROUTES:
        ids |= {r['way'] for r in json.loads((ROOT / f'routes/source/{rid}-osm-maxspeed.json').read_text())['runs'] if r['way']}
    have = {}
    if cache and Path(cache).exists():
        have = {int(k): v for k, v in json.loads(Path(cache).read_text()).items()}
    todo = sorted(i for i in ids if i not in have)
    i, fails = 0, 0
    while i < len(todo):
        batch = todo[i:i + 25]
        url = 'https://api.openstreetmap.org/api/0.6/ways.json?ways=' + ','.join(map(str, batch))
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'nknu-campus-simulator-route-build/1.0'})
            for e in json.load(urllib.request.urlopen(req, timeout=40))['elements']:
                have[e['id']] = e.get('tags', {})
            i += 25; fails = 0; time.sleep(3)
        except urllib.error.HTTPError as e:
            fails += 1
            if fails > 6:
                sys.exit(f'giving up after HTTP {e.code}')
            time.sleep(20 * fails)
    missing = ids - set(have)
    if missing:
        sys.exit(f'missing tags for {len(missing)} ways')
    ways = {str(w): {k: have[w][k] for k in KEEP if k in have[w]} for w in sorted(ids)}
    OUT.write_text(json.dumps({
        'note': 'Tags of the OSM ways in routes/source/{highway,surface}-osm-maxspeed.json, read from '
                f'api.openstreetmap.org on {date.today().isoformat()} by scripts/fetch-drive-way-tags.py. '
                'Data © OpenStreetMap contributors, ODbL 1.0.',
        'ways': ways}, ensure_ascii=False, indent=0) + '\n')
    print(f'{len(ways)} ways -> {OUT.relative_to(ROOT)}')


if __name__ == '__main__':
    a = sys.argv[1:]
    main(a[a.index('--cache') + 1] if '--cache' in a else None)

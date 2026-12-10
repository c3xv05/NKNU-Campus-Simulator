"""Fetch the OSM geometry of the 機車專用道 the surface route's scooters take (user 2026-12-10).

At the 高楠公路 rail overpass in 楠梓 (OSM 23939182 / 271982159) scooters do not use the main
deck: southbound they ride a parallel scooter-only bridge, northbound a ground-level lane beside
the overpass. The way ids are listed in scripts/build-drive-route.py (SCOOTER_PATHS); this script
downloads each way with its nodes (/api/0.6/way/<id>/full.json, waits and retries on HTTP 429)
and writes routes/source/scooter-paths-osm.json (tags + [lon, lat] per node).
Data (c) OpenStreetMap contributors, ODbL 1.0.
Usage: python scripts/fetch-drive-scooter-paths.py
"""
import importlib.util, json, sys, time, urllib.error, urllib.request
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'routes/source/scooter-paths-osm.json'
KEEP = ('name', 'highway', 'oneway', 'bridge', 'layer', 'motorcycle', 'motorcar', 'motor_vehicle')

spec = importlib.util.spec_from_file_location('B', ROOT / 'scripts/build-drive-route.py')
B = importlib.util.module_from_spec(spec)
spec.loader.exec_module(B)


def fetch(way):
    for attempt in range(7):
        try:
            req = urllib.request.Request(f'https://api.openstreetmap.org/api/0.6/way/{way}/full.json',
                                         headers={'User-Agent': 'nknu-campus-simulator-route-build/1.0'})
            els = json.load(urllib.request.urlopen(req, timeout=40))['elements']
            nodes = {e['id']: [e['lon'], e['lat']] for e in els if e['type'] == 'node'}
            w = next(e for e in els if e['type'] == 'way')
            return {'tags': {k: w['tags'][k] for k in KEEP if k in w.get('tags', {})},
                    'coordinates': [nodes[n] for n in w['nodes']]}
        except urllib.error.HTTPError as e:
            time.sleep(20 * (attempt + 1))
    sys.exit(f'giving up on way {way}')


def main():
    ids = sorted({w for paths in B.SCOOTER_PATHS.values() for p in paths for w in p['ways']})
    ways = {}
    for w in ids:
        ways[str(w)] = fetch(w)
        time.sleep(2)
    OUT.write_text(json.dumps({
        'note': 'OSM 機車專用道 ways used by scripts/build-drive-route.py (SCOOTER_PATHS), read from '
                f'api.openstreetmap.org on {date.today().isoformat()} by scripts/fetch-drive-scooter-paths.py. '
                'Data © OpenStreetMap contributors, ODbL 1.0.',
        'ways': ways}, ensure_ascii=False, indent=0) + '\n')
    print(f'{len(ways)} ways -> {OUT.relative_to(ROOT)}')


if __name__ == '__main__':
    main()

"""Compare the drive-route model assumptions with the OSM tags of the ways the OSRM route follows.

Read-only diagnostic (writes only the optional --cache file). For every OSM way run listed in
routes/source/<id>-osm-maxspeed.json it fetches the way tags (api.openstreetmap.org, rate-limited,
cached) and reports, length-weighted per road:
  * lanes per direction: model (routes/<id>/route.json samples.lanes) vs OSM `lanes` (oneway=yes -> as
    tagged; two-way -> half);
  * elevation: model height above ground (samples.y - samples.groundY) vs OSM bridge/layer;
  * lateral offset: distance from the centre of the model's own lanes (drive-world.js cross
    section) to the OSM line, on roads that build-drive-route.py treats as one-way carriageways
    (OSM dual carriageways are separate one-way ways and OSRM follows the one driven on).
Tags come from routes/source/osm-way-tags.json (scripts/fetch-drive-way-tags.py); ways missing
there are fetched (and kept in --cache when given).
Usage: python scripts/analyze-route-osm-tags.py [--cache FILE] [id ...]
Data (c) OpenStreetMap contributors, ODbL 1.0.
"""
import importlib.util, json, math, sys, time, urllib.error, urllib.request
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
_spec = importlib.util.spec_from_file_location('build_drive_route', ROOT / 'scripts/build-drive-route.py')
B = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(B)


def fetch_tags(ids, cache):
    have = {}
    tag_file = ROOT / 'routes/source/osm-way-tags.json'
    if tag_file.exists():
        have = {int(k): v for k, v in json.loads(tag_file.read_text())['ways'].items()}
    if cache and Path(cache).exists():
        have = {int(k): v for k, v in json.loads(Path(cache).read_text()).items()}
    todo = [i for i in sorted(ids) if i not in have]
    i, fails = 0, 0
    while i < len(todo) and fails < 6:
        batch = todo[i:i + 25]
        url = 'https://api.openstreetmap.org/api/0.6/ways.json?ways=' + ','.join(map(str, batch))
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'nknu-sim-route-check/1.0'})
            for e in json.load(urllib.request.urlopen(req, timeout=40))['elements']:
                have[e['id']] = e.get('tags', {})
            i += 25; fails = 0; time.sleep(3)
        except urllib.error.HTTPError as e:      # 429 happens on the first call; waiting works
            fails += 1; time.sleep(20 * fails)
    if cache:
        Path(cache).write_text(json.dumps(have, ensure_ascii=False))
    return have


def seg_dist(p, a, b):
    dx, dz = b[0] - a[0], b[1] - a[1]
    t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / ((dx * dx + dz * dz) or 1.0)))
    return math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz)


def osm_lanes_per_dir(t):
    try:
        n = int(t.get('lanes', ''))
    except ValueError:
        return None
    return n if t.get('oneway') == 'yes' else n / 2


def analyze(rid, tags):
    m = json.loads((ROOT / f'routes/source/{rid}-osm-maxspeed.json').read_text())
    rj = json.loads((ROOT / f'routes/{rid}/route.json').read_text())
    smp, step = rj['samples'], rj['step']
    # sample index of each OSM coordinate (nearest model sample in a window)
    co, R = m['coordinates'], 6371008.8
    lon0, lat0 = rj['origin']
    pts = [(math.radians(lo - lon0) * R * math.cos(math.radians(lat0)), -math.radians(la - lat0) * R) for lo, la in co]
    idx, j = [], 0
    for p in pts:
        best, bj = 1e18, j
        for k in range(max(0, j - 5), min(len(smp['x']), j + 400)):
            d = (smp['x'][k] - p[0]) ** 2 + (smp['z'][k] - p[1]) ** 2
            if d < best: best, bj = d, k
        idx.append(bj); j = bj
    oneway = B.oneway_names()
    raw = pts
    agg = defaultdict(lambda: defaultdict(float))
    for r in m['runs']:
        if not r['way']:
            continue
        t = tags.get(r['way'], {})
        a, b = idx[r['from']], idx[r['to']]
        if b <= a:
            continue
        L = (b - a) * step
        mid = (a + b) // 2
        nm = rj['names'][smp['name'][mid]]
        kind = nm['kind']
        lanes_m = round(smp['lanes'][mid])
        lanes_o = osm_lanes_per_dir(t)
        lift = smp['y'][mid] - smp['groundY'][mid]
        osm_elev = 'bridge' if t.get('bridge') else 'ground'
        key = (nm['name'], kind, lanes_m, lanes_o, f'{lift:.0f} m', osm_elev + (f" layer{t['layer']}" if t.get('layer') else ''))
        agg[key]['len'] += L
        # measured distance from the centre of the model's own lanes to the OSM line
        if kind != 'ramp' and oneway.get(nm['name']):
            off = 0.0
            for i in range(a, b):
                k0, k1 = max(0, i - 1), min(len(smp['x']) - 1, i + 1)
                tx, tz = smp['x'][k1] - smp['x'][k0], smp['z'][k1] - smp['z'][k0]
                l = math.hypot(tx, tz) or 1.0
                u = B.own_lane_centre(kind, smp['lanes'][i], nm.get('median', 0.0))
                px, pz = smp['x'][i] - tz / l * u, smp['z'][i] + tx / l * u
                off += min(seg_dist((px, pz), raw[k], raw[k + 1]) for k in range(max(0, r['from'] - 3), min(len(raw) - 1, r['to'] + 3)))
            agg[key]['off'] += off * step
            agg[key]['offLen'] += L
    print(f'== {rid}')
    print('   road | kind | model lanes/dir | OSM lanes/dir | model lift | OSM | length m | own-lane centre to OSM line m')
    mism = {'lanes': 0.0, 'elev': 0.0}; total = 0.0
    for k, v in sorted(agg.items(), key=lambda kv: -kv[1]['len']):
        if v['len'] < 200:
            continue
        flag = ''
        if k[3] is not None and abs(k[2] - k[3]) >= 1: flag += ' LANES'; mism['lanes'] += v['len']
        if (k[4] != '0 m') != k[5].startswith('bridge'): flag += ' ELEV'; mism['elev'] += v['len']
        total += v['len']
        off = f'{v["off"] / v["offLen"]:.1f}' if v['offLen'] else 'two-way/ramp'
        print(f'   {k[0]} | {k[1]} | {k[2]} | {k[3]} | {k[4]} | {k[5]} | {v["len"]:.0f} | {off}{flag}')
    print(f'   runs >=200 m covered {total:.0f} m; lane-count mismatch {mism["lanes"]:.0f} m; elevation/bridge mismatch {mism["elev"]:.0f} m')


args = sys.argv[1:]
cache = None
if '--cache' in args:
    i = args.index('--cache'); cache = args[i + 1]; del args[i:i + 2]
ids = args or ['highway', 'surface']
way_ids = set()
for rid in ids:
    way_ids |= {r['way'] for r in json.loads((ROOT / f'routes/source/{rid}-osm-maxspeed.json').read_text())['runs'] if r['way']}
tags = fetch_tags(way_ids, cache)
for rid in ids:
    analyze(rid, tags)

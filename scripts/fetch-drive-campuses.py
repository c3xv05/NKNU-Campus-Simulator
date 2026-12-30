"""Campuses passed on the drive (user 2026-12-12: 經過的國立高雄科技大學以及樹德科技大學也依建物形狀
大概蓋一個雛形). Reads the OSM map (api.openstreetmap.org /api/0.6/map.json) in small tiles over each
campus box, takes the campus outline (amenity=university relation / way named in CAMPUSES) and every
building way whose centre lies inside it, and writes routes/campuses.json in the common drive frame
(origin = the Yanchao gate, scripts/build-drive-route.py FRAME_ORIGIN): outline, building footprints
and their levels (building:levels, else a model default by footprint area). Footprints and names are
OSM facts; heights without building:levels, roofs and facades are MODEL APPROXIMATIONS.
Data (c) OpenStreetMap contributors, ODbL 1.0.
Usage: python scripts/fetch-drive-campuses.py [--cache FILE]
"""
import json, math, sys, time, urllib.error, urllib.request
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
UA = {'User-Agent': 'nknu-campus-simulator-route-build/1.0'}
R = 6371008.8
FRAME_ORIGIN = (120.40432, 22.78178)          # = scripts/build-drive-route.py
# id: (name of the OSM campus, short label, (west, south, east, north))
CAMPUSES = {
    'stu': ('樹德科技大學', '樹德科大', (120.3680, 22.7580, 120.3840, 22.7700)),
    'nkust-jiangong': ('國立高雄科技大學建工校區', '高科大建工', (120.3220, 22.6450, 120.3360, 22.6570)),
}
TILE = 0.004


# name plate beside the entrance (NLSC 2024 orthophoto), where it is not the point closest to the road
GATES = {'stu': [-2971.57, 1872.89]}

def get(url):
    for attempt in range(7):
        try:
            return json.load(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180))
        except (urllib.error.URLError, ConnectionError, TimeoutError) as e:
            print('retry', e, file=sys.stderr)
            time.sleep(15 * (attempt + 1))
    sys.exit('giving up on ' + url)


def project(lon, lat):
    lon0, lat0 = FRAME_ORIGIN
    return (round(math.radians(lon - lon0) * R * math.cos(math.radians(lat0)), 2), round(-math.radians(lat - lat0) * R, 2))


def area(p):
    return sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1] for i in range(len(p))) / 2


def inside(poly, x, z):
    c = False
    for i in range(len(poly)):
        (x0, z0), (x1, z1) = poly[i], poly[i - 1]
        if (z0 > z) != (z1 > z) and x < x0 + (z - z0) * (x1 - x0) / (z1 - z0):
            c = not c
    return c


def rings(way_ids, ways):
    """Join member ways into closed rings (node id lists)."""
    segs = [list(ways[w]['nodes']) for w in way_ids if w in ways]
    out = []
    while segs:
        ring = segs.pop(0)
        grown = True
        while ring[0] != ring[-1] and grown:
            grown = False
            for k, sg in enumerate(segs):
                if sg[0] == ring[-1]: ring += sg[1:]
                elif sg[-1] == ring[-1]: ring += sg[::-1][1:]
                elif sg[-1] == ring[0]: ring = sg + ring[1:]
                elif sg[0] == ring[0]: ring = sg[::-1] + ring[1:]
                else: continue
                segs.pop(k); grown = True; break
        if ring[0] == ring[-1]:
            out.append(ring)
    return out


def levels(tags, a):
    for k in ('building:levels',):
        try:
            return max(1, int(float(tags[k])))
        except (KeyError, ValueError):
            pass
    if 'height' in tags:
        try:
            return max(1, round(float(tags['height'].split()[0]) / 3.6))
        except ValueError:
            pass
    return 2 if a < 250 else 4 if a < 1500 else 6        # model default (no OSM levels)


def main(cache=None):
    tiles = json.loads(Path(cache).read_text()) if cache and Path(cache).exists() else {}
    out = []
    for cid, (osm_name, label, (w, s, e, n)) in CAMPUSES.items():
        nodes, ways, rels = {}, {}, {}
        for i in range(math.ceil((e - w) / TILE)):
            for j in range(math.ceil((n - s) / TILE)):
                key = ','.join(f'{v:.4f}' for v in (w + i * TILE, s + j * TILE, min(e, w + (i + 1) * TILE), min(n, s + (j + 1) * TILE)))
                if key not in tiles:
                    els = get('https://api.openstreetmap.org/api/0.6/map.json?bbox=' + key)['elements']
                    keep = [x for x in els if x['type'] in ('way', 'relation') and ('building' in x.get('tags', {}) or x.get('tags', {}).get('amenity') == 'university' or x['type'] == 'way')]
                    need = {nd for x in keep if x['type'] == 'way' for nd in x['nodes']}
                    tiles[key] = keep + [x for x in els if x['type'] == 'node' and x['id'] in need]
                    if cache:
                        Path(cache).write_text(json.dumps(tiles))
                    print(cid, key, len(keep), file=sys.stderr)
                    time.sleep(1.0)
                for x in tiles[key]:
                    if x['type'] == 'node': nodes[x['id']] = (x['lon'], x['lat'])
                    elif x['type'] == 'way':
                        old = ways.get(x['id'])
                        if old is None or len(x['nodes']) > len(old['nodes']): ways[x['id']] = x
                    else: rels[x['id']] = x
        campus = next((r for r in rels.values() if r.get('tags', {}).get('name') == osm_name), None)
        if campus:
            outer = [m['ref'] for m in campus['members'] if m['type'] == 'way' and m.get('role', 'outer') in ('outer', '')]
            ring_ids = max(rings(outer, ways), key=len)
        else:
            way = next(x for x in ways.values() if x.get('tags', {}).get('name') == osm_name)
            ring_ids = way['nodes']
        outline = [project(*nodes[i]) for i in ring_ids[:-1] if i in nodes]
        blds = []
        for x in ways.values():
            t = x.get('tags', {})
            if 'building' not in t or x['nodes'][0] != x['nodes'][-1] or not all(i in nodes for i in x['nodes']):
                continue
            poly = [project(*nodes[i]) for i in x['nodes'][:-1]]
            cx, cz = sum(p[0] for p in poly) / len(poly), sum(p[1] for p in poly) / len(poly)
            if len(poly) < 3 or not inside(outline, cx, cz):
                continue
            a = abs(area(poly))
            if a < 20:
                continue
            blds.append({'id': x['id'], 'name': t.get('name', ''), 'levels': levels(t, a), 'levelsOsm': 'building:levels' in t, 'poly': poly})
        blds.sort(key=lambda b: b['id'])
        out.append({'id': cid, 'name': osm_name, 'label': label, **({'gateAt': GATES[cid]} if cid in GATES else {}), 'osm': campus['id'] if campus else None, 'outline': outline, 'buildings': blds})
        print(cid, osm_name, len(outline), 'outline pts,', len(blds), 'buildings', file=sys.stderr)
    doc = {'version': 1, 'frame': {'origin': FRAME_ORIGIN, 'note': 'x east, z south, metres (common drive frame)'},
           'source': f'api.openstreetmap.org /api/0.6/map ({date.today().isoformat()}), (c) OpenStreetMap contributors, ODbL 1.0',
           'approximation': 'footprints and names from OSM; heights without building:levels, roofs and facades are model approximations',
           'campuses': out}
    (ROOT / 'routes/campuses.json').write_text(json.dumps(doc, ensure_ascii=False, separators=(',', ':')))


if __name__ == '__main__':
    main(sys.argv[sys.argv.index('--cache') + 1] if '--cache' in sys.argv else None)

"""Fetch named landmarks along the drive routes (user 2026-12-05: 沿路經過的地標或學校).

Reads small OSM map tiles (api.openstreetmap.org /api/0.6/map, ~540 m square, one at a time)
around every route in routes/source/<id>-osm-maxspeed.json and keeps only named schools,
universities, hospitals, temples/churches, parks, stadiums, stations, malls, libraries, police /
fire stations, attractions, historic features and named buildings of 8+ levels. Writes
routes/source/landmarks-osm.json (data © OpenStreetMap contributors, ODbL 1.0). Resumable: a
partial run leaves .landmarks-cache.json next to the output. With `--add <route>` only the tiles of
that route not covered by the others are read and only features not yet in the file are added. Overpass was unreachable from the
build environment on 2026-12-05, hence the tile reader.
"""
import json, math, os, re, sys, time, urllib.request, xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'routes/source'
OUT = SRC / 'landmarks-osm.json'
CACHE = SRC / '.landmarks-cache.json'
HALF = 0.0025
KEEP = {'amenity': {'school', 'university', 'college', 'kindergarten', 'hospital', 'place_of_worship', 'townhall', 'library', 'police', 'fire_station'},
        'leisure': {'stadium', 'park', 'sports_centre'}, 'tourism': {'attraction', 'museum'}, 'shop': {'mall', 'department_store'}, 'railway': {'station'}}
TAGS = {'name', 'amenity', 'leisure', 'tourism', 'shop', 'railway', 'station', 'historic', 'religion', 'building', 'building:levels', 'height', 'operator'}


def levels(v):
    m = re.match(r'\s*(\d+)', v or '')
    return int(m.group(1)) if m else 0


def wanted(tags):
    if 'name' not in tags:
        return False
    if any(tags.get(k) in v for k, v in KEEP.items()) or 'historic' in tags:
        return True
    return bool(tags.get('building')) and levels(tags.get('building:levels')) >= 8


def tile_centres(route_ids, skip=()):
    centres = []
    for rid in route_ids:
        last = None
        for lo, la in json.loads((SRC / f'{rid}-osm-maxspeed.json').read_text())['coordinates']:
            if last is None or math.hypot((lo - last[0]) * 102600, (la - last[1]) * 111000) > 420:
                if not any(abs(lo - a) < HALF * 0.7 and abs(la - b) < HALF * 0.7 for a, b in list(centres) + list(skip)):
                    centres.append((lo, la))
                last = (lo, la)
    return centres


def main(route_ids, add=()):
    """add: routes whose tiles are read in addition to an existing landmarks-osm.json; features
    already there are kept as they are (the other routes do not change), only new ones are added."""
    existing = json.loads(OUT.read_text())['features'] if add else {}
    centres = tile_centres(add, tile_centres(route_ids)) if add else tile_centres(route_ids)
    cache = json.loads(CACHE.read_text()) if CACHE.exists() else {'done': [], 'found': {}}
    done, found = set(cache['done']), cache['found']
    for k, (lo, la) in enumerate(centres):
        key = f'{lo:.4f},{la:.4f}'
        if key in done:
            continue
        url = f'https://api.openstreetmap.org/api/0.6/map?bbox={lo-HALF:.5f},{la-HALF:.5f},{lo+HALF:.5f},{la+HALF:.5f}'
        raw = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'campus-sim-route-builder/1.0'}), timeout=90).read()
        x = ET.fromstring(raw)
        nodes = {n.get('id'): (float(n.get('lon')), float(n.get('lat'))) for n in x.iter('node')}
        for el in list(x):
            if el.tag not in ('node', 'way'):
                continue
            tags = {t.get('k'): t.get('v') for t in el.findall('tag')}
            if not wanted(tags):
                continue
            fid = el.tag[0] + el.get('id')
            geom = [[float(el.get('lon')), float(el.get('lat'))]] if el.tag == 'node' else [list(nodes[n.get('ref')]) for n in el.findall('nd') if n.get('ref') in nodes]
            if fid not in found or len(geom) > len(found[fid]['geom']):
                found[fid] = {'tags': {t: v for t, v in tags.items() if t in TAGS}, 'geom': geom}
        done.add(key)
        CACHE.write_text(json.dumps({'done': sorted(done), 'found': found}, ensure_ascii=False))
        print(k, len(found), file=sys.stderr)
        time.sleep(1.0)
    note = 'Named landmarks within ~270 m of the drive routes, read tile by tile from api.openstreetmap.org (/api/0.6/map) on %s. Ways keep the nodes inside the tiles read. Data © OpenStreetMap contributors, ODbL 1.0.' % time.strftime('%Y-%m-%d')
    if add:
        prev = json.loads(OUT.read_text())['note'].split(' Added for ')[0]
        note = prev + ' Added for %s on %s (new features only).' % ('/'.join(add), time.strftime('%Y-%m-%d'))
        found = {**{k: v for k, v in found.items() if k not in existing}, **existing}
    OUT.write_text(json.dumps({'note': note,
                               'features': {k: found[k] for k in sorted(found)}}, ensure_ascii=False, separators=(',', ':')) + '\n')
    if CACHE.exists():
        CACHE.unlink()


if __name__ == '__main__':
    a = sys.argv[1:]
    if '--add' in a:   # python scripts/fetch-drive-landmarks.py highway surface --add surface-n10
        k = a.index('--add')
        main(a[:k] or ['highway', 'surface'], tuple(a[k + 1:]))
    else:
        main(a or ['highway', 'surface'])

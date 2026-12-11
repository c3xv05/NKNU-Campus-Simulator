#!/usr/bin/env python3
"""Fetch Mapzen Terrarium (USGS SRTM, zoom 14) ground elevations along the drive routes.

Saves compact per-route elevation profiles to routes/source/drive-elevation.json so
scripts/build-drive-route.py can build real terrain elevation completely offline and
deterministically. Uses the same Mapzen Terrain Tiles / USGS SRTM source as
scripts/sample-terrain.py (see SOURCES.md).

Usage:
    python scripts/fetch-drive-elevation.py [route_id ...]
"""
import datetime
import json
import math
import sys
import urllib.request
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ROUTES = ('highway', 'highway-north', 'surface', 'surface-n10')
ZOOM = 14
SAMPLE_STEP = 16.0  # metres along the OSRM polyline (finer than SRTM ~30 m resolution)
CACHE = Path('/tmp/nknu-elevation-tiles')
R = 6371008.8

tiles = {}


def pixel(x, y):
    tx, ty = x // 256, y // 256
    key = (tx, ty)
    if key not in tiles:
        CACHE.mkdir(parents=True, exist_ok=True)
        f = CACHE / f'{ZOOM}-{tx}-{ty}.png'
        if not f.exists():
            url = f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{ZOOM}/{tx}/{ty}.png'
            req = urllib.request.Request(url, headers={'User-Agent': 'NKNU-Campus-Simulator/1.0'})
            with urllib.request.urlopen(req, timeout=30) as resp:
                f.write_bytes(resp.read())
        tiles[key] = Image.open(f).convert('RGB')
    r, g, b = tiles[key].getpixel((x % 256, y % 256))
    return r * 256 + g + b / 256 - 32768


def elev_ll(lon, lat):
    px = (lon + 180.0) / 360.0 * (2 ** ZOOM) * 256 - 0.5
    py = (1.0 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2.0 * (2 ** ZOOM) * 256 - 0.5
    ix, iy = math.floor(px), math.floor(py)
    fx, fy = px - ix, py - iy
    return (
        (pixel(ix, iy) * (1 - fx) + pixel(ix + 1, iy) * fx) * (1 - fy)
        + (pixel(ix, iy + 1) * (1 - fx) + pixel(ix + 1, iy + 1) * fx) * fy
    )


def sample_route(route_id):
    src = json.loads((ROOT / f'routes/source/{route_id}-osrm.json').read_text())
    coords = []
    for leg in src['routes'][0]['legs']:
        for st in leg['steps']:
            for c in st['geometry']['coordinates']:
                if not coords or coords[-1] != c:
                    coords.append(c)
    lon0, lat0 = coords[0]
    cos_lat = math.cos(math.radians(lat0))
    pts = []
    carry = 0.0
    pts.append([round(coords[0][0], 6), round(coords[0][1], 6), round(elev_ll(*coords[0]), 2)])
    for (a_lo, a_la), (b_lo, b_la) in zip(coords, coords[1:]):
        dx = math.radians(b_lo - a_lo) * R * cos_lat
        dz = math.radians(b_la - a_la) * R
        seg = math.hypot(dx, dz)
        if seg < 1e-6:
            continue
        d = SAMPLE_STEP - carry
        while d <= seg:
            t = d / seg
            lo = a_lo + (b_lo - a_lo) * t
            la = a_la + (b_la - a_la) * t
            pts.append([round(lo, 6), round(la, 6), round(elev_ll(lo, la), 2)])
            d += SAMPLE_STEP
        carry = seg - (d - SAMPLE_STEP)
    if coords[-1] != [pts[-1][0], pts[-1][1]]:
        pts.append([round(coords[-1][0], 6), round(coords[-1][1], 6), round(elev_ll(*coords[-1]), 2)])
    return pts


def main():
    rids = sys.argv[1:] or list(ROUTES)
    out_path = ROOT / 'routes/source/drive-elevation.json'
    data = json.loads(out_path.read_text()) if out_path.exists() else {}
    routes = data.get('routes', {})
    for rid in rids:
        pts = sample_route(rid)
        routes[rid] = pts
        es = [p[2] for p in pts]
        print(f'{rid}: {len(pts)} pts, start={es[0]:.1f} m, end={es[-1]:.1f} m, min={min(es):.1f} m, max={max(es):.1f} m')
    out = {
        'source': 'Mapzen Terrain Tiles / USGS SRTM (terrarium zoom 14)',
        'sampledOn': datetime.date.today().isoformat(),
        'zoom': ZOOM,
        'step': SAMPLE_STEP,
        'routes': routes,
    }
    out_path.write_text(json.dumps(out, separators=(',', ':')) + '\n')
    print(f'Wrote {out_path.relative_to(ROOT)} ({out_path.stat().st_size / 1024:.1f} KB, {len(tiles)} tiles)')


if __name__ == '__main__':
    main()

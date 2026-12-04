"""Enlarge the S04/S05/S13 Y junction in front of 圖資大樓 to the orthophoto curbs (facilities/library-junction).

Adds asphalt junction fillets between the model carriageways and the measured kerb lines (island nose and the S04
east roadside parking strip / fan-plaza corner) and white-tile walks along the new kerbs. Road centre lines, widths
and grade inputs stay unchanged. Re-run after build-junction-fillets.py (it calls this script itself), then
build-pedestrian-patches.py, build-sidewalk-plan.py and build-motor-pavement-plan.py with
REBUILD_WINDOW set to the layout's window (see facilities/library-junction/README.md).
"""
import json
from pathlib import Path
from shapely.geometry import Polygon, LineString
from shapely.ops import unary_union
from shapely import constrained_delaunay_triangles
from road_shapes import motor_shape

root = Path(__file__).resolve().parents[1]
cfg = json.loads((root / 'facilities/library-junction/layout.json').read_text())
c = json.loads((root / 'data/campus.json').read_text())
PREFIX = 'library-y-'


def smooth(points, n=8):
    """Catmull-Rom densification through the measured kerb points (end points kept)."""
    p = [points[0]] + points + [points[-1]]
    out = []
    for i in range(1, len(p) - 2):
        p0, p1, p2, p3 = p[i - 1], p[i], p[i + 1], p[i + 2]
        for k in range(n):
            t = k / n
            out.append(tuple(.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t
                                   + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t ** 3) for j in range(2)))
    out.append(tuple(points[-1]))
    return out


def coords(ring):
    return [[round(x, 7), round(z, 7)] for x, z in list(ring.coords)[:-1]]


def parts(g):
    return [p for p in (list(g.geoms) if hasattr(g, 'geoms') else [g]) if p.geom_type == 'Polygon']


island = smooth(cfg['islandCurb'])
east = smooth(cfg['eastCurb'])
targets = [Polygon(island + [tuple(p) for p in cfg['islandClose']]).buffer(0),
           Polygon(east + [tuple(p) for p in cfg['eastClose']]).buffer(0)]
target = unary_union(targets)

buildings = unary_union([Polygon(a['ring']).buffer(.25) for a in c['places'] + c['buildings'] if a.get('height')])
lib = json.loads((root / 'buildings/library/interior.json').read_text())['site']['groundOutline']
library = Polygon(lib).buffer(0)

# Replace earlier corner fillets that fall inside the enlarged junction; keep all others.
c['junctionFillets'] = [a for a in c['junctionFillets'] if not a['id'].startswith(PREFIX)
                        and not target.contains(Polygon(a['ring']).representative_point())]
base = unary_union([motor_shape(), *[Polygon(a['ring']).buffer(0) for a in c['junctionFillets']]])
# Tuck 15 cm under the existing asphalt: a fillet that only touches the road ribbon leaves point-on-edge cracks in
# onMotorRoad along the shared kerb line (the rendered pavement is a union and is unaffected; the
# Python motor_shape edge differs from the runtime segment test by a few cm).
patch = target.difference(base.buffer(-.15, join_style=2)).difference(buildings).difference(library)
# Round the kerb where the measured curbs leave / rejoin the model road edge (user 2026-12-04: road edges need arc
# transitions): a closing with kerbRadius fills the concave corners with tangent arcs, a small opening rounds any
# sharp asphalt tips of the new pieces. Limited to roundZone so other junctions are untouched.
from shapely.geometry import box as _box
R, r = cfg.get('kerbRadius', 6.0), cfg.get('tipRadius', 1.5)
zone = _box(*cfg['roundZone']) if cfg.get('roundZone') else target.buffer(R)
merged = unary_union([base, patch])
closed = merged.buffer(R, quad_segs=32).buffer(-R, quad_segs=32)
fill = closed.difference(merged).intersection(zone).difference(buildings).difference(library)
fill = unary_union([q for q in parts(fill) if q.intersects(target.buffer(1.0))]) if parts(fill) else fill
patch = unary_union([patch, fill])
opened = unary_union([base, patch]).buffer(-r, quad_segs=16).buffer(r, quad_segs=16)
patch = patch.difference(unary_union([base, patch]).difference(opened).intersection(patch).difference(base.buffer(.2)))
# close hairline slivers between the new pieces and the model road (they would be dropped as sub-2-dm² pieces)
patch = unary_union([base, patch]).buffer(.05, join_style=2).buffer(-.05, join_style=2).difference(base.buffer(-.15, join_style=2)).intersection(unary_union([patch, zone.intersection(patch.buffer(.1))]))
print('kerb rounding: +', round(fill.area, 2), 'm² fill')
added = 0
for i, p in enumerate(parts(patch)):
    if p.area < .02:
        continue
    c['junctionFillets'].append({'id': f'{PREFIX}{i}', 'ring': coords(p.exterior),
                                 'triangles': [coords(t.exterior) for t in constrained_delaunay_triangles(p).geoms if t.area > 1e-8]})
    added += p.area
full = unary_union([base, patch])

# White tiles along the new kerbs: a band on the island side and the strip between the S04 kerb and the fan plaza.
def kerb_walk(line, width):
    """Tiles of the given width behind the final (rounded) asphalt edge along a measured kerb line."""
    band = full.buffer(width, quad_segs=32).difference(full)
    return band.intersection(LineString(line).buffer(width + .6))
island_walk = kerb_walk(island, cfg['islandWalkWidth'])
front_walk = kerb_walk([q for q in east if q[1] >= cfg.get('frontWalkEndZ', -1e9)], cfg['frontageWalkWidth'])
walk = unary_union([island_walk, front_walk]).difference(full).difference(buildings).difference(library)

layout_path = root / 'facilities/campus-plazas/layout.json'
layout = json.loads(layout_path.read_text())
areas = []
for i, p in enumerate(parts(walk)):
    if p.area > .05:
        areas.append({'id': f'library-y-walk-{i}', 'name': '圖資前Y字路口新路緣白磚', 'ring': coords(p.exterior), 'reference': cfg['reference']})
for holder in (layout, c):
    holder['pedestrianAreas'] = [a for a in holder['pedestrianAreas'] if not a['id'].startswith('library-y-walk-')] + areas
c['libraryJunction'] = {k: v for k, v in cfg.items()}
(root / 'data/campus.json').write_text(json.dumps(c, ensure_ascii=False, separators=(',', ':')) + '\n')
layout_path.write_text(json.dumps(layout, ensure_ascii=False, indent=2) + '\n')
print('Library Y junction:', round(added, 2), 'm² asphalt;', round(walk.area, 2), 'm² kerb-side tiles in', len(areas), 'pieces')

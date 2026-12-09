"""Widen the S10 (293423731) / S11 (218881799) junction mouth to match the NLSC 2023 orthophoto
wide flared asphalt plaza without moving shared junction nodes or road centre lines.
"""
import json
from pathlib import Path
from shapely.geometry import Polygon
from shapely.ops import unary_union
from shapely import constrained_delaunay_triangles
from road_shapes import motor_shape

root = Path(__file__).resolve().parents[1]
c = json.loads((root / 'data/campus.json').read_text())

# Orthophoto-verified flared triangular asphalt apron strictly south-west of the S10/S11 junction (92.8, -169).
# Trace S10 (293423731) along the east edge so nothing protrudes east of S10.
s10 = next(r for r in c['roads'] if r['osm'] == 293423731)
s10_pts = list(reversed(s10['line'])) if s10['line'][0][1] > s10['line'][-1][1] else list(s10['line'])
s10_arc = [tuple(p) for p in s10_pts if p[1] <= -129.0]
plaza_outline = Polygon([
    (52.0, -146.0),
    *s10_arc,
    # South kerb (2026-12-06 user review): asphalt visible between the tree crowns reaches z -132.6 at x 75-80 and
    # -130 at x 82-85, and the S11 crossing band runs to (54.5, -135.2), 8 m further south than the former notch
    # (54.8, -144.3). The EMAP road reserve lies 1-2 m further south still; the kerb is kept on the visible asphalt.
    (84.2, -129.0),
    (83.8, -128.0),   # rounded kerb corner onto the S10 west kerb
    (82.8, -129.6),
    (81.0, -131.1),
    (78.0, -132.0),
    (72.0, -133.3),
    (66.0, -134.2),
    (60.0, -134.8),
    (55.0, -135.4),
    (51.0, -135.9),
    (47.0, -136.4),
    (43.0, -136.4),
    (39.5, -135.4),   # on the S11 south kerb: the new kerb eases into it west of the crossing band
    (44.0, -138.4),
]).buffer(2.0, quad_segs=16).buffer(-2.0, quad_segs=16)

base = motor_shape()
buildings = unary_union([Polygon(a['ring']).buffer(.25) for a in c['places'] + c['buildings'] if a.get('height')])
obstacles = buildings
if c.get('courtParking', {}).get('entrance', {}).get('ring'):
    obstacles = unary_union([obstacles, Polygon(c['courtParking']['entrance']['ring'])])

patch = plaza_outline.difference(base).difference(obstacles).buffer(0)
parts = list(patch.geoms) if hasattr(patch, 'geoms') else [patch]
coords = lambda ring: [[round(x, 7), round(z, 7)] for x, z in list(ring.coords)[:-1]]

# Remove any previous s10-s11-wide-* entries and any tiny default fillets swallowed inside plaza_outline.
c['junctionFillets'] = [
    a for a in c['junctionFillets']
    if not a['id'].startswith('s10-s11-wide-')
    and not plaza_outline.contains(Polygon(a['ring']).representative_point())
]
added_area = 0.0
for i, p in enumerate(parts):
    if p.geom_type != 'Polygon' or p.area < 0.05:
        continue
    added_area += p.area
    c['junctionFillets'].append({
        'id': f's10-s11-wide-{i}',
        'ring': coords(p.exterior),
        'triangles': [coords(t.exterior) for t in constrained_delaunay_triangles(p).geoms if t.area > 1e-8],
        'gradeTerrain': True,   # roads.js: asphalt height blended from the joined roads, lawn graded to the kerb
        'routes': [293423731, 218881799],
    })

# Road centre / edge lines are not drawn inside the plaza (road-renderer.js nearJunction).
# Keep the S11 yellow centre line (visible on the orthophoto up to x 74): cut only outside a 2.6 m S11 core.
from shapely.geometry import LineString
s11 = next(r for r in c['roads'] if r['osm'] == 218881799)
cut = plaza_outline.buffer(1.0).difference(LineString(s11['line']).buffer(2.6))
c['s10S11Junction'] = {'markingCuts': [coords(g.exterior) for g in (cut.geoms if hasattr(cut, 'geoms') else [cut]) if g.area > 1],
                       'source': 'NLSC 2023 PHOTO2 z20; scripts/build-s10-s11-junction.py'}
(root / 'data/campus.json').write_text(json.dumps(c, ensure_ascii=False, separators=(',', ':')) + '\n')
print(f'Wide S10/S11 junction plaza: {added_area:.2f} m² added asphalt')

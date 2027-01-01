"""The asphalt yard between 清心路 and the long building 397467188 southeast of the gate circle (user 2027-01-01).

Edges: facilities/main-gate/layout.json `eastYard`, traced on the NLSC PHOTO2 2023 orthophoto; its east side is the building.
Writes one junction fillet into data/campus.json (idempotent). Then run build-motor-pavement-plan.py with
REBUILD_WINDOW=-212,474,-176,516 (facilities/main-gate/README.md).
"""
import json
from pathlib import Path
from shapely.geometry import Polygon
from shapely import constrained_delaunay_triangles
root = Path(__file__).resolve().parents[1]
yard = json.loads((root / 'facilities/main-gate/layout.json').read_text())['eastYard']
path = root / 'data/campus.json'; text = path.read_text(); c = json.loads(text)
b = next(a for a in c['buildings'] if a['osm'] == yard['building'])

def rounded(points, times=3):
    """Chaikin corner cutting of an open line; the end points stay."""
    for _ in range(times):
        out = [points[0]]
        for p, q in zip(points, points[1:]):
            out += [[p[0] * .75 + q[0] * .25, p[1] * .75 + q[1] * .25], [p[0] * .25 + q[0] * .75, p[1] * .25 + q[1] * .75]]
        points = out + [points[-1]]
    return points

shape = Polygon(rounded(yard['westEdge']) + yard['behindWall'] + rounded(yard['eastEdge'])).buffer(0).difference(Polygon(b['ring']).buffer(.015, join_style=2))
shape = max(getattr(shape, 'geoms', [shape]), key=lambda g: g.area)
pts = lambda r: [[round(x, 6), round(z, 6)] for x, z in list(r.coords)[:-1]]
c['junctionFillets'] = [f for f in c['junctionFillets'] if f['id'] != 'gate-east-yard'] + [{
    'id': 'gate-east-yard', 'name': '清心路旁柏油空地', 'ring': pts(shape.exterior),
    'triangles': [pts(t.exterior) for t in constrained_delaunay_triangles(Polygon(pts(shape.exterior))).geoms],
    'gradeTerrain': True, 'routes': yard['routes'],
    # roads.js: an even slope from the kerb to the building's floor level (same anchor and offset as its pad)
    'slopeTo': {'anchor': b['platformAnchor'], 'offset': round(b['platformOffset'] - yard['belowFloor'], 3), 'length': yard['slopeLength']},
    'reference': yard['source']}]
path.write_text(json.dumps(c, ensure_ascii=False, separators=(',', ':')) + ('\n' if text.endswith('\n') else ''))
print('yard', round(shape.area, 1), 'm2')

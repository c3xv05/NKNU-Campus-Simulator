"""Raise 科技大樓 onto its real level (user 2026-12-24, street-view photos): idempotent edit of buildings/technology/building.json.

1F = ground level at the old pad anchor + RAISE. The levelled pad shrinks to the middle of the building, so the natural ground (and the
roads, which use the raw elevations) keep their heights; scripts/technology_site.py draws the ground between the walls and that terrain.
"""
import json, sys
from pathlib import Path
from shapely.ops import unary_union
sys.path.insert(0, str(Path(__file__).resolve().parent))
import technology_drawing as TD, technology_rooms as R
RAISE = 3.4
f = TD.B / 'building.json'; bj = json.loads(f.read_text()); g = bj['geometry']
old = g.setdefault('beforeRaiseTerrainRing', g['terrainRing']); xs, zs = [p[0] for p in old], [p[1] for p in old]
g['platformAnchor'] = [round((min(xs) + max(xs)) / 2, 6), round((min(zs) + max(zs)) / 2, 6)]; g['platformOffset'] = RAISE
core = unary_union([R.OUT['1F'], R.PLAZA, R.BALC_W, R.BALC_E]).buffer(3).buffer(-10)
core = max(getattr(core, 'geoms', [core]), key=lambda p: p.area).simplify(.5)
g['terrainRing'] = [TD.to_world(p) for p in list(core.exterior.coords)[:-1]]
g['arrival'] = TD.to_world((72, 36))                        # walking arrival: brick forecourt in front of the main steps
f.write_text(json.dumps(bj, ensure_ascii=False, indent=2) + '\n'); print('raised', RAISE)

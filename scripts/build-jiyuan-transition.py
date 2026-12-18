"""Round the S07/S20/S22 teardrop island (水滴形安全島) and seal removed tips with asphalt.

2026-11-14: only the two noses at S07 were rounded (northTransition, 2 m).
2026-12-11 (user): every remaining corner of the island, including where it joins the S20 sidewalk, turns in an
arc, without changing the overall shape (islandSmoothing: closing then opening of the island plus the adjoining
S20 sidewalk). The east (歸燕食巢) side is raised to level the steep cross-slope (islandRaise), written to
data/sidewalk-raises.js for sidewalk-surface.js; the raised edge stays below knee height.
"""
import json
from pathlib import Path
from shapely.geometry import Polygon, box
from shapely.ops import unary_union
from shapely import constrained_delaunay_triangles
import subprocess
import numpy as np
from road_shapes import motor_shape


def carriageways():
    js = "import fs from'node:fs';import{createRoadNetwork}from'./roads.js';import{pavementIndex}from'./pavement.js';const c=JSON.parse(fs.readFileSync('data/campus.json')),n=createRoadNetwork(c.roads,()=>0,{}, {apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:[]});const ids=new Set(n.routes.map(r=>r.osm));process.stdout.write(JSON.stringify(pavementIndex(n).all.filter(p=>p.actual&&ids.has(p.osm)).map(p=>p.points)));"
    return unary_union([Polygon(p).buffer(0) for p in json.loads(subprocess.check_output(['node', '--input-type=module', '-e', js], cwd=root))])

root = Path(__file__).resolve().parents[1]
path = root / 'facilities/jiyuan-access/layout.json'
cfg = json.loads(path.read_text())
cfg.setdefault('beforeNorthTransition', cfg['sidewalk']['ring'])
cfg.setdefault('northTransition', {'radius': 2, 'southLimit': -7, 'reference': 'S20與S22的人行道碰到S07處以2m模型圓弧過渡，填回瀝青避免草縫；道路中心線及原坡度保留。'})
settings = cfg['northTransition']
p = root / 'data/campus.json'
c = json.loads(p.read_text())
c['junctionFillets'] = [a for a in c['junctionFillets'] if not a['id'].startswith('jiyuan-north-round-')]
p.write_text(json.dumps(c, ensure_ascii=False, separators=(',', ':')) + '\n')
coords = lambda r: [[round(x, 7), round(z, 7)] for x, z in list(r.coords)[:-1]]
tris = lambda a: [coords(t.exterior) for t in constrained_delaunay_triangles(a).geoms if t.area > 1e-9]
geoms = lambda g: [a for a in (list(g.geoms) if hasattr(g, 'geoms') else [g]) if a.geom_type == 'Polygon']
motor = motor_shape(fillets=True)
original = Polygon(cfg['beforeNorthTransition']).difference(motor)
smoothing = cfg.get('islandSmoothing')
if smoothing:
    # The S20 east sidewalk that continues south from the island (committed walkway, unchanged by this script).
    plan = json.loads((root / 'data/sidewalk-plan.js').read_text().split('=', 1)[1].rstrip(';\n'))
    walk = unary_union([Polygon(r[0], r[1:]) for r in plan['regions']]).intersection(box(*smoothing['joinBox']))
    r1, r2 = smoothing['opening'], smoothing['closing']
    island = original.buffer(-r1, quad_segs=16).buffer(r1, quad_segs=16)  # round every convex corner
    shape = unary_union([island, walk]).buffer(r2, quad_segs=16).buffer(-r2, quad_segs=16)  # and the joins
    # Blend the arcs into the straight runs: resample the outline and smooth it (periodic Gaussian).
    ring = max(geoms(shape), key=lambda a: a.area).exterior
    step = .25; count = int(ring.length / step)
    pts = np.array([ring.interpolate(i * ring.length / count).coords[0] for i in range(count)])
    sigma = smoothing['sigma'] / (ring.length / count); half = int(4 * sigma)
    kernel = np.exp(-.5 * (np.arange(-half, half + 1) / sigma) ** 2); kernel /= kernel.sum()
    pts = np.array([np.convolve(np.concatenate([pts[-half:, k], pts[:, k], pts[:half, k]]), kernel, 'valid') for k in (0, 1)]).T
    shape = Polygon(pts).buffer(0).simplify(.005)
    # Keep it off the carriageways (exact rendered strips, not the sawtoothed clip envelope), then cut at the end
    # of the joining strip (the S20 sidewalk continues there unchanged).
    shape = shape.difference(carriageways()).intersection(box(-300, -100, -200, smoothing['southCut']))
    shape = max(geoms(shape.buffer(0)), key=lambda a: a.area)
    cut = original.difference(shape)
else:
    smooth = original.buffer(-settings['radius'], quad_segs=12).buffer(settings['radius'], quad_segs=12)
    cut = original.difference(smooth).intersection(box(-280, -30, -245, settings['southLimit']))
    shape = Polygon(cfg['beforeNorthTransition']).difference(cut)
# Removed tips beside asphalt become asphalt (no grass slits); tips beside grass stay grass.
fillet_count = 0
for i, a in enumerate(geoms(cut.intersection(unary_union([box(*b) for b in smoothing['asphaltZones']])) if smoothing else cut)):
    if a.area < .001 or not a.buffer(.05).intersects(motor):
        continue
    c['junctionFillets'].append({'id': f'jiyuan-north-round-{i}', 'ring': coords(a.exterior), 'triangles': tris(a)})
    fillet_count += 1
# Junction mouth between S20 and S22 below S07 is asphalt (orthophoto 2026-11-19), minus the island.
if cfg.get('junctionMouth'):
    keep = shape if smoothing else Polygon(cfg['beforeNorthTransition'])
    mouth = Polygon(cfg['junctionMouth']['ring']).difference(keep.buffer(.01))
    for j, a in enumerate(geoms(mouth)):
        if a.area > .01:
            c['junctionFillets'].append({'id': f'jiyuan-north-round-mouth-{j}', 'ring': coords(a.exterior), 'triangles': tris(a)})
cfg['sidewalk']['ring'] = coords(shape.exterior)
path.write_text(json.dumps(cfg, ensure_ascii=False, indent=2) + '\n')
layout_path = root / 'facilities/campus-plazas/layout.json'
layout = json.loads(layout_path.read_text())
layout['pedestrianAreas'] = [cfg['sidewalk'] if a['id'] == cfg['sidewalk']['id'] else a for a in layout['pedestrianAreas']]
layout_path.write_text(json.dumps(layout, ensure_ascii=False, indent=2) + '\n')
c['pedestrianAreas'] = [cfg['sidewalk'] if a['id'] == cfg['sidewalk']['id'] else a for a in c['pedestrianAreas']]
p.write_text(json.dumps(c, ensure_ascii=False, separators=(',', ':')) + '\n')
# data/site-layout.js is not a straight copy of layout.json any more: replace only this entry.
site_path = root / 'data/site-layout.js'
head, body = site_path.read_text().split('=', 1)
site = json.loads(body.rstrip(';\n'))
site['pedestrianAreas'] = [cfg['sidewalk'] if a['id'] == cfg['sidewalk']['id'] else a for a in site['pedestrianAreas']]
site_path.write_text(head + '=' + json.dumps(site, ensure_ascii=False, separators=(',', ':')) + ';\n')
# Raised island surface for the runtime walkway (sidewalk-surface.js).
raise_cfg = cfg.get('islandRaise')
areas = []
if raise_cfg:
    areas.append({'id': cfg['sidewalk']['id'], 'ring': coords(shape.buffer(.02, join_style=2).exterior),
                  **{k: raise_cfg[k] for k in ('max', 'high', 'low')}})
(root / 'data/sidewalk-raises.js').write_text(
    '// Generated by scripts/build-jiyuan-transition.py (facilities/jiyuan-access islandRaise).\n'
    '// Walkway areas lifted above the shared road grade: +max where the plain walkway height is <= low,\n'
    '// fading (smoothstep) to 0 at high; the lift is 0 wherever the area joins other walkways.\n'
    'export const sidewalkRaises=' + json.dumps(areas, separators=(',', ':')) + ';\n')
print('Rounded teardrop island; asphalt infill in', fillet_count, 'pieces; island', round(shape.area, 2), 'm²')

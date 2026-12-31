"""清心路 from the gate circle eastward and the ground beside it -> data/qingxin-south-grade.js (additive height field).

Same method as build-qingxin-grade.py: the game's ground without this field (qingxinSouthGrade:false) is compared with
the 5 m contours in facilities/qingxin-south/contours.json, so a rerun gives the same result. Needs numpy, scipy, shapely.
"""
import json, subprocess
from pathlib import Path
import numpy as np
from scipy.interpolate import LinearNDInterpolator, PchipInterpolator
from scipy.ndimage import gaussian_filter
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

root = Path(__file__).resolve().parents[1]
src = json.loads((root / 'facilities/qingxin-south/contours.json').read_text())
campus = json.loads((root / 'data/campus.json').read_text())
road = {r['osm']: r['line'] for r in campus['roads']}
# Centre-line heights (real metres) at points near the road; None keeps the present height (offset 0). The 85 m and 80 m
# contours cross at x -221, -141 and -111; from there the road runs level into the unchanged stretch.
KNOTS = [((-243, 475.8), None), ((-221, 476.4), 85), ((-141, 459), 80), ((-111, 424), 79.4), ((-62, 356), None)]
HOLD = (399030880, 218881805, 293423732, 293423733)     # 師大路 and the gate circle stay
CORE, FADE, STEP, X0, Z0, COLS, ROWS, MAX = 10, 22, 8, -272, 356, 34, 30, 13
JS = """import fs from 'node:fs';import {createTerrain} from './terrain.js';import {createRoadNetwork} from './roads.js';import {motorPavementPlan} from './data/motor-pavement-plan.js';
const read=p=>JSON.parse(fs.readFileSync(p)),c=read('data/campus.json'),all=[...c.places,...c.buildings],o={qingxinSouthGrade:false};
const t=createTerrain(read('data/elevation.json'),[...all,...c.water,...c.courts],{levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection,...o});
const n=createRoadNetwork(c.roads,t.rawHeight,read('data/road-tags.json'),{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets,sharedGradeGrid:true,edgePavement:motorPavementPlan.infillTriangles,gradeObstacles:all.filter(a=>a.height),...o});
const q=JSON.parse(fs.readFileSync(0,'utf8'));console.log(JSON.stringify({datum:t.datum,road:q.road.map(p=>n.surfaceHeight(...p)),raw:q.grid.map(p=>t.rawHeight(...p))}));"""
ease = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))

g = LineString(road[218881798]); s = np.arange(0, g.length, 1.0); P = np.array([g.interpolate(v).coords[0] for v in s])
grid = [(X0 + STEP * c, Z0 + STEP * r) for r in range(ROWS) for c in range(COLS)]
G = json.loads(subprocess.run(['node', '--input-type=module', '-e', JS], input=json.dumps({'road': P.tolist(), 'grid': grid}), cwd=root, capture_output=True, text=True, check=True).stdout)
shift = G['datum'] - src['gameMinusReal']; now = np.array(G['road']) + shift
ks = [float(g.project(Point(p))) for p, _ in KNOTS]; kv = [np.interp(k, s, now) if v is None else v for k, (_, v) in zip(ks, KNOTS)]
target = np.where((s >= ks[0]) & (s <= ks[-1]), PchipInterpolator(ks, kv)(np.clip(s, ks[0], ks[-1])), now)
inner = (s >= ks[0]) & (s <= ks[-1]); wide = np.array([target[max(0, i - 6):i + 7].mean() for i in range(len(s))]); target = np.where(inner, target + (wide - target) * ease(0, 12, np.minimum(s - ks[0], ks[-1] - s)), now)
off = target - now
keep = s[(s < ks[-1] + 60)][::4]
line = [[round(float(np.interp(k, s, a)), n) for a, n in ((P[:, 0], 2), (P[:, 1], 2), (off, 3))] for k in keep]
lines = [line]
for i in HOLD: lines.append([[round(x, 2), round(z, 2), 0] for x, z in (LineString(road[i]).interpolate(v).coords[0] for v in np.arange(0, LineString(road[i]).length + .01, 4)) if z > 400])
gr = np.diff(target[inner]); print('grade %', round(gr.min() * 100, 1), round(gr.max() * 100, 1), 'offset', round(off.min(), 2), round(off.max(), 2), ' '.join(f'{int(p[0])}:{np.interp(k, s, now):.1f}>{v:.1f}' for (p, _), k, v in zip(KNOTS, ks, kv)))

Pt = np.array([[*p, float(h)] for h, ps in src['contours'].items() for p in ps] + src['spots'])
X, Z = np.array(grid).T; d = np.nan_to_num(LinearNDInterpolator(Pt[:, :2], Pt[:, 2])(X, Z) - (np.array(G['raw']) + shift))
moved = LineString([p[:2] for p in line if abs(p[2]) > .3])
hold = unary_union([LineString(road[i]).buffer(4) for i in HOLD] + [LineString([p for p in road[218881798] if p[1] < 356]).buffer(4)])
dn = np.array([moved.distance(Point(p)) for p in grid]); dk = np.array([hold.distance(Point(p)) for p in grid])
edge = np.minimum.reduce([X - X0, X0 + STEP * (COLS - 1) - X, Z - Z0, Z0 + STEP * (ROWS - 1) - Z])
w = (1 - ease(55, 105, dn)) * ease(0, 8, dk) * ease(12, 48, edge)
hill = gaussian_filter((np.clip(d, -MAX, MAX) * w).reshape(ROWS, COLS), .8); hill[[0, 1, -2, -1]] = 0; hill[:, [0, 1, -2, -1]] = 0
data = {'road': {'core': CORE, 'fade': FADE, 'lines': lines}, 'hill': {'x0': X0, 'z0': Z0, 'step': STEP, 'columns': COLS, 'rows': ROWS, 'offsets': [round(float(v), 2) + 0 for v in hill.ravel()]}}
(root / 'data/qingxin-south-grade.js').write_text('// Generated by scripts/build-qingxin-south-grade.py from facilities/qingxin-south/contours.json. Height offsets in metres; model fit to 5 m contours, not a survey.\nexport const qingxinSouthGrade=' + json.dumps(data, separators=(',', ':')) + ';\n')
print('hill', round(hill.min(), 2), round(hill.max(), 2))

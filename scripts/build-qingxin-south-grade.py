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
# Centre-line heights (real metres) at points near each road; None keeps the present height (offset 0). 清心路 crosses the
# 85, 80, 80 and 85 m contours at x -221, -141, -111 and -59, runs below the 90 m line round the flower field and comes back to
# 85 m at (50,157), where the 2026-12-27 field already has it. 莘學路 meets it at (-9.1,206.8).
LINES = {
    218881798: [((-243, 475.8), None), ((-221, 476.4), 85), ((-141, 459), 80), ((-111, 424), 80), ((-59, 352), 85), ((-62, 293), 87.8), ((-45, 253), 88.3), ((-9.1, 206.8), 88.3), ((50, 157), None)],
    218881794: [((-9.1, 206.8), 88.3), ((-19, 188), 90.3), ((-34, 159), 94), ((-46, 136), None)],
}
HOLD = (399030880, 399030881, 218881805, 293423732, 293423733)     # 師大路 and the gate circle stay
CORE, FADE, STEP, X0, Z0, COLS, ROWS, MAX = 10, 22, 8, -304, 100, 56, 62, 13
JS = """import fs from 'node:fs';import {createTerrain} from './terrain.js';import {createRoadNetwork} from './roads.js';import {motorPavementPlan} from './data/motor-pavement-plan.js';import {qingxinOffset} from './qingxin-grade.js';
const read=p=>JSON.parse(fs.readFileSync(p)),c=read('data/campus.json'),all=[...c.places,...c.buildings],o={qingxinSouthGrade:false};
const t=createTerrain(read('data/elevation.json'),[...all,...c.water,...c.courts],{levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection,...o});
const n=createRoadNetwork(c.roads,t.rawHeight,read('data/road-tags.json'),{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets,sharedGradeGrid:true,edgePavement:motorPavementPlan.infillTriangles,gradeObstacles:all.filter(a=>a.height),...o});
const q=JSON.parse(fs.readFileSync(0,'utf8'));console.log(JSON.stringify({datum:t.datum,road:q.road.map(p=>n.surfaceHeight(...p)),raw:q.grid.map(p=>t.rawHeight(...p)+qingxinOffset(...p))}));"""
ease = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))

chains = {}
for i in LINES:
    g = LineString(road[i]); s = np.arange(0, g.length, 1.0); chains[i] = (g, s, np.array([g.interpolate(v).coords[0] for v in s]))
grid = [(X0 + STEP * c, Z0 + STEP * r) for r in range(ROWS) for c in range(COLS)]
G = json.loads(subprocess.run(['node', '--input-type=module', '-e', JS], input=json.dumps({'road': np.vstack([c[2] for c in chains.values()]).tolist(), 'grid': grid}), cwd=root, capture_output=True, text=True, check=True).stdout)
shift = G['datum'] - src['gameMinusReal']; lines, moved, at = [], [], 0
for i, (g, s, P) in chains.items():
    now = np.array(G['road'][at:at + len(P)]) + shift; at += len(P); knots = LINES[i]
    ks = [float(g.project(Point(p))) for p, _ in knots]; kv = [np.interp(k, s, now) if v is None else v for k, (_, v) in zip(ks, knots)]
    if ks[0] > ks[-1]: ks, kv, knots = ks[::-1], kv[::-1], knots[::-1]
    assert all(np.diff(ks) > 0), (i, ks)
    inner = (s >= ks[0]) & (s <= ks[-1]); target = np.where(inner, PchipInterpolator(ks, kv)(np.clip(s, ks[0], ks[-1])), now)
    wide = np.array([target[max(0, j - 6):j + 7].mean() for j in range(len(s))])     # rounded grade changes, exact at the ends
    target = np.where(inner, target + (wide - target) * ease(0, 12, np.minimum(s - ks[0], ks[-1] - s)), now); off = target - now
    line = [[round(float(np.interp(k, s, a)), n) for a, n in ((P[:, 0], 2), (P[:, 1], 2), (off, 3))] for k in s[(s > ks[0] - 60) & (s < ks[-1] + 60)][::4]]
    lines.append(line); moved.append(LineString([p[:2] for p in line if abs(p[2]) > .3]))
    gr = np.diff(target[inner]); print(i, 'grade %', round(gr.min() * 100, 1), round(gr.max() * 100, 1), 'offset', round(off.min(), 2), round(off.max(), 2), ' '.join(f'{int(p[0])},{int(p[1])}:{np.interp(k, s, now):.1f}>{v:.1f}' for (p, _), k, v in zip(knots, ks, kv)))
inside = lambda x, z: X0 < x < X0 + STEP * COLS and Z0 < z < Z0 + STEP * ROWS
for i in HOLD: lines.append([[round(x, 2), round(z, 2), 0] for x, z in (LineString(road[i]).interpolate(v).coords[0] for v in np.arange(0, LineString(road[i]).length + .01, 4)) if inside(x, z)])

Pt = np.array([[*p, float(h)] for h, ps in src['contours'].items() for p in ps] + src['spots'])
X, Z = np.array(grid).T; d = np.nan_to_num(LinearNDInterpolator(Pt[:, :2], Pt[:, 2])(X, Z) - (np.array(G['raw']) + shift))
moved = unary_union(moved)
hold = unary_union([LineString(road[i]).buffer(4) for i in HOLD] + [Polygon(a['ring']).buffer(6) for a in campus['water']])
dn = np.array([moved.distance(Point(p)) for p in grid]); dk = np.array([hold.distance(Point(p)) for p in grid])
edge = np.minimum.reduce([X - X0, X0 + STEP * (COLS - 1) - X, Z - Z0, Z0 + STEP * (ROWS - 1) - Z])
wide = 1 - ease(400, 460, Z)     # the whole flower field north of 清心路, but only the slope beside the road south of it
w = (1 - ease(55 + 65 * wide, 105 + 95 * wide, dn)) * ease(0, 8, dk) * ease(12, 48, edge)
hill = gaussian_filter((np.clip(d, -MAX, MAX) * w).reshape(ROWS, COLS), .8); hill[[0, 1, -2, -1]] = 0; hill[:, [0, 1, -2, -1]] = 0
data = {'road': {'core': CORE, 'fade': FADE, 'lines': lines}, 'hill': {'x0': X0, 'z0': Z0, 'step': STEP, 'columns': COLS, 'rows': ROWS, 'offsets': [round(float(v), 2) + 0 for v in hill.ravel()]}}
(root / 'data/qingxin-south-grade.js').write_text('// Generated by scripts/build-qingxin-south-grade.py from facilities/qingxin-south/contours.json. Height offsets in metres; model fit to 5 m contours, not a survey.\nexport const qingxinSouthGrade=' + json.dumps(data, separators=(',', ':')) + ';\n')
print('hill', round(hill.min(), 2), round(hill.max(), 2))

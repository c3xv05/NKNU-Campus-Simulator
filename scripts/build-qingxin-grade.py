"""清心路, the 環手星月大道 loop south of the 操場 and the ground beside them -> data/qingxin-grade.js (additive height field).

Compares the game's ground without this field (option qingxinGrade:false) with the 5 m contours in
facilities/qingxin-road/contours.json, so a rerun gives the same result. Needs numpy, scipy and shapely.
Run: python scripts/build-qingxin-grade.py, then the rebuild chain in facilities/qingxin-road/README.md.
"""
import json, subprocess
from pathlib import Path
import numpy as np
from scipy.interpolate import LinearNDInterpolator, PchipInterpolator
from scipy.ndimage import gaussian_filter1d, gaussian_filter
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

root = Path(__file__).resolve().parents[1]
src = json.loads((root / 'facilities/qingxin-road/contours.json').read_text())
campus = json.loads((root / 'data/campus.json').read_text())
road = {r['osm']: r['line'] for r in campus['roads']}
# Target centre-line heights (real metres) at points near each road; None keeps the present height there (offset 0).
# Between the first and last None-anchored point the road follows a monotone curve through the knots.
LINES = {
    'qingxin': ([218881798, 293423731, 218881793], [((-57, 349), None), ((-40, 247), 80.4), ((-9.1, 206.8), None), ((50, 157), 84.6), ((72, 75), 85.6),
                ((99, -32), 90), ((88, -128), 95), ((92.8, -169), 97.1), ((77, -225), 100), ((63, -283), 104.6), ((49, -358), 109.2), ((14, -441.5), None)]),
    's11': ([218881799], [((34.4, -136.6), None), ((92.8, -169), 97.1), ((112, -180), 95.6), ((178, -215), 93.8), ((203, -235), 93.6), ((218, -262), 94.0),
            ((227, -292), 95), ((225, -335), 96.9), ((206, -396), None)]),
    's10': ([218881797], [((109.2, -179.1), 95.8), ((158, -172), 90.6), ((178.3, -169.2), 88.4), ((231, -230), 88.0), ((280.9, -267.7), None)]),
    'path729': ([492887729], [((178.3, -169.2), 88.4), (-1, None)]),
}
HOLD = {218881795: 70, 399830914: 70, 218881794: 60, 293423735: 60, 293423736: 60}      # neighbouring roads that stay (metres from the shared node)
CORE, FADE, STEP, X0, Z0, COLS, ROWS, MAX = 13, 28, 8, -56, -480, 40, 84, 7.5
JS = """import fs from 'node:fs';import {createTerrain,ringDistance} from './terrain.js';import {createRoadNetwork} from './roads.js';import {motorPavementPlan} from './data/motor-pavement-plan.js';
const read=p=>JSON.parse(fs.readFileSync(p)),c=read('data/campus.json'),all=[...c.places,...c.buildings],o={qingxinGrade:false};
const t=createTerrain(read('data/elevation.json'),[...all,...c.water,...c.courts],{levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection,...o});
const n=createRoadNetwork(c.roads,t.rawHeight,read('data/road-tags.json'),{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets,sharedGradeGrid:true,edgePavement:motorPavementPlan.infillTriangles,gradeObstacles:all.filter(a=>a.height),...o});
const q=JSON.parse(fs.readFileSync(0,'utf8'));console.log(JSON.stringify({datum:t.datum,road:q.road.map(p=>n.surfaceHeight(...p)),raw:q.grid.map(p=>t.rawHeight(...p))}));"""

def dense(line, step=1.0):
    g = LineString(line); s = np.arange(0, g.length, step); s = np.r_[s, g.length]
    return g, s, np.array([g.interpolate(v).coords[0] for v in s])

chains = {}
for name, (ids, knots) in LINES.items():
    pts = []
    for i in ids: pts += road[i] if not pts or pts[-1] == road[i][0] else road[i][::-1] if pts[-1] == road[i][-1] else (_ for _ in ()).throw(ValueError(i))
    pts = [p for k, p in enumerate(pts) if not k or p != pts[k - 1]]; chains[name] = dense(pts)
grid = [(X0 + STEP * c, Z0 + STEP * r) for r in range(ROWS) for c in range(COLS)]
query = np.vstack([v[2] for v in chains.values()])
G = json.loads(subprocess.run(['node', '--input-type=module', '-e', JS], input=json.dumps({'road': query.tolist(), 'grid': grid}), cwd=root, capture_output=True, text=True, check=True).stdout)
shift = G['datum'] - src['gameMinusReal']; ease = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
lines, moved, at = [], [], 0
for name, (g, s, P) in chains.items():
    now = np.array(G['road'][at:at + len(P)]) + shift; at += len(P); knots = LINES[name][1]
    ks = [g.length if p == -1 else float(g.project(Point(p))) for p, _ in knots]; assert all(np.diff(ks) > 0), (name, ks)
    kv = [np.interp(k, s, now) if v is None else v for k, (_, v) in zip(ks, knots)]
    target = np.interp(s, ks, kv); inside = (s >= ks[0]) & (s <= ks[-1])
    # rounded grade changes: ±12 m average of the straight grades, exact at the held ends
    target = PchipInterpolator(ks, kv)(np.clip(s, ks[0], ks[-1])); target = np.where(inside, target, now)
    off = np.where(inside, target - now, 0.0)
    keep = np.r_[s[(s > ks[0] - 40) & (s < ks[-1] + 40)][::4], s[-1] if ks[-1] + 40 > s[-1] else []]; keep = np.unique(keep)
    lines.append([[round(float(np.interp(k, s, P[:, 0])), 2), round(float(np.interp(k, s, P[:, 1])), 2), round(float(np.interp(k, s, off)), 3)] for k in keep])
    moved.append(LineString([p[:2] for p in lines[-1] if abs(p[2]) > .3])); gr = np.diff(np.where(inside, target, now)[(s >= ks[0]) & (s <= ks[-1])])
    print(name, 'offset', round(off.min(), 2), round(off.max(), 2), 'grade %', round(gr.min() * 100, 1), round(gr.max() * 100, 1), '|', ' '.join(f'{int(p[0])},{int(p[1])}:{np.interp(k, s, now):.1f}>{v:.1f}' for (p, _), k, v in zip([(P[-1] if a == -1 else a, b) for a, b in knots], ks, kv)))
held = []
for i, reach in HOLD.items():
    g, s, P = dense(road[i], 4); d = np.array([min(m.distance(Point(p)) for m in moved) for p in P])
    seg = [[round(float(x), 2), round(float(z), 2), 0] for (x, z), q in zip(P, d) if q < reach]
    lines.append(seg); held.append(LineString(road[i]))

Pt = np.array([[*p, float(h)] for h, ps in src['contours'].items() for p in ps] + src['spots'])
real = LinearNDInterpolator(Pt[:, :2], Pt[:, 2]); X, Z = np.array(grid).T
d = np.nan_to_num(real(X, Z) - (np.array(G['raw']) + shift))
near = unary_union(moved); places = {a['osm']: a for a in campus['places'] + campus['buildings'] if a.get('ring')}
held += [LineString(road[i]) for i in (218881800,)]
keep = unary_union(held + [Polygon(places[i]['ring']).buffer(0) for i in (381963953, 444912221, 444867695, 444867696)] + [Polygon(a['ring']).buffer(0) for a in campus['water']])
dn = np.array([near.distance(Point(p)) for p in grid]); dk = np.array([keep.distance(Point(p)) for p in grid])
w = (1 - ease(35, 75, dn)) * ease(8, 32, dk) * ease(X0 + 8, X0 + 40, X) * (1 - ease(X0 + STEP * (COLS - 6), X0 + STEP * (COLS - 2), X)) * (1 - ease(Z0 + STEP * (ROWS - 6), Z0 + STEP * (ROWS - 2), Z)) * ease(Z0 + 8, Z0 + 40, Z)
hill = gaussian_filter((np.clip(d, -MAX, MAX) * w).reshape(ROWS, COLS), .7); hill[[0, 1, -2, -1]] = 0; hill[:, [0, 1, -2, -1]] = 0
data = {'road': {'core': CORE, 'fade': FADE, 'lines': lines}, 'hill': {'x0': X0, 'z0': Z0, 'step': STEP, 'columns': COLS, 'rows': ROWS, 'offsets': [round(float(v), 2) + 0 for v in hill.ravel()]}}
(root / 'data/qingxin-grade.js').write_text('// Generated by scripts/build-qingxin-grade.py from facilities/qingxin-road/contours.json. Height offsets in metres; model fit to 5 m contours, not a survey.\nexport const qingxinGrade=' + json.dumps(data, separators=(',', ':')) + ';\n')
print('hill', round(hill.min(), 2), round(hill.max(), 2))

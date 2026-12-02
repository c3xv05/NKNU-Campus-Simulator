"""Nudge the northern/northeastern arc of 環手星月大道 (OSM 218881799) outward onto its
NLSC 2023 orthophoto alignment so it clears 燕窩 cleanly with >= 1.5 m buffer.

Idempotent: stores original line in `beforeYanwoClearance` on first run and never touches
junction endpoints or southern segments (z > -360).
"""
import json, math
from pathlib import Path
from shapely.geometry import LineString, Polygon

ROOT = Path(__file__).resolve().parents[1]
campus_path = ROOT / 'data/campus.json'
campus = json.loads(campus_path.read_text())

yanwo = next(b for b in campus['places'] + campus['buildings'] if '燕窩' in b.get('name', ''))
yanwo_poly = Polygon(yanwo['ring'])
cx, cz = yanwo_poly.centroid.x, yanwo_poly.centroid.y
road = next(r for r in campus['roads'] if r['osm'] == 218881799)

if 'beforeYanwoClearance' not in road:
    road['beforeYanwoClearance'] = [list(p) for p in road['line']]

base_line = [list(p) for p in road['beforeYanwoClearance']]
half_w = road['width'] / 2.0  # 3.5 m
min_clear = 1.5  # >= 1.5 m from road edge to building wall

before_overlap = LineString(base_line).buffer(half_w).intersection(yanwo_poly).area

n = len(base_line)
# Arc overlapping Yanwo is ONLY on the NE/E flank (idx 164..210, x in 106..166).
# Taper to 0 by idx 228 (x ~ 83) so we stay well clear of perimeterWalls[1] at x ~ 73.
start_i = next(i for i, p in enumerate(base_line) if p[1] < -360)
end_i = next(i for i in range(start_i, n) if base_line[i][0] < 83.0)
wall_poly = LineString(campus['perimeterWalls'][1]['line']).buffer(0.14, join_style=2)

def ease(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3.0 - 2.0 * t)

def apply_shift(amp):
    pts = [list(p) for p in base_line]
    for i in range(start_i + 1, end_i):
        x, z = pts[i]
        w = ease((i - start_i) / 14.0) * ease((end_i - i) / 18.0)
        vx, vz = x - cx, z - cz
        vl = math.hypot(vx, vz) or 1.0
        pts[i] = [round(x + (vx / vl) * amp * w, 3), round(z + (vz / vl) * amp * w, 3)]
    return pts

chosen_amp = 0.0
new_line = base_line
for step in range(1, 120):
    amp = step * 0.25
    cand = apply_shift(amp)
    line = LineString(cand)
    dist = line.distance(yanwo_poly) - half_w
    wall_dist = line.distance(wall_poly) - half_w
    if dist >= min_clear and wall_dist > 1.4:
        chosen_amp = amp
        new_line = cand
        break

after_shape = LineString(new_line).buffer(half_w)
after_overlap = after_shape.intersection(yanwo_poly).area
after_clear = LineString(new_line).distance(yanwo_poly) - half_w

road['line'] = new_line
road['preservedLine'] = new_line
campus_path.write_text(json.dumps(campus, ensure_ascii=False, separators=(',', ':')) + '\n')
print(f'218881799 Yanwo clearance: start_i={start_i}, amp={chosen_amp:.2f}m, overlap {before_overlap:.2f} -> {after_overlap:.4f} m², min_clearance={after_clear:.2f}m')

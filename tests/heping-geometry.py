import json
from pathlib import Path
from shapely.geometry import Point, Polygon
from shapely.ops import unary_union
r=Path(__file__).resolve().parents[1];d=json.loads((r/'campuses/heping/campus.json').read_text())
union=lambda k:unary_union([Polygon(t) for t in d[k]])
ground,road,paths,area,track=[union(k) for k in ['ground','road','paths','campusTriangles','track']]
buildings=unary_union([Polygon(g) for b in d['buildings'] for g in b.get('groundRings',[b['ring']])]);courts=unary_union([Polygon(c['ring']) for c in d['courts']])
for a,b in [(road,paths),(ground,road),(ground,paths),(road,buildings),(paths,buildings),(courts,buildings),(courts,road),(track,buildings),(track,road)]:assert a.intersection(b).area<.2
assert buildings.difference(area).area<.05,'all buildings inside campus boundary and clear of high school'
assert courts.difference(area).area<.05 and track.difference(area).area<.05,'courts and track inside campus'
for s in d.get('sheds',[]):assert Polygon(s['ring']).difference(area).area<.05,s['name']
road_ok=road.buffer(.05)
for m in d.get('marks',[]):
 for p in (m[0],[(m[0][0]+m[1][0])/2,(m[0][1]+m[1][1])/2],m[1]):assert road_ok.contains(Point(p)),f'mark off road: {p}'
coverage=unary_union([ground,road,paths,buildings,courts,track]);assert area.difference(coverage).area<.3
assert union('surrounding').intersection(area).area<.2
assert road.boundary.intersection(ground.buffer(.002)).length>100
print('PASS: shared flat terrain/pavement seams, no building/road/path overlaps, all buildings/courts/marks aligned inside campus')

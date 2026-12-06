import json
from pathlib import Path
from shapely.geometry import Polygon,LineString
from shapely.ops import unary_union
root=Path(__file__).resolve().parents[1];c=json.loads((root/'data/campus.json').read_text())
def plan(name):
 p=json.loads((root/('data/'+name+'-plan.js')).read_text().split('=',1)[1].rstrip(';\n'));return unary_union([Polygon(r[0],r[1:])for r in p['regions']])
road=plan('motor-pavement');walk=plan('sidewalk');wall=LineString(c['perimeterWalls'][0]['line']).buffer(.14,join_style=2);shed=Polygon(c['carports'][0]['ring'])
assert not any(a['osm']==-2401 for a in c['buildings'])  # guardhouse removed 2026-12-06
assert wall.intersection(road).area<1e-5;assert wall.intersection(walk).area<1e-5
assert wall.distance(shed)<.32
for b in c['buildings']+c['places']:
 if b.get('height'):assert wall.intersection(Polygon(b['ring'])).area<1e-5,b['osm']
assert shed.difference(road).area<.001
print('PASS: guardhouse removed; west wall avoids all actual asphalt/sidewalk/buildings; extended shed fully paved')

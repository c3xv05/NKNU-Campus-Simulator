"""Rebuild Jiyuan's 1F planters: the page 1 outer outline minus the 1F building.

Page 1 is squashed vertically inside the PDF (3516 cm = 749 px across, 1314 cm = 259 px down at 180 dpi), so it maps
onto page 2 units with x=1.061*x-125, y=1.1455*y-46.3. The former uniform 1.06 fit bent every planter edge.
Planters keep 0.3 m from road surfaces and never cover a sidewalk. Run before build-building-catalog.py.
"""
import json,math,re
from pathlib import Path
from shapely.geometry import Polygon,LineString,box
from shapely.ops import unary_union
root=Path(__file__).resolve().parents[1];path=root/'buildings/foresight/plan.json';plan=json.loads(path.read_text())
place=plan['placement'];cs,sn,scale=math.cos(place['angle']),math.sin(place['angle']),place['scale']
def pixel(p):
 x=(p[0]-place['origin'][0])/scale;z=(p[1]-place['origin'][1])/scale
 return ((x*cs+z*sn)*place.get('xSign',1)+place['sourceOrigin'][0],x*sn-z*cs+place['sourceOrigin'][1])
mirror=lambda g:Polygon([(1800-x,y) for x,y in g.exterior.coords])
arc=[(145-95*math.cos(t*math.pi/32),1050+95*math.sin(t*math.pi/32)) for t in range(17)]
# Left half: 2F reception arc, 107's back planter, both diagonals, the 124 planter and the laundry's outer curve.
left=Polygon([(607,406),(522,405),(50,880),(50,965)]+arc+[(236,1145),(315,1145),(337,1125.5),(698,764.5),(775,764.5),(775,734),(714,733),(714,406)])
semicircle=Polygon(next(s for s in plan['publicSpaces'] if s['id']=='semicircle')['polygon']).buffer(0)
outline=[left,mirror(left),semicircle]
ground=[Polygon(r['polygon']) for k in ('rooms','bathrooms') for r in plan[k]]+[Polygon(p) for p in plan['corridors']]
ground+=[Polygon(s.get('groundPolygon',s['polygon'])).buffer(0) for s in plan['publicSpaces']]
ground+=[Polygon(s['outline']) if 'outline' in s else box(*s['box']) for s in plan['stairs']]
ground=unary_union(ground).buffer(2,join_style='mitre').buffer(-2,join_style='mitre')
ground=unary_union([Polygon(p.exterior) for p in getattr(ground,'geoms',[ground])])
campus=json.loads((root/'data/campus.json').read_text())
keep=[LineString([pixel(p) for p in r['line']]).buffer((r['width']/2+.3)/scale) for r in campus['roads']]
walk=json.loads((root/'data/sidewalk-plan.js').read_text().split('=',1)[1].strip().rstrip(';'))
keep+=[Polygon([pixel(p) for p in r[0]]).buffer(.05/scale) for r in walk['regions']]
free=unary_union(outline).difference(ground)
clipped=free.intersection(unary_union(keep));parts=[]
for g in getattr(free.difference(unary_union(keep)),'geoms',[free]):
 g=g.buffer(-1,join_style='mitre').buffer(1,join_style='mitre')
 parts+=[p for p in getattr(g,'geoms',[g]) if not p.is_empty and p.area*scale*scale>1]
assert all(not p.interiors for p in parts)
plan['groundPlanters']=[[[round(x,2),round(y,2)] for x,y in list(p.simplify(.2).exterior.coords)[:-1]] for p in sorted(parts,key=lambda p:p.centroid.x)]
path.write_text(json.dumps(plan,ensure_ascii=False,indent=2)+'\n')
print('Jiyuan planters:',len(parts),'area m2 %.1f'%(sum(p.area for p in parts)*scale*scale),'removed for roads/sidewalks m2 %.1f'%(clipped.area*scale*scale))

"""Offline OSM import. Shapely 2.1; buildings remain independently editable."""
import json, math, sys
from pathlib import Path
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import unary_union
from shapely import constrained_delaunay_triangles
root=Path(__file__).resolve().parents[1]; base=root/'campuses/heping';sys.path.insert(0,str(root/'scripts'))
j=json.loads((base/'source/osm.json').read_text()); nodes={e['id']:e for e in j['elements'] if e['type']=='node'}
ways={e['id']:e for e in j['elements'] if e['type']=='way'}
origin=[120.3213,22.6255]
def xy(n):
 p=nodes[n];return [round((p['lon']-origin[0])*111320*math.cos(math.radians(origin[1])),3),round((origin[1]-p['lat'])*111320,3)]
def ring(w): return [xy(n) for n in w['nodes']][:-1]
boundary=Polygon(ring(ways[113740778])); school=Polygon(ring(ways[179137001])); area=boundary.difference(school)
def inside(w):return area.covers(Polygon(ring(w)).representative_point())
from heping_outer import REMOVED
profiles=[]
seen_ids=set()
for w in ways.values():
 t=w.get('tags',{})
 if not t.get('building') or w['nodes'][0]!=w['nodes'][-1] or not inside(w) or w['id'] in REMOVED:continue
 path=base/'buildings'/str(w['id'])/'building.json';path.parent.mkdir(exist_ok=True)
 if not path.exists():
  levels=int(t.get('building:levels',3));d=dict(id=str(w['id']),osm=w['id'],name=t.get('name','未命名附屬建物'),ring=ring(w),height=levels*3.6,levels=levels,color='#d7c6b0',confidence='OSM輪廓與名稱；未標層數時暫用三層，層高3.6m及外觀為模型近似',source=f"https://www.openstreetmap.org/way/{w['id']}")
  path.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
 seen_ids.add(str(w['id']))
 profiles.append(json.loads(path.read_text()))
for path in sorted((base/'buildings').glob('*/building.json')):
 bid=path.parent.name
 if bid in seen_ids or bid in map(str,REMOVED):continue
 profiles.append(json.loads(path.read_text()))
obstacles=unary_union([Polygon(g) for b in profiles for g in b.get('groundRings',[b['ring']])]);roads=[];paths=[];greens=[];courts=[];roadLines=[]
# Roundabout, main entrance, the west / east / south campus roads and the walks to the three buildings (user 2026-12-25: 重新審視圓環周遭).
# Measured on the NLSC 2024 orthophoto in the building grid (U along the buildings, V across; turned -20 deg from east / south).
from heping_roundabout import OSM_REPLACED,ROADS as coreRoads,PATHS as corePaths,PLANTERS,MARKS,DECOR,LAWNS,ARRIVALS,grid,osm_line
for w in ways.values():
 t=w.get('tags',{});pts=[xy(n) for n in w['nodes']]
 if w['id'] in OSM_REPLACED:continue
 pts=osm_line(w['id'],pts)
 if t.get('highway') in ['service','path','footway','steps'] and not t.get('tunnel') and LineString(pts).intersects(area):
  kind=t['highway'];width=5 if kind=='service' else 2.4
  shape=LineString(pts).buffer(width/2,quad_segs=6).intersection(area).difference(obstacles)
  (roads if kind=='service' else paths).append(shape)
  if kind=='service':
   clipped=LineString(pts).intersection(area.difference(obstacles.buffer(1.0)))
   for seg in (list(clipped.geoms) if hasattr(clipped,'geoms') else [clipped]):
    if seg.geom_type=='LineString' and seg.length>=4:
     roadLines.append([[round(x,3),round(y,3)] for x,y in seg.coords])
 if w['nodes'][0]==w['nodes'][-1] and t.get('leisure') and inside(w):
  record=dict(osm=w['id'],name=t.get('name',t['leisure']),sport=t.get('sport'),ring=ring(w))
  (courts if t['leisure'] in ['pitch','swimming_pool'] else greens).append(record)
road=unary_union([*roads,coreRoads.intersection(area).difference(obstacles)]).buffer(.005).buffer(-.005);path=unary_union([*paths,corePaths.intersection(area).difference(obstacles)]).difference(road).buffer(-.01).buffer(.01).difference(road)
# All rendered/support surfaces share the initial flat height field y=0.
def triangles(g):
 return [t for t in ([[round(x,3),round(y,3)] for x,y in list(t.exterior.coords)[:3]] for t in constrained_delaunay_triangles(g).geoms) if Polygon(t).area>1e-6]   # rounded slivers would 'contain' any point on their line
trackOuter=Polygon(ring(ways[179222454]));trackInner=Polygon(ring(ways[179222455]));track=trackOuter.difference(trackInner).intersection(area).difference(road.union(path).union(obstacles))
features=unary_union([obstacles,road,path,track,*[Polygon(c['ring']) for c in courts]])
ground=area.difference(features)
# Spawn at the west entrance, nearest safe service-road point to its OSM gate.
gate=xy(1895208616) if 1895208616 in nodes else [-130,0]
# Western main entrance road endpoints; choose closest road point to west boundary at central campus.
from shapely.ops import nearest_points
spawn=list(nearest_points(road,Point(-140,-20))[0].coords)[0]
swim_obs=unary_union([Polygon(c['ring']) for c in courts if c.get('sport')=='swimming']) if any(c.get('sport')=='swimming' for c in courts) else Polygon()
safe_surface=road.union(path).difference(obstacles.buffer(1.1)).difference(swim_obs.buffer(1.1))
if safe_surface.is_empty: safe_surface=area.difference(obstacles.buffer(1.1)).difference(swim_obs.buffer(1.1))
places=[]
for b in profiles:
 p=Polygon(b['ring']);spot=nearest_points(safe_surface,p.representative_point())[0]
 places.append(dict(id=b['id'],name=b['name'],position=ARRIVALS.get(b['id'],[round(spot.x,3),round(spot.y,3)])))
data=dict(id='heping',name='和平校區',origin=origin,boundary=ring(ways[113740778]),campusTriangles=triangles(area),surrounding=triangles(box(-900,-900,900,900).difference(area)),ground=triangles(ground),track=triangles(track),road=triangles(road),roadLines=roadLines,paths=triangles(path),buildings=profiles,courts=courts,greens=greens,spawn=list(spawn),places=places,sourceDate='2026-11-16',heightNote='初版採共同水平基準，尚未取得可核對的細部高程；非實測平坦度。',excludedSchool=179137001)
# 車棚 inside the wall along 和平一路, either side of the main gate (user 2026-12-22: 位置沒錯，北段再靠近大門).
# North: OSM way 179221554 北車棚, which runs on to the gate; south: NLSC 2024 orthophoto roof edges.
# Rings are roadside edge first, roof to the campus side. Height and wall are approximations.
def shed(name,ring,source):
 return dict(name=name,width=round(((ring[3][0]-ring[0][0])**2+(ring[3][1]-ring[0][1])**2)**.5,2),height=2.9,ring=ring,source=source+'；高度、圍牆與柱距為模型近似')
_g=lambda *q:[[round(c,2) for c in grid(*p)] for p in q]                      # ends at the gate: orthophoto in the building grid (2026-12-31)
data['sheds']=[shed('車棚（北段）',[[-174.86,-110.67],*_g((-127.3,-74.2),(-117.8,-74.2)),[-165.88,-113.9]],'OSM 179221554 北車棚；大門端依 NLSC 2024 正射影像'),
 shed('警衛室旁雨棚',_g((-127.4,-73.9),(-127.4,-67.3),(-122.4,-67.3),(-122.4,-73.9)),'NLSC 2024 正射影像'),
 shed('車棚（南段）',[[-135.6,-3.4],[-114.1,55.9],[-106.58,53.17],[-128.08,-6.13]],'NLSC 2024 正射影像')]
data['greens']+=[dict(name='圓環北側草坪',ring=r) for r in LAWNS];data['planters']=PLANTERS;data['marks']=MARKS;data['decor']=DECOR
(base/'campus.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')
print(f"Heping: {len(profiles)} buildings, {len(courts)} sports areas; road {road.area:.1f}m², path {path.area:.1f}m²; {len(roadLines)} road lines; spawn {spawn}")

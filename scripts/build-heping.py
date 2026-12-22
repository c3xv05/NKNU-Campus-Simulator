"""Offline OSM import. Shapely 2.1; buildings remain independently editable."""
import json, math
from pathlib import Path
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import unary_union
from shapely import constrained_delaunay_triangles
root=Path(__file__).resolve().parents[1]; base=root/'campuses/heping'
j=json.loads((base/'source/osm.json').read_text()); nodes={e['id']:e for e in j['elements'] if e['type']=='node'}
ways={e['id']:e for e in j['elements'] if e['type']=='way'}
origin=[120.3213,22.6255]
def xy(n):
 p=nodes[n];return [round((p['lon']-origin[0])*111320*math.cos(math.radians(origin[1])),3),round((origin[1]-p['lat'])*111320,3)]
def ring(w): return [xy(n) for n in w['nodes']][:-1]
boundary=Polygon(ring(ways[113740778])); school=Polygon(ring(ways[179137001])); area=boundary.difference(school)
def inside(w):return area.covers(Polygon(ring(w)).representative_point())
profiles=[]
seen_ids=set()
for w in ways.values():
 t=w.get('tags',{})
 if not t.get('building') or w['nodes'][0]!=w['nodes'][-1] or not inside(w):continue
 path=base/'buildings'/str(w['id'])/'building.json';path.parent.mkdir(exist_ok=True)
 if not path.exists():
  levels=int(t.get('building:levels',3));d=dict(id=str(w['id']),osm=w['id'],name=t.get('name','未命名附屬建物'),ring=ring(w),height=levels*3.6,levels=levels,color='#d7c6b0',confidence='OSM輪廓與名稱；未標層數時暫用三層，層高3.6m及外觀為模型近似',source=f"https://www.openstreetmap.org/way/{w['id']}")
  path.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
 seen_ids.add(str(w['id']))
 profiles.append(json.loads(path.read_text()))
for path in sorted((base/'buildings').glob('*/building.json')):
 bid=path.parent.name
 if bid in seen_ids:continue
 profiles.append(json.loads(path.read_text()))
obstacles=unary_union([Polygon(b['ring']) for b in profiles]);roads=[];paths=[];greens=[];courts=[];roadLines=[]
for w in ways.values():
 t=w.get('tags',{});pts=[xy(n) for n in w['nodes']]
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
road=unary_union(roads);path=unary_union(paths).difference(road)
# All rendered/support surfaces share the initial flat height field y=0.
def triangles(g):
 return [[[round(x,3),round(y,3)] for x,y in list(t.exterior.coords)[:3]] for t in constrained_delaunay_triangles(g).geoms]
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
 places.append(dict(id=b['id'],name=b['name'],position=[round(spot.x,3),round(spot.y,3)]))
data=dict(id='heping',name='和平校區',origin=origin,boundary=ring(ways[113740778]),campusTriangles=triangles(area),surrounding=triangles(box(-900,-900,900,900).difference(area)),ground=triangles(ground),track=triangles(track),road=triangles(road),roadLines=roadLines,paths=triangles(path),buildings=profiles,courts=courts,greens=greens,spawn=list(spawn),places=places,sourceDate='2026-11-16',heightNote='初版採共同水平基準，尚未取得可核對的細部高程；非實測平坦度。',excludedSchool=179137001)
# 車棚 inside the wall along 和平一路, either side of the main gate (user 2026-12-22; NLSC 2024
# orthophoto: light roofs ~6.5 m wide). Only the outside is modelled; height and wall are approximations.
def shed(name,a,b,width=6.5):
 dx,dz=b[0]-a[0],b[1]-a[1];l=(dx*dx+dz*dz)**.5;nx,nz=dz/l*width,-dx/l*width   # a-b = roadside edge, roof to the campus side
 return dict(name=name,width=width,height=2.9,ring=[[round(x,2),round(z,2)] for x,z in [a,b,(b[0]+nx,b[1]+nz),(a[0]+nx,a[1]+nz)]],source='NLSC 2024 正射影像；高度、圍牆與柱距為模型近似')
data['sheds']=[shed('車棚（北段）',(-174.0,-111.3),(-144.3,-28.3)),shed('車棚（南段）',(-134.6,-3.8),(-113.0,55.8))]
(base/'campus.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')
print(f"Heping: {len(profiles)} buildings, {len(courts)} sports areas; road {road.area:.1f}m², path {path.area:.1f}m²; {len(roadLines)} road lines; spawn {spawn}")

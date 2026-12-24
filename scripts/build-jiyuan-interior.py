"""Compile the reviewed Jiyuan plan into shared render/collision surfaces.
No campus footprint, terrain, paving or road data is rewritten by this generator.
"""
import json, math
from pathlib import Path
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import unary_union
from shapely import constrained_delaunay_triangles
root=Path(__file__).resolve().parents[1]
plan=json.loads((root/'buildings/foresight/plan.json').read_text())
model_scale=plan.get('modelScale',1);floor_height=plan['floorHeight']
assert math.isclose(floor_height,3*model_scale), 'uniform XYZ scale must include floor heights'
place=plan['placement']; angle=place['angle']; scale=place['scale']; cs=math.cos(angle); sn=math.sin(angle)
sx=place.get('xSign',1)  # -1: drawing left stays left when facing the main entrance (no mirroring)
def world(p):
 u=(p[0]-place['sourceOrigin'][0])*scale*sx;v=(p[1]-place['sourceOrigin'][1])*scale
 return [round(place['origin'][0]+cs*u+sn*v,7),round(place['origin'][1]+sn*u-cs*v,7)]
def local(p):return world(p)
def heading(back):
 # Renderer local +z is the fixture back (wall side); convert a source-pixel direction to that yaw.
 wx=cs*back[0]*sx+sn*back[1];wz=sn*back[0]*sx-cs*back[1];return round(math.atan2(wx,wz),7)
def pixel(p):
 x=(p[0]-place['origin'][0])/scale;z=(p[1]-place['origin'][1])/scale
 return [(x*cs+z*sn)*sx+place['sourceOrigin'][0],x*sn-z*cs+place['sourceOrigin'][1]]
def boundary_segment(segment,polygon):
 a,b=segment;return polygon.boundary.distance(Point(pixel([(a[0]+b[0])/2,(a[1]+b[1])/2])))<.2

def rings(poly):return [[local(p) for p in list(poly.exterior.coords)[:-1]]]+[[local(p) for p in list(r.coords)[:-1]] for r in poly.interiors]
def polygons(g):return [g] if g.geom_type=='Polygon' else [p for p in g.geoms if p.geom_type=='Polygon']
def triangles(g):return [[world(p) for p in list(t.exterior.coords)[:3]][::sx] for t in constrained_delaunay_triangles(g).geoms]
def edge_door(poly,at,width=30):
 # Project onto the nearest real boundary so passage cut and label never drift.
 line=poly.boundary;pt=line.interpolate(line.project(Point(at)));dist=line.project(pt);a=line.interpolate(dist-width/2);b=line.interpolate(dist+width/2)
 # Avoid wrapping at the polygon origin, which would cut an unrelated edge.
 for p,q in zip(poly.exterior.coords,list(poly.exterior.coords)[1:]):
  edge=LineString([p,q])
  if edge.distance(pt)<.01:
   dx=q[0]-p[0];dy=q[1]-p[1];n=math.hypot(dx,dy);return LineString([(pt.x-dx/n*width/2,pt.y-dy/n*width/2),(pt.x+dx/n*width/2,pt.y+dy/n*width/2)])
 raise ValueError(at)
mirror=lambda p:[1800-p[0],p[1]]
def both(points):return [points,[mirror(p) for p in points]]
def circle(x,y,r):return [[x+r*math.cos(k*math.pi/6),y+r*math.sin(k*math.pi/6)] for k in range(12)]
columns=[]
for c in plan['columns']:
 if 'box' in c:x1,y1,x2,y2=c['box'];ring=[[x1,y1],[x2,y1],[x2,y2],[x1,y2]]
 else:ring=circle(*c['circle'])
 columns+=both(ring)
shafts=[r for s in plan['shafts'] for r in both(s['polygon'])]
terrace=Polygon(plan['standardTerrace']['polygon'])
UNIT=scale/model_scale  # author metres per drawing pixel
def flights(s,floor):
 # Tread counts and lines of one storey, in true drawing coordinates. 1F follows its own drawing (14 + 6 risers).
 x1,y1,x2,y2=s['box'];north=s.get('corridorSide')=='north';hall=y1+s['startInset'] if north else y2-s['startInset'];turn=y2-s['landingDepth'] if north else y1+s['landingDepth'];d=1 if north else -1
 mid=(x1+x2)/2;west=(x1,mid-3);east=(mid+3,x2);lanes=(east,west) if s['upLane']=='east' else (west,east)
 if floor==0:n1,n2=s['ground']['treads'];t=s['ground']['treadDepth'];return dict(n=(n1,n2),up=turn-d*n1*t,back=turn-d*n2*t,turn=turn,lanes=lanes,d=d,risers=n1+n2+2,rest=n1+1)
 return dict(n=(8,8),up=hall,back=hall,turn=turn,lanes=lanes,d=d,risers=16,rest=8)
def span(x1,ya,x2,yb):return box(x1,min(ya,yb),x2,max(ya,yb))
# Bunk: 1.90 x 0.90 m lying surface (school notice, user 2026-12-23) inside a 3 cm steel frame.
FURNITURE={'bunk':(1.96,.96,1.95),'wardrobe':(.88,.48,1.8),'locker':(.72,.55,1.8),'chair':(.42,.42,.8),'shelf':(.42,.4,1.8),'officeDesk':(1,.6,.75)}
def mirrored(item):  # the right wing repeats the left one mirrored at x=900
 v=dict(item);flip=lambda q:[1800-q[0],q[1]]
 if 'at' in v:v['at']=flip(v['at']);v['back']=[-v['back'][0],v['back'][1]]
 if v['type']=='bunk':v['ladder']=-v.get('ladder',1)
 if 'front' in v:v['front']=[-v['front'][0],v['front'][1]]
 if 'strip' in v:a,b,c,d=v['strip'];v['strip']=[1800-c,b,1800-a,d]
 if 'wallPath' in v:v['wallPath']=[flip(q) for q in v['wallPath']];v['panels']=[[flip(q) for q in s] for s in v['panels']]
 return v
def furnish(spaces,floor):
 out=[];groups=plan.get('furniture',[]);groups=groups+[{**g,'room':g['mirrorRoom'],'floors':g.get('mirrorFloors',g['floors']),'items':[mirrored(v) for v in g['items']]} for g in groups if 'mirrorRoom' in g]
 for group in groups:
  if floor+1 not in group['floors']:continue
  key=group.get('space') or (str(plan['groundRoomNumbers'][str(group['room'])]) if floor==0 else str(group['room']+(floor-1)*100))
  poly=next(s['polygon'] for s in spaces if s['id']==key);free=poly.buffer(-1.8,join_style='mitre').difference(unary_union([Polygon(c) for c in columns]));taken=[]
  for item in group['items']:
   t=item['type'];rec={'type':t,'space':key}
   if t=='desk' and 'wallPath' in item:  # follows a bent wall (slanted corners)
    g=max(polygons(free.intersection(LineString(item['wallPath']).buffer(item['depth'],cap_style='flat',join_style='mitre'))),key=lambda q:q.area);h=.75;rec.update(angle=heading([-v for v in item['front']]),panels=[[world(a),world(b)] for a,b in item['panels']])
   elif t=='desk':g=max(polygons(free.intersection(box(*item['strip']))),key=lambda q:q.area);h=.75;rec['angle']=heading([-v for v in item['front']])
   elif t=='sofa':g=max(polygons(free.intersection(box(800,300,1000,522)).difference(Polygon(item['inner']))),key=lambda q:q.area);h=.42
   elif t=='roundTable':g=Point(item['at']).buffer(item['radius']/UNIT,quad_segs=5);h=.72;rec['center']=world(item['at']);rec['radius']=item['radius']
   else:
    w,d,h=(*item['size'],.45) if t=='table' else FURNITURE[t];w,d=item.get('width',w),item.get('depth',d);n=math.hypot(*item['back']);bx,by=(v/n for v in item['back']);x,y=item['at'];hw=w/2/UNIT;hd=d/2/UNIT;g=Polygon([(x+a*hw*-by+b*hd*bx,y+a*hw*bx+b*hd*by) for a,b in ((-1,-1),(1,-1),(1,1),(-1,1))]);rec.update(center=world(item['at']),angle=heading(item['back']),size=[w,d],**{k:item[k] for k in ('ladder','frame') if k in item})
   assert g.difference(free).area<.5,('furniture outside its room',key,t,g.difference(free).area)
   assert all(g.intersection(o).area<.5 for o in taken),('furniture overlaps',key,t)
   if t=='bunk' and item.get('frame')!='steel':h=2.3  # the head end of the wooden bed (user photo)
   taken.append(g);rec.update(height=h,ring=[world(v) for v in list(g.exterior.coords)[:-1]])
   if t in('desk','sofa'):rec['triangles']=triangles(g)
   out.append(rec)
 return out
stair_shape=lambda s:Polygon(s['outline']) if 'outline' in s else box(*s['box'])
# Laundry quarter-circle walls are grid (curtain) windows, user request 2026-11-18.
arcs=[d['arcWindow'] for d in plan['publicSpaces'] if 'arcWindow' in d]
floors=[]
for floor in range(5):
 spaces=[];doors=[];core=unary_union([Polygon(p) for p in plan['corridors']])
 if floor==0:core=core.difference(unary_union([Polygon(d['groundPolygon']) for d in plan['publicSpaces'] if 'groundPolygon' in d]))
 for definition in plan['rooms']:
  n=definition['number']; number=str(plan['groundRoomNumbers'].get(str(n))) if floor==0 else str(n+(floor-1)*100)
  kind='manager' if floor==0 and number=='None' else 'room';name='管理員室' if kind=='manager' else number
  p=Polygon(definition['polygon']);assert p.intersection(core).area<1e-7,('room invades reserved corridor',n);door=edge_door(p,definition['door'],plan['roomDoorWidth']);doors.append({'line':door,'kind':'room','name':name,'from':name,'to':'corridor'})
  assert core.boundary.buffer(.1).covers(door),('room door must open to corridor',n)
  spaces.append({'id':name,'kind':kind,'name':name,'polygon':p,'door':door})
 for definition in plan['bathrooms']:
  p=Polygon(definition['polygon']);served=[s for n in definition['rooms'] for s in spaces if s['name']==('管理員室' if floor==0 and plan['groundRoomNumbers'][str(n)] is None else str(plan['groundRoomNumbers'][str(n)] if floor==0 else n+(floor-1)*100))]
  assert p.intersection(core).area<1e-7,('bathroom invades reserved corridor',definition['id'])
  assert len(served)==len(definition['rooms'])
  for entry in (definition.get('groundDoors') if floor==0 else None) or definition['doors']:
   n=entry['room'];name='管理員室' if floor==0 and plan['groundRoomNumbers'][str(n)] is None else str(plan['groundRoomNumbers'][str(n)] if floor==0 else n+(floor-1)*100)
   room=next(r for r in served if r['name']==name);door=edge_door(p,entry['at'],entry.get('width',24))
   assert room['polygon'].boundary.buffer(.1).covers(door),('bathroom door must open from room',definition['id'],n)
   doors.append({'line':door,'kind':'bathroom','name':definition['id'],'from':name,'to':definition['id']})
  spaces.append({'id':definition['id'],'kind':'bathroom','name':'浴室','polygon':p,'sets':len(served),'serves':[s['name'] for s in served],'layout':(definition.get('groundLayout') if floor==0 else None) or definition.get('layout')})
 for definition in plan['publicSpaces']:
  # Ground floor: the reception semicircle is recessed (user correction); the freed rim is a planter.
  p=Polygon(definition['groundPolygon'] if floor==0 and 'groundPolygon' in definition else definition['polygon']).buffer(0)
  if floor==0 and 'groundOpening' in definition:portals=[LineString(definition['groundOpening'])];kind='opening'  # 1F lobby is open to the hall
  elif floor==0 and 'groundDoors' in definition:portals=[edge_door(p,d,definition['groundDoorWidth']) for d in definition['groundDoors']];kind='public'
  else:portals=[edge_door(p,definition['door'],48 if definition['id'] in ['lounge','semicircle'] else 26)];kind='public'
  door=portals[0]
  for portal in portals:
   doors.append({'line':portal,'kind':kind,'name':definition['name']})
   assert portal.interpolate(.5,normalized=True).distance(core)<1,('public door outside corridor',definition['id'])
  spaces.append({'id':definition['id'],'kind':'laundry' if 'laundry' in definition['id'] else 'public','name':definition.get('groundName',definition['name']) if floor==0 else definition['name'],'polygon':p,**({} if kind=='opening' else {'door':door})})
 if floor:
  p=terrace;door=edge_door(p,plan['standardTerrace']['door'],48);doors.append({'line':door,'kind':'public','name':'露台'})
  spaces.append({'id':'terrace','kind':'terrace','name':'露台','polygon':p,'door':door})
 stairs=[stair_shape(s) for s in plan['stairs']]
 footprint=unary_union([s['polygon'] for s in spaces]+stairs+[core]).buffer(2,join_style='mitre').buffer(-2,join_style='mitre')
 # Only short source drafting gaps are closed; no bridging across the courtyard.
 footprint=unary_union([Polygon(p.exterior) for p in polygons(footprint)])
 assert footprint.geom_type=='Polygon',f'disconnected floor {floor}: {footprint.geom_type}'
 holes=[]
 for stair in plan['stairs']:
  # The slab opens over the flights and the half landing (its drawn outline included), from the first tread line of
  # each lane: this floor's own flight up, and the last tread of the flight arriving from below.
  x1,y1,x2,y2=stair['box'];fl=flights(stair,floor);arrive=flights(stair,max(0,floor-1))['back'];far=y2+99 if fl['d']>0 else y1-99
  lane=unary_union([span(x1-99 if a==x1 else a-6,start,b+6 if b!=x2 else x2+99,far) for (a,b),start in zip(fl['lanes'],(fl['up'],arrive))])
  holes.append(stair_shape(stair).buffer(-1.5,join_style='mitre').union(box(x1+1.5,y1+1.5,x2-1.5,y2-1.5) if 'outline' not in stair else span(x1+1.5,fl['turn'],x2-1.5,y1+1.5)).intersection(lane))
 holes=unary_union(holes) if floor else Polygon()
 sunken=[]
 if floor==0:
  for definition in plan['publicSpaces']:
   if 'groundSunken' in definition:
    v=definition['groundSunken'];tread=Polygon(v['tread']);whole=Polygon(definition['polygon']).buffer(0)
    x1,y1,x2,y2=tread.bounds;sunken+=[(whole.intersection(tread),-v['drop']/2*model_scale,[[x1,y1],[x2,y1]],0),(whole.difference(tread),-v['drop']*model_scale,[[x1,y2],[x2,y2]],-v['drop']/2*model_scale)]
  # Three risers beside each long flight, down to the closed rear / safety door under the raised half landing.
  for stair in plan['stairs']:
   fl=flights(stair,0);v=stair['ground'];(a,b)=fl['lanes'][1];x1,y1,x2,y2=stair['box']
   a,b=(a-6,b) if a>x1 else (a,b+6);lines=v['steps'];shape=stair_shape(stair);outer=y2+9 if fl['d']>0 else y1-9
   alcove=Polygon(v['alcove']) if 'alcove' in v else Polygon()
   for k,y in enumerate(lines):
    g=span(a,y,b,lines[k+1]).intersection(shape) if k<2 else unary_union([span(a,y,b,outer),span(x1-99,fl['turn'],x2+99,outer)]).intersection(shape).difference(alcove)
    sunken.append((g,-v['drop']*(k+1)/3*model_scale,[[a,y],[b,y]],-v['drop']*k/3*model_scale))
   if v.get('alcove'):sunken.append((alcove,-(v['drop']+.05)*model_scale,None,0))
 floor_surface=footprint.difference(holes).difference(unary_union([g for g,*_ in sunken])) if sunken else footprint.difference(holes)
 shell=footprint.difference(terrace) if floor else footprint
 walls=unary_union([s['polygon'].boundary for s in spaces]+[footprint.boundary])
 openings=unary_union([d['line'].buffer(2,cap_style='flat') for d in doors])
 # Only the central lobby opens outdoors. End stair exterior walls remain sealed.
 if floor==0:
  exits=[LineString([(875,854),(925,854)])]
  openings=unary_union([openings]+[e.buffer(4,cap_style='square') for e in exits])
 else:exits=[]
 # Recessed safety doors (1F drawing): the outer wall opens below the half landing, low walls form the recess.
 alcoves=[LineString(s['ground']['alcove']) for s in plan['stairs'] if 'alcove' in s['ground']] if floor==0 else []
 fronts=[LineString([v.coords[0],v.coords[-1]]) for v in alcoves]
 openings=unary_union([openings]+[v.buffer(1,cap_style='flat') for v in fronts])
 inner_windows=[]
 for definition in plan['corridorWindows']:
  if floor+1 not in definition['floors']:continue
  for line in both(definition['line']):
   w=LineString(line);assert walls.buffer(.1).covers(w) and core.boundary.buffer(.1).covers(w),('corridor window off wall',floor+1,line)
   assert all(w.distance(d['line'])>.5 for d in doors),('corridor window meets a door',floor+1,line)
   inner_windows.append((w,definition))
 windows=[]
 for definition in plan['windows']:
  if floor+1 not in definition['floors']:continue
  for line in both(definition['line']):
   w=LineString(line);assert walls.buffer(.75).covers(w),('window off wall',floor+1,line)
   assert shell.boundary.buffer(.75).covers(w),('window not on an exterior wall',floor+1,line)
   windows.append((w,definition))
 window_cut=unary_union([w.buffer(1,cap_style='flat') for w,_ in windows+inner_windows])
 cut=walls.difference(openings.union(window_cut))
 wall_lines=[cut] if cut.geom_type=='LineString' else [x for x in cut.geoms if x.geom_type=='LineString']
 segments=[]
 for line in wall_lines:
  for a,b in zip(line.coords,list(line.coords)[1:]):
   if math.dist(a,b)>1:segments.append([world(a),world(b)])
 # Room to shared bathroom openings must cut the room-side wall too, not just the bath side.
 rec={'floor':floor+1,'height':floor*floor_height,'corridorRoutes':[[world(p) for p in route] for route in plan['corridorRoutes']],'corridorRegions':[rings(p) for p in polygons(core.difference(unary_union([s['polygon'] for s in spaces])))],'regions':[rings(p) for p in polygons(footprint)],'roofTriangles':triangles(shell),'windows':[[world(p) for p in w.coords] for w,_ in windows],'windowSpecs':[{k:d[k] for k in ('panes','sill','head') if k in d} for _,d in windows],'innerWindows':[[world(p) for p in w.coords] for w,_ in inner_windows],'innerWindowSpecs':[{k:d[k] for k in ('panes','sill','head')} for _,d in inner_windows],'alcoveWalls':[[world(a),world(b)] for v in alcoves for a,b in zip(v.coords,v.coords[1:])],'lintels':[[world(p) for p in v.coords] for v in fronts],'furniture':furnish(spaces,floor),'surfaceRegions':[rings(p) for p in polygons(floor_surface)],'floorTriangles':triangles(footprint if floor==0 else floor_surface),'slabTriangles':triangles(floor_surface),'lowWallIndices':[i for i,segment in enumerate(segments) if floor and boundary_segment(segment,terrace) and not boundary_segment(segment,Polygon(plan['publicSpaces'][1]['polygon']))],'walls':segments,'exteriorWallIndices':[i for i,segment in enumerate(segments) if boundary_segment(segment,footprint) or boundary_segment(segment,shell)],'gridWindowIndices':[i for i,segment in enumerate(segments) if boundary_segment(segment,footprint) and any(all(abs(math.dist(pixel(v),a['center'])-a['radius'])<1 for v in segment) for a in arcs)],'spaces':[],'doors':[],'entrances':[[world(p) for p in e.coords] for e in exits],'stairs':[],'slabEdges':[[world(a),world(b)] for h in (polygons(holes) if floor else []) for a,b in zip(h.exterior.coords,list(h.exterior.coords)[1:])],'platforms':[{'ring':rings(g)[0],'height':h,**({'riser':[world(v) for v in line],'riserTop':top} if line else {}),'triangles':triangles(g)} for g,h,line,top in sunken],'columns':[[world(v) for v in list(g.exterior.coords)[:-1]] for ring in columns for g in polygons(Polygon(ring).intersection(shell.buffer(-1.7,join_style='mitre')))],'shafts':[[world(v) for v in ring] for ring in shafts],'closedDoors':[{'name':d['name'],'line':[world(v) for v in d['line']]} for d in plan['closedDoors'] if d['floor']==floor+1],'partitions':[],'shaftWalls':[],'cabinets':[],'vents':[],'planters':[[world(v) for v in ring] for ring in plan.get('groundPlanters',[])] if floor==0 else []}
 for s in spaces:
  center=s['polygon'].representative_point();r={k:v for k,v in s.items() if k not in ['polygon','door','layout']};r.update(ring=rings(s['polygon'])[0],center=world([center.x,center.y]),triangles=triangles(s['polygon']))
  if 'door' in s:r['door']=[world(v) for v in s['door'].coords]
  if s['kind']=='bathroom' and s.get('layout'):
   # User-confirmed shared layout: fixed fixtures, stall partitions (open, no doors for now), wall cabinets and a closed vent.
   layout=s['layout'];poly=s['polygon'];bathdoors=[d['line'] for d in doors if d['kind']=='bathroom' and d['name']==s['id']]
   r['fixtures']=[{'kind':f['kind'],'center':world(f['at']),'angle':heading(f['back'])} for f in layout['fixtures']]
   kinds=sorted(f['kind'] for f in r['fixtures'])
   if s['sets']==2:assert kinds==sorted(['sink','urinal','squat','shower']*2),s['id']
   else:assert kinds.count('sink')==1 and kinds.count('squat')+kinds.count('seat')==1 and kinds.count('shower')+kinds.count('showerhead')==1,(s['id'],kinds)
   lines=[];openings=[]
   # Pipe shafts are closed full-height boxes; other stalls do not redraw their shared edges.
   shafts=[Polygon(v['polygon']) for v in layout['stalls'] if v['kind']=='shaft']
   for shaft in shafts:
    for a,b in zip(list(shaft.exterior.coords),list(shaft.exterior.coords)[1:]):
     if not poly.boundary.buffer(.6).covers(LineString([a,b])):rec['shaftWalls'].append([world(a),world(b)])
   for stall in [v for v in layout['stalls'] if v['kind']!='shaft']:
    sp=Polygon(stall['polygon']);assert sp.difference(poly).area<1,('stall outside bath',s['id'])
    door_line=LineString(stall['door']);assert sp.boundary.distance(door_line.interpolate(.5,normalized=True))<.05,('stall door off edge',s['id'])
    openings.append(door_line);coords=list(sp.exterior.coords)
    for a,b in zip(coords,coords[1:]):
     edge=LineString([a,b])
     if poly.boundary.buffer(.6).covers(edge) or any(v.boundary.buffer(.6).covers(edge) for v in shafts):continue  # existing bath or shaft wall
     lines.append(edge)
   walls_cut=unary_union(lines).difference(unary_union([o.buffer(.3,cap_style='flat') for o in openings]))
   for line in ([walls_cut] if walls_cut.geom_type=='LineString' else [g for g in getattr(walls_cut,'geoms',[]) if g.geom_type=='LineString']):
    for a,b in zip(line.coords,list(line.coords)[1:]):
     if math.dist(a,b)>.5:
      seg=LineString([a,b]);assert not any(seg.distance(d)<1 for d in bathdoors),('partition blocks bath door',s['id']);rec['partitions'].append([world(a),world(b)])
   for c in layout['cabinets']:rec['cabinets'].append({'center':world(c['at']),'angle':heading(c['back'])})
   for v in layout['vents']:
    line=LineString(v['line']);assert poly.boundary.buffer(.3).covers(line),('vent off bath wall',s['id']);rec['vents'].append([world(p) for p in v['line']])
  elif s['kind']=='bathroom':
   # Pack equipment inside the real service polygon, clear of all bathroom doors.
   candidates=[];x1,y1,x2,y2=s['polygon'].bounds
   bathdoors=[d['line'] for d in doors if d['kind']=='bathroom' and d['name']==s['id']]
   for ix in range(15):
    for iy in range(15):
     q=Point(x1+10+(x2-x1-20)*ix/14,y1+10+(y2-y1-20)*iy/14)
     if s['polygon'].buffer(-8).contains(q) and all(q.distance(dl)>13 for dl in bathdoors):candidates.append(q)
   walks=[]
   for door in bathdoors:
    a,b=list(door.coords);dx=b[0]-a[0];dy=b[1]-a[1];length=math.hypot(dx,dy);m=door.interpolate(.5,normalized=True)
    walks.append(LineString([(m.x-dy/length*14,m.y+dx/length*14),(m.x+dy/length*14,m.y-dx/length*14)]))
   kinds=['sink','urinal','squat','shower'];chosen=[];chosen_boxes=[]
   sizes={'sink':(.54,.44),'urinal':(.38,.36),'squat':(.48,.65),'shower':(.68,.68)}
   def equipment_box(q,kind):
    w,h=[v*model_scale for v in sizes[kind]];return box(q.x-w/scale/2,q.y-h/scale/2,q.x+w/scale/2,q.y+h/scale/2)
   for k in range(s['sets']*4):
    eligible=[q for q in candidates if all(q.distance(v)>14 for v in chosen) and (kinds[k%4] not in ['sink','urinal'] or all(q.distance(v)>14 for v in walks)) and s['polygon'].buffer(-.5).contains(equipment_box(q,kinds[k%4])) and all(equipment_box(q,kinds[k%4]).intersection(v).area<.001 for v in chosen_boxes)]
    assert eligible,('equipment overflow',s['id'],k,[(v.x,v.y) for v in chosen])
    q=max(eligible,key=lambda q:(min([q.distance(v) for v in chosen] or [min(q.distance(v) for v in walks)]))-s['polygon'].boundary.distance(q)*.2);chosen.append(q);chosen_boxes.append(equipment_box(q,kinds[k%4]))
   r['fixtures']=[{'kind':kinds[i%4],'center':world([q.x,q.y]),'angle':-angle} for i,q in enumerate(chosen)]
  rec['spaces'].append(r)
 for definition in plan['publicSpaces']:
  if floor==0:rec['shaftWalls']+=[[world(v) for v in line] for line in definition.get('groundPartitions',[])]
 for d in rec['closedDoors']:assert not any(LineString([pixel(v) for v in d['line']]).distance(e)<1 for e in exits),'closed doors stay in solid wall'
 for d in doors:rec['doors'].append({**{k:v for k,v in d.items() if k!='line'},'line':[world(p) for p in d['line'].coords]})
 # The same treads feed geometry and support; two parallel flights with a level turn.
 if floor<4:
  for s in plan['stairs']:
   x1,y1,x2,y2=s['box'];fl=flights(s,floor);d=fl['d'];turn=fl['turn'];rise=floor_height/fl['risers'];tread=[]
   for flight,start in ((0,fl['up']),(1,fl['back'])):
    n=fl['n'][flight];xa,xb=fl['lanes'][flight]
    for j in range(n):
     # flight 0 runs hall -> landing, flight 1 landing -> hall; ya is the edge nearer the landing.
     k=j+1 if flight==0 else n-j;ya=start+(turn-start)*k/n;yb=start+(turn-start)*(k-1)/n
     tread.append({'ring':[world(p) for p in [(xa,ya),(xb,ya),(xb,yb),(xa,yb)]],'height':round(rise*(j+1+(fl['rest'] if flight else 0)),9),'flight':flight})
   rest=stair_shape(s).intersection(span(x1-99,turn,x2+99,y2+99 if d>0 else y1-99))
   tread.append({'ring':[world(p) for p in list(rest.exterior.coords)[:-1]],'height':round(rise*fl['rest'],9),'flight':-1,'triangles':triangles(rest),'edge':[world((x1,turn)),world((x2,turn))]})
   lane=[sum(v)/2 for v in fl['lanes']];route=[(lane[0],fl['up']-d*7),(lane[0],turn+d*14),(lane[1],turn+d*14),(lane[1],fl['back']-d*7)]
   shape=stair_shape(s) if floor else unary_union([stair_shape(s),span(fl['lanes'][0][0],fl['up'],fl['lanes'][0][1],turn)])
   rec['stairs'].append({'id':s['id'],'treads':tread,'route':[world(p) for p in route],'bounds':[world(p) for p in [(x1,y1),(x2,y1),(x2,y2),(x1,y2)]],'outline':[world(p) for p in list(shape.exterior.coords)[:-1]],**({} if floor else {'solidDrop':round(s['ground']['drop']*model_scale,6)})})
 floors.append(rec)
result={'version':1,'building':381731688,'modelScale':model_scale,'scalePivot':place['origin'],'floorHeight':floor_height,'floorCount':5,'baseLift':round(plan['baseLift']*model_scale,6),'source':plan['source'],'floors':floors}
(root/'buildings/foresight/interior.json').write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'))+'\n')
print('Jiyuan:',len(floors),'floors;',sum(s['kind']=='room' for f in floors for s in f['spaces']),'rooms;',sum(s['kind']=='bathroom' for f in floors for s in f['spaces']),'bathrooms')

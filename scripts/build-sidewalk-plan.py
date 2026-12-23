"""Union walkways before meshing, so intersecting strips cannot overlap or crack."""
import json,subprocess,math
from pathlib import Path
from sidewalk_finishing import finish_sidewalks
from shapely.geometry import Polygon,box
from shapely.ops import unary_union
from shapely import constrained_delaunay_triangles,set_precision
root=Path(__file__).resolve().parents[1]
js="""import fs from 'node:fs';import{createRoadNetwork}from'./roads.js';import{sidewalkSections}from'./site-physics.js';const c=JSON.parse(fs.readFileSync('data/campus.json')),n=createRoadNetwork(c.roads,()=>0,JSON.parse(fs.readFileSync('data/road-tags.json')),{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets});process.stdout.write(JSON.stringify(sidewalkSections(c,n).map(s=>s.points)));"""
polygons=json.loads(subprocess.check_output(['node','--input-type=module','-e',js],cwd=root))
shape=unary_union([set_precision(g,.001) for p in polygons for g in [Polygon(p).buffer(0)] if g.area>1e-7]).buffer(0)
# Stairs have their own stepped surface and support heights, never overlapping tiles.
c=json.loads((root/'data/campus.json').read_text())
for s in [c['bioConnection']['stairs']]+c['levelLink'].get('stairs',[])+c['courtyard'].get('stairs',[]):shape=shape.difference(Polygon(s['ring']))
shape=finish_sidewalks(shape,c)
# Drawing-placed shells (Gauss 2026-11-18) can sit inside the former facade line: pave the strip between the
# new S05 facade (edge 0) and the existing walkway so the paving still meets the wall.
from shapely.geometry import LineString
from sidewalk_finishing import motor_shape
for b in c['places']+c['buildings']:
 meta=json.loads((root/'buildings/gauss/building.json').read_text())['geometry'] if b.get('osm')==444867692 else None
 if not meta or 'drawingFootprint' not in meta:continue
 r=b['ring'];strip=LineString([r[0],r[1]]).buffer(-3.0,single_sided=True,cap_style=2)
 others=unary_union([Polygon(a['ring']).buffer(.015,join_style=2) for a in c['places']+c['buildings'] if a.get('height')])
 fill=strip.difference(motor_shape(fillets=True)).difference(others)
 for st in [c['bioConnection']['stairs']]+c['levelLink'].get('stairs',[]):fill=fill.difference(Polygon(st['ring']))
 shape=unary_union([shape,fill]).buffer(0)
if c.get('huanyuAccess'):
 for a in [c['huanyuAccess'],c['huanyuAccess']['ramp']]:shape=shape.difference(Polygon(a['ring']))
for region in [r for a in c.get('campusTransitions',[]) for r in a['regions']]+c['bioConnection'].get('corridor',{}).get('regions',[]):shape=shape.difference(Polygon(region[0],region[1:]))
# Bio +505 side-stair wells under the T stem (2026-11-23) are stairs and walls, never sidewalk paving.
side_wells=[Polygon(r) for s in c['bioConnection'].get('sideStairs',[]) for r in [s['well']]+[p['ring'] for p in s['pieces']]]
for w in side_wells:shape=shape.difference(w)
if c['courtyard'].get('floorRegions'):
 for region in c['courtyard']['floorRegions']['lower']+c['courtyard']['floorRegions']['upper']:shape=shape.difference(Polygon(region[0],region[1:]))
if c.get('courtParking',{}).get('entrance'):shape=shape.difference(Polygon(c['courtParking']['entrance']['ring']))
parts=list(shape.geoms) if hasattr(shape,'geoms') else [shape]
shape=unary_union([Polygon(p.exterior,[h for h in p.interiors if Polygon(h).area>=.01]) for p in parts if p.geom_type=='Polygon'])
# Remove micrometre clipping slivers; retain curb outlines to within a millimetre.
shape=shape.simplify(.0005,preserve_topology=True)
# Compact teaching stairs retain exact shared edges after outline simplification.
if c.get('teachingAccess'):
 for s in c['levelLink']['stairs']:shape=shape.difference(Polygon(s['ring']))
# Preserve the exact access boundary after hole cleanup / outline simplification.
for region in [r for a in c.get('campusTransitions',[])for r in a['regions']]+c['bioConnection'].get('corridor',{}).get('regions',[]):shape=shape.difference(Polygon(region[0],region[1:]))
for w in side_wells:shape=shape.difference(w)
if c.get('courtParking',{}).get('entrance'):shape=shape.difference(Polygon(c['courtParking']['entrance']['ring']))
# Library fan plaza approach (buildings/library/interior.json) meets the shifted S04 east sidewalk cleanly without z-fighting.
lib_path=root/'buildings/library/interior.json'
if lib_path.exists():
 lib_outline=json.loads(lib_path.read_text()).get('site',{}).get('groundOutline')
 if lib_outline:shape=shape.difference(Polygon(lib_outline))
# Zhili's east forecourt and its stair (user 2026-12-23) lie below the S05 sidewalk: the paving stops at the drawn outer line.
zhili_cut=json.loads((root/'buildings/zhili/interior.json').read_text())['site'].get('sidewalkCut')
if zhili_cut:shape=shape.difference(Polygon(zhili_cut))
# Zhili driveway ramp and curb-cut pads (user 2026-11-22): the ramp is asphalt, the pads are tile at road level; both leave the
# raised sidewalk. The sidewalk surface draws curbs along these cut edges.
import sys;sys.path.insert(0,str(root/'scripts'))
import zhili_curbcuts as zc
cc,_,_=zc.shapes(root);curbCuts=[]
for name,pad in cc['pads'].items():
 part=shape.intersection(pad).buffer(0)
 for q in (list(part.geoms) if hasattr(part,'geoms') else [part]):
  if q.area<.05:continue
  curbCuts.append(dict(id=name,ring=[[round(x,7),round(z,7)] for x,z in list(q.exterior.coords)[:-1]],triangles=[[[round(x,7),round(z,7)] for x,z in list(t.exterior.coords)[:-1]] for t in constrained_delaunay_triangles(q).geoms if t.area>1e-7]))
shape=shape.difference(unary_union([*cc['pads'].values(),*cc['ramps'].values()])).buffer(0)
# Crosswalk curb ramps (無障礙斜坡道): flush 1.5 m ramps where orthophoto-verified crosswalks meet raised sidewalks.
cw_js="""import fs from 'node:fs';import{createRoadNetwork}from'./roads.js';import{roadMarkings}from'./data/road-markings.js';const c=JSON.parse(fs.readFileSync('data/campus.json')),n=createRoadNetwork(c.roads,()=>0,JSON.parse(fs.readFileSync('data/road-tags.json')),{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets});const out=[];for(const cw of roadMarkings.crosswalks){if(!cw.curbRamps)continue;const r=n.routes.find(x=>x.osm===cw.osm);if(!r||r.entrance||r.style.path)continue;let trav=0;for(let i=1;i<r.points.length;i++){const a=r.points[i-1],b=r.points[i],len=Math.hypot(b.x-a.x,b.z-a.z);if(trav+len>=cw.distance||i===r.points.length-1){const t=Math.max(0,Math.min(1,(cw.distance-trav)/(len||1)));out.push({id:cw.id,x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,dx:(b.x-a.x)/(len||1),dz:(b.z-a.z)/(len||1),half:r.width/2,width:cw.width||3.0,span:cw.span||null});break;}trav+=len;}}process.stdout.write(JSON.stringify(out));"""
cw_list=json.loads(subprocess.check_output(['node','--input-type=module','-e',cw_js],cwd=root))
curbRamps=[];ramp_depth=1.5;ramp_cuts=[]
for cw in cw_list:
 x0,z0,dx,dz,half,w=cw['x'],cw['z'],cw['dx'],cw['dz'],cw['half'],cw['width']
 hw=min(w/2.0,1.6)+.05
 for side in (-1,1):
  nx,nz=-dz*side,dx*side
  # cw.span = [right, left] lateral kerb offsets when the kerb is not at the carriageway edge (roadside bays).
  half=(-cw['span'][0] if side<0 else cw['span'][1]) if cw.get('span') else cw['half']
  rx,rz=x0+nx*half,z0+nz*half
  # Box from slightly inside road edge (half-0.15) to ramp_depth into sidewalk
  box_pts=[
   [x0+nx*(half-.15)-dx*hw, z0+nz*(half-.15)-dz*hw],
   [x0+nx*(half-.15)+dx*hw, z0+nz*(half-.15)+dz*hw],
   [x0+nx*(half+ramp_depth)+dx*hw, z0+nz*(half+ramp_depth)+dz*hw],
   [x0+nx*(half+ramp_depth)-dx*hw, z0+nz*(half+ramp_depth)-dz*hw],
  ]
  part=shape.intersection(Polygon(box_pts)).buffer(0)
  for q in (list(part.geoms) if hasattr(part,'geoms') else [part]):
   if q.geom_type!='Polygon' or q.area<1.2:continue
   ramp_cuts.append(q)
   curbRamps.append(dict(
    id=f"{cw['id']}-{'r' if side>0 else 'l'}",
    origin=[round(rx,5),round(rz,5)],
    dir=[round(nx,6),round(nz,6)],
    depth=ramp_depth,
    ring=[[round(x,7),round(z,7)] for x,z in list(q.exterior.coords)[:-1]],
    triangles=[[[round(x,7),round(z,7)] for x,z in list(t.exterior.coords)[:-1]] for t in constrained_delaunay_triangles(q).geoms if t.area>1e-7],
   ))
if ramp_cuts:
 shape=shape.difference(unary_union(ramp_cuts)).buffer(0)
regions=[p for p in (list(shape.geoms) if hasattr(shape,'geoms') else [shape]) if p.area>=.002]
shape=unary_union(regions)
# Optional local rebuild (scripts/rebuild_window.py): keep the committed walkway outside REBUILD_WINDOW.
from rebuild_window import window,merge,inside,regions_shape
WIN=window()
if WIN is not None:
 OLD=json.loads((root/'data/sidewalk-plan.js').read_text().split('=',1)[1].rstrip(';\n'))
 shape=merge(shape,regions_shape(OLD['regions']),WIN)
 regions=[p for p in (list(shape.geoms) if hasattr(shape,'geoms') else [shape]) if p.geom_type=='Polygon' and p.area>=.002]
 shape=unary_union(regions)
 curbRamps=[r for r in curbRamps if inside(r['ring'],WIN)]+[r for r in OLD.get('curbRamps',[]) if not inside(r['ring'],WIN)]
 curbCuts=[r for r in curbCuts if inside(r['ring'],WIN)]+[r for r in OLD.get('curbCuts',[]) if not inside(r['ring'],WIN)]
step=1.25;triangles=[];rings=[]
def coords(r):return [[round(x,7),round(z,7)] for x,z in list(r.coords)[:-1]]
for p in regions:
 if p.area<.002:continue
 rings.append([coords(p.exterior)]+[coords(h) for h in p.interiors])
 w,n,e,s=p.bounds
 for row in range(math.floor(n/step),math.ceil(s/step)):
  for col in range(math.floor(w/step),math.ceil(e/step)):
   w0,n0=col*step,row*step;e0,s0=w0+step,n0+step
   for grid in [Polygon([[w0,n0],[e0,n0],[w0,s0]]),Polygon([[e0,s0],[w0,s0],[e0,n0]])]:
    part=p.intersection(grid)
    if part.is_empty:continue
    for t in constrained_delaunay_triangles(part).geoms:
     if t.area>1e-7:triangles.append(coords(t.exterior))
footprints=[coords(t.exterior) for t in constrained_delaunay_triangles(shape).geoms if t.area>1e-7]
# Unioned, non-overlapping roadside planting strips (S02-S04, S12 south, S13) for fast rendering and ground cutouts.
rp_js="""import fs from 'node:fs';import{createRoadNetwork}from'./roads.js';import{sidewalkSections}from'./site-physics.js';const c=JSON.parse(fs.readFileSync('data/campus.json')),n=createRoadNetwork(c.roads,()=>0,JSON.parse(fs.readFileSync('data/road-tags.json')),{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets});process.stdout.write(JSON.stringify(sidewalkSections(c,n,'roadside-planter').map(s=>s.points)));"""
rp_polys=json.loads(subprocess.check_output(['node','--input-type=module','-e',rp_js],cwd=root))
rp_shape=unary_union([set_precision(g,.001) for p in rp_polys for g in [Polygon(p).buffer(0)] if g.area>1e-7]).buffer(0)
rp_exclude=[motor_shape(fillets=True),shape]+[Polygon(r['ring']) for r in curbRamps]+[Polygon(r['ring']) for r in curbCuts]
if c.get('courtParking',{}).get('entrance'):rp_exclude.append(Polygon(c['courtParking']['entrance']['ring']))
if lib_path.exists():
 lib_outline=json.loads(lib_path.read_text()).get('site',{}).get('groundOutline')
 if lib_outline:rp_exclude.append(Polygon(lib_outline))
rp_shape=rp_shape.difference(unary_union(rp_exclude)).buffer(0).simplify(.0005,preserve_topology=True)
if WIN is not None:rp_shape=merge(rp_shape,unary_union([Polygon(t) for t in OLD.get('roadsidePlanters',[])]).buffer(0),WIN)
rp_parts=[p for p in (list(rp_shape.geoms) if hasattr(rp_shape,'geoms') else [rp_shape]) if p.geom_type=='Polygon' and p.area>=.05]
rp_shape=unary_union(rp_parts)
rp_tris=[coords(t.exterior) for t in constrained_delaunay_triangles(rp_shape).geoms if t.area>1e-5]
data=dict(step=step,regions=rings,triangles=triangles,footprints=footprints,area=round(shape.area,4),curbCuts=curbCuts,curbRamps=curbRamps,roadsidePlanters=rp_tris)
(root/'data/sidewalk-plan.js').write_text('// Generated by scripts/build-sidewalk-plan.py. Unioned, non-overlapping walkway surface.\nexport const sidewalkPlan='+json.dumps(data,separators=(',',':'))+';\n')
print('Built',len(rings),'walkway regions,',len(curbRamps),'curb ramps,',len(triangles),'triangles and',len(rp_tris),'roadside planter triangles;',round(shape.area,2),'m²')

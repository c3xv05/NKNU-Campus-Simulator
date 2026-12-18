"""Use the same convex road envelope that clips the walkways as the rendered asphalt."""
import json,subprocess,math
from pathlib import Path
from shapely.geometry import Polygon,box
from shapely.prepared import prep
from shapely.ops import unary_union
from shapely import constrained_delaunay_triangles,set_precision
root=Path(__file__).resolve().parents[1];c=json.loads((root/'data/campus.json').read_text())
js="""import fs from 'node:fs';import{createRoadNetwork}from'./roads.js';import{pavementIndex}from'./pavement.js';const c=JSON.parse(fs.readFileSync('data/campus.json')),n=createRoadNetwork(c.roads,()=>0,JSON.parse(fs.readFileSync('data/road-tags.json')),{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets}),entrance=new Set(c.roads.filter(r=>r.entrance).map(r=>r.osm));process.stdout.write(JSON.stringify(pavementIndex(n).all.filter(a=>!a.actual&&!entrance.has(a.osm)&&a.osm!=='entrance-apron').map(a=>a.points)));"""
polygons=json.loads(subprocess.check_output(['node','--input-type=module','-e',js],cwd=root));shape=unary_union([set_precision(Polygon(p).buffer(0),.001) for p in polygons if Polygon(p).area>1e-7]).buffer(0)
shape=shape.difference(Polygon(c['entranceApron']['ring'],c['entranceApron']['holes']))
for a in c['places']+c['buildings']:
 if a.get('height'):shape=shape.difference(Polygon(a['ring'],a.get('holes',[])).buffer(.015,join_style=2))
walk_text=(root/'data/sidewalk-plan.js').read_text();walk=json.loads(walk_text.split('=',1)[1].rstrip(';\n'));walk_shape=unary_union([Polygon(r[0],r[1:]) for r in walk['regions']]);original=shape
# Close only the narrow gaps beside a real kerb; the walkway remains unchanged.
apron=Polygon(c['entranceApron']['ring'],c['entranceApron']['holes']);kerb_source=shape.union(apron)
near_kerb=kerb_source.buffer(.4,quad_segs=16).intersection(walk_shape.boundary.buffer(.41,quad_segs=16)).difference(apron);# Only gaps between the kerb and the walkway (closing of both), never a lip sticking out past a walkway tip into
# the grass (user 2026-12-11: S21 corner stub, teardrop island east side).
both=kerb_source.union(walk_shape);near_kerb=near_kerb.intersection(both.buffer(.45,quad_segs=16).buffer(-.45,quad_segs=16));# S06 planter strip (facilities/s06-planter): grass between the asphalt edge and the set-back walkway, never kerb infill.
js_planter="""import fs from 'node:fs';import{createRoadNetwork}from'./roads.js';import{sidewalkSections}from'./site-physics.js';const c=JSON.parse(fs.readFileSync('data/campus.json')),n=createRoadNetwork(c.roads,()=>0,JSON.parse(fs.readFileSync('data/road-tags.json')),{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets});process.stdout.write(JSON.stringify(sidewalkSections(c,n,'planter').map(s=>s.points)));"""
planter_shape=unary_union([Polygon(p).buffer(0) for p in json.loads(subprocess.check_output(['node','--input-type=module','-e',js_planter],cwd=root)) if Polygon(p).area>1e-7]) if c.get('sidewalkRoadIds') else Polygon()
shape=shape.union(near_kerb).difference(walk_shape).difference(planter_shape).difference(Polygon(c['flowerbed']['ring']))
# data/sidewalk-gaps.js (user 2026-12-08): where a road side has no sidewalk/planter any more, nothing hides the 3-11 cm
# sawtooth of the per-segment pavement union. A smooth asphalt edge (0.14 m past the carriageway edge) covers it; the
# extra sliver becomes kerb infill like the strips above.
js_gap="""import fs from 'node:fs';import{createRoadNetwork}from'./roads.js';import{routeSections}from'./pavement.js';import{sidewalkGaps}from'./data/sidewalk-gaps.js';const c=JSON.parse(fs.readFileSync('data/campus.json')),n=createRoadNetwork(c.roads,()=>0,JSON.parse(fs.readFileSync('data/road-tags.json')),{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets});const out=[];for(const g of sidewalkGaps){const r=n.routes.find(x=>x.osm===g.road);if(!r)continue;const ns=routeSections(r);for(let i=1;i<ns.length;i++){const a=ns[i-1],b=ns[i],mid=(a.distance+b.distance)/2;if(mid<g.from||mid>g.to)continue;const at=(p,o)=>[p.x+p.nx*g.side*(p.width/2+o),p.z+p.nz*g.side*(p.width/2+o)];out.push([at(a,-.4),at(a,.14),at(b,.14),at(b,-.4)]);}}process.stdout.write(JSON.stringify(out));"""
gap_edges=unary_union([Polygon(p).buffer(0) for p in json.loads(subprocess.check_output(['node','--input-type=module','-e',js_gap],cwd=root)) if Polygon(p).area>1e-7])
if not gap_edges.is_empty:shape=shape.union(gap_edges.difference(walk_shape).difference(planter_shape)).buffer(0)
for a in c['places']+c['buildings']:
 if a.get('height'):shape=shape.difference(Polygon(a['ring'],a.get('holes',[])).buffer(.015,join_style=2))
# Ramp mouths replace only kerb infill; the original carriageways are preserved.
for a in c.get('campusTransitions',[]):
 for r in a['regions']:shape=shape.difference(Polygon(r[0],r[1:]))
# Optional local rebuild (scripts/rebuild_window.py): keep the committed asphalt outside REBUILD_WINDOW.
from rebuild_window import window,merge,inside,regions_shape
WIN=window();OLD=json.loads((root/'data/motor-pavement-plan.js').read_text().split('=',1)[1].rstrip(';\n')) if WIN is not None else None
if WIN is not None:shape=merge(shape,regions_shape(OLD['regions']),WIN)
infill=shape.difference(original).difference(planter_shape.buffer(.01));# millimetre rounding slivers beside the planter are not kerb infill
infill_triangles=[[[round(x,7),round(z,7)] for x,z in list(t.exterior.coords)[:-1]] for t in constrained_delaunay_triangles(infill).geoms if t.area>.0000001]
if WIN is not None:infill_triangles=[t for t in infill_triangles if inside(t,WIN)]+[t for t in OLD['infillTriangles'] if not inside(t,WIN)]
regions=list(shape.geoms) if hasattr(shape,'geoms') else [shape];step=1.25;points=[];indices=[];lookup={};rings=[]
def coords(r):return [[round(x,7),round(z,7)] for x,z in list(r.coords)[:-1]]
def vertex(p):
 k=tuple(p)
 if k not in lookup:lookup[k]=len(points);points.append(p)
 return lookup[k]
for p in regions:
 if p.area<.00000001:continue
 rings.append([coords(p.exterior)]+[coords(h) for h in p.interiors if Polygon(h).area>.000001]);w,n,e,s=p.bounds;prepared=prep(p);tile=20
 for row0 in range(math.floor(n/tile),math.ceil(s/tile)):
  for col0 in range(math.floor(w/tile),math.ceil(e/tile)):
   bounds=box(col0*tile,row0*tile,(col0+1)*tile,(row0+1)*tile)
   if not prepared.intersects(bounds):continue
   local=p.intersection(bounds);local_prepared=prep(local)
   for row in range(row0*16,(row0+1)*16):
    for col in range(col0*16,(col0+1)*16):
     x,z=col*step,row*step
     if not local_prepared.intersects(box(x,z,x+step,z+step)):continue
     for grid in [Polygon([[x,z],[x+step,z],[x,z+step]]),Polygon([[x+step,z+step],[x,z+step],[x+step,z]])]:
      part=local.intersection(grid)
      if part.is_empty:continue
      for t in constrained_delaunay_triangles(part).geoms:
       if t.area>1e-7:indices.extend(vertex(v) for v in coords(t.exterior))
data=dict(step=step,regions=rings,points=points,indices=indices,infillTriangles=infill_triangles,area=round(shape.area,4));(root/'data/motor-pavement-plan.js').write_text('// Generated shared asphalt boundary and grade-grid mesh.\nexport const motorPavementPlan='+json.dumps(data,separators=(',',':'))+';\n');print('Built',len(indices)//3,'shared asphalt triangles and',len(points),'unique points')

# Match the graded Yongxu terrain hole to the exact asphalt union, not the older envelope.
if c.get('yongxuAccess') and (WIN is None or WIN.intersects(box(-225,-96,-120,-25))):
 local=shape.intersection(box(-225,-96,-120,-25));c['yongxuAccess']['groundClipRing']=[[-225,-96],[-120,-96],[-120,-25],[-225,-25]]
 c['yongxuAccess']['groundFootprints']=[coords(t.exterior) for t in constrained_delaunay_triangles(local).geoms if t.area>1e-7]
 (root/'data/campus.json').write_text(json.dumps(c,ensure_ascii=False,separators=(',',':'))+'\n')

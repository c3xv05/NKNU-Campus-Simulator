"""Round the sidewalk wedge tip between S07 (382869349) south kerb and S22 (383447314) west kerb.

User 2026-12-12: the wedge left a 0.3 m wide, 4 m long sidewalk sliver between the S07 carriageway and
junction-fillet-17, so the kerb (and its white edge line) ran out to a sharp point, and where the fillet-17 kerb arc
met the S07 kerb there was a 0.3 m step. Both become asphalt (junction fillet `yongji-s22-wedge-tip`):
  * the sliver west of x=-247.4 is covered by one rectangle (its rotated bounding box + 0.12 m);
  * between A (on the fillet-17 arc) and B (on the S07 kerb) the kerb becomes a tangent-continuous cubic; the fill is
    a strip of fat convex quads from that curve 1.2 m out into the carriageway.
The pieces are convex and fat on purpose: site-physics clips the walkway with every fillet piece, and thin
Delaunay slivers left spikes and cracks along the new kerb. Run ONCE from the committed data, then rebuild locally:
  python scripts/round-s22-wedge-tip.py
  cd scripts && REBUILD_WINDOW=-252,-29.5,-242,-25 python build-sidewalk-plan.py && \\
  REBUILD_WINDOW=-252,-29.5,-242,-25 python build-motor-pavement-plan.py && cd .. && \\
  python scripts/build-yongji-corner-lines.py
A second run is a no-op (the rebuilt walkway no longer has the sliver to measure).
"""
import json,math,sys
from pathlib import Path
from shapely.geometry import Polygon,box
from shapely.ops import unary_union
root=Path(__file__).resolve().parents[1]
ID='yongji-s22-wedge-tip'
SLIVER_BOX=box(-250.8,-28.3,-247.4,-26.7)
A,DA=(-247.86,-26.66),(-.7,.71)    # kerb point and direction (running west/south) on the fillet-17 arc
B,DB=(-243.56,-28.84),(-.92,.30)   # kerb point and direction on the S07 kerb
STEPS,OUT=10,1.2
c=json.loads((root/'data/campus.json').read_text())
if any(f['id'].startswith(ID) for f in c['junctionFillets']):
    print('already applied');raise SystemExit
walk=json.loads((root/'data/sidewalk-plan.js').read_text().split('=',1)[1].strip().rstrip(';'))
P=unary_union([Polygon(r[0],r[1:]).buffer(0) for r in walk['regions']]).intersection(box(-256,-34,-236,-18))
pieces=[]
# The thin parts of the walkway inside SLIVER_BOX are the sliver; the corner of the wedge body is not.
cand=P.intersection(SLIVER_BOX);cand=cand.geoms if hasattr(cand,'geoms') else [cand]
def width(g):
    m=g.minimum_rotated_rectangle;xs=list(m.exterior.coords);return min(math.dist(xs[0],xs[1]),math.dist(xs[1],xs[2]))
strip=unary_union([g for g in cand if width(g)<.3 or g.area<.02])
rect=strip.convex_hull.minimum_rotated_rectangle.buffer(.1,join_style=2)
body=P.difference(strip)
pieces.append(rect)
L=math.dist(A,B)*.4;na=math.hypot(*DA);nb=math.hypot(*DB)
c0,c1=B,(B[0]+DB[0]/nb*L,B[1]+DB[1]/nb*L);c2,c3=(A[0]-DA[0]/na*L,A[1]-DA[1]/na*L),A
curve=[tuple((1-t)**3*c0[d]+3*(1-t)**2*t*c1[d]+3*(1-t)*t*t*c2[d]+t**3*c3[d] for d in (0,1)) for t in [i/STEPS for i in range(STEPS+1)]]
def normal(i):
    a,b=curve[max(0,i-1)],curve[min(STEPS,i+1)];dx,dz=b[0]-a[0],b[1]-a[1];l=math.hypot(dx,dz)
    return (-dz/l,dx/l)  # right of the B->A direction = out into the carriageway
outer=[(x+normal(i)[0]*OUT,z+normal(i)[1]*OUT) for i,(x,z) in enumerate(curve)]
for i in range(STEPS):
    q=Polygon([curve[i],curve[i+1],outer[i+1],outer[i]])
    assert q.is_valid and abs(q.convex_hull.area-q.area)<1e-6,i
    pieces.append(q)
fill=unary_union(pieces)
taken=fill.intersection(P).area
assert .5<taken<3,taken
extra=rect.intersection(body).difference(unary_union(pieces[1:])).area
assert extra<.01,extra  # the rectangle takes no walkway beyond the faired kerb
r=lambda g:[[round(x,4),round(z,4)] for x,z in g.exterior.coords[:-1]]
# every consumer treats `triangles` as triangles (centroids, barycentric heights), so fan-split each convex piece
tris=[[q[0],q[i],q[i+1]] for q in map(r,pieces) for i in range(1,len(q)-1)]
c['junctionFillets'].append({'id':ID,'ring':r(fill),'triangles':tris})
(root/'data/campus.json').write_text(json.dumps(c,ensure_ascii=False,separators=(',',':'))+'\n')
print('walkway turned to asphalt %.2f m²; %d convex pieces, %d triangles'%(taken,len(pieces),len(tris)))

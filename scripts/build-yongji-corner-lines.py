"""Kerb-following white edge lines around the junction corners of 詠霽路 (S06 293423729 / S07 382869349).

User 2026-12-12: at the rounded junction corners the roadside white line stopped before the kerb arc instead of
following it. This writes the asphalt boundary offset 0.32 m inward (the same distance as the straight edge lines,
route half-width - 0.3 against the 0.02 m wider asphalt) inside a circle around each motor junction of the road.
road-renderer.js only paints the parts that no straight edge line already covers and that are not on a crosswalk,
so this file never doubles a line. Small closed islands (the teardrop island) get no edge line.
Rerun after the motor pavement plan changes:  python scripts/build-yongji-corner-lines.py
"""
import json,math,subprocess
from pathlib import Path
from shapely.geometry import Polygon,Point,LineString,MultiLineString
from shapely.ops import unary_union
root=Path(__file__).resolve().parents[1]
OFFSET=.32;ISLAND_MAX=400;MARGIN=4.0;FAIR=.8  # FAIR: slivers/notches narrower than 2*FAIR are not traced
ROADS=[293423729,382869349]
# The S07/S20/S22 complex beside 歸燕 (user 2026-12-12: "the most complex junction is not drawn well"): three
# junctions, the teardrop island and the S07 10.5->7 m taper with fillet flares up to 7.5 m from the centre line.
# One zone covers it all, so the kerb-following line replaces every straight edge there.
EXTRA_ZONES=[(-259.0,-25.0,19.5)]
plan=json.loads((root/'data/motor-pavement-plan.js').read_text().split('=',1)[1].strip().rstrip(';'))
M=unary_union([Polygon(r[0],r[1:]).buffer(0) for r in plan['regions']])
js="""import fs from 'node:fs';import{createRoadNetwork}from'./roads.js';import{createTerrain}from'./terrain.js';
const read=p=>JSON.parse(fs.readFileSync(p)),c=read('data/campus.json'),t=createTerrain(read('data/elevation.json'),[...c.places,...c.buildings,...c.water,...c.courts],{levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection});
const n=createRoadNetwork(c.roads,t.rawHeight,read('data/road-tags.json'),{apron:c.entranceApron,pavedAreas:c.pavedAreas,junctionFillets:c.junctionFillets,sharedGradeGrid:true});
const ids=%s,lines=c.roads.filter(r=>ids.includes(r.osm)).flatMap(r=>r.line);
console.log(JSON.stringify({junctions:n.junctions.filter(j=>j.motor&&Math.min(...lines.map(p=>Math.hypot(p[0]-j.x,p[1]-j.z)))<2).map(j=>[j.x,j.z,j.width]),turn:c.s05S06Turn?[...c.s05S06Turn.junction,c.s05S06Turn.radius]:null}));"""%json.dumps(ROADS)
info=json.loads(subprocess.check_output(['node','--input-type=module','-e',js],cwd=root))
circles=[]
for x,z,w in info['junctions']:
    r=w*.65+.5+MARGIN
    t=info['turn']
    if t and math.hypot(t[0]-x,t[1]-z)<1:r=max(r,t[2]+4+MARGIN)  # nearJunction's S05/S06 turn zone
    circles.append((round(x,3),round(z,3),round(r,2)))
onroad=M.buffer(-.12,quad_segs=16)
circles+=EXTRA_ZONES
zone=unary_union([Point(x,z).buffer(r,quad_segs=32) for x,z,r in circles])
inner=M.buffer(-OFFSET,quad_segs=16).buffer(-FAIR,quad_segs=16).buffer(FAIR,quad_segs=16).buffer(FAIR,quad_segs=16).buffer(-FAIR,quad_segs=16)
geoms=inner.geoms if hasattr(inner,'geoms') else [inner]
rings=[]
for g in geoms:
    rings.append(g.exterior)
    rings+=[h for h in g.interiors if Polygon(h).area>ISLAND_MAX]
out=[]
for ring in rings:
    part=LineString(ring.coords).intersection(zone)
    for seg in (part.geoms if hasattr(part,'geoms') else [part]):
        if seg.is_empty or seg.length<.5 or seg.geom_type!='LineString':continue
        seg=seg.simplify(.01)
        n=max(1,math.ceil(seg.length/.5))
        pts=[seg.interpolate(i/n,normalized=True).coords[0] for i in range(n+1)]
        # Light Gaussian fairing (sigma ~0.6 m) hides the few-cm kerb jitter of the asphalt union; ends stay put.
        w=[math.exp(-k*k/(2*1.2**2)) for k in range(-3,4)]
        sm=[pts[0]]+[tuple(sum(w[k+3]*pts[min(len(pts)-1,max(0,i+k))][d] for k in range(-3,4))/sum(w) for d in (0,1)) for i in range(1,len(pts)-1)]+[pts[-1]]
        # Filling a sidewalk notch must not carry the line across the sidewalk tip: keep it on the asphalt.
        kept=LineString(sm).intersection(onroad)
        pieces=[list(k.coords) for k in (kept.geoms if hasattr(kept,'geoms') else [kept]) if k.geom_type=='LineString' and k.length>.05]
        # A short gap along a straight run (a fillet seam notch in the kerb) is bridged; the turn round a sidewalk
        # tip is not (the line would cross the sidewalk).
        head=lambda a,b:math.atan2(b[1]-a[1],b[0]-a[0])
        merged=[]
        for q in pieces:
            if merged:
                prev=merged[-1];gap=math.dist(prev[-1],q[0])
                if len(prev)>1 and len(q)>1 and gap<.8:
                    t=abs((head(prev[-2],prev[-1])-head(q[0],q[1])+math.pi)%(2*math.pi)-math.pi)
                    if t<math.radians(35):prev.extend(q);continue
            merged.append(q)
        for k in merged:
            if LineString(k).length>=.5:out.append([[round(c,3) for c in q] for q in k])
# Islands: the teardrop island is an interior ring of the asphalt smaller than ISLAND_MAX; it is skipped above.
data={'source':'scripts/build-yongji-corner-lines.py','roads':ROADS,'offset':OFFSET,'junctions':circles,'lines':out}
(root/'data/junction-edge-lines.js').write_text('// Generated by scripts/build-yongji-corner-lines.py. Kerb-following edge-line candidates at 詠霽路 junction corners.\nexport const junctionEdgeLines='+json.dumps(data,separators=(',',':'))+';\n')
print('junctions',circles,'lines',len(out),'length %.1f m'%sum(LineString(l).length for l in out))

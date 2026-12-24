"""Zhili driveway / entrance curb-cut shapes (world coordinates) derived from facilities/zhili-curbcuts/layout.json."""
import json,math
from shapely.geometry import Polygon
def load(root):
    lay=json.loads((root/'facilities/zhili-curbcuts/layout.json').read_text())
    t=json.loads((root/'buildings/zhili/building.json').read_text())['geometry']['drawingFootprint']['transform']
    return lay,t
def world(t,pts):return [(t['a']*x-t['b']*y+t['tx'],t['b']*x+t['a']*y+t['tz']) for x,y in pts]
def flare_polygon(t,x0,x1,y0,y1,RL,RR,yf,step=.2):
    """Pad from y0 to y1 between x0..x1; straight until yf, then a quarter-circle curb return (radius RL west / RR east)
    that reaches horizontal after R metres (shape read from the 1F drawing: straight curb lines, then R~2.8-3.5 arcs)."""
    def f(d,R):
        d=min(max(d-(yf-y0),0),R);return R-math.sqrt(R*R-(R-d)**2) if d>0 else 0.0
    ys=sorted({y0+k*step for k in range(int((y1-y0)/step)+1)}|{y1,yf})
    # quarter circle tangent to the straight curb line at yf: x offset = R - sqrt(R^2-(y-yf)^2)
    def off(y,R):
        d=min(max(y-yf,0),R);return R-math.sqrt(R*R-d*d)
    left=[(x0-off(y,RL),y) for y in ys];right=[(x1+off(y,RR),y) for y in ys]
    return Polygon(world(t,left+right[::-1])).buffer(0)
def shapes(root):
    lay,t=load(root);end=lay['padEndY'];out={'pads':{},'ramps':{},'walls':{},'open':None}
    for k in('driveway','entrance'):
        d=lay[k];px=d.get('padX',d['x']);out['pads'][k]=flare_polygon(t,px[0],px[1],d['padStartY'],end,d['flareRL'],d['flareRR'],d['flareStartY'])
    d=lay['driveway'];(x0,x1),(r0,r1)=d['x'],d['rampY']
    out['ramps']['driveway']=Polygon(world(t,[[x0,r0],[x1,r0],[x1,r1],[x0,r1]]))
    a=lay['adaRamp'];(ax0,ax1),(ay0,ay1)=a['x'],a['y']
    out['ramps']['ada']=Polygon(world(t,[[ax0,ay0],[ax1,ay0],[ax1,ay1],[ax0,ay1]]))
    out['open']=Polygon(world(t,[[x0,d['openY'][0]],[x1,d['openY'][0]],[x1,d['openY'][1]],[x0,d['openY'][1]]]))
    out['walls']['driveway']=[Polygon(world(t,[[a,r0],[b,r0],[b,r1],[a,r1]])) for a,b in d['wallX']]
    return out,lay,t


def plaza_items(t):
    """Upper-plaza planters (花圃), benches (椅子) and the B1 skylight from the Zhili 2F drawing (drawing metres -> world rings)."""
    from shapely.geometry import LineString,box
    from shapely.ops import unary_union
    WALL,BED,BENCH=.12,.5,.45
    def frame(x0,x1,y_bar,y_end,top_bench):
        sign=1 if y_end>y_bar else -1
        def path(inset):
            return LineString([(x0+inset,y_end),(x0+inset,y_bar+sign*inset),(x1-inset,y_bar+sign*inset),(x1-inset,y_end)])
        w=WALL+BED+WALL  # outer line (L1) to inner line (L4): planter wall, bed, planter wall
        planter=path(w/2).buffer(w/2,cap_style='flat',join_style='mitre')
        bench=path(w+BENCH/2).buffer(BENCH/2,cap_style='flat',join_style='mitre')
        extra=box(x0,y_bar-BENCH,x1,y_bar) if top_bench else None
        return planter,[b for b in (bench,extra) if b is not None]
    planters=[];benches=[]
    for x0,x1,y_bar,y_end,tb in [(5.89,16.67,40.17,42.66,True),(5.89,16.67,46.85,44.66,False),(5.89,16.67,49.31,51.4,True),(5.89,16.67,55.63,53.41,False)]:
        p,b=frame(x0,x1,y_bar,y_end,tb);planters.append(p);benches+=b
    # Right-column 2F plaza planters & benches (user 2026-11-28, 7A, from floor-2F.pdf):
    w=WALL+BED+WALL
    def poly_strip(pts,width=w):
        return LineString(pts).buffer(width/2,cap_style='flat',join_style='mitre')
    right_planters=[
        [(21.5,11.4),(32.2,11.4),(32.2,14.3),(27.4,14.3),(27.4,18.0)],
        [(22.2,14.6),(22.2,20.6),(26.6,20.6),(26.6,25.7),(32.6,25.7)],
        [(26.8,33.7),(26.8,30.8),(36.8,30.8)],
        [(38.8,30.8),(43.5,30.8),(43.5,39.6),(34.2,39.6)],
        [(26.8,35.8),(26.8,40.3),(31.6,40.3)],
        [(21.8,42.5),(21.8,40.7),(26.8,40.7)],
        [(21.8,44.5),(21.8,45.6),(31.6,45.6)],
    ]
    right_benches=[
        [(21.5,12.0),(31.6,12.0),(31.6,13.7),(26.8,13.7),(26.8,18.0)],
        [(21.6,14.6),(21.6,21.2),(26.0,21.2),(26.0,26.3),(32.6,26.3)],
        [(26.2,33.7),(26.2,30.2),(36.8,30.2)],
        [(38.8,30.2),(44.1,30.2)],
        [(26.2,35.8),(26.2,39.7),(31.6,39.7)],
        [(21.2,42.5),(21.2,40.1),(26.2,40.1)],
        [(21.8,45.0),(31.6,45.0)],
    ]
    for pts in right_planters: planters.append(poly_strip(pts,w))
    for pts in right_benches: benches.append(poly_strip(pts,BENCH))
    # Planter C (花台C, user 2026-12-04, from floor-2F.pdf): C-shaped planter ring opening north (y17.3–19.3),
    # inner/outer tiled benches, and central tree planter box around C.
    planters.append(poly_strip([(16.32,17.30),(16.32,15.48),(8.68,15.48),(8.68,21.08),(16.32,21.08),(16.32,19.30)],w))
    # The tree pit C inside this planter is drawn by facilities/plaza-upper (2026-12-24).
    benches.append(poly_strip([(15.72,17.30),(15.72,16.08),(9.28,16.08),(9.28,20.48),(15.72,20.48),(15.72,19.30)],BENCH))
    benches.append(poly_strip([(8.31,21.68),(16.92,21.68),(16.92,19.30)],BENCH))
    benches.append(poly_strip([(16.92,15.11),(16.92,17.30)],BENCH))
    def ring(poly):
        return [[round(x,7),round(z,7)] for x,z in world(t,list(poly.exterior.coords)[:-1])]
    items=[{'kind':'planter','ring':ring(p)} for p in planters]+[{'kind':'bench','ring':ring(b)} for b in benches]
    def make_sky(sk,cols,rows):
        return {'outer':ring(box(sk[0],sk[1],sk[2],sk[3])),'inner':ring(box(sk[0]+.2,sk[1]+.15,sk[2]-.2,sk[3]-.15)),
                'cells':[ring(box(sk[0]+.25+i*(sk[2]-sk[0]-.5)/cols,sk[1]+.2+j*(sk[3]-sk[1]-.4)/rows,sk[0]+.25+(i+1)*(sk[2]-sk[0]-.5)/cols,sk[1]+.2+(j+1)*(sk[3]-sk[1]-.4)/rows)) for j in range(rows) for i in range(cols)]}
    skies=[make_sky([34.06,41.3,43.4,45.16],8,3),make_sky([29.2,15.4,32.0,24.7],2,7)]
    pillars=[ring(box(16.42,65.8,17.3,66.7))]
    return items,skies[0],pillars,skies

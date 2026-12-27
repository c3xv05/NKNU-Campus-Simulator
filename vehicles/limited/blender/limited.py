# Developer-limited cars (vehicles/limited-cars.js) rebuilt in Blender on the shared vehicles/blender/carbuild.py.
# Known only by their in-game names; no badges or lettering.  大牛 has its own script, 超級卡車 is super_truck.py, RMP4 is rmp4.py.
# Run:  python -I limited.py -- <out_dir> <model id> [glb,front,side,rear,top,low] [samples]
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'blender'))
from carbuild import *

A = sys.argv[sys.argv.index('--') + 1:]
OUT, ID = A[0], A[1]; SHOTS = A[2].split(',') if len(A) > 2 else ['front']; SAMPLES = int(A[3]) if len(A) > 3 else 12
os.makedirs(OUT, exist_ok=True)

# body rows: x (of half length), half width factor, then heights: sill, waist, shoulder, fender crown, hood, centre
# cab rows:  x, half width at the base, base z, half width at the roof, roof z
# face: outlines (y, z) seen from the front / rear, for a half width of .95
sq = lambda y, z, w, h: [(y - w, z - h), (y + w, z - h), (y + w, z + h), (y - w, z + h)]
arcp = lambda y, z, r0, r1, a0, a1, n=8: [(y + r1 * math.cos(math.radians(a0 + (a1 - a0) * i / n)), z + r1 * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)] + \
    [(y + r0 * math.cos(math.radians(a1 + (a0 - a1) * i / n)), z + r0 * math.sin(math.radians(a1 + (a0 - a1) * i / n))) for i in range(n + 1)]
ring4 = lambda y, z, r0, r1, m='tail': [dict(q=arcp(y, z, r0, r1, a + 1, a + 89), m=m) for a in (0, 90, 180, 270)]

def rng(c, s, a=.80, b=1.25): return sorted((s * c.HW * a, s * c.HW * b))
def side_piece(c, q, m, off=.003, a=.80):
    for s in (1, -1): c.parts.append(inlay(c.body, q, 'y', *rng(c, s, a), m, 'side', (0, s * off, 0)))
def side_cut(c, q, a=.86):
    for s in (1, -1): boolean(c.body, prism(q, 'y', *rng(c, s, a, 1.3), c.TRIM))
def roof_panel(c, x0, x1, m, edge=.05):
    q = [(x0, -c.topw(x0) + edge), (x0, c.topw(x0) - edge), ((x0 + x1) / 2, c.topw((x0 + x1) / 2) - edge + .004), (x1, c.topw(x1) - edge), (x1, -c.topw(x1) + edge), ((x0 + x1) / 2, -c.topw((x0 + x1) / 2) + edge - .004)]
    c.parts.append(inlay(c.cab, q, 'z', c.M['H'] - .22, 2., m, 'roof', (0, 0, .002)))
def hood_cut(c, q, depth=.05):
    for s in (1, -1):
        p = [(x, s * y) for x, y in q][::s]; z = c.at(sum(x for x, _ in q) / len(q), 6)
        boolean(c.body, prism(p, 'z', z - depth, 1.4, c.TRIM))
def tube(c, pts, r, m, n=8):
    for a, b in zip(pts, pts[1:]): c.parts.append(beam(a, b, r * 2, r * 2, m, bw=r * .55))

def benben(c):          # long hood, fender gill with two bright fins
    WF = c.WF; g = [(WF - .43, .58), (WF - .47, .76), (WF - .80, .74), (WF - .86, .62)]
    side_cut(c, g, .93)
    for z in (.645, .70):
        for s in (1, -1): c.parts.append(beam((WF - .44, s * c.HW * .972, z), (WF - .83, s * c.HW * .972, z + .012), .030, .014, c.BRIGHT, bw=.003))
    hood_cut(c, [(1.02, .20), (.78, .24), (.76, .36), (1.00, .33)])
    for s in (1, -1): c.groove(c.body, [(c.HL * .90, s * .17), (.75, s * .30)], 'z', c.at(1., 6) - .06, 2.)
def baobao(c):          # carbon roof, gills, skirt
    roof_panel(c, .06, -.98, c.CARBON); side_cut(c, [(c.WF - .47, .42), (c.WF - .49, .70), (c.WF - .56, .72), (c.WF - .55, .42)], .92)
    for s in (1, -1):
        c.groove(c.body, [(c.HL * .88, s * .28), (.80, s * .46)], 'z', c.at(1.2, 6) - .06, 2.)
        for dx in (0, .055): c.parts.append(beam((c.WF - .50 - dx * .3, s * c.HW * .97, .46 + dx * 2), (c.WF - .55, s * c.HW * .97, .50 + dx * 2), .012, .012, c.BRIGHT, bw=.002))
    x = -c.HL * .93; z = c.at(x, 7); c.parts.append(plate([(x + .12, z + .006), (x - .06, z + .042), (x - .10, z + .036), (x - .06, z - .01)], 'y', -.74 * c.HW, .74 * c.HW, c.CARBON, .006, 'lip'))
def weimeng(c):         # C line, engine spine, two polished air ducts behind the roof
    cx, cz, r = -.30, .60, .40
    side_piece(c, arcp(cx + .02, cz - .01, r - .045, r - .020, -88, 88, 16), c.BRIGHT, .007)
    side_cut(c, [(-.42, .36), (-.24, .44), (-.20, .62), (-.30, .74), (-.52, .76), (-.58, .52)], .90)
    for s in (1, -1):
        for y in (.50, .70):        # round lamps as real rings standing in the dark tail panel
            x = -c.HL + .020 + .16 * (y / c.HW) ** 2.4; e = lambda q, a, b, m: c.parts.append(prism([(s * v, z) for v, z in q][::s], 'x', a, b, m, 'round'))
            e(disc(y, .635, .086, n=24), x, x + .10, c.LENS)
            for a in (0, 180): e(arcp(y, .635, .048, .074, a, a + 180, 10), x - .010, x + .02, c.TAIL)
            e(disc(y, .635, .026, n=14), x - .008, x + .02, c.TAIL)
        for dz in (.46, .54, .62, .70): c.parts.append(beam((-.30, s * c.HW * .93, dz), (-.54, s * c.HW * .925, dz + .01), .03, .010, c.TRIM, bw=.002))
        x = [-.42, -.62, -.90, -1.18]; tops = [c.roof(v) for v in x]
        y = s * .25
        bm = bmesh.new(); rings = []
        for v, h, w in zip(x, tops, (.085, .095, .085, .05)): rings.append([bm.verts.new((v, y + w * math.cos(a * math.pi / 8), h + .012 + w * .72 * math.sin(a * math.pi / 8))) for a in range(16)])
        for a, b in zip(rings, rings[1:]):
            for i in range(16): bm.faces.new((a[i], a[(i + 1) % 16], b[(i + 1) % 16], b[i]))
        bm.faces.new(rings[0]); bm.faces.new(rings[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        duct = shade(to_obj('duct', bm, [c.BRIGHT]), 40); boolean(duct, prism(disc(y, tops[0] + .012, .070, .048, 16), 'x', -.50, -.30, c.DARK), check=False); c.parts.append(duct)
    for i in range(7):
        a = -.66 - i * .115; c.parts.append(beam((a, -.13, c.roof(a) + .020), (a, .13, c.roof(a) + .020), .05, .020, c.TRIM, bw=.004))
    o = plate(sq(0, .345, .22, .062), 'x', -c.HL - .012, -c.HL + .12, c.BRIGHT, .010, 'outlet'); boolean(o, prism(sq(0, .345, .200, .044), 'x', -c.HL - .1, -c.HL + .09, c.DARK), check=False); c.parts.append(o)
    x = -c.HL * .90; z = c.at(x, 7); c.parts.append(plate([(x + .16, z + .006), (x - .06, z + .050), (x - .12, z + .046), (x - .08, z + .010)], 'y', -.70 * c.HW, .70 * c.HW, c.BLACK, .006, 'tailwing'))
def oldmac(c):          # hollow door channel, blade skirt, active tail wing
    side_cut(c, [(.62, .50), (.30, .60), (-.40, .72), (-.62, .70), (-.66, .44), (-.40, .36), (.20, .34)], .885)
    for s in (1, -1):
        c.parts.append(inlay_door(c, s, [(.55, .54), (.28, .635), (-.34, .66), (-.42, .50), (.16, .42)]))
    x = -c.HL * .88; z = c.at(x, 7) + .055
    c.parts.append(plate([(x + .17, z - .025), (x + .05, z + .008), (x - .15, z + .030), (x - .16, z + .018), (x + .04, z - .020)], 'y', -.84 * c.HW, .84 * c.HW, c.PAINT, .006, 'wing'))
    for s in (1, -1): c.parts.append(plate([(x + .05, z - .12), (x + .03, z), (x - .06, z), (x - .04, z - .12)], 'y', *sorted((s * .40, s * .425)), c.TRIM, .003, 'strut'))
def inlay_door(c, s, q):   # raised inner skin standing in the channel
    return plate(q, 'y', *sorted((s * c.HW * .872, s * c.HW * .905)), c.PAINT, .014, 'doorskin')
def baojie(c):          # hood nostrils, deck slats, swan-neck wing
    hood_cut(c, [(1.86, .10), (1.60, .12), (1.56, .32), (1.80, .30)], .06)
    for s in (1, -1):
        for i in range(2): c.parts.append(beam((1.78 - i * .09, s * .13, c.at(1.72, 6) - .020), (1.76 - i * .09, s * .30, c.at(1.72, 6) - .022), .035, .008, c.TRIM, bw=.002))
        c.parts.append(plate([(-1.72, .84), (-1.83, 1.10), (-1.92, 1.225), (-2.06, 1.245), (-2.06, 1.215), (-1.96, 1.19), (-1.90, 1.09), (-1.86, .84)], 'y', *sorted((s * .36, s * .378)), c.TRIM, .004, 'swan'))
    z = 1.19; x = -2.08
    c.parts.append(plate([(x + .17, z - .012), (x + .06, z + .014), (x - .16, z + .034), (x - .17, z + .022), (x + .05, z - .016)], 'y', -.86 * c.HW, .86 * c.HW, c.CARBON, .004, 'wing'))
    for s in (1, -1): c.parts.append(plate([(x + .19, z - .10), (x + .19, z + .03), (x - .20, z + .075), (x - .20, z - .10)], 'y', *sorted((s * .86 * c.HW, s * .873 * c.HW)), c.CARBON, .003, 'endplate'))
    for i in range(6):
        a = -1.50 - i * .070; h = max(c.roof(a), c.at(a, 7)); c.parts.append(beam((a, -.36 + i * .012, h + .012), (a, .36 - i * .012, h + .012), .040, .012, c.TRIM, bw=.002))
def majin(c):           # carbon roof, S-duct vent, big side scoop, floating nose blade
    roof_panel(c, .05, -.62, c.CARBON)
    q = [(1.62, -.30), (1.62, .30), (1.36, .22), (1.36, -.22)]; boolean(c.body, prism(q, 'z', c.at(1.5, 7) - .07, 1.4, c.TRIM))
    c.parts.append(plate([(1.64, c.at(1.62, 7) - .035), (1.50, c.at(1.5, 7) - .012), (1.38, c.at(1.38, 7) - .004), (1.38, c.at(1.38, 7) - .022), (1.52, c.at(1.5, 7) - .034)], 'y', -.19, .19, c.PAINT, .004, 'ductlip'))
    side_cut(c, [(.42, .42), (-.10, .60), (-.48, .74), (-.66, .72), (-.70, .40), (-.40, .30), (.10, .32)], .875)
    for s in (1, -1): c.parts.append(plate([(.36, .435), (-.12, .575), (-.50, .64), (-.52, .60), (-.10, .52)], 'y', *sorted((s * c.HW * .88, s * c.HW * .945)), c.PAINT, .008, 'blade'))
    c.parts.append(plate([(c.HL + .035, -.10), (c.HL + .035, .10), (c.HL - .02, .27), (c.HL - .20, .34), (c.HL - .20, -.34), (c.HL - .02, -.27)], 'z', .250, .278, c.PAINT, .010, 'noseblade'))
    for s in (1, -1): c.parts.append(plate([(c.HL - .02, .205), (c.HL - .06, .222), (c.HL - .26, .222), (c.HL - .26, .206)], 'y', *sorted((s * .12, s * .60)), c.CARBON, .003, 'canard'))

quad = [(.47, .285, .046), (.60, .285, .046), (-.47, .285, .046), (-.60, .285, .046)]
MODELS = {
 'benben-gt': (benben, dict(L=4.55, W=1.94, H=1.29, wx=(.58, -.60), R=.35, ww=.265, wwr=.30, wheel='ymesh', paint='c5cbd2', rim='b9bfc6', caliper='d92626',
    body=[(1.0, .78, .20, .42, .58, .62, .64, .65), (.955, .90, .14, .48, .66, .71, .73, .735), (.82, .975, .13, .53, .76, .81, .80, .80), (.58, 1.0, .13, .58, .84, .885, .86, .855), (.36, .98, .13, .59, .84, .885, .89, .89),
          (.08, .965, .13, .60, .85, .89, .90, .90), (-.25, .975, .13, .62, .87, .905, .90, .90), (-.60, 1.0, .14, .66, .90, .93, .92, .92), (-.84, .975, .18, .66, .88, .905, .90, .90), (-.955, .91, .27, .64, .84, .865, .87, .875), (-1.0, .84, .35, .62, .79, .815, .825, .83)],
    cab=[(.20, .77, .86, .66, .88), (.06, .80, .87, .62, 1.08), (-.10, .81, .88, .595, 1.235), (-.28, .81, .89, .58, 1.29), (-.48, .79, .90, .55, 1.235), (-.70, .72, .91, .50, 1.07), (-.90, .62, .90, .45, .92)],
    ws=(.165, -.085), rw=(-.42, -.82), side=(.06, -.40, None, -.58), duck=True, trunk=True,
    face=dict(open=[dict(q=[(-.34, .215), (-.45, .36), (-.40, .585), (.40, .585), (.45, .36), (.34, .215)], mid=1, slat='v', step=.060, bar='bright', frame='bright', fw=.022, sink=.004),
                    dict(q=[(.54, .18), (.51, .30), (.78, .36), (.85, .22)])],
      lens=[dict(q=[(.55, .605), (.73, .59), (.89, .67), (.92, .775), (.80, .765), (.61, .70)])],
      led=[dict(q=[(.605, .685), (.80, .748), (.905, .757), (.91, .772), (.80, .764), (.60, .70)]), dict(q=[(.65, .622), (.72, .615), (.735, .665), (.675, .66)]), dict(q=[(.76, .632), (.825, .662), (.835, .705), (.775, .68)])],
      tlens=[dict(q=[(.40, .715), (.90, .695), (.93, .765), (.42, .765)])],
      tled=[dict(q=[(.43, .742), (.905, .735), (.915, .755), (.43, .757)]), dict(q=[(.43, .722), (.66, .713), (.66, .728), (.43, .733)]), dict(q=[(.70, .711), (.885, .704), (.89, .722), (.70, .727)], m='tail')], plate=.53, exhaust=quad))),
 'baobao-ma': (baobao, dict(L=4.79, W=1.89, H=1.39, wx=(.64, -.56), R=.35, ww=.27, wwr=.29, wheel='twin', paint='16529c', rim='c3c9d0', caliper='d92626', arrow=.20, trunk=True,
    body=[(1.0, .82, .22, .46, .70, .745, .76, .765), (.96, .93, .15, .50, .77, .82, .835, .84), (.84, .985, .13, .55, .83, .875, .88, .885), (.64, 1.0, .13, .59, .875, .92, .915, .92), (.40, .985, .13, .60, .885, .93, .94, .95), (.10, .975, .13, .61, .90, .94, .94, .94),
          (-.25, .98, .13, .63, .92, .955, .955, .955), (-.56, 1.0, .14, .66, .945, .975, .97, .97), (-.84, .975, .18, .66, .945, .98, .985, .985), (-.96, .92, .26, .64, .92, .96, .97, .97), (-1.0, .85, .34, .62, .86, .90, .915, .92)],
    cab=[(.42, .80, .90, .69, .92), (.28, .83, .91, .665, 1.12), (.08, .85, .92, .645, 1.325), (-.14, .85, .93, .635, 1.39), (-.38, .83, .94, .61, 1.345), (-.62, .78, .95, .565, 1.16), (-.82, .69, .95, .52, 1.0)],
    ws=(.385, .11), rw=(-.42, -.75), side=(.28, -.18, None, -.56),
    face=dict(open=[dict(q=[(.055, .235), (.030, .42), (.045, .690), (.235, .700), (.275, .60), (.235, .255)], step=.046, bar='bright', frame='lens', fw=.018, sink=.008),
                    dict(q=[(.42, .225), (.39, .34), (.74, .43), (.83, .36), (.80, .20)])],
      lens=[dict(q=[(.38, .665), (.80, .665), (.94, .73), (.95, .795), (.41, .745)])],
      led=[dict(q=[(.42, .722), (.92, .772), (.925, .786), (.42, .738)], m='led')] + [dict(q=q) for q in ([(.44, .675), (.61, .675), (.61, .688), (.456, .688), (.46, .712), (.444, .710)], [(.66, .678), (.83, .690), (.84, .704), (.678, .692), (.684, .722), (.666, .720)])],
      tlens=[dict(q=[(.40, .785), (.95, .775), (.965, .885), (.42, .865)])],
      tled=[dict(q=[(.43, .838), (.925, .852), (.93, .868), (.43, .852)]), dict(q=[(.885, .79), (.915, .79), (.928, .850), (.900, .848)]), dict(q=[(.44, .797), (.66, .793), (.665, .806), (.44, .810)]), dict(q=[(.70, .792), (.84, .790), (.845, .803), (.70, .805)], m='amber')], plate=.60, exhaust=quad, fins=(-.30, -.12, .12, .30)))),
 'weimeng-long': (weimeng, dict(L=4.46, W=2.00, H=1.20, wx=(.60, -.60), R=.36, ww=.285, wwr=.33, wheel='ymesh', paint='1b4b94', rim='c9d0d8', caliper='1b4b94', noantenna=True,
    twotone=[((-.62, 0, 0), (-1, 0, -.18))],
    body=[(1.0, .75, .17, .36, .48, .52, .555, .57), (.95, .885, .12, .42, .57, .615, .64, .65), (.82, .975, .115, .50, .70, .76, .72, .71), (.60, 1.0, .115, .57, .80, .86, .78, .77), (.42, .985, .115, .57, .80, .84, .80, .79), (.12, .96, .115, .58, .79, .825, .82, .815),
          (-.16, .965, .115, .62, .83, .86, .85, .845), (-.40, .99, .12, .67, .89, .915, .89, .88), (-.60, 1.0, .14, .70, .92, .945, .92, .915), (-.82, .975, .20, .69, .89, .915, .905, .90), (-.955, .91, .30, .66, .83, .855, .86, .86), (-1.0, .84, .38, .64, .78, .80, .81, .815)],
    cab=[(.44, .74, .77, .63, .79), (.26, .80, .79, .61, 1.01), (.08, .82, .81, .59, 1.16), (-.12, .82, .84, .57, 1.20), (-.36, .77, .88, .52, 1.14), (-.62, .67, .88, .46, 1.02), (-.84, .56, .86, .39, .90)],
    ws=(.395, .085), rw=None, side=(.30, -.17, None, None),
    face=dict(open=[dict(q=[(-.135, .20), (-.165, .30), (-.170, .40)] + [(.17 * math.cos(math.radians(a)), .40 + .155 * math.sin(math.radians(a))) for a in range(160, 19, -20)] + [(.170, .40), (.165, .30), (.135, .20)], mid=1, step=.030, frame='bright', fw=.026),
                    dict(q=[(.31, .175), (.28, .30), (.76, .36), (.86, .29), (.84, .17)])],
      lens=[dict(q=[(.50, .575), (.84, .61), (.93, .70), (.91, .75), (.55, .665)])],
      led=[dict(q=sq(y, z, .030, .024)) for y, z in ((.60, .628), (.685, .645), (.77, .665), (.855, .690))],
      topen=[dict(q=[(-.84, .50), (-.88, .74), (.88, .74), (.84, .50)], mid=1, step=.040, sink=.02, depth=.07)],
      exhaust=(), fins=(-.60, -.40, .40, .60)))),
 'old-mac': (oldmac, dict(L=4.54, W=1.93, H=1.20, wx=(.62, -.56), R=.35, ww=.27, wwr=.32, wheel='five', paint='ff6600', rim='2b2e34', caliper='ff6600', noantenna=True,
    body=[(1.0, .72, .16, .30, .40, .42, .42, .42), (.94, .88, .115, .37, .50, .54, .50, .49), (.82, .975, .11, .47, .64, .70, .575, .555), (.62, 1.0, .11, .55, .765, .83, .68, .65), (.44, .97, .11, .55, .75, .80, .73, .71), (.15, .935, .11, .55, .735, .775, .77, .765),
          (-.13, .94, .11, .59, .77, .805, .80, .79), (-.36, .98, .115, .66, .86, .89, .85, .84), (-.56, 1.0, .13, .70, .91, .935, .88, .865), (-.78, .98, .20, .70, .885, .905, .87, .86), (-.93, .93, .30, .68, .83, .85, .845, .84), (-1.0, .87, .40, .66, .78, .80, .805, .805)],
    cab=[(.50, .66, .69, .56, .71), (.30, .77, .73, .59, .985), (.08, .80, .75, .565, 1.155), (-.12, .79, .78, .53, 1.20), (-.36, .73, .82, .47, 1.125), (-.62, .61, .83, .41, 1.0), (-.84, .50, .81, .34, .87)],
    ws=(.45, .08), rw=(-.32, -.72), side=(.36, -.19, None, None),
    face=dict(open=[dict(q=[(-.52, .155), (-.46, .255), (.46, .255), (.52, .155)], mid=1), dict(q=[(.60, .165), (.55, .26), (.80, .35), (.90, .30), (.86, .19)])],
      lens=[dict(q=[(.46, .475), (.64, .44), (.88, .60), (.93, .72), (.82, .755), (.60, .64)])],
      led=[dict(q=[(.49, .505), (.62, .615), (.82, .728), (.905, .712), (.91, .727), (.82, .746), (.61, .636), (.475, .515)]), dict(q=[(.66, .53), (.74, .565), (.745, .605), (.665, .572)])],
      topen=[dict(q=[(-.78, .43), (-.86, .68), (.86, .68), (.78, .43)], mid=1, step=.034, sink=.02, depth=.08)],
      tlens=[dict(q=[(.28, .690), (.79, .684), (.915, .612), (.95, .618), (.95, .715), (.80, .742), (.28, .732)])],
      tled=[dict(q=[(.30, .705), (.80, .715), (.935, .690), (.935, .705), (.80, .731), (.30, .719)]), dict(q=[(.80, .690), (.92, .625), (.925, .64), (.80, .704)])],
      exhaust=[(.12, .56, .062), (-.12, .56, .062)], fins=(-.62, -.40, -.18, .18, .40, .62)))),
 'bao-jie': (baojie, dict(L=4.57, W=1.85, H=1.28, wx=(.64, -.48), R=.34, ww=.265, wwr=.32, wheel='star', paint='eeefe9', rim='26292e', caliper='e5b80b', noantenna=True,
    body=[(1.0, .77, .18, .35, .48, .52, .51, .51), (.95, .89, .13, .42, .585, .64, .60, .59), (.83, .98, .12, .50, .73, .80, .68, .665), (.64, 1.0, .12, .56, .81, .88, .75, .735), (.44, .975, .12, .57, .80, .845, .805, .795), (.12, .945, .12, .58, .80, .835, .83, .83),
          (-.18, .95, .12, .61, .835, .87, .86, .86), (-.48, 1.0, .13, .68, .885, .91, .885, .88), (-.74, .985, .18, .68, .89, .92, .90, .90), (-.93, .92, .28, .65, .83, .86, .855, .855), (-1.0, .85, .36, .62, .77, .79, .79, .79)],
    cab=[(.46, .76, .78, .66, .80), (.30, .81, .80, .64, 1.05), (.12, .83, .81, .615, 1.235), (-.08, .83, .84, .60, 1.28), (-.34, .80, .88, .56, 1.22), (-.64, .71, .90, .50, 1.05), (-.92, .58, .86, .43, .875)],
    ws=(.42, .125), rw=(-.24, -.60), side=(.30, -.18, None, -.42),
    face=dict(open=[dict(q=[(-.44, .175), (-.40, .32), (.40, .32), (.44, .175)], mid=1), dict(q=[(.50, .175), (.47, .32), (.80, .36), (.86, .22)])],
      lens=[dict(q=disc(.70, .695, .130, .105, 24))],
      led=[dict(q=disc(.70 + dx, .695 + dz, .034, .026, 12)) for dx in (-.048, .048) for dz in (-.038, .038)] + [dict(q=arcp(.70, .695, .103, .118, a, a + 150, 10)) for a in ()],
      tlens=[dict(q=[(-.90, .700), (-.91, .755), (.91, .755), (.90, .700)], mid=1)], tled=[dict(q=[(-.89, .722), (-.892, .742), (.892, .742), (.89, .722)], mid=1)],
      topen=[dict(q=[(.62, .42), (.60, .56), (.80, .56), (.84, .44)], step=.03, depth=.07)],
      plate=.50, exhaust=[(.085, .285, .050), (-.085, .285, .050)], fins=(-.50, -.32, .32, .50)))),
 'ma-jin': (majin, dict(L=4.70, W=1.99, H=1.12, wx=(.60, -.54), R=.36, ww=.28, wwr=.33, wheel='star', paint='cc1122', rim='c4cad0', caliper='e5b80b', noantenna=True,
    body=[(1.0, .72, .15, .27, .36, .385, .39, .395), (.94, .885, .105, .35, .475, .515, .46, .45), (.82, .98, .10, .455, .63, .70, .555, .53), (.60, 1.0, .10, .54, .76, .82, .655, .63), (.42, .965, .10, .54, .73, .775, .70, .68), (.12, .93, .10, .54, .71, .745, .74, .735),
          (-.14, .935, .10, .58, .75, .785, .78, .77), (-.34, .985, .105, .66, .86, .89, .84, .825), (-.54, 1.0, .12, .70, .91, .935, .865, .85), (-.78, .98, .20, .69, .875, .895, .86, .85), (-.93, .93, .30, .67, .82, .84, .835, .83), (-1.0, .88, .38, .64, .775, .795, .80, .80)],
    cab=[(.48, .60, .655, .51, .675), (.28, .72, .70, .54, .925), (.07, .755, .72, .515, 1.08), (-.12, .75, .75, .485, 1.12), (-.36, .69, .79, .43, 1.06), (-.62, .58, .81, .37, .96), (-.84, .47, .80, .30, .855)],
    ws=(.43, .07), rw=(-.32, -.72), side=(.34, -.19, None, None),
    face=dict(open=[dict(q=[(-.62, .145), (-.56, .275), (.56, .275), (.62, .145)], mid=1, depth=.12), dict(q=[(.68, .155), (.63, .27), (.84, .33), (.90, .21)])],
      lens=[dict(q=[(.62, .47), (.74, .47), (.87, .70), (.86, .775), (.76, .76)])],
      led=[dict(q=[(.645, .485), (.668, .485), (.80, .752), (.775, .752)]), dict(q=[(.71, .50), (.745, .50), (.80, .60), (.765, .60)]), dict(q=[(.775, .62), (.81, .62), (.845, .695), (.81, .695)])],
      tlens=[dict(q=disc(.66, .675, .098, .098, 24))], tled=ring4(.66, .675, .055, .086) + [dict(q=sq(0, .47, .030, .040), mid=1, sink=-.004)],
      topen=[dict(q=[(.26, .40), (.24, .54), (.78, .54), (.76, .40)], step=.032, depth=.07)], exhaust=quad, fins=(-.34, -.14, .14, .34)))),
}
if __name__ == '__main__':
    hook, M = MODELS[ID]; M = dict(M, doors=2, sport=True, mid=ID in ('weimeng-long', 'old-mac', 'ma-jin'))
    # Cabin colours match the first-person cabins (vehicles/cabin/limited-cabin.js): dash top, lower dash and doors, seat centre, bolsters, trim insert, roof lining.
    M['inside'] = {'benben-gt': ('2f2f30', 'a59784', 'b3a591', '38383a', '2a2b2d', '3c3c3d'), 'baobao-ma': ('33363a', '868d92', '8f979c', '383c41', '1b1d20', '4a4e52'),
                   'weimeng-long': ('2b3440', '4c6885', '547392', '2f3b48', 'a3a9ad', '333c47'), 'old-mac': ('3a3b3c', 'a39a8d', 'aca294', '414243', '1b1d20', '454647'),
                   'bao-jie': ('2c2c2d', '3e3e40', '8b8882', '2d2d2e', '7d8183', '353536'), 'ma-jin': ('302d2d', '743b3b', '7e4342', '2e2b2b', '1b1d20', '3a3636')}[ID]
    M['wheel_segs'] = 20
    M.setdefault('grille', 'none'); M.setdefault('lamp', 'blade'); M.setdefault('tail', 'slim')
    # the subdivided loft pulls the last rows inward: keep the tail closed low down and the roof at its full height
    b = [list(r) for r in M['body']]; b[-1][2] = .235; b[-2][2] = min(b[-2][2], .185); b[-3][2] = min(b[-3][2], .15); M['body'] = b
    top = max(r[4] - r[2] for r in M['cab']); M['cab'] = [(x, w, zb, tw, zt + .045 * max(0, zt - zb) / top) for x, w, zb, tw, zt in M['cab']]
    build(ID, M, OUT, SHOTS, SAMPLES, hook)

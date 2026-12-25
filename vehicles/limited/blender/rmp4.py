# RMP4, the user's flagship two-door GT: its own body, cabin and wheels (user 2026-12-22: improve it as far as
# possible, inside and out, with real flagship GTs as the reference).  No badges or lettering.
# Writes rmp4.glb (the car seen from outside) and rmp4-cabin.glb (the driver's view, loaded by vehicles/rmp4-cabin.js).
# Run:  python -I rmp4.py -- <out_dir> [glb,front,side,rear,top] [samples]      (glb = both files; car or cabin = one of them)
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, '..', '..', 'blender')]
from carbuild import *
from rmp4_kit import *
import rmp4_interior

A = sys.argv[sys.argv.index('--') + 1:]
OUT = A[0]; SHOTS = A[1].split(',') if len(A) > 1 else ['glb']; SAMPLES = int(A[2]) if len(A) > 2 else 12
os.makedirs(OUT, exist_ok=True)

HL, WF, WR, R = 2.37, 1.45, -1.39, .362
P = SimpleNamespace(
    PAINT=material('paint', '5a0b19', .24, .45, 1.), CARBON=material('weave', '1b1d20', .32, .2, .6), BLACK=material('black_lens', '0c0d10', .12, .2, 1.),
    GLASS=material('glass', '10171c', .05, .1, 0., alpha=.45), TRIM=material('trim', '141518', .55), BRIGHT=material('champagne_bright', 'b59a72', .25, 1.),
    RIM=material('rim', '3a3d43', .28, .95), FACE=material('machined_bright', 'c9cbce', .2, 1.), TIRE=material('tire', '131315', .85), DISC=material('disc', '63666a', .4, .9),
    CAL=material('caliper', 'c39a56', .32, .5), LED=material('led', 'ffffff', .1, emit='f8f5ec', estr=4), TAIL=material('tail', '7a0f0c', .2, emit='e01c12', estr=2.2),
    TITAN=material('titan_bright', '8c8680', .3, 1.), PLATE=material('plate', 'e8e8e2', .5), CABIN=material('cabin', '17181b', .9))

# ---------------------------------------------------------------- body
# x, bottom z, rocker y, lower door (y, z), feature line, under the shoulder, fender crest, inner valley, bonnet dome, centre z
BY = [
 (2.36, .165, .74, (.80, .30), (.825, .46), (.80, .575), (.735, .625), (.55, .645), (.30, .655), .658),
 (2.27, .128, .84, (.888, .30), (.915, .47), (.895, .610), (.825, .675), (.62, .690), (.34, .705), .708),
 (2.02, .125, .90, (.950, .30), (.970, .51), (.958, .690), (.880, .765), (.67, .742), (.38, .768), .768),
 (1.74, .120, .93, (.968, .32), (.985, .55), (.972, .765), (.885, .848), (.68, .785), (.40, .815), .812),
 (1.45, .120, .93, (.972, .34), (.990, .57), (.976, .802), (.885, .882), (.69, .812), (.41, .846), .842),
 (1.12, .120, .92, (.952, .33), (.978, .58), (.960, .806), (.875, .878), (.70, .832), (.42, .868), .864),
 (.74, .120, .90, (.915, .32), (.958, .585), (.942, .800), (.865, .862), (.70, .850), (.42, .880), .880),
 (.30, .120, .89, (.895, .31), (.948, .595), (.930, .808), (.858, .866), (.70, .868), (.40, .880), .880),
 (-.18, .120, .89, (.898, .32), (.952, .615), (.936, .832), (.862, .888), (.70, .888), (.40, .890), .890),
 (-.62, .120, .90, (.925, .34), (.970, .640), (.958, .872), (.878, .930), (.70, .922), (.40, .915), .915),
 (-1.02, .125, .93, (.968, .36), (.992, .655), (.980, .905), (.895, .968), (.72, .945), (.40, .935), .935),
 (-1.39, .130, .935, (.984, .38), (.999, .665), (.988, .915), (.900, .978), (.72, .950), (.40, .940), .938),
 (-1.76, .160, .92, (.968, .38), (.986, .665), (.974, .902), (.882, .960), (.71, .942), (.40, .935), .934),
 (-2.08, .200, .88, (.925, .40), (.948, .660), (.938, .885), (.856, .938), (.70, .936), (.40, .936), .936),
 (-2.27, .235, .81, (.860, .42), (.892, .650), (.888, .872), (.825, .930), (.69, .944), (.40, .950), .952),
 (-2.36, .300, .74, (.800, .44), (.838, .645), (.836, .810), (.790, .858), (.66, .872), (.40, .880), .882)]
def bow(x):      # the nose and tail curve back toward the corners
    if x > 0: return lambda y: x - .30 * max(0, (x / HL - .62) / .38) * (abs(y) / .96) ** 2.3
    return lambda y: x + .17 * max(0, (-x / HL - .76) / .24) * (abs(y) / .96) ** 2.4
rows = [(bow(x), [(0, z0), (wr * .84, z0), (wr, z0 + .03), a, b, c, d, e, f, (0, zt)]) for x, z0, wr, a, b, c, d, e, f, zt in BY]
body = loft('body', rows, {1: .4, 2: .85, 4: .38, 6: .38, 8: .45}, P.PAINT)
def at(x, k):
    """Body table at x: column k, points give their z."""
    v = lambda r: r[k][1] if isinstance(r[k], tuple) else r[k]
    for a, b in zip(BY, BY[1:]):
        if a[0] >= x >= b[0]: t = (a[0] - x) / (a[0] - b[0]); return v(a) + (v(b) - v(a)) * t
    return v(BY[0]) if x > 0 else v(BY[-1])
CAB = [(.84, .74, .855, .60, .872), (.46, .80, .862, .625, 1.040), (.06, .815, .872, .610, 1.212), (-.24, .815, .885, .590, 1.258), (-.56, .800, .905, .565, 1.250), (-1.00, .745, .930, .520, 1.160), (-1.46, .655, .935, .465, 1.022), (-1.86, .560, .930, .400, .925)]
def cab_rings(d=0., deep=.10):
    out = []
    for i, (x, b, zb, t, zt) in enumerate(CAB):
        x2 = x - d * 2 if i == 0 else x + d * 2 if i == len(CAB) - 1 else x; b2, t2, z2 = b - d, t - d * .9, zt - d
        out.append((x2, [(0, zb - deep), (b2, zb - deep), (b2, zb), (b2 + (t2 - b2) * .52, zb + (z2 - zb) * .60), (t2, z2 - .010), (t2 * .5, z2 + .016), (0, z2 + .024)]))
    return out
CR = {2: .7, 4: .6, 3: .15}
cab = loft('cabin', cab_rings(), CR, P.PAINT)
lining = loft('lining', cab_rings(.030, .03), CR, P.CABIN)
boolean(cab, loft('inner', cab_rings(.026, .60), CR, P.CABIN)); boolean(lining, loft('inner', cab_rings(.052, .60), CR, P.CABIN), check=False)
def cabv(x, k):
    for a, b in zip(CAB, CAB[1:]):
        if a[0] >= x >= b[0]: t = (a[0] - x) / (a[0] - b[0]); return a[k] + (b[k] - a[k]) * t
    return 0
roof = lambda x: cabv(x, 4); topw = lambda x: cabv(x, 3)
belt = lambda x: max(cabv(x, 2), at(x, 6) - .035) + .012

# ---------------------------------------------------------------- glass: one sweeping side arc, a hidden pillar, a glass roof
parts, glass = [], []
def side_window(x0, x1, m, lift=0.):
    xs = [x0 + (x1 - x0) * i / 12 for i in range(13)]; ok = [x for x in xs if roof(x) - m > belt(x) + lift + .03]
    q = [(x, roof(x) - m) for x in ok] + [(x, belt(x) + lift) for x in ok[::-1]]
    if ok[-1] > x1 + .01: q.insert(len(ok), (max(x1, ok[-1] - .10), belt(ok[-1]) + lift + .012))
    if ok[0] < x0 - .01: q.append((min(x0, ok[0] + .13), belt(ok[0]) + lift + .004))
    return q
def deck(a, b, e=.055):
    m = (a + b) / 2; return [(a, -topw(a) + e), (a, topw(a) - e), (m, topw(m) - e + .006), (b, topw(b) - e), (b, -topw(b) + e), (m, -topw(m) + e - .006)]
YS = [(1, (.40, 1.2)), (-1, (-1.2, -.40))]
WIN = {'door': side_window(.50, -.60, .074), 'quarter': side_window(-.645, -1.36, .074)}
TOP = {'screen': deck(.79, .035), 'roofglass': deck(-.075, -.80, .085), 'rear': deck(-.92, -1.70)}
cuts = [(q, 'y', *r, (0, -s * .004, 0)) for q in WIN.values() for s, r in YS] + [(q, 'z', .60, 2., (0, 0, -.004)) for q in TOP.values()]
for k, (q, ax, a0, a1, sk) in enumerate(cuts): glass.append(inlay(cab, q, ax, a0, a1, P.GLASS, f'glass{k}', sk))
for s, r in YS:      # gloss black surround, champagne blade above the glass
    band = side_window(.54, -1.41, .058, -.014); fr = inlay(cab, band, 'y', *r, P.BLACK, 'frame', (0, s * .003, 0))
    ln = inlay(cab, side_window(.56, -1.44, .046, .0), 'y', *r, P.BRIGHT, 'brightline', (0, s * .0035, 0)); boolean(ln, prism(grow(side_window(.54, -1.41, .056, -.10), .001), 'y', *r), check=False)
    for q in WIN.values(): boolean(fr, prism(grow(q, .003), 'y', *r), check=False)
    parts += [fr, ln]
blackroof = inlay(cab, deck(.03, -.885, .030), 'z', 1.05, 2., P.BLACK, 'roofframe', (0, 0, .003))   # black frame round the glass roof
boolean(blackroof, prism(grow(TOP['roofglass'], .003), 'z', .6, 2.), check=False); parts.append(blackroof)
for q, ax, a0, a1, _ in cuts:
    boolean(cab, prism(grow(q, .004), ax, a0, a1, P.TRIM)); boolean(lining, prism(grow(q, -.012), ax, a0, a1, P.TRIM), check=False)

# ---------------------------------------------------------------- tub, arches
tub = [(.70, -.80), (.70, .80), (-.93, .80), (-.99, .60), (-1.62, .56), (-1.62, -.56), (-.99, -.60), (-.93, -.80)]
boolean(body, prism(tub, 'z', .165, 2., P.CABIN))
arc = lambda cx, r, a0=-35, a1=215, step=7: [(cx + r * math.cos(math.radians(a)), R + r * math.sin(math.radians(a))) for a in range(a0, a1 + 1, step)]
for s in (1, -1):
    for cx, wd in ((WF, .27), (WR, .315)):
        y = .985 - wd - .04
        boolean(body, prism(arc(cx, R + .040), 'y', *sorted((s * y, s * 1.4))))
        parts.append(shade(prism(arc(cx, R + .036), 'y', *sorted((s * (y - .015), s * y)), DARK), 30))

# ---------------------------------------------------------------- nose: black band with the lamps, vaned grille, air curtains
XF, XR = (HL * .60, HL + .2), (-HL - .2, -HL * .82)
my = lambda q, s: q if s > 0 else [(-y, z) for y, z in q][::-1]
def onx(q, m, front=True, sink=.002, src=None, name='x'): return inlay(src or body, q, 'x', *(XF if front else XR), m, name, ((-1 if front else 1) * sink, 0, 0))
pockets = []
GR = [(-.40, .185), (-.575, .235), (-.625, .335), (-.565, .505), (-.40, .535), (.40, .535), (.565, .505), (.625, .335), (.575, .235), (.40, .185)]
def inside_grille(y):    # lower and upper edge of the opening at y
    z = [a[1] + (b[1] - a[1]) * (y - a[0]) / (b[0] - a[0]) for a, b in zip(GR, GR[1:] + GR[:1]) if min(a[0], b[0]) <= y <= max(a[0], b[0]) and a[0] != b[0]]; return min(z), max(z)
for i in range(31):      # upright blades set back behind the opening, slightly closer together toward the sides
    y = .600 * math.copysign(abs((i - 15) / 15) ** .94, i - 15); z0, z1 = inside_grille(y); x = bow(2.33)(y) - .036
    parts.append(bevel(prism([(x, z0 - .02), (x, z1 + .02), (x - .028, z1 + .02), (x - .028, z0 - .02)], 'y', y - .0055, y + .0055, P.TITAN, 'vane'), .003, 1))
fr = onx(grow(GR, .016), P.BLACK, sink=-.004); boolean(fr, prism(grow(GR, .001), 'x', *XF), check=False); parts.append(fr)
pockets.append((GR, .11))
BAND = [(-.95, .665), (-.955, .755), (-.86, .735), (-.70, .668), (-.50, .628), (.50, .628), (.70, .668), (.86, .735), (.955, .755), (.95, .665), (.84, .605), (.62, .570), (.45, .562), (-.45, .562), (-.62, .570), (-.84, .605)]
parts.append(onx(BAND, P.BLACK, sink=.005, name='band')); pockets.append((grow(BAND, .002), None))
parts.append(onx([(-.50, .611), (-.50, .620), (.50, .620), (.50, .611)], P.LED, sink=.001, name='drl'))
for s in (1, -1):
    parts.append(onx(my([(.50, .611), (.70, .649), (.865, .716), (.945, .740), (.945, .728), (.868, .702), (.70, .637), (.50, .602)][::-1], s), P.LED, sink=.001, name='drl'))
    for k, (y, z) in enumerate(((.615, .600), (.700, .620), (.785, .648))):     # three projector blocks under the light blade
        q = [(y - .032, z - .014), (y + .032, z - .001), (y + .030, z + .018), (y - .032, z + .004)]
        parts.append(onx(my(grow(q, .007), s), P.TITAN, sink=.004)); parts.append(onx(my(q, s), P.LED, sink=.001, name='projector'))
    C = [(.735, .195), (.755, .43), (.80, .455), (.845, .43), (.86, .235)]; pockets.append((my(C, s), .16))       # tall air curtain with a champagne edge
    parts.append(onx(my([(.727, .195), (.747, .435), (.755, .432), (.735, .195)][::-1], s), P.BRIGHT, sink=-.003))
    parts.append(onx(my([(.79, .20), (.795, .45), (.805, .45), (.802, .20)][::-1], s), P.CARBON, sink=.03))
for q, d in pockets: boolean(body, prism(q, 'x', XF[0] if d is None else HL * .90 - d, XF[1]))
sp = [(HL + .006, 0), (HL - .006, .34), (HL - .080, .64), (HL - .225, .87), (HL - .44, .950), (HL - .50, .94), (HL - .50, 0)]
parts.append(plate(sp + mirror(sp)[1:-1], 'z', .104, .116, P.CARBON, .003, 'splitter'))
for s in (1, -1): parts.append(plate([(HL - .27, .10), (HL - .32, .150), (HL - .45, .165), (HL - .48, .10)], 'y', *sorted((s * .932, s * .942)), P.CARBON, .003, 'endplate'))

# ---------------------------------------------------------------- tail: dark recessed panel, body-colour floating shield, blade lamps
TP = [(-.86, .655), (-.875, .815), (-.60, .852), (.60, .852), (.875, .815), (.86, .655), (.55, .630), (-.55, .630)]
parts.append(onx(TP, P.BLACK, False, .024, name='tailpanel'))
SH = [(-.40, .648), (-.445, .735), (-.415, .812), (.415, .812), (.445, .735), (.40, .648)]
parts.append(onx(SH, P.PAINT, False, -.004, name='shield'))
parts.append(onx([(-.845, .822), (-.60, .840), (.60, .840), (.845, .822), (.845, .813), (.60, .831), (-.60, .831), (-.845, .813)], P.TAIL, False, .004, name='bar'))
for s in (1, -1):
    for k in range(3):       # three thin stacked blades, each a little shorter
        z = .792 - k * .037; y0 = .475 + k * .012; parts.append(onx(my([(y0, z - .008), (.862 - k * .006, z - .020), (.866 - k * .006, z - .005), (y0, z + .008)], s), P.TAIL, False, .006, name='blade'))
        parts.append(onx(my([(y0, z - .013), (.862 - k * .006, z - .025), (.862 - k * .006, z - .020), (y0, z - .008)], s), P.TITAN, False, .012))
    V = [(.775, .36), (.765, .555), (.815, .575), (.845, .40)]; parts.append(onx(my(V, s), P.TRIM, False, .05)); boolean(body, prism(my(V, s), 'x', XR[0], -HL + .22))
    parts.append(onx(my([(.763, .36), (.753, .56), (.762, .56), (.772, .36)][::-1], s), P.BRIGHT, False, -.003))
boolean(body, prism(grow(TP, .002), 'x', *XR))
q = [(-.27, .425), (-.305, .575), (.305, .575), (.27, .425)]; parts.append(onx(q, P.TRIM, False, .03)); boolean(body, prism(q, 'x', XR[0], -HL + .12), check=False)
parts.append(plate([(-.19, .445), (.19, .445), (.19, .555), (-.19, .555)], 'x', -HL + .012, -HL + .05, P.PLATE, .003, 'plate_r'))
DF = [(-.76, .20), (-.735, .335), (-.60, .385), (.60, .385), (.735, .335), (.76, .20)]
dif = onx(DF, P.CARBON, False, -.003, name='diffuser'); parts.append(dif)
for y in (-.60, -.46, -.32, .32, .46, .60): parts.append(plate([(-HL + .34, .165), (-HL + .06, .335), (-HL - .018, .325), (-HL - .006, .20), (-HL + .10, .150)], 'y', y - .006, y + .006, P.CARBON, .002, 'fin'))
parts.append(plate([(-HL + .02, -.22), (-HL + .02, .22), (-HL + .40, .22), (-HL + .40, -.22)], 'z', .205, .215, P.CARBON, .002, 'floor'))
EX = [(-.215, .235), (-.235, .335), (.235, .335), (.215, .235)]; boolean(dif, prism(EX, 'x', XR[0], -HL + .3), check=False)
boolean(body, prism(EX, 'x', XR[0], -HL + .3, P.TRIM), check=False)
for s in (1, -1):         # central twin exhaust: titanium outer, dark core with a cross baffle
    o = lathe((-HL + .06, s * .108, .287), (-1, 0, 0), [(.052, -.10), (.058, .060), (.0625, .078), (.0585, .084), (.053, .076), (.049, -.04)], P.TITAN, 28); parts.append(o)
    parts.append(lathe((-HL + .06, s * .108, .287), (-1, 0, 0), [(.0, .0), (.050, .0)], P.TRIM, 20))
    parts.append(lathe((-HL + .06, s * .108, .287), (-1, 0, 0), [(.0, .012), (.020, .012), (.022, .008)], P.TITAN, 16))
lip = [(-2.17, 0), (-2.17, .62), (-2.10, .80), (-2.13, .835), (-2.235, .72), (-2.305, .50), (-2.335, 0)]       # carbon lip on the ducktail
lp = inlay(body, lip + mirror(lip)[1:-1], 'z', .88, 1.2, P.CARBON, 'lip', (-.012, 0, .012)); parts.append(lp)
parts.append(onx([(-.17, .892), (-.17, .901), (.17, .901), (.17, .892)], P.TAIL, False, -.003, name='stop'))

# ---------------------------------------------------------------- flanks
RG = {s: sorted((s * .80, s * 1.25)) for s in (1, -1)}
for s in (1, -1):
    V = [(WF - .455, .47), (WF - .47, .745), (WF - .60, .735), (WF - .72, .665), (WF - .70, .56)]     # vent behind the front wheel, champagne strake
    parts.append(inlay(body, V, 'y', *RG[s], P.TRIM, 'ventback', (0, -s * .035, 0))); boolean(body, prism(V, 'y', *sorted((s * .905, s * 1.3)), P.TRIM))
    for k in range(3): parts.append(beam((WF - .47, s * .925, .545 + k * .062), (WF - .66 + k * .02, s * .94, .575 + k * .055), .05, .008, P.CARBON, bw=.002))
    stk = [(WF - .455, .640), (WF - .455, .655), (WF - .95, .682), (WF - 1.10, .684), (WF - .95, .672)]
    parts.append(plate(stk, 'y', *sorted((s * .945, s * .972)), P.BRIGHT, .003, 'strake'))
    sk = [(WF - R - .07, .86), (WF - R - .10, .955), (.35, .945), (-.45, .955), (WR + R + .10, .985), (WR + R + .06, .86)]
    parts.append(plate(sk if s > 0 else mirror(sk), 'z', .088, .108, P.CARBON, .004, 'skirt'))
    parts.append(plate([(WR + R + .09, .10), (WR + R + .13, .235), (WR + R + .17, .24), (WR + R + .26, .10)], 'y', *sorted((s * .955, s * .968)), P.CARBON, .003, 'skirtfin'))
    # bonnet: three louvres each side, long shut line of a clamshell bonnet
    for k in range(3):
        x = 1.20 - k * .125; L = [(x, s * (.285 + k * .012)), (x - .055, s * (.285 + k * .012)), (x - .085, s * (.545 + k * .010)), (x - .030, s * (.545 + k * .010))][::-s]
        z = at(x, 7); boolean(body, prism(L, 'z', z - .055, 1.4, P.TRIM))
        parts.append(beam((x - .020, s * .295, at(x, 8) - .012), (x - .052, s * .535, at(x, 7) - .010), .040, .006, P.CARBON, bw=.002))
    groove(body, [(.80, s * .765), (1.30, s * .785), (1.78, s * .775), (2.06, s * .64), (2.13, s * .45), (2.15, 0)], 'z', .70, 2., .006)
    # door, fuel flap, boot
    groove(body, [(.56, .885), (.60, .66), (.545, .30), (.47, .195), (-.60, .195), (-.70, .36), (-.72, .66), (-.655, .925)], 'y', *sorted((s * .84, s * 1.2)), .006)
    groove(body, [(-1.84, s * .60), (-2.02, s * .70), (-2.30, s * .70)], 'z', .88, 2., .006)
    H = [(-.40, .752), (-.40, .776), (-.57, .784), (-.57, .760)]; parts.append(inlay(body, H, 'y', *RG[s], P.BLACK, 'handle', (0, s * .002, 0)))
    parts.append(inlay(body, [(-.41, .752), (-.41, .757), (-.56, .765), (-.56, .760)], 'y', *RG[s], P.BRIGHT, 'handleline', (0, s * .004, 0)))
    # slim mirror: painted cap, gloss lower half, carbon arm
    mx, mz = .40, .965
    parts.append(beam((mx + .02, s * .86, mz - .068), (mx + .005, s * 1.00, mz - .030), .060, .014, P.CARBON))
    ring = lambda x, k, dz=0.: [(x + .010 * (1 - abs(a)), s * (1.075 + a * .108 * k), mz + dz + b * .052 * k) for a, b in ((-1, -.55), (-.35, -.95), (.55, -.85), (1, -.25), (.96, .45), (.45, .88), (-.45, .90), (-.95, .50))]
    parts.append(skin('mirrorcap', [ring(mx - .055, .97), ring(mx - .035, 1.), ring(mx + .035, .90), ring(mx + .085, .52)], [P.PAINT, P.BLACK], rowmat={0: 1, 1: 1, 2: 1}, crease={3: .8, 7: .6}, sub=2, capcrease=.9))
    parts.append(prism([(p[1], p[2]) for p in ring(0, .86)], 'x', mx - .058, mx - .0555, P.TITAN, 'mirror_glass'))
groove(body, [(-1.84, .60), (-1.84, -.60)], 'z', .88, 2., .006)
for y in (.42, -.12): parts.append(beam((.815, y, .885), (.735, y - .50, .912), .014, .009, P.TRIM, bw=.002))
shade(body, 28); shade(cab, 30)

# ---------------------------------------------------------------- wheels: 21-inch forged, ten split spokes with machined faces, centre lock
def rwheel(name, width, x, s, front):
    hw = width / 2; rim = R * .775; obs = []
    L = lambda prof, m, n=48: obs.append(lathe((0, 0, 0), (0, 1, 0), prof, m, n))
    L([(rim, -hw + .008), (R - .030, -hw), (R - .005, -hw + .028), (R, -hw + .045), (R, -.030), (R - .007, -.026), (R - .007, -.018), (R, -.014), (R, .014), (R - .007, .018), (R - .007, .026), (R, .030), (R, hw - .045), (R - .005, hw - .028), (R - .030, hw), (rim, hw - .008)], P.TIRE)
    L([(rim + .001, hw - .006), (rim + .002, hw + .003), (rim - .007, hw + .004)], P.FACE)
    L([(rim - .007, hw + .004), (rim - .014, hw - .016), (rim - .030, hw - .050), (rim - .030, -hw + .02), (rim, -hw + .01)], P.RIM)
    dr = rim - (.030 if front else .045)
    L([(.085, .012), (dr, .012), (dr, -.018), (.085, -.018)], P.DISC, 40); L([(.001, .030), (.085, .026), (.092, .010)], P.RIM, 28)
    for r, n in ((dr - .025, 24), (dr - .050, 20), (dr - .075, 16)):
        for i in range(n): a = 2 * math.pi * i / n + r * 40; obs.append(prism([(r * math.cos(a) + .0035 * math.cos(b * 1.571), r * math.sin(a) + .0035 * math.sin(b * 1.571)) for b in range(4)], 'y', .0118, .0126, P.TRIM))
    Q = lambda r, a, y: (r * math.cos(a), y, r * math.sin(a))
    yi, ym, yo = hw - .050, hw - .036, hw - .006
    def spoke(r0, a0, y0, r1, a1, y1, w0, w1):       # tapered spoke, dark flanks and a bright face
        p, q = Vector(Q(r0, a0, y0)), Vector(Q(r1, a1, y1)); t = Vector((-math.sin((a0 + a1) / 2), 0, math.cos((a0 + a1) / 2))); dn = Vector((0, -1, 0))
        bm = bmesh.new(); v = lambda c, w, d: bm.verts.new(c + t * w + dn * d)
        A_ = [v(p, -w0 * .62, .026), v(p, -w0 / 2, 0), v(p, w0 / 2, 0), v(p, w0 * .62, .026)]; B_ = [v(q, -w1 * .62, .020), v(q, -w1 / 2, 0), v(q, w1 / 2, 0), v(q, w1 * .62, .020)]
        for i in range(4): f = bm.faces.new((A_[i], A_[(i + 1) % 4], B_[(i + 1) % 4], B_[i])); f.material_index = 1 if i == 1 else 0
        bm.faces.new(A_[::-1]); bm.faces.new(B_); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); obs.append(to_obj('spoke', bm, [P.RIM, P.FACE]))
    for i in range(10):
        a = i * math.pi / 5 + math.pi / 2; spoke(.036, a, yi, rim * .52, a + .03, ym, .034, .024)
        for e in (-1, 1): spoke(rim * .50, a + .03 + e * .012, ym, rim - .008, a + .03 + e * .155, yo, .013, .017)
    L([(.0, hw - .012), (.017, hw - .012), (.021, hw - .016), (.024, hw - .032)], P.BRIGHT, 8); L([(.024, hw - .030), (.040, hw - .034), (.047, hw - .048), (.050, .02)], P.RIM, 24)
    w = join(name, obs); shade(w, 30)
    r0, r1, sp_ = rim * .60, rim - .022, (100, 172) if front else (108, 160)
    c = [(r0 * math.cos(math.radians(d)), r0 * math.sin(math.radians(d))) for d in range(sp_[0], sp_[1] + 1, 9)] + [(r1 * math.cos(math.radians(d)), r1 * math.sin(math.radians(d))) for d in range(sp_[1], sp_[0] - 1, -9)]
    cal = plate(c, 'y', -.045, .046, P.CAL, .009, 'cal'); c2 = [((p[0] * .93 + math.cos(math.radians(136)) * .012), (p[1] * .93 + math.sin(math.radians(136)) * .012)) for p in c]
    cal = join(name + '_caliper', [cal, plate(grow(c2, -.022), 'y', .040, .050, P.TRIM, .003, 'calrib')])
    if s < 0:
        for o in (w, cal): o.data.transform(Matrix.Scale(-1, 4, (0, 1, 0))); o.data.flip_normals()
    for o in (w, cal): o.location = (x, s * (.982 - hw), R)

# ---------------------------------------------------------------- cabin, exports
for o in parts + glass: bake(o)
cabin = rmp4_interior.build(P, dict(at=at, cabv=cabv, roof=roof, belt=belt, lining=lining))       # list of objects
ao_bake(cabin, [body, cab] + parts)
if 'glb' in SHOTS or 'cabin' in SHOTS:
    export_cabin(f'{OUT}/rmp4-cabin.glb', cabin, body, [p for p in parts if p.name.startswith('mirrorcap')], glass, P)
if SHOTS == ['cabin']: sys.exit()
for s, t in ((1, 'L'), (-1, 'R')): rwheel('wheel_F' + t, .27, WF, s, True); rwheel('wheel_R' + t, .315, WR, s, False)
inside = simplify_cabin(cabin, .17)
for o in parts: bake(o)
join('glass', glass); join('shell', [body, cab] + parts + inside); print('TRIS near', tri_count())
if 'glb' in SHOTS or 'car' in SHOTS: far_copy(.085); export(f'{OUT}/rmp4.glb')
studio(OUT, SHOTS, SAMPLES)

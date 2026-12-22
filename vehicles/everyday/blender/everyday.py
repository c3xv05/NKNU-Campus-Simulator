# Everyday and sports cars that park in the Zhili B1 garage (vehicles/garage-cars.js POPULAR_MODELS / SPORTS_MODELS).
# Generic designs of our own, no badges or lettering. One parametric build: body loft, hollow cabin with real
# window openings and seats behind the glass, lamps, grille, shut lines and wheels per model.
# Run:  python -I everyday.py -- <out_dir> <model id> [glb,front,side,rear,top,low] [samples]
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'blender'))
from carkit import *

A = sys.argv[sys.argv.index('--') + 1:]
OUT, ID = A[0], A[1]; SHOTS = A[2].split(',') if len(A) > 2 else ['front']; SAMPLES = int(A[3]) if len(A) > 3 else 12
os.makedirs(OUT, exist_ok=True)

# x as a fraction of half the length; half width factor; then heights: sill, waist, shoulder, crown, hood, centre
SEDAN = [(1.0, .74, .27, .47, .60, .625, .635, .64), (.955, .88, .20, .50, .67, .715, .73, .735), (.82, .965, .17, .54, .76, .815, .82, .825),
         (.61, 1.0, .17, .58, .825, .885, .88, .885), (.40, .985, .17, .60, .86, .92, .93, .94), (.10, .98, .17, .61, .885, .93, .93, .93),
         (-.25, .985, .17, .62, .905, .945, .945, .945), (-.59, 1.0, .18, .64, .925, .97, .97, .97), (-.84, .965, .21, .65, .935, .98, .985, .985),
         (-.96, .90, .26, .63, .91, .96, .97, .975), (-1.0, .82, .34, .60, .84, .885, .905, .91)]
SPORT = [(1.0, .76, .18, .35, .47, .50, .51, .515), (.95, .90, .13, .41, .56, .60, .59, .585), (.82, .985, .13, .49, .68, .735, .675, .665),
         (.63, 1.0, .13, .55, .78, .835, .75, .735), (.42, .985, .13, .56, .785, .825, .80, .79), (.10, .955, .13, .56, .79, .82, .82, .82),
         (-.25, .97, .13, .60, .82, .855, .85, .85), (-.57, 1.0, .14, .66, .875, .91, .90, .90), (-.83, .985, .18, .66, .87, .90, .895, .895),
         (-.95, .94, .27, .65, .85, .875, .88, .885), (-1.0, .87, .35, .63, .81, .84, .85, .855)]
MID = [(1.0, .74, .17, .33, .43, .45, .455, .46), (.94, .89, .125, .39, .52, .555, .525, .52), (.82, .98, .12, .48, .65, .70, .59, .575),
       (.62, 1.0, .12, .56, .77, .83, .69, .665), (.44, .985, .12, .56, .765, .81, .74, .72), (.15, .95, .12, .56, .745, .79, .78, .77),
       (-.13, .955, .12, .60, .785, .82, .81, .80), (-.36, .985, .125, .66, .86, .885, .85, .84), (-.55, 1.0, .14, .70, .895, .92, .87, .86),
       (-.78, .98, .20, .70, .87, .89, .86, .85), (-.93, .93, .30, .68, .82, .845, .84, .835), (-1.0, .87, .38, .66, .78, .80, .805, .805)]
def lift(t, k, d): return [r[:2] + (r[2] + d,) + tuple(round(z * k + d, 3) for z in r[3:]) for r in t]

# cabin: x fraction, half width at the base, base z, half width at the roof, roof z (widths as a fraction of the half width)
def cabin(*rows): return rows
M = dict(
  sedan=dict(L=4.64, W=1.80, H=1.44, body=SEDAN, wx=(.61, -.59), R=.33, ww=.215, wheel='ten', paint='8f979f', doors=4,
    cab=cabin((.47, .80, .88, .70, .90), (.33, .84, .90, .675, 1.135), (.13, .86, .91, .655, 1.375), (-.10, .86, .92, .645, 1.44), (-.36, .85, .93, .625, 1.415), (-.63, .80, .95, .585, 1.235), (-.87, .72, .95, .53, .99)),
    ws=(.43, .155), rw=(-.43, -.80), side=(.33, -.03, -.40, -.60), grille='wide', lamp='slim', tail='wrap', trunk=True, chrome=True),
  ev=dict(L=4.68, W=1.85, H=1.43, body=SEDAN, wx=(.62, -.60), R=.34, ww=.225, wheel='aero', paint='e9eaec', doors=4,
    cab=cabin((.52, .80, .87, .70, .89), (.36, .84, .89, .675, 1.13), (.14, .86, .90, .65, 1.365), (-.10, .86, .92, .635, 1.43), (-.40, .85, .93, .61, 1.395), (-.70, .79, .95, .56, 1.20), (-.94, .70, .95, .50, .985)),
    ws=(.47, .165), rw=(-.42, -.86), side=(.36, -.03, -.40, -.62), grille='none', lamp='blade', tail='bar', trunk=True, flush=True),
  cross=dict(L=4.42, W=1.81, H=1.56, body=lift(SEDAN, 1.05, .05), wx=(.61, -.60), R=.35, ww=.22, wheel='five', paint='3f6478', doors=4, clad=True, rails=True, spoiler=True,
    cab=cabin((.47, .80, .97, .71, .99), (.33, .84, .99, .69, 1.24), (.12, .86, 1.0, .67, 1.485), (-.12, .86, 1.02, .66, 1.56), (-.45, .86, 1.03, .645, 1.535), (-.75, .83, 1.04, .61, 1.42), (-.95, .76, 1.03, .57, 1.08)),
    ws=(.43, .15), rw=(-.79, -.92), side=(.33, -.04, -.44, -.73), grille='hex', lamp='split', tail='bar'),
  suv=dict(L=4.58, W=1.85, H=1.66, body=lift(SEDAN, 1.10, .07), wx=(.60, -.60), R=.365, ww=.235, wheel='five', paint='5c6858', doors=4, clad=True, rails=True, spoiler=True,
    cab=cabin((.46, .81, 1.03, .73, 1.05), (.33, .85, 1.05, .71, 1.31), (.14, .87, 1.06, .69, 1.585), (-.10, .87, 1.08, .685, 1.66), (-.50, .87, 1.09, .675, 1.645), (-.82, .85, 1.10, .65, 1.56), (-.965, .80, 1.09, .62, 1.17)),
    ws=(.42, .165), rw=(-.855, -.945), side=(.33, -.04, -.44, -.79), grille='bars', lamp='slim', tail='wrap'),
  gt=dict(L=4.52, W=1.90, H=1.27, body=SPORT, wx=(.63, -.57), R=.345, ww=.265, wheel='twin', paint='b3121c', doors=2, sport=True,
    cab=cabin((.30, .77, .78, .65, .80), (.17, .80, .80, .62, 1.02), (.0, .81, .81, .595, 1.20), (-.20, .81, .83, .58, 1.27), (-.42, .80, .85, .55, 1.215), (-.66, .74, .87, .50, 1.05), (-.88, .64, .87, .45, .90)),
    ws=(.265, .015), rw=(-.38, -.78), side=(.17, -.36, None, -.55), grille='wide', lamp='blade', tail='slim', duck=True, trunk=True),
  coupe=dict(L=4.58, W=1.93, H=1.29, body=SPORT, wx=(.63, -.57), R=.35, ww=.285, wheel='five', paint='2f62a8', doors=2, sport=True,
    cab=cabin((.33, .77, .78, .65, .80), (.19, .80, .80, .62, 1.03), (.02, .81, .81, .60, 1.215), (-.18, .81, .83, .585, 1.29), (-.42, .80, .85, .56, 1.24), (-.68, .73, .87, .51, 1.05), (-.90, .62, .87, .45, .895)),
    ws=(.29, .035), rw=(-.38, -.80), side=(.19, -.34, None, -.54), grille='twin', lamp='split', tail='bar', wing=True, scoop=True, trunk=True),
  super=dict(L=4.56, W=1.98, H=1.16, body=MID, wx=(.62, -.55), R=.35, ww=.29, wheel='twin', paint='7f9a3a', doors=2, sport=True, mid=True,
    cab=cabin((.47, .70, .70, .60, .72), (.28, .78, .73, .60, .97), (.08, .80, .75, .57, 1.125), (-.12, .80, .78, .54, 1.16), (-.36, .75, .82, .48, 1.09), (-.60, .64, .82, .42, .97), (-.82, .54, .80, .36, .85)),
    ws=(.42, .075), rw=None, side=(.33, -.20, None, None), grille='super', lamp='blade', tail='slim', wing=True, scoop=True, louvre=True),
)[ID]
G = lambda k, d=None: M.get(k, d)
HL, HW, R = M['L'] / 2, M['W'] / 2 * .985, M['R']; WF, WR = M['wx'][0] * HL, M['wx'][1] * HL
SPORTY = bool(G('sport'))

PAINT = material('paint', M['paint'], .28, .3, 1.)
GLASS = material('glass', '10171c', .05, .1, 0., alpha=.55)
LENS = material('lens', '15181c', .08, .3, 1.)
TRIM = material('trim', '17191b', .62)
BRIGHT = material('bright', 'c4c7ca', .22, 1.)
RIM = material('rim', '34373b' if SPORTY or ID == 'suv' else 'aeb3b8', .28, .9)
TIRE = material('tire', '141416', .85)
DISC = material('disc', '6f7277', .35, 1.)
CAL = material('caliper', 'a5282a' if SPORTY else '55595e', .4)
LED = material('led', 'ffffff', .1, emit='f8f5ec', estr=4)
TAIL = material('tail', '7a0f0c', .2, emit='e01c12', estr=2.2)
AMBER = material('amber', 'c4741a', .25)
PLATE = material('plate', 'e8e8e2', .5)
SEAT = material('seat', '4b4a48' if not SPORTY else '2b2b2e', .85)
CABIN = material('cabin', '26282b', .9)

# ---------------------------------------------------------------- body
XS, BY = {}, M['body']
ARROW = .30 if not SPORTY else .24
def back(x):
    if x > 0: return lambda y: x - ARROW * max(0, (x / HL - .60) / .40) * (abs(y) / HW) ** 2.2
    return lambda y: x + .16 * max(0, (-x / HL - .75) / .25) * (abs(y) / HW) ** 2.4
def ring(w, sill, waist, sh, cr, hd, cz):
    w *= HW; lo = sill + (waist - sill) * .45
    return [(0, sill), (w * .80, sill), (w * .96, sill + .04), (w * .985, lo), (w, waist), (w * (.955 if not SPORTY else .94), sh),
            (w * .82, cr), (w * .46, hd), (0, cz)]
body = loft('body', [(back(r[0] * HL), ring(*r[1:])) for r in BY],
            {1: .5, 2: .8, 4: .55 if not SPORTY else .7, 5: .75, 6: .35 if not SPORTY else .5}, PAINT)
def at(x, col_):     # body table value at x (metres)
    f = x / HL
    for a, b in zip(BY, BY[1:]):
        if a[0] >= f >= b[0]: t = (a[0] - f) / (a[0] - b[0]); return a[col_] + (b[col_] - a[col_]) * t
    return BY[0][col_] if f > BY[0][0] else BY[-1][col_]
belt = lambda x: at(x, 5)

# ---------------------------------------------------------------- cabin: thin shell with openings
CAB = [(f * HL, b * HW, zb, t * HW, zt) for f, b, zb, t, zt in M['cab']]
def cab_rings(d=0., deep=.10):
    out = []
    for i, (x, b, zb, t, zt) in enumerate(CAB):
        x2 = x - d * 1.6 if i == 0 else x + d * 1.6 if i == len(CAB) - 1 else x
        b2, t2, z2 = b - d, t - d * .9, zt - d
        out.append((x2, [(0, zb - deep), (b2, zb - deep), (b2, zb), (b2 + (t2 - b2) * .55, zb + (z2 - zb) * .60), (t2, z2 - .012), (t2 * .5, z2 + .012), (0, z2 + .018)]))
    return out
CR = {2: .7, 4: .7, 3: .2}
cab = loft('cabin', cab_rings(), CR, PAINT)
inner = loft('inner', cab_rings(.032, .60), CR, CABIN)
boolean(cab, inner)
def roof(x):
    for a, b in zip(CAB, CAB[1:]):
        if a[0] >= x >= b[0]: t = (a[0] - x) / (a[0] - b[0]); return a[4] + (b[4] - a[4]) * t
    return 0
def base(x):
    for a, b in zip(CAB, CAB[1:]):
        if a[0] >= x >= b[0]: t = (a[0] - x) / (a[0] - b[0]); return a[2] + (b[2] - a[2]) * t
def topw(x):
    for a, b in zip(CAB, CAB[1:]):
        if a[0] >= x >= b[0]: t = (a[0] - x) / (a[0] - b[0]); return a[3] + (b[3] - a[3]) * t
parts, glass = [], []
def side_window(x0, x1, m=.085):
    """Side glass between x0 (front) and x1 (rear), following the roof line above and the belt line below."""
    lo = lambda x: max(base(x), belt(x) - .01) + .030
    xs = [x0 + (x1 - x0) * i / 7 for i in range(8)]; ok = [x for x in xs if roof(x) - m > lo(x) + .035]
    top = [(x, roof(x) - m) for x in ok]; bot = [(ok[-1], lo(ok[-1])), (ok[0] + (.10 if ok[0] > x0 - .01 else .0), lo(ok[0]))]
    if ok[0] < x0 - .01: bot[-1] = (min(x0, ok[0] + .20), lo(ok[0]))
    return top + bot
f0, f1, f2, f3 = M['side']; P = .035
wins = [(f0 * HL, f1 * HL + P)]
if f2 is not None: wins += [(f1 * HL - P, f2 * HL + P * .7)]
if f3 is not None: wins += [((f2 if f2 is not None else f1) * HL - P * (.7 if f2 is not None else 1.3), f3 * HL)]
cuts = []
for a, b in wins:
    q = side_window(a, b)
    for s in (1, -1): cuts.append((q, 'y', *sorted((s * HW * .42, s * HW * 1.2)), (0, -s * .004, 0)))
def deck_window(a, b):
    a, b = a * HL, b * HL; ya, yb = topw(a) - .055, topw(b) - .055
    return [(a, -ya), (a, ya), ((a + b) / 2, (ya + yb) / 2 + .004), (b, yb), (b, -yb), ((a + b) / 2, -(ya + yb) / 2 - .004)]
cuts.append((deck_window(*M['ws']), 'z', .60, 2., (0, 0, -.004)))
if M['rw']: cuts.append((deck_window(*M['rw']), 'z', .60, 2., (0, 0, -.004)))
for k, (q, ax, a0, a1, sk) in enumerate(cuts): glass.append(inlay(cab, q, ax, a0, a1, GLASS, f'glass{k}', sk))
# black pillar / frame band around the side glass, then the openings themselves
xa, xb = f0 * HL + .02, min(b for a, b in wins) - .01
for s in (1, -1):
    band = side_window(xa, xb, .062)
    fr = inlay(cab, [(x, z - (.016 if i >= len(band) - 2 else 0)) for i, (x, z) in enumerate(band)], 'y', *sorted((s * HW * .42, s * HW * 1.2)), TRIM, 'frame', (0, s * .003, 0))
    for q, ax, a0, a1, _ in cuts:
        if ax == 'y' and a0 * s >= 0 and a1 * s >= 0: boolean(fr, prism(grow(q, .003), ax, a0, a1))
    parts.append(fr)
for q, ax, a0, a1, _ in cuts: boolean(cab, prism(grow(q, .004), ax, a0, a1, TRIM))
# interior tub, seats, dashboard, steering wheel
tx0, tx1 = CAB[1][0] + .10, (CAB[-2][0] if not G('mid') else CAB[3][0] - .25); tw = HW * .80
boolean(body, prism([(tx0, -tw), (tx0, tw), (tx1, tw * .92), (tx1, -tw * .92)], 'z', .30, 2., CABIN))
def seat(x, y, k=1., wide=.25):
    z = .36 if not SPORTY else .26; z += (M['H'] - 1.44) * .55 if not SPORTY else 0
    parts.append(plate([(x + .25, z), (x + .26, z + .12), (x + .20, z + .15), (x - .24, z + .11), (x - .26, z)], 'y', y - wide, y + wide, SEAT, .03, 'seat'))
    h = roof(x - .35) - .30 if roof(x - .35) else 1.0; h = min(h, z + .72)
    parts.append(plate([(x - .20, z + .08), (x - .38, h), (x - .47, h - .01), (x - .33, z + .06)], 'y', y - wide * .92, y + wide * .92, SEAT, .03, 'seatback'))
    parts.append(plate([(x - .39, h + .03), (x - .40, h + .17), (x - .47, h + .16), (x - .46, h + .02)], 'y', y - .11, y + .11, SEAT, .02, 'headrest'))
fx = CAB[2][0] - .42 if not G('mid') else CAB[2][0] - .30
for s in (1, -1): seat(fx, s * HW * .40)
if M['doors'] == 4: seat(fx - .88, 0, wide=HW * .66)
dz = belt(tx0) - .02
parts.append(plate([(tx0 + .02, dz - .36), (tx0 + .02, dz - .02), (tx0 - .16, dz + .02), (tx0 - .30, dz - .06), (tx0 - .28, dz - .34)], 'y', -tw * .98, tw * .98, CABIN, .02, 'dash'))
bpy.ops.mesh.primitive_torus_add(major_radius=.175, minor_radius=.016, major_segments=28, minor_segments=6, location=(tx0 - .40, HW * .40, dz - .05), rotation=(0, math.radians(66), 0))
o = bpy.context.object; o.data.materials.append(CABIN); bpy.ops.object.transform_apply(location=True, rotation=True); parts.append(shade(o, 50))
parts.append(beam((tx0 - .40, HW * .40 - .17, dz - .05), (tx0 - .40, HW * .40 + .17, dz - .05), .05, .02, CABIN))
parts.append(plate([(tx0 - .305, dz + .0), (tx0 - .29, dz + .13), (tx0 - .28, dz + .13), (tx0 - .29, dz)], 'y', -.15, .13, LENS, .004, 'screen'))

# ---------------------------------------------------------------- arches, cladding
def arc(cx, r, a0=-35, a1=215, step=10): return [(cx + r * math.cos(math.radians(a)), R + r * math.sin(math.radians(a))) for a in range(a0, a1 + 1, step)]
sill = at(0, 2)
if G('clad'):
    for s in (1, -1):
        rng = sorted((s * HW * .80, s * HW * 1.2))
        for cx in (WF, WR): parts.append(inlay(body, arc(cx, R + .105), 'y', *rng, TRIM, 'clad_arch', (0, s * .006, 0)))
        parts.append(inlay(body, [(WF, sill - .05), (WF, sill + .15), (WR, sill + .17), (WR, sill - .05)], 'y', *rng, TRIM, 'clad_sill', (0, s * .005, 0)))
claw = parts[-6:] if G('clad') else []
for s in (1, -1):
    for cx in (WF, WR):
        y = HW * .985 - M['ww'] - .045
        for ob in [body] + [c for c in claw]: boolean(ob, prism(arc(cx, R + .045), 'y', *sorted((s * y, s * 1.4))), check=ob is body)
        parts.append(shade(prism(arc(cx, R + .040), 'y', *sorted((s * (y - .02), s * y)), DARK), 30))

# ---------------------------------------------------------------- lamps and fascia (projected along x)
zt = at(HL * .955, 5); zb0 = at(HL * .97, 2)            # shoulder height and bottom of the nose
def fbox(y0, y1, z0, z1, cut=0.): return [(y0, z0), (y1, z0), (y1, z1), (y0, z1)]
def mir(q, s): return q if s > 0 else mirror(q)
def mir_yz(q, s): return q if s > 0 else [(-y, z) for y, z in q][::-1]
k = HW / .90
LA = {'slim': [(.45*k, zt - .085), (.90*k, zt - .055), (1.0*k, zt + .035), (.50*k, zt - .015)],
      'blade': [(.50*k, zt - .075), (.80*k, zt - .085), (1.0*k, zt + .045), (.86*k, zt + .035), (.55*k, zt - .025)],
      'split': [(.46*k, zt - .045), (.92*k, zt - .02), (1.0*k, zt + .035), (.50*k, zt - .005)]}[M['lamp']]
if SPORTY: LA = [(y, z + .02 + (.05 if y > .85 * k else 0)) for y, z in LA]
def strip(q, a, b, c, d):      # sub-quad of a lamp outline: a..b along, c..d up (first/last points inboard)
    lo0, lo1, hi1, hi0 = q[0], q[-3] if len(q) == 5 else q[1], q[-2] if len(q) == 4 else q[-2], q[-1]
    if len(q) == 5: lo1, hi1 = q[1], q[3]
    if len(q) == 4: lo1, hi1 = q[1], q[2]
    P2 = lambda u, v: tuple((lo0[i] * (1-u) + lo1[i] * u) * (1-v) + (hi0[i] * (1-u) + hi1[i] * u) * v for i in (0, 1))
    return [P2(a, c), P2(b, c), P2(b, d), P2(a, d)]
xf0, xf1 = HL * .70, HL + .2
pockets = []
for s in (1, -1):
    parts.append(inlay(body, mir_yz(LA, s), 'x', xf0, xf1, LENS, 'lamp', (-.006, 0, 0))); pockets.append(mir_yz(grow(LA, .004), s))
    parts.append(inlay(body, mir_yz(strip(LA, .03, .96, .70, .90), s), 'x', xf0, xf1, LED, 'led', (-.002, 0, 0)))
    if M['lamp'] == 'slim':
        for a in (.12, .40): parts.append(inlay(body, mir_yz(strip(LA, a, a + .20, .16, .56), s), 'x', xf0, xf1, LED, 'led', (-.003, 0, 0)))
    if M['lamp'] == 'blade': parts.append(inlay(body, mir_yz(strip(LA, .10, .55, .15, .45), s), 'x', xf0, xf1, LED, 'led', (-.003, 0, 0)))
    if M['lamp'] == 'split':
        q = [(.56*k, zt - .20), (.76*k, zt - .19), (.78*k, zt - .10), (.58*k, zt - .11)]
        parts.append(inlay(body, mir_yz(q, s), 'x', xf0, xf1, LENS, 'lamp', (-.006, 0, 0))); pockets.append(mir_yz(grow(q, .004), s))
        for a in (.10, .55): parts.append(inlay(body, mir_yz(strip(q, a, a + .34, .22, .78), s), 'x', xf0, xf1, LED, 'led', (-.003, 0, 0)))
gz = zt - .06
SL = []     # slats across an opening: (half width, z)
OPEN = {'wide': [[(-.40, gz - .15), (-.46, gz + .005), (.46, gz + .005), (.40, gz - .15)]],
        'hex': [[(-.34, gz - .19), (-.46, gz - .09), (-.40, gz), (.40, gz), (.46, gz - .09), (.34, gz - .19)]],
        'bars': [[(-.44, gz - .20), (-.48, gz), (.48, gz), (.44, gz - .20)]],
        'twin': [[(s * .05, gz - .13), (s * .30, gz - .13), (s * .36, gz - .02), (s * .05, gz - .01)] for s in (1, -1)],
        'none': [], 'super': []}[M['grille']]
low = zb0 + .075
LOW = [[(-.56, low), (-.50, low + .085), (.50, low + .085), (.56, low)]] if not SPORTY else \
      [[(s * .30, low - .02), (s * .27, low + .05), (s * .40, low + .15), (s * .80, low + .17), (s * .84, low + .10), (s * .76, low - .03)] for s in (1, -1)] + [[(-.23, low - .02), (-.20, low + .07), (.20, low + .07), (.23, low - .02)]]
for q in OPEN + LOW:
    q = [(y * k, z) for y, z in q]; z0, z1 = min(z for _, z in q), max(z for _, z in q); y0, y1 = min(y for y, _ in q), max(y for y, _ in q)
    n = max(1, round((z1 - z0) / .036))
    grid = [fbox(y0 + .004, y1 - .004, z0 + (z1 - z0) * (i + .35) / n, z0 + (z1 - z0) * (i + .65) / n) for i in range(n)]
    src = inlay(body, grow(q, -.004), 'x', xf0, xf1, TRIM, 'src')
    for g in grid: parts.append(inlay(src, g, 'x', xf0, xf1, BRIGHT if G('chrome') and q in [[(y * k, z) for y, z in p] for p in OPEN] else TRIM, 'slat', (-.016, 0, 0)))
    bpy.data.objects.remove(src)
    if q in [[(y * k, z) for y, z in p] for p in OPEN] and M['grille'] in ('wide', 'bars', 'hex'):
        rim_ = inlay(body, grow(q, .016), 'x', xf0, xf1, BRIGHT if G('chrome') else TRIM, 'grille_frame', (.003, 0, 0)); boolean(rim_, prism(q, 'x', xf0 - .3, xf1 + .3)); parts.append(rim_)
rest = [[(y * k, z) for y, z in q] for q in OPEN + LOW]
for q in rest: # recess: 9 cm deep pocket following the nose
    boolean(body, prism(q, 'x', HL * .90 - .10, xf1))
# rear lamps
zr = at(-HL * .97, 5)
TA = {'wrap': [(.40*k, zr - .115), (.98*k, zr - .10), (.99*k, zr - .005), (.42*k, zr - .03)],
      'bar': [(.50*k, zr - .095), (.98*k, zr - .09), (.99*k, zr - .005), (.50*k, zr - .035)],
      'slim': [(.42*k, zr - .10), (.94*k, zr - .085), (.97*k, zr - .02), (.40*k, zr - .055)]}[M['tail']]
rear_p = []
xr0, xr1 = -HL - .2, -HL * .80
for s in (1, -1):
    parts.append(inlay(body, mir_yz(TA, s), 'x', xr0, xr1, LENS, 'tail_lens', (.006, 0, 0))); rear_p.append(mir_yz(grow(TA, .004), s))
    parts.append(inlay(body, mir_yz(strip(TA, .03, .97, .62, .88), s), 'x', xr0, xr1, TAIL, 'tail_led', (.002, 0, 0)))
    for a in (.05, .36, .67): parts.append(inlay(body, mir_yz(strip(TA, a, a + .27, .14, .46), s), 'x', xr0, xr1, TAIL if a != .36 else AMBER, 'tail_led', (.003, 0, 0)))
if M['tail'] == 'bar':
    q = [(-.50*k, zr - .075), (.50*k, zr - .075), (.50*k, zr - .045), (-.50*k, zr - .045)]
    parts.append(inlay(body, q, 'x', xr0, xr1, TAIL, 'tail_bar', (.002, 0, 0))); rear_p.append(grow(q, .003))
for q in pockets: boolean(body, prism(q, 'x', xf0, xf1))
for q in rear_p: boolean(body, prism(q, 'x', xr0, xr1))
# lower rear valance with exhaust or reflector strips; number plates (blank)
zv = at(-HL * .97, 2)
q = [(-.70*k, zv - .12), (-.62*k, zv + .11), (.62*k, zv + .11), (.70*k, zv - .12)]
parts.append(inlay(body, q, 'x', xr0, -HL * .86, TRIM, 'valance', (-.004, 0, 0)))
if SPORTY:
    for y in (-.45, -.22, 0, .22, .45): parts.append(plate([(-HL * .86, zv - .10), (-HL * .985, zv + .04), (-HL * 1.0, zv - .02), (-HL * .97, zv - .13)], 'y', y * k - .007, y * k + .007, TRIM, .002, 'fin'))
if ID != 'ev':
    for s in (1, -1):
        for dy in ((.50, .60) if SPORTY else (.52,)):
            bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=.040, depth=.12, location=(-HL + .075, s * dy * k, zv + .015), rotation=(0, math.pi / 2, 0)); o = bpy.context.object
            o.data.materials.append(BRIGHT); bpy.ops.object.transform_apply(location=True, rotation=True)
            boolean(o, prism([(s * dy * k + .033 * math.cos(a * math.pi / 8), zv + .015 + .033 * math.sin(a * math.pi / 8)) for a in range(16)], 'x', -HL - .2, -HL + .12)); parts.append(shade(o, 35))
for s in (1, -1): parts.append(inlay(body, [(s * y, z) for y, z in ((.66*k, zv + .15), (.84*k, zv + .16), (.84*k, zv + .18), (.66*k, zv + .17))][::s], 'x', xr0, -HL + .13, TAIL, 'reflector', (-.002, 0, 0)))
parts.append(plate(fbox(-.19, .19, zr - .27, zr - .13), 'x', -HL - .012, -HL + .03, PLATE, .003, 'plate_r'))
parts.append(plate(fbox(-.19, .19, low + .075, low + .175) if not SPORTY else fbox(-.17, .17, low + .085, low + .165), 'x', HL - .02, HL + .010, PLATE, .003, 'plate_f'))

# ---------------------------------------------------------------- shut lines, handles, mirrors, roof, extras
xh = CAB[0][0]
def ln(path, axis, a0, a1): groove(body, path, axis, a0, a1)
hd = [(xh - .02, .74 * HW), (HL * .72, .70 * HW), (HL * .88, .50 * HW), (HL * .90, 0)]
for s in (1, -1): ln([(x, s * y) for x, y in hd], 'z', zt - .06, 2.)
if G('trunk'):
    for s in (1, -1): ln([(-HL * .80, s * .70 * HW), (-HL * .955, s * .66 * HW)], 'z', zr - .05, 2.)
if not SPORTY or G('trunk'): ln([(-.62 * HW, zr - .30), (-.66 * HW, zr - .125)], 'x', xr0, xr1); ln([(.62 * HW, zr - .30), (.66 * HW, zr - .125)], 'x', xr0, xr1); ln([(-.62 * HW, zr - .30), (.62 * HW, zr - .30)], 'x', xr0, xr1)
df, dm = f0 * HL + .06, f1 * HL
dr = (f2 * HL - .10) if f2 is not None else None
for s in (1, -1):
    rng = sorted((s * HW * .90, s * HW * 1.2)); b0 = sill + (.17 if G('clad') else .075); hi = belt(dm) + .05
    ln([(df, hi), (df + .02, .55), (df - .04, b0), (dm + .02, b0), (dm, hi)], 'y', *rng)
    if dr is not None: ln([(dm + .02, b0), (WR + R + .10, b0), (WR + R + .035, R + .26), (dr - .02, hi)], 'y', *rng)
    hz = belt(dm) - .115
    for hx in ([dm + .16] + ([dr + .20] if dr is not None else [])):
        hy = at(hx, 1) * HW * (.985 if not SPORTY else .965)
        if G('flush'): parts.append(inlay(body, [(hx - .10, hz - .012), (hx + .10, hz - .012), (hx + .10, hz + .012), (hx - .10, hz + .012)], 'y', *rng, TRIM, 'handle', (0, s * .002, 0)))
        else: parts.append(beam((hx - .10, s * (hy + .006), hz), (hx + .10, s * (hy + .006), hz), .030, .024, PAINT if not G('chrome') else BRIGHT, bw=.006))
    # mirror on the door
    mx = f0 * HL - .10; mz = belt(mx) + .10; my = HW * (.93 if not SPORTY else .90)
    parts.append(beam((mx, s * (my - .06), mz - .075), (mx - .01, s * (my + .10), mz - .02), .07, .022, TRIM))
    bm = bmesh.new(); f = [(-.075, -.055), (.115, -.045), (.11, .055), (-.06, .060)]; b = [(-.05, -.035), (.075, -.03), (.07, .035), (-.04, .038)]
    v0 = [bm.verts.new((mx - .055, s * (my + .13 + y), mz + z)) for y, z in f]; v1 = [bm.verts.new((mx + .075, s * (my + .12 + y), mz + z)) for y, z in b]
    bm.faces.new(v0); bm.faces.new(v1)
    for i in range(4): bm.faces.new((v0[i], v0[(i+1) % 4], v1[(i+1) % 4], v1[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); parts.append(bevel(to_obj('mirror', bm, [PAINT]), .016, 3))
    parts.append(plate([(s * (my + .13 + y * .88), mz + z * .86) for y, z in f], 'x', mx - .062, mx - .054, LENS, .001, 'mirror_glass'))
    if s < 0:   # fuel flap or charge port
        c = (WR - .12, belt(WR) - .16); parts_ = [(c[0] + .075 * math.cos(a * math.pi / 8), c[1] + .065 * math.sin(a * math.pi / 8)) for a in range(17)]
        if not SPORTY: ln(parts_, 'y', *rng)
    if G('scoop'):
        sx = f1 * HL - .22; q = [(sx, .42), (sx - .30, .40), (sx - .36, .52), (sx - .30, .68), (sx - .12, .66)]
        boolean(body, prism(q, 'y', *sorted((s * HW * .80, s * HW * 1.3)))); parts.append(beam((sx - .13, s * HW * .95, .42), (sx - .20, s * HW * .95, .67), .05, .012, TRIM, up=(0, 1, 0)))
    if SPORTY:
        sk = [(WF - R - .08, .86 * HW), (WF - R - .10, .985 * HW), (WR + R + .10, 1.0 * HW), (WR + R + .08, .86 * HW)]
        parts.append(plate(sk if s > 0 else mirror(sk), 'z', sill - .025, sill + .005, TRIM, .004, 'skirt'))
        q = [(HL * .60 + .0, HW * .26), (HL * .50, HW * .34), (HL * .47, HW * .50), (HL * .53, HW * .48)]
        if ID == 'coupe': boolean(body, prism([(x, s * y) for x, y in q][::s], 'z', at(HL * .5, 6) - .10, 1.4))
if SPORTY:
    nose = [(HL + .02, 0), (HL - .02, .35 * HW), (HL - .13, .72 * HW), (HL - .32, .95 * HW), (HL - .46, .96 * HW), (HL - .46, 0)]
    parts.append(plate(nose + [(x, -y) for x, y in nose[-2:0:-1]], 'z', zb0 - .045, zb0 - .025, TRIM, .004, 'splitter'))
else:
    parts.append(inlay(body, [(-.80*k, zb0 - .10), (-.74*k, zb0 + .055), (.74*k, zb0 + .055), (.80*k, zb0 - .10)], 'x', HL * .80, xf1, TRIM, 'lip', (.004, 0, 0)))
if G('rails'):
    for s in (1, -1):
        x0, x1 = CAB[2][0] - .10, CAB[5][0] + .12; mid = (x0 + x1) / 2
        z0, z1, zm = roof(x0) + .030, roof(x1) + .034, M['H'] + .035; y0, y1 = topw(x0) - .06, topw(x1) - .06
        pt = lambda u: (x0 + (x1 - x0) * u, s * (y0 + (y1 - y0) * u), (z0 + (z1 - z0) * u) + (zm - (z0 + z1) / 2) * 4 * u * (1 - u) * .8)
        for i in range(8): parts.append(beam(pt(i / 8), pt((i + 1) / 8 + .004), .030, .024, TRIM, bw=.006))
        for u in (.0, .97): p = pt(u); parts.append(beam((p[0], p[1], p[2] - .05), (p[0] + .001, p[1], p[2]), .05, .028, TRIM, up=(1, 0, 0), bw=.004))
if G('spoiler'):
    x = CAB[5][0]; z = roof(x)
    parts.append(plate([(x + .16, roof(x + .16) + .005), (x - .12, z + .010), (x - .19, z - .025), (x - .10, z - .04), (x + .10, z - .02)], 'y', -topw(x) * .97, topw(x) * .97, PAINT, .010, 'spoiler'))
    parts.append(plate([(x - .18, z - .036), (x - .192, z - .022), (x - .196, z - .026), (x - .186, z - .040)], 'y', -.16, .16, TAIL, .001, 'stop'))
if ID != 'super':
    x = (M['rw'][0] + .05) * HL if not G('spoiler') else CAB[5][0] + .25
    parts.append(plate([(x + .09, roof(x + .09) + .012), (x - .05, roof(x - .05) + .075), (x - .075, roof(x - .075) + .070), (x - .07, roof(x - .07) + .0)], 'y', -.014, .014, PAINT, .006, 'antenna'))
if G('duck'):
    x = -HL * .93; z = at(x, 7); parts.append(plate([(x + .20, z + .004), (x - .06, z + .060), (x - .10, z + .055), (x - .04, z - .02), (x + .14, z - .03)], 'y', -.72 * HW, .72 * HW, PAINT, .010, 'duck'))
if G('wing'):
    x = -HL * .86; z = at(x, 7) + (.17 if ID == 'coupe' else .18)
    parts.append(plate([(x + .16, z), (x + .06, z + .024), (x - .15, z + .036), (x - .15, z + .028), (x + .06, z - .004)], 'y', -.84 * HW, .84 * HW, TRIM, .004, 'wing'))
    for s in (1, -1):
        parts.append(plate([(x + .15, z - .05), (x + .15, z + .03), (x - .17, z + .065), (x - .17, z - .03)], 'y', *sorted((s * .84 * HW, s * .853 * HW)), TRIM, .003, 'endplate'))
        parts.append(plate([(x + .10, z - .26), (x + .04, z + .004), (x - .06, z + .01), (x - .02, z - .26)], 'y', *sorted((s * .42 * HW, s * .435 * HW)), TRIM, .003, 'strut'))
if G('louvre'):
    a, b = CAB[3][0] - .28, CAB[6][0] + .06; q = [(a, -.36 * HW), (b, -.28 * HW), (b, .28 * HW), (a, .36 * HW)]
    boolean(cab, prism(q, 'z', .60, 2.)); boolean(body, prism(grow(q, -.02), 'z', .60, 2.))
    for i in range(6):
        t = (i + .15) / 6; x = a + (b - a) * t; w = (.36 - .08 * t) * HW - .012; z = roof(x) + .004
        sl = plate([(x, z), (x - .115, z - .020), (x - .115, z - .028), (x, z - .010)], 'y', -w, w, TRIM, .002, 'slat'); parts.append(sl)
# wipers
wx = M['ws'][0] * HL
for y in (.42, -.10): parts.append(beam((wx + .005, y * HW, roof(wx) + .012), (wx - .10, (y - .48) * HW, roof(wx - .10) + .022), .016, .010, TRIM, bw=.002))
shade(body, 30); shade(cab, 30)

# ---------------------------------------------------------------- wheels
def wheel(name, width, x, s):
    hw = width / 2; rim = R * (.735 if SPORTY else .70); obs = []
    def lathe(prof, m, steps=36):
        bm = bmesh.new(); vs = [bm.verts.new((r, y, 0)) for r, y in prof]; es = [bm.edges.new(p) for p in zip(vs, vs[1:])]
        bmesh.ops.spin(bm, geom=vs + es, axis=(0, 1, 0), cent=(0, 0, 0), angle=2 * math.pi, steps=steps, use_merge=True)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); obs.append(shade(to_obj('w', bm, [m]), 40))
    lathe([(rim, -hw + .01), (R - .035, -hw), (R - .006, -hw + .03), (R, -hw + .05), (R, -.012), (R - .008, -.008), (R - .008, .008), (R, .012), (R, hw - .05), (R - .006, hw - .03), (R - .035, hw), (rim, hw - .01)], TIRE)
    lathe([(rim + .001, hw - .008), (rim + .001, hw + .002), (rim - .012, hw + .002), (rim - .018, hw - .02), (rim - .024, -hw + .02), (rim, -hw + .02)], RIM)
    lathe([(.001, -.012), (rim - .045, -.012), (rim - .045, .012), (.08, .012), (.001, .012)], DISC, 28)
    lathe([(.001, hw - .020), (.034, hw - .020), (.058, hw - .036), (.066, .0)], RIM, 18)
    Q = lambda r, a, y: (r * math.cos(a), y, r * math.sin(a)); st = M['wheel']
    def spoke(r0, a0, y0, r1, a1, y1, w, t=.022): obs.append(beam(Q(r0, a0, y0), Q(r1, a1, y1), w, t, RIM, up=(0, 1, 0), bw=.004))
    yi, yo = hw - .036, hw - .010
    if st == 'ten':
        for i in range(10): spoke(.045, i * math.pi / 5, yi, rim - .008, i * math.pi / 5 + (.05 if i % 2 else -.05), yo, .024)
    elif st == 'five':
        for i in range(5):
            a = i * 2 * math.pi / 5 + math.pi / 2
            for e in (-1, 1): spoke(.045, a + e * .30, yi, rim - .008, a + e * .17, yo, .030)
    elif st == 'twin':
        for i in range(7):
            a = i * 2 * math.pi / 7
            for e in (-1, 1): spoke(.05, a, yi, rim - .008, a + e * .15, yo, .019)
    else:   # aero cover: a turbine disc with seven slots
        lathe([(.03, hw - .018), (rim - .055, hw - .022), (rim - .055, hw - .030), (.03, hw - .030)], RIM, 28)
        for i in range(7): a = i * 2 * math.pi / 7; spoke(rim - .085, a, yo - .012, rim - .006, a + .16, yo, .060, .012)
        for i in range(7): a = i * 2 * math.pi / 7; obs.append(beam(Q(.06, a, hw - .017), Q(rim - .07, a + .22, hw - .018), .016, .006, TIRE, up=(0, 1, 0), bw=.001))
    for i in range(5): a = i * 2 * math.pi / 5 + .3; obs.append(beam(Q(.030, a, hw - .030), Q(.030, a, hw - .010), .010, .010, BRIGHT, up=(1, 0, 0), bw=.001))
    w = join(name, obs)
    c = plate([(rim * .64 * math.cos(math.radians(d)), rim * .64 * math.sin(math.radians(d))) for d in range(115, 166, 10)] +
              [((rim - .03) * math.cos(math.radians(d)), (rim - .03) * math.sin(math.radians(d))) for d in range(165, 114, -10)], 'y', -.03, .035, CAL, .006, name + '_caliper')
    if s < 0:
        for o in (w, c): o.data.transform(Matrix.Scale(-1, 4, (0, 1, 0))); o.data.flip_normals()
    for o in (w, c): o.location = (x, s * (HW * .985 - hw), R)
for s, t in ((1, 'L'), (-1, 'R')): wheel('wheel_F' + t, M['ww'], WF, s); wheel('wheel_R' + t, M['ww'], WR, s)

for o in parts + glass: bake(o)
if 'stats' in SHOTS:
    import collections; c = collections.Counter()
    for o in scene.objects:
        if o.type == 'MESH': c[o.name.split('.')[0]] += sum(len(f.vertices) - 2 for f in o.data.polygons)
    print('STATS', c.most_common(16)); SHOTS.remove('stats')
gl = join('glass', glass); shell = join('shell', [body, cab] + parts)
bb = [shell.matrix_world @ v.co for v in shell.data.vertices]
print('TRIS', ID, tri_count(), 'SIZE', [round(max(v[i] for v in bb) - min(v[i] for v in bb), 3) for i in range(3)])
if 'glb' in SHOTS: far_copy(); export(f'{OUT}/{ID}.glb')
studio(OUT, [n for n in SHOTS], SAMPLES)
import shutil
for n in SHOTS:
    if os.path.exists(f'{OUT}/{n}.png'): shutil.move(f'{OUT}/{n}.png', f'{OUT}/{ID}-{n}.png')

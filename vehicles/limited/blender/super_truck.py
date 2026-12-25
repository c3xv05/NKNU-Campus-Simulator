# 超級卡車: flat stainless panels meeting in crisp edges, one roof peak, ribbed bed cover, full-width light bars.
# Run:  python -I super_truck.py -- <out_dir> super-truck [glb,front,side,rear,top,low] [samples]
import os, sys, shutil
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'blender'))
from carbuild import *

A = sys.argv[sys.argv.index('--') + 1:]
OUT, ID = A[0], 'super-truck'; SHOTS = A[2].split(',') if len(A) > 2 else ['front']; SAMPLES = int(A[3]) if len(A) > 3 else 12
os.makedirs(OUT, exist_ok=True)
HL, HW, R, WW = 2.84, 1.015, .43, .31; WF, WR = HL - 1.04, -HL + 1.02
STEEL = material('paint', 'b4b7b8', .34, .8); STEEL2 = material('seam_bright', 'a3a6a8', .36, .9)
GLASS = material('glass', '10171c', .05, .1, 0., alpha=.55); LENS = material('lens', '15181c', .08, .3, 1.); TRIM = material('trim', '1a1c1e', .72)
BRIGHT = material('bright', 'c4c7ca', .22, 1.); RIM = material('rim', '2c2f33', .4, .6); TIRE = material('tire', '141416', .85); DISC = material('disc', '6f7277', .35, 1.); CAL = material('caliper', '55595e', .4)
LED = material('led', 'ffffff', .1, emit='f8f5ec', estr=4); TAIL = material('tail', '7a0f0c', .2, emit='e01c12', estr=2.2); PLATE = material('plate', 'e8e8e2', .5)
SEAT = material('seat', 'b4b2ac', .85); SHELF = material('shelf', '8f8e8a', .85);   # as in the first-person cabin (vehicles/cabin/limited-cabin.js)
CABIN = material('cabin', '26282b', .9)

# x, sill z, belt z, top z, half widths at sill / belt / top
SEC = [(HL, .50, 1.00, 1.012, .885, .945, .87), (HL - .20, .40, 1.035, 1.075, .925, .985, .90), (HL - .92, .34, 1.09, 1.25, .960, 1.0, .86), (HL - 2.38, .34, 1.14, 1.79, .965, 1.0, .64),
       (HL - 3.66, .34, 1.20, 1.55, .960, 1.0, .73), (-HL + .06, .38, 1.27, 1.285, .945, 1.0, .85), (-HL, .48, 1.25, 1.265, .915, .975, .84)]
def sec(x):
    for a, b in zip(SEC, SEC[1:]):
        if a[0] >= x >= b[0]: t = (a[0] - x) / (a[0] - b[0]); return [p + (q - p) * t for p, q in zip(a, b)]
def hull(name, secs, m, d=0.):
    bm = bmesh.new(); rs = []
    for x, s, b, t, ws, wb, wt in secs: rs.append([bm.verts.new((x, y * HW - math.copysign(d, y) if y else 0, z)) for y, z in ((ws, s + d), (wb, b), (wt, t - d), (-wt, t - d), (-wb, b), (-ws, s + d))])
    for a, b in zip(rs, rs[1:]):
        for i in range(6): j = (i + 1) % 6; bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(rs[0]); bm.faces.new(rs[-1][::-1]); bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) == 4])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return to_obj(name, bm, [m])
parts, glass = [], []
body = hull('body', SEC, STEEL)
bevel(body, .010, 2); bake(body)
top = lambda x: sec(x)[3]; belt = lambda x: sec(x)[2]
def on_side(x, f): s = sec(x); return (x, s[2] + (s[3] - s[2]) * f)
x0, xp, xr = SEC[2][0], SEC[3][0], SEC[4][0]

# ---- openings: windscreen running into the glass roof, two side windows per side, small light in front of the tail
def top_q(a, b, m): return [(a, -sec(a)[6] * HW + m), (a, sec(a)[6] * HW - m), (b, sec(b)[6] * HW - m), (b, -sec(b)[6] * HW + m)]
tops = [top_q(x0 - .05, xp + .02, .045), top_q(xp - .02, xr + .04, .045)]
sides = [[(x0 - .22, belt(x0 - .22) + .030), on_side(x0 - .44, .60), on_side(xp + .04, .885), (xp + .04, belt(xp + .04) + .030)],
         [(xp - .04, belt(xp - .04) + .030), on_side(xp - .04, .885), on_side(xr + .22, .80), (xr + .10, belt(xr + .10) + .030)]]
cuts = [(q, 'z', 1.0, 2.1, (0, 0, -.003)) for q in tops] + [(q[::s], 'y', *sorted((s * HW * .5, s * HW * 1.2)), (0, -s * .003, 0)) for q in sides for s in (1, -1)]
band = [(x0 - .10, belt(x0 - .10) + .008), on_side(x0 - .40, .74), on_side(xp, .955), on_side(xr + .16, .90), (xr + .02, belt(xr + .02) + .008)]
src = dup(body, 'src')
cav = [(x, .52, b, t, ws, wb, wt) for x, _, b, t, ws, wb, wt in (sec(x0 + .02), SEC[2], SEC[3], SEC[4], sec(xr - .02))]
boolean(body, hull('cavity', cav, CABIN, .040))
for q, ax, a0, a1, sk in cuts: glass.append(inlay(src, q, ax, a0, a1, GLASS, 'glass', sk))
for s in (1, -1):
    fr = inlay(src, band[::s], 'y', *sorted((s * HW * .5, s * HW * 1.2)), TRIM, 'frame', (0, s * .002, 0))
    for q, ax, a0, a1, _ in cuts[2:]:
        if a0 * s > 0 or a1 * s > 0: boolean(fr, prism(q, ax, a0, a1), check=False)
    parts.append(fr)
for q, ax, a0, a1, _ in cuts: boolean(body, prism(grow(q, .003), ax, a0, a1, TRIM), check=False)
bpy.data.objects.remove(src)
bmr = lambda a, b, w, h, m: parts.append(beam(a, b, w, h, m, bw=.002))
bmr((xp, -.60 * HW, top(xp) - .012), (xp, .60 * HW, top(xp) - .012), .05, .016, TRIM)
bmr((x0 - .05, -.55, top(x0 - .05) + .012), (x0 - .10, .62, top(x0 - .10) + .014), .030, .014, TRIM)      # single long wiper

# ---- cabin: benches, slab dashboard with a wide screen, squared wheel
def seat(x, y, w):
    parts.append(plate([(x + .27, .72), (x + .28, .84), (x + .20, .88), (x - .24, .84), (x - .26, .72)], 'y', y - w, y + w, SEAT, .03, 'seat'))
    parts.append(plate([(x - .20, .80), (x - .36, 1.32), (x - .46, 1.31), (x - .34, .78)], 'y', y - w * .94, y + w * .94, SEAT, .03, 'seatback'))
    parts.append(plate([(x - .37, 1.34), (x - .38, 1.47), (x - .45, 1.46), (x - .44, 1.33)], 'y', y - .12, y + .12, SEAT, .02, 'headrest'))
for s in (1, -1): seat(.62, s * .42, .26)
seat(-.30, 0, .70)
parts.append(plate([(x0 - .10, .74), (x0 - .10, 1.09), (x0 - .52, 1.13), (x0 - .56, 1.07), (x0 - .52, .80)], 'y', -.86, .86, SHELF, .012, 'dash'))
parts.append(plate([(x0 - .565, 1.06), (x0 - .55, 1.25), (x0 - .54, 1.25), (x0 - .555, 1.06)], 'y', -.19, .19, LENS, .004, 'screen'))
o = beam((x0 - .68, .26, 1.14), (x0 - .68, .60, 1.14), .26, .03, CABIN); parts.append(o)
boolean(body, prism([(1.5, -.88), (1.5, .88), (-.60, .88), (-.60, -.88)], 'z', .60, 1.0, CABIN))

# ---- bed cover: framed panel of narrow slats
a, b = xr - .05, -HL + .16
N = 26
for i in range(N):
    xa, xb = a + (b - a) * (i + .10) / N, a + (b - a) * (i + .90) / N; w = sec((xa + xb) / 2)[6] * HW - .060
    parts.append(plate([(xa, top(xa) + .001), (xb, top(xb) + .001), (xb, top(xb) + .010), (xa, top(xa) + .010)], 'y', -w, w, TRIM, .002, 'slat'))
for s in (1, -1): bmr((a, s * (sec(a)[6] * HW - .040), top(a) + .001), (b, s * (sec(b)[6] * HW - .040), top(b) + .001), .022, .016, TRIM)

# ---- lower cladding, trapezoid arches, wheel wells
OUTQ = [(-.66, .30), (-.55, .84), (-.34, .99), (.34, .99), (.55, .84), (.66, .30)]; INQ = [(-.525, .30), (-.445, .775), (-.265, .895), (.265, .895), (.445, .775), (.525, .30)]
at_ = lambda q, cx: [(cx + x, z) for x, z in q][::-1]
for s in (1, -1):
    r_ = sorted((s * HW * .80, s * HW * 1.2))
    parts.append(inlay(body, [(HL - .30, .30), (HL - .30, .46), (-HL + .30, .50), (-HL + .30, .30)][::-1], 'y', *r_, TRIM, 'sill', (0, s * .010, 0)))
    ar = [prism(at_(OUTQ, cx), 'y', *sorted((s * HW * .86, s * (HW + .006))), TRIM, 'arch') for cx in (WF, WR)]
    for o in ar: bevel(o, .010, 2); bake(o)
    parts += ar
    for cx in (WF, WR):
        yi = HW - WW - .07
        for ob in [body] + parts[-3:]: boolean(ob, prism(at_(INQ, cx), 'y', *sorted((s * yi, s * 1.5))), check=False)
        parts.append(prism(at_(INQ, cx), 'y', *sorted((s * (yi - .02), s * yi)), DARK))
        bmr((cx - .50, s * (HW - .02), .335), (cx - .54, s * (HW - .02), .335), .02, .05, TRIM)
parts.append(plate([(HL - .50, .31), (HL - .50, .36), (-HL + .55, .36), (-HL + .55, .31)], 'y', -.62, .62, TRIM, .004, 'floor'))

# ---- front: light bar in a dark slot, black bumper with recessed lamps and skid plate
bar = lambda z0, z1, w=.90: [(-w * HW, z0), (w * HW, z0), (w * HW, z1), (-w * HW, z1)]
def slot(q, x0_, x1_, d, lens, led):
    parts.append(inlay(body, q, 'x', x0_, x1_, lens, 'slot', (d * .006, 0, 0)))
    ys = [y for y, _ in q]; zs = [z for _, z in q]; m = (min(zs) + max(zs)) / 2; h = (max(zs) - min(zs)) * .22
    parts.append(inlay(body, [(min(ys) + .02, m - h), (max(ys) - .02, m - h), (max(ys) - .02, m + h), (min(ys) + .02, m + h)], 'x', x0_, x1_, led, 'led', (d * .002, 0, 0)))
    boolean(body, prism(grow(q, .002), 'x', x0_, x1_), check=False)
slot(bar(.935, .985, .925), HL - .30, HL + .3, -1, LENS, LED)
slot(bar(1.175, 1.240, .95), -HL - .3, -HL + .30, 1, LENS, TAIL)
BF = [(HL - .34, .33), (HL - .02, .37), (HL + .035, .46), (HL + .035, .60), (HL - .02, .665), (HL - .34, .68)]
def bumper(pf, s_):
    y0_, y1_ = -1.012 * HW, 1.012 * HW
    o = prism(pf[::s_], 'y', y0_, y1_, TRIM, 'bumper')
    for s in (1, -1):   # swept corners
        q = [(s_ * (HL + .08), s * .885 * HW), (s_ * (HL + .3), s * .80 * HW), (s_ * (HL + .3), s * 1.3), (s_ * (HL - .20), s * 1.3), (s_ * (HL - .20), s * 1.012 * HW)]
        boolean(o, prism(q if s * s_ < 0 else q[::-1], 'z', 0, 1.), check=False)
    bevel(o, .012, 2); bake(o); return o
bf = bumper(BF, 1); BR = [(-x, z + .03) for x, z in BF]; br = bumper(BR, -1)
for s in (1, -1):
    q = [(s * .50, .50), (s * .80, .50), (s * .80, .60), (s * .50, .60)][::s]
    parts.append(inlay(bf, q, 'x', HL - .3, HL + .3, LENS, 'lamp', (-.02, 0, 0)))
    for y in (.555, .650, .745): parts.append(inlay(bf, [(s * y + d * .036, z) for d, z in ((-1, .525), (1, .525), (1, .575), (-1, .575))], 'x', HL - .3, HL + .3, LED, 'led', (-.017, 0, 0)))
    boolean(bf, prism(grow(q, .002), 'x', HL - .3, HL + .3), check=False)
    parts.append(plate([(HL + .02, .36), (HL + .045, .43), (HL + .010, .44), (HL - .02, .37)], 'y', *sorted((s * .30, s * .36)), BRIGHT, .006, 'hook'))
    bmr((-HL - .032, s * .40, .52), (-HL - .032, s * .86, .52), .012, .020, TAIL)
parts += [bf, br, plate([(HL - .30, .31), (HL + .02, .385), (HL + .01, .40), (HL - .30, .335)], 'y', -.56, .56, BRIGHT, .003, 'skid'),
          plate([(-.19, .72), (.19, .72), (.19, .87), (-.19, .87)], 'x', -HL - .02, -HL + .06, PLATE, .003, 'plate_r'), plate([(-.17, .48), (.17, .48), (.17, .57), (-.17, .57)], 'x', HL + .03, HL + .042, PLATE, .003, 'plate_f')]

# ---- shut lines: doors, frunk, tailgate, charge flap; flush door buttons
for s in (1, -1):
    r_ = sorted((s * HW * .90, s * HW * 1.2)); g = lambda p: groove(body, p, 'y', *r_, .008)
    g([(x0 - .12, belt(x0 - .12)), (x0 - .10, .50)]); g([(xp, belt(xp)), (xp, .50)]); g([(xr + .06, belt(xr + .06)), (xr + .10, .62), (xr + .26, .50)])
    g([(x0 - .10, .50), (xr + .26, .50)])
    for x in (xp + .10, xr + .20): parts.append(plate([(x, belt(x) - .075), (x + .05, belt(x) - .075), (x + .05, belt(x) - .045), (x, belt(x) - .045)], 'y', *sorted((s * HW * .97, s * HW * .990)), TRIM, .003, 'button'))
    groove(body, [(x0 + .04, s * sec(x0)[6] * HW * .985), (HL - .16, s * .885 * HW)], 'z', 1.0, 1.4, .008)
    groove(body, [(s * .80 * HW, 1.16), (s * .80 * HW, .62)], 'x', -HL - .2, -HL + .2, .008)
    # mirrors: folded triangular housings on a flat arm
    mx = x0 - .30; my = sec(mx)[5] * HW
    bmr((mx, s * (my - .05), belt(mx) + .035), (mx - .02, s * (my + .10), belt(mx) + .055), .05, .020, TRIM)
    parts.append(plate([(s * (my + .06), belt(mx) + .035), (s * (my + .25), belt(mx) + .095), (s * (my + .24), belt(mx) + .185), (s * (my + .07), belt(mx) + .150)][::s], 'x', mx - .06, mx + .07, TRIM, .014, 'mirror'))
    parts.append(plate([(s * (my + .078), belt(mx) + .052), (s * (my + .232), belt(mx) + .102), (s * (my + .226), belt(mx) + .172), (s * (my + .084), belt(mx) + .142)][::s], 'x', mx - .064, mx - .058, GLASS, .001, 'mirror_glass'))
groove(body, [(x0 + .04, -sec(x0)[6] * HW * .985), (x0 + .04, sec(x0)[6] * HW * .985)], 'z', 1.0, 1.4, .008)

c = SimpleNamespace(R=R, HW=HW, M=dict(wheel='fan'), SPORTY=False, TIRE=TIRE, RIM=RIM, DISC=DISC, BRIGHT=BRIGHT, CAL=CAL)
for s, t in ((1, 'L'), (-1, 'R')): wheel(c, 'wheel_F' + t, WW, WF, s); wheel(c, 'wheel_R' + t, WW, WR, s)
bake(body); bm = bmesh.new(); bm.from_mesh(body.data)      # clear the slivers the cuts leave on the flat panels
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0006)
bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(.6), verts=bm.verts, edges=bm.edges, delimit={'MATERIAL'})
bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(body.data); bm.free()
shade(body, 6)      # flat sheet panels
finish(ID, [body], parts, glass, OUT, SHOTS, SAMPLES)

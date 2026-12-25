# RMP4 cabin: 2+2 grand tourer in charcoal and quilted burgundy leather, carbon, dark champagne metal and piano black
# (the colours and the round-hub wheel the user approved as option A on 2026-12-12).  x forward, y left, z up;
# the driver sits at y = +DY and looks from EYE; keep EYE in step with `eye` of rmp4 in vehicles/limited-cars.js.
from types import SimpleNamespace
from rmp4_kit import *

DY = .37; EYE = (-.50, .37, 1.075)
def build(P, E):
    I = SimpleNamespace(
        CHAR=material('leather_char', '202126', .55), BURG=material('leather_burg', '4a0f1b', .5), QUILT=material('quilt_burg', '4e101c', .5), SUEDE=material('suede', '24252a', .95),
        CARPET=material('carpet', '141417', 1.), PIANO=material('piano_lens', '08090b', .08), CHAMP=material('champagne_bright2', '94795a', .32, 1.), GUN=material('gunmetal_bright', '3f434a', .35, .9),
        KNURL=material('knurl_bright', 'a88c66', .3, 1.), STITCH=material('stitch_line', '9b7f63', .8), PIPE=material('piping', '7d1c2e', .5), AMB=material('ambient', 'ffb45a', .5, emit='ffb45a', estr=2.),
        ICON=material('icon', 'e9e2d4', .5, emit='e9e2d4', estr=.6), RED=material('start_red', 'a3141f', .25, emit='c01522', estr=.5), PERF=material('perforated', '26272c', .6), BELT=material('belt', '5a1420', .8), CARBON=P.CARBON, TRIM=P.TRIM, ALU=material('pedal_bright', '9a9da2', .35, 1.))
    out = []; add = lambda *o: [out.append(x) for x in o if x]
    at, cabv, roof = E['at'], E['cabv'], E['roof']

    # ---------------------------------------------------------------- headliner, pillars, floor
    L = E['lining']; L.data.materials.clear(); L.data.materials.append(I.SUEDE)
    for f in L.data.polygons: f.material_index = 0
    bm = bmesh.new(); bm.from_mesh(L.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(v.co.z < .93 for v in f.verts) and abs(f.normal.z) > .5], context='FACES'); bm.to_mesh(L.data); bm.free(); L.name = 'lining'; add(shade(L, 40))
    # champagne strip with a light line along each edge of the glass roof, laid on the headliner
    under = lambda x, y: L.ray_cast(Vector((x, y, .95)), Vector((0, 0, 1)))[1].z
    for s in (1, -1):
        for off, r, m, name in ((.034, .0040, I.CHAMP, 'rooftrim'), (.026, .0024, I.AMB, 'ambient_roof')):
            add(tube(name, [(x, s * y, under(x, s * y) - .0015) for x in [-.10 - .085 * i for i in range(9)] for y in [cabv(x, 3) - .097 + off]], r, m, 6))
    add(prism([(.72, -.79), (.72, .79), (-.95, .79), (-1.0, .58), (-1.60, .55), (-1.60, -.55), (-1.0, -.58), (-.95, -.79)], 'z', .168, .182, I.CARPET, 'floor'))
    add(prism([(.72, .17), (.70, .84), (.735, .84), (.75, .17)], 'y', -.79, .79, I.CARPET, 'bulkhead'))
    for s in (1, -1):    # floor mats with leather binding
        m = [(.50, s * .17), (.50, s * .60), (-.10, s * .62), (-.10, s * .19)][::s]; add(plate(m, 'z', .182, .190, I.CARPET, .003, 'mat')); add(tube('matedge', [(x, y, .190) for x, y in m], .004, I.PIPE, 5, True))
    add(prism([(.72, .182), (.52, .182), (.68, .34), (.72, .34)], 'y', .14, .70, I.CARPET, 'toeboard'))
    for y, w, h, a in ((.445, .075, .075, .30), (.285, .050, .150, .20), (.60, .070, .19, .30)):      # brake, throttle, footrest
        M = facing((.545 + (.02 if y > .5 else 0), y, .285), (-1, 0, .75)); add(slab(M, w, h, .008, .010, I.ALU, 'pedal', .002))
        for k in range(4): add(slab(M @ Matrix.Translation((0, (k - 1.5) * h / 5, .002)), w * .78, .007, .003, .003, I.TRIM, 'tiny', 0))
        if y < .5: add(tube('pedalarm', [(.57, y, .29), (.66, y, .40), (.70, y, .55)], .009, I.TRIM, 6))

    # ---------------------------------------------------------------- dashboard: two soft cowls over a dark display band, carbon blade, quilted lower half
    ys = [-.79, -.74, -.62, -.48, -.37, -.24, -.12, 0, .12, .22, .37, .52, .62, .74, .79]
    g = lambda y, c, w: math.exp(-((y - c) / w) ** 2)
    lip = lambda y: .292 + .012 * g(y, 0, .16) - .085 * max(0, (abs(y) - .58) / .21) ** 2
    top = lambda y: .874 + .016 * g(y, DY, .17) + .004 * g(y, -DY, .2) - .006 * g(y, 0, .1)
    rings = []
    for y in ys:
        l, t = lip(y), top(y); w = 1 - .004 * abs(y); rings.append([(.80, y, .835), (.74, y, .866), (.56, y, t * .996), (.42, y, t), (l + .022, y, t - .002), (l, y, t - .014), (l + .004, y, t - .030), (l + .040, y, t - .042), (.50, y, t - .06), (.72, y, .79)])
    dash = skin('dash', rings, [I.CHAR, I.SUEDE], rowmat={1: 1, 2: 1, 6: 1, 7: 1, 8: 1}, crease={3: .35, 5: .3, 6: .5}, sub=2); add(dash)
    line = [(.372 + .010 * g(y, DY, .16), y, top(y) + .0012) for y in [i * .04 - .72 for i in range(37)]]; add(*stitches(line, [(0, 0, 1)] * len(line), I.STITCH, .004, sides=(1, -1))); add(tube('seam', line, .0012, I.TRIM, 5))
    add(prism([(.352, .640), (.352, .845), (.50, .845), (.50, .640)], 'y', -.735, .735, I.PIANO, 'band'))
    # carbon wing blade with its champagne edge and light line, bending into the doors
    bx = lambda y: .288 - .010 * g(y, 0, .2) - .075 * max(0, (abs(y) - .56) / .20) ** 2
    rings = [[(bx(y), y, .704), (bx(y) + .003, y, .713), (.36, y, .722), (.44, y, .722), (.44, y, .690), (bx(y) + .014, y, .688)] for y in ys]
    add(skin('blade', rings, [I.CARBON], crease={0: .5, 1: .6, 5: .6, 2: .8}, sub=2))
    path = [(bx(y) + .001, y, .6995) for y in [i * .05 - .77 for i in range(31)]]
    add(tube('champline', path, .0042, I.CHAMP, 6)); add(tube('ambient_dash', [(x + .010, y, z - .0085) for x, y, z in path], .0024, I.AMB, 5))
    fx = lambda y: .285 - .070 * max(0, (abs(y) - .56) / .21) ** 2
    rings = []
    for y in ys:
        f = fx(y); k = 1 - .9 * g(y, 0, .13); rings.append([(f + .035, y, .688), (f + .012, y, .676), (f - .014 * k + .010, y, .640), (f - .022 * k + .012, y, .560), (f + .035, y, .480), (f + .10, y, .420), (f + .24, y, .40)])
    low = skin('lowerdash', rings, [I.QUILT, I.BURG], rowmat={0: 1, 4: 1, 5: 1}, crease={0: .6, 1: .5, 4: .4}, sub=2, closed=False); add(low, *seams(low, .0022, I.PIPE, stitch=I.STITCH))
    # glovebox shut line and pull
    add(tube('seam', [(fx(-.2) - .016, -.20, .652), (fx(-.2) - .008, -.20, .52), (fx(-.5) - .008, -.56, .52), (fx(-.55) - .016, -.56, .652)], .0014, I.TRIM, 5)); add(rbox((fx(-.38) - .018, -.38, .628), (.010, .085, .008), I.CHAMP, .003))

    # ---------------------------------------------------------------- displays
    def display(tag, c, n, w, h, r=.010, frame_=True):
        M = facing(c, n); add(slab(M @ Matrix.Translation((0, 0, -.0015)), w + .014, h + .014, .012, r, I.PIANO, 'bezel'))
        if frame_: add(tube('screenedge', [M @ Vector(p) for p in [(sx * (w / 2 + .007 - r) + r * math.cos(a), sy * (h / 2 + .007 - r) + r * math.sin(a), -.002) for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)) for a in (math.radians(a0 + k * 30) for k in range(4))]], .0014, I.CHAMP, 5, True))
        o = screen('screen_' + tag, M, w, h, material('screen_' + tag, '101214', .4)); add(o)
    display('cluster', (.330, DY, .780), (-1, 0, .22), .345, .1035)
    display('info', (.302, .012, .782), (-1, .16, .10), .300, .120)
    display('passenger', (.334, -.385, .772), (-1, 0, .10), .270, .0675)
    # clock: turned pod on the centre of the dashboard
    n = Vector((-1, .14, .30)).normalized(); c = Vector((.40, .0, .893)); add(lathe(c, n, [(.0, -.05), (.032, -.045), (.038, .0), (.0375, .004)], I.CHAR, 32), lathe(c, n, [(.0375, .0), (.0378, .006), (.0335, .008), (.0315, .003)], I.CHAMP, 36, flutes=48, depth=.0008))
    add(screen('screen_clock', facing(c + n * .0045, n), .066, .066, material('screen_clock', '101214', .4)))
    for s in (1, -1):   # defroster slots
        for k in range(3): add(rbox((.66 + k * .022, s * .36, .872 + .001), (.008, .50, .004), I.TRIM, .001, name='tiny'))

    # ---------------------------------------------------------------- bullseye vents with organ-stop pulls
    def vent(y, z, r=.036):
        c = Vector((bx(y) + .012 if abs(y) > .5 else .284, y, z)); n = Vector((-1, -.28 * (1 if y > 0 else -1) if abs(y) > .5 else 0, .10)).normalized()
        add(lathe(c, n, [(r * 1.18, -.045), (r * 1.18, .006), (r * 1.10, .012), (r * .96, .011), (r * .92, .004), (r * .92, -.02)], I.CHAMP, 32, 'vent', flutes=44, depth=.0007), lathe(c, n, [(.0, -.018), (r * .93, -.018)], I.TRIM, 24, 'ventback'))
        M = facing(c, n)
        for k in (-2, -1, 0, 1, 2): w = 2 * math.sqrt(max(.0001, (r * .9) ** 2 - (k * r * .34) ** 2)); add(slab(M @ Matrix.Translation((0, k * r * .34, -.002)), w, .0035, .014, .0015, I.GUN, 'vane', 0))
        add(lathe(c, n, [(.0, .012), (.0085, .012), (.0095, .009), (.0095, -.01)], I.CHAMP, 20, 'ventknob'))
        add(lathe(c + M.to_3x3() @ Vector((0, -r * 1.55, .004)), n, [(.0, .024), (.0055, .024), (.0065, .021), (.0035, .016), (.0032, -.01)], I.CHAMP, 14, 'stop'))
    for y in (.690, -.690): vent(y, .772, .034)
    for y in (.055, -.055): vent(y, .640, .030)

    # ---------------------------------------------------------------- centre console: climbs into the dashboard, physical controls on piano black
    cx = [.34, .27, .20, .10, -.04, -.22, -.40, -.58, -.76, -.86]; cz = [.655, .600, .555, .520, .505, .500, .500, .505, .515, .500]
    rings = []
    for x, z in zip(cx, cz):
        w = .118 + .012 * g(x, -.1, .3); rings.append([(x, 0, z), (x, w - .012, z), (x, w, z + .004), (x, w + .012, z), (x, w + .020, z - .035), (x, w + .012, .36), (x, w + .02, .182)])
    full = [r + [(x, -y, z) for x, y, z in r[1:]][::-1] for r in rings]
    con = skin('console', full, [I.PIANO, I.CHAMP, I.CHAR, I.BURG], rowmat={0: 0, 12: 0, 1: 1, 2: 1, 10: 1, 11: 1, 3: 2, 9: 2, 4: 3, 8: 3, 5: 3, 7: 3, 6: 3}, crease={1: .8, 12: .8, 2: .7, 11: .7, 3: .8, 10: .8, 4: .3, 9: .3}, sub=2, closed=True, caps=False); add(con, *seams(con, .0018, I.PIPE, pairs=[(2, 3)], stitch=I.STITCH))
    topz = lambda x: next(a + (b - a) * (x0 - x) / (x0 - x1) for x0, x1, a, b in zip(cx, cx[1:], cz, cz[1:]) if x0 >= x >= x1)
    nrm = lambda x: Vector((-(topz(x + .03) - topz(x - .03)) / .06, 0, 1)).normalized()
    pan = lambda x, y, up=.001: facing(Vector((x, y, topz(x))) + nrm(x) * up, nrm(x), (1, 0, 0))
    # toggle row under the vents
    for k in range(7):
        y = (k - 3) * .031; M = pan(.215, y, .002); add(slab(M, .024, .030, .004, .003, I.GUN, 'toggleplate', .001)); add(lathe(M @ Vector((0, .002, .0)), M.to_3x3() @ Vector((0, -.35, 1)), [(.0045, .0), (.0032, .010), (.0042, .022), (.0, .025)], I.CHAMP, 10, 'toggle')); add(slab(M @ Matrix.Translation((0, -.011, .0008)), .008, .0018, .001, .0005, I.ICON if k != 3 else I.RED, 'tiny', 0))
    # knurled rollers: temperature L, fan, volume, temperature R
    for y in (.084, .030, -.030, -.084):
        M = pan(.125, y, -.004); add(slab(pan(.125, y, .0015), .040, .056, .004, .006, I.TRIM, 'rollerbed', .001)); add(lathe(M.translation - M.to_3x3().col[0] * .015, M.to_3x3().col[0], [(.0, 0), (.012, 0), (.0145, .002), (.0145, .028), (.012, .030), (.0, .030)], I.KNURL, 24, 'roller', flutes=30, depth=.0011)); add(slab(pan(.170, y, .0018), .010, .0022, .001, .001, I.ICON, 'tiny', 0))
    # gear selector: short sculpted lever in a champagne gate
    M = pan(.010, 0, .002); add(slab(M, .062, .096, .004, .014, I.CHAMP, 'gate', .0015), slab(M @ Matrix.Translation((0, 0, .0012)), .050, .084, .004, .010, I.TRIM, 'gate2', .001))
    lv = lambda t, w, d: [(.012 - .014 * t + d * a, w * b, topz(0) + .006 + .072 * t) for a, b in ((1, .55), (1, -.55), (.35, -1), (-.55, -1), (-1, -.5), (-1, .5), (-.55, 1), (.35, 1))]
    add(skin('selector', [lv(0, .010, .010), lv(.35, .010, .012), lv(.55, .017, .020), lv(.85, .021, .027), lv(1., .015, .020)], [I.CHAMP], sub=2, capcrease=.2)); add(rbox((-.002, 0, topz(0) + .079), (.026, .017, .002), I.PIANO, .001, name='tiny2'))
    for k, y in enumerate((-1.5, -.5, .5, 1.5)): add(slab(pan(-.047 , y * .014, .0045), .004, .004, .001, .001, I.RED if k == 0 else I.ICON, 'tiny', 0))
    # start button (glass red) and drive-mode dial, either side of the lever
    def dial(x, y, r, m, cap):
        M = pan(x, y, .0); n = nrm(x); add(lathe(M.translation, n, [(r * 1.28, -.004), (r * 1.28, .003), (r * 1.12, .005), (r * 1.10, .0)], I.GUN, 32, 'dialring')); add(lathe(M.translation, n, [(r, -.004), (r, .013), (r * .93, .016), (r * .78, .0165)], m, 30, 'dial', flutes=36, depth=.0009)); add(lathe(M.translation, n, [(r * .79, .0160), (.0, .0168)], cap, 24, 'dialcap'))
    dial(.045, .080, .021, I.CHAMP, I.RED); dial(.045, -.080, .021, I.CHAMP, I.PIANO); dial(-.045, -.080, .013, I.CHAMP, I.PIANO); dial(-.045, .080, .013, I.CHAMP, I.PIANO)
    for y in (.047, -.047):      # cup holders under a champagne rim
        c = Vector((-.165, y, topz(-.165))); add(lathe(c, (0, 0, 1), [(.041, -.002), (.041, .005), (.037, .006), (.036, .0), (.034, -.03)], I.CHAMP, 32, 'cup')); add(lathe(c, (0, 0, 1), [(.0365, .001), (.030, .0008), (.0, .0008)], I.TRIM, 24, 'cupfloor'))
    # split armrest lid
    for s in (1, -1):
        r = lambda x, k: [(x, s * a, z) for a, z in ((.004, .505), (.004, .540 * k + .505 * (1 - k)), (.030, .556 * k + .505 * (1 - k)), (.098, .554 * k + .505 * (1 - k)), (.118, .538 * k + .505 * (1 - k)), (.122, .505))]
        arm = skin('armrest', [r(-.262, .80), r(-.285, 1.), r(-.50, 1.02), r(-.70, 1.05), r(-.745, .9)], [I.QUILT, I.CHAR], rowmat={0: 1, 1: 1, 3: 1, 4: 1, 5: 1}, crease={0: 1, 5: 1}, capcrease=.7); add(arm, *seams(arm, .0018, I.PIPE, stitch=I.STITCH))

    # ---------------------------------------------------------------- steering column and wheel (local frame: x right, y up, z to the driver)
    W = facing((-.015, DY, .785), (-math.cos(.36), 0, math.sin(.36))); to = lambda o: (o.data.transform(W), o)[1]
    add(to(lathe((0, 0, 0), (0, 0, 1), [(.040, -.30), (.044, -.12), (.050, -.045), (.030, -.030)], I.CHAR, 28, 'column')))
    for s, tag in ((1, 'r'), (-1, 'l')):    # stalks
        add(to(tube('stalk', [(s * .04, .012, -.075), (s * .10, .030, -.078), (s * .155, .042, -.070)], .0068, I.GUN, 8))); add(to(lathe((s * .150, .041, -.071), (s, .2, .1), [(.0, -.006), (.0095, -.006), (.0095, .022), (.0, .024)], I.CHAMP, 14, 'stalkend', flutes=16, depth=.0007)))
        c = [(.098, .030), (.118, .085), (.150, .118), (.166, .112), (.172, .060), (.168, .0), (.150, -.040), (.122, -.034), (.102, .0)]      # large fixed aluminium paddles
        p = plate([(s * x, y) for x, y in c][::s], 'z', -.040, -.0345, I.CHAMP, .002, 'paddle'); c2 = [((x - .138) * .72 + .138, (y - .035) * .74 + .035) for x, y in c]; add(to(p), to(plate([(s * x, y) for x, y in c2][::s], 'z', -.036, -.0332, I.CARBON, .001, 'paddlein')))
    wheel = []; RR = .178
    def rim(a):
        c, s = math.cos(a), math.sin(a); e = 2 / 2.35; x, y = RR * 1.03 * math.copysign(abs(c) ** e, c), RR * .965 * math.copysign(abs(s) ** e, s)
        if y < -.128: y = -.128 + (y + .128) * .42
        return Vector((x, y, 0))
    N = 80; mats = [I.CHAR, I.CARBON, I.PERF, I.CHAMP, I.BURG]; bm = bmesh.new(); RS = []
    for i in range(N):
        a = 2 * math.pi * i / N; p, d = rim(a), (rim(a + .02) - rim(a - .02)).normalized(); o = Vector((d.y, -d.x, 0)); grip = g(abs(math.degrees(math.atan2(p.y, abs(p.x)))) - 22, 0, 13); rw, rt = .0150 + .0018 * grip, .0172 + .0022 * grip
        RS.append([bm.verts.new(p + o * rw * math.cos(b * math.pi / 5) + Vector((0, 0, 1)) * rt * math.sin(b * math.pi / 5)) for b in range(10)])
    for i in range(N):
        d = (math.degrees(2 * math.pi * (i + .5) / N)) % 360; k = 1 if 52 < d < 128 or 238 < d < 302 else 2 if (14 < d < 52 or 128 < d < 166) else 0
        if abs(d - 90) < 2.5: k = 4
        for b in range(10): bm.faces.new((RS[i][b], RS[i][(b + 1) % 10], RS[(i + 1) % N][(b + 1) % 10], RS[(i + 1) % N][b])).material_index = k
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); r = shade(to_obj('rim', bm, mats), 60); wheel += [r, *seams(r, .0013, I.CHAMP, lift=.0002, name='rimline')]
    # stitching along the inside of the leather
    for a0, a1 in ((-52, 50), (130, 232)):
        pts = [rim(math.radians(a0 + (a1 - a0) * i / 26)) for i in range(27)]; pts = [p - p.normalized() * .0150 + Vector((0, 0, .0052)) for p in pts]; wheel += stitches(pts, [-p.normalized() for p in pts], I.STITCH, .0022, .009, .005, (1, -1))
    for s in (1, -1):      # horizontal spokes: champagne frame, piano-black control pod, roller and keys
        q = [(.046, .024), (.110, .021), (.166, .030), (.170, .004), (.164, -.026), (.112, -.027), (.050, -.036)]; f = lambda k, c=(.112, -.003): [(s * ((x - c[0]) * k + c[0]), (y - c[1]) * k + c[1]) for x, y in q][::s]
        wheel += [plate(f(1.), 'z', -.012, .004, I.CHAMP, .0035, 'spoke'), plate(f(.80), 'z', .000, .0072, I.PIANO, .002, 'pod')]
        wheel.append(lathe((s * .112 - .0085, -.003, .0070), (1, 0, 0), [(.0, 0), (.0065, 0), (.0078, .0015), (.0078, .0155), (.0065, .017), (.0, .017)], I.KNURL, 20, 'thumbroller', flutes=20, depth=.0007))
        for dx in (-.026, .026):
            for dy in (.0095, -.0125): wheel += [rbox((s * .112 + dx, dy, .0075), (.017, .0125, .003), I.GUN, .0012, name='key'), rbox((s * .112 + dx, dy, .0093), (.006, .0014, .0008), I.ICON, .0003, name='tiny')]
        wheel += [lathe((s * .062, -.074, .002), (0, 0, 1), [(.0185, -.014), (.0185, -.001), (.0165, .001)], I.GUN, 24, 'rotaryring'), lathe((s * .062, -.074, .002), (0, 0, 1), [(.0145, -.002), (.0145, .012), (.0128, .014)], I.CHAMP, 24, 'rotary', flutes=28, depth=.0007), lathe((s * .062, -.074, .002), (0, 0, 1), [(.0130, .0138), (.0, .0142)], I.RED if s > 0 else I.PIANO, 20, 'rotarycap')]
        wheel += [skin('strut', [[(s * (x + w * a), y, z + b * .006) for a, b in ((-1, -1), (1, -1), (1, .6), (0, 1.3), (-1, .6))] for x, y, w, z in ((.030, -.036, .012, .002), (.029, -.070, .009, .001), (.027, -.110, .009, -.001), (.030, -.140, .014, -.002))], [I.CARBON], crease={3: .5, 0: .7, 1: .7}, sub=1)]
        wheel.append(tube('strutline', [(s * .0185, -.050, .006), (s * .0190, -.080, .005), (s * .0180, -.124, .003)], .0012, I.CHAMP, 5))
    wheel += [lathe((0, 0, 0), (0, 0, 1), [(.040, -.032), (.058, -.014), (.0605, .004), (.0585, .009)], I.GUN, 44, 'hubcollar'), lathe((0, 0, 0), (0, 0, 1), [(.0580, .006), (.0560, .015), (.049, .0215), (.038, .0245), (.026, .0255)], I.CHAR, 44, 'hubpad'),
              lathe((0, 0, 0), (0, 0, 1), [(.0595, .0075), (.0605, .010), (.0585, .0115), (.0570, .009)], I.CHAMP, 48, 'hubring'), lathe((0, 0, 0), (0, 0, 1), [(.026, .0245), (.0255, .0275), (.0225, .0280), (.0215, .0265)], I.CHAMP, 36, 'crestring'), lathe((0, 0, 0), (0, 0, 1), [(.0218, .0268), (.012, .0278), (.0, .0280)], I.BURG, 28, 'crest'), rbox((0, 0, .0282), (.022, .0026, .0012), I.CHAMP, .0005, name='crestbar')]
    cir = [(.0425 * math.cos(a * math.pi / 32), .0425 * math.sin(a * math.pi / 32), .0236) for a in range(65)]; wheel += stitches(cir, [(0, 0, 1)] * 65, I.STITCH, 0, .009, .005)
    sw = join('steering_wheel', wheel); sw.matrix_world = W; add(sw)

    # ---------------------------------------------------------------- front seats
    def seat(sy):
        c = lambda y: sy * DY + y
        def cush(x, zb, zt, w, bol, dx=0):
            return [(x, c(y), z) for y, z in sym2([(0, zb), (w * .88, zb), (w, zb + .04), (w + .004, zt + bol - .03), (w - .028, zt + bol), (w - .070, zt + bol * .35), (.150, zt + .004), (0, zt - .006)])]
        o = skin('seat', [cush(-.075, .30, .345, .225, .010), cush(-.095, .265, .372, .240, .022), cush(-.18, .255, .380, .250, .040), cush(-.36, .25, .362, .255, .055), cush(-.54, .25, .345, .252, .060), cush(-.66, .27, .350, .235, .045)], [I.CHAR, I.QUILT], rowmat={6: 1, 7: 1}, crease={6: .5, 8: .5}, sub=2, capcrease=.3); add(o, *seams(o, .0026, I.PIPE, stitch=I.STITCH))
        # backrest: sections across a reclined spine, one piece with the headrest
        def back(t, w, th, bol, ins, fw=0.):
            a = math.radians(21); bx_, bz = -.640 - math.sin(a) * t + fw, .345 + math.cos(a) * t; n = Vector((math.cos(a), 0, math.sin(a)))
            return [tuple(Vector((bx_, c(y), bz)) + n * d) for y, d in sym2([(0, -th), (w * .86, -th), (w, -th * .55), (w + .006, bol - .02), (w - .026, bol), (w - .066, bol * .35), (ins, .004), (0, .0)])]
        o = skin('seatback', [back(.02, .205, .085, .040, .135), back(.12, .235, .095, .070, .145), back(.28, .258, .095, .078, .150), back(.42, .262, .085, .070, .150), back(.52, .245, .075, .045, .135), back(.585, .165, .068, .022, .100, .006), back(.640, .122, .066, .024, .078, .016), back(.72, .125, .068, .028, .080, .026), back(.785, .108, .058, .014, .068, .022), back(.805, .075, .040, .000, .045, .010)], [I.CHAR, I.QUILT, I.CARBON], rowmat={6: 1, 7: 1, 0: 2, 1: 2, 12: 2, 13: 2}, crease={2: .6, 12: .6, 6: .45, 8: .45}, sub=2, capcrease=.2)
        add(o, *seams(o, .0024, I.PIPE, pairs=[(0, 1)], stitch=I.STITCH), *seams(o, .0026, I.CHAMP, pairs=[(0, 2)]))
        for s in (1, -1):     # champagne belt guides on the shoulders, seat rails, side controls
            add(rbox((-.795, c(s * .185), .875), (.030, .050, .010), I.CHAMP, .004, name='beltguide')); add(rbox((-.37, c(s * .19), .215), (.62, .030, .050), I.TRIM, .006, name='rail'))
        add(rbox((-.33, c(sy * .264), .318), (.17, .012, .034), I.PIANO, .004, name='seatpanel'))
        for x, w in ((-.29, .05), (-.36, .03)): add(rbox((x, c(sy * .272), .322), (w, .008, .010), I.CHAMP, .003, name='seatkey'))
        # belt: from the pillar over the shoulder guide to the buckle by the console
        side = sy; add(rbox((-.60, c(-side * .245), .372), (.030, .020, .075), I.TRIM, .006, name='buckle'), rbox((-.60, c(-side * .245), .412), (.022, .014, .006), I.RED, .002, name='buckletop'))
        strap(add, [(-.80, sy * .752, .885), (-.795, c(side * .195), .888), (-.755, c(side * .170), .850), (-.735, c(side * .190), .74), (-.715, c(side * .235), .60), (-.68, c(side * .262), .42), (-.66, c(side * .262), .26)], I.BELT)
    def sym2(h): return h + [(-y, z) for y, z in h[-2:0:-1]]
    def strap(add, pts, m):
        p = smooth_path(pts, 5); add(tube('belt', p, .020, m, 6, flat=.07))
    seat(1); seat(-1)

    # ---------------------------------------------------------------- rear seats, shelf, bulkhead
    for s in (1, -1):
        c = s * .285
        r = lambda x, zb, zt, w, b: [(x, c + y, z) for y, z in sym2([(0, zb), (w, zb), (w + .008, zt - .01), (w - .02, zt + b), (w - .07, zt + b * .4), (.120, zt), (0, zt - .012)])]
        o = skin('rearseat', [r(-.965, .30, .395, .215, .005), r(-.985, .25, .425, .222, .018), r(-1.12, .25, .420, .222, .030), r(-1.30, .25, .405, .215, .035)], [I.CHAR, I.QUILT], rowmat={5: 1, 6: 1}, crease={5: .4, 7: .4}, capcrease=.3); add(o, *seams(o, .0024, I.PIPE, stitch=I.STITCH))
        def b(t, w, th, bol): a = math.radians(27); n = Vector((math.cos(a), 0, math.sin(a))); return [tuple(Vector((-1.285 - math.sin(a) * t, c + y, .40 + math.cos(a) * t)) + n * d) for y, d in sym2([(0, -th), (w, -th), (w + .006, bol - .012), (w - .02, bol), (w - .066, bol * .4), (.115, .004), (0, 0)])]
        o = skin('rearback', [b(.0, .200, .07, .03), b(.10, .215, .07, .045), b(.32, .215, .07, .045), b(.43, .190, .06, .025), b(.52, .130, .06, .020), b(.565, .100, .05, .010)], [I.CHAR, I.QUILT], rowmat={5: 1, 6: 1}, crease={5: .4, 7: .4}, capcrease=.3); add(o, *seams(o, .0024, I.PIPE, stitch=I.STITCH))
    add(rbox((-1.12, 0, .40), (.40, .11, .06), I.CHAR, .012, name='rearconsole')); add(lathe((-.945, 0, .47), (1, 0, .1), [(.034, -.05), (.034, .004), (.030, .007), (.027, .0)], I.CHAMP, 28, 'rearvent', flutes=36, depth=.0007), lathe((-.945, 0, .47), (1, 0, .1), [(.0, -.004), (.028, -.004)], I.TRIM, 20))
    add(plate([(-1.46, -.555), (-1.46, .555), (-1.80, .47), (-1.80, -.47)], 'z', .902, .918, I.SUEDE, .005, 'shelf')); add(prism([(-1.50, .18), (-1.50, .91), (-1.48, .91), (-1.48, .18)], 'y', -.57, .57, I.CARPET, 'rearwall'))
    for s in (1, -1): add(lathe((-1.60, s * .30, .919), (0, 0, 1), [(.075, -.004), (.075, .003), (.068, .004), (.066, .001), (.0, .003)], I.CHAMP, 32, 'shelfspeaker'))

    # ---------------------------------------------------------------- doors and rear quarters: one sweep from dashboard to rear seat
    for s in (1, -1):
        xs = [.62, .44, .30, .16, 0, -.18, -.36, -.52, -.66, -.735, -.80, -.92, -1.06, -1.24, -1.44, -1.56]
        rings = []
        for x in xs:
            k = max(0, min(1, (-.80 - x) / .22)); k = k * k * (3 - 2 * k); w = .772 - .145 * k - .045 * max(0, (-1.05 - x) / .5); zt = E['belt'](x) - .010; f = max(0, 1 - abs(x + .20) / .62); arm = .062 * min(1, max(0, (.52 - x) / .22)) * min(1, max(0, (x + .72) / .12)); az = .600 + .055 * max(0, (x + .1) / .6)
            rings.append([(x, s * (min(w, .772) + .045), zt + .006), (x, s * (w + .006), zt + .006), (x, s * (w - .010), zt - .018), (x, s * (w - .002), zt - .082), (x, s * (w + .004), zt - .108), (x, s * (w + .006), az + .035), (x, s * (w - .012 - arm * .55), az + .014), (x, s * (w - .012 - arm), az), (x, s * (w - .012 - arm), az - .028), (x, s * (w - .004 - arm * .2), az - .062), (x, s * (w + .002), .42), (x, s * (w - .004), .30), (x, s * (w + .004), .182)])
        o = skin('door', rings, [I.CHAR, I.CARBON, I.QUILT, I.BURG], rowmat={3: 1, 4: 2, 5: 0, 6: 0, 7: 0, 8: 0, 9: 3, 10: 3, 11: 0}, crease={2: .35, 3: .7, 4: .7, 5: .5, 7: .45, 8: .6, 11: .4}, sub=2, closed=False); add(o, *seams(o, .0018, I.PIPE, pairs=[(0, 2), (0, 3)], stitch=I.STITCH), *seams(o, .0028, I.CHAMP, pairs=[(1, 2)]))
        dz = lambda x: E['belt'](x) - .010; w = .772
        add(tube('ambient_door', smooth_path([(x, s * (w + .001), dz(x) - .1125) for x in (.50, .30, .10, -.10, -.30, -.50, -.70)], 4), .0022, I.AMB, 5))
        add(tube('seam', [(-.700, s * (w - .009), dz(-.7) - .012), (-.700, s * (w - .001), dz(-.7) - .09), (-.700, s * (w + .004), .66), (-.690, s * (w + .000), .40), (-.68, s * (w + .002), .20)], .0022, I.TRIM, 5))
        h = [(.225, w - .016, .742), (.17, w - .040, .752), (.06, w - .046, .752), (.0, w - .018, .744)]; add(tube('pull', smooth_path([(x, s * y, z) for x, y, z in h], 6), .0085, I.CHAMP, 10, flat=.7))        # door pull
        add(slab(facing((.31, s * (w - .006), .800), (-.05, -s, 0)), .090, .024, .006, .010, I.CHAMP, 'latch', .002))
        a = (lambda x: Vector((x, s * (w - .012 - .062 * .75), .600 + .055 * max(0, (x + .1) / .6) + .0125))); 
        for k in range(4): add(rbox(a(.115 - k * .034), (.024, .020, .008), I.PIANO, .003, name='winkey')); add(rbox(a(.115 - k * .034) + Vector((0, 0, .005)), (.010, .012, .002), I.CHAMP, .0008, name='tiny'))
        n = Vector((-.06, -s, .03)); c = Vector((.36, s * (w - .004), .375)); add(lathe(c, n, [(.096, -.02), (.096, .006), (.090, .009), (.086, .006)], I.CHAMP, 44, 'speakerring'), lathe(c, n, [(.087, .005), (.05, .008), (.0, .009)], material('speaker_bright', '6d5b45', .4, .9), 40, 'speaker'))
        for k in range(3): add(tube('speakerline', [c + n.normalized() * .0085 + Vector((math.cos(t) * (.030 + k * .02), 0, math.sin(t) * (.030 + k * .02))) for t in [i * math.pi / 12 for i in range(24)]], .0011, I.CHAMP, 4, True))
        add(lathe(Vector((.545, s * (w - .012), .885)), (-.5, -s, .1), [(.030, -.01), (.030, .004), (.026, .006), (.0, .007)], I.CHAMP, 28, 'tweeter'))
        add(plate([(.10, .205), (.10, .275), (-.45, .295), (-.45, .205)], 'y', *sorted((s * (w - .032), s * (w - .022))), I.BURG, .003, 'pocket')); add(tube('pocketline', [(.10, s * (w - .027), .277), (-.45, s * (w - .027), .297)], .0024, I.CHAMP, 5))
        add(rbox((-.10, s * .800, .186), (.95, .050, .010), I.CARBON, .003, name='sill')); add(rbox((-.10, s * .800, .1915), (.50, .012, .002), I.AMB, .0008, name='ambient_sill'))
        # sun visors
        v = facing((-.030, s * .300, roof(-.03) - .062), (-.15, 0, -1), (1, 0, 0)); add(slab(v, .32, .125, .012, .020, I.SUEDE, 'visor', .004))
    # overhead console between the visors
    M = facing((-.030, 0, roof(-.03) - .048), (-.15, 0, -1), (1, 0, 0)); add(slab(M, .20, .115, .016, .024, I.CHAR, 'overhead', .005))
    for y in (-.055, .055): add(slab(M @ Matrix.Translation((y, .015, .002)), .040, .022, .003, .010, I.ICON, 'lamp', .001))
    for k in range(3): add(slab(M @ Matrix.Translation(((k - 1) * .030, -.030, .003)), .022, .014, .004, .004, I.PIANO, 'ohkey', .001))
    add(tube('mirrorstalk', [(.005, 0, roof(-.02) - .006), (.020, 0, 1.172), (.012, .004, 1.150)], .010, I.PIANO, 8))
    return out

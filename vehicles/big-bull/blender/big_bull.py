# 大牛 (vehicles/big-bull): the developer-limited wedge supercar, rebuilt in Blender so that arches, lamps,
# intakes and shut lines are part of the body instead of boxes placed on it. No badges or lettering.
# Run:  python -I big_bull.py -- <out_dir> [glb,front,side,rear,low] [samples]
# Axes: +x forward, +y left, +z up; metres; ground z = 0. Same frame as vehicles/zx/blender/zx_car.py.
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = ARGS[0]
SHOTS = ARGS[1].split(',') if len(ARGS) > 1 else ['front']
SAMPLES = int(ARGS[2]) if len(ARGS) > 2 else 32
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene; col = scene.collection
WF, WR, R = 1.482, -1.291, .36       # axle x, tyre radius: same as the game's spec (len 4.78, axle .19/.77)
HW = 1.0                             # half width of the body

# ---------------------------------------------------------------- materials
def srgb(h): return tuple((int(h[i:i+2], 16) / 255) ** 2.2 for i in (0, 2, 4))
def mat(name, hexc, rough=.4, metal=0., coat=0., emit=None, estr=0.):
    m = bpy.data.materials.new('BB_' + name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*srgb(hexc), 1)
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .05
    if emit:
        b.inputs['Emission Color'].default_value = (*srgb(emit), 1); b.inputs['Emission Strength'].default_value = estr
    return m
PAINT = mat('paint', 'e8650a', .26, .30, 1.)
CARBON = mat('carbon', '17191c', .34, .2, .5)
GLASS = mat('glass', '0b1016', .05, .1, 1.)
DARK = mat('dark', '0b0c0e', .75)
RIM = mat('rim', '26282d', .3, .9)
LIP = mat('lip', '8b9097', .22, 1.)
TIRE = mat('tire', '141416', .85)
DISC = mat('disc', '6f7277', .35, 1.)
CALIPER = mat('caliper', 'e8650a', .35, 0., .6)
LED = mat('led', 'ffffff', .1, emit='f8f5ec', estr=5)
TAIL = mat('tail', '6a0d0a', .2, emit='ff2418', estr=4)
CHROME = mat('exhaust', 'a9a6a0', .28, 1.)

# ---------------------------------------------------------------- helpers
def to_obj(name, bm, mats):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(m)
    ob = bpy.data.objects.new(name, me); col.objects.link(ob); return ob
def bake(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); ob.modifiers.clear(); ob.data = me; return ob
def shade(ob, deg=32):
    """Smooth surfaces, hard edge wherever two faces meet at more than `deg`."""
    bm = bmesh.new(); bm.from_mesh(ob.data)
    for f in bm.faces: f.smooth = True
    for e in bm.edges: e.smooth = not (len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(deg))
    bm.to_mesh(ob.data); bm.free(); return ob
def prism(pts, axis, a0, a1, m=DARK, name='prism'):
    """axis 'y': pts (x,z); 'z': pts (x,y); 'x': pts (y,z)."""
    v = {'y': lambda p, a: (p[0], a, p[1]), 'z': lambda p, a: (p[0], p[1], a), 'x': lambda p, a: (a, p[0], p[1])}[axis]
    bm = bmesh.new()
    lo = [bm.verts.new(v(p, a0)) for p in pts]; hi = [bm.verts.new(v(p, a1)) for p in pts]; n = len(pts)
    bm.faces.new(lo); bm.faces.new(hi[::-1])
    for i in range(n): bm.faces.new((lo[i], lo[(i+1) % n], hi[(i+1) % n], hi[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return to_obj(name, bm, [m])
def boolean(ob, cutter, op='DIFFERENCE'):
    m = ob.modifiers.new('b', 'BOOLEAN'); m.operation = op; m.object = cutter; m.solver = 'EXACT'; m.material_mode = 'TRANSFER'
    bake(ob); bpy.data.objects.remove(cutter); return ob
def dup(ob, name):
    c = ob.copy(); c.data = ob.data.copy(); c.name = name; col.objects.link(c); return c
def bevel(ob, w, seg=2):
    b = ob.modifiers.new('bv', 'BEVEL'); b.width = w; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(30)
    return shade(bake(ob), 40)
def plate(pts, axis, a0, a1, m, w=.006, name='plate'): return bevel(prism(pts, axis, a0, a1, m, name), w)
def mirror(pts): return [(p[0], -p[1]) for p in pts][::-1]
def beam(a, b, wid, thick, m, up=(0, 0, 1), name='beam', bw=.004):
    """A bar from a to b, `wid` across and `thick` along `up`."""
    a, b, up = Vector(a), Vector(b), Vector(up); d = (b - a).normalized(); s = d.cross(up).normalized(); u = s.cross(d)
    bm = bmesh.new(); q = []
    for p in (a, b): q.append([bm.verts.new(p + s * i * wid / 2 + u * j * thick / 2) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    bm.faces.new(q[0]); bm.faces.new(q[1][::-1])
    for i in range(4): bm.faces.new((q[0][i], q[0][(i+1) % 4], q[1][(i+1) % 4], q[1][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bevel(to_obj(name, bm, [m]), bw, 1)
def join(name, obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: bake(o); o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); o = bpy.context.object; o.name = name; return o
def loft(name, stations, creases, m, sub=2):
    """stations: (x, half ring [(y,z)...] from the bottom centre to the top centre); mirrored and subdivided."""
    bm = bmesh.new(); rings = []
    for x, h in stations:
        ring = [(x if not callable(x) else x(y), y, z) for y, z in h] + [(x if not callable(x) else x(y), -y, z) for y, z in h[-2:0:-1]]
        rings.append([bm.verts.new(p) for p in ring])
    n = len(rings[0]); k = len(stations[0][1])
    cl = bm.edges.layers.float.new('crease_edge')
    for a, b in zip(rings, rings[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i+1) % n], b[(i+1) % n], b[i]))
        for i, c in creases.items():
            for j in {i, (n - i) % n}: bm.edges.get((a[j], b[j]))[cl] = c
    for r in (rings[0], rings[-1]):
        f = bm.faces.new(r)
        for e in f.edges: e[cl] = .85
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = to_obj(name, bm, [m]); s = ob.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = sub
    return bake(ob)

# ---------------------------------------------------------------- body
# x, half width, sill z, waist z, shoulder z, fender crown z, hood z (y=.36), centre z
ST = [(2.38, .80, .17, .335, .385, .405, .415, .42), (2.22, .94, .125, .40, .475, .500, .480, .475),
      (1.95, .995, .12, .50, .655, .705, .585, .555), (1.48, 1.0, .12, .60, .80, .865, .690, .640),
      (1.05, .98, .12, .57, .775, .820, .715, .69), (.40, .945, .12, .56, .745, .785, .76, .75),
      (-.30, .955, .12, .61, .785, .82, .80, .79), (-.85, .99, .125, .68, .86, .885, .84, .83),
      (-1.29, 1.005, .14, .72, .90, .915, .86, .85), (-1.80, .985, .20, .73, .885, .895, .86, .85),
      (-2.18, .94, .29, .72, .86, .87, .85, .845), (-2.36, .90, .36, .70, .835, .85, .84, .84)]
def station(x, w, sill, waist, sh, cr, hd, cz):
    w *= HW
    back = lambda y, x=x: x - .22 * max(0, (x - 1.45) / .93) * (abs(y) / .8) ** 1.7    # arrow-shaped nose in plan
    lo = sill + (waist - sill) * .42
    pinch = .965 if -.6 < x < 1.1 else .99
    return back, [(0, sill), (w * .80, sill), (w * .955, sill + .035), (w * pinch, lo), (w, waist), (w * .93, sh),
                  (w * .78, cr), (w * .46, hd), (0, cz)]
body = loft('BB_body', [station(*s) for s in ST], {1: .6, 2: .95, 4: 1., 5: .8, 6: .75, 7: .55}, PAINT)

# one-arc cabin: windshield flows into the roof and the long engine deck
CAB = [(1.16, .66, .62, .56, .665), (.62, .775, .69, .575, .945), (.16, .81, .73, .54, 1.095), (-.28, .81, .77, .50, 1.13),
       (-.85, .76, .80, .43, 1.075), (-1.45, .64, .78, .37, .985), (-2.02, .52, .72, .33, .865), (-2.20, .46, .66, .30, .79)]
def cab_ring(x, b, zb, t, zt): return x, [(0, zb - .10), (b, zb - .10), (b, zb), (b + (t - b) * .60, zb + (zt - zb) * .62), (t, zt - .008), (t * .5, zt + .008), (0, zt + .012)]
cabin = loft('BB_cabin', [cab_ring(*c) for c in CAB], {2: .8, 4: .95, 3: .3}, PAINT)

def inlay(src, pts, axis, a0, a1, m, name, sink=(0, 0, 0)):
    p = boolean(dup(src, name), prism(pts, axis, a0, a1, m), 'INTERSECT')
    p.data.materials.clear(); p.data.materials.append(m)
    for f in p.data.polygons: f.material_index = 0
    p.location = sink; return shade(p, 30)
def grow(pts, d):
    c = Vector((sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)))
    return [tuple(Vector(p) + (Vector(p) - c).normalized() * d) for p in pts]

parts = []
WS = [(1.10, -.52), (1.10, .52), (.14, .475), (.10, .40), (.10, -.40), (.14, -.475)]
SIDE = [(.92, .765), (.10, 1.045), (-.32, 1.065), (-.60, .95), (-.52, .835), (.30, .785)]
QUART = [(-.68, .955), (-1.22, .915), (-.98, .855), (-.62, .845)]
glass = [inlay(cabin, WS, 'z', .5, 1.4, GLASS, 'BB_glass_front', (0, 0, -.006))]
for s in (1, -1):
    for k, q in enumerate((SIDE, QUART)):
        glass.append(inlay(cabin, q, 'y', *sorted((s * .38, s * 1.1)), GLASS, f'BB_glass_{s}_{k}', (0, -s * .006, 0)))
boolean(cabin, prism(grow(WS, .010), 'z', .56, 1.4))
for s in (1, -1):
    for q in (SIDE, QUART): boolean(cabin, prism(grow(q, .009), 'y', *sorted((s * .36, s * 1.1))))

# wheel arches (slightly flattened hexagon-ish openings), side intake, front intakes, lamp pockets, rear face
def arch(cx, r):   # flattened sides like the prototype, still round over the tyre
    pts = [(cx + r * math.cos(math.radians(a)), R + r * 1.0 * math.sin(math.radians(a))) for a in range(-40, 221, 13)]
    return pts
for s in (1, -1):
    for cx in (WF, WR): boolean(body, prism(arch(cx, R + .042), 'y', *sorted((s * (.70 if cx > 0 else .64), s * 1.3))))
    # door scoop: a tapering channel that dives into the big intake ahead of the rear wheel
    boolean(body, prism([(.10, .40), (-.62, .335), (-.80, .42), (-.72, .70), (-.55, .725)], 'y', *sorted((s * .885, s * 1.3)), PAINT))
    boolean(body, prism([(-.48, .35), (-.62, .335), (-.80, .42), (-.72, .70), (-.55, .725), (-.44, .66)], 'y', *sorted((s * .70, s * 1.3))))
    # front corner intake
    IN = [(s * .30, .20), (s * .27, .245), (s * .40, .345), (s * .74, .355), (s * .80, .30), (s * .74, .185)]
    boolean(body, prism(IN if s < 0 else IN[::-1], 'x', 1.90, 2.6))
    # vent behind the front wheel
    boolean(body, prism([(1.03, .30), (.93, .28), (.86, .52), (1.00, .56)], 'y', *sorted((s * .88, s * 1.3))))
boolean(body, prism([(-.21, .20), (-.24, .25), (-.13, .30), (.13, .30), (.24, .25), (.21, .20)], 'x', 2.12, 2.6))

# headlamps: swept pocket cut in the wing top, dark lens and Y-shaped daylight LEDs set in it
for s in (1, -1):
    HL = [(2.20, .47), (2.10, .74), (1.66, .865), (1.80, .70), (1.93, .53)]
    HL = HL if s > 0 else mirror(HL)
    lens = inlay(body, HL, 'z', .41, .95, GLASS, f'BB_lamp_{s}', (0, 0, -.014)); parts.append(lens)
    for k, (a, b, w) in enumerate((((2.10, .60), (1.93, .665), .022), ((1.93, .665), (1.72, .825), .020), ((1.93, .665), (1.87, .60), .018))):
        d = (Vector(b) - Vector(a)).normalized(); n = Vector((-d.y, d.x)) * w / 2; a, b = Vector(a), Vector(b)
        q = [tuple(a + n), tuple(b + n), tuple(b - n), tuple(a - n)]; q = q if s > 0 else mirror(q)
        parts.append(inlay(body, q, 'z', .41, .95, LED, f'BB_led_{s}_{k}', (0, 0, -.009)))
    boolean(body, prism(grow(HL, .005), 'z', .40, .95))

# rear fascia: full-width dark recess, Y tail lamps, hexagonal exhaust, big diffuser
boolean(body, prism([(-.82, .60), (-.775, .755), (-.30, .775), (.30, .775), (.775, .755), (.82, .60), (.46, .49), (-.46, .49)], 'x', -2.7, -2.27))
boolean(body, prism([(-.80, .1), (-.70, .40), (.70, .40), (.80, .1)], 'x', -2.7, -2.12))
# hood creases, door / bonnet shut lines
def groove(path, axis, a0, a1, w=.007):
    for p, q in zip(path, path[1:]):
        d = (Vector(q) - Vector(p)).normalized(); n = Vector((-d.y, d.x)) * w / 2; e = d * w * .4; p, q = Vector(p) - e, Vector(q) + e
        boolean(body, prism([tuple(p + n), tuple(q + n), tuple(q - n), tuple(p - n)], axis, a0, a1))
for s in (1, -1):
    groove([(.93, .79), (.78, .60), (.74, .20), (-.36, .20), (-.52, .50), (-.44, .86)], 'y', *sorted((s * .915, s * 1.2)))
    hood = [(1.12, .60), (1.66, .56), (2.10, .40), (2.12, .0)]
    groove([(x, s * y) for x, y in hood], 'z', .455, .9)
    # hood extractor slots
    q = [(1.70, .20), (1.42, .28), (1.36, .44), (1.50, .42)]
    boolean(body, prism(q if s > 0 else mirror(q), 'z', .50, .9))
shade(body, 28); shade(cabin, 28)
bvh = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())

# mesh and blades inside the openings
for s in (1, -1):
    parts += [beam((2.10, s * .33, .262), (1.93, s * .80, .272), .10, .014, PAINT, name='BB_front_blade'),
              beam((2.14, s * .44, .19), (2.05, s * .50, .35), .10, .014, CARBON, up=(0, 1, 0)),
              beam((-.60, s * .86, .36), (-.66, s * .90, .70), .10, .012, CARBON, up=(0, 1, 0))]
# splitter: thin carbon plate following the nose outline, with small end fences
nose = [(2.40, 0), (2.36, .30), (2.24, .62), (2.06, .90), (1.88, .955), (1.86, .70), (1.86, 0)]
parts.append(plate(nose + [(x, -y) for x, y in nose[-2:0:-1]], 'z', .092, .112, CARBON, .004, 'BB_splitter'))
for s in (1, -1):
    parts.append(plate([(2.05, .10), (1.88, .10), (1.88, .21), (1.95, .20)], 'y', *sorted((s * .935, s * .95)), CARBON, .003))
    skirt = [(1.04, .90), (.95, .955), (-.70, .985), (-.86, 1.0), (-.88, .86), (1.04, .84)]
    parts.append(plate(skirt if s > 0 else mirror(skirt), 'z', .095, .125, CARBON, .004, 'BB_skirt'))
    parts.append(plate([(-.40, .12), (-.86, .12), (-.86, .24), (-.76, .24)], 'y', *sorted((s * .985, s * 1.0)), CARBON, .003))

# engine deck: hexagonal slats stepping down the spine over a dark bay
boolean(cabin, prism([(-.74, -.36), (-.80, -.40), (-1.95, -.30), (-2.0, 0), (-1.95, .30), (-.80, .40), (-.74, .36)], 'z', .84, 1.4))
boolean(body, prism([(-.80, -.36), (-1.95, -.27), (-1.95, .27), (-.80, .36)], 'z', .70, 1.4))
for k in range(5):
    x = -.86 - k * .235; w = .37 - k * .018; z = 1.062 - k * .040
    q = [(-w, 0), (-w * .62, 1), (w * .62, 1), (w, 0)]
    pts = [(x + .02, -w), (x + .02, w), (x - .10, w * .92), (x - .17, w * .55), (x - .17, -w * .55), (x - .10, -w * .92)]
    sl = plate(pts, 'z', -.009, .009, CARBON, .003, 'BB_slat'); sl.data.transform(Matrix.Translation((-x, 0, 0))); sl.data.transform(Matrix.Rotation(.02, 4, 'Y'))
    sl.location = (x, 0, z); parts.append(sl)
parts.append(plate([(-.72, 1.02), (-2.0, .84), (-2.0, .82), (-.72, .82)], 'y', -.012, .012, CARBON, .003))

# rear details
for s in (1, -1):
    # two clean Y lamps per side: a stem that splits into an upper and a lower arm
    for y0 in (.36, .575):
        for a, b in (((y0, .690), (y0 + .075, .690)), ((y0 + .075, .690), (y0 + .165, .742)), ((y0 + .075, .690), (y0 + .165, .638))):
            parts.append(beam((-2.292, s * a[0], a[1]), (-2.292, s * b[0], b[1]), .024, .020, TAIL, up=(0, 0, 1), name='BB_tail', bw=.002))
for z in (.53, .565, .60, .635): parts.append(beam((-2.285, -.40 - (z-.53), z), (-2.285, .40 + (z-.53), z), .012, .010, CARBON, bw=.002))
hexa = lambda r, k=1.: [(r * k * math.cos(math.radians(a)), .475 + r * math.sin(math.radians(a))) for a in range(0, 360, 60)]
boolean(body, prism(hexa(.112, 1.25), 'x', -2.6, -2.10))
ex = plate(hexa(.125, 1.25), 'x', -2.385, -2.20, CARBON, .006, 'BB_exhaust_frame'); boolean(ex, prism(hexa(.105, 1.25), 'x', -2.5, -2.23)); parts.append(shade(ex, 35))
for y in (-.055, .055):
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=.047, depth=.13, location=(-2.33, y, .475), rotation=(0, math.pi / 2, 0)); o = bpy.context.object
    o.data.materials.append(CHROME); bpy.ops.object.transform_apply(location=True, rotation=True)
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=.040, depth=.13, location=(-2.36, y, .475), rotation=(0, math.pi / 2, 0)); c = bpy.context.object
    c.data.materials.append(DARK); bpy.ops.object.transform_apply(location=True, rotation=True); boolean(o, c); parts.append(shade(o, 35))
parts.append(plate([(-1.80, .13), (-2.36, .33), (-2.37, .345), (-1.80, .15)], 'y', -.74, .74, CARBON, .004, 'BB_diffuser'))
for y in (-.66, -.42, -.20, .20, .42, .66):
    parts.append(plate([(-1.86, .15), (-2.36, .33), (-2.385, .20), (-2.33, .115), (-1.92, .11)], 'y', y - .008, y + .008, CARBON, .003, 'BB_fin'))

# rear wing: aerofoil on two swan-neck struts with end plates
bm = bmesh.new(); rs = []
for y, dx, dz, c in ((-.90, -.05, -.012, .25), (-.55, 0, 0, .29), (0, .05, .012, .31), (.55, 0, 0, .29), (.90, -.05, -.012, .25)):
    prof = [(0, 0), (.10, .020), (.45, .030), (1, .012), (1, .004), (.45, -.006), (.10, -.012)]
    rs.append([bm.verts.new((-2.03 + dx - p * c, y, 1.105 + dz + t + p * c * .13)) for p, t in prof])
for a, b in zip(rs, rs[1:]):
    for i in range(7): bm.faces.new((a[i], a[(i+1) % 7], b[(i+1) % 7], b[i]))
bm.faces.new(rs[0]); bm.faces.new(rs[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
parts.append(shade(to_obj('BB_wing', bm, [CARBON]), 40))
for s in (1, -1):
    parts.append(plate([(-1.98, 1.02), (-2.06, 1.115), (-2.36, 1.155), (-2.35, 1.05)], 'y', *sorted((s * .895, s * .91)), PAINT, .004, 'BB_endplate'))
    parts.append(plate([(-1.92, .84), (-2.02, 1.09), (-2.16, 1.12), (-2.20, 1.10), (-2.08, 1.07), (-2.08, .84)], 'y', *sorted((s * .44, s * .458)), CARBON, .003, 'BB_strut'))
# mirrors
for s in (1, -1):
    parts.append(beam((.72, s * .80, .765), (.70, s * 1.0, .865), .07, .014, CARBON))
    bm = bmesh.new(); f = [(-.05, .82), (.115, .845), (.10, .925), (-.05, .925)]; b = [(-.03, .84), (.075, .86), (.07, .905), (-.03, .905)]
    v0 = [bm.verts.new((.645, s * (1.02 + y), z)) for y, z in f]; v1 = [bm.verts.new((.76, s * (1.01 + y), z)) for y, z in b]
    bm.faces.new(v0); bm.faces.new(v1)
    for i in range(4): bm.faces.new((v0[i], v0[(i+1) % 4], v1[(i+1) % 4], v1[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); parts.append(bevel(to_obj('BB_mirror', bm, [PAINT]), .012, 3))
    parts.append(plate([(s * (1.02 + y * .92 + .002), .015 + z * .982) for y, z in f], 'x', .640, .646, GLASS, .001))
# wheel-well liners and floor so nothing shows through
for s in (1, -1):
    for cx, y in ((WF, .70), (WR, .64)): parts.append(shade(prism(arch(cx, R + .03), 'y', *sorted((s * (y - .03), s * y)), DARK), 30))

# ---------------------------------------------------------------- wheels (origin at the hub; calipers separate)
def wheel(name, width, rim, x, s):
    hw = width / 2; obs = []
    def lathe(prof, m, steps=40):
        bm = bmesh.new(); vs = [bm.verts.new((r, y, 0)) for r, y in prof]; es = [bm.edges.new(p) for p in zip(vs, vs[1:])]
        bmesh.ops.spin(bm, geom=vs + es, axis=(0, 1, 0), cent=(0, 0, 0), angle=2 * math.pi, steps=steps, use_merge=True)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); obs.append(shade(to_obj('w', bm, [m]), 40))
    lathe([(rim, -hw + .01), (R - .03, -hw), (R - .004, -hw + .03), (R, 0), (R - .004, hw - .03), (R - .03, hw), (rim, hw - .01)], TIRE)
    lathe([(rim + .001, hw - .008), (rim + .001, hw + .002), (rim - .012, hw + .002), (rim - .016, hw - .02), (rim - .022, -hw + .02), (rim, -hw + .02)], RIM)
    lathe([(rim - .013, hw + .003), (rim - .004, hw + .004), (rim + .001, hw + .001)], LIP)
    lathe([(.001, -.012), (rim - .05, -.012), (rim - .05, .012), (.08, .012), (.001, .012)], DISC, 32)
    lathe([(.001, hw - .025), (.045, hw - .025), (.062, hw - .045), (.07, .0)], RIM, 20)
    P = lambda r, a, y: (r * math.cos(a), y, r * math.sin(a))
    for k in range(5):
        a = k * 2 * math.pi / 5 + math.pi / 2; m0 = .155
        obs.append(beam(P(.045, a, hw - .05), P(m0, a, hw - .03), .042, .026, RIM, up=(0, 1, 0), bw=.005))
        for e in (-1, 1):
            obs.append(beam(P(m0 - .012, a + e * .03, hw - .03), P(rim - .006, a + e * .27, hw - .008), .026, .024, RIM, up=(0, 1, 0), bw=.004))
    w = join(name, obs)
    c = plate([(rim * .62 * math.cos(math.radians(d)), rim * .62 * math.sin(math.radians(d))) for d in range(110, 171, 12)] +
              [((rim - .028) * math.cos(math.radians(d)), (rim - .028) * math.sin(math.radians(d))) for d in range(170, 109, -12)], 'y', -.03, .045, CALIPER, .006, name + '_caliper')
    if s < 0:
        for o in (w, c):
            o.data.transform(Matrix.Scale(-1, 4, (0, 1, 0))); o.data.flip_normals()
    for o in (w, c): o.location = (x, s * ((.975 if x > 0 else .995) - hw), R)
for s, t in ((1, 'L'), (-1, 'R')):
    wheel('BB_wheel_F' + t, .255, .262, WF, s); wheel('BB_wheel_R' + t, .33, .270, WR, s)

shell = join('BB_shell', [body, cabin] + parts + glass)
tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in scene.objects if o.type == 'MESH'}
print('TRIS', sum(tris.values()), tris)
bb = [shell.matrix_world @ v.co for v in shell.data.vertices]
print('SIZE', [round(max(v[i] for v in bb) - min(v[i] for v in bb), 3) for i in range(3)])
if 'glb' in SHOTS: bpy.ops.export_scene.gltf(filepath=f'{OUT}/BigBull.glb', export_apply=True, export_yup=True)

# ---------------------------------------------------------------- studio previews
w = bpy.data.worlds.new('w'); scene.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs['Color'].default_value = (.62, .63, .64, 1); w.node_tree.nodes['Background'].inputs['Strength'].default_value = .35
bpy.ops.mesh.primitive_plane_add(size=80); bpy.context.object.data.materials.append(mat('studio', '8e8a84', .42))
def area(loc, sx, sy, e):
    bpy.ops.object.light_add(type='AREA', location=loc); L = bpy.context.object; L.data.shape = 'RECTANGLE'; L.data.size = sx; L.data.size_y = sy; L.data.energy = e
    L.rotation_euler = (Vector((0, 0, .5)) - L.location).to_track_quat('-Z', 'Y').to_euler()
area((0, 0, 6), 7, 3.5, 1300); area((6, -6, 3.2), 3, 3, 1500); area((-5, 6, 2.5), 5, 5, 250); area((-7, -3, 2.2), 3, 3, 700)
scene.render.engine = 'CYCLES'; scene.cycles.samples = SAMPLES; scene.cycles.use_denoising = True
scene.view_settings.view_transform = 'Standard'; scene.view_settings.exposure = -.75
CAMS = {'front': ((5.4, -4.3, 1.35), (.15, 0, .5), 44), 'side': ((0, -9.2, .8), (0, 0, .58), 55), 'rear': ((-5.2, -4.2, 1.6), (-.2, 0, .55), 44), 'top': ((-3.9, -1.9, 2.9), (-.9, 0, .8), 50), 'low': ((5.6, -1.3, .75), (0, -.1, .5), 50)}
RES = (1600, 800) if SAMPLES > 40 else (1000, 500)
for n in SHOTS:
    if n not in CAMS: continue
    loc, tgt, lens = CAMS[n]; bpy.ops.object.camera_add(location=loc); c = bpy.context.object; c.data.lens = lens
    c.rotation_euler = (Vector(tgt) - c.location).to_track_quat('-Z', 'Y').to_euler(); scene.camera = c
    scene.render.resolution_x, scene.render.resolution_y = RES; scene.render.filepath = f'{OUT}/{n}.png'; bpy.ops.render.render(write_still=True)

# ZX: the user's custom mid-engine two-seat sports car with scissor doors (vehicles/zx/README.md),
# built procedurally with Blender's Python module (pip package `bpy`), no GUI needed.
# Run:  python zx_car.py -- <out_dir> [shots] [samples] [paint_hex] [paint_roughness]
#   shots: comma list of glb,hero,side,rear,top,open,interior,cabin,swatch
# Axes: +x forward, +y left, +z up. Units: metres. Ground at z = 0.
import bpy, bmesh, math, sys, os
from mathutils import Vector, Matrix

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = ARGS[0]
SHOTS = ARGS[1].split(',') if len(ARGS) > 1 else ['hero']
SAMPLES = int(ARGS[2]) if len(ARGS) > 2 else 96
PAINT_HEX = ARGS[3] if len(ARGS) > 3 else '6fa8c8'   # user 2026-12-13: matte glacier blue
PAINT_ROUGH = float(ARGS[4]) if len(ARGS) > 4 else .52
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col = scene.collection
W = 0.99                 # half width
WF, WR = 1.45, -1.40     # axle x
RF, RR = 0.345, 0.355    # tyre radius

# ------------------------------------------------------------------ materials
def srgb(h): return tuple((int(h[i:i+2], 16) / 255) ** 2.2 for i in (0, 2, 4))

def principled(name, hexc, rough=.4, metal=0., coat=0., trans=0., emit=None, estr=0., alpha=1.):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*srgb(hexc), 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Transmission Weight'].default_value = trans
    if emit:
        b.inputs['Emission Color'].default_value = (*srgb(emit), 1)
        b.inputs['Emission Strength'].default_value = estr
    return m

def textured(m, kind, scale, strength=.3, tint=None):
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    if kind == 'checker':
        t = nt.nodes.new('ShaderNodeTexChecker'); t.inputs['Scale'].default_value = scale
        t.inputs['Color1'].default_value = (*srgb(tint[0]), 1); t.inputs['Color2'].default_value = (*srgb(tint[1]), 1)
        nt.links.new(tc.outputs['Object'], t.inputs['Vector']); nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
        return m
    t = nt.nodes.new('ShaderNodeTexNoise' if kind == 'noise' else 'ShaderNodeTexVoronoi')
    t.inputs['Scale'].default_value = scale
    nt.links.new(tc.outputs['Object'], t.inputs['Vector'])
    bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = strength
    nt.links.new(t.outputs['Fac' if kind == 'noise' else 'Distance'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], b.inputs['Normal'])
    return m

PAINT = principled('ZX_paint', PAINT_HEX, PAINT_ROUGH, .12, 0. if PAINT_ROUGH > .45 else 1.)  # matte by default
PAINT_DEEP = principled('ZX_paint_deep', '5786a2', PAINT_ROUGH, .12)   # one step deeper, so the scoop reads on matte paint
GLASS = principled('ZX_glass', '3a4446', .03, 0., 0., 1.0)
BLACK = principled('ZX_gloss_black', '121314', .18, 0., .8)
SATIN = principled('ZX_satin_black', '1a1b1c', .55)
GAP = principled('ZX_gap', '050505', .9)
CARBON = textured(principled('ZX_carbon', '1b1c1e', .38, 0., .35), 'checker', 900, tint=('202226', '141517'))
MESH = textured(principled('ZX_grille', '0c0c0d', .5, .3), 'voronoi', 140, .8)
RIM = principled('ZX_rim_forged', '3a3b3e', .34, 1.0)
LIP = principled('ZX_rim_lip', 'cfcbc4', .14, 1.0)
CALIPER = principled('ZX_caliper', 'e0b021', .35, 0., .6)   # user: yellow calipers
DISC = principled('ZX_disc', '6b6b6b', .35, 1.0)
TIRE = textured(principled('ZX_tire', '1c1c1c', .82), 'noise', 600, .05)
LED = principled('ZX_led', 'ffffff', .1, emit='f6f4ee', estr=8)
LAMP_HOUSING = principled('ZX_lamp_housing', '1e2124', .15, .6)
TAIL = principled('ZX_tail', '5a0f0c', .2, emit='d8352a', estr=6)
CHROME = principled('ZX_exhaust', 'd6d0c6', .34, 1.0)   # brushed stainless: stays bright on the leaning tail
# interior colour themes (discussion 2026-12-13): main leather, alcantara inserts/rim, accent stitching
INTERIORS = {
    'I0': ('7c4d31', '34353a', 'a29a8c'),   # cognac demo
    'I1': ('1d1e21', '2c2d31', '6fa8c8'),   # all black, glacier-blue accents
    'I2': ('1d1e21', '2c2d31', 'e0b021'),   # all black, caliper-yellow accents
    'I3': ('b9b4aa', '3a3b3f', '6fa8c8'),   # warm grey leather, dark alcantara, blue accents
    'I4': ('26303d', '2a2c31', 'b07a4c'),   # deep navy leather, tan accents
}
INT = os.environ.get('ZX_INT', 'I3')   # user 2026-12-13: I3 warm grey + glacier blue
LEATHER = textured(principled('ZX_leather', INTERIORS[INT][0], .5), 'noise', 260, .12)
ALCANTARA = textured(principled('ZX_alcantara', INTERIORS[INT][1], .95), 'noise', 500, .08)
ACCENT = principled('ZX_accent', INTERIORS[INT][2], .45)
# ambient light strips (user 2026-12-13: yes), glacier blue, glow at night
DARK_LEATHER = principled('ZX_leather_dark', '3d3f44', .5)   # passenger seat, so the driver's side stands out
HEADLINER = principled('ZX_headliner', '4a4743', .95, emit='8a857d', estr=.45)
AMBIENT = principled('ZX_ambient', '6fa8c8', .3, emit='6fa8c8', estr=2.5)
WEBBING = textured(principled('ZX_harness_webbing', '2f3236', .8), 'noise', 1200, .15)
TRIM = principled('ZX_interior_trim', '2a2b2e', .6)
CARPET = textured(principled('ZX_carpet', '232427', 1.0), 'noise', 900, .2)
METAL_TRIM = principled('ZX_metal_trim', 'a29a8c', .3, 1.0)
FLOOR = principled('studio_floor', '8e8a84', .42)

# ------------------------------------------------------------------ mesh helpers
def link(name, me):
    ob = bpy.data.objects.new(name, me); col.objects.link(ob); return ob

def bm_to_obj(name, bm, mats):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(m)
    return link(name, me)

def bake(ob):
    """Apply all modifiers (no operator context needed)."""
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    old = ob.data; ob.modifiers.clear(); ob.data = me
    if old.users == 0: bpy.data.meshes.remove(old)
    return ob

def smooth(ob, on=True):
    for p in ob.data.polygons: p.use_smooth = on
    return ob

def outward(bm, up_axis=2):
    """Make the face with the highest centre point outward (+up)."""
    bm.faces.ensure_lookup_table()
    f = max(bm.faces, key=lambda f: f.calc_center_median()[up_axis])
    if f.normal[up_axis] < 0:
        for f in bm.faces: f.normal_flip()

def loft_x(name, stations, mats, closed=True, caps=True, sub=3, creases=None):
    """stations: [(x, [(y, z), ...])] rings along x; subdivided cage.
    creases: {ring index: sharpness 0..1} for the longitudinal character lines."""
    bm = bmesh.new()
    rings = [[bm.verts.new((x, y, z)) for (y, z) in r] for x, r in stations]
    n = len(rings[0]); m = n if closed else n - 1
    for a, b in zip(rings, rings[1:]):
        for i in range(m): bm.faces.new((a[i], a[(i+1) % n], b[(i+1) % n], b[i]))
    if creases:
        cl = bm.edges.layers.float.get('crease_edge') or bm.edges.layers.float.new('crease_edge')
        for a, b in zip(rings, rings[1:]):
            for i, c in creases.items():
                e = bm.edges.get((a[i], b[i]))
                if e: e[cl] = c
    if caps: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    if closed and caps: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    else: outward(bm)
    ob = bm_to_obj(name, bm, mats)
    if sub:
        s = ob.modifiers.new('sub', 'SUBSURF'); s.levels = s.render_levels = sub
    return smooth(ob)

def loft_y(name, stations, mats, sub=2):
    """stations: [(y, [(x, z), ...])] closed rings along y."""
    bm = bmesh.new()
    rings = [[bm.verts.new((x, y, z)) for (x, z) in r] for y, r in stations]
    n = len(rings[0])
    for a, b in zip(rings, rings[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i+1) % n], b[(i+1) % n], b[i]))
    bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = bm_to_obj(name, bm, mats)
    s = ob.modifiers.new('sub', 'SUBSURF'); s.levels = s.render_levels = sub
    return smooth(ob)

def prism(name, pts, axis, a0, a1, mat=GAP):
    """Extrude a 2-D polygon along an axis. axis 'y': pts are (x, z); axis 'z': pts are (x, y)."""
    bm = bmesh.new()
    def v(p, a):
        return (p[0], a, p[1]) if axis == 'y' else (p[0], p[1], a) if axis == 'z' else (a, p[0], p[1])
    lo = [bm.verts.new(v(p, a0)) for p in pts]; hi = [bm.verts.new(v(p, a1)) for p in pts]
    n = len(pts)
    bm.faces.new(lo); bm.faces.new(hi[::-1])
    for i in range(n): bm.faces.new((lo[i], lo[(i+1) % n], hi[(i+1) % n], hi[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm_to_obj(name, bm, [mat])

def offset_poly(pts, d):
    """Inset (d<0) / outset (d>0) a simple polygon by mitred offsets."""
    n = len(pts); area = sum(pts[i][0]*pts[(i+1) % n][1] - pts[(i+1) % n][0]*pts[i][1] for i in range(n))
    sgn = 1 if area > 0 else -1
    out = []
    for i in range(n):
        p0, p1, p2 = Vector(pts[i-1]), Vector(pts[i]), Vector(pts[(i+1) % n])
        e1 = (p1 - p0).normalized(); e2 = (p2 - p1).normalized()
        n1 = Vector((e1.y, -e1.x)) * sgn; n2 = Vector((e2.y, -e2.x)) * sgn
        bis = (n1 + n2); bis = bis.normalized() if bis.length > 1e-6 else n1
        out.append(tuple(p1 + bis * d / max(.3, bis.dot(n1))))
    return out

def boolean(target, cutter, op='DIFFERENCE', keep=False, transfer=False):
    m = target.modifiers.new('bool', 'BOOLEAN'); m.operation = op; m.object = cutter; m.solver = 'EXACT'
    if transfer: m.material_mode = 'TRANSFER'   # new faces take the cutter's material
    bake(target)
    if not keep: bpy.data.objects.remove(cutter)
    return target

def copy(ob, name):
    c = ob.copy(); c.data = ob.data.copy(); c.name = name; col.objects.link(c); return c

def prim(kind, name, mat, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), bevel=0, seg=3, smooth_on=True, **kw):
    getattr(bpy.ops.mesh, 'primitive_' + kind + '_add')(location=loc, rotation=rot, **kw)
    ob = bpy.context.object; ob.name = name; ob.scale = scale
    ob.data.materials.append(mat)
    if bevel:
        bpy.ops.object.transform_apply(scale=True)
        bv = ob.modifiers.new('bev', 'BEVEL'); bv.width = bevel; bv.segments = seg; bv.limit_method = 'ANGLE'
    if smooth_on: smooth(ob)
    return ob

def set_origin(ob, p):
    p = Vector(p)
    ob.data.transform(Matrix.Translation(-p)); ob.matrix_world = Matrix.Translation(p) @ ob.matrix_world
    return ob

def join(name, obs):
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in obs: bake(o); o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.join(); ob = bpy.context.object; ob.name = name
    return ob

# ------------------------------------------------------------------ body shell
def body_ring(w, sill, belt, sh):
    return [(-w*.84, sill - .07), (-w, sill), (-w*1.0, (sill+belt)/2), (-w, belt), (-w*.9, sh),
            (w*.9, sh), (w, belt), (w*1.0, (sill+belt)/2), (w, sill), (w*.84, sill - .07)]

BODY = [  # x, width factor, sill, beltline, shoulder
    (2.26, .70, .24, .38, .43), (2.17, .86, .19, .47, .55), (1.90, .97, .17, .59, .67),
    (1.45, 1.00, .17, .70, .80), (1.02, .965, .17, .66, .745), (0.40, .935, .17, .655, .76),
    (-0.30, .95, .17, .72, .84), (-0.95, 1.00, .18, .82, .93), (-1.40, 1.025, .19, .86, .965),
    (-1.88, 1.00, .22, .865, .955), (-2.17, .94, .30, .845, .915), (-2.27, .83, .40, .80, .855)]
# rear-end shape variants (user 2026-12-13: the R0 tail looked boxy and heavy)
# st: rear body stations; tz: tail-lamp centre z; ex/ez: exhaust x/z; fx: diffuser fin shift; wx/wz: wing shift
REARS = {
    'R0': dict(st=[(-1.88, 1.00, .22, .865, .955), (-2.17, .94, .30, .845, .915), (-2.27, .83, .40, .80, .855)], tz=.786, ex=-2.25, ez=.43, fx=0, wx=0, wz=0),
    'R1': dict(st=[(-1.88, 1.00, .24, .86, .95), (-2.12, .92, .36, .85, .92), (-2.25, .80, .60, .83, .88)], tz=.786, ex=-2.13, ez=.44, fx=.05, wx=0, wz=-.02),
    'R2': dict(st=[(-1.85, .98, .23, .85, .935), (-2.08, .86, .30, .79, .865), (-2.18, .70, .40, .73, .785)], tz=.715, ex=-2.15, ez=.42, fx=.08, wx=.08, wz=-.07),
    'R3': dict(st=[(-1.88, 1.00, .24, .86, .95), (-2.08, .93, .32, .84, .92), (-2.17, .90, .70, .835, .905), (-2.30, .84, .765, .815, .865)], tz=.79, ex=-2.07, ez=.46, fx=.07, wx=0, wz=0),
    'R4': dict(st=[(-1.85, .98, .24, .85, .935), (-2.06, .86, .38, .81, .875), (-2.20, .72, .62, .77, .81)], tz=.746, ex=-2.07, ez=.45, fx=.10, wx=.06, wz=-.005),
}
REAR = REARS[os.environ.get('ZX_REAR', 'R4')]   # user 2026-12-13: R4 (shorter, narrower, undercut)
BODY = BODY[:-3] + REAR['st']
TDZ, EDX, EDZ, FX, WX, WZ = REAR['tz'] - .786, REAR['ex'] + 2.25, REAR['ez'] - .43, REAR['fx'], REAR['wx'], REAR['wz']
body = loft_x('ZX_body', [(x, body_ring(W*f, s, b, h)) for x, f, s, b, h in BODY], [PAINT],
              creases={1: .95, 8: .95, 2: .5, 7: .5, 3: 1.0, 6: 1.0, 4: .9, 5: .9})
bake(body)

INLAYS = []
def inlay(name, pts, axis, a0, a1, mat, shift):
    piece = copy(body, name)
    boolean(piece, prism('icut', pts, axis, a0, a1), 'INTERSECT')
    piece.data.materials.clear(); piece.data.materials.append(mat)
    piece.location = Vector(shift); smooth(piece, False); INLAYS.append(piece)
    return piece
HL_STYLE = os.environ.get('ZX_HL', 'split')   # user 2026-12-13: H3 split (seg | vbar | split | pixel)
TL_STYLE = os.environ.get('ZX_TL', 'twin')   # user 2026-12-13: T3 twin staggered rows (bar | c | twin | dots)
LAMP_CUTS = []   # (pts, axis, a0, a1) slots cut into the body after the inlays are taken
TL_DARK = principled('ZX_tail_dark', '1a0a09', .2)
def circle(cy, cz, r, n=24):
    return [(cy + r * math.cos(2 * math.pi * i / n), cz + r * math.sin(2 * math.pi * i / n)) for i in range(n)]
for s_ in (1, -1):
    HL = [(2.32, s_*.50), (2.32, s_*.86), (1.72, s_*.96), (1.86, s_*.52)]
    def seg(t0, t1, q=HL):
        L = lambda p, r, t: (p[0] + (r[0] - p[0]) * t, p[1] + (r[1] - p[1]) * t)
        return [L(q[0], q[1], t0), L(q[0], q[1], t1), L(q[3], q[2], t1), L(q[3], q[2], t0)]
    hz = (.488, .515) if HL_STYLE == 'split' else (.455, .515)
    inlay(f'ZX_headlamp_{s_}', HL, 'z', hz[0], hz[1], LAMP_HOUSING, (-.022, 0, 0))
    LAMP_CUTS.append((HL, 'z', hz[0], hz[1]))
    if HL_STYLE == 'seg':
        for k, (t0, t1) in enumerate(((.04, .26), (.30, .50), (.54, .72), (.76, .96))):
            inlay(f'ZX_drl_{s_}_{k}', seg(t0, t1), 'z', .494, .507, LED, (-.012, 0, 0))
        for k, (t0, t1) in enumerate(((.20, .44), (.50, .74))):
            inlay(f'ZX_beam_{s_}_{k}', seg(t0, t1), 'z', .465, .482, LED, (-.016, 0, 0))
    elif HL_STYLE == 'vbar':
        for k in range(5):
            t0 = .06 + k * .18
            inlay(f'ZX_drl_{s_}_{k}', seg(t0, t0 + .09), 'z', .463, .508, LED, (-.012, 0, 0))
    elif HL_STYLE == 'pixel':
        for k in range(7):
            t0 = .05 + k * .13
            for r, (z0, z1) in enumerate(((.490, .505), (.466, .481))):
                inlay(f'ZX_px_{s_}_{k}_{r}', seg(t0, t0 + .09), 'z', z0, z1, LED, (-.012 - .004 * r, 0, 0))
    elif HL_STYLE == 'split':
        inlay(f'ZX_drl_{s_}', seg(.02, .98), 'z', .499, .509, LED, (-.010, 0, 0))
        LOW = [(2.45, s_*.50), (2.45, s_*.76), (2.0, s_*.80), (2.0, s_*.52)]
        inlay(f'ZX_lowlamp_{s_}', LOW, 'z', .335, .395, LAMP_HOUSING, (-.025, 0, 0))
        LAMP_CUTS.append((LOW, 'z', .335, .395))
        for k, (y0, y1) in enumerate(((.52, .60), (.63, .71))):
            inlay(f'ZX_beam_{s_}_{k}', [(2.45, s_*y0), (2.45, s_*y1), (2.0, s_*y1), (2.0, s_*y0)], 'z', .345, .385, LED, (-.018, 0, 0))
TL = [(-2.0, -.74*W), (-2.0, .74*W), (-2.5, .74*W), (-2.5, -.74*W)]
def tail_box(y0, y1, z0, z1, mat=TAIL, d=.012, name='ZX_tail'):
    inlay(name, [(-2.0, y0), (-2.0, y1), (-2.5, y1), (-2.5, y0)], 'z', z0, z1, mat, (d, 0, 0))
if TL_STYLE == 'bar':
    for k in range(-8, 9):
        y0 = k * .088 - .036; y1 = y0 + .072
        if abs(k) == 8: y0, y1 = (y0, y1 + .02) if k > 0 else (y0 - .02, y1)
        tail_box(y0, y1, .777, .803)
    inlay('ZX_tail_lens', TL, 'z', .775, .805, TL_DARK, (.018, 0, 0)); LAMP_CUTS.append((TL, 'z', .775, .805))
elif TL_STYLE == 'twin':
    for k in range(-8, 9):
        y0 = k * .088 - .036; y1 = y0 + .072
        tail_box(y0, y1, .789 + TDZ, .803 + TDZ)
        if abs(k) < 8: tail_box(y0 + .044, y1 + .044, .768 + TDZ, .781 + TDZ)
    inlay('ZX_tail_lens', TL, 'z', .765 + TDZ, .806 + TDZ, TL_DARK, (.018, 0, 0)); LAMP_CUTS.append((TL, 'z', .765 + TDZ, .806 + TDZ))
elif TL_STYLE == 'c':
    for s_ in (1, -1):
        lo, hi = sorted((s_ * .36 * W, s_ * .74 * W)); vlo, vhi = sorted((s_ * .655 * W, s_ * .74 * W))
        top = [(-2.0, lo), (-2.0, hi), (-2.5, hi), (-2.5, lo)]; vert = [(-2.0, vlo), (-2.0, vhi), (-2.5, vhi), (-2.5, vlo)]
        inlay('ZX_tail_lens', top, 'z', .775, .805, TL_DARK, (.018, 0, 0)); LAMP_CUTS.append((top, 'z', .775, .805))
        inlay('ZX_tail_lens_v', vert, 'z', .60, .805, TL_DARK, (.018, 0, 0)); LAMP_CUTS.append((vert, 'z', .60, .805))
        for k in range(4):
            a0 = .37 + k * .07
            y0, y1 = sorted((s_ * a0 * W, s_ * (a0 + .055) * W)); tail_box(y0, y1, .778, .802)
        for k in range(3):
            z0 = .612 + k * .052; tail_box(vlo + .006, vhi - .006, z0, z0 + .04)
elif TL_STYLE == 'dots':
    for s_ in (1, -1):
        for cy in (.46, .64):
            inlay('ZX_tail_lens', circle(s_ * cy * W, .735, .062), 'x', -2.5, -2.0, TL_DARK, (.018, 0, 0))
            LAMP_CUTS.append((circle(s_ * cy * W, .735, .062), 'x', -2.5, -2.0))
            inlay('ZX_tail_ring', circle(s_ * cy * W, .735, .047), 'x', -2.5, -2.0, TAIL, (.012, 0, 0))
# cockpit tub (cavity), side intakes, arches, lamp slots
TUB_X0, TUB_X1, TUB_W = 1.02, -0.62, W * .86
tub = prism('tub', [(TUB_X0, -TUB_W), (TUB_X0, TUB_W), (TUB_X1, TUB_W), (TUB_X1, -TUB_W)], 'z', .25, 2.0, LEATHER)
boolean(body, tub, transfer=True)   # cockpit walls in the interior leather, not body paint
# exterior details: user chose N1 + S1 + B1 on 2026-12-22 (previews/29-exterior-options.jpg; '0' = the older plain shape)
#   ZX_SIDE  S1 sharp crease with a scoop running into the intake | S2 recessed carbon flank under a rising line
#   ZX_NOSE  N1 two bonnet air outlets | N2 centre spine with one wide outlet and corner air curtains
#   ZX_TAILF B1 black centre only, painted corners with vertical outlets | B2 T-shaped black panel
SIDE, NOSE, TAILF = (os.environ.get(k, v) for k, v in (('ZX_SIDE', 'S1'), ('ZX_NOSE', 'N1'), ('ZX_TAILF', 'B1')))
def hit_y(x, z, s):
    ok, p, *_ = body.ray_cast(Vector((x, s * 3, z)), Vector((0, -s, 0))); return p.y if ok else s * W * .9
def hit_z(x, y):
    ok, p, *_ = body.ray_cast(Vector((x, y, 3)), Vector((0, 0, -1))); return p.z if ok else .5
def strip_cut(rows, mat, target=None):
    """Cut a recess that follows the body: rows of (outer a, outer b, floor b, floor a) points, lofted."""
    bm = bmesh.new(); vs = [[bm.verts.new(p) for p in row] for row in rows]
    for a, b in zip(vs, vs[1:]):
        for i in range(4): bm.faces.new((a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]))
    bm.faces.new(vs[0]); bm.faces.new(vs[-1][::-1])
    bmesh.ops.triangulate(bm, faces=bm.faces); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    boolean(target or body, bm_to_obj('scut', bm, [mat]), transfer=True)
def flank(s, st, mat):          # st: x, z top, z bottom, depth at top, depth at bottom
    strip_cut([[(x, s * 1.6, zt), (x, s * 1.6, zb), (x, hit_y(x, zb, s) - s * db, zb), (x, hit_y(x, max(zb, zt - .006), s) - s * dt, zt)] for x, zt, zb, dt, db in st], mat)
def bonnet(st, mat):            # st: x, y0, y1, depth at y0, depth at y1
    strip_cut([[(x, y0, 1.4), (x, y1, 1.4), (x, y1, hit_z(x, y1) - d1), (x, y0, hit_z(x, y0) - d0)] for x, y0, y1, d0, d1 in st], mat)
def lerp_rows(st, n=5):
    out = []
    for a, b in zip(st, st[1:]): out += [tuple(p + (q - p) * i / n for p, q in zip(a, b)) for i in range(n)]
    return out + [st[-1]]
NOSE_Z = (hit_z(1.52, .33), hit_z(1.68, .2))
if SIDE == 'S1':
    for s in (1, -1): flank(s, lerp_rows([(.94, .560, .520, .010, -.003), (.35, .618, .500, .036, -.003), (-.25, .682, .470, .058, -.003), (-.70, .735, .440, .066, .004)]), PAINT_DEEP)
    for s in (1, -1):                                   # dark shadow gap under the crease, widening toward the intake
        rows = [(.90, .5635, .5595, .003), (.35, .618, .6080, .005), (-.25, .682, .6640, .006), (-.70, .735, .7090, .006)]
        flank(s, lerp_rows([(x, a, b, d, d) for x, a, b, d in rows]), SATIN)
if SIDE == 'S2':
    for s in (1, -1): flank(s, lerp_rows([(.985, .345, .235, .012, .012), (.30, .395, .235, .014, .012), (-.30, .470, .235, .016, .012), (-.70, .560, .235, .018, .012)]), CARBON)
if NOSE == 'N1':
    for s in (1, -1): bonnet(lerp_rows([(1.86, s * .30, s * .36, .001, .001), (1.62, s * .22, s * .43, .022, .014), (1.40, s * .19, s * .47, .052, .036)]), SATIN)
if NOSE == 'N2':
    def chevron(yo, x0, x1, xo0, xo1, d0, d1):   # one V-shaped slot across the bonnet, centre tip forward
        ys = [k / 12 * yo for k in range(-12, 13)]; rows = []
        for y in ys:
            t = abs(y) / yo; a, b = x0 + (xo0 - x0) * t, x1 + (xo1 - x1) * t
            rows.append([(a, y, 1.4), (b, y, 1.4), (b, y, hit_z(b, y) - d1), (a, y, hit_z(a, y) - d0)])
        strip_cut(rows, SATIN)
    chevron(.50, 1.86, 1.70, 1.56, 1.50, .003, .046)
    for s in (1, -1): boolean(body, prism('curtain', [(s * .800, .40), (s * .835, .40), (s * .815, .20), (s * .780, .20)], 'x', 1.96, 2.5, SATIN), transfer=True)
for s in (1, -1):
    for wx, R in ((WF, RF), (WR, RR)):
        c = prim('cylinder', 'arch', SATIN, loc=(wx, s * W * 1.02, R - .005), rot=(math.pi/2, 0, 0), vertices=64, radius=R + .05, depth=.64)
        boolean(body, c, transfer=True)   # dark wheel wells
    intake = prism('intake', [(-0.66, .40), (-1.00, .43), (-1.02, .72), (-0.64, .80)], 'y',
                   s * W * .80, s * W * 1.4, SATIN)
    boolean(body, intake, transfer=True)   # dark duct walls
# front intake, rear lamp slot, exhaust ports
boolean(body, prism('fintake', [(2.0, -.56), (2.0, .56), (2.5, .60), (2.5, -.60)], 'z', .17, .31, SATIN), transfer=True)
for pts_, ax_, a0_, a1_ in LAMP_CUTS:
    boolean(body, prism('lslot', pts_, ax_, a0_, a1_, LAMP_HOUSING), transfer=True)
EXH = os.environ.get('ZX_EXH', 'trap')        # user 2026-12-13: E2 trap (twin | trap | quad | hidden)
DIFF = os.environ.get('ZX_DIFF', 'small')     # user 2026-12-13: D1 small (small | large)
RFACE = os.environ.get('ZX_RFACE', 'black')   # user 2026-12-13: F2 matte black (plain | black | carbon)
def trap_pts(cy, cz, w, h, k=.22):  # trapezoid, wider at the top
    return [(cy - w / 2 * (1 - k), cz - h / 2), (cy + w / 2 * (1 - k), cz - h / 2), (cy + w / 2, cz + h / 2), (cy - w / 2, cz + h / 2)]
PORTS = {'twin': [('round', s * .13, .43 + EDZ, .055) for s in (1, -1)],
         'quad': [('round', s * y, .40 + EDZ, .042) for s in (1, -1) for y in (.36, .47)],
         'trap': [('trap', s * .15, .42 + EDZ, (.20, .085)) for s in (1, -1)],
         'hidden': []}[EXH]
def surface_x(y, z):
    hit, loc, *_ = body.ray_cast(Vector((-4.0, y, z)), Vector((1, 0, 0)))
    return loc.x if hit else -2.2
# trapezoid tips: measure at the top edge (the undercut tail leans forward lower down) so they stand only ~1 cm proud
PORT_X = [surface_x(cy, cz if kind == 'round' else cz + r[1] / 2) for kind, cy, cz, r in PORTS]
# tail surface line just above and below each port (sampled before any port hole or valance cut)
PORT_LEAN = [(cz + r[1] / 2 + .015, cz - r[1] / 2 - .015, surface_x(cy, cz + r[1] / 2 + .015) - .022, surface_x(cy, cz - r[1] / 2 - .015) - .022)
             if kind == 'trap' else None for kind, cy, cz, r in PORTS]
for (kind, cy, cz, r), sx in zip(PORTS, PORT_X):
    EDX = sx + 2.25 - .012   # tips stand 12 mm proud of the local surface
    if kind == 'round':
        boolean(body, prim('cylinder', 'exh', CHROME, loc=(-2.25 + EDX, cy, cz), rot=(0, math.pi/2, 0), vertices=32, radius=r, depth=.4))
    else:
        boolean(body, prism('exh', trap_pts(cy, cz, *r), 'x', -2.5, -2.05, CHROME))
if EXH == 'hidden':
    slot = [(-2.0, -.42), (-2.0, .42), (-2.5, .42), (-2.5, -.42)]
    inlay('ZX_exhaust_grille', slot, 'z', .315, .36, MESH, (.025, 0, 0))
    boolean(body, prism('exh', slot, 'z', .315, .36, MESH))
DZ, DW = (.30, .6) if DIFF == 'small' else (.37, .70)
boolean(body, prism('diffuser', [(-1.95, -DW), (-1.95, DW), (-2.5, DW + .02), (-2.5, -DW - .02)], 'z', 0, DZ, SATIN), transfer=True)
DIFF_RX = surface_x(0, DZ + .01)
if RFACE != 'plain':  # lower rear face in a contrasting finish, split along a clean line
    VAL = [(-2.02, -1.3), (-2.02, 1.3), (-2.6, 1.3), (-2.6, -1.3)]
    valance = copy(body, 'ZX_rear_valance')
    VMESH = [[(-2.7, y, .598), (-2.7, y, .506), (surface_x(y, .506) + .020, y, .506), (surface_x(y, .598) + .020, y, .598)] for y in [k / 8 * .515 for k in range(-8, 9)]]
    def vcut():
        if TAILF == 'B1': return prism('vcut', [(-.60, .63), (.60, .63), (.46, .25), (-.46, .25)], 'x', -2.6, -1.95)
        if TAILF == 'B2': return prism('vcut', [(-1.3, .635), (1.3, .635), (1.3, .545), (.50, .545), (.38, .25), (-.38, .25), (-.50, .545), (-1.3, .545)], 'x', -2.6, -2.02)
        return prism('vcut', VAL, 'z', .25, .63)
    if TAILF == 'B1':                                  # vertical outlets in the painted corners
        for s in (1, -1): boolean(body, prism('cvent', [(s * .690, .59), (s * .715, .59), (s * .655, .36), (s * .630, .36)], 'x', -2.6, -2.03, SATIN), transfer=True)
    boolean(valance, vcut(), 'INTERSECT')
    for i_ in range(len(valance.data.materials)):
        if valance.data.materials[i_] == PAINT: valance.data.materials[i_] = SATIN if RFACE == 'black' else CARBON
    if TAILF == 'B1': strip_cut(VMESH, MESH, valance)     # framed hexagon mesh above the exhausts (2026-12-25)
    boolean(body, vcut())

# ------------------------------------------------------------------ greenhouse
def gh_ring(w, base, top):
    m = base + (top - base) * .55
    return [(-w, base), (-w*.965, m), (-w*.80, top), (-w*.3, top + .025), (w*.3, top + .025), (w*.80, top), (w*.965, m), (w, base)]
GH = [(1.30, .80, .62, .64), (1.05, .88, .64, .81), (0.60, .905, .70, 1.03), (0.15, .905, .73, 1.165),
      (-0.40, .895, .77, 1.205), (-0.95, .865, .83, 1.14), (-1.50, .77, .88, 1.02), (-1.95, .66, .895, .93),
      (-2.12, .60, .885, .89)]
def greenhouse(name, mats, shrink=0.):
    ob = loft_x(name, [(x, gh_ring(W*f - shrink, b - shrink, t - shrink)) for x, f, b, t in GH], mats, closed=False, caps=False, creases={2: .9, 5: .9, 1: .4, 6: .4})
    return ob
gh = greenhouse('ZX_greenhouse', [PAINT, HEADLINER])
so = gh.modifiers.new('solid', 'SOLIDIFY'); so.thickness = .022; so.offset = -1; so.material_offset = 1; so.use_rim = True
bake(gh)
glass = greenhouse('ZX_glass', [GLASS], shrink=.009)
so = glass.modifiers.new('solid', 'SOLIDIFY'); so.thickness = .005; so.offset = -1
bake(glass)

for ob_ in (gh, glass):                 # the hidden feet of the greenhouse must not reach into the wheel wells
    for s in (1, -1):
        for wx, R in ((WF, RF), (WR, RR)):
            boolean(ob_, prim('cylinder', 'warch', SATIN, loc=(wx, s * W * 1.02, R - .005), rot=(math.pi/2, 0, 0), vertices=64, radius=R + .053, depth=.66), transfer=True)
SIDE_WIN = [(0.94, .80), (0.55, 1.0), (0.12, 1.14), (-0.32, 1.16), (-0.57, 1.07), (-0.64, .885)]
for s in (1, -1):
    boolean(gh, prism('swin', SIDE_WIN, 'y', s * W * .735, s * W * 1.4))
boolean(gh, prism('wind', [(1.24, -.70*W), (1.24, .70*W), (0.20, .755*W), (0.20, -.755*W)], 'z', .5, 1.6))
boolean(gh, prism('rwin', [(-1.02, -.44*W), (-1.02, .44*W), (-1.86, .33*W), (-1.86, -.33*W)], 'z', .7, 1.6))
# engine deck under the rear window in dark trim, so no body colour shows behind the seats (2026-12-22)
deck_pts = [(-.615, .82), (-.95, .82), (-1.50, .72), (-1.90, .61)]
rear_deck = copy(body, 'ZX_rear_deck')
boolean(rear_deck, prism('deckcut', [(x, -w * W) for x, w in deck_pts] + [(x, w * W) for x, w in deck_pts[::-1]], 'z', .74, 1.3, SATIN), 'INTERSECT')
for i_ in range(len(rear_deck.data.materials)): rear_deck.data.materials[i_] = SATIN
rear_deck.location.z += .003
# two-tone (user 2026-12-13): gloss-black roof, A-pillars and window frames; rear buttresses stay body colour
gh.data.materials.append(BLACK)
_bm = bmesh.new(); _bm.from_mesh(gh.data)
for co, no in (((0, 0, .84), (0, 0, 1)), ((-.98, 0, 0), (1, 0, 0))):   # cut along the colour line, so it is not a saw-tooth
    bmesh.ops.bisect_plane(_bm, geom=_bm.verts[:] + _bm.edges[:] + _bm.faces[:], plane_co=co, plane_no=no, dist=1e-5)
_bm.to_mesh(gh.data); _bm.free()
for p_ in gh.data.polygons:
    if p_.material_index == 0 and p_.center.x > -0.98 and p_.center.z > .84:
        p_.material_index = 2

# ------------------------------------------------------------------ scissor doors
DOOR = [(0.985, .265), (-0.44, .265), (-0.56, .50), (-0.62, .86), (-0.61, 1.06), (-0.32, 1.19),
        (0.14, 1.18), (0.58, 1.05), (0.98, .82), (1.0, .60)]
DOOR_PIVOT = (0.86, None, .58)
doors = {}
for s, tag in ((1, 'L'), (-1, 'R')):
    y0, y1 = s * W * .72, s * W * 1.45
    parts = []
    for src, nm in ((body, 'skin'), (gh, 'frame'), (glass, 'glass')):
        piece = copy(src, f'door_{tag}_{nm}')
        boolean(piece, prism('dcut', offset_poly(DOOR, -.0035), 'y', y0, y1, GAP), 'INTERSECT')
        parts.append(piece)
        boolean(src, prism('dgap', offset_poly(DOOR, .0035), 'y', y0, y1, GAP))
    # inner trim panel and armrest, mirror
    yi = s * (TUB_W - .006)
    trim = prism('dtrim', offset_poly([(0.92, .30), (-0.50, .30), (-0.56, .70), (0.95, .70)], -.02), 'y', yi, yi - s * .03, LEATHER)
    arm = prim('cube', 'darm', ALCANTARA, loc=(0.25, s * (TUB_W - .06), .58), scale=(.30, .04, .03), bevel=.02)
    stalk = prim('cube', 'mstalk', BLACK, loc=(0.80, s * (W * .97), .80), scale=(.05, .07, .012), bevel=.01)
    mirror = loft_x('mirror', [(x, [(y + s*W*1.05 + s*.02, z + .845) for y, z in r]) for x, r in [
        (0.90, [(-.02, -.01), (.02, -.01), (.02, .01), (-.02, .01)]),
        (0.86, [(-.075, -.045), (.085, -.04), (.08, .045), (-.075, .04)]),
        (0.74, [(-.085, -.05), (.095, -.045), (.09, .05), (-.085, .045)]),
        (0.70, [(-.07, -.04), (.08, -.035), (.075, .04), (-.07, .035)])]], [BLACK], sub=2)
    # live side mirror (2026-12-25): the housing ends in a rim turned to the driver; the glass is its own object
    MS = Vector((.678, s * (W * 1.05 + .025), .845)); RS = Matrix.Rotation(s * .22, 3, 'Z') @ Matrix.Rotation(-.03, 3, 'Y')
    def rim(w, h, c, x, n=6):
        out = []
        for sy, sz, a0 in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)):
            for q in range(n + 1):
                a = (a0 + q / n) * math.pi / 2; out.append((x, sy * (w - c) + c * math.cos(a), sz * (h - c) + c * math.sin(a)))
        return out
    bm = bmesh.new()
    rings = [[bm.verts.new(p) for p in ps] for ps in (
        [Vector((.722, MS.y + y, MS.z + z)) for _, y, z in rim(.080, .044, .026, 0)],
        [MS + RS @ Vector(p) for p in rim(.092, .053, .026, .003)], [MS + RS @ Vector(p) for p in rim(.092, .053, .026, -.004)],
        [MS + RS @ Vector(p) for p in rim(.088, .049, .022, -.006)], [MS + RS @ Vector(p) for p in rim(.0865, .0475, .0205, -.0035)])]
    for a_, b_ in zip(rings, rings[1:]):
        for q in range(len(a_)): bm.faces.new((a_[q], a_[(q + 1) % len(a_)], b_[(q + 1) % len(b_)], b_[q]))
    bm.faces.new(rings[0]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mglass = bm_to_obj('mrim', bm, [BLACK])
    bm = bmesh.new(); uv = bm.loops.layers.uv.new(); pts = rim(.0865, .0475, .0205, -.0042)
    f = bm.faces.new([bm.verts.new(MS + RS @ Vector(p)) for p in reversed(pts)])
    for loop, (_, y, z) in zip(f.loops, reversed(pts)): loop[uv].uv = (.5 - y / .173, .5 + z / .095)
    bm.normal_update()
    if f.normal.x > 0: f.normal_flip()
    bm_to_obj(f'ZX_mirror_glass_{tag}', bm, [principled(f'ZX_mirror_{tag}', '8f999e', .08, 1.0)])
    glow = prim('cube', 'dglow', AMBIENT, loc=(0.2, s * (TUB_W - .040), .706), scale=(.62, .003, .003))
    # inner door details (2026-12-22): pull handle, speaker, window switches, map pocket, stitching
    ys_ = yi - s * .031                                  # face of the leather panel, cabin side
    def on(d): return ys_ - s * d
    trims = [prim('cube', 'dpanel', ALCANTARA, loc=(.30, on(.001), .645), scale=(.50, .004, .036), bevel=.004),     # dark insert under the light line
             prim('cube', 'dhandle_back', SATIN, loc=(.02, on(.007), .645), scale=(.085, .004, .022), bevel=.004)]
    trims.append(prim('cube', 'dhandle', METAL_TRIM, loc=(.02, on(.026), .645), scale=(.070, .005, .0085), bevel=.004))
    for dx in (-.060, .060): trims.append(prim('cube', 'dhandle_post', METAL_TRIM, loc=(.02 + dx, on(.016), .645), scale=(.006, .011, .0075), bevel=.002))
    trims.append(prim('cylinder', 'dspk_ring', METAL_TRIM, loc=(.70, on(.002), .455), rot=(math.pi / 2, 0, 0), vertices=56, radius=.084, depth=.012))
    trims.append(prim('cylinder', 'dspk', SATIN, loc=(.70, on(.004), .455), rot=(math.pi / 2, 0, 0), vertices=56, radius=.078, depth=.012, smooth_on=False))
    holes = bmesh.new()                                  # perforated grille: small flat dots in rings
    for q in range(1, 7):
        for h in range(q * 6):
            a = h * math.tau / (q * 6); cx_, cz_ = .70 + math.cos(a) * q * .0112, .455 + math.sin(a) * q * .0112
            holes.faces.new([holes.verts.new((cx_ + math.cos(b * math.pi / 3) * .0034, on(.0104), cz_ + math.sin(b * math.pi / 3) * .0034)) for b in (range(6) if s > 0 else range(5, -1, -1))])
    trims.append(bm_to_obj('dspk_holes', holes, [GAP]))
    trims.append(prim('cube', 'dspk_badge', ACCENT, loc=(.70, on(.0106), .455 - .066), scale=(.012, .0008, .0022)))
    trims.append(prim('cube', 'dpocket_in', GAP, loc=(.22, on(.004), .415), scale=(.24, .006, .036), bevel=.004))      # map pocket with a leather lip
    trims.append(prim('cube', 'dpocket', LEATHER, loc=(.22, on(.022), .388), scale=(.25, .008, .042), bevel=.007))
    trims.append(prim('cube', 'dpocket_glow', AMBIENT, loc=(.22, on(.022), .432), scale=(.235, .0016, .0012)))
    trims.append(prim('cube', 'dsw_plate', BLACK, loc=(.43, s * (TUB_W - .068), .612), scale=(.070, .024, .003), bevel=.002))   # window / lock switches on the armrest
    for i_, dx in enumerate((-.042, -.012, .030)): trims.append(prim('cube', 'dsw', METAL_TRIM if i_ < 2 else ACCENT, loc=(.43 + dx, s * (TUB_W - .068), .617), rot=(0, .14, 0), scale=(.011, .014, .003), bevel=.0015))
    for z_ in (.545, .5405): trims.append(prim('cube', 'dstitch', ACCENT, loc=(.20, on(.0006), z_ - .02), scale=(.66, .0008, .0007)))
    door = join(f'ZX_door_{tag}', parts + [trim, arm, stalk, mirror, mglass, glow] + trims)
    smooth(door)
    set_origin(door, (DOOR_PIVOT[0], s * W * .97, DOOR_PIVOT[2]))
    door.rotation_mode = 'YXZ'
    doors[tag] = door

# ------------------------------------------------------------------ switchable roof (user 2026-12-13)
# Every object named ZX_roof_* is the removable roof; the game hides them for the open car.
#   T (targa): only the panel above the seats lifts out, door frames and side glass stay.
#   S (spider): the whole top above the beltline goes, including the door frames and side glass
#               (the door-top pieces are parented to their doors so they swing with them when closed).
ROOF = os.environ.get('ZX_ROOF', 'T')
roof_parts = []
if ROOF == 'T':
    # user 2026-12-15 (option A): the panel folds in two and drops into the space behind the seats under
    # the black roof bar, which lifts as a stowage lid (ZX_tonneau, hinged at its rear edge); the game animates it
    def box(x0, x1, z0=1.04, w=.70): return prism('roofbox', [(x0, -W * w), (x0, W * w), (x1, W * w), (x1, -W * w)], 'z', z0, 1.6, GAP)
    for half, (x0, x1) in (('front', (.17, -.215)), ('rear', (-.215, -.60))):
        for src, nm in ((gh, ''), (glass, '_glass')):
            piece = copy(src, f'ZX_roof_{half}{nm}')
            boolean(piece, box(x0 - .002, x1 + .002), 'INTERSECT')
            roof_parts.append(piece)
    for src in (gh, glass):
        boolean(src, box(.17, -.60))
    # stowage lid: the roof-bar faces behind the opening, split off by face selection (a boolean here leaves a sliver)
    def split_faces(src, name, keep):
        part = copy(src, name)
        for ob, inside in ((part, True), (src, False)):
            bm = bmesh.new(); bm.from_mesh(ob.data)
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if keep(f.calc_center_median()) != inside], context='FACES')
            bm.to_mesh(ob.data); bm.free()
        return part
    tonneau = split_faces(gh, 'ZX_tonneau', lambda c: -.99 < c.x < -.59 and c.z > 1.0 and abs(c.y) < W * .72)
else:
    BELT = .905
    box = lambda: prism('roofbox', [(.19, -W * 1.5), (.19, W * 1.5), (-.64, W * 1.5), (-.64, -W * 1.5)], 'z', BELT, 1.6, GAP)
    for src, nm in ((gh, 'top'), (glass, 'top_glass')):
        piece = copy(src, f'ZX_roof_{nm}')
        boolean(piece, box(), 'INTERSECT'); boolean(src, box())
        roof_parts.append(piece)
    for tag, d in doors.items():
        piece = copy(d, f'ZX_roof_door_{tag}')
        boolean(piece, box(), 'INTERSECT'); boolean(d, box())
        piece.parent = d; piece.matrix_parent_inverse = d.matrix_world.inverted()
        roof_parts.append(piece)
    # the rear roof section behind the seats stays as a body-colour roll structure with flying buttresses

# ------------------------------------------------------------------ exterior details
details = []
def bevel_later(ob, w, seg=2):
    b = ob.modifiers.new('bev', 'BEVEL'); b.width = w; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(50)
    return ob
if NOSE == 'N1':                        # two slats inside each bonnet outlet
    for s in (1, -1):
        for x in (1.47, 1.56): details.append(prim('cube', 'ZX_bonnet_slat', CARBON, loc=(x, s * .33, NOSE_Z[0] - .012 - (1.56 - x) * .02), rot=(0, .30, 0), scale=(.022, .115, .003), bevel=.002))
if SIDE == 'S1':                        # carbon blade standing in the intake mouth
    for s in (1, -1): details.append(prim('cube', 'ZX_intake_blade', CARBON, loc=(-.80, s * W * .955, .59), rot=(s * -.05, .06, 0), scale=(.075, .006, .165), bevel=.005))
for s in (1, -1):
    details.append(prim('plane', f'ZX_intake_mesh_{s}', MESH, loc=(-.84, s * W * .82, .58), rot=(math.pi/2, 0, 0), scale=(.2, .2, 1)))
details.append(prim('plane', 'ZX_front_mesh', MESH, loc=(2.135, 0, .24), rot=(0, math.pi/2, 0), scale=(.08, .58, 1)))
details.append(prim('cube', 'ZX_front_blade', CARBON, loc=(2.185, 0, .240), rot=(0, -.12, 0), scale=(.030, .565, .0045), bevel=.003))
for s in (1, -1): details.append(prim('cube', 'ZX_front_strut', CARBON, loc=(2.178, s * .30, .240), scale=(.034, .005, .070), bevel=.003))
# splitter that follows the plan of the nose, joined to the body by a dark chin (2026-12-25: it was a loose plank before)
NOSE_PLAN = [(0, 2.205), (.16, 2.204), (.30, 2.200), (.43, 2.190), (.55, 2.176), (.63, 2.155), (.70, 2.126), (.76, 2.085), (.80, 2.045), (.84, 1.985), (.862, 1.93)]
def nose_outline(d, back):
    half = [(x + d, y) for y, x in NOSE_PLAN]
    return half + [(back, NOSE_PLAN[-1][0]), (back, -NOSE_PLAN[-1][0])] + [(x, -y) for x, y in half[:0:-1]]
details.append(bevel_later(prism('ZX_splitter', nose_outline(.045, 1.88), 'z', .104, .118, CARBON), .004))
details.append(prism('ZX_chin', nose_outline(-.022, 1.90), 'z', .112, .19, SATIN))
for s in (1, -1):                       # end plates
    details.append(prim('cube', 'ZX_splitter_end', CARBON, loc=(1.955, s * .866, .135), scale=(.070, .004, .026), bevel=.003))
details.append(prim('cube', 'ZX_side_skirt_L', CARBON, loc=(-.2, W * .935, .175), scale=(1.05, .04, .02), bevel=.01))
details.append(prim('cube', 'ZX_side_skirt_R', CARBON, loc=(-.2, -W * .935, .175), scale=(1.05, .04, .02), bevel=.01))
# diffuser plate and fins end flush with the tail (user 2026-12-13: no shelf sticking out behind the body)
DRX = DIFF_RX + .008                 # rear edge 8 mm inside the body surface just above the tunnel
DFX = -1.86                          # front edge, hidden inside the floor
DCX, DLX = (DRX + DFX) / 2, (DFX - DRX) / 2
DTILT = .18 if DIFF == 'small' else .22   # kicks up toward the rear
DRZ = DZ - .006 - DLX * math.sin(DTILT)    # centre height so the rear edge sits just under the tunnel roof
details.append(prim('cube', 'ZX_diffuser_roof', CARBON, loc=(DCX, 0, DRZ), rot=(0, DTILT, 0), scale=(DLX, .55 if DIFF == 'small' else .66, .008)))
NF, FP, FH = ((range(-2, 3), .18, .055) if DIFF == 'small' else (range(-3, 4), .15, .09))
ZR = DRZ + DLX * math.sin(DTILT) - .008   # plate underside at the rear edge
ZF = DRZ - DLX * math.sin(DTILT) - .008   # ... and at the front edge
for i in NF:   # thin triangular strakes: nothing at the front, deepest at the tail
    details.append(prism(f'ZX_fin_{i}', [(DFX + .04, ZF + .004), (DRX + .004, ZR + .004), (DRX + .004, ZR - FH), (DRX + .05, ZR - FH)],
                         'y', i * FP - .005, i * FP + .005, CARBON))
for k, ((kind, cy, cz, r), sx) in enumerate(zip(PORTS, PORT_X)):
    EDX = sx + 2.25 - .012
    if kind == 'round':
        details.append(prim('cylinder', f'ZX_exhaust_{k}', CHROME, loc=(-2.19 + EDX + .02, cy, cz), rot=(0, math.pi/2, 0), vertices=32, radius=r - .005, depth=.20, end_fill_type='NOTHING'))
        details.append(prim('cylinder', f'ZX_exhaust_in_{k}', GAP, loc=(-2.17 + EDX, cy, cz), rot=(0, math.pi/2, 0), vertices=32, radius=r - .008, depth=.08))
    else:
        w, h = r
        frame = prism(f'ZX_exhaust_{k}', trap_pts(cy, cz, w - .004, h - .004), 'x', -2.27 + EDX, -2.13 + EDX, CHROME)
        boolean(frame, prism('hole', trap_pts(cy, cz, w - .046, h - .040), 'x', -2.4, -2.0))
        # trim the tip parallel to the leaning tail so it stands ~2 cm proud along its whole height
        zt, zb, xt, xb = PORT_LEAN[k]
        k_ = (xb - xt) / (zb - zt)
        lean = [(xt + k_ * .1, zt + .1), (xb - k_ * .1, zb - .1), (-3.0, zb - .1), (-3.0, zt + .1)]
        boolean(frame, prism('lean', lean, 'y', cy - .3, cy + .3))
        details.append(frame)
        details.append(prism(f'ZX_exhaust_in_{k}', trap_pts(cy, cz, w - .046, h - .040), 'x', -2.165 + EDX, -2.13 + EDX, GAP))
# engine-cover louvres under the rear glass
for i in range(6):
    details.append(prim('cube', f'ZX_louvre_{i}', SATIN, loc=(-1.15 - i * .13, 0, .80 + .0), scale=(.035, .30, .01), bevel=.004))
details.append(prim('cube', 'ZX_engine_bay', SATIN, loc=(-1.45, 0, .70), scale=(.55, .34, .08), bevel=.03))
# ducktail lip
wing_prof = [(x + WX, z + WZ) for x, z in [(-1.96, .985), (-2.02, .998), (-2.11, .997), (-2.15, .987), (-2.09, .981), (-2.00, .979)]]
details.append(loft_y('ZX_wing', [(y, wing_prof) for y in (-.56*W, -.54*W, 0, .54*W, .56*W)], [CARBON], sub=1))
for s in (1, -1):
    details.append(prim('cube', f'ZX_wing_stand_{s}', CARBON, loc=(-2.06 + WX, s * .30, .915 + WZ), rot=(0, .25, 0), scale=(.035, .006, .068), bevel=.003))
    details.append(prim('cube', f'ZX_wing_plate_{s}', CARBON, loc=(-2.06 + WX, s * .56 * W, .99 + WZ), scale=(.10, .004, .018), bevel=.003))

# ------------------------------------------------------------------ wheels
def wheel(name, R, width, rim_r, x, side):
    bm = bmesh.new()
    hw = width / 2
    # bead, rim guard, bulging sidewall, shoulder, and four grooves round the tread (2026-12-25)
    half = [(rim_r - .005, hw - .022), (rim_r + .010, hw - .008), (rim_r + .016, hw - .012), (R - .045, hw), (R - .014, hw - .022), (R - .003, hw - .042)]
    tread = []
    for g in (.62, .22):
        yg = (hw - .042) * g; tread += [(R, yg + .0065), (R - .007, yg + .0045), (R - .007, yg - .0045), (R, yg - .0065)]
    side_ = half + tread
    prof = [(a, -b) for a, b in side_] + side_[::-1]
    vs = [bm.verts.new((r, y, 0)) for r, y in prof]
    es = [bm.edges.new((vs[i], vs[i+1])) for i in range(len(vs) - 1)]
    bmesh.ops.spin(bm, geom=vs + es, cent=(0, 0, 0), axis=(0, 1, 0), angle=2 * math.pi, steps=64, use_merge=True)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    tire = smooth(bm_to_obj(name + '_tire', bm, [TIRE]))
    parts = [tire]
    face_y = hw - .035
    barrel = prim('cylinder', 'barrel', RIM, rot=(math.pi/2, 0, 0), vertices=64, radius=rim_r, depth=width - .04, end_fill_type='NOTHING')
    lip = prim('torus', 'lip', LIP, loc=(0, face_y + .012, 0), rot=(math.pi/2, 0, 0), major_radius=rim_r - .004, minor_radius=.008, major_segments=56, minor_segments=8)
    hub = prim('cylinder', 'hub', RIM, loc=(0, face_y - .05, 0), rot=(math.pi/2, 0, 0), vertices=32, radius=.075, depth=.05, bevel=.01)
    # centre-lock nut in a bright ring
    cap = prim('cylinder', 'cap', BLACK, loc=(0, face_y - .018, 0), rot=(math.pi/2, 0, 0), vertices=6, radius=.033, depth=.024, bevel=.003, smooth_on=False)
    ring = prim('torus', 'capring', LIP, loc=(0, face_y - .025, 0), rot=(math.pi/2, 0, 0), major_radius=.044, minor_radius=.004, major_segments=32, minor_segments=6)
    parts += [barrel, lip, hub, cap, ring]
    N = 14; L = rim_r - .07; tilt = math.atan2(.035, L)
    for k in range(N):
        a = k * 2 * math.pi / N
        r_mid = (rim_r + .07) / 2
        sp = prim('cube', 'spoke', RIM, scale=(L / 2, .011, .0085), bevel=.004)
        M = Matrix.Rotation(-a, 4, 'Y') @ Matrix.Rotation(tilt, 4, 'Z')
        sp.rotation_euler = M.to_euler()
        sp.location = (math.cos(a) * r_mid, face_y - .03, math.sin(a) * r_mid)
        parts.append(sp)
    # brake rotor with drilled holes on a dark bell, and a caliper that wraps round its rim (2026-12-25)
    yd, rd = face_y - .102, rim_r - .038
    disc = prim('cylinder', 'disc', DISC, loc=(0, yd, 0), rot=(math.pi/2, 0, 0), vertices=56, radius=rd, depth=.028)
    bell = prim('cylinder', 'bell', SATIN, loc=(0, yd + .010, 0), rot=(math.pi/2, 0, 0), vertices=40, radius=rd * .60, depth=.030, bevel=.004)
    holes = bmesh.new()
    for q in range(20):
        for m_ in range(3):
            a, rr = (q + m_ * .30) * math.tau / 20, rd * (.69 + m_ * .115)
            holes.faces.new([holes.verts.new((math.cos(a) * rr + math.cos(b * math.pi / 3) * .0042, yd + .0146, math.sin(a) * rr + math.sin(b * math.pi / 3) * .0042)) for b in range(5, -1, -1)])
    parts += [disc, bell, bm_to_obj('dholes', holes, [GAP])]
    w = join(name, parts)
    ca = 2.45 if (x > 0) == (side > 0) else math.pi - 2.45      # behind the front axle, ahead of the rear one (side < 0 is turned round below)
    def sector(nm, r0, r1, half_deg, y0, y1, mat, n=12, taper=0.):
        h0, h1 = math.radians(half_deg), math.radians(half_deg - taper)
        pts = [(math.cos(ca - h0 + 2 * h0 * q / n) * r1, math.sin(ca - h0 + 2 * h0 * q / n) * r1) for q in range(n + 1)]
        pts += [(math.cos(ca + h1 - 2 * h1 * q / n) * r0, math.sin(ca + h1 - 2 * h1 * q / n) * r0) for q in range(n + 1)]
        return prism(nm, pts, 'y', y0, y1, mat)
    shell_ = sector(name + '_caliper', rd - .066, rd + .013, 33, yd - .040, yd + .040, CALIPER, taper=6)
    bev = shell_.modifiers.new('bev', 'BEVEL'); bev.width = .006; bev.segments = 2; bev.limit_method = 'ANGLE'; bev.angle_limit = math.radians(40)
    smooth(shell_)
    bits = [shell_]
    for h_ in (-19, 0, 19):                                         # piston covers on the outer face
        a = ca + math.radians(h_)
        bits.append(prim('cylinder', 'cpiston', CALIPER, loc=(math.cos(a) * (rd - .030), yd + .0405, math.sin(a) * (rd - .030)), rot=(math.pi/2, 0, 0), vertices=20, radius=.0165, depth=.008, bevel=.002, seg=2))
    bits.append(sector('cline', rd - .001, rd + .003, 27, yd + .034, yd + .0408, GAP))
    cal = join(name + '_caliper', bits); set_origin(cal, (0, 0, 0))
    if side < 0:
        for o in (w, cal):
            o.data.transform(Matrix.Rotation(math.pi, 4, 'Z'))
            o.location = Vector((-o.location.x, -o.location.y, o.location.z))
    yw = side * (W * (1.0 if x > 0 else 1.025) - .155)
    w.location = (x, yw, R)
    cal.location = Vector((x, yw, R)) + Vector((cal.location.x, cal.location.y, cal.location.z)) * Vector((1, 1, 1))
    return w, cal

wheels = []
for s, t in ((1, 'L'), (-1, 'R')):
    wheels.append(wheel(f'ZX_wheel_F{t}', RF, .255, .255, WF, s))
    wheels.append(wheel(f'ZX_wheel_R{t}', RR, .315, .262, WR, s))

# ------------------------------------------------------------------ interior
# user 2026-12-13: I3 warm grey + glacier blue, racing bucket seats, asymmetric driver-wrapped dashboard,
# round flat-bottom racing wheel, centre screen showing every piece of information (no touch input)
def bevel_mod(ob, w, seg=3):
    bv = ob.modifiers.new('bev', 'BEVEL'); bv.width = w; bv.segments = seg; bv.limit_method = 'ANGLE'
    return smooth(ob)

def interior():
    obs = []
    obs.append(prim('cube', 'ZX_carpet', CARPET, loc=((TUB_X0 + TUB_X1) / 2, 0, .262), scale=((TUB_X0 - TUB_X1) / 2 - .01, TUB_W - .01, .01)))
    # centre tunnel in dark alcantara, rising toward the dash, carbon top plate
    tun = [(x, [(-w, .27), (-w, h - .03), (-w * .8, h), (w * .8, h), (w, h - .03), (w, .27)])
           for x, w, h in ((-.45, .11, .42), (-.10, .12, .46), (.25, .125, .50), (.50, .13, .56), (.66, .13, .64))]
    obs.append(loft_x('ZX_tunnel', tun, [ALCANTARA], sub=2))
    # driver-side spine: a fin that rises from the tunnel into the dash and separates the driver's cockpit
    spine = prism('ZX_spine', [(.02, .47), (.40, .50), (.60, .58), (.64, .66), (.56, .66), (.38, .58), (.10, .52)], 'y', .125, .150, ALCANTARA)
    obs.append(bevel_mod(spine, .008))
    obs.append(prim('cube', 'ZX_spine_stitch', AMBIENT, loc=(.40, .152, .56), rot=(0, -.42, 0), scale=(.22, .002, .003)))
    # centre console (user 2026-12-13, ideas A + B + F): upper carbon bridge with an aircraft-style R/N/D
    # lever gate, a covered start button and three knurled gunmetal knobs; a lower floating carbon deck with
    # the phone pad and cup holders; glacier-blue light between the two levels
    def bz(x): return .59 + (x + .04) * (.10 / .68)      # top surface height along the bridge
    br = prism('ZX_bridge', [(.64, .655), (.64, .693), (-.04, .592), (-.04, .556)], 'y', -.095, .095, CARBON)
    obs.append(bevel_mod(br, .008))
    tilt_b = -math.atan(.10 / .68)
    def on_bridge(x, y, h=0.): return (x, y, bz(x) + h)
    def lean(v, ang): return Vector((math.sin(ang), 0, math.cos(ang))) * v
    KNOB = principled('ZX_knob_gunmetal', '6a6c70', .3, 1.0)
    # start button under a flip-up glacier-blue guard
    obs.append(prim('cylinder', 'ZX_start_ring', KNOB, loc=on_bridge(.50, .0, .006), rot=(0, tilt_b, 0), vertices=48, radius=.026, depth=.012))
    obs.append(prim('cylinder', 'ZX_start_button', TAIL, loc=on_bridge(.50, .0, .013), rot=(0, tilt_b, 0), vertices=48, radius=.019, depth=.006))
    hinge = Vector(on_bridge(.532, 0, .016)); psi = math.radians(62)
    obs.append(prim('cube', 'ZX_start_guard', ACCENT, loc=tuple(hinge + Vector((math.cos(psi), 0, math.sin(psi))) * .03),
                    rot=(0, -psi, 0), scale=(.03, .028, .0025), bevel=.002))
    for d in (-1, 1):
        obs.append(prim('cylinder', 'ZX_guard_hinge', KNOB, loc=tuple(hinge + Vector((0, d * .024, 0))), rot=(math.pi / 2, 0, 0), vertices=16, radius=.004, depth=.008))
    # aircraft-style lever gate: R / N / D
    gx = .36
    obs.append(prim('cube', 'ZX_gate', SATIN, loc=on_bridge(gx, 0, .012), rot=(0, tilt_b, 0), scale=(.055, .075, .012), bevel=.006))
    obs.append(prim('cube', 'ZX_gate_trim', KNOB, loc=on_bridge(gx, 0, .0245), rot=(0, tilt_b, 0), scale=(.050, .070, .0008)))
    for j, y_ in enumerate((-.042, 0, .042)):
        obs.append(prim('cube', f'ZX_gate_slot_{j}', GAP, loc=on_bridge(gx, y_, .0252), rot=(0, tilt_b, 0), scale=(.032, .0045, .0006)))
        ang = tilt_b - (.55 if j == 1 else .25)       # N pulled back, R and D forward
        base = Vector(on_bridge(gx, y_, .025))
        obs.append(prim('cylinder', f'ZX_lever_{j}', KNOB, loc=tuple(base + lean(.024, ang)), rot=(0, ang, 0), vertices=16, radius=.0045, depth=.048))
        obs.append(prim('cube', f'ZX_lever_grip_{j}', SATIN if j != 2 else ACCENT, loc=tuple(base + lean(.05, ang)), rot=(0, ang, 0), scale=(.009, .015, .008), bevel=.004))
        obs.append(prim('cube', f'ZX_gate_label_{j}', ACCENT, loc=on_bridge(gx + .062, y_, .0025), rot=(0, tilt_b, 0), scale=(.004, .006, .0006)))
    # three knurled gunmetal knobs: drive mode, temperature, volume
    for j, y_ in enumerate((-.055, 0, .055)):
        c = Vector(on_bridge(.215, y_, 0))
        obs.append(prim('cylinder', f'ZX_knob_base_{j}', SATIN, loc=tuple(c + Vector((0, 0, .003))), rot=(0, tilt_b, 0), vertices=48, radius=.026, depth=.006))
        obs.append(prim('cylinder', f'ZX_knob_{j}', KNOB, loc=tuple(c + Vector((0, 0, .016))), rot=(0, tilt_b, 0), vertices=72, radius=.021, depth=.022, smooth_on=False))
        obs.append(prim('cylinder', f'ZX_knob_cap_{j}', SATIN, loc=tuple(c + Vector((0, 0, .0275))), rot=(0, tilt_b, 0), vertices=48, radius=.017, depth=.002))
        obs.append(prim('cube', f'ZX_knob_mark_{j}', AMBIENT, loc=tuple(c + Vector((.011, 0, .0287))), rot=(0, tilt_b, 0), scale=(.005, .0012, .0005)))
    # padded leather elbow pad on the rear half of the bridge, glacier-blue stitched edge
    obs.append(prim('cube', 'ZX_bridge_pad', principled('ZX_pad_leather', '34353a', .5), loc=on_bridge(.06, 0, .006), rot=(0, tilt_b, 0), scale=(.095, .078, .008), bevel=.007))
    for d in (-1, 1):
        obs.append(prim('cube', 'ZX_bridge_pad_stitch', ACCENT, loc=on_bridge(.06, d * .066, .0145), rot=(0, tilt_b, 0), scale=(.085, .0008, .0004)))
    obs.append(prim('cube', 'ZX_bridge_inlay', KNOB, loc=on_bridge(.145, 0, .001), rot=(0, tilt_b, 0), scale=(.035, .004, .0008)))
    # lower floating deck following the tunnel, with light between the two levels
    def tz(x): return .46 + (x + .10) * (.10 / .60) + .012    # just above the tunnel top
    deck = prism('ZX_lower_deck', [(.50, tz(.50)), (.50, tz(.50) + .012), (.02, tz(.02) + .012), (.02, tz(.02))], 'y', -.092, .092, CARBON)
    obs.append(bevel_mod(deck, .004))
    tilt_d = -math.atan(.10 / .60)
    def on_deck(x, y, h=0.): return (x, y, tz(x) + .012 + h)
    for d in (-1, 1):
        obs.append(prim('cube', f'ZX_deck_glow_{d}', AMBIENT, loc=on_deck(.26, d * .093, -.006), rot=(0, tilt_d, 0), scale=(.24, .0015, .0015)))
        obs.append(prim('cube', f'ZX_bridge_glow_{d}', AMBIENT, loc=on_bridge(.30, d * .093, -.034), rot=(0, tilt_b, 0), scale=(.32, .0015, .0015)))
    obs.append(prim('cube', 'ZX_phone_pad', ALCANTARA, loc=on_deck(.36, 0, .001), rot=(0, tilt_d, 0), scale=(.085, .06, .0015), bevel=.002))
    obs.append(prim('cube', 'ZX_phone_glow', AMBIENT, loc=on_deck(.36, 0, .0004), rot=(0, tilt_d, 0), scale=(.088, .063, .0006)))
    for i, x_ in enumerate((.18, .09)):
        obs.append(prim('cylinder', f'ZX_cup_ring_{i}', KNOB, loc=on_deck(x_, 0, .002), rot=(0, tilt_d, 0), vertices=48, radius=.037, depth=.004))
        obs.append(prim('cylinder', f'ZX_cup_{i}', GAP, loc=on_deck(x_, 0, .0035), rot=(0, tilt_d, 0), vertices=48, radius=.032, depth=.002))
    # padded armrest / storage box between the seat backs
    arm = [(x, [(-.105, .27), (-.105, .55), (-.095, .585), (.095, .585), (.105, .55), (.105, .27)]) for x in (-.48, -.44, -.08, -.04)]
    obs.append(loft_x('ZX_armrest', arm, [LEATHER], sub=2))
    obs.append(prim('cube', 'ZX_armrest_seam', SATIN, loc=(-.26, 0, .586), scale=(.19, .0015, .0012)))
    for d in (-1, 1):
        obs.append(prim('cube', 'ZX_armrest_stitch', ACCENT, loc=(-.26, d * .085, .585), scale=(.18, .0015, .0012)))
    # engine window in the bulkhead between the seat backs, with the carbon intake plenum behind it
    obs.append(prim('cube', 'ZX_engine_window_frame', METAL_TRIM, loc=(TUB_X1 + .006, 0, .78), scale=(.004, .155, .125), bevel=.003))
    obs.append(prim('cube', 'ZX_engine_window', GLASS, loc=(TUB_X1 + .008, 0, .78), scale=(.002, .145, .115)))
    obs.append(prim('cube', 'ZX_plenum', CARBON, loc=(TUB_X1 - .10, 0, .76), scale=(.09, .13, .10), bevel=.02))
    obs.append(prim('cube', 'ZX_plenum_badge', ACCENT, loc=(TUB_X1 - .008, 0, .80), scale=(.002, .05, .012)))
    for d in (-1, 1):
        obs.append(prim('cube', f'ZX_cam_cover_{d}', CALIPER, loc=(TUB_X1 - .05, d * .09, .69), scale=(.04, .03, .03), bevel=.008))
    # dashboard: low slim passenger side, tall hood wrapping the driver (+y)
    P = [(1.06, .60), (1.0, .72), (.90, .755), (.74, .765), (.665, .755), (.66, .74), (.645, .70), (.63, .62), (.70, .545), (.86, .50)]
    D = [(1.06, .62), (1.0, .80), (.88, .875), (.70, .895), (.585, .885), (.60, .862), (.645, .845), (.625, .66), (.70, .555), (.86, .50)]
    def prof(h): return [(p[0] + (d[0] - p[0]) * h, p[1] + (d[1] - p[1]) * h) for p, d in zip(P, D)]
    st = [(-TUB_W + .01, 0), (-TUB_W + .03, 0), (-.40, 0), (.04, 0), (.13, .85), (.22, 1), (.58, 1), (.72, .85), (TUB_W - .03, .55), (TUB_W - .01, .55)]
    obs.append(loft_y('ZX_dashboard', [(y, prof(h)) for y, h in st], [ALCANTARA], sub=2))
    # light leather knee band across the dash face, metal line above it
    band = [(.625, .62), (.605, .64), (.605, .69), (.62, .705), (.66, .70), (.66, .62)]
    obs.append(loft_y('ZX_dash_band', [(y, band) for y in (-TUB_W + .02, -.2, .2, TUB_W - .02)], [LEATHER], sub=1))
    obs.append(prim('cube', 'ZX_dash_trim', METAL_TRIM, loc=(.618, 0, .712), scale=(.004, TUB_W - .04, .003)))
    obs.append(prim('cube', 'ZX_dash_piping', AMBIENT, loc=(.70, -.42, .768), scale=(.003, .40, .002)))
    obs.append(prim('cube', 'ZX_hood_piping', AMBIENT, loc=(.588, .40, .884), scale=(.004, .26, .002)))
    obs.append(prim('cube', 'ZX_footwell_glow', AMBIENT, loc=(.70, -.42, .548), scale=(.004, .32, .003)))
    # vents: long slot on the passenger side, round ones at the hood corners
    obs.append(prim('cube', 'ZX_vent_p', SATIN, loc=(.655, -.45, .728), scale=(.008, .30, .008), bevel=.003))
    for y_ in (.74, .085):
        obs.append(prim('cylinder', f'ZX_vent_ring_{y_}', METAL_TRIM, loc=(.64, y_, .775), rot=(0, math.pi / 2, 0), vertices=32, radius=.034, depth=.012))
        obs.append(prim('cylinder', f'ZX_vent_{y_}', GAP, loc=(.638, y_, .775), rot=(0, math.pi / 2, 0), vertices=32, radius=.027, depth=.014))
        for k in range(4):
            a = k * math.pi / 4
            obs.append(prim('cube', f'ZX_vent_vane_{y_}_{k}', SATIN, loc=(.632, y_, .775), rot=(a, 0, 0), scale=(.002, .026, .003)))
    # centre-screen backing (screen itself is added below)
    return obs
inter = interior()

def strap(name, pts, w, t, mat):
    """Flat webbing along a polyline; its broad face points up/back (away from the seat surface)."""
    bm = bmesh.new(); rings = []
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        sv = d.cross(Vector((0, 0, 1)))
        if sv.length < 1e-3: sv = Vector((0, 1, 0))
        sv.normalize(); nv = sv.cross(d).normalized()
        rings.append([bm.verts.new(p + sv * a * w / 2 + nv * b * t / 2) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    for a, b in zip(rings, rings[1:]):
        for i in range(4): bm.faces.new((a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]))
    bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return smooth(bm_to_obj(name, bm, [mat]))

def seat(s):
    """Racing bucket seat: carbon shell outside, light leather wings, dark alcantara inserts, accent stitching."""
    y0, R = s * .40, .30 if s > 0 else .25   # recline from vertical; the passenger's sits further back
    HIDE = LEATHER if s > 0 else DARK_LEATHER
    base = Vector((-.36, y0, .30))
    up = Vector((-math.sin(R), 0, math.cos(R))); back = Vector((-math.cos(R), 0, -math.sin(R)))
    side = Vector((0, 1, 0))
    obs = []
    # back shell: U sections stacked along the back, opening forward
    def u_ring(w, d, t=.035):
        return [(-w, -d), (-w, .015), (-w * .9, .05), (w * .9, .05), (w, .015), (w, -d),
                (w - t, -d + .01), (w - t * 1.6, -.005), (-w + t * 1.6, -.005), (-w + t, -d + .01)]
    stations = [(0, .27, .17), (.18, .25, .15), (.40, .245, .12), (.56, .265, .11), (.62, .20, .09), (.74, .17, .085), (.78, .16, .07)]
    bm = bmesh.new()
    rings = []
    for h, w, d in stations:
        rings.append([bm.verts.new(base + up * h + side * yy + back * zz) for yy, zz in u_ring(w, d)])
    n = len(rings[0])
    for a, b in zip(rings, rings[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    shell = bm_to_obj('seat_shell', bm, [HIDE, CARBON])
    sub = shell.modifiers.new('sub', 'SUBSURF'); sub.levels = sub.render_levels = 2
    bake(shell)
    for p in shell.data.polygons:   # carbon on the outside of the shell (back and outer sides)
        c, nrm = p.center, p.normal
        rel = c - base
        if nrm.dot(back) > .35 or (abs(nrm.y) > .6 and (c.y - y0) * nrm.y > 0 and abs(c.y - y0) > .19):
            p.material_index = 1
    obs.append(smooth(shell))
    # harness slots through the shoulders
    for d in (-1, 1):
        sl = prim('cube', 'slot', GAP, loc=base + up * .60 + side * (d * .075) + back * .02, rot=(0, -R, 0), scale=(.012, .03, .006))
        obs.append(sl)
    # cushion: U opening upward with thigh bolsters
    cush = []
    for x, w, hb, hc in ((-.38, .25, .39, .34), (-.22, .255, .42, .345), (-.02, .26, .44, .35), (.10, .25, .42, .35), (.14, .23, .37, .33)):
        cush.append((x, [(-w, .27), (-w, hb - .02), (-w + .03, hb), (-w + .065, hb - .01), (-w + .08, hc), (w - .08, hc), (w - .065, hb - .01), (w - .03, hb), (w, hb - .02), (w, .27)]))
    co = loft_x('seat_cushion', [(x, [(y0 + yy, zz) for yy, zz in r]) for x, r in cush], [HIDE], sub=2)
    obs.append(co)
    # alcantara inserts with accent stitching
    ins = prim('cube', 'back_insert', ALCANTARA, loc=base + up * .33 + back * -.012, rot=(0, -R, 0), scale=(.012, .15, .26), bevel=.01, seg=3)
    obs.append(ins)
    obs.append(prim('cube', 'cush_insert', ALCANTARA, loc=(-.13, y0, .358), scale=(.21, .15, .006), bevel=.004))
    for d in (-1, 1):
        obs.append(prim('cube', 'stitch', ACCENT, loc=base + up * .33 + back * -.026 + side * (d * .152), rot=(0, -R, 0), scale=(.002, .003, .25)))
        obs.append(prim('cube', 'stitchc', ACCENT, loc=(-.13, y0 + d * .152, .365), scale=(.20, .003, .002)))
    obs.append(prim('cube', 'stripe', ACCENT, loc=base + up * .36 + back * -.026, rot=(0, -R, 0), scale=(.002, .004, .24)))   # centre pinstripe
    # side mount brackets
    for d in (-1, 1):
        obs.append(prim('cube', 'bracket', SATIN, loc=(-.20, y0 + d * .23, .29), scale=(.18, .006, .025), bevel=.004))
    # four-point racing harness (user 2026-12-13): shoulder straps through the slots, lap belts from the sides, round cam-lock buckle
    fwd = -back
    buckle = Vector((-.08, y0, .392))
    for d in (-1, 1):
        sh = [base + up * .62 + side * (d * .075) + back * .06, base + up * .60 + side * (d * .075) + fwd * .03,
              base + up * .38 + side * (d * .07) + fwd * .045, base + up * .16 + side * (d * .055) + fwd * .06,
              buckle + Vector((-.06, d * .035, .012))]
        obs.append(strap('harness_sh', sh, .045, .004, WEBBING))
        obs.append(prim('cube', 'pad', ALCANTARA, loc=sh[2] + fwd * .006, rot=(0, -R, 0), scale=(.008, .03, .07), bevel=.006))
        lap = [Vector((-.28, y0 + d * .215, .40)), Vector((-.20, y0 + d * .17, .378)), buckle + Vector((0, d * .03, 0))]
        obs.append(strap('harness_lap', lap, .045, .004, WEBBING))
    obs.append(prim('cylinder', 'buckle', METAL_TRIM, loc=buckle + Vector((0, 0, .01)), vertices=32, radius=.032, depth=.014))
    obs.append(prim('cylinder', 'buckle_cap', ACCENT, loc=buckle + Vector((0, 0, .019)), vertices=32, radius=.02, depth=.006))
    if s < 0:
        for o in obs: o.location.x -= .04
    return join(f'ZX_seat_{"L" if s > 0 else "R"}', obs)
seats = [seat(1), seat(-1)]

# steering wheel (driver +y), its own object pivoting on the column
# user 2026-12-13: did not like the first chunky racing wheel; four styles to choose from (ZX_WHEEL):
#   W1 classic three-spoke flat-bottom, W2 GT racing (flat top and bottom, carbon hub with a small display),
#   W3 minimal two-spoke with a floating hub, W4 open-top racing yoke with a shift-light bar
WHEEL = os.environ.get('ZX_WHEEL', 'L1')   # user 2026-12-13: L1 (reference photo) chosen
def sweep(name, pts, closed, a_fn, b, mat, n=14, sub=1):
    """Tube along a polyline in the wheel plane (z = 0); cross-section radial half-size a_fn(i), axial half-size b."""
    bm = bmesh.new(); rings = []; N = len(pts)
    for i, p in enumerate(pts):
        q0 = pts[(i - 1) % N] if closed or i > 0 else p
        q1 = pts[(i + 1) % N] if closed or i < N - 1 else p
        t = (q1 - q0).normalized(); nr = Vector((t.y, -t.x, 0)); a = a_fn(i)
        rings.append([bm.verts.new(p + nr * a * math.cos(2 * math.pi * k / n) + Vector((0, 0, b * math.sin(2 * math.pi * k / n)))) for k in range(n)])
    pairs = list(zip(rings, rings[1:])) + ([(rings[-1], rings[0])] if closed else [])
    for r0, r1 in pairs:
        for k in range(n): bm.faces.new((r0[k], r0[(k + 1) % n], r1[(k + 1) % n], r1[k]))
    if not closed: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = bm_to_obj(name, bm, [mat])
    if sub: m_ = ob.modifiers.new('sub', 'SUBSURF'); m_.levels = m_.render_levels = sub
    return smooth(ob)
def rim_path(R, top=None, bottom=None, n=96, sx=1.0, power=2.0, t0=0.0, t1=2 * math.pi):
    """Rim centreline: superellipse of radius R (x scaled by sx); +y is DOWN. top/bottom clamp the y extent (flat sections)."""
    pts = []
    for i in range(n):
        t = t0 + (t1 - t0) * i / (n if t1 - t0 >= 2 * math.pi - 1e-6 else n - 1)
        c, s_ = math.cos(t), math.sin(t)
        x = R * sx * math.copysign(abs(s_) ** (2 / power), s_)
        y = -R * math.copysign(abs(c) ** (2 / power), c)
        if bottom is not None: y = min(y, bottom)
        if top is not None: y = max(y, -top)
        pts.append(Vector((x, y, 0)))
    return pts
def grip_a(pts, base, thick, zone=(.35, .95)):
    """Thicker thumb-grip sections at 3 and 9 o'clock."""
    def f(i):
        p = pts[i]; r = math.atan2(abs(p.x), -p.y) / math.pi   # 0 at top, 1 at bottom
        return base + (thick - base) * max(0., 1 - abs(r - .5) / .2) if zone else base
    return f
def led_bar(x0, x1, y, z, n=9):
    cols = ['6fa8c8'] * (n // 3) + ['e0b021'] * (n // 3) + ['d8352a'] * (n - 2 * (n // 3))
    out = []
    for i, c in enumerate(cols):
        m = principled(f'ZX_shift_{i}', c, .2, emit=c, estr=3.0)
        out.append(prim('cube', f'swled{i}', m, loc=(x0 + (x1 - x0) * i / (n - 1), y, z), scale=(abs(x1 - x0) / (n - 1) * .36, .0032, .002)))
    return out
def steering():
    """Local frame: x across, +y DOWN, +z toward the driver."""
    parts = []
    if WHEEL == 'W1':   # classic three-spoke, perforated leather rim, alcantara top, brushed metal spokes
        P = rim_path(.178, bottom=.150)
        parts.append(sweep('swrim', P, True, lambda i: .0165, .0175, ALCANTARA))
        for d in (-1, 1):   # light perforated-leather grips at 9 and 3 o'clock
            g = rim_path(.178, n=24, t0=d * math.radians(62), t1=d * math.radians(118))
            parts.append(sweep('swgrip', g, False, lambda i: .0185, .0192, LEATHER))
        parts.append(prim('cube', 'swmark', ACCENT, loc=(0, -.178, 0), scale=(.007, .0195, .0195)))
        for d in (-1, 1):
            parts.append(prim('cube', 'swsp', METAL_TRIM, loc=(d * .105, .018, .004), rot=(0, 0, d * .12), scale=(.068, .014, .006), bevel=.005))
            parts.append(prim('cube', 'swsp_in', CARBON, loc=(d * .105, .018, .0105), rot=(0, 0, d * .12), scale=(.05, .007, .001)))
        parts.append(prim('cube', 'swsp', METAL_TRIM, loc=(0, .10, .004), scale=(.016, .05, .006), bevel=.005))
        parts.append(prim('cylinder', 'swhub', ALCANTARA, loc=(0, .01, .012), vertices=48, radius=.052, depth=.03, bevel=.012))
        parts.append(prim('torus', 'swhubring', METAL_TRIM, loc=(0, .01, .022), major_radius=.052, minor_radius=.003))
        parts.append(prim('cylinder', 'swbadge', ACCENT, loc=(0, .01, .028), vertices=32, radius=.012, depth=.003))
        for d in (-1, 1):
            for j in range(3):
                parts.append(prim('cylinder', 'swbtn', SATIN, loc=(d * (.085 + j * .018), .005, .012), vertices=16, radius=.0055, depth=.005))
        paddles = [prim('cube', 'pad', CARBON, loc=(d * .12, -.005, -.032), scale=(.022, .035, .003), bevel=.003) for d in (-1, 1)]
    elif WHEEL == 'W2':  # GT racing: flat top and bottom, alcantara, wide carbon hub with a small display
        P = rim_path(.172, top=.140, bottom=.140, power=2.6, sx=1.05)
        parts.append(sweep('swrim', P, True, grip_a(P, .0175, .022), .019, ALCANTARA))
        parts.append(prim('cube', 'swmark', ACCENT, loc=(0, -.140, 0), scale=(.007, .021, .021)))
        hub = prism('swhub', [(-.13, .0), (-.10, -.06), (.10, -.06), (.13, .0), (.07, .075), (-.07, .075)], 'z', -.006, .022, CARBON)
        parts.append(bevel_mod(hub, .006))
        parts.append(prim('cube', 'swbar', CARBON, loc=(0, -.005, .006), scale=(.17, .018, .008), bevel=.005))
        scr = quad('swscreen', (0, -.022, .0235), (-.045, 0, 0), (0, -.024, 0), screen_tex(f'{OUT}/tex-wheel.png', 'wheel'))   # local +x is the driver's left
        parts.append(scr)
        parts += led_bar(.05, -.05, -.054, .0232)
        for d in (-1, 1):
            parts.append(prim('cylinder', 'swknob', METAL_TRIM, loc=(d * .055, .045, .03), vertices=24, radius=.013, depth=.014))
            parts.append(prim('cylinder', 'swknob_c', ACCENT if d > 0 else TAIL, loc=(d * .055, .045, .038), vertices=24, radius=.006, depth=.003))
            for j in range(2):
                parts.append(prim('cylinder', 'swbtn', SATIN, loc=(d * (.085 + j * .022), .02, .024), vertices=16, radius=.007, depth=.006))
        paddles = [prim('cube', 'pad', CARBON, loc=(d * .13, -.01, -.036), scale=(.042, .07, .004), bevel=.004) for d in (-1, 1)]
    elif WHEEL == 'W3':  # minimal two-spoke, smooth leather, floating oval hub, glacier-blue inner line
        P = rim_path(.176, bottom=.152)
        parts.append(sweep('swrim', P, True, lambda i: .0165, .0165, LEATHER))
        inner = rim_path(.176 - .0155, bottom=.152 - .0155)
        parts.append(sweep('swline', inner, True, lambda i: .0012, .0028, AMBIENT))
        parts.append(prim('cube', 'swmark', ACCENT, loc=(0, -.176, 0), scale=(.006, .018, .018)))
        for d in (-1, 1):
            parts.append(prim('cube', 'swsp', SATIN, loc=(d * .11, .025, .0), scale=(.06, .009, .009), bevel=.007))
        parts.append(prim('cylinder', 'swhub', ALCANTARA, loc=(0, .02, .01), scale=(1.35, 1, 1), vertices=48, radius=.042, depth=.026, bevel=.011))
        parts.append(prim('cube', 'swbadge', METAL_TRIM, loc=(0, .02, .0235), scale=(.022, .004, .001)))
        for d in (-1, 1):
            parts.append(prim('cube', 'swtouch', GAP, loc=(d * .11, .025, .0095), scale=(.032, .006, .0006)))
        paddles = [prim('cube', 'pad', CARBON, loc=(d * .12, .02, -.028), scale=(.022, .035, .003), bevel=.003) for d in (-1, 1)]
    elif WHEEL in ('F1', 'F2', 'F3', 'F4'):
        # user 2026-12-13: spokes need not sit at 3 and 9 o'clock; styles after current flagship sports cars
        def ck(r, h):   # point at clock hour h as the driver sees it (local +x is the driver's LEFT, +y is down)
            t = h / 12 * 2 * math.pi
            return Vector((-r * math.sin(t), -r * math.cos(t), 0))
        def bar(name, pts, a, b, mat): return sweep(name, pts, False, lambda i: a, b, mat, n=10)
        if WHEEL == 'F1':   # fixed centre: round gauge on the hub, paired bars at 4 and 8 o'clock wrap behind it
            P = rim_path(.180, bottom=.158)
            parts.append(sweep('swrim', P, True, grip_a(P, .0165, .019), .0175, ALCANTARA))
            parts.append(sweep('swtop', rim_path(.180, n=30, t0=-.35, t1=.35), False, lambda i: .0172, .018, CARBON))
            for h in (4, 8):
                for off in (-.22, .22):
                    p0 = ck(.165, h + off); p1 = ck(.085, h + off * .6) + Vector((0, 0, -.012)); p2 = ck(.04, h) + Vector((0, 0, -.02))
                    parts.append(bar('swsp', [p0, p0 * .8 + p1 * .2, p1, p2], .0075, .0075, METAL_TRIM))
            parts.append(prim('cylinder', 'swhub', GAP, loc=(0, 0, .006), vertices=64, radius=.066, depth=.024, bevel=.004))
            parts.append(prim('torus', 'swhubring', METAL_TRIM, loc=(0, 0, .012), major_radius=.066, minor_radius=.005))
            gauge = quad('swscreen', (0, 0, .0185), (-.046, 0, 0), (0, -.046, 0), screen_tex(f'{OUT}/tex-gauge.png', 'gauge'))   # corners stay inside the dark hub
            parts.append(gauge)
            parts.append(prim('torus', 'swbezel', ACCENT, loc=(0, 0, .019), major_radius=.0475, minor_radius=.0022))
            for h in (3.4, 8.6):   # controls in the rim
                parts.append(prim('cylinder', 'swrimbtn', SATIN, loc=ck(.180, h) + Vector((0, 0, .019)), vertices=16, radius=.006, depth=.004))
            paddles = [prim('cube', 'pad', CARBON, loc=ck(.13, h) + Vector((0, 0, -.034)), rot=(0, 0, 0), scale=(.022, .04, .003), bevel=.003) for h in (2.6, 9.4)]
        elif WHEEL == 'F2':  # low V: two spokes from 4 and 8 o'clock to a low hub, upper half fully open
            P = rim_path(.176, bottom=.150)
            parts.append(sweep('swrim', P, True, grip_a(P, .0165, .0195), .0175, ALCANTARA))
            parts.append(sweep('swtop', rim_path(.176, n=30, t0=-.5, t1=.5), False, lambda i: .0171, .0181, CARBON))
            parts.append(prim('cube', 'swmark', ACCENT, loc=(0, -.176, 0), scale=(.006, .0195, .0195)))
            hubc = Vector((0, .045, .004))
            for h in (4.1, 7.9):
                p0 = ck(.165, h); parts.append(bar('swsp', [p0, p0 * .55 + hubc * .45 + Vector((0, 0, .004)), hubc], .016, .0065, CARBON))
                parts.append(bar('swsp_line', [p0 * .92 + Vector((0, 0, .007)), p0 * .5 + hubc * .5 + Vector((0, 0, .011))], .002, .0015, METAL_TRIM))
            hub = prism('swhub', [(-.05, .0), (.05, .0), (.042, .075), (-.042, .075)], 'z', -.004, .022, ALCANTARA)
            parts.append(bevel_mod(hub, .01))
            parts.append(prim('cube', 'swbadge', METAL_TRIM, loc=(0, .035, .023), scale=(.016, .003, .001)))
            for h, c in ((4.6, ACCENT), (7.4, TAIL)):   # drive-mode and launch rotaries on the spokes
                parts.append(prim('cylinder', 'swknob', METAL_TRIM, loc=ck(.115, h) + Vector((0, 0, .016)), vertices=24, radius=.012, depth=.012))
                parts.append(prim('cylinder', 'swknob_c', c, loc=ck(.115, h) + Vector((0, 0, .023)), vertices=24, radius=.005, depth=.003))
            paddles = [prim('cube', 'pad', CARBON, loc=(d * .13, -.02, -.034), scale=(.024, .045, .003), bevel=.003) for d in (-1, 1)]
        elif WHEEL == 'F3':  # shield hub, spokes angled down to 4 and 8 o'clock plus a split lower spoke, touch pads
            P = rim_path(.176, bottom=.150)
            parts.append(sweep('swrim', P, True, grip_a(P, .0165, .02), .0178, ALCANTARA))
            parts.append(prim('cube', 'swmark', ACCENT, loc=(0, -.176, 0), scale=(.006, .0195, .0195)))
            for h in (3.7, 8.3):
                parts.append(bar('swsp', [ck(.165, h), ck(.06, h) + Vector((0, 0, .004))], .013, .006, SATIN))
            for h in (5.55, 6.45):
                parts.append(bar('swsp', [ck(.152, h), ck(.06, h * .5 + 3) + Vector((0, 0, .004))], .006, .005, SATIN))
            hub = prism('swhub', [(-.062, -.03), (.062, -.03), (.055, .035), (0, .072), (-.055, .035)], 'z', -.004, .02, ALCANTARA)
            parts.append(bevel_mod(hub, .008))
            parts.append(prim('cylinder', 'swbadge', ACCENT, loc=(0, .005, .021), vertices=6, radius=.012, depth=.002))
            for d in (-1, 1):
                pad = quad('swtouch', ck(.11, 6 - d * 2.3) + Vector((0, 0, .0115)), (-.022, 0, 0), (0, -.012, 0), GAP)
                parts.append(pad)
                for j in range(3):
                    parts.append(prim('cube', 'swicon', AMBIENT, loc=ck(.11, 6 - d * 2.3) + Vector(((j - 1) * .012, 0, .0118)), scale=(.003, .003, .0004)))
                parts.append(prim('cylinder', 'swrot', TAIL if d > 0 else ACCENT, loc=ck(.085, 6 - d * .9) + Vector((0, 0, .012)), vertices=24, radius=.009, depth=.008))
            paddles = [prim('cube', 'pad', CARBON, loc=(d * .125, -.04, -.034), scale=(.03, .05, .003), bevel=.003) for d in (-1, 1)]
        else:                # F4 carbon blade: one sculpted plate fills the lower half, round level screen in the hub
            P = rim_path(.176, top=.160, bottom=.140, power=2.3)
            parts.append(sweep('swrim', P, True, grip_a(P, .017, .0205), .0185, ALCANTARA))
            parts.append(prim('cube', 'swmark', ACCENT, loc=(0, -.160, 0), scale=(.006, .02, .02)))
            blade = [ck(.163, h) for h in (3.3, 3.8, 4.4, 5.0, 5.6, 6.0, 6.4, 7.0, 7.6, 8.2, 8.7)] + [Vector((.06, -.005, 0)), Vector((0, -.03, 0)), Vector((-.06, -.005, 0))]
            bl = prism('swblade', [(p.x, p.y) for p in blade], 'z', -.004, .010, CARBON)
            boolean(bl, prim('cylinder', 'hole', GAP, loc=(0, .10, 0), scale=(1.6, .55, 1), vertices=48, radius=.05, depth=.1))
            parts.append(bevel_mod(bl, .006))
            parts.append(prim('cylinder', 'swhub', GAP, loc=(0, .012, .008), vertices=64, radius=.056, depth=.016, bevel=.004))
            parts.append(quad('swscreen', (0, .012, .0165), (-.038, 0, 0), (0, -.038, 0), screen_tex(f'{OUT}/tex-gauge.png', 'gauge')))
            parts.append(prim('torus', 'swbezel', METAL_TRIM, loc=(0, .012, .017), major_radius=.0395, minor_radius=.0025))
            for d in (-1, 1):
                for j in range(3):
                    parts.append(prim('cylinder', 'swbtn', ACCENT if j == 1 else SATIN, loc=(d * (.08 + j * .016), .03 + j * .012, .012), vertices=16, radius=.006, depth=.005))
            paddles = [prim('cube', 'pad', CARBON, loc=(d * .135, -.03, -.036), scale=(.026, .055, .003), bevel=.003) for d in (-1, 1)]
    elif WHEEL == 'L1':
        # user 2026-12-13 reference: flat-top/flat-bottom D rim in four leather sections, glacier-blue 12 o'clock
        # stripe and stitching, gunmetal inner inserts, horizontal button spokes, plain shield hub, lower V spoke
        # with a trapezoid window, large visible carbon paddles
        def ck(r, h):
            t = h / 12 * 2 * math.pi
            return Vector((-r * math.sin(t), -r * math.cos(t), 0))
        RL, TOP, BOT = .180, .158, .150
        WLEATHER = principled('ZX_wheel_leather', '34353a', .5)   # user: dark grey
        STITCH = principled('ZX_wheel_stitch', '4f7d93', .65)   # user: quieter stitching
        GUNMETAL = principled('ZX_wheel_gunmetal', '6a6c70', .28, 1.0)
        P = rim_path(RL, bottom=BOT, power=2.15, sx=1.02, n=80)   # user: round top arc, flat bottom
        parts.append(sweep('swrim', P, True, grip_a(P, .0175, .0205), .0195, WLEATHER))
        def rim_at(h, inset=0.):   # point on the rim centreline nearest clock hour h
            d = ck(1, h); q = max(P, key=lambda p: p.normalized().dot(d))
            return q - q.normalized() * inset
        for h in (1.25, 10.75, 4.85, 7.15):    # section seams
            q = rim_at(h); t = (rim_at(h + .08) - rim_at(h - .08)).normalized()
            seam = prim('torus', 'swseam', GAP, loc=q, major_radius=.0192, minor_radius=.0009, major_segments=28, minor_segments=5)
            seam.rotation_mode = 'QUATERNION'; seam.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(t)
            parts.append(seam)
        parts.append(sweep('swmark', [rim_at(h) for h in (-.10, -.035, .035, .10)], False, lambda i: .0182, .0202, ACCENT))
        # glacier-blue stitching along the inner edge of the rim, both faces
        inner = [p - p.normalized() * .0150 for p in P]
        for z in (.0115, -.0115):
            parts.append(sweep('swstitch', [p + Vector((0, 0, z)) for p in inner], True, lambda i: .0007, .0007, STITCH, n=4, sub=0))
        # gunmetal inserts on the inner side of the side grips (2, 4, 8, 10 o'clock)
        for h0, h1 in ((1.6, 2.55), (3.45, 4.45), (7.55, 8.55), (9.45, 10.4)):
            seg = [rim_at(h0 + (h1 - h0) * k / 10, .014) for k in range(11)]
            parts.append(sweep('swinsert', seg, False, lambda i: .0075, .0165, GUNMETAL, n=10))
        # horizontal spokes carrying the button clusters
        for d in (-1, 1):
            sp = prism('swsp', [(d * .155, -.022), (d * .155, .026), (d * .060, .040), (d * .050, -.018)], 'z', -.004, .014, SATIN)
            parts.append(bevel_mod(sp, .005))
            cx = d * .100
            parts.append(prim('cylinder', 'swknob', METAL_TRIM, loc=(cx - d * .012, -.012, .02), vertices=32, radius=.0105, depth=.010, smooth_on=False))
            parts.append(prim('cylinder', 'swknob_c', ACCENT if d > 0 else SATIN, loc=(cx - d * .012, -.012, .0255), vertices=32, radius=.0085, depth=.002, smooth_on=False))
            parts.append(prim('cylinder', 'swknob2', METAL_TRIM, loc=(cx - d * .012, .026, .019), vertices=32, radius=.009, depth=.009, smooth_on=False))
            pad = prim('cube', 'swpad', BLACK, loc=(cx + d * .012, .008, .0165), scale=(.022, .009, .0025), bevel=.002)
            parts.append(pad)
            for j in (-1, 0, 1):
                parts.append(prim('cube', 'swicon', METAL_TRIM, loc=(cx + d * .012 + j * .012, .008, .0192), scale=(.0022, .0022, .0003)))
            parts.append(prim('cube', 'swpad2', BLACK, loc=(cx + d * .03, -.012, .0165), scale=(.012, .007, .0025), bevel=.002))
            parts.append(prim('cube', 'swpad3', BLACK, loc=(cx + d * .03, .028, .0165), scale=(.012, .007, .0025), bevel=.002))
        # plain shield hub (airbag cover)
        SH = []   # rounded shield: squircle tapering toward the lower spoke (user: less angular)
        for k in range(56):
            t = 2 * math.pi * k / 56; c_, s2 = math.cos(t), math.sin(t)
            yv = math.copysign(abs(s2) ** (2 / 3.0), s2)       # -1 top .. +1 bottom
            xv = math.copysign(abs(c_) ** (2 / 3.0), c_) * (1 - .22 * (yv + 1) / 2)
            SH.append((.050 * xv, .013 + .047 * yv))
        hub = prism('swhub', SH, 'z', -.006, .024, WLEATHER)   # smaller, leather-covered shield
        parts.append(bevel_mod(hub, .014, 5))
        rim_sh = prism('swhubrim', [(x * 1.09, y * 1.09 + .002) for x, y in SH], 'z', -.004, .016, GUNMETAL)   # thin gunmetal frame
        boolean(rim_sh, prism('rimcut', [(x * .99, y * .99) for x, y in SH], 'z', -.1, .1, GAP))
        parts.append(bevel_mod(rim_sh, .002))
        parts.append(sweep('swhubline', [Vector((x * .78, y * .78 + .004, .0245)) for x, y in SH], True, lambda i: .0006, .0006, STITCH, n=4, sub=0))
        # lower V spoke with a trapezoid window
        lw = prism('swlow', [(-.050, .040), (.050, .040), (.040, BOT + .004), (-.040, BOT + .004)], 'z', -.006, .012, BLACK)
        boolean(lw, prism('lwhole', [(-.020, .090), (.020, .090), (.026, .128), (-.026, .128)], 'z', -.1, .1, GAP))
        parts.append(bevel_mod(lw, .004))
        # large carbon paddles, visible past the rim
        paddles = []
        for d in (-1, 1):
            pd = prism('pad', [(d * .150, -.100), (d * .214, -.084), (d * .232, .010), (d * .214, .096), (d * .150, .082), (d * .160, .0)], 'z', -.040, -.035, CARBON)
            paddles.append(bevel_mod(pd, .003))
    else:               # W4 open-top racing yoke
        P = rim_path(.170, bottom=.135, power=3.2, sx=1.08, n=80, t0=math.radians(38), t1=math.radians(322))
        parts.append(sweep('swrim', P, False, grip_a(P, .019, .023), .0205, ALCANTARA))
        hub = prism('swhub', [(-.15, -.03), (.15, -.03), (.12, .05), (.05, .085), (-.05, .085), (-.12, .05)], 'z', -.006, .022, CARBON)
        parts.append(bevel_mod(hub, .007))
        parts.append(prim('cube', 'swledbar', GAP, loc=(0, -.022, .022), scale=(.095, .009, .002)))
        parts += led_bar(.085, -.085, -.022, .0242, n=12)
        for d in (-1, 1):
            parts.append(prim('cylinder', 'swknob', METAL_TRIM, loc=(d * .07, .04, .03), vertices=24, radius=.014, depth=.014))
            for j in range(3):
                parts.append(prim('cylinder', 'swbtn', ACCENT if j == 0 else SATIN, loc=(d * (.105 + (j % 2) * .02), .01 + j * .018, .024), vertices=16, radius=.0065, depth=.006))
        for d in (-1, 1):
            tip = P[0] if d > 0 else P[-1]
            parts.append(prim('cube', 'swtip', ACCENT, loc=tip, scale=(.016, .006, .021)))
        paddles = [prim('cube', 'pad', CARBON, loc=(d * .14, -.03, -.036), scale=(.04, .075, .004), bevel=.004) for d in (-1, 1)]
    parts.sort(key=lambda o: o.name not in ('swscreen', 'swtouch'))   # join into the textured screen so its UVs survive
    sw = join('ZX_steering_wheel', parts + paddles)
    sw.data.transform(Matrix.Rotation(math.pi / 2, 4, 'Z'))       # hub plane x-y -> face the driver
    sw.data.transform(Matrix.Rotation(-math.pi / 2 + .38, 4, 'Y'))  # tilt the column up
    sw.location = (.50, .40, .73)
    col_ = prim('cylinder', 'ZX_column', SATIN, loc=(.60, .40, .69), rot=(0, math.pi / 2 + .38, 0), vertices=24, radius=.04, depth=.22)
    return [sw, col_]

# ------------------------------------------------------------------ screens (information only)
SCREEN_BG, SCREEN_FG, SCREEN_DIM, SCREEN_ACC = (26, 29, 32), (232, 228, 218), (140, 146, 150), (111, 168, 200)
def screen_tex(path, kind):
    """kind: centre (landscape) | portrait | wide (cluster + centre in one strip) | cluster.
    Every centre layout shows what the user asked for: speed, gear, rpm, map, campus/road, time, temperature, tyres, doors."""
    from PIL import Image, ImageDraw, ImageFont
    font = '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc'
    Fn = lambda s: ImageFont.truetype(font, s)
    def top_bar(d, x0, y0, x1, h=64):
        d.rectangle([x0, y0, x1, y0 + h], fill=(33, 37, 41))
        d.text((x0 + 24, y0 + 12), '燕巢校區 · 師大路', font=Fn(34), fill=SCREEN_FG)
        d.text((x1 - 290, y0 + 12), '21:04   24°C', font=Fn(34), fill=SCREEN_FG)
    def speed(d, x, y):
        d.text((x, y), '88', font=Fn(150), fill=SCREEN_FG); d.text((x + 8, y + 162), 'km/h', font=Fn(30), fill=SCREEN_DIM)
        d.rounded_rectangle([x + 210, y + 10, x + 320, y + 150], 16, outline=SCREEN_ACC, width=5)
        d.text((x + 238, y + 18), '3', font=Fn(110), fill=SCREEN_ACC)
    def rpm(d, x, y):
        d.text((x, y), '轉速', font=Fn(26), fill=SCREEN_DIM); d.text((x + 240, y - 4), '4800 rpm', font=Fn(28), fill=SCREEN_FG)
        for i in range(20):
            c = SCREEN_ACC if i < 10 else (224, 176, 33) if i < 12 else (70, 74, 78)
            d.rectangle([x + i * 20, y + 44, x + 14 + i * 20, y + 74], fill=c)
    def tyres(d, x, y):
        d.text((x, y), '胎壓 bar', font=Fn(26), fill=SCREEN_DIM); d.text((x + 200, y), '車門 全關', font=Fn(26), fill=SCREEN_ACC)
        d.rounded_rectangle([x + 110, y + 60, x + 210, y + 250], 30, outline=SCREEN_FG, width=4)
        d.line([(x + 110, y + 135), (x + 210, y + 135)], fill=SCREEN_DIM, width=2); d.line([(x + 110, y + 175), (x + 210, y + 175)], fill=SCREEN_DIM, width=2)
        for (dx, dy, t) in ((0, 75, '2.4'), (230, 75, '2.4'), (0, 200, '2.6'), (230, 200, '2.6')):
            d.text((x + dx, y + dy), t, font=Fn(34), fill=SCREEN_FG)
    def map_(d, x0, y0, x1, y1):
        d.rectangle([x0, y0, x1, y1], fill=(31, 35, 38))
        for i in range(0, (x1 - x0) + 800, 70): d.line([(x0 + i, y0), (x0 + i - 300, y1)], fill=(38, 43, 46), width=2)
        W, H = x1 - x0, y1 - y0
        P = lambda u, v: (x0 + u * W, y0 + v * H)
        d.line([P(.08, .93), P(.38, .62), P(.57, .58), P(.92, .1)], fill=(150, 170, 152), width=16)
        d.line([P(.38, .62), P(.27, .35)], fill=(110, 120, 115), width=9)
        cx, cy = P(.55, .59); d.polygon([(cx - 14, cy + 14), (cx + 16, cy), (cx, cy + 28)], fill=SCREEN_ACC)
        d.text((x0 + 20, y0 + 16), '導航 · 往校門 1.2 km', font=Fn(28), fill=SCREEN_DIM)
        d.text((x1 - 190, y1 - 50), '續航 412 km', font=Fn(26), fill=SCREEN_DIM)
    if kind == 'centre':
        im = Image.new('RGB', (1200, 720), SCREEN_BG); d = ImageDraw.Draw(im)
        top_bar(d, 0, 0, 1200); speed(d, 40, 100); rpm(d, 40, 330); tyres(d, 40, 440); map_(d, 440, 84, 1180, 700)
    elif kind == 'portrait':
        im = Image.new('RGB', (760, 1200), SCREEN_BG); d = ImageDraw.Draw(im)
        top_bar(d, 0, 0, 760); speed(d, 40, 90); rpm(d, 40, 310)
        map_(d, 20, 420, 740, 880); tyres(d, 200, 910)
    elif kind == 'wide':
        # one strip from the driver's cluster (texture left = driver side) to the centre
        im = Image.new('RGB', (2600, 400), (16, 18, 20)); d = ImageDraw.Draw(im)
        # cluster centred on the steering-wheel axis (y .40 -> x 553); info starts clear of the rim (x >= 1330)
        ox = 63
        for i in range(30):
            a0 = 200 + i * 4.6
            c = SCREEN_ACC if i < 17 else (224, 176, 33) if i < 22 else (90, 94, 98)
            d.arc([60 + ox, 30, 900 + ox, 900], a0, a0 + 3.4, fill=c, width=34)
        d.text((420 + ox, 120), '3', font=Fn(170), fill=SCREEN_FG)
        d.text((120 + ox, 210), '88', font=Fn(90), fill=SCREEN_FG); d.text((130 + ox, 310), 'km/h', font=Fn(26), fill=SCREEN_DIM)
        d.text((680 + ox, 220), '4800', font=Fn(60), fill=SCREEN_FG); d.text((700 + ox, 290), 'rpm', font=Fn(26), fill=SCREEN_DIM)
        d.rectangle([1310, 0, 2600, 400], fill=SCREEN_BG)
        top_bar(d, 1310, 0, 2600); tyres(d, 1350, 90); map_(d, 1700, 80, 2580, 390)
    elif kind == 'pass':
        im = Image.new('RGB', (900, 180), (16, 18, 20)); d = ImageDraw.Draw(im); d.text((40, 40), 'ZX', font=Fn(90), fill=SCREEN_FG)
    elif kind == 'gauge':
        im = Image.new('RGB', (600, 600), (5, 5, 5)); d = ImageDraw.Draw(im)
        d.ellipse([0, 0, 600, 600], fill=(20, 23, 26))
        for i in range(41):   # tachometer ticks 0..8 (x1000 rpm), arc from 225 to -45 degrees
            a = math.radians(225 - i * 6.75); r0, r1 = (240, 285) if i % 5 == 0 else (262, 285)
            c = (224, 176, 33) if 30 <= i < 35 else (216, 53, 42) if i >= 35 else SCREEN_FG
            d.line([(300 + r0 * math.cos(a), 300 - r0 * math.sin(a)), (300 + r1 * math.cos(a), 300 - r1 * math.sin(a))], fill=c, width=6 if i % 5 == 0 else 3)
        a = math.radians(225 - 24 * 6.75)
        d.line([(300, 300), (300 + 230 * math.cos(a), 300 - 230 * math.sin(a))], fill=SCREEN_ACC, width=8)
        d.ellipse([280, 280, 320, 320], fill=(60, 64, 68))
        d.text((250, 330), '3', font=Fn(120), fill=SCREEN_FG)
        d.text((235, 160), '88', font=Fn(80), fill=SCREEN_FG); d.text((262, 245), 'km/h', font=Fn(24), fill=SCREEN_DIM)
    elif kind == 'wheel':
        im = Image.new('RGB', (600, 320), (14, 16, 18)); d = ImageDraw.Draw(im)
        d.text((235, 20), '3', font=Fn(200), fill=SCREEN_FG)
        d.text((30, 60), '88', font=Fn(80), fill=SCREEN_FG); d.text((40, 150), 'km/h', font=Fn(26), fill=SCREEN_DIM)
        d.text((420, 70), '4800', font=Fn(56), fill=SCREEN_FG); d.text((440, 140), 'rpm', font=Fn(26), fill=SCREEN_DIM)
        for i in range(16):
            d.rectangle([30 + i * 34, 260, 56 + i * 34, 290], fill=SCREEN_ACC if i < 9 else (224, 176, 33) if i < 12 else (70, 74, 78))
    else:
        # driver cluster under the hood: racing layout, rpm arc, gear, speed
        im = Image.new('RGB', (1000, 340), (16, 18, 20)); d = ImageDraw.Draw(im)
        for i in range(30):
            a0 = 200 + i * 4.6
            c = SCREEN_ACC if i < 17 else (224, 176, 33) if i < 22 else (90, 94, 98)
            d.arc([90, 30, 910, 860], a0, a0 + 3.4, fill=c, width=34)
        d.text((440, 110), '3', font=Fn(170), fill=SCREEN_FG)
        d.text((140, 190), '88', font=Fn(90), fill=SCREEN_FG); d.text((150, 290), 'km/h', font=Fn(26), fill=SCREEN_DIM)
        d.text((700, 200), '4800', font=Fn(60), fill=SCREEN_FG); d.text((720, 270), 'rpm', font=Fn(26), fill=SCREEN_DIM)
    im.save(path)
    m = bpy.data.materials.new('ZX_screen_' + kind); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(path)
    nt.links.new(t.outputs['Color'], b.inputs['Base Color']); nt.links.new(t.outputs['Color'], b.inputs['Emission Color'])
    b.inputs['Emission Strength'].default_value = .9; b.inputs['Roughness'].default_value = .32   # matte anti-glare glass
    return m
def quad(name, c, u, v, mat):
    """Rectangle centred at c spanning +-u (texture right) and +-v (texture up)."""
    c, u, v = Vector(c), Vector(u), Vector(v)
    bm = bmesh.new(); uv = bm.loops.layers.uv.new()
    vs = [bm.verts.new(c - u - v), bm.verts.new(c + u - v), bm.verts.new(c + u + v), bm.verts.new(c - u + v)]
    f = bm.faces.new(vs)
    for loop, t in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): loop[uv].uv = t
    return bm_to_obj(name, bm, [mat])
def tilt(back):  # screen 'up' vector leaning back toward +x
    return Vector((math.sin(back), 0, math.cos(back)))
steer = steering()

# centre screen styles (user 2026-12-13: lower than the first floating screen; four styles after this year's sports cars)
#   S1 flush in the dash face above a row of physical climate keys, S2 small swivel screen on a ball joint,
#   S3 portrait screen in the centre stack, S4 one wide strip joining the driver's cluster and the centre screen
SCR = os.environ.get('ZX_SCR', 'S4')   # user 2026-12-13: S4 one wide strip
def screen_frame(c, yaw, pitch, hw, hh, kind, depth=.010):
    """Screen quad facing the driver (-x) at c, turned by yaw about z and leaning back by pitch; dark bezel behind."""
    rz_ = Matrix.Rotation(yaw, 3, 'Z')
    u, v, n = rz_ @ Vector((0, -hw, 0)), rz_ @ (tilt(pitch) * hh), rz_ @ (Matrix.Rotation(pitch, 3, 'Y') @ Vector((-1, 0, 0)))
    scr = quad('ZX_centre_screen', c + n * .002, u, v, screen_tex(f'{OUT}/tex-{kind}.png', kind))
    bz = prim('cube', 'ZX_centre_bezel', SATIN, loc=c - n * depth, rot=(0, pitch, yaw), scale=(depth, hw + .008, hh + .008), bevel=.005)   # front face just behind the glass
    return scr, bz, n
extras = []
if SCR == 'S1':
    SC_C = Vector((.600, -.02, .735))
    centre, bez, SC_N = screen_frame(SC_C, -.12, .10, .14, .07, 'centre', .012)
    for i in range(6):   # physical climate keys below it
        extras.append(prim('cube', f'ZX_key_{i}', SATIN, loc=(.598, -.02 + (i - 2.5) * .042, .648), rot=(0, .25, -.12), scale=(.006, .017, .009), bevel=.003))
    for d in (-1, 1):
        extras.append(prim('cylinder', f'ZX_temp_knob_{d}', METAL_TRIM, loc=(.595, -.02 + d * .17, .648), rot=(0, math.pi / 2 - .25, 0), vertices=24, radius=.017, depth=.016))
elif SCR == 'S2':
    SC_C = Vector((.69, -.12, .842))
    centre, bez, SC_N = screen_frame(SC_C, -.30, .14, .115, .068, 'centre', .009)
    extras.append(prim('uv_sphere', 'ZX_swivel_ball', METAL_TRIM, loc=SC_C + Vector((.03, 0, -.055)), segments=24, ring_count=12, radius=.018))
    extras.append(prim('cylinder', 'ZX_swivel_base', SATIN, loc=SC_C + Vector((.035, 0, -.072)), vertices=32, radius=.035, depth=.012))
elif SCR == 'S3':
    SC_C = Vector((.556, -.03, .685))   # above the tunnel nose
    centre, bez, SC_N = screen_frame(SC_C, -.14, .15, .068, .105, 'portrait', .016)
    extras.append(prim('cube', 'ZX_stack', ALCANTARA, loc=SC_C + Vector((.045, 0, 0)), rot=(0, .15, -.14), scale=(.03, .085, .118), bevel=.012))
else:
    SC_C = Vector((.585, .17, .80))   # in front of the driver hood so nothing crosses the glass
    centre, bez, SC_N = screen_frame(SC_C, 0, .20, .40, .056, 'wide', .012)
def own_object(ob, pivot):
    """Bake the transform and put the origin on the pivot, so the game can turn it from an identity rotation."""
    bake(ob); bpy.context.view_layer.update(); ob.data.transform(ob.matrix_world); ob.matrix_world = Matrix.Identity(4); set_origin(ob, pivot)
def gauges():
    """Two physical dials standing on the strip (user 2026-12-22: real needles plus the screen). Faces and figures are
    drawn on the live screen (zx-screens.js, same centres and radii); bezel, markers and needles are metal."""
    pitch = .20; n = SC_N.normalized(); u = Vector((0, -1, 0)); v = tilt(pitch); rot = (0, pitch - math.pi / 2, 0)
    NEEDLE = principled('ZX_needle', 'e8552f', .4, emit='e8552f', estr=.7)
    for name, y, R_, marks in (('rpm', .400, .0500, 10), ('speed', .492, .0305, 7)):
        c = Vector((SC_C.x, y, SC_C.z)); W_ = lambda a, q, h: c + u * math.cos(a) * q + v * math.sin(a) * q + n * h
        prim('torus', 'ZX_gauge_bezel', LIP, loc=c + n * .012, rot=rot, major_radius=R_ + .0036, minor_radius=.0026, major_segments=72, minor_segments=10)
        prim('cylinder', 'ZX_gauge_wall', SATIN, loc=c + n * .006, rot=rot, vertices=72, radius=R_ + .0030, depth=.013, end_fill_type='NOTHING')
        prim('torus', 'ZX_gauge_glow', AMBIENT, loc=c + n * .0026, rot=rot, major_radius=R_ + .0014, minor_radius=.0007, major_segments=72, minor_segments=6)
        for i in range(marks):                            # applied metal hour markers, 225 deg to -45 deg
            a = math.radians(225 - 270 * i / (marks - 1)); q = R_ - .0050; d_ = u * math.cos(a) + v * math.sin(a); t_ = n.cross(d_)
            m_ = Matrix((d_, t_, n)).transposed()
            prim('cube', 'ZX_gauge_mark', LIP, loc=W_(a, q, .0036), rot=m_.to_euler(), scale=(.0038 * R_ / .05, .0011 * (R_ / .05) ** .5, .0012), bevel=.0004, seg=1)
        a = math.radians(225); d_ = u * math.cos(a) + v * math.sin(a); t_ = n.cross(d_); L_ = R_ - .006; k = R_ / .05
        bm = bmesh.new(); outl = [(-.014 * k, -.0016 * k), (-.014 * k, .0016 * k), (0, .0021 * k), (L_, .0005), (L_, -.0005), (0, -.0021 * k)]
        lo = [bm.verts.new(c + d_ * x + t_ * w + n * .0062) for x, w in outl]; hi = [bm.verts.new(c + d_ * x + t_ * w + n * .0076) for x, w in outl]
        bm.faces.new(lo); bm.faces.new(hi)
        for i in range(6): bm.faces.new((lo[i], lo[(i + 1) % 6], hi[(i + 1) % 6], hi[i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); arm = bm_to_obj('needle', bm, [NEEDLE])
        cap = prim('cylinder', 'cap', LIP, loc=c + n * .0080, rot=rot, vertices=32, radius=.0052 * k, depth=.005, bevel=.0008)
        own_object(join(f'ZX_needle_{name}', [arm, cap]), c)
def dash_details():
    for ob in [o for o in col.objects if o.name.startswith('ZX_vent_p')]: bpy.data.objects.remove(ob)
    # carbon visor over the driver's instruments, clear of the sight line to the top of the strip
    st = []
    for y, z, dep in ((.612, .800, .030), (.606, .850, .045), (.585, .874, .060), (.52, .880, .068), (.40, .883, .072), (.28, .880, .066), (.18, .872, .040), (.13, .864, .010)):
        st.append((y, [(.604, z - .003), (.604, z + .003), (.604 - dep, z + .0045), (.604 - dep, z + .0005)]))
    loft_y('ZX_visor_hood', st, [CARBON], sub=2)
    # Y-shaped skeleton across the passenger side, light leather between its arms
    Y = [(-.245, .764), (-.36, .766), (-.80, .774), (-.80, .757), (-.41, .744), (-.392, .727), (-.41, .716), (-.80, .640), (-.80, .620), (-.36, .698), (-.245, .702)]
    bevel_mod(prism('ZX_dash_y', Y, 'x', .590, .606, SATIN), .004)
    bevel_mod(prism('ZX_dash_y_back', [(-.245, .762), (-.80, .771), (-.80, .758), (-.41, .746), (-.36, .70), (-.245, .704)], 'x', .604, .668, SATIN), .002)
    for a, b in (((-.41, .7415), (-.795, .7545)), ((-.41, .7185), (-.795, .6430))):   # light along the inside of the arms
        p, q = Vector((.592, *a)), Vector((.592, *b)); d_ = q - p
        prim('cylinder', 'ZX_dash_y_glow', AMBIENT, loc=(p + q) / 2, rot=d_.to_track_quat('Z', 'Y').to_euler(), vertices=8, radius=.0013, depth=d_.length)
    prim('cube', 'ZX_dash_y_badge', ACCENT, loc=(.5893, -.30, .733), scale=(.0008, .022, .0022))
    # small passenger display between the arms
    pc, pu, pv = Vector((.600, -.640, .7215)), Vector((0, -.088, 0)), tilt(.12) * .0170
    quad('ZX_pass_screen', pc + Vector((-.0052, 0, 0)), pu, pv, screen_tex(f'{OUT}/tex-pass.png', 'pass'))
    prim('cube', 'ZX_pass_bezel', BLACK, loc=pc, rot=(0, .12, 0), scale=(.0045, .092, .0205), bevel=.003)
def headliner():
    """Seams and light lines on the roof lining; they belong to the folding panels, so they move with them."""
    for half, (x0, x1) in (('front', (.150, -.205)), ('rear', (-.225, -.585))):
        ob = bpy.data.objects[f'ZX_roof_{half}']; parts = []
        def under(x, y):
            ok, p, *_ = ob.ray_cast(Vector((x, y, .95)), Vector((0, 0, 1))); return p if ok else None
        for y, mat, w in ((.34, AMBIENT, .0040), (-.34, AMBIENT, .0040), (.12, ACCENT, .0016), (-.12, ACCENT, .0016), (.128, SATIN, .0016), (-.128, SATIN, .0016)):
            pts = [q for q in (under(x0 + (x1 - x0) * i / 8, y) for i in range(9)) if q]
            if len(pts) > 1: parts.append(strap('lining', [q + Vector((0, 0, -.0006)) for q in pts], w, .0024, mat))
        join(f'ZX_roof_{half}', [ob] + parts)
    roof = bpy.data.objects['ZX_roof_front']             # sun visors: thin carbon shells lying flush under the lining
    for s in (1, -1):                                    # (user 2026-12-22: the hanging ones blocked the view)
        g = []
        for i in range(7):
            row = []
            for k in range(9):
                x, y = .155 - i * .105 / 6, s * .40 + (k / 8 - .5) * .28
                ok, p, *_ = roof.ray_cast(Vector((x, y, .95)), Vector((0, 0, 1))); row.append(Vector((x, y, (p.z if ok else 1.14) - .0065)))
            g.append(row)
        bm = bmesh.new(); vs = [[bm.verts.new(p) for p in row] for row in g]
        for a, b in zip(vs, vs[1:]):
            for k in range(8): bm.faces.new((a[k], a[k + 1], b[k + 1], b[k]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        ob = smooth(bm_to_obj('ZX_sun_visor', bm, [CARBON])); so = ob.modifiers.new('t', 'SOLIDIFY'); so.thickness = .0022; bake(ob)
        strap('ZX_sun_visor_edge', [p + Vector((0, 0, -.0014)) for p in g[-1]], .0022, .0016, ACCENT)
gauges(); dash_details(); headliner()
if SCR != 'S4':
    cluster = quad('ZX_cluster', (.628, .40, .79), (0, -.13, 0), tilt(.20) * .044, screen_tex(f'{OUT}/tex-cluster.png', 'cluster'))

# ------------------------------------------------------------------ centre console options (2026-12-22)
# user: "sports car plus technology plus a collection of traditional keys", and the space between the seats was
# still too empty. Both options are full-width consoles standing on the floor (ZX_CONSOLE):
#   C0 the first narrow bridge, C1 cockpit, C2 dark glass panel (option only, see previews/26-console-options.jpg)
# User's choice 2026-12-22: C1 with C2's status strip, then "fewer buttons and levers": one shift lever, four
# keys and four toggles. The game redraws the strip and lights the keys (zx-screens.js createZxConsole), so the
# atlas is drawn in neutral white; CELLS there must match the cell positions here.
CONSOLE = os.environ.get('ZX_CONSOLE', 'C1')
if CONSOLE != 'C0':
    OLD = ('ZX_tunnel', 'ZX_spine', 'ZX_bridge', 'ZX_start_', 'ZX_guard_hinge', 'ZX_gate', 'ZX_lever_', 'ZX_knob', 'ZX_lower_deck',
           'ZX_deck_glow', 'ZX_phone', 'ZX_cup', 'ZX_armrest')
    for ob in [o for o in col.objects if o.name.startswith(OLD)]: bpy.data.objects.remove(ob)
    GUN = principled('ZX_knob_gunmetal', '6a6c70', .3, 1.0)
    KEYCAP = principled('ZX_console_key', '26282b', .5)
    PAD = principled('ZX_pad_leather', '34353a', .5)

    # ---- one atlas for every icon and readout: 8 columns x 4 rows, light on dark, slightly luminous
    CELLS = {}
    def console_atlas(path):
        from PIL import Image, ImageDraw, ImageFont
        S, C, R = 200, 8, 4
        im = Image.new('RGB', (S * C, S * R), (5, 5, 6)); d = ImageDraw.Draw(im)
        F = lambda s: ImageFont.truetype('/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc', s)
        fg = acc = amb = (226, 224, 216)
        def ln(p, c, w=9): d.line(p, fill=c, width=w, joint='curve')
        def icon(k, x, y, c):   # drawn in a 200 x 125 area
            P = lambda *q: [(x + a, y + b) for a, b in q]
            if k == 'roof': ln(P((30, 95), (60, 60), (125, 60), (165, 95)), c); ln(P((70, 38), (118, 38)), c); ln(P((118, 24), (138, 38), (118, 52)), c)
            if k == 'door': ln(P((40, 100), (150, 100)), c); ln(P((60, 96), (95, 25), (125, 30), (100, 96)), c)
            if k == 'damper': ln(P((100, 18), (100, 40)), c); ln(P((70, 40), (130, 50), (70, 62), (130, 74), (70, 86), (100, 92), (100, 112)), c, 8)
            if k == 'exhaust': d.ellipse([x + 30, y + 45, x + 80, y + 95], outline=c, width=9); [ln(P((98, b), (125, b - 9), (145, b + 9), (172, b)), c, 8) for b in (50, 72, 94)]
            if k == 'lift': ln(P((40, 100), (160, 100)), c); ln(P((100, 88), (100, 25)), c); ln(P((74, 50), (100, 22), (126, 50)), c)
            if k == 'launch': ln(P((40, 30), (75, 68), (40, 106)), c); ln(P((85, 30), (120, 68), (85, 106)), c); ln(P((150, 28), (150, 108)), c)
            if k == 'trac': d.arc([x + 45, y + 15, x + 155, y + 115], 200, 340, fill=c, width=9); ln(P((60, 105), (75, 80), (95, 105), (115, 80), (135, 105)), c)
            if k == 'light': d.arc([x + 85, y + 25, x + 155, y + 105], 270, 90, fill=c, width=9); ln(P((120, 25), (120, 105)), c); [ln(P((45, b), (100, b)), c, 8) for b in (42, 65, 88)]
            if k == 'hazard': ln(P((100, 18), (155, 108), (45, 108), (100, 18), (110, 34)), c)
            if k == 'wing': ln(P((35, 45), (165, 45)), c, 12); ln(P((70, 48), (70, 95)), c); ln(P((130, 48), (130, 95)), c); ln(P((45, 100), (155, 100)), c)
            if k == 'fan':
                for q in range(3): d.pieslice([x + 45, y + 10, x + 155, y + 120], q * 120, q * 120 + 62, fill=c)
                d.ellipse([x + 84, y + 49, x + 116, y + 81], fill=(5, 5, 6))
            if k == 'lock': d.rounded_rectangle([x + 60, y + 58, x + 140, y + 112], 8, outline=c, width=9); d.arc([x + 72, y + 18, x + 128, y + 90], 180, 360, fill=c, width=9)
        items = [('roof', '敞篷', acc), ('door', '車門', fg), ('damper', '避震', fg), ('exhaust', '排氣', acc), ('lift', '升降', fg), ('launch', '彈射', fg),
                 ('trac', '循跡', fg), ('light', '大燈', acc), ('hazard', '警示', fg), ('wing', '尾翼', fg), ('fan', '風扇', fg), ('lock', '門鎖', fg)]
        for i, (k, t, c) in enumerate(items):
            cx, cy = i % C * S, i // C * S
            icon(k, cx, cy, c); d.text((cx + 100, cy + 160), t, font=F(66), fill=c, anchor='mm'); CELLS[k] = (cx, cy, S, S)
        for i, (k, big, small, c) in enumerate((('mode', 'S', '模式', acc), ('temp', '22°', '溫度', fg), ('vol', '12', '音量', fg))):   # round knob displays
            cx, cy = (4 + i) * S, S; d.text((cx + 100, cy + 82), big, font=F(88 if i else 104), fill=c, anchor='mm'); d.text((cx + 100, cy + 150), small, font=F(38), fill=(150, 156, 160), anchor='mm'); CELLS[k] = (cx, cy, S, S)
        for i, t in enumerate(('點火', '油泵', '冷卻', '音響')):   # toggle labels
            cx, cy = i * S, 2 * S; d.text((cx + 100, cy + 50), t, font=F(74), fill=fg, anchor='mm'); CELLS['t%d' % i] = (cx, cy, S, 100)
        for i, t in enumerate('RND'):
            cx, cy = i * S, 2 * S + 100; d.text((cx + 100, cy + 50), t, font=F(84), fill=acc if t == 'D' else fg, anchor='mm'); CELLS[t] = (cx, cy, S, 100)
        y = 3 * S; d.rounded_rectangle([4, y + 2, 1336, y + 102], 22, fill=(22, 25, 28))   # status strip
        for i, (a, b) in enumerate((('車頂', '關閉'), ('車門', '已關'), ('大燈', '日行'), ('本趟', '0.0 km'))):
            d.text((40 + i * 325, y + 52), a, font=F(46), fill=(140, 146, 150), anchor='lm'); d.text((145 + i * 325, y + 52), b, font=F(62), fill=fg, anchor='lm')
        CELLS['strip'] = (0, y, 1340, 104)
        im.save(path)
        m = bpy.data.materials.new('ZX_console_atlas'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(path)
        nt.links.new(t.outputs['Color'], b.inputs['Base Color']); nt.links.new(t.outputs['Color'], b.inputs['Emission Color'])
        b.inputs['Emission Strength'].default_value = .9; b.inputs['Roughness'].default_value = .85
        return m, S * C, S * R
    ATLAS, AW, AH = console_atlas(f'{OUT}/tex-console.png')

    class Face:
        """A sloping panel between two (x, z) points on the centre plane; u runs forward/up along it, y is car y."""
        def __init__(s, rear, front):
            s.o = Vector((rear[0], 0, rear[1])); d = Vector((front[0] - rear[0], 0, front[1] - rear[1]))
            s.len = d.length; s.f = d / s.len; s.a = math.atan2(d.z, d.x); s.n = Vector((-s.f.z, 0, s.f.x)); s.rot = (0, -s.a, 0)
        def at(s, u, y, h=0.): return s.o + s.f * u + Vector((0, y, 0)) + s.n * h
        def box(s, name, mat, u, y, h, su, sy, sh, bevel=0.): return prim('cube', name, mat, loc=s.at(u, y, h), rot=s.rot, scale=(su, sy, sh), bevel=bevel)
        def cyl(s, name, mat, u, y, h, r, d, v=40, **k): return prim('cylinder', name, mat, loc=s.at(u, y, h), rot=s.rot, vertices=v, radius=r, depth=d, **k)
        def decal(s, cell, u, y, h, w, hgt):
            q = quad('ZX_console_decal', s.at(u, y, h), Vector((0, -w / 2, 0)), s.f * hgt / 2, ATLAS)
            x, yy, cw, ch = CELLS[cell]; uv = q.data.uv_layers.active.data
            for l in uv: l.uv = ((x + l.uv.x * cw) / AW, 1 - (yy + (1 - l.uv.y) * ch) / AH)
            return q
        def plate(s, name, mat, pts, h0, h1, bevel=.002):
            """Panel with outline pts [(u, y)] between heights h0 and h1."""
            bm = bmesh.new(); lo = [bm.verts.new(s.at(u, y, h0)) for u, y in pts]; hi = [bm.verts.new(s.at(u, y, h1)) for u, y in pts]
            bm.faces.new(lo); bm.faces.new(hi)
            for i in range(len(pts)): j = (i + 1) % len(pts); bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return bevel_mod(bm_to_obj(name, bm, [mat]), bevel)
        def key(s, k, u, y, su=.0145, sy=.0185):
            s.box('ZX_key_well', GAP, u, y, .0004, su + .0022, sy + .0022, .0008)
            s.box('ZX_key', KEYCAP, u, y, .004, su, sy, .004, .0022); s.decal(k, u, y, .0083, sy * 1.55, su * 1.75)
        def toggle(s, u, y, label, on):
            s.cyl('ZX_toggle_nut', GUN, u, y, .003, .0095, .006, 6, smooth_on=False); s.cyl('ZX_toggle_collar', GUN, u, y, .008, .0062, .006, 20)
            ax = (s.n * math.cos(.42) + s.f * math.sin(.42 if on else -.42)).normalized()
            rot = (0, math.atan2(ax.x, ax.z), 0); b = s.at(u, y, .010)
            prim('cone', 'ZX_toggle_bat', LIP, loc=b + ax * .013, rot=rot, vertices=20, radius1=.0032, radius2=.0050, depth=.026)
            prim('uv_sphere', 'ZX_toggle_tip', LIP, loc=b + ax * .026, segments=20, ring_count=10, radius=.0050)
            s.decal(label, u - .029, y, .0006, .030, .015)
        def levers(s, u, y, k=1.):
            s.box('ZX_gate', SATIN, u, y, .010, .056 * k, .074 * k, .010, .005); s.box('ZX_gate_trim', KEYCAP, u, y, .0204, .051 * k, .069 * k, .0008)
            for j, (dy, lab) in enumerate(((.042, 'R'), (0, 'N'), (-.042, 'D'))):
                dy *= k; s.box('ZX_gate_slot', GAP, u - .006, y + dy, .0213, .032 * k, .0045, .0004); s.decal(lab, u + .040 * k, y + dy, .0216, .022, .011)
                lean = .34 if lab == 'D' else -.18; ax = (s.n * math.cos(lean) + s.f * math.sin(lean)).normalized(); rot = (0, math.atan2(ax.x, ax.z), 0); b = s.at(u - .006, y + dy, .021)
                prim('cylinder', 'ZX_lever', GUN, loc=b + ax * .024, rot=rot, vertices=20, radius=.0048, depth=.048)
                prim('cube', 'ZX_lever_grip', ACCENT if lab == 'D' else SATIN, loc=b + ax * .052, rot=rot, scale=(.010, .0155, .009), bevel=.004)
        def shifter(s, u, y):
            """One lever in an R / N / D slot; its own object, origin at the pivot, upright = N."""
            s.box('ZX_gate', SATIN, u, y, .003, .060, .046, .003, .0025)
            yc = y + .010
            def rod(name, mat, p, q, r_, v=16): d_ = q - p; return prim('cylinder', name, mat, loc=(p + q) / 2, rot=d_.to_track_quat('Z', 'Y').to_euler(), vertices=v, radius=r_, depth=d_.length)
            for sg in (1, -1):                               # milled side plates, drilled for lightness
                pr = [(-.057, .005), (.057, .005), (.049, .015), (.024, .029), (-.024, .029), (-.049, .015)]; y0 = yc + sg * .0200
                bm = bmesh.new(); A_ = [bm.verts.new(s.at(u + du, y0 - .002, h)) for du, h in pr]; B_ = [bm.verts.new(s.at(u + du, y0 + .002, h)) for du, h in pr]
                bm.faces.new(A_); bm.faces.new(B_)
                for q in range(6): bm.faces.new((A_[q], A_[(q + 1) % 6], B_[(q + 1) % 6], B_[q]))
                bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bevel_mod(bm_to_obj('ZX_gate_plate', bm, [GUN]), .0008, 2)
                for du, rr in ((-.033, .0046), (.033, .0046), (-.0165, .0058), (.0165, .0058)): rod('ZX_gate_hole', GAP, s.at(u + du, y0 - .0022, .0135), s.at(u + du, y0 + .0022, .0135), rr, 20)
            rod('ZX_gate_shaft', LIP, s.at(u, yc - .0250, .0190), s.at(u, yc + .0250, .0190), .0042, 20)
            for sg in (1, -1): rod('ZX_gate_bolt', GUN, s.at(u, yc + sg * .0220, .0190), s.at(u, yc + sg * .0262, .0190), .0070, 6)
            for sg in (1, -1):                               # selector rods running into the dash, with centring springs
                yr = yc + sg * .0100; rod('ZX_gate_rod', LIP, s.at(u - .054, yr, .0115), s.at(u + .062, yr, .0115), .0024)
                for q in range(9): prim('torus', 'ZX_gate_spring', ACCENT, loc=s.at(u + .016 + q * .0036, yr, .0115), rot=(0, math.pi / 2 - s.a, 0), major_radius=.0047, minor_radius=.0008, major_segments=16, minor_segments=5)
            s.box('ZX_gate_scale', KEYCAP, u, y - .0275, .0075, .052, .0115, .0035, .0015)
            for du, lab in ((.032, 'R'), (0, 'N'), (-.032, 'D')): s.decal(lab, u + du, y - .0275, .0114, .030, .015)
            b = s.at(u, yc, .0190); ax = s.n; rot = s.rot
            stem = prim('cylinder', 'lever', LIP, loc=b + ax * .028, rot=rot, vertices=24, radius=.0052, depth=.056)
            boot = prim('uv_sphere', 'ball', GUN, loc=b, segments=24, ring_count=12, radius=.0090)
            grip = prim('cube', 'grip', PAD, loc=b + ax * .067, rot=rot, scale=(.0165, .0205, .023), bevel=.010)
            cap = prim('cube', 'cap', ACCENT, loc=b + ax * .0905, rot=rot, scale=(.0075, .012, .0012), bevel=.001)
            ring = prim('cylinder', 'collar', LIP, loc=b + ax * .046, rot=rot, vertices=32, radius=.0095, depth=.005)
            lever = join('ZX_shift_lever', [stem, boot, grip, cap, ring]); bpy.context.view_layer.update()
            lever.data.transform(lever.matrix_world); lever.matrix_world = Matrix.Identity(4); set_origin(lever, b)
        def knob(s, cell, u, y, r=.0225):
            s.cyl('ZX_knob_glow', AMBIENT, u, y, .0012, r + .0045, .0016); s.cyl('ZX_knob_base', SATIN, u, y, .003, r + .003, .005)
            s.cyl('ZX_knob', GUN, u, y, .015, r, .022, 60, smooth_on=False)
            for q in range(30):   # knurled grip
                a = q * math.tau / 30; p = s.at(u, y, .014) + s.f * math.cos(a) * r + Vector((0, math.sin(a) * r, 0))
                prim('cylinder', 'ZX_knob_grip', GUN, loc=p, rot=s.rot, vertices=6, radius=.0012, depth=.016)
            for h_, q_ in ((.0258, .0011), (.0055, .0008)): prim('torus', 'ZX_knob_ring', LIP, loc=s.at(u, y, h_), rot=s.rot, major_radius=r - .0004, minor_radius=q_, major_segments=48, minor_segments=6)   # turned edges
            s.cyl('ZX_knob_cap', GAP, u, y, .0262, r - .002, .001, smooth_on=False); s.decal(cell, u, y, .0270, r * 1.3, r * 1.3)
        def start(s, u, y, guard=True):
            s.cyl('ZX_start_glow', AMBIENT, u, y, .001, .0285, .002); s.cyl('ZX_start_ring', GUN, u, y, .005, .026, .010); s.cyl('ZX_start_button', TAIL, u, y, .010, .0195, .007)
            if guard:
                hg = s.at(u + .028, y, .010); psi = s.a + math.radians(62); v = Vector((math.cos(psi), 0, math.sin(psi)))
                prim('cube', 'ZX_start_guard', ACCENT, loc=hg + v * .015, rot=(0, -psi, 0), scale=(.015, .023, .002), bevel=.0018)
                for d in (-1, 1): prim('cylinder', 'ZX_guard_hinge', GUN, loc=hg + Vector((0, d * .022, 0)), rot=(math.pi / 2, 0, 0), vertices=16, radius=.004, depth=.008)

    def console_body(st, mat, top_r, sub=0):
        """st: [(x, driver half width, passenger half width, top z)]; stands on the floor."""
        ob = loft_x('ZX_console', [(x, [(l, .265), (l, h - top_r), (l - top_r, h), (-r + top_r, h), (-r, h - top_r), (-r, .265)]) for x, l, r, h in st], [mat], sub=0)
        for p in ob.data.polygons: p.use_smooth = False
        return bevel_mod(ob, .006)
    def side_line(name, mat, pts, r=.0016):   # thin light / stitch line through 3-D points
        for a, b in zip(pts, pts[1:]):
            a, b = Vector(a), Vector(b); d = b - a
            prim('cylinder', name, mat, loc=(a + b) / 2, rot=d.to_track_quat('Z', 'Y').to_euler(), vertices=8, radius=r, depth=d.length + r)
    def armrest(z, w=.132):
        loft_x('ZX_armrest', [(x, [(-w, .27), (-w, z - .035), (-w + .012, z), (w - .012, z), (w, z - .035), (w, .27)]) for x in (-.50, -.46, -.10, -.058)], [LEATHER], sub=2)
        prim('cube', 'ZX_armrest_seam', SATIN, loc=(-.28, 0, z + .001), scale=(.19, .0015, .0012))
        for d in (-1, 1): prim('cube', 'ZX_armrest_stitch', ACCENT, loc=(-.28, d * (w - .022), z), scale=(.18, .0015, .0012))

    if CONSOLE == 'C1':     # ---- cockpit: upright switch stack under the screen, keys on both sides of the levers
        # user 2026-12-22: the amount is right, but it looked scattered: everything is drawn in to one centred
        # group (axis y = CY) on a satin island, with a plain carbon margin on both sides
        CY = -.012
        st = [(-.055, .136, .136, .572), (.15, .136, .136, .592), (.27, .144, .160, .604), (.455, .148, .172, .622), (.575, .148, .172, .732), (.625, .148, .172, .732)]
        console_body(st, ALCANTARA, .010)
        up_, dk = Face((.455, .622), (.575, .732)), Face((-.055, .572), (.455, .622))
        up_.plate('ZX_console_face', CARBON, [(.006, .139), (.157, .139), (.157, -.163), (.006, -.163)], -.001, .003)
        dk.plate('ZX_console_top', CARBON, [(.125, .128), (.20, .128), (.33, .136), (.503, .139), (.503, -.163), (.33, -.153), (.20, -.128), (.125, -.128)], -.001, .003)
        for F_ in (up_, dk): F_.o += F_.n * .003
        def island(F_, u0, u1, hw, c=.012):
            pts = [(u0, CY + hw - c), (u0 + c, CY + hw), (u1 - c, CY + hw), (u1, CY + hw - c), (u1, CY - hw + c), (u1 - c, CY - hw), (u0 + c, CY - hw), (u0, CY - hw + c)]
            F_.plate('ZX_island_edge', GUN, [(u + (.0016 if u > (u0 + u1) / 2 else -.0016), CY + (y - CY) * (1 + .0016 / hw)) for u, y in pts], -.001, .0012, .0006)
            F_.plate('ZX_island', SATIN, pts, -.001, .0020, .0010); F_.o += F_.n * .002
        up_.decal('strip', .1455, CY, .0012, .276, .0214)
        island(up_, .018, .126, .124); island(dk, .243, .482, .110)
        for sg, first in ((1, 0), (-1, 2)):   # two toggles on each side of the start button
            ys = [CY + sg * .098, CY + sg * .057] if sg > 0 else [CY - .057, CY - .098]
            for i, y in enumerate(ys): up_.toggle(.082, y, 't%d' % (first + i), first + i != 3)
            for y in (ys[0] + .0195, (ys[0] + ys[1]) / 2, ys[1] - .0195):   # guard hoops
                for du in (-.014, .014): up_.cyl('ZX_toggle_guard', GUN, .082 + du, y, .013, .0018, .026, 12)
                prim('cylinder', 'ZX_toggle_guard', GUN, loc=up_.at(.082, y, .026), rot=(0, math.pi / 2 - up_.a, 0), vertices=12, radius=.0018, depth=.030)
        up_.start(.066, CY)
        dk.shifter(.418, CY)
        for k, u, y in (('roof', .441, .079), ('door', .395, .079), ('light', .441, -.079), ('exhaust', .395, -.079)): dk.key(k, u, CY + y, .0185, .0235)
        for c, y in (('mode', .064), ('temp', 0), ('vol', -.064)): dk.knob(c, .300, CY + y)
        for y in (.052, -.052):   # two cup holders
            dk.cyl('ZX_cup_ring', GUN, .195, y, .002, .040, .005, 48); dk.cyl('ZX_cup', GAP, .195, y, .0036, .035, .003, 48, smooth_on=False); dk.cyl('ZX_cup_glow', AMBIENT, .195, y, .0048, .027, .0008, 48, smooth_on=False); dk.cyl('ZX_cup_floor', GAP, .195, y, .0054, .0258, .0008, 48, smooth_on=False)
        dk.box('ZX_bridge_pad', PAD, .065, 0, .004, .056, .118, .009, .006)
        for d in (-1, 1): dk.box('ZX_bridge_pad_stitch', ACCENT, .065, d * .106, .0133, .050, .0008, .0004)
        rail = [dk.at(.21, -.140, -.01), dk.at(.24, -.148, .030), dk.at(.36, -.156, .040), dk.at(.47, -.159, .040), up_.at(.03, -.159, .030), up_.at(.05, -.159, 0)]
        side_line('ZX_grab_rail', GUN, rail, .0065)
        sail = [dk.at(.215, 0, -.006), dk.at(.245, 0, .026), dk.at(.36, 0, .037), dk.at(.47, 0, .037), up_.at(.03, 0, .027), up_.at(.05, 0, -.004), up_.at(0, 0, -.008)]
        bevel_mod(prism('ZX_console_sail', [(p.x, p.z) for p in sail], 'y', -.1545, -.1475, CARBON), .002)   # closes the driver's cockpit off
        for p in rail[1:-1]: prim('uv_sphere', 'ZX_grab_rail', GUN, loc=p, segments=16, ring_count=8, radius=.0066)
        armrest(.592)
        for sg, i in ((1, 1), (-1, 2)):
            side_line('ZX_console_glow', AMBIENT, [(s_[0], sg * (s_[i] + .001), s_[3] - .030) for s_ in st[:-1]])
            side_line('ZX_console_glow', AMBIENT, [(s_[0], sg * (s_[i] + .001), .300) for s_ in st[1:-1]])
        for sg, a_, b_ in ((1, .146, .150), (-1, .161, .173)):   # knee pads
            pd_ = prim('cube', 'ZX_knee_pad', LEATHER, loc=(.37, sg * (a_ + b_) / 2, .47), rot=(0, -.07, sg * math.atan((b_ - a_) / .17)), scale=(.105, .010, .085), bevel=.009)
    else:                   # ---- C2: one flowing slope, dark glass panel, lit keys, knobs in a row beside the levers
        st = [(-.055, .136, .136, .560), (.15, .136, .136, .613), (.26, .158, .175, .641), (.42, .165, .215, .683), (.575, .165, .215, .728), (.625, .165, .215, .728)]
        console_body(st, LEATHER, .022)
        dk = Face((-.055, .560), (.575, .728))
        out = [(.118, .100), (.130, .112), (.215, .114), (.33, .138), (.630, .143), (.642, .131), (.642, -.181), (.630, -.193), (.40, -.183), (.215, -.114), (.130, -.112), (.118, -.100)]
        dk.plate('ZX_console_frame', GUN, [(u + (.004 if u > .4 else -.004), y * 1.035) for u, y in out], -.002, .002)
        dk.plate('ZX_console_glass', BLACK, out, .000, .004); dk.o += dk.n * .004
        dk.decal('strip', .612, -.025, .0006, .300, .0375)
        for i, k in enumerate(('light', 'hazard', 'trac', 'launch', 'lock', 'fan')): dk.key(k, .562, .110 - i * .054, .0155, .0215)
        dk.start(.480, -.128, False); dk.levers(.462, .030, 1.08)
        for c, u in (('mode', .408), ('temp', .345), ('vol', .282)): dk.knob(c, u, -.110 + (.408 - u) * .30)
        for i, k in enumerate(('roof', 'door', 'exhaust', 'damper', 'lift', 'wing')): dk.key(k, .365 - i // 3 * .042, .092 - i % 3 * .050, .0165, .0215)
        side_line('ZX_console_glow', AMBIENT, [dk.at(.255, .108, .001), dk.at(.255, -.066, .001)], .0009)
        dk.box('ZX_phone_glow', AMBIENT, .185, 0, .0004, .046, .084, .0006); dk.box('ZX_phone_pad', ALCANTARA, .185, 0, .001, .044, .082, .0012, .001)
        armrest(.580)
        for sg, i in ((1, 1), (-1, 2)):
            side_line('ZX_console_glow', AMBIENT, [(s_[0], sg * (s_[i] + .001), s_[3] - .062) for s_ in st[:-1]])
            side_line('ZX_console_stitch', ACCENT, [(s_[0], sg * (s_[i] + .0006), s_[3] - .040) for s_ in st[:-1]], .0008)
            for x0, w in ((.36, .10),):   # open storage pocket low on each side
                y_ = .165 if sg > 0 else .200
                prim('cube', 'ZX_side_pocket', GAP, loc=(x0, sg * (y_ - .004 if sg > 0 else y_ - .002), .41), rot=(0, -.2, 0 if sg > 0 else -.21), scale=(w, .008, .055), bevel=.006)

# ------------------------------------------------------------------ footwells and rear-view mirror (2026-12-22)
def footwells():
    RUB = principled('ZX_rubber', '17181a', .85); ALU = principled('ZX_pedal_alu', 'a4a7ab', .42, .35)
    FL = .272                                            # carpet surface
    for s, yc in ((1, .475), (-1, -.485)):
        x0, x1, w = .19, .80, .275
        c = .05; pts = [(x0, -w + c), (x0 + c, -w), (x1 - c, -w), (x1, -w + c), (x1, w - c), (x1 - c, w), (x0 + c, w), (x0, w - c)]
        bevel_mod(prism('ZX_mat_edge', [(x, yc + y) for x, y in pts], 'z', FL, FL + .006, ACCENT), .002)
        k = .985; mx = (x0 + x1) / 2
        bevel_mod(prism('ZX_mat', [(mx + (x - mx) * k, yc + y * k * .99) for x, y in pts], 'z', FL, FL + .010, ALCANTARA), .003)
        for i in range(5): prim('cube', 'ZX_mat_seam', SATIN, loc=(.27 + i * .055, yc, FL + .0104), scale=(.0008, w * .86, .0006))
        # sloped footboard at the front, with grip ribs
        slope = Vector((.17, 0, .15)); a_ = math.atan2(.15, .17); mid = Vector((.885, yc, FL + .085))
        prim('cube', 'ZX_footboard', CARPET, loc=mid, rot=(0, -a_, 0), scale=(slope.length / 2 + .01, w + .02, .006), bevel=.003)
        n_ = Vector((-math.sin(a_), 0, math.cos(a_))); f_ = slope.normalized()
        if s < 0:                                        # passenger foot rest plate
            prim('cube', 'ZX_foot_plate', ALU, loc=mid + n_ * .009, rot=(0, -a_, 0), scale=(.075, .16, .003), bevel=.002)
            for i in range(5): prim('cube', 'ZX_foot_rib', RUB, loc=mid + n_ * .0125 + f_ * (-.052 + i * .026), rot=(0, -a_, 0), scale=(.005, .145, .0022), bevel=.001)
    # driver: heel plate, floor-hinged accelerator, hanging brake, dead-pedal
    prim('cube', 'ZX_heel_plate', ALU, loc=(.655, .345, FL + .0115), scale=(.075, .095, .0018), bevel=.001)
    for i in range(6): prim('cube', 'ZX_heel_rib', RUB, loc=(.600 + i * .022, .345, FL + .0138), scale=(.004, .085, .0012))
    def pedal(name, y, z, hw, hh, lean, x=.80):
        f_ = Vector((math.sin(lean), 0, math.cos(lean))); n_ = Vector((-math.cos(lean), 0, math.sin(lean))); c_ = Vector((x, y, z)); rot = (0, lean, 0)
        prim('cube', name, ALU, loc=c_, rot=rot, scale=(.004, hw, hh), bevel=.003)
        rows, cols = max(2, round(hh / .016)), max(2, round(hw / .013))
        for i in range(rows):
            for j in range(cols):
                p = c_ + n_ * .005 + f_ * ((i + .5) / rows * 2 - 1) * hh * .86 + Vector((0, ((j + .5) / cols * 2 - 1) * hw * .84, 0))
                prim('cylinder', name + '_stud', RUB, loc=p, rot=(0, lean + math.pi / 2, 0), vertices=14, radius=.0052, depth=.005)
        return c_, f_, n_
    c_, f_, n_ = pedal('ZX_pedal_go', .285, .375, .027, .080, .50)
    prim('cube', 'ZX_pedal_go_hinge', SATIN, loc=c_ - f_ * .082, rot=(0, .5, 0), scale=(.008, .026, .008), bevel=.003)
    c_, f_, n_ = pedal('ZX_pedal_brake', .400, .405, .046, .034, .38)
    prim('cube', 'ZX_pedal_brake_arm', SATIN, loc=c_ + f_ * .085 - n_ * .012, rot=(0, .20, 0), scale=(.006, .010, .095), bevel=.003)
    pedal('ZX_pedal_rest', .585, .365, .036, .075, .62, .83)
    prim('cube', 'ZX_pedal_glow', AMBIENT, loc=(.80, .44, .512), scale=(.0016, .23, .0016))
    # frameless rear-view mirror on the windscreen header; the game renders the live view on ZX_mirror
    MC = Vector((.300, 0, 1.075)); yaw_, pit = .30, -.06   # turned to the driver, tipped slightly down
    R_ = Matrix.Rotation(yaw_, 3, 'Z') @ Matrix.Rotation(pit, 3, 'Y'); eul = R_.to_euler()
    def outline(w, h, c, n=6):                           # rounded rectangle, counter-clockwise seen from the cabin
        out = []
        for sy, sz, a0 in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)):
            for i in range(n + 1):
                a = (a0 + i / n) * math.pi / 2; out.append((sy * (w - c) + c * math.cos(a), sz * (h - c) + c * math.sin(a)))
        return out
    shell = loft_x('ZX_mirror_shell', [(x, [(y * k, z * k) for y, z in outline(.120, .034, .016)]) for x, k in ((-.004, .985), (-.001, 1), (.008, .99), (.018, .86), (.024, .60))], [BLACK], sub=0)
    smooth(shell); shell.location = MC; shell.rotation_euler = eul
    bm = bmesh.new(); uv = bm.loops.layers.uv.new(); pts = outline(.1150, .0290, .0125)
    f = bm.faces.new([bm.verts.new(MC + R_ @ Vector((-.0052, y, z))) for y, z in reversed(pts)])
    for loop, (y, z) in zip(f.loops, reversed(pts)): loop[uv].uv = (.5 - y / .230, .5 + z / .058)
    bm.normal_update()
    if f.normal.x > 0: f.normal_flip()
    bm_to_obj('ZX_mirror_glass', bm, [principled('ZX_mirror', '8f999e', .08, 1.0)])
    prim('cylinder', 'ZX_mirror_ball', SATIN, loc=MC + Vector((.028, 0, .010)), rot=(0, math.pi / 2, 0), vertices=24, radius=.010, depth=.022)
    a, b = MC + Vector((.036, 0, .012)), Vector((.335, 0, 1.128)); d = b - a
    prim('cylinder', 'ZX_mirror_stem', SATIN, loc=(a + b) / 2, rot=d.to_track_quat('Z', 'Y').to_euler(), vertices=20, radius=.007, depth=d.length)
    prim('cube', 'ZX_mirror_foot', BLACK, loc=b, rot=(0, .34, 0), scale=(.030, .022, .006), bevel=.004)
footwells()

# ------------------------------------------------------------------ studio
def studio():
    w = bpy.data.worlds.new('w'); scene.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (.62, .63, .64, 1); bg.inputs['Strength'].default_value = .3
    f = prim('plane', 'floor', FLOOR, scale=(40, 40, 1), smooth_on=False)
    def area(name, loc, size, energy, target=(0, 0, .5), sy=None):
        bpy.ops.object.light_add(type='AREA', location=loc); L = bpy.context.object; L.name = name
        L.data.shape = 'RECTANGLE'; L.data.size = size; L.data.size_y = sy or size; L.data.energy = energy
        L.rotation_euler = (Vector(target) - L.location).to_track_quat('-Z', 'Y').to_euler()
    area('top', (0, 0, 6), 7, 1300, sy=3.5)
    area('key', (6, -6, 3.2), 3, 1500)
    area('fill', (-5, 6, 2.5), 5, 250)
    area('rim', (-7, -3, 2.2), 3, 700)
    scene.render.engine = 'CYCLES'; scene.cycles.samples = SAMPLES; scene.cycles.device = 'CPU'
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = 'Standard'; scene.view_settings.exposure = -0.75
    return f

def shoot(name, loc, target, lens, res=(1600, 900)):
    bpy.ops.object.camera_add(location=loc); cam = bpy.context.object; cam.data.lens = lens
    cam.data.clip_start = .02
    cam.rotation_euler = (Vector(target) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam; scene.render.resolution_x, scene.render.resolution_y = res
    scene.render.filepath = f'{OUT}/{name}.png'; bpy.ops.render.render(write_still=True)

def open_doors(deg):
    for tag, s in (('L', 1), ('R', -1)):
        doors[tag].rotation_euler = (math.radians(-s * 9 * deg / 80), math.radians(deg), 0)

# apply bevels and scales, and keep edges above 40 degrees crisp
for ob in [o for o in col.objects if o.type == 'MESH']:
    if ob.modifiers: bake(ob)
    if any(abs(k - 1) > 1e-6 for k in ob.scale):
        if ob.data.users > 1: ob.data = ob.data.copy()
        ob.data.transform(Matrix.Diagonal((*ob.scale, 1))); ob.scale = (1, 1, 1)
    if any(p.use_smooth for p in ob.data.polygons): ob.data.set_sharp_from_angle(angle=math.radians(40))
# everything that never moves on its own becomes one object: one draw call per material instead of one per part
import re
MOVING = re.compile(r'ZX_(body|door_|roof_|tonneau|steering|wheel|rim|tire|caliper|disc|hub|needle_|shift_lever|mirror_glass)')
static = [o for o in col.objects if o.type == 'MESH' and not MOVING.match(o.name) and o.parent is None and not o.children]
for o in static:
    for l_ in o.data.uv_layers[:1]: l_.name = 'UVMap'
print('STATIC', len(static), sorted({o.name for o in col.objects if o.type == 'MESH'} - {o.name for o in static}))
join('ZX_static', static)
# glTF export first (doors closed)
if 'glb' in SHOTS:
    # procedural node textures are not exported: give the glb a plain colour (the game draws the weave, zx-materials.js)
    nt_ = CARBON.node_tree; b_ = nt_.nodes['Principled BSDF']
    for l_ in list(b_.inputs['Base Color'].links): nt_.links.remove(l_)
    b_.inputs['Base Color'].default_value = (*srgb('1b1c1e'), 1)
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/ZX.glb', export_apply=True, export_yup=True)
floor = studio()
CABIN_LIT = False
for shot in SHOTS:
    if shot == 'hero': open_doors(0); shoot('zx-01-front', (5.4, -4.3, 1.25), (0.15, 0, .52), 42)
    if shot in ('hl', 'tl'):
        open_doors(0)
        cam = ((3.55, -1.75, .78), (2.0, -.35, .45), 55) if shot == 'hl' else ((-3.6, -1.6, .95), (-2.1, -.15, .65), 50)
        shoot(f'{shot}-day', *cam, (1000, 620))
        for L in [o for o in scene.objects if o.type == 'LIGHT']: L.data.energy *= .02
        scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = .015
        shoot(f'{shot}-night', *cam, (1000, 620))
        for L in [o for o in scene.objects if o.type == 'LIGHT']: L.data.energy /= .02
        scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = .3
    if shot == 'rear2': open_doors(0); shoot('rear2', (-3.9, -2.1, .80), (-2.1, -.05, .42), 45, (1000, 620))
    if shot == 'rlow': open_doors(0); shoot('rear-low', (-2.15, -3.4, .32), (-2.0, 0, .32), 60, (1000, 560))
    if shot == 'side2': open_doors(0); shoot('side2', (0, -9.2, .75), (0, 0, .62), 50, (1000, 440))
    if shot == 'swatch': open_doors(0); shoot('swatch', (5.4, -4.3, 1.25), (0.15, 0, .52), 42, (800, 450))
    if shot == 'rear': open_doors(0); shoot('zx-03-rear', (-5.2, -4.2, 1.45), (-0.2, 0, .55), 42)
    if shot == 'side': open_doors(0); shoot('zx-02-side', (0, -9.2, .75), (0, 0, .62), 50, (1600, 700))
    if shot == 'top': open_doors(0); shoot('zx-top', (0.01, 0, 9), (0, 0, 0), 50, (1200, 900))
    if shot in ('roof_closed', 'roof_open', 'roof_open_top'):
        open_doors(0)
        for o in roof_parts: o.hide_render = shot != 'roof_closed'
        if shot == 'roof_open_top': shoot('roof-open-top', (2.6, -2.4, 3.4), (-.25, 0, .7), 34, (1000, 700))
        else: shoot(shot.replace('_', '-'), (4.6, -3.9, 2.0), (-.1, 0, .6), 40, (1000, 650))
        for o in roof_parts: o.hide_render = False
    if shot == 'open': open_doors(80); shoot('zx-04-doors-open', (5.0, -4.6, 2.1), (0, 0, .8), 36)
    if shot in ('interior', 'wheel', 'wheelfront', 'screen', 'night_in', 'console', 'console_side') and not CABIN_LIT:
        CABIN_LIT = True
        bpy.ops.object.light_add(type='AREA', location=(0.1, 0.2, 1.02)); L = bpy.context.object; L.data.size = .6; L.data.energy = 14
        bpy.ops.object.light_add(type='SUN', rotation=(math.radians(60), 0, math.radians(-90))); bpy.context.object.data.energy = 2.5
    if shot == 'interior':
        open_doors(0); scene.view_settings.exposure = 0.1
        shoot('zx-05-interior', (-.36, .40, 1.02), (1.6, .30, .78), 20)
    if shot == 'console': open_doors(0); scene.view_settings.exposure = 0.1; shoot('zx-16-console', (-.30, -.22, 1.02), (.36, .02, .55), 22, (1200, 800))
    if shot == 'console_side': open_doors(0); scene.view_settings.exposure = 0.1; shoot('zx-17-console-side', (.20, -.52, .80), (.25, .05, .56), 24, (1200, 800))
    if shot == 'wheel': open_doors(0); scene.view_settings.exposure = 0.1; shoot('zx-07-wheel', (-.05, .36, .96), (.55, .30, .76), 26, (1200, 800))
    if shot == 'wheelfront': open_doors(0); scene.view_settings.exposure = 0.1; shoot('zx-11-wheel-front', (.14, .40, .89), (.52, .40, .72), 30, (1000, 800))
    if shot == 'screen': open_doors(0); scene.view_settings.exposure = 0.1; shoot('zx-08-screen', tuple(SC_C + Vector((-.50, .30, .18))), tuple(SC_C), 30, (1200, 800))
    if shot == 'night_in':
        open_doors(0); scene.view_settings.exposure = 0.1
        for L in [o for o in scene.objects if o.type == 'LIGHT']: L.data.energy *= .02
        scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = .006
        shoot('zx-10-night-interior', (-.36, .40, 1.02), (1.6, .30, .78), 20)
        for L in [o for o in scene.objects if o.type == 'LIGHT']: L.data.energy /= .02
        scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = .3
    if shot == 'seat': open_doors(80); scene.view_settings.exposure = 0; shoot('zx-09-seat', (.25, 2.0, 1.15), (-.30, .40, .62), 30, (1200, 900))
    if shot == 'cabin': scene.view_settings.exposure = 0; open_doors(80); shoot('zx-06-cabin', (.3, -2.6, 1.45), (0, .1, .55), 26)

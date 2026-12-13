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
LEATHER = textured(principled('ZX_leather_cognac', '7c4d31', .5), 'noise', 260, .12)
ALCANTARA = textured(principled('ZX_alcantara', '34353a', .95), 'noise', 500, .08)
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

def boolean(target, cutter, op='DIFFERENCE', keep=False):
    m = target.modifiers.new('bool', 'BOOLEAN'); m.operation = op; m.object = cutter; m.solver = 'EXACT'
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
tub = prism('tub', [(TUB_X0, -TUB_W), (TUB_X0, TUB_W), (TUB_X1, TUB_W), (TUB_X1, -TUB_W)], 'z', .25, 2.0, TRIM)
boolean(body, tub)
for s in (1, -1):
    for wx, R in ((WF, RF), (WR, RR)):
        c = prim('cylinder', 'arch', SATIN, loc=(wx, s * W * 1.02, R - .005), rot=(math.pi/2, 0, 0), vertices=64, radius=R + .05, depth=.64)
        boolean(body, c)
    intake = prism('intake', [(-0.66, .40), (-1.00, .43), (-1.02, .72), (-0.64, .80)], 'y',
                   s * W * .80, s * W * 1.4, MESH)
    boolean(body, intake)
# front intake, rear lamp slot, exhaust ports
boolean(body, prism('fintake', [(2.0, -.56), (2.0, .56), (2.5, .60), (2.5, -.60)], 'z', .17, .31, MESH))
for pts_, ax_, a0_, a1_ in LAMP_CUTS:
    boolean(body, prism('lslot', pts_, ax_, a0_, a1_, LAMP_HOUSING))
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
boolean(body, prism('diffuser', [(-1.95, -DW), (-1.95, DW), (-2.5, DW + .02), (-2.5, -DW - .02)], 'z', 0, DZ, CARBON))
DIFF_RX = surface_x(0, DZ + .01)
if RFACE != 'plain':  # lower rear face in a contrasting finish, split along a clean line
    VAL = [(-2.02, -1.3), (-2.02, 1.3), (-2.6, 1.3), (-2.6, -1.3)]
    valance = copy(body, 'ZX_rear_valance')
    boolean(valance, prism('vcut', VAL, 'z', .25, .63), 'INTERSECT')
    for i_ in range(len(valance.data.materials)):
        if valance.data.materials[i_] == PAINT: valance.data.materials[i_] = SATIN if RFACE == 'black' else CARBON
    boolean(body, prism('vcut', VAL, 'z', .25, .63))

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
gh = greenhouse('ZX_greenhouse', [PAINT, ALCANTARA])
so = gh.modifiers.new('solid', 'SOLIDIFY'); so.thickness = .022; so.offset = -1; so.material_offset = 1; so.use_rim = True
bake(gh)
glass = greenhouse('ZX_glass', [GLASS], shrink=.009)
so = glass.modifiers.new('solid', 'SOLIDIFY'); so.thickness = .005; so.offset = -1
bake(glass)

SIDE_WIN = [(0.94, .80), (0.55, 1.0), (0.12, 1.14), (-0.32, 1.16), (-0.57, 1.07), (-0.64, .885)]
for s in (1, -1):
    boolean(gh, prism('swin', SIDE_WIN, 'y', s * W * .735, s * W * 1.4))
boolean(gh, prism('wind', [(1.24, -.70*W), (1.24, .70*W), (0.20, .755*W), (0.20, -.755*W)], 'z', .5, 1.6))
boolean(gh, prism('rwin', [(-1.02, -.44*W), (-1.02, .44*W), (-1.86, .33*W), (-1.86, -.33*W)], 'z', .7, 1.6))
# two-tone (user 2026-12-13): gloss-black roof, A-pillars and window frames; rear buttresses stay body colour
gh.data.materials.append(BLACK)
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
    mglass = prim('plane', 'mglass', CHROME, loc=(0.695, s * (W*1.07), .845), rot=(0, -math.pi/2, 0), scale=(.04, .075, 1))
    door = join(f'ZX_door_{tag}', parts + [trim, arm, stalk, mirror, mglass])
    smooth(door)
    set_origin(door, (DOOR_PIVOT[0], s * W * .97, DOOR_PIVOT[2]))
    door.rotation_mode = 'YXZ'
    doors[tag] = door

# ------------------------------------------------------------------ exterior details
details = []
for s in (1, -1):
    details.append(prim('plane', f'ZX_intake_mesh_{s}', MESH, loc=(-.84, s * W * .82, .58), rot=(math.pi/2, 0, 0), scale=(.2, .2, 1)))
details.append(prim('plane', 'ZX_front_mesh', MESH, loc=(2.08, 0, .24), rot=(0, math.pi/2, 0), scale=(.08, .58, 1)))
details.append(prim('cube', 'ZX_splitter', CARBON, loc=(2.06, 0, .125), scale=(.16, .70, .01), bevel=.008))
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
        boolean(frame, prism('hole', trap_pts(cy, cz, w - .034, h - .034), 'x', -2.4, -2.0))
        # trim the tip parallel to the leaning tail so it stands ~2 cm proud along its whole height
        zt, zb, xt, xb = PORT_LEAN[k]
        k_ = (xb - xt) / (zb - zt)
        lean = [(xt + k_ * .1, zt + .1), (xb - k_ * .1, zb - .1), (-3.0, zb - .1), (-3.0, zt + .1)]
        boolean(frame, prism('lean', lean, 'y', cy - .3, cy + .3))
        details.append(frame)
        details.append(prism(f'ZX_exhaust_in_{k}', trap_pts(cy, cz, w - .034, h - .034), 'x', -2.19 + EDX, -2.15 + EDX, GAP))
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
    prof = [(rim_r - .005, -hw + .02), (R - .05, -hw), (R - .012, -hw + .025), (R, -hw + .06),
            (R, hw - .06), (R - .012, hw - .025), (R - .05, hw), (rim_r - .005, hw - .02)]
    vs = [bm.verts.new((r, y, 0)) for r, y in prof]
    es = [bm.edges.new((vs[i], vs[i+1])) for i in range(len(vs) - 1)]
    bmesh.ops.spin(bm, geom=vs + es, cent=(0, 0, 0), axis=(0, 1, 0), angle=2 * math.pi, steps=72, use_merge=True)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    tire = smooth(bm_to_obj(name + '_tire', bm, [TIRE]))
    parts = [tire]
    face_y = hw - .035
    barrel = prim('cylinder', 'barrel', RIM, rot=(math.pi/2, 0, 0), vertices=64, radius=rim_r, depth=width - .04, end_fill_type='NOTHING')
    lip = prim('torus', 'lip', LIP, loc=(0, face_y + .012, 0), rot=(math.pi/2, 0, 0), major_radius=rim_r - .004, minor_radius=.008)
    hub = prim('cylinder', 'hub', RIM, loc=(0, face_y - .05, 0), rot=(math.pi/2, 0, 0), vertices=32, radius=.075, depth=.05, bevel=.01)
    cap = prim('cylinder', 'cap', BLACK, loc=(0, face_y - .02, 0), rot=(math.pi/2, 0, 0), vertices=24, radius=.035, depth=.01)
    parts += [barrel, lip, hub, cap]
    N = 14; L = rim_r - .07; tilt = math.atan2(.035, L)
    for k in range(N):
        a = k * 2 * math.pi / N
        r_mid = (rim_r + .07) / 2
        sp = prim('cube', 'spoke', RIM, scale=(L / 2, .011, .0085), bevel=.004)
        M = Matrix.Rotation(-a, 4, 'Y') @ Matrix.Rotation(tilt, 4, 'Z')
        sp.rotation_euler = M.to_euler()
        sp.location = (math.cos(a) * r_mid, face_y - .03, math.sin(a) * r_mid)
        parts.append(sp)
    disc = prim('cylinder', 'disc', DISC, loc=(0, -.02, 0), rot=(math.pi/2, 0, 0), vertices=48, radius=rim_r - .04, depth=.03)
    parts.append(disc)
    w = join(name, parts)
    cal = prim('cube', name + '_caliper', CALIPER, loc=(0, .01, 0), scale=(.05, .035, .11), bevel=.015)
    cal.location = (math.cos(2.3) * (rim_r - .07), .02, math.sin(2.3) * (rim_r - .07))
    cal.rotation_euler = (0, -2.3 + math.pi / 2, 0)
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
def interior():
    obs = []
    obs.append(prim('cube', 'ZX_carpet', CARPET, loc=((TUB_X0 + TUB_X1) / 2, 0, .262), scale=((TUB_X0 - TUB_X1) / 2 - .01, TUB_W - .01, .01)))
    obs.append(prim('cube', 'ZX_tunnel', LEATHER, loc=(.25, 0, .37), scale=(.72, .12, .11), bevel=.04))
    obs.append(prim('cube', 'ZX_console', CARBON, loc=(.40, 0, .49), scale=(.42, .10, .012), bevel=.006))
    obs.append(prim('cube', 'ZX_gear_bridge', METAL_TRIM, loc=(.55, 0, .515), scale=(.08, .06, .015), bevel=.008))
    # dashboard: lofted across y
    prof = [(1.06, .62), (1.0, .765), (.90, .80), (.72, .81), (.645, .795), (.618, .74), (.625, .62), (.70, .545), (.86, .50)]
    obs.append(loft_y('ZX_dashboard', [(y, prof) for y in (-TUB_W + .01, -TUB_W + .03, -.3, 0, .3, TUB_W - .03, TUB_W - .01)], [LEATHER], sub=1))
    obs.append(prim('cube', 'ZX_dash_trim', METAL_TRIM, loc=(.63, 0, .66), scale=(.006, TUB_W - .03, .006)))
    for s in (1, -1):  # vents
        obs.append(prim('cube', f'ZX_vent_{s}', SATIN, loc=(.617, s * .64, .70), scale=(.006, .11, .014), bevel=.004))
    obs.append(prim('cube', 'ZX_vent_c', SATIN, loc=(.617, 0, .70), scale=(.006, .16, .014), bevel=.004))
    # driver binnacle + cluster screen (driver on the left, +y)
    obs.append(prim('cube', 'ZX_binnacle', ALCANTARA, loc=(.69, .40, .862), scale=(.10, .19, .012), bevel=.01))
    return obs
inter = interior()

def seat(s):
    y = s * .40; x = -.20
    obs = [prim('cube', 'cushion', LEATHER, loc=(x + .02, y, .33), scale=(.25, .22, .05), bevel=.04, seg=4),
           prim('cube', 'back', LEATHER, loc=(x - .28, y, .62), rot=(0, -.32, 0), scale=(.05, .22, .32), bevel=.04, seg=4),
           prim('cube', 'head', LEATHER, loc=(x - .37, y, .99), rot=(0, -.32, 0), scale=(.045, .14, .09), bevel=.035, seg=4)]
    for d in (-1, 1):
        obs.append(prim('cube', 'bols', ALCANTARA, loc=(x + .02, y + d * .21, .37), rot=(d * .25, 0, 0), scale=(.25, .04, .06), bevel=.03, seg=4))
        obs.append(prim('cube', 'bolb', ALCANTARA, loc=(x - .25, y + d * .21, .64), rot=(d * .3, -.32, 0), scale=(.06, .04, .28), bevel=.03, seg=4))
    obs.append(prim('cube', 'stitch', METAL_TRIM, loc=(x - .225, y, .62), rot=(0, -.32, 0), scale=(.002, .02, .30)))
    return join(f'ZX_seat_{"L" if s > 0 else "R"}', obs)
seats = [seat(1), seat(-1)]

# steering wheel (driver +y), its own object pivoting on the column
def steering():
    rim = prim('torus', 'swrim', ALCANTARA, major_radius=.175, minor_radius=.019, major_segments=64, minor_segments=16)
    rim.scale = (1, 1, 1)
    flat = prim('cube', 'swflat', CARBON, loc=(0, 0, -.165), scale=(.07, .02, .012), bevel=.008)
    hubm = prim('cylinder', 'swhub', SATIN, vertices=32, radius=.06, depth=.05, bevel=.015)
    sp = [prim('cube', 'swsp', METAL_TRIM, loc=(math.cos(a) * .11, math.sin(a) * .11, 0), rot=(0, 0, a), scale=(.06, .015, .008), bevel=.005)
          for a in (0, math.pi, -math.pi / 2)]
    paddles = [prim('cube', 'pad', METAL_TRIM, loc=(.02, d * .14, -.03), scale=(.006, .05, .03), bevel=.003) for d in (-1, 1)]
    sw = join('ZX_steering_wheel', [rim, flat, hubm] + sp + paddles)
    sw.data.transform(Matrix.Rotation(math.pi / 2, 4, 'Z'))       # hub plane x-y -> face the driver
    sw.data.transform(Matrix.Rotation(-math.pi / 2 + .38, 4, 'Y'))  # tilt the column up
    sw.location = (.50, .40, .73)
    col_ = prim('cylinder', 'ZX_column', SATIN, loc=(.62, .40, .69), rot=(0, math.pi / 2 + .38, 0), vertices=24, radius=.035, depth=.25)
    return [sw, col_]
steer = steering()

# ------------------------------------------------------------------ screens (information only)
def screen_tex(path, kind):
    from PIL import Image, ImageDraw, ImageFont
    font = '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc'
    if kind == 'centre':
        im = Image.new('RGB', (900, 560), (24, 27, 29)); d = ImageDraw.Draw(im)
        for i in range(0, 900, 60): d.line([(i, 0), (i - 200, 560)], fill=(36, 41, 43), width=2)
        d.line([(120, 520), (330, 330), (520, 300), (780, 60)], fill=(156, 175, 155), width=14)
        d.ellipse([505, 285, 535, 315], fill=(230, 226, 214))
        d.rectangle([0, 0, 900, 70], fill=(33, 37, 40))
        d.text((24, 14), '燕巢校區 · 師大路', font=ImageFont.truetype(font, 34), fill=(230, 226, 214))
        d.text((690, 14), '21:04  24°C', font=ImageFont.truetype(font, 34), fill=(200, 196, 188))
        d.rectangle([0, 470, 900, 560], fill=(33, 37, 40))
        d.text((24, 488), '續航 412 km   胎壓 2.4 / 2.4 / 2.6 / 2.6   油溫 92°C', font=ImageFont.truetype(font, 30), fill=(200, 196, 188))
    else:
        im = Image.new('RGB', (900, 300), (16, 18, 20)); d = ImageDraw.Draw(im)
        d.arc([40, 20, 400, 380], 200, 340, fill=(70, 74, 76), width=18)
        d.arc([40, 20, 400, 380], 200, 280, fill=(176, 116, 71), width=18)
        d.text((150, 130), '4800', font=ImageFont.truetype(font, 56), fill=(230, 226, 214))
        d.text((160, 200), 'rpm', font=ImageFont.truetype(font, 28), fill=(150, 146, 140))
        d.text((520, 70), '3', font=ImageFont.truetype(font, 140), fill=(230, 226, 214))
        d.text((640, 100), '88', font=ImageFont.truetype(font, 90), fill=(230, 226, 214))
        d.text((650, 200), 'km/h', font=ImageFont.truetype(font, 28), fill=(150, 146, 140))
    im.save(path)
    m = bpy.data.materials.new('ZX_screen_' + kind); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(path)
    nt.links.new(t.outputs['Color'], b.inputs['Base Color']); nt.links.new(t.outputs['Color'], b.inputs['Emission Color'])
    b.inputs['Emission Strength'].default_value = 1.6; b.inputs['Roughness'].default_value = .15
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
centre = quad('ZX_centre_screen', (.67, 0, .86), (0, -.12, 0), tilt(.32) * .075, screen_tex(f'{OUT}/tex-centre.png', 'centre'))
cluster = quad('ZX_cluster', (.612, .40, .808), (0, -.15, 0), tilt(.28) * .048, screen_tex(f'{OUT}/tex-cluster.png', 'cluster'))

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

# glTF export first (doors closed)
if 'glb' in SHOTS:
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/ZX.glb', export_apply=True, export_yup=True)
floor = studio()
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
    if shot == 'open': open_doors(80); shoot('zx-04-doors-open', (5.0, -4.6, 2.1), (0, 0, .8), 36)
    if shot == 'interior':
        open_doors(0); scene.view_settings.exposure = 1.3
        bpy.ops.object.light_add(type='AREA', location=(0.1, 0.2, 1.02)); L = bpy.context.object; L.data.size = .6; L.data.energy = 35
        bpy.ops.object.light_add(type='SUN', rotation=(math.radians(60), 0, math.radians(-90))); bpy.context.object.data.energy = 2.5
        shoot('zx-05-interior', (-.36, .40, 1.02), (1.6, .30, .78), 20)
    if shot == 'cabin': scene.view_settings.exposure = 0; open_doors(80); shoot('zx-06-cabin', (.3, -2.6, 1.45), (0, .1, .55), 26)

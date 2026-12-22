# Shared Blender (bpy) helpers for the game's car models: lofts, booleans, inlays, shut lines, studio previews.
# Axes: +x forward, +y left, +z up; metres; ground z = 0.  Used by vehicles/*/blender/*.py.
import bpy, bmesh, math
from mathutils import Vector, Matrix

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene; col = scene.collection

def srgb(h): return tuple((int(h[i:i+2], 16) / 255) ** 2.2 for i in (0, 2, 4))
def material(name, hexc, rough=.4, metal=0., coat=0., emit=None, estr=0., alpha=1.):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*srgb(hexc), 1)
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .05
    if alpha < 1: b.inputs['Alpha'].default_value = alpha
    if emit:
        b.inputs['Emission Color'].default_value = (*srgb(emit), 1); b.inputs['Emission Strength'].default_value = estr
    return m
DARK = material('dark', '0b0c0e', .75)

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
def area_outside(ob, lo, hi):
    M = ob.matrix_world
    return sum(f.area for f in ob.data.polygons if not all(lo[i] <= (M @ f.center)[i] <= hi[i] for i in range(3)))
def boolean(ob, cutter, op='DIFFERENCE', check=True):
    """Boolean with a check: the solver now and then drops a whole surface, so anything lost outside the
    cutter's own box counts as a failure and the cut is retried with the cutter moved by a fraction of a millimetre."""
    bake(ob); keep = ob.data.copy(); pts = [cutter.matrix_world @ v.co for v in cutter.data.vertices]
    lo = [min(p[i] for p in pts) for i in range(3)]; hi = [max(p[i] for p in pts) for i in range(3)]
    before = area_outside(ob, lo, hi); home = cutter.data.copy(); mid = sum(pts, Vector()) / len(pts)
    for k in range(10):
        if k:
            ob.data = keep.copy(); cutter.data = home.copy()
            for v in cutter.data.vertices: v.co = mid + (v.co - mid) * (1 + .0007 * k) + Vector((.00031, -.00023, .00037)) * k
        m = ob.modifiers.new('b', 'BOOLEAN'); m.operation = op; m.object = cutter; m.material_mode = 'TRANSFER'
        m.solver = 'EXACT' if k < 7 else 'MANIFOLD'
        bake(ob)
        if not check or op != 'DIFFERENCE' or area_outside(ob, lo, hi) > before * .93 - .004: break
    else: raise SystemExit(f'boolean failed on {ob.name}')
    if k: print('RETRY', ob.name, k)
    bpy.data.objects.remove(cutter); return ob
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

def inlay(src, pts, axis, a0, a1, m, name, sink=(0, 0, 0)):
    """The part of src inside a prism, as its own piece in material m."""
    p = boolean(dup(src, name), prism(pts, axis, a0, a1, m), 'INTERSECT')
    p.data.materials.clear(); p.data.materials.append(m)
    for f in p.data.polygons: f.material_index = 0
    p.location = sink; return shade(p, 30)
def grow(pts, d):
    c = Vector((sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)))
    return [tuple(Vector(p) + (Vector(p) - c).normalized() * d) for p in pts]
def groove(ob, path, axis, a0, a1, w=.007):
    """Cut a thin shut line along a projected path."""
    for p, q in zip(path, path[1:]):
        d = (Vector(q) - Vector(p)).normalized(); n = Vector((-d.y, d.x)) * w / 2; e = d * w * .4; p, q = Vector(p) - e, Vector(q) + e
        boolean(ob, prism([tuple(p + n), tuple(q + n), tuple(q - n), tuple(p - n)], axis, a0, a1))
def far_copy(ratio=.2, name='far'):
    """One joined, decimated copy of the whole car for distances where the detail cannot be seen."""
    obs = [dup(o, 'f') for o in list(scene.objects) if o.type == 'MESH']
    ob = join(name, obs); bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True)
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = ratio; bake(ob); ob.hide_render = True; return ob
def tri_count(): return sum(len(p.vertices) - 2 for o in scene.objects if o.type == 'MESH' for p in o.data.polygons)
def export(path): bpy.ops.export_scene.gltf(filepath=path, export_apply=True, export_yup=True, export_texcoords=False)

# ---------------------------------------------------------------- studio previews
def studio(out, shots, samples):
    w = bpy.data.worlds.new('w'); scene.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (.62, .63, .64, 1); w.node_tree.nodes['Background'].inputs['Strength'].default_value = .35
    bpy.ops.mesh.primitive_plane_add(size=80); bpy.context.object.data.materials.append(material('studio', '8e8a84', .42))
    def area(loc, sx, sy, e):
        bpy.ops.object.light_add(type='AREA', location=loc); L = bpy.context.object; L.data.shape = 'RECTANGLE'; L.data.size = sx; L.data.size_y = sy; L.data.energy = e
        L.rotation_euler = (Vector((0, 0, .5)) - L.location).to_track_quat('-Z', 'Y').to_euler()
    area((0, 0, 6), 7, 3.5, 1300); area((6, -6, 3.2), 3, 3, 1500); area((-5, 6, 2.5), 5, 5, 250); area((-7, -3, 2.2), 3, 3, 700)
    scene.render.engine = 'CYCLES'; scene.cycles.samples = samples; scene.cycles.use_denoising = True
    scene.view_settings.view_transform = 'Standard'; scene.view_settings.exposure = -.75
    CAMS = {'front': ((5.4, -4.3, 1.35), (.15, 0, .5), 44), 'side': ((0, -9.2, .8), (0, 0, .58), 55), 'rear': ((-5.2, -4.2, 1.6), (-.2, 0, .55), 44), 'top': ((-3.9, -1.9, 2.9), (-.9, 0, .8), 50), 'low': ((5.6, -1.3, .75), (0, -.1, .5), 50)}
    RES = (1600, 800) if samples > 40 else (1000, 500)
    for n in shots:
        if n not in CAMS: continue
        loc, tgt, lens = CAMS[n]; bpy.ops.object.camera_add(location=loc); c = bpy.context.object; c.data.lens = lens
        c.rotation_euler = (Vector(tgt) - c.location).to_track_quat('-Z', 'Y').to_euler(); scene.camera = c
        scene.render.resolution_x, scene.render.resolution_y = RES; scene.render.filepath = f'{out}/{n}.png'; bpy.ops.render.render(write_still=True)

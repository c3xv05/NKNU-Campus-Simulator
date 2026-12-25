# Shape helpers of the RMP4 (cabin skins, seams, turned parts) and the export of its cabin file.
from carkit import *

def bounds(ob):
    v = [ob.matrix_world @ q.co for q in ob.data.vertices]; return [(min(p[i] for p in v), max(p[i] for p in v)) for i in range(3)] if v else None
def boolean(ob, cutter, op='DIFFERENCE', check=True):
    """Boolean that never returns a dropped or foreign surface: the result must exist, stay inside the part (and
    inside the cutter for an intersection) and, for a cut, keep what lies outside the cutter; else the cutter is moved a little."""
    bake(ob); bpy.context.view_layer.update(); keep = ob.data.copy(); home = cutter.data.copy(); A, B = bounds(ob), bounds(cutter); eps = .004
    lo, hi = [b[0] for b in B], [b[1] for b in B]; outside = area_outside(ob, lo, hi); area = lambda: sum(f.area for f in ob.data.polygons); total = area(); mid = Vector([(a + b) / 2 for a, b in B]); why = ''
    for k in range(24):
        if k:
            ob.data = keep.copy(); cutter.data = home.copy(); f = (k + 1) // 2 * (1 if k % 2 else -1)
            for v in cutter.data.vertices: v.co = mid + (v.co - mid) * (1 + .0002 * f) + Vector((.00013, -.00017, .00011)) * f
        m = ob.modifiers.new('b', 'BOOLEAN'); m.operation = op; m.object = cutter; m.material_mode = 'TRANSFER'; m.solver = 'EXACT' if k % 3 != 1 else 'MANIFOLD'
        bake(ob); R = bounds(ob)
        if not R or not ob.data.polygons: why = 'empty'; continue
        box = [(max(a[0], b[0]), min(a[1], b[1])) for a, b in zip(A, B)] if op == 'INTERSECT' else A
        if any(r[0] < b[0] - eps or r[1] > b[1] + eps for r, b in zip(R, box)): why = 'outside'; continue
        if check and op == 'DIFFERENCE' and area_outside(ob, lo, hi) < outside * .96 - .002: why = 'lost'; continue
        if op == 'DIFFERENCE' and area() < total * .05: why = 'gone'; continue
        break
    else: raise SystemExit(f'boolean failed on {ob.name}: {why}')
    if k: print('RETRY', ob.name, k, why)
    bpy.data.objects.remove(cutter); return ob
def inlay(src, pts, axis, a0, a1, m, name, sink=(0, 0, 0)):
    """The part of src inside a prism, as its own piece in material m."""
    p = boolean(dup(src, name), prism(pts, axis, a0, a1, m), 'INTERSECT'); p.data.materials.clear(); p.data.materials.append(m)
    for f in p.data.polygons: f.material_index = 0
    p.location = sink; return shade(p, 30)
def groove(ob, path, axis, a0, a1, w=.007):
    """Cut a thin shut line along a projected path."""
    for p, q in zip(path, path[1:]):
        d = (Vector(q) - Vector(p)).normalized(); n = Vector((-d.y, d.x)) * w / 2; e = d * w * .4; p, q = Vector(p) - e, Vector(q) + e
        boolean(ob, prism([tuple(p + n), tuple(q + n), tuple(q - n), tuple(p - n)], axis, a0, a1))

def skin(name, rings, mats, rowmat={}, crease={}, sub=2, closed=True, capcrease=.0, caps=True, cols={}):
    """Subdivided surface through rings of points.  Segment i runs from point i to i+1: rowmat gives its material
    index, crease the sharpness of the edge line along point i, cols the sharpness of whole rings."""
    bm = bmesh.new(); R = [[bm.verts.new(p) for p in r] for r in rings]; n = len(R[0]); cl = bm.edges.layers.float.new('crease_edge')
    for a, b in zip(R, R[1:]):
        for i in range(n if closed else n - 1): f = bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i])); f.material_index = rowmat.get(i, 0)
        for i, c in crease.items(): bm.edges.get((a[i], b[i]))[cl] = c
    if closed and caps:
        for r in (R[0], R[-1]):
            f = bm.faces.new(r)
            for e in f.edges: e[cl] = capcrease
    for k, c in cols.items():
        for i in range(n if closed else n - 1): bm.edges.get((R[k][i], R[k][(i + 1) % n]))[cl] = c
    if closed: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = to_obj(name, bm, mats)
    if sub: s = ob.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = sub
    return shade(bake(ob), 50)
def sym(half): return half + [(x, -y, z) for x, y, z in half[-2:0:-1]]
def smooth_path(pts, k=6, closed=False):
    P = [Vector(p) for p in pts]; n = len(P); out = []
    g = (lambda i: P[i % n]) if closed else (lambda i: P[max(0, min(n - 1, i))])
    for i in range(n if closed else n - 1):
        a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
        for j in range(k): t = j / k; out.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out if closed else out + [P[-1]]
def tube(name, pts, r, m, n=6, closed=False, flat=1.):
    """Round bar along points; flat < 1 squashes it."""
    P = [Vector(p) for p in pts]; k = len(P); bm = bmesh.new(); rings = []; up = None
    for i, p in enumerate(P):
        d = (P[(i + 1) % k] - P[i - 1]) if closed or 0 < i < k - 1 else (P[1] - P[0] if i == 0 else P[-1] - P[-2]); d.normalize()
        if up is None: up = Vector((0, 0, 1)) if abs(d.z) < .9 else Vector((1, 0, 0))
        s = d.cross(up).normalized(); up = s.cross(d).normalized()
        rings.append([bm.verts.new(p + s * r * math.cos(a * 2 * math.pi / n) + up * r * flat * math.sin(a * 2 * math.pi / n)) for a in range(n)])
    for a, b in list(zip(rings, rings[1:])) + ([(rings[-1], rings[0])] if closed else []):
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    if not closed: bm.faces.new(rings[0]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return shade(to_obj(name, bm, [m]), 60)
def frame(axis):
    w = Vector(axis).normalized(); u = w.orthogonal().normalized() if abs(w.x) + abs(w.y) < .01 else Vector((0, 0, 1)).cross(w).normalized(); return u, w.cross(u), w
def lathe(c, axis, prof, m, n=24, name='turn', flutes=0, depth=0.):
    """Turned part: prof = [(radius, height along axis)]; flutes give a knurled edge."""
    u, v, w = frame(axis); c = Vector(c); bm = bmesh.new(); N = flutes * 2 if flutes else n
    R = []
    for r, h in prof:
        if r < 1e-5: R.append([bm.verts.new(c + w * h)] * N); continue
        R.append([bm.verts.new(c + w * h + (u * math.cos(2 * math.pi * i / N) + v * math.sin(2 * math.pi * i / N)) * (r - (depth if flutes and i % 2 else 0))) for i in range(N)])
    for a, b in zip(R, R[1:]):
        for i in range(N):
            q = [a[i], a[(i + 1) % N], b[(i + 1) % N], b[i]]; q = list(dict.fromkeys(q))
            if len(q) > 2: bm.faces.new(q)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return shade(to_obj(name, bm, [m]), 28 if flutes else 40)
def seams(ob, r, m, lift=0., pairs=None, stitch=None, gap=.011, name='seam'):
    """Piping along every line where two materials of `ob` meet, and a row of stitches beside it."""
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.normal_update(); nxt = {}
    for e in bm.edges:
        if len(e.link_faces) == 2:
            a, b = (f.material_index for f in e.link_faces)
            if a != b and (pairs is None or tuple(sorted((a, b))) in pairs):
                for p, q in ((e.verts[0], e.verts[1]), (e.verts[1], e.verts[0])): nxt.setdefault(p.index, []).append(q.index)
    bm.verts.ensure_lookup_table(); co = {i: bm.verts[i].co + bm.verts[i].normal * lift for i in nxt}; no = {i: bm.verts[i].normal.copy() for i in nxt}
    out, seen = [], set()
    for start in sorted(nxt, key=lambda i: len(nxt[i]) != 1):
        if start in seen: continue
        chain = [start]; seen.add(start)
        while True:
            c = [i for i in nxt[chain[-1]] if i not in seen]
            if not c: break
            chain.append(c[0]); seen.add(c[0])
        if len(chain) < 4: continue
        cl = chain[0] in nxt[chain[-1]]; pts = [co[i] for i in chain]; thin = pts[:1]       # points on a nearly straight run are left out
        for a, b in zip(pts[1:], pts[2:] + pts[:1]):
            if (a - thin[-1]).length > .06 or (a - thin[-1]).angle(b - a, 0) > .07: thin.append(a)
        out.append(tube(name, thin, r, m, 5 if r > .002 else 4, cl))
        if stitch: out += stitches(pts, [no[i] for i in chain], stitch, gap)
    bm.free(); return out
def stitches(pts, nos, m, gap, pitch=.011, length=.0062, sides=(1,)):
    bm = bmesh.new(); carry = 0.
    for k in range(len(pts) - 1):
        a, b = Vector(pts[k]), Vector(pts[k + 1]); L = (b - a).length
        if L < 1e-6: continue
        d = (b - a) / L; n = (Vector(nos[k]) + Vector(nos[k + 1])).normalized(); s = d.cross(n).normalized(); t = carry
        while t + length < L:
            for e in sides:
                c = a + d * t + s * gap * e + n * .0006; q = [bm.verts.new(c + s * i * .0008 + d * j) for i, j in ((-1, 0), (1, 0), (1, length), (-1, length))]; bm.faces.new(q)
            t += pitch
        carry = t - L if t > L else 0.
    return [to_obj('stitch', bm, [m])] if len(bm.faces) else []
def rbox(c, size, m, r=.004, rot=None, name='box', seg=2):
    x, y, z = (v / 2 for v in size); o = plate([(-x, -z), (x, -z), (x, z), (-x, z)], 'y', -y, y, m, r, name) if seg == 2 else bevel(prism([(-x, -z), (x, -z), (x, z), (-x, z)], 'y', -y, y, m, name), r, seg)
    if rot: o.data.transform(rot.to_4x4() if hasattr(rot, 'to_4x4') else rot)
    o.data.transform(Matrix.Translation(Vector(c))); return o
def facing(c, normal, up=(0, 0, 1)):
    """Matrix whose local x, y, z are right, up and outward for a panel at c looking along `normal`."""
    z = Vector(normal).normalized(); x = Vector(up).cross(z).normalized(); y = z.cross(x); return Matrix.Translation(Vector(c)) @ Matrix((x, y, z)).transposed().to_4x4()
def screen(name, M, w, h, m):
    bm = bmesh.new(); uv = bm.loops.layers.uv.new('UVMap'); f = bm.faces.new([bm.verts.new(M @ Vector((x * w / 2, y * h / 2, 0))) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    for l, t in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): l[uv].uv = t
    return to_obj(name, bm, [m])
def slab(M, w, h, d, r, m, name='slab', bw=.0015):
    """Rounded rectangle plate standing on the panel M, d deep behind it."""
    q = [(sx * (w / 2 - r) + r * math.cos(a), sy * (h / 2 - r) + r * math.sin(a)) for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)) for a in (math.radians(a0 + k * 22.5) for k in range(5))]
    o = plate(q, 'z', -d, 0, m, bw, name) if bw else prism(q, 'z', -d, 0, m, name); o.data.transform(M); return o

# ---------------------------------------------------------------- bake and export
KEEP = ('screen_', 'steering_wheel', 'paddles', 'ambient', 'rain_glass')
def ao_bake(obs, blockers):
    """Ambient occlusion in the vertex colours: seats, footwells and seams get their depth without any runtime light."""
    scene.render.engine = 'CYCLES'; scene.cycles.samples = 24; scene.cycles.device = 'CPU'
    w = bpy.data.worlds.new('ao'); scene.world = w; w.light_settings.distance = .45
    hidden = [o for o in scene.objects if o.type == 'MESH' and o not in obs and o not in blockers]
    for o in hidden: o.hide_render = True
    bpy.ops.object.select_all(action='DESELECT'); todo = [o for o in obs if not o.name.startswith('screen_')]
    for o in todo:
        a = o.data.color_attributes.new('Color', 'BYTE_COLOR', 'POINT'); o.data.color_attributes.active_color = a; o.data.color_attributes.render_color_index = 0; o.select_set(True)
    bpy.context.view_layer.objects.active = todo[0]; bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    for o in hidden: o.hide_render = False
    for o in todo:
        for d in o.data.color_attributes[0].data: v = .30 + .70 * min(1., d.color_srgb[0] * 1.15); d.color = (v, v, v, 1)
def export_cabin(path, cabin, body, caps, glass, P):
    """The driver's view: the cabin, thin glass, and the outside of the car that can be seen over the dashboard and in the mirrors."""
    out = dup(body, 'outside'); bm = bmesh.new(); bm.from_mesh(out.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z < .70 or f.normal.z < -.3], context='FACES'); bm.to_mesh(out.data); bm.free()
    gl = join('cabin_glass', [dup(g, 'cg') for g in glass]); caps = [dup(o, 'cap') for o in caps]; groups = {}
    for o in cabin + caps + [out]:
        for k in KEEP:
            if o.name.startswith(k): groups.setdefault(o.name.split('.')[0] if k == 'screen_' else k, []).append(o); break
        else: groups.setdefault('cabin', []).append(o)
    made = []; stats = {}
    for o in cabin: stats[o.name.split('.')[0]] = stats.get(o.name.split('.')[0], 0) + sum(len(p.vertices) - 2 for p in o.data.polygons)
    print('CABIN PARTS', sorted(stats.items(), key=lambda e: -e[1])[:22])
    bpy.ops.object.select_all(action='DESELECT')
    for name, obs in groups.items():
        c = [dup(o, 'c') for o in obs]
        for a, b in zip(obs, c): b.matrix_world = a.matrix_world
        made.append(join('RC_' + name, c))
    gl.name = 'RC_glass'; made.append(gl); bpy.ops.object.select_all(action='DESELECT')
    for o in made: o.select_set(True)
    print('CABIN TRIS', sum(len(p.vertices) - 2 for o in made for p in o.data.polygons), {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in made})
    bpy.ops.export_scene.gltf(filepath=path, export_apply=True, export_yup=True, use_selection=True, export_vertex_color='ACTIVE', export_all_vertex_colors=True)
    for o in made: bpy.data.objects.remove(o)
def simplify_cabin(cabin, ratio):
    """What is seen of the cabin through the tinted glass: small parts dropped, the rest thinned out."""
    out = []
    for o in cabin:
        o.data.transform(o.matrix_world); o.matrix_world = Matrix()
        d = max(max(v.co[i] for v in o.data.vertices) - min(v.co[i] for v in o.data.vertices) for i in range(3))
        if o.name.startswith(('stitch', 'seam', 'tiny', 'rain_glass')) or d < .03: bpy.data.objects.remove(o); continue
        n = sum(len(p.vertices) - 2 for p in o.data.polygons)
        if n > 60: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = ratio; bake(o)
        out.append(o)
    print('INSIDE TRIS', sum(len(p.vertices) - 2 for o in out for p in o.data.polygons)); return out

"""Builds Kip, the runner, in Blender: models him, paints and bakes his texture, rigs him, animates him, exports a GLB.
Run:  python kip.py [--size 2048] [--preview DIR] [--blend kip.blend] --out ../assets/kip.json      (needs: pip install bpy==4.5.* pillow)
1 unit = 100 px of the reference sheet while modelling; he faces -Y, his left is +X. The export is scaled to 1.75 m."""
import bpy, bmesh, sys, math, argparse, os
import numpy as np
from mathutils import Vector, Matrix, Quaternion, Euler
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kip_paint, kip_anim

ap = argparse.ArgumentParser(); ap.add_argument('--size', type=int, default=2048); ap.add_argument('--preview'); ap.add_argument('--blend'); ap.add_argument('--shots', default=''); ap.add_argument('--out')
args = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else None)
bpy.ops.wm.read_factory_settings(use_empty=True)
C = bpy.context; D = bpy.data
PID = {}; parts = []

# ---------------------------------------------------------------- mesh helpers
def mesh(name, v, f, bones, scale=1.0, uv=None):
    me = D.meshes.new(name); me.from_pydata([tuple(p) for p in v], [], [tuple(q) for q in f]); me.update()
    ob = D.objects.new(name, me); C.collection.objects.link(ob); parts.append(ob)
    PID.setdefault(name.split('.')[0], len(PID) + 1)
    ob['bones'] = ','.join(bones); ob['uvscale'] = scale
    if uv is not None: stamp(ob, uv)
    return ob
def stamp(ob, uv=None):
    me = ob.data; a = me.attributes.get('par') or me.attributes.new('par', 'FLOAT_COLOR', 'POINT')
    d = np.zeros((len(me.vertices), 4), 'f'); d[:, 0] = PID[ob.name.split('.')[0]] / 64; d[:, 3] = 1
    if uv is not None: d[:, 1:3] = uv
    a.data.foreach_set('color', d.ravel())
def spline(a, n):  # Catmull-Rom through the rows of a
    a = np.array(a, float); m = len(a); out = []
    for t in np.linspace(0, m - 1, n):
        i = min(int(t), m - 2); f = t - i; p0, p1, p2, p3 = a[max(i - 1, 0)], a[i], a[i + 1], a[min(i + 2, m - 1)]
        out.append(.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f ** 3))
    return np.array(out)
def loft(name, rings, bones, n=20, seg=24, pw=2.0, gap=None, scale=1.0, caps=True, fn=None):
    """Rings of (x, y, z, half-width, half-depth) stacked upwards. gap(t) leaves an opening at the front, as a half angle."""
    r = spline(rings, n); v = []; uv = []; f = []; op = gap is not None; cols = seg + 1 if op else seg
    for i, (x, y, z, a, b) in enumerate(r):
        t = i / (n - 1); g = gap(t) if op else 0
        for j in range(cols):
            u = j / seg; th = -math.pi / 2 + g + u * (2 * math.pi - 2 * g); c, s = math.cos(th), math.sin(th)
            px = x + a * math.copysign(abs(c) ** (2 / pw), c); py = y + b * math.copysign(abs(s) ** (2 / pw), s)
            p = [px, py, z]; v.append(fn(p, u, t) if fn else p); uv.append((u, t))
    for i in range(n - 1):
        for j in range(seg): k = (j + 1) % cols; f.append((i * cols + j, i * cols + k, (i + 1) * cols + k, (i + 1) * cols + j))
    if caps and not op: f += [tuple(reversed(range(cols))), tuple(range((n - 1) * cols, n * cols))]
    return mesh(name, v, f, bones, scale, uv)
def tube(name, pts, rad, bones, n=16, seg=12, scale=1.0, up=(0, 0, 1), closed=False, round_=True, fn=None):
    """A tube through pts; rad rows are (r) or (r sideways, r along up)."""
    rad = np.array([(q, q) if np.isscalar(q) else q for q in rad], float)
    if closed: pts = list(pts) + [pts[0]]; rad = np.vstack([rad, rad[:1]])
    if closed:
        P = np.array(pts); m = len(P) - 1; Q = np.vstack([P[-2:-1], P, P[1:2]]); t = np.linspace(0, m, n + 1)[:-1]; c = []
        for q in t:
            i = min(int(q), m - 1); k = q - i; p0, p1, p2, p3 = Q[i], Q[i + 1], Q[i + 2], Q[min(i + 3, len(Q) - 1)]
            c.append(.5 * (2 * p1 + (p2 - p0) * k + (2 * p0 - 5 * p1 + 4 * p2 - p3) * k * k + (3 * p1 - p0 - 3 * p2 + p3) * k ** 3))
        c = np.array(c); R = np.array([np.interp(t, range(m + 1), rad[:, i]) for i in (0, 1)]).T
    else: c = spline(pts, n); R = np.array([np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(rad)), rad[:, i]) for i in (0, 1)]).T
    if not closed and round_:  # rounded ends
        for e, s in ((0, 1), (-1, -1)):
            d = c[e] - c[e + s]; d = d / np.linalg.norm(d); r0 = R[e]; rr = min(r0)
            add = [(c[e] + d * rr * math.sin(a), r0 * max(math.cos(a), .12)) for a in (.6, 1.1, 1.5)]
            for p, q in add:
                if e == 0: c = np.vstack([[p], c]); R = np.vstack([[q], R])
                else: c = np.vstack([c, [p]]); R = np.vstack([R, [q]])
    m = len(c); v = []; uv = []; f = []; up = np.array(up, float)
    for i in range(m):
        t = c[(i + 1) % m] - c[i - 1] if closed else c[min(i + 1, m - 1)] - c[max(i - 1, 0)]; t = t / np.linalg.norm(t)
        s = np.cross(t, up); s = s / (np.linalg.norm(s) or 1); w = np.cross(s, t)
        for j in range(seg):
            a = j / seg * 2 * math.pi; p = c[i] + s * math.cos(a) * R[i, 0] + w * math.sin(a) * R[i, 1]
            v.append(fn(p, j / seg, i / (m - 1)) if fn else p); uv.append((j / seg, i / (m - 1)))
    for i in range(m if closed else m - 1):
        for j in range(seg): a, b = i, (i + 1) % m; k = (j + 1) % seg; f.append((a * seg + j, a * seg + k, b * seg + k, b * seg + j))
    if not closed: f += [tuple(reversed(range(seg))), tuple(range((m - 1) * seg, m * seg))]
    return mesh(name, v, f, bones, scale, uv)
def ball(name, c, r, bones, seg=20, rings=14, scale=1.0, fn=None, rot=None):
    v = [(0, 0, -1)]; f = []
    for i in range(1, rings):
        a = math.pi * i / rings
        for j in range(seg): b = 2 * math.pi * j / seg; v.append((math.sin(a) * math.cos(b), math.sin(a) * math.sin(b), -math.cos(a)))
    v.append((0, 0, 1)); top = len(v) - 1
    for j in range(seg):
        k = (j + 1) % seg; f.append((0, 1 + k, 1 + j)); f.append((top, top - seg + j, top - seg + k))
        for i in range(rings - 2): a = 1 + i * seg; f.append((a + j, a + k, a + seg + k, a + seg + j))
    M = (rot or Euler((0, 0, 0))).to_matrix(); out = []
    for p in v:
        q = Vector(fn(p) if fn else p); q = Vector((q.x * r[0], q.y * r[1], q.z * r[2])); out.append(M @ q + Vector(c))
    return mesh(name, out, f, bones, scale, [((p[0] + 1) / 2, (p[2] + 1) / 2) for p in v])
def box(name, c, s, bones, bevel=.03, rot=None, scale=1.0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=s, verts=bm.verts)
    bmesh.ops.bevel(bm, geom=bm.edges, offset=bevel, segments=3, affect='EDGES', profile=.5)
    M = Matrix.Translation(c) @ (rot or Euler((0, 0, 0))).to_matrix().to_4x4(); bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
    v = [p.co.copy() for p in bm.verts]; bm.verts.index_update(); f = [[p.index for p in q.verts] for q in bm.faces]; bm.free()
    return mesh(name, v, f, bones, scale, np.zeros((len(v), 2)))
def apply(ob):
    dg = C.evaluated_depsgraph_get(); me = D.meshes.new_from_object(ob.evaluated_get(dg)); ob.modifiers.clear(); ob.data = me
def fuse(name, obs, bones, voxel, tris, smooth=6, scale=1.0, fn=None):
    """Melts overlapping shapes into one skin, like clay."""
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True); parts.remove(o)
    C.view_layer.objects.active = obs[0]; bpy.ops.object.join(); ob = C.object; ob.name = name; parts.append(ob)
    PID.setdefault(name.split('.')[0], len(PID) + 1)
    m = ob.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel
    m = ob.modifiers.new('s', 'SMOOTH'); m.iterations = smooth; m.factor = .5
    apply(ob)
    if fn:
        for v in ob.data.vertices: v.co = fn(v.co.copy())
    m = ob.modifiers.new('d', 'DECIMATE'); n = sum(len(p.vertices) - 2 for p in ob.data.polygons); m.ratio = min(1, tris / n); apply(ob)
    for a in list(ob.data.attributes):
        if a.name == 'par': ob.data.attributes.remove(a)
    stamp(ob); ob['bones'] = ','.join(bones); ob['uvscale'] = scale; return ob
def thicken(ob, t, offset=1):
    m = ob.modifiers.new('t', 'SOLIDIFY'); m.thickness = t; m.offset = offset; apply(ob); return ob
def mirror(make):
    for s, side in ((1, 'L'), (-1, 'R')): make(s, side)
gauss = lambda x, s: math.exp(-(x / s) ** 2)

# ---------------------------------------------------------------- head
H = ['head']
skull = [ball('q1', (0, .03, 4.2), (.5, .49, .5), H, 32, 22), ball('q2', (0, -.27, 4.12), (.4, .25, .3), H, 32, 20),   # brow and eye area
         ball('q3', (0, -.4, 3.87), (.35, .27, .235), H, 32, 20), ball('q4', (0, -.36, 3.72), (.24, .2, .15), H, 24, 16),  # muzzle, chin
         ball('q5', (.34, -.12, 3.92), (.17, .24, .27), H, 20, 14), ball('q6', (-.34, -.12, 3.92), (.17, .24, .27), H, 20, 14),
         ball('q7', (0, -.6, 4.03), (.085, .1, .065), H, 16, 12), ball('q8', (0, .12, 3.85), (.4, .36, .33), H, 24, 16)]
def face(p):
    x, y, z = p; ax = abs(x)
    if y < -.2:
        for sx in (-.175, .175): p.y += .035 * gauss(math.hypot(x - sx, (z - 4.13) * .9), .13)   # eye sockets
        p.y -= .03 * gauss(z - 4.31, .05) * gauss(ax - .18, .16)                              # brow ridge
        smile = kip_paint.lip(x); p.y += .028 * gauss(z - smile, .018) * (ax < .27)          # mouth line
        for sx in (-.04, .04): p.y += .03 * gauss(math.hypot(x - sx, z - 4.02), .022)          # nostrils
    return p
fuse('head', skull, H, .022, 11000, 9, 1.75, face)
LID = {}
def eye(s, side):
    ball('eye.' + side, (s * .175, -.475, 4.13), (.14, .09, .165), H, 22, 14, 2.2, rot=Euler((.05, 0, s * .16)))
    lid = loft('lid.' + side, [(0, 0, .52, .855, .855), (0, 0, .72, .7, .7), (0, 0, .92, .4, .4), (0, 0, 1, .05, .05)], H, 7, 22, scale=1.3)
    M = Matrix.Translation((s * .175, -.472, 4.13)) @ Euler((-.08, s * .1, s * .16)).to_matrix().to_4x4() @ Matrix.Diagonal((.156, .108, .18, 1)); lid.data.transform(M); LID[s] = M
    tube('brow.' + side, [(s * .07, -.57, 4.365), (s * .19, -.57, 4.435), (s * .33, -.47, 4.37)], [.026, .042, .014], H, 9, 8, 1.2)
    def dish(p):  # an ear: a thick saucer with a hollow facing forward
        x, y, z = p; d = math.hypot(x, z); return (x, y + (1.25 * gauss(d, .62) if y < 0 else 0) + .25 * gauss(d - .1, .2), z)
    ball('ear.' + side, (s * .585, -.02, 4.06), (.215, .085, .27), H, 28, 18, 1.3, dish, Euler((0, s * .12, s * -.3)))
mirror(eye)
rs = np.random.RandomState(4)
def spike(name, a, d, r, bones, bend=(0, 0, -.05)):
    a, d = np.array(a), np.array(d); tube(name, [a, a + d * .5, a + d + np.array(bend)], [r, r * .75, r * .1], bones, 5, 6, .8, up=(.3, .8, .2), round_=False)
for s in (1, -1):  # fur on the cheeks and nape
    for i, (y, z) in enumerate([(-.3, 3.95), (-.24, 3.83), (-.17, 3.73), (-.06, 3.68), (-.32, 3.73)]):
        spike('fur.c%d%d' % (s, i), (s * (.4 - .1 * (i == 4) - .02 * i), y, z), (s * .13, -.02, -.12), .075, H)
for i in range(7): x = -.3 + .1 * i; spike('fur.n%d' % i, (x, .4 - x * x, 3.72), (x * .25, .07, -.17), .085, H)
for i, (x, dx, dz, r) in enumerate([(-.12, -.13, .16, .07), (-.05, -.09, .27, .085), (.03, .06, .31, .09), (.1, .16, .22, .075), (.0, -.02, .16, .08), (.15, .14, .1, .055), (-.17, -.1, .1, .07), (-.08, .02, .22, .09), (.08, -.03, .24, .09)]):
    spike('tuft.%d' % i, (x, -.4, 4.47), (dx, -.19, dz), r, H, (.05, .03, .06))

# ---------------------------------------------------------------- cap, worn backwards
CAP = Matrix.Translation((0, .06, 4.4)) @ Euler((-.17, 0, 0)).to_matrix().to_4x4()
def dome():
    n, seg = 13, 48; v = []; uv = []; f = []
    for i in range(n):
        t = i / (n - 1) * .985; a = t * math.pi / 2
        for j in range(seg):
            b = j / seg * 2 * math.pi; r = math.cos(a) ** .82; v.append((.565 * r * math.cos(b), .585 * r * math.sin(b), .56 * math.sin(a) ** .95)); uv.append((j / seg, t))
    for i in range(n - 1):
        for j in range(seg):
            th = j / seg * 360; hole = 240 <= th < 300 and i < 4 and (i > 0)   # the gap above the strap, now at his forehead
            if hole and not (i == 3 and (th < 250 or th > 282)): continue
            k = (j + 1) % seg; f.append((i * seg + j, i * seg + k, (i + 1) * seg + k, (i + 1) * seg + j))
    f.append(tuple(range((n - 1) * seg, n * seg)))
    ob = mesh('cap', v, f, H, 1.5, uv); ob.data.transform(CAP); thicken(ob, .03)
dome()
ob = ball('button', (0, 0, .575), (.055, .055, .035), H, 12, 8); ob.data.transform(CAP)
def bill():
    n, m = 9, 25; v = []; uv = []; f = []
    for i in range(n):
        for j in range(m):
            u = j / (m - 1); a = math.pi * (.07 + .86 * u); t = i / (n - 1); e = .56 + (.44 * math.sin(a) ** .75) * t
            x, y = .555 * math.cos(a) * (1 + .03 * t), .575 * math.sin(a) + (e - .56) * 1.0
            v.append((x, y, .035 - .15 * t * t - .55 * x * x * (.25 + .75 * t) * .55)); uv.append((u, t))
    for i in range(n - 1):
        for j in range(m - 1): f.append((i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j))
    ob = mesh('bill', v, f, H, 1.2, uv); ob.data.transform(CAP); thicken(ob, .035, 0)
bill()
ob = tube('strap', [(-.27, -.53, .045), (0, -.605, .045), (.27, -.53, .045)], [(.022, .05)] * 3, H, 10, 8); ob.data.transform(CAP)

# ---------------------------------------------------------------- body
T = ['hips', 'spine', 'chest']
loft('neck', [(0, .02, 3.3, .24, .23), (0, .02, 3.6, .22, .21), (0, 0, 3.85, .24, .22)], ['chest', 'neck', 'head'], 6, 18, caps=False)
loft('tee', [(0, 0, 2.02, .475, .36), (0, -.01, 2.3, .46, .355), (0, -.02, 2.8, .47, .355), (0, -.01, 3.2, .45, .32), (0, 0, 3.42, .3, .25)], T, 14, 32, 2.3, scale=1.2)
def jacketfn(p, u, t):  # folds, and a hem that puffs out over its ribbing
    x, y, z = p; w = .012 * math.sin(z * 17 + x * 6) * math.sin(u * 19) + .014 * gauss(z - 2.42, .07) * math.sin(u * 62); k = 1 + w * 2; return [x * k, y * k, z]
j = loft('jacket', [(0, 0, 2.2, .5, .39), (0, 0, 2.31, .5, .395), (0, 0, 2.36, .55, .43), (0, 0, 2.6, .56, .44), (0, 0, 2.95, .565, .43), (0, .01, 3.2, .57, .4), (0, .02, 3.36, .47, .34), (0, .02, 3.47, .33, .28)],
         T, 24, 56, 2.35, lambda t: .52 - .16 * t + .12 * gauss(t, .2), 1.7, fn=jacketfn); thicken(j, .045)
def arm(s, side):
    A, F, N = 'upperarm.' + side, 'forearm.' + side, 'hand.' + side
    sh, el, wr = Vector((s * .5, .01, 3.2)), Vector((s * .8, .03, 2.66)), Vector((s * .885, -.03, 2.25))
    d = (el - sh).normalized()
    def cloth(p, u, t): q = Vector(p); k = .014 * math.sin(t * 15 + u * 9); return list(q + Vector((s * k, k, 0)))
    b = tube('sleeve.' + side, [sh - d * .2, sh - d * .06, sh + d * .12, sh + d * .32, sh + d * .53], [.1, .185, .228, .235, .225], ['chest', A], 12, 24, 1.3, round_=False, fn=cloth)
    b.data.polygons.foreach_set('select', [False] * len(b.data.polygons)); bm = bmesh.new(); bm.from_mesh(b.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if len(f.verts) > 4], context='FACES'); bm.to_mesh(b.data); bm.free(); thicken(b, .035, 0)
    tube('trim.' + side, [sh + d * .5, sh + d * .575], [.238, .234], [A], 4, 24, round_=False)
    tube('arm.' + side, [sh + d * .2, el + Vector((0, .015, 0)), wr], [.13, .125, .105], [A, F], 18, 14, 1.1)
    for i in range(5): t = .15 + .16 * i; p = el.lerp(wr, t); spike('fur.a%s%d' % (side, i), p + Vector((s * .08, .05, 0)), (s * .07, .045, -.11), .05, [F])
    # hand: relaxed, fingers curled a little
    c = wr + Vector((s * .03, -.03, -.2)); fs = [ball('w', c, (.075, .135, .155), [N], 16, 12, rot=Euler((.1, s * -.1, 0)))]
    for i, (y, l) in enumerate([(-.105, .2), (-.035, .235), (.035, .225), (.098, .18)]):
        a = c + Vector((s * .005, y, -.1)); fs.append(tube('w', [a, a + Vector((s * .02, y * .15 - .01, -l * .55)), a + Vector((-s * .035, y * .2 - .02, -l))], [.043, .042, .036], [N], 7, 10))
    a = c + Vector((-s * .02, -.1, .05)); fs.append(tube('w', [a, a + Vector((-s * .035, -.1, -.09)), a + Vector((-s * .06, -.12, -.2))], [.05, .046, .037], [N], 7, 10))
    fuse('hand.' + side, fs, [N], .017, 1000, 3, 1.5)
    u = (wr - el).normalized(); tube('cuffglove.' + side, [wr - u * .13, wr - u * .02, wr + u * .08], [.128, .134, .12], [F, N], 7, 18, up=(0, 1, 0), round_=False)
    tube('wriststrap.' + side, [wr - u * .07, wr - u * .005], [.146, .146], [F], 4, 18, up=(0, 1, 0), round_=False)
mirror(arm)
# hood lying on the shoulders, with drawstrings
ring = [(math.cos(a) * .4, math.sin(a) * .33 + .03, 3.49 + .1 * math.sin(a) - .2 * gauss(math.sin(a) + 1, .5)) for a in np.linspace(-math.pi / 2 + .82, 1.5 * math.pi - .82, 17)]
tube('hood.0', ring, [(.095 + .055 * max(0, math.sin(a)), .11) for a in np.linspace(-math.pi / 2 + .82, 1.5 * math.pi - .82, 17)], ['chest'], 36, 14, 1.2)
def bag(p): x, y, z = p; return (x * (1 - .28 * max(0, -z)), y, z + .1 * math.sin(x * 5) * (y > 0) * .4)
ball('hood.1', (0, .37, 3.34), (.4, .19, .27), ['chest'], 28, 18, 1.1, bag, Euler((-.28, 0, 0)))
for s in (1, -1): tube('string.%d' % s, [(s * .16, -.36, 3.36), (s * .2, -.44, 3.2), (s * .19, -.455, 2.98)], [.017, .017, .022], ['chest'], 9, 7)
for s in (1, -1): tube('packstrap.%d' % s, [(s * .4, .24, 3.43), (s * .43, 0, 3.52), (s * .42, -.3, 3.32), (s * .44, -.42, 3.0), (s * .53, -.28, 2.72), (s * .605, .0, 2.62)], [(.05, .025)] * 6, ['chest'], 20, 8, up=(s * .5, -.8, .5))

# ---------------------------------------------------------------- jeans, belt, pouch
def legs():
    o = [ball('w', (0, 0, 1.98), (.49, .375, .3), T, 28, 18)]
    for s in (1, -1): o.append(tube('w', [(s * .22, 0, 1.95), (s * .27, -.02, 1.55), (s * .31, -.03, 1.25), (s * .33, .02, .98), (s * .35, .03, .76)], [(.265, .31), (.25, .28), (.225, .25), (.215, .235), (.22, .235)], T, 20, 22, up=(0, 1, 0), round_=False))
    def folds(p):
        x, y, z = p; s = 1 if x > 0 else -1; cx = s * (.33 if z < 1.2 else .29)
        k = .02 * math.sin(z * 30 + y * 7 * s + x * 4) * (gauss(z - .95, .2) + .7 * gauss(z - 1.33, .12) + .5 * gauss(z - 1.85, .12)) if z < 2.1 else 0
        return Vector((x + (x - cx) * k * 4 * (z < 1.75), y * (1 + k * 3), z))
    fuse('jeans', o, ['hips', 'thigh.L', 'shin.L', 'thigh.R', 'shin.R'], .034, 3000, 3, 1.3, folds)
legs()
loft('belt', [(0, 0, 2.02, .515, .4), (0, 0, 2.07, .52, .405), (0, 0, 2.13, .515, .4)], ['hips'], 4, 36, 2.2)
box('buckle', (0, -.41, 2.075), (.16, .04, .13), ['hips'], .018)
box('pouch', (-.5, -.12, 1.94), (.17, .3, .32), ['hips'], .05, Euler((0, .08, .25))); box('flap', (-.52, -.125, 2.03), (.18, .32, .16), ['hips'], .04, Euler((0, .08, .25)))
box('stud', (-.615, -.15, 1.965), (.03, .045, .045), ['hips'], .01, Euler((0, .08, .25)))
def leg(s, side):
    S, FT = 'shin.' + side, 'foot.' + side; x = s * .355
    loft('cuff.' + side, [(x, .03, .7, .235, .25), (x, .03, .72, .262, .278), (x, .03, .84, .258, .272), (x, .03, .875, .23, .245)], [S], 8, 22, caps=False)
    loft('ankle.' + side, [(x + s * .015, .05, .4, .13, .14), (x, .03, .8, .14, .15)], [S, FT], 4, 14, caps=False)
    # high-top shoe, built along its length, then turned out a little
    M = Matrix.Translation((x + s * .02, .06, 0)) @ Euler((0, 0, s * .2)).to_matrix().to_4x4(); B = [FT, 'toe.' + side]
    def foot(name, rows, n, seg, pw, sc):  # rows: y, half-width, bottom, top
        r = spline(rows, n); v = []; uv = []; f = []
        for i, (y, w, b, t) in enumerate(r):
            for k in range(seg):
                a = k / seg * 2 * math.pi; c, q = math.cos(a), math.sin(a); zz = math.copysign(abs(q) ** (2 / pw), q); xx = math.copysign(abs(c) ** (2 / pw), c)
                v.append((w * xx * (1 - .16 * max(0, zz)), y, (b + t) / 2 + (t - b) / 2 * zz)); uv.append((k / seg, i / (n - 1)))
        for i in range(n - 1):
            for k in range(seg): l = (k + 1) % seg; f.append((i * seg + k, i * seg + l, (i + 1) * seg + l, (i + 1) * seg + k))
        f += [tuple(reversed(range(seg))), tuple(range((n - 1) * seg, n * seg))]; ob = mesh(name + '.' + side, v, f, B, sc, uv); ob.data.transform(M); return ob
    foot('sole', [(.3, .03, .015, .13), (.285, .13, .005, .15), (.2, .2, 0, .15), (0, .215, 0, .14), (-.25, .235, 0, .14), (-.5, .255, .0, .15), (-.68, .2, .01, .17), (-.76, .1, .025, .17), (-.775, .03, .03, .16)], 22, 20, 3.2, 1.1)
    foot('shoe', [(.27, .04, .1, .3), (.26, .13, .1, .47), (.18, .19, .1, .56), (.0, .2, .1, .55), (-.16, .2, .1, .47), (-.36, .215, .1, .37), (-.54, .215, .1, .315), (-.68, .15, .1, .25), (-.73, .05, .1, .19)], 22, 22, 2.5, 1.6)
    o = loft('collar.' + side, [(0, .07, .5, .17, .19), (0, .07, .58, .185, .205), (0, .07, .67, .18, .2), (0, .07, .69, .15, .17)], B, 8, 22, scale=1.1, caps=False); o.data.transform(M)
    o = ball('tongue.' + side, (0, -.17, .6), (.115, .055, .17), B, 14, 10, rot=Euler((.38, 0, 0))); o.data.transform(M)
    for i in range(4):
        y = -.2 - .085 * i; z = .49 - .036 * i; o = tube('lace.%s%d' % (side, i), [(-.12, y + .02, z - .04), (0, y, z + .012), (.12, y - .02, z - .04)], [.019] * 3, B, 7, 6); o.data.transform(M)
mirror(leg)
TAIL = [(0, .3, 2.05), (0, .5, 1.78), (0, .62, 1.42), (0, .76, 1.1), (0, .98, .98), (0, 1.17, 1.1), (0, 1.17, 1.33)]
tails = ['tail%d' % i for i in range(6)]
tube('tail', TAIL, [.085, .085, .088, .09, .092, .095, .075], tails, 34, 12, 1.0, up=(1, 0, 0))
print('parts', len(parts), 'tris', sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in parts))

# ---------------------------------------------------------------- skeleton
BONES = {'hips': (None, (0, 0, 2.0), (0, 0, 2.35)), 'spine': ('hips', (0, 0, 2.35), (0, 0, 2.85)), 'chest': ('spine', (0, 0, 2.85), (0, 0, 3.45)), 'neck': ('chest', (0, 0, 3.45), (0, 0, 3.7)), 'head': ('neck', (0, 0, 3.7), (0, 0, 4.9))}
for s, k in ((1, 'L'), (-1, 'R')):
    BONES.update({'upperarm.' + k: ('chest', (s * .5, .01, 3.2), (s * .8, .03, 2.66)), 'forearm.' + k: ('upperarm.' + k, (s * .8, .03, 2.66), (s * .885, -.03, 2.25)), 'hand.' + k: ('forearm.' + k, (s * .885, -.03, 2.25), (s * .92, -.07, 1.7)),
                  'thigh.' + k: ('hips', (s * .24, 0, 1.95), (s * .31, -.03, 1.28)), 'shin.' + k: ('thigh.' + k, (s * .31, -.03, 1.28), (s * .36, .06, .42)), 'foot.' + k: ('shin.' + k, (s * .36, .06, .42), (s * .44, -.42, .12)), 'toe.' + k: ('foot.' + k, (s * .44, -.42, .12), (s * .5, -.72, .1))})
for i in range(6): BONES['tail%d' % i] = ('tail%d' % (i - 1) if i else 'hips', TAIL[i], TAIL[i + 1])
arm_data = D.armatures.new('Kip'); rig = D.objects.new('Kip', arm_data); C.collection.objects.link(rig); C.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
for n, (p, a, b) in BONES.items():
    e = arm_data.edit_bones.new(n); e.head, e.tail = a, b
    if p: e.parent = arm_data.edit_bones[p]
bpy.ops.object.mode_set(mode='OBJECT')
def weigh(ob):
    names = [b for b in ob['bones'].split(',') if b]; co = np.array([v.co[:] for v in ob.data.vertices]); W = []
    for b in names:
        a, e = np.array(BONES[b][1]), np.array(BONES[b][2]); d = e - a; t = np.clip(((co - a) @ d) / (d @ d), 0, 1)[:, None]; W.append(np.linalg.norm(co - a - t * d, axis=1))
    W = np.array(W).T; W = 1 / (W + .02) ** 5
    if ob.name == 'jeans':  # keep each leg on its own side, blend to the hips over the seat
        for i, b in enumerate(names):
            if b.endswith('.L'): W[:, i] *= 1 / (1 + np.exp(-co[:, 0] * 30))
            if b.endswith('.R'): W[:, i] *= 1 / (1 + np.exp(co[:, 0] * 30))
        W /= W.sum(1, keepdims=True); h = np.clip((co[:, 2] - 1.6) / .42, 0, 1)[:, None]; h = h * h * (3 - 2 * h); one = np.zeros_like(W); one[:, 0] = 1; W = W * (1 - h) + one * h
    if ob.name.startswith('sleeve'):
        t = np.clip((np.abs(co[:, 0]) - .42) / .2, 0, 1); W = np.stack([1 - t, t], 1)
    W /= W.sum(1, keepdims=True); W[W < .03] = 0; W /= W.sum(1, keepdims=True)
    for i, b in enumerate(names):
        g = ob.vertex_groups.new(name=b)
        for v in np.nonzero(W[:, i])[0]: g.add([int(v)], float(W[v, i]), 'REPLACE')
for ob in parts:
    weigh(ob); me = ob.data; a = me.attributes.new('pos', 'FLOAT_COLOR', 'POINT'); co = np.ones((len(me.vertices), 4), 'f'); co[:, :3] = [v.co[:] for v in me.vertices]; a.data.foreach_set('color', co.ravel())
    m = co[:, :3].mean(0)
    vol = sum(float(np.dot(co[p.vertices[0], :3] - m, np.cross(co[p.vertices[i], :3] - m, co[p.vertices[i + 1], :3] - m))) for p in me.polygons for i in range(1, len(p.vertices) - 1))
    if vol < 0: me.flip_normals()  # everything faces outwards
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))

# ---------------------------------------------------------------- texture space: parts seen up close get more of it; everything furry gets the same, so the strands match
for ob in parts:
    if ob.name.split('.')[0] in ('fur', 'tuft', 'brow', 'neck', 'arm', 'ankle', 'tail'): ob['uvscale'] = 1.75
for ob in parts:
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); C.view_layer.objects.active = ob; ob.data.uv_layers.new(name='UVMap')
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.25, island_margin=.0); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    me = ob.data; uv = np.zeros(len(me.loops) * 2, 'f'); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    area = sum(p.area for p in me.polygons); u2 = 0
    for p in me.polygons: q = uv[list(p.loop_indices)]; u2 += abs(np.sum(q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1])) / 2
    uv *= math.sqrt(area / max(u2, 1e-9)) * ob['uvscale'] * .1; me.uv_layers[0].data.foreach_set('uv', uv.ravel())
bpy.ops.object.select_all(action='DESELECT')
for ob in parts: ob.select_set(True)
C.view_layer.objects.active = parts[0]; bpy.ops.object.join(); body = C.object; body.name = 'KipBody'
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(margin=.0025, rotate=True); bpy.ops.object.mode_set(mode='OBJECT')
for m in list(body.modifiers): body.modifiers.remove(m)

# ---------------------------------------------------------------- bake where every texel sits on him, then paint in numpy
sc = C.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 1
mat = D.materials.new('Kip'); mat.use_nodes = True; nt = mat.node_tree; body.data.materials.clear(); body.data.materials.append(mat)
nt.nodes.clear(); outn = nt.nodes.new('ShaderNodeOutputMaterial'); em = nt.nodes.new('ShaderNodeEmission'); at = nt.nodes.new('ShaderNodeAttribute'); tx = nt.nodes.new('ShaderNodeTexImage')
nt.links.new(at.outputs['Color'], em.inputs['Color']); nt.links.new(em.outputs[0], outn.inputs[0]); nt.nodes.active = tx
S = args.size
def bake(kind, attr=None, samples=1):
    im = D.images.new('b', S, S, float_buffer=True, alpha=True); im.colorspace_settings.name = 'Non-Color'; tx.image = im; sc.cycles.samples = samples
    if attr: at.attribute_name = attr
    bpy.ops.object.bake(type=kind, margin=6, use_clear=True, margin_type='EXTEND'); a = np.zeros(S * S * 4, 'f'); im.pixels.foreach_get(a); return a.reshape(S, S, 4)
bpy.ops.object.select_all(action='DESELECT'); body.select_set(True); C.view_layer.objects.active = body
pos, par = bake('EMIT', 'pos'), bake('EMIT', 'par')
sc.world = D.worlds.new('w'); sc.world.light_settings.distance = .5; ao = bake('AO', samples=48 if S >= 1024 else 16)
rgb, fx = kip_paint.paint(pos[..., :3], par[..., :3], ao[..., 0], PID, np.array(CAP.inverted()))
img = D.images.new('kip', S, S, alpha=False); px = np.ones((S, S, 4), 'f'); px[..., :3] = rgb; img.pixels.foreach_set(px.ravel()); img.update()
img.filepath_raw = os.path.join(args.preview or '/tmp', 'kip_atlas.png'); img.file_format = 'PNG'; img.save(); img.pack()
imf = D.images.new('kip_fx', S, S, alpha=False); imf.colorspace_settings.name = 'Non-Color'; px[..., :3] = fx[..., :3]; imf.pixels.foreach_set(px.ravel()); imf.update(); imf.filepath_raw = os.path.join(args.preview or '/tmp', 'kip_fx.png'); imf.file_format = 'PNG'; imf.save(); imf.pack()  # relief, roughness, metal
nt.nodes.clear(); outn = nt.nodes.new('ShaderNodeOutputMaterial'); bs = nt.nodes.new('ShaderNodeBsdfPrincipled'); tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = img
tf = nt.nodes.new('ShaderNodeTexImage'); tf.image = imf; sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(tf.outputs[0], sp.inputs[0]); nt.links.new(sp.outputs['Green'], bs.inputs['Roughness']); nt.links.new(sp.outputs['Blue'], bs.inputs['Metallic']); nt.links.new(tx.outputs[0], bs.inputs['Base Color']); nt.links.new(bs.outputs[0], outn.inputs[0])

# ---------------------------------------------------------------- how much fur grows at each vertex, and the faces he can pull
me = body.data; nv = len(me.vertices); li = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', li); uv = np.zeros(len(me.loops) * 2, 'f'); me.uv_layers[0].data.foreach_get('uv', uv); uv = (uv.reshape(-1, 2) * S).astype(int).clip(0, S - 1)
fur = np.ones(nv, 'f'); np.minimum.at(fur, li, fx[uv[:, 1], uv[:, 0], 3]); a = me.color_attributes.new('fur', 'FLOAT_COLOR', 'POINT'); q = np.ones((nv, 4), 'f'); q[:, 0] = q[:, 1] = q[:, 2] = fur; a.data.foreach_set('color', q.ravel()); me.color_attributes.active_color = a
buf = np.zeros(nv * 4, 'f'); me.attributes['par'].data.foreach_get('color', buf); part = np.rint(buf.reshape(-1, 4)[:, 0] * 64).astype(int)
co = np.array([v.co[:] for v in me.vertices]); st = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); is_ = lambda n: part == PID[n]
def key(name, new):
    if not me.shape_keys: body.shape_key_add(name='Basis')
    k = body.shape_key_add(name=name, from_mix=False); k.data.foreach_set('co', new.astype('f').ravel())
def lids(lo):  # the lower edge of the upper lid, from 1 (open wide) to -1 (shut)
    out = co.copy()
    for s, M in LID.items():
        m = is_('lid') & (co[:, 0] * s > 0); I = np.array(M.inverted()); q = co[m] @ I[:3, :3].T + I[:3, 3]; z = np.clip(q[:, 2], .3, 1); z2 = lo + (z - .52) / .48 * (1 - lo); r = np.sqrt(np.clip(1 - z2 ** 2, 0, 1)); h = np.hypot(q[:, 0], q[:, 1]) + 1e-6
        q = np.stack([q[:, 0] / h * r, q[:, 1] / h * r, z2], 1); A = np.array(M); out[m] = q @ A[:3, :3].T + A[:3, 3]
    return out
def gaze(ax, ang):
    out = co.copy()
    for s in (1, -1):
        m = is_('eye') & (co[:, 0] * s > 0); M = Matrix.Translation((s * .175, -.475, 4.13)) @ Euler((.05, 0, s * .16)).to_matrix().to_4x4() @ Matrix.Diagonal((.14, .09, .165, 1)); I = np.array(M.inverted()); q = co[m] @ I[:3, :3].T + I[:3, 3]; q = q @ np.array(Matrix.Rotation(ang, 3, ax)).T; A = np.array(M); out[m] = q @ A[:3, :3].T + A[:3, 3]
    return out
key('blink', lids(-.8)); w = lids(.74); b = is_('brow'); w[b, 2] += .045; key('wide', w); key('lookX', gaze('Z', .5)); key('lookY', gaze('X', -.4))
X, Y, Z = co.T; aX = np.abs(X); d = Z - kip_paint.lip(X); front = st(-.18, -.36, Y); hd = is_('head') | is_('fur')
o = co.copy(); low = st(.012, -.03, d) * st(.36, .2, aX) * front * hd; o[:, 2] -= .105 * low * st(3.42, 3.6, Z + .1); o[:, 1] += .035 * low; band = np.exp(-(d / .03) ** 2) * st(.25, .14, aX) * front * is_('head'); o[:, 1] += .1 * band; o[:, 2] += .012 * st(-.01, .03, d) * st(.12, .04, d) * st(.25, .1, aX) * front * is_('head'); key('open', o)
o = co.copy(); c = np.exp(-((aX - .25) / .09) ** 2 - (d / .11) ** 2) * front * is_('head'); o[:, 2] += .065 * c; o[:, 0] += np.sign(X) * .03 * c; ck = np.exp(-((aX - .3) / .1) ** 2 - ((Z - 3.98) / .09) ** 2) * front * is_('head'); o[:, 1] -= .028 * ck; o[:, 2] += .02 * ck; key('smile', o)
o = co.copy(); t = st(.05, .33, aX); o[b, 2] += (.06 - .1 * t[b]); o[b, 1] -= .008; o[:, 2] -= .035 * c; key('worry', o)
for n in ('pos', 'par'): me.attributes.remove(me.attributes[n])

# ---------------------------------------------------------------- bind, scale, animate, export
md = body.modifiers.new('Armature', 'ARMATURE'); md.object = rig; body.parent = rig
K = 1.75 / 4.92; bpy.ops.object.select_all(action='DESELECT'); rig.select_set(True); body.select_set(True); C.view_layer.objects.active = rig
rig.scale = (K, K, K); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
clips = kip_anim.animate(rig, K)
if args.preview:
    import kip_preview; kip_preview.render(rig, body, args.preview, clips, args.shots.split(',') if args.shots else None)
if args.out:
    glb = os.path.abspath(os.path.splitext(args.out)[0] + '.glb')
    rig.animation_data.action = None
    for b in rig.pose.bones: b.matrix_basis.identity()
    bpy.ops.object.select_all(action='DESELECT'); rig.select_set(True); body.select_set(True)
    bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', use_selection=True, export_animation_mode='ACTIONS', export_image_format='JPEG', export_jpeg_quality=88, export_vertex_color='ACTIVE', export_morph=True, export_morph_normal=True, export_try_sparse_sk=True, export_yup=True, export_force_sampling=True, export_optimize_animation_size=True)
    if args.out.endswith('.json'):   # base64 in JSON: some hosts will not serve .glb
        import base64; open(args.out, 'w').write('{"glb":"' + base64.b64encode(open(glb, 'rb').read()).decode() + '"}'); os.remove(glb)
    print('OUT', os.path.getsize(args.out) // 1024, 'KB; set KIP_BYTES in js/main.js to', os.path.getsize(args.out))
if args.blend: bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(args.blend), compress=True)

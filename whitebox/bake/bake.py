"""Traces the bounced light of the camp in Blender.  python bake.py <scene folder> <assets folder> <what> <samples>
what: sun | sky | lamps (the picture for blocks and floor), or air_sun | air_sky | air_lamps (the grid in the air).
Writes <scene folder>/<what>.npy; pack.py then turns these into the game's light_*.webp."""
import bpy, sys, json, time, numpy as np
D, ASSETS, WHAT, SPP = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]); M = json.load(open(D + '/scene.json')); AIR = WHAT.startswith('air'); LIGHT = WHAT.split('_')[-1]
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.engine = 'CYCLES'; C = S.cycles; C.device = 'CPU'; C.samples = SPP; C.use_denoising = False; C.use_adaptive_sampling = False
C.max_bounces = 7; C.diffuse_bounces = 7; C.glossy_bounces = 0; C.transmission_bounces = 0; C.transparent_max_bounces = 12; C.sample_clamp_indirect = 8; C.caustics_reflective = C.caustics_refractive = False; C.blur_glossy = 1
rd = lambda n, t: np.fromfile(f'{D}/{n}.bin', t); up = lambda p: np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)  # the game has y up, Blender z

def img(path, srgb=True):
    i = bpy.data.images.load(path); i.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'; return i
def mean(name):
    i = img(f'{ASSETS}/{name}_c.webp'); a = np.empty(len(i.pixels), np.float32); i.pixels.foreach_get(a); a = a.reshape(-1, 4)[:, :3]; return np.where(a < .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4).mean(0)
target = bpy.data.images.new('target', 1, 1)
def material(name, color=None, image=None, alpha=False, vertex=False, gain=1., emit=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; N = m.node_tree.nodes; L = m.node_tree.links; N.clear(); o = N.new('ShaderNodeOutputMaterial')
    if emit: b = N.new('ShaderNodeEmission'); b.inputs[0].default_value = (*emit, 1)
    else:
        b = N.new('ShaderNodeBsdfDiffuse'); b.inputs[0].default_value = (*(color if color is not None else (.5, .5, .5)), 1)
        if image:
            t = N.new('ShaderNodeTexImage'); t.image = image; c = t.outputs[0]; g = N.new('ShaderNodeVectorMath'); g.operation = 'SCALE'; g.inputs[3].default_value = gain; L.new(c, g.inputs[0]); L.new(g.outputs[0], b.inputs[0])
        if vertex:
            t = N.new('ShaderNodeVertexColor'); t.layer_name = 'col'; L.new(t.outputs[0], b.inputs[0])
    s = b.outputs[0]
    if alpha:
        tr = N.new('ShaderNodeBsdfTransparent'); mx = N.new('ShaderNodeMixShader'); cut = N.new('ShaderNodeMath'); cut.operation = 'GREATER_THAN'; cut.inputs[1].default_value = .4; L.new(t.outputs[1], cut.inputs[0]); L.new(cut.outputs[0], mx.inputs[0]); L.new(tr.outputs[0], mx.inputs[1]); L.new(s, mx.inputs[2]); s = mx.outputs[0]
    L.new(s, o.inputs[0]); k = N.new('ShaderNodeTexImage'); k.image = target; N.active = k; return m
def mesh(name, p, tri, mats, uv=None, col=None, which=None):
    m = bpy.data.meshes.new(name); m.vertices.add(len(p)); m.vertices.foreach_set('co', p.astype(np.float32).ravel()); m.loops.add(tri.size); m.loops.foreach_set('vertex_index', tri.ravel().astype(np.int32)); m.polygons.add(len(tri)); m.polygons.foreach_set('loop_start', np.arange(0, tri.size, 3, dtype=np.int32))
    if which is not None: m.polygons.foreach_set('material_index', which.astype(np.int32))
    if uv is not None: l = m.uv_layers.new(name='uv'); l.data.foreach_set('uv', uv[tri.ravel()].astype(np.float32).ravel())
    if col is not None: a = m.color_attributes.new('col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([col, np.ones((len(col), 1))], 1).astype(np.float32).ravel())
    m.update(calc_edges=True); m.validate(); o = bpy.data.objects.new(name, m); [m.materials.append(x) for x in mats]; S.collection.objects.link(o); return o

# ---- the surfaces that carry the picture: every block, and the floor
GAIN = dict(cast=1.5, board=1.4, iron=1.45, hull=1.5, soil=1.25); parts = []; n = 0
for k in [k for k in M['kinds'] if k.startswith('solid')]:
    p = rd(k + '.p', np.float32).reshape(-1, 3); u = rd(k + '.u', np.float32).reshape(-1, 2); i = rd(k + '.i', np.uint32).reshape(-1, 3); c = rd(k + '.c', np.float32).reshape(-1, 3); kind = k[6:]
    p[:, 1] = np.where(p[:, 1] < 0, 0, p[:, 1]); base = mean(kind) * GAIN[kind] if kind else np.full(3, .214 * 2.1); print(k, kind, base.round(3)); parts.append((up(p), u, i.astype(np.int64) + n, np.clip(c * base, 0, .85))); n += len(p)
P, UV, I, COL = [np.concatenate(x) for x in zip(*parts)]; ex, ez = M['edge']['x'], M['edge']['z']; W, H = M['wide'], M['plan']['tall']; fx, fy, fw, fh = M['plan']['at']['floor'][:4]
q = np.array([[-ex, -ez], [ex, -ez], [ex, ez], [-ex, ez]], float); fp = np.stack([q[:, 0], -q[:, 1], q[:, 0] * 0], 1); fu = np.stack([(fx + (q[:, 0] / ex / 2 + .5) * fw) / W, (fy + (q[:, 1] / ez / 2 + .5) * fh) / H], 1)
# the floor: paving, or mud and grass where the game's ground map says so
gw, gh = M['ground']; G = np.fromfile(D + '/ground.bin', np.uint8).reshape(gh, gw, 2)[..., 1:2] / 255.; pave, wild = mean('slab') * 1.6, .55 * mean('mud') * .8 + .45 * mean('field') * .7; print('paving', pave.round(3), 'earth', wild.round(3)); g = np.ones((gh, gw, 4), np.float32); g[..., :3] = pave * (1 - G) + wild * G
gi = bpy.data.images.new('ground', gw, gh, float_buffer=True); gi.colorspace_settings.name = 'Non-Color'; gi.pixels.foreach_set(g.ravel()); gi.update()
ground = material('ground', image=gi); N = ground.node_tree.nodes; L = ground.node_tree.links; t = [x for x in N if x.type == 'TEX_IMAGE' and x.image == gi][0]; a = N.new('ShaderNodeAttribute'); a.attribute_name = 'gr'; L.new(a.outputs['Vector'], t.inputs[0])
solid = mesh('solid', np.concatenate([P, fp]), np.concatenate([I, [[n, n + 2, n + 1], [n, n + 3, n + 2]]]), [material('block', vertex=True), ground], np.concatenate([UV, fu]), np.concatenate([COL, np.ones((4, 3)) * .3]), np.concatenate([np.zeros(len(I)), [1, 1]]))
ga = solid.data.attributes.new('gr', 'FLOAT_VECTOR', 'POINT'); ga.data.foreach_set('vector', np.concatenate([np.zeros((n, 3)), np.stack([q[:, 0] / ex / 2 + .5, q[:, 1] / ez / 2 + .5, q[:, 0] * 0], 1)]).astype(np.float32).ravel())
# ---- everything else that stands in the way of light
for k, al, gain in [('kit', False, .6), ('scifi', False, .6), ('trees', True, .75)]:
    mesh(k, up(rd(k + '.p', np.float32).reshape(-1, 3)), rd(k + '.i', np.uint32).reshape(-1, 3), [material(k, image=img(f'{ASSETS}/{k}_c.webp'), alpha=al, gain=gain)], rd(k + '.u', np.float32).reshape(-1, 2))
mesh('bag', up(rd('bag.p', np.float32).reshape(-1, 3)), rd('bag.i', np.uint32).reshape(-1, 3), [material('bag', (.36, .29, .19))])
far = np.array([[-500, -500, -.6], [500, -500, -.6], [500, 500, -.6], [-500, 500, -.6]], float); mesh('far', far, np.array([[0, 1, 2], [0, 2, 3]]), [material('far', (.10, .13, .06))])
hue = dict(f=(.09, .1, .11), w=(.9, 2.2, 2.9), c=(.5, 2.9, 3.8), l=(5.2, 4.9, 4.3), d=(.018, .024, .03), i=(1.5, 1.1, .62), t=(6, 4.1, 2)); B = np.array([[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]) * .5 + .5; F = np.array([[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]])
for c in hue:
    l = [x for x in M['glow'] if x[6] == c]
    if l: mesh('glow' + c, np.concatenate([up(B * np.array([x[1] - x[0], x[5] - x[4], x[3] - x[2]]) + [x[0], x[4], x[2]]) for x in l]), np.concatenate([F + 8 * j for j in range(len(l))]), [material('glow' + c, hue[c], emit=hue[c] if LIGHT == 'lamps' and c in 'wci' else None) if c in 'wci' and LIGHT == 'lamps' else material('glow' + c, np.minimum(hue[c], .2))])
# ---- the light itself
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (0, 0, 0, 1); s = np.array(M['sun'])
if LIGHT == 'sky':
    h_, w_ = 256, 512; v, u = np.meshgrid((np.arange(h_) + .5) / h_, (np.arange(w_) + .5) / w_, indexing='ij'); e, a = (v - .5) * np.pi, (u - .5) * 2 * np.pi; bx, by, y = -np.cos(e) * np.cos(a), np.cos(e) * np.sin(a), np.sin(e); m = np.maximum(bx * s[0] + y * s[1] - by * s[2], 0)
    mix = lambda a, b, t: np.array(a) * (1 - t[..., None]) + np.array(b) * t[..., None]; st = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
    c = mix((.80, .86, .95), (.16, .36, .72), np.clip(y * 1.55, 0, 1) ** .55); k = st(.35, 1, y)[..., None]; c = c * (1 - k) + np.array((.05, .14, .36)) * k; k = st(-.012, .012, y)[..., None]; c = np.array((.55, .62, .68)) * (1 - k) + c * k; c = (c + np.array((1, .93, .8)) * (m ** 7 * .35 + m ** 60 * .8)[..., None]) * 1.15 * .62
    si = bpy.data.images.new('sky', w_, h_, float_buffer=True); si.colorspace_settings.name = 'Non-Color'; si.pixels.foreach_set(np.concatenate([c, np.ones((h_, w_, 1))], 2).astype(np.float32).ravel()); si.update(); t = w.node_tree.nodes.new('ShaderNodeTexEnvironment'); t.image = si; w.node_tree.links.new(t.outputs[0], bg.inputs[0])
if LIGHT == 'lamps':  # each ceiling lamp shines down; each floating picture shines both ways
    from mathutils import Matrix
    def panel(x, y, z, sx, sz, rad, col, rot):
        l = bpy.data.lights.new('p', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = sx, sz; l.energy = rad * np.pi * sx * sz; l.color = col; o = bpy.data.objects.new('p', l); o.matrix_world = Matrix.Translation((x, -z, y)) @ rot; S.collection.objects.link(o)
    for x0, x1, z0, z1, y0, y1, c in M['glow']:
        if c in 'lt': panel((x0 + x1) / 2, y0 - .012, (z0 + z1) / 2, x1 - x0, z1 - z0, 30 if c == 'l' else 36, (1, .93, .80) if c == 'l' else (1, .66, .33), Matrix())
    for x, y, z, turn, w, h, *_ in M['holo']:
        for side in (0, np.pi): panel(x, y, z, w, h, 1.1, (.17, .75, 1), Matrix.Rotation(turn + side, 4, 'Z') @ Matrix.Rotation(-np.pi / 2, 4, 'X') @ Matrix.Rotation(np.pi, 4, 'X'))
if LIGHT == 'sun':
    from mathutils import Vector
    l = bpy.data.lights.new('sun', 'SUN'); c = np.array(M['sunColor']); l.energy = c.max(); l.color = c / c.max(); l.angle = .012; o = bpy.data.objects.new('sun', l); o.rotation_euler = Vector((s[0], -s[2], s[1])).to_track_quat('Z', 'Y').to_euler(); S.collection.objects.link(o)
# ---- what the light is caught on
if AIR:
    nx, nz, ys = ex * 2, ez * 2, M['layers']; gx, gz, gy = np.meshgrid(np.arange(nx) - ex + .5, np.arange(nz) - ez + .5, ys, indexing='ij'); O = up(np.stack([gx.ravel(), gy.ravel(), gz.ravel()], 1)); n = len(O); aw = 1536; ah = -(-n * 6 // aw); size = (aw, ah)
    ax = [((1, 0, 0), (0, 1, 0), (0, 0, 1)), ((-1, 0, 0), (0, 0, 1), (0, 1, 0)), ((0, 1, 0), (0, 0, 1), (1, 0, 0)), ((0, -1, 0), (1, 0, 0), (0, 0, 1)), ((0, 0, 1), (1, 0, 0), (0, 1, 0)), ((0, 0, -1), (0, 1, 0), (1, 0, 0))]; VV, UU = [], []
    for j, (nn, a, b) in enumerate(ax):
        a, b, nn = np.array(a, float), np.array(b, float), np.array(nn, float); id_ = np.arange(n) * 6 + j; cx, cy = id_ % aw, id_ // aw
        for du, dv in [(-1, -1), (1, -1), (1, 1), (-1, 1)]: VV.append(O + nn * .02 + (a * du + b * dv) * .08); UU.append(np.stack([(cx + .5 + du * .4 + (du > 0) * -.1) / aw, (cy + .5 + dv * .45) / ah], 1))
    from mathutils import Vector  # points inside a crate or a tank see only its back sides
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); inside = np.zeros(n, bool); R = [Vector(v).normalized() for v in [(1, .1, .05), (-1, .07, .1), (.1, 1, .08), (.06, -1, .1), (.05, .1, 1)]]
    for j, o in enumerate(O.tolist()):
        if o[2] > 4 : continue
        b = 0
        for r in R:
            ok, _, nn, _, ob, _ = S.ray_cast(dg, o, r, distance=5)
            b += bool(ok and ob.name in ('kit', 'scifi', 'bag') and nn.dot(r) > 0)
        inside[j] = b >= 3
    np.save(D + '/inside.npy', inside); print('points inside things', inside.sum())
    V = np.stack(VV, 1).reshape(n, 6, 4, 3).reshape(-1, 3); U = np.stack(UU, 1).reshape(-1, 2); f = np.arange(n * 6)[:, None] * 4; T = np.concatenate([f + [0, 1, 2], f + [0, 2, 3]], 1).reshape(-1, 3); obj = mesh('air', V, T, [material('air', (.8, .8, .8))], U)
    for k in ['diffuse', 'glossy', 'transmission', 'shadow', 'volume_scatter']: setattr(obj, 'visible_' + k, False)
else: obj = solid; size = (W, H)
im = bpy.data.images.new('out', *size, alpha=False, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
for m in bpy.data.materials:
    for x in m.node_tree.nodes:
        if x.type == 'TEX_IMAGE' and x.image == target: x.image = im; m.node_tree.nodes.active = x
bpy.ops.object.select_all(action='DESELECT'); obj.select_set(True); bpy.context.view_layer.objects.active = obj; t0 = time.time()
bpy.ops.object.bake(type='DIFFUSE', pass_filter={'INDIRECT'} if LIGHT == 'sun' else {'DIRECT', 'INDIRECT'}, margin=0, use_clear=True)
a = np.empty(size[0] * size[1] * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(size[1], size[0], 4)[..., :3]; np.save(f'{D}/{WHAT}.npy', a); print(WHAT, 'done in', round(time.time() - t0), 's, mean', a.mean((0, 1)).round(4), 'max', a.max().round(2), flush=True)

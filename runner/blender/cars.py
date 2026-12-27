"""Turns the five Rust Bowl vehicles into light meshes for Kip Run: joined, simplified, shaded, with a far version of each.
Run:  python cars.py RAW_DIR ../assets/cars NAME...     RAW_DIR holds NAME.json: p, u, c (r g b, share of texture), i, part (one number per triangle; 0 body, 1-4 wheels, 5+ loose parts)."""
import bpy, json, sys, os, base64, numpy as np
from mathutils import Matrix
raw, out, names = sys.argv[1], sys.argv[2], sys.argv[3:]
# parts taken off when it stands about as a wreck, so there is a roof to run on; size [width, roof height, length] it is fitted to
CARS = {'fang': ([5, 6], [2.3, None, 4.6], 4400), 'hauler': ([5, 6], [2.36, 3.0, 5.85], 4200), 'quill': ([5], [2.3, None, 4.7], 4200), 'ripper': (None, [2.3, None, 4.7], 5200), 'scout': ([6], [2.2, None, 4.6], 4200)}
def b64(a): return base64.b64encode(a.tobytes()).decode()
def mesh(D, keep, tris, name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    P = np.array(D['p'], np.float32).reshape(-1, 3); U = np.array(D['u'], np.float32).reshape(-1, 2); C = np.array(D['c'], np.float32).reshape(-1, 4); I = np.array(D['i']).reshape(-1, 3); I = I[keep]
    me = bpy.data.meshes.new(name); me.from_pydata(P.tolist(), [], I.tolist()); ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    L = np.array([l.vertex_index for l in me.loops]); uv = me.uv_layers.new(name='u'); uv.data.foreach_set('uv', U[L].ravel()); col = me.color_attributes.new('c', 'FLOAT_COLOR', 'CORNER'); col.data.foreach_set('color', C[L].ravel())
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.0015); bpy.ops.object.mode_set(mode='OBJECT')
    n = len(me.polygons)
    if n > tris: m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = tris / n; m.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
    m = ob.modifiers.new('t', 'TRIANGULATE'); bpy.ops.object.modifier_apply(modifier='t'); bpy.ops.object.shade_smooth_by_angle(angle=1.)
    return ob
def shade(ob):  # soft shadow in the corners and underneath, kept per corner
    me = ob.data; me.color_attributes.new('ao', 'FLOAT_COLOR', 'CORNER'); me.color_attributes.active_color = me.color_attributes['ao']; s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 48; s.cycles.device = 'CPU'
    w = bpy.data.worlds.new('w'); s.world = w; w.light_settings.distance = 1.6; mat = bpy.data.materials.new('m'); me.materials.clear(); me.materials.append(mat)
    bpy.ops.mesh.primitive_plane_add(size=20, location=(0, 0, 0), rotation=(np.pi / 2, 0, 0)); pl = bpy.context.object; bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    s.render.bake.target = 'VERTEX_COLORS'; bpy.ops.object.bake(type='AO', target='VERTEX_COLORS'); bpy.data.objects.remove(pl); a = np.zeros(len(me.loops) * 4, np.float32); me.color_attributes['ao'].data.foreach_get('color', a); return a.reshape(-1, 4)[:, 0]
def pack(ob, S):
    me = ob.data; ao = shade(ob); n = len(me.loops); V = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3) @ np.diag(S).astype(np.float32); L = np.zeros(n, np.int32); me.loops.foreach_get('vertex_index', L); ao = (np.bincount(L, ao, len(me.vertices)) / np.maximum(1, np.bincount(L, minlength=len(me.vertices))))[L]
    N = np.array([l.vector[:] for l in me.corner_normals], np.float32) / np.array(S, np.float32); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
    U = np.zeros(n * 2, np.float32); me.uv_layers['u'].data.foreach_get('uv', U); U = U.reshape(-1, 2); C = np.zeros(n * 4, np.float32); me.color_attributes['c'].data.foreach_get('color', C); C = C.reshape(-1, 4)
    C[:, :3] = np.sqrt(np.clip(C[:, :3] / 1.8, 0, 1)); C[:, :3] *= np.sqrt(np.clip(.22 + .78 * ao ** .9, 0, 1))[:, None]   # stored as a square root: more steps in the dark
    row = np.concatenate([np.round(V[L] * 5000), np.round(U * 2048) * 2, np.round(N * 15) * 8, np.round(C * 42) * 6], 1).astype(np.int32); u, ix = np.unique(row, axis=0, return_inverse=True); u = u.astype(np.int32)
    return {'n': len(u), 'p': b64(u[:, :3].astype(np.int16)), 'u': b64(np.clip(u[:, 3:5], -32767, 32767).astype(np.int16)), 'N': b64(u[:, 5:8].astype(np.int8)), 'c': b64(u[:, 8:12].astype(np.uint8)), 'i': b64(ix.ravel().astype(np.uint16))}
for name in names:
    D = json.load(open(f'{raw}/{name}.json')); off, size, tris = CARS[name]; part = np.array(D['part']); P = np.array(D['p']).reshape(-1, 3); I = np.array(D['i']).reshape(-1, 3); cen = P[I].mean(1)
    print(name, 'parts', {int(k): [round(float(x), 2) for x in np.r_[P[I[part == k]].reshape(-1, 3).min(0), P[I[part == k]].reshape(-1, 3).max(0)]] for k in np.unique(part)})
    if off is None: off = [int(k) for k in np.unique(part) if k > 4 and P[I[part == k]].reshape(-1, 3)[:, 1].max() > 1.75]; print('   off', off)
    low = ~np.isin(part, off); res = {}
    B = P[I[low]].reshape(-1, 3); mid = B[np.abs(B[:, 2]) < 1.2]; roof = np.quantile(mid[:, 1], .985); print('   roof', round(float(roof), 2), 'box', B.min(0).round(2), B.max(0).round(2))
    S = [size[0] / np.ptp(B[:, 0]), (size[1] or 1.5) / roof, size[2] / np.ptp(B[:, 2])]; S[1] = S[1] if size[1] else max(.86, min(1.08, S[1])); print('   scale', [round(float(s), 2) for s in S])
    for tag, keep, t in [('wreck', low, tris), ('wreckFar', low, 900), ('full', part >= 0, tris), ('fullFar', part >= 0, 1000)]:
        ob = mesh(D, keep, t, name); res[tag] = pack(ob, S); print('  ', tag, len(ob.data.polygons), 'tris', res[tag]['n'], 'verts')
    res['roof'] = round(float(roof * S[1]), 3); json.dump(res, open(f'{out}/{name}.json', 'w'), separators=(',', ':')); print('  ', os.path.getsize(f'{out}/{name}.json') // 1024, 'KB')

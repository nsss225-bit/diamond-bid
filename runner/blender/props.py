"""Turns Poly Haven scans (CC0, polyhaven.com) into light props for Kip Run: simplified, with small textures that have their own soft shadows painted in.
Run:  python props.py RAW_DIR ../assets/props     RAW_DIR/NAME/NAME.gltf is each model as downloaded, 1k textures."""
import bpy, json, sys, os, base64, numpy as np
from PIL import Image
raw, out = sys.argv[1], sys.argv[2]; os.makedirs(out, exist_ok=True)
# name here: (asset, which mesh in it, triangles)
PROPS = {'trunk': ('dead_tree_trunk_02', None, 2400), 'roots': ('root_cluster_01', None, 1500), 'cliff': ('rock_face_01', None, 2200), 'crag': ('rock_face_02', None, 1500), 'barrier': ('concrete_road_barrier_02', None, 700), 'jerrycan': ('metal_jerrycan', None, 620), 'tin': ('can_rusted', None, 300), 'planks': ('modular_wooden_pier', 'planks', 420), 'frame': ('modular_wooden_pier', 'section_05', 900), 'trestle': ('modular_wooden_pier', 'section_04', 1300), 'lamp': ('caged_hanging_light', None, 900)}
SIZE = {'metal_jerrycan': 256, 'can_rusted': 256, 'caged_hanging_light': 256, 'concrete_road_barrier_02': 384}; BUMPY = ('dead_tree_trunk_02', 'rock_face_01', 'rock_face_02', 'modular_wooden_pier_planks')
b64 = lambda a: base64.b64encode(a.tobytes()).decode(); res = {}; done = set()
for name, (asset, part, tris) in PROPS.items():
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{raw}/{asset}/{asset}.gltf'); obs = [o for o in bpy.context.scene.objects if o.type == 'MESH' and (not part or o.name.split('.')[0].endswith(part))]; assert len(obs) == 1, [o.name for o in obs]
    ob = obs[0]; bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob; bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); me = ob.data
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.0002); bpy.ops.object.mode_set(mode='OBJECT'); n = len(me.polygons)
    if n > tris: m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = tris / n; m.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
    m = ob.modifiers.new('t', 'TRIANGULATE'); bpy.ops.object.modifier_apply(modifier='t'); bpy.ops.object.shade_smooth_by_angle(angle=.9)
    n = len(me.loops); V = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3); L = np.zeros(n, np.int32); me.loops.foreach_get('vertex_index', L); U = np.zeros(n * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', U); U = U.reshape(-1, 2); N = np.array([l.vector[:] for l in me.corner_normals], np.float32)
    lo, hi = V.min(0), V.max(0); V -= [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]]; yup = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1); k = 32000 / np.abs(V).max(); mi = np.array([p.material_index for p in me.polygons]).repeat(3); parts = []
    for i, mat in enumerate(me.materials):
        s = mi == i
        if not s.any(): continue
        tex = mat.name.split('.')[0]; row = np.concatenate([np.round(yup(V[L[s]]) * k), np.round(U[s] * 4096), np.round(yup(N[s]) * 20) * 6], 1).astype(np.int32); u, ix = np.unique(row, axis=0, return_inverse=True); assert len(u) < 65536 and np.abs(u[:, 3:5]).max() < 32767, (name, np.abs(u[:, 3:5]).max())
        parts.append({'m': tex, 'p': b64(u[:, :3].astype(np.int16)), 'u': b64(u[:, 3:5].astype(np.int16)), 'N': b64(u[:, 5:].astype(np.int8)), 'i': b64(ix.ravel().astype(np.uint16))})
        if tex in done: continue
        done.add(tex); f = lambda t: f'{raw}/{asset}/textures/{tex}_{t}_1k.jpg'; sz = SIZE.get(asset, 512); d = np.asarray(Image.open(f('diff')).convert('RGB').resize((sz, sz), Image.LANCZOS)).astype(np.float32); ao = np.asarray(Image.open(f('arm')).convert('RGB').resize((sz, sz), Image.LANCZOS)).astype(np.float32)[:, :, :1] / 255
        Image.fromarray(np.clip(d * (.35 + .65 * ao) , 0, 255).astype(np.uint8)).save(f'{out}/{tex}.jpg', quality=80, optimize=True)
        if tex in BUMPY: Image.open(f('nor_gl')).convert('RGB').resize((sz, sz), Image.LANCZOS).save(f'{out}/{tex}-n.jpg', quality=78, optimize=True)
    res[name] = {'k': float(k), 'parts': parts}; print('PROP', name, len(me.polygons), 'tris, size x y z', [round(float(v), 2) for v in yup((hi - lo)[None])[0]], [p['m'] for p in parts])
json.dump(res, open(f'{out}/props.json', 'w'), separators=(',', ':')); print('OUT', sum(os.path.getsize(f'{out}/{f}') for f in os.listdir(out)) // 1024, 'KB')

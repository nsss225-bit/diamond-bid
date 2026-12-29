"""Turns a Mixamo character (FBX, T-pose) into a runner that uses Kip's skeleton and moves.
python mixamo.py character.fbx ../assets/name.json [--look folder]
The result holds the character itself, so keep it out of public repositories: Mixamo's licence lets a game use it, not pass it on."""
import bpy, sys, os, math, base64
import numpy as np
from mathutils import Vector, Matrix
import kip_anim
src, out = sys.argv[1:3]; look = sys.argv[sys.argv.index('--look') + 1] if '--look' in sys.argv else None
D, C = bpy.data, bpy.context; bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=src)
rig = next(o for o in D.objects if o.type == 'ARMATURE'); parts = [o for o in D.objects if o.type == 'MESH']; rig.animation_data_clear(); [D.actions.remove(a) for a in list(D.actions)]; pb = {b.name.split(':')[-1]: b for b in rig.pose.bones}
for b in rig.pose.bones: b.matrix_basis.identity(); b.rotation_mode = 'QUATERNION'
upd = C.view_layer.update; upd(); W = lambda n: rig.matrix_world @ pb[n].head
# ---------- from the T-pose to the way Kip stands: arms down, fingers a little curled ----------
def aim(n, child, d):
    b = pb[n]; q = (W(child) - W(n)).rotation_difference(Vector(d)); m = rig.matrix_world @ b.matrix; p = m.translation.copy(); r = q.to_matrix().to_4x4() @ Matrix.Translation(-p) @ m; b.matrix = rig.matrix_world.inverted() @ Matrix.Translation(p) @ r; upd()
for k, s in (('Left', 1), ('Right', -1)):
    aim(k + 'Arm', k + 'ForeArm', (s * .27, .02, -.6)); aim(k + 'ForeArm', k + 'Hand', (s * .11, -.07, -.5)); aim(k + 'Hand', k + 'HandMiddle1', (s * .06, -.1, -.5))
    for f in ('Index', 'Middle', 'Ring', 'Pinky'):
        for i, a in ((1, 24), (2, 34), (3, 26)):
            n = f'{k}Hand{f}{i}'
            if n not in pb: continue
            b = pb[n]; m = rig.matrix_world @ b.matrix; p = m.translation.copy(); b.matrix = rig.matrix_world.inverted() @ Matrix.Translation(p) @ Matrix.Rotation(math.radians(s * a), 4, 'Y') @ Matrix.Translation(-p) @ m; upd()
J = {n: W(n) for n in pb}
# ---------- weights, gathered from all the small bones onto Kip's ----------
TO = {'Hips': 'hips', 'Spine': 'spine', 'Spine1': 'chest', 'Spine2': 'chest', 'Neck': 'neck', 'Head': 'head', 'HeadTop_End': 'head'}
for k, c in (('Left', 'L'), ('Right', 'R')): TO.update({k + 'Shoulder': 'chest', k + 'Arm': 'upperarm.' + c, k + 'ForeArm': 'forearm.' + c, k + 'UpLeg': 'thigh.' + c, k + 'Leg': 'shin.' + c, k + 'Foot': 'foot.' + c, k + 'ToeBase': 'toe.' + c, k + 'Toe_End': 'toe.' + c})
to = lambda n: TO.get(n) or ('hand.L' if n.startswith('LeftHand') else 'hand.R' if n.startswith('RightHand') else 'hips')
for o in parts:
    C.view_layer.objects.active = o; names = {g.index: to(g.name.split(':')[-1]) for g in o.vertex_groups}; w = [{} for _ in o.data.vertices]
    for v in o.data.vertices:
        for g in v.groups: n = names[g.group]; w[v.index][n] = w[v.index].get(n, 0) + g.weight
    if o.data.shape_keys: o.shape_key_clear()
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    o.data.transform(o.matrix_world); o.parent = None; o.matrix_world = Matrix(); o.vertex_groups.clear(); G = {}
    for i, q in enumerate(w):
        s = sum(q.values()) or 1
        for n, a in (q or {'hips': 1}).items(): G.setdefault(n, o.vertex_groups.new(name=n) if n not in G else None).add([i], a / s, 'REPLACE')
D.objects.remove(rig)
# ---------- size: 1.75 m, standing on the ground ----------
top = max(v.co.z for o in parts for v in o.data.vertices); low = min(v.co.z for o in parts for v in o.data.vertices); k = 1.75 / (top - low); M = Matrix.Scale(k, 4) @ Matrix.Translation((0, 0, -low))
for o in parts: o.data.transform(M)
J = {n: M @ p for n, p in J.items()}; topv = Vector((0, J['Head'].y, 1.75))
B = {'hips': (None, J['Hips'], J['Spine']), 'spine': ('hips', J['Spine'], J['Spine1']), 'chest': ('spine', J['Spine1'], J['Neck']), 'neck': ('chest', J['Neck'], J['Head']), 'head': ('neck', J['Head'], topv)}
for m, c in (('Left', 'L'), ('Right', 'R')): B.update({'upperarm.' + c: ('chest', J[m + 'Arm'], J[m + 'ForeArm']), 'forearm.' + c: ('upperarm.' + c, J[m + 'ForeArm'], J[m + 'Hand']), 'hand.' + c: ('forearm.' + c, J[m + 'Hand'], J[m + 'HandMiddle1']), 'thigh.' + c: ('hips', J[m + 'UpLeg'], J[m + 'Leg']), 'shin.' + c: ('thigh.' + c, J[m + 'Leg'], J[m + 'Foot']), 'foot.' + c: ('shin.' + c, J[m + 'Foot'], J[m + 'ToeBase']), 'toe.' + c: ('foot.' + c, J[m + 'ToeBase'], J[m + 'Toe_End'])})
ad = D.armatures.new('Runner'); rig = D.objects.new('Runner', ad); C.collection.objects.link(rig); C.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT')
for n, (p, a, b) in B.items():
    e = ad.edit_bones.new(n); e.head, e.tail = a, b
    if p: e.parent = ad.edit_bones[p]
bpy.ops.object.mode_set(mode='OBJECT')
# ---------- fewer triangles where nobody will see them, smaller pictures ----------
for o in parts:
    n = o.name.lower(); r = .35 if 'eye' in n and 'lash' not in n else .7 if 'body' in n or 'face' in n else 1
    if r < 1: C.view_layer.objects.active = o; m = o.modifiers.new('d', 'DECIMATE'); m.ratio = r; bpy.ops.object.modifier_apply(modifier='d')
def pic(im, size): a = np.empty(im.size[0] * im.size[1] * 4, 'f'); im.pixels.foreach_get(a); a = a.reshape(im.size[1], im.size[0], 4); f = max(1, im.size[0] // size); return a[:a.shape[0] // f * f, :a.shape[1] // f * f].reshape(a.shape[0] // f, f, a.shape[1] // f, f, 4).mean((1, 3))
for mat in {m for o in parts for m in o.data.materials}:
    nt = mat.node_tree; col = alp = None
    for l in nt.links:
        if l.from_node.type == 'TEX_IMAGE' and l.to_socket.name == 'Base Color': col = l.from_node.image
        if l.from_node.type == 'TEX_IMAGE' and l.to_socket.name == 'Alpha': alp = (l.from_node.image, l.from_socket.name)
    a = pic(col, 1024 if alp else 2048)
    if alp:
        q = pic(alp[0], 1024); a[..., 3] = q[..., 3] if alp[1] == 'Alpha' and q[..., 3].min() < .9 else q[..., 0]; mat.name = 'hair'
        rgb = a[..., :3]; solid = a[..., 3] > .5; rgb[~solid] = rgb[solid].mean(0) * .6 + rgb[~solid] * .4  # no pale fringes round the strands
    im = D.images.new(mat.name, a.shape[1], a.shape[0], alpha=bool(alp)); im.pixels.foreach_set(a.astype('f').ravel()); im.update(); im.filepath_raw = os.path.join('/tmp', mat.name + ('.png' if alp else '.jpg')); im.file_format = 'PNG' if alp else 'JPEG'; im.save(quality=88); im = D.images.load(im.filepath_raw); im.pack()
    nt.nodes.clear(); o = nt.nodes.new('ShaderNodeOutputMaterial'); bs = nt.nodes.new('ShaderNodeBsdfPrincipled'); tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = im; bs.inputs['Roughness'].default_value = .7; nt.links.new(tx.outputs[0], bs.inputs['Base Color']); nt.links.new(bs.outputs[0], o.inputs[0])
    if alp: nt.links.new(tx.outputs[1], bs.inputs['Alpha'])
bpy.ops.object.select_all(action='DESELECT')
for o in parts: o.select_set(True)
C.view_layer.objects.active = parts[0]; bpy.ops.object.join(); body = C.object; body.name = 'RunnerBody'; md = body.modifiers.new('Armature', 'ARMATURE'); md.object = rig; body.parent = rig
print('TRIS', sum(len(p.vertices) - 2 for p in body.data.polygons), 'LEG', J['LeftUpLeg'].z)
# ---------- Kip's moves, sized to longer legs; then set each one down on the ground ----------
C.view_layer.objects.active = rig; K = 1.75 / 4.92 * J['LeftUpLeg'].z / (1.95 * 1.75 / 4.92); clips = kip_anim.animate(rig, K); sc = C.scene; dg = C.evaluated_depsgraph_get()
def lowest():
    e = body.evaluated_get(C.evaluated_depsgraph_get()); me = e.to_mesh(); a = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', a); e.to_mesh_clear(); return float(a[2::3].min())
for n, T in clips.items():
    act = D.actions[n]; rig.animation_data.action = act
    if hasattr(rig.animation_data, 'action_slot') and act.slots: rig.animation_data.action_slot = act.slots[0]
    L = []
    for f in range(0, T + 1, max(1, T // 16)): sc.frame_set(f); L.append(lowest())
    fix = -min(L) if n in ('Run', 'Idle', 'Wave', 'Trip', 'Roll', 'Cheer') else 0; print(n, 'lowest %.3f highest-low %.3f' % (min(L), max(L)), 'moved %.3f' % fix)
    if fix:
        d = rig.pose.bones['hips'].bone.matrix_local.to_quaternion().inverted() @ Vector((0, 0, fix))
        for c in act.fcurves:
            if c.data_path.endswith('location'):
                for p in c.keyframe_points: p.co.y += d[c.array_index]; p.handle_left.y += d[c.array_index]; p.handle_right.y += d[c.array_index]
if look:
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 10; sc.render.resolution_x = 360; sc.render.resolution_y = 460; sc.view_settings.view_transform = 'Standard'; w = D.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.75, .8, .85, 1)
    s = D.objects.new('s', D.lights.new('s', 'SUN')); s.data.energy = 2.5; s.rotation_euler = (.8, .2, .5); sc.collection.objects.link(s); bpy.ops.mesh.primitive_plane_add(size=9); cam = D.objects.new('c', D.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
    for i, (n, t, a) in enumerate([('Idle', 0, 0), ('Wave', .5, 0), ('Run', .1, 65), ('Run', .35, 65), ('Run', .6, 180), ('Jump', .4, 65), ('Roll', .45, 65), ('Glide', .3, 150), ('Trip', .5, 180), ('Cheer', .3, 0)]):
        act = D.actions[n]; rig.animation_data.action = act; rig.animation_data.action_slot = act.slots[0]; sc.frame_set(round(clips[n] * t)); r = math.radians(a - 90); cam.location = (math.cos(r) * 4.6, math.sin(r) * 4.6, 1.5); cam.rotation_euler = (math.radians(82), 0, math.radians(a)); sc.render.filepath = os.path.join(look, 'p%d.png' % i); bpy.ops.render.render(write_still=True)
    for n in ('s', 'c', 'Plane'): D.objects.remove(D.objects[n])
rig.animation_data.action = None
for b in rig.pose.bones: b.matrix_basis.identity()
glb = os.path.abspath(os.path.splitext(out)[0] + '.glb'); bpy.ops.object.select_all(action='DESELECT'); rig.select_set(True); body.select_set(True)
bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', use_selection=True, export_animation_mode='ACTIONS', export_image_format='AUTO', export_jpeg_quality=88, export_yup=True, export_force_sampling=True, export_optimize_animation_size=True)
open(out, 'w').write('{"glb":"' + base64.b64encode(open(glb, 'rb').read()).decode() + '"}'); os.remove(glb); print('OUT', os.path.getsize(out) // 1024, 'KB')

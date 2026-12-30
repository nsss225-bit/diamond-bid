"""Turnaround and pose pictures, to compare with the reference sheet."""
import bpy, math, os
from mathutils import Vector
def render(rig, body, out, clips, only=None):
    sc = bpy.context.scene; sc.cycles.samples = 24; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = 420, 620; sc.view_settings.view_transform = 'Standard'
    w = sc.world; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.75, .8, .86, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .75
    l = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); l.data.energy = 2.6; l.data.angle = .2; bpy.context.collection.objects.link(l)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.type = 'ORTHO'; bpy.context.collection.objects.link(cam); sc.camera = cam
    def shot(name, ang, act=None, t=0, scale=2.05, z=.88, up=0):
        if only and name.split('_')[-1] not in only: return
        rig.animation_data.action = bpy.data.actions.get(act) if act else None
        if not act:
            for b in rig.pose.bones: b.matrix_basis.identity()
        sc.frame_set(round(t * clips[act]) if act else 0); a = math.radians(ang); d = Vector((math.sin(a) * math.cos(up), -math.cos(a) * math.cos(up), math.sin(up))); cam.data.ortho_scale = scale; cam.location = Vector((0, 0, z)) + d * 6; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        l.rotation_euler = (-(d + Vector((math.cos(a) * -.6, math.sin(a) * -.6, .9)))).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = os.path.join(out, name + '.png'); bpy.ops.render.render(write_still=True)
    for n, a in (('a_front', 0), ('b_front34', 35), ('c_side', 90), ('d_back', 180), ('e_back34', 145)): shot(n, a)
    K = body.data.shape_keys.key_blocks
    for n, v in (('neutral', {}), ('blink', {'blink': 1}), ('smile', {'smile': 1, 'open': .35}), ('fear', {'wide': 1, 'worry': 1, 'open': .8}), ('look', {'lookX': 1}), ('up', {'lookY': 1})):
        for k in K: k.value = v.get(k.name, 0)
        shot('f_%s_face' % n, 14, scale=.75, z=1.48)
    for k in K: k.value = 0
    for i, (n, a, act, t) in enumerate([('run0', 90, 'Run', .0), ('run1', 90, 'Run', .25), ('run2', 40, 'Run', .75), ('jump', 60, 'Jump', .45), ('roll', 90, 'Roll', .4), ('glide', 90, 'Glide', .2), ('crash', 40, 'Crash', .9), ('wave', 0, 'Wave', .5), ('cheer', 10, 'Cheer', .25), ('vault', 40, 'Vault', .5), ('slide', 90, 'Slide', .5), ('land', 60, 'Land', .2), ('bound', 90, 'Bound', .1), ('slip', 40, 'Slip', .45)]): shot('p%d_%s' % (i, n), a, act, t, 2.4)

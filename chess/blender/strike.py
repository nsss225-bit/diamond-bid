"""Keyframes one piece striking another in the set made by build_set.py (24 fps).

    python strike.py set.blend White_Knight Dark_Pawn [--out clash.blend] [--frames folder]

Same beats as js/duel3d.js: idle 1, wind-up 11, clash 19, hit-stop to 23, knockback 33, settle 43.
"""
import bpy, math, sys, os

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
opt = lambda k: argv[argv.index(k) + 1] if k in argv else None

def curves(obj):
    act = obj.animation_data and obj.animation_data.action
    if not act: return []
    if hasattr(act, "fcurves"): return act.fcurves  # up to Blender 4.x
    slot = obj.animation_data.action_slot  # 5.0 and later keep curves in layers
    return [c for l in act.layers for s in l.strips for b in [s.channelbag(slot)] if b for c in b.fcurves]

def keyframe_transform(obj, frame, loc=None, rot_deg=None, scale=None, interp="BEZIER"):
    for path, v in (("location", loc), ("rotation_euler", rot_deg and tuple(math.radians(a) for a in rot_deg)), ("scale", scale)):
        if v is not None:
            setattr(obj, path, v); obj.keyframe_insert(data_path=path, frame=frame)
    for c in curves(obj):
        for k in c.keyframe_points:
            if k.co.x == frame: k.interpolation = interp

def animate_strike(attacker_name, defender_name, start_frame=1):
    get = bpy.data.objects.get
    a, d, arc = get(f"{attacker_name}_Root"), get(f"{defender_name}_Root"), get(f"{attacker_name}_StrikeArc")
    if not a or not d:
        print(f"Missing objects: {attacker_name}_Root or {defender_name}_Root"); return
    A, D = a.location.copy(), d.location.copy(); v = (D - A).normalized()
    # Figures face -Y, so turn each to look at the other; leaning forward is then +X.
    ya = math.degrees(math.atan2(v.x, -v.y)); yd = ya + 180
    clash, back = D - v * 1.25, D + v * 1.4; f = start_frame
    keyframe_transform(a, f, A, (0, 0, ya), (1, 1, 1)); keyframe_transform(d, f, D, (0, 0, yd), (1, 1, 1))
    keyframe_transform(a, f + 10, A - v * .45, (-14, 0, ya), (1.08, 1.08, .88))
    keyframe_transform(a, f + 18, clash, (24, 0, ya), (.92, 1.18, .96), "CONSTANT")  # hit-stop: held for 4 frames
    keyframe_transform(a, f + 22, clash, (24, 0, ya), (1, 1, 1))
    if arc:
        for k, s in ((0, (.01,) * 3), (17, (.01,) * 3), (19, (1.65,) * 3), (26, (2.3, 2.3, .05)), (28, (.01,) * 3)): keyframe_transform(arc, f + k, scale=s, interp="CONSTANT" if k == 17 else "BEZIER")
    keyframe_transform(d, f + 18, D, (0, 0, yd), (1, 1, 1)); keyframe_transform(d, f + 22, D + v * .15, (-18, 6, yd), (.85, 1.15, .9)); keyframe_transform(d, f + 32, back, (-78, 12, yd), (1, 1, 1))
    keyframe_transform(a, f + 30, clash + v * .35, (8, 0, ya), (1, 1, 1)); keyframe_transform(a, f + 42, D, (0, 0, ya), (1, 1, 1))

if __name__ == "__main__":
    bpy.ops.wm.open_mainfile(filepath=os.path.abspath(argv[0]))
    sc = bpy.context.scene; sc.render.fps, sc.frame_start, sc.frame_end = 24, 1, 48
    animate_strike(argv[1], argv[2]); sc.frame_set(1)
    if opt("--out"): bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(opt("--out")), compress=True)

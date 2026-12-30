"""Kip's moves. Poses are written as turns about the body's own axes while he stands facing you:
x tips forward (+) or back (-), y rolls sideways, z twists. They are converted into each bone's own space here."""
import bpy, math
from mathutils import Euler, Quaternion, Vector
FPS = 30
S = lambda a: math.sin(a * 2 * math.pi)

def animate(rig, K):
    bpy.context.scene.render.fps = FPS; rest = {b.name: b.bone.matrix_local.to_quaternion() for b in rig.pose.bones}; done = {}
    rig.animation_data_create()
    for b in rig.pose.bones: b.rotation_mode = 'QUATERNION'
    def clip(name, seconds, fn, step=2):
        act = bpy.data.actions.new(name); rig.animation_data.action = act; n = round(seconds * FPS); last = {}
        for f in sorted({*range(0, n + 1, step), n}):
            pose = fn(f / n)
            for b in rig.pose.bones:
                r = pose.get(b.name, (0, 0, 0)); q = Euler([math.radians(v) for v in r], 'XYZ').to_quaternion(); R = rest[b.name]; q = R.inverted() @ q @ R
                if b.name in last: q.make_compatible(last[b.name])
                last[b.name] = q; b.rotation_quaternion = q; b.keyframe_insert('rotation_quaternion', frame=f)
            h = rig.pose.bones['hips']; m = Vector(pose.get('move', (0, 0, 0))) * K; h.location = rest['hips'].inverted() @ m; h.keyframe_insert('location', frame=f)
        act.use_fake_user = True; done[name] = n; return act
    def tail(p, base, wave=12, t=0.0, side=0.0, lag=.12):
        for i in range(6): p['tail%d' % i] = (base[i] if isinstance(base, (list, tuple)) else base, 0, side * S(t - i * lag) * wave)
        return p

    # x > 0 tips a thing that points UP towards his front; legs, arms and tail point down, so forward for them is negative
    def run(t):
        p = {}; bob = abs(S(t)) # two steps a cycle
        for k, ph in (('L', 0.0), ('R', .5)):
            a = t + ph; s = S(a); thigh = -18 - 50 * s; swing = max(0, S(a - .27)); knee = 14 + 92 * swing ** 1.3
            p['thigh.' + k] = (thigh, 0, 0); p['shin.' + k] = (knee, 0, 0); p['foot.' + k] = (-6 + 26 * max(0, S(a + .5)), 0, 0); p['toe.' + k] = (-22 * max(0, S(a + .45)), 0, 0)
            m = 1 if k == 'L' else -1; o = S(a + .5); p['upperarm.' + k] = (8 - 52 * o, 24 * -m, 0); p['forearm.' + k] = (-82 - 22 * o, 0, -14 * m); p['hand.' + k] = (-8, 0, 0)
        p['move'] = (0, 0, -.14 + .25 * bob); tw = S(t); p['hips'] = (12, 0, 9 * tw); p['spine'] = (6, 0, -9 * tw); p['chest'] = (4, 2.5 * tw, -11 * tw); p['neck'] = (-8, 0, 5 * tw); p['head'] = (-12 + 2 * S(2 * t), -2 * tw, 6 * tw)
        return tail(p, [58, 8, -10, -4, 12, 10], 11, t, 1)
    clip('Run', .56, run, 1)
    def idle(t):
        b = S(t); p = {'move': (0, 0, .015 * b - .03), 'spine': (1.5 * b, 0, 0), 'chest': (2 * b, 0, 0), 'head': (-2 * b, 4 * S(t + .2), 9 * S(t))}
        for k, m in (('L', 1), ('R', -1)): p['upperarm.' + k] = (-3 * b, -6 * m, 0); p['forearm.' + k] = (-14 - 4 * b, 0, 0); p['thigh.' + k] = (-4, -2 * m, 0); p['shin.' + k] = (7, 0, 0); p['foot.' + k] = (-3, 0, 0)
        return tail(p, [5, 0, 0, 0, 0, 0], 13, t, 1)
    clip('Idle', 3, idle, 3)
    def wave(t):
        w = math.sin(math.pi * min(1, max(0, t))) ** .35; p = idle(t); s = S(t * 4)
        p['upperarm.L'] = (-16 * w, -112 * w, 0); p['forearm.L'] = (-14, (-22 + 26 * s) * w, 0); p['hand.L'] = (0, 14 * s * w, 0); p['chest'] = (0, -5 * w, 0); p['head'] = (-4 * w, 9 * w, 0); return p
    clip('Wave', 2, wave)
    def jump(t):  # one leg tucked, arms up, then legs reach for the ground
        u = min(1, t / .28); u = u * u * (3 - 2 * u); d = max(0, (t - .6) / .4)
        p = {'hips': (8, 0, 0), 'spine': (4, 0, 0), 'head': (-14 + 18 * d, 0, 0), 'thigh.L': (-82 * u + 42 * d, 0, 0), 'shin.L': (88 * u - 62 * d, 0, 0), 'thigh.R': (10 - 36 * d, 0, 0), 'shin.R': (62 * u - 40 * d, 0, 0), 'foot.L': (18, 0, 0), 'foot.R': (28 - 20 * d, 0, 0),
             'upperarm.L': (-70 * u + 40 * d, -70 * u, 0), 'upperarm.R': (-40 * u + 10 * d, 88 * u, 0), 'forearm.L': (-45, 0, 0), 'forearm.R': (-38, 0, 0)}
        return tail(p, [70 * u, 14, 6, -10, -14, -10], 6, t, 1)
    clip('Jump', .68, jump)
    def roll(t):  # a somersault: the ball turns about the middle of the back
        w = min(1, t / .14, (1 - t) / .16); w = w * w * (3 - 2 * w); a = 360 * (t * t * (3 - 2 * t) * .5 + t * .5); r = math.radians(a); y0, z0 = -.42, .42  # from the hips to the middle of the ball
        p = {'hips': (a, 0, 0), 'move': (0, -(y0 * math.cos(r) - z0 * math.sin(r)) * w, (.98 - (y0 * math.sin(r) + z0 * math.cos(r)) - 2.0) * w), 'spine': (34 * w, 0, 0), 'chest': (38 * w, 0, 0), 'neck': (22 * w, 0, 0), 'head': (26 * w, 0, 0)}
        for k, m in (('L', 1), ('R', -1)): p['thigh.' + k] = (-122 * w, 0, 0); p['shin.' + k] = (128 * w, 0, 0); p['foot.' + k] = (10 * w, 0, 0); p['upperarm.' + k] = (-66 * w, 8 * m * w, 0); p['forearm.' + k] = (-78 * w, 0, -26 * m * w)
        return tail(p, [-30 * w, -28 * w, -28 * w, -24 * w, -10, 0], 0)
    clip('Roll', .6, roll, 1)
    def glide(t):  # belly down under the leaf wings
        b = S(t); p = {'hips': (66 + 2 * b, 3 * S(t + .3), 0), 'move': (0, 0, .06 * b), 'chest': (-8, 0, 0), 'neck': (-22, 0, 0), 'head': (-34, 0, 5 * b)}
        for k, m in (('L', 1), ('R', -1)): p['upperarm.' + k] = (0, -62 * m + 4 * b * m, 0); p['forearm.' + k] = (0, -6 * m, 0); p['thigh.' + k] = (8 + 9 * b * m, -5 * m, 0); p['shin.' + k] = (16 - 9 * b * m, 0, 0); p['foot.' + k] = (42, 0, 0)
        return tail(p, [28, 10, 5, -8, -12, -12], 14, t, 1)
    clip('Glide', 1.2, glide)
    def trip(t):
        w = math.sin(math.pi * t); s = S(t * 2); p = run(t * 2 % 1)
        p['hips'] = (24 * w + 8, 12 * s * w, 0); p['chest'] = (14 * w, 0, 14 * s * w)
        for k, m in (('L', 1), ('R', -1)): p['upperarm.' + k] = (-30 * w, (-85 + 24 * s * m) * m * w, 0); p['forearm.' + k] = (-30, 0, 0)
        return p
    clip('Trip', .6, trip)
    def crash(t):  # hits it, sits down hard, stars
        a = min(1, t / .22); a = a * a * (3 - 2 * a); b = min(1, max(0, (t - .12) / .3)); b = 1 - (1 - b) ** 2; j = math.sin(min(1, max(0, (t - .42) / .2)) * math.pi) * .12; s = S(t * 2) * (t > .5)
        p = {'hips': (-26 * a + 8 * b, 0, 0), 'move': (0, .55 * b, -1.52 * b + j), 'spine': (-6 + 14 * b, 0, 0), 'chest': (12 * b, 0, 0), 'head': (-34 * a * (1 - b) + 6 * b, 12 * s, 8 * s)}
        for k, m in (('L', 1), ('R', -1)): p['thigh.' + k] = (-76 * b - 10 * a, -20 * m * b, 0); p['shin.' + k] = (12 * b, 0, 0); p['foot.' + k] = (-10 * b, 0, 0); p['upperarm.' + k] = (-90 * a * (1 - b) + 32 * b, -50 * m * a * (1 - b) - 16 * m * b, 0); p['forearm.' + k] = (-20, 0, 0)
        return tail(p, [44 * b, 30 * b, 10, 0, 0, 0], 8, t, 1)
    clip('Crash', 1.1, crash)
    def cheer(t):
        h = abs(S(t)); p = {'move': (0, 0, .5 * h - .12), 'head': (-10, 6 * S(t), 0), 'chest': (-4, 0, 0)}
        for k, m in (('L', 1), ('R', -1)): p['upperarm.' + k] = (-12, (-122 - 12 * S(2 * t)) * m, 0); p['forearm.' + k] = (-10, -8 * m, 0); p['thigh.' + k] = (-36 * h, -8 * m, 0); p['shin.' + k] = (64 * h, 0, 0); p['foot.' + k] = (18 * h, 0, 0)
        return tail(p, [20, 5, 0, 0, 0, 0], 16, t, 1)
    clip('Cheer', 1.0, cheer)
    ease = lambda v: (lambda q: q * q * (3 - 2 * q))(min(1, max(0, v)))
    def vault(t):  # right hand on the log, both legs swung over to his left; he is above it at t = .5
        w = ease(t / .3) * ease((1 - t) / .32); d = ease((t - .55) / .45)
        p = {'hips': (26 * w + 8, -40 * w, 14 * w), 'move': (0, 0, -.45 * w), 'spine': (10 * w, 8 * w, 0), 'chest': (6 * w, 10 * w, -12 * w), 'neck': (-10 * w, 8 * w, 0), 'head': (-20 * w, 16 * w, 0),
             'thigh.L': (-78 * w - 22 * d, -16 * w, 0), 'shin.L': (46 * w + 14 * d, 0, 0), 'thigh.R': (-62 * w + 20 * d, -8 * w, 0), 'shin.R': (84 * w + 10, 0, 0), 'foot.L': (16 * w, 0, 0), 'foot.R': (24 * w, 0, 0),
             'upperarm.R': (-22 * w, 36 * w, 0), 'forearm.R': (-6, 0, 0), 'hand.R': (-34 * w, 0, 0), 'upperarm.L': (18 * w - 20 * (1 - w), -78 * w, 0), 'forearm.L': (-34, 0, 0)}
        return tail(p, [40 * w, 18 * w, 0, -10, -10, 0], 10, t, 1)
    clip('Vault', .68, vault, 1)
    def slide(t):  # down on one hip, leading leg straight, a hand dragging behind
        w = ease(t / .2) * ease((1 - t) / .24); j = math.sin(t * 60) * w
        p = {'hips': (-58 * w + 6 * (1 - w), 9 * w + j, 8 * w), 'move': (0, .3 * w, -1.5 * w), 'spine': (16 * w, 0, 0), 'chest': (14 * w, 0, -10 * w), 'neck': (16 * w, 0, 0), 'head': (18 * w, 0, 6 * w),
             'thigh.L': (-30 * w, -5 * w, 0), 'shin.L': (8 * w, 0, 0), 'foot.L': (-14 * w, 0, 0), 'thigh.R': (-66 * w, 12 * w, 0), 'shin.R': (104 * w, 0, 0), 'foot.R': (8 * w, 0, 0),
             'upperarm.R': (62 * w, 30 * w, 0), 'forearm.R': (-14, 0, 0), 'hand.R': (30 * w, 0, 0), 'upperarm.L': (-62 * w, -34 * w, 0), 'forearm.L': (-44, 0, 0)}
        return tail(p, [-20 * w, -30 * w, -30 * w, -10 * w, 0, 0], 4, t, 1)
    clip('Slide', .62, slide, 1)
    def land(t):  # a long drop: right down into the knees, one hand on the ground, then driving out of it
        w = ease(t / .16) * ease((1 - t) / .72); p = run(t * .5 % 1)
        q = {'hips': (38, 0, 8), 'move': (0, 0, -1.02), 'spine': (20, 0, 0), 'chest': (10, 0, -14), 'neck': (-14, 0, 0), 'head': (-34, 0, 6), 'thigh.L': (-122, -10, 0), 'shin.L': (112, 0, 0), 'foot.L': (-26, 0, 0), 'thigh.R': (-74, 12, 0), 'shin.R': (124, 0, 0), 'foot.R': (4, 0, 0), 'toe.R': (-20, 0, 0),
             'upperarm.R': (-70, 14, 0), 'forearm.R': (-10, 0, 0), 'hand.R': (-20, 0, 0), 'upperarm.L': (50, -46, 0), 'forearm.L': (-30, 0, 0)}
        for k in q: a = p.get(k, (0, 0, 0)); p[k] = tuple(a[i] * (1 - w) + q[k][i] * w for i in range(3))
        return p
    clip('Land', .46, land, 1)
    def bound(t):  # over a bonnet on all fours, the way a monkey would
        s = S(t); p = {'hips': (68 + 7 * s, 0, 0), 'move': (0, 0, -1.0 + .18 * S(t + .3)), 'spine': (6 - 10 * s, 0, 0), 'chest': (4 - 8 * s, 0, 0), 'neck': (-24, 0, 0), 'head': (-40, 0, 0)}
        for k, m, ph in (('L', 1, 0.0), ('R', -1, .12)):
            a = S(t + ph); b = S(t + ph + .5); p['upperarm.' + k] = (-66 + 40 * a, -8 * m, 0); p['forearm.' + k] = (-16 - 26 * max(0, S(t + ph + .75)), 0, 0); p['hand.' + k] = (-24 + 20 * a, 0, 0)
            p['thigh.' + k] = (-84 + 42 * b, -7 * m, 0); p['shin.' + k] = (58 + 34 * max(0, S(t + ph + .2)), 0, 0); p['foot.' + k] = (-10, 0, 0)
        return tail(p, [30, 26, 14, 0, -14, -14], 9, t, 1)
    clip('Bound', .42, bound, 1)
    def slip(t):  # the mud takes his feet: he sits back, arms going round, and saves it
        w = math.sin(math.pi * min(1, t * 1.02)) ** .8; s = S(t * 1.5); p = run(t * .9 % 1)
        q = {'hips': (-20, 12 * s, 10 * s), 'move': (0, .2, -.5), 'spine': (12, -10 * s, 0), 'chest': (10, -8 * s, -14 * s), 'head': (4, 0, 0), 'thigh.L': (-58, -14, 0), 'shin.L': (34, 0, 0), 'foot.L': (6, 0, 0), 'thigh.R': (-14, 20, 0), 'shin.R': (62, 0, 0),
             'upperarm.L': (-30 + 40 * s, -92, 0), 'forearm.L': (-24, 0, 0), 'upperarm.R': (-30 - 40 * s, 92, 0), 'forearm.R': (-24, 0, 0)}
        for k in q: a = p.get(k, (0, 0, 0)); p[k] = tuple(a[i] * (1 - w) + q[k][i] * w for i in range(3))
        return p
    clip('Slip', .52, slip, 1)
    return done

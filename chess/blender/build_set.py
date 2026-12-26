"""Builds the 12 fighters of the chess set in Blender and exports each piece for the game.

    python build_set.py [--blend set.blend] [--sheet sheet.png] [--json ../models] [--glb folder] [--only White_King,...] [--detail 0.5]

Needs `pip install bpy`; it also runs in Blender's Scripting tab. It grew out of the Chess_Anime_Set blockout:
same collections, roots, materials, roster and heights, with the proxies replaced by modelled parts.
Every figure faces -Y. Joints are empties (Hips, Torso, Head, ArmR, ForeR, …) that the game rotates;
their names are what js/duel3d.js looks for.
"""
import bpy, bmesh, math, sys, os, json
from mathutils import Vector, Matrix
from math import sin, cos, pi, radians

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
opt = lambda k, d=None: argv[argv.index(k) + 1] if k in argv else d

DETAIL = float(opt("--detail", 1))  # under 1: fewer sides on everything round, for figures seen small
few = lambda n, low: n if n <= low else max(low, round(n * DETAIL))

bpy.ops.wm.read_factory_settings(use_empty=True)
root = bpy.data.collections.new("Chess_Anime_Set")
bpy.context.scene.collection.children.link(root)

def mat(name, color, metallic=0.15, roughness=0.35, emission=(0, 0, 0), strength=0.0, two=False):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (*color, 1); b.inputs["Metallic"].default_value = metallic; b.inputs["Roughness"].default_value = roughness
    b.inputs["Emission Color"].default_value = (*emission, 1); b.inputs["Emission Strength"].default_value = strength
    m.use_backface_culling = not two
    return m

M = {
    "White": dict(
        armor=mat("White_Armor", (.94, .92, .88), .25, .28), accent=mat("White_Gold", (.92, .62, .20), .8, .28),
        fx=mat("White_FX", (1, .92, .65), emission=(1, .85, .45), strength=2), cloth=mat("White_Cloth", (.90, .88, .86), 0, .8, two=True),
        lining=mat("White_Lining", (.42, .43, .52), 0, .85, two=True), under=mat("White_Under", (.16, .11, .09), .1, .7),
        skin=mat("White_Skin", (.95, .68, .52), 0, .6), hair=mat("White_Hair", (.90, .56, .16), 0, .5), eye=mat("White_Eye", (.05, .10, .22), 0, .2),
        beast=mat("White_Beast", (.88, .88, .92), 0, .6), mane=mat("White_Mane", (.66, .68, .78), 0, .6), blade=mat("White_Blade", (.86, .90, .97), .7, .18)),
    "Dark": dict(
        armor=mat("Dark_Armor", (.075, .07, .105), .45, .34), accent=mat("Dark_Trim", (.30, .12, .55), .6, .3),
        fx=mat("Dark_Violet", (.58, .25, .95), emission=(.50, .12, 1), strength=1.1), cloth=mat("Dark_Cloth", (.05, .04, .075), 0, .8, two=True),
        lining=mat("Dark_Lining", (.30, .05, .22), 0, .8, two=True), under=mat("Dark_Under", (.03, .028, .04), .1, .7),
        skin=mat("Dark_Skin", (.86, .74, .80), 0, .6), hair=mat("Dark_Hair", (.035, .025, .06), 0, .42), eye=mat("Dark_Eye", (.55, .12, .95), emission=(.5, .1, 1), strength=1),
        beast=mat("Dark_Beast", (.05, .048, .07), .2, .5), mane=mat("Dark_Mane", (.12, .06, .2), 0, .6), blade=mat("Dark_Blade", (.40, .30, .62), .75, .22)),
}
MWHITE = mat("Eye_White", (.97, .97, 1), 0, .3)

# (role, figure height, pedestal radius), as in the blockout
PIECES = [("King", 2.35, .62), ("Queen", 2.15, .58), ("Bishop", 2.05, .54), ("Knight", 2.0, .66), ("Rook", 1.95, .68), ("Pawn", 1.45, .48)]

# ---------------------------------------------------------------- mesh building
class Part:
    """Geometry that moves with one joint. Coordinates are figure units (1 = figure height), measured from the ground."""
    def __init__(self, fig, name, at=(0, 0, 0), parent=None):
        self.fig, self.name, self.at, self.bm, self.mats = fig, name, Vector(at), bmesh.new(), []
        self.empty = bpy.data.objects.new(f"{fig.id}_{name}", None); self.empty.empty_display_size = .06
        fig.col.objects.link(self.empty)
        up = parent.at if parent else Vector()
        self.empty.parent = parent.empty if parent else fig.root
        self.empty.location = (self.at - up) * fig.s if parent else self.at * fig.s
        fig.parts[name] = self

    def slot(self, m):
        m = self.fig.m[m] if isinstance(m, str) else m
        if m not in self.mats: self.mats.append(m)
        return self.mats.index(m)

    def grid(self, rows, m, closed=True, caps=True):
        """Skins a list of rings (lists of points)."""
        i, bm = self.slot(m), self.bm
        vs = [[bm.verts.new((Vector(p) - self.at) * self.fig.s) for p in r] for r in rows]
        n, out = len(rows[0]), []
        for a, b in zip(vs, vs[1:]):
            for k in range(n if closed else n - 1):
                q = [a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]]
                out.append(bm.faces.new(q))
        if closed and caps:
            out.append(bm.faces.new(vs[0][::-1])); out.append(bm.faces.new(vs[-1]))
        for f in out: f.material_index = i; f.smooth = True
        return self

    def lathe(self, prof, m, at=(0, 0, 0), axis=(0, 0, 1), sx=1, sy=1, n=18, spin=0, arc=None):
        """Turns a profile [(radius, height)] around an axis through `at`."""
        n = few(n, 6); q = Vector((0, 0, 1)).rotation_difference(Vector(axis).normalized()).to_matrix() @ Matrix.Rotation(spin, 3, "Z"); at = Vector(at)
        rows = [[at + q @ Vector((max(r, 1e-4) * cos(2 * pi * k / n) * sx, max(r, 1e-4) * sin(2 * pi * k / n) * sy, z)) for k in range(n)] for r, z in prof]
        return self.grid(rows, m)

    def ball(self, at, r, m, sx=1, sy=1, sz=1, n=18, axis=(0, 0, 1), lo=-90, hi=90, k=9):
        k = few(k, 4); return self.lathe([(r * cos(radians(lo + (hi - lo) * i / k)), r * sz * sin(radians(lo + (hi - lo) * i / k))) for i in range(k + 1)], m, at, axis, sx, sy, n)

    def limb(self, a, b, r1, r2, m, bulge=.12, n=14, flat=1):
        a, b = Vector(a), Vector(b); L = (b - a).length
        pr = [(r1 * .55, -r1 * .35)] + [((r1 + (r2 - r1) * t) * (1 + bulge * sin(pi * t)), L * t) for t in (0, .2, .45, .7, 1)] + [(r2 * .55, L + r2 * .35)]
        return self.lathe(pr, m, a, b - a, 1, flat, n)

    def ring(self, at, r, w, h, m, axis=(0, 0, 1), sx=1, sy=1, n=20):
        n = few(n, 6); q = Vector((0, 0, 1)).rotation_difference(Vector(axis).normalized()).to_matrix(); at = Vector(at)
        prof = [(r - w, -h), (r + w * .7, -h), (r + w, 0), (r + w * .7, h), (r - w, h), (r - w, -h)]
        rows = [[at + q @ Vector((a * cos(2 * pi * k / n) * sx, a * sin(2 * pi * k / n) * sy, z)) for k in range(n)] for a, z in prof]
        return self.grid(rows, m, caps=False)

    def spike(self, a, b, r, m, n=8, flat=1):
        a, b = Vector(a), Vector(b)
        return self.lathe([(r * .7, -r * .3), (r, 0), (r * .55, (b - a).length * .5), (.0005, (b - a).length)], m, a, b - a, 1, flat, n)

    def horn(self, pts, r, m, n=8):
        """A tapering tube through points."""
        n = few(n, 4); pts = [Vector(p) for p in pts]; rows = []
        for i, p in enumerate(pts):
            d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized(); x = d.orthogonal().normalized()
            if rows: x = (last - d * last.dot(d)).normalized()
            last = x; y = d.cross(x); t = i / (len(pts) - 1); rr = (r(t) if callable(r) else r * (1 - t * .97))
            rows.append([p + (x * cos(2 * pi * k / n) + y * sin(2 * pi * k / n)) * rr for k in range(n)])
        return self.grid(rows, m)

    def box(self, at, size, m, taper=1, bevel=.18, rot=None, n=2):
        """A bevelled block; taper scales its top."""
        n = 1 if DETAIL < 1 else n; i, x, y, z = self.slot(m), *[v / 2 for v in size]; q = rot.to_matrix() if rot else Matrix.Identity(3); t = bmesh.new()
        v = [t.verts.new((sx * x * (taper if sz > 0 else 1), sy * y * (taper if sz > 0 else 1), sz * z)) for sz in (-1, 1) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        for f in ((3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)): t.faces.new([v[k] for k in f])
        bmesh.ops.bevel(t, geom=t.edges[:], offset=min(size) * bevel, segments=n, affect="EDGES", profile=.6)
        mp = {a: self.bm.verts.new((Vector(at) + q @ a.co - self.at) * self.fig.s) for a in t.verts}
        for f in t.faces:
            g = self.bm.faces.new([mp[a] for a in f.verts]); g.material_index = i; g.smooth = True
        t.free(); return self

    def sheet(self, fn, m, nu=10, nv=8, thick=.008, back=None, rim=None):
        """A curved plate from fn(u, v) → point, given a thickness; back: material of the other side."""
        nu, nv = few(nu, 3), few(nv, 3); P = [[Vector(fn(u / nu, v / nv)) for u in range(nu + 1)] for v in range(nv + 1)]
        def nrm(v, u):
            a = P[v][min(u + 1, nu)] - P[v][max(u - 1, 0)]; b = P[min(v + 1, nv)][u] - P[max(v - 1, 0)][u]
            c = a.cross(b); return c.normalized() if c.length > 1e-9 else Vector((0, 1, 0))
        N = [[nrm(v, u) for u in range(nu + 1)] for v in range(nv + 1)]
        F = [[P[v][u] + N[v][u] * thick / 2 for u in range(nu + 1)] for v in range(nv + 1)]
        B = [[P[v][u] - N[v][u] * thick / 2 for u in range(nu + 1)] for v in range(nv + 1)]
        self.grid(F, m, closed=False); self.grid([r[::-1] for r in B], back or m, closed=False)
        edge = [(v, 0) for v in range(nv + 1)] + [(nv, u) for u in range(1, nu + 1)] + [(v, nu) for v in range(nv - 1, -1, -1)] + [(0, u) for u in range(nu - 1, 0, -1)]
        k = 1.9 if rim else 1
        self.grid([[P[v][u] + N[v][u] * thick / 2 * k * s for v, u in edge] for s in (1, -1)], rim or m, caps=False)
        return self

    def finish(self):
        if not self.bm.faces: self.bm.free(); return
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        me = bpy.data.meshes.new(f"{self.fig.id}_{self.name}_Mesh"); self.bm.to_mesh(me); self.bm.free()
        for m in self.mats: me.materials.append(m)
        me.set_sharp_from_angle(angle=radians(42))
        ob = bpy.data.objects.new(me.name, me); ob.parent = self.empty; self.fig.col.objects.link(ob)

class Figure:
    def __init__(self, side, role, height, radius, x):
        self.id, self.side, self.role, self.s, self.radius = f"{side}_{role}", side, role, height, radius
        self.m, self.white, self.parts = M[side], side == "White", {}
        self.col = bpy.data.collections.new(self.id); root.children.link(self.col)
        self.root = bpy.data.objects.new(f"{self.id}_Root", None); self.root.location = (x, 0 if self.white else 3.6, 0); self.col.objects.link(self.root)
    def part(self, name, at=(0, 0, 0), parent=None): return Part(self, name, at, self.parts[parent] if parent else None)
    def finish(self):
        for p in self.parts.values(): p.finish()

# ---------------------------------------------------------------- shared pieces of kit
def pedestal(f):
    p, r, s = f.part("Pedestal"), f.radius / f.s, 1 / f.s
    body, trim = ("cloth", "accent") if f.white else ("armor", "fx")
    p.lathe([(r * .97, -.17 * s), (r * 1.04, -.165 * s), (r * 1.05, -.13 * s), (r, -.115 * s)], "accent", n=40)
    p.lathe([(r * .99, -.12 * s), (r * .95, -.05 * s), (r * .96, -.035 * s)], body, n=40)
    p.ring((0, 0, -.03 * s), r * .97, .022 * s, .018 * s, trim, n=40)
    p.lathe([(r * .96, -.03 * s), (r * .94, 0), (r * .3, .001)], body, n=40)
    for k in range(4):
        a = pi / 2 * k + pi / 4 * 0 - pi / 2
        p.lathe([(.001, 0), (.034 * s, .012 * s), (.001, .024 * s)], "fx", (cos(a) * r * .965, sin(a) * r * .965, -.083 * s), (cos(a), sin(a), 0), n=4, sy=1.25)

def face(h, c, r, eyes=True, sad=0):
    """An anime face on a head centred at c with radius r, looking down -Y."""
    c = Vector(c)
    h.ball(c, r, "skin", .92, .94, 1.04, 20)
    h.ball(c + Vector((0, -r * .28, -r * .5)), r * .58, "skin", .92, .92, .86, 14)
    if not eyes: return
    for s in (-1, 1):
        e = c + Vector((s * r * .36, -r * .83, -r * .08)); ax = Vector((s * .34, -1, 0))
        h.ball(e, r * .225, MWHITE, .82, .28, 1.12, 12); h.ball(e + Vector((-s * r * .02, -r * .035, -r * .02)), r * .175, "eye", .82, .3, 1.15, 12)
        h.ball(e + Vector((r * .05, -r * .09, r * .08)), r * .05, MWHITE, 1, .5, 1, 8)
        h.limb(e + Vector((-s * r * .2, -r * .03, r * .27 - sad * .1 * r)), e + Vector((s * r * .22, r * .05, r * .33)), r * .045, r * .03, "hair", 0, 8)
    h.limb(c + Vector((-r * .13, -r * .86, -r * .5)), c + Vector((r * .13, -r * .86, -r * .5)), r * .025, r * .025, "under", 0, 6)

def crown(h, c, r, big=1):
    c = Vector(c); h.ring(c, r, r * .10, r * .16, "accent", n=24); n = 8
    for k in range(n):
        a = 2 * pi * k / n - pi / 2; d = Vector((cos(a), sin(a), 0)); tall = big * (1.05 if k % 2 == 0 else .62) * r * (1.25 if k == 0 else 1)
        h.spike(c + d * r + Vector((0, 0, r * .1)), c + d * r * 1.22 + Vector((0, 0, r * .1 + tall)), r * .24, "accent", 6, .5)
        if k % 2 == 0: h.ball(c + d * r * 1.07 + Vector((0, 0, r * .05)), r * .1, "fx", n=8, k=5)

def cape(t, z, w, length, flare=1.9, wind=.10):
    """Hangs from the shoulders at height z, billowing back."""
    def fn(u, v):
        a = (u - .5) * 2; ww = w * (1 + (flare - 1) * v ** .8); fold = .016 * sin(u * pi * 7) * v
        return (a * ww, .062 + .05 * (1 - a * a) + wind * v ** 1.3 * 1.5 + fold - .05 * abs(a) ** 3 * (1 - v), z - length * v + .03 * a * a * v)
    t.sheet(fn, "cloth", 22, 10, .009, back="lining", rim="accent")

def legs(f, hip=.45, gap=.062, r=.05, heels=False):
    for s, n in ((-1, "LegR"), (1, "LegL")):
        x = s * gap; p = f.part(n, (x, 0, hip), "Hips"); k = (x + s * .018, -.012, hip * .53); an = (x + s * .026, .008, .06)
        p.limb((x, 0, hip), k, r * 1.08, r * .82, "under"); p.limb(Vector(k) + Vector((0, 0, -.02)), an, r * .92, r * .62, "armor", .18)
        p.ball(Vector(k) + Vector((0, -r * .35, 0)), r * .82, "accent", .9, .8, 1.1, 12, k=6)
        p.spike(Vector(k) + Vector((0, -r * .7, r * .5)), Vector(k) + Vector((0, -r * 1.05, r * 1.9)), r * .55, "accent", 6, .5)
        p.ring((an[0], an[1], .078), r * .66, .008, .01, "accent", n=14)
        p.ball((an[0] + s * .008, -.03, .026), .042, "armor", .88, 1.75, .72, 14, lo=-50, k=7)

def arm(f, s, shoulder, r=.036, upper=.135, fore=.125, bare=False, pauldron=1):
    n = "R" if s < 0 else "L"; a = f.part("Arm" + n, shoulder, "Torso"); S = Vector(shoulder); e = S + Vector((s * .022, 0, -upper)); w = e + Vector((s * .006, 0, -fore))
    a.limb(S, e, r, r * .82, "skin" if bare else "under")
    if pauldron:
        q = pauldron; c = S + Vector((s * .012, 0, .012)); ax = Vector((s * .75, 0, 1))
        a.ball(c, .066 * q, "armor", 1.05, 1.12, .92, 18, ax, lo=-12); a.ring(c, .068 * q, .008 * q, .010 * q, "accent", ax, 1.05, 1.12, 20)
        a.ball(c + Vector((s * .02, 0, -.028 * q)), .055 * q, "armor", 1, 1.1, .9, 16, Vector((s * 1.1, 0, .8)), lo=-10); a.ring(c + Vector((s * .02, 0, -.028 * q)), .056 * q, .006, .007, "accent", Vector((s * 1.1, 0, .8)), 1, 1.1, 18)
        if not f.white: a.spike(c + Vector((s * .035 * q, 0, .04 * q)), c + Vector((s * .085 * q, 0, .115 * q)), .02 * q, "accent", 6)
    p = f.part("Fore" + n, e, "Arm" + n)
    p.ball(e, r * 1.05, "accent", n=12, k=6); p.limb(e, w, r * 1.02, r * .84, "armor", .2); p.ring(e + (w - e) * .86, r * .92, .007, .012, "accent", n=14)
    p.ball(w + Vector((0, -.004, -.026)), r * .92, "under", .9, 1.05, 1.05, 12, k=7)
    return p, w + Vector((0, -.004, -.026))

def cuirass(f, t, w=.115, d=.082, lo=.47, hi=.70, bust=0):
    m = (lo + hi) / 2
    t.lathe([(w * .62, lo - .02), (w * .74, lo), (w * .72, lo + .035), (w * .98, m + .02), (w * 1.06, m + .055), (w * .98, hi - .025), (w * .55, hi), (w * .34, hi + .018)], "armor", sy=d / w, n=24)
    t.ring((0, 0, lo + .012), w * .77, .010, .016, "accent", sy=d / w); t.ring((0, 0, hi + .008), w * .46, .010, .011, "accent", sy=.92)
    y = -d
    if bust:
        for s in (-1, 1): t.ball((s * w * .42, y * .78, m + .035), w * .42, "armor", 1, .85, .95, 14)
    else:
        t.box((0, y * 1.02, m + .045), (w * .16, .014, .13), "accent", 1.6, .3)
    t.lathe([(.0005, 0), (.017, .009), (.0005, .018)], "fx", (0, y * 1.09, m + .075), (0, -1, 0), n=4, sy=1.35)

def faulds(f, h, w=.10, top=.475, L=.12, n=7, front=True):
    for k in range(n):
        a = -pi / 2 + (k - (n - 1) / 2) * 2 * pi / n * .92 + pi
        if front and abs(cos(a / 2 + pi / 4)) < .1: pass
        c, s = cos(a), sin(a)
        def fn(u, v, a=a):
            b = a + (u - .5) * (2 * pi / n) * 1.02; r = w * (.92 + .42 * v); return (cos(b) * r, sin(b) * r * .8, top - L * v - .02 * sin(pi * u) * v)
        h.sheet(fn, "armor", 4, 4, .010, rim="accent")

def tabard(h, w=.055, top=.47, L=.25, y=-.088):
    h.sheet(lambda u, v: ((u - .5) * 2 * w * (1 + .25 * v), y - .03 * v + .006 * cos(u * pi * 2) * v, top - L * v - (.035 * (1 - abs(u - .5) * 2)) * v), "cloth", 8, 6, .008, rim="accent")

def sword(p, at, L=.42, w=.030, big=1, glow=False):
    """Held at `at`, pointing forward (-Y)."""
    a = Vector(at); f = Vector((0, -1, 0))
    p.limb(a - f * .05, a + f * .035, .011, .011, "under", 0, 8); p.ball(a - f * .062, .018, "accent", n=10, k=5)
    p.box(a + f * .045, (.022, .024, .13 * big), "accent", 1, .3); 
    for s in (-1, 1): p.ball(a + f * .05 + Vector((0, 0, s * .066 * big)), .016, "accent", n=8, k=5)
    p.ball(a + f * .045, .017, "fx", 1.1, 1.1, 1, 10, k=5)
    b = a + f * .055; rows = []
    for t, k in ((0, 1), (.08, .92), (.72, .98), (.86, .8), (1, .02)):
        c = b + f * L * t; rows.append([c + Vector((x * .009 * max(k, .2), 0, z * w * k)) for x, z in ((0, 1), (1, .32), (1, -.32), (0, -1), (-1, -.32), (-1, .32))])
    p.grid(rows, "fx" if glow else "blade")
    if not glow: p.box(b + f * L * .36, (.021, L * .66, .007), "accent" if f.length and p.fig.white else "fx", 1, .2)

def shield(p, at, w=.12, h=.16, spikes=False):
    a = Vector(at)
    def fn(u, v):
        x = (u - .5) * 2; k = 1 if v < .45 else max(.03, cos((v - .45) / .55 * pi / 2) ** .8); return a + Vector((x * w * k, -.035 * (1 - x * x) - .01, h * (.62 - 1.55 * v) + .02 * (1 - abs(x)) * (v < .1)))
    p.sheet(fn, "armor", 10, 10, .018, rim="accent")
    p.ball(a + Vector((0, -.05, .012)), .040, "accent", 1, .5, 1.1, 14, k=7)
    if spikes:
        p.spike(a + Vector((0, -.05, .012)), a + Vector((0, -.15, .012)), .026, "fx", 8)
        for s in (-1, 1): p.spike(a + Vector((s * w * .7, -.035, .06)), a + Vector((s * w * .85, -.12, .085)), .018, "accent", 6)
    else:  # a lion's mane
        for k in range(10): d = Vector((cos(2 * pi * k / 10), 0, sin(2 * pi * k / 10))); p.spike(a + Vector((0, -.052, .012)) + d * .032, a + Vector((0, -.045, .012)) + d * .072, .013, "accent", 6, .6)
        for s in (-1, 1): p.ball(a + Vector((s * .014, -.071, .022)), .006, "under", n=6, k=4)

def polearm(p, at, back, fwd, r=.0095):
    a = Vector(at); p.limb(a + Vector((0, back, 0)), a - Vector((0, fwd, 0)), r, r, "accent" if p.fig.white else "under", 0, 10); return a - Vector((0, fwd, 0))

def hair_locks(h, c, r, locks, m="hair"):
    for a, b, d, w in locks:
        a, b, d = (Vector(c) + Vector(v) * r for v in (a, b, d)); pts = [a.lerp(b, t).lerp(b.lerp(d, t), t) for t in (0, .2, .4, .6, .8, 1)]
        h.horn(pts, lambda t, w=w: r * w * (.55 + 1.1 * t * (1 - t) * 1.6) * (1 - t ** 3) + 1e-4, m, 8)

def strike_arc(f):
    """The blockout's strike arc, as a crescent. Kept out of the way (tiny) until a strike opens it."""
    c = (0, -.30, .55); p = f.part("StrikeArc", c)
    def fn(u, v): a = radians(-75 + 175 * u); r = .34 + (v - .5) * .10 * sin(pi * u); return (.02 * sin(a), c[1] + .12 - cos(a) * r, c[2] + sin(a) * r)
    p.sheet(fn, "fx", 20, 2, .006); p.empty.scale = (.01, .01, .01)

# ---------------------------------------------------------------- the six roles
def body(f, hip=.45):
    h = f.part("Hips", (0, 0, hip)); h.ball((0, 0, hip), .085, "under", 1.05, .8, .7, 16)
    t = f.part("Torso", (0, 0, hip + .03), "Hips"); hd = f.part("Head", (0, 0, .715), "Torso"); hd.limb((0, 0, .69), (0, 0, .76), .032, .03, "skin")
    return h, t, hd

def king(f):
    h, t, hd = body(f); legs(f); cuirass(f, t, .125, .09); faulds(f, h, .11); tabard(h, .06, .47, .27); cape(t, .705, .135, .60)
    for k in range(11):  # fur collar
        a = pi * (k / 10) ; t.ball((cos(a) * .115, .012 + sin(a) * .062, .712), .037, "cloth" if f.white else "mane", n=9, k=5)
    c, r = (0, -.008, .835), .083; face(hd, c, r)
    hd.ball((0, .012, .848), r * 1.10, "hair", .98, .98, 1.02, 18, lo=-28)
    hair_locks(hd, c, r, [((-.5, -.75, .85), (-.95, -1.1, .45), (-.85, -.95, -.05), .27), ((.0, -.8, .9), (-.35, -1.25, .6), (-.45, -1.05, .2), .27), ((.35, -.75, .85), (.4, -1.25, .6), (.12, -1.08, .22), .25), ((.6, -.7, .75), (1.0, -1.0, .4), (.88, -.9, -.1), .27)]
               + [((s * .8, .1, .2), (s * 1.25, .1, -.3), (s * 1.05, .05, -.95), .3) for s in (-1, 1)] + [((x, .8, .2), (x * 1.3, 1.25, -.4), (x * 1.5, 1.05, -1.0), .33) for x in (-.55, 0, .55)])
    crown(hd, (0, 0, .888), .075, 1.1)
    w, g = arm(f, -1, (-.155, 0, .665), pauldron=1.15); arm(f, 1, (.155, 0, .665), pauldron=1.15)
    sword(f.part("Weapon", g, "ForeR"), g, .50, .037, 1.35)

def queen(f):
    h, t, hd = body(f, .47); legs(f, .47, .05, .042); cuirass(f, t, .092, .07, .50, .695, bust=1)
    for layer, (L, w, n) in enumerate(((.25, .155, 6), (.17, .13, 6))):
        for k in range(n):  # petals of the skirt, open at the front
            a = -pi / 2 + (k + .5) * 2 * pi / n + layer * pi / n
            def fn(u, v, a=a, L=L, w=w):
                b = a + (u - .5) * 2 * pi / n * (1.12 - .5 * v ** 3); r = .066 + (w - .06) * v ** .75 * 1.35; return (cos(b) * r, sin(b) * r + .02 * v, .505 - L * v - .05 * v * v * (1 - abs(u - .5) * 2))
            h.sheet(fn, "lining", 8, 7, .008, back="cloth" if layer == 0 else "armor", rim="accent")
    cape(t, .69, .10, .50, 2.2, .14)
    c, r = (0, -.008, .825), .080; face(hd, c, r)
    hd.ball((0, .014, .838), r * 1.10, "hair", 1, .98, 1.03, 18, lo=-25)
    long = [((x, .75, .3), (x * 1.7, 1.9, -.9), (x * 2.3 + .15, 2.0 + .3 * abs(x), -3.4 + .5 * abs(x)), .46) for x in (-.75, -.35, .0, .35, .75)]
    side = [((s * .85, -.15, .3), (s * 1.35, -.35, -.7), (s * 1.0, -.6, -2.1), .30) for s in (-1, 1)]
    hair_locks(hd, c, r, long + side + [((-.15, -.75, .9), (-.95, -1.15, .6), (-.92, -.9, -.2), .29), ((.15, -.75, .9), (.95, -1.15, .6), (.92, -.9, -.2), .29), ((0, -.8, .9), (-.2, -1.3, .65), (-.05, -1.1, .22), .22)])
    crown(hd, (0, 0, .882), .062, 1.25)
    arm(f, 1, (.115, 0, .665), .028, pauldron=.72); w, g = arm(f, -1, (-.115, 0, .665), .028, pauldron=.72)
    p = f.part("Weapon", g, "ForeR"); e = polearm(p, g, .30, .32); f_ = Vector((0, -1, 0))
    p.ring(e + f_ * .075, .068, .009, .009, "accent", (1, 0, 0), n=24); p.ball(e + f_ * .075, .036, "fx", n=14); p.ball(e, .018, "accent", n=10, k=5)
    for k in range(5 if not f.white else 3):
        n = 5 if not f.white else 3; a = (k - (n - 1) / 2) * .62; d = Vector((0, -cos(a), sin(a))); p.spike(e + f_ * .075 + d * .07, e + f_ * .075 + d * (.15 if k == n // 2 else .115), .016, "accent", 6, .6)
    if not f.white:  # thorns growing from the stand
        q = f.part("Thorns")
        for s, y, hh in ((-1, .10, .46), (1, .12, .52), (-1, -.05, .25), (1, -.02, .28)):
            pts = [(s * (.17 + .09 * sin(v * 2.6)), y + .03 * sin(v * 4), hh * v) for v in [i / 9 for i in range(10)]]; q.horn(pts, .016, "accent")
            for i in range(2, 9, 2): P = Vector(pts[i]); q.spike(P, P + Vector((s * (.045 if i % 4 else -.04), 0, .028)), .009, "armor", 5)

def bishop(f):
    h, t, hd = body(f); legs(f); cuirass(f, t, .115, .085); tabard(h, .07, .48, .37, -.10); cape(t, .70, .125, .58)
    for k in range(6):  # robe panels
        a = -pi / 2 + (k + .5) * 2 * pi / 6
        h.sheet(lambda u, v, a=a: (cos(a + (u - .5) * 1.0) * (.088 + .085 * v), sin(a + (u - .5) * 1.0) * (.072 + .075 * v), .485 - (.30 + .02 * sin(u * pi)) * v), "lining", 6, 6, .008, back="cloth", rim="accent")
    t.sheet(lambda u, v: ((u - .5) * .075, -.092 - .012 * sin(v * pi), .69 - .19 * v), "accent", 3, 5, .008)
    hd.ball((0, 0, .815), .076, "armor", .94, .98, 1.1, 18)  # closed helm
    hd.box((0, -.071, .812), (.098, .012, .016), "eye" if not f.white else "under", 1, .3); hd.box((0, -.074, .785), (.013, .012, .075), "accent", 1, .3)
    def mitre(sgn):
        return lambda u, v: ((u - .5) * 2 * .082 * cos(v * pi / 2) ** .55 * (1 + .12 * sin(v * pi)), sgn * (.074 * (1 - ((u - .5) * 2) ** 2 * .75) * (1 - v * .72)), .852 + .20 * v)
    for s in (-1, 1): hd.sheet(mitre(s), "armor", 10, 9, .010, rim="accent")
    hd.box((0, -.066, .925), (.014, .012, .10), "accent", 1, .3, Matrix.Rotation(-.24, 4, "X").to_euler()); hd.box((0, -.067, .938), (.056, .012, .014), "accent", 1, .3)
    hd.ring((0, 0, .853), .082, .008, .012, "accent", sy=.95)
    arm(f, 1, (.145, 0, .665), pauldron=1.05); w, g = arm(f, -1, (-.145, 0, .665), pauldron=1.05)
    p = f.part("Weapon", g, "ForeR"); e = polearm(p, g, .36, .36); F = Vector((0, -1, 0))
    p.ball(e + F * .045, .034, "fx", n=14); p.ring(e + F * .045, .046, .007, .008, "accent", (1, 0, 0)); p.spike(e + F * .085, e + F * .165, .018, "accent", 6)
    for s in (-1, 1):  # little wings on the staff
        for i in range(3): p.spike(e + F * (.02 + .012 * i) + Vector((0, 0, s * .04)), e + F * (.075 + .03 * i) + Vector((0, 0, s * (.135 - .025 * i))), .016, "armor" if f.white else "accent", 6, .4)

def rider(f, base, k):
    """An armoured rider whose hips sit at height base; k is their scale."""
    h = f.part("Hips", (0, .02, base), "Mount"); h.ball((0, .02, base), .085 * k, "under", 1.1, .9, .75, 14)
    t = f.part("Torso", (0, .02, base + .02), "Hips"); y = .02; z = lambda v: base + v * k
    t.lathe([(.072 * k, z(0)), (.085 * k, z(.05)), (.118 * k, z(.15)), (.112 * k, z(.21)), (.06 * k, z(.25)), (.04 * k, z(.27))], "armor", (0, y, 0), sy=.76, n=20)
    t.ring((0, y, z(.02)), .088 * k, .010 * k, .014 * k, "accent", sy=.8); t.ring((0, y, z(.255)), .052 * k, .011 * k, .011 * k, "accent")
    t.lathe([(.0005, 0), (.02 * k, .01 * k), (.0005, .02 * k)], "fx", (0, y - .092 * k, z(.17)), (0, -1, 0), n=4, sy=1.3)
    def cp(u, v): a = (u - .5) * 2; return (a * k * (.12 + .10 * v), y + k * (.075 + .30 * v ** 1.2 + .02 * sin(u * 20) * v), z(.255 - .36 * v + .05 * v * v))
    t.sheet(cp, "cloth", 16, 8, .008, back="lining", rim="accent")
    hd = f.part("Head", (0, y, z(.28)), "Torso"); c = Vector((0, y, z(.375)))
    hd.ball(c, .092 * k, "armor", .92, 1.02, 1.08, 18); hd.box(c + Vector((0, -.088 * k, .004)), (.125 * k, .02 * k, .02 * k), "under" if f.white else "eye", 1, .3)
    hd.spike(c + Vector((0, -.075 * k, -.03 * k)), c + Vector((0, -.135 * k, -.055 * k)), .05 * k, "armor", 4, .9); hd.box(c + Vector((0, -.02 * k, .1 * k)), (.02 * k, .15 * k, .03 * k), "accent", .7, .3)
    hair_locks(hd, c, .092 * k, [((0, -.2 + .25 * i, 1.1), (0, .1 + .5 * i, 2.1 - .1 * i), (0, 1.5 + .35 * i, 1.55 - .55 * i), .36) for i in range(3)], "mane" if f.white else "fx")
    for s, n in ((-1, "LegR"), (1, "LegL")):
        p = f.part(n, (s * .07 * k, y, base), "Hips"); kn = (s * .135, y - .085, base - .075); an = (s * .15, y - .03, base - .215)
        p.limb((s * .06 * k, y, base), kn, .05 * k, .042 * k, "armor"); p.ball(kn, .046 * k, "accent", n=10, k=6); p.limb(kn, an, .044 * k, .032 * k, "armor", .2); p.ball(Vector(an) + Vector((0, -.018, -.012)), .034 * k, "armor", .8, 1.7, .7, 12, k=6)
    out = {}
    for s, n in ((-1, "R"), (1, "L")):
        S = Vector((s * .135 * k, y, z(.215))); a = f.part("Arm" + n, S, "Torso"); e = S + Vector((s * .02, 0, -.12 * k)); a.limb(S, e, .034 * k, .03 * k, "under")
        ax = Vector((s * .75, 0, 1)); a.ball(S + Vector((s * .01, 0, .01)), .064 * k, "armor", 1.05, 1.12, .95, 16, ax, lo=-12); a.ring(S + Vector((s * .01, 0, .01)), .066 * k, .008 * k, .01 * k, "accent", ax, 1.05, 1.12)
        if not f.white: a.spike(S + Vector((s * .04 * k, 0, .05 * k)), S + Vector((s * .09 * k, 0, .13 * k)), .022 * k, "accent", 6)
        p = f.part("Fore" + n, e, "Arm" + n); w = e + Vector((0, 0, -.115 * k)); p.ball(e, .036 * k, "accent", n=10, k=5); p.limb(e, w, .035 * k, .03 * k, "armor", .2); g = w + Vector((0, 0, -.02)); p.ball(g, .034 * k, "under", n=10, k=6); out[n] = g
    return out

def knight(f):
    m = f.part("Mount", (0, .02, .36)); b = "beast"; plate = "armor"
    for y, r, z in ((.13, .108, .385), (.02, .112, .39), (-.10, .112, .40)): m.ball((0, y, z), r, b, .92, 1.15, 1, 18)
    m.sheet(lambda u, v: (cos(pi * (u * 1.3 - .15)) * .118, -.02 + (v - .5) * .27, .395 + sin(pi * (u * 1.3 - .15)) * .122), "cloth", 14, 5, .010, rim="accent")  # saddle cloth
    m.ball((0, .02, .505), .062, "under", .9, 1.3, .45, 14); m.ring((0, -.165, .405), .098, .012, .016, "accent", (0, -1, .15), 1, 1.05)
    m.sheet(lambda u, v: (cos(pi * u) * .115, -.175 - .045 * sin(pi * u), .47 - .13 * v - .03 * sin(pi * u) * v), plate, 10, 4, .012, rim="accent")
    n = f.part("Neck", (0, -.15, .45), "Mount")
    n.horn([(0, -.12, .41), (0, -.18, .49), (0, -.225, .575), (0, -.255, .655), (0, -.27, .70)], lambda t: .092 - .040 * t, b, 14)
    n.ball((0, -.285, .705), .058, b, .82, 1.1, .95, 14); n.limb((0, -.30, .70), (0, -.395, .615), .050, .031, b, .05, 14, 1); n.ball((0, -.402, .607), .033, b, .95, 1, .9, 12)
    n.sheet(lambda u, v: ((u - .5) * .062 * (1 - .4 * v), -.318 - .098 * v - .014 * sin(pi * u), .745 - .088 * v + .008 * sin(pi * u)), plate, 5, 6, .012, rim="accent")
    n.spike((0, -.335, .745), (0, -.40, .83), .014, "fx", 8)
    for s in (-1, 1):
        n.spike((s * .03, -.262, .748), (s * .042, -.262, .81), .017, b, 6, .6); n.ball((s * .043, -.322, .702), .0125, "eye", .7, 1, 1, 10, k=6)
        n.horn([(s * .035, -.388, .628), (s * .075, -.28, .57), (s * .06, -.10, .55)], lambda t: .005, "accent", 6)
    for i in range(7):
        t_ = i / 6; P = Vector((0, -.215 + .10 * t_ - .02, .755 - .255 * t_)); hair_locks(n, P, .05, [((0, 0, 0), (0, 1.2, .7), (.5 * (-1) ** i, 2.0, -1.1), .42)], "mane")
    hair_locks(m, (0, .245, .43), .1, [((x, 0, 0), (x * 2, 1.3, .8), (x * 3, 1.6, -2.0), .30) for x in (-.15, 0, .15)], "mane")
    for s, sn in ((-1, "R"), (1, "L")):
        for y, nm in ((-.135, "F"), (.155, "B")):
            L = f.part(f"Hoof{nm}{sn}", (s * .06, y, .36), "Mount"); kn = Vector((s * .066, y + (-.028 if nm == "F" else .035), .205)); an = Vector((s * .066, y + (0 if nm == "F" else .012), .065))
            L.limb((s * .058, y, .37), kn, .056, .033, b, .1); L.limb(kn, an, .031, .022, b, .05); L.ball(kn, .034, plate, n=10, k=6); L.ring(an, .026, .008, .012, "accent", n=12); L.lathe([(.027, 0), (.036, -.05), (.030, -.062)], "under", an + Vector((0, 0, -.0)), n=12)
    if f.white:
        for s, sn in ((-1, "R"), (1, "L")):
            w = f.part("Wing" + sn, (s * .10, .03, .47), "Mount"); o = Vector((s * .10, .03, .47))
            tip = lambda t: o + Vector((s * (.05 + .36 * t), .05 + .16 * t, .05 + .32 * t - .12 * t * t)); w.horn([o, tip(.0), tip(.35), tip(.7), tip(1)], lambda t: .026 * (1 - t * .7), "beast")
            for row, (cnt, ln, mm) in enumerate(((9, .34, "beast"), (8, .20, "cloth"))):
                for i in range(cnt):
                    t_ = (i + .4) / cnt; a = tip(t_); d = Vector((s * (.10 + .75 * t_), .42 + .25 * t_, -.62 + .62 * t_)).normalized(); side = d.cross(Vector((-s * .3, 1, .1))).normalized(); wd = .052 if row == 0 else .046; L = ln * (.72 + .4 * t_); off = Vector((0, -.012 * row, 0))
                    w.sheet(lambda u, v, a=a, d=d, side=side, wd=wd, L=L, off=off: a + off + d * L * v + side * (u - .5) * wd * (.55 + .6 * v) * max(.04, 1 - max(0, (v - .7) / .3) ** 2) + Vector((0, .02 * v * v, 0)), mm, 3, 7, .007)
    g = rider(f, .555, .80); G = g["R"]; p = f.part("Weapon", G, "ForeR"); F = Vector((0, -1, 0))
    p.limb(G - F * .24, G + F * .10, .011, .012, "under" if not f.white else "accent", 0, 10); p.lathe([(.012, 0), (.046, .02), (.040, .035), (.014, .09), (.010, .28), (.010, .40)], "accent", G + F * .07, F, n=14)
    if f.white: p.lathe([(.012, 0), (.030, .035), (.018, .10), (.0005, .20)], "blade", G + F * .45, F, n=4, sy=.7)
    else:
        p.lathe([(.012, 0), (.044, .05), (.024, .13), (.0005, .28)], "fx", G + F * .43, F, n=4, sy=.5)
        for s in (-1, 1): p.spike(G + F * .45 + Vector((0, 0, s * .02)), G + F * .40 + Vector((0, 0, s * .10)), .018, "blade", 6, .5)

def rook(f):
    hip = .33; h = f.part("Hips", (0, 0, hip)); h.box((0, 0, hip), (.24, .19, .12), "under"); h.box((0, -.095, hip - .03), (.11, .035, .15), "armor", .75, .25); h.box((0, -.115, hip - .02), (.05, .02, .07), "accent", 1, .3)
    for s, n in ((-1, "LegR"), (1, "LegL")):
        p = f.part(n, (s * .10, 0, hip), "Hips"); p.limb((s * .10, 0, hip), (s * .125, 0, .17), .06, .055, "under"); p.box((s * .13, 0, .12), (.145, .16, .17), "armor", .86, .2); p.ring((s * .13, 0, .185), .07, .014, .013, "accent")
        p.box((s * .135, -.03, .035), (.165, .235, .07), "armor", .82, .25); p.box((s * .13, -.085, .16), (.08, .03, .08), "accent", .7, .3)
    t = f.part("Torso", (0, 0, hip + .05), "Hips"); t.lathe([(.10, .37), (.13, .41), (.20, .52), (.235, .62), (.225, .70), (.15, .755), (.09, .765)], "armor", sy=.72, n=10, spin=pi / 10)
    t.lathe([(.105, .375), (.135, .39), (.135, .415), (.11, .43)], "accent", sy=.75, n=20); t.box((0, -.148, .60), (.17, .045, .17), "armor", 1.15, .22); t.box((0, -.172, .60), (.075, .03, .085), "accent", 1.2, .28)
    t.lathe([(.0005, 0), (.03, .012), (.0005, .024)], "fx", (0, -.186, .60), (0, -1, 0), n=4, sy=1.3)
    t.lathe([(.20, .70), (.225, .715), (.225, .765), (.195, .77)], "armor", (0, .02, 0), sy=.72, n=24)
    for k in range(10):  # battlements: still a castle
        a = 2 * pi * k / 10 + pi / 10
        if sin(a) < -.75: continue
        t.box((cos(a) * .21, .02 + sin(a) * .155, .80), (.075, .055, .075), "armor", .94, .16, Matrix.Rotation(a + pi / 2, 4, "Z").to_euler()); t.box((cos(a) * .21, .02 + sin(a) * .155, .843), (.08, .06, .014), "accent", 1, .3, Matrix.Rotation(a + pi / 2, 4, "Z").to_euler())
    hd = f.part("Head", (0, -.07, .74), "Torso"); hd.lathe([(.07, .72), (.082, .76), (.080, .83), (.055, .89), (.015, .905)], "armor", (0, -.075, 0), n=16, sy=1.05); hd.box((0, -.155, .815), (.115, .03, .024), "fx", 1, .3)
    hd.box((0, -.158, .77), (.022, .025, .09), "accent", .8, .3); hd.box((0, -.09, .895), (.022, .13, .05), "accent", .8, .3)
    for s, n in ((-1, "R"), (1, "L")):
        S = Vector((s * .255, 0, .67)); a = f.part("Arm" + n, S, "Torso"); e = S + Vector((s * .055, 0, -.18)); a.limb(S, e, .065, .058, "under")
        ax = Vector((s * .7, 0, 1)); a.ball(S + Vector((s * .02, 0, .02)), .125, "armor", 1, 1.05, .9, 14, ax, lo=-10); a.ring(S + Vector((s * .02, 0, .015)), .126, .013, .016, "accent", ax, 1, 1.05)
        if f.white: a.box(S + Vector((s * .055, -.0, .115)), (.05, .07, .05), "accent", .7, .25, Matrix.Rotation(s * .6, 4, "Y").to_euler())
        else:
            for dy, dz, dx in ((0, .11, .07), (-.08, .07, .06), (.08, .07, .06)): a.spike(S + Vector((s * dx, dy, dz)), S + Vector((s * dx * 2.1, dy * 1.9, dz * 2.1)), .026, "accent", 7)
        p = f.part("Fore" + n, e, "Arm" + n); w = e + Vector((s * .01, 0, -.17)); p.ball(e, .062, "accent", n=12, k=6); p.box((e + w) / 2, (.15, .155, .16), "armor", .8, .2); p.ring(w + Vector((0, 0, .02)), .078, .013, .015, "accent")
        p.box(w + Vector((0, -.005, -.055)), (.135, .14, .12), "armor", 1, .28)
        for i in range(4): p.box(w + Vector(((i - 1.5) * .032, -.072, -.065)), (.028, .035, .075), "under", 1, .3)
        if not f.white and s > 0: shield(f.part("Shield", w, "ForeL"), w + Vector((.10, -.06, .03)), .15, .21, True)

def pawn(f):
    hip = .37; h = f.part("Hips", (0, 0, hip)); h.ball((0, 0, hip), .095, "under", 1.05, .85, .75, 16); t = f.part("Torso", (0, 0, hip + .02), "Hips"); legs(f, hip, .068, .056)
    cuirass(f, t, .128, .10, .385, .585); faulds(f, h, .118, .40, .095); tabard(h, .05, .395, .17, -.105)
    hd = f.part("Head", (0, 0, .60), "Torso"); c, r = Vector((0, -.012, .755)), .142; hd.limb((0, 0, .57), (0, 0, .65), .04, .04, "skin")
    if f.white:
        face(hd, c, r)
        hair_locks(hd, c, r, [((-.3, -.75, .75), (-.9, -1.05, .4), (-.85, -.85, -.05), .22), ((0, -.8, .75), (-.4, -1.15, .5), (-.35, -1.0, .2), .2), ((.35, -.75, .75), (.45, -1.1, .5), (.2, -1.0, .22), .2), ((.6, -.6, .6), (1.0, -.9, .3), (.88, -.75, -.1), .22)])
        hd.ball(c + Vector((0, .016, .02)), r * 1.12, "armor", 1, 1, 1.05, 22, (0, -.42, 1), lo=2); hd.ring(c + Vector((0, .016, .02)), r * 1.13, .010, .013, "accent", (0, -.42, 1), n=26)
        for s in (-1, 1): hd.sheet(lambda u, v, s=s: c + Vector((s * r * (1.12 - .10 * v), (u - .35) * r * 1.0 * (1 - .4 * v), r * (.25 - 1.0 * v))), "armor", 5, 5, .016, rim="accent"); hd.ball(c + Vector((s * r * 1.12, 0, r * .12)), .022, "accent", .5, 1, 1, 10, k=6)
        hd.sheet(lambda u, v: c + Vector(((u - .5) * 2 * r * .95 * (1 - .2 * v), r * (1.02 - .06 * ((u - .5) * 2) ** 2) - .3 * r * abs((u - .5) * 2) ** 2, r * (.3 - 1.15 * v))), "armor", 8, 5, .016)
        hd.sheet(lambda u, v: c + Vector(((v - .5) * .022, r * (-.75 + 2.0 * u), r * (1.08 + .52 * sin(pi * min(1, u * .9 + .08)) * 1) - (u > .8) * .0)), "accent", 10, 2, .02)
    else:
        hd.ball(c, r * 1.1, "armor", .96, 1.02, 1.05, 22); hd.box(c + Vector((0, -r * 1.02, r * .02)), (r * 1.45, .035, .030), "eye", 1, .3)
        hd.spike(c + Vector((0, -r * .85, -r * .35)), c + Vector((0, -r * 1.45, -r * .55)), r * .55, "armor", 4, .9); hd.ring(c + Vector((0, 0, r * .3)), r * 1.09, .010, .013, "accent", (0, .12, 1), .96, 1.02, 26)
        for s in (-1, 1): hd.horn([c + Vector((s * r * .55, 0, r * .8)), c + Vector((s * r * .85, -.01, r * 1.35)), c + Vector((s * r * .7, -.02, r * 1.95))], .040, "accent")
        hd.spike(c + Vector((0, 0, r * 1.0)), c + Vector((0, .02, r * 1.75)), .032, "fx", 6)
    arm(f, 1, (.165, 0, .55), .040, .115, .105, pauldron=1); w, g = arm(f, -1, (-.165, 0, .55), .040, .115, .105, pauldron=1); p = f.part("Weapon", g, "ForeR")
    if f.white: sword(p, g, .40, .034, 1.1); shield(f.part("Shield", (.19, 0, .33), "ForeL"), (.215, -.06, .36), .135, .175)
    else:
        e = polearm(p, g, .36, .34, .012); F = Vector((0, -1, 0)); p.lathe([(.012, -.02), (.042, .05), (.024, .12), (.0005, .24)], "blade", e, F, n=4, sy=.4); p.ball(e, .022, "fx", n=10, k=5)
        for s in (-1, 1): p.horn([e + Vector((0, 0, s * .012)), e + F * .03 + Vector((0, 0, s * .06)), e + F * .085 + Vector((0, 0, s * .075))], .015, "accent", 6)

ROLES = dict(King=king, Queen=queen, Bishop=bishop, Knight=knight, Rook=rook, Pawn=pawn)
only, figs = opt("--only"), []
for i, (role, h, r) in enumerate(PIECES):
    for side in ("White", "Dark"):
        if only and f"{side}_{role}" not in only.split(","): continue
        f = Figure(side, role, h, r, (i - 2.5) * 1.9); pedestal(f); ROLES[role](f); strike_arc(f); f.finish(); figs.append(f)

# ---------------------------------------------------------------- output
def as_json(f):
    """Plain numbers the game reads itself: joints, and per joint and material a mesh in thousandths, y up, normals in 99ths."""
    yup = lambda v: (v[0], v[2], -v[1]); joints, index, mats, meshes = [], {}, [], []
    for p in f.parts.values():
        up = p.empty.parent; index[p.empty] = len(joints)
        joints.append(dict(name=p.name, parent=index.get(up, -1), at=[round(c, 4) for c in yup(p.empty.location)]))
    for p in f.parts.values():
        for o in p.empty.children:
            if o.type != "MESH": continue
            me = o.data; me.calc_loop_triangles(); normals = me.corner_normals; by = {}
            for t in me.loop_triangles: by.setdefault(t.material_index, []).append(t)
            for mi, tris in by.items():
                m = me.materials[mi]
                if m not in mats: mats.append(m)
                seen, pos, nor, idx = {}, [], [], []
                for t in tris:
                    for l, v in zip(t.loops, t.vertices):
                        k = tuple(round(c * 1000) for c in yup(me.vertices[v].co)) + tuple(round(c * 99) for c in yup(normals[l].vector))
                        if k not in seen: seen[k] = len(seen); pos.extend(k[:3]); nor.extend(k[3:])
                        idx.append(seen[k])
                meshes.append(dict(joint=index[p.empty], material=mats.index(m), pos=pos, nor=nor, idx=idx))
    def look(m):
        b = m.node_tree.nodes["Principled BSDF"].inputs; e = b["Emission Strength"].default_value
        return dict(name=m.name, color=[round(c, 4) for c in b["Base Color"].default_value[:3]], glow=[round(min(1, c * e), 4) for c in b["Emission Color"].default_value[:3]], double=not m.use_backface_culling)
    return dict(joints=joints, materials=[look(m) for m in mats], meshes=meshes)
if opt("--json"):
    out = os.path.abspath(opt("--json")); os.makedirs(out, exist_ok=True)
    for f in figs:
        path = os.path.join(out, f.id.lower() + ".json")
        with open(path, "w") as h: json.dump(as_json(f), h, separators=(",", ":"))
        print("JSON", f.id, os.path.getsize(path) // 1024, "KB")
if opt("--glb"):
    out = os.path.abspath(opt("--glb")); os.makedirs(out, exist_ok=True)
    for f in figs:
        keep = f.root.location.copy(); f.root.location = (0, 0, 0); bpy.ops.object.select_all(action="DESELECT")
        for o in f.col.objects: o.select_set(True)
        path = os.path.join(out, f.id.lower() + ".glb")
        bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_animations=False, export_yup=True, export_texcoords=False)
        f.root.location = keep; tris = sum(len(p.vertices) - 2 for o in f.col.objects if o.type == "MESH" for p in o.data.polygons)
        print("GLB", f.id, tris, "tris", os.path.getsize(path) // 1024, "KB")

def enhance_for_anime(objects, outline_thickness=0.012):
    """Highlights on edges and an ink outline (an inside-out shell). Added after the export: the game draws its own ink."""
    ink = bpy.data.materials.new("Anime_Ink_Outline"); ink.use_nodes = True; ink.use_backface_culling = True; t = ink.node_tree
    b = t.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = (.04, .03, .06, 1); b.inputs["Roughness"].default_value = .9
    # Only the shell's far side may show, and only to the camera, or it would cover the figure and keep the light off it.
    path, hide = t.nodes.new("ShaderNodeLightPath"), t.nodes.new("ShaderNodeMath"); hide.operation = "SUBTRACT"; hide.use_clamp = True
    hide.inputs[0].default_value = 1; geo, clear, mix = t.nodes.new("ShaderNodeNewGeometry"), t.nodes.new("ShaderNodeBsdfTransparent"), t.nodes.new("ShaderNodeMixShader")
    seen = t.nodes.new("ShaderNodeMath"); seen.operation = "MAXIMUM"
    for a, z in ((path.outputs["Is Camera Ray"], hide.inputs[1]), (hide.outputs[0], seen.inputs[0]), (geo.outputs["Backfacing"], seen.inputs[1]), (seen.outputs[0], mix.inputs[0]), (b.outputs[0], mix.inputs[1]), (clear.outputs[0], mix.inputs[2]), (mix.outputs[0], t.nodes["Material Output"].inputs[0])): t.links.new(a, z)
    for o in objects:
        if o.type != "MESH" or "StrikeArc" in o.name: continue
        v = o.modifiers.new("Anime_Bevel", "BEVEL"); v.width, v.segments, v.limit_method, v.angle_limit = .006, 2, "ANGLE", radians(42)
        k = o.modifiers.new("Anime_Outline", "SOLIDIFY"); k.thickness, k.offset, k.use_flip_normals, k.use_rim = outline_thickness, 1, True, False
        k.material_offset = len(o.data.materials); o.data.materials.append(ink)
enhance_for_anime(root.all_objects)

sc = bpy.context.scene
def aim(o, at): o.rotation_euler = (Vector(at) - o.location).to_track_quat("-Z", "Y").to_euler()
def lights(cx=0, cy=0):
    for loc, e, size, col in (((-5, -7, 8), 1100, 5, (1, .95, .88)), ((7, -4, 5), 500, 6, (.75, .82, 1)), ((0, 6, 6), 800, 4, (.85, .75, 1))):
        L = bpy.data.lights.new("Key", "AREA"); L.energy, L.size, L.color = e, size, col; o = bpy.data.objects.new("Light", L); o.location = (loc[0] + cx, loc[1] + cy, loc[2]); aim(o, (cx, cy, 1)); sc.collection.objects.link(o)
w = bpy.data.worlds.new("W"); sc.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.55, .62, .70, 1); w.node_tree.nodes["Background"].inputs[1].default_value = .55
lights(); cam = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera")); sc.collection.objects.link(cam); sc.camera = cam
if opt("--sheet"):
    for f in figs: f.root.location = ((f.root.location.x), 0 if f.white else 0, 0 if f.white else -3.05)
    sc.render.engine = "CYCLES"; sc.cycles.samples = int(opt("--samples", 24)); sc.cycles.use_denoising = True; sc.view_settings.view_transform = "Standard"
    xs = [f.root.location.x for f in figs]; cx = (min(xs) + max(xs)) / 2; both = len({f.side for f in figs}) == 2
    cam.data.type = "ORTHO"; cam.data.ortho_scale = max(max(xs) - min(xs) + 2.1, 3.2 if not both else 0, 6.2 * (1 if both else 0)); cam.location = (cx - 5 * float(opt("--turn", .35)), -14, 1.05 + (-1.5 if both else 0) + 2.4); aim(cam, (cx, 0, 1.05 + (-1.5 if both else 0)))
    W = int(opt("--width", 1500)); sc.render.resolution_x, sc.render.resolution_y = W, int(W * (min(6.3, cam.data.ortho_scale) if both else 3.1) / cam.data.ortho_scale); sc.render.filepath = os.path.abspath(opt("--sheet")); bpy.ops.render.render(write_still=True)
    for f in figs: f.root.location.y, f.root.location.z = (0 if f.white else 3.6), 0
if opt("--blend"):
    cam.data.type = "PERSP"; cam.location = (0, -13, 6); aim(cam, (0, 1.6, .9)); bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(opt("--blend")), compress=True)

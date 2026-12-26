"""Cuts the three supplied vehicles into body, wheels and tear-off parts.
Usage, from crash/: python3 -I tools/convert_cars.py buggy.glb truck.glb jeep.glb   (needs numpy and Pillow)
Writes js/fang-model.js, js/hauler-model.js, js/scout-model.js and models/fang-*.jpg, models/hauler-*.jpg."""
import base64, io, json, struct, sys
import numpy as np
from PIL import Image
b = lambda a: base64.b64encode(a.tobytes()).decode()
def load(f):
    d = open(f, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); B = d[28 + n:]
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]; t = np.dtype({5126: '<f4', 5125: '<u4', 5123: '<u2'}[a['componentType']]); o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride') or k * t.itemsize
        return np.ndarray((a['count'], k), t, B, o, (st, t.itemsize)).copy()
    def pic(i, out, size):
        v = j['bufferViews'][j['images'][i]['bufferView']]; o = v.get('byteOffset', 0); Image.open(io.BytesIO(B[o:o + v['byteLength']])).convert('RGB').resize((size, size), Image.LANCZOS).save(out, quality=88)
    return j, acc, pic
def pack(P, N, UV, I, S, c):
    u, ix = np.unique(I, return_inverse=True); ix = ix.ravel(); q = P[u].astype(float); q[:, [0, 2]] *= -1; q = q * S - c; m = float(abs(q).max()); nn = N[u].copy(); nn[:, [0, 2]] *= -1
    o = dict(c=[round(float(x), 4) for x in c], m=m, p=b(np.round(q / m * 32767).astype('<i2')), n=b(np.round(np.clip(nn, -1, 1) * 127).astype('i1')), i=b(ix.astype('<u4')))
    if UV is not None: o['u'] = b(UV[u].astype('<f4'))
    return o
def mid(P, I, S):
    q = P[np.unique(I)] * S; q[:, [0, 2]] *= -1; return (q.min(0) + q.max(0)) / 2
def wheel(P, T, W, xin, pad):   # model front is +z; its -x side is the game's +x
    g = np.zeros(len(T), int)
    for k, (s, z, y, r) in enumerate(W): g[(np.hypot(T[..., 2] - z, T[..., 1] - y) < r + pad).all(1) & (T[..., 0] * s > xin).all(1)] = k + 1
    return g
def onepiece(f, name, const, up, S, W, xin, pad, parts):
    j, acc, pic = load(f); p = j['meshes'][0]['primitives'][0]; P, N, UV = (acc(p['attributes'][k]) for k in ('POSITION', 'NORMAL', 'TEXCOORD_0')); I = acc(p['indices']).reshape(-1, 3)
    if up == 'z': P, N = (np.stack([a[:, 0], -a[:, 2], a[:, 1]], 1) for a in (P, N))
    P[:, 1] -= P[:, 1].min(); T = P[I]; g = wheel(P, T, W, xin, pad); C = T.mean(1)
    for k, q in enumerate(parts): g[(g == 0) & q(T, C)] = 5 + k
    out = []
    for k in range(5 + len(parts)):
        t = I[g == k]; w = W[k - 1] if 1 <= k <= 4 else None; q = mid(P, t, S)
        c = np.zeros(3) if k == 0 else np.array([q[0], w[2] * S, -w[1] * S]) if w else q
        print(name, k, len(t), 'tris, centre', c.round(2)); out.append(pack(P, N, UV, t, S, c))
    open(f'js/{name}-model.js', 'w').write(f"'use strict';\n/* Made by tools/convert_cars.py: body, 4 wheels, then the parts that tear off. */\nconst {const} = " + json.dumps(out) + ';\n'); return pic
X, Y, Z = 0, 1, 2
pic = onepiece(sys.argv[1], 'fang', 'FANG', 'z', 4.3, [(-1, .365, .131, .128), (1, .365, .131, .128), (-1, -.366, .131, .13), (1, -.366, .131, .13)], .168, .006, [
    lambda T, C: (C[:, Y] > .435) & (abs(C[:, Z] + .08) < .22),                                                   # torn cloth roof
    lambda T, C: (abs(C[:, X]) < .2) & (C[:, Z] > .125) & (C[:, Z] < .40) & (C[:, Y] > .30 - (C[:, Z] - .14) * .24),  # bonnet
    lambda T, C: (C[:, X] < -.135) & (C[:, Z] > -.15) & (C[:, Z] < .125) & (C[:, Y] > .135) & (C[:, Y] < .28),
    lambda T, C: (C[:, X] > .135) & (C[:, Z] > -.15) & (C[:, Z] < .125) & (C[:, Y] > .135) & (C[:, Y] < .28)])
pic(0, 'models/fang-color.jpg', 2048)
pic = onepiece(sys.argv[2], 'hauler', 'HAULER', 'y', 2.95, [(-1, .474, .222, .222), (1, .474, .222, .222), (-1, -.55, .222, .222), (1, -.55, .222, .222)], .24, .008, [
    lambda T, C: (T[..., Y] > 1.105).all(1) & (C[:, Z] > .0),            # front pair of spare tyres with the rack rail
    lambda T, C: (T[..., Y] > 1.105).all(1) & (C[:, Z] <= .0),
    lambda T, C: (T[..., Z] > .80).all(1) & (C[:, Y] < .66),             # bull bar
    lambda T, C: (T[..., Z] < -.875).all(1) & (C[:, Y] > .5)])           # ladder
pic(0, 'models/hauler-color.jpg', 2048); pic(1, 'models/hauler-orm.jpg', 1024); pic(2, 'models/hauler-normal.jpg', 1024)
# the 4x4 is made of separate plain pieces: only shapes and material numbers are kept, the game paints them
j, acc, _ = load(sys.argv[3]); S = 1.36; G = {}
for p in j['meshes'][0]['primitives']:
    P, N = (acc(p['attributes'][k]) for k in ('POSITION', 'NORMAL')); I = acc(p['indices']).reshape(-1, 3); _, w = np.unique(P.round(5), axis=0, return_inverse=True); w = w.ravel(); par = list(range(w.max() + 1))
    def find(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    for t in w[I]:
        for q in t[1:]: par[find(q)] = find(t[0])
    r = np.array([find(a) for a in w[I[:, 0]]])
    for k in np.unique(r):
        t = I[r == k]; q = P[np.unique(t)]; lo, hi = q.min(0), q.max(0); c = (lo + hi) / 2
        if hi[1] > 2: continue                                            # long aerial
        rr = max(abs(q[:, 1] - .36).max(), 0)
        if abs(c[0]) > .49 and abs(abs(c[2]) - 1.05) < .16 and hi[1] < .73: a = 1 + (0 if c[2] > 0 else 2) + (c[0] > 0)   # wheels
        elif c[2] < -1.36 and .7 < c[1] < .9 and abs(c[0]) < .1: a = 5     # spare wheel
        elif lo[1] > .99 and lo[2] > .4: a = 6                             # windscreen
        elif lo[2] > 1.69 and c[1] < .5: a = 7                             # bumper
        else: a = 0
        G.setdefault(a, []).append((p['material'], P, N, t))
W = [(-1, 1.05), (1, 1.05), (-1, -1.05), (1, -1.05)]; out = []
for a in range(8):
    al = np.concatenate([P[np.unique(t)] for _, P, _, t in G[a]]) * S; al[:, [0, 2]] *= -1; c = np.zeros(3) if a == 0 else (al.min(0) + al.max(0)) / 2
    print('scout', a, sum(len(t) for *_, t in G[a]), 'tris, centre', c.round(2)); by = {}
    for m, P, N, t in G[a]: by.setdefault(m, []).append((P, N, t))
    out.append(dict(c=[round(float(x), 4) for x in c], g=[dict(k=int(m), **pack(L[0][0], L[0][1], None, np.concatenate([t for *_, t in L]), S, c)) for m, L in by.items()]))
open('js/scout-model.js', 'w').write("'use strict';\n/* Made by tools/convert_cars.py from \"Light Utility 4x4\" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0\n   (https://creativecommons.org/licenses/by/4.0/). Changed: cut into parts, aerial and textures left out, armour and gun added in the game. */\nconst SCOUT = " + json.dumps(out) + ';\n')

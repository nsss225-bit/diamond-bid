"""Cuts the supplied one-piece car (GLB) into body, four wheels and three tear-off parts for Quill.
Usage, from crash/: python3 tools/split_quill.py car.glb   (needs numpy and Pillow)
Writes js/quill-model.js and models/quill-*.jpg."""
import base64, io, json, struct, sys
import numpy as np
from PIL import Image
d = open(sys.argv[1], 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); B = d[28 + n:]
def acc(i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
    return np.frombuffer(B, {5126: '<f4', 5125: '<u4', 5123: '<u2'}[a['componentType']], a['count'] * k, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, k)
for i, (name, size) in enumerate([('color', 2048), ('orm', 1024), ('normal', 1024)]):
    v = j['bufferViews'][j['images'][i]['bufferView']]; o = v.get('byteOffset', 0)
    Image.open(io.BytesIO(B[o:o + v['byteLength']])).convert('RGB').resize((size, size), Image.LANCZOS).save(f'models/quill-{name}.jpg', quality=88)
p = j['meshes'][0]['primitives'][0]; P, N, UV = (acc(p['attributes'][k]) for k in ('POSITION', 'NORMAL', 'TEXCOORD_0')); I = acc(p['indices']).reshape(-1, 3)
S = 2.55; Y0 = P[:, 1].min(); T = P[I]
g = np.zeros(len(I), int)   # 0 body, 1-4 wheels, 5 roof rack, 6 bull bar, 7 spoiler
W = [(-1, .454, .158), (1, .454, .158), (-1, -.584, .166), (1, -.584, .166)]; CY = -.269
for k, (s, z, r) in enumerate(W):   # model front is +z; its -x side is the game's +x
    g[(np.hypot(T[..., 2] - z, T[..., 1] - CY) < r).all(1) & (T[..., 0] * s > .27).all(1)] = k + 1
C = T.mean(1); body = g == 0
g[body & (C[:, 1] > .232) & (abs(C[:, 2] + .33) < .36)] = 5
g[body & (T[..., 2] > .855).all(1) & (C[:, 1] < .0)] = 6
g[body & (T[..., 2] < -.66).all(1) & (T[..., 1] > .135).all(1) & (abs(T[..., 0]) < .3).all(1)] = 7
b = lambda a: base64.b64encode(a.tobytes()).decode(); out = []
for k in range(8):
    u, ix = np.unique(I[g == k], return_inverse=True); ix = ix.ravel(); q = P[u].astype(float); q[:, 1] -= Y0; q[:, [0, 2]] *= -1; q *= S
    if 1 <= k <= 4: c = np.array([(q[:, 0].min() + q[:, 0].max()) / 2, (CY - Y0) * S, -W[k - 1][1] * S])
    else: c = (q.min(0) + q.max(0)) / 2 * (k > 0)
    q -= c; m = float(abs(q).max()); nn = N[u].copy(); nn[:, [0, 2]] *= -1; print(k, len(ix) // 3, 'tris, centre', c.round(2))
    out.append(dict(c=[round(float(x), 4) for x in c], m=m, p=b(np.round(q / m * 32767).astype('<i2')), n=b(np.round(np.clip(nn, -1, 1) * 127).astype('i1')), u=b(UV[u].astype('<f4')), i=b(ix.astype('<u4'))))
open('js/quill-model.js', 'w').write("'use strict';\n/* Made by tools/split_quill.py: body, 4 wheels, roof rack, bull bar, spoiler. */\nconst QUILL = " + json.dumps(out) + ';\n')

"""Fits the oval Roman amphitheatre GLB round the game's circular ring.
Usage, from crash/: python3 -I tools/convert_arena.py amphitheatre.glb   (needs numpy)
Writes js/amphi-model.js. The oval becomes half a circle (the game draws it twice); the outer arcade is turned to face the ring as a gallery."""
import base64, json, struct, sys
import numpy as np
d = open(sys.argv[1], 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); B = d[28 + n:]
def acc(i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
    return np.frombuffer(B, {5126: '<f4', 5125: '<u4', 5123: '<u2'}[a['componentType']], a['count'] * k, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, k)
V = {}; I = []; M = []; FI = []; FM = []
def put(q): k = tuple(np.round(q, 3)); return V.setdefault(k, len(V))
for m in j['meshes'][1:]:  # 0 is the sand floor; the game has its own
    q = m['primitives'][0]; P = acc(q['attributes']['POSITION']).astype(float); T = acc(q['indices']).reshape(-1, 3); x, y, z = P.T; mat = q['material']
    lo = np.full(len(P), -8.9); hi = np.full(len(P), 60.)
    for _ in range(40): s = (lo + hi) / 2; f = (x / (16 + s)) ** 2 + (z / (9 + s)) ** 2 > 1; lo = np.where(f, s, lo); hi = np.where(f, hi, s)
    t = np.arctan2(z / (9 + s), x / (16 + s))
    for tri in T:
        a = t[tri].copy(); a[a < a[0] - np.pi] += 2 * np.pi; a[a > a[0] + np.pi] -= 2 * np.pi; S = s[tri]; Y = y[tri]; out = S.min() > 17.2
        if out:  # the outside front, seen from the race track
            v = [put((72.6 + (S[k] - 17.2) * 1.35, Y[k] * 1.2, a[k] / 2)) for k in range(3)]
            if len(set(v)) == 3: FI.append(v); FM.append(mat)
        if out and Y.min() < 5.75: continue  # lower outside storey: never seen from the ring
        if out: r = 78.4 - (S - 17.2) * 1.3; h = (Y - 5.8) * 1.3 + 14.2
        else: r = 44.1 + (S + .6) * 1.35; h = Y * 1.25 + .9
        if not out and h.max() < 1: continue
        v = [put((r[k], h[k], a[k] / 2)) for k in range(3)]
        if len(set(v)) == 3: I.append(v[::-1] if out else v); M.append(mat)
V = np.array(list(V)); print(len(V), 'points', len(I), 'triangles', V.min(0), V.max(0)); s = np.array([80, 40, 4.])
e = lambda a: base64.b64encode(a.tobytes()).decode()
open('js/amphi-model.js', 'w').write("'use strict';\n/* Made by tools/convert_arena.py from \"Roman amphitheatre, small (generic)\" by Innerscene Corp (innerscene.com), CC0 1.0.\n   Points are radius, height, angle. */\nconst AMPHI = " + json.dumps(dict(s=list(s), v=e(np.round(V / s * 32767).astype('<i2')), i=e(np.array(I).astype('<u2' if len(V) < 65536 else '<u4')), w=2 if len(V) < 65536 else 4, m=e(np.array(M).astype('u1')), fi=e(np.array(FI).astype('<u2' if len(V) < 65536 else '<u4')), fm=e(np.array(FM).astype('u1')))) + ';\n')

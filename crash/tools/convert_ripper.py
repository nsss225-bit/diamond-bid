"""Turns the Rustfang GLB (1360 named pieces) into the game's Ripper: body, four wheels and parts that tear off.
Usage, from crash/: python3 tools/convert_ripper.py car.glb   (needs numpy and Pillow)
Writes js/ripper-model.js and models/ripper-steel.jpg."""
import base64, io, json, re, struct, sys
import numpy as np
from PIL import Image
d = open(sys.argv[1], 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); B = d[28 + n:]
def view(i): v = j['bufferViews'][i]; o = v.get('byteOffset', 0); return B[o:o + v['byteLength']]
def acc(i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
    return np.frombuffer(B, {5126: '<f4', 5125: '<u4', 5123: '<u2'}[a['componentType']], a['count'] * k, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, k)
print('textures', j['textures'], 'normal', j['materials'][1].get('normalTexture'))
im = Image.open(io.BytesIO(view(j['images'][0]['bufferView']))).convert('RGB'); print('image', im.size); im.resize((1024, 1024), Image.LANCZOS).save('models/ripper-steel.jpg', quality=90)
def rot(q):
    x, y, z, w = q; return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
WHEEL = r'All-terrain|Individual chevron|Raised sidewall|Rim flange|Wheel barrel|Brake disc|Mismatched rim|Wheel hub|Hub dust|Tire valve|Solid salvaged steel rim|Black stamped'
RAM = r'^Ram |ram crossbeam|ram spike|Spike welded'
HOOD = r'hood|Hood|Weld seam substrate|Stacked weld'
ENGINE = r'engine|Engine|V8|valve cover|Valve cover|Ignition|Roots|Blower|blower|Pulley|intake|Intake|Throttle|Fuel feed'
RACK = r'[Cc]argo rack|jerry|Jerry|Fuel filler|Fuel cap|Stamped can|over can|under can|ratchet|Ratchet|Buckle'
DOOR = r'^Slab door|Door |door patch|door hinge'
NAMES = ['body', 'wheel FR', 'wheel FL', 'wheel RR', 'wheel RL', 'ram', 'bonnet', 'engine', 'fuel rack', 'door R', 'door L']
WC = [(-1.04, .44, 1.27), (1.04, .44, 1.27), (-1.04, .44, -1.30), (1.04, .44, -1.30)]
G = [[] for _ in NAMES]
def box(P):  # a bevelled tread block is 44 triangles; a plain box looks the same at this size
    a, b = P.min(0), P.max(0); c = [np.array([(a, b)[i & 1][0], (a, b)[i >> 1 & 1][1], (a, b)[i >> 2][2]]) for i in range(8)]; V = []; N = []; I = []
    for f, nn in (((0, 4, 6, 2), (-1, 0, 0)), ((1, 3, 7, 5), (1, 0, 0)), ((0, 1, 5, 4), (0, -1, 0)), ((2, 6, 7, 3), (0, 1, 0)), ((0, 2, 3, 1), (0, 0, -1)), ((4, 5, 7, 6), (0, 0, 1))):
        o = len(V); V += [c[k] for k in f]; N += [nn] * 4; I += [[o, o + 1, o + 2], [o, o + 2, o + 3]]
    return np.array(V), np.array(N, float), np.zeros((24, 2)), np.array(I)
for x in j['nodes']:
    q = j['meshes'][x['mesh']]['primitives'][0]; at = q['attributes']; P, N, U, I = acc(at['POSITION']), acc(at['NORMAL']), acc(at['TEXCOORD_0']), acc(q['indices']).reshape(-1, 3); nm = re.sub(r'\.\d+$', '', x['name'])
    if nm.startswith('Individual chevron'): P, N, U, I = box(P)
    R = rot(x.get('rotation', [0, 0, 0, 1])); P = P @ R.T + np.array(x.get('translation', [0, 0, 0])); N = N @ R.T; c = (P.min(0) + P.max(0)) / 2
    wd = [np.hypot(c[1] - w[1], c[2] - w[2]) if w[0] * c[0] > 0 else 9 for w in WC]; k = 0
    if re.search(WHEEL, nm): k = 1 + int(np.argmin(wd))
    elif re.search(RAM, nm): k = 5
    elif re.search(DOOR, nm): k = 9 if c[0] < 0 else 10
    elif re.search(RACK, nm): k = 8
    elif re.search(ENGINE, nm): k = 7
    elif re.search(HOOD, nm): k = 6
    elif nm == 'Hex bolt':
        if min(wd) < .4 and abs(c[0]) > 1.0: k = 1 + int(np.argmin(wd))
        elif c[2] > 2.08: k = 5
        elif c[1] > 1.55: k = 7
        elif c[1] > .98 and c[2] > .55: k = 6
        elif abs(c[0]) > .92 and -.75 < c[2] < .66: k = 9 if c[0] < 0 else 10
    G[k].append((P, N, U, I, q['material']))
def split(P, N, U, M, I, mx):  # cut long edges so dents can bend big flat panels
    P, N, U, M = list(P), list(N), list(U), list(M); st = [tuple(t) for t in I]; out = []; mid = {}
    def m(a, b):
        k = (min(a, b), max(a, b))
        if k not in mid: v = N[a] + N[b]; mid[k] = len(P); P.append((P[a] + P[b]) / 2); N.append(v / (np.linalg.norm(v) or 1)); U.append((U[a] + U[b]) / 2); M.append(M[a])
        return mid[k]
    while st:
        a, b, c = st.pop(); e = [np.sum((P[a] - P[b]) ** 2), np.sum((P[b] - P[c]) ** 2), np.sum((P[c] - P[a]) ** 2)]; k = int(np.argmax(e))
        if e[k] <= mx * mx: out.append((a, b, c)); continue
        if k == 0: q = m(a, b); st += [(a, q, c), (q, b, c)]
        elif k == 1: q = m(b, c); st += [(a, b, q), (a, q, c)]
        else: q = m(c, a); st += [(a, b, q), (q, b, c)]
    return map(np.array, (P, N, U, M, out))
b64 = lambda a: base64.b64encode(a.tobytes()).decode(); out = []; tot = 0
for k, L in enumerate(G):
    o = 0; I = []
    for t in L: I.append(t[3].astype(int) + o); o += len(t[0])
    P, N, U = (np.concatenate([t[i] for t in L]).astype(float) for i in range(3)); M = np.concatenate([[t[4]] * len(t[0]) for t in L]); I = np.concatenate(I)
    P, N, U, M, I = split(P, N, U, M, I, .45 if k == 0 else 9)
    P[:, [0, 2]] *= -1; N[:, [0, 2]] *= -1; c = np.zeros(3) if k == 0 else np.array(WC[k - 1]) * [-1, 1, -1] if k < 5 else (P.min(0) + P.max(0)) / 2; P -= c; m = abs(P).max(); u = max(abs(U).max(), 1e-6); tot += len(I)
    print(NAMES[k], len(I), 'tris', 'centre', c.round(2), 'size', (P.max(0) - P.min(0)).round(2)); out.append(dict(c=[round(float(x), 4) for x in c], m=float(m), um=float(u), p=b64(np.round(P / m * 32767).astype('<i2')), n=b64(np.round(np.clip(N, -1, 1) * 127).astype('i1')), u=b64(np.round(U / u * 32767).astype('<i2')), k=b64(M.astype('u1')), i=b64(I.astype('<u4'))))
print('total', tot)
mats = [[round(v, 4) for v in m['pbrMetallicRoughness'].get('baseColorFactor', [1, 1, 1, 1])[:3]] + [m['pbrMetallicRoughness'].get('metallicFactor', 1), m['pbrMetallicRoughness'].get('roughnessFactor', 1), int('baseColorTexture' in m['pbrMetallicRoughness'])] for m in j['materials']]
open('js/ripper-model.js', 'w').write("'use strict';\n/* Made by tools/convert_ripper.py. Model: \"Wasteland Interceptor - Rustfang\", made with WillItBlender, CC0 1.0\n   https://willitblender.dev/assets/20c67f79-9122-4380-a7ce-c78a9547ec5a */\nconst RIPPER = " + json.dumps(dict(mats=mats, parts=out)) + ';\n')

"""python pack.py <scene folder> <assets folder>: cleans the traced light and writes light_*.webp (cube roots, 8 bits)"""
import sys, json, os, numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter
D, OUT = sys.argv[1], sys.argv[2]; M = json.load(open(D + '/scene.json')); AT = M['plan']['at']; BOX = M['box']; ex, ez = M['edge']['x'], M['edge']['z']; W, H = M['wide'], M['plan']['tall']; rng = np.random.default_rng(1)
solid = np.array([[b['x'] - b['w'], b['y'] or -1, b['z'] - b['d'], b['x'] + b['w'], b['h'], b['z'] + b['d']] for b in BOX]); free = np.array([bool(b.get('bar')) or b.get('m') == 'none' for b in BOX])
def buried(p, lo, hi, own=-1):  # patches pressed against or inside another block see nothing; they must not darken their neighbours
    out = np.zeros(p.shape[:-1], bool); e = .004
    for k in np.nonzero((solid[:, :3] - e < hi).all(1) & (solid[:, 3:] + e > lo).all(1) & ~free)[0]:
        if k != own: out |= ((p > solid[k, :3] - e) & (p < solid[k, 3:] + e)).all(-1)
    return out
def save(name, a, top):
    q = np.cbrt(np.clip(a / top, 0, 1)) * 255; q = np.clip(np.floor(q + rng.random(q.shape[:2] + (1,))), 0, 255).astype(np.uint8); write(name, q)
def write(name, q):
    f = f'{OUT}/light_{name}.webp'; Image.fromarray(q[::-1]).save(f, lossless=name.startswith('air'), quality=90 if name.startswith('map') else 100, method=6); print(name, q.shape, os.path.getsize(f) // 1024, 'KB')
def charts():
    for key, r in AT.items():
        x, y, w, h = r[:4]; sx, sy = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h)
        if key == 'floor': p = np.stack([(sx - .5) * ex * 2, sx * 0 + .01, (sy - .5) * ez * 2], -1); yield x, y, w, h, buried(p, p.min((0, 1)), p.max((0, 1))); continue
        s, t = (sy, sx) if r[4] else (sx, sy); i, f = divmod(int(key), 6); b = BOX[i]; y0 = b['y'] or 0; A, B, C = b['w'] * 2, b['d'] * 2, b['h'] - y0; o = .01; full = np.ones_like(s)
        if f < 2: g = 1 - 2 * f; p = [full * (b['x'] + g * (b['w'] + o)), y0 + t * C, b['z'] + g * (.5 - s) * B]
        elif f < 4: g = 1 if f == 2 else -1; p = [b['x'] + (s - .5) * A, full * (b['h'] + o if g > 0 else y0 - o), b['z'] + g * (.5 - t) * B]
        else: g = 1 if f == 4 else -1; p = [b['x'] + g * (s - .5) * A, y0 + t * C, full * (b['z'] + g * (b['d'] + o))]
        p = np.stack(p, -1); yield x, y, w, h, buried(p, p.min((0, 1)), p.max((0, 1)), i)
CH = list(charts()); print('patches buried', sum(c[4].sum() for c in CH), 'of', sum(c[4].size for c in CH))
def tidy(a, blur):
    out = np.zeros_like(a)
    for x, y, w, h, bad in CH:
        c = a[y:y + h, x:x + w]
        if bad.all(): continue
        ok = (~bad).astype(np.float32); k = gaussian_filter(ok, blur, mode='nearest') + 1e-6; s = np.stack([gaussian_filter(c[..., j] * ok, blur, mode='nearest') / k for j in range(3)], -1)
        if bad.any(): j, i = distance_transform_edt(bad, return_distances=False, return_indices=True); s = s[j, i]
        out[y - 1:y + h + 1, x - 1:x + w + 1] = np.pad(s, ((1, 1), (1, 1), (0, 0)), 'edge')
    return out
L = lambda n: np.load(f'{D}/{n}.npy')
m = tidy(L('sun') + L('sky'), .55); lum = m @ [.3, .6, .1]; fx, fy, fw, fh = AT['floor'][:4]; print('floor light, middle', np.median(lum[fy:fy + fh, fx:fx + fw]).round(3), 'brightest', lum.max().round(2)); save('map', m, 2.); save('map_lamps', tidy(L('lamps'), .7), 4.)
nx, nz, ny = ex * 2, ez * 2, len(M['layers']); c = lambda n: L(n).reshape(-1, 3)[:nx * nz * ny * 6].reshape(nx, nz, ny, 6, 3)
gx, gz, gy = np.meshgrid(np.arange(nx) - ex + .5, np.arange(nz) - ez + .5, M['layers'], indexing='ij'); p = np.stack([gx, gy, gz], -1); bad = buried(p, p.min((0, 1, 2)), p.max((0, 1, 2))) | L('inside').reshape(nx, nz, ny); ix = distance_transform_edt(bad, sampling=(1, 1, 1.5), return_distances=False, return_indices=True); print('air points buried', bad.sum(), 'of', bad.size)
n = (c('air_sun') + c('air_sky'))[tuple(ix)]; l = c('air_lamps')[tuple(ix)]; mean = n.mean(3); y = n @ [.3, .6, .1]; d = np.stack([(y[..., j * 2] - y[..., j * 2 + 1]) * .5 * g for j, g in ((0, 1), (2, 1), (1, -1))], -1) / np.maximum(mean @ [.3, .6, .1], 1e-4)[..., None]
flat = lambda a: np.concatenate([a[:, :, i].transpose(1, 0, 2) for i in range(ny)], 1)
save('air', flat(mean), 2.); save('air_lamps', flat(l.mean(3)), 4.); write('air_dir', np.clip(np.round((flat(d) / 6 + .50196) * 255), 0, 255).astype(np.uint8))

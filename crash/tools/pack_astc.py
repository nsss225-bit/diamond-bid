"""Pack the pictures for phones: ASTC stays compressed on the graphics chip, so it needs about a fifth of the memory.

pip install numpy pillow astc-encoder-py ; python tools/pack_astc.py [name ...]
Writes models/<name>.bin = 'ASTC', width, height, block, levels (uint16 each), then every mip level.
Run it again after changing a picture."""
import sys, os, struct, glob
import numpy as np, astc_encoder as A
from PIL import Image
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'models')
LIN = lambda n: n.endswith(('-b', '-normal', '-orm'))
FLIP = ('sandstone', 'rock', 'dirt', 'gravel', 'redsand', 'wall', 'cliff', 'sky', 'leaf', 'bark', 'litter')  # three.js turns these over, the cars' and people's not
SW = A.ASTCSwizzle.from_str('RGBA')

def enc(im, b, srgb):
    c = A.ASTCContext(A.ASTCConfig(A.ASTCProfile.LDR_SRGB if srgb else A.ASTCProfile.LDR, b, b, 1, A.ASTCQualityPreset.MEDIUM), 1)
    h, w = im.shape[:2]; d = c.compress(A.ASTCImage(A.ASTCType.U8, w, h, 1, im.tobytes()), SW)
    o = c.decompress(d, A.ASTCImage(A.ASTCType.U8, w, h), SW); q = np.frombuffer(o.data, np.uint8).reshape(im.shape)
    return d, 10 * np.log10(65025 / max(1e-9, ((q[..., :3].astype(float) - im[..., :3]) ** 2).mean()))

def half(f):
    h, w = f.shape[:2]
    if h > 1: f = (f[0::2] + f[1::2]) / 2
    if w > 1: f = (f[:, 0::2] + f[:, 1::2]) / 2
    return f

for p in sorted(glob.glob(D + '/*.jpg') + glob.glob(D + '/*.webp')):
    n = os.path.basename(p).rsplit('.', 1)[0]
    if n == 'cover' or (sys.argv[1:] and n not in sys.argv[1:]): continue
    im = np.array(Image.open(p).convert('RGBA')); srgb = not LIN(n)
    if n.startswith(FLIP): im = im[::-1].copy()
    b = 5; d, q = enc(im, 5, srgb)
    if q < 38: b = 4; d, q = enc(im, 4, srgb)
    out = [d]; f = im.astype(np.float32) / 255
    if srgb: f[..., :3] **= 2.2
    if not n.startswith('sky'):
        while max(f.shape[:2]) > 1:
            f = half(f); g = f.copy()
            if srgb: g[..., :3] **= 1 / 2.2
            out.append(enc((g * 255 + .5).astype(np.uint8), b, srgb)[0])
    open(f'{D}/{n}.bin', 'wb').write(b'ASTC' + struct.pack('<4H', im.shape[1], im.shape[0], b, len(out)) + b''.join(out))
    print(n, f'{b}x{b}', 'psnr %.1f' % q, sum(map(len, out)) // 1024, 'KB', flush=True)

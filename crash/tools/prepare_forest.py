"""Make the forest pictures: bark, leaves, fern and forest floor.

npm pack @dgreenheck/ez-tree (MIT; its bark scans come from Poly Haven and TextureCan) and unpack it, then:
python tools/prepare_forest.py <unpacked>/package        then run tools/pack_astc.py on the new names."""
import sys, os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
P = sys.argv[1]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'models')
L = lambda p, m='RGB': np.array(Image.open(f'{P}/src/{p}').convert(m)).astype(np.float32)
rng = np.random.default_rng(7)

def save(n, a, q=88): Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(f'{OUT}/{n}', quality=q)

for t in ('pine', 'birch', 'oak'):
    b = f'lib/assets/bark/{t}_'; c, ao, n, r = (L(f'{b}{k}_1k.jpg') for k in ('color', 'ao', 'normal', 'roughness'))
    save(f'bark-{t}-a.jpg', c * (.35 + .65 * ao[..., :1] / 255)); save(f'bark-{t}-b.jpg', np.dstack([n[..., 0], n[..., 1], r[..., 0]]))

def spread(a):
    """fill the empty part of a cut-out with the colour next to it, so edges never go dark or white"""
    lv = [np.dstack([a[..., :3] * (a[..., 3:] / 255), a[..., 3:] / 255])]
    while lv[-1].shape[0] > 1: q = lv[-1]; lv.append((q[0::2, 0::2] + q[1::2, 0::2] + q[0::2, 1::2] + q[1::2, 1::2]) / 4)
    f = lv[-1][..., :3] / np.maximum(lv[-1][..., 3:], 1e-6)
    for q in lv[-2::-1]:
        f = f.repeat(2, 0).repeat(2, 1); w = np.clip(q[..., 3:] * 1.5, 0, 1); f = q[..., :3] / np.maximum(q[..., 3:], 1e-6) * w + f * (1 - w)
    return np.dstack([f, a[..., 3]])

def cut(n, a): Image.fromarray(np.clip(spread(a), 0, 255).astype(np.uint8), 'RGBA').save(f'{OUT}/{n}.webp', quality=90, exact=True)
for s, d in (('pine', 'pine'), ('aspen', 'birch'), ('oak', 'oak')): cut('leaf-' + d, L(f'lib/assets/leaves/{s}_color.png', 'RGBA'))

# a fern frond: a stem with leaflets that shorten towards the tip, each cut into teeth
S = 2048; im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
def blade(x, y, a, l, w, c):
    p = []; N = 9
    for sd in (1, -1):
        for i in range(N + 1):
            t = (i if sd > 0 else N - i) / N; e = w * math.sin(math.pi * min(1, t * .86 + .14)) ** .8 * (1 - t * .55) * (1.0 if i % 2 else .62)
            p.append((x + math.cos(a) * l * t - math.sin(a) * e * sd, y + math.sin(a) * l * t + math.cos(a) * e * sd))
    d.polygon(p, fill=c); d.line([(x, y), (x + math.cos(a) * l * .92, y + math.sin(a) * l * .92)], fill=tuple(int(v * 1.25) for v in c[:3]) + (255,), width=3)
for i in range(56):
    t = i / 55; y = S * (.985 - .97 * t); x = S / 2 + math.sin(t * 2.2) * 40; l = S * .46 * (math.sin(math.pi * min(1, .20 + t * .8)) ** .75) * (1 - t * .25) + 14
    for sd in (-1, 1):
        g = rng.uniform(.8, 1.15); c = (int(62 * g), int(98 * g), int(34 * g), 255); blade(x, y, (-.30 - .45 * t if sd > 0 else math.pi + .30 + .45 * t), l * rng.uniform(.92, 1.05), S * .0155 * (1 - t * .5), c)
d.line([(S / 2 + math.sin(t / 40 * 2.2) * 40, S * (1 - .985 * t / 40)) for t in range(41)], fill=(104, 96, 52, 255), width=11)
cut('leaf-fern', np.array(im.resize((512, 512), Image.LANCZOS)).astype(np.float32))

# forest floor: dark soil under needles, twigs and fallen leaves; H is height, for the bumps
S = 2048; soil = np.array(Image.open(f'{P}/src/app/public/dirt_color.jpg').convert('RGB').resize((S, S), Image.LANCZOS))
col = Image.fromarray(soil); H = Image.fromarray((soil.mean(2) * .35).astype(np.uint8)); dc = ImageDraw.Draw(col); dh = ImageDraw.Draw(H)
src = [L('lib/assets/leaves/aspen_color.png', 'RGBA'), L('lib/assets/leaves/oak_color.png', 'RGBA')]
def shape(k, l):
    if k: return [(l * t, sd * l * .30 * math.sin(math.pi * t ** .8) * (1 + .34 * math.sin(t * 21))) for sd, T in ((1, np.linspace(0, 1, 22)), (-1, np.linspace(1, 0, 22))) for t in T]
    return [(l * t, sd * l * .38 * math.sin(math.pi * t) ** .75 * (1 - t * .35)) for sd, T in ((1, np.linspace(0, 1, 14)), (-1, np.linspace(1, 0, 14))) for t in T]
def around(f):
    for ox in (-S, 0, S):
        for oy in (-S, 0, S): f(ox, oy)
PAL = [(112, 74, 40), (134, 92, 44), (92, 58, 36), (150, 112, 52), (76, 52, 36), (124, 66, 34), (168, 134, 62), (98, 78, 52)]
N = 5200
for i in range(N):
    z = i / N; x, y, a = rng.uniform(0, S), rng.uniform(0, S), rng.uniform(0, 6.283); u = rng.random()
    if u < .42:                                                     # pine needles
        l = rng.uniform(40, 80); g = rng.uniform(.7, 1.2); c = tuple(int(v * g) for v in (128, 88, 52)); q = [(x + math.cos(a) * l * t - math.sin(a) * 5 * math.sin(3 * t), y + math.sin(a) * l * t + math.cos(a) * 5 * math.sin(3 * t)) for t in (0, .33, .66, 1)]
        def f(ox, oy):
            r = [(px + ox, py + oy) for px, py in q]
            if all(-90 < v < S + 90 for p in r for v in p): dc.line([(px + 2, py + 3) for px, py in r], fill=(24, 17, 12), width=4); dc.line(r, fill=c, width=3); dh.line(r, fill=int(90 + z * 60), width=3)
        around(f)
    elif u < .47:                                                   # twigs
        l = rng.uniform(120, 330); w = int(rng.uniform(6, 13)); q = [(x, y)]
        for _ in range(4): a += rng.uniform(-.25, .25); q.append((q[-1][0] + math.cos(a) * l / 4, q[-1][1] + math.sin(a) * l / 4))
        def f(ox, oy):
            r = [(px + ox, py + oy) for px, py in q]
            if any(-20 < px < S + 20 and -20 < py < S + 20 for px, py in r): dc.line([(px + 5, py + 7) for px, py in r], fill=(18, 13, 10), width=w + 5); dc.line(r, fill=(74, 58, 44), width=w); dc.line([(px - 1, py - 2) for px, py in r], fill=(112, 92, 72), width=max(2, w // 3)); dh.line(r, fill=int(140 + z * 60), width=w)
        around(f)
    else:                                                           # leaves, the later ones on top and fresher
        k = int(rng.random() < .45); l = rng.uniform(56, 104) * (1.15 if k else 1); g = rng.uniform(.55, 1.0) * (.72 + .42 * z); c = PAL[rng.integers(len(PAL))]; c = tuple(int(v * g) for v in c); ca, sa = math.cos(a), math.sin(a); q = [(x + ca * px - sa * py, y + sa * px + ca * py) for px, py in shape(k, l)]; h = int(80 + z * 110 + rng.uniform(-14, 14))
        def f(ox, oy):
            if not (-120 < x + ox < S + 120 and -120 < y + oy < S + 120): return
            r = [(px + ox, py + oy) for px, py in q]; dc.polygon([(px + 5, py + 7) for px, py in r], fill=(20, 14, 10)); dc.polygon(r, fill=c); m = r[len(r) // 2:]; dc.polygon(m, fill=tuple(int(v * .84) for v in c)); dc.line([r[0], r[len(r) // 2]], fill=tuple(int(v * .55) for v in c), width=3); dh.polygon(r, fill=h); dh.polygon(m, fill=max(0, h - 13)); dh.line([r[0], r[len(r) // 2]], fill=max(0, h - 24), width=3)
        around(f)
col = np.array(col.filter(ImageFilter.GaussianBlur(.8))).astype(np.float32) * (.80 + .34 * soil.mean(2, keepdims=True) / soil.mean())
h = np.array(H.filter(ImageFilter.GaussianBlur(1.6))).astype(np.float32); gx = (np.roll(h, 1, 1) - np.roll(h, -1, 1)) * .055; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .055; l = np.sqrt(gx * gx + gy * gy + 1)
half = lambda a: np.array(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS))
save('litter-a.jpg', half(col), 90); save('litter-b.jpg', half(np.dstack([gx / l * 127 + 128, gy / l * 127 + 128, 225 - h * .35])), 90)
m = (half(col).astype(np.float64) / 255) ** 2.2; print('litter mean', m.mean((0, 1)).round(3))
for t in ('pine', 'birch', 'oak'): m = (np.array(Image.open(f'{OUT}/bark-{t}-a.jpg')) / 255.) ** 2.2; print(t, m.mean((0, 1)).round(3))

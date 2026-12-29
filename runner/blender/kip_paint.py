"""Paints Kip's texture. Every texel arrives with its place on the body (pos), its part and its place on that part (par)."""
import numpy as np, math
from PIL import Image, ImageDraw, ImageFilter

lip = lambda x: 3.77 + .85 * x * x  # the line his mouth follows
hexc = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], 'f')
FUR, FUR2, SKIN, SKIN2 = hexc('7a4a2c'), hexc('452819'), hexc('d9a181'), hexc('b67a5c')
TEAL, RED, YEL, BLUE, NAVY = hexc('2b8481'), hexc('b83c3a'), hexc('dfa220'), hexc('30699a'), hexc('224e76')
CREAM, DENIM, DENIM2, LEATH, BLACK = hexc('f6efdc'), hexc('4d7ba3'), hexc('9dbdd3'), hexc('75553a'), hexc('2b2a30')

def noise(p, f, seed=0):
    """Smooth 3D value noise, 0 to 1."""
    f = np.broadcast_to(np.array(f, 'f'), (3,)); t = np.random.RandomState(seed).rand(32, 32, 32).astype('f'); q = p * f + 100; i = np.floor(q).astype(int); w = q - i; w = w * w * (3 - 2 * w); out = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): out = out + t[(i[..., 0] + a) % 32, (i[..., 1] + b) % 32, (i[..., 2] + c) % 32] * (w[..., 0] if a else 1 - w[..., 0]) * (w[..., 1] if b else 1 - w[..., 1]) * (w[..., 2] if c else 1 - w[..., 2])
    return out
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): t = np.asarray(t)[..., None]; return a * (1 - t) + b * t

# ---------- artwork ----------
def banana(d, cx, cy, r, a0, a1, w, fill, line, lw):
    n = 26; o, i = [], []
    for k in range(n + 1):
        t = k / n; a = math.radians(a0 + (a1 - a0) * t); h = w * (math.sin(math.pi * min(max(t * .92 + .04, 0), 1)) ** .6)
        o.append((cx + math.cos(a) * (r + h * .55), cy + math.sin(a) * (r + h * .55))); i.append((cx + math.cos(a) * (r - h * .45), cy + math.sin(a) * (r - h * .45)))
    pts = o + i[::-1]; d.polygon(pts, fill=fill); d.line(pts + pts[:1], fill=line, width=lw, joint='curve')
    m = [((a[0] * .6 + b[0] * .4), (a[1] * .6 + b[1] * .4)) for a, b in zip(o[4:-4], i[4:-4])]; d.line(m, fill=line, width=max(1, lw // 2), joint='curve')
def art_banana(splat=None):
    im = Image.new('RGBA', (640, 640)); d = ImageDraw.Draw(im); rs = np.random.RandomState(3)
    if splat:
        for k in range(26): a, r, s = rs.rand() * 6.3, 90 + rs.rand() * 190, 8 + rs.rand() * 34; d.ellipse([320 + math.cos(a) * r - s, 330 + math.sin(a) * r * .8 - s, 320 + math.cos(a) * r + s, 330 + math.sin(a) * r * .8 + s], fill=splat)
    line = (92, 58, 10, 255)
    for x, l in ((250, 90), (330, 130), (395, 70)): d.line([(x, 440), (x, 440 + l)], fill=(247, 178, 20, 255), width=15); d.ellipse([x - 11, 430 + l, x + 11, 452 + l], fill=(247, 178, 20, 255))
    banana(d, 190, 190, 215, -8, 88, 105, (253, 205, 40, 255), line, 9)
    banana(d, 330, 150, 235, 22, 112, 100, (255, 221, 74, 255), line, 9)
    d.line([(402, 170), (398, 118)], fill=line, width=30); d.line([(402, 168), (399, 126)], fill=(170, 130, 40, 255), width=16)
    return im
def art_tag():
    """The graffiti on his back: KIP, with an arrow, drips and overspray."""
    im = Image.new('RGBA', (1200, 760)); g = Image.new('RGBA', im.size); d = ImageDraw.Draw(g); ink = (22, 26, 38, 255); rs = np.random.RandomState(8)
    L = [[(210, 150), (175, 560)], [(430, 140), (215, 372), (330, 420), (470, 590)], [(610, 210), (575, 560)], [(622, 95), (618, 120)], [(790, 580), (820, 170), (985, 190), (1000, 330), (810, 395)],
         [(90, 640), (360, 675), (720, 650), (1090, 560)], [(1010, 520), (1100, 556), (1040, 640)], [(90, 245), (175, 180)], [(985, 190), (1090, 110)], [(470, 590), (545, 625)]]
    s = Image.new('RGBA', im.size); q = ImageDraw.Draw(s)
    for w, dd, col in ((104, q, (22, 26, 38, 90)), (74, d, ink)):
        for l in L:
            ww = w if l[0][1] < 600 and len(l) != 2 or l in (L[0], L[2], L[3]) else w * 45 // 100; dd.line(l, fill=col, width=ww, joint='curve')
            for p in l: dd.ellipse([p[0] - ww / 2, p[1] - ww / 2, p[0] + ww / 2, p[1] + ww / 2], fill=col)
    for x, y, l in ((185, 560, 130), (330, 670, 80), (582, 560, 150), (795, 580, 120), (880, 630, 90)): d.line([(x, y), (x, y + l)], fill=ink, width=11); d.ellipse([x - 9, y + l - 9, x + 9, y + l + 9], fill=ink)
    for _ in range(90): x, y, r = rs.rand() * 1200, rs.rand() * 760, 2 + rs.rand() * 5; d.ellipse([x - r, y - r, x + r, y + r], fill=ink)
    hi = ImageDraw.Draw(g)
    for l in (L[0], L[1], L[2], L[4]): hi.line([(x - 12, y - 10) for x, y in l], fill=(255, 255, 255, 235), width=11, joint='curve')
    im.alpha_composite(s.filter(ImageFilter.GaussianBlur(14))); im.alpha_composite(g); return im
def stick(col, im, u, v, mask, alpha=1.0):
    """Lays artwork over col where 0 <= u, v <= 1 (v up)."""
    a = np.asarray(im, 'f') / 255; h, w = a.shape[:2]; m = mask & (u > 0) & (u < 1) & (v > 0) & (v < 1); x, y = u[m] * (w - 1.01), (1 - v[m]) * (h - 1.01); i, j = x.astype(int), y.astype(int); fx, fy = (x - i)[:, None], (y - j)[:, None]
    s = (a[j, i] * (1 - fx) + a[j, i + 1] * fx) * (1 - fy) + (a[j + 1, i] * (1 - fx) + a[j + 1, i + 1] * fx) * fy; k = s[:, 3:] * alpha; col[m] = col[m] * (1 - k) + s[:, :3] * k

def paint(pos, par, ao, PID, capinv):
    H, W = ao.shape; col = np.full((H, W, 3), .5, 'f'); x, y, z = pos[..., 0], pos[..., 1], pos[..., 2]; ax = np.abs(x); pid = np.rint(par[..., 0] * 64).astype(int); U, V = par[..., 1], par[..., 2]
    n1, n2, n3 = noise(pos, 5, 1), noise(pos, 14, 2), noise(pos, 40, 3); strand = noise(pos, (46, 46, 9), 4) * .6 + noise(pos, (90, 90, 16), 5) * .4; weave = noise(pos, 95, 6)
    is_ = lambda *n: np.isin(pid, [PID[k] for k in n if k in PID]); w = 0 * x
    def put(m, c): col[m] = c[m] if isinstance(c, np.ndarray) and c.ndim == 3 else c
    fur = mix(FUR2 * 1.1, FUR * 1.22, np.clip(strand * 1.5 - .25 + (n1 - .5) * .5, 0, 1)); skin = mix(SKIN * 1.03, SKIN2, np.clip((n1 - .45) * .8, 0, 1))
    put(is_('fur', 'tuft', 'neck', 'arm', 'ankle', 'tail'), fur)
    m = is_('tuft', 'fur'); put(m, mix(fur, FUR * 1.4, V * .55)); m = is_('tail'); put(m, mix(fur, FUR2, step(.72, .95, V) * .55))
    # face: skin around the eyes and muzzle, ragged where it meets the fur
    j = (strand - .5) * .09 + (n2 - .5) * .06; e = np.minimum(np.hypot((ax - .165) / .215, (z - 4.14) / .235), np.hypot(ax / .355, (z - 3.85) / .33)); e = np.where((ax < .16) & (z > 3.9) & (z < 4.2), np.minimum(e, .8), e)
    face = (1 - step(.95, 1.03, e + j * 1.6)) * (y < -.12); c = mix(fur, skin, face)
    c = mix(c, hexc('ee8f74'), .42 * np.exp(-((ax - .27) ** 2 + (z - 3.95) ** 2) / .008) * face); c = mix(c, hexc('f8cda8'), .45 * np.exp(-(ax ** 2 / .05 + (z - 3.9) ** 2 / .012)) * face)
    wr = np.exp(-((np.sin(np.hypot((ax - .165) * .9, z - 4.12) * 95 + n1 * 5)) / .35) ** 2) * np.exp(-((np.hypot((ax - .165) * .9, z - 4.12) - .235) / .055) ** 2) * (z < 4.16)  # creases round the eyes
    c = mix(c, SKIN2 * .62, .28 * wr * face); c = mix(c, SKIN2 * .7, .5 * step(.6, .78, noise(pos, 60, 11)) * face * np.exp(-((ax - .24) ** 2 + (z - 3.93) ** 2) / .02)); c = c * (1 - .16 * face * (noise(pos, 120, 12) - .5) * 2)[..., None]  # freckles, pores
    smile = np.exp(-((z - lip(x)) / .0125) ** 2) * step(.285, .25, ax) * (y < -.3); lips = np.exp(-((z - lip(x)) / .035) ** 2) * step(.27, .2, ax) * (y < -.3); c = mix(c, hexc('a45f4e'), .4 * lips); c = mix(c, hexc('2a0f0c'), .95 * smile)
    c = mix(c, SKIN2 * .8, .45 * np.exp(-((z - 3.755) / .014) ** 2) * step(.1, .05, ax) * (y < -.3)); c = mix(c, hexc('4a2318'), np.exp(-(np.hypot(ax - .04, (z - 4.02) * 1.3) / .021) ** 4) * (y < -.5)); c = mix(c, SKIN2 * .85, .5 * face * np.exp(-((z - 4.305) / .02) ** 2))
    put(is_('head'), c); put(is_('lid'), mix(SKIN2 * .98, SKIN, V)); put(is_('brow'), mix(FUR2 * .75, FUR2, strand))
    sd = np.sign(x); ex, ez = ax - .162, z - 4.125; r = np.hypot(ex, ez * .93); th = np.arctan2(ez, ex); fib = noise(np.stack([np.cos(th) * 3, np.sin(th) * 3, r * 9], -1), 6, 13) * .6 + noise(np.stack([np.cos(th) * 3, np.sin(th) * 3, r * 4], -1), 15, 14) * .4
    c = np.broadcast_to(hexc('cdbba6'), col.shape).copy(); c = mix(c, hexc('7d5444'), .75 * step(.09, .145, np.abs(ex))); c = mix(c, hexc('8c7d78'), step(4.17, 4.27, z) * .65); c = mix(c, hexc('1d0f09'), step(.12, .106, r)); c = mix(c, mix(hexc('5a2c10'), hexc('c8802f'), np.clip(fib * 1.7 - .35, 0, 1)), step(.105, .092, r)); c = mix(c, hexc('dc9c45'), .45 * step(.066, .05, r) * (ez < .02)); c = mix(c, hexc('070303'), step(.05, .045, r)); put(is_('eye'), c)
    d = np.hypot((ax - .585) / .2, (z - 4.06) / .26); put(is_('ear'), mix(skin, SKIN2 * .82, (1 - step(.25, .72, d)) * step(.1, -.04, y) * .85))
    # cap: six panels, stitched, with a banana patch and scuffs
    q = np.concatenate([pos, np.ones((H, W, 1), 'f')], -1) @ capinv.T.astype('f'); th = np.degrees(np.arctan2(q[..., 1], q[..., 0])) % 360; k = np.floor((th + 90) % 360 / 60).astype(int); c = np.where((k % 2 == 0)[..., None], TEAL, RED)
    edge = np.abs((th + 90 + 30) % 60 - 30) * np.pi / 180 * np.hypot(q[..., 0], q[..., 1]); c = c * (1 - .38 * np.exp(-(edge / .009) ** 2))[..., None]; c = mix(c, c * 1.25, .5 * np.exp(-((edge - .03) / .006) ** 2) * (np.sin(q[..., 2] * 150) > 0)); c = c * (1 - .3 * np.exp(-((q[..., 2] - .055) / .008) ** 2))[..., None]
    scuff = step(.66, .74, n1 * .55 + n2 * .45); c = mix(c, hexc('b9a6a0'), scuff * .4); m = is_('cap'); put(m, c * (.94 + .12 * weave)[..., None])
    a = art_banana((236, 240, 225, 235))
    for c0 in (60, 180): stick(col, a, .5 + ((th - c0 + 180) % 360 - 180) / 46, (q[..., 2] - .06) / .4, m)
    e = np.minimum(np.minimum(U, 1 - U) * 1.6, 1 - V); c = np.broadcast_to(RED, col.shape) * (1 - .3 * np.exp(-((np.mod(1 - V, .2) - .1) / .018) ** 2))[..., None]; put(is_('bill'), mix(c, RED * .72, step(.05, .03, e)) * (.94 + .12 * weave)[..., None])
    put(is_('button'), RED * 1.05); put(is_('strap'), mix(np.broadcast_to(RED * .92, col.shape), RED * .45, step(.012, .009, np.hypot(np.mod(x + .022, .044) - .022, 0 * x)) * (np.abs(q[..., 2] - .03) < .012)))
    # T-shirt
    c = np.broadcast_to(CREAM, col.shape) * (.95 + .08 * weave + .05 * (n1 - .5))[..., None]; m = is_('tee'); put(m, c); stick(col, art_banana(), (x + .36) / .72, (z - 2.34) / .74, m & (y < 0))
    # hoodie-jacket: blue yoke over yellow, blue ribs, pockets, zip
    ypatch = z - (2.93 - .22 * step(.1, .6, ax) * (y < 0) + .02 * np.sin(x * 9)); c = mix(np.broadcast_to(YEL, col.shape), BLUE, step(-.006, .006, ypatch)); c = c * (1 - .35 * np.exp(-(ypatch / .012) ** 2))[..., None]
    pk = np.abs((ax - .36) - (z - 2.6) * .55); m2 = (y < -.1) & (np.abs(z - 2.6) < .15); c = mix(c, NAVY, step(.036, .03, pk) * m2); c = mix(c, NAVY * .5, step(.009, .004, pk) * m2)
    rib = (z < 2.335); c = np.where(rib[..., None], NAVY * (.85 + .3 * (np.sin(np.arctan2(y, x) * 95) > 0))[..., None], c); hem = np.minimum(U, 1 - U); c = mix(c, NAVY, step(.03, .026, hem)); c = mix(c, hexc('c9ccd2') * (.6 + .5 * (np.sin(z * 170) > 0))[..., None], step(.012, .009, hem))
    c = c * (.93 + .1 * weave + .09 * (n1 - .5))[..., None]; m = is_('jacket'); put(m, c); stick(col, art_tag(), .5 - x / 1.0, (z - 2.4) / .68, m & (y > .1), .96)
    c = np.broadcast_to(YEL, col.shape) * (.93 + .1 * weave + .1 * (n1 - .5))[..., None]; put(is_('hood'), c); m = is_('sleeve'); put(m, c)
    p = np.hypot((y + .02) / .1, (z - 2.98) / .11); sh = (p < 1 + .25 * np.sin(np.arctan2(z - 2.98, y + .02) * 3)) & (ax > .72) & m; put(sh, mix(np.broadcast_to(hexc('8f86a8'), col.shape), BLUE, step(.45, .55, n2)))
    put(is_('trim'), NAVY); put(is_('string'), CREAM); put(is_('packstrap'), mix(np.broadcast_to(hexc('46525f'), col.shape), hexc('2f3843'), weave))
    # gloves with bare fingertips
    tip = step(1.93, 1.91, z + (ax - .9) * .1); c = mix(np.broadcast_to(BLACK, col.shape) * (.8 + .5 * weave)[..., None], mix(FUR * 1.15, SKIN2, .55 + 0 * x), tip); c = mix(c, BLACK * .5, np.exp(-((z - 1.925) / .008) ** 2)); hole = np.hypot((y + .06) / .055, (z - 2.06) / .06); c = mix(c, FUR, step(1.05, .92, hole) * (ax > .93)); put(is_('hand'), c)
    put(is_('cuffglove'), BLACK * 1.15); put(is_('wriststrap'), hexc('474752'))
    # jeans: fades, seams, pockets
    c = mix(np.broadcast_to(DENIM, col.shape) * (.84 + .3 * noise(pos, (30, 30, 120), 7))[..., None], DENIM2, np.clip(np.exp(-((z - 1.33) / .16) ** 2) * (y < -.1) * step(.45, .75, n1 * .5 + n3 * .5) * .55 + .22 * step(.55, .75, n1), 0, 1))
    seam = np.exp(-((y - .01) / .011) ** 2) * (ax > .3); fly = np.exp(-(x / .008) ** 2) * (np.abs(y) > .1) * (z > 1.72); c = c * (1 - .42 * np.maximum(seam, fly))[..., None]
    a, b = (ax - .235) / .15, (z - 1.8) / .16; pocket = np.maximum(np.abs(a), np.maximum(np.abs(b), .72 * np.abs(a) - b * .9 - .05 + .32)); c = np.where((y > .1)[..., None], c * (1 - .4 * np.exp(-((pocket - 1) / .05) ** 2))[..., None], c); fr = np.exp(-(((ax - .43) + (z - 1.93) * -.45) / .01) ** 2) * (y < -.05) * (z > 1.75); put(is_('jeans'), c * (1 - .4 * fr)[..., None])
    put(is_('cuff'), mix(np.broadcast_to(DENIM2 * .88, col.shape) * (.85 + .25 * n3)[..., None], DENIM * .8, np.exp(-((z - .735) / .01) ** 2)))
    lt = lambda c: np.broadcast_to(c, col.shape) * (.8 + .35 * n2)[..., None]; put(is_('belt'), lt(LEATH * .85)); put(is_('pouch'), lt(LEATH)); put(is_('flap'), lt(LEATH * 1.14)); put(is_('buckle', 'stud'), hexc('b9a36b'))
    # shoes: along the foot, heel to toe is V (0 to 1)
    c = np.broadcast_to(YEL, col.shape); c = mix(c, TEAL, step(.24, .235, V) * step(.24, .25, z)); c = mix(c, RED, step(.02, .0, np.abs(V - .47 - (z - .3) * .5) - .075)); c = mix(c, TEAL, step(.62, .63, V)); c = mix(c, CREAM, step(.76, .77, V))
    sm = np.minimum.reduce([np.abs(V - .2375) + (z < .245), np.abs(np.abs(V - .47 - (z - .3) * .5) - .085), np.abs(V - .625), np.abs(V - .765)]); c = c * (1 - .45 * np.exp(-(sm / .006) ** 2))[..., None]; top = np.abs(U - .25) < .075; c = np.where((top & (V > .3) & (V < .72))[..., None], TEAL * .8, c); put(is_('shoe'), c * (.92 + .14 * n2)[..., None])
    put(is_('sole'), mix(mix(np.broadcast_to(hexc('f3ecdd'), col.shape), hexc('c9b9a4'), .7 * step(.5, .75, n2)), hexc('b7a894') * (.75 + .35 * (np.sin(y * 70) > 0))[..., None], (z < .02).astype('f')) * (1 - .3 * np.exp(-((z - .085) / .008) ** 2))[..., None])
    put(is_('collar'), mix(np.broadcast_to(TEAL, col.shape), RED, step(.62, .635, z))); put(is_('tongue'), YEL); put(is_('lace'), hexc('fbf7ea'))
    # a hard life: dust that climbs from his shoes, dirt in patches, colours the sun has taken, edges rubbed pale
    cloth = is_('tee', 'jacket', 'sleeve', 'hood', 'jeans', 'cuff', 'cap', 'bill', 'strap', 'collar', 'shoe', 'sole', 'tongue', 'lace', 'trim', 'packstrap', 'string', 'belt', 'pouch', 'flap').astype('f'); grime = step(.52, .8, n1 * .45 + noise(pos, 11, 21) * .35 + n3 * .2); dusty = step(1.15, .0, z) * (.35 + .6 * n2)
    g = col @ np.array([.3, .55, .15], 'f'); col = mix(col, g[..., None] * np.array([1.05, 1, .92], 'f'), .14 * cloth); col = mix(col, col * hexc('8a735a'), .62 * grime * cloth); col = mix(col, hexc('8b7355') * (.75 + .4 * n3)[..., None], np.clip(dusty * .62, 0, .7) * cloth)
    streak = step(.62, .8, noise(pos, (34, 34, 5), 22)) * cloth * step(1.8, 3.2, z); col = mix(col, col * .72, .5 * streak)
    # relief, roughness, metal, and how much fur grows
    H1 = np.full((H, W), .5, 'f'); R1 = np.full((H, W), .85, 'f'); M1 = np.zeros((H, W), 'f'); furry = is_('fur', 'tuft', 'brow', 'neck', 'arm', 'ankle', 'tail').astype('f'); hd = is_('head'); furry = np.where(hd, 1 - face, furry); ears = is_('ear'); bare = np.where(hd, face, 0) + ears + is_('lid')
    knit = .5 + .5 * np.sin(x * 210) * np.sin((y + z) * 210); twill = .5 + .5 * np.sin((x + y + z * 1.0) * 190); fold = noise(pos, (9, 9, 14), 23)
    H1 = np.where(cloth > 0, .35 + .22 * weave + .16 * knit + .5 * (fold - .5), H1); H1 = np.where(is_('jeans', 'cuff'), .35 + .3 * twill + .5 * (fold - .5) + .15 * n3, H1); H1 = np.where(is_('belt', 'pouch', 'flap'), .4 + .35 * n3, H1); H1 = np.where(is_('sole'), .5 + .1 * n3, H1)
    H1 = np.where(bare > .5, .5 + .22 * (noise(pos, 120, 12) - .5) - .28 * wr - .3 * smile + .12 * (n3 - .5), H1); H1 = np.where(furry > .5, .3 + .5 * strand, H1)
    lum = col @ np.array([.3, .55, .15], 'f'); R1 = np.where(cloth > 0, .88 - .1 * grime, R1); R1 = np.where(is_('belt', 'pouch', 'flap'), .5 + .25 * n2, R1); R1 = np.where(bare > .5, .56 + .2 * n3 - .16 * np.where(hd, lips, 0), R1); R1 = np.where(furry > .5, .78, R1); R1 = np.where(is_('hand', 'cuffglove', 'wriststrap'), .62, R1); R1 = np.where(is_('sole'), .7, R1); R1 = np.where(is_('eye'), .05, R1)
    metal = is_('buckle', 'stud', 'button'); R1 = np.where(metal, .32 + .3 * n2, R1); M1 = np.where(is_('buckle', 'stud'), 1., M1); fx = np.clip(np.stack([H1, R1, M1, furry], -1), 0, 1).astype('f')
    # baked-in soft shade, tinted warm so it never goes grey
    a = np.clip(ao, 0, 1) ** .85; a = np.where(is_('eye'), .75 + .25 * a, a); return np.clip(col * (hexc('5a3c40') * (1 - a[..., None]) + a[..., None]), 0, 1).astype('f'), fx

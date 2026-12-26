'use strict';
/* The forest rally: a second stage for the race (see RACE.use in race.js). A soaked, rutted trail through old woodland, in mist or in a storm.
   Bark and leaves are scans (ez-tree, Poly Haven, TextureCan); the shapes of the trees are grown here. */

/* ---- a small builder for tubes and leaf cards ---- */
class Grow {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  /* a bent tube through the points P with radii R; the bark repeats every `rep` metres */
  tube(P, R, sides, rep = 1.6, tint = 1) {
    const o = this.p.length / 3, up = new V3(), a = new V3(), b = new V3(), t = new V3(), round = Math.max(1, Math.round((R.find(v => typeof v === 'number') || .2) * 6.28 / rep)); let v = 0;
    P.forEach((p, k) => { t.copy(P[Math.min(k + 1, P.length - 1)]).sub(P[Math.max(0, k - 1)]); if (t.lengthSq() < 1e-8) t.copy(P[Math.min(k + 2, P.length - 1)]).sub(P[Math.max(0, k - 2)]); t.normalize(); up.set(Math.abs(t.y) > .9 ? 1 : 0, Math.abs(t.y) > .9 ? 0 : 1, 0); a.crossVectors(up, t).normalize(); b.crossVectors(t, a); if (k) v += P[k].distanceTo(P[k - 1]) / rep;
      for (let i = 0; i <= sides; i++) { const q = i / sides * 6.28319, c = Math.cos(q), s = Math.sin(q), r = typeof R[k] === 'function' ? R[k](q) : R[k], nx = a.x * c + b.x * s, ny = a.y * c + b.y * s, nz = a.z * c + b.z * s; this.p.push(p.x + nx * r, p.y + ny * r, p.z + nz * r); this.n.push(nx, ny, nz); this.u.push(i / sides * round, v); this.c.push(tint, tint, tint);
        if (k && i) { const e = o + k * (sides + 1) + i, d = e - sides - 1; this.i.push(d - 1, e - 1, d, d, e - 1, e); } } });
  }
  /* a leaf card from p along d (length l, width w, turned by roll, drooping by bend). c = middle of the crown: light falls on the crown as a whole, darker inside */
  card(p, d, l, w, roll, bend, c, R, seg = 2) {
    const o = this.p.length / 3, s = new V3().crossVectors(d, Math.abs(d.y) > .95 ? new V3(1, 0, 0) : new V3(0, 1, 0)).normalize(), f = new V3().crossVectors(s, d).normalize(), x = s.clone().multiplyScalar(Math.cos(roll)).addScaledVector(f, Math.sin(roll)), q = new V3(), n = new V3();
    for (let k = 0; k <= seg; k++) { const t = k / seg; for (const e of [-.5, .5]) { q.copy(p).addScaledVector(d, l * t).addScaledVector(x, w * e); q.y -= bend * l * t * t; this.p.push(q.x, q.y, q.z); n.copy(q).sub(c); const m = n.length() / R; n.normalize(); n.y += .25; n.normalize(); this.n.push(n.x, n.y, n.z); this.u.push(e + .5, t); const a = clamp(.30 + m * .72, .3, 1); this.c.push(a, a, a); } if (k) { const b = o + k * 2; this.i.push(b - 2, b - 1, b, b - 1, b + 1, b); } }
  }
  done() { const g = new THREE.BufferGeometry(), A = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); A('position', this.p, 3); A('normal', this.n, 3); A('uv', this.u, 2); A('color', this.c, 3); g.setIndex(this.i); return g; }
}

const TREES = {
  /* lod 0 close, 1 further off */
  pine(seed, lod, { H = 21, from = .30, rad = .27, wide = 3.5 } = {}) {
    const r = rng(seed), B = new Grow(), L = new Grow(), bx = (r() - .5) * .9, bz = (r() - .5) * .9, mid = y => new V3(bx * Math.sin(y / H * 2.6), y, bz * Math.sin(y / H * 2.1)), N = lod ? 5 : 11, P = [], R = [];
    for (let k = 0; k <= N; k++) { const t = Math.pow(k / N, 1.35), y = t * H - .5; P.push(mid(y)); const base = rad * (1 - t * .93); R.push(k === 0 && !lod ? q => base * (1.75 + .45 * Math.sin(q * 5 + seed)) : k === 1 && !lod ? q => base * (1.12 + .08 * Math.sin(q * 5 + seed)) : base); }
    B.tube(P, R, lod ? 6 : 13, 1.5);
    /* dead snags below the crown */
    if (!lod) for (let i = 0; i < 9; i++) { const y = H * (.12 + r() * .24), a = r() * 6.28, l = .5 + r() * 1.3, p = mid(y); B.tube([p, p.clone().add(new V3(Math.cos(a) * l * .6, -.05, Math.sin(a) * l * .6)), p.clone().add(new V3(Math.cos(a + .2) * l, -.22 * l, Math.sin(a + .2) * l))], [.035, .022, .006], 4, 1.5, .8); }
    const step = H * (lod ? .068 : .036), c = new V3(0, H * .55, 0); let turn = 0;
    for (let y = H * from; y < H * .985; y += step * (.8 + r() * .4)) { const t = (y - H * from) / (H * (1 - from)), w = wide * Math.pow(1 - t, .72) * Math.min(1, .55 + t * 4) * (.82 + r() * .36) + .35, n = lod ? 5 : 7; turn += 1.1; for (let i = 0; i < n; i++) { if (t < .25 && r() < .22) continue; const a = turn + i / n * 6.283 + (r() - .5) * .6, dy = lerp(-.12, .75, t * t) + (r() - .5) * .18, d = new V3(Math.cos(a), dy, Math.sin(a)).normalize(), p = mid(y), l = w * (.85 + r() * .3), k = lod ? 1.05 : .82; c.y = y - w * .35; for (const roll of [.35 + (r() - .5) * .3, -.75 + (r() - .5) * .3].slice(0, lod && t > .55 ? 1 : 2)) L.card(p, d, l * 1.1, l * k, roll, .22 * (1 - t), c, w * 1.05, lod ? 1 : 2);
        if (!lod && l > 1.6) for (const s of [-1, 1]) { const q = p.clone().addScaledVector(d, l * .38), e = d.clone().applyAxisAngle(new V3(0, 1, 0), s * .75); q.y -= .22 * l * .14; L.card(q, e, l * .62, l * .55, s * .3, .2, c, w * 1.05, 1); } } }
    { const p = mid(H * .955); c.y = H * .9; for (const a of [0, 1.57]) L.card(p, new V3(.02, 1, 0).normalize(), H * .06 + .5, .8, a, 0, c, 1, 1); }
    return { bark: B.done(), leaf: L.done(), H: H + .6, W: wide * 1.15 };
  },
  broad(seed, lod, { H = 15, rad = .2, from = .34, limbs = 9, cards = 210, size = 1.7, up = .8, crown = 3.6, bend = .5, tint = 1 } = {}) {
    const r = rng(seed), B = new Grow(), L = new Grow(), tips = [], grow = (p, d, l, w, lv) => { const N = lv ? 3 : lod ? 5 : 9, P = [p.clone()], R = [w], v = d.clone(); let a = p.clone(); for (let i = 1; i <= N; i++) { v.add(new V3((r() - .5) * bend * (lv ? 1 : .32), lv ? .10 : .04, (r() - .5) * bend * (lv ? 1 : .32))).normalize(); a = a.clone().addScaledVector(v, l / N); P.push(a); R.push(w * (1 - i / N * (lv ? .75 : .82))); }
      if (!lv && !lod) { R[0] = q => w * (1.6 + .4 * Math.sin(q * 4 + seed)); R[1] = w * 1.06; } if (lv < (lod ? 1 : 3)) B.tube(P, R, lv ? (lv > 1 ? 3 : 5) : lod ? 7 : 14, 1.5, tint); if (lv) for (let i = 1; i <= N; i++) tips.push([P[i], v.clone(), lv]);
      if (lv < 2) { const n = lv ? 3 : limbs; for (let i = 0; i < n; i++) { const t = lv ? .35 + i / n * .6 : from + (1 - from) * (i + r() * .6) / n, k = Math.min(N - 1, t * N | 0), q = P[k].clone().lerp(P[k + 1], t * N - k), a = i * 2.4 + r(), e = lv ? v.clone().add(new V3(r() - .5, r() * .5, r() - .5).multiplyScalar(1.3)).normalize() : new V3(Math.cos(a), up * (.7 + r() * .6), Math.sin(a)).normalize(); grow(q, e, lv ? l * (.45 + r() * .25) : crown * (1.05 - .55 * Math.max(0, t - .45)) * (.75 + r() * .4), w * (lv ? .5 : .40) * (1 - t * .45), lv + 1); } } };
    grow(new V3(0, -.4, 0), new V3((r() - .5) * .14, 1, (r() - .5) * .14).normalize(), H * .93, rad, 0);
    const c = new V3(0, H * (from + 1) / 2 + .6, 0), n = lod ? cards * .34 | 0 : cards, z = size * (lod ? 1.55 : 1); for (let i = 0; i < n; i++) { const [p, v] = tips[i * 7919 % tips.length], d = v.clone().add(new V3(r() - .5, r() * .5 - .35, r() - .5).multiplyScalar(2)).normalize(), l = z * (.75 + r() * .5); L.card(p.clone().addScaledVector(d, -.12), d, l, l * .95, r() * 3.14, .18, c, crown * 1.25, lod ? 1 : 2); }
    return { bark: B.done(), leaf: L.done(), H: H * 1.08, W: crown * 1.5 };
  },
};

/* the stage: everything here takes the place of the canyon's version while the forest is the chosen track */
const FOREST = {
  wood: true, HOLE: 0, CELL: 2.3, EXT: 520, AQS: -999, WALLS: [], ROOFS: [], JUMPS: [1196, 1740, 2600], NAME: 'MUD RUN',
  LINE: [[0, 292], [85, 290], [165, 262], [240, 268], [322, 238], [352, 158], [302, 92], [215, 82], [158, 26], [196, -44], [288, -62], [352, -122], [332, -212], [242, -252], [152, -216], [82, -150], [8, -124], [-52, -182], [-62, -272], [-142, -327], [-242, -302], [-292, -222], [-250, -142], [-172, -92], [-150, -8], [-214, 52], [-312, 62], [-362, 132], [-336, 222], [-252, 266], [-165, 268], [-85, 290]],
  rise: s => 6.5 * Math.sin(s * .0089 + 1) + 1.5 * Math.sin(s * .027) + .22 * Math.sin(s * .16) * sstep(-.2, .5, Math.sin(s * .011)),
  land: (x, z) => 2 + fbm(x * .0052 + 7, z * .0052, 3, 4) * 26 + fbm(x * .024, z * .024 + 5, 8, 3) * 3.2 + sstep(400, 520, Math.hypot(x, z)) * 34,
  rocks() { this.piles = []; },
  ground() {
    const M = this.M = Math.floor(this.EXT * 2 / this.CELL) + 1, H = this.H = new Float32Array(M * M), rd = new Float32Array(M * M * 3), S = this.S, B = 10, near = [];
    for (let bj = 0; bj < M; bj += B) for (let bi = 0; bi < M; bi += B) {
      const cx = (bi + B / 2) * this.CELL - this.EXT, cz = (bj + B / 2) * this.CELL - this.EXT; near.length = 0; let m = 1e9; for (const q of S) { q.d = Math.hypot(q.x - cx, q.z - cz); if (q.d < m) m = q.d; } for (const q of S) if (q.d < m + 36) near.push(q);
      for (let j = bj; j < Math.min(M, bj + B); j++) for (let i = bi; i < Math.min(M, bi + B); i++) {
        const o = j * M + i, x = i * this.CELL - this.EXT, z = j * this.CELL - this.EXT; let d2 = 1e9, s = near[0]; for (const q of near) { const d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < d2) { d2 = d; s = q; } }
        const l = Math.sqrt(d2), side = Math.sign((x - s.x) * -s.tz + (z - s.z) * s.tx) || 1, n = fbm(x * .05, z * .05 + 3, 11, 3);
        /* the trail lies a little sunk: ruts, a shoulder, a wet ditch, then a bank up into the trees */
        const road = Math.exp(-((l - 1.5) ** 2) / .8) * -.10 + n * .10 + sstep(4.4, 6, l) * .20 - Math.exp(-((l - 7.4) ** 2) / 1.3) * .40 + sstep(8.2, 12, l) * (1.0 + n * 1.4);
        H[o] = lerp(s.y + road, this.land(x, z) + n * .6, sstep(10, 42, l)); rd[o * 3] = clamp(l * side, -40, 40); rd[o * 3 + 2] = 1;
      }
    }
    const nm = new Float32Array(M * M * 3); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const o = j * M + i, a = H[i ? o - 1 : o] - H[i < M - 1 ? o + 1 : o], b = H[j ? o - M : o] - H[j < M - 1 ? o + M : o], l = Math.hypot(a, 2 * this.CELL, b); nm.set([a / l, 2 * this.CELL / l, b / l], o * 3); }
    const T = 44, mat = this.floorM ||= FOREST.floor(); for (let tj = 0; tj < M - 1; tj += T) for (let ti = 0; ti < M - 1; ti += T) { const w = Math.min(T, M - 1 - ti) + 1, h = Math.min(T, M - 1 - tj) + 1, ix = [], P = new Float32Array(w * h * 3), N = P.slice(), Q = P.slice(); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = (tj + j) * M + ti + i, k = (j * w + i) * 3; P[k] = (ti + i) * this.CELL - this.EXT; P[k + 1] = H[o]; P[k + 2] = (tj + j) * this.CELL - this.EXT; for (let e = 0; e < 3; e++) { N[k + e] = nm[o * 3 + e]; Q[k + e] = rd[o * 3 + e]; } if (i && j) { const c = j * w + i, a = c - w - 1, b = c - w, d = c - 1; ix.push(a, d, b, b, d, c); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('road', new THREE.BufferAttribute(Q, 3)); g.setIndex(ix); this.mesh_(g, mat, false); }
  },
  /* stands in for the canyon's dry grass: everything that grows */
  grass() {
    const r = rng(41), S = this.S, trees = [], gap = s => Math.min(s, this.len - s), folk = new Map(), key = (x, z) => Math.floor(x / 6) * 1000 + Math.floor(z / 6); for (const f of this.folk) folk.set(key(f.x, f.z_), 1);
    const crowd = (x, z) => { for (const i of [-3, 0, 3]) for (const j of [-3, 0, 3]) if (folk.has(key(x + i, z + j))) return true; return false; }, grid = new Map(), g_ = 3, clear = (x, z, R) => { const a = Math.floor(x / g_), b = Math.floor(z / g_); for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const t of grid.get((a + i) * 4096 + b + j) || []) if ((t.x - x) ** 2 + (t.z - z) ** 2 < (R + t.R) ** 2) return false; return true; };
    const dist = (x, z) => { const M = this.M, i = clamp(Math.round((x + this.EXT) / this.CELL), 0, M - 1), j = clamp(Math.round((z + this.EXT) / this.CELL), 0, M - 1); return this.rdL[j * M + i]; };
    /* distance to the road for every point of the ground, so trees never stand on another part of the track */
    { const M = this.M, D = this.rdL = new Float32Array(M * M).fill(40); for (let i = 0; i < this.n; i++) { const q = S[i], a = Math.round((q.x + this.EXT) / this.CELL), b = Math.round((q.z + this.EXT) / this.CELL); for (let v = -18; v <= 18; v++) for (let u = -18; u <= 18; u++) { const o = (b + v) * M + a + u; if (o < 0 || o >= M * M) continue; const d = Math.hypot((a + u) * this.CELL - this.EXT - q.x, (b + v) * this.CELL - this.EXT - q.z); if (d < D[o]) D[o] = d; } } }
    const plant = (x, z, tight) => { const d = dist(x, z); if (d < 9.8 || this.parks.some(p => Math.hypot(p[0] - x, p[1] - z) < 8) || d < 24 && crowd(x, z) || Math.hypot(x - S[0].x, z - S[0].z) < 62 && d < 24) return; const n = fbm(x * .012, z * .012, 21, 3), u = r(), young = r() < (d < 20 ? .30 : .16), k = young ? 4 : n + (u - .5) * .55 > .10 ? (r() < .6 ? 2 : 3) : u < .5 ? 0 : 1, R = young ? .8 : tight; if (!clear(x, z, R)) return; if (young && d < 12.5) return; const s = young ? .5 + r() * .9 : (.72 + r() * .5), t = { x, z, y: this.h(x, z) - .08, k, s, R, a: r() * 6.28, d }; trees.push(t); const c = Math.floor(x / g_) * 4096 + Math.floor(z / g_); if (!grid.has(c)) grid.set(c, []); grid.get(c).push(t); if (d < 34) this.solid.push({ x, z, r: young ? .16 : [.3, .3, .24, .42][k] * s, y: t.y + (young ? -.4 : 3) }); };
    for (let i = 0; i < 26000; i++) { const s = r() * this.len, l = (r() < .5 ? -1 : 1) * (9.8 + Math.pow(r(), 1.35) * 62), q = this.pos(s, l); plant(q.x, q.z, 1.05 + Math.abs(l) * .012); }
    for (let i = 0; i < 9000; i++) { const x = (r() - .5) * 1030, z = (r() - .5) * 1030; if (Math.abs(x) < 516 && Math.abs(z) < 516 && dist(x, z) > 38) plant(x, z, 2.4); }
    this.wood_ = new Wood(trees); this.g.add(this.wood_.g);
    this.under(r, dist, crowd); this.logs(r, dist);
  },
  /* ferns, tufts of grass and fallen branches along the trail, in 40 m pieces that are only drawn when near */
  under(r, dist, crowd) {
    const span = 40, O = new THREE.Object3D(), C = new THREE.Color(), F = new Grow(), c = new V3(0, -.3, 0); for (let i = 0; i < 13; i++) { const a = i * 2.4 + r() * .5, l = .75 + r() * .45; F.card(new V3(0, .02, 0), new V3(Math.cos(a), .95 + r() * .5, Math.sin(a)).normalize(), l, l * .30, (r() - .5) * .4, .62, c, 1.1, 4); } const fern = F.done();
    const tuft = (n, h, w, lean) => { const p = [], N = [], col = [], ix = []; for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * w, x = Math.cos(a) * d, z = Math.sin(a) * d, b = a + (r() - .5) * 2, l = lean * (.3 + r()), H = h * (.5 + r() * .65), wd = .007 + r() * .007, tx = -Math.sin(b) * wd, tz = Math.cos(b) * wd, o = p.length / 3; for (const [t, k] of [[0, 1], [.55, .85], [1, .1]]) { const X = x + Math.cos(b) * l * t * t, Z = z + Math.sin(b) * l * t * t, y = H * t * (1 - .15 * t) - .05; p.push(X - tx * k, y, Z - tz * k, X + tx * k, y, Z + tz * k); for (let e = 0; e < 2; e++) { N.push(Math.cos(b) * .3, .95, Math.sin(b) * .3); const q = .30 + t * .70; col.push(q, q, q); } } ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4, o + 3, o + 5, o + 4); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); return g; };
    const T = [tuft(34, .42, .26, .26), tuft(46, .70, .30, .42)], fm = FOREST.leafMat('fern', .95), gm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: THREE.DoubleSide }); MATS.push(gm); FOREST.sway(gm, 'grass', 'transformed.xz+=vec2(.09,.05)*(sin(uT*(1.7+uS*2.6)+o_.x*.35+o_.z*.27)+uS*1.2)*max(position.y,0.)*max(position.y,0.)*1.4;');
    const G_ = [0x4c6428, 0x5d7030, 0x3c5522, 0x76783a], A = [0x5c8a38, 0x6b9440, 0x4d7a34, 0xa08a3c];
    for (let a = 0; a < this.len; a += span) {
      const put = (geo, mat, n, f, shade) => { const L = []; for (let i = 0; i < n; i++) { const s = a + r() * span, q = f(s); if (!q) continue; L.push(q); } if (!L.length) return; const I = new THREE.InstancedMesh(geo, mat, L.length); L.forEach(([x, z, sc, col], i) => { const d = 1.2, y = this.h(x, z); O.position.set(x, y - .02, z); O.rotation.set((this.h(x, z + d) - y) / d * .7, 0, -(this.h(x + d, z) - y) / d * .7); O.rotateY(i * 2.4); O.scale.setScalar(sc); O.updateMatrix(); I.setMatrixAt(i, O.matrix); I.setColorAt(i, C.set(col).multiplyScalar(.75 + r() * .5)); }); I.receiveShadow = true; I.castShadow = !!shade; I.computeBoundingSphere(); this.g.add(I); this.chunks.push(I); };
      const spot = (s, l) => { const q = this.pos(s, l), d = dist(q.x, q.z); return d < 5.3 ? null : [q.x, q.z, d]; };
      put(fern, fm, 330, s => { const l = (r() < .5 ? -1 : 1) * (8.4 + Math.pow(r(), 1.6) * 26), q = spot(s, l); if (!q || q[2] < 7.8 || fbm(q[0] * .06, q[1] * .06, 31, 2) < -.12 || crowd(q[0], q[1])) return null; return [q[0], q[1], .7 + r() * .75, r() < .12 ? A[3] : pick(A, r)]; }, true);
      T.forEach((g, k) => put(g, gm, k ? 420 : 1000, s => { const mid = !k && r() < .06, l = mid ? (r() - .5) * 1.1 : (r() < .5 ? -1 : 1) * (5.2 + Math.pow(r(), 1.8) * 12), q = mid ? [this.pos(s, l).x, this.pos(s, l).z] : spot(s, l); if (!q || !mid && fbm(q[0] * .08 + 5, q[1] * .08, 33, 2) < -.16 + (k ? .1 : 0)) return null; return [q[0], q[1], (mid ? .35 : .6) + r() * .7, pick(G_, r)]; }));
    }
  },
  /* fallen trunks, stumps and mossy stones */
  logs(r, dist) {
    const L = { oak: new Grow(), pine: new Grow() }, bark = {}; const lay = (g, x, z, a, l, R) => { const P = [], Q = []; for (let i = 0; i <= 7; i++) { const t = i / 7, X = x + Math.cos(a) * l * (t - .5), Z = z + Math.sin(a) * l * (t - .5); P.push(new V3(X, this.h(X, Z) + R * .62, Z)); Q.push(R * (1 - t * .35)); } const y0 = P[0].y, y1 = P[7].y; P.forEach((p, i) => p.y = Math.max(p.y, lerp(y0, y1, i / 7))); P.unshift(P[0].clone()); Q.unshift(.01); P.push(P[8].clone()); Q.push(.01); g.tube(P, Q, 11, 1.4); };
    let n = 0; for (let i = 0; i < 1500 && n < 150; i++) { const s = r() * this.len, l = (r() < .5 ? -1 : 1) * (12.5 + r() * r() * 26), q = this.pos(s, l), d = dist(q.x, q.z), R = .16 + r() * .24, len = 3 + r() * 6; if (d < 11 + len / 2 || this.folk.some(f => Math.hypot(f.x - q.x, f.z_ - q.z) < 6) || this.parks.some(p => Math.hypot(p[0] - q.x, p[1] - q.z) < 11)) continue; n++; const g = r() < .5 ? L.oak : L.pine; lay(g, q.x, q.z, r() * 6.28, len, R); if (r() < .6) { const x = q.x + (r() - .5) * 7, z = q.z + (r() - .5) * 7, y = this.h(x, z), w = .22 + r() * .25, h = .4 + r() * .5; if (dist(x, z) > 11.5) { g.tube([new V3(x, y - .3, z), new V3(x, y + .12, z), new V3(x, y + h, z), new V3(x, y + h - .03, z)], [q => w * (1.7 + .4 * Math.sin(q * 5)), w * 1.1, w, .01], 13, 1.2); this.solid.push({ x, z, r: w, y }); } } }
    for (const k in L) this.mesh_(L[k].done(), FOREST.barkMat(k, 1));
  },
  /* ---- materials ---- */
  T: null,
  async load() {
    if (this.T) return; const any = Math.min(16, GFX.r.capabilities.getMaxAnisotropy()), T = {}, get = async (k, f, srgb, rep) => { const t = await TEX.load('models/' + f); if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = any; if (srgb) t.colorSpace = THREE.SRGBColorSpace; T[k] = t; };
    await Promise.all([...['pine', 'birch', 'oak'].flatMap(k => [get('bark' + k, `bark-${k}-a.jpg`, 1, 1), get('bump' + k, `bark-${k}-b.jpg`, 0, 1), get('leaf' + k, `leaf-${k}.webp`, 1)]), get('leaffern', 'leaf-fern.webp', 1), get('litA', 'litter-a.jpg', 1, 1), get('litB', 'litter-b.jpg', 0, 1)]); this.T = T;
  },
  /* wind for anything instanced; o_ is where the plant stands */
  sway(m, key, code, more) {
    m.onBeforeCompile = s => { s.uniforms.uT = U.time; s.uniforms.uS = U.storm; s.uniforms.uWet = U.wet; s.uniforms.uSunV = U.sunV; s.uniforms.nz = { value: SURF.sand.B }; s.vertexShader = 'uniform float uT,uS;varying vec3 vW_,vN_;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 o_=vec3(0.);
      #ifdef USE_INSTANCING
      o_=instanceMatrix[3].xyz;
      #endif
      ${code}`).replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 w_=vec4(transformed,1.); vec3 n_=normal;
      #ifdef USE_INSTANCING
      w_=instanceMatrix*w_; n_=mat3(instanceMatrix)*n_;
      #endif
      vW_=(modelMatrix*w_).xyz; vN_=normalize(n_); }`); s.fragmentShader = 'uniform vec3 uSunV;uniform float uWet;uniform sampler2D nz;varying vec3 vW_,vN_;\n' + s.fragmentShader; if (more) more(s); }; m.customProgramCacheKey = () => 'wood-' + key; return m;
  },
  /* past the reach of the sun's shadow map the canopy still shades what stands below it */
  SHADE: 'float far_=smoothstep(26.,44.,length(vViewPosition)); diffuseColor.rgb*=mix(1.,.62,far_);',
  leafMat(k, trans = .8) {
    const m = new THREE.MeshStandardMaterial({ map: this.T['leaf' + k], alphaTest: .5, side: THREE.DoubleSide, vertexColors: true, roughness: .72, metalness: 0 }); m.shadowSide = THREE.DoubleSide; MATS.push(m); const tree = k !== 'fern';
    return this.sway(m, 'leaf' + tree + trans, tree ? 'float h_=max(position.y,0.); float g_=sin(uT*(.9+uS*1.1)+o_.x*.21+o_.z*.17)+.4*sin(uT*2.3+o_.x); transformed.xz+=vec2(.8,.5)*(g_+uS*.7)*h_*h_*(.00022+uS*.0004); transformed+=normal*sin(uT*(2.6+uS*4.)+position.x*3.1+position.z*2.3+o_.x)*(.018+uS*.04);' : 'transformed.xz+=vec2(.7,.5)*(sin(uT*1.6+o_.x*.7+o_.z*.4)+uS)*position.y*position.y*(.03+uS*.05);', s => {
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `vec4 t_=texture2D(map,vMapUv); { vec2 q_=vMapUv*vec2(1024.); float lod_=max(0.,.5*log2(max(dot(dFdx(q_),dFdx(q_)),dot(dFdy(q_),dFdy(q_))))); t_.a*=1.+lod_*.28; } /* small copies of a cut-out grow thin: give them back their leaves */ { float z_=length(vViewPosition); if(z_<4.5&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>smoothstep(${tree ? '1.6,4.4' : '.6,1.4'},z_))discard; } /* branches right in front of the camera fade away */ diffuseColor*=t_;`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n${this.SHADE} diffuseColor.rgb*=mix(1.,.80,uWet)*${tree ? '1.' : '1.7'};`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.85,.46,uWet);')
        .replace('#include <normal_fragment_begin>', 'float faceDirection=1.; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;')
        /* sunlight glows through leaves seen against the light */
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          { vec3 v_=normalize(vViewPosition); float b_=pow(saturate(dot(-v_,uSunV)),3.)*.8+.2; float sh_=1.;
          #if defined(USE_SHADOWMAP)&&NUM_DIR_LIGHT_SHADOWS>0
          sh_=receiveShadow?getShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,directionalLightShadows[0].shadowBias,directionalLightShadows[0].shadowRadius,vDirectionalShadowCoord[0]):1.;
          #endif
          reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.05,1.,.45)*directionalLights[0].color*${(trans * .30).toFixed(3)}*b_*sh_*mix(1.,.5,far_); }`); });
  },
  barkMat(k, lying = 0) {
    const m = new THREE.MeshStandardMaterial({ map: this.T['bark' + k], normalMap: this.T['bump' + k], normalScale: new THREE.Vector2(1.5, 1.5), vertexColors: true, roughness: .9 }); MATS.push(m);
    return this.sway(m, 'bark' + k + lying, lying ? '' : 'float h_=max(position.y,0.); float g_=sin(uT*(.9+uS*1.1)+o_.x*.21+o_.z*.17)+.4*sin(uT*2.3+o_.x); transformed.xz+=vec2(.8,.5)*(g_+uS*.7)*h_*h_*(.00022+uS*.0004);', s => {
      s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        ${k === 'birch' ? 'diffuseColor.rgb*=vec3(1.05,1.02,.95);' : k === 'oak' ? 'diffuseColor.rgb*=1.25;' : 'diffuseColor.rgb*=vec3(1.0,1.02,1.0);'}
        /* moss on the shaded side and thick around the foot */
        float g_=dot(diffuseColor.rgb,vec3(.33)), z_=texture2D(nz,vW_.xz*.4+vW_.y*.13).w*.6+texture2D(nz,vec2(vW_.x+vW_.z,vW_.y)*1.7).w*.4; float mo_=smoothstep(.42,.95,z_*.75+dot(normalize(vN_),normalize(vec3(.5,${lying ? '1.4' : '.35'},-.5)))*.42${lying ? '+.10' : ''}); mo_*=${k === 'birch' ? '.45' : '.92'}; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.085,.115,.028)*(.45+z_*1.1),mo_); ${this.SHADE} diffuseColor.rgb*=mix(1.,.62,uWet);`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor=mix(.95,mix(.52,.9,mo_),uWet);`); });
  },
  rockMat() {
    const m = new THREE.MeshStandardMaterial({ roughness: 1 }); MATS.push(m); return this.sway(m, 'stone', '', s => { Object.assign(s.uniforms, { kA: { value: SCAN.rock.a }, kB: { value: SCAN.rock.b } }); s.fragmentShader = 'uniform sampler2D kA,kB;vec3 gD;float mo_;\n' + s.fragmentShader.replace('#include <map_fragment>', `vec3 N_=normalize(vN_), w=pow(abs(N_),vec3(4.)); w/=w.x+w.y+w.z; vec3 p=vW_*.33; vec3 c=texture2D(kA,p.zy).rgb*w.x+texture2D(kA,p.xz).rgb*w.y+texture2D(kA,p.xy).rgb*w.z; vec3 a=texture2D(kB,p.zy).xyz*2.-1.,b=texture2D(kB,p.xz).xyz*2.-1.,e=texture2D(kB,p.xy).xyz*2.-1.; gD=vec3(0.,a.y,a.x)*w.x+vec3(b.x,0.,b.y)*w.y+vec3(e.x,e.y,0.)*w.z;
      float z_=texture2D(nz,vW_.xz*.35).w*.6+texture2D(nz,vW_.xy*1.3).w*.4; mo_=smoothstep(.55,.95,z_*.6+N_.y*.55); c=mix(vec3(dot(c,vec3(.33))),c,.35)*1.15; diffuseColor.rgb=mix(c,vec3(.080,.110,.026)*(.4+z_*1.2),mo_*.95)*mix(1.,.62,uWet); ${this.SHADE}`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.95,mix(.42,.9,mo_),uWet);').replace('#include <normal_fragment_maps>', 'normal=normalize(normal+(viewMatrix*vec4(gD*1.3*(1.-mo_*.5),0.)).xyz);'); });
  },
  /* the ground: leaf litter and moss under the trees, rutted mud with standing water on the trail */
  floor() {
    const m = new THREE.MeshStandardMaterial({ roughness: 1 }); MATS.push(m); const T = this.T;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { lA: { value: T.litA }, lB: { value: T.litB }, dA: { value: SCAN.dirt.a }, dB: { value: SCAN.dirt.b }, vA: { value: SCAN.gravel.a }, vB: { value: SCAN.gravel.b }, tB: { value: SURF.sand.B }, uT: U.time, uWet: U.wet, uStorm: U.storm });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 road;varying vec3 vR,vP_,vQ_;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=road;vP_=position;vQ_=normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D lA,lB,dA,dB,vA,vB,tB;uniform float uT,uWet,uStorm;varying vec3 vR,vP_,vQ_;vec3 gD;float gR;`).replace('#include <map_fragment>', `
        vec2 u=vP_.xz; float dst=length(vViewPosition); vec3 N_=normalize(vQ_); mat2 rt=mat2(.79,.61,-.61,.79); vec4 b1=texture2D(tB,u*.12), b2=texture2D(tB,u.yx*.021+.37), b3=texture2D(tB,u*.55);
        /* leaf litter at two sizes and angles, moss in cushions */
        vec3 l1=texture2D(lA,u*.42).rgb, l2=texture2D(lA,rt*u*.17+.3).rgb; vec4 n1=texture2D(lB,u*.42), n2=texture2D(lB,rt*u*.17+.3); float mm=smoothstep(.40,.62,b2.w+(b1.w-.5)*.6); vec3 col=mix(l1,l2,mm*.7)*vec3(1.05,1.12,1.25)*mix(.65,1.2,b2.w); vec2 nn=mix(n1.xy,n2.xy,mm*.7)*2.-1.; gR=mix(n1.z,n2.z,mm*.7);
        float mo=smoothstep(.50,.72,texture2D(tB,u*.031+.71).w*.62+b1.w*.38+(1.-N_.y)*.5+smoothstep(12.,7.,abs(vR.x))*.13); vec3 d1=texture2D(dA,u*.8).rgb/vec3(.378,.303,.160); vec4 dn=texture2D(dB,u*.8); float cu=b3.w; col=mix(col,vec3(.070,.098,.022)*mix(.5,1.5,cu)*mix(vec3(1.),d1,.6),mo*.88); nn=mix(nn,(b3.xy*2.-1.)*2.+(dn.xy*2.-1.),mo*.8);
        /* the trail: mud, stones pressed into it, two worn ruts and a strip between them */
        float x=abs(vR.x), rd=smoothstep(6.1,4.5,x+(b1.w-.5)*2.8), sh=smoothstep(8.2,5.8,x+(b1.w-.5)*2.6); vec3 mud=vec3(.165,.108,.062)*mix(vec3(1.),texture2D(dA,u*.36).rgb/vec3(.378,.303,.160),.8)*mix(.72,1.2,b2.w); vec4 mn=texture2D(dB,u*.36);
        float gv=smoothstep(.62,.40,texture2D(tB,u*.019+.6).w+(b1.w-.5)*.4)*.9; vec3 g1=texture2D(vA,u*.52).rgb/vec3(.178,.142,.078); vec4 gb=texture2D(vB,u*.52); mud=mix(mud,vec3(.175,.140,.100)*mix(vec3(dot(g1,vec3(.33))),g1,.4),gv*.8); vec2 mx=mix((mn.xy*2.-1.)*.95+(b1.xy*2.-1.)*.55,(gb.xy*2.-1.)*1.0,gv*.8)*smoothstep(75.,8.,dst);
        float wob=(b2.w-.5)*1.1, rut=smoothstep(.62,.10,abs(x-1.5+wob)); float tread=sin(vR.y*9.); mud*=1.-rut*.30; mx*=1.-rut*.45; vec3 lf=l1*vec3(1.05,1.12,1.25); float fallen=smoothstep(.60,.78,texture2D(lA,u*.42).r*2.2+b1.w*.35)*(1.-rut)*smoothstep(1.5,5.,x+b2.w*2.); mud=mix(mud,lf,fallen*.75);
        float k=max(rd,sh*.55); col=mix(col,mud,k); nn=mix(nn,mx,k); gR=mix(gR,mix(mn.z,gb.z,gv),k); gD=vec3(nn.x,0.,-nn.y)*mix(1.,.55,smoothstep(12.,60.,dst))*1.15;
        col*=mix(1.,.55+.6*smoothstep(.3,.7,texture2D(tB,u*.045+.2).w),smoothstep(26.,44.,dst)); /* dappled shade past the reach of the shadows */
        /* wet: dark, half shining; water stands in the hollows and along the ruts */
        float pu=(1.-smoothstep(.43,.53,texture2D(tB,u*.017+.3).w+(b1.w-.5)*.16))*smoothstep(.93,.985,N_.y); pu=max(pu,rut*rd*smoothstep(.36,.52,texture2D(tB,vec2(u.x+u.y,u.x-u.y)*.031).w+uStorm*.10)); pu*=max(k,.35+.4*uStorm); col*=mix(1.,.60,uWet); gR=mix(gR,mix(.78,mix(.58,.34,b3.w),k),uWet); vec3 deep=vec3(.030,.024,.017); col=mix(col,deep+col*.35,pu); gR=mix(gR,.035,pu); gD*=1.-pu*.97;
        if(uStorm>.5&&dst<34.){ vec2 cu_=u*2.6, ce=floor(cu_); float h=fract(sin(dot(ce,vec2(12.98,78.2)))*43758.5), tt=fract(uT*1.5+h); vec2 fo=fract(cu_)-.5-(vec2(h,fract(h*7.7))-.5)*.4; float dd=length(fo), ri=sin((dd-tt*.5)*46.)*smoothstep(.09,0.,abs(dd-tt*.5))*(1.-tt); gD.xz+=fo/(dd+.01)*ri*.34*pu*smoothstep(34.,12.,dst); }
        diffuseColor.rgb*=col;`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(gR,.035,1.);').replace('#include <normal_fragment_maps>', 'normal=normalize(normal+(viewMatrix*vec4(gD,0.)).xyz);').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular*=.34; reflectedLight.directDiffuse*=.86;');
    }; m.customProgramCacheKey = () => 'wood-floor'; return m;
  },
  pebbles(cams) { for (const c of this.chunks) { const b = c.boundingSphere; c.visible = cams.some(p => Math.hypot(p.x - b.center.x, p.z - b.center.z) < b.radius + 62); } this.wood_?.update(cams); },
};

/* All the trees. Close ones are full models, further ones simple models, and beyond that each is a flat picture of itself taken when the stage is built. */
class Wood {
  NEAR = 26; MID = 92;
  constructor(L) {
    this.L = L; this.g = new THREE.Group(); const F = FOREST, K = this.K = [], bark = { pine: F.barkMat('pine'), birch: F.barkMat('birch'), oak: F.barkMat('oak') }, leaf = { pine: F.leafMat('pine', .55), birch: F.leafMat('birch', 1.0), oak: F.leafMat('oak', .9) };
    const mk = [['pine', l => TREES.pine(3, l)], ['pine', l => TREES.pine(8, l, { H: 24, from: .42, wide: 3.2, rad: .3 })], ['birch', l => TREES.broad(5, l)], ['oak', l => TREES.broad(12, l, { H: 15.5, rad: .40, from: .30, limbs: 8, cards: 290, size: 2.0, up: .6, crown: 5.2, bend: .95 })], ['pine', l => TREES.pine(21, l, { H: 5.2, from: .06, wide: 1.5, rad: .07 })]];
    this.uC = { value: this.MID };
    mk.forEach(([s, f], k) => { const own = L.filter(t => t.k === k), D = [f(0), f(1)], q = { H: D[0].H, W: D[0].W, m: D.map((d, l) => [['bark', bark[s]], ['leaf', leaf[s]]].map(([e, mat]) => { const n = l ? 420 : 90, I = new THREE.InstancedMesh(d[e], mat, n); I.instanceMatrix.setUsage(THREE.DynamicDrawUsage); I.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); I.instanceColor.setUsage(THREE.DynamicDrawUsage); I.castShadow = I.receiveShadow = true; I.frustumCulled = false; I.count = 0; this.g.add(I); return I; })) }; K.push(q);
      const O = new THREE.Object3D(), r = rng(k + 60), C = new THREE.Color(); for (const t of own) { O.position.set(t.x, t.y, t.z); O.rotation.set((r() - .5) * .07, t.a, (r() - .5) * .07); O.scale.set(t.s * (.92 + r() * .16), t.s, t.s * (.92 + r() * .16)); O.updateMatrix(); t.m = O.matrix.clone(); const b = .72 + r() * .5; t.c = s === 'birch' ? C.setRGB(b * (.62 + r() * .35), b * (.82 + r() * .18), b * .7).toArray() : s === 'oak' ? C.setRGB(b * (.8 + r() * .5), b * .92, b * .7).toArray() : C.setRGB(b * .86, b, b * (.8 + r() * .25)).toArray(); }
      if (own.length) this.g.add(this.flat(q, own, this.shoot(q))); });
  }
  /* the tree's own picture: colour only, lit later like everything else */
  shoot(q) {
    const r = GFX.r, S = new THREE.Scene(), h = q.H + .6, w = q.W * 2, C = new THREE.OrthographicCamera(-w / 2, w / 2, h - .5, -.5, 1, 100), rt = new THREE.WebGLRenderTarget(256, 512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); C.position.set(0, 0, 50); q.size = [w, h];
    for (const I of q.m[0]) { const m = new THREE.MeshBasicMaterial({ map: I.material.map, vertexColors: true, alphaTest: I.material.alphaTest * .8, side: THREE.DoubleSide }), o = new THREE.Mesh(I.geometry, m); S.add(o); } const cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), au = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.setClearColor(0, 0); r.setRenderTarget(rt); r.clear(); r.render(S, C); r.setRenderTarget(null); r.setClearColor(cc, ca); r.shadowMap.autoUpdate = au; (this.rts ||= []).push(rt); return rt.texture;
  }
  flat(q, L, map) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = L.length; const a = new Float32Array(L.length * 4), c = new Float32Array(L.length * 4); L.forEach((t, i) => { a.set([t.x, t.y - .5 * t.s, t.z, t.s], i * 4); c.set([...t.c, t.a > 3.14 ? -1 : 1], i * 4); }); g.setAttribute('iP', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(c, 4));
    const m = new THREE.MeshStandardMaterial({ map, alphaTest: .42, roughness: 1 }); MATS.push(m); m.onBeforeCompile = s => { Object.assign(s.uniforms, { uC: this.uC, uZ: { value: new THREE.Vector2(...q.size) }, uWet: U.wet }); s.vertexShader = 'attribute vec4 iP,iC;varying vec3 vC_;varying float vY_;uniform float uC;uniform vec2 uZ;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', `vec3 to_=cameraPosition-iP.xyz; float d_=length(to_.xz); to_=vec3(to_.x,0.,to_.z)/max(d_,.01); vec3 sd_=vec3(to_.z,0.,-to_.x); vC_=iC.rgb; vY_=uv.y; vec3 objectNormal=normalize(to_*.55+sd_*position.x*1.7+vec3(0.,.35,0.));`).replace('#include <begin_vertex>', 'vec3 transformed=iP.xyz+(sd_*position.x*uZ.x*iC.w+vec3(0.,position.y*uZ.y,0.))*iP.w; if(d_<uC)transformed=vec3(0.,-900.,0.);'); s.fragmentShader = 'varying vec3 vC_;varying float vY_;uniform float uWet;\n' + s.fragmentShader.replace('#include <map_fragment>', 'vec4 t_=texture2D(map,vMapUv); t_.rgb/=max(t_.a,.05); diffuseColor*=t_; diffuseColor.rgb*=vC_*.62*mix(.55,1.05,vY_)*mix(1.,.8,uWet);').replace('#include <normal_fragment_begin>', 'float faceDirection=1.; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;'); }; m.customProgramCacheKey = () => 'wood-flat';
    const o = new THREE.Mesh(g, m); m.side = THREE.DoubleSide; o.frustumCulled = false; o.userData.keep = true; return o;
  }
  /* sort every tree into close, further off or picture, for wherever the cameras are */
  update(cams) {
    const n = this.K.map(() => [0, 0]); for (const t of this.L) { let d = 1e9; for (const c of cams) { const x = t.x - c.x, z = t.z - c.z; if (x > this.MID || x < -this.MID || z > this.MID || z < -this.MID) continue; const q = Math.hypot(x, z); if (q < 34 || x * c.fx + z * c.fz > q * .1) d = Math.min(d, q); } if (d >= this.MID) continue; const l = d < this.NEAR ? 0 : 1, M = this.K[t.k].m; let e = l; if (n[t.k][0] >= 90) e = 1; const i = n[t.k][e]; if (i >= M[e][0].instanceMatrix.count) continue; n[t.k][e]++; for (const I of M[e]) t.m.toArray(I.instanceMatrix.array, i * 16); M[e][1].instanceColor.array.set(t.c, i * 3); }
    this.K.forEach((q, k) => q.m.forEach((M, l) => M.forEach(I => { I.count = n[k][l]; I.visible = I.count > 0; I.instanceMatrix.needsUpdate = I.instanceColor.needsUpdate = true; })));
  }
  dispose() { for (const t of this.rts) t.dispose(); }
}
